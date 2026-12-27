import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { buildPpleIndex, buildPpleShard } from './helpers/pple.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

// --- As much of a page as the two modules need. There is no real browser here. ---
class Node {
  constructor(tag) { Object.assign(this, { tag, className: '', dataset: {}, attrs: {}, on: {}, kids: [], text: '', value: '' }); }
  get classList() { return { add: (c) => { this.className += ` ${c}`; }, remove() {}, toggle() {}, contains: (c) => this.className.split(' ').includes(c) }; }
  get textContent() { return this.text + this.kids.map((k) => (k instanceof Node ? k.textContent : String(k))).join(' '); }
  set textContent(t) { this.kids = []; this.text = String(t); }
  append(...k) { this.kids.push(...k); }
  appendChild(k) { this.kids.push(k); return k; }
  prepend(...k) { this.kids.unshift(...k); }
  replaceChildren(...k) { this.text = ''; this.kids = k; }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(type, fn) { (this.on[type] ||= []).push(fn); }
  removeEventListener() {}
  click() { for (const fn of this.on.click || []) fn({ preventDefault() {} }); }
  getContext() { return new Proxy({}, { get: (t, k) => t[k] ?? (() => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } }); }
  contains(n) { return this.all().includes(n); }
  querySelector() { return null; }
  querySelectorAll() { return []; }
  all() { return [this, ...this.kids.flatMap((k) => (k instanceof Node ? k.all() : []))]; }
  find(fn) { return this.all().find(fn) ?? assert.fail(`nothing on the page fits ${fn}`); }
  button(text) { return this.find((n) => n.tag === 'button' && n.textContent.includes(text)); }
  tip(key) { return this.find((n) => n.dataset.tipKey === key); }
}
const node = (tag) => new Node(tag);
Object.assign(globalThis, {
  document: {
    createElement: node,
    createElementNS: (_, tag) => node(tag),
    createTextNode: (t) => t,
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
    querySelectorAll: () => [],
    querySelector: () => null,
    head: node('head'),
    body: node('body'),
    visibilityState: 'visible',
  },
});

const { decodeBinaryLratWire, decodePackedCnfWire, findStage0GateOnlyReject, mountEngineObservatory, STAGE0_VCG_CANONICAL_CNF_BYTES, STAGE0_VCG_CANONICAL_LRAT_BYTES, STAGE0_VCG_CNF, verifyStage0VcgLrat0, verifyWithStage0LratWasm } =
  await import('../public/engine_ui.js');
const { mountExhibitsPanel, rtlFaultStage } = await import('../public/exhibits_ui.js');

const CNF = Uint8Array.from(STAGE0_VCG_CANONICAL_CNF_BYTES);
const LRAT = Uint8Array.from(STAGE0_VCG_CANONICAL_LRAT_BYTES);
const wasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'stage0_lrat.wasm'));
const { instance: lratWasm } = await WebAssembly.instantiate(wasmBytes);

const pageAdmits = (lrat) => {
  const dec = decodeBinaryLratWire(lrat, 6);
  return dec.ok && verifyStage0VcgLrat0(STAGE0_VCG_CNF, STAGE0_VCG_CNF, dec.steps).ok && !findStage0GateOnlyReject(STAGE0_VCG_CNF.length, dec.steps);
};
const gateAdmits = (lrat) => verifyWithStage0LratWasm(lratWasm, CNF, CNF, lrat, 6).ok;

test('S175-09, S175-10: the page and stage0_lrat.wasm give the same verdict on damaged LRAT proofs', () => {
  assert.equal(pageAdmits(LRAT), true);
  const flips = [];
  for (let bit = 0; bit < LRAT.length * 8; bit++) {
    const one = LRAT.slice();
    one[bit >> 3] ^= 1 << (bit & 7);
    flips.push(one);
    for (let second = bit + 1; second < LRAT.length * 8; second++) {
      const two = one.slice();
      two[second >> 3] ^= 1 << (second & 7);
      flips.push(two);
    }
  }
  const tail = [0, 1, 2, 3, 4, 5, 6, 7, 0];
  const odd = [
    [0x61, 0x80, 0x80, 0x80, 0x80, 0x80, 0x01, ...tail], // wrapped around to ID 8
    [0x61, 0x88, 0x80, 0x80, 0x80, 0x10, ...tail], // 2^32 + 8
    [0x61, 0x88, 0x00, ...tail], // 8 with a needless zero byte
    [...LRAT, 0x61, 9, 2, 3, 0, 8, 0], // a second step that derives [+1, -1]
    [...LRAT, 0x61, 9, 2, 0, 8, 0], // the same with [+1], which is fine
  ].map((b) => Uint8Array.from(b));
  for (const lrat of [...flips, ...odd]) {
    assert.equal(pageAdmits(lrat), gateAdmits(lrat), `verdicts differ on ${Buffer.from(lrat).toString('hex')}`);
  }
  assert.equal(pageAdmits(odd.at(-1)), true);
  assert.equal(decodePackedCnfWire(Uint8Array.from([0x80, 0x80, 0x80, 0x80, 0x20, 0]), 6).ok, false);
});

