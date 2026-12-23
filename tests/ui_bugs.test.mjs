import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

import { summarizeSimMemory } from '../public/engine_ui.js';
import { summarizeMetalStatus } from '../public/metal_status.js';
import { axiomBadge, conveyorStages } from '../public/soc_ui.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { NdjsonBuilder, addGoodTheorem, deepTheorem, forgedArithmetic } from './helpers/proof_files.mjs';
import { withDatedRecords } from './helpers/status_files.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.gz': 'application/gzip',
};

/**
 * Serves `public/`. `live` maps the paths of files that change between releases to their content (bytes or JSON), cached
 * as on the site, or to null if they fail to load.
 */
function startStaticServer(live = {}) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    let p = u.pathname;
    if (u.searchParams.has('log')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        u.searchParams.get('log') === 'status'
          ? JSON.stringify({ rooms: {} })
          : JSON.stringify({ events: [], sessions: [], human_totals: {}, agent_totals: {}, totals: {} })
      );
      return;
    }
    if (live[p] === null) {
      res.writeHead(503);
      res.end();
      return;
    }
    if (live[p]) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(p)], 'Cache-Control': 'public, max-age=120, stale-while-revalidate=86400' });
      res.end(Buffer.isBuffer(live[p]) ? live[p] : JSON.stringify(live[p]));
      return;
    }
    if (p === '/' || p === '') p = '/index.html';
    let fp = path.join(PUB, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      const alt = path.join(PUB, 'data', p.replace(/^\/+/, ''));
      if (fs.existsSync(alt) && !fs.statSync(alt).isDirectory()) fp = alt;
    }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    const ext = path.extname(fp);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('Package 5 source invariants: glossary stash/close, phase2_sim setPaused + visibilitychange, Control & Engine pause wiring', () => {
  const appJs = fs.readFileSync(path.join(PUB, 'app.js'), 'utf8');
  const p2Js = fs.readFileSync(path.join(PUB, 'phase2_sim.js'), 'utf8');
  const ctrlJs = fs.readFileSync(path.join(PUB, 'control_ui.js'), 'utf8');
  const engJs = fs.readFileSync(path.join(PUB, 'engine_ui.js'), 'utf8');
  const lvJs = fs.readFileSync(path.join(PUB, 'lean_viewer.js'), 'utf8');
  const glJs = fs.readFileSync(path.join(PUB, 'glossary_ui.js'), 'utf8');

  assert.ok(appJs.includes('leanViewer?.isOpen?.()') && appJs.includes('leanViewer.close()'), 'ensureKernelDrawer must close open leanViewer');
  assert.ok(lvJs.includes('lastGlossaryTerm') && lvJs.includes('ctx.ensureKernelDrawer?.(false)'), 'lean_viewer.js must preserve glossary term and dismiss kernel drawer on return');
  assert.ok(appJs.includes("engineController?.setPaused?.(mode !== 'engine')"), 'switchView must pause Engine');
  assert.ok(appJs.includes("engineController?.setPaused?.(currentMode !== 'engine')"), 'ensureEngineMounted must apply current pause state');

  assert.ok(p2Js.includes('setPaused(nextPaused)') && p2Js.includes('stopFrame()'), 'phase2_sim.js must expose setPaused cancelling RAF');
  assert.ok(p2Js.includes("addEventListener('visibilitychange', onVisibilityChange)"), 'phase2_sim.js must pause when tab is hidden');
  assert.ok(p2Js.includes("removeEventListener('visibilitychange', onVisibilityChange)"), 'phase2_sim.js must clean up visibilitychange listener on destroy');

  assert.ok(ctrlJs.includes('phase2SimCtrl = m.mountPhase2DisturbanceSim('), 'control_ui.js must retain phase2SimCtrl');
  assert.ok(ctrlJs.includes('phase2SimCtrl?.setPaused?.(paused)'), 'control_ui.js setPaused must pause phase2SimCtrl');

  assert.ok(engJs.includes('setPaused: (nextPaused) =>') && engJs.includes('phase2SimCtrl?.setPaused?.(paused)'), 'engine_ui.js must expose setPaused pausing phase2SimCtrl');
  assert.ok(lvJs.includes('getActiveGlossaryTerm') && glJs.includes('getActiveTerm()'), 'glossary/viewer must expose active term for restore');
});

