# PhysProof Live — Locked UI/UX, Modular Frames & Responsive Unpacking Spec

> **Status:** Locked via Executive Council (`CNL-20261208-E8E3`, `5/5 APPROVE_WITH_GATES`) + 9-Branch `/grill-me` Interview (`2026-12-07`). Shipped in `v0.15.8`–`v0.16.1`.

---

## 1. Visual Identity & Design Tokens (`Deep Obsidian OLED Precision`)

- **Surface Ladder (`>=88%` `#000000` OLED Canvas — Ultra-Dark, Neutral Obsidian, Zero Brown/Gray Wash):**
  - `--surface-0: #000000` — True OLED black for ALL empty non-window backdrop space, data canvases (virtual table, WebGPU graph, waveforms, oscilloscopes), empty column voids, and static HUD stat cells. Frame grids use `1 px` hairline borders rather than gray `gap` fills so empty areas stay pure `#000000`.
  - `--surface-1: #040608` — Ultra-dark obsidian for top bar, `24–26 px` modular frame headers, single-row `INDEX` toolbar, interactive `.hud-btn` cells, and footer.
  - `--surface-2: #0a0d13` — Active/selected table row, active view tab plate, hover state on interactive HUD/frame headers, popovers (`PHYSPROOF ▾`, `Frames ▾`, `STACK`, `MCP`).
  - `--surface-3: #111621` — Active segment inside recessed `#000000` segmented switches (`CORE | AUDIT | TRACE`).
  - Hairlines: `--rule-lo: #11151d`, `--rule-hi: #1f2735`, `--rule-bright: #334057`.
- **Geometry & Motion:**
  - `--radius-pane: 0px` (razor-sharp architectural panes, tables, grids, drawers) · `--radius-ctrl: 2px` (micro-chamfer strictly on buttons, chips, segmented tracks, inputs).
  - `backdrop-filter: none` everywhere (strict 240Hz WebGPU/OLED purity).
  - **Instant Crisp Snap:** `0 ms` height/grid reflow on fold/hide/maximize; `100 ms` tint/border transitions only; folded canvas frames auto-pause `rAF` loops while WebSocket/forever logs keep appending silently in memory.
- **Tightened High-Density Type Scale (`font-src 'self'` CSP-Compliant):**
  - Self-hosted Latin-subset **`Google Sans Code`** WOFF2 (`SIL OFL 1.1`, `/fonts/`, `1y immutable` cache) + existing lazy `unicode-range` **`JuliaMono-Lean`** shards for Lean 4 math symbols.
  - Dropped 1–2 pt across the board for surgical precision: **`11 px`** chrome, tabs, buttons, frame headers, and table headers · **`11.5–12 px`** primary data rows & prose · **`10 px`** tier badges, keycap numbers, and micro-metadata · **`13 px`** HUD headline metrics.
- **Restrained Gemini-Neon Filament Budget:**
  - Keep all 5 epistemic channels (`--pure`, `--sorry`, `--ax`, `--live`, `--pillar`) clinical and glow-free on data rows.
  - Apply crisp Gemini-Neon cyan (`#38e8ff`) **`2 px` active-tab filament** + tight **`0 0 6 px` gas-bulb bloom** strictly on: (1) active nav indicator, (2) live streaming status bulbs (`LIVE`, `MCP`), and (3) `⚡ VERIFY KERNEL` hover/pass state.
- **Strictly Additive 6-Class Control Taxonomy (`data-ctrl="..."` — `0 B` added to `tips.wasm`):**
  1. `cta` — Sole filled accent action (`⚡ VERIFY`, `RUN`).
  2. `tab` — Borderless inline nav cell with `2 px` neon bottom filament on active view.
  3. `seg` — Recessed `#000000` track with `#18202e` active cell.
  4. `chip` — `24 px` `2 px`-chamfered toggle filter with cyan active border/tint.
  5. `ghost` — Borderless utility button revealing `#111620` only on hover (`STACK`, `MCP`, `Frames ▾`, `⤢`, `✕`).
  6. `readout` — Pure typographic key/value with **zero border** so inert stats (`#head-sha`, `WASM`, `THEOREMS`) never mimic buttons.

