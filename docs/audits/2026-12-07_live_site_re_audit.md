# PhysProof Live (`v0.14.1` → `v0.14.2`) — Full Re-Audit: Performance, Bare-Metal Wasm, Usability, Redundancy & Rollovers

**Audited Live:** `https://physproof.thisness.us/` · **Date:** `2026-12-07` (`22:00–22:21 UTC`)  
**Commits Audited:** `001f0b8` (`v0.14.1` static + live) through `dfe0bd3` (`v0.14.2` Track 5B live)  
**Scope:** Live Telemetry & Cloudflare Observability (last 90 min / 10 deploys) · Bare-Metal Rust Wasm vs. JavaScript · Multi-Viewport Cutoffs & Scaling (`1440×900`, `1280×800`, `1024×768`, `390×844`) · Cross-View Widget Redundancy · Exhaustive `tips.wasm` Rollover Coverage

---

## Executive Verdict

Your `v0.13.12`/`v0.13.13` infrastructure hardening **held completely firm** across 10 rapid deploys (`2,152` Worker invocations: **0 exceptions**, **0 HTTP `5xx`**, **0% R2 errors**, `37` R2 gets for `206,735`-event export, `1.35 KB` `boot.build`, **0 browser console errors**).

However, the rapid feature expansion (`#journal`, `#control` Track 5A/5B, AI Agent Telemetry, Remote MCP/Agent Hub) introduced **five concrete, high-leverage gaps**:

1. **JavaScript Weight & Cold-Boot Creep (Violating the Raw-Wasm Ethos):** Total browser JS reached **813.7 KB raw (181.1 KB Br-11, 21,062 LOC)** vs. **79.1 KB** of non-kernel/non-prose Rust Wasm. `public/app.js` (**312.9 KB** cold-boot, **115.8×** larger than inlined `physproof.wasm`) still bundles **190.4 KB (60.9%)** of hidden lazy views (`#live`, `#telemetry`, Module Dossier); `public/index.html` grew `+20.6 KB` (`GET /` `75.0 KB → 94.7 KB`); `riscv_ui.js` duplicates two functions *already exported by `riscv.wasm`*; `soc_ui.js` allocates 1,024 objects + 5,120 BigInts/step; `control_ui.js` rebuilds DOM at 240Hz; `journal.js` (39.8 KB) has **0 B Wasm**; and `src/actor_classify.ts` runs **~50 sequential V8 RegExps on every edge request**.
2. **Telemetry Integrity & Security Bug (P0):** An active Amsterdam vulnerability scanner (`Go-http-client`, `<redacted-scanner-id>`) probing 37 paths (`/.ssh/id_rsa`, `/.env`, `/phpinfo.php`, `/zzcanary-*.php`, `/terraform.tfstate`) in 1 second was classified as **`MCP (Go-http-client) [mcp-client]` (AI Agent)** and written straight into `TelemetryHub` DO SQLite (`rows_written` jumped `4 → 59` in `v0.14.0`) because `maybeRecordEdgeAgent()` runs *before* route/404 validation and dedupes per path.
3. **Exact Widget Redundancy (`#telemetry` ↔ `#journal` & `#control`):** Your memory was 100% right — `#telemetry` (`#tel-epistemic-history`) mounts the **exact same 2-panel SVG Longitudinal Epistemic Health Curves** from `#journal`, forcing `#telemetry` to lazy-download all 39.8 KB of `journal.js`. Inside `#telemetry`, Agent/Bot cohort buttons and counts repeat **4× in 250 px**. And `#control` spawns a **second independent `kernel.wasm` (476 KB) Web Worker** unsynced with `VERIFY KERNEL`.
4. **Rollover (`tips.wasm`) Breakages & Huge Coverage Gaps:** Three `<section>` IDs in `#journal` (`journal-eb-matrix`, `journal-history`, `journal-threads`) **hijack every child rollover** inside them; **11 existing `tips.wasm` keys silently broke** when `#telemetry` columns and `#graph` legend labels were renamed; **`#control`, `#agents-pop`, `#tel-agent-radar`, `#stack-pop` rows, and `#mod-dossier` 3-Zone KPIs have 0 rich `tips.wasm` entries** (while 25+ untipped headers/HUD cells still display `cursor: help`); wide bars teleport tooltips 800 px left; and post-click native OS tooltips leak.
5. **Broken `#control` Hash Route + Multi-Viewport Cutoffs:** `public/app.js:7540,7979` routes `location.hash === '#control'` to `switchView('journal')`! Live 4-viewport testing caught `#control`'s 5-cell HUD clipping values at `1280×800` and `1024×768`, `#soc`'s legend colliding with its subtitle at `390×844` / narrowed `1024×768`, and `#control` Canvas2D `PASSIVE u=0` colliding with `saddle x=-1` at `390×844`.

---