test('Package 5 browser verification (Chrome): glossary->#verify visibility & term restore (1440px + 375px) + 0 RAF across all views->INDEX', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const base = `http://127.0.0.1:${port}`;
  // 5A: Glossary open -> #verify/hensen2015_e4 on desktop (1440x900) and mobile (375x812)
  for (const vp of [
    { name: 'desktop-1440', width: 1440, height: 900, mobile: false },
    { name: 'mobile-375', width: 375, height: 812, mobile: true },
  ]) {
    const cdp = await openCdpPage(chrome.cdpPort, `${base}/#glossary/nanoda-lib`);
    try {
      await cdp.send('Page.bringToFront');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile });
      await cdp.send('Page.reload', { ignoreCache: true });
      await sleep(1200);

      await cdp.evalJs(`location.hash = '#verify/hensen2015_e4';`);
      await sleep(700);
      const afterVerify = await cdp.evalJs(`(() => {
        const kd = document.getElementById('kernel-drawer');
        const lv = document.getElementById('lean-viewer-drawer');
        const rect = kd ? kd.getBoundingClientRect() : null;
        const cx = rect ? Math.min(window.innerWidth - 4, Math.max(4, rect.left + rect.width / 2)) : 0;
        const cy = rect ? Math.min(window.innerHeight - 4, Math.max(4, rect.top + Math.min(120, rect.height / 2))) : 0;
        const hit = rect && rect.width > 0 ? document.elementFromPoint(cx, cy) : null;
        return {
          kdHidden: kd?.hidden,
          lvHidden: lv?.hidden,
          hitInsideKernel: Boolean(hit && kd && kd.contains(hit)),
          hitInsideViewer: Boolean(hit && lv && lv.contains(hit)),
        };
      })()`);
      assert.equal(afterVerify.kdHidden, false, `${vp.name}: kernel drawer must be open`);
      assert.equal(afterVerify.lvHidden, true, `${vp.name}: glossary viewer must close when kernel drawer opens`);
      assert.equal(afterVerify.hitInsideKernel, true, `${vp.name}: kernel drawer must receive top hit-test (not covered by glossary)`);
      assert.equal(afterVerify.hitInsideViewer, false, `${vp.name}: glossary viewer must not intercept hits over kernel drawer`);

      // Return to #glossary -> must restore exact same term (nanoda-lib)
      await cdp.evalJs(`location.hash = '#glossary';`);
      await sleep(700);
      const afterReturn = await cdp.evalJs(`(() => {
        const lv = document.getElementById('lean-viewer-drawer');
        const kd = document.getElementById('kernel-drawer');
        const targetCard = lv?.querySelector?.('.lv-gloss-card.is-target');
        return {
          hash: location.hash,
          lvHidden: lv?.hidden,
          kdHidden: kd?.hidden,
          targetSlug: targetCard?.dataset?.slug || null,
        };
      })()`);
      assert.equal(afterReturn.lvHidden, false, `${vp.name}: glossary must reopen`);
      assert.equal(afterReturn.kdHidden, true, `${vp.name}: kernel drawer must close when returning to glossary`);
      assert.equal(afterReturn.targetSlug, 'nanoda-lib', `${vp.name}: returning to #glossary must restore nanoda-lib term`);
      assert.equal(afterReturn.hash, '#glossary/nanoda-lib', `${vp.name}: hash must restore #glossary/nanoda-lib`);
    } finally {
      await cdp.close();
    }
  }

  // 5B: Open EVERY view -> return to INDEX -> assert 0 animation frames over 2000ms
  const cdp = await openCdpPage(chrome.cdpPort, `${base}/`);
  try {
    await cdp.send('Page.bringToFront');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        (() => {
          const origRaf = window.requestAnimationFrame.bind(window);
          window.__rafLog = [];
          window.__rafCounting = false;
          window.requestAnimationFrame = function(cb) {
            const stack = (new Error()).stack || '';
            return origRaf(function(ts) {
              if (window.__rafCounting) window.__rafLog.push(stack.split('\\n').slice(1, 3).join(' | '));
              return cb(ts);
            });
          };
        })();
      `,
    });
    await cdp.send('Page.reload', { ignoreCache: true });
    await sleep(1200);

    for (const h of ['#graph', '#journal', '#os', '#soc', '#control', '#lab', '#telemetry', '#engine']) {
      await cdp.evalJs(`location.hash = ${JSON.stringify(h)};`);
      await sleep(1100);
      await cdp.evalJs(`document.getElementById('tab-index')?.click();`);
      await sleep(250);
      await cdp.evalJs(`window.__rafLog = []; window.__rafCounting = true;`);
      await sleep(2000);
      const res = await cdp.evalJs(`(() => { window.__rafCounting = false; return { count: window.__rafLog.length, sample: window.__rafLog.slice(0, 2) }; })()`);
      assert.equal(res.count, 0, `Expected 0 RAF callbacks over 2s after returning from ${h} to INDEX, got ${res.count}: ${JSON.stringify(res.sample)}`);
    }
  } finally {
    await cdp.close();
  }
});

test('#lab/gap in Chrome: no errors, no sideways scroll, verdicts follow the program, proof button only when listed', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const [width, height, mobile] of [[1440, 900, false], [375, 812, true]]) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    try {
      await cdp.send('Page.bringToFront');
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: "window.__errs=[];addEventListener('error',(e)=>__errs.push(e.message));addEventListener('unhandledrejection',(e)=>__errs.push(String(e.reason)));" });
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/gap` });
      const out = await cdp.evalJs(`(async () => {
        const until = async (f) => { for (let i = 0; i < 100; i++) { const v = f(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } return null; };
        const panel = await until(() => document.querySelector('#lab-gap-panel .gp-root')?.closest('#lab-gap-panel'));
        if (!panel) return { mounted: false };
        const says = (re) => until(() => (re.test(panel.textContent) ? true : null));
        const chip = (name) => [...panel.querySelectorAll('button')].find((b) => b.textContent === name);
        const stops = await says(/Stops after 3 steps/);
        chip('Count forever').click();
        const never = await says(/never/i);
        const wide = panel.scrollWidth - panel.clientWidth;
        const { mountGapLabPanel, TILE_PROOF_KEY } = await import('/lab_gap.js');
        const offered = [];
        for (const all of [[], [{ key: TILE_PROOF_KEY }]]) {
          const box = document.createElement('div');
          let asked = null;
          const c = await mountGapLabPanel(box, { onVerifyProof: (k) => { asked = k; }, getProofMap: () => ({ all }) });
          const b = [...box.querySelectorAll('button')].find((x) => x.textContent === 'CHECK THE TILE PROOF HERE');
          if (!b.hidden) b.click();
          offered.push([b.hidden, asked]);
          c.destroy();
        }
        return { mounted: true, stops, never, wide, offered, key: TILE_PROOF_KEY, errs: window.__errs };
      })()`);
      assert.equal(out.mounted, true, `${width}px: the panel mounts`);
      assert.equal(out.stops, true, `${width}px: the first program stops`);
      assert.equal(out.never, true, `${width}px: a program that never stops says so`);
      assert.ok(out.wide <= 0, `${width}px: no sideways scroll (${out.wide}px)`);
      assert.deepEqual(out.offered, [[true, null], [false, out.key]], `${width}px: the proof button needs a listed proof`);
      assert.deepEqual(out.errs, [], `${width}px: no errors`);
    } finally {
      await cdp.close();
    }
  }
});

