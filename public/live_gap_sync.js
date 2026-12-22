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
  ch.gapFilling = false;
  ch.gapPromise = null;
}

export function shouldMarkTelemetryHydratedAll(msg, ch, evs) {
  if (msg.has_more_events || !evs || !evs.length) return false;
  const firstSrv = Number(msg.totals?.first_event_seq || ch.firstServerSeq || 0);
  if (firstSrv <= 0) return true;
  let minSeq = ch.earliestSeq > 0 ? ch.earliestSeq : 0;
  for (let i = 0; i < evs.length; i++) {
    const s = Number(evs[i]?.seq) || 0;
    if (s > 0 && (minSeq === 0 || s < minSeq)) minSeq = s;
  }
  return minSeq > 0 && minSeq <= firstSrv;
}

export function startForwardGapFill(ch, hooks) {
  if (ch.gapAfterSeq <= 0 || !ch.wantConnected) return null;
  abortForwardGapFill(ch);
  const ctrl = new AbortController();
  ch.gapAbort = ctrl;
  ch.gapFilling = true;
  const { signal } = ctrl;
  hooks.updateHistoryFooter();

  const run = (async () => {
    try {
      await hooks.ensureWasmStore();
      while (ch.wantConnected && !signal.aborted && ch.gapAfterSeq > 0) {
        const cursor = ch.gapAfterSeq;
        const url = `/?log=live&room=${encodeURIComponent(hooks.room)}&after_seq=${cursor}&limit=1000`;
        const res = await fetch(url, { signal });
        if (!res.ok || signal.aborted) break;
        const page = await res.json();
        if (signal.aborted) break;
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
      // Preserve ch.gapAfterSeq on abort or transient failure so reconnect resumes from gap start.
    } finally {
      if (ch.gapAbort === ctrl) ch.gapAbort = null;
      ch.gapFilling = false;
      ch.gapPromise = null;
      hooks.updateHistoryFooter();
    }
  })();

  ch.gapPromise = run;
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
    ch.hydratedAll = true;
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
        const rawEvs = Array.isArray(page.events) ? page.events : [];
        const evs = hooks.isTelemetryHub ? rawEvs.map(hooks.normalizeTelemetryEvent).filter(Boolean) : rawEvs;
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
