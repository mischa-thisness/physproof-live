# Executive Council Decision Record — PhysProof Live Redesign Architecture & `/grill-me` Handoff

> **Session:** `CNL-20261208-E8E3` · **Date:** `2026-12-07` · **Verdict:** `APPROVE_WITH_GATES` (`90%` · Consensus `5/5`) · **Door:** `hybrid` · **Revisit:** `2027-01-06`

---

## 1. Bottom-Line Ruling & Door Classification

> **Bottom-Line Ruling:** **APPROVE WITH HARD GATES** a contract-first, surgical `#000000` OLED precision-instrument refit of `physproof.thisness.us`. **Reject** collapsible left rails, 10–15-way per-view CSS splitting, and lazy HTML mounting of existing views. Ship in strict contract-protected order: **(Gate 0)** decouple `src/worker.ts` `SSR_TOKEN_RE` from CSS classes and enforce a `716/716` `tips.wasm` DOM-parity ratchet; **(Preference Lock)** run `/grill-me` to lock 6 bounded principal taste choices; **(Phase 1)** refactor single-file `public/app.css` into CSS `@layer` with a semantic OLED token ladder and 5 canonical breakpoints (zero DOM changes); **(Phase 2)** deploy the strictly **additive** 6-class control taxonomy, de-crowded `38 px` single-row top bar with provenance relocated to the existing `.ftr` status rail (default, unless `/grill-me` selects the `60 px` 2-tier top shell), and `INDEX` chrome deduplication; **(Conditional Phase 3)** reserve a **2-file CSS bulkhead** (`~40 KB` Index-Complete Core + 1 awaited 0-FOUC `views.css`) and a lazy-loaded `⌘K` module (`palette.js`) exclusively behind hard measurement or roadmap triggers.

### Door Classification: `hybrid`
- **80% Type 2 (Reversible):** CSS cascade layers, color/elevation tokens, control taxonomy styling, header layout, and even a conditional 2-file CSS split are cleanly reversible via `git revert` + Cloudflare Worker redeploy in under 60 seconds.
- **20% Type 1 / Sticky Contract Surface:** Single-URL `/#hash` routes, zero-truncation forever feeds, `src/worker.ts` edge SSR hydration (`SSR_TOKEN_RE`), `public/tips.wasm`'s `716`-entry selector/text ABI (`156,996 B / 160 KB` hard test cap), `public/app.js`'s `135 KB` cap (`129 KB` current), `WIDE_INDEX_MIN_PX = 1480`, and the maintainer's daily `1–9` keyboard muscle memory behave as high-blast-radius, sticky contracts. Mutating them destructively causes silent edge CLS spikes, dark tooltips, or broken muscle memory.

---

## 2. Seat Scorecard & R1 → R2 Belief-Update Table

All five seats independently converged on **`APPROVE_WITH_GATES` (`5/5`, `91%` each)** after the Mid-Debate Empirical Tie-Breaker dismantled three major Round 1 assumptions (`21 KB` core CSS sufficiency, lazy-HTML safety, and `tips.wasm` headroom).

| Seat | Role | R1 Stance (Conf) | R2 Stance (Conf) | Δ Conf | Key Empirical Belief Shift (R1 → R2) |
|---|---|---:|---:|---:|---|
| `architect` | First-Principles Architect | `APPROVE_WITH_GATES` (84%) | `APPROVE_WITH_GATES` (91%) | +7% | Abandoned 10-way per-view CSS split → 2-file bulkhead (`39.6 KB` core + `views.css`); dropped Phase 4 lazy HTML (`live_ui.js` crash blocker); adopted Gate 0 `SSR_TOKEN_RE` + additive `data-ctrl` contract lock. Held firm on `60 px` 2-tier top shell. |
| `operator` | Pragmatic Operator | `APPROVE_WITH_GATES` (86%) | `APPROVE_WITH_GATES` (91%) | +5% | Dropped Round 1 Phase 2 2-file CSS split → single-file `@layer` refactor (`0.304 ms` desktop / `4.72 ms` 4× mobile missed its `>8 ms` bar); made control taxonomy strictly additive (`716` `tips.wasm` entries, `3,004 B` cap margin). Vindicated on `1,089 px` single-row nav. |
| `contrarian` | Red-Team Contrarian | `APPROVE_WITH_GATES` (86%) | `APPROVE_WITH_GATES` (91%) | +5% | Conceded parallel `Promise.all` adds `+0.0 ms` on 4G and `4.72 ms` / `~18.2 KB` mobile win makes a 2-file split viable as optional Phase 3; pivoted anti-rail/anti-2-tier defense to `1400×840` vertical budget; locked all `47` `tooltips.js` classes immutable. |
| `auditor` | Epistemic & Evidence Auditor | `APPROVE_WITH_GATES` (84%) | `APPROVE_WITH_GATES` (91%) | +7% | Elevated single-row + statusline to co-equal `/grill-me` option after TelemetryHub showed `1400×840` is `20%` of humans (actively clipping `−57 px`) vs `1440–1680 px` at `5.7%`; mandated additive class discipline and indefinite deferral of lazy HTML. |
| `advocate` | Principal & Human Advocate | `APPROVE_WITH_GATES` (86%) | `APPROVE_WITH_GATES` (91%) | +5% | Retracted 11-way CSS split & Phase 4 lazy HTML → single-file `@layer` (optional 2-file Phase 3); retracted destructive `.pill`/label renames; elevated `38 px` single-row + bottom statusline vs `60 px` 2-tier for `/grill-me`; flagged `1–9` spatial keycap alignment. |