test('stats strip in Chrome: every label and number is fully visible at any window size, with mouse, touch or TV', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  // Texts wider than their box, and charts that were squeezed until they show nothing.
  const cutOff = `(() => [...document.querySelectorAll('#hud-cells .hud-cell')].filter((c) => c.offsetWidth).flatMap((c) => {
    const out = [];
    for (const sel of ['.k', '.v']) {
      const box = c.querySelector(sel), range = document.createRange();
      range.selectNodeContents(box);
      const lost = range.getBoundingClientRect().width - box.getBoundingClientRect().width;
      if (!box.textContent.trim() || box.textContent.trim() === '—') out.push(c.id + ' ' + sel + ' is empty');
      if (lost > 0.6) out.push(c.id + ' ' + sel + ' loses ' + Math.round(lost) + 'px of "' + box.textContent.trim() + '"');
    }
    const viz = c.querySelector('.hud-viz');
    if (viz.offsetParent && viz.offsetWidth < 48) out.push(c.id + ' chart is only ' + viz.offsetWidth + 'px wide');
    return out;
  }))()`;
  const modes = [
    ['mouse', [768, 1180, 1439, 1440, 1536, 1680, 1919, 1920, 2160, 2560]],
    ['touch', [320, 360, 767, 1200, 1280, 1440, 1680, 1920]],
    ['tv', [960, 1180, 1280, 1300, 1680, 1920]],
  ];
  for (const [mode, widths] of modes) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    try {
      if (mode === 'touch') await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await cdp.send('Emulation.setDeviceMetricsOverride', { width: widths[0], height: 900, deviceScaleFactor: 1, mobile: false });
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
      for (let i = 0; i < 80 && (await cdp.evalJs(`document.querySelector('#hud-viz-axioms svg') ? 1 : 0`)) !== 1; i++) await sleep(100);
      if (mode === 'tv') await cdp.evalJs(`document.documentElement.classList.add('mode-tv')`);
      for (const width of widths) {
        await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
        await sleep(120);
        await cdp.evalJs(`document.getElementById('hud').classList.contains('is-collapsed') && document.getElementById('hud-expand').click()`);
        await sleep(60);
        assert.deepEqual(await cdp.evalJs(cutOff), [], `${mode}, ${width}px wide`);
      }
    } finally {
      await cdp.close();
    }
  }
});

