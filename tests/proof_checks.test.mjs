// The certificate says how many proofs each of the three checkers accepted. That is only true of the versions they were
// given, so scripts/check_proofs.mjs records those, and a file that was replaced since does not count.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

import { NdjsonBuilder, addGoodTheorem } from './helpers/proof_files.mjs';
import { SYNC_TOKEN, serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
// Git sets GIT_DIR and friends while a hook runs. Left in place, the commands below would change this repository.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
const PASS = { nanoda_lib_hardened: 'pass', con_ron_verified: 'pass', con_leche_verified: 'pass' };
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A packed file that proves the theorem `good`. Each of the given names makes it another version. */
function proofFile(...names) {
  const b = new NdjsonBuilder();
  for (const name of names) b.nameStr(0, name);
  return zlib.gzipSync(addGoodTheorem(b).build());
}

/** Stands in for con-ron and con-leche. It notes each call, and a name like `con-ron exits with 2` in the file decides the answer. */
const CHECKER = `#!/bin/sh
name=$(basename "$0")
echo "$name $1 $(basename "$3")" >> "$CALLS"
grep -q "$name is stopped" "$3" && kill -9 $$
status=$(grep -o "$name exits with [0-9]" "$3" | tail -c 2)
[ -z "$status" ] || echo "$name: reason $status" >&2
exit $status
`;

/** The script in a folder of its own, next to a site that serves \`files\`. */
async function setUp(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-checks-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const at = (...p) => path.join(dir, ...p);
  for (const folder of [at('scripts'), at('public', 'data'), at('_fresh'), at('tmp')]) fs.mkdirSync(folder, { recursive: true });
  for (const file of ['scripts/check_proofs.mjs', 'scripts/publish_proofs.mjs', 'public/kernel.wasm']) fs.copyFileSync(path.join(ROOT, file), at(file));
  const git = (...args) => execFileSync('git', ['-C', dir, ...args], { env: ENV });
  git('init', '-q');
  git('add', 'public/kernel.wasm');

  const storage = new Map();
  const env = { ...ENV, SYNC_URL: await serveSite(t, storage), SYNC_TOKEN, ELAN_HOME: at('elan'), TMPDIR: at('tmp'), CALLS: at('calls') };
  const site = {
    dir, storage, env, git,
    /** Lists these proofs, on the site and in the repository. */
    list(proofs) {
      const text = JSON.stringify({ proofs });
      storage.set('proofs/manifest.json', text);
      for (const file of [at('public', 'data', 'proofs.json'), at('_fresh', 'live-proofs.json')]) fs.writeFileSync(file, text);
    },
    put: (key, content) => storage.set(`proofs/${key}.ndjson.gz`, content),
    /** Installs a version of Lean, and the library moves to it. */
    lean(version) {
      const bin = at('elan', 'toolchains', `leanprover--lean4---${version}`, 'bin');
      fs.mkdirSync(bin, { recursive: true });
      for (const name of ['con-ron', 'con-leche']) fs.writeFileSync(path.join(bin, name), CHECKER, { mode: 0o755 });
      fs.writeFileSync(at('public', 'data', 'meta.json'), JSON.stringify({ toolchain: `leanprover/lean4:${version}` }));
    },
    /** Runs the script. The calls are the files that con-ron and con-leche were given in this run. */
    async run(...args) {
      fs.writeFileSync(at('calls'), '');
      const { code = 0, stdout, stderr } = await promisify(execFile)('node', ['scripts/check_proofs.mjs', ...args], { cwd: dir, env }).catch((err) => err);
      const calls = fs.readFileSync(at('calls'), 'utf8').trim().split('\n').filter(Boolean).sort();
      assert.deepEqual(fs.readdirSync(at('tmp')), [], 'no unpacked file is left behind');
      return { code, calls, text: stdout + stderr };
    },
    record: () => JSON.parse(fs.readFileSync(at('public', 'data', 'proof-checks.json'), 'utf8')),
    synced: () => JSON.parse(fs.readFileSync(at('_fresh', 'proof-checks.json'), 'utf8')),
  };
  site.lean('v9.8.7');
  site.list(Object.keys(files).map((key) => ({ key, decl: 'good' })));
  for (const [key, content] of Object.entries(files)) if (content) site.put(key, content);
  return site;
}
const callsFor = (...keys) => keys.flatMap((key) => ['con-leche', 'con-ron'].map((name) => `${name} --verified ${key}.ndjson`)).sort();

const skip = process.platform === 'win32' && 'the stand-ins for con-ron and con-leche are shell scripts';

test('The record names the version of each file that a checker accepted, and only the other files are checked again', { skip }, async (t) => {
  const site = await setUp(t, { a: proofFile('a'), b: proofFile('b') });
  const first = await site.run();
  assert.equal(first.code, 0, first.text);
  assert.deepEqual(first.calls, callsFor('a', 'b'));
  const kernel = fs.readFileSync(path.join(site.dir, 'public', 'kernel.wasm'));
  assert.deepEqual(site.record(), {
    schema: 'ppl-proof-checks-v1',
    checkers: { nanoda_lib_hardened: `kernel.wasm sha256:${sha256(kernel)}`, con_ron_verified: 'leanprover/lean4:v9.8.7', con_leche_verified: 'leanprover/lean4:v9.8.7' },
    files: {
      a: { decl: 'good', gz_sha256: sha256(proofFile('a')), ...PASS },
      b: { decl: 'good', gz_sha256: sha256(proofFile('b')), ...PASS },
    },
  });
  assert.deepEqual((await site.run()).calls, [], 'nothing is new');

  // As after a publication by physproof-system: b is replaced, and nobody has run con-ron and con-leche on it.
  const before = site.record();
  site.put('b', proofFile('B'));
  const sync = await site.run('--sync', '_fresh');
  assert.equal(sync.code, 0, `it must not stop the sync: ${sync.text}`);
  assert.deepEqual(sync.calls, [], 'a sync has no Lean');
  assert.deepEqual(site.synced(), { ...before, files: { a: before.files.a, b: { decl: 'good', gz_sha256: sha256(proofFile('B')), nanoda_lib_hardened: 'pass' } } });
  for (const name of ['con-ron', 'con-leche']) assert.match(sync.text, new RegExp(`^::warning title=proof files::${name} has not accepted the current version of b\\..*check:proofs`, 'm'));
  assert.doesNotMatch(sync.text, /::warning.*nanoda_lib/);
  assert.deepEqual(site.record(), before, 'a sync leaves the record alone');

  // Once they have, it counts again.
  assert.deepEqual((await site.run()).calls, callsFor('b'));
  await site.run('--sync', '_fresh');
  assert.deepEqual(site.synced(), site.record());
  assert.deepEqual(site.synced().files.b, { decl: 'good', gz_sha256: sha256(proofFile('B')), ...PASS });

  // A file that is gone from the site does not count, whatever the record says about it.
  site.storage.delete('proofs/a.ndjson.gz');
  const { code, text } = await site.run();
  assert.equal(code, 1);
  assert.match(text, /con-ron has not accepted the current version of a$/m);
  await site.run('--sync', '_fresh');
  assert.deepEqual(Object.keys(site.synced().files), ['b']);
});

test('A result does not carry over to another theorem or to another build of a checker', { skip }, async (t) => {
  const site = await setUp(t, { a: proofFile('a'), b: proofFile('b') });
  await site.run();
  const { a, b } = site.record().files;

  // The list now says that b proves another theorem. It does not.
  site.list([{ key: 'a', decl: 'good' }, { key: 'b', decl: 'better' }]);
  await site.run('--sync', '_fresh');
  assert.deepEqual(site.synced().files, { a, b: { decl: 'better', gz_sha256: b.gz_sha256, nanoda_lib_hardened: 'rejected_or_err' } });
  const refused = await site.run();
  assert.equal(refused.code, 1);
  assert.match(refused.text, /b: nanoda_lib does not accept it: the file does not contain better/);
  assert.deepEqual(refused.calls, [], 'the other two would accept it, because they do not look for the theorem');
  site.list([{ key: 'a', decl: 'good' }, { key: 'b', decl: 'good' }]);
  await site.run();

  // The library moves to a new version of Lean, which brings its own con-ron and con-leche.
  site.lean('v9.9.0');
  const { calls, text } = await site.run();
  assert.deepEqual(calls, callsFor('a', 'b'));
  assert.doesNotMatch(text, /nanoda_lib accepts it/);
  assert.equal(site.record().checkers.con_ron_verified, 'leanprover/lean4:v9.9.0');

  // A new kernel.wasm: here the same code with a remark at the end, so only its hash differs.
  const other = Buffer.concat([fs.readFileSync(path.join(site.dir, 'public', 'kernel.wasm')), Buffer.from([0, 2, 1, 120])]);
  fs.writeFileSync(path.join(site.dir, 'public', 'kernel.wasm'), other);
  assert.doesNotMatch((await site.run()).text, /accepts it/, 'a build that is not in Git, such as one by `npm run verify`, changes nothing');
  const checksAgain = async (...args) => {
    const again = await site.run(...args);
    assert.deepEqual([again.text.match(/nanoda_lib accepts it/g)?.length, again.calls], [2, []]);
  };
  await checksAgain('--sync', '_fresh'); // the certificate of a sync names the build in the folder
  assert.equal(site.synced().checkers.nanoda_lib_hardened, `kernel.wasm sha256:${sha256(other)}`);
  site.git('add', 'public/kernel.wasm');
  await checksAgain();
  assert.equal(site.record().checkers.nanoda_lib_hardened, `kernel.wasm sha256:${sha256(other)}`);
  assert.deepEqual(site.record().files, { a, b });
});

test('A file that a checker does not accept, or that is missing, does not count', { skip }, async (t) => {
  const site = await setUp(t, {
    declined: proofFile('con-ron exits with 2'),
    failed: proofFile('con-ron exits with 3'),
    missing: null,
    packedTwice: Buffer.concat([proofFile(), proofFile()]),
    rejected: proofFile('con-leche exits with 1'),
  });
  const { code, text } = await site.run();
  assert.equal(code, 1);
  const results = Object.fromEntries(Object.entries(site.record().files).map(([key, { decl, gz_sha256, ...result }]) => [key, result]));
  assert.deepEqual(results, {
    declined: { ...PASS, con_ron_verified: 'declined' },
    failed: { ...PASS, con_ron_verified: 'rejected_or_err' },
    packedTwice: { nanoda_lib_hardened: 'rejected_or_err' },
    rejected: { ...PASS, con_leche_verified: 'rejected_or_err' },
  });
  for (const line of [
    'declined: con-ron does not accept it: con-ron: reason 2',
    'packedTwice: nanoda_lib does not accept it: cannot be unpacked',
    'nanoda_lib has not accepted the current version of missing, packedTwice',
    'con-ron has not accepted the current version of declined, failed, missing, packedTwice',
    'con-leche accepts 2 of 5 proofs',
  ]) assert.ok(text.includes(line), `${line}\n---\n${text}`);

  // Without a verdict there is no result.
  const before = site.record();
  site.put('missing', proofFile('con-ron is stopped'));
  const stopped = await site.run();
  assert.equal(stopped.code, 1);
  assert.match(stopped.text, /con-ron --verified .*missing\.ndjson/);
  assert.deepEqual(site.record(), before);
});

test('A new file can be checked before it goes online', { skip }, async (t) => {
  const site = await setUp(t, { a: proofFile('a'), b: null });
  const file = path.join(site.dir, 'b.ndjson.gz');
  fs.writeFileSync(file, proofFile('b'));
  const { code, calls } = await site.run(file);
  assert.deepEqual([code, calls], [0, callsFor('b')]);
  assert.deepEqual(Object.keys(site.record().files), ['b']);
  // Then it goes online, and the sync knows it already.
  site.put('b', proofFile('b'));
  await site.run('--sync', '_fresh');
  assert.deepEqual(site.synced().files.b, site.record().files.b);

  const unlisted = path.join(site.dir, 'c.ndjson.gz');
  fs.writeFileSync(unlisted, proofFile('c'));
  const refused = await site.run(unlisted);
  assert.equal(refused.code, 1);
  assert.match(refused.text, /public\/data\/proofs\.json has no proof with the key of .*c\.ndjson\.gz/);
});

test('A sync stops if it cannot download a file, and says what to install if con-ron is missing', { skip }, async (t) => {
  const site = await setUp(t, { a: proofFile('a') });
  const offline = await promisify(execFile)('node', ['scripts/check_proofs.mjs', '--sync', '_fresh'], { cwd: site.dir, env: { ...site.env, SYNC_URL: 'http://127.0.0.1:1' } }).catch((err) => err);
  assert.equal(offline.code, 1);
  assert.match(offline.stderr, /\/proof-a\.ndjson\.gz could not be downloaded/);
  assert.ok(!fs.existsSync(path.join(site.dir, '_fresh', 'proof-checks.json')));

  fs.rmSync(path.join(site.dir, 'elan'), { recursive: true });
  const { code, text } = await site.run();
  assert.equal(code, 1);
  assert.match(text, /con-ron is part of Lean\. Install it with: elan toolchain install leanprover\/lean4:v9\.8\.7/);
});

test('A sync gets the stored file, even if the site still has the previous one in its cache', async (t) => {
  const cache = new Map();
  const put = async ({ url }, response) => { cache.set(url, response); };
  Object.defineProperty(globalThis, 'caches', { configurable: true, value: { default: { put, match: async ({ url }) => cache.get(url)?.clone() } } });
  t.after(() => delete globalThis.caches);
  const storage = new Map([['proofs/a.ndjson.gz', 'previous']]);
  const site = await serveSite(t, storage);
  const get = async (headers) => (await fetch(`${site}/proof-a.ndjson.gz?nocache=1`, { headers })).text();
  assert.equal(await get({}), 'previous');
  storage.set('proofs/a.ndjson.gz', 'replaced');
  assert.equal(await get({}), 'previous', 'a visitor gets the copy from the cache');
  assert.equal(await get({ Authorization: `Bearer ${SYNC_TOKEN}` }), 'replaced');
});
