import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SCRIPTS = fileURLToPath(new URL('../scripts', import.meta.url));
const code = `import json, sys
sys.path.insert(0, sys.argv[1])
from extract_physproof import extract_module_docstring
print(json.dumps([extract_module_docstring(source) for source in json.load(sys.stdin)]))`;
const summaries = (...sources) => JSON.parse(execFileSync('python3', ['-B', '-c', code, SCRIPTS], { encoding: 'utf8', input: JSON.stringify(sources) }));

test('a module header of up to 240 characters is shown whole', () => {
  const header = `Title — ${'word '.repeat(46)}ab`;
  assert.equal(header.length, 240);
  assert.deepEqual(summaries(`/-! ${header} -/\n`, `/-!\n# Title\n\n${header}\n-/\n`), [header, header]);
});

test('a longer module header ends after a whole word, with an ellipsis', () => {
  const [summary] = summaries(`/-! Title — ${'word, '.repeat(60)}-/\n`);
  assert.ok(summary.length <= 240, `${summary.length} characters`);
  assert.match(summary, /word…$/);
});
