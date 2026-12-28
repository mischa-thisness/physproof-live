import assert from 'node:assert/strict';
import test from 'node:test';

// Minimal DOM + browser harness sufficient to instantiate the real createLiveUi() in Node
function makeMockElement(tag = 'div', id = '') {
  const attrs = new Map();
  const listeners = new Map();
  const classes = new Set();
  const el = {
    tagName: tag.toUpperCase(),
    id,
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    title: '',
    scrollTop: 0,
    scrollLeft: 0,
    scrollWidth: 600,
    clientWidth: 600,
    clientHeight: 500,
    scrollHeight: 500,
    width: 300,
    height: 36,
    tabIndex: 0,
    children: [],
    childNodes: [],
    parentElement: null,
    dataset: {},
    style: {
      setProperty() {},
      removeProperty() {},
    },
    className: '',
    classList: {
      add(...cs) {
        for (const c of cs) classes.add(c);
        el.className = [...classes].join(' ');
      },
      remove(...cs) {
        for (const c of cs) classes.delete(c);
        el.className = [...classes].join(' ');
      },
      toggle(c, force) {
        const next = force === undefined ? !classes.has(c) : Boolean(force);
        if (next) classes.add(c);
        else classes.delete(c);
        el.className = [...classes].join(' ');
        return next;
      },
      contains(c) {
        return classes.has(c);
      },
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = listeners.get(type);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const arr = listeners.get(ev.type) || [];
      for (const fn of [...arr]) fn(ev);
      return true;
    },
    click() {
      el.dispatchEvent({ type: 'click', target: el, currentTarget: el, preventDefault() {} });
    },
    appendChild(child) {
      if (child && child._isFrag) {
        for (const c of child.children) el.appendChild(c);
        return child;
      }
      if (child && typeof child === 'object') {
        child.parentElement = el;
        el.children.push(child);
        el.childNodes.push(child);
      }
      return child;
    },
    append(...nodes) {
      for (const n of nodes) el.appendChild(n);
    },
    prepend(...nodes) {
      for (const n of nodes.reverse()) this.insertBefore(n, this.firstChild);
    },
    before(node) {
      node.parentElement = el.parentElement;
    },
    insertBefore(node, ref) {
      if (node && typeof node === 'object') node.parentElement = el;
      const idx = el.children.indexOf(ref);
      if (idx >= 0) el.children.splice(idx, 0, node);
      else el.children.push(node);
      el.childNodes = [...el.children];
      return node;
    },
    replaceChildren(...nodes) {
      el.children = [];
      el.childNodes = [];
      el.append(...nodes);
    },
    querySelector() {
      return null;
    },
    querySelectorAll() {
      return [];
    },
    closest() {
      return null;
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 600, height: 500, right: 600, bottom: 500 };
    },
    getContext() {
      return {
        setTransform() {},
        clearRect() {},
        fillRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        stroke() {},
        fill() {},
        save() {},
        restore() {},
        setLineDash() {},
        fillText() {},
      };
    },
    animate() {
      return { cancel() {} };
    },
    scrollTo({ top = 0 } = {}) {
      el.scrollTop = top;
    },
  };
  return el;
}

function makeTestStore() {
  const bySeq = new Map();
  const records = []; // extIdx -> obj
  return {
    records,
    bySeq,
    sortedSeqs() {
      return [...bySeq.keys()].sort((a, b) => a - b);
    },
    hasSeq(seq) {
      return seq > 0 && bySeq.has(Number(seq));
    },
    push(seq, _ts, _kindNum, _flags, _searchText, obj) {
      const s = Number(seq) || 0;
      if (s > 0 && bySeq.has(s)) return false;
      const idx = records.length;
      records.push(obj);
      if (s > 0) bySeq.set(s, idx);
      return true;
    },
    pushBatch(items) {
      let added = 0;
      for (const it of items) {
        if (this.push(it.seq, it.ts, it.kindNum, it.flags, it.searchText, it.obj)) added++;
      }
      return added;
    },
    count() {
      return records.length;
    },
    minSeq() {
      const ks = this.sortedSeqs();
      return ks.length ? ks[0] : 0;
    },
    maxSeq() {
      const ks = this.sortedSeqs();
      return ks.length ? ks[ks.length - 1] : 0;
    },
    get(idx) {
      return records[idx];
    },
    subtypesView() {
      return new Uint8Array(records.length);
    },
    filterV2(_q, _inc, _exc, orderDesc) {
      const ordered = [...bySeq.entries()]
        .sort((a, b) => (orderDesc ? b[0] - a[0] : a[0] - b[0]))
        .map(([, idx]) => idx);
      return { hits: ordered.length, view: new Uint32Array(ordered) };
    },
  };
}

