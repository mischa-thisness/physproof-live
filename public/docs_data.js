// PhysProof Live — Canonical Zero-DOM Pure-ESM 4-Repo Docs & TRUST.md Catalog
// Shared by docs_catalog.js, src/agent_interop.ts (Remote MCP #16), public/webmcp.js (WebMCP #16), and tests.
// Indexes 100% of docs/**/*.md across all 4 active repos + all 4 root TRUST.md contracts + PhysProof/NOTICE.md.
// Not indexed: docs/shared/*.md here, because they are parts of other documents.

export const REPO_SLUG = {
  physproof: 'PhysProof',
  system: 'physproof-system',
  live: 'physproof-live',
  forge: 'physproof-forge',
};

export const REPO_INFO = Object.freeze({
  physproof: { id: 'physproof', slug: 'PhysProof', layer: 'L6', label: 'PhysProof (L6 Physics)', short: 'PhysProof' },
  system: { id: 'system', slug: 'physproof-system', layer: 'L1–L4', label: 'physproof-system (L1–L4 OS/SoC)', short: 'system' },
  forge: { id: 'forge', slug: 'physproof-forge', layer: 'L6.5', label: 'physproof-forge (L6.5 Discovery)', short: 'forge' },
  live: { id: 'live', slug: 'physproof-live', layer: 'L5/L7', label: 'physproof-live (L5/L7 Observatory)', short: 'live' },
});

export const DOC_TYPES = Object.freeze({
  council: {
    id: 'council',
    label: 'Council',
    fullLabel: 'Executive Council',
    plural: 'Council Decisions',
    badgeClass: 'is-council',
    descriptor: 'Adversarial multi-seat rulings, empirical tie-breakers & binding architectural charters.',
    order: 0,
  },
  research: {
    id: 'research',
    label: 'Research',
    fullLabel: 'Deep Research',
    plural: 'Deep Research',
    badgeClass: 'is-research',
    descriptor: 'Primary-source technical dossiers, forensic repo audits & synthesis monographs.',
    order: 1,
  },
  blueprint: {
    id: 'blueprint',
    label: 'Blueprint',
    fullLabel: 'Blueprint & Spec',
    plural: 'Blueprints & Specs',
    badgeClass: 'is-blueprint',
    descriptor: 'System architecture blueprints, locked wire/UI specifications & multi-wave master plans.',
    order: 2,
  },
  receipt: {
    id: 'receipt',
    label: 'Receipt',
    fullLabel: 'Campaign Receipt',
    plural: 'Campaign Receipts',
    badgeClass: 'is-receipt',
    descriptor: 'Reproducible Colab GPU, QEMU flight, CEGIS synthesis & empirical verification receipts.',
    order: 3,
  },
  launch: {
    id: 'launch',
    label: 'Launch',
    fullLabel: 'Launch Playbook',
    plural: 'Launch Playbooks',
    badgeClass: 'is-launch',
    descriptor: 'Executable /goal & /swarm session launch prompts for autonomous campaign runs.',
    order: 4,
  },
  audit: {
    id: 'audit',
    label: 'Audit',
    fullLabel: 'Site Audit',
    plural: 'Production Audits',
    badgeClass: 'is-audit',
    descriptor: 'Live production performance, Chrome V8/DOM, telemetry & usability audits.',
    order: 5,
  },
  trust: {
    id: 'trust',
    label: 'Trust',
    fullLabel: 'Trust Contract',
    plural: 'Trust Contracts',
    badgeClass: 'is-trust',
    descriptor: 'Binding TRUST-SCHEMA-v1 kernel boundaries, escape-hatch ratchets & legal notices.',
    order: 6,
  },
  archive: {
    id: 'archive',
    label: 'Archive',
    fullLabel: 'Archive & Index',
    plural: 'Archive & Indexes',
    badgeClass: 'is-archive',
    descriptor: 'Superseded historical plans preserved for provenance & per-repo docs directory indexes.',
    order: 7,
  },
});

export const DOC_TYPE_ORDER = Object.freeze(Object.keys(DOC_TYPES));

export const DOC_SORT_MODES = Object.freeze([
  { id: 'newest', label: 'Newest First', desc: 'Chronological timeline grouped by recency (latest publications first).' },
  { id: 'oldest', label: 'Oldest First', desc: 'Chronological history from the earliest blueprints to today.' },
  { id: 'type', label: 'By Document Type', desc: 'Grouped into the 8 document archetypes with full descriptors.' },
  { id: 'curated', label: 'Curated for View', desc: 'Editorial groupings tailored to the selected observatory view.' },
  { id: 'repo', label: 'By Repository', desc: 'Grouped across the 4 active repositories by stack layer.' },
  { id: 'depth', label: 'Deepest Monographs', desc: 'Sorted by reading depth and word count (major treatises first).' },
]);

export const ghDocUrl = (repo, relPath) =>
  `https://github.com/mischa-thisness/${REPO_SLUG[repo] || 'PhysProof'}/blob/main/${relPath}`;

export const TRUST_CONTRACTS = [
  { kind: 'TRUST', tag: 'L6 TRUST', title: 'PhysProof Layer 6 Trust Surface & 9-Linter Contract (TRUST-SCHEMA-v1)', repo: 'physproof', path: 'TRUST.md' },
  { kind: 'TRUST', tag: 'L1–L4 TRUST', title: 'physproof-system Zero-Mathlib ISA/OS/SoC & Cmos0 Trust Contract (TRUST-SCHEMA-v1)', repo: 'system', path: 'TRUST.md' },
  { kind: 'TRUST', tag: 'L5/L7 TRUST', title: 'physproof-live Observatory, nanoda_lib Wasm & ?src= Proxy Contract (TRUST-SCHEMA-v1)', repo: 'live', path: 'TRUST.md' },
  { kind: 'TRUST', tag: 'L6.5 TRUST', title: 'physproof-forge Off-Kernel Synthesis & Gate-0 Anti-Goodhart Contract (TRUST-SCHEMA-v1)', repo: 'forge', path: 'TRUST.md' },
];

