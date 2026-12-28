import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { circleActive } from '../public/lab_figs.js';
import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const w = (await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_influence.wasm')))).instance.exports;
const out = (count) => [...new Uint32Array(w.memory.buffer, w.out_ptr(), count)];
const range = (n) => [...Array(n).keys()];

// The definitions of CausalOrderFromBits.lean once more, word for word and without any bit tricks: a network is a list
// of functions of the list of all sent bits, a reaction is a pair (answer to 0, answer to 1).
const situations = (n) => range(2 ** n).map((v) => range(n).map((i) => Math.floor(v / 2 ** i) % 2));
const update = (a, i, x) => a.map((old, k) => (k === i ? x : old));
const activeAt = (net, a, i, j) => [0, 1].some((x) => net[j](update(a, i, x)) !== net[j](a));
const influences = (net, i, j) => situations(net.length).some((a) => activeAt(net, a, i, j));
const allActive = (net, a) => range(net.length).every((i) => range(net.length).every((j) => !influences(net, i, j) || activeAt(net, a, i, j)));
const reactions = (n) => range(4 ** n).map((v) => range(n).map((i) => { const r = Math.floor(v / 4 ** i) % 4; return [r % 2, Math.floor(r / 2)]; }));
const outcomes = (net, f) => situations(net.length).filter((a) => a.every((sent, i) => sent === f[i][net[i](a)]));
const consistent = (net) => reactions(net.length).every((f) => outcomes(net, f).length === 1);
function reach(n, related) {
  const from = (start) => {
    const seen = new Set();
    const visit = (i) => range(n).forEach((j) => { if (related(i, j) && !seen.has(j)) { seen.add(j); visit(j); } });
    visit(start);
    return seen;
  };
  return range(n).map(from);
}
const looped = (n, related) => reach(n, related).some((seen, i) => seen.has(i));
const number = (a) => a.reduce((sum, x, i) => sum + x * 2 ** i, 0);
function load(net) {
  const n = net.length;
  w.reset(n);
  for (let j = 0; j < n; j++) for (const a of situations(n)) w.write(j, number(a), net[j](a));
}
function agrees(net, name) {
  const n = net.length;
  load(net);
  assert.equal(w.size(), n);
  const all = situations(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) assert.equal((w.influences(i) >> j) & 1, Number(influences(net, i, j)), `${name}: ${i} → ${j}`);
    for (const a of all) for (let j = 0; j < n; j++) assert.equal((w.active(number(a), i) >> j) & 1, Number(activeAt(net, a, i, j)), `${name}: ${i} → ${j} at ${a}`);
  }
  assert.equal(w.all_active(), all.filter((a) => allActive(net, a)).reduce((sum, a) => sum + 2 ** number(a), 0), `${name}: all active`);
  const counts = [0, 0, 0];
  for (const f of reactions(n)) {
    const found = outcomes(net, f);
    counts[Math.min(2, found.length)] += 1;
    assert.equal(w.outcomes(f.reduce((sum, [zero, one], i) => sum + (zero + 2 * one) * 4 ** i, 0)), found.reduce((sum, a) => sum + 2 ** number(a), 0));
  }
  w.reactions();
  assert.deepEqual(out(3), counts, `${name}: reactions with no, one, several outcomes`);
  const later = reach(n, (i, j) => influences(net, i, j));
  later.forEach((seen, i) => assert.equal(w.later(i), [...seen].reduce((sum, j) => sum + 2 ** j, 0), `${name}: later than ${i}`));
  for (const at of [16, ...all.map(number)]) {
    const related = (i, j) => (at === 16 ? influences(net, i, j) : activeAt(net, all.find((a) => number(a) === at), i, j));
    const loop = out(w.shortest_loop(at));
    assert.equal(loop.length > 0, looped(n, related));
    loop.forEach((i, k) => assert.ok(related(i, loop[(k + 1) % loop.length]), `${name}: ${loop} is a loop`));
  }
}
const not = (x) => 1 - x;
const circle = range(3).map((j) => (a) => not(a[(j + 1) % 3]) * a[(j + 2) % 3]);
const selector = [() => 0, () => 0, () => 0, (a) => (a[0] ? a[1] : a[2])];
const and = [() => 0, () => 0, (a) => a[0] * a[1]];