---

## 2. Navigation Shell & Semantic `1–9` Regrouping

- **Desktop Top Bar (`38 px` single row, `1,089 px` intrinsic — fixes live `−57 px` `.brand` clip at `1400×840`):**
  - **Left:** `PHYSPROOF ▾` (opens 1-click **Build Provenance Popover** housing `#repo-link`, `#toolchain`, `#mathlib-pin`, `#edge-pill`, `#copy-build`, plus mobile `STACK`/`MCP` links) + subtle borderless inline `#head-sha` readout (jumps to latest Milestone in `#journal`).
  - **Center (3 Hairline-Separated Semantic Groups, `1–9` remapped left-to-right):**
    - **Corpus:** `1 INDEX` · `2 GRAPH` · `3 JOURNAL`
    - **Systems:** `4 OS` · `5 SILICON` · `6 CONTROL` · `7 LAB`
    - **Observatory:** `8 LIVE ◫` *(split-drawer trigger, fixed `aria-pressed` semantics)* · `9 TELEMETRY`
  - **Right:** `STACK` (`0`) · `MCP` (`A`, live green bulb) · `⚡ VERIFY` (`V`, sole filled CTA).
- **INDEX Chrome Compression:**
  - `<=1440 px` laptops start `#hud` in its `28 px` 1-line compact telemetry strip (expanded 7-cell HUD on `>1440 px` / 4K, with clear visual separation between the `5` clickable `.hud-btn` cells and `2` recessed static readouts).
  - Desktop `>=1280 px` merges Search + Segmented Column Preset + Primary Filter Chips + `+Filters` + `Sort` onto **one single toolbar row** (tucking `#audit-preset-select` into `#more-filters-pop` and resolving the `LIVE` column-preset naming collision safely under the `716/716` tooltip parity test).
  - Optional lazy-loaded **`Cmd/Ctrl+K` Command Palette** (`import(assetUrl('/palette.js'))`, `<300 B` in `app.js`) ships in Phase 3.

---

## 3. Universal Modular Frame System (`data-frame` Primitive)

Built directly atop existing `.tel-sec-hdr` headers (preserving all `29` `SEC_HDR_ALIASES` tooltip bindings):

- **4 Modular Operations on Every Frame:**
  1. **Fold In-Place (`24 px` Live Summary Strip with Cyan Left-Notch Signifier):** Clicking any frame header collapses the body (`0 ms` snap) into a `#070b11` closed strip marked by a crisp **`2 px` Gemini-Neon cyan left notch (`rgba(56, 232, 255, 0.45)`, bright `#38e8ff` on hover)**, bright cyan **`▸`** caret, `#1e2838` sealing bottom hairline, and live inline headline metric (e.g., `MUTANTS · 10/10 KILLED`, `LOGIC ANALYZER · 168 CYC · CE=0`, `GPRS · 5/32 NON-ZERO`, `COLAB · 1 RIG IDLE`). Open frames stay quiet (`#040608`, muted `▾`, no notch).
  2. **Hide Completely (`Frames ▾` View Popover):** Each multi-frame view exposes a compact `Frames ▾` button listing every frame with checkboxes (visible / folded / hidden), **2–3 instant Layout Presets** (`Full`, `Focus Stage`, `Audit`), and **`Reset View`**.
  3. **Auto-Reclaim Column Width:** When every frame inside a secondary column (`rv-right`, `soc-right`, `tel-right`, `ctrl-right`) is folded or hidden, the parent grid cleanly collapses that column via CSS (`data-col-collapsed="true"` / `:has()`) so the primary stage expands to 100% width.
  4. **1-Click Focus / Maximize (`⤢` button or `Shift+F`):** Expands any single frame to fill 100% of the view viewport (triggering immediate `ResizeObserver` canvas redraw); `Esc` or `⤢` restores the exact prior fold/hide state.
- **Per-Tier Persistence (`localStorage` key `ppl_frames_v1`):**
  - Stores *only explicit user overrides* bucketed into 3 size tiers: `narrow` (`<=1100px`), `laptop` (`1101–1479px`), and `wide` (`>=1480px`). Untouched frames always auto-unpack by `P0 / P1 / P2` priority when dragging windows between tiled, laptop, and 4K displays.