test('telemetry page in Chrome: every group in the four stacked bars is drawn, however small it is', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  // A stand-in for the telemetry socket. In each bar one group has nearly everything and the others one member each.
  // The page counts only human visitors at first, so they are the large group.
  const fakeSocket = `(() => {
    const n = 300, now = Date.now(), at = (i, small, big) => (i < small.length ? small[i] : big);
    const sessions = Array.from({ length: n }, (_, i) => ({
      sid: 's' + i, first_seen: now - i * 60000, last_seen: now - i * 1000, event_count: 3, colo: 'SEA', country: 'US', detail: {},
      actor_class: at(n - 1 - i, ['bot', 'agent'], 'human'), agent_name: 'Test agent',
      http_proto: at(i, ['HTTP/3', 'HTTP/1.1'], 'HTTP/2'),
      ...at(i, [{ webgpu: true, subgroups: true }, { webgpu: true }, { webgpu: false }], { webgpu: false, detail: { client: { webgl2: true } } }),
    }));
    const events = Array.from({ length: n }, (_, i) => ({
      seq: n - i, ts: now - i * 1000, kind: at(i, ['boot', 'vitals', 'gpu', 'agent_req', 'leave'], 'resize'), sid: 's' + i, colo: 'SEA', summary: '',
    }));
    window.WebSocket = class extends EventTarget {
      static CONNECTING = 0; static OPEN = 1; static CLOSED = 3;
      constructor(url) {
        super();
        this.readyState = 1;
        if (!/telemetry/.test(url)) return;
        setTimeout(() => this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'snapshot', sessions, events, totals: { total_sessions: n, total_events: n } }) })), 0);
      }
      send() {}
      close() {}
    };
  })()`;
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: fakeSocket });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#telemetry` });
  const bars = `(() => Object.fromEntries(['agents', 'events', 'h3', 'webgpu'].map((id) => [id,
    [...document.querySelectorAll('#tel-viz-' + id + ' svg rect')].filter((r) => r.getAttribute('y') === '1' && r.getAttribute('height') === '4')
      .map((r) => [Number(r.getAttribute('x')), Number(r.getAttribute('width'))])])))()`;
  const groups = { agents: 3, events: 6, h3: 3, webgpu: 4 };
  let seen = {};
  for (let i = 0; i < 80; i++) {
    seen = await cdp.evalJs(bars);
    if (Object.keys(groups).every((id) => seen[id].length === groups[id])) break;
    await sleep(100);
  }
  for (const [id, count] of Object.entries(groups)) {
    assert.equal(seen[id].length, count, `${id}: one slice per group, got ${JSON.stringify(seen[id])}`);
    let end = 0;
    for (const [x, w] of seen[id]) {
      assert.ok(w >= 1.9 && Math.abs(x - end) < 0.01, `${id}: slice at ${x} is ${w} wide, the one before ends at ${end}`);
      end = Number((x + w).toFixed(1));
    }
    assert.equal(end, 120, `${id}: the slices fill the bar`);
  }
});

