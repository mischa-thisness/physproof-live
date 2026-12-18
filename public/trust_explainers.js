// PhysProof Live — Plain-Language Rollover Helper for All 5 Repository TRUST.md Contracts
// Strictly lazy-loaded via /md_viewer.js (+0 B cold boot, +0 B on TRUST.md bodies, zero innerHTML, zero inline styles, 0 Hz static).
// Dual-layer format: `${plainAndDetail}\x1e${whyItMatters}` rendered natively by /tooltips.js (#ppl-tooltip).

const SEP = '\x1e';
const tip = (title, tag, tone, body, intuition) => Object.freeze({
  title,
  tag,
  tone,
  body: intuition ? `${body}${SEP}${intuition}` : body,
});

// 1. Contract-vs-Reality HUD strip explainers
export const TRUST_HUD_TIPS = Object.freeze({
  verdict_ok: tip(
    'Contract Verified Live',
    'LIVE AUDIT',
    'pure',
    'Every human-ratified Tier-A safety bound in this TRUST.md was compared right now in your browser against live repository telemetry from R2 (/meta.json) and the 85-closure manifest (/proofs.json), and every bound passed.',
    'Plain English: The safety rules written on this page actually match what is live in production right now—not an outdated marketing claim.'
  ),
  verdict_breach: tip(
    'Tier-A Ratchet Breach Detected',
    'LIVE AUDIT',
    'ax',
    'At least one monotonic safety bound in Tier A failed against live /meta.json or /proofs.json reality. This banner turns red immediately instead of silently hiding drift.',
    'Plain English: An alarm bell—live reality broke a promise written in this contract, so the site refuses to pretend everything is green.'
  ),
  summary: tip(
    'Live Ratchet Check Summary',
    'TIER-A CHECK',
    'live',
    'Shows how many Tier-A safety rules were parsed from this TRUST.md and checked live. When you see "R2 ahead of pin", newer commits landed after TRUST.md was last stamped while still passing every Tier-A safety ratchet.',
    'Plain English: The rules are checked automatically against live data; "R2 ahead of pin" simply means the codebase moved forward safely without breaking any guarantee.'
  ),
  prov_live: tip(
    'Live R2 Telemetry Provenance',
    'PROVENANCE',
    'live',
    'The numbers powering this verification badge were fetched live from Cloudflare R2 (/meta.json and /proofs.json) at the shown 7-character commit SHA, not from a stale cached copy.',
    'Plain English: Tells you exactly which snapshot of the codebase produced the green checkmark, so stale numbers can never masquerade as live.'
  ),
  prov_fallback: tip(
    'Static Fallback Provenance',
    'PROVENANCE',
    'sorry',
    'Live R2 telemetry was unavailable when this document rendered, so the HUD explicitly discloses that it fell back to the static pin embedded in TRUST.md rather than claiming a live check.',
    'Plain English: Honest fallback—if the live feed could not be reached, the page tells you upfront instead of faking a live green light.'
  ),
  guide_toggle: tip(
    'Plain-Language Hover Helper',
    'PLAIN GUIDE',
    'live',
    'Attaches dual-layer plain-English explanations and extra technical detail to section headings, Tier-A ratchets, Tier-B pins, strata, linters, and key terms across all 5 TRUST.md contracts—without inserting a single word into TRUST.md.',
    'Plain English: Hover any section title, table row, or dotted term for a quick human translation. Click here to turn rollovers on or off anytime.'
  ),
});

// 2. Section heading explainers (matched by normalized lowercase heading text substring)
const SECTION_RULES = [
  ['tier a', tip(
    'Tier A — Unbreakable Safety Ratchets',
    'SECTION GUIDE',
    'pure',
    'Human-ratified safety rules enforced automatically by CI and offline Gate 15. Automation (--stamp-trust) is forbidden from ever relaxing a Tier-A bound—numbers can only move in the safer direction (e.g., fewer axioms or more killed mutants).',
    'Plain English: The constitution of this repo. Scripts can update inventory counts below, but no bot is allowed to lower the safety bar here.'
  )],
  ['tier b', tip(
    'Tier B — Machine-Stamped Inventory Pins',
    'SECTION GUIDE',
    'live',
    'Current factual counts (file totals, declaration counts, commit SHAs, ROM counts) stamped mechanically from live build artifacts and cross-checked across README.md, AGENTS.md, llms.txt, and proofs.json by Gate 15.',
    'Plain English: The live odometer. Keeping exact changing numbers inside this stamped table prevents stale numbers from rotting across documentation.'
  )],
  ['observatory trust boundary', tip(
    'Four-Stratum Observatory Boundary',
    'SECTION GUIDE',
    'live',
    'Maps what physproof-live can and cannot affect: Stratum 0 is an independent browser proof verifier (nanoda_lib Wasm), Stratum 1 is 10 bare-metal Rust Wasm cores, Stratum 2 is the hardened source proxy & append-only logs, and Stratum 3 is CSP/privacy hygiene.',
    'Plain English: Even if this entire website were compromised, it cannot forge a Lean proof—because your own browser independently re-checks the proof math.'
  )],
  ['epistemic & tcb matrix', tip(
    'Four-Stratum Trust & TCB Matrix',
    'SECTION GUIDE',
    'pillar',
    'Separates every theorem by how much machinery you have to trust (its Trusted Computing Base, or TCB): from Stratum 0 (zero axioms, pure logic only) up to Stratum 3 (explicit frontier assumptions, physical silicon fabrication, or off-kernel tooling).',
    'Plain English: Not all proofs carry the same fine print. This ladder makes sure rock-solid zero-assumption proofs are never mixed up with open conjectures or physical hardware limits.'
  )],
  ['nine root linters', tip(
    'Nine Root Linters & Compile-Time Gates',
    'SECTION GUIDE',
    'pure',
    'Automated Lean 4 metaprograms run at compile time over all 66,320 declarations to catch vacuous or deceptive proofs—such as proving P → P, hiding sorry inside a definition, ignoring a physics hypothesis, or sneaking an axiom into a Tier-0 closure.',
    'Plain English: Even a valid math proof can be "technically true but meaningless" if its statement is rigged. These nine compile-time watchdogs block empty tricks automatically.'
  )],
  ['compiler & kernel escape-hatch', tip(
    'Compiler & Kernel Escape-Hatch Ratchet',
    'SECTION GUIDE',
    'ax',
    'Lists every Lean 4 backdoor that could bypass kernel checking (unsafe code, FFI @extern, compiler overrides, skipKernelTC, prelude injection) and locks almost all of them at strictly 0 across 1,706 project + 910 vendored files.',
    'Plain English: A proof assistant is only trustworthy if nobody sneaks around the referee. This lexer audit scans every file to verify every backdoor stays welded shut.'
  )],
  ['security & provenance guarantees', tip(
    'Proxy Security, MCP Parity & Live Honesty',
    'SECTION GUIDE',
    'live',
    'Explains three concrete edge guarantees: (1) /?src= only fetches allowlisted public repos and blocks config/secret files as strict JSON+nosniff, (2) Remote MCP and Browser WebMCP share identical single-source code, and (3) TRUST.md badges never fake live R2 status.',
    'Plain English: Prevents the source viewer from turning into an open web proxy or script-injection hole, and keeps AI agents and humans looking at the exact same data.'
  )],
  ['bv_decide confinement', tip(
    'bv_decide Pinning & Three-Way ROM Counts',
    'SECTION GUIDE',
    'live',
    'Pins the exact 8 lines where SAT-backed bitvector solving (bv_decide) is permitted in Stage-1 ISA/boot proofs (0 in OS IPC, superoptimizer, or silicon), and disambiguates why you see 8 Wasm ROMs, 10 ledger ROMs, and 11 QEMU boot images.',
    'Plain English: Explains exactly where automated SAT solving is allowed—and clears up why three different ROM counts are all simultaneously true.'
  )],
  ['supply-chain & zero-mathlib', tip(
    'Escape-Hatch, Supply-Chain & Zero-Mathlib Gates',
    'SECTION GUIDE',
    'pure',
    'Documents the trust scanner for physproof-system (zero backdoors, zero copyleft/compiler-hook dependencies), why the hardware/OS core forbids Mathlib imports for fast self-contained verification, and how 39 system + 46 PhysProof closures merge into 85.',
    'Plain English: Keeps the operating system and silicon proofs lean, fast, legally clean, and free of hidden dependencies.'
  )],
  ['three-zone separation', tip(
    'Three-Zone Privilege Separation & Gate-0',
    'SECTION GUIDE',
    'pillar',
    'PhysProof Forge is where AI/numerical search generates candidate controllers and proofs. Three-zone separation ensures search code (Zone 1) has zero kernel authority and every candidate must pass source/NDJSON cone pinning, blind audits, and Class A/C quarantine.',
    'Plain English: The "searcher" that invents ideas is completely walled off from the "referee" that accepts proofs—so a buggy or hallucinating optimizer can never fake a theorem.'
  )],
  ['archival scope vs active', tip(
    'Archival Fork vs Active Clean-Room Spine',
    'SECTION GUIDE',
    'sorry',
    'Compares the retired v4.32.2 fork (lean-quantum-info, MIT, frozen at commit 98e165e with known uncompilable experimental files) against the active clean-room PhysProof/QuantumInfo/ replacement (v4.36.0, CC0-1.0, 15 files, 0 sorry).',
    'Plain English: Explains why this archived repository still exists for historical provenance while all current quantum-information proofs live in a clean rewrite inside PhysProof.'
  )],
  ['licensing, vendored isolation', tip(
    'Licensing, Vendored Code & Out-of-Kernel Transport',
    'SECTION GUIDE',
    'neutral',
    'Tracks license boundaries (CC0-1.0 core vs tracked Apache-2.0 files), confirms vendored external libraries are audited to zero axioms and zero sorrys, and clarifies that Colab, GitHub Actions, and Cloudflare only transport artifacts—they cannot alter verdicts.',
    'Plain English: Clarifies who owns what, proves third-party math files face the same strict audit, and separates cloud hosting from mathematical truth.'
  )],
];

