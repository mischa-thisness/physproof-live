// A check mark next to a theorem has to mean that its file proves it. That the kernel accepts every declaration is not
// enough: it also accepts files with other axioms, and files that define `Nat.add` differently, although it adds by itself.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

import { runEngineAttest } from '../scripts/engine_attest.mjs';
import { loadKernel, publishProofs } from '../scripts/publish_proofs.mjs';
import { LEAN_BUILTINS, NdjsonBuilder, addGoodTheorem, deepTheorem, forgedArithmetic, forgedVariables } from './helpers/proof_files.mjs';
import { SYNC_TOKEN, serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const BUILTINS = [
  'Nat', 'Nat.zero', 'Nat.succ', 'Nat.add', 'Nat.sub', 'Nat.mul', 'Nat.pow', 'Nat.div', 'Nat.mod', 'Nat.gcd', 'Nat.beq', 'Nat.ble',
  'Nat.land', 'Nat.lor', 'Nat.xor', 'Nat.shiftLeft', 'Nat.shiftRight', 'String', 'String.ofList', 'Char', 'Char.ofNat',
  'List', 'List.nil', 'List.cons', 'Bool.true', 'Bool.false',
];

const kernel = await loadKernel();
const verify = (ndjson, decl) => kernel(Buffer.from(ndjson), decl);
const good = addGoodTheorem(new NdjsonBuilder()).build();

test("Lean's own definitions pass", async () => {
  const report = await verify(LEAN_BUILTINS, 'Nat.zero_le');
  // For a new version of Lean, write the fixture again as helpers/proof_files.mjs says. This then fails and shows the new
  // digests, which belong in crates/physproof-kernel/src/builtins.rs.
  assert.deepEqual(report.changed_builtins, []);
  assert.equal(report.objection, null);
  assert.equal(report.proves_target, true);
});

test('Any other definition of a name that the kernel knows by heart is refused, even if the rest is missing', async () => {
  for (const name of BUILTINS) {
    const b = addGoodTheorem(new NdjsonBuilder());
    b.def(b.namePath(name.split('.')), b.sort(b.levelSucc(0)), b.sort(0));
    const report = await verify(b.build(), 'good');
    assert.equal(report.ok, true, 'the kernel itself accepts it');
    assert.deepEqual(report.changed_builtins.map((c) => c.name), [name]);
    assert.equal(report.proves_target, false, name);
  }
});

test('A wrong definition is noticed even if it is further down', async () => {
  // `Nat.lor` applies `Bool.or` bit by bit. Here `Bool.or` works like `Bool.and`, while `Nat.lor` is defined as in Lean.
  const b = new NdjsonBuilder(LEAN_BUILTINS.trim().split('\n'));
  const [or, and, lor] = ['Bool.or', 'Bool.and', 'Nat.lor'].map((name) => {
    const id = b.namePath(name.split('.'));
    return b.lines.findIndex((l) => l.startsWith('{"def"') && JSON.parse(l).def.name === id);
  });
  const { def } = JSON.parse(b.lines[or]);
  def.value = JSON.parse(b.lines[and]).def.value;
  const report = await verify(b.lines.with(or, JSON.stringify({ def })).slice(0, lor + 1).join('\n'), 'Nat.zero_le');
  assert.equal(report.ok, true, 'the kernel itself accepts it');
  assert.deepEqual(report.changed_builtins.map((c) => c.name), ['Nat.lor']);
  assert.equal(report.proves_target, false);
});

test('A proof of False by wrong arithmetic satisfies the kernel, but not the check', async () => {
  const report = await verify(forgedArithmetic(), 'forged');
  assert.deepEqual([report.ok, report.target_is_proof, report.zero_axioms], [true, true, true]);
  assert.equal(report.proves_target, false);
  assert.match(report.objection, /redefines Nat\.add,/);
});

test('A proof of False that uses up the numbers for variables is refused', async () => {
  const report = await verify(forgedVariables(), 'forged');
  assert.equal(report.proves_target, false);
  assert.equal(report.objection, 'the kernel stopped (unreachable)', 'at the overflow, not because it ran out of stack before');
});

test('The kernel reads the same as the checks in front of it', async () => {
  const line = good.split('\n').find((l) => l.startsWith('{"thm"'));
  const theorem = line.slice('{"thm":'.length, -1);
  const cases = {
    'repeated key "thm"': `{"thm":${theorem},"thm":${theorem}}`, // the kernel would use the first, the checks the last
    'duplicate field `name`': `{"thm":${theorem.replace('{', '{"name":0,')}}`,
    "'thm' payload must be an object": `{"thm":${JSON.stringify(Object.values(JSON.parse(theorem)))}}`,
  };
  for (const [reason, other] of Object.entries(cases)) {
    const report = await verify(good.replace(line, other), 'good');
    assert.equal(report.proves_target, false, reason);
    assert.ok(report.objection.includes(reason), report.objection);
  }
});

test('A structure that Lean declares together with other types is accepted', async () => {
  // Written by Lean v4.37.0 from this file, with `leanexport MutualStructure -- mutualStructure | gzip -9n`:
  //   prelude
  //   mutual
  //   structure A : Type where
  //     next : B
  //   inductive B : Type where
  //     | last : B
  //     | more : A → B
  //   end
  //   theorem mutualStructure (P : B → Prop) (a : A) (h : P a.next) : P (A.mk a.next).next := h
  const file = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'mutual_structure.ndjson.gz'));
  const report = await kernel(zlib.gunzipSync(file), 'mutualStructure');
  assert.equal(report.objection, null);
  assert.equal(report.proves_target, true);
});

