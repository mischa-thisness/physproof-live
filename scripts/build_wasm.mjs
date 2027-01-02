import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const ISA_FEATURES = '+simd128,+bulk-memory,+nontrapping-fptoint,+sign-ext';
// Rust stores the source paths of dependencies in the Wasm file. Without the remapping, everyone who downloads it could
// read the home folder of whoever built it.
const REMAP_PATHS = `--remap-path-prefix=${process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo')}=/cargo`;

function findWasmOpt() {
  const candidates = [
    process.env.WASM_OPT,
    path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'wasm-opt.exe' : 'wasm-opt'),
    'wasm-opt',
  ].filter(Boolean);
  for (const bin of candidates) {
    const chk = spawnSync(bin, ['--version'], { stdio: 'pipe' });
    if (chk.status === 0) return bin;
  }
  return null;
}

const wasmOptBin = findWasmOpt();
if (wasmOptBin) {
  console.log(`Using wasm-opt: ${wasmOptBin}`);
}

function newestSourceMtimeMs(dirPath) {
  let newest = 0;
  const stack = [dirPath];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(cur, { withFileTypes: true });
    } catch (_) {
      continue;
    }
    for (const ent of entries) {
      if (ent.name === 'target' || ent.name === '.git') continue;
      const full = path.join(cur, ent.name);
      if (ent.isDirectory()) {
        stack.push(full);
      } else if (ent.isFile()) {
        try {
          const mt = fs.statSync(full).mtimeMs;
          if (mt > newest) newest = mt;
        } catch (_) {}
      }
    }
  }
  return newest;
}

function hasValidWasmMagic(filePath) {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4);
    const n = fs.readSync(fd, buf, 0, 4, 0);
    fs.closeSync(fd);
    return n === 4 && buf[0] === 0x00 && buf[1] === 0x61 && buf[2] === 0x73 && buf[3] === 0x6d;
  } catch (_) {
    return false;
  }
}

function buildCrate({ dir, artifact, outPath, rustflags, wasmOptLevel = '-O3' }) {
  const manifest = path.join(root, 'crates', dir, 'Cargo.toml');
  if (!fs.existsSync(manifest)) return;
  const outDst = path.join(root, outPath);
  if (!wasmOptBin && !process.env.FORCE_WASM_BUILD && fs.existsSync(outDst) && hasValidWasmMagic(outDst)) {
    const dstMtime = fs.statSync(outDst).mtimeMs;
    const srcMtime = newestSourceMtimeMs(path.join(root, 'crates', dir));
    if (dstMtime >= srcMtime) {
      const sz = fs.statSync(outDst).size;
      console.log(`Kept ${outPath}: ${sz} B raw (wasm-opt unavailable; crate unchanged)`);
      return;
    }
  }
  const outSrc = path.join(
    root,
    'crates',
    dir,
    'target',
    'wasm32-unknown-unknown',
    'release',
    artifact
  );
  // Unlike RUSTFLAGS, this variable allows spaces in a path.
  const env = { ...process.env, CARGO_ENCODED_RUSTFLAGS: [...rustflags.split(' '), REMAP_PATHS].join('\x1f') };
  const res = spawnSync(
    'cargo',
    ['build', '--manifest-path', manifest, '--target', 'wasm32-unknown-unknown', '--release'],
    { cwd: root, stdio: 'inherit', env }
  );
  if (res.status !== 0) {
    process.exit(res.status ?? 1);
  }
  fs.mkdirSync(path.dirname(outDst), { recursive: true });

  let optNote = '';
  if (wasmOptBin && wasmOptLevel) {
    const preLen = fs.statSync(outSrc).size;
    const tmpOpt = `${outDst}.opt.wasm`;
    const optRes = spawnSync(
      wasmOptBin,
      [
        wasmOptLevel,
        '--enable-simd',
        '--enable-bulk-memory',
        '--enable-nontrapping-float-to-int',
        '--enable-sign-ext',
        '--enable-mutable-globals',
        '--strip-debug',
        '--strip-producers',
        outSrc,
        '-o',
        tmpOpt,
      ],
      { cwd: root, stdio: 'pipe' }
    );
    if (optRes.status === 0 && fs.existsSync(tmpOpt)) {
      fs.renameSync(tmpOpt, outDst);
      const postLen = fs.statSync(outDst).size;
      const pct = preLen > 0 ? (((preLen - postLen) / preLen) * 100).toFixed(1) : '0.0';
      optNote = ` (wasm-opt ${wasmOptLevel}: -${pct}%)`;
    } else {
      try { fs.unlinkSync(tmpOpt); } catch (_) {}
      console.error(`wasm-opt failed, so ${outPath} was not updated: ${optRes.error?.message || optRes.stderr?.toString().trim() || `status ${optRes.status}`}`);
      process.exit(1);
    }
  } else {
    fs.copyFileSync(outSrc, outDst);
  }

  const raw = fs.readFileSync(outDst);
  const br = zlib.brotliCompressSync(raw, {
    params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 },
  });
  console.log(`Built ${outPath}: ${raw.length} B raw | ${br.length} B Brotli-11${optNote}`);
}

