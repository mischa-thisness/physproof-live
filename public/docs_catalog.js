// PhysProof Live — Strictly Lazy-Loaded Contextual Research & Council Docs Catalog
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML).
// Every document path below is verified published on main across PhysProof, physproof-system, and physproof-live.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensureDocsCss() {
  if (typeof document === 'undefined' || document.getElementById('lv-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lv-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lean_viewer.css');
  document.head.appendChild(link);
}

const REPO_SLUG = {
  physproof: 'PhysProof',
  system: 'physproof-system',
  live: 'physproof-live',
};

const ghDocUrl = (repo, relPath) =>
  `https://github.com/mischa-thisness/${REPO_SLUG[repo] || 'PhysProof'}/blob/main/${relPath}`;

export const PANEL_DOCS = {
  index: {
    title: 'PHYSPROOF RESEARCH & COUNCIL ARCHIVE',
    subtitle: 'Executive Council decisions, primary-source Deep Research dossiers & architecture blueprints for PhysProof.',
    groups: [
      {
        label: 'EXECUTIVE COUNCIL DECISIONS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261214-1A9F', title: 'Pivot Strogatz RH Synthesis to Post-G1 Quantum Leaves & A-0 Confinement', repo: 'physproof', path: 'docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md' },
          { kind: 'CNL', tag: 'CNL-20261214-15F6', title: 'Colab-GPU Empirical Grounding, 4 Bridges & #lab v2 Charter', repo: 'physproof', path: 'docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Zero-Axiom Stack: CMOS to Lab', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'CNL', tag: 'CNL-20261212-8DD8', title: 'Defer Four-Plane Kernel RSI; 3-Card RV64 Spike', repo: 'system', path: 'docs/council/CNL-20261212-8DD8_verified_kernel_rsi_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261209-2612', title: 'AlphaProof Code Clean-Room Integration Charter', repo: 'system', path: 'docs/council/CNL-20261209-2612_alphaproof_code_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261209-F1FD', title: 'Reject NoCompiler; Indigenous Epistemic Gates', repo: 'system', path: 'docs/council/CNL-20261209-F1FD_nocompiler_rejection_epistemic_gates.md' },
          { kind: 'CNL', tag: 'CNL-20261208-15A8', title: 'PhysProof RSI Charter & Gate-0 Hardening', repo: 'physproof', path: 'docs/council/CNL-20261208-15A8_physproof_rsi_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261208-CE02', title: 'Six 2026 Stack Upgrades & TRUST.md Hygiene', repo: 'physproof', path: 'docs/council/CNL-20261208-CE02_physproof_six_upgrades_blueprint.md' },
          { kind: 'CNL', tag: 'CNL-20261208-BE56', title: 'abc / Vojta Pivot: CyclicUniverse & StatementFidelity', repo: 'physproof', path: 'docs/council/CNL-20261208-BE56_abc_vojta_physproof.md' },
          { kind: 'CNL', tag: 'CNL-20261208-E8E3', title: 'Observatory Deep Obsidian OLED UI Redesign', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_live_ui_redesign.md' },
          { kind: 'CNL', tag: '2026-12-06', title: 'Full-Stack Monorepo Consolidation Audit', repo: 'physproof', path: 'docs/council/2026-12-06_physproof_monorepo_council_audit.md' },
          { kind: 'CNL', tag: '2026-12-06', title: 'Ergodis Evaluation (Hard Reject)', repo: 'physproof', path: 'docs/council/2026-12-06_ergodis_council_evaluation.md' },
        ],
      },
      {
        label: 'DEEP RESEARCH DOSSIERS',
        items: [
          { kind: 'DR', tag: 'DR-20261215-E0D7', title: 'Exhaustive Mathematical & Kernel Audit of openai/math (380 Families / 211k Lean Files) for PhysProof Unification & Omnibus', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' },
          { kind: 'DR', tag: 'DR-20261214-6434', title: 'Strogatz 7 RH Perspectives, Arithmetic Tensor Geometry & PhysProof Blueprint', repo: 'physproof', path: 'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'The π Lab: Independent Rust Kernel Audit of μ(π) = 2, String Series & the Borel Normality Barrier', repo: 'physproof', path: 'docs/research/2026-12-14_pi_lab_campaign_monograph.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'Going Deep on π: 255k Live Digits, 10M Scan & 4-Tier Decidability', repo: 'physproof', path: 'docs/research/2026-12-14_pi_deep_analysis_dossier.md' },
          { kind: 'DR', tag: 'DR-20261214-CE6C', title: '5 Colab-GPU Campaigns, 4 Measure Bridges & #lab v2 Dossier', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' },
          { kind: 'DR', tag: 'DR-20261209-0407', title: 'AlphaProof Code Primary Due Diligence Audit', repo: 'system', path: 'docs/research/DR-20261209-0407_alphaproof_code_physproof.md' },
          { kind: 'DR', tag: 'DR-20261209-9BB2', title: 'Agentic Verified RSI: NL -> Lean 4 -> Machine Code', repo: 'system', path: 'docs/research/DR-20261209-9BB2_agentic_verified_rsi_nl_lean_kernel.md' },
          { kind: 'DR', tag: 'DR-20261209-7728', title: 'NoCompiler v0.1.5 Integration Audit', repo: 'system', path: 'docs/research/DR-20261209-7728_nocompiler_physproof_integration.md' },
          { kind: 'DR', tag: 'DR-20261208-35C9', title: 'RSI Across the 8-Layer Physics-to-Silicon Stack', repo: 'physproof', path: 'docs/research/DR-20261208-35C9_physproof_rsi_methodologies.md' },
          { kind: 'DR', tag: 'DR-20261208-DDFC', title: 'alphaXiv & 2026 Papers Relevance Audit', repo: 'physproof', path: 'docs/research/DR-20261208-DDFC_alphaxiv_physproof_relevance.md' },
          { kind: 'DR', tag: 'DR-20261208-538B', title: 'abc & Vojta Conjectures: Lean 4 Integration Audit', repo: 'physproof', path: 'docs/research/DR-20261208-538B_abc_vojta_physproof.md' },
          { kind: 'DR', tag: 'DR-20261207-LPDE', title: 'LeanPDE Ecosystem Applicability Audit', repo: 'physproof', path: 'docs/research/DR-20261207-LPDE_leanpde_physproof_applicability.md' },
          { kind: 'DR', tag: '2026-12-05', title: 'DeepMind formal-papers* (43/43 Repos) Proposal', repo: 'physproof', path: 'docs/research/2026-12-05_deepmind_formal_papers_physproof_proposal.md' },
          { kind: 'DR', tag: '2026-12-05', title: 'Full 8-Layer Stack & Restructuring Report', repo: 'physproof', path: 'docs/research/2026-12-05_physproof_full_stack_and_restructuring_report.md' },
          { kind: 'DR', tag: '2026-12-05', title: 'Metadata Cleanup & formalization.yaml Overhaul', repo: 'physproof', path: 'docs/research/2026-12-05_physproof_metadata_cleanup_proposal.md' },
        ],
      },
      {
        label: 'BLUEPRINTS & ARCHIVE INDEXES',
        items: [
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Zeta, Quantum Chaos & Entanglement Lab (#lab/zeta) Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_master_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Zeta & Quantum Chaos (#lab/zeta): Waves 0–3 Live Launch Prompts', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_launch_prompts.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'The π Lab (#lab/pi): 3-Rung Normality & Irrationality Prompt', repo: 'physproof', path: 'docs/blueprints/2026-12-14_pi_campaign_launch_prompt.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /swarm /goal Expedition Prompt (#lab/quest)', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_swarm_launch_prompt.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Empirical Grounding, GPU Discovery & #lab v2 Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_and_lab_v2_master_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom 5-Stage Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Clean-Room PhysProof.QuantumInfo Replacement Blueprint', repo: 'physproof', path: 'docs/blueprints/2026-12-12_cleanroom_physproof_quantuminfo_scope.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Out-of-Band Metadata v2 Architectural Upgrade', repo: 'physproof', path: 'docs/blueprints/2026-12-05_metadata_architecture_deep_upgrade.md' },
          { kind: 'TRUST', tag: 'TRUST.md', title: 'Layer 6 Trust Surface & Escape-Hatch Contract', repo: 'physproof', path: 'TRUST.md' },
          { kind: 'INDEX', tag: 'PhysProof', title: 'Complete PhysProof Docs Index (docs/README.md)', repo: 'physproof', path: 'docs/README.md' },
          { kind: 'INDEX', tag: 'physproof-live', title: 'Complete Observatory Docs Index (docs/README.md)', repo: 'live', path: 'docs/README.md' },
        ],
      },
    ],
  },
  journal: {
    title: 'CHRONICLE, RSI & EPISTEMIC GOVERNANCE DOCS',
    subtitle: 'Council charters, hygiene ratchets, metadata specs, and engine ledger records governing #journal.',
    groups: [
      {
        label: 'COUNCIL & RESEARCH',
        items: [
          { kind: 'DR', tag: 'DR-20261215-E0D7', title: 'Exhaustive Mathematical & Kernel Audit of openai/math (380 Families / 211k Lean Files) for PhysProof Unification & Omnibus', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' },
          { kind: 'CNL', tag: 'CNL-20261214-1A9F', title: 'Pivot Strogatz RH Synthesis to Clean-Room Quantum Leaves & A-0 Confinement', repo: 'physproof', path: 'docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md' },
          { kind: 'DR', tag: 'DR-20261214-6434', title: 'Strogatz 7 RH Perspectives, Arithmetic Tensor Geometry & PhysProof Blueprint', repo: 'physproof', path: 'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Zeta, Quantum Chaos & Entanglement Lab (#lab/zeta) Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_master_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Zeta & Quantum Chaos (#lab/zeta): Waves 0–3 Live Launch Prompts', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_launch_prompts.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'The π Lab: Independent Rust Kernel Audit of μ(π) = 2, String Series & the Borel Normality Barrier', repo: 'physproof', path: 'docs/research/2026-12-14_pi_lab_campaign_monograph.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'Going Deep on π: 255k Live Digits, 10M Scan & 4-Tier Decidability', repo: 'physproof', path: 'docs/research/2026-12-14_pi_deep_analysis_dossier.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'The π Lab (#lab/pi): 3-Rung Normality & Irrationality Prompt', repo: 'physproof', path: 'docs/blueprints/2026-12-14_pi_campaign_launch_prompt.md' },
          { kind: 'CNL', tag: 'CNL-20261214-15F6', title: 'Colab-GPU Empirical Grounding, 4 Bridges & #lab v2 Charter', repo: 'physproof', path: 'docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md' },
          { kind: 'DR', tag: 'DR-20261214-CE6C', title: '5 Colab-GPU Campaigns, 4 Measure Bridges & #lab v2 Dossier', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /swarm /goal Expedition Prompt (#lab/quest)', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_swarm_launch_prompt.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Zero-Axiom Stack: CMOS to Lab', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261208-15A8', title: 'PhysProof RSI Charter & Gate-0 Hardening', repo: 'physproof', path: 'docs/council/CNL-20261208-15A8_physproof_rsi_charter.md' },
          { kind: 'DR', tag: 'DR-20261208-35C9', title: 'RSI Methodologies Across the 8-Layer Stack', repo: 'physproof', path: 'docs/research/DR-20261208-35C9_physproof_rsi_methodologies.md' },
          { kind: 'CNL', tag: 'CNL-20261208-CE02', title: 'Six 2026 Stack Upgrades & TRUST.md Hygiene', repo: 'physproof', path: 'docs/council/CNL-20261208-CE02_physproof_six_upgrades_blueprint.md' },
          { kind: 'CNL', tag: 'CNL-20261208-BE56', title: 'StatementFidelity & CyclicUniverse Pivot', repo: 'physproof', path: 'docs/council/CNL-20261208-BE56_abc_vojta_physproof.md' },
        ],
      },
      {
        label: 'METADATA & LEDGER SPECS',
        items: [
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Out-of-Band Metadata v2 Architectural Upgrade', repo: 'physproof', path: 'docs/blueprints/2026-12-05_metadata_architecture_deep_upgrade.md' },
          { kind: 'SPEC', tag: 'PPLE v1', title: 'Split PPLE v1 Engine Attestation & Ledger Spec', repo: 'live', path: 'docs/PPLE_V1_SPEC.md' },
        ],
      },
    ],
  },
  os: {
    title: 'VERIFIED RV64GC OS & SYSTEM DOCS',
    subtitle: 'Zero-Mathlib physproof-system (Layers 1–4) Council decisions, Tacit superoptimization research & trust contract.',
    groups: [
      {
        label: 'COUNCIL & DEEP RESEARCH',
        items: [
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Carve-Out & BitVec Type-Cone Ruling', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'CNL', tag: 'CNL-20261212-8DD8', title: 'Defer Four-Plane Kernel RSI; 3-Card RV64 Spike', repo: 'system', path: 'docs/council/CNL-20261212-8DD8_verified_kernel_rsi_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261209-F1FD', title: 'Reject NoCompiler; Ship Indigenous Epistemic Gates', repo: 'system', path: 'docs/council/CNL-20261209-F1FD_nocompiler_rejection_epistemic_gates.md' },
          { kind: 'CNL', tag: 'CNL-20261209-2612', title: 'AlphaProof Code Clean-Room Integration Charter', repo: 'system', path: 'docs/council/CNL-20261209-2612_alphaproof_code_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261207-3370', title: 'Lock Zero-Churn physproof-system Phase 1', repo: 'system', path: 'docs/council/CNL-20261207-3370_phase1_physproof_nullg_tacit.md' },
          { kind: 'DR', tag: 'DR-20261206-TACIT', title: 'Tacit Research Kernel-Checked Machine-Code Superopt', repo: 'system', path: 'docs/research/DR-20261206-TACIT_tacit_research_physproof_nullg.md' },
          { kind: 'CNL', tag: 'CNL-20261207-D1C5', title: 'Lock physproof-system to Zero-Mathlib 2A Boundary', repo: 'physproof', path: 'docs/council/CNL-20261207-D1C5_track5_floatlib_symlean_numeric_tiles.md' },
          { kind: 'CNL', tag: '2026-12-06', title: 'Monorepo Audit (Origin of physproof-system Split)', repo: 'physproof', path: 'docs/council/2026-12-06_physproof_monorepo_council_audit.md' },
        ],
      },
      {
        label: 'CONTRACTS & ARCHIVE',
        items: [
          { kind: 'TRUST', tag: 'TRUST.md', title: 'Layers 1–4 Zero-Mathlib Trust Contract', repo: 'system', path: 'TRUST.md' },
          { kind: 'INDEX', tag: 'physproof-system', title: 'All physproof-system Docs (docs/README.md)', repo: 'system', path: 'docs/README.md' },
        ],
      },
    ],
  },
  soc: {
    title: 'PHYSPROOF-SOC SILICON & RTL DOCS',
    subtitle: 'Verified RTL blueprints, SKY130A hardware boundary decisions & cross-stack reports for #soc.',
    groups: [
      {
        label: 'SILICON BLUEPRINT & COUNCIL',
        items: [
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Option-C Hybrid CMOS Static Discipline (Cmos0 / SOC-014)', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'PhysProof-SoC Architectural Blueprint (v0.1 → v1.0)', repo: 'system', path: 'docs/blueprints/2026-12-05_physproof_soc_blueprint.md' },
          { kind: 'CNL', tag: 'CNL-20261207-3370', title: 'Phase 1 Zero-Churn physproof-system Lock', repo: 'system', path: 'docs/council/CNL-20261207-3370_phase1_physproof_nullg_tacit.md' },
          { kind: 'DR', tag: 'DR-20261206-TACIT', title: 'Tacit Research Kernel-Checked Hardware/Code Opt', repo: 'system', path: 'docs/research/DR-20261206-TACIT_tacit_research_physproof_nullg.md' },
          { kind: 'DR', tag: '2026-12-05', title: 'Full 8-Layer Physics-to-Silicon Stack Report', repo: 'physproof', path: 'docs/research/2026-12-05_physproof_full_stack_and_restructuring_report.md' },
        ],
      },
      {
        label: 'TRUST CONTRACT',
        items: [
          { kind: 'TRUST', tag: 'TRUST.md', title: 'Layers 1–4 Zero-Mathlib Silicon & OS Contract', repo: 'system', path: 'TRUST.md' },
        ],
      },
    ],
  },
  control: {
    title: 'TRACK 5 SYMPLECTIC & NEURAL CONTROL DOCS',
    subtitle: 'Council records, Deep Research dossiers & execution plans governing #control (Track 5A/5B).',
    groups: [
      {
        label: 'EXECUTIVE COUNCIL',
        items: [
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 CIC_0 Duffing & Symplectic 18-Closure Sweep', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'CNL', tag: 'CNL-20261207-F8B5', title: 'Ship Track 5A Symplectic First; Gate Two-Plane 5B', repo: 'physproof', path: 'docs/council/CNL-20261207-F8B5_track5_neural_control_symplectic.md' },
          { kind: 'CNL', tag: 'CNL-20261207-D1C5', title: 'Two-Plane 1D Core, FloatLib & SymLean Numeric Tiles', repo: 'physproof', path: 'docs/council/CNL-20261207-D1C5_track5_floatlib_symlean_numeric_tiles.md' },
        ],
      },
      {
        label: 'DEEP RESEARCH & PLAN',
        items: [
          { kind: 'DR', tag: 'DR-20261206-T5NC', title: 'Track 5: Certified Neural Control & Symplectic Viz', repo: 'physproof', path: 'docs/research/DR-20261206-T5NC_track5_neural_control_symplectic_live_viz.md' },
          { kind: 'DR', tag: 'DR-20261207-LPDE', title: 'LeanPDE Ecosystem Applicability Audit', repo: 'physproof', path: 'docs/research/DR-20261207-LPDE_leanpde_physproof_applicability.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Track 5A/5B Council-Locked Execution Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-07_track5_session_plan.md' },
        ],
      },
    ],
  },
  lab: {
    title: 'EMPIRICAL GROUNDING & EXPERIMENTAL LAB DOCS',
    subtitle: 'Council charters, Deep Research dossiers, master plans & launch prompts governing #lab, #lab/pi, #lab/quest, #lab/zeta, and PPLG v3 E4/E3.5.',
    groups: [
      {
        label: 'ZETA, QUANTUM CHAOS & ENTANGLEMENT LAB (#LAB/ZETA)',
        items: [
          { kind: 'DR', tag: 'DR-20261215-E0D7', title: 'Exhaustive openai/math Audit (380 Families / 211k Lean Files) & 3-Wave Unification Roadmap', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' },
          { kind: 'CNL', tag: 'CNL-20261214-1A9F', title: 'Pivot Strogatz RH Synthesis to Post-G1 Quantum Leaves & A-0 Confinement', repo: 'physproof', path: 'docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md' },
          { kind: 'DR', tag: 'DR-20261214-6434', title: 'Strogatz 7 RH Perspectives, Arithmetic Tensor Geometry & PhysProof Blueprint', repo: 'physproof', path: 'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Zeta, Quantum Chaos & Entanglement Lab (#lab/zeta) Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_master_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Zeta & Quantum Chaos (#lab/zeta): Waves 0–3 Live Launch Prompts', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_launch_prompts.md' },
        ],
      },
      {
        label: 'THE π LAB (#LAB/PI) — NORMALITY & IRRATIONALITY',
        items: [
          { kind: 'DR', tag: '2026-12-14', title: 'The π Lab: Independent Rust Kernel Audit of μ(π) = 2, String Series & the Borel Normality Barrier', repo: 'physproof', path: 'docs/research/2026-12-14_pi_lab_campaign_monograph.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'Going Deep on π: 255k Live Digits, 10M Scan & 4-Tier Decidability', repo: 'physproof', path: 'docs/research/2026-12-14_pi_deep_analysis_dossier.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'The π Lab (#lab/pi): 3-Rung Normality & Irrationality Prompt', repo: 'physproof', path: 'docs/blueprints/2026-12-14_pi_campaign_launch_prompt.md' },
        ],
      },
      {
        label: 'EMPIRICAL GROUNDING & #LAB V2 EXPEDITION',
        items: [
          { kind: 'CNL', tag: 'CNL-20261214-15F6', title: '4-Wave Split-Kernel Colab-GPU & #lab v2 Charter', repo: 'physproof', path: 'docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md' },
          { kind: 'DR', tag: 'DR-20261214-CE6C', title: '5 Colab-GPU Campaigns, 4 Measure Bridges & #lab v2', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /swarm /goal Expedition Prompt (#lab/quest)', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_swarm_launch_prompt.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Empirical Grounding, GPU Discovery & #lab v2 Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_and_lab_v2_master_plan.md' },
        ],
      },
      {
        label: 'TRACK 3 E4 & TIER-0 GOVERNANCE',
        items: [
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 CIC_0 Hensen E4 Cut-Set & EmpiricalKernel0', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261207-D2AB', title: 'Track 3 E4: Two-Cone Micro-Kernel, PPLG v3 & #lab', repo: 'physproof', path: 'docs/council/CNL-20261207-D2AB_track3_e4_raw_data_verification.md' },
          { kind: 'DR', tag: 'DR-20261206-T3E4', title: 'Track 3: Pure-Kernel E4 Raw-Data Discovery Loop', repo: 'physproof', path: 'docs/research/DR-20261206-T3E4_track3_raw_data_e4_discovery_loop.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Track 3 v1 E4 Council-Locked Execution Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-07_track3_e4_session_plan.md' },
        ],
      },
    ],
  },
  telemetry: {
    title: 'OBSERVATORY ARCHITECTURE, BENCHMARKS & AUDITS',
    subtitle: 'Council UI specs, bare-metal Wasm/GPU/edge benchmarks & production site audits for physproof-live.',
    groups: [
      {
        label: 'COUNCIL & SPECIFICATIONS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261208-E8E3', title: 'Contract-First OLED Refit & Phased Architecture', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_live_ui_redesign.md' },
          { kind: 'SPEC', tag: 'LOCKED SPEC', title: 'Deep Obsidian OLED UI/UX & Modular Frames Spec', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_locked_ux_spec.md' },
          { kind: 'DR', tag: '2026-12-04', title: 'Bare-Metal Wasm, 240Hz GPU & Edge Benchmark Dossier', repo: 'live', path: 'docs/research/2026-12-04_bare_metal_benchmark_dossier.md' },
          { kind: 'SPEC', tag: '2026-12-04', title: 'physproof-live Design Spec & Research Plan', repo: 'live', path: 'docs/research/2026-12-04_physproof_live_spec.md' },
          { kind: 'SPEC', tag: 'PPLE v1', title: 'Split PPLE v1 Engine Attestation & Ledger Spec', repo: 'live', path: 'docs/PPLE_V1_SPEC.md' },
        ],
      },
      {
        label: 'LIVE PRODUCTION AUDITS',
        items: [
          { kind: 'AUDIT', tag: '2026-12-07', title: 'Full Re-Audit: Wasm, Usability & tips.wasm Rollovers', repo: 'live', path: 'docs/audits/2026-12-07_live_site_re_audit.md' },
          { kind: 'AUDIT', tag: '2026-12-07', title: 'Live Site Performance, Reliability & Edge/DO/R2 Audit', repo: 'live', path: 'docs/audits/2026-12-07_live_site_audit.md' },
          { kind: 'AUDIT', tag: '2026-12-05', title: 'Chrome V8, Blink DOM, Telemetry & Edge Audit', repo: 'live', path: 'docs/audits/2026-12-05_performance_audit.md' },
        ],
      },
    ],
  },
};

const KIND_CLASS = {
  CNL: 'is-cnl',
  DR: 'is-dr',
  SPEC: 'is-spec',
  AUDIT: 'is-audit',
  TRUST: 'is-spec',
  INDEX: 'is-idx',
  GLOSS: 'is-dr',
};

const DOC_LOOKUP = new Map();
for (const panel of Object.values(PANEL_DOCS)) {
  for (const grp of panel.groups || []) {
    for (const item of grp.items || []) {
      if (item.tag && /^(?:CNL|DR)-\d{8}-[A-Z0-9]+$/i.test(item.tag)) {
        DOC_LOOKUP.set(item.tag.toUpperCase(), item);
      }
      const base = (item.path || '').split('/').pop();
      if (base && !DOC_LOOKUP.has(base.toLowerCase())) DOC_LOOKUP.set(base.toLowerCase(), item);
      if (item.path) DOC_LOOKUP.set(item.path.toLowerCase(), item);
    }
  }
}

export function lookupDocByToken(rawToken) {
  const s = String(rawToken || '').trim().replace(/^\/+/, '');
  if (!s) return null;
  const up = s.toUpperCase();
  if (DOC_LOOKUP.has(up)) return DOC_LOOKUP.get(up);
  const low = s.toLowerCase();
  if (DOC_LOOKUP.has(low)) return DOC_LOOKUP.get(low);
  if (low === 'trust.md') return { kind: 'TRUST', tag: 'TRUST.md', title: 'Layer 6 Trust Surface & Escape-Hatch Contract', repo: 'physproof', path: 'TRUST.md' };
  if (low === 'formalization.yaml') return { kind: 'SPEC', tag: 'YAML', title: 'Corpus Metadata Manifest', repo: 'physproof', path: 'formalization.yaml' };
  if (low === 'readme.md') return { kind: 'INDEX', tag: 'README', title: 'PhysProof README', repo: 'physproof', path: 'README.md' };
  if (low === 'changelog.md') return { kind: 'INDEX', tag: 'CHANGELOG', title: 'PhysProof Changelog', repo: 'physproof', path: 'CHANGELOG.md' };
  return null;
}

let popEl = null;
let activePanel = '';
let activeBtn = null;
let wiredListeners = false;

export function closeDocsPopover() {
  if (popEl) popEl.hidden = true;
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'false');
  activePanel = '';
  activeBtn = null;
}

export function toggleDocsPopover(panelKey, triggerBtn, onOpenDoc) {
  ensureDocsCss();
  const spec = PANEL_DOCS[panelKey];
  if (!spec) return;

  if (!popEl) {
    popEl = document.createElement('div');
    popEl.id = 'docs-panel-pop';
    popEl.className = 'docs-pop';
    popEl.hidden = true;
    popEl.setAttribute('role', 'dialog');
    popEl.setAttribute('aria-label', 'Contextual Research and Council Documents');
    document.body.appendChild(popEl);
  }

  if (!wiredListeners) {
    wiredListeners = true;
    document.addEventListener('click', (e) => {
      if (!popEl || popEl.hidden) return;
      if (e.target.closest?.('#docs-panel-pop') || e.target.closest?.('button[data-docs-panel]')) return;
      closeDocsPopover();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popEl && !popEl.hidden) {
        e.stopPropagation();
        closeDocsPopover();
      }
    });
    window.addEventListener('ppl:view-change', closeDocsPopover);
  }

  if (!popEl.hidden && activePanel === panelKey && activeBtn === triggerBtn) {
    closeDocsPopover();
    return;
  }

  if (activeBtn && activeBtn !== triggerBtn) activeBtn.setAttribute('aria-expanded', 'false');
  activePanel = panelKey;
  activeBtn = triggerBtn || null;
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'true');

  const frag = document.createDocumentFragment();
  const hdr = document.createElement('div');
  hdr.className = 'docs-pop-hdr';
  const hTxt = document.createElement('span');
  hTxt.textContent = spec.title;
  const xBtn = document.createElement('button');
  xBtn.type = 'button';
  xBtn.className = 'btn btn-xs btn-round';
  xBtn.setAttribute('aria-label', 'Close documents menu');
  xBtn.textContent = '✕';
  xBtn.addEventListener('click', closeDocsPopover);
  hdr.append(hTxt, xBtn);
  frag.appendChild(hdr);

  if (spec.subtitle) {
    const sub = document.createElement('div');
    sub.className = 'docs-pop-sub';
    sub.textContent = spec.subtitle;
    frag.appendChild(sub);
  }

  const body = document.createElement('div');
  body.className = 'docs-pop-body';

  // Quick-access Interactive Glossary banner inside DOCS ▾
  const gLink = document.createElement('a');
  gLink.className = 'docs-pop-item';
  gLink.href = '#glossary';
  gLink.title = 'Open searchable Formal Verification, Lean 4, Physics, OS & Silicon Glossary';
  const gBadge = document.createElement('span');
  gBadge.className = 'docs-pop-badge is-dr';
  gBadge.textContent = 'GLOSSARY';
  const gTitle = document.createElement('span');
  gTitle.className = 'docs-pop-title';
  gTitle.textContent = 'Full Stack Glossary: Lean 4, Lake, Epistemic Trust, Physics, OS & Silicon';
  const gTag = document.createElement('span');
  gTag.className = 'docs-pop-repo';
  gTag.textContent = '#glossary';
  gLink.append(gBadge, gTitle, gTag);
  gLink.addEventListener('click', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    ev.preventDefault();
    closeDocsPopover();
    onOpenDoc?.('glossary', { kind: 'glossary' });
  });
  body.appendChild(gLink);

  for (const grp of spec.groups) {
    const sec = document.createElement('div');
    sec.className = 'docs-pop-sec';
    const gl = document.createElement('div');
    gl.className = 'docs-pop-lbl';
    gl.textContent = grp.label;
    sec.appendChild(gl);
    for (const item of grp.items) {
      const url = ghDocUrl(item.repo, item.path);
      const a = document.createElement('a');
      a.className = 'docs-pop-item';
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = `${REPO_SLUG[item.repo]}/${item.path} — click to read in Markdown Viewer (Ctrl+click for GitHub)`;

      const badge = document.createElement('span');
      badge.className = `docs-pop-badge ${KIND_CLASS[item.kind] || ''}`.trim();
      badge.textContent = item.tag;

      const title = document.createElement('span');
      title.className = 'docs-pop-title';
      title.textContent = item.title;

      const repoTag = document.createElement('span');
      repoTag.className = 'docs-pop-repo';
      repoTag.textContent = REPO_SLUG[item.repo] || item.repo;

      a.append(badge, title, repoTag);
      a.addEventListener('click', (ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
        ev.preventDefault();
        closeDocsPopover();
        onOpenDoc?.(url, { kind: 'md', repo: item.repo, relPath: item.path, sha: 'main', githubUrl: url });
      });
      sec.appendChild(a);
    }
    body.appendChild(sec);
  }
  frag.appendChild(body);

  popEl.classList.toggle('docs-pop-left', panelKey === 'index');
  popEl.replaceChildren(frag);
  popEl.hidden = false;
}
