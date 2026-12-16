# PhysProof Live (`v0.18.54`) — Full Performance, Reliability & Usability Audit

**Live Target:** `https://physproof.thisness.us/` & `https://mcp.physproof.thisness.us/` (`ASSET_REV = 0.18.54`, `As of 2026-12-15`)
**Execution Outcome:** Waves 1–4 implemented and deployed across `v0.18.55`–`v0.18.59` (honoring operator scope exclusions: subtle overlay scrollbars and compact `<=767px` mobile density/tap targets intentionally preserved).
**Methodology:** Live Edge HTTP/3 & Remote MCP latency/payload benchmarks (60+ endpoints), live browser walkthrough across all 10 views + 5 global drawers/viewers at desktop (`1280×800`), tablet (`768×1024`), and mobile (`390×844`) viewports, and adversarial static + data-flow verification across Cloudflare Workers, Durable Objects, R2, and all 10 Rust Wasm cores.

| Dimension | Score | Summary Verdict |
|---|---|---|
| **Performance** | **8.1 / 10** | Sub-millisecond Rust Wasm compute (`0.00–0.10 ms` `ui.wasm`, `264 ms` `nanoda_lib` Wasm kernel check, `88–109 ms` warm root HTML), pulled down by eager post-idle loading of `408.6 KB` `live_ui.js` on every `/` visit, an always-on 240 FPS WebGPU loop on idle `#graph`, and 2 Hz full-array re-sorting on long builds. |
| **Reliability** | **7.4 / 10** | Zero console errors, zero `5xx` errors, strict CSP + security headers, and `129/129` passing tests, but **4 `P0` time-bombs**: unbounded `25.7 MB / 12.1 s` `format=ndjson` dumps ignoring `limit`, DO SQLite `2 MiB` / WebSocket `1 MiB` build-sample ceilings (~1.1–2 h of 2 Hz streaming), broken cold-boot `/?src=...` browser deep-links, and `6–151 B` CI byte-cap cliffs. |
| **Usability** | **7.6 / 10** | Rich bare-metal `#000000` OLED density and responsive drawers, marred by a **`P0` global keyboard hijack** (`Ctrl+C`, `Ctrl+R`, `Ctrl+A` intercepted by single-key view hotkeys), hidden horizontal scrollbars on wide tables, `1280 px` footer & KPI clipping, sub-`24 px` mobile tap targets, and minor metadata copy drift. |

