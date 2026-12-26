import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

import { summarizeSimMemory } from '../public/engine_ui.js';
import { summarizeMetalStatus } from '../public/metal_status.js';
import { PILLAR_CATALOG, STACK_GRADES, summarizePillars } from '../public/pillars_popover.js';
import { axiomBadge, conveyorStages, ctMulBadge } from '../public/soc_ui.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE, SAME_CLOCK } from './helpers/live_messages.mjs';
import { figuresIn, released, textsIn, wholeSweep, withOtherFigures } from './helpers/other_files.mjs';
import { NdjsonBuilder, addGoodTheorem, deepTheorem, forgedArithmetic } from './helpers/proof_files.mjs';
import { withDatedRecords } from './helpers/status_files.mjs';
import { RECORD, numbersOf, readView, textOf, unexplained } from './helpers/view_texts.mjs';
import { serveSite } from './helpers/worker.mjs';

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
 * Serves `public/`. `live` maps the paths of files that change between releases, and requests such as `?log=builds`, to
 * their content (bytes or JSON), cached as on the site, or to null if they fail to load. `requests` lists what was asked
 * for, and by which file.
 */
function startStaticServer(live = {}) {
  let pending = 0;
  const requests = [];
  const srv = http.createServer((req, res) => {
    pending++;
    res.on('close', () => pending--);
    const u = new URL(req.url, 'http://127.0.0.1');
    requests.push({ pathname: u.pathname, search: u.search, by: req.headers.referer });
    const [request] = u.search.match(/^\?(log|message)=[\w-]+/) ?? [];
    let p = [u.search, request].find((name) => live[name] !== undefined) ?? u.pathname;
    if (request && p === u.pathname) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        u.searchParams.get('log') === 'status'
          ? JSON.stringify({ rooms: {} })
          : JSON.stringify({ events: [], sessions: [], human_totals: {}, agent_totals: {}, totals: {} })
      );
      return;
    }
    if (p === '/' || p === '') p = '/index.html';
    if (live[p] === null) {
      res.writeHead(503);
      res.end();
      return;
    }
    if (live[p]) {
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(p)] ?? MIME['.json'],
        'Cache-Control': request ? 'no-store' : 'public, max-age=120, stale-while-revalidate=86400',
      });
      res.end(Buffer.isBuffer(live[p]) ? live[p] : JSON.stringify(live[p]));
      return;
    }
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
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port, requests, pending: () => pending }));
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
  /** Gives each checker another result and returns what the panel has to say then: one has not checked 7 files yet, one refused 9. */
  const setResults = (n) => {
    const results = { nanoda_lib_hardened: [n, n, 0], con_ron_verified: [n - 7, n, 7], con_leche_verified: [n - 11, n - 2, 0] };
    for (const [checker, [pass, total, not_checked]] of Object.entries(results)) certificate.predicate.epistemic.arena_quorum[checker] = { pass, total, not_checked };
    return `nanoda_lib 0.4.33 (${n}/${n}) + con-ron (${n - 7}/${n}, 7 not checked yet) + con-leche (${n - 11}/${n - 2})`;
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
  const timingMutants = ctMulBadge(synced.soc).text.split('NOT IN AXIOM AUDIT').length - 1;
  assert.equal(text.split('NOT IN AXIOM AUDIT').length - 1, 2 * unaudited.length + timingMutants);
});

/** For evalJs: where the parts of #soc are, how much of each one is in sight, and the smallest height the cockpit has had. */
const SOC_LAYOUT = `(() => {
  const view = document.getElementById('soc-view');
  const box = view.getBoundingClientRect();
  const part = (sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    let top = Math.max(r.top, box.top), bottom = Math.min(r.bottom, box.bottom);
    for (let up = document.querySelector(sel).parentElement; up !== view.parentElement; up = up.parentElement) {
      if (getComputedStyle(up).overflowY === 'visible') continue;
      const clip = up.getBoundingClientRect();
      top = Math.max(top, clip.top); bottom = Math.min(bottom, clip.bottom);
    }
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height), seen: Math.max(0, Math.round(bottom - top)) };
  };
  const canvas = document.getElementById('soc-canvas');
  return {
    grid: part('.soc-grid'), stage: part('#soc-stage'), canvas: part('#soc-canvas'), workbench: part('#soc-metal-workbench'), view: part('#soc-view'),
    // How far the drawing surface is from one pixel for each pixel of the screen. A stretched canvas is far off.
    blur: Math.max(...['width', 'height'].map((side) => Math.abs(canvas[side] / devicePixelRatio - canvas.getBoundingClientRect()[side]))), scrolled: Math.round(view.scrollTop), lowest: window.__lowestGrid,
  };
})()`;
/** Keeps the smallest height of the cockpit in any frame in which it was in sight. */
const WATCH_GRID = `(() => {
  const look = () => {
    const grid = document.querySelector('#soc-view:not([hidden]) .soc-grid');
    if (grid && !document.documentElement.dataset.preHydrating) window.__lowestGrid = Math.min(window.__lowestGrid ?? Infinity, Math.round(grid.getBoundingClientRect().height));
    requestAnimationFrame(look);
  };
  look();
})()`;

test('#soc in Chrome: the cockpit is in sight first, the bare-metal workbench is under it, and wheel, finger, frames and view buttons work', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const live = {};
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  /** Opens #soc, directly or from the index, and waits for the workbench (or, with `workbench` false, for the cockpit). */
  const open = async (width, height, { from = '#soc', workbench = true } = {}) => {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    const phone = width < 768;
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: phone ? 2 : 1, mobile: phone });
    if (phone) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH_GRID });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${from}` });
    if (from !== '#soc') {
      await until(cdp, `Boolean(document.querySelector('.soc-view')) && Boolean(window.__pplWasm)`);
      await cdp.evalJs(`location.hash = '#soc'`);
    }
    await until(cdp, `Boolean(document.querySelector('#soc-view .f-max-btn')) && document.querySelectorAll('#soc-rtl-proofs .rv-thm-row').length > 0`);
    if (workbench) await until(cdp, `document.querySelectorAll('#soc-metal-workbench .soc-metal-lab').length >= 3`);
    await sleep(300);
    return cdp;
  };
  const until = async (cdp, condition) => {
    for (let i = 0; i < 150; i++) {
      if (await cdp.evalJs(condition)) return;
      await sleep(100);
    }
    assert.fail(`never true: ${condition}`);
  };
  /** Scrolls with a real wheel or finger over `sel` until the workbench fills the lower part of the view, or gives up. */
  const scrollDown = async (cdp, sel, touch, times = 60) => {
    let at = await cdp.evalJs(SOC_LAYOUT);
    for (let i = 0; i < times && at.workbench.seen <= at.view.height / 2; i++) {
      const [x, y] = await cdp.evalJs(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(), v = document.getElementById('soc-view').getBoundingClientRect(); return [r.left + r.width / 2, Math.min(Math.max(r.top + 60, v.top + v.height / 2), v.bottom - 20)]; })()`);
      if (touch) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let up = 30; up <= 300; up += 30) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - up }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else await cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 600 });
      await sleep(150);
      at = await cdp.evalJs(SOC_LAYOUT);
    }
    return at;
  };

  for (const [width, height, stageSeen] of [[1440, 900, 360], [1920, 1080, 360], [390, 844, 300]]) {
    const cdp = await open(width, height);
    const at = await cdp.evalJs(SOC_LAYOUT);
    const where = `${width}x${height}: ${JSON.stringify(at)}`;
    assert.ok(at.grid.height >= 400 && at.lowest >= 400, `the cockpit is tall enough, in every frame since it came in sight, ${where}`);
    assert.ok(at.stage.seen >= stageSeen, `the canvas is in sight without scrolling, ${where}`);
    assert.ok(at.workbench.height > 500 && at.workbench.top >= at.grid.bottom, `the workbench is under the cockpit, ${where}`);
    assert.ok(at.blur < 1, `the canvas has as many pixels as its box, ${where}`);
    if (width > 1060) assert.ok(at.workbench.seen >= 20, `the top of the workbench shows that there is more, ${where}`);

    // CHAIN hides the canvas and shows the list; BLOCK brings the canvas back at its size.
    const views = await cdp.evalJs(`(async () => {
      const out = {};
      for (const view of ['chain', 'die', 'block']) {
        document.querySelector('[data-soc-view="' + view + '"]').click();
        await new Promise((r) => setTimeout(r, 150));
        const box = (sel) => Math.round(document.querySelector(sel).getBoundingClientRect().height);
        out[view] = [box('#soc-canvas'), box('#soc-chain-dom'), document.querySelector('#soc-view-group .active').dataset.socView];
      }
      return out;
    })()`);
    const stage = at.canvas.height;
    assert.deepEqual(views, { chain: [0, stage, 'chain'], die: [stage, 0, 'die'], block: [stage, 0, 'block'] }, where);

    // A maximized frame fills the view under the bar, and closing it gives the old layout back.
    const max = `document.querySelector('[data-frame="soc-viz"] .f-max-btn').click()`;
    await cdp.evalJs(max);
    await sleep(300);
    const big = await cdp.evalJs(SOC_LAYOUT);
    assert.ok(big.stage.height > at.view.height * 0.6 && big.stage.height > at.stage.height && big.workbench.seen === 0, `maximized, ${width}: ${JSON.stringify(big)}`);
    assert.ok(big.blur < 1, `the canvas grows with the frame, ${width}: ${JSON.stringify(big)}`);
    await cdp.evalJs(max);
    await sleep(300);
    const again = await cdp.evalJs(SOC_LAYOUT);
    assert.deepEqual({ ...again, lowest: 0 }, { ...at, lowest: 0 }, `after closing the frame, ${width}`);

    // Folding a frame keeps the cockpit where it is.
    const fold = `document.querySelector('[data-frame="soc-viz"] > .tel-sec-hdr > span').click()`;
    await cdp.evalJs(fold);
    assert.equal((await cdp.evalJs(SOC_LAYOUT)).stage.height, 0, `a folded frame, ${width}`);
    await cdp.evalJs(fold);
    await sleep(200);
    assert.deepEqual((await cdp.evalJs(SOC_LAYOUT)).stage, at.stage, `and open again, ${width}`);

    if (width < 768) {
      // One swipe that starts on the canvas, which takes most of a phone's screen, moves the page.
      const swiped = await scrollDown(cdp, '#soc-canvas', true, 1);
      assert.ok(swiped.scrolled > 100, `a swipe on the canvas, ${width}: ${JSON.stringify(swiped)}`);
    }
    const down = await scrollDown(cdp, width < 768 ? '#soc-view' : '.soc-left', width < 768);
    assert.ok(down.workbench.seen > down.view.height / 2, `the workbench can be reached from the cockpit, ${width}: ${JSON.stringify(down)}`);
    await cdp.close();
  }

  // Someone who comes from the index has none of the styles of #soc yet. If they do not load, the workbench stays away
  // instead of taking the room of the cockpit.
  for (const css of [undefined, null]) {
    live['/metal_soc.css'] = css;
    const cdp = await open(1440, 900, { from: '', workbench: css !== null });
    if (css === null) await sleep(1500);
    const at = await cdp.evalJs(SOC_LAYOUT);
    assert.ok(at.lowest >= 400 && at.stage.seen >= 360, `from the index, ${css === null ? 'without' : 'with'} the stylesheet: ${JSON.stringify(at)}`);
    assert.ok((await cdp.evalJs(`getComputedStyle(document.querySelector('#soc-rtl-proofs .rv-thm-row')).borderTopWidth`)) === '1px', 'the proof cards have their styles');
    await cdp.close();
  }
});

