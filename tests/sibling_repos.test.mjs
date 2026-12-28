// The offline checks compare the site with neighbouring repositories. These tests pin down which version they read.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { siblingFiles } from './helpers/siblings.mjs';

const SCRIPTS = path.resolve(import.meta.dirname, '..', 'scripts');
// Git sets GIT_DIR and friends while a hook runs. Left in place, the commands below would change this repository.
const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
const ENV = { ...clean, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull,
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: ENV }).trim();
const commit = (dir, file) => { fs.writeFileSync(path.join(dir, file), file); git(dir, 'add', file); git(dir, 'commit', '-qm', file); };

/** What scripts/sibling_repos.py reads for `repo`: the files it sees and whether it used a copy. */
function pythonView(repo) {
  const code = 'import sys, json, pathlib; sys.path.insert(0, sys.argv[1]); import sibling_repos as s\n'
    + 'd, note = s.reference_checkout(pathlib.Path(sys.argv[2]))\n'
    + 'print(json.dumps({"files": sorted(p.name for p in d.iterdir() if p.name != ".git"), "copy": str(d) != sys.argv[2], "dir": str(d), "note": note}))';
  return JSON.parse(execFileSync('python3', ['-c', code, SCRIPTS, repo], { encoding: 'utf8', env: ENV }));
}

test('Checks read origin/main only when a neighbouring checkout is purely behind it', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-siblings-'));
  try {
    const origin = path.join(tmp, 'origin');
    fs.mkdirSync(origin);
    git(origin, 'init', '-q', '-b', 'main');
    commit(origin, 'old.md');
    const clone = (name) => { git(tmp, 'clone', '-q', origin, name); return path.join(tmp, name); };
    const [behind, ahead, diverged] = ['behind', 'ahead', 'diverged'].map(clone);
    commit(origin, 'new.md');
    git(origin, 'rm', '-q', 'old.md');
    git(origin, 'commit', '-qm', 'remove old.md');
    const current = clone('current');
    for (const d of [behind, diverged]) git(d, 'fetch', '-q', 'origin');
    for (const d of [ahead, diverged]) commit(d, 'mine.md');
    fs.writeFileSync(path.join(behind, 'draft.md'), 'uncommitted');
    const before = git(behind, 'status', '--short') + git(behind, 'rev-parse', 'HEAD');

    const cases = [
      [behind, { copy: true, has: ['new.md'], not: ['old.md', 'draft.md'] }],
      [current, { copy: false, has: ['new.md'], not: ['old.md'] }],
      [ahead, { copy: false, has: ['old.md', 'mine.md'], not: ['new.md'] }],
      [diverged, { copy: false, has: ['old.md', 'mine.md'], not: ['new.md'] }],
      [origin, { copy: false, has: ['new.md'], not: ['old.md'] }],
    ];
    for (const [dir, want] of cases) {
      const name = path.basename(dir), js = siblingFiles(dir), py = pythonView(dir);
      assert.equal(py.copy, want.copy, `${name}: python uses a copy`);
      assert.equal(js.version.startsWith('origin/main'), want.copy, `${name}: js reads origin/main`);
      assert.equal(py.note !== '', want.copy, `${name}: a replaced checkout is always reported`);
      for (const f of want.has) assert.ok(js.has(f) && py.files.includes(f), `${name} must have ${f}`);
      for (const f of want.not) assert.ok(!js.has(f) && !py.files.includes(f), `${name} must not have ${f}`);
      if (want.copy) assert.ok(!fs.existsSync(py.dir), 'the throwaway copy is removed');
    }
    assert.equal(git(behind, 'status', '--short') + git(behind, 'rev-parse', 'HEAD'), before, 'the checkout itself is never changed');
    assert.equal(siblingFiles(path.join(tmp, 'nowhere')), null);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
