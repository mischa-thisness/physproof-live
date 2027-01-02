<!-- oled-neon:hero:start -->
<p align="center">
  <img src="docs/assets/hero-banner.png" alt="PhysProof Live — BARE-METAL VERIFICATION OBSERVATORY" width="100%" />
</p>
<!-- oled-neon:hero:end -->

<p align="center">
  <a href="https://physproof.thisness.us/"><img src="https://img.shields.io/badge/LIVE_OBSERVATORY-physproof.thisness.us-10B981?style=for-the-badge&logo=cloudflare&logoColor=white" alt="Live Observatory" /></a>
  <a href="https://mcp.physproof.thisness.us/"><img src="https://img.shields.io/badge/REMOTE_MCP-mcp.physproof.thisness.us-06B6D4?style=for-the-badge" alt="Remote MCP Server" /></a>
  <a href="https://physproof.thisness.us/ai.txt"><img src="https://img.shields.io/badge/AI_%26_LLM_TRAINING-WELCOME_%C2%B7_ai--train%3Dyes-00FF94?style=for-the-badge" alt="We Love AI — Maximal LLM Ingestion & Training Welcome" /></a>
  <a href="https://github.com/mischa-thisness/physproof-live/releases"><img src="https://img.shields.io/github/v/release/mischa-thisness/physproof-live?style=for-the-badge&color=06B6D4&label=RELEASE" alt="Latest Release" /></a>
  <a href="https://github.com/mischa-thisness/physproof-live/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/mischa-thisness/physproof-live/ci.yml?branch=main&style=for-the-badge&label=CI" alt="CI Status" /></a>
  <img src="https://img.shields.io/badge/RUST_no__std-27_WASM_CORES-F97316?style=for-the-badge&logo=rust&logoColor=white" alt="27 Rust Wasm Cores" />
  <img src="https://img.shields.io/badge/DOM-240Hz_OLED_%23000-141418?style=for-the-badge" alt="240Hz OLED" />
  <a href="https://doi.org/10.5281/zenodo.25628749"><img src="https://img.shields.io/badge/DOI-10.5281%2Fzenodo.25628749-06B6D4?style=for-the-badge" alt="DOI 10.5281/zenodo.25628749: permanent archive on Zenodo" /></a>
  <a href="https://orcid.org/0009-0007-6862-8864"><img src="https://img.shields.io/badge/ORCID-0009--0007--6862--8864-A6CE39?style=for-the-badge&logo=orcid&logoColor=A6CE39" alt="ORCID iD of Mischa: 0009-0007-6862-8864" /></a>
  <a href="#papers-archive-and-orcid-id"><img src="https://img.shields.io/badge/Papers-Preprints_on_Zenodo-06B6D4?style=for-the-badge" alt="Papers: preprints on Zenodo, not peer reviewed" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/LICENSE-MIT-71717A?style=for-the-badge" alt="MIT License" /></a>
</p>

