import assert from 'node:assert/strict';
import test from 'node:test';

// As much of a browser as createTelemetryUi() needs.
class Node {
  constructor(tag = 'div') {
    Object.assign(this, { tagName: tag.toUpperCase(), children: [], dataset: {}, className: '', hidden: false, value: '', scrollTop: 0, clientHeight: 400, clientWidth: 600, listeners: {}, text: '' });
    this.style = { setProperty() {}, removeProperty() {} };
    const names = () => new Set(this.className.split(' ').filter(Boolean));
    this.classList = {
      add: (...cs) => { this.className = [...new Set([...names(), ...cs])].join(' '); },
      remove: (...cs) => { this.className = [...names()].filter((c) => !cs.includes(c)).join(' '); },
      toggle: (c, on = !names().has(c)) => { this.classList[on ? 'add' : 'remove'](c); return on; },
      contains: (c) => names().has(c),
    };
  }
  get childNodes() { return this.children; }
  get firstChild() { return this.children[0] || null; }
  get textContent() { return this.text + this.children.map((c) => c.textContent).join(''); }
  set textContent(v) { this.children = []; this.text = String(v); }
  append(...xs) { for (const x of xs) this.children.push(...(x instanceof Node && x.tagName === '#FRAGMENT' ? x.children : [x instanceof Node ? x : Object.assign(new Node('#text'), { text: String(x) })])); }
  appendChild(x) { this.append(x); return x; }
  prepend(x) { this.children.unshift(x); }
  insertBefore(x) { this.children.unshift(x); return x; }
  replaceChildren(...xs) { this.children = []; this.text = ''; this.append(...xs); }
  setAttribute() {}
  setAttributeNS() {}
  getAttribute() { return null; }
  removeAttribute() {}
  querySelector() { return null; }
  querySelectorAll() { return []; }
  closest() { return null; }
  scrollIntoView() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 400 }; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  click() { for (const fn of this.listeners.click || []) fn({ target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }); }
  all(cls) { return [...(this.classList.contains(cls) ? [this] : []), ...this.children.flatMap((c) => c.all(cls))]; }
}

function makeStore() {
  const evs = new Map();
  let order = [];
  return {
    seqs: () => [...evs.keys()].sort((a, b) => a - b),
    push(seq, _ts, _kind, _flags, _text, ev) { return evs.has(seq) ? false : Boolean(evs.set(seq, ev)); },
    pushBatch(items) { return items.filter((it) => this.push(it.seq, 0, 0, 0, '', it.obj)).length; },
    count: () => evs.size,
    get: (i) => evs.get(order[i]),
    quantiles: () => ({ count: 0, min: 0, p50: 0, p95: 0, p99: 0, max: 0, mean: 0 }),
    filter() { order = [...evs.keys()].sort((a, b) => b - a); return { hits: order.length, view: Uint32Array.from(order.keys()) }; },
  };
}

const waitFor = async (pred, what) => {
  for (let i = 0; i < 400; i++) {
    if (pred()) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.fail(`did not happen: ${what}`);
};
const event = (seq) => ({ seq, ts: 1766300000000 + seq, kind: 'boot', sid: 's0', colo: 'SJC', browser: 'Chrome', summary: 'x' });
const events = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => event(from + i));
// Session 0 was seen last. The larger the number, the older.
const session = (i) => ({ sid: `s${i}`, last_seen: 1e12 - i, first_seen: 1e12 - i, actor_class: 'human', browser: 'Chrome', os: 'Linux', cpu_arch: 'x86', colo: 'SJC', country: 'US', form_factor: 'desktop', http_proto: 'h3', client: {}, edge: {} });

