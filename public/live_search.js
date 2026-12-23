// Lazy server-paged, 250ms-debounced, AbortController-cancelled search helper for live rooms.
// Searches ONLY visible rooms using /?log=live&room=<r>&q=<q> (and /?log=telemetry&q=<q>),
// paging cleanly backward via next_before_seq with zero truncation, deletion, or caps.

export function buildLiveSearchUrl({ room, isTelemetryHub, query, beforeSeq = 0, limit = 200 }) {
  const qs = new URLSearchParams();
  if (isTelemetryHub) {
    qs.set('log', 'telemetry');
  } else {
    qs.set('log', 'live');
    qs.set('room', room);
  }
  qs.set('q', query);
  qs.set('limit', String(limit));
  if (beforeSeq > 0) qs.set('before_seq', String(beforeSeq));
  return `/?${qs.toString()}`;
}

export function createRoomServerSearcher({
  room,
  isTelemetryHub = false,
  debounceMs = 250,
  pageLimit = 200,
  maxEmptyScansPerBurst = 12,
  isVisible = () => true,
  normalizeEvent = (e) => e,
  onBatch = () => {},
  onStateChange = () => {},
}) {
  let timer = null;
  let activeAbort = null;
  let reqSeq = 0;
  let activeQuery = '';
  let nextBeforeSeq = 0;
  let hasMoreBefore = false;
  let searching = false;

  function cancelPending() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    searching = false;
  }

  async function runPageBurst(q, mySeq, cursorStart) {
    if (!q || !isVisible()) return;
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
    }
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeAbort = ctl;
    searching = true;
    onStateChange({ searching: true, hasMoreBefore, nextBeforeSeq, query: q });

    let cursor = cursorStart;
    let emptyScans = 0;
    let hitsAdded = 0;
    try {
      while (mySeq === reqSeq && isVisible() && (!ctl || !ctl.signal.aborted)) {
        const url = buildLiveSearchUrl({ room, isTelemetryHub, query: q, beforeSeq: cursor, limit: pageLimit });
        const res = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
        if (!res.ok || mySeq !== reqSeq) break;
        const page = await res.json();
        if (mySeq !== reqSeq || (ctl && ctl.signal.aborted)) break;

        const rawEvs = Array.isArray(page.events) ? page.events : [];
        const evs = isTelemetryHub ? rawEvs.map(normalizeEvent) : rawEvs;
        if (evs.length > 0) {
          hitsAdded += evs.length;
          onBatch(evs, page);
        }

        const nextCur = Number(page.next_before_seq) || (rawEvs.length ? Number(rawEvs[0].seq) || 0 : 0);
        hasMoreBefore = Boolean(page.has_more_before && nextCur > 0 && (cursor === 0 || nextCur < cursor));
        nextBeforeSeq = hasMoreBefore ? nextCur : 0;

        if (!hasMoreBefore) break;
        if (hitsAdded > 0) break; // Found matches for this page; wait for user scroll/load-more for older pages
        cursor = nextBeforeSeq;
        emptyScans += 1;
        if (emptyScans >= maxEmptyScansPerBurst) break;
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        // Non-abort network error leaves cursor resumable
      }
    } finally {
      if (activeAbort === ctl) activeAbort = null;
      if (mySeq === reqSeq) {
        searching = false;
        onStateChange({ searching: false, hasMoreBefore, nextBeforeSeq, query: q });
      }
    }
  }

  function schedule(qRaw) {
    const q = String(qRaw || '').trim();
    reqSeq += 1;
    const mySeq = reqSeq;
    cancelPending();
    activeQuery = q;
    nextBeforeSeq = 0;
    hasMoreBefore = false;
    onStateChange({ searching: false, hasMoreBefore: false, nextBeforeSeq: 0, query: q });
    if (!q || !isVisible()) return;
    timer = setTimeout(() => {
      timer = null;
      if (mySeq !== reqSeq || !isVisible()) return;
      runPageBurst(q, mySeq, 0);
    }, debounceMs);
  }

  function loadNextPage() {
    if (!activeQuery || !hasMoreBefore || searching || !isVisible() || nextBeforeSeq <= 0) return false;
    runPageBurst(activeQuery, reqSeq, nextBeforeSeq);
    return true;
  }

  return {
    schedule,
    loadNextPage,
    cancel: () => { reqSeq += 1; cancelPending(); },
    getState: () => ({ query: activeQuery, searching, hasMoreBefore, nextBeforeSeq }),
  };
}

