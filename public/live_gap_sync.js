// Forward gap-fill & reconnect history-state helpers for PhysProof Live channels.
// Lazy-imported strictly by live_ui.js (+0 B cold boot). No caps, deletion, or truncation.

export function computeReconnectSinceSeq(ch) {
  if (ch.gapAfterSeq > 0) return ch.gapAfterSeq;
  return ch.seq > 0 ? ch.seq : 0;
}

export function abortForwardGapFill(ch) {
  if (ch.gapAbort) {
    try {
      ch.gapAbort.abort();
    } catch (_) {}
    ch.gapAbort = null;
  }
}

export function shouldMarkTelemetryHydratedAll(msg, ch, evs) {
  if (msg.has_more_events !== false || !evs?.length) return false;
  const firstSrv = Number(msg.totals?.first_event_seq || ch.firstServerSeq || 0);
  if (firstSrv <= 0) return true;
  let minSeq = ch.earliestSeq > 0 ? ch.earliestSeq : 0;
  for (let i = 0; i < evs.length; i++) {
    const s = Number(evs[i]?.seq) || 0;
    if (s > 0 && (minSeq === 0 || s < minSeq)) minSeq = s;
  }
  return minSeq > 0 && minSeq <= firstSrv;
}

const GAP_RETRY_MAX_MS = 60_000;

/** Waits, but no longer than until `signal` aborts. */
function pause(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    const done = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', done);
  });
}

export function startForwardGapFill(ch, hooks) {
  if (ch.gapAfterSeq <= 0 || !ch.wantConnected) return null;
  abortForwardGapFill(ch);
  const ctrl = new AbortController();
  ch.gapAbort = ctrl;
  const { signal } = ctrl;
  hooks.updateHistoryFooter();
  let retryMs = hooks.gapRetryMs ?? 1000;

  const run = (async () => {
    try {
      await hooks.ensureWasmStore();
      while (ch.wantConnected && !signal.aborted && ch.gapAfterSeq > 0) {
        const cursor = ch.gapAfterSeq;
        const url = `/?log=live&room=${encodeURIComponent(hooks.room)}&after_seq=${cursor}&limit=1000`;
        const page = await fetch(url, { signal }).then((res) => (res.ok ? res.json() : null)).catch(() => null);
        if (signal.aborted) break;
        if (!page) {
          // The socket may stay healthy for hours, so the page is asked for again, each time after a longer wait.
          await pause(retryMs, signal);
          retryMs = Math.min(retryMs * 2, GAP_RETRY_MAX_MS);
          continue;
        }
        retryMs = hooks.gapRetryMs ?? 1000;
        if (page.first_seq) ch.firstServerSeq = page.first_seq;
        if (page.total_events) ch.totalServerEvents = page.total_events;
        const evs = Array.isArray(page.events) ? page.events : [];
        if (!evs.length) {
          if (!page.has_more_after) ch.gapAfterSeq = 0;
          break;
        }
        let maxInPage = cursor;
        for (let i = 0; i < evs.length; i++) {
          const s = Number(evs[i]?.seq) || 0;
          if (s > maxInPage) maxInPage = s;
        }
        const added = hooks.ingestBatch(evs);
        if (maxInPage > ch.gapAfterSeq) ch.gapAfterSeq = maxInPage;
        if (added > 0) hooks.onBatchAdded(evs);
        if (!page.has_more_after || maxInPage <= cursor) {
          if (!page.has_more_after) ch.gapAfterSeq = 0;
          break;
        }
        hooks.updateHistoryFooter();
        await new Promise((r) => setTimeout(r, 8));
      }
    } catch (_) {
      // Preserve ch.gapAfterSeq so reconnect resumes from gap start.
    } finally {
      if (ch.gapAbort === ctrl) ch.gapAbort = null;
      hooks.updateHistoryFooter();
    }
  })();

  return run;
}

