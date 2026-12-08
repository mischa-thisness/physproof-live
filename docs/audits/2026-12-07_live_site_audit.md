# PhysProof Live (`https://physproof.thisness.us/`) — Performance, Reliability & Telemetry Audit

**Audit Timestamp:** `2026-12-07 19:45–19:55 UTC`  
**Live Deployment:** Cloudflare Worker `physproof-live` v51 (`b96fe959`), Paid plan, `ASSET_REV = 0.13.10 → 0.13.11` (`origin/main` `362b584`)  
**Telemetry Coverage:**
- **Forever RUM Archive (`TelemetryHub` DO + R2):** `13,745` events across `98` unique sessions (`2026-12-05T07:24:30Z` → `2026-12-07T19:46:58Z`, `19.28 MB` NDJSON) + `13,692` Workers Analytics Engine rows
- **Cloudflare Infrastructure (70h Window):** `35,484` Worker invocations, `45,708` Durable Object invocations (`LiveTraceRoom` + `TelemetryHub`), `12,058` R2 operations, `44,432` Cloudflare zone requests, and 100%-sampled Workers Observability logs + 5% traces
- **Live Probes & Multi-View Browser Run:** `24` cold/warm HTTP endpoint probes + live Chromium session (`sid: <redacted>`, `1280×800`, `HTTP/3`) exercising all 6 views, `VERIFY KERNEL`, Module Dossier, and `STACK`

---

## Executive Verdict

Core runtime stability is **strong**: **0** Worker JS exceptions across `35,484` invocations, **0** Durable Object CPU/memory/fatal crashes, **100% HTTP 200** across all 24 production routes, **0** archive chunk sequence gaps across `206,096` archived live events and `13,559` archived telemetry events, and the P0 `O(1)` DO counter fix (`27b5f1c`) delivered a verified **99.5%–99.95% drop** in `LiveTraceRoom` SQLite `rowsRead` (`227.1M/hr → 123K/hr`).

However, telemetry uncovered **four P0 backend/scaling defects** and **four P1 telemetry/CWV/UX anomalies** actively degrading global TTFB, cold-boot speed, R2 efficiency, and reliability:

