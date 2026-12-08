# `physproof-live` — Locked Design Spec & Bare-Metal Research Plan

> **Status:** Locked via `/grill-me` interview (2026-12-04). Ready to launch **Step 1: Deep Research & Live 240Hz Chrome + Cloudflare Benchmark Harness** before committing to the winning client renderer & Wasm toolchain.

---

## 1. Repository & Migration Strategy

- **Archive `mischa-thisness/physproof-site` as-is** (preserves the v2.2.0 `PhysProof-early` Swiss Monograph exhibition intact in git history).
- **Create brand-new public MIT repository: `mischa-thisness/physproof-live`** (with `LICENSE`, Keep-a-Changelog `CHANGELOG.md`, `README.md` with transparent AI Authorship & Provenance disclosure, and zero-PII CI guard).
- **Source of truth:** `mischa-thisness/PhysProof` (untouched standalone Lean 4 `v4.36.0-rc2` + Mathlib repo: 1,369 modules across 17 areas + 53 vendored `vendor/lean-quantuminfo/` modules).
- **Cutover:** Stage on a Cloudflare Workers preview URL first; cut over `https://physproof.thisness.us` once verified.

---

## 2. Product Scope & Data Contract

### Phase 1 (Now): Deterministic Live Index of `PhysProof`
Strictly basic, zero editorial bloat, zero `PhysProof-early` history.

- **Kernel & Repo Telemetry Header:**
  - Exact `HEAD` commit SHA + timestamp, latest release/tag, CC0-1.0 license
  - Lean toolchain (`leanprover/lean4:v4.36.0-rc2`) + pinned `mathlib4` commit SHA (from `lake-manifest.json`)
  - 1-line reproducible build command (`lake exe cache get && lake build`)
  - Aggregate totals: `1,369` project modules (`17` areas) + `53` vendored `lean-quantuminfo` modules, total `LOC`, total declarations, pure-kernel `%`, `sorry` count, custom `axiom` count (cross-checked against `SorryCarriers.lean` / `AxiomCarriers.lean`)
- **Filterable Module Tree (every row clicks straight to GitHub `blob/<sha>/...`):**
  - Module path (`PhysProof.Physics.Classical.Hamiltonian`, etc.)
  - 1-line description (extracted from `/- @dashboard` `desc` or `/-!` module doc)
  - `LOC`, declaration count (`theorem`/`lemma`/`def`/`structure`/`inductive`/`class`/`instance`), import degree (`in` / `out`), `sorry` / custom `axiom` badge, and last-commit age

### Phase 2 (Next Step — Designed For, Not Built Yet)
- **Live Antigravity / Gemini Proof & Full Thinking-Trace Feed:** Real-time streaming output of active Lean 4 proof work and full model thinking traces, backed natively by **Cloudflare Durable Objects + WebSockets** and rendered inside the same 240Hz bare-metal UI shell.

---

## 3. Style Guide — Precision Telemetry Instrument

| Dimension | Locked Standard |
|---|---|
| **Visual Language** | **Precision Telemetry Instrument** (flight-console / Zed / oscilloscope): stark `1px` hairline dividers, tabular numerals (`font-variant-numeric: tabular-nums`), dense scannable rows, zero cards, zero shadows, zero decorative gradients. |
| **Color Polarity** | **OLED True-Black Only (`#000000`)** everywhere — zero light theme, zero theme toggle, zero FOUC. Merges seamlessly into watch bezels, OLED phones/laptops/32" monitors, and dark TV rooms. |
| **Accent Discipline** | Calibrated OKLCH / Display-P3 neutral grayscale for hierarchy; color **strictly reserved for semantic kernel & live truth**: Pure Kernel (phosphor emerald), `sorry` (amber), Custom `axiom` (crimson), Focus/Selection & Phase 2 Live Pulse (cyan/ice). |
| **Typography & Math Unicode** | **System Mono (`0 KB`)** for instant ASCII/UI first paint + lazy **`unicode-range` Lean/Math WOFF2 subset (~20 KB JuliaMono)** covering Lean 4 / Mathlib Unicode (`∀ ∃ ↦ ⊢ ℕ ℤ ℚ ℝ ℂ ⊗ ⊕ ≃ ∎ ⟨ ⟩ ‖ ⁻¹ ᵢ`) — zero tofu boxes across watch/phone/desktop/TV and zero KaTeX JS runtime. |
| **Multi-Form-Factor Scaling** | **Fluid Responsive Telemetry + Keyboard/D-Pad First:**<br>• **Watch (`<320px`):** compact kernel HUD + 17-area drilldown list<br>• **Phone (`320–767px`):** sticky instant filter + 2-line compact telemetry rows<br>• **Laptop / 32" 4K 240Hz (`768px+`):** full-width fluid tabular telemetry columns<br>• **TV & Desktop:** roving arrow/D-pad + `Enter` spatial navigation, high-contrast `2px` OLED `:focus-visible` ring, `/` instant search. |

