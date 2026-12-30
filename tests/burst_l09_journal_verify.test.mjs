import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const PUB = path.resolve(import.meta.dirname, '..', 'public');

/** A stand-in for a DOM element: keeps its children, its text and its listeners. */
function makeEl(tag = 'div') {
  const listeners = new Map();
  const classes = new Set();
  const el = {
    tagName: String(tag).toUpperCase(), hidden: false, dataset: {}, style: { setProperty() {} }, kids: [], text: '',
    get className() { return [...classes].join(' '); },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    classList: {
      add: (...cs) => cs.forEach((c) => classes.add(c)),
      remove: (...cs) => cs.forEach((c) => classes.delete(c)),
      toggle: (c, on = !classes.has(c)) => (on ? classes.add(c) : classes.delete(c)),
      contains: (c) => classes.has(c),
    },
    get childNodes() { return el.kids; },
    get children() { return el.kids; },
    get textContent() { return el.text + el.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); },
    set textContent(v) { el.kids = []; el.text = String(v); },
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
    appendChild(c) { if (c && typeof c === 'object') c.parentElement = el; el.kids.push(c); return c; },
    append(...cs) { cs.forEach((c) => el.appendChild(c)); },
    prepend(c) { el.appendChild(c); },
    insertBefore(c) { return el.appendChild(c); },
    replaceChildren(...cs) { el.text = ''; el.kids = []; el.append(...cs); },
    querySelector: () => null, querySelectorAll: () => [], closest: () => null, contains: () => false, remove() {},
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); },
    click(target = el) { return Promise.all((listeners.get('click') || []).map((fn) => fn({ target, stopPropagation() {}, preventDefault() {} }))); },
  };
  return el;
}
const all = (el, cls) => (typeof el === 'string' ? [] : [...(el.classList.contains(cls) ? [el] : []), ...el.kids.flatMap((k) => all(k, cls))]);
const tags = (el, tag) => (typeof el === 'string' ? [] : [...(el.tagName === tag ? [el] : []), ...el.kids.flatMap((k) => tags(k, tag))]);
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r)); };

globalThis.document = {
  createElement: makeEl, createElementNS: (_ns, tag) => makeEl(tag), createDocumentFragment: makeEl,
  createTextNode: String, getElementById: () => null, querySelector: () => null, addEventListener() {},
  head: makeEl(), body: makeEl(), documentElement: makeEl(), hidden: false,
};
globalThis.window = { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }) };
globalThis.fetch = async () => ({ ok: false });
// The page keeps its idle worker for 45 s; that timer must not keep the test process alive.
const realSetTimeout = globalThis.setTimeout;
globalThis.setTimeout = (fn, ms, ...args) => {
  const timer = realSetTimeout(fn, ms, ...args);
  if (ms >= 10_000) timer.unref();
  return timer;
};

test('#journal: ALL shows every dispatch, and GATED holds the planned ones too', async () => {
  const { mountJournalView, deriveAutoDispatches } = await import('../public/journal.js');
  const kinds = ['active', 'next', 'gated', 'gated', 'planned', 'planned', 'planned', 'council'];
  const chronicle = {
    milestones: [],
    open_expeditions: kinds.map((status, i) => ({ id: `e${i}`, title: `Quest ${i}`, status })),
    auto_dispatches: Array.from({ length: 20 }, (_, i) => ({ id: `d${i}`, title: `Dispatch ${i}`, date_utc: `2026-12-${String(i + 1).padStart(2, '0')}T00:00:00Z` })),
  };
  const total = deriveAutoDispatches(chronicle, null).length;
  assert.ok(total > 12, `the fixture must yield more than 12 dispatches, got ${total}`);

  const parts = Object.fromEntries(['milestones-host', 'dispatches', 'expeditions-host', 'expeditions-pill', 'exp-filters'].map((id) => [`#journal-${id}`, makeEl()]));
  const root = makeEl();
  root.querySelector = (sel) => parts[sel] || null;
  await mountJournalView(root, { chroniclePromise: Promise.resolve(chronicle), historyPromise: Promise.resolve({}), socDocPromise: Promise.resolve({}) });

  // The log also has a line of sums above each day; that is no entry.
  const rows = (id) => tags(tags(parts[`#journal-${id}`], 'TBODY')[0], 'TR').filter((tr) => !tr.classList.contains('j-day')).length;
  const show = (label) => tags(parts['#journal-dispatches'], 'BUTTON').find((b) => b.textContent.startsWith(label)).click();
  for (const label of ['CI', 'ALL']) {
    await show(label);
    const pressed = tags(parts['#journal-dispatches'], 'BUTTON').find((b) => b.textContent.startsWith(label));
    assert.equal(pressed.textContent, `${label}${total}`);
    assert.equal(rows('milestones-host'), total);
  }

  const filterBtn = makeEl('button');
  filterBtn.dataset.expFilter = 'gated';
  filterBtn.closest = () => filterBtn;
  await parts['#journal-exp-filters'].click(filterBtn);
  assert.equal(rows('expeditions-host'), kinds.filter((k) => k === 'gated' || k === 'planned').length);
});

