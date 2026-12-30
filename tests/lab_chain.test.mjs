import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { chainLine } from '../scripts/build_chain_line.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const map = JSON.parse(text('data/lab-chain.json'));
const link = new Map(map.links.map((l) => [l.id, l]));
const status = (ids) => ids.map((id) => link.get(id).status);
const count = (list, kind) => list.filter((k) => k === kind).length;

test('#lab/chain: a link counts as proved only through a proof in the library', () => {
  const { moduleMetrics } = JSON.parse(text('data/env-manifest.json'));
  const kinds = new Set(['proved', 'compiled', 'special', 'literature', 'assumed', 'conjecture', 'missing']);
  for (const l of map.links) {
    assert.ok(kinds.has(l.status), `${l.id}: ${l.status}`);
    assert.ok(l.plain && l.claim, l.id);
    if (l.status === 'proved' || l.status === 'special') assert.ok(l.theorems.some((t) => t.where === 'main'), `${l.id} has no theorem in the library`);
    if (l.status === 'compiled') assert.ok(l.landed && l.theorems.some((t) => t.where !== 'main'), l.id);
    if (['literature', 'assumed', 'conjecture'].includes(l.status)) assert.ok(l.gap, `${l.id} must say what is not shown`);
    for (const t of [...l.theorems, ...l.near]) {
      const module = t.file.replace(/\.lean$/, '').replaceAll('/', '.');
      assert.equal(t.where === 'main', Boolean(t.mainLine), `${l.id} ${t.name}`);
      // Pages exist only for modules in the library, so only those are opened in it.
      if (t.where === 'main') assert.ok(moduleMetrics[module], `${module} is not in the library`);
    }
    for (const key of [...l.lit, ...l.exp.src]) assert.match(map.sources[key]?.url ?? '', /^https:\/\/(doi\.org|arxiv\.org)\//, `${l.id}: ${key}`);
  }
  for (const j of map.joints) for (const id of j.between) assert.ok(link.has(id), `${j.id}: ${id}`);
});

test('#lab/chain: each road is one line, and what is put in by hand stays marked', () => {
  const { main, causal } = map.road;
  for (let i = 1; i < main.length; i++) assert.equal(link.get(main[i]).a, link.get(main[i - 1]).b, `${main[i - 1]} to ${main[i]}`);
  for (let i = 1; i < causal.length; i++) assert.equal(link.get(causal[i]).a, link.get(causal[i - 1]).b, `${causal[i - 1]} to ${causal[i]}`);
  // Spacetime, and the Clausius relation with an entropy that goes with area. The first step, the Born rule, the warm vacuum, conserved energy (classical matter only) and measured gravity are special cases.
  assert.deepEqual(main.filter((id) => link.get(id).status === 'assumed'), ['L07', 'L10']);
  assert.deepEqual(main.filter((id) => link.get(id).status === 'special'), ['L01', 'L02', 'L08', 'L09', 'L19', 'L17']);
  assert.equal(main.filter((id) => link.get(id).status === 'proved').length, 5);
  assert.equal(link.get('L18').status, 'missing');
  const plain = map.plain.join(' ');
  for (const said of ['two assumptions', 'It does not show that space itself is made of information.', 'Neither road yet gives a confirmed number']) assert.ok(plain.includes(said), said);
  assert.doesNotMatch(JSON.stringify(map), /breakthrough|\bnovel\b|first in Lean/i);
});

test('the line on the index shows the same marks as the page', () => {
  const html = text('index.html').match(/<a id="chain-line"[\s\S]*?<\/a>/)[0];
  const road = status(map.road.main);
  assert.deepEqual([...html.matchAll(/<i data-s="(\w+)"/g)].map((m) => m[1]), road);
  assert.ok(text('index.html').includes(chainLine(map)), 'the line is out of date: npm run sync:copy');
  // Names of theorems in a rollover are names from the map, and every rollover says what its link is.
  for (const [, id, title, tip] of html.matchAll(/<i [^>]*data-l="(\w+)" data-tip-title="([^"]+)"[^>]* data-tip="([^"]+)"/g)) {
    const l = link.get(id);
    assert.equal(title, `${id} · ${l.a} → ${l.b}`);
    const [technical, plain] = tip.split('&#30;');
    assert.equal(plain, l.plain, id);
    assert.ok(technical.length > 80 && technical.length < 420, `${id}: ${technical.length}`);
    for (const [, name] of technical.matchAll(/`([\p{L}]\S*_\S+)`/gu)) assert.ok(name === l.claim || l.theorems.some((t) => t.name.split('.').at(-1) === name), `${id}: ${name}`);
  }
  assert.throws(() => chainLine({ ...map, links: map.links.map((l) => (l.id === 'L06' ? { ...l, status: 'assumed' } : l)) }), /L06/, 'a link whose status changes needs a new text');
  const tally = Object.fromEntries([...html.matchAll(/<span data-s="(\w+)">(\d+) /g)].map((m) => [m[1], Number(m[2])]));
  assert.deepEqual(tally, Object.fromEntries([...new Set(road)].map((kind) => [kind, count(road, kind)])));
  assert.ok(html.includes(`>${count(road, 'proved')} OF ${road.length} PROVED<`) && html.includes('href="#lab/chain"'));
  assert.ok(!/lab_chain|lab-chain/.test(text('index.html') + text('app.js')), 'the page is loaded only with its tab');
  assert.ok(!/\.style\.|innerHTML|eval\(|^import /m.test(text('lab_chain.js')));
});

for (const [name, width, height, mobile] of [['desktop', 1280, 800, false], ['phone', 375, 812, true]]) {
  test(`#lab/chain in Chrome, ${name}: opened from the index, the signal goes exactly as far as what is accepted`, { timeout: 90_000 }, async (t) => {
    const chromeBin = findChromeBinary();
    if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
    const { srv, port } = await startStaticServer();
    t.after(() => closeServer(srv));
    const chrome = await launchChrome(chromeBin);
    t.after(() => chrome.shutdown());
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.problems = [];
      addEventListener('error', (e) => problems.push(String(e.message)));
      addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
      addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await cdp.evalJs(`(async () => {
      window.until = async (ready, tries = 400) => { for (let i = 0; i < tries && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      window.verdict = () => document.querySelector('.ch-verdict').textContent;
      window.chip = (kind) => document.querySelector('.ch-chip[data-kind="' + kind + '"]');
    })()`);
    assert.ok(await cdp.evalJs(`until(() => document.getElementById('chain-line')?.getClientRects().length)`));
    const line = await cdp.evalJs(`(() => { const a = document.getElementById('chain-line'); return [a.scrollWidth - a.clientWidth, a.clientHeight > 20]; })()`);
    assert.deepEqual(line, [0, true]);
    const blank = await cdp.evalJs(`[...document.querySelectorAll('#chain-line .cl-road i')].filter((i) => { const b = getComputedStyle(i, '::before'); return b.backgroundImage === 'none' && b.backgroundColor === 'rgba(0, 0, 0, 0)'; }).map((i) => i.dataset.l + ' ' + i.dataset.s)`);
    assert.deepEqual(blank, [], 'every link is drawn: one without a colour looks like a gap');
    if (!mobile) {
      const box = await cdp.evalJs(`(() => { const r = document.querySelector('#chain-line [data-l="L06"]').getBoundingClientRect(); return [r.x + r.width / 2, r.y + 3, r.height]; })()`);
      assert.ok(box[2] >= 20, 'one can point at a link anywhere in the height of the line');
      await cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box[0], y: box[1] });
      assert.ok(await cdp.evalJs(`until(() => /^L06 · Entropy → Heat/.test(document.querySelector('.ppl-tip-title')?.textContent))`), 'the rollover of one link');
    }
    await cdp.evalJs(`document.getElementById('chain-line').click()`);
    assert.ok(await cdp.evalJs(`until(() => document.querySelector('.ch-verdict')?.textContent && getComputedStyle(document.querySelector('.ch-root')).display === 'flex')`));
    assert.equal(await cdp.evalJs('location.hash'), '#lab/chain');

    // A click on one link of the line opens the page at that link.
    await cdp.evalJs(`document.querySelector('#chain-line [data-l="L10"]').click()`);
    assert.match(await cdp.evalJs(`document.querySelector('h3.ch-title').textContent`), /Horizon temperature ⟹ Horizon entropy/);

    const reach = (accepted) => { const i = map.road.main.findIndex((id) => !accepted.includes(link.get(id).status)); return map.road.main[i]; };
    assert.match(await cdp.evalJs('verdict()'), new RegExp(`stops at ${reach(['proved'])},`));
    // The compiled proofs have a mark of their own: with everything else accepted the signal stops at the first of them.
    for (const kind of ['literature', 'assumed', 'special', 'conjecture'].filter((k) => [...map.road.main, ...map.road.causal].some((id) => link.get(id).status === k))) await cdp.evalJs(`chip('${kind}').click()`);
    const waiting = map.links.some((l) => l.status === 'compiled');
    if (waiting) {
      assert.match(await cdp.evalJs('verdict()'), /stops at L06, Entropy ⟹ Heat \(compiled, not in library yet\)/);
      await cdp.evalJs(`chip('compiled').click()`);
    }
    const all = await cdp.evalJs('verdict()');
    assert.match(all, /reaches EINSTEIN’S EQUATION on 5 proved \+ .*2 assumed, and stops at L18 \(missing\)/);
    assert.match(all, /ORDER: stops at B6/);

    const seen = await cdp.evalJs(`(async () => {
      const out = { clipped: [], outside: [], noTip: [], small: 0, notLanded: true };
      const root = document.querySelector('.ch-root');
      const view = document.getElementById('lab-view');
      for (const row of root.querySelectorAll('.ch-row')) {
        row.click();
        await settle();
        const id = row.querySelector('.ch-row-id').textContent;
        if (view.scrollWidth > view.clientWidth) out.clipped.push(id + ' overflow');
        for (const n of root.querySelectorAll('p,h2,h3,h4,li,button,a,span,code')) if (n.clientWidth && n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== 'inline') out.clipped.push(id + ' ' + n.textContent.slice(0, 40));
        for (const n of root.querySelectorAll('svg text')) { const a = n.getBoundingClientRect(), b = n.ownerSVGElement.getBoundingClientRect(); if (a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 1) out.outside.push(id + ' ' + n.textContent); }
        for (const n of root.querySelectorAll('button,input,[role=button]')) if (!n.closest('[data-tip],[data-lean-mod]')) out.noTip.push(id + ' ' + n.textContent.slice(0, 40));
        out.small += [...root.querySelectorAll('p,li,text')].filter((n) => parseFloat(getComputedStyle(n).fontSize) < 11).length;
      }
      const row = [...root.querySelectorAll('.ch-row')].find((n) => n.querySelector('.ch-row-id').textContent === 'L14');
      row.click();
      const slider = root.querySelector('.ch-demo input');
      const before = root.querySelector('.ch-out').textContent;
      slider.value = -1;
      slider.dispatchEvent(new Event('input'));
      out.demo = root.querySelector('.ch-out').textContent !== before;
      [...root.querySelectorAll('.ch-demo button')].find((n) => n.textContent.startsWith('SET')).click();
      out.balanced = root.querySelector('.ch-out').textContent;
      out.problems = problems;
      return out;
    })()`);
    assert.deepEqual([seen.clipped, seen.outside, [...new Set(seen.noTip)], seen.small], [[], [], [], 0]);
    assert.ok(seen.demo);
    assert.match(seen.balanced, /CLAUSIUS HOLDS$/);
    assert.deepEqual(seen.problems, []);

    for (const w of mobile ? [390, 700] : [1920, 1440, 1100, 880]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height, deviceScaleFactor: 1, mobile });
      const crossed = await cdp.evalJs(`(async () => {
        await until(() => document.querySelector('.ch-strip').viewBox.baseVal.width === document.querySelector('.ch-strip-box').clientWidth);
        const boxes = [...document.querySelectorAll('.ch-strip text')].map((n) => [n.textContent, n.getBoundingClientRect()]);
        return boxes.flatMap(([a, r], i) => boxes.slice(i + 1).filter(([, q]) => r.left < q.right && q.left < r.right && r.top < q.bottom - 2 && q.top < r.bottom - 2).map(([b]) => a + ' / ' + b));
      })()`);
      assert.deepEqual(crossed, [], `names cross at ${w}px`);
    }
  });
}