// 3. Table header column explainers
const TH_TIPS = new Map([
  ['ratchet key', tip('Ratchet Key', 'TABLE COLUMN', 'pure', 'Machine-readable name of a Tier-A safety invariant checked automatically against live /meta.json and /proofs.json by Gate 15 and this browser HUD.', 'Plain English: The exact name of the safety rule being enforced.')],
  ['op', tip('Monotonic Comparison Operator', 'TABLE COLUMN', 'pure', 'Direction of the safety lock: == requires an exact match (typically 0 backdoors), <= sets a ceiling that can only shrink, and >= sets a floor that can only grow.', 'Plain English: Which way the rule is allowed to move—ceilings can only get tighter, floors can only get higher.')],
  ['bound', tip('Constitutional Safety Bound', 'TABLE COLUMN', 'pure', 'The numeric, boolean, or SHA threshold ratified by humans. Automated scripts cannot relax this bound; violating it fails CI and turns the HUD red.', 'Plain English: The hard red line that the codebase is never allowed to cross.')],
  ['enforcing gate', tip('Automated Enforcing Gate', 'TABLE COLUMN', 'live', 'The concrete script, Lean compile-time assertion, or CI check that mechanically verifies this ratchet on every push.', 'Plain English: The exact robot watchdog that catches anyone who breaks this rule.')],
  ['pin key', tip('Machine-Stamped Pin Key', 'TABLE COLUMN', 'live', 'Identifier for an inventory measurement stamped by extract_physproof.py --stamp-trust and cross-checked for cross-file drift by Gate 15.', 'Plain English: A tracked count or version number kept in sync across all docs.')],
  ['stratum', tip('Trust Stratum (Layer 0 → 3)', 'TABLE COLUMN', 'pillar', 'Trust tier ordered from smallest Trusted Computing Base (Stratum 0: pure logic / independent verifier) to widest boundary (Stratum 3: frontier axioms or physical hardware).', 'Plain English: Step on the trust ladder—lower numbers mean fewer things you have to take on faith.')],
  ['axiom / trust basis', tip('Axiom & Trust Basis', 'TABLE COLUMN', 'pillar', 'Lists the exact mathematical axioms or external tools relied upon by proofs in this stratum.', 'Plain English: The exact fine print—what assumptions or tools must be sound for results in this row to hold.')],
  ['escape hatch', tip('Compiler / Kernel Escape Hatch', 'TABLE COLUMN', 'ax', 'A Lean language feature or metaprogramming hook capable of bypassing standard kernel typechecking if left unguarded.', 'Plain English: A trapdoor around the proof checker that we explicitly scan for and ban.')],
  ['ratchet ceiling', tip('Maximum Permitted Count', 'TABLE COLUMN', 'ax', 'Hard upper limit enforced by the nesting-aware Lean lexer. Almost every escape hatch is locked to strictly == 0.', 'Plain English: How many times this feature is allowed to appear—almost always zero.')],
]);