async function openEngine({ episodes, shard } = {}) {
  const files = {
    '/stage0_lrat.wasm': wasmBytes,
    '/bench-v1.json': fs.readFileSync(path.join(ROOT, 'public/data/bench-v1.json')),
    '/engine.bin': episodes && buildPpleIndex({ episodes }),
    '/engine-nodes-3.bin': shard,
  };
  globalThis.fetch = async (url) => {
    const body = files[String(url).split('?')[0]];
    return new Response(body ?? '', { status: body ? 200 : 404 });
  };
  const root = node('main');
  const ctl = await mountEngineObservatory(root);
  await new Promise((r) => setTimeout(r, 50));
  return { root, state: ctl.getState(), ctl };
}

test('S175-09: a proof with an ID gap is refused, and Lean and Rust are not said to agree', async () => {
  const { root, ctl } = await openEngine();
  root.find((n) => n.tag === 'button' && n.dataset.tipLive?.startsWith('Byte [1]: 0x08')).click();
  assert.match(root.tip('eng.oracle.lean').textContent, /ADMIT/); // true: Lean only asks for rising IDs
  assert.match(root.tip('eng.oracle.wasm').textContent, /NonMonotonicId/);
  assert.equal(root.tip('eng.oracle.parity').textContent, 'RUST GATE IS STRICTER HERE');
  assert.match(root.tip('eng.verdict.gate').textContent, /FAIL-CLOSED/);
  assert.match(root.find((n) => n.className === 'eng-verdict-title').textContent, /^REJECTED .*NonMonotonicId/);
  ctl.destroy();
});

test('S175-13: only the use-after-delete preset solves level 2', async () => {
  const { root, state, ctl } = await openEngine();
  for (const tip of ['eng.preset.l2', 'eng.preset.l4']) {
    root.tip(tip).click();
    assert.equal(state.redTeamSolved.has('rt2_rup'), false, tip);
  }
  root.tip('eng.preset.l3').click();
  assert.equal(state.redTeamSolved.has('rt2_rup'), true);
  ctl.destroy();
});

test('S175-11, S175-12: the bench arena stays Class C, and wave 1 shows the traps of wave 1', async () => {
  const { root, state, ctl } = await openEngine();
  const card = () => root.find((n) => n.id === 'eng-bench-arena-card');
  const { leaderboard, waveHistory: [wave1] } = state.bench;
  assert.match(root.tip('eng.bench.badge').className, /eng-tier-c/);
  for (const row of leaderboard) assert.match(card().find((n) => n.textContent === row.displayName && n.className.startsWith('pill')).className, /eng-tier-c/);

  const titles = [];
  state.vizKit = new Proxy({}, { get: () => (o) => { if (o?.title) titles.push(o); return node('div'); } });
  card().button('PLANTED TRAPS').click();
  card().button('WAVE 1 ·').click();
  const chart = titles.findLast((o) => o.title.includes(wave1.waveId));
  assert.ok(chart.title.includes(`${wave1.trapsKilled}/${wave1.trapsTotal} TRAPS KILLED`), chart.title);
  assert.ok(chart.items.every((i) => i.tone === 'sorry'));
  assert.ok(!card().all().some((n) => n.textContent.startsWith('PLANTED TRAP')), 'the list holds the traps of the current wave only');

  card().button('DELTAS').click();
  assert.ok(!card().all().some((n) => n.className === 'pill eng-tier-a'));
  ctl.destroy();
});

test('S175-14: a local index drops the shards that came from R2, also one that is still on its way', async () => {
  const episodes = [{ id: 1, epoch: 3, target: 'PhysProof.All', flags: 7 }];
  const shard = buildPpleShard({ epochId: 3, nodes: [] });
  const { root, state, ctl } = await openEngine({ episodes, shard });
  const openLocal = async () => {
    const input = root.find((n) => n.tag === 'input' && n.type === 'file');
    input.files = [new File([buildPpleIndex({ episodes })], 'engine.bin')];
    for (const fn of input.on.change) fn();
    await new Promise((r) => setTimeout(r, 50));
  };
  await ctl.loadEpochShard(3);
  assert.equal(state.shardsByEpoch.get(3).status, 'ready');
  await openLocal();
  assert.equal(state.sourceMode, 'local');
  assert.equal(state.shardsByEpoch.has(3), false);
  assert.equal(state.selectedEpochId, null);

  await ctl.refresh();
  const { fetch: serve } = globalThis;
  let deliver;
  globalThis.fetch = async (...a) => { await new Promise((r) => { deliver = r; }); return serve(...a); };
  const late = ctl.loadEpochShard(3);
  await openLocal();
  deliver();
  await late;
  assert.equal(state.shardsByEpoch.has(3), false);
  ctl.destroy();
});

