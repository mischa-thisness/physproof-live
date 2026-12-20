// PhysProof Live — Canonical Zero-DOM Pure-ESM 4-Repo Docs & TRUST.md Catalog
// Shared by docs_catalog.js, src/agent_interop.ts (Remote MCP #16), public/webmcp.js (WebMCP #16), and tests.
// Indexes 100% of docs/**/*.md across all 4 active repos + all 4 root TRUST.md contracts + PhysProof/NOTICE.md.

export const REPO_SLUG = {
  physproof: 'PhysProof',
  system: 'physproof-system',
  live: 'physproof-live',
  forge: 'physproof-forge',
};

export const ghDocUrl = (repo, relPath) =>
  `https://github.com/mischa-thisness/${REPO_SLUG[repo] || 'PhysProof'}/blob/main/${relPath}`;

export const TRUST_CONTRACTS = [
  { kind: 'TRUST', tag: 'L6 TRUST', title: 'PhysProof Layer 6 Trust Surface & 9-Linter Contract (TRUST-SCHEMA-v1)', repo: 'physproof', path: 'TRUST.md' },
  { kind: 'TRUST', tag: 'L1–L4 TRUST', title: 'physproof-system Zero-Mathlib ISA/OS/SoC & Cmos0 Trust Contract (TRUST-SCHEMA-v1)', repo: 'system', path: 'TRUST.md' },
  { kind: 'TRUST', tag: 'L5/L7 TRUST', title: 'physproof-live Observatory, nanoda_lib Wasm & ?src= Proxy Contract (TRUST-SCHEMA-v1)', repo: 'live', path: 'TRUST.md' },
  { kind: 'TRUST', tag: 'L6.5 TRUST', title: 'physproof-forge Off-Kernel Synthesis & Gate-0 Anti-Goodhart Contract (TRUST-SCHEMA-v1)', repo: 'forge', path: 'TRUST.md' },
];

