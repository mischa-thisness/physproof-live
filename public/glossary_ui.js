// PhysProof Live — Strictly Lazy-Loaded Interactive Verification, Physics, OS & Silicon Glossary
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML, zero emojis).

export const GLOSSARY_CATEGORIES = [
  { id: 'all', label: 'ALL' },
  { id: 'lean', label: 'LEAN 4 & LAKE' },
  { id: 'epistemic', label: 'EPISTEMIC TRUST' },
  { id: 'empirical', label: 'EMPIRICAL E×B' },
  { id: 'physics', label: 'PHYSICS & MATH' },
  { id: 'os', label: 'RISC-V OS' },
  { id: 'silicon', label: 'SILICON RTL' },
  { id: 'observatory', label: 'OBSERVATORY' },
];

const CAT_LABEL = Object.fromEntries(GLOSSARY_CATEGORIES.map((c) => [c.id, c.label]));

// Helper for concise dual-layer glossary rows (technical + plain-English intuition + links)
const G = (id, term, cat, aliases, match, tech, intuition, sources = [], docs = [], view = null) => ({
  id,
  term,
  cat,
  aliases,
  match,
  tech,
  intuition,
  sources,
  docs,
  view,
});

export const GLOSSARY_ENTRIES = [
  // ==================== 1. LEAN 4 KERNEL, TYPE THEORY & LAKE ====================
  G('lean4', 'Lean 4', 'lean', ['Lean', 'Lean v4.36.0'], ['Lean 4', 'Lean v4.36.0', 'Lean kernel'],
    'Dependently typed functional programming language and interactive theorem prover based on the Calculus of Inductive Constructions (CIC), featuring a small trusted kernel that typechecks elaborated proof terms.',
    'A programming language for mathematics where every logical step is checked mechanically by a small, strict referee before a theorem is accepted.',
    [{ label: 'Init.Prelude', target: 'Init.Prelude', repo: 'lean4' }, { label: 'PhysProof.lean', target: 'PhysProof', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('cic0', 'Pure CIC₀ (Zero-Axiom Kernel)', 'lean', ['CIC_0', 'Tier-0', 'zero-axiom'], ['CIC_0', 'CIC₀', 'pure-CIC', 'Pure-CIC', 'Tier-0', 'zero-axiom', 'zero axioms'],
    'The pure intuitionistic Calculus of Inductive Constructions fragment using zero mathematical axioms (not even propext, Classical.choice, or Quot.sound), verifiable strictly by structural reduction and induction.',
    'The strictest possible mathematical foundation: proofs that rely on no extra postulates at all, only pure logic and finite step-by-step computation.',
    [{ label: 'Cmos0', target: 'PhysProofSoC.Cmos0', repo: 'system' }],
    [{ label: 'CNL-20261214-7FEF', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' }],
    { label: 'OPEN #LAB/SILICON', view: 'lab', subTab: 'silicon' }),
  G('propext', 'propext (Propositional Extensionality)', 'lean', ['propositional extensionality'], ['propext', 'propositional extensionality'],
    'Standard Lean 4 axiom stating that logically equivalent propositions are equal: (a ↔ b) → a = b. One of the three standard axioms permitted in classical Mathlib proofs.',
    'A standard rule saying that two true-or-false statements with the exact same logical meaning can be substituted for each other anywhere.',
    [{ label: 'Init.Core', target: 'Init.Core', repo: 'lean4' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('classical-choice', 'Classical.choice', 'lean', ['Axiom of Choice', 'Choice'], ['Classical.choice', 'axiom of choice'],
    'Standard Lean 4 classical axiom extracting a witness from a nonempty type (Nonempty α → α), enabling law of excluded middle and real analysis in Mathlib.',
    'A standard mathematical postulate allowing proofs to pick an element from any proven non-empty set even without writing a recipe to construct it.',
    [{ label: 'Init.Classical', target: 'Init.Classical', repo: 'lean4' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('quot-sound', 'Quot.sound (Quotient Soundness)', 'lean', ['Quotient soundness'], ['Quot.sound', 'quotient soundness'],
    'Standard Lean 4 axiom ensuring functions respecting an equivalence relation lift cleanly to quotient types (used across real numbers, multisets, and factor spaces).',
    'The rule allowing mathematicians to treat equivalent objects—like unreduced fractions 1/2 and 2/4—as genuinely identical values.',
    [{ label: 'Init.Core', target: 'Init.Core', repo: 'lean4' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('sorry', 'sorry / sorryAx', 'lean', ['sorryAx', 'proof hole', 'placeholder'], ['sorryAx', 'proof hole', 'sorry'],
    'Built-in Lean 4 axiom placeholder (`sorryAx`) that discharges any goal without proof; tracked mechanically by PhysProof for local count, transitive taint, and downstream blast radius.',
    'An explicit "to be proved later" bookmark in a Lean file—honestly surfaced in amber rather than hidden, while showing every downstream theorem that depends on it.',
    [{ label: 'PermanentSorryRegistry', target: 'PhysProof.Foundations.Metatheory.PermanentSorryRegistry', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }],
    { label: 'OPEN #GRAPH DEBT', view: 'graph' }),
  G('native-decide', 'native_decide (!ND)', 'lean', ['!ND', 'Lean.ofReduceBool'], ['native_decide', 'ofReduceBool', '!ND'],
    'Lean 4 tactic that compiles a decidable proposition to native code via the Lean compiler and trusts its runtime boolean result (`Lean.ofReduceBool`), expanding the TCB beyond the pure kernel. Pinned to a strict ceiling in PhysProof.',
    'A speed shortcut that asks the compiled program to run a check and takes its answer on faith—tracked explicitly because it trusts the compiler, not just the tiny math kernel.',
    [{ label: 'GapCorrectnessStructureNative', target: 'PhysProof.Foundations.ItFromBit.GapCorrectnessStructureNative', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('bv-decide', 'bv_decide', 'lean', ['bit-blasting', 'LRAT'], ['bv_decide', 'bit-blasting', 'LRAT'],
    'Lean 4 bitvector decision procedure that invokes a SAT solver to produce an LRAT unsatisfiability proof and checks that certificate inside the Lean kernel (zero native_decide trust).',
    'An automated bit-level verifier that uses a fast search solver to find a proof, then forces the strict Lean kernel to independently verify every step of the resulting receipt.',
    [{ label: 'Stage3Sv39Ipc', target: 'PhysProofOS.Stage3Sv39Ipc', repo: 'system' }],
    [{ label: 'system TRUST.md', repo: 'system', path: 'TRUST.md' }],
    { label: 'OPEN #OS', view: 'riscv' }),
  G('decide', 'decide (Kernel Reduction)', 'lean', ['Decidable'], ['kernel reduction'],
    'Kernel-checked decision procedure evaluating a `Decidable` instance purely inside the Lean typechecker without compiler trust (`ofReduceBool`), preserving pure CIC₀ axioms.',
    'Lets the strict proof checker itself run a small, guaranteed-terminating calculation step by step so the result needs zero outside trust.',
    [{ label: 'Init.Core', target: 'Init.Core', repo: 'lean4' }]),
  G('simp', 'simp / dsimp (Simplifier)', 'lean', ['simp_all', 'dsimp', 'simplifier'], ['simp_all', 'dsimp', 'simp'],
    'Confluent term-rewriting tactic applying `@[simp]` lemmas to normalize expressions while constructing an explicit equality proof term checked by the kernel.',
    'An automated algebra tidy-up tool that applies a catalog of previously proved identities step by step to shrink complex formulas.',
    [{ label: 'Lean.Meta.Tactic.Simp', target: 'Lean.Meta.Tactic.Simp', repo: 'lean4' }]),
  G('omega', 'omega (Presburger Solver)', 'lean', ['Presburger arithmetic'], ['omega', 'Presburger'],
    'Kernel-verified linear integer and natural-number arithmetic decision procedure discharging goals over `Nat` and `Int` inequalities and modular congruences.',
    'A built-in specialist that instantly solves whole-number inequalities and index bounds while generating a rigorous proof under the hood.',
    [{ label: 'Lean.Elab.Tactic.Omega', target: 'Lean.Elab.Tactic.Omega', repo: 'lean4' }]),
  G('linarith', 'linarith / nlinarith', 'lean', ['linear arithmetic', 'nlinarith'], ['nlinarith', 'linarith'],
    'Mathlib tactics proving linear (and bounded-product nonlinear) inequalities over ordered rings/fields via Fourier–Motzkin elimination with kernel-checked Farkas certificates.',
    'Automated inequality checkers that combine your known less-than and greater-than facts to prove a target bound over real or rational numbers.',
    [{ label: 'Mathlib.Tactic.Linarith', target: 'Mathlib.Tactic.Linarith', repo: 'mathlib4' }]),
  G('ring', 'ring / field_simp / norm_num', 'lean', ['ring_nf', 'field_simp', 'norm_num'], ['field_simp', 'norm_num', 'ring_nf'],
    'Mathlib algebraic normalization tactics for commutative rings, fraction clearing in fields, and exact numerical evaluation with verified proof terms.',
    'Exact algebra engines that expand, factor, cancel denominators, and verify concrete numerical arithmetic with zero floating-point rounding error.',
    [{ label: 'Mathlib.Tactic.Ring', target: 'Mathlib.Tactic.Ring', repo: 'mathlib4' }]),
  G('aesop', 'Aesop (White-Box Proof Search)', 'lean', ['aesop'], ['aesop', 'Aesop'],
    'Best-first tree-search proof automation package (`leanprover-community/aesop`) applying user-registered safe and unsafe rules to build kernel-verified proof terms.',
    'A smart search assistant that tries combinations of logical rules until it discovers a valid proof chain, then hands the finished proof to the kernel.',
    [{ label: 'Aesop.lean', target: 'Aesop', repo: 'aesop' }]),
  G('grind', 'grind (Congruence & SMT-Style Tactic)', 'lean', ['grind'], ['grind'],
    'Lean 4 core proof automation combining congruence closure, E-matching, case splitting, and linear arithmetic directly inside the kernel proof pipeline.',
    'Lean 4’s next-generation all-round reasoning tactic that chains equalities, definitions, and arithmetic together automatically.',
    [{ label: 'Lean.Meta.Tactic.Grind', target: 'Lean.Meta.Tactic.Grind', repo: 'lean4' }]),
  G('isdefeq', 'Definitional Equality (IsDefEq / rfl)', 'lean', ['rfl', 'IsDefEq', 'beta reduction'], ['IsDefEq', 'definitional equality'],
    'Equality established purely by unfolding definitions and performing β/δ/ι/ζ reduction inside the kernel (`rfl`), requiring no equational axioms.',
    'Two expressions that simplify to the exact same thing automatically when you expand their definitions—like 2 + 2 and 4.',
    [{ label: 'Soundness', target: 'PhysProof.Foundations.Metatheory.Soundness', repo: 'physproof' }]),
  G('noncomputable', 'noncomputable', 'lean', ['noncomputable def'], ['noncomputable'],
    'Lean modifier marking definitions that depend on classical non-constructive axioms (`Classical.choice`) and therefore cannot compile to executable machine code, though they remain mathematically valid.',
    'Marks a math object whose existence is logically guaranteed (like a real limit) even though you cannot directly run it as a computer program.',
    [{ label: 'TRUST.md', target: 'TRUST.md', repo: 'physproof' }]),
  G('heartbeats', 'Heartbeats (maxHeartbeats)', 'lean', ['maxHeartbeats', 'deterministic timeout'], ['maxHeartbeats', 'deterministic timeout', 'heartbeats'],
    'Deterministic resource budget (~1,000 primitive kernel/elaborator work units per heartbeat) replacing wall-clock timeouts so elaboration fails reproducibly across CPUs.',
    'Lean’s built-in step counter that stops runaway proof searches after a fixed amount of work instead of depending on how fast your computer is.',
    [{ label: 'lakefile.toml', target: 'lakefile.toml', repo: 'physproof' }]),
  G('olean-cache', '.olean Artifact Cache (lake exe cache get)', 'lean', ['olean', 'Cache.Main', 'Cache.Requests', 'mathlib4 cache'], ['lake exe cache', 'Cache.Main', 'Cache.Requests', '.olean', 'olean'],
    'Pre-compiled Lean 4 binary module interfaces (`.olean`, `.ilean`, `.c`) indexed by content hash in `leanprover-community/mathlib4` (`Cache.Main`, `Cache.Requests`) and downloaded via `lake exe cache get` to avoid multi-hour Mathlib rebuilds.',
    'Pre-built compiled math libraries fetched by cryptographic hash so builds start in minutes instead of recompiling millions of lines of Mathlib from scratch.',
    [{ label: 'Cache.Main', target: 'Cache.Main', repo: 'mathlib4' }, { label: 'Cache.Requests', target: 'Cache.Requests', repo: 'mathlib4' }]),
  G('lake', 'Lake (Lean Build System)', 'lean', ['lakefile.toml', 'lake-manifest.json', 'Lake'], ['lakefile.toml', 'lake-manifest.json', 'lake build', 'lake env lean'],
    'Lean 4’s native package manager and build orchestrator (`leanprover/lean4/src/lake`) managing dependency revisions, build DAG facets (`:olean`, `:c.o`, `:exe`), and remote artifact caches.',
    'The build conductor for Lean projects: it locks exact dependency versions, orders files so prerequisites compile first, and tracks every build step.',
    [{ label: 'Lake.lean', target: 'Lake', repo: 'lean4' }, { label: 'PhysProof lakefile.toml', target: 'lakefile.toml', repo: 'physproof' }]),
  G('mathlib4', 'Mathlib4', 'lean', ['Mathlib', 'leanprover-community/mathlib4'], ['Mathlib4', 'mathlib4', 'Mathlib'],
    'The unified community library of formalized pure mathematics in Lean 4 (`leanprover-community/mathlib4`), providing real/complex analysis, measure theory, algebra, topology, and tactics beneath Layer 6.',
    'The giant shared encyclopedia of verified mathematics that PhysProof’s physics derivations stand on top of.',
    [{ label: 'Mathlib.lean', target: 'Mathlib', repo: 'mathlib4' }, { label: 'Cache.Main', target: 'Cache.Main', repo: 'mathlib4' }]),
  G('batteries', 'Batteries (leanprover-community/batteries)', 'lean', ['Batteries', 'std4'], ['Batteries', 'batteries'],
    'Foundational data structures, lemmas, and linters bridging Lean 4’s core `Std` library and `Mathlib4` (`leanprover-community/batteries`).',
    'The everyday toolkit of verified data structures and code-quality checks shared across the Lean 4 ecosystem.',
    [{ label: 'Batteries.lean', target: 'Batteries', repo: 'batteries' }, { label: 'OpenPrivate', target: 'Batteries.Tactic.OpenPrivate', repo: 'batteries' }]),
  G('quote4', 'Quote4 (Qq)', 'lean', ['Qq', 'quote4'], ['quote4', 'Qq'],
    'Type-safe Lean 4 expression quotation library (`leanprover-community/quote4`) enabling metaprograms and tactics to manipulate kernel `Expr` ASTs with compile-time type checking.',
    'A safety harness for proof-writing macros so automated tactics cannot accidentally assemble malformed mathematical expressions.',
    [{ label: 'Qq.lean', target: 'Qq', repo: 'quote4' }]),
  G('import-graph', 'ImportGraph (Lean Import Graph)', 'lean', ['importGraph', 'import-graph', 'dependency DAG'], ['importGraph', 'import-graph', 'import graph', 'ImportGraph'],
    'Module dependency DAG tooling (`leanprover-community/import-graph`) and PhysProof’s WebGPU `#graph` observatory analyzing upstream prerequisite cones, topological depth, and transitive downstream blast radii.',
    'The complete wiring map showing which foundational files feed into each theorem—and how far any change or unfinished step ripples outward.',
    [{ label: 'ImportGraph.lean', target: 'ImportGraph', repo: 'import-graph' }, { label: 'executables/Graph.lean', target: 'executables.Graph', repo: 'import-graph' }],
    [],
    { label: 'OPEN #GRAPH', view: 'graph' }),
  G('proofwidgets', 'ProofWidgets4', 'lean', ['proofwidgets', 'ProofWidgets'], ['ProofWidgets', 'proofwidgets'],
    'Interactive user-interface widget framework for Lean 4 infoviews (`leanprover-community/ProofWidgets4`) enabling custom goal visualizations and tactic panels.',
    'Allows Lean to display rich interactive diagrams and visual proof helpers right alongside code.',
    [{ label: 'ProofWidgets.lean', target: 'ProofWidgets', repo: 'proofwidgets4' }]),
  G('plausible', 'Plausible (Property-Based Testing)', 'lean', ['plausible', 'SlimCheck'], ['Plausible', 'plausible'],
    'QuickCheck-style randomized counterexample search tactic for Lean 4 (`leanprover-community/plausible`) catching false conjectures before investing proof effort.',
    'A rapid stress-tester that throws random examples at a theorem statement to catch false claims immediately before you try to prove them.',
    [{ label: 'Plausible.lean', target: 'Plausible', repo: 'plausible' }]),
  G('leansearchclient', 'LeanSearchClient', 'lean', ['LeanSearchClient'], ['LeanSearchClient'],
    'Lean 4 tactic client (`leanprover-community/LeanSearchClient`) querying semantic and type-signature theorem search engines over Mathlib.',
    'A built-in search helper for locating existing Mathlib theorems by meaning or mathematical shape.',
    [{ label: 'LeanSearchClient.lean', target: 'LeanSearchClient', repo: 'leansearchclient' }]),
  G('lean4-cli', 'lean4-cli (Cli)', 'lean', ['Cli', 'lean4-cli'], ['lean4-cli'],
    'Command-line argument parsing library for Lean 4 executables (`leanprover/lean4-cli`) used by `import-graph` and Lean audit utilities.',
    'The standard command-line parser powering standalone Lean tools like import-graph analyzers and auditors.',
    [{ label: 'Cli.lean', target: 'Cli', repo: 'lean4-cli' }]),
  G('tauceti', 'TauCeti', 'lean', ['TauCetiProject'], ['TauCeti'],
    'Upstream Lean 4 mathematical analysis and number-theory dependency (`TauCetiProject/TauCeti`) pinned in PhysProof’s `lake-manifest.json` with its own public Lake artifact cache.',
    'A partner formal-math library imported by PhysProof that provides pre-verified analysis building blocks.',
    [{ label: 'TauCeti.lean', target: 'TauCeti', repo: 'tauceti' }]),
  G('lean4export', 'lean4export (v3.1.0)', 'lean', ['NDJSON export', 'proof closure'], ['lean4export', 'proof closure', 'NDJSON closure'],
    'Exporter dumping a theorem’s complete transitive environment of definitions, inductives, and kernel proof terms into a self-contained format checkable by independent verifiers.',
    'Packages a theorem and every single definition it touches into one standalone logical transcript that any independent checker can audit.',
    [{ label: 'nanoda_lib README', target: 'README.md', repo: 'nanoda' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }],
    { label: 'OPEN VERIFY KERNEL', view: 'verify' }),
  G('nanoda-lib', 'nanoda_lib (v0.4.33 Independent Kernel)', 'lean', ['nanoda', 'kernel.wasm'], ['nanoda_lib', 'kernel.wasm', 'independent kernel', 'independent verifier'],
    'Unmodified upstream Rust implementation of a Lean 4 dependent typechecker (`ammkrn/nanoda_lib`) compiled to `public/kernel.wasm` so visitors re-verify 79 exported closures directly on their own CPU.',
    'A completely separate second opinion written in Rust that runs right inside your browser to re-check our proofs without trusting Lean’s own compiler or our servers.',
    [{ label: 'nanoda_lib README', target: 'README.md', repo: 'nanoda' }, { label: 'physproof-kernel', target: 'crates/physproof-kernel/src/lib.rs', repo: 'live' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }],
    { label: 'OPEN VERIFY KERNEL', view: 'verify' }),
  G('elaboration', 'Elaboration (Elab vs Kernel Time)', 'lean', ['elab', 'elaborator', 'elab_ms'], ['elaboration', 'elaborator', 'elab_ms'],
    'Front-end phase where Lean 4 parses surface syntax, resolves implicit arguments, synthesizes typeclasses, and runs tactics to synthesize a low-level kernel `Expr` proof term—distinct from kernel typechecking time (`kernel_ms`).',
    'Elaboration is the creative assistant that fills in shorthand and runs tactics to draft the full formal proof; the kernel is the tiny referee that verifies the finished draft.',
    [{ label: 'Lean.Elab', target: 'Lean.Elab', repo: 'lean4' }]),
  G('typeclass-synthesis', 'Typeclass Synthesis (failed to synthesize)', 'lean', ['typeclass', 'instance search', 'maxSynthPendingDepth'], ['typeclass', 'failed to synthesize', 'maxSynthPendingDepth'],
    'Tabled resolution engine that automatically infers algebraic/topological structures (`Ring`, `NormedSpace`, `MeasurableSpace`) from local context and `@[instance]` declarations.',
    'Lean’s automatic lookup system that figures out on its own that real numbers support addition, ordering, and limits without making you repeat it in every line.',
    [{ label: 'Lean.Meta.SynthInstance', target: 'Lean.Meta.SynthInstance', repo: 'lean4' }]),
  G('curry-howard', 'Curry–Howard Correspondence (Propositions as Types)', 'lean', ['Curry-Howard', 'Prop vs Type', 'proof term'], ['Curry-Howard', 'proof term', 'proof terms'],
    'Foundational equivalence in dependent type theory identifying mathematical propositions with types (`Prop`) and formal proofs with well-typed programs (`h : P`), verified by typechecking.',
    'In Lean, proving a theorem is literally writing a value whose type is the statement—if the typechecker accepts the value, the theorem is proved.',
    [{ label: 'Init.Prelude', target: 'Init.Prelude', repo: 'lean4' }]),
  G('tactics-core', 'Core Proof Tactics (rw / exact / apply / refine / calc)', 'lean', ['rewrite', 'induction', 'rcases', 'positivity', 'gcongr'], ['positivity', 'gcongr', 'rcases', 'unsolved goals'],
    'Interactive proof-construction commands manipulating goals: `rw` substitutes equalities, `exact`/`apply`/`refine` match target types, `induction`/`rcases` split inductive structures, `positivity`/`gcongr` prove sign and monotonicity bounds, and `calc` chains step-by-step derivations.',
    'Building-block moves for assembling formal proofs—each tactic transforms a goal into smaller subgoals until nothing remains unsolved.',
    [{ label: 'Init.Tactics', target: 'Init.Tactics', repo: 'lean4' }]),
  G('expr-dag', 'Expr DAG & Proof Mass (Proof/Stmt Ratio)', 'lean', ['expr_dag_nodes', 'universe level', 'proof mass'], ['Expr DAG', 'expr_dag_nodes', 'proof mass', 'max_universe'],
    'Hash-consed directed acyclic graph size of elaborated kernel `Expr` proof terms (`expr_dag_nodes`), proof-to-statement ratio, and peak universe level (`u0..uN`) measured in every module dossier.',
    'Measures how large the fully expanded step-by-step logical proof actually is inside the kernel compared to the length of the theorem statement.',
    [{ label: 'Lean.Expr', target: 'Lean.Expr', repo: 'lean4' }]),
  G('lake-facet', 'Lake Build Facets (:olean, :c.o, :exe)', 'lean', [':c.o', ':exe', ':ilean', 'facet'], [':c.o', ':exe', 'build facet'],
    'Fine-grained build targets computed per Lean module by Lake: `:olean` (serialized environment), `:ilean` (IDE index), `:c.o` (compiled C object for native execution/plugins), and `:exe` (linked executable binary such as `cache:exe`).',
    'Individual build outputs Lake compiles for each Lean file—for instance compiling `Cache.Main` into both a Lean library and a fast native executable.',
    [{ label: 'Lake.Build.Facet', target: 'Lake.Build.Facet', repo: 'lean4' }, { label: 'Cache.Main', target: 'Cache.Main', repo: 'mathlib4' }]),
  G('auto-implicit', 'autoImplicit = false', 'lean', ['autoImplicit', 'relaxedAutoImplicit'], ['autoImplicit', 'relaxedAutoImplicit'],
    'Strict Lean option enabled across PhysProof forbidding undeclared typos from silently becoming universally quantified implicit variables—catching misspelled hypotheses at compile time.',
    'Turns off silent auto-variables so a simple typo in a theorem statement causes an immediate error instead of quietly changing the theorem’s meaning.',
    [{ label: 'PhysProof lakefile.toml', target: 'lakefile.toml', repo: 'physproof' }]),
  G('mathlib-linter', 'Mathlib Style & Hygiene Linters', 'lean', ['linter.style', 'unusedVariables', 'unusedSimpArgs', 'longLine'], ['linter.style', 'unusedVariables', 'unusedSimpArgs', 'linter'],
    'Automated Lean 4 syntax/semantic linters (`weak.linter.mathlibStandardSet = true`) flagging unused variables, redundant `simp` arguments, deprecated tactics (`push_neg` → `push Not`), `native_decide`, and >100-char lines.',
    'Built-in code-review checks that keep formal proofs clean, readable, and free of dead hypotheses or deprecated tactics.',
    [{ label: 'PhysProof.Linter', target: 'PhysProof.Linter', repo: 'physproof' }]),
  G('vendored-slice', 'Vendored Closure (OAI.* & EllipticPdes.*)', 'lean', ['vendored', 'OAI', 'EllipticPdes', 'third-party-manifest'], ['EllipticPdes', 'third-party-manifest', 'vendored'],
    'Pinned Apache-2.0 external Lean 4 slices vendored directly under `PhysProof/vendor/` (`vendor/openai-pi-exponent/OAI/` and `vendor/elliptic-pde/EllipticPdes/`) with SPDX provenance and zero MIT contamination.',
    'Carefully vetted external Lean math packages bundled inside PhysProof with exact commit hashes and licenses so builds never break if upstream moves.',
    [{ label: 'OAI.ZeroKey.Explicit', target: 'OAI.ZeroKey.Explicit', repo: 'physproof' }],
    [{ label: 'DR-20261215-E0D7', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' }]),

  // ==================== 2. EPISTEMIC INTEGRITY & TRUST SURFACE ====================
  G('assert-pure-kernel', 'assert_pure_kernel', 'epistemic', ['pure-kernel guard', 'axiom guard'], ['assert_pure_kernel', 'pure-kernel guard', 'axiom guard'],
    'Compile-time Lean 4 metaprogramming guard in PhysProof that inspects a theorem’s transitive axiom closure and fails the build if anything beyond `{propext, Classical.choice, Quot.sound}` appears (zero `sorryAx`, zero `ofReduceBool`, zero custom axioms).',
    'An automatic bouncer built into the compiler that refuses to compile a flagship theorem if any hidden assumption or shortcut sneaks into its dependencies.',
    [{ label: 'AssertPureKernel', target: 'PhysProof.Util.AssertPureKernel', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('transitive-purity', 'Transitive Kernel Purity (⊤)', 'epistemic', ['transitively pure', 'kernel pure'], ['transitive purity', 'transitively pure', 'kernel pure', 'pure kernel'],
    'Property holding when a module AND every module in its entire upstream import cone contain zero `sorry` placeholders and zero custom axioms—strictly stronger than local purity.',
    'A chain is only as strong as its weakest link: transitive purity means not only is this file spotless, every file it imports all the way down to basic axioms is spotless too.',
    [{ label: 'FormalizationManifest', target: 'PhysProof.Util.FormalizationManifest', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('blast-radius', 'Blast Radius (↓N) & Debt Hops (~Nh)', 'epistemic', ['downstream blast', 'debt hops', 'transitively tainted'], ['blast radius', 'debt hop', 'transitively tainted'],
    'Graph-theoretic count (`↓N`) of downstream modules transitively importing a `sorry` or custom axiom, paired with shortest hop distance (`~Nh`) from the nearest root gap.',
    'Measures the ripple effect of an unfinished step: fixing one high-blast-radius gap simultaneously makes dozens of downstream theorems 100% pure.',
    [{ label: 'physproof-graph', target: 'crates/physproof-graph/src/lib.rs', repo: 'live' }],
    [],
    { label: 'OPEN #GRAPH DEBT', view: 'graph' }),
  G('escape-hatches', 'Forbidden Escape Hatches', 'epistemic', ['implemented_by', 'csimp', '@[extern]', 'unsafe', 'skipKernelTC', 'trustedArith'], ['implemented_by', 'csimp', '@[extern]', 'skipKernelTC', 'trustedArith', 'escape hatch', 'escape-hatch'],
    'Six kernel-bypass mechanisms (`implemented_by`, `csimp`, `@[extern]`, `unsafe`, `skipKernelTC`, `trustedArith`) permanently ratcheted to **0** across both `PhysProof` and `physproof-system` by CI and live trust-surface audits.',
    'Six backdoors that could let unverified code masquerade as a proved theorem—all permanently locked at zero and scanned on every build.',
    [{ label: 'TRUST.md', target: 'TRUST.md', repo: 'physproof' }],
    [{ label: 'CNL-20261208-CE02', repo: 'physproof', path: 'docs/council/CNL-20261208-CE02_physproof_six_upgrades_blueprint.md' }]),
  G('headline-scope-ledger', 'HeadlineScopeLedger', 'epistemic', ['scope grade', 'honest scope', 'clauses', 'conditional_on', 'toy_model', 'statement_only'], ['HeadlineScopeLedger', 'scope grade', 'toy_model', 'conditional_on', 'statement_only', 'more_general'],
    'Compile-time Lean ledger grading every flagship claim against the textbook result (`whole`, `more_general`, `clauses`, `special_case`, `conditional_on`, `toy_model`, `statement_only`, `refutes`) so caveats are machine-checked and never oversold.',
    'An honesty scorecard compiled alongside the math so readers immediately see whether a theorem proves the full textbook claim or a specific special case.',
    [{ label: 'HeadlineScopeLedger', target: 'PhysProof.Validation.HeadlineScopeLedger', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('permanent-sorry-registry', 'PermanentSorryRegistry', 'epistemic', ['permanent gap', 'permanent sorry', 'open problem'], ['PermanentSorryRegistry', 'permanent sorry', 'permanent gap', 'FORMALIZATION GAP'],
    'Audited registry explicitly marking mathematically open conjectures (e.g., Riemann Hypothesis, Yang–Mills Mass Gap, P ≠ NP) and irreducible philosophy/modeling gaps so they are never silently weakened into tautologies.',
    'A deliberate vault of famous unsolved problems and boundary gaps kept honestly open rather than disguised with watered-down definitions.',
    [{ label: 'PermanentSorryRegistry', target: 'PhysProof.Foundations.Metatheory.PermanentSorryRegistry', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('unused-phys-hyp', 'unusedPhysHyp (Vacuity Guard)', 'epistemic', ['vacuous', 'unused hypothesis'], ['unusedPhysHyp', 'vacuous', 'vacuity'],
    'Epistemic linter detecting theorems whose physical hypotheses are never actually used in the proof body (or whose assumptions are contradictory), preventing degenerate green checkmarks.',
    'Catches "cheating by accident"—where a theorem passes the checker only because an extra assumption was ignored or impossible to satisfy.',
    [{ label: 'Linter', target: 'PhysProof.Linter', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('probe-degenerate', 'ProbeDegenerate', 'epistemic', ['degenerate signal', 'witness check'], ['ProbeDegenerate', 'degenerate signal'],
    'Automated kernel probe testing whether a formalized structure admits nontrivial inhabitants and non-constant behavior rather than collapsing to a trivial 0-element or constant model.',
    'Sanity-checks mathematical models to verify they describe real, interesting behavior instead of accidentally collapsing to zero everywhere.',
    [{ label: 'FormalizationManifest', target: 'PhysProof.Util.FormalizationManifest', repo: 'physproof' }]),
  G('citation-laundering', 'Citation Laundering', 'epistemic', ['laundering flag', 'primary source'], ['citation laundering', 'laundering flag'],
    'Failure mode where a claim cites a secondary summary, search snippet, or unverified abstract as if it were a primary theorem, experiment, or source read—explicitly audited in Deep Research and `/lean-audit`.',
    'Treating secondhand summaries as primary proof; PhysProof’s audit pipeline flags any claim that has not been traced back to the original code or data.',
    [{ label: 'TRUST.md', target: 'TRUST.md', repo: 'physproof' }]),
  G('warrant-fidelity', 'Warrant & Statement Fidelity', 'epistemic', ['StatementFidelity', 'warrant fidelity'], ['StatementFidelity', 'warrant fidelity', 'statement fidelity'],
    'Requirement that a Lean theorem’s formal type signature faithfully captures the intended mathematical or physical statement without sneaking conclusions into hypotheses or definitions.',
    'Checking that the formal equation actually means what the English title claims it means—so a green proof proves the right thing.',
    [{ label: 'CNL-20261208-BE56', target: 'docs/council/CNL-20261208-BE56_abc_vojta_physproof.md', repo: 'physproof' }],
    [{ label: 'CNL-20261208-BE56', repo: 'physproof', path: 'docs/council/CNL-20261208-BE56_abc_vojta_physproof.md' }]),
  G('gate0-anti-goodhart', 'Gate-0 Anti-Goodhart Guards', 'epistemic', ['Gate-0', 'Gate 0', 'anti-Goodhart', 'RootGates'], ['Gate-0', 'Gate 0', 'anti-Goodhart', 'RootGates', 'Goodhart'],
    'Non-negotiable pre-merge verification barriers (14-gate dossiers, blind `/lean-audit`, mutation tests, root linters, zero-PII scans) preventing automated optimizers or agents from gaming metrics.',
    'Independent tripwires that prevent automated proof or synthesis loops from optimizing a scoreboard at the expense of real mathematical truth.',
    [{ label: 'RootGates', target: 'PhysProof.Validation.RootGates', repo: 'physproof' }],
    [{ label: 'CNL-20261208-15A8', repo: 'physproof', path: 'docs/council/CNL-20261208-15A8_physproof_rsi_charter.md' }]),
  G('two-plane-arch', 'Two-Plane Verification (Plane C vs Plane W)', 'epistemic', ['Plane C', 'Plane W', 'two-plane'], ['Plane C', 'Plane W', 'two-plane', 'Two-Plane'],
    'Split verification architecture separating Plane C (full Lean 4.36 + Mathlib CI kernel builds) from Plane W (compact zero-Mathlib or minimal-closure exports re-checked in-browser by Rust `nanoda_lib` Wasm).',
    'Two layers of assurance: heavy textbook math builds in full Lean CI (Plane C), while distilled flagship certificates re-check independently in your browser (Plane W).',
    [{ label: 'TRUST.md', target: 'TRUST.md', repo: 'physproof' }],
    [{ label: 'CNL-20261207-D1C5', repo: 'physproof', path: 'docs/council/CNL-20261207-D1C5_track5_floatlib_symlean_numeric_tiles.md' }]),
  G('class-a-vs-c', 'Class A (Kernel) vs Class C (Empirical) Receipts', 'epistemic', ['Class A', 'Class C', 'PPLE v1'], ['Class A', 'Class C', 'PPLE v1', 'PPLE'],
    'Hard epistemic UI quarantine in `#engine`: green Class A items carry independent `nanoda_lib` kernel proofs, while amber Class C receipts represent unverified off-kernel GPU/Python synthesis trials.',
    'Strict visual separation ensuring unproved experimental guesses in amber can never be mistaken for kernel-verified proofs in emerald green.',
    [{ label: 'PPLE_V1_SPEC.md', target: 'docs/PPLE_V1_SPEC.md', repo: 'live' }],
    [{ label: 'PPLE_V1_SPEC.md', repo: 'live', path: 'docs/PPLE_V1_SPEC.md' }],
    { label: 'OPEN #ENGINE', view: 'engine' }),
  G('pp-pillars', 'PP-XXXX Permanent Pillar Tags', 'epistemic', ['PP-0027', 'PP-0028', 'PP-0029', 'PP-0032', 'pillar'], ['PP-0027', 'PP-0028', 'PP-0029', 'PP-0032', 'pillar module', 'pillar theorem'],
    'Immutable citation identifiers (`PP-0001` … `PP-XXXX`) anchoring flagship theorems in `formalization.yaml` and `references.bib` across refactors so external papers and dossiers never suffer link rot.',
    'Permanent library call numbers assigned to flagship results so links from papers, lab demos, and silicon proofs stay stable forever.',
    [{ label: 'formalization.yaml', target: 'formalization.yaml', repo: 'physproof' }]),
  G('custom-axiom', 'Custom Axiom', 'epistemic', ['liveProjectAxioms', 'LiveAxiomInventory'], ['custom axiom', 'custom axioms', 'LiveAxiomInventory'],
    'Any `axiom` declaration introduced beyond Lean’s three standard axioms (`propext`, `Classical.choice`, `Quot.sound`). Tracked exhaustively in `LiveAxiomInventory` and surfaced in coral across `#index`, `#graph`, and dossiers.',
    'An unproved assumption declared manually in a project file—always counted and highlighted in red-orange so nothing is assumed silently.',
    [{ label: 'FormalizationManifest', target: 'PhysProof.Util.FormalizationManifest', repo: 'physproof' }],
    [{ label: 'TRUST.md', repo: 'physproof', path: 'TRUST.md' }]),
  G('constructivity', 'Two-Axis Constructivity (Data vs Prop)', 'epistemic', ['computable data', 'Prop constructive', 'extract_class'], ['constructivity', 'computable data', 'extract_class'],
    'Dual dossier metric measuring (1) what share of data-carrying definitions are executable (`noncomputable`-free) versus (2) what share of `Prop` theorems avoid `Classical.choice`.',
    'Separates whether a formula can actually compute numbers directly on a CPU from whether its logical proof relies on classical non-constructive reasoning.',
    [{ label: 'FormalizationManifest', target: 'PhysProof.Util.FormalizationManifest', repo: 'physproof' }]),
  G('epistemic-chronicle', 'Epistemic Chronicle (#journal)', 'epistemic', ['chronicle.json', 'audit catches', 'vertical proof threads'], ['Epistemic Chronicle', 'audit catch', 'Chronicle'],
    'Compiler-verified lab notebook (`/chronicle.json`) recording signed milestones, 4×5 `E × B` verification migrations, pre-merge adversarial audit catches, and vertical `L6 → L0` proof threads.',
    'The observatory’s tamper-evident research journal logging real progress, honest corrections caught before merge, and end-to-end physics-to-silicon stories.',
    [{ label: 'chronicle_build.py', target: 'scripts/chronicle_build.py', repo: 'live' }],
    [],
    { label: 'OPEN #JOURNAL', view: 'journal' }),
  G('blind-lean-audit', 'Blind /lean-audit (Single-Failure-Mode Audit)', 'epistemic', ['/lean-audit', 'epistemic auditor'], ['/lean-audit', 'lean-audit'],
    'Adversarial verification pass routed around the proof author inspecting `#print axioms`, statement fidelity, vacuity, definition drift, and protected `sorry` invariants before merge.',
    'An independent quality inspector that tries to break a newly finished proof before it is allowed into the main library.',
    [{ label: 'TRUST.md', target: 'TRUST.md', repo: 'physproof' }]),
  G('formalization-yaml', 'formalization.yaml (v0.4 Corpus Metadata)', 'epistemic', ['formalization.yaml', 'references.bib'], ['formalization.yaml', 'references.bib'],
    'JSON-Schema-validated metadata manifest binding `PP-XXXX` pillar tags, honest scope grades, SPDX licenses, and BibTeX literature DOIs out-of-band without bloating `.lean` compile times.',
    'The structured catalog file connecting Lean theorems to permanent IDs, research paper DOIs, and honesty grades.',
    [{ label: 'formalization.yaml', target: 'formalization.yaml', repo: 'physproof' }, { label: 'references.bib', target: 'references.bib', repo: 'physproof' }],
    [{ label: 'Metadata v2 Blueprint', repo: 'physproof', path: 'docs/blueprints/2026-12-05_metadata_architecture_deep_upgrade.md' }]),
  G('topo-depth-pagerank', 'Topological Depth, PageRank & Articulation Points', 'epistemic', ['proof depth', 'articulation point', 'type PageRank'], ['topological depth', 'articulation point', 'PageRank', 'proof depth'],
    'Import-DAG structural metrics computed in `graph.wasm` and dossier shards: longest import chain (`L0..LN`), type-interface PageRank hub centrality, and single-module cut vertices (articulation points).',
    'Reveals which files are foundational load-bearing pillars that dozens of upper-level physics theorems depend on.',
    [{ label: 'physproof-graph', target: 'crates/physproof-graph/src/lib.rs', repo: 'live' }],
    [],
    { label: 'OPEN #GRAPH', view: 'graph' }),

  // ==================== 3. EMPIRICAL GROUNDING & E×B FRONTIER ====================
  G('e-tiers', 'Empirical Grounding Tiers (E0–E4 & E3.5)', 'empirical', ['E0', 'E1', 'E2', 'E3', 'E3.5', 'E4'], ['E4 raw-data', 'E3.5', 'E×B', 'empirical tier', 'empirical grounding'],
    'Five-rung empirical ladder: E0 (pure theory), E1 (cited literature), E2 (numeric comparison), E3 (kernel-discharged uncertainty band with live DOI), E3.5 (multi-campaign raw archive audit), and E4 (end-to-end kernel verification over raw experimental detector clicks).',
    'Measures how tightly a theorem connects to real laboratory measurements—from pure blackboard math (E0) all the way to checking raw detector click files inside the proof kernel (E4).',
    [{ label: 'EmpiricalDischarge', target: 'PhysProof.Validation.EmpiricalDischarge', repo: 'physproof' }],
    [{ label: 'CNL-20261207-D2AB', repo: 'physproof', path: 'docs/council/CNL-20261207-D2AB_track3_e4_raw_data_verification.md' }],
    { label: 'OPEN #JOURNAL', view: 'journal' }),
  G('b-tiers', 'Hardware & System Bridge Tiers (B0–B3)', 'empirical', ['B0', 'B1', 'B2', 'B3'], ['B3 silicon', 'B3 bridge', 'bridge tier'],
    'Four-rung physical lowering ladder: B0 (pure theory), B1 (conceptual sketch), B2 (partial ISA/firmware spec), and B3 (kernel-verified theorem-to-RTL/ISA refinement linked to synthesized silicon or booted RV64GC code).',
    'Tracks how far an abstract theorem has been wired down into real running computer instructions and physical microchip logic gates.',
    [{ label: 'LandauerSiliconBridge', target: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge', repo: 'physproof' }],
    [],
    { label: 'OPEN #SOC', view: 'soc' }),
  G('hensen-bell', 'Hensen 2015 Loophole-Free Bell Test (E4)', 'empirical', ['Hensen 2015', 'CHSH', 'Bell test', 'NIST Bell'], ['Hensen 2015', 'Bell test', 'CHSH', 'NIST Bell'],
    'First loophole-free Bell inequality violation across 1.3 km diamond NV spins (Nature 2015); PhysProof checks both Elkouss–Wehner biased CHSH (`p ≤ 0.039175`) and setting-conditional Ville martingale bounds directly over the 245-trial raw 4TU dataset.',
    'A landmark quantum entanglement experiment whose original raw lab dataset can be dropped right into your browser to re-verify its violation of classical local realism inside a math kernel.',
    [{ label: 'MicroKernel', target: 'PhysProof.Validation.RawData.MicroKernel', repo: 'physproof' }, { label: 'NistBell2015Cert', target: 'PhysProof.Validation.RawData.NistBell2015Cert', repo: 'physproof' }],
    [{ label: 'DR-20261206-T3E4', repo: 'physproof', path: 'docs/research/DR-20261206-T3E4_track3_raw_data_e4_discovery_loop.md' }],
    { label: 'OPEN #LAB', view: 'lab', subTab: 'bell' }),
  G('ville-pef', 'Ville Martingale & PEF (Probability Estimation Factor)', 'empirical', ['PEF', 'Ville', 'Elkouss-Wehner', 'supermartingale'], ['Ville', 'PEF', 'Elkouss', 'supermartingale'],
    'Test supermartingale inequality (`P(sup M_n ≥ 1/α) ≤ α`) and Knill–Zhang–Glancy Probability Estimation Factors yielding rigorous finite-sample, memory-robust p-values for Bell experiments without i.i.d. assumptions.',
    'A fair-gambling math trick: under local hidden variables no betting strategy can reliably multiply your stake, so a large final wealth proves nature broke classical rules.',
    [{ label: 'MicroKernel', target: 'PhysProof.Validation.RawData.MicroKernel', repo: 'physproof' }],
    [],
    { label: 'OPEN #LAB', view: 'lab', subTab: 'bell' }),
  G('dyadic-lb-int', 'DyadicLBInt (Exact Dyadic Lower-Bound Arithmetic)', 'empirical', ['DyadicLBInt', 'dyadic arithmetic'], ['DyadicLBInt', 'dyadic'],
    'Kernel-verified arbitrary-precision dyadic rational lower-bound arithmetic (`m · 2^e`) avoiding IEEE-754 floating-point rounding bugs inside E4 raw-data p-value proofs.',
    'Exact power-of-two integer fractions that always round in the conservative direction so rounding error can never falsely inflate a scientific discovery.',
    [{ label: 'MicroKernel', target: 'PhysProof.Validation.RawData.MicroKernel', repo: 'physproof' }]),
  G('causal-firewall', 'Causal Firewall (E4 Data Integrity)', 'empirical', ['causal firewall'], ['Causal Firewall', 'causal firewall'],
    'Three-state architectural separation in `#lab` distinguishing genuine verified raw 4TU/NIST detector archives from tampered or synthetic sandbox inputs via SHA-256 commitment and browser-only zero-upload verification.',
    'A strict tamper-evident seal showing whether you are looking at genuine checksummed lab data or an interactive "what-if" sandbox.',
    [],
    [{ label: 'CNL-20261207-D2AB', repo: 'physproof', path: 'docs/council/CNL-20261207-D2AB_track3_e4_raw_data_verification.md' }],
    { label: 'OPEN #LAB', view: 'lab', subTab: 'bell' }),
  G('empirical-omnibus', 'Empirical Validation Omnibus', 'empirical', ['Omnibus', 'lab-omnibus'], ['Omnibus', 'Empirical Validation Omnibus'],
    'Unified Lean 4 ledger verifying 261 quantitative physical predictions, 97 adversarial refutations, and 60 certified uncertainty bands against peer-reviewed DOIs under `assert_pure_kernel`.',
    'PhysProof’s grand scoreboard comparing hundreds of formally proved physics predictions—and deliberate bad-model falsifiers—against published lab measurements.',
    [{ label: 'Omnibus', target: 'PhysProof.Validation.Omnibus', repo: 'physproof' }],
    [{ label: 'DR-20261214-CE6C', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' }],
    { label: 'OPEN #LAB/OMNIBUS', view: 'lab', subTab: 'omnibus' }),
  G('gross-vitells-lee', 'Gross–Vitells Look-Elsewhere Effect (LEE)', 'empirical', ['GrossVitellsLEE', 'look-elsewhere', 'CMS DoubleMuon'], ['GrossVitellsLEE', 'look-elsewhere', 'DoubleMuon', 'LEE'],
    'Statistical correction accounting for scanning multiple invariant-mass bins when computing global discovery significance (formalized and audited against CERN CC0 CMS DoubleMuon datasets).',
    'Corrects for cherry-picking when hunting for a bump across hundreds of energy bins—making sure a random noise spike is not mistaken for a new particle.',
    [{ label: 'GrossVitellsLEE', target: 'PhysProof.Validation.ParticlePhysics.GrossVitellsLEE', repo: 'physproof' }],
    [{ label: 'DR-20261214-CE6C', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' }],
    { label: 'OPEN #LAB/V2', view: 'lab', subTab: 'v2' }),
  G('pi-normality', 'Irrationality Measure μ(π) & Borel Normality Barrier', 'empirical', ['Borel normality', 'BBP', 'Stoneham', 'OAI.ZeroKey'], ['Borel normality', 'irrationality measure', 'μ(π)', 'OAI.ZeroKey', 'BBP'],
    'Diophantine approximation measure `μ(π)` (proved `≥ 2` with vendored `OAI.*` explicit upper-bound formalization) paired with the formal distinction between provable Stoneham normality and the open conjecture of base-10/base-16 normality of π.',
    'Explores how hard π is to approximate with fractions and why proving its digits are perfectly random remains one of math’s hardest open walls.',
    [{ label: 'OAI.ZeroKey.Explicit', target: 'OAI.ZeroKey.Explicit', repo: 'physproof' }],
    [{ label: 'The π Lab Monograph', repo: 'physproof', path: 'docs/research/2026-12-14_pi_lab_campaign_monograph.md' }],
    { label: 'OPEN #LAB/PI', view: 'lab', subTab: 'pi' }),
  G('cosmology-distance-bridge', 'Cosmology Distance Bridge (ACT DR6 / CLASS / BlackJAX)', 'empirical', ['ACT_DR6', 'BlackJAX', 'CLASS', 'CosmologyDistanceBridge'], ['CosmologyDistanceBridge', 'ACT_DR6', 'BlackJAX', 'Malmquist'],
    'Strict IEEE-754 FP64 empirical campaign auditing CMB power spectra (`ACT_DR6_TTTEEE`), Boltzmann solver `CLASS`, and nested-sampling posteriors bridged into Lean validation bounds.',
    'Connects real cosmic microwave background sky measurements and Bayesian cosmology pipelines directly to formal inequality checks.',
    [{ label: 'CosmologyDistanceBridge', target: 'PhysProof.Validation.CosmologyGravity.CosmologyDistanceBridge', repo: 'physproof' }],
    [{ label: 'DR-20261214-CE6C', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' }],
    { label: 'OPEN #LAB/BRIDGES', view: 'lab', subTab: 'bridges' }),
  G('zenodo-qpu', 'Zenodo QPU Archives (OSIRIS / ibm_fez)', 'empirical', ['Zenodo', 'ibm_fez', 'OSIRIS'], ['Zenodo', 'ibm_fez', 'OSIRIS'],
    'CC-BY-4.0 open experimental quantum-processor tomography archives checksummed (MD5 + SHA-256) on Colab with 0 B bundled in repos, feeding Campaign C5 Diamond-SDP channel fidelity bounds.',
    'Real superconducting quantum computer calibration logs audited against mathematical channel-distance bounds without bloating our repositories.',
    [{ label: 'DiamondSDP', target: 'PhysProof.QuantumInfo.DiamondSDP', repo: 'physproof' }],
    [],
    { label: 'OPEN #LAB/V2', view: 'lab', subTab: 'v2' }),

  // ==================== 4. MATHEMATICAL PHYSICS, QUANTUM & CONTROL ====================
  G('landauer-principle', 'Landauer Principle (k_B T ln 2)', 'physics', ['Landauer erasure', 'LandauerSiliconBridge'], ['Landauer', 'k_B T ln 2', 'erasure'],
    'Fundamental thermodynamic lower bound (`ΔQ ≥ k_B T ln 2` per logically irreversible bit erased), formalized in PhysProof as vertical full-stack thread `PP-0027` from information theory down to `PhysProofSoC.LandauerTile` silicon gates.',
    'Physics sets an unbreakable heat tax on deleting information: erasing even a single bit in a computer must dissipate at least a tiny, exact amount of heat.',
    [{ label: 'LandauerErasure', target: 'PhysProof.Foundations.InformationThermodynamics.LandauerErasure', repo: 'physproof' }, { label: 'LandauerSiliconBridge', target: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge', repo: 'physproof' }],
    [],
    { label: 'OPEN #LAB/LANDAUER', view: 'lab', subTab: 'landauer' }),
  G('aqft-wightman', 'Wightman, Osterwalder–Schrader & Haag–Kastler AQFT', 'physics', ['Wightman', 'Osterwalder-Schrader', 'Haag-Kastler', 'LCQFT', 'reflection positivity'], ['Wightman', 'Osterwalder', 'Haag-Kastler', 'HaagKastler', 'LCQFT', 'reflection positivity', 'HKClustering'],
    'Axiomatic frameworks for relativistic quantum field theory: Wightman distributions on Minkowski space, Euclidean Osterwalder–Schrader reflection positivity, and Haag–Kastler nets of local von Neumann algebras.',
    'Rigorous rulebooks that define what a mathematically consistent quantum field theory must obey—linking causality, relativity, and positive energy.',
    [{ label: 'HaagKastler', target: 'PhysProof.Physics.QFT.Axioms.HaagKastler', repo: 'physproof' }, { label: 'ReflectionPositivity', target: 'PhysProof.Analysis.FunctionalIntegral.ReflectionPositivity', repo: 'physproof' }]),
  G('spectral-gap', 'Spectral Gap Undecidability', 'physics', ['Cubitt-Perez-Garcia-Wolf', 'spectral gap'], ['SpectralGapUndecidability', 'spectral gap'],
    'The Cubitt–Perez-Garcia–Wolf result showing that determining whether a local translation-invariant quantum spin Hamiltonian is gapped or gapless in the thermodynamic limit is algorithmically undecidable (reduces to Turing halting).',
    'Even knowing the exact microscopic rules of a quantum material, no universal algorithm can always decide whether it has an energy gap above its ground state.',
    [{ label: 'SpectralGapUndecidability', target: 'PhysProof.Targets.SpectralGapUndecidability', repo: 'physproof' }],
    [],
    { label: 'OPEN #LAB/SPECTRAL', view: 'lab', subTab: 'spectral' }),
  G('tomita-takesaki', 'Tomita–Takesaki Modular Theory', 'physics', ['ModularTheory', 'modular automorphism', 'KMS'], ['Tomita', 'ModularTheory', 'modular theory'],
    'Operator-algebraic theory associating a canonical one-parameter modular automorphism group `σ_t` and modular conjugation `J` to any von Neumann algebra with cyclic separating vector, foundational to thermal KMS states and algebraic QFT.',
    'A mathematical bridge turning any entangled quantum state into an intrinsic flow of time and temperature for local observers.',
    [{ label: 'TomitaFundamental', target: 'PhysProof.Analysis.ModularTheory.TomitaFundamental', repo: 'physproof' }]),
  G('symplectic-integrators', 'Symplectic Integrators (Track 5A)', 'physics', ['symplectic', 'Störmer-Verlet', 'phase space', 'Hamiltonian'], ['symplectic', 'Verlet', 'Hamiltonian'],
    'Structure-preserving numerical integrators (e.g., Störmer–Verlet) whose discrete flow preserves the canonical 2-form `dq ∧ dp` exactly, eliminating secular energy drift across long-time Hamiltonian dynamics.',
    'Physics simulators that respect conservation of phase-space area, keeping orbits stable over millions of steps where naive methods spiral out of control.',
    [{ label: 'Integrators', target: 'PhysProof.Physics.Classical.Symplectic.Integrators', repo: 'physproof' }],
    [{ label: 'DR-20261206-T5NC', repo: 'physproof', path: 'docs/research/DR-20261206-T5NC_track5_neural_control_symplectic_live_viz.md' }],
    { label: 'OPEN #CONTROL', view: 'control' }),
  G('lyapunov-crown', 'Lyapunov Certificate & α-CROWN / SDP-CROWN (Track 5B)', 'physics', ['Lyapunov', 'CROWN', 'α-CROWN', 'SDP-CROWN', 'Q4.11', 'Duffing'], ['Lyapunov', 'SDP-CROWN', 'α-CROWN', 'CROWN', 'Q4.11', 'Duffing'],
    'Formal stability verification proving a scalar energy-like function `V(x)` strictly decreases along every closed-loop trajectory of a quantized Q4.11 ReLU neural controller across all 592 certified partition cells using linear/SDP relaxation bounds.',
    'A mathematical proof guaranteeing that a neural-network controller can never go unstable—showing energy strictly drains away from every possible starting point.',
    [{ label: 'CNL-20261207-F8B5', target: 'docs/council/CNL-20261207-F8B5_track5_neural_control_symplectic.md', repo: 'physproof' }],
    [{ label: 'CNL-20261207-F8B5', repo: 'physproof', path: 'docs/council/CNL-20261207-F8B5_track5_neural_control_symplectic.md' }],
    { label: 'OPEN #CONTROL', view: 'control' }),
  G('diamond-sdp', 'Diamond Norm SDP (Quantum Channel Distance)', 'physics', ['DiamondSDP', 'diamond norm', 'CPTP'], ['DiamondSDP', 'diamond norm', 'dual-SDP'],
    'Completely bounded trace norm measuring worst-case operational distinguishability between two quantum channels (CPTP maps), computed with rigorous dual semidefinite programming certificates.',
    'The gold-standard yardstick for how accurately a real quantum computer gate matches its ideal textbook blueprint, even with entanglement.',
    [{ label: 'DiamondSDP', target: 'PhysProof.QuantumInfo.DiamondSDP', repo: 'physproof' }],
    [],
    { label: 'OPEN #LAB/V2', view: 'lab', subTab: 'v2' }),
  G('rh-quantum-chaos', 'Riemann Zeta, GUE Quantum Chaos & DPP', 'physics', ['Riemann Hypothesis', 'Montgomery-Odlyzko', 'GUE', 'DPP', 'SLOCC'], ['RiemannHypothesis', 'Montgomery', 'GUE', 'SLOCC', 'quantum chaos'],
    'Spectral connections between non-trivial zeros of `ζ(s)`, Gaussian Unitary Ensemble (GUE) determinantal point processes (DPP), and multipartite quantum entanglement invariants in `#lab/zeta`.',
    'Explores the uncanny match between prime-number rhythms encoded in the Riemann zeta function and the energy-level spacings of chaotic quantum systems.',
    [{ label: 'RiemannHypothesis', target: 'PhysProof.Targets.RiemannHypothesis', repo: 'physproof' }],
    [{ label: 'DR-20261214-6434', repo: 'physproof', path: 'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md' }],
    { label: 'OPEN #LAB/ZETA', view: 'lab', subTab: 'zeta' }),
  G('kerr-area', 'Kerr Black Hole Area Theorem (GW250114)', 'physics', ['KerrAreaSpinBridge', 'Hawking area', 'Bekenstein'], ['KerrAreaSpinBridge', 'Kerr area', 'Bekenstein', 'GW250114'],
    'Hawking’s area theorem (`A_final ≥ A_1 + A_2`) and Bekenstein–Hawking entropy (`S = A / 4ℓ_P²`) audited with strict FP64 gravitational-wave spin/area bounds.',
    'States that when two black holes merge, the surface area of the resulting event horizon can never shrink—mirroring the second law of thermodynamics.',
    [{ label: 'KerrAreaSpinBridge', target: 'PhysProof.Holography.KerrAreaSpinBridge', repo: 'physproof' }],
    [],
    { label: 'OPEN #LAB/BRIDGES', view: 'lab', subTab: 'bridges' }),
  G('holographic-entropy', 'Holographic Entropy, Bousso & Casini Bounds', 'physics', ['Bousso bound', 'Casini bound', 'entanglement area law', 'MERA'], ['HolographicEntropy', 'Bousso', 'Casini', 'MERA'],
    'Information-theoretic entropy ceilings bounding maximum quantum entropy on light-sheets (Bousso), relative entropy in QFT regions (Casini), and tensor-network entanglement area laws.',
    'Laws limiting how much information can be packed inside a region of spacetime—scaling with its boundary area rather than its interior volume.',
    [{ label: 'HolographicEntropy', target: 'PhysProof.Targets.HolographicEntropy', repo: 'physproof' }]),
  G('causal-set-pregeometry', 'Pregeometry: Causal Sets, Benincasa–Dowker & Spinfoams', 'physics', ['CausalSet', 'Benincasa-Dowker', 'SpinNetwork', 'Spinfoam', 'Regge'], ['CausalSet', 'BenincasaDowker', 'SpinNetwork', 'Spinfoam', 'Regge'],
    'Discrete quantum-gravity approaches deriving emergent continuum spacetime geometry and Einstein–Hilbert action limits from partial orders (causal sets), triangulations (Regge/CDT), and SU(2) spin networks.',
    'Explores how smooth spacetime might emerge at large scales from a discrete network of causal events or quantum building blocks.',
    [{ label: 'CausalSet', target: 'PhysProof.Foundations.Pregeometry.CausalSet', repo: 'physproof' }, { label: 'BenincasaDowkerAction', target: 'PhysProof.Foundations.Pregeometry.BenincasaDowkerAction', repo: 'physproof' }]),
  G('yang-mills-mass-gap', 'Constructive Yang–Mills Mass Gap & Lattice Limit', 'physics', ['YangMillsMassGap', 'lattice gap', 'UV stability', 'Gribov'], ['YangMillsMassGap', 'Yang-Mills', 'mass gap', 'Gribov'],
    'Millennium Problem target formalizing non-Abelian gauge theory existence, transfer-matrix reflection positivity, renormalization-group UV stability, and positive mass-gap survival into the continuum limit.',
    'Asks for a rigorous proof that the quantum field theory governing the strong nuclear force exists in 4D and has a lightest massive particle above the vacuum.',
    [{ label: 'YangMillsMassGap', target: 'PhysProof.Targets.YangMillsMassGap', repo: 'physproof' }, { label: 'LatticeLimit', target: 'PhysProof.Physics.QFT.Constructive.LatticeLimit', repo: 'physproof' }]),
  G('cpt-theorem', 'CPT Theorem & Wightman Reconstruction', 'physics', ['CPTTheorem', 'antiunitary', 'forward tube'], ['CPTTheorem', 'CPT theorem'],
    'Fundamental theorem of relativistic QFT proving invariance under simultaneous Charge conjugation (C), Parity inversion (P), and Time reversal (T) from Lorentz invariance and Wightman analyticity.',
    'Proves that flipping electric charges, mirroring space, and running time backward leaves the fundamental laws of particle physics unchanged.',
    [{ label: 'CPTTheorem', target: 'PhysProof.Physics.QFT.Axioms.CPTTheorem', repo: 'physproof' }]),
  G('wheeler-dewitt', 'Wheeler–DeWitt, Page–Wootters & No-Boundary', 'physics', ['WheelerDeWitt', 'Page-Wootters', 'Hartle-Hawking'], ['WheelerDeWitt', 'Page-Wootters', 'Hartle-Hawking'],
    'Canonical quantum gravity constraint (`H|Ψ⟩ = 0`) and relational time emergence (Page–Wootters clock-system entanglement) formalized under `PhysProof.Physics.Quantum.WheelerDeWitt`.',
    'Studies how the flow of time can arise inside a timeless quantum universe by comparing subsystems against an internal quantum clock.',
    [{ label: 'WheelerDeWitt', target: 'PhysProof.Physics.Quantum.WheelerDeWitt', repo: 'physproof' }]),
  G('hong-ou-mandel', 'Hong–Ou–Mandel Dip & Superdense Coding', 'physics', ['HongOuMandel', 'HOM dip', 'SuperdenseCoding', 'antibunching'], ['HongOuMandel', 'SuperdenseCoding', 'HOM dip', 'antibunching'],
    'Quantum-optical interference phenomena where indistinguishable single photons coalesce at a 50:50 beamsplitter (HOM dip) and shared entanglement doubles classical channel capacity (superdense coding).',
    'Classic single-photon and entanglement experiments proving quantum light behaves fundamentally differently from classical waves.',
    [{ label: 'HongOuMandel', target: 'PhysProof.Physics.Quantum.HongOuMandel', repo: 'physproof' }, { label: 'SuperdenseCoding', target: 'PhysProof.Physics.Quantum.SuperdenseCoding', repo: 'physproof' }]),
  G('quantum-darwinism', 'Quantum Darwinism & Spectrum Broadcast Structures', 'physics', ['QuantumDarwinism', 'SpectrumBroadcast', 'decoherence'], ['QuantumDarwinism', 'SpectrumBroadcast', 'decoherence'],
    'Decoherence framework explaining how classical objectivity emerges when an environment redundantly copies pointer-state information across many independent fragments.',
    'Explains why multiple observers agree on the position of an everyday object even though the underlying world is quantum.',
    [{ label: 'SpectrumBroadcast', target: 'PhysProof.Foundations.QuantumDarwinism.SpectrumBroadcast', repo: 'physproof' }]),
  G('computability-bb-ck', 'Busy Beaver (PP-0029), Cook–Levin & Kolmogorov Complexity', 'physics', ['BusyBeaver', 'CookLevin', 'KolmogorovComplexity', 'Solomonoff', 'Kraft inequality'], ['BusyBeaver', 'CookLevin', 'KolmogorovComplexity', 'Solomonoff', 'Kraft'],
    'Computability and algorithmic information pillars linking Turing machine halting limits (`PP-0029` lowered to RV64), NP-completeness (`CookLevinStackDSL`), prefix-free Kraft bounds, and Solomonoff universal priors.',
    'Formalizes the mathematical boundaries of computation, shortest program descriptions, and optimal prediction from first principles.',
    [{ label: 'BusyBeaver', target: 'PhysProof.Foundations.BusyBeaver', repo: 'physproof' }, { label: 'AlgorithmicProbability', target: 'PhysProof.Foundations.AlgorithmicInfo.AlgorithmicProbability', repo: 'physproof' }]),
  G('constructor-theory', 'Constructor Theory & It-from-Bit Foundations', 'physics', ['ConstructorTheory', 'ItFromBit', 'Boolean hypercube'], ['ConstructorTheory', 'ItFromBit', 'boolean hypercube'],
    'Foundational formalizations expressing physical laws via possible vs. impossible state transformations (constructors) and information-theoretic bit-level substrates.',
    'Recasts physical laws around which physical transformations can and cannot be reliably performed by a reusable machine.',
    [{ label: 'ConstructorTheory.Task', target: 'PhysProof.Foundations.ConstructorTheory.Task', repo: 'physproof' }]),
  G('catalan-transcendence', 'Catalan Constant & Algebraic Independence of e and π', 'physics', ['Catalan constant', 'algebraic independence', 'transcendence'], ['Catalan constant', 'algebraic independence', 'Transcendence'],
    'Analytic number theory challenge statements formalized cleanly with zero custom axioms covering irrationality/transcendence questions around Catalan’s constant `G`, `e`, and `π`.',
    'Classic open and solved problems asking whether famous constants like e, π, and Catalan’s constant can ever satisfy simple polynomial equations.',
    [{ label: 'DR-20261215-E0D7', target: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md', repo: 'physproof' }],
    [{ label: 'DR-20261215-E0D7', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' }]),

  // ==================== 5. VERIFIED RISC-V OS & ISA (L3–L4) ====================
  G('rv64gc', 'RV64GC / RV64IMW ISA', 'os', ['RISC-V', 'RV64GC', 'RV64IM', 'custom-0'], ['RV64GC', 'RV64IM', 'RV64M', 'RISC-V', 'custom-0'],
    '64-bit open RISC-V instruction set architecture (Integer, Multiply/Divide, Compressed, plus PhysProof `custom-0` zeroize/MAC extensions) formalized in zero-Mathlib `PhysProofISA` and emulated natively in `riscv.wasm`.',
    'The exact blueprint of machine instructions understood by our verified virtual processor and silicon chip.',
    [{ label: 'Rv64Isa', target: 'PhysProofISA.Rv64Isa', repo: 'system' }, { label: 'Stage3Isa', target: 'PhysProofISA.Stage3Isa', repo: 'system' }],
    [{ label: 'system TRUST.md', repo: 'system', path: 'TRUST.md' }],
    { label: 'OPEN #OS', view: 'riscv' }),
  G('sv39', 'Sv39 3-Level Virtual Memory MMU', 'os', ['Sv39', 'page table', 'ASID', 'PTE'], ['Sv39', 'Sv39Mmu', 'ASID', 'PTE'],
    'RISC-V 39-bit 3-level hierarchical page-table virtual memory specification isolating user domains with per-domain Address Space IDs (ASIDs) and W^X page-table entry permissions.',
    'The hardware address translator that gives each program its own private memory map so one process cannot peek into another’s RAM.',
    [{ label: 'Sv39Mmu', target: 'PhysProofISA.Sv39Mmu', repo: 'system' }, { label: 'Stage3Sv39Ipc', target: 'PhysProofOS.Stage3Sv39Ipc', repo: 'system' }],
    [],
    { label: 'OPEN #OS', view: 'riscv' }),
  G('pmp', 'PMP (8-Entry Locked Physical Memory Protection)', 'os', ['PMP', 'pmpcfg', 'TOR', 'NAPOT', 'L=1 lock'], ['PMP', 'pmpcfg', 'NAPOT', 'TOR'],
    'RISC-V Machine-mode hardware firewall partitioning physical RAM into up to 8 regions (TOR/NAPOT); setting lock bit `L=1` makes permissions immutable until hardware reset, enforced even against M-mode.',
    'Hardware deadbolts burned into the CPU address bus: once locked at boot, not even a compromised kernel can unlock the secret Vault memory range without resetting the chip.',
    [{ label: 'BootProof', target: 'PhysProofOS.BootProof', repo: 'system' }, { label: 'SecurityProof', target: 'PhysProofOS.SecurityProof', repo: 'system' }],
    [],
    { label: 'OPEN #OS', view: 'riscv' }),
  G('warl', 'WARL (Write-Any, Read-Legal CSR Semantics)', 'os', ['WARL', 'csrrwi'], ['WARL', 'csrrwi'],
    'RISC-V Control and Status Register specification requiring hardware to ignore illegal write bits and return only legal canonical values on read.',
    'A hardware safety rule on configuration registers: writing bogus bits cannot put the CPU into an undefined state.',
    [{ label: 'SuperoptCerts', target: 'PhysProofOS.SuperoptCerts', repo: 'system' }]),
  G('ecall-microkernel', 'Capability ECALL Microkernel & SYS_OTP_SEAL', 'os', ['ECALL', 'SYS_OTP_SEAL', 'zeroization', 'UART0'], ['ECALL', 'SYS_OTP_SEAL', 'zeroize', 'zeroization', 'UART0', 'Microkernel'],
    'Stage-2/Stage-3 formally verified RISC-V microkernel mediating U-mode capability syscalls (`ECALL`), authenticating messages, writing to NS16550A UART0 (`0x10000000`), and proving full scratch-register scrub + Vault OTP zeroization before domain return.',
    'A tiny verified traffic cop inside the CPU that handles privileged requests and proves it wipes every trace of secret keys before handing control back to untrusted code.',
    [{ label: 'Microkernel', target: 'PhysProofOS.Microkernel', repo: 'system' }],
    [],
    { label: 'OPEN #OS', view: 'riscv' }),
  G('mac61', 'Wegman–Carter MAC61 over F_{2^61 - 1}', 'os', ['MAC61', 'wc_mac61', 'mulhu', 'ITS crypto', 'PP-0028'], ['MAC61', 'wc_mac61', 'mulhu', 'Wegman', 'F_{2^61-1}', 'F_P61'],
    'Information-theoretically secure (unconditional, post-quantum) universal-hash message authentication code evaluated modulo the Mersenne prime `2^61 - 1` using constant-time RV64M `mulhu` high-product folding (`PP-0028`).',
    'Tamper-proof digital seal backed by pure information theory rather than hardness guesses—using fast 64-bit integer multiplication with zero secret-dependent branches.',
    [{ label: 'ItsCrypto', target: 'PhysProofISA.ItsCrypto', repo: 'system' }, { label: 'P61Rv64Mac', target: 'PhysProofOS.P61Rv64Mac', repo: 'system' }, { label: 'Mac61Tile', target: 'PhysProofSoC.Mac61Tile', repo: 'system' }],
    [],
    { label: 'OPEN #LAB/CRYPTO', view: 'lab', subTab: 'crypto' }),
  G('charon-aeneas', 'Charon / Aeneas (Rust → Lean 4 Lifting)', 'os', ['Aeneas', 'Charon', 'os-aeneas'], ['Aeneas', 'Charon', 'os-aeneas'],
    'Verification toolchain translating `#![no_std]` Rust MIR (via Charon) into pure functional Lean 4 definitions (via Aeneas) so firmware logic can be proved equivalent to its assembly spec.',
    'Translates safe Rust firmware code automatically into clean Lean 4 math so we can prove the exact code that runs on the CPU has no logic bugs.',
    [{ label: 'Firmware', target: 'PhysProofOS.Firmware', repo: 'system' }, { label: 'FirmwareRefinement', target: 'PhysProofOS.FirmwareRefinement', repo: 'system' }],
    [{ label: 'system TRUST.md', repo: 'system', path: 'TRUST.md' }]),
  G('cegis-superopt', 'Kernel-Checked CEGIS Superoptimization', 'os', ['superopt', 'CEGIS', 'SuperoptEquiv'], ['superopt', 'superoptimization', 'CEGIS'],
    'Counterexample-Guided Inductive Synthesis searching for shorter/faster RV64GC machine-code sequences, accepting a candidate ONLY if Lean’s `bv_decide` proves bit-exact equivalence and security preservation against the baseline ROM.',
    'Automatically discovers smaller, faster machine code—and immediately rejects any clever shortcut that breaks a single security invariant.',
    [{ label: 'SuperoptEquiv', target: 'PhysProofOS.SuperoptEquiv', repo: 'system' }, { label: 'SuperoptCerts', target: 'PhysProofOS.SuperoptCerts', repo: 'system' }],
    [{ label: 'DR-20261206-TACIT', repo: 'system', path: 'docs/research/DR-20261206-TACIT_tacit_research_physproof_nullg.md' }]),
  G('const-time', 'Constant-Time Execution (Side-Channel Freedom)', 'os', ['ConstTime', 'RtlConstTime', 'timing side channel'], ['ConstTime', 'RtlConstTime', 'constant-time', 'early-exit'],
    'Formal non-interference property proving instruction retirement cycles and memory access traces are independent of secret Vault/key operands (blocking early-exit multiplier timing leaks).',
    'Guarantees the processor takes the exact same number of clock ticks regardless of secret key bits so an attacker with a stopwatch learns nothing.',
    [{ label: 'ISA ConstTime', target: 'PhysProofISA.ConstTime', repo: 'system' }, { label: 'RTL ConstTime', target: 'PhysProofSoC.RtlConstTime', repo: 'system' }]),
  G('qemu-parity', 'QEMU RV64GC Parity & Rustc Validation', 'os', ['QEMU', 'RustcValidation', 'riscv.wasm'], ['QEMU', 'RustcValidation', 'riscv.wasm'],
    'Differential execution validating that Lean-proved RV64GC ROM binaries produce byte-identical UART0 output, CSR state, and traps across QEMU, `rustc` binaries, and browser `riscv.wasm`.',
    'Cross-checks our verified OS images on multiple independent RISC-V emulators so the mathematical model matches real execution byte for byte.',
    [{ label: 'RustcValidation', target: 'PhysProofOS.RustcValidation', repo: 'system' }, { label: 'physproof-riscv', target: 'crates/physproof-riscv/src/lib.rs', repo: 'live' }],
    [],
    { label: 'OPEN #OS', view: 'riscv' }),
  G('gpr-scrub', 'GPR Scratch Scrubbing & Domain Isolation', 'os', ['GPR scrub', 't1 scratch', 't3 GPR'], ['GPR scrub', 'scratch scrub', 'Domain A'],
    'Security invariant verified in Stage-2/Stage-3 microkernel proofs requiring all temporary registers (`t0`–`t6`) touched during privileged cryptographic work to be zeroed before switching back to U-mode.',
    'Erases every temporary scratchpad register inside the CPU before returning to user code so leftover secret bits cannot leak across processes.',
    [{ label: 'Microkernel', target: 'PhysProofOS.Microkernel', repo: 'system' }, { label: 'Stage3Sv39Ipc', target: 'PhysProofOS.Stage3Sv39Ipc', repo: 'system' }]),

  // ==================== 6. VERIFIED SILICON RTL & PHYSICAL LAYOUT (L0–L2) ====================
  G('physproof-soc', 'PhysProof-SoC & RtlIr (Verilog-2005)', 'silicon', ['RtlIr', 'SocCore', 'Verilog-2005', 'RefinementProof'], ['PhysProof-SoC', 'RtlIr', 'Verilog-2005', 'RefinementProof', 'SocCore'],
    'Formally verified RV64IMW + Sv39 + 8-PMP + `custom-0` processor core specified in zero-Mathlib Lean 4 (`PhysProofSoC`), lowered deterministically to synthesizable Verilog-2005 (`rtl/physproof_soc.v`), and proved to refine `PhysProofISA`.',
    'A complete open-source microchip design whose circuit blueprints are generated directly from mathematically verified Lean 4 theorems.',
    [{ label: 'RefinementProof', target: 'PhysProofSoC.RefinementProof', repo: 'system' }, { label: 'physproof_soc.v', target: 'silicon/rtl/physproof_soc.v', repo: 'system' }],
    [{ label: 'SoC Blueprint', repo: 'system', path: 'docs/blueprints/2026-12-05_physproof_soc_blueprint.md' }],
    { label: 'OPEN #SOC', view: 'soc' }),
  G('cmos0', 'Cmos0 (Pure-CIC Static CMOS Discipline)', 'silicon', ['Cmos0', 'CmosBridge', 'CmosMutants0'], ['Cmos0', 'CmosBridge', 'CmosMutants0', 'static CMOS'],
    'Zero-axiom Tier-0 (`CIC₀`) transistor-level static CMOS switching network model connecting physical PMOS/NMOS pull-up/pull-down duality to boolean logic gates in `#lab/silicon`.',
    'Models real silicon transistors as pull-up and pull-down switches inside pure zero-axiom logic so digital gates rest on physical circuit laws.',
    [{ label: 'Cmos0', target: 'PhysProofSoC.Cmos0', repo: 'system' }, { label: 'CmosBridge', target: 'PhysProofSoC.CmosBridge', repo: 'system' }],
    [{ label: 'CNL-20261214-7FEF', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' }],
    { label: 'OPEN #LAB/SILICON', view: 'lab', subTab: 'silicon' }),
  G('vault-ce', 'Vault CE Hardware Firewall & W^X', 'silicon', ['Vault CE', 'W^X', 'Chip Enable'], ['Vault CE', 'W^X', 'VaultCe'],
    'Hardware-enforced Chip-Enable (`CE`) gating on the secret key SRAM preventing U-mode loads, unmasked bus reads, or data-page execution (`W^X`) from ever electrically activating the Vault.',
    'A physical wire-level lock that literally cuts the activation signal to secret memory whenever untrusted code tries to touch it.',
    [{ label: 'SocCore', target: 'PhysProofSoC.SocCore', repo: 'system' }],
    [],
    { label: 'OPEN #SOC', view: 'soc' }),
  G('hw-mutants', 'Adversarial Hardware Mutants (11/11 Killed)', 'silicon', ['HW mutants', 'Mutant01', 'mutation audit'], ['HW mutants', 'hardware mutants', 'mutants killed', 'mutant'],
    'Eleven deliberate security backdoors injected into the RTL model (dropped PMP lock latches, Vault CE leaks, broken P61 folds, early-exit multiplier leaks)—every single mutant must be rejected by Lean’s kernel in CI.',
    'Eleven intentional "red-team" microchip bugs tested on every build to prove our theorems actually catch real hardware vulnerabilities instead of passing vacuously.',
    [{ label: 'Mutant01', target: 'PhysProofSoC.Mutants.Mutant01_DropPmpLockLatch', repo: 'system' }, { label: 'CmosMutants0', target: 'PhysProofSoC.CmosMutants0', repo: 'system' }],
    [],
    { label: 'OPEN #SOC', view: 'soc' }),
  G('yosys-lec', 'Yosys LEC, Verilator & Lattice ECP5', 'silicon', ['Yosys', 'Verilator', 'ECP5', 'SAT equivalence'], ['Yosys', 'Verilator', 'ECP5', 'equiv=pass'],
    'Open-source EDA verification flow: Verilator cycle simulation, Yosys SAT-based Logic Equivalence Checking (`equiv`) confirming synthesized netlists match emitted Verilog, and Lattice ECP5 FPGA PPA Pareto synthesis.',
    'Independent open-source hardware tools that simulate the emitted chip wire-by-wire and mathematically verify the synthesized circuit gates match the source.',
    [{ label: 'physproof_soc.v', target: 'silicon/rtl/physproof_soc.v', repo: 'system' }],
    [],
    { label: 'OPEN #SOC', view: 'soc' }),
  G('sky130a-gdsii', 'SKY130A OpenPDK, LibreLane GDSII, DRC & LVS', 'silicon', ['SKY130A', 'LibreLane', 'GDSII', 'DRC', 'LVS'], ['SKY130A', 'SKY130', 'LibreLane', 'GDSII', 'DRC', 'LVS'],
    'SkyWater 130nm open-source foundry process design kit placed and routed via LibreLane into a real manufacturable `185.5 × 196.2 μm`, `5,692`-cell GDSII photomask layout passing 0 Design Rule Check (DRC) and 0 Layout-vs-Schematic (LVS) errors.',
    'The physical microchip blueprint ready for a real 130-nanometer silicon factory—verified to have zero wire-spacing violations (DRC) and an exact match to the circuit schematic (LVS).',
    [{ label: 'sky130_guard.json', target: 'silicon/eda/sky130_guard.json', repo: 'system' }],
    [{ label: 'SoC Blueprint', repo: 'system', path: 'docs/blueprints/2026-12-05_physproof_soc_blueprint.md' }],
    { label: 'OPEN #SOC DIE', view: 'soc' }),
  G('soc-wasm', 'soc.wasm (4-Phase Cycle-Accurate RTL Digital Twin)', 'silicon', ['soc.wasm', 'crates/soc-wasm'], ['soc.wasm', 'soc-wasm'],
    'Zero-`.bss` `#![no_std]` Rust WebAssembly digital twin of `PhysProof-SoC` (`fetch → decode → exec → wb`) driving the 9-track 240Hz Logic Analyzer and Vault attack simulator in `#soc`.',
    'A tick-by-tick virtual oscilloscope of the microchip running inside your browser tab at 240 frames per second.',
    [{ label: 'soc-wasm lib.rs', target: 'silicon/crates/soc-wasm/src/lib.rs', repo: 'system' }],
    [],
    { label: 'OPEN #SOC', view: 'soc' }),

  // ==================== 7. OBSERVATORY, WASM CORES & AGENT INTEROP ====================
  G('ppl3-binary', 'PPL3 / PPLG v3 / PPLS Packed Binaries', 'observatory', ['PPL3', 'PPLG', 'PPLS', 'physproof.bin', 'graph.bin'], ['PPL3', 'PPLG', 'PPLS', 'physproof.bin', 'graph.bin'],
    'Zero-copy 32-byte-aligned binary telemetry formats validated ahead-of-time in `edge.wasm` with IEEE CRC32 checksums: `PPL3` (module index), `PPLG v3` (WebGPU CSR dependency DAG + E/B flags), and `PPLS` (5,692 SKY130A silicon cells).',
    'Ultra-compact custom binary files letting the browser load thousands of math modules, edges, and microchip cells in under 20 milliseconds with zero JSON parsing lag.',
    [{ label: 'physproof-wasm', target: 'crates/physproof-wasm/src/lib.rs', repo: 'live' }, { label: 'physproof-edge', target: 'crates/physproof-edge/src/lib.rs', repo: 'live' }]),
  G('simd128-radix', 'SIMD128 & O(n) LSD Radix Sort', 'observatory', ['SIMD128', 'LSD Radix', 'physproof.wasm', 'log.wasm'], ['SIMD128', 'log.wasm', 'physproof.wasm', 'tips.wasm'],
    '128-bit WebAssembly vector instructions (`u8x16_eq`, `f32x4`) paired with zero-entropy-skipping LSD radix sorting across our 10 `#![no_std]` Rust Wasm cores for sub-100μs search and 240Hz rendering.',
    'Hardware-accelerated browser math instructions that check 16 characters or 4 coordinates in a single CPU tick so filtering feels instantaneous.',
    [{ label: 'physproof-wasm', target: 'crates/physproof-wasm/src/lib.rs', repo: 'live' }, { label: 'physproof-log', target: 'crates/physproof-log/src/lib.rs', repo: 'live' }]),
  G('forever-log', 'Forever Append-Only Log (DO SQLite + R2 CRC32)', 'observatory', ['LiveTraceRoom', 'TelemetryHub', 'NDJSON', 'R2 chunks'], ['LiveTraceRoom', 'TelemetryHub', 'forever log', 'append-only', 'CRC32'],
    'Cloudflare Durable Object SQLite + immutable CRC32-verified R2 NDJSON archive storing every live proof trace, Colab compile rig sample, and telemetry event from event `#1` with zero ring-buffer deletion or text truncation.',
    'A permanent flight-data recorder for the entire project—every compiler line and proof step since day one stays archived and downloadable forever.',
    [{ label: 'live_trace_room.ts', target: 'src/live_trace_room.ts', repo: 'live' }],
    [{ label: 'Benchmark Dossier', repo: 'live', path: 'docs/research/2026-12-04_bare_metal_benchmark_dossier.md' }]),
  G('remote-mcp', 'Read-Only Remote MCP & WebMCP', 'observatory', ['MCP', 'WebMCP', 'llms-full.txt', 'TDMRep'], ['Remote MCP', 'WebMCP', 'llms-full.txt', 'TDMRep', 'Content-Signal'],
    'Zero-auth, strictly read-only Streamable HTTP Model Context Protocol server (`https://mcp.physproof.thisness.us/`) exposing 10 structured verification tools, open CORS, `ai-train=yes`, and `TDM-Reservation: 0` so AI agents can directly audit raw proofs.',
    'A dedicated read-only API plug letting any AI research assistant inspect theorems, live logs, and raw Lean source code directly without scraping.',
    [{ label: 'agent_interop.ts', target: 'src/agent_interop.ts', repo: 'live' }],
    [{ label: 'Observatory README', repo: 'live', path: 'README.md' }]),
  G('colab-rig', 'Colab High-RAM Profiled Build Rig (CU Telemetry)', 'observatory', ['Colab', 'CU', 'colab_profiled_build.py'], ['Colab Rig', 'Colab build', 'cpu-highram'],
    'Automated Google Colab High-RAM Lean 4 compilation harness streaming 500ms CPU/RAM/I/O vitals, per-module `elab`/`kernel` timings, `#print axioms` audits, and Compute Unit (CU) spend directly into `#live` and `#telemetry`.',
    'Cloud compilation engines that build thousands of Lean files in parallel while broadcasting live hardware gauges and exact proof timings to the observatory.',
    [{ label: 'colab_profiled_build.py', target: 'scripts/colab_profiled_build.py', repo: 'live' }],
    [],
    { label: 'OPEN #TELEMETRY', view: 'telemetry' }),
  G('map-elites-attest', 'MAP-Elites & Ed25519 Attestation (PPLE v1)', 'observatory', ['MAP-Elites', 'Ed25519', 'physproof-forge'], ['MAP-Elites', 'Ed25519', 'physproof-forge'],
    'Quality-diversity search in `physproof-forge` exploring candidate certificates across niches, publishing cryptographically Ed25519-signed `PPLE v1` shards into `#engine` while quarantining unproved trials from kernel proofs.',
    'An evolutionary exploration workbench that searches for promising physics/control certificates and signs every run cryptographically before sending it to the observatory.',
    [{ label: 'engine_attest.mjs', target: 'scripts/engine_attest.mjs', repo: 'live' }],
    [{ label: 'PPLE_V1_SPEC.md', repo: 'live', path: 'docs/PPLE_V1_SPEC.md' }],
    { label: 'OPEN #ENGINE', view: 'engine' }),
  G('webgpu-dag', 'WebGPU WGSL Subgroups & 240Hz Canvas2D Parity', 'observatory', ['WebGPU', 'WGSL', 'subgroups', 'CSR'], ['WebGPU', 'WGSL', 'CSR'],
    'GPU-accelerated graph engine in `#graph` combining `graph.wasm` Compressed Sparse Row (CSR) topology with WGSL compute particles (`enable subgroups;`) and automatic Canvas2D parity fallback.',
    'Uses your graphics card to draw and animate the entire web of mathematical imports smoothly at up to 240 frames per second.',
    [{ label: 'physproof-graph', target: 'crates/physproof-graph/src/lib.rs', repo: 'live' }],
    [],
    { label: 'OPEN #GRAPH', view: 'graph' }),
  G('csp-cold-boot', 'Strict CSP & <20ms Single-URL Cold Boot', 'observatory', ['strict CSP', 'connect-src', '103 Early Hints'], ['strict CSP', 'cold boot', 'Early Hints'],
    'Zero-framework single-URL architecture inlining `physproof.wasm` on `GET /` with `script-src \'self\' \'wasm-unsafe-eval\'`, `style-src \'self\'`, `connect-src \'self\'`, and strictly lazy-loaded heavy drawers.',
    'Security and speed discipline that blocks injected scripts while loading the initial observatory in under 20 milliseconds with zero React or bundler overhead.',
    [{ label: 'worker.ts', target: 'src/worker.ts', repo: 'live' }],
    [{ label: 'Benchmark Dossier', repo: 'live', path: 'docs/research/2026-12-04_bare_metal_benchmark_dossier.md' }]),
  G('piso-audit', 'piso-audit & Statement-Fidelity CLI', 'observatory', ['piso-audit', 'PisoAuditCli'], ['piso-audit', 'PisoAuditCli'],
    'Compiled Lean 4 executable in `PhysProof` (`lake exe piso-audit`) auditing axiom closures, purity invariants, and exported `nanoda_lib` receipts from the command line.',
    'A built-in Lean audit command that mechanically inspects proof purity and axiom usage across the library.',
    [{ label: 'PisoAuditCli', target: 'PhysProof.Foundations.Metatheory.PisoAuditCli', repo: 'physproof' }]),
  G('silicon-scope-ledger', 'SiliconScopeLedger (L2 Hardware Scope Audit)', 'silicon', ['SiliconScopeLedger'], ['SiliconScopeLedger'],
    'Compile-time Lean ledger inside `physproof-system/silicon` documenting exact verification boundaries for every RTL block, SKY130A cell claim, and physical TCB boundary (`SOC-008`).',
    'The hardware counterpart to HeadlineScopeLedger: lists exactly what is mathematically proved about the chip versus what belongs to physical silicon physics.',
    [{ label: 'SiliconScopeLedger', target: 'PhysProofSoC.SiliconScopeLedger', repo: 'system' }],
    [{ label: 'system TRUST.md', repo: 'system', path: 'TRUST.md' }],
    { label: 'OPEN #SOC', view: 'soc' }),
  G('custom0-lowering', 'Custom-0 Lowering & BootVerification (L2↔L4)', 'silicon', ['Custom0Lowering', 'BootVerification', 'EmitMain'], ['Custom0Lowering', 'BootVerification', 'EmitMain'],
    'Cross-layer integration proofs in `physproof-system/integration` connecting `PhysProofOS` microkernel ROMs down to `PhysProofSoC` RTL hardware execution and deterministic Verilog emission.',
    'The mathematical glue proving that our verified operating system instructions run faithfully on our verified silicon processor.',
    [{ label: 'BootVerification', target: 'PhysProofSystem.BootVerification', repo: 'system' }, { label: 'EmitMain', target: 'PhysProofSystem.EmitMain', repo: 'system' }],
    [],
    { label: 'OPEN #SOC', view: 'soc' }),
];

const ENTRY_BY_ID = new Map();
const ENTRY_BY_ALIAS = new Map();
for (const e of GLOSSARY_ENTRIES) {
  ENTRY_BY_ID.set(e.id.toLowerCase(), e);
  ENTRY_BY_ALIAS.set(e.term.toLowerCase(), e);
  for (const a of e.aliases || []) ENTRY_BY_ALIAS.set(String(a).toLowerCase(), e);
  for (const m of e.match || []) ENTRY_BY_ALIAS.set(String(m).toLowerCase(), e);
}

export function getGlossaryEntry(key) {
  const k = String(key || '').trim().toLowerCase().replace(/^#?glossary\/?/, '');
  if (!k) return null;
  if (ENTRY_BY_ID.has(k)) return ENTRY_BY_ID.get(k);
  if (ENTRY_BY_ALIAS.has(k)) return ENTRY_BY_ALIAS.get(k);
  const slug = k.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (ENTRY_BY_ID.has(slug)) return ENTRY_BY_ID.get(slug);
  return GLOSSARY_ENTRIES.find((e) => e.term.toLowerCase().includes(k) || e.aliases.some((a) => a.toLowerCase().includes(k))) || null;
}

export function searchGlossary(query = '', cat = 'all') {
  const q = String(query || '').trim().toLowerCase();
  const c = String(cat || 'all').trim().toLowerCase();
  const out = [];
  for (const e of GLOSSARY_ENTRIES) {
    if (c && c !== 'all' && e.cat !== c) continue;
    if (!q) {
      out.push(e);
      continue;
    }
    const hay = `${e.id} ${e.term} ${(e.aliases || []).join(' ')} ${e.tech} ${e.intuition}`.toLowerCase();
    if (hay.includes(q)) out.push(e);
  }
  return out;
}

// Precompiled single-pass terminology matcher for inline live-feed linking (longest match first, zero false positives)
let compiledMatcher = null;
const CASE_SENSITIVE_SHORT = new Set([
  'PMP', 'DRC', 'LVS', 'CSR', 'PPL3', 'PPLG', 'PPLS', 'MCP', 'CHSH', 'LEE', 'GUE',
  'PEF', 'WARL', 'ASID', 'TOR', 'PTE', 'ECALL', 'UART0', 'GDSII', 'CIC', 'DPP', 'SLOCC',
  'BBP', 'Qq', 'E3.5', 'E4', 'B3', 'W^X', '!ND',
]);

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getCompiledMatcher() {
  if (compiledMatcher) return compiledMatcher;
  const pairs = [];
  const seen = new Set();
  for (const e of GLOSSARY_ENTRIES) {
    for (const pat of e.match || []) {
      const p = String(pat || '').trim();
      if (!p || p.length < 2) continue;
      const key = CASE_SENSITIVE_SHORT.has(p) ? `CS:${p}` : `CI:${p.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      pairs.push({ pat: p, entry: e, cs: CASE_SENSITIVE_SHORT.has(p) });
    }
  }
  pairs.sort((a, b) => b.pat.length - a.pat.length);
  const byCs = new Map();
  const byCi = new Map();
  const alts = [];
  for (const it of pairs) {
    if (it.cs) byCs.set(it.pat, it.entry);
    else byCi.set(it.pat.toLowerCase(), it.entry);
    const startWord = /^[A-Za-z0-9_]/.test(it.pat);
    const endWord = /[A-Za-z0-9_]$/.test(it.pat);
    alts.push(`${startWord ? '(?<![A-Za-z0-9_./-])' : ''}${escapeRe(it.pat)}${endWord ? '(?![A-Za-z0-9_/-])' : ''}`);
  }
  compiledMatcher = {
    re: new RegExp(alts.join('|'), 'gi'),
    byCs,
    byCi,
  };
  return compiledMatcher;
}

/**
 * Find non-overlapping glossary term occurrences in plain text (safe for live-feed inline linking).
 * Returns [{ start, end, text, entry }].
 */
export function matchGlossaryTermsInText(text, maxMatches = 8) {
  const s = String(text || '');
  if (s.length < 2) return [];
  const { re, byCs, byCi } = getCompiledMatcher();
  re.lastIndex = 0;
  const hits = [];
  const seenIds = new Set();
  let m;
  while ((m = re.exec(s)) !== null) {
    const tok = m[0];
    let entry = byCs.get(tok) || null;
    if (!entry) {
      if (CASE_SENSITIVE_SHORT.has(tok.toUpperCase()) && !byCi.has(tok.toLowerCase())) continue;
      entry = byCi.get(tok.toLowerCase()) || null;
    }
    if (!entry) continue;
    // Link first occurrence of each distinct concept per text span to avoid visual clutter
    if (seenIds.has(entry.id)) continue;
    seenIds.add(entry.id);
    hits.push({ start: m.index, end: m.index + tok.length, text: tok, entry });
    if (hits.length >= maxMatches) break;
  }
  return hits;
}

export function renderGlossaryDrawer(container, opts = {}) {
  const {
    initialTerm = '',
    initialQuery = '',
    initialCat = 'all',
    onOpenSource = null,
    onOpenDoc = null,
    onJumpView = null,
    onCountChange = null,
  } = opts;

  let activeCat = initialCat || 'all';
  let query = initialQuery || '';
  const targetEntry = initialTerm ? getGlossaryEntry(initialTerm) : null;
  if (targetEntry && activeCat !== 'all' && targetEntry.cat !== activeCat) activeCat = 'all';

  const root = document.createElement('div');
  root.className = 'lv-gloss';

  const topBar = document.createElement('div');
  topBar.className = 'lv-gloss-cats';
  topBar.setAttribute('role', 'tablist');
  topBar.setAttribute('aria-label', 'Glossary categories');

  const catBtns = new Map();
  const listEl = document.createElement('div');
  listEl.className = 'lv-gloss-list';

  function renderCards(scrollToId = '') {
    const items = searchGlossary(query, activeCat);
    onCountChange?.(items.length, GLOSSARY_ENTRIES.length);
    const frag = document.createDocumentFragment();
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'lv-gloss-empty';
      empty.textContent = `No glossary entries matching "${query}" in ${CAT_LABEL[activeCat] || 'ALL'}.`;
      frag.appendChild(empty);
      listEl.replaceChildren(frag);
      return;
    }
    for (const e of items) {
      const card = document.createElement('article');
      card.className = `lv-gloss-card${scrollToId && e.id === scrollToId ? ' is-target' : ''}`;
      card.dataset.glossaryId = e.id;
      card.dataset.slug = e.id;

      const hdr = document.createElement('div');
      hdr.className = 'lv-gloss-card-hdr';
      const title = document.createElement('h3');
      title.className = 'lv-gloss-term';
      title.textContent = e.term;
      const catBadge = document.createElement('span');
      catBadge.className = `lv-gloss-cat cat-${e.cat}`;
      catBadge.textContent = CAT_LABEL[e.cat] || e.cat.toUpperCase();
      hdr.append(title, catBadge);
      card.appendChild(hdr);

      if (e.aliases?.length) {
        const al = document.createElement('div');
        al.className = 'lv-gloss-aliases';
        al.textContent = `Also: ${e.aliases.join(' · ')}`;
        card.appendChild(al);
      }

      const techP = document.createElement('p');
      techP.className = 'lv-gloss-tech';
      techP.textContent = e.tech;
      card.appendChild(techP);

      const intP = document.createElement('p');
      intP.className = 'lv-gloss-int';
      intP.textContent = e.intuition;
      card.appendChild(intP);

      if (e.sources?.length || e.docs?.length || e.view) {
        const links = document.createElement('div');
        links.className = 'lv-gloss-links';
        for (const s of e.sources || []) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lv-gloss-chip is-src';
          b.textContent = `⊢ ${s.label}`;
          b.title = `Open ${s.target} in Source Viewer`;
          b.addEventListener('click', () =>
            onOpenSource?.(s.target, {
              repo: s.repo || '',
              relPath: s.relPath || '',
              pushHistory: true,
            })
          );
          links.appendChild(b);
        }
        for (const d of e.docs || []) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lv-gloss-chip is-doc';
          b.textContent = `§ ${d.label}`;
          b.title = `Open ${d.path} in Markdown Viewer`;
          b.addEventListener('click', () =>
            onOpenDoc?.(d.path, {
              kind: 'md',
              repo: d.repo || 'physproof',
              relPath: d.path,
              sha: 'main',
              pushHistory: true,
            })
          );
          links.appendChild(b);
        }
        if (e.view) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'lv-gloss-chip is-view';
          b.textContent = `${e.view.label} ↗`;
          b.addEventListener('click', () => onJumpView?.(e.view.view, e.view.subTab || null));
          links.appendChild(b);
        }
        card.appendChild(links);
      }

      frag.appendChild(card);
    }
    listEl.replaceChildren(frag);

    if (scrollToId) {
      const hit = listEl.querySelector(`[data-glossary-id="${scrollToId}"]`);
      if (hit) {
        requestAnimationFrame(() => hit.scrollIntoView({ block: 'center', behavior: 'instant' }));
      }
    }
  }

  for (const cat of GLOSSARY_CATEGORIES) {
    const cnt = cat.id === 'all' ? GLOSSARY_ENTRIES.length : GLOSSARY_ENTRIES.filter((x) => x.cat === cat.id).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lv-lint-chip${cat.id === activeCat ? ' is-info' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', cat.id === activeCat ? 'true' : 'false');
    btn.textContent = `${cat.label} (${cnt})`;
    btn.addEventListener('click', () => {
      activeCat = cat.id;
      for (const [cid, cb] of catBtns.entries()) {
        const on = cid === activeCat;
        cb.classList.toggle('is-info', on);
        cb.setAttribute('aria-selected', on ? 'true' : 'false');
      }
      renderCards();
    });
    catBtns.set(cat.id, btn);
    topBar.appendChild(btn);
  }

  root.append(topBar, listEl);
  container.replaceChildren(root);
  renderCards(targetEntry?.id || '');

  return {
    setQuery(nextQ) {
      query = String(nextQ || '');
      renderCards();
    },
    jumpToTerm(slug) {
      const hit = getGlossaryEntry(slug);
      if (!hit) return false;
      if (activeCat !== 'all' && hit.cat !== activeCat) {
        activeCat = 'all';
        for (const [cid, cb] of catBtns.entries()) {
          cb.classList.toggle('is-info', cid === 'all');
          cb.setAttribute('aria-selected', cid === 'all' ? 'true' : 'false');
        }
      }
      if (query) query = '';
      renderCards(hit.id);
      return true;
    },
  };
}
