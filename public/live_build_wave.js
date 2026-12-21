// PhysProof Live — Reversible Option A: Live Build Wave Accordion Card + Inline Warning Merge (+0 B cold boot)
// Consolidates consecutive Lake BUILT/PROVED/Fetched build bursts and their interleaved warning/note/hint folds
// into a single live-updating OLED telemetry card with one unified Lake DAG progress bar, latest-module ticker,
// pillar/bridge callouts, and click-to-expand lossless per-module drill-down with inline-merged warning chips.

const SUB_LEAN = 3;
const SUB_BUILT = 4;
const MAX_WAVE_GAP_MS = 10 * 60 * 1000;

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
  const mins = Math.floor(totalS / 60);
  const remS = Math.round(totalS % 60);
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remM = mins % 60;
    return remM > 0 ? `${hrs}h${String(remM).padStart(2, '0')}m` : `${hrs}h`;
  }
  return remS > 0 && mins < 15 ? `${mins}m${String(remS).padStart(2, '0')}s` : `${mins}m`;
}

function parseFracPair(fracStr) {
  const m = /^(\d+)\/(\d+)$/.exec(String(fracStr || '').trim());
  if (!m) return null;
  const done = Number(m[1]) || 0;
  const total = Number(m[2]) || 0;
  return total > 0 ? { done, total } : null;
}

function classifyWaveCandidate(item, deps) {
  if (!item || item.type !== 'ev' || item.inFold || !item.ev) return null;
  const seq = Number(item.ev.seq) || 0;
  if (item.sub === SUB_BUILT) {
    if (deps.breakthroughs?.has(seq)) return null;
    const receipt = deps.parseProofReceipt?.(item.ev.text || '', item.sub);
    if (!receipt) return null;
    if (receipt.kind === 'built_mod') {
      return {
        kind: 'built',
        item,
        receipt,
        dagDone: receipt.done || 0,
        dagTotal: receipt.total || 0,
        durMs: parseCompileDurMs(receipt.dur),
      };
    }
    if (receipt.kind === 'build_complete') {
      return {
        kind: 'complete',
        item,
        receipt,
        dagDone: receipt.jobs || 0,
        dagTotal: receipt.jobs || 0,
        durMs: 0,
      };
    }
    return null;
  }
  if (item.sub === SUB_LEAN) {
    const job = deps.parseLeanJobLine?.(item.ev.text || '');
    if (job && /^(?:Fetched|Fetching|Building|Ran|Replayed|Unpacked|Extracted|Compiled|Checked|Checking)$/i.test(job.verb)) {
      const fp = parseFracPair(job.frac);
      return {
        kind: 'job',
        item,
        job,
        dagDone: fp?.done || 0,
        dagTotal: fp?.total || 0,
        durMs: parseCompileDurMs(job.dur),
      };
    }
  }
  return null;
}

/**
 * Composable, reversible pass over newest-first live display items (post-groupDiagnosticBursts & post-breakthroughs).
 * Collapses consecutive Lake build bursts (`BUILT` / `PROVED` + interleaved `fold` warning rows + Lake jobs)
 * into a single expandable `build_wave` accordion card while keeping breakthroughs, errors, sorries, axioms,
 * status bookends, and standalone single-module builds completely ungrouped.
 */
