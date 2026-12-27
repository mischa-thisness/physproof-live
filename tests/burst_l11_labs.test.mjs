import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const readData = (name) => fs.readFileSync(path.join(ROOT, 'public', name));
const sweepDoc = () => JSON.parse(readData('data/lab-sweep.json'));

/** A small stand-in for the browser: elements that keep text and listeners, canvases that record their dashed paths. */
class El extends EventTarget {
  constructor(tag) {
    super();
    Object.assign(this, { tag, children: [], dataset: {}, attrs: {}, className: '', own: '', value: '', hidden: false, clientWidth: 600, clientHeight: 300, width: 0, height: 0 });
    this.classList = { toggle() {}, add() {}, remove() {}, contains: () => false };
    this.style = {};
  }
  set textContent(v) { this.own = String(v); this.children = []; }
  get textContent() { return this.own + this.children.map((c) => c.textContent).join(' '); }
  append(...kids) { this.children.push(...kids.map((k) => (typeof k === 'string' ? Object.assign(new El('#text'), { own: k }) : k))); }
  appendChild(kid) { this.children.push(kid); return kid; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 600, height: 300 }; }
  replaceChildren(...kids) { this.own = ''; this.children = []; this.append(...kids); }
  prepend(...kids) { this.children.unshift(...kids); }
  remove() {}
  get firstChild() { return this.children[0]; }
  get lastChild() { return this.children.at(-1); }
  get firstElementChild() { return this.children[0]; }
  *walk() { yield this; for (const c of this.children) yield* c.walk(); }
  get childNodes() { return this.children; }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  click() { this.dispatchEvent(new Event('click')); }
  getContext() {
    this.paths ??= [];
    this.ctx ??= new Proxy({ dash: [], pts: [] }, {
      get: (t, k) => {
        if (k in t) return t[k];
        if (k === 'setLineDash') return (d) => { t.dash = d; };
        if (k === 'beginPath') return () => { t.pts = []; };
        if (k === 'moveTo' || k === 'lineTo') return (x, y) => t.pts.push([x, y]);
        if (k === 'stroke') return () => this.paths.push({ color: t.strokeStyle, dashed: t.dash.length > 0, pts: t.pts });
        if (k === 'measureText') return () => ({ width: 10 });
        if (String(k).startsWith('create')) return () => ({ addColorStop() {} });
        return () => {};
      },
      set: (t, k, v) => { t[k] = v; return true; },
    });
    return this.ctx;
  }
}

class FakeSocket extends EventTarget {
  static all = [];
  constructor() { super(); FakeSocket.all.push(this); }
  close() { this.closed = true; }
  send(msg) { this.dispatchEvent(Object.assign(new Event('message'), { data: JSON.stringify(msg) })); }
}

/** Runs `body` with the browser stand-in in place and puts everything back afterwards. */
async function inBrowser(respond, body) {
  const listeners = new Map();
  const win = {
    devicePixelRatio: 1,
    setTimeout: () => 1,
    setInterval: () => 1,
    addEventListener: (type, fn) => listeners.set(type, [...(listeners.get(type) || []), fn]),
    removeEventListener: (type, fn) => listeners.set(type, (listeners.get(type) || []).filter((f) => f !== fn)),
  };
  const sheet = Object.assign(new El('link'), { sheet: {} });
  const fakes = {
    window: win,
    document: {
      hidden: false, head: new El('head'), addEventListener() {}, removeEventListener() {}, getElementById: () => sheet,
      createElement: (tag) => new El(tag), createElementNS: (_, tag) => new El(tag), createTextNode: (t) => Object.assign(new El('#text'), { own: t }),
      querySelector: () => sheet,
    },
    location: { protocol: 'https:', host: 'example.test' },
    WebSocket: FakeSocket,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    fetch: async (url) => {
      const out = respond(String(url));
      if (out === undefined) return new Response('', { status: 500 });
      return new Response(out, { headers: { 'content-type': String(url).includes('.wasm') ? 'application/wasm' : 'application/json' } });
    },
  };
  const before = Object.keys(fakes).map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
  for (const [k, value] of Object.entries(fakes)) Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
  FakeSocket.all = [];
  try {
    await body({ listeners });
  } finally {
    for (const [k, desc] of before) {
      if (desc) Object.defineProperty(globalThis, k, desc);
      else delete globalThis[k];
    }
  }
}

const settle = () => new Promise((resolve) => setImmediate(() => setImmediate(resolve)));
const byText = (root, text) => [...root.walk()].find((el) => el.own === text);
const having = (root, text) => [...root.walk()].find((el) => el.own.includes(text));
const slider = (root, label) => [...root.walk()].find((el) => el.attrs['aria-label']?.includes(label));

