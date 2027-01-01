import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const PY = process.platform === 'win32' ? 'python' : 'python3';
const GATE = path.join(ROOT, 'scripts', 'docs_gate.py');

/** A small repository with one figure, one graded claim, one shared text and one link. */
function makeRepo(changes = {}, config = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docs-gate-'));
  const authorship = fs.readFileSync(path.join(ROOT, 'docs/shared/authorship.md'), 'utf8').trim();
  const files = {
    'items.txt': 'a\nb\nc\n',
    'README.md': `It holds 3 items. See [items](items.txt).\n\nThis is not a “verified chip”.\n\n<!-- shared:authorship:start -->\n${authorship}\n<!-- shared:authorship:end -->\n`,
    'docs/CLAIMS.md': '| Phrase | Grade | Evidence |\n| :--- | :--- | :--- |\n| “not a “verified chip”” | not claimed | [list](../items.txt) |\n',
    'docs/docs-gate.json': JSON.stringify({
      prose: ['README.md'],
      facts: [{ name: 'items', command: 'grep -c "" items.txt', patterns: ['holds (\\d+) items'] }],
      mutants: [{ name: 'a wrong count', check: 'facts', file: 'README.md', find: 'holds {{items}} items', replace: 'holds 9 items' }],
      ...config,
    }),
    ...changes,
  };
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  }
  execFileSync('git', ['init', '-q'], { cwd: dir });
  execFileSync('git', ['add', '-A'], { cwd: dir });
  return dir;
}

const gate = (command, dir) => spawnSync(PY, [GATE, command, '--repo', dir], { encoding: 'utf8' });

