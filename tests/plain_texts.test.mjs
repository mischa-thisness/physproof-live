import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const build = (...args) => spawnSync('python3', [path.join(ROOT, 'scripts/build_plain.py'), ...args], { encoding: 'utf8' });
const json = (...file) => JSON.parse(fs.readFileSync(path.join(...file), 'utf8'));

test('the files with plain texts in public/data are the ones that build_plain.py makes from plain/', () => {
  const { status, stderr } = build('--check');
  assert.equal(status, 0, stderr);
});

test('build_plain.py splits the texts like the dossiers, and names modules without text and texts without module', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plain-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const put = (name, doc) => fs.writeFileSync(path.join(dir, name), typeof doc === 'string' ? doc : JSON.stringify(doc));
  const dossiers = (area, ...modules) => ({ area, modules: Object.fromEntries(modules.map((name) => [name, {}])) });
  put('dossier-physics.json', dossiers('Physics', 'P.Physics.A', 'P.Physics.B'));
  put('dossier-vendor-x.json', dossiers('vendor/X', 'X.C'));
  put('out-01.json', { 'X.C': { plain: 'about C', goal: 'for C' }, 'P.Physics.A': { plain: ' about A ', goal: 'for A' } });
  put('out-02.json', { 'P.Physics.Gone': { plain: 'old', goal: 'old' } });
  put('out-03.json', '{"P.Physics.B": {"plain": "half'); // still being written
  const source = path.join(dir, 'plain');

  const first = build('--data', dir, '--source', source, '--import', dir);
  assert.equal(first.status, 1);
  assert.match(first.stderr, /SKIPPED .*out-03\.json/);
  assert.match(first.stdout, /WITHOUT TEXT P\.Physics\.B\nNO LONGER EXISTS P\.Physics\.Gone\n$/);
  assert.deepEqual(json(dir, 'plain-physics.json').modules, { 'P.Physics.A': ['about A', 'for A'] });
  assert.deepEqual(json(dir, 'plain-vendor-x.json').modules, { 'X.C': ['about C', 'for C'] });

  fs.rmSync(path.join(dir, 'out-03.json'));
  assert.equal(build('--data', dir, '--source', source, '--import', dir).status, 0);
  assert.equal(build('--data', dir, '--source', source, '--check').status, 0);
  put('plain-physics.json', {});
  assert.equal(build('--data', dir, '--source', source, '--check').status, 1);
});

test('a rollover shows the plain text of its own module, however late the text arrives (Chrome)', async (t) => {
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
  // Every request for plain texts waits until the test lets it through.
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.held = {};
    const load = window.fetch;
    window.fetch = (url, ...rest) => {
      const [, area] = String(url).match(/\\/data\\/plain-([\\w-]+)\\.json/) ?? [];
      return area ? new Promise((go) => { held[area] = () => go(load(url, ...rest)); }) : load(url, ...rest);
    };
    window.tip = () => {
      const part = (name) => document.querySelector('#ppl-tooltip.is-visible .ppl-tip-' + name)?.textContent;
      return { title: part('title'), plain: part('int'), technical: part('body') };
    };` });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });

  const until = async (expression, what) => {
    for (let i = 0; i < 200; i++) {
      const value = await cdp.evalJs(expression).catch(() => null);
      if (value) return value;
      await new Promise((r) => setTimeout(r, 100));
    }
    return assert.fail(`${what}: ${JSON.stringify(await cdp.evalJs('tip()'))}`);
  };
  const [a, b] = ['physics', 'foundations'].map((area) => {
    const [[name, [plain]]] = Object.entries(json(ROOT, 'public/data', `plain-${area}.json`).modules);
    return { name, plain, area };
  });
  // Two module names as the index writes them.
  await until('!!document.querySelector(".vrow .c-path")?.textContent', 'the index stays empty');
  await cdp.evalJs(`for (const [id, name] of ${JSON.stringify([['a', a.name], ['b', b.name]])}) {
    const el = Object.assign(document.createElement('span'), { className: 'c-path', id, textContent: name.replace('PhysProof.', '') });
    document.body.append(el);
  }`);
  const hover = (id, name) => until(`(() => {
    document.getElementById('${id}').dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
    return tip().title === '${name}' && held['${id === 'a' ? a.area : b.area}'] && tip();
  })()`, `no rollover for ${name}`);
  const settle = () => cdp.evalJs('new Promise((done) => setTimeout(() => done(tip()), 600))');

  assert.deepEqual(await cdp.evalJs('Object.keys(held)'), [], 'nothing is loaded before the first rollover');
  const general = await hover('a', a.name);
  assert.ok(general.plain && general.plain !== a.plain, 'the general text stays until the own one is there');

  const other = await hover('b', b.name);
  await cdp.evalJs(`held.${a.area}()`);
  assert.deepEqual(await settle(), other, 'the late text of the first module leaves the second one alone');

  // The index uses its rows again: the name under the pointer can change while its text is on the way.
  await cdp.evalJs(`document.getElementById('b').textContent = 'no module'; held.${b.area}()`);
  assert.deepEqual(await settle(), other, 'a late text must not go to a row that shows something else by now');

  assert.deepEqual(await hover('a', a.name), { ...general, plain: a.plain }, 'only the plain text is replaced');
});