function makeEvent(seq) {
  return {
    seq,
    ts: 1766300000000 + seq * 10,
    kind: 'lean',
    module: 'PhysProof.Physics.Gravity.PhotonSphere',
    model: 'Gemini Neon',
    text: `event #${seq}`,
  };
}

async function waitFor(pred, timeoutMs = 4000, stepMs = 10) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  throw new Error('Timed out waiting for condition');
}

function installLiveTestHarness({ fetchImpl, onWsCreated }) {
  const orig = {
    document: globalThis.document,
    window: globalThis.window,
    location: globalThis.location,
    WebSocket: globalThis.WebSocket,
    fetch: globalThis.fetch,
    requestAnimationFrame: globalThis.requestAnimationFrame,
    cancelAnimationFrame: globalThis.cancelAnimationFrame,
    ResizeObserver: globalThis.ResizeObserver,
    localStorage: globalThis.localStorage,
  };

  const domById = new Map();
  const getEl = (id) => {
    if (!domById.has(id)) {
      const parent = makeMockElement('div', `${id}-parent`);
      const node = makeMockElement('div', id);
      parent.appendChild(node);
      domById.set(id, node);
    }
    return domById.get(id);
  };

  const docListeners = new Map();
  globalThis.document = {
    visibilityState: 'visible',
    head: makeMockElement('head', 'head'),
    body: makeMockElement('body', 'body'),
    getElementById: getEl,
    createElement: (tag) => makeMockElement(tag),
    createElementNS: (_ns, tag) => makeMockElement(tag),
    createTextNode: (t) => ({ textContent: String(t) }),
    createDocumentFragment: () => ({ _isFrag: true, children: [], append(...xs) { this.children.push(...xs); }, appendChild(x) { this.children.push(x); return x; } }),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(t, fn) {
      if (!docListeners.has(t)) docListeners.set(t, []);
      docListeners.get(t).push(fn);
    },
    removeEventListener() {},
  };

  const winListeners = new Map();
  globalThis.location = { protocol: 'https:', host: 'physproof.thisness.us', origin: 'https://physproof.thisness.us', hash: '#live', pathname: '/' };
  globalThis.window = {
    devicePixelRatio: 1,
    innerWidth: 1440,
    location: globalThis.location,
    matchMedia: () => ({ matches: false }),
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener() {},
    dispatchEvent() { return true; },
  };
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
  };
  globalThis.requestAnimationFrame = (cb) => setTimeout(() => cb(performance.now()), 1);
  globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
  globalThis.ResizeObserver = undefined;

  class MockWebSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;
    constructor(url) {
      this.url = url;
      this.readyState = MockWebSocket.CONNECTING;
      this._listeners = new Map();
      onWsCreated(this);
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, []);
      this._listeners.get(type).push(fn);
    }
    send() {}
    close() {
      if (this.readyState === MockWebSocket.CLOSED) return;
      this.readyState = MockWebSocket.CLOSED;
      for (const fn of [...(this._listeners.get('close') || [])]) fn({});
    }
    _open() {
      this.readyState = MockWebSocket.OPEN;
      for (const fn of [...(this._listeners.get('open') || [])]) fn({});
    }
    _receive(obj) {
      const data = typeof obj === 'string' ? obj : JSON.stringify(obj);
      for (const fn of [...(this._listeners.get('message') || [])]) fn({ data });
    }
  }
  globalThis.WebSocket = MockWebSocket;
  globalThis.fetch = fetchImpl;

  return {
    getEl,
    restore() {
      for (const [k, v] of Object.entries(orig)) {
        if (v === undefined) delete globalThis[k];
        else globalThis[k] = v;
      }
    },
  };
}

