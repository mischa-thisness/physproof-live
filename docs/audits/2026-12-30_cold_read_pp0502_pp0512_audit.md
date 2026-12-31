# Verified Cold-Read Audit: Public Pages `PP-0502`–`PP-0512`

- **Verifier:** `r6-verify-cold` (a Gemini session)
- **Date (UTC):** `2026-12-30`
- **Audited Read-Only Commits (Baseline Snapshot):**
  - `physproof-live`: `20513b8f` (`v0.19.144`)
  - `PhysProof`: `0605b0cd1`
- **Inputs Audited & Synthesized:** Draft reports `cold-read-pp0502-0507.md` (`cold-read-a`) and `cold-read-pp0508-0512.md` (`cold-read-b`). Every cited quote, line number, Lean theorem signature, unfolded definition, bibliography key, and replacement length limit was re-checked directly against `20513b8f` and `0605b0cd1`.
- **Hard Length & Policy Gates Verified for Every Drop-In Replacement:**
  - `TagRegistry.lean` label: `<= 24` chars (`check_lean_hygiene.py:730`)
  - `HeadlineScopeLedger.lean`: `grade <= 60`, `source <= 200`, `not_verified <= 160` (`check_lean_hygiene.py:729`)
  - Lean 1-line module header `/-! ... -/`: `<= 240` chars, title `<= 12` words (`check_lean_hygiene.py:792,804`)
  - `public/dossier_visuals.js`: `title <= 115`, `caption <= 175` (`tests/burst_l05_dossier.test.mjs:192-193`)
  - `chronicle/milestones.json`: `feed.title <= 110` (must end with `.`, `?`, or `!`), `feed.text <= 260` (`scripts/chronicle_build.py:307`, `tests/live_stories.test.mjs:33-34`)
  - **Charter Section 7 Forbidden Phrases:** **0** occurrences in the audited pages and **0** in all proposed drop-in replacements.

---

## Post-Audit Resolution Status (2026-12-30)

This report preserves the complete, mechanically verified cold-read audit snapshot of `PP-0502`–`PP-0512` at **`physproof-live` `20513b8f` (`v0.19.144`)** against **`PhysProof` `0605b0cd1`**. Subsequent corrective releases on `physproof-live main` have already resolved the majority of high-severity site findings:

- **`v0.19.145` (`7b87a714`, 17 files):** Corrected the missing `1/2` factor in `PP-0508`'s `informal_claim`, replaced the unrecorded `Wald (1984)` citation on Diagram `345` (`PP-0506`), corrected the contradicted `"NO ... bound on σ"` line on Diagram `344` (`PP-0505`), fixed false diagram statements on Diagrams `343`, `347`, and `351`, narrowed overclaiming prose across `PP-0504`–`PP-0512` dossiers and plain texts, and noted the corrections in three journal entries.
- **`v0.19.148` (`978e39ba`, 17 files incl. `public/journal.css`):** Restored `19` missing theorem hypotheses across `PP-0502`–`PP-0512` (including `PP-0502` and `PP-0509` dossier, plain-text, chain-map, and Diagram `341`/`344` updates), narrowed `6` further sentences, tightened `2` titles, and noted the corrections in `2` journal entries.
- **Still open as of `v0.19.148` (`6c9884bb`):**
  - The remaining `38` of the `57` Should-Fix precision items in `physproof-live` (not yet re-checked line by line against `978e39ba`).
  - All `PhysProof`-side Lean source text fixes: the inaccurate `"L10 assumed"` 1-line module headers in `Extremal5DEinsteinMaxwell.lean` (`PP-0503`) and `ThreeCharge5DSupergravity.lean` (`PP-0508`), the `TagRegistry.lean` label `"All three-layer orders"` for `PP-0511`, and the `HeadlineScopeLedger.lean` wording updates for `PP-0507`, `PP-0508`, `PP-0509`, and `PP-0510`.

- **Fixed in the library on 30 December 2026 (`PhysProof` `e2c335b2`, site version 0.19.149):** the two module headers of `PP-0503` and `PP-0508` and the label of `PP-0511`. (Corrected later the same day: this note also named the ledger entry of `PP-0507`. Only its `not_verified` text had changed then, not the `grade` line that this report criticises.)
- **Fixed in site version 0.19.151 and the library commit it goes with:** the `grade` line of `PP-0507`, with the wording suggested here. All 57 Should-Fix items were gone through again, and those still open were compared with the Lean statements and corrected in the module headers, the ledger, the label of `PP-0512`, the pages, the map, the pictures and the journal. Texts for readers without physics name the missing conditions in plain words instead of the formulas suggested here. Two kinds of suggestions were not taken over: cards that already stand in the live feed can't be changed, and texts on their pages were not made longer where another field of the same page states the condition.

---

## Executive Summary Table (`20513b8f` / `0605b0cd1`)

| Tag | Module (Diagram) | (A) Must-Fix: False / Contradicts Lean | (A) Must-Fix: Overclaim | **(A) Total Must-Fix** | **(B) Total Should-Fix** | Top Catch |
|---|---|---:|---:|---:|---:|---|
| `PP-0502` | `ManyQubitsConnectedGraph` (`341`) | 0 | 4 | **4** | **6** | Drops closure, per-part mirroring, 3-ball, local turns & affine `[0,1]` questions across `plain_thesis`, `physical_picture`, `plain/foundations.json`, `milestones.json:L527` |
| `PP-0503` | `Extremal5DEinsteinMaxwell` (`342`) | 1 | 1 | **2** | **5** | Lean header L8 falsely states `"L10 assumed"` (`[]` custom axioms) & drops `iff 2κq²=3`; `milestones.json:L527` drops required `2κq²=3` strength |
| `PP-0504` | `TwoCoherentWaveRelativeEntropy` (`343`) | 2 | 2 | **4** | **6** | SVG 343 L31 (`SL > 0` false when `f₂=f₁`), L119 (`c ≠ 1` false when `T(f₁)=0`); `key_equation_ascii` L86 writes `A''` instead of `areaAccel` |
| `PP-0505` | `NonBoxSurfaceFactor` (`344`) | 2 | 4 | **6** | **4** | SVG 344 L92 (`"NO ... bound on σ"` contradicted by `σ ≤ 8S₀/ε²`), L85 (`"EVERY ... right prism"` vs right triangular prisms); `NullInsensitive` dropped on 3 public texts |
| `PP-0506` | `ConvergentAreaObstruction` (`345`) | 1 | 2 | **3** | **5** | SVG 345 L84 cites `Wald (1984)` (not in `references.bib`) & omits `DorauMuch2026`; `plain/physics.json:L93` & `dossier_visuals.js:L2786-2787` / SVG L4 drop `T₀₀ > 0` |
| `PP-0507` | `RoundBodySurfaceFactor` (`346`) | 1 | 1 | **2** | **6** | `dossier_visuals.js:L2795` drops all 4 base `PP-0505` hypotheses; `HeadlineScopeLedger:L3114` (`"larger convex bodies hold more"`) conflates `⊆`+`≤` with volume+strict |
| `PP-0508` | `ThreeCharge5DSupergravity` (`347`) | 3 | 2 | **5** | **5** | Missing `1/2` factor in `informal_claim` L122; SVG 347 L7 `"2 constrained scalars"` (3 constrained = 2 unconstrained); Lean header L6 falsely states `"L10 assumed"` & drops `iff 2κqᵢ²=1`; `"electric fields alone"` overgeneralizes radial static no-go |
| `PP-0509` | `PoissonSprinklingGeometryRecovery` (`348`) | 0 | 2 | **2** | **5** | `physical_picture` L84 & `plain_thesis` L15 drop conformally flat continuous `Ω>0`, finite volume, Poisson `ρ>0`, and up to isometry |
| `PP-0510` | `MyrheimMeyer4DPoissonConsistency` (`349`) | 2 | 1 | **3** | **5** | `plain/foundations.json:L262` (`goal`) says `"count"` instead of `"share"`; SVG 349 L125 omits `ε > 0`; `physical_picture` L84 says `"a region of spacetime"` instead of flat diamonds |
| `PP-0511` | `FullThreeLayerOscillatingSum4D` (`350`) | 3 | 3 | **6** | **3** | `TagRegistry:L5432` `"All three-layer orders"` vs `"Full three-layer orders"`; `milestones.json:L111,L183` & `plain/foundations.json:L260` drop `"against their number"` & `"full"`; `physical_picture` L84 drops `|cos(2β/√6)| < 1` |
| `PP-0512` | `FullThreeLayerVsTwoDimBound` (`351`) | 1 | 3 | **4** | **7** | SVG 351 L44 omits `0 ≤ u(n)` & `eventually` (counterexample `u(n) = -1`); `milestones.json:L103`, `plain/foundations.json:L261`, `physical_picture:L84` conflate flat 2D with (4D) spacetime & drop `"full"` |
| **Total** | **11 pages** | **16** | **25** | **41** | **57** | **0 false positives; all line numbers synced to `20513b8f` / `0605b0cd1`** |

---

## 1. `PP-0502` — `PhysProof/Foundations/ItFromBit/ManyQubitsConnectedGraph.lean` (Diagram `341`)

**Verified Lean headline (`ManyQubitsConnectedGraph.lean:2176–2181`):** `closure_ntable_eq_relabeled_nQubitTables_of_connected` takes `n : ℕ`, `R : ReadByNParts n (ball 3) P` (all affine `[0,1]` `Question`s, `joint_prod`, `joint_always`, `part_given`, `parts_suffice`), `hTurns : ∀ i, R.TurnsPart i`, and `hConn : InteractionGraphConnected R` (connected graph of `i ≠ j ∧ R.PairInteracts i j` using reversible `MovesOnlyPair` motions), and concludes `∃ ε : Fin n → Bool, closure (Set.range (relabelY ε R).table) = nQubitTables n`. Exact range / `MState` equivalence (`L2313`, `L2325`) requires the additional hypothesis `hcl : IsClosed (Set.range R.table)`.

### (A) Verified Must-Fix Overclaims & Factual Errors (4)

1. **[Overclaim]** `dossiers/Foundations/ItFromBit/ManyQubitsConnectedGraph.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"Systems whose states form a ball together have the states of qubits, even if not every two interact. It is enough that the interacting pairs link them all, as in a row."`
   - **Lean mismatch:** Claims exact `"have the states of qubits"` without **closure** or **per-part mirroring (`relabelY ε`)**; says `"a ball"` instead of **`3-ball`** (`ball 3`); omits carrying hypotheses (`TurnsPart`, all affine `[0,1]` questions, `parts_suffice`, `part_given`, reversible pair-only motions `MovesOnlyPair`) and uses no `"If ..."` conditional framing.
   - **Drop-in replacement:** `"If n systems each have a 3-ball of states, allow all affine yes-or-no questions, are read by parts with conditional ball states, allow local reversible turns, and have reversible pair interactions linking all parts (e.g., in a row), then after mirroring some parts the closure of their answer tables matches n-qubit states (and matches exactly if the table set is closed)."`

2. **[Overclaim]** `dossiers/Foundations/ItFromBit/ManyQubitsConnectedGraph.json` L83 (`pedagogy.physical_picture`)
   - **Verbatim:** `"Put quantum bits in a row and let each one touch only its neighbour. The first and the last never meet. Still, the row as a whole obeys quantum theory, because the influence can be handed on from one to the next. Cut the row in two, and this fails: the halves may then share nothing but ordinary chance."`
   - **Lean mismatch:** Calls the assumed 3-ball systems `"quantum bits"` (begging the conclusion) and asserts unconditionally `"Still, the row as a whole obeys quantum theory"`, dropping closure, per-part mirroring, and all carrying hypotheses.
   - **Drop-in replacement:** `"Put 3-ball systems in a row and assume local turns, all affine yes-or-no questions, local tomography, conditional ball states, and reversible neighbour-only interactions. Even though the ends never meet, after mirroring some parts the closure of the answer tables matches n-qubit states. Cut the row in two, and this fails: the halves may share only classical mixtures."`

3. **[Overclaim]** `plain/foundations.json` L205 (`PhysProof.Foundations.ItFromBit.ManyQubitsConnectedGraph.plain`)
   - **Verbatim:** `"Why is nature quantum? An earlier file showed: many systems that each know one bit, with states that form a ball, obey quantum theory together if every two of them can interact. Here far fewer interactions do, as long as they link all systems, as neighbours in a row. The other conditions stay, and systems with more than two levels are missing."`
   - **Lean mismatch:** Asserts `"obey quantum theory together"` without **closure** or **per-part mirroring**, says `"a ball"` instead of `"a 3-ball"`, and hides carrying hypotheses (`TurnsPart`, all affine `[0,1]` questions, `parts_suffice`, `part_given`, reversible pair-only motions) behind `"The other conditions stay"`.
   - **Drop-in replacement:** `"Why is nature quantum? An earlier file proved: if n systems each have a 3-ball of states, allow every affine yes-or-no question, are fixed by part answers with local turns and conditional ball states, and every pair has a reversible interaction, then after mirroring some parts the closure of their tables matches n qubits. Here linked pairs suffice, as in a row (exact if the table set is closed); systems with more than two levels remain open."`

4. **[Overclaim]** `chronicle/milestones.json` L527 (`quantum-bits-in-a-row.summary`)
   - **Verbatim:** `"The first is about its start. Systems that each know one bit, with states that form a ball, obey quantum theory together. Until now the proof needed an interaction between every two of them. Now it is enough that the interactions link them all, as neighbours in a row. If the links leave a gap, a counterexample shows what goes wrong."`
   - **Lean mismatch:** States unconditionally `"Systems that each know one bit, with states that form a ball, obey quantum theory together"` when linked, dropping closure, per-part mirroring, 3-ball dimension, and all carrying hypotheses.
   - **Drop-in replacement:** `"The first is about its start. Under stated conditions — 3-ball state spaces, all affine yes-or-no questions, local tomography, conditional ball states, and local reversible turns — an earlier proof needed reversible interactions between every pair to match n-qubit states up to closure and mirroring some parts. Now linked pairs suffice, as in a row (exact if the table set is closed). If the links leave a gap, a counterexample shows what goes wrong."`

### (B) Verified Missing Hypotheses / Should-Fix (6)

1. `dossiers/Foundations/ItFromBit/ManyQubitsConnectedGraph.json` L16 (`summary.formal_envelope`)
   - **Verbatim:** `"Each system answers yes-or-no questions, and a state of the whole is fixed by the answers of the parts. Each part can be turned on its own. Given answers on the other parts, a part is in a state of its ball."`
   - **Lean mismatch:** Omits finite `n`, 3-ball, that **every** affine `[0,1]` map is an allowed question, connected pair-only reversible interactions, and closure + mirroring (exact `MState` requires `IsClosed (Set.range R.table)`).
   - **Drop-in replacement:** `"Finite n systems each with a 3-ball of states where every affine [0,1] map is an allowed question, states of the whole are fixed by part answers, conditional states lie in the 3-ball, each part has local reversible turns, and pair-only reversible interactions form a connected graph. Equality is up to closure and per-part mirroring (exact MState equivalence if the answer-table set is closed)."`

2. `dossiers/Foundations/ItFromBit/ManyQubitsConnectedGraph.json` L48 (`literature.hypothesis_delta`)
   - **Verbatim:** `"The paper needs one interaction, for systems that are all alike. The file proves that swapping parts then makes every pair interact. Here the systems need not be alike, but the interactions must link all systems."`
   - **Lean mismatch:** `"Here the systems need not be alike"` is misleading: every part still has identical state space `ball 3` (`L2178`); what is dropped is global `PartPermutationSymmetry R` (`L2927`).
   - **Drop-in replacement:** `"The paper assumes one interaction plus part-permutation symmetry; the file proves that permutation symmetry with one pair-only interaction makes every pair interact. Here every part is still a 3-ball, but global permutation symmetry is dropped and replaced by a connected graph of pair-only interactions."`