test('A file that does not prove the theorem is refused, and the report says why', async () => {
  const cases = {
    'the file does not contain good': () => {},
    'good is not a proved theorem': (b, name, falsity) => b.def(name, b.sort(0), falsity),
    "the file assumes something other than Lean's three axioms: cheat": (b, name, falsity) => {
      const cheat = b.nameStr(0, 'cheat');
      b.push({ axiom: { isUnsafe: false, levelParams: [], name: cheat, type: falsity } });
      b.thm(name, falsity, b.cnst(cheat));
    },
    'the kernel stopped (unreachable)': (b, name, falsity) => b.thm(name, falsity, falsity),
  };
  for (const [reason, declare] of Object.entries(cases)) {
    const b = new NdjsonBuilder();
    declare(b, b.nameStr(0, 'good'), b.pi(b.nameStr(0, 'p'), b.sort(0), b.bvar(0)));
    const report = await verify(b.build(), 'good');
    assert.equal(report.proves_target, false);
    assert.equal(report.objection, reason);
  }
});

/** Proves `∀ (names : types), statement` by a function that returns one of its arguments. */
function addFunctionTheorem(b, names, types, statement, proof) {
  const bind = (method, body) => names.reduceRight((inner, name, i) => b[method](name, types[i], inner), body);
  b.thm(b.nameStr(0, 'good'), bind('pi', statement), bind('lam', proof));
}

test('The page shows a statement in which no variable can be taken for another one', async () => {
  const unnamed = 0;
  const cases = {
    // Lean's exporter stores equal subterms once, so an inner variable can arrive with the name of an outer one.
    'forall (p : Prop), p → (forall (p_1 : Prop), p_1 → p)': (b, p, Prop, v) =>
      addFunctionTheorem(b, [p, unnamed, p, unnamed], [Prop, v(0), Prop, v(0)], v(3), v(2)),
    // For a variable without a name, or with one that a macro made, the kernel's printer shows `Prop → ...`.
    'forall (x : Prop), x → x': (b, p, Prop, v) => addFunctionTheorem(b, [unnamed, unnamed], [Prop, v(0)], v(1), v(0)),
    'forall (q : Prop), q → q': (b, p, Prop, v) => {
      const byMacro = b.add('in', { num: { i: 7, pre: b.namePath(['q', '_@', 'Module', '_hyg']) } });
      addFunctionTheorem(b, [byMacro, unnamed], [Prop, v(0)], v(1), v(0));
    },
    // Here the constant `p` is `Prop`.
    'forall (p_1 : p), p_1 → p_1': (b, p, Prop, v) => {
      b.def(p, b.sort(b.levelSucc(0)), Prop);
      addFunctionTheorem(b, [p, unnamed], [b.cnst(p), v(0)], v(1), v(0));
    },
  };
  for (const [shown, declare] of Object.entries(cases)) {
    const b = new NdjsonBuilder();
    declare(b, b.nameStr(0, 'p'), b.sort(0), (i) => b.bvar(i));
    const report = await verify(b.build(), 'good');
    assert.equal(report.objection, null);
    assert.equal(report.target_type, shown);
  }
});