export function groupBuildWaves(items, expandedSet, deps = {}) {
  if (!Array.isArray(items) || !items.length) return [];
  const { localDayKey, lookupModuleImpact } = deps;
  const out = [];
  let wave = null;

  const emitUnfoldedWave = (w) => {
    if (w.completeItem) out.push(w.completeItem);
    for (const e of w.entries) {
      if (e.attachedFold) {
        out.push(e.attachedFold);
        for (const c of e.attachedFoldChildren) out.push(c);
      }
      out.push(e.item);
    }
  };

  const flushWave = () => {
    if (!wave) return;
    const w = wave;
    wave = null;
    const builtCount = w.builtCount;
    const jobCount = w.jobCount;
    const shouldFold = builtCount >= 2 || (builtCount >= 1 && builtCount + jobCount >= 3) || jobCount >= 4;
    if (!shouldFold) {
      emitUnfoldedWave(w);
      return;
    }

    let minSeq = Infinity;
    let maxSeq = 0;
    let firstTs = 0;
    let latestTs = 0;
    let model = '';
    let provedCount = 0;
    let warnBuiltCount = 0;
    let warnNotices = 0;
    let noteNotices = 0;
    let hintNotices = 0;
    let stepNotices = 0;
    let foldedLines = 0;
    let cumDurMs = 0;
    let dagDone = 0;
    let dagTotal = 0;
    let latestBuilt = null;
    let latestJob = null;
    let slowestBuilt = null;
    const ppTags = [];
    const seenPp = new Set();
    const bridges = [];
    const seenBridges = new Set();
    const sampleLeaves = [];
    const seenLeaves = new Set();

    const recordSeqTs = (ev) => {
      const s = Number(ev?.seq) || 0;
      if (s > 0 && s < minSeq) minSeq = s;
      if (s > maxSeq) maxSeq = s;
      const t = Number(ev?.ts) || 0;
      if (t > 0) {
        if (!latestTs || t > latestTs) latestTs = t;
        if (!firstTs || t < firstTs) firstTs = t;
      }
      if (!model && ev?.model) model = ev.model;
    };

    if (w.completeItem) {
      recordSeqTs(w.completeItem.ev);
      if (w.completeReceipt?.jobs > 0) {
        dagDone = Math.max(dagDone, w.completeReceipt.jobs);
        dagTotal = Math.max(dagTotal, w.completeReceipt.jobs);
      }
    }

    for (const e of w.entries) {
      recordSeqTs(e.item.ev);
      if (e.attachedFold) {
        const fc = e.attachedFold.counts || {};
        warnNotices += fc.warn || 0;
        noteNotices += fc.note || 0;
        hintNotices += fc.hint || 0;
        stepNotices += fc.step || 0;
        foldedLines += e.attachedFold.count || 0;
        const fs = Number(e.attachedFold.maxSeq) || 0;
        if (fs > maxSeq) maxSeq = fs;
        if (e.attachedFold.latestTs > latestTs) latestTs = e.attachedFold.latestTs;
      }
      if (e.dagTotal > 0) {
        if (e.dagTotal > dagTotal) dagTotal = e.dagTotal;
        if (e.dagDone > dagDone) dagDone = e.dagDone;
      }
      cumDurMs += e.durMs || 0;

      if (e.kind === 'built') {
        const r = e.receipt;
        if (r.isCleanProof) provedCount++;
        else warnBuiltCount++;
        if (!latestBuilt) {
          latestBuilt = {
            mod: r.mod,
            leaf: r.leaf,
            dur: r.dur || '',
            isCleanProof: Boolean(r.isCleanProof),
          };
        }
        if (e.durMs > (slowestBuilt?.durMs || 0)) {
          slowestBuilt = { mod: r.mod, leaf: r.leaf, dur: r.dur || '', durMs: e.durMs };
        }
        if (r.leaf && !seenLeaves.has(r.leaf) && sampleLeaves.length < 4) {
          seenLeaves.add(r.leaf);
          sampleLeaves.push(r.leaf);
        }
        const imp = r.mod ? lookupModuleImpact?.(r.mod) : null;
        if (imp?.ppTags?.length) {
          for (const tag of imp.ppTags) {
            if (!seenPp.has(tag)) {
              seenPp.add(tag);
              ppTags.push({ tag, mod: r.mod });
            }
          }
        }
        if (imp?.bridge?.label && !seenBridges.has(imp.bridge.label)) {
          seenBridges.add(imp.bridge.label);
          bridges.push(imp.bridge);
        }
      } else if (e.kind === 'job' && !latestJob) {
        latestJob = {
          mod: e.job.mod,
          leaf: e.job.mod.split('.').pop() || e.job.mod,
          verb: e.job.verb,
          dur: e.job.dur || '',
        };
      }
    }

    if (dagTotal > 0 && dagDone > dagTotal) dagDone = dagTotal;
    const isCompleted = Boolean(w.completeItem) || (dagTotal > 0 && dagDone >= dagTotal);
    const wallMs = firstTs > 0 && latestTs > firstTs ? (latestTs - firstTs) : 0;
    const key = Number.isFinite(minSeq) && minSeq > 0 ? `bw-${minSeq}` : `bw-${out.length}`;
    const expanded = Boolean(expandedSet && expandedSet.has(key));

    out.push({
      type: 'build_wave',
      key,
      builtCount,
      provedCount,
      warnBuiltCount,
      jobCount,
      totalEntries: builtCount + jobCount + (w.completeItem ? 1 : 0),
      notices: { warn: warnNotices, note: noteNotices, hint: hintNotices, step: stepNotices },
      foldedLines,
      dagDone,
      dagTotal,
      isCompleted,
      cumDurMs,
      wallMs,
      latestBuilt,
      latestJob,
      slowestBuilt,
      ppTags,
      bridges,
      sampleLeaves,
      mod: latestBuilt?.mod || latestJob?.mod || '',
      model,
      firstTs,
      latestTs,
      minSeq: Number.isFinite(minSeq) ? minSeq : 0,
      maxSeq,
      expanded,
    });

    if (expanded) {
      if (w.completeItem) {
        out.push({ ...w.completeItem, inFold: true, inBuildWave: true });
      }
      for (const e of w.entries) {
        out.push({
          ...e.item,
          inFold: true,
          inBuildWave: true,
          mergedFold: e.attachedFold || null,
        });
        if (e.attachedFold?.expanded && e.attachedFoldChildren.length) {
          for (const c of e.attachedFoldChildren) {
            out.push({ ...c, inFold: true, inBuildWave: true });
          }
        }
      }
    }
  };

  const canExtendWave = (w, day, ts, cand) => {
    if (!w) return false;
    if (w.day && day && w.day !== day) return false;
    if (w.lastTs > 0 && ts > 0 && Math.abs(w.lastTs - ts) > MAX_WAVE_GAP_MS) return false;
    // Detect distinct back-to-back Lake DAG builds with drastically different target totals
    if (
      w.lastDagTotal > 0 &&
      cand.dagTotal > 0 &&
      Math.abs(cand.dagTotal - w.lastDagTotal) > Math.max(800, w.lastDagTotal * 0.25) &&
      cand.dagDone > w.lastDagDone + 64
    ) {
      return false;
    }
    return true;
  };

  let i = 0;
  while (i < items.length) {
    const it = items[i];

    // 1. Fold item (newest-first): attach to an immediately following built_mod on the same day
    if (it && it.type === 'fold') {
      let j = i + 1;
      const children = [];
      while (j < items.length && items[j]?.inFold) {
        children.push(items[j]);
        j++;
      }
      const nextItem = j < items.length ? items[j] : null;
      const nextCand = classifyWaveCandidate(nextItem, deps);
      const foldTs = Number(it.latestTs) || 0;
      const foldDay = foldTs && localDayKey ? localDayKey(foldTs) : '';
      const nextTs = Number(nextItem?.ev?.ts) || 0;
      const nextDay = nextTs && localDayKey ? localDayKey(nextTs) : '';
      const sameDay = !foldDay || !nextDay || foldDay === nextDay;
      const closeTime = !foldTs || !nextTs || Math.abs(foldTs - nextTs) <= MAX_WAVE_GAP_MS;

      if (nextCand && nextCand.kind === 'built' && sameDay && closeTime) {
        if (wave && !canExtendWave(wave, nextDay, nextTs, nextCand)) {
          flushWave();
        }
        if (!wave) {
          wave = {
            day: nextDay,
            lastTs: nextTs || foldTs,
            lastDagDone: nextCand.dagDone,
            lastDagTotal: nextCand.dagTotal,
            completeItem: null,
            completeReceipt: null,
            builtCount: 0,
            jobCount: 0,
            entries: [],
          };
        }
        wave.entries.push({
          ...nextCand,
          attachedFold: it,
          attachedFoldChildren: children,
        });
        wave.builtCount++;
        if (nextTs > 0) wave.lastTs = nextTs;
        if (nextCand.dagTotal > 0) {
          wave.lastDagDone = nextCand.dagDone;
          wave.lastDagTotal = nextCand.dagTotal;
        }
        i = j + 1;
        continue;
      }

      // Not paired with a build module: close any active wave and emit fold + children untouched
      flushWave();
      out.push(it);
      for (const c of children) out.push(c);
      i = j;
      continue;
    }

    // 2. Build module, build_complete, or Lake job candidate
    const cand = classifyWaveCandidate(it, deps);
    if (cand) {
      const ts = Number(it.ev?.ts) || 0;
      const day = ts && localDayKey ? localDayKey(ts) : '';

      if (cand.kind === 'complete') {
        // Only anchor a new wave if a build_mod (or fold+build_mod) follows immediately
        let probeIdx = i + 1;
        if (items[probeIdx]?.type === 'fold') {
          probeIdx++;
          while (probeIdx < items.length && items[probeIdx]?.inFold) probeIdx++;
        }
        const probeCand = classifyWaveCandidate(items[probeIdx], deps);
        const probeTs = Number(items[probeIdx]?.ev?.ts) || 0;
        const probeDay = probeTs && localDayKey ? localDayKey(probeTs) : '';
        if (probeCand && (probeCand.kind === 'built' || probeCand.kind === 'job') && (!day || !probeDay || day === probeDay)) {
          flushWave();
          wave = {
            day: day || probeDay,
            lastTs: ts || probeTs,
            lastDagDone: cand.dagDone,
            lastDagTotal: cand.dagTotal,
            completeItem: it,
            completeReceipt: cand.receipt,
            builtCount: 0,
            jobCount: 0,
            entries: [],
          };
          i++;
          continue;
        }
        flushWave();
        out.push(it);
        i++;
        continue;
      }

      if (wave && !canExtendWave(wave, day, ts, cand)) {
        flushWave();
      }
      if (!wave) {
        wave = {
          day,
          lastTs: ts,
          lastDagDone: cand.dagDone,
          lastDagTotal: cand.dagTotal,
          completeItem: null,
          completeReceipt: null,
          builtCount: 0,
          jobCount: 0,
          entries: [],
        };
      }
      wave.entries.push({
        ...cand,
        attachedFold: null,
        attachedFoldChildren: [],
      });
      if (cand.kind === 'built') wave.builtCount++;
      else wave.jobCount++;
      if (ts > 0) wave.lastTs = ts;
      if (cand.dagTotal > 0) {
        wave.lastDagDone = cand.dagDone;
        wave.lastDagTotal = cand.dagTotal;
      }
      i++;
      continue;
    }

    // 3. Any non-build event breaks the current wave cleanly
    flushWave();
    out.push(it);
    i++;
  }

  flushWave();
  return out;
}

