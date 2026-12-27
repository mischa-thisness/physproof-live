import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeSparkTimeAxis, detectBreakthroughArcs, extractEventModules, fmtCompactDurMs, normalizeLeanModuleName,
  parseProofReceipt, parseStatusStrip, resolveLiveEventSourceTarget, resolveToolSymbology,
} from '../public/live_ui.js';

const BUILT = 4, SORRY = 6, AXIOM = 7;

test('a build that still warns does not earn the BREAKTHROUGH badge, the clean one after it does', () => {
  const mod = 'PhysProof.Card.A';
  const oldestFirst = [
    [SORRY, `warning: ${mod}: declaration uses 'sorry'`],
    [SORRY, `warning: ${mod}: declaration uses 'sorry'`],
    [BUILT, `⚠ [3/4] Built ${mod} (1.5s)`],
    [BUILT, `✔ [4/4] Built ${mod}:c.o (0.1s)`],
    [BUILT, `✔ [3/4] Built ${mod} (1.5s)`],
  ];
  const arcsOf = (n) => detectBreakthroughArcs(oldestFirst.slice(0, n)
    .map(([sub, text], i) => ({ type: 'ev', sub, inFold: false, ev: { seq: i + 1, ts: 1000 * (i + 1), module: mod, text } })).reverse());
  assert.equal(arcsOf(4).size, 0);
  assert.deepEqual([...arcsOf(5).keys()], [5]);
  assert.equal(arcsOf(5).get(5).attempts, 2);
});

test('only Tailscale tools of the ts_ family are called Peer mesh', () => {
  for (const name of ['mcp__net__ts_acl_get', 'mcp_net_ts_dns_get']) assert.equal(resolveToolSymbology(name).label, 'Peer mesh', name);
  for (const name of ['mcp_github_list_events_x', 'mcp__google_drive__list_drafts_x']) assert.notEqual(resolveToolSymbology(name).label, 'Peer mesh', name);
});

test('prose after "ran" or "building" is no module', () => {
  const target = (text) => resolveLiveEventSourceTarget({ text })?.target;
  for (const text of ['Ran 3.5 hours without output', 'Building v1.2 of the harness', 'Ran tests.']) {
    assert.ok(!['3.5', 'v1.2', 'tests.', 'tests'].includes(target(text)), `${text} -> ${target(text)}`);
  }
  assert.equal(target('✔ [2/9] Built PhysProof.Card.A:c.o (1.5s)'), 'PhysProof.Card.A');
  assert.equal(target('Building Mathlib.Data.Nat.Basic.'), 'Mathlib.Data.Nat.Basic');
});

test('no duration ends in 60 seconds', () => {
  assert.deepEqual(['59949ms', '59960ms', '119600ms', '125000ms'].map(fmtCompactDurMs), ['59.9s', '1m', '2m', '2m05s']);
  const span = (s) => computeSparkTimeAxis([{ ts: 1_000_000 }, { ts: 1_000_000 + s * 1000 }]).spanLabel;
  assert.deepEqual([59.4, 59.7, 119.6, 125, 3599.7].map(span), ['59s', '1m', '2m', '2m 05s', '1h']);
});

test('a line that reports a failure is not shown as passed', () => {
  const receipt = parseProofReceipt('uncached audit FAILED: 3 theorems depend on sorryAx', AXIOM);
  assert.equal(receipt.isCleanProof, false);
  assert.notEqual(receipt.code, 'VERIFIED');
  for (const text of ['uncached pass: 40 theorems', 'uncached audit: 0 failed, no theorem depends on sorryAx']) {
    assert.equal(parseProofReceipt(text, AXIOM).code, 'VERIFIED', text);
  }
  for (const text of ['Stage-4 replay did not pass', 'Stage-4 not verified', "Stage-4 isn't green yet", 'Stage-4 pass FAILED']) {
    assert.notEqual(parseStatusStrip(text)?.icon, 'check', text);
  }
  for (const text of ['Stage-4 verified', 'Stage-4 green: 0 errors, 6/6 mutants rejected', 'Stage-4 passed and fails closed']) {
    assert.equal(parseStatusStrip(text)?.icon, 'check', text);
  }
});

test('every library is recognised by its name, by its path and in a line of the build', () => {
  for (const root of ['PhysProof', 'OAI', 'EllipticPdes', 'TauCeti', 'QuantumInfo', 'LeanOS']) {
    const mod = `${root}.Basic`;
    assert.equal(normalizeLeanModuleName(mod), mod);
    assert.equal(normalizeLeanModuleName(`${root}.${mod}`), mod);
    assert.deepEqual(extractEventModules({ text: `Built ${mod} (3s)` }), [mod]);
    assert.deepEqual(extractEventModules({ text: `error: ${root}/Basic.lean:3:1: type mismatch` }), [mod]);
  }
});