export const PANEL_DOCS = {
  index: {
    title: 'PHYSPROOF RESEARCH & COUNCIL ARCHIVE',
    subtitle: 'Executive Council decisions, primary-source Deep Research dossiers, blueprints & 4-repo TRUST.md contracts.',
    groups: [
      {
        label: '4-REPO TRUST-SCHEMA-v1 CONTRACTS',
        items: [...TRUST_CONTRACTS],
      },
      {
        label: 'EXECUTIVE COUNCIL DECISIONS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'CNL', tag: 'CNL-20261215-64E6', title: 'Binding 5-Repo TRUST-SCHEMA-v1, Sanctuary Docs & Single-Source Glossary Charter', repo: 'live', path: 'docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261214-1A9F', title: 'Pivot Strogatz RH Synthesis to Post-G1 Quantum Leaves & A-0 Confinement', repo: 'physproof', path: 'docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md' },
          { kind: 'CNL', tag: 'CNL-20261214-15F6', title: 'Colab-GPU Empirical Grounding, 4 Bridges & #lab v2 Charter', repo: 'physproof', path: 'docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Zero-Axiom Stack: CMOS to Lab', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'CNL', tag: 'CNL-20261212-8DD8', title: 'Defer Four-Plane Kernel RSI; 3-Card RV64 Spike', repo: 'system', path: 'docs/council/CNL-20261212-8DD8_verified_kernel_rsi_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261209-2612', title: 'AlphaProof Code Clean-Room Integration Charter', repo: 'system', path: 'docs/council/CNL-20261209-2612_alphaproof_code_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261209-F1FD', title: 'Reject NoCompiler; Indigenous Epistemic Gates', repo: 'system', path: 'docs/council/CNL-20261209-F1FD_nocompiler_rejection_epistemic_gates.md' },
          { kind: 'CNL', tag: 'CNL-20261208-2E61', title: 'Wave 2 physproof-forge Theory-Discovery & Falsification Charter', repo: 'forge', path: 'docs/council/CNL-20261208-2E61_wave2_physproof_forge_charter.md' },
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
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Prover-Independent Pure CIC_0, Alternative Verifiers & Formal Epistemologies for PhysProof', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Tri-Ultra (3× Ultra-20x + RTX 5090 + Apple Silicon) Surplus Compute, PT Protopia Coordination, PhysProof Stack & Verified Metal Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'AUDIT', tag: 'QEMU · FLIGHT+BBC', title: 'Bare-Metal 3-ISA QEMU Flight (4D CartPole & 6D Quadrotor V->0) & 5-Device Headless QEMU QTest BBC Receipt (1.31M Cmds, 7,389 DMA)', repo: 'metal', path: 'docs/BARE_METAL_FLIGHT_AND_QTEST_BBC_RECEIPT.md' },
          { kind: 'AUDIT', tag: 'CEGIS · LYAPUNOV', title: 'Overnight --execute Sidecar, 3-ISA CEGIS Crypto (ChaCha20/Poly1305/P61) & U2 Acrobot/3-Qubit Toffoli Lyapunov Receipt (84/84 Mutants)', repo: 'forge', path: 'docs/research/overnight_cegis_lyapunov_receipt.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U2', title: 'Lane 1 Phase 2 Receipt: 6D Planar Quadrotor, 4D Symplectic Verlet & 2-Qubit Lindblad Q4.11 CROWN (19,159 AffN Leaves, 6 Dual-ISA .pcbm, 18/18 Lean 0-Ax)', repo: 'forge', path: 'docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U1', title: 'Lane 2 Phase 2 Receipt: Strict-FP64 568-Obs smelli + CLASS C4 Charm-Loop Profiling (Delta N_eff<=0.2973) & PhysProof v4.37.0 Sandbox Audit', repo: 'forge', path: 'docs/research/lane2_phase2_fp64_class_smelli_and_v437_receipt.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U3', title: 'Lane 3 Phase 2 Receipt: 3-ISA x86_64 VMX (454 B .pcbm, 8/8 Mutants), Interleaved BBC Active L* (4/4 Mutants) & 100k Z3 + 1M 3-ISA Fuzzing', repo: 'metal', path: 'docs/X86_64_BBC_AND_U3_SCALE_RECEIPT.md' },
          { kind: 'AUDIT', tag: 'LANE 1 · U2', title: 'Lane 1 Receipt: 4D CartPole Q4.11 Polytope CROWN (2,199 Aff4 Leaves), Lean v4.36.0 Cert & Verified Metal 242-Insn RV64IM .pcbm', repo: 'forge', path: 'docs/research/lane1_cartpole4d_receipt.md' },
          { kind: 'AUDIT', tag: 'LANE 2 · U1', title: 'Lane 2 Receipt: Strict-FP64 Wave 2 Phase 2 BlackJAX NUTS, IPM-BOED (Belle II Q_5 #1) & Pure-Init Landauer/AlphaRecoil E4 Certs', repo: 'forge', path: 'docs/research/lane2_w2p2_fp64_receipt.md' },
          { kind: 'DR', tag: 'GUT-PCI · W1–W6', title: 'The GUT-PCI Unification Monograph: 1,819/1,819 Dossiers v3, 100% Blind Audit, 92 E3 Bridges, 72 Axioms & TauCeti Staging', repo: 'physproof', path: 'docs/research/2026-12-18_gut_pci_unification_monograph.md' },
          { kind: 'DR', tag: 'DR-20261216-A1C3', title: 'PhysProof Corpus-Wide Module & Dossier Audit, 9-Pillar GUT-PCI Unification, TauCeti Upstream & 54-Cone Swarm Investigation', repo: 'physproof', path: 'docs/research/DR-20261216-A1C3_corpus_module_unification_audit.md' },
          { kind: 'DR', tag: 'PP-0210..0211', title: 'Cell-Probe CIC_0 Micro-Kernel, Space-Bounded Landauer/LHL Thermo & Parametric Witnesses Synthesis', repo: 'physproof', path: 'docs/research/2026-12-15_dr_97b8_cell_probe_thermo_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261215-97B8', title: 'arXiv:2612.15100 Dynamic Dictionaries & Lean 4 Clean-Room Synthesis Across PhysProof Stack', repo: 'physproof', path: 'docs/research/DR-20261215-97B8_arxiv_2612_15100_dynamic_dictionaries_physproof.md' },
          { kind: 'DR', tag: 'DR-20261215-8109', title: '5-Repo TRUST.md, Docs Ecosystem & Wasm SIMD128 Glossary Architecture Audit', repo: 'live', path: 'docs/research/DR-20261215-8109_physproof_trust_docs_glossary_audit.md' },
          { kind: 'DR', tag: 'DR-20261215-E0D7', title: 'Exhaustive Mathematical & Kernel Audit of openai/math (380 Families / 211k Lean Files) for PhysProof Unification & Omnibus', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' },
          { kind: 'DR', tag: 'DR-20261214-6434', title: 'Strogatz 7 RH Perspectives, Arithmetic Tensor Geometry & PhysProof Blueprint', repo: 'physproof', path: 'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'The π Lab: Independent Rust Kernel Audit of μ(π) = 2, String Series & the Borel Normality Barrier', repo: 'physproof', path: 'docs/research/2026-12-14_pi_lab_campaign_monograph.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'Going Deep on π: 255k Live Digits, 10M Scan & 4-Tier Decidability', repo: 'physproof', path: 'docs/research/2026-12-14_pi_deep_analysis_dossier.md' },
          { kind: 'DR', tag: 'DR-20261214-CE6C', title: '5 Colab-GPU Campaigns, 4 Measure Bridges & #lab v2 Dossier', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' },
          { kind: 'DR', tag: 'DR-20261213-D264', title: 'Proof-Carrying Global Compute: Engineering, Citizen-PoVW & Statutory Policy Blueprint', repo: 'system', path: 'docs/research/DR-20261213-D264_proof_carrying_global_compute_blueprint.md' },
          { kind: 'DR', tag: 'DR-20261209-0407', title: 'AlphaProof Code Primary Due Diligence Audit', repo: 'system', path: 'docs/research/DR-20261209-0407_alphaproof_code_physproof.md' },
          { kind: 'DR', tag: 'DR-20261209-9BB2', title: 'Agentic Verified RSI: NL -> Lean 4 -> Machine Code', repo: 'system', path: 'docs/research/DR-20261209-9BB2_agentic_verified_rsi_nl_lean_kernel.md' },
          { kind: 'DR', tag: 'DR-20261209-7728', title: 'NoCompiler v0.1.5 Integration Audit', repo: 'system', path: 'docs/research/DR-20261209-7728_nocompiler_physproof_integration.md' },
          { kind: 'DR', tag: 'DR-20261208-D203', title: 'Wave 2 physproof-forge: Theory-Discovery & Multi-Experiment Falsification Engine', repo: 'forge', path: 'docs/research/DR-20261208-D203_wave2_physproof_forge_unified_physics.md' },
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
        label: 'BLUEPRINTS, NOTICES & ARCHIVE INDEXES',
        items: [
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery, Fleet Arbiter & Verified Metal Stage-0 VCG+LRAT0 Master Implementation Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Corpus-Wide Module & Dossier v3 Upgrade, 9-Pillar GUT-PCI Unification, TauCeti Upstream & 54-Cone Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-16_corpus_dossier_v3_gut_pci_master_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'QIP 2027 Formalization Evaluation & Paper #166 (Dupuis Rényi PA) Dual-Use Pilot Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-15_qip2027_166_dual_use_pilot_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Clean-Room arXiv:2612.15100 Synthesis (Phases A, B & C) Launch Prompt', repo: 'physproof', path: 'docs/blueprints/2026-12-15_arxiv_2612_15100_phases_a_b_c_launch_prompt.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Waves 1–4 Trust, Sanctuary Docs & Glossary Launch Prompt', repo: 'live', path: 'docs/blueprints/2026-12-15_trust_docs_glossary_waves_1_to_4_launch_prompt.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Zeta, Quantum Chaos & Entanglement Lab (#lab/zeta) Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_master_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Zeta & Quantum Chaos (#lab/zeta): Waves 0–3 Live Launch Prompts', repo: 'physproof', path: 'docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_launch_prompts.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'The π Lab (#lab/pi): 3-Rung Normality & Irrationality Prompt', repo: 'physproof', path: 'docs/blueprints/2026-12-14_pi_campaign_launch_prompt.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /swarm /goal Expedition Prompt (#lab/quest)', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_swarm_launch_prompt.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Empirical Grounding, GPU Discovery & #lab v2 Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_and_lab_v2_master_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom 5-Stage Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Clean-Room PhysProof.QuantumInfo Replacement Blueprint', repo: 'physproof', path: 'docs/blueprints/2026-12-12_cleanroom_physproof_quantuminfo_scope.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Out-of-Band Metadata v2 Architectural Upgrade', repo: 'physproof', path: 'docs/blueprints/2026-12-05_metadata_architecture_deep_upgrade.md' },
          { kind: 'SPEC', tag: 'HISTORICAL', title: 'PhysProof Full-Stack Monorepo Consolidation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-05_physproof_monorepo_migration_plan.md' },
          { kind: 'SPEC', tag: 'HISTORICAL', title: 'PhysProof v2 Locked Rebuild Blueprint (PhysProof-early)', repo: 'physproof', path: 'docs/blueprints/2026-11-29_physproof_v2_rebuild_strategy.md' },
          { kind: 'TRUST', tag: 'NOTICE.md', title: 'Third-Party Attributions & Apache-2.0 Boundary Notice', repo: 'physproof', path: 'NOTICE.md' },
          { kind: 'INDEX', tag: 'PhysProof', title: 'Complete PhysProof Docs Index (docs/README.md)', repo: 'physproof', path: 'docs/README.md' },
          { kind: 'INDEX', tag: 'system', title: 'Complete physproof-system Docs Index (docs/README.md)', repo: 'system', path: 'docs/README.md' },
          { kind: 'INDEX', tag: 'live', title: 'Complete Observatory Docs Index (docs/README.md)', repo: 'live', path: 'docs/README.md' },
          { kind: 'INDEX', tag: 'forge', title: 'Complete physproof-forge Docs Index (docs/README.md)', repo: 'forge', path: 'docs/README.md' },
        ],
      },
    ],
  },
  graph: {
    title: 'IMPORT GRAPH (PPLG v3) & CORPUS TOPOLOGY DOCS',
    subtitle: 'Dependency DAG blueprints, Metadata v2 architecture, openai/math unification & monorepo provenance.',
    groups: [
      {
        label: 'DAG & METADATA ARCHITECTURE',
        items: [
          { kind: 'DR', tag: 'GUT-PCI · W1–W6', title: 'The GUT-PCI Unification Monograph: 1,819/1,819 Dossiers v3, Lens 11 Simplex, 92 E3 Bridges & TauCeti Staging', repo: 'physproof', path: 'docs/research/2026-12-18_gut_pci_unification_monograph.md' },
          { kind: 'DR', tag: 'DR-20261216-A1C3', title: 'Corpus-Wide Module & Dossier v3 Audit, 9-Pillar GUT-PCI Scoring & TauCeti Upstream Matrix', repo: 'physproof', path: 'docs/research/DR-20261216-A1C3_corpus_module_unification_audit.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: '6-Wave Dossier v3, Lens 11 GUT-PCI Unification Simplex & 54-Cone Swarm Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-16_corpus_dossier_v3_gut_pci_master_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Out-of-Band Metadata v2 Architectural Upgrade (PPLG v3)', repo: 'physproof', path: 'docs/blueprints/2026-12-05_metadata_architecture_deep_upgrade.md' },
          { kind: 'DR', tag: 'DR-20261215-E0D7', title: 'openai/math Unification & Omnibus Audit (380 Families)', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' },
          { kind: 'DR', tag: 'DR-20261207-LPDE', title: 'LeanPDE Ecosystem Applicability Audit', repo: 'physproof', path: 'docs/research/DR-20261207-LPDE_leanpde_physproof_applicability.md' },
          { kind: 'CNL', tag: 'CNL-20261208-E8E3', title: 'Observatory Deep Obsidian OLED UI Redesign', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_live_ui_redesign.md' },
          { kind: 'DR', tag: '2026-12-04', title: 'Bare-Metal Wasm, 240Hz WebGPU & Edge Benchmark Dossier', repo: 'live', path: 'docs/research/2026-12-04_bare_metal_benchmark_dossier.md' },
        ],
      },
      {
        label: 'CORPUS LINEAGE & PROVENANCE',
        items: [
          { kind: 'SPEC', tag: 'HISTORICAL', title: 'PhysProof Full-Stack Monorepo Consolidation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-05_physproof_monorepo_migration_plan.md' },
          { kind: 'SPEC', tag: 'HISTORICAL', title: 'PhysProof v2 Locked Rebuild Blueprint (PhysProof-early)', repo: 'physproof', path: 'docs/blueprints/2026-11-29_physproof_v2_rebuild_strategy.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'QIP 2027 Paper #166 (Dupuis Rényi PA) Clean-Room CC0-1.0 Dual-Use Pilot Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-15_qip2027_166_dual_use_pilot_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Clean-Room PhysProof.QuantumInfo Replacement Blueprint', repo: 'physproof', path: 'docs/blueprints/2026-12-12_cleanroom_physproof_quantuminfo_scope.md' },
          { kind: 'TRUST', tag: 'NOTICE.md', title: 'Third-Party Attributions & Apache-2.0 Boundary Notice', repo: 'physproof', path: 'NOTICE.md' },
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
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Prover-Independent Pure CIC_0, Alternative Verifiers & Formal Epistemologies for PhysProof', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate (7/7 Unanimous)', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Tri-Ultra Surplus Compute, PT Protopia Coordination, PhysProof Stack & Verified Metal Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery, Fleet Arbiter & Verified Metal Stage-0 VCG+LRAT0 Master Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'DR', tag: 'GUT-PCI · W1–W6', title: 'The GUT-PCI Unification Monograph: 1,819/1,819 Dossiers v3, 100% Blind Audit, 92 E3 Bridges & TauCeti Staging', repo: 'physproof', path: 'docs/research/2026-12-18_gut_pci_unification_monograph.md' },
          { kind: 'DR', tag: 'DR-20261216-A1C3', title: 'Corpus-Wide Module & Dossier v3 Audit, 9-Pillar GUT-PCI Unification & TauCeti Upstream Investigation', repo: 'physproof', path: 'docs/research/DR-20261216-A1C3_corpus_module_unification_audit.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: '6-Wave Corpus Dossier v3, GUT-PCI Unification & Per-Wave #journal Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-16_corpus_dossier_v3_gut_pci_master_plan.md' },
          { kind: 'DR', tag: 'PP-0210..0211', title: 'Cell-Probe CIC_0 Micro-Kernel, Space-Bounded Landauer/LHL Thermo & 4 Blind-Audit Catches Synthesis', repo: 'physproof', path: 'docs/research/2026-12-15_dr_97b8_cell_probe_thermo_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261215-97B8', title: 'arXiv:2612.15100 Dynamic Dictionaries & Clean-Room Synthesis Across PhysProof Stack', repo: 'physproof', path: 'docs/research/DR-20261215-97B8_arxiv_2612_15100_dynamic_dictionaries_physproof.md' },
          { kind: 'CNL', tag: 'CNL-20261215-64E6', title: 'Binding 5-Repo TRUST-SCHEMA-v1, Sanctuary Docs & Glossary Charter', repo: 'live', path: 'docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md' },
          { kind: 'DR', tag: 'DR-20261215-8109', title: '5-Repo TRUST.md, Docs Ecosystem & Glossary Architecture Audit', repo: 'live', path: 'docs/research/DR-20261215-8109_physproof_trust_docs_glossary_audit.md' },
          { kind: 'DR', tag: 'DR-20261215-E0D7', title: 'Exhaustive Mathematical & Kernel Audit of openai/math for PhysProof Unification', repo: 'physproof', path: 'docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md' },
          { kind: 'CNL', tag: 'CNL-20261214-1A9F', title: 'Pivot Strogatz RH Synthesis to Clean-Room Quantum Leaves & A-0 Confinement', repo: 'physproof', path: 'docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md' },
          { kind: 'DR', tag: 'DR-20261214-6434', title: 'Strogatz 7 RH Perspectives, Arithmetic Tensor Geometry & PhysProof Blueprint', repo: 'physproof', path: 'docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md' },
          { kind: 'DR', tag: '2026-12-14', title: 'The π Lab: Independent Rust Kernel Audit of μ(π) = 2 & Borel Normality Barrier', repo: 'physproof', path: 'docs/research/2026-12-14_pi_lab_campaign_monograph.md' },
          { kind: 'CNL', tag: 'CNL-20261214-15F6', title: 'Colab-GPU Empirical Grounding, 4 Bridges & #lab v2 Charter', repo: 'physproof', path: 'docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md' },
          { kind: 'DR', tag: 'DR-20261214-CE6C', title: '5 Colab-GPU Campaigns, 4 Measure Bridges & #lab v2 Dossier', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Zero-Axiom Stack: CMOS to Lab', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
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
    subtitle: 'Zero-Mathlib physproof-system (Layers 1–4) Council decisions, Tacit superopt research, global PCC & trust contract.',
    groups: [
      {
        label: 'COUNCIL & DEEP RESEARCH',
        items: [
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Verified Metal Stage-0 VCG+LRAT0, Zero-OS .pcbm Runtime & Tri-Ultra Compute Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Verified Metal Bare-Metal Stage-0 VCG+LRAT0 & RV64GC Master Implementation Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'DR', tag: 'DR-20261215-97B8', title: 'arXiv:2612.15100 Headroom, ConstTime Orthogonality & Vault Anti-DoS Audit', repo: 'physproof', path: 'docs/research/DR-20261215-97B8_arxiv_2612_15100_dynamic_dictionaries_physproof.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Carve-Out & BitVec Type-Cone Ruling', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'DR', tag: 'DR-20261213-D264', title: 'Proof-Carrying Global Compute: Engineering & Citizen-PoVW Blueprint', repo: 'system', path: 'docs/research/DR-20261213-D264_proof_carrying_global_compute_blueprint.md' },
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
          { kind: 'TRUST', tag: 'TRUST.md', title: 'Layers 1–4 Zero-Mathlib Trust Contract (TRUST-SCHEMA-v1)', repo: 'system', path: 'TRUST.md' },
          { kind: 'INDEX', tag: 'physproof-system', title: 'All physproof-system Docs (docs/README.md)', repo: 'system', path: 'docs/README.md' },
        ],
      },
    ],
  },
  soc: {
    title: 'PHYSPROOF-SOC SILICON & RTL DOCS',
    subtitle: 'Verified RTL & pure-CIC_0 Cmos0 blueprints, SKY130A hardware boundary decisions & cross-stack reports for #soc.',
    groups: [
      {
        label: 'SILICON BLUEPRINT & COUNCIL',
        items: [
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ (4-Way TCB/Experimental Split & PR-0 Gate)', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Dual-Substrate Silicon/Metal Synthesis & Engine Audit', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Pure-CIC_0 Lrat0 Silicon Verifier, Trace2FSM .hcd Contracts & Verified Metal Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery & Verified Metal Stage-0 VCG+LRAT0 Master Implementation Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Option-C Hybrid CMOS Static Discipline (Cmos0 / SOC-014)', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'PhysProof-SoC Architectural Blueprint (v0.1 → v1.0)', repo: 'system', path: 'docs/blueprints/2026-12-05_physproof_soc_blueprint.md' },
          { kind: 'DR', tag: 'DR-20261213-D264', title: 'Proof-Carrying Global Compute & Verified Silicon Blueprint', repo: 'system', path: 'docs/research/DR-20261213-D264_proof_carrying_global_compute_blueprint.md' },
          { kind: 'CNL', tag: 'CNL-20261207-3370', title: 'Phase 1 Zero-Churn physproof-system Lock', repo: 'system', path: 'docs/council/CNL-20261207-3370_phase1_physproof_nullg_tacit.md' },
          { kind: 'DR', tag: 'DR-20261206-TACIT', title: 'Tacit Research Kernel-Checked Hardware/Code Opt', repo: 'system', path: 'docs/research/DR-20261206-TACIT_tacit_research_physproof_nullg.md' },
          { kind: 'DR', tag: '2026-12-05', title: 'Full 8-Layer Physics-to-Silicon Stack Report', repo: 'physproof', path: 'docs/research/2026-12-05_physproof_full_stack_and_restructuring_report.md' },
        ],
      },
      {
        label: 'TRUST CONTRACT',
        items: [
          { kind: 'TRUST', tag: 'TRUST.md', title: 'Layers 1–4 Zero-Mathlib Silicon & OS Contract (TRUST-SCHEMA-v1)', repo: 'system', path: 'TRUST.md' },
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
          { kind: 'AUDIT', tag: 'LANE 1 · U2', title: 'Lane 1 Receipt: Nonlinear 4D CartPole Q4.11 Polytope CROWN (2,199 Aff4 Leaves) & Verified Metal 242-Insn RV64IM .pcbm', repo: 'forge', path: 'docs/research/lane1_cartpole4d_receipt.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'High-DOF Q4.11 Polytope/SDP-CROWN on G4 96GB + RTX 5090 & Verified Metal .pcbm Control Target', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Lane 1 High-DOF Neural Control & Verified Metal .pcbm Master Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'DR', tag: 'DR-20261206-T5NC', title: 'Track 5: Certified Neural Control & Symplectic Viz', repo: 'physproof', path: 'docs/research/DR-20261206-T5NC_track5_neural_control_symplectic_live_viz.md' },
          { kind: 'DR', tag: 'DR-20261207-LPDE', title: 'LeanPDE Ecosystem Applicability Audit', repo: 'physproof', path: 'docs/research/DR-20261207-LPDE_leanpde_physproof_applicability.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Track 5A/5B Council-Locked Execution Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-07_track5_session_plan.md' },
        ],
      },
    ],
  },
  lab: {
    title: 'EMPIRICAL GROUNDING & EXPERIMENTAL LAB DOCS',
    subtitle: 'Council charters, Deep Research dossiers, master plans, Forge Wave 2/3 receipts & launch prompts governing #lab.',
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
        label: 'EMPIRICAL GROUNDING, FORGE WAVE 2/3 & #LAB V2',
        items: [
          { kind: 'AUDIT', tag: 'LANE 2 · U1', title: 'Lane 2 Receipt: Strict-FP64 BlackJAX NUTS, IPM-BOED (Belle II Q_5 #1) & Pure-Init Landauer/AlphaRecoil E4 Certs', repo: 'forge', path: 'docs/research/lane2_w2p2_fp64_receipt.md' },
          { kind: 'AUDIT', tag: 'LANE 1 · U2', title: 'Lane 1 Receipt: Nonlinear 4D CartPole Q4.11 Polytope CROWN (2,199 Leaves) & Verified Metal .pcbm', repo: 'forge', path: 'docs/research/lane1_cartpole4d_receipt.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Tri-Ultra + PT Protopia Fleet Governance, Wave 2 Phase 2 IPM-BOED & Verified Metal Trace2FSM Lab', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery, Fleet Arbiter & Verified Metal Master Implementation Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261214-15F6', title: '4-Wave Split-Kernel Colab-GPU & #lab v2 Charter', repo: 'physproof', path: 'docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md' },
          { kind: 'DR', tag: 'DR-20261214-CE6C', title: '5 Colab-GPU Campaigns, 4 Measure Bridges & #lab v2', repo: 'physproof', path: 'docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md' },
          { kind: 'AUDIT', tag: 'WAVE 3', title: 'Wave 3 Empirical Campaign Receipts (C4 + B4, C2, DESI DR2 Mutant Rejected)', repo: 'forge', path: 'docs/research/W3_campaign_receipts.md' },
          { kind: 'AUDIT', tag: 'WAVE 2', title: 'Wave 2 Empirical Campaign Receipts (C1, C5, C3a, C3b)', repo: 'forge', path: 'docs/research/W2_campaign_receipts.md' },
          { kind: 'AUDIT', tag: 'GATE G6', title: 'Gate G6 Primary arXiv TeX Parameter & Zero-Point Extraction Dossier', repo: 'forge', path: 'docs/research/G6_cosmology_tex_tables.md' },
          { kind: 'AUDIT', tag: 'C3B AUDIT', title: 'Campaign C3b Open-Access Primary-Source Audit (CMS-EXO-22-013)', repo: 'forge', path: 'docs/research/C3B_OPEN_ACCESS_AUDIT.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /swarm /goal Expedition Prompt (#lab/quest)', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_swarm_launch_prompt.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Empirical Grounding, GPU Discovery & #lab v2 Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-14_empirical_grounding_and_lab_v2_master_plan.md' },
        ],
      },
      {
        label: 'TRACK 3 E4 & TIER-0 GOVERNANCE',
        items: [
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Pure CIC_0, SAVI/e-Values, GUM/D-SI & Prover-Independent Formal Epistemology', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 CIC_0 Hensen E4 Cut-Set & EmpiricalKernel0', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tier-0 Pure-CIC Zero-Axiom Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261207-D2AB', title: 'Track 3 E4: Two-Cone Micro-Kernel, PPLG v3 & #lab', repo: 'physproof', path: 'docs/council/CNL-20261207-D2AB_track3_e4_raw_data_verification.md' },
          { kind: 'DR', tag: 'DR-20261206-T3E4', title: 'Track 3: Pure-Kernel E4 Raw-Data Discovery Loop', repo: 'physproof', path: 'docs/research/DR-20261206-T3E4_track3_raw_data_e4_discovery_loop.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Track 3 v1 E4 Council-Locked Execution Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-07_track3_e4_session_plan.md' },
        ],
      },
    ],
  },
  engine: {
    title: 'AUTONOMOUS ENGINE (PPLE v1) & PHYSPROOF-FORGE DOCS',
    subtitle: 'All 15 physproof-forge Wave 2/3 & Tri-Ultra dossiers, blueprints, campaign receipts, Gate-0 charters, PPLE v1 spec & L6.5 TRUST.md.',
    groups: [
      {
        label: 'TRI-ULTRA FLEET, WAVE 2 & WAVE 3 CHARTER, RECEIPTS & VERDICT CARDS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'AUDIT', tag: 'LANE 1 · U2', title: 'Lane 1 Receipt: Nonlinear 4D CartPole Q4.11 Polytope CROWN (2,199 Aff4 Leaves) & Verified Metal 242-Insn .pcbm', repo: 'forge', path: 'docs/research/lane1_cartpole4d_receipt.md' },
          { kind: 'AUDIT', tag: 'LANE 2 · U1', title: 'Lane 2 Receipt: Strict-FP64 BlackJAX NUTS, IPM-BOED (Belle II Q_5 #1) & Pure-Init E4 Certs', repo: 'forge', path: 'docs/research/lane2_w2p2_fp64_receipt.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Tri-Ultra (3× Ultra-20x + RTX 5090 + Apple Silicon) Surplus Compute, PT Protopia Coordination & Verified Metal Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery, 6-Track Fleet Arbiter & Verified Metal Master Implementation Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261208-2E61', title: 'Wave 2 physproof-forge Architecture, Native Win11 MVW2 & UV/BSM Charter', repo: 'forge', path: 'docs/council/CNL-20261208-2E61_wave2_physproof_forge_charter.md' },
          { kind: 'DR', tag: 'DR-20261208-D203', title: 'Wave 2 physproof-forge: Theory-Discovery & Multi-Experiment Falsification Engine', repo: 'forge', path: 'docs/research/DR-20261208-D203_wave2_physproof_forge_unified_physics.md' },
          { kind: 'SPEC', tag: 'VERDICT #1', title: 'Wave 2 MVW2 Human Verdict Card — Mvw2Pilot (Cert #1)', repo: 'forge', path: 'docs/mvw2_pilot_verdict_card.md' },
          { kind: 'SPEC', tag: 'VERDICT #2', title: 'Wave 2 Real UV/BSM Candidate Discovery Verdict Card — UvZPrimeLeptoquark (Cert #2)', repo: 'forge', path: 'docs/uv_sweep_verdict_card.md' },
          { kind: 'AUDIT', tag: 'WAVE 2', title: 'Wave 2 Empirical Campaign Execution Receipts (C1, C5, C3a, C3b)', repo: 'forge', path: 'docs/research/W2_campaign_receipts.md' },
          { kind: 'AUDIT', tag: 'WAVE 3', title: 'Wave 3 Empirical Campaign Execution Receipts (C4 + B4, C2, Planted Mutant Rejected)', repo: 'forge', path: 'docs/research/W3_campaign_receipts.md' },
          { kind: 'AUDIT', tag: 'G2-PHASE2', title: 'Gate G2-Phase2 Readiness Audit (Colab CLASS/smelli & RTX 5090 sbi)', repo: 'forge', path: 'docs/research/G2_phase2_readiness_audit.md' },
          { kind: 'AUDIT', tag: 'C3B AUDIT', title: 'Campaign C3b Open-Access Primary-Source Audit (arXiv:2503.20023 / CMS-EXO-22-013)', repo: 'forge', path: 'docs/research/C3B_OPEN_ACCESS_AUDIT.md' },
          { kind: 'AUDIT', tag: 'GATE G6', title: 'Gate G6 Primary arXiv TeX Parameter & Zero-Point Extraction Dossier', repo: 'forge', path: 'docs/research/G6_cosmology_tex_tables.md' },
        ],
      },
      {
        label: 'PPLE v1 ATTESTATION, ACTIVATION & TRUST CONTRACT',
        items: [
          { kind: 'SPEC', tag: 'PPLE v1', title: 'Split PPLE v1 Engine Attestation & Ed25519 Ledger Spec', repo: 'live', path: 'docs/PPLE_V1_SPEC.md' },
          { kind: 'SPEC', tag: 'ACTIVATION', title: 'Autonomous Engine Observatory (#engine) Activation Plan', repo: 'forge', path: 'docs/research/engine_observatory_activation_plan.md' },
          { kind: 'TRUST', tag: 'L6.5 TRUST', title: 'physproof-forge Zero-Trust & Gate-0 Anti-Goodhart Contract (TRUST-SCHEMA-v1)', repo: 'forge', path: 'TRUST.md' },
          { kind: 'INDEX', tag: 'forge', title: 'Complete physproof-forge Docs Index (docs/README.md)', repo: 'forge', path: 'docs/README.md' },
        ],
      },
    ],
  },
  verify: {
    title: 'INDEPENDENT KERNEL VERIFICATION & 4-REPO TRUST CONTRACTS',
    subtitle: 'All 4 TRUST-SCHEMA-v1 contracts, Tier-0 CIC_0 ruling, nanoda_lib Wasm verification & indigenous epistemic gates.',
    groups: [
      {
        label: '4-REPO TRUST-SCHEMA-v1 CONTRACTS',
        items: [...TRUST_CONTRACTS],
      },
      {
        label: 'DUAL-KERNEL & EPISTEMIC GOVERNANCE',
        items: [
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Prover-Independent Pure CIC_0, Verified Micro-Kernels, Interchange Formats & Formal Epistemologies', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Pure-CIC_0 Lrat0 Verifier, Stage-0 VCG Clause-Binding & Zero-Trust Fleet Governance', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery & Verified Metal Stage-0 VCG+LRAT0 Master Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'DR', tag: 'PP-0210..0211', title: 'Cell-Probe CIC_0 (39.8 KiB / 29ms) Wasm Synthesis & 4 Pre-Merge Blind-Audit Catches', repo: 'physproof', path: 'docs/research/2026-12-15_dr_97b8_cell_probe_thermo_synthesis.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'QIP 2027 Paper #166 Adversarial Pre-Audit & Clean-Room Dual-Use Pilot Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-15_qip2027_166_dual_use_pilot_plan.md' },
          { kind: 'DR', tag: 'DR-20261215-97B8', title: 'arXiv:2612.15100 CIC_0 Wasm Micro-Kernel & Parametric Witness Synthesis', repo: 'physproof', path: 'docs/research/DR-20261215-97B8_arxiv_2612_15100_dynamic_dictionaries_physproof.md' },
          { kind: 'CNL', tag: 'CNL-20261215-64E6', title: 'Binding 5-Repo TRUST-SCHEMA-v1, Sanctuary Docs & Single-Source Glossary Charter', repo: 'live', path: 'docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md' },
          { kind: 'DR', tag: 'DR-20261215-8109', title: '5-Repo TRUST.md, Docs Ecosystem & Wasm SIMD128 Glossary Audit', repo: 'live', path: 'docs/research/DR-20261215-8109_physproof_trust_docs_glossary_audit.md' },
          { kind: 'CNL', tag: 'CNL-20261214-7FEF', title: 'Tier-0 Pure-CIC Zero-Axiom Stack: CMOS to Lab', repo: 'physproof', path: 'docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md' },
          { kind: 'CNL', tag: 'CNL-20261209-F1FD', title: 'Reject NoCompiler; Ship 3-Layer Indigenous Epistemic Gates', repo: 'system', path: 'docs/council/CNL-20261209-F1FD_nocompiler_rejection_epistemic_gates.md' },
          { kind: 'CNL', tag: 'CNL-20261208-CE02', title: 'Six 2026 Stack Upgrades & TRUST.md Hygiene', repo: 'physproof', path: 'docs/council/CNL-20261208-CE02_physproof_six_upgrades_blueprint.md' },
          { kind: 'DR', tag: 'DR-20261213-D264', title: 'Proof-Carrying Global Compute Blueprint', repo: 'system', path: 'docs/research/DR-20261213-D264_proof_carrying_global_compute_blueprint.md' },
        ],
      },
    ],
  },
  live: {
    title: 'FOREVER LIVE FEEDS & OBSERVATORY SPECS',
    subtitle: 'Append-only Durable Object / R2 streaming architecture, OLED UI specs, campaign receipts & live contracts.',
    groups: [
      {
        label: 'OBSERVATORY & LIVE STREAMING SPECS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261215-64E6', title: '5-Repo TRUST-SCHEMA-v1, Sanctuary Docs & Glossary Charter', repo: 'live', path: 'docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md' },
          { kind: 'SPEC', tag: 'LOCKED SPEC', title: 'Deep Obsidian OLED UI/UX & Modular Frames Spec', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_locked_ux_spec.md' },
          { kind: 'SPEC', tag: '2026-12-04', title: 'physproof-live Design Spec & Forever Append-Only Telemetry', repo: 'live', path: 'docs/research/2026-12-04_physproof_live_spec.md' },
          { kind: 'SPEC', tag: 'ACTIVATION', title: 'Autonomous Engine Observatory (#engine) Activation Plan', repo: 'forge', path: 'docs/research/engine_observatory_activation_plan.md' },
          { kind: 'TRUST', tag: 'L5/L7 TRUST', title: 'physproof-live Observatory & Forever Logs Contract', repo: 'live', path: 'TRUST.md' },
        ],
      },
      {
        label: 'RECENT CAMPAIGN RECEIPTS',
        items: [
          { kind: 'AUDIT', tag: 'LANE 1 · U2', title: 'Lane 1 Receipt: 4D CartPole Q4.11 Polytope CROWN (2,199 Leaves) & Verified Metal 242-Insn .pcbm', repo: 'forge', path: 'docs/research/lane1_cartpole4d_receipt.md' },
          { kind: 'AUDIT', tag: 'LANE 2 · U1', title: 'Lane 2 Receipt: Strict-FP64 BlackJAX NUTS, IPM-BOED & Pure-Init Landauer/AlphaRecoil E4 Certs', repo: 'forge', path: 'docs/research/lane2_w2p2_fp64_receipt.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Tri-Ultra Fleet + PT Protopia Coordination & Verified Metal Live Telemetry Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery & Verified Metal Live Observatory Master Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'AUDIT', tag: 'WAVE 3', title: 'Wave 3 Empirical Campaign Execution Receipts', repo: 'forge', path: 'docs/research/W3_campaign_receipts.md' },
          { kind: 'AUDIT', tag: 'WAVE 2', title: 'Wave 2 Empirical Campaign Execution Receipts', repo: 'forge', path: 'docs/research/W2_campaign_receipts.md' },
        ],
      },
    ],
  },
  telemetry: {
    title: 'OBSERVATORY ARCHITECTURE, BENCHMARKS & AUDITS',
    subtitle: 'Council UI specs, bare-metal Wasm/GPU/edge benchmarks, production site audits & L5/L7 trust contract.',
    groups: [
      {
        label: 'COUNCIL & SPECIFICATIONS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261215-64E6', title: '5-Repo TRUST-SCHEMA-v1, Sanctuary Docs & Single-Source Glossary Charter', repo: 'live', path: 'docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md' },
          { kind: 'DR', tag: 'DR-20261215-8109', title: '5-Repo TRUST.md, Docs Ecosystem & Wasm SIMD128 Glossary Audit', repo: 'live', path: 'docs/research/DR-20261215-8109_physproof_trust_docs_glossary_audit.md' },
          { kind: 'CNL', tag: 'CNL-20261208-E8E3', title: 'Contract-First OLED Refit & Phased Architecture', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_live_ui_redesign.md' },
          { kind: 'SPEC', tag: 'LOCKED SPEC', title: 'Deep Obsidian OLED UI/UX & Modular Frames Spec', repo: 'live', path: 'docs/council/CNL-20261208-E8E3_physproof_locked_ux_spec.md' },
          { kind: 'DR', tag: '2026-12-04', title: 'Bare-Metal Wasm, 240Hz GPU & Edge Benchmark Dossier', repo: 'live', path: 'docs/research/2026-12-04_bare_metal_benchmark_dossier.md' },
          { kind: 'SPEC', tag: '2026-12-04', title: 'physproof-live Design Spec & Research Plan', repo: 'live', path: 'docs/research/2026-12-04_physproof_live_spec.md' },
          { kind: 'SPEC', tag: 'PPLE v1', title: 'Split PPLE v1 Engine Attestation & Ledger Spec', repo: 'live', path: 'docs/PPLE_V1_SPEC.md' },
          { kind: 'TRUST', tag: 'L5/L7 TRUST', title: 'physproof-live Observatory & Proxy Trust Contract', repo: 'live', path: 'TRUST.md' },
        ],
      },
      {
        label: 'LIVE PRODUCTION AUDITS',
        items: [
          { kind: 'AUDIT', tag: '2026-12-16', title: 'Full Performance, Reliability & Usability Audit (v0.18.54 → v0.18.59)', repo: 'live', path: 'docs/audits/2026-12-16_live_site_audit_v0_18_54.md' },
          { kind: 'AUDIT', tag: '2026-12-07', title: 'Full Re-Audit: Wasm, Usability & tips.wasm Rollovers', repo: 'live', path: 'docs/audits/2026-12-07_live_site_re_audit.md' },
          { kind: 'AUDIT', tag: '2026-12-07', title: 'Live Site Performance, Reliability & Edge/DO/R2 Audit', repo: 'live', path: 'docs/audits/2026-12-07_live_site_audit.md' },
          { kind: 'AUDIT', tag: '2026-12-05', title: 'Chrome V8, Blink DOM, Telemetry & Edge Audit', repo: 'live', path: 'docs/audits/2026-12-05_performance_audit.md' },
        ],
      },
    ],
  },
};

// Deduplicated canonical flat catalog across all 4 active repos (every unique repo:path pair + owning panels)
const _byRepoPath = new Map();
for (const [panelKey, panel] of Object.entries(PANEL_DOCS)) {
  for (const grp of panel.groups || []) {
    for (const item of grp.items || []) {
      const rpKey = `${item.repo}:${(item.path || '').toLowerCase()}`;
      let rec = _byRepoPath.get(rpKey);
      if (!rec) {
        rec = {
          kind: item.kind,
          tag: item.tag,
          title: item.title,
          repo: item.repo,
          repo_slug: REPO_SLUG[item.repo] || item.repo,
          path: item.path,
          github_url: ghDocUrl(item.repo, item.path),
          panels: [],
        };
        _byRepoPath.set(rpKey, rec);
      }
      if (!rec.panels.includes(panelKey)) rec.panels.push(panelKey);
    }
  }
}

export const ALL_DOCS = [..._byRepoPath.values()];

// Context-safe lookup map: repo-qualified keys (`${repo}:${path}`) take absolute priority over bare basenames.
const DOC_LOOKUP = new Map();
const DOC_BY_TAG = new Map();
const DOC_BY_PATH = new Map();
const DOC_BY_BASE = new Map();

for (const item of ALL_DOCS) {
  const pathLow = item.path.toLowerCase();
  const baseLow = (item.path.split('/').pop() || '').toLowerCase();
  DOC_LOOKUP.set(`${item.repo}:${pathLow}`, item);
  if (baseLow && !DOC_LOOKUP.has(`${item.repo}:${baseLow}`)) {
    DOC_LOOKUP.set(`${item.repo}:${baseLow}`, item);
  }
  if (item.tag && /^(?:CNL|DR)-\d{8}-[A-Z0-9]+$/i.test(item.tag)) {
    DOC_BY_TAG.set(item.tag.toUpperCase(), item);
  }
  if (!DOC_BY_PATH.has(pathLow)) DOC_BY_PATH.set(pathLow, item);
  if (baseLow && !DOC_BY_BASE.has(baseLow)) DOC_BY_BASE.set(baseLow, item);
}

function normalizeCtxRepo(ctxRepo) {
  const k = String(ctxRepo || 'physproof').trim().toLowerCase();
  if (REPO_SLUG[k]) return k;
  if (k === 'lean-os' || k === 'physproof-system' || k === 'soc' || k === 'os') return 'system';
  if (k === 'physproof-live') return 'live';
  if (k === 'physproof-forge') return 'forge';
  return 'physproof';
}

export function lookupDocByToken(rawToken, ctxRepo = 'physproof') {
  const s = String(rawToken || '').trim().replace(/^\/+/, '');
  if (!s) return null;

  // Explicit repo-prefixed form: `system:TRUST.md`, `forge:docs/README.md`, or `physproof-system/TRUST.md`
  const colonM = /^([a-z0-9_-]+):(.+)$/i.exec(s);
  if (colonM) {
    const r = normalizeCtxRepo(colonM[1]);
    const pLow = colonM[2].trim().replace(/^\/+/, '').toLowerCase();
    const hit = DOC_LOOKUP.get(`${r}:${pLow}`);
    if (hit) return hit;
  }
  const slashRepoM = /^(PhysProof|physproof-system|physproof-live|physproof-forge)\/(.+)$/i.exec(s);
  if (slashRepoM) {
    const r = normalizeCtxRepo(slashRepoM[1]);
    const pLow = slashRepoM[2].trim().replace(/^\/+/, '').toLowerCase();
    const hit = DOC_LOOKUP.get(`${r}:${pLow}`);
    if (hit) return hit;
  }

  const up = s.toUpperCase();
  if (DOC_BY_TAG.has(up)) return DOC_BY_TAG.get(up);

  const low = s.toLowerCase();
  const repo = normalizeCtxRepo(ctxRepo);

  // Repo-qualified contextual resolution first (fixes TRUST.md & README.md shadowing!)
  if (DOC_LOOKUP.has(`${repo}:${low}`)) return DOC_LOOKUP.get(`${repo}:${low}`);

  if (low === 'trust.md') {
    return (
      DOC_LOOKUP.get(`${repo}:trust.md`) || {
        kind: 'TRUST',
        tag: 'TRUST.md',
        title: `${REPO_SLUG[repo] || 'PhysProof'} Trust Contract`,
        repo,
        path: 'TRUST.md',
      }
    );
  }
  if (low === 'readme.md') {
    return { kind: 'INDEX', tag: 'README', title: `${REPO_SLUG[repo] || 'PhysProof'} README`, repo, path: 'README.md' };
  }
  if (low === 'changelog.md') {
    return { kind: 'INDEX', tag: 'CHANGELOG', title: `${REPO_SLUG[repo] || 'PhysProof'} Changelog`, repo, path: 'CHANGELOG.md' };
  }
  if (low === 'notice.md') {
    return DOC_LOOKUP.get('physproof:notice.md');
  }
  if (low === 'formalization.yaml') {
    return { kind: 'SPEC', tag: 'YAML', title: 'Corpus Metadata Manifest', repo: 'physproof', path: 'formalization.yaml' };
  }

  if (DOC_BY_PATH.has(low)) return DOC_BY_PATH.get(low);
  if (DOC_BY_BASE.has(low)) return DOC_BY_BASE.get(low);
  return null;
}

export function searchDocsCatalog({ q = '', repo = '', kind = '', panel = '', limit = 50 } = {}) {
  const qTokens = String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rFilter = repo ? normalizeCtxRepo(repo) : '';
  const kFilter = String(kind || '').trim().toUpperCase();
  const pFilter = String(panel || '').trim().toLowerCase();
  const maxN = Math.max(1, Math.min(200, Number(limit) || 50));

  const out = [];
  for (const doc of ALL_DOCS) {
    if (rFilter && doc.repo !== rFilter) continue;
    if (kFilter && doc.kind !== kFilter) continue;
    if (pFilter && !doc.panels.includes(pFilter)) continue;
    if (qTokens.length) {
      const hay = `${doc.tag} ${doc.title} ${doc.repo} ${doc.repo_slug} ${doc.path} ${doc.kind} ${doc.panels.join(' ')}`.toLowerCase();
      if (!qTokens.every((t) => hay.includes(t))) continue;
    }
    out.push(doc);
    if (out.length >= maxN) break;
  }
  return out;
}