// 4. Ratchet, Pin, Linter, Escape-Hatch, and Term Explainers (normalized lowercase key -> tip)
const KEY_TIPS = new Map([
  // Tier-A Ratchets & Tier-B Pins (5 repos)
  ['forbidden_escape_hatches', tip(
    'Zero Forbidden Escape Hatches',
    'TIER-A RATCHET',
    'pure',
    'Counts any occurrence of unsafe, implemented_by, csimp, @extern, skipKernelTC, trustedArith, prelude injection, direct Lean.ofReduceBool, or non-TCB environment mutation across all project and vendored Lean files. Locked at strictly == 0.',
    'Plain English: Guarantees zero trapdoors around Lean\'s math referee anywhere in the repository.'
  )],
  ['verified_closures', tip(
    'Verified Standalone Proof Closures (85)',
    'TIER-A RATCHET',
    'pure',
    'Total exported lean4export 3.1.0 proof closures (46 from Layer-6 PhysProof + 39 from Layers 1–4 physproof-system, including 6 pure-CIC₀ cmos0_* closures) that anyone can independently re-check in their browser via nanoda_lib kernel.wasm.',
    'Plain English: 85 self-contained proofs packaged so your own browser can re-verify them from scratch without trusting our servers.'
  )],
  ['wasm_cores', tip(
    '10 Bare-Metal Rust Wasm Cores',
    'TIER-A RATCHET',
    'live',
    'All heavy compute runs in 9 zero-glue #![no_std] Rust Wasm crates (physproof, edge, ui, log, graph, riscv, soc, control, tips) plus unmodified upstream nanoda_lib (kernel.wasm), keeping JS a thin DOM/network shim.',
    'Plain English: Ten tiny, fast Rust WebAssembly engines power the proof checker, RISC-V emulator, silicon simulator, and graph physics right inside your browser.'
  )],
  ['allowlisted_source_repos', tip(
    '17 Allowlisted Source Repositories',
    'TIER-A RATCHET',
    'live',
    'The edge source proxy (/?src=) only fetches from 17 explicitly pinned public GitHub repositories (5 PhysProof repos + 12 Lean 4 / Mathlib / nanoda upstream repos). Arbitrary URLs or unlisted repos are rejected with HTTP 400.',
    'Plain English: The built-in code viewer can only read from 17 approved open-source math/hardware repos—never arbitrary websites.'
  )],
  ['mcp_tools', tip(
    '16 Read-Only MCP & WebMCP Tools',
    'TIER-A RATCHET',
    'live',
    'Both Remote MCP (mcp.physproof.thisness.us) and Browser WebMCP (navigator.modelContext) expose the exact same 16 read-only inspection tools—including glossary, 5-repo docs, live feeds, labs, and source reading—verified by automated parity tests.',
    'Plain English: AI assistants get 16 read-only research tools to query proofs, docs, and source code directly, with zero ability to modify anything.'
  )],
  ['mcp_resources', tip(
    '11 Read-Only MCP Resources',
    'TIER-A RATCHET',
    'live',
    'Static and live URI resources (physproof://overview, proofs, glossary, trust, chronicle, lab, silicon, etc.) exposed via JSON-RPC resources/list for structured AI ingestion.',
    'Plain English: Eleven direct data feeds that let AI tools pull structured summaries of proofs, glossary terms, and trust contracts in one call.'
  )],
  ['privacy_scan_findings', tip(
    'Zero PII / Secret Findings',
    'TIER-A RATCHET',
    'pure',
    'scripts/privacy_scan.py scans every tracked text file (208+ files) on every verify run for surnames, personal emails, private/Tailscale IPs, workstation home paths, and API tokens. Must stay == 0.',
    'Plain English: An automated privacy guard ensures no personal info, local file paths, or secret keys ever slip into a commit.'
  )],
  ['cold_boot_inline_scripts', tip(
    'Zero Inline Scripts (Strict CSP)',
    'TIER-A RATCHET',
    'pure',
    'HTTP Content-Security-Policy enforces script-src \'self\' \'wasm-unsafe-eval\'; worker-src \'self\'; style-src \'self\' with zero unsafe-inline scripts or styles, zero innerHTML, and zero inline-style mutations in lazy drawers.',
    'Plain English: The browser itself blocks any injected inline script from running, shutting down cross-site scripting (XSS) attacks.'
  )],
  ['bv_decide_total', tip(
    'SAT-Backed Bitvector Solver Ceiling (bv_decide)',
    'TIER-A RATCHET',
    'live',
    'bv_decide calls the external CaDiCaL SAT solver and asks Lean\'s kernel to check the resulting LRAT proof certificate. Locked to == 0 in PhysProof and strictly <= 8 Stage-1 sites in physproof-system (3 in Rv64Isa.lean + 5 in BootProof.lean; 0 in OS IPC, superopt, or silicon).',
    'Plain English: Automated SAT solving is tightly fenced—zero uses in physics proofs and at most 8 pinned bit-level spots in hardware boot proofs.'
  )],
  ['bv_decide_hits', tip(
    'Observed bv_decide Invocations',
    'TIER-B PIN',
    'live',
    'Exact lexer-verified count of bv_decide tactic calls in the repository (0 in PhysProof; 8 confined Stage-1 sites in physproof-system).',
    'Plain English: Live headcount of SAT-assisted bitvector steps, verified against the Tier-A ceiling.'
  )],
  ['native_decide_ceiling', tip(
    'Compiler-Evaluated Proof Ceiling (native_decide)',
    'TIER-A RATCHET',
    'sorry',
    'native_decide compiles a decidable check to native code and trusts the Lean compiler\'s boolean result (Lean.ofReduceBool). Locked to == 0 in physproof-system and <= 24 across 6 pinned ItFromBit/GapCorrectness* files in PhysProof—allowed only to shrink.',
    'Plain English: A fast shortcut that trusts the compiler instead of the small math kernel. It is quarantined to 6 specific files in PhysProof, banned in hardware/OS proofs, and can never increase.'
  )],
  ['native_decide_hits', tip(
    'Observed native_decide Sites',
    'TIER-B PIN',
    'sorry',
    'Exact count of compiler-evaluated native_decide calls (24 across 6 pinned GapCorrectness* files in PhysProof; 0 in physproof-system).',
    'Plain English: Every single compiler shortcut is counted and pinned to its exact file so no new ones can sneak in.'
  )],
  ['native_decide_files', tip(
    'Pinned native_decide File Count (6)',
    'TIER-B PIN',
    'sorry',
    'Only 6 explicitly allowlisted files under PhysProof/Foundations/ItFromBit/ may contain native_decide; any occurrence anywhere else fails CI immediately.',
    'Plain English: Even if the total count dropped, you still cannot move a compiler shortcut into a different file.'
  )],
  ['root_linters', tip(
    '9 Compile-Time Root Linters',
    'TIER-A RATCHET',
    'pure',
    '8 zero-error linters (vacuousDecl, sorryInDef, barePropField, impossibleInstance, synTaut, checkUnivs, universeBumpWitness, unsuppressable tierZeroHygiene) plus the pinned-baseline unusedPhysicsHyp linter in RootGates.lean.',
    'Plain English: Nine automated anti-cheating checks run directly inside Lean every time the library compiles.'
  )],
  ['unused_physics_hyp', tip(
    'Unused Physics Hypothesis Ceiling (<= 28 / 66,320)',
    'TIER-A RATCHET',
    'live',
    'Tracks theorems that declare a physics hypothesis without essentially using it in the proof term (closing sneaky dead `have _ := h` discards). Currently 28 out of 66,320 declarations, pinned with #guard_msgs so it can only ratchet downward.',
    'Plain English: Catches proofs that pretend to use a physical assumption in their title but ignore it inside the proof. Only 28 legacy cases remain out of 66,320 declarations, and the limit only goes down.'
  )],
  ['sorry_in_defs', tip(
    'Zero sorry Inside Definitions',
    'TIER-A RATCHET',
    'pure',
    'Forbids placeholder sorry inside any def or opaque (not just theorems). A sorry inside a definition can silently collapse an entire mathematical object into garbage.',
    'Plain English: Leaving a proof unfinished is tracked openly, but leaving a definition unfinished can corrupt everything built on top—so it is strictly banned.'
  )],
  ['vendored_axioms', tip(
    'Zero Custom Axioms in Vendored Code',
    'TIER-A RATCHET',
    'pure',
    'Verifies that third-party vendored Lean code (vendor/elliptic-pde and vendor/openai-pi-exponent) introduces strictly 0 custom axioms beyond standard Lean logic.',
    'Plain English: External math libraries copied into the repo are held to the exact same zero-extra-assumptions standard.'
  )],
  ['vendored_sorrys', tip(
    'Zero sorrys in Vendored Code',
    'TIER-A RATCHET',
    'pure',
    'Compile-time environment checks prove all vendored files under vendor/elliptic-pde and vendor/openai-pi-exponent contain strictly 0 unfinished sorry placeholders.',
    'Plain English: Every third-party proof bundled in the repo is 100% complete—zero gaps.'
  )],
  ['permanent_sorry_registry_valid', tip(
    'Permanent-Sorry Frontier Registry',
    'TIER-A RATCHET',
    'pillar',
    '12 deliberately unproved open mathematical frontiers (such as Millennium-level open problems) are explicitly registered in PermanentSorryRegistry.lean so they stay quarantined, visibly badged, and never silently claimed as proved.',
    'Plain English: Genuine unsolved problems in science are logged in an official registry so the system clearly separates proved theorems from open frontiers.'
  )],
  ['silicon_scope_entries', tip(
    '14 Formalized Silicon Scope Ledger Entries',
    'TIER-A RATCHET',
    'live',
    'SOC-001 through SOC-014 in SiliconScopeLedger.lean enumerate every hardware security property—from RV64 ISA and PMP lock latches to RTL noninterference and SKY130A CMOS transistor physics—checked at compile time by ledger_count_exact.',
    'Plain English: Fourteen itemized hardware guarantees, each spelling out both what IS proved and what physical assumptions sit outside the proof.'
  )],
  ['hardware_mutants_killed', tip(
    '17/17 Hardware Mutants Killed',
    'TIER-A RATCHET',
    'pure',
    '11 deliberate RTL bug injections (e.g., dropping a PMP lock latch or leaking an OTP key) plus 6 deliberate CMOS transistor-level fault mutants are tested against the proof suite—and all 17/17 fail closed as expected.',
    'Plain English: We deliberately planted 17 realistic hardware bugs to test our own proofs—and the proofs caught every single one.'
  )],
  ['rtl_mutants_killed', tip(
    '11/11 RTL Hardware Mutants Killed',
    'TIER-B PIN',
    'pure',
    'Mutant01..Mutant11 inject broken Verilog/RTL security logic (dropped locks, leaked vault bus, bypassed traps) and verify that the formal proofs immediately reject the buggy chip.',
    'Plain English: Eleven deliberate digital-circuit bugs, all caught automatically by the formal proofs.'
  )],
  ['cmos_mutants_killed', tip(
    '6/6 CMOS Transistor Mutants Killed',
    'TIER-B PIN',
    'pure',
    'Six transistor-level fault injections (stuck-open pull-up, shorted switch, broken static discipline) rejected inside pure CIC₀ by CmosMutants0.all_six_cmos_mutants_killed.',
    'Plain English: Six deliberate transistor-level physics bugs, all caught with zero axioms.'
  )],
  ['system_closures', tip(
    '39 System-Layer Exported Closures',
    'TIER-A RATCHET',
    'pure',
    'Includes 6 pure-CIC₀ cmos0_* closures, 14 PhysProofOS microkernel closures, 4 PhysProofISA closures, 14 soc_* RTL closures, and 1 system_* end-to-end integration closure, all SHA-256 signature-pinned.',
    'Plain English: Thirty-nine standalone hardware and operating-system proofs ready for browser re-verification.'
  )],
  ['zero_mathlib_core', tip(
    'Zero-Mathlib 4-Package Hardware Core',
    'TIER-A RATCHET',
    'pure',
    'isa/, os/, silicon/, and integration/ never import Mathlib4. That keeps the kernel/hardware TCB minimal, builds fast, and prevents real-analysis abstractions from leaking into discrete digital circuits.',
    'Plain English: The CPU, OS, and chip proofs are built from bare Lean primitives alone—small, fast, and self-contained.'
  )],
  ['kernel_authority', tip(
    'Zero Kernel Authority in Forge (== 0)',
    'TIER-A RATCHET',
    'pure',
    'PhysProof Forge sits strictly outside every proof kernel. Its neural trainers, branch-and-bound solvers, and campaign scripts can only propose artifacts—never approve or mint a theorem.',
    'Plain English: The AI/numerical search lab has zero veto or rubber-stamp power over the math checker.'
  )],
  ['guard_mutants_killed', tip(
    '66+ Anti-Goodhart Guard Mutants Killed',
    'TIER-A RATCHET',
    'pure',
    'guards/guard_mutation.py deliberately sabotages Forge\'s own safety guards 66+ ways (e.g., weakening path quarantine or skipping prelude checks) on both Ubuntu and Windows CI and requires a 100% kill rate.',
    'Plain English: Even the safety guards themselves are stress-tested with 66+ deliberate sabotage attempts to prove they cannot silently break.'
  )],
  ['planted_z233_transpose_mutant_rejected', tip(
    'Planted DESI Covariance Transpose Mutant Caught',
    'TIER-A RATCHET',
    'pure',
    'Wave-3 empirical cosmology loader injects a deliberate matrix-transpose bug into the 13-point DESI DR2 BAO covariance matrix and confirms the validation harness fails closed instead of producing bogus statistics.',
    'Plain English: A classic real-world scientific data bug (accidentally transposing a covariance table) was planted on purpose to prove the data pipeline catches it.'
  )],
  ['autonomous_rsi_default_enabled', tip(
    'Autonomous Self-Modification Off by Default',
    'TIER-A RATCHET',
    'live',
    'Autonomous rsi/auto/* improvement loops remain disabled unless explicitly enabled by a human operator, preventing unreviewed background mutations.',
    'Plain English: No self-modifying agent loop runs on its own without explicit human opt-in.'
  )],
  ['copyleft_runtime_deps', tip(
    'Zero Copyleft Runtime Dependencies',
    'TIER-A RATCHET',
    'pure',
    'Gate G0-SPDX verifies that PhysProof Forge\'s core guard runtime uses Python >= 3.10 standard library only (0 third-party or GPL/LGPL dependencies).',
    'Plain English: The core safety scripts need zero external Python packages, eliminating third-party supply-chain and license risk.'
  )],
  ['archival_status', tip(
    'ARCHIVAL_BASELINE — Frozen Historical Repo',
    'TIER-A RATCHET',
    'sorry',
    'Marks lean-quantum-info as permanently read-only and superseded by the clean-room PhysProof/QuantumInfo/ spine (v4.37.0, CC0-1.0, 0 sorry).',
    'Plain English: This repository is a museum snapshot kept for historical citation links—not active code.'
  )],
  ['archival_commit_sha', tip(
    'Immutable Archival Snapshot SHA',
    'TIER-A RATCHET',
    'sorry',
    'Locks source-proxy resolution of ClassicalInfo.* and repo=quantuminfo to exact commit 98e165e0348c67854470d2e568d4b39310da3a5f so archival links never drift.',
    'Plain English: Pinned to one exact historical commit forever so old links always show the exact code they cited.'
  )],
  ['physproof_closure_custom_axioms', tip(
    'Zero Custom Axioms in SSA Closure',
    'TIER-A RATCHET',
    'pure',
    'Verifies that the Strong Subadditivity (SSA) closure originally drawn from the archival repo depended only on standard Lean axioms {propext, Classical.choice, Quot.sound}.',
    'Plain English: Even the historical quantum-entropy results used no custom shortcuts.'
  )],
  ['active_physproof_imports', tip(
    'Zero Active Imports from Archival Fork',
    'TIER-A RATCHET',
    'pure',
    'Confirms PhysProof/lakefile.toml has completely severed vendor/lean-quantum-info/—active builds rely exclusively on the clean-room v4.37.0 PhysProof/QuantumInfo/ modules.',
    'Plain English: Active PhysProof builds do not pull a single line of code from this archived fork.'
  )],
  ['pinned_sha', tip(
    'Pinned Commit SHA',
    'TIER-B PIN',
    'live',
    'Git commit hash at the moment this TRUST.md inventory table was last mechanically stamped by --stamp-trust.',
    'Plain English: Exact fingerprint of the code version these inventory counts came from.'
  )],
  ['toolchain', tip(
    'Pinned Lean 4 Compiler Toolchain',
    'TIER-B PIN',
    'live',
    'Exact leanprover/lean4 release version from lean-toolchain (v4.37.0 across all active repos; v4.32.2 frozen in archival lean-quantum-info).',
    'Plain English: Exact version of the Lean proof checker required to reproduce every proof identically.'
  )],
  ['mathlib_rev', tip(
    'Pinned Mathlib4 Commit',
    'TIER-B PIN',
    'live',
    'Exact 40-character Git commit of leanprover-community/mathlib4 from lake-manifest.json, ensuring every upstream mathematical definition is bit-for-bit reproducible.',
    'Plain English: Locks the standard community math library to one exact commit so nothing shifts underneath.'
  )],
  ['lean_files', tip(
    'Audited Lean File Count',
    'TIER-B PIN',
    'live',
    'Exact number of project .lean source files scanned by the escape-hatch lexer (1,773 in PhysProof; 48+ in physproof-system).',
    'Plain English: Every single Lean file in the repo—counted and scanned with zero blind spots.'
  )],
  ['audited_decls', tip(
    '66,479 Audited Declarations',
    'TIER-B PIN',
    'live',
    'Total Lean definitions, lemmas, structures, and theorems inspected by RootGates.lean\'s compile-time root linters.',
    'Plain English: Over sixty-six thousand individual math building blocks checked automatically by the linters.'
  )],
  ['live_project_axioms', tip(
    '74 Explicitly Quarantined Project Axioms',
    'TIER-B PIN',
    'pillar',
    'Exact inventory of explicit physical postulates and open-frontier axioms tracked in LiveAxiomInventory.lean. Adding any unlisted axiom breaks the build immediately.',
    'Plain English: Every physical assumption or unproved postulate is listed in a public ledger—nothing can be assumed secretly.'
  )],
  ['retired_axioms', tip(
    '44 Retired Axioms (Proved From First Principles)',
    'TIER-B PIN',
    'pure',
    'Previously assumed axioms that have since been completely proved as theorems and permanently locked via assert_axiom_retired so they can never be reintroduced.',
    'Plain English: Forty-four assumptions we used to take for granted that have now been proved outright and banned from returning.'
  )],
  ['permanent_sorry_modules', tip(
    '12 Protected Frontier Sorry Modules',
    'TIER-B PIN',
    'pillar',
    'Twelve explicitly registered open mathematical problems (PermanentSorryRegistry.lean) that are intentionally left unproved until mathematics itself solves them.',
    'Plain English: Twelve clearly marked "open problem" boundaries—honestly flagged rather than hidden.'
  )],
  ['quantum_info_cleanroom_files', tip(
    '15 Clean-Room QuantumInfo Files',
    'TIER-B PIN',
    'pure',
    'Self-contained CC0-1.0 quantum information modules under PhysProof/QuantumInfo/ on Lean v4.37.0 with 0 sorrys and 0 custom axioms.',
    'Plain English: Fifteen fresh, zero-gap quantum information files that replaced the older archived fork.'
  )],
  ['physproof_closures', tip(
    '46 Layer-6 PhysProof Browser Closures',
    'TIER-B PIN',
    'pure',
    'Forty-six mathematical-physics and neural-control proof closures exported from PhysProof for client-side nanoda_lib verification.',
    'Plain English: The 46 physics and control proofs inside the 85-proof browser verifier.'
  )],
  ['cmos0_theorems', tip(
    '111 Pure-CIC₀ CMOS0 Transistor Theorems',
    'TIER-B PIN',
    'pure',
    'Theorems in Cmos0.lean proving transistor-level static discipline and 4-valued switch-lattice laws with strictly 0 axioms, 0 Quot, and 0 opaque.',
    'Plain English: Over a hundred proofs about how physical silicon switches form clean digital 0s and 1s—using zero mathematical axioms.'
  )],
  ['cmos_mutants_theorems', tip(
    '16 CMOS Mutant-Kill Theorems',
    'TIER-B PIN',
    'pure',
    'Pure-CIC₀ theorems in CmosMutants0.lean certifying that all 6 injected transistor faults break the static-discipline contract.',
    'Plain English: Formal proofs that deliberately broken transistors fail verification.'
  )],
  ['cmos_bridge_theorems', tip(
    '23 Cross-Layer CMOS Bridge Theorems',
    'TIER-B PIN',
    'pure',
    'Refinement theorems in CmosBridge.lean connecting switch-level CMOS0 behavior cleanly up to RTL digital logic gates.',
    'Plain English: The formal bridge linking analog-inspired transistor switches to digital logic gates.'
  )],
  ['wasm_roms', tip(
    '8 Interactive Browser Wasm ROMs',
    'TIER-B PIN',
    'live',
    'Eight RISC-V binary images executable step-by-step right inside your browser via public/riscv.wasm (the #os tab).',
    'Plain English: Eight verified tiny operating-system images you can actually run live in your browser.'
  )],
  ['ledger_roms', tip(
    '10 Silicon Scope Ledger ROMs',
    'TIER-B PIN',
    'live',
    'Ten boot ROM artifacts tracked inside SiliconScopeLedger.lean (SOC-005), including two non-interactive verification targets beyond the 8 browser ROMs.',
    'Plain English: The 8 browser ROMs plus 2 extra verification-only boot images logged in the silicon ledger.'
  )],
  ['qemu_roms', tip(
    '11 QEMU virt CI Boot Images',
    'TIER-B PIN',
    'live',
    'Eleven full ELF64 bare-metal images booted inside real QEMU RISC-V virtual machines during CI (including superoptimizer splice tests).',
    'Plain English: Eleven complete bootable disk images tested inside an actual RISC-V machine emulator on every CI run.'
  )],
  ['nanoda_lib_version', tip(
    'Independent Rust Proof Checker (nanoda_lib 0.4.33)',
    'TIER-B PIN',
    'pure',
    'Unmodified upstream ammkrn/nanoda_lib 0.4.33 compiled to WebAssembly (kernel.wasm). It implements Lean\'s type theory independently in Rust so you do not have to trust Lean\'s C++ kernel alone.',
    'Plain English: A completely separate second referee written in Rust that runs on your own CPU inside the browser.'
  )],
  ['docs_indexed', tip(
    'Unified 5-Repo Docs Catalog (72+ Docs)',
    'TIER-B PIN',
    'live',
    'Indexes 100% of docs/**/*.md across all 5 PhysProof repos plus all 5 TRUST.md contracts and NOTICE.md inside public/docs_data.js.',
    'Plain English: Every charter, research audit, spec, and trust contract across all five repos is searchable and readable right in this viewer.'
  )],
  ['glossary_terms', tip(
    '119 Single-Source Glossary Entries',
    'TIER-B PIN',
    'live',
    '119 domain concepts in public/glossary_data.js with an acyclic prerequisite DAG, 3 guided trails, and zero duplication across UI, Remote MCP, and WebMCP.',
    'Plain English: A built-in interactive dictionary of 119 physics, Lean, and silicon terms shared by humans and AI agents.'
  )],
  ['app_js_cap_bytes', tip(
    'Cold-Boot JS Byte Ceiling (132 KB)',
    'TIER-B PIN',
    'live',
    'Hard automated size cap on public/app.js so initial page paint stays under 20 ms while heavy views stay strictly lazy-loaded.',
    'Plain English: Keeps the front door tiny and instant—heavy viewers only load if you actually click them.'
  )],
  ['app_css_cap_bytes', tip(
    'Cold-Boot CSS Byte Ceiling (160 KB)',
    'TIER-B PIN',
    'live',
    'Hard automated size cap on public/app.css; all Markdown, glossary, and viewer styles live in lazy public/lean_viewer.css.',
    'Plain English: Prevents styling bloat from slowing down initial load.'
  )],
  ['tips_wasm_cap_bytes', tip(
    'Rollover Wasm Engine Cap (380 KB)',
    'TIER-B PIN',
    'live',
    'Size ceiling on public/tips.wasm, which packs 970+ dual-layer tooltips in a single compiled Rust SIMD128 binary with O(1) KIND_OFFSETS lookup.',
    'Plain English: Keeps the entire interactive tooltip database compact and blazing fast.'
  )],
  ['glossary_match_br11_cap_bytes', tip(
    'Ambient Term Matcher Cap (4 KB Brotli-11)',
    'TIER-B PIN',
    'live',
    'Wire-size cap on public/glossary_match.js so live feeds and Markdown docs can match 119 glossary terms in O(n) time without fetching the full 62 KB glossary prose.',
    'Plain English: A featherweight 4 KB matcher spots glossary terms instantly without downloading the whole encyclopedia.'
  )],
  ['duffing_certified_cells', tip(
    '592 Certified Duffing Phase-Space Cells',
    'TIER-B PIN',
    'pure',
    'Neural controller stability for the nonlinear Duffing oscillator (PP-0034) is verified across 592 exact rational cells exported into 16 zero-Mathlib Lean 4 shards.',
    'Plain English: Proves mathematically that a trained neural controller stabilizes a chaotic nonlinear oscillator across 592 regions—no simulation guesswork.'
  )],
  ['core_runtime', tip(
    'Zero-Dependency Python Stdlib Core',
    'TIER-B PIN',
    'pure',
    'Forge\'s safety and audit guards run on pure Python 3.10+ standard library with zero pip dependencies, keeping CI deterministic and tamper-resistant.',
    'Plain English: No external package downloads needed to run the security checks.'
  )],
  ['docs_count', tip(
    '11 Forge Research & Audit Docs',
    'TIER-B PIN',
    'live',
    'All 11 Markdown charters, verdict cards, and Wave-2/3 campaign receipts in physproof-forge/docs/, surfaced directly in the #engine DOCS ▾ menu.',
    'Plain English: Complete paper trail of every Forge experiment and failed/passed campaign.'
  )],

  // Nine Root Linters & Compile-Time Gates (PhysProof)
  ['vacuousdecl', tip(
    'vacuousDecl — Anti-Tautology Linter',
    'ROOT LINTER',
    'pure',
    'Blocks declarations that prove trivial logical identities like a = a, P → P, False → P, or ∃ x, x = x (narrowly exempting genuine structure field projections).',
    'Plain English: Stops anyone from padding the theorem count with "water is wet" tautologies.'
  )],
  ['sorryindef', tip(
    'sorryInDef — Zero Incomplete Definitions',
    'ROOT LINTER',
    'pure',
    'Rejects any def or opaque containing sorry, including private _-prefixed helper definitions.',
    'Plain English: Forbids building definitions out of placeholder dust.'
  )],
  ['barepropfield', tip(
    'barePropField — No Hidden Assumption Fields',
    'ROOT LINTER',
    'pure',
    'Catches Lean structures that slip an unproved Prop field inside a data record, which could silently act like a disguised axiom.',
    'Plain English: Stops someone from smuggling an unproven assumption inside a data container instead of proving it.'
  )],
  ['impossibleinstance', tip(
    'impossibleInstance — No Contradictory Typeclasses',
    'ROOT LINTER',
    'pure',
    'Detects typeclass instances whose assumptions are mutually contradictory or uninhabited, which would make every downstream theorem vacuously true.',
    'Plain English: Blocks "if 0 = 1, then anything is true" loopholes hidden inside typeclass assumptions.'
  )],
  ['syntaut', tip(
    'synTaut — Syntactic Tautology Guard',
    'ROOT LINTER',
    'pure',
    'Scans declaration types for syntactic tautologies that carry zero real mathematical content.',
    'Plain English: Another guard ensuring theorems actually say something non-trivial.'
  )],
  ['checkunivs', tip(
    'checkUnivs — Universe Polymorphism Audit',
    'ROOT LINTER',
    'pure',
    'Catches accidental extra universe parameters that can silently detach a theorem from the concrete mathematical types it was supposed to govern.',
    'Plain English: Prevents sneaky type-level glitches where a theorem stops talking about the actual numbers/objects you meant.'
  )],
  ['universebumpwitness', tip(
    'universeBumpWitness — Trivialization Detector',
    'ROOT LINTER',
    'pure',
    'Recursively checks for bumped-universe witness tricks that can trivialize existential statements.',
    'Plain English: Closes a subtle type-theory loophole that could make a hard existence proof look artificially easy.'
  )],
  ['tierzerohygiene', tip(
    'tierZeroHygiene — Unsuppressable Pure-CIC₀ Linter',
    'ROOT LINTER',
    'pure',
    'An @[env_linter] that verifies Tier-0 targets use strictly 0 axioms, 0 Quot, and 0 opaque—and explicitly forbids @[nolint] suppression (Linter.lean:1301–1305).',
    'Plain English: The strictest watchdog in the repo: it enforces zero-axiom purity and cannot even be silenced with a nolint tag.'
  )],
  ['unusedphysicshyp', tip(
    'unusedPhysicsHyp — Dead-Hypothesis Detector',
    'ROOT LINTER',
    'live',
    'Inspects proof terms with eta-expansion and DAG memoization (usedEssentially) to catch physics assumptions that were named in the theorem header or discarded via dead `have _ := h` statements without actually contributing to the proof.',
    'Plain English: Catches fake "physics" theorems that mention energy or gravity in the premise but never actually use it in the proof.'
  )],
  ['verify_all_phys_tier_zero_axiom', tip(
    'verify_all_phys_tier_zero_axiom — Cross-Stack CIC₀ Gate',
    'COMPILE GATE',
    'pure',
    'Confirms zero propext, Classical.choice, Quot.sound, Quot.lift, opaque, or sorry across every Tier-0 declaration identically in Lean 4, Python ndjson_pin, and Rust nanoda_lib Wasm.',
    'Plain English: Triple-checks zero-axiom purity across three independent languages (Lean, Python, and Rust).'
  )],
  ['priorregimerootgate', tip(
    'PriorRegimeRootGate — Regime Consistency Check',
    'COMPILE GATE',
    'live',
    'Executes assert_validation_prior_regimes_clean at compile time to ensure empirical validation regime boundaries never overlap degenerately or silently collapse.',
    'Plain English: Verifies that physical regime boundaries (like classical vs quantum limits) stay clean and non-contradictory.'
  )],

  // Compiler & Kernel Escape Hatches
  ['implemented_by', tip(
    '@[implemented_by] — Runtime Override Hook',
    'ESCAPE HATCH',
    'ax',
    'Replaces a verified Lean function\'s compiled runtime code with arbitrary unverified code. Locked at == 0 so what you prove is what actually runs.',
    'Plain English: A switcheroo that swaps proved code for unproved code at runtime—strictly banned.'
  )],
  ['csimp', tip(
    '@[csimp] — Compiler Rewrite Hook',
    'ESCAPE HATCH',
    'ax',
    'Lets the compiler rewrite expressions during code generation outside standard reduction. Locked at == 0.',
    'Plain English: Banned compiler-level code-swapping shortcut.'
  )],
  ['extern', tip(
    '@[extern] — Foreign C/FFI Escape',
    'ESCAPE HATCH',
    'ax',
    'Calls unverified external C code from inside Lean. Locked at == 0 across all proof files.',
    'Plain English: Blocks unverified external C code from entering the proof boundary.'
  )],
  ['unsafe', tip(
    'unsafe Declarations & Modifiers',
    'ESCAPE HATCH',
    'ax',
    'Lean\'s unsafe keyword permits non-termination, pointer casts, and unchecked invariants that can break soundness. Locked at == 0.',
    'Plain English: Explicitly turns off Lean\'s safety guarantees—strictly forbidden.'
  )],
  ['skipkerneltc', tip(
    'debug.skipKernelTC / trustedArith',
    'ESCAPE HATCH',
    'ax',
    'Debug options that tell Lean to skip kernel typechecking altogether or blindly trust arithmetic. Locked at == 0.',
    'Plain English: Literally "turn off the referee"—permanently welded shut at zero.'
  )],
  ['bv_decide', tip(
    'bv_decide — SAT-Certified Bitvector Tactic',
    'TRUST TERM',
    'live',
    'Calls CaDiCaL to find a bit-level proof and verifies its LRAT unsatisfiability certificate inside Lean\'s kernel (zero native_decide trust). 0 uses in PhysProof; strictly <= 8 pinned Stage-1 sites in physproof-system.',
    'Plain English: Uses a fast puzzle solver to find a proof, then makes the math kernel check every step of the puzzle solution.'
  )],
  ['native_decide', tip(
    'native_decide — Compiler-Trusted Evaluation',
    'TRUST TERM',
    'sorry',
    'Runs compiled code to check a finite proposition and records Lean.ofReduceBool as an axiom. Banned (== 0) in physproof-system and strictly pinned to <= 24 sites in 6 GapCorrectness* files in PhysProof.',
    'Plain English: Faster than kernel reduction, but asks you to trust the compiler—so every single use is quarantined and tracked.'
  )],
  ['prelude', tip(
    'prelude Header & lean4#17202 Defense',
    'ESCAPE HATCH',
    'ax',
    'A bare `prelude` header or environment-construction hook can bypass standard initialization checks (advisory lean4#17202). Blocked at == 0 by both check_lean_hygiene.py and rsi_guard.py.',
    'Plain English: Closes a subtle Lean initialization trick where a file could try to start from a forged blank environment.'
  )],
  ['adddeclcore', tip(
    'Raw Kernel Environment Mutation Hooks',
    'ESCAPE HATCH',
    'ax',
    'Low-level metaprogramming APIs (addDeclCore, doCheck := false, setEnv, non-TCB modifyEnv, IO) that could inject unchecked declarations into Lean\'s environment. Locked at == 0.',
    'Plain English: Bans metaprograms from tampering directly with Lean\'s internal database of proved facts.'
  )],

  // Core Concepts & Technical Terms across all 5 TRUST.md files
  ['trust-schema-v1', tip(
    'TRUST-SCHEMA-v1 — Two-Tier Contract Format',
    'TRUST TERM',
    'live',
    'Unanimous 5-repo contract format (CNL-20261215-64E6): Tier A holds immutable human-ratified monotonic safety ratchets, Tier B holds machine-stamped inventory pins, and Gate 15 + this browser HUD cross-verify both automatically.',
    'Plain English: A standardized "nutrition label" for mathematical trust across all five repositories so nothing can silently go stale.'
  )],
  ['cic_0', tip(
    'Pure CIC₀ ({}) — Zero-Axiom Kernel Core',
    'TRUST TERM',
    'pure',
    'The pure intuitionistic Calculus of Inductive Constructions with strictly 0 axioms (not even propext, Classical.choice, or Quot.sound), 0 Quot, 0 opaque, and 0 sorry—checked purely by structural reduction.',
    'Plain English: The absolute bedrock of mathematical certainty: proofs that rely on pure logic alone with zero extra postulates.'
  )],
  ['propext', tip(
    'propext — Propositional Extensionality',
    'TRUST TERM',
    'live',
    'One of Lean 4\'s three standard classical axioms: logically equivalent propositions (a ↔ b) are equal (a = b). Permitted in Stratum 1, forbidden in Stratum 0 (Pure CIC₀).',
    'Plain English: Standard math rule saying two statements that mean the exact same thing can be substituted for each other.'
  )],
  ['classical.choice', tip(
    'Classical.choice — Axiom of Choice',
    'TRUST TERM',
    'live',
    'Standard Lean 4 classical axiom allowing proofs to pick an element from any nonempty set without constructing it explicitly (also implies law of excluded middle). Permitted in Stratum 1, forbidden in Stratum 0.',
    'Plain English: Lets classical math prove something exists without handing over a step-by-step recipe to compute it.'
  )],
  ['quot.sound', tip(
    'Quot.sound — Quotient Soundness',
    'TRUST TERM',
    'live',
    'Standard Lean 4 axiom ensuring functions that respect an equivalence relation lift cleanly to quotient types (used for real numbers and multisets). Permitted in Stratum 1, forbidden in Stratum 0.',
    'Plain English: Lets math treat equivalent representations (like 1/2 and 2/4) as genuinely identical objects.'
  )],
  ['nanoda_lib', tip(
    'ammkrn/nanoda_lib 0.4.33 — Independent Rust Kernel',
    'TRUST TERM',
    'pure',
    'An independent Lean 4 kernel written from scratch in Rust and compiled to WebAssembly (public/kernel.wasm). Running both Lean\'s C++ kernel and nanoda_lib isolates single-implementation bugs.',
    'Plain English: Having two completely separate referees written in different languages check the same proof—one right inside your browser.'
  )],
  ['lean4export 3.1.0', tip(
    'lean4export 3.1.0 — Raw Kernel Proof Format',
    'TRUST TERM',
    'live',
    'Exports every constant, universe level, and proof expression from Lean\'s kernel into a plain NDJSON graph so external verifiers like nanoda_lib can re-check proofs without invoking Lean.',
    'Plain English: A plain-text "receipt" containing every microscopic logical step of a proof so any outside tool can audit it.'
  )],
  ['sensitive_src_deny_re', tip(
    'SENSITIVE_SRC_DENY_RE — Proxy Firewall Regex',
    'TRUST TERM',
    'pure',
    'Fail-closed denylist applied before any upstream GitHub request: blocks dot-paths (.agents/, .github/, .env*), build configs (wrangler.*, package*.json, tsconfig*.json), and secret/key files across all repos and SHAs.',
    'Plain English: A bouncer at the source viewer\'s front door that refuses to fetch hidden config or secret filenames even if someone guesses them.'
  )],
  ['pple v1', tip(
    'PPLE v1 — Split Signed Engine Ledger',
    'TRUST TERM',
    'pillar',
    'Compact binary format (CRC32-checked + Ed25519-signed via ENGINE_ATTEST_PUBKEY) recording Forge search episodes while strictly separating emerald Class A (kernel-proved) from amber Class C (unverified empirical diagnostics).',
    'Plain English: A tamper-evident logbook for AI experiments that visually and cryptographically separates real proofs from rough trials.'
  )],
  ['nosniff', tip(
    'X-Content-Type-Options: nosniff + application/json',
    'TRUST TERM',
    'pure',
    'Forces browsers to treat every /?src= proxy response strictly as JSON data rather than sniffing or executing fetched JS/HTML/CSS files as scripts (blocking CSP-gadget attacks).',
    'Plain English: Tells the browser "this is read-only text data, never execute it as code."'
  )],
  ['gate 15', tip(
    'Gate 15 — Offline Cross-Repo Trust Parity Verifier',
    'TRUST TERM',
    'pure',
    'Runs in < 100 ms with zero network calls during npm run verify: verifies Tier-A ratchets, cross-file counts, glossary DAG acyclicity, DOCS ▾ coverage, and 100% source chip targets, backed by 8 fail-closed --self-test mutation controls.',
    'Plain English: A sub-second offline auditor that catches stale counts, broken links, or relaxed safety rules before any code ships.'
  )],
  ['cc0-1.0', tip(
    'CC0-1.0 Public Domain Dedication',
    'TRUST TERM',
    'pure',
    'PhysProof\'s mathematical-physics formalizations are dedicated to the public domain (zero copyright restrictions), while third-party Apache-2.0 files are tracked separately in LICENSES/third-party-manifest.json.',
    'Plain English: Anyone on earth can reuse, cite, or build on the core physics proofs with zero licensing friction.'
  )],
  ['archival_baseline', tip(
    'ARCHIVAL_BASELINE — Frozen Reference Status',
    'TRUST TERM',
    'sorry',
    'Indicates a retired repository preserved read-only at a fixed commit for reproducible historical references, completely detached from active builds.',
    'Plain English: Preserved like a library archive—safe to inspect for history, never mixed into current builds.'
  )],
  ['cmos0', tip(
    'Cmos0 — Pure-CIC₀ Transistor Physics Spine',
    'TRUST TERM',
    'pure',
    '111 zero-axiom theorems formalizing CMOS pull-up/pull-down transistor networks, static voltage discipline, and 4-valued switch lattices—exported as 6 instant browser-verifiable closures.',
    'Plain English: Proves from pure logic how microscopic silicon transistors reliably represent clean digital 0s and 1s.'
  )],
  ['soc-008', tip(
    'SOC-008 — Explicit Physical & Side-Channel Boundary',
    'TRUST TERM',
    'sorry',
    'Honest boundary entry in SiliconScopeLedger.lean naming everything outside digital formal proof: physical lithography, analog SPICE PDEs, EM/power side channels, voltage glitching, and analog TRNG entropy.',
    'Plain English: Clearly states where math stops and physical chip manufacturing begins—zero pretending a software proof stops a laser fault attack.'
  )],
  ['soc-014', tip(
    'SOC-014 — Equation-to-CMOS0 Closure Bundle',
    'TRUST TERM',
    'pure',
    'Connects Landauer thermal-erasure bounds and vault-gate security down through RTL gates into the pure-CIC₀ SKY130A CMOS0 transistor spine, verified in browser Wasm.',
    'Plain English: The end-to-end thread tying physics equations all the way down to verified silicon transistors.'
  )],
  ['mobile_instant', tip(
    'mobile_instant — Fast Browser Wasm Verification Profile',
    'TRUST TERM',
    'pure',
    'Marks compact pure-CIC₀ closures small enough to typecheck on a phone or laptop CPU inside kernel.wasm in milliseconds (strictly <= 25 MiB raw, <= 256 MB RAM, <= 5 s).',
    'Plain English: Lightweight proofs designed to re-verify almost instantly even on a smartphone.'
  )],
  ['class a', tip(
    'Class A — Kernel-Verified Result (Emerald)',
    'TRUST TERM',
    'pure',
    'A theorem or certificate that has passed Lean 4 kernel checking and independent nanoda_lib Wasm verification. Visually and structurally isolated from Class C diagnostics.',
    'Plain English: Green means actually proved by the mathematical kernel—not just estimated.'
  )],
  ['class c', tip(
    'Class C — Unverified Empirical Diagnostic (Amber)',
    'TRUST TERM',
    'sorry',
    'Numerical sweeps, failed attempts, or empirical diagnostics from Forge. Mandatory fields (first_unjustified_step, saturation_state) prevent them from ever posing as formal proofs.',
    'Plain English: Amber means "useful numerical evidence or in-progress work, NOT a formal proof yet."'
  )],
  ['immutable_paths', tip(
    'IMMUTABLE_PATHS — Anti-Goodhart File Quarantine',
    'TRUST TERM',
    'pure',
    'Case-insensitive, traversal-proof list of protected trust files (TRUST.md, Linter.lean, RootGates.lean, Axioms/*, PermanentSorryRegistry.lean, .github/*) that automated Forge patches are strictly forbidden from editing.',
    'Plain English: Stops an AI proof-search loop from cheating by editing the test suite or moving the goalposts.'
  )],
  ['physproof-rsi-pin/v2', tip(
    'Source & Transitive Cone SHA-256 Pinning',
    'TRUST TERM',
    'pure',
    'Hashes both the target theorem statement AND every upstream helper definition it depends on, so an automated prover cannot weaken a helper definition to make a hard theorem secretly trivial.',
    'Plain English: Locks the exact wording AND dictionary definitions of a theorem before anyone tries to prove it.'
  )],
  ['yosys equiv', tip(
    'Yosys Formal Equivalence Check (SOC-007)',
    'TRUST TERM',
    'live',
    'External open-source EDA tool verifying that emitted Verilog-2005 matches synthesized ECP5 FPGA and SKY130 standard-cell gate netlists. Explicitly placed in Stratum 2 (outside Lean\'s kernel).',
    'Plain English: Double-checks that the chip blueprint generated from Lean matches the real logic gates sent to the factory.'
  )],
  ['sky130_fd_sc_hd', tip(
    'SKY130A Open-Source 130 nm Standard-Cell Library',
    'TRUST TERM',
    'live',
    'SkyWater 130 nm high-density CMOS standard cells targeted by LibreLane / OpenROAD place-and-route, Magic DRC, Netgen LVS, and OpenSTA timing analysis.',
    'Plain English: Real open-source silicon chip-building blocks that can be physically fabricated at a foundry.'
  )],
  ['headlinescopeledger', tip(
    'HeadlineScopeLedger — Honest Claim Grading',
    'TRUST TERM',
    'pillar',
    'Compile-time ledger grading all 50 pillar headlines as whole (27), clauses (4), conditional_on (1), or toy_model (18) so a simplified model is never advertised as a full physical theory.',
    'Plain English: Honest labeling on every headline claim—telling you upfront whether it proves the whole theorem or a simplified toy model.'
  )],
]);