// Canonical per-document metadata (single source of truth across all 11 views, MCP & WebMCP):
// date (YYYY-MM-DD), docType (8 archetypes), signal (concise status/grade), words, living?, summary (plain-English abstract).
export const DOC_META = Object.freeze({
  'physproof:TRUST.md': {
    date: '2026-12-19', living: true, docType: 'trust', signal: 'TRUST-SCHEMA-v1', words: 1489,
    summary: 'Defines the Layer 6 Lean 4 trust boundary, 9-linter escape-hatch ratchet, and constructive vs. classical axiom ledger.',
  },
  'system:TRUST.md': {
    date: '2026-12-19', living: true, docType: 'trust', signal: 'TRUST-SCHEMA-v1', words: 1385,
    summary: 'Locks the zero-Mathlib boundary across RV64IMW ISA, Stage-3 Sv39 microkernel, pure-CIC0 CMOS0 spine, and SKY130A RTL.',
  },
  'live:TRUST.md': {
    date: '2026-12-19', living: true, docType: 'trust', signal: 'TRUST-SCHEMA-v1', words: 922,
    summary: 'Governs the in-browser nanoda_lib Wasm kernel verifier, allowlisted ?src= source proxy, and read-only MCP/WebMCP surface.',
  },
  'forge:TRUST.md': {
    date: '2026-12-19', living: true, docType: 'trust', signal: 'TRUST-SCHEMA-v1', words: 747,
    summary: 'Enforces strictly zero proof-kernel authority for off-kernel synthesis, Q4.11 CROWN replay, and Gate-0 anti-Goodhart quarantine.',
  },
  'physproof:NOTICE.md': {
    date: '2026-12-18', living: true, docType: 'trust', signal: 'CC0 / Apache-2.0', words: 1409,
    summary: 'Documents CC0-1.0 public-domain scope and separates third-party Apache-2.0 attribution boundaries across vendored libraries.',
  },
  'physproof:docs/research/2027-01-01_softened_core_tames_uncomputable_gravity.md': {
    date: '2027-01-01', docType: 'research', signal: 'Draft · E0', words: 2881,
    summary: 'Short draft. From six point masses on, the chance to last is a number that no computer can find; soften the pull at any short distance and every start moves forever. Builds on theorems of OpenAI of 31 December 2026. Newton’s pull and the softening are put in, and no proof is about horizons.',
  },

  // --- Executive Council Decisions (25) ---
  'physproof:docs/council/CNL-20261227-67FF_physproof_unification_falsification_roadmap.md': {
    date: '2026-12-27', docType: 'council', signal: 'Defer · 6/8', words: 4387,
    summary: 'Bicameral AI-panel (5G+3C + Shadow Arbiter) ruling deferring expansion behind an unbundled vacuity purge (Wave 1A), parallel public score/retirement anti-laundering and opaque-Prop linter fixes (Wave 1B), deletion-only placeholder burn-down (zero typeclass wrapping), and premise-deletion-gated obstruction and E0/E3 falsifier modules (includes 2026-12-27 status note after combined landing).',
  },
  'physproof:docs/council/CNL-20261227-2F80_discrete_qi_continuum_strategy.md': {
    date: '2026-12-27', docType: 'council', signal: 'Pivot · 9/9', words: 3407,
    summary: 'Unanimous 9-seat bicameral ruling mandating gate-first mechanical coupling and forwarded-hypothesis controls, a 0-CU 3D BCC QCA LIV calibration guard, zero-legacy-edit CC0-1.0 regime-separation leaves, and atomic Envariance/Omnibus scope disclosures.',
  },
  'physproof:docs/council/CNL-20261223-3E70_quantum_gravity_reconciliation_two_pr_pivot.md': {
    date: '2026-12-23', docType: 'council', signal: 'Pivot · 4/9', words: 3350,
    summary: 'Bicameral 6G+3C ruling unbundling post-fleet QG vacuity cleanup (PR 1: 6 stubs across HolographicEntropy, PregeometryTarget, GravEntanglementTest & GrandUnification) from tripartite A-M-B classical-mediator BMV and CP-generator OSSWD prototypes (PR 2).',
  },
  'physproof:docs/council/CNL-20261223-CA91_gut_pci_4repo_reconciliation_charter.md': {
    date: '2026-12-23', docType: 'council', signal: 'Pivot · 6/8', words: 3711,
    summary: 'Pivots GUT-PCI 4-repo reconciliation to time-boxed W0-W5 waves, downstream FiniteGNSBridge leaf isolation, cycle-free BennettReversibility split, and strict exact-meta CC0-1.0 RLVR cone filtering.',
  },
  'physproof:docs/council/CNL-20261220-BEA0_bsd_family386_synthesis.md': {
    date: '2026-12-20', docType: 'council', signal: 'Approved · 5/6', words: 4020,
    summary: 'Ratifies the 4-repo OpenAI WeakBSD / Family 386 clean-room synthesis wave behind Gate-0 soundness, VMA sharding, and detached replay.',
  },
  'physproof:docs/council/CNL-20261220-3702_noetheron_autophysis_execution_strategy.md': {
    date: '2026-12-20', docType: 'council', signal: 'Approved · 6/7', words: 4027,
    summary: 'Approves two-step Path C narrow-waist .bdag/.edag strangler-fig IR while keeping Lean 4 + physproof-forge as the authoring surface.',
  },
  'system:docs/council/CNL-20261220-BC75_verified_metal_consolidation.md': {
    date: '2026-12-20', docType: 'council', signal: 'Approved · 7/7', words: 4652,
    summary: 'Unanimously consolidates Verified Metal into physproof-system/metal via Modified Option A+ behind a hard PR-0 security and claim gate.',
  },
  'live:docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md': {
    date: '2026-12-15', docType: 'council', signal: 'Approved · 7/7', words: 3990,
    summary: 'Establishes unified TRUST-SCHEMA-v1 contracts, Sanctuary Markdown docs, single-source Glossary, and 16-tool MCP/WebMCP parity.',
  },
  'physproof:docs/council/CNL-20261214-1A9F_rh_quantum_chaos_pivot.md': {
    date: '2026-12-14', docType: 'council', signal: 'Pivot · 7/7', words: 4614,
    summary: 'Pivots Strogatz Riemann Hypothesis synthesis to clean-room quantum chaos leaves, DPP/SLOCC verification, and A-0 confinement.',
  },
  'physproof:docs/council/CNL-20261214-15F6_empirical_grounding_colab_gpu_and_lab_v2.md': {
    date: '2026-12-14', docType: 'council', signal: 'Approved · 7/7', words: 5096,
    summary: 'Charters 4-wave Colab-GPU empirical campaigns, 4 Cross-Domain Measure Bridges, and the sharded #lab v2 observatory.',
  },
  'physproof:docs/council/CNL-20261214-7FEF_tier0_zero_axiom_stack.md': {
    date: '2026-12-14', docType: 'council', signal: 'Approved · 7/7', words: 4062,
    summary: 'Approves a stratified pure-CIC0 zero-axiom micro-kernel spine spanning CMOS0 static discipline, RV64 OS, and E4 lab proofs.',
  },
  'system:docs/council/CNL-20261212-8DD8_verified_kernel_rsi_charter.md': {
    date: '2026-12-12', docType: 'council', signal: 'Deferred · 5/7', words: 4698,
    summary: 'Defers full four-plane kernel RSI in favor of a bounded 3-card RV64 superopt and verification spike with hard exit gates.',
  },
  'system:docs/council/CNL-20261209-2612_alphaproof_code_charter.md': {
    date: '2026-12-09', docType: 'council', signal: 'Approved · 7/7', words: 4782,
    summary: 'Governs clean-room adoption of challenge-first bwrap verification patterns from AlphaProof Code without polluting TCB boundaries.',
  },
  'system:docs/council/CNL-20261209-F1FD_nocompiler_rejection_epistemic_gates.md': {
    date: '2026-12-09', docType: 'council', signal: 'Rejected · 7/7', words: 3763,
    summary: 'Hard-rejects NoCompiler integration and mandates three indigenous CI epistemic gates protecting SPDX, TCB, and axiom hygiene.',
  },
  'forge:docs/council/CNL-20261208-2E61_wave2_physproof_forge_charter.md': {
    date: '2026-12-08', docType: 'council', signal: 'Approved · 6/7', words: 4273,
    summary: 'Ratifies Wave 2 physproof-forge falsification engine with strict green Class-A vs. amber Class-C epistemic UI separation.',
  },
  'physproof:docs/council/CNL-20261208-15A8_physproof_rsi_charter.md': {
    date: '2026-12-08', docType: 'council', signal: 'Approved · 7/7', words: 4690,
    summary: 'Locks Gate-0 hardening, split PPLE v1 engine attestation, and air-gapped Ed25519 ledger signing for verifier-gated RSI.',
  },
  'physproof:docs/council/CNL-20261208-CE02_physproof_six_upgrades_blueprint.md': {
    date: '2026-12-08', docType: 'council', signal: 'Approved · 7/7', words: 3042,
    summary: 'Approves six 2026 stack upgrades wrapped around four irreversible trust-surface firewalls and formal TRUST.md hygiene.',
  },
  'physproof:docs/council/CNL-20261208-BE56_abc_vojta_physproof.md': {
    date: '2026-12-08', docType: 'council', signal: 'Pivot · 7/7', words: 4014,
    summary: 'Blocks unlicensed abc/Vojta tarball vendoring and pivots to indigenous CyclicUniverse and StatementFidelity verification gates.',
  },
  'live:docs/council/CNL-20261208-E8E3_physproof_live_ui_redesign.md': {
    date: '2026-12-08', docType: 'council', signal: 'Approved · 5/5', words: 4051,
    summary: 'Ratifies the contract-first #000000 Deep Obsidian OLED precision-instrument UI refit and 6-tier modular frame architecture.',
  },
  'system:docs/council/CNL-20261207-3370_phase1_physproof_nullg_tacit.md': {
    date: '2026-12-07', docType: 'council', signal: 'Approved · 7/7', words: 3685,
    summary: 'Locks Phase 1 zero-churn boundaries for physproof-system to prevent dependency diamond traps during Tacit-inspired superopt work.',
  },
  'physproof:docs/council/CNL-20261207-D1C5_track5_floatlib_symlean_numeric_tiles.md': {
    date: '2026-12-07', docType: 'council', signal: 'Pivot · 7/7', words: 4176,
    summary: 'Pivots Track 5 to a two-plane 1D core and locks physproof-system strictly to its zero-Mathlib 2A boundary.',
  },
  'physproof:docs/council/CNL-20261207-F8B5_track5_neural_control_symplectic.md': {
    date: '2026-12-07', docType: 'council', signal: 'Approved · 7/7', words: 4229,
    summary: 'Sequences Track 5A symplectic mechanics first and gates Track 5B quantized neural Lyapunov control behind exact integer replay.',
  },
  'physproof:docs/council/CNL-20261207-D2AB_track3_e4_raw_data_verification.md': {
    date: '2026-12-07', docType: 'council', signal: 'Approved · 7/7', words: 4324,
    summary: 'Approves the Track 3 E4 raw-data two-cone micro-kernel, PPLG v3 graph format, and static #lab observatory cockpit.',
  },
  'physproof:docs/council/2026-12-06_physproof_monorepo_council_audit.md': {
    date: '2026-12-06', docType: 'council', signal: 'Council Audit', words: 3344,
    summary: 'Audits monorepo consolidation proposals and establishes the cohesion-aligned split across PhysProof, system, and live repos.',
  },
  'physproof:docs/council/2026-12-06_ergodis_council_evaluation.md': {
    date: '2026-12-06', docType: 'council', signal: 'Hard Reject', words: 2403,
    summary: 'Rejects integrating AGPL-3.0 Ergodis into CC0/MIT PhysProof repos due to copyleft licensing conflict and architecture mismatch.',
  },

  // --- Deep Research Dossiers & Monographs (44) ---
  'physproof:docs/research/DR-20270102-69D6_ai_physical_proof_quality_engine.md': {
    date: '2027-01-01', docType: 'research', signal: 'Grade B · 81%', words: 9922,
    summary: 'Evaluates all 15 serious formal model failures from PhysProof@87dc11c5 (Zenodo 10.5281/zenodo.25883744) across 82 primary/code/academic sources (3 text-projected medium claims flagged and clamped), proving no single AI check exceeds 10/15 (66.7%) recall while a staged 5-pillar pre/post-proof engine (polymorphic physics-law and scale-covariance contracts, adversarial counterexample and smuggling probes, Mathlib-totalized differential fuzzing against 25 reference physics solvers, forced-dissimilarity canonical-observable bridges, and two-regime loophole simulators) covers 15/15 without burdening inner-loop proving.',
  },
  'physproof:docs/research/DR-20270102-9330_pollack_gap_semantic_alignment_architecture.md': {
    date: '2027-01-01', docType: 'research', signal: 'Grade B · 78%', words: 9039,
    summary: 'Deterministic replay of all 338 statement-to-text findings from the 1 January 2027 self-audit across 79 primary/code/academic sources (0 laundering flags), showing 92.60% (313/338) still evade zero-token static gates and specifying a 4-layer defense: offline Colab MetaM signature/leaf/grade exports with 5-axis ScopeVector enums, alpha-scrubbed blind back-translation with post-edit hash re-audits and explanation-free Claude x Gemini voting, 3-stratum human acceptance sampling, and +0 B cold-boot UI provenance separation.',
  },
  'physproof:docs/research/DR-20270101-6AF8_sixty_texts_checked_by_gemini.md': {
    date: '2027-01-01', docType: 'research', signal: 'Checked by Gemini · 60 Texts', words: 14370,
    summary: 'Blind 36-agent check by Gemini Carbon High (no human check and not peer review) of 60 historical short texts from PhysProof and physproof-live at pinned commits against exact Lean 4 declarations and 78 primary papers: before they saw the Part B explanations, the two readers agreed on 58/60 texts and both called the text wrong or misleading in 44 of the 50 audit findings (59/60 agreement, 49/50 audit findings after the explanations alongside 10 controls, 16 Part B quote mismatches; Zenodo 10.5281/zenodo.25883744).',
  },
  'physproof:docs/research/DR-20261227-BF3D_minimal_info_comp_constraints_qft_gravity.md': {
    date: '2026-12-27', docType: 'research', signal: 'Grade C · 48%', words: 13644,
    summary: 'Literature survey with Claude blind review across 170 unique primary works (0 retractions; four claims C14/C79/C81/C83 had initial quote or link defects logged in the dossier) finding none that derives 3+1D chiral gauge QFT and 4D nonlinear gravity without geometric/symmetry/holographic assumptions, mapping four excluded or strongly constrained regimes, constrained Everpresent Lambda, and four 2026-2035 test windows.',
  },
  'physproof:docs/research/DR-20261227-62D9_discrete_quantum_networks_continuum_limits.md': {
    date: '2026-12-26', docType: 'research', signal: 'Grade D · 45%', words: 12157,
    summary: 'Primary-source synthesis of locally finite quantum-information networks, 4D Lorentz symmetry, chiral gauge fields, definite records, and light-speed dispersion alongside a 21-module PhysProof audit (118 sources, 0 snippets, 0 retractions, structural Grade D ceiling).',
  },
  'physproof:docs/research/DR-20261225-82A6_physproof_interactive_exhibits_v2.md': {
    date: '2026-12-24', docType: 'research', signal: 'Grade A · 89%', words: 10171,
    summary: 'Topology D architecture and 13-exhibit AMOLED interactive museum plan across all 9 GUT-PCI pillars with +0 B cold-boot footprint and 3 pure-CIC_0 companion Wasm closures (104 primary sources, 73 audited claims).',
  },
  'physproof:docs/research/DR-20261223-9700_reconciling_quantum_gravity_physproof_architecture.md': {
    date: '2026-12-23', docType: 'research', signal: 'Grade C · 100% Primary', words: 9098,
    summary: 'December 2026 synthesis of GR/QM reconciliation across EFT, Type II crossed products, holography/Swampland, LQG/causets/CDT/AS, and Oppenheim CQ vs. BMV witnesses alongside a 75-module PhysProof Lean v4.37.0 audit (134 sources, 91 claims).',
  },
  'physproof:docs/research/DR-20261223-4978_gut_pci_4repo_reconciliation_blueprint.md': {
    date: '2026-12-23', docType: 'research', signal: 'Grade B · 78%', words: 11278,
    summary: 'End-to-end 4-repo kernel, taxonomy, simplex, SPDX Gate-20 firewall, and primary-literature reconciliation blueprint across 114 non-snippet sources and 70 audited claims.',
  },
  'physproof:docs/research/DR-20261223-49DF_physproof_12h_flagship_expedition.md': {
    date: '2026-12-22', docType: 'research', signal: 'Grade A · 96% · 97/100', words: 4354,
    summary: 'Grade-A 4-repo epistemic audit and primary-literature synthesis crowning the Constructive Yang-Mills, FMS Higgs, 3D Singer-Gribov & GrandUnification Capstone flagship expedition.',
  },
  'forge:docs/research/2026-12-23_tauceti_t1_pr_readiness_receipt.md': {
    date: '2026-12-23', docType: 'research', signal: 'TauCeti · 7/7', words: 1755,
    summary: 'Records 7/7 Lean v4.37.0 module-mode verification across 56 CC0-1.0 files (24,005 LOC, 0 upstream collisions) for PhysProof#32.',
  },
  'system:docs/research/DR-20261223-C00A_pcc_deterministic_neural_compute.md': {
    date: '2026-12-22', docType: 'research', signal: 'Grade B · 82%', words: 9099,
    summary: 'Evaluates <2,500-SLOC multi-kernel PCC gates, TOPLOC/GPU-CC provenance, and 0%-TCB Generate-Prove-Discard deterministic neural compute.',
  },
  'physproof:docs/research/2026-12-21_arxiv_2611_18856_crsi_sim_physproof_synthesis.md': {
    date: '2026-12-21', docType: 'research', signal: 'CRSI · SIM v1', words: 1200,
    summary: 'Adapts Continual RSI and problem-indexed Self-Improvement Memory (arXiv:2611.18856v2) across all four PhysProof repos behind Constitutional Neon model-floor enforcement and zero kernel authority.',
  },
  'physproof:docs/research/DR-20261221-F596_arxiv_2509_22445_kolmogorov_transformers_gut_pci.md': {
    date: '2026-12-20', docType: 'research', signal: 'Grade A · 96%', words: 6089,
    summary: 'Audits arXiv:2509.22445v3 (Kolmogorov MDL & Transformers): repairs 5 proof defects, derives Witten-CLPW/Landauer/SAVI bridges, and blueprints PP-0241..PP-0246.',
  },
  'physproof:docs/research/DR-20261220-6205_openai_bsd_family386_audit_synthesis.md': {
    date: '2026-12-20', docType: 'research', signal: 'Grade A · 96%', words: 3545,
    summary: 'Forensic audit of OpenAI WeakBSD (Family 386: 896-page LaTeX & 14,694 Lean 4.34.1 files) with cross-stack soundness synthesis.',
  },
  'physproof:docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md': {
    date: '2026-12-20', docType: 'research', signal: 'Grade A · 91%', words: 7174,
    summary: 'Evaluates non-Lean proof checkers, interchange formats, and formal epistemologies for true prover-independent pure CIC0 verification.',
  },
  'system:docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md': {
    date: '2026-12-20', docType: 'research', signal: 'Grade A · 91%', words: 6128,
    summary: 'Synthesizes Verified Metal and PhysProof systems SOTA, evaluating dual-substrate silicon/metal unification and engine boundaries.',
  },
  'physproof:docs/research/DR-20261219-E82E_noetheron_autophysis_unified_physics_language.md': {
    date: '2026-12-19', docType: 'research', signal: 'Grade A · 95%', words: 6241,
    summary: 'Designs Noetheron (.noeth/.bdag/.edag): a +350-LOC dimensional, quantum/Landauer resource, and cohesive physics verification kernel.',
  },
  'physproof:docs/research/2026-12-18_gut_pci_unification_monograph.md': {
    date: '2026-12-18', docType: 'research', signal: 'Monograph', words: 2048,
    summary: 'Chronicles all 6 GUT-PCI unification waves: 1,819 v3 dossiers, 100% blind audit, Lens 11 simplex, 92 E3 bridges, and TauCeti staging.',
  },
  'physproof:docs/research/DR-20261217-39F1_robust_lean_alternative_microkernel.md': {
    date: '2026-12-17', docType: 'research', signal: 'Grade A · 94%', words: 6586,
    summary: 'Proposes the Strata ~3,000-LOC #![no_std] micro-kernel over single-VMA BLAKE3 .bdag packfiles and layout-polymorphic QTT-Rep erasure.',
  },
  'forge:docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md': {
    date: '2026-12-17', docType: 'research', signal: 'Grade A · 94%', words: 1734,
    summary: 'Verifies 3-pool Tri-Ultra Colab + RTX 5090 + Apple Silicon surplus compute governance, Fleet Arbiter, and Verified Metal integration.',
  },
  'physproof:docs/research/DR-20261216-A1C3_corpus_module_unification_audit.md': {
    date: '2026-12-16', docType: 'research', signal: 'Grade A · 96%', words: 3002,
    summary: 'Audits every corpus module and dossier schema, designing 9-pillar GUT-PCI unification scoring, TauCeti upstreaming, and 54-cone swarms.',
  },
  'physproof:docs/research/2026-12-15_dr_97b8_cell_probe_thermo_synthesis.md': {
    date: '2026-12-15', docType: 'research', signal: 'Synthesis', words: 1655,
    summary: 'Synthesizes PP-0210..0211 clean-room cell-probe CIC0 micro-kernel proofs (39.8 KiB / 29 ms), Landauer/LHL bounds, and 4 blind-audit catches.',
  },
  'physproof:docs/research/DR-20261215-97B8_arxiv_2612_15100_dynamic_dictionaries_physproof.md': {
    date: '2026-12-15', docType: 'research', signal: 'Grade A · 96%', words: 3816,
    summary: 'Audits arXiv:2612.15100 dynamic dictionary lower bounds and scopes CC0-1.0 clean-room synthesis across complexity and thermodynamics.',
  },
  'live:docs/research/DR-20261225-A8D6_3d_ray_traced_live_graph_observatory.md': {
    date: '2026-12-24', docType: 'research', signal: 'Grade A · 89%', words: 11509,
    summary: 'Designs the 60-240 Hz 3D Ray-Traced Live Graph Alpha (#graph): Hybrid Analytic Ray-Cast Impostors, 1,155 bundled trunks across 67 Minkowski DAG Z-strata, 8 MiB L1-SH froxels, synchrotron compute rings, and 4K Auto-Director.',
  },
  'live:docs/research/DR-20261215-8109_physproof_trust_docs_glossary_audit.md': {
    date: '2026-12-15', docType: 'research', signal: 'Grade A · 96%', words: 6158,
    summary: 'Primary-source audit across all 5 repos designing TRUST-SCHEMA-v1, Sanctuary Markdown docs, and the SIMD128 glossary architecture.',
  },
  'physproof:docs/research/DR-20261215-E0D7_openai_math_physproof_unification_audit.md': {
    date: '2026-12-15', docType: 'research', signal: 'Grade A · 100%', words: 7239,
    summary: 'Exhaustive mathematical and kernel audit of openai/math (380 families / 211k Lean files) mapping 3-wave PhysProof unification.',
  },
  'physproof:docs/research/DR-20261214-6434_rh_quantum_chaos_atg_physproof.md': {
    date: '2026-12-14', docType: 'research', signal: 'Grade A · 95%', words: 5750,
    summary: 'Audits Strogatz 7 Riemann Hypothesis perspectives, OpenAI ERH Lean artifacts, and Arithmetic Tensor Geometry for #lab/zeta.',
  },
  'physproof:docs/research/2026-12-14_pi_lab_campaign_monograph.md': {
    date: '2026-12-14', docType: 'research', signal: 'Monograph', words: 9122,
    summary: 'Comprehensive campaign monograph on The pi Lab: independent Rust kernel audit of mu(pi) = 2, BBP series, and the Borel normality wall.',
  },
  'physproof:docs/research/2026-12-14_pi_deep_analysis_dossier.md': {
    date: '2026-12-14', docType: 'research', signal: 'Dossier', words: 4869,
    summary: 'Analyzes 10M verified decimal digits of pi, 255k live contiguous digit probes, and the 4-tier decidability frontier of normality.',
  },
  'physproof:docs/research/DR-20261214-CE6C_colab_gpu_empirical_bridges_and_lab_v2.md': {
    date: '2026-12-14', docType: 'research', signal: 'Grade A · 93%', words: 7236,
    summary: 'Designs 5 open experimental physics GPU campaigns (C1–C5), 4 Cross-Domain Measure Bridges (B1–B4), and the #lab v2 cockpit.',
  },
  'system:docs/research/DR-20261213-D264_proof_carrying_global_compute_blueprint.md': {
    date: '2026-12-13', docType: 'research', signal: 'Grade A · 92%', words: 11813,
    summary: '11.8k-word treatise on Proof-Carrying Global Compute: engineering architecture, Citizen-PoVW economics, and statutory policy design.',
  },
  'system:docs/research/DR-20261209-0407_alphaproof_code_physproof.md': {
    date: '2026-12-09', docType: 'research', signal: 'Grade B · 88%', words: 5722,
    summary: 'Primary due diligence on DeepMind AlphaProof Code identifying five verification upgrades including bwrap challenge comparators.',
  },
  'system:docs/research/DR-20261209-9BB2_agentic_verified_rsi_nl_lean_kernel.md': {
    date: '2026-12-09', docType: 'research', signal: 'Grade B · 82%', words: 8611,
    summary: 'Maps end-to-end agentic verified RSI pipelines from natural language through Lean 4 proofs down to verified machine code.',
  },
  'system:docs/research/DR-20261209-7728_nocompiler_physproof_integration.md': {
    date: '2026-12-09', docType: 'research', signal: 'Grade A · 95%', words: 3377,
    summary: 'Forensic audit of NoCompiler v0.1.5 concluding against deep integration across all four PhysProof repositories.',
  },
  'forge:docs/research/DR-20261208-D203_wave2_physproof_forge_unified_physics.md': {
    date: '2026-12-08', docType: 'research', signal: 'Grade A · 92%', words: 7624,
    summary: 'Validates solo RTX 5090 + batched Colab feasibility for Wave 2 theory discovery and multi-experiment BSM/physics falsification.',
  },
  'physproof:docs/research/DR-20261208-35C9_physproof_rsi_methodologies.md': {
    date: '2026-12-08', docType: 'research', signal: 'Grade A · 93%', words: 6527,
    summary: 'Analyzes verifier-gated Recursive Self-Improvement loops across all 8 layers from mathematical physics down to silicon.',
  },
  'physproof:docs/research/DR-20261208-DDFC_alphaxiv_physproof_relevance.md': {
    date: '2026-12-08', docType: 'research', signal: 'Grade A · 94%', words: 6090,
    summary: 'Evaluates alphaXiv MCP/publishing tooling and 2026 preprints, recommending indigenous zero-auth endpoints over external lock-in.',
  },
  'physproof:docs/research/DR-20261208-538B_abc_vojta_physproof.md': {
    date: '2026-12-08', docType: 'research', signal: 'Grade A · 90%', words: 3500,
    summary: 'Audits the Dec 2026 abc/Vojta Lean tarball, flagging unlicensed All-Rights-Reserved status and charting clean-room alternatives.',
  },
  'physproof:docs/research/DR-20261207-LPDE_leanpde_physproof_applicability.md': {
    date: '2026-12-07', docType: 'research', signal: 'Grade A · 91%', words: 6018,
    summary: 'Assesses FloatLib, SymLean, PDEAtlas, and BlowupZoo, keeping them out of root Lake dependencies to protect kernel purity.',
  },
  'system:docs/research/DR-20261206-TACIT_tacit_research_physproof_nullg.md': {
    date: '2026-12-06', docType: 'research', signal: 'Grade A · 91%', words: 5974,
    summary: 'Investigates Tacit Research kernel-checked machine-code superoptimization and clean-room RV64GC equivalence proofs.',
  },
  'physproof:docs/research/DR-20261206-T5NC_track5_neural_control_symplectic_live_viz.md': {
    date: '2026-12-06', docType: 'research', signal: 'Grade B · 86%', words: 4098,
    summary: 'Establishes Track 5 viability pairing off-kernel neural synthesis with Lean 4.36 verified symplectic integrators and 240Hz visualization.',
  },
  'physproof:docs/research/DR-20261206-T3E4_track3_raw_data_e4_discovery_loop.md': {
    date: '2026-12-06', docType: 'research', signal: 'Grade B · 87%', words: 4404,
    summary: 'Charts upgrading PhysProof from E3 summary intervals to pure-kernel E4 raw experimental data verification loops.',
  },
  'physproof:docs/research/2026-12-05_deepmind_formal_papers_physproof_proposal.md': {
    date: '2026-12-05', docType: 'research', signal: 'Survey · 43 Repos', words: 5995,
    summary: 'Enumerates all 43 DeepMind formal-papers repos (26,478 papers / 308,845 Lean files, 99.90% pure) and charts integration strategy.',
  },
  'physproof:docs/research/2026-12-05_physproof_full_stack_and_restructuring_report.md': {
    date: '2026-12-05', docType: 'research', signal: 'Architecture Report', words: 4675,
    summary: 'Clarifies the 8-layer boundary separating RISC-V ISA contracts, silicon RTL, firmware/OS, and Layer 6 mathematical physics.',
  },
  'physproof:docs/research/2026-12-05_physproof_metadata_cleanup_proposal.md': {
    date: '2026-12-05', docType: 'research', signal: 'Corpus Audit', words: 4043,
    summary: 'Quantifies 248k lines of legacy frontmatter and stray diagnostics across 1,376 Lean files, proposing out-of-band Metadata v2.',
  },
  'live:docs/research/2026-12-04_bare_metal_benchmark_dossier.md': {
    date: '2026-12-04', docType: 'research', signal: '240Hz Benchmark', words: 2846,
    summary: 'Hardware benchmarks on RTX 5090 (238 Hz) proving virtualized GPU-composited DOM + SIMD128 Wasm beats JS frameworks by orders of magnitude.',
  },

  // --- Blueprints, Master Plans & Locked Specs (22) ---
  'live:docs/blueprints/2026-12-30_chain_round6_technical_plan.md': {
    date: '2026-12-30', docType: 'blueprint', signal: 'Round 6 Plan', words: 9887,
    summary: 'Verified Round 6 engineering blueprint for five open map steps from information to gravity (B6, B9, L07, L10/J04, and L18): exact Lean theorem signatures, explicit hypotheses, library hooks, mathematical obstructions, and honest scope limits.',
  },
  'system:docs/metal/ARCHITECTURE.md': {
    date: '2026-12-16', docType: 'blueprint', signal: 'Metal Spec', words: 1454,
    summary: 'Specifies Proof-Carrying Bare-Metal (.pcbm) total bounded state machines across x86_64, AArch64, RV64GC, and SmartNIC hardware.',
  },
  'system:docs/metal/HARDWARE_90PCT.md': {
    date: '2026-12-16', docType: 'blueprint', signal: 'Hardware Matrix', words: 1163,
    summary: 'Maps boot admission, memory firewalls, IOMMU DMA containment, and owner bootability across the top 90% of global commercial silicon.',
  },
  'system:docs/metal/SMT_SOLVER_PLAN.md': {
    date: '2026-12-16', docType: 'blueprint', signal: 'QF_ABV + LRAT', words: 1053,
    summary: 'Engineering plan for the clean-room #![no_std] Rust QF_ABV SMT solver (metal-smt) emitting linear-time checkable LRAT proofs.',
  },
  'system:docs/metal/TRACE2FSM_PLAN.md': {
    date: '2026-12-16', docType: 'blueprint', signal: 'Trace2FSM Plan', words: 1175,
    summary: 'Zero-datasheet hypervisor trace learning pipeline inducing mathematically checkable Mealy FSM (.hcd) hardware contract descriptors.',
  },
  'physproof:docs/blueprints/2026-12-27_physproof_unification_falsification_implementation_plan.md': {
    date: '2026-12-27', docType: 'blueprint', signal: '4-Wave Plan', words: 3019,
    summary: 'Four-wave execution blueprint implementing CNL-20261227-67FF and DR-20261227-BF3D (with 2026-12-27 status note after combined landing): unbundled vacuity purge, public score/retirement anti-laundering and opaque-Prop linter, deletion-only placeholder cleanup, and premise-deletion-gated obstruction and E0/E3 falsifier modules.',
  },
  'physproof:docs/blueprints/2026-12-27_discrete_qi_gate_first_implementation_plan.md': {
    date: '2026-12-27', docType: 'blueprint', signal: 'Gate-First Plan', words: 2761,
    summary: '4-stage gate-first execution blueprint implementing CNL-20261227-2F80 across physproof-forge (0-CU 3D BCC + LHAASO 6.9e11 GeV guard), PhysProof (StatementCoupling controls + 3 concrete CC0-1.0 leaves), and atomic Validation/physproof-live sync.',
  },
  'physproof:docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_master_plan.md': {
    date: '2026-12-19', docType: 'blueprint', signal: 'Master Plan', words: 4116,
    summary: 'Unified 5-wave execution blueprint connecting Strata .bdag micro-kernel, Noetheron .edag physics IR, Autophysis OED, and dual checkers.',
  },
  'forge:docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md': {
    date: '2026-12-17', docType: 'blueprint', signal: 'Master Plan', words: 1234,
    summary: 'Operationalizes 3× Tri-Ultra Colab pools (U1/U2/U3), the 6-track Fleet Arbiter, and Verified Metal Stage-0 VCG+LRAT0 execution.',
  },
  'physproof:docs/blueprints/2026-12-16_corpus_dossier_v3_gut_pci_master_plan.md': {
    date: '2026-12-16', docType: 'blueprint', signal: 'Master Plan', words: 4621,
    summary: '6-wave roadmap upgrading all dossiers to v3, adding Lens 11 GUT-PCI simplex visualization, TauCeti upstreaming, and 54-cone swarms.',
  },
  'physproof:docs/blueprints/2026-12-15_qip2027_166_dual_use_pilot_plan.md': {
    date: '2026-12-15', docType: 'blueprint', signal: 'Pilot Plan', words: 2089,
    summary: 'Scopes clean-room CC0-1.0 formalization of QIP 2027 Paper #166 (Dupuis Renyi privacy amplification without smoothing).',
  },
  'physproof:docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_master_plan.md': {
    date: '2026-12-14', docType: 'blueprint', signal: 'Master Plan', words: 4765,
    summary: 'Ratified 4-wave execution plan for #lab/zeta covering Fermion Slater DPP, Procrustean SLOCC entanglement, and prime-box spectra.',
  },
  'physproof:docs/blueprints/2026-12-14_empirical_grounding_and_lab_v2_master_plan.md': {
    date: '2026-12-14', docType: 'blueprint', signal: 'Master Plan', words: 2563,
    summary: 'Phase 0 blueprint coordinating PhysProof, Forge, and Live for Colab-GPU empirical grounding while keeping #index at +0 B cold boot.',
  },
  'physproof:docs/blueprints/2026-12-13_tier0_cic0_implementation_plan.md': {
    date: '2026-12-13', docType: 'blueprint', signal: '5-Stage Plan', words: 1359,
    summary: 'Five-stage blueprint building the pure-CIC0 zero-axiom spine from silicon Cmos0 and RV64 microkernel up to E4 Bell tests.',
  },
  'physproof:docs/blueprints/2026-12-12_cleanroom_physproof_quantuminfo_scope.md': {
    date: '2026-12-12', docType: 'blueprint', signal: 'Replacement Plan', words: 915,
    summary: 'Scopes retiring the archived lean-quantum-info fork and replacing vendored dependencies with clean-room PhysProof.QuantumInfo.',
  },
  'forge:docs/research/engine_observatory_activation_plan.md': {
    date: '2026-12-09', docType: 'blueprint', signal: 'Activation Plan', words: 742,
    summary: 'Activates the #engine Autonomous Engine Observatory with split PPLE v1 binaries and air-gapped Ed25519 attestation.',
  },
  'live:docs/PPLE_V1_SPEC.md': {
    date: '2026-12-08', docType: 'blueprint', signal: 'Wire Spec', words: 757,
    summary: 'Binary wire-format specification for split PPLE v1 rolling index engine.bin, lazy epoch shards, and SHA-256 hash-chain attestation.',
  },
  'live:docs/council/CNL-20261208-E8E3_physproof_locked_ux_spec.md': {
    date: '2026-12-08', docType: 'blueprint', signal: 'Locked UX Spec', words: 1925,
    summary: 'Locked visual contract specifying the >=88% #000000 OLED canvas, neutral obsidian surface ladder, and 6-tier modular frames.',
  },
  'physproof:docs/blueprints/2026-12-07_track5_session_plan.md': {
    date: '2026-12-07', docType: 'blueprint', signal: 'Execution Plan', words: 2122,
    summary: 'Council-locked implementation specification executing Track 5A symplectic integrators and Track 5B certified neural control.',
  },
  'physproof:docs/blueprints/2026-12-07_track3_e4_session_plan.md': {
    date: '2026-12-07', docType: 'blueprint', signal: 'Execution Plan', words: 2060,
    summary: 'Council-locked specification implementing Track 3 v1 E4 raw-data Hensen Bell verification and the static #lab cockpit.',
  },
  'system:docs/blueprints/2026-12-22_deterministic_neural_compute_implementation_plan.md': {
    date: '2026-12-22', docType: 'blueprint', signal: 'Master Plan', words: 2042,
    summary: 'Maps Vertical Thread #4 (PP-0260): <2,500-SLOC PCC gates, Q4.11 MAC tiles, and certified deterministic neural compute across all 4 repos.',
  },
  'system:docs/blueprints/2026-12-05_physproof_soc_blueprint.md': {
    date: '2026-12-05', docType: 'blueprint', signal: 'Silicon Spec', words: 1821,
    summary: 'Foundational PhysProof-SoC hardware blueprint tracing Lean 4 RTL theorems through Yosys LEC down to SKY130A silicon.',
  },
  'physproof:docs/blueprints/2026-12-05_metadata_architecture_deep_upgrade.md': {
    date: '2026-12-05', docType: 'blueprint', signal: 'Architecture Spec', words: 1979,
    summary: 'Locks out-of-band Metadata v2, content-addressed citation_lock.json, and PPLG v3 binary graph architecture.',
  },
  'live:docs/research/2026-12-04_physproof_live_spec.md': {
    date: '2026-12-04', docType: 'blueprint', signal: 'Core Design Spec', words: 985,
    summary: 'Original locked design spec for single-URL bare-metal physproof-live, forever append-only DO/R2 telemetry, and zero-framework Wasm.',
  },

  // --- Launch Playbooks (6) ---
  'physproof:docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_launch_prompt.md': {
    date: '2026-12-19', docType: 'launch', signal: '/goal Playbook', words: 1530,
    summary: 'Ready-to-run /goal and /swarm launch prompt executing the 5-wave Noetheron, Autophysis & prover-independent CIC0 roadmap.',
  },
  'physproof:docs/blueprints/2026-12-15_arxiv_2612_15100_phases_a_b_c_launch_prompt.md': {
    date: '2026-12-15', docType: 'launch', signal: '/goal Playbook', words: 2041,
    summary: 'Fresh-session /goal launch prompt for clean-room arXiv:2612.15100 cell-probe micro-kernel and Landauer/LHL synthesis.',
  },
  'live:docs/blueprints/2026-12-15_trust_docs_glossary_waves_1_to_4_launch_prompt.md': {
    date: '2026-12-15', docType: 'launch', signal: '/goal Playbook', words: 2495,
    summary: 'Four-wave launch prompt shipping 5-repo TRUST-SCHEMA-v1, Sanctuary Markdown reader, SIMD128 glossary, and 16-tool MCP parity.',
  },
  'physproof:docs/blueprints/2026-12-14_zeta_quantum_chaos_lab_launch_prompts.md': {
    date: '2026-12-14', docType: 'launch', signal: '/swarm Playbook', words: 4419,
    summary: 'End-to-end Waves 0–3 autonomous launch playbook for #lab/zeta quantum chaos, Slater DPP, and SLOCC entanglement proofs.',
  },
  'physproof:docs/blueprints/2026-12-14_pi_campaign_launch_prompt.md': {
    date: '2026-12-14', docType: 'launch', signal: '/goal Playbook', words: 1441,
    summary: '3-rung launch prompt driving The pi Lab irrationality measure audit, BBP extraction, and normality obstruction formalization.',
  },
  'physproof:docs/blueprints/2026-12-14_empirical_grounding_swarm_launch_prompt.md': {
    date: '2026-12-14', docType: 'launch', signal: '/swarm Playbook', words: 2383,
    summary: 'Multi-repo /swarm /goal expedition prompt coordinating Colab GPU empirical campaigns and live #lab/quest streaming.',
  },

  // --- Campaign Receipts & Verdict Cards (34) ---
  'forge:docs/research/2026-12-28_wave3_full_leaf_forward_invariance_receipt.md': {
    date: '2026-12-28', docType: 'receipt', signal: 'Control · 338 regions', words: 2473,
    summary: 'A new experiment with a smaller safe set: Lean\'s kernel confirms that the checker accepts all 338 regions of three neural controllers (12D, 16D, 20D), in 43 files without axioms. That the checker is right is not proved. Idealized discrete-time models only, no real hardware. 15 of 15 planted faults were caught.',
  },
  'forge:docs/research/forge_falsifier_wave2_receipt.md': {
    date: '2026-12-28', docType: 'receipt', signal: '5 known counterexamples', words: 2031,
    summary: 'Kernel-checked proofs of five known counterexamples: KCBS contextuality, magic of two qubits, positive matrix words of degree 6, a 3D quantum cellular automaton, and the Bell inequality I3322. The counterexamples were known before; new are the proofs in Lean without axioms. 7 of 7 planted faults were caught.',
  },
  'forge:docs/research/2026-12-30_forge1_open4_and_logger_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: 'AI benchmark · 20 of 20', words: 1127,
    summary: 'The last four of the 20 proof tasks are solved: small inequalities about whole numbers, accepted by Lean and a second kernel, without axioms. A log lists all 17 attempts. Every attempt was started by hand, and later prompts held a written hint. Whether the engine beats a plain prompt is not measured here.',
  },
  'forge:docs/research/2026-12-30_forge3_benchmark40_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: '40 new tasks', words: 1328,
    summary: 'Forty statements from PhysProof with their proofs removed, in four grades of difficulty. A hash decides which 20 are for practice and which 20 for the test, and the code blocks the test half. The original proofs are public, and no solver has been scored yet.',
  },
  'forge:docs/research/2026-12-30_gpu8_calibration_repeat_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: '2.97% of 9,000', words: 1467,
    summary: 'On 28 December a flow model wrongly rejected 10 of 150 true cases, above the limit of 5%. With the same cutoff, the rules fixed beforehand and 9,000 trials on five trained ensembles it rejects 267, or 2.97% (95% interval 2.63% to 3.34%). Computed on a mostly synthetic simulator, not proved.',
  },
  'forge:docs/research/2026-12-30_gpu8_calibration_repeat_protocol.md': {
    date: '2026-12-30', docType: 'blueprint', signal: 'Rules fixed first', words: 1900,
    summary: 'The cutoff, the model, the 9,000 seeds and the way to judge the result of the repeated calibration test, written down and published before the first trial ran.',
  },
  'forge:docs/research/2026-12-30_forge1_h2h_fair_v2_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: '12 of 12 each', words: 3265,
    summary: 'One side got a page of general advice for writing proofs, the other did not. Both solved all 12 tasks within three rounds. In the first round it was 10 to 7, which can also be chance (p = 0.45). An earlier run on the same tasks was stopped halfway, and its log is included.',
  },
  'forge:docs/research/2026-12-30_gpu2_larger_controllers_harder_conditions_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: '41 certificates', words: 2457,
    summary: 'Certificates for 41 cases of controllers in idealised models, accepted by Lean and a second kernel without axioms. Where a small network was compared with a linear controller, the network was never better. 41 certificates are not 41 comparisons, and larger networks were not tested.',
  },
  'forge:docs/research/2026-12-30_gpu4_layered_order_sums_cpu_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: 'Exact, not proved', words: 2003,
    summary: 'Sums of phases over orders with three layers, with the action in four dimensions, for up to 20 points, and over all orders of up to 11 points. The integers are exact and checked in two ways. Finite sizes prove nothing about the limit.',
  },
  'forge:docs/research/2026-12-30_gpu5_desitter4d_variance_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: 'Scatter 9.8 million', words: 4351,
    summary: 'With a million points, single sets scatter by about 9.8 million around the true value −6, and denser points make it worse. Smoothing over a larger patch helps if it is strong enough. One spacetime, one region, one tip. Simulated, not proved.',
  },
  'forge:docs/research/2026-12-30_gpu5_desitter4d_local_protocol.md': {
    date: '2026-12-30', docType: 'blueprint', signal: 'Rules fixed first', words: 802,
    summary: 'What is measured, at which densities, with which seed and which tests against known values, written down and published before the first run.',
  },
  'forge:docs/research/2026-12-30_gpu2_fp64_pilot_prereg.md': {
    date: '2026-12-30', docType: 'blueprint', signal: 'Not run yet', words: 510,
    summary: 'Questions, limits and rules for stopping, written down before any machine is rented. So far no suitable machine was free.',
  },
  'forge:docs/research/2026-12-30_gpu4_fp64_pilot_prereg.md': {
    date: '2026-12-30', docType: 'blueprint', signal: 'Not run yet', words: 729,
    summary: 'Which sums the trial would compute, how they are checked and when it stops, written down before any machine is rented.',
  },
  'forge:docs/research/2027-01-01_r8_order_exam_receipt.md': {
    date: '2027-01-01', docType: 'receipt', signal: '1 of 4 goals met', words: 5096,
    summary: 'An exam with 31 kinds of orders that no model had seen. The networks err in 39 to 44 percent of cases, and each takes at least one kind of fake for spacetime every time. Counting small patterns tells curved from flat better. Only the number of dimensions was estimated better by a network, by a small margin.',
  },
  'forge:docs/research/2027-01-01_r8_order_4_results.md': {
    date: '2027-01-01', docType: 'receipt', signal: '0 of 5 rules held', words: 4911,
    summary: 'Fakes built so that they can’t come from one region without holes, gaps or narrow necks. Two networks, two short rules and simple counting each accepted between 44 and 71 percent of them. A fourth kind of fake was withdrawn, because it was two distant pieces of ordinary flat space. No short rule kept enough of what the networks gain.',
  },
  'forge:docs/research/2027-01-01_r8_order_5e_report.md': {
    date: '2027-01-01', docType: 'receipt', signal: 'Proved in Lean since', words: 4612,
    summary: 'In two dimensions, a number that needs only the order among four random events has its smallest value exactly at the flat diamond. The report gives a short proof and checks it with exact fractions. The fact about permutations behind it was known since 2019. The same statement is proved in our Lean library now.',
  },
  'forge:docs/research/2027-01-01_r8_order_plan.md': {
    date: '2027-01-01', docType: 'blueprint', signal: 'Eight dated changes', words: 6881,
    summary: 'Five questions, with limits written down before the main training: can networks recognise spacetime from order alone, tell curved from flat, estimate the dimension, be replaced by a short rule, and do so without using traces of our programs? Eight dated changes are listed with what each replaced.',
  },
  'forge:docs/research/2027-01-01_r8_order_stage1_pilot_receipt.md': {
    date: '2027-01-01', docType: 'receipt', signal: 'Six faults found', words: 3959,
    summary: 'A trial at one tenth of the size, to find mistakes while they are cheap. It found six. One of them: two programs that should build the same kind of fake built different ones, and every model could tell them apart. The scores in it are early ones and don’t count as results.',
  },
  'forge:docs/research/2027-01-01_r8_area_breakers_results.md': {
    date: '2027-01-01', docType: 'receipt', signal: '8 families · 0 of 5', words: 4188,
    summary: 'Eight families of lattice models in which entropy can outgrow the surface, and five controls in which it should not. Growth was seen in every family up to the largest size computed, for some models only in runs added afterwards. No control showed it. Finite sizes prove nothing beyond them.',
  },
  'forge:docs/research/2027-01-01_r8_area_search_results.md': {
    date: '2027-01-01', docType: 'receipt', signal: 'No largest value', words: 5404,
    summary: 'A search over models with an energy gap and couplings of up to three steps. Every search ran into the limit put on the couplings, so there is no largest value, only a curve for each limit and gap. At the smallest gap counted, the best models hold 21 times (2D) and 55 times (3D) the entropy of the simplest.',
  },
  'forge:docs/research/2027-01-01_r8_area_decay_results.md': {
    date: '2027-01-01', docType: 'receipt', signal: 'First plan: 0 of 4', words: 4706,
    summary: 'Does the information shared by two thick slabs fade with their distance? In the runs planned first, none of four free fields met the limits. With finer spacings, set after that, the two scalar fields did and the two fermion fields did not. In the control with a Fermi surface it did not fade.',
  },
  'forge:docs/research/2027-01-01_r8_area_plan.md': {
    date: '2027-01-01', docType: 'blueprint', signal: 'Amended the same day', words: 7471,
    summary: 'Questions, models, limits and checks for the lattice runs, with six dated changes of the same day and what each replaced. It also says why a lattice, which has one frame at rest, cannot be a counterexample to the theorem about spacetime.',
  },
  'forge:docs/research/2026-12-31_engine2_saturated_controller_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '1 of 5 systems', words: 2983,
    summary: 'In a model with coarse time steps no linear rule gets past a distance of 1, and a network of five neurons holds to 1.24. On the other four systems both kinds tie or differ by at most 3 percent. Ten certificates are proved without axioms; the search itself is not a proof.',
  },
  'forge:docs/research/2026-12-31_engine2_saturated_controller_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 2253,
    summary: 'Which five systems are tested, which linear rules the network has to beat, and what counts as a win. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_extra_assumptions_report.md': {
    date: '2026-12-31', docType: 'receipt', signal: '25 ideas, none passes', words: 5053,
    summary: 'Each idea gets the same five questions: one principle, new, a number without a knob, testable, not ruled out. None gets five times yes. Most fail because nothing fixes how large the effect is. Three give a number: one is excluded, two are out of reach.',
  },
  'forge:docs/research/2026-12-31_extra_assumptions_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 3467,
    summary: 'The five questions, what counts as a yes, and which published numbers are calculated again. Written down before the table was filled in.',
  },
  'forge:docs/research/2026-12-31_engine1_benchmark40_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '13 vs 9 of 20', words: 3282,
    summary: 'Twenty statements nobody had tried, sealed until the day. With lookup of definitions 13 were proved, without it 9. By the rule fixed beforehand that is undecided (p = 0.219). The 22 accepted proofs are in the repository.',
  },
  'forge:docs/research/2026-12-31_engine1_benchmark40_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 3601,
    summary: 'Which goals are practice and which stay sealed, how many tries each setup gets, and the rule for a winner. Written down before the seal was opened.',
  },
  'forge:docs/research/2026-12-31_engine3_round7_funnel_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '341 log rows', words: 1414,
    summary: 'A count of the log of round 7, with one example that a machine check refuted. Statements stopped by the first machine check were not logged, so their number is unknown.',
  },
  'forge:docs/research/2026-12-31_map6_layered_order_sums_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: 'Up to 24 points', words: 2512,
    summary: 'In a quantum sum over orders, the many layered ones should cancel if a spacetime is to come out. Exact sums up to 24 points for one strength of the coupling, and up to 23 for two others, show no cancellation beyond chance. A dip at 20 points was an accident. Nothing is shown for larger numbers.',
  },
  'forge:docs/research/2026-12-31_map6_layered_order_sums_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 2601,
    summary: 'Which sums are computed, the rule for judging whether they cancel, and seven checks that the run had to pass. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_map4b_single_order_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '40,960 events', words: 2148,
    summary: 'Two spacetimes with the same volume, one flat and one gently curved. Only the order of random events is known. With about 41,000 events a simple count names the right one in 95 of 100 cases. Stronger curvature needs far fewer, weaker curvature more than 131,072.',
  },
  'forge:docs/research/2026-12-31_map4b_single_order_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 2322,
    summary: 'Which spacetimes are compared, how the events are counted, and six checks that the run had to pass. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_assume3b_energy_leak_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '12 to 23 powers of ten', words: 2516,
    summary: 'For four kinds of matter the loss needed differs by 12 to 23 powers of ten, depending on when it begins. Nothing in the theory picks that moment. Some simple sources of loss are far too weak or have the wrong sign. Dark matter, neutrinos and very early losses stay open.',
  },
  'forge:docs/research/2026-12-31_assume3b_energy_leak_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 2214,
    summary: 'Which kinds of matter, starting times and published limits the table uses, and how it is checked. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_chip1_tt_um_yosys_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '11 of 11', words: 2513,
    summary: 'The tool could not show that the unchanged outermost part equals itself, so its verdicts there meant nothing. Now it can, for all 11 parts. Of 81 planted faults it can’t show 80 equal to the original. One ran out of time and counts as undecided. A simulation notices all 81.',
  },
  'forge:docs/research/2026-12-31_chip1_tt_um_plan.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 1398,
    summary: 'Why the test failed on an unchanged design, what would be changed, and which result would count as a repair. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_open5_four_missed_rtl_faults_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '81 of 81, one run', words: 2057,
    summary: 'A solver found an input that exposes each of the four faults missed on 28 December. One simulation run with 1,601 newer test cases caught all 81 planted faults, which says nothing about other faults. The second tool passed its self-check on 10 of 11 unchanged blocks and failed on the outer one, so no certificate was issued.',
  },
  'forge:docs/research/2026-12-31_gpu4_local_rtx5090_k6_and_n20_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '2^144 orders', words: 2894,
    summary: 'The number of these orders has 44 digits; the sum of their signs has 29. On the logarithmic scale that is 0.655, less than the 0.672 at 20 points, so the share no longer rises. Sums for all layer sizes up to 20 points are complete at 33 angles. Finite sizes prove nothing about the limit.',
  },
  'forge:docs/research/2026-12-31_gpu4_local_rtx5090_protocol.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 740,
    summary: 'Which sums were to be computed, which five known values the trial had to reproduce, and when it would have stopped. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_gpu7_magic_3q_5q_exact_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '24 of 24', words: 3356,
    summary: 'Matching upper and lower bounds in exact arithmetic, the lower one over all stabilizer states, up to 2,423,520 of them. Two Python programs agree, and no proof kernel was used. One further state stays open. Compared with three papers: a paper of 2024 lists three of the states, with the same decimals. Not claimed as new.',
  },
  'forge:docs/research/2026-12-30_gpu6_gw250114_disjoint_area_receipt.md': {
    date: '2026-12-30', docType: 'receipt', signal: '4.3 × spread', words: 4342,
    summary: 'The areas before and after the merger, compared over all pairs from the published lists. At the main start times the growth stays clear. At three later ones it is clear only if the uncertainty of the first area is left out. The lists assume general relativity. Computed, not proved.',
  },
  'forge:docs/research/2026-12-31_gpu2_local_rtx5090_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '0 of 36 wins', words: 2678,
    summary: 'In 36 comparisons the linear rule won 17, six were ties, and in eight neither got a certificate. In the last five the straight-line part of the network alone earned the same certificate. One-layer networks with up to 64 units; deeper ones were not tried.',
  },
  'forge:docs/research/2026-12-31_gpu2_local_rtx5090_protocol.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 804,
    summary: 'Which plants, conditions and network sizes were to be compared, and what the trial run had to show first. Written down before the run.',
  },
  'forge:docs/research/2026-12-31_gpu3_r6_counterexample_sweep_receipt.md': {
    date: '2026-12-31', docType: 'receipt', signal: '2 of 20 broken', words: 2252,
    summary: 'Before proofs were attempted, the planned statements of 20 modules were attacked with numbers. Two modules held a false one; Lean confirmed the counterexamples, and both were changed. For the others nothing was found, which is no evidence that they hold.',
  },
  'forge:docs/research/2026-12-31_gpu3_r6_pilot_prereg.md': {
    date: '2026-12-31', docType: 'blueprint', signal: 'Written before', words: 793,
    summary: 'What the search had to find, and what it had to leave alone, before its results were to count. Written down before the run.',
  },
  'forge:docs/research/2026-12-28_physproof_bench_wave3_and_strict_ood_forgesim_receipt.md': {
    date: '2026-12-28', docType: 'receipt', signal: 'AI benchmark · 16 of 20', words: 1707,
    summary: 'An AI solves 16 of 20 proof tasks after three rounds of repair (6, then 12, then 16). The extra checks catch 8 of 8 planted false proofs, plain Lean 1 of 8. On unseen tasks the learned rules bring no gain (1 of 12 before and after).',
  },
  'forge:docs/research/2026-12-28_empirical_and_metal_remeasurement_receipt.md': {
    date: '2026-12-28', docType: 'receipt', signal: 'Measured again · class C', words: 4854,
    summary: 'Five measurements repeated after the audit of 2026-12-26. Collider: 17 of 55 masses excluded for the tested coupling, no significant excess. Dark energy: the preference disappears if the nearby supernovae are off by about 0.044 magnitudes compared with the distant ones, in one direction. GW250114: without the uncertainty of the initial area (repeated with it on 30 December, in a report of its own). Hardware faults: of 81, simulation found 77; the other four were only flagged by a comparison tool. No certificate issued. Flavour physics: one of two methods passes, the report as a whole does not.',
  },
  'forge:docs/research/2026-12-23_physproof_bench_wave2_receipt.md': {
    date: '2026-12-23', docType: 'receipt', signal: 'Arena W2 · 10/10 Traps', words: 1217,
    summary: 'PhysProof-Bench Wave 2 receipt: operationalized Lean v4.37.0 pure-CIC_0 anti-propext primer (4->0 propext leaks, 47/47 dual-kernel closures), firewalled ForgeSIM X_evolve ablation (0% X_heldout leakage), 8 real non-permanent PhysProof Frontier obligations, live 2x2 duel (Claude Opus Primed 97.82 20/20 vs Gemini Neon XHigh Primed 93.48 19/20, +41.69 Anchor lift), 10/10 planted traps killed, and 230/230 guard mutants.',
  },
  'forge:docs/research/2026-12-22_physproof_bench_arena_receipt.md': {
    date: '2026-12-22', docType: 'receipt', signal: 'Arena · 7/7 Traps · 0 FG', words: 1009,
    summary: 'Expedition #4 Wave-1 receipt for PhysProof-Bench: live Colab U3 stock Lean v4.37.0 duel (Claude Opus 90.26 vs Gemini Neon XHigh 48.93 across 12 X_evolve/X_heldout targets), cross-family blind 3-mode audit, nanoda_lib + noetheron.wasm replay, and 7/7 planted fake-green traps killed.',
  },
  'forge:docs/research/forge_falsifier_receipt.md': {
    date: '2026-12-23', docType: 'receipt', signal: '5 Disproofs · 0 Shortcuts · 5 Kernels', words: 1620,
    summary: 'ForgeFalsifier autonomous GPU conjecture-breaker and pure-CIC_0 counterexample engine: 5 zero-shortcut binary Pos/BNat disproofs across 3 domains (Loewner X->X^2, d=15 Pal-Vertesi I_{3322}>1/4, Kirkwood-Dirac negativity, exact Z[2^(1/3)] Yoshida-4 instability, Werner-Holevo d=3 Renyi-5 43/10368>1/256), 5-kernel quorum (nanoda_lib + noetheron.wasm + stock Lean v4.37.0 + con-ron + con-leche) + RatFalsifier.lean + ForgeSIM pre-proving hook + 271/271 guard mutants.',
  },
  'forge:docs/research/live_closures_primitive_guard.md': {
    date: '2026-12-22', docType: 'receipt', signal: 'Guard · 126/126', words: 2479,
    summary: 'Table of all 126 published proof files checked for redefined arithmetic (nanoda_lib computes Nat.add and similar functions by name). The guard accepts every file; its first version wrongly rejected 92. Lists SHA-256, axiom count, both verdicts, and times.',
  },
  'forge:docs/research/lifted_closed_loop_theorems_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: '9 Theorems · 0 Axioms', words: 4035,
    summary: 'Nine kernel-checked safety theorems for five neural control loops (4D to 12D), for all time and every start in a stated region. nanoda_lib and Lean v4.37.0 accept all nine with 0 axioms. The plants are idealised models. Also corrects the 8D and 12D certificates of 2026-12-20.',
  },
  'forge:docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'W3 · 145 Mutants · 8/12 α', words: 888,
    summary: 'CRSI and SIM Wave 3 execution receipt: blind-audit distiller (90 catches), real-corpus frontier burndown (80 obligations, 12 perm sorrys protected), bidirectional SIM bridge, 8/12 live alpha-renamed parity, and 29.6 ms nanoda_lib CIC0 fast path.',
  },
  'forge:docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'U1 slean · 138 Mutants', words: 1501,
    summary: 'Live Colab U1 ForgeSIM bake-off (2/12 to 12/12 evolve, 1/12 to 8/12 held-out with rules written for those theorems, -80.95% Rule-9 probes, 0.00967 CU) plus RV64IM to AArch64 and x86_64 SystemSIM transfer at 17.65% churn and 138/138 mutants.',
  },
  'live:docs/research/2026-12-21_self_auditing_gpu_science_wave3_synthesis.md': {
    date: '2026-12-21', docType: 'research', signal: 'Wave 3 · KERNEL=1', words: 1290,
    summary: 'Synthesizes how 250M CERN Poisson LLR trials, 500k Kraft SAVI nulls, and 12D-20D Back-Substituting CROWN-BaB caught 3 textbook shortcuts live, closed kernel_authority: 0 -> 1 in pure CIC0 Lean v4.37.0, and shipped 1-click BREAK THE PHYSICS + Click-to-Drop trajectories in #lab/sweep.',
  },
  'forge:docs/research/2026-12-21_wave3_creative_lab_sweep_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'W3 · KERNEL=1 · 12/12', words: 920,
    summary: 'Wave 3 Creative-Intelligence #lab/sweep overnight execution receipt: U3 GPU Q4.11 CROWN-BaB export (12D/16D/20D, 249/249 leaves, 49.8x-70.1x vs IBP, 12/12 mutants), pure CIC0 Lean v4.37.0 Wave3UnstableCtrlCert compile, BREAK THE PHYSICS toggles, and live Cloudflare deploy.',
  },
  'forge:docs/research/2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: '3-Pool · REV #414', words: 657,
    summary: 'Live 3-pool Tri-Ultra GPU marathon receipt across Kerr BBH mergers, FP64 cosmology, 250M CERN Poisson LLR trials, 12D/16D/20D CROWN BaB, and 500k Kraft SAVI trials (397 frames, 20 canaries).',
  },
  'physproof:docs/research/2026-12-23_constructive_ym_fms_gribov_expedition.md': {
    date: '2026-12-23', docType: 'research', signal: 'DR-20261223-49DF · 4 Axioms Retired · #lab/ym', words: 1200,
    summary: 'Synthesis monograph for the DR-20261223-49DF Flagship Expedition: 4D Durhuus-Frohlich Wilson loop area law (PP-0254), FMS composite Higgs (PP-0255), 3D S^3 Singer-Gribov obstruction (PP-0256), 4 live axioms retired (67 -> 63), FP64 SU(2)/SU(3) lattice MC & 3D Gribov horizon discovery, pure-CIC_0 dual-Wasm certs, and lazy #lab/ym.',
  },
  'physproof:docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'con-ron · 142G Cliff · PP-0249..0251', words: 2899,
    summary: 'Single-lemma pinpoint of Lean 4 142 GiB RADCOM cliff (ST.Frob.abs_finite, 64.37m), Aeneas-verified Rust con-ron + 8.682 GiB NDJSON multi-kernel corroboration of WeakBSD (rc=0, 44.7x faster), and clean-room CC0-1.0 gems PP-0249..0251 + #125 Wasm.',
  },
  'physproof:docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'KERNEL_REPLAYED · rc=0', words: 2062,
    summary: 'Full 14,695/14,695 independent Lean v4.34.1 WeakBSD kernel replay & 100% stock leanchecker --fresh rc=0 (123.9m, 158.97 GiB HWM, 129,891 VMAs, [propext, Classical.choice, Quot.sound], Clay DefEq).',
  },
  'forge:docs/research/forge_prover_swarm_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'U1 L4 · 14/24 Stock', words: 2210,
    summary: 'Live Colab U1 NVIDIA L4 DeepSeek-Prover-V2-7B + shared slean repl swarm: 14/24 stock Lean v4.37.0 verified (6/14 pure CIC_0, 78.6x inner loop, 100% stock parity, 4/4 mutants killed, 2.73 CU).',
  },
  'forge:docs/research/pqc_superopt_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: 'U2 L4 · 21 PQC Kernels', words: 2034,
    summary: 'Constant-time PQC superoptimizer across ML-KEM, X25519 & Keccak-f[1600] (RV64IM/AArch64/x86_64): 140M GPU evals (0 mismatches), 21/21 Z3 unsat & 3,493-line stock Lean v4.37.0 SuperoptPQC.lean (5/5 mutants killed).',
  },
  'forge:docs/research/metal_smt_silicon_fuzz_receipt.md': {
    date: '2026-12-21', docType: 'receipt', signal: '2M LRAT · 81 RTL Mutants', words: 1894,
    summary: 'Ephemeral GCP U3 Spot 2,000,000-query metal-smt differential QF_ABV + 1.07M stage0-lrat-check replays (0 disagreements) & 81-mutant physproof_soc.v RTL/Yosys audit (~$0.027 free credits, 0 orphans).',
  },
  'forge:docs/research/2026-12-20_slean_v437_ab_benchmark_receipt.md': {
    date: '2026-12-20', docType: 'receipt', signal: 'ABBA · 14.7x / -97% VMA', words: 1993,
    summary: '12-part Colab EPYC ABBA benchmark of stock Lean v4.37.0 vs. vjeux/slean 1.7.0: 14.73x Mathlib import (-97% VMAs), 2.70x-2.84x system builds, 11.78x shared REPL (-83% RAM), 0-error leanchecker parity & 4/4 mutants killed.',
  },
  'system:docs/metal/BARE_METAL_FLIGHT_AND_QTEST_BBC_RECEIPT.md': {
    date: '2026-12-18', docType: 'receipt', signal: 'QEMU · 3-ISA', words: 1916,
    summary: 'Proves bare-metal 3-ISA QEMU flight for 4D CartPole & 6D Quadrotor plus 5-device headless QTest BBC across 1.31M commands.',
  },
  'forge:docs/research/overnight_cegis_lyapunov_receipt.md': {
    date: '2026-12-18', docType: 'receipt', signal: '84/84 Mutants', words: 1325,
    summary: 'Documents overnight sidecar 3-ISA CEGIS crypto (ChaCha20/Poly1305/P61) and U2 Acrobot/3-Qubit Toffoli Lyapunov proofs.',
  },
  'forge:docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md': {
    date: '2026-12-17', docType: 'receipt', signal: '18/18 Lean 0-Ax', words: 1333,
    summary: 'Lane 1 Phase 2 U2 receipt: 6D Quadrotor, 4D Symplectic Verlet, and 2-Qubit Lindblad Q4.11 CROWN (19,159 leaves, 6 .pcbm).',
  },
  'forge:docs/research/lane2_phase2_fp64_class_smelli_and_v437_receipt.md': {
    date: '2026-12-17', docType: 'receipt', signal: 'Strict FP64 · U1', words: 2958,
    summary: 'Lane 2 Phase 2 U1 receipt: strict-FP64 568-observable smelli + CLASS C4 charm-loop profiling and Lean v4.37.0 sandbox audit.',
  },
  'forge:docs/research/tri_ultra_gpu_swarm_clfcbf_sbi18d_receipt.md': {
    date: '2026-12-20', docType: 'receipt', signal: '3-Pool GPU · CIC₀', words: 1361,
    summary: 'Tri-Ultra 3-pool parallel GPU swarm receipt: 8D/12D Neural CLF-CBF + distributed α,β-CROWN (Lean v4.37.0 0-ax + mm0-c) and 18D Neural SBI + strict-FP64 SMEFT/Cosmology BOED.',
  },
  'system:docs/metal/X86_64_BBC_AND_U3_SCALE_RECEIPT.md': {
    date: '2026-12-17', docType: 'receipt', signal: '1M Fuzz · U3', words: 1652,
    summary: 'Lane 3 Phase 2 U3 receipt: 3-ISA x86_64 VMX (454 B .pcbm, 8/8 mutants), interleaved BBC Active L*, and 100k Z3 + 1M fuzzing.',
  },
  'system:docs/metal/AARCH64_AND_U3_FUZZ_RECEIPT.md': {
    date: '2026-12-17', docType: 'receipt', signal: 'AArch64 · U3', words: 962,
    summary: 'Dual-ISA AArch64 EL2 Stage-0 VCG + LRAT verification receipt paired with U3 metal-smt vs Z3 differential fuzzing.',
  },
  'forge:docs/research/lane1_cartpole4d_receipt.md': {
    date: '2026-12-17', docType: 'receipt', signal: '2,199 Aff4 Leaves', words: 928,
    summary: 'Lane 1 U2 receipt certifying nonlinear 4D CartPole Q4.11 polytope CROWN in Lean v4.36.0 and 242-instruction RV64IM .pcbm.',
  },
  'forge:docs/research/lane2_w2p2_fp64_receipt.md': {
    date: '2026-12-17', docType: 'receipt', signal: 'Strict FP64 · U1', words: 1888,
    summary: 'Lane 2 U1 receipt: 4-chain BlackJAX NUTS posteriors, differentiable IPM-BOED (Belle II Q5 #1), and pure-Init E4 certs.',
  },
  'forge:docs/research/W3_campaign_receipts.md': {
    date: '2026-12-14', docType: 'receipt', signal: 'Wave 3 · Colab', words: 1729,
    summary: 'Wave 3 Colab-first empirical campaign receipts covering C4+B4 cosmology, C2 benchmarks, and planted DESI DR2 mutant rejection.',
  },
  'forge:docs/research/W2_campaign_receipts.md': {
    date: '2026-12-14', docType: 'receipt', signal: 'Wave 2 · Colab', words: 1456,
    summary: 'Wave 2 Colab-first empirical execution receipts across C1 NIST, C5 QPU, C3a, and C3b open-data campaigns.',
  },
  'forge:docs/research/C3B_OPEN_ACCESS_AUDIT.md': {
    date: '2026-12-14', docType: 'receipt', signal: 'Primary Audit', words: 955,
    summary: 'Open-access primary-source audit of CMS-EXO-22-013 (arXiv:2503.20023) enforcing strict anti-bot compliance without CAPTCHA bypass.',
  },
  'forge:docs/research/G6_cosmology_tex_tables.md': {
    date: '2026-12-13', docType: 'receipt', signal: 'Gate G6 · TeX', words: 3833,
    summary: 'Read-only primary arXiv LaTeX parameter and zero-point extraction dossier grounding Wave 1 B4 and Wave 3 C4 cosmology checks.',
  },
  'forge:docs/research/G2_phase2_readiness_audit.md': {
    date: '2026-12-09', docType: 'receipt', signal: 'GO · 4/4 Gates', words: 2437,
    summary: 'Clears all four Gate G2-Phase2 prerequisites across Colab CLASS/smelli and RTX 5090 simulation-based inference under Class-C quarantine.',
  },
  'forge:docs/uv_sweep_verdict_card.md': {
    date: '2026-12-09', docType: 'receipt', signal: 'Pass · Blind Hold', words: 816,
    summary: 'Human Verdict Card #2 for UvZPrimeLeptoquark: passes technical gates across 4 cumulative trials and holds pending blind review.',
  },
  'forge:docs/mvw2_pilot_verdict_card.md': {
    date: '2026-12-08', docType: 'receipt', signal: 'Pass · Gate G1', words: 310,
    summary: 'Human Verdict Card #1 clearing Gate G1-MVW2 pilot with explicit boundary separating kernel Class-A vs. empirical Class-C rows.',
  },

  // --- Live Site Performance, Usability & Static Corpus Audits (6) ---
  'live:docs/audits/2026-12-30_cold_read_pp0502_pp0512_audit.md': {
    date: '2026-12-30', docType: 'audit', signal: 'PP-0502..0512', words: 16453,
    summary: 'Mechanically verified cold-read audit of public proof pages, diagrams, plain texts, chain entries, and journal cards for PP-0502 through PP-0512 at v0.19.144 against Lean sources (41 must-fix and 57 should-fix items, with v0.19.145 and v0.19.148 resolution status).',
  },
  'live:docs/audits/2026-12-21_helium_corpus_triage_digest.md': {
    date: '2026-12-22', docType: 'audit', signal: 'G5 · 286 Runs', words: 840,
    summary: 'CNL-20261221-1D2A Gate G5 calibrated 286-run off-board Static Helium corpus audit (101 cones, 41 4th-seat confirmed hits, 0/2 spot-check escapes).',
  },
  'live:docs/audits/2026-12-16_live_site_audit_v0_18_54.md': {
    date: '2026-12-16', docType: 'audit', signal: 'v0.18.54 → .59', words: 3248,
    summary: 'Full 4-wave production performance, reliability, and usability audit fixing O(1) session aggregation, lazy view splits, and 1280px layouts.',
  },
  'live:docs/audits/2026-12-07_live_site_re_audit.md': {
    date: '2026-12-07', docType: 'audit', signal: 'v0.14.1 → .2', words: 3893,
    summary: 'Live production re-audit verifying bare-metal Wasm cores, usability ergonomics, and tips.wasm rollover coverage across all tabs.',
  },
  'live:docs/audits/2026-12-07_live_site_audit.md': {
    date: '2026-12-07', docType: 'audit', signal: 'v0.13.10 → .11', words: 4046,
    summary: 'Cloudflare Worker, DO SQLite, and R2 forever-telemetry audit across 13,745 live RUM events and 98 production sessions.',
  },
  'live:docs/audits/2026-12-05_performance_audit.md': {
    date: '2026-12-05', docType: 'audit', signal: 'Chrome CDP', words: 3280,
    summary: 'Headless Chrome V8 CPU, Blink layout invalidation, and Cloudflare Edge cold-boot trace profiling v0.12.5 under 240Hz load.',
  },

  // --- Historical Archive Notes & Repo Indexes (6) ---
  'physproof:docs/blueprints/2026-12-05_physproof_monorepo_migration_plan.md': {
    date: '2026-12-05', docType: 'archive', signal: 'Superseded', words: 1293,
    summary: 'Archived 4-in-1 monorepo consolidation proposal preserved for provenance after the 2026-12-06 multi-repo cohesion split.',
  },
  'physproof:docs/blueprints/2026-11-29_physproof_v2_rebuild_strategy.md': {
    date: '2026-11-29', docType: 'archive', signal: 'Superseded', words: 1319,
    summary: 'Earliest Astro/Cloudflare Pages v2 monograph strategy preserved for provenance after pivoting to bare-metal Rust Wasm physproof-live.',
  },
  'physproof:docs/README.md': {
    date: '2027-01-01', living: true, docType: 'archive', signal: 'Repo Index', words: 2161,
    summary: 'Master directory index of all Executive Council decisions, Deep Research dossiers, and blueprints inside mischa-thisness/PhysProof.',
  },
  'physproof:docs/GUIDE.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Guide', words: 7049,
    summary: 'Explains why the library exists, what its grades and checks mean, and how to use it as a dependency.',
  },
  'physproof:docs/ATLAS.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Atlas', words: 5777,
    summary: 'Lists what the kernel refuted, the landmark theorems, the axiom ledger and the directory map of the library.',
  },
  'physproof:docs/REFUTE.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Open Challenge', words: 304,
    summary: 'Says what counts as a refutation of a PhysProof claim, which claims are easiest to attack, and where to send one.',
  },
  'physproof:docs/CLAIMS.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Graded Claims', words: 206,
    summary: 'Says what kind of evidence stands behind each strong word in the PhysProof documents.',
  },
  'system:docs/CLAIMS.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Graded Claims', words: 204,
    summary: 'Says what kind of evidence stands behind each strong word in the physproof-system documents.',
  },
  'live:docs/CLAIMS.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Graded Claims', words: 206,
    summary: 'Says what kind of evidence stands behind each strong word in the physproof-live documents.',
  },
  'forge:docs/CLAIMS.md': {
    date: '2026-12-24', living: true, docType: 'trust', signal: 'Graded Claims', words: 206,
    summary: 'Says what kind of evidence stands behind each strong word in the physproof-forge documents.',
  },
  'system:docs/ROADMAP.md': {
    date: '2026-12-22', living: true, docType: 'blueprint', signal: 'Roadmap · 8 Steps', words: 1223,
    summary: 'Eight ordered steps for physproof-system, from closing the differences to the official Sail RISC-V model to refining that model. Each step has a check that can fail.',
  },
  'system:docs/README.md': {
    date: '2026-12-19', living: true, docType: 'archive', signal: 'Repo Index', words: 475,
    summary: 'Directory index of hardware, ISA, microkernel, silicon, and consolidated metal/ docs inside mischa-thisness/physproof-system.',
  },
  'live:docs/README.md': {
    date: '2026-12-19', living: true, docType: 'archive', signal: 'Repo Index', words: 521,
    summary: 'Directory index of OLED UI specs, bare-metal Wasm/WebGPU benchmarks, and production audits inside mischa-thisness/physproof-live.',
  },
  'live:docs/papers/two-programs-kept-apart.md': {
    date: '2026-12-31', docType: 'research', signal: 'PREPRINT · ZENODO DOI', words: 753,
    summary: 'Archived CC BY 4.0 preprint (Zenodo 10.5281/zenodo.25858984) proving two-program noninterference and liveness in Lean 4 down to a 762-line RISC-V Verilog text under Lean-defined semantics.',
    paper: {
      pdf: '/papers/two-programs-kept-apart.pdf',
      zip: '/papers/two-programs-kept-apart.zip',
      doi: '10.5281/zenodo.25858984',
      doiUrl: 'https://doi.org/10.5281/zenodo.25858984',
      conceptDoi: '10.5281/zenodo.25858983',
      license: 'CC BY 4.0',
    },
  },
  'live:docs/papers/library-audit.md': {
    date: '2027-01-01', docType: 'research', signal: 'PREPRINT · ZENODO DOI', words: 637,
    summary: 'Archived CC BY 4.0 preprint (Zenodo 10.5281/zenodo.25883744): AI readers recorded 338 places where a text about a headline theorem did not fit its Lean statement. A second AI system checked a sample, no person has.',
    paper: {
      pdf: '/papers/library-audit-paper.pdf',
      zip: '/papers/library-audit-paper.zip',
      doi: '10.5281/zenodo.25883744',
      doiUrl: 'https://doi.org/10.5281/zenodo.25883744',
      conceptDoi: '10.5281/zenodo.25883743',
      license: 'CC BY 4.0',
    },
  },
  'live:docs/papers/dark-energy-counting-noise.md': {
    date: '2026-12-31', docType: 'research', signal: 'PREPRINT · ZENODO DOI', words: 824,
    summary: 'Archived CC BY 4.0 preprint (Zenodo 10.5281/zenodo.25858954) testing Everpresent Lambda Model 1 counting noise against DESI DR2 BAO and three supernova samples via tempered SMC.',
    paper: {
      pdf: '/papers/dark-energy.pdf',
      zip: '/papers/dark-energy.zip',
      doi: '10.5281/zenodo.25858954',
      doiUrl: 'https://doi.org/10.5281/zenodo.25858954',
      conceptDoi: '10.5281/zenodo.25858953',
      license: 'CC BY 4.0',
    },
  },
  'forge:docs/README.md': {
    date: '2026-12-19', living: true, docType: 'archive', signal: 'Repo Index', words: 772,
    summary: 'Directory index of Wave 2/3 discovery dossiers, Tri-Ultra blueprints, and campaign receipts inside mischa-thisness/physproof-forge.',
  },
});