test('certificate panel in Chrome: #verify and #soc show the live certificate, also right after it changed, or say that it could not be read', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const certificate = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'epistemic_manifest.json'), 'utf8'));
  const live = { '/epistemic-manifest.json': certificate };
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());

  const panelIn = async (view) => {
    let panel = null;
    for (let i = 0; i < 100 && !panel; i++) {
      await sleep(100);
      panel = await cdp.evalJs(`(() => {
        const box = document.querySelector('${view === 'verify' ? '.k-coanchor-host' : '.soc-noeth-host'} .noeth-coanchor-box');
        return box && { text: box.textContent, links: [...box.querySelectorAll('a')].map((a) => a.getAttribute('href')) };
      })()`);
    }
    assert.ok(panel, `#${view}: the panel appears`);
    assert.deepEqual(panel.links, ['/epistemic-manifest.json'], `#${view}: the button opens the live certificate`);
    return panel.text;
  };
  const open = async (view) => {
    await cdp.send('Page.navigate', { url: 'about:blank' });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#${view}` });
    return panelIn(view);
  };
  /** Gives each checker another result and returns what the panel has to say then. */
  const setResults = (n) => {
    const results = { nanoda_lib_hardened: [n, n], con_ron_verified: [n - 1, n], con_leche_verified: [n - 3, n - 2] };
    for (const [checker, [pass, total]] of Object.entries(results)) certificate.predicate.epistemic.arena_quorum[checker] = { pass, total };
    return `nanoda_lib 0.4.33 (${n}/${n}) + con-ron (${n - 1}/${n}) + con-leche (${n - 3}/${n - 2})`;
  };

  // #verify also names the results in the title, because its panel is closed at first.
  let results;
  for (const [view, times, proofs] of [['verify', 2, 9980], ['soc', 1, 9990]]) {
    // As after a sync: the live file has new results. The second time, the browser still holds the previous file.
    results = setResults(proofs);
    const parts = (await open(view)).split(results);
    assert.equal(parts.length - 1, times, `#${view}: each checker with its own result from the live certificate`);
    assert.doesNotMatch(parts.join(''), /99\d\d/, `#${view}: no result stands for all three`);
  }

  delete live['/epistemic-manifest.json'];
  for (const [view, times] of [['verify', 2], ['soc', 1]]) {
    const text = await open(view);
    assert.equal(text.match(/certificate could not be read/gi)?.length, times, `#${view}: says that there is no certificate`);
    assert.doesNotMatch(text, /\d+\/\d+/, `#${view}: shows no figures without one`);
  }
  // Once the file is back, the other view gets it without a page reload.
  live['/epistemic-manifest.json'] = certificate;
  await cdp.evalJs(`location.hash = '#verify'`);
  assert.ok((await panelIn('verify')).includes(results), 'a failed load is not kept');
});