// 5. Row-level explainers for Stratum / Forge Zone / Archival Comparison tables (matched against cell 0 lowercase text)
const ROW_RULES = [
  ['stratum 0 — pure', tip(
    'Stratum 0 — Pure CIC₀ (Zero Axioms)',
    'TCB STRATUM',
    'pure',
    'The smallest possible mathematical trust core: strictly 0 axioms (not even classical choice or propext), 0 quotients, 0 opaques, and 0 sorrys. Verified by structural reduction alone in both Lean 4 and Rust nanoda_lib Wasm.',
    'Plain English: Maximum certainty—pure logic and step-by-step computation with zero extra assumptions.'
  )],
  ['stratum 0 — independent browser', tip(
    'Stratum 0 — Independent Browser Verifier',
    'TCB STRATUM',
    'pure',
    'Runs unmodified Rust nanoda_lib 0.4.33 inside an isolated browser Web Worker (kernel_worker.js) to typecheck raw lean4export NDJSON closures locally on your own CPU.',
    'Plain English: You never have to take this website\'s word for a proof—your own browser checks the math independently.'
  )],
  ['stratum 1 — standard lean cic', tip(
    'Stratum 1 — Standard Classical Lean CIC',
    'TCB STRATUM',
    'live',
    'Permits only Lean\'s 3 standard mathematical axioms ({propext, Classical.choice, Quot.sound}) with strictly 0 custom axioms, 0 sorryAx, and 0 native_decide compiler shortcuts.',
    'Plain English: Everyday textbook mathematics—rock-solid classical proofs with zero custom loopholes or gaps.'
  )],
  ['stratum 1 — bare-metal rust wasm', tip(
    'Stratum 1 — 10 Bare-Metal Rust Wasm Cores',
    'TCB STRATUM',
    'live',
    'Nine zero-glue #![no_std] Rust Wasm crates plus kernel.wasm handle binary parsing, CRC32 validation, graph layout, RISC-V emulation, CMOS simulation, and tooltip lookup deterministically.',
    'Plain English: Fast, memory-safe Rust modules do all the heavy lifting so JavaScript stays minimal.'
  )],
  ['stratum 2 — kernel-checked certificates & dual', tip(
    'Stratum 2 — Dual-Kernel Cross-Check',
    'TCB STRATUM',
    'live',
    'Cross-checking exported proof terms in BOTH Lean 4 (C++) and nanoda_lib (Rust) means a single kernel bug in either implementation cannot silently pass a bad proof.',
    'Plain English: Two independent referees checking the exact same work—a bug in one won\'t fool the other.'
  )],
  ['stratum 2 — kernel-checked certificates & external', tip(
    'Stratum 2 — Checked Certificates & EDA Equivalence',
    'TCB STRATUM',
    'live',
    'Covers kernel-checked LRAT SAT certificates (<= 8 Stage-1 bv_decide sites), browser Wasm 3-axis gates, Yosys netlist equivalence, rustc binary parity, Verilator testbenches, and QEMU boot tests.',
    'Plain English: Bridges formal math proofs to real compiled binaries, netlists, and emulators with automated cross-checks.'
  )],
  ['stratum 2 — hardened proxy', tip(
    'Stratum 2 — Hardened Proxy, Ed25519 & Forever Logs',
    'TCB STRATUM',
    'live',
    'Enforces the 17-repo source allowlist + SENSITIVE_SRC_DENY_RE + JSON/nosniff headers, WebCrypto Ed25519 PPLE v1 shard verification, and strictly append-only DO SQLite + CRC32 R2 logs.',
    'Plain English: Protects the web edge against SSRF/XSS attacks, signs experiment ledgers cryptographically, and never deletes or truncates history.'
  )],
  ['stratum 3 — explicit frontier', tip(
    'Stratum 3 — Quarantined Frontiers & Pinned Shortcuts',
    'TCB STRATUM',
    'sorry',
    'Explicitly isolates open physical postulates (79 tracked axioms), 12 open mathematical frontiers (PermanentSorryRegistry), 24 file-pinned native_decide sites, and off-kernel hosting—never blended with Strata 0–2.',
    'Plain English: The honest "fine print" bucket—every assumption, open problem, and compiler shortcut is quarantined in plain sight.'
  )],
  ['stratum 3 — explicit physical', tip(
    'Stratum 3 — Physical Silicon & Side-Channel Boundary',
    'TCB STRATUM',
    'sorry',
    'Explicitly names real-world chip physics that sit outside digital formal proof: lithography, analog SPICE PDEs, EM/power side channels, voltage/clock glitching, and physical TRNG entropy (SOC-008).',
    'Plain English: Formal logic proves the digital design right, while physical silicon fabrication and hardware attacks remain an explicit engineering boundary.'
  )],
  ['stratum 3 — strict csp', tip(
    'Stratum 3 — Strict CSP, Cold Boot & Zero-PII',
    'TCB STRATUM',
    'pure',
    'Locks down browser execution (zero inline scripts/styles, zero innerHTML, < 20 ms cold boot, 0 Hz static UI), enforces offline Gate 15 parity, and scans every commit for zero PII/secrets.',
    'Plain English: Keeps the observatory fast, calm, private, and locked down against browser script injection.'
  )],
  ['anti-goodhart confinement', tip(
    'Anti-Goodhart Confinement & Premise Probes',
    'COMPILE GATE',
    'pure',
    'Environment assertions confining @[nolint] and underscore hypotheses plus #probe_headline_premises (concrete witness tests proving headline assumptions are genuinely satisfiable, not contradictory).',
    'Plain English: Proves that headline theorems aren\'t vacuously true by showing real concrete examples that satisfy their premises.'
  )],
  ['zone 1 — untrusted search', tip(
    'Zone 1 — Untrusted AI & Numerical Search',
    'FORGE ZONE',
    'sorry',
    'PyTorch CEGIS, Q4.11 CROWN branch-and-bound, and UV/BSM numerical sweeps run in complete isolation. Bugs or hallucinations can only waste compute or get rejected—never mint a proof.',
    'Plain English: The brainstorming sandbox—free to try wild ideas because nothing it says is trusted until the kernel checks it.'
  )],
  ['gate g0-sec', tip(
    'Gate G0-Sec — Source Quarantine & Cone Pinning',
    'FORGE GATE',
    'pure',
    'Blocks edits to IMMUTABLE_PATHS and verifies SHA-256 hashes of every target statement plus all transitive helper definitions before accepting any candidate patch.',
    'Plain English: Locks the problem statement and every helper definition so an automated solver can\'t cheat by rewriting the question.'
  )],
  ['gate g0-kernel', tip(
    'Gate G0-Kernel — Elaborated NDJSON Cone Pinning',
    'FORGE GATE',
    'pure',
    'Hashes Lean\'s elaborated kernel expressions (Names, Levels, Exprs, mutual inductives) in linear time to catch subtle elaboration tricks invisible in raw source text.',
    'Plain English: Checks the actual compiled logic inside Lean, catching clever syntax tricks that regex scanners could miss.'
  )],
  ['gate g0-audit', tip(
    'Gate G0-Audit — Blind 3-Mode Review & Saturation',
    'FORGE GATE',
    'pure',
    'Routes diffs through blind single-failure-mode reviewers (vacuity, warrant fidelity, axiom/def surface) plus 66/66 guard-mutation CI and early saturation stoppers.',
    'Plain English: Independent blind auditors check for cheating from three different angles, and loops stop early instead of spinning endlessly.'
  )],
  ['class a vs class c quarantine', tip(
    'Class A vs Class C Quarantine & Mutant Receipts',
    'FORGE GATE',
    'pillar',
    'Enforces emerald Class A (kernel-proved) vs amber Class C (unverified diagnostic) separation in split PPLE v1 receipts plus mandatory planted-bug rejection receipts.',
    'Plain English: Makes it impossible for an unverified experiment to wear the green badge of a proved theorem.'
  )],
  ['known archival gaps', tip(
    'Known Gaps in Frozen Archival Fork',
    'ARCHIVAL NOTE',
    'sorry',
    'Documents the exact tracked sorry (DPI.lean) and broken experimental files (SteinsLemma.lean, StatMech) left behind on v4.32.2—all replaced cleanly with 0 sorry in active PhysProof/QuantumInfo/.',
    'Plain English: Honest record of why we built a clean replacement instead of dragging old v4.32.2 baggage forward.'
  )],
];

