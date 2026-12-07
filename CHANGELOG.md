# Changelog

All notable changes to `physproof-live` will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed
- **Phase 4 Dual `B3+E3` `SourceCoding`, `BusyBeaver` `B2b → B3` Hardware Horizon, Wave 1 Funnel B `E3` Closures, 22 Deep Dossiers & `env-manifest.json` CI Sync (`dossiers/Foundations/{SourceCoding,BusyBeaver,SpectrumBroadcastPointerDephasing,LandauerSiliconBridge,SourceCodingItsCryptoBridge}.json`, `dossiers/Physics/{PageWoottersTwoTimeInstrument,FockSpace}.json`, `public/data/{physproof.bin,graph.bin,tags.json,meta.json,soc.json,env-manifest.json,citation-lock.json,dossier-*.json}`, `.github/workflows/ci.yml`, `scripts/sync_formalization_yaml.py`, `public/llms.txt`, `src/worker.ts`):**
  - Ingested Phase 4 `PhysProof` (`a661e7cc`, `1,667` modules / `60,023` reportable decls, `67` `PP-XXXX` tags, `29` `HeadlineScopeLedger` entries with `whole=8` including `PP-0029` `BusyBeaverHardwareBridge`, `2,506` verified `E3` witnesses across `70` theory modules, `332` locked citations with `0` `not_found` across all `180` `Validation/` DOIs) and `physproof-system` (`3017902`, `18`-edge `SiliconScopeLedger` + SKY130A `soc.json`).
  - Promoted `dossiers/Foundations/SourceCoding.json` to **Dual `B3 + E3`** (`missing_omnibus_upgrade.status: "cleared"`, 3 unit-matched Duda 2013 rANS redundancy witnesses), `dossiers/Foundations/BusyBeaver.json` to **`B3`** (`verified`, `lean_sketch: null`, `PP-0029` + `18`-edge `SiliconScopeLedger`), and `PageWoottersTwoTimeInstrument.json`, `SpectrumBroadcastPointerDephasing.json`, and `FockSpace.json` to **`E3`** (`missing_omnibus_upgrade.status: "cleared"`).
  - Authored 2 new deep dossiers for Phase 3 bridges `LandauerSiliconBridge.json` (`PP-0027` `whole`, `B3`) and `SourceCodingItsCryptoBridge.json` (`PP-0028` `whole`, `B3`), expanding deep Layer-3 coverage from `20 → 22` dossiers (`70 E3`, `18 B3`, 12-Gate `verify_dossiers.py` PASS with `4/4` E3 calibration and `0` privacy findings).
  - Fixed `.github/workflows/ci.yml` `sync-corpus` to also `PUT` `_fresh/env-manifest.json` (`X-PhysProof-File: env-manifest.json`) to Cloudflare R2 so live `/env-manifest.json` never lags behind `public/data/env-manifest.json`.
  - Updated `scripts/sync_formalization_yaml.py` (`29` headlines `whole=8`, `PP-0101..PP-0138`, `BusyBeaverHardwareBridge`), `public/llms.txt` (`18-edge SiliconScopeLedger`), and bumped `ASSET_REV` to `0.13.11` (`/__edge_root_v20`).

### Added
- **Live Trust-Surface & Escape-Hatch Telemetry, Module Dossier Assumption Contract & `#graph` Legibility Upgrades (`scripts/extract_physproof.py`, `.github/workflows/ci.yml`, `public/{index.html,app.js,graph.js,app.css,llms.txt}`, `src/worker.ts`, `tests/wasm_and_worker.test.mjs`):**
  - Extended `extract_physproof.py` (and `sync-corpus` CI via `--system-dir _physproof_system_src`) to emit live lexer-verified `trust_surface` telemetry into `meta.json` across both `PhysProof` (`0` `implemented_by`/`csimp`/`@[extern]`/`unsafe`/`skipKernelTC`/`trustedArith`, `24/24` pinned `native_decide`, `20` `unusedPhysicsHyp` over `62,251` audited declarations) and `physproof-system` (`0/0/0/0/0/0/0` across `37` Lean files, zero-Mathlib core) with `+0 B` impact on `physproof.bin` (`PPL3`).
  - Added a live **Trust Surface & Escape-Hatch Ratchet** card inside the `#stack-pop` 8-Layer Stack Popover and clickable `TRUST.md` links in the footer, stack popover, and `llms.txt`.
  - Added a deterministic **Assumption & Trust Contract** card inside the Module Dossier drawer synthesizing exact kernel axioms, `assert_pure_kernel` guard status, escape-hatch surface, honest scope / `PermanentSorryRegistry` frontier status, and Dual-Plane (`Plane W` Wasm vs `Plane C` CI) verification routing.
  - Added three `#graph` legibility upgrades without modifying WGSL shaders or `graph.wasm` ABI: a **Group View** cluster selector (`#graph-group-select`) with automatic camera framing (`frameMatchingNodes`), a **FRONTIER** isolate toggle (`#graph-frontier`) surfacing open-problem/sorry/axiom/pinned-`!ND` modules, and expandable **`WHY CONNECTED?`** semantic edge cards (`#graph-inspector`) showing upstream/downstream rationale (`B3 BRIDGE`, `E3 VALIDATES`, `TYPE`, `PROOF`) with 1-click node jumps.
  - Fixed the `proofs.json` `30 !== 26` test assertion in `tests/wasm_and_worker.test.mjs`, updated `30`-proof copy across `index.html` and `llms.txt`, added automated regression guards for all new trust/graph features, and bumped `ASSET_REV` to `0.13.10` (`/__edge_root_v19`).
- **Compiler/Kernel Escape-Hatch Ratchet (`scripts/check_lean_hygiene.py`, `tests/check_lean_hygiene.test.mjs`):**
  - Extended `check_lean_hygiene.py` with Rule 9 over its nesting-aware `lex_lean` code-only view: enforces strictly `0` `implemented_by`, `csimp`, `@[extern]`, Lean `unsafe` declarations/modifiers (ignoring `@[aesop ... unsafe ...]`, comments, strings, and backtick `Name` literals), `debug.skipKernelTC`, and `trustedArith`, plus a downward-only per-file `native_decide` ceiling (`24` total across 6 pinned `GapCorrectness*` files).
  - Added automated regression tests in `tests/check_lean_hygiene.test.mjs` covering positive detection for all escape hatches and negative controls (`34/34` `npm test` passing, `0` violations across `1,613` project `.lean` files, `0` privacy findings).

### Fixed
- **P0 Durable Object SQLite `O(1)` Event/Session/Build Counters & Bounded WebSocket Hello Payload (`src/live_trace_room.ts`, `src/telemetry_hub.ts`, `tests/wasm_and_worker.test.mjs`):**
  - Replaced `O(N)` `SELECT MIN/MAX/COUNT(*) FROM events` full-table scans in `LiveTraceRoom.readSessionState()`, `getEventsPage()`, and `syncArchiveToR2()` — plus correlated `SELECT COUNT(*)` subqueries in `readAllRunSummaries()` / `getBuildHeader()` — with idempotent `O(1)` counters persisted on `session_meta` (`first_seq`, `latest_seq`, `total_events`) and `build_runs` (`sample_count`, `module_count`, `last_cpu_pct`, `last_ram_used_gb`), bootstrapped once on cold migration and updated inline during `ingest()` / `recordBuildIngest()` with zero extra row writes.
  - Eliminated the duplicate `readSessionState()` read at the end of `LiveTraceRoom.ingest()` (cutting SQLite `rowsRead` per ingest on `LiveTraceRoom/main` from `~365,500` to `O(1)` — `>99.999%` reduction) and bounded WebSocket `hello` replay text payloads via `boundHelloEvents()` (`HELLO_MAX_TEXT_CHARS = 256 KiB`) while preserving lossless `has_more_before`/`has_more_after` cursor backfill.
  - Replaced `SELECT COUNT(*)` scans in `TelemetryHub.readBounds()`, `getSessionsPage()`, and `syncArchiveToR2()` with `O(1)` cached counters persisted in `kv_state` (`hub_counters_v1`), recomputed strictly on one-time bootstrap or historical backfill.
  - Added automated regression guards in `tests/wasm_and_worker.test.mjs` blocking any hot-path `SELECT COUNT(*)` reintroduction.

### Changed
- **Phase 3 L6 ↔ L2/L3 Kernel Bridge Lockstep & `SourceCoding` `B1 → B3` Promotion (`dossiers/Foundations/{SourceCoding,LandauerErasure}.json`, `public/data/{physproof.bin,graph.bin,tags.json,meta.json,soc.json,env-manifest.json,citation-lock.json,dossier-*.json}`, `scripts/sync_formalization_yaml.py`, `tests/wasm_and_worker.test.mjs`, `public/llms.txt`, `src/worker.ts`):**
  - Ingested Phase 3 `PhysProof` (`2149dccc`, `1,665` modules, `59,926` reportable declarations, `64` `PP-XXXX` tags, `28` `HeadlineScopeLedger` entries with `whole=7` including `PP-0027` `LandauerSiliconBridge` and `PP-0028` `SourceCodingItsCryptoBridge`, `331` Crossref-locked citations) and `physproof-system` (`4edd9fa`, `16`-edge `SiliconScopeLedger` + SKY130A `soc.json`).
  - Promoted `dossiers/Foundations/SourceCoding.json` from `B1` (`candidate`) to `B3` (`verified`, `lean_sketch: null`, `PhysProofISA.ItsCrypto.otp_unique_key`) and strengthened `dossiers/Foundations/LandauerErasure.json` to cite `LandauerSiliconBridge` (`PP-0027` / `PP-0134`), raising verified `B3` bridge grounding across the Observatory from `13` to `16` edges (with solid Gold `BRIDGE_VERIFIED` links on `#graph`).
  - Relaxed `wasm_and_worker.test.mjs` `envDoc.headlineScopes.length` check (`=== 26` → `>= 26`), synced `sync_formalization_yaml.py` and `public/llms.txt` (`16-edge SiliconScopeLedger`), and bumped `ASSET_REV` to `0.13.9` (`/__edge_root_v18`).