function makeMockCtx(harness, stores) {
  const livePaneEl = harness.getEl('live-pane');
  livePaneEl.hidden = false;
  return {
    el: harness.getEl,
    livePaneEl,
    fmtNum: (n) => String(n),
    fmtClock: () => '00:00',
    fmtDateClock: () => '00:00',
    fmtFullLocalUtc: () => 'now',
    getLocalTzShort: () => 'UTC',
    rootWsUrl: (kind, room) => `wss://physproof.thisness.us/?ws=${kind}${room ? `&room=${room}` : ''}`,
    isPageVisible: () => true,
    isCompactViewport: () => false,
    effectiveRunStatus: () => 'running',
    recordBuiltDurationFromEvent: () => {},
    applyFreshGlow: () => {},
    stampFreshBatch: () => {},
    loadLogWasmFactory: async () => ({
      createWasmLogStore: async () => {
        const st = makeTestStore();
        stores.push(st);
        return st;
      },
    }),
    colabByMod: new Map(),
    builtWallByMod: new Map(),
    liveTracesByMod: new Map(),
    liveActiveByMod: new Map(),
    mainTraceFreshAt: new Map(),
    buildSnapshotsByRunId: new Map(),
    recentMainTraceEvents: [],
    recentSocTraceEvents: [],
    siliconTheoryMap: new Map(),
    getRows: () => [],
    getCurrentMode: () => 'index',
    getLatestBuild: () => null,
    getLatestLeanOsBuild: () => null,
    getLiveOnlyFilter: () => false,
    getSortMode: () => 0,
    getColPreset: () => '',
    getBakedLiveSessions: () => null,
    getGraphController: () => null,
    getRiscvController: () => null,
    getSocController: () => null,
    getSharedSparkWasm: () => null,
    scheduleIndexLiveRefresh: () => {},
    setMainSessionActive: () => {},
    setLiveRoomsActive: () => {},
    setLatestBuild: () => {},
    setLatestLeanOsBuild: () => {},
    setSharedSparkWasm: () => {},
    syncIndexLivePresetChrome: () => {},
    mergeLiveActiveModules: () => false,
    updateColumnHeaders: () => {},
    renderPool: () => {},
    runSearch: () => {},
    focusIndexQuery: () => {},
    openLeanViewer: () => {},
    openJournalFocus: () => {},
    openSiliconView: () => {},
    switchView: () => {},
    toggleLive: () => {},
    ensureKernelDrawer: () => {},
    ensureSocManifestLoaded: async () => {},
    ensureTagsManifestLoaded: async () => {},
  };
}

/** The button "↓ First" of a feed: the last one in its search field, which stands after its filters and the lens. */
const firstEntry = (harness, room) => harness.getEl(`live-bar-${room}`).children[2].children.at(-1);