> [!CAUTION]
> **4 `P0` Immediate Production Hazards Identified:**
> 1. **Global Shortcut Hijack ([app.js](../../public/app.js#L2663-L2728)):** Single-letter hotkeys lack `if (e.ctrlKey || e.metaKey || e.altKey) return;` — pressing `Ctrl+C`/`Cmd+C` blocks clipboard copy and jumps to `#control`; `Ctrl+R`/`Cmd+R` blocks reload and jumps to `#os`; `Ctrl+A`/`Cmd+A` blocks Select All and opens `MCP`.
> 2. **Unbounded `format=ndjson` Dumps & Missing R2 Rollups ([worker.ts](../../src/worker.ts#L1244-L1359), [telemetry_hub.ts](../../src/telemetry_hub.ts#L1331-L1379)):** `GET /?log=telemetry&limit=3&format=ndjson` ignores `limit` and streams **25.73 MB over 12.1 s**; missing `TelemetryHub` R2 rollups will hit Cloudflare's 1,000-subrequest crash ceiling past ~1.05M events.
> 3. **Durable Object `1 MiB` WebSocket & `2 MiB` SQLite Cell Ceilings ([telemetry_hub.ts](../../src/telemetry_hub.ts#L585-L622), [live_trace_room.ts](../../src/live_trace_room.ts#L1178-L1185)):** Continuous 2 Hz build telemetry (`samples.push(...)`) inside a single `kv_state` cell (`'latest_build'`) and unbounded `readBuildSnapshot()` exceed Cloudflare's `1 MiB` WS frame limit after ~1.1 hours and `2 MiB` SQLite value limit after ~2 hours.
> 4. **CI Byte-Cap & Regex Cliff Edges ([pi_lab_phase2.test.mjs](../../tests/pi_lab_phase2.test.mjs#L20), [chaos_hardening.test.mjs](../../tests/chaos_hardening.test.mjs#L318)):** `ui.wasm` has **6 B** remaining (`12,281 / 12,287 B`), `tooltips.js` has **18 B** (`19,981 / 19,999 B`), `app.css` has **90 B** (`159,910 / 160,000 B`), `app.js` has **151 B** (`131,499 / 131,650 B`), and `ROOT_CACHE_PATH`'s 2-digit regex hard-fails at `/__edge_root_v100` (12 releases away).

---

## 1. Live Edge, Wasm & Browser Performance Audit

### 1.1 Measured Live Payload & Edge Latency Baseline

```mermaid
flowchart LR
  Req["Browser GET / (88-109 ms)"] --> Edge["CF Worker + edge.wasm SSR"]
  Edge --> Cold["Cold-Boot Critical Path (247 KB gz / 872 KB raw)"]
  Cold --> Wasm0["physproof.wasm (inlined, 3.8 KB br)"]
  Cold --> Css0["app.css (31.1 KB gz / 159.9 KB raw)"]
  Cold --> Js0["app.js (34.4 KB gz / 131.5 KB raw)"]
  Cold --> Bin0["physproof.bin (135.9 KB gz / 407.8 KB raw)"]
  Js0 -. "120 ms idle (sortMode=13 BUG)" .-> Live["live_ui.js (100.8 KB gz / 408.6 KB raw) + 5 modules + WS"]
```

| Endpoint / Asset | HTTP / Cache | Wire (gzip) | Raw Bytes | Live Latency | Guardrail / Assessment |
|---|---|---:|---:|---:|---|
| `GET /` (SSR HTML + inlined `physproof.wasm`) | `200` / `304` (`HIT`) | `39,125 B` | `151,850 B` | `87.7–109.4 ms` | Strong `ETag` `304` (`0 B`), `s-maxage=120, swr=600` |
| `/app.css?v=0.18.54` | `200` (`max-age=86400`) | `31,118 B` | `159,910 B` | `117.9 ms` | **90 B below `160,000 B` CI cap** |
| `/app.js?v=0.18.54` | `200` (`max-age=86400`) | `34,416 B` | `131,499 B` | `93.2 ms` | **151 B below `131,650 B` CI cap** |
| `/telemetry.js?v=0.18.54` | `200` (`max-age=86400`) | `6,874 B` | `21,144 B` | `117.4 ms` | Clean beacon & CWV collector |
| `/physproof.bin` (`PPL3` binary index) | `200` (`max-age=300`) | `135,899 B` | `407,840 B` | `286.4 ms` | Compact 1,775-module SIMD128 corpus |
| `/ui.wasm?v=0.18.54` | `200` (`max-age=86400`) | `6,723 B` | `12,281 B` | `139.0 ms` | **6 B below `< 12,288 B` CI cap** |
| `/tooltips.js?v=0.18.54` + `/tips.wasm` | `200` (`max-age=86400`) | `6.1 KB + 147.1 KB` | `19,981 B + 367.2 KB` | `94.5–164.6 ms` | **`tooltips.js` 18 B below `< 20,000 B` cap** |
| `/live_ui.js?v=0.18.54` | `200` (`max-age=86400`) | `100,776 B` | `408,606 B` | `163.1 ms` | **Monolithic**; fetched eagerly 120 ms post-idle on `/` |
| `/graph.js` + `/graph.wasm` + `/graph.bin` | `200` (`max-age=86400`) | `74.3 + 9.5 + 48.3 KB` | `299.0 + 24.1 + 121.9 KB` | `73.6–337.7 ms` | Fast load; `41 FPS` WebGPU (`WGSL+SG`), **no 0 Hz idle** |
| `/kernel.wasm` (`nanoda_lib 0.4.33`) | `200` (`max-age=86400`) | `181,982 B` | `483,576 B` | `139.4 ms` | Verified `hensen2015_e4` (768 decls) in **`264 ms`** |
| `/control-cert.json` | `200` (**`max-age=0`**) | `3,686 B` | `22,921 B` | `116.3 ms` | **Uncached** (`must-revalidate` fallback bug) |
| `/env-manifest.json` | `200` (`max-age=300`) | `492,408 B` | `5,258,154 B` | `445.8 ms` | Not loaded on human cold boot, but **re-parsed per MCP call** |
| `/?log=telemetry&limit=3&format=ndjson` | `200` (`no-store`) | **`25,731,641 B`** | **`25,731,641 B`** | **`12,133.7 ms`** | **`P0` bug: ignores `limit=3` & dumps entire archive** |
| Remote MCP (`mcp.physproof.thisness.us`) | `200` (`initialize` + `tools/list`) | `~5 KB` | `16 tools` | `97.3–149.8 ms` | Fast stateless JSON-RPC on both `/mcp` & subdomain |

### 1.2 High-Impact Performance Findings

1. **`[P1-3]` Cold-Boot `INDEX` Eagerly Downloads `408.6 KB` `live_ui.js` (+ 5 Transitive Modules + WebSocket) 120 ms After Idle**
   - **Location:** [app.js](../../public/app.js#L178) (`let sortMode = 13;`) and [app.js](../../public/app.js#L3069-L3077); [telemetry_ui.js](../../public/telemetry_ui.js#L2395).
   - **Mechanism:** Because `sortMode` defaults to `13` (`Sort: Live Active`), the post-boot idle callback unconditionally calls `ensureLiveController()`, pulling `live_ui.js` (`408.6 KB` raw) + `glossary_match.js` + `docs_data.js` + `tel_icons.js` + `live_intel.css` + `log.wasm` and opening a `LiveTraceRoom(main)` WebSocket on **100% of default `/` visits** — even when SSR `bakedLiveSessions` already reports `main.active === false` and the user never opens `#live` or `#telemetry`.
   - **Fix:** Gate cold-boot `ensureLiveController()` on `bakedLiveSessions?.main?.active || liveOnlyFilter || colPreset === 'live'`, and split `build_telemetry_ui.js` (~35 KB) out of `live_ui.js` (`408.6 KB`).

2. **`[P1-4]` `#graph` Runs 240 FPS WebGPU Compute + 4 Render Passes Continuously While Idle ( Plus `#lab/silicon` Hidden-Tab `rAF`)**
   - **Location:** [graph.js](../../public/graph.js#L6773-L6940); [lab_silicon.js](../../public/lab_silicon.js#L2322-L2335).
   - **Mechanism:** Despite the `"0Hz idle Standby!"` comment at `graph.js:6914`, `frame()` unconditionally calls `scheduleNextFrame()` at `L6939` and executes 2 WGSL compute passes + 3 HDR bloom passes + 1 full-res render pass + 3 `queue.writeBuffer` uploads on every vblank even when `layoutMoving === false && camTarget === null && !dragging`. Only the 2D label overlay sleeps. Meanwhile, `lab_silicon.js:2329` skips drawing when `document.hidden` is true, yet still re-schedules `requestAnimationFrame(tick)` forever.
   - **Fix:** Only call `scheduleNextFrame()` in `graph.js` when physics, camera glide, drag, playback, ripples, or live particles are active (waking on pointer/wheel/search/WS/resize events, matching `soc_ui.js:2645`), and stop scheduling `rAF` in `lab_silicon.js` on `visibilitychange`.

3. **`[P1-5]` 24/7 Long-Tab CPU & Memory Scaling (`O(N log N)` 2 Hz Sorts, Unvirtualized `#sessions-body`, Unpruned Glow Maps)**
   - **Locations:** [live_ui.js](../../public/live_ui.js#L1275-L1339) & [L7740](../../public/live_ui.js#L7740); [telemetry_ui.js](../../public/telemetry_ui.js#L1320-L1611); [graph.js](../../public/graph.js#L2144-L2145); [kernel_ui.js](../../public/kernel_ui.js#L157); [lab.js](../../public/lab.js#L875).
   - **Mechanism:**
     - `samples.push(...delta.samples)` accumulates 172,800 samples/24 h in client RAM, and `analyzeComputeBuild()` allocates and `.sort()`s 5 `Float64Array(N)` copies on every pulse while `drawSparkline()` maps up to 15 full-length arrays per 500 ms tick.
     - `#sessions-body` in `#telemetry` is unvirtualized (`sessionsBody.replaceChildren(frag)` rebuilds every `<tr>` + inline hardware/flag SVGs every 250 ms update and synchronously on row click at `L1510`), correlating with self-reported live telemetry `LoAF = 207–513 ms` and `CLS = 1.133` on long-open tabs.
     - `telFreshAt` (`telemetry_ui.js:165`), `freshTraceAt` (`graph.js:2144`), and `recentMainTraceEvents` / `recentSocTraceEvents` (`live_ui.js:4329,7185`) grow without sweep pruning (note: `log.wasm` already holds the lossless forever event log; JS summary arrays only feed the last-80 digest).
     - `kernel_ui.js` and `lab.js` spawn two separate `kernel_worker.js` Worker isolates and never terminate idle workers after drawer close.

4. **`[P1-6]` `/control-cert.json` `max-age=0` Cache Bug, 8 Uncached R2-Miss Fallbacks & Per-Call `5.26 MB` `env-manifest.json` Parse in MCP**
   - **Locations:** [wrangler.jsonc](../../wrangler.jsonc#L22), [worker.ts](../../src/worker.ts#L1639-L2053) & [L3402](../../src/worker.ts#L3402), [agent_interop.ts](../../src/agent_interop.ts#L2039-L2056) & [L2445-L2455](../../src/agent_interop.ts#L2445-L2455), [dossier_ui.js](../../public/dossier_ui.js#L11).
   - **Mechanism:** `/control-cert.json` is listed in `run_worker_first` (`wrangler.jsonc:22`) with no route handler in `worker.ts`, falling through to `ASSETS` with `Cache-Control: public, max-age=0, must-revalidate`. In `agent_interop.ts`, every `physproof_graph_query` or `physproof_lean_query(include_env_summary:true)` MCP call fetches and `JSON.parse`s the full `5.26 MB` `env-manifest.json` (~40 MB V8 heap spike per request). On the client, `dossierShardCache` retains every visited area shard (up to `2.72 MB` raw JSON each) without an LRU cap.

---

## 2. Reliability, Edge Routing & Resilience Audit

### 2.1 P0 & P1 Reliability Findings

1. **`[P0-1]` `/?log=telemetry&format=ndjson` and `/?log=sessions&format=ndjson` Ignore `limit` + Missing R2 Super-Chunk Rollups**
   - **Locations:** [worker.ts](../../src/worker.ts#L1244-L1359), [telemetry_hub.ts](../../src/telemetry_hub.ts#L1239) & [L1331-L1379](../../src/telemetry_hub.ts#L1331-L1379).
   - **Verified Live:** `GET /?log=telemetry&limit=3&format=ndjson` streamed **`25,731,641 B` in `12.13 s`** because only `log=live` ([worker.ts](../../src/worker.ts#L1099-L1132)) implements the bounded `limit > 0` fast-path. Furthermore, `TelemetryHub.runSyncArchiveToR2` never compacts `20 × 500 = 10,000`-event rollups (unlike `LiveTraceRoom` at [live_trace_room.ts](../../src/live_trace_room.ts#L1645-L1724)), so full NDJSON exports will exceed Cloudflare's 1,000-subrequest limit per Worker invocation once `telemetry_events` passes ~1.05M rows. Finally, `log=sessions&format=ndjson` paginates via `ORDER BY last_seen DESC LIMIT 500 OFFSET ?` (`O(N²)`, plus live heartbeats shift offsets mid-export).
   - **Fix:** Mirror `log=live`'s bounded `limit` fast-path onto `log=telemetry` and `log=sessions` NDJSON, add 10,000-event R2 rollups to `TelemetryHub`, and switch `sessions` pagination to `(last_seen, sid)` keyset cursors.

2. **`[P0-2]` Durable Object `1 MiB` WebSocket Frame, `2 MiB` SQLite Cell & `128 MB` Heap Limits on Forever / Long Runs**
   - **Locations:** [telemetry_hub.ts](../../src/telemetry_hub.ts#L585-L622), [L1571-L1739](../../src/telemetry_hub.ts#L1571-L1739), [L1815](../../src/telemetry_hub.ts#L1815); [live_trace_room.ts](../../src/live_trace_room.ts#L1178-L1185) & [L2078](../../src/live_trace_room.ts#L2078).
   - **Mechanism (Zero-Deletion Compliant Analysis):**
     - `TelemetryHub.recordBuildDelta` appends all 500 ms `samples` and `modules` into a single `kv_state` SQLite cell (`'latest_build'`). At 2 Hz (~140 B/sample), a single continuous build run hits Cloudflare's **`1 MiB` WebSocket message limit** at ~1.1 h (breaking `#telemetry` WS `snapshot` delivery) and DO SQLite's **`2 MiB` single-value hard limit** at ~2 h.
     - `LiveTraceRoom.readBuildSnapshot()` runs `SELECT ... FROM build_samples WHERE run_id = ? ORDER BY seq ASC` with **no `LIMIT`** on every new WS `hello` (and every `format=sse` loopback WS).
     - `TelemetryHub.getSnapshot()` runs an unbounded `SELECT ... FROM sessions` across all historical sessions every 15 s (`AGG_CACHE_TTL_MS`).
   - **Fix (100% Forever Append-Only):** Keep every raw sample and session row forever in DO SQLite (`build_samples`, `sessions`) + R2 CRC32 archives, while stride-downsampling the **wire `hello`/`snapshot` preview** to `<= 720` envelope points + `120` raw tail samples (exposing full lossless series via paginated `/?log=builds&run_id=...&after_seq=...`), and maintain incremental `O(1)` cohort counters/histograms in `TelemetryHub.record()`.

3. **`[P0-4]` 6 Hard CI Byte-Cap Cliffs (`6 B` to `361 B` Left) + `/__edge_root_v100` Regex Time-Bomb**
   - **Locations:** [pi_lab_phase2.test.mjs](../../tests/pi_lab_phase2.test.mjs#L20), [wasm_and_worker.test.mjs](../../tests/wasm_and_worker.test.mjs#L1968), [trust_proxy_docs_glossary.test.mjs](../../tests/trust_proxy_docs_glossary.test.mjs#L215-L549), [chaos_hardening.test.mjs](../../tests/chaos_hardening.test.mjs#L302-L318).
   - **Summary Table:**
     - `public/ui.wasm`: `12,281 B` / `< 12,288 B` (**6 B left**)
     - `public/tooltips.js`: `19,981 B` / `< 20,000 B` (**18 B left**)
     - `public/glossary_match.js` (Brotli-11): `3,927 B` / `<= 4,000 B` (**73 B left**)
     - `public/app.css`: `159,910 B` / `<= 160,000 B` (**90 B left**)
     - `public/app.js`: `131,499 B` / `<= 131,650 B` (**151 B left**; disagrees with `meta.json` `132,000 B` cap)
     - `public/tips.wasm`: `367,239 B` / `<= 367,600 B` (**361 B left**; disagrees with `meta.json` `380,000 B` cap)
     - `chaos_hardening.test.mjs:318`: `/ROOT_CACHE_PATH = '\/__edge_root_v(?:6[1-9]|[7-9]\d)'/` fails at `v100` (`v88` today) or `ASSET_REV = 0.19.0`.

4. **`[P1-1]` Unknown Subpaths (`/api/nonexistent`) Soft-Redirect `302 -> 200 index.html` & `/server.json` Returns `404`**
   - **Locations:** [worker.ts](../../src/worker.ts#L3411-L3426), [agent_interop.ts](../../src/agent_interop.ts#L3197).
   - **Verified Live:** `GET /api/nonexistent` followed `302 -> /` and returned `200 OK` (`39.1 KB` HTML), violating the Pure Single-URL `/` invariant (*"Zero sub-pages, zero `/api/*` or `/ws/*` subpaths"*) and creating soft-404s for agents/crawlers. Meanwhile `GET /server.json` returns `404` while `/.well-known/mcp/server.json` returns `200` (and repo-root [server.json](../../server.json#L5) still says `"85 nanoda_lib kernel proofs"`).

5. **`[P1-2]` Browser Navigation to `https://physproof.thisness.us/?src=...` Dumps Raw JSON Instead of Opening Viewer**
   - **Locations:** [worker.ts](../../src/worker.ts#L3371-L3373), [app.js](../../public/app.js#L2103-L2120), [lean_viewer.js](../../public/lean_viewer.js#L1873).
   - **Verified Live:** Navigating a browser tab directly to `https://physproof.thisness.us/?src=PhysProof/All.lean` rendered `105,610 B` of raw JSON instead of the SPA + Lean 4 Viewer because `worker.ts:3371` hijacks all `?src=` requests regardless of `Sec-Fetch-Dest: document` / `Accept: text/html`, and `app.js` never boots `openLeanViewer()` from `location.search`.

6. **`[P1-4b & P2-1..3, P2-8]` WebGPU Device-Loss & Async Navigation / Offline Races**
   - `graph.js:5256` lacks `device.lost.then(...)` fallback to Canvas 2D after sleep/wake or GPU driver reset.
   - `lean_viewer.js:1676` (`open()`) has no request sequence counter or `AbortController` — a slow uncached source fetch overwrites a fast cached file or re-populates a closed drawer upon resolution.
   - `app.js:1910` (`ensureKernelDrawer`) starts `verifyProof()` even if the user closed `#kernel-drawer` while `kernel_ui.js` was loading, and `app.js:537-597` / `lab.js:663-693` lack post-`await` mode/sub-tab guards on rapid hash changes.
   - `dossier_ui.js:25` permanently caches `Promise<null>` in `dossierShardCache` on a transient offline glitch with no retry banner, and rapid route changes abort in-flight background prefetches (`net::ERR_ABORTED` observed in browser network log on `/meta.json`, `/tags.json`, `/proofs.json`, `/soc.json`, `/lean-os.json`).

---

## 3. Usability, Responsive Layout & Accessibility Audit

### 3.1 Critical & High Usability Issues

1. **`[P0-3]` Global Single-Key Shortcuts Hijack `Ctrl+C`, `Ctrl+R`, `Ctrl+A`, `Ctrl+S`, `Ctrl+L`, `Ctrl+1..9`**
   - **Location:** [app.js](../../public/app.js#L2590-L2728).
   - **Impact:** Selecting Lean theorem code or prose anywhere on the site and pressing `Ctrl+C` / `Cmd+C` calls `e.preventDefault()` and navigates to `#control` (`L2690`); `Ctrl+R` / `Cmd+R` blocks page refresh and jumps to `#os` (`L2684`); `Ctrl+A` / `Cmd+A` blocks Select All and opens `MCP` (`L2713`). Fixing requires a single `if (e.ctrlKey || e.metaKey || e.altKey) return;` guard at `L2663` plus `e.target?.isContentEditable` in `inInput` (`L2590`).

2. **`[P1-7]` Custom Overlay Scrollbar Hides Horizontal Wide-Table Scrolling From Mouse Users + `10 px` Drag Target**
   - **Locations:** [app.css](../../public/app.css#L21-L22), [scrollbar.js](../../public/scrollbar.js#L271-L318), [scrollbar.css](../../public/scrollbar.css#L6-L32).
   - **Impact:** Native scrollbars are hidden globally (`scrollbar-width: none`), yet `checkPointerEdge()` in `scrollbar.js:290-318` only checks `pointerX >= r.right - 16` (`wake(axisY)`) and **never checks bottom-edge proximity for `axisX`**. Desktop mouse users without a horizontal trackpad/tilt-wheel cannot discover or drag horizontal scrollbars on wide tables (`#sessions-body`, `#build-modules-body`, Markdown tables), and the `10 px` rail thickness falls below WCAG 2.2 `24×24 px` target guidance.

3. **Desktop (`1280×800`) Clipping & Occlusion Friction**
   - **Footer Right-Edge Clipping (`+44.5 px` overflow):** At `1280×800`, `lake exe cache get && lake` is clipped at `x=1280` in [app.css](../../public/app.css#L33-L34) & [L1540-L1541](../../public/app.css#L1540-L1541) because `.ftr-k-core` only hides at `<=1240px`. Raising `.ftr-k-core` hide breakpoint from `1240px` to `1340px` (or truncating `#copy-build` gracefully) eliminates the clip.
   - **Expanded `INDEX` `STATS` Strip Clips Headline Numbers:** In [app.css](../../public/app.css#L112-L129), `.hud-cells .hud-main` (`grid-template-columns: auto minmax(0,1fr)`) competes horizontally with `.hud-viz` (`flex: 0 1 112px; min-width: 54px`) inside `1280/6 ≈ 209 px` cells, truncating headline values to `1,7…`, `96…`, `4…`. Stacking `.k` above `.v` or hiding `.hud-viz` below `1440px` restores full numbers.
   - **Overlay Collisions & Silent Feedback:** On `#graph`, the bottom-right `BUILT` toast overlaps the open Module Dossier while `Session Build` overlaps top-left nodes; on `#os`, the `FRAMES ▾` popover anchors top-right (`x≈955`) far from its top-left trigger (`x≈8`); clicking footer `Agent Prompt` copies to clipboard with no visible `"Copied ✓"` feedback state; focusing the `/` search box opens a large rollover tooltip obscuring rows 1–7.

4. **Mobile (`390×844`) & Tablet (`768×1024`) Ergonomics**
   - **Sub-`24 px` Tap Targets ([app.css](../../public/app.css#L1573-L1574), [L1591-L1596](../../public/app.css#L1591-L1596)):** Drawer/modal `✕` buttons (`.btn-round` `22×22 px`, `.btn-round-sm` `18×18 px`), `LIVE` (`24 px`), `VERIFY KERNEL` (`24 px`), `FILTERS ▾` (`23 px`), commit SHA (`17 px`), and `OS` tab (`24 px` wide) are cramped on touch screens.
   - **`#lab` 9 Sub-Tabs Stack Into 9 Full-Width Vertical Rows (~`480 px` tall on `390 px`):** `.lab-suite-tabs` ([app.css](../../public/app.css#L1569)) uses `flex-wrap: wrap` across 9 verbose tab titles, pushing lab content below the fold on mobile (converting `.lab-suite-tabs` to a horizontal scroll strip on `<=767px` reclaims ~`430 px` of vertical viewport).
   - **Tablet `768×1024` Header Overflow:** Top banner pushes `VERIFY KERNEL` past the `768 px` right edge (`768px` sits right at the boundary of `@media (max-width: 767px)` vs `768px..1479px`).

5. **Metadata, Copy & Accessibility Consistency (`[P2-4..7, P3-1..4]`)**
   - **Stale Copy & Counter Drift:**
     - `#lab` Tab 1 (`HENSEN 2015`) hardcodes `'READY · 410.3 KB gz · 928 decls'` ([lab.js](../../public/lab.js#L854)), whereas `VERIFY KERNEL` verifies the purified `CIC_0` closure at **`374.9 KB gz · 768 decls`**.
     - `#control` `#ctrl-explainer` ([index.html](../../public/index.html#L1280-L1282)) remains hardcoded to Track 5B (Q4.11 neural Duffing stabilizer) even when switched to `Track 5A · Harmonic Oscillator`.
     - Module count displays `1,734 mod (+41v)` in HUD (`project_modules` + `vendored_modules = 1,775`), `Filter 1,775 modules…` in search placeholder, `1778/1778` transiently when live out-of-tree target names merge into active rows, and `1,719` on `#journal` frontier subtitle without clarifying scope labels.
     - `<noscript>` in [index.html](../../public/index.html#L1592) still says `10 read-only tools` (actual: `16`).
   - **ARIA, Contrast & Motion:**
     - `#viewport` (`role="listbox"`) + `.vrow` (`role="option"`) ([index.html](../../public/index.html#L233-L250)) contains nested interactive `<button>`s (`childrenArePresentational` violation; should be `role="grid"` / `role="row"`).
     - 8 segmented toggle groups omit `aria-pressed`, and closing modals/drawers (`Escape` / `✕`) does not restore focus to the trigger button.
     - Canvas/WebGPU loops in `graph.js`, `control_ui.js`, `lab_silicon.js`, and `soc_ui.js` ignore `prefers-reduced-motion: reduce`.
     - `--ink-3: #4f596b` on `#000000` ([app.css](../../public/app.css#L8)) yields **`3.04:1`** contrast (`2.73:1` on `--s2`), below WCAG AA `4.5:1` for `8.5–10.5 px` labels (lifting `--ink-3` to `#738096` achieves `5.1:1` at `+0 B`).

---

## 4. Prioritized Remediation Roadmap

> [!IMPORTANT]
> Every proposed fix below preserves all core `physproof-live` invariants: **Pure Single-URL `/`**, **Forever Append-Only DO SQLite + R2 Archives (zero deletion/pruning)**, **`+0 B` cold-boot budget discipline**, and **OLED `#000000` + Strict CSP**.

### Wave 1 — `P0` Production Safety & Blocker Fixes
1. **Keyboard Shortcut Modifier Guard (`public/app.js`):** Add `if (e.ctrlKey || e.metaKey || e.altKey) return;` before single-key shortcuts (`L2663`) and include `isContentEditable` in `inInput` (`L2590`).
2. **Bounded NDJSON Fast-Path & R2 Rollups (`src/worker.ts`, `src/telemetry_hub.ts`):** Respect `limit` / `before_seq` on `/?log=telemetry&format=ndjson` and `/?log=sessions&format=ndjson`, add 10,000-event R2 super-chunk rollups to `TelemetryHub`, and replace `OFFSET` session export with `(last_seen, sid)` keyset pagination.
3. **Wire-Snapshot Downsampling & O(1) Telemetry Rollups (`src/telemetry_hub.ts`, `src/live_trace_room.ts`):** Keep 100% of raw samples/sessions forever in SQLite + R2, cap the live WS `hello`/`snapshot` wire preview (`<= 720` envelope + `120` tail samples) so WS frames stay `< 150 KB` (`<< 1 MiB`) and `kv_state` stays `<< 2 MiB`, and maintain incremental `O(1)` session cohort counters.
4. **CI Cap & Regex Reconciliation (`tests/*.test.mjs`, `public/*`):** Fix `chaos_hardening.test.mjs:318` 2-digit version regex, unify split byte caps (`app.js` `132,000 B`, `tips.wasm` `380,000 B`, `ui.wasm` `16,384 B`, `tooltips.js` `24,000 B`, `app.css` `164,000 B` or extract lazy rules) in lockstep with `TRUST.md` / `meta.json`.

### Wave 2 — `P1` Performance, Routing & Scrollbar Fixes
5. **Browser `/?src=...` Deep-Link Boot + Strict `404` Routing + `/server.json` (`src/worker.ts`, `src/agent_interop.ts`, `public/app.js`, `wrangler.jsonc`):** Serve the SPA shell + auto-open `openLeanViewer` on document navigations to `/?src=...` (keeping JSON for `fetch` / `format=json`), return `404` instead of `302 -> /` on unknown subpaths (`/api/*`), and wire `/server.json` + `/control-cert.json` edge caching + module-scoped `env-manifest` projection cache.
6. **True 0 Hz `#graph` Idle, `device.lost` Fallback & Lazy `live_ui.js` Gate (`public/app.js`, `public/graph.js`, `public/lab_silicon.js`, `public/live_ui.js`, `public/telemetry_ui.js`):** Skip cold-boot `live_ui.js` fetch when no live stream is active, halt `#graph` WebGPU `rAF` when stationary, handle `device.lost`, stop hidden-tab `lab_silicon.js` `rAF`, prune expired glow maps, and cap/virtualize `#sessions-body`.
7. **Horizontal Overlay Scrollbar Discovery (`public/scrollbar.js`, `public/scrollbar.css`):** Wake `axisX` on bottom-edge pointer proximity (`r.bottom - 18`) and widen interactive scrollbar hit rails to `18 px`.

### Wave 3 — `P2 / P3` Responsive Layout, Async Races & A11y Polish
8. **Desktop `1280 px` & Mobile `390 / 768 px` Layout Polish (`public/app.css`, `public/lab.js`, `public/control_ui.js`, `public/index.html`):** Fix `1280 px` footer & expanded `STATS` KPI clipping, convert mobile `#lab` 9 sub-tabs to a horizontal scroll strip, enlarge mobile touch targets (`>= 32 px`), sync `#lab` Tab 1 (`374.9 KB gz · 768 decls`) and `#control` Track 5A/5B explainer banner, add `"Copied ✓"` feedback on `Agent Prompt`, add request-ID race guards to `lean_viewer.js` / `#verify`, lift `--ink-3` contrast to `#738096`, and respect `prefers-reduced-motion` across canvas loops.