test('#engine and #soc in Chrome: every figure comes from the status files, or the view says that they could not be read', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const read = (name) => JSON.parse(fs.readFileSync(path.join(PUB, 'data', name), 'utf8'));
  const released = { metal: read('metal-status.json'), forge: read('forge-status.json'), soc: read('soc.json') };
  // As after a sync: other numbers than the ones that could be written into the code.
  const synced = JSON.parse(JSON.stringify({ ...released, metal: withDatedRecords(released.metal) }), (key, value) => {
    if (typeof value === 'number') return value * 2 + 3;
    if (key === 'metric') return 'measured later';
    if (key === 'commit_sha_short') return 'abc1234';
    if (key === 'date') return value.replace(/^\d+/, '2031');
    return /^\d+\/\d+$/.test(value) ? '31/37' : value;
  });
  const { axiom_audit: audit, theorem_to_silicon_chain: chain } = synced.soc;
  audit.theorems = audit.theorems.filter(({ theorem }) => theorem !== chain[0].theorem);

  /** The figures of the files, written as the views write them. */
  const figures = ({ metal, forge, soc }) => {
    const n = (value) => value.toLocaleString('en-US');
    const m = summarizeMetalStatus(metal);
    const s = summarizeSimMemory(forge);
    const isas = Object.values(m.isas);
    return {
      engineMetal: [
        `${m.crates} ZERO-DEP CRATES`,
        `physproof-system/metal/ (${m.commit})`,
        `${n(m.lratProofs)} LRAT proofs`,
        `/${n(m.walkSteps)} mismatches`,
        m.metric['rv64-stage0'],
        ...isas.map((isa) => `(${isa.pcbmBytes} B .pcbm)`),
      ],
      engineSim: [
        `${s.mutantsKilled}/${s.mutantsTotal} guard mutants killed`,
        `${s.testCases} test cases`,
        `-${s.rule9ReductionPct}% Rule-9 probes`,
        `Blind ${s.heldoutBaseline} -> ${s.heldoutPruned}`,
        `${s.sleanMedianMs} ms slean, ${s.cuConsumed} CU) · recorded ${s.bakeoffDay}`,
        `Rule-9 Prune cut R4 probes ${s.rule9ReductionPct}% · recorded ${s.bakeoffDay}`,
        `${s.wasmDelta} B Wasm delta, recorded ${s.wasmDay}`,
        `Live Stock Lean ${s.canarySolved}, recorded ${s.canaryDay}`,
        `${s.skeletonsToSystem} forge->sys CIC₀ seeds, recorded ${s.bridgeDay}`,
        `${s.fastpathDecls} decls, ${s.fastpathAxioms} axioms), recorded ${s.fastpathDay}`,
        `${s.auditCatches} catches`,
        `Real Frontier ${s.frontierTotal}`,
      ],
      socMetal: [
        `${m.crates} ZERO-DEP CRATES`,
        `physproof-system@${m.commit}`,
        `${n(m.lratProofs)} LRAT`,
        `${n(m.walkSteps)} steps`,
        ...isas.map((isa) => `${isa.rom} · ${isa.pcbmBytes} B .pcbm`),
      ],
      soc: conveyorStages(soc, { wasmBytes: fs.statSync(path.join(PUB, 'soc.wasm')).size })
        .slice(0, 3)
        .map((stage) => stage.metric),
    };
  };
  const old = figures(released);
  const now = figures(synced);

  const live = { '/metal-status.json': null, '/forge-status.json': null, '/soc.json': null, '/data/soc.json': null };
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/#soc`);
  t.after(() => cdp.close());

  /** The text of a view as soon as it holds all of `expected`, and none of the released figures. */
  const check = async (view, when, expected, absent) => {
    let text = '';
    let missing = expected;
    for (let i = 0; i < 100 && missing.length; i++) {
      await sleep(100);
      text = await cdp.evalJs(`document.querySelector('#${view}-view')?.textContent ?? ''`);
      missing = expected.filter((part) => !text.includes(part));
    }
    assert.deepEqual(missing, [], `#${view} ${when}: shows what it has loaded`);
    assert.deepEqual(absent.filter((figure) => text.includes(figure)), [], `#${view} ${when}: shows only what it has loaded`);
  };
  const go = (view) => cdp.evalJs(`location.hash = '#${view}'`);

  const failed = (file) => `${file} could not be read, so none of its figures are shown.`;
  const gates = (...verdicts) =>
    ['01 · BUILD', '02 · VCG / FUZZ', '03 · LRAT GATE', '04 · LEAN / NANODA'].map((gate, i) => gate + (verdicts[i] ?? verdicts[0]));
  const allOld = Object.values(old).flat();
  await check('soc', 'without its files', ['SOC ERR: Failed to fetch /soc.json manifest'], [
    ...allOld, ...now.soc, ...now.socMetal, 'KILLED', 'SHIELDED',
  ]);
  await go('engine');
  await check('engine', 'without its files', [failed('/metal-status.json'), failed('/forge-status.json'), ...gates('NO DATA')], [
    ...allOld, ...now.engineMetal, ...now.engineSim,
  ]);

  // Once a file is back, the views get it without a page reload.
  live['/soc.json'] = synced.soc;
  await go('soc');
  await check('soc', 'with /soc.json only', [failed('The bare-metal status file'), ...now.soc], [...allOld, ...now.socMetal]);
  live['/metal-status.json'] = synced.metal;
  live['/forge-status.json'] = synced.forge;
  await go('engine');
  const { smtDay, walkDay, gateReasons } = summarizeMetalStatus(synced.metal);
  const days = [`recorded ${smtDay}`, `recorded ${walkDay}`];
  const reasons = Object.values(gateReasons).map((reason) => `ci-metal: ${reason}`);
  await check('engine', 'with its files', [
    ...now.engineMetal, ...now.engineSim, ...days, ...reasons, ...gates('PASS', 'FAIL', 'PASS', 'NOT RUN'),
  ], [...allOld, 'none of its figures']);
  await go('soc');
  await check('soc', 'with its files', [...now.socMetal, ...now.soc, ...days], [...allOld, failed('The bare-metal status file')]);

  // A theorem without an entry in the axiom audit says so on its card and in the chain table.
  const text = await cdp.evalJs(`document.querySelector('[data-soc-view="chain"]').click(); document.querySelector('#soc-view').textContent`);
  const unaudited = chain.filter(({ theorem }) => !axiomBadge(synced.soc, theorem).audited);
  assert.equal(text.split('NOT IN AXIOM AUDIT').length - 1, 2 * unaudited.length);
});