---

## 3. Evidence Base & Unresolved Unknowns

### Verified Primary & Empirical Ground Truth (2026-12-07)

1. **Monolithic CSS Real Wire Cost & Cold-Boot CDP Timings** *(Headless Chrome CDP, 8 uncached runs/cell; live Cloudflare edge `physproof.thisness.us/app.css?v=0.15.7`)*:
   - `public/app.css` (`141,056 B` raw, `5,916` lines, `1,140` rules, `37` `@media` blocks across `19` breakpoints, `43` `!important` rules) serves live at **`30,246–30,746 B` `zstd`** (Chrome), **`27,506 B` Brotli-4** (not `21.0 KB` Brotli-11), and **`25,280 B` gzip**.
   - **Broken `L1–761` Boundary:** Slicing at `L761` (`21.4 KB`, `168` rules) omits footer/popovers/`[hidden]` (`L1722–2034`, `6.5 KB`) and mobile/watch/TV `#index` rules (`L3510–3871`, `11.9 KB`), causing mobile `Layout` to **regress by `+16.9 ms`** (`30.043 ms → 46.947 ms`).
   - **Realistic Index-Complete Core (`39,571 B` raw, `229` rules, `9,216 B` br4, `8,720 B` gz9):**
     - **Desktop 1× CPU (`1440×900`):** Monolithic Parse+Recalc `4.501 ms` (`bootMs` `10.45 ms`) vs Core `4.197 ms` (`bootMs` `11.65 ms`) → **`−0.304 ms` Parse+Recalc** (statistically negligible noise).
     - **Mobile 4× CPU (`390×844`):** Monolithic Parse+Recalc `27.736 ms` (`bootMs` `54.15 ms`) vs Core `23.014 ms` (`bootMs` `52.30 ms`) → **`−4.722 ms` Parse+Recalc** + **`~18.2 KB` br4 saved** on cold `#index`.
   - **15-Way Splitting Dictionary Loss:** Splitting into 15 view CSS slices inflates aggregate transfer by **`+27.4%` Brotli-4** (`34,912 B` vs `27,394 B`) and **`+33.6%` gzip-9** (`33,814 B` vs `25,301 B`).
2. **Parallel View-Switch Latency & Verified FOUC Bug** *(Chrome CDP Network Emulation + `public/app.js:2440–2478`)*:
   - `Promise.all([ensureViewStyle, import])` adds **`+0.0 ms`** median on Fast 4G (`40 ms` RTT) and Mobile 4G (`120 ms` RTT) because lazy JS (`43–192 KB`) dominates lazy CSS (`3–13 KB`).
   - However, `src/worker.ts:73–78` `103 Early Hints` **cannot** preload `#graph`/`#soc` CSS (URL `#hash` fragments never hit the server), asymmetric Cloudflare PoP MISSes add `~180–192 ms` tail latency, and `app.js:2440–2478` flips `section.hidden = false` synchronously — CDP confirmed ungated reveal renders frame-0 `display: block` **FOUC**, whereas awaiting `ensureViewStyle()` yields frame-0 `display: flex` (**0-FOUC**).
