import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { PLAIN_KEYS, createPlain } from '../public/engine_plain.js';
import * as W from '../public/engine_witness.js';
import { summarizeBench } from '../public/engine_ui.js';
import { STAGE0_LRAT_ERROR_NAMES } from '../public/stage0_lrat.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file));

// Stands in for the page: every element is its text.
const h = (_tag, _attrs, ...kids) => kids.flat(Infinity).filter((k) => k !== null && k !== undefined && k !== false).join('');
const root = { classList: { toggle() {} } };
const button = (...args) => Object.assign(Object(h(...args)), { setAttribute() {} });
const words = (state) => createPlain({ h: (tag, ...rest) => (tag === 'button' ? button(tag, ...rest) : h(tag, ...rest)), state, W, root });

test('every rule, planted fault and answer of the checker has its plain words, and none is left over', () => {
  const bench = summarizeBench(JSON.parse(read('public/data/bench-v1.json')));
  assert.deepEqual([...PLAIN_KEYS.rules].sort(), W.WITNESSES.map((w) => w.id).sort());
  assert.deepEqual([...PLAIN_KEYS.faults].sort(), bench.faults.map((f) => f.kind).sort());
  assert.deepEqual([...PLAIN_KEYS.codes].sort(), Object.values(STAGE0_LRAT_ERROR_NAMES).filter((name) => name !== 'Verified').sort());
  assert.deepEqual(PLAIN_KEYS.stages, ['propose', 'refute', 'prove', 'audit', 'attack', 'admit']);
});

test('the figures in the stories of the false rules are those of the counterexamples', () => {
  const story = (id) => words({}).say(`rule.${id}`);
  const value = (id) => { const { got } = W.evaluate(W.WITNESSES.find((w) => w.id === id)); return Number(got.n) / Number(got.d); };
  const bound = (id) => { const { bound: b } = W.evaluate(W.WITNESSES.find((w) => w.id === id)); return Number(b.n) / Number(b.d); };
  for (const [id, figure] of [
    ['i3322-15', `by about ${(value('i3322-15') - bound('i3322-15')).toFixed(5)}`],
    ['i3322-21', `${bound('i3322-21')}`],
    ['i3322-21', `about ${value('i3322-21').toFixed(5)}`],
    ['magic', `here ${bound('magic').toFixed(2)}`],
    ['magic', `for ${value('magic').toFixed(2)}`],
    ['qca', `${Math.round((Math.sqrt(value('qca')) - 1) * 100)} percent`],
  ]) assert.ok(story(id).includes(figure), `${id}: ${figure}`);
  assert.ok(value('kirkwood') < 0 && value('word6') < 0 && value('kcbs') > 2);
});

test('without its files the page says nothing that it could not know', () => {
  const { say, tell } = words({});
  const later = ['eng.bench.rounds', 'eng.bench.transfer', 'eng.bench.loop']; // these panels need the file themselves
  for (const key of PLAIN_KEYS.texts.filter((k) => !later.includes(k))) {
    const text = String(say(key) ?? tell(key) ?? '');
    assert.doesNotMatch(text, /undefined|NaN|null/, key);
  }
});

test('ENGINE on a phone: plain words in every panel, in readable size, and one switch for all of them', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('no Chrome binary on this host');
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const files = Object.fromEntries(['engine.bin', 'engine-nodes-1.bin', 'engine-nodes-2.bin', 'engine-nodes-3.bin', 'engine-nodes-4.bin'].map((name) => [`/${name}`, read(`fixtures/${name}`)]));
  const { srv, port } = await startStaticServer(files);
  t.after(() => closeServer(srv));
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#engine/propose` });
  const until = async (what, code) => {
    for (const end = Date.now() + 20_000; !(await cdp.evalJs(code)); await new Promise((r) => setTimeout(r, 50))) assert.ok(Date.now() < end, what);
  };

  for (const stage of PLAIN_KEYS.stages) {
    await cdp.evalJs(`location.hash = '#engine/${stage}'`);
    await until(`${stage} opens`, `document.querySelector('#eg-tab-${stage}[aria-selected="true"]') && document.querySelectorAll('#engine-view .eg-stage .eg-pn').length > 1 && ![...document.querySelectorAll('#engine-view .eg-stage .eg-dim')].some((e) => /^Loading /.test(e.textContent))`); // a panel gets its words together with its file
    const seen = await cdp.evalJs(`(() => {
      const shown = (e) => e.getClientRects().length > 0, size = (e) => parseFloat(getComputedStyle(e).fontSize);
      const panels = [...document.querySelectorAll('#engine-view .eg-stage .eg-pn')].filter(shown);
      const words = [...document.querySelectorAll('#engine-view .eg-say:not(details) p')].filter(shown);
      return {
        lead: document.querySelector('#engine-view .eg-stage > .eg-say b')?.textContent ?? '',
        without: panels.filter((p) => !p.querySelector('.eg-say, .eg-tell')).map((p) => p.querySelector('h3')?.textContent ?? p.className),
        smallest: Math.min(...words.map(size)),
        wide: document.documentElement.scrollWidth > innerWidth,
        tab: document.querySelector('#eg-tab-${stage} .eg-tell')?.textContent ?? '',
      };
    })()`);
    assert.ok(seen.lead && seen.tab, `${stage} begins with its plain words`);
    assert.deepEqual(seen.without, [], `${stage}: panels without plain words`);
    assert.ok(seen.smallest >= 16, `${stage}: ${seen.smallest} px`);
    assert.equal(seen.wide, false, `${stage} fits the screen`);
  }

  const count = `[...document.querySelectorAll('#engine-view :is(.eg-say, .eg-tell)')].filter((e) => e.getClientRects().length).length`;
  assert.ok((await cdp.evalJs(count)) > 5);
  await cdp.evalJs(`document.querySelector('.eg-switch').click()`);
  assert.equal(await cdp.evalJs(count), 0, 'the switch hides all of them');
  await cdp.send('Page.reload');
  await until('the page is back', `document.querySelector('.eg-switch')?.textContent === 'PLAIN WORDS: OFF' && document.querySelector('#engine-view .eg-stage .eg-pn')`);
  assert.equal(await cdp.evalJs(count), 0, 'and the choice is remembered');
  await cdp.evalJs(`document.querySelector('.eg-switch').click()`);
  assert.ok((await cdp.evalJs(count)) > 5);
});
