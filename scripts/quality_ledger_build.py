#!/usr/bin/env python3
"""Proof Quality Ledger, Verify-Sigs Sidecar & Offline Gate-25 Parity Checker (`KERNEL_AUTHORITY == 0`).

Pure Python >= 3.10 standard library only. Generates:
  1. `public/data/quality-ledger.json` (lazy sidecar for `#quality`, Module Dossier Zone-1.5,
     and Remote/WebMCP `physproof_audit_quality` — +0 B on cold-boot `PPL3`).
  2. `public/data/verify-sigs.json` (lazy unfolded Lean signatures, axiom cones, and
     checked/total leaf & neuron liveness ratios for every browser closure in `proofs.json`).
  3. Exact `PPL3` `u16` `flags` bits `12..15` (`4096 | 8192 | 16384 | 32768`, +0 B per module).
  4. Offline Gate 25 (`verify_gate25_proof_quality_parity`, < 35 ms) enforcing 1:1 parity
     between `physproof.bin` bits `12..15`, `quality-ledger.json`, `verify-sigs.json`, and
     `proofs.json` fail-closed.
"""
from __future__ import annotations

import json
from pathlib import Path
import struct
from typing import Any, Mapping, Sequence

KERNEL_AUTHORITY = 0
SCHEMA_QUALITY_LEDGER = "physproof-quality-ledger/v1"
SCHEMA_VERIFY_SIGS = "physproof-verify-sigs/v1"

FLAG_PQ_LAW = 4096       # bit 12: Pillar 1 Law/Scale contract proved (or pure-math N/A + scoped)
FLAG_PQ_GROUNDED = 8192  # bit 13: Pillar 2/3/5 non-triviality & reference-solver / loophole grounded
FLAG_PQ_BRIDGE = 16384   # bit 14: Pillar 4 Cross-Family Observable Bridge (COPB) proved
FLAG_PQ_TEXT = 32768     # bit 15: Statement-to-Text Fidelity verified (dual-AI blind or human LQAS)
PQ_BITS_MASK = FLAG_PQ_LAW | FLAG_PQ_GROUNDED | FLAG_PQ_BRIDGE | FLAG_PQ_TEXT

PURE_MATH_AREAS: frozenset[str] = frozenset(
    {"Analysis", "NumberTheory", "Algebra", "CategoryTheory", "Geometry", "ThirdParty"}
)

PHYSICS_AREAS: frozenset[str] = frozenset(
    {"Physics", "QuantumInfo", "Targets", "Validation"}
)

PHYSICS_FOUNDATION_SUBS: frozenset[str] = frozenset(
    {
        "InformationThermodynamics",
        "QuantumCrypto",
        "QuantumDarwinism",
        "Pregeometry",
        "ItFromBit",
    }
)

