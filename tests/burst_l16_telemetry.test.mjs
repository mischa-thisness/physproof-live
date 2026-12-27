import assert from 'node:assert/strict';
import test from 'node:test';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** Starts public/telemetry.js in a made-up browser. Nothing is sent: every request goes to the given answer function. */
async function startIn({ ua = MAC, answer = () => null, onMeta = null, curMeta = null }) {
  const page = { listeners: {}, observers: {}, sent: [], timers: new Map(), later: [] };
  let nextTimer = 1;
  const on = (type, fn) => (page.listeners[type] ||= []).push(fn);
  const globals = {
    window: {
      innerWidth: 1200, innerHeight: 800, outerWidth: 1200, outerHeight: 800, devicePixelRatio: 1,
      addEventListener: on, requestIdleCallback: () => {},
    },
    document: { visibilityState: 'visible', fonts: [], addEventListener: on },
    screen: { width: 1200, height: 800, availWidth: 1200, availHeight: 800, colorDepth: 24 },
    location: { pathname: '/', hash: '' },
    navigator: { userAgent: ua, language: 'en' },
    matchMedia: () => ({ matches: false }),
    sessionStorage: { getItem: () => 'test-session', setItem() {} },
    requestAnimationFrame: (fn) => setImmediate(() => fn(performance.now())),
    PerformanceObserver: class {
      constructor(cb) { this.cb = cb; }
      observe({ type }) { page.observers[type] = (entries) => this.cb({ getEntries: () => entries }); }
    },
    setInterval: (fn) => { page.timers.set(nextTimer, fn); return nextTimer++; },
    clearInterval: (id) => page.timers.delete(id),
    setTimeout: (fn) => { page.later.push(fn); return 0; },
    clearTimeout: () => {},
    fetch: async (url, opts = {}) => {
      if (opts.method === 'POST') { page.sent.push(JSON.parse(opts.body)); return { ok: true }; }
      return answer(url, opts) || { ok: false, status: 404 };
    },
  };
  const before = Object.fromEntries(Object.keys(globals).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  for (const [k, value] of Object.entries(globals)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  page.restore = () => {
    for (const [k, d] of Object.entries(before)) {
      if (d) Object.defineProperty(globalThis, k, d);
      else delete globalThis[k];
    }
  };
  page.fire = (type, ev = {}) => page.listeners[type].forEach((fn) => fn(ev));
  page.tick = async () => { for (const fn of [...page.timers.values()]) fn(); for (let i = 0; i < 20; i++) await settle(); };
  const { startTelemetry } = await import('../public/telemetry.js');
  startTelemetry({}, null, onMeta, curMeta);
  for (let i = 0; i < 60; i++) await settle();
  return page;
}

test('an iPhone is recorded as iOS and a Mac as macOS', async () => {
  for (const [ua, os] of [[IPHONE, 'iOS'], [MAC, 'macOS']]) {
    const page = await startIn({ ua });
    try {
      assert.equal(page.sent.find((p) => p.kind === 'boot')?.os, os);
    } finally {
      page.restore();
    }
  }
});

test('one interaction with several events counts once in the reported INP', async () => {
  const page = await startIn({});
  try {
    const events = [];
    for (let i = 0; i < 50; i++) events.push({ interactionId: 1000 + i * 7, duration: 1000 - i * 10 });
    for (let i = 50; i < 300; i++) for (let k = 0; k < 3; k++) events.push({ interactionId: 1000 + i * 7, duration: 24 });
    events.push({ interactionId: 1000 + 300 * 7, duration: 600 });
    page.observers.event(events);
    page.fire('pagehide');
    // 301 interactions: the 98th percentile is the 7th slowest, 1000 - 6 * 10
    assert.equal(page.sent.find((p) => p.kind === 'leave').inpMs, 940);
  } finally {
    page.restore();
  }
});

test('a failed download of the rows leaves the old page in place and is tried again', async () => {
  let cur = { head_sha: 'old', bin_sha256: 'bin-old', stats: { total_theorems: 1 } };
  const fresh = { head_sha: 'new', bin_sha256: 'bin-new', stats: { total_theorems: 2 } };
  const calls = [];
  let binWorks = false;
  const page = await startIn({
    curMeta: () => cur,
    onMeta: (m, bin) => { cur = m; calls.push([m.head_sha, bin]); },
    answer: (url, opts) => {
      if (url === '/meta.json') {
        if (opts.headers?.['If-None-Match'] === 'etag-new') return { ok: false, status: 304 };
        return { ok: true, status: 200, headers: new Headers({ ETag: 'etag-new' }), json: async () => fresh };
      }
      if (url.startsWith('/physproof.bin')) {
        if (!binWorks) throw new Error('offline');
        return { ok: true, arrayBuffer: async () => 'rows' };
      }
      return null;
    },
  });
  try {
    await page.tick();
    await page.tick();
    assert.deepEqual(calls, [], 'the new header must not appear above the old rows');
    binWorks = true;
    await page.tick();
    await page.tick();
    assert.deepEqual(calls, [['new', 'rows']]);
    await page.tick();
    await page.tick();
    assert.equal(calls.length, 1, 'an unchanged corpus is not loaded again');
  } finally {
    page.restore();
  }
});

test('a page restored by Back/Forward starts its timer again and reports back', async () => {
  const page = await startIn({});
  try {
    await page.tick();
    page.fire('pagehide');
    assert.equal(page.timers.size, 0);
    const n = page.sent.length;
    page.fire('pageshow', { persisted: false });
    assert.equal(page.timers.size, 0);
    page.fire('pageshow', { persisted: true });
    assert.equal(page.timers.size, 1);
    assert.equal(page.sent.length, n + 1);
    assert.ok(['heartbeat', 'vitals'].includes(page.sent.at(-1).kind));
  } finally {
    page.restore();
  }
});
