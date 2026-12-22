import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { parseAvailableDictionaryHex, produceBinaryCorpusResponse, resolveCorpusDeltaRequest, selectDeltaEncoding } from '../src/corpus_delta.ts';
import { createRoomServerSearcher } from '../public/live_search.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');

function findChromeBinary() {
  for (const c of [process.env.CHROME_BIN, '/opt/chrome-for-testing/current/chrome', '/usr/bin/chromium', '/usr/bin/google-chrome-stable']) {
    if (c && fs.existsSync(c)) return c;
  }
  return null;
}

// =============================================================================
// 6B: RFC 9842 Compression Dictionary Transport (dcb/dcz) & Edge Cache Isolation
// =============================================================================
test('Package 6B: RFC 9842 delta builder round-trip & Worker Available-Dictionary handling (match, wrong, unknown, unsupported, cache isolation)', async () => {
  const curPath = path.join(PUB, 'data', 'physproof.bin');
  const curBytes = fs.readFileSync(curPath);
  const curSha256 = crypto.createHash('sha256').update(curBytes).digest('hex');

  // Synthesize a realistic prior physproof.bin (99% identical -> tiny delta)
  const prevBytes = Buffer.from(curBytes);
  prevBytes[prevBytes.length - 1] ^= 0x01;
  prevBytes[Math.floor(prevBytes.length / 2)] ^= 0x02;
  const prevDigest = crypto.createHash('sha256').update(prevBytes).digest();
  const prevHex = prevDigest.toString('hex');
  const prevHeader = `:${prevDigest.toString('base64')}:`;

  assert.equal(parseAvailableDictionaryHex(prevHeader), prevHex);
  assert.equal(parseAvailableDictionaryHex('not-sf-bytes'), null);
  assert.equal(parseAvailableDictionaryHex(':AAAA:'), null);
  assert.equal(selectDeltaEncoding('gzip, br, dcb, dcz'), 'dcb');
  assert.equal(selectDeltaEncoding('gzip, br, dcz'), 'dcz');
  assert.equal(selectDeltaEncoding('gzip, br, dcb;q=0, dcz;q=1'), 'dcz');
  assert.equal(selectDeltaEncoding('gzip, deflate, br'), null);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-delta-test-'));
  let dcbBuf;
  let dczBuf;
  try {
    const prevPath = path.join(tmpDir, 'prev.bin');
    const outDir = path.join(tmpDir, 'out');
    fs.writeFileSync(prevPath, prevBytes);
    execFileSync(
      process.platform === 'win32' ? 'python' : 'python3',
      [path.join(ROOT, 'scripts', 'build_physproof_deltas.py'), '--current', curPath, '--prev', prevPath, '--out-dir', outDir],
      { encoding: 'utf8' }
    );
    dcbBuf = fs.readFileSync(path.join(outDir, `${prevHex}.dcb`));
    dczBuf = fs.readFileSync(path.join(outDir, `${prevHex}.dcz`));
    assert.ok(dcbBuf.length < curBytes.length * 0.15, `dcb delta (${dcbBuf.length} B) must be much smaller than raw (${curBytes.length} B)`);
    assert.ok(dczBuf.length < curBytes.length * 0.15, `dcz delta (${dczBuf.length} B) must be much smaller than raw (${curBytes.length} B)`);
    assert.deepEqual(dcbBuf.subarray(0, 4), Buffer.from([0xff, 0x44, 0x43, 0x42]));
    assert.deepEqual(dcbBuf.subarray(4, 36), prevDigest);
    assert.deepEqual(dczBuf.subarray(0, 8), Buffer.from([0x5e, 0x2a, 0x4d, 0x18, 0x20, 0x00, 0x00, 0x00]));
    assert.deepEqual(dczBuf.subarray(8, 40), prevDigest);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Mock R2 + dictionary-keyed edge cache mirroring worker.ts withEdgeCache(cacheUrl)
  const cacheStore = new Map();
  const r2Map = new Map([
    ['head/physproof.bin', { body: curBytes, httpEtag: '"full-etag"', customMetadata: { sha256: curSha256 } }],
    [`head/physproof-deltas/${prevHex}.dcb`, { body: dcbBuf, httpEtag: '"dcb-etag"', customMetadata: { target_sha256: curSha256, encoding: 'dcb' } }],
    [`head/physproof-deltas/${prevHex}.dcz`, { body: dczBuf, httpEtag: '"dcz-etag"', customMetadata: { target_sha256: curSha256, encoding: 'dcz' } }],
    ['head/physproof-deltas/' + '1'.repeat(64) + '.dcb', { body: dcbBuf, httpEtag: '"stale-etag"', customMetadata: { target_sha256: '0'.repeat(64), encoding: 'dcb' } }],
  ]);
  const callBinaryCorpus = async (request) => {
    const url = new URL(request.url);
    const { dictHex, deltaEnc, cacheUrl } = resolveCorpusDeltaRequest(request, url.origin);
    if (cacheStore.has(cacheUrl)) return cacheStore.get(cacheUrl).clone();
    const res = await produceBinaryCorpusResponse({
      request,
      dictHex,
      deltaEnc,
      getR2: async (k) => {
        const v = r2Map.get(k);
        return v ? { body: new Uint8Array(v.body), httpEtag: v.httpEtag, customMetadata: v.customMetadata } : null;
      },
      fetchFallbackAsset: async () => new Response(curBytes, { status: 200 }),
      securityHeaders: {},
      readonlyAgentHeaders: {},
      withReadonlyAgentHeaders: (r, extra = {}) => new Response(r.body, { status: r.status, headers: extra }),
    });
    cacheStore.set(cacheUrl, res.clone());
    return res;
  };

  // Verify src/worker.ts wires resolveCorpusDeltaRequest into withEdgeCache(cacheUrl)
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(workerSrc.includes('resolveCorpusDeltaRequest(request, url.origin)') && workerSrc.includes('withEdgeCache(cacheUrl,'));

  // 1. Matching dictionary + Accept-Encoding: dcb -> serves dcb delta with Vary & caches under dict key
  const rMatchDcb = await callBinaryCorpus(
    new Request('https://physproof.thisness.us/physproof.bin', {
      headers: { 'Available-Dictionary': prevHeader, 'Accept-Encoding': 'gzip, br, dcb, dcz' },
    })
  );
  assert.equal(rMatchDcb.status, 200);
  assert.equal(rMatchDcb.headers.get('Content-Encoding'), 'dcb');
  assert.ok((rMatchDcb.headers.get('Vary') || '').includes('Available-Dictionary'));
  assert.equal(rMatchDcb.headers.get('X-Corpus-Source'), 'r2-delta-dcb');
  assert.equal((await rMatchDcb.arrayBuffer()).byteLength, dcbBuf.length);

  // 2. Matching dictionary + Accept-Encoding: dcz -> serves dcz delta
  const rMatchDcz = await callBinaryCorpus(
    new Request('https://physproof.thisness.us/physproof.bin', {
      headers: { 'Available-Dictionary': prevHeader, 'Accept-Encoding': 'gzip, br, dcz' },
    })
  );
  assert.equal(rMatchDcz.headers.get('Content-Encoding'), 'dcz');
  assert.equal((await rMatchDcz.arrayBuffer()).byteLength, dczBuf.length);

  // 3. Browser without dictionary support (no dcb/dcz) -> MUST NOT receive cached delta!
  const rNoSupport = await callBinaryCorpus(
    new Request('https://physproof.thisness.us/physproof.bin', {
      headers: { 'Available-Dictionary': prevHeader, 'Accept-Encoding': 'gzip, br' },
    })
  );
  assert.equal(rNoSupport.headers.get('Content-Encoding'), null);
  assert.equal((await rNoSupport.arrayBuffer()).byteLength, curBytes.length);

  // 4. Unknown hash -> falls back cleanly to full file (and distinct cache key from matched dict)
  const unkHash = `:${crypto.createHash('sha256').update('unknown-dict').digest('base64')}:`;
  const rUnknown = await callBinaryCorpus(
    new Request('https://physproof.thisness.us/physproof.bin', {
      headers: { 'Available-Dictionary': unkHash, 'Accept-Encoding': 'gzip, br, dcb' },
    })
  );
  assert.equal(rUnknown.headers.get('Content-Encoding'), null);
  assert.equal((await rUnknown.arrayBuffer()).byteLength, curBytes.length);

  // 5. Wrong / stale hash (target_sha256 mismatch) -> falls back cleanly to full file
  const staleHash = `:${Buffer.from('1'.repeat(64), 'hex').toString('base64')}:`;
  const rStale = await callBinaryCorpus(
    new Request('https://physproof.thisness.us/physproof.bin', {
      headers: { 'Available-Dictionary': staleHash, 'Accept-Encoding': 'gzip, br, dcb' },
    })
  );
  assert.equal(rStale.headers.get('Content-Encoding'), null);
  assert.equal((await rStale.arrayBuffer()).byteLength, curBytes.length);
  assert.ok(cacheStore.size >= 4, 'Each dictionary/encoding variant must use its own isolated cache key');
});

// =============================================================================
// 6C: Two separate labelled boot times (Wasm Compute vs Full Load from Telemetry)
// =============================================================================
test('Package 6C: separate Wasm compute time and telemetry-sourced full load time across UI & README', () => {
  const telUi = fs.readFileSync(path.join(PUB, 'telemetry_ui.js'), 'utf8');
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
  assert.ok(telUi.includes('WASM COMPUTE TIME') && telUi.includes('FULL LOAD TIME (FIELD)'), 'telemetry_ui.js must label Wasm compute and full load separately');
  assert.ok(!telUi.includes("'<20 ms'"), 'telemetry_ui.js must not fall back to a hardcoded <20 ms cold boot literal');
  assert.ok(readme.includes('Two-Metric Boot Telemetry') && readme.includes('median_boot_ms'), 'README must separate Wasm compute from live telemetry full load time');
});

// =============================================================================
// 6D: Debounced (250ms), visible-rooms-only, AbortController-cancelled, server-paged live search
// =============================================================================
test('Package 6D: live search debounces 250ms, skips hidden rooms, aborts superseded requests, and pages via next_before_seq', async () => {
  const calls = [];
  let abortedCount = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    if (init.signal) {
      init.signal.addEventListener('abort', () => { abortedCount += 1; });
    }
    const u = new URL(String(url), 'https://physproof.thisness.us');
    const before = Number(u.searchParams.get('before_seq') || 0);
    // Simulate a 1M-event room where the first 5000-row scan has 0 hits, second scan finds 2 hits
    if (u.searchParams.get('q') === 'slow') {
      await new Promise((r) => setTimeout(r, 120));
      if (init.signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    }
    if (before === 0) {
      return new Response(
        JSON.stringify({ first_seq: 1, latest_seq: 1000000, total_events: 1000000, has_more_before: true, next_before_seq: 995001, events: [] }),
        { status: 200 }
      );
    }
    return new Response(
      JSON.stringify({
        first_seq: 1,
        latest_seq: 1000000,
        total_events: 1000000,
        has_more_before: true,
        next_before_seq: 990001,
        events: [{ seq: 992000, ts: 1700000000000, kind: 'lean', text: 'matched photon sphere' }],
      }),
      { status: 200 }
    );
  };

  try {
    const received = [];
    const visibleSearcher = createRoomServerSearcher({
      room: 'main',
      debounceMs: 60,
      isVisible: () => true,
      onBatch: (evs) => received.push(...evs),
    });
    const hiddenSearcher = createRoomServerSearcher({
      room: 'soc',
      debounceMs: 60,
      isVisible: () => false,
      onBatch: (evs) => received.push(...evs),
    });

    // Rapid typing burst -> only the final debounced query fires, and hidden room fires 0 requests
    visibleSearcher.schedule('p');
    visibleSearcher.schedule('ph');
    visibleSearcher.schedule('pho');
    visibleSearcher.schedule('photon');
    hiddenSearcher.schedule('photon');
    assert.equal(calls.length, 0, 'Must debounce and not fire synchronously on keystroke');
    await new Promise((r) => setTimeout(r, 160));
    assert.ok(calls.every((u) => u.includes('room=main') && u.includes('q=photon')), `Expected only main room photon queries, got ${JSON.stringify(calls)}`);
    assert.equal(calls.length, 2, 'Empty first window must advance automatically via next_before_seq=995001 to find hits');
    assert.equal(received.length, 1);
    assert.equal(received[0].seq, 992000);
    assert.equal(visibleSearcher.getState().nextBeforeSeq, 990001);

    // Superseded in-flight request must abort cleanly
    visibleSearcher.schedule('slow');
    await new Promise((r) => setTimeout(r, 90));
    visibleSearcher.schedule('fast');
    await new Promise((r) => setTimeout(r, 160));
    assert.ok(abortedCount >= 1, 'Superseded in-flight live search must abort via AbortController');
  } finally {
    globalThis.fetch = origFetch;
  }

  // Verify LiveTraceRoom exposes next_before_seq on empty filtered window
  const ltrSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  const thSrc = fs.readFileSync(path.join(ROOT, 'src', 'telemetry_hub.ts'), 'utf8');
  assert.ok(ltrSrc.includes('next_before_seq: nextBeforeSeq'), 'LiveTraceRoom must emit next_before_seq cursor');
  assert.ok(thSrc.includes('next_before_seq: nextBeforeSeq') && thSrc.includes('query?: string'), 'TelemetryHub must support q filter and next_before_seq cursor');
});

// =============================================================================
// 6E: Contrast >= 4.5:1 on all 6 faint selectors (preserving age order) + opt-in reading size
// =============================================================================
test('Package 6E: faint selectors meet >= 4.5:1 WCAG AA on #000000 & #0a0d13 preserving age order, and opt-in reading size is off by default', () => {
  const css = fs.readFileSync(path.join(PUB, 'app.css'), 'utf8');
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');

  const relLum = ([r, g, b]) => {
    const ch = (v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  const blend = (fg, a, bg) => [0, 1, 2].map((i) => fg[i] * a + bg[i] * (1 - a));
  const ratio = (c1, c2) => {
    const l1 = relLum(c1), l2 = relLum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  };
  const parseColor = (str) => {
    const hex = str.match(/#([0-9a-fA-F]{6})/);
    if (hex) return { rgb: [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16)), a: 1 };
    const rgba = str.match(/rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([0-9.]+)\s*\)/);
    if (rgba) return { rgb: [Number(rgba[1]), Number(rgba[2]), Number(rgba[3])], a: Number(rgba[4]) };
    throw new Error(`Could not parse color: ${str}`);
  };
  const grabRule = (selRe) => {
    const m = css.match(selRe);
    assert.ok(m, `Missing CSS rule for ${selRe}`);
    return parseColor(m[1]);
  };

  const bgs = [[0, 0, 0], [10, 13, 19]];
  const rules = {
    dim: grabRule(/\.c-dim\{([^}]+)\}/),
    blastOk: grabRule(/\.c-blast-ok\{([^}]+)\}/),
    age0: grabRule(/\.c-age\.age-0\{([^}]+)\}/),
    age1: grabRule(/\.c-age\.age-1\{([^}]+)\}/),
    age2: grabRule(/\.c-age\.age-2\{([^}]+)\}/),
    age3: grabRule(/\.c-age\.age-3\{([^}]+)\}/),
    sub: grabRule(/\.c-age \.idx-sub\{([^}]+)\}/),
    rev1Sub: grabRule(/\.c-age\.rev-1 \.idx-sub\{([^}]+)\}/),
  };

  for (const [name, c] of Object.entries(rules)) {
    for (const bg of bgs) {
      const r = ratio(blend(c.rgb, c.a, bg), bg);
      assert.ok(r >= 4.5, `${name} contrast ${r.toFixed(2)}:1 against rgb(${bg.join(',')}) must be >= 4.5:1`);
    }
  }
  // Preserve relative age order: age-0 > age-1 > age-2 > age-3 and rev-1 sub > base sub
  const lum0 = relLum(rules.age0.rgb);
  const lum1 = relLum(rules.age1.rgb);
  const lum2 = relLum(rules.age2.rgb);
  const lum3 = relLum(rules.age3.rgb);
  assert.ok(lum0 > lum1 && lum1 > lum2 && lum2 > lum3, 'Age luminance order must remain strictly decreasing (older looks older)');
  assert.ok(relLum(rules.rev1Sub.rgb) > relLum(rules.sub.rgb), 'rev-1 .idx-sub must remain brighter than base .idx-sub');

  // Opt-in larger reading size toggle in shortcuts-pop, off by default
  assert.ok(html.includes('id="reading-size-toggle"') && html.includes('aria-pressed="false"'), 'Shortcuts pop-up must expose opt-in reading size toggle off by default');
  assert.ok(css.includes('html.read-lg{'), 'app.css must scope larger reading size strictly to html.read-lg');
  assert.ok(!html.includes('<html lang="en" class="read-lg"'), 'Default html must not activate read-lg');
});

