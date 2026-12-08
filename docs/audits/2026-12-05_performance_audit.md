# PhysProof Live — Chrome V8, Blink DOM, Telemetry & Edge Performance Audit

**Target:** `https://physproof.thisness.us/` (`physproof-live` `v0.12.5`)  
**Methodology:** Live production telemetry query (`/?log=sessions|telemetry|builds|archive`), headless Chrome CDP (`v8` CPU Profiler, `Tracing` with `v8.gc` + `devtools.timeline` + invalidation tracking, `Performance.getMetrics`, `Memory.getDOMCounters`, V8 precise JS coverage, Blink CSS rule usage, trusted `Input.dispatchMouseEvent` CWV/INP/CLS), Cloudflare edge header probing, and full codebase inspection. *(All synthetic `POST /` beacons were locally intercepted via CDP `Fetch` so zero test data polluted production `TelemetryHub`.)*

---

## Executive Verdict

The core `INDEX` cold boot (`physproof.wasm` SIMD128 + fixed 52-row `contain: strict` virtual table) is genuinely fast: **`0.0001` cold CLS**, **`10–20 ms` JS/Wasm boot**, **`1.7–2.0 MB` JS heap**, **`16–24 ms` trusted-click INP**, and **`0` LoAFs** during search and rapid virtual scrolling.

However, live production telemetry and Chrome V8/Blink profiling exposed **critical regressions in `#graph`, `#live`, `#telemetry`, `#soc`, and Cloudflare edge caching** that explain the real-world spikes seen in production sessions (**up to `92,065` LoAFs, `1,896 ms` INP, `1.85` CLS, `2.94 s` LCP, and `66.2 MB` heap**):

> [!CAUTION]
> **Top 4 Production Bottlenecks (Verified Live in Chrome V8 & Blink)**
> 1. **Silent WebGPU WGSL Compilation Crash on `#graph`:** All 4 WGSL shaders use `meta: u32`, which is a reserved WGSL keyword in modern Dawn/Tint. Chrome silently fails `createShaderModule()` and falls back to **Canvas 2D**, burning **`1,387 ms` JS + `2.8M` array allocations/sec + `73` V8 GC pauses in 3.5 s**.
> 2. **`O(N²)` 94k-Event Hydration & `133M`-Call `Proxy` Storm (`#live` & `#graph`):** `room=main` now holds **`94,096` events**. Opening `#graph` or `#live` fires ~94 sequential fetches, rebuilding the entire virtual list + re-running `filter_v2` + `.split('\n')` on every 1,000-event page (**16 LoAFs up to `121.8 ms`** in 5 s), while `graph.js::resolveModuleId()` linearly scans all 1,425 `rows` through the V8 `Proxy` trap without caching misses (**`795 ms` self-time** across `resolveModuleId` + `Proxy.get`).
> 3. **Duplicate Event Listener Leak & Broken Toggle Bug (`setLiveMode`):** `app.js:2892–2930` re-attaches `click` listeners inside `setLiveMode()` on every mode click. Six mode clicks leaked **`+99` listeners** and turned a single `THINK` filter click into **`28.7 ms`** of synchronous 7× redundant `refilterAllLiveRooms()` calls (and silently breaks toggling on odd click counts).
> 4. **Edge Caching & Broadcast Amplification:** Cloudflare's 4-hour Browser Cache TTL rewrites `GET /`'s `max-age=15` to **`max-age=14400` on cache HIT**, while `worker.ts` treats `?v=` as `bypassCache`, forcing **`Cache-Control: no-store`** on `/soc.wasm?v=0.12.5`. Meanwhile, `LiveTraceRoom` broadcasts the **entire `95 KB+` `BuildSnapshot` JSON every 500 ms** instead of incremental sample deltas.

---

## 1. Core Web Vitals & Real Production Telemetry Summary

### A. Live Production Sessions (`GET /?log=sessions&limit=50`, active 240Hz desktop GPU benchmark sessions)

