import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createPlain } from '../public/engine_plain.js';
import { summarizeEngineR7 } from '../public/engine_r7.js';
import * as W from '../public/engine_witness.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readBuf = (rel) => fs.readFileSync(path.join(ROOT, rel));

/** Independent exact two-sided binomial McNemar p-value for discordant pair counts (b, c). */
function exactMcNemarTwoSided(b, c) {
  const n = b + c;
  if (n === 0) return 1;
  const k = Math.min(b, c);
  let comb = 1;
  let sum = 1;
  for (let i = 1; i <= k; i++) {
    comb = (comb * (n - i + 1)) / i;
    sum += comb;
  }
  return Math.min(1, (2 * sum) / 2 ** n);
}

test('public/data/engine-r7.json: schema, epistemic labels, exact partition, independent McNemar p, and zero PII/forbidden text', () => {
  const raw = readText('public/data/engine-r7.json');
  const doc = JSON.parse(raw);

  assert.equal(doc.schema, 'physproof-engine-r7/v1');
  assert.equal(doc.kernel_authority, 0);
  assert.equal(doc.epistemic_label, 'computed_not_proved');
  assert.match(doc.sources.funnel_sha256, /^[0-9a-f]{64}$/);
  assert.match(doc.sources.paired_sha256, /^[0-9a-f]{64}$/);

  const f = doc.refute_funnel;
  assert.equal(f.controls_counted_apart, true);
  assert.equal(f.unmapped_events, 0);
  assert.equal(f.project_events + f.control_events, f.total_events);
  assert.equal(f.total_events, 341);
  assert.equal(f.project_events, 333);
  assert.equal(f.control_events, 8);
  assert.equal(f.examples.length, 6);

  const p = doc.prove_paired;
  assert.equal(p.n_goals, 20);
  assert.equal(p.aborted_runs, 0);
  assert.equal(p.isolation_violations, 0);
  assert.equal(p.zero_axiom_goals + p.standard_goals, p.n_goals);
  assert.equal(p.paired_final.both + p.paired_final.engine_only + p.paired_final.baseline_only + p.paired_final.neither, p.n_goals);
  assert.equal(p.paired_r1.both + p.paired_r1.engine_only + p.paired_r1.baseline_only + p.paired_r1.neither, p.n_goals);

  // Independent exact McNemar two-sided p verification
  assert.equal(exactMcNemarTwoSided(5, 1), 0.21875);
  assert.equal(exactMcNemarTwoSided(2, 3), 1.0);
  assert.equal(p.paired_final.mcnemar_p, exactMcNemarTwoSided(p.paired_final.engine_only, p.paired_final.baseline_only));
  assert.equal(p.paired_r1.mcnemar_p, exactMcNemarTwoSided(p.paired_r1.engine_only, p.paired_r1.baseline_only));
  assert.equal(p.verdict, 'INCONCLUSIVE_NO_SIGNIFICANT_GAIN');

  // Zero PII, local paths, lane codes, or forbidden milestone hype
  assert.doesNotMatch(raw, /\/home\/|\/Users\/|[A-Z]:\\Users\\|ENGINE-1|ENGINE-3|MAP-9|revolutionary|@[a-z]+\.(com|us|org)/i);
});

test('summarizeEngineR7: positive parse and fail-closed rejection on corrupted/incomplete inputs', () => {
  const doc = JSON.parse(readText('public/data/engine-r7.json'));
  const ok = summarizeEngineR7(doc);
  assert.ok(ok, 'valid engine-r7.json must pass summarizeEngineR7');
  assert.equal(ok.authority, 0);
  assert.equal(ok.funnel.total, undefined);
  assert.equal(ok.funnel.total_events, 341);
  assert.equal(ok.paired.n, 20);
  assert.equal(ok.paired.final.mcnemar_p, 0.21875);

  const badCases = [
    ['null', null],
    ['wrong schema', { ...structuredClone(doc), schema: 'other/v1' }],
    ['nonzero authority', { ...structuredClone(doc), kernel_authority: 1 }],
    ['wrong epistemic label', { ...structuredClone(doc), epistemic_label: 'proved' }],
    ['controls mixed', (() => { const d = structuredClone(doc); d.refute_funnel.controls_counted_apart = false; return d; })()],
    ['unmapped events > 0', (() => { const d = structuredClone(doc); d.refute_funnel.unmapped_events = 1; return d; })()],
    ['broken event partition', (() => { const d = structuredClone(doc); d.refute_funnel.total_events += 1; return d; })()],
    ['missing example', (() => { const d = structuredClone(doc); d.refute_funnel.examples.pop(); return d; })()],
    ['missing Q-tag', (() => { const d = structuredClone(doc); delete d.refute_funnel.q_tags.Q4; return d; })()],
    ['broken contingency sum', (() => { const d = structuredClone(doc); d.prove_paired.paired_final.both += 1; return d; })()],
    ['mcnemar_p > 1', (() => { const d = structuredClone(doc); d.prove_paired.paired_final.mcnemar_p = 1.2; return d; })()],
    ['missing difficulty', (() => { const d = structuredClone(doc); delete d.prove_paired.by_difficulty.frontier; return d; })()],
    ['negative wall time', (() => { const d = structuredClone(doc); d.prove_paired.frozen.lean_wall_s = -1; return d; })()],
    ['missing verdict', (() => { const d = structuredClone(doc); d.prove_paired.verdict = ''; return d; })()],
  ];
  for (const [label, sample] of badCases) {
    assert.equal(summarizeEngineR7(sample), null, `must fail closed on: ${label}`);
  }
});

