# Round 6 Technical Plan — Verified Engineering Blueprint (`B6`, `B9`, `L07`, `L10` / `J04`, `L18`)

**Date:** 2026-12-30 UTC  
**Verified Baseline:** `PhysProof` @ `0605b0cd1` (including `PP-0502`..`PP-0512`) · `physproof-live` (`v0.19.144`) @ `20513b8f` (`public/data/lab-chain.json`)  
**Document Type:** Engineering Blueprint (planning synthesis; zero Lean or proof edits in this document)

**Charter & Scope Boundaries Applied Throughout:**
- **Truth over cosmetics:** Lean proves what follows from explicit assumptions; it never proves nature obeys them. A Round 6 theorem counts as real progress only when it discharges or weakens an assumption, sharpens a threshold, joins disconnected formalizations onto shared objects, or proves an obstruction showing a hoped-for route fails as stated.
- **Hands off the numerical size of $\sigma$ (`L10`):** A separate thread owns the size of the entropy-per-area factor $\sigma$. Existing `main` results on $\sigma$'s scale are cited purely as neutral ground truth; every Round 6 `L10`/`J04` target addresses independent structural gaps.
- **No rescue of `H15`–`H17` and no execution of `H18` (`L18`):** `H15`–`H17` stay permanently closed; `H18` (Everpresent $\Lambda$ Model 2) stays locked pre-registration awaiting a separate empirical lane.

---

## Verification Audit Notes (Discrepancies Caught and Corrected from Drafts)

Independent mechanical symbol checking against `PhysProof` @ `0605b0cd1`, pure-Python numerical/symbolic verification, and primary-record citation checks caught and corrected **13 concrete errors** across the two draft plans:

