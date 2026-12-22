// /epistemic-manifest.json is the site's certificate. It names the commits of all four repositories, counts the proofs and
// hashes the files it vouches for. The corpus sync has to replace it every time, or it describes an older site.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';

import { SYNC_TOKEN, serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PRIVACY_SCAN = fs.readFileSync(path.join(ROOT, 'scripts', 'privacy_scan.py'), 'utf8');
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(...p), 'utf8'));
const commitsOf = (cert) => cert.predicate.buildDefinition.externalParameters;
const proofsOf = (cert) => cert.predicate.epistemic.closures.total;

function assertComplete(cert) {
  for (const id of ['physproof_sha', 'system_sha', 'forge_sha', 'live_sha']) {
    assert.match(commitsOf(cert)[id], /^[0-9a-f]{40}$/, `${id} is missing: give the extractor that repository`);
  }
  assert.deepEqual(cert.subject.map((s) => s.name), [
    'physproof:TRUST.md', 'physproof:formalization.yaml', 'physproof-system:TRUST.md', 'physproof-forge:TRUST.md',
    ...['TRUST.md', 'public/data/proofs.json', 'public/kernel.wasm', 'public/noetheron.wasm', 'public/data/meta.json'].map((f) => `physproof-live:${f}`),
  ]);
}

const FRESH = process.env.PHYSPROOF_DATA_DIR;
test('The certificate about to be published names all four commits and hashes all nine files', { skip: !FRESH && 'only a sync has one' }, () => {
  assertComplete(readJson(FRESH, 'epistemic_manifest.json'));
});

const SYNC_JOB = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8').split('\n  sync-corpus:\n')[1].split(/\n {2}\S/)[0];

/** The shell script of the sync step whose name starts with `name`. */
function script(name) {
  const step = SYNC_JOB.split('\n      - name: ').find((s) => s.startsWith(name));
  const lines = step?.match(/\n {8}run: \|\n((?: {10}.*\n?|\n)+)/)?.[1];
  assert.ok(lines && !lines.includes('${{'), `the sync has no plain script "${name}"`);
  return lines.replace(/^ {10}/gm, '');
}

test('A sync makes the live certificate match the live site, and a scheduled run never skips while it is behind', { skip: process.platform === 'win32' && 'the steps are bash' }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-certificate-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const dir of ['scripts', 'public']) fs.symlinkSync(path.join(ROOT, dir), path.join(tmp, dir));

  // The caller's git settings and hook variables must not reach the steps.
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
    GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, PYTHONDONTWRITEBYTECODE: '1' };

  // Small stand-ins for the repositories the job checks out, in the folders it names.
  const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-C', dir, ...args], { encoding: 'utf8', env }).trim();
  const head = {};
  const dirs = { 'physproof-live': ROOT };
  for (const [, repo, folder] of SYNC_JOB.matchAll(/repository: mischa-thisness\/(\S+)\n +path: (\S+)/g)) {
    assert.ok(PRIVACY_SCAN.includes(`"${folder}"`), `privacy_scan.py has to skip ${folder}: made-up addresses in its tests would stop every sync`);
    const dir = path.join(tmp, folder);
    dirs[repo.toLowerCase()] = dir;
    fs.mkdirSync(path.join(dir, 'PhysProof'), { recursive: true });
    const files = { 'TRUST.md': repo, 'formalization.yaml': 'version: v0.4\n', 'lean-toolchain': 'lean\n', 'lake-manifest.json': '{}', 'PhysProof/A.lean': 'theorem a : True := trivial\n' };
    for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
    git(dir, 'init', '-q');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', repo);
    head[repo] = git(dir, 'rev-parse', 'HEAD');
  }

  // GitHub's answer to "what is the newest PhysProof commit?". Every other request goes to the site.
  fs.mkdirSync(path.join(tmp, 'bin'));
  fs.writeFileSync(path.join(tmp, 'bin', 'curl'), `#!/bin/sh
case "$*" in *api.github.com*) echo '{"sha":"${head.PhysProof}"}'; exit;; esac
PATH="\${PATH#*:}"
exec curl "$@"
`, { mode: 0o755 });

  const list = readJson(ROOT, 'public', 'data', 'proofs.json');
  const storage = new Map([['head/vendor.bin', 'lake/Mathlib lake/TauCeti'], ['proofs/manifest.json', JSON.stringify(list)]]);
  const site = await serveSite(t, storage);
  const live = async (file) => (await fetch(`${site}/${file}`)).json();
  const output = path.join(tmp, 'output');
  Object.assign(env, { PATH: `${path.join(tmp, 'bin')}:${env.PATH}`, SYNC_URL: site, SYNC_TOKEN, EV_NAME: 'schedule', GITHUB_OUTPUT: output });
  const run = (name) => promisify(execFile)('bash', ['-e', '-c', script(name)], { cwd: tmp, env });
  const scheduledRun = async () => {
    fs.writeFileSync(output, '');
    await run('Check live corpus SHA drift');
    return fs.readFileSync(output, 'utf8').trim();
  };

  await run('Extract fresh');
  await run('Publish verified _fresh corpus artifacts');
  const cert = await live('epistemic-manifest.json');
  assertComplete(cert);
  const { physproof_sha, system_sha, forge_sha } = commitsOf(cert);
  assert.deepEqual({ PhysProof: physproof_sha, 'physproof-system': system_sha, 'physproof-forge': forge_sha }, head);
  assert.equal(physproof_sha, (await live('meta.json')).head_sha);
  assert.equal(proofsOf(cert), (await live('proofs.json')).proofs.length);
  for (const { name, digest } of cert.subject) {
    const [repo, file] = name.split(':');
    const content = fs.readFileSync(file === 'public/data/meta.json' ? path.join(tmp, '_fresh', 'meta.json') : path.join(dirs[repo], file));
    assert.equal(digest.sha256, createHash('sha256').update(content).digest('hex'), name);
  }
  assert.equal(await scheduledRun(), 'needs_sync=false', 'everything is up to date');

  // A site release adds a proof, and no PhysProof commit follows.
  storage.set('proofs/manifest.json', JSON.stringify({ ...list, proofs: [...list.proofs, { key: 'new' }] }));
  assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate counts one proof too few');
  await assert.rejects(run('Publish verified _fresh corpus artifacts'), ({ stdout }) => /^::error title=publish::Live/m.test(stdout), 'a sync that leaves them apart must say so and fail');

  // The certificate was left behind while the rest of the site moved on.
  storage.set('proofs/manifest.json', JSON.stringify(list));
  assert.equal(await scheduledRun(), 'needs_sync=false');
  commitsOf(cert).physproof_sha = '0'.repeat(40);
  storage.set('head/epistemic_manifest.json', JSON.stringify(cert));
  assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate names an older commit');
});