test('Package 2: reconnect after 2,500 missed events closes forward gap exact-once while live events arrive and preserves older history', async () => {
  // Start with 2,000 events (> 1,500 auto-hydration threshold) so older history 1..1700 stays unhydrated until requested
  const serverEvents = Array.from({ length: 2000 }, (_, i) => makeEvent(i + 1));
  const sockets = [];
  const fetchUrls = [];
  const stores = [];

  const harness = installLiveTestHarness({
    fetchImpl: async (url) => {
      const u = new URL(String(url), 'https://physproof.thisness.us');
      fetchUrls.push(u.pathname + u.search);
      if (u.searchParams.get('log') === 'live') {
        const limit = Math.min(1000, Number(u.searchParams.get('limit') || 1000));
        const afterSeq = u.searchParams.has('after_seq') ? Number(u.searchParams.get('after_seq')) : null;
        const beforeSeq = u.searchParams.has('before_seq') ? Number(u.searchParams.get('before_seq')) : null;
        const firstSeq = serverEvents[0].seq;
        const latestSeq = serverEvents[serverEvents.length - 1].seq;
        let evs;
        if (beforeSeq !== null) {
          evs = serverEvents.filter((e) => e.seq < beforeSeq).slice(-limit);
        } else if (afterSeq !== null) {
          evs = serverEvents.filter((e) => e.seq > afterSeq).slice(0, limit);
        } else {
          evs = serverEvents.slice(-limit);
        }
        const firstIn = evs.length ? evs[0].seq : 0;
        const lastIn = evs.length ? evs[evs.length - 1].seq : 0;
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              room: u.searchParams.get('room') || 'main',
              first_seq: firstSeq,
              latest_seq: latestSeq,
              total_events: serverEvents.length,
              has_more_before: evs.length > 0 && firstIn > firstSeq,
              has_more_after: evs.length > 0 && lastIn < latestSeq,
              events: evs,
            };
          },
        };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    },
    onWsCreated(ws) {
      sockets.push(ws);
    },
  });

  let ui = null;
  let livePaneEl = null;
  try {
    const { createLiveUi } = await import(`../public/live_ui.js?pkg2_t1=${Date.now()}`);
    const ctx = makeMockCtx(harness, stores);
    livePaneEl = ctx.livePaneEl;
    ui = createLiveUi(ctx);

    // Open single main room
    ui.setLiveMode('main', { persist: false });
    await waitFor(() => sockets.some((s) => s.url.includes('room=main')));
    const ws1 = sockets.find((s) => s.url.includes('room=main'));
    ws1._open();

    // Server sends initial tail (seq 1701..2000), with seq 1..1700 still unhydrated before it
    ws1._receive({
      type: 'hello',
      session: { active: true, viewers: 1, first_seq: 1, latest_seq: 2000, total_events: 2000 },
      events: serverEvents.slice(1700, 2000),
      has_more_before: true,
      has_more_after: false,
    });
    await waitFor(() => stores.length > 0 && stores[0].count() === 300);
    const mainStore = stores[0];
    assert.equal(mainStore.minSeq(), 1701);
    assert.equal(mainStore.maxSeq(), 2000);

    // 1. Disconnect, add 2,500 events (seq 2001..4500) while disconnected
    ws1.close();
    for (let s = 2001; s <= 4500; s++) serverEvents.push(makeEvent(s));

    // Wait for reconnect socket
    await waitFor(() => sockets.filter((s) => s.url.includes('room=main')).length >= 2, 3000);
    const ws2 = sockets.filter((s) => s.url.includes('room=main'))[1];
    assert.ok(ws2.url.includes('since_seq=2000'), `expected reconnect since_seq=2000, got ${ws2.url}`);
    ws2._open();

    // Server replies with capped 1,000-event replay (seq 2001..3000) + has_more_after: true, has_more_before: false
    ws2._receive({
      type: 'hello',
      session: { active: true, viewers: 1, first_seq: 1, latest_seq: 4500, total_events: 4500 },
      events: serverEvents.slice(2000, 3000),
      has_more_before: false,
      has_more_after: true,
    });

    // Meanwhile 40 MORE live events arrive over WS batch (seq 4501..4540)
    const liveBatch = [];
    for (let s = 4501; s <= 4540; s++) {
      const ev = makeEvent(s);
      serverEvents.push(ev);
      liveBatch.push(ev);
    }
    ws2._receive({ type: 'batch', events: liveBatch });

    // Wait for forward gap-fill to close completely (seq 1701..4540 = 2,840 events)
    await waitFor(() => mainStore.count() >= 2840, 2000);

    // Assert every event 1701..4540 is present exact-once and strictly ordered!
    const seqsAfterGap = mainStore.sortedSeqs();
    assert.equal(seqsAfterGap.length, 2840, `Expected 2840 unique events (1701..4540), got ${seqsAfterGap.length}`);
    assert.equal(mainStore.records.length, 2840, `Expected 0 duplicates, got ${mainStore.records.length} records`);
    for (let i = 0; i < seqsAfterGap.length; i++) {
      assert.equal(seqsAfterGap[i], 1701 + i, `Gap or ordering error at index ${i}: expected ${1701 + i}, got ${seqsAfterGap[i]}`);
    }
    assert.ok(
      fetchUrls.some((u) => u.includes('room=main') && u.includes('after_seq=3000')),
      `Expected forward gap-fill fetch after_seq=3000, got ${JSON.stringify(fetchUrls)}`
    );
    assert.ok(
      fetchUrls.some((u) => u.includes('room=main') && u.includes('after_seq=4000')),
      `Expected second forward gap-fill page after_seq=4000, got ${JSON.stringify(fetchUrls)}`
    );

    // Assert hydratedAll was NOT set to true by reconnect: clicking jump-start MUST fetch older seq 1..1700!
    ui.setFeedFilter('main', 'RAW');
    firstEntry(harness, 'main').click();
    await waitFor(() => mainStore.minSeq() === 1 && mainStore.count() === 4540, 2500);
    const allSeqs = mainStore.sortedSeqs();
    assert.equal(allSeqs.length, 4540);
    assert.equal(mainStore.records.length, 4540);
    for (let i = 0; i < allSeqs.length; i++) {
      assert.equal(allSeqs[i], i + 1);
    }
  } finally {
    if (livePaneEl) livePaneEl.hidden = true;
    ui?.syncLiveConnections();
    harness.restore();
  }
});