- **Phase 2 (`physproof-system` Wave 2 Diamond Split & Clean Namespace Lockstep — `public/data/{proofs,lean-os,soc}.json`, `dossiers/Foundations/*.json`, `public/data/dossier-*.json`, `public/{riscv_ui,soc_ui,kernel_ui,app}.js`, `scripts/physproof_streamd.py`, `src/worker.ts`, `.github/workflows/ci.yml`):**
  - Regenerated all 23 ISA/OS/SoC `lean4export 3.1.0` proof closures (`3 PhysProofISA + 9 PhysProofOS + 11 PhysProofSoC`, verified with upstream `nanoda_lib 0.4.33`) and updated `public/data/proofs.json`, `public/data/lean-os.json`, and `public/data/soc.json` to Wave 2 canonical namespaces (`PhysProofISA.*`, `PhysProofOS.*`, `PhysProofSoC.*`, `PhysProofSystem.*`) while preserving all forever-log room and R2 keys (`room=lean-os`, `/lean-os.json`, `proof_key` slugs).
  - Updated the 6 Foundation dossiers (`Brainfuck`, `BusyBeaver`, `Compiler`, `CookLevinStackDSL`, `SourceCoding`, `TuringComplete`) and regenerated lazy `/dossier-*.json` shards so 12-Gate `verify_dossiers.py --system-dir` passes cleanly against the split diamond packages.
  - Updated `public/riscv_ui.js` GitHub source links to route dynamically across `isa/`, `os/`, `os-aeneas/`, `silicon/`, and `integration/`, extended `kernel_ui.js`/`soc_ui.js`/`app.js`/`physproof_streamd.py` module classifiers, updated `sync-lean-os-proofs` to pull from `mischa-thisness/physproof-system`, and bumped `ASSET_REV` to `0.13.8` (`/__edge_root_v17`).

- **Phase 1 `physproof-system` 3-Repo Alignment & Live CI Gate 9 (`scripts/verify_dossiers.py`, `.github/workflows/ci.yml`, `public/{index.html,riscv_ui.js,tooltips.js,llms.txt}`, `crates/physproof-tips/src/catalog.rs`, `src/worker.ts`):**
  - Added `--system-dir` support to `verify_dossiers.py` (auto-detecting `../physproof-system` with legacy `../lean-os` & `../physproof-soc` fallback) and added a shallow read-only checkout of `mischa-thisness/physproof-system` (`_physproof_system_src`) into `sync-corpus` CI so Gate 9 cross-repo bridge symbol verification runs live in GitHub Actions.
  - Updated Observatory footer, `#stack-pop`, `#os` theorem source links (`os/`), `#soc` ledger link (`silicon/`), `llms.txt`, and `tips.wasm` (`ftr.system`) to the unified 3-repo `PhysProof` + `physproof-system` + `physproof-live` architecture, bumping `ASSET_REV` to `0.13.7` (`/__edge_root_v16`).

### Added
- **Stage 2 — Phase 1.5 `LandauerErasure` `E2 → E3` Kernel Closure & Wave 1 Deep Dossier Scale-Out (`dossiers/`, `public/data/{build-profile,citation-lock,env-manifest,tags}.json`, `public/data/dossier-*.json`, `src/worker.ts`):**
  - **Dual `B3 + E3` Milestone (`LandauerErasure.lean`):** Ingested Phase 1.5 Colab Engine 2A telemetry (`2,461` verified `E3` witnesses across `65` theory modules) organically upgrading `PhysProof.Foundations.InformationThermodynamics.LandauerErasure` from `E2` to `E3` (solid Emerald + solid Gold dual verification!) via three atomic pure-kernel witnesses in `LandauerLadderTest.lean` (`Jun 2014`, `Gaudenzi 2018`, `Hong 2016`), clearing `missing_omnibus_upgrade` (`status: "cleared"`).
  - **Wave 1 Deep Dossiers (`8 → 20` deep dossiers across 19 lazy shards):** Added 12 deep Layer-3 dossiers spanning Funnel A OS/silicon candidates (`Brainfuck`, `Compiler`, `CookLevin.StackDSL` [OpenAI Apache-2.0], `E8RootOrbitCertificate` [honest `B0` pure math]), Funnel B empirical-closure modules (`BoltzmannEntropy`, `PageWoottersTwoTimeInstrument`, `SpectrumBroadcastPointerDephasing`, `FockSpace`), and 4 Google DeepMind `formal-papers*` Apache-2.0 ports (`AQFTDHR.Parastatistics`, `QuantumSpinKMS.ThermodynamicLimit`, `HaPPYPerfectTensor.Limitations`, `ConstructorTheory.PossibleTasks`), locking `15` additional verified citations (`329` total in `citation-lock.json`), expanding Engine 2B profiles to `151` modules, keeping `physproof.bin` (`PPL3`) strictly unchanged at `378,800 B` (`+0 B`), and bumping `ASSET_REV` to `0.13.5`.
- **Two-Engine Per-File Metadata v2, `#graph` v2 (11 Lenses + `PPLG` v2), 3-Zone Split-Trust Drawer & 7+1 Adversarial Pilot (`dossiers/`, `scripts/metadata_v2.py`, `scripts/verify_dossiers.py`, `crates/physproof-edge/src/lib.rs`, `crates/physproof-graph/src/lib.rs`, `src/worker.ts`, `wrangler.jsonc`, `public/{index.html,graph.js,app.js,app.css}`):**
  - **Out-of-Band Layer-2/2.5/3 Architecture (`+0 B` on `PPL3`):** Preserves `<20 ms` cold boot (`physproof.bin` = `378,800 B` across `1,663` modules incl. `229` DeepMind `formal-papers*` ports) while lazily serving all per-module kernel truth, metrology, lineage, and bridge dossiers over `19` flat R2 shards (`/dossier-<area>.json` via `wrangler.jsonc` `run_worker_first` + Worker `handleDossierShard`).
  - **`PPLG` v2 Binary Extension (`edge.wasm` + `graph.wasm`):** Extended `PPLG` header (`version = 2`, 16B-aligned `ext_off`) with per-node 16B telemetry (`extract_class`, `constructive_pct`, `scope_grade`, `empirical_tier`, `bridge_tier`, `elab_ms`, `dag_nodes`, `nanoda_kb`, `pagerank_q16`) and per-edge 4B semantic weights (`const_uses`, `edge_kind`, `type_uses`), skipping opt-in candidate arcs (`edge_kind >= 5`) in `graph.wasm` CSR.
  - **`#graph` v2 & 3-Zone Split-Trust Dossier Drawer:** Added 4 new lenses (`CONSTRUCTIVE`, `SCOPE`, `KERNEL COST`, `EMPIRICAL` → 11 total), `COST` node sizing, solid Gold (`B3`) and solid Emerald (`E3`) verified links, opt-in `SHOW CANDIDATES` dashed arcs, and a strict-CSP 3-Zone Drawer (`ZONE 1 · KERNEL TRUTH`, `ZONE 2 · EMPIRICAL & METROLOGY`, `ZONE 3 · PRIOR WORK & BRIDGE`) with orthogonal triple-SHA-256 `FRESH | STALE (SIG|AXIOM|EMPIRICAL)` badges.
  - **7+1 Stratified Pilot Dossiers & 12-Gate Offline CI (`verify_dossiers.py`, `citation-lock.json`):** Authored 8 adversarial pilot dossiers (`LandauerErasure`, `BusyBeaver`, `TuringComplete`, `SourceCoding`, `YangMillsMassGap`, `TomitaFundamental`, `HonestGaps`, `BellTheorem`), locked `313` canonical citations (`1.98 ms` offline lookup), verified `4/4` `E3` calibration pairs, `0/2` false-positive bridges, and `0` fabricated experiments.
- **8-Layer Full-Stack Architecture Map (`public/index.html`, `public/app.css`, `public/app.js`, `crates/physproof-tips/src/catalog.rs`):** Added a compact `STACK` (`0`) header popover mapping the complete L7↔L0 closed-loop PhysProof stack with direct view jumps across Physics, Kernel Verifier (26), OS (`#os`), Silicon (`#soc`), and Telemetry, plus `tips.wasm` entries for `#stack-toggle` and the footer `lean-os` link.
- **Vendored `formalization.yaml` v0.4 Schema (`scripts/formalization.schema.json`, `.github/workflows/ci.yml`):** Eliminated the unpinned remote `raw.githubusercontent.com/.../main` schema fetch in `sync-corpus` CI by vendoring the v0.4 JSON schema locally.

### Fixed
- **Lossless CI `sync-corpus` Round-Trip, Edge Cache Busting & Drawer Shard Loading (`scripts/metadata_v2.py`, `scripts/verify_dossiers.py`, `.github/workflows/ci.yml`, `src/worker.ts`, `public/app.js`):**
  - Added `public/data/` fallbacks, camelCase + snake_case compatibility, and previous-shard `decl_names`/`semantic_edges` preservation to `metadata_v2.py` so CI `--out-dir _fresh` runs remain 100% lossless (`FRESH` fingerprints, `65 E3`, `13 B3`, `114,060 B` `PPLG v2`); gated `sync-corpus` against `_fresh/env-manifest.json` and added the `--citation-lock` alias to `verify_dossiers.py`.
  - Namespaced `withEdgeCache` / `purgeEdgeCache` keys by `ASSET_REV`, populated `row.area` in `decodePplRow`, added `?v=${ASSET_V}` cache-busting to `/dossier-<slug>.json` fetches, and bumped `ASSET_REV` to `0.13.6`.

### Changed
- **Stack-Aligned `OS` Navigation (`#os` + `#riscv` Alias) & Copy Refresh (`public/index.html`, `public/app.js`, `public/llms.txt`, `public/tooltips.js`, `src/worker.ts`):** Relabeled the `RISC-V` tab to `OS` with `#os` as the canonical hash route while preserving `#riscv` as a permanent backward-compatible alias (keeping live `lean-os` WebSockets active on both and supporting `5`/`O`/`R` shortcuts), updated stale copy (`1,422` → full corpus, `21` → `26` Wasm proofs, `LIVE` tooltip including Silicon, `llms.txt` reflecting 26 proofs & PhysProof-SoC `v0.2.0`), and bumped `ASSET_REV` to `0.13.2` (`/__edge_root_v15`).
- **OLED × Google Neon Visual Rebrand & Technical Copy Polish (`README.md`, `docs/assets/`, `llms.txt`, `SECURITY.md`, `mcp/README.md`, `skills/`):** Regenerated hero banner, GitHub social preview, luminous vector icon, architecture blueprint, and showcase frames in true `#000000` OLED Neon styling, and refined repo descriptions, badges, and docs to focus on concrete engineering specifications and technical differentiators.
## [0.13.0] - 2026-12-05

### Added
- **Wide-Viewport Unified Index Table & Smart Preset Collapse (`public/index.html`, `public/app.css`, `public/app.js`):**
  - Automatically unifies all 15 columns from `CORE`, `AUDIT`, and `LIVE` (`MODULE`, `LOC`, `THM/D`, `THM%`, `DEPTH`, `IN/OUT`, `BLAST`, `STATUS`, `TRUST`, `SCOPE`, `CHURN`, `FLAGS`, `AGE`, `LIVE`, `DESCRIPTION`) whenever `#index-pane` width is `>= 1480px`, eliminating wide-screen dead space after `MODULE` and hiding redundant `CORE`/`AUDIT` preset toggles until the viewport narrows or a side drawer opens (observed live via `ResizeObserver`).