3. **Phase 4 Lazy HTML Crash Blocker & `app.js` Budget Ceiling** *(`public/index.html`, `public/app.js`, `public/live_ui.js`, `public/telemetry_ui.js`)*:
   - Hidden shells occupy `66,062 B` (`76.4%`) of `public/index.html` (`86,484 B` raw / `20,105 B` gz), yet `public/app.js` sits at **`129 KB` / `135 KB` cap** (`tests/wasm_and_worker.test.mjs:3144` — only **`6 KB` headroom**) with `49` eager hidden `el()` grabs (`L141–235`) and `17` hidden `wireEvents()` bindings.
   - **Hard Crash Blocker:** `public/live_ui.js` (auto-loaded in background via `app.js:3446` even on `#index`) eagerly caches **`60` IDs across 4 containers** (`#live-pane`, `14` Colab rig nodes in `#telemetry-view`, `#soc-live-dot`, `#rv-live-dot`/`#rv-live-label`) and makes **unguarded writes** (`L1483`, `L1494`, `L1497–1501`) → immediate `TypeError` if `#live-pane` unmounts. `telemetry_ui.js` caches `28` cross-view nodes, and `tests/wasm_and_worker.test.mjs` has `19` HTML test blocks (`55` assertions).
4. **Measured Header Width & Live Viewport Reality** *(Chrome CDP `getBoundingClientRect()` + `TelemetryHub` `n=169` sessions / `35` human)*:
   - Current production 19-item `.hdr-top` (`1,457 px` intrinsic) **actively clips `.brand` by `−57 px` at `1400 px`** and **`−17 px` at `1440 px`**.
   - Proposed 14-item 3-group single-row bar (5 static provenance/copy items relocated, `1360/1380/1460 px` hacks deleted) measures **`1,089 px` intrinsic (`41.8 px` tall)**: PASS at `1440 px` (`+351 px`), `1400 px` (`+311 px`), `1280 px` (`+191 px`), `1100 px` (`+11 px`), and `1024 px` (`+57 px`, `967 px` intrinsic when keeping existing `<=1100 px .hide-md` on `STACK` & `MCP`).
   - Live Human Viewports (`n=35`, `88` resizes): `<768 px` = `28.6%` (`10`); `768–1279 px` = `0.0%`; `1280–1439 px` = `22.9%` (`8`, including `7× 1400×840`, the #1 desktop viewport); `1440–1680 px` = `5.7%` (`2`); `>=1680 px` = `42.9%` (`15`). Overall `<1440 px` = `51.4%`; `>=1480 px` (`WIDE_INDEX_MIN_PX`) = `45.7%`.
5. **Hidden Contract Surface: `tips.wasm` (`716` Entries) + `SSR_TOKEN_RE`** *(`crates/physproof-tips/`, `public/tooltips.js`, `src/worker.ts:666–747`)*:
   - `public/tips.wasm` actually ships **`716` static entries** (Phase 0 `707` was stale by 9) at **`156,996 B`** — only **`3,004 B` below its `160 KB` test cap** (`tests/wasm_and_worker.test.mjs:1877`), with `160` `KIND_ID`, `82` `KIND_ATTR`, `6` `KIND_KEY`, and **`468` text + class/container coupled entries** (`29` `PILL_RULES` on `class="pill"`, `47` hard-checked classes in `tooltips.js`).
   - `src/worker.ts:666–747` (`SSR_TOKEN_RE`) performs exact literal HTML attribute/class matching on `#head-sha`, `#toolchain`, `#mathlib-pin`, `#edge-pill`, and `12` `#stat-*` spans.

### Unresolved Unknowns
1. **External Traffic Viewport Distribution:** `TelemetryHub` human data (`n=35`, 34/35 single geographic region) is heavily principal-skewed; broader external visitor mix (mobile vs. desktop) is unmeasured and must be re-audited on `2027-01-06`.
2. **Post-Refactor `@layer` CSS Size & Parse Delta:** Whether consolidating `37` `@media` blocks and `43` `!important` rules shrinks `public/app.css` meaningfully below `141 KB` (and exact 4× mobile LCP delta) will only be known after Phase 1 Chrome CDP measurement.
3. **Self-Hosted Font Metric Fidelity:** If the maintainer selects `Google Sans Code` or hybrid sans-prose in `/grill-me`, exact WOFF2 Latin-subset transfer size, glyph advance parity against 15-column `PRESET_HEADERS`, and zero-FOUT `font-display: optional` / size-adjust metrics must be benchmarked in CDP before ship.
4. **6 Principal Aesthetic & Workflow Preferences:** Explicitly scoped below for `/grill-me` (not guessed by the Council).

---

## 4. Fault Lines & Explicit Rulings

### Fault Line 1 (Critical — Resolved Default + `/grill-me` Choice): Navigation Geometry — Left Rail vs. De-Crowded Single-Row Top Bar vs. `60 px` 2-Tier Top Shell
- **Positions:** Unanimous `5/5` rejection of a collapsible left rail. In R2, `architect` defended a `60 px` 2-tier top shell (Tier 1 `28 px` provenance + `STACK`/`MCP`/`⚡ VERIFY`; Tier 2 `32 px` grouped tabs), arguing a `38 px` bar + `24 px` strip already spends `62 px` vertically while overflowing at View #10–11. `operator` and `contrarian` (with `auditor`/`advocate` endorsing co-equal `/grill-me` framing) backed a `38 px` de-crowded single-row top bar + relocating 5 provenance/copy items to the bottom `.ftr` status rail.
- **Arbiter Ruling:** **Permanently REJECT a collapsible left rail.** Adopt the **De-Crowded `38 px` Single-Row Top Bar with Provenance Relocated to the Existing Bottom `.ftr` Status Rail (`+0 px` added top chrome)** as the **architectural default**, deleting all `1460/1380/1360 px` clipping hacks, fixing active `−57 px` `.brand` clipping at `1400×840`, and preserving vertical table rows on the #1 desktop viewport (`1400×840`). Present the **`60 px` 2-Tier Top Shell** directly against it in `/grill-me` *only* if the maintainer anticipates scaling beyond `10` top-level peer views or prefers provenance/overlays pinned at the top edge. **Sub-ruling on `LIVE` & `1–9`:** Fix `LIVE`'s broken `role="tab"` + `aria-pressed` semantics (it is a split overlay drawer), while preserving spatial left-to-right `1–9` keycap order (`INDEX 1` .. `LAB 9`) unless the maintainer explicitly approves regrouping/remapping in `/grill-me` (never display `JOURNAL` at slot 3 with hotkey `7`).

### Fault Line 2 (Critical — Resolved): CSS Splitting Strategy — Single-File `@layer` vs. 2-File Bulkhead vs. 10–15 Per-View Lazy Files
- **Positions:** `architect` (R2) favored an immediate 2-file bulkhead (`39.6 KB` core + 1 lazy `views.css`) to capture `4.72 ms` / `~18.2 KB` br4 on 4× mobile and cap cold-boot CSS at `O(1)`. The `4/5` majority (`operator`, `contrarian`, `auditor`, `advocate`) favored single-file `@layer` refactoring first, gating the 2-file bulkhead as an optional Phase 3.
- **Arbiter Ruling:** **REJECT 10–15 per-view CSS splitting permanently** (`+27.4%` br4 dictionary loss, broken `103 Early Hints` on `#hash`, high cascade/test drag). **SHIP Single-File `@layer` Refactored `public/app.css` in Phases 1–2** (`@layer reset, tokens, base, layout, components, index, views, responsive, utilities;`) to eliminate `43` `!important` rules and `19` breakpoints cleanly with zero FOUC risk, zero `app.js` byte cost, and zero compression loss. **GATE the 2-File Bulkhead (`~40 KB` Index-Complete Core + 1 idle-prefetched, `ensureViewStyle`-awaited 0-FOUC `views.css`) as a conditional Phase 3** triggered *only* by the hard kill criterion (`>160 KB` raw / `>32 KB` br4, desktop cold boot `>20 ms`, mobile Parse+Recalc delta `>=10 ms`, or `>40%` mobile traffic shift). You cannot safely split CSS until `@layer views` is disentangled from `L1722–2034` and `L3510–3871`.

### Fault Line 3 (High — Resolved): Static HTML View Shells vs. Phase 4 Lazy HTML Mounting
- **Positions:** Unanimous `5/5` convergence in R2 against converting the 7 existing static shells after Tie-Breaker #3 exposed `live_ui.js`'s 60 eager cross-view DOM IDs and unguarded background writes (`TypeError` crash) plus `app.js`'s `6 KB` cap headroom.
- **Arbiter Ruling:** **KEEP all 7 existing static HTML view shells in `public/index.html` permanently.** Apply `#lab-view`'s zero-`innerHTML` lazy-mount pattern exclusively to **net-new future views**.

### Fault Line 4 (Critical — Resolved): Control Taxonomy Styling & Contract Preservation (`SSR_TOKEN_RE` + `tips.wasm` 716 Entries)
- **Positions:** Unanimous `5/5` R2 convergence on contract-first additive styling after Tie-Breaker #6 revealed `tips.wasm` sits at `156,996 B / 160 KB` (`3,004 B` headroom) with `468` class/text-coupled entries (`47` class tokens in `tooltips.js`, `29` `.pill` rules) and `SSR_TOKEN_RE` verbatim class matching.
- **Arbiter Ruling:** **MANDATE Gate 0 Contract Decoupling + Strictly Additive 6-Class Taxonomy.**
  1. Refactor `src/worker.ts:666–747` (`SSR_TOKEN_RE`) to anchor on `id` / `data-ssr` markers with unit-test coverage across all `16` SSR tokens.
  2. Enforce a sharp `0–2 px` **6-Class OLED Taxonomy** (`Primary CTA`, `View Tab`, `Segmented Switch`, `Filter Chip`, `Ghost Utility`, `Inert Readout`) exclusively via **additive `data-ctrl="..."` attributes and `@layer components` rules** — never removing `.pill`, `.badge`, `.hud-cell`, `.btn-verify`, `.k`, or any of the `47` `tooltips.js` classes (`0 B` added to `tips.wasm`).
  3. Visually differentiate the `5` clickable `.hud-btn` cells (subtle affordance tick + hover elevation + active top filament) from the `2` inert `<div>` cells (`#hud-cell-decls`, `#hud-cell-engine`), deduplicate `Pillars`/`Sorry` triggers, tuck `#audit-preset-select` inside `#more-filters-pop` (preserving ID/tooltip), and resolve the `#col-preset-live` vs. `#live-toggle` label collision only after verifying `tips.wasm` resolution stays green without pushing `tips.wasm > 160 KB`.

### Fault Line 5 (Medium — Resolved): `⌘K` Command Palette Timing & Bundle Budget
- **Positions:** `architect`/`advocate`/`auditor` (R1) proposed bundling `⌘K` into Phase 1–2 header cleanup; `operator`/`contrarian` warned against burning `app.js`'s final `6 KB` before core hierarchy repair.
- **Arbiter Ruling:** **DEFER `⌘K` out of Phases 1–2.** Confirm demand in `/grill-me`; if approved, ship in Phase 3+ strictly as a **lazy-imported module (`import(assetUrl('/palette.js'))`)** costing `< 300 B` in `app.js` and `0 ms` on cold boot.

### Fault Line 6 (High — Intentionally Open for `/grill-me`, Bounded by Locked Floor): OLED Surfaces, Typography & Neon Restraint
- **Positions:** `5/5` agreement on the non-negotiable floor (`#000000` data canvas on `>=80%` of pixels, `0–2 px` corners, `backdrop-filter: none`, zero fuzzy shadows, zero external font CDNs, `JuliaMono-Lean` strictly `unicode-range`-gated), with 6 genuine human-taste trade-offs across surfaces, fonts, neon intensity, header tiering, `LIVE` placement, and laptop HUD density.
- **Arbiter Ruling:** **Lock the engineering invariants and semantic CSS tokens (`--surface-0..3`, `--font-mono`, `--font-sans`, `--filament-*`) now; hand the exact 6 taste choices (Section 6 below) to `/grill-me`** so the maintainer's preferences plug cleanly into Phase 1 tokens with zero rework.

### Runner-Up Steelman: Immediate Multi-Bundle Structural Decomposition (`60 px` 2-Tier Shell + Per-View Lazy CSS + State-Buffered Lazy HTML)
- **Honest Steelman:** PhysProof Live grew rapidly from 3 views to 9 views; if it scales to 14–16+ views, monolithic `app.css` and static HTML shells grow as `O(N)`, eroding mobile cold-boot wire budgets (where a `39.6 KB` core already saves `~18.2 KB` br4 and `4.72 ms` on 4× CPU) and re-saturating a single-row top bar (`1,089 px` intrinsic, only `+11 px` slack at `1100 px`). Building a clean `replayOnMount` state buffer, a `60 px` 2-tier navigation shell, and lazy per-view stylesheets *upfront* establishes permanent `O(1)` cold-boot scaling and crisp module boundaries before further view growth compounds debt.
- **Exact Deciding Reason It Lost:** **Empirical falsification + asymmetric crash/budget risk.** Direct Chrome CDP and Cloudflare measurements proved that: (1) valid `#index` splitting saves only **`0.304 ms`** Parse+Recalc on desktop (`bootMs` `10.45 → 11.65 ms`), naive `L1–761` breaks mobile Layout (`+16.9 ms`), and 15-way CSS splitting suffers **`+27.4%` Brotli-4 dictionary bloat** while losing `103 Early Hints` on `#hash` deep links; (2) lazy HTML triggers an immediate `TypeError` crash in background-loaded `live_ui.js` (`60` eager cross-view IDs) while fighting `app.js`'s **`6 KB` remaining test cap (`129/135 KB`)** and `55` HTML test assertions; and (3) PhysProof's actual UX pain today is **monochrome control flatness and live `−57 px` `.brand` clipping at `1400 px`**, which a contract-first single-file `@layer` refit fixes in days at zero FOUC/crash risk — while leaving the 2-file CSS bulkhead cleanly extractable in Phase 3 if measured triggers ever fire.

---

## 5. Pre-Mortem, Kill Criteria & Hard Go/No-Go Gates

| Kind | Owner | Condition / Trigger | Required Mitigation / Action |
|---|---|---|---|
| `go_gate` | `contrarian` | **Gate 0 Contract Harness:** `src/worker.ts` `SSR_TOKEN_RE` decoupled from CSS classes (unit-tested on all `16` SSR tokens) + `716/716` `tips.wasm` DOM-parity test added to `npm run verify` (`tips.wasm <= 160,000 B`). | Hard merge prerequisite before ANY Phase 1–2 CSS/HTML visual PR opens. |
| `go_gate` | `advocate` | **`/grill-me` Preference Lock:** All 6 bounded principal taste decisions locked by the maintainer before Phase 2 starts. | Run `/grill-me` immediately using the 6-item handoff matrix in Section 6. |
| `go_gate` | `auditor` | **Performance, CLS & Viewport Matrix:** `npm run verify` green; desktop cold boot `< 20 ms`; CDP `CLS <= 0.005`; `#graph` `240 FPS` (`0 LoAFs`, `backdrop-filter: none`); `app.js < 135 KB`; `WIDE_INDEX_MIN_PX = 1480` intact; 0 clipping across `320 px` Watch → `1024` / `1280×800` / `1400×840` / `1440×900` / `4K` / `?mode=tv`. | Run automated CDP benchmark + visual viewport matrix prior to every phase deploy. |
| `kill_criterion` | `contrarian` | **SSR / Tooltip / FOUC Abort:** Any `>= 1` SSR token falls back to `—`/`…` on raw `GET /`, OR `>= 1` of `716` `tips.wasm` tooltips goes dark, OR `>= 1` frame of `display: block` FOUC appears on `#graph`/`#soc` deep links. | Block deploy immediately or `git revert`; fix selector/SSR/reveal gate before re-attempting. |
| `kill_criterion` | `operator` | **Single-File CSS Breach (Flip to Phase 3 2-File Bulkhead):** Post-Phase-2 single-file `@layer app.css` exceeds `160 KB` raw / `32 KB` br4, breaches `< 20 ms` desktop cold boot, or regresses 4× mobile Parse+Recalc by `>= 10 ms` (or LCP `> 50 ms`) vs. a `40 KB` core. | Execute Phase 3 **2-file bulkhead** (`~40 KB` Index-Complete Core + 1 idle-prefetched `views.css` with awaited `ensureViewStyle()` before `section.hidden = false` in `app.js:2440–2478` + `readAllCss()` test helper). |
| `kill_criterion` | `architect` | **`app.js` Cap & Lazy-HTML Guardrail:** Any PR pushes `public/app.js > 132 KB` (`< 3 KB` buffer under `135 KB` cap) OR unmounts any of the 7 existing static HTML shells without a full tested `replayOnMount` store covering `live_ui.js` (`60` IDs), `app.js` (`49` IDs), and `telemetry_ui.js` (`28` IDs). | Reject PR; keep new interactive features (e.g., `⌘K`) strictly lazy-imported and existing view shells static. |
| `premortem` | `contrarian` | **Pre-Mortem #1 (Cascade & Contract Entropy):** Simultaneously migrating `5,916` lines of CSS and renaming HTML classes lets legacy `!important` fight `@layer`, breaks `SSR_TOKEN_RE`, and silently kills `468` class/text-coupled tooltips. | Strictly decouple Phase 0 (contracts), Phase 1 (pure CSS `@layer`, zero DOM changes), and Phase 2 (additive `data-ctrl` + header/INDEX cleanup). |
| `premortem` | `advocate` | **Pre-Mortem #2 (Aesthetic Drift to Rounded SaaS / Neon Noise):** Over-styling adds soft padding, `>2 px` corners, `backdrop-filter`, or extra top chrome on `1400×840`, eroding PhysProof's oscilloscope authority. | Lock `#000000` (`>=80%` pixels), `0–2 px` max corners, `backdrop-filter: none`, and verify net visible INDEX rows at `1400×840` increase vs. production baseline. |
| `dissent_trigger` | `architect` | **View-Count Ceiling (`>= 11` Peer Views):** the project commits to expanding PhysProof Live to `>= 11–12` top-level peer views, exhausting the single-row bar's `+191 px` (`1280 px`) / `+11 px` (`1100 px`) slack. | Activate Architect's **`60 px` 2-Tier Top Shell** immediately instead of re-introducing `@media` clipping hacks. |
| `dissent_trigger` | `auditor` | **Mobile Traffic Shift (`> 40%` Narrow Sessions):** 30-day `TelemetryHub` human traffic exceeds `40%` `<768 px` sessions (up from `28.6%` in principal-skewed `n=35`). | Promote Phase 3's **2-File CSS Bulkhead** from optional to mandatory to capture the verified `−18.2 KB` br4 / `−4.72 ms` 4× mobile cold-boot gain. |

---

## 6. Concrete Execution Sequence, `/grill-me` Handoff & Revisit Trigger

### Phased Execution Sequence

1. **Gate 0 — Contract Harness & Invariant Ratchets (0.5 day, zero visual change):**
   - Refactor `src/worker.ts:666–747` (`SSR_TOKEN_RE`) to bind on `id`/`data-ssr` anchors instead of literal CSS class strings; add unit tests covering all `16` SSR tokens (`#head-sha`, `#toolchain`, `#mathlib-pin`, `#edge-pill`, 12 `#stat-*`).
   - Add an automated `716/716` `tips.wasm` DOM-resolution parity check to `npm run verify` verifying all `160` IDs, `82` `data-*` attrs, `47` `tooltips.js` classes, and text-matched headers/buttons against `public/index.html`, plus `tips.wasm <= 160,000 B` and `app.js <= 132 KB` soft warning.
   - *Exit Gate:* `npm run verify` green; raw `GET /` SSR diff 100% identical to production.
2. **Design Lock — Follow-Up `/grill-me` Interview (15 min):**
   - Lock the exact 6 principal taste trade-offs below with the maintainer before writing Phase 1 tokens or Phase 2 layout changes.
3. **Phase 1 — Single-File CSS `@layer` & OLED Token Foundation (1 day, zero DOM ID/class changes):**
   - Re-architect `public/app.css` into strict Cascade Layers (`@layer reset, tokens, base, layout, components, index, views, responsive, utilities;`) keeping `L1722–2034` (`[hidden]`/footer/popovers) and `L3510–3871` (mobile/watch/TV) cleanly grouped and contiguous.
   - Expand CSS custom properties (`27 → ~55` semantic tokens: `--surface-0..3`, `--rule-lo/hi`, `--filament-*`, `--font-mono`, `--font-sans`, `--radius-pane/ctrl`), burn down all `43` `!important` rules (preserving only `[hidden] { display: none !important; }`), and collapse `37` `@media` blocks (`19` breakpoints) to `5` canonical responsive tiers (`<=320px` Watch, `<=767px` Mobile, `<=1100px` Compact, `>=1480px` Wide Index, `>=2560px` / `?mode=tv`).
   - *Exit Gate:* `npm run verify` green, `CLS <= 0.005`, `#graph` `240 FPS` (`0 LoAFs`), `716/716` tooltips green, desktop & 4× mobile CDP Parse+Recalc non-regressing.
4. **Phase 2 — Header De-Crowding, Additive 6-Class Taxonomy & `INDEX` De-Pileup (1–1.5 days):**
   - Apply additive `data-ctrl="cta|tab|seg|chip|ghost|readout"` attributes across header, HUD, and toolbars while preserving every existing `.pill`/`.badge`/`.hud-cell`/`.btn-verify` hook (`0 B` `tips.wasm` churn).
   - Ship `/grill-me`-locked navigation geometry (default: `38 px` 3-group single-row top bar + provenance relocated to bottom `.ftr` rail, deleting `1460/1380/1360 px` hacks and fixing live `−57 px` `.brand` clipping at `1400 px`; keep `.hide-md` on `STACK`/`MCP` at `<=1100 px` for `+57 px` slack at `1024 px`).
   - Fix `LIVE` button ARIA semantics (`aria-pressed` drawer trigger, not conflicting `role="tab"`), visually separate the `5` clickable `.hud-btn` cells from the `2` inert `<div>` cells, deduplicate `Pillars`/`Sorry` triggers, tuck `#audit-preset-select` into `#more-filters-pop`, and disambiguate `#col-preset-live` cleanly under the `716/716` tooltip ratchet.
   - Bump `ASSET_REV` & `ROOT_CACHE_PATH`, update `CHANGELOG.md`, and run full viewport visual & CDP verification (`320 px` Watch → `4K 240Hz` + `?mode=tv`).
   - *Exit Gate:* All Go/No-Go gates green; zero `.brand` clip at `1400 px` / `1440 px`; net visible `INDEX` table rows on `1400×840` strictly `>=` baseline.
5. **Conditional Phase 3 — Measurement- & `/grill-me`-Gated Extensions (Optional, Post-Ship):**
   - **2-File CSS Bulkhead (`~40 KB` Core + 1 `views.css`):** Execute *only* if the single-file CSS kill criterion or mobile-traffic dissent trigger fires; gate `section.hidden = false` in `app.js:2440–2478` behind `await ensureViewStyle()` (verified 0-FOUC) and add `readAllCss()` in `tests/wasm_and_worker.test.mjs`.
   - **Lazy `⌘K` Palette (`palette.js`) & Self-Hosted Webfont:** Ship *only* if selected in `/grill-me`, keeping `app.js < 132 KB` and font-swap `CLS = 0.000`.

---

### Bounded `/grill-me` Handoff Pack (6 Unresolved Human-Preference Locks)

Hand these exact 6 trade-offs — with verified measurements attached — directly into `/grill-me`:

1. **Header & Provenance Geometry:** **Default `38 px` Single-Row Top Bar + Provenance in Bottom `.ftr` Rail** (`+0 px` top chrome, fixes live `−57 px` `.brand` clip at `1400×840`, `+311 px` slack at `1400 px`, `+191 px` at `1280 px`, `+57 px` at `1024 px` with `.hide-md` on `STACK`/`MCP`) **vs.** **`60 px` 2-Tier Top Shell** (Tier 1 provenance/overlays + Tier 2 full-width grouped tabs; costs `~22 px` height on `1400×840` laptops but scales effortlessly past `10` views).
2. **`LIVE` Drawer Placement & `1–9` Keycap Order:** Keep `1–9` left-to-right muscle memory (`LIVE` stays at slot 3 with a distinct drawer affordance/divider) **vs.** move `LIVE` into the right-hand overlay cluster beside `STACK`/`MCP`/`⚡ VERIFY` and/or semantically regroup tabs (remapping `1–9` hotkeys to stay strictly left-to-right).
3. **Typography Direction:** **Zero-byte OS monospace** (+ lazy `JuliaMono-Lean` Unicode math) **vs.** self-hosted **`Google Sans Code`** WOFF2 (`font-src 'self'`, `~22 KB`) **vs.** **Hybrid** (monospace data/chrome + crisp geometric sans strictly for `#journal`, Dossier prose, and tooltips).
4. **OLED Surface Elevation & Micro-Corners:** Pure flat `#000000` + `0 px` razor corners everywhere **vs.** subtle 3–4-step OLED chrome elevation (`#000000` canvas → `#070a0f` chrome → `#0e141f` active plates/popovers) + `2 px` micro-chamfer on interactive controls only.
5. **Neon-Filament Accent Budget:** Strictly epistemic 5-channel `1–2 px` static hairlines (zero glow, reconciling `#lab`'s raw `#05f5ff` cyan) **vs.** restrained Gemini-Neon cyan active-tab/focus filament (static `1–2 px` or tight `0 0 6 px` active-signal bloom).
6. **`INDEX` Laptop Density & Optional `⌘K` Palette:** Below `1440 px`, keep the 7-cell sparkline HUD expanded by default or start in a 1-line compact telemetry strip? And should we add a lazy-loaded `⌘K` Command Palette (`palette.js`, `<300 B` in `app.js`) in Phase 3?

### Revisit Trigger (`2027-01-06`)
Audit live 30-day `TelemetryHub` viewport distribution, production Chrome CDP cold-boot `CLS` / `bootMs` / mobile LCP, `public/app.css` raw/br4 growth, `public/app.js` distance from `135 KB`, and planned view count to decide whether to trigger Phase 3's 2-file CSS bulkhead or 2-tier header upgrade.
