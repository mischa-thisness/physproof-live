#!/usr/bin/env python3
"""Engine 2B merger, graph topology, PPLG v2 packer, lazy /dossier-<area>.json shards,
and Step 2 Dual Zero-Token Discovery Funnels (Funnel A + Funnel B).

Strictly 100% offline and zero-PII. Imported by scripts/extract_physproof.py.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import math
import random
import re
import struct
import subprocess
from collections import Counter, defaultdict, deque
from pathlib import Path
from typing import Any, Iterable

import empirical_grades

SYNTHETIC_DOI_RE = re.compile(r"^10\.0000/", re.I)

BRIDGE_TIER_TO_NUM: dict[str, int] = {
    "B0": 0,
    "B1": 1,
    "B2a": 2,
    "B2b": 3,
    "B3": 4,
}
EMPIRICAL_TIER_TO_NUM: dict[str, int] = {
    "E0": 0,
    "E1": 1,
    "E2": 2,
    "E3": 3,
    "E4": 4,
    "E3.5": 5,  # Off-kernel GPU / split-kernel pipeline tier (class_c_empirical_unverified_by_kernel)
}

CANONICAL_PILLARS: tuple[str, ...] = (
    "operator-spectral",     # P1 (0)
    "quantum-info",          # P2 (1)
    "qft-gauge-geometry",    # P3 (2)
    "many-body-condensed",   # P4 (3)
    "classical-pde",         # P5 (4)
    "gravity-holography",    # P6 (5)
    "compute-info-silicon",  # P7 (6)
    "number-theory-zeta",    # P8 (7)
    "empirical-epistemic",   # P9 (8)
)
PILLAR_TO_IDX: dict[str, int] = {p: i for i, p in enumerate(CANONICAL_PILLARS)}
UNIFICATION_ROLES: tuple[str, ...] = (
    "domain_theorem",    # 0
    "pillar_spine",      # 1
    "dyadic_bridge",     # 2
    "triadic_nexus",     # 3
    "plumbing_or_gate",  # 4
)
ROLE_TO_IDX: dict[str, int] = {r: i for i, r in enumerate(UNIFICATION_ROLES)}
NOVELTY_POINTS: dict[str, float] = {
    "first_known_formalization": 7.0,
    "first_in_lean4": 5.0,
    "stronger_or_cleaner": 4.0,
    "independent_reformalization": 3.0,
    "upstream_port": 2.0,
    "scaffolding_or_toy": 0.0,
}

# Canonical (w_P, w_C, w_I) barycentric priors per pillar
PILLAR_SIMPLEX_PRIORS: dict[str, tuple[float, float, float]] = {
    "operator-spectral": (0.54, 0.14, 0.32),
    "quantum-info": (0.34, 0.22, 0.44),
    "qft-gauge-geometry": (0.76, 0.10, 0.14),
    "many-body-condensed": (0.62, 0.14, 0.24),
    "classical-pde": (0.58, 0.30, 0.12),
    "gravity-holography": (0.56, 0.10, 0.34),
    "compute-info-silicon": (0.30, 0.38, 0.32),
    "number-theory-zeta": (0.22, 0.46, 0.32),
    "empirical-epistemic": (0.42, 0.30, 0.28),
}


def infer_canonical_pillar(mpath: str, mod_scopes: list[dict[str, Any]] | None = None) -> str:
    """Deterministically map any corpus module to its canonical <=20-char GUT-PCI Pillar (P1..P9)."""
    if mod_scopes:
        for sc in mod_scopes:
            pil = str(sc.get("pillar") or "")
            if pil in PILLAR_TO_IDX:
                return pil
    if mpath.startswith("EllipticPdes.") or mpath.startswith("PhysProof.Mathlib."):
        return "operator-spectral"
    if mpath in ("PhysProof", "PhysProof.All", "PhysProof.Linter") or mpath.startswith(
        ("PhysProof.Validation.", "PhysProof.Util.", "PhysProof.Axioms.")
    ):
        return "empirical-epistemic"
    if mpath.startswith(("PhysProof.Foundations.Metatheory.", "PhysProof.Foundations.ProofEconomy.", "PhysProof.Foundations.Interpretability.", "PhysProof.Foundations.Awareness.", "PhysProof.Foundations.Cognition.")):
        return "empirical-epistemic"
    if mpath.startswith(("PhysProof.ThirdParty.DeepMind.Lean4Lean", "PhysProof.ThirdParty.DeepMind.Chaitin")):
        return "empirical-epistemic"
    if mpath.startswith(("PhysProof.NumberTheory.", "PhysProof.Combinatorics.", "PhysProof.ThirdParty.DeepMind.BerryKeatingDilation")) or mpath == "PhysProof.Targets.RiemannHypothesis":
        return "number-theory-zeta"
    if mpath.startswith("PhysProof.Analysis.ComplexAnalysis.") and any(
        k in mpath for k in ("Hadamard", "Residue", "Zeta", "Rouche", "Argument", "Phragmen", "Jensen", "Cartan", "BorelCaratheodory", "Mertens")
    ):
        return "number-theory-zeta"
    if mpath.startswith(("PhysProof.QuantumInfo.", "PhysProof.Foundations.QuantumDarwinism.", "PhysProof.Foundations.QuantumCrypto.", "PhysProof.ThirdParty.DeepMind.PaperLib.InformationTheory")) or any(
        k in mpath for k in (".QACParity", ".QMA")
    ):
        return "quantum-info"
    if mpath.startswith(("PhysProof.Physics.CondensedMatter.", "PhysProof.Analysis.CoulombForm.", "PhysProof.Computable.", "PhysProof.Targets.Grid", "PhysProof.ThirdParty.DeepMind.DobrushinSokal", "PhysProof.ThirdParty.DeepMind.QuantumSpinKMS")) or mpath.endswith((".FKCRTBridge", ".GridState", ".GridEntropy", ".FermionSineDPP")):
        return "many-body-condensed"
    if mpath.startswith(("PhysProof.Physics.Classical.", "PhysProof.Targets.NeuralControl.", "PhysProof.Foundations.ComputableAnalysis.")) or mpath == "PhysProof.Targets.NeuralVerification":
        return "classical-pde"
    if mpath.startswith(("PhysProof.Physics.Gravity.", "PhysProof.Physics.Cosmology.", "PhysProof.Foundations.Holography.", "PhysProof.Foundations.Pregeometry.", "PhysProof.Geometry.Riemannian.", "PhysProof.ThirdParty.DeepMind.HaPPYPerfectTensor", "PhysProof.ThirdParty.DeepMind.QuantumRecurrence", "PhysProof.ThirdParty.DeepMind.PaperLib.Geometry.Lorentzian")) or mpath in (
        "PhysProof.Targets.HolographicEntropy",
        "PhysProof.Targets.HolographicEntropyCone",
        "PhysProof.Targets.PregeometryTarget",
        "PhysProof.Physics.Quantum.JacobsonDerivation",
        "PhysProof.Physics.Quantum.WheelerDeWitt",
        "PhysProof.Physics.Quantum.BekensteinBound",
    ) or "PageWootters" in mpath:
        return "gravity-holography"
    if mpath.startswith(("PhysProof.Foundations.InformationThermodynamics.", "PhysProof.Foundations.InformationTheory.", "PhysProof.Foundations.AlgorithmicInfo.", "PhysProof.Foundations.ConstructorTheory.", "PhysProof.ThirdParty.DeepMind.ConstructorTheory", "PhysProof.Foundations.Complexity.", "PhysProof.Foundations.Computability.", "PhysProof.Foundations.ItFromBit.", "PhysProof.Wheeler.", "PhysProof.Foundations.Probability.")) or mpath in (
        "PhysProof.Foundations.ReversibleComputation",
        "PhysProof.Foundations.CellularAutomata",
        "PhysProof.Foundations.Convention",
        "PhysProof.Foundations.PhysicalConstants",
        "PhysProof.Foundations.PhysicalConstantsSI",
        "PhysProof.Foundations.TrianglePattern",
        "PhysProof.Foundations.Units",
        "PhysProof.Targets.DigitalPhysicsBootstrap",
        "PhysProof.Targets.ItFromBitBridge",
        "PhysProof.Targets.ItFromBitUAT",
        "PhysProof.Targets.SpectralGapUndecidability",
    ):
        return "compute-info-silicon"
    if mpath.startswith("PhysProof.Physics.Quantum."):
        return "quantum-info"
    if mpath.startswith(("PhysProof.Physics.QFT.", "PhysProof.Physics.GUT.", "PhysProof.Algebra.LieGroup.", "PhysProof.Geometry.FiberBundle.", "PhysProof.Topology.", "PhysProof.CategoryTheory.", "PhysProof.ThirdParty.DeepMind.AQFTDHR", "PhysProof.ThirdParty.DeepMind.GaugePiThree", "PhysProof.ThirdParty.DeepMind.GUTAnomaly", "PhysProof.ThirdParty.DeepMind.BCHZassenhaus")) or mpath.startswith("PhysProof.Targets."):
        return "qft-gauge-geometry"
    return "operator-spectral"


def _wire_benchmark(b: dict[str, Any]) -> list[Any]:
    """One laboratory comparison as a row. `hydrateWireDossierJs` in public/dossier_ui.js reads the same order."""
    eb = b.get("error_budget") or {}
    return [
        b.get("experiment", ""), b.get("method_apparatus", ""), b.get("measured_value", ""),
        eb.get("stat_1sigma", ""), eb.get("sys_1sigma", ""), b.get("agreement_sigma", ""),
        b.get("year"), b.get("bib_key", ""), b.get("citation_key", ""), 1 if b.get("indirect_downstream") else 0,
    ]


def _wire_counterfactual(cf: dict[str, Any], mod: str | None) -> list[Any] | None:
    """One dropped assumption as a row, or None if the row would lose something. Both readers fill in the witness module
    if the row has none: nothing for a structural boundary, the page's own module otherwise."""
    texts = [cf.get(k) for k in ("hypothesis_label", "formal_binder", "what_breaks_if_dropped")]
    extra = set(cf) - {"hypothesis_label", "formal_binder", "what_breaks_if_dropped", "witness_kind", "kernel_witness_decl", "witness_module"}
    if extra or not all(isinstance(t, str) for t in texts):
        return None
    kind, decl, wmod = cf.get("witness_kind") or "structural_boundary", cf.get("kernel_witness_decl"), cf.get("witness_module")
    if kind == "structural_boundary" and decl is None and wmod is None:
        return texts
    return [*texts, kind, decl] if kind != "structural_boundary" and decl and wmod == mod else [*texts, kind, decl, wmod]


def _wire_pedagogy(pd: dict[str, Any]) -> Any:
    """The plain-words block as a row, or unchanged if the row would lose something."""
    keys = ("physical_picture", "paper_vs_kernel_trap", "key_equation_ascii")
    if set(pd) - {*keys, "glossary_anchors", "try_it"} or not all(isinstance(pd.get(k), str) for k in keys) or not isinstance(pd.get("glossary_anchors"), list):
        return pd
    row = [*(pd[k] for k in keys), pd["glossary_anchors"]]
    if "try_it" in pd:
        if not pd["try_it"]:
            return pd
        row.append(pd["try_it"])
    return row


def _wire_summary(sm: Any) -> Any:
    """The three texts of the summary as a row, or unchanged if the row would lose something. Both readers take either form."""
    keys = ("plain_thesis", "formal_envelope", "proof_engine")
    return [sm[k] for k in keys] if isinstance(sm, dict) and set(sm) == set(keys) and all(isinstance(t, str) for t in sm.values()) else sm


def wire_compact_dossier(doc: dict[str, Any]) -> dict[str, Any]:
    """Strip duplicate fingerprints and null/empty optional fields for compact wire shard packing."""
    tier = doc.get("coverage_tier", "standard")
    if tier == "kernel_only":
        pv = doc.get("provenance") or {}
        pv = {
            "dossier_version": pv.get("dossier_version", "research_v3"),
            "code_license": pv.get("code_license", "CC0-1.0"),
        }
        out: dict[str, Any] = {
            "coverage_tier": "kernel_only",
            # Left out when it says the usual thing, as on the standard pages.
            **({} if pv == {"dossier_version": "research_v3", "code_license": "CC0-1.0"} else {"provenance": pv}),
            "summary": _wire_summary(doc.get("summary") or {}),
            "literature": {"bib_keys": ((doc.get("literature") or {}).get("bib_keys") or ["PhysProof2026"])[:2]},
            "open_next_step": doc.get("open_next_step", "Maintain RootGates parity."),
        }
        return out

    out = {k: v for k, v in doc.items() if k not in ("fingerprints", "module") and v is not None}
    if tier == "standard":
        out.pop("coverage_tier", None)
    if tier == "standard" and isinstance(out.get("summary"), dict):
        sm = out["summary"]
        out["summary"] = [sm.get("plain_thesis", ""), sm.get("formal_envelope", ""), sm.get("proof_engine", "")]
    elif tier == "deep":
        out["summary"] = _wire_summary(out.get("summary"))
    if isinstance(out.get("provenance"), dict):
        if tier == "standard" and out["provenance"].get("dossier_version") == "research_v3":
            out.pop("provenance", None)
        else:
            pv = {k: v for k, v in out["provenance"].items() if v is not None}
            if pv.get("code_license") == "CC0-1.0" and "upstream_code" not in pv:
                pv.pop("code_license", None)
            if pv == {"dossier_version": "research_v3"}:
                out.pop("provenance", None)
            else:
                out["provenance"] = pv
    if isinstance(out.get("counterfactuals"), list):
        if len(out["counterfactuals"]) == 0:
            out.pop("counterfactuals", None)
        elif tier == "standard":
            cfs_c = []
            for cf in out["counterfactuals"]:
                if isinstance(cf, dict):
                    row_cf = [cf.get("hypothesis_label", ""), cf.get("formal_binder", ""), cf.get("what_breaks_if_dropped", "")]
                    if cf.get("witness_kind") and cf.get("witness_kind") != "structural_boundary":
                        row_cf.extend([cf.get("witness_kind"), cf.get("kernel_witness_decl")])
                        if cf.get("witness_module") and cf.get("witness_module") != doc.get("module"):
                            row_cf.append(cf.get("witness_module"))
                    cfs_c.append(row_cf)
            out["counterfactuals"] = cfs_c
        else:
            cfs_c = []
            for cf in out["counterfactuals"]:
                if isinstance(cf, dict):
                    row = _wire_counterfactual(cf, doc.get("module"))
                    if row is not None:
                        cfs_c.append(row)
                        continue
                    cfc = {k: v for k, v in cf.items() if v is not None}
                    if cfc.get("witness_kind") == "structural_boundary":
                        cfc.pop("witness_kind", None)
                    cfs_c.append(cfc)
            out["counterfactuals"] = cfs_c
    if isinstance(out.get("empirical"), dict):
        emp = dict(out["empirical"])
        rb_in = emp.get("regime_and_breakdown") if isinstance(emp.get("regime_and_breakdown"), dict) else {}
        if tier == "standard" and emp.get("tier") != "E1" and rb_in.get("missing_omnibus_upgrade") is None:
            out["empirical"] = [
                emp.get("tier", "E0"),
                "" if emp.get("tier") == "E0" else emp.get("modality", "direct_experiment"),
                None if emp.get("tier") == "E0" else emp.get("observable"),
                rb_in.get("validity_envelope", ""),
                rb_in.get("where_idealization_breaks") or [],
            ]
            if emp.get("benchmarks"):
                out["empirical"].append([_wire_benchmark(b) for b in emp["benchmarks"]])
        else:
            for ek_opt in ("e3_kernel_witnesses", "corpus_validation_links", "benchmarks"):
                if isinstance(emp.get(ek_opt), list) and len(emp[ek_opt]) == 0:
                    emp.pop(ek_opt, None)
            if emp.get("observable") is None:
                emp.pop("observable", None)
            if emp.get("tier") == "E0" and emp.get("modality") == "none":
                emp.pop("modality", None)
            if tier == "standard":
                emp.pop("e3_kernel_witnesses", None)
                emp.pop("corpus_validation_links", None)
            if isinstance(emp.get("regime_and_breakdown"), dict):
                rb = dict(emp["regime_and_breakdown"])
                if rb.get("missing_omnibus_upgrade") is None:
                    rb.pop("missing_omnibus_upgrade", None)
                emp["regime_and_breakdown"] = rb
            out["empirical"] = emp
    if isinstance(out.get("bridge"), dict):
        if out["bridge"].get("tier") == "B0" and out["bridge"].get("status") in (None, "none"):
            out.pop("bridge", None)
        else:
            out["bridge"] = {k: v for k, v in out["bridge"].items() if v is not None}
    if isinstance(out.get("literature"), dict):
        lit = dict(out["literature"])
        if tier == "standard":
            orig_d = ((lit.get("lineage") or {}).get("origin") or {})
            nov_c = ((lit.get("ecosystem_parity") or {}).get("novelty_class") or "first_in_lean4")
            out["literature"] = [
                lit.get("bib_keys") or ["PhysProof2026"],
                [orig_d.get("bib_key", ""), orig_d.get("ref", ""), orig_d.get("role", "")],
                lit.get("hypothesis_delta", ""),
                nov_c,
            ]
            # Without this entry the reader is told that the last paper of the list is the source, and never
            # which theorem of it or for what.
            src_d = ((lit.get("lineage") or {}).get("direct_formalized_source") or {})
            later = [
                [r.get("bib_key", ""), r.get("ref", ""), r.get("role", "")]
                for r in (lit.get("lineage") or {}).get("modern_refinements") or []
            ]
            if src_d.get("bib_key"):
                out["literature"].append([src_d["bib_key"], src_d.get("ref", ""), src_d.get("role", "")])
                if later:
                    out["literature"].append(later)
        else:
            if isinstance(lit.get("lineage"), dict):
                lin = dict(lit["lineage"])
                if isinstance(lin.get("modern_refinements"), list) and len(lin["modern_refinements"]) == 0:
                    lin.pop("modern_refinements", None)
                lit["lineage"] = lin
            out["literature"] = lit
    if isinstance(out.get("epistemic_audit"), dict):
        ea = dict(out["epistemic_audit"])
        if isinstance(ea.get("adversarial_guards"), list) and len(ea["adversarial_guards"]) == 0:
            ea.pop("adversarial_guards", None)
        if tier == "standard":
            if ea.get("permanent_e3_ceiling"):
                out["epistemic_audit"] = {"permanent_e3_ceiling": True, "audit_notes": ea.get("audit_notes", "")}
            else:
                out.pop("epistemic_audit", None)
        else:
            out["epistemic_audit"] = ea
    if tier == "standard" and isinstance(out.get("pedagogy"), dict):
        pd = out["pedagogy"]
        out["pedagogy"] = [
            pd.get("physical_picture") or "",
            pd.get("paper_vs_kernel_trap") or "",
            pd.get("key_equation_ascii") or "",
            pd.get("glossary_anchors") or [],
        ]
        if pd.get("try_it"):
            out["pedagogy"].append(pd["try_it"])
    elif tier == "deep" and isinstance(out.get("pedagogy"), dict):
        out["pedagogy"] = _wire_pedagogy(out["pedagogy"])
    if isinstance(out.get("unification_pci"), dict):
        up = dict(out["unification_pci"])
        if tier == "standard":
            up_c: dict[str, Any] = {
                "p": [up.get("physics_weight", 0), up.get("computation_weight", 0), up.get("information_weight", 0)],
                "r": up.get("unification_role", "domain_theorem"),
            }
            if up.get("cross_pillar_bridges"):
                up_c["b"] = up["cross_pillar_bridges"]
            out["unification_pci"] = up_c
        else:
            if isinstance(up.get("cross_pillar_bridges"), list) and len(up["cross_pillar_bridges"]) == 0:
                up.pop("cross_pillar_bridges", None)
            out["unification_pci"] = up
    if tier == "standard" and isinstance(out.get("metrology_si"), dict):
        ms = out["metrology_si"]
        fp = ms.get("falsification_protocol") or {}
        out["metrology_si"] = [
            ms.get("si_dimensions", ""),
            ms.get("codata_or_pdg_anchor", ""),
            ms.get("characteristic_lab_scale", ""),
            ms.get("breakdown_scale", ""),
            fp.get("observable_inequality", ""),
            fp.get("apparatus_class", ""),
            fp.get("refuting_outcome", ""),
            fp.get("executable_check_ref"),
        ]
    if tier == "standard" and isinstance(out.get("ai_rlvr"), dict):
        rl = out["ai_rlvr"]
        out["ai_rlvr"] = [
            rl.get("headline_decl", ""),
            rl.get("key_tactic_idioms") or [],
            rl.get("anti_goodhart_lesson", ""),
            rl.get("difficulty_tier", "grad_research"),
        ]
    return out