test('#lab/crypto in Chrome: an empty field gives a dash, not the result for some other value', async (t) => {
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
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab` });
  const { first, cleared, small } = await cdp.evalJs(`(async () => {
    for (let i = 0; i < 100 && !document.getElementById('lab-crypto-arena2'); i++) await new Promise((r) => setTimeout(r, 50));
    const cards = [...document.getElementById('lab-crypto-arena2').parentElement.children].slice(0, 2);
    const inputs = cards.flatMap((card) => [...card.querySelectorAll('input')]);
    const results = () => cards.flatMap((card, i) => [...card.querySelector('.lab-kv-grid').querySelectorAll('.lab-kv-v')].slice(0, i ? 3 : 1).map((el) => el.textContent));
    const enter = (input, value) => { input.value = value; input.dispatchEvent(new Event('input')); };
    const first = results();
    const cleared = inputs.map((input) => { const { value } = input; enter(input, ' '); const now = results(); enter(input, value); return now.map((text, i) => (text === first[i] ? 'same' : text)).join(' | '); });
    enter(inputs[3], '1000000');
    return { first, cleared, small: results()[2] };
  })()`);
  assert.deepEqual(first, [
    '307 (0x133)',
    '1.5556 (1 < α ≤ 2 VALID)',
    '≤ 2^(-27.44) ≈ 5.48e-9',
    '−0.207 bits (exact substate chain rule)',
  ]);
  const [mac, bound, all, penalty] = ['— | same | same | same', 'same | same | — | same', 'same | — | — | —', 'same | same | same | —'];
  assert.deepEqual(cleared, [mac, mac, mac, bound, all, all, all, penalty]);
  assert.equal(small, '≤ 2^(-55554.56) ≈ 10^(-16723.6)', 'and not 2^-1000 for every smaller bound');
});

test('#lab/quest and #lab/silicon in Chrome: the size of a proof file comes from the list of proofs, never from a copy in the file of the view', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  // Every proof in this list has a size that no other file has, and three proofs that the views show are not in it.
  const list = released('proofs.json');
  list.proofs = list.proofs
    .filter(({ key }) => !['symplectic_verlet_shadow', 'cmos0_vault_gate', 'c2_lvk_kerr_area_e35'].includes(key))
    .map((proof, i) => ({ ...proof, gz_bytes: 1024 * (1000.5 + i) }));
  const sizeOf = (key) => list.proofs.find((proof) => proof.key === key)?.gz_bytes / 1024 || '—';

  /** Opens a view with this file and this list of proofs, or null if the list cannot be loaded. */
  const open = async (name, doc, proofs) => {
    const live = { [`/lab-${name}.json`]: doc, '/proofs.json': proofs, '/data/proofs.json': proofs };
    const { srv, port } = await startStaticServer(live);
    t.after(() => closeServer(srv));
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/${name}` });
    /** The list that this expression gives, as soon as there is something in it. */
    const read = async (expression) => {
      for (const end = Date.now() + 20_000; Date.now() < end; await sleep(50)) {
        const found = await cdp.evalJs(expression);
        if (found?.length) return found;
      }
      assert.fail(`#lab/${name}: nothing for ${expression}`);
    };
    return { live, read };
  };

  await t.test('#lab/quest', async () => {
    const quest = released('lab-quest.json');
    const [{ module, decl, commit_sha, proof_url }] = quest.solved;
    const old = { timestamp_utc: '2026-12-08T18:00:00Z', gz_bytes: 7777.7 * 1024 };
    // The cards of the file online: old sizes, and some name only their proof or their theorem.
    quest.solved = [
      { ...old, module, decl, commit_sha, proof_url, proof_key: 'hensen2015_e4', axioms: ['propext'], verify_ms: 132.6 },
      { ...old, module, decl, proof_url, proof_key: 'symplectic_verlet_shadow', axioms: [] },
      { ...old, proof_key: 'soc_vault_gate', axioms: [] },
      { ...old, proof_key: 'c2_lvk_kerr_area_e35' },
      { ...old, module, decl, axioms: [] },
      { ...old, module, decl: 'a_theorem_without_a_file', axioms: [] },
    ];
    // The date, the axioms, the theorem and the size on each card, and whether it has a button to check the proof.
    const cards = `[...document.querySelectorAll('.lq-sol-card')].map((card) => [
      ...Array.from(card.querySelectorAll('.lq-code-chip'), (chip) => chip.textContent),
      Boolean(card.querySelector('.btn-verify')),
    ])`;
    const [day, noAxioms] = ['2026-12-08 18:00:00Z', '#print axioms: [0 axioms (pure kernel)]'];

    const { read } = await open('quest', quest, list);
    const silicon = list.proofs.find(({ key }) => key === 'soc_vault_gate');
    assert.ok(!silicon.zero_axioms, 'the list has a proof with axioms');
    assert.deepEqual(await read(cards), [
      [
        `SHA f201518322ee · ${day}`,
        `${noAxioms} · [propext], recorded 2026-12-08`,
        `decl: ${decl}`,
        `${sizeOf('hensen2015_e4')} KB gz · ~132.6 ms, recorded 2026-12-08`,
        true,
      ],
      [day, noAxioms, `decl: ${decl}`, '— KB gz', true],
      [day, 'axioms: verified on browser click', `decl: ${silicon.decl}`, `${sizeOf('soc_vault_gate')} KB gz`, true],
      [day, 'axioms: see Lean cert', 'decl: —', '— KB gz', true],
      [day, noAxioms, `decl: ${decl}`, `${sizeOf('hensen2015_e4')} KB gz`, true],
      [day, noAxioms, 'decl: a_theorem_without_a_file', 'closure pending', false],
    ]);
    const failed = await open('quest', quest, null);
    assert.deepEqual(await failed.read(cards), [
      [`SHA f201518322ee · ${day}`, '#print axioms: [propext]', `decl: ${decl}`, '— KB gz · ~132.6 ms, recorded 2026-12-08', true],
      [day, noAxioms, `decl: ${decl}`, '— KB gz', true],
      [day, noAxioms, 'decl: —', '— KB gz', true],
      [day, 'axioms: see Lean cert', 'decl: —', '— KB gz', true],
      [day, noAxioms, `decl: ${decl}`, '— KB gz', false],
      [day, noAxioms, 'decl: a_theorem_without_a_file', '— KB gz', false],
    ]);
  });

  await t.test('#lab/silicon', async () => {
    // The file online has old sizes under these three names, so every entry that names a proof gets all of them here.
    const silicon = JSON.parse(JSON.stringify(released('lab-silicon.json')), (_, value) =>
      value?.key || value?.proof_key ? { ...value, gz_bytes: 7777.7 * 1024, gz_kb: 7777.7, after_gz_kb: 7777.7 } : value
    );
    const { cmos0_verified_closures, existing_cic0_closures, compression_targets } = silicon.archaeology;
    const keys = [...cmos0_verified_closures, ...existing_cic0_closures, ...compression_targets].map((entry) => entry.key ?? entry.proof_key);
    // Every size in the texts and tooltips of an entry, except an old one that says so.
    const sizes = `[...document.querySelectorAll('.si-cic0-btn, .si-comp-row')]
      .map((entry) => [...new Set(entry.outerHTML.match(/(?<!before: [\\d.]*)([\\d.]+|—)(?= Ki?B)/g))].join())`;
    const byKey = (shown) => shown.map((found, i) => `${keys[i]}: ${found}`);
    const expected = keys.map((key) => `${key}: ${sizeOf(key)}`);

    const { live, read } = await open('silicon', silicon, null);
    assert.deepEqual(byKey(await read(sizes)), keys.map((key) => `${key}: —`), 'without the list');
    live['/proofs.json'] = list;
    await read(`[...document.querySelectorAll('.si-feed-bar button')].filter((b) => b.textContent === 'REFRESH NOW').map((b) => String(b.click()))`);
    await read(`document.querySelector('.si-arch-grid').outerHTML.match(/1\\d\\d\\d\\.5 KiB/g)`);
    assert.deepEqual(byKey(await read(sizes)), expected, 'after the list could be loaded');
    const complete = await open('silicon', silicon, list);
    assert.deepEqual(byKey(await complete.read(sizes)), expected, 'with the list from the start');
  });
});

