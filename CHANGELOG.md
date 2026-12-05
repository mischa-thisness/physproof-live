# Changelog

All notable changes to `physproof-live` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- **Auto-Sync Dependency Graph (`graph.bin`) on `PhysProof` Push (`.github/workflows/ci.yml`):** Extended `sync-corpus` to `PUT` freshly extracted `graph.bin` (`PPLG` DAG) alongside `physproof.bin` and `meta.json` with an explicit `User-Agent` header so `#graph` stays synchronized with `mischa-thisness/PhysProof` `main` automatically.

## [0.6.2] - 2026-12-05

### Added
- **Parallel Dual Live Feeds (`#live` `PARALLEL | PHYSPROOF | LEAN OS`, `src/worker.ts`, `public/app.js`, `public/index.html`, `public/app.css`):** Upgraded the Live panel to stream BOTH **PhysProof Lean Source** (`?ch=live&room=main`) and **Lean OS // RV64GC** (`?ch=live&room=lean-os`) simultaneously side by side over independent hibernatable `LiveTraceRoom` Durable Object WebSockets, with per-stream status/viewer pills, rig strips, rate counters, header/RISC-V live pulse indicators, and hash deep-links (`#live`, `#live-physproof`, `#live-lean-os`).
- **Live `lean-os` Manifest Push & Auto-Reload (`src/worker.ts`, `public/riscv_ui.js`):** Uploading `riscv/lean-os.json` via `PUT /` now automatically broadcasts a `manifest_updated` event to the `lean-os` `LiveTraceRoom` so open `#riscv` cockpits hot-reload newly verified ROMs, superopt traces, and dynamic ROM byte/cycle button labels with zero page reload.
- **Multi-Room Zero-PII Shipper (`scripts/physproof_streamd.py`, `tests/streamd_scrubber.test.mjs`):** Added `--room <main|lean-os>` routing and `LeanOS.*` / `firmware/src/*.rs` module detection alongside `PhysProof.*`.

## [0.6.1] - 2026-12-05

### Changed
- **Documentation & Metadata Refresh (`README.md`, `public/llms.txt`, `AGENTS.md`, `package.json`, `wrangler.jsonc`, `src/worker.ts`, `scripts/physproof_streamd.py`):** Documented all three Rust→Wasm cores (`physproof.wasm`, `kernel.wasm` / `nanoda_lib v0.4.33`, `riscv.wasm`), all five single-URL views (`INDEX | GRAPH | LIVE | TELEMETRY | RISC-V` + `VERIFY KERNEL`), Colab profiled build streaming, `mischa-thisness/lean-os` integration, and third-party license attributions (`nanoda_lib` Apache-2.0, `JuliaMono` SIL OFL 1.1).
- **Dynamic Corpus Count Placeholder (`public/index.html`, `public/app.js`):** Search placeholder now updates dynamically from live R2 metadata (`meta.stats.total_modules`) instead of staying hardcoded at `1,422`.

## [0.6.0] - 2026-12-05

