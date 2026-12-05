# PhysProof Live (`physproof-live`) — Agent Context

Read `README.md`, `CHANGELOG.md`, and `public/llms.txt` for full architecture, routes, and release history.

## Core Invariants
- **Pure Single-URL `/` Architecture:** Zero sub-pages, zero `/api/*` or `/ws/*` subpaths. All views (`INDEX`, `GRAPH`, `LIVE`, `TELEMETRY`, `RISC-V`, and `VERIFY KERNEL` drawer) live on `https://physproof.thisness.us/` with `#hash` navigation and zero page reloads.
- **Cold Boot `<20 ms`:** Only `physproof.wasm` (`1,665 B` inlined), `app.css`, `app.js`, `telemetry.js`, and `/physproof.bin` load on initial paint. Heavy modules (`graph.js`/`graph.bin`, `kernel_ui.js`/`kernel_worker.js`/`kernel.wasm`/`proof-*.ndjson.gz`, `riscv_ui.js`/`riscv.wasm`/`lean-os.json`) MUST remain strictly lazy-loaded on first user activation.
- **OLED `#000000` & Strict CSP:** Zero frontend frameworks, zero light theme, zero inline scripts/styles (`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'`).
- **Zero-PII & Zero-Secret Hard Stop:** Never commit surnames, personal emails, private/Tailscale IPs, home paths, or tokens. Every change MUST pass `npm run verify` (`build:wasm`, `tsc --noEmit`, 7 unit tests, and `scripts/privacy_scan.py`).

## Verification Gate
```bash
npm run verify   # Builds all 3 Rust->Wasm crates, typechecks Worker, runs 7 tests, runs zero-PII scanner
```
