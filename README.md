# PhysProof Live

Pure single-URL bare-metal WebAssembly observatory, live Google Colab compiler telemetry dashboard, in-browser Lean 4 independent kernel verifier, WebGPU dependency DAG blueprinter, and verified RISC-V `rv64gc` emulator for [**mischa-thisness/PhysProof**](https://github.com/mischa-thisness/PhysProof) and [**mischa-thisness/lean-os**](https://github.com/mischa-thisness/lean-os) — live at [**https://physproof.thisness.us/**](https://physproof.thisness.us/).

## Architecture

Engineered strictly from live 240Hz Chrome GPU + Wasm SIMD128 benchmarks on Cloudflare Workers Free Tier (`$0/mo`, `1 ms` Worker startup, `<20 ms` cold boot, zero frontend frameworks, zero build bundlers, strict no-`unsafe-inline` CSP):

### Three Rust → WebAssembly Cores
| Crate | Output Asset | Size (Raw / Brotli-11) | Load Strategy | Role |
|---|---|---|---|---|
| `crates/physproof-wasm/` | `public/physproof.wasm` | `1,665 B` / `886 B` | Inlined in `GET /` (1-RTT) | `#![no_std]` SIMD128 ASCII folding, multi-term AND search across all modules in `~10 µs`, in-place Shell sort |
| `crates/physproof-kernel/` | `public/kernel.wasm` | `543.6 KB` / `140.6 KB` | Lazy Web Worker (`VERIFY KERNEL`) | Unmodified upstream Rust **`nanoda_lib v0.4.33`** independent Lean 4 dependent typechecker (`8 MiB` Wasm stack) verifying `lean4export v3.1.0` NDJSON closures in `<250 ms` on visitor CPUs |
| `crates/physproof-riscv/` | `public/riscv.wasm` | `8,734 B` / `2,538 B` | Lazy (`#riscv` tab) | `#![no_std]` RISC-V `rv64gc` (RV64I + M + Zicsr + Privileged) emulator with PMP NAPOT checks, Sv39 3-level MMU, and NS16550A UART0 (`0x10000000`) |

### Five Zero-Reload Single-URL Views (`https://physproof.thisness.us/`)
- **`INDEX` (`1`, `/`)** — Fixed 52-node `contain: strict` `translate3d` virtualized table (0 dropped frames at 240Hz, Watch `<320px` → Phone → 32" 4K OLED → 10-ft TV) backed by zero-copy `PPL2` packed binary (`/physproof.bin`) and lazy `unicode-range` **JuliaMono v0.63.2** WOFF2 math shards.
- **`GRAPH` (`2` / `G`, `#graph`)** — Lazy-loaded 240Hz WebGPU (`WGSL` + `enable subgroups;` compute/render, automatic WebGL2/2D fallback) visual blueprinter (`public/graph.js`) rendering the `PPLG` import dependency DAG (`/graph.bin`, `47.8 KB`, `1,422` nodes, `3,125` directed internal edges) with click-to-isolate upstream/downstream transitive dependency cones, kernel-verifiable theorem rings, and live `LiveTraceRoom` exploration arcs.
- **`LIVE` (`3` / `L`, `#live`)** — Real-time WebSocket drawer (`wss://physproof.thisness.us/?ch=live`, SQLite `LiveTraceRoom` DO with WebSocket Hibernation) streaming sanitized Antigravity thinking traces, `lake build` logs, and a live compact Google Colab build-rig HUD + 500ms sparkline.
- **`TELEMETRY` (`4` / `T`, `#telemetry`)** — Real-time observatory (`wss://physproof.thisness.us/?ch=telemetry`, SQLite `TelemetryHub` DO + `Workers Analytics Engine` 90-day dataset) surfacing:
  - **Google Colab Build Rig & Lean 4 Compile Telemetry:** Scrubbed GCE/Colab CPU/cache/RAM/disk/kernel/region/ASN/egress specs, live 500ms-sampled CPU/RAM/Disk/Net sparklines, `lake exe cache get` metrics, per-module `-Dprofiler=true` elaboration vs kernel typecheck timing & heartbeats, `#print axioms` output, top 10 profiler hotspots, and Colab CU burn (`builds/latest.json` persisted in R2).
  - **Cloudflare Edge & Live Browser Viewports:** Live viewport resize telemetry, display Hz, P3/HDR, WebGPU/subgroups/f16 + WebGL2 renderer strings, `Accept-CH` Client Hints, Cloudflare PoP/HTTP3/TLSv1.3, Core Web Vitals, and LoAF counts (zero cookies, zero raw IPs).
- **`RISC-V` (`5` / `R`, `#riscv`)** — Interactive cockpit (`public/riscv_ui.js`, `/lean-os.json`) running the byte-identical Lean 4 `bv_decide` + Charon/Aeneas + QEMU `virt` verified ROMs from [**mischa-thisness/lean-os**](https://github.com/mischa-thisness/lean-os) (`SUPEROPT` 48 B / 11 cycles vs `BASELINE` 68 B / 16 cycles) with live UART0 `"OK\n"` console, PC-highlighted RV64GC disassembly, 32× 64-bit GPR delta bank, CSR/PMP/Sv39 MMU inspector, and autonomous superoptimization trace.
- **`VERIFY KERNEL` (`V`, `#verify`)** — Slide-over drawer (`public/kernel_ui.js`, `public/kernel_worker.js`) fetching real `lean4export v3.1.0` proof closures from R2 (`/proofs.json`, `/proof-*.ndjson.gz`) and independently verifying every declaration, proof-term AST size, pretty-printed Lean 4 signature, and axiom closure inside a Web Worker.

## Pure Single-URL Edge Multiplexer (`src/worker.ts`)

Zero sub-pages, zero `/api/*` or `/ws/*` subpaths:

- **`GET /`** — Serves the unified OLED `#000000` app with live R2 metadata, latest build telemetry, and inlined `1,665 B` Rust SIMD128 Wasm baked into `<script id="ppl-boot" type="application/json">` (strict no-`unsafe-inline` CSP), plus `103 Early Hints` for `/physproof.bin` and full `Accept-CH` Client Hints.
- **`GET /` (`Upgrade: websocket`)** — Multiplexes `wss://physproof.thisness.us/?ch=live` (`LiveTraceRoom` DO) and `?ch=telemetry` (`TelemetryHub` DO).
- **`POST /`** — Routes passive browser/viewport/GPU telemetry beacons (`Analytics Engine` + `TelemetryHub`), Bearer-authenticated live trace & Colab build ingest (`X-PhysProof-Op: ingest`), and HMAC-SHA256 verified GitHub push webhooks (`X-GitHub-Event` -> `repository_dispatch` via `GITHUB_DISPATCH_TOKEN`) by header.
- **`PUT /`** — Bearer-authenticated R2 publisher (`X-PhysProof-File`: `physproof.bin`, `meta.json`, `graph.bin`, `proofs/manifest.json`, `proofs/<key>.ndjson.gz`, `riscv/lean-os.json`).
- **Lazy Binary & Manifest Routes:** `GET /physproof.bin` (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`), `GET /graph.bin`, `GET /proofs.json`, `GET /proof-<key>.ndjson.gz`, `GET /lean-os.json`.

## Development, Streaming & Verification

```bash
npm ci
npm run build:wasm      # Compile all 3 Rust->Wasm crates (physproof.wasm, kernel.wasm, riscv.wasm)
npm run extract         # Re-extract PPL2 physproof.bin + PPLG graph.bin + meta.json from ../PhysProof
npm run verify          # Build all Wasm + tsc --noEmit + 7 unit tests + zero-PII privacy_scan.py
npm run dev             # Local Cloudflare Worker + Static Assets server
npm run deploy          # Deploy Worker + Static Assets to https://physproof.thisness.us/
```

### Live Colab Profiled Build & Zero-PII Trace Shipping

```bash
# Run a targeted profiled Lean 4 build on Google Colab High-RAM CPU with 500ms rig telemetry + #print axioms
python scripts/colab_profiled_build.py --session physproof --run-id colab-poc

# Stream any local Lean/shell command live into #live
python scripts/physproof_streamd.py --cmd "lake build PhysProof.Validation.HeadlineScopeLedger"

# Tail an opted-in Antigravity transcript (strict PLANNER_RESPONSE allowlist + deterministic zero-PII scrubber)
python scripts/physproof_streamd.py --transcript <path-to-transcript_full.jsonl>
```

## Sibling Repositories

- [**mischa-thisness/PhysProof**](https://github.com/mischa-thisness/PhysProof) — Pure Lean 4 (`v4.36.0-rc2`) + Mathlib physics/computation formalization (CC0-1.0).
- [**mischa-thisness/lean-os**](https://github.com/mischa-thisness/lean-os) — Verified RISC-V `rv64gc` bare-metal firmware (`#![no_std]` Rust extracted via Charon + Aeneas, Lean 4 `v4.36.0` `bv_decide` ROM & superoptimization proofs, QEMU `virt` boot, MIT).

## AI Authorship & Provenance

This repository was designed, benchmarked, and built by **Mischa** (`mischa-thisness`) in direct collaboration with AI coding and research agents (Google Antigravity / Gemini). Every Wasm binary size, in-browser `nanoda_lib` typecheck timing, Colab hardware/profiler metric, 240Hz frame profile, RISC-V boot trace, privacy scan, and CI check is mechanically verified against live toolchains and production endpoints rather than estimated.

## Changelog & License

- Release history: [CHANGELOG.md](CHANGELOG.md)
- License: [MIT](LICENSE)
- Third-party attributions:
  - [`nanoda_lib v0.4.33`](https://github.com/ammkrn/nanoda_lib) (Apache-2.0) — upstream independent Lean 4 kernel compiled into `public/kernel.wasm`.
  - Bundled Lean math font shards derived from `JuliaMono v0.63.2` under SIL Open Font License 1.1.