| Metric | Cold `INDEX` (CDP) | Real Production Range (Active Tabs) | Rating | Root Cause |
| :--- | :---: | :---: | :---: | :--- |
| **TTFB** | `46–51 ms` (HIT) / `210–375 ms` (MISS) | `22 ms – 320 ms` | Good | `caches.default` 15 s TTL expires to 5 DO RPCs + R2 |
| **FCP** | `640 ms` | `296 ms – 764 ms` | Good | Render-blocking `app.css` (`87.6 KB`, 84% unused) |
| **LCP** | `728 ms` (`SPAN#.c-desc`) | `368 ms – 2,936 ms` | Needs Improvement (p95) | Late text paint when TTFB misses + `/physproof.bin` (`101 KB` zstd) |
| **CLS** | `0.0001` (boot) / `0.00046` (trusted clicks) | `0.0001 – 1.8481` | **Poor (on hash/async)** | Async ROM/conveyor/rig-strip expansion (`0.44–0.82`) + non-windowed CLS sum in `telemetry.js` |
| **INP** | `16–40 ms` (isolated clicks) | `0 ms – 1,896 ms` | **Poor (under load)** | Main-thread stalls during 94k hydration + `setLiveMode` listener multiplication + Canvas2D fallback |
| **LoAFs** | `2` (boot) / `16` (5 s in `#live`) | Up to **`92,065` LoAFs** (`Session A`) | **Poor** | Continuous Canvas2D + per-page `O(N²)` `rebuildIndexAndOffsets` + 500 ms full `BuildSnapshot` DOM rebuilds |
| **JS Heap** | `2.02 MB` (boot) → `18.9 MB` (post-GC) | `6.18 MB – 66.21 MB` | Needs Improvement | Unbounded 94k JS objects + duplicate `recentMainTraceEvents` + bump-only `log.wasm` arenas |

### B. Live Chrome CDP Profile Across Every View (1920×1080, RTX 5090)

| Phase / View | Script (ms) | Total Task (ms) | Layout (cnt / ms) | RecalcStyle (cnt / ms) | LoAFs (max ms) | JS Heap (MB) | Blink Nodes | JS Listeners |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Cold Boot (`INDEX`)** | `20.3` | `169.0` | `9` (`50.3`) | `36` (`24.1`) | `2` (`87.5`) | `2.02` | `5,300` | `397` |
| **`INDEX` Search + Scroll** | `4.5` | `63.0` | `12` (`38.6`) | `14` (`2.5`) | `0` (`0`) | `1.73` | `5,960` | `397` |
| **`#graph` (4 s)** | **`1,387.3`** | **`2,432.2`** | `27` (`16.1`) | `29` (`2.8`) | **`4` (`111.5`)** | **`22.92`** | `5,771` | `515` |
| **`#live` over `#graph` (5 s)** | **`1,619.1`** | **`3,657.2`** | **`136` (`41.8`)** | **`469` (`31.0`)** | **`16` (`121.8`)** | `22.08` | `5,441` | `493` |
| **`#telemetry` (5 s)** | `15.2` | `923.6` | `31` (`47.1`) | **`587` (`186.9`)** | `0` (`0`) | `17.34` | `7,088` | `528` |
| **`#riscv` (3 s)** | `1.7` | `69.9` | `5` (`27.1`) | `11` (`4.1`) | `0` (`0`) | `17.91` | **`11,513`** | `561` |
| **`#soc` (3.5 s, idle)** | `233.2` | `531.3` | `10` (`24.5`) | `16` (`3.4`) | `0` (`0`) | `19.66` | `9,805` | `607` |
| **`VERIFY KERNEL` (over `#soc`)** | `201.6` | `431.0` | `6` (`14.1`) | `7` (`0.9`) | `0` (`0`) | **`34.26`** | `10,143` | `635` |
| **Return `INDEX` + `window.gc()`** | `1.1` | `84.8` | `2` (`3.2`) | `5` (`3.1`) | `0` (`0`) | **`17.95`** | **`10,146`** | **`635`** |

---

## 2. Prioritized Findings & Root-Cause Evidence

### P0 — Critical Performance & Reliability Bugs

#### 1. WebGPU WGSL Reserved Keyword Crash in `#graph` (High Impact)
- **Evidence:** Console logs captured during CDP run:
  ```text
  WebGPU fallback: Error while parsing WGSL: :6:3 error: 'meta' is a reserved keyword
    meta: u32,
  WebGPU init skipped: WGSL compute error: 'meta' is a reserved keyword
  ```
  `#graph` status confirmed: `Canvas 2D · 1,429n · 3,179e · 176 FPS`.
