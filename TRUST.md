# Trust Surface & Verification Contract (`physproof-live`)

> **Schema:** `TRUST-SCHEMA-v1` · **Repo:** `mischa-thisness/physproof-live` · **Layer:** Layers 5 & 7 (Independent Browser Kernel Verifier, Bare-Metal Rust Wasm Observatory, Source Proxy & Remote MCP/WebMCP Edge) · **Status:** `ACTIVE` · **License:** `MIT`

**PhysProof Live** (`https://physproof.thisness.us/`) is the single-URL observability, independent browser verification, and AI-agent interoperability surface for the PhysProof stack. It has **zero authority to alter any Lean 4 kernel verdict**; every theorem displayed or verified here is independently re-checkable in the user's browser via unmodified upstream `ammkrn/nanoda_lib 0.4.33` compiled to WebAssembly (`public/kernel.wasm`).

---

## 1. Tier A — Constitutional Monotonic Safety Ratchets (Human-Ratified)

Automation (`--stamp-trust`) **never** edits or relaxes this block. Enforced offline by `npm run verify` (`build:wasm`, `tsc --noEmit`, unit tests, `Gate 15 --self-test`, and `privacy_scan.py`).

<!-- BEGIN TRUST-RATCHETS -->
| Ratchet Key | Op | Bound | Enforcing Gate |
| :--- | :---: | :---: | :--- |
| `forbidden_escape_hatches` | `==` | `0` | `scripts/check_lean_hygiene.py --self-test` + `meta.json` `trust_surface` |
| `verified_closures` | `>=` | `85` | `public/data/proofs.json` + `Gate 15` parity verifier |
| `wasm_cores` | `==` | `30` | `scripts/build_wasm.mjs` (13 `#![no_std]` crates incl. lazy `quality.wasm` + `kernel.wasm` + `soc.wasm` + lazy `noetheron.wasm` + lazy `lab_noise.wasm`, `lab_regime.wasm`, `lab_sixj.wasm`, `lab_foam.wasm`, `lab_sprinkle.wasm`, `lab_posets.wasm`, `lab_antiparticles.wasm`, `lab_influence.wasm`, `lab_order.wasm`, `lab_law.wasm`, `lab_which.wasm`, `lab_tent.wasm`, `lab_doors.wasm`, `lab_cliff.wasm` & `lab_break.wasm`, which check no proof) |
| `allowlisted_source_repos` | `==` | `17` | `src/source_registry.ts` (`SOURCE_REPO_SPECS`) + `public/lean_viewer.js` (`REPO_META`) |
| `mcp_tools` | `==` | `24` | `src/agent_interop.ts` == `public/webmcp.js` automated parity test |
| `mcp_resources` | `==` | `21` | `src/agent_interop.ts` resource registry (`+6` URI templates, `5` prompts, `completions/complete`) |
| `privacy_scan_findings` | `==` | `0` | `scripts/privacy_scan.py` (zero PII, zero surnames, zero emails, zero local paths, zero secrets) |
| `cold_boot_inline_scripts` | `==` | `0` | Strict CSP (`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'`) |
<!-- END TRUST-RATCHETS -->

---

## 2. Tier B — Machine-Stamped Inventory Pins

<!-- BEGIN TRUST-PINS -->
| Pin Key | Value | Primary Source |
| :--- | :--- | :--- |
| `pinned_sha` | `f393e846fb36b9df1fb089e802eb68a3528260b0` | `physproof-live` `HEAD` |
| `nanoda_lib_version` | `0.4.33` | `public/kernel.wasm` (`ammkrn/nanoda_lib`) |
| `wasm_cores` | `30` | `physproof`, `edge`, `ui`, `log`, `graph`, `riscv`, `soc`, `control`, `tips`, `kernel`, `stage0_lrat`, `metal-smt`, `metal-trace`, `quality`, `noetheron`, `lab_noise`, `lab_regime`, `lab_sixj`, `lab_foam`, `lab_sprinkle`, `lab_posets`, `lab_antiparticles`, `lab_influence`, `lab_order`, `lab_law`, `lab_which`, `lab_tent`, `lab_doors`, `lab_cliff`, `lab_break` |
| `allowlisted_source_repos` | `17` | `src/source_registry.ts` (`SOURCE_REPO_SPECS`) |
| `verified_closures` | `143` | `public/data/proofs.json` (`106` `PhysProof` + `46` `system`) |
| `mcp_tools` | `24` | `src/agent_interop.ts` & `public/webmcp.js` |
| `mcp_resources` | `21` | `src/agent_interop.ts` (`+6` URI templates, `5` prompts, `completions/complete`) |
| `docs_indexed` | `207` | `public/docs_data.js` (`100%` of 4-repo `docs/**/*.md` + `4` root `TRUST.md` + `NOTICE.md`) |
| `glossary_terms` | `222` | `public/glossary_data.js` (`10` domain categories, `6` direct trails, acyclic DAG) |
| `app_js_cap_bytes` | `132000` | `tests/size_limits.test.mjs` |
| `app_css_cap_bytes` | `145000` | `tests/size_limits.test.mjs` |
| `tips_wasm_cap_bytes` | `640000` | `tests/size_limits.test.mjs` |
| `glossary_match_br11_cap_bytes` | `8000` | `CNL-20261215-64E6` (amended `v0.19.41` for `222`-term generated matcher; strictly lazy `+0 B` cold boot) |
<!-- END TRUST-PINS -->