## 1. Live Performance, Reliability & Telemetry Re-Audit (`v0.13.13` → `v0.14.2`)

### 1.1 Cloudflare Workers Observability (Last 90 Min · 10 Deploys · `2,152` Invocations)

| Metric | `v0.13.13` (`aab4d8ee`) | `v0.14.0` (`d0a49342`) | `v0.14.1` (`1162874e`) | Status |
|---|---:|---:|---:|---|
| Total Invocations (`ok` / non-`ok`) | `176` (`166` / `10` client aborts) | `429` (`419` / `10`) | `595` (`578` / `17`) | Healthy (`0` runtime failures) |
| Worker Exceptions / HTTP `5xx` | `0` / `0` | `0` / `0` | `0` / `0` | **100% Clean** |
| HTTP `4xx` / Error Spans | `0` / `0` | `7` / `4` (404 scanner probes) | `0` / `0` | Scanner logged as MCP agent (see P0-1) |
| R2 `GetObject` / `PutObject` Error Rate | `0%` | `0%` | `0%` | **100% Clean** (`builds/lean-os-latest.json` gone) |
| `LiveTraceRoom` CPU avg / p95 (`ms`) | `5.21` / `18` | `3.95` / `14` | **`3.66` / `11`** | Improved / steady |
| `TelemetryHub` CPU avg / p95 (`ms`) | `4.18` / `26` | `3.47` / `14` | `5.81` / `33` | Hot-path writes `1–2` `rows_read`; `getSnapshot()` reads `300` events + `136` sessions |
| `live:main` R2 Archive Compaction | `20` rollups + `17` tail = `37` gets | `37` gets | **`37` gets** (`206,735` events) | Held firm (`-91.1%` vs `417`) |

### 1.2 Live HTTP, Payload & Telemetry Findings

| Check | Live Measurement (`v0.14.1`) | Finding |
|---|---|---|
| `GET /` (`Accept: text/html`) | **`94,685 B` raw** (`24,129 B` gzip), `CF-Cache-Status: HIT`, `Vary: Accept, Accept-Encoding`, full strict CSP, `0` `__CF$cv$params` | **`+19.6 KB` regression** vs `75,043 B` (`v0.13.12`) due to `index.html` growing `65.0 → 85.6 KB` (`#journal`, `#control`, Radar, `#agents-pop` all baked into initial HTML). `#ppl-boot` held at `8,886 B` (`build: 1,352 B`). |
| `GET /` (`Accept: text/markdown` / `json`) | `200`, `4,282 B` Markdown, `Vary: Accept, Accept-Encoding`, `s-maxage=15` | Works cleanly; cache key respects `Vary`. |
| `GET /soc.wasm?v=0.14.1` | `200`, `479.6 ms`, `max-age=300`, `CF-Cache-Status: null` | **Missed 24h static asset cache** because `/soc.wasm` is in `wrangler.jsonc` `run_worker_first` (`handleSocWasm`) instead of serving with `max-age=86400` + edge cache. |
| **P0 Scanner-as-MCP-Agent Bug** | `<redacted-scanner-id>`: **37 `agent_req` events in 1 sec** (`/.ssh/id_rsa`, `/.env`, `/phpinfo.php`, `/zzcanary-*.php`, `/terraform.tfstate`) tagged **`MCP (Go-http-client) [mcp-client]`** | `maybeRecordEdgeAgent()` in `src/worker.ts` fires before route resolution / 404 check, classifies any `mcp.` host or probe as `mcp-client`, and dedupes per path — allowing any 404 scanner to pollute AI Agent telemetry and amplify DO SQLite writes! |
| **Live Cohort Partition (`134` sessions)** | `human: 35` (TTFB p50 `90.9 ms`, Boot `33.3 ms`, H3 `88.6%`, WebGPU `54.3%`, LoAF p50 `1`) · `agent: 54` (TTFB `40.7 ms`, Boot `18.0 ms`) · `bot: 45` (TTFB `198.6 ms`, WebGPU `2.2%`) | Note: Antigravity-driven browser sessions on `1280×800` / `3840×2160` are now cleanly separated into `agent` (`Antigravity / Google`), which is great for telemetry purity; however, stale open tab `Session C` (open 7.8h on pre-`0.13.12` `telemetry.js`) still emitted `395` `vitals` (`loaf=22,503`). |
| **Post-`v0.13.13` Real-Session CLS** | Several desktop sessions still logged **`CLS = 0.188–0.902`** (e.g., `Session A` Chrome `2047×1162`: `CLS = 0.6452`, `LoAFs = 1`!) | Switching views (`#journal`, `#control`, `#telemetry`) or async height expansion inside `#journal` / `#control` / `#tel-agent-radar` is still generating layout shifts outside `500 ms` of click input. |

---

## 2. Bare-Metal Rust Wasm vs. JavaScript Audit