test('public/engine_r7.js: strict CSP (zero inline styles / innerHTML) and zero hardcoded dataset figures', () => {
  const src = readText('public/engine_r7.js');
  assert.doesNotMatch(src, /\sstyle\s*=\s*["'`]|\.style\.|innerHTML\s*=/i);
  assert.doesNotMatch(src, /ENGINE-1|ENGINE-3|MAP-9|\/home\/|\/Users\//);
  for (const figure of ['341', '333', '223083', '178801', '335.5', '121.13', '0.21875', '0.8015', '0.361']) {
    assert.equal(src.includes(figure), false, `engine_r7.js must not hardcode ${figure}`);
  }
});

test('plain words for Round 7 panels render cleanly with and without state.r7', () => {
  const h = (_tag, _attrs, ...kids) => kids.flat(Infinity).filter((k) => k != null && k !== false).join('');
  const root = { classList: { toggle() {} } };
  const btn = (...args) => Object.assign(Object(h(...args)), { setAttribute() {} });
  const make = (state) => createPlain({ h: (t, ...r) => (t === 'button' ? btn(t, ...r) : h(t, ...r)), state, W, root });

  const r7 = summarizeEngineR7(JSON.parse(readText('public/data/engine-r7.json')));
  for (const state of [{}, { r7: null }, { r7 }]) {
    const p = make(state);
    for (const key of ['eng.r7.funnel', 'eng.r7.paired']) {
      const txt = String(p.say(key) ?? '');
      assert.ok(txt.length > 20, `${key} should return plain words`);
      assert.doesNotMatch(txt, /undefined|NaN|null/, `${key} with state=${JSON.stringify(Boolean(state.r7))}`);
    }
  }
  assert.ok(make({ r7 }).say('eng.r7.funnel').includes('5 sent back by critics'));
  assert.ok(make({ r7 }).say('eng.r7.paired').includes('13 vs 9 of 20'));
  assert.ok(make({ r7 }).say('eng.r7.paired').includes('0.219'));
});

test('Headless Chrome at 1440x900 and 390x844: #engine/refute and #engine/prove render all Round 7 figures cleanly', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('no Chrome binary on this host');
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const fixtures = Object.fromEntries(
    ['engine.bin', 'engine-nodes-1.bin', 'engine-nodes-2.bin', 'engine-nodes-3.bin', 'engine-nodes-4.bin'].map((name) => [
      `/${name}`,
      readBuf(`fixtures/${name}`),
    ])
  );
  const { srv, port } = await startStaticServer(fixtures);
  t.after(() => closeServer(srv));

  const doc = JSON.parse(readText('public/data/engine-r7.json'));
  const f = doc.refute_funnel;
  const p = doc.prove_paired;

  const until = async (cdp, what, expr) => {
    for (const end = Date.now() + 20_000; !(await cdp.evalJs(expr)); await new Promise((r) => setTimeout(r, 60))) {
      assert.ok(Date.now() < end, what);
    }
  };

  for (const [width, height, mobile] of [
    [1440, 900, false],
    [390, 844, true],
  ]) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `window.__r7Errors = [];
        addEventListener('error', (e) => window.__r7Errors.push(e.message || String(e.error)));
        addEventListener('unhandledrejection', (e) => window.__r7Errors.push(String(e.reason)));
        const origErr = console.error.bind(console);
        console.error = (...a) => { window.__r7Errors.push(a.map(String).join(' ')); origErr(...a); };`,
    });
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });

    // 1. #engine/refute
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#engine/refute` });
    await until(
      cdp,
      `refute loaded at ${width}px`,
      `document.querySelector('#eg-tab-refute[aria-selected="true"]') && document.querySelector('#engine-view .eg-r7-list')`
    );
    const refuteInfo = await cdp.evalJs(`(() => {
      const text = document.querySelector('#engine-view .eg-stage')?.textContent ?? '';
      const words = [...document.querySelectorAll('#engine-view .eg-say:not(details) p')].filter((e) => e.getClientRects().length);
      return {
        text,
        wide: document.documentElement.scrollWidth > innerWidth,
        smallest: Math.min(...words.map((e) => parseFloat(getComputedStyle(e).fontSize))),
      };
    })()`);
    assert.equal(refuteInfo.wide, false, `refute horizontal overflow at ${width}px`);
    if (mobile) assert.ok(refuteInfo.smallest >= 16, `refute plain words size ${refuteInfo.smallest}px < 16px`);
    for (const expected of [
      'ROUND 7 STATEMENT FUNNEL',
      String(f.drafted),
      String(f.stopped_by_machine),
      String(f.sent_back_by_critic),
      String(f.pin_changed),
      String(f.sent_back_by_blind_reader),
      `${f.proved} / ${f.passed}`,
      `${f.controls_passed}/${f.controls_total}`,
      `${f.project_events} + ${f.control_events} = ${f.total_events}`,
      ...f.examples.map((e) => e.plain_text),
    ]) {
      assert.ok(refuteInfo.text.includes(expected), `refute (${width}px) missing: ${expected}`);
    }

    // 2. #engine/prove
    await cdp.evalJs(`location.hash = '#engine/prove'`);
    await until(
      cdp,
      `prove loaded at ${width}px`,
      `document.querySelector('#eg-tab-prove[aria-selected="true"]') && document.querySelector('#engine-view .eg-r7-cols')`
    );
    const proveInfo = await cdp.evalJs(`(() => {
      const stage = document.querySelector('#engine-view .eg-stage');
      const text = stage?.textContent ?? '';
      const words = [...document.querySelectorAll('#engine-view .eg-say:not(details) p')].filter((e) => e.getClientRects().length);
      const verdictBox = [...stage.querySelectorAll('.eg-pn')].at(-1)?.querySelector('.eg-res');
      return {
        text,
        wide: document.documentElement.scrollWidth > innerWidth,
        smallest: Math.min(...words.map((e) => parseFloat(getComputedStyle(e).fontSize))),
        verdictCls: verdictBox?.className ?? '',
        verdictBoldCls: verdictBox?.querySelector('b')?.className ?? '',
        verdictBoldText: verdictBox?.querySelector('b')?.textContent ?? '',
      };
    })()`);
    assert.equal(proveInfo.wide, false, `prove horizontal overflow at ${width}px`);
    if (mobile) assert.ok(proveInfo.smallest >= 16, `prove plain words size ${proveInfo.smallest}px < 16px`);
    assert.match(proveInfo.verdictCls, /\bwarn\b/, 'inconclusive verdict must be amber warn, never green ok');
    assert.equal(proveInfo.verdictBoldCls, 'eg-a');
    assert.equal(proveInfo.verdictBoldText, 'INCONCLUSIVE — COULD BE CHANCE');

    for (const expected of [
      `BLIND PAIRED TEST (${p.n_goals} UNSEEN GOALS)`,
      `${p.baseline.final_solved}/${p.n_goals}`,
      `${p.frozen.final_solved}/${p.n_goals}`,
      `${p.baseline.cold_r1}/${p.n_goals}`,
      `${p.frozen.cold_r1}/${p.n_goals}`,
      `${p.paired_final.engine_only}–${p.paired_final.baseline_only}`,
      p.paired_final.mcnemar_p.toFixed(3),
      String(p.paired_final.mcnemar_p),
      `${p.paired_r1.engine_only}–${p.paired_r1.baseline_only}`,
      p.baseline.total_tokens.toLocaleString('en-US'),
      p.frozen.total_tokens.toLocaleString('en-US'),
      `${p.baseline.lean_wall_s.toFixed(2)} s`,
      `${p.frozen.lean_wall_s.toFixed(2)} s`,
      `${p.token_ratio.toFixed(4)}×`,
      `${p.wall_ratio.toFixed(3)}×`,
      `${p.aborted_runs} aborted`,
      `${p.standard_goals} held-out targets used standard axioms`,
      `${p.zero_axiom_goals} zero-axiom`,
      '4/5', '5/5', '3/5', '2/5', '0/5', '1/5',
    ]) {
      assert.ok(proveInfo.text.includes(expected), `prove (${width}px) missing: ${expected}`);
    }

    // 3. PLAIN WORDS: OFF hides plain words cleanly
    const visCount = `[...document.querySelectorAll('#engine-view :is(.eg-say, .eg-tell)')].filter((e) => e.getClientRects().length).length`;
    assert.ok((await cdp.evalJs(visCount)) > 3);
    await cdp.evalJs(`document.querySelector('.eg-switch').click()`);
    assert.equal(await cdp.evalJs(visCount), 0, `PLAIN WORDS: OFF must hide plain words at ${width}px`);
    await cdp.evalJs(`document.querySelector('.eg-switch').click()`);
    assert.ok((await cdp.evalJs(visCount)) > 3);

    assert.deepEqual(await cdp.evalJs('window.__r7Errors'), [], `unexpected console/page errors at ${width}px`);
  }

  // 4. Graceful fallback when /data/engine-r7.json fails to load
  const { srv: failSrv, port: failPort } = await startStaticServer({ ...fixtures, '/data/engine-r7.json': null });
  t.after(() => closeServer(failSrv));
  const cdpFail = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdpFail.close());
  await cdpFail.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await cdpFail.send('Page.navigate', { url: `http://127.0.0.1:${failPort}/#engine/refute` });
  await until(cdpFail, 'fallback shown', `document.querySelector('#engine-view .eg-stage')?.textContent.includes('/data/engine-r7.json could not be read')`);
  const fallbackText = await cdpFail.evalJs(`document.querySelector('#engine-view .eg-stage').textContent`);
  assert.doesNotMatch(fallbackText, /undefined|NaN|null/);
});