test('#lab/influence: the five examples are as proved in Lean, and the core follows the definitions', () => {
  const link = [(a) => a[1], (a) => a[0]];
  const tells = [() => 0, (a) => a[0], (a) => a[0]];
  for (const [name, net, ...marks] of [['broadcast', tells, true, true, true], ['AND gate', and, true, true, true], ['selector switch', selector, true, false, true], ['circle of three', circle, true, false, false], ['two-way link', link, false, true, false]]) {
    agrees(net, name);
    const some = situations(net.length).some((a) => allActive(net, a));
    assert.deepEqual([consistent(net), some, !looped(net.length, (i, j) => influences(net, i, j))], marks, `ticks of ${name}`);
  }
  // circleRule_influences, circleRule_activeAt, selectorSwitch_influences
  for (const i of range(3)) for (const j of range(3)) assert.equal(influences(circle, i, j), i !== j);
  for (const j of range(3)) assert.ok(activeAt(circle, [0, 0, 0], (j + 2) % 3, j));
  for (const i of range(4)) for (const j of range(4)) assert.equal(influences(selector, i, j), j === 3 && i !== 3);
  for (const a of range(8)) {
    const pairs = circleActive(a).map(String).sort();
    assert.deepEqual(pairs, range(9).map((v) => [Math.floor(v / 3), v % 3]).filter(([i, j]) => activeAt(circle, situations(3)[a], i, j)).map(String).sort(), 'the drawing on the card');
  }
});

test('#lab/influence: random networks of two to four events', () => {
  let state = 11;
  const random = () => { state = (state * 48271) % 2147483647; return state; };
  for (let round = 0; round < 60; round++) {
    const n = 2 + (round % 3);
    const tables = range(n).map(() => range(2 ** (n - 1)).map(() => random() % 2));
    agrees(tables.map((table, j) => (a) => table[number(a.filter((_, i) => i !== j))]), `network ${round}`);
  }
});

test('#lab/influence: the map of all networks of three events, counted a second time', () => {
  const kinds = [0, 0, 0, 0, 0];
  const more = [0, 0, 0, 0];
  w.census();
  const counts = out(9);
  const all = situations(3);
  for (let index = 0; index < 4096; index++) {
    const net = range(3).map((j) => (a) => Math.floor(index / 2 ** (4 * j + a[(j + 1) % 3] + 2 * a[(j + 2) % 3])) % 2);
    const related = range(3).map((i) => range(3).map((j) => influences(net, i, j)));
    const good = consistent(net);
    const rule = all.some((a) => allActive(net, a));
    const loop = looped(3, (i, j) => related[i][j]);
    const whole = all.some((a) => looped(3, (i, j) => activeAt(net, a, i, j)));
    const kind = !good ? 0 : rule ? 1 : !loop ? 2 : whole ? 4 : 3;
    kinds[kind] += 1;
    more[0] += rule;
    more[1] += rule && good && loop;
    more[2] += !loop;
    more[3] += !loop && good;
    assert.equal(w.kind_of(index), kind, `network ${index}`);
    if (rule) assert.equal(good, !loop, 'consistent_iff_pastFinite_order for finitely many events');
    if (good) for (const a of all) if (looped(3, (i, j) => activeAt(net, a, i, j))) assert.ok(range(3).some((i) => range(3).some((j) => related[i][j] && !activeAt(net, a, i, j))), 'loop_has_inactive_influence');
    w.load(index);
    assert.equal(w.index(), index);
    assert.equal(w.kind_now(), kind);
    const place = w.place(index);
    assert.equal(w.at(place % 64, Math.floor(place / 64)), index);
  }
  assert.deepEqual(counts, [...kinds, ...more]);
  assert.deepEqual(kinds, [3352, 488, 0, 192, 64]);
  assert.equal(kinds[1] + kinds[2] + kinds[3] + kinds[4], 744, 'the number in arXiv:2609.39735');
});

test('#lab/influence keeps to the rules of the site and says what is not proved', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!text(name).includes('lab_influence'), `${name} must not mention this page`);
  const page = text('lab_influence.js');
  assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(page), 'no inline styles, no innerHTML, no polling');
  assert.ok(!/^import /m.test(page));
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(text('lab_influence.css')));
  assert.match(page, /Who can influence whom is given, not derived/);
  assert.match(page, /IF CONSISTENT: NOT ALWAYS/);
  assert.match(page, /IF ALSO ALL AT ONCE: YES/);
  assert.match(page, /That nature obeys the extra condition/);
  assert.match(page, /No proof covers these counts/);
  assert.match(page, /The loop itself can be fully at work/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
  assert.doesNotMatch(page, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|first (formal|machine|ever|proof)|PP-\d|—/i);
});