async function mountSweep(respond, body) {
  await inBrowser((url) => (url.includes('lab-sweep.json') ? JSON.stringify(sweepDoc()) : respond?.(url)), async (env) => {
    const { mountSweepLabPanel } = await import('../public/lab_sweep.js');
    const root = new El('div');
    const panel = await mountSweepLabPanel(root);
    await settle();
    try {
      await body(root, panel, env);
    } finally {
      panel.destroy();
      await settle();
    }
  });
}

test('sweep replay shows the Kerr events that the log had counted by the chosen frame', async () => {
  const { kerrEventsLogged } = await import('../public/lab_sweep.js');
  const { frames } = sweepDoc();
  assert.deepEqual([0, 13, 14, 20, 34, 398].map((i) => kerrEventsLogged(frames, i)), [0, 0, 1, 9, 50, 50]);
  assert.equal(kerrEventsLogged([{ summary: 'no count here' }], 0), undefined);

  await mountSweep(null, (root) => {
    const scrub = slider(root, 'replay scrubber');
    for (const [idx, shown] of [[34, '50 / 50'], [20, '9 / 50'], [0, '0 / 50']]) {
      scrub.value = String(idx);
      scrub.dispatchEvent(new Event('input'));
      assert.ok(byText(root, shown), `frame ${idx + 1} shows ${shown}`);
      assert.ok(having(root, `${idx + 1} events (forever`), 'the feed ends at the chosen frame');
    }
  });
});

test('sweep: the amber path runs through the fitted grid, and the readout does not contradict its verdict', async () => {
  await mountSweep(null, (root) => {
    const dm = slider(root, 'zero-point shift');
    dm.value = '-0.080';
    dm.dispatchEvent(new Event('input'));
    const readout = having(root, 'd^2(LCDM)').own;
    assert.ok(readout.includes('p=5.55e-2') && readout.includes('INSIDE THE 95% REGION') && !readout.includes('s eff'), readout);

    const amber = [...root.walk()].flatMap((el) => el.paths || []).filter((p) => p.dashed && p.color === 'rgba(255, 184, 0, 0.45)');
    const { grid } = sweepDoc().c4.ellipsoid;
    const [padL, padT, pw, ph] = [46, 14, 600 - 46 - 16, 300 - 14 - 30];
    assert.equal(amber.at(-1).pts.length, grid.length);
    grid.forEach((g, i) => {
      const [x, y] = amber.at(-1).pts[i];
      assert.ok(Math.abs((x - padL) / pw * 0.9 - 1.25 - g.w0) < 1e-9);
      assert.ok(Math.abs((padT + ph - y) / ph * 2.3 - 1.85 - g.wa) < 1e-9);
    });
  });
});

test('sweep: the rings on the phase plane are level sets of the V in the file', async () => {
  const { lyapunovRings } = await import('../public/lab_sweep.js');
  for (const plant of Object.values(sweepDoc().ctrl.systems)) {
    const rings = lyapunovRings(plant);
    assert.equal(rings.length, 4);
    for (const ring of rings) {
      const levels = ring.map(({ q, v }) => plant.p_qq * q * q + 2 * plant.p_qv * q * v + plant.p_vv * v * v);
      assert.ok(Math.max(...levels) - Math.min(...levels) < 1e-12);
      const radii = ring.map(({ q, v }) => Math.hypot(q, v));
      assert.ok(Math.abs(Math.max(...radii) / Math.min(...radii) - 2.48) < 0.02, 'the true shape is 2.48 times longer one way');
      assert.ok(ring.every(({ q, v }) => Math.abs(q) < 1 && Math.abs(v) < 1));
    }
  }
  assert.deepEqual(lyapunovRings({}), [], 'no plant, no rings');
});

test('sweep: the broken control mode keeps its explanation although a drop is on the plane', async () => {
  await mountSweep(null, (root) => {
    assert.ok(having(root, 'DROP (q0='));
    byText(root, 'BREAK: NAIVE IBP').click();
    assert.ok(having(root, 'SHORTCUT ACTIVE (Naive IBP') && !having(root, 'DROP (q0='));
    byText(root, 'HARDENED: BACK-SUBSTITUTING CROWN').click();
    assert.ok(having(root, 'DROP (q0='));
  });
});

