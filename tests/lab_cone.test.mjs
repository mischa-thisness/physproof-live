import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { EVENTS, NO_CHANGE, REACH, boost, compareWithList, extraEvents, freeField, influence, moveBack, moveEvent, readList } from '../public/light_cone.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { cardId } from '../public/lab_cards.js';
import { hasCard } from './helpers/lab_module.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const FULL_STRETCH = 0.5;
const street = (events) => events.map((event) => ({ ...event, y: 0 }));
const crowd = [...EVENTS, ...extraEvents(88)];
const different = (events, change) => compareWithList(events.map((event) => moveEvent(event, { ...NO_CHANGE, ...change })), readList(events));
const count = ({ gained, lost }) => gained.length + lost.length;
const close = (a, b, message) => assert.ok(Math.abs(a - b) < 1e-9, `${message}: ${a} and ${b}`);

/** Repeatable numbers between `min` and `max`. */
function numbers(seed) {
  let state = seed;
  return (min, max) => {
    state = (state * 48271) % 2147483647;
    return min + ((max - min) * state) / 2147483647;
  };
}

test('#lab/cone: speed, turn, mirror, scale and shift keep every answer', () => {
  const random = numbers(7);
  for (let i = 0; i < 300; i++) {
    const change = { speed: random(-0.6, 0.6), size: random(0.5, 1.5), shiftX: random(-2, 2), shiftT: random(-2, 2), turn: random(-Math.PI, Math.PI), mirror: i % 2 ? 1 : -1 };
    assert.equal(count(different(crowd, change)), 0, JSON.stringify(change));
  }
  for (let speed = -0.6; speed < 0.61; speed += 0.05) assert.equal(count(different(EVENTS, { speed })), 0, `speed ${speed}`);
});

test('#lab/cone: the uneven stretch works on the street and fails with a second direction', () => {
  const random = numbers(11);
  for (let i = 0; i < 200; i++) {
    const change = { stretch: random(0, FULL_STRETCH), speed: random(-0.6, 0.6), size: random(0.5, 1.5), mirror: i % 2 ? 1 : -1 };
    assert.equal(count(different(street(crowd), change)), 0, JSON.stringify(change));
  }
  const { gained, lost } = different(EVENTS, { stretch: FULL_STRETCH });
  assert.deepEqual(gained.map(([i, j]) => EVENTS[i].name + EVENTS[j].name), ['CD', 'CF', 'CH', 'DH']);
  assert.deepEqual(lost, []);
  assert.equal(EVENTS.filter(({ y }) => y !== 0).length, 4, 'the text of step 4 says four');

  const [b, e, g] = ['B', 'E', 'G'].map((name) => moveEvent({ ...EVENTS.find((event) => event.name === name), y: 0 }, { ...NO_CHANGE, stretch: FULL_STRETCH }));
  const bend = (e.x - b.x) * (g.t - b.t) - (g.x - b.x) * (e.t - b.t);
  assert.ok(Math.abs(bend) > 1, `B, E and G must leave their straight line, bend ${bend}`);
});

test('#lab/cone: the everyday rule for speed and a reversal of time change answers', () => {
  for (const events of [street(EVENTS), EVENTS]) {
    for (const speed of [-0.6, 0.6]) assert.ok(count(different(events, { speed, everyday: 1 })) > 0, `everyday rule at ${speed}`);
    assert.equal(count(different(events, { flow: -1 })), 2 * readList(events).reduce((sum, answer) => sum + answer, 0));
  }
});

test('#lab/cone: every change can be undone', () => {
  const random = numbers(13);
  for (let i = 0; i < 300; i++) {
    const change = { stretch: random(0, FULL_STRETCH), speed: random(-0.6, 0.6), everyday: i % 3 ? 0 : 1, size: random(0.5, 1.5), shiftX: random(-2, 2), shiftT: random(-2, 2), turn: random(-3, 3), mirror: i % 2 ? 1 : -1, flow: i % 5 ? 1 : -1 };
    const event = { t: random(-4, 4), x: random(-4, 4), y: random(-2, 2) };
    const back = moveBack(moveEvent(event, change), change);
    for (const axis of ['t', 'x', 'y']) close(back[axis], event[axis], `${axis} for ${JSON.stringify(change)}`);
  }
});