test('A statement that is long, deep or slow to evaluate does not get in the way of the check', async () => {
  const file = (name, prove) => {
    const b = new NdjsonBuilder();
    const [p, h] = ['p', 'h'].map((s) => b.nameStr(0, s));
    b.thm(b.nameStr(0, name), ...prove(b, p, h, b.pi(p, b.sort(0), b.pi(h, b.bvar(0), b.bvar(1)))));
    return b.build();
  };
  const files = {
    deep: deepTheorem(400),
    // Every step is `e → e`: only 40 steps, but written out the statement has 2^40 parts.
    long: file('long', (b, p, h, truth) => {
      const e = Array.from({ length: 40 }).reduce((e) => b.pi(h, e, e), truth);
      return [b.pi(h, e, e), b.lam(h, e, b.bvar(0))];
    }),
    // `twice40 p` applies `twice39` two times, and so on, so it takes 2^40 steps to get back to `p`.
    slow: file('slow', (b, p, h, truth) => {
      const Prop = b.sort(0);
      const define = (k, value, proof) => {
        const f = b.def(b.nameStr(0, `twice${k}`), b.pi(p, Prop, Prop), b.lam(p, Prop, value), { regular: k + 1 });
        const holds = b.pi(p, Prop, b.pi(h, b.bvar(0), b.app(f, b.bvar(1))));
        return [f, b.thm(b.nameStr(0, `holds${k}`), holds, b.lam(p, Prop, b.lam(h, b.bvar(0), proof)))];
      };
      let [f, holds] = define(0, b.bvar(0), b.bvar(0));
      for (let k = 1; k <= 40; k++) {
        const proof = b.app(holds, b.app(f, b.bvar(1)), b.app(holds, b.bvar(1), b.bvar(0)));
        [f, holds] = define(k, b.app(f, b.app(f, b.bvar(0))), proof);
      }
      return [b.app(f, truth), b.app(holds, truth, b.lam(p, Prop, b.lam(h, b.bvar(0), b.bvar(0))))];
    }),
  };
  const shown = {};
  for (const [name, ndjson] of Object.entries(files)) {
    const report = await verify(ndjson, name);
    assert.equal(report.proves_target, true, `${name}: ${report.objection}`);
    shown[name] = report.target_type;
  }
  const tooLong = '(too long to show here)';
  assert.deepEqual(shown, { deep: tooLong, long: tooLong, slow: 'twice40 (forall (p : Prop), p → p)' });
});

test('"0 axioms" also counts what a string literal stands for', async () => {
  // `"a"` means `String.ofList [Char.ofNat 97]`, and the definition of `Char.ofNat` contains a small proof.
  const report = async (change) => {
    const b = new NdjsonBuilder(LEAN_BUILTINS.trim().split('\n'));
    const id = (name) => b.namePath(name.split('.'));
    change(b, id);
    const [string, a, one] = [b.cnst(id('String')), b.add('ie', { strVal: 'a' }), [b.levelSucc(0)]];
    b.thm(id('good'), b.app(b.cnst(id('Eq'), one), string, a, a), b.app(b.cnst(id('Eq.refl'), one), string, a));
    const r = await verify(b.build(), 'good');
    assert.equal(r.objection, null);
    return [r.zero_axioms, r.target_cone_axioms];
  };
  assert.deepEqual(await report(() => {}), [true, []]);

  const usesAxiom = (b, id) => {
    const find = (kind, name) => b.lines.findIndex((l) => l.startsWith(`{"${kind}"`) && JSON.parse(l)[kind].name === id(name));
    const { type } = JSON.parse(b.lines[find('axiom', 'propext')]).axiom;
    // Everything from this proof on is declared later, after the new terms.
    const start = find('thm', 'Char.ofNat._proof_1');
    const isLate = (line, i) => i >= start && /^\{"(thm|def)"/.test(line);
    const [first, ...rest] = b.lines.filter(isLate);
    b.lines = b.lines.filter((line, i) => !isLate(line, i));
    // The old proof, inside a function that takes the axiom and ignores it.
    const { thm } = JSON.parse(first);
    thm.value = b.app(b.lam(id('h'), type, thm.value), b.cnst(id('propext')));
    b.lines.push(JSON.stringify({ thm }), ...rest);
  };
  assert.deepEqual(await report(usesAxiom), [false, ['propext']]);
});

test('A file that needs more stack than a browser has is refused, but not called a wrong proof', async () => {
  const deep = deepTheorem(8000); // Chrome manages about 2,000 levels, and Node with its usual stack 4,000.
  const report = await verify(deep, 'deep');
  assert.equal(report.proves_target, false);
  assert.match(report.objection, /^a browser has too little stack .*, which says nothing about the proof/);
  const verifyWithMore = await loadKernel(undefined, 16);
  assert.equal((await verifyWithMore(Buffer.from(deep), 'deep')).proves_target, true);
});

function writeProofs(t, contents) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-proofs-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [key, ndjson] of Object.entries(contents)) fs.writeFileSync(path.join(dir, `${key}.ndjson.gz`), zlib.gzipSync(ndjson));
  return dir;
}

