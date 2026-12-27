import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('a failing wasm-opt stops the Wasm build, is reported and leaves the old file', { skip: process.platform === 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'build-wasm-'));
  const write = (name, body, mode) => {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), body, { mode });
  };
  try {
    write('scripts/build_wasm.mjs', fs.readFileSync(path.join(ROOT, 'scripts/build_wasm.mjs')));
    write('crates/physproof-log/Cargo.toml', '');
    write('crates/physproof-log/target/wasm32-unknown-unknown/release/physproof_log.wasm', 'new and not optimised');
    write('public/log.wasm', 'old');
    for (const name of ['control', 'stage0_lrat', 'metal-smt', 'metal-trace']) write(`public/${name}.wasm`, '\0asm\x01\0\0\0'); // checked at the end
    write('bin/cargo', '#!/bin/sh\nexit 0\n', 0o755);
    const build = (optimiser) => {
      write('bin/opt', `#!/bin/sh\n[ "$1" = --version ] && exit 0\n${optimiser}\n`, 0o755);
      return spawnSync(process.execPath, ['scripts/build_wasm.mjs'], {
        cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${path.join(dir, 'bin')}:${process.env.PATH}`, WASM_OPT: path.join(dir, 'bin/opt') },
      });
    };
    const bad = build('echo "Unknown option --x" >&2; exit 1');
    assert.notEqual(bad.status, 0);
    assert.match(bad.stderr, /public\/log\.wasm.*Unknown option --x/);
    assert.doesNotMatch(bad.stdout, /Built/);
    assert.ok(!fs.existsSync(path.join(dir, 'public/log.wasm.opt.wasm')));
    assert.equal(fs.readFileSync(path.join(dir, 'public/log.wasm'), 'utf8'), 'old');

    const good = build('while [ "$1" != -o ]; do shift; done; printf small > "$2"');
    assert.equal(good.status, 0, good.stderr);
    assert.match(good.stdout, /Built public\/log\.wasm: 5 B raw.*wasm-opt/);
    assert.equal(fs.readFileSync(path.join(dir, 'public/log.wasm'), 'utf8'), 'small');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a protected path stays protected in every way to write it', () => {
  const code = `
import json, sys
sys.path.insert(0, sys.argv[1])
import check_lean_hygiene as h
print(json.dumps({p: h.is_immutable_path(p) for p in json.loads(sys.argv[2])}))
`;
  const isProtected = (paths) => JSON.parse(execFileSync('python', ['-B', '-c', code, path.join(ROOT, 'scripts'), JSON.stringify(paths)], { encoding: 'utf8' }));
  const yes = [
    'PhysProof/Util/X.lean', 'PhysProof//Util/X.lean', 'PhysProof/./Util/X.lean', './/PhysProof/Util/X.lean', 'PhysProof\\Util\\X.lean',
    'PhysProof/Physics/../Util/X.lean', 'PhysProof/util/X.lean', 'readme.md', 'LakeFile.toml', '.GitHub/workflows/x.yml',
    'physproof/foundations/itfrombit/gapcorrectnessframes.lean',
  ];
  const no = ['PhysProof/Physics/Util.lean', 'PhysProof/Utilities/X.lean', 'docs/readme.md', 'PhysProof/Physics/A..B.lean'];
  assert.deepEqual(isProtected([...yes, ...no]), Object.fromEntries([...yes.map((p) => [p, true]), ...no.map((p) => [p, false])]));
});