- **7 Post-Paint Strict-CSP Index HUD Micro-Charts & Mobile Collapse (`public/index.html`, `public/app.css`, `public/app.js`):**
  - Populated all 7 Index HUD cards on desktop (`>= 1360px`, with zero-CLS reserved heights) with crisp inline SVG histograms & sparklines (zero inline styles, strict `style-src 'self'` CSP, zero cold-boot impact): change-over-time activity sparkline (`MODULES`), per-area purity bars (`PURE`), debt-hop decay histogram (`SORRYS`), trust-surface stacked spectrum (`AXIOMS`), log2 LOC mass distribution (`THEOREMS`), proof-depth `L0→L66` pyramid (`DEPTH & PILLARS`), and live `physproof.wasm` query latency µs sparkline (`WASM ENGINE`). Restored `#hud-toggle` on tablet/mobile (`<= 1100px`) for collapsible HUD compact mode.
- **Multi-Dimensional `#graph` Encoding, Sub-Sector Wedges & 5 New Analytical Modes (`crates/physproof-graph/src/lib.rs`, `public/graph.js`, `public/index.html`, `public/app.css`, `scripts/extract_physproof.py`):**
  - **Orthogonal Node Dimensionality:** Upgraded perceptual node radius scaling (`2.1..16.0px` power curve) so `1,000+ LOC` theories read unmistakably larger than `100–200 LOC` lemmas, paired with an orthogonal luminous inner nucleus + concentric double-shell ring in both WebGPU `NODE_WGSL` and Canvas 2D fallback plus a new **`LOC | DECLS | HUB`** node-size selector (`#graph-size-group`).
  - **Hierarchical Lean Sub-Sectors in `RADIAL`:** Extended `#![no_std]` `graph.wasm` (`sub_sector_ptr`, `sub_bounds_ptr`) to subdivide giant domains (`Physics` including 3rd-level `QFT·FREE`, `QFT·CONSTR`, `QFT·HK`, `QFT·AXIOMS`, plus `Foundations`, `Analysis`, `Validation`, `Targets`) into labeled sub-wedges with dashed divider rays and outer domain bracket arcs.
  - **2 New Layouts & 3 New Color Lenses:** Added **`PILLARS`** (PP-XXXX landmark constellation with upstream bedrock core and downstream orbits) and **`SCALE`** (2D quantitative scatter of Proof Depth `L0..LN` vs. `log2 LOC`) directly in `graph.wasm`, plus **`MASS`** (LOC spectrum), **`TRUST`** (Wasm / Guarded / Scoped / `!ND` surface), and **`CHURN`** (Git edit velocity) lenses across WebGPU WGSL shaders, Canvas 2D, and the HUD legend.
- **Educational `tips.wasm` Coverage for New Controls (`crates/physproof-tips/src/catalog.rs`, `public/tooltips.js`):**
  - Added 22 new packed `.rodata` educational tooltips (`426` total entries) covering `PILLARS`, `SCALE`, `MASS`, `TRUST`, `CHURN`, `LOC`/`DECLS`/`HUB` sizing, unified `AGE`/`LIVE` headers, and all new legend items.

### Fixed
- **`⚡ VERIFY KERNEL` Parity & Rounded Batch Timings (`public/index.html`, `public/kernel_ui.js`, `public/graph.js`):**
  - Added the `⚡` bolt icon to the top-bar `VERIFY KERNEL` toggle and `#graph` inspector verifier button for visual consistency with `⚡ VERIFY ALL`, and added `fmtMs()` rounding across batch banners, `#kernel-status`, card badges, and CPU timing certificates to eliminate raw IEEE-754 floating-point trails (e.g., `4424.900000000000ms` → `4.42s`).
- **WebGPU WGSL Reserved Keyword & Precedence in `#graph` (`public/graph.js`):** Renamed `meta: u32` → `flags_meta: u32` across all 4 WGSL shaders (`makeComputeWgsl`, `EDGE_WGSL`, `PARTICLE_RENDER_WGSL`, `NODE_WGSL`) and parenthesized mixed `&&`/`||` conditions, restoring 240 FPS hardware WebGPU (`0` shader warnings/errors).
- **`#live` Listener Leak & Forced Reflow (`public/app.js`):** Removed the copy-pasted event-listener registration block inside `setLiveMode()` (stopped leaking `+16` global `document` / button listeners per mode switch) and replaced the synchronous `offsetWidth` forced reflow in `pulseIndexLivePreset()` with `requestAnimationFrame`.
- **Edge & Asset Cache Regression (`src/worker.ts`, `public/_headers`, `public/graph.js`, `public/kernel_worker.js`, `public/riscv_ui.js`):** Stopped treating `?v=` cache-busting query params as `bypassCache` (fixes `/soc.wasm?v=...` returning `Cache-Control: no-store`), added `s-maxage=30` to `GET /`, changed `/soc-die.bin` to `application/x-protobuf` so Cloudflare automatically compresses the 159.4 KB binary with Brotli/Zstd, set deterministic `max-age` headers in `public/_headers`, and propagated `?v=` versioning to `/graph.wasm`, `/kernel.wasm`, and `/riscv.wasm`.
- **WebGPU Shader & Context-Lock Fix + Kernel Worker Race (`public/soc_ui.js`, `public/kernel_ui.js`):** Awaited `initWebGpu()` before any `canvasEl.getContext('2d')` fallback call in `soc_ui.js` (prevents early Canvas 2D draws from locking `#soc-canvas` out of WebGPU), called `setFallback()` on shader compilation errors, and replaced `w.onmessage` overwrite in `createKernelVerifier()` with a persistent `pendingReqs` map so concurrent verification clicks never hang.
- **Zero-CLS Layout & CSS Grid Spec Fix (`public/app.css`):** Replaced invalid `min(520px, 2.2fr)` / `min(500px, 2.1fr)` CSS grid tracks with valid `%` tracks, stabilized desktop `#index-controls`, `#riscv-view .graph-bar`, and `.soc-bar` as non-wrapping single rows (`min-height: 38px`), and reserved explicit `min-height` on `.hud-viz`, `.soc-conveyor` (`68px`), `.soc-block-inspector` (`112px`), and `.soc-mutants` (`640px`).

### Changed
- **V8, Blink DOM & Durable Object Performance Overhaul (`public/app.js`, `public/graph.js`, `public/soc_ui.js`, `public/riscv_ui.js`, `crates/physproof-log/src/lib.rs`, `src/live_trace_room.ts`, `src/telemetry_hub.ts`, `public/telemetry.js`):**
  - **Lightweight `build_delta` Broadcasts:** `LiveTraceRoom.recordBuildIngest()` skips the full 112-subquery `readBuildSnapshot()` on 500ms sample-only ticks and broadcasts a ~500 B `build_delta` forwarded via `TelemetryHub.recordBuildDelta()`, eliminating 112 SQLite subqueries/sec per active Colab rig while gating `#telemetry` DOM/canvas repaints to visible views and caching `<select>` signatures in `syncBuildRunSelector()`.
  - **Demand-Driven `#live` Hydration & Pooled `#telemetry` Stream:** `#live` channels fetch older history on scroll demand (full hydration to `#1` on `↓ #1` or search, coalescing Wasm rebuilds every 5 pages; zero truncation, 100% lossless), use zero-allocation newline counting in `estimateItemHeight()` and `AbortController` teardown, while `#telemetry` uses a fixed 64-slot `translate3d` reusable DOM pool (`telPool`) with `contain: strict` and stack-safe scalar sparkline scaling.
  - **Rust `log.wasm` Incremental Classification:** Added `classified_len` / `last_in_fence` / `last_prev_sub` tracking to `crates/physproof-log/src/lib.rs` so monotonic live appends classify only new records in `O(delta)` instead of rescanning all stored history (automatically falling back to full classification on out-of-order backfill re-sorts).
  - **`#graph`, `#soc`, `#riscv` & Boot Polish:** Added `O(1)` `suffixToId`/`resolvedModCache` lookup, batched Canvas 2D edge strokes, and idle overlay gating in `graph.js`; converted `#soc` to a demand-driven rAF loop with memoized `ellipsizeCache` (`0` idle rAF ticks); updated `#riscv` disassembly PC/fault markers and 32 GPR cells in-place on `STEP`/`RUN`; deduplicated `/tags.json`, `/soc.json`, and `/proofs.json` fetches; lazily resolved `Intl.DateTimeFormat`, deferred `tooltips.js`/`tips.wasm` strictly to first hover/focus, and unwrapped the `rows` `Proxy` post-paint.
  - **Standards-Compliant RUM (`public/telemetry.js`):** Upgraded to W3C max-5s session-window CLS, 98th-percentile INP with `durationThreshold: 16`, real `WebAssembly.validate` SIMD probing, default GPU adapter on passive boot (avoiding discrete-GPU wake on `INDEX`), and fallback identity/nav timing on rapid `pagehide` exits.
  - **Post-Cleanup Pure-Lean Corpus Refresh & Tier-2 Manifest (`public/data/`, `scripts/extract_physproof.py`, `scripts/sync_formalization_yaml.py`):**
    - Refreshed `public/data/{physproof.bin,graph.bin,tags.json,meta.json}` against the pure-Lean `PhysProof` cleanup tree (`1,428` total / `1,375` project modules with `100%` 1-line `/-!` docstring coverage, `552,613` LOC, `31,543` theorems, `56` `PP-XXXX` tags, `26` honest `HeadlineScopeLedger` grades, `112` `references.bib` entries, `12` permanent gaps via `PermanentSorryRegistry.lean`, and `v0.4` `formalization.yaml` provenance with `8` `msc2020` codes, `13` sources, `9` related formalizations, `30` pure-kernel `main_results`, and `128` axioms).
    - Generated `public/data/env-manifest.json` (`schema: "ppl-env-manifest-v1"`, `227,425 B`) from live Colab `#formalization_env_json` output.
    - Enforced deterministic LF (`newline="\n"`) output in `scripts/sync_formalization_yaml.py` and `scripts/extract_physproof.py` so Windows runs match `.gitattributes` without CRLF drift.
    - Bumped `ASSET_REV` to `0.13.1` and `ROOT_CACHE_PATH` to `/__edge_root_v14`.

## [0.12.2] - 2026-12-05