test('Proof files are uploaded only if every one of them proves its theorem', async (t) => {
  const dir = writeProofs(t, { good, forged: forgedArithmetic(), unlisted: good });
  const storage = new Map();
  const env = { SYNC_URL: await serveSite(t, storage), SYNC_TOKEN };
  const proofs = ['good', 'forged'].map((key) => ({ key, decl: key }));
  const run = (keys, upload = true) =>
    publishProofs(keys.map((key) => path.join(dir, `${key}.ndjson.gz`)), { upload, env, proofs, log: () => {} });

  await assert.rejects(run(['good', 'forged']), /Nothing uploaded[^]*forged\.ndjson\.gz: the file redefines Nat\.add/);
  await assert.rejects(run(['good', 'unlisted']), /unlisted\.ndjson\.gz: .* has no proof with this key/);
  await assert.rejects(run([]), /No proof files/);
  // `gunzipSync` would accept all of these, but a browser refuses them.
  const whole = fs.readFileSync(path.join(dir, 'good.ndjson.gz'));
  const empty = zlib.gzipSync('');
  for (const parts of [[whole, empty], [empty, whole], [whole, Buffer.of(0)]]) {
    fs.writeFileSync(path.join(dir, 'good.ndjson.gz'), Buffer.concat(parts));
    await assert.rejects(run(['good']), /good\.ndjson\.gz: cannot be unpacked \(\d+ bytes follow its end\)/);
  }
  // With everything that a header can hold: two extra bytes, a file name, a comment and a checksum.
  const header = Buffer.concat([whole.subarray(0, 3), Buffer.of(2 + 4 + 8 + 16), whole.subarray(4, 10), Buffer.from('\x02\0ab' + 'name\0' + 'comment\0')]);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32LE(zlib.crc32(header));
  fs.writeFileSync(path.join(dir, 'good.ndjson.gz'), Buffer.concat([header, checksum.subarray(0, 2), whole.subarray(10)]));
  await run(['good'], false);
  fs.writeFileSync(path.join(dir, 'good.ndjson.gz'), whole);
  await run(['good'], false);
  assert.equal(storage.size, 0);

  await run(['good']);
  assert.deepEqual([...storage.keys()], ['proofs/good.ndjson.gz']);
  assert.deepEqual(Buffer.from(storage.get('proofs/good.ndjson.gz')), fs.readFileSync(path.join(dir, 'good.ndjson.gz')));

  env.SYNC_TOKEN = 'wrong';
  await assert.rejects(run(['good']), /Uploading good\.ndjson\.gz failed \(40[13]\)/);
});