export function reconcileLiveHello(ch, msg, sentSinceSeq, hooks) {
  const evs = Array.isArray(msg.events) ? msg.events : [];
  let lastReplaySeq = 0;
  for (let i = 0; i < evs.length; i++) {
    const s = Number(evs[i]?.seq) || 0;
    if (s > lastReplaySeq) lastReplaySeq = s;
  }

  if (sentSinceSeq > 0) {
    // Reconnect: NEVER touch hydratedAll (it tracks older pre-window history only).
    if (msg.has_more_after) {
      const nextCursor = lastReplaySeq > 0 ? lastReplaySeq : sentSinceSeq;
      ch.gapAfterSeq = ch.gapAfterSeq > 0 ? Math.max(ch.gapAfterSeq, nextCursor) : nextCursor;
      startForwardGapFill(ch, hooks);
    } else {
      abortForwardGapFill(ch);
      ch.gapAfterSeq = 0;
      hooks.updateHistoryFooter();
    }
    return;
  }

  // Initial connect (since_seq === 0)
  abortForwardGapFill(ch);
  ch.gapAfterSeq = 0;
  if (msg.has_more_before) {
    hooks.scheduleOlderHydration(msg);
  } else if (evs.length) {
    ch.hydratedAll = msg.has_more_before === false;
    hooks.updateHistoryFooter();
  }
}

export function runOlderHistoryHydration(ch, maxPages, hooks) {
  if (ch.hydratedAll) return Promise.resolve();
  if (ch.hydrating && ch.hydratePromise) {
    ch.targetPages = Math.max(ch.targetPages, maxPages);
    return ch.hydratePromise;
  }
  ch.hydrating = true;
  ch.targetPages = maxPages;
  if (ch.hydrateAbort) {
    try { ch.hydrateAbort.abort(); } catch (_) {}
  }
  ch.hydrateAbort = new AbortController();
  const { signal } = ch.hydrateAbort;
  hooks.updateHistoryFooter();
  let pagesFetched = 0;
  let pendingAdded = 0;
  let pendingBackfillEvs = [];
  const run = (async () => {
    try {
      await hooks.ensureWasmStore();
      while (ch.wantConnected && !signal.aborted && pagesFetched < ch.targetPages) {
        const cursor = ch.earliestSeq;
        if (cursor <= 1 || (ch.firstServerSeq > 0 && cursor <= ch.firstServerSeq)) {
          ch.hydratedAll = true;
          break;
        }
        const url = hooks.isTelemetryHub
          ? `/?log=telemetry&before_seq=${cursor}&limit=1000`
          : `/?log=live&room=${encodeURIComponent(hooks.room)}&before_seq=${cursor}&limit=1000`;
        const res = await fetch(url, { signal });
        if (!res.ok) break;
        const page = await res.json();
        if (page.first_seq) ch.firstServerSeq = page.first_seq;
        if (page.total_events) ch.totalServerEvents = page.total_events;
        if (!Array.isArray(page.events)) break;
        const evs = hooks.isTelemetryHub ? page.events.map(hooks.normalizeTelemetryEvent).filter(Boolean) : page.events;
        if (!evs.length) {
          ch.hydratedAll = true;
          break;
        }
        const added = hooks.ingestBatch(evs);
        pagesFetched++;
        if (added > 0) {
          pendingAdded += added;
          if (hooks.onEvents) pendingBackfillEvs.push(...evs);
          if (pagesFetched % 5 === 0) {
            hooks.flushBackfill(pendingBackfillEvs);
            pendingBackfillEvs = [];
            pendingAdded = 0;
          } else {
            hooks.updateHistoryFooter();
          }
        }
        if (!page.has_more_before) {
          ch.hydratedAll = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 16));
      }
    } catch (_) {
    } finally {
      if (pendingAdded > 0 || pendingBackfillEvs.length) {
        hooks.flushBackfill(pendingBackfillEvs, pendingAdded > 0);
      }
      ch.hydrating = false;
      ch.hydratePromise = null;
      ch.targetPages = 0;
      hooks.updateHistoryFooter();
    }
  })();
  ch.hydratePromise = run;
  return run;
}

function matchesAllQueryTerms(ev, terms) {
  if (!terms.length) return true;
  const hay = `${ev.text || ''}\n${ev.module || ''}\n${ev.model || ''}\n#${ev.seq || 0}`.toLowerCase();
  for (let i = 0; i < terms.length; i++) {
    if (!hay.includes(terms[i])) return false;
  }
  return true;
}

