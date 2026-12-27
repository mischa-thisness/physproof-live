import assert from 'node:assert/strict';
import test from 'node:test';

import { analyzeLeanSource, analyzeSourceFile, parseGitHubSourceUrl } from '../public/lean_viewer.js';
import { startForwardGapFill } from '../public/live_gap_sync.js';
import { createRoomServerSearcher } from '../public/live_search.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function until(check, what, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await sleep(20)) if (await check()) return;
  assert.fail(`did not happen in time: ${what}`);
}

/** Answers the requests of `run` with `answer(url)`. An answer without `status` is a good page. */
async function withFetch(answer, run) {
  const original = globalThis.fetch;
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    const { status = 200, ...page } = answer(asked.length, String(url));
    return { ok: status === 200, status, json: async () => page };
  };
  try {
    await run(asked);
  } finally {
    globalThis.fetch = original;
  }
}

test('the Lean checks do not count what strings and comments say', () => {
  const { lint } = analyzeLeanSource([
    'def clean := "no sorry, no unsafe"',
    'def long := "this message goes on \\',
    '  about sorry and native_decide \\',
    '  axiom was renamed"',
    "def quote := '\"'",
    'def raw := r#"a \\" sorry"#',
    '/- outer /- inner -/ sorry -/',
    'theorem open_one : True := by sorry -- "',
    'unsafe def fast := "--"  + sorry',
  ].join('\n'));
  assert.deepEqual(lint.sorrys, [8, 9]);
  assert.deepEqual(lint.escapes, [9]);
  assert.deepEqual(lint.nativeDecide, []);
  assert.deepEqual(lint.axioms, []);
});

test('only Lean files get the results of the Lean checks', () => {
  for (const [name, text] of [['a/core.rs', 'unsafe fn go() {} // PP-0027'], ['tool.py', 'import numpy'], ['refs.bib', '@article{x}']]) {
    const found = analyzeSourceFile(name, text);
    assert.equal(found.lint, null, name);
    assert.deepEqual([found.imports, found.outline], [[], []], name);
  }
  assert.deepEqual(analyzeSourceFile('a/core.rs', 'unsafe fn go() {} // PP-0027').ppTags, [{ tag: 'PP-0027', line: 1 }]);
  assert.deepEqual(analyzeSourceFile('A.lean', 'import B\nunsafe def x := 1').lint.escapes, [2]);
});

test('a link to a folder on GitHub is not a source file', () => {
  const repo = 'https://github.com/mischa-thisness/physproof-system';
  assert.equal(parseGitHubSourceUrl(`${repo}/tree/main/silicon`), null);
  assert.equal(parseGitHubSourceUrl(`${repo}/tree/main/metal/tcb/`), null);
  assert.equal(parseGitHubSourceUrl(`${repo}/blob/main/README.md#L3`).line, 3);
});

test('a gap in the feed is filled although a page fails on the way', async () => {
  const seqs = [];
  const ch = { gapAfterSeq: 10, wantConnected: true };
  const hooks = {
    room: 'main',
    gapRetryMs: 5,
    ensureWasmStore: async () => {},
    updateHistoryFooter: () => {},
    onBatchAdded: () => {},
    ingestBatch: (evs) => { seqs.push(...evs.map((e) => e.seq)); return evs.length; },
  };
  const answers = [{ events: [{ seq: 11 }], has_more_after: true }, { status: 500 }, { status: 429 }, { events: [{ seq: 12 }], has_more_after: false }];
  await withFetch((n) => answers[n - 1], async (asked) => {
    await startForwardGapFill(ch, hooks);
    assert.deepEqual(seqs, [11, 12]);
    assert.equal(ch.gapAfterSeq, 0);
    assert.equal(asked.length, 4);
  });

  // Leaving the room ends the wait for the next try at once, and the gap stays known.
  Object.assign(ch, { gapAfterSeq: 12 });
  await withFetch(() => ({ status: 500 }), async (asked) => {
    const filling = startForwardGapFill(ch, { ...hooks, gapRetryMs: 60_000 });
    await until(() => asked.length === 1, 'the first request');
    await sleep(10);
    ch.gapAbort.abort();
    await filling;
    assert.equal(ch.gapAfterSeq, 12);
  });
});

test('a search of the history that fails says so, and goes on by itself', async () => {
  const states = [];
  const found = [];
  const make = (retryMs) => createRoomServerSearcher({
    room: 'main', debounceMs: 1, retryMs, onStateChange: (st) => states.push(st), onBatch: (evs) => found.push(...evs),
  });
  await withFetch((n) => (n < 3 ? { status: 500 } : { events: [{ seq: 7 }], has_more_before: false }), async () => {
    make(5).schedule('photon');
    await until(() => found.length, 'the search after two failures');
    assert.ok(states.some((st) => st.failed && !st.searching), 'the failure is reported');
    await until(() => !states.at(-1).searching, 'the end of the search');
    assert.equal(states.at(-1).failed, false);
  });
  await withFetch(() => ({ status: 429 }), async (asked) => {
    const searcher = make(20);
    searcher.schedule('photon');
    await until(() => searcher.getState().failed && !searcher.getState().searching, 'the failure');
    searcher.cancel();
    assert.equal(states.at(-1).failed, false);
    const before = asked.length;
    await sleep(80);
    assert.equal(asked.length, before, 'a search that was stopped asks for nothing more');
  });
});