> [!CAUTION]
> **Hard Reliability Time Bomb (~4–5 Days):** `live:main` already has **`413` R2 archive chunks** (`~138 chunks/day`). `GET /?log=live&room=main&format=ndjson` fetches every chunk sequentially via `CORPUS_R2.get()` inside one Worker invocation ([worker.ts](../../src/worker.ts#L526-L539)). At Cloudflare's **1,000 subrequest hard cap**, full live NDJSON export will fail with HTTP 500 around `500,000` events (~4–5 days).

| Severity | Finding | Verified Telemetry Evidence | Primary Code / Config Location |
| :--- | :--- | :--- | :--- |
| **P0-1** | **Zombie `'running'` builds trigger 18.5× R2 write storm & `799 ms` DO CPU stalls** | `9,599` R2 `PutObject` (`3.40 GB` written vs `184 MB` bucket); `LiveTraceRoom` spikes `265–799 ms` CPU / `2.9–4.76 s` wall *after* P0 fix; `1.18M` `rowsRead` at `18:00Z` | [live_trace_room.ts](../../src/live_trace_room.ts#L1023-L1046) |
| **P0-2** | **`GET /` HTML bloated to `185.5 KB` (`63.2%` unused historical `recent_runs` JSON in `<head>`)** | `boot.build.recent_runs` (`153` runs) = `117,191 B` inside `<head>`; HTML grew `151 KB → 185.5 KB` in 24h (`+~15 KB/day` unbounded); `coldBootMs` p50 rose `35.6 → 67.0 ms` | [worker.ts](../../src/worker.ts#L439-L478), [live_trace_room.ts](../../src/live_trace_room.ts#L699-L744) |
| **P0-3** | **Full NDJSON export hits Cloudflare 1,000-subrequest wall in ~4–5 days** | `live:main` at `413` chunks (`206,096` events, `49.24 MB`) after 3 days (`+138 chunks/day`) | [worker.ts](../../src/worker.ts#L517-L545) |
| **P0-4** | **`GET /` misses always trigger failing R2 `NoSuchKey` + cross-region DO RPC (`20%` R2 error rate)** | `461` R2 `GetObject userError` (`19.6%` of reads) from missing `builds/lean-os-latest.json` (`+78 ms` US-West / `+150 ms` AMS); `AMS → LAX` DO RPC + `189 KB` `builds/latest.json` (`325 ms`) pushes external TTFB p90 to `1,077 ms` | [worker.ts](../../src/worker.ts#L430-L450) |
| **P1-1** | **95.9% of telemetry (`13,183/13,745`) is a 45s `vitals` flood + eager 14-page `#telemetry` hydration** | `0` `heartbeat` rows ever logged; `loafCount` hits `22,357` in 10h (`v0.13.10`) & `heapMB/4` oscillates across GC sawtooth; `#telemetry` fetches all `13,745` rows on open (`192K–258K` hourly DO reads) | [telemetry.js](../../public/telemetry.js#L428-L461), [app.js](../../public/app.js#L5200-L5237) |
| **P1-2** | **100% page-load CSP console error from Cloudflare `enable_js: true`** | Cloudflare Bot Management injects `1,114 B` inline `<script>` (`window.__CF$cv$params`) at line 955; blocked by `script-src 'self' 'wasm-unsafe-eval'` on every load | Zone `bot_management.enable_js` |
| **P1-3** | **Reproducible `CLS = 0.2118` & `INP = 1,024–2,000 ms` on view switches + `0.6365` mobile CLS** | 3 independent `1280×800` sessions hit exact `CLS = 0.2118` & `1–2 s` INP; real Android cellular session hit `CLS = 0.6365`, `LCP = 6.56 s`, `DNS = 3.54 s`; desktop late-LCP `5–10.4 s` | [app.js](../../public/app.js#L5200-L5237), [app.css](../../public/app.css) |
| **P1-4** | **53-minute headless datacenter bot fleet makes up `48.7%` of boots & skews KPIs** | `37/76` boot sessions from Singapore/Beijing/Meta cloud blocks (`6/16 COLLYER QUAY`, `ACEVILLE PTE.LTD.`) hitting every `53m ± 1m`; skews `WEBGPU` (`40%` vs `~95%` real) and `HTTP/3` (`62%` vs `~90%` real) | [telemetry_hub.ts](../../src/telemetry_hub.ts#L1174-L1241) |
| **P2** | **Laptop `1280×800` clipping (`#os`, `#live`, `#graph`), short `?v=` cache TTLs, eager manifests & `500 ms` KV rewrite** | `#os` clips 4 ROMs + 6 emulator buttons; `#live` clips `✕` & `SILICON`; `max-age=300` forces `304` on `?v=` assets; `app.js` eagerly loads `tags`/`proofs`/`soc.json`; `recordBuildDelta` rewrites full JSON every `500 ms` | [app.css](../../public/app.css#L2116-L2129), [_headers](../../public/_headers#L14-L22), [app.js](../../public/app.js#L6700-L6704), [telemetry_hub.ts](../../src/telemetry_hub.ts#L403-L431) |

---

## 1. Core Web Vitals & Real-User Telemetry Summary

Because **`48.7%` (`37/76`)** of booted sessions are automated headless browsers from cloud datacenters (see §4.4), raw site-wide aggregates severely distort human UX. Below are session-level RUM distributions segmented by **era** and **cohort** (local dev/human vs. external/cloud-dominated), alongside our live Chromium run (`Session D`).

| Metric | Live Browser Run (`1280×800`) | Local Human Sessions (`n=42–59`, p50 / p75 / p95) | External Sessions (`n=34`, p50 / p75 / p95) | Era Shift: Dec 5 → Dec 7 (p50) | CWV Rating (Human p75) |
| :--- | ---: | ---: | ---: | :--- | :--- |
| **TTFB** | `472.8 ms` *(cold miss)* | `72.4` / `278.9` / `423.6 ms` | `211.4` / `765.3` / `1,132.5 ms` | `49.1 → 204.9 ms` *(more ext + head bloat)* | **Good** (`<800 ms`) |
| **Cold Boot** (`coldBootMs`) | `27.4 ms` | `28.8` / `44.5` / `118.0 ms` | `85.4` / `143.6` / `287.7 ms` | `35.6 → 67.0 ms` *(regressing)* | **Needs Work** *(target `<20 ms`)* |
| **Wasm Search** | `100 µs` | `100` / `200` / `1,500 µs` | `300` / `300` / `700 µs` | `100 → 300 µs` | **Excellent** |
| **FCP** | `600 ms` | `456` / `600` / `816 ms` | `1,936` / `2,185` / `4,124 ms` | `428 → 1,527 ms` *(ext bot mix)* | **Good** (`<1.8 s`) |
| **LCP** | `600 ms` | `680` / `1,716` / `5,016 ms` | `2,060` / `2,328` / `6,564 ms` | `680 → 1,936 ms` | **Good** p75, **Poor** p95 (`>4 s`) |
| **CLS** *(Dec 7 era)* | `0.0003` boot → **`0.2118`** nav | Dec 5: `0.176`/`1.11` · Dec 7: **`0.000`/`0.086`/`0.288`** | `0.000` / `0.000` / `0.008` *(no interaction)* | **`0.176 → 0.000`** *(major v0.13 win!)* | **Good** boot, **Needs Work** post-nav |
| **INP** *(Dec 7, `n=10`)* | `64 ms` → **`1,024 ms`** | All: `992`/`1,808`/`2,016 ms` · Dec 7: `88`/`1,008`/`2,000 ms` | `80 ms` (`n=1`) | `1,896 → 88 ms` p50, **`1,008 ms` p75** | **Poor** (`>500 ms` at p75) |
| **LoAF Count** | `1` boot → `18` nav | `1` / `62` / `20,479` *(max `154,594`)* | `2` / `3` / `5` | Still up to **`22,357`** on Dec 7 | **Poor** on long-lived tabs |
| **JS Heap** | `7.23 → 18.24 MB` | `12.1` / `42.7` / `114.1 MB` *(max `171.5 MB`)* | `9.5` / `9.5` / `9.5 MB` | `11.8 → 9.5 MB` p50 | **Good** boot, spikes to `142–172 MB` |

> [!NOTE]
> **Real Mobile Cellular Outlier (`Session M`, `2026-12-07 01:19Z`):** Mobile Android handset (`448×874`, cellular network, `HTTP/3`) recorded **`DNS = 3,540 ms`, `TLS = 294 ms`, `TTFB = 875 ms`, `coldBootMs = 177.5 ms`, `FCP = 6,272 ms`, `LCP = 6,564 ms`, `CLS = 0.6365`**. That single real mobile visit proves that mobile layout stability (`0.6365` CLS after orientation/resize) and cellular first-load payload size (`185 KB` HTML + `128 KB` `physproof.bin` + eager JSONs) remain genuine bottlenecks.

---

## 2. Cloudflare Edge, Durable Objects & R2 Telemetry (70h Window)

### 2.1 Workers, Durable Objects & Storage Health

| Component | Metric (70h Window: `Dec 4 21:50Z → Dec 7 19:50Z`) | Status / Takeaway |
| :--- | :--- | :--- |
| **Worker (`physproof-live`)** | `35,484` req · **`0` JS errors** · `48,758` subreq · `114.16 s` total CPU · `296` `responseStreamDisconnected` · `167` `clientDisconnected` | Zero exceptions; disconnects are normal WS/stream client closes |
| **Worker Path Latency** | `POST /` (`14,530`): p50 `218 ms`, p95 `711 ms`, **max `4,760 ms`** · `GET /` (`2,090`): p50 `79 ms`, p95 `449 ms`, max `1,323 ms`, **p95 CPU `47 ms`** | `POST /` & `GET /` tails directly tied to P0-1 & P0-4 |
| **`LiveTraceRoom` DO** | `17,881` req · **`0` CPU/Mem/Fatal errs** · **`2,616,370,454` `rowsRead`** · `902,929` `rowsWritten` · `797.4 s` CPU · **`53.16 MB` SQLite** (`+16 MB/day`) | P0 fix cut `rowsRead` **1,858×**; storage growing fast |
| **`TelemetryHub` DO** | `27,827` req · **`0` CPU/Mem/Fatal errs** · `2,537,274` `rowsRead` · `95,915` `rowsWritten` · `160.3 s` CPU · **`17.51 MB` SQLite** (`+6.6 MB/day`) | Spikes to `192K–258K` `rowsRead/hr` on `#telemetry` opens |
| **R2 (`physproof-live-corpus`)** | **`692` objects / `184.2 MB`** stored · **`9,599` `PutObject` (`3.40 GB` written!)** · `1,891` `GetObject` OK (`490.7 MB`) · **`461` `GetObject` `userError` (`19.6%`!)** | **18.5× write amplification** + **20% missing-key reads** |
| **Cloudflare Zone** | `44,432` req · `1,684.7 MB` egress · `5.02%` zone cache hit (skewed by `16,073` `204` POST beacons & Worker-level `caches.default`) · `432` threats · `152` `404` · `316` `401` · `325` `429` · `13` `503` · `10` `530` | Active vulnerability scanners (`.env`, `/gcp-sa.json`, `/firebase-adminsdk.json`) |

### 2.2 Production Proof of the P0 `O(1)` Counter Fix — And What Remained

```mermaid
flowchart LR
  subgraph Pre["Before P0 Fix (27b5f1c)"]
    H16["Dec 7 16:00Z<br/>227.1M rowsRead<br/>55.7s CPU · 15.4K writes"]
    H17["Dec 7 17:00Z<br/>133.2M rowsRead<br/>37.3s CPU · 29.7K writes"]
  end
  subgraph Post["After P0 Fix (27b5f1c)"]
    H18["Dec 7 18:00Z<br/>1.18M rowsRead (-99.5%)<br/>21.5s CPU · 57.6K writes"]
    H19["Dec 7 19:00Z<br/>123K rowsRead (-99.95%)<br/>2.5s CPU · 10.3K writes"]
  end
  H16 --> H17 --> H18 --> H19
  H18 -. "Remaining bottleneck:<br/>syncArchiveToR2() re-reading<br/>8 zombie 'running' builds!" .-> Z["265-799ms CPU<br/>2.9-4.76s wall<br/>3.40 GB R2 PUTs"]
```

---

## 3. Deep Dive: P0 Bottlenecks & Scaling Risks

### P0-1 · Zombie `'running'` Colab Builds Drive 18.5× R2 Write Amplification (`3.40 GB`) & `799 ms` DO CPU Spikes
- **Root Cause:** In [src/live_trace_room.ts](../../src/live_trace_room.ts#L1023-L1046), `syncArchiveToR2()` loops over all `153` `build_runs` every 500 live events (`413` times so far) and re-archives every run matching `if (!already || run.status === 'running' || forcePartial)`. Because `8` stalled Colab runs died without sending a terminal `completed`/`failed` event, their SQLite `status` remains `'running'` forever (and `archived_build_<run_id>` is never written because line 1037 guards it with `if (run.status !== 'running')`).
- **Measured Impact:** Every 500 events, `LiveTraceRoom` re-executes `readBuildSnapshot(run.run_id)` for all 8 dead runs (including `1.85 MB` `colab-1796579568-6b18.json` — seen being re-PUT 5× in a 24h trace sample!), embedding all `153` `recent_runs` inside each snapshot, running Wasm CRC32 over multiple MBs, and overwriting R2. This directly caused:
  - `9,599` R2 `PutObject` calls writing **`3.40 GB`** for a `184 MB` bucket;
  - Post-fix `LiveTraceRoom.jsrpc` stalls of **`799 ms` CPU / `3.44 s` wall** (`18:19:58Z`), **`325 ms` CPU / `4.34 s` wall** (`18:10:21Z`), and **`298 ms` CPU / `2.95 s` wall** (`18:46:45Z`), blocking concurrent `POST /` ingests up to **`4.76 s`**;
  - The remaining `1.18M` SQLite `rowsRead` at `18:00Z`.
- **Fix:**
  1. Treat any `running` build with `Date.now() - run.updated_at > 10 * 60 * 1000` (10 min stale) as `stalled` inside `syncArchiveToR2()` (and seal its `doneKey` in `archive_state` once archived unless `updated_at` advances!). Track `archived_build_updated_at_<run_id>` instead of a boolean so active runs only re-archive when `run.updated_at` actually changed since last archive.
  2. Strip `recent_runs` from per-run archived JSON files (`archive/builds/<room>/<run_id>.json`) — each historical run archive should store only its own run metadata, samples, and modules, not a duplicate `117 KB` copy of all 153 other runs.

### P0-2 · `GET /` HTML Bloated to `185.5 KB` (`63.2%` Unused Historical `recent_runs` in `<head>`)
- **Measured Live Payload Breakdown of `GET https://physproof.thisness.us/` (`185,493 B` raw / `32,468 B` zstd):**
  - `boot.build.recent_runs` (`153` Colab build run summaries): **`117,191 B` (`63.2%` of total HTML!)**
  - Rest of HTML shell + CSS/DOM: `~65,120 B` (`35.1%`)
  - `boot.wasmB64` (inlined `physproof.wasm`): `3,606 B` (`1.9%`)
  - `boot.meta`: `3,357 B` (`1.8%`)
  - `boot.live` / `liveLeanOs` / `liveSoc` / `edge`: `809 B` (`0.4%`)
  - Cloudflare injected Bot JS (`window.__CF$cv$params`, blocked by CSP): `1,114 B` (`0.6%`)
- **Impact:** `<script id="ppl-boot">` sits at [index.html](../../public/index.html#L15) **inside `<head>` before `<body>`**. Every visitor downloads and synchronously `JSON.parse()`s `117 KB` of historical `#telemetry` build history before first paint, and `GET /` grows by `~15 KB/day` forever. `transferBytes` jumped from `18.7 KB` p50 (Dec 5) to `30.5 KB` p50 (Dec 7), pushing `coldBootMs` p50 from `35.6 ms` → `67.0 ms` (`28.8 ms` local dev vs `<20 ms` target).
- **Fix:** Remove `recent_runs` from `LiveTraceRoom.getBuildHeader()` ([live_trace_room.ts](../../src/live_trace_room.ts#L742)) and `readLatestBuildHeaderR2()` ([worker.ts](../../src/worker.ts#L313)) — or cap `GET /` boot to **active running builds only** (0–2 items, `<1 KB`). Full `recent_runs` already loads lazily via WebSocket/HTTP when the user opens `#telemetry`. This instantly cuts `GET /` raw HTML by **~63% (`185 KB → ~68 KB`)** and compressed wire size by **~55% (`32.5 KB → ~14 KB`)**.

### P0-3 · `GET /?log=live&room=main&format=ndjson` Hits 1,000-Subrequest Limit in ~4–5 Days
- **Evidence:** `archive/live/main/manifest.json` has **`413` chunks** (`500` events/chunk, `206,096` events, `49.24 MB`) after 3 days (`~138 chunks/day`). [src/worker.ts](../../src/worker.ts#L526-L539) executes one `CORPUS_R2.get(ch.key)` subrequest per chunk inside a single Worker request.
- **Impact:** At `1,000` chunks (~`500,000` events, ~4–5 days at current stream rate), Cloudflare Workers Paid enforces its **1,000 subrequests/invocation** ceiling and `GET /?log=live&room=main&format=ndjson` will permanently fail mid-stream. Additionally, [live_trace_room.ts](../../src/live_trace_room.ts#L1187-L1193) `JSON.parse()`s the entire growing `manifest` blob from SQLite on *every single live ingest* just to read `archived_up_to_seq`.
- **Fix:**
  1. Add **hierarchical daily / 10,000-event (or 25,000-event) compacted roll-up chunks** in R2 (still 100% immutable, append-only, CRC32-verified — e.g. seal 20×500-event chunks into a single `10,000`-event super-chunk, reducing `413` subrequests to `21` and scaling to `10,000,000+` events within 1,000 subrequests!), OR support cursor-ranged NDJSON chunks (`?log=live&format=ndjson&after_seq=...&max_chunks=500`).
  2. Persist `archived_up_to_seq` as a scalar integer column on `session_meta` (and on `TelemetryHub.counters`) so `ingest()` / `record()` never `JSON.parse()`s the multi-hundred-chunk manifest on hot paths.

### P0-4 · `GET /` Cold Misses Always Fire Failing R2 `NoSuchKey` + Cross-Region `LAX` DO RPCs
- **Evidence:** Distributed traces (in North America (`trace-a`) and `AMS` (`trace-b`)) show that on every `GET /` 30-second cache miss:
  1. Five DO RPCs fan out to `LiveTraceRoom` (`main`, `lean-os`, `soc`) pinned in `LAX` (`WNAM`).
  2. `leanOsStub.getBuildHeader()` returns `null` (zero `lean-os` build runs exist), causing [worker.ts](../../src/worker.ts#L446-L448) to unconditionally call `CORPUS_R2.get('builds/lean-os-latest.json')`, which throws **`The specified key does not exist` (`code 10007`)** (`+78 ms` in US-West, `+150 ms` in `AMS`). This generated **`461` R2 `GetObject userError`s (`19.6%` of all R2 reads)**.
  3. When `liveBuild` times out at `350 ms` (common cross-ocean, e.g. `AMS → LAX`), the fallback reads the full `189 KB` `builds/latest.json` (`325 ms` in `AMS`).
  4. Result: External TTFB hits `p75 = 765 ms`, `p90 = 1,077 ms`, `p95 = 1,133 ms`.
- **Fix:**
  1. Remove the `readLatestBuildHeaderR2(env, 'builds/lean-os-latest.json')` fallback (or write a tiny `null`/empty marker or only fall back to R2 when `liveBuild` *timed out*, not when the DO authoritatively returned `null`!).
  2. Increase `GET /` edge `s-maxage` from `30 s` to `120–300 s` (since `PUT /` already purges `ROOT_CACHE_PATH` and live status hydrates immediately over WebSocket/post-paint!) and move `liveState` / `build` snapshot out of the blocking SSR critical path or cache a compact `builds/header-latest.json` (`<1 KB`) in R2 so `GET /` never blocks remote PoPs on 5 `LAX` DO RPCs.

---

## 4. Interesting Anomalies Uncovered in Telemetry (P1)

### P1-1 · 95.9% of All Telemetry (`13,183 / 13,745`) Is a 45-Second `vitals` Flood + `22,357` LoAFs on `v0.13.10`
- **What Telemetry Shows:**
  - Out of `13,745` forever events, **`13,183` (`95.9%`)** are `kind: "vitals"`, **`0`** are `heartbeat` in Analytics Engine, and just **8 long-lived desktop tabs** account for **`11,346` events (`82.5%`)**, posting every `45.00 s` (`TelemetryHub` SQLite grew `8.74 → 17.51 MB` in 32h).
  - Why the v0.13.0 delta filter (`buildVitalsSig` in [telemetry.js](../../public/telemetry.js#L428-L461)) failed to suppress idle `vitals`:
    1. **`loafCount` climbs continuously on open tabs** — `Session A` hit **`154,594` LoAFs**, `Session B` hit `20,479`, and **today on `v0.13.10`**, `Session C` climbed from `26 → 22,357` LoAFs in `10 hours` (~0.62 >50ms main-thread stalls/sec on a desktop CPU + RTX 5090!).
    2. **`Math.round(heapMB / 4)` flips across GC sawtooth boundaries** — `heapMB_4MB_crossed` alone triggered **`3,569`** `vitals` POSTs (and `2,896` paired with `loafCount`), e.g. `Session C` oscillated `42.5 → 41.4 → 36.7 → 29.0 → 31.7 → 39.3 → 36.0 → 30.8 MB` every 45s even after `loafCount` stopped at `22,357`.
- **Compounding Server/Client Cost:** Unlike `#live` (which v0.13.0 converted to demand-driven scroll pagination), `#telemetry` ([app.js](../../public/app.js#L5200-L5237)) still eagerly loops `/?log=telemetry&before_seq=...&limit=1000` all the way to `#1` on every tab open — firing **`14` sequential HTTP requests**, reading **`13,745` DO SQLite rows per visit** (`TelemetryHub` spiked to `192K–258K rowsRead/hr`), and blocking the browser main thread.
- **Fixes:**
  1. In [telemetry.js](../../public/telemetry.js#L428-L429), bucket `loafCount` logarithmically (e.g., `Math.floor(Math.log2(loafCount + 1))`) and bucket `heapMB` coarsely (`Math.floor(heapMB / 32)` — or only emit `vitals` on `cls`/`inpMs`/`lcpMs` change or `>= 50%` heap growth), letting true `kind: 'heartbeat'` pings keep `ACTIVE NOW` fresh at 0 SQLite rows inserted.
  2. Convert `#telemetry` event hydration in [app.js](../../public/app.js#L5200-L5237) to **demand-driven scroll pagination** matching `#live` (initial 300 events from WS snapshot + on-demand older pages on scroll / search / `↓ #1`).
  3. Investigate what timer/WS handler causes continuous >50ms LoAFs on open tabs (`Session C` left on a live view while `lake build` streams events).

### P1-2 · Persistent CSP Console Error on 100% of Visits (Cloudflare `enable_js: true`)
- **Evidence:** Both our live browser audit and raw `GET /` inspection caught Cloudflare injecting a `1,114 B` inline script at line 955 (`window.__CF$cv$params={r:'…',t:'…'}`), which violates `script-src 'self' 'wasm-unsafe-eval'` on **every single visit** (`sha256-iu9uj1/JRv8AXcIUyRJgcNHlY862mj3CaKXXxQEH9ec=`).
- **Root Cause:** The Cloudflare zone has `bot_management.enable_js: true` (JavaScript Detections) and `email_obfuscation: "on"` (HTML body rewriter, unnecessary since zero emails exist on the site).
- **Fix:** Disable `enable_js` (or scope a Configuration Rule disabling Bot JS Detections & Email Obfuscation for `physproof.thisness.us`), eliminating 100% of CSP console errors and removing Cloudflare's HTML stream-rewriter latency on `GET /`.

### P1-3 · Reproducible `CLS = 0.2118` & `INP = 1,024–2,000 ms` on View Switches + Late `LCP = 5–10 s`
- **Evidence:**
  - **Exact `CLS = 0.2118`** occurred in **3 independent `1280×800` sessions on Dec 7**: our live audit `Session D` (`0.0003` boot → `0.0161` → **`0.2118`** + **`INP = 1,024 ms`**), `Session E` (`0` → `0.0461` → **`0.2118`** + **`INP = 2,000 ms`**), and `Session C` (`0.0003` → **`0.2118`**).
  - Because `0.2118` appears identically to 4 decimal places at `1280×800`, it is a deterministic asynchronous DOM height insertion (~`170 px` vertical shift) arriving `>500 ms` after a tab/view click (clearing Blink's `hadRecentInput` grace window) during `#telemetry` / `#os` / `#soc` / `VERIFY KERNEL` hydration.
  - **Late `LCP = 5.0–10.4 s`** despite fast `FCP = 624–888 ms` (`Session F`: `888 → 5,016 ms`; `Session G`: `748 → 9,232 ms`; `Session H`: `624 → 10,408 ms`): an un-interacted post-paint update (e.g. `JuliaMono-Lean` webfont swap or background manifest enrichment re-rendering a larger text block) is firing a late LCP entry seconds after first paint.
- **Fix:** Reserve explicit `min-height` on async view panels (`#build-instance-tabs`, `#tel-build-card`, `#rv-disasm`, `#soc-conveyor`), yield between chunks during `#telemetry` / `log.wasm` / view mount work to eliminate `1–2 s` INP blocks, and check `font-display: optional` or size-adjusted fallback metrics for `JuliaMono-Lean` so late font swaps don't trigger 5–10 s LCP repaints.

### P1-4 · Automated 53-Minute Headless Bot Fleet Accounts for `48.7%` of Boots & Distorts Telemetry KPIs
- **Evidence:** `37` of `76` boot sessions (`48.7%`) originate from cloud/datacenter networks executing full JS + Wasm:
  - **Clockwork Scraper Fleet (`27` sessions):** `16 COLLYER QUAY` / `6 COLLYER QUAY` / `ACEVILLE PTE.LTD.` / `Tencent Cloud` rotating `SIN`, `HKG`, `SJC`, `NRT` **every `52m47s–54m48s`** with randomized Chrome versions (`148.0.7741.0`–`150.0.7871.119`), randomized viewports (`1260×1031`–`1397×1162`), `webgpu: false`, empty `glRenderer` (or SwiftShader), and `2` events (`boot` + `gpu`). Six `ACEVILLE` visits use `HTTP/1.1` with uncompressed `151–179 KB` `transferBytes`.
  - **Other Bots (`10` sessions):** `Meta Platforms Ireland Limited` (`3` sessions, link previewer), `HeadlessChrome 116` (`AMS`/`Guangzhou`), `AWS Jakarta`, plus automated credential scanners hitting `.env*`, `/gcp-sa.json`, `/firebase-adminsdk.json`, `/wlwmanifest.xml` (`432` zone threats), and `30` legacy hits to `/api/live/status`.
- **Impact:** Skews `#telemetry` KPIs (`WEBGPU 40%` vs `~95%` real human browsers; `HTTP/3 62%` vs `~90%` real; external `FCP`/`LCP` `1.94 s / 2.06 s` vs `456 ms / 680 ms` local).
- **Fix:** Tag suspected headless/datacenter sessions (`HeadlessChrome`, `SwiftShader`, empty `glRenderer` + cloud ASN, or `event_count <= 2` zero-interaction bots) with an `is_bot` flag in `TelemetryHub` and provide a **`HUMAN ONLY | ALL`** toggle (defaulting KPIs to human browsers while keeping 100% forever raw logs!).

---

## 5. Additional Reliability, Caching & UX Findings (P2)

1. **Laptop `1280×800` Layout Clipping (Verified Live in Browser):**
   - **`#os` (`#riscv-view`):** Top control bar overflows horizontally, pushing 4 ROM buttons (`ISOLATION OPT/BASE`, `SUPEROPT`, `BASELINE`) and 6 core emulator controls (`STEP`, `RUN TO WFI`, `AUTO-STEP`, `RESET`, `VIEW RTL DIE`, `LIVE FEED`) off-screen behind `#rv-status`. Fix: allow wrapping or add visible scroll/overflow affordance on `#riscv-view .graph-ctrls` ([app.css](../../public/app.css#L2116-L2129)).
   - **`#live` drawer (alongside `#graph`):** Clips `SILICON`, the `✕` close button, and `BUILT`/`ERR/SORRY` filter chips off-screen, squeezes the 3rd parallel stream column (`SILICON // SOC`), and causes `#graph`'s `KEY` legend to collide with the `STATUS` callout.
2. **Short Cache TTLs on Version-Busted `?v=` Assets:**
   - [public/_headers](../../public/_headers#L14-L22) serves `/*.js` and `/*.css` with `max-age=300, must-revalidate` and `/*.wasm` with `max-age=3600, must-revalidate`, forcing HTTP `304` revalidations every 5 minutes (observed live on `kernel_worker.js?v=0.13.10`) even though `src/worker.ts` already appends `?v=${ASSET_REV}` to every asset URL. Raising TTLs (or setting `max-age=31536000, immutable` when `?v=` is present) cuts repeat-visit RTTs to zero.
3. **Eager Post-Boot Manifest Fetches & Preload/Beacon Abort Noise:**
   - [public/app.js](../../public/app.js#L6700-L6704) eagerly downloads `/tags.json` (`42 KB` zstd), `/proofs.json` (`4 KB`), and `/soc.json` (`8 KB`) on every cold load (even when the visitor never opens a dossier, `#soc`, or `VERIFY KERNEL`). Deferring `proofs.json`/`soc.json` to `requestIdleCallback` or view activation restores the strict lazy-load invariant.
   - Browser DevTools logged `5` `resourceType: "other"` `net::ERR_ABORTED` notices (`physproof.bin`, `tags.json`, `proofs.json`, `soc.json`, `soc-die.bin` — duplicate/superseded hints while the actual `fetch` succeeded `200`) and `5` `POST /` `204` beacon `ERR_ABORTED` entries on rapid navigation.
4. **Heavy `500 ms` SQLite JSON Rewrites in `TelemetryHub.recordBuildDelta()`:**
   - [src/telemetry_hub.ts](../../src/telemetry_hub.ts#L403-L431) reads, `JSON.parse()`s, appends 1 sample, `JSON.stringify()`s, and rewrites the entire multi-hundred-KB `latest_build` JSON blob in `kv_state` on **every 500 ms Colab tick**. Keep `latest_build` in DO instance memory and flush to SQLite only every 5–10 s or on module/status transitions (since `LiveTraceRoom` is already the durable SQLite source of truth!).
5. **Benign Historical Data-Integrity Artifacts (Verified Zero Loss):**
   - `TelemetryHub` has a 24-ID `seq` jump (`895 → 920`) at the exact Day-1 Analytics Engine backfill boundary (`12-05 12:48:53 → 12:49:38`, `45.0 s` apart — zero lost events) and `1,000` rows (`seq 920..1919`) with empty `payload_json` from before the `12-05 18:46:38Z` `ALTER TABLE` migration (all scalar columns + `summary` remain intact).
   - `LiveTraceRoom` `build_runs` shows `153` historical Colab runs (`32 ok · 0 live · 8 stalled · 113 fail` — 74% failure rate reflects rapid `colab-check-*` Lean proof iteration rather than site infra issues).
   - Note: Local workspace `main` is 1 commit behind `origin/main` (`362b584`, `0.13.11`, already live in production).

---

## 6. Prioritized Action Plan

| Priority | Action | Estimated Impact |
| :--- | :--- | :--- |
| **1 (P0)** | Guard `syncArchiveToR2()` against re-archiving stale `'running'` builds + omit `recent_runs` from per-run R2 archives | **-95% R2 write churn (`3.4 GB → <150 MB`)**, eliminates `799 ms` DO CPU & `4.7 s` ingest stalls |
| **2 (P0)** | Remove `recent_runs` (`117 KB`) from `GET /` `ppl-boot` JSON; keep only active running build(s) | **-63% `GET /` HTML size (`185 KB → ~68 KB`)**, stops unbounded daily HTML bloat, restores `<20 ms` cold boot |
| **3 (P0)** | Compact `live:main` R2 archive into `10K`-event super-chunks (or cursor-chunked NDJSON export) + cache `archived_up_to_seq` scalar | Prevents **hard HTTP 500 failure in ~4–5 days** at 1,000 subrequests; removes `70 KB` `JSON.parse` per ingest |
| **4 (P0)** | Stop falling back to nonexistent `builds/lean-os-latest.json` on authoritative `null` + raise `GET /` `s-maxage` to `120–300 s` | Eliminates **461 R2 `NoSuchKey` errors (`20%` of reads)** and cuts global cold TTFB p90 from `1.08 s` to `<200 ms` |
| **5 (P1)** | Coarsen `loafCount`/`heapMB` buckets in `telemetry.js` + make `#telemetry` event history demand-driven like `#live` | Cuts idle telemetry rows by **~90%**, drops `TelemetryHub` hourly read spikes by **~95%**, fixes `#telemetry` INP freeze |
| **6 (P1)** | Disable Cloudflare Zone `enable_js` (and `email_obfuscation`) on `physproof.thisness.us` | Eliminates **100% of CSP console errors** and HTML stream-rewriter latency |
| **7 (P1)** | Fix `0.2118` post-nav CLS (`min-height` on async panels), mobile `0.6365` CLS, `1280×800` `#os`/`#live` clipping, and add `HUMAN ONLY` KPI filter | Restores `<0.05` CLS across all views/devices, unblocks `#os`/`#live` controls on laptops, and cleans `#telemetry` KPIs |