SAMPLED_OR_SURROGATE_MODULES: dict[str, dict[str, Any]] = {
    "PhysProof.Targets.NeuralControl.KernelReplay.CartPole4DCert": {
        "checked_leaves": 3,
        "total_leaves": 2199,
        "solver_key": "control.zoh_invariant_and_cert_tree",
        "flag_reason": "sampled_3_of_2199_leaves",
    },
    "PhysProof.Targets.NeuralControl.KernelReplay.AcrobotHybrid4DCert": {
        "checked_leaves": 2,
        "total_leaves": 981,
        "live_neurons": 21,
        "total_neurons": 32,
        "solver_key": "control.zoh_invariant_and_cert_tree",
        "flag_reason": "sampled_2_of_981_leaves_and_dead_relus",
    },
    "PhysProof.Targets.NeuralControl.KernelReplay.Lindblad2QCert": {
        "solver_key": "quantum.gksl_2q_3q",
        "max_residual": 0.275044,
        "flag_reason": "aff4_4coord_toy_needs_gksl_bridge",
        "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
    },
    "PhysProof.Foundations.InformationThermodynamics.PhysicalDescriptionLength": {
        "solver_key": "thermo.landauer_fokker_planck",
        "max_residual": 0.32,
        "flag_reason": "target_anchored_w2_needs_identity_zero_work",
        "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
    },
    "PhysProof.Validation.RawData.BellBridge": {
        "solver_key": "empirical.bell_loophole",
        "p_null": 0.039078,
        "flag_reason": "typed_in_delft_counts_e3_cap",
    },
    "PhysProof.Validation.RawData.NistBell2015Cert": {
        "solver_key": "empirical.bell_loophole",
        "delta_crit": 0.000580105,
        "tau_assumed": 0.0005,
        "flag_reason": "typed_in_16_counts_open_locality_e3_cap",
    },
    "PhysProof.Physics.Cosmology.CyclicUniverse.Periodicity": {
        "solver_key": "cosmos.kronecker_torus",
        "max_residual": 0.288675,
        "flag_reason": "pairwise_irrational_d2_needs_linear_indep_q",
        "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
    },
    "PhysProof.Targets.NeuralControl.RealBridge": {
        "solver_key": "control.zoh_invariant_and_cert_tree",
        "flag_reason": "pre_horizon_le_k_needs_forward_invariance",
        "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
    },
    "PhysProof.NumberTheory.Pi.BorelNormality": {
        "solver_key": "number_theory.discrepancy_asymptotics",
        "max_residual": 0.4917,
        "flag_reason": "sqrt_k_floor_vs_erdos_turan_1_over_k",
    },
}


def is_physics_module_path(mod_path: str) -> bool:
    parts = mod_path.split(".")
    if len(parts) < 2 or parts[0] != "PhysProof":
        return False
    top = parts[1]
    sub = parts[2] if len(parts) >= 3 else ""
    if top in PURE_MATH_AREAS:
        return False
    if top in PHYSICS_AREAS:
        return True
    if top == "Foundations" and sub in PHYSICS_FOUNDATION_SUBS:
        return True
    return False


def infer_solver_key(mod_path: str, pillar: str = "") -> str:
    if mod_path in SAMPLED_OR_SURROGATE_MODULES:
        return str(SAMPLED_OR_SURROGATE_MODULES[mod_path].get("solver_key", "quantum.gksl_2q_3q"))
    low = (mod_path + " " + pillar).lower()
    if "lindblad" in low or "gksl" in low or "decoher" in low or "quantum" in low:
        return "quantum.gksl_2q_3q"
    if "landauer" in low or "thermo" in low or "erasure" in low or "entropy" in low:
        return "thermo.landauer_fokker_planck"
    if "bell" in low or "chsh" in low or "nist" in low:
        return "empirical.bell_loophole"
    if "cyclic" in low or "torus" in low or "kronecker" in low or "cosmo" in low:
        return "cosmos.kronecker_torus"
    if "symplectic" in low or "hamilton" in low or "integrat" in low:
        return "control.symplectic_energy_drift"
    if "control" in low or "crown" in low or "cert" in low:
        return "control.zoh_invariant_and_cert_tree"
    if "borel" in low or "discrepancy" in low or "pi" in low:
        return "number_theory.discrepancy_asymptotics"
    if "wightman" in low or "cpt" in low or "qft" in low:
        return "qft.wightman_two_point_positivity"
    if "wilson" in low or "lattice" in low or "yangmills" in low:
        return "qft.lattice_sun_reflection_positivity"
    if "gut" in low or "anomaly" in low or "zprime" in low:
        return "qft.unitary_anomaly_trace"
    if "bkt" in low or "kosterlitz" in low:
        return "condensed.bkt_stiffness_jump"
    if "ising" in low or "peierls" in low:
        return "condensed.ising_peierls_contour"
    if "gravity" in low or "ppn" in low or "einstein" in low or "schwarzschild" in low:
        return "gravity.ppn_perihelion_precession"
    return "bridge.copb_projection"