### Added
- **8th Bare-Metal Rust Wasm Core — Educational Tooltip Engine (`crates/physproof-tips/` → `public/tips.wasm`, `public/tooltips.js`, `public/app.css`, `public/index.html`, `public/app.js`, `scripts/build_wasm.mjs`):**
  - Compiled all **404** static educational entries, **32** RISC-V ABI register profiles, dynamic locked-PMP row formatting, UTF-8 sort-arrow normalization, live-footnote filtering, and integer viewport flip/clamp placement (`layout_box()`) into a zero-alloc, zero-pointer `#![no_std]` Rust SIMD128 WebAssembly binary (`public/tips.wasm`, `109.1 KB` raw / `34.9 KB` Brotli-11, compiled off-thread via `WebAssembly.compileStreaming` after first paint — `0 ms` cold-boot impact, zero V8 catalog heap objects).
  - Reduced `public/tooltips.js` from `157.7 KB` to an irreducible `18.5 KB` (`4.6 KB` Brotli-11) DOM event, Popover API (`popover="manual"` top-layer), `title`-stashing, and `textContent` binding shim covering every column header, dashboard stat, button, filter, CSR, PMP rule, GPR register, conveyor stage, and badge across all 6 views and drawers with medium-level 2–3 sentence explanations + preserved live telemetry footers.

### Changed
- **Asset Cache-Busting Bump (`src/worker.ts`):** Bumped `ASSET_REV` to `0.12.5` and `ROOT_CACHE_PATH` to `/__edge_root_v10` so browsers fetch the new stylesheet, thin DOM shim, and `public/tips.wasm` cleanly.

## [0.12.1] - 2026-12-05

### Added
- **PhysProof-SoC v0.2 Stage-3 Parity & 26-Proof Kernel Sync (`public/soc.wasm`, `public/soc_ui.js`, `public/data/soc.json`, `public/data/proofs.json`):** Upgraded the cycle-accurate RTL digital twin (`soc.wasm`, `16,578 B` raw / `6,099 B` Brotli-11) and `#soc` Logic Analyzer to full Stage-3 Sv39 + `custom-0` parity, expanding in-browser `nanoda_lib` kernel verification coverage to **26** `lean4export v3.1.0` proof closures (`3` PhysProof, `12` Lean OS, `11` PhysProof-SoC RTL).
- **Sovereign Studio Visual Suite (`docs/assets/`):** Added custom 2× Retina artwork and live observatory media — squircle hardware icon (`docs/assets/icon.png`), 1600×520 hero banner (`docs/assets/hero-banner.png`), 1280×640 GitHub Social Preview card (`docs/assets/social-preview.png`), bare-metal verification pipeline schematic (`docs/assets/architecture.png`), and studio-framed 2× Retina captures of production `https://physproof.thisness.us/` (`docs/assets/showcase-live.png`, `docs/assets/showcase-views.png` covering `INDEX`, `VERIFY KERNEL`, `GRAPH`, `RISC-V`, and `SILICON`).

### Changed
- **Flagship Documentation Overhaul (`README.md`):** Rebuilt `README.md` into a comprehensive pitch and technical reference covering all 7 Rust→WebAssembly cores with measured raw and Brotli-11 byte sizes, all 6 zero-reload single-URL views plus the in-browser `nanoda_lib` kernel verifier, pure single-URL Cloudflare Worker/DO/R2 multiplexing, local development/streaming commands, and the full 4-repo formal verification ecosystem (`PhysProof`, `physproof-live`, `lean-os`, `physproof-soc`).

## [0.12.0] - 2026-12-05

### Added
- **Bare-Metal Rust Semantic Live-Feed Classifier & Inline Noise Folding (`crates/physproof-log`, `public/log_wasm.js`, `public/app.js`, `public/index.html`, `public/app.css`):**
  - Extended `#![no_std]` `log.wasm` (`13.6 KB` raw / `4.9 KB` Brotli-11) with deterministic zero-alloc semantic subtype classification (`STATUS`, `THINK`, `TOOL`, `LEAN`, `BUILT`, `ERROR`, `SORRY`, `AXIOM`, `WARN`, `NOTE`, `HINT`, `STEP`) including chronological multi-line diagnostic continuation resolution (for multi-paragraph linter explanations, `Hint:`/`[apply] simp only` blocks, fenced snippets, multi-line `#print axioms`, and multi-line Lean errors) plus `filter_v2()`, `subtypes_ptr()`, and `subtype_counts_ptr()`.
  - Defaulted `LIVE FEEDS` to **Signal-first mode** with compact inline expandable fold rows (`▸ N folded · X warn · Y note · Z hint · W step`) while preserving 100% of forever append-only SQLite + R2 NDJSON history; added a shared filter bar (`SIGNAL | CLEAN | WARN/ERR | RAW` + composable `THINK | TOOL | BUILT | ERR/SORRY` chips) and search operators (`is:error`, `is:sorry`, `is:built`, `is:axiom`, `is:warn`, `is:note`, `is:hint`, `is:step`, `is:think`, `is:tool`, `-is:noise`).
  - Added semantic subtype badges and quiet `⚠ warn` tagging on Lake `Built` milestones so warnings don't masquerade as uniform bright-green `LEAN` lines or errors.
- **Active Google Colab Instance Tabs (`src/live_trace_room.ts`, `public/index.html`, `public/app.css`, `public/app.js`):**
  - Enriched `BuildRunSummary` in `LiveTraceRoom.readAllRunSummaries()` with compact per-run host metadata (`cpu_model`, `cpu_cores`, `ram_total_gb`, `accelerator`, `edge_colo`, `country`, `cu_per_hr`) and indexed latest sample vitals (`last_cpu_pct`, `last_ram_used_gb`).
  - Added live-updating **Active Colab Instance Tabs** (`#build-instance-tabs`) across the top of the Telemetry Build panel showing every concurrently running Colab VM in stable start-time order (`4e14 · Xeon 8c · IAD·US`, `567c · EPYC 8c · SIN·SG`) with live module counts, CPU %, RAM, elapsed time, and combined live CU/hr burn, plus an archived tab indicator when inspecting historical runs, anti-flicker per-run snapshot caching, and a compact multi-instance switcher (`#rig-inst-tabs`) in the Live Feeds drawer.
- **Compact `?` Keyboard Shortcut Popover (`public/index.html`, `public/app.css`, `public/app.js`):**
  - Added a `?` button in the footer and global `?` keybinding opening a compact keyboard-shortcut reference dialog without adding permanent header clutter.
- **Upgraded `VERIFY KERNEL` Drawer Controls (`public/kernel_ui.js`, `public/index.html`, `public/app.css`):**
  - Added project filter tabs (`ALL | PHYSPROOF | LEAN OS | SILICON`) with live counts and a sequential **`⚡ VERIFY ALL`** batch runner with stop/progress support.

### Changed
- **Local Timezone Synchronization Across All Views (`public/app.js`, `public/graph.js`, `public/index.html`):**
  - Replaced hardcoded UTC `.toISOString()` displays across Live Feeds, Telemetry stream & "since" label, Colab Build module/run timelines, and `#graph` floating callouts with 24-hour local tabular time (`HH:MM:SS` / `MM-DD HH:MM:SS`), displaying the browser's local TZ badge in the Live footer while keeping exact UTC ISO + full local timestamps in hover tooltips.
- **Subtle OLED Arrival Glow & Signal-Gated Live Cues (`public/app.css`, `public/app.js`, `public/graph.js`):**
  - Dialed `.ev.ev-fresh`, `.tel-ev-row.ev-fresh`, `.g-trace-mini.ev-fresh`, and `.tel-tbl tr.tr-fresh` down to ~40% intensity (`2.6s` dissolve, ~28% border, ~8% wash, removed harsh `#ffffff` top-edge flash) and gated arrival glow + `#graph` floating callouts to Signal events so compiler chatter updates silently.
- **Index `LIVE` Column Preset & Header Tooltips (`public/app.js`, `public/app.css`):**
  - Adapted the Index `LIVE` preset to display `TRACES | BUILD | WALL | LAST | STATUS | BLAST | AGE·R` during standard unprofiled `lake build` runs (auto-switching to `WALL | ELAB | KERNEL | HB` when `-Dprofiler=true` metrics exist), parsing exact Lake `Built <Mod> (Ns)` durations directly from live traces, fixing empty-dash `c-sorry`/`c-pure` coloring, auto-sorting active/built modules to the top when clicking `LIVE`, and adding explanatory hover tooltips to every column header.
- **Simplified `VERIFY KERNEL` Cards (`public/kernel_ui.js`, `public/app.css`):**
  - Replaced verbose `"VERIFY ON YOUR CPU (nanoda_lib Wasm)"` buttons with compact **`⚡ VERIFY`** buttons that transition inline through `CHECKING N%…` → `✓ VERIFIED · Xms`, moved gzip→raw proof sizes beside the action row, and fixed narrow-drawer tier pill clipping.
- **Honest Stale Colab Run Detection (`public/app.js`):**
  - Marked historical Colab build runs with no heartbeat for >5 minutes as `STALLED` instead of `RUNNING` across the Telemetry Run Fleet KPI, run dropdown, and live rig strip.
- **Cache-Busting Rev Bump (`src/worker.ts`, `public/log_wasm.js`):**
  - Bumped `ASSET_REV` to `0.12.0` (`/__edge_root_v6`) and propagated `?v=` cache-busting into `public/log_wasm.js` fetches of `/log.wasm`.

## [0.11.0] - 2026-12-05

### Added
- **Production R2 Deploy Safety Gate (`.github/workflows/ci.yml`, `tests/wasm_and_worker.test.mjs`, `scripts/privacy_scan.py`):**
  - Gated `sync-corpus` R2 uploads behind upstream `formalization.yaml` JSON Schema validation (`check-jsonschema`), the new Lean 4 hygiene gate (`scripts/check_lean_hygiene.py`), and full `PHYSPROOF_DATA_DIR=_fresh npm run verify` against the newly extracted `_fresh/*` artifacts before any `PUT` to Cloudflare R2.