export function buildLiveDispatchUrl({ room, beforeSeq = 0, limit = 200 }) {
  const qs = new URLSearchParams();
  qs.set('log', 'live');
  qs.set('room', room);
  qs.set('kind', 'dispatch');
  qs.set('limit', String(limit));
  if (beforeSeq > 0) qs.set('before_seq', String(beforeSeq));
  return `/?${qs.toString()}`;
}

export function createRoomDispatchLoader({
  room,
  pageLimit = 200,
  pollDelayMs = 1500,
  maxBackfillPolls = 25,
  isVisible = () => true,
  onEvents = () => {},
  onStateChange = () => {},
}) {
  let loadedInitial = false;
  let loading = false;
  let backfilling = false;
  let hasMoreBefore = false;
  let nextBeforeSeq = 0;
  let activeAbort = null;
  let pollTimer = null;
  let pollCount = 0;
  let gen = 0;

  const emitState = () => onStateChange({ loadedInitial, loading, backfilling, hasMoreBefore, nextBeforeSeq });

  function cancel() {
    gen += 1;
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    if (loading) {
      loading = false;
      emitState();
    }
  }

  async function fetchPage(beforeSeq = 0) {
    if (!isVisible() || loading) return false;
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    const myGen = gen;
    const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    activeAbort = ctl;
    loading = true;
    emitState();
    let ok = false;
    try {
      const url = buildLiveDispatchUrl({ room, beforeSeq, limit: pageLimit });
      const res = await fetch(url, ctl ? { signal: ctl.signal } : undefined);
      if (!res.ok || myGen !== gen || (ctl && ctl.signal.aborted)) return false;
      const page = await res.json();
      if (myGen !== gen || (ctl && ctl.signal.aborted)) return false;
      const evs = Array.isArray(page.events) ? page.events : [];
      loadedInitial = true;
      backfilling = Boolean(page.dispatch_backfilling);
      const nextCur = Number(page.next_before_seq) || (evs.length ? Number(evs[0].seq) || 0 : 0);
      hasMoreBefore = Boolean(page.has_more_before && (backfilling || (nextCur > 0 && (beforeSeq === 0 || nextCur < beforeSeq))));
      nextBeforeSeq = hasMoreBefore ? nextCur : 0;
      ok = true;
      onEvents(evs, page);
      if (backfilling && pollCount < maxBackfillPolls && isVisible()) {
        pollTimer = setTimeout(() => {
          pollTimer = null;
          if (myGen !== gen || !isVisible()) return;
          pollCount += 1;
          fetchPage(0);
        }, pollDelayMs);
      } else if (!backfilling) {
        pollCount = 0;
      }
    } catch (_) {
    } finally {
      if (activeAbort === ctl) activeAbort = null;
      if (myGen === gen) {
        loading = false;
        emitState();
      }
    }
    return ok;
  }

  function ensureLoaded() {
    if (!isVisible() || loading) return false;
    if (loadedInitial && !backfilling) return false;
    fetchPage(0);
    return true;
  }

  function loadNextPage() {
    if (!isVisible() || loading || !hasMoreBefore) return false;
    fetchPage(backfilling && nextBeforeSeq <= 0 ? 0 : nextBeforeSeq);
    return true;
  }

  async function loadAll(maxPages = 20) {
    let pages = 0;
    while (isVisible() && pages < maxPages) {
      if (!loadedInitial) {
        const ok = await fetchPage(0);
        if (!ok) break;
      } else if (hasMoreBefore && nextBeforeSeq > 0) {
        const prevCur = nextBeforeSeq;
        const ok = await fetchPage(prevCur);
        if (!ok || nextBeforeSeq === prevCur) break;
      } else {
        break;
      }
      pages += 1;
    }
  }

  return {
    ensureLoaded,
    loadNextPage,
    loadAll,
    cancel,
    getState: () => ({ loadedInitial, loading, backfilling, hasMoreBefore, nextBeforeSeq }),
  };
}

