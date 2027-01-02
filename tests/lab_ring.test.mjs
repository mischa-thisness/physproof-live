import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { createRuns, parseWatch } from '../public/watch_feed.js';
import { INTEGRITY_SENTENCE, MERGERS, PASS_MARKS, summarizeRingRuns } from '../public/lab_ring.js';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const mkLine = (kind, body) => `[WATCH|ring|${kind}] ${JSON.stringify({ v: 1, ...body })}`;

function buildMaxPayloads(nowSec) {
  const planted = Array.from({ length: 40 }, (_, i) => {
    const truth = Number((0.7 + (i % 7) * 0.1).toFixed(2));
    const miss = i % 10 === 9;
    const mid = Number((truth + (miss ? 0.42 : ((i % 5) - 2) * 0.05)).toFixed(2));
    return [truth, Number((mid - 0.28).toFixed(2)), mid, Number((mid + 0.28).toFixed(2))];
  });
  const noGrowth = Array.from({ length: 40 }, (_, i) => {
    const falsePos = i === 13 || i === 31;
    const mid = Number((falsePos ? 0.36 : ((i % 5) - 2) * 0.06).toFixed(2));
    return [261 + i, Number((mid - 0.27).toFixed(2)), mid, Number((mid + 0.27).toFixed(2))];
  });
  const plantState = mkLine('state', {
    run: 'ring-plant-01',
    n: 42,
    t: nowSec - 15,
    plan: '1a2b3c4',
    part: 'planted signals',
    done: 300,
    of: 300,
    num: {
      planted: 300,
      held_truth: 271,
      expected_held: 270,
      no_growth_done: 300,
      false_grow_95: 14,
      accept_rate: 0.64,
      rate_per_min: 12.4,
    },
    series: { planted, no_growth: noGrowth },
    note: 'calibration batch',
  });

  const evArea = Array.from({ length: 27 }, (_, i) => [
    i + 1,
    Number((110.5 + i * 5.2).toFixed(1)),
    Number((185.4 + i * 8.1).toFixed(1)),
    Number((187.0 + i * 8.0).toFixed(1)),
  ]);
  const evG = Array.from({ length: 27 }, (_, i) => {
    const mid = Number((0.92 + ((i % 5) - 2) * 0.04).toFixed(2));
    return [i + 1, Number((mid - 0.22).toFixed(2)), mid, Number((mid + 0.22).toFixed(2))];
  });
  const eventState = mkLine('state', {
    run: 'ring-event-27',
    n: 27,
    t: nowSec - 10,
    plan: '1a2b3c4',
    part: 'merger boxes',
    done: 27,
    of: 27,
    num: {
      opened: 27,
      g_all_lo: 0.84,
      g_all: 0.97,
      g_all_hi: 1.11,
      g_no_loud_lo: 0.79,
      g_no_loud: 0.95,
      g_no_loud_hi: 1.13,
      g_no_cal_lo: 0.83,
      g_no_cal: 0.96,
      g_no_cal_hi: 1.1,
      accept_rate: 0.61,
      rate_per_min: 4.8,
    },
    series: { ev_area: evArea, ev_g: evG },
  });

  const echoWave = Array.from({ length: 64 }, (_, i) => {
    const tMs = Number((i * 2.0).toFixed(1));
    const amp = Number((Math.exp(-tMs / 18) * Math.cos(tMs * 0.35)).toFixed(3));
    return [tMs, amp];
  });
  const echoNoise = Array.from({ length: 24 }, (_, i) => [
    Number((0.25 + i * 0.2).toFixed(2)),
    Math.max(1, Math.round(120 * Math.exp(-((i - 8) ** 2) / 28))),
  ]);
  const evEcho = Array.from({ length: 27 }, (_, i) => [
    i + 1,
    Number((0.055 + (i % 6) * 0.015).toFixed(3)),
    Number((0.12 + (i % 7) * 0.11).toFixed(2)),
    Number((0.72 + (i % 5) * 0.05).toFixed(2)),
  ]);
  const echoState = mkLine('state', {
    run: 'ring-echo-27',
    n: 27,
    t: nowSec - 5,
    plan: '1a2b3c4',
    part: 'echo search',
    done: 27,
    of: 27,
    num: {
      echo_event: 'GW250114',
      echo_t_ms: 89.6,
      echo_ev_stat: 1.42,
      echo_p: 0.31,
      echo_r95: 0.059,
      echo_g_min: 0.9,
      noise_stretches: 1000,
      noise_below_05: 48,
      accept_rate: 0.98,
      rate_per_min: 85.0,
    },
    series: { echo_wave: echoWave, echo_noise: echoNoise, ev_echo: evEcho },
  });

  return { plantState, eventState, echoState };
}

