import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import { KeyLines, scrubText, scrubValue } from '../src/scrub.ts';

const SCRIPTS = path.resolve(import.meta.dirname, '..', 'scripts');
const python = (code, data) =>
  JSON.parse(
    execFileSync('python3', ['-c', `import json, sys\nsys.path.insert(0, ${JSON.stringify(SCRIPTS)})\ndata = json.load(sys.stdin)\n${code}`], {
      encoding: 'utf8',
      input: JSON.stringify(data),
    })
  );

// Every value here is made up. The parts are joined only when the test runs, so no scanner takes this file for a leak.
const j = (...parts) => parts.join('');
const BODY = ['MIIEmadeUpKeyLine1', 'madeUpKeyLine2+/', 'shortEnd=='].map((s, i) => (i < 2 ? s.padEnd(64, 'aB3/') : s));
const BEGIN = j('-----BEGIN ', 'OPENSSH PRIVATE', ' KEY-----');
const END = j('-----END ', 'OPENSSH PRIVATE', ' KEY-----');
const KEY = [BEGIN, ...BODY, END];
const VALUE = 'aB3dE5gH7jK9mN1pQ3sT5vW7';

const SECRETS = {
  'a private key': [KEY.join('\n'), KEY[1]],
  'a private key in JSON': [JSON.stringify({ k: KEY.join('\n') }), KEY[1]],
  'a private key without its end': [KEY.slice(0, 3).join('\n'), KEY[2]],
  'a private key without its start': [KEY.slice(1).join('\n'), KEY[2]],
  'an encrypted key': [[j('-----BEGIN RSA ', 'PRIVATE KEY-----'), 'Proc-Type: 4,ENCRYPTED', 'DEK-Info: AES-128-CBC,00AA', '', KEY[1]].join('\n'), KEY[1]],
  'a GitHub token': [j('gh', 's_', VALUE), VALUE],
  'an AWS key id': [j('AK', 'IA', 'ABCDEFGH12345678'), 'ABCDEFGH12345678'],
  'an AWS secret': [j('AWS_SECRET_ACCESS', '_KEY=', VALUE, '/+', VALUE), VALUE],
  'a Slack token': [j('xo', 'xb-', '1234567890-', VALUE), VALUE],
  'a Slack address': [j('https://hooks.slack', '.com/services/T000/B000/', VALUE), VALUE],
  'a Google key': [j('AI', 'za', VALUE, 'aB3dE5gH7jK'), VALUE],
  'a Google token': [j('ya', '29.', VALUE), VALUE],
  'a Cloudflare token': [j('cf', 'at_', VALUE), VALUE],
  'an Anthropic key': [j('sk-', 'ant-api03-', VALUE), VALUE],
  'a Tailscale key': [j('ts', 'key-auth-', VALUE), VALUE],
  'a signed web token': [j('ey', 'Jhbabcdefghi.', 'ey', 'Jzdabcdefghi.', VALUE), VALUE],
  'a bearer token': [j('Authorization: Bea', 'rer ', VALUE), VALUE],
  'a password in an address': [j('https://user:', 'hunter2hunter@', 'git.example.org/x.git'), 'hunter2'],
  'a password with symbols in an address': [j('https://user:', 'hun!ter2$hunter@', 'git.example.org/x.git'), 'hun!ter2'],
  'the same password after an older sender': [j('https://user:', 'hun!ter2$', '[REDACTED_EMAIL]/x.git'), 'hun!ter2'],
  'a token in an address': [j('https://example.org/x?a=1&to', 'ken=', VALUE), VALUE],
  'a named password': [j('{"db_pass', 'word": "', VALUE, '"}'), VALUE],
  'an escaped named password': [j('{\\"db_pass', 'word\\": \\"', VALUE, '\\"}'), VALUE],
  'a Windows home folder': [j('C:\\Us', 'ers\\Alice\\x.lean'), 'Alice'],
  'a Windows home folder in JSON': [JSON.stringify({ at: j('C:\\Us', 'ers\\Alice Example\\x.lean') }), 'Alice'],
  'a Windows home folder with slashes': [j('c:/us', 'ers/alice/x.lean'), 'alice'],
  'an email address': [j('alice', '@example.com'), 'alice'],
  'a private address': [j('192.', '168.1.20'), '168.1'],
};