---

## 4. Six-Tier Responsive Unpacking Architecture

| Viewport Tier | Width Range | Top Chrome & INDEX | Multi-Frame Unpacking (`P0 / P1 / P2`) | Global Drawers (`Dossier`, `Verify`, `Live`) |
| :--- | :--- | :--- | :--- | :--- |
| **Watch** | `<= 320 px` | Ultra-compact brand + scrollable mini-tabs; 2-col stat strip; `.watch-areas` drilldown | `P0` single-column minimal readout; `P1/P2` folded | Full-height top sheet (`75 dvh`) |
| **Phone / Narrow Tile** | `321 – 767 px` *(448 px phone, 492 px narrow tile)* | **Slim 2-Row Top Chrome** (`36 px` `PHYSPROOF ▾` incl. `STACK`/`MCP` + `⚡ VERIFY`; `32 px` scrollable 3-group tabs) + `28 px` compact HUD + 1-row `[Search] [Filters (N) ▾]` (`~170 px` reclaimed) | 1-col stack: **`P0` Open**, **`P1` & `P2` folded to `28 px` Live Summary Strips** (tap any strip to unfold freely) | Full-viewport sheet (`100%`), `Esc` / back arrow closes |
| **Compact / Tablet** | `768 – 1100 px` | Single-row bar (`STACK`/`MCP` tucked inside `PHYSPROOF ▾` for `+57 px` slack at `1024 px`) | 1-col stack (2-col where wide): **`P0 + P1` Open**, **`P2` folded** | Right-edge overlay (`min(56vw, 480px)`) |
| **Laptop** | `1101 – 1479 px` *(`1400×840` #1 desktop)* | `38 px` single-row bar (`+311 px` slack at `1400 px`), `28 px` compact HUD default, 1-row `INDEX` toolbar | 2-col split: **`P0 + P1` Open**, **`P2` folded** so entire primary cockpit fits above the fold | Right-edge overlay (`min(46vw, 520px)`, `0` reflow, crisp `1 px` divider) |
| **Wide Desktop** | `1480 – 2159 px` *(`WIDE_INDEX_MIN_PX`)* | `38 px` single-row bar, expanded 7-cell HUD, full 15-col `INDEX` table | Full 2-col split: **`P0 + P1 + P2` Unpacked** | **Docked side-by-side**; `LIVE` toggles Docked Strip vs. Full 3-Stream Stage |
| **4K OLED / 10-ft TV** | `>= 2160 px` *(`4K@240Hz OLED display`, `?mode=tv`)* | Full `38 px` bar (scaled typography under `?mode=tv` / coarse pointer) | **True 3-Column `P0 \| P1 \| P2` Mission Control Unpack** (and 2×2 full-bleed `JOURNAL`) — near-zero scroll | **Docked side-by-side**; active 4K view auto-steps `3-col → 2-col` while docked so nothing squeezes |

### Priority-Tier Frame Map (`P0` Primary Stage · `P1` Active Telemetry · `P2` Deep Reference)

| View | `P0` (Always Open — Col 1 on 4K) | `P1` (Open on `>=768px` — Col 2 on 4K) | `P2` (Folded on `<=1479px`, Open `>=1480px` — Col 3 on 4K) |
| :--- | :--- | :--- | :--- |
| **`1 INDEX`** | Virtual Table (`#index-pane`) | Single-Row Toolbar + `28 px` Compact HUD (`<=1440px`) / 7-Cell HUD (`>=1480px`) | Module Dossier (`#mod-dossier`, on-demand) |
| **`2 GRAPH`** | WebGPU Canvas (`#graph-stage`) | Floating Legend/Telemetry (`#graph-hud`) + Scrubber | DELTA Bar (`#graph-delta-bar`) + Node Inspector (`#graph-inspector`) |
| **`3 JOURNAL`** | 4×5 `E×B` Verification Matrix | L6→L0 Vertical Proof Threads + Milestones | Longitudinal History Curves (`#journal-history`) |
| **`4 OS`** | UART0 Console + RV64GC Disassembly | CSRs + Locked 8-PMP + Sv39 MMU + Fault Bar | 32× GPR Bank + Superopt Trace + Verified Theorems |
| **`5 SILICON`** | SKY130 Die / Block / Chain Stage + Conveyor | 9-Track Logic Analyzer + Adversarial Mutant Kill-Feed | SiliconScopeLedger + ECP5 PPA Pareto + RTL Proofs |
| **`6 CONTROL`** | Phase-Space Canvas + Telemetry Strip | Dual-Trace Oscilloscope + Track 5B Proofs | Certificate Table + 592-Cell Partition Table |
| **`7 LAB`** | E4 CHSH Verification Stage & `nanoda_lib` Runner | Raw-Data Trial Telemetry & Bell Inequality Readout | Formal Witness & Reference Table |
| **`8 LIVE`** | Active Selected Stream (`PHYSPROOF LEAN`) | Parallel `LEAN OS` + `SILICON` Columns (3-col parallel on wide) | Colab Rig Profiler Strips + Search/Filter Bar |
| **`9 TELEMETRY`** | Agent/Bot Radar + Active Colab Build Rigs | Sessions Table + Live Forever Event Stream | Cohort Breakdowns + Session Inspector + Archive |

---

## 5. Deterministic Keyboard Contract

- **View Switching:** `1–9` (remapped left-to-right: `1 INDEX`, `2 GRAPH`, `3 JOURNAL`, `4 OS`, `5 SILICON`, `6 CONTROL`, `7 LAB`, `8 LIVE`, `9 TELEMETRY`), plus direct mnemonics (`G`, `J`, `O`/`R`, `S`, `C`, `E`, `L`, `T`), `V` Verify Kernel, `A` MCP, `0` Stack, `?` Shortcuts, `/` Search, `⌘K`/`Ctrl+K` Command Palette (Phase 3).
- **Modular Frame Chords:**
  - `Shift+F` — Focus/Maximize hovered or primary `P0` frame (leaves `F` intact for `#graph` camera follow).
  - `]` — Toggle fold/restore of the entire secondary/right column in the active view (instant full-width primary stage).
  - `Shift+H` — Toggle compact/expanded top HUD strip (`INDEX` & `TELEMETRY`).
- **Deterministic `Esc` Unwind Stack:** `1. Close Popover / ⌘K` → `2. Exit Maximized Frame` → `3. Close Drawer (Verify / Dossier / Live)` → `4. Clear Search`.

---

## 6. Execution Sequence (Council-Gated)

1. **Prototype Sign-Off:** Verified interactive multi-viewport unpacking & Cyan Left-Notch fold signifier across all 6 tiers.
2. **Gate 0 (Contract Harness):** Decouple `src/worker.ts:666–747` (`SSR_TOKEN_RE`) from literal class strings (unit-tested on all `16` tokens) + wire automated `716/716` `tips.wasm` DOM-parity test into `npm run verify` (`tips.wasm <= 160,000 B`, `app.js <= 132 KB` soft guard).
3. **Phase 1 (`public/app.css` `@layer` Refactor):** Reorganize single-file `app.css` into `@layer reset, tokens, base, layout, components, index, views, responsive, utilities;`, add Stepped OLED tokens + `Google Sans Code` WOFF2, burn down `43` `!important` rules, collapse `19` breakpoints to the canonical tiers (zero DOM edits).
4. **Phase 2 (Modular Frames + Header + Additive Control Taxonomy):** Roll out the `38 px` top bar + `PHYSPROOF ▾` provenance popover, `1–9` semantic tabs, additive `data-ctrl` + `data-frame` universal collapsible frame engine (`frames.js`, lazy/minimal), `INDEX` single-row compression, 6-tier unpacking (`448 px` → `4K` 3-col), and `Adaptive Dock vs. Overlay` drawers.
5. **Phase 3 (Optional / Trigger-Gated):** Lazy `⌘K` Command Palette (`palette.js`, `<300 B` in `app.js`), plus 2-file CSS bulkhead *only* if Council kill criteria trigger.
