# PhysProof Live (`physproof-live`) — Agent Context

Read `README.md`, `CHANGELOG.md`, and `public/llms.txt` for full architecture, routes, and release history.

## Core Invariants
- **Pure Single-URL `/` Architecture (`v0.19.154`):** Zero sub-pages, zero `/api/*` or `/ws/*` subpaths. All views (`9` top-nav tabs: `INDEX`, `GRAPH`, `JOURNAL` `#journal/<milestone-id>`, `OS` `#os`/`#riscv`, `SILICON` `#soc` [incl. consolidated `physproof-system/metal/` bare-metal workbench], `LAB` `#lab/<suite>` [vertical card list of all labs at `#lab/all`; `25` panels: `bell`, `landauer`, `crypto`, `spectral`, `pi`, `quest`, `zeta`, `v2`/`omnibus`/`campaigns`, `silicon`, `sweep`, `gap`, `magic`, `ym`, `core`, `cone`, `noise`, `regime`, `bits`, `sixj`, `foam`, `sprinkle`, `posets`, `antiparticles`, `influence`, `chain`, + the exhibits at `#lab/exhibits/<slug>`], `TELEMETRY` `#telemetry`, `ENGINE` `#engine`, `CONTROL` `#control`; `LIVE` `#live` drawer across `6` canonical rooms `main|lean-os|soc|lab|control|engine`; `STACK` 8-layer + 4-Repo Trust Stack popover; `#glossary` with `222` terms; lazy Right-Aligned Wide Documentation Archive Sidebar [pushing `#live` left when open] & Sanctuary Lean 4 / Markdown Viewers via `/?src=...` across `17` allowlisted repos with `164` indexed docs and `PLAIN GUIDE: ON | OFF`; `VERIFY KERNEL` drawer `#verify/<proof-key>` with `146` proofs [`100` `PhysProof` + `46` `physproof-system`]; and `23`-tool / `20`-resource / `6`-template / `5`-prompt Remote MCP `2025-11-25` + 1:1 WebMCP hub) and forever log queries (`/?log=live|telemetry|sessions|builds|archive[&format=ndjson|sse]`) live on `https://physproof.thisness.us/` with `#hash` navigation and zero page reloads. In `public/data/epistemic_manifest.json`, per-closure `predicate.epistemic.co_anchors` arrays (`mm0_c`, `cakeml`, `carcara`, `ethos`) are currently `[]` (pending per-closure attachment); Plane-1 Noetheron aggregate co-anchor records live under `predicate.noetheron_epistemology.co_anchors` (`mm0-c` 17/17, `cake_lpr` 8/8, `ethos_eunoia_cpc` 12/12, `carcara_alethe` 5 strict + 5 holey / 12) — never describe `predicate.epistemic.co_anchors` as attached/live on Lean closures.
- **Show What a Significant Session Found (`#journal` and `#live`):** After a new `PP-XXXX` formalization, bridge or axiom discharge, a new `nanoda_lib` Wasm closure, a `#lab/*`, `#soc` or `#os` campaign, or a major correction found by `/lean-audit` (not after typo or CSS fixes), add one entry to the journal, `chronicle/milestones.json`, with its audit catches and `links`, or publish a scrubbed article in `docs/research/` indexed in `public/docs_data.js`, or update the `#lab/*`, `#soc` or `#os` view. A journal entry brings its own card in the live feed: do not post a second one. The commands are in "Live Feed, Journal and Graph" below.
- **Bare-Metal Rust Wasm First (16 Cores):** All heavy compute and static knowledge tables run in zero-glue `#![no_std]` Rust Wasm (`13` repo crates under `crates/` + synced `public/soc.wasm` + lazy `public/noetheron.wasm`: `physproof.wasm`, `edge.wasm`, `ui.wasm`, `log.wasm`, `graph.wasm`, `riscv.wasm`, `soc.wasm`, `control.wasm`, `tips.wasm`, `stage0_lrat.wasm`, `metal-smt.wasm`, `metal-trace.wasm`, `noetheron.wasm`), one more core `lab_<key>.wasm` for each lab page in `RESULT_PAGES` (`public/lab.js`), + `nanoda_lib` (`kernel.wasm`) + WGSL GPU shaders; JS stays strictly the irreducible DOM/WebSocket/WebGPU/Cloudflare binding shim.
- **Forever Append-Only Live Feeds & Telemetry (HARD STOP ON DELETION/TRUNCATION):** NEVER add ring-buffer caps, `DELETE FROM` pruning, destructive `clear`, or text/DOM truncation to `LiveTraceRoom`, `TelemetryHub`, client viewers, or `physproof_streamd.py`/`colab_profiled_build.py`. Every event persists forever in DO SQLite (`O(1)` counters) + immutable CRC32-verified R2 NDJSON chunks.
- **Cold Boot `<20 ms` (`+0 B` on `PPL3`):** Only `physproof.wasm` (inlined), `app.css`, `app.js`, `telemetry.js`, and `/physproof.bin` load on initial paint. Heavy assets (`ui.wasm`/`ui_wasm.js`, `log.wasm`, `tips.wasm`/`tooltips.js`, `phone_nav.js` [`<=960px` only], `lean_viewer.js`/`lean_viewer.css`/`md_viewer.js`/`docs_catalog.js`, `graph.js`/`graph.wasm`/`graph.bin`, `kernel_ui.js`/`kernel_worker.js`/`kernel.wasm`, `riscv_ui.js`/`riscv.wasm`/`lean-os.json`, `control_ui.js`/`control.wasm`, `lab.js`/`lab.json`, `engine_ui.js`/`engine.bin`, `tags.json`, `soc.json`, `env-manifest.json`, `/dossier-*.json` shards, and `plain_texts.js`/`/data/plain-*.json`) MUST stay strictly lazy-loaded with `?v=` cache-busting. A fixed `import … from './x.js'` cannot carry `?v=`: write ``const { x } = await import(`./x.js${new URL(import.meta.url).search}`)``, but not in a file that several scripts load at the same time, because Safari before 27 may hand it to them too early. Live lexer-verified `trust_surface` lives in `meta.json` (`+0 B` on `physproof.bin`). The size limits of files stand only in `tests/size_limits.test.mjs`: never repeat one in another test.
- **Proof Files Go Online Only Through the Check:** Upload browser proofs with `node scripts/publish_proofs.mjs --upload KEY.ndjson.gz...` (`SYNC_URL`, `SYNC_TOKEN`), never with a plain `PUT`: the Worker stores whatever it is sent. Without a token, attach the files to a release and start the workflow `publish-proofs.yml` by hand: it also replaces their entries in the list and reads everything back. In code that runs `kernel.wasm`, a theorem is proved only if the report says `proves_target`. `ok` just means that the kernel accepted every declaration, which it also does for a file with false arithmetic.
- **A GitHub Release Is Permanent:** Zenodo turns every published GitHub release of this repository, also a pre-release, into a public record with a DOI, and after 30 days a record goes only for a serious reason. So publish a release only for a version that Mischa wants archived. A plain tag or a draft release makes no record. Files for `publish-proofs.yml` go into a release that already exists (`gh release upload TAG FILE...`). `.zenodo.json` describes the record, and `docs_gate.py check` holds its author, title and licence to `CITATION.cff`.
- **The Worker Fills In the Sizes in the List of Proofs:** Whenever a list or a proof file is uploaded, `src/worker.ts` takes `gz_bytes` and `raw_bytes` from the stored files, whatever the list says. This only works for a `PUT` to the Worker, so never write to `proofs/` with `wrangler r2 object put`. If the answer to a list says `corrected_sizes` above 0, `public/data/proofs.json` is older than the files online: copy the sizes from `/proofs.json`.
- **A Proof Leaves the List Only by Name:** `physproof-system` and the releases of this repository upload to the same list, and neither knows what the other has added since. So the Worker keeps every proof that an uploaded `proofs/manifest.json` lacks. Its answer names them under `kept`: copy their entries from `/proofs.json` into `public/data/proofs.json`. To take a proof off the site, delete it from `public/data/proofs.json`, and from `SYSTEM_PROOFS` in `physproof-system` if it comes from there. Then upload the list with the header `X-PhysProof-Remove: KEY`. The answer has to name the proof under `removed`. To add or replace only some proofs, upload just their entries as `proofs/entries.json`.
- **The Certificate Counts Only Checked Versions:** `public/data/proof-checks.json` records which version of a proof file each of the three checkers accepted. Before a new or changed file goes online, run `npm run check:proofs -- KEY.ndjson.gz...` and commit the record; `npm test` fails if a listed proof has no result. `physproof-system` replaces its files by itself, and then the certificate counts them as `not_checked` for `con-ron` and `con-leche`. `npm run check:proofs` without arguments checks the files on the site. Never raise a count by hand.
- **Deploy Only GitHub's Newest `main`:** Push first, wait until GitHub's check is green, then run `npm run deploy` in a folder that is at exactly this commit. wrangler runs `scripts/predeploy_check.mjs` before every deploy. It stops the deploy if the folder lacks a commit that is on GitHub's `main`, because the site would go online without it. It also stops if the folder has a commit that is not there, because GitHub has not checked it and nobody can look it up, or if `public/`, `src/` or `wrangler.jsonc` have uncommitted changes, because `wrangler` uploads the folder and not the commit. It can't see whether GitHub's check is green: look at the run page. `DEPLOY_ANYWAY=1` goes on regardless. It is only for repairing the live site, for going back to an older version on purpose, and for dry runs.
- **Changed Scripts Need a New Version Number:** Browsers keep `.js`, `.css` and `.wasm` files for a day under `?v=<ASSET_REV>`. So the same check also stops a deploy if such a file differs from the live site under the same number, if this folder has an older number than the live site, or if the live site can't be read. To raise the number, change it in `package.json`, `server.json`, `src/agent_interop.ts`, `src/worker.ts` (`ASSET_REV`, and `ROOT_CACHE_PATH` by 1) and `tests/wasm_and_worker.test.mjs`, then run `npm run sync:copy`. After a deploy, `npm run deploy:verify` checks the live site.
- **OLED `#000000` & Strict CSP:** Zero frontend frameworks, zero light theme, zero inline scripts/styles (`script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'`).
- **Standing UI & Copy Sync Preferences (`M#11675`):** Keep custom overlay scrollbars (`public/scrollbar.js`, `public/scrollbar.css`) subtle and minimal (do NOT thicken hit rails, restore native scrollbars, or add bottom-edge horizontal scrollbar wakes); preserve intentional dense/compact mobile layout at `<=767px` (do NOT inflate mobile button padding; `#lab` has one vertical card list, `public/lab_cards.js`, not a row of buttons: beside an open lab from a pane width of `700px`, below that a bar with back, previous and next; `#lab` opens the first lab, on phones the list); keep copy, proof counts, and `tips.wasm` tooltips synced via `npm run sync:copy` (`scripts/sync_copy_counts.py` + `tests/copy_tooltip_sync.test.mjs`).
- **Zero-PII & Zero-Secret Hard Stop:** Never commit surnames, personal emails, private/Tailscale IPs, home paths, or tokens. Every change MUST pass `npm run verify` (`build:wasm`, `tsc --noEmit`, `200+` unit tests via `npm test`, `20`-Gate `check:dossiers` incl. offline Gate 15 `gate15_trust_parity.py`, `sync:copy` parity, and `scripts/privacy_scan.py`).
- **Authorship Boundary:** Mischa directs the architecture, the invariants and what goes live. Gemini and Claude draft, change and audit, and publish within the standing permission below. AI stays outside the `nanoda_lib` and Lean 4 kernel TCB. The public statement is `docs/shared/authorship.md`.
<!-- shared:model-policy:start -->
- **Constitutional Model Policy (`M#11633`, amended by `M#11687`/`M#11692` & 2026-12-22 Carbon Research / Neon-XHigh Amendment):** **Claude** works here directly, on equal footing with `Gemini Neon`: it may implement, audit, commit, and push to `origin` and `zima` without a Neon hand-off, under the same invariants, blind-audit rules, and verification gate as everyone else. For Gemini runs:
  1. **Swarms, coding, proving and audits (`run_scope="standard"`)** MUST run on **`Gemini Neon`**, defaulting to **`Gemini Neon (XHigh)`** (`High`, `Medium`, `Low`, `Orchestrator (Neon)` also allowed).
  2. **Research, `/deep-research` and reconnaissance (`run_scope="research"`)** may use **`Gemini Carbon`** (`High` default, `Medium`, `Low`, `Orchestrator (Carbon)`), strictly for research, exploration and planning.
  3. **Broad all-module corpus sweeps (`run_scope="corpus_module_swarm"`, `target_module_count >= 50`)** may use **`Gemini Helium`** (`High`/`XHigh`), and nothing else may.
  - **`Argon`**, **`Flash`** (`flash`, `flash_lite`) and **`Hydrogen`** are banned in every scope (`0` exceptions).