test('With --entries, only versions that all three checkers accepted go online, with their entries and no others', async (t) => {
  const dir = writeProofs(t, { good, other: good });
  const file = path.join(dir, 'good.ndjson.gz');
  const packed = fs.readFileSync(file);
  const sha = createHash('sha256').update(packed).digest('hex');
  const entry = { key: 'good', decl: 'good', gz_bytes: packed.length, raw_bytes: Buffer.byteLength(good) };
  const elsewhere = { key: 'system', decl: 'changed by another publisher' };
  const list = JSON.stringify({ proofs: [{ key: 'good', decl: 'old' }, elsewhere] });
  const storage = new Map([['proofs/manifest.json', list]]);
  const env = { SYNC_URL: await serveSite(t, storage), SYNC_TOKEN };
  const proofs = [entry, { key: 'system', decl: 'as on main' }];
  const run = (accepted, options) =>
    publishProofs([file], {
      upload: true, entries: true, env, proofs, log: () => {},
      record: { checkers: { a: 'v1', b: 'v1' }, files: { good: { decl: 'good', gz_sha256: sha, a: 'pass', b: 'pass', ...accepted } } },
      ...options,
    });

  for (const accepted of [{ gz_sha256: 'f'.repeat(64) }, { decl: 'old' }, { b: 'not_checked' }]) {
    await assert.rejects(run(accepted), /Nothing uploaded[^]*all three checkers accepted this version/);
  }
  await run({}, { upload: false });
  assert.deepEqual([...storage], [['proofs/manifest.json', list]]);

  await run({});
  assert.deepEqual(JSON.parse(storage.get('proofs/manifest.json')).proofs, [entry, elsewhere]);
  assert.deepEqual(Buffer.from(storage.get('proofs/good.ndjson.gz')), packed);

  // The site keeps an older file.
  const stale = (url, init) => (/proof-good/.test(url) ? new Response('old') : fetch(url, init));
  await assert.rejects(run({}, { fetchImpl: stale }), /does not serve the uploaded good/);
});

test('The manual job for proofs takes its inputs only through the environment and uploads only when asked', () => {
  const job = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'publish-proofs.yml'), 'utf8');
  for (const [, script] of job.matchAll(/\n {8}run: ([^]*?)(?=\n\n|\n {6}- |$)/g)) assert.doesNotMatch(script, /\$\{\{/);
  assert.match(job, /\n {4}if: github\.ref == 'refs\/heads\/main'\n/);
  assert.match(job, /\n {8}if: inputs\.upload\n(?=[^]*secrets\.PHYSPROOF_SYNC_TOKEN)/);
  assert.equal(job.match(/secrets\./g).length, 1);
});

test('The scripts also run when they are started through a symlink', { skip: process.platform === 'win32' && 'needs special rights' }, async (t) => {
  const link = path.join(writeProofs(t, {}), 'repo');
  fs.symlinkSync(ROOT, link);
  const run = (script, env) => promisify(execFile)(process.execPath, [path.join(link, 'scripts', script)], { env: { ...process.env, ...env } });
  await assert.rejects(run('publish_proofs.mjs'), /No proof files given/);
  await assert.rejects(run('engine_attest.mjs', { TARGET_SHA: 'wrong' }), /TARGET_SHA must be/);
});

test('The job that publishes the proofs of physproof-system checks them first', { skip: process.platform === 'win32' && 'the steps are bash' }, async (t) => {
  const job = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8').split('\n  sync-lean-os-proofs:\n')[1].split(/\n {2}\S/)[0];
  const steps = [...job.matchAll(/\n {8}run: \|\n((?: {10}.*\n?)+)/g)].map((m) => m[1].replace(/^ {10}/gm, ''));
  assert.equal(steps.length, 2);

  // A stand-in for the checkout, and one for the release that the job downloads from.
  const tmp = writeProofs(t, { leanos_a: good, soc_b: good });
  const proofs = ['leanos_a', 'soc_b', 'other'].map((key) => ({ key, decl: 'good', gz_bytes: 1, raw_bytes: 2 }));
  for (const dir of ['bin', 'scripts', 'public/data']) fs.mkdirSync(path.join(tmp, dir), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'public', 'data', 'proofs.json'), JSON.stringify({ proofs }));
  for (const file of ['scripts/publish_proofs.mjs', 'public/kernel.wasm']) fs.copyFileSync(path.join(ROOT, file), path.join(tmp, file));
  fs.writeFileSync(path.join(tmp, 'bin', 'curl'), `#!/bin/sh
for last; do :; done
case "$last" in https://github.com/*/releases/download/v1/*) exec cp "\${last##*/}" "$3";; esac
PATH="\${PATH#*:}"
exec curl "$@"
`, { mode: 0o755 });

  const storage = new Map();
  const env = { ...process.env, PATH: `${path.join(tmp, 'bin')}:${process.env.PATH}`, SYNC_URL: await serveSite(t, storage), SYNC_TOKEN, LEAN_OS_TAG: 'v1' };
  const run = async () => {
    fs.rmSync(path.join(tmp, '_closures'), { recursive: true, force: true });
    for (const step of steps) await promisify(execFile)('bash', ['-e', '-c', step], { cwd: tmp, env });
  };

  fs.writeFileSync(path.join(tmp, 'soc_b.ndjson.gz'), zlib.gzipSync(good.replace('"good"', '"another"')));
  await assert.rejects(run(), /soc_b\.ndjson\.gz: the file does not contain good/);
  assert.equal(storage.size, 0);

  fs.writeFileSync(path.join(tmp, 'soc_b.ndjson.gz'), zlib.gzipSync(good));
  await run();
  assert.deepEqual([...storage.keys()], ['proofs/leanos_a.ndjson.gz', 'proofs/soc_b.ndjson.gz', 'proofs/manifest.json']);
  const sizes = { gz_bytes: zlib.gzipSync(good).length, raw_bytes: good.length };
  assert.deepEqual(JSON.parse(storage.get('proofs/manifest.json')), { proofs: [{ ...proofs[0], ...sizes }, { ...proofs[1], ...sizes }, proofs[2]] });
});