### 2.1 Byte & LOC Reality Check (`v0.14.1`, `001f0b8`)

- **Browser JS (`public/*.js`):** **`813,668 B` raw (`181,124 B` Br-11) · `21,062` LOC**
  - **Cold-Boot JS:** `app.js` (`312,856 B` / `64,503 B` Br-11) + post-paint `telemetry.js` (`17,161 B`) = **`330.0 KB` raw** — **`115.8×` larger** than inlined `physproof.wasm` (`2,702 B`)!
  - **60.9% of `app.js` (`190.4 KB` / `4,744` LOC) is off-screen lazy views** (`#live` `99.8 KB`, `#telemetry` `49.9 KB`, Module Dossier `40.8 KB`) parsed eagerly on `/` cold boot.
- **Browser Wasm (`public/*.wasm`):** `672,789 B` raw (`204,302 B` Br-11) across 8 binaries, of which `476.5 KB` is `kernel.wasm` (`nanoda_lib`) and `117.2 KB` is `tips.wasm` (129 KB static prose in `catalog.rs`) — leaving just **`79.1 KB` raw (`25.6 KB` Br-11)** of non-kernel compute Wasm.
- **Edge Worker (`src/*.ts` vs `edge.wasm`):** **`291,656 B` TS (`7,650` LOC)** vs **`2,527 B` `edge.wasm`** (`edge.wasm` only has 4 call sites!).

| File | Raw B (Br-11) | Load | Wasm Companion | Biggest Non-Irreducible JS/TS Offenders |
|---|---:|---|---|---|
| [app.js](../../public/app.js) | 312,856 (64.5 KB) | **COLD BOOT** | `physproof.wasm` (2.7 KB) | **190.4 KB off-screen views** (`L1430–2337`, `L2788–6623`); `renderHudMicroViz` 6 histograms + 3 JS sorts over data already in `BIN_PTR` (`L2407–2641`); eager 1,425-object PPL3 JS decoding (`L7733–7961`); `parseSearchQuery` & `sortMode 12/13` (`L1102–1411`); duplicate `classifyEventFallback` (`L2838–2915`), noise folding (`L3386–3516`), Colab numeric integration (`L5104–5179`), duplicate actor regexes (`L5480–5515`), 10× JS `tally()` loops (`L6173–6232`). |
| [graph.js](../../public/graph.js) | 196,397 (42.2 KB) | Lazy (`#graph`) | `graph.wasm` (16.9 KB; 15.8 KB under 32 KB test cap) | *(25.0 KB is GPU WGSL shaders — keep!)* **165 LOC dead JS fallbacks** (`L1464–1558`, `L2174–2212`, `L2756–2768`, `L4589–4604`); re-parses PPLG v2 already parsed in `graph.wasm` (`L999–1102`); packs `extMetaF32`/`metricsF32`/`nodeRadii`/`stateF32`/`particleBufRaw` in JS instead of direct Wasm→WebGPU `writeBuffer`; `rebuildDeltaConstellation` uses O(V) `q.shift()` BFS (`L1812–1894`); O(N²) JS label collision packing (`L3927–4490`). |
| [soc_ui.js](../../public/soc_ui.js) | 113,891 (25.9 KB) | Lazy (`#soc`) | `soc.wasm` (16.6 KB, external) | **`readWireRing()` (`L759–798`) allocates 1,024 JS objects + 5,120 BigInts per step!** Unpacks 5,692 SKY130 cells (`parsePplsBinary`) into JS objects & linearly scans all 5,692 on every `pointermove` (`L2636–2650`); Pareto O(N²) label collision & polyline `Math.hypot` sampling in JS. |
| [riscv_ui.js](../../public/riscv_ui.js) | 47,320 (10.9 KB) | Lazy (`#os`) | `riscv.wasm` (25.9 KB) | **`decodePmpEntry` (`L223–276`) & `disassembleRv64` (`L70–187`) duplicate exports ALREADY compiled in `riscv.wasm`!** 32× BigInt register diffing per step (`L750–805`). |
| [journal.js](../../public/journal.js) | 39,828 (10.3 KB) | Lazy (`#journal` + `#telemetry`!) | **NONE (0 B)** | **100% pure JS:** `computeLiveEbMatrix` (`L96–157`), `renderHistoryCurves` normalization & polylines (`L164–365`), `4×5` matrix layout & quadratic Bezier migration vectors (`L520–745`). |
| [control_ui.js](../../public/control_ui.js) | 35,975 (9.1 KB) | Lazy (`#control`) | `control.wasm` (3.1 KB; 62.4 KB headroom!) | Duplicates Duffing/HO contour equations (`L517–582`); scans/projects 6,000+ samples/frame in JS (`L637–818`); **destroys & recreates all 5 `<tr>` DOM nodes (`replaceChildren`) at 240Hz (`L841–885`)**; spawns duplicate `kernel_worker.js`. |
| [tooltips.js](../../public/tooltips.js) | 18,663 (4.6 KB) | Lazy (1st hover) | `tips.wasm` (117.2 KB) | **Gold-standard thin shim (~85% irreducible).** Move `LIVE_FOOTNOTE_IDS` / `href` routing to table/Wasm (~2–3 KB trim). |
| [log_wasm.js](../../public/log_wasm.js) | 7,310 (2.0 KB) | Lazy | `log.wasm` (13.9 KB) | Move JS `seqSet` dedup into `log.wasm`; use `TextEncoder.encodeInto()` straight into `scratch_ptr()`. |
| [actor_classify.ts](../../src/actor_classify.ts) + [worker.ts](../../src/worker.ts) | 104.7 KB TS | **EVERY EDGE REQ** | `edge.wasm` (2.5 KB) | **~50 sequential V8 RegExps per edge hit** + re-run on all sessions in `TelemetryHub.getSnapshot()` + **40 JS `Map`+sort passes** (`telemetry_hub.ts:1588–1637`); `ssrInjectHeaderMetrics` (`worker.ts:584–651`) runs **21 sequential `.replace()` copies over 85.6 KB HTML** (`~1.8 MB` transient string churn); `bytesToBase64` O(N²) concat (`L221–225`). |