test('#lab/influence in Chrome: examples, contradictions, situations, the map', async (t) => {
  await visitLab(t, '#lab/influence', `get('in-net')?.querySelector('.in-arrow') && get('in-summary')`, `
    const facts = () => ['outcomes', 'consistent', 'joint', 'loop', 'order', 'theorem'].map((id) => value('in-' + id));
    const arrows = (state) => [...document.querySelectorAll('#in-net .in-arrow.' + state)].map((node) => node.dataset.edge).sort().join(' ');
    const seen = { circle: [facts(), arrows('is-loop'), arrows('is-idle'), value('in-message')], table: document.querySelectorAll('.in-table .in-edge').length };
    for (const name of ['broadcast', 'and', 'selector', 'link']) {
      await press('in-example-' + name);
      seen[name] = [facts(), value('in-message')];
    }
    seen.contradiction = arrows('is-open');
    await press('in-react-1-copy');
    seen.two = [value('in-outcomes'), get('in-next').hidden];
    await press('in-next');
    seen.shown = [...document.querySelectorAll('.in-bits')].map((node) => node.textContent).join();
    await press('in-example-selector');
    seen.rules = value('in-rule-3');
    await press('in-at-0010');
    seen.idle = [arrows('is-active'), arrows('is-idle')];
    await key(get('in-node-0'), 'Enter');
    seen.node = get('in-node-0').getAttribute('aria-label');
    seen.focus = document.activeElement.id;
    await press('in-example-and');
    await press('in-w-2-0');
    await press('in-w-2-1');
    await press('in-w-2-2');
    seen.edited = [value('in-rule-2'), facts(), document.querySelectorAll('.lk-cases .is-on').length];
    await press('in-kind-whole');
    seen.whole = [facts(), get('in-kind-whole').getAttribute('aria-pressed'), arrows('is-loop').split(' ').length];
    await press('in-kind-order');
    seen.order = facts();
    const box = get('in-map').getBoundingClientRect();
    get('in-map').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: box.left + 1, clientY: box.top + 1 }));
    await frames();
    seen.corner = [value('in-rule-0'), facts()];
    seen.summary = value('in-summary');
    return seen;`, (seen) => {
    assert.deepEqual(seen.circle.slice(0, 3), [['1', 'YES, 64/64', 'NO, 0/8', 'A → B → A', 'NONE', 'SILENT'], 'AB BC CA', 'AC BA CB']);
    assert.match(seen.circle[3], /^One outcome, with a whole loop active: A → B → C → A\. Idle: A → C, B → A and C → B\. Consistent, but the influences are never all active at once\. The theorem is silent, and there is a loop\.$/);
    assert.equal(seen.table, 6);
    assert.deepEqual(seen.broadcast[0], ['1', 'YES, 64/64', 'YES, 8/8', 'NONE', 'A < B, A < C', 'APPLIES']);
    assert.deepEqual(seen.and[0], ['1', 'YES, 64/64', 'YES, 2/8', 'NONE', 'A < C, B < C', 'APPLIES']);
    assert.match(seen.and[1], /all 2 influences active\. Consistent, and all influences can be active at once: with both conditions there is no loop\.$/);
    assert.deepEqual(seen.selector[0], ['1', 'YES, 256/256', 'NO, 0/16', 'NONE', 'A < D, B < D, C < D', 'SILENT']);
    assert.match(seen.selector[1], /Idle: C → D\. .* although there is no loop\.$/);
    assert.deepEqual(seen.link[0], ['0', 'NO, 12/16', 'YES, 4/4', 'A → B → A', 'NONE', 'APPLIES']);
    assert.match(seen.link[1], /^No outcome: .* by the theorem the network can’t be consistent, and it isn’t\.$/);
    assert.equal(seen.contradiction, 'AB BA');
    assert.deepEqual(seen.two, ['2', false]);
    assert.equal(seen.shown, '1▸1,1▸1');
    assert.equal(seen.rules, 'receives B if A, else C');
    assert.deepEqual(seen.idle, ['AD CD', 'BD']);
    assert.match(seen.node, /^A receives 0, sends 1$/);
    assert.equal(seen.focus, 'in-node-0');
    assert.equal(seen.edited[0], 'receives 1 in every situation');
    assert.deepEqual(seen.edited[1], ['1', 'YES, 64/64', 'YES, 8/8', 'NONE', 'NO RELATIONS', 'APPLIES']);
    assert.equal(seen.edited[2], 0);
    assert.deepEqual([seen.whole[0][1], seen.whole[0][2], seen.whole[0][5], seen.whole[1], seen.whole[2]], ['YES, 64/64', 'NO, 0/8', 'SILENT', 'true', 3]);
    assert.deepEqual([seen.order[1], seen.order[3], seen.order[5]], ['YES, 64/64', 'NONE', 'APPLIES']);
    assert.equal(seen.corner[0], 'receives 0 in every situation');
    assert.equal(seen.summary, '744 are consistent. 2,880 can have all influences active at once. 488 do both, and none of them has a loop, as the theorem says. 488 have no loop: the same 488.');
  });
});
