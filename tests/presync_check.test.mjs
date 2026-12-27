// The pre-push check runs the corpus sync's scripts on throwaway copies. Stand-in repositories with tiny versions of those
// scripts keep this fast; the pushes and the installed hook are real.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const SCRIPT = path.resolve(import.meta.dirname, '..', 'scripts', 'presync_check.py');
const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));
const ENV = { ...clean, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull,
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const write = (dir, files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } };
const commit = (dir, files) => { write(dir, files); git(dir, 'add', '-A'); git(dir, 'commit', '-qm', 'c'); return git(dir, 'rev-parse', 'HEAD'); };
const run = (cwd, cmd, ...args) => { const r = spawnSync(cmd, args, { cwd, encoding: 'utf8', env: { ...ENV, TMPDIR: path.join(path.dirname(cwd), 'tmp') } }); return { code: r.status, out: r.stdout + r.stderr }; };

const STUBS = {
  'scripts/check_lean_hygiene.py': 'import sys\nprint("vendor audit" if "--vendor-audit" in sys.argv else "no vendor audit")\nsys.exit("sorry" in open("_physproof_src/PhysProof/A.lean").read())\n',
  // Read only where `check-jsonschema` is installed, as it is in the sync job.
  'scripts/formalization.schema.json': '{"type": "object"}\n',
  'scripts/extract_physproof.py': 'import sys\nopen(sys.argv[sys.argv.index("--forge-dir") + 1] + "/README.md")\nopen("_fresh/env-manifest.json", "w").write("{}")\n',
  'scripts/verify_dossiers.py': 'import pathlib, sys\nopen("_fresh/env-manifest.json")\n'
    + 'm = {p.stem for p in pathlib.Path("_physproof_src/PhysProof").glob("*.lean")} - {p.stem for p in pathlib.Path("dossiers").glob("*.json")}\n'
    + 'if m:\n    print(f"ERRORS (1):\\n  - [Gate 21] {len(m)} committed .lean module(s) missing dossiers: {sorted(m)}\\nFAILED")\n    sys.exit(1)\n',
};

/** A stand-in for the pin checker in physproof-forge: each pin holds the text its file must have. */
const GUARD = 'import json, pathlib, sys\nrepo, pins = sys.argv[sys.argv.index("--repo") + 1], sys.argv[sys.argv.index("--pins-dir") + 1]\n'
  + 'found = sorted(pathlib.Path(pins).rglob("*.pin.json"))\nbad = 0\nfor f in found:\n    d = json.loads(f.read_text())\n'
  + '    if (pathlib.Path(repo) / d["file"]).read_text() != d["text"]:\n        bad = 1\n        print(f"STATEMENT_AND_DEFS_PIN VERIFICATION FAILED ({f.name}):\\n  - mismatch for {d[\'file\']}")\n'
  + 'sys.exit(bad if found else 2)\n';
const PIN = 'PhysProof/Validation/pins/a.pin.json';
const pinFor = (text) => JSON.stringify({ file: 'PhysProof/A.lean', text });

/** PhysProof and the three repositories the check reads, side by side, each with a bare remote under a `github.com` folder. */
function setup(t) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pp-presync-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  fs.mkdirSync(path.join(tmp, 'tmp')); // the check's own temporary folder, so other runs on this machine are not seen
  const make = (name, files) => {
    const bare = path.join(tmp, 'github.com', `${name}.git`), dir = path.join(tmp, name);
    execFileSync('git', ['init', '-q', '--bare', '-b', 'main', bare], { env: ENV });
    execFileSync('git', ['init', '-q', '-b', 'main', dir], { env: ENV });
    git(dir, 'remote', 'add', 'origin', bare);
    commit(dir, files);
    git(dir, 'push', '-q', '-u', 'origin', 'main');
    return dir;
  };
  const live = make('physproof-live', { ...STUBS, 'scripts/presync_check.py': fs.readFileSync(SCRIPT, 'utf8'), 'dossiers/A.json': '{}' });
  const system = make('physproof-system', { 'README.md': 's' });
  const forge = make('physproof-forge', { 'guards/rsi_guard.py': GUARD, 'README.md': 'f' });
  const pp = make('PhysProof', { 'PhysProof/A.lean': 'theorem a', [PIN]: pinFor('theorem a'), 'citation_lock.json': '{}', 'formalization.yaml': 'version: 1\n', 'vendor/v.lean': 'v' });
  const check = (...args) => run(live, 'python3', 'scripts/presync_check.py', ...args);
  const onGitHub = (dir) => git(dir, 'ls-remote', 'origin', 'refs/heads/main').split('\t')[0];
  return { tmp, live, system, forge, pp, check, onGitHub };
}

