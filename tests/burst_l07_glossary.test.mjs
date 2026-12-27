// The glossary: figures for agents come from meta.json, lookups by id are exact, typos in the first letter are found,
// and the search box and the Enter key of the drawer do what they show.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { GLOSSARY_ENTRIES, formatGlossaryProse, getGlossaryEntry, glossaryMetrics, searchGlossary } from '../public/glossary_data.js';
import { handleMcpRequest } from '../src/agent_interop.ts';
import { READONLY_TOOLS } from '../public/webmcp.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const DATA = path.resolve(import.meta.dirname, '../public/data');
const META = JSON.parse(fs.readFileSync(path.join(DATA, 'meta.json'), 'utf8'));
META.trust_contracts.repos.system.live_actuals.metal_tcb_verifier_sloc = 1234;
META.trust_contracts.repos.live.live_actuals.docs_indexed = 987;

async function rpc(method, params, meta) {
  const env = {
    CORPUS_R2: { get: async (key) => (key === 'head/meta.json' && meta ? { json: async () => meta } : null) },
    ASSETS: { fetch: async () => new Response('', { status: 404 }) },
  };
  const res = await handleMcpRequest(
    new Request('https://physproof.thisness.us/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env
  );
  return (await res.json()).result;
}

test('glossary for agents: the figures come from meta.json, and without it they are dashes', async (t) => {
  const tool = async (id, meta) => JSON.parse((await rpc('tools/call', { name: 'physproof_glossary', arguments: { id } }, meta)).content[0].text).entry;
  assert.match((await tool('metal-4way-tcb', META)).tech, /1,234 SLOC/);
  assert.match((await tool('sanctuary-docs-archive', META)).tech, /987 indexed docs/);
  assert.match((await tool('metal-4way-tcb', null)).tech, /— SLOC/);

  const all = JSON.parse((await rpc('resources/read', { uri: 'physproof://glossary' }, META)).contents[0].text).entries;
  assert.match(all.find((e) => e.id === 'metal-4way-tcb').tech, /1,234 SLOC/);

  const web = READONLY_TOOLS.find((x) => x.name === 'physproof_glossary');
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, '/meta.json');
    return Response.json(META);
  });
  assert.match((await web.execute({ id: 'metal-4way-tcb' })).entry.tech, /1,234 SLOC/);
  globalThis.fetch.mock.mockImplementation(async () => new Response('', { status: 503 }));
  assert.match((await web.execute({ id: 'metal-4way-tcb' })).entry.tech, /— SLOC/);
});

test('glossary: every placeholder has a figure', () => {
  const figures = glossaryMetrics(META);
  for (const e of GLOSSARY_ENTRIES) {
    for (const field of ['term', 'tech', 'intuition', 'eq', 'trap']) assert.doesNotMatch(formatGlossaryProse(e[field], figures), /\{\{|—(?= (?:SLOC|Killed|Mutants))/, `${e.id}.${field}`);
  }
});

test('glossary: an id is looked up exactly, not as part of another word', () => {
  for (const key of ['the', 'theorem', 'er', 'lab', '-']) assert.equal(getGlossaryEntry(key), null, key);
  for (const [key, id] of [['sv39', 'sv39'], ['#glossary/sv39', 'sv39'], ['Cache.Main', 'olean-cache'], ['Import Graph', 'import-graph']]) assert.equal(getGlossaryEntry(key)?.id, id);
});

test('glossary: one wrong letter is found in any place of the word', () => {
  for (const typo of ['xv39', 'xsv39', 'sv3x']) assert.ok(searchGlossary(typo).some((e) => e.id === 'sv39'), typo);
  for (const typo of ['dymplectic', 'xsymplectic', 'symplectik']) assert.ok(searchGlossary(typo).some((e) => e.id === 'symplectic-integrators'), typo);
});

test('glossary drawer in Chrome: a jump empties the search box, and Enter works on the focused button', { skip: findChromeBinary() ? false : 'No local Chromium/Chrome binary available' }, async (t) => {
  const { srv, port } = await startStaticServer({});
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(findChromeBinary());
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/#glossary`);
  t.after(() => cdp.close());
  const until = async (expression, what) => {
    for (let i = 0; i < 150; i++) {
      if (await cdp.evalJs(`Boolean(${expression})`).catch(() => false)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.fail(what);
  };
  const cards = `document.querySelectorAll('.lv-gloss-card:not([hidden])').length`;
  await until(`${cards} === ${GLOSSARY_ENTRIES.length}`, 'the glossary should open');
  await cdp.evalJs(`(() => { const q = document.querySelector('#lv-search'); q.focus(); q.value = 'landauer'; q.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await until(`${cards} < 40`, 'the search should filter');
  await cdp.evalJs(`document.querySelector('.lv-gloss-card:not([hidden])  [data-tip-key="gloss.dag_chip"]').click()`);
  assert.equal(await cdp.evalJs(cards), GLOSSARY_ENTRIES.length);
  assert.equal(await cdp.evalJs(`document.querySelector('#lv-search').value`), '', 'an unfiltered list has an empty search box');

  const key = async (name, code) => {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: code, ...(name === 'Enter' ? { text: '\r' } : {}) });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: code });
  };
  await cdp.evalJs(`(() => {
    window.clicked = [];
    document.querySelector('.lv-gloss').addEventListener('click', (ev) => { window.clicked.push(ev.target.dataset.tipKey || ''); ev.stopPropagation(); }, true);
    document.querySelector('#lv-search').focus();
  })()`);
  await key('ArrowDown', 40);
  assert.equal(await cdp.evalJs(`document.querySelectorAll('.is-kbd-active').length`), 1);
  await key('Enter', 13);
  assert.equal(await cdp.evalJs(`window.clicked.length`), 1, 'Enter in the search box opens the marked card');
  assert.doesNotMatch((await cdp.evalJs('window.clicked'))[0], /^gloss\.cat\./);
  await cdp.evalJs(`document.querySelector('[data-tip-key="gloss.cat.lean"]').focus()`);
  await key('Enter', 13);
  assert.deepEqual((await cdp.evalJs('window.clicked')).slice(1), ['gloss.cat.lean'], 'Enter on a focused button presses that button');
});