---

## 3. Four-Stratum Observatory Trust Boundary

| Stratum | Component | Guarantee | Enforcement Gate |
| :--- | :--- | :--- | :--- |
| **Stratum 0 — Independent Browser Verifier** | `public/kernel.wasm` (`ammkrn/nanoda_lib v0.4.33`, pre-flight hardened) in isolated Web Worker (`public/kernel_worker.js`) + `con-ron --verified` Arena parity | Typechecks raw `lean4export 3.1.0` NDJSON proof closures client-side on the visitor's CPU; pre-flight guards fail closed on `lean4#17202`, `nanoda_lib#94`–`#96`, `#100`–`#102` (returning `ok: false` JSON without Wasm abort), rejects ill-typed proofs, unauthorized/forged axioms, and pure-`CIC_0` violations (zero `propext`/`Classical.choice`/`Quot.sound`/`Quot`/`opaque`). A file counts as a proof only if its report says `proves_target`: it proves a theorem of the listed name, assumes only Lean's three axioms, and defines the `26` names that `nanoda_lib` knows by heart (`Nat.add`, `String`, …) as Lean `v4.37.0` does. Not checked here: whether the statement and the file's other definitions are those of the library. The drawer shows the statement that was proved | `tests/wasm_and_worker.test.mjs` + `tests/kernel_axiom_soundness.test.mjs` (`7/7` exploit fixtures) + `tests/proof_files.test.mjs` (forged arithmetic) + `public/data/epistemic_manifest.json` (`in-toto v1.2` / `SLSA v1.2`) |
| **Stratum 1 — Bare-Metal Rust Wasm Cores** | `30` Wasm cores (`physproof.wasm`, `edge.wasm`, `ui.wasm`, `log.wasm`, `graph.wasm`, `riscv.wasm`, `soc.wasm`, `control.wasm`, `tips.wasm`, `kernel.wasm`, `stage0_lrat.wasm`, `metal-smt.wasm`, `metal-trace.wasm`, lazy `quality.wasm`, lazy `noetheron.wasm`, and fifteen lazy cores of single lab pages, none of which checks a proof: `lab_noise.wasm`, `lab_regime.wasm`, `lab_sixj.wasm`, `lab_foam.wasm`, `lab_sprinkle.wasm`, `lab_posets.wasm`, `lab_antiparticles.wasm`, `lab_influence.wasm`, `lab_order.wasm`, `lab_law.wasm`, `lab_which.wasm`, `lab_tent.wasm`, `lab_doors.wasm`, `lab_cliff.wasm`, `lab_break.wasm`) | Zero-glue `#![no_std]` compute, deterministic `PPL3`/`PPLG`/`PPLE v1` binary parsing & CRC32 validation, `#soc` commercial bare-metal `metal-smt`/`metal-trace` verifiers pinned to `physproof-system/metal/tcb/stage0-lrat-check`, `#quality` off-kernel reference physics solvers & LQAS/Ville math (`kernel_authority == 0`), and compile-time monotonic `KIND_OFFSETS` lookup in `tips.wasm`; JS stays a thin DOM/WebSocket/WebGPU/Worker shim | `npm run build:wasm` + `npm test` |
| **Stratum 2 — Hardened Proxy, Attestation & Forever Logs** | `GET /?src=` (`src/source_registry.ts` + `src/worker.ts`), Ed25519 `PPLE v1` (`scripts/engine_attest.mjs`), `LiveTraceRoom` & `TelemetryHub` DO SQLite + CRC32 R2 NDJSON | Strictly allowlisted to `17` public repos (incl. single-SHA-locked external benchmark `openai/math @ 25d68c07` with `strictPinnedRefsOnly: true`); `SENSITIVE_SRC_DENY_RE` blocks dot-paths (`.agents/`, `.github/`, `.env*`), build/Worker configs (`wrangler.*`, `worker-configuration.d.ts`, `package*.json`, `tsconfig*.json`, `credits.json`), and secret/key files across all SHAs; non-pinned `sha` requires 40-hex commit (`<= 2` probes); `.ts/.mjs/.js/.css/.wgsl` restricted strictly to first-party repos; unconditional `application/json; charset=utf-8` + `X-Content-Type-Options: nosniff`; forever append-only logs (`0` ring-buffer caps, `0` `DELETE FROM`, `0` truncation); `ENGINE_ATTEST_PUBKEY` WebCrypto Ed25519 verification | Negative-control CSP/deny-list unit suite + `edge.wasm::validate_pple` + `engine_attest` tests |
| **Stratum 3 — Strict CSP, Cold Boot & Privacy Hygiene** | Pure single-URL `/`, `#000000` OLED Reading Sanctuary, `0 Hz` animation policy, offline `Gate 15 --self-test`, `privacy_scan.py` | Zero frameworks, zero inline scripts/styles, `0` `innerHTML`, `0` `.style.` mutations in lazy drawers, `< 20 ms` cold boot, explicit `LIVE R2` vs `STATIC FALLBACK` provenance on the `TRUST.md` HUD, and no personal data or keys in the files of the repository (`0` findings; this is about the files, not about visitors) | `npm run verify` (`Gate 15 --self-test` + `scripts/privacy_scan.py`) |