### 2.2 Honest Minimal-JS Floor & Ranked Migration Roadmap

Because browsers and Cloudflare Workers expose DOM, WebGPU, Canvas2D text, WebSocket, Fetch, and DO SQLite strictly through WebIDL/JS host APIs (and `wasm-bindgen`/`workers-rs` would *inflate* binary size and cold boot), the optimal "closest-to-the-metal" architecture is **hand-rolled `#![no_std]` SIMD128 Rust Wasm cores + ultra-thin `tooltips.js`-grade JS binding shims**:

- **Cold-Boot Browser JS (`app.js`):** **`312.9 KB` → `~65–80 KB` raw (`-74%` to `-79%`, `~15–18 KB` Br-11)** by splitting lazy views (`dossier_ui.js`, `live_ui.js`, `telemetry_ui.js`) + moving `#index` HUD histograms, search query parsing, radix sort modes `12/13`, and lazy row decoding into `physproof.wasm` (`~5.2 KB`).
- **Total Browser JS (excl. 27 KB GPU WGSL):** **`786.7 KB` → `~490–530 KB` raw (`-33%` to `-38%`)** with **0%** CPU compute, math, fallback duplication, or per-frame GC allocation remaining in JS:
  - **Tier 1 (Immediate High ROI):**
    1. Split `app.js` off-screen views (`-190 KB` cold-boot JS) + move `#index` HUD/search/sort into `physproof.wasm` (`-18 KB` JS, `+2.5 KB` Wasm).
    2. Port `src/actor_classify.ts` (50 RegExps) → SIMD128 `#![no_std]` matcher in `edge.wasm` (`-13.5 KB` TS/JS, `+3.5 KB` Wasm, `<2 µs`/req).
    3. Delete 165 LOC dead fallbacks in `graph.js` + move GPU instance packing (`extMetaF32`, `radii`, `particles`), `rebuildDeltaConstellation`, `compute_silicon_cone`, AABB framing & label collision culling into `graph.wasm` (`-42 KB` JS, `+6–8 KB` Wasm).
    4. Move `#live` folding/prefix-heights + Colab sample integration + `seqSet` dedup into `log.wasm` (`-16 KB` JS, `+3 KB` Wasm).
    5. Move `journal.js` `E×B` matrix aggregation, Bezier migration vectors & history curve polylines into `chronicle.wasm` / `physproof.wasm` (`-14 KB` JS, `+4–5 KB` Wasm).
  - **Tier 2 (Zero-Alloc 240Hz Polish):**
    6. Wire existing `riscv.wasm::decode_pmp_entry` & `disassemble` in `riscv_ui.js` (`-9 KB` JS, `+0.3 KB` Wasm).
    7. Eliminate `soc_ui.js` `readWireRing()` 5,120-BigInt/step allocation + move `PPLS` 5,692-cell decode/hit-test/WebGPU packing & Pareto geometry into Wasm (`-35 KB` JS).
    8. Move `control_ui.js` contour math & 240Hz phase/oscilloscope projection into `control.wasm` + fix 240Hz `replaceChildren` table thrashing (`-10 KB` JS, `+2.5 KB` Wasm).
    9. Add `validate_ppls`, `base64_encode`, single-pass SSR token replacer, SIMD128 agent search scoring, and 256-LUT CRC32 into `edge.wasm` (`-8 KB` TS, `+3 KB` Wasm).

---

## 3. Cross-View Widget Redundancy Audit