<!-- shared:model-policy:end -->
- **Standing Permission to Publish (Mischa, 27 December 2026; for Claude and Gemini, in `PhysProof`, `physproof-live`, `physproof-system` and `physproof-forge`):**
  - **Allowed without asking, once all other checks pass:** committing, pushing to `main`, merging pull requests, closing and reopening a pull request, deploying `physproof.thisness.us`, and setting the `tcb-override` label, with a comment that names the commit and the protected files. Tell Mischa afterwards what went live.
  - **Still ask Mischa first:** before setting the label if a check, a limit or a list of accepted warnings gets looser; before spending money; before anything that can't be undone; and before changing what PhysProof claims or aims for.
  - **Not covered:** changing or skipping the checks themselves.
  - **Before every push to `main`:** look for the other agent's new work on the `main` branches and on the coordination board, keep to the landing order there, and never overwrite that work.
- **Here, Claude and Gemini May Also Deploy:** the standing permission covers `npm run deploy`, under the deploy rules in this file.
- **One Source for Shared Texts:** `docs/shared/*.md` holds the texts that the repositories share (authorship, Do Not Claim, the repository table, the model policy). Change them there, then run `python scripts/docs_gate.py write --repo DIR` in every repository. `docs_gate.py check` also compares figures with `docs/facts.json` and strong hardware words with `docs/CLAIMS.md`.