test('sweep: past room events are no live packets and show once, also after a reconnect', async () => {
  const event = (seq, trials) => ({ seq, ts: 1766304000000 + seq * 1000, text: `[SWEEP|c3a_mc] lane=C3a|trials=${trials}|summary=packet ${seq}` });
  const past = [event(1, 111), event(2, 222), event(3, 333)];
  await mountSweep((url) => (url.includes('log=live') ? JSON.stringify({ events: past.slice(1) }) : undefined), async (root, panel) => {
    const rows = () => [...root.walk()].filter((el) => /^packet \d+$/.test(el.own)).map((el) => el.own);
    const hello = { type: 'hello', events: past };
    FakeSocket.all[0].send(hello);
    assert.deepEqual(rows(), ['packet 3', 'packet 2', 'packet 1']);
    assert.ok(having(root, '399 FRAMES · 0 LIVE WS'));
    assert.ok(byText(root, '250,000,000 / 250,000,000'), 'an old packet must not replace the final figure');

    FakeSocket.all[0].send({ type: 'batch', events: [event(4, 444)] });
    assert.ok(having(root, '399 FRAMES · 1 LIVE WS') && byText(root, '444 / 250,000,000'));

    panel.setPaused(true);
    panel.setPaused(false);
    await settle();
    FakeSocket.all.at(-1).send({ ...hello, events: [...past, event(4, 444)] });
    assert.deepEqual(rows(), ['packet 4', 'packet 3', 'packet 2', 'packet 1']);
    assert.ok(having(root, '399 FRAMES · 1 LIVE WS'));
  });
});

test('sweep: the late close of an old socket leaves the current socket alone', async () => {
  await mountSweep(null, (root, panel) => {
    const [old] = FakeSocket.all;
    panel.setPaused(true);
    panel.setPaused(false);
    const current = FakeSocket.all.at(-1);
    assert.notEqual(current, old);
    old.dispatchEvent(new Event('close'));
    assert.ok(!having(root, 'RECONNECTING'));
    panel.destroy();
    assert.ok(current.closed, 'destroy() still reaches the current socket');
  });
});

/** Mounts the silicon lab. `live` answers the requests for the live feed. */
async function mountSilicon(live, body) {
  const files = { 'ui.wasm': 'ui.wasm', 'lab-silicon.json': 'data/lab-silicon.json', 'proofs.json': 'data/proofs.json' };
  const respond = (url) => {
    if (url.includes('log=live')) return live(url);
    const name = Object.keys(files).find((n) => url.includes(n));
    return name && readData(files[name]);
  };
  await inBrowser(respond, async (env) => {
    const { mountSiliconLabPanel } = await import('../public/lab_silicon.js');
    const root = new El('div');
    const panel = await mountSiliconLabPanel(root);
    assert.ok(panel, root.textContent);
    for (let i = 0; i < 5; i += 1) await settle();
    try {
      await body(root, panel, env);
    } finally {
      panel.destroy();
      await settle();
    }
  });
}
const kill = (root, id) => [...root.walk()].find((el) => el.id === `si-kill-${id}`);

test('silicon: a fault button updates the overlap label, and a static fault is not called a timing fault', async () => {
  await mountSilicon(() => '{"events":[]}', (root) => {
    kill(root, 6).click();
    assert.ok(byText(root, '60 ps OVERLAP!') && having(root, 'CLOCK OVERLAP RACE'));
    kill(root, 0).click();
    assert.ok(byText(root, '0 ps (40 ps guardband)') && having(root, 'DETERMINISTIC LATCH'));
    for (const id of [2, 3, 4]) {
      kill(root, id).click();
      assert.ok(having(root, `STATIC FAULT C${id} `) && !having(root, 'TIMING METASTABILITY'));
    }
    kill(root, 0).click();
    [...root.walk()].find((el) => el.own === 'SETUP HIT 455ps').click();
    assert.ok(having(root, 'TIMING METASTABILITY'));
  });
});

test('silicon: an unreachable live feed is reported, not shown as empty, and destroy() removes the window listener', async () => {
  let listeners;
  await mountSilicon(() => undefined, (root, _panel, env) => {
    ({ listeners } = env);
    assert.equal(listeners.get('pointerup').length, 1);
    assert.ok(having(root, 'The live feed could not be read') && !having(root, 'events in the latest 80'));
  });
  assert.equal(listeners.get('pointerup').length, 0);

  await mountSilicon((url) => (url.includes('room=lab') ? '{"events":[]}' : undefined), (root) => {
    assert.ok(having(root, 'entries of room=lab yet') && byText(root, '0 MATCHING EVENTS · room=lab'));
  });
});