test('docs_gate corrects a figure, and then finds nothing wrong', () => {
  const dir = makeRepo();
  fs.writeFileSync(path.join(dir, 'README.md'), fs.readFileSync(path.join(dir, 'README.md'), 'utf8').replace('holds 3', 'holds 2'));
  assert.notEqual(gate('check', dir).status, 0, 'the old figure must fail');
  assert.equal(gate('write', dir).status, 0);
  assert.match(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), /holds 3 items/);
  const run = gate('check', dir);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const mutants = gate('mutants', dir);
  assert.equal(mutants.status, 0, mutants.stdout + mutants.stderr);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('docs_gate notices a strong word without a grade, a changed shared text and a dead link', () => {
  for (const [name, from, to] of [
    ['claims', 'It holds', 'Our tamper-proof box holds'],
    ['shared', 'No human peer review is claimed', 'Experts reviewed it'],
    ['links', '](items.txt)', '](nothing.txt)'],
  ]) {
    const dir = makeRepo();
    gate('write', dir);
    const file = path.join(dir, 'README.md');
    const text = fs.readFileSync(file, 'utf8');
    assert.ok(text.includes(from), from);
    fs.writeFileSync(file, text.replace(from, to));
    const run = gate('check', dir);
    assert.notEqual(run.status, 0, name);
    assert.match(run.stdout + run.stderr, new RegExp(`${name}:`), name);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('docs_gate holds the metadata for the permanent archive to CITATION.cff', () => {
  const cff = (author, licence = 'MIT') => `cff-version: 1.2.0\ntitle: "Three items"\nauthors:\n${author}\nlicense: ${licence}\n`;
  const PERSON = '  - family-names: Carberry\n    given-names: Josiah\n    orcid: "https://orcid.org/0000-0002-1825-0097"';
  const data = {
    upload_type: 'software', title: 'Three items', creators: [{ name: 'Carberry, Josiah', orcid: '0000-0002-1825-0097' }],
    description: '<p>A list.</p>', access_right: 'open', license: 'mit', language: 'eng', keywords: ['list'], related_identifiers: [],
  };
  const findings = (changes, citation = cff(PERSON), config = {}) => {
    const archive = typeof changes === 'string' ? changes : JSON.stringify({ ...data, ...changes });
    const dir = makeRepo({ 'CITATION.cff': citation, '.zenodo.json': archive }, config);
    gate('write', dir);
    const run = gate('check', dir);
    fs.rmSync(dir, { recursive: true, force: true });
    assert.equal(run.status, run.stdout.includes('archive: ') ? 1 : 0, run.stdout + run.stderr);
    return run.stdout;
  };
  const single = [{ name: 'Josiah' }];
  const vendored = { archive: { license: 'apache-2.0' } };
  assert.match(findings({}), /archive pass/);
  assert.match(findings({ creators: single }, cff('  - name: Josiah\n    website: "https://example.org"')), /archive pass/);
  assert.match(findings({ creators: single }, cff('  - given-names: Josiah')), /archive pass/);
  assert.match(findings({ license: 'apache-2.0', description: '<p>Own files: CC0 1.0.</p>' }, cff(PERSON, 'CC0-1.0'), vendored), /archive pass/);
  assert.match(findings({ communities: [{ identifier: 'physproof' }] }), /archive pass/);
  for (const [changes, expected, citation, config] of [
    ['{', /not valid JSON/],
    [{ title: 'Four items' }, /the title is “Four items”/],
    [{ creators: single }, /the creators are/],
    [{ creators: [{ name: 'Carberry, Josiah' }] }, /the creators are/],
    [{ creators: [{ name: 'Carberry, Josiah', orcid: '0000-0002-1825-0098' }] }, /0098 is not an ORCID iD/, cff(PERSON.replace('0097', '0098'))],
    [{ license: 'apache-2.0' }, /does not name CC0-1\.0/, cff(PERSON, 'CC0-1.0'), vendored],
    [{ license: 'cc0-1.0' }, /expected apache-2\.0/, cff(PERSON, 'CC0-1.0'), vendored],
    [{ license: 'cc-by-4.0', description: '<p>MIT</p>' }, /expected mit/],
    [{ version: '1.0' }, /version is not expected/],
    [{ language: undefined }, /language is missing/],
    [{ communities: [] }, /communities must be a non-empty list/],
    [{ communities: [{ identifier: 'Bad Slug' }] }, /communities must be a non-empty list/],
    [{ description: '<p>Write to josiah@example.org.</p>' }, /email address/],
    [{ description: '<script>x</script>' }, /<script> is not among/],
  ]) assert.match(findings(changes, citation, config), expected);
});

test('the hygiene gate finds the headline table in README.md or docs/ATLAS.md, and notices a wrong one in either', () => {
  const py = `
import sys, pathlib, tempfile
from collections import defaultdict
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import check_lean_hygiene as h

LEDGER = 'theorem_entry (grade := whole)\\ntheorem_entry (grade := toy_model)\\nassert_headline_scope_count 2\\n'
TRUST = '- **Headline Scope Grades**: **2** pillar headlines (\`whole=1\`, \`clauses=0\`, \`special_case=0\`, \`conditional_on=0\`, \`toy_model=1\`, \`refutes=0\`) verified at compile time'
TABLE = 'Complete {}-Headline Graded Scope Ledger (all: 1 <code>whole</code> · 0 <code>clauses</code> · 0 <code>special_case</code> · 0 <code>conditional_on</code> · 1 <code>toy_model</code>)'

def run(readme, atlas):
    repo = pathlib.Path(tempfile.mkdtemp())
    (repo / 'PhysProof/Validation').mkdir(parents=True); (repo / 'docs').mkdir()
    (repo / 'PhysProof/Validation/HeadlineScopeLedger.lean').write_text(LEDGER)
    (repo / 'README.md').write_text(readme, encoding='utf-8'); (repo / 'docs/ATLAS.md').write_text(atlas, encoding='utf-8')
    (repo / 'TRUST.md').write_text(TRUST)
    v = defaultdict(list); h.check_trust_md_parity(repo, v); return dict(v)

print(run(TABLE.format(2), 'x'))
print(run('x', TABLE.format(2)))
print('missing' in str(run('x', 'x')), 'docs/ATLAS.md headline' in str(run(TABLE.format(2), TABLE.format(3))), 'README.md headline' in str(run(TABLE.format(3), 'x')))
`;
  const lines = execFileSync(PY, ['-c', py], { encoding: 'utf8' }).trim().split('\n');
  assert.deepEqual(lines, ['{}', '{}', 'True True True']);
});