export async function runOlderHistoryHydration({
  ch,
  room,
  opts,
  maxPages = Infinity,
  ensureWasmStore,
  ingestBatch,
  normalizeTelemetryEvent,
  livePaneEl,
  rebuildIndexAndOffsets,
  updateHistoryFooter,
}) {
  if (ch.hydratedAll) return;
  if (ch.hydrating && ch.hydratePromise) {
    ch.targetPages = Math.max(ch.targetPages, maxPages);
    return ch.hydratePromise;
  }
  ch.hydrating = true;
  ch.targetPages = maxPages;
  if (ch.searcher) ch.searcher.cancel();
  if (ch.hydrateAbort) {
    try { ch.hydrateAbort.abort(); } catch (_) {}
  }
  ch.hydrateAbort = new AbortController();
  const { signal } = ch.hydrateAbort;
  updateHistoryFooter();
  let pagesFetched = 0;
  let pendingAdded = 0;
  let pendingBackfillEvs = [];
  const run = (async () => {
    try {
      await ensureWasmStore();
      while (ch.wantConnected && !signal.aborted && pagesFetched < ch.targetPages) {
        const cursor = ch.earliestSeq;
        if (cursor <= 1 || (ch.firstServerSeq > 0 && cursor <= ch.firstServerSeq)) {
          ch.hydratedAll = true;
          break;
        }
        const url = opts.isTelemetryHub
          ? `/?log=telemetry&before_seq=${cursor}&limit=1000`
          : `/?log=live&room=${encodeURIComponent(room)}&before_seq=${cursor}&limit=1000`;
        const res = await fetch(url, { signal });
        if (!res.ok) break;
        const page = await res.json();
        if (page.first_seq) ch.firstServerSeq = page.first_seq;
        if (page.total_events) ch.totalServerEvents = page.total_events;
        const rawEvs = Array.isArray(page.events) ? page.events : [];
        const evs = opts.isTelemetryHub ? rawEvs.map(normalizeTelemetryEvent).filter(Boolean) : rawEvs;
        if (!evs.length) {
          ch.hydratedAll = true;
          break;
        }
        const added = ingestBatch(evs);
        pagesFetched++;
        if (added > 0) {
          pendingAdded += added;
          if (opts.onEvents) pendingBackfillEvs.push(...evs);
          if (pagesFetched % 5 === 0) {
            if (livePaneEl.hidden) {
              ch.indexDirty = true;
            } else {
              ch.indexDirty = false;
              rebuildIndexAndOffsets('backfill', 0);
            }
            if (opts.onEvents && pendingBackfillEvs.length) {
              opts.onEvents(pendingBackfillEvs, 'backfill');
              pendingBackfillEvs = [];
            }
            pendingAdded = 0;
          } else {
            updateHistoryFooter();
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
      if (pendingAdded > 0) {
        if (livePaneEl.hidden) {
          ch.indexDirty = true;
        } else {
          ch.indexDirty = false;
          rebuildIndexAndOffsets('backfill', 0);
        }
      }
      if (opts.onEvents && pendingBackfillEvs.length) {
        opts.onEvents(pendingBackfillEvs, 'backfill');
      }
      ch.hydrating = false;
      ch.hydratePromise = null;
      ch.targetPages = 0;
      updateHistoryFooter();
    }
  })();
  ch.hydratePromise = run;
  return run;
}