- **Page Texts Say Only What the Theorem Says:** Before you write `plain_thesis`, `formal_envelope`, a tooltip or a journal entry, read the statement of the theorem with every hypothesis. Name each hypothesis that carries part of the result ("if ...", "assuming ..."), also when it is hidden in a structure or in an argument such as `h_opt`. Say it with "if" or "assuming": describing an object so that it happens to meet the hypothesis ("the best blend") is not enough. A physical law or bound that the theorem takes as a hypothesis is an "if", not a fact: "if the bound holds, then ...", also for a second result. A small probability is not "never", and one example is not the general case. Never write a number, a checker result or an identifier for which you have no record: say that it is not recorded.

## Live Feed, Journal and Graph

These rules hold for Gemini and Claude alike. Run the commands in this folder, with `PhysProof`, `physproof-system` and `physproof-forge` next to it. Whoever holds the landing slot does "Graph and theorem data". Everybody else hands over the text of the journal entry with the branch.

**Journal entry.** Put it at the top of `chronicle/milestones.json`, in the shape of the entry below it. Every key is required except `links`. `feed` is the card in the live feed, and a test fails without it. `metrics` must equal the new totals (`npm run check:dossiers` compares them):
```json
"feed": {"tag": "PHYSICS", "title": "Noise that loses nothing can be undone.", "text": "One or two sentences: what it means, and what it is not."}
```
- `class` says what the entry is mostly about: `PROOF` (new theorems or browser proofs), `RTL` (the chip and what runs on it), `FIX` (something of ours was wrong) or `TOOL` (site, checks, tests, measurements of our own). The page no longer guesses it.
- `tag` is `BREAKTHROUGH`, `AHA`, `MEASURED`, `PHYSICS` or `DISPATCH`. `title` has at most 110 characters and `text` at most 260. Both are for somebody without physics or Lean: no module names, tags, grades or counts of declarations.
- The card also carries `summary`, and a later correction does not reach it. Check every number in it before the push.
- Put the id of the new entry into the line `Latest milestone must be ...` in `tests/wasm_and_worker.test.mjs`. Check the shape at once, without Lean:
```bash
python3 -c "import json,sys; sys.path.insert(0,'scripts'); import chronicle_build as c; print(c.validate_chronicle_source(json.load(open('chronicle/milestones.json'))) or 'ok')"
node --test tests/live_stories.test.mjs
```

