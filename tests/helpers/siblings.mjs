// Which version of a neighbouring repository a test should compare against. Same rule as scripts/sibling_repos.py:
// the site is built from GitHub's main, so a checkout that is merely behind is read at origin/main instead of on disk.
// A checkout with commits of its own is used as it is. Never writes to the checkout.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const git = (dir, ...args) => {
  const r = spawnSync('git', ['-C', dir, ...args], { encoding: 'utf8', maxBuffer: 64 << 20 });
  return r.status === 0 ? r.stdout.trim() : null;
};

/** The files as they are on disk. Always right for this repository itself. */
export const filesOnDisk = (dir) => ({
  has: (rel) => { const full = path.join(dir, rel); return fs.existsSync(full) && fs.statSync(full).isFile(); },
  version: 'local checkout',
});

/** { has(relPath), version } for the neighbouring repository in `dir`, or null when it is not there. */
export function siblingFiles(dir) {
  if (!fs.existsSync(dir)) return null;
  const counts = fs.existsSync(path.join(dir, '.git')) ? git(dir, 'rev-list', '--left-right', '--count', 'HEAD...origin/main') : null;
  const [ahead, behind] = (counts || '0 0').split(/\s+/).map(Number);
  if (behind > 0 && ahead === 0) {
    const files = new Set(git(dir, '-c', 'core.quotePath=false', 'ls-tree', '-r', '--name-only', 'origin/main').split('\n'));
    return { has: (rel) => files.has(rel), version: `origin/main, because the local checkout is ${behind} commit(s) behind` };
  }
  return filesOnDisk(dir);
}