export function parseLiveSearchQuery(raw, signalMask, noiseMask) {
  let includeMask = 0;
  let excludeMask = 0;
  let hasExplicitFilter = false;
  const freeTerms = [];
  const subOpMap = {
    status: 1 << 0,
    think: 1 << 1,
    thinking: 1 << 1,
    tool: 1 << 2,
    lean: 1 << 3,
    built: 1 << 4,
    build: 1 << 4,
    error: 1 << 5,
    err: 1 << 5,
    sorry: 1 << 6,
    axiom: 1 << 7,
    axioms: 1 << 7,
    warn: 1 << 8,
    warning: 1 << 8,
    note: 1 << 9,
    hint: 1 << 10,
    step: 1 << 11,
    dispatch: 1 << 12,
    dispatches: 1 << 12,
    milestone: 1 << 12,
    milestones: 1 << 12,
    major: 1 << 12,
    signal: signalMask,
    noise: noiseMask,
  };
  for (const tok of String(raw || '').trim().split(/\s+/).filter(Boolean)) {
    const low = tok.toLowerCase();
    if (low.startsWith('is:') && subOpMap[low.slice(3)]) {
      includeMask |= subOpMap[low.slice(3)];
      hasExplicitFilter = true;
    } else if (low.startsWith('-is:') && subOpMap[low.slice(4)]) {
      excludeMask |= subOpMap[low.slice(4)];
      hasExplicitFilter = true;
    } else {
      freeTerms.push(tok);
    }
  }
  return { freeQuery: freeTerms.join(' '), includeMask, excludeMask, hasExplicitFilter };
}

