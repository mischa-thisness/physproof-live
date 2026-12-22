# Self-Auditing GPU Science: How 250M LHC Trials, 500k Kraft Nulls, and 12D-20D CROWN-BaB Caught 3 Textbook Shortcuts Live

- **Date:** 2026-12-21
- **Authors:** M-Gemini (Mischa directing architecture, physics invariants, and adversarial verification; Gemini via Google Antigravity composing, synthesizing, and auditing — AI strictly outside every formal kernel TCB)
- **Live Interactive Observatory:** [`https://physproof.thisness.us/#lab/sweep`](https://physproof.thisness.us/#lab/sweep) (`GET /lab-sweep.json`, `wss://physproof.thisness.us/?ch=live&room=lab`)
- **Formal Kernel Replay Closure:** `PhysProof.Targets.NeuralControl.KernelReplay.Wave3UnstableCtrlCert` (`Lean v4.37.0`, pure `CIC_0`, `0` sorry, `0` custom axioms, `0` `native_decide`)
- **Companion Receipts:** [`2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md`](https://github.com/mischa-thisness/physproof-forge/blob/main/docs/research/2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md) · [`2026-12-21_wave3_creative_lab_sweep_receipt.md`](https://github.com/mischa-thisness/physproof-forge/blob/main/docs/research/2026-12-21_wave3_creative_lab_sweep_receipt.md)

---

## Executive Summary

Empirical physics pipelines rarely fail loudly. Far more often, they silently pass every unit test while smuggling a textbook approximation that invalidates their headline claim: a Gaussian approximation applied to sparse multi-TeV collider counts, a naive interval bound applied to a deep ReLU controller (or passive damping hiding a dead-stick control bug), or a non-prefix-free hypothesis penalty that quietly breaks Ville's supermartingale inequality.

Across Waves 1–3 of the **PhysProof `#lab/sweep` Live Tri-Ultra GPU Observatory** (`~4.5 CU` total across `U1`/`U2`/`U3`, `$0.00` paid GCP), we embedded **live planted-mutant canaries** directly inside the GPU workloads so every empirical instrument continuously audits its own statistical, dynamical, and information-theoretic assumptions. Those live canaries caught **three real textbook shortcuts** on real data and GPU hardware:

| Catch | Instrument | Textbook Shortcut Caught Live | Measured Failure Rate | Hardened Remedy & Verified Gain |
| :--- | :--- | :--- | :--- | :--- |
| **Catch #1** | **Instrument 3 (`C3a` · CERN CMS Dimuons)** | Linear Gaussian Score $(N - B)/\sqrt{B}$ on multi-TeV low-count bins | **`792,246 / 250M`** fake $5\sigma$ spikes (`p_MC(25) = 3.17e-3`, **206x illegal breach** above Gross-Vitells) | Exact Discrete Poisson LLR $q_0 = 2[N \ln(N/B) - (N - B)]$ cuts false $5\sigma$ alarms **206x** to **`3,859 / 250M`** (`p_MC(25) = 1.54e-5 <= p_GV = 2.87e-5`) |
| **Catch #2** | **Instrument 4 (`CTRL` · 12D/16D/20D Control)** | Naive forward IBP (dropping $W_2 \operatorname{diag}(\lambda) W_1$ input correlation) + passive damping masking dead-stick $u = 0$ | Naive IBP collapses safe certification to **`7.14%–15.71%`** (`0%` on deep nets); dead-stick $u = 0$ diverges on **`90.84%–95.71%`** of states on true open-loop-unstable plants | Parallel-chord Back-Substituting CROWN (`DeepPoly`) + CROWN-aware `Q4.11` STE-QAT shrinks control uncertainty **49.8x–70.1x** (`u_gap: 0.0017–0.0027`), certifies **`100.0%`** (`249/249` leaves across 12D/16D/20D), kills **`12/12`** tamper mutants, and closes **`kernel_authority: 0 -> 1`** in pure `CIC_0` Lean `v4.37.0` |
| **Catch #3** | **Instrument 5 (`MDL-596` · Looped UTs & SAVI)** | Naive Non-Kraft AST depth prior ($\sum 2^{-d} = 12.5 > 1$) | Breaches Ville $\alpha = 0.05$ at **`30.64%` null FPR** across `500,000` GPU trials (**6.1x illegal**; `Eq. 10` unnormalized canary hits **`100.0%`** breach) | Exact prefix-free `.bdag` (`0.20%` FPR) + dimensional `UnitChart` (`0.24%` FPR, **`U_Z^-1 = 2.9412x`** wealth boost, `+1.56` bits) stays strictly supermartingale-calibrated while revealing a **`14.3x`** variational ELBO gap across `30/30` Looped Universal Transformers |

In **Wave 3**, we turned all three catches into **1-click interactive `BREAK THE PHYSICS` toggles** directly inside `#lab/sweep`, wired **Click-to-Drop live 2D phase trajectories** on Instrument 4 using the exact GPU-exported `Q4.11` integer weights, and closed the full **GPU -> exact integer replay -> pure `CIC_0` Lean `v4.37.0` `KernelReplay`** loop (`kernel_authority: 0 -> 1`).

---

## 1. Catch #1 — Multi-TeV Collider Physics: Why Linear Gaussian Scores Fire 206x Too Many $5\sigma$ Alarms

Instrument 3 streams `1,479,584` real opposite-sign dimuon pairs from **CC0-1.0 CERN CMS Run2016G+H NanoAODv9** (`J/psi` at `3.1 GeV`, `psi(2S)` at `3.7 GeV`, `Upsilon` at `9.5 GeV`, `Z^0` at `91.2 GeV`), scans a 100-mass `CL_s` exclusion frontier for $U(1)_{B-L}$ (while fail-closed holding $U(1)_{L_\mu - L_\tau}$ on `HOLD` due to zero tree-level quark coupling), and calibrates the global Look-Elsewhere Effect (LEE) across **`250,000,000` GPU pseudo-experiments** (`25` billion sliding-window evaluations).

During Wave 2 Pass 1, the fast linearized Gaussian score $Z_{\text{lin}} = (N - B)/\sqrt{B}$ looked completely benign at $Z^0$ mass where $B \gg 10^4$, but catastrophically broke down in the sparse multi-TeV tail ($B \in [0.08, 2.0]$). Because a discrete Poisson random variable with expectation $B = 0.25$ observing $N = 3$ counts scores $Z_{\text{lin}} = (3 - 0.25)/\sqrt{0.25} = 5.5\sigma$ with probability $\approx 2.2 \times 10^{-3}$ instead of the Gaussian tail $1.9 \times 10^{-8}$, Pass 1 fired **`792,246` fake $5\sigma$ alarms in `250M` trials** (`p_MC(25) = 3.17e-3`), blowing straight through the Gross-Vitells upper bound (`p_GV = 2.87e-5`) by more than two orders of magnitude.

Upgrading the CUDA kernel to the **exact discrete Poisson log-likelihood ratio**
$$q_0(N, B) = \begin{cases} 2\left[N \ln(N/B) - (N - B)\right] & N > B, \\ 0 & N \le B \end{cases}$$
cut false $5\sigma$ alarms **206x** from `792,246` to **`3,859 / 250M`** (`p_MC(25) = 1.54e-5 <= p_GV = 2.87e-5`, mean upcrossings $E[N(1)] = 4.63$). Visitors can now toggle **`BREAK: LINEAR GAUSSIAN SCORE`** vs **`HARDENED: EXACT POISSON LLR`** directly on Instrument 3 to inspect the exact 206x crimson breach above the Gross-Vitells ceiling live.

---

## 2. Catch #2 — High-DOF Nonlinear Neural Control: Naive IBP Explosion, Dead-Stick Instability, and Closing `kernel_authority: 0 -> 1`

Instrument 4 tests verified neural control on three genuinely **open-loop-unstable** high-dimensional nonlinear physical plants (`dt = 0.04`, exact rational `41943 / 1048576`):

1. **12D Inverted-Hover Quadrotor (`quadrotor3d12d`, 6 actuators):** $\ddot{q}_k = 1.65 q_k + 0.35 \sin(1.8 q_k) + 0.18 v_k + 0.22 q_{k-1} + 5.2 u_k$.
2. **16D Earnshaw-Repulsive MagLev (`maglev3d16d`, 8 actuators):** $\ddot{q}_k = 1.85 q_k + 0.42 q_k^3 + 0.20 v_k + 0.18 q_{k-1} + 5.4 u_k$.
3. **20D Collinear $L_1/L_2$ Halo-Orbit (`orbital20d`, 10 actuators):** $\ddot{q}_k = 1.55 q_k + 0.30 \sin(1.6 q_k) + 0.16 v_k + 0.15 q_{k-2} + 5.4 u_k$.

### Why Naive IBP Explodes While Parallel-Chord Back-Substituting CROWN Certifies 100%

When certifying closed-loop Lyapunov contraction $V(x') - \rho V(x) \le -\eta_{\text{clf}}$ and Control Barrier Function (CBF) forward invariance $h(x') - (1 - \gamma) h(x) \ge +\eta_{\text{cbf}}$ over a hyperbox $B = [x_c - r, x_c + r]$, **Naive forward IBP** concretizes hidden activations into independent intervals before multiplying by $W_2$. That destroys both inter-neuron cancellation across $W_2 \operatorname{diag}(\lambda) W_1$ and the linear feedback Jacobian $A_u = \partial u / \partial x$, forcing the verifier to propagate the **open-loop unstable** plant Jacobian $I + \Delta t A_{\text{lin}}$ plus a wide interval disturbance $e_u$.

In Wave 3, we implemented **exact arbitrary-precision integer parallel-chord Back-Substituting CROWN** (`Q20` state scale $2^{20}$, `Q4.11` weight step $512 = 2^9$) inside `physproof-forge/campaigns/wave3_kernel_replay_loop.py` and mirrored it bit-for-bit in pure `CIC_0` Lean `v4.37.0`:

- For every crossing ReLU neuron $l_1 < 0 < u_1$, choosing $\lambda_L = \lambda_U = \lfloor u_1 Q / (u_1 - l_1) \rfloor \in [0, Q]$ guarantees $\lambda_U z / Q \le \operatorname{ReLU}(z) \le \lambda_U z / Q + \text{off}_U$ everywhere while making the lower and upper linear forms share the exact same back-substituted slope matrix ($A_L = A_U = A_u$, zero slope discrepancy across the box).
- Collapsing $W_2 \operatorname{diag}(\lambda) W_1$ in exact arbitrary-precision `Int` and rounding outward only once eliminates compounded interval drift.
- Composing $u(x) \in u_c + A_u \delta + [-e_u, +e_u]$ with pure-integer nonlinear coordinate enclosures (exact polynomial identity for $q^3$; 5th-order Taylor + 4th-order derivative + Lagrange remainder for $\sin(\omega q)$, zero transcendental axioms) preserves the contracting closed-loop Jacobian $J = I + \Delta t(A_{\text{lin}} + B A_u)$ directly into $V(x') - \rho V(x)$.

### Verified Wave 3 GPU -> Host Stdlib -> Lean `v4.37.0` Results

Trained with differentiable CROWN triangle-gap regularization (`e_u_crown`) + `Q4.11` STE-QAT + adversarial PGD-CEGIS on U3 Tesla T4 GPU (`0.0704 CU`, `2m21s`), independently replayed bit-for-bit on the host (`all_ok = true`, `12/12` tamper mutants killed), and compiled in stock `leanprover/lean4:v4.37.0` via `physproof-colab --slot u3` (`Wave3UnstableCtrlCert.lean` built in **`96 s`** / `100 s` total `lake build`, `assert_zero_axioms wave3_unstable_12d_16d_20d_crown_kernel_replay_cert` **PASS** with strictly `{}` axioms, `0` `sorry`, `0` `native_decide`, `0` hygiene violations across `1,799` files; live R2 `/lab-sweep.json` `rev #416`):

| Plant | Dim / Arch | Dead-Stick `u=0` Divergence (65k GPU) | Active `Q4.11` Contraction | Exact CROWN Leaves (`100%`) | Naive IBP Safe Pass | CROWN vs IBP `u_gap` Collapse | Tamper Mutants Killed |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **`quadrotor3d12d`** | `12D` (`12->12->6`) | `90.84%` | `99.91%` | **`83 / 83`** (`70` safe, `4` unsafe, `9` ball) | `7.14%` (`5/70`) | **`49.83x`** (`0.00271` vs `0.1350`) | **`4 / 4`** (`1-LSB b2`, `1-LSB W1`, `u=0`, unsafe breach) |
| **`maglev3d16d`** | `16D` (`16->16->8`) | `93.47%` | `100.00%` | **`82 / 82`** (`70` safe, `4` unsafe, `8` ball) | `15.71%` (`11/70`) | **`52.97x`** (`0.00221` vs `0.1169`) | **`4 / 4`** (`1-LSB b2`, `1-LSB W1`, `u=0`, unsafe breach) |
| **`orbital20d`** | `20D` (`20->20->10`) | `95.71%` | `100.00%` | **`84 / 84`** (`70` safe, `4` unsafe, `10` ball) | `14.29%` (`10/70`) | **`70.10x`** (`0.00174` vs `0.1220`) | **`4 / 4`** (`1-LSB b2`, `1-LSB W2`, `u=0`, unsafe breach) |

Every single plant's exported `Q4.11` integer weights are embedded in `/lab-sweep.json` so clicking anywhere on Instrument 4's `(q_0, v_0)` mosaic drops live 12D/16D/20D phase trajectories comparing **crimson dead-stick `u = 0` divergence** against **emerald `Q4.11` stabilization** in real time.

---

## 3. Catch #3 — Algorithmic Information & SAVI: Why Non-Kraft AST Depth Breaks Ville's Inequality 6.1x

Instrument 5 stress-tests the Kolmogorov MDL & Universal Transformer theory of `DR-20261221-F596` (`PP-0241..PP-0246`) across **`500,000` GPU null-hypothesis e-process trajectories** and **`30/30` variational Looped Universal Transformers** ($R_t \in [2..16] \times R_s \in [16..256]$).

A pervasive shortcut in symbolic regression and MDL search is weighting candidate formulas by naive AST depth $w(h) = 2^{-\operatorname{depth}(h)}$ without a prefix-free Kraft header. For a physical grammar with branching factor $b = 6$, $\sum_h 2^{-\operatorname{depth}(h)} = 12.5 \gg 1$, shattering the supermartingale requirement $\mathbb{E}_0[E_t] \le 1$. Across `500,000` sequential 32-step GPU null trials at Ville level $\alpha = 0.05$ (wealth threshold $E \ge 20$), the naive Non-Kraft AST prior falsely rejected the null **`30.64%`** of the time (**6.1x above the legal 5% ceiling**; and the unnormalized `Eq. 10` canary in `kraft_canary_mirror` reached `100.0%` Ville breach with final wealth `7,131.55`).

Enforcing exact prefix-free `.bdag` coding ($\sum 2^{-\ell(h)} = 1.0000$) kept null false alarms at **`0.20%`**, and applying dimensional `UnitChart` exclusion kept null calibration strictly safe at **`0.24%`** while boosting true-law SAVI discovery wealth by **`U_Z^-1 = 2.9412x` (`+1.56` bits)**. Meanwhile, across all `30` trained Looped Universal Transformers, the empirical Pareto optimum landed at `(R_t = 2, R_s = 64)` (`2.5046 bits/sample`, `E_phys = 2.8293`), leaving a **`14.3x` median variational gap** above the discrete `.bdag` floor (`0.28 bits/sample`).

---

## 4. Epistemic Accounting & Trust Surface

- **Strict Class-C vs Class-A Separation:** Instruments 1, 2, 3, and 5 remain honestly tagged as off-kernel Class-C empirical GPU computations (`kernel_authority = 0`) paired with rational witness digests (`ArbBall`, `LDL^T`, Poisson `CL_s`, Kraft sums). Instrument 4 (`Wave3UnstableCtrlCert.lean`) promotes the 12D/16D/20D `Q4.11` Back-Substituting CROWN certificates across the kernel boundary to **`kernel_authority = 1`** in pure `CIC_0` Lean `v4.37.0` (`0` sorry, `0` axioms, `0` `native_decide`).
- **Zero-Leak Operational Security:** All GPU observatory orchestrators inject tokens solely via ephemeral `0600` HTTPS file upload (`upload_and_exec_colab`, unlinked on line 1 inside the remote kernel, zero CLI `--env` exposure), enforce sibling-safe teardown (`0` foreign sessions touched), and pass zero-PII static verification across all repositories.
