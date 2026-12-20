import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALLOWLISTED_REPO_IDS,
  buildSourceRefCandidates,
  isAllowedSourceSha,
  isValidSourcePath,
  resolveSourceRepo,
} from '../src/source_registry.ts';

const PINNED_FAMILY386_SHA = '25d68c071b4859f800ddbe07a3d51f37830104d2';

test('openai-math (#17) strictly locks to single pinned Family 386 SHA and rejects fork-PR SHAs & branches', () => {
  assert.equal(ALLOWLISTED_REPO_IDS.length, 17);
  const spec = resolveSourceRepo('openai-math');
  assert.ok(spec, 'openai-math must resolve');
  assert.equal(spec.fullName, 'openai/math');
  assert.equal(spec.pinnedRef, PINNED_FAMILY386_SHA);
  assert.equal(spec.strictPinnedRefsOnly, true);

  // Allowed refs: empty (defaults to pinnedRef) or exact pinned SHA
  assert.equal(isAllowedSourceSha(spec, ''), true);
  assert.equal(isAllowedSourceSha(spec, PINNED_FAMILY386_SHA), true);
  assert.deepEqual(buildSourceRefCandidates(spec, ''), [PINNED_FAMILY386_SHA]);
  assert.deepEqual(buildSourceRefCandidates(spec, PINNED_FAMILY386_SHA), [PINNED_FAMILY386_SHA]);

  // Blocked refs: branches, tags, and arbitrary fork-PR 40-hex commit SHAs
  assert.equal(isAllowedSourceSha(spec, 'main'), false);
  assert.equal(isAllowedSourceSha(spec, 'master'), false);
  assert.equal(isAllowedSourceSha(spec, 'v4.34.1'), false);
  assert.equal(isAllowedSourceSha(spec, '0123456789abcdef0123456789abcdef01234567'), false);

  // Allowed extensions: .lean, .md, .tex, LICENSE, lean-toolchain only
  assert.equal(isValidSourcePath('README.md', spec), true);
  assert.equal(isValidSourcePath('LICENSE', spec), true);
  assert.equal(isValidSourcePath('lean-toolchain', spec), true);
  assert.equal(isValidSourcePath('lean/OAI/NumberTheory/BSD/WeakBSD.lean', spec), true);
  assert.equal(isValidSourcePath('paper/build/main.tex', spec), true);

  // Disallowed extensions & traversal blocked
  assert.equal(isValidSourcePath('scripts/helper.py', spec), false);
  assert.equal(isValidSourcePath('lean/patches/mathlib.patch', spec), false);
  assert.equal(isValidSourcePath('lake-manifest.json', spec), false);
  assert.equal(isValidSourcePath('lean/lakefile.toml', spec), false);
  assert.equal(isValidSourcePath('../secret.lean', spec), false);
});
