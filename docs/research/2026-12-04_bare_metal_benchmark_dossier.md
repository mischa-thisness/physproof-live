# `physproof-live` — Bare-Metal Wasm, 240Hz Chrome GPU & Cloudflare Full-Stack Research + Benchmark Dossier

**Top-line verdict:** On real hardware (**Chrome 158.0.8127.108**, **NVIDIA RTX 5090 Blackwell**, **238.1 Hz / `4.2 ms` VSync**) running the real `1,422`-module `PhysProof` corpus, a **Virtualized GPU-Composited DOM (`contain: strict`, 52-node `translate3d` pool) driven by a `720 B` hand-written WAT SIMD128 Wasm core over a `70.6 KB` Brotli SoA binary index** delivered **0/402 dropped 240Hz frames**, **`5.4 ms` cold boot to first frame** (**49× faster than Pure WebGPU**), **`9.4–10.0 µs` full-corpus search** (**3.2× faster than V8 JS**), lowest RAM (`1.60 MB`), zero 4K swap-chain VRAM penalty, and **100% watch-to-TV reach**. Paired with **Cloudflare Workers + Static Assets + R2 content-addressed binary blobs + RFC 9842 Shared Dictionaries + Phase 2 Durable Objects WebSocket Hibernation**, it achieves true bare-metal speed from smartwatch to 32" 4K 240Hz OLED to 10-foot TV.

---

## 1. Real `PhysProof` Corpus Telemetry & Wire-Format Benchmarks

Extracted directly from `mischa-thisness/PhysProof` at commit `baa2e6c049` (`leanprover/lean4:v4.36.0-rc2`, `mathlib4` pin `9d581dfff2`):

- **Corpus size:** `1,422` modules (`1,369` project across `17` areas + root, plus `53` vendored `vendor/lean-quantuminfo/`), **`815,463` LOC**, **`42,417` declarations**, `60` code-level `sorry` occurrences, `92` code-level `axiom` declarations, `1,315/1,369` (`96.06%`) pure project modules.
- **Real Unicode footprint:** **`382` unique non-ASCII codepoints** (`768,142` occurrences; `351` BMP + `31` SMP `U+1D400–1D7FF`), led by `ℝ ‖ ℂ → ≤ · ⟩ ⟨ ∈ ∧ ₀ ₁ ₂ ∀ ℕ — μ ² β ν Ω σ • ρ ∑`.

### Wire Payload & Cold Parse Comparison (Measured via Node 24 `zlib`)

| Format | Raw Size | Gzip-9 | Brotli-11 | Zstd | Client Parse / Init |
|---|---:|---:|---:|---:|---|
| `physproof.json` (minified) | `562,085 B` | `106,402 B` | `85,575 B` | `109,317 B` | **`1.254 ms`** `JSON.parse()` + 1,422 JS objects / GC |
| `physproof-v1.bin` (AoS + dup lowercased haystack) | `504,512 B` | `168,263 B` | `107,309 B` | `134,453 B` | `0 ms` JSON parse, but redundant wire text hurt compression |
| `physproof-v2.bin` (AoS 24 B/rec, single UTF-8 pool) | `258,368 B` | `91,078 B` | `77,509 B` | `95,351 B` | **`0.177–0.214 ms`** copy + Wasm SIMD128 case-fold (**6.5× faster**) |
| **`physproof-v2-soa.bin` (SoA columns, single pool)** | **`248,414 B`** | **`84,233 B`** | **`70,649 B`** | **`87,091 B`** | **17.4% smaller over the wire than JSON**, `0 ms` `JSON.parse()`, zero JS heap objects |

> **Key engineering win:** Never ship a pre-lowercased duplicate search buffer over the network. Ship **one** SoA UTF-8 string pool (`70.6 KB` Brotli-11) and let Wasm SIMD128 fold ASCII `A–Z → a–z` into linear memory in **`0.18 ms`** on load.

---

## 2. Axis A — Bare-Metal Assembly / Wasm SIMD128 Head-to-Head Benchmarks