async function withTelemetryView(fetchImpl, run) {
  const names = ['document', 'window', 'location', 'history', 'localStorage', 'WebSocket', 'fetch', 'requestAnimationFrame', 'cancelAnimationFrame'];
  const before = Object.fromEntries(names.map((n) => [n, Object.getOwnPropertyDescriptor(globalThis, n)]));
  const set = (n, value) => Object.defineProperty(globalThis, n, { value, configurable: true, writable: true });
  const byId = new Map();
  const el = (id) => byId.get(id) || byId.set(id, new Node()).get(id);
  const sockets = [];
  set('document', {
    head: new Node(), body: new Node(), getElementById: el, createElement: (t) => new Node(t), createElementNS: (_n, t) => new Node(t),
    createTextNode: (t) => Object.assign(new Node('#text'), { text: t }), createDocumentFragment: () => new Node('#fragment'), addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
  });
  set('window', { addEventListener() {}, dispatchEvent() {}, devicePixelRatio: 1, innerWidth: 1000, innerHeight: 800, matchMedia: () => ({ matches: false }) });
  set('location', { hash: '#telemetry/web', pathname: '/', search: '' });
  set('history', { replaceState(_state, _title, hash) { location.hash = hash; } });
  set('localStorage', { getItem: () => null, setItem() {} });
  set('requestAnimationFrame', (fn) => setTimeout(fn, 0));
  set('cancelAnimationFrame', clearTimeout);
  set('WebSocket', class {
    static CONNECTING = 0;
    static OPEN = 1;
    constructor() { this.readyState = 1; this.on = {}; sockets.push(this); }
    addEventListener(type, fn) { this.on[type] = fn; }
    send() {}
    close() { this.readyState = 3; this.on.close?.({}); }
    receive(msg) { this.on.message({ data: JSON.stringify(msg) }); }
  });
  const urls = [];
  set('fetch', async (u) => {
    const url = new URL(String(u), 'https://example.invalid');
    urls.push(url.pathname + url.search);
    return fetchImpl(url) || { ok: false, status: 404 };
  });
  const store = makeStore();
  let mode = 'telemetry';
  try {
    const { createTelemetryUi } = await import('../public/telemetry_ui.js');
    const ui = createTelemetryUi({
      el, fmtNum: String, fmtDateClock: String, fmtLocalYmdHm: String, fmtFullLocalUtc: String, fmtAgo: String, getLocalTzShort: () => 'UTC',
      rootWsUrl: () => 'wss://example.invalid', isPageVisible: () => true, applyFreshGlow: () => false, stampFreshBatch() {}, assetUrl: () => 'data:text/javascript,',
      loadLogWasmFactory: async () => ({ createWasmLogStore: async () => store }), getCurrentMode: () => mode, setSharedSparkWasm() {}, onSparkWasmReady() {},
      ensureLiveUiLoaded: async () => null, getMeta: () => null, onBuildSnapshot() {}, onBuildDelta() {}, setAgentsOpen() {}, switchView() {},
    });
    await run({ ui, el, sockets, urls, store, leave() { mode = 'index'; ui.deactivate(); }, enter() { mode = 'telemetry'; ui.activate(); } });
    mode = 'index';
    ui.deactivate();
    await new Promise((r) => setTimeout(r, 320)); // the last planned drawing
  } finally {
    for (const n of names) if (before[n]) Object.defineProperty(globalThis, n, before[n]); else delete globalThis[n];
  }
}
const json = (doc) => ({ ok: true, status: 200, json: async () => doc });

test('more events than one snapshot holds, missed while the view was away, are loaded when it comes back', async () => {
  let fails = 1;
  const server = (url) => {
    if (url.searchParams.get('log') !== 'telemetry' || !url.searchParams.has('after_seq')) return null;
    const after = Number(url.searchParams.get('after_seq'));
    // One page works, the next request fails once: the rest must come with the next snapshot.
    if (after === 1010 && fails-- > 0) return { ok: false, status: 500 };
    const page = events(after + 1, Math.min(after + 1000, 2600));
    return json({ events: page, has_more_after: after + 1000 < 2600 });
  };
  await withTelemetryView(server, async ({ sockets, store, urls, leave, enter }) => {
    enter();
    await waitFor(() => sockets.length === 1, 'first connection');
    sockets[0].receive({ type: 'snapshot', events: events(1, 10).reverse(), has_more_events: false, has_more_sessions: false });
    await waitFor(() => store.count() === 10, 'first snapshot');
    assert.ok(!urls.some((u) => u.includes('after_seq')), 'nothing was missed yet');
    leave();
    enter();
    await waitFor(() => sockets.length === 2, 'second connection');
    sockets[1].receive({ type: 'snapshot', events: events(2201, 2500).reverse(), has_more_events: true, has_more_sessions: false });
    await waitFor(() => urls.some((u) => u.includes('after_seq=1010')), 'the request that fails');
    assert.equal(store.count(), 1310, 'one page of the missed events');
    leave();
    enter();
    await waitFor(() => sockets.length === 3, 'third connection');
    sockets[2].receive({ type: 'snapshot', events: events(2301, 2600).reverse(), has_more_events: true, has_more_sessions: false });
    await waitFor(() => store.count() === 2600, 'all missed events');
    assert.deepEqual(store.seqs(), events(1, 2600).map((e) => e.seq));
  });
});