test('Package 2: mid-gap disconnect resumes from gap cursor (1500), not live ch.seq (3010)', async () => {
  const serverEvents = Array.from({ length: 500 }, (_, i) => makeEvent(i + 1));
  const sockets = [];
  const stores = [];
  let failFirstGapFetch = true;
  let gapFetchPausedResolve = null;

  const harness = installLiveTestHarness({
    fetchImpl: async (url, init = {}) => {
      const u = new URL(String(url), 'https://physproof.thisness.us');
      if (u.searchParams.get('log') === 'live') {
        const limit = Math.min(1000, Number(u.searchParams.get('limit') || 1000));
        const afterSeq = u.searchParams.has('after_seq') ? Number(u.searchParams.get('after_seq')) : null;
        if (afterSeq === 1500 && failFirstGapFetch) {
          failFirstGapFetch = false;
          // Hold this fetch until the test drops the socket mid-gap, then abort/fail
          await new Promise((resolve) => {
            gapFetchPausedResolve = resolve;
            init.signal?.addEventListener?.('abort', resolve);
          });
          return { ok: false, status: 503, async json() { return {}; } };
        }
        const firstSeq = serverEvents[0].seq;
        const latestSeq = serverEvents[serverEvents.length - 1].seq;
        const evs = afterSeq !== null
          ? serverEvents.filter((e) => e.seq > afterSeq).slice(0, limit)
          : serverEvents.slice(-limit);
        const lastIn = evs.length ? evs[evs.length - 1].seq : 0;
        const firstIn = evs.length ? evs[0].seq : 0;
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              room: 'main',
              first_seq: firstSeq,
              latest_seq: latestSeq,
              total_events: serverEvents.length,
              has_more_before: evs.length > 0 && firstIn > firstSeq,
              has_more_after: evs.length > 0 && lastIn < latestSeq,
              events: evs,
            };
          },
        };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    },
    onWsCreated(ws) {
      sockets.push(ws);
    },
  });

  let ui = null;
  let livePaneEl = null;
  try {
    const { createLiveUi } = await import(`../public/live_ui.js?pkg2_t2=${Date.now()}`);
    const ctx = makeMockCtx(harness, stores);
    livePaneEl = ctx.livePaneEl;
    ui = createLiveUi(ctx);

    ui.setLiveMode('main', { persist: false });
    await waitFor(() => sockets.some((s) => s.url.includes('room=main')));
    const ws1 = sockets.find((s) => s.url.includes('room=main'));
    ws1._open();
    ws1._receive({
      type: 'hello',
      session: { active: true, viewers: 1, first_seq: 1, latest_seq: 500, total_events: 500 },
      events: serverEvents.slice(200, 500),
      has_more_before: true,
      has_more_after: false,
    });
    await waitFor(() => stores.length > 0 && stores[0].count() === 300);
    const mainStore = stores[0];

    // Drop #1, add 2,500 events (501..3000)
    ws1.close();
    for (let s = 501; s <= 3000; s++) serverEvents.push(makeEvent(s));

    await waitFor(() => sockets.filter((s) => s.url.includes('room=main')).length >= 2, 3000);
    const ws2 = sockets.filter((s) => s.url.includes('room=main'))[1];
    ws2._open();
    ws2._receive({
      type: 'hello',
      session: { active: true, viewers: 1, first_seq: 1, latest_seq: 3000, total_events: 3000 },
      events: serverEvents.slice(500, 1500),
      has_more_before: false,
      has_more_after: true,
    });

    // Live batch moves ch.seq up to 3010 while gap 1501..3000 is still open!
    const liveBatch1 = [];
    for (let s = 3001; s <= 3010; s++) {
      const ev = makeEvent(s);
      serverEvents.push(ev);
      liveBatch1.push(ev);
    }
    ws2._receive({ type: 'batch', events: liveBatch1 });
    await waitFor(() => mainStore.maxSeq() === 3010 && gapFetchPausedResolve !== null, 2000);

    // Drop #2 BEFORE gap closes!
    ws2.close();
    gapFetchPausedResolve();

    // Wait for reconnect #3 — MUST request since_seq=1500 (start of gap), NOT 3010!
    await waitFor(() => sockets.filter((s) => s.url.includes('room=main')).length >= 3, 3000);
    const ws3 = sockets.filter((s) => s.url.includes('room=main'))[2];
    assert.ok(
      ws3.url.includes('since_seq=1500'),
      `Mid-gap reconnect MUST resume from gap cursor since_seq=1500, NOT ch.seq (3010); got ${ws3.url}`
    );
    ws3._open();
    ws3._receive({
      type: 'hello',
      session: { active: true, viewers: 1, first_seq: 1, latest_seq: 3010, total_events: 3010 },
      events: serverEvents.slice(1500, 2500),
      has_more_before: false,
      has_more_after: true,
    });

    // Wait for complete recovery of 201..3010 (2,810 events)
    await waitFor(() => mainStore.count() === 2810, 2500);
    const seqs = mainStore.sortedSeqs();
    assert.equal(seqs.length, 2810);
    assert.equal(mainStore.records.length, 2810);
    for (let i = 0; i < seqs.length; i++) {
      assert.equal(seqs[i], 201 + i);
    }
  } finally {
    if (livePaneEl) livePaneEl.hidden = true;
    ui?.syncLiveConnections();
    harness.restore();
  }
});