const LEAN = [
  'import PhysProof.Other',
  '/-- First line.',
  'Second line.',
  'Third line with zebrafish in it. -/',
  'theorem folded : True := by',
  '  have a := 1',
  '  have b := 2',
  '  have okapi := 3',
  '  trivial',
  '',
  'def last := 1',
].join('\n');
const DOC = ['# Links', '', '[gates](PhysProof/Validation/RootGates.lean) [trust](PhysProof/TRUST.md) [folder](https://github.com/mischa-thisness/physproof-system/tree/main/silicon)'].join('\n');

test('viewer in the browser: links, search in folded text, and loading again after a failure', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) return t.skip('No local Chromium/Chrome binary available');
  const live = { '/blank.html': Buffer.from('<!doctype html><title>x</title><body></body>'), '/glossary_match.js': null };
  const { srv, port, requests } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/blank.html`);
  await until(() => cdp.evalJs(`document.readyState === 'complete' && location.pathname === '/blank.html'`), 'the page');
  await cdp.evalJs(`(async () => {
    const files = ${JSON.stringify({ 'A.lean': LEAN, 'x/core.rs': 'unsafe fn go() {}', 'docs/a.md': DOC })};
    window.asked = [];
    const load = window.fetch.bind(window);
    window.fetch = async (url, ...rest) => {
      const src = new URL(url, location.href).searchParams.get('src');
      if (!src) return load(url, ...rest);
      window.asked.push(src);
      return new Response(JSON.stringify({ ok: true, content: files[src] ?? 'text', path: src }));
    };
    const { createLeanViewer } = await import('/lean_viewer.js?v=1');
    window.viewer = createLeanViewer({});
  })()`);
  const text = (sel) => cdp.evalJs(`document.querySelector('${sel}')?.textContent ?? ''`);

  // A part of the glossary fails to load once. The reader sees why, and the next try works.
  await cdp.evalJs(`viewer.open('glossary', { kind: 'glossary' })`);
  assert.match(await text('.lv-error'), /Could not load Glossary/);
  assert.doesNotMatch(await text('.lv-error'), /glossaryMetrics|of null/);
  delete live['/glossary_match.js'];
  await cdp.evalJs(`viewer.open('glossary', { kind: 'glossary' })`);
  assert.equal(await text('.lv-error'), '', `asked for: ${requests.map((r) => r.pathname + r.search).join(' ')}`);
  assert.ok(await cdp.evalJs(`document.querySelectorAll('.lv-gloss-card').length`) > 10);

  // Links in a document
  await cdp.evalJs(`viewer.open('docs/a.md', { kind: 'md', repo: 'live', relPath: 'docs/a.md' })`);
  const click = (label) => cdp.evalJs(`(async () => {
    window.asked = [];
    const link = [...document.querySelectorAll('.lv-md-link')].find((a) => a.textContent === '${label}');
    let kept = false;
    addEventListener('click', (ev) => { kept = !ev.defaultPrevented; ev.preventDefault(); }, { once: true });
    link.click();
    await new Promise((r) => setTimeout(r, 100));
    return { asked: window.asked, kept };
  })()`);
  assert.deepEqual(await click('folder'), { asked: [], kept: true });
  assert.deepEqual(await click('gates'), { asked: ['PhysProof/Validation/RootGates.lean'], kept: false });
  await cdp.evalJs(`viewer.open('docs/a.md', { kind: 'md', repo: 'live', relPath: 'docs/a.md' })`);
  assert.deepEqual(await click('trust'), { asked: ['TRUST.md'], kept: false });

  // A Rust file has no Lean result
  await cdp.evalJs(`viewer.open('x/core.rs', { repo: 'system', relPath: 'x/core.rs' })`);
  assert.match(await text('.lv-lint-bar'), /NO LINT FOR THIS LANGUAGE/);
  assert.equal(await cdp.evalJs(`document.querySelectorAll('.is-hazard, .g-ax').length`), 0);

  // Search in a docstring and in a folded proof
  await cdp.evalJs(`viewer.open('A.lean', { repo: 'physproof', relPath: 'A.lean' })`);
  const search = (word) => cdp.evalJs(`(() => {
    const input = document.querySelector('.lv-drawer input');
    input.value = '${word}';
    input.dispatchEvent(new Event('input'));
    const target = document.querySelector('.lv-body .is-target');
    return { target: target?.dataset.line, hit: target?.querySelector('.tk-hit')?.textContent };
  })()`);
  assert.deepEqual(await search('zebrafish'), { target: '2', hit: 'zebrafish' });
  await cdp.evalJs(`[...document.querySelectorAll('.lv-drawer button')].find((b) => b.textContent === 'FOLD PROOFS').click()`);
  assert.equal(await cdp.evalJs(`document.querySelectorAll('.lv-fold-pill').length`), 1);
  assert.deepEqual(await search('okapi'), { target: '8', hit: 'okapi' });
});
