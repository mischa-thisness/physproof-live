import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

import { ssrInjectHeaderMetrics } from '../src/ssr_hydrate.ts';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const CLS_OBSERVER_SRC = `(() => {
  window.__clsShifts = [];
  const describe = (el) => {
    if (!el) return '<detached>';
    if (el.nodeType !== 1) return '#text';
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (el.className && typeof el.className === 'string') {
      const cls = el.className.trim().split(/\\s+/).slice(0, 3).join('.');
      if (cls) s += '.' + cls;
    }
    return s;
  };
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue;
      const sources = (e.sources || []).map((s) => ({
        node: describe(s.node),
        prev: s.previousRect ? [Math.round(s.previousRect.x), Math.round(s.previousRect.y), Math.round(s.previousRect.width), Math.round(s.previousRect.height)] : null,
        curr: s.currentRect ? [Math.round(s.currentRect.x), Math.round(s.currentRect.y), Math.round(s.currentRect.width), Math.round(s.currentRect.height)] : null,
      }));
      window.__clsShifts.push({ t: Math.round(e.startTime), val: +e.value.toFixed(6), sources });
    }
  }).observe({ type: 'layout-shift', buffered: true });
})();`;

function sessionWindowCls(shifts) {
  let max = 0;
  let cur = 0;
  let first = -Infinity;
  let last = -Infinity;
  for (const s of shifts) {
    if (s.t - last <= 1000 && s.t - first <= 5000) cur += s.val;
    else { cur = s.val; first = s.t; }
    last = s.t;
    if (cur > max) max = cur;
  }
  return +max.toFixed(6);
}

function formatShifts(shifts) {
  return shifts.map((s) => {
    const srcs = s.sources.map((x) => `${x.node}(${x.prev?.join(',')}->${x.curr?.join(',')})`).join('; ');
    return `@${s.t}ms +${s.val} [${srcs}]`;
  }).join(' | ');
}