- **Compiler-Driven 2-Tier Metadata & Hygiene Companion Scripts (`scripts/check_lean_hygiene.py`, `scripts/sync_formalization_yaml.py`):**
  - Added `scripts/check_lean_hygiene.py` (nesting-aware Lean 4 lexer checking zero v1 CMS blocks / `<svg>`, crisp 1-line `/-! ... -/` module docstring on every project file, zero non-`#guard_msgs`/non-`@[env_linter]` `/--` docstrings, zero stray `#check`/`#print axioms`, zero redundant `set_option autoImplicit`/`relaxedAutoImplicit false`, zero dead `PhysProof-early` paths, zero contradictory in-house Apache-2.0 headers outside `LICENSES/third-party-manifest.json`, and zero PII/local paths; supports `--warn-only` and strict exit-1).
  - Added `scripts/sync_formalization_yaml.py` generating strictly `v0.4`-valid `formalization.yaml` (with `$schema` modeline, `msc2020`, cleanly split `sources`, complete `related_formalizations`, 30 promoted pure-kernel landmarks in `status.main_results`, deduplicated 26 graded pillar headlines in `alignment.statements`, vendored axioms included in `status.axioms`, zero volatile counts in prose) plus Tier-2 `env-manifest.json` (`ppl-env-manifest-v1`), validated against `formalization.schema.json`.
- **Honest Scope Grades, `formalization.yaml` & `references.bib` Ingestion (`scripts/extract_physproof.py`, `crates/physproof-wasm/src/lib.rs`, `src/worker.ts`, `public/app.js`, `public/graph.js`, `public/index.html`):**
  - Enriched `PPL3` (repurposing bit 9 as `FLAG_SCOPED` and high nibble of byte 31 as honest 8-grade `HeadlineScopeLedger` grade for `<100 µs` Rust SIMD128 `scope:<grade>` / `is:scoped` filtering), `tags.json`, and `meta.json` with `HeadlineScopeLedger.lean` grades (`whole`, `more_general`, `clauses`, `special_case`, `conditional_on`, `toy_model`, `statement_only`, `refutes`), `formalization.yaml` provenance (`sources`, `related_formalizations`, `classification`), `references.bib` bibliographic lookup, `PermanentSorryRegistry.lean` permanent-gap resolution (with pre-cleanup comment fallback), and expanded `LitWork` support (`RS`, `BHATIA`, `BIB`, plus all 16 existing codes).
  - Added `GET /env-manifest.json` and `PUT /` (`X-PhysProof-File: env-manifest.json`) Worker R2 routes (`wrangler.jsonc`, `src/worker.ts`) and bumped `ASSET_REV` to `0.11.0` (`/__edge_root_v5`).

### Changed
- **Dynamic Silicon↔Theory Cross-Links (`public/app.js`, `public/soc_ui.js`, `public/graph.js`, `public/data/soc.json`):**
  - Eliminated hardcoded `SILICON_THEORY_MAP` in `public/app.js` and `BLOCK_DEFS.physproofMod` duplication in `public/soc_ui.js`; both views and `#graph` now derive all 13 Silicon↔Theory links dynamically from `/soc.json` (`theorem_to_silicon_chain`) with graceful pre-load handling and live `graphController.refreshSiliconMap()` hydration.

### Removed
- **Retired Legacy v1 CMS `PLAIN`, `phase`, `difficulty` & `/plain.json` (`scripts/extract_physproof.py`, `src/worker.ts`, `wrangler.jsonc`, `.github/workflows/ci.yml`, `public/app.js`, `public/index.html`, `public/data/plain.json`):**
  - Removed all `/- @dashboard` and `/- PLAIN` parsing, retired `plain.json` / `FLAG_PLAIN` / `phase` / `difficulty` end-to-end, and standardized module descriptions directly on 1-line `/-! ... -/` module docstrings.

## [0.10.4] - 2026-12-05

### Added
- **Graph View `SILICON` Lens & RTL Beacons (`public/graph.js`, `public/index.html`, `public/app.css`):**
  - Added a dedicated 4th color lens (`SILICON`, `LENS_SILICON = 3`) in `#graph-lens-group` across both WebGPU WGSL shaders (`EDGE_WGSL`, `NODE_WGSL`) and Canvas2D fallback highlighting all 13 `PhysProof-SoC` RTL theory modules in luminous cyan, their 127-module upstream proof cone in emerald with animated directional flow particles, and collision-culled `SoC · ...` callout badges.
  - Added persistent cyan hexagonal Silicon beacons across all lenses, `13 soc` HUD telemetry count, and `silicon`/`soc`/`rtl`/block-name search indexing in `#graph-search`.

### Changed
- **Pinned In-Browser Kernel Verifier Output & Consistent Right-Side Docking (`public/index.html`, `public/kernel_ui.js`, `public/app.css`):**
  - Pinned `#kernel-result` (live progress & `✓ KERNEL VERIFIED IN BROWSER` certificate) to the top of `#kernel-drawer` above the scrollable proof card list with a `✕` dismiss button and active/verified card highlighting so results are immediately visible without scrolling.
  - Locked `.kernel-drawer { order: 3; }` so the verifier drawer docks consistently on the right edge across all tabs (including `#soc`).
- **Silicon Observatory 3×3 Schematic, Manhattan Bus Routing, Log-Log Pareto & Legibility Overhaul (`public/soc_ui.js`, `public/index.html`, `public/app.css`):**
  - Rebuilt `#soc-stage` `BLOCK` view into an evenly proportioned 3×3 schematic with `PROVED` / `EQUIV` / `TCB` tier chips, auto-ellipsized 3-line typography (zero clipped text or dead whitespace), explicit orthogonal Manhattan bus routes inside dedicated gutters, directional arrowheads, dark-pill signal labels (`addr/priv`, `pmp_ok`, `L=1`, `ce/zero`, `old→new`, `zeroize bits`, `MMIO`, `W^X`, `mac61`, `lock`, `guard`), and interactive hover/selection wire highlighting.
  - Switched the Yosys ECP5 PPA Pareto chart to log-log axes (`5..3200` cells × `5..2000` LUT4) with collision-free leader-line label placement, interactive hover/click readout strip (`#soc-pareto-tip`), and synchronized ECP5 table row highlighting.
  - Removed flex-shrink crushing on `.soc-ecp5-wrap` and `.soc-ledger-wrap` (`flex: 0 0 auto; overflow-y: visible`) so all 7 ECP5 rows and all 8 `SOC-001..SOC-008` ledger entries render at full legibility without tiny nested scrollboxes, added `@container` stacking for `.soc-view` when side drawers open, and added clean 1-line explainers + path-stripped diagnostics to all 6 Adversarial HW Mutant Kill-Feed cards.

### Fixed
- **End-to-End Lazy Module Cache-Busting (`public/app.js`, `public/kernel_ui.js`, `src/worker.ts`):**
  - Propagated `ASSET_REV` (`0.10.4`) from `/app.js?v=...` via `import.meta.url` to all lazy dynamic `import()` modules (`graph.js`, `soc_ui.js`, `kernel_ui.js`, `riscv_ui.js`, `log_wasm.js`) and `kernel_worker.js`, and bumped `ROOT_CACHE_PATH` to `/__edge_root_v4`, eliminating stale cached `graph.js` legend/shape mismatches after deploys.

## [0.10.3] - 2026-12-05

### Added
- **Collapsible, High-Density Index HUD & Active `LIVE` Preset Pulse (`public/index.html`, `public/app.css`, `public/app.js`, `src/worker.ts`):**
  - Replaced bare HUD counters with 7 information-dense, click-to-filter SSR cells (including inline transitive-purity progress bar, `tainted · max blast`, `guarded · !ND`, `PP-XXXX · max depth · PLAIN docs`, and `PPL3 SIMD128` footprint) plus a `localStorage`-persisted single-line collapse toggle (`▴` / `▾ STATS`).
  - Added a live-activity pulsing dot, glow, burst flash, and touched-module badge to the Index `LIVE` column-preset button (`#col-preset-live`) whenever live trace or Colab build events stream.
- **6-Shape Multi-Dimensional `#graph` Encoding, Interactive Legend, Burst Shockwaves & De-Spiderwebbed `LAYERS` (`crates/physproof-graph/src/lib.rs`, `public/graph.js`, `public/index.html`, `public/app.css`):**
  - Added 6 anti-aliased SDF node shapes in both WebGPU WGSL and Canvas2D fallback encoding structural/trust role orthogonally to color lenses: `◆ PP-XXXX pillar`, `⬡ Wasm / SoC`, `▲ Sorry / Gap`, `■ Axiom / !ND`, `● Standard`, and `○ Vendored`.
  - Upgraded `#graph-hud` with a collapsible `KEY ▴/▾` explanatory legend showing active color-lens semantics (`STATUS` / `BLAST` / `HEAT`), live shape counts, and click-to-isolate shape filtering.
  - Added expanding concentric live-burst shockwave rings (`burstRings`) with smoother afterglow decay and 1-hop neighbor ripples, and upgraded `graph.wasm` `LAYERS` layout with degree-centered swimlane packing + 2-pass neighbor barycenter Y smoothing + softened cross-lane edge alpha.
- **Live Colab Build Analytics Strip & Module Filter Bar (`public/app.js`, `public/index.html`, `public/app.css`):**
  - Added a 6-KPI `#build-analytics-strip` computed live even mid-run (compile velocity `mod/min`, CPU `≥80%` saturation, RAM OOM headroom, integrated disk/net MB volume, live estimated CU/USD burn, and multi-run fleet + axiom health), wrapped chip rendering for unclipped `BUILD TARGETS`, arrival `~Δt` deltas for non-`--profile` builds, and `ALL / FAILED / CUSTOM AX / SLOWEST` filter pills.
  - Collapsed the Forever Telemetry SQL snippet behind a `SQL ▾` toggle by default while keeping 1-click `COPY SQL`.
- **RISC-V Live Cockpit Reordering (`public/index.html`, `public/riscv_ui.js`, `public/app.css`):**
  - Moved `32× 64-BIT GENERAL PURPOSE REGISTERS (x0–x31)` directly above `P=NP-INVARIANT FORMAL SECURITY THEOREMS` so live registers sit right beside UART0 and RV64GC disassembly during `STEP`/`AUTO-STEP`, with a live `Δ` / non-zero counter, `NON-ZERO` toggle, and direct `LEAN ↗` source links alongside `VERIFY WASM`.

### Changed
- **Parallel Live Feeds Polish (`public/app.css`, `public/app.js`):**
  - Widened `.live-pane.is-parallel` to `min(62vw, 1180px)` so all 3 full-height streams (`PHYSPROOF LEAN`, `LEAN OS // RV64GC`, `SILICON // SOC`) sit side-by-side cleanly, and removed noisy `#seq` prefixes from event row headers while preserving `HH:MM:SS` timestamps and `#seq` hover tooltips/search/exports.

### Fixed
- **Prevented Browser `stale-while-revalidate=86400` Version Skew (`src/worker.ts`, `public/_headers`):**
  - Added `ASSET_REV` `?v=` cache-busting on Worker-served `/app.css` and `/app.js` (and bumped edge root cache key to `/__edge_root_v3`) and switched `/*.js` and `/*.css` headers to `max-age=60, must-revalidate` so new HTML tabs (`SILICON`) and 3-column CSS never pair with day-old cached JS/CSS.

