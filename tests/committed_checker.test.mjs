// public/kernel.wasm is the checker visitors run, and the certificate, public/data/epistemic_manifest.json, names its hash.
// `npm run verify` rebuilds it in place, and the bytes differ between machines, so a rebuilt file is easily committed by
// accident. By the time the tests run, the file in the folder is already rebuilt: this compares the versions Git has.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const CERTIFICATE = 'public/data/epistemic_manifest.json';

/** The staged version of a file: the committed one, unless a commit is being prepared. */
const staged = (file) => execFileSync('git', ['-C', ROOT, 'show', `:${file}`], { maxBuffer: 64 << 20 });

// Never skipped on GitHub: without a repository it fails there.
const noGit = !process.env.CI && !fs.existsSync(path.join(ROOT, '.git')) && 'not a Git checkout';

test('The committed checker is the one the certificate names', { skip: noGit }, () => {
  const cert = JSON.parse(staged(CERTIFICATE));
  const named = [
    ...cert.subject.map((s) => [s.name, s.digest.sha256]),
    ...cert.predicate.buildDefinition.resolvedDependencies.map((d) => [d.uri, d.digest.sha256]),
  ].flatMap(([name, sha256]) => (name.endsWith('.wasm') ? [[name.split(':').pop(), sha256]] : []));
  assert.ok(named.some(([file]) => file === 'public/kernel.wasm'), `${CERTIFICATE} does not name public/kernel.wasm`);
  for (const [file, sha256] of named) {
    assert.equal(
      createHash('sha256').update(staged(file)).digest('hex'),
      sha256,
      `${file} is not the build that ${CERTIFICATE} names. Rebuilt by \`npm run verify\` and added by accident? Put the ` +
        `previous file back; \`git log -- ${file}\` shows where it changed. If the new build is meant, regenerate the ` +
        'certificate in the same commit with scripts/extract_physproof.py.'
    );
  }
});