// =============================================================================
// 6A: Direct-link CLS <= 0.1 across all 9 views at 1440x900 (headless Chrome)
// =============================================================================
test('Package 6A: direct links achieve CLS <= 0.1 across all 9 views at 1440x900', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chrome binary available');
    return;
  }
  const MIME = {
    '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm', '.bin': 'application/octet-stream',
    '.svg': 'image/svg+xml', '.woff2': 'font/woff2',
  };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.searchParams.has('log')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(u.searchParams.get('log') === 'status' ? '{"rooms":{}}' : '{"events":[],"sessions":[],"human_totals":{},"agent_totals":{},"totals":{}}');
      return;
    }
    let p = u.pathname === '/' ? '/index.html' : u.pathname;
    let fp = path.join(PUB, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      const alt = path.join(PUB, 'data', p.replace(/^\/+/, ''));
      if (fs.existsSync(alt) && !fs.statSync(alt).isDirectory()) fp = alt;
    }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('not found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-pkg06-cls-'));
  const proc = spawn(chromeBin, ['--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--remote-debugging-port=0', `--user-data-dir=${tmpDir}`, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'] });
  const wsUrl = await new Promise((res, rej) => {
    let buf = '';
    proc.stderr.on('data', (d) => { buf += d.toString(); const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/); if (m) res(m[1]); });
    setTimeout(() => rej(new Error('Chrome launch timeout')), 10000);
  });
  const cdpPort = Number(new URL(wsUrl).port);

  try {
    const routes = [
      ['Journal', '#journal'], ['Control', '#control'], ['Telemetry', '#telemetry'],
      ['Graph', '#graph'], ['Lab sweep', '#lab/sweep'], ['Lab zeta', '#lab/zeta'],
      ['OS', '#os'], ['Silicon', '#soc'], ['Index', ''],
    ];
    for (const [label, hash] of routes) {
      const created = await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json());
      const ws = new WebSocket(created.webSocketDebuggerUrl);
      await new Promise((res, rej) => { ws.addEventListener('open', res, { once: true }); ws.addEventListener('error', rej, { once: true }); });
      let nextId = 1;
      const pending = new Map();
      ws.addEventListener('message', (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (msg.id && pending.has(msg.id)) { const p = pending.get(msg.id); pending.delete(msg.id); msg.error ? p.rej(new Error(msg.error.message)) : p.res(msg.result); }
      });
      const send = (method, params = {}) => new Promise((res, rej) => { const id = nextId++; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
      try {
        await send('Page.enable');
        await send('Runtime.enable');
        await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
        await send('Page.addScriptToEvaluateOnNewDocument', {
          source: `window.__cls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch {}`,
        });
        await send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
        await new Promise((r) => setTimeout(r, 1700));
        const r = await send('Runtime.evaluate', { expression: 'Number(window.__cls.toFixed(4))', returnByValue: true });
        const cls = Number(r.result?.value ?? 1);
        assert.ok(cls <= 0.1, `${label} (${hash || '/'}) CLS=${cls} exceeds target 0.10`);
      } finally {
        try { ws.close(); } catch {}
        await fetch(`http://127.0.0.1:${cdpPort}/json/close/${created.id}`).catch(() => {});
      }
    }
  } finally {
    try { proc.kill('SIGTERM'); } catch {}
    await new Promise((r) => setTimeout(r, 150));
    fs.rmSync(tmpDir, { recursive: true, force: true });
    srv.close();
  }
});