test('Package 2: telemetryLiveRoom reconnect snapshot does not falsely mark hydratedAll when earlier events remain', async () => {
  const telEvents = Array.from({ length: 120 }, (_, i) => ({
    seq: i + 1,
    ts: 1766300000000 + (i + 1) * 100,
    kind: 'pv',
    sid: `s${i + 1}`,
    colo: 'SJC',
    browser: 'Chrome',
  }));
  const sockets = [];
  const stores = [];
  const fetchUrls = [];

  const harness = installLiveTestHarness({
    fetchImpl: async (url) => {
      const u = new URL(String(url), 'https://physproof.thisness.us');
      fetchUrls.push(u.pathname + u.search);
      if (u.searchParams.get('log') === 'telemetry') {
        const beforeSeq = u.searchParams.has('before_seq') ? Number(u.searchParams.get('before_seq')) : null;
        const evs = beforeSeq !== null ? telEvents.filter((e) => e.seq < beforeSeq) : telEvents.slice(-50);
        const firstIn = evs.length ? evs[0].seq : 0;
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              first_seq: 1,
              latest_seq: telEvents.length,
              total_events: telEvents.length,
              has_more_before: evs.length > 0 && firstIn > 1,
              events: evs,
            };
          },
        };
      }
      return { ok: true, status: 200, async json() { return {}; } };
    },
    onWsCreated(ws) {
      sockets.push(ws);
    },
  });

  let ui = null;
  let livePaneEl = null;
  try {
    const { createLiveUi } = await import(`../public/live_ui.js?pkg2_t3=${Date.now()}`);
    const ctx = makeMockCtx(harness, stores);
    livePaneEl = ctx.livePaneEl;
    ui = createLiveUi(ctx);

    ui.setFeedFilter('telemetry', 'RAW');
    ui.setLiveMode('telemetry', { persist: false });
    await waitFor(() => sockets.some((s) => s.url.includes('ws=telemetry')));
    const ws1 = sockets.find((s) => s.url.includes('ws=telemetry'));
    ws1._open();

    // Initial snapshot has seq 51..100, with 1..50 still older (has_more_events: true)
    ws1._receive({
      type: 'snapshot',
      totals: { first_event_seq: 1, total_events: 100 },
      events: telEvents.slice(50, 100),
      has_more_events: true,
    });
    await waitFor(() => stores.length > 0 && stores[0].count() === 50);
    const telStore = stores[0];
    assert.equal(telStore.minSeq(), 51);

    // Reconnect snapshot sends only newer events 101..120 with has_more_events: false
    ws1.close();
    await waitFor(() => sockets.filter((s) => s.url.includes('ws=telemetry')).length >= 2, 3000);
    const ws2 = sockets.filter((s) => s.url.includes('ws=telemetry'))[1];
    ws2._open();
    ws2._receive({
      type: 'snapshot',
      totals: { first_event_seq: 1, total_events: 120 },
      events: telEvents.slice(100, 120),
      has_more_events: false,
    });
    await waitFor(() => telStore.count() === 70);

    // Older history 1..50 MUST still be fetched on jump-start (not blocked by bogus hydratedAll=true)
    firstEntry(harness, 'telemetry').click();
    await waitFor(() => telStore.minSeq() === 1 && telStore.count() === 120, 1500);
    assert.equal(telStore.count(), 120);
    assert.ok(fetchUrls.some((u) => u.includes('log=telemetry') && u.includes('before_seq=51')));
  } finally {
    if (livePaneEl) livePaneEl.hidden = true;
    ui?.syncLiveConnections();
    harness.restore();
  }
});
