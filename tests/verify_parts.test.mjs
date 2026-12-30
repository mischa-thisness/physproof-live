import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const { scripts } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const CI = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');

// The commands that a script ends up running, with every `npm run` replaced by what it stands for.
const commandsOf = (name) =>
  scripts[name].split(' && ').flatMap((cmd) => {
    const inner = cmd === 'npm test' ? 'test' : cmd.match(/^npm run (\S+)$/)?.[1];
    return inner ? commandsOf(inner) : [cmd];
  });

test('the parts of the verify job run together exactly what `npm run verify` runs', () => {
  const parts = JSON.parse(CI.match(/^ {8}part: (\[.*\])$/m)[1]);
  assert.deepEqual([...commandsOf('build:wasm'), ...parts.flatMap(commandsOf)].sort(), commandsOf('verify').sort());
});

test('every part tests freshly built Wasm files, except the views, which run on the files that the site serves', () => {
  const steps = CI.split('\n  verify-part:\n')[1].split(/\n {2}\S/)[0].split('\n      - ');
  const build = steps.findIndex((step) => step.includes('npm run build:wasm'));
  assert.match(steps[build], /^ {8}if: matrix\.part != 'test:serial:views'$/m);
  assert.ok(build < steps.findIndex((step) => step.includes('npm run "$PART"')), 'built before the tests');
  assert.equal(steps.filter((step) => step.includes('build:wasm')).length, 1);
});

test('every test file is in exactly one of the test commands', () => {
  const files = fs.readdirSync(path.join(ROOT, 'tests')).filter((f) => f.endsWith('.test.mjs'));
  const runs = commandsOf('test').flatMap((cmd) => {
    const except = cmd.match(/"tests\/!\((.*)\)\.test\.mjs"$/)?.[1].split('|');
    return except ? files.filter((f) => !except.includes(f.slice(0, -'.test.mjs'.length))) : [...cmd.matchAll(/tests\/(\S+)/g)].map((m) => m[1]);
  });
  assert.deepEqual(runs.sort(), files.sort());
});

test('the verify job passes only if every part has passed', () => {
  const job = CI.split('\n  verify:\n')[1].split(/\n {2}\S/)[0];
  assert.match(job, /^ {4}needs: verify-part\n {4}if: \$\{\{ !cancelled\(\) && /m);
  assert.match(job, /RESULT: \$\{\{ needs\.verify-part\.result \}\}[^]*\[ "\$RESULT" = success \]/);
});