// 6. Calm prose trust-idea patterns (matched ONLY inside TRUST.md <p>/<li>/<blockquote>, capped <= 2 per block & >= 120 chars apart)
const PROSE_IDEAS = [
  { id: 't_tcb', re: /\b(?:Trusted Computing Base|TCB)\b/i, tip: tip(
    'Trusted Computing Base (TCB)',
    'PLAIN IDEA',
    'pillar',
    'The exact set of software, axioms, and hardware you must trust for a verified result to be sound. PhysProof minimizes the TCB by pairing Lean 4 with an independent Rust kernel (nanoda_lib) and separating zero-axiom proofs from classical or physical layers.',
    'Plain English: Everything you still have to take on faith. The smaller the TCB, the harder it is for a bug or hidden assumption to fool you.'
  ) },
  { id: 't_ratchet', re: /\bmonotonic safety ratchets?\b/i, tip: tip(
    'Monotonic Safety Ratchet',
    'PLAIN IDEA',
    'pure',
    'A one-way numerical or boolean constraint (like a mechanical ratchet wrench) that can only tighten toward greater safety—e.g. fewer native_decide shortcuts or more killed mutants—never loosen under automation.',
    'Plain English: A one-way safety click: quality is allowed to go up, never backward.'
  ) },
  { id: 't_kernel_verdict', re: /\bkernel verdicts?\b/i, tip: tip(
    'Lean Kernel Verdict',
    'PLAIN IDEA',
    'pure',
    'The final pass/fail judgment issued by Lean\'s small core typechecker (and independently confirmed by Rust nanoda_lib Wasm). Web UIs, AI agents, and cloud builders can display verdicts but can never forge one.',
    'Plain English: The math referee\'s final whistle—completely independent of the website or cloud infrastructure.'
  ) },
  { id: 't_clean_room', re: /\bclean-room\b/i, tip: tip(
    'Clean-Room Formalization',
    'PLAIN IDEA',
    'pure',
    'Written from scratch under CC0-1.0 directly on Lean v4.37.0 with zero sorrys and zero inherited third-party code or licensing baggage.',
    'Plain English: Rebuilt freshly from the ground up with zero gaps and crystal-clear provenance.'
  ) },
  { id: 't_zero_mathlib', re: /\bzero-Mathlib\b/i, tip: tip(
    'Zero-Mathlib Core Architecture',
    'PLAIN IDEA',
    'pure',
    'Compiles purely against Lean 4\'s minimal standard library without pulling in Mathlib4\'s ~1.5M lines—keeping hardware, ISA, and OS verification fast, self-contained, and auditable.',
    'Plain English: Bare-metal math—no massive library overhead for the CPU, OS, and silicon proofs.'
  ) },
  { id: 't_append_only', re: /\bappend-only\b/i, tip: tip(
    'Forever Append-Only Logs',
    'PLAIN IDEA',
    'live',
    'LiveTraceRoom and TelemetryHub persist every event permanently in Durable Object SQLite plus immutable CRC32-verified R2 NDJSON chunks—zero ring-buffer caps, zero DELETE FROM pruning, zero truncation.',
    'Plain English: An ink-only logbook: new events are added forever and past records are never silently erased.'
  ) },
  { id: 't_zero_auth', re: /\bzero authority\b/i, tip: tip(
    'Zero Kernel Authority',
    'PLAIN IDEA',
    'pure',
    'Neither the web observatory (physproof-live) nor the AI/numerical synthesis lab (physproof-forge) can approve a theorem; only the proof kernel decides truth.',
    'Plain English: Separation of powers—explorers and dashboards cannot sign off on mathematical truth.'
  ) },
  { id: 't_side_channel', re: /\bside channels?\b/i, tip: tip(
    'Physical Side Channels',
    'PLAIN IDEA',
    'sorry',
    'Information leaks through physical analog effects—power draw (DPA), electromagnetic emissions, timing, or voltage glitches—that sit below pure digital RTL models (explicitly scoped in SOC-008).',
    'Plain English: Subtle physical clues like power usage or heat that can leak secrets even when the digital logic is 100% sound.'
  ) },
  { id: 't_noninterference', re: /\bnoninterference\b/i, tip: tip(
    'RTL Information-Flow Noninterference',
    'PLAIN IDEA',
    'pure',
    'A formal security property proving that secret high-privilege state (like OTP vault keys) has strictly zero mathematical influence on public or low-privilege outputs.',
    'Plain English: Proves that changing a secret key produces zero observable difference anywhere an untrusted user can look.'
  ) },
  { id: 't_dual_kernel', re: /\bdual-kernel\b/i, tip: tip(
    'Dual-Kernel Independent Verification',
    'PLAIN IDEA',
    'pure',
    'Checks every exported proof closure in both Lean 4\'s native C++ kernel and Rust nanoda_lib 0.4.33 so a compiler or implementation bug in one kernel cannot slip past both.',
    'Plain English: Two independent proof checkers written in different programming languages verifying the same proof.'
  ) },
  { id: 't_anti_goodhart', re: /\banti-Goodhart\b/i, tip: tip(
    'Anti-Goodhart Safeguards',
    'PLAIN IDEA',
    'pure',
    'Named after Goodhart\'s Law ("when a measure becomes a target, it ceases to be a good measure"). Guards like IMMUTABLE_PATHS, cone SHA-256 pinning, and blind audits stop automated solvers from gaming verification metrics.',
    'Plain English: Rules designed specifically to prevent clever optimization loops from cheating the scoreboard.'
  ) },
  { id: 't_escape_hatch', re: /\bescape hatch(?:es)?\b/i, tip: tip(
    'Kernel Escape Hatches',
    'PLAIN IDEA',
    'ax',
    'Features like unsafe, @[implemented_by], @[extern], or debug.skipKernelTC that let code bypass Lean\'s proof checker. Continuously audited and locked to strictly 0.',
    'Plain English: Trapdoors around the proof checker—monitored automatically so every single one stays shut.'
  ) },
  { id: 't_strict_csp', re: /\bstrict CSP\b/i, tip: tip(
    'Strict Content Security Policy (CSP)',
    'PLAIN IDEA',
    'pure',
    'Browser-enforced HTTP header (script-src \'self\' \'wasm-unsafe-eval\'; worker-src \'self\'; style-src \'self\') disallowing all inline scripts, inline styles, and third-party script origins.',
    'Plain English: Browser-level armor preventing injected or external scripts from ever running on the site.'
  ) },
  { id: 't_provenance', re: /\bprovenance\b/i, tip: tip(
    'Verifiable Provenance',
    'PLAIN IDEA',
    'live',
    'Traces every displayed metric, proof closure, and document back to its exact commit SHA, repository, and live R2 vs static fallback source—so nothing appears without a verifiable trail.',
    'Plain English: Receipts showing exactly where every number and claim came from.'
  ) },
];