test('#lab/magic in Chrome: a certificate passes only with both verdicts, and the rest comes from the manifest', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  /** What the page says about the first certificate while the second checker is missing, with it, and about a damaged certificate. */
  const verify = async (manifest, checker) => {
    const live = { '/lab-magic.json': manifest, '/noetheron.wasm': null };
    const { srv, port } = await startStaticServer(live);
    t.after(() => closeServer(srv));
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/magic` });
    const check = () => cdp.evalJs(`(async () => {
      const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 50)); };
      const button = () => document.getElementById('lab-magic-verify-btn');
      await until(() => document.querySelector('.mg-cert-card'));
      button().click();
      await until(() => !button().disabled);
      return button().closest('section').innerText;
    })()`);
    const alone = await check();
    live['/noetheron.wasm'] = checker;
    const both = await check();
    await cdp.evalJs(`document.getElementById('lab-magic-tamper-btn').click()`);
    return [alone, both, await check()];
  };
  const shows = (text, ...parts) => assert.deepEqual(parts.filter((part) => !(part.test?.(text) ?? text.includes(part))), [], text);

  const manifest = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'lab-magic.json'), 'utf8'));
  const [stabilizer] = manifest.tamper_mutants;
  const checker = fs.readFileSync(path.join(PUB, 'noetheron.wasm'));
  const [alone, both, damaged] = await verify({ ...manifest, tamper_mutants: [{ ...stabilizer, description: 'The words of the manifest' }, { rejected: false }] }, checker);
  shows(alone, /^ERROR$/m, 'fetching /noetheron.wasm');
  shows(
    both,
    'AXIOMS = EMPTY · KERNEL AUTHORITY = 0 OFF-KERNEL',
    ' decls · 0 axioms',
    /DUAL-WASM PASS \([\d.]+ ms \+ [\d.]+ ms\)/,
    /PROVES TARGET · [\d.]+ ms · \d+ decls · axioms = empty \(pure CIC_0\) · changed_builtins = \[\]/,
    'ACCEPT (rc=0, flags=0)',
    /MUTANT GATE +: 1\/2 tamper mutants/
  );
  shows(damaged, /MUTANT REJECTED \(rc=[1-9]\d*\)/, 'The words of the manifest');

  // This manifest has only what the check needs, and this checker does not tell its flags.
  const program = checker.toString('latin1');
  assert.ok(program.includes('noetheron_last_flags'));
  const { id, decl, ndjson_gz_filename, bdag_filename } = manifest.certificates[0];
  const { schema, tamper_bdag_filename } = manifest;
  const [, unclear, unnamed] = await verify(
    { schema, tamper_bdag_filename, certificates: [{ id, decl, ndjson_gz_filename, bdag_filename }] },
    Buffer.from(program.replace('noetheron_last_flags', 'noetheron_lost_flags'), 'latin1')
  );
  shows(
    unclear,
    'AXIOMS = — · KERNEL AUTHORITY = — OFF-KERNEL',
    '— · —q (— verts)',
    'RoM = — (—)',
    'CIC_0 proj: — verts · — decls · — axioms',
    'VERIFICATION FAILED',
    '—-qubit stabilizer hull (— exact vertices -> — support-projected vertices)',
    /EXACT RoM +: — \(—\)/,
    'REJECT (rc=0, flags=—)',
    /MUTANT GATE +: — tamper mutants/
  );
  shows(unnamed, 'stabilizer |0> : not in the manifest');
});

test('#lab/ym in Chrome: 2x2 dual-kernel tamper arena, mutant switches, and manifest-only figures', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const manifest = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'lab-ym.json'), 'utf8'));
  const live = { '/lab-ym.json': manifest };
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());

  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/ym` });

  const runVerify = (closureKey, toggleTamper) =>
    cdp.evalJs(`(async () => {
      const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 50)); };
      await until(() => document.querySelectorAll('.ym-cert-card').length >= 2);
      const card = document.querySelector('.ym-cert-card[data-closure-key="${closureKey}"]');
      if (card) card.click();
      const tBtn = document.getElementById('lab-ym-tamper-btn');
      const isOn = tBtn.classList.contains('active');
      if (${Boolean(toggleTamper)} !== isOn) tBtn.click();
      const vBtn = document.getElementById('lab-ym-verify-btn');
      vBtn.click();
      await until(() => !vBtn.disabled);
      return vBtn.closest('section').innerText;
    })()`);

  const areaPass = await runVerify('ym_area_law_cic0', false);
  assert.match(areaPass, /DUAL-WASM PASS \(\d+ ms \+ [\d.]+ ms\)/, areaPass);
  assert.match(areaPass, /PROVES TARGET · [\d.]+ ms · 197 decls · axioms = empty \(pure CIC_0\) · changed_builtins = \[\]/, areaPass);
  assert.ok(areaPass.includes('ACCEPT (rc=0, flags=0)'), areaPass);

  const areaTamper = await runVerify('ym_area_law_cic0', true);
  assert.match(areaTamper, /2x2 MUTANT REJECTED \(kernel \+ rc=[1-9]\d*\)/, areaTamper);
  assert.ok(areaTamper.includes('REJECTED FAIL-CLOSED (proves_target=false'), areaTamper);
  assert.match(areaTamper, /noetheron-core-bdag \(wasm32\)\s*: REJECTED FAIL-CLOSED \(rc=[1-9]\d*/, areaTamper);

  const gribovTamper = await runVerify('ym_gribov_copy_cic0', true);
  assert.match(gribovTamper, /2x2 MUTANT REJECTED \(kernel \+ rc=[1-9]\d*\)/, gribovTamper);
  assert.ok(gribovTamper.includes('ym_gribov_copy_cic0'), gribovTamper);
  assert.ok(gribovTamper.includes('REJECTED FAIL-CLOSED (proves_target=false'), gribovTamper);
  assert.match(gribovTamper, /noetheron-core-bdag \(wasm32\)\s*: REJECTED FAIL-CLOSED \(rc=[1-9]\d*/, gribovTamper);

  // Toggle physics mutants one by one and confirm UI responds without horizontal overflow
  const mutOut = await cdp.evalJs(`(() => {
    const btns = Array.from(document.querySelectorAll('.lab-ym-panel button.ym-chip.is-tamper'));
    const gi = btns.find((b) => b.textContent.includes('BREAK GAUGE'));
    const rp = btns.find((b) => b.textContent.includes('BREAK REFLECTION'));
    gi?.click();
    const giActive = Boolean(gi?.classList.contains('active'));
    rp?.click();
    const rpActive = Boolean(rp?.classList.contains('active'));
    return {
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      giActive,
      rpActive,
    };
  })()`);
  assert.equal(mutOut.overflow, false, '#lab/ym must not cause horizontal overflow');
  assert.equal(mutOut.giActive, true, 'BREAK GAUGE INVARIANCE mutant must toggle active');
  assert.equal(mutOut.rpActive, true, 'BREAK REFLECTION POSITIVITY mutant must toggle active');
});

