# PhysProof Live (`physproof-live`) — Agent Context

Read `README.md`, `CHANGELOG.md`, and `public/llms.txt` for full architecture, routes, and release history.

## Core Invariants
- **Pure Single-URL `/` Architecture:** Zero sub-pages, zero `/api/*` or `/ws/*` subpaths. All views (`INDEX`, `GRAPH`, `LIVE`, `TELEMETRY`, `RISC-V`, and `VERIFY KERNEL` drawer) and forever log queries (`/?log=live|telemetry|sessions|builds|archive[&format=ndjson]`) live on `https://physproof.thisness.us/` with `#hash` navigation and zero page reloads.
- **Bare-Metal Rust Wasm First (8 Cores):** All heavy compute and static knowledge tables run in zero-glue `#![no_std]` Rust Wasm (`physproof.wasm`, `edge.wasm`, `log.wasm`, `graph.wasm`, `riscv.wasm`, `soc.wasm`, `tips.wasm`) + `nanoda_lib` (`kernel.wasm`) + WGSL GPU shaders; JS stays strictly the irreducible DOM/WebSocket/WebGPU/Cloudflare binding shim.
- **Forever Append-Only Live Feeds & Telemetry (HARD STOP ON DELETION/TRUNCATION):** NEVER add ring-buffer caps, `DELETE FROM` pruning, destructive `clear`, or text/DOM truncation to `LiveTraceRoom`, `TelemetryHub`, client viewers, or `physproof_streamd.py`/`colab_profiled_build.py`. Every event persists forever in DO SQLite + immutable CRC32-verified R2 NDJSON chunks.
- **Cold Boot `<20 ms`:** Only `physproof.wasm` (inlined), `app.css`, `app.js`, `telemetry.js`, and `/physproof.bin` load on initial paint. Heavy modules (`log.wasm`, `tips.wasm`/`tooltips.js`, `graph.js`/`graph.wasm`/`graph.bin`, `kernel_ui.js`/`kernel_worker.js`/`kernel.wasm`, `riscv_ui.js`/`riscv.wasm`/`lean-os.json`, `tags.json`, `soc.json`, `env-manifest.json`) MUST remain strictly lazy-loaded on first user activation or non-blocking post-paint.
- **OLED `#000000` & Strict CSP:** Zero frontend frameworks, zero light theme, zero inline scripts/styles (`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'`).
- **Zero-PII & Zero-Secret Hard Stop:** Never commit surnames, personal emails, private/Tailscale IPs, home paths, or tokens. Every change MUST pass `npm run verify` (`build:wasm`, `tsc --noEmit`, unit tests, and `scripts/privacy_scan.py`).

## Verification Gate
```bash
npm run verify   # Builds all 7 repo Rust->Wasm crates, typechecks Worker, runs all unit tests, runs zero-PII scanner
```