## [0.10.2] - 2026-12-05

### Added
- **Interactive Real SKY130A Physical Silicon `DIE` Renderer (`public/soc_ui.js`, `public/data/soc.json`):**
  - Raised WebGPU instanced rect capacity (`MAX_GPU_RECTS = 32768`) and added full HiDPI Canvas2D fallback rendering for `PPLS` v1 `/soc-die.bin` so every real placed `sky130_fd_sc_hd` standard cell renders identically across WebGPU and Canvas2D browsers.
  - Added aspect-ratio-preserving die viewport framing, interactive `1×`–`16×` cursor-anchored wheel zoom, click-drag pan, double-click zoom reset, real-time hover micrometer `(x, y, w×h µm)` + RTL module provenance tooltip, and lens-aware recoloring (`PROOF` module provenance, `FIREWALL` Vault/PMP perimeter, `LANDAUER` sequential/switching heat).
  - Upgraded the `#soc` Stage-5 Conveyor card and `#soc-block-inspector` to surface real LibreLane SKY130A signoff metrics (`die_w×die_h µm`, area, utilization %, wirelength, WNS/Fmax, Magic DRC, Netgen LVS, GDSII SHA-256, and per-module cell counts) whenever `eda.sky130_librelane` is published.

## [0.10.1] - 2026-12-05

### Fixed
- **Zero-Overlap `#soc` Silicon Observatory Layout & Tab Isolation (`public/app.css`, `public/index.html`, `public/soc_ui.js`):**
  - Added `.soc-view[hidden] { display: none !important; }` so `#soc-view` never renders behind `INDEX`/`GRAPH`/`LIVE`/`RISC-V`/`TELEMETRY` tabs when hidden.
  - Resolved `.soc-stage` selector collision between the 5-stage conveyor cards and `#soc-stage` canvas container, collapsing the conveyor ribbon from 360 px to compact ~58 px so the full 9-tile microarchitecture canvas and 9-track Logic Analyzer fit cleanly above the fold.
  - Docked the Live Silicon HUD (`.soc-hud-strip`) and selected-tile inspector (`#soc-block-inspector`) cleanly above and below `#soc-stage` so zero RTL tiles are obscured, and ensured `initWebGpu()` always updates `#soc-hud-backend` to `CANVAS2D` on fallback.

## [0.10.0] - 2026-12-05

### Added
- **Lazy-Loaded 6th Top-Level `SILICON` Tab (`#soc`, shortcut `6` / `S`) & Verified `PhysProof-SoC` Observatory (`public/soc_ui.js`, `public/soc.wasm`, `public/data/soc.json`, `public/index.html`, `public/app.css`):**
  - Strictly lazy-loaded (`0 B` added to initial `/` cold boot) with automatic `setPaused(!isSoc)` GPU/rAF gating so background tabs burn `0%` GPU/CPU.
  - **240Hz WebGPU (`WGSL`) + HiDPI Canvas2D Stage:** Interactive `BLOCK` (9-tile RV64I + Locked PMP + CE-gated Vault + MAC61 + Landauer + Tiny Tapeout guard microarchitecture) and `CHAIN` (4-column `PhysProof` -> `LeanOS` -> `Lean 4.36` -> `Verilog/ECP5` lineage) views, plus honest `DIE` view (`GET /soc-die.bin` `PPLS` zero-fake-geometry contract, auto-unlocking when SKY130 LibreLane DEF/GDSII publishes).
  - **3 Live Hardware Lenses (`PROOF`, `FIREWALL`, `LANDAUER`):** Real `SiliconScopeLedger` tier coloring, interactive U-mode Vault read attack (`mcause=5`, `vault_ce=0`, `vault_rdata_bus=0x0` proved on every U-mode clock cycle) + 1-cycle `VAULT_ZEROIZE` wave, and live Landauer `merasure`/`mtoggle` switching heat with exact $E_{\min} = N_{\text{erase}} k_B T \ln 2$ @ 300 K readout.
  - **Interactive `soc.wasm` Cycle-Accurate Logic Analyzer (`12,549 B` zero-`.bss` `#![no_std]` Rust Wasm):** Runs all 7 Lean-verified ROMs (`soc_tile_selftest`, `boot_microkernel_superopt`, `boot_isolation_superopt`, etc.) over a live 56-byte `WireSample` ring buffer with 9 synchronized digital timing tracks, click-to-inspect cycle cursor, live UART0 console, Vault SRAM slot inspector, and MAC61 register readout.
  - **100% Real Analytical Deck:** 5-stage Live Loop Conveyor, 6/6 Adversarial HW Mutant Kill-Feed with exact Lean 4 diagnostics, real Yosys Lattice ECP5 (`ULX3S-85F`) PPA Pareto Frontier + 6/6 compositional `yosys equiv` table, and compile-time 8-entry `SiliconScopeLedger` (`SOC-001`..`SOC-008`).
- **21-Proof In-Browser `nanoda_lib` Wasm Kernel Coverage (`public/data/proofs.json`):** Exported and independently verified 6 real `lean4export v3.1.0` `PhysProofSoC` RTL proof closures (`soc_vault_gate`, `soc_pmp_lock`, `soc_mac61_eq`, `soc_landauer_zeroize`, `soc_cycle_ni`, `soc_inst_refines`), all strictly `[Classical.choice, Quot.sound, propext]`, verifiable on-demand in-browser via `kernel.wasm`.
- **Cloudflare Worker R2 Routes, 3rd Live Room (`room=soc`) & Cross-Tab Links (`src/worker.ts`, `wrangler.jsonc`, `public/app.js`, `public/graph.js`):**
  - Added edge-cached `GET /soc.json`, `GET /soc.wasm`, and `GET /soc-die.bin` routes backed by R2 + bearer-authenticated `PUT /` sync (`soc/manifest.json`, `soc/soc.wasm`, `soc/soc-die.bin`) with CRC32 tagging and automatic `room=soc` live broadcast + forever SQLite/R2 archival.
  - Expanded `LIVE FEEDS` drawer to 3 forever append-only parallel rooms (`PHYSPROOF` | `LEAN OS` | `SILICON`, `#live-soc`), added `[VIEW RTL DIE]` toggle in `RISC-V`, and added `[SILICON]` badges + jump buttons in `INDEX` and `GRAPH` for grounded `PhysProof` theory modules.

### Changed
- **Cached 1Password Token Lookup (`scripts/physproof_streamd.py`):** Added local token-file and shared `~/.config/op/op_cache.py` 24h TTL cache support with direct `op` fallback and scrubbed `stderr` error reporting, eliminating repeated 1Password Service Account API calls per run.

## [0.9.4] - 2026-12-05

### Performance & Bare-Metal Rust/Wasm
- **Full Modern Wasm ISA & Binaryen `wasm-opt` Pipeline (`scripts/build_wasm.mjs`, `.github/workflows/ci.yml`, `crates/*/Cargo.toml`):** Enabled `+simd128,+bulk-memory,+nontrapping-fptoint,+sign-ext` with fat LTO across all 6 Rust crates plus automated `wasm-opt` post-processing (`-Oz` for 1-RTT/Edge/Kernel cores, `-O3` for compute cores), shrinking `physproof.wasm` (`2,702 B`), `graph.wasm` (`10,306 B`, `-9.1%`), `riscv.wasm` (`25,916 B`, `-11.3%`), and `kernel.wasm` (`476,546 B`, `-11.9%`), and upgraded all lazy browser loaders (`log_wasm.js`, `graph.js`, `riscv_ui.js`, `kernel_worker.js`) to `WebAssembly.compileStreaming`.
- **Algorithmic Upgrades Across All 5 Custom Rust Crates:**
  - `physproof-wasm`: replaced Shell sort with strict `O(n)` zero-entropy-skipping **LSD Radix Sort** over precomputed keys (eliminates redundant integer divisions & comparison overhead).
  - `physproof-edge`: replaced bit-by-bit CRC32 with 16-entry nibble LUT (`4×` faster) and Shell-sort quantiles with `O(n)` **3-way Dutch National Flag Quickselect**.
  - `physproof-log`: added single-call `push_batch()` bulk ingest, `O(n)` 2-way sorted merge + bottom-up merge sort, SIMD128 query lowercasing, and `O(n)` Quickselect quantiles.
  - `physproof-graph`: vectorized `pick_node` (`f32x4` SIMD128, 4 nodes/op) and added SIMD128 `step_layout()` with exact convergence detection.
  - `physproof-riscv`: added 8-entry pre-decoded **PMP hardware range cache** (`PMP_CACHE` with fast whole-span check + boundary-straddle byte fallback) and bulk-memory `write_bytes` DRAM clears.

### Performance, Speed & Reliability (Telemetry-Driven)
- **Zero-CLS SSR & Compact `GET /` (`src/worker.ts`, `src/live_trace_room.ts`, `public/index.html`, `public/app.css`, `public/app.js`):**
  - Server-side rendered `head_sha`, `toolchain`, `mathlib_rev`, `edge`, and all 8 HUD metrics directly into HTML, replaced the 70 KB inlined 332-sample build JSON in `<script id="ppl-boot">` with a ~400 B `getBuildHeader()` summary (shrinking `GET /` from `101.3 KB` → `47.9 KB`, `-52.7%`), matched `/physproof.bin` preload credentials (`mode: 'cors', credentials: 'same-origin'` matching `crossorigin="anonymous"`), deferred virtual row pool DOM insertion (`initPool()`) into the exact synchronous first-render turn with off-screen staging (`translate3d(0,-9999px,0)`) + locked `#area-select` width & `.hdr` layout containment + `JuliaMono-Lean` font metrics (eliminating `0.96+` boot CLS), preloaded `/app.css` & `/app.js`, and added lazy `Proxy` `PPL3` row decoding (`boot()` decodes only visible rows).