test('DISPATCH filter in Chrome: a list that could not be loaded is not an empty one, and a first page is not the whole list', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const FIRST = '?log=live&room=main&kind=dispatch&limit=200';
  const SECOND = `${FIRST}&before_seq=3000`;
  const page = (seqs, has_more_before) => ({
    total_events: 3307,
    has_more_before,
    next_before_seq: Math.min(...seqs, 3307),
    events: seqs.map((seq) => ({ seq, ts: LIVE['?message=main'].session.started_at, kind: 'status', module: 'PhysProof.All', text: `[DISPATCH|milestone] title=Number ${seq}` })),
  });

  /** Opens the feed, does one thing after the other, and returns what the filter says each time. */
  const says = async (answers, ...steps) => {
    const live = { ...LIVE, ...answers };
    const { srv, port } = await startStaticServer(live);
    t.after(() => closeServer(srv));
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_SOCKETS });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#live` });
    const texts = [];
    for (const { serve = {}, act, until } of steps) {
      Object.assign(live, serve);
      texts.push(
        await cdp.evalJs(`(async () => {
          const until = async (ready) => { for (let i = 0; i < 300 && !ready(); i++) await new Promise((r) => setTimeout(r, 50)); };
          const chip = () => document.querySelector('[data-lf-cat="dispatch"]');
          const feed = () => document.getElementById('live-feed');
          const read = () => {
            const [message, bar] = [feed().querySelector('.live-empty-msg'), feed().parentElement.querySelector('.live-ekg-bar:not([hidden]) .live-ekg-stat')];
            return [document.getElementById('live-history-main').textContent, message?.textContent, bar?.textContent, bar?.dataset.tipLive].filter(Boolean);
          };
          await until(() => feed()?.textContent);
          (${act})(chip(), feed());
          await until(() => read()[0].includes(${JSON.stringify(until)}));
          return read();
        })()`)
      );
    }
    return texts;
  };

  const choose = '(chip) => chip.click()';
  const chooseAgain = '(chip) => { chip.click(); chip.click(); }';
  const [failed, some, all] = await says(
    { [FIRST]: null },
    { act: choose, until: 'NOT LOADED' },
    { serve: { [FIRST]: page([3000, 3100], true), [SECOND]: null }, act: chooseAgain, until: 'so far · DISPATCH' },
    { serve: { [SECOND]: page([2000], false) }, act: "(chip, feed) => feed.dispatchEvent(new Event('scroll'))", until: '3 dispatches · DISPATCH' }
  );
  assert.deepEqual(failed, ['DISPATCHES NOT LOADED', 'Could not load the dispatches of this room. Choose the filter again to retry.']);
  assert.deepEqual(some, ['2 dispatches so far · DISPATCH', '◆ 2 dispatches so far', '2 major dispatches & milestones so far']);
  assert.deepEqual(all, ['3 dispatches · DISPATCH', '◆ 3 dispatches', '3 major dispatches & milestones across forever log']);

  const [noScript, none] = await says(
    { '/live_search.js': null, [FIRST]: page([], false) },
    { act: choose, until: 'NOT LOADED' },
    { serve: { '/live_search.js': undefined }, act: chooseAgain, until: '· DISPATCH' }
  );
  assert.deepEqual(noScript, failed, 'the same without the script that loads them');
  assert.deepEqual(none, ['0 dispatches · DISPATCH', 'No [DISPATCH] milestones recorded in this room yet.'], 'a real 0 stays 0');
});

/**
 * Opens a module's dossier as a visitor does: searches for the module, then presses the space bar. This waits for the last
 * build, because a dossier shows it only if it is there first.
 */
const openDossier = (module) => `(() => {
  const search = document.getElementById('q');
  if (!search || !window.__received?.has('main')) return;
  search.value = '${module}';
  search.dispatchEvent(new Event('input', { bubbles: true }));
  search.blur();
  setTimeout(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true })), 400);
})()`;