export function renderBuildWaveRow(item, room, onToggle, deps) {
  const {
    prevPctMap = null,
    nowMs = Date.now(),
    fmtBuildProgress,
    createToolGlyphSvg,
    openSourceLocation,
    openBridgeTarget,
    makeActorModelNode,
    makeEventTimestampNode,
  } = deps;

  const hasDag = item.dagTotal > 0 && item.dagDone > 0;
  const bp = hasDag ? fmtBuildProgress(item.dagDone, item.dagTotal) : null;
  const isActive = !item.isCompleted && item.latestTs > 0 && (nowMs - item.latestTs) < 90_000;
  const isAllClean = item.warnBuiltCount === 0 && (item.notices?.warn || 0) === 0;
  const stateCls = isActive ? 'is-active' : isAllClean ? 'is-clean' : 'is-warn';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ev-build-wave ${stateCls}${item.expanded ? ' is-open' : ''}`;
  btn.setAttribute('aria-expanded', item.expanded ? 'true' : 'false');
  btn.dataset.tipKey = 'live.build_wave';

  const modTotal = item.builtCount > 0 ? item.builtCount : item.jobCount;
  const unitNoun = item.builtCount > 0 ? (modTotal === 1 ? 'module' : 'modules') : (modTotal === 1 ? 'job' : 'jobs');
  const wallTxt = fmtBuildWaveDur(item.wallMs);
  const cumTxt = fmtBuildWaveDur(item.cumDurMs);
  const noticeSum = (item.notices?.warn || 0) + (item.notices?.note || 0) + (item.notices?.hint || 0);
  const tipBits = [
    `${modTotal} ${unitNoun}`,
    item.provedCount > 0 ? `${item.provedCount} clean proved` : '',
    item.warnBuiltCount > 0 ? `${item.warnBuiltCount} built with warnings` : '',
    item.jobCount > 0 && item.builtCount > 0 ? `${item.jobCount} Lake steps` : '',
    noticeSum > 0 ? `${item.foldedLines} compiler notices folded` : '',
    bp ? `DAG ${bp.pctLabel} (${bp.exactFrac})` : '',
    wallTxt ? `wall ${wallTxt}` : cumTxt ? `cpu ${cumTxt}` : '',
    item.expanded ? 'click to collapse wave' : 'click to inspect all modules',
  ].filter(Boolean);
  btn.dataset.tipLive = tipBits.join(' · ');
  btn.setAttribute('aria-label', `Build wave: ${modTotal} ${unitNoun}${bp ? `, ${bp.pctLabel}` : ''}`);

  // Band 1: Header (caret, badge, module tally, clean/warn pills, aggregated notices, pillar/bridge highlights, tail)
  const top = document.createElement('div');
  top.className = 'ev-bw-top';

  const caret = document.createElement('span');
  caret.className = 'ev-fold-caret';
  caret.setAttribute('aria-hidden', 'true');
  caret.textContent = item.expanded ? '▾' : '▸';

  const badge = document.createElement('span');
  badge.className = `ev-bw-badge ${stateCls}`;
  if (isActive) {
    const dot = document.createElement('span');
    dot.className = 'ev-pb-dot';
    dot.setAttribute('aria-hidden', 'true');
    badge.appendChild(dot);
  } else {
    badge.appendChild(createToolGlyphSvg(isAllClean ? 'qed' : 'built', 'ev-fp-ico'));
  }
  const bCode = document.createElement('span');
  bCode.className = 'ev-tchip-code';
  bCode.textContent = isActive ? 'BUILDING' : item.builtCount > 0 ? 'BUILD WAVE' : 'LAKE FETCH';
  badge.appendChild(bCode);

  const tally = document.createElement('span');
  tally.className = 'ev-bw-tally';
  tally.textContent = `${modTotal} ${item.builtCount > 0 ? 'mods' : 'jobs'}`;

  top.append(caret, badge, tally);

  // Clean proved vs warning-built ratio pills
  if (item.provedCount > 0 && item.warnBuiltCount > 0) {
    const okChip = document.createElement('span');
    okChip.className = 'ev-bw-stat is-ok';
    okChip.textContent = `✓ ${item.provedCount}`;
    const warnChip = document.createElement('span');
    warnChip.className = 'ev-bw-stat is-warn';
    warnChip.textContent = `⚠ ${item.warnBuiltCount}`;
    top.append(okChip, warnChip);
  } else if (item.provedCount > 0) {
    const okChip = document.createElement('span');
    okChip.className = 'ev-bw-stat is-ok';
    okChip.textContent = `✓ ${item.provedCount} proved`;
    top.appendChild(okChip);
  } else if (item.warnBuiltCount > 0) {
    const warnChip = document.createElement('span');
    warnChip.className = 'ev-bw-stat is-warn';
    warnChip.textContent = `⚠ ${item.warnBuiltCount}`;
    top.appendChild(warnChip);
  }

  // Aggregated linter notice summary pill (replaces 20-80 separate fold sub-rows)
  const nc = item.notices || {};
  if (nc.warn || nc.note || nc.hint) {
    const nWrap = document.createElement('span');
    nWrap.className = 'ev-bw-notices';
    nWrap.dataset.tipKey = 'live.build_wave_notices';
    const nParts = [];
    const specs = [
      [nc.warn, 'warn', 'w', 'ev-fp-warn'],
      [nc.note, 'note', 'n', 'ev-fp-note'],
      [nc.hint, 'hint', 'h', 'ev-fp-hint'],
    ];
    for (const [cnt, ico, sfx, cls] of specs) {
      if (!cnt) continue;
      nParts.push(`${cnt} ${ico}`);
      const c = document.createElement('span');
      c.className = `ev-fp-chip ${cls}`;
      c.append(createToolGlyphSvg(ico, 'ev-fp-ico'), document.createTextNode(`${cnt}${sfx}`));
      nWrap.appendChild(c);
    }
    nWrap.dataset.tipLive = `${item.foldedLines} folded compiler chatter lines (${nParts.join(' · ')})`;
    top.appendChild(nWrap);
  }

  // Notable PP-XXXX pillar & L6->HW bridge highlights (max 2 pills so the row never crowds)
  if (item.ppTags?.length) {
    const pp0 = item.ppTags[0];
    const pp = document.createElement('span');
    pp.className = 'ev-impact-chip ic-pillar ev-bw-hi';
    pp.textContent = item.ppTags.length > 1 ? `${pp0.tag} +${item.ppTags.length - 1}` : pp0.tag;
    pp.dataset.tipKey = 'row.badge.pp';
    pp.dataset.tipLive = item.ppTags.map((x) => x.tag).join(', ');
    top.appendChild(pp);
  }
  if (item.bridges?.length) {
    const br0 = item.bridges[0];
    const br = document.createElement('span');
    br.className = 'ev-impact-chip ic-bridge ev-bw-hi';
    br.textContent = br0.label;
    br.dataset.tipKey = 'live.impact_bridge';
    br.dataset.tipLive = br0.detail;
    br.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openBridgeTarget?.(br0);
    });
    top.appendChild(br);
  }

  const tail = document.createElement('span');
  tail.className = 'ev-fold-tail ev-bw-tail';
  const durLabel = wallTxt || cumTxt;
  if (durLabel) {
    const durEl = document.createElement('span');
    durEl.className = 'ev-bw-dur';
    durEl.textContent = durLabel;
    durEl.dataset.tipKey = 'live.card_dur';
    durEl.dataset.tipLive = wallTxt && cumTxt && wallTxt !== cumTxt
      ? `Wall ${wallTxt} · Cumulative CPU ${cumTxt}`
      : `Elapsed ${durLabel}`;
    tail.appendChild(durEl);
  }
  if (item.model) {
    const mdl = makeActorModelNode(item.model, { rawMode: false, room });
    if (mdl) tail.appendChild(mdl);
  }
  if (item.latestTs) {
    tail.appendChild(makeEventTimestampNode(item.latestTs, { rawMode: false, cls: 'ev-fold-ts', seq: item.maxSeq || 0, model: item.model || '' }));
  }
  top.appendChild(tail);

  // Band 2: Unified Live Lake DAG Progress Bar + Latest Module Ticker
  const subRow = document.createElement('div');
  subRow.className = 'ev-bw-bar-row';

  if (bp) {
    const track = document.createElement('div');
    track.className = `ev-pb-track ev-bw-track ${isActive ? 'is-active' : item.isCompleted ? 'is-done' : stateCls}`;
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(bp.total));
    track.setAttribute('aria-valuenow', String(bp.done));
    track.setAttribute('aria-label', `Build wave DAG progress ${bp.pctLabel}`);
    track.dataset.tipKey = 'live.dag_progress';
    track.dataset.tipLive = `Lake DAG ${bp.exactFrac} (${bp.pctExact}%${bp.remaining > 0 ? ` · ${bp.remaining.toLocaleString()} left` : ' · complete'})`;

    const fill = document.createElement('span');
    const fillState = isActive ? 'is-active' : isAllClean || item.isCompleted ? 'is-done' : 'is-warn';
    fill.className = `ev-pb-fill ev-bw-fill ${fillState}`;
    const clampedPct = item.isCompleted ? 100 : Math.max(bp.done > 0 ? 2 : 0, Math.min(100, bp.pct));
    fill.style.width = `${clampedPct.toFixed(1)}%`;
    track.appendChild(fill);

    const pctEl = document.createElement('span');
    pctEl.className = `ev-pb-pct ${fillState === 'is-warn' ? 'is-done' : fillState}`;
    pctEl.textContent = bp.pctLabel;

    const fracEl = document.createElement('span');
    fracEl.className = 'ev-pb-frac ev-bw-frac';
    const compactBig = bp.total >= 100_000;
    const numEl = document.createElement('span');
    numEl.className = 'ev-pr-num';
    numEl.textContent = compactBig ? bp.numStr : bp.done.toLocaleString('en-US');
    const denEl = document.createElement('span');
    denEl.className = 'ev-pr-den';
    denEl.textContent = `/${compactBig ? bp.denStr : bp.total.toLocaleString('en-US')}`;
    fracEl.append(numEl, denEl);

    if (prevPctMap) {
      const prev = prevPctMap.get(item.key);
      if (typeof prev === 'number' && prev < clampedPct && clampedPct <= 100) {
        btn._pbAnim = { fill, pctEl, from: prev, to: clampedPct };
      }
      prevPctMap.set(item.key, clampedPct);
    }

    subRow.append(track, pctEl, fracEl);
  }

  const headTarget = item.latestBuilt || item.latestJob;
  if (headTarget?.leaf) {
    const latestWrap = document.createElement('span');
    latestWrap.className = 'ev-bw-latest';
    const k = document.createElement('span');
    k.className = 'ev-bw-lk';
    k.textContent = isActive ? 'NOW' : 'LAST';
    const mLink = document.createElement('span');
    mLink.className = 'ev-bw-lmod is-link';
    mLink.dataset.leanMod = headTarget.mod;
    mLink.textContent = headTarget.leaf;
    mLink.title = `Open ${headTarget.mod} in Lean 4 Source Viewer`;
    mLink.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openSourceLocation?.(headTarget.mod, 0, room);
    });
    latestWrap.append(k, mLink);
    if (headTarget.dur) {
      const d = document.createElement('span');
      d.className = 'ev-bw-ldur';
      d.textContent = headTarget.dur;
      latestWrap.appendChild(d);
    }
    subRow.appendChild(latestWrap);
  }

  btn.append(top, subRow);
  btn.addEventListener('click', () => onToggle(item.key));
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