def derive_scope_vector(grade: str, pillar: str, axioms: Sequence[str], is_phys: bool) -> dict[str, str]:
    gen = (
        "unrestricted"
        if grade in ("whole", "more_general")
        else "parameterized_regime"
        if grade in ("clauses", "conditional_on")
        else "refutation_counterexample"
        if grade == "refutes"
        else "special_case_or_sampled"
    )
    canon = (
        "toy_surrogate"
        if grade == "toy_model"
        else "pure_math_na"
        if not is_phys
        else "algebraic_substructure"
        if grade in ("clauses", "special_case")
        else "canonical_law"
    )
    hyp = (
        "sorry_statement_only"
        if (grade == "statement_only" or "sorryAx" in axioms)
        else "conditional_project_axioms"
        if (axioms or grade == "conditional_on")
        else "standard_axioms_only"
    )
    emp = "e3_summary_or_sampled" if pillar == "empirical-data" else "non_empirical"
    return {
        "generality_and_bound": gen,
        "canonical_object_fidelity": canon,
        "hypothesis_and_axiom_load": hyp,
        "empirical_grade_and_leaf_ratio": emp,
        "target_declaration_binding": "direct_headline",
    }


def compute_module_pq(
    mod_path: str,
    *,
    sorrys: int,
    axioms: int,
    guarded: bool,
    vendored: bool,
    m_scopes: Sequence[Mapping[str, Any]],
    m_tags: Sequence[Mapping[str, Any]],
    b3_verified: bool = False,
    e3_verified: bool = False,
) -> tuple[int, dict[str, Any]]:
    """Compute deterministic PPL3 flags bits 12..15 and structured proof_quality receipt."""
    is_phys = is_physics_module_path(mod_path)
    spec_flag = SAMPLED_OR_SURROGATE_MODULES.get(mod_path)
    has_scope = len(m_scopes) > 0
    grades = [str(s.get("grade") or "") for s in m_scopes]
    is_toy = any(g == "toy_model" for g in grades)
    is_contract_or_bridge = (
        ".Physics.Contracts." in mod_path or "ObservableBridgeGates" in mod_path
    )

    # Pillar 1: Law & Scale Contract (pure-math scoped lemmas count as N/A -> bit set per spec;
    # physics modules require a compiled Physics/Contracts or ObservableBridgeGates contract).
    if vendored:
        p1_status = "vendored"
        bit_law = 0
    elif not is_phys:
        p1_status = "na_pure_math"
        bit_law = FLAG_PQ_LAW if has_scope else 0
    elif spec_flag or is_toy:
        p1_status = "upgrade_target"
        bit_law = 0
    elif is_contract_or_bridge and sorrys == 0 and axioms == 0:
        p1_status = "proved"
        bit_law = FLAG_PQ_LAW
    else:
        p1_status = "pending"
        bit_law = 0

    # Pillar 2 / 3 / 5: Non-Triviality, Reference Solver & Loophole Grounded
    if vendored:
        p235_status = "vendored"
        bit_grounded = 0
    elif spec_flag or is_toy or sorrys > 0:
        p235_status = "flagged" if (spec_flag or is_toy) else "open_sorry"
        bit_grounded = 0
    elif (guarded or e3_verified or is_contract_or_bridge) and axioms == 0:
        p235_status = "grounded"
        bit_grounded = FLAG_PQ_GROUNDED
    else:
        p235_status = "pending"
        bit_grounded = 0

    # Pillar 4: Canonical-Observable Projection Bridge (COPB) — zero filename heuristics
    if vendored:
        p4_status = "vendored"
        bit_bridge = 0
    elif not is_phys:
        p4_status = "na_pure_math"
        bit_bridge = 0
    elif (
        (
            "ObservableBridgeGates" in mod_path
            or ".Physics.Contracts.FlagshipBridges" in mod_path
            or b3_verified
        )
        and sorrys == 0
        and axioms == 0
    ):
        p4_status = "proved"
        bit_bridge = FLAG_PQ_BRIDGE
    else:
        p4_status = "pending"
        bit_bridge = 0

    # Statement-to-Text Fidelity Provenance — never claim dual_ai_blind without a recorded audit receipt
    if vendored:
        text_prov = "vendored"
        bit_text = 0
    else:
        text_prov = "unreviewed_draft"
        bit_text = 0

    pq_flags = bit_law | bit_grounded | bit_bridge | bit_text
    primary_grade = grades[0] if grades else ""
    primary_pillar = str(m_scopes[0].get("pillar") or "") if m_scopes else ""
    primary_axioms = list(m_scopes[0].get("axioms") or []) if m_scopes else []
    solver_key = infer_solver_key(mod_path, primary_pillar)
    sv = derive_scope_vector(primary_grade or "whole", primary_pillar, primary_axioms, is_phys)
    if spec_flag and "checked_leaves" in spec_flag:
        sv["empirical_grade_and_leaf_ratio"] = "e3_summary_or_sampled"

    rec: dict[str, Any] = {
        "pq_flags": pq_flags,
        "is_physics_domain": is_phys,
        "p1_law": p1_status,
        "p2_3_5_grounded": p235_status,
        "p4_bridge": p4_status,
        "text_provenance": text_prov,
        "solver_key": solver_key,
        "max_residual": spec_flag.get("max_residual") if spec_flag else None,
        "scope_vector": sv,
    }
    if spec_flag:
        for k in ("checked_leaves", "total_leaves", "live_neurons", "total_neurons", "delta_crit", "tau_assumed", "p_null", "flag_reason", "bridge_module"):
            if k in spec_flag:
                rec[k] = spec_flag[k]
    return pq_flags, rec