test('A push to PhysProof main is stopped until its dossier is on physproof-live main', (t) => {
  const { live, pp, check, onGitHub } = setup(t);
  assert.equal(check('--install-hook').code, 0);
  assert.equal(check('--install-hook').code, 0, 'installing again is harmless');
  const before = onGitHub(pp);

  commit(pp, { 'PhysProof/B.lean': 'theorem b' });
  fs.writeFileSync(path.join(pp, 'draft.lean'), 'uncommitted');
  const blocked = run(pp, 'git', 'push', 'origin', 'main');
  assert.notEqual(blocked.code, 0);
  assert.match(blocked.out, /missing dossiers: \['B'\]/);
  assert.match(blocked.out, /push physproof-live first/);
  assert.equal(onGitHub(pp), before, 'nothing reached GitHub');

  // A dossier that is committed but not pushed satisfies --live-ref HEAD, never the push itself.
  commit(live, { 'dossiers/B.json': '{}' });
  const early = check('--live-ref', 'HEAD');
  assert.equal(early.code, 0, early.out);
  assert.notEqual(run(pp, 'git', 'push', 'origin', 'main').code, 0, 'physproof-live has to be pushed first');

  git(live, 'push', '-q', 'origin', 'main');
  const pushed = run(pp, 'git', 'push', 'origin', 'main');
  assert.equal(pushed.code, 0, pushed.out);
  assert.match(pushed.out, /already passed/, 'the earlier pass is reused');
  assert.equal(onGitHub(pp), git(pp, 'rev-parse', 'HEAD'));
  assert.equal(fs.readFileSync(path.join(pp, 'draft.lean'), 'utf8'), 'uncommitted');
});

test('The hook only checks pushes to main on GitHub, and works from a linked worktree', (t) => {
  const { tmp, live, pp, check, onGitHub } = setup(t);
  check('--install-hook');
  const other = path.join(tmp, 'zima.git');
  execFileSync('git', ['init', '-q', '--bare', other], { env: ENV });
  git(pp, 'remote', 'add', 'zima', other);

  const wt = path.join(tmp, 'wt');
  git(pp, 'worktree', 'add', '-q', '--detach', wt);
  commit(wt, { 'PhysProof/B.lean': 'theorem b' });
  assert.equal(run(wt, 'git', 'push', 'zima', 'HEAD:refs/heads/main').code, 0, 'another remote is not checked');
  assert.equal(run(wt, 'git', 'push', 'origin', 'HEAD:refs/heads/topic').code, 0, 'another branch is not checked');
  const liveHead = git(live, 'rev-parse', 'HEAD');
  const blocked = run(wt, 'git', 'push', 'origin', 'HEAD:main');
  assert.notEqual(blocked.code, 0);
  assert.match(blocked.out, /missing dossiers: \['B'\]/);
  assert.equal(git(live, 'rev-parse', 'HEAD'), liveHead);
  assert.equal(git(live, 'status', '--porcelain'), '');
  assert.notEqual(onGitHub(pp), git(wt, 'rev-parse', 'HEAD'));
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'tmp')), [], 'the copies are removed');
});

