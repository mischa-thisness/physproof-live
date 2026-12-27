import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('--single fails when there is nothing to check and does not report checks that did not run', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l22-single-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const empty = path.join(dir, 'empty');
  fs.mkdirSync(empty);
  const file = path.join(dir, 'nothing.json');
  const report = path.join(dir, 'report.out');
  const run = (target) => {
    const r = spawnSync(process.env.PYTHON || 'python3', [
      path.join(ROOT, 'scripts', 'verify_dossiers.py'), '--physproof-dir', dir, '--system-dir', dir, '--single', target, '--json-report', report,
    ], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
    return { ...r, report: JSON.parse(fs.readFileSync(report, 'utf8')) };
  };
  for (const text of ['{}', '[]']) {
    fs.writeFileSync(file, text);
    const r = run(file);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /holds no dossier/);
  }
  const r = run(empty);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /no dossier JSON files/);
  for (const key of ['negative_controls', 'hygiene_ok', 'gate15']) assert.equal(r.report[key], null, key);
});