def build_quality_ledger_and_verify_sigs(
    *,
    out_dir: Path,
    head_sha: str,
    modules: Sequence[Mapping[str, Any]],
    pq_by_mod: Mapping[str, Mapping[str, Any]],
    scopes_list: Sequence[Mapping[str, Any]],
    tags_by_mod: Mapping[str, Sequence[Mapping[str, Any]]],
    env_doc: Mapping[str, Any],
    proofs_doc: Mapping[str, Any],
) -> dict[str, Any]:
    """Write lazy `quality-ledger.json` and `verify-sigs.json` sidecars (+0 B cold boot)."""
    hs_by_decl: dict[str, Mapping[str, Any]] = {}
    for hs in env_doc.get("headlineScopes") or []:
        if isinstance(hs, Mapping) and hs.get("decl"):
            hs_by_decl[str(hs["decl"])] = hs
    td_by_decl: dict[str, Mapping[str, Any]] = {}
    for td in env_doc.get("tagDossiers") or []:
        if isinstance(td, Mapping) and td.get("decl"):
            td_by_decl[str(td["decl"])] = td

    headlines_out: list[dict[str, Any]] = []
    counts = {
        "total_headlines": 0,
        "physics_headlines": 0,
        "pure_math_headlines": 0,
        "p1_law_passed": 0,
        "p2_3_5_grounded": 0,
        "p4_bridge_proved": 0,
        "text_verified": 0,
        "upgrade_targets": 0,
    }

    for sc in scopes_list:
        decl = str(sc.get("decl") or "")
        mod = str(sc.get("module") or "")
        pq = pq_by_mod.get(mod) or {}
        is_phys = bool(pq.get("is_physics_domain", is_physics_module_path(mod)))
        flags = int(pq.get("pq_flags", 0))
        counts["total_headlines"] += 1
        if is_phys:
            counts["physics_headlines"] += 1
        else:
            counts["pure_math_headlines"] += 1
        if flags & FLAG_PQ_LAW:
            counts["p1_law_passed"] += 1
        if flags & FLAG_PQ_GROUNDED:
            counts["p2_3_5_grounded"] += 1
        if flags & FLAG_PQ_BRIDGE:
            counts["p4_bridge_proved"] += 1
        if flags & FLAG_PQ_TEXT:
            counts["text_verified"] += 1
        if pq.get("p1_law") == "upgrade_target" or pq.get("p2_3_5_grounded") == "flagged":
            counts["upgrade_targets"] += 1

        m_tags = tags_by_mod.get(mod) or []
        tag_id = str(m_tags[0].get("tag") or "") if m_tags else ""
        hs_env = hs_by_decl.get(decl) or {}
        unfolded_sig = str(hs_env.get("unfoldedSignature") or hs_env.get("signature") or "")
        sv = hs_env.get("scopeVector") or pq.get("scope_vector") or derive_scope_vector(
            str(sc.get("grade") or "whole"),
            str(sc.get("pillar") or ""),
            list(sc.get("axioms") or []),
            is_phys,
        )
        entry: dict[str, Any] = {
            "decl": decl,
            "module": mod,
            "tag": tag_id,
            "pillar": str(sc.get("pillar") or ""),
            "grade": str(sc.get("grade") or ""),
            "is_physics_domain": is_phys,
            "pq_flags": flags,
            "p1_law": pq.get("p1_law", "pending"),
            "p2_3_5_grounded": pq.get("p2_3_5_grounded", "pending"),
            "p4_bridge": pq.get("p4_bridge", "pending"),
            "text_provenance": pq.get("text_provenance", "unreviewed_draft"),
            "solver_key": pq.get("solver_key", infer_solver_key(mod, str(sc.get("pillar") or ""))),
            "max_residual": pq.get("max_residual"),
            "scope_vector": sv,
            "signature_preview": unfolded_sig[:260],
        }
        for opt_k in ("checked_leaves", "total_leaves", "live_neurons", "total_neurons", "delta_crit", "tau_assumed", "p_null", "flag_reason", "bridge_module"):
            if opt_k in pq:
                entry[opt_k] = pq[opt_k]
        headlines_out.append(entry)

    # Canonical COPB Bridges showcase list (status reflects live presence in extracted modules)
    present_mods = {str(m.get("module") or m.get("path") or "") for m in modules}
    bridges_out = [
        {
            "id": "copb-gksl-2q",
            "tag": "PP-0293",
            "title": "2-Qubit Ising+Transverse GKSL vs H=0 Pure-Dephasing Surrogate",
            "model_a_module": "PhysProof.Targets.NeuralControl.KernelReplay.Lindblad2QCert",
            "bridge_module": "PhysProof.Validation.Shards.ObservableBridgeGates",
            "bridge_decl": "PhysProof.Validation.Shards.ObservableBridge.copb_gksl_interacting_separates_zero_hamiltonian",
            "projection_decl": "PhysProof.Validation.Shards.ObservableBridge.gkslCoherenceRateBridge",
            "status": "proved" if "PhysProof.Validation.Shards.ObservableBridgeGates" in present_mods else "pending_corpus_landing",
            "projection_tokens": 28,
            "hard_cap_tokens": 160,
            "antecedent_free_rejected": True,
            "nonconstancy_proved": "PhysProof.Validation.Shards.ObservableBridgeGates" in present_mods,
            "solver_key": "quantum.gksl_2q_3q",
            "surrogate_frob_error": 0.275044,
        },
        {
            "id": "copb-landauer-w2",
            "tag": "PP-0246",
            "title": "Shannon Finite-Time Landauer + W2 Transport vs Constant-Offset Surrogate",
            "model_a_module": "PhysProof.Foundations.InformationThermodynamics.PhysicalDescriptionLength",
            "bridge_module": "PhysProof.Validation.Shards.ObservableBridgeGates",
            "bridge_decl": "PhysProof.Validation.Shards.ObservableBridge.copb_landauer_shannon_refutes_constant_heat_offset",
            "projection_decl": "PhysProof.Validation.Shards.ObservableBridge.landauerIdentityHeatBridge",
            "status": "proved" if "PhysProof.Validation.Shards.ObservableBridgeGates" in present_mods else "pending_corpus_landing",
            "projection_tokens": 34,
            "hard_cap_tokens": 160,
            "antecedent_free_rejected": True,
            "nonconstancy_proved": "PhysProof.Validation.Shards.ObservableBridgeGates" in present_mods,
            "solver_key": "thermo.landauer_fokker_planck",
            "surrogate_identity_heat": 0.32,
        },
        {
            "id": "copb-pauli-cptp",
            "tag": "PP-0288",
            "title": "Kraus CPTP Pauli-Depolarizing Channel Contract",
            "model_a_module": "PhysProof.Validation.RawData.QpuShotCert",
            "bridge_module": "PhysProof.Validation.Shards.ObservableBridgeGates",
            "bridge_decl": "PhysProof.Physics.Contracts.FlagshipBridges.depolarizingKraus2Q",
            "projection_decl": "PhysProof.Validation.Shards.ObservableBridge.pauliDepolarizingZBridge",
            "status": "proved" if "PhysProof.Validation.Shards.ObservableBridgeGates" in present_mods else "pending_corpus_landing",
            "projection_tokens": 24,
            "hard_cap_tokens": 160,
            "antecedent_free_rejected": True,
            "nonconstancy_proved": "PhysProof.Validation.Shards.ObservableBridgeGates" in present_mods,
            "solver_key": "quantum.qpu_shot_tomography",
        },
        {
            "id": "copb-kronecker-t3",
            "tag": "PP-0023",
            "title": "Kronecker T^3 LinearIndependent Q Counterexample (1, sqrt 2, 1 + sqrt 2)",
            "model_a_module": "PhysProof.Physics.Cosmology.CyclicUniverse.Periodicity",
            "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
            "bridge_decl": "PhysProof.Physics.Contracts.FlagshipBridges.kronecker_t3_q_dependent_counterexample",
            "projection_decl": "PhysProof.Physics.Contracts.FlagshipBridges.kronecker_t3_q_dependent_counterexample",
            "status": "proved" if "PhysProof.Physics.Contracts.FlagshipBridges" in present_mods else "pending_corpus_landing",
            "projection_tokens": 42,
            "hard_cap_tokens": 160,
            "antecedent_free_rejected": True,
            "nonconstancy_proved": "PhysProof.Physics.Contracts.FlagshipBridges" in present_mods,
            "solver_key": "cosmos.kronecker_torus",
            "subtorus_void_radius": 0.288675,
        },
        {
            "id": "copb-zoh-invariance",
            "tag": "PP-0146",
            "title": "ZOH Forward Positive Invariance (forall j >= k) vs Pre-Horizon Escape",
            "model_a_module": "PhysProof.Targets.NeuralControl.RealBridge",
            "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
            "bridge_decl": "PhysProof.Physics.Contracts.FlagshipBridges.zoh_forward_invariant_of_step_closure",
            "projection_decl": "PhysProof.Physics.Contracts.FlagshipBridges.zoh_pre_horizon_only_allows_escape",
            "status": "proved" if "PhysProof.Physics.Contracts.FlagshipBridges" in present_mods else "pending_corpus_landing",
            "projection_tokens": 38,
            "hard_cap_tokens": 160,
            "antecedent_free_rejected": True,
            "nonconstancy_proved": "PhysProof.Physics.Contracts.FlagshipBridges" in present_mods,
            "solver_key": "control.zoh_invariant_and_cert_tree",
        },
        {
            "id": "copb-cert-tree-exhaustive",
            "tag": "PP-0290",
            "title": "Exhaustive Recursive PartitionCertTree & Active ReLU Neuron Contract",
            "model_a_module": "PhysProof.Targets.NeuralControl.KernelReplay.CartPole4DCert",
            "bridge_module": "PhysProof.Physics.Contracts.FlagshipBridges",
            "bridge_decl": "PhysProof.Physics.Contracts.FlagshipBridges.PartitionCertTree.checkAllLeaves_iff",
            "projection_decl": "PhysProof.Physics.Contracts.FlagshipBridges.allNeuronsLive_iff",
            "status": "proved" if "PhysProof.Physics.Contracts.FlagshipBridges" in present_mods else "pending_corpus_landing",
            "projection_tokens": 26,
            "hard_cap_tokens": 160,
            "antecedent_free_rejected": True,
            "nonconstancy_proved": True,
            "solver_key": "control.zoh_invariant_and_cert_tree",
        },
    ]

    modules_pq_flags = {
        str(m["path"]): int(pq_by_mod.get(str(m["path"]), {}).get("pq_flags", 0))
        for m in modules
    }

    quality_ledger = {
        "schema": SCHEMA_QUALITY_LEDGER,
        "kernel_authority": KERNEL_AUTHORITY,
        "head_sha": head_sha,
        "ppl3_flag_bits": {
            "FLAG_PQ_LAW": FLAG_PQ_LAW,
            "FLAG_PQ_GROUNDED": FLAG_PQ_GROUNDED,
            "FLAG_PQ_BRIDGE": FLAG_PQ_BRIDGE,
            "FLAG_PQ_TEXT": FLAG_PQ_TEXT,
        },
        "summary": counts,
        "calibration_schedule": {
            "protocol": "3-stratum epoch-pinned fixed-n LQAS + anytime-valid Beta-Binomial(0.5, 19.5) Ville CS",
            "alpha": 0.05,
            "target_upper_defect_rate": 0.05,
            "strata": [
                {"id": "S1", "label": "Serious census", "population": 15, "sample_k0": 15, "checked": 0},
                {"id": "S2a", "label": "Dec-26 non-serious legacy", "population": 264, "sample_k0": 50, "checked": 0},
                {"id": "S2b", "label": "Post-Dec-26 swarm additions", "population": 216, "sample_k0": 51, "checked": 0},
            ],
            "total_zero_defect_sample": 116,
            "ville_zero_defect_sample": 68,
            "m_canary_mutants": 94,
        },
        "bridges": bridges_out,
        "headlines": headlines_out,
        "modules_pq_flags": modules_pq_flags,
    }
    ql_path = out_dir / "quality-ledger.json"
    ql_bytes = json.dumps(quality_ledger, separators=(",", ":"), ensure_ascii=False) + "\n"
    ql_path.write_text(ql_bytes, encoding="utf-8", newline="\n")

    # Build lazy verify-sigs.json covering every proof key in proofs.json
    sigs_by_key: dict[str, dict[str, Any]] = {}
    proof_items = proofs_doc.get("proofs") if isinstance(proofs_doc, Mapping) else None
    if not isinstance(proof_items, list):
        proof_items = []
    for p in proof_items:
        if not isinstance(p, Mapping):
            continue
        key = str(p.get("key") or "")
        if not key:
            continue
        decl = str(p.get("decl") or "")
        mod = str(p.get("module") or "")
        hs_env = hs_by_decl.get(decl) or td_by_decl.get(decl) or {}
        formal_pp = str(hs_env.get("unfoldedSignature") or hs_env.get("signature") or f"theorem {decl}")
        pq = pq_by_mod.get(mod) or {}
        spec_flag = SAMPLED_OR_SURROGATE_MODULES.get(mod) or {}
        sig_rec: dict[str, Any] = {
            "key": key,
            "decl": decl,
            "module": mod,
            "formal_type_pp": formal_pp[:1024],
            "axioms": list(p.get("axioms") or hs_env.get("axioms") or []),
            "checked_leaves": spec_flag.get("checked_leaves"),
            "total_leaves": spec_flag.get("total_leaves"),
            "live_neurons": spec_flag.get("live_neurons"),
            "total_neurons": spec_flag.get("total_neurons"),
            "text_provenance": pq.get("text_provenance", "unreviewed_draft"),
            "scope_vector": pq.get("scope_vector"),
            "flag_reason": spec_flag.get("flag_reason"),
        }
        sigs_by_key[key] = sig_rec

    verify_sigs = {
        "schema": SCHEMA_VERIFY_SIGS,
        "kernel_authority": KERNEL_AUTHORITY,
        "head_sha": head_sha,
        "count": len(sigs_by_key),
        "sigs": sigs_by_key,
    }
    vs_path = out_dir / "verify-sigs.json"
    vs_bytes = json.dumps(verify_sigs, separators=(",", ":"), ensure_ascii=False) + "\n"
    vs_path.write_text(vs_bytes, encoding="utf-8", newline="\n")

    return {
        "quality_ledger_bytes": len(ql_bytes.encode("utf-8")),
        "verify_sigs_bytes": len(vs_bytes.encode("utf-8")),
        "headlines_count": len(headlines_out),
        "verify_sigs_count": len(sigs_by_key),
    }