function applyTip(el, info, cls = 'lv-trust-tip') {
  if (!el || !info || !el.dataset) return false;
  if (el.dataset.tip) return false;
  el.dataset.tip = info.body;
  if (info.title) el.dataset.tipTitle = info.title;
  if (info.tag) el.dataset.tipTag = info.tag;
  if (info.tone) el.dataset.tipTone = info.tone;
  if (cls && el.classList) el.classList.add(cls);
  return true;
}

function getText(node) {
  if (!node) return '';
  if (typeof node.textContent === 'string' && (!node.children || !node.children.length)) return node.textContent;
  let out = '';
  const kids = node.childNodes || node.children || [];
  for (let i = 0; i < kids.length; i++) {
    const ch = kids[i];
    out += typeof ch === 'string' ? ch : (ch.nodeType === 3 ? (ch.textContent || '') : getText(ch));
  }
  return out || String(node.textContent || '');
}

export function lookupTrustSectionTip(headingText) {
  const low = String(headingText || '').trim().toLowerCase();
  if (!low) return null;
  for (let i = 0; i < SECTION_RULES.length; i++) {
    if (low.includes(SECTION_RULES[i][0])) return SECTION_RULES[i][1];
  }
  return null;
}

export function lookupTrustKeyTip(rawText) {
  const raw = String(rawText || '').trim();
  if (!raw || raw.length > 96) return null;
  const low = raw.toLowerCase();
  if (KEY_TIPS.has(low)) return KEY_TIPS.get(low);
  // Normalize backticks, prefixes like @[extern], or parenthetical annotations
  const stripped = low.replace(/^@\[|\]$/g, '').replace(/^`|`$/g, '').trim();
  if (KEY_TIPS.has(stripped)) return KEY_TIPS.get(stripped);
  // Match well-known short tokens inside compound backtick strings (e.g., "ammkrn/nanoda_lib 0.4.33")
  if (stripped.includes('nanoda_lib')) return KEY_TIPS.get('nanoda_lib');
  if (stripped.includes('lean4export')) return KEY_TIPS.get('lean4export 3.1.0');
  if (stripped.includes('skipkerneltc') || stripped.includes('trustedarith')) return KEY_TIPS.get('skipkerneltc');
  if (stripped.includes('adddeclcore') || stripped.includes('docheck := false') || stripped.includes('modifyenv')) return KEY_TIPS.get('adddeclcore');
  if (stripped.includes('implemented_by')) return KEY_TIPS.get('implemented_by');
  if (stripped.includes('csimp')) return KEY_TIPS.get('csimp');
  if (stripped.includes('extern')) return KEY_TIPS.get('extern');
  if (stripped === 'unsafe' || stripped.startsWith('lean unsafe')) return KEY_TIPS.get('unsafe');
  if (stripped.includes('prelude') || stripped.includes('lean4#17202') || stripped.includes('mkemptyenvironment')) return KEY_TIPS.get('prelude');
  if (stripped.includes('bv_decide')) return KEY_TIPS.get('bv_decide');
  if (stripped.includes('native_decide')) return KEY_TIPS.get('native_decide');
  if (stripped.includes('cmos0')) return KEY_TIPS.get('cmos0');
  if (stripped.includes('headlinescopeledger')) return KEY_TIPS.get('headlinescopeledger');
  return null;
}