- **Code Location:** [graph.js](../../public/graph.js#L53), [L146](../../public/graph.js#L146), [L281](../../public/graph.js#L281), [L382](../../public/graph.js#L382) (`struct` field named `meta: u32`).
- **V8 Engine Impact:** Falling back to Canvas 2D triggers **`69 MinorGC` + `4 MajorGC` pauses in 3.5 s (~21 GCs/sec)** because `drawOverlay()` ([graph.js](../../public/graph.js#L2386-L2540)) allocates `~11,734` temporary `[x, y]` arrays (`toPx()`, `bezierCpu()`) and `768` `rgba(...)` strings per frame at 240Hz, plus issues `3,179` individual `beginPath()`/`stroke()` calls per frame (`1,156.6 ms` JS self-time in 4 s).
- **Fix:**
  1. Rename WGSL struct field `meta` → `flags_meta` in all 4 shaders and their references.
  2. Optimize the Canvas 2D fallback (for non-WebGPU devices): eliminate `[x, y]` array allocations (inline scalar math), pre-bucket edges by `strokeStyle` into 4–6 batched paths instead of 3,179 separate `stroke()` calls, and pause `#graph` when the `#live` drawer covers it on compact screens (or cap idle overlay redraws when no camera/pulse/particle delta occurred).

#### 2. `O(N²)` 94,000-Event Hydration Storm & `Proxy` Trap Bottleneck (High Impact)
- **Evidence:** `room=main` holds **`94,096` events**. Simply visiting `#graph` or `#live` triggered **36 sequential `GET /?log=live&room=main&before_seq=...&limit=1000` fetches** in 9 seconds, generating **16 LoAFs up to `121.8 ms`** (`Response.json.then` in `app.js`).
- **Three Compounding Root Causes:**
  1. **Unmemoized `O(N)` fallback scan through `Proxy`:** [graph.js](../../public/graph.js#L1249-L1260) `resolveModuleId()` falls back to scanning all `1,425` entries of `rows[i]` on every unmatched `ev.module`, invoking the `Proxy` getter at [app.js](../../public/app.js#L5284-L5294) millions of times (**`429.97 ms` in `resolveModuleId` + `365.25 ms` in `Proxy.get` + `143.96 ms` in `pulseKindForEvent`** in just 5 s!).
  2. **Full `O(N)` rebuild on every backfill page AND every single live arrival:** [app.js](../../public/app.js#L2092-L2258) `rebuildIndexAndOffsets()` runs on every 1,000-event backfill page (`94×`) and every live WebSocket frame (`flushFrame`), re-running `filterV2()`, copying `Uint32Array`, re-allocating `displayItems` objects, and running `text.split('\n')` inside `estimateItemHeight()` across all `N` events (`~4.5M` scans during full hydration), plus re-sorting `recentMainTraceEvents` on every backfill page ([app.js](../../public/app.js#L2705)).
  3. **Eager full-history download on `#graph`:** Opening `#graph` connects `mainLiveRoom` ([app.js](../../public/app.js#L2862)) and starts hydrating all 94,000 historical events even though `#graph` only needs recent activity and live deltas!
- **Fix (preserving 100% forever append-only, zero-truncation invariant):**
  1. **Memoize `resolveModuleId()`** (cache both hits and `-1` misses in a `Map`) and build a direct `suffixToId` map once at mount — eliminates `~800 ms` of V8 CPU immediately.
  2. **Replace `Proxy` on `rows` with an explicit `getRow(i)` helper** (or eagerly decode the ~1,425 lightweight rows once in `requestIdleCallback` — decoding 1,425 rows takes `<4 ms` once vs hundreds of ms of unoptimizable TurboFan Proxy traps!).
  3. **On-demand / viewport-driven backward paging + batched hydration:** Load the latest 300–1,000 events instantly on open; hydrate older pages lazily on scroll-down / `↓ #1` / search (or coalesce backfill commits every 5,000–10,000 events in `requestIdleCallback`, NEVER rebuilding all 94k items on every single 1,000-event page, and incremental-prepend on single live arrivals!). Do NOT hydrate 94k pages merely because `#graph` is open.
  4. **Move height estimation and folding into `log.wasm`** (or cache per-event line counts once at ingest instead of calling `text.split('\n')` repeatedly) and eliminate `recentMainTraceEvents.sort()` per page.

#### 3. `setLiveMode()` Event Listener Leak & Broken Filter Toggle (High Reliability Impact)
- **Evidence:** Live CDP test toggling `#live-mode-group` 6 times increased `JSEventListeners` by **`+99` listeners** (`520` → `619`) and caused a single click on `THINK` (`#live-cat-chips`) to spend **`28.7 ms`** processing (`7` duplicate `refilterAllLiveRooms()` runs!). Clicking an odd number of modes leaves an even number of handlers on `liveCatChipsEl` and `shortcutsBtn`, so toggling a chip or pressing `?` **flips it ON and immediately OFF in the same click**.
- **Code Location:** [app.js](../../public/app.js#L2887-L2930) duplicates the exact listener registration block already wired once in `wireEvents()` ([app.js](../../public/app.js#L4708-L4751)).
- **Fix:** Delete lines `2887–2930` inside `setLiveMode()`.

#### 4. Cloudflare Cache-Control Mismatch & Broken `?v=` Cache Bypass (High Reliability + TTFB Impact)
- **Evidence from live edge probes:**
  - `GET /` returned `Cache-Control: public, max-age=15, stale-while-revalidate=300` on `X-Edge-Cache: MISS` (`374.9 ms`), but **`Cache-Control: public, max-age=14400, stale-while-revalidate=300` (4 hours!)** on `X-Edge-Cache: HIT` (`46.3 ms`) because the Cloudflare zone's default 4h Browser Cache TTL overrides lower `max-age` on cached responses. Same for `/physproof.bin` (`max-age=14400`) and `/soc-die.bin` (`max-age=14400`).
  - `GET /soc.wasm?v=0.12.5` returned **`Cache-Control: no-store`** (`111.1 ms`) because [worker.ts](../../src/worker.ts#L879), [L935](../../src/worker.ts#L935), [L969](../../src/worker.ts#L969), [L1004](../../src/worker.ts#L1004), [L1044](../../src/worker.ts#L1044) set `bypassCache = url.searchParams.has('v') || url.searchParams.has('nocache')` — disabling both edge and browser caching whenever `assetUrl()` appends `?v=0.12.5`!
  - `public/_headers` sets `max-age=60, must-revalidate` on `/*.js` and `/*.css`, even though `app.js?v=0.12.5`, `app.css?v=0.12.5`, and all lazy modules are already version-busted via `ASSET_REV`.
  - `GET /soc-die.bin` (`159.4 KB`) is served with `Content-Type: application/octet-stream` and **`Content-Encoding: null` (uncompressed)**, whereas `application/x-protobuf` (used by `/physproof.bin` and `/graph.bin`) receives Cloudflare Brotli/Zstd compression automatically (~55–65% smaller wire transfer!).
  - `https://static.cloudflareinsights.com/beacon.min.js/...` fails on **every page load** because Cloudflare's auto-injected Web Analytics script violates the strict `script-src 'self' 'wasm-unsafe-eval'` CSP.
- **Fix:**
  1. Remove `url.searchParams.has('v')` from `bypassCache` in `worker.ts` (keep only `nocache`, and include `?v=` in the cache key or treat `?v=` as immutable!).
  2. Set Cloudflare Zone Browser Cache TTL to **"Respect Existing Headers"** (and disable auto-injected Web Analytics beacon on the zone since `telemetry.js` + Workers Analytics Engine already collects richer telemetry).
  3. Serve `/soc-die.bin` as `application/x-protobuf` (or pre-compressed) so Cloudflare applies `zstd`/`br`.
  4. Increase versioned asset TTLs (`?v=${ASSET_REV}`) to `public, max-age=31536000, immutable`, and pass `?v=${ASSET_REV}` consistently to `telemetry.js`, `graph.wasm`, `riscv.wasm`, and `kernel.wasm`.
  5. Deduplicate `/proofs.json`, `/tags.json`, and `/soc.json` fetches (currently fetched 2–3× across `boot()`, `graph.js`, `soc_ui.js`, and `kernel_ui.js`).

---

### P1 — Medium-High Impact (DOM, Style Thrash, Memory, Backend Bandwidth)

#### 5. `587` Style Recalculations & `6,250` Layout Add/Remove Churn in `#telemetry` + 500 ms Full `BuildSnapshot` Broadcasts
- **Evidence:** In 5 s on `#telemetry`, Blink ran **`587` style recalculations (`186.9 ms`)** and **`3,378` added / `2,872` removed layout nodes**. Invalidation tracing pinpointed:
  - `renderTelEventsWindow()` ([app.js](../../public/app.js#L4196-L4237)) & `renderVisibleWindow()` ([app.js](../../public/app.js#L2272-L2339)): tear down and recreate every visible row via `replaceChildren(frag)` on every scroll/update (plus `renderVisibleWindow()` reads `node.offsetHeight` immediately after mutating DOM → forced synchronous layout!).
  - `renderBuildTelemetry()` ([app.js](../../public/app.js#L3425-L3712)): rebuilds all `<option>` tags (`FlatTreeChange (OPTION): 90`), KPI cards, spec grid, module table, and draws 4 `<canvas>` sparklines on every 500 ms build tick — **even when `#telemetry` and `#live` are hidden**, and uses `Math.max(...samples.map(...))` (which throws `RangeError: Maximum call stack size exceeded` if a long run exceeds ~120k samples).
  - `renderTelemetryTables()` ([app.js](../../public/app.js#L3981-L4105)): rebuilds all `N` session `<tr>` rows (`N × 9` cells) and all 7 breakdown cards unvirtualized every 250 ms.
  - `pulseIndexLivePreset()` ([app.js](../../public/app.js#L2787)): executes `void colPresetLiveBtn.offsetWidth;` (forced synchronous reflow) on every live batch.
  - **Backend amplification:** [live_trace_room.ts](../../src/live_trace_room.ts#L920-L951) calls `readBuildSnapshot()` (running 4 correlated subqueries × 28 runs = 112 subqueries + reading all historical samples) and broadcasts the entire **`95 KB+` `BuildSnapshot`** to every WS viewer AND copies it via RPC to `TelemetryHub.recordBuild()` every 500 ms!
- **Fix:**
  1. Broadcast lightweight incremental `build_delta` frames (`{ run_id, sample, module, summary }`) over WebSocket and DO RPC; only send full `BuildSnapshot` on initial `hello` or run switch.
  2. Guard `renderBuildTelemetry()` DOM/canvas work behind visibility checks (`currentMode === 'telemetry'` / `!livePaneEl.hidden`) and update existing DOM nodes/textContent in place instead of `replaceChildren()` on `<select>`, KPI cards, and spec cells.
  3. Virtualize `sessionsBody` and use a fixed reusable DOM slot pool (like `INDEX`'s 52-row pool) for `#live` and `#telemetry` streams; replace `Math.max(...arr)` with a scalar loop.
  4. Replace `live-row-dissolve` animating non-composited `background-color` + `box-shadow` ([app.css](../../public/app.css#L1286-L1299)) with a composited `opacity` pseudo-element.

#### 6. Direct-Hash / Async CLS & Inaccurate `telemetry.js` CWV Metrics
- **Evidence:**
  - Opening `#riscv` shifts `.rv-grid` down `58 px` (`CLS = 0.824`) when `lean-os.json` unhides 6 ROM buttons (`#rv-rom-s3-opt`..`#rv-rom-iso-base`) and wraps `.graph-bar`.
  - Opening `#soc` shifts `.soc-grid` down `64 px` (`CLS = 0.444`) when `#soc-conveyor` expands from `0 px` to `64 px` after `soc.json` arrives.
  - Opening `#live` or `#verify` in flex layout squeezes sibling panes (`0.116–0.676` if triggered asynchronously / via hash).
  - **Telemetry measurement bugs in [telemetry.js](../../public/telemetry.js):**
    1. `observe('layout-shift')` ([L292-L294](../../public/telemetry.js#L292-L294)) sums every shift forever instead of the W3C **max 5 s session window** (1 s gap) — inflating long-tab CLS to `1.85+`.
    2. `observe('event')` ([L295-L297](../../public/telemetry.js#L295-L297)) omits `durationThreshold: 16` (Chrome defaults to `104 ms`!), hiding all interactions between `16–104 ms` as `0 ms`.
    3. `probeGPU()` ([L193-L249](../../public/telemetry.js#L193-L249)) runs `requestAdapter({ powerPreference: 'high-performance' })` + creates/destroys a WebGL2 context right after boot — waking discrete GPUs on Optimus/Apple laptops (`5.8 ms` JS + `25–132 ms` GPU IPC) just to view static `INDEX`.
    4. `vitals` / `leave` beacons can fire before `boot` resolves (`measureHz(22)` + `getHighEntropyValues`), creating `"Unknown" / 0 Hz / 0 ms` ghost session rows (seen in 8 of the top 20 recent sessions).
- **Fix:**
  - Reserve fixed `min-height` on `#soc-conveyor` (`64 px`), `.rv-rom-group` bar, and `#live-rig-strip` (or keep `#rv-rom-*` visible with disabled placeholders until `lean-os.json` hydrates).
  - Implement W3C session-window CLS + `durationThreshold: 16` INP in `telemetry.js`, wait for `boot` before emitting `vitals` (or include UA fallback in `leave`), and remove `powerPreference: 'high-performance'` from passive boot GPU probing (or defer until `#graph`/`#soc` opens).

#### 7. Idle 240Hz rAF Loop in `#soc` & Unchecked `soc_ui.js` WebGPU Fallback
- **Evidence:** Sitting completely idle on `#soc` (`WFI HALTED · clk 168`) executed **`664` `FireAnimationFrame` ticks in 3 s (`227.4 ms` JS + `32 ms` PrePaint)**, spending `73.6 ms` in `renderStageFrame`, `46.5 ms` in `ctx.measureText`, `31.5 ms` in `ctx.fillText`, and `16.1 ms` in `getBoundingClientRect` — and stayed running even while `VERIFY KERNEL` drawer was open on top.
- **Code Location:** [soc_ui.js](../../public/soc_ui.js#L1863-L2458) (`tick` always schedules next rAF; `ellipsize()` calls `ctx.measureText()` inside a `while` loop every frame; `initWebGpu` line 703 returns `false` without calling `setFallback()`).
- **Fix:** Make `#soc` **demand-driven** (render on state change, pointer hover/click, zoom, or while `autoRunning || anyPulse > 0.005 || firewallAnimActive`), cache ellipsized block labels per `(cssW, cssH)`, and pause when hidden/occluded.

#### 8. Cold-Boot JS/CSS Payload Bloat & DOM Size
- **Evidence (Exact V8 & Blink Coverage on Cold `INDEX` Boot):**
  - `public/app.js`: `200.3 KB` raw (`54.5 KB` zstd) — **`63.6%` (`127.3 KB`) unused on cold boot** because `#live`, `#telemetry`, and Module Dossier live in `app.js` instead of lazy modules.
  - `public/app.css`: `87.6 KB` raw (`19.5 KB` zstd) — **`84.1%` (`73.7 KB`) unused on cold boot** (only `116` rules used) and **render-blocking** in `<head>`.
  - `public/tooltips.js` (`78.9%` unused) + `public/tips.wasm` (`109.1 KB` raw / `43.9 KB` zstd) are eagerly downloaded in `requestIdleCallback` ([app.js](../../public/app.js#L5322-L5325)) even if the visitor never hovers an element.
  - `public/index.html` (`56.2 KB` raw + `25 KB` boot JSON = `81.4 KB`) pre-mounts all 6 hidden views (`1,867` elements / `3,931` walk nodes / `5,300` Blink nodes at boot). Opening `#riscv` adds **`+1,485` elements (`+4,425` Blink nodes)** because `rv-disasm` renders all 216 instructions × 5 nodes unvirtualized and recreates all 1,074 elements on every `STEP`.
- **Fix:**
  - Split `app.js` into `app.js` (~60 KB core `INDEX`) + lazy `live_ui.js` and `telemetry_ui.js` (loaded only on first `#live`/`#telemetry` activation).
  - Split `app.css` into critical `core.css` (~15 KB) + lazy per-view CSS (or non-blocking `<link rel="stylesheet" media="print" onload>` / lazy stylesheet injection when mounting views).
  - Defer `tooltips.js` + `tips.wasm` strictly to first `pointerover`/`focusin` (remove the eager `requestIdleCallback` prefetch).
  - In `riscv_ui.js`, update only the active PC row class + changed GPR cells on `STEP` instead of rebuilding 1,074 disassembly nodes + 96 register nodes per step.

---

### P2 — Structural Hardening (Wasm Memory & Worker Reliability)

#### 9. `log.wasm` Bump-Only Arena Growth & Redundant Re-Sort/Re-Classify
- **Code Location:** [crates/physproof-log/src/lib.rs](../../crates/physproof-log/src/lib.rs#L134-L176) (`bump_alloc` never frees old buffers when `grow_buf` doubles; `STATE.classified_dirty = true` on every push triggers full `ensure_sorted()` + full `ensure_classified()` across all `N` records on `filter_v2`).
- **Fix:** Pre-reserve sensible initial capacities (or use a free-list / separate Wasm memories or fixed-block chunked arena) so linear memory doesn't leak 2×–3× on doubling, and incrementally classify/append when new `seq > STATE.max_seq`.

#### 10. `GET /?log=archive` Blocking Sync & `GET /` 15 s Cache Stampede
- **Evidence:** First `GET /?log=archive` call took **`8,291.7 ms`** (when a manifest was missing/syncing), while warm calls take `312.8 ms`. `GET /` cache MISS takes **`210–375 ms`** every 15 seconds per PoP because `caches.default` doesn't implement `stale-while-revalidate` in Workers and blocks on 5 DO RPCs + R2.
- **Fix:** Serve `GET /` with `s-maxage=60` (and purge via `PUT /` + ingest status transitions), or store a lightweight `meta + live status` summary in a single R2/KV/DO call instead of fanning out 5 parallel DO RPCs on every 15 s cache expiry.

---

## 3. Recommended Execution Roadmap

| Wave | Scope | Expected Quantified Impact |
| :--- | :--- | :--- |
| **Wave 1 (P0 Hotfixes — Fastest Win)** | 1. Fix WGSL `meta` → `flags_meta` in `graph.js` + optimize 2D fallback<br>2. Memoize `resolveModuleId()` + remove `Proxy` hot-path + stop eager 94k backfill on `#graph` + batch `#live` hydration<br>3. Delete duplicate listener block in `setLiveMode()`<br>4. Fix `?v=` `no-store` bug in `worker.ts`, `/soc-die.bin` protobuf compression, dedupe JSON fetches | Eliminates **100% of WebGPU crashes**, cuts `#graph` JS time by **>90%** (`1,387 ms` → `<100 ms`), drops GC pauses from **21/sec → ~0**, eliminates **`121 ms` hydration LoAFs**, fixes broken live filter chips |
| **Wave 2 (P1 Rendering & Telemetry)** | 1. Incremental `build_delta` WS/RPC frames + visibility-gated in-place DOM updates in `#telemetry`<br>2. Demand-driven `#soc` rAF loop + cached label ellipsis<br>3. Reserve heights for `#riscv`/`#soc`/`#live` async bars (0.000 CLS on direct `#hash`)<br>4. Fix `telemetry.js` W3C session-window CLS, `durationThreshold: 16` INP, lazy GPU probe, no ghost `Unknown` sessions | Eliminates **`587` style recalcs / `6,250` layout churn** in `#telemetry`, cuts `#soc` idle CPU from **~8% → 0%**, cuts WS build bandwidth by **>95%**, fixes production CLS/INP accuracy |
| **Wave 3 (P2 Bundle & Wasm Polish)** | 1. Split `live_ui.js` / `telemetry_ui.js` + critical CSS split + hover-only `tips.wasm`<br>2. Reusable DOM row pools in `#live`/`#telemetry` + in-place PC highlight in `riscv_ui.js`<br>3. Incremental `log.wasm` append/classify + chunked arena | Cuts cold-boot JS by **~60%** (`54.5 KB` → `~22 KB` zstd), critical CSS by **~80%** (`19.5 KB` → `~4 KB` zstd), trims post-visit DOM & heap by **>50%** |