3. `dossiers/Foundations/ItFromBit/ManyQubitsConnectedGraph.json` L28 (`epistemic_audit.audit_notes`)
   - **Verbatim:** `"If the set of states is closed, it is exact."`
   - **Lean mismatch:** `L2313`/`L2325` assume `IsClosed (Set.range R.table)` (closedness of the set of **answer tables** in `NTable n`; `U` carries no topology), and the table equality is still after `relabelY ε`.
   - **Drop-in replacement:** `"Standard axioms only. The result is up to closure, that is, limits of answer tables are added. If the set of answer tables is closed, the match is exact (still up to mirroring some parts). Three systems of which only two interact are a counterexample to dropping the link."`

4. `dossiers/Foundations/ItFromBit/ManyQubitsConnectedGraph.json` L85 (`pedagogy.key_equation_ascii`)
   - **Verbatim:** `"linked pairs  =>  closure(states of n balls) = states of n qubits, after mirroring some parts"`
   - **Lean mismatch:** Omits `3-balls`, `ReadByNParts`, `TurnsPart`, and reversible pair-only motions on the LHS.
   - **Drop-in replacement:** `"n 3-balls + ReadByNParts (affine [0,1] questions, part_given, parts_suffice) + local turns + linked reversible pair interactions  =>  closure(range (relabelY eps R).table) = nQubitTables n"`

5. `public/dossier_visuals.js` L2754 (`title`) & `public/visuals/341_many_qubits_connected_graph.svg` L4, L68
   - **Verbatim:** `dossier_visuals.js:L2754`: `"Connected interaction graph on n 3-balls yields n-qubit states (closure; exact if closed)"`; SVG L4: `"Connected interaction graph on n 3-balls yields n-qubit states (up to mirrors)"`; SVG L68: `Masanes (2014)`.
   - **Lean mismatch:** `dossier_visuals.js:L2754` drops `"relabeled / up to mirrors"`, SVG L4 drops `"closure"`, and `Masanes2014BlochBall` has 4 authors (`Masanes, Müller, Pérez-García, Augusiak`).
   - **Drop-in replacement:**
     - `dossier_visuals.js:L2754` (`109/115` chars): `"Connected pairs on n 3-balls (local turns & ReadByNParts) match relabeled n-qubits (closure; exact if closed)"`
     - SVG L4 (compact for 960px canvas, or reduce `font-size` to `14.0`): `"Connected pairs on n 3-balls match relabeled n-qubit states (closure; exact if closed)"`
     - SVG L68: `Masanes et al. (2014)`

6. `chronicle/milestones.json` L614 (`quantum-bits-in-a-row.feed.title`) & `public/data/lab-chain.json` L15 (`L01.scope`), L110 (`L01.plain`)
   - **Verbatim (`milestones.json:L614`):** `"Quantum bits need only touch their neighbours. Under stated rules, slanted walls match straight ones."`
   - **Verbatim (`lab-chain.json:L15`):** `"any number of yes-or-no systems, if the states of each form a ball with three directions and the pairs that can interact link all of them"`
   - **Verbatim (`lab-chain.json:L110`):** `"This library has proved that for any number of yes-or-no systems, if the states of each form a ball and the pairs that can interact link all of them."`
   - **Lean mismatch:** `feed.title` L614 puts `"Quantum bits"` first with no `"Under stated rules"` framing and drops closure/mirroring; `L01.scope` and `L01.plain` omit `"finite"`, `"3-ball"` (in `L01.plain`), and `"up to closure and mirroring"` (though `L01.assumes` L50–54 and `L01.gap` L56 on the same card already state local turns, conditional ball states, and mirroring).
   - **Drop-in replacement:**
     - `milestones.json:L614` (`104/110` chars): `"Under stated rules, linked 3-balls match qubits up to limits and mirrors; slanted walls match flat ones."`
     - `lab-chain.json:L15`: `"any finite number of yes-or-no systems (all affine [0,1] questions), if each has a 3-ball of states, local tomography, conditional ball states, local turns, and linked reversible pair interactions (up to closure and mirroring)"`
     - `lab-chain.json:L110` (sentence 3): `"This library has proved that for any finite number of yes-or-no systems, if each has a 3-ball of states and meets the listed rules on questions, local turns, conditional states, and linked reversible pair interactions — up to closure and mirroring some parts."`

---

## 2. `PP-0503` — `PhysProof/Physics/QuantumGravity/Extremal5DEinsteinMaxwell.lean` (Diagram `342`)

**Verified Lean headline (`Extremal5DEinsteinMaxwell.lean:1398–1402`):** `equalCharge_einstein_maxwell_iff` takes `r0 κ q : ℝ`, `hr0 : 0 < r0`, and `hx : x ∈ exteriorChart5D` (`0 < x 1 ∧ sin (x 2) ≠ 0 ∧ sin (x 3) ≠ 0`), and proves `einsteinMatrix5D (equalChargeMetric5D r0 hr0) x = κ • maxwellStressEnergy (equalChargeMetric5D r0 hr0) (electricPotential5D q r0) x ↔ 2 * κ * q ^ 2 = 3`. Uses standard Lean axioms only (`[]` custom axioms — does **not** import or assume `L10`).

### (A) Verified Must-Fix Overclaims & Factual Errors (2)