function startSsrServer({ staggerMs = 80, delayAppJsMs = 0, bakedLive = true, ssr = true } = {}) {
  const htmlRaw = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  const metaJson = JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'meta.json'), 'utf8'));
  const wasmPath = path.join(PUB, 'physproof.wasm');
  const wasmB64 = fs.readFileSync(wasmPath).toString('base64');
  const wasmBytes = fs.statSync(wasmPath).size;
  const bootTag = `<script id="ppl-boot" type="application/json">${JSON.stringify({
    meta: metaJson,
    metaSource: 'assets',
    wasmB64,
    wasmBytes,
    live: bakedLive ? { active: true, active_module: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge', updated_at: Date.now() } : null,
    liveModules: bakedLive ? [{ module: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge', ts: Date.now(), traces: 5, status: 'working' }] : [],
    liveLeanOs: bakedLive ? { active: true, updated_at: Date.now() } : null,
    liveSoc: null,
    build: bakedLive ? { status: 'running', updated_at: Date.now() } : null,
    edge: { colo: 'SEA', httpProtocol: 'HTTP/3' },
  }).replace(/</g, '\\u003c')}</script>`;
  const ssrHtml = ssr ? ssrInjectHeaderMetrics(htmlRaw, metaJson, 'SEA', 'HTTP/3', '0.0.0-test', bootTag) : htmlRaw;
  const ssrHtmlGz = zlib.gzipSync(ssrHtml);

  const srv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (delayAppJsMs > 0 && u.pathname === '/app.js') {
      await sleep(delayAppJsMs);
    } else if (staggerMs > 0) {
      if (u.pathname.endsWith('.woff2')) await sleep(staggerMs * 2);
      else if (u.pathname === '/app.js' || u.pathname === '/physproof.bin') await sleep(staggerMs);
      else if (u.pathname.endsWith('.json') || u.search.startsWith('?log=')) await sleep(staggerMs * 3);
    }
    if (u.searchParams.get('log') === 'status') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({
        rooms: {
          main: {
            status: { active: true, updated_at: Date.now() },
            active_modules: [
              { module: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge', ts: Date.now(), traces: 9, elapsed_ms: 4200, status: 'working' },
              { module: 'PhysProof.Targets.YangMillsMassGap', ts: Date.now() - 2000, traces: 3, elapsed_ms: 12400, status: 'built' },
            ],
          },
          'lean-os': { status: { active: true, updated_at: Date.now() } },
          soc: { status: { active: false } },
        },
      }));
      return;
    }
    if (u.searchParams.has('log')) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ events: [], sessions: [], totals: {}, human_totals: {}, agent_totals: {} }));
      return;
    }
    if (u.pathname === '/' || u.pathname === '/index.html') {
      if ((req.headers['accept-encoding'] || '').includes('gzip')) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Encoding': 'gzip', 'Cache-Control': 'public, max-age=15' });
        res.end(ssrHtmlGz);
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=15' });
        res.end(ssrHtml);
      }
      return;
    }
    let fp = path.join(PUB, u.pathname);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      const alt = path.join(PUB, 'data', u.pathname.replace(/^\/+/, ''));
      if (fs.existsSync(alt) && !fs.statSync(alt).isDirectory()) fp = alt;
    }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    const ext = path.extname(fp);
    const cache = ext === '.woff2' || u.search.includes('v=') ? 'public, max-age=86400, immutable' : 'public, max-age=120';
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
    fs.createReadStream(fp).pipe(res);
  });

  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` })));
}

async function measureCls(chrome, url, { width, height, mobile, cold, waitMs = 1500, warmPreload = false }) {
  const page = await openCdpPage(chrome.cdpPort, 'about:blank');
  try {
    await page.send('Network.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile });
    await page.send('Page.addScriptToEvaluateOnNewDocument', { source: CLS_OBSERVER_SRC });
    if (cold) {
      await page.send('Network.clearBrowserCache');
      await page.send('Network.clearBrowserCookies');
      await page.send('Network.setCacheDisabled', { cacheDisabled: true });
    } else {
      await page.send('Network.setCacheDisabled', { cacheDisabled: false });
      if (warmPreload) {
        await page.send('Page.navigate', { url });
        await sleep(waitMs);
        await page.send('Page.navigate', { url: 'about:blank' });
        await sleep(80);
      }
    }
    await page.send('Page.navigate', { url });
    await sleep(waitMs);
    const shifts = await page.evalJs('window.__clsShifts || []');
    const metrics = await page.evalJs(`({
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      liveH: Math.round(document.getElementById('live-toggle')?.getBoundingClientRect().height || 0),
      verifyY: Math.round(document.getElementById('verify-toggle')?.getBoundingClientRect().y || 0),
      navY: Math.round(document.querySelector('nav.mode-group')?.getBoundingClientRect().y || 0),
    })`);
    return { cls: sessionWindowCls(shifts), shifts, metrics };
  } finally {
    await page.close();
  }
}

test('CLS regression guard: index stays layout-stable across desktop, wide, tablet, and phone on cold, warm, and paint-before-JS loads', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  const sStagger = await startSsrServer({ staggerMs: 80, bakedLive: true });
  const sPrepaint = await startSsrServer({ staggerMs: 80, delayAppJsMs: 450, bakedLive: false });
  const sRaw = await startSsrServer({ staggerMs: 80, delayAppJsMs: 450, bakedLive: false, ssr: false });
  try {
    const cases = [
      ['desktop 1440x900 cold', sStagger.url + '/', { width: 1440, height: 900, mobile: false, cold: true }],
      ['desktop 1440x900 warm', sStagger.url + '/', { width: 1440, height: 900, mobile: false, cold: false, warmPreload: true }],
      ['wide 1920x1080 cold', sStagger.url + '/', { width: 1920, height: 1080, mobile: false, cold: true }],
      ['tablet 780x493 cold', sStagger.url + '/', { width: 780, height: 493, mobile: false, cold: true }],
      ['phone 390x844 cold', sStagger.url + '/', { width: 390, height: 844, mobile: true, cold: true }],
      ['phone 390x844 warm', sStagger.url + '/', { width: 390, height: 844, mobile: true, cold: false, warmPreload: true }],
      ['phone 360x800 cold', sStagger.url + '/', { width: 360, height: 800, mobile: true, cold: true }],
      ['phone 412x915 cold', sStagger.url + '/', { width: 412, height: 915, mobile: true, cold: true }],
      ['desktop paint-before-app.js + late live', sPrepaint.url + '/', { width: 1440, height: 900, mobile: false, cold: true, waitMs: 1800 }],
      ['phone paint-before-app.js + late live', sPrepaint.url + '/', { width: 390, height: 844, mobile: true, cold: true, waitMs: 1800 }],
      ['phone 390x844 raw non-SSR', sRaw.url + '/', { width: 390, height: 844, mobile: true, cold: true, waitMs: 1800 }],
    ];
    for (const [label, url, opts] of cases) {
      const res = await measureCls(chrome, url, opts);
      assert.ok(
        res.cls <= 0.005,
        `${label}: expected CLS <= 0.005, got ${res.cls} (${formatShifts(res.shifts)})`
      );
      assert.ok(res.metrics.overflowX <= 0, `${label}: horizontal overflow ${res.metrics.overflowX}px`);
      assert.ok(res.metrics.liveH <= 28, `${label}: #live-toggle wrapped to height ${res.metrics.liveH}px`);
      if (opts.mobile && opts.width >= 360) {
        assert.ok(res.metrics.verifyY < 20, `${label}: #verify-toggle wrapped onto second row (y=${res.metrics.verifyY})`);
        assert.ok(res.metrics.navY <= 40, `${label}: nav.mode-group pushed down (y=${res.metrics.navY})`);
      }
    }
  } finally {
    await closeServer(sStagger.srv);
    await closeServer(sPrepaint.srv);
    await closeServer(sRaw.srv);
    await chrome.shutdown();
  }
});

test('CLS regression guard: direct hash routes (#exhibits, #lab, #verify, #graph, #journal, #soc, #os, #engine) stay layout-stable on desktop and phone', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  const sStagger = await startSsrServer({ staggerMs: 80, bakedLive: true });
  try {
    const routes = [
      '#exhibits',
      '#lab',
      '#lab/exhibits',
      '#verify',
      '#verify/bell_chsh',
      '#graph',
      '#journal',
      '#soc',
      '#os',
      '#engine',
    ];
    for (const hash of routes) {
      for (const [tag, w, h, mob] of [['desktop', 1440, 900, false], ['phone', 390, 844, true]]) {
        const res = await measureCls(chrome, `${sStagger.url}/${hash}`, { width: w, height: h, mobile: mob, cold: true, waitMs: 1600 });
        assert.ok(
          res.cls <= 0.005,
          `${tag} ${hash}: expected CLS <= 0.005, got ${res.cls} (${formatShifts(res.shifts)})`
        );
      }
    }
  } finally {
    await closeServer(sStagger.srv);
    await chrome.shutdown();
  }
});