test('#lab/ring: static rules, zero Wasm core, CSP, zero green, and zero forbidden wording', () => {
  for (const cold of ['index.html', 'app.js']) {
    assert.ok(!/lab_ring|watch_feed/.test(text(cold)), `${cold} must not cold-load lab_ring or watch_feed`);
  }
  const labRow = text('lab.js').match(/key: 'ring'[\s\S]*?\] \},/)?.[0] || '';
  assert.ok(labRow.includes("key: 'ring', core: false"), 'lab.js must register ring with core: false');
  assert.match(labRow, /no Lean proof covers it/);

  const pageJs = text('lab_ring.js');
  const tipsJs = text('ring_tips.js');
  const css = text('lab_ring.css');
  const feedJs = text('watch_feed.js');

  // One clock calls a silent run silent. It asks nobody: the page itself never fetches, and the reader has no clock.
  assert.equal(pageJs.split('setInterval(').length - 1, 1, 'lab_ring.js has exactly one clock');
  assert.ok(!/\bfetch\(|WebSocket\(/.test(pageJs), 'lab_ring.js asks no server');
  assert.ok(!/setInterval/.test(tipsJs + feedJs), 'no polling');

  for (const [name, src] of [['lab_ring.js', pageJs], ['ring_tips.js', tipsJs], ['watch_feed.js', feedJs]]) {
    assert.ok(!/\.style\b|innerHTML|outerHTML|\beval\(/.test(src), `${name}: strict CSP`);
    assert.ok(!/^import /m.test(src), `${name}: no static top-level import`);
  }
  assert.ok(css.includes('@layer views') && css.includes('#000000'), 'lab_ring.css uses @layer views and OLED #000000');
  assert.ok(!/@keyframes|gradient|var\(--pure\)|#34d399|c-pure/i.test(css), 'lab_ring.css has zero animations, gradients, or green');
  assert.ok(!/c-pure|var\(--pure\)|#34d399/.test(pageJs), 'lab_ring.js never assigns green classes or colors');

  const ringCardSlice = text('lab_cards.js').match(/\n  ring: \[[\s\S]*?\n  \}\],/)?.[0] || '';
  const ringFigSlice = text('lab_figs.js').match(/\n  ring: \{[\s\S]*?\n  \},/)?.[0] || '';
  assert.ok(ringCardSlice && ringFigSlice, 'ring entries present in lab_cards.js and lab_figs.js');

  const forbidden = /\b(first|passed|proved|proves|confirms|confirmed|refuted|ruled out|novel|breakthrough|revolutionary|new physics|verdict)\b|proves the area theorem|confirms Hawking|black holes are made of bits|no echoes exist|quantum gravity ruled out|✓|✔|✅|—|PP-\d/i;
  for (const [label, src] of [
    ['lab_ring.js', pageJs],
    ['ring_tips.js', tipsJs],
    ['lab_ring.css', css],
    ['lab.js ring row', labRow],
    ['lab_cards.js ring', ringCardSlice],
    ['lab_figs.js ring', ringFigSlice],
  ]) {
    const hit = forbidden.exec(src);
    assert.equal(hit, null, `${label} must not contain forbidden text: matched "${hit?.[0]}"`);
  }
});

test('#lab/ring: fixed 27-merger order, flags, fixed pass marks, and max state payloads <= 2,800 chars', () => {
  assert.equal(MERGERS.length, 27);
  assert.equal(MERGERS[0].name, 'GW200224');
  assert.equal(MERGERS[0].snr, 20.0);
  assert.equal(MERGERS[26].name, 'GW250114');
  assert.equal(MERGERS[26].snr, 78.6);
  for (let i = 1; i < MERGERS.length; i += 1) {
    assert.equal(MERGERS[i].idx, i + 1);
    assert.ok(MERGERS[i].snr >= MERGERS[i - 1].snr, `non-decreasing SNR at #${i + 1}`);
  }
  const byName = new Map(MERGERS.map((m) => [m.name, m]));
  assert.equal(byName.get('GW230814').oneDetector, true);
  assert.equal(byName.get('GW250701_231746').oneDetector, true);
  assert.equal(byName.get('GW250701_231746').idx, 12);
  assert.equal(byName.get('GW190521_074359').idx, 14);
  assert.equal(byName.get('GW190521_074359').snr, 25.9);
  assert.equal(byName.get('GW250207').calNote, true);
  assert.equal(byName.get('GW150914').lookedAtBefore, true);
  assert.equal(byName.get('GW250114').lookedAtBefore, true);

  assert.equal(INTEGRITY_SENTENCE, 'Numbers here come from runs that are still going. Nobody may change a pass mark because of them.');
  assert.deepEqual(PASS_MARKS.map((m) => m.code), ['R1', 'R2', 'R3', 'R4', 'R5', 'E1', 'E2', 'E3']);

  const now = 1798902000;
  const { plantState, eventState, echoState } = buildMaxPayloads(now);
  for (const [name, raw] of [['ring-plant', plantState], ['ring-event', eventState], ['ring-echo', echoState]]) {
    assert.ok(raw.length < 3500, `${name} (${raw.length} chars) must stay strictly under 3,500 chars`);
    assert.ok(raw.length <= 2800, `${name} (${raw.length} chars) must stay <= 2,800 chars`);
    const parsed = parseWatch(raw);
    assert.ok(parsed, `${name} must parse cleanly via watch_feed.js parseWatch()`);
  }

  const runs = createRuns();
  for (const raw of [plantState, eventState, echoState]) runs.add(parseWatch(raw));
  const sum = summarizeRingRuns(runs, now);
  assert.equal(sum.hasRuns, true);
  assert.equal(sum.plan, '1a2b3c4');
  assert.equal(sum.standingText, 'RUNNING · UNFINISHED');
  assert.equal(sum.openedCount, 27);
  assert.deepEqual(sum.combined.all, [0.84, 0.97, 1.11]);
  assert.deepEqual(sum.combined.noLoud, [0.79, 0.95, 1.13]);
  assert.deepEqual(sum.combined.noCal, [0.83, 0.96, 1.1]);
  assert.equal(sum.planted.heldTruth, 271);
  assert.equal(sum.planted.total, 300);
  assert.equal(sum.planted.expectedHeld, 270);
  assert.equal(sum.noGrowth.falseGrow95, 14);
  assert.equal(sum.noGrowth.total, 300);
  assert.equal(sum.echo.wave.length, 64);
  assert.equal(sum.echo.noise.length, 24);
  assert.equal(sum.echo.perEvent.length, 27);
  assert.equal(sum.echo.tMs, 89.6);
  assert.equal(sum.echo.r95, 0.059);
  assert.equal(sum.runRows.length, 3);

  // Numbers made under another plan stay out of the panels; their run stays in the list with its own plan.
  const mixed = createRuns();
  mixed.add(parseWatch(eventState.replace('"1a2b3c4"', '"0dd91a0"').replace(`"t":${now - 15}`, `"t":${now - 5000}`)));
  mixed.add(parseWatch(mkLine('tick', { run: 'ring-event-09', n: 1, t: now - 5, plan: '1a2b3c4', part: 'first box', done: 0, of: 27 })));
  const apart = summarizeRingRuns(mixed, now);
  assert.equal(apart.runRows.length, 2);
  assert.equal(apart.plan, '1a2b3c4');
  assert.equal(apart.openedCount, 0, 'boxes opened under an older plan must not look opened under the new one');
  assert.equal(apart.combined.all, null);
});

test('#lab/ring in Chrome: all 4 live states (no run, running, 10-min silence, run ended) at desktop and phone', { timeout: 120_000 }, async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const runningEvents = [
    {
      text: mkLine('state', {
        run: 'ring-plant-01',
        n: 14,
        t: nowSec - 25,
        plan: '1a2b3c4',
        part: 'planted signals',
        done: 141,
        of: 300,
        num: {
          planted: 141,
          held_truth: 127,
          expected_held: 127,
          no_growth_done: 120,
          false_grow_95: 5,
          accept_rate: 0.62,
          rate_per_min: 11.5,
        },
        series: {
          planted: [
            [1.0, 0.72, 0.98, 1.24],
            [0.85, 0.54, 0.88, 1.18],
            [1.1, 1.18, 1.44, 1.7],
            [0.95, 0.68, 0.93, 1.19],
          ],
          no_growth: [
            [1, -0.28, -0.02, 0.24],
            [2, -0.31, 0.05, 0.32],
            [3, 0.08, 0.34, 0.61],
          ],
        },
      }),
    },
    {
      text: mkLine('state', {
        run: 'ring-event-03',
        n: 3,
        t: nowSec - 18,
        plan: '1a2b3c4',
        part: 'merger boxes',
        done: 3,
        of: 27,
        num: {
          opened: 3,
          g_all_lo: 0.78,
          g_all: 0.96,
          g_all_hi: 1.14,
          g_no_loud_lo: 0.71,
          g_no_loud: 0.93,
          g_no_loud_hi: 1.16,
          g_no_cal_lo: 0.76,
          g_no_cal: 0.95,
          g_no_cal_hi: 1.15,
          accept_rate: 0.59,
          rate_per_min: 4.2,
        },
        series: {
          ev_area: [
            [1, 112.4, 184.6, 188.0],
            [15, 160.2, 268.5, 264.0],
            [27, 240.0, 392.4, 396.0],
          ],
          ev_g: [
            [1, 0.58, 0.95, 1.32],
            [15, 0.74, 1.04, 1.34],
            [27, 0.84, 0.98, 1.12],
          ],
        },
      }),
    },
    {
      text: mkLine('state', {
        run: 'ring-echo-01',
        n: 5,
        t: nowSec - 10,
        plan: '1a2b3c4',
        part: 'echo search',
        done: 3,
        of: 27,
        num: {
          echo_event: 'GW250114',
          echo_t_ms: 89.6,
          echo_ev_stat: 1.42,
          echo_p: 0.31,
          echo_r95: 0.059,
          echo_g_min: 0.9,
          accept_rate: 0.97,
          rate_per_min: 74.0,
        },
        series: {
          echo_wave: Array.from({ length: 48 }, (_, i) => [Number((i * 2.5).toFixed(1)), Number((Math.exp(-i / 10) * Math.cos(i * 0.7)).toFixed(3))]),
          echo_noise: [[0.4, 28], [0.8, 94], [1.2, 162], [1.6, 134], [2.0, 66], [2.4, 22]],
          ev_echo: [[1, 0.14, 0.48, 0.62], [15, 0.088, 0.27, 0.77], [27, 0.059, 0.31, 0.9]],
        },
      }),
    },
  ];

  const silentEvents = [
    {
      text: mkLine('tick', {
        run: 'ring-plant-02',
        n: 7,
        t: nowSec - 900,
        plan: '1a2b3c4',
        part: 'planted signals',
        done: 60,
        of: 300,
        num: { planted: 60, held_truth: 54, expected_held: 54, accept_rate: 0.61, rate_per_min: 9.2 },
      }),
    },
  ];

  const endedEvents = [
    {
      text: mkLine('state', {
        run: 'ring-plant-03',
        n: 10,
        t: nowSec - 120,
        plan: '9f8e7d6',
        part: 'planted signals',
        done: 300,
        of: 300,
        num: { planted: 300, held_truth: 270, expected_held: 270, no_growth_done: 300, false_grow_95: 12, accept_rate: 0.63, rate_per_min: 10.4 },
        series: { planted: [[1.0, 0.78, 1.01, 1.24]], no_growth: [[1, -0.22, 0.01, 0.23]] },
      }),
    },
    {
      text: mkLine('end', {
        run: 'ring-plant-03',
        n: 11,
        t: nowSec - 110,
        plan: '9f8e7d6',
        part: 'end',
        done: 300,
        of: 300,
        status: 'done',
      }),
    },
  ];

  let activeFeedEvents = [];
  const { srv: staticSrv, port: staticPort } = await startStaticServer();
  t.after(() => closeServer(staticSrv));

  // Lightweight proxy delegating static files to startStaticServer while serving dynamic ?log=live events for each state.
  const http = await import('node:http');
  const proxySrv = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.searchParams.get('log') === 'live') {
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ events: activeFeedEvents, has_more_before: false }));
      return;
    }
    const upstream = await fetch(`http://127.0.0.1:${staticPort}${req.url}`);
    res.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream' });
    res.end(Buffer.from(await upstream.arrayBuffer()));
  });
  await new Promise((resolve) => proxySrv.listen(0, '127.0.0.1', resolve));
  const proxyPort = proxySrv.address().port;
  t.after(() => closeServer(proxySrv));

  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  async function inspectState(events, { width, height, mobile, testFilters = false }) {
    activeFeedEvents = events;
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    try {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
      await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
          window.problems = [];
          addEventListener('error', (e) => problems.push(String(e.message)));
          addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
          addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));
          const origErr = console.error;
          console.error = (...a) => { problems.push(a.join(' ')); origErr(...a); };`,
      });
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${proxyPort}/#lab/ring` });
      const ready = await cdp.evalJs(`(async () => {
        for (let i = 0; i < 400; i++) {
          const css = document.getElementById('lab_ring-css-link');
          // There is no socket here, so the page says "connecting again" once; that change is not the one this test counts.
          if (document.getElementById('rg-plan')?.parentNode?.textContent.includes('connecting again') && css?.sheet && document.fonts.status === 'loaded') {
            await new Promise((r) => setTimeout(r, 120));
            return true;
          }
          await new Promise((r) => setTimeout(r, 25));
        }
        return false;
      })()`);
      assert.equal(ready, true, `page mounted at ${width}x${height}`);
      return await cdp.evalJs(`(async () => {
        const root = document.querySelector('.rg-root');
        const view = document.getElementById('lab-view');
        const all = (s) => [...root.querySelectorAll(s)];
        const banner = document.getElementById('rg-banner');
        let filterCounts = null;
        if (${Boolean(testFilters)}) {
          const visible = () => document.querySelectorAll('.rg-ev-row:not([hidden])').length;
          document.getElementById('rg-filter-open').click();
          const openOnly = visible();
          document.getElementById('rg-filter-closed').click();
          const closedOnly = visible();
          document.getElementById('rg-filter-all').click();
          const backAll = visible();
          filterCounts = [openOnly, closedOnly, backAll];
        }
        let changes = 0;
        const obs = new MutationObserver((m) => (changes += m.length));
        obs.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
        await new Promise((r) => setTimeout(r, 350));
        obs.disconnect();
        const txt = root.textContent;
        const outsideSvg = all('svg text').filter((n) => {
          const a = n.getBoundingClientRect();
          const b = n.ownerSVGElement.getBoundingClientRect();
          return a.width > 0 && (a.left < b.left - 1 || a.right > b.right + 1 || a.bottom > b.bottom + 2);
        }).map((n) => n.textContent);
        return {
          bannerVisible: banner.offsetHeight > 0 && !banner.closest('details'),
          unfinished: document.getElementById('rg-unfinished').textContent,
          standing: document.getElementById('rg-standing').textContent,
          plan: document.getElementById('rg-plan').textContent,
          integrity: document.getElementById('rg-integrity').textContent,
          markCount: document.querySelectorAll('#rg-marks .rg-mark').length,
          closedBoxes: document.querySelectorAll('.rg-ev-row[data-state="closed"]').length,
          openBoxes: document.querySelectorAll('.rg-ev-row[data-state="open"]').length,
          filterCounts,
          combAll: document.getElementById('rg-comb-all').textContent,
          combNoLoud: document.getElementById('rg-comb-no-loud').textContent,
          combNoCal: document.getElementById('rg-comb-no-cal').textContent,
          plantedCounter: document.getElementById('rg-planted-counter').textContent,
          noGrowthCounter: document.getElementById('rg-nogrowth-counter').textContent,
          plantedSegs: document.querySelectorAll('#rg-planted-svg line.rg-seg-hold, #rg-planted-svg line.rg-seg-miss').length,
          echoWavePts: document.querySelector('#rg-echo-wave-svg polyline.rg-wave')?.getAttribute('points')?.split(' ').length || 0,
          echoNoiseBars: document.querySelectorAll('#rg-echo-noise-svg rect.rg-bar-noise').length,
          echoTableRows: document.querySelectorAll('#rg-echo-table tbody tr').length,
          runRows: document.querySelectorAll('#rg-runs-list .rg-run-row').length,
          flags: {
            oneDet: document.getElementById('rg-ev-25').textContent.includes('ONE DETECTOR'),
            calNote: document.getElementById('rg-ev-26').textContent.includes('CALIBRATION NOTE'),
            gw150914: document.getElementById('rg-ev-15').textContent.includes('LOOKED AT BEFORE'),
            gw250114: document.getElementById('rg-ev-27').textContent.includes('LOOKED AT BEFORE'),
          },
          hasTickOrPass: /[✓✔✅]|\\bpassed\\b|\\bproved\\b/i.test(txt),
          overflow: view.scrollWidth - view.clientWidth,
          docOverflow: document.documentElement.scrollWidth - innerWidth,
          clipped: all(':is(p,li,td,th,dt,dd,button,a,h3,h4)').filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent.slice(0, 40)),
          outsideSvg,
          bare: all(':is(button,a,input,.lk-fact,.rg-mark,.rg-comb-card,.rg-ev-row)').filter((n) => !n.closest('[data-tip]')?.dataset.tip.includes('\\x1e')).length,
          changes,
          problems: window.problems,
        };
      })()`);
    } finally {
      await cdp.close();
    }
  }

  // (a) No run yet
  const sNoRun = await inspectState([], { width: 1440, height: 900, mobile: false });
  assert.equal(sNoRun.bannerVisible, true);
  assert.equal(sNoRun.unfinished, 'UNFINISHED');
  assert.equal(sNoRun.standing, 'No run yet.');
  assert.equal(sNoRun.plan, 'Plan commit: No run yet.');
  assert.equal(sNoRun.integrity, INTEGRITY_SENTENCE);
  assert.equal(sNoRun.markCount, 8);
  assert.equal(sNoRun.closedBoxes, 27);
  assert.equal(sNoRun.openBoxes, 0);
  assert.deepEqual(sNoRun.flags, { oneDet: true, calNote: true, gw150914: true, gw250114: true });
  assert.equal(sNoRun.hasTickOrPass, false);
  assert.deepEqual([sNoRun.overflow, sNoRun.docOverflow, sNoRun.clipped, sNoRun.outsideSvg, sNoRun.bare, sNoRun.changes, sNoRun.problems], [0, 0, [], [], 0, 0, []]);

  // (b) Run going — desktop 1440x900 AND mobile 390x844
  for (const vp of [{ width: 1440, height: 900, mobile: false, testFilters: true }, { width: 390, height: 844, mobile: true, testFilters: false }]) {
    const sRun = await inspectState(runningEvents, vp);
    assert.equal(sRun.bannerVisible, true);
    assert.equal(sRun.unfinished, 'UNFINISHED');
    assert.equal(sRun.standing, 'RUNNING · UNFINISHED');
    assert.equal(sRun.plan, 'Plan commit: 1a2b3c4');
    assert.equal(sRun.openBoxes, 3);
    assert.equal(sRun.closedBoxes, 24);
    if (vp.testFilters) assert.deepEqual(sRun.filterCounts, [3, 24, 27]);
    assert.equal(sRun.combAll, 'g = 0.96 [0.78, 1.14]');
    assert.equal(sRun.combNoLoud, 'g = 0.93 [0.71, 1.16]');
    assert.equal(sRun.combNoCal, 'g = 0.95 [0.76, 1.15]');
    assert.equal(sRun.plantedCounter, 'the range held the truth in 127 of 141, expected about 127');
    assert.equal(sRun.plantedSegs, 4);
    assert.match(sRun.noGrowthCounter, /false growth at 95%: 5 of 120/);
    assert.equal(sRun.echoWavePts, 48);
    assert.equal(sRun.echoNoiseBars, 6);
    assert.equal(sRun.echoTableRows, 3);
    assert.equal(sRun.runRows, 3);
    assert.equal(sRun.hasTickOrPass, false);
    assert.deepEqual([sRun.overflow, sRun.docOverflow, sRun.clipped, sRun.outsideSvg, sRun.bare, sRun.changes, sRun.problems], [0, 0, [], [], 0, 0, []]);
  }

  // (c) Signal lost for ten minutes
  const sSilent = await inspectState(silentEvents, { width: 1440, height: 900, mobile: false });
  assert.equal(sSilent.standing, 'NO SIGNAL FOR 10 MINUTES');
  assert.equal(sSilent.unfinished, 'UNFINISHED');
  assert.equal(sSilent.hasTickOrPass, false);
  assert.deepEqual([sSilent.overflow, sSilent.problems], [0, []]);

  // (d) Run ended
  const sEnded = await inspectState(endedEvents, { width: 1440, height: 900, mobile: false });
  assert.equal(sEnded.standing, 'RUN ENDED · NOT JUDGED HERE');
  assert.equal(sEnded.plan, 'Plan commit: 9f8e7d6');
  assert.equal(sEnded.unfinished, 'UNFINISHED');
  assert.equal(sEnded.hasTickOrPass, false);
  assert.deepEqual([sEnded.overflow, sEnded.problems], [0, []]);

  // (e) Injected followWatch lifecycle (setPaused & destroy) in real DOM
  const cdpLife = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${proxyPort}/`);
  try {
    const life = await cdpLife.evalJs(`(async () => {
      const mod = await import('/lab_ring.js');
      const wf = await import('/watch_feed.js');
      const host = document.createElement('div');
      document.body.append(host);
      let starts = 0, stops = 0;
      const runs = wf.createRuns();
      const ctrl = await mod.mountLabPanel(host, {
        runs,
        followWatch(job, onChange, { onLink }) {
          starts += 1;
          onLink('connected');
          return () => { stops += 1; };
        },
      });
      ctrl.setPaused(true);
      ctrl.setPaused(true);
      const afterPause = [starts, stops];
      ctrl.setPaused(false);
      const afterResume = [starts, stops];
      ctrl.destroy();
      const afterDestroy = [starts, stops];
      // A run that falls silent is called silent although no new line comes.
      let clock = 1_798_902_000;
      const quiet = wf.createRuns();
      quiet.add(wf.parseWatch('[WATCH|ring|tick] ' + JSON.stringify({ v: 1, run: 'ring-quiet-01', n: 1, t: clock - 5, plan: '1a2b3c4', part: 'boxes', done: 1, of: 27 })));
      const host2 = document.createElement('div');
      document.body.append(host2);
      const ctrl2 = await mod.mountLabPanel(host2, { runs: quiet, autoConnect: false, now: () => clock, clockEveryMs: 20 });
      const said = [host2.querySelector('#rg-standing').textContent];
      clock += 700;
      await new Promise((r) => setTimeout(r, 200));
      said.push(host2.querySelector('#rg-standing').textContent);
      ctrl2.destroy();
      host2.remove();
      host.remove();
      return { afterPause, afterResume, afterDestroy, said };
    })()`);
    assert.deepEqual(life.afterPause, [1, 1]);
    assert.deepEqual(life.afterResume, [2, 1]);
    assert.deepEqual(life.afterDestroy, [2, 2]);
    assert.deepEqual(life.said, ['RUNNING · UNFINISHED', 'NO SIGNAL FOR 10 MINUTES']);
  } finally {
    await cdpLife.close();
  }
});