1. **[False / Contradicts Lean]** `PhysProof/Physics/QuantumGravity/Extremal5DEinsteinMaxwell.lean` L8 (1-line Lean header) *(upgraded from draft Minor Note #4 to match `PP-0508`)*
   - **Verbatim:** `/-! 5D Equal-Charge Extremal Einstein–Maxwell — Equal-charge \`threeChargeMetric5D\` solves 5D Einstein–Maxwell outside the horizon; equal-charge exterior chart only, no dilaton/H₃ or string derivation, L10 assumed. -/`
   - **Lean mismatch:** Two factual errors: (a) **`"L10 assumed"` is FALSE** — the file uses only standard Lean axioms (`AssertPureKernel`, `axioms := []`) and never assumes `L10` (`ClausiusOnLocalHorizons`); (b) asserts `"solves 5D Einstein–Maxwell outside the horizon"` unconditionally without **`iff 2κq² = 3`** and without naming the hand-chosen radial potential `A₀ = q/H`.
   - **Drop-in replacement (`233/240` chars):** `/-! 5D Equal-Charge Extremal Einstein–Maxwell — Equal-charge \`threeChargeMetric5D\` + hand-chosen \`A₀=q/H\` solves 5D Einstein–Maxwell on exterior chart iff \`2κq²=3\`; equal charges only, no dilaton/H₃, string derivation, or entropy. -/`

2. **[Overclaim]** `chronicle/milestones.json` L527 (`quantum-bits-in-a-row.summary`) *(upgraded from draft Should-Fix #5)*
   - **Verbatim:** `"The fourth looks at the special black hole in five dimensions from an earlier entry. With three equal charges, and with an electric field put in by hand, it solves Einstein’s equation outside its horizon. That was known; here a computer has checked it. It says nothing about why area is entropy."`
   - **Lean mismatch:** Completely omits the required field-strength condition **`2κq² = 3`** (`negative_control_wrong_charge` `L1544` proves Einstein's equation fails at every exterior point whenever `2κq² ≠ 3`), omits the explicit radial potential `A₀ = q/H`, and omits `"away from the angle poles"` (`sin χ ≠ 0, sin θ ≠ 0`).
   - **Drop-in replacement:** `"The fourth looks at the special extremal black hole in five dimensions from an earlier entry. Outside its horizon and away from the angle poles, with three equal positive charges and a hand-chosen radial electric potential, it solves Einstein’s equation exactly if the field strength satisfies 2κq² = 3. That was known; here a computer has checked it. It says nothing about why area is entropy."`

### (B) Verified Missing Hypotheses / Should-Fix (5)

1. `dossiers/Physics/QuantumGravity/Extremal5DEinsteinMaxwell.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"The black hole in five dimensions whose string states were counted solves Einstein’s equation together with an electric field, if its three charges are equal. The strength of the field is then fixed."`
   - **Lean mismatch:** Omits `r₀ > 0`, exterior chart (`r > 0`, away from angle poles), hand-chosen radial potential `A₀ = q/H`, and `"The strength of the field is then fixed"` masks that `2κq² = 3` fixes `q` only up to sign `±` (given `κ > 0`).
   - **Drop-in replacement:** `"For r₀ > 0, outside its horizon and away from the angle poles, the equal-charge 5D extremal black-hole metric solves Einstein’s equation with the hand-chosen radial electric potential A₀ = q/H if and only if 2κq² = 3 (fixing q up to sign once κ > 0 is chosen)."`

2. `dossiers/Physics/QuantumGravity/Extremal5DEinsteinMaxwell.json` L83 (`pedagogy.physical_picture`) & L85 (`pedagogy.key_equation_ascii`)
   - **Verbatim (L83):** `"An earlier file compared a count of string states with the area of a black hole. But is that hole a solution of Einstein’s equation at all? Here it is checked, for equal charges. Space around the hole is filled with an electric field, and the energy of the field bends space in just the way the metric says."`
   - **Verbatim (L85):** `"G_ab = kappa T_ab  <=>  2 kappa q^2 = 3     (outside the horizon)"`
   - **Lean mismatch:** L83 omits exterior-chart restrictions (`r > 0, sin χ ≠ 0, sin θ ≠ 0`), hand-chosen `A₀ = q/H`, and `iff 2κq² = 3`; L85 omits `r₀ > 0`, angle-pole exclusions, and `A₀ = q/H`.
   - **Drop-in replacement:**
     - L83: `"An earlier file compared a count of string states with the area of a 5D extremal black hole. Here it is checked on the exterior chart (r > 0, away from angle poles) for three equal positive charges (r₀ > 0): with the radial potential A₀ = q/H put in by hand, the Einstein–Maxwell equation holds if and only if 2κq² = 3."`
     - L85: `"G_ab = kappa T_ab[A_0 = q/H]  <=>  2 kappa q^2 = 3   (r_0 > 0; r > 0, sin chi != 0, sin theta != 0)"`

3. `plain/physics.json` L613 (`PhysProof.Physics.QuantumGravity.Extremal5DEinsteinMaxwell.plain`)
   - **Verbatim:** `"A famous count of 1996 compares string states with the area of a black hole in five dimensions. This file checks that the black hole is a solution of Einstein’s equation, if its three charges are equal and an electric field of the right strength surrounds it. The field is put in by hand. Nothing is said here about why area is entropy."`
   - **Lean mismatch:** Omits `outside its horizon and away from the angle poles`, `r₀ > 0`, and explicit radial potential `A₀ = q/H` (`2κq² = 3`).
   - **Drop-in replacement:** `"A famous count of 1996 compares string states with the area of an extremal black hole in five dimensions. Outside its horizon and away from the angle poles (for size r₀ > 0), this file checks that the equal-charge metric solves Einstein’s equation with the hand-chosen radial potential A₀ = q/H exactly if 2κq² = 3. Nothing is said here about why area is entropy."`

4. `chronicle/milestones.json` L362 (`round-bodies-and-a-choice-of-coordinates.summary`)
   - **Verbatim:** `"An earlier entry checked that it solves Einstein’s equation if its three charges are equal."`
   - **Lean mismatch:** Omits `"outside its horizon and away from the angle poles"`, `"positive"`, and `"with a hand-chosen radial electric field of the right strength"`.
   - **Drop-in replacement:** `"An earlier entry checked that, outside its horizon and away from the angle poles, it solves Einstein’s equation if its three positive charges are equal and a hand-chosen radial electric field has the right strength."`

5. `public/visuals/342_extremal_5d_einstein_maxwell.svg` L104, `dossiers/Physics/QuantumGravity/Extremal5DEinsteinMaxwell.json` L16/L29, & `PhysProof/Validation/HeadlineScopeLedger.lean` L3085 (`source`)
   - **Verbatim:** SVG L104: `"• Flat limit r₀ → 0: g → flat 5D, R → 0, G → 0, F → 0, TEM→ 0."`; dossier L16: `"The electric field points outward and has a strength q."`; dossier L29: `"fails at every point"`; ledger L3085: `"A known solution that Strominger and Vafa (1996) use: the 5D extremal charged black hole solves Einstein’s equation with an electric field exactly if 2κq² = 3"`.
   - **Lean mismatch:** `equalCharge_flat_limit_tendsto` (`L1614`) proves `Tendsto` for `g, G, F` only (`R = 0` and `T^{EM} = 0` are proved at `r₀ = 0` in `flat_limit_r0_zero` `L1589`); for `q < 0` the radial field points inward (`q = 0` vanishes); `"every point"` is restricted to `exteriorChart5D`; ledger L3085 omits `equal charges`, `exterior chart`, and `A₀ = q/H`.
   - **Drop-in replacement:**
     - SVG L104: `"• Flat limit r₀ → 0: g → flat 5D, G → 0, F → 0 (and at r₀ = 0: R = 0, TEM = 0)."`
     - Dossier L16 (sentence 2): `"The electric potential is purely radial (A₀ = q/H) with real parameter q. It is put in by hand, not derived from strings."`
     - Ledger L3085 (`171/200` chars): `"A known solution used by Strominger and Vafa (1996): the equal-charge 5D extremal metric + hand-chosen A₀=q/H solves Einstein’s equation on the exterior chart iff 2κq² = 3"`

---

## 3. `PP-0504` — `PhysProof/Physics/QFT/FreeField/TwoCoherentWaveRelativeEntropy.lean` (Diagram `343`)

**Verified Lean headline (`TwoCoherentWaveRelativeEntropy.lean:1484–1495`):** `two_coherent_entropy_areaAccel_iff_linearized_einstein_diff` takes `hm : 0 < m`, `hG : 0 < G`, `hh : AdmissiblePerturbation h`, `f₁ f₂ : SchwartzSpace4`, and proves `(∀ g s, deriv (deriv (twoCoherentWedgeArakiEntropy m hm f₁ f₂ g)) s + areaAccel h g s / (4 * G) = 0) ↔ (∀ x a b, linEinstein h a b x = 8πG · T[f₂ - f₁](x, a, b))`. Equivalence with actual first-order area second derivative `A''(s)` is the separate theorem `two_coherent_entropy_convergent_area_iff_linearized_einstein_diff` (`L1504`), requiring `ConvergentAreaPerturbation h`.

### (A) Verified Must-Fix Overclaims & Factual Errors (4)

1. **[False / Contradicts Lean]** `public/visuals/343_two_coherent_wave_relative_entropy.svg` L31
   - **Verbatim:** `"If supp(f₂−f₁) ⊂ WL: SR = 0, SL > 0"`
   - **Lean mismatch:** Strictly false as a general implication: `two_coherent_wedge_diff_supp_left_eq_zero` (`L857–864`) proves only `S_R = 0` and `cutWedgeModularEnergy = 0`. When `f₂ = f₁`, `supp(f₂ − f₁) = ∅ ⊂ W_L` holds yet `S_L = 0`. Strict positivity `S_L > 0` is proved only for the explicit nonzero-on-shell witness in `two_nonzero_cut_waves_opposite_wedge_diff_witness` (`L2577`).
   - **Drop-in replacement:** `"If supp(f₂−f₁) ⊂ WL: SR = 0 (witness: SL > 0)"`

2. **[False / Contradicts Lean]** `public/visuals/343_two_coherent_wave_relative_entropy.svg` L119
   - **Verbatim:** `"• Quadratic stress: T(f₂ − f₁) ≠ T(f₂) − T(f₁) whenever c ≠ 1."`
   - **Lean mismatch:** Strictly false when `T(f₁) = 0`, even for `c ≠ 1` (`0 = 0`). Lean (`naive_metric_diff_balance_discrepancy_scaled`, `L1824–1826`) requires **both** `c ≠ 1` **and** `∃ x₀, classicalWaveStressEnergy m hm f₁ x₀ ≠ 0`.
   - **Drop-in replacement:** `"• Quadratic stress: T(f₂ − f₁) ≠ T(f₂) − T(f₁) if c ≠ 1 & T(f₁) ≠ 0."`

3. **[Overclaim]** `dossiers/Physics/QFT/FreeField/TwoCoherentWaveRelativeEntropy.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"How well two waves can be told apart from one half-space depends only on their difference. If this measure balances with area, the gravity that comes out is that of the difference wave."`
   - **Lean mismatch:** Unguarded `"two waves"` (holds for coherent waves of a free massive scalar field on flat 4D spacetime); omits `m, G > 0`, `AdmissiblePerturbation h`, `1/(4G)` assumed, second null derivatives on every wedge, `areaAccel` vs total area `A''`, and the `↔` biconditional.
   - **Drop-in replacement:** `"For two coherent waves f₁, f₂ of a free massive scalar field on flat 4D spacetime, their wedge Araki relative entropy depends only on f₂ − f₁. For any m, G > 0 and admissible linearized metric perturbation h, the second null derivative S''(s) balances area acceleration over 4G on every wedge if and only if h solves linearized Einstein’s equation for the difference wave f₂ − f₁."`

4. **[Overclaim]** `dossiers/Physics/QFT/FreeField/TwoCoherentWaveRelativeEntropy.json` L86 (`pedagogy.key_equation_ascii`)
   - **Verbatim:** `"S(f1 || f2) = S(vacuum || f2 - f1),   S'' + A''/(4G) = 0  <=>  G_lin(h) = 8 pi G T[f2 - f1]"`
   - **Lean mismatch:** Writes `A''` instead of `areaAccel(h)`: the headline (`L1484`) uses `areaAccel` under `AdmissiblePerturbation h`, while `A''` requires the stronger `ConvergentAreaPerturbation h` (`L1504`; `PP-0506` proves `A` diverges in harmonic gauge for nonzero energy). Also omits `∀ g, s`, `m, G > 0`, and `AdmissiblePerturbation h`.
   - **Drop-in replacement:** `"S_W(f1 || f2) = S_W(vac || f2-f1);  for m,G>0 & admissible h:  (forall g s, S'' + areaAccel(h)/(4G) = 0) <=> G_lin(h) = 8 pi G T[f2-f1]  (areaAccel = A'' if convergent-area)"`

### (B) Verified Missing Hypotheses / Should-Fix (6)

1. `public/visuals/343_two_coherent_wave_relative_entropy.svg` L108–110 & `public/dossier_visuals.js` L2770–2771 (`title` & `caption`)
   - **Verbatim (`343_*.svg:L108–110`):** `"∀ g, s: S''W(ψ₁ ‖ ψ₂) + A''(h) / (4 G) = 0"` / `"⟺   Glin(h) = 8πG · T(φf₂−f₁)"` / `"• Holds for admissible & convergent-area linearized h (m, G > 0)."`
   - **Verbatim (`dossier_visuals.js:L2770–2771`):** title `"Two-coherent-wave wedge entropy sees only f₂ − f₁ and breaks naive h₂ − h₁ balance"`; caption `"Special case (E0, standard axioms): 4D massive free scalar coherent waves on cut wedges; S_W(ψ₁‖ψ₂)=S_W(Ω‖W(f₂−f₁)Ω), positive balance for T[f₂−f₁], sharp 2(1−c)S'' gap."`
   - **Lean mismatch:** SVG L108–110 merges `AdmissiblePerturbation` (`areaAccel`, `L1484`) and `ConvergentAreaPerturbation` (`A''`, `L1504`) into one `A''(h)` line; title omits `c ≠ 1, T[f₁] ≠ 0`; caption omits `1/(4G) assumed` and `admissible linearized h`.
   - **Drop-in replacement:**
     - SVG L108–110: `"∀ g, s: S''W(ψ₁ ‖ ψ₂) + areaAccel(h) / (4 G) = 0"` / `"⟺   Glin(h) = 8πG · T(φf₂−f₁)   (admissible h; m, G > 0)"` / `"• Equals A''(h) separately if h is also ConvergentAreaPerturbation."`
     - `dossier_visuals.js:L2770` (`93/115` chars): `"Two-coherent-wave wedge entropy sees only f₂−f₁ and breaks naive h₂−h₁ balance (c≠1, T[f₁]≠0)"`
     - `dossier_visuals.js:L2771` (`161/175` chars): `"Special case (E0, standard axioms): 4D massive free scalar coherent waves; 1/(4G) assumed; admissible h balances T[f₂−f₁] via areaAccel; h₂−h₁ has 2(1−c)S'' gap."`

2. `dossiers/Physics/QFT/FreeField/TwoCoherentWaveRelativeEntropy.json` L16 (`summary.formal_envelope`)
   - **Verbatim:** `"Coherent waves of one free scalar field with mass, in flat 4D spacetime, seen from any half-space, also if they cross its edge. Gravity is weak and treated in first order. The balance with area/4G is an assumption."`
   - **Lean mismatch:** Omits `m, G > 0`, `AdmissiblePerturbation h` decay/integrability clauses, and `areaAccel` vs `A''` separation.
   - **Drop-in replacement:** `"Coherent waves (Schwartz test functions) of one free massive scalar field (m > 0) in flat 4D spacetime on any Poincaré wedge, including edge-crossing waves, with G > 0 and an admissible smooth symmetric linearized perturbation h (plane derivative decay and null-hyperplane Ricci integrability). The headline equates S'' + areaAccel/(4G) = 0 with linearized Einstein for f₂ − f₁ (matching A'' if h also has convergent wedge areas); neither side nor 1/(4G) is derived."`

3. `dossiers/Physics/QFT/FreeField/TwoCoherentWaveRelativeEntropy.json` L84 (`pedagogy.physical_picture`)
   - **Verbatim:** `"It is the same with two waves of a quantum field."`
   - **Lean mismatch:** Overgeneralizes beyond coherent waves of a free massive scalar field on flat 4D spacetime.
   - **Drop-in replacement (full field):** `"Two radio stations send almost the same music. To tell them apart, only the difference of their signals helps; what they share is no use. The same holds for two coherent waves of a free massive scalar field on flat 4D spacetime. But stress-energy is quadratic in the wave, so the energy of the difference isn’t the difference of the energies. Whoever links information to weak gravity has to keep the two apart."`

4. `plain/physics.json` L435 (`PhysProof.Physics.QFT.FreeField.TwoCoherentWaveRelativeEntropy.plain`)
   - **Verbatim:** `"Information about a wave has been linked to gravity by comparing the wave with empty space. What if you compare two waves? Then only their difference counts, as was known. So the gravity that fits is that of the difference wave, and not the difference of the two gravities. That entropy and area balance at all is still assumed."`
   - **Lean mismatch:** Omits coherent waves, free massive scalar field (`m > 0`), flat 4D linearized gravity, `AdmissiblePerturbation h`, and `1/(4G)`.
   - **Drop-in replacement:** `"For coherent waves of a free massive scalar field in flat 4D weak gravity, an earlier file equated the balance of wedge relative entropy with area/4G to linearized Einstein’s equation against empty space. Comparing two coherent waves, only their difference counts, as was known. So for an admissible weak metric change, the second-derivative balance fits the linearized gravity of the difference wave, not the difference of the two gravities. That entropy and area balance with 1/4G is still assumed."`

5. `chronicle/milestones.json` L527 (`quantum-bits-in-a-row.summary`)
   - **Verbatim:** `"The second compares two waves of a quantum field, seen from half of space. Only their difference counts, as was known. So if entropy and area balance, which is still assumed, the gravity that fits is that of the difference wave. It is not the gravity of one wave minus that of the other."`
   - **Lean mismatch:** Omits coherent waves, free massive scalar field, flat 4D first-order weak gravity, `AdmissiblePerturbation h`, `1/(4G)`, and second derivatives on every wedge.
   - **Drop-in replacement:** `"The second compares two coherent waves of a free massive scalar field in flat 4D spacetime, seen from any half-space wedge. Only their difference counts, as was known. So in first-order weak gravity for an admissible metric change, if the second changes of relative entropy and area/4G balance on every wedge (still assumed), the linearized gravity that fits is that of the difference wave — not the gravity of one wave minus that of the other."`

6. `PhysProof/Validation/HeadlineScopeLedger.lean` L3092 (`source`)
   - **Verbatim:** `"Longo (2019), Ciolli, Longo and Ruzzi (2020): relative entropy of two waves sees only their difference. So its balance with area/4G gives gravity of the difference wave"`
   - **Lean mismatch:** States one direction (`"gives"`) instead of `↔`, omits `coherent`, `admissible linearized h`, and `areaAccel`.
   - **Drop-in replacement (`174/200` chars):** `"Longo (2019), Ciolli, Longo and Ruzzi (2020): relative entropy of two coherent waves sees only f₂−f₁; for admissible linearized h, S''+areaAccel/(4G)=0 iff G_lin=8πG T[f₂−f₁]"`

---

## 4. `PP-0505` — `PhysProof/Physics/Gravity/NonBoxSurfaceFactor.lean` (Diagram `344`)

**Verified Lean headline (`NonBoxSurfaceFactor.lean:4582–4595`):** `entropy_has_triPrism_factor` assumes `hε : 0 < ε`, `hS₀ : S₀ ≠ ⊤`, `hcell : ∀ Γ, IsCellEntropyUpTo S ε S₀ Γ`, `hreg : IsRegionEntropy (atRest S)`, `hrot : RotationInvariant (atRest S)` (full `O(3)`), **`hnull : NullInsensitive (atRest S)`**, `hshare : ShareFadesAcross (atRest S) ε η`, `hη : Tendsto η atTop (𝓝 0)`, and proves `∃ σ, 0 ≤ σ ∧ σ ≤ 8 / ε ^ 2 * S₀.toReal ∧ HasBlockSurfaceFactor (atRest S) σ ∧ (0 < σ ↔ ∃ X ∈ blocks, 0 < atRest S X)` plus asymptotic surface factor `σ` for turned/shifted `blocks` and turned/shifted **right triangular prisms** `triPrism a b h` (`0 < a, b, h`). Separately, `rotated_block_has_surface_factor` (`L4011`) does **not** need `NullInsensitive`, while `triPrism_has_surface_factor_of_factor` (`L4041`) **does**; `axis_rules_fail_on_slanted_bodies` (`L3487`) exhibits one counterexample `repairedAxisRegion ε`.

### (A) Verified Must-Fix Overclaims & Factual Errors (6)

1. **[False / Contradicts Lean]** `public/visuals/344_non_box_surface_factor.svg` L92
   - **Verbatim:** `"• Makes NO claim or bound on the size of σ."`
   - **Lean mismatch:** Directly contradicted by `entropy_has_triPrism_factor` (`L4587`), which explicitly proves **`0 ≤ σ ∧ σ ≤ 8 / ε ^ 2 * S₀.toReal`**. What remains open is the numerical value of `σ` (such as `1/(4G)`).
   - **Drop-in replacement:** `"• Fixes no numerical value of σ (only 0 ≤ σ ≤ 8 S₀ / ε² from cell bounds)."`

2. **[False / Overclaim]** `public/visuals/344_non_box_surface_factor.svg` L85
   - **Verbatim:** `"⇒ Same σ governs EVERY turned/shifted block & right prism:"`
   - **Lean mismatch:** Proved only for **right triangular prisms** (`triPrism a b h`, `L4041`, `L4595`), not every right prism (regular `n`-prisms wait for `PP-0507`, and non-convex right prisms are not proved).
   - **Drop-in replacement:** `"⇒ Same σ governs EVERY turned/shifted block & right triangular prism:"`

3. **[Overclaim]** `dossiers/Physics/Gravity/NonBoxSurfaceFactor.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"Under stated rules, large boxes in flat space all have the same entropy per area. So do bodies made of boxes, and, if turning a body changes nothing, slanted walls."`
   - **Lean mismatch:** Repeats the `ROUND5-08` omission (`milestones.json:596–600`) by dropping **`NullInsensitive`** (required in `L4042`/`L4585`), and overgeneralizes `triPrism a b h` + turned blocks to `"slanted walls"`.
   - **Drop-in replacement:** `"Under stated rules (limited cells, quantum entropy rules, shift invariance, and fading shared information), large boxes and finite unions of boxes in flat space share one entropy per area. Turned blocks share it if O(3) rotations/reflections preserve entropy, and right triangular prisms also share it if changing a region by a set of volume zero leaves its entropy unchanged."`

4. **[Overclaim]** `dossiers/Physics/Gravity/NonBoxSurfaceFactor.json` L83 (`pedagogy.physical_picture`)
   - **Verbatim:** `"Measure the length of a sloping line by climbing stairs, and you get too much, however small the steps are. The entropy of a slanted wall could have the same flaw: a rule that knows only the three directions of a grid charges more for a slope. If all directions are alike, the flaw is gone, and a slope costs as much per area as a straight wall."`
   - **Lean mismatch:** Drops **`NullInsensitive`** and all base flat-space box rules, and overgeneralizes turned blocks + right triangular prisms to any `"slope"`.
   - **Drop-in replacement:** `"Measure the length of a sloping line by climbing stairs, and you get too much, however small the steps are. An entropy rule that knows only the three grid axes can overcount slopes the same way. Under the stated flat-space box rules, if O(3) rotations and reflections preserve entropy then turned blocks share the same factor, and if changing a body by a set of volume zero also leaves entropy unchanged then right triangular prisms do too."`

5. **[Overclaim]** `plain/physics.json` L116 (`PhysProof.Physics.Gravity.NonBoxSurfaceFactor.plain`)
   - **Verbatim:** `"Why does entropy go with area? An earlier file gave conditions under which all large boxes have the same entropy per area. But a rule for boxes could fail on a slope. Here the same number is proved for bodies made of boxes, and for slanted walls if all directions are alike. Cylinders and balls are treated in a later file, with one more rule. The size of the number is open."`
   - **Lean mismatch:** Drops **`NullInsensitive`** completely and generalizes right triangular prisms to `"slanted walls"`.
   - **Drop-in replacement:** `"Why does entropy go with area? An earlier file gave conditions under which large boxes in flat space share one entropy per area. Here the same number is proved for finite box unions, for turned blocks if O(3) rotations and reflections keep entropy unchanged, and for right triangular prisms if changing a body by a set of volume zero also keeps its entropy unchanged. Cylinders and balls are treated in a later file, with one more rule. The numerical value of the factor stays open."`

6. **[Overclaim]** `public/dossier_visuals.js` L2779 (`caption`)
   - **Verbatim:** `"Clauses (E0, standard axioms): flat space; blocks share σ with no extra rules; without O(3) symmetry slopes show staircase excess; prisms also need null invariance."`
   - **Lean mismatch:** Universalizes a single existential counterexample (`axis_rules_fail_on_slanted_bodies`, `L3487`) into `"without O(3) symmetry slopes show staircase excess"`, and writes `"prisms"` instead of `"right triangular prisms"`.
   - **Drop-in replacement (`172/175` chars):** `"Clauses (E0, standard axioms): flat space; blocks share σ with no extra rules; an example without O(3) overcounts slopes; right triangular prisms also need null invariance."`

### (B) Verified Missing Hypotheses / Should-Fix (4)

1. `PhysProof/Physics/Gravity/NonBoxSurfaceFactor.lean` L5 (1-line Lean header)
   - **Verbatim:** `/-! Surface Factor for Blocks and Slanted Prisms — Quantum rules, all places alike, fading sharing cover blocks; turned blocks and prisms also assume rotation symmetry and volume-zero invariance; flat space, round bodies open. -/`
   - **Lean mismatch:** Omits limited cells (`IsCellEntropyUpTo`) and axis swaps (`SameInAllDirections`), lumps turned blocks (which do not need `NullInsensitive`, `L4011`) with right triangular prisms (`L4041`), and writes `"prisms"`.
   - **Drop-in replacement (`228/240` chars):** `/-! Surface Factor for Blocks and Slanted Prisms — Limited cells, quantum rules, shift, axis swaps, fading cover blocks; turned blocks add O(3), right triangular prisms also add null invariance; flat space, round bodies open. -/`

2. `dossiers/Physics/Gravity/NonBoxSurfaceFactor.json` L16 (`summary.formal_envelope`)
   - **Verbatim:** `"The rules of the module OneSurfaceFactor: tiny cells hold a limited amount for every observer, quantum rules for entropy, all places alike, and shared information that fades. For turned blocks and prisms two more: turning a body, or changing it by a set of volume zero, keeps its entropy."`
   - **Lean mismatch:** Bundles spacelike `subadditive` and slice `bending` into `"limited amount"`, omits `IsRegionEntropy` on all measurable bounded sets and `O(3)` reflections, says `"prisms"` instead of `"right triangular prisms"`, and blurs `L4011` vs `L4582`.
   - **Drop-in replacement:** `"Assumes the cell-entropy rules (spacelike subadditivity, slower-than-light slice bending invariance, and finite bound S₀ on width-ε cells in all axis-boosted frames), quantum entropy rules (nonnegativity, strong subadditivity, triangle inequality) and shift invariance on all measurable bounded regions, and fading shared information across distance. Turned blocks add O(3) rotation/reflection invariance; right triangular prisms (and the bundled headline) also assume volume-zero invariance."`

3. `dossiers/Physics/Gravity/NonBoxSurfaceFactor.json` L85 (`pedagogy.key_equation_ascii`)
   - **Verbatim:** `"S(tX) = sigma t^2 area(X) + o(t^2)   for blocks and right triangular prisms, in any position"`
   - **Lean mismatch:** Omits all carrying hypotheses (`IsCellEntropyUpTo`, `IsRegionEntropy`, `ShareFadesAcross`, `O(3)`, `NullInsensitive`).
   - **Drop-in replacement:** `"Under IsCellEntropyUpTo + IsRegionEntropy + ShareFadesAcross + O(3) + NullInsensitive:  S(tX) = sigma t^2 area(X) + o(t^2)  for blocks & right triangular prisms in any position"`

4. `public/dossier_visuals.js` L2778 (`title`) & `public/visuals/344_non_box_surface_factor.svg` L4, L77
   - **Verbatim:** `dossier_visuals.js:L2778`: `"Blocks share σ with no new rules; slanted prisms & turned blocks also need O(3) & null invariance"`; SVG L4: `"Blocks share σ with no new rules; slanted prisms also need O(3) & null invariance"`; SVG L77: `"Step 2A: Axis rules alone FAIL on slanted bodies:"`.
   - **Lean mismatch:** `dossier_visuals.js:L2778` falsely attributes `NullInsensitive` to turned blocks (`L4011` does not use it) and says `"slanted prisms"`; SVG L77 overstates the single counterexample as universal failure.
   - **Drop-in replacement:**
     - `dossier_visuals.js:L2778` (`109/115` chars): `"Blocks share σ with no new rules; turned blocks add O(3) and right triangular prisms also add null invariance"`
     - SVG L4: `"Blocks share σ; turned blocks add O(3), right triangular prisms also add null invariance"`
     - SVG L77: `"Step 2A: Axis rules alone do NOT force σ on slanted bodies:"`

---

## 5. `PP-0506` — `PhysProof/Physics/Gravity/ConvergentAreaObstruction.lean` (Diagram `345`)

**Verified Lean headline (`ConvergentAreaObstruction.lean:19838–19854`):** `convergentAreaSolution_araki_area_balance` takes `hm : 0 < m`, `hG : 0 < G`, `f : SchwartzSpace4` and proves `ConvergentAreaPerturbation (convergentAreaSolution m hm G f)` and `S'' + A''/(4G) = 0` on every Poincaré wedge. All three obstructions (`convergentAreaSolution_not_harmonic_of_nonzero_energy` `L19861`, `compactGauge_gravitySolution_not_convergentArea` `L20310`, `convergentArea_nonzero_energy_area_unbounded_below` `L20404`) explicitly require **`hE : ∃ x, 0 < T₀₀(x)`**; for vacuum `f = 0`, `convergentAreaGauge = 0` stays harmonic and `localizedVacuumGW_convergentArea` (`L20455`) is simultaneously harmonic, convergent-area, curved, and balanced.

### (A) Verified Must-Fix Overclaims & Factual Errors (3)

1. **[False / Unrecorded Citation]** `public/visuals/345_convergent_area_obstruction.svg` L84
   - **Verbatim:** `"Ref: Wald (1984), Faulkner et al. (2014), PhysProof (2026) · standard axioms · 0 sorry"`
   - **Lean / Registry mismatch:** `Wald (1984)` **does not exist in `references.bib`** (only `FlanaganMarolfWald2000` and `Wald1993Noether` exist), `Faulkner et al. (2014)` is not attached to `PP-0506` in `TagRegistry.lean:5404–5407` or `ConvergentAreaObstruction.json:37–46`, and the sole registered source **`Dorau & Much (2026)` (`DorauMuch2026`, PRL 136, 091602)** is omitted.
   - **Drop-in replacement:** `"Ref: Dorau & Much (PRL 136, 2026), PhysProof (2026) · standard axioms · 0 sorry"`

2. **[Overclaim]** `plain/physics.json` L93 (`PhysProof.Physics.Gravity.ConvergentAreaObstruction.plain`) *(upgraded from draft Should-Fix #5)*
   - **Verbatim:** `"An earlier file tied information to gravity by comparing entropy with area. But the area could be infinite, and only its changes made sense. This file finds coordinates in which it is finite, for every wave of a simple field. The price is stated too: the usual condition on the coordinates is lost, and some area falls without bound."`
   - **Lean mismatch:** Quantifies `"for every wave of a simple field"` and immediately states unconditionally `"the usual condition on the coordinates is lost, and some area falls without bound"` — **false for `f = 0`** (where `convergentAreaSolution = 0` is harmonic with `A = 0`, and `localizedVacuumGW_convergentArea` is harmonic, curved, and finite-area!). Also omits coherent free massive scalar waves, flat 4D weak gravity, and `1/(4G)` assumed.
   - **Drop-in replacement:** `"An earlier file equated the balance of wedge relative entropy with area/4G to linearized gravity in flat 4D spacetime (with 1/4G assumed), though the area integral itself could be infinite. For every coherent wave of a free massive scalar field, this file gives non-compact coordinates in which every wedge’s first-order area change is finite. Whenever the wave has nonzero energy, this choice loses the harmonic condition, and in any finite-area solution some wedge’s area shift falls without bound."`

3. **[Overclaim]** `public/dossier_visuals.js` L2786–2787 (`title` & `caption`) & `public/visuals/345_convergent_area_obstruction.svg` L4 *(upgraded from draft Should-Fix #6)*
   - **Verbatim (`title` & SVG L4):** `"Choice of coordinates yields finite area, breaks harmonic gauge, and leaves area unbounded below"`
   - **Verbatim (`caption`):** `"Special case (E0, standard axioms): flat 4D weak gravity, 1/(4G) assumed; non-compact choice of coordinates gives finite area, breaks harmonic gauge & is unbounded below."`
   - **Lean mismatch:** Completely omits **`for nonzero energy (T₀₀ > 0)`** on both obstructions (`L19861`, `L20404`), contradicting the vacuum case `f = 0` (`L20455`); caption also omits `"massive free scalar coherent waves"`.
   - **Drop-in replacement:**
     - `dossier_visuals.js:L2786` (`111/115` chars): `"Choice of coordinates gives finite area; for nonzero energy, it breaks harmonic gauge & area is unbounded below"`
     - SVG L4 (compact for 960px canvas, or reduce `font-size` to `13.8`): `"Choice of coordinates gives finite area; if T₀₀ > 0, breaks harmonic gauge & unbounded below"`
     - `dossier_visuals.js:L2787` (`175/175` chars): `"Special case (E0, standard axioms): 4D massive free scalar coherent waves, flat weak gravity, 1/(4G) assumed; non-compact coordinates give finite area, fail harmonic if T₀₀>0."`

### (B) Verified Missing Hypotheses / Should-Fix (5)

1. `dossiers/Physics/Gravity/ConvergentAreaObstruction.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"A free wave with weak gravity can be described in coordinates in which every wedge has a finite change of area. The usual harmonic coordinates don’t do this, and for a wave with energy some wedge’s area then falls without bound."`
   - **Lean mismatch:** Places `"for a wave with energy"` only on the second clause (for `f = 0`, harmonic coordinates DO give finite area, `L20455`), and omits coherent massive free scalar wave, flat 4D (`m, G > 0`), and `1/(4G)` assumed.
   - **Drop-in replacement:** `"For every coherent wave of a free massive scalar field in flat 4D first-order gravity (m, G > 0), an explicit non-compact choice of coordinates gives every wedge a finite first-order area change satisfying S'' + A''/(4G) = 0 (with 1/(4G) assumed). Whenever the wave has nonzero energy, the harmonic solution gravitySolution does not have finite wedge areas, this coordinate choice loses harmonic gauge, and in any finite-area solution some wedge’s first-order area shift is unbounded below."`

2. `dossiers/Physics/Gravity/ConvergentAreaObstruction.json` L29 (`epistemic_audit.audit_notes`)
   - **Verbatim:** `"Standard axioms only. The file shows the limits of its own result: no change of coordinates that ends at a finite distance makes the areas finite, and the harmonic condition is lost as soon as the wave has energy."`
   - **Lean mismatch:** `compactGauge_gravitySolution_not_convergentArea` (`L20310`) applies starting from the harmonic solution `gravitySolution` (with `C¹` compactly supported `ξ`, `G ≠ 0`, `hE`); `convergentAreaSolution_not_harmonic_of_nonzero_energy` (`L19861`) applies to `convergentAreaSolution` specifically (`G > 0`, `hE`).
   - **Drop-in replacement:** `"Standard axioms only. The file shows the limits of its own construction: when the wave has nonzero energy, no C¹ compactly supported coordinate shift applied to the harmonic solution gravitySolution makes wedge areas finite (G ≠ 0), and convergentAreaSolution loses the harmonic condition (G > 0)."`

3. `dossiers/Physics/Gravity/ConvergentAreaObstruction.json` L83 (`pedagogy.physical_picture`) & L85 (`pedagogy.key_equation_ascii`)
   - **Verbatim (L83):** `"In the usual coordinates the change of area doesn’t add up to a finite number. In the ones chosen here it is finite. Both describe the same effect on light and matter."`
   - **Verbatim (L85):** `"h' = h + (change of coordinates):  same curvature,  finite area on every wedge,  S'' + A''/(4G) = 0"`
   - **Lean mismatch:** L83 omits `"whenever the wave has nonzero energy"` and overstates `linRiemann` equality as `"same effect on light and matter"`; L85 omits `m, G > 0`, coherent massive scalar wave `f`, `gravitySolution`, non-compact `convergentAreaGauge`, first-order area change, and `1/(4G)` assumed.
   - **Drop-in replacement:**
     - L83: `"A map of a mountain can be drawn so that its margin has a finite length or an endless one; the mountain doesn’t care. Here, for a coherent wave of a free massive scalar field in flat 4D weak gravity, the linearized curvature is one thing and the coordinates another. Whenever the wave has nonzero energy, the usual harmonic solution has infinite first-order wedge area; in the non-compact coordinates chosen here it is finite, with the same linearized Riemann tensor."`
     - L85: `"For m,G>0 & coherent massive scalar wave f:  h_conv = gravitySolution + pureGauge(convergentAreaGauge)  =>  same linRiemann, ConvergentAreaPerturbation, S'' + A''/(4G) = 0  (1/(4G) assumed)"`

4. `chronicle/milestones.json` L362 (`round-bodies-and-a-choice-of-coordinates.summary`)
   - **Verbatim:** `"The file finds coordinates in which it is finite, for every wave of a simple field in weak gravity. This is a choice of description, not a new kind of wave. It has a price: the usual condition on coordinates is lost, and the area at some edge falls without bound. That entropy and area balance is still assumed."`
   - **Lean mismatch:** Omits coherent free massive scalar field on flat 4D spacetime, omits `"when the wave has energy"` on the price sentence, and omits `"this choice loses..."`.
   - **Drop-in replacement:** `"The second is about the link between a wave’s information and its gravity, which compares entropy with area. In the usual harmonic solution that area is infinite for a wave with energy. For every coherent wave of a free massive scalar field in flat 4D weak gravity, the file finds non-compact coordinates in which every wedge’s first-order area change is finite. This is a choice of description, not a new kind of wave. Whenever the wave has energy, this choice loses the harmonic condition, and in any finite-area solution the area shift at some edge falls without bound. That entropy and area balance with 1/4G is still assumed."`

5. `PhysProof/Physics/Gravity/ConvergentAreaObstruction.lean` L12 (header), `PhysProof/Validation/HeadlineScopeLedger.lean` L3107 (`grade`), & `public/data/lab-chain.json` L721 (`L10.near[11]`)
   - **Verbatim:** Header L12 omits `"if T₀₀ > 0"` and `"massive free scalar coherent waves"`; Ledger L3107 `"weak gravity on flat 4D, free scalar waves, coherent"` omits `"massive"`; `lab-chain.json:L721` `"one choice of coordinates, not harmonic, makes the area finite on every wedge"` omits `"when the wave has energy"`.
   - **Drop-in replacement:**
     - Header L12 (`220/240` chars): `/-! Convergent-Area Gauge Solutions — Non-compact coordinates give finite wedge area for coherent massive scalar waves (flat 4D weak gravity, 1/(4G) assumed); if T₀₀>0, breaks harmonic gauge & area is unbounded below. -/`
     - Ledger L3107 (`59/60` chars): `"weak gravity on flat 4D, massive free scalar coherent waves"`
     - `lab-chain.json:L721`: `"for each such wave one choice of coordinates (not harmonic when the wave has energy) makes the first-order area change finite on every wedge; it is not a wave of finite total area"`

---

## 6. `PP-0507` — `PhysProof/Physics/Gravity/RoundBodySurfaceFactor.lean` (Diagram `346`)

**Verified Lean headline (`RoundBodySurfaceFactor.lean:6211–6223`):** `entropy_has_roundBody_factor` assumes all 8 `PP-0505` hypotheses (`hε`, `hS₀`, `hcell`, `hreg`, `hrot` `O(3)`, `hnull`, `hshare`, `hη`) **plus** `hmono : ConvexMonotone (atRest S)` (`L211–213`: bounded measurable convex `A ⊆ B → s A ≤ s B`), yielding `σ ≥ 0` on rotated/shifted right circular cylinders `cyl R h` and balls `Metric.ball v R`. Companion `entropy_has_regPrism_and_polytope_factor` (`L5255`) uses only the 8 `PP-0505` hypotheses (no `ConvexMonotone`) for **bounded** open convex polytopes (`Bornology.IsBounded (polySet u c)`) and rotated/shifted regular `n`-prisms (`3 ≤ n`).

### (A) Verified Must-Fix Overclaims & Factual Errors (2)

1. **[Overclaim]** `public/dossier_visuals.js` L2795 (`caption`)
   - **Verbatim:** `"Clauses (E0, standard axioms): flat space; O(3) + null inv. cover polytopes/prisms; cylinders & balls add convex monotonicity (not from SSA); axis control fails; σ untouched."`
   - **Lean mismatch:** Drops all 4 base `PP-0505` hypotheses (`IsCellEntropyUpTo`, `IsRegionEntropy`, shift, `ShareFadesAcross`), reading as if `O(3) + null inv.` alone suffice for polytopes and prisms; also omits `"bounded"` on polytopes.
   - **Drop-in replacement (`170/175` chars):** `"Clauses (E0, standard axioms): flat space; PP-0505 rules cover bounded polytopes & n-prisms; cylinders & balls add convex monotonicity (not from SSA); axis example fails."`

2. **[False / Misstated Hypothesis]** `PhysProof/Validation/HeadlineScopeLedger.lean` L3114 (`grade`), `public/data/tags.json` (`PP-0507.scope.detail`), & `public/visuals/346_round_body_surface_factor.svg` L86 *(upgraded from draft Should-Fix #2)*
   - **Verbatim (`HeadlineScopeLedger:L3114` / `tags.json`):** `"cylinders and balls, if larger convex bodies hold more"`
   - **Verbatim (`346_*.svg:L86`):** `"• Assumes convex monotonicity: larger convex bodies hold more"`
   - **Lean mismatch:** Misstates `ConvexMonotone` (`L211–213`: `A ⊆ B → s A ≤ s B`) on both counts: `"larger"` conflates set inclusion `A ⊆ B` with volume comparison, and `"hold more"` uses strict phrasing instead of non-strict `≤` (contradicting `not_verified` on L3116, `"has no more entropy"`). Ledger L3114 also omits the base box/prism rules.
   - **Drop-in replacement:**
     - `HeadlineScopeLedger:L3114` (`58/60` chars): `"box/prism rules + convex A ⊆ B ⇒ s(A) ≤ s(B), round bodies"`
     - SVG L86: `"• Assumes convex monotonicity: a convex body inside another holds no more"`

### (B) Verified Missing Hypotheses / Should-Fix (6)

1. `PhysProof/Physics/Gravity/RoundBodySurfaceFactor.lean` L5 (1-line Lean header)
   - **Verbatim:** `/-! Surface Factor for Prisms and Round Bodies — Quantum rules, all places alike, O(3) rotation symmetry, volume-zero invariance, fading sharing cover prisms, polytopes; cylinders and balls also assume convex monotonicity; flat space. -/`
   - **Lean mismatch:** Omits limited cells (`IsCellEntropyUpTo`) and `"bounded"` on polytopes.
   - **Drop-in replacement (`217/240` chars):** `/-! Surface Factor for Prisms and Round Bodies — Limited cells, quantum rules, shift, O(3), null invariance, fading cover bounded polytopes & n-prisms; cylinders & balls also assume convex monotonicity; flat space. -/`

2. `dossiers/Physics/Gravity/RoundBodySurfaceFactor.json` L15 (`summary.plain_thesis`) & L16 (`summary.formal_envelope`)
   - **Verbatim (L15):** `"Under stated rules, large bodies with flat faces and no dents have the same entropy per area as boxes. Cylinders and balls do too, if one more rule is assumed: a dent-free body inside another never has more entropy."`
   - **Verbatim (L16):** `"The rules of the module NonBoxSurfaceFactor: limited cells for every observer, quantum rules, all places alike, fading, and entropy that turning or a set of volume zero doesn’t change. The extra rule is used for cylinders and balls."`
   - **Lean mismatch:** L15 leaves base rules unnamed, drops `"bounded"` on polytopes and `"circular"` on cylinders; L16 hides spacelike `subadditive`, slice `bending`, `O(3)` reflections, and the exact `ConvexMonotone` clause.
   - **Drop-in replacement:**
     - L15: `"If a flat-space entropy obeys the NonBoxSurfaceFactor rules (limited cells, quantum entropy rules, shift, O(3) rotation/reflection and volume-zero invariance, and fading shared information), then in the large-scale limit every bounded convex polytope and regular n-prism shares the same entropy per area as boxes. Right circular cylinders and balls share it too if one more rule is assumed: a bounded measurable convex body inside another never has more entropy."`
     - L16: `"Assumes the NonBoxSurfaceFactor rules: cell-entropy bounds (spacelike subadditivity, slower-than-light slice bending invariance, finite S₀ on width-ε cells in all axis-boosted frames), quantum rules and shift invariance on all measurable bounded regions, O(3) rotation/reflection invariance, volume-zero invariance, and fading shared information. For circular cylinders and balls, adds ConvexMonotone (bounded measurable convex A ⊆ B ⇒ s(A) ≤ s(B))."`

3. `dossiers/Physics/Gravity/RoundBodySurfaceFactor.json` L84 (`pedagogy.key_equation_ascii`)
   - **Verbatim:** `"S(tX) = sigma t^2 area(X) + o(t^2)   for flat-faced bodies without dents, and with one more rule for cylinders and balls"`
   - **Lean mismatch:** Omits base hypotheses, `"bounded"`, `"circular"`, and `ConvexMonotone`.
   - **Drop-in replacement:** `"Under NonBoxSurfaceFactor rules: S(tX)/t^2 -> sigma area(X) for bounded convex polytopes & n-prisms; adding ConvexMonotone (A <= B convex => s(A) <= s(B)): also for circular cylinders & balls"`

4. `plain/physics.json` L127 (`PhysProof.Physics.Gravity.RoundBodySurfaceFactor.plain`)
   - **Verbatim:** `"Why does entropy go with area? Earlier files gave conditions under which boxes and slanted walls share one number for entropy per area. Now all bodies with flat faces and no dents follow. Cylinders and balls do so only with one more rule, which quantum theory doesn’t promise. The size of the number stays open."`
   - **Lean mismatch:** Drops `"large"` and `"bounded"` on `"all bodies with flat faces and no dents"`, leaves earlier rules unnamed, and omits stating what `"one more rule"` is.
   - **Drop-in replacement:** `"Why does entropy go with area? Under the stated flat-space conditions from earlier files (limited cells, quantum rules, shift, O(3) and volume-zero invariance, fading sharing), every large bounded convex body with flat faces shares the same entropy per area as boxes. Circular cylinders and balls follow only if one more rule is assumed — that a convex body inside another never has more entropy — which quantum theory doesn’t promise. The size of the number stays open."`

5. `chronicle/milestones.json` L361 (`title`) & L437 (`feed.title`)
   - **Verbatim (L361):** `"Balls follow the rule for entropy and area, if one more thing is assumed"`
   - **Verbatim (L437):** `"Balls follow the same rule for entropy and area as boxes, if one more thing is assumed."`
   - **Lean mismatch:** Both drop `"under the earlier rules"`, reading as if a single assumption gives an entropy-area law for balls; L361 also drops `"as boxes"`.
   - **Drop-in replacement:**
     - L361: `"Under the earlier rules plus one more assumption, balls match boxes in entropy per area"`
     - L437 (`84/110` chars): `"Under earlier rules plus one more assumption, balls match boxes in entropy per area."`

6. `chronicle/milestones.json` L362 (`round-bodies-and-a-choice-of-coordinates.summary`)
   - **Verbatim:** `"The first is about entropy per area. Under stated rules, boxes and slanted walls in flat space share one number. Now every body with flat faces and no dents shares it. Cylinders and balls do too, but only with one more assumption: a dent-free body inside another never has more entropy. Quantum theory doesn’t promise that. The size of the number stays open."`
   - **Lean mismatch:** Omits `"large"` (`t → ∞`) and `"bounded"` (`Bornology.IsBounded (polySet u c)`), and says `"slanted walls"` / `"Cylinders"` instead of right triangular prisms / circular cylinders.
   - **Drop-in replacement:** `"The first is about entropy per area. Under stated rules, large boxes and right triangular prisms in flat space share one number. Now every large bounded body with flat faces and no dents shares it. Large circular cylinders and balls do too, but only with one more assumption: a bounded dent-free body inside another never has more entropy. Quantum theory doesn’t promise that. The size of the number stays open."`

---

## 7. `PP-0508` — `PhysProof/Physics/QuantumGravity/ThreeCharge5DSupergravity.lean` (Diagram `347`)

**Verified Lean headline (`ThreeCharge5DSupergravity.lean:2501–2507`):** `threeCharge_stu_field_equations_iff` takes `p : FiveDimExtremalMetricParams` (`0 < r1, r5, rN`), `κ : ℝ`, `q : Fin 3 → ℝ`, `hx : x ∈ exteriorChart5D` (`0 < x 1 ∧ sin (x 2) ≠ 0 ∧ sin (x 3) ≠ 0`), and proves `(einsteinMatrix5D g x = stuTotalStressEnergy p κ q x ∧ ∀ i, covariantDalembertian g (stuLogScalars p · i) x = stuScalarSource p κ q i x) ↔ ∀ i, 2 * κ * q i ^ 2 = 1`, where `stuTotalStressEnergy = (1 / 2 : ℝ) • multiScalarStressEnergy ... + κ • stuMaxwellStressEnergy` (`L104–108`). `stuLogScalars` are **3 constrained** scalars (`∑ log X_i = 0`), equivalent to **2 unconstrained** canonical scalars (`stuCanonicalScalars : Fin 2 → ℝ`). `no_pure_radial_electric_maxwell_for_unequal_charges` (`L3041`) rules out finite weighted sums of **purely radial static** electric potentials `A₀ = f_k(r)`. Standard axioms only (**no `L10`**).

### (A) Verified Must-Fix Overclaims & Factual Errors (5)

1. **[False / Contradicts Lean]** `dossiers/Physics/QuantumGravity/ThreeCharge5DSupergravity.json` L122 (`ai_rlvr.informal_claim`)
   - **Verbatim:** `"For r₁, r₅, r_N > 0 and real κ, q₁, q₂, q₃, at every point of the exterior chart: the Einstein tensor of the three-charge metric in five dimensions equals the energy tensor of its three scalars plus κ times that of the three weighted radial electric fields, and the scalars obey their field equations, if and only if 2κqᵢ² = 1 for each i."`
   - **Lean mismatch:** Drops the exact **`1/2`** factor in `stuTotalStressEnergy` (`L106`: `(1 / 2 : ℝ) • multiScalarStressEnergy ...`). Without `1/2`, `G = T_scal + κ T_EM` is mathematically false whenever the charges differ (`L2547–2548`: `-(Q + D) = (1/2)(-2D) + κ(-2Qq)`).
   - **Drop-in replacement:** `"For r₁, r₅, r_N > 0 and real κ, q₁, q₂, q₃, at every point of the exterior chart (r > 0, sin χ ≠ 0, sin θ ≠ 0): the Einstein tensor of the five-dimensional three-charge metric equals 1/2 times the stress-energy tensor of its three constrained logarithmic scalars plus κ times that of the three weighted radial electric fields, and the scalars obey their field equations, if and only if 2κqᵢ² = 1 for each i."`

2. **[False / Contradicts Lean]** `public/visuals/347_three_charge_5d_supergravity.svg` L7
   - **Verbatim:** `"PP-0508 · Unequal r₁, r₅, r_N > 0 · 3 hand-chosen radial U(1) fields + 2 constrained scalars"`
   - **Lean mismatch:** Self-contradictory scalar count: the system has **3 constrained** scalars (`X₀ X₁ X₂ = 1`, `∑ log X_i = 0`), equivalent to **2 unconstrained** canonical scalars (`stuCanonicalScalars : Fin 2 → ℝ`, `L2598`). `"2 constrained scalars"` would leave only 1 degree of freedom.
   - **Drop-in replacement:** `"PP-0508 · Positive r₁, r₅, r_N > 0 · 3 hand-chosen radial U(1) fields + 3 constrained (2 independent) scalars"`

3. **[False / Contradicts Lean]** `PhysProof/Physics/QuantumGravity/ThreeCharge5DSupergravity.lean` L6 (1-line Lean header)
   - **Verbatim:** `/-! 5D Three-Charge STU Supergravity — Unequal \`threeChargeMetric5D\` solves 5D U(1)³ Einstein–Maxwell–Dilaton on exterior chart; fields chosen by hand, no 10D string derivation or horizon extension, L10 assumed. -/`
   - **Lean mismatch:** Two factual errors: (a) **`"L10 assumed"` is FALSE** (`[]` custom axioms, no `L10` dependency); (b) omits **`iff 2κqᵢ² = 1`** (`L2507`).
   - **Drop-in replacement (`221/240` chars):** `/-! 5D Three-Charge STU Supergravity — Positive-charge \`threeChargeMetric5D\` solves 5D U(1)³ Einstein–Maxwell–Dilaton on exterior chart iff 2κqᵢ²=1; fields put in by hand, no 10D string derivation, horizon, or entropy. -/`

4. **[Overclaim]** `plain/physics.json` L615 (`PhysProof.Physics.QuantumGravity.ThreeCharge5DSupergravity.plain`)
   - **Verbatim:** `"A famous count of 1996 compares string states with the area of a black hole in five dimensions. An earlier file checked that the hole solves Einstein’s equation if its three charges are equal. Here they can differ. Then electric fields alone don’t suffice, and further fields are needed. All fields are put in by hand. Nothing is said here about why area is entropy."`
   - **Lean mismatch:** `"Then electric fields alone don’t suffice, and further fields are needed."` overgeneralizes `no_pure_radial_electric_maxwell_for_unequal_charges` (`L3041`), which rules out only finite weighted sums of **purely radial static** electric potentials `A₀ = f_k(r)` (not arbitrary EM fields), and does not prove scalars are the unique extra matter. Also omits exterior chart, positive charges, and `iff 2κqᵢ² = 1`.
   - **Drop-in replacement:** `"A famous count of 1996 compares string states with the area of a black hole in five dimensions. An earlier file checked that the hole solves Einstein’s equation outside its horizon if its three positive charges are equal. Here they can differ, outside the horizon and away from the angle poles: finite weighted sums of purely radial static electric fields alone then never suffice, and the hand-chosen three electric fields plus scalars solve Einstein’s and the scalar equations exactly if 2κq² = 1 for each field. Nothing is said here about why area is entropy."`

5. **[Overclaim]** `chronicle/milestones.json` L362 (`round-bodies-and-a-choice-of-coordinates.summary`)
   - **Verbatim:** `"The third returns to the special black hole in five dimensions. An earlier entry checked that it solves Einstein’s equation if its three charges are equal. Now the charges can differ. Electric fields alone then don’t suffice, whatever their strength, and further fields called scalars are needed. The solution was known, and all fields are put in by hand. It says nothing about why area is entropy."`
   - **Lean mismatch:** Same overclaim as #4 (`"Electric fields alone then don’t suffice, whatever their strength"` omits `"purely radial static"`), and omits exterior chart, positive charges, and `iff 2κqᵢ² = 1`.
   - **Drop-in replacement:** `"The third returns to the special black hole in five dimensions, outside its horizon and away from the angle poles. An earlier entry checked that it solves Einstein’s equation if its three positive charges are equal and the hand-chosen radial electric field has the right strength. Now the positive charges can differ: finite sums of purely radial static electric fields alone then never suffice, whatever their strengths, and the hand-chosen three electric fields and scalars solve Einstein’s and the scalar equations exactly if 2κqᵢ² = 1 for each field. The solution was known, and it says nothing about why area is entropy."`

### (B) Verified Missing Hypotheses / Should-Fix (5)

1. `dossiers/Physics/QuantumGravity/ThreeCharge5DSupergravity.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"The black hole in five dimensions whose string states were counted solves Einstein’s equation for any three charges. It takes three electric fields of fixed strength and further fields, called scalars."`
   - **Lean mismatch:** Omits positive charges, exterior chart (`r > 0, sin χ ≠ 0, sin θ ≠ 0`), `"if"` conditional + hand-chosen fields + `2κqᵢ² = 1` (fixing `qᵢ` up to sign), and implies matter uniqueness beyond the radial static electric no-go.
   - **Drop-in replacement:** `"Outside its horizon and away from the angle poles, the five-dimensional extremal black hole metric solves Einstein’s and the scalar field equations for any three positive charges if three hand-chosen radial electric fields (with 2κqᵢ² = 1) and constrained scalars are put in; finite weighted sums of purely radial static electric fields alone cannot solve it when the charges differ."`

2. `dossiers/Physics/QuantumGravity/ThreeCharge5DSupergravity.json` L96 (`counterfactuals[0]`), `PhysProof/Validation/HeadlineScopeLedger.lean` L3121 (`grade`), & `public/data/tags.json` (`PP-0508.scope.detail`)
   - **Verbatim:** `counterfactuals[0]`: `"If one of the three has another strength, the equations fail at every point outside the horizon."`; Ledger L3121 / `tags.json`: `"extremal 5D black hole, outside the horizon"`.
   - **Lean mismatch:** `exteriorChart5D` (`L25`) excludes the angular coordinate poles (`sin χ = 0`, `sin θ = 0`) as well as `r ≤ 0`.
   - **Drop-in replacement:**
     - `counterfactuals[0]`: `"If 2κqᵢ² ≠ 1 for any of the three fields, the joint Einstein and scalar equations fail at every point of the exterior chart (r > 0, sin χ ≠ 0, sin θ ≠ 0)."`
     - Ledger L3121 (`47/60` chars): `"extremal 5D BH, exterior chart (r>0, sin χ,θ≠0)"`

3. `dossiers/Physics/QuantumGravity/ThreeCharge5DSupergravity.json` L17 (`summary.proof_engine`) & L86 (`pedagogy.key_equation_ascii`)
   - **Verbatim (L17):** `"All curvatures are worked out from the metric with exact derivatives. Then only three numbers are left to compare: 2κq² has to be 1 for each of the three electric fields."`
   - **Verbatim (L86):** `"G_ab = T_ab(scalars, three electric fields)  and scalar equations  <=>  2 kappa q_i^2 = 1  for i = 1, 2, 3"`
   - **Lean mismatch:** In `L2540–2565`, Einstein's equation alone only fixes the weighted sum `2κ ∑ qᵢ² cᵢ = ∑ cᵢ`; the **scalar wave equations** (`covariantDalembertian`) separate the three individual `2κqᵢ² = 1` conditions. L86 omits the `1/2` and `κ` weights, `r₁, r₅, r_N > 0`, and `exteriorChart5D`.
   - **Drop-in replacement:**
     - L17: `"All curvatures and scalar d’Alembertians are worked out from the metric with exact derivatives. Einstein’s equation fixes the weighted sum of the three 2κqᵢ², and the scalar equations then force 2κqᵢ² = 1 for each of the three radial electric fields."`
     - L86: `"G_ab = (1/2) T_scal + kappa T_EM  and  Box(log X_i) = source_i  <=>  2 kappa q_i^2 = 1  (r_i > 0, exterior chart)"`

4. `plain/physics.json` L615 (`PhysProof.Physics.QuantumGravity.ThreeCharge5DSupergravity.goal`)
   - **Verbatim:** `"Checks that a famous black hole solves Einstein’s equation, for any three charges."`
   - **Lean mismatch:** Omits positive charges, exterior chart, scalar equations, and hand-chosen fields with `2κqᵢ² = 1`.
   - **Drop-in replacement:** `"Checks that a five-dimensional extremal black hole metric solves Einstein’s and scalar equations on the exterior chart for any three positive charges, if hand-chosen electric and scalar fields obey 2κqᵢ² = 1."`

5. `public/data/lab-chain.json` L753 (`L10.near[15].says`)
   - **Verbatim:** `"the same for any three charges, with three electric fields and scalars put in by hand"`
   - **Lean mismatch:** Omits positive charges, angle-pole exclusion, scalar equations, and `if 2κqᵢ² = 1 for each field`.
   - **Drop-in replacement:** `"the same on the exterior chart for any three positive charges (Einstein and scalar equations), if three hand-chosen radial electric fields with 2κqᵢ² = 1 and scalars are put in"`

---

## 8. `PP-0509` — `PhysProof/Foundations/Pregeometry/PoissonSprinklingGeometryRecovery.lean` (Diagram `348`)

**Verified Lean headline (`PoissonSprinklingGeometryRecovery.lean:1108–1123`):** `conformallyFlat_unlabelled_poissonSprinkling_iff_isometry` takes `hρ : 0 < ρ`, continuous `Ω₁, Ω₂ : MinkowskiSpace → ℝ` strictly positive everywhere, and finite Lorentzian volumes `V₁, V₂ < ⊤`, and proves equality of the unlabelled Poisson causal-set laws at density `ρ` iff there exists a smooth, future-directed homeomorphic bijection `f` pulling back `Ω₂ · η` to `Ω₁ · η`. Controls prove fixed-`k` sprinkling (`L1313`) and `ρ = 0` (`L1330`) fail.

### (A) Verified Must-Fix Overclaims & Factual Errors (2)

1. **[Overclaim]** `dossiers/Foundations/Pregeometry/PoissonSprinklingGeometryRecovery.json` L84 (`pedagogy.physical_picture`)
   - **Verbatim:** `"Let rain fall on a stage you can’t see. Of each shower you get only a list: this drop could influence that one. You may ask for as many showers as you like. In four dimensions the frequencies of the lists tell you the stage. Even dry showers help: the smaller the stage, the more often no drop falls. But one shower alone, however heavy, isn’t known to be enough."`
   - **Lean mismatch:** `"In four dimensions the frequencies of the lists tell you the stage."` drops all 4 load-bearing hypotheses: conformally flat `Ω · η` on `ℝ⁴` with continuous `Ω > 0`, finite total volume, Poisson sprinkling at fixed positive density `ρ > 0`, and recovery only **up to smooth future-directed isometry**.
   - **Drop-in replacement:** `"Let rain fall by the Poisson law at a positive density on a hidden stage. Of each shower you get only an unlabelled list: this drop could influence that one. You may ask for as many showers as you like. If the stage is a finite-volume factor times flat 4D spacetime (with a continuous positive factor), the frequencies of all lists fix the stage up to isometry. Even dry showers help: the smaller the stage, the more often no drop falls. But one shower alone, however heavy, isn’t known to be enough."`

2. **[Overclaim]** `dossiers/Foundations/Pregeometry/PoissonSprinklingGeometryRecovery.json` L15 (`summary.plain_thesis`) *(upgraded from draft Should-Fix #1 for consistency across pages)*
   - **Verbatim:** `"Sprinkle points at random into a 4D spacetime and keep only who can influence whom. The chances of all patterns that come out fix the spacetime, its size included, if it is a factor times flat spacetime."`
   - **Lean mismatch:** Drops **Poisson sprinkling (random point count) at a fixed positive density `ρ > 0`** (both refuted by `L1313` and `L1330`), **finite total volume**, **continuous positive factor `Ω > 0`**, **unlabelled** patterns, and **up to isometry**.
   - **Drop-in replacement:** `"Sprinkle unlabelled points by a Poisson process at a fixed positive density into a finite-volume 4D spacetime and keep only who can influence whom. If the metric is a continuous positive factor times flat 4D spacetime, the probabilities of all finite patterns fix the spacetime up to isometry, its volume included."`

### (B) Verified Missing Hypotheses / Should-Fix (5)

1. `PhysProof/Validation/HeadlineScopeLedger.lean` L3127–3128 (`source` & `grade`) & `public/data/tags.json` (`PP-0509.scope`)
   - **Verbatim (`source` L3127):** `"A case of the question in Braun (2026): the chances of all causal sets, without labels, from random sprinkling at one density fix the spacetime up to isometry"`
   - **Verbatim (`grade` L3128):** `"4D, a factor times flat space, finite volume"`
   - **Lean mismatch:** `source` omits **`positive`** density (`ρ > 0`) and **Poisson** sprinkling; `grade` omits continuous `Ω > 0` and fixed `ρ > 0`.
   - **Drop-in replacement:**
     - `source` L3127 (`187/200` chars): `"A case of the question in Braun (2026): the chances of all unlabelled causal sets from Poisson sprinkling at one positive density ρ > 0 fix a finite-volume 4D Ω·η spacetime up to isometry"`
     - `grade` L3128 (`44/60` chars): `"4D Ω·η (Ω>0 cont.), finite volume, fixed ρ>0"`

2. `plain/foundations.json` L281 (`PhysProof.Foundations.Pregeometry.PoissonSprinklingGeometryRecovery.plain`)
   - **Verbatim:** `"Could spacetime be nothing but points and the relation of cause and effect? An earlier file showed that the chances of all patterns among a fixed number of random points give the shape of spacetime, not its size. If the points fall like rain, the size comes out too. This holds for a simple family of spacetimes in four dimensions. Whether one large pattern is enough is still open."`
   - **Lean mismatch:** Omits positive density `ρ > 0`, finite volume, continuous positive conformal factor, unlabelled patterns, and up to isometry.
   - **Drop-in replacement:** `"Could spacetime be nothing but points and the relation of cause and effect? An earlier file showed that the chances of all patterns among a fixed number of random points give the shape of spacetime, not its size. If unlabelled points fall by a Poisson law at a fixed positive density into a finite-volume spacetime that is a continuous positive factor times flat 4D spacetime, the probabilities of all patterns fix it up to isometry, volume included. Whether one large pattern is enough is still open."`

3. `public/visuals/348_poisson_sprinkling_geometry_recovery.svg` L129 & `public/dossier_visuals.js` L2811 (`caption`)
   - **Verbatim (SVG L129):** `"Given finite-volume conformally flat 4D metrics Ω₁·η, Ω₂·η"`
   - **Verbatim (`dossier_visuals.js:L2811`):** `"Special case (E0, standard axioms): fixed ρ>0 unlabelled Poisson law on finite-volume 4D Ω·η derives V₁=V₂ & isometry; law only (Hauptvermutung open); 1+1D & ρ=0 controls."`
   - **Lean mismatch:** Both omit **`continuous, strictly positive`** (`Ω₁, Ω₂ > 0`). *(Note: draft `cold-read-b`'s proposed replacement for L2811 was 186 chars, exceeding the 175-char cap; shortened below to 175 chars.)*
   - **Drop-in replacement:**
     - SVG L129: `"Given finite-volume 4D metrics Ω₁·η, Ω₂·η (continuous Ω₁, Ω₂ > 0)"`
     - `dossier_visuals.js:L2811` (`175/175` chars): `"Special case (E0, standard axioms): fixed ρ>0 unlabelled Poisson law on finite-volume 4D Ω·η (cont. Ω>0) fixes V & isometry; law only (Hauptvermutung open); 1+1D/ρ=0 controls."`

4. `chronicle/milestones.json` L353–354 (`feed.title` & `feed.text`) & L272 (`summary`)
   - **Verbatim (`feed.title` L353):** `"Random points and who can influence whom: the chances of all patterns also give spacetime’s size."`
   - **Verbatim (`feed.text` L354):** `"For a simple family of 4D spacetimes with finite volume. How often no point falls at all tells the volume. It needs the chances of all patterns; whether one large pattern is enough is still an open conjecture."`
   - **Lean mismatch:** `feed.title` and `feed.text` omit Poisson sprinkling (random count), positive density, continuous positive conformal factor, unlabelled patterns, and up to isometry; `summary` L272 already states random count, positive density, and finite volume, and only needs `"continuous positive factor"` and `"up to isometry"`.
   - **Drop-in replacement:**
     - `feed.title` L353 (`104/110` chars): `"Poisson-sprinkled points and causal order: the chances of all unlabelled patterns also fix volume in 4D."`
     - `feed.text` L354 (`244/260` chars): `"Assuming a positive sprinkling density and a finite-volume continuous positive factor times flat 4D spacetime, the probabilities of all unlabelled patterns fix geometry and volume up to isometry. Whether one large pattern suffices remains open."`
     - `summary` L272: add `"continuous positive"` before `"factor times flat"` and `"up to isometry"` after `"Then the size comes out as well"`.

5. `public/data/lab-chain.json` L1979 (`B5.near[1].says`)
   - **Verbatim:** `"a factor times flat 4D, finite volume: from random sprinkling at one density, the chances of all orders without labels fix the spacetime up to isometry, its size included; one single order is not enough"`
   - **Lean mismatch:** Omits `continuous positive` factor, `Poisson`, and `positive` density.
   - **Drop-in replacement:** `"a continuous positive factor times flat 4D, finite volume: from Poisson sprinkling at one positive density, the chances of all unlabelled orders fix the spacetime up to isometry, its size included; one single order is not enough"`

---

## 9. `PP-0510` — `PhysProof/Foundations/Pregeometry/MyrheimMeyer4DPoissonConsistency.lean` (Diagram `349`)

**Verified Lean headline (`MyrheimMeyer4DPoissonConsistency.lean:570–591`):** `poisson_dimension_discrimination_2d_vs_4d` takes flat causal diamonds `D2 : Diamond`, `D4 : Diamond4`, and a strict threshold `hlo : 1/10 < τ`, `hhi : τ < 1/2`, and proves both misclassification probabilities and their sum tend to `0` as `density → ∞`. `deviation_probability_cutoff4` (`L401`) requires `hε : 0 < ε` and `hK : 2 ≤ K`; failure controls require strict `τ < 1/10` (`L652`) or `1/2 < τ` (`L681`).

### (A) Verified Must-Fix Overclaims & Factual Errors (3)

1. **[False / Contradicts Lean]** `plain/foundations.json` L262 (`PhysProof.Foundations.Pregeometry.MyrheimMeyer4DPoissonConsistency.goal`)
   - **Verbatim:** `"Shows that the count of related pairs also works for truly random sprinkling."`
   - **Lean mismatch:** Wrong observable: raw `pairCount4` has expectation `(ρV)²/20`, scaling with density and volume, and does **not** separate 2D from 4D; only the **share / fraction** (`fraction4` vs `MyrheimMeyerPoisson.fraction`) converges to `1/10` vs `1/2` in flat 2D/4D diamonds.
   - **Drop-in replacement:** `"Shows that the share of related pairs also distinguishes flat 4D from flat 2D diamonds under Poisson sprinkling as density grows."`

2. **[False / Contradicts Lean]** `public/visuals/349_myrheim_meyer_4d_poisson_consistency.svg` L125 *(upgraded from draft Should-Fix #5)*
   - **Verbatim:** `"• P(|f₄−1/10| ≥ ε) ≤ P(N₄ < K) + 8/(5Kε²)  (K ≥ 2;  LHS → 0 as ρ → ∞)"`
   - **Lean mismatch:** Omits **`ε > 0`** inside the parenthetical hypotheses `(K ≥ 2; ...)` (`deviation_probability_cutoff4`, `L401`: `hε : 0 < ε`). At `ε = 0` the RHS divides by zero; for `ε ≤ 0` the LHS is `1` and does not tend to `0`.
   - **Drop-in replacement:** `"• P(|f₄−1/10| ≥ ε) ≤ P(N₄ < K) + 8/(5Kε²)  (ε > 0, K ≥ 2;  LHS → 0 as ρ → ∞)"`

3. **[Overclaim]** `dossiers/Foundations/Pregeometry/MyrheimMeyer4DPoissonConsistency.json` L84 (`pedagogy.physical_picture`)
   - **Verbatim:** `"Let it rain on a region of spacetime and note which drop could have influenced which. In two dimensions half of all pairs are related, in four a tenth, because the light cone takes up less of the space. Even the number of drops is left to chance here. The heavier the rain, the closer the share comes to its value."`
   - **Lean mismatch:** `"on a region of spacetime"` is false even in flat Minkowski space (thin spacelike slabs give ~0, tall timelike cylinders give ~1 — only flat causal diamonds give `1/2` and `1/10`); `"half ... a tenth"` states exact values rather than conditioned averages `E[f | N ≥ 2]` (`E[f₄] < 1/10` at every finite intensity); omits convergence **in probability (and in mean)**.
   - **Drop-in replacement:** `"Let points fall by the Poisson law on a flat causal diamond and note which drop could have influenced which. In a flat 2D diamond half of all pairs are related on average (given at least two drops), and in a flat 4D diamond a tenth, because the light cone fills less of the diamond. As the density grows, the share converges in probability and in mean to 1/2 or 1/10, though finite samples still fluctuate."`

### (B) Verified Missing Hypotheses / Should-Fix (5)

1. `dossiers/Foundations/Pregeometry/MyrheimMeyer4DPoissonConsistency.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"Sprinkle points at random into a flat diamond of spacetime and count which pairs are related. With growing density the share of such pairs tells four dimensions from two."`
   - **Lean mismatch:** Omits Poisson sprinkling, strict threshold `1/10 < τ < 1/2`, and convergence in probability (while both errors stay `> 0` at every finite density).
   - **Drop-in replacement:** `"Sprinkle points by a Poisson process into a flat 2D or 4D causal diamond and compute the share of causally related pairs. For any threshold strictly between 1/10 and 1/2, both misclassification probabilities tend to 0 as the density grows (though both stay positive at every finite density)."`

2. `dossiers/Foundations/Pregeometry/MyrheimMeyer4DPoissonConsistency.json` L91 (`pedagogy.try_it`)
   - **Verbatim:** `"A diamond that lasts one unit of time has the volume π/24, about 0.13. At density 1,000 about 131 points fall into it, and about 857 pairs of them are related."`
   - **Lean mismatch:** `π · properTime⁴ / 24` requires **proper time `1`** (not coordinate time `1` for boosted diamonds), and `131` / `857` are **4D expected values (on average)**.
   - **Drop-in replacement:** `"A flat 4D diamond of proper time 1 has volume π/24, about 0.13. At Poisson density 1,000, on average about 131 points fall into it and about 857 pairs of them are related."`

3. `PhysProof/Validation/HeadlineScopeLedger.lean` L3134 (`source`) & `public/data/tags.json` (`PP-0510.scope.source`)
   - **Verbatim:** `"The idea of Myrheim (1978) and Meyer (1988) for random sprinkling: as the density grows, the share of related pairs tells a flat 4D diamond from a flat 2D one, with an error chance that tends to 0"`
   - **Lean mismatch:** Omits `Poisson` sprinkling and strict threshold `τ ∈ (1/10, 1/2)`.
   - **Drop-in replacement (`185/200` chars):** `"Myrheim (1978) & Meyer (1988) for Poisson sprinkling: as density grows, any threshold τ ∈ (1/10, 1/2) on related-pair share separates flat 4D from flat 2D diamonds with error chance → 0"`

4. `plain/foundations.json` L262 (`PhysProof.Foundations.Pregeometry.MyrheimMeyer4DPoissonConsistency.plain`)
   - **Verbatim:** `"Could one find out how many dimensions spacetime has just by knowing which events can influence which? An earlier file showed this for a given number of random points. Here even the number of points is left to chance, as with rain. The denser the points, the more surely the share of related pairs tells four dimensions from two. Some chance of error is left at every density, and the file proves that too."`
   - **Lean mismatch:** Omits **flat causal diamonds only**, strict `1/10 < τ < 1/2`, and that points are placed in a given flat diamond.
   - **Drop-in replacement:** `"Could one tell how many dimensions a spacetime has just from which events can influence which? An earlier file showed this in flat diamonds for a given number of random points. Here the points fall by a Poisson law into a given flat 2D or 4D diamond, so their number is random too. For any threshold strictly between 1/10 and 1/2, the error probability of telling 4D from 2D by the share of related pairs tends to zero as density grows—while staying above zero at every finite density. Curved spacetime and other dimensions are not covered."`

5. `chronicle/milestones.json` L192 (`summary`) & L263–264 (`feed.title` & `feed.text`)
   - **Verbatim (`summary` L192):** `"In flat space with two dimensions, one of space and one of time, half of all pairs are related. With four dimensions it is a tenth, because the light cone takes up less of the space. ... and any threshold between the two tells the dimensions apart with a chance of error that tends to zero. The file also proves the limits: at every finite density an error stays possible, and a threshold outside that range fails."`
   - **Verbatim (`feed.title` L263 / `feed.text` L264):** `"Count which random events can influence which, and two dimensions differ from four."` / `"In flat diamonds, half of all pairs are related in 2D and a tenth in 4D. Now also for a random number of points, as their density grows. At every finite density an error stays possible, and curved spacetime is not covered."`
   - **Lean mismatch:** `summary` L192 omits `"in a causal diamond"` and `"on average"` on sentences 4–5 and omits **strict** inequalities (`1/10 < τ < 1/2`; boundary `1/10` and `1/2` are unproved); `feed.title` L263 says `"Count"` instead of `"share"` and omits flat diamonds; `feed.text` L264 omits `"on average"` and strict threshold range.
   - **Drop-in replacement:**
     - `summary` L192 (edited sentences): `"In a flat causal diamond with two dimensions, one of space and one of time, half of all pairs are related on average; in four dimensions it is a tenth, because the light cone takes up less of the diamond."` ... `"any threshold strictly between 1/10 and 1/2 tells the dimensions apart with a chance of error that tends to zero. The file also proves the limits: at every finite density above zero an error stays possible, and any threshold strictly below 1/10 or strictly above 1/2 fails."`
     - `feed.title` L263 (`90/110` chars): `"From the share of related random points in flat diamonds, two dimensions differ from four."`
     - `feed.text` L264 (`256/260` chars): `"In flat diamonds, half of all pairs are related on average in 2D and a tenth in 4D. Under Poisson sprinkling with growing density, any threshold strictly between 1/10 and 1/2 separates them; errors stay possible at finite density, and curved space is open."`

---

## 10. `PP-0511` — `PhysProof/Foundations/Pregeometry/FullThreeLayerOscillatingSum4D.lean` (Diagram `350`)

**Verified Lean headline (`FullThreeLayerOscillatingSum4D.lean:1609–1611`):** `fullThreeLayerOscillatingAvg4D_tendsto_zero_iff` proves `Tendsto (fun n => ‖∑_{P ∈ fullThreeLayerFinset n} exp(iβ S₄(P))‖ / |fullThreeLayerFinset n|) atTop (𝓝 0) ↔ |Real.cos (2β / √6)| < 1`, where `fullThreeLayerFinset n` is the set of **labelled** partial orders on `Fin n` satisfying **`ThreeLayer.FullThreeLayer P`** (`ThreeLayerOrdersCount.lean:19–25`, strictly smaller than all height-3 / three-layer posets). At resonance (`|cos(2β/√6)| = 1`), `avg = 1` for all `n ≥ 3` (`L1596`). Kleitman–Rothschild (1975) is an external result, not proved in `PhysProof`.

### (A) Verified Must-Fix Overclaims & Factual Errors (6)

1. **[False / Contradicts Lean]** `PhysProof/Validation/TagRegistry.lean` L5432 & `public/data/tags.json` (`PP-0511.label`)
   - **Verbatim:** `"All three-layer orders"`
   - **Lean mismatch:** Actively false: `fullThreeLayerFinset n` contains only **full** three-layer orders (`ThreeLayer.FullThreeLayer`), excluding non-full layered orders and general height-3 posets.
   - **Drop-in replacement (`23/24` chars):** `"Full three-layer orders"`

2. **[False / Overclaim]** `chronicle/milestones.json` L111 (`all-three-layer-orders-cancel.title`)
   - **Verbatim:** `"Quantum phases cancel all three-layer orders together, except at special couplings"`
   - **Lean mismatch:** Two errors: (a) says `"all three-layer orders"` instead of **`all full three-layer orders`**; (b) drops **`against their number`** (sounds like the unnormalized sum vanishes).
   - **Drop-in replacement:** `"4D quantum phases cancel full three-layer orders against their number, except at special couplings"`

3. **[False / Overclaim]** `dossiers/Foundations/Pregeometry/FullThreeLayerOscillatingSum4D.json` L84 (`pedagogy.physical_picture`)
   - **Verbatim:** `"Pick a large causal order at random and it almost surely looks like a sandwich with three layers, not like a spacetime. In quantum theory each order carries a small clock hand, and the hands are added. This file adds the hands of all full sandwiches. They point in so many directions that almost nothing is left, measured against their number."`
   - **Lean mismatch:** **Completely omits the non-resonance hypothesis (`|cos(2β/√6)| < 1`)!** At every resonant coupling `β = kπ√6/2`, all clock hands align (`= 1`) and `avg = 1` for every `n ≥ 3`. Also states Kleitman–Rothschild without attribution.
   - **Drop-in replacement:** `"By Kleitman–Rothschild (1975), a large finite order picked at random almost surely looks like a three-layer sandwich, not like a spacetime. With the 4D Benincasa–Dowker action, each order carries a small clock hand, and the hands are added. This file adds the hands of all labelled full sandwiches: if the coupling is not resonant (|cos(2β/√6)| < 1), almost nothing is left measured against their number; at resonant couplings all hands align and nothing cancels."`

4. **[Overclaim]** `chronicle/milestones.json` L183 (`all-three-layer-orders-cancel.feed.title`)
   - **Verbatim:** `"Most discrete orders look like a sandwich. Their quantum phases cancel, except at special couplings."`
   - **Lean mismatch:** Drops both **`against their number`** and **`full` three-layer orders**.
   - **Drop-in replacement (`101/110` chars):** `"Full three-layer orders cancel against their number with quantum phases, except at special couplings."`

5. **[Overclaim]** `dossiers/Foundations/Pregeometry/FullThreeLayerOscillatingSum4D.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"Almost all large causal orders have three layers. Added up with their quantum phases, each counted once, they cancel strongly against their number, except at special couplings."`
   - **Lean mismatch:** `"they"` refers back to `"three layers"`, dropping **`labelled full`** three-layer orders and the **4D Benincasa–Dowker action**; states Kleitman–Rothschild without attribution.
   - **Drop-in replacement:** `"By Kleitman–Rothschild (1975), almost all large finite orders have three layers. Summing the 4D Benincasa–Dowker phases over all labelled full three-layer orders, each counted once, the sum shrinks exponentially against their number if and only if the coupling is not resonant (|cos(2β/√6)| < 1)."`

6. **[Overclaim]** `plain/foundations.json` L260 (`PhysProof.Foundations.Pregeometry.FullThreeLayerOscillatingSum4D.goal`)
   - **Verbatim:** `"Shows when the most common wrong shapes of spacetime cancel, all of them together."`
   - **Lean mismatch:** Drops **`against their number`** and **`labelled full` three-layer orders** (`"the most common wrong shapes ... all of them together"` overclaims all three-layer/height-3 posets).
   - **Drop-in replacement:** `"Finds the exact coupling condition for all labelled full three-layer orders to cancel against their own number under 4D quantum phases."`

### (B) Verified Missing Hypotheses / Should-Fix (3)

1. `chronicle/milestones.json` L112 (`summary`) & L184 (`feed.text`)
   - **Verbatim (`summary` L112):** `"Orders with other numbers of layers are left out, and nothing shows that orders like a spacetime win."`
   - **Verbatim (`feed.text` L184):** `"The sum over all full three-layer orders, each counted once, becomes small against their number exactly when the coupling isn’t resonant. Whether orders like a spacetime then win is still open."`
   - **Lean mismatch:** Both omit that **non-full height-3 orders** are excluded, and omit `labelled` (in `feed.text`) and `4D Benincasa–Dowker action`.
   - **Drop-in replacement:**
     - `summary` L112: name `"the four-dimensional Benincasa–Dowker action"` and replace `"Orders with other numbers of layers are left out"` with `"Non-full three-layer orders, orders with other numbers of layers, and unlabelled orders are left out"`.
     - `feed.text` L184 (`248/260` chars): `"Added over all labelled full three-layer orders with the 4D action, each counted once, the sum shrinks against their number exactly away from resonant couplings. Other layer counts, non-full three-layer orders, and whether spacetimes win stay open."`

2. `dossiers/Foundations/Pregeometry/FullThreeLayerOscillatingSum4D.json` L69 (`where_idealization_breaks[0]`)
   - **Verbatim:** `"Orders with other numbers of layers and orders without labels are left out."`
   - **Lean mismatch:** Also excludes **non-full height-3 (three-layer) orders**.
   - **Drop-in replacement:** `"Non-full height-3 orders, orders with other numbers of layers, and unlabelled orders are left out."`

3. `dossiers/Foundations/Pregeometry/FullThreeLayerOscillatingSum4D.json` L97 (`counterfactuals[0].what_breaks_if_dropped`)
   - **Verbatim:** `"At a phase of a full turn per link all hands point the same way, and the sum equals the number of orders."`
   - **Lean mismatch:** Resonance holds at **any integer multiple** of a full turn per link (`4β/√6 = 2πk, k ∈ ℤ`), and `avg = 1` requires `n ≥ 3` (`L1596`; for `n < 3`, `|Full₃(n)| = 0` and `avg = 0`).
   - **Drop-in replacement:** `"Whenever the phase per link is an integer multiple of a full turn (4β/√6 = 2πk, k ∈ ℤ), every phase equals 1, so the sum equals the number of orders and the normalized ratio stays 1 for all n ≥ 3."`

---

## 11. `PP-0512` — `PhysProof/Foundations/Pregeometry/FullThreeLayerVsTwoDimBound.lean` (Diagram `351`)

**Verified Lean headline (`FullThreeLayerVsTwoDimBound.lean:442–444`):** `minkowskiTwoOscillatingToFullSumRatio_tendsto_zero_of_abs_cos_eq_one` takes `maxK : ℕ`, `β : ℝ`, and `hβ : |Real.cos (bd4CouplingAngle β / 2)| = 1`, and proves `‖∑_{2D} e^{iβS₄}‖ / ‖∑_{Full₃} e^{iβS₄}‖ → 0` as `n → ∞` (using the **4D** Benincasa–Dowker action on **labelled** orders on both sides; also proved for `EmbedsInProduct d`). Off-resonance theorems (`L469`, `L509`, `L550`, `L570`, `L615`) compare upper bounds `u(n) · |Full₃(n)|` against the flat-2D / `d`-product **counts**, with `superexponential_necessary_against_minkowskiTwoOrderCount` (`L509`) requiring **`hu : ∀ᶠ n, 0 ≤ u n`** and **`hdom : ∀ᶠ n, u n * |Full₃| ≤ C * |2D|`**. Flat 4D Minkowski causal orders are **not** formalized or compared.

### (A) Verified Must-Fix Overclaims & Factual Errors (4)

1. **[False / Contradicts Lean]** `public/visuals/351_full_three_layer_vs_two_dim_bound.svg` L44 *(upgraded from draft Should-Fix #4)*
   - **Verbatim:** `"u(n)|Full₃| ≤ C|2D| ⇒ u(n)/rⁿ → 0 (∀ r > 0)"`
   - **Lean mismatch:** Strictly false without **`0 ≤ u(n)`** and **`eventually`** (`L509–514`). For `u(n) = -1`, `u(n)|Full₃| ≤ 0·|2D|` holds for all `n`, yet `u(n)/rⁿ = -1/rⁿ` never tends to `0` for any `0 < r ≤ 1`. (Right panel L137–138 already includes both conditions.)
   - **Drop-in replacement:** `"0 ≤ u(n), u(n)|Full₃| ≤ C|2D| ev. ⇒ u(n)/rⁿ → 0 (∀ r > 0)"`

2. **[Overclaim]** `chronicle/milestones.json` L103 (`three-layers-against-flat-spacetime.feed.title`)
   - **Verbatim:** `"Can quantum phases make spacetime win against layered orders? At special couplings they can’t."`
   - **Lean mismatch:** Conflates flat **2D** orders with (4D) `"spacetime"` and `"layered orders"` with **full three-layer orders**; does not prove 4D spacetime orders lose at resonant couplings.
   - **Drop-in replacement (`88/110` chars):** `"At special couplings, full three-layer orders outweigh all orders that fit into flat 2D."`

3. **[Overclaim]** `plain/foundations.json` L261 (`PhysProof.Foundations.Pregeometry.FullThreeLayerVsTwoDimBound.goal`)
   - **Verbatim:** `"Shows how much stronger a proof must be before spacetime can win."`
   - **Lean mismatch:** Conflates flat 2D / `d`-product counts with `"spacetime"`, and conflates the decay rate needed for an upper bound `u(n)|Full₃(n)| ≤ C|2D(n)|` with what is needed `"before spacetime can win"`.
   - **Drop-in replacement:** `"Shows that labelled full three-layer orders outweigh flat 2D ones at resonant couplings, and how fast an upper bound on them must fall to drop below the flat 2D count."`

4. **[Overclaim]** `dossiers/Foundations/Pregeometry/FullThreeLayerVsTwoDimBound.json` L84 (`pedagogy.physical_picture`)
   - **Verbatim:** `"Two groups of orders compete. The sandwiches with three layers are far more numerous, the orders of a flat spacetime are few. Quantum phases could still make the sandwiches cancel. At special couplings all phases agree, so nothing cancels and the sandwiches win. Elsewhere they do cancel in part, but the bound proved so far is far too weak to say who wins."`
   - **Lean mismatch:** `"the orders of a flat spacetime are few"` omits **`flat 2D`** (Lean proves `|2D(n)| ≤ n^{2n}`, not a bound on flat 4D spacetime orders); drops **`full`** and `labelled` on three-layer orders; omits **4D Benincasa–Dowker phases on both sides** and **`as n grows`** (at `n = 3`, flat 2D outnumbers full 3-layer).
   - **Drop-in replacement:** `"Two groups of labelled orders compete, both weighted by 4D Benincasa–Dowker phases. The full sandwiches with three layers are far more numerous, while orders that fit into flat 2D spacetime are few (at most n^(2n)). At special resonant couplings all phases equal 1, so nothing cancels and the full sandwiches outweigh flat 2D orders as n grows. Away from resonance the full sandwiches cancel in part against their own number, but the exponential bound proved so far is too weak to decide who wins."`

### (B) Verified Missing Hypotheses / Should-Fix (7)

1. `dossiers/Foundations/Pregeometry/FullThreeLayerVsTwoDimBound.json` L15 (`summary.plain_thesis`)
   - **Verbatim:** `"At special couplings the orders with three layers outweigh all orders that fit into flat 2D spacetime, phases included. At other couplings an exponential bound is too weak to decide."`
   - **Lean mismatch:** Drops `full`, `labelled`, `as n grows`, `4D Benincasa–Dowker phases on both sides`, `r > 0`, and that the off-resonance comparison is against the flat-2D **count**.
   - **Drop-in replacement:** `"For labelled orders weighted by 4D Benincasa–Dowker phases, at resonant couplings (|cos(2β/√6)| = 1) the full three-layer sum outweighs the flat 2D sum as n grows. Off resonance, any rⁿ (r > 0) or 2^(−cn²) (c < 1/4) bound on the full three-layer average stays too weak to beat the flat 2D count."`

2. `dossiers/Foundations/Pregeometry/FullThreeLayerVsTwoDimBound.json` L29 (`epistemic_audit.audit_notes`)
   - **Verbatim:** `"Standard axioms only. The file also finds the threshold: a bound like 2^(-c n²) is too weak for c below 1/4 and strong enough for c above 1/4."`
   - **Lean mismatch:** `"strong enough for c above 1/4"` omits *against what*: `L615` proves `2^{-cn²}·|Full₃(n)| / |2D(n)| → 0` against the flat-2D **count** `|2D(n)| ≥ 1`, not against the unknown off-resonance 2D oscillating sum.
   - **Drop-in replacement:** `"Standard axioms only. The file also finds the threshold against the flat 2D count: 2^(-c n²)·|Full₃(n)| still outgrows |2D(n)| for c < 1/4, and tends to 0 (hence drops below |2D(n)| ≥ 1) for c > 1/4."`

3. `dossiers/Foundations/Pregeometry/FullThreeLayerVsTwoDimBound.json` L105 (`counterfactuals[1].what_breaks_if_dropped`) *(promoted from draft Minor Note #1)*
   - **Verbatim:** `"For three points all 19 orders fit into flat 2D, and just 6 of them have three layers."`
   - **Lean mismatch:** Although `19` is mathematically true (OEIS A001035(3)), **`19` is not proved or recorded in Lean** (`witness_resonant_couplings_threeLayer_outweighs_minkowskiTwo` `L627` proves only `1 ≤ minkowskiTwoOrderCount 3 ∧ threeLayerCount 3 = 6`). Per `physproof-live/AGENTS.md`, unrecorded numbers should not be presented as proved results.
   - **Drop-in replacement:** `"For three points Lean records 6 full three-layer orders and at least 1 flat-2D order (all 19 labelled 3-point posets fit into flat 2D, though the exact count 19 is not formalized here), so the three-layer domination only sets in as n grows."`

4. `chronicle/milestones.json` L31 (`title`), L32 (`summary`), & L104 (`feed.text`)
   - **Verbatim (`title` L31):** `"At special couplings, layered orders outweigh flat two-dimensional ones, phases included"`
   - **Verbatim (`feed.text` L104):** `"There, three-layer orders outweigh all that fit into flat 2D. At other couplings our bound is too weak to decide, and the file proves how strong a better one must be. The comparison with 4D spacetime is open."`
   - **Lean mismatch:** L31 says `"layered orders"` instead of `"full three-layer orders"`; L32 omits `"positive"` (`0 < r`), `"labelled"`, and that the 4D Benincasa–Dowker action is used on the flat-2D side too (and `"With 25, 50 and 25 points in the layers alone"` should clarify `"across all labelled splits of sizes 25, 50 and 25"`, since one fixed split gives `≈ 3.8 × 10⁷⁵²`, whereas all splits give `≈ 4.8 × 10⁷⁹⁵ > 10⁷⁹⁰`); L104 drops `"full"`.
   - **Drop-in replacement:**
     - `title` L31: `"At special couplings, full three-layer orders outweigh flat two-dimensional ones, 4D phases included"`
     - `summary` L32: add `"labelled orders"`, `"using the four-dimensional Benincasa–Dowker action on both sides"`, `"across all labelled splits of sizes 25, 50 and 25"`, and `"a fixed positive number to the power n"`.
     - `feed.text` L104 (`238/260` chars): `"Using 4D quantum phases on both sides, labelled full three-layer orders outweigh flat 2D ones at resonant couplings. Elsewhere our bound is too weak to decide, and we prove how strong a bound must be against the 2D count. Flat 4D is open."`

5. `plain/foundations.json` L261 (`PhysProof.Foundations.Pregeometry.FullThreeLayerVsTwoDimBound.plain`)
   - **Verbatim:** `"Most discrete orders look like a sandwich of three layers and not like spacetime. Quantum phases can cancel them, but is that enough? This file compares them with the orders that fit into a flat spacetime with one space dimension. At special couplings the sandwiches win clearly. At all others the bound proved so far is far too weak to decide, and the file says how strong a better one must be. The comparison with four-dimensional spacetime is open."`
   - **Lean mismatch:** `"Quantum phases can cancel them"` drops `"against their number"`; drops `full`, `labelled`, `as n grows`, `4D phases on both sides`, and flat-2D **count** comparison; unattributed Kleitman–Rothschild.
   - **Drop-in replacement:** `"By Kleitman–Rothschild (1975), most large discrete orders look like a three-layer sandwich, not like spacetime. Quantum phases cancel labelled full three-layer orders against their own number away from resonance, but is that enough? Using 4D phases on both sides, this file compares them with labelled orders that fit into flat 2D spacetime. At resonant couplings the full sandwiches outweigh the flat 2D ones as n grows. Away from resonance the exponential bound proved so far is too weak to beat the flat 2D count, and the file proves how strong a better bound must be (about 2^(−n²/4)). The comparison with 4D spacetime is open."`

6. `PhysProof/Validation/TagRegistry.lean` L5438 & `public/data/tags.json` (`PP-0512.label`) *(short-label precision polish)*
   - **Verbatim:** `"Three layers and flat 2D"`
   - **Lean mismatch:** Drops `"full"` (unlike `PP-0511`'s `"All three-layer orders"`, this does not state `"All"` and sits beside `HeadlineScopeLedger:L3148`, so kept as Should-Fix rather than Must-Fix).
   - **Drop-in replacement (`23/24` chars):** `"Full 3-layer vs flat 2D"`

7. `PhysProof/Foundations/Pregeometry/FullThreeLayerVsTwoDimBound.lean` L5 (header) & `public/dossier_visuals.js` L2835 (`caption`)
   - **Verbatim (`header` L5):** `/-! Full 3-Layer Sum vs 2D Orders — At |cos(2β/√6)|=1, 3-layer sums outweigh 2D/d-product counts & sums; off resonance, r^n or 2^{-cn²} (c<1/4) bounds do not decide it (c>1/4 drops < 2D count). Other layers, true rate & continuum open. -/`
   - **Verbatim (`dossier_visuals.js:L2835`):** `"Special case (E0, standard axioms): 3-layer sums outweigh flat-2D at |cos(2β/√6)|=1; off resonance, r^n & c<1/4 bounds do not decide it (need 2^(-n²/4)); rivals not 4D."`
   - **Lean mismatch:** Both shorten `full 3-layer` to `3-layer` and omit `r > 0` next to `r^n`; L2835 writes `(need 2^(-n²/4))` whereas the boundary `c = 1/4` is unproved and `c > 1/4` is proved to drop below `|2D|`.
   - **Drop-in replacement:**
     - Header L5 (`232/240` chars): `/-! Full 3-Layer Sum vs 2D Orders — At |cos(2β/√6)|=1, full 3-layer 4D BD sums outweigh flat-2D/d-product sums; off resonance, r^n (r>0) & 2^{-cn²} (c<1/4) bounds fail to decide vs count (c>1/4 drops < |2D|). 4D & true rate open. -/`
     - `dossier_visuals.js:L2835` (`172/175` chars): `"Special case (E0, standard axioms): full 3-layer sums outweigh flat-2D at |cos(2β/√6)|=1; off resonance, r^n (r>0) & c<1/4 bounds fail vs |2D| (c>1/4 drops < |2D|); not 4D."`

---

## Disputed / Downgraded from Drafts & Errata Corrected

To keep the action list 100% high-signal and free of stale references or false positives, the following draft items were **rejected, downgraded, or corrected** during verification against `20513b8f` and `0605b0cd1`:

### 1. Rejected / Downgraded Draft Items (Not Actionable Overclaims)
1. **`PP-0503` `public/dossier_visuals.js` L2762 (`title`) & SVG 342 L4 (`cold-read-a` Should-Fix #4) — Downgraded to optional polish:** `"Equal-charge 5D extremal black-hole metric solves Einstein–Maxwell iff 2κq² = 3"` is accurate and sits immediately above caption L2763 and SVG L6–7, which both state `exterior chart (r > 0)` and `hand-chosen A₀ = q/H`.
2. **`PP-0502` `public/data/lab-chain.json` `L01.scope` & `L01.plain` (`cold-read-a` Should-Fix #6) — Partially disputed:** The draft claimed these hide local turns, conditional ball states, and mirroring completely; on the same `L01` card, `L01.assumes` (L50–54) explicitly lists local turns, local tomography, and conditional ball states, and `L01.gap` (L56) explicitly lists mirroring. Softened to adding `"finite"`, `"3-ball"`, and `"up to closure and mirroring"` in `L01.scope`/`L01.plain`.
3. **`PP-0506` SVG 345 L108 (`"Matter energy (T₀₀ > 0, G > 0): only then do the obstructions apply."`, `cold-read-a` Minor Note #4) — Rejected:** `G > 0` is strictly narrower than `G ≠ 0` (for Obstruction #2) and exact for Obstructions #1 and #3; not an overclaim.
4. **`PP-0508` `"Unequal three-charge ..."` in SVG 347 L4 & `dossier_visuals.js` L2802 (`cold-read-b` Minor Note #5) — Downgraded to non-issue:** Narrower than `r₁, r₅, r_N > 0` (not an overclaim) and accurately highlights the extension beyond `PP-0503`.
5. **`PP-0509` SVG 348 L123 (`Bombelli–Lee–Meyer–Sorkin (1987)`) & `PP-0511` SVG 350 L132 (`Kleitman–Rothschild (1975)`) (`cold-read-b` Minor Notes) — Downgraded to registry-alignment polish:** Unlike `Wald (1984)` in SVG 345 L84 (absent from `references.bib`), both `Bombelli1987` and `KleitmanRothschild1975` exist in `references.bib` and are directly relevant; only optional if aligning SVG footers strictly with `TagRegistry` `add_to_lit_ref` keys (`Zeeman1964`, `CarlipCarlipSurya2023`).
6. **`PP-0509` `lab-chain.json` L1964 (`"paper of 2025"`, `cold-read-b` Minor Note #4) — Downgraded to trivial year consistency:** `Braun2026Reconstruction` was posted on arXiv in July 2025 (`arXiv:2507.01907`) and published in CQG in 2026; harmonizing to `"2026"` is purely stylistic.
7. **`PP-0509` `chronicle/milestones.json` L272 (`summary`, part of `cold-read-b` Should-Fix #5) — Narrowed:** L272 already states random point count, positive density, finite volume, and fixed-`k` insufficiency; only `"continuous positive factor"` and `"up to isometry"` are missing.
8. **`PP-0512` SVG 351 L153 (earlier draft branch `"holds only at"`) — Confirmed already fixed in `20513b8f`:** Already reads `"resonant domination is proved only at |cos(2β/√6)| = 1"`.

### 2. Draft Errata Fixed in This Report (Stale Line Numbers & Broken Replacement)
- **Broken replacement cap caught:** `cold-read-b` (`PP-0509` Should-Fix #4) proposed a **186-char** caption for `public/dossier_visuals.js` L2811, exceeding the hard **175-char** test limit (`tests/burst_l05_dossier.test.mjs:193`). Shortened to `175/175` chars above.
- **Line shifts between `8bfa0068` and `20513b8f` (`v0.19.144`):**
  - `chronicle/milestones.json`: `all-three-layer-orders-cancel` shifted L31/32/103/104 → **L111/112/183/184**; `random-rain-tells-two-dimensions-from-four` L112 → **L192**; `random-points-give-the-size-of-spacetime` L192/273/274 → **L272/353/354**; `round-bodies-and-a-choice-of-coordinates` L281/282/353 → **L361/362/437**; `quantum-bits-in-a-row` L448/527 → **L527/614**.
  - `plain/foundations.json`: `PP-0510` shifted L261 → **L262**; `PP-0509` shifted L280 → **L281**.
- **Off-by-one / wrong line citations in drafts:**
  - `HeadlineScopeLedger.lean`: `PP-0504` source L3091 → **L3092**; `PP-0507` grade L3113 → **L3114**; `PP-0508` grade L3120 → **L3121**; `PP-0509` source L3126 → **L3127**; `PP-0510` source L3133 → **L3134**.
  - `TagRegistry.lean`: `PP-0511` L5431 → **L5432**.
  - `public/data/lab-chain.json`: `L01.plain` L52 → **L110**.
  - `public/visuals/349_myrheim_meyer_4d_poisson_consistency.svg`: `r > 0` cited as L197 (file has 148 lines) → **L124**.
  - Lean source decls in `0605b0cd1`: `TwoCoherentWaveRelativeEntropy.lean` headline L1562 → **L1484**, convergent-area theorem L1577 → **L1504**, `diff_supp_left_eq_zero` L840 → **L857**; `ThreeCharge5DSupergravity.lean` `no_pure_radial_electric_maxwell_for_unequal_charges` L3002 → **L3041**; `PoissonSprinklingGeometryRecovery.lean` `fixed_k_unlabelled_not_enough_for_isometry` L1266 → **L1313**.