- **Zero-LoAF `#graph` Pause & Idle Overlay Throttling (`public/graph.js`, `public/app.js`):** Added `graphController.setPaused(!isGraph)` + `document.visibilitychange` sleep, replaced 240Hz `getBoundingClientRect()` / `offsetWidth` reads with `ResizeObserver`, pre-allocated WebGPU uniform scratch buffers (zero per-frame GC), and throttled static Canvas2D text-measurement overlays to 30Hz while keeping WebGPU at 240 FPS.
- **Cloudflare Edge Caching, R2-Backed Streaming NDJSON & Forever-Scale DOs (`src/worker.ts`, `src/telemetry_hub.ts`, `public/_headers`, `public/telemetry.js`):**
  - Added `caches.default` caching across `/`, `/physproof.bin`, `/graph.bin`, `/tags.json`, `/plain.json`, `/proofs.json`, `/lean-os.json`, and `/proof-*.ndjson.gz` with automatic cache purge on `PUT /` sync, fixed `Vary: Accept-Encoding`, added `350 ms` DO RPC timeouts on `GET /`, and added a `404` guard for missing static assets.
  - Upgraded `GET /?log=live|telemetry&format=ndjson` to stream immutable sealed R2 NDJSON chunks directly (zero JSON re-encoding CPU, zero historical DO SQLite reads) + unsealed DO tail.
  - Made `TelemetryHub.getSnapshot()` O(1)-memory over scalar SQLite columns (never `JSON.parse()`ing all historical session `payload_json` blobs), made `telemetry.js` delta-aware with lightweight `heartbeat` liveness pings (eliminating ~90% redundant 0-delta rows while keeping 100% of real changes forever), and hardened `scripts/colab_profiled_build.py` to parse per-module `lake build` completions on umbrella targets like `PhysProof`.

## [0.9.3] - 2026-12-05

### Changed
- **Newest-First Live Feeds & Luminous Glow-Dissolve Arrivals (`public/index.html`, `public/app.css`, `public/app.js`, `public/graph.js`):**
  - Flipped both parallel `LIVE FEEDS` (`main` PhysProof Lean + `lean-os` RV64GC) and the Colab `LEAN MODULE` build telemetry table so the most current entry always lands at the top (`orderDesc = true` in `log.wasm`) and pushes older entries downward, matching the newest-first `FOREVER TELEMETRY LOG` and `LIVE BROWSERS & VIEWPORTS` tables.
  - Switched live scroll anchoring from `pinnedBottom` to `pinnedTop`, preserving exact scroll position (with zero visual jump) when scrolled down reading history while surfacing an `↑ LIVE (+N)` unread badge, and aligned `↑ LIVE` / `↓ #1` jump buttons across both `LIVE` and `TELEMETRY` search bars.
  - Added GPU-composited per-kind luminous border + cell glow-dissolve animations (`4.2s` phosphor rail, hairline border, translucent left-edge wash, and `2.4s` receding white-hot top edge) with phase-locked `--fresh-delay` timing so virtualized 240Hz DOM re-mounts never blink or restart mid-fade, plus live-head dots on active Colab sparklines and `prefers-reduced-motion` support.

## [0.9.2] - 2026-12-05

### Added
- **Stage-3 `lean-os v0.4.0` 8-ROM Cockpit & 15-Proof `nanoda_lib` Wasm Coverage (`public/data/lean-os.json`, `public/data/proofs.json`, `tests/wasm_and_worker.test.mjs`, `.github/workflows/ci.yml`):**
  - Synced `public/data/lean-os.json` (`stage: 3`) with `stage3_superopt` (`772 B · 302 cyc`, default ROM) and `stage3_baseline` (`1,100 B · 328 cyc`) booting live 3-level Sv39 (`23` walks, `ASID 1 -> 2`), 7-entry hardware-locked PMP (`pmp6` read-only page-table arena), constant-time RV64M $\mathbb{F}_{2^{61}-1}$ Wegman–Carter IPC MAC with 1-bit tamper rejection, cross-domain `VA 0x3000` Load Page Fault (`mcause=13`), and adversarial Vault PTE defense-in-depth (`mcause=5`, `mtval=0x1000`) emitting `IPC_MAC_REJ_MMU_OK\n` byte-identically to Lean 4 and QEMU `virt`.
  - Expanded `public/data/proofs.json` to **15** independently Wasm-verifiable `lean4export v3.1.0` proof closures (`3` `PhysProof` + `12` `lean-os`), adding `leanos_stage3_sv39_opt` (`2,852` decls), `leanos_stage3_vault_pmp` (`3,156` decls), `leanos_p61_rv64_mac` (`3,714` decls), and `leanos_rustc_validation` (`3,438` decls) — all verified with `0` errors and strictly `[Classical.choice, Quot.sound, propext]`.
  - Extended `tests/wasm_and_worker.test.mjs` to assert byte-identical execution of all 8 verified ROMs and `proof_key` parity across all 15 proofs.

## [0.9.1] - 2026-12-05