**Card in the live feed.** The `sync-corpus` job uploads the journal and posts the card for its newest entry, once. Never post a card for a journal entry by hand: `npm run sync:copy` writes the `feed` texts of all entries to `public/data/live-journal.json`, and the page shows each of them once. Post by hand only what is worth a card but has no journal entry:
```bash
python3 scripts/emit_session_dispatch.py --dry-run --model "Gemini Neon (XHigh)" --tag PHYSICS \
  --plain "Title in plain words." --say "What it means, and what it is not." \
  --title "Technical title" --summary "Technical summary." --journal ID
```
- Read what `--dry-run` prints, then run it again without that option. A card that was sent can't be taken back.
- At least one link is required: `--journal ID`, `--doc REPO:PATH`, `--verify KEY`, `--lab SUITE`, `--soc VIEW`, `--os VIEW`, `--engine VIEW` or `--metal PATH`.
- `--model` puts your logo on the card: `"Gemini Neon (XHigh)"`, `"Antigravity"` or `"Claude"`. `--room` is `main`, `lean-os`, `soc`, `lab`, `control` or `engine`.
- Do not use `physproof_streamd.py --emit-dispatch` for this. It has no plain title.

**Builds.** `physproof-colab` sends a build to the feed by itself, from the computer that started it:
```bash
physproof-colab --slot u1 -s SESSION --stream-model "Gemini Neon (XHigh)" check PhysProof/Path/File.lean
physproof-colab --slot u1 auth-info   # must say "Live streaming: ON"
```
- One sender per build. `compute_telem.py colab-watch` next to it shows the same build a second time. For a command outside `physproof-colab`, use `python3 scripts/compute_telem.py --room soc local --target "LABEL" -- COMMAND` (`--dry-run` before `local` prints instead of sending).
- Do not replace, update or restart the sender on a computer that is building.
- The feed keeps everything forever. Never delete or shorten stored events: change how the page shows them.
- On the Legion, `scripts/local_jobs.py` runs as the service `physproof-local-jobs`. It shows every run of Lean, Rust, a solver or a simulator in our four repositories by itself, whoever started it, with processor, memory and graphics card. A command that has a sender is left to that sender. Files that GitHub's `main` doesn't have are only counted, as drafts, and no folder or command is sent. A build that a time limit or a person stopped is shown as stopped, not as failed, and `lake build --no-build` is left out.
- So check a single file with the options of the project: `lake lean PhysProof/Path/File.lean`. Without them, as in a plain `lake env lean FILE`, a good file can fail, and the feed keeps that.