1. **`B6-A` sign error in $|Z_{\le 3\text{-QL}}^{\mathrm{link}}(n, -1)|$ (FIXED):** The draft wrote $|Z_{\le 3\text{-QL}}^{\mathrm{link}}(n, -1)| = 2^n - 2 + (-1)^n$ alongside the correct signed identity $Z_{\le 3\text{-QL}}^{\mathrm{link}}(n, -1) = -(-2)^n + 2(-1)^n + 1$ ($n \ge 1$). Exact enumeration for $n = 1, \dots, 8$ gives $Z(n, -1) = 1, -1, 7, -13, 31, -61, 127, -253$, so the true modulus is **`2^n - 2 - (-1)^n`** for all $n \ge 1$ (`2^n - 2 + (-1)^n` was off by $\pm 2$ for every $n \ge 1$ and gave $-1$ at $n = 1$).
2. **`B6-B` wrong interference explanation for $\Phi(R; \pi) = 2^{b/2}$ and missing hypotheses (FIXED):** For disjoint 2-element blocks $U_x$ partitioning $B$, each block sums to $(-1) + 2(+1) + (+1) = +2$ because $|T \cap U_x| \in \{0, 2\}$ **cancel pairwise** ($-1 + 1 = 0$), while the two $|T \cap U_x| = 1$ picks constructively interfere (the draft inverted this as "picking $0$ or $2$"). Also added the missing hypotheses `3 ≤ maxK` and `Fintype.card α` (reducing to `|A|+|B|+|C|` when `A ∪ B ∪ C = Finset.univ`) to `layeredOscillatingSum4D_eq_R_factorization`.
3. **`B9-A1` Theorem 3 fatal boundary-evaluation bug causing divergence to $+\infty$ (FIXED):** The draft passed `D.indicator (fun _ => (1 : ℝ))` to `sprinkledOperator (ρ : ℝ) φ x s` for `D = openInterval p x`. Because `openInterval p x` is **open** (`‖x.2 - x.2‖ < x.1 - x.1` is false), `x ∉ D` and `(D.indicator 1) x = 0`, which drops the `-1` term in `sprinkledOperator` and causes the expectation to **diverge as $+(4/\sqrt{6})\sqrt{\rho} \to +\infty$**! Fixed to `fun _ => (1 : ℝ)` (or `(insert x D).indicator (fun _ => 1)`), since `μD = (deSitter4Measure H).restrict D` already restricts the sprinkling to `D` while setting `φ x = 1` at the tip. Verified numerically to converge cleanly to $-6 H^2 = -R/2$.
4. **`B9-A1` Theorem 4 hidden non-upright / tilted-diamond gap (FIXED):** For generic interior points $y \in K \subset D$ ($y.2 \ne x_0.2$), $D \cap \mathrm{chronologicalPast}\;y = \mathrm{openInterval}\;p\;y$ is a **tilted** diamond, not upright, so Theorem 4 is **not** a trivial 20-line corollary of the upright-only Theorem 3. Verified analytically and numerically ($d = 0.8$, $\rho = 10^3 \dots 10^7 \to -5.980 \to -6.000$) that the directional cutoff $v_{\max}(\sigma, \cos\theta)$ stays real-analytic at $\sigma = 0$ with $v_{\max}(0, \cos\theta) = (T^2 - d^2)/(T - d\cos\theta) > 0$, so `Tail_tilted(σ)` remains real-analytic at $\sigma = 0$ (zero $\ln\sigma$ terms) and is still annihilated to uniform $O(\rho^{-1/2})$ by the three zero moments of `layerKernel`. Upgraded `B9-A1` Theorem 3 to cover **general (possibly tilted) diamonds** `openInterval p x`.
5. **`B9-B1` $4\times$ constant error in flat 4D Alexandrov diamond joint volume (FIXED):** The draft stated $\lim_{\rho\to\infty}\rho^{-1/2}\mathbb{E}[S_{\mathrm{BD}}^{(4)}] = \mathrm{Vol}_2(\mathcal{J}^{(2)}) = \pi\tau^2$ for a flat 4D Alexandrov diamond of proper-time height **$2\tau$**. A diamond of height $2\tau$ has waist radius $\tau$ and joint area **$4\pi\tau^2$** (confirmed numerically against `benincasaDowkerAction 4`: $\lim \rho^{-1/2}\mathbb{E}[S_{\mathrm{BD}}^{(4)}]/\tau^2 = 12.56637\dots = 4\pi$; height $\tau$ has waist radius $\tau/2$ and area $\pi\tau^2$).
6. **`L07-1` mathematically false free-scalar HSMI witness `rightWedge 1` (FIXED):** `HaagKastler.lean:75` defines `rightWedge a = {x | |x 0| < x 1 - a}`, a **spacelike** shift along $(0, 1, 0, 0)$ (`x_+ > 1 ∧ x_- > 1`). Under `xBoost s` ($x_\pm \mapsto e^{\pm s} x_\pm$), EVERY nonzero boost ($s > 0$ or $s < 0$) exits `rightWedge 1`, so `rightWedge 1 ⊆ rightWedge 0` is **not** an HSMI for either sign of $t$. Fixed to the **null-shifted** wedge $W_+ := \mathrm{rightRindlerWedge} + (1, 1, 0, 0) = \{x \mid x_1 + x_0 > 2 \wedge x_1 - x_0 > 0\}$, and verified all five signs (1)–(5) directly against `BisognanoWichmannFreeScalar.lean`, `FreeScalarVacuumAlgebraNet.lean`, `FockAntiunitaryTranslations.lean`, `PhaseMultiplicationOnL2.lean`, and `StonesTheorem.lean` (`U.generator = 2π(H + P_1) ≥ 0`).
7. **`L07-1` finite-dim no-go verified airtight:** Confirmed mathematically that in finite dimension, every linear subspace is closed, so `SN.cyclic` forces `SN.M · Ω = H`, and `SM.separating` with `SN.M ⊆ SM.M` then forces `SN.M = SM.M` directly (without even needing `SM.cyclic` or `SN.separating`).
8. **`L10-2` convex-lens monotonicity verified true + indexing slip corrected (FIXED):** Confirmed `s(B ∩ (B + v)) ≤ s(B)` holds unconditionally from `IsRegionEntropy` alone via the nonnegative concave sequence $a_n = s(B_n)$ on $\mathbb{N}$; fixed the draft's indexing slip ($B_1 \cap (B_1 + v) = B_0$, not $B_0 + v$, while $B_n \cap (B_n + v) = B_{n-1} + v$ holds for all $n \ge 2$; both yield $a_{n+1} + a_{n-1} \le 2 a_n$ via `shift`). Also algebraically verified the GHZ half-space injection claim.
9. **`L18-2` bound verified + misleading theorem name fixed (FIXED):** Verified `Ω_{m0} = (1 - tanh(ω̂(0)))/(1 + a_eq) ∈ (0, 2/(1 + a_eq))` (catching `scout-2`'s `(0, 1)` error) and `q(λ) = 1/2 - (1 + tanh ω̂) ω̂' / 2`, and renamed `model2_strictly_pos_and_matter_fraction_in_unit_interval` to `model2_strictly_pos_and_matter_fraction_bounds`.
10. **Phantom Lean declarations & missing arguments removed/fixed (FIXED):** Replaced phantom `Sᵥₙ_uniform_eq_log_card` with `Sᵥₙ_ofClassical` (`VonNeumann.lean:58`) + `ProbDistribution.Hₛ_uniform` (`Prob.lean:238`); replaced phantom `U.generator.apply x` with `U.generator ⟨x, hx⟩` (`UnboundedOperator/Basic.lean:26`); replaced non-existent `(wedgeStandardModularData m hm).toCyclicSeparatingData` with direct `CyclicSeparatingData` construction + `KMSModularFlowUniqueness.standardModularData_unitary_eq`; added missing `(hQ : 1 ≤ Q)` to `microcanonicalState` for `Extremal5DBlackHoleCounting.stateCount_pos`; removed `by sorry` from the `DirectionalEncoding` signature; noted `Sᵥₙ_strong_subadditivity` is in `PhysProof/QuantumInfo/SSA.lean:263` (not `VonNeumann.lean`).
11. **Lean namespace & file/line mismatches corrected (FIXED):** `PhysProof.CoordinateCurvature.scalarCurvature` (not `ContractedBianchi.scalarCurvature`), `PhysProof.EinsteinFromClausius.einstein_equation_iff_clausius_and_conservation` (not `ClausiusEinsteinEquivalence.*`), `PhysProof.eqg_lower_bound_linear` (not `LorentzViolationGRBTest.*`), `PhysProof.Pregeometry.{tensorNetwork_contraction_min_cut_bound, perfectTensor_entropy_eq_min_cut}` (not `TensorNetwork.*` / `PerfectTensorEntropy.*`), `FullThreeLayer` in `ThreeLayerOrdersCount.lean:23`, `OneSurfaceFactor.exists_factor` at `L247` (not `L243`), `QuadraticQCALIV.linear_lag_photon_pair_diagonal_gt_lhaaso_limit` at `L1326` (not `L1330`), and `CurvedNullToTensor.minkowskiMat` in `PhysProof/Physics/Gravity/CurvedNullToTensor.lean:877`.
12. **Baseline updated to `0605b0cd1` / `20513b8f` (FIXED):** Updated `B6` `lab-chain.json` ground truth to include the `0.19.144` (`PP-0512`) gap text.
13. **Citation ledger corrections (FIXED):** `DowkerGlaser2013` (`arXiv:1305.2588`) is NOT in `references.bib` (`references.bib` holds `Glaser2013CausalSetAction`, Glaser & Surya PRD 88 124026); verified `1305.2588` directly via arXiv/CQG. Corrected author initial for `arXiv:2407.03395` from `M. Moradi` to **`H. Moradi`** (Heidar Moradi).

---

## Executive Summary & Projected Map Impact

| Step | Current `lab-chain.json` Status (`20513b8f`) | Smallest Real Round 6 Theorem(s) | Honest Projected Status After Round 6 | Unclosed Mathematical Walls |
| :--- | :--- | :--- | :--- | :--- |
| **`B6`** | `missing` (`PP-0512` proves sharp $c = 1/4$ barrier on `FullThreeLayer`) | **`B6-A`:** Exact multinomial closed form for link-action oscillating sum over canonical $\le k$-quasi-layered orders $\mathcal{Q}_n^{\mathrm{can},\le k}$, quadratic-exponent collapse $\|Z_{\le k\text{-QL}}^{\mathrm{link}}\| \le (2k-1)^n$ for $\cos(\beta c_4) \le -1/2$, superexponential suppression $(2k-1)^n/n! \to 0$ vs `minkowskiTwoOrderCount n ≥ n!`, and exact $\theta = \pi$ growth witness $|Z_{\le 3\text{-QL}}^{\mathrm{link}}(n,-1)| = 2^n - 2 - (-1)^n$.<br>**`B6-B`:** Obstruction formalizing the $(3/4)^b$ raw triangle-inequality floor and exact $R$-factorization of `layeredOscillatingSum4D` (with the $\theta = \pi$ single-$R$ growth witness $|\Phi(R; \pi)|^c = 2^{ac}$). | `special case` (link action on canonical $\le k$-QL orders beats `minkowskiTwoOrderCount`; full 4D BD action stays `missing` with proved obstruction) | Full 4D BD action ($N_1, N_2, N_3$) cancellation across $R$; non-layered bad posets & "KR + dust"; missing lower bound on $|Z_{\text{4D-manifold}}|$; unlabelled `|Aut(P)|` weighting; hand-inserted $d=4$ and coupling window. |
| **`B9`** | `missing` (flat 4D d'Alembertian, curved 2D corner-only action, and smooth single-patch `EinsteinHilbertVariation` stand apart) | **`B9-A1`:** Exact non-perturbative 4D curved Benincasa–Dowker tip limit on general (upright or tilted) causal diamonds `openInterval p x` in flat-slicing 4D de Sitter (`g = (-Ht)^{-2}η`, $R = 12 H^2$), proving $\mathbb{E}[B_\rho^{(4)}(1)(x)] \to -\frac{1}{2}\,\mathrm{CoordinateCurvature.scalarCurvature}(g_{\mathrm{dS}_4}, \mathrm{event4ToCoordinates}\;x)$ with zero limit-swap heuristics, plus compact interior bulk integration recovering `EinsteinHilbertVariation.ehActionOn K (deSitter4Metric H)`.<br>**`B9-A2` / `B9-B1` (Stage-2):** Smooth $\phi$ on $\mathrm{dS}_4$ and exact flat 4D Alexandrov diamond joint-volume limit $\rho^{-1/2}\mathbb{E}[S_{\mathrm{BD}}^{(4)}] \to 4\pi\tau^2$ (height $2\tau$). | `special case` (4D curved mean curvature density & interior bulk EH integral recovered in $\mathrm{dS}_4$, joined to `ContractedBianchi` / `EinsteinHilbertVariation`; full 4D curved action & discrete variation stay `missing`) | Diverging single-sprinkling fluctuations without smearing; general curved 4D spacetimes with caustics & strong curvature; timelike-boundary $\ell^{-1}$ divergence & GHY-vs-joint mismatch; discrete variation over $\Omega_n$ without assuming $(M, g)$. |
| **`L07`** | `assumed` | **`L07-1`:** Wiesbrock–Borchers half-sided modular inclusion (`HSMI`) $\implies$ positive-energy translation group & chiral net, null-shifted free-scalar witness $W_+ = W_R + (1,1,0,0)$, and finite-dim Type-I no-go (`no_proper_cyclic_separating_subalgebra_finite_dim`).<br>**`L07-2`:** Müller–Masanes directional encoding (`1206.0630`) + Höhn–Müller PSD-cone rigidity (`1412.8462`) $\implies$ `SO(3)` / `RestrictedLorentzGroup`. | Stays `assumed` (deepest cut remains); shrinks operator-algebraic & kinematic gaps and locates the finite-dim Type-I vs Type-$\mathrm{III}_1$ wall in the kernel | No derivation of a 4D Lorentzian manifold + interacting local QFT from finite-dim `L01` qubits; mass $m$ and coupling $G$ stay underdetermined (`l07_mass_and_coupling_underdetermined_by_causal_cone`). |
| **`L10` + `J04`** | `assumed` (`J04` open; **hands off $\sigma$'s size**) | **`L10-1`:** Harlow finite-dim OAQEC (`1607.03901`) $\implies$ exact quantum RT formula `Sᵥₙ(ρ_A) = Tr(ρ L_A) + S_alg(ρ, M)` with state-dependent central area operator `L_A` + JLMS.<br>**`L10-2`:** Free convex-lens monotonicity `s(B ∩ (B+v)) ≤ s(B)` from `IsRegionEntropy`, pure-state control violating `ConvexMonotone`, weakening to `AsymptoticConvexMonotone`, and zero-monotonicity non-convex polyhedra.<br>**`L10-3`:** 5D extremal BH `MState` Fock-basis bridge for `J04`.<br>**`L10-4`:** Genuine `Sᵥₙ` lattice witness for discrete `IsBlockEntropy` + `ShareFadesAcross`. | `L10` stays `assumed`; `J04` closes the literal `PowerSeries` vs `MState`/`Sᵥₙ` type gap on the 5D BH (string-theory conditional); `L13` upgrades from one 3-qutrit code to general finite-dim OAQEC | No derivation of `S = A/(4Għ)` or `ClausiusOnLocalHorizons` from quantum information alone; species problem; `L_A` is algebraic, not Riemannian area; full removal of continuity/monotonicity on curved bodies stays open. |
| **`L18`** | `missing` | **`L18-1`:** Observational-indistinguishability no-go for the continuum chain (`Clausius` & coherent-wave balance $\implies \Delta\mathcal{O} \equiv 0$ vs GR) + 1-loop log-area EFT separation ($< 10^{-70}$ vs Cassini $2.3\times 10^{-5}$).<br>**`L18-2`:** Pure-math Everpresent $\Lambda$ Model-2 FLRW kinematics (`Ω_{m0} ∈ (0, 2/(1+a_eq))`, no-$\Lambda$CDM-limit, exact `q(λ)`) supporting locked `H18` without running data.<br>**`L18-3`:** Conditional `TestablePrediction.falsify` bridges (causal-set grain-size clash & Planck-scale BCC QCA vs LHAASO). | Stays `missing` as an empirical confirmation; formalizes the logical obstruction and certifies exact falsifiability of explicit extra-postulate models | **No theorem purely inside `L01`–`L17` can fill `L18`**: equivalence to GR forces identical observables unless an extra UV/discrete physical model is added and tested on real data. |

---

# Part I — Step `B6`: *"Why layered orders don't dominate"*

## 1.1 Current Ground Truth in PhysProof (`0605b0cd1` / `20513b8f`)

In `physproof-live/public/data/lab-chain.json` (`20513b8f`), **`B6`** has status `missing`, claim `"dynamics ⟹ manifold-like"`, and gap:
> *"Counted fairly, almost all large orders have three layers and look like no spacetime. Some rule must suppress them. With quantum phases, orders with at most two layers and all full orders with three layers are proved here to cancel strongly against their number, the latter at every coupling that is not resonant. The sums need not vanish. At resonant couplings the full three-layer orders even outweigh all orders that fit into flat 2D. At other couplings a bound would have to fall about like $2^{-n^2/4}$ to decide that comparison, much faster than the one proved here. Nothing shows that orders like a spacetime win. With real weights, an easier question, orders with three layers are not suppressed."*

Verified library modules under `PhysProof/Foundations/Pregeometry/`:
1. `KleitmanRothschildAsymptotics.lean`: `kleitman_rothschild_leading_order` ($\log_2 |\mathrm{PartialOrder}(\mathrm{Fin}\;n)| / n^2 \to 1/4$).
2. `ThreeLayerOrders.lean`, `ThreeLayerOrdersCount.lean` (`FullThreeLayer` at `L23`), `ThreeLayerOrdersRatio.lean`, `ThreeLayerOrdersSharp.lean`: `threeLayerCount_two_sided` ($\Theta$-sharp $2^{n + \lfloor(n+1)/2\rfloor\lceil(n+1)/2\rceil}$ bounds for $n \ge 23$).
3. `ThreeLayerOrdersDimension.lean`: `EmbedsInProduct`, `EmbedsInMinkowskiTwo`, `productOrderCount`, `minkowskiTwoOrderCount`, `productOrderCount_le` ($\le (n^d)^n$), `minkowskiTwoOrderCount_le` ($\le (n^2)^n$), `finOrder_embedsInMinkowskiTwo`, `productOrder_fraction_tendsto_zero`, `minkowskiTwoOrder_fraction_tendsto_zero`.
4. `SequentialGrowthClassification.lean`: `GrowthLaw.existsUnique_couplings`.
5. `TwoLayerSuppression.lean`: `bdCoeff4 := 4 / Real.sqrt 6`, `intervalCount`, `benincasaDowkerAction_twoLayer_4d`, `real_weight_dense_suppression_4d`, and real-weight 3-layer refutation via `Hourglass` (`hourglass_bdAction_4d`, `hourglass_weight_ratio_tendsto_atTop_4d`).
6. `TwoLayerOscillatingSum.lean`: `phaseWeight`, `norm_one_add_phaseWeight_le_one_iff`, `twoLayerWeightSum_eq_closedForm`, `norm_twoLayerWeightSum_le_three_pow_of_norm_le_one` ($\le 3^n$ for $\cos\theta \le -1/2$), `norm_twoLayerOscillatingBDSum_4d_le`, `norm_twoLayerWeightSum_pi`, `unlabelledTwoLayerWeightSum` (`vPoset3`).
7. `ThreeLayerOscillatingSum4D.lean`: `bd4CouplingAngle`, `layeredOscillatingSum4D`, `norm_layeredPureLinkSum4D_div_card` ($= |\cos(\theta/2)|^{b(a+c)}$), `card_pairFewIntermediariesOrders_div_card` ($= \mathrm{fewIntermediariesPoly}(b)\cdot(3/4)^b$), `norm_layeredOscillatingSum4D_div_card_le`.
8. `FullThreeLayerOscillatingSum4D.lean`: `validThreeLayerPartitions`, `fullThreeLayerFinset_eq_disjiUnion`, `fullThreeLayerOscillatingAvg4D_eventually_le_exp` ($\le (39/40)^n$), `fullThreeLayerOscillatingAvg4D_tendsto_zero_iff` ($\iff |\cos(\theta/2)| < 1$).
9. `FullThreeLayerVsTwoDimBound.lean` (`PP-0512`): sharp $c = 1/4$ barrier (`minkowskiTwoOscillatingToFullSumRatio_tendsto_zero_of_abs_cos_eq_one`, `not_eventually_quadExp_mul_threeLayerCount_le_minkowskiTwoOrderCount`, `quadExpThreeLayerToMinkowskiTwoRatio_tendsto_zero_of_quarter_lt`, `minkowskiTwoOrderCount_pos`).

## 1.2 Mathematical Diagnosis of the $c = 1/4$ Barrier

1. **Pure-link sum already breaks $c > 1/4$:** `norm_layeredPureLinkSum4D_div_card` gives $\|Z_{A,B,C}^{\mathrm{pure\text{-}link}}(\beta)\| = (2|\cos(\theta/2)|)^{b(a+c)}$. For $\cos\theta < -1/2$ ($|\cos(\theta/2)| < 1/2$), the attenuation beats $2^{-n^2/4}$ superexponentially.
2. **The $(3/4)^b$ barrier is unimprovable via raw triangle inequality:** Because `card_pairFewIntermediariesOrders_div_card` is exact for any single pair $(x_0, y_0) \in A \times C$, $|\mathrm{rareBadLayeredOrders}| / 2^{b(a+c)} \ge \mathrm{fewIntermediariesPoly}(b)\cdot(3/4)^b$. No tighter cardinality estimate on `rareBadLayeredOrders` can ever cross $c = 1/4$ without exploiting phase cancellation inside the rare-pair sector itself.
3. **Scope of higher-interval correlations ($N_1, N_2, N_3$):** Existing literature (`arXiv:2209.00327` §4.3–4.5 and `arXiv:2311.18238` §2.1) analyzes higher-interval counts in three-layer orders using statistical approximations for the joint distribution of the entries $|I_P(x, z)|$. Formalizing rigorous non-asymptotic bounds on the joint distribution of $(N_1, N_2, N_3)$—and evaluating any independence approximations in those sections—is deferred to a separate independent review and is neither claimed nor formalized in Round 6.
4. **Exact $R$-factorization of the full 4D BD sum:** Fixing the lower bipartite graph $R = (U_x)_{x \in A} \in \{0, 1\}^{A \times B}$ decouples the $c$ upper columns $(T_y)_{y \in C}$:
   $$Z_{A,B,C}^{(4D)}(\theta) = e^{i\theta\,\mathrm{card}(\alpha)} \sum_{R \in \{0,1\}^{A\times B}} e^{-i\theta |R|} \bigl(\Phi(R; \theta)\bigr)^c, \qquad \Phi(R; \theta) := \sum_{T \subseteq B} \exp\!\Bigl(i\theta\Bigl(-|T| + \sum_{x \in A} g(|U_x \cap T|)\Bigr)\Bigr),$$
   with $g(0) = -1, g(1) = 9, g(2) = -16, g(3) = 8$, $g(m \ge 4) = 0$ (for `3 ≤ maxK`). At $\theta = \pi$, partitioning $B$ ($b = 2a$) into $a$ disjoint 2-element blocks $U_x$ factorizes $\Phi(R; \pi) = \prod_{x=1}^a ((-1) + 2(+1) + (+1)) = 2^a = 2^{b/2}$ (here $|T \cap U_x| \in \{0, 2\}$ cancel pairwise as $-1 + 1 = 0$, while the two $|T \cap U_x| = 1$ picks interfere constructively), giving $|\Phi(R; \pi)|^c = 2^{ac} = 2^{n^2/16}$ for one $R$ alone. Exact evaluation of $|Z_{k,2k,k}^{(4D)}(\pi)|$ yields $2 = 2^{1.00}$ ($k=1$, out of $2^4$), $408 = 2^{8.67}$ ($k=2$, out of $2^{16}$), and $7{,}759{,}520 = 2^{22.89}$ ($k=3$, out of $2^{36}$). Whether cross-$R$ cancellation drops $|Z^{(4D)}|$ below $n!$ or leaves a $2^{c' n^2}$ floor is open.
5. **Exact closed form for canonical $\le k$-quasi-layered orders ($\mathcal{Q}_n^{\mathrm{can},\le k}$) under the link action:** Defining $\mathcal{Q}_n^{\mathrm{can},\le k}$ as posets on `Fin n` of height $\le k$ whose every link connects consecutive canonical minimal-peeling levels $L_j \to L_{j+1}$ (no skip-links; for $k = 3$, this matches `FullThreeLayer` on the $(1 - o(1))$ generic core where every $(x, z) \in L_1 \times L_3$ has $\ge 1$ intermediary in $L_2$) yields:
   $$Z_{\le k\text{-QL}}^{\mathrm{link}}(n, z) = \sum_{n_1 + \dots + n_k = n} \binom{n}{n_1, \dots, n_k} \prod_{j=1}^{k-1} \bigl((1 + z)^{n_j} - 1\bigr)^{n_{j+1}}.$$
   Whenever $\|1 + z\| \le 1$ (for $z = e^{-i\theta}$, $\cos\theta \le -1/2$), $\|(1+z)^{n_j} - 1\| \le 2$, giving $\|Z_{\le k\text{-QL}}^{\mathrm{link}}(n, z)\| \le (2k - 1)^n$ by the multinomial theorem — beating $n! \le \mathrm{minkowskiTwoOrderCount}\;n$ superexponentially! At $z = -1$ ($\theta = \pi$), $Z_{\le 3\text{-QL}}^{\mathrm{link}}(n, -1) = -(-2)^n + 2(-1)^n + 1$ ($n \ge 1$), so **$|Z_{\le 3\text{-QL}}^{\mathrm{link}}(n, -1)| = 2^n - 2 - (-1)^n \to +\infty$**, exposing an exponential subleading growth missed by steepest descent in `2009.07623` §3.3 while still losing to $n!$.

## 1.3 Smallest Theorems That Really Move `B6` in Round 6

### Target `B6-A` (Primary): `PhysProof/Foundations/Pregeometry/CanonicalKQuasiLayerLinkSum.lean` (~450–650 lines)

```lean
namespace PhysProof.Pregeometry.CanonicalKQuasiLayerLinkSum

def IsCanonicalKQuasiLayer (k n : ℕ) (P : PartialOrder (Fin n)) : Prop := ...
noncomputable def canonicalKQuasiLayerOrders (k n : ℕ) : Finset (PartialOrder (Fin n)) := ...
noncomputable def linkCount {n : ℕ} (P : PartialOrder (Fin n)) : ℕ := ...

noncomputable def canonicalKQLLinkSum (k n : ℕ) (z : ℂ) : ℂ :=
  ∑ P ∈ canonicalKQuasiLayerOrders k n, z ^ linkCount P

noncomputable def canonicalKQLLinkClosedForm (k n : ℕ) (z : ℂ) : ℂ := ...

theorem canonicalKQLLinkSum_eq_closedForm (k n : ℕ) (z : ℂ) :
    canonicalKQLLinkSum k n z = canonicalKQLLinkClosedForm k n z

theorem norm_canonicalKQLLinkSum_le_pow (k n : ℕ) (hk : 1 ≤ k) {z : ℂ}
    (hz : ‖1 + z‖ ≤ 1) :
    ‖canonicalKQLLinkSum k n z‖ ≤ ((2 * k - 1 : ℕ) : ℝ) ^ n

theorem norm_canonicalKQLLinkSum_4d_le (k n : ℕ) (hk : 1 ≤ k) {β : ℝ}
    (hcos : Real.cos (β * TwoLayerSuppression.bdCoeff4) ≤ -(1 / 2 : ℝ)) :
    ‖canonicalKQLLinkSum k n
      (TwoLayerOscillatingSum.phaseWeight (β * TwoLayerSuppression.bdCoeff4))‖ ≤
      ((2 * k - 1 : ℕ) : ℝ) ^ n

theorem factorial_le_minkowskiTwoOrderCount (n : ℕ) :
    n.factorial ≤ ThreeLayer.minkowskiTwoOrderCount n

theorem canonicalKQLLinkSum_div_minkowskiTwoOrderCount_tendsto_zero
    (k : ℕ) (hk : 1 ≤ k) {β : ℝ}
    (hcos : Real.cos (β * TwoLayerSuppression.bdCoeff4) ≤ -(1 / 2 : ℝ)) :
    Filter.Tendsto
      (fun n => ‖canonicalKQLLinkSum k n
          (TwoLayerOscillatingSum.phaseWeight (β * TwoLayerSuppression.bdCoeff4))‖ /
        (ThreeLayer.minkowskiTwoOrderCount n : ℝ))
      Filter.atTop (nhds 0)

theorem two_pow_quarter_sq_le_card_canonicalThreeQL (n : ℕ) :
    2 ^ (n ^ 2 / 4) ≤ (canonicalKQuasiLayerOrders 3 n).card

theorem canonicalThreeQLLinkSum_neg_one (n : ℕ) (hn : 1 ≤ n) :
    canonicalKQLLinkSum 3 n (-1) = -((-2 : ℂ) ^ n) + 2 * (-1 : ℂ) ^ n + 1

theorem norm_canonicalThreeQLLinkSum_neg_one (n : ℕ) (hn : 1 ≤ n) :
    ‖canonicalKQLLinkSum 3 n (-1)‖ = (2 : ℝ) ^ n - 2 - (-1 : ℝ) ^ n
```

- **Explicit hypotheses:** Finite labelled partial orders on `Fin n`; restricted to canonical $\le k$-quasi-layered orders (no skip-links across non-adjacent canonical levels); **link action only** ($S_{\mathrm{link}} = c_4(n - N_0)$, excluding $N_1, N_2, N_3$); coupling window $\cos(\beta c_4) \le -1/2$; comparison benchmark is cardinality `minkowskiTwoOrderCount n` (via $n!$), not $|Z_{\text{4D-manifold}}|$.
- **Verified library building blocks:** `TwoLayerOscillatingSum.lean` (`phaseWeight`, `norm_one_add_phaseWeight_le_one_iff`, `twoLayerWeightSum_eq_closedForm`), `TwoLayerSuppression.lean` (`bdCoeff4`, `intervalCount`), `ThreeLayerOrdersDimension.lean` (`EmbedsInMinkowskiTwo`, `minkowskiTwoOrderCount`, `finOrder_embedsInMinkowskiTwo`), `FullThreeLayerVsTwoDimBound.lean` (`minkowskiTwoOrderCount_pos`).
- **Failure modes & mitigations:** Do NOT attempt to prove the closed form on `FullThreeLayer` (skip-links make it false). Use bottom-layer minimal peeling $L_1 = \mathrm{Min}(P)$ to obtain a 1-step recursion tracking $(k, n, |L_1|)$ (verified numerically to machine precision for $k \le 4, n \le 5$), avoiding multinomial boilerplate.

### Target `B6-B` (Companion Obstruction): `PhysProof/Foundations/Pregeometry/ThreeLayerBD4Obstruction.lean` (~200–300 lines)

1. `rareBadLayeredOrders_card_div_ge`: for nonempty disjoint `A, B, C`, `(rareBadLayeredOrders A B C ...).card / 2^(|B|(|A|+|C|)) ≥ fewIntermediariesPoly |B| * (3/4)^|B|`, proving the raw triangle-inequality route is blocked at $(3/4)^{|B|}$.
2. `layeredOscillatingSum4D_eq_R_factorization`: for `3 ≤ maxK` and disjoint `A, B, C`, exact factorization of `layeredOscillatingSum4D A B C hAB hAC hBC maxK β` into $e^{i\theta\,\mathrm{card}(\alpha)}\sum_{R \subseteq A \times B} e^{-i\theta|R|} \Phi(R; \theta)^{|C|}$, plus the $\theta = \pi$, `|B| = 2|A|` disjoint-pair witness with $|\Phi(R; \pi)|^{|C|} = 2^{|A||C|}$.

- **Verified papers followed:** `LoomisCarlip2018` (`1709.00064` §3–4), `MathurSinghSurya2021` (`2009.07623` §2–3.4), `CarlipCarlipSurya2023` (`2209.00327` §4.1–4.5), `CarlipCarlipSurya2024` (`2311.18238` §2.1 & §4), `KleitmanRothschild1975`.

## 1.4 Where We See No Way (`B6` — Brutal Honesty)

1. **Full 4D BD action ($N_1, N_2, N_3$ included) on 3-layer orders:** Raw triangle inequality is stuck at $(3/4)^b$; rigorous formalization of cross-pair $(N_1, N_2, N_3)$ correlations remains open; and exact $(k,2k,k)$ evaluations at $\theta = \pi$ hit $2^{22.89}$ out of $2^{36}$. Proving or disproving quadratic cancellation across $R$ is an open exponential-sum problem.
2. **Non-layered bad posets & "KR + dust" instability:** `2009.07623` §3.4 shows adding a disconnected antichain ("KR + dust") destroys leading-order link-action cancellation; no intrinsic combinatorial characterization of manifold-like posets exists (`2311.18238` §4; `2405.14059`).
3. **Missing lower bound on $|Z_{\text{4D-manifold}}|$:** `B6-A` beats a cardinality (`minkowskiTwoOrderCount`), not an oscillating 4D manifold sum; proving manifold-like orders do not self-cancel faster than layered orders is completely open.
4. **Unlabelled automorphism weighting (`÷ |Aut(P)|`):** When $|Z_{\text{labelled}}| \sim (2k-1)^n \ll n!$, dividing by $n!$ or weighting by $1/|\mathrm{Aut}(P)|$ shifts magnitudes by more than the entire sum.
5. **Origin of $d = 4$ and coupling window:** Both $d = 4$ and $\cos(\beta c_4) \le -1/2$ are put in by hand (`PP-0512` proves 3-layer dominance at resonant couplings).

---

# Part II — Step `B9`: *"Gravity's equation from causal sets"*

## 2.1 Current Ground Truth in PhysProof (`0605b0cd1` / `20513b8f`)

In `lab-chain.json`, **`B9`** is `missing` (`S_BD ⟶ (1/16πG)∫R√−g`): `benincasaDowkerAction` is a bare definition; no curved 4D limit exists. Three separate islands stand on `main`:
1. **Flat 4D BD d'Alembertian mean:** `BenincasaDowkerAction.lean` (`benincasaDowkerAction`, `bdElementCoefficient`, `bdCoefficient`, `glaserCoefficient`, `causalDiamondVolumeCoeff`) and `BenincasaDowkerFourDimensional{Coefficients,Polar,Cone,Parts,Concentration,Quadrant,Volume,Sprinkling,Limit,Expectation}.lean` (`bdElementCoefficient_four`, `bdCoefficient_four_values`, `layerKernel`, `integral_layerKernel_mul_rpow`, `expected_sprinkledLayerSum`, `expected_sprinkledOperator_tendsto_waveOperator_minkowski`, `waveOperator`, `ContainsPastOf`).
2. **Curved 1+1D conformally flat operator & diamond action:** `ConformallyFlat{Geometry,LayerKernel,LayerIBP,LayerConcentration,LayerLimit,DAlembertian,Headline}.lean` (`expected_tipDAlembertian_tendsto_conformallyFlat2d`, `expected_tipDAlembertian_one_tendsto_deSitter2d`), `CurvedDiamondMeanAction2D.lean` (`expected_benincasaDowkerAction_two_tendsto_near` $\to 1 + \frac{1}{4}\int R\,dV$, `integral_scalarCurvature_eq_corner_log` [corner-only, no gravity], `curvedSprinkling_sprinkledAction_fluctuates`), and flat-2D `SmearedCausalSetDAlembertian.lean`.
3. **Smooth continuum 4D gravity & coordinate bridge:** `PhysProof/Physics/Gravity/ContractedBianchi.lean` (`PhysProof.CoordinateCurvature.{christoffel,riemann,ricci,scalarCurvature}`, MTW/Wald mostly-plus sign giving $R_{\mathrm{dS}_4} = +12 H^2$), `EinsteinHilbertVariation.lean` (`ehActionOn`, `ehActionOn_stationary_iff_einstein_eq_zero`, `ehLambdaActionOn_stationary_iff_einstein_lambda_eq_zero`), `CurvedNullToTensor.lean` (`minkowskiMat` at `L877`), `CurvedVolumeMetricRecovery.lean` (`volDensity`, `lorentzianVolume`), and `SpacetimePointDictionary.lean` (`event4ToCoordinates : Event4 ≃L[ℝ] Coordinates`).

## 2.2 Why Flat-Slicing 4D de Sitter Breaks the Curved-4D Bottleneck Rigorously

General curved 4D d'Alembertian proofs (`1510.04656` §III) need RNC/NGNC/NFNC plus a global no-caustics condition (absent from Mathlib), while perturbative curved 4D diamond-action derivations (`2007.13206` §4–5; `2007.13192` §3.2) drop $O(b^2)/O(\tau^4)$ curvature terms *before* taking $\rho \to \infty$ (explicitly flagged non-rigorous in `2007.13206` §5).

On flat-slicing 4D de Sitter (`g(t, \vec x) = (-Ht)^{-2}\eta`, $t < 0$, $R = +12 H^2$, $d\mu_{\mathrm{dS}_4} = (Ht)^{-4}\,dt\,d^3x$):
1. **Exact flat light cones, zero caustics:** Conformally flat light cones coincide identically with existing `chronologicalPast x` and `openInterval y x`.
2. **Exact closed-form 4D curved diamond volume for every timelike pair $(y, x)$** (`hep-th/0703098` §2.2, verified numerically to $< 4 \times 10^{-15}$ relative error for both upright and tilted pairs):
   $$\sigma(y, x) := \frac{(x_0 - y_0)^2 - \|\vec x - \vec y\|^2}{4 y_0 x_0} > 0, \qquad V_{\mathrm{dS}_4}(y, x) = \frac{4\pi}{3 H^4}\!\left(\ln(1 + \sigma) - \frac{\sigma}{1 + \sigma}\right).$$
3. **Exact $(\sigma, v)$ reduction for general (upright or tilted) diamonds `D = openInterval p x`:** Scaling to $H = 1$, $x = (-1, \vec 0)$, $p = (-1 - T, \vec d)$ ($0 \le \|\vec d\| < T$), null coordinates $(u, v) \mapsto (\sigma, v)$ cancel $(v - 2\sigma)$ identically:
   $$d\mu_{\mathrm{dS}_4}\bigl|_{H=1} = \frac{16\pi(v^2 - 4\sigma(1+v))^2}{(2+v)^3 v^3}\, d\sigma\, dv \cdot \frac{d\Omega}{4\pi},$$
   whose exact closed-form tail $\mathrm{Tail}(\sigma, v) := \int_v^\infty \frac{16\pi(w^2 - 4\sigma(1+w))^2}{(2+w)^3 w^3}\,dw = J_0(v) + \sigma J_1(v) + \sigma^2 J_2(v)$ satisfies $\mathrm{Tail}(\sigma, v_{\min}(\sigma)) = I_{\mathrm{dS}_4}(\sigma) := 4\pi(1 + 2\sigma - 2\sigma(1+\sigma)\ln\frac{1+\sigma}{\sigma})$. For an upright diamond ($\vec d = 0$), the angular upper limit is constant $v_{\max} = T$, so $\mathrm{Tail}(\sigma, T)$ is an exact quadratic in $\sigma$. For a **tilted** diamond ($0 < d = \|\vec d\| < T$), the directional upper limit $v_{\max}(\sigma, \cos\theta)$ solves a smooth quadratic in $v$ with $v_{\max}(0, \cos\theta) = (T^2 - d^2)/(T - d\cos\theta) > 0$, so the angle-averaged tail $\mathrm{Tail}_{\mathrm{tilt}}(\sigma)$ is **real-analytic at $\sigma = 0$** (zero $\ln\sigma$ terms!).
4. **Exact evaluation from existing vanishing moments + two elementary logarithmic moments:** Changing variable to $u(\sigma) = \sqrt{\frac{3}{2\pi}(\ln(1+\sigma) - \frac{\sigma}{1+\sigma})}$, all analytic terms $P_0 + P_1 u + P_2 u^2$ (including the entire upright or tilted boundary tail!) are annihilated identically by the three zero moments of `layerKernel` already proved in `BenincasaDowkerFourDimensionalCoefficients.lean:188`; the $u\ln(1/u)$ term yields $+1$ via $\int_0^\infty K(W)\ln W\,dW = 1/3$, cancelling `φ x = 1` (`bdElementCoefficient 4`); and the $u^2\ln(1/u)$ term hits $\int_0^\infty K(W) W^{1/2}\ln W\,dW = -\sqrt{\pi}/3$ to produce **exactly $-6 H^2 = -\frac{1}{2} R_{\mathrm{dS}_4}$** (verified numerically for both upright and tilted diamonds to converge cleanly to $-6.000$).

## 2.3 Smallest Theorem That Really Moves `B9` in Round 6

### Target `B9-A1` (Primary): `PhysProof/Foundations/Pregeometry/DeSitterFourDimensionalCurvatureLimit.lean` (~600–900 lines)

```lean
namespace PhysProof.Pregeometry.DeSitterFourDimensional

open MeasureTheory Set Filter Topology
open PhysProof.Pregeometry.BenincasaDowkerFourDimensional
open PhysProof.Pregeometry.PoissonSpatial
open PhysProof.Physics.Gravity.SpacetimePointDictionary

noncomputable def deSitter4Metric (H : ℝ) (x : Coordinates) : Matrix (Fin 4) (Fin 4) ℝ :=
  ((-H * x 0) ^ 2)⁻¹ • PhysProof.CurvedNullToTensor.minkowskiMat

noncomputable def deSitter4Measure (H : ℝ) : Measure Event4 :=
  (volume : Measure Event4).withDensity fun y => ENNReal.ofReal ((H * y.1) ^ 4)⁻¹

noncomputable def deSitter4DiamondVolume (H : ℝ) (y x : Event4) : ℝ :=
  let σ := ((x.1 - y.1) ^ 2 - ‖x.2 - y.2‖ ^ 2) / (4 * y.1 * x.1)
  (4 * Real.pi / (3 * H ^ 4)) * (Real.log (1 + σ) - σ / (1 + σ))

/-- 1. Exact curved diamond volume for every timelike pair in `{t < 0}`. -/
theorem deSitter4Measure_openInterval_eq {H : ℝ} (hH : 0 < H) {y x : Event4}
    (hx : x.1 < 0) (hyx : y ∈ chronologicalPast x) :
    (deSitter4Measure H (openInterval y x)).toReal = deSitter4DiamondVolume H y x

/-- 2. Exact scalar curvature of `deSitter4Metric H` in `ContractedBianchi.lean` = `12 * H^2`. -/
theorem scalarCurvature_deSitter4Metric {H : ℝ} (hH : 0 < H) {x : Coordinates}
    (hx : x 0 < 0) :
    PhysProof.CoordinateCurvature.scalarCurvature (deSitter4Metric H) x = 12 * H ^ 2

/-- 3. Core 4D curved BD tip limit on ANY (upright or tilted) de Sitter diamond `openInterval p x`.
    Note: uses constant `fun _ => (1 : ℝ)` (NOT `D.indicator 1`, which vanishes at `x ∉ D`!). -/
theorem expected_sprinkledOperator_deSitter4_diamond_tendsto
    {H : ℝ} (hH : 0 < H) {p x : Event4} (hx : x.1 < 0) (hpx : p ∈ chronologicalPast x) :
    let D : Set Event4 := openInterval p x
    let μD : Measure Event4 := (deSitter4Measure H).restrict D
    Tendsto
      (fun ρ : NNReal => ∫ s,
        sprinkledOperator (ρ : ℝ) (fun _ => (1 : ℝ)) x s
        ∂finiteVolumeLaw ρ μD)
      atTop
      (𝓝 (-(PhysProof.CoordinateCurvature.scalarCurvature (deSitter4Metric H)
              (event4ToCoordinates x) / 2)))

/-- 4. Bulk 4D Einstein–Hilbert integral recovery on compact interior subsets `K ⊂ D`
    (joining directly to `EinsteinHilbertVariation.ehActionOn`; for `q ∈ K`, `y = symm q ∈ D`,
    so `D.indicator 1 y = 1` and `D ∩ chronologicalPast y = openInterval p y` is a tilted diamond
    with uniform separation from `∂⁻ D`). -/
theorem integral_expected_tipCurvature_deSitter4_tendsto_ehActionOn
    {H : ℝ} (hH : 0 < H) {p x₀ : Event4} (hx₀ : x₀.1 < 0) (hpx₀ : p ∈ chronologicalPast x₀)
    {K : Set Coordinates} (hK : IsCompact K)
    (hKsub : K ⊆ event4ToCoordinates '' openInterval p x₀) :
    Tendsto
      (fun ρ : NNReal => ∫ q in K,
        (-2 : ℝ) * (∫ s,
          sprinkledOperator (ρ : ℝ)
            ((openInterval p x₀).indicator (fun _ => (1 : ℝ)))
            (event4ToCoordinates.symm q) s
          ∂finiteVolumeLaw ρ ((deSitter4Measure H).restrict (openInterval p x₀))) *
        CurvedVolumeMetricRecovery.volDensity (deSitter4Metric H) q)
      atTop
      (𝓝 (EinsteinHilbertVariation.ehActionOn K (deSitter4Metric H)))
```

- **Explicit hypotheses:** Fixed flat-slicing 4D de Sitter patch $\{t < 0\}$ with constant $H > 0$; Poisson sprinkling with respect to `deSitter4Measure H` restricted to the finite-volume diamond $D = \mathrm{openInterval}\;p\;x_0$; **expectation only** (no single-set convergence); compact $K$ strictly interior to $D$ in Theorem 4.
- **Verified library building blocks:** `BenincasaDowkerFourDimensionalCoefficients.lean` (`bdElementCoefficient_four`, `bdCoefficient_four_values`, `layerKernel`, `integral_layerKernel_mul_rpow`), `BenincasaDowkerFourDimensionalSprinkling.lean` (`expected_sprinkledLayerSum` already holds for an arbitrary probability measure $\mu$!), `BenincasaDowkerFourDimensionalExpectation.lean` (`sprinkledOperator`, `measurableSet_openInterval_pair`), `ContractedBianchi.lean` (`PhysProof.CoordinateCurvature.scalarCurvature`), `EinsteinHilbertVariation.lean` (`ehActionOn`), `CurvedNullToTensor.lean` (`minkowskiMat`), `CurvedVolumeMetricRecovery.lean` (`volDensity`), `SpacetimePointDictionary.lean` (`event4ToCoordinates`).
- **Failure modes & mitigations:**
  1. *Non-upright volume proof:* Either integrate the exact 3-piece rational 3-ball lens formula over $s \in (y_0, \frac{y_0+x_0-r}{2}) \cup (\frac{y_0+x_0-r}{2}, \frac{y_0+x_0+r}{2}) \cup (\frac{y_0+x_0+r}{2}, x_0)$ using `intervalIntegral.integral_eq_sub_of_hasDerivAt` (completely elementary), or transport via a $\mathrm{dS}_4$ conformal isometry.
  2. *Logarithmic Gamma moments without Digamma:* Integrating by parts on $W^{k+\alpha} e^{-W}\ln W$ cancels the $\int_0^\infty W^{\alpha-1} e^{-W}\ln W\,dW$ term identically across $k = 0, 1, 2, 3$ (because the non-log moments vanish!), leaving pure rational arithmetic.
  3. *Tilted-diamond tail for Theorem 4:* Because `D ∩ chronologicalPast y = openInterval p y` is tilted for interior `y ∈ K`, prove the smooth analyticity bound on `Tail_tilted(σ)` uniformly in `y ∈ K` (do NOT attempt to cut out an inscribed upright diamond plus exponential decay, because $\sigma \to 0$ along the entire past light cone outside the inscribed diamond!).

### Optional Stage-2 Extensions (`B9-A2` and `B9-B1`)
- **`B9-A2`:** Smooth $\phi \in C^\infty_c(D)$ on $\mathrm{dS}_4$ ($\to \Box_{\mathrm{dS}_4}\phi - \frac{1}{2} R_{\mathrm{dS}_4}\phi$).
- **`B9-B1` (Exact Flat 4D Alexandrov Diamond Joint-Volume Baseline — `BuckDowkerJubbSurya2015` §4):** For a flat 4D Alexandrov interval of proper-time height **$2\tau$** (waist 2-sphere of radius $\tau$, area $\mathrm{Vol}_2(\mathcal{J}^{(2)}) = 4\pi\tau^2$), proves $\lim_{\rho\to\infty}\rho^{-1/2}\mathbb{E}[S_{\mathrm{BD}}^{(4)}] = 4\pi\tau^2$ (equivalently $\pi\tau^2$ for proper-time height $\tau$), cleanly isolating the codimension-2 joint term without curvature-vs-$\rho$ limit swaps.

- **Verified papers followed:** `BenincasaDowker2010` (`1001.2725`), `GibbonsSolodukhin2007` (`hep-th/0703098` §2.2), `BenincasaDowkerSchmitzer2011` (`1011.5191`), `DowkerGlaser2013` (`1305.2588`), `BuckDowkerJubbSurya2015` (`1502.05388` §2–4), `BelenchiaBenincasaDowker2016` (`1510.04656` §II–III), `MachetWang2021` (`2007.13192` §2–3), `Dowker2021` (`2007.13206` §4–5), `MoradiYazdiZilhao2025` (`2407.03395`), `DowkerLiuLloydJones2025` (`2501.00139`).

## 2.4 Where We See No Way (`B9` — Brutal Honesty)

1. **Diverging single-sprinkling fluctuations without smearing:** Variances of unsmeared $B_\rho^{(4)}$ and $S_{\mathrm{BD}}^{(4)}$ diverge as $\rho \to \infty$ (`1001.2725`; `2407.03395`). Sorkin's smeared operators introduce a mesoscale $\ell_k \gg \ell$; single-set convergence in probability is proved only in flat 2D (`SmearedCausalSetDAlembertian.lean`), and curved-4D variance control stays open.
2. **General curved 4D spacetimes with caustics & strong curvature:** `1510.04656` §III requires zero caustics and leaves finite-$\rho$ past-light-cone remainders unproved; `2007.13206` §5 flags non-perturbative control of curvature remainders before $\rho \to \infty$ as open; Mathlib lacks RNC/NGNC/NFNC and Lorentzian geodesic sprays.
3. **Boundary pathologies:** Timelike boundaries make $\mathbb{E}[S_{\mathrm{BD}}^{(4)}]$ diverge as $\ell^{-1} V_3$ (`2501.00139`); compact diamonds produce a codimension-2 joint term rather than the GHY boundary term (`1502.05388`).
4. **Continuum variation vs. discrete poset dynamics:** Varying $g$ in $\lim_{\rho\to\infty}\mathbb{E}_g[S_{\mathrm{BD}}^{(4)}]$ presupposes a smooth manifold $(M, g)$ and reduces to classical `EinsteinHilbertVariation.lean`. No known mathematical construction varies over finite posets $\Omega_n$ to obtain $G_{\mu\nu} = 0$ without assuming manifold sprinklings and solving both `B5` and `B6`.

---

# Part III — Step `L07`: *"Heat $\Longrightarrow$ Fields in spacetime"* (`assumed`)

## 3.1 Current Ground Truth in PhysProof (`0605b0cd1` / `20513b8f`)

In `lab-chain.json`, `L07` is `assumed` (`φ on (M, g): Minkowski spacetime := ℝ⁴ with η`): the spacetime is an input, curved spacetime with a field covers only 1+1D conformally flat, and interacting QFT existence is an axiom (`constructive_yang_mills_existence_axiom`). Verified declarations on `main`:
- **QFT given flat `MinkowskiSpace := Fin 4 → ℝ`:** `FreeSchwinger.hierarchy_osAxioms` (`FreeSchwingerOSAxioms.lean:16`), `PhysProof.Bridge.freeField_hasReconstructedTheory` (`Reconstruction/Theorem.lean:747`), `PhysProof.FreeScalarVacuumAlgebraNet.net` (`LocalAlgebraNet` in `HaagKastler.lean:301`), abstract Tomita–Takesaki `CyclicSeparatingData` / `StandardModularData` / `modularFlow` / `modularGenerator_selfAdjoint` (`CanonicalTomita.lean`, `StoneBridge.lean`, `KMSModularFlowUniqueness.lean` — zero spacetime manifold in their signatures!), `BisognanoWichmannFreeScalar.bisognano_wichmann_modular_flow` (`BisognanoWichmannFreeScalar.lean:3519`, mapping `D.unitary t` to `poincare m hm (0, xBoost (-2π t))`), `LCQFT.lean` (`GlobHypSpacetime`, `LorentzianGlobHypSpacetime`, `LocMorphism`, `IsometricLocMorphism`, `globallyHyperbolicMetrics_split`), `SpacetimePointDictionary.lean`.
- **Operational qubit side (`L01`/`L25`) approaching Minkowski geometry:** `levelTheory_ball_isomorphic_to_qubit_mState` (`BlochBallQuantumEquiv.lean:925`), `closure_ntable_eq_relabeled_nQubitTables_of_connected` (`ManyQubitsConnectedGraph.lean:2176`), `hermitian_order_bijection_iff_lorentz_affine` & `pauliMatrix_sub_posSemidef_iff_minkowskiPrecedes` (`QubitOrderCausalCone.lean:309, 147`), `l07_mass_and_coupling_underdetermined_by_causal_cone` (`EntropyToGravityEndToEndChain.lean:8504`), and `QuadraticQCALIV.linear_lag_photon_pair_diagonal_gt_lhaaso_limit` (`QuadraticQCALIV.lean:1326`).

## 3.2 Smallest Theorems That Really Move `L07` in Round 6

### Target `L07-1` (Primary): Half-Sided Modular Inclusion (`HSMI`) $\Longrightarrow$ Positive-Energy Translation Group & Local Net + Finite-Dim Type-I No-Go

**Proposed Module:** `PhysProof/Physics/QFT/ModularNetConstruction.lean` (~2,000–3,500 lines)

```lean
-- Imports: PhysProof.Analysis.ModularTheory.StoneBridge,
--          PhysProof.Analysis.ModularTheory.KMSModularFlowUniqueness,
--          PhysProof.Physics.QFT.FreeField.BisognanoWichmannFreeScalar

def IsHalfSidedModularInclusion {H : Type*} [NormedAddCommGroup H]
    [InnerProductSpace ℂ H] [CompleteSpace H]
    (SM SN : CyclicSeparatingData H) : Prop :=
  SN.xi = SM.xi ∧
  (SN.M : Set (H →L[ℂ] H)) ⊆ (SM.M : Set (H →L[ℂ] H)) ∧
  ∀ t : ℝ, t ≤ 0 → ∀ a : H →L[ℂ] H, a ∈ SN.M →
    (SM.modularFlow.U t).toClm * a * (SM.modularFlow.U (-t)).toClm ∈ SN.M

/-- Wiesbrock (1993, Thm. 3) / Borchers (1992, Thm. II.9):
    Purely operator-algebraic HSMI (N ⊆ M, Ω) yields a strongly continuous positive-energy
    unitary translation group U(a) satisfying the 1+1D null-boost/translation Lie algebra. -/
theorem hsmi_yields_positive_translation_group
    {H : Type*} [NormedAddCommGroup H] [InnerProductSpace ℂ H] [CompleteSpace H]
    (SM SN : CyclicSeparatingData H)
    (hhsmi : IsHalfSidedModularInclusion SM SN) :
    ∃ (U : StronglyContUnitaryGroup H),
      (∀ a : ℝ, (U.U a).toClm SM.xi = SM.xi) ∧
      (∀ (x : H) (hx : x ∈ U.generator.domain),
        0 ≤ (inner ℂ x (U.generator ⟨x, hx⟩)).re) ∧
      (∀ t a : ℝ,
        (SM.modularFlow.U t).toClm * (U.U a).toClm * (SM.modularFlow.U (-t)).toClm =
          (U.U (Real.exp (-2 * Real.pi * t) * a)).toClm) ∧
      (∀ a : ℝ, ∀ x : H,
        SM.toStandardModularData.J ((U.U a).toClm x) =
          (U.U (-a)).toClm (SM.toStandardModularData.J x)) ∧
      (∀ a : ℝ, 0 ≤ a → ∀ x ∈ SM.M, (U.U a).toClm * x * (U.U (-a)).toClm ∈ SM.M) ∧
      (∀ x : H →L[ℂ] H,
        x ∈ SN.M ↔ (U.U (-1)).toClm * x * (U.U 1).toClm ∈ SM.M)

/-- Concrete non-vacuous witness on the 4D massive free scalar field:
    the NULL-shifted right wedge `W_+ := rightRindlerWedge + (1, 1, 0, 0) = {x | x 1 + x 0 > 2 ∧ x 1 - x 0 > 0}`
    (NOT spacelike-shifted `rightWedge 1`!) is a proper HSMI inside `rightRindlerWedge`
    recovering `U(a) = poincare m hm (a • (1, 1, 0, 0), 1)` with positive generator `2π(H + P_1) ≥ 0`. -/
theorem freeScalar_nullShifted_wedge_is_hsmi (m : ℝ) (hm : 0 < m) :
    ∃ SM SN : CyclicSeparatingData (ScalarFockSpace m hm),
      SM.M = wedgeVN m hm ∧
      IsHalfSidedModularInclusion SM SN ∧
      (SN.M : Set _) ≠ (SM.M : Set _)

/-- Sharp finite-dimensional Type-I no-go (and 1-line HSMI triviality corollary):
    In finite dimension, every linear subspace is closed, so `SN.cyclic` forces `SN.M · Ω = H`,
    and `SM.separating` with `SN.M ⊆ SM.M` forces `SN.M = SM.M`. -/
theorem no_proper_cyclic_separating_subalgebra_finite_dim
    {H : Type*} [NormedAddCommGroup H] [InnerProductSpace ℂ H] [CompleteSpace H]
    [FiniteDimensional ℂ H]
    (SM SN : CyclicSeparatingData H)
    (hxi : SN.xi = SM.xi)
    (hsub : (SN.M : Set (H →L[ℂ] H)) ⊆ (SM.M : Set (H →L[ℂ] H))) :
    SN.M = SM.M

theorem no_nontrivial_hsmi_finite_dim
    {H : Type*} [NormedAddCommGroup H] [InnerProductSpace ℂ H] [CompleteSpace H]
    [FiniteDimensional ℂ H]
    (SM SN : CyclicSeparatingData H)
    (hhsmi : IsHalfSidedModularInclusion SM SN) :
    SN.M = SM.M
```

- **Explicit hypotheses:** Complex Hilbert space `H`; nested `VonNeumannAlgebra H` pair `SN.M ⊆ SM.M` sharing unit vector `xi` cyclic and separating for both; half-sided invariance under `SM.modularFlow.U t` for `t ≤ 0`.
- **Verified library building blocks:** `CanonicalTomita.lean`, `StoneBridge.lean`, `KMSModularFlowUniqueness.lean` (`SatisfiesKMSStrip`, `standardModularData_unitary_eq`), `BisognanoWichmannFreeScalar.lean` (`wedgeVN`, `wedgeStandardModularData`, `bisognano_wichmann_modular_flow`, `rightRindlerWedge`), `StonesTheorem.lean` (`StronglyContUnitaryGroup`, `stones_theorem_reverse`), `UnboundedOperator/Basic.lean`.
- **Failure modes & mitigations:** Avoid Nelson analytic vectors / Trotter products (absent from Mathlib); follow Borchers's strip-analyticity / Phragmén–Lindelöf bounded-resolvent route matching `KMSModularFlowUniqueness.lean`. Note `hsmi_yields_positive_translation_group` yields a 1D null / chiral translation group (not full 3+1D Poincaré, which requires 6-algebra modular intersection in `Wiesbrock 1998`).
- **Verified papers followed:** Wiesbrock (`CMP 157 (1993)`, DOI `10.1007/BF02098019`, Thm. 3); Borchers (`CMP 143 (1992)`, DOI `10.1007/BF02099011`, Thm. II.9); context: Borchers (`CMP 179 (1996)`), Wiesbrock (`CMP 193 (1998)`), Brunetti–Guido–Longo (`math-ph/0203021`).

### Target `L07-2` (Secondary): Operational Directional Qubit Encoding $\Longrightarrow$ `SO(3)` & `RestrictedLorentzGroup`

**Proposed Module:** `PhysProof/Foundations/ItFromBit/OperationalSpacetimeSymmetry.lean` (~1,000–1,800 lines)

```lean
-- Imports: PhysProof.Foundations.ItFromBit.PairMotions,
--          PhysProof.Foundations.ItFromBit.BlochBallQuantumEquiv,
--          PhysProof.Foundations.ItFromBit.QubitOrderCausalCone,
--          PhysProof.Physics.QFT.Axioms.PoincareGroup

/-- Note: `R.val.mulVec x.1.ofLp` stays on `Metric.sphere 0 1` by `Matrix.mem_specialOrthogonalGroup`
    orthogonality (proven cleanly via a helper `soActSphere R x`, no `sorry` in signature). -/
structure DirectionalEncoding (d : ℕ) {V : Type*} [AddCommGroup V] [Module ℝ V]
    (S : StateSpace V) where
  encode : Metric.sphere (0 : EuclideanSpace ℝ (Fin d)) 1 → S.states
  rotAct : Matrix.specialOrthogonalGroup (Fin d) ℝ → S.states ≃ S.states
  rotAct_mul : ∀ R₁ R₂ ω, rotAct (R₁ * R₂) ω = rotAct R₁ (rotAct R₂ ω)
  rotAct_mix : ∀ R ω ω' a b (ha : 0 ≤ a) (hb : 0 ≤ b) (hab : a + b = 1),
    rotAct R (S.mix ω ω' a b ha hb hab) =
      S.mix (rotAct R ω) (rotAct R ω') a b ha hb hab
  covariant : ∀ R x, rotAct R (encode x) = encode (soActSphere R x)
  faithful : Function.Injective encode
  minimal_convex_hull :
    ∃ μ : S.states, (∀ R, rotAct R μ = μ) ∧
      ∀ ω : S.states, ∃ (x : Metric.sphere (0 : EuclideanSpace ℝ (Fin d)) 1) (t : ℝ),
        0 ≤ t ∧ t ≤ 1 ∧ ω = S.mix (encode x) μ t (1 - t) (by linarith) (by linarith) (by ring)

theorem directional_encoding_levelTheory_forces_d_eq_three
    {d : ℕ} (hd : 2 ≤ d)
    {V : ℕ → Type*} [∀ N, AddCommGroup (V N)] [∀ N, Module ℝ (V N)]
    (Θ : LevelTheory V) (E : DirectionalEncoding d (Θ.system 2))
    (h₁ : (Θ.pair 2 2).TurnsFirst) (h₂ : (Θ.pair 2 2).TurnsSecond)
    (hInt : (Θ.pair 2 2).Interacts) :
    d = 3 ∧ Nonempty (SameStates (Θ.system 2) (ball 3))

theorem linear_psd_automorphism_iff_lorentz_or_parity
    (Φ : HermitianMat (Fin 2) ℂ ≃ₗ[ℝ] HermitianMat (Fin 2) ℂ) :
    (∀ X, 0 ≤ X ↔ 0 ≤ Φ X) ↔
      ∃ (c : ℝ) (hc : 0 < c) (A : SL2C),
        (∀ X, (Φ X).mat = (c : ℂ) • (A.val * X.mat * A.valᴴ)) ∨
        (∀ X, (Φ X).mat = (c : ℂ) • (A.val * X.matᵀ * A.valᴴ))
```

- **Explicit hypotheses & failure modes:** Assumes pre-existing flat Euclidean laboratory space $\mathbb{R}^d$ with `SO(d)`-rotatable detectors (`1206.0630`) or local `HermitianMat (Fin 2) ℂ` effect cones (`1412.8462`). Explicitly track whether `minimal_convex_hull` is derived from Haar averaging + `SO(d)` rep theory (harder half of Müller–Masanes Thm. 1) or kept as an explicit operational postulate. Neither theorem constructs spacetime translations or local fields $\phi(x)$.
- **De-prioritized (`L07-3` — BCC QCA continuum limit, `1306.1934` / `1407.6928`):** Presupposes $\mathbb{Z} \times \mathbb{Z}^3$ and free 1-particle dynamics, and `QuadraticQCALIV.lean:1326` already proves Planck-scale linear-dispersion tension against LHAASO (`2402.06009`).

## 3.3 Where We See No Way (`L07` — Brutal Honesty)

`L07` is the deepest cut in the PhysProof chain: (1) `L01` builds finite-dimensional Type-I matrix algebras, which `L07-1`'s no-go proves cannot even host proper Reeh–Schlieder subalgebras, let alone Type-$\mathrm{III}_1$ HSMI; (2) every known route inputs spacetime geometry or lattice/wedge combinatorics by hand; (3) the causal cone alone fixes neither mass $m$ nor Newton's constant $G$ (`l07_mass_and_coupling_underdetermined_by_causal_cone`), and 4D interacting QFT existence (`constructive_yang_mills_existence_axiom`) plus 4D curved-spacetime QFT construction remain open.

---

# Part IV — Step `L10` (`assumed`) & Joint `J04` (*Hands Off $\sigma$'s Size*)

> **Strict Boundary:** Zero Round 6 target in Part IV touches the numerical value or scale of $\sigma$ (owned by a separate thread). Existing scale results (`PositiveSurfaceFactor`, `SurfaceFactorSize`, `OneNumberOnCurvedHorizons`, `QuarterInThreeDimensions`, `EntropyAcrossFlatHorizon`) are noted strictly as neutral ground truth.

## 4.1 Current Ground Truth in PhysProof (`0605b0cd1` / `20513b8f`)

1. **Flat-space axiomatic area scaling:** `OneSurfaceFactor.exists_factor` (`OneSurfaceFactor.lean:247`), `NonBoxSurfaceFactor.entropy_has_triPrism_factor` (`L4582`), `RoundBodySurfaceFactor.entropy_has_regPrism_and_polytope_factor` (`L5255`, zero `ConvexMonotone`), `RoundBodySurfaceFactor.entropy_has_roundBody_factor` (`L6211`, **requires `ConvexMonotone`** at `L211`), `ExactEntropyNoArea.no_area_term` (`L99`). Every existing witness (`cutPairs`, `neighbourPairs`, `isoPairs`, `repairedIso`) is classical, not quantum `Sᵥₙ`.
2. **Weak-gravity coherent-wave balance:** `CoherentEntropyAreaEinsteinEquiv.coherent_araki_entropy_areaAccel_iff_linearized_einstein` (`L1263`), `EntropyAreaControls.wald_entropy_shift_pointwise_and_equiv` (`L2944`), `ConvergentAreaObstruction.convergentAreaSolution_araki_area_balance` (`L19838`).
3. **5D extremal black-hole counting (`J04`):** `Extremal5DBlackHoleCounting.microstate_matches_5D_horizonArea_div_fourG5` (`L2429`, `PowerSeries ℕ` coefficient `stateCount`, not `MState` / `Sᵥₙ`), `Extremal5DEinsteinMaxwell.equalCharge_einstein_maxwell_iff` (`L1398`), `ThreeCharge5DSupergravity.threeCharge_stu_field_equations_iff` (`L2501`).
4. **Lattice & holographic toy codes (`L13`):** `FermionicFockEntropyBridge.gapped_free_fermion_box_area_law_uniform_vonNeumann` (`L5159`), `GridAreaLaw.UniformAreaLaw` (`L32`, open `sorry`), `PhysProof.Pregeometry.tensorNetwork_contraction_min_cut_bound` (`TensorNetwork.lean:855`), `PhysProof.Pregeometry.perfectTensor_entropy_eq_min_cut` (`PerfectTensorEntropy.lean:109`), `ThreeQutritBulkEntropy.entropy_eq_min_generalizedCost` (`L113`, one hardcoded 3-qutrit code), `HolographicEntropy.ryuTakayanagiEntropy` (`L26`, bare definition).

## 4.2 Smallest Theorems That Really Move `L10` & `J04` in Round 6

### Target `L10-1` (Primary `J04` / `L10` / `L13`): Harlow's Finite-Dim OAQEC $\Longrightarrow$ Quantum RT Formula with Central Area Operator + JLMS

**Proposed Module:** `PhysProof/Physics/Holography/OperatorAlgebraRT.lean` (~1,200–1,800 lines)

```lean
-- Imports: PhysProof.QuantumInfo.VonNeumann,
--          PhysProof.QuantumInfo.Relative,
--          PhysProof.QuantumInfo.DPI,
--          PhysProof.Foundations.Pregeometry.ThreeQutritBulkEntropy

structure FiniteSubalgebraCode (A Abar : Type*) [Fintype A] [DecidableEq A]
    [Fintype Abar] [DecidableEq Abar] where
  Sector : Type*
  [sectorFintype : Fintype Sector]
  [sectorDecEq : DecidableEq Sector]
  BulkIn : Sector → Type*
  BulkOut : Sector → Type*
  [inFintype : ∀ α, Fintype (BulkIn α)]
  [inDecEq : ∀ α, DecidableEq (BulkIn α)]
  [outFintype : ∀ α, Fintype (BulkOut α)]
  [outDecEq : ∀ α, DecidableEq (BulkOut α)]
  V : Matrix (A × Abar) (Σ α, BulkIn α × BulkOut α) ℂ
  isometry : Vᴴ * V = 1

/-- Harlow (2017, arXiv:1607.03901, Thms. 1.1 & 5.1): complementary recovery of a
    block-diagonal bulk algebra M = ⨁_α L(BulkIn α) ⊗ I_{BulkOut α} on A and M' on Abar
    yields a positive central area operator L_A = ⨁_α λ_α I_α with exact quantum RT and
    JLMS (`qRelativeEnt` returns `ENNReal` in `PhysProof/QuantumInfo/Relative.lean:949`). -/
theorem complementary_recovery_implies_quantum_rt_and_jlms
    {A Abar : Type*} [Fintype A] [DecidableEq A] [Fintype Abar] [DecidableEq Abar]
    (C : FiniteSubalgebraCode A Abar)
    (hrec : C.HasComplementaryRecovery) :
    ∃ areaCoeff : C.Sector → ℝ,
      (∀ α, 0 ≤ areaCoeff α) ∧
      (∀ ρ : MState (Σ α, C.BulkIn α × C.BulkOut α),
        Sᵥₙ (C.encode ρ).traceRight =
          (∑ α, C.sectorProb ρ α * areaCoeff α) + C.algebraicEntropy ρ) ∧
      (∀ ρ σ : MState (Σ α, C.BulkIn α × C.BulkOut α),
        qRelativeEnt (C.encode ρ).traceRight (C.encode σ).traceRight =
          C.algebraicRelativeEnt ρ σ)
```

- **Explicit hypotheses & witnesses:** Finite-dimensional Hilbert spaces, isometric encoder `Vᴴ * V = 1`, explicit Wedderburn block decomposition, exact complementary recovery on `A` and `Abar`. Include both `ThreeQutritBulkEntropy` (1-sector) and a **2-sector witness with `areaCoeff 0 ≠ areaCoeff 1`** (genuinely state-dependent central area operator!).
- **Failure modes & mitigations:** Keep `HasComplementaryRecovery` in explicit block-diagonal form to avoid re-proving Wedderburn–Artin; match `ENNReal` `⊤` support edge cases in `Relative.lean:949` (`qRelativeEnt`) identically on both sides of JLMS.
- **Verified papers followed:** Harlow (`1607.03901`, *CMP* 354, 865–912 (2017), Thms. 1.1 & 5.1); `Pastawski2015` (`1503.06237`).

### Target `L10-2` (`ConvexMonotone` Analysis in `RoundBodySurfaceFactor`): `PhysProof/Physics/Gravity/SmoothAndNonConvexSurfaceFactor.lean` (~800–1,200 lines)

**Verified mathematical status of `ConvexMonotone`:**
- Without shift invariance, pure states refute `ConvexMonotone` (a localized Bell pair `|Φ⁺⟩` at $p_1, p_2$ satisfies `nonneg`, `SSA`, Araki–Lieb `triangle`, and `IsCellEntropyUpTo`, yet violates `ConvexMonotone` on concentric balls around $p_1$).
- With `IsRegionEntropy` (`nonneg`, `strongSubadditive`, `triangle`, `shift`), **convex-lens monotonicity `s(B ∩ (· + v) '' B) ≤ s(B)` holds unconditionally**: setting $B_n := \bigcup_{k=0}^{n-1}(B + kv)$ ($n \ge 1$) and $B_0 := B \cap (B + v)$, convexity of $B$ gives $B_1 \cap (B_1 + v) = B_0$ and $B_n \cap (B_n + v) = B_{n-1} + v$ for all $n \ge 2$, while $B_n \cup (B_n + v) = B_{n+1}$ for all $n \ge 1$. Hence `strongSubadditive` + `shift` yields $s(B_{n+1}) + s(B_{n-1}) \le 2 s(B_n)$ for all $n \ge 1$; since $s(B_n) \ge 0$, the sequence $n \mapsto s(B_n)$ is nonnegative and concave on $\mathbb{N}$, hence non-decreasing, giving $s(B_0) \le s(B_1) = s(B)$. (Similarly, all translation-invariant finite-pattern GHZ models satisfy full `ConvexMonotone` via the measure-preserving half-space injection $x \mapsto x + p_{\max} - p_{\min}$.)
- Yet thin shells $B \setminus P_{\mathrm{in}}(n)$ retain area $\approx 2 \cdot 4\pi R^2$, so `IsRegionEntropy` alone still does not close `ball_has_surface_factor_of_factor` without an asymptotic continuity/monotonicity hypothesis.

```lean
-- Imports: PhysProof.Physics.Gravity.RoundBodySurfaceFactor

/-- 1. Free convex-lens monotonicity purely from `IsRegionEntropy`. -/
theorem isRegionEntropy_inter_shift_le {s : Set Space → ℝ}
    (hs : IsRegionEntropy s) {B : Set Space}
    (hconv : Convex ℝ B) (hm : MeasurableSet B) (hb : Bornology.IsBounded B)
    (v : Space) :
    s (B ∩ (· + v) '' B) ≤ s B

/-- 2. Pure-state control (without `shift`): localized Bell pair satisfies nonneg, SSA,
    triangle, and `IsCellEntropyUpTo`, yet violates `ConvexMonotone`. -/
theorem pure_bell_pair_violates_convexMonotone {ε : ℝ} (hε : 0 < ε) : ...

/-- 3. Strictly weaker asymptotic replacement tolerating arbitrary o(t²) non-monotone terms. -/
def AsymptoticConvexMonotone (s : Set Space → ℝ) : Prop :=
  ∀ A B : Set Space, Convex ℝ A → Convex ℝ B → MeasurableSet A → Bornology.IsBounded A →
    MeasurableSet B → Bornology.IsBounded B → A ⊆ B →
    ∀ δ : ℝ, 0 < δ → ∀ᶠ t : ℝ in atTop, s (grown t A) ≤ s (grown t B) + δ * t ^ 2

theorem ball_has_surface_factor_of_asymptotic_mono {s : Set Space → ℝ} {ε σ : ℝ} {η : ℝ → ℝ}
    (hs : IsRegionEntropy s) (hrot : RotationInvariant s) (hnull : NullInsensitive s)
    (hε : 0 < ε) (hshare : ShareFadesAcross s ε η) (hη : Tendsto η atTop (𝓝 0))
    (hblk : HasBlockSurfaceFactor s σ) (hamono : AsymptoticConvexMonotone s)
    {R : ℝ} (hR : 0 < R) (v : Space) :
    Tendsto (perSquare s (Metric.ball v R)) atTop (𝓝 (σ * ballWallArea R))

/-- 4. Zero-monotonicity non-convex polyhedra (two bounded convex polytopes meeting along
    a separating hyperplane `{x | ⟨x, w⟩ = d}`). -/
theorem planar_glued_polytopes_has_surface_factor ...
```

- **Verified papers followed:** `Casini2004` (`hep-th/0312238`), `Casini2002` (`hep-th/0211253`).

### Target `L10-3` (Direct `J04` Type-Level Closure on 5D BH): `PhysProof/Physics/QuantumGravity/Extremal5DMicrostateEntropy.lean` (~400–600 lines)

```lean
-- Imports: PhysProof.Physics.QuantumGravity.Extremal5DBlackHoleCounting,
--          PhysProof.QuantumInfo.VonNeumann,
--          PhysProof.QuantumInfo.Prob

def MicrostateBasis (Q N : ℕ) : Type :=
  { f : Fin (4 * Q) → (Fin N → ℕ) × (Fin N → Bool) //
      (∀ c (k : Fin N), (f c).1 k ≤ N) ∧
      ∑ c : Fin (4 * Q), ∑ k : Fin N,
        (k.val + 1) * ((f c).1 k + if (f c).2 k then 1 else 0) = N }

theorem card_microstateBasis_eq_stateCount (Q N : ℕ) :
    Fintype.card (MicrostateBasis Q N) =
      Extremal5DBlackHoleCounting.stateCount Q N

noncomputable def microcanonicalState (Q N : ℕ) (hQ : 1 ≤ Q) :
    MState (MicrostateBasis Q N) :=
  @MState.uniform (MicrostateBasis Q N) _ _ (by
    rw [← Fintype.card_pos_iff, card_microstateBasis_eq_stateCount]
    exact Extremal5DBlackHoleCounting.stateCount_pos Q N hQ)
```
Combined with `Sᵥₙ_le_log_d` (`VonNeumann.lean:34`) and `Sᵥₙ_ofClassical` + `ProbDistribution.Hₛ_uniform` (`VonNeumann.lean:58`, `Prob.lean:238`), proves `microcanonicalState (Q1 * Q5) N (Nat.mul_pos hQ1 hQ5)` uniquely maximizes `Sᵥₙ` over `MState (MicrostateBasis (Q1 * Q5) N)` and satisfies `Sᵥₙ (microcanonicalState ...) / (horizonArea (p N) / (4 * G5)) → 1`.
- **Honest scope:** Still assumes the D1–D5–P string oscillator spectrum and charge-radius equations (`h_string_D1`, `h_string_D5`, `h_string_KK`), and `Sᵥₙ` is microcanonical degeneracy entropy, not spatial entanglement entropy of a pure state.
- **Verified papers followed:** `StromingerVafa1996` (`hep-th/9601029`), Callan & Maldacena (`hep-th/9602043`).

### Target `L10-4` (Genuine Quantum `Sᵥₙ` Witness for Discrete `IsBlockEntropy`): `PhysProof/Physics/Gravity/QuantumLatticeSurfaceWitness.lean` (~400–600 lines)
Constructs an infinite-lattice dimerized Bell-pair / finite-range perfect-tensor witness directly on `Finset (Fin 3 → ℤ)` using `Sᵥₙ_strong_subadditivity` (`PhysProof/QuantumInfo/SSA.lean:263`) and `Sᵥₙ_triangle_ineq_one_way` (`SSA.lean:365`), verifying discrete `IsBlockEntropy` + `ShareFadesAcross` ($\eta(d) = 0$ for $d > R$), paired with exponential `qMutualInfo` decay for `fermiSeaReducedState` from Combes–Thomas propagator decay in `GappedFreeFermionAreaLaw.lean` (`Wolf et al. 2008`, `0704.3906`). Its surface factor $\sigma_{\mathrm{model}}$ reflects the lattice/gap scale, not $1/(4G)$.

## 4.3 Where We See No Way (`L10` & `J04` — Brutal Honesty)

1. **No derivation of $S_{\mathrm{hor}} = A/(4G\hbar)$ from `L01`–`L09`:** Scale-free continuum rules with fading sharing force $\sigma = 0$ (`ExactEntropyNoArea.no_area_term`); UV-regulated QFT entanglement entropy (`Bombelli et al. 1986`; `Srednicki 1993`, `hep-th/9303048`) scales with matter species count $N_s/\varepsilon^2$ (species problem), not $1/(4G)$, without extra induced-gravity (`gr-qc/9404039`; `0806.3976`) or string/holographic postulates.
2. **No derivation of `ClausiusOnLocalHorizons` or `OpenStep_L10_CoherentAreaBalance`:** Both are proved logically equivalent (`↔`) to Einstein's equation; why curved horizons equilibrate is where gravity enters by hand.
3. **No derivation of geometric area from Harlow's $\mathcal{L}_A$:** Identifying the algebraic center $\mathcal{L}_A \in \mathcal{Z}(\mathcal{M})$ with Riemannian area $A/(4G)$ requires bulk AdS/CFT dynamics.
4. **Full removal of continuity/monotonicity on curved bodies stays open:** Neither a proof nor a translation-invariant counterexample eliminating `AsymptoticConvexMonotone` for balls is known.

---

# Part V — Step `L18`: *"Measured gravity $\Longrightarrow$ A prediction of its own"* (`missing`)

## 5.1 Current Ground Truth & Logical Obstruction (`0605b0cd1` / `20513b8f`)

In `lab-chain.json`, `L18` is `missing`: *"The chain ends in the equation we already had. Without a number that differs, no experiment can favour the information story over general relativity."* Respecting `scout-2`:
- `H15`–`H17` are permanently closed (graph/walk dimension sieves fail structurally; `ThreeRegions.lean`).
- `H1` (Everpresent $\Lambda$ Model 1, `Ahmed2004Everpresent`, `astro-ph/0209274`) failed on DESI DR2 + Pantheon+ ($\ln B = -10.61$; $-11.62$ with crashes; $-16.02$ with compressed CMB).
- `H18` (Everpresent $\Lambda$ Model 2, `Zwane, Afshordi & Sorkin 2018`, `1703.06265`, Eqs. (7)–(8)) is locked pre-registration awaiting a separate empirical lane (zero runs executed here).

**Exact logical obstruction:** Because `PhysProof.EinsteinFromClausius.einstein_equation_iff_clausius_and_conservation` (`ClausiusEinsteinEquivalence.lean:164`) and `CoherentEntropyAreaEinsteinEquiv.coherent_araki_entropy_areaAccel_iff_linearized_einstein` (`L1263`) prove strict biconditionals (`↔`), the solution sets of the continuum chain and classical/linearized GR are **set-theoretically identical**, forcing $\Delta\mathcal{O} \equiv 0$ on every observable functional. Adding 1-loop QFT log-area terms shifts $dS/dA$ by $\lesssim 10^{-70}$ for solar-mass horizons — over 65 orders of magnitude below Cassini's $2.3 \times 10^{-5}$ PPN precision (`Bertotti2003`). **No theorem purely inside `L01`–`L17` can fill `L18` without an explicit extra UV/discrete physical model plus empirical data.**

## 5.2 Smallest Honest Theorems That Move `L18` in Round 6

### Target `L18-1` (Primary Structural No-Go): `PhysProof/Physics/Gravity/ChainObservationalEquivalence.lean` (~200–300 lines)

```lean
-- Imports: PhysProof.Physics.Gravity.ClausiusEinsteinEquivalence,
--          PhysProof.Physics.Gravity.CoherentEntropyAreaEinsteinEquiv,
--          PhysProof.Validation.TestablePrediction

theorem nonlinear_chain_observationally_indistinguishable_from_gr
    {U : Set Coordinates} (hconn : IsPreconnected U) {ħ G : ℝ} (hħ : 0 < ħ) (hG : 0 < G) :
    NonlinearChainSolutions U ħ G = NonlinearGRSolutions U G ∧
    ∀ {α : Type*} (Obs : ((Coordinates → Matrix (Fin 4) (Fin 4) ℝ) ×
        (Coordinates → Matrix (Fin 4) (Fin 4) ℝ)) → α),
      Obs '' NonlinearChainSolutions U ħ G = Obs '' NonlinearGRSolutions U G

theorem linearized_coherent_chain_indistinguishable_from_gr
    {m G : ℝ} (hm : 0 < m) (hG : 0 < G) {α : Type*}
    (Obs : ((MinkowskiSpace → Matrix (Fin 4) (Fin 4) ℝ) × SchwartzSpace4) → α) :
    Obs '' { p | LinearizedAreaIdentity.AdmissiblePerturbation p.1 ∧
        EntropyToGravityEndToEndChain.OpenStep_L10_CoherentAreaBalance m hm G p.1 p.2 } =
    Obs '' { p | LinearizedAreaIdentity.AdmissiblePerturbation p.1 ∧
        ∀ (x : MinkowskiSpace) (a b : Fin 4),
          linEinstein p.1 a b x =
            8 * Real.pi * G *
              ClassicalWaveModularEnergy.classicalWaveStressEnergy m hm p.2 x a b }

theorem log_area_correction_below_cassini_uncertainty
    {ℓP r γ : ℝ} (hℓ : 0 < ℓP) (hℓ_ub : ℓP ≤ 17 / 10 ^ 36)
    (hr : 2950 ≤ r) (hγ : |γ| ≤ 1000) :
    |4 * γ * ℓP ^ 2 / (4 * Real.pi * r ^ 2)| < (1 : ℝ) / 10 ^ 70 ∧
    (1 : ℝ) / 10 ^ 70 < 23 / 10 ^ 6
```
(Verified numerically: LHS $\le 1.06 \times 10^{-74} < 10^{-70} < 2.3 \times 10^{-5}$. Must be presented strictly as an obstruction/equivalence metatheorem, never as an empirical test.)

### Target `L18-2` (Pure-Math Pre-Computation Kinematics for Locked `H18` — Zero Data Run): `PhysProof/Physics/Cosmology/EverpresentLambdaModel2Kinematics.lean` (~200–300 lines)

```lean
noncomputable def model2EmSq (a_eq : ℝ) (ωHat : ℝ → ℝ) (a : ℝ) : ℝ :=
  (a ^ (-3 : ℤ) + a_eq * a ^ (-4 : ℤ)) / (1 - Real.tanh (ωHat (Real.log a)))

/-- 1. 100% completion (zero crashed histories) & exact matter-fraction bounds `(0, 2/(1+a_eq))`
    (note `Ω_{m0} > 1` is allowed when `Ω_de(0) ∈ (-1, 0)` in flat FLRW!). -/
theorem model2_strictly_pos_and_matter_fraction_bounds
    {a_eq a : ℝ} (haeq : 0 ≤ a_eq) (ha : 0 < a) (ωHat : ℝ → ℝ) :
    0 < model2EmSq a_eq ωHat a ∧
    0 < (1 - Real.tanh (ωHat 0)) / (1 + a_eq) ∧
    (1 - Real.tanh (ωHat 0)) / (1 + a_eq) < 2 / (1 + a_eq)

/-- 2. No hidden ΛCDM limit: any constant realization `ωHat ≡ c` gives decelerating EdS,
    strictly differing from every flat ΛCDM with `Ω_{Λ0} > 0` for all `a ∈ (0, 1)`. -/
theorem model2_constant_realization_eq_eds_ne_lcdm
    {a_eq c a Ωm0 : ℝ} (haeq : 0 ≤ a_eq) (ha0 : 0 < a) (ha1 : a < 1)
    (hΩ0 : 0 < Ωm0) (hΩΛ : Ωm0 * (1 + a_eq) < 1) :
    model2EmSq a_eq (fun _ => c) a / model2EmSq a_eq (fun _ => c) 1 =
      (a ^ (-3 : ℤ) + a_eq * a ^ (-4 : ℤ)) / (1 + a_eq) ∧
    model2EmSq a_eq (fun _ => c) a / model2EmSq a_eq (fun _ => c) 1 ≠
      Ωm0 * (a ^ (-3 : ℤ) + a_eq * a ^ (-4 : ℤ)) + (1 - Ωm0 * (1 + a_eq))

/-- 3. Exact late-time (`a_eq = 0`) deceleration identity:
    `q(λ) < 0 ↔ (1 + tanh(ωHat λ)) * ωHat'(λ) > 1`, forcing `ωHat'(λ) > 1/2`. -/
theorem model2_deceleration_formula_and_accel_iff
    {ωHat : ℝ → ℝ} {λ dω : ℝ} (hd : HasDerivAt ωHat dω λ) :
    HasDerivAt (fun u => Real.log (model2EmSq 0 ωHat (Real.exp u)))
      (-3 + (1 + Real.tanh (ωHat λ)) * dω) λ ∧
    ((-1 - (-3 + (1 + Real.tanh (ωHat λ)) * dω) / 2 < 0) ↔
      1 < (1 + Real.tanh (ωHat λ)) * dω) ∧
    (1 < (1 + Real.tanh (ωHat λ)) * dω → (1 / 2 : ℝ) < dω)
```

### Target `L18-3` (Conditional `TestablePrediction.falsify` Bridges): `PhysProof/Physics/Gravity/CausalSetGrainTension.lean` (~250–350 lines)
1. **`L18-3a` (Causal-set grain-size incompatibility, `B7` + `L10`):** Combining horizon-molecule matching $S_{\mathrm{mol}} = c_{\mathrm{mol}} A/\ell_{\mathrm{cs}}^2 = A/(4\ell_P^2)$ (`1909.08620`, `2404.11670`) with $\alpha = (\ell_P/\ell_{\mathrm{cs}})^2/2$ (`2304.03819` Eq. 3.9) forces $8 c_{\mathrm{mol}} \alpha = 1$, refuting the conjunction via `TestablePrediction.falsify` under any empirical bound $\alpha \le \alpha_{\max}$ with $8 c_{\mathrm{mol}} \alpha_{\max} < 1$ (refuting only the simultaneous pair of scale identifications, not causal-set theory).
2. **`L18-3b` (Planck-scale BCC Weyl QCA vs. LHAASO GRB 221009A):** Wires `QuadraticQCALIV.linear_lag_photon_pair_diagonal_gt_lhaaso_limit` (`L1326`) directly to `PhysProof.eqg_lower_bound_linear : Measurement` (`LorentzViolationGRBTest.lean:53`, `LHAASO2024`, `2402.06009`) via `TestablePrediction.falsify`, stating explicitly that parity-symmetric quadratic models (`productCosDisp`) survive by $> 10^{15}$.

## 5.3 Where We See No Way (`L18` — Brutal Honesty)

Pure mathematics cannot manufacture an empirical deviation where `↔` equivalence to GR holds. Resolving `L18` requires an explicit extra UV/discrete physical model plus external empirical data — e.g., a dedicated empirical lane executing locked `H18` (Model 2 on DESI DR2 + Pantheon+), or future interferometric (`GQuEST`, `2404.07524`) and tabletop decoherence-diffusion (`Oppenheim2023Decoherence`; `2309.09105`) measurements.

---

# Part VI — Unified Round 6 Priority & Engineering Matrix

| Priority | Target | Step | Proposed New Module (Zero New External Deps) | Effort / Risk | Honest Map Impact |
| :---: | :--- | :---: | :--- | :--- | :--- |
| **P1** | **`B6-A` + `B6-B`** | `B6` | `PhysProof/Foundations/Pregeometry/CanonicalKQuasiLayerLinkSum.lean` & `ThreeLayerBD4Obstruction.lean` | **Low–Med** (~650–900 lines) | Crosses `PP-0512`'s $c = 1/4$ barrier for link-action $\le k$-QL orders (`missing` $\to$ `special case`) + proves the $(3/4)^b$ raw triangle-inequality floor & exact $R$-factorization. |
| **P2** | **`B9-A1`** | `B9` | `PhysProof/Foundations/Pregeometry/DeSitterFourDimensionalCurvatureLimit.lean` | **Medium** (~600–900 lines) | Initial non-perturbative curved 4D BD curvature limit + interior bulk EH recovery joined to `ContractedBianchi` / `EinsteinHilbertVariation` (`missing` $\to$ `special case`). |
| **P3** | **`L18-1` + `L18-2`** | `L18` / `B7` | `PhysProof/Physics/Gravity/ChainObservationalEquivalence.lean` & `PhysProof/Physics/Cosmology/EverpresentLambdaModel2Kinematics.lean` | **Low** (~400–600 lines) | Formalizes exact `L18` obstruction ($\Delta\mathcal{O} \equiv 0$) & pre-computation `H18` kinematics without running data. |
| **P4** | **`L10-1`** | `L10` / `J04` / `L13` | `PhysProof/Physics/Holography/OperatorAlgebraRT.lean` | **Medium** (~1,200–1,800 lines) | Upgrades `L13`/`J04` from one 3-qutrit code to general Harlow finite-dim OAQEC + state-dependent central area operator + JLMS (0 touch to $\sigma$'s size). |
| **P5** | **`L10-2` + `L10-3`** | `L10` / `J04` | `PhysProof/Physics/Gravity/SmoothAndNonConvexSurfaceFactor.lean` & `PhysProof/Physics/QuantumGravity/Extremal5DMicrostateEntropy.lean` | **Low–Med** (~1,200–1,800 lines) | Shrinks `ConvexMonotone` gap (free convex-lens mono, `AsymptoticConvexMonotone`, non-convex polyhedra) + closes `PowerSeries` vs `Sᵥₙ` type gap at `J04` (0 touch to $\sigma$'s size). |
| **P6** | **`L07-1`** | `L07` | `PhysProof/Physics/QFT/ModularNetConstruction.lean` | **High** (~2,000–3,500 lines) | Deepest `L07` advance: builds positive-energy translation group from pure HSMI (`N ⊆ M, Ω`), null-shifted free-scalar witness, and finite-dim Type-I no-go. |
| **P7** | **`L07-2`, `L10-4`, `L18-3`, `B9-B1`** | Multi | `OperationalSpacetimeSymmetry.lean`, `QuantumLatticeSurfaceWitness.lean`, `CausalSetGrainTension.lean`, flat 4D diamond joint limit | **Med–High** | Operational `SO(3)`/`SL2C` bridge, genuine `Sᵥₙ` lattice witness, `TestablePrediction.falsify` bridges, and flat 4D $4\pi\tau^2$ joint-volume baseline. |

---

# Part VII — Verified Citation Ledger

Every paper below was verified directly against `PhysProof/references.bib` or primary arXiv/journal records:

| Key / Label | Authors & Year | Identifier / Venue | Verification Status |
| :--- | :--- | :--- | :--- |
| `KleitmanRothschild1975` | D. J. Kleitman & B. L. Rothschild (1975) | *Trans. AMS* **205**, 205–220 · DOI `10.1090/S0002-9947-1975-0369090-9` | In `references.bib` |
| `LoomisCarlip2018` | S. P. Loomis & S. Carlip (2018) | `arXiv:1709.00064` · *CQG* **35**, 024002 · DOI `10.1088/1361-6382/aa980b` | In `references.bib` + opened |
| `MathurSinghSurya2021` | A. Mathur, A. A. Singh & S. Surya (2021) | `arXiv:2009.07623` · *CQG* **38**, 045017 · DOI `10.1088/1361-6382/abd300` | Opened (arXiv/CQG) |
| `CarlipCarlipSurya2023` | P. Carlip, S. Carlip & S. Surya (2023) | `arXiv:2209.00327` · *CQG* **40**, 095004 · DOI `10.1088/1361-6382/acc50c` | In `references.bib` + opened |
| `CarlipCarlipSurya2024` | P. Carlip, S. Carlip & S. Surya (2024) | `arXiv:2311.18238` · *CQG* **41**, 145005 | Opened (arXiv/CQG) |
| `Carlip2024` | S. Carlip (2024) | `arXiv:2405.14059` | Opened (arXiv) |
| `GibbonsSolodukhin2007` | G. W. Gibbons & S. N. Solodukhin (2007) | `arXiv:hep-th/0703098` · *Phys. Lett. B* **649**, 317–324 | Opened (arXiv) |
| `BenincasaDowker2010` | D. M. T. Benincasa & F. Dowker (2010) | `arXiv:1001.2725` · *PRL* **104**, 181301 · DOI `10.1103/PhysRevLett.104.181301` | In `references.bib` + opened |
| `BenincasaDowkerSchmitzer2011` | D. M. T. Benincasa, F. Dowker & B. Schmitzer (2011) | `arXiv:1011.5191` · *CQG* **28**, 105018 · DOI `10.1088/0264-9381/28/10/105018` | In `references.bib` + opened |
| `DowkerGlaser2013` | F. Dowker & L. Glaser (2013) | `arXiv:1305.2588` · *CQG* **30**, 195016 · DOI `10.1088/0264-9381/30/19/195016` | Opened (arXiv/CQG; not in `references.bib`) |
| `BuckDowkerJubbSurya2015` | M. Buck, F. Dowker, I. Jubb & S. Surya (2015) | `arXiv:1502.05388` · *CQG* **32**, 205004 · DOI `10.1088/0264-9381/32/20/205004` | In `references.bib` + opened |
| `BelenchiaBenincasaDowker2016` | A. Belenchia, D. M. T. Benincasa & F. Dowker (2016) | `arXiv:1510.04656` · *CQG* **33**, 245018 | Opened (arXiv) |
| `MachetWang2021` | L. Machet & J. Wang (2021) | `arXiv:2007.13192` · *CQG* **38**, 015010 | Opened (arXiv) |
| `Dowker2021` | F. Dowker (2021) | `arXiv:2007.13206` · *CQG* **38**, 075018 · DOI `10.1088/1361-6382/abc2fd` | Opened (arXiv/CQG) |
| `MoradiYazdiZilhao2025` | **H. Moradi**, Y. K. Yazdi & M. Zilhão (2025) | `arXiv:2407.03395` · *CQG* **42**, 045017 | Opened (arXiv; initial fixed) |
| `DowkerLiuLloydJones2025` | F. Dowker, R. Liu & D. Lloyd-Jones (2025) | `arXiv:2501.00139` · *CQG* **42**, 205006 | Opened (arXiv/CQG) |
| `Borchers1992` / `1996` | H.-J. Borchers (1992, 1996) | *CMP* **143**, 315 (`10.1007/BF02099011`); *CMP* **179**, 703 (`10.1007/BF02100104`) | Opened (journal records) |
| `Wiesbrock1993` / `1998` | H.-W. Wiesbrock (1993, 1998) | *CMP* **157**, 83 (`10.1007/BF02098019`); *CMP* **193**, 269 (`10.1007/s002200050329`) | Opened (journal records) |
| `BrunettiGuidoLongo2002` | R. Brunetti, D. Guido & R. Longo (2002) | `arXiv:math-ph/0203021` · *Rev. Math. Phys.* **14**, 759 (`10.1142/S0129055X02001387`) | Opened (arXiv) |
| `MullerMasanes2013` | M. P. Müller & Ll. Masanes (2013) | `arXiv:1206.0630` · *NJP* **15**, 053040 · DOI `10.1088/1367-2630/15/5/053040` | Opened (arXiv/NJP) |
| `HohnMuller2016` | P. A. Höhn & M. P. Müller (2016) | `arXiv:1412.8462` · *NJP* **18**, 063026 · DOI `10.1088/1367-2630/18/6/063026` | Opened (arXiv/NJP) |
| `DArianoPerinotti2014` / `Bisio2016` | G. M. D'Ariano, P. Perinotti (2014); A. Bisio et al. (2016) | `1306.1934` (*PRA* **90**, 062106); `1407.6928` (*Ann. Phys.* **368**, 177) | In `references.bib` |
| `Harlow2017` / `Pastawski2015` | D. Harlow (2017); F. Pastawski et al. (2015) | `1607.03901` (*CMP* **354**, 865); `1503.06237` (*JHEP* **06**, 149) | Opened / `Pastawski2015` in bib |
| `Casini2002` / `Casini2004` | H. Casini (2002, 2004) | `hep-th/0211253`; `hep-th/0312238` (*CQG* **21**, 2351) | In `references.bib` |
| `StromingerVafa1996` / `CallanMaldacena1996` | A. Strominger & C. Vafa (1996); C. G. Callan & J. M. Maldacena (1996) | `hep-th/9601029` (*PLB* **379**, 99); `hep-th/9602043` (*NPB* **472**, 591) | `StromingerVafa1996` in bib / opened |
| `Wolf2008` / `Bombelli1986` / `Srednicki1993` | M. M. Wolf et al. (2008); L. Bombelli et al. (1986); M. Srednicki (1993) | `0704.3906` (*PRL* **100**, 070502); *PRD* **34**, 373; `hep-th/9303048` (*PRL* **71**, 666) | Opened (arXiv/APS) |
| `Jacobson1994Induced` / `1995` / `DvaliSolodukhin2008` | T. Jacobson (1994, 1995); G. Dvali & S. N. Solodukhin (2008) | `gr-qc/9404039`; `gr-qc/9504004` (*PRL* **75**, 1260); `0806.3976` | In `references.bib` |
| `DorauMuch2026` / `Bertotti2003` | P. Dorau & A. Much (2026); B. Bertotti, L. Iess & P. Tortora (2003) | `2510.24491` (*PRL* **136**, 091602); *Nature* **425**, 374 (`10.1038/nature01997`) | In `references.bib` |
| `Ahmed2004Everpresent` / `Zwane2018` / `Das2023` | M. Ahmed et al. (2004); N. Zwane, N. Afshordi & R. D. Sorkin (2018); S. Das et al. (2023) | `astro-ph/0209274` (*PRD* **69**, 103523); `1703.06265` (*CQG* **35**, 194002); `2304.03819` (*JCAP* **10**, 047) | `Ahmed2004Everpresent` in bib / opened |
| `Barton2019` / `HomsakVeroni2024` | C. Barton et al. (2019); V. Homšak & S. Veroni (2024) | `1909.08620` (*PRD* **100**, 126008); `2404.11670` (*PRD* **110**, 026015) | Opened (arXiv/PRD) |
| `LHAASO2024` / `Vermeulen2025GQuEST` / `Patra2025QUEST` | Z. Cao et al. (2024); S. M. Vermeulen et al. (2025); A. Patra et al. (2025) | `2402.06009` (*PRL* **133**, 071501); `2404.07524` (*PRX* **15**, 011034); `2410.09175` (*PRL* **135**, 101402) | In `references.bib` |
| `Oppenheim2023Decoherence` / `KryhinSudhir2025` | J. Oppenheim et al. (2023); S. Kryhin & V. Sudhir (2025) | `2203.01982` (*Nat. Commun.* **14**, 7910); `2309.09105` (*PRL* **134**, 061501) | `Oppenheim2023Decoherence` in bib / opened |