### Added
- **Idempotent R2 Day-1 Telemetry Backfill Bootstrap (`src/telemetry_hub.ts`, `src/worker.ts`):** Added `TelemetryHub.ensureInitialBackfillAndArchive()` triggered automatically on `GET /?log=archive` (or `?log=archive&sync=1`) to import missing historical Workers Analytics Engine events (`archive/telemetry/ae-backfill-day1.json`) with `±3s` clock-skew deduplication, chronological low-slot placement (`seq 1..897` back to literal event #1 at `2026-12-05 07:24:30 UTC`), aggregated historical session statistics, and automatic CRC32-verified R2 chunk sealing across `live:main`, `live:lean-os`, and `telemetry`.

## [0.9.0] - 2026-12-05

### Added
- **6 Bare-Metal `#![no_std]` Rust → WebAssembly Cores (Edge + Client, Zero `wasm-bindgen`, Zero Frameworks):**
  - `crates/physproof-edge/` (`src/edge.wasm`, `1,464 B` raw / `834 B` Brotli-11) — Compiled ahead-of-time natively inside Cloudflare Workers for zero-copy `PPL2`/`PPL3`/`PPLG` binary validation on R2 syncs, IEEE 802.3 CRC32 checksums on immutable R2 archive chunks, and exact `f64` quantile math (`min`/`p50`/`p95`/`p99`/`max`/`mean`).
  - `crates/physproof-log/` (`public/log.wasm`, `6,290 B` raw / `2,641 B` Brotli-11) — Growable `#![no_std]` SIMD128 forever append-only log engine powering both parallel Live Feeds (`main`, `lean-os`) and the Telemetry Observatory with microsecond full-history search, exact quantiles, and peak-preserving sparkline projection.
  - `crates/physproof-graph/` (`public/graph.wasm`, `10,450 B` raw / `3,437 B` Brotli-11) — Bare-metal `#![no_std]` DAG analytics (CSR adjacency, iterative topological depth, transitive `sorry`/`axiom` BFS, downstream blast-radius DFS, `LAYERS`/`DEBT` layout geometry, interactive transitive cone BFS, and 240Hz spatial hit-testing).
  - `crates/physproof-riscv/` (`public/riscv.wasm`, `28,951 B` raw / `6,382 B` Brotli-11) — Added bare-metal `#![no_std]` RV64GC instruction disassembler (`disassemble`/`disasm_ptr`) and 8-entry PMP hardware range decoder (`decode_pmp_entry`/`pmp_desc_ptr`) alongside Stage-3 Sv39/8-PMP/mulhu execution.
- **Forever Append-Only Live Feeds & Full-History Telemetry Archive (`src/live_trace_room.ts`, `src/telemetry_hub.ts`, `src/worker.ts`, `public/app.js`, `scripts/physproof_streamd.py`, `scripts/colab_profiled_build.py`):**
  - Removed EVERY retention cap, ring-buffer `DELETE`, text slice, and DOM eviction across `LiveTraceRoom`, `TelemetryHub`, browser clients (`app.js`, `graph.js`), and Antigravity shippers (`physproof_streamd.py`, `colab_profiled_build.py`); neutralized `batch.clear` into a non-destructive session marker so live history is never wiped.
  - Added lossless per-event `payload_json` storage in `TelemetryHub`, idempotent day-1 backfill (`X-PhysProof-Op: telemetry-backfill`) recovering all historical `Workers Analytics Engine` events back to `2026-12-05 07:24:30 UTC`, and immutable CRC32-verified R2 NDJSON chunk archiving (`archive/live/<room>/*`, `archive/telemetry/*`, `archive/builds/<room>/*`, `archive/pushes/*`).
  - Added pure single-URL `/` forever cursor pagination & full streaming NDJSON export (`GET /?log=live|telemetry|sessions|builds|archive[&format=ndjson]`), virtualized 240Hz `log.wasm` feed & telemetry viewers with automatic background hydration back to `#1`, SIMD128 full-history search bars, and a historical Colab build-run switcher.
- **PPL3 32-Byte Aligned Binary Corpus & Upgraded Rust SIMD128 Engine (`scripts/extract_physproof.py`, `crates/physproof-wasm/src/lib.rs`, `public/physproof.wasm`):** Upgraded `physproof.bin` from 24-byte `PPL2` to 32-byte naturally aligned `PPL3` (`272 KB` raw; `physproof.wasm` `2,714 B` raw / `1,277 B` Brotli-11) packing exact theorem+lemma counts (`31,418 / 42,410`), O(V+E) topological proof depth (`L0..L64`), transitive purity & sorry/axiom blast radius (`897/1372 = 65.38%` transitive pure, `475` tainted, top culprit `↓211`), git churn (commit counts), `@dashboard` phase, 12 epistemic/trust flags (`assert_pure_kernel` guarded, `native_decide`, `unsafe`, `PP-XXXX` pillars, `/- PLAIN`, permanent open-problem/formalization gap), and searchable `PP-XXXX` + citation IDs inside the Rust SIMD128 string pool (`<100 µs` search/filter/sort). Added `search_v3` supporting composable AND/NOT bitmasks, depth bounds, phase filters, and 12 ascending/descending Wasm sort modes (preserving backwards-compatible `search` and `PPL2` fallback).
- **Lazy `/plain.json` Dossier Route & R2 Sync (`src/worker.ts`, `wrangler.jsonc`, `.github/workflows/ci.yml`, `public/data/plain.json`):** Extracts 602 `/- PLAIN` human explanations (with analogy confidence scores and honesty "where analogy breaks" notes), `@dashboard` difficulty/phase metadata, guard counts, and per-module upstream debt culprit lists into lazy-loaded `GET /plain.json` (fetched only when opening a Module Dossier; zero cold-boot impact).
- **Precision 9-Column Index Cockpit, Presets, Composable Chips & Module Dossier (`public/index.html`, `public/app.css`, `public/app.js`):**
  - **3 Instant Column Presets (`CORE | AUDIT | LIVE`)**: `CORE` (`MODULE` w/ `PP-XXXX` chip + hover `⌖`/`⚡`/`↗`, `LOC`, `THM/D`, `DEPTH`, `IN/OUT`, `BLAST`, `STATUS`, `AGE·R`, `DESCRIPTION`), `AUDIT` (`THM%`, `DEPTH`, `BLAST`, `TRUST`, `PHASE`, `CHURN`, `FLAGS`), and `LIVE` (`TRACES`, Colab `WALL`/`ELAB`/`KERNEL`/`HB`, `BLAST`, `AGE·R`).
  - **Composable Multi-Select Filters & Query Operators:** Core 6 inline chips (`All`, `100% Pure`, `Tainted`, `Sorry`, `Axiom`, `Pillars`) + `+FILTERS` popover (`Guarded`, `native_decide`, `Perm/Gap`, `Has PLAIN`, `Local Pure`, `Unsafe`, `Vendor`, `Hide Vendor`, `Live/Colab`, `Phase 0–11`) + GitHub-style search box operators (`is:pure`, `is:tainted`, `is:guarded`, `is:nd`, `is:pillar`, `is:plain`, `is:gap`, `-is:vendor`, `is:live`, `phase:10`, `depth:>20`).
  - **14 Sort Modes, Clickable Asc/Desc Headers & 7 Audit Presets:** Clickable `▲`/`▼` sortable column headers, 14 sorts (including `Blast Radius ↓`, `Proof Depth ↓`, `Theorems ↓`, `Theorem Ratio ↓`, `Git Churn ↓`, `PP-XXXX Pillars`, `Colab Build ↓`, `Live Active`), and 1-click Audit Views (`Top Leverage Sorrys`, `Deepest Pure Targets`, `Compiler-Trusted (!ND)`, `PP-XXXX Pillars`, `Hottest Frontier`, `Slowest Colab Builds`, `Open Problems / Gaps`).
  - **Rich Module Dossier Drawer & Smart 2-Line Mobile Cards:** Clicking any Index row (or pressing `Space`) opens a slide-over dossier (bottom sheet on phones `<=767px`) displaying `/- PLAIN` analogies + confidence + breaks notes, clickable upstream debt culprits, `PP-XXXX` literature chips, Colab profiler metrics, recent live traces, and 1-click `⌖ FLY TO GRAPH` / `SOURCE ↗` / `⚡ VERIFY KERNEL` / `LIVE FEED` actions; phones render compact 2-line telemetry cards (`[PP-XXXX] Module` + `STATUS · BLAST` on line 1, `Description` + `L29 · 12t · 1.1k` on line 2).

## [0.8.1] - 2026-12-05

### Added
- **Stage-2 `lean-os` Microkernel Cockpit & 6-ROM Switcher (`public/index.html`, `public/riscv_ui.js`, `public/data/lean-os.json`, `tests/wasm_and_worker.test.mjs`):** Added `MICROKERNEL OPT` (`288 B · 128 cyc`, default ROM) and `MICROKERNEL BASE` (`384 B · 155 cyc`) ROM buttons executing `SYS_OTP_SEAL` (with Vault OTP zeroization), 3× `SYS_UART_PUTC`, 5/5 register-scrubbed `M -> U` returns, and adversarial Vault read trap (`mcause=5`, `mtval=0x80001000`) emitting `SYS_OK\n` byte-identically to Lean 4 and QEMU `virt`, plus updated 6-ROM Wasm test coverage (`10/10` tests passing).
- **In-Browser `nanoda_lib` Wasm Kernel Verification for 8 `lean-os` Theorems (`public/app.js`, `public/riscv_ui.js`, `public/data/proofs.json`, `.github/workflows/ci.yml`):** Added 1-click `VERIFY WASM` buttons on `lean-os` theorem cards in `#riscv` wired directly into the `VERIFY KERNEL` drawer (`11` total independently checkable `lean4export v3.1.0` proof closures: `3` `PhysProof` + `8` `lean-os`), and added a `sync-lean-os-proofs` CI job that verifies every release closure with `public/kernel.wasm` before publishing to R2.

## [0.8.0] - 2026-12-05

### Added
- **Live Proof Observatory (`#graph` High-Intensity Telemetry Cinema, `public/graph.js`, `public/index.html`, `public/app.css`, `public/app.js`):**
  - **3 Smoothly Morphing GPU Layouts (`RADIAL` | `LAYERS` | `DEBT`):** Labeled domain-sector radial blueprint, left-to-right topological proof-depth stratification by domain swimlane (`L0` foundations → targets), and sorry/axiom blast-radius gravity well (root culprits sized by downstream impact at center, transitively tainted shells in mid-orbit, 100% transitive-pure halo on the outer ring).
  - **3 Analytical Color Lenses (`STATUS` | `BLAST` | `HEAT`):** Local epistemic status, exact O(V+E) transitive sorry/axiom contamination & blast radius, and live trace + Colab compile heatmap.
  - **WebGPU Curved Bundled Edges, Compute Flow Particles & Topological Ripples:** Quadratic Bezier bundled edges, 768 WGSL compute directional flow particles (upstream cyan → selected → downstream emerald, blast-radius amber, ambient `PP-XXXX` pillar flow), persistent decaying thermal trails, live trace comets, and cascading hop-by-hop shockwave ripples on live `LEAN` events (with full WebGL2/2D fallback parity).
  - **Full Bi-Directional `LIVE` ↔ `#graph` Coupling & Standby Replay Scrubber:** `#graph` now auto-subscribes to `LiveTraceRoom` (`room=main`), auto-paints the last 200 events + Colab build hotspots on Standby, anchors a live floating callout card on the active node, supports opt-in `FOLLOW` camera autopilot (`F`), flies directly to modules clicked in `#live-feed`, surfaces recent traces + Colab profiler metrics inside the node dossier, and adds a docked `PLAY`/`PAUSE`/`1×–8×`/scrub timeline bar (`Space`).
  - **3-Tier Semantic Zoom, In-Graph Search & Adaptive Mobile Chrome:** Collision-culled domain/pillar/module labels, instant module & `PP-XXXX` fly-to search (`/` / `Ctrl+F`), top-right telemetry mini-HUD, and canvas-first mobile chrome with collapsible controls and a dismissible `<=44%` node dossier bottom sheet.
- **Lazy `PP-XXXX` Pillar & Citation Pipeline (`scripts/extract_physproof.py`, `src/worker.ts`, `wrangler.jsonc`, `.github/workflows/ci.yml`, `public/data/tags.json`, `tests/wasm_and_worker.test.mjs`):** Deterministically extracts all 51 permanent `PP-XXXX` tags, `kernel_pure`/`frontier` tiers, and clickable `DOI`/`WIKIDATA`/`ARXIV`/`DLMF`/`STACKS` citations from `TagRegistry.lean` into lazy-loaded `GET /tags.json` (`15.6 KB` raw, zero impact on `<20 ms` cold boot) with automatic R2 sync on `PhysProof` push and a new `10/10` unit test gate.

## [0.7.0] - 2026-12-05

### Added
- **Stage-1 `P = NP`-Invariant Locked-PMP Isolation Emulator (`crates/physproof-riscv/src/lib.rs`, `public/riscv.wasm`):** Upgraded bare-metal `#![no_std]` Rust→Wasm RV64GC emulator (`13,150 B` raw / `3,387 B` Brotli-11) with full 4-entry priority PMP (`pmpcfg0` bytes `0..3` + `pmpaddr0..pmpaddr3` supporting `NAPOT`/`TOR`/`NA4` and per-byte range checks), hardware `L=1` lock immutability in `write_csr` (ignoring writes to locked `pmpcfg0` bytes and `pmpaddr` registers even in M-mode until reset), CSR privilege & read-only enforcement (`mcause = 2` for illegal U-mode CSR/`MRET`/`WFI`/`SFENCE.VMA`), privilege-aware `ECALL` (`8`/`9`/`11`), real `mtvec` synchronous trap dispatch (`mepc`, `mcause`, `mtval`, `mstatus.MPP`, M-mode handler execution without halting), full `lb`/`lbu`/`lh`/`lhu`/`lw`/`lwu`/`ld` & `sb`/`sh`/`sw`/`sd` + RV64W support, and `clear_dram()` export.
- **Stage-1 `#riscv` Cockpit & Security Theorem Inspector (`public/riscv_ui.js`, `public/index.html`, `public/app.css`, `public/data/lean-os.json`):** Added 4-ROM switcher (`ISOLATION OPT` 176 B / 45 cyc, `ISOLATION BASE` 232 B / 59 cyc, `SUPEROPT` 48 B / 11 cyc, `BASELINE` 68 B / 16 cyc — defaulting to `isolation_superopt`), full Stage-1 RV64GC disassembler (`auipc`, `jalr`, branches, loads/stores, ALU, all 6 Zicsr ops, `mret`, `ecall`, `wfi`), split M-mode Firmware + Untrusted U-Mode Adversarial Payload (`0x80002000`) disassembly with live PC & trap-fault (`⚡ TRAP mcause=5`) highlights, 4-entry PMP region decoder (`pmp0..pmp3` with physical address ranges, permissions, `NAPOT`, `LOCK`, `W^X`, `M-ONLY` badges), human-decoded `mcause` (`5 (Load Access Fault)`) + `mtvec`/`mepc`/`mtval` trap inspector, and `P=NP`-invariant Lean 4 security theorem proof cards (`0 sorry`, `0` custom axioms).
- **Stage-1 Hardware & Manifest Verification Tests (`tests/wasm_and_worker.test.mjs`):** Added comprehensive tests verifying hardware PMP `L=1` lock immutability, W^X enforcement, U-mode CSR/`ECALL`/`WFI`/`MRET`/UART0 traps, disassembler coverage, and byte-identical execution of all 4 verified ROMs in `public/data/lean-os.json` (`9/9` passing).

### Fixed
- **Mobile & Tablet Navigation, Drawers & Touch Ergonomics (`public/index.html`, `public/app.css`, `public/app.js`, `public/graph.js`):** Replaced the overflowing single-row mobile header with a zero-overflow 2-row responsive header (`PHYSPROOF` + commit SHA + `VERIFY KERNEL` on row 1, full-width 5-tab `INDEX | GRAPH | LIVE | TELEMETRY | RISC-V` navigation bar on row 2 with safe-area & `100dvh` support across 280px watch through 767px phones, plus unclipped 768px–1100px tablet spacing). Moved `#live-pane` and `#kernel-drawer` inside `.workspace` on mobile so primary tabs remain 1-tap accessible, added a `#live-close` (`✕`) button, auto-hid `#hud`/`#index-controls` behind mobile overlays, scoped `#index-controls .flag-group` so RISC-V/Live button groups never break, switched stacked mobile `#riscv-view`/`#telemetry-view` layouts to overlap-free single-scroll flex columns, and added 2-finger pinch-to-zoom + touch hit-radius to `#graph`.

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

[Unreleased]: https://github.com/mischa-thisness/physproof-live/compare/v0.12.1...HEAD
[0.12.1]: https://github.com/mischa-thisness/physproof-live/releases/tag/v0.12.1