test('stats strip in Chrome: the page starts without some figures of meta.json and shows dashes for them', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const meta = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'meta.json'), 'utf8'));
  for (const key of ['project_modules', 'total_decls', 'areas']) delete meta.stats[key];
  for (const key of ['native_decide_hits', 'native_decide_ceiling']) delete meta.trust_surface.physproof[key];
  delete meta.trust_contracts.repos.live.live_actuals.wasm_cores;
  const { srv, port } = await startStaticServer({ '/data/meta.json': meta });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/`);
  t.after(() => cdp.close());

  for (const [id, expected] of [
    ['stat-modules', /^—$/],
    ['stat-decls', /^[\d.]+kt \/ —$/],
    ['stat-pillars-sub', /^\d+ scoped · — areas$/],
    ['st-pp-line', /^0 impl_by .* —\/— pinned !ND/],
    ['hud-viz-decls', /^—% theorems/],
    ['hud-viz-engine', /· — wasm cores$/],
  ]) {
    let text = '';
    for (let i = 0; i < 100 && !expected.test(text); i++) {
      text = await cdp.evalJs(`document.getElementById('${id}')?.textContent ?? ''`);
      await sleep(50);
    }
    assert.match(text, expected, `#${id}`);
  }
  assert.doesNotMatch(await cdp.evalJs(`document.getElementById('hud-cell-engine').title`), /\d/);
});

test('VERIFY KERNEL drawer in Chrome: only a file that proves its theorem gets the check mark', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const cases = {
    good: { file: addGoodTheorem(new NdjsonBuilder()).build(), verdict: /^✓ KERNEL VERIFIED IN BROWSER/ },
    forged: { file: forgedArithmetic(), verdict: /^✗ NOT PROVED: the file redefines Nat\.add/ },
    deep: { file: deepTheorem(8000), verdict: /^Verification error: this browser has too little stack .*, which says nothing about the proof/ },
  };
  const proofs = Object.keys(cases).map((key) => ({ key, decl: key, url: `/proof-${key}.ndjson.gz` }));
  const files = Object.fromEntries(proofs.map(({ key, url }) => [url, zlib.gzipSync(cases[key].file)]));
  const { srv, port } = await startStaticServer({ '/proofs.json': { proofs }, ...files });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  for (const proof of proofs) {
    const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/#verify/${proof.key}`);
    try {
      let banner = null;
      for (let i = 0; i < 100 && !banner; i++) {
        await sleep(100);
        banner = await cdp.evalJs(`document.querySelector('.k-banner')?.textContent ?? null`);
      }
      const shown = await cdp.evalJs(`(() => ({
        green: Boolean(document.querySelector('.k-banner.k-ok')),
        badge: Boolean(document.querySelector('.k-tier0-badge')),
        receipts: document.querySelectorAll('.k-cert button[data-tip-key^="receipt."]').length,
        marked: Boolean(document.querySelector('.k-card.is-verified')),
      }))()`);
      // The control and lab pages ask for the verdict with this function.
      const { ok, error } = await cdp.evalJs(`import('/kernel_ui.js').then((m) => m.verifyProofInSharedWorker(${JSON.stringify(proof)}))`);
      assert.match(banner, cases[proof.key].verdict);
      const proved = proof.key === 'good';
      assert.deepEqual(shown, { green: proved, badge: proved, receipts: proved ? 2 : 0, marked: proved });
      assert.equal(ok, proved);
      if (!proved) assert.ok(banner.includes(error), error);
    } finally {
      await cdp.close();
    }
  }
});
