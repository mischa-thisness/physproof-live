import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const SCRIPTS = path.resolve(import.meta.dirname, '..', 'scripts');
const python = (code) => JSON.parse(execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['-B', '-c', `import io, json, shlex, sys, tempfile, urllib.error
from pathlib import Path
sys.path.insert(0, ${JSON.stringify(SCRIPTS)})
import physproof_streamd as s
s.RETRY_PAUSE_S = 0.2
sys.stdout, real = io.StringIO(), sys.stdout
${code}
sys.stdout = real
print(json.dumps(result))`], { encoding: 'utf8', timeout: 60_000 }));

test('a card about a module that the work only left claims no success', () => {
  const [card, after] = python(`tr = s.CheckpointTracker(checkpoint_minutes=20)
for i in range(5):
    tr.observe({'kind': 'thinking', 'module': 'PhysProof.A', 'text': 'Next I apply the exact bound and decide. Maybe \`nlinarith [h]\`.'}, now=100.0 + i)
tr.observe({'kind': 'lean', 'module': 'PhysProof.A', 'text': 'error: PhysProof/A.lean:1:2: unsolved goals'}, now=110.0)
left = tr.observe({'kind': 'thinking', 'module': 'PhysProof.B', 'text': 'Now this one.'}, now=1500.0)
for i in range(3):
    tr.observe({'kind': 'lean', 'module': 'PhysProof.B', 'text': 'error: PhysProof/B.lean:1:2: type mismatch'}, now=1600.0 + i)
built = tr.observe({'kind': 'lean', 'module': 'PhysProof.B', 'text': '✔ [2/2] Built PhysProof.B (3s)'}, now=1700.0)
result = [left['text'], built['text']]`);
  assert.match(card, /^\[DISPATCH\|focus_checkpoint\] PhysProof\.A \|/);
  assert.match(card, /1 faults seen/);
  assert.match(card, /tactics mentioned: nlinarith\./);
  assert.doesNotMatch(card, /converged|overcome|breakthrough=|reached|apply|exact|decide/i);
  assert.match(after, /3 faults overcome/);
  assert.match(after, /breakthrough=Built in 3m20s after 3 faults/);
});

test('a failed upload does not end the command, and its events arrive later, once', () => {
  const [rc, texts, active] = python(`posts, calls = [], [0]
def post(endpoint, token, payload):
    calls[0] += 1
    if calls[0] <= 2:
        raise TimeoutError('timed out')
    posts.append(json.loads(json.dumps(payload)))
    return {}
s.post_batch = post
script = "import sys, time\\nprint('error: PhysProof/A.lean:1:1: no', flush=True)\\ntime.sleep(1.2)\\nprint('Build completed', flush=True)\\nsys.exit(3)"
rc = s.stream_command(f"{shlex.quote(sys.executable)} -c {shlex.quote(script)}", 'x', 't', 'r', [])
result = [rc, [e['text'] for p in posts for e in p['events']], posts[-1]['active']]`);
  assert.equal(rc, 3);
  assert.match(texts[0], /^\$ /);
  assert.deepEqual(texts.slice(1), ['error: PhysProof/A.lean:1:1: no', 'Build completed', 'command exited with code 3']);
  assert.equal(active, false);
});

test('events that the server refuses do not hold up the ones after them', () => {
  assert.deepEqual(python(`def post(endpoint, token, payload):
    raise urllib.error.HTTPError('x', 400, 'Bad Request', {}, None)
s.post_batch = post
events = [{'kind': 'status', 'text': 'a'}]
sender = s.EventSender('x', 't')
result = [sender.send({'active': True}, events), events]`), [true, []]);
});

test('a transcript line that is written in two steps arrives whole', () => {
  assert.deepEqual(python(`class Stop(Exception):
    pass
f = Path(tempfile.mkdtemp()) / 't.jsonl'
raw = [json.dumps({'type': 'PLANNER_RESPONSE', 'thinking': t}, ensure_ascii=False).encode() for t in ('first é', 'last')]
cut = raw[0].index('é'.encode()) + 1
f.write_bytes(raw[0][:cut])
rest = [raw[0][cut:] + b'\\n', raw[1]]
sent, idle = [], [0]
s.post_batch = lambda endpoint, token, payload: sent.extend(e['text'] for e in payload['events']) or {}
def sleep(seconds):
    idle[0] += 1
    if idle[0] % 5 == 0:
        if not rest and len(sent) > 1 or idle[0] > 20_000_000:
            raise Stop
        if rest:
            with f.open('ab') as out:
                out.write(rest.pop(0))
s.time.sleep = sleep
try:
    s.tail_transcript(f, 'x', 't', 'r', [], from_end=False)
except Stop:
    pass
f.unlink()
result = sent`), ['first é', 'last']);
});

test('a card written by hand is not signed by Gemini', () => {
  assert.deepEqual(python(`sent = []
s.post_batch = lambda endpoint, token, payload: sent.append([payload['model'], payload['events'][0]['model']]) or {}
s.load_extra_redactions = lambda path: []
for args in (['--emit-dispatch', '--summary', 'x'], ['--emit', 'x'], ['--emit-dispatch', '--model', 'Codex']):
    sys.argv = ['streamd', '--token', 't', *args]
    s.main()
result = sent`), [['Dispatch', 'Dispatch'], ['Gemini', 'Gemini'], ['Codex', 'Codex']]);
});