const LIST = 'proofs/manifest.json';
const ENTRIES = 'proofs/entries.json';
const remove = (keys) => ({ 'X-PhysProof-Remove': keys });
const packedFile = (key, unpackedSize, level) => zlib.gzipSync(JSON.stringify({ key, checker: 'kernel.wasm' }).padEnd(unpackedSize, '*'), { level });

async function upload(site, name, body, headers) {
  const res = await fetch(`${site}/`, { method: 'PUT', headers: { Authorization: `Bearer ${SYNC_TOKEN}`, 'X-PhysProof-File': name, ...headers }, body });
  const answer = await res.text();
  assert.equal(res.status, 200, answer);
  return JSON.parse(answer);
}

/** Compares the sizes in /proofs.json with the files that the site serves, and returns the keys of the proofs. */
async function checkSizes(site) {
  const { proofs } = await (await fetch(`${site}/proofs.json`)).json();
  for (const { key, gz_bytes, raw_bytes } of proofs) {
    const packed = Buffer.from(await (await fetch(`${site}/proof-${key}.ndjson.gz`)).arrayBuffer());
    assert.deepEqual({ key, gz_bytes, raw_bytes }, { key, gz_bytes: packed.length, raw_bytes: zlib.gunzipSync(packed).length });
  }
  return proofs.map(({ key }) => key);
}

test('A release cannot put wrong sizes online, whatever it uploads and in whatever order', async (t) => {
  const storage = new Map();
  const site = await serveSite(t, storage);
  const released = fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8');
  const keys = JSON.parse(released).proofs.map(({ key }) => key);
  const uploadFiles = async (unpackedSize, level) => {
    for (const [i, key] of keys.entries()) await upload(site, `proofs/${key}.ndjson.gz`, packedFile(key, unpackedSize + 1000 * i, level));
  };

  // The list of this repository, although the files online have other sizes.
  await uploadFiles(100);
  assert.equal((await upload(site, LIST, released)).corrected_sizes, keys.length);
  assert.deepEqual(await checkSizes(site), keys);
  // Newer files without a list. One more byte often leaves the packed size as it is, and packing without compression changes only that one.
  for (const level of [undefined, 0]) {
    await uploadFiles(101, level);
    assert.deepEqual(await checkSizes(site), keys);
  }

  // Only the sizes differ from what was sent. A list that is right is stored as it is, and a proof without a file keeps its sizes.
  const withoutSizes = (text) => text.replace(/("(gz|raw)_bytes": )\d+/g, '$1');
  assert.equal(withoutSizes(storage.get(LIST)), withoutSizes(released));
  const compact = JSON.stringify({ proofs: [...JSON.parse(storage.get(LIST)).proofs, { key: 'no_file', gz_bytes: 1, raw_bytes: 2 }] });
  assert.equal((await upload(site, LIST, compact)).corrected_sizes, 0);
  assert.equal(storage.get(LIST), compact);

  for (const wrong of ['', 'null', '{}', '{"proofs": 141}']) {
    await assert.rejects(upload(site, LIST, wrong), /invalid_proofs_manifest_json/);
    assert.equal(storage.get(LIST), compact);
  }
});

