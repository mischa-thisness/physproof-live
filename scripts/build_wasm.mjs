import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');

function buildCrate({ dir, artifact, outPath, rustflags }) {
  const manifest = path.join(root, 'crates', dir, 'Cargo.toml');
  if (!fs.existsSync(manifest)) return;
  const outSrc = path.join(
    root,
    'crates',
    dir,
    'target',
    'wasm32-unknown-unknown',
    'release',
    artifact
  );
  const env = rustflags ? { ...process.env, RUSTFLAGS: rustflags } : { ...process.env };
  const res = spawnSync(
    'cargo',
    ['build', '--manifest-path', manifest, '--target', 'wasm32-unknown-unknown', '--release'],
    { cwd: root, stdio: 'inherit', env }
  );
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
  const outDst = path.join(root, outPath);
  fs.mkdirSync(path.dirname(outDst), { recursive: true });
  fs.copyFileSync(outSrc, outDst);
  const raw = fs.readFileSync(outDst);
  const br = zlib.brotliCompressSync(raw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  console.log(`Built ${outPath}: ${raw.length} B raw | ${br.length} B Brotli-11`);
}

// 1. Inlined 1-RTT PPL2 index search core (#![no_std], SIMD128, fixed 2 MiB imported memory)
buildCrate({
  dir: 'physproof-wasm',
  artifact: 'physproof_wasm.wasm',
  outPath: path.join('public', 'physproof.wasm'),
  rustflags: [
    '-C target-feature=+simd128,+bulk-memory',
    '-C link-arg=--import-memory',
    '-C link-arg=--initial-memory=2097152',
    '-C link-arg=--max-memory=2097152',
    '-C link-arg=--global-base=2031616',
    '-C link-arg=-z',
    '-C link-arg=stack-size=16384',
  ].join(' '),
});

// 2. Cloudflare Worker Edge bare-metal Wasm core (#![no_std]: PPL2/PPLG validation, CRC32, quantiles)
buildCrate({
  dir: 'physproof-edge',
  artifact: 'physproof_edge.wasm',
  outPath: path.join('src', 'edge.wasm'),
  rustflags: '-C target-feature=+bulk-memory -C link-arg=-zstack-size=16384',
});

// 3. Forever append-only log & telemetry SIMD128 engine (#![no_std], growable linear memory)
buildCrate({
  dir: 'physproof-log',
  artifact: 'physproof_log.wasm',
  outPath: path.join('public', 'log.wasm'),
  rustflags: '-C target-feature=+simd128,+bulk-memory -C link-arg=-zstack-size=16384',
});

// 4. Bare-metal DAG analytics, blast-radius closure, layout & 240Hz hit-test core (#![no_std])
buildCrate({
  dir: 'physproof-graph',
  artifact: 'physproof_graph.wasm',
  outPath: path.join('public', 'graph.wasm'),
  rustflags: '-C target-feature=+bulk-memory -C link-arg=-zstack-size=16384',
});

// 5. Lazy-loaded in-browser Lean 4 independent kernel (upstream nanoda_lib)
buildCrate({
  dir: 'physproof-kernel',
  artifact: 'physproof_kernel.wasm',
  outPath: path.join('public', 'kernel.wasm'),
  rustflags: '-C link-arg=-zstack-size=8388608',
});

// 6. Lazy-loaded in-browser RISC-V rv64gc emulator + native disassembler + PMP decoder (#![no_std])
buildCrate({
  dir: 'physproof-riscv',
  artifact: 'physproof_riscv.wasm',
  outPath: path.join('public', 'riscv.wasm'),
});
