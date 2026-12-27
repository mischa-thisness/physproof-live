// The proof graph in Chrome without WebGPU, plus the parts of graph.js that need no browser.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { classifyLiveActivityOp, syncLabelNodes } from '../public/graph.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('only compiler and status lines give a module a verdict, not a thought or a tool call that mentions one', () => {
  const kindOf = (kind, text) => classifyLiveActivityOp({ kind, text }).kind;
  assert.equal(kindOf('thinking', 'The earlier build failed on PhysProof.Validation.Omnibus, so I will read it again'), 'think');
  assert.equal(kindOf('tool', 'invoked: run_command (last run: exit=1)'), 'exec');
  assert.equal(kindOf('thinking', "It said: declaration uses 'sorry'"), 'think');
  assert.equal(kindOf('thinking', 'Build completed successfully, now the next file'), 'think');
  assert.equal(kindOf('lean', 'PhysProof/A.lean:3:1: error: unknown identifier'), 'fail');
  assert.equal(kindOf('status', 'Local workstation run failed in 3.00s · exit=1'), 'fail');
  assert.equal(kindOf('lean', '✔ [1/1] Built PhysProof.Util.AssertPureKernel (1.2s)'), 'built');
});

test('the shaders read the packed tier exactly: adding 0.5 above 2^23 turns E3 into E4', () => {
  const packed = 3 | (3 << 22);
  assert.equal(Math.trunc(Math.fround(Math.fround(packed) + 0.5)) & 7, 4);
  assert.equal(Math.trunc(Math.fround(packed)) & 7, 3);
  assert.doesNotMatch(graphSrc, /u32\((em|ext_meta\[iid\])\.w \+ 0\.5\)/);
});

test('the modules that graph.js looks up by name exist', () => {
  const block = graphSrc.slice(graphSrc.indexOf('const GATE_TARGETS = ['));
  const gates = block.slice(0, block.indexOf('];')).match(/PhysProof[\w.]+/g);
  const barrels = graphSrc.match(/if \((.+)\) barrelIds\.add/)[1].match(/PhysProof[\w.]+/g);
  const dossiers = fs.readFileSync(path.join(ROOT, 'public', 'data', 'dossier-validation.json'), 'utf8');
  assert.equal(gates.length, 3);
  for (const name of [...gates, ...barrels]) {
    if (name !== 'PhysProof.All') assert.ok(dossiers.includes(`"${name}"`), name);
  }
});

test('syncLabelNodes leaves the nodes alone that stay', () => {
  const moved = [];
  const parent = {
    childNodes: [],
    get firstChild() { return this.childNodes[0] ?? null; },
    insertBefore(node, next) {
      moved.push(node.name);
      this.childNodes.splice(next ? this.childNodes.indexOf(next) : this.childNodes.length, 0, node);
    },
  };
  const node = (name) => ({
    name,
    get nextSibling() { return parent.childNodes[parent.childNodes.indexOf(this) + 1] ?? null; },
    remove() { parent.childNodes.splice(parent.childNodes.indexOf(this), 1); },
  });
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map(node);
  syncLabelNodes(parent, [a, b, c]);
  moved.length = 0;
  syncLabelNodes(parent, [a, d, c]);
  assert.deepEqual(parent.childNodes.map((n) => n.name), ['a', 'd', 'c']);
  assert.deepEqual(moved, ['d']);
});