export const PANEL_DOCS = {
  papers: {
    title: 'PAPERS & PREPRINTS',
    subtitle: 'Archived preprints with permanent Zenodo DOIs, PDFs, reproducible data and code packages, and explicit scope limits.',
    groups: [
      {
        label: 'PAPERS & PREPRINTS',
        items: [
          { kind: 'PAPER', tag: '10.5281/zenodo.25858984', title: 'Two programs kept apart, proved down to the processor\'s Verilog text', repo: 'live', path: 'docs/papers/two-programs-kept-apart.md' },
          { kind: 'PAPER', tag: '10.5281/zenodo.25883744', title: 'What a proof checker does not check: an audit of our own Lean library', repo: 'live', path: 'docs/papers/library-audit.md' },
          { kind: 'PAPER', tag: '10.5281/zenodo.25858954', title: 'Is dark energy nothing but counting noise? A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae', repo: 'live', path: 'docs/papers/dark-energy-counting-noise.md' },
        ],
      },
    ],
  },
  index: {
    title: 'PHYSPROOF RESEARCH & COUNCIL ARCHIVE',
    subtitle: 'Preprints, Executive Council decisions, primary-source Deep Research dossiers, blueprints & 4-repo TRUST.md contracts.',
    groups: [
      {
        label: 'PAPERS & PREPRINTS',
        items: [
          { kind: 'PAPER', tag: '10.5281/zenodo.25858984', title: 'Two programs kept apart, proved down to the processor\'s Verilog text', repo: 'live', path: 'docs/papers/two-programs-kept-apart.md' },
          { kind: 'PAPER', tag: '10.5281/zenodo.25883744', title: 'What a proof checker does not check: an audit of our own Lean library', repo: 'live', path: 'docs/papers/library-audit.md' },
          { kind: 'PAPER', tag: '10.5281/zenodo.25858954', title: 'Is dark energy nothing but counting noise? A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae', repo: 'live', path: 'docs/papers/dark-energy-counting-noise.md' },
        ],
      },
      {
        label: '4-REPO TRUST-SCHEMA-v1 CONTRACTS',
        items: [...TRUST_CONTRACTS],
      },
      {
        label: 'EXECUTIVE COUNCIL DECISIONS',
        items: [
          { kind: 'CNL', tag: 'CNL-20261227-67FF', title: 'Unbundled Vacuity Purge & Anti-Laundering Pilot Before Deletion-Only Placeholder Removal & Premise-Deletion-Gated Obstruction/Falsifier Roadmap (6/8 Defer)', repo: 'physproof', path: 'docs/council/CNL-20261227-67FF_physproof_unification_falsification_roadmap.md' },
          { kind: 'CNL', tag: 'CNL-20261227-2F80', title: 'Discrete Quantum-Information Continuum Strategy: Gate-First Coupling Controls, 0-CU 3D BCC QCA LIV Guard, Zero-Legacy-Edit CC0 Leaves & Atomic Envariance/Omnibus Disclosures (9/9 Unanimous)', repo: 'physproof', path: 'docs/council/CNL-20261227-2F80_discrete_qi_continuum_strategy.md' },
          { kind: 'CNL', tag: 'CNL-20261223-3E70', title: 'Quantum Gravity Reconciliation Governance: Unbundle Post-Fleet Vacuity Purge (PR 1: 6 Stubs) From Tripartite A-M-B Classical-Mediator BMV & CP-Generator OSSWD Prototypes (PR 2)', repo: 'physproof', path: 'docs/council/CNL-20261223-3E70_quantum_gravity_reconciliation_two_pr_pivot.md' },
          { kind: 'CNL', tag: 'CNL-20261223-CA91', title: 'GUT-PCI 4-Repo Reconciliation Charter: Time-Boxed W0-W5 Pivot, FiniteGNSBridge Leaf Isolation, Cycle-Free BennettReversibility & Exact-Meta CC0 Cone Firewall', repo: 'physproof', path: 'docs/council/CNL-20261223-CA91_gut_pci_4repo_reconciliation_charter.md' },
          { kind: 'CNL', tag: 'CNL-20261220-BEA0', title: 'Execute 4-Repo OpenAI WeakBSD / Family 386 Synthesis Wave Behind Gate-0 Soundness, VMA Sharding & Detached Replay', repo: 'physproof', path: 'docs/council/CNL-20261220-BEA0_bsd_family386_synthesis.md' },
          { kind: 'CNL', tag: 'CNL-20261220-3702', title: 'Noetheron & Autophysis Execution Architecture: Two-Step Path C Narrow-Waist .bdag/.edag Strangler-Fig IR', repo: 'physproof', path: 'docs/council/CNL-20261220-3702_noetheron_autophysis_execution_strategy.md' },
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
          { kind: 'DR', tag: 'DR-20270102-69D6', title: 'AI-Native Proof-Quality & Physical-Reality Verification Engine for Lean 4 Physics (15/15 Serious Model Failures Covered Across 5 Staged Pre/Post-Proof Pillars · 82 Primary Sources, Grade B · 81%)', repo: 'physproof', path: 'docs/research/DR-20270102-69D6_ai_physical_proof_quality_engine.md' },
          { kind: 'DR', tag: 'DR-20270102-9330', title: 'Closing Pollack\'s Gap in PhysProof: A 4-Layer Semantic-Alignment Architecture (338-Finding Replay, Offline MetaM Exports, 5-Axis ScopeVector, Blind Back-Translation & +0 B Provenance UI · 79 Primary Sources, Grade B · 78%)', repo: 'physproof', path: 'docs/research/DR-20270102-9330_pollack_gap_semantic_alignment_architecture.md' },
          { kind: 'DR', tag: 'DR-20270101-6AF8', title: 'Sixty Short Texts From PhysProof Checked Against the Exact Proofs — Checked by Gemini Carbon High (58/60 Pre-Explanation & 59/60 Post-Explanation Agreement · No Human Check · Not Peer Review)', repo: 'physproof', path: 'docs/research/DR-20270101-6AF8_sixty_texts_checked_by_gemini.md' },
          { kind: 'DR', tag: 'DR-20261227-BF3D', title: 'Minimal Informational & Computational Constraints for Emergent QFT, Gravity & Empirical Falsification Windows (2026-2035) (170 Works, Grade C · 48%)', repo: 'physproof', path: 'docs/research/DR-20261227-BF3D_minimal_info_comp_constraints_qft_gravity.md' },
          { kind: 'DR', tag: 'DR-20261227-62D9', title: 'Locally Finite Quantum-Information Networks and Continuum Limits: 4D Lorentz Symmetry, Chiral Gauge Fields, Definite Records, Light-Speed Dispersion & 21-Module PhysProof Audit (118 Sources, Grade D Ceiling)', repo: 'physproof', path: 'docs/research/DR-20261227-62D9_discrete_quantum_networks_continuum_limits.md' },
          { kind: 'DR', tag: 'DR-20261225-A8D6', title: 'Next-Gen 3D Ray-Traced Live Graph & Observatory Architecture (113 Primary Sources, 79 Audited Claims)', repo: 'live', path: 'docs/research/DR-20261225-A8D6_3d_ray_traced_live_graph_observatory.md' },
          { kind: 'DR', tag: 'DR-20261225-82A6', title: 'PhysProof Exhibits v2: 13 Curated Interactive AMOLED Exhibits, Topology D Architecture, Pure-CIC_0 Companion Closures & 9-Pillar GUT-PCI Pedagogy (104 Primary Sources)', repo: 'physproof', path: 'docs/research/DR-20261225-82A6_physproof_interactive_exhibits_v2.md' },
          { kind: 'DR', tag: 'YM · PP-0254..0256', title: 'Constructive 4D Yang-Mills Area Law, Gauge-Invariant FMS Higgs, 3D Singer-Gribov Obstruction & Pure-CIC_0 Dual-Wasm Certificates (DR-20261223-49DF)', repo: 'physproof', path: 'docs/research/2026-12-23_constructive_ym_fms_gribov_expedition.md' },
          { kind: 'DR', tag: 'DR-20261223-49DF', title: 'PhysProof 12-Hour Flagship Expedition: 4-Repo Epistemic Audit & Primary Literature Synthesis (97/100)', repo: 'physproof', path: 'docs/research/DR-20261223-49DF_physproof_12h_flagship_expedition.md' },
          { kind: 'DR', tag: 'DR-20261223-9700', title: 'Reconciling GR & QM (Dec 2026): Semiclassical/Type-II Consensus Core, UV Completion Obstructions, Oppenheim CQ vs. BMV Falsifiers & PhysProof Lean v4.37.0 Architecture', repo: 'physproof', path: 'docs/research/DR-20261223-9700_reconciling_quantum_gravity_physproof_architecture.md' },
          { kind: 'DR', tag: 'DR-20261223-4978', title: 'GUT-PCI End-to-End 4-Repo & Primary-Literature Reconciliation Blueprint (Taxonomy, Simplex, Gate-20 Transitive CC0 Firewall & AF-4/G5 Zero-Fiat Repairs)', repo: 'physproof', path: 'docs/research/DR-20261223-4978_gut_pci_4repo_reconciliation_blueprint.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5 CIC_0', title: 'ForgeFalsifier Receipt: 5 Zero-Shortcut Pure-CIC_0 Conjecture Disproofs (Loewner, d=15 I3322, Kirkwood-Dirac, Z[2^(1/3)] Yoshida-4, Werner-Holevo Renyi-5), 5-Kernel Quorum & ForgeSIM Hook', repo: 'forge', path: 'docs/research/forge_falsifier_receipt.md' },
          { kind: 'AUDIT', tag: 'LIFTED LOOPS', title: 'Receipt: Kernel-Checked Safety Theorems for Five Closed Loops (4D to 12D), the Redefined-Arithmetic Guard & Corrections to the 2026-12-20 8D/12D Certificates', repo: 'forge', path: 'docs/research/lifted_closed_loop_theorems_receipt.md' },
          { kind: 'AUDIT', tag: 'PRIMITIVE GUARD', title: 'The Primitive Guard on All 126 Published Proof Files: Checked for Redefined Arithmetic, 126/126 Accepted', repo: 'forge', path: 'docs/research/live_closures_primitive_guard.md' },
          { kind: 'AUDIT', tag: 'W3 CRSI · 145', title: 'CRSI + SIM Wave 3 Receipt: Audit Distiller (90 Catches), Real-Corpus Frontier (80 Obligations), SystemSIM-ForgeSIM Bridge, 8/12 Live α-Blind Parity & 29.6 ms nanoda_lib CIC_0 Fast Path', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md' },
          { kind: 'DR', tag: 'CRSI · SIM v1', title: 'Continual RSI, Problem-Indexed Self-Improvement Memory (arXiv:2611.18856v2) & Constitutional Neon Model-Floor Enforcement Across the PhysProof Stack', repo: 'physproof', path: 'docs/research/2026-12-21_arxiv_2611_18856_crsi_sim_physproof_synthesis.md' },
          { kind: 'AUDIT', tag: 'U1 CRSI', title: 'CRSI + SIM Wave 2 Empirical Receipt: Live Colab U1 ForgeSIM Bake-Off (12/12 Evolve, 8/12 Blind, -80.95% Rule-9 Probes), 138/138 Mutants & Cross-ISA SystemSIM Transfer', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md' },
          { kind: 'DR', tag: 'SWEEP · W3', title: 'Self-Auditing GPU Science: How 250M LHC Trials, 500k Kraft Nulls, and 12D-20D CROWN-BaB Caught 3 Textbook Shortcuts Live', repo: 'live', path: 'docs/research/2026-12-21_self_auditing_gpu_science_wave3_synthesis.md' },
          { kind: 'AUDIT', tag: 'W3 · KERNEL=1', title: 'Wave 3 Creative-Intelligence #lab/sweep Overnight Receipt: 12D/16D/20D Q4.11 CROWN-BaB -> Lean v4.37.0 KernelReplay (kernel_authority = 1), BREAK THE PHYSICS Toggles & Click-to-Drop Trajectories', repo: 'forge', path: 'docs/research/2026-12-21_wave3_creative_lab_sweep_receipt.md' },
          { kind: 'AUDIT', tag: 'SWEEP · REV 414', title: 'Live #lab/sweep 3-Pool Tri-Ultra GPU Observatory Marathon Receipt (Waves 1 & 2: Kerr, FP64 Cosmology, 250M CERN LEE, 20D CROWN, 500k Kraft SAVI)', repo: 'forge', path: 'docs/research/2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md' },
          { kind: 'AUDIT', tag: 'W3 · con-ron', title: 'CNL-20261220-BEA0 Wave 3 Receipt: 1-Lemma Pinpoint of Lean 4 142 GiB RADCOM Cliff (ST.Frob.abs_finite), Rust con-ron + 8.682 GiB NDJSON Corroboration of WeakBSD & Clean-Room Gems (PP-0249..PP-0251)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md' },
          { kind: 'AUDIT', tag: 'KERNEL_REPLAYED', title: 'CNL-20261220-BEA0 Wave 2 Receipt: Full 14,695/14,695 OpenAI WeakBSD Replay & Stock Lean v4.34.1 leanchecker --fresh PASS (123.9m, 158.97 GiB HWM, 129,891 VMAs)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md' },
          { kind: 'DR', tag: 'DR-20261221-F596', title: 'Bridging Kolmogorov Complexity & Transformers (arXiv:2509.22445v3) in PhysProof GUT-PCI: Five Kernel Repairs, Witten-CLPW / Landauer / SAVI Bridges & PP-0241..PP-0246 Blueprint', repo: 'physproof', path: 'docs/research/DR-20261221-F596_arxiv_2509_22445_kolmogorov_transformers_gut_pci.md' },
          { kind: 'DR', tag: 'DR-20261220-6205', title: 'Forensic Primary-Source Audit of OpenAI WeakBSD (Family 386, 896-Page LaTeX & 14,694-Module Lean 4.34.1), Cross-Stack Soundness & Clean-Room PhysProof Synthesis', repo: 'physproof', path: 'docs/research/DR-20261220-6205_openai_bsd_family386_audit_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Prover-Independent Pure CIC_0, Alternative Verifiers & Formal Epistemologies for PhysProof', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261219-E82E', title: 'Noetheron: A Substrate-Reflexive Computational Physics & Information Language for Unified Evidence & Active Discovery', repo: 'physproof', path: 'docs/research/DR-20261219-E82E_noetheron_autophysis_unified_physics_language.md' },
          { kind: 'DR', tag: 'DR-20261217-39F1', title: 'Beyond Lean 4: The Strata Architecture for Verified Micro-Kernels, Zero-Header Systems Code & Hermetic Wasm64 Tactics', repo: 'physproof', path: 'docs/research/DR-20261217-39F1_robust_lean_alternative_microkernel.md' },
          { kind: 'DR', tag: 'DR-20261217-28F2', title: 'Tri-Ultra (3× Ultra-20x + RTX 5090 + Apple Silicon) Surplus Compute, PT Protopia Coordination, PhysProof Stack & Verified Metal Synthesis', repo: 'forge', path: 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md' },
          { kind: 'AUDIT', tag: 'SWARM · 3-POOL', title: 'Tri-Ultra 3-Pool Parallel GPU Swarm Receipt: 8D/12D Neural CLF–CBF + α,β-CROWN (0-Ax Lean v4.37.0 + mm0-c) & 18D Neural SBI + Strict-FP64 BOED', repo: 'forge', path: 'docs/research/tri_ultra_gpu_swarm_clfcbf_sbi18d_receipt.md' },
          { kind: 'AUDIT', tag: 'QEMU · FLIGHT+BBC', title: 'Bare-Metal 3-ISA QEMU Flight (4D CartPole & 6D Quadrotor V->0) & 5-Device Headless QEMU QTest BBC Receipt (1.31M Cmds, 7,389 DMA)', repo: 'system', path: 'docs/metal/BARE_METAL_FLIGHT_AND_QTEST_BBC_RECEIPT.md' },
          { kind: 'AUDIT', tag: 'CEGIS · LYAPUNOV', title: 'Overnight --execute Sidecar, 3-ISA CEGIS Crypto (ChaCha20/Poly1305/P61) & U2 Acrobot/3-Qubit Toffoli Lyapunov Receipt (84/84 Mutants)', repo: 'forge', path: 'docs/research/overnight_cegis_lyapunov_receipt.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U2', title: 'Lane 1 Phase 2 Receipt: 6D Planar Quadrotor, 4D Symplectic Verlet & 2-Qubit Lindblad Q4.11 CROWN (19,159 AffN Leaves, 6 Dual-ISA .pcbm, 18/18 Lean 0-Ax)', repo: 'forge', path: 'docs/research/lane1_phase2_6d_symplectic_quantum_receipt.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U1', title: 'Lane 2 Phase 2 Receipt: Strict-FP64 568-Obs smelli + CLASS C4 Charm-Loop Profiling (Delta N_eff<=0.2973) & PhysProof v4.37.0 Sandbox Audit', repo: 'forge', path: 'docs/research/lane2_phase2_fp64_class_smelli_and_v437_receipt.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U3', title: 'Lane 3 Phase 2 Receipt: 3-ISA x86_64 VMX (454 B .pcbm, 8/8 Mutants), Interleaved BBC Active L* (4/4 Mutants) & 100k Z3 + 1M 3-ISA Fuzzing', repo: 'system', path: 'docs/metal/X86_64_BBC_AND_U3_SCALE_RECEIPT.md' },
          { kind: 'AUDIT', tag: 'AARCH64 · U3', title: 'Dual-ISA AArch64 (EL2) & U3 metal-smt Differential Fuzzing Receipt', repo: 'system', path: 'docs/metal/AARCH64_AND_U3_FUZZ_RECEIPT.md' },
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
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Round 6 Technical Plan — Verified Engineering Blueprint for Open Chain Steps (B6, B9, L07, L10 / J04, L18)', repo: 'live', path: 'docs/blueprints/2026-12-30_chain_round6_technical_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Four-Wave Unbundled Vacuity Purge, Public Score/Retirement Anti-Laundering, Deletion-Only Placeholder Burn-Down & Premise-Deletion-Gated Falsifier Plan (CNL-20261227-67FF)', repo: 'physproof', path: 'docs/blueprints/2026-12-27_physproof_unification_falsification_implementation_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Gate-First CC0-1.0 Discrete-Continuum Regime Separation, Mechanical Coupling Controls & 0-CU QCA LIV Calibration Plan (CNL-20261227-2F80)', repo: 'physproof', path: 'docs/blueprints/2026-12-27_discrete_qi_gate_first_implementation_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Unified 5-Wave Master Action Plan: Noetheron, Autophysis & Prover-Independent Epistemology', repo: 'physproof', path: 'docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_master_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /goal & /swarm Launch Prompt: Noetheron, Autophysis & Prover-Independent Epistemology', repo: 'physproof', path: 'docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_launch_prompt.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Tri-Ultra Discovery, Fleet Arbiter & Verified Metal Stage-0 VCG+LRAT0 Master Implementation Plan', repo: 'forge', path: 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Corpus-Wide Module & Dossier v3 Upgrade, 9-Pillar GUT-PCI Unification, TauCeti Upstream & 54-Cone Master Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-16_corpus_dossier_v3_gut_pci_master_plan.md' },
          { kind: 'SPEC', tag: 'ROADMAP', title: 'physproof-system Roadmap: 8 Steps from the Sail ISA Model to Proved Machine Code & Hardware', repo: 'system', path: 'docs/ROADMAP.md' },
          { kind: 'SPEC', tag: 'METAL SPEC', title: 'Verified Metal — Deep Architectural Specification (PCBM Total Bounded State Machines)', repo: 'system', path: 'docs/metal/ARCHITECTURE.md' },
          { kind: 'SPEC', tag: 'HARDWARE', title: 'Top 90% Global Hardware Target Matrix (x86_64, AArch64, RV64GC & SmartNIC Silicon)', repo: 'system', path: 'docs/metal/HARDWARE_90PCT.md' },
          { kind: 'SPEC', tag: 'SMT PLAN', title: 'Custom QF_ABV SMT Solver (metal-smt) & #![no_std] LRAT Engineering Plan', repo: 'system', path: 'docs/metal/SMT_SOLVER_PLAN.md' },
          { kind: 'SPEC', tag: 'TRACE2FSM', title: 'Automated Hypervisor Trace Learning (Trace2FSM) & .hcd Hardware Contract Plan', repo: 'system', path: 'docs/metal/TRACE2FSM_PLAN.md' },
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
          { kind: 'SPEC', tag: 'GUIDE', title: 'PhysProof Guide: Why It Exists, How Its Checks Work, What It Covers', repo: 'physproof', path: 'docs/GUIDE.md' },
          { kind: 'SPEC', tag: 'ATLAS', title: 'PhysProof Atlas: Refutations, Landmark Theorems, Axioms and Directory Map', repo: 'physproof', path: 'docs/ATLAS.md' },
          { kind: 'SPEC', tag: 'REFUTE', title: 'Refute Me: How to Challenge a Claim', repo: 'physproof', path: 'docs/REFUTE.md' },
          { kind: 'SPEC', tag: 'CLAIMS', title: 'Graded Claims of PhysProof', repo: 'physproof', path: 'docs/CLAIMS.md' },
          { kind: 'SPEC', tag: 'CLAIMS', title: 'Graded Claims of physproof-system', repo: 'system', path: 'docs/CLAIMS.md' },
          { kind: 'SPEC', tag: 'CLAIMS', title: 'Graded Claims of physproof-live', repo: 'live', path: 'docs/CLAIMS.md' },
          { kind: 'SPEC', tag: 'CLAIMS', title: 'Graded Claims of physproof-forge', repo: 'forge', path: 'docs/CLAIMS.md' },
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
          { kind: 'CNL', tag: 'CNL-20261227-67FF', title: 'Unbundled Vacuity Purge, Public Score/Retirement Anti-Laundering & Premise-Deletion-Gated Obstruction/Falsifier Roadmap', repo: 'physproof', path: 'docs/council/CNL-20261227-67FF_physproof_unification_falsification_roadmap.md' },
          { kind: 'DR', tag: 'DR-20261227-BF3D', title: 'Minimal Informational & Computational Constraints for Emergent QFT, Gravity & Empirical Falsification Windows (2026-2035)', repo: 'physproof', path: 'docs/research/DR-20261227-BF3D_minimal_info_comp_constraints_qft_gravity.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Four-Wave Unbundled Vacuity Purge, Score Anti-Laundering & Premise-Deletion-Gated Falsifier Implementation Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-27_physproof_unification_falsification_implementation_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261227-2F80', title: 'Discrete QI Continuum Strategy: Gate-First Mechanical Coupling Controls, 0-CU BCC LIV Guard & Clean-Room CC0-1.0 Leaves', repo: 'physproof', path: 'docs/council/CNL-20261227-2F80_discrete_qi_continuum_strategy.md' },
          { kind: 'DR', tag: 'DR-20261227-62D9', title: 'Locally Finite Quantum-Information Networks & Continuum Limits: 21-Module PhysProof Audit & D1-D5 Obstruction Map', repo: 'physproof', path: 'docs/research/DR-20261227-62D9_discrete_quantum_networks_continuum_limits.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Gate-First CC0-1.0 Discrete-Continuum Regime Separation & Mechanical Coupling Controls Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-27_discrete_qi_gate_first_implementation_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261223-3E70', title: 'Quantum Gravity Reconciliation Governance: Post-Fleet 6-Stub Vacuity Purge & Tripartite A-M-B Mediator Prototype Gate', repo: 'physproof', path: 'docs/council/CNL-20261223-3E70_quantum_gravity_reconciliation_two_pr_pivot.md' },
          { kind: 'DR', tag: 'DR-20261223-9700', title: 'Reconciling GR & QM (Dec 2026): Physics Frontier & PhysProof Lean v4.37.0 Architecture (134 Sources, 91 Audited Claims)', repo: 'physproof', path: 'docs/research/DR-20261223-9700_reconciling_quantum_gravity_physproof_architecture.md' },
          { kind: 'CNL', tag: 'CNL-20261223-CA91', title: 'GUT-PCI 4-Repo Reconciliation Charter: Exact-Meta CC0 Cone Firewall, FiniteGNSBridge Leaf Isolation & Cycle-Free BennettReversibility', repo: 'physproof', path: 'docs/council/CNL-20261223-CA91_gut_pci_4repo_reconciliation_charter.md' },
          { kind: 'DR', tag: 'DR-20261223-4978', title: 'GUT-PCI End-to-End 4-Repo & Primary-Literature Reconciliation Blueprint (114 Primary Sources, 70 Audited Claims)', repo: 'physproof', path: 'docs/research/DR-20261223-4978_gut_pci_4repo_reconciliation_blueprint.md' },
          { kind: 'DR', tag: 'DR-20261221-F596', title: 'Bridging Kolmogorov Complexity & Transformers (arXiv:2509.22445v3) in PhysProof GUT-PCI (PP-0241..PP-0246)', repo: 'physproof', path: 'docs/research/DR-20261221-F596_arxiv_2509_22445_kolmogorov_transformers_gut_pci.md' },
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
          { kind: 'DR', tag: 'DR-20270102-69D6', title: 'AI-Native Proof-Quality & Physical-Reality Verification Engine for Lean 4 Physics (15/15 Serious Model Failures Covered Across 5 Staged Pre/Post-Proof Pillars · 82 Primary Sources, Grade B · 81%)', repo: 'physproof', path: 'docs/research/DR-20270102-69D6_ai_physical_proof_quality_engine.md' },
          { kind: 'DR', tag: 'DR-20270102-9330', title: 'Closing Pollack\'s Gap in PhysProof: A 4-Layer Semantic-Alignment Architecture (338-Finding Replay, Offline MetaM Exports, 5-Axis ScopeVector, Blind Back-Translation & +0 B Provenance UI · 79 Primary Sources, Grade B · 78%)', repo: 'physproof', path: 'docs/research/DR-20270102-9330_pollack_gap_semantic_alignment_architecture.md' },
          { kind: 'DR', tag: 'DR-20270101-6AF8', title: 'Sixty Short Texts From PhysProof Checked Against the Exact Proofs — Checked by Gemini Carbon High (58/60 Pre-Explanation & 59/60 Post-Explanation Agreement · No Human Check · Not Peer Review)', repo: 'physproof', path: 'docs/research/DR-20270101-6AF8_sixty_texts_checked_by_gemini.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Round 6 Technical Plan — Verified Engineering Blueprint for Open Chain Steps (B6, B9, L07, L10 / J04, L18)', repo: 'live', path: 'docs/blueprints/2026-12-30_chain_round6_technical_plan.md' },
          { kind: 'AUDIT', tag: 'PP-0502..0512', title: 'Verified Cold-Read Audit of Public Pages PP-0502 to PP-0512 (41 Must-Fix, 57 Should-Fix & v0.19.145/v0.19.148 Status)', repo: 'live', path: 'docs/audits/2026-12-30_cold_read_pp0502_pp0512_audit.md' },
          { kind: 'CNL', tag: 'CNL-20261227-67FF', title: 'Unbundled Vacuity Purge & Anti-Laundering Pilot Before Deletion-Only Placeholder Removal & Premise-Deletion-Gated Obstruction/Falsifier Roadmap (6/8 Defer)', repo: 'physproof', path: 'docs/council/CNL-20261227-67FF_physproof_unification_falsification_roadmap.md' },
          { kind: 'DR', tag: 'DR-20261227-BF3D', title: 'Minimal Informational & Computational Constraints for Emergent QFT, Gravity & Empirical Falsification Windows (2026-2035) (170 Works, Grade C · 48%)', repo: 'physproof', path: 'docs/research/DR-20261227-BF3D_minimal_info_comp_constraints_qft_gravity.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Four-Wave Unbundled Vacuity Purge, Score Anti-Laundering, Deletion-Only Placeholder Burn-Down & Premise-Deletion-Gated Falsifier Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-27_physproof_unification_falsification_implementation_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261227-2F80', title: 'Discrete Quantum-Information Continuum Strategy: Gate-First Coupling Controls, 0-CU QCA LIV Guard & Zero-Legacy-Edit CC0 Leaves (9/9 Unanimous)', repo: 'physproof', path: 'docs/council/CNL-20261227-2F80_discrete_qi_continuum_strategy.md' },
          { kind: 'DR', tag: 'DR-20261227-62D9', title: 'Locally Finite Quantum-Information Networks & Continuum Limits: 4D Lorentz, Chiral Gauge, Records, LIV & 21-Module Audit (118 Sources, Grade D Ceiling)', repo: 'physproof', path: 'docs/research/DR-20261227-62D9_discrete_quantum_networks_continuum_limits.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Gate-First CC0-1.0 Discrete-Continuum Regime Separation, Mechanical Coupling Controls & 0-CU QCA LIV Calibration Plan', repo: 'physproof', path: 'docs/blueprints/2026-12-27_discrete_qi_gate_first_implementation_plan.md' },
          { kind: 'DR', tag: 'DR-20261225-82A6', title: 'PhysProof Exhibits v2: 13 Interactive AMOLED Exhibits, Topology D Architecture & 3 Pure-CIC_0 Companion Wasm Closures (104 Primary Sources)', repo: 'physproof', path: 'docs/research/DR-20261225-82A6_physproof_interactive_exhibits_v2.md' },
          { kind: 'CNL', tag: 'CNL-20261223-3E70', title: 'Quantum Gravity Reconciliation Governance: Unbundle Post-Fleet Vacuity Purge (PR 1) From Mediator-Gated BMV/OSSWD Prototypes (PR 2)', repo: 'physproof', path: 'docs/council/CNL-20261223-3E70_quantum_gravity_reconciliation_two_pr_pivot.md' },
          { kind: 'DR', tag: 'DR-20261223-9700', title: 'Reconciling GR & QM (Dec 2026): Physics Frontier & PhysProof Lean v4.37.0 Architecture (134 Sources, 91 Audited Claims)', repo: 'physproof', path: 'docs/research/DR-20261223-9700_reconciling_quantum_gravity_physproof_architecture.md' },
          { kind: 'CNL', tag: 'CNL-20261223-CA91', title: 'GUT-PCI 4-Repo Reconciliation Charter: Time-Boxed W0-W5 Pivot, FiniteGNSBridge Leaf Isolation & Strict Exact-Meta CC0 Cone Firewall', repo: 'physproof', path: 'docs/council/CNL-20261223-CA91_gut_pci_4repo_reconciliation_charter.md' },
          { kind: 'DR', tag: 'DR-20261223-4978', title: 'GUT-PCI End-to-End 4-Repo & Primary-Literature Reconciliation Blueprint (114 Primary Sources, 70 Audited Claims)', repo: 'physproof', path: 'docs/research/DR-20261223-4978_gut_pci_4repo_reconciliation_blueprint.md' },
          { kind: 'AUDIT', tag: 'W3 CRSI · 145', title: 'CRSI + SIM Wave 3 Receipt: Audit Distiller (90 Catches), Frontier Burndown (80 Obligations), 8/12 α-Blind Parity & nanoda_lib Fast Path (145/145 Mutants)', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md' },
          { kind: 'DR', tag: 'CRSI · SIM v1', title: 'Continual RSI, Problem-Indexed Self-Improvement Memory (arXiv:2611.18856v2) & Constitutional Neon Model-Floor Enforcement', repo: 'physproof', path: 'docs/research/2026-12-21_arxiv_2611_18856_crsi_sim_physproof_synthesis.md' },
          { kind: 'AUDIT', tag: 'U1 CRSI', title: 'CRSI + SIM Wave 2 Receipt: Colab U1 ForgeSIM Bake-Off (12/12 Evolve, 8/12 Blind), 138/138 Mutants & Cross-ISA SystemSIM Transfer', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md' },
          { kind: 'AUDIT', tag: 'W3 · con-ron', title: 'CNL-20261220-BEA0 Wave 3 Receipt: 142 GiB RADCOM Cliff Pinpoint, Rust con-ron + 8.682 GiB NDJSON Corroboration & Clean-Room Gems (PP-0249..PP-0251)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md' },
          { kind: 'AUDIT', tag: 'KERNEL_REPLAYED', title: 'CNL-20261220-BEA0 Wave 2 WeakBSD Kernel Replay & Stock Lean v4.34.1 leanchecker --fresh PASS Receipt (14,695/14,695 .oleans, 158.97 GiB HWM)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md' },
          { kind: 'DR', tag: 'DR-20261221-F596', title: 'Bridging Kolmogorov Complexity & Transformers (arXiv:2509.22445v3) in PhysProof GUT-PCI: Five Kernel Repairs & PP-0241..PP-0246 Blueprint', repo: 'physproof', path: 'docs/research/DR-20261221-F596_arxiv_2509_22445_kolmogorov_transformers_gut_pci.md' },
          { kind: 'CNL', tag: 'CNL-20261220-BEA0', title: 'Execute 4-Repo OpenAI WeakBSD / Family 386 Synthesis Wave Behind Gate-0 Soundness', repo: 'physproof', path: 'docs/council/CNL-20261220-BEA0_bsd_family386_synthesis.md' },
          { kind: 'CNL', tag: 'CNL-20261220-3702', title: 'Noetheron & Autophysis Execution Architecture: Two-Step Path C Narrow-Waist IR', repo: 'physproof', path: 'docs/council/CNL-20261220-3702_noetheron_autophysis_execution_strategy.md' },
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Prover-Independent Pure CIC_0, Alternative Verifiers & Formal Epistemologies', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'DR', tag: 'DR-20261219-E82E', title: 'Noetheron: Substrate-Reflexive Computational Physics & Information Language', repo: 'physproof', path: 'docs/research/DR-20261219-E82E_noetheron_autophysis_unified_physics_language.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Unified 5-Wave Master Action Plan: Noetheron, Autophysis & Prover-Independent Epistemology', repo: 'physproof', path: 'docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_master_plan.md' },
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate (7/7 Unanimous)', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-39F1', title: 'Beyond Lean 4: Strata Verified Micro-Kernel, .bdag Packfiles & Hermetic Wasm64 Tactics', repo: 'physproof', path: 'docs/research/DR-20261217-39F1_robust_lean_alternative_microkernel.md' },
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
    subtitle: 'Zero-Mathlib physproof-system (Layers 1–4) preprints, Council decisions, Tacit superopt research, global PCC & trust contract.',
    groups: [
      {
        label: 'PAPERS & PREPRINTS',
        items: [
          { kind: 'PAPER', tag: '10.5281/zenodo.25858984', title: 'Two programs kept apart, proved down to the processor\'s Verilog text', repo: 'live', path: 'docs/papers/two-programs-kept-apart.md' },
        ],
      },
      {
        label: 'COUNCIL & DEEP RESEARCH',
        items: [
          { kind: 'CNL', tag: 'CNL-20261220-BC75', title: 'Consolidate Verified Metal via Modified Option A+ Behind Hard PR-0 Gate', repo: 'system', path: 'docs/council/CNL-20261220-BC75_verified_metal_consolidation.md' },
          { kind: 'DR', tag: 'DR-20261220-1C48', title: 'Verified Metal & PhysProof: Architecture, Mission, Systems SOTA & Engine Synthesis', repo: 'system', path: 'docs/research/DR-20261220-1C48_verified_metal_physproof_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261217-39F1', title: 'Beyond Lean 4: Strata Micro-Kernel, Zero-Header Systems Code & Verified QTT-Rep Erasure', repo: 'physproof', path: 'docs/research/DR-20261217-39F1_robust_lean_alternative_microkernel.md' },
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
          { kind: 'SPEC', tag: 'ROADMAP', title: 'physproof-system Roadmap: 8 Steps from the Sail ISA Model to Proved Machine Code & Hardware', repo: 'system', path: 'docs/ROADMAP.md' },
          { kind: 'SPEC', tag: 'METAL SPEC', title: 'Verified Metal — Deep Architectural Specification (PCBM Total Bounded State Machines)', repo: 'system', path: 'docs/metal/ARCHITECTURE.md' },
          { kind: 'SPEC', tag: 'HARDWARE', title: 'Top 90% Global Hardware Target Matrix (x86_64, AArch64, RV64GC)', repo: 'system', path: 'docs/metal/HARDWARE_90PCT.md' },
          { kind: 'SPEC', tag: 'SMT PLAN', title: 'Custom QF_ABV SMT Solver (metal-smt) & LRAT Engineering Plan', repo: 'system', path: 'docs/metal/SMT_SOLVER_PLAN.md' },
          { kind: 'SPEC', tag: 'TRACE2FSM', title: 'Automated Hypervisor Trace Learning (Trace2FSM) Plan', repo: 'system', path: 'docs/metal/TRACE2FSM_PLAN.md' },
          { kind: 'AUDIT', tag: 'QEMU · FLIGHT+BBC', title: 'Bare-Metal 3-ISA QEMU Flight & 5-Device Headless QTest BBC Receipt', repo: 'system', path: 'docs/metal/BARE_METAL_FLIGHT_AND_QTEST_BBC_RECEIPT.md' },
          { kind: 'AUDIT', tag: 'PHASE 2 · U3', title: '3-ISA x86_64 VMX, Interleaved BBC Active L* & 100k Z3 + 1M Fuzzing Receipt', repo: 'system', path: 'docs/metal/X86_64_BBC_AND_U3_SCALE_RECEIPT.md' },
          { kind: 'AUDIT', tag: 'AARCH64 · U3', title: 'Dual-ISA AArch64 (EL2) & U3 metal-smt Differential Fuzzing Receipt', repo: 'system', path: 'docs/metal/AARCH64_AND_U3_FUZZ_RECEIPT.md' },
          { kind: 'TRUST', tag: 'TRUST.md', title: 'Layers 1–4 Zero-Mathlib Trust Contract (TRUST-SCHEMA-v1)', repo: 'system', path: 'TRUST.md' },
          { kind: 'INDEX', tag: 'physproof-system', title: 'All physproof-system Docs (docs/README.md)', repo: 'system', path: 'docs/README.md' },
        ],
      },
    ],
  },
  soc: {
    title: 'PHYSPROOF-SOC SILICON & RTL DOCS',
    subtitle: 'Preprints, RTL & pure-CIC_0 Cmos0 blueprints, SKY130A hardware boundary decisions & cross-stack reports for #soc.',
    groups: [
      {
        label: 'PAPERS & PREPRINTS',
        items: [
          { kind: 'PAPER', tag: '10.5281/zenodo.25858984', title: 'Two programs kept apart, proved down to the processor\'s Verilog text', repo: 'live', path: 'docs/papers/two-programs-kept-apart.md' },
        ],
      },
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
          { kind: 'AUDIT', tag: 'CONTROL · 338 REGIONS', title: 'Neural Control with a Smaller Safe Set: the Checker Accepts 338 of 338 Regions in Lean (Idealized Models; the Checker Itself Is Not Proved)', repo: 'forge', path: 'docs/research/2026-12-28_wave3_full_leaf_forward_invariance_receipt.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5', title: 'Kernel-Checked Proofs of Five Known Counterexamples (KCBS, Magic, Word-6, BCC QCA, I3322)', repo: 'forge', path: 'docs/research/forge_falsifier_wave2_receipt.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5 CIC_0', title: 'ForgeFalsifier Receipt: 5 Zero-Shortcut Pure-CIC_0 Conjecture Disproofs (Loewner, d=15 I3322, Kirkwood-Dirac, Z[2^(1/3)] Yoshida-4, Werner-Holevo Renyi-5), 5-Kernel Quorum & ForgeSIM Hook', repo: 'forge', path: 'docs/research/forge_falsifier_receipt.md' },
          { kind: 'AUDIT', tag: 'LIFTED LOOPS', title: 'Receipt: Kernel-Checked Safety Theorems for Five Closed Loops (4D to 12D), the Redefined-Arithmetic Guard & Corrections to the 2026-12-20 8D/12D Certificates', repo: 'forge', path: 'docs/research/lifted_closed_loop_theorems_receipt.md' },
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
    subtitle: 'Preprints, Council charters, Deep Research dossiers, master plans, Forge Wave 2/3 receipts & launch prompts governing #lab.',
    groups: [
      {
        label: 'PAPERS & PREPRINTS',
        items: [
          { kind: 'PAPER', tag: '10.5281/zenodo.25858954', title: 'Is dark energy nothing but counting noise? A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae', repo: 'live', path: 'docs/papers/dark-energy-counting-noise.md' },
        ],
      },
      {
        label: 'CONSTRUCTIVE YANG-MILLS, FMS HIGGS & 3D SINGER-GRIBOV LAB (#LAB/YM)',
        items: [
          { kind: 'DR', tag: 'YM · PP-0254..0256', title: 'Constructive 4D Yang-Mills Area Law, Gauge-Invariant FMS Higgs, 3D Singer-Gribov Obstruction & Pure-CIC_0 Dual-Wasm Certificates (DR-20261223-49DF)', repo: 'physproof', path: 'docs/research/2026-12-23_constructive_ym_fms_gribov_expedition.md' },
          { kind: 'DR', tag: 'DR-20261223-49DF', title: 'PhysProof 12-Hour Flagship Expedition: 4-Repo Epistemic Audit & Primary Literature Synthesis', repo: 'physproof', path: 'docs/research/DR-20261223-49DF_physproof_12h_flagship_expedition.md' },
        ],
      },
      {
        label: 'ZETA, QUANTUM CHAOS & ENTANGLEMENT LAB (#LAB/ZETA)',
        items: [
          { kind: 'AUDIT', tag: 'W3 · con-ron', title: 'CNL-20261220-BEA0 Wave 3 Receipt: 142 GiB RADCOM Cliff (ST.Frob.abs_finite), Rust con-ron + 8.682 GiB NDJSON Corroboration & PP-0249..0251', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md' },
          { kind: 'AUDIT', tag: 'KERNEL_REPLAYED', title: 'CNL-20261220-BEA0 Wave 2 Receipt: Full 14,695/14,695 OpenAI WeakBSD Replay & Stock Lean v4.34.1 leanchecker --fresh PASS (123.9m, 158.97 GiB HWM)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md' },
          { kind: 'CNL', tag: 'CNL-20261220-BEA0', title: 'Execute 4-Repo OpenAI WeakBSD / Family 386 Synthesis Wave (Hasse-Weil CIC_0, Gate-0 Soundness & Detached Replay)', repo: 'physproof', path: 'docs/council/CNL-20261220-BEA0_bsd_family386_synthesis.md' },
          { kind: 'DR', tag: 'DR-20261220-6205', title: 'Forensic Primary-Source Audit of OpenAI WeakBSD (Family 386, 896-Page LaTeX & 14,694-Module Lean 4.34.1)', repo: 'physproof', path: 'docs/research/DR-20261220-6205_openai_bsd_family386_audit_synthesis.md' },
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
          { kind: 'DR', tag: 'SIX-BODY CLIFF', title: 'How a softened core tames uncomputable gravity', repo: 'physproof', path: 'docs/research/2027-01-01_softened_core_tames_uncomputable_gravity.md' },
          { kind: 'SPEC', tag: 'ROUND 6 PLAN', title: 'Round 6 Technical Plan — Verified Engineering Blueprint for Open Chain Steps (B6, B9, L07, L10 / J04, L18)', repo: 'live', path: 'docs/blueprints/2026-12-30_chain_round6_technical_plan.md' },
          { kind: 'AUDIT', tag: 'MEASURED AGAIN', title: 'Five Measurements Repeated on 2026-12-28 (CMS Dimuons, GW250114, Dark Energy, Hardware Faults, Flavour Physics)', repo: 'forge', path: 'docs/research/2026-12-28_empirical_and_metal_remeasurement_receipt.md' },
          { kind: 'AUDIT', tag: 'CONTROL · 338 REGIONS', title: 'Neural Control with a Smaller Safe Set: the Checker Accepts 338 of 338 Regions in Lean (Idealized Models; the Checker Itself Is Not Proved)', repo: 'forge', path: 'docs/research/2026-12-28_wave3_full_leaf_forward_invariance_receipt.md' },
          { kind: 'DR', tag: 'SWEEP · W3', title: 'Self-Auditing GPU Science: How 250M LHC Trials, 500k Kraft Nulls, and 12D-20D CROWN-BaB Caught 3 Textbook Shortcuts Live', repo: 'live', path: 'docs/research/2026-12-21_self_auditing_gpu_science_wave3_synthesis.md' },
          { kind: 'AUDIT', tag: 'W3 · KERNEL=1', title: 'Wave 3 Creative-Intelligence #lab/sweep Overnight Receipt (12D/16D/20D Q4.11 CROWN -> Lean v4.37.0 KernelReplay, 12/12 Mutants)', repo: 'forge', path: 'docs/research/2026-12-21_wave3_creative_lab_sweep_receipt.md' },
          { kind: 'AUDIT', tag: 'SWEEP · REV 414', title: 'Live #lab/sweep 3-Pool Tri-Ultra GPU Observatory Marathon Receipt (Waves 1 & 2, 397 Frames, 20 Canaries)', repo: 'forge', path: 'docs/research/2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md' },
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
    subtitle: 'All physproof-forge Wave 2/3, Tri-Ultra & Autophysis dossiers, blueprints, campaign receipts, Gate-0 charters, PPLE v1 spec & L6.5 TRUST.md.',
    groups: [
      {
        label: 'TRI-ULTRA FLEET, WAVE 2 & WAVE 3 CHARTER, RECEIPTS & VERDICT CARDS',
        items: [
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Can Networks Recognise Spacetime From Order Alone? They Failed an Exam With 31 Kinds They Had Never Seen (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2027-01-01_r8_order_exam_receipt.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Fakes Built on Purpose, and Short Rules From Counted Patterns: No Rule Held (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2027-01-01_r8_order_4_results.md' },
          { kind: 'AUDIT', tag: 'PAPER PROOF · CHECKED', title: 'The Order Among Four Events Is Enough to Tell a Flat Diamond in Two Dimensions (Proof on Paper, Since Proved in Lean)', repo: 'forge', path: 'docs/research/2027-01-01_r8_order_5e_report.md' },
          { kind: 'SPEC', tag: 'PLAN · ORDER', title: 'Plan for Networks That Read the Order of Events: Five Questions, Limits and Eight Dated Changes', repo: 'forge', path: 'docs/research/2027-01-01_r8_order_plan.md' },
          { kind: 'AUDIT', tag: 'TRIAL RUN', title: 'Trial at One Tenth of the Size: Six Faults Found Before the Main Runs', repo: 'forge', path: 'docs/research/2027-01-01_r8_order_stage1_pilot_receipt.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Eight Families of Lattices Where Entropy Outgrows the Surface, and Five Controls Where It Does Not (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2027-01-01_r8_area_breakers_results.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'How Much Entropy a Lattice With an Energy Gap Can Hold per Piece of Surface: a Curve for Each Limit, No Largest Value (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2027-01-01_r8_area_search_results.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Does Shared Information Fade With Distance? Four Free Fields and a Control on Finer and Finer Lattices (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2027-01-01_r8_area_decay_results.md' },
          { kind: 'SPEC', tag: 'PLAN · LATTICES', title: 'Plan for the Lattice Runs: Questions, Limits and Checks, With Six Dated Changes', repo: 'forge', path: 'docs/research/2027-01-01_r8_area_plan.md' },
          { kind: 'AUDIT', tag: 'MEASURED · CERTIFIED', title: 'Five Neurons Keep a Magnetic Bearing Steady Further Out Than Any Linear Rule (One System of Five)', repo: 'forge', path: 'docs/research/2026-12-31_engine2_saturated_controller_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · CONTROLLERS', title: 'Plan for Controllers With a Limited Push: Five Systems and the Rule for a Win (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_engine2_saturated_controller_plan.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: '25 Ways to Get a New Prediction Out of Information, and None That Passes All Five Questions (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-31_extra_assumptions_report.md' },
          { kind: 'SPEC', tag: 'PLAN · 25 IDEAS', title: 'Plan for the Table of Extra Assumptions: Five Questions and the Calculations to Repeat (Written Before the Table)', repo: 'forge', path: 'docs/research/2026-12-31_extra_assumptions_plan.md' },
          { kind: 'AUDIT', tag: 'MEASURED · NO PROOF', title: 'Does Looking Up Definitions Help an AI Prove Theorems? 13 Against 9 of 20, Which Could Be Chance', repo: 'forge', path: 'docs/research/2026-12-31_engine1_benchmark40_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · BLIND TEST', title: 'Plan for the Blind Test on 20 Sealed Goals (Written Before the Seal Was Opened)', repo: 'forge', path: 'docs/research/2026-12-31_engine1_benchmark40_plan.md' },
          { kind: 'AUDIT', tag: 'COUNTED · NO PROOF', title: 'What Happened to the Statements of One Round? Critics Sent Back 5, Blind Readers 20', repo: 'forge', path: 'docs/research/2026-12-31_engine3_round7_funnel_receipt.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Do Layered Universes Cancel Out? Exact Sums up to 24 Points (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-31_map6_layered_order_sums_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · LAYERED ORDERS', title: 'Plan for the Sums up to 24 Points: Rule and Checks (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_map6_layered_order_sums_plan.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'How Many Events Tell a Curved Spacetime From a Flat One? About 41,000 (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-31_map4b_single_order_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · ONE ORDER', title: 'Plan for the Test With Single Orders: Six Checks (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_map4b_single_order_plan.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'How Much Energy Would Matter Have to Lose to Match the Cosmological Term? (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-31_assume3b_energy_leak_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · LOST ENERGY', title: 'Plan for the Table of Energy Losses (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_assume3b_energy_leak_plan.md' },
          { kind: 'AUDIT', tag: 'TEST · NO PROOF', title: 'The Chip Test on the Outermost Part Works Now: 80 of 81 Planted Faults Not Shown Equal, 1 Undecided', repo: 'forge', path: 'docs/research/2026-12-31_chip1_tt_um_yosys_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · CHIP TEST', title: 'Plan for Repairing the Chip Test on the Outermost Part (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_chip1_tt_um_plan.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Black Hole Areas Before and After the Merger GW250114, With Both Uncertainties', repo: 'forge', path: 'docs/research/2026-12-30_gpu6_gw250114_disjoint_area_receipt.md' },
          { kind: 'AUDIT', tag: 'EXACT · NOT A KERNEL PROOF', title: 'Exact Robustness of Magic for 24 States of Three to Five Qubits, Bounded From Both Sides', repo: 'forge', path: 'docs/research/2026-12-31_gpu7_magic_3q_5q_exact_receipt.md' },
          { kind: 'AUDIT', tag: 'MEASURED · CERTIFIED', title: 'Small Neural Controllers Against the Best Linear Rule: Five Apparent Wins, None Left After Removing the Bends', repo: 'forge', path: 'docs/research/2026-12-31_gpu2_local_rtx5090_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · CONTROLLERS', title: 'Plan for the Controller Comparisons on a Local Graphics Card (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_gpu2_local_rtx5090_protocol.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'Search for Counterexamples Before Proving: 2 of 20 Modules Held a False Statement', repo: 'forge', path: 'docs/research/2026-12-31_gpu3_r6_counterexample_sweep_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · COUNTEREXAMPLES', title: 'Plan for the Search for Counterexamples: Four Planted Mistakes and Four True Controls', repo: 'forge', path: 'docs/research/2026-12-31_gpu3_r6_pilot_prereg.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · NOT PROVED', title: 'An Exact Sum Over All Layered Orders on 24 Points, and All Sizes up to 20 Points (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-31_gpu4_local_rtx5090_k6_and_n20_receipt.md' },
          { kind: 'SPEC', tag: 'PLAN · EXACT SUMS', title: 'Plan for the Sums Over Layered Orders on 24 Points: Checks and Stopping Rules (Written Before the Run)', repo: 'forge', path: 'docs/research/2026-12-31_gpu4_local_rtx5090_protocol.md' },
          { kind: 'AUDIT', tag: 'SIMULATED · NO CERTIFICATE', title: 'Four Planted Chip Faults That Simulation Missed, and a Run That Caught All 81 (Computed and Simulated, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-31_open5_four_missed_rtl_faults_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCHMARK · DRAW', title: 'General Advice or Not: 12 Proof Tasks, 12 Solved on Both Sides (Rules Fixed First, Tasks Seen in an Aborted Run)', repo: 'forge', path: 'docs/research/2026-12-30_forge1_h2h_fair_v2_receipt.md' },
          { kind: 'AUDIT', tag: 'CERTIFIED · MODELS', title: 'Larger Controllers and Harder Conditions: No Small Network Did Better Than the Best Linear Controller Found', repo: 'forge', path: 'docs/research/2026-12-30_gpu2_larger_controllers_harder_conditions_receipt.md' },
          { kind: 'AUDIT', tag: 'COMPUTED · EXACT', title: 'Exact Quantum Sums Over Layered Orders of up to 20 Points (Computed, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-30_gpu4_layered_order_sums_cpu_receipt.md' },
          { kind: 'AUDIT', tag: 'SIMULATED · 1M POINTS', title: 'How Far Single Sets of Random Points Miss the Curvature of de Sitter Spacetime (Simulated, Not Proved)', repo: 'forge', path: 'docs/research/2026-12-30_gpu5_desitter4d_variance_receipt.md' },
          { kind: 'SPEC', tag: 'PROTOCOL', title: 'Protocol for the Scatter of Random Points in de Sitter Spacetime, Fixed Before the First Run', repo: 'forge', path: 'docs/research/2026-12-30_gpu5_desitter4d_local_protocol.md' },
          { kind: 'SPEC', tag: 'PILOT PLAN', title: 'Plan for a Trial Search for Larger Controllers on a Rented GPU (Not Run Yet)', repo: 'forge', path: 'docs/research/2026-12-30_gpu2_fp64_pilot_prereg.md' },
          { kind: 'SPEC', tag: 'PILOT PLAN', title: 'Plan for a Trial of Larger Exact Sums Over Layered Orders on a Rented GPU (Not Run Yet)', repo: 'forge', path: 'docs/research/2026-12-30_gpu4_fp64_pilot_prereg.md' },
          { kind: 'AUDIT', tag: 'BENCHMARK · 20 OF 20', title: 'AI Benchmark: the Last 4 of 20 Tasks Solved, With a Log of Every Attempt (Started by Hand, Hints in the Prompts)', repo: 'forge', path: 'docs/research/2026-12-30_forge1_open4_and_logger_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCHMARK · 40 NEW', title: '40 New Proof Tasks From the Library, 20 for Practice and 20 Kept for the Test (No Solver Scored Yet)', repo: 'forge', path: 'docs/research/2026-12-30_forge3_benchmark40_receipt.md' },
          { kind: 'AUDIT', tag: 'MEASURED · 9,000', title: 'Failed Calibration Test Repeated With 9,000 Trials: 2.97% Falsely Rejected, Limit 5% (Synthetic Simulator, Same Cutoff)', repo: 'forge', path: 'docs/research/2026-12-30_gpu8_calibration_repeat_receipt.md' },
          { kind: 'SPEC', tag: 'PROTOCOL', title: 'Protocol for the Repeated Calibration Test, Fixed Before the First Trial', repo: 'forge', path: 'docs/research/2026-12-30_gpu8_calibration_repeat_protocol.md' },
          { kind: 'AUDIT', tag: 'CONTROL · 338 REGIONS', title: 'Neural Control with a Smaller Safe Set: the Checker Accepts 338 of 338 Regions in Lean (Idealized Models; the Checker Itself Is Not Proved)', repo: 'forge', path: 'docs/research/2026-12-28_wave3_full_leaf_forward_invariance_receipt.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5', title: 'Kernel-Checked Proofs of Five Known Counterexamples (KCBS, Magic, Word-6, BCC QCA, I3322)', repo: 'forge', path: 'docs/research/forge_falsifier_wave2_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCHMARK · 16 OF 20', title: 'AI Benchmark: 16 of 20 Tasks After Three Rounds, 8 of 8 Planted False Proofs Caught, No Gain on Unseen Tasks', repo: 'forge', path: 'docs/research/2026-12-28_physproof_bench_wave3_and_strict_ood_forgesim_receipt.md' },
          { kind: 'AUDIT', tag: 'MEASURED AGAIN', title: 'Five Measurements Repeated on 2026-12-28 (CMS Dimuons, GW250114, Dark Energy, Hardware Faults, Flavour Physics)', repo: 'forge', path: 'docs/research/2026-12-28_empirical_and_metal_remeasurement_receipt.md' },
          { kind: 'DR', tag: 'DR-20261223-49DF', title: 'PhysProof 12-Hour Flagship Expedition: 4-Repo Epistemic Audit & Primary Literature Synthesis', repo: 'physproof', path: 'docs/research/DR-20261223-49DF_physproof_12h_flagship_expedition.md' },
          { kind: 'AUDIT', tag: 'TAUCETI · 7/7', title: 'TauCeti Tier-1 (T1-1..T1-7) Lean v4.37.0 Module-Mode PR Readiness Receipt (PhysProof#32)', repo: 'forge', path: 'docs/research/2026-12-23_tauceti_t1_pr_readiness_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCH · W2', title: 'PhysProof-Bench Wave 2 Receipt: Pure-CIC_0 Anti-propext Lift (4->0 Leaks), ForgeSIM Ablation, 8 Real Frontier Obligations & 10/10 Traps Killed', repo: 'forge', path: 'docs/research/2026-12-23_physproof_bench_wave2_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCH · W1', title: 'Expedition #4 Receipt: PhysProof-Bench Anti-Goodhart 3-Axis AI-for-Physics Arena (Claude Opus 90.26 vs Gemini Neon XHigh 48.93, 7/7 Traps Killed)', repo: 'forge', path: 'docs/research/2026-12-22_physproof_bench_arena_receipt.md' },
          { kind: 'DR', tag: 'DR-20261223-C00A', title: '<2,500-SLOC Multi-Kernel PCC Gates & Certified Deterministic Neural Compute', repo: 'system', path: 'docs/research/DR-20261223-C00A_pcc_deterministic_neural_compute.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Implementation Plan: Deterministic Neural Compute & <2,500-SLOC PCC Gate on PhysProof', repo: 'system', path: 'docs/blueprints/2026-12-22_deterministic_neural_compute_implementation_plan.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5 CIC_0', title: 'ForgeFalsifier Receipt: 5 Zero-Shortcut Pure-CIC_0 Conjecture Disproofs (Loewner, d=15 I3322, Kirkwood-Dirac, Z[2^(1/3)] Yoshida-4, Werner-Holevo Renyi-5), 5-Kernel Quorum & ForgeSIM Hook', repo: 'forge', path: 'docs/research/forge_falsifier_receipt.md' },
          { kind: 'AUDIT', tag: 'LIFTED LOOPS', title: 'Receipt: Kernel-Checked Safety Theorems for Five Closed Loops (4D to 12D), the Redefined-Arithmetic Guard & Corrections to the 2026-12-20 8D/12D Certificates', repo: 'forge', path: 'docs/research/lifted_closed_loop_theorems_receipt.md' },
          { kind: 'AUDIT', tag: 'PRIMITIVE GUARD', title: 'The Primitive Guard on All 126 Published Proof Files: Checked for Redefined Arithmetic, 126/126 Accepted', repo: 'forge', path: 'docs/research/live_closures_primitive_guard.md' },
          { kind: 'AUDIT', tag: 'W3 CRSI · 145', title: 'CRSI + SIM Wave 3 Receipt: Audit Distiller (90 Catches), Real-Corpus Frontier (80 Obligations), SIM Bridge, 8/12 Live α-Blind Parity & 29.6 ms nanoda_lib Fast Path', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md' },
          { kind: 'DR', tag: 'CRSI · SIM v1', title: 'Continual RSI, Problem-Indexed Self-Improvement Memory (arXiv:2611.18856v2) & Constitutional Neon Model-Floor Enforcement', repo: 'physproof', path: 'docs/research/2026-12-21_arxiv_2611_18856_crsi_sim_physproof_synthesis.md' },
          { kind: 'AUDIT', tag: 'U1 CRSI', title: 'CRSI + SIM Wave 2 Receipt: Live Colab U1 ForgeSIM Bake-Off (12/12 Evolve, 8/12 Blind, -80.95% Rule-9 Probes), 138/138 Mutants & Cross-ISA Transfer', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md' },
          { kind: 'AUDIT', tag: 'SWEEP · REV 414', title: 'Live #lab/sweep 3-Pool Tri-Ultra GPU Marathon Receipt (Waves 1 & 2: 250M CERN LEE, 20D CROWN, 500k Kraft SAVI)', repo: 'forge', path: 'docs/research/2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md' },
          { kind: 'AUDIT', tag: 'W3 · con-ron', title: 'CNL-20261220-BEA0 Wave 3 Receipt: 142 GiB RADCOM Cliff Pinpoint, Rust con-ron Multi-Kernel Corroboration & PP-0249..0251', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md' },
          { kind: 'AUDIT', tag: 'KERNEL_REPLAYED', title: 'CNL-20261220-BEA0 Wave 2 WeakBSD Receipt: 14,695/14,695 .oleans & Stock Lean v4.34.1 leanchecker --fresh rc=0 (123.9m, 158.97 GiB HWM, 129,891 VMAs)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md' },
          { kind: 'AUDIT', tag: 'U1 PROVER', title: 'Forge Prover Swarm Receipt: DeepSeek-Prover-V2-7B + slean repl (14/24 Stock Lean v4.37.0, 78.6x Inner Loop)', repo: 'forge', path: 'docs/research/forge_prover_swarm_receipt.md' },
          { kind: 'AUDIT', tag: 'U2 PQC CT', title: 'Post-Quantum CT Superoptimizer Receipt: ML-KEM/X25519/Keccak (140M GPU Evals, 21/21 Z3 & SuperoptPQC.lean)', repo: 'forge', path: 'docs/research/pqc_superopt_receipt.md' },
          { kind: 'AUDIT', tag: 'U3 2M FUZZ', title: 'Metal-SMT 2M-Query Differential LRAT Fuzz & 81-Mutant physproof_soc.v RTL/Yosys Audit Receipt', repo: 'forge', path: 'docs/research/metal_smt_silicon_fuzz_receipt.md' },
          { kind: 'AUDIT', tag: 'SLEAN 1.7.0', title: 'Lean v4.37.0 vs. vjeux/slean 1.7.0 ABBA Receipt: 14.7x Mathlib Import, -97% VMAs, 11.8x Shared REPL & 0 False Greens', repo: 'forge', path: 'docs/research/2026-12-20_slean_v437_ab_benchmark_receipt.md' },
          { kind: 'DR', tag: 'DR-20261221-F596', title: 'Bridging Kolmogorov Complexity & Transformers (arXiv:2509.22445v3) in PhysProof GUT-PCI & physproof-forge occam.py Kraft Audit', repo: 'physproof', path: 'docs/research/DR-20261221-F596_arxiv_2509_22445_kolmogorov_transformers_gut_pci.md' },
          { kind: 'CNL', tag: 'CNL-20261220-3702', title: 'Noetheron & Autophysis Execution Architecture: Narrow-Waist .bdag/.edag Strangler-Fig IR', repo: 'physproof', path: 'docs/council/CNL-20261220-3702_noetheron_autophysis_execution_strategy.md' },
          { kind: 'DR', tag: 'DR-20261219-E82E', title: 'Noetheron & Autophysis: Substrate-Reflexive Computational Physics & Active Discovery Language', repo: 'physproof', path: 'docs/research/DR-20261219-E82E_noetheron_autophysis_unified_physics_language.md' },
          { kind: 'SPEC', tag: 'BLUEPRINT', title: 'Unified 5-Wave Master Action Plan: Noetheron, Autophysis & Prover-Independent Epistemology', repo: 'physproof', path: 'docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_master_plan.md' },
          { kind: 'SPEC', tag: 'LAUNCH', title: 'Autonomous /goal & /swarm Launch Prompt: Noetheron & Autophysis', repo: 'physproof', path: 'docs/blueprints/2026-12-19_noetheron_autophysis_epistemology_launch_prompt.md' },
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
    subtitle: 'All 4 TRUST-SCHEMA-v1 contracts, prover-independent CIC_0 research, nanoda_lib Wasm verification & indigenous epistemic gates.',
    groups: [
      {
        label: '4-REPO TRUST-SCHEMA-v1 CONTRACTS',
        items: [...TRUST_CONTRACTS],
      },
      {
        label: 'DUAL-KERNEL & EPISTEMIC GOVERNANCE',
        items: [
          { kind: 'AUDIT', tag: 'CONTROL · 338 REGIONS', title: 'Neural Control with a Smaller Safe Set: the Checker Accepts 338 of 338 Regions in Lean (Idealized Models; the Checker Itself Is Not Proved)', repo: 'forge', path: 'docs/research/2026-12-28_wave3_full_leaf_forward_invariance_receipt.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5', title: 'Kernel-Checked Proofs of Five Known Counterexamples (KCBS, Magic, Word-6, BCC QCA, I3322)', repo: 'forge', path: 'docs/research/forge_falsifier_wave2_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCHMARK · 16 OF 20', title: 'AI Benchmark: 16 of 20 Tasks After Three Rounds, 8 of 8 Planted False Proofs Caught, No Gain on Unseen Tasks', repo: 'forge', path: 'docs/research/2026-12-28_physproof_bench_wave3_and_strict_ood_forgesim_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCH · W2', title: 'PhysProof-Bench Wave 2 Receipt: 47/47 Dual-Kernel CIC_0 Closures (0 propext Leaks), 8 Frontier Obligations & 10/10 Fake-Green Traps Killed', repo: 'forge', path: 'docs/research/2026-12-23_physproof_bench_wave2_receipt.md' },
          { kind: 'AUDIT', tag: 'BENCH · W1', title: 'Expedition #4 Receipt: PhysProof-Bench Anti-Goodhart 3-Axis Arena (Dual-Kernel nanoda_lib + noetheron.wasm, 7/7 Fake-Green Traps Killed)', repo: 'forge', path: 'docs/research/2026-12-22_physproof_bench_arena_receipt.md' },
          { kind: 'AUDIT', tag: 'PRIMITIVE GUARD', title: 'The Primitive Guard on All 126 Published Proof Files: Checked for Redefined Arithmetic, 126/126 Accepted', repo: 'forge', path: 'docs/research/live_closures_primitive_guard.md' },
          { kind: 'AUDIT', tag: 'FALSIFIER · 5 CIC_0', title: 'ForgeFalsifier Receipt: 5 Zero-Shortcut Pure-CIC_0 Conjecture Disproofs (Loewner, d=15 I3322, Kirkwood-Dirac, Z[2^(1/3)] Yoshida-4, Werner-Holevo Renyi-5), 5-Kernel Quorum & ForgeSIM Hook', repo: 'forge', path: 'docs/research/forge_falsifier_receipt.md' },
          { kind: 'AUDIT', tag: 'LIFTED LOOPS', title: 'Receipt: Kernel-Checked Safety Theorems for Five Closed Loops (4D to 12D), the Redefined-Arithmetic Guard & Corrections to the 2026-12-20 8D/12D Certificates', repo: 'forge', path: 'docs/research/lifted_closed_loop_theorems_receipt.md' },
          { kind: 'AUDIT', tag: 'W3 CRSI · 145', title: 'CRSI + SIM Wave 3 Receipt: 8/12 Live α-Renamed Parity, 29.6 ms nanoda_lib CIC_0 Fast Path & 145/145 Guard Mutants', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md' },
          { kind: 'DR', tag: 'CRSI · SIM v1', title: 'Continual RSI, Problem-Indexed Self-Improvement Memory (arXiv:2611.18856v2) & Constitutional Neon Model-Floor Enforcement', repo: 'physproof', path: 'docs/research/2026-12-21_arxiv_2611_18856_crsi_sim_physproof_synthesis.md' },
          { kind: 'AUDIT', tag: 'U1 CRSI', title: 'CRSI + SIM Wave 2 Receipt: Colab U1 ForgeSIM Bake-Off (0 Stock False Greens), 138/138 Mutants', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md' },
          { kind: 'AUDIT', tag: 'W3 · con-ron', title: 'CNL-20261220-BEA0 Wave 3 Receipt: Aeneas-Verified Rust con-ron (.olean + 8.682 GiB NDJSON rc=0) & 1-Lemma 142 GiB RADCOM Cliff Pinpoint', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md' },
          { kind: 'AUDIT', tag: 'KERNEL_REPLAYED', title: 'CNL-20261220-BEA0 Wave 2 WeakBSD Receipt: Stock Lean v4.34.1 leanchecker --fresh rc=0 (14,695/14,695 .oleans, 158.97 GiB HWM, Clay DefEq)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md' },
          { kind: 'AUDIT', tag: 'SLEAN 1.7.0', title: 'Lean v4.37.0 vs. vjeux/slean 1.7.0 ABBA Receipt: Cross-Kernel leanchecker Parity, -97% VMAs & 4/4 Mutants Killed', repo: 'forge', path: 'docs/research/2026-12-20_slean_v437_ab_benchmark_receipt.md' },
          { kind: 'CNL', tag: 'CNL-20261220-3702', title: 'Noetheron & Autophysis Execution Architecture: .bdag/.edag Strangler-Fig & Dual Checkers', repo: 'physproof', path: 'docs/council/CNL-20261220-3702_noetheron_autophysis_execution_strategy.md' },
          { kind: 'DR', tag: 'DR-20261220-4B50', title: 'Beyond Lean: Prover-Independent Pure CIC_0, Alternative Verifiers & Formal Epistemologies', repo: 'physproof', path: 'docs/research/DR-20261220-4B50_prover_independent_cic0_epistemology.md' },
          { kind: 'DR', tag: 'DR-20261217-39F1', title: 'Beyond Lean 4: Strata Verified Micro-Kernel, .bdag Packfiles & Hermetic Wasm64 Tactics', repo: 'physproof', path: 'docs/research/DR-20261217-39F1_robust_lean_alternative_microkernel.md' },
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
          { kind: 'DR', tag: 'DR-20261225-A8D6', title: 'Next-Gen 3D Ray-Traced Live Graph & Observatory Architecture (113 Primary Sources, 79 Audited Claims)', repo: 'live', path: 'docs/research/DR-20261225-A8D6_3d_ray_traced_live_graph_observatory.md' },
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
          { kind: 'AUDIT', tag: 'FALSIFIER · 5 CIC_0', title: 'ForgeFalsifier Receipt: 5 Zero-Shortcut Pure-CIC_0 Conjecture Disproofs (Loewner, d=15 I3322, Kirkwood-Dirac, Z[2^(1/3)] Yoshida-4, Werner-Holevo Renyi-5), 5-Kernel Quorum & ForgeSIM Hook', repo: 'forge', path: 'docs/research/forge_falsifier_receipt.md' },
          { kind: 'AUDIT', tag: 'LIFTED LOOPS', title: 'Receipt: Kernel-Checked Safety Theorems for Five Closed Loops (4D to 12D), the Redefined-Arithmetic Guard & Corrections to the 2026-12-20 8D/12D Certificates', repo: 'forge', path: 'docs/research/lifted_closed_loop_theorems_receipt.md' },
          { kind: 'AUDIT', tag: 'PRIMITIVE GUARD', title: 'The Primitive Guard on All 126 Published Proof Files: Checked for Redefined Arithmetic, 126/126 Accepted', repo: 'forge', path: 'docs/research/live_closures_primitive_guard.md' },
          { kind: 'AUDIT', tag: 'W3 CRSI · 145', title: 'CRSI + SIM Wave 3 Receipt: Audit Distiller (90 Catches), Frontier Burndown, SIM Bridge, 8/12 α-Blind & 29.6 ms nanoda_lib Fast Path', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md' },
          { kind: 'AUDIT', tag: 'U1 CRSI', title: 'CRSI + SIM Wave 2 Receipt: Live Colab U1 ForgeSIM Bake-Off (12/12 Evolve, 8/12 Blind, -80.95% Rule-9 Probes) & Cross-ISA Transfer', repo: 'forge', path: 'docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md' },
          { kind: 'DR', tag: 'SWEEP · W3', title: 'Self-Auditing GPU Science: How 250M LHC Trials, 500k Kraft Nulls, and 12D-20D CROWN-BaB Caught 3 Textbook Shortcuts Live', repo: 'live', path: 'docs/research/2026-12-21_self_auditing_gpu_science_wave3_synthesis.md' },
          { kind: 'AUDIT', tag: 'W3 · KERNEL=1', title: 'Wave 3 Creative-Intelligence #lab/sweep Overnight Receipt (12D/16D/20D Q4.11 CROWN -> Lean v4.37.0 KernelReplay)', repo: 'forge', path: 'docs/research/2026-12-21_wave3_creative_lab_sweep_receipt.md' },
          { kind: 'AUDIT', tag: 'SWEEP · REV 414', title: 'Live #lab/sweep 3-Pool Tri-Ultra GPU Marathon Receipt (Waves 1 & 2, 397 Frames, 20 Canaries)', repo: 'forge', path: 'docs/research/2026-12-21_lab_sweep_wave1_wave2_gpu_marathon_receipt.md' },
          { kind: 'AUDIT', tag: 'W3 · con-ron', title: 'CNL-20261220-BEA0 Wave 3 Receipt: 142 GiB RADCOM Cliff Pinpoint, Rust con-ron Multi-Kernel Corroboration & Clean-Room Gems (PP-0249..PP-0251)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave3_radcom_multikernel_gems_receipt.md' },
          { kind: 'AUDIT', tag: 'KERNEL_REPLAYED', title: 'CNL-20261220-BEA0 Wave 2 WeakBSD Kernel Replay & Stock leanchecker --fresh PASS Receipt (14,695/14,695 .oleans, 158.97 GiB HWM)', repo: 'physproof', path: 'docs/research/2026-12-21_weakbsd_wave2_kernel_replay_receipt.md' },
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
          { kind: 'DR', tag: 'DR-20261225-A8D6', title: 'Next-Gen 3D Ray-Traced Live Graph & Observatory Architecture (113 Primary Sources, 79 Audited Claims)', repo: 'live', path: 'docs/research/DR-20261225-A8D6_3d_ray_traced_live_graph_observatory.md' },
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
          { kind: 'AUDIT', tag: 'PP-0502..0512', title: 'Verified Cold-Read Audit of Public Pages PP-0502 to PP-0512 (41 Must-Fix, 57 Should-Fix & v0.19.145/v0.19.148 Status)', repo: 'live', path: 'docs/audits/2026-12-30_cold_read_pp0502_pp0512_audit.md' },
          { kind: 'AUDIT', tag: 'G5 · 286 RUNS', title: 'Gate G5 Calibrated Static Helium Corpus Audit — 1-Page Ranked Triage Digest (9dda3185)', repo: 'live', path: 'docs/audits/2026-12-21_helium_corpus_triage_digest.md' },
          { kind: 'AUDIT', tag: 'SLEAN 1.7.0', title: 'Lean v4.37.0 vs. vjeux/slean 1.7.0 12-Part Colab EPYC ABBA & Shared-REPL Benchmark Receipt', repo: 'forge', path: 'docs/research/2026-12-20_slean_v437_ab_benchmark_receipt.md' },
          { kind: 'AUDIT', tag: '2026-12-16', title: 'Full Performance, Reliability & Usability Audit (v0.18.54 → v0.18.59)', repo: 'live', path: 'docs/audits/2026-12-16_live_site_audit_v0_18_54.md' },
          { kind: 'AUDIT', tag: '2026-12-07', title: 'Full Re-Audit: Wasm, Usability & tips.wasm Rollovers', repo: 'live', path: 'docs/audits/2026-12-07_live_site_re_audit.md' },
          { kind: 'AUDIT', tag: '2026-12-07', title: 'Live Site Performance, Reliability & Edge/DO/R2 Audit', repo: 'live', path: 'docs/audits/2026-12-07_live_site_audit.md' },
          { kind: 'AUDIT', tag: '2026-12-05', title: 'Chrome V8, Blink DOM, Telemetry & Edge Audit', repo: 'live', path: 'docs/audits/2026-12-05_performance_audit.md' },
        ],
      },
    ],
  },
};

function extractRefId(tag, relPath) {
  const s = `${tag || ''} ${relPath || ''}`;
  const m = /\b((?:CNL|DR)-\d{8}-[A-Z0-9]+)\b/i.exec(s);
  return m ? m[1].toUpperCase() : '';
}

export function getDocMeta(repo, relPath) {
  return DOC_META[`${repo}:${relPath}`];
}

export function enrichDocItem(item, panels = null) {
  const meta = getDocMeta(item.repo, item.path);
  const { docType, date } = meta;
  const words = Number(meta.words || 0);
  const readMin = words > 0 ? Math.max(1, Math.round(words / 230)) : 0;
  const refId = extractRefId(item.tag, item.path);
  const repoInfo = REPO_INFO[item.repo] || REPO_INFO.physproof;
  return {
    kind: item.kind,
    tag: item.tag,
    title: item.title,
    repo: item.repo,
    repo_slug: REPO_SLUG[item.repo] || repoInfo.slug || item.repo,
    repo_layer: repoInfo.layer,
    path: item.path,
    github_url: ghDocUrl(item.repo, item.path),
    doc_type: docType,
    date,
    living: Boolean(meta.living),
    signal: meta.signal || DOC_TYPES[docType]?.label || '',
    summary: meta.summary || '',
    ref_id: refId,
    words,
    read_min: readMin,
    paper: meta.paper || null,
    panels: panels ? [...panels] : Array.isArray(item.panels) ? [...item.panels] : [],
  };
}

// Deduplicated canonical flat catalog across all 4 active repos (every unique repo:path pair + owning panels)
const _byRepoPath = new Map();
for (const [panelKey, panel] of Object.entries(PANEL_DOCS)) {
  for (const grp of panel.groups || []) {
    for (const item of grp.items || []) {
      const rpKey = `${item.repo}:${(item.path || '').toLowerCase()}`;
      let rec = _byRepoPath.get(rpKey);
      if (!rec) {
        rec = enrichDocItem(item, []);
        _byRepoPath.set(rpKey, rec);
      }
      if (!rec.panels.includes(panelKey)) rec.panels.push(panelKey);
    }
  }
}

export const ALL_DOCS = [..._byRepoPath.values()];

export const LATEST_DOC_DATE = ALL_DOCS.reduce(
  (best, d) => (d.date && d.date > best ? d.date : best),
  '2026-12-01'
);

export const EARLIEST_DOC_DATE = ALL_DOCS.reduce(
  (best, d) => (d.date && d.date < best ? d.date : best),
  LATEST_DOC_DATE
);

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDocDate(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
  if (!m) return String(isoDate || '');
  const mo = MONTHS_SHORT[Number(m[2]) - 1] || m[2];
  return `${mo} ${Number(m[3])}, ${m[1]}`;
}

export function diffDaysIso(olderIso, newerIso) {
  const a = Date.parse(`${olderIso}T00:00:00Z`);
  const b = Date.parse(`${newerIso}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 999;
  return Math.round((b - a) / 86400000);
}

/** The reader's own calendar day. Document ages count from it, so they keep growing when no new document appears. */
export function todayIso(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function formatRelativeRecency(isoDate, refIso = todayIso()) {
  const d = diffDaysIso(isoDate, refIso);
  if (d <= 0) return 'Today';
  if (d === 1) return '1d ago';
  if (d < 7) return `${d}d ago`;
  if (d < 14) return '1w ago';
  if (d < 30) return `${Math.floor(d / 7)}w ago`;
  return `${Math.max(1, Math.floor(d / 30))}mo ago`;
}

export function getRecencyBucket(isoDate, refIso = todayIso(), living = false) {
  if (living) return { key: 'living', label: 'LIVING CONTRACTS & REPO INDEXES', desc: 'Continuously synced trust ratchets & directory guides' };
  const d = diffDaysIso(isoDate, refIso);
  if (d <= 1) return { key: 'latest', label: 'LATEST · LAST 48 HOURS', desc: 'Newest Council rulings, dossiers & launch waves' };
  if (d <= 7) return { key: 'week', label: 'PAST 7 DAYS', desc: 'Recent campaigns, blueprints & empirical receipts' };
  // 'dec' is the rest of the newest document's month, 'earlier' is everything before that month.
  const [year, month] = String(refIso).split('-').map(Number);
  if (String(isoDate || '').startsWith(String(refIso).slice(0, 7))) return { key: 'dec', label: `EARLIER IN ${MONTHS_SHORT[month - 1].toUpperCase()} ${year}`, desc: 'Charters, audits & studies from earlier in the month' };
  const before = month === 1 ? `DEC ${year - 1}` : `${MONTHS_SHORT[month - 2].toUpperCase()} ${year}`;
  return { key: 'earlier', label: `${before} & EARLIER`, desc: 'Early project strategy & historical provenance' };
}

export function sortDocs(list, mode = 'newest') {
  const arr = [...list];
  const typeRank = (d) => DOC_TYPES[d.doc_type]?.order ?? 9;
  const repoRank = (d) => ({ physproof: 0, system: 1, forge: 2, live: 3 }[d.repo] ?? 4);
  if (mode === 'curated') return arr;
  if (mode === 'oldest') {
    return arr.sort((a, b) =>
      String(a.date || '').localeCompare(String(b.date || ''))
      || typeRank(a) - typeRank(b)
      || a.title.localeCompare(b.title)
    );
  }
  if (mode === 'type') {
    return arr.sort((a, b) =>
      typeRank(a) - typeRank(b)
      || String(b.date || '').localeCompare(String(a.date || ''))
      || a.title.localeCompare(b.title)
    );
  }
  if (mode === 'repo') {
    return arr.sort((a, b) =>
      repoRank(a) - repoRank(b)
      || String(b.date || '').localeCompare(String(a.date || ''))
      || typeRank(a) - typeRank(b)
      || a.title.localeCompare(b.title)
    );
  }
  if (mode === 'depth') {
    return arr.sort((a, b) =>
      (b.words || 0) - (a.words || 0)
      || String(b.date || '').localeCompare(String(a.date || ''))
      || a.title.localeCompare(b.title)
    );
  }
  // Default: 'newest' — newest date first, fixed docs ahead of living indexes within same date, then archetype priority
  return arr.sort((a, b) =>
    String(b.date || '').localeCompare(String(a.date || ''))
    || (a.living ? 1 : 0) - (b.living ? 1 : 0)
    || typeRank(a) - typeRank(b)
    || a.title.localeCompare(b.title)
  );
}

// Context-safe lookup map: repo-qualified keys (`${repo}:${path}`) take absolute priority over bare basenames.
const DOC_LOOKUP = new Map();
const DOC_BY_TAG = new Map();
const DOC_BY_PATH = new Map();
const DOC_BY_BASE = new Map();
const ROOT_DOC_NAMES = new Set(['readme.md', 'changelog.md', 'notice.md']);

for (const item of ALL_DOCS) {
  const pathLow = item.path.toLowerCase();
  const baseLow = (item.path.split('/').pop() || '').toLowerCase();
  DOC_LOOKUP.set(`${item.repo}:${pathLow}`, item);
  // A bare name of a file that also stands at the root of the repo means that root file: see rootDoc().
  if (baseLow && !ROOT_DOC_NAMES.has(baseLow) && !DOC_LOOKUP.has(`${item.repo}:${baseLow}`)) {
    DOC_LOOKUP.set(`${item.repo}:${baseLow}`, item);
  }
  if (item.tag && /^(?:CNL|DR)-\d{8}-[A-Z0-9]+$/i.test(item.tag)) {
    DOC_BY_TAG.set(item.tag.toUpperCase(), item);
  }
  if (!DOC_BY_PATH.has(pathLow)) DOC_BY_PATH.set(pathLow, item);
  if (baseLow && !DOC_BY_BASE.has(baseLow)) DOC_BY_BASE.set(baseLow, item);
}

/** The short id of one of the four repos, or '' for a name that is none of them. */
function normalizeCtxRepo(ctxRepo) {
  const k = String(ctxRepo || 'physproof').trim().toLowerCase();
  if (REPO_SLUG[k]) return k;
  if (k === 'lean-os' || k === 'physproof-system' || k === 'soc' || k === 'os') return 'system';
  if (k === 'physproof-live') return 'live';
  if (k === 'physproof-forge') return 'forge';
  if (k === 'metal' || k === 'verified-metal') return 'system';
  return '';
}

/** README.md, CHANGELOG.md or NOTICE.md at the root of a repo. The catalog lists only PhysProof's NOTICE.md. */
function rootDoc(repo, low) {
  const listed = DOC_LOOKUP.get(`${repo}:${low}`);
  if (listed) return listed;
  if (low === 'readme.md') {
    return { kind: 'INDEX', tag: 'README', title: `${REPO_SLUG[repo]} README`, repo, path: 'README.md' };
  }
  if (low === 'changelog.md') {
    return { kind: 'INDEX', tag: 'CHANGELOG', title: `${REPO_SLUG[repo]} Changelog`, repo, path: 'CHANGELOG.md' };
  }
  // physproof-forge has no NOTICE.md of its own.
  if (low === 'notice.md' && repo !== 'forge') {
    return { kind: 'TRUST', tag: 'NOTICE.md', title: `${REPO_SLUG[repo]} Notice`, repo, path: 'NOTICE.md' };
  }
  return null;
}

export function lookupDocByToken(rawToken, ctxRepo = 'physproof') {
  const s = String(rawToken || '').trim().replace(/^\/+/, '');
  if (!s) return null;

  // Explicit repo-prefixed form: `system:TRUST.md`, `forge:docs/README.md`, or `physproof-system/TRUST.md`
  const colonM = /^([a-z0-9_-]+):(.+)$/i.exec(s);
  if (colonM) {
    const r = normalizeCtxRepo(colonM[1]);
    if (!r) return null;
    const pLow = colonM[2].trim().replace(/^\/+/, '').toLowerCase();
    const hit = DOC_LOOKUP.get(`${r}:${pLow}`) || rootDoc(r, pLow);
    if (hit) return hit;
  }
  const slashRepoM = /^(PhysProof|physproof-system|physproof-live|physproof-forge)\/(.+)$/i.exec(s);
  if (slashRepoM) {
    const r = normalizeCtxRepo(slashRepoM[1]);
    const pLow = slashRepoM[2].trim().replace(/^\/+/, '').toLowerCase();
    const hit = DOC_LOOKUP.get(`${r}:${pLow}`) || rootDoc(r, pLow);
    if (hit) return hit;
  }

  const up = s.toUpperCase();
  if (DOC_BY_TAG.has(up)) return DOC_BY_TAG.get(up);

  const low = s.toLowerCase();
  const repo = normalizeCtxRepo(ctxRepo);
  if (!repo) return null;

  // Repo-qualified contextual resolution first (fixes TRUST.md & README.md shadowing!)
  if (DOC_LOOKUP.has(`${repo}:${low}`)) return DOC_LOOKUP.get(`${repo}:${low}`);

  const root = rootDoc(repo, low);
  if (root) return root;
  if (low === 'formalization.yaml') {
    return { kind: 'SPEC', tag: 'YAML', title: 'Corpus Metadata Manifest', repo: 'physproof', path: 'formalization.yaml' };
  }

  if (DOC_BY_PATH.has(low)) return DOC_BY_PATH.get(low);
  if (DOC_BY_BASE.has(low)) return DOC_BY_BASE.get(low);
  return null;
}

export function searchDocsCatalog({ q = '', repo = '', kind = '', docType = '', panel = '', sort = '', limit = 50 } = {}) {
  const qTokens = String(q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rFilter = repo ? normalizeCtxRepo(repo) : '';
  if (repo && !rFilter) return [];
  // The tools call the index documents 'idx'.
  const kFilter = String(kind || '').trim().toUpperCase().replace(/^IDX$/, 'INDEX');
  const dtFilter = String(docType || '').trim().toLowerCase();
  const pFilter = String(panel || '').trim().toLowerCase();
  const maxN = Math.max(1, Number(limit) || 50);

  const out = [];
  for (const doc of ALL_DOCS) {
    if (rFilter && doc.repo !== rFilter) continue;
    if (kFilter && doc.kind !== kFilter) continue;
    if (dtFilter && doc.doc_type !== dtFilter) continue;
    if (pFilter && pFilter !== 'all' && !doc.panels.includes(pFilter)) continue;
    if (qTokens.length) {
      const tm = DOC_TYPES[doc.doc_type];
      const hay = `${doc.tag} ${doc.ref_id} ${doc.title} ${doc.summary} ${doc.signal} ${doc.date} ${doc.doc_type} ${tm?.fullLabel || ''} ${doc.repo} ${doc.repo_slug} ${doc.path} ${doc.kind} ${doc.panels.join(' ')}`.toLowerCase();
      if (!qTokens.every((t) => hay.includes(t))) continue;
    }
    out.push(doc);
  }
  const ordered = sort ? sortDocs(out, sort) : out;
  return ordered.slice(0, maxN);
}