// --- Exhibits ---
const exhibits = readJson('public/data/exhibits.json');
async function openExhibit(slug, change = () => {}) {
  const doc = structuredClone(exhibits);
  change(doc.exhibits.find((e) => e.slug === slug).data);
  globalThis.fetch = async () => new Response(JSON.stringify(doc));
  const host = node('div');
  const panel = mountExhibitsPanel(host, { assetUrl: (p) => p });
  await panel.open(slug);
  return { host, panel };
}

test('S176-11: every RTL mutant shows exactly one faulty stage, and an unknown one is not called nominal', async () => {
  const { mutants } = exhibits.exhibits.find((e) => e.slug === 'broken-chips').data;
  assert.deepEqual(mutants.filter((m) => rtlFaultStage(m) === null).map((m) => m.id), []);
  const { host } = await openExhibit('broken-chips');
  for (const i of mutants.keys()) {
    host.all().filter((n) => n.className.startsWith('exh-mutant-item'))[i].click();
    assert.equal(host.all().filter((n) => n.className.includes('is-fault')).length, 1, mutants[i].id);
  }
  const { host: unknown } = await openExhibit('broken-chips', (d) => { d.mutants[0].num = '99'; });
  const pipe = unknown.find((n) => n.className === 'exh-pipe-row').textContent;
  assert.ok(pipe.includes('NOT RECORDED') && !pipe.includes('NOMINAL'));
});

test('S176-10: the proved floor is apart from the worst case', async () => {
  const { host } = await openExhibit('memory-heat-wall');
  const cell = (k) => host.find((n) => n.className === 'exh-kv' && n.textContent.startsWith(k)).textContent;
  assert.match(cell('PROVED FLOOR'), /≥ 0 bits/);
  assert.match(cell('WORST-CASE ERASURES'), /≥ 256 bits if every write flips all 64 bits/);
  assert.ok(!host.textContent.includes('FORCED ERASURES'));
});

test('S176-09: the trajectory pad calls its paths a sketch', async () => {
  const { host } = await openExhibit('neural-to-cmos-envelope');
  assert.ok(!host.textContent.includes('CONTRACTING'));
  assert.equal(host.all().filter((n) => n.tag === 'button' && n.textContent.includes('(SKETCH)')).length, 3);
});

test('S176-12, S176-13: the kernel exhibit claims no kill count and turns red for an accepted exploit', async () => {
  const { host } = await openExhibit('cheat-the-kernel');
  assert.ok(host.textContent.includes('ALL GATES GUARDED'));
  assert.match(host.find((n) => n.className === 'exh-kv' && n.textContent.startsWith('GATE-0')).textContent, /GATE-0 MUTANTS \d+ defined/);
  const { host: bad } = await openExhibit('cheat-the-kernel', (d) => { d.exploits[0].outcome = 'ACCEPTED'; });
  assert.ok(!bad.textContent.includes('ALL GATES GUARDED') && bad.textContent.includes('1 NOT REJECTED'));
});

test('S176-14: once the rotation has stopped by itself, one click plays it again', async (t) => {
  let frames = [];
  globalThis.requestAnimationFrame = (fn) => frames.push(fn);
  globalThis.cancelAnimationFrame = () => {};
  t.after(() => { delete globalThis.requestAnimationFrame; delete globalThis.cancelAnimationFrame; });
  const run = () => { for (let i = 0; frames.length && i < 1000; i++) { const now = frames; frames = []; now.forEach((fn) => fn()); } };
  const { host } = await openExhibit('magic-and-contextuality');
  host.button('STABILIZER OCTAHEDRON').click();
  assert.ok(host.button('PAUSE ROTATION'));
  run();
  assert.equal(frames.length, 0);
  host.button('PLAY ROTATION').click();
  assert.ok(host.button('PAUSE ROTATION') && frames.length > 0);
});

test('S176-15: opening an exhibit again draws it once', async () => {
  const { host, panel } = await openExhibit('cheat-the-kernel');
  let drawn = 0;
  const { append } = host;
  host.append = (...k) => { drawn += k.some((n) => n.className === 'exh-detail') ? 1 : 0; append.apply(host, k); };
  await panel.open('cheat-the-kernel');
  assert.equal(drawn, 1);
});
