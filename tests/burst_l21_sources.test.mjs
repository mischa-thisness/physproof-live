import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPTS = path.join(ROOT, 'scripts');
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';
const python = (code, input = null) => JSON.parse(execFileSync(PYTHON, ['-B', '-c', `import json, sys\nsys.path.insert(0, ${JSON.stringify(SCRIPTS)})\ndata = json.load(sys.stdin)\n${code}`], { input: JSON.stringify(input), encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 }));

test('the privacy scan finds a Windows home path with single and with doubled backslashes', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l21-scan-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const home = ['C:', 'Users', 'somebody', 'x'].join('\\');
  fs.writeFileSync(path.join(dir, 'a.txt'), home);
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ at: home }));
  fs.writeFileSync(path.join(dir, 'c.json'), JSON.stringify({ at: JSON.stringify(home) }));
  const [, findings] = python('from pathlib import Path\nimport privacy_scan\nprint(json.dumps(privacy_scan.scan(Path(data))))', dir);
  assert.deepEqual(findings.map((f) => f.split(':')[0]).sort(), ['a.txt', 'b.json', 'c.json']);
});

test('reading list: a retracted paper is recorded as retracted', () => {
  const retracted = (work) => python('import reading_lock as r\nprint(json.dumps(r.paper_from_crossref(data)["retracted"]))', work);
  for (const title of ['RETRACTED ARTICLE: On sets', 'RETRACTED: On sets', '[Retracted] On sets', 'Retraction Note: On sets', 'WITHDRAWN: On sets']) {
    assert.equal(retracted({ title: [title] }), true, title);
  }
  assert.equal(retracted({ title: ['On sets'], 'updated-by': [{ type: 'retraction' }] }), true);
  assert.equal(retracted({ title: ['On sets'], 'updated-by': [{ type: 'correction' }] }), false);
  assert.equal(retracted({ title: ['Retraction maps: a survey'] }), false);
});

test('reading list: the first author is looked for as a whole word', () => {
  const problem = (citation, author) => python('import reading_lock as r\nprint(json.dumps(r.reading_problem(data[0], {"authors": [data[1]], "year": 2020})))', [citation, author]);
  assert.equal(problem('Smith, On the reliability of proofs, 2020', 'Li, X'), 'is by Li, X');
  assert.equal(problem('Smith, On proofs, 2020', '李, 雷'), 'is by 李, 雷');
  for (const [citation, author] of [
    ['Li and Wu, On proofs, 2020', 'Li, X'],
    ["Li's proofs, 2020", 'Li, X'],
    ['李, On proofs, 2020', '李, 雷'],
    ['Olaya Castro, On proofs, 2020', 'Olaya-Castro, A.'],
    ['OBrien, On proofs, 2020', "O'Brien, A."],
    ['Schrödinger, On proofs, 2020', 'Schr\ufffddinger, E.'],
    ['van der Waals, On proofs, 2020', 'v. d. Waals, J.'],
  ]) assert.equal(problem(citation, author), null, citation);
});

test('copy counts: the recorded axiom scan keeps its own number, and verified papers are counted as such', () => {
  const counts = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/counts.json'), 'utf8'));
  const { scanned } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/lab-silicon.json'), 'utf8')).archaeology;
  const files = python(`import pathlib, sync_copy_counts as s
root = pathlib.Path(data)
truth = s.load_truth(root)
truth['proofs_total'] += 1
truth['mcp_tools'] += 1
truth['mcp_resources'] += 1
s.load_truth = lambda _: truth
written = {}
s.write_text = lambda _, rel, content: written.__setitem__(rel, content)
out, sys.stdout = sys.stdout, sys.stderr
s.run(root, True)
sys.stdout = out
print(json.dumps(written))`, ROOT);
  const prompt = files['public/agent-prompt.txt'];
  assert.match(prompt, new RegExp(`^${counts.mcp_tools + 1} Read-Only MCP Tools`, 'm'));
  assert.match(prompt, new RegExp(`^${counts.mcp_resources + 1} Static Resources:`, 'm'));
  const tips = files['crates/physproof-tips/src/catalog.rs'] ?? fs.readFileSync(path.join(ROOT, 'crates/physproof-tips/src/catalog.rs'), 'utf8');
  assert.ok(tips.includes(`${scanned}/${scanned} R2 closures scanned`) && tips.includes(`Audits ${scanned} exported R2`) && tips.includes(`"${scanned}-CLOSURE SCAN"`));
  assert.ok(tips.includes(`mapping ${counts.citations_verified} verified DOIs`));
});

test('copy counts: a source that lost its number stops the run instead of being replaced by a copy', () => {
  for (const [rel, pattern, reason] of [
    ['public/data/proofs.json', ' cone decls', 'cone decls'],
    ['public/data/meta.json', '"toolchain"', 'toolchain'],
  ]) {
    assert.equal(python(`import pathlib, sync_copy_counts as s
root, rel, pattern, reason = data
real = s.read_text
s.read_text = lambda r, name: real(r, name).replace(pattern, '"x"' if pattern.startswith('"') else '') if name == rel else real(r, name)
try:
    s.load_truth(pathlib.Path(root))
    print(json.dumps('no error'))
except RuntimeError as exc:
    print(json.dumps(reason in str(exc)))`, [ROOT, rel, pattern, reason]), true, rel);
  }
});

test('formalization.yaml: an online run without a schema checker fails, an offline run uses a local schema', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l21-schema-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const schema = path.join(dir, 'schema.json');
  fs.writeFileSync(schema, '{}');
  const [online, offline, offlineLocal, calls] = python(`import types, sync_formalization_yaml as s
calls = []
s.subprocess = types.SimpleNamespace(run=lambda cmd, **kw: calls.append(cmd) or types.SimpleNamespace(returncode=1, stdout='bad', stderr=''))
s.shutil = types.SimpleNamespace(which=lambda name: None)
online = s.validate_with_external_schema('f.yaml', 'https://example.org/s.json', False)
offline = s.validate_with_external_schema('f.yaml', 'https://example.org/s.json', True)
s.shutil = types.SimpleNamespace(which=lambda name: 'uvx' if name == 'uvx' else None)
local = s.validate_with_external_schema('f.yaml', data, True)
print(json.dumps([online[0], offline, local[0], calls]))`, schema);
  assert.equal(online, false);
  assert.deepEqual(offline, [true, 'builtin-v0.4-only']);
  assert.equal(offlineLocal, false);
  assert.deepEqual(calls, [['uvx', '--offline', 'check-jsonschema', '--schemafile', schema, 'f.yaml']]);
});
