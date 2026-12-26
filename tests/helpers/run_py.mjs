import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

/** Runs Python code that can import the modules in `scripts/`, and returns the JSON it prints. */
export function runPy(code) {
  const res = spawnSync('python3', ['-c', code], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, PYTHONPATH: path.join(ROOT, 'scripts') },
  });
  assert.equal(res.status, 0, `Python failed:\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
  return JSON.parse(res.stdout.trim());
}