test('A proof leaves the list only if an upload names it', async (t) => {
  const storage = new Map();
  const site = await serveSite(t, storage);
  const listOf = (summary, ...keys) => `${JSON.stringify({ release: summary, proofs: keys.map((key) => ({ key, summary })) }, null, 2)}\n`;
  const online = async () => {
    const { release, proofs } = await (await fetch(`${site}/proofs.json`)).json();
    return [release, ...proofs.map(({ key, summary }) => `${key} ${summary}`)];
  };
  // Like Cloudflare's cache, which keeps a page until the Worker deletes it: nobody may get an old list after an upload.
  const pages = new Map();
  globalThis.caches = { default: {
    match: async ({ url }) => pages.get(url)?.clone(),
    put: async ({ url }, page) => { pages.set(url, page); },
    delete: async ({ url }) => pages.delete(url),
  } };
  t.after(() => { delete globalThis.caches; });

  await assert.rejects(upload(site, ENTRIES, listOf('', 'chip')), /no_list_of_proofs/);
  assert.equal(storage.size, 0);
  await upload(site, LIST, listOf('v1', 'lemma', 'chip', 'theorem'));

  // physproof-system publishes only its own proofs, one of them new. The others and their order stay.
  assert.equal((await upload(site, ENTRIES, listOf('system', 'cpu', 'chip'))).proofs, 4);
  assert.deepEqual(await online(), ['v1', 'lemma v1', 'chip system', 'theorem v1', 'cpu system']);
  const before = storage.get(LIST);
  await upload(site, ENTRIES, listOf('system', 'cpu', 'chip'));
  assert.equal(storage.get(LIST), before);

  // A release brings a proof of its own, and its list is older than the last one of physproof-system.
  const older = listOf('v2', 'corollary', 'theorem', 'lemma', 'chip');
  const { proofs, kept } = await upload(site, LIST, older);
  assert.deepEqual({ proofs, kept }, { proofs: 5, kept: ['cpu'] });
  assert.deepEqual(await online(), ['v2', 'corollary v2', 'theorem v2', 'lemma v2', 'chip v2', 'cpu system']);

  // On purpose, proofs can go, and the rest is then stored as it was sent. The answer shows whether a name was right.
  const answer = await upload(site, LIST, older, remove('cpu'));
  assert.deepEqual([answer.removed, answer.kept], [['cpu'], []]);
  assert.equal(storage.get(LIST), older);
  assert.deepEqual((await upload(site, ENTRIES, listOf('system', 'cpu'), remove('chip, theorem,teorem'))).removed, ['chip', 'theorem']);
  assert.deepEqual(await online(), ['v2', 'corollary v2', 'lemma v2', 'cpu system']);

  const last = storage.get(LIST);
  await assert.rejects(upload(site, LIST, older, remove('lemma')), /removed_proof_is_in_the_upload/);
  for (const proof of ['null', '{"summary": "no key"}', '{"key": 7}', '{"key": "two,keys"}']) {
    for (const name of [LIST, ENTRIES]) await assert.rejects(upload(site, name, `{"proofs": [${proof}]}`), /invalid_proofs_manifest_json/);
  }
  assert.equal(storage.get(LIST), last);

  // A release repairs a damaged list. What is readable in it stays.
  for (const [damaged, rest] of [['<html>', []], ['{"proofs": [null, {"key": "cpu"}]}', ['cpu']]]) {
    storage.set(LIST, damaged);
    assert.deepEqual((await upload(site, LIST, older)).kept, rest);
  }
});