**Thoughts.** Antigravity sends its thoughts by itself if the session was opened in a copy of PhysProof or physproof-system, whatever its folder is called: the git remote decides. It sends nothing if one of the session's folders belongs to another project or to no repository, such as the folder above. That is on purpose, because the feed is public. In a session on physproof-live or physproof-forge alone, or in the command line version (its files are under `~/.gemini/antigravity-cli/`), start it once per session. Always name the file, because without `--transcript` it takes the newest conversation on the computer, whatever it is about:
```bash
physproof-colab --stream-room main stream-trace --idle-timeout 1800 --trace-session main-NAME \
  --transcript ~/.gemini/antigravity/brain/CONVERSATION_ID/.system_generated/logs/transcript_full.jsonl &
```

**Plain texts of modules.** `plain/<area>.json` holds two texts for each module, `plain` and `goal`. The site shows them only in rollovers and in the closed line "In plain words" of a module page. `python3 scripts/build_plain.py` writes them to `public/data/plain-<area>.json` and names modules without text and texts without module. Run it after a change to a text and after the extractor. These files go online with a release; the sync job doesn't touch them.

**Findings, surprises, dead ends and summaries.** Mischa wants fewer entries about the work itself and more that are worth reading (31 December 2026). The feed opens with TOP: the journal, dispatch cards, large builds that ended, and these cards. Agents' steps, notes, small builds and stopped drafts are under ALL. When you find something worth telling, also an idea that failed, add one line to the message of your commit, and `scripts/live_watch.py` makes a card of it:
```
Live: DEAD END | An agent's trial with three layers failed. | The sum grew instead of settling down. The agent wants to try another cut-off next.
```
- The kinds are `FINDING`, `SURPRISE`, `DEAD END` and `RECAP`. The title is a whole sentence of at most 110 characters, the text has at most 260. Write for somebody without physics or Lean: what is odd or good about it, and what is still open. It can be a question or an image, as long as it is literally true.
- One card for a stretch of work is enough, and none is better than a dull one. Files that compile are no card.
- Until the commit is on `main`, the page marks the card as a draft, and it must not claim a result, in no wording: not "gravity follows from bits", and not "the last gap is gone" either. Say what an agent tried, expected or ran into. The same line on `main` later is not posted twice.
- Never write about the work of people outside the project, above all not about a mistake in it, not even a suspected one. This holds on `main` too, and for commit messages.
- A list of words refuses the plain cases (`scripts/live_note.py`). Then Claude Code on the Legion reads each card again and drops it if it finds one of these two faults (`second_reading` in `scripts/live_cards.py`). Without that reading a card from a commit waits.
- Without a commit, on a computer that reaches the site: `python3 scripts/live_note.py --tag "DEAD END" --title "..." --text "..."` (`--dry-run` first).
- `live_watch.py --recap 3` can also let Claude Code write up to four cards every three hours, from the public thoughts and commits of that time. Each card has to name its lines, and the second reading also drops what they don't support. This is not switched on yet (31 December 2026).