// 1. Inlined 1-RTT PPL3 index search & O(n) LSD Radix sort core (#![no_std], SIMD128, fixed 2 MiB imported memory)
buildCrate({
  dir: 'physproof-wasm',
  artifact: 'physproof_wasm.wasm',
  outPath: path.join('public', 'physproof.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: [
    `-C target-feature=${ISA_FEATURES}`,
    '-C link-arg=--import-memory',
    '-C link-arg=--initial-memory=2097152',
    '-C link-arg=--max-memory=2097152',
    '-C link-arg=--global-base=2031616',
    '-C link-arg=-z',
    '-C link-arg=stack-size=16384',
  ].join(' '),
});

// 2. Cloudflare Worker Edge bare-metal Wasm core (#![no_std]: PPL2/PPL3/PPLG validation, nibble-LUT CRC32, O(n) Quickselect quantiles)
buildCrate({
  dir: 'physproof-edge',
  artifact: 'physproof_edge.wasm',
  outPath: path.join('src', 'edge.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 3. Forever append-only log & telemetry SIMD128 engine (#![no_std], push_batch, O(n) merge, Quickselect quantiles)
buildCrate({
  dir: 'physproof-log',
  artifact: 'physproof_log.wasm',
  outPath: path.join('public', 'log.wasm'),
  wasmOptLevel: '-O3',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 4. Bare-metal DAG analytics, blast-radius closure, SIMD128 layout morph & 240Hz hit-test core (#![no_std])
buildCrate({
  dir: 'physproof-graph',
  artifact: 'physproof_graph.wasm',
  outPath: path.join('public', 'graph.wasm'),
  wasmOptLevel: '-O3',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 5. Lazy-loaded in-browser Lean 4 independent kernel (upstream nanoda_lib, optimized for wire size + speed)
buildCrate({
  dir: 'physproof-kernel',
  artifact: 'physproof_kernel.wasm',
  outPath: path.join('public', 'kernel.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=8388608`,
});

// 6. Lazy-loaded in-browser RISC-V rv64gc emulator + cached 8-entry PMP + native disassembler (#![no_std])
buildCrate({
  dir: 'physproof-riscv',
  artifact: 'physproof_riscv.wasm',
  outPath: path.join('public', 'riscv.wasm'),
  wasmOptLevel: '-O3',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 7. Lazy-loaded bare-metal educational tooltip catalog, multi-domain resolver & viewport layout core (#![no_std])
buildCrate({
  dir: 'physproof-tips',
  artifact: 'physproof_tips.wasm',
  outPath: path.join('public', 'tips.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 8. Lazy-loaded offline-first 240Hz Symplectic Mechanics & Negative-Control Wasm lab (#![no_std], < 64 KB)
buildCrate({
  dir: 'physproof-control',
  artifact: 'physproof_control.wasm',
  outPath: path.join('public', 'control.wasm'),
  wasmOptLevel: '-O3',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 9. Lazy-loaded UI Layout, Command Palette & Track 3 Hensen Raw-Data Wasm core (#![no_std], < 8 KB)
buildCrate({
  dir: 'physproof-ui',
  artifact: 'physproof_ui.wasm',
  outPath: path.join('public', 'ui.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 10. Lazy-loaded bare-metal Stage-0 LRAT binary proof & VCG clause-binding verifier (#![no_std], < 16 KB)
buildCrate({
  dir: 'physproof-lrat',
  artifact: 'physproof_lrat.wasm',
  outPath: path.join('public', 'stage0_lrat.wasm'),
  wasmOptLevel: '-O3',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 11. Lazy-loaded bare-metal QF_BV CDCL+LRAT SMT solver pinned to physproof-system/metal/tcb/stage0-lrat-check (#![no_std], #soc only)
buildCrate({
  dir: 'physproof-metal-smt',
  artifact: 'physproof_metal_smt.wasm',
  outPath: path.join('public', 'metal-smt.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 12. Lazy-loaded bare-metal Trace2FSM hypervisor MMIO/DMA classifier & Mealy automaton learner (#![no_std], #soc only)
buildCrate({
  dir: 'physproof-metal-trace',
  artifact: 'physproof_metal_trace.wasm',
  outPath: path.join('public', 'metal-trace.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 12b. Lazy-loaded bare-metal Proof Quality & Physical Reality reference solver + LQAS/Ville core (#![no_std], #quality only, <= 16 KB)
buildCrate({
  dir: 'physproof-quality',
  artifact: 'physproof_quality.wasm',
  outPath: path.join('public', 'quality.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=16384`,
});

// 13. Lazy-loaded arithmetic of single lab pages (#![no_std], one crate per page)
for (const [key, wasmOptLevel] of [['noise', '-O3'], ['regime', '-O3'], ['sixj', '-Oz'], ['foam', '-Oz'], ['sprinkle', '-Oz'], ['posets', '-O3'], ['antiparticles', '-O3'], ['influence', '-O3'], ['order', '-O3'], ['law', '-Oz'], ['which', '-Oz'], ['tent', '-Oz'], ['cliff', '-O3'], ['break', '-Oz']]) {
  buildCrate({
    dir: `physproof-${key}`,
    artifact: `physproof_${key}.wasm`,
    outPath: path.join('public', `lab_${key}.wasm`),
    wasmOptLevel,
    rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=65536`,
  });
}

buildCrate({
  dir: 'physproof-doors',
  artifact: 'physproof_doors.wasm',
  outPath: path.join('public', 'lab_doors.wasm'),
  wasmOptLevel: '-Oz',
  rustflags: `-C target-feature=${ISA_FEATURES} -C link-arg=-zstack-size=65536`,
});

// Hard guard: verify control.wasm, stage0_lrat.wasm, metal-smt.wasm, and metal-trace.wasm magic bytes and size caps
for (const [rel, cap] of [
  [path.join('public', 'control.wasm'), 512 * 1024],
  [path.join('public', 'stage0_lrat.wasm'), 16 * 1024],
  [path.join('public', 'metal-smt.wasm'), 48 * 1024],
  [path.join('public', 'metal-trace.wasm'), 32 * 1024],
]) {
  const wasmPath = path.join(root, rel);
  const raw = fs.readFileSync(wasmPath);
  if (raw.length < 8 || raw[0] !== 0x00 || raw[1] !== 0x61 || raw[2] !== 0x73 || raw[3] !== 0x6d) {
    throw new Error(`Invalid Wasm magic header in ${wasmPath}`);
  }
  if (raw.length >= cap) {
    throw new Error(`${rel} exceeded ${cap} B cap: ${raw.length} B`);
  }
}