test('#lab/cone: inside the blue field no answer changes, just outside one does', () => {
  for (const events of [street(EVENTS), street(crowd)]) {
    const list = readList(events);
    const areas = [];
    for (let index = 0; index < EVENTS.length; index++) {
      const field = freeField(events, events, index);
      const [u0, u1] = [field[0].t + field[0].x, field[1].t + field[1].x];
      const [v0, v1] = [field[0].t - field[0].x, field[2].t - field[2].x];
      areas.push((u1 - u0) * (v1 - v0));
      const answers = (u, v) => count(compareWithList(events.map((event, i) => (i === index ? { t: (u + v) / 2, x: (u - v) / 2, y: 0 } : event)), list));
      for (const a of [0.01, 0.3, 0.7, 0.99]) for (const b of [0.01, 0.5, 0.99]) assert.equal(answers(u0 + a * (u1 - u0), v0 + b * (v1 - v0)), 0);
      const [u, v] = [(u0 + u1) / 2, (v0 + v1) / 2];
      const limit = REACH + 0.4;
      for (const [uu, vv, edge] of [[u0 - 0.01, v, u0], [u1 + 0.01, v, u1], [u, v0 - 0.01, v0], [u, v1 + 0.01, v1]]) {
        if (Math.abs(edge) < limit - 1e-9) assert.ok(answers(uu, vv) > 0, `${EVENTS[index].name} beyond ${edge}`);
      }
    }
    if (events.length > EVENTS.length) assert.ok(Math.max(...areas) < 0.5, 'with more events the fields are small');
  }
});

test('#lab/cone: the numbers in the text are right', () => {
  const [lamp, bell, clock] = [{ t: 5, x: 3, y: 4 }, { t: 5, x: 3, y: 0 }, { t: 5, x: 6, y: 0 }];
  const seen = (event) => {
    const { t, x, y } = boost(event, 0.6);
    return [t, Math.hypot(x, y)].map((value) => Number(value.toFixed(9)));
  };
  assert.deepEqual([lamp, bell, clock].map(seen), [[4, 4], [4, 0], [1.75, 3.75]]);
  const snap = { t: 0, x: 0, y: 0 };
  for (let speed = 0; speed < 0.81; speed += 0.05) {
    assert.deepEqual([lamp, bell, clock].map((event) => influence(snap, boost(event, speed))), ['light', 'slower', 'none'], `rocket at ${speed}`);
    [lamp, bell, clock].forEach((event, i) => {
      const { t, x, y } = boost(event, speed);
      close(t * t - x * x - y * y, [0, 16, -11][i], 'time² − distance²');
    });
  }
});

test('#lab/cone loads nothing before the tab is opened and keeps to the rules of the site', () => {
  const lab = text('lab.js');
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_cone|light_cone/.test(text(name)), `${name} must not mention this page`);
  assert.ok(hasCard('cone') && lab.includes('./lab_cone.js'));
  const js = ['lab_cone.js', 'light_cone.js'].map(text).join('\n');
  assert.ok(!/\.style\b|innerHTML|eval\(/.test(js), 'no inline styles, no innerHTML');
  assert.ok(!/^import /m.test(js), 'other modules are loaded with the version number');
  assert.ok(!text('lab_cone.css').includes('@keyframes'));
  const page = text('lab_cone.js');
  assert.match(page, /We found no finished formal proof elsewhere, but our search was not complete/);
  assert.match(page, /The picture is an illustration in floating-point numbers\. No proof covers it/);
  assert.doesNotMatch(page, /first (formal|machine|ever)|PP-\d/i);
  const tips = fs.readFileSync(path.join(PUB, 'tips.wasm'));
  const explained = (key) => assert.ok(tips.includes(`${key}\x1f`), `tips.wasm must explain ${key}`);
  for (const key of ['lab-tab-cone', 'lab.cone.scope']) {
    assert.ok(key === cardId('cone') || lab.includes(`'${key}'`));
    explained(key);
  }
  const keys = new Set(page.match(/lab\.cone\.\w+/g));
  assert.ok(keys.size > 15, `only ${keys.size} rollovers`);
  keys.forEach(explained);
  // The visible page is technical. The plain part comes last and is closed until it is opened.
  const plain = page.indexOf("'IN PLAIN WORDS'");
  assert.ok(plain > page.indexOf("card('REFERENCES')") && !/plain\.open/.test(page));
});