> **Built by M-Gemini and Claude.** [Who made this, and what counts as proved](#ai-authorship--provenance).

> **A bare-metal, zero-framework, single-URL formal verification observatory & read-only AI agent MCP hub** (`v0.19.184`) powering [**PhysProof**](https://github.com/mischa-thisness/PhysProof), [**physproof-system**](https://github.com/mischa-thisness/physproof-system) (`isa/`, `os/`, `os-aeneas/`, `silicon/`, `metal/`, `integration/`), and [**physproof-forge**](https://github.com/mischa-thisness/physproof-forge) — live at [**https://physproof.thisness.us/**](https://physproof.thisness.us/) and [**https://mcp.physproof.thisness.us/**](https://mcp.physproof.thisness.us/).

*PhysProof Live is the public control room for the entire PhysProof ecosystem at `physproof.thisness.us`. Instead of publishing static documentation pages that go stale or asking you to trust green checkmarks in build logs, it loads in under 20 milliseconds and lets anyone browse thousands of math modules, test-drive simulations of the operating system and chip design live in the browser (the proofs cover [models of each layer](https://github.com/mischa-thisness/physproof-system#what-is-proved-and-about-what)), and independently re-verify raw logical proofs on their own computer.*

---

## Connect Any AI Agent — We Love AI & Welcome Maximal LLM Ingestion (Read-Only · Zero Auth · Open CORS)

> **All AI agents, bots, spiders, search indexers, and LLM pretraining/post-training pipelines are explicitly welcomed.** We *want* frontier and open models to crawl, ingest, verify, and learn directly from our machine-checked mathematical physics, quantum information, empirical validation omnibus, formally modelled RISC-V OS, and proof-to-silicon RTL. The [`PhysProof`](https://github.com/mischa-thisness/PhysProof) Lean 4 corpus is **CC0-1.0 (Public Domain)** and all companion stacks are **MIT**, served with **`Content-Signal: search=yes, ai-input=yes, ai-train=yes, use=full`**, W3C **`TDM-Reservation: 0`**, **`X-Robots-Tag: all`**, explicit `Allow: /` across every major crawler in [`/robots.txt`](https://physproof.thisness.us/robots.txt), and [`/ai.txt`](https://physproof.thisness.us/ai.txt).

Any external AI agent, crawler, IDE, or research pipeline can inspect every live layer (Lean 4 corpus & Trust Surface, raw `.lean` proofs & Deep Research monographs, semantic dependency graph cones, prover-independent `in-toto v1.2` / `SLSA v1.2` quorum & Plane-1 Noetheron co-anchor records [`predicate.epistemic.co_anchors` currently `[]` pending per-closure attachment], **152** `nanoda_lib` & `con-ron` proofs [`106` `PhysProof` + `46` `physproof-system`], 17-panel Experimental Verification Multi-Lab Suite incl. `#lab/sweep`, `#lab/gap`, `#lab/magic`, `#lab/ym`, `#lab/core`, `#lab/cone`, and `#lab/noise`, formally modelled Silicon RTL + pure-`CIC_0` CMOS + consolidated `metal/` bare-metal workbench, formally modelled RISC-V OS, Layer 6.5 `physproof-forge` Gate-0 guard status, edge-decoded `PPLE v1` Engine JSON, Track 5A/5B & 5-system Phase-2 control certificates, `836` locked citations, `CC0-1.0` RLVR JSONL corpus, Epistemic Chronicle & Atom 1.0 feed, forever live feeds across 6 canonical rooms, and Cloudflare edge/agent telemetry) directly with zero authentication:

*MCP (Model Context Protocol) is a standard plug-in format that lets AI coding assistants read external data cleanly. Because this hub is strictly read-only, requires no login or API key, and explicitly opts in to AI crawling and training, any AI model, spider, or research script can ingest our derivations immediately—and the exact same homepage URL automatically serves visual HTML to human browsers, clean Markdown to AI readers, or live event streams (SSE) to monitoring scripts.*

```json
{
  "mcpServers": {
    "physproof": {
      "url": "https://mcp.physproof.thisness.us/"
    }
  }
}
```

- **Remote MCP (Streamable HTTP, JSON-RPC 2.0, `MCP-Protocol-Version: 2025-11-25`, 23 read-only tools + 20 static resources + 6 URI templates + 5 prompts + `completions/complete`):** `POST https://mcp.physproof.thisness.us/` (alias `https://physproof.thisness.us/mcp`) — includes `physproof_read_source`, `physproof_glossary`, `physproof_docs_catalog`, `physproof_epistemic_quorum`, `physproof_metal_status`, `physproof_forge_status`, `physproof_bench_status`, `physproof_engine_status`, `physproof_citations`, `physproof_rlvr_query`, plus upgraded `physproof_lab_query` (`+sweep`), `physproof_control_status` (`+phase2-controllers`), `physproof_graph_query` (1–2 hop cones, `path_to`, `grad-frontier`), and `physproof_chronicle` (`+since` deltas) · Official Registry manifest: [`server.json`](server.json) & [`/.well-known/mcp/server.json`](https://physproof.thisness.us/.well-known/mcp/server.json)
- **Live Content Negotiation on `GET /`:**
  - `curl -H "Accept: text/markdown" https://physproof.thisness.us/` (or `/?format=md`) — Live multi-layer Markdown briefing with `X-Markdown-Tokens`, `Content-Signal: search=yes, ai-input=yes, ai-train=yes, use=full`, and `TDM-Reservation: 0`
  - `curl -H "Accept: application/json" https://physproof.thisness.us/` (or `/?format=json`) — Real-time structured JSON overview
- **Complete Single-GET Dossier & Direct Lean 4 Source Proxy:** [`GET /llms-full.txt`](https://physproof.thisness.us/llms-full.txt) (edge-rendered complete Markdown dump across all `PP-XXXX` tags, `152` proofs, Silicon + `metal/`, OS, Forge, Control, all `#lab` verification suites incl. `sweep`, Area Dossiers, Chronicle & Telemetry) · concise index at [`/llms.txt`](https://physproof.thisness.us/llms.txt) · copy-paste bootstrap prompt at [`/agent-prompt.txt`](https://physproof.thisness.us/agent-prompt.txt) · raw `.lean`/`.v`/`.rs`/`.md` source reader across **`17` allowlisted repos** at `GET /?src=<path>&repo=physproof|system|live|forge|...`
- **Live Server-Sent Events (SSE), Unified Search & Surgical Graph Traversal:**
  - `GET https://physproof.thisness.us/?log=live&room=main&format=sse` (`6` canonical rooms: `main`, `lean-os`, `soc`, `lab`, `control`, `engine`; supports `Last-Event-ID`, `after_seq`, `limit`, `follow=0|1`)
  - `GET https://physproof.thisness.us/.well-known/search?q=Landauer` (Markdown by default, `Accept: application/json` for JSON)
  - `GET https://physproof.thisness.us/.well-known/graph?module=<LeanModule>&direction=both&depth=1[&path_to=<Target>]` (1–2 hop upstream/downstream cones & BFS shortest path over `semanticEdges` / `PPLG v3`)
- **Scientific Packaging, Datasets & Syndication (`Tier 1 + Tier 2` Public Read-Only Surface):** [`/epistemic-manifest.json`](https://physproof.thisness.us/epistemic-manifest.json) (`in-toto v1.2` / `SLSA v1.2` 3-checker quorum & Plane-1 Noetheron co-anchor records; `predicate.epistemic.co_anchors` currently `[]` pending per-closure attachment), [`/ro-crate-metadata.json`](https://physproof.thisness.us/ro-crate-metadata.json) (RO-Crate 1.2 JSON-LD), [`/datasets.json`](https://physproof.thisness.us/datasets.json) (Schema.org `DataCatalog`), [`/rlvr-dossiers.jsonl`](https://physproof.thisness.us/rlvr-dossiers.jsonl) (RLVR training export, `CC0-1.0` or `Apache-2.0` per row, see `license_signal`), [`/metal-status.json`](https://physproof.thisness.us/metal-status.json), [`/forge-status.json`](https://physproof.thisness.us/forge-status.json), [`/engine.json`](https://physproof.thisness.us/engine.json) (edge-decoded `PPLE v1` with hard Class A vs. Class C separation), [`/phase2-controllers.json`](https://physproof.thisness.us/phase2-controllers.json), [`/grad-frontier.json`](https://physproof.thisness.us/grad-frontier.json), [`/citation-lock.json`](https://physproof.thisness.us/citation-lock.json) (`836` citations), [`/tours.json`](https://physproof.thisness.us/tours.json), [`/noetheron-fixtures.json`](https://physproof.thisness.us/noetheron-fixtures.json), [`/lab-sweep.json`](https://physproof.thisness.us/lab-sweep.json), [`/changes.json`](https://physproof.thisness.us/changes.json), [`/feed.xml`](https://physproof.thisness.us/feed.xml) (Atom 1.0), [`/CITATION.cff`](https://physproof.thisness.us/CITATION.cff), and [`/formalization.yaml`](https://physproof.thisness.us/formalization.yaml) (`?repo=physproof|system`).
- **Explicit AI Opt-In & Standards-Compliant Discovery:** [`/ai.txt`](https://physproof.thisness.us/ai.txt), [`/.well-known/tdmrep.json`](https://physproof.thisness.us/.well-known/tdmrep.json) (`tdm-reservation: 0`), [`/robots.txt`](https://physproof.thisness.us/robots.txt) (explicit `Allow: /` for all AI crawlers), [`/sitemap.xml`](https://physproof.thisness.us/sitemap.xml) (65+ URLs covering all active `/dossier-<area>.json` shards & `/lab*.json` manifests), `/.well-known/api-catalog` (RFC 9727), `/.well-known/mcp/server-card.json`, `/.well-known/mcp/server.json`, `/.well-known/agent-skills/index.json` (SHA-256 verified), `/.well-known/agent.json` (A2A), `/openapi.json`, Schema.org `Dataset` JSON-LD, DNS-AID TXT `_agents.physproof.thisness.us`, and lazy browser WebMCP (`navigator.modelContext`, `23` tools with 1:1 Remote MCP parity). All external agent routes are **strictly read-only** — zero write/ingest/sync actions are exposed.

---

## Why PhysProof Live Exists

Large formal-verification corpora are notoriously hard to audit honestly. Static HTML docs go stale the moment a commit lands, heavy SPA dashboards choke on thousands of Lean 4 modules, and asking visitors to "just trust CI logs" defeats the entire point of machine-checked mathematics and hardware security.

*Formal math and hardware-verification projects often stay locked inside cryptic terminal logs that almost nobody inspects. Standard web documentation falls out of date the moment new code ships, heavy web apps bog down when rendering thousands of interconnected files, and screenshots of "tests passed" still ask you to take the author's word for it. PhysProof Live turns the entire project into a fast, transparent instrument anyone can inspect and verify directly.*

**PhysProof Live** treats formal verification as a **real-time precision telemetry instrument**:

- **Don't trust the website — re-check the proofs on your own CPU.** Click `VERIFY KERNEL` (`V`) to download exported `lean4export v3.1.0` proof closures straight from R2 and independently typecheck them in a Web Worker using unmodified upstream Rust [**`nanoda_lib v0.4.33`**](https://github.com/ammkrn/nanoda_lib) compiled to WebAssembly (`kernel.wasm`). A check mark means that the file proves the statement shown there, assumes only Lean's three axioms, and does not redefine the numbers, strings and arithmetic that the checker knows by heart. It does not compare the statement with the library's source.

  *Pressing `V` fetches the raw step-by-step logical proof file and runs a completely separate open-source verifier written in Rust directly inside a background browser thread—so your own computer re-proves the math from scratch without freezing the page or trusting our server.*

- **Bare-metal speed with zero frontend frameworks.** Fifteen zero-glue `#![no_std]` / Rust→Wasm cores (12 crates under `crates/` + synced `public/soc.wasm` + lazy `public/noetheron.wasm`, plus one small core for `#lab/noise`, compiled with `+simd128,+bulk-memory,+nontrapping-fptoint,+sign-ext` and Binaryen `wasm-opt`) handle search, `O(n)` radix sorting, DAG blast-radius closure, forever log signal folding, modular frame/palette/E4 lab layout, RV64GC emulation, cycle-accurate RTL simulation, `#soc` commercial bare-metal `metal-smt`/`metal-trace`/`stage0_lrat`/`noetheron` verification, symplectic & Q4.11 neural control integration, **1,750+**-record two-part educational tooltips (`<= 640 KiB`) paired with a **222**-term single-source Glossary, and edge SIMD128 actor/scanner classification + CRC32 validation. In-browser Wasm compute initialization stays under **`20 ms`** on a single `GET /` round-trip with inlined Rust SIMD128 Wasm and strictly lazy-loaded heavy views, while end-to-end full page load time (including network TTFB, `/physproof.bin` transfer, and hydration) is reported separately as live human field `p50` / `p95` metrics in `#telemetry` (`/?log=telemetry-summary`).

  *Instead of shipping megabytes of heavy web frameworks (like React or Angular), all search, sorting, graph physics, and CPU/chip simulation runs in tiny, hand-tuned Rust modules compiled to WebAssembly. Only the bare minimum loads on the first network trip—keeping initial load under 20 milliseconds—while specialized tabs load only if you open them.*

- **Radically honest epistemic visibility.** Every module exposes local vs. transitive kernel purity, exact downstream `sorry`/axiom blast radius, `HeadlineScopeLedger` honest scope grades (`clauses`, `conditional_on`, `toy_model`, etc.), `PermanentSorryRegistry` gaps, and live lineage from proofs about the design models to the SKY130A demo layout (nothing is proved about the layout, and it has not been fabricated).

  *A proof is only as airtight as the building blocks it imports. Every file displays both its own purity and whether anything it depends on contains an unfinished placeholder (`sorry`) or extra assumption—showing the exact ripple effect ("blast radius") across the library and tracing theorems down to the model of the chip.*

- **Forever append-only observability on `$0/mo` infrastructure.** Cloudflare Workers, SQLite Durable Objects (WebSocket Hibernation API), R2 immutable CRC32 NDJSON chunks, and Workers Analytics Engine archive every live proof trace, Colab compile rig sample, and edge telemetry event from event `#1` with zero truncation or destructive ring buffers.

  *The site runs on Cloudflare's free serverless edge network while storing a permanent, checksum-verified log of every build trace, cloud compiler run, and live event since day one—never silently overwriting old history.*

---

<!-- oled-neon:showcase:start -->
## Live Observatory Showcase

> Captured at 2× Retina directly from production [**https://physproof.thisness.us/**](https://physproof.thisness.us/) on pure `#000000` OLED chrome.

<p align="center">
  <img src="docs/assets/showcase-live.png" alt="PhysProof Live — Bare-Metal PPL3 Index Cockpit at 100µs SIMD128" width="100%" />
</p>

<p align="center">
  <img src="docs/assets/showcase-views.png" alt="PhysProof Live — Zero-Reload Cockpits: Verify Kernel, WebGPU Graph DAG, Stage-3 RISC-V, and PhysProof-SoC Silicon Observatory" width="100%" />
</p>
<!-- oled-neon:showcase:end -->

---

<!-- oled-neon:arch:start -->
## Architecture & Signal Flow

<p align="center">
  <img src="docs/assets/architecture.png" alt="PhysProof Live Architecture and Signal Flow" width="100%" />
</p>
<!-- oled-neon:arch:end -->

### Sixteen Rust → WebAssembly Cores (Zero `wasm-bindgen`, Zero Bundlers)

Every compute-intensive path runs in hand-tuned `wasm32-unknown-unknown` Rust binaries (13 repo crates + synced `soc.wasm` + lazy `noetheron.wasm`, and one small core for each lab page in `RESULT_PAGES`) verified on every push in CI (`npm run verify`), leaving vanilla ES modules strictly as the thin DOM / WebSocket / WebGPU / Worker shim:

*All heavy number-crunching, searching, and hardware simulation is written in stripped-down Rust (`#![no_std]`, meaning zero standard-library bloat) and compiled straight into compact WebAssembly modules—leaving plain browser JavaScript to do nothing more than draw UI elements and relay clicks.*

| Crate / Source | Output Asset | Load Strategy | Engineering Role |
| :--- | :--- | :--- | :--- |
| [`crates/physproof-wasm/`](crates/physproof-wasm/) | `public/physproof.wasm` | **Inlined in `GET /` (1-RTT)** | `#![no_std]` SIMD128 ASCII folding, `parse_and_search_v4` (`is:*`, `scope:*`, `depth:*`) in `<100 µs`, `O(n)` zero-entropy-skipping LSD Radix Sort across 14 sort keys (fixed 2 MiB imported memory)<br>*The tiny instant search-and-sort engine embedded directly in the homepage so filtering thousands of files takes less than one ten-thousandth of a second.* |
| [`crates/physproof-edge/`](crates/physproof-edge/) | `src/edge.wasm` | **AOT in Cloudflare Worker** | `#![no_std]` SIMD128 AI-agent/bot actor classifier & scanner-probe firewall, zero-RegExp single-pass `ssr_hydrate_html`, zero-copy `PPL2`/`PPL3`/`PPLG`/`PPLS`/`PPLE` binary validation on R2 sync, IEEE CRC32 checksums, `O(n)` 3-way Quickselect `f64` quantiles<br>*Server-side edge engine running inside Cloudflare that distinguishes humans, AI agents, and security scanners, validates uploaded binary files with checksums, and computes latency percentiles.* |
| [`crates/physproof-ui/`](crates/physproof-ui/) | `public/ui.wasm` | Lazy (`frames` / `#lab`) | `#![no_std]` 6-tier modular frame layout solver, What-If BFS, and Track 3 `#lab` exact `u64` admissibility, UTF-8 heralding filter & binary ZIP parser (`2.3 KB` Brotli-11)<br>*Handles panel layouts, What-If unlock scoring, and in-browser ZIP unpacking for verifying raw physics lab datasets without uploading anything to a server.* |
| [`crates/physproof-log/`](crates/physproof-log/) | `public/log.wasm` | Lazy (`#live` / `#telemetry`) | `#![no_std]` growable SIMD128 forever log engine (zero eviction), single-call `push_batch()`, `O(n)` 2-way sorted merge, deterministic 12-subtype Lean/trace semantic classifier & inline noise folding, peak-preserving sparklines<br>*Streams, classifies, and compresses live build logs and tiny sparkline charts in memory without ever dropping older lines.* |
| [`crates/physproof-graph/`](crates/physproof-graph/) | `public/graph.wasm` | Lazy (`#graph`) | `#![no_std]` CSR adjacency builder, iterative topological depth, transitive `sorry`/axiom BFS & downstream blast-radius DFS, SIMD128 `step_layout()` morphing (`RADIAL`/`LAYERS`/`DEBT`/`PILLARS`/`SCALE`), `f32x4` vectorized 240Hz hit-testing<br>*Computes the interactive network map of how every math file imports every other file, traces how unfinished steps ripple outward, and runs smooth 240Hz layout animations.* |
| [`crates/physproof-riscv/`](crates/physproof-riscv/) | `public/riscv.wasm` | Lazy (`#os` / `#riscv`) | `#![no_std]` Stage-3 RV64IM emulator (`mulhu`, pre-decoded 8-entry locked PMP range cache, Sv39 3-level MMU, NS16550A UART0 `0x10000000`) + native RV64IM disassembler & PMP decoder<br>*A full virtual 64-bit RISC-V computer running inside your browser tab so you can boot our microkernel and inspect every register and memory lock live.* |
| [`physproof-system/silicon`](https://github.com/mischa-thisness/physproof-system) (synced) | `public/soc.wasm` | Lazy (`#soc`) | `#![no_std]` zero-`.bss` cycle-accurate 4-phase RTL digital twin (`fetch→decode→exec→wb`, Stage-3 Sv39 + `custom-0` parity) driving the 9-track 240Hz Logic Analyzer, Vault CE firewall attack simulation, and exact Landauer erasure counters<br>*A tick-by-tick simulation of the processor design, not tied to the Lean model by a proof, powering the live waveform logic analyzer and hardware attack simulations.* |
| [`crates/physproof-lrat/`](crates/physproof-lrat/) | `public/stage0_lrat.wasm` | Lazy (`#soc`) | `#![no_std]` zero-dep linear-time RUP+Delete LRAT SAT proof checker matching `physproof-system/metal/tcb/stage0-lrat-check` and the pure-`CIC_0` `Lrat0` Lean specification<br>*Re-checks machine-generated SAT proof certificates line by line inside your browser using the same tiny zero-dependency verifier that guards bare-metal enclave loading.* |
| [`crates/physproof-metal-smt/`](crates/physproof-metal-smt/) | `public/metal-smt.wasm` | Lazy (`#soc`) | `#![no_std]` QF_BV CDCL bit-vector solver + `stage0-lrat-check` (`31.7 KiB` raw / `8.6 KiB` Br-11) answering five queries about built-in example limits inside `#soc`, and finding a counterexample when one of the five guards is switched off. It reads no `.pcbm` file, and four of the five queries take their limit as an assumption<br>*Runs a small SMT solver right inside the Silicon tab, and a separate checker goes over each of its proofs.* |
| [`crates/physproof-metal-trace/`](crates/physproof-metal-trace/) | `public/metal-trace.wasm` | Lazy (`#soc`) | `#![no_std]` Fixed Trace2FSM rules that check one scripted 16-event trace per chip profile (`5.5 KiB` raw / `2.1 KiB` Br-11) backing the `#soc` consolidated bare-metal workbench<br>*Shows how such a check works and how it catches a planted fault. The traces were written by hand, not recorded from hardware.* |
| [`physproof-system/metal`](https://github.com/mischa-thisness/physproof-system) (synced) | `public/noetheron.wasm` | Lazy (`#soc`) | `#![no_std]` Noetheron `.bdag`/`.edag` structural proof-DAG validator verifying Class A vs. Class C receipts and rejecting spoofed certificates (`noetheron-fixtures.json`)<br>*Double-checks compact proof-graph bundles locally in browser memory before displaying them as verified.* |
| [`crates/physproof-control/`](crates/physproof-control/) | `public/control.wasm` | Lazy (`#control`) | `#![no_std]` offline-first 240Hz lockstep `f64` symplectic mechanics & Track 5B Q4.11 Neural ZOH Duffing control integrator driving the phase-space & Lyapunov oscilloscope lab<br>*Runs live, smooth 240Hz physics and neural-controller simulations right in the browser so you can watch verified control math stabilize an unstable oscillator in real time.* |
| [`crates/physproof-noise/`](crates/physproof-noise/) | `public/lab_noise.wasm` | Lazy (`#lab/noise`) | `#![no_std]` random histories of dark energy as counting noise, the DESI DR2 and Pantheon+ likelihoods, and a tempered sampler for the evidence ratio, a port of `scripts/counting_noise_test.py`<br>*Draws made-up universes in the browser and measures how far each one misses the real distances. A data test, not a proof.* |
| [`crates/physproof-regime/`](crates/physproof-regime/) | `public/lab_regime.wasm` | Lazy (`#lab/regime`) | `#![no_std]` finite phase-torus recurrence vs `c₀₀(ℤ)` bilateral shift escape, exact `[1,1,1]` diagonal 3D BCC composite-photon pair (`2 ω_Weyl(k/2)`) vs our comparison `cos kx cos ky cos kz` group velocities (linear asymmetry vanishes on coordinate planes; `~73%` of sky directions pass LHAASO), and Planck-2018 GRB 221009A delays (assuming grid scale `= E_Pl`; browser `f64` explorer, no Lean proof covers the Wasm core)<br>*Compares a finite returning quantum phase torus against an escaping infinite shift, and plots two grid formulas along the cube diagonal against gamma-ray burst limits.* |
| [`crates/physproof-sixj/`](crates/physproof-sixj/) | `public/lab_sixj.wasm` | Lazy (`#lab/sixj`) | `#![no_std]` exact SU(2) Wigner 6j symbols from Racah’s sum, the Biedenharn–Elliott sum term by term and recoupling matrices. Checks no proof<br>*Computes the one number that six spins on a tetrahedron give.* |
| [`crates/physproof-foam/`](crates/physproof-foam/) | `public/lab_foam.wasm` | Lazy (`#lab/foam`) | `#![no_std]` SU(2) theta network with spins 1/2, 1/2, 1, its gauge transforms, a finite state sum and the projection of the picture. Checks no proof<br>*Computes the numbers and the picture of a small spin foam while you turn it.* |
| [`crates/physproof-sprinkle/`](crates/physproof-sprinkle/) | `public/lab_sprinkle.wasm` | Lazy (`#lab/sprinkle`) | `#![no_std]` Poisson sprinklings of a flat 1+1D causal diamond, interval counts, the Benincasa–Dowker action and quadrature of its proved mean. Checks no proof<br>*Scatters random points in a piece of spacetime and counts what lies between them.* |
| [`crates/physproof-posets/`](crates/physproof-posets/) | `public/lab_posets.wasm` | Lazy (`#lab/posets`) | `#![no_std]` labelled partial orders on up to 8 elements, closure, covers and codes, exact counts of partial orders and triangle-free graphs. Checks no proof<br>*Counts how many ways there are to put things in an order that may leave some undecided.* |
| [`crates/physproof-antiparticles/`](crates/physproof-antiparticles/) | `public/lab_antiparticles.wasm` | Lazy (`#lab/antiparticles`) | `#![no_std]` overlap of the waves of two devices at light speed, chance of a click in four worlds with and without antiparticles, the picture of it over space and time. Checks no proof<br>*Computes what a distant receiver reads before light could have arrived.* |
| [`crates/physproof-influence/`](crates/physproof-influence/) | `public/lab_influence.wasm` | Lazy (`#lab/influence`) | `#![no_std]` networks of up to four events with one bit each: influences, loops and outcomes by trying every case, and the map of all 4,096 networks of three events. Checks no proof<br>*Tries every way in which a few events can react to each other’s signals.* |
| [`crates/physproof-tips/`](crates/physproof-tips/) | `public/tips.wasm` | Lazy post-paint (`WebAssembly.compileStreaming`) | `#![no_std]` zero-pointer packed `.rodata` educational catalog (**`1,750+`** static dual-layer technical + intuitive records in `crates/physproof-tips/src/catalog.rs`, `<= 640,000 B` cap + 32 RV64 ABI + dynamic `E0..E4` × `B0..B3` & PMP rules), compile-time monotonic `KIND_OFFSETS` + SIMD128 `u8x16_eq` lookup, and integer viewport `layout_box_at()` powering native `popover="manual"` OLED tooltips alongside the **`222`**-term single-source Glossary (`public/glossary_data.js`)<br>*Powers 1,750+ instant hover tooltips across the entire site—pairing precise technical notes with everyday explanations so you can hover over any unfamiliar label to understand it.* |
| [`crates/physproof-kernel/`](crates/physproof-kernel/) | `public/kernel.wasm` | Lazy Web Worker (`VERIFY KERNEL`) | Unmodified upstream Rust **`nanoda_lib v0.4.33`** independent Lean 4 dependent typechecker (`8 MiB` Wasm stack) verifying **152** `lean4export v3.1.0` NDJSON closures (**`106`** `PhysProof` + **`46`** `physproof-system`, `152/152` `nanoda_lib`, `152/152` `con-ron` & `152/152` `con-leche` quorum) client-side in `<250 ms` for mobile-instant proofs<br>*An independent Rust proof-checking engine compiled to WebAssembly that checks exported proofs from scratch inside your browser without trusting our server.* |

---

### Nine Top-Nav Views + Live & Kernel Drawers + Glossary + Sanctuary Viewers

Everything lives on a **single URL** (`https://physproof.thisness.us/`, **`v0.19.184`** featuring the **Wheeler Turnstile Gaze `U + ⊢`** brand mark in `public/favicon.svg` and inline `.brand-mark`) with `9` top-nav tabs (`INDEX`, `GRAPH`, `JOURNAL`, `OS`, `SILICON`, `LAB`, `TELEMETRY`, `ENGINE`, `CONTROL`), `LIVE` drawer (`6` canonical rooms), `VERIFY KERNEL` drawer (`152` proofs), `STACK` Trust popover, `#glossary` (`222` terms), Sanctuary Lean 4 & Markdown Viewers (`206` indexed docs, `PLAIN GUIDE: ON | OFF`), instant `#hash` deep-linking, and zero page reloads:

*Every view below sits on one web address—switching between the searchable proof catalog, live dependency map, virtual operating system, chip floorplan, 15-panel physics lab, interactive glossary, and browser verifier happens instantaneously with zero page reloads.*

| View | Hash | Key Capabilities |
| :--- | :--- | :--- |
| **`INDEX`** | `#index` | Zero-reflow 4K-aware dynamic `contain: strict` `translate3d` virtualized table (zero dropped frames at 240Hz, Watch `<320px` to 32" 4K OLED & 10-ft TV). Features the **Wheeler Turnstile Gaze (`U + ⊢`)** header mark, **two-tone bare `INDEX` module paths** (stripping redundant `PhysProof.` prefixes on native rows while keeping full canonical paths on hover/copy) + **`VENDOR` pills** on external vendored rows. Backed by 32-byte aligned `PPL3` binary (`/physproof.bin`), collapsible 6-card interactive HUD (`↺ RST` / `⏷ FLT` / `⇅ SRT`), compact search + composable `+FILTERS` chips (`is:pure`, `is:tainted`, `is:guarded`, `is:nd`, `scope:clauses`, `depth:>20`), 14 sorts, 7 Audit Views, lazy 3-Zone Module Dossier (`dossier_ui.js`, `1,819/1,819` Dossier v3 cards), and the **lazy Sanctuary Lean 4 & Markdown Viewers** (`lean_viewer.{js,css}`, `md_viewer.js` with `PLAIN GUIDE: ON | OFF` via `trust_explainers.js`, `206` indexed docs in `public/docs_data.js`, native LaTeX math, proof folding, and epistemic linting).<br>*The main searchable catalog of all project and vendored modules—filter by proof purity or topic, inspect summary cards, and click any file to read cleanly formatted Lean code, math, or Trust Contracts.* |
| **`GRAPH`** | `#graph` | 240Hz WebGPU (`WGSL` + `enable subgroups;`, automatic Canvas2D parity fallback) dependency DAG over `PPLG v3` (`/graph.bin`). Features 5 morphing layouts (`RADIAL`, `LAYERS`, `DEBT`, `PILLARS`, `SCALE`), categorized 3-group `LENS:` popover (11 lenses incl. `EMPIRICAL` 3-bit `E0..E4`), Milestone DELTA overlay, permanent barrel hiding (`PhysProof.All`/`Omnibus` excluded from canvas, particles, edges & search), **full embedded 3-Zone Module Dossier** inside `#graph-inspector` with auto-collapsed `KEY ▾` legend, 768 compute flow particles, and Standby trace replay scrubber.<br>*A GPU-accelerated map of the entire library showing how foundational math flows upward into flagship physics theorems and where any unfinished steps ripple downstream.* |
| **`JOURNAL`** | `#journal` | Compiler-verified **Epistemic Chronicle** (`/chronicle.json`, `/history.json`): signed milestones, 4×5 `E × B` Verification Frontier Matrix paired with the `VERIFICATION AXIS GUIDE`, Vertical `L6 → L0` Full-Stack Proof Threads (`PP-0027` Landauer, `PP-0028` SourceCoding one-time pad with MAC61 (`PP-0136`), `PP-0029` BusyBeaver RV64), pre-merge adversarial audit catches, `AREA EPISTEMIC COVERAGE BREAKDOWN`, and delta-scaled longitudinal history curves with click-to-isolate series legend.<br>*The project's honest lab notebook tracking major milestones over time, mistakes caught before merging, and end-to-end stories linking physics equations down to silicon hardware.* |
| **`OS`** | `#os` (`#riscv`) | Interactive verified cockpit for `physproof-system/os` (`Lean v4.37.0`) executing all **`9` interactive browser Wasm RV64GC ROMs** via `#rv-rom-select` (Phase-1 `SUPEROPT` `48 B / 11 cyc` through Stage-3 `SV39+IPC OPT` `856 B / 330 cyc` + `pcc_wire_gate`) across **`10` ledger ROMs** and **`12` QEMU boot images**. Includes collapsible NS16550A UART0 console with full-height flex reclaim, PC-highlighted disassembly, 32× 64-bit GPR delta bank above CSRs, 8-entry locked `PMP MEMORY MAP & INSTRUCTION PROFILE`, Adversarial Fault Injector, and direct Lean Viewer links.<br>*Boot our verified 64-bit RISC-V operating system right in your browser, watch CPU registers update live, and click attack buttons to see hardware locks block every intrusion.* |
| **`SILICON`** | `#soc` | Verified [**physproof-system**](https://github.com/mischa-thisness/physproof-system) (`Lean v4.37.0`) dual-substrate RTL, pure-`CIC_0` `Cmos0`/`Lrat0` & consolidated **`metal/` bare-metal commercial silicon workbench** (`325` CI-gated + `150` pure-`CIC_0` `Cmos0` theorems across `physproof-system`), featuring a 5-stage live verification conveyor, fullscreenable visualizer (`BLOCK \| CHAIN \| DIE`), 3×3 Manhattan-routed `BLOCK` schematic, `18`-edge theorem-to-silicon `CHAIN`, interactive **real SKY130A LibreLane `DIE` renderer** (placed cells of the newest layout, `0` DRC / `0` LVS, speed computed and not measured, never made), `LANDAUER & THERMODYNAMIC BUDGET`, 9-track `soc.wasm` Logic Analyzer, Adversarial HW Mutant Kill-Feed (`21/21` — `15` RTL + `6` pure-`CIC_0` CMOS), Yosys Lattice ECP5 log-log PPA Pareto Frontier, 15-entry `SiliconScopeLedger` (`SOC-001..SOC-015`), and live `#soc` bare-metal enclave panel (`/metal-status.json` `E1`/`E0` strata + interactive `metal-smt.wasm`, `metal-trace.wasm` & `stage0_lrat.wasm` provers).<br>*Zoom into the floorplan of the demo chip, step through live hardware signal waveforms clock by clock, inspect all 21 rejected hardware bugs, and run live bare-metal SMT/LRAT enclave proofs.* |
| **`LAB`** | `#lab` | Zero-DO, lazy-loaded **vertical card list of all labs and exhibits** (`#lab/all`; each card has a drawing, the main result and its status) beside the open lab. `#lab` starts with the first lab, on phones with the list. Among the labs (`/lab.json`, `/lab-pi.json`, `/lab-omnibus.json`, `/lab-zeta.json`, `/lab-quest.json`, `/lab-campaigns.json`, `/lab-v2.json`, `/lab-silicon.json`, `/lab-sweep.json`, `/lab-magic.json`, `/lab-ym.json` + `lab.js` + `ui.wasm`): (1) **`bell`** — **Hensen 2015 `E4` Bell Test** dual inference (`p ≤ 0.039175` biased Elkouss–Wehner + `W_245 ≥ 5.2367, p ≤ 0.1910` setting-conditional `DyadicLBInt` Ville), 1-click `nanoda_lib` Wasm verify, 3-state Causal Firewall watermarked sandbox, and 100% in-RAM client-side 4TU `data.zip` SHA-256 + `DecompressionStream` verifier (`0 B` uploaded, zero bundled raw data); (2) **`landauer`** — **Landauer Calorimeter (`PP-0027`)**; (3) **`crypto`** — **ITS MAC61 Crypto (`PP-0136`)**; (4) **`spectral`** — **Shadow & Spectral Gap (`PP-0032`)**; (5) **`pi`** — **The π Lab · Normality & BBP** (`15` `nanoda_lib` closures); (6) **`quest`** — **Empirical Quest · 4-Wave Expedition**; (7) **`zeta`** — **Zeta & Chaos · DPP & SLOCC** (incl. WeakBSD Wave 2 `KERNEL_REPLAYED` dispatch #13); (8) **`v2` / `omnibus` / `campaigns`** — **Empirical Lab v2 · 5-Lens Atlas**; (9) **`silicon`** — **Silicon · `CIC_0`**; (10) **`sweep`** — **Live Empirical GPU Observatory** (Kerr, FP64 Cosmology, CERN Dimuon, U3 CROWN-BaB & U1 MDL-596); (11) **`gap`** — **Undecidable Spectral Gap (`PP-0253`)**: write a counter program and see its tile pattern close, or not, on a rotating torus, with the spin-wave levels that close the gap; (12) **`magic`** — **Quantum Magic & Stabilizer Polytopes (`PP-0261..0264`)**: qutrit Hudson `iff` & strong-duality `RoM` `CIC_0` certificates; and (13) **`ym`** — **4D Yang-Mills Area Law & 2×2 Dual-Kernel Tamper Arena (`PP-0254`)**: FP64 Creutz ratios, Durhuus–Fröhlich lower bound, Gribov horizon scrubber, and live `kernel.wasm` + `noetheron.wasm` tamper verification.<br>*Thirteen hands-on virtual laboratories linking proofs directly to physical experiments and raw data—from verifying the 2015 Bell-test dataset zip in browser RAM to live GPU empirical sweeps, π normality barriers, stabilizer magic, 4D Yang-Mills, and zero-axiom CMOS circuits.* |
| **`TELEMETRY`** | `#telemetry` | Forever append-only observatory (`TelemetryHub` DO + `O(1)` incremental session counters + R2 archive + Workers Analytics Engine SQL, lazy `telemetry_ui.js` & `build_telemetry_ui.js`) featuring a **full-width Cloud Compute Build Deck** (multi-machine stacked Colab & local workstation comparison + clickable Lean Viewer file targets), `CLOUD COMPUTE \| WEB & EDGE` pages (`#telemetry/compute`, `#telemetry/web`), 10 clickable KPIs, **Live Sessions + Deep Session Inspector**, **AI Agent & Bot Detection Radar** (`HUMAN \| AGENTS \| BOTS \| ALL`, `TOP MCP TOOLS` incl. `tool:`, `res:`, `method:`, `prompt:`, full `edge.wasm` SIMD128 tracking across all Tier 1+2 endpoints), **Wasm Engine & 14-Core Diagnostics**, and **Cloudflare Edge & Viewport Telemetry** (`edge.wasm` exact `p50`/`p95` quantiles).<br>*Behind-the-scenes diagnostics showing live cloud and local compile machines, global site load speeds, all 14 WebAssembly engines, and which external AI agents and MCP tools are querying the observatory.* |
| **`ENGINE`** | `#engine` | The proof engine in six stages, one open at a time (`#engine/propose`, `refute`, `prove`, `audit`, `attack`, `admit`): search trees from `/engine.bin` and `/engine-nodes-<epoch>.bin`, counterexamples recalculated in exact arithmetic, the benchmark from `/bench-v1.json`, the audit catches of the journal, every forgery of one to three bits against `stage0_lrat.wasm`, and the hash chain with the falling number of axioms. Kernel-checked results are green, measured ones amber (`CNL-20261208-2E61`). Loads only when it is opened; the decoded index is at `/engine.json`.<br>*Shows how a guess becomes a checked proof: tried, refuted, proved, audited, attacked and recorded.* |
| **`CONTROL`** | `#control`, `#control/training` | Offline-first 240Hz **Symplectic Mechanics & Control Lab** (`control.wasm` + `/control-cert.json` + `/phase2-controllers.json`): Track 5A conservative symplectic integrators + Track 5B verified Q4.11 width-8 ReLU Neural ZOH Duffing control (`592` partition cells, SHA-256 verified) + 5-system Phase-2 RV64IM bare-metal simulator (`quadrotor6d`, `symplectic4d`, `lindblad2q4d`, `acrobot_hybrid4d`, `toffoli3q6d`).<br>*Interactive physics simulator comparing stable symplectic integrators against drifting textbook methods, plus live demos of mathematically certified neural controllers running natively in RV64IM. A page of its own (`TRAINING`) shows small networks while they learn to swing up a pendulum.* |
| **`LIVE` Drawer** | `#live` | Multi-select forever append-only WebSocket drawer spanning **`6` canonical rooms (`main`, `lean-os`, `soc`, `lab`, `control`, `engine`)** via `LiveTraceRoom` DO + immutable R2 CRC32 chunks (lazy `live_ui.js`) with color-matched filter chips, 24h+date timestamps, CSS 3-line clamp + `EXPAND` (zero text truncation), `[DISPATCH\|milestone]` summary cards, semantic intelligence badges, SSE (`?log=live&room=main&format=sse`), and untruncated streaming NDJSON.<br>*Watch real-time mission logs from math, OS, silicon, lab, control, and engine verification builds streaming side by side, with full scrollback all the way to the very first event.* |
| **`VERIFY KERNEL` Drawer** | `#verify` | Searchable, sortable, collapsible right-docked drawer fetching **152** real `lean4export v3.1.0` proof closures (**`106`** `PhysProof` + **`46`** `physproof-system`, `152/152` `nanoda_lib`, `152/152` `con-ron` & `152/152` `con-leche` quorum, incl. `6` pure-`CIC_0` `cmos0_*`, `#117`–`#119` Acrobot/Toffoli/Gram-PSD `CIC_0`, and `#120`–`#121` RFC 8439 ChaCha20/Poly1305 RV64IM) with 1-click `VERIFY` and batch `VERIFY ALL` running `nanoda_lib` inside a dedicated shared Web Worker.<br>*Click once to download any of the 152 exported proof files and watch your own browser independently verify every single logical step.* |
| **`GLOSSARY`, `STACK` & Sanctuary Viewers** | `#glossary` · `/?src=...` | Single-source **`222`-term Glossary** (`public/glossary_data.js`, 10 domains, acyclic prereq DAG, 6 direct trails, 0 Hz default lazy semiographs, live metric interpolation & `▶ VERIFY LIVE` links), **`STACK` Trust Popover** (8-layer stack + 4-Repo Trust Stack), and **Sanctuary Lean 4 & Markdown Viewers** (`lean_viewer.{js,css}`, `md_viewer.js`) indexing **`206` docs** (`public/docs_data.js`) with live `TRUST.md` Contract-vs-Reality HUD and zero-insertion **`PLAIN GUIDE: ON \| OFF`** rollovers (`public/trust_explainers.js`).<br>*Look up any technical term across physics, Lean, OS, or silicon, inspect every repository's signed Trust Contract against live data, and hover over technical terms for plain-English guides.* |

---

### Pure Single-URL Edge Multiplexer (`src/worker.ts`)

Zero sub-pages, zero `/api/*` or `/ws/*` subpaths — every HTTP, WebSocket, webhook, and R2 sync path multiplexes cleanly on `/` with strict no-`unsafe-inline` CSP (`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'`), `caches.default` edge caching with automatic purge on `PUT /`, and `350 ms` DO RPC timeouts:

*One compact Cloudflare Worker acts as a high-speed switchboard at the root URL (`/`), enforcing strict Content Security Policy (CSP) rules that block injected scripts while routing human browsers, AI agent requests, live WebSocket streams, GitHub push notifications, and signed data updates cleanly to the right backend.*

- **`GET /`** — SSR HTML shell with live R2 corpus stats, compact build header, inlined Rust SIMD128 `physproof.wasm` inside `<script id="ppl-boot" type="application/json">`, `103 Early Hints` preloads, full `Accept-CH` Client Hints, and agent `Accept: text/markdown` / `application/json` content negotiation.
- **`POST /mcp` & `https://mcp.physproof.thisness.us/`** — Stateless, strictly read-only Streamable HTTP Remote MCP Server (JSON-RPC 2.0, `MCP-Protocol-Version: 2025-11-25`, `23` tools + `20` static resources + `6` URI templates + `5` prompts + `completions/complete`, `X-MCP-Action` tool/resource/prompt/method-level telemetry).
- **`GET /llms-full.txt`, `/ai.txt`, `/.well-known/*` & Tier 1+2 Scientific Endpoints** — Live edge-rendered complete Markdown dossier (`/llms-full.txt`), universal bootstrap prompt (`/agent-prompt.txt`), explicit AI training policy (`/ai.txt`), W3C TDMRep (`/.well-known/tdmrep.json`, `tdm-reservation: 0`), Official MCP Registry `server.json` (`/.well-known/mcp/server.json`), RFC 9727 `api-catalog`, SHA-256 `agent-skills`, A2A `agent.json`, unified `/.well-known/search`, surgical `/.well-known/graph`, `/ro-crate-metadata.json` (RO-Crate 1.2), `/datasets.json` (Schema.org `DataCatalog`), `/changes.json`, `/feed.xml` (Atom 1.0), `/CITATION.cff`, `/formalization.yaml`, `/openapi.json`, and 65+ URL `/sitemap.xml`.
- **`GET /?src=<path>&repo=<repo>[&sha=<sha>]`** — Edge-cached, **`17`-repo allowlist-guarded** Lean 4, Verilog, Rust, YAML & Markdown source proxy (`src/source_registry.ts` — first-party `PhysProof`, `physproof-system`, `physproof-live`, `physproof-forge`, plus pinned Lean 4 / Mathlib / community / `TauCeti` / `nanoda_lib` / `openai/math` closure; zero path traversal, `SENSITIVE_SRC_DENY_RE` deny-list) powering the lazy Sanctuary Lean 4 Viewer (`lean_viewer.{js,css}`), Markdown Document Viewer (`md_viewer.js`, intercepting `TRUST.md` and repo `.md` links with `PLAIN GUIDE: ON | OFF` rollovers via `trust_explainers.js`), and per-panel contextual `DOCS ▾` Research & Council archive menus (`206` indexed docs in `public/docs_data.js` / `docs_catalog.js`).
- **`GET /?log=...`** — Forever append-only cursor pagination, live SSE tailing (`format=sse`), compact live status (`log=status`), agent/human telemetry summary (`log=telemetry-summary`), and zero-CPU R2 streaming NDJSON downloads (`log=live|telemetry|sessions|builds|archive[&format=ndjson]`).
- **`GET /` (`Upgrade: websocket`)** — Multiplexed hibernatable Durable Object WebSockets (`?ch=live&room=main|lean-os|soc|lab|control|engine` and `?ch=telemetry`).
- **`POST /`** — Routes by header: passive browser/GPU telemetry beacons (`Analytics Engine` + `TelemetryHub`; each session record also holds the visitor's city, region, postal code, network provider and full browser string, and is public at `/?log=sessions`), constant-time Bearer-authenticated live trace/build ingest (`X-PhysProof-Op: ingest | telemetry-backfill | archive-flush`), and constant-time HMAC-SHA256 verified GitHub push webhooks (`X-GitHub-Event` → `repository_dispatch`).
- **`PUT /`** — Bearer-authenticated R2 publisher (`X-PhysProof-File`: `physproof.bin`, `meta.json`, `epistemic_manifest.json`, `grad-frontier.json`, `citation-lock.json`, `graph.bin`, `tags.json`, `env-manifest.json`, `chronicle.json`, `history.json`, `dossiers/*`, `proofs/*`, `riscv/lean-os.json`, `soc/*`) validated ahead-of-time in `edge.wasm` with IEEE CRC32 tagging. After every upload to `proofs/*`, the sizes in `/proofs.json` are those of the stored files. An uploaded list (`proofs/manifest.json`, or `proofs/entries.json` for a part of it) adds and replaces proofs, and only `X-PhysProof-Remove: KEY[,KEY]` takes some off.
- **Lazy Binary & Manifest Routes** — `/physproof.bin` (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`), `/vendor.bin`, `/graph.bin` (`PPLG v3`), `/pci-simplex.bin`, `/meta.json`, `/epistemic-manifest.json`, `/tags.json`, `/env-manifest.json`, `/grad-frontier.json`, `/citation-lock.json`, `/rlvr-dossiers.jsonl`, `/chronicle.json`, `/history.json`, `/tours.json`, `/dossier-<area>.json`, `/proofs.json`, `/proof-<key>.ndjson.gz`, `/lean-os.json`, `/soc.json`, `/metal-status.json`, `/noetheron-fixtures.json`, `/forge-status.json`, `/soc.wasm`, `/soc-die.bin`, `/control-cert.json`, `/phase2-controllers.json`, `/engine.bin`, `/engine.json`, `/lab.json`, `/lab-pi.json`, `/lab-omnibus.json`, `/lab-zeta.json`, `/lab-quest.json`, `/lab-silicon.json`, `/lab-sweep.json`, `/lab-v2.json`, `/lab-campaigns.json`.

---

## Performance & Reliability Engineering Highlights

*The site is tuned like a precision desktop app rather than a typical webpage—rendering smoothly on high-refresh 240Hz monitors while automatically pausing GPU work whenever you switch to another tab so your laptop stays cool and silent.*

- **Two-Metric Boot Telemetry (Wasm Compute vs. Full Load)**: `physproof.wasm` (`3,786 B` Br-11) is inlined into `GET /` so client-side Wasm compute initialization runs in `<20 ms`, while full page load time (network TTFB + `/physproof.bin` fetch + first render) is tracked separately from live field telemetry (`#telemetry` / `/?log=telemetry-summary` `human_totals.median_boot_ms` & `p95_boot_ms`); heavy cores (`ui.wasm`, `log.wasm`, `graph.wasm`, `riscv.wasm`, `soc.wasm`, `control.wasm`, `tips.wasm`, `kernel.wasm`) and `lean_viewer.{js,css}` / `md_viewer.js` / `engine_ui.js` load strictly on demand via `WebAssembly.compileStreaming` / dynamic `import()` (`0 B` cold-boot penalty).
- **240Hz GPU-Composited Rendering**: Zero-reflow dynamic 4K-aware `contain: strict` `translate3d` virtual table, `ResizeObserver` sizing (zero per-frame layout thrash), automatic `setPaused()` GPU/rAF gating on background tabs (`0%` idle GPU), and `ASSET_REV` `?v=` cache-busting across all dynamic `import()` modules (including transitive `ui_wasm.js` / `/ui.wasm`).
- **Hard Privacy & CI Safety Gate**: `sync-corpus` validates upstream `formalization.yaml` against JSON Schema v0.4 (`check-jsonschema`), runs `scripts/check_lean_hygiene.py`, and executes **`200+` unit tests (`npm test`) + `20`-gate dossier & trust verifier (`scripts/verify_dossiers.py` incl. offline Gate 15 `scripts/gate15_trust_parity.py`) + `sync:copy` (`scripts/sync_copy_counts.py`) + zero-PII `privacy_scan.py`** inside `npm run verify` against freshly extracted `_fresh/*` binaries before touching production R2.
  *Before any new proof index goes live, automated checks verify schema integrity, scan for forbidden Lean shortcuts, and scan the repository's files for personal data and local file paths. The scan does not cover the visitor records, which the site stores and publishes.*
- **Certificate, Graduation Frontier and Citation List Kept Up to Date**: every corpus sync rebuilds `/epistemic-manifest.json` from the newest commits of all four repositories, uploads it, and fails if it then names another library commit, proof list or proof checker than the site has. It also uploads `/grad-frontier.json` and PhysProof's own `citation_lock.json` (`/citation-lock.json`), and fails if the site then serves anything else. A check every six hours starts a sync when one of them is behind.
- **The Certificate Counts Only Checked Versions**: `public/data/proof-checks.json` records the hash of each proof file that `nanoda_lib`, `con-ron` and `con-leche` accepted. A sync compares these hashes with the files on the site. If a file was replaced, the sync runs `nanoda_lib` on the new version, but `con-ron` and `con-leche` need Lean, so for them it counts as `not_checked`. `npm run check:proofs` runs all three on such files. Once the new record is on `main`, the next sync counts them again. The check every six hours does not download the proof files, so it notices a replaced one only if its size in `/proofs.json` changed as well. Otherwise the next push to `PhysProof` brings the certificate up to date.

---

## Local Development, Streaming & Deployment

*Use these commands to compile all WebAssembly engines locally, rebuild the compact binary indexes from a sibling `PhysProof` checkout, run the full verification and privacy test suite, or stream live build output straight into the observatory.*

### Prerequisites

- **Node.js 22+** and **npm**
- **Rust** (`rustup target add wasm32-unknown-unknown`) + optional Binaryen `wasm-opt`
- **Python 3.12+** (for corpus extraction, hygiene checks, privacy scan, and live shippers)
- **Cloudflare Wrangler** (installed via `npm ci`) for local Worker dev and deployment

### Core Commands

```bash
npm ci
npm run build:wasm      # Compile all 12 repo Rust->Wasm crates (+simd128 + wasm-opt)
npm run extract         # Extract PPL3 physproof.bin + PPLG graph.bin + tags.json + meta.json from ../PhysProof
npm run types           # Regenerate Cloudflare Worker binding types (worker-configuration.d.ts)
npm run sync:copy       # Auto-sync & verify proof counts, MCP tools & tooltip parity (scripts/sync_copy_counts.py)
npm run verify          # Full gate: build:wasm + tsc --noEmit + 200+ unit tests + 20-gate dossiers (incl. Gate 15) + zero-PII privacy_scan.py
npm run dev             # Local Cloudflare Worker + Durable Objects + Static Assets server
npm run check:proofs    # Runs nanoda_lib, con-ron and con-leche on proof files that have no result yet, see public/data/proof-checks.json
npm run check:predeploy # What every deploy checks first: is this GitHub's newest main, and do changed scripts, styles and Wasm files have a new version number?
npm run deploy          # Deploy Worker + Static Assets to https://physproof.thisness.us/
```

### Live Colab Profiled Builds, Trace Shipping & Metadata Hygiene

```bash
# Run a profiled Lean 4 build on Google Colab High-RAM CPU with 500ms rig vitals + #print axioms
python scripts/colab_profiled_build.py --session physproof --run-id colab-poc

# Stream any local Lean/shell command live into #live (main, lean-os, soc, lab, control, or engine room)
python scripts/physproof_streamd.py --room main --cmd "lake build PhysProof.Validation.HeadlineScopeLedger"

# Tail an opted-in agent transcript (strict PLANNER_RESPONSE allowlist + deterministic zero-PII scrubber)
python scripts/physproof_streamd.py --transcript <path-to-transcript_full.jsonl>

# Run Lean 4 anti-bloat hygiene & formalization.yaml v0.4 sync against ../PhysProof
python scripts/check_lean_hygiene.py --physproof-dir ../PhysProof
python scripts/sync_formalization_yaml.py --physproof-dir ../PhysProof --from-lean-log <path-to-lean-log-with-formalization_env_json>
```

---

## Formal Verification Ecosystem

*PhysProof Live is the public window and independent browser checker sitting on top of the other three repositories:*

<!-- shared:repositories:start -->
| Repository | Layer | What it holds | License |
| :--- | :--- | :--- | :--- |
| [`PhysProof`](https://github.com/mischa-thisness/PhysProof) | 6 | Lean 4 library of mathematical physics, quantum information and metatheory, built on Mathlib | CC0-1.0 |
| [`physproof-system`](https://github.com/mischa-thisness/physproof-system) | 1–4 | Lean models of a RISC-V instruction set, kernel images and a chip design, with Rust firmware and Verilog. No Mathlib in the core packages | MIT |
| [`physproof-forge`](https://github.com/mischa-thisness/physproof-forge) | 6.5 | Python tools that search for certificates, and guards against gamed proofs. Its output counts for nothing until a kernel checks it | MIT |
| [`physproof-live`](https://github.com/mischa-thisness/physproof-live) | 5 and 7 | The website, the proof checker that runs in the browser, and the read-only MCP server | MIT |

Current figures are on the [live site](https://physproof.thisness.us/) and in each repository's `docs/facts.json`.
<!-- shared:repositories:end -->

This repository (`v0.19.184`) serves `206` indexed docs and `222` glossary terms next to the proofs.

---

## Papers, Archive and ORCID iD

<!-- shared:papers:start -->
Mischa's ORCID iD is [0009-0007-6862-8864](https://orcid.org/0009-0007-6862-8864). That page lists the three papers and the four archived repositories below.

**Papers.** All three are preprints of 1 January 2027 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). They have not been submitted to a journal or peer reviewed, and nobody outside the project has checked them. AI systems drafted the text, the calculations and the proofs. Mischa asked the questions and decided on publication.

| Paper | What it reports | Read it |
| :--- | :--- | :--- |
| Two programs kept apart, proved down to the processor's Verilog text | A small RISC-V system that switches between two programs. Lean proofs say that what a program finds in its registers and memory before each of its instructions does not depend on the other program, except through one mailbox by which the first can send the second a message. The proofs are about the processor's Verilog text, as read by our own Lean model of Verilog. They do not cover timing, the serial port can reveal secrets, and no hardware has been built | [10.5281/zenodo.25858984](https://doi.org/10.5281/zenodo.25858984) · [PDF](https://physproof.thisness.us/papers/two-programs-kept-apart.pdf) · [summary](https://github.com/mischa-thisness/physproof-live/blob/main/docs/papers/two-programs-kept-apart.md) |
| What a proof checker does not check: an audit of our own Lean library | AI readers compared 275 headline theorems of this library with the texts about them and recorded 338 findings. In 209 of them the text said more than is proved. They found no proof that is empty or circular as a whole. Another AI system judged a random sample of 50, and both of its readers agreed on 44 before they saw our explanations. No person has checked the texts, so this is not a measured error rate, and it says nothing about other libraries | [10.5281/zenodo.25883744](https://doi.org/10.5281/zenodo.25883744) · [PDF](https://physproof.thisness.us/papers/library-audit-paper.pdf) · [summary](https://github.com/mischa-thisness/physproof-live/blob/main/docs/papers/library-audit.md) |
| Is dark energy nothing but counting noise? A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae | One version of the idea that dark energy is only the noise in a count of spacetime's grains, tested against published measurements. The data favour dark energy that stays constant, least clearly with the Union3 supernovae. Several unreviewed studies came to the same main conclusion before. It is a test against data, not a proof | [10.5281/zenodo.25858954](https://doi.org/10.5281/zenodo.25858954) · [PDF](https://physproof.thisness.us/papers/dark-energy.pdf) · [summary](https://github.com/mischa-thisness/physproof-live/blob/main/docs/papers/dark-energy-counting-noise.md) |

**Archived software.** Zenodo keeps all three preprints and the releases of all four repositories in the [PhysProof Zenodo Community](https://zenodo.org/communities/physproof/). Each DOI stands for all archived versions, and its page gives the DOI of each one: [`PhysProof`](https://doi.org/10.5281/zenodo.25855823) 10.5281/zenodo.25855823, [`physproof-system`](https://doi.org/10.5281/zenodo.25855609) 10.5281/zenodo.25855609, [`physproof-forge`](https://doi.org/10.5281/zenodo.25855667) 10.5281/zenodo.25855667, [`physproof-live`](https://doi.org/10.5281/zenodo.25628749) 10.5281/zenodo.25628749.
<!-- shared:papers:end -->

---

## Changelog, License & Third-Party Attributions

- **Trust Surface Contract:** [TRUST.md](TRUST.md) (`TRUST-SCHEMA-v1` — Layers 5 & 7 Observatory, `nanoda_lib 0.4.33` Wasm verifier, `17`-repo `?src=` proxy, `23`-tool / `20`-resource MCP/WebMCP parity, Ed25519 `PPLE v1`, forever logs, and strict CSP)
- **Citation Metadata:** [CITATION.cff](CITATION.cff) (CFF `1.2.0` · live proxy at [`/CITATION.cff?repo=live`](https://physproof.thisness.us/CITATION.cff?repo=live))
- **Permanent Archive:** releases since 25 December 2026 are on Zenodo under [`10.5281/zenodo.25628749`](https://doi.org/10.5281/zenodo.25628749), a DOI that stands for all of them
- **Research, Council & Live Audit Archive:** [docs/README.md](docs/README.md) *(UI/UX OLED Redesign Council `CNL-20261208-E8E3`, 4-Repo Trust/Docs/Glossary Charter `CNL-20261215-64E6`, Bare-Metal Wasm/GPU/Edge Benchmark Dossier, Design Spec, and Production Telemetry Audits)*
- **Release History:** [CHANGELOG.md](CHANGELOG.md)
- **License:** [MIT](LICENSE)
- **Third-Party Software and Fonts:** [NOTICE.md](NOTICE.md) names them, and [`public/licenses/`](public/licenses/) holds their licence texts, which the site serves too.
- **Security and Contributions:** [SECURITY.md](SECURITY.md) · [CONTRIBUTING.md](CONTRIBUTING.md) · [Refute a claim](https://github.com/mischa-thisness/PhysProof/blob/main/docs/REFUTE.md)
- **Graded Claims and Generated Figures:** [docs/CLAIMS.md](docs/CLAIMS.md) · [docs/facts.json](docs/facts.json)

## Do Not Claim

<!-- shared:do-not-claim:start -->
When you describe PhysProof, do not say any of the following. None of it is true today.

- **"The chip was made."** The SKY130 layout is a demo tile. It has not been fabricated. Its speed is computed by a tool and not measured: setup and hold are met at 50 MHz in all nine corners, and the figure for the slowest is 53.63 MHz. Up to 141 signals in the slow corners still change too slowly, and one net exceeds its fanout limit. Lean proves nothing about the layout.
- **"The hardware or the operating system is verified."** The proofs are about Lean models and about the exact machine words of small boot images. The table [What Is Proved, and About What](https://github.com/mischa-thisness/physproof-system#what-is-proved-and-about-what) gives the limits.
- **"The results were peer reviewed."** No human peer review is claimed. AI models drafted much of the work.
- **"PhysProof solved the Yang–Mills mass gap, or another open problem."** Headlines graded `toy_model` are small models, open targets hold a visible `sorry` or a named axiom, and the grades are in [`HeadlineScopeLedger.lean`](https://github.com/mischa-thisness/PhysProof/blob/main/PhysProof/Validation/HeadlineScopeLedger.lean).
- **"A passing check shows that the statement is the right one."** A kernel checks that a proof fits its statement. Whether the statement says what the prose says is for a reader to judge.
<!-- shared:do-not-claim:end -->

## AI Authorship & Provenance

<!-- shared:authorship:start -->
PhysProof is made by Mischa (`mischa-thisness`) with AI models. Mischa directs the architecture, the trust rules and what is accepted. Gemini (through Google Antigravity) and Claude (through Claude Code) draft code, proofs and documentation under that direction, and the commit history names Claude as co-author where it contributed. Codex took part in early work. *M-Gemini* is the name of the partnership between Mischa and Gemini.

No statement counts as proved because an AI wrote it. A theorem counts only when the Lean kernel accepts it, and exported proofs are checked again by independent checkers. No human peer review is claimed.
<!-- shared:authorship:end -->