test('the graph in Chrome without WebGPU', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const live = { '/data/tours.json': null, '/pci-simplex.bin': null, '/data/pci-simplex.bin': null, '/dossier_ui.js': null };
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined });
      localStorage.setItem('ppl_graph_atlas_open', '1');
      window.WebSocket = class extends EventTarget { send() {} close() {} };`,
  });
  await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#graph` });
  const { evalJs } = cdp;
  const until = async (expression, what) => {
    for (const end = Date.now() + 20_000; !(await evalJs(expression)); await sleep(100)) {
      assert.ok(Date.now() < end, `${what}: ${await evalJs(`document.getElementById('graph-status')?.textContent ?? ''`)}`);
    }
  };
  const text = (id) => evalJs(`document.getElementById('${id}').textContent`);
  const click = (selector) => evalJs(`document.querySelector('${selector}').click()`);
  const still = `/0Hz IDLE/.test(document.getElementById('graph-view').textContent)`;

  await until(`document.querySelector('#graph-labels .glbl-sector')`, 'the labels never came');
  await t.test('stops drawing when nothing moves', () => until(still, 'still drawing'));

  await t.test('a domain label can be clicked while the graph redraws', async () => {
    const at = await evalJs(`(() => {
      for (const b of document.querySelectorAll('#graph-labels .glbl-sector:not(.is-sub)')) {
        const r = b.getBoundingClientRect();
        const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
        if (!b.contains(document.elementFromPoint(x, y))) continue;
        window.__label = b;
        return { x, y, title: b.querySelector('.glbl-sec-t').textContent };
      }
    })()`);
    assert.ok(at, 'every label is covered');
    const mouse = (type) => cdp.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: 'left', clickCount: 1 });
    await mouse('mousePressed');
    await sleep(250);
    assert.ok(await evalJs('window.__label.isConnected'), 'a redraw replaced the label');
    await mouse('mouseReleased');
    await until(`document.getElementById('graph-breadcrumb').textContent.toUpperCase().includes(${JSON.stringify(at.title)})`, 'the click did nothing');
    await click('#graph-breadcrumb [data-crumb="root"]');
  });

  await t.test('an open domain in the Atlas drawer closes with a click, and stays closed', async () => {
    const dom = `[...document.querySelectorAll('.gatlas-dom')].filter((d) => d.querySelector('.gatlas-subs'))`;
    const states = await evalJs(`(() => {
      const [a, b] = ${dom};
      for (const d of [a, b]) d.classList.remove('is-open');
      const click = (d) => { d.querySelector('.gatlas-row').click(); return [a, b].map((x) => x.classList.contains('is-open')); };
      return [click(a), click(a), click(a), click(b), click(a)];
    })()`);
    assert.deepEqual(states, [[true, false], [false, false], [true, false], [true, true], [false, true]]);
    await click('#graph-breadcrumb [data-crumb="root"]');
  });

  await t.test('the Omnibus import list is hidden', async () => {
    await evalJs(`(() => { const s = document.getElementById('graph-search'); s.value = 'PhysProof.Validation.Omnibus'; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    assert.doesNotMatch(await text('graph-search-cnt'), /^[1-9]/);
    await evalJs(`(() => { const s = document.getElementById('graph-search'); s.value = ''; s.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  });

  await t.test('the DELTA view finds the root gates', async () => {
    await click('#graph-delta-btn');
    await until(`!document.getElementById('graph-delta-bar').hidden`, 'no DELTA bar');
    const captions = await evalJs(`(async () => {
      const out = [];
      for (let i = 0; i < document.querySelectorAll('#graph-delta-pills .fbtn').length; i++) {
        document.querySelectorAll('#graph-delta-pills .fbtn')[i].click();
        out.push(document.getElementById('graph-delta-meta').textContent);
      }
      return out;
    })()`);
    assert.ok(captions.some((c) => /[1-9]\d* ghost arcs/.test(c)), captions.join('\n'));
    await click('#graph-delta-exit');
  });

  await t.test('says that a file failed, and asks for it again', async () => {
    await click('#graph-tours-btn');
    await until(`/could not be loaded/.test(document.getElementById('graph-tour-bar').textContent)`, 'no message about the tours');
    delete live['/data/tours.json'];
    await click('#graph-tours-btn');
    await until(`document.getElementById('graph-tours-btn').getAttribute('aria-pressed') === 'true'`, 'the tours are not asked for again');
    await until(`/could not be loaded/.test(document.querySelector('.g-embedded-dossier')?.textContent ?? '')`, 'no message about the dossier');
    await click('#graph-tours-btn');

    await click('[data-lens="unification"]');
    await until(`/NOT LOADED/.test(document.getElementById('ghud-color-hdr').textContent)`, 'no message about the lens');
    delete live['/data/pci-simplex.bin'];
    await click('[data-lens="unification"]');
    await until(`/crowns/.test(document.getElementById('ghud-legend').textContent)`, 'the lens data are not asked for again');
    assert.doesNotMatch(await text('ghud-color-hdr'), /NOT LOADED/);
  });
});