test('#lab/cone in Chrome on a phone: drag, keyboard, the four examples, and stand still afterwards', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/cone` });
  await cdp.evalJs(`(async () => {
    window.until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
    window.get = (id) => document.getElementById(id);
    window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
    window.centre = (name) => { const b = get('cn-dot-' + name).querySelector('.cn-disc').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
    window.press = async (label) => { [...document.querySelectorAll('.cn-root button')].find((b) => b.textContent.includes(label)).click(); await frames2(); };
    window.score = () => get('cn-score').innerText.replace(/\\s+/g, ' ');
  })()`);
  assert.ok(await cdp.evalJs(`until(() => get('cn-dot-E')?.hasAttribute('transform') && getComputedStyle(document.querySelector('.cn-root')).containerType === 'inline-size')`));
  await cdp.evalJs(`get('cn-picture').scrollIntoView({ block: 'center' }); frames2().then(() => true)`);

  assert.match(await cdp.evalJs('score()'), /^0 of 56 relations changed/);
  const before = await cdp.evalJs(`({ ...centre('E'), top: get('lab-view').scrollTop })`);

  // A finger drags E straight up, past G.
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', before.x, before.y);
  for (let i = 1; i <= 8; i++) await touch('touchMove', before.x, before.y - 15 * i);
  await touch('touchEnd');
  const after = await cdp.evalJs(`frames2().then(() => ({ ...centre('E'), top: get('lab-view').scrollTop, score: score(), selected: get('cn-dot-E').getAttribute('aria-pressed') }))`);
  assert.equal(after.top, before.top, 'the page must not scroll while an event is dragged');
  assert.ok(Math.abs(before.y - 120 - after.y) < 5 && Math.abs(before.x - after.x) < 5, JSON.stringify({ before, after }));
  assert.match(after.score, /^[1-9]\d* of 56 relations changed/);
  assert.equal(after.selected, 'true');

  const seen = await cdp.evalJs(`(async () => {
    const out = {};
    const key = async (name, value, shiftKey = false) => { get('cn-dot-' + name).focus(); get('cn-dot-' + name).dispatchEvent(new KeyboardEvent('keydown', { key: value, shiftKey, bubbles: true, cancelable: true })); await frames2(); };
    await press('RESET');
    out.again = score();
    await key('D', 'ArrowLeft', true);
    out.moved = get('cn-dot-D').getAttribute('aria-label');
    out.about = get('cn-about').textContent;
    await press('24 EVENTS');
    out.more = get('cn-score').innerText;
    await press('2. LORENTZ');
    out.observer = [score(), get('cn-dot-E').getAttribute('aria-label')];
    await press('GALILEI BOOST');
    out.everyday = [score(), get('cn-step').textContent];
    await press('3. SINH');
    out.stretch = [score(), document.querySelector('.cn-clock').getAttribute('d').split('L').length];
    await press('4. SAME MAP');
    out.plane = [score(), document.querySelector('.cn-gained').getAttribute('d').split('M').length - 1, get('cn-plane-note').hidden];
    get('cn-stretch').value = 0;
    get('cn-stretch').dispatchEvent(new Event('input'));
    await frames2();
    out.back = score();
    await key('C', 'PageUp');
    out.beside = get('cn-dot-C').getAttribute('aria-label');
    get('cn-rocket').value = 0;
    get('cn-rocket').dispatchEvent(new Event('input'));
    out.pairs = get('cn-pairs').rows.length;
    out.closed = !get('cn-plain').open;
    get('cn-plain').open = true;
    await frames2();
    out.table = get('cn-table').rows[1].innerText.replace(/\\s+/g, ' ');
    out.hash = location.hash;
    const view = get('lab-view');
    out.overflow = view.scrollWidth - view.clientWidth;
    let changes = 0;
    const watch = new MutationObserver((list) => (changes += list.length));
    watch.observe(document.querySelector('.cn-root'), { subtree: true, childList: true, attributes: true, characterData: true });
    await new Promise((r) => setTimeout(r, 300));
    out.changes = changes;
    return out;
  })()`);
  assert.match(seen.again, /^0 of 56/);
  assert.equal(seen.moved, 'Event D: t 0, x −1.5');
  assert.match(seen.about, /^D\. .*spacelike: /);
  assert.match(seen.more, /of 552 relations/);
  assert.match(seen.observer[0], /^0 of 56/);
  assert.equal(seen.observer[1], 'Event E: t −1.1, x 1.9');
  assert.match(seen.everyday[0], /^[1-9]\d* of 56/);
  assert.match(seen.everyday[1], /^Custom map/, 'the text of an example must not stay when it is no longer true');
  assert.match(seen.stretch[0], /^0 of 56/);
  assert.ok(seen.stretch[1] > 10, 'the line of the clock is curved');
  assert.match(seen.plane[0], /^4 of 56 relations changed 4 gained, 0 lost/);
  assert.deepEqual(seen.plane.slice(1), [2 * 4, false], 'four arrows, each a line and a head');
  assert.match(seen.back, /^0 of 56/);
  assert.match(seen.beside, /, y 2\.1$/);
  assert.deepEqual([seen.pairs, seen.closed], [8, true], 'seven intervals, and the plain part starts closed');
  assert.equal(seen.table, 'Lamp 5 5 Just barely, only by light');
  assert.equal(seen.hash, '#lab/cone');
  assert.equal(seen.overflow, 0);
  assert.equal(seen.changes, 0, 'nothing is drawn while nothing changes');
});