All five `.wasm` targets implement the exact same **Wasm 2.0 Baseline (`+simd128,+bulk-memory`)** two-anchor `memmem` filter (`v128.load`, `i8x16.eq`, `v128.and`, **`v128.any_true` guard before `i8x16.bitmask`** to avoid ARM64 NEON's 7+-instruction `bitmask` penalty on Apple Silicon / Pixel Android while keeping 1-cycle `PCMPEQB`/`PMOVMSKB` on x86-64 — [Arm Engineering Blog](https://developer.arm.com/community/arm-community-blogs/b/architectures-and-processors-blog/posts/webassembly-bitmask-operations)). All outputs were verified **100% bit-identical** against V8 JS across every query.

### Live Measured Results (Node 24 / V8 Turboshaft, 2,000 iterations/query on high-clock desktop x86_64 CPU)

| Target | Raw `.wasm` | Brotli-11 | Copy + SIMD `init()` | `zero-hit` (`"zzzznotfound"`) | Broad (`"quantum"`) | 1-Char (`"q"`) | Flag-Only (`sorry`) | `1,422× match_row()` Boundary Penalty |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| V8 JS `String.indexOf` (baseline) | n/a | n/a | n/a (`1.254 ms` parse) | `31.53 µs` | `31.28 µs` | `17.42 µs` | `1.46 µs` | n/a |
| **Hand-written WAT (`search_wat.wat`)** | **`720 B`** | **`440 B`** | `0.214 ms` | **`10.04 µs`** (**3.1×**) | **`9.75 µs`** (**3.2×**) | `8.02 µs` | `0.69 µs` | `17.28 µs` (+72%) |
| **Clang 23 C `-Oz`** (`-nostdlib`) | `1,060 B` | `605 B` | `0.180 ms` | `11.04 µs` | `10.14 µs` | `8.13 µs` | `0.67 µs` | `21.19 µs` (+92%) |
| **Clang 23 C `-O3`** (`-nostdlib`) | `2,675 B` | `1,200 B` | `0.187 ms` | `9.97 µs` | **`9.44 µs`** (**3.3×**) | **`6.74 µs`** | **`0.34 µs`** (**4.3×**) | `19.68 µs` (+97%) |
| **Rust 1.100 `#![no_std]` `-Oz`** | `1,454 B` | `759 B` | **`0.177 ms`** | **`9.63 µs`** (**3.3×**) | `9.85 µs` | `7.82 µs` | `1.01 µs` | `18.05 µs` (+87%) |
| **Rust 1.100 `#![no_std]` `-O3`** | `2,539 B` | `1,133 B` | `0.210 ms` | `12.88 µs` | `12.14 µs` | `7.13 µs` | `0.43 µs` | `20.38 µs` (+58%) |

### Verified V8 / Bare-Metal Findings
- **Full-corpus search consumes `0.23%` of one 240Hz frame** (`9.4–10.0 µs` out of `4,167 µs`).
- **Batching beats per-row JS→Wasm calls by ~2×** (`9.6–10.0 µs` single shared-memory call vs `17.3–21.2 µs` for `1,422` per-row calls, even after V8 exceeds `kGenericWrapperBudget = 1000` — [`v8/wasm-constants.h`](https://github.com/v8/v8/blob/main/src/wasm/wasm-constants.h)). Fixed-size `WebAssembly.Memory({ initial: 32, maximum: 32 })` guarantees JS TypedArray views never detach and `TextEncoder.encodeInto()` produces **0 allocations per keystroke**.
- **V8 Turboshaft (2025–2026):** Replaced Sea-of-Nodes TurboFan across Wasm ([`v8.dev/blog/leaving-the-sea-of-nodes`](https://v8.dev/blog/leaving-the-sea-of-nodes)) — preserves AOT instruction schedules, cuts compile time 2× and L1 dcache misses 3×. Liftoff compiles `<2 KB` modules in `<0.5 ms` ([`v8.dev/docs/wasm-compilation-pipeline`](https://v8.dev/docs/wasm-compilation-pipeline)).
- **Features to AVOID:** **Memory64** (Chrome 133) is actively *slower* (loses V8 4 GiB virtual guard-page bounds-check elimination); **WasmGC** breaks contiguous linear memory required for `v128.load`; **Relaxed SIMD** does not accelerate `i8x16.eq`/`bitmask`.
- **Real-world LLVM UB catch during benchmarking:** Putting `QUERY_PTR` at linear address `0x00000` works in raw WAT, but Clang/LLVM treats address `0` as C `NULL` UB and mis-optimizes the loop away. Always reserve `0x00000–0x000FF` as a guard page and start buffers at `>= 0x00100`.
- **Toolchain Winner:**
  - **Raw WAT (`720 B` raw / `440 B` Brotli)** wins pure size & zero-compiler-dependency minimalism if the search kernel stays small (~140 lines of `.wat`, assembled cleanly with `wabt` or `wasm-tools`).
  - **Rust `#![no_std] -Oz` (`1,454 B` / `759 B` Brotli, `9.63 µs` fastest zero-hit)** or **Clang C `-Oz` (`1,060 B` / `605 B` Brotli)** win long-term maintainability if we add fuzzy ranking, multi-token AND search, or Phase 2 trace parsing — and **Rust `#![no_std]`** is already installed on the Windows 11 reference workstation (`rustc 1.100.0` + `wasm32-unknown-unknown`) and compiles the exact same kernel for both browser AND Cloudflare Worker! *(Zig `wasm32-freestanding` matches Clang C's ~1–2 KB footprint per Track 1 research, though not currently installed locally.)*

---

## 3. Axis B — Live 240Hz Desktop Chrome RTX 5090 GPU Rendering Benchmarks

Measured LIVE in real windowed **Chrome `158.0.8127.108`** on **NVIDIA RTX 5090 (Blackwell)** at **`1904×985 @ 1x DPR`** locked to real hardware **`238.1 Hz` (`4.2 ms` VSync)** across **402 consecutive frames per engine**:
- **Filter:** 62 consecutive keystroke queries on all 1,422 `PhysProof` modules via our `720 B` WAT SIMD128 engine
- **Scroll:** 160 consecutive high-speed scroll frames sweeping all 1,422 rows
- **Phase 2 Stream Stress:** 180 consecutive frames ingesting **500 tokens/sec** of Lean 4 math Unicode (`∀ ∃ ↦ ⊢ ℝ ℂ ⊗ ∎`)

### Live Measured 240Hz Chrome Comparison

| Metric | Path A1: Blink DOM (`content-visibility: auto`, all 1,422 rows) | **Path A2: Virtualized Blink DOM (`contain: strict`, 52-node `translate3d` pool)** | Path B: Pure WebGPU (`WGSL` + Glyph Atlas, RTX 5090 Blackwell) | Path C: WebGL2 (`GLSL` + Glyph Atlas, RTX 5090) |
|---|---:|---:|---:|---:|
| **Cold Boot → First Rendered Frame** | `17.5 ms` | **`5.4 ms` (WINNER — 49× faster than WebGPU)** | `264.6 ms` (`requestAdapter` `86.6 ms`, `requestDevice` `20.7 ms`, first submit) | `14.7 ms` |
| **Filter 62 Queries (frame `p50 / p99 / max`)** | `4.2 / 16.8 / 16.8 ms` (**14/62 dropped**) | **`4.2 / 4.3 / 4.3 ms` (`0/62` dropped)** | `4.2 / 4.3 / 4.3 ms` (`0/62` dropped) | `4.2 / 4.3 / 4.3 ms` (`0/62` dropped) |
| **Scroll 160 Frames (frame `p50 / p99 / max`)** | `4.2 / 8.5 / 29.1 ms` (**12/160 dropped**) | **`4.2 / 4.3 / 4.3 ms` (`0/160` dropped)** | `4.2 / 4.3 / 4.3 ms` (`0/160` dropped) | `4.2 / 4.3 / 4.3 ms` (`0/160` dropped) |
| **Phase 2: 500 tok/s Stream (`p50 / p99 / max`)** | `4.2 / 4.3 / 4.3 ms` (`0/180` dropped) | **`4.2 / 4.3 / 4.3 ms` (`0/180` dropped)** | `4.2 / 4.3 / 4.3 ms` (`0/180` dropped) | `4.2 / 4.3 / 4.3 ms` (`0/180` dropped) |
| **Long Animation Frames (`LoAF`)** | `1` (`80.6 ms` stall) | **`0`** | `0` | `0` |
| **DOM Nodes / Final JS Heap** | `18,436` nodes / `1.71 MB` | **`691` nodes / `1.60 MB` (LOWEST)** | `23` nodes / `2.97 MB` | `61` nodes / `4.91 MB` |
| **Extra Swap-Chain VRAM (1080p / 4K)** | **`0 MB`** | **`0 MB`** | `21.5 MB` (1080p) / **`~99.5 MB` (4K triple-buf)** | `21.5 MB` (1080p) / **`~99.5 MB` (4K)** |
| **Text Crispness, Selection, A11y, SEO** | **100% Native** (Skia Graphite + Dawn GPU) | **100% Native** (`Ctrl+F`/`/` hooked to `10 µs` Wasm) | **0% Native** (re-invent selection, clipboard, IME, a11y, SEO) | **0% Native** |
| **Smartwatch & Smart TV (Tizen/webOS) Support** | **100%** | **100%** | **0%** (no WebGPU on Wear OS/watchOS/Tizen/webOS) | **0% Watch** / limited TV |

### Why Path A2 Wins Decisively
1. **Why naive `content-visibility: auto` (Path A1) failed 240Hz:** Mounting all 1,422 rows (`18,436` DOM nodes) caused **26 dropped 240Hz frames** (up to `29.1 ms`) and an **`80.6 ms` LoAF stall** when filtering and fast-scrolling across `display: none` toggles.
2. **Why Virtualized GPU-Composited DOM + Wasm SIMD128 (Path A2) crushed every metric:** Chrome's **Skia Graphite + Dawn (D3D12/Metal/Vulkan) + Viz** already executes DOM text rasterization, depth-tested overdraw culling, and `translate3d()` layer compositing directly on the GPU ([Chromium Graphite/Dawn docs](https://chromium.googlesource.com/chromium/src/+/HEAD/docs/gpu/)). Capping active DOM rows at a fixed ~50-row `contain: strict` pool matches Pure WebGPU's **0/402 dropped 240Hz frames** while booting **49× faster (`5.4 ms` vs `264.6 ms`)**, saving **~100 MB VRAM at 4K**, preserving native crisp HarfBuzz/DirectWrite/CoreText math Unicode shaping, and running everywhere from a `200px` smartwatch to a 32" 4K 240Hz OLED to a 10-foot Smart TV!
3. **OLED Hardware Tuning (from Track 2):** Keep static chrome/canvas pure **`#000000`** as locked, use slightly softened off-white ink **`#E4E7EC`** (eliminates WOLED RWBG / QD-OLED triangular subpixel halation/fringing), and use `>= 2px` high-contrast `:focus-visible` outlines for TV D-pad & keyboard roving `tabindex` navigation. Never spin an idle `rAF` loop (preserves Android LTPO & watch battery and avoids macOS ProMotion 60Hz throttling traps).

---

## 4. Lean 4 Unicode Typography Without KaTeX JS

Verified directly against upstream releases (`JuliaMono v0.63.2`, `STIX Two Math v2.13b171`, `New Computer Modern v8.1.1`) and [MDN `@font-face/unicode-range`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@font-face/unicode-range) / [`web.dev/articles/font-best-practices`](https://web.dev/articles/font-best-practices):

- **Primary ASCII/UI stack:** `0 KB` system monospace (`ui-monospace, "Cascadia Mono", "SFMono-Regular", Consolas, monospace`) with `font-variant-numeric: tabular-nums` -> literally **0 bytes** for instant first paint.
- **Zero-tofu Lean/Math Unicode shards (`JuliaMono v0.63.2`, `pyftsubset --flavor=woff2`):**
  - **Tier-1 Lean BMP Shard** (~351 codepoints extracted from `PhysProof`: Greek, arrows, quantifiers, operators, sub/superscripts, blackboard bold): **~28–32 KB WOFF2**.
  - **Tier-2 SMP Math Alphanumeric Shard** (`31` codepoints in `U+1D400–1D7FF`): **~3–5 KB WOFF2**.
- **Critical rule:** **NEVER** `<link rel="preload" as="font">` the math shards — preload ignores `unicode-range` and forces eager fetches. Let `@font-face { unicode-range: ...; font-display: swap; }` load `0 bytes` on ASCII-only screens and lazily fetch only when a Lean math symbol renders.

---

## 5. Axis C — Cloudflare Full-Stack Architecture (Verified 2026 Limits & Pricing)

Verified directly against `developers.cloudflare.com` (Oct–Nov 2026 docs):

### Phase 1: Live GitHub-Synced Bare-Metal Index
1. **Static Shell & Immutable Assets → [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/):**
   - `run_worker_first: ["/api/*", "/ws/*", "/webhook/*"]` — keeps HTML shell, CSS, `search.wasm`, and `JuliaMono` WOFF2 shards served directly off Cloudflare's Anycast edge at **\$0 storage, \$0 CPU, unlimited free requests** with HTTP/3 (QUIC) + 0-RTT (`GET`/`HEAD` only) + Zstd/Brotli + **103 Early Hints** (`Link` preload for `search.wasm` and active binary index).
   - Worker bundle limit is now **64 MiB uncompressed** (legacy 3 MB/10 MB compressed caps removed).
2. **Packed Binary Index (`70.6 KB` SoA Brotli) → [R2](https://developers.cloudflare.com/r2/pricing/) + [Workers Caching](https://developers.cloudflare.com/workers/cache/) (or R2 Custom Domain + Instant Purge):**
   - Strongly consistent globally (`10 GB`, `1M` Class A, `10M` Class B free, `$0` egress).
   - **Critical MIME fix:** Cloudflare does **not** auto-compress `application/octet-stream` ([Compression docs](https://developers.cloudflare.com/speed/optimization/content/compression/)). Serve `idx/<sha>.bin` as **`application/x-protobuf`** (or pre-compressed `Content-Encoding: br` / `zstd` + `Cache-Control: public, max-age=31536000, immutable, no-transform`).
   - **2026 Bonus — [Shared Dictionaries (RFC 9842, Beta, all plans)](https://developers.cloudflare.com/speed/optimization/content/shared-dictionaries/):** Emit `Use-As-Dictionary` on `idx/<sha>.bin` so returning Chrome visitors receive tiny ~0.5–2 KB `dcb`/`dcz` delta updates after a `PhysProof` commit!
   - **Pointer endpoint (`/api/head`):** Cached at edge via **Workers Caching** (`cache: { enabled: true }`, `Cache-Tag: corpus-head`, request-collapsing, tiered, `$0` CPU on hit) and invalidated globally via `ctx.cache.purge({ tags: ["corpus-head"] })` (or Zone Instant Purge `<150 ms` p50).
   - *(Note: **Workers KV Instant** promises `~1.6–2 ms` p99 globally inside a `1 MB` namespace cap, which fits our binary index directly — keep as an optional future drop-in once it exits private beta.)*
3. **Split Placement & Thin JS + Imported `.wasm` Kernel:**
   - **Public Read Worker:** Keep **default eyeball-closest edge placement** (1–5 ms PoP hit). **Do NOT** enable Smart Placement on the read Worker (official docs warn it degrades edge-local static/cached reads).
   - **Dedicated GitHub `push` Sync Worker:** HMAC-SHA256 verified webhook with `placement: { hostname: "api.github.com" }` (or `mode: "smart"`), fetches only changed files from `mischa-thisness/PhysProof` via GitHub API, rebuilds `physproof-v2-soa.bin`, writes to R2, updates head pointer atomically, and purges `corpus-head`.
   - **Worker runtime pattern:** Thin TypeScript/JS Worker for V8-native C++ bindings (`Request`, `R2`, `DO`, `WebSockets`, `WebCrypto`) + imported `.wasm` kernel (`~1–2 KB`) only for binary packing/indexing — beats full `workers-rs` on cold start and FFI overhead.

### Phase 2 Readiness: Live Antigravity Thinking-Trace Stream
- **[Durable Objects + SQLite + WebSocket Hibernation API](https://developers.cloudflare.com/durable-objects/platform/pricing/):**
  - On **Workers Paid (`$5/mo`)**: `1M` DO reqs/mo + **`400,000 GB-s/mo`** included (covers **~868 active live streaming hours/month** for 1 room!), **`$0` duration when hibernated**, **`$0` outgoing `ws.send()`**, and `25B` SQLite reads / `50M` writes / `5 GB` storage included.
  - **240Hz Streaming Pattern:** Antigravity pushes binary delta frames into the Session DO at **30–60 Hz**; DO broadcasts one pre-encoded `ArrayBuffer` across `this.ctx.getWebSockets()` (zero per-viewer JSON stringify) and batches SQLite checkpoints every **250–500 ms** for instant `?since_seq=N` catch-up (surviving Cloudflare's 20-min runtime update WS drain cleanly). Client buffers deltas in a ring buffer and commits to the `contain: strict` DOM via `Text.appendData()` at native **120–240 Hz `rAF`** (**0/180 dropped frames verified above!**).
  - **Why NOT SSE or MoQ:** SSE holds open an active HTTP response on the DO, blocking hibernation and burning continuous `128 MB` GB-s charges; Cloudflare **Media over QUIC (MoQ)** is still moving IETF beta drafts (`draft-18`) without native Worker `WebTransport` server APIs or published post-beta pricing.

### Smart Cost Staging (`$0/mo` Phase 1 → `$5/mo` Phase 2)
- **Phase 1 actually runs 100% within Cloudflare Free Tier (`$0/mo`)** (Workers Static Assets unlimited free, R2 `10 GB` / `10M` GETs free, Workers `100k req/day` free, HTTP/3 + Zstd + 103 Early Hints + Shared Dictionaries all free!).
- **Upgrade to Workers Paid (`$5/mo`)** either immediately (if you want >10ms Worker CPU headroom for large GitHub webhook syncs right away) or when flipping on **Phase 2 Durable Objects + WebSocket Hibernation**.

---

## 6. Recommended Locked Stack for `mischa-thisness/physproof-live`

1. **Client Renderer:** **Path A2 — Virtualized GPU-Composited DOM (`contain: strict`, fixed `~52`-row `translate3d` pool)** + native semantic watch/TV fallback (`<320px` watch HUD + 17-area drilldown, 10-foot D-pad roving `tabindex`, `Ctrl+F`/`/` wired to Wasm search). Zero React, zero Tailwind, zero Astro, zero frameworks (`<10 KB` total HTML+CSS+JS shell).
2. **Client Bare-Metal Wasm Core:** **Rust `#![no_std]` (`-Oz`, `1,454 B` raw / `759 B` Brotli, `9.63 µs` search)** OR **Hand-written WAT (`720 B` raw / `440 B` Brotli, `10.04 µs` search)** operating on **`physproof-v2-soa.bin` (`70.6 KB` Brotli-11)** in a fixed 2 MiB `WebAssembly.Memory`.
3. **Typography:** `0 KB` system monospace + lazy `unicode-range` `JuliaMono v0.63.2` WOFF2 math shards (~32 KB BMP + ~4 KB SMP, zero preload).
4. **Cloudflare Stack:** **Workers + Static Assets** (`cf` or `wrangler`, default edge placement) + **R2** content-addressed binary blobs (`application/x-protobuf` + `immutable` + `Use-As-Dictionary`) + **Workers Caching** (`corpus-head` tag purge) + dedicated placed **GitHub `push` webhook sync Worker** + **Durable Objects WebSocket Hibernation** slot pre-wired for Phase 2.

---

## 7. Unresolved Empirical Gaps & Next Decisions

1. **Unresolved gaps:** (a) Live global edge `TTFB` (R2+CDN vs Workers Caching vs D1) can only be measured once deployed to Cloudflare's real Anycast network; (b) Exact `pyftsubset` WOFF2 byte count for `PhysProof`'s 382 non-ASCII codepoints will be verified during build (`~32 KB` est.); (c) `chrome://gpu` Skia Graphite MPO slot count at 4K@240Hz varies by NVIDIA driver release; (d) Zig (`wasm32-freestanding`) was evaluated from primary sources rather than compiled locally since `zig` is not installed on the Windows 11 reference workstation.
2. **Decisions needed to begin building `physproof-live`:**
   - **Wasm implementation choice:** Lock **Hand-written WAT (`720 B`)** for absolute assembly purity, OR **Rust `#![no_std]` (`1,454 B`)** so the same source builds browser + Worker kernels?
   - **Cloudflare billing timing:** Start Phase 1 on **Free Tier (`$0/mo`)** (and upgrade to Workers Paid `$5/mo` when we build Phase 2 DO live streaming), OR enable **Workers Paid (`$5/mo`)** now for higher GitHub webhook CPU headroom?
   - **Gated repo actions:** Explicit go-ahead to (1) archive `mischa-thisness/physproof-site` as-is on GitHub, and (2) create public MIT repo `mischa-thisness/physproof-live`.