// Each view with its element, its own data files or live messages, and something that it builds from them. `on` are switches
// to turn on, `tabs` are buttons to press one after the other. `own` are the parts of its texts that no file can explain, because the page itself measures, counts or
// computes these figures. They are cut out, and the rest of the text is still checked.
const BUILDS = Object.keys(LIVE).filter((name) => name.startsWith('?log=builds'));
const VIEWS = [
  {
    hash: 'os',
    root: '#riscv-view',
    files: ['lean-os.json'],
    built: '.rv-word',
    own: /(?<=^#rv-status .*)(PC 0x\w+…|[\d,]+ cyc)|(?<=^(#rv-reg-delta|\.insp-v) \| ).*/g,
  },
  {
    hash: 'journal',
    root: '#journal-view',
    files: ['chronicle.json', 'history.json'],
    built: '.j-thread-card',
    own: /\d+ lab · \d+ chip|\d+ B3 chip · \d+ E3 lab|\d+ Dual B3\+E3|[\d,]+ Lean modules · [\d,]+ theorems · [\d.]+%⊤|(?<=^\.vk-(goal-val|bar-svg) .*)\/ [\d,]+$|(?<=^(#j-frontier-mod-cnt|#journal-areas-pill|\.j-eb-tot-lbl|\.eb-cell-\w+( aria-label)?|\.v) \| ).*/g,
  },
  {
    hash: 'graph',
    root: '#graph-view',
    files: ['meta.json', 'tags.json', 'soc.json', 'proofs.json', '?message=main'], // the sizes of the groups are in meta.json
    built: '.glbl-sector',
    // It counts its modules and links itself, in physproof.bin and graph.bin.
    own: /6h session|[\d,]+\/[\d,]+(?= pure)|(?<=^#ghud-pure \| ).*|[\d,]+n · [\d,]+e/g,
  },
  { hash: 'control', root: '#control-view', files: ['control-cert.json', 'phase2-controllers.json', 'proofs.json'], built: '.ctrl-proof-title' },
  { hash: 'lab', root: '#lab-view', files: ['lab.json'], built: '.lab-svg-val' },
  { hash: 'lab/pi', root: '.lab-pi-panel', files: ['lab-pi.json'], built: '.pi-rung-num', own: /(?<=^\.lab-kv-v .*)[\d.]+ ms\b|(?<=^\.fbtn \| )PROVED/g },
  { hash: 'lab/quest', root: '.lab-quest-panel', files: ['lab-quest.json', 'proofs.json'], built: '.lq-kpi-v' },
  { hash: 'lab/zeta', root: '.lab-zeta-panel', files: ['lab-zeta.json'], built: '.zt-stage-num', own: /(?<=^\.(lab-kv-v|c-live) \| )[\d.]+ ms\b/g },
  {
    hash: 'lab/silicon',
    root: '.lab-silicon-panel',
    files: ['lab-silicon.json', 'proofs.json'],
    built: '.si-kpi-v',
    own: /[\d,]+(?=( ×|x) (kT ln 2|Landauer))|(?<=SOC-001 ≈ |ui\.wasm )[\d.]+/g,
  },
  { hash: 'lab/magic', root: '.lab-magic-panel', files: ['lab-magic.json'], built: '.mg-cert-card' },
  {
    hash: 'lab/ym',
    root: '.lab-ym-panel',
    files: ['lab-ym.json'],
    built: '.ym-cert-card',
    own: /(?<=^\.ym-claim-code \| ).*|(?<=^\.ym-note \| ).*|(?<=^\.ym-list \| ).*|(?<=^\.ym-sub \| ).*|(?<=^\.ym-title \| ).*|(?<=^\.ym-badge \| ).*/g,
  },
  { hash: 'lab/sweep', root: '.lab-sweep-panel', files: ['lab-sweep.json'], built: '.lsw-canary-row', tabs: '.lsw-btp-btn' },
  {
    hash: 'lab/v2',
    root: '.lab-v2-panel',
    files: ['lab-v2.json', 'lab-campaigns.json', 'lab-omnibus.json'],
    built: '.lv2-kpi-v',
    tabs: '.lv2-lens-btn',
    own: /(?<=OMNIBUS LEDGER )\(.*|\d+(?= PREDICTIONS$)|(?<=^\.(lv2-exp-name|vk-leg-val|lv2-chip-btn) \| ).*|(?<=^\.lv2-svg-lbl \| )\d+$/g,
  },
  { hash: 'verify', root: '#kernel-drawer', files: ['proofs.json'], built: '.vk-hdr-sub', own: /\d+ with a size/g },
  { hash: 'exhibits', root: '#lab-exhibits-panel', files: ['exhibits.json'], built: '.exh-idx' },
  { hash: 'lab/exhibits', root: '#lab-exhibits-panel', files: ['exhibits.json'], built: '.exh-idx' },
  ...['almost-discovery', 'dark-energy', 'eleven-broken-chips', 'signed-byte-fix', 'price-of-forgetting', 'three-ym-traps'].map((slug) => ({
    hash: `exhibits/${slug}`,
    root: '#lab-exhibits-panel',
    files: ['exhibits.json'],
    built: '.exh-detail',
  })),
  {
    hash: 'glossary',
    root: '#lean-viewer-drawer',
    files: ['meta.json'],
    built: '.lv-gloss-tech',
    own: /[\d,]+ exported closures|(?<=^\.lv-md-code-inline \| )PROVED$/g,
  },
  {
    hash: '',
    open: openDossier('PhysProof.Targets.YangMillsMassGap'),
    root: '#mod-dossier',
    files: ['dossier-targets.json'],
    built: '.md-v3-dot-p',
    own: /\d+ custom axioms? · tainted.*|(?<=Compiled Lean 4 theorem module · ).*/g,
  },
  {
    hash: 'telemetry',
    root: '#telemetry-view',
    files: ['?message=telemetry', '?message=main', ...BUILDS, '?log=archive'],
    built: '.insp-agg-pill',
    on: '#tel-charts-toggle, #build-compare-toggle',
    tabs: '#tel-cohort-group .fbtn',
    own: /(?<=^#stat-perf( title)? \| ).*|boot \d+ms|[\d.]+ ms(?= \()|\d+µs|(?<=compute: )[\d.]+ms$|\bn=\d+|~[\d.]+s|500ms|(?<=^\.btr-ts \| ).*/g,
  },
  {
    hash: 'live',
    root: '#live-pane',
    files: ['?message=main', '?message=lean-os', '?message=soc', '?message=lab', '?message=telemetry', ...BUILDS],
    built: '.ev-ts',
    on: '.live-pane-toggle',
    own: /(?<=^\.ev-ts( aria-label)? \| ).*|(?<=^#live-history-\S+( data-tip-live)? \| (\S+ · )?)\d+(?=\/)|(?<=^#live-rate.* )#[\d\/]+|(?<=^\.fbtn \| )CLEAN/g,
  },
  { hash: '', open: `document.getElementById('agents-toggle')?.click()`, root: '#agents-pop', files: ['?log=telemetry-summary'], built: '.radar-chip' },
];
// The same for every view: axis labels, the frame rate, the test server's address and answers, and the labels of the
// fullscreen buttons, which copy a heading before its figures are there.
const OWN = /(?<=^\.(vk-y-tick|f-max-btn)( \S+)? \| ).*|\d+ FPS|https?:\/\/\S+|HTTP \d+|(?<=SYNCED )[\d:]+/g;
const VERDICT = /✓| \| (KERNEL )?(PASS|VERIFIED|PROVED|KILLED|SHIELDED|CERTIFIED|CLOSED|ACCEPTED|ADMITTED|CLEAN)( [·(✓—]|$)/;
/** Whether a number can hardly be the same by chance: at least four digits, no year and no power of two. */
const isTelling = (n) => String(n).replace(/\D/g, '').replace(/^0+|0+$/g, '').length > 3 && !(n >= 1900 && n < 2100) && !Number.isInteger(Math.log2(n));

test('every view in Chrome: figures come from its files, a missing one is a dash, and a file that failed is asked for again', { concurrency: 3 }, async (t) => {
  // In the sync job this would only repeat the run on the push, for about one of its 20 minutes.
  if (process.env.PHYSPROOF_DATA_DIR) {
    t.skip('The sync job brings only new data, and this test reads the released files');
    return;
  }
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const read = (name) =>
    LIVE[name] ??
    (name === 'lab-sweep.json' ? wholeSweep() : JSON.parse(fs.readFileSync([path.join(PUB, name), path.join(PUB, 'data', name)].find(fs.existsSync), 'utf8')));
  // The numbers in tags.json are positions of modules in physproof.bin.
  const change = (name, options) => (name === 'tags.json' ? read(name) : withOtherFigures(read(name), options));
  /** The files at both addresses where the views look for them. */
  const serve = (names, content) => Object.fromEntries(names.flatMap((name) => {
    const doc = content(name);
    return name in LIVE ? [[name, doc]] : [[`/${name}`, doc], [`/data/${name}`, doc]];
  }));
  const names = [...new Set(VIEWS.flatMap(({ files }) => files)), 'meta.json'];
  // The same emulator with 2,003 more bytes, which it ignores.
  const emulator = Buffer.concat([fs.readFileSync(path.join(PUB, 'riscv.wasm')), Buffer.from([0, 0xd0, 0x0f, 1, 120]), Buffer.alloc(1998)]);
  // A text would become a dash in fig(), which looks like a missing value, so this copy reports it.
  const reporting = fs.readFileSync(path.join(PUB, 'figures.js'), 'utf8').replace(
    'export const fig = (value, format = grouped) => (',
    "$&typeof value === 'string' && value && window.__errors.push(`fig() got the text ${value}`), "
  );
  assert.match(reporting, /fig\(\) got the text/);
  // Older events never arrive, so the live views have to show the totals that the server told them.
  const OTHER = { ...serve(names, (name) => change(name)), '/riscv.wasm': emulator, '/figures.js': Buffer.from(reporting), '?log=sessions': null, '?log=telemetry': null, '?log=live': null };
  const NO_NUMBERS = { ...OTHER, ...serve(names, (name) => change(name, { missing: true })) };
  const EMPTY = { ...OTHER, ...serve(names.filter((name) => name !== 'meta.json'), (name) => ({ type: LIVE[name]?.type })) };
  const startPage = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replaceAll('&amp;', '&');
  const startTexts = new Set(startPage.match(/(?<=>)[^<]+/g).map((text) => text.replace(/\s+/g, ' ').trim()));

  const openPage = async (t, view, live, messagesLate) => {
    const { srv, port, pending } = await startStaticServer(live);
    t.after(() => closeServer(srv));
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__messagesLate = ${messagesLate};${SAME_CLOCK};${RECORD};${FAKE_SOCKETS}` });
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); // the views stop in a background tab
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#${view.hash}` });

    /** The lines of the view as soon as it stops growing. */
    const settled = async () => {
      let seen;
      for (let i = 0, calm = 0; i < 100 && calm < 3; i++) {
        await sleep(80);
        const before = seen?.elements;
        seen = await cdp.evalJs(readView(view.root));
        calm = seen.elements && seen.elements === before && !pending() ? calm + 1 : 0;
      }
      return seen.lines;
    };
    const isBuilt = async () => {
      for (const end = Date.now() + 20_000; Date.now() < end; await sleep(100)) {
        if (await cdp.evalJs(`Boolean(document.querySelector('${view.root}')?.querySelector('${view.built}'))`)) return;
      }
      assert.fail(`${view.root}: shows nothing from its files`);
    };
    const lines = async () => {
      // A switch works as soon as the script of its view has loaded, and some only if there is something to show.
      const switches = `[...document.querySelectorAll('${view.on}')].filter((b) => (b.ariaPressed ?? b.ariaExpanded) !== 'true' && (b.click(), true)).length`;
      for (let i = 0; view.on && i < 10 && (await cdp.evalJs(switches)); i++) await sleep(200);
      const found = await settled();
      const tabs = view.tabs ? await cdp.evalJs(`document.querySelectorAll('${view.tabs}').length`) : 0;
      for (let i = 0; i < tabs; i++) {
        await cdp.evalJs(`document.querySelectorAll('${view.tabs}')[${i}].click()`);
        found.push(...(await settled()));
      }
      return [...new Set(found.map((line) => line.replace(OWN, '…').replace(view.own ?? OWN, '…')))];
    };
    const open = async () => {
      for (let i = 0; view.open && i < 20 && (await cdp.evalJs(`document.querySelector('${view.root}')?.hidden ?? true`)); i++) {
        await cdp.evalJs(view.open);
        await sleep(600);
      }
    };
    const reopen = async () => {
      await cdp.evalJs(`document.getElementById('md-close').click(); location.hash = '#index'`);
      await sleep(300);
      await cdp.evalJs(`location.hash = '#${view.hash}'`);
      await open();
    };
    await open();
    return { isBuilt, lines, reopen, errors: () => cdp.evalJs('window.__errors') };
  };

  /** Asks for problems until there are none, for up to 20 s, because the parts of a view load at different times. */
  const expectNone = async (problems) => {
    const end = Date.now() + 20_000;
    let found = await problems();
    while (found.length && Date.now() < end) {
      await sleep(200);
      found = await problems();
    }
    assert.deepEqual(found, []);
  };

  await Promise.all(VIEWS.map((view) => t.test(`#${view.hash} ${view.root}`, async (t) => {
    const figures = (content) => new Set(view.files.flatMap((name) => [...figuresIn(content(name))]));
    const [released, changed] = [figures(read), figures((name) => change(name))];
    // Texts with other digits than in the released file, so a view that shows one has it from the file.
    const texts = view.files.flatMap((name) => [...textsIn(change(name)).difference(textsIn(read(name)))]);
    const failing = view.files.filter((name) => name !== 'meta.json'); // no page starts without that one
    const live = { ...OTHER, ...serve(failing, () => null) };
    // The first page gets its live messages late, and the third one early after its reopening: the order must not matter.
    const pages = await Promise.all([OTHER, NO_NUMBERS, live, EMPTY].map((files) => openPage(t, view, files, files === OTHER)));
    const [other, noNumbers, failed, empty] = pages;

    /** The lines with a figure that the reference lacks, and that neither the page itself nor its first text explains. */
    const madeUp = (what, lines, reference, fromFile) =>
      unexplained(lines, reference, fromFile)
        .filter((line) => !startTexts.has(textOf(line)))
        .map((line) => `${what}: ${line}`);
    await Promise.all([other.isBuilt(), noNumbers.isBuilt()]);
    let shown;
    await expectNone(async () => {
      let dashes, without, bare;
      [shown, dashes, without, bare] = await Promise.all(pages.map((page) => page.lines()));
      const showsFile = shown.some((line) => numbersOf(line).some((n) => changed.has(n) && !released.has(n)));
      const typed = [...shown, ...dashes].filter((line) => numbersOf(line).some((n) => released.has(n) && !changed.has(n) && isTelling(n)));
      return [
        ...(showsFile ? [] : ['shows no figure of its files']),
        ...(!failing.length || without.some((line) => !shown.includes(line) && /could not|failed|not loaded|—/i.test(line)) ? [] : ['does not say that a file is missing']),
        ...madeUp('made up, the file has no number for it', dashes, shown, texts),
        ...madeUp('made up, the file failed', without, shown),
        ...madeUp('made up, the file is empty', bare, shown),
        ...[...without, ...bare].filter((line) => VERDICT.test(line)).map((line) => `verdict without the file: ${line}`),
        ...typed.map((line) => `in the code, the file has another number: ${line}`),
      ];
    });
    if (view.hash === 'os') assert.ok(shown.some((line) => line.endsWith(` · riscv.wasm ${(emulator.length / 1024).toFixed(1)} KB`)), 'counts the bytes of the emulator');

    Object.assign(live, OTHER);
    await failed.reopen();
    await failed.isBuilt();
    await expectNone(async () => {
      const [first, dashes, again, bare] = await Promise.all(pages.map((page) => page.lines()));
      return [
        ...madeUp('made up later, the file has no number for it', dashes, first, texts),
        ...madeUp('made up later, the file is empty', bare, first),
        ...madeUp('only after the file is back', again, first),
        ...madeUp('missing after the file is back', first, again),
      ];
    });
    assert.deepEqual((await Promise.all(pages.map((page) => page.errors()))).flat(), []);
  })));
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
    ['stat-modules-sub', /^— areas · [\d,]+ vendor$/],
    ['stat-decls', /^[\d.]+kt \/ —$/],
    ['stat-pillars-sub', /^\d+ mod · \d+ scoped$/],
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

test('module page in Chrome: the ProbeDegenerate box names every weak statement and says what was found', async (t) => {
  // In the sync job this would only repeat the run on the push.
  if (process.env.PHYSPROOF_DATA_DIR) {
    t.skip('The sync job brings only new data, and this test reads the released files');
    return;
  }
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const none = { cheaplyProvable: null, syntacticallyVacuous: false, unusedExplicitBinders: [] }; // as Lean writes it
  const cases = {
    'tactic [simp proves it at once]': { ...none, cheaplyProvable: 'simp' },
    'unused [never uses _os]': { ...none, unusedExplicitBinders: ['_os'] },
    'vacuous [says nothing (vacuous)]': { ...none, syntacticallyVacuous: true },
    'several [says nothing (vacuous); exact ⟨1, by norm_num⟩ proves it at once; never uses u, hv]': {
      cheaplyProvable: 'exact ⟨1, by norm_num⟩',
      syntacticallyVacuous: true,
      unusedExplicitBinders: ['u', 'hv'],
    },
    'incomplete [grind proves it at once]': { cheaplyProvable: 'grind' },
    'missing [reason not recorded]': {},
    'empty [reason not recorded]': { cheaplyProvable: null, syntacticallyVacuous: null, unusedExplicitBinders: null },
    'unnamed statement [trivial proves it at once]': { decl: undefined, cheaplyProvable: 'trivial' },
  };
  const records = Object.entries(cases).map(([text, found]) => ({ decl: `PhysProof.Test.${text.split(' ')[0]}`, ...found }));
  const read = (name) => JSON.parse(fs.readFileSync(path.join(PUB, 'data', name), 'utf8'));
  const released = fs
    .readdirSync(path.join(PUB, 'data'))
    .filter((name) => /^dossier-.*\.json$/.test(name))
    .flatMap((name) => Object.values(read(name).modules))
    .flatMap((module) => module.kernel_truth?.epistemic_audit?.degenerate_signals ?? []);
  assert.ok(released.length, 'the released files have no such records any more');

  const name = 'PhysProof.Targets.YangMillsMassGap';
  const targets = read('dossier-targets.json');
  targets.modules[name].kernel_truth.epistemic_audit.degenerate_signals = [...records, ...released];
  const { srv, port } = await startStaticServer({ ...LIVE, '/dossier-targets.json': targets });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_SOCKETS });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });

  const box = `document.querySelector('[data-tip-key="dossier.degen"]')`;
  let text = null;
  for (let i = 0; i < 20 && !text; i++) {
    if (await cdp.evalJs(`document.getElementById('mod-dossier')?.hidden ?? true`)) await cdp.evalJs(openDossier(name));
    await sleep(600);
    text = await cdp.evalJs(`${box}?.textContent`);
  }
  const [, count, list] = text?.match(/^ProbeDegenerate \((\d+)\): (.*)$/) ?? assert.fail(`the box says: ${text}`);
  const shown = list.split(' · ');
  assert.deepEqual(shown.slice(0, records.length), Object.keys(cases));
  assert.equal(shown.length, Number(count), 'names every statement that it counts');
  const withoutFinding = shown.slice(records.length).filter((entry) => !/ \[(says nothing|.+ proves it at once|never uses)/.test(entry));
  assert.deepEqual(withoutFinding, [], 'says what was found in each released record');

  let tooltip = null;
  for (let i = 0; i < 50 && !tooltip; i++) {
    await cdp.evalJs(`${box}.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))`);
    await sleep(100);
    tooltip = await cdp.evalJs(`document.querySelector('#ppl-tooltip.is-visible')?.textContent`);
  }
  for (const words of ['at once', 'vacuous', 'never use']) assert.ok(tooltip?.includes(words), `the tooltip explains "${words}": ${tooltip}`);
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

test('every view in Chrome, by click and by address: scripts, style sheets and Wasm files have the version in their address', { concurrency: 4 }, async (t) => {
  // In the sync job this would only repeat the run on the push, because that job brings new data but no new scripts.
  if (process.env.PHYSPROOF_DATA_DIR) {
    t.skip('The sync job brings only new data, and this test is about the scripts');
    return;
  }
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const startPage = await (await fetch(await serveSite(t, new Map()))).text(); // the Worker writes the version into it
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const carriesVersion = /\.(js|css|wasm)$/;
  const requested = [];
  const openPage = async (t, address, { html = startPage, width = 1440 } = {}) => {
    const files = { ...LIVE, '/index.html': Buffer.from(html), '?src=TRUST.md&repo=physproof&sha=main&format=json': { ok: true, content: '# Trust\n' } };
    const { srv, port, pending, requests } = await startStaticServer(files);
    t.after(() => closeServer(srv));
    requested.push(requests);
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `navigator.modelContext = {};${FAKE_SOCKETS}` });
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); // the views stop in a background tab
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
    /** Waits until the page has started and asks for nothing more. */
    const loaded = async () => {
      const end = Date.now() + 20_000;
      for (let calm = 0, count; calm < 3; count = requests.length) {
        assert.ok(Date.now() < end, 'the page does not stop loading');
        await sleep(50);
        const started = await cdp.evalJs('Boolean(window.__pplWasm) && !document.documentElement.dataset.preHydrating');
        calm = started && !pending() && requests.length === count ? calm + 1 : 0;
      }
    };
    const withoutVersion = () => requests
      .filter(({ pathname, search }) => carriesVersion.test(pathname) && search !== `?v=${version}`)
      .map(({ pathname, search, by }) => `${pathname}${search}, asked for by ${by}`);
    return { cdp, loaded, withoutVersion };
  };

  const addresses = new Set(['', '#live', '#glossary', '#verify/hensen2015_e4', '?src=TRUST.md&repo=physproof']);
  await t.test('by click', async (t) => {
    const { cdp, loaded, withoutVersion } = await openPage(t, '');
    await loaded();
    const press = async (selector) => {
      const end = Date.now() + 20_000;
      while (!(await cdp.evalJs(`(() => { const target = document.querySelector('${selector}'); target?.click(); return Boolean(target); })()`))) {
        assert.ok(Date.now() < end, `${selector} is not there`);
        await sleep(100);
      }
      await loaded();
      addresses.add(await cdp.evalJs('location.hash'));
    };
    const pressTabs = async (parent) => {
      for (const id of await cdp.evalJs(`[...document.querySelectorAll('${parent} [role="tab"]')].map((tab) => tab.id)`)) await press(`#${id}`);
    };
    await pressTabs('header');
    await press('#tab-lab');
    await pressTabs('#lab-view');
    for (const selector of [
      '#ctrl-verify-all', '[data-tip-key="journal.copy_svg"]', '#live-toggle', '[data-lf-cat="dispatch"]', '#verify-toggle', '#lab-tab-exhibits', '#lab-exhibits-panel .exh-card', '#exh-back',
      '#vendor-toggle', '#mfp-whatif-btn', '#footer-docs-btn', 'footer [data-doc-path]', '#glossary-link', '#tab-graph', '#graph-3d-alpha', '#tab-index', '#hud-expand', '#hud-cell-pillars', '#pillars-close', '.vrow',
    ]) await press(selector);
    await cdp.evalJs(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))`);
    await loaded();
    assert.deepEqual(withoutVersion(), []);
  });

  const open = (name, address, options) => t.test(name, async (t) => {
    const { loaded, withoutVersion } = await openPage(t, address, options);
    await loaded();
    assert.deepEqual(withoutVersion(), []);
  });
  await Promise.all([
    ...[...addresses].map((address) => open(address || 'start page', address)),
    // The Worker puts physproof.wasm into the page, which asks for the file only if that failed.
    open('start page on a phone, without physproof.wasm', '', { html: startPage.replace(/"wasmB64":"[^"]+"/, '"wasmB64":""'), width: 390 }),
  ]);

  const names = new Set(requested.flat().map(({ pathname }) => pathname.slice(1)));
  const unchecked = fs.readdirSync(PUB).filter((name) => carriesVersion.test(name) && !names.has(name));
  assert.deepEqual(unchecked, [], 'nothing above loads these files: add what a visitor has to press');
});

test('DEPTH & PILLARS popover unit invariants: zero duplicate keys in docs_data.js, cold-boot caps, strict CSP, 9 pillars & refutes support', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(PUB, 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(PUB, 'app.css'), 'utf8');
  const popJs = fs.readFileSync(path.join(PUB, 'pillars_popover.js'), 'utf8');
  const docsData = fs.readFileSync(path.join(PUB, 'docs_data.js'), 'utf8');

  // 1. Zero duplicate object keys across public/docs_data.js (eliminates wrangler/esbuild warning)
  const docKeys = [...docsData.matchAll(/^\s*'([^']+)':\s*\{/gm)].map((m) => m[1]);
  const seenKeys = new Set();
  const dups = [];
  for (const k of docKeys) {
    if (seenKeys.has(k)) dups.push(k);
    seenKeys.add(k);
  }
  assert.deepEqual(dups, [], `Duplicate object keys in public/docs_data.js: ${dups.join(', ')}`);

  // 2. Cold-boot hard caps & strictly lazy import with ?v= cache-busting
  assert.ok(appJs.length <= 132_000, `public/app.js (${appJs.length} B) exceeds 132,000 B hard cap`);
  assert.ok(appCss.length <= 145_000, `public/app.css (${appCss.length} B) exceeds 145,000 B hard cap`);
  assert.ok(html.includes('id="pillars-pop"'), 'index.html must include hidden #pillars-pop dialog');
  assert.ok(!/pillars_popover\.(?:js|css)/.test(html), 'index.html must not preload pillars_popover assets at cold boot');
  assert.ok(
    appJs.includes('import(`./pillars_popover.js${new URL(import.meta.url).search}`)'),
    'app.js must lazily import pillars_popover.js preserving ?v= search params'
  );

  // 3. Strict CSP static check on pillars_popover.js (0 inline styles, 0 innerHTML)
  assert.ok(!/innerHTML\s*=|outerHTML\s*=|insertAdjacentHTML/.test(popJs), 'pillars_popover.js must never use innerHTML');
  assert.ok(!/\.style\.|setAttribute\(\s*['"]style['"]/.test(popJs), 'pillars_popover.js must never set inline styles');

  // 4. summarizePillars against live public/data/tags.json + proofs.json
  const tagsDoc = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'tags.json'), 'utf8'));
  const proofsDoc = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'proofs.json'), 'utf8'));
  const sum = summarizePillars(tagsDoc, proofsDoc);
  assert.equal(sum.pillars.length, 9, 'Must aggregate all 9 canonical GUT-PCI pillars');
  assert.deepEqual(sum.pillars.map((p) => p.id), PILLAR_CATALOG.map((p) => p.id));
  assert.equal(sum.totalScoped, tagsDoc.scopes.length);
  for (const p of sum.pillars) {
    assert.ok(p.tagCount > 0, `${p.id} must have >0 PP tags`);
    assert.ok(p.moduleCount > 0, `${p.id} must have >0 modules`);
    assert.ok(p.verifyCount > 0, `${p.id} must link to >0 nanoda_lib proof closures`);
  }

  // 5. summarizePillars with precomputed pillars + refutes grades
  const synthTags = {
    count: 10,
    pillars: PILLAR_CATALOG.map((p, idx) => ({
      id: p.id,
      code: p.code,
      label: p.label,
      tag_count: idx === 0 ? 5 : 1,
      module_count: 1,
      scoped_count: idx === 0 ? 5 : 1,
      grades: {
        whole: idx === 0 ? 2 : 1,
        clauses: 0,
        special_case: 0,
        conditional_on: 0,
        toy_model: 0,
        refutes: idx === 0 ? 3 : 0,
      },
      grade_modules: {
        whole: [`PhysProof.P${idx + 1}.Main`],
        ...(idx === 0 ? { refutes: ['PhysProof.P1.Counterexample'] } : {}),
      },
      modules: [`PhysProof.P${idx + 1}.Main`, ...(idx === 0 ? ['PhysProof.P1.Counterexample'] : [])],
      tag_ids: [`PP-900${idx}`],
      verify_keys: idx === 0 ? ['proof_a'] : [],
      verify_count: idx === 0 ? 1 : 0,
    })),
  };
  const synthSum = summarizePillars(synthTags, { proofs: [] });
  assert.equal(synthSum.totalGrades.refutes, 3);
  assert.deepEqual(synthSum.gradeModules.refutes, ['PhysProof.P1.Counterexample']);
  assert.equal(STACK_GRADES.some((g) => g.id === 'refutes'), true);

  // 6. Python extract_physproof.build_pillar_summaries + check_lean_hygiene refutes parity
  const pyOut = execFileSync(
    'python3',
    [
      '-c',
      `
import json, pathlib, sys, tempfile
from collections import defaultdict
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import extract_physproof as ep
import check_lean_hygiene as hyg

pillars = ep.build_pillar_summaries(
    tags=[{"id": "PP-0119", "decl": "D.ref", "module": "PhysProof.Analysis.Ref", "group": "operator-spectral"}],
    scopes=[{"decl": "D.ref", "module": "PhysProof.Analysis.Ref", "pillar": "operator-spectral", "grade": "refutes"}],
    proofs=[{"key": "ref_proof", "decl": "D.ref", "module": "PhysProof.Analysis.Ref"}],
)
assert len(pillars) == 9
p1 = next(x for x in pillars if x["id"] == "operator-spectral")
assert p1["grades"]["refutes"] == 1 and p1["verify_keys"] == ["ref_proof"]

repo = pathlib.Path(tempfile.mkdtemp())
(repo / "PhysProof/Validation").mkdir(parents=True)
(repo / "docs").mkdir()
(repo / "PhysProof/Validation/HeadlineScopeLedger.lean").write_text(
    'headline_scope A (grade := whole)\\nheadline_scope B (grade := refutes)\\nassert_headline_scope_count 2\\n'
)
(repo / "TRUST.md").write_text(
    '| **Headline Scope Grades** | **2** pillar headlines (\`whole=1\`, \`clauses=0\`, \`special_case=0\`, \`conditional_on=0\`, \`toy_model=0\`, \`refutes=1\`) |\\n'
)
(repo / "docs/ATLAS.md").write_text(
    'Complete 2-Headline Graded Scope Ledger (all: 1 <code>whole</code> · 0 <code>clauses</code> · 0 <code>special_case</code> · 0 <code>conditional_on</code> · 0 <code>toy_model</code> · 1 <code>refutes</code>)\\n'
)
v_ok = defaultdict(list)
hyg.check_trust_md_parity(repo, v_ok)
assert not v_ok, f"expected clean refutes parity, got {dict(v_ok)}"

(repo / "TRUST.md").write_text(
    '| **Headline Scope Grades** | **2** pillar headlines (\`whole=1\`, \`clauses=0\`, \`special_case=0\`, \`conditional_on=0\`, \`toy_model=0\`, \`refutes=0\`) |\\n'
)
v_drift = defaultdict(list)
hyg.check_trust_md_parity(repo, v_drift)
assert "trust_md_parity" in v_drift, "expected refutes drift violation"
print("OK")
`,
    ],
    { encoding: 'utf8' }
  ).trim();
  assert.equal(pyOut, 'OK');
});

test('DEPTH & PILLARS popover in Chrome: strict CSP zero violations, lazy load, 9 pillars & stacked bars, #index/#verify jumps, ESC & outside dismiss, zero clipping', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const STRICT_CSP =
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self' wss:; img-src 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'";
  const requests = [];
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    requests.push(u.pathname);
    if (u.search.startsWith('?log=')) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Security-Policy': STRICT_CSP });
      res.end(JSON.stringify(u.searchParams.get('log') === 'status' ? { rooms: {} } : { events: [], sessions: [], totals: {} }));
      return;
    }
    const p = u.pathname === '/' ? '/index.html' : u.pathname;
    let fp = path.join(PUB, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      const alt = path.join(PUB, 'data', p.replace(/^\/+/, ''));
      if (fs.existsSync(alt) && !fs.statSync(alt).isDirectory()) fp = alt;
    }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404, { 'Content-Security-Policy': STRICT_CSP });
      res.end('not found');
      return;
    }
    const ext = path.extname(fp);
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Security-Policy': STRICT_CSP,
    });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  t.after(() => closeServer(srv));

  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Page.bringToFront');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `
      window.__errs = [];
      window.__csp = [];
      addEventListener('error', (e) => window.__errs.push(e.message || String(e)));
      addEventListener('unhandledrejection', (e) => window.__errs.push(String(e.reason)));
      addEventListener('securitypolicyviolation', (e) => window.__csp.push({ directive: e.violatedDirective, blocked: e.blockedURI }));
      ${FAKE_SOCKETS}
    `,
  });
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/` });

  // Wait for cold boot
  for (let i = 0; i < 100; i++) {
    if (await cdp.evalJs(`Boolean(window.__pplWasm) && document.getElementById('stat-pillars')?.textContent?.includes('PP')`)) break;
    await sleep(80);
  }
  // Confirm strictly lazy (+0 B cold boot)
  assert.ok(!requests.includes('/pillars_popover.js'), 'pillars_popover.js must not load before clicking #stat-pillars');
  assert.ok(!requests.includes('/pillars_popover.css'), 'pillars_popover.css must not load before clicking #stat-pillars');

  // Expand HUD (collapsed by default at <=1440) and click #stat-pillars
  await cdp.evalJs(`document.getElementById('hud')?.classList.contains('is-collapsed') && document.getElementById('hud-expand')?.click();`);
  await sleep(80);
  await cdp.evalJs(`document.getElementById('stat-pillars').click();`);

  for (let i = 0; i < 80; i++) {
    if (await cdp.evalJs(`document.querySelectorAll('#pillars-pop .pil-row').length === 9`)) break;
    await sleep(60);
  }
  assert.ok(requests.includes('/pillars_popover.js'), 'pillars_popover.js must load lazily on click');
  assert.ok(requests.includes('/pillars_popover.css'), 'pillars_popover.css must load lazily on click');

  // Verify 9 pillars, stacked bars, 6 grade legend chips, zero inline styles, and zero clipping at 1440x900, 1280x800, 768x1024
  for (const [w, h] of [[1440, 900], [1280, 800], [768, 1024]]) {
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await sleep(100);
    const geom = await cdp.evalJs(`(() => {
      const pop = document.getElementById('pillars-pop');
      const r = pop.getBoundingClientRect();
      return {
        hidden: pop.hidden,
        pillars: pop.querySelectorAll('.pil-row').length,
        bars: pop.querySelectorAll('.pil-row svg.pil-bar-svg').length,
        segs: pop.querySelectorAll('.pil-row svg.pil-bar-svg rect.pil-seg').length,
        legendGrades: [...pop.querySelectorAll('.pil-legend [data-grade-filter]')].map((b) => b.dataset.gradeFilter),
        inlineStyleNodes: pop.querySelectorAll('[style]').length,
        overflowX: pop.scrollWidth - pop.clientWidth,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        vw: window.innerWidth,
        vh: window.innerHeight,
      };
    })()`);
    assert.equal(geom.hidden, false, `${w}x${h}: #pillars-pop must be visible`);
    assert.equal(geom.pillars, 9, `${w}x${h}: must render all 9 GUT-PCI pillars`);
    assert.equal(geom.bars, 9, `${w}x${h}: must render 9 stacked SVG grade bars`);
    assert.ok(geom.segs >= 18, `${w}x${h}: stacked bars must contain grade segments (got ${geom.segs})`);
    assert.deepEqual(
      geom.legendGrades,
      ['whole', 'clauses', 'special_case', 'conditional_on', 'toy_model', 'refutes'],
      `${w}x${h}: must render all 6 scope grade legend filters`
    );
    assert.equal(geom.inlineStyleNodes, 0, `${w}x${h}: strict CSP forbids inline style attributes inside #pillars-pop`);
    assert.ok(geom.overflowX <= 1, `${w}x${h}: no horizontal overflow inside #pillars-pop (${geom.overflowX}px)`);
    assert.ok(geom.left >= 0 && geom.right <= geom.vw + 1, `${w}x${h}: popover clipped horizontally (${geom.left}..${geom.right} vs ${geom.vw})`);
    assert.ok(geom.bottom <= geom.vh + 1, `${w}x${h}: popover clipped vertically (${geom.bottom} vs ${geom.vh})`);
  }

  // Return to 1440x900 and test ESC dismiss
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(80);
  await cdp.evalJs(`window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));`);
  await sleep(80);
  assert.equal(await cdp.evalJs(`document.getElementById('pillars-pop').hidden`), true, 'ESC must close #pillars-pop');
  assert.equal(await cdp.evalJs(`document.getElementById('hud-cell-pillars').getAttribute('aria-expanded')`), 'false');

  // Reopen and test outside-click dismiss
  await cdp.evalJs(`document.getElementById('stat-pillars').click();`);
  await sleep(80);
  assert.equal(await cdp.evalJs(`document.getElementById('pillars-pop').hidden`), false);
  await cdp.evalJs(`document.getElementById('q').click();`);
  await sleep(80);
  assert.equal(await cdp.evalJs(`document.getElementById('pillars-pop').hidden`), true, 'Outside click must close #pillars-pop');

  // Reopen and test #index pillar filter jump
  await cdp.evalJs(`document.getElementById('stat-pillars').click();`);
  await sleep(80);
  await cdp.evalJs(`document.querySelector('#pillars-pop [data-pil-index-btn="operator-spectral"]').click();`);
  await sleep(120);
  const idxJump = await cdp.evalJs(`({
    popHidden: document.getElementById('pillars-pop').hidden,
    pillHidden: document.getElementById('index-cell-pill').hidden,
    pillText: document.getElementById('index-cell-lbl').textContent,
    matchText: document.getElementById('match-count').textContent,
  })`);
  assert.equal(idxJump.popHidden, true, '#index jump must close #pillars-pop');
  assert.equal(idxJump.pillHidden, false, '#index jump must activate module filter pill');
  assert.match(idxJump.pillText, /P1 · Operator & Spectral Theory/);
  const [matched] = idxJump.matchText.split('/').map((s) => parseInt(s.replace(/,/g, ''), 10));
  assert.ok(matched > 0 && matched < 100, `Expected pillar-filtered match count, got ${idxJump.matchText}`);

  // Reopen and test #index grade filter jump
  await cdp.evalJs(`document.getElementById('stat-pillars').click();`);
  await sleep(80);
  await cdp.evalJs(`document.querySelector('#pillars-pop [data-grade-filter="clauses"]').click();`);
  await sleep(120);
  const gradeJump = await cdp.evalJs(`({
    popHidden: document.getElementById('pillars-pop').hidden,
    pillText: document.getElementById('index-cell-lbl').textContent,
  })`);
  assert.equal(gradeJump.popHidden, true);
  assert.match(gradeJump.pillText, /Scope: clauses/);

  // Reopen and test #verify pillar filter jump
  await cdp.evalJs(`document.getElementById('stat-pillars').click();`);
  await sleep(80);
  await cdp.evalJs(`document.querySelector('#pillars-pop [data-pil-verify="number-theory-zeta"]').click();`);
  for (let i = 0; i < 60; i++) {
    if (await cdp.evalJs(`Boolean(document.getElementById('kernel-pillar-filter'))`)) break;
    await sleep(60);
  }
  const verJump = await cdp.evalJs(`({
    popHidden: document.getElementById('pillars-pop').hidden,
    kdHidden: document.getElementById('kernel-drawer').hidden,
    filterText: document.getElementById('kernel-pillar-filter')?.textContent || '',
    cards: document.querySelectorAll('#kernel-list .k-card').length,
  })`);
  assert.equal(verJump.popHidden, true, '#verify jump must close #pillars-pop');
  assert.equal(verJump.kdHidden, false, '#verify jump must open #kernel-drawer');
  assert.match(verJump.filterText, /P8 · Number Theory/);
  assert.ok(verJump.cards > 0 && verJump.cards < 50, `Expected pillar-filtered proof count, got ${verJump.cards}`);

  // Strict CSP & runtime errors must be 0 across the entire session
  const health = await cdp.evalJs(`({ errs: window.__errs, csp: window.__csp })`);
  assert.deepEqual(health.csp, [], `Strict CSP violations detected: ${JSON.stringify(health.csp)}`);
  assert.deepEqual(health.errs, [], `Runtime errors detected: ${JSON.stringify(health.errs)}`);
});