test('A push that changes a pinned proof is stopped until its pin is refreshed', (t) => {
  const { forge, pp, check, onGitHub } = setup(t);
  check('--install-hook');
  const before = onGitHub(pp);
  commit(pp, { 'PhysProof/A.lean': 'theorem a, weaker' });
  const blocked = run(pp, 'git', 'push', 'origin', 'main');
  assert.notEqual(blocked.code, 0);
  assert.match(blocked.out, /FAILED pinned proofs/);
  assert.match(blocked.out, /mismatch for PhysProof\/A\.lean/);
  assert.match(blocked.out, /would fail PhysProof's own CI$/m, 'the corpus sync does not check pins');
  assert.match(blocked.out, /Review the listed definitions first/);
  assert.equal(onGitHub(pp), before, 'nothing reached GitHub');

  commit(pp, { [PIN]: pinFor('theorem a, weaker') });
  const pushed = run(pp, 'git', 'push', 'origin', 'main');
  assert.equal(pushed.code, 0, pushed.out);
  assert.equal(onGitHub(pp), git(pp, 'rev-parse', 'HEAD'));

  // A pass holds for one exact set of commits. The sync also publishes figures that it reads in physproof-forge.
  assert.match(check().out, /already passed/);
  commit(forge, { 'README.md': 'new docs' });
  git(forge, 'push', '-q', 'origin', 'main');
  const again = check();
  assert.equal(again.code, 0, again.out);
  assert.doesNotMatch(again.out, /already passed/);
  commit(forge, { 'guards/rsi_guard.py': 'import sys\nsys.exit("stricter")\n' });
  git(forge, 'push', '-q', 'origin', 'main');
  assert.equal(check().code, 1, 'a changed guard is run again');

  git(forge, 'revert', '--no-edit', 'HEAD');
  git(forge, 'push', '-q', 'origin', 'main');
  git(pp, 'rm', '-q', PIN);
  git(pp, 'commit', '-qm', 'no pins');
  assert.equal(check().code, 1, 'removing every pin is not a pass');
});

test('A failing stage is reported, and a check that cannot run never counts as a pass', (t) => {
  const { tmp, pp, check } = setup(t);
  commit(pp, { 'PhysProof/A.lean': 'sorry', 'vendor/v.lean': 'changed' });
  const hygiene = check();
  assert.equal(hygiene.code, 1, hygiene.out);
  assert.match(hygiene.out, /FAILED Lean hygiene/);
  assert.match(hygiene.out, /^vendor audit$/m, 'changed vendor files are audited');
  commit(pp, { 'vendor/v.lean': 'v' });
  assert.match(check().out, /^no vendor audit$/m, 'unchanged vendor files are not');

  commit(pp, { 'PhysProof/A.lean': 'theorem a' });
  check('--install-hook');
  fs.renameSync(path.join(tmp, 'github.com', 'physproof-live.git'), path.join(tmp, 'gone.git'));
  assert.equal(check().code, 2);
  const push = run(pp, 'git', 'push', 'origin', 'main');
  assert.notEqual(push.code, 0);
  assert.match(push.out, /could not run/);

  const hook = path.join(pp, '.git', 'hooks', 'pre-push');
  fs.writeFileSync(hook, '#!/bin/sh\necho mine\n');
  assert.equal(check('--install-hook').code, 2, "someone else's hook is left alone");
  assert.match(fs.readFileSync(hook, 'utf8'), /echo mine/);
});

test('Copies are kept on disk, removed when a run is cut off, and old leftovers are cleared', async (t) => {
  const { tmp, live, pp } = setup(t);
  const cache = path.join(tmp, 'cache', 'physproof-checks');
  const { TMPDIR: _unused, ...noTmp } = ENV;
  const env = { ...noTmp, XDG_CACHE_HOME: path.join(tmp, 'cache') };
  const old = path.join(cache, 'physproof-presync-old'), fresh = path.join(cache, 'physproof-presync-fresh'), other = path.join(cache, 'something-else');
  for (const d of [old, fresh, other]) write(d, { 'live/file': 'x' });
  const longAgo = new Date(Date.now() - 24 * 3600 * 1000);
  for (const d of [old, other]) fs.utimesSync(d, longAgo, longAgo);

  commit(live, { 'scripts/check_lean_hygiene.py': 'import pathlib, time\npathlib.Path("started").touch()\ntime.sleep(60)\n' });
  git(live, 'push', '-q', 'origin', 'main');
  const proc = spawn('python3', ['scripts/presync_check.py'], { cwd: live, env, stdio: 'ignore' });
  const ended = new Promise((resolve) => proc.on('exit', (code) => resolve(code)));
  t.after(() => proc.kill('SIGKILL'));
  const running = () => fs.readdirSync(cache).filter((f) => fs.existsSync(path.join(cache, f, 'live', 'started')));
  for (let i = 0; i < 400 && !running().length; i++) await new Promise((r) => setTimeout(r, 50));
  assert.equal(running().length, 1, 'the copy is under the cache folder, not /tmp');
  assert.ok(!fs.existsSync(old), 'an old leftover is removed');
  const t0 = Date.now();
  proc.kill('SIGTERM');
  assert.equal(await ended, 143);
  assert.ok(Date.now() - t0 < 20_000, 'it does not wait for the running stages');
  assert.deepEqual(fs.readdirSync(cache).sort(), ['physproof-presync-fresh', 'something-else'], 'its own copy is gone; a recent one and other files stay');
  assert.ok(!fs.existsSync(path.join(pp, '.git', 'physproof-presync-passed')), 'a run that was cut off is not a pass');
});

test('A signal that does not wake the waiting main thread still ends the run at once', { skip: !fs.existsSync('/proc/self/task') && 'needs Linux' }, (t) => {
  const { tmp, live } = setup(t);
  // Sent to another thread of the check, the signal leaves the main thread asleep. The same happens, rarely, when it comes just before the wait.
  commit(live, { 'scripts/check_lean_hygiene.py': 'import ctypes, os, signal, time\ntime.sleep(1)\npid = os.getppid()\n'
    + 'tid = next(int(i) for i in os.listdir(f"/proc/{pid}/task") if int(i) != pid)\n'
    + 'assert ctypes.CDLL(None).tgkill(pid, tid, signal.SIGTERM) == 0\ntime.sleep(60)\n' });
  git(live, 'push', '-q', 'origin', 'main');
  const t0 = Date.now();
  const { code, out } = run(live, 'python3', 'scripts/presync_check.py');
  assert.equal(code, 143, out);
  assert.ok(Date.now() - t0 < 20_000, 'it does not wait for the running stages');
  assert.deepEqual(fs.readdirSync(path.join(tmp, 'tmp')), [], 'the copies are removed');
});

test('A stage that starts while the run is being cut off ends at once too', () => {
  const code = `import signal, subprocess, sys, time
sys.path.insert(0, ${JSON.stringify(path.dirname(SCRIPT))})
import presync_check as p
real = subprocess.Popen
def late(*args, **kwargs):  # stop() ran after the last look at _stopping
    signal.signal(signal.SIGTERM, signal.SIG_IGN)
    p._stopping.set()
    return real(*args, **kwargs)
subprocess.Popen = late
t0 = time.monotonic()
print(p.run_stage("late", p.Path("."), [sys.executable, "-c", "import time; time.sleep(60)"])[1], time.monotonic() - t0 < 20)`;
  assert.equal(execFileSync('python3', ['-B', '-c', code], { encoding: 'utf8' }).trim(), 'False True');
});