### Added
- **Lazy-Loaded In-Browser RISC-V `rv64gc` Wasm Emulator (`crates/physproof-riscv/`, `public/riscv.wasm`, `public/riscv_ui.js`):** Bare-metal `#![no_std]` Rust→`wasm32-unknown-unknown` emulator (**`8,734 B` raw / `2,538 B` Brotli-11**) with RV64I + M + Zicsr + Privileged (`WFI`/`MRET`/`SFENCE.VMA`), PMP NAPOT protection checks, Sv39 3-level MMU walker, and NS16550A UART0 (`0x10000000`).
- **Verified `lean-os` Cockpit (`#riscv` tab, `5`/`R`, `GET /lean-os.json`):** Executes the exact byte-identical reset-vector ROMs from sibling repo [`mischa-thisness/lean-os`](https://github.com/mischa-thisness/lean-os) (verified with real Charon + Aeneas, Lean 4 `bv_decide`, `0 sorry`, `0` custom axioms, and QEMU `virt`) live in Chrome with live UART `"OK\n"` console, PC-highlighted RV64GC disassembly, 32× 64-bit GPR delta bank, CSR/PMP/Sv39 MMU inspector, single-step/run/auto-step controls, baseline (68 B / 16 cyc) vs superoptimized (48 B / 11 cyc, `-31.25%` cycles) ROM switcher, and autonomous `Aeneas` + `bv_decide` superoptimization trace.
- **Expanded CI Verification (`scripts/build_wasm.mjs`, `tests/wasm_and_worker.test.mjs`):** CI now builds and tests all 3 Wasm binaries (`physproof.wasm`, `kernel.wasm`, and `riscv.wasm` booting the verified superopt ROM and asserting `OK\n` + `pmpcfg0=0x1f` + `11` cycles).

## [0.5.0] - 2026-12-05

### Added
- **Lazy-Loaded In-Browser Lean 4 Kernel (`crates/physproof-kernel/`, `public/kernel.wasm`, `public/kernel_worker.js`, `public/kernel_ui.js`):** Compiled unmodified upstream Rust **`nanoda_lib v0.4.33`** to `wasm32-unknown-unknown` (`140.6 KB` Brotli-11, 8 MiB stack, running in a dedicated Web Worker with zero main-thread jank at 240Hz). Verifies real `lean4export v3.1.0` NDJSON proof closures exported from Google Colab into Cloudflare R2 (`/proofs.json`, `/proof-*.ndjson.gz`) directly on the visitor's CPU in `<200 ms` (`PhysProof.GridAreaLaw.exists_flip` 1,639 decls, `PhysProof.gapDetectorDirect_eq_hasGap` 1,875 decls, `PhysProof.kernel_simulable_by_bf` 2,116 decls) with exact declaration counts, proof-term AST size, pretty-printed kernel type signatures, and axiom closure verification.
- **Lazy-Loaded WebGPU (`WGSL` + `enable subgroups;`, WebGL2 fallback) Visual Blueprinter (`public/graph.js`, `GET /graph.bin`):** Renders the `1,422`-module, `3,125`-edge `PPLG` import dependency DAG at 240Hz inside the single-URL `#graph` view, with WGSL compute force-relaxation (`subgroupAdd` when supported), click-to-isolate exact upstream/downstream transitive dependency cones, kernel-verifiable theorem badges, and live `LiveTraceRoom` thought-trace pulsing arcs.
- **Expanded CI Verification Gate (`scripts/build_wasm.mjs`, `tests/wasm_and_worker.test.mjs`):** CI now compiles and mechanically verifies BOTH `public/physproof.wasm` and `public/kernel.wasm` (including end-to-end `nanoda_lib` typechecking of a real Lean 4 v3.1.0 NDJSON theorem) plus `public/data/graph.bin`.

## [0.4.1] - 2026-12-05

### Added
- **Exhaustive Google Colab Build Rig & Lean 4 Compile Telemetry (`src/live_trace_room.ts`, `src/telemetry_hub.ts`, `scripts/colab_profiled_build.py`):** SQLite + R2 (`builds/latest.json`) persistence and live WebSocket broadcast of scrubbed Google Colab server hardware specs (CPU model/cores/cache/MHz, RAM/swap, disk filesystem & seq R/W throughput, Linux kernel/distro, GCP region/ASN/egress RTT & Mbps), 500ms-sampled CPU/RAM/Disk/Net utilization sparklines, `lake exe cache get` metrics, per-module Lean 4 `-Dprofiler=true` elaboration vs kernel typecheck timing & heartbeats, `#print axioms` verification output, and Colab CU burn rate inside both `LIVE` and `TELEMETRY`.
- **End-to-End GitHub Webhook Dispatch:** Wired `GITHUB_DISPATCH_TOKEN` secret on Cloudflare Worker so `mischa-thisness/PhysProof` pushes trigger automatic CI R2 corpus re-sync.
- **GPU-Aligned DAG Binary Extraction (`scripts/extract_physproof.py`):** Added compact `PPLG` binary (`public/data/graph.bin`, 47.8 KB, 1,422 nodes, 3,125 directed internal import edges) ready for Phase 3 WebGPU visual blueprinting.
- **Hardened Zero-PII Scrubber (`scripts/physproof_streamd.py`):** Added recursive JSON object scrubbing (`scrub_obj`), `172.16-31.x.x` RFC1918 IP redaction, and Google OAuth (`ya29.*`) token scrubbing.

## [0.4.0] - 2026-12-04

### Changed
- **Pure Single-URL Bare-Metal Architecture (`https://physproof.thisness.us/`):** Eliminated separate `/live`, `/analytics`, `/api/*`, `/ws/*`, and `/webhook/*` subpaths. `GET /` now bakes live R2 metadata + inlined `1,665 B` Rust Wasm directly into the initial response (1-RTT boot, strict no-`unsafe-inline` CSP), `GET /` (`Upgrade: websocket`) multiplexes `ch=live` and `ch=telemetry`, `POST /` routes telemetry beacons / `physproof-streamd` ingest / GitHub push webhooks by header, and `PUT /` handles R2 corpus sync.
- **Unified Zero-Reload App:** Collapsed `INDEX`, `LIVE` trace drawer, and full `TELEMETRY` observatory natively inside `/` (`1`/`2`/`3`, `L`/`T`, `#live`/`#telemetry`), deleting `analytics.html`, `analytics.css`, and `analytics.js`.

## [0.3.0] - 2026-12-04

### Added
- **Cloudflare Workers Analytics Engine (`physproof_live_telemetry`):** Zero-latency 20-blob / 20-double dataset capturing every browser, viewport, GPU, refresh-rate, CWV, and `request.cf` Cloudflare edge dimension (PoP/colo, country/region/city, ASN/Org, HTTP/3, TLS cipher, TCP RTT) with 90-day SQL & GraphQL retention.
- **Real-Time Telemetry Observatory (`https://physproof.thisness.us/analytics`, `src/telemetry_hub.ts`):** SQLite-backed `TelemetryHub` Durable Object (`WebSocket Hibernation API`) streaming live active browsers, live viewport dimensions on resize, physical DPR resolution, measured display Hz, WebGPU/subgroups/f16 + WebGL2 renderer strings, CPU/RAM, `Accept-CH` Client Hints, Core Web Vitals, and LoAF counts with zero cookies and zero raw IPs stored.

## [0.2.0] - 2026-12-04

### Added
- **Phase 2 Live Trace Durable Object (`src/live_trace_room.ts`):** SQLite-backed `LiveTraceRoom` using Cloudflare's WebSocket Hibernation API (`$0` idle duration, `ping`/`pong` auto-response, `?since_seq=N` instant SQLite replay, constant-time Bearer `/api/live/ingest`, and single-string multi-viewer broadcast).
- **Live 240Hz Thought-Trace UI (`public/app.js`, `public/app.css`):** Real-time WebSocket drawer with rAF-coalesced rendering, color-coded `THINKING` / `TOOL` / `LEAN` / `STATUS` frames, clickable active-module jump-to-index links, viewer count, and exponential-backoff auto-reconnect.
- **Zero-PII Trace & Lean Build Shipper (`scripts/physproof_streamd.py`):** Strict `PLANNER_RESPONSE`-only allowlist tailer + live `lake build` command streamer with mandatory path/email/IP/token redaction before leaving the local workstation.
- **Production Cutover:** Bound `https://physproof.thisness.us` directly to `physproof-live`, wired GitHub `push` webhook on `mischa-thisness/PhysProof`, and archived legacy `mischa-thisness/physproof-site`.

## [0.1.0] - 2026-12-04

### Added
- Bare-metal Rust `#![no_std]` WebAssembly SIMD128 (`wasm32-unknown-unknown`) search and filter kernel (`crates/physproof-wasm/`, ~1.5 KB raw / ~800 B Brotli).
- Deterministic `PhysProof` binary corpus extractor (`scripts/extract_physproof.py`) emitting zero-copy `PPL2` packed binary (`public/data/physproof.bin`) and `public/data/meta.json` across all 1,422 Lean modules (1,369 project + 53 vendored `lean-quantuminfo`).
- Precision Telemetry Instrument OLED `#000000` Watch-to-TV frontend (`public/index.html`, `public/app.css`, `public/app.js`) with fixed 52-node `contain: strict` `translate3d` virtualization (zero dropped frames at 240Hz), keyboard/D-pad spatial navigation, `/` and `Ctrl+F` instant Wasm filtering, and pre-wired Phase 2 `/live` thinking-trace panel.
- Lazy `unicode-range` Lean 4 / Mathlib math typography shards (`JuliaMono v0.63.2` subsetted strictly to the exact 382 non-ASCII codepoints used in `PhysProof`).
- Cloudflare Workers + Workers Static Assets + R2 edge runtime (`src/worker.ts`, `cloudflare.config.ts`) with HTTP/3, 103 Early Hints, `application/x-protobuf` compression, RFC 9842 `Use-As-Dictionary` support, and HMAC-SHA256 verified GitHub `push` webhook sync endpoint.
- Automated privacy/PII guard (`scripts/privacy_scan.py`), unit tests, and GitHub Actions CI workflow.