| Overlap | Surfaces & Exact Locations | Classification | Concrete Consolidation |
|---|---|---|---|
| **Longitudinal Epistemic Health Curves (2-panel SVG)** | `#telemetry` (`index.html:748–756`, `app.js:6792–6806`) **vs.** `#journal` (`index.html:999–1005`, `journal.js:164–365`) | **TRUE REDUNDANCY** | **Remove from `#telemetry`.** Identical `renderHistoryCurves()` call on `/history.json` — forces `#telemetry` to download all 39.8 KB of `journal.js`! Keep exclusively in `#journal`. |
| **Agent / Bot Cohort Counts & Filter Buttons (4× in 250 px)** | `.tel-cohort-bar` (`L626–636`), `.tel-hud` `#hud-tel-agents` (`L645`), `#tel-agent-radar` header `#radar-view-agents`/`#radar-view-bots` (`L666–667`), `#radar-mix-legend` + `#breakdowns` (`app.js:6200–6225`) | **TRUE REDUNDANCY** | Remove duplicate `#radar-view-agents` / `#radar-view-bots` buttons from Radar header; hide `#tel-open-agents` on desktop (`>960px`) where header `MCP` already sits; tighten redundant count badges. |
| **Duplicate `kernel.wasm` Web Worker & Proof Runner** | `#control` (`index.html:1096–1101`, `control_ui.js:215–365`) **vs.** `#kernel-drawer` (`index.html:517–539`, `kernel_ui.js`) | **TRUE REDUNDANCY** | Share ONE `kernel_worker.js` + `verifiedStats` state (reading from `/proofs.json`), just like `#os` and `#soc` delegate cleanly today. |
| **Axioms & Scope Grade repeated 3–4×** | Inside `#mod-dossier` (`app.js:1458–1989`): top badges, KPI grid, Contract Card, Scope Ledger, Zone 1 | **TRUE REDUNDANCY** | Drop duplicate `SCOPE GRADE` / `TRUST SURFACE` KPI cells when the Contract Card sits directly underneath; drop repeated `"Kernel axioms: standard only"` per scope row. |
| **Header `#agents-pop` Live Traffic vs `#telemetry` Radar** | `#agents-pop` (`L1174–1180`) vs `#tel-agent-radar` (`L661–698`) | **Intentional Cross-Link** | Keep `#agents-pop` strictly as a 2-line preview + `OPEN AGENT RADAR IN #TELEMETRY ↗`. |
| **`#live` Rig Strips vs `#telemetry` Build Panel** | `#live-rig-strip` (`L310–321`) vs `#build-panel` (`L699–746`) | **Intentional Cross-Link** | Keep ambient 2-row strip slim; add a tiny `FULL PROFILER ↗` link to `#telemetry`. |
| **`#os` (RV64GC ISA) vs `#soc` (SKY130 RTL)** | Both have ROMs, UART0, Vault attacks, regs (`L542–622` vs `L839–973`) | **Distinct Layers** | Clarify titles explicitly: `UART0 · RISCV.WASM (ISA)` vs `UART0 · SOC.WASM (RTL)` and `VAULT READ (ISA TRAP)` vs `VAULT ATTACK (RTL WIRES)`. |

---

## 4. Multi-Viewport Usability, Scaling & Cutoff Audit (Live Browser Verified)

Tested live on `https://physproof.thisness.us/` (`0` console errors, `0` failed requests; host-verified origin `https://physproof.thisness.us`):