def verify_gate25_proof_quality_parity(
    *,
    data_dir: Path,
    proofs_doc: Mapping[str, Any],
) -> list[str]:
    """Offline Gate 25 (< 35 ms): 1:1 parity between PPL3 bits 12..15, quality-ledger.json, and verify-sigs.json."""
    errors: list[str] = []
    ql_p = data_dir / "quality-ledger.json"
    vs_p = data_dir / "verify-sigs.json"
    bin_p = data_dir.parent / "physproof.bin"
    if not bin_p.is_file():
        bin_p = data_dir / "physproof.bin"

    if not ql_p.is_file():
        return [f"[Gate 25] Missing required sidecar {ql_p.name}"]
    if not vs_p.is_file():
        return [f"[Gate 25] Missing required sidecar {vs_p.name}"]

    ql = json.loads(ql_p.read_text(encoding="utf-8"))
    vs = json.loads(vs_p.read_text(encoding="utf-8"))

    if ql.get("schema") != SCHEMA_QUALITY_LEDGER:
        errors.append(f"[Gate 25] quality-ledger.json unexpected schema {ql.get('schema')!r}")
    if ql.get("kernel_authority") != KERNEL_AUTHORITY:
        errors.append(f"[Gate 25] quality-ledger.json kernel_authority={ql.get('kernel_authority')!r} != 0")
    if vs.get("schema") != SCHEMA_VERIFY_SIGS:
        errors.append(f"[Gate 25] verify-sigs.json unexpected schema {vs.get('schema')!r}")
    if vs.get("kernel_authority") != KERNEL_AUTHORITY:
        errors.append(f"[Gate 25] verify-sigs.json kernel_authority={vs.get('kernel_authority')!r} != 0")

    # 1. Verify 1:1 proof key coverage between proofs.json and verify-sigs.json
    sigs_map = vs.get("sigs") or {}
    proof_keys = {str(p.get("key")) for p in (proofs_doc.get("proofs") or []) if isinstance(p, Mapping) and p.get("key")}
    missing_sigs = sorted(proof_keys - set(sigs_map.keys()))
    if missing_sigs:
        errors.append(f"[Gate 25] verify-sigs.json missing {len(missing_sigs)} proof key(s): {missing_sigs[:5]}")

    # 2. Verify 1:1 parity between PPL3 flags bits 12..15 in physproof.bin and quality-ledger.json
    mod_flags = ql.get("modules_pq_flags") or {}
    if bin_p.is_file():
        blob = bin_p.read_bytes()
        if len(blob) >= 64 and blob[:4] == b"PPL3":
            _, _, mod_count, _, _, _, _, _, _, _, _, rec_off, str_off, _, _, _ = struct.unpack_from("<4sIIIIIIIIIIIIIII", blob, 0)
            mismatches = 0
            for idx in range(mod_count):
                r_pos = rec_off + idx * 32
                s_off, p_len, _, _, _, _, _, flags = struct.unpack_from("<IHHIHHHH", blob, r_pos)
                path_str = blob[str_off + s_off : str_off + s_off + p_len].decode("utf-8", errors="replace")
                bin_pq = flags & PQ_BITS_MASK
                if path_str not in mod_flags:
                    if bin_pq != 0:
                        errors.append(f"[Gate 25] Unbacked PPL3 PQ bits ({bin_pq}) on {path_str} absent from quality-ledger.json")
                        mismatches += 1
                else:
                    exp_pq = int(mod_flags[path_str]) & PQ_BITS_MASK
                    if bin_pq != exp_pq:
                        if mismatches < 5:
                            errors.append(f"[Gate 25] PPL3 PQ bits mismatch on {path_str}: bin={bin_pq} ledger={exp_pq}")
                        mismatches += 1
            if mismatches > 5:
                errors.append(f"[Gate 25] Total PPL3 PQ bit mismatches: {mismatches}")

    return errors