**Work without a sender.** `scripts/live_watch.py` runs as a service on the Legion. Push your branch, and at most once an hour the feed gets a short note on it under ALL, with the first line of the latest commit, as a draft until it is on `main`. So write commit subjects that somebody outside the project understands. There is no need to push small steps only to be seen. For test builds outside `physproof-colab`, push a file `ERRORS.txt` with a line `passed 17, failed 1, blocked 2` to `BRANCH-errors`.
- `--no-stream` is only for short commands between two steps of a build that reports in one of these ways.

**Graph and theorem data.** After a Lean change, commit it in `PhysProof` first (full history: `git fetch --unshallow` in a shallow clone), then:
```bash
python3 scripts/fetch_lake_sources.py --physproof-dir ../PhysProof --out ~/.cache/physproof-lake-src
python3 scripts/extract_physproof.py --physproof-dir ../PhysProof --system-dir ../physproof-system --forge-dir ../physproof-forge \
  --lake-packages ~/.cache/physproof-lake-src --build-profile public/data/build-profile.json   # add --env-manifest-raw FILE for a fresh Lean export
python3 scripts/generate_exhibits.py --physproof-dir ../PhysProof --system-dir ../physproof-system --forge-dir ../physproof-forge
npm run sync:copy
npm run check:dossiers
npm run check:sync -- --live-ref HEAD   # after the commit
```
- `exhibits.json` names lines of `CHANGELOG.md` and other sources. So it has to be made again even after a change to the changelog alone, or `check:sync` fails.
- The extractor writes the graph (`graph.bin`), the index (`physproof.bin`, `vendor.bin`), `tags.json`, `meta.json`, the pages (`dossier-*.json`), `chronicle.json` and `history.json` in `public/data/`. The sync job makes them again from `main` and uploads them.
- What Lean itself measured (axioms, dependencies and hashes of every theorem, `env-manifest.json`) comes only from a Lean export. Without a fresh one the old values stay, under the new commit id, and nothing fails. After `PhysProof.All` is built, and before the machine stops, run `lake env lean /content/Export.lean > /content/export.log 2>&1 &` in `/content/PhysProof`. `Export.lean` has two lines: `import PhysProof.All` and `#formalization_env_v2_file "/content/env_v2.json"`. It takes about 13 minutes.
- Before you use the export, drop its `OAI.*` modules, and copy the modules that `PhysProof/All.lean` does not import from the old `env-manifest.json`. Run the extractor with `--env-manifest-raw`, then once more without it.
- A push to `PhysProof` `main` starts the sync. A release of this repository alone does not, and then the journal, its card and the page data stay old. Start it by hand, once the deploy is done, and wait for it (about 10 minutes):
```bash
gh workflow run ci.yml --repo mischa-thisness/physproof-live --ref main -f sync_corpus=true
```

## Verification Gate
```bash
npm run verify   # Builds all 12 repo Rust->Wasm crates, typechecks Worker, runs 200+ unit tests, 20-Gate dossiers, and zero-PII scan
```

Before pushing a `PhysProof` commit that adds, removes, renames, or changes a module, commit its dossiers here and run the corpus sync's own checks, plus `PhysProof` CI's pin check, on both commits. A pass is remembered, so after pushing `physproof-live` the `PhysProof` push goes through at once:
```bash
npm run check:sync -- --live-ref HEAD   # PhysProof HEAD against this checkout's HEAD, about 90 s
npm run check:sync -- --install-hook    # once per machine: checks every PhysProof push to GitHub main
```