test('the sessions after the first page are asked from its end, not from the number of sessions known', async () => {
  const total = 620;
  const server = (url) => {
    if (url.searchParams.get('log') !== 'sessions') return null;
    const offset = Number(url.searchParams.get('offset'));
    return json({ sessions: Array.from({ length: Math.min(500, total - offset) }, (_, i) => session(offset + i)), has_more: false });
  };
  await withTelemetryView(server, async ({ el, sockets, urls, enter }) => {
    enter();
    await waitFor(() => sockets.length === 1, 'connection');
    sockets[0].receive({
      type: 'snapshot', events: [event(1)], has_more_events: false, has_more_sessions: true,
      sessions: Array.from({ length: 500 }, (_, i) => session(i)), recent_agents: Array.from({ length: 10 }, (_, i) => session(600 + i)),
    });
    await waitFor(() => el('tel-cohort-all').textContent === `ALL (${total})`, 'all sessions loaded');
    assert.deepEqual(urls.filter((u) => u.includes('log=sessions')), ['/?log=sessions&limit=500&offset=500']);
  });
});

test('a view that was left after a lost connection does not reconnect until it is opened again', async () => {
  await withTelemetryView(() => null, async ({ sockets, leave, enter }) => {
    enter();
    await waitFor(() => sockets.length === 1, 'first connection');
    sockets[0].close(); // plans a new connection in 2 s
    leave();
    await new Promise((r) => setTimeout(r, 2300));
    assert.equal(sockets.length, 1, 'no connection while another view is shown');
    enter();
    await waitFor(() => sockets.length === 2, 'connection on return');
  });
});

test('an opened breakout in the session inspector stays open when a visitor sends an event', async () => {
  await withTelemetryView(() => null, async ({ el, sockets, enter }) => {
    enter();
    await waitFor(() => sockets.length === 1, 'connection');
    sockets[0].receive({ type: 'snapshot', events: [event(1)], has_more_events: false, has_more_sessions: false, sessions: [session(0), session(1)] });
    const inspector = el('inspector');
    await waitFor(() => inspector.all('insp-agg-pill').length > 1, 'inspector drawn');
    const pill = inspector.all('insp-agg-pill')[1];
    pill.click();
    assert.equal(inspector.all('insp-agg-breakout')[1].hidden, false);
    sockets[0].receive({ type: 'update', session: session(1), event: event(2) });
    await waitFor(() => inspector.all('insp-agg-pill')[1] !== pill, 'inspector drawn again');
    assert.deepEqual(inspector.all('insp-agg-breakout').map((b) => b.hidden).slice(0, 3), [true, false, true]);
    assert.ok(inspector.all('insp-agg-pill')[1].classList.contains('is-open'));
  });
});

test('an archive summary that fails to load is reported as such', async () => {
  await withTelemetryView((url) => (url.searchParams.get('log') === 'archive' ? { ok: false, status: 500 } : null), async ({ el, enter }) => {
    enter();
    await waitFor(() => el('tel-archive-stats').textContent, 'archive text');
    assert.match(el('tel-archive-stats').textContent, /could not be loaded/);
    assert.doesNotMatch(el('tel-archive-stats').textContent, /active/);
  });
});