---

## 4. Cloudflare Full-Stack Architecture (Target)

Open to **Workers Paid (`$5/mo`)** to unlock full edge capability:

- **Cloudflare Workers + Workers Static Assets:** immutable edge-cached HTML/CSS/Wasm/binary/WOFF2 over **HTTP/3 (QUIC)** with **Brotli/Zstd** and **103 Early Hints**.
- **Live GitHub Sync Pipeline:** GitHub webhook (on push to `mischa-thisness/PhysProof`) triggers deterministic re-indexing -> writes packed binary index + JSON snapshot to **R2 / KV / D1** (exact storage primitive chosen via edge latency benchmarks below) and purges/versions edge cache automatically.
- **Smart Placement & Edge Wasm Headroom:** evaluated for webhook ingestion, search/content-negotiation, and Phase 2 Durable Object coordination.
- **Phase 2 Ready:** **Cloudflare Durable Objects (WebSocket Hibernation API)** + R2 trace archive cleanly reserved for the upcoming live thinking-trace stream.

---

## 5. Next Step: Deep Research & Live 240Hz Chrome Benchmark Matrix

Before locking the final client renderer and Wasm toolchain, we will run a structured deep-research dossier + build an actual reproducible benchmark harness tested on the real `1,369`-module `PhysProof` binary dataset:

### Axis A — Bare-Metal Assembly / Wasm Compile Targets (Zero-Libc, Packed Binary + SIMD128)
1. **Hand-written WAT** (raw WebAssembly Text Format assembled directly via `wasm-tools` / `wat2wasm`)
2. **Zig** (`wasm32-freestanding`, `-OReleaseSmall` / `-OReleaseFast`, SIMD128)
3. **Rust** (`no_std` `wasm32-unknown-unknown`, `opt-level = "z"` / `"3"`, SIMD128)

### Axis B — GPU-Accelerated Chrome Rendering Paths (Measured at 240Hz)
1. **Blink GPU Compositor + Wasm Core:** zero-reflow static HTML/CSS (`contain: strict`, `content-visibility: auto`, transform-composited virtualized viewport) + Wasm SIMD128 binary search/sort/filter
2. **Pure WebGPU (`WGSL` + MSDF / dynamic GPU glyph atlas) driven by Wasm:** zero-DOM interactive framebuffer, single GPU command buffer per frame, static HTML fallback for watches/crawlers
3. **WebGL2 / OffscreenCanvas GPU Path:** fallback/baseline comparison for hardware without WebGPU

### Axis C — Cloudflare Edge Latency & Sync Matrix
- **Asset & Binary Delivery:** Workers Static Assets vs Worker-served R2 vs KV vs D1 vs edge Cache API (`TTFB`, `FCP`, `TTI`, Brotli vs Zstd compressed payload size, 103 Early Hints win)
- **Edge Compute:** Thin JS Worker vs Rust/Zig Wasm Worker cold start & p99 CPU time
- **Phase 2 Foresight:** Cloudflare Durable Objects WebSocket fan-out & token-delta streaming latency at 120–240Hz client cadence

### Benchmark Decision Criteria
- **240Hz Frame Budget (`≤ 4.16 ms`):** p50 / p99 / max frame time during rapid scroll, live keystroke filtering over 1,422 modules, and simulated high-rate streaming text (Phase 2 stress test)
- **Cold Load:** First-byte to interactive (`TTFB`, `FCP`, `INP`, total wire bytes)
- **Cross-Device Viability:** Graceful degradation & crispness from smartwatch (`~200px`) -> phone -> 32" 4K 240Hz OLED -> 10-foot TV
- **Long-Term Maintainability:** Build reproducibility and simplicity for a single-owner repo
