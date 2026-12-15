# PhysProof Live (`physproof-live`) — Agent Context

Read `README.md`, `CHANGELOG.md`, and `public/llms.txt` for full architecture, routes, and release history.

## Core Invariants
- **Pure Single-URL `/` Architecture:** Zero sub-pages, zero `/api/*` or `/ws/*` subpaths. All views (`INDEX`, `GRAPH`, `JOURNAL`, `OS` `#os`/`#riscv`, `SILICON` `#soc`, `CONTROL` `#control`, `LAB` `#lab`, `LIVE` `#live`, `TELEMETRY` `#telemetry`, `ENGINE` `#engine`, `STACK` 8-layer + 5-Repo Trust Stack popover, lazy beautified Lean 4 & Markdown Viewer via `/?src=...`, and `VERIFY KERNEL` drawer with `85` proofs) and forever log queries (`/?log=live|telemetry|sessions|builds|archive[&format=ndjson|sse]`) live on `https://physproof.thisness.us/` with `#hash` navigation and zero page reloads.
- **Bare-Metal Rust Wasm First (10 Cores):** All heavy compute and static knowledge tables run in zero-glue `#![no_std]` Rust Wasm (`physproof.wasm`, `edge.wasm`, `ui.wasm`, `log.wasm`, `graph.wasm`, `riscv.wasm`, `soc.wasm`, `control.wasm`, `tips.wasm`) + `nanoda_lib` (`kernel.wasm`) + WGSL GPU shaders; JS stays strictly the irreducible DOM/WebSocket/WebGPU/Cloudflare binding shim.
- **Forever Append-Only Live Feeds & Telemetry (HARD STOP ON DELETION/TRUNCATION):** NEVER add ring-buffer caps, `DELETE FROM` pruning, destructive `clear`, or text/DOM truncation to `LiveTraceRoom`, `TelemetryHub`, client viewers, or `physproof_streamd.py`/`colab_profiled_build.py`. Every event persists forever in DO SQLite (`O(1)` counters) + immutable CRC32-verified R2 NDJSON chunks.
- **Cold Boot `<20 ms` (`+0 B` on `PPL3`):** Only `physproof.wasm` (inlined), `app.css`, `app.js`, `telemetry.js`, and `/physproof.bin` load on initial paint. Heavy assets (`ui.wasm`/`ui_wasm.js`, `log.wasm`, `tips.wasm`/`tooltips.js`, `lean_viewer.js`/`lean_viewer.css`/`md_viewer.js`/`docs_catalog.js`, `graph.js`/`graph.wasm`/`graph.bin`, `kernel_ui.js`/`kernel_worker.js`/`kernel.wasm`, `riscv_ui.js`/`riscv.wasm`/`lean-os.json`, `control_ui.js`/`control.wasm`, `lab.js`/`lab.json`, `engine_ui.js`/`engine.bin`, `tags.json`, `soc.json`, `env-manifest.json`, and `/dossier-*.json` shards) MUST stay strictly lazy-loaded with `?v=` cache-busting. Live lexer-verified `trust_surface` lives in `meta.json` (`+0 B` on `physproof.bin`).
- **OLED `#000000` & Strict CSP:** Zero frontend frameworks, zero light theme, zero inline scripts/styles (`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'`).
- **Zero-PII & Zero-Secret Hard Stop:** Never commit surnames, personal emails, private/Tailscale IPs, home paths, or tokens. Every change MUST pass `npm run verify` (`build:wasm`, `tsc --noEmit`, unit tests, `check:dossiers`, and `scripts/privacy_scan.py`).

## Verification Gate
```bash
npm run verify   # Builds all 9 repo Rust->Wasm crates, typechecks Worker, runs 59 unit tests, 14-Gate dossiers, and zero-PII scan
```
