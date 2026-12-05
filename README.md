# PhysProof Live

Bare-metal live index and kernel telemetry observatory for [**mischa-thisness/PhysProof**](https://github.com/mischa-thisness/PhysProof) — a standalone Lean 4 (`v4.36.0-rc2`) + Mathlib formalization of mathematical physics, quantum information, and computational metatheory.

## Architecture

Engineered strictly from live 240Hz Chrome GPU + Wasm SIMD128 benchmarks:

- **Client Compute (`crates/physproof-wasm/`):** Zero-allocation **Rust `#![no_std]`** compiled to `wasm32-unknown-unknown` with `+simd128,+bulk-memory` (**`1.66 KB` raw / `886 B` Brotli-11**). Runs SIMD128 ASCII lowercase folding on load (`~0.18 ms`), multi-term AND two-anchor SIMD128 search across all `1,422` modules in **`~10 µs`** (`0.23%` of a 240Hz frame), and zero-alloc in-place Shell sorting.
- **Zero-Copy Binary Corpus (`public/data/physproof.bin`):** Packed `PPL2` binary format (24-byte fixed records + single UTF-8 pool) loaded directly into a fixed 2 MiB `WebAssembly.Memory` with `0 ms` `JSON.parse()`.
- **240Hz GPU-Composited UI (`public/`):** Zero frameworks (no React, no Tailwind, no bundler). Fixed 52-node `contain: strict` `translate3d` row pool running on Chrome Skia Graphite / Dawn / Viz (**0 dropped frames at 240Hz**, `~5 ms` cold boot, Watch `<320px` → Phone → 32" 4K OLED → 10-foot Smart TV).
- **OLED `#000000` Precision Telemetry Style Guide:** True-black OLED canvas, softened `#E4E7EC` ink, semantic-only kernel truth accents (`pure`, `sorry`, `axiom`, `live`), `0 KB` system monospace + lazy `unicode-range` **JuliaMono v0.63.2** WOFF2 shards covering every Lean 4 / Mathlib Unicode symbol used in `PhysProof`.
- **Cloudflare Edge Stack (`src/worker.ts`, `wrangler.jsonc`):** Cloudflare **Workers + Static Assets** (`$0` unlimited static edge delivery) + **R2** live corpus storage (`application/x-protobuf` for automatic edge Zstd/Brotli, RFC 9842 `Use-As-Dictionary`, `103 Early Hints` Link headers) + constant-time HMAC-SHA256 `/webhook/github` live sync + pre-wired Phase 2 `/live` Durable Objects WebSocket slot for real-time Antigravity thinking traces and `lake build` streams.

## Development & Verification

```bash
npm ci
npm run build:wasm      # Compile Rust no_std SIMD128 -> public/physproof.wasm
npm run extract         # Re-extract PPL2 binary + meta.json from sibling ../PhysProof
npm run verify          # Build Wasm + TypeScript check + unit tests + zero-PII scan
npm run dev             # Run local Cloudflare Worker + Static Assets server
```

## Live Thought Trace & Lean Build Streaming (Phase 2)

Stream sanitized Antigravity thinking traces and/or live `lake build` output to `https://physproof.thisness.us/live` via the SQLite-backed `LiveTraceRoom` Durable Object (`WebSocket Hibernation API`):

```bash
# Stream a live Lean build command
python scripts/physproof_streamd.py --cmd "lake build PhysProof.Validation.HeadlineScopeLedger"

# Tail an opted-in Antigravity transcript (strict PLANNER_RESPONSE allowlist + zero-PII scrubber)
python scripts/physproof_streamd.py --transcript <path-to-transcript_full.jsonl>
```

## Pure Single-URL Architecture (`https://physproof.thisness.us/`)

Everything lives natively inside the single bare-metal app on `/` — zero sub-pages, zero `/api/*` or `/ws/*` subpaths, zero page reloads:

- **`GET /`** — Serves the unified OLED `#000000` 240Hz app (**`INDEX` | `LIVE` | `TELEMETRY`**) with live R2 metadata and the `1,665 B` Rust `#![no_std]` SIMD128 Wasm kernel baked directly into the response (`type="application/json"`, preserving strict no-`unsafe-inline` CSP), plus `103 Early Hints` for `/physproof.bin` and full `Accept-CH` Client Hints.
- **`GET /` (`Upgrade: websocket`)** — Multiplexed root WebSocket (`wss://physproof.thisness.us/?ch=live` for `LiveTraceRoom` DO thought traces & `lake build`; `?ch=telemetry` for `TelemetryHub` DO live viewports & Cloudflare analytics).
- **`POST /`** — Routes passive browser/viewport/GPU telemetry beacons (`Workers Analytics Engine` + `TelemetryHub` DO), live trace ingest (`X-PhysProof-Op: ingest`), and HMAC-SHA256 GitHub push webhooks (`X-GitHub-Event`) by header.
- **`PUT /`** — Bearer-authenticated R2 corpus sync (`X-PhysProof-File`).
- **`GET /physproof.bin`** — Edge-cached `PPL2` packed binary index (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`).

## AI Authorship & Provenance

This repository was designed, benchmarked, and built by **Mischa** (`mischa-thisness`) in direct collaboration with AI coding and research agents (Google Antigravity / Gemini). Every Wasm binary metric, 240Hz Chrome frame profile, Lean corpus count, and CI check is mechanically verified against live toolchains and source files rather than estimated.

## Changelog & License

- Release history: [CHANGELOG.md](CHANGELOG.md)
- License: [MIT](LICENSE) (bundled Lean math font shards derived from JuliaMono v0.63.2 under SIL Open Font License 1.1)