| Severity | Viewport(s) | View | Exact Cutoff / Scaling / Overlap Issue |
|---|---|---|---|
| **HIGH** | `1280×800`, `1024×768` (`390×844` minor) | **`#control`** | **5-Cell Symplectic Telemetry HUD (`.ctrl-hud-strip`) truncates/clips values:** At `1024×768`, `STEPS / TIME`, `VERLET max\|ΔH\|`, and `SHADOW max\|ΔH̃\|` labels clip and their numeric values disappear completely; at `1280×800`, `ENGINE control.wa...` and `STEPS / TIME` clip (at `1440×900` it fits cleanly). Fix: allow `.ctrl-hud-strip` to wrap cleanly to a 2–3 column CSS Grid below `1360px` (`grid-template-columns: repeat(auto-fit, minmax(180px, 1fr))`) and remove `white-space: nowrap` overflow clipping. |
| **HIGH** | `390×844` & narrowed `1024×768` | **`#soc`** | **Schematic Legend Text Collision:** `■ KERNEL PROVED ■ YOSYS EQUIV ■ PHYSICAL TCB` collides directly on top of `Click any block to inspect wires & verify in Wasm`. Fix: `flex-wrap: wrap` + `gap: 4px 10px` on the schematic legend container. |
| **MED** | `390×844` (`v0.14.2` Track 5B) | **`#control`** | **Canvas2D Label Collision & Subscript Clip:** Top-left `PASSIVE u=0` legend collides right on top of red `saddle x=-1` marker in the phase portrait, and Unicode subscripts (`Ω₀.₅`, `-w₃`) clip slightly at line bottom. |
| **MED** | All (URL hash) | **`#control`** | **Broken Deep-Link / Reload Routing:** `public/app.js:7540` & `7979` route `location.hash === '#control'` to `switchView('journal')`! Reloading `/#control` lands on `#journal`. |
| **LOW** | `390×844` | **Header / `#journal`** | Mobile header row-2 scrollable tablist cuts `JOURNAL` mid-word (`JOUR\|`) with no horizontal scroll-fade cue showing `JOURNAL` & `CONTROL` off-right; `#journal` status pill (`HEAD a661e7cc · ... 0 ESCAPE HA...`) clips right edge; dashed Phase 4 arrows pass over matrix cell numbers (`117`, `1,459`). |
| **LOW** | `1280×800`, `1024×768` | **`#telemetry`, `#index`, `#live`** | `#telemetry` Colab run `<select>` wraps 3 lines & Forever Log count pill wraps under its header at `1280×800`; `#index` 5-cell HUD leaves row-2 blank space at `1024×768`; `#live` docked over `#graph` covers `#graph`'s rightmost `EMPIRICAL` lens button (`EM`) at `1280px`. |
| **PASS** | All 4 (`1440`, `1280`, `1024`, `390`) | **Header Bar, `#os`, `#telemetry` vertical, `#graph`** | Header fits all buttons cleanly at `1440` (`maxRight 1429`), `1280` (`1269`), `1024` (`1009`), `390` (2-row zero page overflow); `#telemetry` zero vertical overlap at all 4 sizes; `#os` 8 ROMs + 6 controls + 32 GPRs clean at all 4 sizes. |

---

## 5. Exhaustive `tips.wasm` / `tooltips.js` Rollover Coverage & Bug Audit

### 5.1 Seven Mechanical Bugs in `public/tooltips.js` & `crates/physproof-tips`

1. **`#journal` `<section>` ID Hijacking (Confirmed Both Statically & Live!):** `catalog.rs:78–85` binds `KIND_ID` directly onto entire `<section>` containers (`journal-eb-matrix`, `journal-history`, `journal-threads`), and `tooltips.js:324–330` calls `resolveElement()` *before* stopping at `SECTION`. Result: hovering ANY matrix cell (`E3×B3`), axis label, Phase 4 button, curve legend, or thread row inside `#journal` gets hijacked by the generic section tooltip and pinned/clamped to the giant `<section>` box!
2. **11 Existing `tips.wasm` Keys Silently Broken by UI Renames:**
   - `#telemetry` `<th>`: `"LIVE VIEWPORT"` → `"VIEWPORT / ENDPOINT"`, `"BROWSER"` → `"BROWSER / AGENT"`, `"OS / ARCH"` → `"OS / VENDOR"`, `"GPU / WEBGPU"` → `"GPU / TRANSPORT"`.
   - `#telemetry` section header: `"LIVE BROWSERS & VIEWPORTS"` → `"LIVE SESSIONS · BROWSERS & AGENTS"`.
   - `#telemetry` breakdown cards: `"BROWSERS"` → `"BROWSERS / CLIENTS"`, `"OS & ARCH"` → `"OS / VENDORS"`.
   - `#graph` legend items: `"SORRY"`, `"SILICON RTL"`, `"RTL DIRECT"`, `"PP-XXXX"` → `"SORRY / B3★"`, `"SILICON / E3"`, `"B3 VERIFIED"`, `"B1–B2 CAND"`.
3. **Wrong-Tooltip Hijacks:**
   - `#journal` buttons `ISOLATE IN #GRAPH` & `⌖ VIEW DELTA IN #GRAPH` have `.btn-verify` + `"GRAPH"` → hijacked by `lib.rs:432` to show single-module `row.act.graph`!
   - Footer `TRUST.md` link (`index.html:1127`) matches `href.includes('/PhysProof')` (`tooltips.js:233`) → shows repo overview instead of `TRUST.md`!
   - `#graph` Inspector `B3 SILICON · ...` misses `lib.rs:403` (`starts_with("SILICON ·")`).