test('#journal: the milestone receipt shows the dossier count in its dossier row', () => {
  const src = fs.readFileSync(path.join(PUB, 'journal.js'), 'utf8');
  const row = src.split('\n').find((line) => line.includes("'HEADLINE / DOSSIER'"));
  const value = new Function('m', 'fig', `return [${row.trim().replace(/,$/, '')}][0][1]`)(
    { metrics: { whole_headlines: 11, deep_dossiers: 22, e3_witnesses: 33 } }, String);
  assert.equal(value, '11 headlines · 22 dossiers');
});

/** Answers each check as proved, one per turn of the event loop, in the order they came in. */
class FakeWorker {
  static asked = [];
  constructor() { this.queue = []; }
  addEventListener(type, fn) { if (type === 'message') this.onMessage = fn; }
  terminate() {}
  postMessage({ id, targetDecl }) {
    FakeWorker.asked.push(targetDecl);
    this.queue.push(id);
    if (this.queue.length === 1) setImmediate(() => this.answer());
  }
  answer() {
    const id = this.queue.shift();
    this.onMessage({ data: { id, type: 'done', report: { proves_target: true, ok: true, decls_checked: 3, axioms: [] }, timings: { verifyMs: 1 } } });
    if (this.queue.length) setImmediate(() => this.answer());
  }
}

async function mountVerifier(proofs) {
  globalThis.Worker = FakeWorker;
  FakeWorker.asked = [];
  const { createKernelVerifier } = await import('../public/kernel_ui.js');
  const parent = makeEl();
  const listEl = parent.appendChild(makeEl());
  const [resultEl, statusEl, verifyAllBtn, domainGroupEl] = [makeEl(), makeEl(), makeEl('button'), makeEl()];
  const buttons = ['all', 'physproof', 'leanos', 'soc'].map((d) => Object.assign(makeEl('button'), { dataset: { kDom: d } }));
  domainGroupEl.querySelectorAll = () => buttons;
  const verifier = createKernelVerifier({ listEl, resultEl, statusEl, verifyAllBtn, domainGroupEl, manifestPromise: Promise.resolve({ proofs }) });
  await verifier.loadManifest();
  await settle();
  return { parent, listEl, resultEl, statusEl, verifyAllBtn, buttons };
}

test('#verify: a card clicked during VERIFY ALL is checked, and the batch still counts every proof', async () => {
  const proofs = ['A', 'B', 'C', 'D', 'E'].map((k) => ({ key: `batch_${k}`, decl: k, module: 'PhysProof.X', url: `/${k}`, summary: '' }));
  const page = await mountVerifier(proofs);
  const cards = all(page.listEl, 'k-verify-btn');
  assert.equal(cards.length, 5);
  const batch = page.verifyAllBtn.click();
  while (FakeWorker.asked.length < 2) await new Promise((r) => setImmediate(r));
  const before = FakeWorker.asked.length;
  cards[4].click(); // E, while B is being checked
  assert.equal(FakeWorker.asked[before], 'E');
  await Promise.resolve();
  assert.equal(FakeWorker.asked.length, before + 1, 'the batch must wait for the clicked check');
  await batch;
  assert.match(page.resultEl.textContent, /BATCH VERIFIED 5\/5/);
});

test('#verify: the filter buttons count each proof under its own system', async () => {
  const proofs = [
    { key: 'a', decl: 'a', module: 'PhysProof.A' },
    { key: 'b', decl: 'b', module: 'PhysProof.B', tier: 'PhysProof OS bridge' },
    { key: 'c', decl: 'c', module: 'PhysProofOS.C' },
    { key: 'leanos_d', decl: 'd', module: '' },
    { key: 'e', decl: 'e', module: 'PhysProofSystem.E' },
  ].map((p) => ({ url: '/x', summary: '', ...p }));
  const { buttons } = await mountVerifier(proofs);
  assert.deepEqual(buttons.map((b) => b.textContent), ['ALL 5', 'PHYSPROOF 2', 'OS 2', 'SILICON 1']);
});
