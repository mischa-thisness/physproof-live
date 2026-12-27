import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTips } from './helpers/tips.mjs';

const KIND_RV_PMP = 20;
const KIND_BADGE = 21;

test('a badge that reports a sorry or a custom axiom does not get the clean audit tooltip', async () => {
  const { resolveTip } = await loadTips();
  const isCertified = (text) => /Certifies zero unfinished sorry/.test(resolveTip(KIND_BADGE, text)?.body ?? assert.fail(`no tooltip for ${text}`));
  for (const text of ['0 sorry · 3 std ax', '0 sorry · 0 ax', '✓ 0 SORRY · 0 CUSTOM AXIOM']) {
    assert.equal(isCertified(text), true, text);
  }
  for (const text of ['USES SORRY · 2 std ax', '2 sorry · 1 custom ax', '0 sorry · 1 custom ax', '10 sorry · 0 ax', '0 sorry · 4 ax',
    '— sorry · — ax', '0 sorry · 2 std ax / USES SORRY · 2 std ax']) {
    assert.equal(isCertified(text), false, text);
  }
});

test('the E0 and E1 badges of the metal panel are not explained as empirical tiers', async () => {
  const { resolveTip } = await loadTips();
  for (const text of ['E1 · TCB', 'E1 · HARDWARE PMP (TCB)']) {
    const tip = resolveTip(KIND_BADGE, text);
    assert.equal(tip.tag, 'METAL STRATUM', text);
    assert.match(tip.title, /E1 · Trusted Computing Base/);
  }
  for (const text of ['E0 · NON-TCB', 'E0 · PROTOTYPE (NON-TCB)']) {
    const tip = resolveTip(KIND_BADGE, text);
    assert.equal(tip.tag, 'METAL STRATUM', text);
    assert.match(tip.title, /E0 · Outside the Trusted Base/);
  }
  assert.equal(resolveTip(KIND_BADGE, 'E1 · INDIRECT').tag, 'EMPIRICAL TIER');
});

test('the tooltip of a disabled PMP entry says that the check moves on to higher entries', async () => {
  const { resolveTip } = await loadTips();
  const body = [0, 1, 2, 3, 4, 5, 6, 7].map((flags) => resolveTip(KIND_RV_PMP, 'pmp3\x1f—', flags)?.body ?? '').find((text) => text.startsWith('Disabled'));
  assert.match(body, /higher-numbered entries/);
  assert.doesNotMatch(body, /lower-numbered/);
});