4. **Wide-Element Left-Edge Teleporting (`lib.rs:639–641`):** `anchor_off = min(half_w, 140)` ignores pointer `clientX` — hovering the right side of wide `.tel-sec-hdr` / `.rv-pmp-row` / `#q` bars teleports `#ppl-tooltip` up to `800+ px` to the far left!
5. **Post-Click Native OS Tooltip Leak (`tooltips.js:393–394, 426–429`):** Clicking restores `[title]` on `pointerdown`, then `schedule()` early-returns on `suppressedTarget` *before* `stashTitles()`, letting the browser pop a native OS tooltip 600 ms later.
6. **25+ `cursor: help` False Promises + Frozen Tooltips on Keyboard View Switch:** `app.css:4254–4278` paints `cursor: help` on all `.tel-tbl th` and `.soc-hud-cell` (including `#control`'s 5 HUD cells, 6 Drift table `<th>`, 3 Scope `<th>`, 7 Radar `<th>`, 4 renamed Live Sessions `<th>`, and 8 Dossier Zone 1 `.md-kpi` cells) — none of which resolve in `tips.wasm`! Also `tooltips.js:432` only hides `#ppl-tooltip` on `Escape`, leaving tooltips frozen when switching views via keys `1–8`, `V`, `A`, `G`, `J`, `C`.
7. **Catalog Drift:** `catalog.rs:37` `ENTRY_COUNT = 432` vs **435** actual entries (last 3 untested!); stale prose counts (`30` proofs → `40`, `13` Silicon modules → `18`); `'t-sessions'` missing from `LIVE_FOOTNOTE_IDS` (`tooltips.js:39–49`) dropping the live cohort breakdown footnote.

### 5.2 Coverage Matrix Across All Views (`tips.wasm` Rich Card vs. Fallback vs. Missing)

| Surface | Rich `tips.wasm` Coverage | Missing / Fallback-Only Elements Needing Rich Explanatory Cards |
|---|---|---|
| **Header & Footer** | 12/14 header items covered | `#agents-toggle` (`MCP`), `#tab-control` (`CONTROL`), `#ftr-agents-btn`, footer `OpenAPI` / `API Catalog` (none), `TRUST.md` (hijacked). |
| **`#agents-pop` (MCP Hub)** | **0%** (all missing!) | `9 TOOLS · 7 RESOURCES`, copy MCP URL/JSON, Markdown curl, `OPEN`/`OVERVIEW`/`SEARCH`, all 11 `.ag-chip-link` discovery chips, DNS-AID/WebMCP meta, live summary & agent chips. |
| **`#stack-pop`** | **10%** (1/10 rows) | All 9 layer rows (`L7`, `MCP`, `L6`–`L0`), `#st-ratchet-pill` (`0 FORBIDDEN HOOKS`), `#st-pp-line`, `#st-sys-line`, `TRUST.md` links. |
| **`#telemetry`** | ~45% (Colab strong; new Radar/Cohort/renames broken) | Cohort buttons (`HUMAN`/`AGENTS`/`BOTS`/`ALL`), `#tel-bot-badge`, `#hud-tel-agents`, **entire AI Agent Radar** (header, mix bar, all 7 `<th>`, agent/bot badges, chips), **4 renamed Sessions `<th>`**, renamed section header, 5 Breakdown card headers, **24/31 Deep Session Inspector `.insp-kv` rows** (incl. all 7 `ACTOR & AGENT IDENTITY` rows), `.build-target-chip` & `.prof-chip`. |
| **`#journal`** | **Hijacked / ~0% granular** | Anchor bar (`E×B`, `HISTORY`, `THREADS`, `MILESTONES`), `#journal-status`, **20 matrix cells + `E0–E3`/`B0–B3` axes + `Σ` + migration arrows**, **11 History Curve series + `↓ RATCHET`/`↑ FRONTIER`**, **3 `L6→L0` thread spines**, **12 milestone delta chips + audit catches**. |
| **`#control` (Track 5A/5B)** | **0%** (zero entries!) | System selector, all presets (Duffing/HO/5B Saddle Catch/Left Rim), `h` slider, `PAUSE`/`+1 STEP`/`RESET`/`LIVE`, **all 5 HUD cells**, **5 integrator/policy trace toggles (`Q4.11 ReLU`, `1-LSB`, `PASSIVE u=0`, `VERLET`, `RK4`, `YOSHIDA4`, `FLIP -w₃`, `ADAPT-H`)**, **all 6 Energy/Lyapunov table `<th>`**, `#ctrl-verify-all`, Track 5A/5B proof cards & scope `<th>`. |
| **`#graph`** | ~70% | 4 new lenses (`CONSTR`, `SCOPE`, `COST`, `EMPIRICAL`), `COST` size metric, **20/44 legend items** (16 new + 4 renamed), `#graph-group-select`, `FRONTIER`, `CANDIDATES`, **`#graph-delta-bar` + 6 DELTA swatches**, `WHY CONNECTED?` edge rationale tags, `3-ZONE DOSSIER`, `B3 SILICON` badge. |
| **`#mod-dossier`** | ~40% | Assumption & Trust Contract Card (`AXIOMS`/`ESCAPES`/`SCOPE`/`PLANE`), **all 8 Zone 1 `.md-kpi` cells**, `DATA COMPUTABILITY`/`PROP CONSTRUCTIVE` bars, Zone 2 GUM `<th>` & `E0–E3` badges, Zone 3 parity `<th>` & Bridge Card. |
| **`#index`, `#live`, `#os`, `#soc`, `VERIFY KERNEL`** | **~85–90% (strong!)** | Minor polish: `#index-cell-pill`, `#live` rate/badge pills, `#os` attack banner & superopt `PROVED`/`REJECTED` badges (currently colliding with Silicon Scope `PROVED`), `#soc` conveyor `PASS`/`PENDING` & mutant timing badges, `VERIFY KERNEL` domain pills. |

---

## 6. Prioritized Execution Action Plan

### Phase A — P0 Reliability, Routing, Redundancy & Cutoff Hotfixes (Fastest High-Impact Ship)
1. **Fix `maybeRecordEdgeAgent()` 404 Scanner Pollution (`src/worker.ts` & `src/actor_classify.ts`):** Only record edge agent telemetry on valid known routes (or after routing confirms `status < 400`), never classify `Go-http-client` probing `/.ssh/*`, `/.env*`, `*.php`, `zzcanary-*` as `mcp-client`, and add a per-`sid` rate limit in edge memory (not solely per-path).
2. **Fix `#control` URL Hash Routing (`public/app.js:7540,7979`):** Route `location.hash === '#control'` to `switchView('control')`.
3. **Fix `/soc.wasm` Edge Caching (`src/worker.ts`):** Serve `/soc.wasm?v=...` with `public, max-age=86400, stale-while-revalidate=604800` (matching `graph.wasm`/`riscv.wasm`).
4. **Deduplicate `#telemetry` ↔ `#journal` & `#control`:** Remove `#tel-epistemic-history` + `hydrateTelemetryHistoryCurves()` from `#telemetry` (saves 39.8 KB `journal.js` download on `#telemetry`), remove duplicate `#radar-view-agents`/`#radar-view-bots` buttons from Radar header, and share a single `kernel_worker.js` between `#control` and `VERIFY KERNEL`.
5. **Fix Live Multi-Viewport Cutoffs (`public/app.css` & `public/control_ui.js`):** Wrap `.ctrl-hud-strip` cleanly below `1360px`; fix `#soc` legend `flex-wrap` collision at `390px`/`1024px`; offset `PASSIVE u=0` legend from `saddle x=-1` and fix subscript `line-height` in `#control`; add mobile right-edge scroll fade on `.mode-group` and prevent `#journal` status pill overflow at `390px`.

### Phase B — 100% Bulletproof `tips.wasm` Rollover Overhaul
6. **Fix all 7 `tooltips.js` / `crates/physproof-tips` mechanical bugs:** Break on `SECTION` before `resolveElement()`, move `#journal` section tips to `KIND_SEC_HDR`, pass pointer `clientX` into `layout_box()` for wide bars, fix post-click native `title` leak, hide `#ppl-tooltip` on `switchView`, fix `btn-verify`/`TRUST.md`/`B3 SILICON` hijacks, sync `ENTRY_COUNT` + `40` proofs / `18` B3 counts, add `'t-sessions'` to `LIVE_FOOTNOTE_IDS`.
7. **Repair all 11 renamed keys + add complete rich `tips.wasm` entries** for `#control` (Track 5A + 5B Q4.11/CROWN/Lyapunov), `#journal` (cells/axes/curves/threads/deltas), `#tel-agent-radar` + cohort bar + Inspector, `#agents-pop`, `#stack-pop` rows, `#graph` 4 new lenses + 20 legend items + `DELTA` bar, and `#mod-dossier` 3-Zone KPIs.

### Phase C — "Raw Rust Wasm" Metal Consolidation (Tier 1 → Tier 2)
8. **Split Cold-Boot `app.js` (`312.9 KB → ~105 KB` immediately, `~70 KB` after Wasm moves):** Extract `dossier_ui.js`, `live_ui.js`, `telemetry_ui.js` + move `#index` HUD micro-viz, query parser, and radix sort `12/13` into `physproof.wasm`; also lazy-hydrate `#journal` / `#control` / `#agents-pop` HTML templates (or trim `index.html` back below `70 KB`).
9. **Move Hot-Path Edge & Client Compute into `#![no_std]` SIMD128 Rust Wasm:**
   - `src/actor_classify.ts` → `crates/physproof-edge` (`edge.wasm` `<2 µs`/req, zero RegExps).
   - `graph.js` dead fallbacks + GPU instance packing + `DELTA`/Silicon BFS → `crates/physproof-graph`.
   - `riscv_ui.js` wire existing `riscv.wasm::decode_pmp_entry` & `disassemble` (delete 172 LOC JS).
   - `control_ui.js` contours + 240Hz projection → `crates/physproof-control` + persistent `<td>` cells (no 240Hz `replaceChildren`).
   - `journal.js` `E×B` matrix & curve geometry → `chronicle.wasm` / `physproof.wasm`.
   - `soc_ui.js` zero-alloc `DataView` wire ring + `PPLS` die decode/hit-test in Wasm.