export function buildDispatchOnlyItems(dispatchMap, freeQuery, subDispatch = 12) {
  const terms = String(freeQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  if (dispatchMap && dispatchMap.size) {
    for (const ev of dispatchMap.values()) {
      if (ev && matchesAllQueryTerms(ev, terms)) out.push(ev);
    }
    out.sort((a, b) => ((Number(b.seq) || 0) - (Number(a.seq) || 0)) || ((Number(b.ts) || 0) - (Number(a.ts) || 0)));
  }
  return out.map((ev) => ({ type: 'ev', ev, sub: subDispatch, inFold: false }));
}

export function mergeServerDispatchesIntoItems(items, dispatchMap, freeQuery, subDispatch = 12) {
  if (!dispatchMap || !dispatchMap.size) return items;
  const seen = new Set();
  for (let i = 0; i < items.length; i++) {
    const s = Number(items[i]?.ev?.seq) || 0;
    if (s > 0) seen.add(s);
  }
  const terms = String(freeQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  let added = false;
  const next = items.slice();
  for (const [seq, ev] of dispatchMap) {
    if ((seq > 0 && seen.has(seq)) || !ev || !matchesAllQueryTerms(ev, terms)) continue;
    next.push({ type: 'ev', ev, sub: subDispatch, inFold: false });
    added = true;
  }
  if (!added) return items;
  next.sort((a, b) => ((Number(b?.ev?.seq ?? b?.maxSeq) || 0) - (Number(a?.ev?.seq ?? a?.maxSeq) || 0)) || ((Number(b?.ev?.ts ?? b?.latestTs) || 0) - (Number(a?.ev?.ts ?? a?.latestTs) || 0)));
  return next;
}

/**
 * What the DISPATCH view says about the `count` dispatches in its list. `state` is that of `createRoomDispatchLoader`.
 * A list that could not be loaded is not an empty one, and the server sends no total, only whether there are more.
 */
export function describeDispatches(count, state, query, num = String) {
  const all = Boolean(state?.loadedInitial && !state.backfilling && !state.hasMoreBefore);
  const shown = `${num(count)} dispatch${count === 1 ? '' : 'es'}${all ? '' : ' so far'}`;
  const tip = `${num(count)} major dispatches & milestones ${all ? 'across forever log' : 'so far'}`;
  const none = `No matching dispatches for "${query}"${all ? '' : ' so far'}.`;
  if (state?.loading) {
    return { shown, tip, summary: count ? `${shown} · loading…` : 'LOADING DISPATCHES…', empty: 'Loading major dispatches & milestones from forever log…' };
  }
  if (!state?.loadedInitial) {
    return { shown, tip, summary: count ? `${shown} · REST NOT LOADED` : 'DISPATCHES NOT LOADED', empty: 'Could not load the dispatches of this room. Choose the filter again to retry.' };
  }
  if (state.backfilling) return { shown, tip, summary: `${shown} · indexing…`, empty: 'Indexing historical dispatches across forever log…' };
  return { shown, tip, summary: `${shown} · DISPATCH`, empty: query ? none : 'No [DISPATCH] milestones recorded in this room yet.' };
}

const DISPATCH_TRIG_LABELS = {
  checkpoint: 'CHECKPOINT',
  build_wave: 'BUILD WAVE',
  breakthrough: 'BREAKTHROUGH',
  focus_checkpoint: 'FOCUS CHECK-IN',
  corpus_sync: 'CORPUS SYNC',
  milestone: 'MILESTONE',
  session_summary: 'SESSION SUMMARY',
  milestone_threshold: 'MILESTONE',
  epistemic_threshold: 'THRESHOLD',
};

export function parseDispatchEvent(text, fallbackMod = '') {
  const raw = String(text || '').trim();
  if (!raw || !/^\[DISPATCH(?:\|[a-z0-9_-]+)?\]/i.test(raw)) return null;
  const m = /^\[DISPATCH(?:\|([a-z0-9_-]+))?\]\s*(.+)$/is.exec(raw);
  if (!m) return null;
  const trigger = (m[1] || 'checkpoint').toLowerCase();
  const rest = m[2].trim();
  const parts = rest.split(/\s*\|\s*/).filter(Boolean);
  let module = fallbackMod || '';
  let title = '';
  let delta = '';
  let obstacle = '';
  let breakthrough = '';
  let summary = '';
  let physics = '';
  let journal = '';
  let doc = '';
  let verify = '';
  let lab = '';
  let soc = '';
  let os = '';
  let engine = '';
  let metal = '';

  const loose = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const kv = /^(title|delta|obstacle|breakthrough|summary|physics|mod|module|journal|doc|article|verify|lab|soc|os|engine|metal)=(.+)$/i.exec(p);
    if (kv) {
      const k = kv[1].toLowerCase();
      const v = kv[2].trim();
      if (k === 'title') title = v;
      else if (k === 'delta') delta = v;
      else if (k === 'obstacle') obstacle = v;
      else if (k === 'breakthrough') breakthrough = v;
      else if (k === 'summary') summary = v;
      else if (k === 'physics') physics = v;
      else if (k === 'mod' || k === 'module') module = v;
      else if (k === 'journal') journal = v.replace(/^#journal\/?/i, '') || 'latest';
      else if (k === 'doc' || k === 'article') doc = v;
      else if (k === 'verify') verify = v.replace(/^#verify\/?/i, '');
      else if (k === 'lab') lab = v.replace(/^#lab\/?/i, '') || 'bell';
      else if (k === 'soc') soc = v.replace(/^#soc\/?/i, '') || 'soc';
      else if (k === 'os') os = v.replace(/^#(?:os|riscv)\/?/i, '') || 'os';
      else if (k === 'engine') engine = v.replace(/^#engine\/?/i, '') || 'engine';
      else if (k === 'metal') metal = v.replace(/^metal:/i, '').replace(/^\/+/, '');
    } else if (i === 0 && /^(?:PhysProof|PhysProofSoC|VerifiedMetal|LeanOS|ClassicalInfo|QuantumInfo|EllipticPdes)[A-Za-z0-9_.]*$/.test(p)) {
      module = p;
    } else {
      loose.push(p);
    }
  }
  if (!summary && loose.length) summary = loose.join(' · ');
  const leaf = module ? (module.split('.').pop() || module) : '';
  let docRepo = '';
  let docPath = '';
  if (doc) {
    const cIdx = doc.indexOf(':');
    if (cIdx > 0 && /^(?:physproof|system|live|forge|metal)$/i.test(doc.slice(0, cIdx))) {
      docRepo = doc.slice(0, cIdx).toLowerCase();
      docPath = doc.slice(cIdx + 1).replace(/^\/+/, '');
    } else {
      docRepo = 'physproof';
      docPath = doc.replace(/^\/+/, '');
    }
  }
  return {
    trigger,
    triggerLabel: DISPATCH_TRIG_LABELS[trigger] || trigger.replace(/_/g, ' ').toUpperCase(),
    module,
    leaf,
    title,
    delta,
    obstacle,
    breakthrough,
    summary,
    physics,
    journal,
    doc,
    docRepo,
    docPath,
    verify,
    lab,
    soc,
    os,
    engine,
    metal,
    raw,
  };
}
