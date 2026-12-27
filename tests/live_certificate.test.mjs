// /epistemic-manifest.json is the site's certificate. It names the commits of all four repositories, counts the proofs and
// hashes the files it vouches for. The corpus sync has to replace it every time, or it describes an older site.
// The same goes for /grad-frontier.json and /citation-lock.json, which belong to one PhysProof commit.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

import { SYNC_TOKEN, serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PRIVACY_SCAN = fs.readFileSync(path.join(ROOT, 'scripts', 'privacy_scan.py'), 'utf8');
const readJson = (...p) => JSON.parse(fs.readFileSync(path.join(...p), 'utf8'));
const sha256 = (content) => createHash('sha256').update(content).digest('hex');
const commitsOf = (cert) => cert.predicate.buildDefinition.externalParameters;
const SITE = 'physproof.thisness.us';

function assertComplete(cert) {
  for (const id of ['physproof_sha', 'system_sha', 'forge_sha', 'live_sha']) {
    assert.match(commitsOf(cert)[id], /^[0-9a-f]{40}$/, `${id} is missing: give the extractor that repository`);
  }
  assert.deepEqual(cert.subject.map((s) => s.name), [
    'physproof:TRUST.md', 'physproof:formalization.yaml', 'physproof-system:TRUST.md', 'physproof-forge:TRUST.md', 'physproof-live:TRUST.md',
    `${SITE}:proofs.json`, 'physproof-live:public/kernel.wasm', 'physproof-live:public/noetheron.wasm', `${SITE}:meta.json`,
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

test('A sync brings the live certificate, /grad-frontier.json and /citation-lock.json up to date, and a scheduled run never skips while one is behind', { skip: process.platform === 'win32' && 'the steps are bash' }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-certificate-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  for (const dir of ['scripts', 'public']) fs.symlinkSync(path.join(ROOT, dir), path.join(tmp, dir));

  // The caller's git settings and hook variables must not reach the steps.
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
    GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull, PYTHONDONTWRITEBYTECODE: '1' };

  // Small stand-ins for the repositories the job checks out, in the folders it names.
  const LOCK = '{"generated_at_utc": "2026-01-01T00:00:00Z", "entries": {}}\n';
  const git = (dir, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-C', dir, ...args], { encoding: 'utf8', env }).trim();
  const head = {};
  const dirs = { 'physproof-live': ROOT };
  for (const [, repo, folder] of SYNC_JOB.matchAll(/repository: mischa-thisness\/(\S+)\n +path: (\S+)/g)) {
    assert.ok(PRIVACY_SCAN.includes(`"${folder}"`), `privacy_scan.py has to skip ${folder}: made-up addresses in its tests would stop every sync`);
    const dir = path.join(tmp, folder);
    dirs[repo.toLowerCase()] = dir;
    fs.mkdirSync(path.join(dir, 'PhysProof'), { recursive: true });
    const files = { 'TRUST.md': repo, 'formalization.yaml': 'version: v0.4\n', 'lean-toolchain': 'lean\n', 'lake-manifest.json': '{}', 'PhysProof/A.lean': 'theorem a : True := trivial\n', 'citation_lock.json': LOCK };
    for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, f), text);
    git(dir, 'init', '-q');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', repo);
    head[repo] = git(dir, 'rev-parse', 'HEAD');
  }

  // GitHub's answers: the newest PhysProof commit, the files of that commit, and the results of the proof checks, both on
  // main and in the commit that is checked out. Every other request goes to the site.
  const github = path.join(tmp, 'github', 'mischa-thisness');
  const checksOnMain = path.join(github, 'physproof-live', 'main', 'public', 'data', 'proof-checks.json');
  for (const dir of [path.join(github, 'PhysProof'), path.dirname(checksOnMain)]) fs.mkdirSync(dir, { recursive: true });
  fs.symlinkSync(dirs.physproof, path.join(github, 'PhysProof', head.PhysProof));
  fs.symlinkSync(ROOT, path.join(github, 'physproof-live', git(ROOT, 'rev-parse', 'HEAD')));
  fs.copyFileSync(path.join(ROOT, 'public', 'data', 'proof-checks.json'), checksOnMain);
  fs.mkdirSync(path.join(tmp, 'bin'));
  fs.writeFileSync(path.join(tmp, 'bin', 'curl'), `#!/bin/sh
case "$*" in *api.github.com*) echo '{"sha":"${head.PhysProof}"}'; exit;; esac
PATH="\${PATH#*:}"
for arg; do
  shift
  case "$arg" in https://raw.githubusercontent.com/*) arg="file://${path.dirname(github)}/\${arg#https://*/}";; esac
  set -- "$@" "$arg"
done
exec curl "$@"
`, { mode: 0o755 });

  // The site's list is stored apart from the repository's, so the two can differ, for example in the file sizes. Here it
  // has the proofs whose files are in the repository.
  const list = readJson(ROOT, 'public', 'data', 'proofs.json');
  const fileOf = ({ key }) => path.join(ROOT, 'public', 'data', `${key}.ndjson.gz`);
  list.proofs = list.proofs.filter((proof) => fs.existsSync(fileOf(proof)));
  const online = list.proofs.length;
  assert.ok(online > 1);
  for (const proof of list.proofs) proof.gz_bytes += 1;
  const lost = new Set(); // uploads of these keys are accepted but never stored
  class Storage extends Map {
    set(key, content) { return lost.has(key) ? this : super.set(key, content); }
  }
  const storage = new Storage([['head/vendor.bin', 'lake/Mathlib lake/TauCeti'], ['proofs/manifest.json', JSON.stringify(list)]]);
  for (const proof of list.proofs) storage.set(`proofs/${proof.key}.ndjson.gz`, fs.readFileSync(fileOf(proof)));
  const site = await serveSite(t, storage);
  const liveText = async (file) => (await fetch(`${site}/${file}`)).text();
  const live = async (file) => JSON.parse(await liveText(file));
  const output = path.join(tmp, 'output');
  Object.assign(env, { PATH: `${path.join(tmp, 'bin')}:${env.PATH}`, SYNC_URL: site, SYNC_TOKEN, EV_NAME: 'schedule', GITHUB_OUTPUT: output, RUNNER_TEMP: tmp });
  const run = (name) => promisify(execFile)('bash', ['-e', '-c', script(name)], { cwd: tmp, env });
  const sync = async () => {
    for (const step of ['Fetch existing live', 'Check the proof files online', 'Extract fresh', 'Publish verified _fresh corpus artifacts']) {
      // The made-up repository has no dossiers, and the Worker refuses an empty list of them.
      if (step.startsWith('Publish')) fs.writeFileSync(path.join(tmp, '_fresh', 'rlvr-dossiers.jsonl'), '{"id": "PP-0000"}\n');
      await run(step);
    }
    return live('epistemic-manifest.json');
  };
  const scheduledRun = async () => {
    fs.writeFileSync(output, '');
    await run('Check live corpus SHA drift');
    return fs.readFileSync(output, 'utf8').trim();
  };

  /** How many proofs each of the three checkers accepted, of how many, and how many it has not checked. */
  const resultsIn = (cert) => Object.values(cert.predicate.epistemic.arena_quorum).map(({ pass, total, not_checked }) => [pass, total, not_checked]);

  let cert = await sync();
  assertComplete(cert);
  assert.deepEqual(resultsIn(cert), Array(3).fill([online, online, 0]));
  const { physproof_sha, system_sha, forge_sha } = commitsOf(cert);
  assert.deepEqual({ PhysProof: physproof_sha, 'physproof-system': system_sha, 'physproof-forge': forge_sha }, head);
  assert.equal(physproof_sha, (await live('meta.json')).head_sha);
  for (const { name, digest } of cert.subject) {
    const [home, file] = name.split(':');
    assert.equal(digest.sha256, sha256(home === SITE ? await liveText(file) : fs.readFileSync(path.join(dirs[home], file))), name);
  }
  const grad = await live('grad-frontier.json');
  assert.equal(grad.head_sha, head.PhysProof, '/grad-frontier.json is about another commit');
  assert.equal(await liveText('citation-lock.json'), LOCK, "it has to be PhysProof's own file");
  assert.equal(await scheduledRun(), 'needs_sync=false', 'everything is up to date');

  // One of the two is left behind while the rest of the site is current. The date in the citation file does not always change with it.
  const older = { 'grad-frontier.json': JSON.stringify({ ...grad, head_sha: '0'.repeat(40) }), 'citation-lock.json': LOCK.replace('{}', '{"doi:old": {}}') };
  for (const [file, content] of Object.entries(older)) {
    storage.set(`head/${file}`, content);
    assert.equal(await scheduledRun(), 'needs_sync=true', `/${file} is an older copy`);
    lost.add(`head/${file}`);
    await assert.rejects(run('Publish verified _fresh corpus artifacts'), ({ stdout }) => stdout.includes(`::error title=publish::Live /${file} `), `a sync that leaves /${file} behind must say so and fail`);
    lost.clear();
    await run('Publish verified _fresh corpus artifacts');
    assert.equal(await scheduledRun(), 'needs_sync=false', `the sync replaced /${file}`);
  }

  // The site's list changes, and no PhysProof commit follows: first it has as many proofs as before, then one more.
  const longer = [...list.proofs, { key: 'new' }];
  for (const proofs of [list.proofs.toReversed(), longer]) {
    storage.set('proofs/manifest.json', JSON.stringify({ ...list, proofs }));
    assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate is about the previous list');
    await assert.rejects(run('Publish verified _fresh corpus artifacts'), ({ stdout }) => /^::error title=publish::Live .* was replaced/m.test(stdout), 'a sync that leaves them apart must say so and fail');
  }
  // The new proof has no file yet. Another file was replaced, and only nanoda_lib can check it in a sync.
  const replaced = `proofs/${list.proofs[0].key}.ndjson.gz`;
  storage.set(replaced, zlib.gzipSync(zlib.gunzipSync(storage.get(replaced)), { level: 1 }));
  cert = await sync();
  assert.deepEqual(resultsIn(cert), [[online, online + 1, 1], [online - 1, online + 1, 2], [online - 1, online + 1, 2]]);
  const { total, proofs_json_sha256 } = cert.predicate.epistemic.closures;
  assert.deepEqual({ total, proofs_json_sha256 }, { total: longer.length, proofs_json_sha256: sha256(await liveText('proofs.json')) });
  assert.equal(await scheduledRun(), 'needs_sync=false', 'the next sync certified the new list');

  // Someone ran the other two on the new file and pushed the results, which can raise the counts.
  const checks = fs.readFileSync(checksOnMain);
  fs.appendFileSync(checksOnMain, '\n');
  assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate counts older results');
  fs.writeFileSync(checksOnMain, checks);

  // A site release brings a new checker, so the certificate names the previous one.
  const other = structuredClone(cert);
  other.subject.find((s) => s.name === 'physproof-live:public/kernel.wasm').digest.sha256 = '0'.repeat(64);
  storage.set('head/epistemic_manifest.json', JSON.stringify(other));
  assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate names another checker');
  await run('Publish verified _fresh corpus artifacts');
  assert.equal(await scheduledRun(), 'needs_sync=false', 'the sync replaced the certificate');
  // The other way round: the sync certifies a checker that is on main, but not deployed yet.
  fs.writeFileSync(path.join(tmp, '_fresh', 'epistemic_manifest.json'), JSON.stringify(other));
  await assert.rejects(run('Publish verified _fresh corpus artifacts'), ({ stdout }) => /^::error title=publish::Live .* has not been deployed/m.test(stdout), 'a sync that certifies a checker the site does not have must say so and fail');

  // A release uploaded its own copy. It can name the same commit, list and checker, but it hashes the repository's meta.json.
  const released = structuredClone(cert);
  Object.assign(released.subject.find((s) => s.name === `${SITE}:meta.json`), { name: 'physproof-live:public/data/meta.json', digest: { sha256: '0'.repeat(64) } });
  storage.set('head/epistemic_manifest.json', JSON.stringify(released));
  assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate is the copy of a release');
  storage.set('head/epistemic_manifest.json', JSON.stringify(cert));
  assert.equal(await scheduledRun(), 'needs_sync=false', 'the certificate of the sync is back');

  // The certificate was left behind while the rest of the site moved on.
  commitsOf(cert).physproof_sha = '0'.repeat(40);
  storage.set('head/epistemic_manifest.json', JSON.stringify(cert));
  assert.equal(await scheduledRun(), 'needs_sync=true', 'the certificate names an older commit');
});

test('files that only a release changes always come from the site release, for pages and for agents', async (t) => {
  // A stored copy of one of these files could only be out of date.
  const lists = { omnibus: 'lab-omnibus.json', v2: 'lab-v2.json', campaigns: 'lab-campaigns.json' };
  const releaseOnlyUploads = [...Object.values(lists), 'exhibits.json'];
  const stored = ['lab/manifest.json', 'head/counts.json', ...releaseOnlyUploads.map((file) => `head/${file}`)];
  const storage = new Map(stored.map((key) => [key, '{"version": "stored copy"}']));
  const site = await serveSite(t, storage);
  for (const file of ['lab.json', 'counts.json', ...releaseOnlyUploads]) {
    const res = await fetch(`${site}/${file}`);
    assert.equal(res.headers.get('X-Corpus-Source'), 'assets', file);
    assert.deepEqual(await res.json(), readJson(ROOT, 'public', 'data', file));
  }
  for (const suite of ['bell', ...Object.keys(lists)]) {
    const call = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'physproof_lab_query', arguments: { suite } } };
    const { result } = await (await fetch(`${site}/mcp`, { method: 'POST', body: JSON.stringify(call) })).json();
    assert.equal(result.structuredContent.source, 'assets', suite);
  }
  // Nobody would read an uploaded copy, so the site refuses it and says where the file belongs.
  for (const file of releaseOnlyUploads) {
    for (const name of [file, `head/${file}`]) {
      const res = await fetch(`${site}/`, { method: 'PUT', headers: { Authorization: `Bearer ${SYNC_TOKEN}`, 'X-PhysProof-File': name }, body: '{}' });
      assert.equal(res.status, 409, name);
      assert.equal((await res.json()).commit_it_as, `public/data/${file}`);
    }
    assert.equal(storage.get(`head/${file}`), '{"version": "stored copy"}', 'the refused upload changes nothing');
  }
});