def hydrate_wire_dossier(
    rd: dict[str, Any],
    mod: str,
    kt: dict[str, Any] | None = None,
    ek: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Losslessly restore wire-omitted defaults when reading a research_dossier from a compiled shard."""
    kt = kt or {}
    ek = ek or {}
    doc = dict(rd)
    doc.setdefault("module", mod)
    if "fingerprints" not in doc and isinstance(kt.get("fingerprints"), dict):
        doc["fingerprints"] = dict(kt["fingerprints"])
    doc.setdefault("coverage_tier", "standard")
    if isinstance(doc.get("summary"), list) and len(doc["summary"]) >= 3:
        sm_l = doc["summary"]
        doc["summary"] = {
            "plain_thesis": str(sm_l[0] or ""),
            "formal_envelope": str(sm_l[1] or ""),
            "proof_engine": str(sm_l[2] or ""),
        }
    prov = dict(doc.get("provenance") or {})
    prov.setdefault("dossier_version", "research_v3")
    prov.setdefault("code_license", (kt.get("spdx") or {}).get("license") or "CC0-1.0")
    prov.setdefault("upstream_code", (kt.get("spdx") or {}).get("upstream_code") or None)
    doc["provenance"] = prov

    scopes = kt.get("headline_scopes") or []
    exp_grade = "none"
    if scopes:
        order = {"toy_model": 0, "statement_only": 1, "conditional_on": 2, "refutes": 3, "special_case": 4, "clauses": 5, "whole": 6, "more_general": 7}
        exp_grade = min((str(s.get("grade") or "none") for s in scopes), key=lambda g: order.get(g, 99))
    ea = dict(doc.get("epistemic_audit") or {})
    ea.setdefault("headline_scope_grade", exp_grade)
    ea.setdefault("permanent_sorry_protected", bool(kt.get("permanent_sorry", False)))
    ea.setdefault("permanent_e3_ceiling", mod == "PhysProof.Targets.YangMillsMassGap")
    ea.setdefault("adversarial_guards", list((kt.get("epistemic_audit") or {}).get("adversarial_guards") or [])[:4])
    ea.setdefault("audit_notes", "Kernel-verified deterministic harness telemetry.")
    doc["epistemic_audit"] = ea

    if isinstance(doc.get("literature"), list) and len(doc["literature"]) >= 4:
        lit_l = doc["literature"]
        orig_l = lit_l[1] if isinstance(lit_l[1], list) and len(lit_l[1]) >= 3 else ["PhysProof2026", "Sec. 1", "Foundational origin"]
        bks_l = list(lit_l[0] or ["PhysProof2026"])
        src_l = lit_l[4] if len(lit_l) > 4 and isinstance(lit_l[4], list) and len(lit_l[4]) >= 3 else [bks_l[-1], mod.split(".")[-1], "Direct Lean 4 formalization"]
        later_l = lit_l[5] if len(lit_l) > 5 and isinstance(lit_l[5], list) else []
        lit = {
            "bib_keys": bks_l,
            "lineage": {
                "origin": {"bib_key": str(orig_l[0] or bks_l[0]), "ref": str(orig_l[1] or "Sec. 1"), "role": str(orig_l[2] or "Foundational origin")},
                "direct_formalized_source": {"bib_key": str(src_l[0]), "ref": str(src_l[1]), "role": str(src_l[2])},
                "modern_refinements": [{"bib_key": str(r[0]), "ref": str(r[1]), "role": str(r[2])} for r in later_l],
            },
            "hypothesis_delta": str(lit_l[2] or ""),
            "ecosystem_parity": {"novelty_class": str(lit_l[3] or "first_in_lean4")},
        }
    else:
        lit = dict(doc.get("literature") or {})
    bks = list(lit.get("bib_keys") or ["PhysProof2026"])
    lit["bib_keys"] = bks
    lin = dict(lit.get("lineage") or {})
    lin.setdefault("origin", {"bib_key": bks[0], "ref": "Corpus verification suite", "role": "Foundational verification contract"})
    lin.setdefault("direct_formalized_source", {"bib_key": bks[-1], "ref": mod.split(".")[-1], "role": "Direct Lean 4 formalization"})
    lin.setdefault("modern_refinements", [])
    lit["lineage"] = lin
    lit.setdefault("hypothesis_delta", "Exact compile-time kernel harness check.")
    ep = dict(lit.get("ecosystem_parity") or {})
    ep.setdefault("novelty_class", "upstream_port" if prov.get("upstream_code") else "scaffolding_or_toy")
    # The compact form carries only the novelty class. Say so, instead of inventing "None." answers.
    for lib in ("mathlib4", "physlib_physlean", "coq_rocq", "isabelle_afp", "other_lean"):
        ep.setdefault(lib, "Not recorded in the compact form.")
    lit["ecosystem_parity"] = ep
    doc["literature"] = lit

    if isinstance(doc.get("empirical"), list) and len(doc["empirical"]) >= 5:
        emp_l = doc["empirical"]
        et_l = str(emp_l[0] or ek.get("tier") or "E0")
        emp = {
            "tier": et_l,
            "modality": "none" if et_l == "E0" else str(emp_l[1] or "direct_experiment"),
            "observable": None if et_l == "E0" else emp_l[2],
            "regime_and_breakdown": {
                "validity_envelope": str(emp_l[3] or ""),
                "where_idealization_breaks": list(emp_l[4] or []),
                "missing_omnibus_upgrade": None,
            },
        }
        if len(emp_l) > 5:
            emp["benchmarks"] = [
                {
                    "experiment": r[0], "method_apparatus": r[1], "measured_value": r[2],
                    "error_budget": {"stat_1sigma": r[3], "sys_1sigma": r[4], "theory_or_model_err": "none"},
                    "agreement_sigma": r[5], "year": r[6], "bib_key": r[7], "citation_key": r[8],
                    "indirect_downstream": bool(r[9]), "falsifies_rivals": [], "in_physproof_omnibus": False,
                }
                for r in emp_l[5]
            ]
    else:
        emp = dict(doc.get("empirical") or {})
    etier = str(emp.get("tier") or ek.get("tier") or "E0")
    emp["tier"] = etier
    emp.setdefault("modality", "none" if etier == "E0" else "direct_experiment")
    emp.setdefault("observable", None if etier == "E0" else "Kernel measurement interval enclosure")
    if "e3_kernel_witnesses" not in emp:
        e3_restored = []
        for w in (ek.get("e3_witnesses") or [])[:4]:
            if isinstance(w, dict):
                e3_restored.append({
                    "validation_module": w.get("validation_module") or w.get("validationModule") or "",
                    "validation_theorem": w.get("validation_theorem") or w.get("validationTheorem") or "",
                    "theory_decl": w.get("theory_decl") or w.get("theoryDecl") or "",
                    "measurement_decl": w.get("measurement_decl") or w.get("measurementDecl") or "",
                    "citation_key": w.get("citation_key") or (f"doi:{w['doi']}" if w.get("doi") else ""),
                })
        emp["e3_kernel_witnesses"] = e3_restored
    if "corpus_validation_links" not in emp:
        links = []
        for ms in (ek.get("own_measurements") or [])[:3]:
            if ms.get("name"):
                links.append(
                    {
                        "validation_module": mod,
                        "measurement_decl": str(ms["name"]),
                        "omnibus_test": None,
                        "discharge_cert": None,
                        "e3_predicate_satisfied": False,
                    }
                )
        emp["corpus_validation_links"] = links
    emp.setdefault("benchmarks", [])
    rb = dict(emp.get("regime_and_breakdown") or {})
    rb.setdefault("validity_envelope", "Compile-time Lean 4 kernel environment and rational metrology bounds.")
    rb.setdefault("where_idealization_breaks", ["Out-of-scope external runtime assumptions outside the Lean kernel"])
    rb.setdefault("missing_omnibus_upgrade", None)
    emp["regime_and_breakdown"] = rb
    doc["empirical"] = emp

    br = dict(doc.get("bridge") or {})
    br.setdefault("tier", "B0")
    br.setdefault("status", "none")
    br.setdefault("target_layer", "none")
    br.setdefault("target_symbol", None)
    br.setdefault("rationale", None)
    br.setdefault("lean_sketch", None)
    doc["bridge"] = br

    if prov.get("dossier_version") == "research_v3":
        if isinstance(doc.get("pedagogy"), list) and len(doc["pedagogy"]) >= 4:
            pd_l = doc["pedagogy"]
            doc["pedagogy"] = {
                "physical_picture": str(pd_l[0] or ""),
                "paper_vs_kernel_trap": str(pd_l[1] or ""),
                "key_equation_ascii": str(pd_l[2] or ""),
                "glossary_anchors": list(pd_l[3] or []),
            }
            if len(pd_l) > 4 and pd_l[4]:
                doc["pedagogy"]["try_it"] = str(pd_l[4])
        else:
            doc.setdefault("pedagogy", None)
        raw_cfs = doc.get("counterfactuals") or []
        cfs_h = []
        for cf in raw_cfs:
            if isinstance(cf, list) and len(cf) >= 3:
                wk_l = str(cf[3] or "structural_boundary") if len(cf) > 3 else "structural_boundary"
                kw_l = cf[4] if len(cf) > 4 else None
                wm_l = cf[5] if len(cf) > 5 else (mod if wk_l != "structural_boundary" and kw_l else None)
                cfs_h.append({
                    "hypothesis_label": str(cf[0] or ""),
                    "formal_binder": str(cf[1] or ""),
                    "what_breaks_if_dropped": str(cf[2] or ""),
                    "witness_kind": wk_l,
                    "kernel_witness_decl": kw_l,
                    "witness_module": wm_l,
                })
            elif isinstance(cf, dict):
                cf2 = dict(cf)
                cf2.setdefault("witness_kind", "structural_boundary")
                cf2.setdefault("kernel_witness_decl", None)
                cf2.setdefault("witness_module", None)
                cfs_h.append(cf2)
        doc["counterfactuals"] = cfs_h
        if isinstance(doc.get("unification_pci"), dict):
            up = dict(doc["unification_pci"])
            if "p" in up and isinstance(up["p"], list) and len(up["p"]) == 3:
                up = {
                    "physics_weight": float(up["p"][0]),
                    "computation_weight": float(up["p"][1]),
                    "information_weight": float(up["p"][2]),
                    "unification_role": str(up.get("r") or "domain_theorem"),
                    "primary_pillar": infer_canonical_pillar(mod, scopes),
                    "cross_pillar_bridges": list(up.get("b") or []),
                }
            else:
                up.setdefault("primary_pillar", infer_canonical_pillar(mod, scopes))
                up.setdefault("cross_pillar_bridges", [])
            doc["unification_pci"] = up
        else:
            pil = infer_canonical_pillar(mod, scopes)
            wp, wc, wi = PILLAR_SIMPLEX_PRIORS[pil]
            doc["unification_pci"] = {
                "physics_weight": wp,
                "computation_weight": wc,
                "information_weight": wi,
                "unification_role": "plumbing_or_gate" if doc["coverage_tier"] == "kernel_only" else "domain_theorem",
                "primary_pillar": pil,
                "cross_pillar_bridges": [],
            }
        if etier == "E0":
            doc["metrology_si"] = None
        elif isinstance(doc.get("metrology_si"), list) and len(doc["metrology_si"]) >= 7:
            ms_l = doc["metrology_si"]
            doc["metrology_si"] = {
                "si_dimensions": str(ms_l[0] or ""),
                "codata_or_pdg_anchor": str(ms_l[1] or ""),
                "characteristic_lab_scale": str(ms_l[2] or ""),
                "breakdown_scale": str(ms_l[3] or ""),
                "falsification_protocol": {
                    "observable_inequality": str(ms_l[4] or ""),
                    "apparatus_class": str(ms_l[5] or ""),
                    "refuting_outcome": str(ms_l[6] or ""),
                    "executable_check_ref": ms_l[7] if len(ms_l) > 7 else None,
                },
            }
        elif doc.get("metrology_si") is None and doc["coverage_tier"] == "kernel_only":
            doc["metrology_si"] = {
                "si_dimensions": "Dimension-checked rational Measurement enclosure",
                "codata_or_pdg_anchor": "Omnibus locked DOI measurement registry",
                "characteristic_lab_scale": "Published experimental 1-sigma interval",
                "breakdown_scale": "Outside certified experimental uncertainty band",
                "falsification_protocol": {
                    "observable_inequality": "|x_pred - x_meas| <= k * sigma",
                    "apparatus_class": "Locked peer-reviewed Omnibus apparatus",
                    "refuting_outcome": "Disjoint rational interval outside certified band",
                    "executable_check_ref": mod,
                },
            }
        if isinstance(doc.get("ai_rlvr"), list) and len(doc["ai_rlvr"]) >= 4:
            rl_l = doc["ai_rlvr"]
            doc["ai_rlvr"] = {
                "license_signal": "CC0-1.0:ai-train=yes" if prov.get("code_license") == "CC0-1.0" else "Apache-2.0:attribution-required",
                "headline_decl": str(rl_l[0] or ""),
                "informal_claim": str((doc.get("summary") or {}).get("plain_thesis") or f"Formalizes {mod} in Lean 4."),
                "key_tactic_idioms": list(rl_l[1] or []),
                "anti_goodhart_lesson": str(rl_l[2] or ""),
                "difficulty_tier": str(rl_l[3] or "grad_research"),
            }
        elif isinstance(doc.get("ai_rlvr"), dict):
            rl = dict(doc["ai_rlvr"])
            rl.setdefault("license_signal", "CC0-1.0:ai-train=yes" if prov.get("code_license") == "CC0-1.0" else "Apache-2.0:attribution-required")
            rl.setdefault("informal_claim", str((doc.get("summary") or {}).get("plain_thesis") or f"Formalizes {mod} in Lean 4."))
            doc["ai_rlvr"] = rl
        else:
            doc.setdefault("ai_rlvr", None)
        doc.setdefault("explorer_hooks", None)
    return doc


def resolve_empirical_tier(
    mpath: str,
    e4_mods: set[str],
    e35_mods: set[str],
    mod_e3: Any,
    l3_doc: dict[str, Any] | None,
    own_meas: Any,
    importing_val_meas: Any,
) -> str:
    """Resolve module empirical tier with strict E4 > E3.5 > E3 > L3 > E2 > E0 precedence."""
    if mpath in e4_mods:
        return "E4"
    elif mpath in e35_mods:
        return "E3.5"
    elif mod_e3:
        return "E3"
    elif l3_doc and l3_doc.get("empirical", {}).get("tier"):
        return str(l3_doc["empirical"]["tier"])
    elif own_meas or importing_val_meas:
        return "E2"
    else:
        return "E0"

# Physics-domain weighting for Funnel B (Empirical Closure E2 -> E3 discovery)
FUNNEL_B_AREA_WEIGHT: dict[str, float] = {
    "Physics": 1.0,
    "Targets": 0.90,
    "Foundations": 0.85,
    "Analysis": 0.45,
    "Algebra": 0.30,
    "Geometry": 0.30,
}

FUNNEL_B_SUBSECTOR_BOOST: dict[str, float] = {
    "InformationThermodynamics": 1.45,
    "InformationTheory": 1.40,
    "QuantumDarwinism": 1.30,
    "Quantum": 1.35,
    "QFT": 1.25,
    "CondensedMatter": 1.35,
    "Cosmology": 1.30,
    "GUT": 1.25,
    "AlgorithmicInfo": 1.15,
    "Complexity": 1.05,
}

FUNNEL_A_COMPUTABLE_SUBSECTORS: set[str] = {
    "ItFromBit",
    "AlgorithmicInfo",
    "Complexity",
    "InformationThermodynamics",
    "InformationTheory",
    "ComputableAnalysis",
    "ProofEconomy",
}


def area_to_slug(area: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", area.lower()).strip("-") or "root"


def normalize_doi(raw: str) -> str:
    s = (raw or "").strip()
    s = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", s, flags=re.I)
    s = re.sub(r"^doi:\s*", "", s, flags=re.I)
    return s.strip().rstrip(".").lower()


def sha256_canonical(obj: Any) -> str:
    raw = json.dumps(obj, separators=(",", ":"), ensure_ascii=False, sort_keys=True).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


_LEAN_IDENT_CHAR = r"[\w'\u0370-\u03ff\u1d00-\u1eff\u2070-\u209f\u2100-\u214f\u2c7c]"
_LEAN_IDENT = rf"(?:{_LEAN_IDENT_CHAR}+(?:(?:\.{_LEAN_IDENT_CHAR}+))*)"
_LEAN_DECL_HEAD_RE = re.compile(
    r"^[ \t]*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable|partial|unsafe|meta|public|scoped|local)\s+)*"
    rf"(theorem|lemma|def|abbrev|structure|class|inductive|axiom|opaque|instance|example)\b(?:\s+({_LEAN_IDENT}))?",
)
_LEAN_NS_RE = re.compile(rf"^[ \t]*(namespace|section|end)(?:\s+({_LEAN_IDENT}))?\s*$")
# The same with what may stand before `section`, as in `noncomputable section` or `@[expose] public section`.
_LEAN_BLOCK_RE = re.compile(
    rf"^[ \t]*(?:@\[[^\]]*\]\s*)*(?:(?:public|noncomputable|meta)\s+)*(namespace|section|end)(?:\s+({_LEAN_IDENT}))?\s*$"
)


# The start of a block comment, a line comment, or a string. A string without an end runs to the end of the file.
_LEAN_COMMENT_OR_STRING_RE = re.compile(r'/-|--[^\n]*|"[^"\\]*(?:\\.[^"\\]*)*("|\\?\Z)', re.DOTALL)
_LEAN_COMMENT_EDGE_RE = re.compile(r"/-|-/")


def strip_lean_comments(src: str, keep_strings: bool) -> str:
    """Remove line (`--`) and nested block (`/- ... -/`) comments, and the text of strings unless `keep_strings`.

    All line breaks stay, so line numbers stay the same.
    """
    out: list[str] = []
    i = 0
    while m := _LEAN_COMMENT_OR_STRING_RE.search(src, i):
        out.append(src[i : m.start()])
        i = m.end()
        if m[0] == "/-":
            depth = 1
            while depth and (edge := _LEAN_COMMENT_EDGE_RE.search(src, i)):
                depth += 1 if edge[0] == "/-" else -1
                i = edge.end()
            if depth:
                i = len(src)
            out.append("\n" * src.count("\n", m.start(), i))
        elif m[0][0] == '"':
            out.append(m[0] if keep_strings else '"' + "\n" * m[0].count("\n") + ('"' if m[1] == '"' else ""))
    out.append(src[i:])
    return "".join(out)


def strip_lean_comments_keep_strings(src: str) -> str:
    """Strip Lean line (`--`) and nested block (`/- ... -/`) comments while preserving string literals and newlines."""
    return strip_lean_comments(src, keep_strings=True)


def _find_lean_sig_end(text: str) -> int | None:
    """Find the index of the first body delimiter (`:=`, standalone `where`, or match-arm `|`)
    strictly at bracket depth 0 (outside `()`, `[]`, `{}`, `⟨⟩` and string literals).
    Never stops on lambda arrows `=>` or nested `:=` inside binders/brackets.
    """
    n = len(text)
    depth = 0
    in_str = False
    i = 0
    at_line_start = True
    while i < n:
        ch = text[i]
        if in_str:
            if ch == "\\" and i + 1 < n:
                i += 2
                continue
            if ch == '"':
                in_str = False
            if ch == "\n":
                at_line_start = True
            i += 1
            continue
        if ch == '"':
            in_str = True
            at_line_start = False
            i += 1
            continue
        if ch in "([{⟨":
            depth += 1
            at_line_start = False
            i += 1
            continue
        if ch in ")]}⟩":
            if depth > 0:
                depth -= 1
            at_line_start = False
            i += 1
            continue
        if depth == 0:
            if ch == ":" and i + 1 < n and text[i + 1] == "=":
                return i
            if text[i:i + 5] == "where":
                prev_ok = (i == 0) or not (text[i - 1].isalnum() or text[i - 1] in "_'")
                nxt_ok = (i + 5 >= n) or not (text[i + 5].isalnum() or text[i + 5] in "_'")
                if prev_ok and nxt_ok:
                    return i
            if at_line_start and ch == "|":
                return i
            # Inline equation-compiler `| pat =>` at depth 0 (avoid `||` boolean or)
            if ch == "|" and (i + 1 >= n or text[i + 1] != "|") and (i == 0 or text[i - 1] != "|"):
                # Only treat as match arm if preceded by whitespace (not inside single-line norm `|x|`)
                if i > 0 and text[i - 1] in " \t" and (i + 1 < n and text[i + 1] in " \t"):
                    return i
        if ch == "\n":
            at_line_start = True
        elif ch not in " \t\r":
            at_line_start = False
        i += 1
    return None


def extract_lean_decl_sigs_from_source(source_text: str, *, block_re: re.Pattern[str] = _LEAN_NS_RE) -> list[list[str]]:
    """Deterministically extract normalized `[qualified_name, kind, signature_norm]` rows from Lean 4 source.

    Comment-insensitive and line-number-insensitive, while sensitive to any declaration
    addition, removal, rename, kind change, binder edit, or result-type edit — including
    conclusions after lambda `=>` arrows and multi-line (>24 line) signatures.

    The dossiers and env-manifest.json store a hash of these rows, which only has to notice a change. So the default
    `block_re` stays as it is, although it takes the `end` of a `noncomputable section` for the end of the namespace.
    For names to show, use `lean_decl_names`.
    """
    code = strip_lean_comments_keep_strings(source_text)
    lines = code.splitlines()
    ns_stack: list[tuple[str, str]] = []
    rows: list[list[str]] = []
    i = 0
    n = len(lines)
    while i < n:
        line = lines[i]
        m_ns = block_re.match(line)
        if m_ns:
            kw, name = m_ns.group(1), m_ns.group(2) or ""
            if kw in ("namespace", "section"):
                ns_stack.append((kw, name))
            elif kw == "end" and ns_stack:
                if name:
                    while ns_stack:
                        _, top_name = ns_stack.pop()
                        if top_name == name:
                            break
                else:
                    ns_stack.pop()
            i += 1
            continue
        m_d = _LEAN_DECL_HEAD_RE.match(line)
        if m_d and (len(line) - len(line.lstrip(" \t"))) <= 4:
            kind = m_d.group(1)
            raw_name = m_d.group(2) or ""
            if kind == "example" or not raw_name:
                i += 1
                continue
            if kind == "instance" and raw_name in ("where", "by", "with"):
                i += 1
                continue
            ns_parts = [nm for kw, nm in ns_stack if kw == "namespace" and nm]
            prefix = ".".join(ns_parts)
            qname = f"{prefix}.{raw_name}" if (prefix and not raw_name.startswith(prefix + ".")) else raw_name
            # Collect signature text up to depth-0 body delimiter (`:=`, `where`, or match-arm `|`) with no line cap
            sig_start = line[m_d.end(2):] if m_d.group(2) else ""
            chunks = [sig_start]
            end_pos = _find_lean_sig_end(sig_start)
            j = i + 1
            while end_pos is None and j < n:
                nxt_line = lines[j]
                if not nxt_line.strip():
                    j += 1
                    continue
                if _LEAN_DECL_HEAD_RE.match(nxt_line) and (len(nxt_line) - len(nxt_line.lstrip(" \t"))) == 0:
                    break
                if block_re.match(nxt_line):
                    break
                chunks.append(nxt_line)
                joined_so_far = "\n".join(chunks)
                end_pos = _find_lean_sig_end(joined_so_far)
                if end_pos is not None:
                    break
                j += 1
            raw_sig = "\n".join(chunks)
            if end_pos is not None:
                raw_sig = raw_sig[:end_pos]
            sig_norm = re.sub(r"\s+", " ", raw_sig).strip()
            rows.append([qname, kind, sig_norm])
            i += 1
            continue
        i += 1
    rows.sort()
    return rows


def lean_decl_names(source_text: str) -> list[str]:
    """The full names of the declarations in a Lean file, for a module without a current list from Lean."""
    return [row[0] for row in extract_lean_decl_sigs_from_source(source_text, block_re=_LEAN_BLOCK_RE)]


def compute_lean_decl_sig_sha256(source_text: str) -> str:
    """Compute canonical SHA-256 of normalized live Lean AST declaration signatures."""
    return sha256_canonical(extract_lean_decl_sigs_from_source(source_text))


def merge_decl_names(stored: list[str], parsed: list[str], *, unchanged: bool) -> list[str]:
    """Declaration names for a module page: the stored list, which comes from Lean, plus the parsed names once the source has moved on.

    The source parser misnames some declarations (after a `mutual` block, with `_root_.`, or
    with a final `?`), so it must not add to a list whose module still has the same declarations.
    """
    if stored and unchanged:
        return list(stored)
    return list(dict.fromkeys([*stored, *parsed]))


def measured_axioms(record: dict[str, Any], stored: dict[str, Any], *, has_decls: bool) -> tuple[list[str] | None, int | None]:
    """A module's axiom list and mask as Lean measured them, or `(None, None)` for a module with declarations that Lean never measured.

    An empty list is a result ("0 axioms"), so it must neither stand for a missing one nor give way to an older list.
    """
    for axioms, mask in ((record.get("axioms"), record.get("axiomMask")), (stored.get("axioms"), stored.get("axiom_mask"))):
        if axioms is not None:
            return sorted({str(a) for a in axioms}), int(mask or 0)
    return (None, None) if has_decls else ([], 0)


def read_repo_source_text(repo: Path | None, rel: str, git_ref: str | None = None) -> str | None:
    """Read a repo file either from committed `git_ref` (preferred on dirty trees) or working tree."""
    if not repo or not rel:
        return None
    if git_ref:
        res = subprocess.run(
            ["git", "-C", str(repo), "show", f"{git_ref}:{rel}"],
            capture_output=True,
            text=True,
        )
        if res.returncode == 0:
            return res.stdout
    p = repo / rel
    if p.is_file():
        return p.read_text(encoding="utf-8", errors="replace")
    return None


def pack_compact_semantic_edges(sem_edge_lookup: dict[tuple[str, str], tuple[int, int]]) -> dict[str, Any]:
    """Pack `(src_mod, tgt_mod) -> (const_uses, type_uses)` into compact integer-indexed JSON."""
    mod_names: list[str] = sorted({m for pair in sem_edge_lookup for m in pair})
    idx_map: dict[str, int] = {m: i for i, m in enumerate(mod_names)}
    edges: list[list[int]] = []
    for (src, tgt), (cu, tu) in sorted(sem_edge_lookup.items()):
        edges.append([idx_map[src], idx_map[tgt], int(cu), int(tu)])
    return {"modules": mod_names, "edges": edges}


def unpack_compact_semantic_edges(raw_obj: Any) -> dict[str, list[dict[str, Any]]]:
    """Unpack compact integer-indexed `semanticEdges` into per-source edge lists."""
    by_src: dict[str, list[dict[str, Any]]] = {}
    if not isinstance(raw_obj, dict):
        return by_src
    mod_names = raw_obj.get("modules") or []
    edges = raw_obj.get("edges") or []
    if not isinstance(mod_names, list) or not isinstance(edges, list):
        return by_src
    n = len(mod_names)
    for row in edges:
        if isinstance(row, list) and len(row) >= 4:
            si, ti, cu, tu = int(row[0]), int(row[1]), int(row[2]), int(row[3])
            if 0 <= si < n and 0 <= ti < n:
                by_src.setdefault(str(mod_names[si]), []).append(
                    {"target": str(mod_names[ti]), "const_uses": cu, "type_uses": tu}
                )
    return by_src


def load_third_party_manifest(repo: Path) -> dict[str, dict[str, Any]]:
    """Map module path -> SPDX provenance record from LICENSES/third-party-manifest.json."""
    out: dict[str, dict[str, Any]] = {}
    mp = repo / "LICENSES" / "third-party-manifest.json"
    if not mp.is_file():
        return out
    doc = json.loads(mp.read_text(encoding="utf-8"))
    for f in doc.get("protected_files") or []:
        if not isinstance(f, dict):
            continue
        p = str(f.get("path") or "").replace("\\", "/")
        mod = p[:-5].replace("/", ".") if p.endswith(".lean") else p
        up_srcs = f.get("upstream_sources") or []
        src_path = ""
        if isinstance(up_srcs, list) and up_srcs and isinstance(up_srcs[0], dict):
            src_path = str(up_srcs[0].get("path") or "")
        out[mod] = {
            "license": str(f.get("license") or "Apache-2.0"),
            "upstream_repo": str(f.get("upstream_repo") or ""),
            "upstream_commit": str(f.get("upstream_commit") or ""),
            "source_path": src_path or p,
            "copyright": str(f.get("copyright") or ""),
        }
    return out


def _reach_count(adj: list[list[int]], start: int) -> int:
    """How many other nodes can be reached from `start`."""
    seen = {start}
    stack = [start]
    while stack:
        for nxt in adj[stack.pop()]:
            if nxt not in seen:
                seen.add(nxt)
                stack.append(nxt)
    return len(seen) - 1


def _pagerank(rows: list[list[tuple[int, float]]], nodes: Iterable[int]) -> list[float]:
    """PageRank (d=0.85, 40 rounds) over the weighted links between `nodes`; every other node gets 0."""
    ids = list(nodes)
    d = 0.85
    inv_n = 1.0 / max(1, len(ids))
    totals = {u: sum(w for _, w in rows[u]) for u in ids}
    pr = [0.0] * len(rows)
    for u in ids:
        pr[u] = inv_n
    for _ in range(40):
        sink_mass = sum(pr[u] for u in ids if totals[u] <= 0.0) * d * inv_n
        base = (1.0 - d) * inv_n + sink_mass
        nxt_pr = [0.0] * len(rows)
        for u in ids:
            nxt_pr[u] = base
        for u in ids:
            if totals[u] > 0.0:
                scale = d * pr[u] / totals[u]
                for v, w in rows[u]:
                    nxt_pr[v] += scale * w
        pr = nxt_pr
    return pr


def compute_graph_topology(
    n_mods: int,
    out_adj: list[list[int]],
    in_adj: list[list[int]],
    modules: list[dict[str, Any]],
    mod_imports: dict[str, list[str]],
) -> dict[str, Any]:
    """Compute full graph topology metrics across all modules in <150 ms pure Python:
    - full_blast_size (downstream reachable via in_adj)
    - reverse_blast_size (upstream reachable via out_adj)
    - articulation_point (Tarjan cut vertices on undirected projection)
    - betweenness_q16 (Brandes exact directed shortest-path betweenness, 0..65535)
    - pagerank & pagerank_q16 (d=0.85, 40 iterations along src->dst import votes)
    - mathlib_domains (sorted unique Mathlib.<Domain> tags)
    """
    full_blast = [0] * n_mods
    rev_blast = [0] * n_mods

    # 1. Exact downstream & upstream reachability per node
    for u in range(n_mods):
        full_blast[u] = _reach_count(in_adj, u)
        rev_blast[u] = _reach_count(out_adj, u)

    # 2. Iterative Tarjan articulation points on undirected projection
    undir: list[list[int]] = [sorted(set(out_adj[u]) | set(in_adj[u])) for u in range(n_mods)]
    disc = [-1] * n_mods
    low = [0] * n_mods
    parent = [-1] * n_mods
    child_cnt = [0] * n_mods
    is_ap = [False] * n_mods
    timer = 0

    for start in range(n_mods):
        if disc[start] != -1:
            continue
        disc[start] = low[start] = timer
        timer += 1
        stack: list[tuple[int, int]] = [(start, 0)]
        while stack:
            u, idx = stack[-1]
            nbrs = undir[u]
            if idx < len(nbrs):
                stack[-1] = (u, idx + 1)
                v = nbrs[idx]
                if disc[v] == -1:
                    parent[v] = u
                    child_cnt[u] += 1
                    disc[v] = low[v] = timer
                    timer += 1
                    stack.append((v, 0))
                elif v != parent[u]:
                    if disc[v] < low[u]:
                        low[u] = disc[v]
            else:
                stack.pop()
                p = parent[u]
                if p != -1:
                    if low[u] < low[p]:
                        low[p] = low[u]
                    if parent[p] != -1 and low[u] >= disc[p]:
                        is_ap[p] = True
                else:
                    if child_cnt[u] > 1:
                        is_ap[u] = True

    # 3. Brandes unweighted betweenness centrality on directed import DAG
    bc = [0.0] * n_mods
    for s in range(n_mods):
        if not out_adj[s]:
            continue
        S: list[int] = []
        P: list[list[int]] = [[] for _ in range(n_mods)]
        sigma = [0.0] * n_mods
        dist = [-1] * n_mods
        sigma[s] = 1.0
        dist[s] = 0
        Q: deque[int] = deque([s])
        while Q:
            v = Q.popleft()
            S.append(v)
            dv = dist[v]
            for w in out_adj[v]:
                if dist[w] < 0:
                    Q.append(w)
                    dist[w] = dv + 1
                if dist[w] == dv + 1:
                    sigma[w] += sigma[v]
                    P[w].append(v)
        delta = [0.0] * n_mods
        while S:
            w = S.pop()
            coeff = (1.0 + delta[w]) / sigma[w] if sigma[w] > 0 else 0.0
            for v in P[w]:
                delta[v] += sigma[v] * coeff
            if w != s:
                bc[w] += delta[w]

    max_bc = max(bc) if bc else 1.0
    if max_bc <= 0.0:
        max_bc = 1.0
    betweenness_q16 = [min(65535, int(round(65535.0 * (v / max_bc)))) for v in bc]

    # 4. PageRank (src -> dst import endorsement; foundational hubs score highest)
    pr = _pagerank([[(v, 1.0) for v in row] for row in out_adj], range(n_mods))

    max_pr = max(pr) if pr else 1.0
    if max_pr <= 0.0:
        max_pr = 1.0
    pagerank_q16 = [min(65535, int(round(65535.0 * (v / max_pr)))) for v in pr]

    # 5. Mathlib domain tags per module
    mathlib_domains: list[list[str]] = []
    for m in modules:
        doms: set[str] = set()
        for imp in mod_imports.get(m["path"], ()):
            if imp.startswith("Mathlib."):
                parts = imp.split(".")
                if len(parts) >= 2:
                    doms.add(parts[1])
        mathlib_domains.append(sorted(doms))

    return {
        "full_blast": full_blast,
        "rev_blast": rev_blast,
        "articulation": is_ap,
        "betweenness_q16": betweenness_q16,
        "pagerank": [round(v, 6) for v in pr],
        "pagerank_q16": pagerank_q16,
        "mathlib_domains": mathlib_domains,
    }


PLUMBING_AREAS: set[str] = {"(Root)", "Util", "Validation"}
PLUMBING_MODULES: set[str] = {"PhysProof", "PhysProof.All", "PhysProof.Linter"}


def _is_plumbing_module(m: dict[str, Any]) -> bool:
    return (m.get("area") in PLUMBING_AREAS) or (m.get("path") in PLUMBING_MODULES)


def _compute_nmi(labels_a: list[str | int], labels_b: list[str | int]) -> float:
    """Exact Normalized Mutual Information NMI(A, B) = 2 I(A; B) / (H(A) + H(B))."""
    n = len(labels_a)
    if n <= 1:
        return 1.0
    ca = Counter(labels_a)
    cb = Counter(labels_b)
    cab = Counter(zip(labels_a, labels_b))
    inv_n = 1.0 / n
    ha = -sum((v * inv_n) * math.log(v * inv_n) for v in ca.values() if v > 0)
    hb = -sum((v * inv_n) * math.log(v * inv_n) for v in cb.values() if v > 0)
    if ha + hb <= 1e-12:
        return 1.0
    mi = 0.0
    for (a, b), v in cab.items():
        if v > 0:
            pab = v * inv_n
            mi += pab * math.log(pab / ((ca[a] * inv_n) * (cb[b] * inv_n)))
    return max(0.0, min(1.0, (2.0 * mi) / (ha + hb)))


def _louvain_local_moves(adj: list[dict[int, float]], k_node: list[float], two_m: float, rng: random.Random, max_passes: int) -> list[int]:
    """First phase of Louvain: move single nodes to the neighbouring community with the largest gain, until none moves."""
    comm = list(range(len(adj)))
    tot_w = list(k_node)
    order = list(range(len(adj)))

    for _ in range(max_passes):
        moved = False
        rng.shuffle(order)
        for u in order:
            ku = k_node[u]
            if ku <= 0.0:
                continue
            cu = comm[u]
            tot_w[cu] -= ku
            comm_weights: dict[int, float] = defaultdict(float)
            for v, w in adj[u].items():
                if v != u:
                    comm_weights[comm[v]] += w
            best_c = cu
            best_gain = comm_weights.get(cu, 0.0) - (ku * tot_w[cu]) / two_m
            for c_cand, k_in in comm_weights.items():
                gain = k_in - (ku * tot_w[c_cand]) / two_m
                if gain > best_gain + 1e-12 or (abs(gain - best_gain) <= 1e-12 and c_cand < best_c):
                    best_gain = gain
                    best_c = c_cand
            comm[u] = best_c
            tot_w[best_c] += ku
            if best_c != cu:
                moved = True
        if not moved:
            break
    return comm


def _louvain_modularity(
    n_nodes: int,
    adj: list[dict[int, float]],
    seed: int,
    max_passes: int = 12,
) -> tuple[list[int], float]:
    """Deterministic pure-Python Louvain modularity optimization: local moves, then the same on the graph of communities, until nothing merges."""
    if n_nodes == 0:
        return [], 0.0
    k_node = [sum(nbrs.values()) for nbrs in adj]
    two_m = sum(k_node)
    if two_m <= 1e-12:
        return list(range(n_nodes)), 0.0

    rng = random.Random(seed)
    comm = list(range(n_nodes))
    level_adj = adj
    while True:
        level_comm = _louvain_local_moves(level_adj, [sum(nbrs.values()) for nbrs in level_adj], two_m, rng, max_passes)
        ids = {c: i for i, c in enumerate(dict.fromkeys(level_comm))}
        if len(ids) == len(level_adj):
            break
        comm = [ids[level_comm[c]] for c in comm]
        # Each community becomes one node. The weight inside it stays as a loop, so that the total does not change.
        merged: list[dict[int, float]] = [defaultdict(float) for _ in ids]
        for u, nbrs in enumerate(level_adj):
            for v, w in nbrs.items():
                merged[ids[level_comm[u]]][ids[level_comm[v]]] += w
        level_adj = merged

    # Relabel deterministically 0..C-1 by first appearance
    remap: dict[int, int] = {}
    out_comm: list[int] = []
    for c in comm:
        if c not in remap:
            remap[c] = len(remap)
        out_comm.append(remap[c])

    # Compute exact modularity Q
    c_tot: dict[int, float] = defaultdict(float)
    c_in: dict[int, float] = defaultdict(float)
    for u in range(n_nodes):
        cu = out_comm[u]
        c_tot[cu] += k_node[u]
        for v, w in adj[u].items():
            if out_comm[v] == cu:
                c_in[cu] += w
    q = sum((c_in[c] / two_m) - (c_tot[c] / two_m) ** 2 for c in c_tot)
    return out_comm, q


def compute_network_audit(
    *,
    n_mods: int,
    modules: list[dict[str, Any]],
    out_adj: list[list[int]],
    sem_edge_lookup: dict[tuple[str, str], tuple[int, int]],
    decl_counts: list[int],
    louvain_seeds: int = 10,
) -> dict[str, Any]:
    """Compute the 4 Mathlib Network Structure (arXiv:2604.24797) diagnostics in pure Python:
    1. Transitive-import redundancy (strictly labeled *candidate* — never auto-pruned without Colab build).
    2. Imported-scope utilization & candidate zero-use direct imports.
    3. `typeUses`-weighted non-plumbing centrality (`type_pagerank` / `type_pagerank_q16`).
    4. Folder-vs-Louvain Community NMI across `louvain_seeds` deterministic seeds (default N=10).
    """
    # 1. Exact upstream reachability bitsets for transitive-import redundancy
    reach_bits: list[int] = [0] * n_mods
    for u in range(n_mods):
        seen = 0
        stack = list(out_adj[u])
        while stack:
            cur = stack.pop()
            bit = 1 << cur
            if not (seen & bit):
                seen |= bit
                stack.extend(out_adj[cur])
        reach_bits[u] = seen

    cand_redundant_per_mod: list[list[str]] = [[] for _ in range(n_mods)]
    total_direct_edges = 0
    total_redundant_edges = 0
    for u in range(n_mods):
        nbrs = out_adj[u]
        total_direct_edges += len(nbrs)
        if len(nbrs) <= 1:
            continue
        red: list[str] = []
        for v in nbrs:
            v_bit = 1 << v
            if any(w != v and (reach_bits[w] & v_bit) for w in nbrs):
                red.append(modules[v]["path"])
        if red:
            red.sort()
            cand_redundant_per_mod[u] = red
            total_redundant_edges += len(red)

    transitive_redundancy_pct = round(
        (100.0 * total_redundant_edges / total_direct_edges) if total_direct_edges else 0.0,
        2,
    )

    # 2. Imported-scope utilization & candidate zero-use direct imports
    has_semantic_edges = len(sem_edge_lookup) > 0
    scope_util_per_mod: list[float] = [0.0] * n_mods
    direct_hit_rate_per_mod: list[float] = [0.0] * n_mods
    cand_zero_use_per_mod: list[list[str]] = [[] for _ in range(n_mods)]
    util_samples: list[float] = []
    total_zero_use_edges = 0

    for u in range(n_mods):
        nbrs = out_adj[u]
        if not nbrs:
            continue
        um = modules[u]["path"]
        avail_decls = sum(max(1, decl_counts[v]) for v in nbrs)
        used_refs = 0
        used_imports = 0
        zero_imps: list[str] = []
        for v in nbrs:
            vm = modules[v]["path"]
            cu, tu = sem_edge_lookup.get((um, vm), (0, 0))
            if cu + tu > 0:
                used_imports += 1
                used_refs += cu + tu
            elif has_semantic_edges:
                zero_imps.append(vm)
        direct_hit_rate_per_mod[u] = round(used_imports / len(nbrs), 4)
        if has_semantic_edges:
            pct = round(min(100.0, (100.0 * used_refs / max(1, avail_decls))), 2)
            scope_util_per_mod[u] = pct
            if not _is_plumbing_module(modules[u]):
                util_samples.append(pct)
            if zero_imps:
                zero_imps.sort()
                cand_zero_use_per_mod[u] = zero_imps
                total_zero_use_edges += len(zero_imps)

    util_samples.sort()
    median_scope_util_pct = (
        round(util_samples[len(util_samples) // 2], 2) if util_samples else 0.0
    )

    # 3. `typeUses`-weighted non-plumbing PageRank
    is_plumb = [_is_plumbing_module(m) for m in modules]
    non_plumb_ids = [i for i in range(n_mods) if not is_plumb[i]]
    w_out: list[list[tuple[int, float]]] = [[] for _ in range(n_mods)]
    for u in non_plumb_ids:
        um = modules[u]["path"]
        rows: list[tuple[int, float]] = []
        for v in out_adj[u]:
            if is_plumb[v]:
                continue
            cu, tu = sem_edge_lookup.get((um, modules[v]["path"]), (0, 0))
            w = (float(tu) + 0.1 * float(cu)) if has_semantic_edges else 1.0
            if has_semantic_edges and w <= 0.0:
                w = 0.02
            if w > 0.0:
                rows.append((v, w))
        w_out[u] = rows

    tpr = _pagerank(w_out, non_plumb_ids)

    max_tpr = max((tpr[i] for i in non_plumb_ids), default=1.0)
    if max_tpr <= 0.0:
        max_tpr = 1.0
    type_pr_q16 = [
        0 if is_plumb[i] else min(65535, int(round(65535.0 * (tpr[i] / max_tpr))))
        for i in range(n_mods)
    ]

    top_type_hubs = sorted(
        non_plumb_ids, key=lambda i: (-type_pr_q16[i], -tpr[i], modules[i]["path"])
    )[:20]

    # 4. Deterministic N=10 Louvain community detection & Folder-vs-Community NMI
    np_idx_map = {orig: local for local, orig in enumerate(non_plumb_ids)}
    undir_adj: list[dict[int, float]] = [{} for _ in range(len(non_plumb_ids))]
    for u in non_plumb_ids:
        lu = np_idx_map[u]
        um = modules[u]["path"]
        for v in out_adj[u]:
            if is_plumb[v] or v == u:
                continue
            lv = np_idx_map[v]
            cu, tu = sem_edge_lookup.get((um, modules[v]["path"]), (0, 0))
            w = (1.0 + float(tu) + 0.25 * float(cu)) if has_semantic_edges else 1.0
            undir_adj[lu][lv] = undir_adj[lu].get(lv, 0.0) + w
            undir_adj[lv][lu] = undir_adj[lv].get(lu, 0.0) + w

    area_labels = [str(modules[i]["area"]) for i in non_plumb_ids]
    subsector_labels = [
        ".".join(modules[i]["path"].split(".")[:3]) for i in non_plumb_ids
    ]
    area_nmis: list[float] = []
    sub_nmis: list[float] = []
    mods_q: list[float] = []
    comm_counts: list[int] = []
    for seed in range(max(1, louvain_seeds)):
        comms, q_val = _louvain_modularity(len(non_plumb_ids), undir_adj, seed=seed)
        area_nmis.append(_compute_nmi(area_labels, comms))
        sub_nmis.append(_compute_nmi(subsector_labels, comms))
        mods_q.append(q_val)
        comm_counts.append(len(set(comms)))

    def _mean_std(vals: list[float]) -> tuple[float, float]:
        if not vals:
            return 0.0, 0.0
        mu = sum(vals) / len(vals)
        var = sum((x - mu) ** 2 for x in vals) / len(vals)
        return round(mu, 4), round(math.sqrt(var), 4)

    area_nmi_mean, area_nmi_std = _mean_std(area_nmis)
    sub_nmi_mean, sub_nmi_std = _mean_std(sub_nmis)
    mod_mean, _ = _mean_std(mods_q)
    mean_comms = round(sum(comm_counts) / max(1, len(comm_counts)), 1)

    # Top candidate redundant-import modules (non-plumbing, sorted by count)
    top_redundant_mods = sorted(
        (
            {
                "module": modules[i]["path"],
                "candidate_redundant_count": len(cand_redundant_per_mod[i]),
                "candidate_redundant_imports": cand_redundant_per_mod[i][:8],
                "candidate_only_note": "Verify via Colab lake build before pruning (instances/coercions/@[simp]).",
            }
            for i in non_plumb_ids
            if cand_redundant_per_mod[i]
        ),
        key=lambda r: (-r["candidate_redundant_count"], r["module"]),
    )[:25]

    return {
        "has_semantic_edges": has_semantic_edges,
        "type_pagerank": [round(v, 6) for v in tpr],
        "type_pagerank_q16": type_pr_q16,
        "candidate_redundant_imports": cand_redundant_per_mod,
        "candidate_zero_use_imports": cand_zero_use_per_mod,
        "scope_utilization_pct": scope_util_per_mod,
        "direct_import_hit_rate": direct_hit_rate_per_mod,
        "summary": {
            "schema": "ppl-network-audit-v1",
            "reference": "arXiv:2604.24797",
            "non_plumbing_modules": len(non_plumb_ids),
            "total_direct_import_edges": total_direct_edges,
            "candidate_transitive_redundant_edges": total_redundant_edges,
            "transitive_redundancy_pct": transitive_redundancy_pct,
            "candidate_zero_use_direct_edges": total_zero_use_edges,
            "median_scope_utilization_pct": median_scope_util_pct,
            "louvain_seeds": max(1, louvain_seeds),
            "folder_area_nmi_mean": area_nmi_mean,
            "folder_area_nmi_std": area_nmi_std,
            "folder_subsector_nmi_mean": sub_nmi_mean,
            "folder_subsector_nmi_std": sub_nmi_std,
            "louvain_modularity_mean": mod_mean,
            "louvain_communities_mean": mean_comms,
            "top_type_hubs": [
                {
                    "module": modules[i]["path"],
                    "area": modules[i]["area"],
                    "type_pagerank_q16": type_pr_q16[i],
                    "type_pagerank": round(tpr[i], 6),
                }
                for i in top_type_hubs
            ],
            "top_candidate_redundant_modules": top_redundant_mods,
            "pruning_policy": "candidate_only_verify_with_colab_lake_build",
        },
    }


def _tokenize_ident(s: str) -> set[str]:
    """Split CamelCase / snake_case / dot-separated identifiers into lowercase semantic tokens."""
    parts = re.findall(r"[A-Z]?[a-z]+|[A-Z]+(?=[A-Z]|$)|\d+", s or "")
    stop = {
        "physproof", "phys", "proof", "test", "tests", "validation", "foundations", "physics",
        "analysis", "targets", "algebra", "geometry", "util", "basic", "core", "def", "defs",
        "theorem", "lemma", "matches", "derived", "consistent", "value", "bound", "bounds",
        "real", "nat", "int", "bool", "prop", "type", "lean", "the", "and", "for", "with",
        "from", "of", "in", "to", "is", "by", "on", "at", "le", "lt", "ge", "gt", "eq", "ne",
        "add", "sub", "mul", "div", "pos", "neg", "nonneg", "zero", "one", "two", "three", "four",
        "s990", "s991", "s995", "s999", "s1003", "s1005", "s1007", "s1009", "s1011", "ratio", "scale",
        "gap", "model", "system", "state", "space", "map", "fun", "set", "list", "fin", "data",
        "free", "closed", "open", "strict", "full", "empty", "single", "all", "kernel", "closure",
        "limit", "sum", "input", "output", "ambient", "domain", "extension", "boundary", "neighborhood",
        "matching", "factor", "dense", "joint", "docstring", "general", "local", "shift", "order",
        "large", "small", "upper", "lower", "exact", "main", "part", "step", "case", "base", "norm",
        "unit", "point", "line", "path", "form", "rank", "rate", "pair", "side", "half", "high",
        "low", "non", "self", "only", "pre", "post", "aux", "helper", "check", "checks", "claim",
        "claims", "bench", "benchmark", "benchmarks", "corpus", "classic", "classics", "finite",
        "infinite", "continuous", "discrete", "linear", "nonlinear", "simple", "direct", "standard",
        "exists", "unique", "total", "const", "constant", "constants", "theory", "result", "results",
        "property", "properties", "lemma", "corollary", "definition", "structure", "class", "instance",
    }
    return {p.lower() for p in parts if len(p) >= 3 and p.lower() not in stop}


def _read_json_object(path: Path) -> dict[str, Any]:
    """A dossier or a dossier shard. A broken one stops the run, or an older copy would be published in its place without a word."""
    try:
        doc = json.loads(path.read_text(encoding="utf-8"))
    except ValueError as err:
        raise SystemExit(f"{path} is not valid JSON: {err}") from None
    if not isinstance(doc, dict):
        raise SystemExit(f"{path} is not a JSON object")
    return doc


def _short_axiom_name(full_name: str) -> str:
    parts = str(full_name).split(".")
    if len(parts) >= 2 and parts[-1] == "placeholder":
        return f"{parts[-2]}.placeholder"
    return parts[-1] if parts else str(full_name)


# Origin mapping of pregeometry/emergence placeholder modules so deleting unproved
# .placeholder axioms (moving them to retiredFrontierResearchItems without a matching
# proved assert_axiom_retired discharge) never inflates sk_pure, eta, or gut_score even
# on a clean --out-dir _fresh build without prior shard caches.
UNPROVED_PLACEHOLDER_ORIGIN_MODULES: dict[str, frozenset[str]] = {
    "PhysProof.Targets.PregeometryTarget": frozenset({
        "PregeometryThesisHolds.placeholder",
        "BitsToGeometryHolds.placeholder",
        "GeometryToGravityHolds.placeholder",
        "GravityToMatterHolds.placeholder",
        "BootstrapHolds.placeholder",
        "UniverseBitCountBoundHolds.placeholder",
    }),
    "PhysProof.Targets.HolographicEntropy": frozenset({
        "BoussoBoundHolds.placeholder",
        "HolographicPrincipleHolds.placeholder",
        "EntanglementIsGeometryHolds.placeholder",
    }),
    "PhysProof.Physics.QFT.Constructive.SymmetryRecovery": frozenset({
        "ContinuumLimitImpliesPoincareHolds.placeholder",
        "ItFromBitHandlesContinuousSymmetriesHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.BenincasaDowkerAction": frozenset({
        "BDActionContinuumLimitHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.CausalDynamicalTriangulations": frozenset({
        "CdtPhaseStructureHolds.placeholder",
        "CdtSpectralDimensionReductionHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.DimensionalEmergence": frozenset({
        "SpontaneousDimensionalReductionHolds.placeholder",
        "LawWithoutLawHolds.placeholder",
        "BitCountDeterminesDimensionHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.FaithfulEmbedding": frozenset({
        "HauptvermutungHolds.placeholder",
        "MalamentTheoremHolds.placeholder",
        "KleitmanRothschildHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.ReggeCalculus": frozenset({
        "CheegerMullerSchraderHolds.placeholder",
        "ReggeParallelsWilsonHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.SpinfoamModel": frozenset({
        "SpinfoamBoundaryHolds.placeholder",
        "BarrettCraneAmplitudeHolds.placeholder",
        "EPRLAmplitudeHolds.placeholder",
        "SpinfoamReggeLimitHolds.placeholder",
        "SpinfoamPartitionFunctionHolds.placeholder",
        "SpinfoamCosmologicalConstantHolds.placeholder",
    }),
    "PhysProof.Foundations.Pregeometry.TensorNetwork": frozenset({
        "BondIsBekenstein.placeholder",
    }),
    "PhysProof.Physics.Quantum.WheelerDeWitt": frozenset({
        "HartleHawkingNoBoundaryHolds.placeholder",
    }),
    "PhysProof.Foundations.Metatheory.Soundness": frozenset({
        "typeCheck_sound",
    }),
    "PhysProof.Foundations.Metatheory.SheafOfSorries": frozenset({
        "correspondence_falsifier_axiom_discharged_to_H2",
        "correspondence_falsifier_specified_to_H1",
    }),
}


# Axioms withdrawn or replaced by narrower theorems without proving the original
# statement (23 withdrawn + 1 narrower replacement BondIsBekenstein.placeholder in
# the combined proofs landing), even when locked via `assert_axiom_retired` in
# RootGates.lean so none can silently return. New proof modules (KleitmanRothschild,
# SpinfoamBoundary, BarrettCrane10j, BenincasaDowker2D, VerifiedTypeInference*,
# SheafOfSorriesFalsifier) are distinct modules and stay credited for what they prove
# themselves; only removing these axioms from their origin modules must not raise a score.
WITHDRAWN_UNPROVED_PLACEHOLDERS: frozenset[str] = frozenset({
    "PregeometryThesisHolds.placeholder",
    "BitsToGeometryHolds.placeholder",
    "GeometryToGravityHolds.placeholder",
    "GravityToMatterHolds.placeholder",
    "BootstrapHolds.placeholder",
    "UniverseBitCountBoundHolds.placeholder",
    "HolographicPrincipleHolds.placeholder",
    "EntanglementIsGeometryHolds.placeholder",
    "SpontaneousDimensionalReductionHolds.placeholder",
    "LawWithoutLawHolds.placeholder",
    "BitCountDeterminesDimensionHolds.placeholder",
    "BondIsBekenstein.placeholder",
    "ReggeParallelsWilsonHolds.placeholder",
    "CdtPhaseStructureHolds.placeholder",
    "CdtSpectralDimensionReductionHolds.placeholder",
    "HartleHawkingNoBoundaryHolds.placeholder",
    "ItFromBitHandlesContinuousSymmetriesHolds.placeholder",
    "KleitmanRothschildHolds.placeholder",
    "SpinfoamBoundaryHolds.placeholder",
    "BarrettCraneAmplitudeHolds.placeholder",
    "BDActionContinuumLimitHolds.placeholder",
    "typeCheck_sound",
    "correspondence_falsifier_axiom_discharged_to_H2",
    "correspondence_falsifier_specified_to_H1",
})


def collect_unproved_retired_placeholders(repo: Path) -> set[str]:
    """Return short axiom names that were deleted, withdrawn, or replaced by a narrower
    statement without discharging the original claim — covering (1) frontier placeholders
    in retiredFrontierResearchItems lacking an `assert_axiom_retired` lock, and (2) any
    retired/locked axiom (frontier or unlisted metatheory) in WITHDRAWN_UNPROVED_PLACEHOLDERS
    or `withdrawnFrontierPlaceholderItems`."""
    ax_lists_p = repo / "PhysProof" / "Axioms" / "AxiomLists.lean"
    root_gates_p = repo / "PhysProof" / "Validation" / "RootGates.lean"
    if not ax_lists_p.is_file() or not root_gates_p.is_file():
        return set()
    ax_txt = ax_lists_p.read_text(encoding="utf-8", errors="replace")
    rg_txt = root_gates_p.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"def\s+retiredFrontierResearchItems\s*:\s*List String\s*:=\s*\[(.*?)\]", ax_txt, re.S)
    retired_frontier = set(re.findall(r'"([^"]+)"', m.group(1))) if m else set()
    mw = re.search(r"def\s+withdrawnFrontierPlaceholderItems\s*:\s*List String\s*:=\s*\[(.*?)\]", ax_txt, re.S)
    explicit_withdrawn = set(re.findall(r'"([^"]+)"', mw.group(1))) if mw else set()
    retired_gate_shorts = {
        _short_axiom_name(x)
        for x in re.findall(r'assert_axiom_retired\s+"([^"]+)"', rg_txt)
    }
    unproved_unlocked = {
        x
        for x in retired_frontier
        if (x.endswith(".placeholder") or "Holds" in x) and x not in retired_gate_shorts
    }
    retired_all_shorts = retired_frontier | retired_gate_shorts
    withdrawn_locked = retired_all_shorts & (WITHDRAWN_UNPROVED_PLACEHOLDERS | explicit_withdrawn)
    return unproved_unlocked | withdrawn_locked | explicit_withdrawn


def compute_purity_and_placeholder_flags(
    *,
    mpath: str,
    axioms_known: bool,
    custom_axioms: list[str],
    prev_axioms: list[str],
    has_sorry: bool,
    uses_nd: bool,
    is_probe_degen_dom: bool,
    unproved_retired_placeholders: set[str],
) -> tuple[bool, bool, float]:
    """Compute (has_opaque_placeholder, has_unproved_retired_placeholder, sk_pure).
    Deleting an unproved .placeholder axiom into retiredFrontierResearchItems without a
    matching proved assert_axiom_retired lock preserves sk_pure = 0.0 (zero score laundering)."""
    has_opaque_placeholder = any(a.endswith(".placeholder") or "Holds" in a for a in custom_axioms)
    origin_phs = UNPROVED_PLACEHOLDER_ORIGIN_MODULES.get(mpath, frozenset())
    prev_shorts = {_short_axiom_name(a) for a in prev_axioms}
    has_unproved_retired_placeholder = bool(
        unproved_retired_placeholders
        and (
            bool(origin_phs & unproved_retired_placeholders)
            or bool(prev_shorts & unproved_retired_placeholders)
        )
    )
    effective_placeholder_cap = has_opaque_placeholder or has_unproved_retired_placeholder
    if not axioms_known:
        sk_pure = 0.0
    elif effective_placeholder_cap:
        sk_pure = 0.0
    elif not has_sorry and not custom_axioms and not uses_nd:
        sk_pure = 10.0
    elif not has_sorry and not custom_axioms and uses_nd:
        sk_pure = 8.0
    elif not has_sorry and custom_axioms:
        sk_pure = 4.0
    elif has_sorry and not is_probe_degen_dom:
        sk_pure = 1.5
    else:
        sk_pure = 0.0
    return has_opaque_placeholder, has_unproved_retired_placeholder, sk_pure


def compute_epistemic_eta(
    *,
    has_toy_or_stmt: bool,
    has_opaque_placeholder: bool,
    has_unproved_retired_placeholder: bool,
    is_probe_degen_dom: bool,
    has_custom_axioms: bool,
    has_sorry: bool,
) -> float:
    """Multiplicative Epistemic Integrity Multiplier eta in [0.20, 1.00]."""
    if has_toy_or_stmt or has_opaque_placeholder or has_unproved_retired_placeholder or is_probe_degen_dom:
        return 0.20
    if has_custom_axioms:
        return 0.45
    if has_sorry:
        return 0.65
    return 1.00


def build_metadata_v2_and_pplg(
    *,
    repo: Path,
    out_dir: Path,
    head_sha: str,
    toolchain: str,
    modules: list[dict[str, Any]],
    known: dict[str, int],
    areas: list[str],
    area_to_id: dict[str, int],
    coords: list[tuple[float, float, float]],
    edges: list[tuple[int, int]],
    out_adj: list[list[int]],
    in_adj: list[list[int]],
    mod_imports: dict[str, list[str]],
    tags_by_mod: dict[str, list[dict[str, Any]]],
    scopes_by_mod: dict[str, list[dict[str, Any]]],
    scope_grade_to_nib: dict[str, int],
    scope_conservative_order: dict[str, int],
    env_raw_path: Path | None = None,
    build_profile_path: Path | None = None,
    dossiers_dir: Path | None = None,
    citation_lock_path: Path | None = None,
    soc_json_path: Path | None = None,
    proofs_json_path: Path | None = None,
    git_ref: str | None = None,
) -> dict[str, Any]:
    """Merge Engine 2A + Engine 2B + third-party manifest + soc.json + citation_lock + dossiers,
    and emit PPLG v2 (`graph.bin`), compact `env-manifest.json` (`v2`), lazy `dossier-<area>.json` shards,
    and Step 2 Discovery Funnels (Funnel A + Funnel B).
    """
    n_mods = len(modules)
    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    default_data_dir = Path(__file__).resolve().parent.parent / "public" / "data"

    # 1. Load Engine 2A raw JSON (or existing v2 env-manifest.json fallback in out_dir or public/data)
    env_raw: dict[str, Any] = {}
    for ep_cand in (env_raw_path, out_dir / "env-manifest.json", default_data_dir / "env-manifest.json"):
        if ep_cand and ep_cand.is_file():
            cand = json.loads(ep_cand.read_text(encoding="utf-8"))
            if isinstance(cand, dict) and cand.get("moduleMetrics"):
                env_raw = cand
                break

    raw_mod_metrics: dict[str, Any] = env_raw.get("moduleMetrics") or {}
    emp_dump: dict[str, Any] = env_raw.get("empiricalDump") or {}
    compact_se_by_src: dict[str, list[dict[str, Any]]] = unpack_compact_semantic_edges(env_raw.get("semanticEdges"))

    # 1b. If using a compacted env-manifest.json (missing declSigs/semanticEdges), preserve
    # decl_names and semantic_edges from existing compiled dossier-*.json shards so CI `--out-dir _fresh`
    # runs remain 100% lossless!
    prev_shard_kt: dict[str, dict[str, Any]] = {}
    prev_shard_rd: dict[str, dict[str, Any]] = {}
    active_mod_paths: set[str] = {str(m["path"]) for m in modules}
    for sdir in (out_dir, default_data_dir):
        if sdir.is_dir():
            for sp in sorted(sdir.glob("dossier-*.json")):
                sdoc = _read_json_object(sp)
                for mp, ment in (sdoc.get("modules") or {}).items():
                    if mp not in active_mod_paths:
                        continue
                    if isinstance(ment, dict):
                        kt_prev = ment.get("kernel_truth") if isinstance(ment.get("kernel_truth"), dict) else {}
                        ek_prev = ment.get("empirical_kernel") if isinstance(ment.get("empirical_kernel"), dict) else {}
                        if mp not in prev_shard_kt and kt_prev:
                            prev_shard_kt[mp] = kt_prev
                        if mp not in prev_shard_rd and isinstance(ment.get("research_dossier"), dict):
                            prev_shard_rd[mp] = hydrate_wire_dossier(ment["research_dossier"], mp, kt_prev, ek_prev)

    # 2. Load Engine 2B build-profile.json
    build_profiles: dict[str, dict[str, Any]] = {}
    for bp_file in (build_profile_path, out_dir / "build-profile.json", default_data_dir / "build-profile.json"):
        if bp_file and bp_file.is_file():
            bp_doc = json.loads(bp_file.read_text(encoding="utf-8"))
            if isinstance(bp_doc.get("modules"), dict):
                build_profiles = bp_doc["modules"]
                break

    # 3. Load citation_lock.json
    lock_doc: dict[str, Any] = {}
    for lp in (citation_lock_path, repo / "citation_lock.json", out_dir / "citation-lock.json", default_data_dir / "citation-lock.json"):
        if lp and lp.is_file():
            lock_doc = json.loads(lp.read_text(encoding="utf-8"))
            break

    unproved_retired_placeholders = collect_unproved_retired_placeholders(repo)
    lock_entries: dict[str, Any] = lock_doc.get("entries") or {}

    # 4. Load soc.json (B3 verified hardware chain)
    soc_doc: dict[str, Any] = {}
    for sf in (soc_json_path, out_dir / "soc.json", default_data_dir / "soc.json"):
        if sf and sf.is_file():
            soc_doc = json.loads(sf.read_text(encoding="utf-8"))
            break
    b3_soc_by_mod: dict[str, dict[str, Any]] = {}
    for edge in soc_doc.get("theorem_to_silicon_chain") or []:
        pm = edge.get("physproof_module") or edge.get("physproofModule")
        if pm:
            b3_soc_by_mod[str(pm)] = edge

    # 5. Load proofs.json (for calibrating nanoda_closure_est_kb)
    proofs_by_mod: dict[str, dict[str, Any]] = {}
    for pf in (proofs_json_path, out_dir / "proofs.json", default_data_dir / "proofs.json"):
        if pf and pf.is_file():
            pdoc = json.loads(pf.read_text(encoding="utf-8"))
            for pr in pdoc.get("proofs") or []:
                if pr.get("module"):
                    proofs_by_mod[str(pr["module"])] = pr
            break

    # 6. Load LICENSES/third-party-manifest.json
    third_party = load_third_party_manifest(repo)

    # 7. Load Layer-3 dossiers from dossiers/<area>/*.json
    layer3_by_mod: dict[str, dict[str, Any]] = {}
    ddir = dossiers_dir or (Path(__file__).resolve().parent.parent / "dossiers")
    if ddir.is_dir():
        for dp in sorted(ddir.rglob("*.json")):
            if dp.name.startswith("schema."):
                continue
            ddoc = _read_json_object(dp)
            if ddoc.get("module"):
                layer3_by_mod[str(ddoc["module"])] = ddoc
    for mp, rd in prev_shard_rd.items():
        if mp not in layer3_by_mod:
            layer3_by_mod[mp] = rd

    # 8. Compute Graph Topology across all modules
    topo = compute_graph_topology(n_mods, out_adj, in_adj, modules, mod_imports)

    # 9. Process Engine 2A Empirical Dump + Citation Lock C2 check
    raw_measurements: list[dict[str, Any]] = emp_dump.get("measurements") or []
    raw_refutations: list[dict[str, Any]] = emp_dump.get("refutations") or []
    raw_e3_witnesses: list[dict[str, Any]] = empirical_grades.counted_witnesses(emp_dump.get("e3Witnesses"))
    raw_e3_rejected: list[dict[str, Any]] = emp_dump.get("e3RejectedCandidates") or []

    meas_by_mod: dict[str, list[dict[str, Any]]] = {}
    meas_by_name: dict[str, dict[str, Any]] = {}
    for ms in raw_measurements:
        doi_norm = normalize_doi(str(ms.get("doi") or ""))
        ckey = f"doi:{doi_norm}" if doi_norm else ""
        lent = lock_entries.get(ckey) if ckey else None
        lock_status = str(lent.get("status", "missing")) if isinstance(lent, dict) else ("missing_doi" if not doi_norm else "unlocked")
        retracted = bool(lent.get("retracted", False)) if isinstance(lent, dict) else False
        reasons = set(ms.get("c2RejectReasons") or [])
        m_name_low = str(ms.get("name") or "").lower()
        m_src_low = str(ms.get("source") or "").lower()
        m_exp_low = str(ms.get("experimentName") or "").lower()
        m_mod_str = str(ms.get("module") or "")
        is_mutant_or_fixture = bool(
            ms.get("isMutantOrFixture")
            or ("hypothetical_mutant_or_fixture" in reasons)
            or ("synthetic_demo_doi" in reasons)
            or ("mutant" in m_name_low)
            or ("mutation test" in m_src_low)
            or ("falsifier" in m_src_low)
            or ("hypothetical" in m_src_low)
            or ("toy example" in m_src_low)
            or (m_src_low.strip() == "test")
            or ("not a datum" in m_exp_low)
            or m_mod_str.endswith((".MutationTest", ".Consistency", ".Falsifiability", ".EmpiricalDischarge"))
        )
        is_cit_defect = bool(
            ms.get("citationDefect")
            or ("citation_defect" in reasons)
            or ("citation defect" in m_src_low)
            or ("experimental source unidentified" in m_src_low)
            or ("unidentified" in m_src_low and not doi_norm)
        )
        ms_enriched = {
            **ms,
            "citation_key": ckey,
            "lock_status": lock_status,
            "retracted": retracted,
            "isMutantOrFixture": is_mutant_or_fixture,
            "citationDefect": is_cit_defect,
        }
        if m_mod_str:
            meas_by_mod.setdefault(m_mod_str, []).append(ms_enriched)
        if ms.get("name"):
            meas_by_name[str(ms["name"])] = ms_enriched

    refuted_mods: set[str] = {str(r.get("module") or "") for r in raw_refutations if r.get("module")}

    verified_e3_by_mod: dict[str, list[dict[str, Any]]] = {}
    verified_e3_edges: set[tuple[str, str]] = set()
    for w in raw_e3_witnesses:
        doi_norm = normalize_doi(str(w.get("doi") or ""))
        ckey = f"doi:{doi_norm}" if doi_norm else ""
        lent = lock_entries.get(ckey) if ckey else None
        lock_ok = (
            bool(doi_norm)
            and not SYNTHETIC_DOI_RE.match(doi_norm)
            and isinstance(lent, dict)
            and lent.get("status") == "verified"
            and lent.get("retracted") is False
        )
        if w.get("c1Pass") and w.get("c2KernelPass") and w.get("c3Pass") and w.get("c4Pass") and lock_ok:
            tm = str(w["theoryModule"])
            vm = str(w["validationModule"])
            verified_e3_by_mod.setdefault(tm, []).append({**w, "citation_key": ckey, "lock_status": "verified"})
            verified_e3_edges.add((vm, tm))

    e3_rejected_by_mod: dict[str, list[dict[str, Any]]] = {}
    for rj in raw_e3_rejected:
        tm = str(rj.get("theoryModule") or "")
        if tm:
            e3_rejected_by_mod.setdefault(tm, []).append(rj)

    # 9b. The named grades. A folder, a file name or an import never raises a grade.
    e4_mods: set[str] = {m["path"] for m in modules if m["path"] in empirical_grades.E4_MODULES}
    e35_mods: set[str] = {m["path"] for m in modules if m["path"] in empirical_grades.E35_MODULES}
    e3_certificates: set[str] = {m["path"] for m in modules if m["path"] in empirical_grades.E3_CERTIFICATES}
    graded = e4_mods | e35_mods | e3_certificates
    for bridge in sorted(graded):
        if bridge.startswith("PhysProof.Validation.RawData.") and bridge.endswith("Bridge"):
            for imp in mod_imports.get(bridge, ()):
                if imp in graded or imp in verified_e3_by_mod:
                    verified_e3_edges.add((bridge, imp))

    # Calibrate nanoda_closure_est_kb scaling factor from proofs.json real closures
    kb_ratios: list[float] = []
    for pmod, prec in proofs_by_mod.items():
        rm = raw_mod_metrics.get(pmod) or {}
        pm_c = rm.get("proofMass") or {}
        dag = int(pm_c.get("exprDagNodes") or pm_c.get("expr_dag_nodes") or 0)
        raw_b = int(prec.get("raw_bytes") or 0)
        if dag > 10 and raw_b > 0:
            kb_ratios.append((raw_b / 1024.0) / dag)
    kb_per_dag_node = (sum(kb_ratios) / len(kb_ratios)) if kb_ratios else 0.048

    perm_sorry_set = set(env_raw.get("permanentSorryModules") or [])
    if not perm_sorry_set:
        perm_sorry_set = {m["path"] for m in modules if m["perm_gap"]}

    # Build validation token index + IDF weights for Funnel B overlap scoring
    val_mod_tokens: dict[str, set[str]] = {}
    val_mod_leaf_tokens: dict[str, set[str]] = {}
    val_mod_meas_count: dict[str, int] = {}
    tok_df: dict[str, int] = {}
    for vm, mlist in meas_by_mod.items():
        non_mut = [x for x in mlist if not x.get("isMutantOrFixture")]
        if not non_mut:
            continue
        leaf_t = _tokenize_ident(vm.split(".")[-1])
        toks = set(leaf_t)
        for ms in non_mut:
            toks |= _tokenize_ident(str(ms.get("name") or ""))
            toks |= _tokenize_ident(str(ms.get("experimentName") or ""))
        val_mod_tokens[vm] = toks
        val_mod_leaf_tokens[vm] = leaf_t
        val_mod_meas_count[vm] = len(non_mut)
        for tk in toks:
            tok_df[tk] = tok_df.get(tk, 0) + 1
    n_val_mods = max(1, len(val_mod_tokens))
    tok_idf: dict[str, float] = {
        tk: math.log((n_val_mods + 1.0) / (df + 0.5)) + 0.5
        for tk, df in tok_df.items()
    }

    # 10. Per-module merged Layer-2 + Layer-2.5 + Layer-3 synthesis
    compact_module_metrics: dict[str, Any] = {}
    shards_by_slug: dict[str, dict[str, Any]] = {}
    node_ext_rows: list[tuple[int, int, int, int, int, int, int, int]] = []
    funnel_a_rows: list[dict[str, Any]] = []
    funnel_b_rows: list[dict[str, Any]] = []
    sem_edge_lookup: dict[tuple[str, str], tuple[int, int]] = {}
    e2_candidate_edges: list[tuple[int, int]] = []

    for idx, m in enumerate(modules):
        mpath = m["path"]
        area = m["area"]
        slug = area_to_slug(area)
        rm = raw_mod_metrics.get(mpath) or {}
        bp = build_profiles.get(mpath) or {}

        # Decl names & signatures — compute live AST SHA-256 directly from `.lean` source when `declSigs` is omitted
        prev_kt = prev_shard_kt.get(mpath) or {}
        decl_sigs = rm.get("declSigs") or []
        src_text = read_repo_source_text(repo, str(m.get("rel") or ""), git_ref=git_ref)
        live_decl_sigs = extract_lean_decl_sigs_from_source(src_text) if src_text is not None else []
        ast_decl_sig_sha = sha256_canonical(live_decl_sigs) if src_text is not None else ""
        if decl_sigs:
            decl_names = [str(row[0]) for row in decl_sigs if isinstance(row, list) and row]
            decl_sig_sha = sha256_canonical(decl_sigs)
        else:
            prev_names = [str(x) for x in (rm.get("declNames") or prev_kt.get("decl_names") or [])]
            if src_text is not None:
                unchanged = rm.get("astDeclSigSha256") == ast_decl_sig_sha
                live_names = [] if prev_names and unchanged else lean_decl_names(src_text)
                decl_names = merge_decl_names(prev_names, live_names, unchanged=unchanged)
                decl_sig_sha = ast_decl_sig_sha
            else:
                decl_names = prev_names
                decl_sig_sha = (
                    (rm.get("fingerprints") or {}).get("decl_sig_sha256")
                    or (prev_kt.get("fingerprints") or {}).get("decl_sig_sha256")
                    or sha256_canonical(decl_names)
                )

        axioms_list, axiom_mask = measured_axioms(rm, prev_kt, has_decls=bool(decl_names))
        axiom_sha = (
            (rm.get("fingerprints") or {}).get("axiom_closure_sha256")
            or (prev_kt.get("fingerprints") or {}).get("axiom_closure_sha256")
            or sha256_canonical(axioms_list or [])
        )

        # Linked measurements (for empirical_links_sha256 — strictly deterministic from Layer 2 + lockfile!)
        mod_e3 = verified_e3_by_mod.get(mpath, [])
        own_meas = meas_by_mod.get(mpath, [])
        importing_val_meas: list[dict[str, Any]] = []
        for imp_idx in in_adj[idx]:
            imp_path = modules[imp_idx]["path"]
            if imp_path.startswith("PhysProof.Validation.") and imp_path in meas_by_mod:
                importing_val_meas.extend(meas_by_mod[imp_path])

        mod_scopes = scopes_by_mod.get(mpath, [])
        scope_grades_sorted = sorted(str(sc["grade"]) for sc in mod_scopes)
        emp_fp_payload = {
            "e3": sorted(
                [
                    [
                        w["validationModule"],
                        w["validationTheorem"],
                        w["theoryDecl"],
                        w["measurementDecl"],
                        w["citation_key"],
                        w["lock_status"],
                    ]
                    for w in mod_e3
                ]
            ),
            "own_measurements": sorted(
                [
                    [ms["name"], ms["citation_key"], ms["lock_status"], bool(ms["retracted"])]
                    for ms in own_meas
                ]
            ),
            "importing_val_measurements": sorted(
                [
                    [ms["name"], ms["citation_key"], ms["lock_status"], bool(ms["retracted"])]
                    for ms in importing_val_meas
                ]
            ),
            "headline_scopes": scope_grades_sorted,
            "perm_sorry": mpath in perm_sorry_set,
        }
        emp_sha = sha256_canonical(emp_fp_payload)

        fingerprints = {
            "decl_sig_sha256": decl_sig_sha,
            "axiom_closure_sha256": axiom_sha,
            "empirical_links_sha256": emp_sha,
        }

        # Constructivity (two-axis — supports raw Engine 2A camelCase & compact env-manifest snake_case)
        con_raw = rm.get("constructivity") if isinstance(rm.get("constructivity"), dict) else rm
        data_comp = int(con_raw.get("dataComputable") if con_raw.get("dataComputable") is not None else (con_raw.get("data_computable") or 0))
        data_tot = int(con_raw.get("dataTotal") if con_raw.get("dataTotal") is not None else (con_raw.get("data_total") or 0))
        prop_con = int(con_raw.get("propConstructive") if con_raw.get("propConstructive") is not None else (con_raw.get("prop_constructive") or 0))
        prop_tot = int(con_raw.get("propTotal") if con_raw.get("propTotal") is not None else (con_raw.get("prop_total") or 0))
        uses_nd = bool(con_raw.get("usesNativeDecide") if con_raw.get("usesNativeDecide") is not None else con_raw.get("uses_native_decide", m["native_decide"]))
        fin_ratio = float(con_raw.get("finiteDomainRatio") if con_raw.get("finiteDomainRatio") is not None else (con_raw.get("finite_domain_ratio") or 0.0))
        extract_class = str(con_raw.get("extractClass") or con_raw.get("extract_class") or ("sorry_gap" if m["sorrys"] > 0 else "classical_prop"))
        constructive_pct = 255 if data_tot == 0 else min(100, int(round(100.0 * data_comp / data_tot)))
        constructivity = {
            "data_computable": data_comp,
            "data_total": data_tot,
            "prop_constructive": prop_con,
            "prop_total": prop_tot,
            "uses_native_decide": uses_nd,
            "finite_domain_ratio": round(fin_ratio, 4),
            "extract_class": extract_class,
            "constructive_pct": constructive_pct,
        }

        # Algebraic signature & Proof mass (supports raw Engine 2A camelCase & compact snake_case)
        alg_raw = rm.get("algebraicSig") or {}
        def _clean_bucket(d: Any) -> dict[str, int]:
            if not isinstance(d, dict):
                return {}
            return {k: int(v) for k, v in d.items() if k != "total" and int(v) > 0}
        algebraic_sig = {
            "finite_extractable": _clean_bucket(alg_raw.get("finite") or alg_raw.get("finiteExtractable") or alg_raw.get("finite_extractable")),
            "analysis_physics": _clean_bucket(alg_raw.get("analysis") or alg_raw.get("analysisPhysics") or alg_raw.get("analysis_physics")),
            "computability_logic": _clean_bucket(alg_raw.get("computability") or alg_raw.get("computabilityLogic") or alg_raw.get("computability_logic")),
            "empirical_metrology": _clean_bucket(alg_raw.get("empirical") or alg_raw.get("empiricalMetrology") or alg_raw.get("empirical_metrology")),
        }
        pm_raw = rm.get("proofMass") or {}
        dag_nodes = int(pm_raw.get("exprDagNodes") if pm_raw.get("exprDagNodes") is not None else (pm_raw.get("expr_dag_nodes") or 0))
        stmt_nodes = int(pm_raw.get("stmtNodes") if pm_raw.get("stmtNodes") is not None else (pm_raw.get("stmt_nodes") or 0))
        p_ratio = float(pm_raw.get("proofToStmtRatio") if pm_raw.get("proofToStmtRatio") is not None else (pm_raw.get("proof_to_stmt_ratio") or 0.0))
        max_univ = int(pm_raw.get("maxUniverse") if pm_raw.get("maxUniverse") is not None else (pm_raw.get("max_universe") or 0))
        if mpath in proofs_by_mod and proofs_by_mod[mpath].get("raw_bytes"):
            nanoda_kb = max(1, int(round(proofs_by_mod[mpath]["raw_bytes"] / 1024.0)))
        elif dag_nodes > 0:
            nanoda_kb = max(1, int(round(dag_nodes * kb_per_dag_node)))
        else:
            nanoda_kb = int(pm_raw.get("nanodaClosureEstKb") if pm_raw.get("nanodaClosureEstKb") is not None else (pm_raw.get("nanoda_closure_est_kb") or 0))
        proof_mass = {
            "expr_dag_nodes": dag_nodes,
            "stmt_nodes": stmt_nodes,
            "proof_to_stmt_ratio": round(p_ratio, 2),
            "max_universe": max_univ,
            "nanoda_closure_est_kb": nanoda_kb,
        }

        # Profiler (Engine 2B)
        elab_ms = int(bp.get("elab_ms") or 0)
        kernel_ms = int(bp.get("kernel_ms") or 0)
        heartbeats = int(bp.get("heartbeats") or 0)
        profiler = {
            "elab_ms": elab_ms,
            "kernel_ms": kernel_ms,
            "heartbeats": heartbeats,
            "profiled": bool(bp),
        }

        # Semantic edges (preserves from raw Engine 2A, compact env-manifest semanticEdges, or previous compiled shard)
        def _se_uses(se: dict[str, Any]) -> tuple[int, int]:
            cu = int(se.get("constUses") if se.get("constUses") is not None else (se.get("const_uses") or 0))
            tu = int(se.get("typeUses") if se.get("typeUses") is not None else (se.get("type_uses") or 0))
            return cu, tu

        rm_se = rm.get("semanticEdges") or []
        prev_se = prev_kt.get("semantic_edges") or []
        comp_se = compact_se_by_src.get(mpath) or []
        if rm_se:
            sem_edges = rm_se
        elif comp_se and (not prev_se or all(_se_uses(x) == (0, 0) for x in prev_se)):
            sem_edges = comp_se
        else:
            sem_edges = prev_se or comp_se
        for se in sem_edges:
            tgt = str(se.get("target") or "")
            if tgt:
                cu, tu = _se_uses(se)
                sem_edge_lookup[(mpath, tgt)] = (cu, tu)

        # Epistemic audit
        ea_raw = rm.get("epistemicAudit") or {}
        adv_guards = [str(x) for x in (ea_raw.get("adversarialGuards") or ea_raw.get("adversarial_guards") or [])]
        probe_premises = [str(x) for x in (ea_raw.get("probePremises") or ea_raw.get("probe_premises") or [])]
        degen_signals = ea_raw.get("degenerateSignals") or ea_raw.get("degenerate_signals") or []
        epistemic_audit = {
            "adversarial_guards": adv_guards,
            "probe_premises": probe_premises,
            "degenerate_signals": degen_signals,
        }

        # SPDX & SoC B3 bridge
        spdx_rec = third_party.get(mpath)
        if not spdx_rec:
            is_epde = m["vendored"] and str(m.get("rel") or "").startswith("vendor/elliptic-pde/")
            spdx_rec = {
                "license": "Apache-2.0" if is_epde else ("MIT" if m["vendored"] else "CC0-1.0"),
                "upstream_repo": (
                    "https://github.com/alejandro-soto-franco/EllipticPDE"
                    if is_epde
                    else ("https://github.com/Timeroot/Lean-QuantumInfo" if m["vendored"] else "")
                ),
                "upstream_commit": "216a5e796a8296878a5fe70b9bb4cfa4d0ea6538" if is_epde else "",
                "source_path": m["rel"],
                "copyright": "",
            }
        soc_bridge = b3_soc_by_mod.get(mpath)
        l3_doc = layer3_by_mod.get(mpath)

        # Determine Bridge tier & Empirical tier (auto-detecting PhysProofSoC B2b & PhysProofISA B2a kernel imports!)
        mod_imp_set = set(mod_imports.get(mpath, ()))
        has_soc_imp = any(imp.startswith("PhysProofSoC.") for imp in mod_imp_set)
        has_isa_imp = any(imp.startswith(("PhysProofISA.", "PhysProofOS.")) for imp in mod_imp_set)
        if soc_bridge:
            bridge_tier = "B3"
        elif has_soc_imp:
            bridge_tier = "B2b"
        elif has_isa_imp:
            bridge_tier = "B2a"
        elif l3_doc and l3_doc.get("bridge", {}).get("tier"):
            bridge_tier = str(l3_doc["bridge"]["tier"])
        else:
            bridge_tier = "B0"

        emp_tier = resolve_empirical_tier(
            mpath, e4_mods, e35_mods, mod_e3 or mpath in e3_certificates, l3_doc, own_meas, importing_val_meas
        )

        # Scope grade nibble
        if mod_scopes:
            primary_grade = min(
                (str(sc["grade"]) for sc in mod_scopes),
                key=lambda g: scope_conservative_order.get(g, 99),
            )
            scope_nib = scope_grade_to_nib.get(primary_grade, 0)
        else:
            primary_grade = "none"
            scope_nib = 0

        has_toy_or_stmt = any(str(sc["grade"]) in ("toy_model", "statement_only") for sc in mod_scopes)
        is_perm_sorry = mpath in perm_sorry_set

        # Discovery Funnel A score (Unlinked B1/B2 OS/Silicon Bridge Candidates)
        sub_parts = mpath.split(".")
        subsector = sub_parts[2] if len(sub_parts) >= 4 else ""
        is_unlinked_theory = (
            not m["vendored"]
            and not soc_bridge
            and area not in ("Validation", "Util", "(Root)")
            and not mpath.endswith((".All", ".Linter", ".Smoke"))
            and m["sorrys"] == 0
            and m["axioms"] == 0
            and not has_toy_or_stmt
            and not is_perm_sorry
        )
        bridge_funnel_score = 0.0
        if is_unlinked_theory and data_tot >= 1 and (data_comp >= 1 or fin_ratio >= 0.2):
            data_ratio = data_comp / max(1, data_tot)
            comp_boost = 1.35 if subsector in FUNNEL_A_COMPUTABLE_SUBSECTORS else 1.0
            comp_ops = sum(int(v) for v in (algebraic_sig["computability_logic"] or {}).values())
            fin_ops = sum(int(v) for v in (algebraic_sig["finite_extractable"] or {}).values())
            ana_ops = sum(int(v) for v in (algebraic_sig["analysis_physics"] or {}).values())
            # Reward genuine computable/finite/logic structures and mildly downweight pure continuum real-analysis helpers
            sig_weight = 1.0 + 0.18 * math.log2(1 + fin_ops + 2 * comp_ops)
            if comp_ops > 0:
                sig_weight *= 1.35
            if ana_ops > 4 * (fin_ops + comp_ops + 1) and data_ratio < 0.7:
                sig_weight *= 0.45
            pp_boost = 1.28 if mpath in tags_by_mod else 1.0
            ap_boost = 1.15 if topo["articulation"][idx] else 1.0
            blast_w = 1.0 + 0.32 * math.log2(1 + topo["full_blast"][idx])
            mass_w = min(1.4, 0.55 + 0.18 * math.log2(1 + data_tot + m["theorems"]))
            bridge_funnel_score = round(
                (data_ratio * (0.20 + fin_ratio)) * blast_w * pp_boost * ap_boost * comp_boost * sig_weight * mass_w,
                4,
            )
            if bridge_funnel_score > 0:
                funnel_a_rows.append(
                    {
                        "module": mpath,
                        "area": area,
                        "subsector": subsector,
                        "score": bridge_funnel_score,
                        "data_computable": data_comp,
                        "data_total": data_tot,
                        "data_ratio": round(data_ratio, 3),
                        "finite_domain_ratio": round(fin_ratio, 3),
                        "extract_class": extract_class,
                        "blast_size": topo["full_blast"][idx],
                        "articulation_point": topo["articulation"][idx],
                        "pp_tags": [t["id"] for t in tags_by_mod.get(mpath, [])],
                        "existing_tier": bridge_tier,
                    }
                )

        # Discovery Funnel B score (Empirical Closure E2 -> E3 candidates)
        emp_iso_score = 0.0
        best_val_matches: list[tuple[float, str, list[str]]] = []
        if (
            not m["vendored"]
            and not mod_e3
            and area in FUNNEL_B_AREA_WEIGHT
            and not has_toy_or_stmt
            and not is_perm_sorry
            and m["sorrys"] == 0
            and m["axioms"] == 0
        ):
            mod_toks = _tokenize_ident(mpath.split(".")[-1]) | _tokenize_ident(subsector)
            for dn in decl_names[:80]:
                mod_toks |= _tokenize_ident(dn.split(".")[-1])
            mod_toks |= _tokenize_ident(m["desc"])
            leaf_toks = _tokenize_ident(mpath.split(".")[-1])

            for vm, vtoks in val_mod_tokens.items():
                shared = sorted(mod_toks & vtoks)
                if not shared:
                    continue
                idf_sum = sum(tok_idf.get(tk, 1.0) for tk in shared)
                leaf_shared = leaf_toks & vtoks
                vm_leaf_shared = mod_toks & val_mod_leaf_tokens.get(vm, set())
                leaf_idf = sum(tok_idf.get(tk, 1.0) for tk in leaf_shared)
                vm_leaf_idf = sum(tok_idf.get(tk, 1.0) for tk in vm_leaf_shared)
                ov = idf_sum + 1.8 * leaf_idf + 1.6 * vm_leaf_idf
                if ov >= 4.0:
                    # Sort shared tokens by highest IDF first for crisp display
                    shared_ranked = sorted(shared, key=lambda tk: (-tok_idf.get(tk, 1.0), tk))
                    best_val_matches.append((ov, vm, shared_ranked[:6]))
            best_val_matches.sort(key=lambda x: (-x[0], x[1]))

            area_w = FUNNEL_B_AREA_WEIGHT[area] * FUNNEL_B_SUBSECTOR_BOOST.get(subsector, 1.0)
            pr_norm = topo["pagerank_q16"][idx] / 65535.0
            blast_b = 1.0 + 0.08 * math.log2(1 + topo["full_blast"][idx])
            top_ov = best_val_matches[0][0] if best_val_matches else 0.0
            if top_ov >= 4.0 or pr_norm >= 0.05:
                pp_b = 1.25 if mpath in tags_by_mod else 1.0
                emp_iso_score = round((0.12 + 0.5 * pr_norm) * area_w * pp_b * blast_b * (1.0 + 1.85 * math.log1p(top_ov)), 4)
                funnel_b_rows.append(
                    {
                        "module": mpath,
                        "area": area,
                        "subsector": subsector,
                        "score": emp_iso_score,
                        "pagerank_q16": topo["pagerank_q16"][idx],
                        "blast_size": topo["full_blast"][idx],
                        "pp_tags": [t["id"] for t in tags_by_mod.get(mpath, [])],
                        "top_validation_matches": [
                            {"validation_module": vm, "overlap": round(ov, 1), "shared_tokens": sh}
                            for ov, vm, sh in best_val_matches[:3]
                        ],
                        "existing_tier": emp_tier,
                    }
                )

        topology_rec = {
            "blast_size": topo["full_blast"][idx],
            "reverse_blast_size": topo["rev_blast"][idx],
            "articulation_point": topo["articulation"][idx],
            "betweenness_q16": topo["betweenness_q16"][idx],
            "pagerank": topo["pagerank"][idx],
            "pagerank_q16": topo["pagerank_q16"][idx],
            "mathlib_domains": topo["mathlib_domains"][idx],
            "bridge_funnel_score": bridge_funnel_score,
            "empirical_isolation_score": emp_iso_score,
        }

        # Drift check if Layer-3 dossier exists
        drift_badges: list[str] = []
        if l3_doc:
            l3_fp = l3_doc.get("fingerprints") or {}
            if l3_fp.get("decl_sig_sha256") != fingerprints["decl_sig_sha256"]:
                drift_badges.append("STALE (SIG)")
            if l3_fp.get("axiom_closure_sha256") != fingerprints["axiom_closure_sha256"]:
                drift_badges.append("STALE (AXIOM)")
            if l3_fp.get("empirical_links_sha256") != fingerprints["empirical_links_sha256"]:
                drift_badges.append("STALE (EMPIRICAL)")
            if not drift_badges:
                drift_badges.append("FRESH")

        # Register opt-in E2 candidate edges (excluding permanently ineligible modules like YangMillsMassGap)
        if l3_doc and emp_tier == "E2":
            upg = (l3_doc.get("empirical") or {}).get("regime_and_breakdown", {}).get("missing_omnibus_upgrade")
            if not (isinstance(upg, dict) and upg.get("status") == "permanently_ineligible"):
                for lk in (l3_doc.get("empirical") or {}).get("corpus_validation_links") or []:
                    vm = str(lk.get("validation_module") or "")
                    if vm in known and known[vm] != idx:
                        e2_candidate_edges.append((known[vm], idx))

        # PPLG v2 per-node 16B extension record
        has_citation_defect = any(
            (not x.get("isMutantOrFixture"))
            and (x.get("citationDefect") or not x.get("doi") or x.get("lock_status") != "verified")
            for x in own_meas
        )
        if l3_doc and not has_citation_defect:
            for lk in (l3_doc.get("empirical") or {}).get("corpus_validation_links") or []:
                ms_rec = meas_by_name.get(str(lk.get("measurement_decl") or ""))
                if ms_rec and (ms_rec.get("citationDefect") or not ms_rec.get("doi") or ms_rec.get("lock_status") != "verified"):
                    has_citation_defect = True
                    break

        has_refutation = (mpath in refuted_mods) or any(
            w["validationModule"] in refuted_mods for w in mod_e3
        )
        emp_num = EMPIRICAL_TIER_TO_NUM.get(emp_tier, 0)
        scope_empirical_pack = (
            (scope_nib & 0x0F)
            | ((emp_num & 0x03) << 4)
            | ((1 if has_refutation else 0) << 6)
            | ((1 if has_citation_defect else 0) << 7)
        )
        br_num = BRIDGE_TIER_TO_NUM.get(bridge_tier, 0)
        is_third_party = (mpath in third_party) or bool(m["vendored"])
        bridge_prov_flags = (
            (br_num & 0x07)
            | (((emp_num >> 2) & 0x01) << 3)
            | ((1 if topo["articulation"][idx] else 0) << 4)
            | ((1 if is_third_party else 0) << 5)
            | ((1 if len(adv_guards) > 0 else 0) << 6)
            | ((1 if l3_doc is not None else 0) << 7)
        )
        node_ext_rows.append(
            (
                constructive_pct & 0xFF,
                (axiom_mask or 0) & 0xFF,
                scope_empirical_pack & 0xFF,
                bridge_prov_flags & 0xFF,
                min(0xFFFFFFFF, max(0, elab_ms)),
                min(0xFFFFFFFF, max(0, dag_nodes)),
                min(65535, max(0, nanoda_kb)),
                min(65535, max(0, topo["pagerank_q16"][idx])),
            )
        )

        # Compact per-module metrics entry for env-manifest.json (omits raw declSigs to keep file lean)
        compact_module_metrics[mpath] = {
            "fingerprints": fingerprints,
            **({"astDeclSigSha256": ast_decl_sig_sha} if ast_decl_sig_sha else {}),
            "declCount": len(decl_names) if decl_names else m["decls"],
            "constructivity": constructivity,
            "axiomMask": axiom_mask,
            "axioms": axioms_list,
            "algebraicSig": algebraic_sig,
            "proofMass": proof_mass,
            "profiler": profiler,
            "topology": topology_rec,
            "epistemicAudit": epistemic_audit,
            "bridgeTier": bridge_tier,
            "empiricalTier": emp_tier,
            "scopeGrade": primary_grade,
            "spdxLicense": spdx_rec["license"],
            "hasDeepDossier": l3_doc is not None,
        }

        # Populate lazy area shard entry (includes decl_names for Gate 3 + full Layer-2/2.5/3 split!)
        shard_doc = shards_by_slug.setdefault(
            slug,
            {
                "schema": "ppl-dossier-shard-v2",
                "area": area,
                "area_slug": slug,
                "head_sha": head_sha,
                "generated_at_utc": now_utc,
                "modules": {},
            },
        )
        shard_entry: dict[str, Any] = {
            "kernel_truth": {
                "module": mpath,
                "area": area,
                "fingerprints": fingerprints,
                "constructivity": constructivity,
                "axiom_mask": axiom_mask,
                "axioms": axioms_list,
                "algebraic_sig": algebraic_sig,
                "proof_mass": proof_mass,
                "profiler": profiler,
                "topology": topology_rec,
                "semantic_edges": [
                    {
                        "target": se.get("target"),
                        "const_uses": _se_uses(se)[0],
                        "type_uses": _se_uses(se)[1],
                    }
                    for se in sem_edges
                ],
                "epistemic_audit": epistemic_audit,
                "spdx": spdx_rec,
                "soc_bridge": soc_bridge,
                "headline_scopes": mod_scopes,
                "permanent_sorry": is_perm_sorry,
                "decl_names": decl_names,
                "proof_quality": {
                    "schema": "pq-module-v1",
                    "kernel_authority": 0,
                    "scope_vector": next(
                        (hs.get("scopeVector") for hs in mod_scopes if isinstance(hs, dict) and hs.get("scopeVector")),
                        None,
                    ),
                },
            },
            "empirical_kernel": {
                "tier": emp_tier,
                "e3_witnesses": mod_e3,
                "e3_rejected": e3_rejected_by_mod.get(mpath, []),
                "own_measurements": own_meas,
                "importing_val_measurements": importing_val_meas,
            },
        }
        if l3_doc is not None:
            shard_entry["research_dossier"] = wire_compact_dossier(l3_doc)
            shard_entry["drift"] = {
                "status": "FRESH" if drift_badges == ["FRESH"] else "STALE",
                "badges": drift_badges,
            }
        shard_doc["modules"][mpath] = shard_entry

    # 10b. Mathlib Network Structure (arXiv:2604.24797) additive diagnostics (PPLG v3 ABI frozen)
    decl_counts_for_net = [
        int(compact_module_metrics[m["path"]]["declCount"]) for m in modules
    ]
    net_audit = compute_network_audit(
        n_mods=n_mods,
        modules=modules,
        out_adj=out_adj,
        sem_edge_lookup=sem_edge_lookup,
        decl_counts=decl_counts_for_net,
        louvain_seeds=10,
    )
    for idx, m in enumerate(modules):
        mpath = m["path"]
        slug = area_to_slug(m["area"])
        net_fields = {
            "type_pagerank": net_audit["type_pagerank"][idx],
            "type_pagerank_q16": net_audit["type_pagerank_q16"][idx],
            "scope_utilization_pct": net_audit["scope_utilization_pct"][idx],
            "direct_import_hit_rate": net_audit["direct_import_hit_rate"][idx],
            "candidate_redundant_imports": net_audit["candidate_redundant_imports"][idx],
            "candidate_zero_use_imports": net_audit["candidate_zero_use_imports"][idx],
        }
        compact_module_metrics[mpath]["topology"].update(net_fields)
        shards_by_slug[slug]["modules"][mpath]["kernel_truth"]["topology"].update(net_fields)
        # Visually surface typeUses-weighted non-plumbing centrality in PPLG v3 uint16 slot when semantic edges exist
        if net_audit["has_semantic_edges"]:
            r = node_ext_rows[idx]
            node_ext_rows[idx] = (r[0], r[1], r[2], r[3], r[4], r[5], r[6], min(65535, max(0, net_audit["type_pagerank_q16"][idx])))

    # 10c. 85%-Deterministic 100-Point GUT-PCI Module Scoring Engine (S_K 30 + S_T 20 + S_E 20 + S_B 15 + S_L 15) * eta
    bib_to_canon_lock: dict[str, str] = lock_doc.get("bib_to_canonical") or {}
    pcis_rows: list[tuple[int, int, int, int]] = []
    rlvr_lines: list[str] = []
    for idx, m in enumerate(modules):
        mpath = m["path"]
        area = m["area"]
        slug = area_to_slug(area)
        cmm = compact_module_metrics[mpath]
        ment = shards_by_slug[slug]["modules"][mpath]
        kt = ment["kernel_truth"]
        l3_doc = layer3_by_mod.get(mpath)
        mod_scopes = kt.get("headline_scopes") or []
        pil = infer_canonical_pillar(mpath, mod_scopes)
        if l3_doc and isinstance(l3_doc.get("unification_pci"), dict):
            l3_pil = str(l3_doc["unification_pci"].get("primary_pillar") or "")
            if l3_pil in PILLAR_TO_IDX:
                pil = l3_pil

        dag_nodes = int(cmm["proofMass"]["expr_dag_nodes"] or 0)
        p_ratio = float(cmm["proofMass"]["proof_to_stmt_ratio"] or 0.0)
        con = cmm["constructivity"]
        data_comp = int(con["data_computable"] or 0)
        data_tot = int(con["data_total"] or 0)
        uses_nd = bool(con["uses_native_decide"])
        extract_cls = str(con["extract_class"] or "")
        primary_grade = str(cmm["scopeGrade"] or "none")
        emp_tier = str(cmm["empiricalTier"] or "E0")
        bridge_tier = str(cmm["bridgeTier"] or "B0")
        axioms_known = cmm["axioms"] is not None
        axioms_list = cmm["axioms"] or []
        std_axioms = {"propext", "Classical.choice", "Quot.sound"}
        # `sorryAx` is counted by `has_sorry`, which has a factor of its own.
        custom_axioms = [a for a in axioms_list if a not in std_axioms and a != "sorryAx" and not a.startswith("Lean.ofReduce")]
        prev_axioms = (prev_shard_kt.get(mpath) or {}).get("axioms") or []
        has_opaque_placeholder, has_unproved_retired_placeholder, sk_pure = compute_purity_and_placeholder_flags(
            mpath=mpath,
            axioms_known=axioms_known,
            custom_axioms=custom_axioms,
            prev_axioms=prev_axioms,
            has_sorry=(m.get("sorrys", 0) > 0) or ("sorryAx" in axioms_list),
            uses_nd=uses_nd,
            is_probe_degen_dom=False,  # refined below once degen_cnt is computed
            unproved_retired_placeholders=unproved_retired_placeholders,
        )
        has_sorry = (m.get("sorrys", 0) > 0) or ("sorryAx" in axioms_list)
        has_toy_or_stmt = primary_grade in ("toy_model", "statement_only") or any(
            str(sc.get("grade")) in ("toy_model", "statement_only") for sc in mod_scopes
        )
        degen_cnt = len((cmm["epistemicAudit"] or {}).get("degenerate_signals") or [])
        thm_cnt = max(0, int(m.get("theorems") or 0))
        is_probe_degen_dom = (degen_cnt > 0) and (thm_cnt == 0 or degen_cnt >= max(1, (thm_cnt + 1) // 2))
        has_opaque_placeholder, has_unproved_retired_placeholder, sk_pure = compute_purity_and_placeholder_flags(
            mpath=mpath,
            axioms_known=axioms_known,
            custom_axioms=custom_axioms,
            prev_axioms=prev_axioms,
            has_sorry=has_sorry,
            uses_nd=uses_nd,
            is_probe_degen_dom=is_probe_degen_dom,
            unproved_retired_placeholders=unproved_retired_placeholders,
        )
        effective_placeholder_cap = has_opaque_placeholder or has_unproved_retired_placeholder

        if is_probe_degen_dom or dag_nodes <= 0:
            sk_mass = 0.0
        else:
            eff_ratio = min(1.0, max(0.25 if thm_cnt > 0 else 0.1, p_ratio / 4.0))
            sk_mass = 12.0 * min(1.0, math.log1p(dag_nodes) / math.log1p(25000.0)) * eff_ratio

        grade_pts = {
            "more_general": 5.0,
            "whole": 5.0,
            "clauses": 3.5,
            "special_case": 3.5,
            "refutes": 3.5,
            "conditional_on": 1.5,
        }.get(primary_grade, 2.5 if mpath in tags_by_mod else (1.0 if m.get("guarded") else 0.0))
        is_cic0 = axioms_known and (not has_sorry) and (len(axioms_list) == 0) and (thm_cnt > 0 or data_tot > 0)
        has_wasm = mpath in proofs_by_mod
        if is_cic0 or has_wasm:
            constr_pts = 3.0
        elif extract_cls in ("kernel_computable", "decidable_fin") and data_comp >= 2:
            constr_pts = 2.5
        elif data_comp >= 1 or len((cmm["epistemicAudit"] or {}).get("adversarial_guards") or []) >= 1:
            constr_pts = 1.5
        else:
            constr_pts = 0.5 if thm_cnt > 0 else 0.0
        s_k = min(30.0, sk_pure + sk_mass + min(8.0, grade_pts + constr_pts))

        # S_T (0..20): Hard Anti-Barrel Zeroing on Validation/*, Util/*, Axioms/*, All, Linter & 0-theorem barrels
        is_plumbing_or_val = (
            area in ("Validation", "Util", "(Root)", "Axioms")
            or mpath.endswith((".All", ".Linter", ".Smoke"))
            or (thm_cnt == 0 and data_tot == 0)
        )
        if mpath.startswith("PhysProof.Validation.RawData.") and emp_tier in ("E4", "E3.5"):
            # RawData E4/E3.5 mathematical supermartingale micro-kernels keep bounded synthesis topology credit
            is_plumbing_or_val = False

        alg = cmm["algebraicSig"]
        fin_ops = sum(int(v) for v in (alg.get("finite_extractable") or {}).values())
        ana_ops = sum(int(v) for v in (alg.get("analysis_physics") or {}).values())
        cmp_ops = sum(int(v) for v in (alg.get("computability_logic") or {}).values())
        emp_ops = sum(int(v) for v in (alg.get("empirical_metrology") or {}).values())

        # Determine active {P, C, I} domains from deterministic algebraic signature & neighbor pillars
        neighbor_pillars = {
            infer_canonical_pillar(modules[nb]["path"])
            for nb in out_adj[idx]
            if not modules[nb]["path"].startswith(("PhysProof.Util.", "PhysProof.Validation.", "PhysProof.Axioms."))
            and modules[nb]["path"] not in ("PhysProof.Linter", "PhysProof.All")
        }
        dom_p = (ana_ops + emp_ops >= 3) or pil in ("qft-gauge-geometry", "many-body-condensed", "classical-pde", "gravity-holography", "operator-spectral") or bool(neighbor_pillars & {"qft-gauge-geometry", "many-body-condensed", "classical-pde", "gravity-holography"})
        dom_c = (cmp_ops >= 2) or (fin_ops >= 6 and data_comp >= 2) or bridge_tier in ("B1", "B2a", "B2b", "B3") or pil in ("compute-info-silicon",)
        dom_i = pil in ("quantum-info", "compute-info-silicon") or bool(neighbor_pillars & {"quantum-info", "compute-info-silicon"}) or ("Entropy" in mpath or "Info" in mpath or "Bell" in mpath or "Channel" in mpath or "Kolmogorov" in mpath or "Darwinism" in mpath)
        active_doms = int(dom_p) + int(dom_c) + int(dom_i)

        if is_plumbing_or_val:
            s_t = 0.0
        else:
            tpr = int(cmm["topology"].get("type_pagerank_q16") or 0)
            f_blast = int(cmm["topology"].get("blast_size") or 0)
            r_blast = int(cmm["topology"].get("reverse_blast_size") or 0)
            t_spine = 6.0 * min(1.0, math.log1p(tpr) / math.log1p(16000.0)) + 4.0 * min(1.0, math.log1p(f_blast) / math.log1p(120.0))
            t_synth = (10.0 * min(1.0, math.log1p(r_blast) / math.log1p(60.0))) if (dag_nodes >= 1200 and thm_cnt >= 2) else 0.0
            t_role = min(10.0, max(t_spine, t_synth))
            if active_doms == 3 and (dag_nodes >= 1500 or bridge_tier in ("B2a", "B2b", "B3") or emp_tier in ("E3", "E3.5", "E4")):
                t_pci = 10.0
            elif active_doms >= 2 and (len(neighbor_pillars) >= 1 or dag_nodes >= 1000):
                t_pci = 6.0
            elif len(neighbor_pillars) >= 2:
                t_pci = 3.0
            else:
                t_pci = 1.0 if thm_cnt > 0 else 0.0
            s_t = min(20.0, t_role + t_pci)

        # S_E (0..20): Deterministic PriorRegime Metrology Ladder
        mod_e3_cnt = len(verified_e3_by_mod.get(mpath, []))
        if emp_tier == "E4":
            s_e = 20.0
        elif emp_tier == "E3.5":
            s_e = 18.0
        elif emp_tier == "E3":
            s_e = 17.0 if mod_e3_cnt >= 3 else 15.0
        elif emp_tier == "E2":
            s_e = 9.0
        elif emp_tier == "E1":
            # 1-hop E3/E4 lab coupling boost for verified B3 hardware bridges
            coupled_e3 = any(
                compact_module_metrics[modules[nb]["path"]]["empiricalTier"] in ("E3", "E3.5", "E4")
                for nb in out_adj[idx]
            )
            s_e = 12.0 if (bridge_tier == "B3" and coupled_e3) else 4.0
        else:
            coupled_e3_spine = any(
                compact_module_metrics[modules[nb]["path"]]["empiricalTier"] in ("E3", "E3.5", "E4")
                for nb in in_adj[idx]
            )
            s_e = 5.0 if (coupled_e3_spine and not is_plumbing_or_val and int(cmm["topology"].get("blast_size") or 0) >= 10) else 0.0
        if area == "Validation" and emp_tier not in ("E4", "E3.5"):
            s_e = min(9.0, s_e)

        # S_B (0..15): Deterministic Computational / Silicon Lowering
        if bridge_tier == "B3":
            s_b = 15.0
        elif bridge_tier == "B2b":
            s_b = 10.0
        elif bridge_tier == "B2a":
            s_b = 7.0
        elif has_wasm or is_cic0:
            s_b = 9.0 if is_cic0 else 7.0
        elif bridge_tier == "B1" or (extract_cls in ("kernel_computable", "decidable_fin") and data_comp >= 2):
            s_b = 4.0
        else:
            s_b = 0.0

        # S_L (0..15): Gate 17/19-Audited Literature & Novelty
        lit_pts = 0.0
        nov_pts = 0.0
        if mpath in tags_by_mod:
            lit_pts += 4.0
        if l3_doc and isinstance(l3_doc.get("literature"), dict):
            bks = (l3_doc["literature"].get("bib_keys") or [])
            locked_cnt = sum(
                1
                for bk in bks
                if bib_to_canon_lock.get(bk) in lock_entries
                and (lock_entries[bib_to_canon_lock[bk]].get("status") in ("verified", "manual_primary_source"))
            )
            lit_pts = min(8.0, lit_pts + min(6.0, 2.5 * locked_cnt))
            nov_cls = str(((l3_doc["literature"].get("ecosystem_parity") or {}).get("novelty_class")) or "")
            nov_pts = NOVELTY_POINTS.get(nov_cls, 0.0)
        else:
            if mod_e3_cnt > 0:
                lit_pts = min(8.0, lit_pts + 4.0)
            if is_plumbing_or_val or has_toy_or_stmt or effective_placeholder_cap:
                nov_pts = 0.0
            elif cmm["spdxLicense"] != "CC0-1.0":
                nov_pts = 2.0
            elif not has_sorry and not custom_axioms:
                nov_pts = 3.0
        s_l = min(15.0, lit_pts + nov_pts)

        # Multiplicative Epistemic Integrity Multiplier eta in [0.20, 1.00]
        eta = compute_epistemic_eta(
            has_toy_or_stmt=has_toy_or_stmt,
            has_opaque_placeholder=has_opaque_placeholder,
            has_unproved_retired_placeholder=has_unproved_retired_placeholder,
            is_probe_degen_dom=is_probe_degen_dom,
            has_custom_axioms=bool(custom_axioms),
            has_sorry=has_sorry,
        )

        raw_sum = s_k + s_t + s_e + s_b + s_l
        gut_score = round(min(20.0 if eta <= 0.20 else 100.0, eta * raw_sum), 1)

        # Barycentric (w_P, w_C, w_I) simplex weights & unification role
        if l3_doc and isinstance(l3_doc.get("unification_pci"), dict):
            up = l3_doc["unification_pci"]
            wp = float(up.get("physics_weight", 0.34))
            wc = float(up.get("computation_weight", 0.33))
            wi = float(up.get("information_weight", 0.33))
            role = str(up.get("unification_role") or "domain_theorem")
        else:
            bp_w, bc_w, bi_w = PILLAR_SIMPLEX_PRIORS[pil]
            tot_ops = max(1, fin_ops + ana_ops + cmp_ops + emp_ops)
            op_p = (ana_ops + emp_ops) / tot_ops
            op_c = (cmp_ops + 0.5 * fin_ops) / tot_ops
            op_i = max(0.05, 1.0 - op_p - op_c)
            wp = 0.70 * bp_w + 0.30 * op_p
            wc = 0.70 * bc_w + 0.30 * op_c
            wi = 0.70 * bi_w + 0.30 * op_i
            if is_plumbing_or_val:
                role = "plumbing_or_gate"
            elif active_doms == 3 and min(wp, wc, wi) >= 0.18 and s_t >= 12.0:
                role = "triadic_nexus"
            elif active_doms >= 2 and s_t >= 8.0:
                role = "dyadic_bridge"
            elif int(cmm["topology"].get("blast_size") or 0) >= 15:
                role = "pillar_spine"
            else:
                role = "domain_theorem"

        w_sum = max(1e-6, wp + wc + wi)
        wp_n, wc_n, wi_n = wp / w_sum, wc / w_sum, wi / w_sum
        wp_q8 = min(255, max(0, int(round(wp_n * 255.0))))
        wc_q8 = min(255 - wp_q8, max(0, int(round(wc_n * 255.0))))
        wi_q8 = max(0, 255 - wp_q8 - wc_q8)
        pil_idx = PILLAR_TO_IDX.get(pil, 0)
        role_idx = ROLE_TO_IDX.get(role, 0)
        crown_bit = 1 if (role == "triadic_nexus" or gut_score >= 80.0) and eta >= 0.99 else 0
        role_pil_byte = ((pil_idx & 0x0F) << 4) | ((crown_bit & 0x01) << 3) | (role_idx & 0x07)
        pcis_rows.append((wp_q8, wc_q8, wi_q8, role_pil_byte))

        gut_rec = {
            "score": gut_score,
            "eta": eta,
            "s_k": round(s_k, 2),
            "s_t": round(s_t, 2),
            "s_e": round(s_e, 2),
            "s_b": round(s_b, 2),
            "s_l": round(s_l, 2),
            "pillar": pil,
            "role": role,
            "weights": [round(wp_n, 3), round(wc_n, 3), round(wi_n, 3)],
        }
        cmm["gutPci"] = gut_rec
        kt["gut_pci"] = gut_rec

        if l3_doc and isinstance(l3_doc.get("ai_rlvr"), dict):
            rlvr_obj = {
                "module": mpath,
                "pillar": pil,
                "gut_pci_score": gut_score,
                "empirical_tier": emp_tier,
                "bridge_tier": bridge_tier,
                "scope_grade": primary_grade,
                **l3_doc["ai_rlvr"],
            }
            rlvr_lines.append(json.dumps(rlvr_obj, separators=(",", ":"), ensure_ascii=False))

    # 11. Build PPLG v3 binary (`graph.bin`, ABI frozen)
    g_edges: list[tuple[int, int]] = list(edges)
    edge_index_map: dict[tuple[int, int], int] = {e: i for i, e in enumerate(g_edges)}
    edge_ext_rows: list[tuple[int, int, int]] = []

    for s_id, d_id in g_edges:
        sm = modules[s_id]["path"]
        dm = modules[d_id]["path"]
        c_uses, t_uses = sem_edge_lookup.get((sm, dm), (0, 0))
        if (sm, dm) in verified_e3_edges:
            ekind = 3  # EMPIRICAL_VALIDATES (solid Emerald)
        elif sm in b3_soc_by_mod and dm in b3_soc_by_mod:
            ekind = 4  # BRIDGE_VERIFIED (solid Gold)
        elif t_uses > 0:
            ekind = 2  # TYPE_INTERFACE
        elif c_uses >= 8:
            ekind = 1  # IMPORT_HEAVY
        else:
            ekind = 0  # IMPORT_THIN
        edge_ext_rows.append((min(65535, c_uses), ekind, min(255, t_uses)))

    # Append any verified E3 edges not directly in import DAG
    for vm, tm in sorted(verified_e3_edges):
        if vm in known and tm in known:
            pair = (known[vm], known[tm])
            if pair[0] != pair[1] and pair not in edge_index_map:
                edge_index_map[pair] = len(g_edges)
                g_edges.append(pair)
                edge_ext_rows.append((1, 3, 1))

    # Append opt-in E2 candidate closure edges (edge_kind = 6; ignored by graph.wasm CSR!)
    for s_id, d_id in sorted(set(e2_candidate_edges)):
        if s_id != d_id and (s_id, d_id) not in edge_index_map:
            edge_index_map[(s_id, d_id)] = len(g_edges)
            g_edges.append((s_id, d_id))
            edge_ext_rows.append((0, 6, 0))

    g_nodes_buf = bytearray()
    for idx, m in enumerate(modules):
        x, y, rad = coords[idx]
        flags = (
            (1 if m["pure"] else 0)
            | (2 if m["sorrys"] else 0)
            | (4 if m["axioms"] else 0)
            | (8 if m["vendored"] else 0)
        )
        g_nodes_buf.extend(struct.pack("<ffHHf", x, y, area_to_id[m["area"]], flags, rad))

    g_edges_buf = bytearray()
    for s_id, d_id in g_edges:
        g_edges_buf.extend(struct.pack("<II", s_id, d_id))

    g_nodes_off = 32
    g_edges_off = g_nodes_off + len(g_nodes_buf)
    g_edges_end = g_edges_off + len(g_edges_buf)
    pad_len = (16 - (g_edges_end % 16)) % 16
    g_ext_off = g_edges_end + pad_len
    assert g_ext_off % 16 == 0

    g_ext_buf = bytearray()
    for row in node_ext_rows:
        g_ext_buf.extend(struct.pack("<BBBBIIHH", *row))
    for c_uses, ekind, t_uses in edge_ext_rows:
        g_ext_buf.extend(struct.pack("<HBB", c_uses, ekind, t_uses))

    g_hdr = struct.pack(
        "<4sIIIIIII",
        b"PPLG",
        3,
        n_mods,
        len(g_edges),
        len(areas),
        g_nodes_off,
        g_edges_off,
        g_ext_off,
    )
    graph_blob = bytes(g_hdr) + bytes(g_nodes_buf) + bytes(g_edges_buf) + (b"\x00" * pad_len) + bytes(g_ext_buf)
    (out_dir / "graph.bin").write_bytes(graph_blob)

    # 11b. Emit 8-byte-headered `/data/pci-simplex.bin` (`magic="PCIS"`, `v=1`, `sha8`, `u16 node_count` + `4 B * V`)
    graph_sha8 = hashlib.sha256(graph_blob).digest()[0]
    pcis_buf = bytearray(struct.pack("<4sBBH", b"PCIS", 1, graph_sha8, min(65535, n_mods)))
    for r_pcis in pcis_rows:
        pcis_buf.extend(struct.pack("<BBBB", *r_pcis))
    (out_dir / "pci-simplex.bin").write_bytes(bytes(pcis_buf))

    # 11c. Emit `/data/rlvr-dossiers.jsonl` open-science RLVR export
    (out_dir / "rlvr-dossiers.jsonl").write_text(
        ("\n".join(rlvr_lines) + ("\n" if rlvr_lines else "")),
        encoding="utf-8",
        newline="\n",
    )

    # 12. Write compact env-manifest.json (`ppl-env-manifest-v2`) if we have Engine 2A data
    env_manifest_bytes = 0
    if env_raw:
        env_out = dict(env_raw)
        env_out["schema"] = "ppl-env-manifest-v2"
        env_out["generated_at_utc"] = now_utc
        env_out["head_sha"] = head_sha
        env_out["toolchain"] = toolchain
        env_out["moduleMetrics"] = compact_module_metrics
        env_out["semanticEdges"] = pack_compact_semantic_edges(sem_edge_lookup)
        env_out["profiledModulesCount"] = len(build_profiles)
        env_out["dossierShardsCount"] = len(shards_by_slug)
        env_out["deepDossierCount"] = len(layer3_by_mod)
        env_out["networkAudit"] = net_audit["summary"]
        env_json = json.dumps(env_out, separators=(",", ":"), ensure_ascii=False) + "\n"
        (out_dir / "env-manifest.json").write_text(env_json, encoding="utf-8", newline="\n")
        env_manifest_bytes = len(env_json.encode("utf-8"))

    # 13. Write flat lazy per-area shards `public/data/dossier-<slug>.json` (and purge retired ghost shards!)
    active_shard_names: set[str] = {f"dossier-{slug}.json" for slug in shards_by_slug}
    for old_sp in sorted(out_dir.glob("dossier-*.json")):
        if old_sp.name not in active_shard_names:
            try:
                old_sp.unlink()
            except OSError:
                pass
    shard_stats: dict[str, int] = {}
    for slug, sdoc in sorted(shards_by_slug.items()):
        s_json = json.dumps(sdoc, separators=(",", ":"), ensure_ascii=False) + "\n"
        sp = out_dir / f"dossier-{slug}.json"
        sp.write_text(s_json, encoding="utf-8", newline="\n")
        shard_stats[slug] = len(s_json.encode("utf-8"))

    # 14. Sort Discovery Funnels + Citation Hygiene Defect Table
    funnel_a_rows.sort(key=lambda r: (-r["score"], -r["blast_size"], r["module"]))
    funnel_b_rows.sort(key=lambda r: (-r["score"], -r["pagerank_q16"], r["module"]))

    citation_hygiene_defects: list[dict[str, Any]] = []
    for ms in meas_by_name.values():
        if ms.get("isMutantOrFixture"):
            continue
        doi_norm = normalize_doi(str(ms.get("doi") or ""))
        lock_status = str(ms.get("lock_status") or "missing_doi")
        if ms.get("citationDefect") or not doi_norm or lock_status != "verified":
            citation_hygiene_defects.append(
                {
                    "measurement": ms.get("name"),
                    "module": ms.get("module"),
                    "doi": ms.get("doi") or "",
                    "citation_defect_tag": bool(ms.get("citationDefect")),
                    "lock_status": lock_status,
                    "source": str(ms.get("source") or "")[:120],
                }
            )
    citation_hygiene_defects.sort(key=lambda r: (not r["citation_defect_tag"], r["lock_status"], str(r["module"]), str(r["measurement"])))

    e3_ceiling_mods = sorted(
        {
            m["path"]
            for m in modules
            if any(str(sc["grade"]) in ("toy_model", "statement_only") for sc in scopes_by_mod.get(m["path"], []))
            or m["path"] in perm_sorry_set
        }
    )

    funnels = {
        "schema": "ppl-discovery-funnels-v1",
        "head_sha": head_sha,
        "generated_at_utc": now_utc,
        "funnel_a_top25": funnel_a_rows[:25],
        "funnel_a_total_candidates": len(funnel_a_rows),
        "funnel_b_top25": funnel_b_rows[:25],
        "funnel_b_total_candidates": len(funnel_b_rows),
        "citation_hygiene_defects": citation_hygiene_defects,
        "citation_hygiene_defect_count": len(citation_hygiene_defects),
        "e3_permanent_ceiling_excluded_count": len(e3_ceiling_mods),
        "e3_verified_modules": sorted(verified_e3_by_mod.keys()),
    }

    return {
        "graph_bytes": len(graph_blob),
        "graph_edges": len(g_edges),
        "env_manifest_bytes": env_manifest_bytes,
        "shard_count": len(shard_stats),
        "shard_total_bytes": sum(shard_stats.values()),
        "shards": shard_stats,
        "e3_verified_count": len(verified_e3_by_mod),
        "b3_verified_count": len(b3_soc_by_mod),
        "deep_dossier_count": len(layer3_by_mod),
        "network_audit": net_audit["summary"],
        "funnels": funnels,
    }


def format_funnels_report(funnels: dict[str, Any]) -> str:
    lines: list[str] = []
    lines.append("=== FUNNEL A — Top 25 Unlinked B1/B2 OS/Silicon Bridge Candidates ($0 LLM) ===")
    lines.append(f"{'#':>2}  {'Score':>6}  {'DataC/T':>8}  {'FinDom':>6}  {'Blast':>5}  {'AP':>2}  {'Class':>16}  {'Tags':>12}  Module")
    for i, r in enumerate(funnels["funnel_a_top25"], 1):
        tags = ",".join(r["pp_tags"][:2]) or "-"
        ap = "Y" if r["articulation_point"] else "."
        lines.append(
            f"{i:>2}  {r['score']:>6.2f}  {r['data_computable']:>3}/{r['data_total']:<4}  "
            f"{r['finite_domain_ratio']:>6.2f}  {r['blast_size']:>5}  {ap:>2}  {r['extract_class']:>16}  {tags:>12}  {r['module']}"
        )

    lines.append("")
    lines.append("=== FUNNEL B — Top 25 Empirical Closure (E2 -> E3) Candidates ($0 LLM) ===")
    lines.append(f"  (Excluded {funnels['e3_permanent_ceiling_excluded_count']} C4 toy_model/statement_only/PermanentSorryRegistry modules, incl. YangMillsMassGap & Awareness.PhysProof)")
    lines.append(f"{'#':>2}  {'Score':>6}  {'PR_q16':>6}  {'Blast':>5}  {'Tier':>4}  Module  ->  Top Validation Overlap")
    for i, r in enumerate(funnels["funnel_b_top25"], 1):
        vm_str = ", ".join(
            f"{m['validation_module'].split('.')[-1]}({m['overlap']:.0f}:{'/'.join(m['shared_tokens'][:3])})"
            for m in r["top_validation_matches"][:2]
        ) or "—"
        lines.append(
            f"{i:>2}  {r['score']:>6.2f}  {r['pagerank_q16']:>6}  {r['blast_size']:>5}  {r['existing_tier']:>4}  {r['module']}  ->  {vm_str}"
        )

    defects = funnels["citation_hygiene_defects"]
    tag_defects = [d for d in defects if d["citation_defect_tag"]]
    missing_dois = [d for d in defects if not d["doi"] and not d["citation_defect_tag"]]
    bad_lock = [d for d in defects if d["doi"] and d["lock_status"] != "verified"]
    lines.append("")
    lines.append(
        f"=== FUNNEL B (PART 2) — Citation-Hygiene Defects Across Non-Mutant Validation Measurements: "
        f"{len(defects)} total (CITATION DEFECT tag={len(tag_defects)}, missing DOI={len(missing_dois)}, unverified lock={len(bad_lock)}) ==="
    )
    for d in tag_defects:
        lines.append(f"  [CITATION DEFECT] {d['module']} :: {d['measurement']} | doi={d['doi']!r} | {d['source']}")
    for d in bad_lock:
        lines.append(f"  [LOCK:{d['lock_status']}] {d['module']} :: {d['measurement']} | doi={d['doi']!r}")
    for d in missing_dois[:25]:
        lines.append(f"  [MISSING DOI] {d['module']} :: {d['measurement']} | {d['source'][:80]}")
    if len(missing_dois) > 25:
        lines.append(f"  ... (+{len(missing_dois) - 25} more missing-DOI non-mutant measurements)")
    return "\n".join(lines)