---

## 4. Security & Provenance Guarantees (`GET /?src=` & Remote MCP)

- **Zero Open-Proxy SSRF / Zero CSP-Gadget Escalation:** `handleSourceQuery` (`src/worker.ts`) fetches exclusively from `raw.githubusercontent.com` over the `17`-repo allowlist (with `strictPinnedRefsOnly: true` on external benchmark `openai/math` blocking `main`/`master` and arbitrary fork-PR commit SHAs), applies `SENSITIVE_SRC_DENY_RE` before any upstream request, caps non-pinned commit refs to lowercase 40-hex SHAs (`<= 2` upstream probes), and unconditionally emits `Content-Type: application/json; charset=utf-8` and `X-Content-Type-Options: nosniff` regardless of caller `Accept` headers.
- **Single-Source Agent Parity & Read-Only Public Surface:** Remote MCP (`https://mcp.physproof.thisness.us/`, `MCP-Protocol-Version: 2025-11-25`, `src/agent_interop.ts`) and Browser WebMCP (`navigator.modelContext`, `public/webmcp.js`) import the same zero-DOM pure-ESM modules (`public/glossary_data.js`, `public/docs_data.js`) and expose identical read-only tool surfaces (`24/24` tools, `21` static resources, `6` URI templates, `5` guided prompts, `completions/complete`, `17/17` allowlisted source repos, `32 KiB` POST body cap, batch `<= 8` cap, zero authentication required). All newly opened root GET endpoints (`/epistemic-manifest.json`, `/ro-crate-metadata.json`, `/datasets.json`, `/rlvr-dossiers.jsonl`, `/metal-status.json`, `/forge-status.json`, `/bench-v1.json`, `/engine.json` [CRC32-verified `PPLE v1` edge decode preserving hard Class A vs. Class C separation], `/phase2-controllers.json`, `/grad-frontier.json`, `/citation-lock.json`, `/tours.json`, `/noetheron-fixtures.json`, `/changes.json`, `/feed.xml`, `/CITATION.cff`, `/formalization.yaml`, `/.well-known/graph`) are strictly read-only, open-CORS, edge-cached, and classified in bare-metal `src/edge.wasm::classify_actor`.
- **Live vs Fallback Honesty:** Whenever `md_viewer.js` renders any repository `TRUST.md`, the Contract-vs-Reality HUD explicitly badges whether live metrics came from **`SOURCE: LIVE R2 @ <sha7>`** or **`SOURCE: STATIC FALLBACK @ <sha7>`**, preventing stale fallback snapshots from masquerading as live R2 state.