test('Uploads at the same time do not undo each other', async (t) => {
  const listOf = (...keys) => JSON.stringify({ proofs: keys.map((key) => ({ key, gz_bytes: 1, raw_bytes: 2 })) });
  /** A site with the proofs a and b. `meanwhile` runs once, right after the Worker has read `key`. */
  const siteWith = async (key, meanwhile) => {
    const storage = new Map();
    const site = await serveSite(t, storage);
    for (const name of ['a', 'b']) await upload(site, `proofs/${name}.ndjson.gz`, packedFile(name, 100));
    await upload(site, LIST, listOf('a', 'b'));
    storage.get = (name) => {
      const content = Map.prototype.get.call(storage, name);
      if (name === key) {
        delete storage.get;
        meanwhile(storage);
      }
      return content;
    };
    return { site, storage };
  };

  await Promise.all([
    // A list is uploaded. Its sizes have been read, but it isn't stored yet, when another upload replaces a file.
    (async () => {
      const { site } = await siteWith('proofs/a.ndjson.gz', (storage) => {
        const file = packedFile('a', 5000);
        const list = JSON.parse(storage.get(LIST));
        Object.assign(list.proofs[0], { gz_bytes: file.length, raw_bytes: 5000 });
        storage.set('proofs/a.ndjson.gz', file).set(LIST, JSON.stringify(list));
      });
      await upload(site, LIST, listOf('b', 'a'));
      assert.deepEqual(await checkSizes(site), ['b', 'a']);
    })(),
    // A file, a list or a part of it is uploaded. While the Worker changes the list, another upload adds the proof c.
    ...[
      [['proofs/b.ndjson.gz', packedFile('b', 5000)], ['a', 'b', 'c']],
      [[LIST, listOf('b')], ['b', 'a', 'c']],
      [[LIST, listOf('b'), remove('a')], ['b', 'c']],
      [[ENTRIES, '{"proofs": [{"key": "b", "summary": "new"}]}'], ['a', 'b', 'c']],
    ].map(async ([sent, keys]) => {
      const { site } = await siteWith(LIST, (storage) => {
        storage.set('proofs/c.ndjson.gz', packedFile('c', 100));
        const { proofs } = JSON.parse(storage.get(LIST));
        storage.set(LIST, JSON.stringify({ proofs: [...proofs, { ...proofs[0], key: 'c' }] }));
      });
      await upload(site, ...sent);
      assert.deepEqual(await checkSizes(site), keys);
    }),
    // There is no list yet, and two are uploaded.
    (async () => {
      const storage = new Map();
      const site = await serveSite(t, storage);
      storage.has = (name) => {
        if (name !== LIST) return Map.prototype.has.call(storage, name);
        delete storage.has;
        storage.set(LIST, listOf('a'));
        return false;
      };
      await upload(site, LIST, listOf('b'));
      assert.deepEqual(JSON.parse(storage.get(LIST)).proofs.map(({ key }) => key), ['b', 'a']);
    })(),
    // The storage fails once while the sizes are read.
    (async () => {
      const { site, storage } = await siteWith();
      storage.get = (name) => {
        if (name !== 'proofs/b.ndjson.gz') return Map.prototype.get.call(storage, name);
        delete storage.get;
        throw new Error('We encountered an internal error. Please try again. (10001)');
      };
      await upload(site, LIST, listOf('b', 'a'));
      assert.deepEqual(await checkSizes(site), ['b', 'a']);
    })(),
    // Twenty files are replaced at once, but the storage takes only one write per second for the same key. If the uploads
    // took turns, the last one would need more attempts than it has.
    (async () => {
      const storage = new Map();
      let lastWrite = 0;
      storage.set = (name, content) => {
        if (name === LIST && performance.now() - lastWrite < 900) throw new Error('Reduce your concurrent request rate for the same object. (10058)');
        if (name === LIST) lastWrite = performance.now();
        return Map.prototype.set.call(storage, name, content);
      };
      const site = await serveSite(t, storage);
      const keys = Array.from({ length: 20 }, (_, i) => `proof_${i}`);
      await upload(site, LIST, listOf(...keys));
      await Promise.all(keys.map((key, i) => upload(site, `proofs/${key}.ndjson.gz`, packedFile(key, 5000 + i))));
      assert.deepEqual(await checkSizes(site), keys);
    })(),
  ]);
});

test('The signing job signs nothing next to a file that does not prove its theorem', async (t) => {
  const workspaceRoot = writeProofs(t, { good, forged: forgedArithmetic() });
  const attest = (closures) =>
    runEngineAttest({
      env: { CLOSURE_GLOB: closures },
      workspaceRoot,
      kernelWasmPath: path.join(ROOT, 'public', 'kernel.wasm'),
      log: () => {},
    });

  const { status, verifiedClosures } = await attest('good.ndjson.gz:good');
  assert.deepEqual([status, verifiedClosures.map((c) => c.decl)], ['preflight_only', ['good']]);
  await assert.rejects(attest('good.ndjson.gz:good,forged.ndjson.gz:forged'), /rejected forged: .*redefines Nat\.add/);
  await assert.rejects(attest('good.ndjson.gz:another'), /rejected another: .*does not contain another/);
});

test('No Wasm file tells visitors the home folder of whoever built it', () => {
  const files = ['src/edge.wasm', ...fs.readdirSync(path.join(ROOT, 'public')).filter((f) => f.endsWith('.wasm')).map((f) => `public/${f}`)];
  assert.ok(files.length >= 14);
  for (const file of files) {
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, file), 'latin1'), /\/home\/|\/Users\/|\\Users\\/, file);
  }
});