export function lookupTrustRowTip(firstCellText) {
  const low = String(firstCellText || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!low) return null;
  // Direct key/linter/escape-hatch lookup first
  const direct = lookupTrustKeyTip(low);
  if (direct) return direct;
  // Check individual backticked/slash tokens in first cell (e.g., "@[implemented_by] / implemented_by")
  const firstTok = low.split(/\s*[/·(]\s*/)[0].trim();
  const byTok = lookupTrustKeyTip(firstTok);
  if (byTok) return byTok;
  // Stratum / Zone / Comparison row rules
  for (let i = 0; i < ROW_RULES.length; i++) {
    if (low.includes(ROW_RULES[i][0])) return ROW_RULES[i][1];
  }
  return null;
}

export function lookupTrustHeaderTip(thText) {
  const low = String(thText || '').trim().toLowerCase();
  return TH_TIPS.get(low) || null;
}

/**
 * Match calm plain-language trust ideas inside TRUST.md prose text nodes (<= 2 per block, >= 120 chars spacing, 1st per section).
 * Returns [{ start, end, text, id, tip }] sorted by start, NEVER modifying text content.
 */
export function matchTrustProseIdeas(text, maxHits = 2, opts = {}) {
  const s = String(text || '');
  if (!s || maxHits <= 0) return [];
  const minGap = opts.minGap ?? 120;
  const excludeIds = opts.excludeIds || null;
  const raw = [];
  for (let i = 0; i < PROSE_IDEAS.length; i++) {
    const p = PROSE_IDEAS[i];
    if (excludeIds && excludeIds.has(p.id)) continue;
    const m = p.re.exec(s);
    if (m) raw.push({ start: m.index, end: m.index + m[0].length, text: m[0], id: p.id, tip: p.tip });
  }
  if (!raw.length) return [];
  raw.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const out = [];
  let lastEnd = -1e9;
  for (let i = 0; i < raw.length && out.length < maxHits; i++) {
    const h = raw[i];
    if (h.start < lastEnd || (out.length > 0 && h.start - lastEnd < minGap)) continue;
    out.push(h);
    lastEnd = h.end;
  }
  return out;
}

/**
 * Walk a rendered TRUST.md Sanctuary DOM tree and attach dual-layer plain-language rollovers
 * to headings, table headers, ratchet/pin/stratum/linter/escape-hatch rows, inline terms, and HUD badges.
 * Strictly zero text inserted into article.lv-md-doc; zero innerHTML; zero inline-style mutations.
 */
export function annotateTrustDocument(articleEl, hudEl = null, opts = {}) {
  const stats = { headings: 0, rows: 0, headers: 0, terms: 0, hud: 0 };
  if (hudEl) {
    const kids = hudEl.children || [];
    for (let i = 0; i < kids.length; i++) {
      const ch = kids[i];
      const cls = String(ch.className || '');
      if (cls.includes('lv-trust-verdict')) {
        const info = hudEl.dataset?.trustState === 'RAT_FAIL' ? TRUST_HUD_TIPS.verdict_breach : TRUST_HUD_TIPS.verdict_ok;
        if (applyTip(ch, info, 'lv-trust-tip-hud')) stats.hud++;
      } else if (cls.includes('lv-trust-summary')) {
        if (applyTip(ch, TRUST_HUD_TIPS.summary, 'lv-trust-tip-hud')) stats.hud++;
      } else if (cls.includes('lv-trust-prov')) {
        const info = hudEl.dataset?.trustState === 'FALLBACK' ? TRUST_HUD_TIPS.prov_fallback : TRUST_HUD_TIPS.prov_live;
        if (applyTip(ch, info, 'lv-trust-tip-hud')) stats.hud++;
      }
    }
  }
  if (!articleEl) return stats;

  const lookupGlossaryTip = typeof opts.lookupGlossaryTip === 'function' ? opts.lookupGlossaryTip : null;

  function walk(node) {
    if (!node || !node.tagName) return;
    const tag = String(node.tagName).toUpperCase();
    const cls = String(node.className || '');

    if (tag === 'H2' || tag === 'H3') {
      const info = lookupTrustSectionTip(getText(node));
      if (info && applyTip(node, info, 'lv-trust-tip-h')) stats.headings++;
    } else if (tag === 'TH') {
      const info = lookupTrustHeaderTip(getText(node));
      if (info && applyTip(node, info, 'lv-trust-tip-th')) stats.headers++;
    } else if (tag === 'TR') {
      const cells = Array.from(node.children || []).filter((c) => String(c.tagName || '').toUpperCase() === 'TD');
      if (cells.length >= 2) {
        const info = lookupTrustRowTip(getText(cells[0]));
        if (info && applyTip(node, info, 'lv-trust-tip-row')) stats.rows++;
      }
    } else if (tag === 'CODE' || (tag === 'BUTTON' && cls.includes('lv-md-code-inline'))) {
      const info = lookupTrustKeyTip(getText(node));
      if (info && applyTip(node, info, 'lv-trust-tip')) stats.terms++;
      return;
    } else if (tag === 'BUTTON' && cls.includes('lv-md-concept')) {
      const info = lookupTrustKeyTip(getText(node)) || (lookupGlossaryTip ? lookupGlossaryTip(node.dataset?.glossaryTerm) : null);
      if (info && applyTip(node, info, '')) stats.terms++;
      return;
    }

    const kids = node.children || [];
    for (let i = 0; i < kids.length; i++) walk(kids[i]);
  }

  walk(articleEl);
  return stats;
}
