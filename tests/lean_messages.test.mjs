import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { storiesFromDispatches } from '../public/live_stories.js';
import { moduleOfLeanLine } from '../src/lean_line.ts';

const SCRIPTS = path.resolve(import.meta.dirname, '..', 'scripts');
const python = (code, input) => JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-c', `import json, sys\nsys.path.insert(0, ${JSON.stringify(SCRIPTS)})\nimport physproof_streamd as s\ndata = json.load(sys.stdin)\n${code}`], { input: JSON.stringify(input), encoding: 'utf8' }));

const LINES = [
  '$ lake build PhysProof',
  '✔ [19/62] Built Cache.Location (436ms)',
  'info: PhysProof/A.lean:9:0: \'PhysProof.A.b\' depends on axioms: [propext,',
  ' Classical.choice,',
  ' Quot.sound]',
  '✖ [20/62] Building PhysProof.Bad (1.0s)',
  'error: PhysProof/Bad.lean:3:1: unsolved goals',
  'x : ℝ',
  '',
  '⊢ x = x',
  'error: Lean exited with code 1',
  "'PhysProof.C.d' depends on axioms: [propext,",
  ' Quot.sound]',
  'a line that belongs to nothing',
  'warning: vendor/openai-math/OAI/Number/Pi.lean:8:100: This line exceeds the 100 character limit',
  'Note: This linter can be disabled',
  'Some required targets logged failures:',
  '- PhysProof.Bad',
  'error: build failed',
];

test('one Lean message is one event, and no line is lost or changed', () => {
  const messages = python(`j = s.LeanMessageJoiner()
out = [m for line in data for m in j.add(line)] + j.flush()
print(json.dumps(out))`, LINES);
  assert.deepEqual(messages.map((m) => m.split('\n').length), [1, 1, 3, 1, 4, 1, 2, 1, 2, 2, 1]);
  assert.equal(messages.join('\n'), LINES.join('\n'));
});

test('a very long message is cut into parts, not shortened', () => {
  const lines = ['error: PhysProof/Bad.lean:3:1: unsolved goals', ...Array.from({ length: 900 }, (_, i) => `h${i} : ${'x'.repeat(100)}`)];
  const messages = python(`j = s.LeanMessageJoiner()
print(json.dumps([m for line in data for m in j.add(line)] + j.flush()))`, lines);
  assert.ok(messages.length > 1);
  assert.equal(messages.join('\n'), lines.join('\n'));
});

test('sender and server name the file from the line itself', () => {
  const cases = {
    '✔ [19/62] Built Cache.Location (436ms)': 'Cache.Location',
    '⚠ [18264/18477] Ran PhysProof.Analysis.Spectrum:irArts': 'PhysProof.Analysis.Spectrum',
    '✖ [2/9] (Optional) Building PhysProof.Bad (1.0s)': 'PhysProof.Bad',
    'error: PhysProof/Bad.lean:3:1: unsolved goals in PhysProof.Other.thing': 'PhysProof.Bad',
    'warning: vendor\\openai-math\\OAI\\Number\\Pi.lean: imports `Mathlib.Analysis`': 'OAI.Number.Pi',
    'warning: ././.lake/packages/mathlib/Mathlib/Logic/Basic.lean:3:1: deprecated': 'Mathlib.Logic.Basic',
    'Build completed successfully (62 jobs).': '',
  };
  assert.deepEqual(python('print(json.dumps([s.module_of_line(t) for t in data]))', Object.keys(cases)), Object.values(cases));
  assert.deepEqual(Object.keys(cases).map(moduleOfLeanLine), Object.values(cases));
});

test('streaming a command sends whole messages, also when the command goes quiet after one', () => {
  const sent = python(`posts = []
s.post_batch = lambda endpoint, token, payload: posts.append((s.time.monotonic(), json.loads(json.dumps(payload)))) or {}
script = "import time\\nprint('error: PhysProof/Bad.lean:3:1: no', flush=True)\\nprint('more', flush=True)\\ntime.sleep(1.6)\\nprint('✔ [1/2] Built PhysProof.Good (1s)')"
sys.stdout, real = sys.stderr, sys.stdout
rc = s.stream_command(f"{sys.executable} -c {s_quote(script)}", 'x', 't', 'r', [])
sys.stdout = real
print(json.dumps([rc, [(round(t - posts[0][0], 1), [(e.get('module'), e['text']) for e in p['events']]) for t, p in posts]]))`.replace('s_quote(script)', "__import__('shlex').quote(script)"), []);
  const [rc, posts] = sent;
  assert.equal(rc, 0);
  assert.deepEqual(posts.flatMap(([, events]) => events).slice(1, 3), [['PhysProof.Bad', 'error: PhysProof/Bad.lean:3:1: no\nmore'], ['PhysProof.Good', '✔ [1/2] Built PhysProof.Good (1s)']]);
  assert.ok(posts[2][0] - posts[1][0] > 0.6, 'the message did not wait for the next line');
});

test('news carries plain words: from the command line and from a milestone', () => {
  const text = python(`import argparse, emit_session_dispatch as d
base = dict.fromkeys(['module', 'delta', 'doc', 'verify', 'lab', 'soc', 'os_view', 'engine', 'metal', 'obstacle', 'breakthrough', 'physics'], '')
print(json.dumps(d.build_dispatch_text(argparse.Namespace(**base, **data))))`, {
    title: 'WAVE 9', summary: 'Long.', journal: 'wave-9', trigger: 'milestone', tag: 'PHYSICS', plain: 'Light | bends.', say: 'Near the Sun.',
  });
  assert.equal(text, '[DISPATCH|milestone] title=WAVE 9 | journal=wave-9 | tag=PHYSICS | plain=Light · bends. | say=Near the Sun. | summary=Long.');
  const [news] = storiesFromDispatches([{ seq: 1, ts: 1, text }]);
  assert.deepEqual([news.tag, news.title, news.body, news.entry], ['PHYSICS', 'Light · bends.', 'Near the Sun.', 'wave-9']);
});