test('secrets are removed, and the server and the build machines agree', () => {
  const texts = Object.values(SECRETS).map(([text]) => `before ${text}\nafter`);
  const byPython = python('import physproof_streamd as s\nprint(json.dumps([s.scrub_text(t) for t in data]))', texts);
  Object.entries(SECRETS).forEach(([name, [, secret]], i) => {
    const clean = scrubText(texts[i]);
    assert.ok(!clean.includes(secret), `${name} stays in: ${clean}`);
    assert.ok(clean.startsWith('before ') && clean.endsWith('\nafter'), `${name}: the text around it is lost: ${clean}`);
    assert.equal(byPython[i], clean, name);
    assert.equal(scrubText(clean), clean, `${name}: cleaning twice changes it`);
  });
});

test('ordinary build output stays as it is', () => {
  const lines = [
    "error: PhysProof/A/B.lean:12:4: unsolved goals\nh : token = secretKey\n⊢ a / b ≤ c",
    "'PhysProof.foo' depends on axioms: [propext, Classical.choice, Quot.sound]",
    '✔ [812/6120] Built PhysProof.Physics.Quantum.MultipartiteGramEntropy (12s)',
    'https://github.com/mischa-thisness/physproof/commit/325688e4b43c2eda8b9e4b6e69e438763925c040',
    'theorem coll_comp_long_name_with_many_parts_and_numbers_12 : risk-free',
    'Co-Authored-By: 1234+someone@users.noreply.github.com',
    'liter_laptop.ops_per_second_of_a_laptop × universeAge',
    'A message about -----BEGIN CERTIFICATE----- stays',
  ];
  const byPython = python('import physproof_streamd as s\nprint(json.dumps([s.scrub_text(t) for t in data]))', lines);
  assert.deepEqual(lines.map(scrubText), lines);
  assert.deepEqual(byPython, lines);
});

test('a private key that comes line by line is removed, and the messages around it stay', () => {
  const lines = ['error: A.lean:1:1: before', ...KEY, 'error: B.lean:2:2: after', BEGIN, 'error: C.lean:3:3: not part of a key'];
  const keys = new KeyLines();
  const byServer = lines.map((line) => keys.clean(line)).filter((line) => line !== null);
  const want = ['error: A.lean:1:1: before', '[REDACTED_KEY]', 'error: B.lean:2:2: after', '[REDACTED_KEY]', 'error: C.lean:3:3: not part of a key'];
  assert.deepEqual(byServer, want);
  const byPython = python(
    'import physproof_streamd as s\nj = s.LeanMessageJoiner()\nout = []\nfor line in data:\n    out += j.add(line) + j.flush()\nprint(json.dumps(out))',
    lines
  );
  assert.deepEqual(byPython, want);
});

test('news from the command line is cleaned before it is sent', () => {
  const secret = j('xo', 'xb-', '1234567890-', VALUE);
  const out = execFileSync('python3', [path.join(SCRIPTS, 'emit_session_dispatch.py'), '--title', `Done ${secret}`, '--summary', KEY.join('\n'), '--journal', 'x', '--plain', 'a', '--say', 'b', '--dry-run'], { encoding: 'utf8' });
  assert.ok(!out.includes(VALUE) && !out.includes('madeUpKeyLine'), out);
  assert.match(out, /Done \[REDACTED_TOKEN\]/);
});

test('a whole batch is cleaned: build records and nested values too', () => {
  const batch = { build: { host: { note: j('10.', '0.0.5') }, modules: [{ error: SECRETS['a GitHub token'][0], ms: 12 }] }, active: true };
  assert.deepEqual(scrubValue(batch), { build: { host: { note: '[REDACTED_IP]' }, modules: [{ error: '[REDACTED_TOKEN]', ms: 12 }] }, active: true });
});

test('no text makes cleaning slow', () => {
  const size = 200_000;
  const fill = (part) => part.repeat(Math.ceil(size / part.length)).slice(0, size);
  for (const part of ['aB3/', `${VALUE}\n`, `${BEGIN}\n`, '-----BEGIN ', END, ' ', '\\n', 'a.', 'a@', 'a://b:', 'password= ', 'ab \n']) {
    const start = performance.now();
    scrubText(fill(part));
    const ms = performance.now() - start;
    assert.ok(ms < 3000, `${JSON.stringify(part)} takes ${Math.round(ms)} ms`);
  }
});
