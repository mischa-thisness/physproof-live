import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const manifest = path.join(root, 'crates', 'physproof-wasm', 'Cargo.toml');
const outSrc = path.join(
  root,
  'crates',
  'physproof-wasm',
  'target',
  'wasm32-unknown-unknown',
  'release',
  'physproof_wasm.wasm'
);
const outDst = path.join(root, 'public', 'physproof.wasm');

const rustflags = [
  '-C target-feature=+simd128,+bulk-memory',
  '-C link-arg=--import-memory',
  '-C link-arg=--initial-memory=2097152',
  '-C link-arg=--max-memory=2097152',
  '-C link-arg=--global-base=2031616',
  '-C link-arg=-z',
  '-C link-arg=stack-size=16384',
].join(' ');

const res = spawnSync(
  'cargo',
  ['build', '--manifest-path', manifest, '--target', 'wasm32-unknown-unknown', '--release'],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, RUSTFLAGS: rustflags },
  }
);

if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

fs.copyFileSync(outSrc, outDst);
const raw = fs.readFileSync(outDst);
const br = zlib.brotliCompressSync(raw, {
  params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
});
console.log(`Built public/physproof.wasm: ${raw.length} B raw | ${br.length} B Brotli-11`);

// Build lazy-loaded in-browser Lean 4 independent kernel (upstream nanoda_lib)
const kernelManifest = path.join(root, 'crates', 'physproof-kernel', 'Cargo.toml');
if (fs.existsSync(kernelManifest)) {
  const kOutSrc = path.join(
    root,
    'crates',
    'physproof-kernel',
    'target',
    'wasm32-unknown-unknown',
    'release',
    'physproof_kernel.wasm'
  );
  const kOutDst = path.join(root, 'public', 'kernel.wasm');
  const kRes = spawnSync(
    'cargo',
    ['build', '--manifest-path', kernelManifest, '--target', 'wasm32-unknown-unknown', '--release'],
    {
      cwd: root,
      stdio: 'inherit',
      env: { ...process.env, RUSTFLAGS: '-C link-arg=-zstack-size=8388608' },
    }
  );
  if (kRes.status !== 0) {
    process.exit(kRes.status ?? 1);
  }
  fs.copyFileSync(kOutSrc, kOutDst);
  const kRaw = fs.readFileSync(kOutDst);
  const kBr = zlib.brotliCompressSync(kRaw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  console.log(`Built public/kernel.wasm: ${kRaw.length} B raw | ${kBr.length} B Brotli-11`);
}

// Build lazy-loaded in-browser RISC-V rv64gc emulator for lean-os
const riscvManifest = path.join(root, 'crates', 'physproof-riscv', 'Cargo.toml');
if (fs.existsSync(riscvManifest)) {
  const rOutSrc = path.join(
    root,
    'crates',
    'physproof-riscv',
    'target',
    'wasm32-unknown-unknown',
    'release',
    'physproof_riscv.wasm'
  );
  const rOutDst = path.join(root, 'public', 'riscv.wasm');
  const rRes = spawnSync(
    'cargo',
    ['build', '--manifest-path', riscvManifest, '--target', 'wasm32-unknown-unknown', '--release'],
    { cwd: root, stdio: 'inherit' }
  );
  if (rRes.status !== 0) {
    process.exit(rRes.status ?? 1);
  }
  fs.copyFileSync(rOutSrc, rOutDst);
  const rRaw = fs.readFileSync(rOutDst);
  const rBr = zlib.brotliCompressSync(rRaw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  console.log(`Built public/riscv.wasm: ${rRaw.length} B raw | ${rBr.length} B Brotli-11`);
}
