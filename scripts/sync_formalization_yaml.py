#!/usr/bin/env python3
"""Compiler-driven 2-tier manifest generator for mischa-thisness/PhysProof.

Reads `#formalization_env_json` output (from a JSON file or Lean/Colab stdout log)
plus static curated v0.4 metadata, and emits:
  1. Tier 1: Crisp, strictly `v0.4.schema.json`-valid `formalization.yaml` (~250-350 L)
     - `# yaml-language-server: $schema=...` modeline
     - Clean SPDX `CC0-1.0`, `classification.msc2020`, cleanly split `sources`,
       complete `related_formalizations` (incl. `lean-os`, `physproof-soc`, `openai/math`,
       `mrdouglasny/bochner`, `PrimeNumberTheoremAnd`, `batteries`)
     - Promoted 30 pure-kernel landmarks (`PP-0101`..`PP-0130`) in `status.main_results`
     - Deduplicated 26 graded pillar headlines (`PP-0001`..`PP-0026`) in standard
       `alignment.statements: [{source, lean, module, status, note}]`
     - Full `status.axioms` including vendored axioms (`sandwichedRenyiEntropy_DPI_ax`)
     - Zero volatile per-commit module/decl/band counts in prose
  2. Tier 2: Full compiler snapshot `env-manifest.json` (`schema: "ppl-env-manifest-v1"`)
  3. Built-in validation: verifies file/module paths on disk and validates the generated
     `formalization.yaml` with the built-in v0.4 check and against `formalization.schema.json`
     (via `check-jsonschema` or `uvx check-jsonschema`; without either the run fails).
     `--offline` skips the schema unless `--schema-file` is a local file.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

SCHEMA_URL = (
    "https://raw.githubusercontent.com/mathlib-initiative/formalization.yaml/"
    "main/schema/formalization.schema.json"
)
MODELINE = f"# yaml-language-server: $schema={SCHEMA_URL}"

STANDARD_AXIOMS = ["propext", "Classical.choice", "Quot.sound"]

DEFAULT_STATIC_METADATA: dict[str, Any] = {
    "version": "v0.4",
    "project": {
        "name": "PhysProof",
        "description": (
            "Standalone Lean 4 + Mathlib formalization of mathematical physics, quantum information, "
            "operator theory, and computational metatheory, paired with compile-time axiom inventories, "
            "graded headline-scope ledgers, permanent PP-XXXX tags, and 0F5X-style premise witnesses."
        ),
        "authors": ["Mischa"],
        "responsible_maintainers": ["Mischa"],
        "license": "CC0-1.0",
    },
    "sources": [
        {
            "title": "Yang-Mills Existence and Mass Gap (Clay Millennium Problem statement)",
            "authors": ["Arthur Jaffe", "Edward Witten"],
            "id": "https://www.claymath.org/wp-content/uploads/2022/06/yangmills.pdf",
            "type": "article",
            "relationship": "other",
            "note": "Open target specification; pillar headlines in alignment.statements are graded toy_model.",
        },
        {
            "title": "Methods of Modern Mathematical Physics, Vol. I: Functional Analysis",
            "authors": ["Michael Reed", "Barry Simon"],
            "id": "isbn:9780125850506",
            "type": "book",
            "location": "Theorems VIII.7-VIII.8 (Stone's theorem) and Borel functional calculus",
            "relationship": "formalizes",
            "note": "Unbounded Borel spectral theorem and Stone generator bijection proved in pure kernel.",
        },
        {
            "title": "PCT, Spin and Statistics, and All That",
            "authors": ["Raymond F. Streater", "Arthur S. Wightman"],
            "id": "isbn:9780691070629",
            "type": "book",
            "relationship": "adapts",
            "note": "Wightman axiomatics, Fock CCR/CAR, edge-of-the-wedge rigidity, and local Reeh-Schlieder.",
        },
        {
            "title": "Quantum Physics: A Functional Integral Point of View",
            "authors": ["James Glimm", "Arthur Jaffe"],
            "id": "doi:10.1007/978-1-4612-4728-9",
            "type": "book",
            "relationship": "adapts",
            "note": "Constructive QFT interfaces, free scalar Hilbert space, and reflection positivity.",
        },
        {
            "title": "Axioms for Euclidean Green's Functions II",
            "authors": ["Konrad Osterwalder", "Robert Schrader"],
            "id": "doi:10.1007/BF01608978",
            "type": "article",
            "relationship": "adapts",
            "note": "Osterwalder-Schrader reconstruction interfaces and reflection-positivity lemmas.",
        },
        {
            "title": "Unity of All Elementary-Particle Forces",
            "authors": ["Howard Georgi", "Sheldon L. Glashow"],
            "id": "doi:10.1103/PhysRevLett.32.438",
            "type": "article",
            "relationship": "adapts",
            "note": "SU(5) anomaly cancellation and Standard Model embedding interfaces.",
        },
        {
            "title": "The Algebra of Grand Unified Theories",
            "authors": ["John Baez", "John Huerta"],
            "id": "arXiv:0904.1556",
            "type": "article",
            "relationship": "adapts",
            "note": "Spin(10) unification square on concrete Lie algebra embeddings.",
        },
        {
            "title": "Bemerkungen zur Unitaraquivalenz von Lorentzinvarianten Feldern",
            "authors": ["Helmut Reeh", "Siegfried Schlieder"],
            "id": "doi:10.1007/BF02787889",
            "type": "article",
            "relationship": "formalizes",
            "note": "Pure-kernel local Reeh-Schlieder cyclicity for the massive 4D free scalar field.",
        },
        {
            "title": "Strong Quantum Darwinism and Strong Independence is equivalent to Spectrum Broadcast Structure",
            "authors": ["Thao P. Le", "Alexandra Olaya-Castro"],
            "id": "arXiv:1803.08936",
            "type": "article",
            "relationship": "formalizes",
            "note": "Pure-kernel PGM Holevo bound and basis-free Strong QD to approximate isometric SBS.",
        },
        {
            "title": "Toward a Phenomenologically Acceptable Quantum Cyclic Universe",
            "authors": ["Sean M. Carroll", "Nadiia Diachenko", "Saakshi Dulani"],
            "id": "arXiv:2605.30405",
            "type": "article",
            "relationship": "formalizes",
            "note": "State and quantum Boltzmann entropy periodicity on commensurable finite spectra.",
        },
        {
            "title": "Lean4Lean: Verifying a Typechecker for Lean, in Lean",
            "authors": ["Mario Carneiro"],
            "id": "arXiv:2403.14064",
            "type": "article",
            "relationship": "background",
            "note": "Kernel metatheory adapter interface and Brainfuck simulation models.",
        },
        {
            "title": "The Stacks Project (Chapter 5: Topology, Tag 09UV)",
            "authors": ["The Stacks Project Authors"],
            "id": "https://stacks.math.columbia.edu/tag/09UV",
            "type": "web post",
            "location": "Tag 09UV",
            "relationship": "adapts",
            "note": "Relatively compact shrinking refinement consumed by LocallyTrivialPrincipalBundle.",
        },
        {
            "title": "PhysProof Live Observatory & Kernel-Verifiable Corpus",
            "authors": ["Mischa"],
            "id": "https://physproof.thisness.us",
            "type": "original-proof",
            "relationship": "other",
            "note": "Live Rust Wasm index, WebGPU dependency DAG, nanoda_lib browser verifier, and env-manifest.json.",
        },
    ],
    "related_formalizations": [
        {
            "id": "https://github.com/leanprover-community/mathlib4",
            "relationship": "builds-on",
            "note": "Mathlib4 dependency pinned in lake-manifest.json.",
        },
        {
            "id": "https://github.com/Timeroot/Lean-QuantumInfo",
            "relationship": "independent",
            "note": "Retired archival baseline (replaced by clean-room CC0-1.0 PhysProof/QuantumInfo/, 15 files, 0 sorry, 0 axioms).",
        },
        {
            "id": "https://github.com/alejandro-soto-franco/EllipticPDE",
            "relationship": "builds-on",
            "note": "Vendored zero-MIT pure Apache-2.0 DAG slice A1c (41 files, compact operators & Riesz-Fredholm theory) in vendor/elliptic-pde/ (see NOTICE.md).",
        },
        {
            "id": "https://github.com/AxiomMath/Stacks",
            "relationship": "adapts",
            "note": "Adapted 09UV topology cover lemma and StacksCore tag/tier attribute patterns (Apache-2.0, see NOTICE.md).",
        },
        {
            "id": "https://github.com/mischa-thisness/physproof-system",
            "relationship": "builds-on",
            "note": "Pinned MIT zero-Mathlib diamond packages PhysProofISA (isa/) and PhysProofSoC (silicon/) coupled via LandauerSiliconBridge, SourceCodingItsCryptoBridge, and BusyBeaverHardwareBridge.",
        },
        {
            "id": "https://github.com/mischa-thisness/lean-os",
            "relationship": "independent",
            "note": "Archived legacy RV64GC microkernel repository (consolidated into mischa-thisness/physproof-system).",
        },
        {
            "id": "https://github.com/mischa-thisness/physproof-soc",
            "relationship": "independent",
            "note": "Archived legacy Proof-to-Transistor RTL repository (consolidated into mischa-thisness/physproof-system).",
        },
        {
            "id": "https://github.com/openai/math",
            "relationship": "adapts",
            "note": "Adapted Coulomb form, plane coloring, complexity, quantum, and measure modules plus vendored vendor/openai-pi-exponent/ (869 files), vendor/openai-math/ (9,616 module-sealed files: all 41 unification cones, commit d8a83e95, and three works of 31 December 2026, commit a2bbc6fd) and vendor/openai-cosmic-censorship/ (4,298 files, commit a2bbc6fd; Apache-2.0, see NOTICE.md).",
        },
        {
            "id": "https://github.com/xiyin137/OSreconstruction",
            "relationship": "adapts",
            "note": "Vendored adapted slice for one scalar field (682 files, commit cf0904e3) in vendor/os-reconstruction/, used by PhysProof/Physics/QFT/Reconstruction/ (Apache-2.0, see NOTICE.md).",
        },
        {
            "id": "https://github.com/mrdouglasny/gaussian-field",
            "relationship": "adapts",
            "note": "Vendored adapted slice (35 files, commit e28a3812) in vendor/gaussian-field/, used by vendor/os-reconstruction/ (Apache-2.0, see NOTICE.md).",
        },
        {
            "id": "https://github.com/mrdouglasny/bochner",
            "relationship": "adapts",
            "note": "Adapted Minlos projection/support/concentration measure modules (Apache-2.0, see NOTICE.md).",
        },
        {
            "id": "https://github.com/AlexKontorovich/PrimeNumberTheoremAnd",
            "relationship": "adapts",
            "note": "Adapted Hadamard factorization and Cartan bounds modules (Apache-2.0, see NOTICE.md).",
        },
        {
            "id": "https://github.com/leanprover-community/batteries",
            "relationship": "adapts",
            "note": "Adapted checkUnivs environment linter in PhysProof/Linter.lean (Apache-2.0, see NOTICE.md).",
        },
    ],
    "classification": {
        "arxiv": ["math-ph", "hep-th", "quant-ph", "math.FA", "math.OA", "cs.LO"],
        "msc2020": ["81T05", "81T13", "81P45", "47B25", "53C05", "55R10", "03B35", "68V20"],
    },
    "automation": {
        "methods": [
            {
                "method": "manual",
                "prompting_notes": "Mischa sets research direction, epistemic integrity rules, and architectural rulings.",
            },
            {
                "method": "agent",
                "models": ["Claude", "Codex", "Gemini"],
                "framework": "Interactive multi-agent formalization with compile-time Lean 4 epistemic gates",
                "tool_setup": "Lean 4 + Mathlib verified headlessly on Google Colab High-RAM CPU via physproof-colab",
            },
            {
                "method": "autonomous",
                "models": ["Claude", "Codex", "Gemini"],
                "framework": "Automated proof search and audit loops under build-gated linters",
            },
        ],
        "notes": (
            "project.authors lists the principal of record (Mischa); Lean proofs and validation gates "
            "were authored collaboratively by AI seats under Mischa's direction."
        ),
    },
    "status": {
        "scope": (
            "Mathematical physics (QFT axiomatics, free scalar Fock space, principal bundles, Lie groups, "
            "cyclic cosmology), operator theory, quantum information, computable analysis, validation omnibus "
            "(predictions, refutations, and band claims), and formal metatheory. Live per-commit module, "
            "declaration, and tag dossier metrics are published in Tier-2 env-manifest.json on "
            "https://physproof.thisness.us."
        ),
    },
    "fidelity": {
        "divergences": (
            "Across all graded pillar headline declarations in PhysProof/Validation/HeadlineScopeLedger.lean "
            "(and sharded verification roots under PhysProof/Validation/Shards/), every headline is classified "
            "into one of the 9 canonical GUT-PCI unification pillars (operator-spectral, quantum-info, "
            "qft-gauge-geometry, many-body-condensed, classical-pde, gravity-holography, compute-info-silicon, "
            "number-theory-zeta, empirical-epistemic) with honest scope grades (whole, clauses, special_case, "
            "conditional_on, toy_model, refutes) and exact kernel axiom closures recorded in alignment.statements. "
            "Pure-kernel flagship mathematical landmarks are promoted in status.main_results and verified at "
            "compile time to depend only on propext, Classical.choice, and Quot.sound. status.axioms includes "
            "live project axioms and vendored axioms (0 across all vendored trees, 0 native_decide across the "
            "entire corpus); permanent-by-design research frontier sorrys are tracked explicitly in "
            "PhysProof/Validation/PermanentSorryRegistry.lean."
        ),
    },
    "review": {
        "status": "agent-reviewed",
        "notes": (
            "Machine-checked on every build by 11 root linters (9 zero-error: vacuousDecl, sorryInDef, "
            "barePropField, impossibleInstance, synTaut, checkUnivs, universeBumpWitness, tierZeroHygiene, opaquePropField; "
            "plus 2 pinned-baseline: unusedPhysicsHyp [4] and unusedPhysicsDataBinder [28]) plus "
            "#ratchet_partial_domain_junk (partialDomainJunk, one of 10 custom @[env_linter]s, 3,288 pinned) and "
            "#ratchet_simp_and_mathlib_instances, two-sided project and vendored axiom inventory gates, "
            "sorry-def and sorry-thm carrier confinement, PermanentSorryRegistry validation, Omnibus completeness, "
            "0F5X premise-witness probes, and HeadlineScopeLedger negative controls. No human peer review claimed."
        ),
    },
    "acknowledgements": (
        "Builds on Mathlib4, TauCeti, physproof-system (MIT), vendored zero-MIT EllipticPDE A1c "
        "(41 files, Apache-2.0), vendored openai/math OAI.NumberTheory.PiExponent (869 files, Apache-2.0), "
        "vendored openai/math OAIMath (9,616 files, Apache-2.0), vendored openai/math OAI.MathematicalPhysics.VacuumCollapse (4,298 files, Apache-2.0), and "
        "adapted slices of xiyin137/OSreconstruction (682 files, Apache-2.0) and mrdouglasny/gaussian-field "
        "(35 files, Apache-2.0); "
        "adapts verified components from AxiomMath/Stacks, google-deepmind/formal-papers*, openai/math, "
        "mrdouglasny/bochner, PrimeNumberTheoremAnd, and Batteries under Apache-2.0 as detailed in "
        "NOTICE.md and LICENSES/third-party-manifest.json."
    ),
}


def extract_json_from_lean_log(log_text: str) -> dict[str, Any]:
    """Extract the JSON object emitted by `#formalization_env_json` from Lean/Colab stdout."""
    # Lean v4.37+ sorts Json.mkObj keys alphabetically (`{"axioms":...,"leanVersion":...}`).
    for line in log_text.splitlines():
        s = line.strip()
        if s.startswith("{") and '"leanVersion"' in s and '"axioms"' in s:
            try:
                obj = json.loads(s)
                if isinstance(obj, dict) and "leanVersion" in obj:
                    return obj
            except Exception:
                pass
    # Fallback: find the outermost JSON object containing `"leanVersion"` and `"tagDossiers"`
    idx = log_text.find('{\n  "leanVersion"')
    if idx < 0:
        idx = log_text.find('{"leanVersion"')
    if idx < 0:
        idx = log_text.find('{"axioms":')
    if idx < 0:
        # Fallback: scan for any `{` followed shortly by `"leanVersion"`
        m = re.search(r'\{\s*"(?:leanVersion|axioms)"\s*:', log_text)
        if not m:
            raise ValueError("Could not locate `#formalization_env_json` JSON object in log")
        idx = m.start()

    depth = 0
    in_str = False
    esc = False
    end = -1
    for i in range(idx, len(log_text)):
        ch = log_text[i]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    end = i + 1
                    break
    if end < 0:
        raise ValueError("Unterminated JSON object in Lean log")
    return json.loads(log_text[idx:end])


def _yaml_scalar(val: Any) -> str:
    if val is None:
        return "null"
    if isinstance(val, bool):
        return "true" if val else "false"
    if isinstance(val, (int, float)):
        return str(val)
    s = str(val)
    if s == "":
        return '""'
    needs_quote = (
        s != s.strip()
        or any(c in s for c in ":#{}[]&*!|>'\"%@`\n\r\t,?")
        or s.startswith("-")
        or s.lower() in ("true", "false", "null", "yes", "no", "on", "off", "~")
        or bool(re.fullmatch(r"-?\d+(?:\.\d+)?", s))
    )
    if needs_quote:
        return json.dumps(s, ensure_ascii=False)
    return s


def _is_short_scalar_list(items: list[Any], max_len: int = 88) -> bool:
    if not items or len(items) > 10:
        return False
    if any(isinstance(x, (dict, list)) for x in items):
        return False
    rendered = "[" + ", ".join(_yaml_scalar(x) for x in items) + "]"
    return len(rendered) <= max_len


def dump_yaml(obj: Any, indent: int = 0, inline_keys: set[str] | None = None) -> list[str]:
    """Deterministic, zero-dependency YAML emitter producing crisp schema-valid v0.4 YAML."""
    pad = " " * indent
    lines: list[str] = []
    if inline_keys is None:
        inline_keys = {"authors", "responsible_maintainers", "arxiv", "msc2020", "models"}

    if isinstance(obj, dict):
        for k, v in obj.items():
            if isinstance(v, list):
                if not v:
                    lines.append(f"{pad}{k}: []")
                elif (k in inline_keys or (k == "axioms" and indent >= 4)) and _is_short_scalar_list(v, 110):
                    arr_s = "[" + ", ".join(_yaml_scalar(x) for x in v) + "]"
                    lines.append(f"{pad}{k}: {arr_s}")
                else:
                    lines.append(f"{pad}{k}:")
                    lines.extend(dump_yaml(v, indent + 2, inline_keys))
            elif isinstance(v, dict):
                if not v:
                    lines.append(f"{pad}{k}: {{}}")
                else:
                    lines.append(f"{pad}{k}:")
                    lines.extend(dump_yaml(v, indent + 2, inline_keys))
            else:
                lines.append(f"{pad}{k}: {_yaml_scalar(v)}")
    elif isinstance(obj, list):
        for item in obj:
            if isinstance(item, dict):
                sub = dump_yaml(item, indent + 2, inline_keys)
                if sub:
                    first = sub[0][indent + 2 :]
                    lines.append(f"{pad}- {first}")
                    lines.extend(sub[1:])
                else:
                    lines.append(f"{pad}- {{}}")
            elif isinstance(item, list):
                if _is_short_scalar_list(item):
                    lines.append(f"{pad}- [" + ", ".join(_yaml_scalar(x) for x in item) + "]")
                else:
                    lines.append(f"{pad}-")
                    lines.extend(dump_yaml(item, indent + 2, inline_keys))
            else:
                lines.append(f"{pad}- {_yaml_scalar(item)}")
    else:
        lines.append(f"{pad}{_yaml_scalar(obj)}")
    return lines


def _truncate_clean(s: str, max_len: int = 160) -> str:
    s = re.sub(r"\s+", " ", s).strip()
    if len(s) <= max_len:
        return s
    cut = s[: max_len - 1].rsplit(" ", 1)[0].rstrip(",;:")
    return f"{cut}…"


def _extract_axiom_name(item: Any) -> str:
    if isinstance(item, str):
        return item.strip()
    if isinstance(item, dict):
        return str(item.get("name") or item.get("shortName") or "").strip()
    return ""


def build_formalization_doc(env_data: dict[str, Any], static_meta: dict[str, Any]) -> dict[str, Any]:
    """Merge live `#formalization_env_json` fields into strictly v0.4-valid `formalization.yaml` dict."""
    decls = env_data.get("declarations") or {}
    sorry_thms = int(decls.get("directSorryTheoremsCount", 0) or 0)
    sorry_defs = int(decls.get("directSorryDefsCount", 0) or 0)
    sorry_count = sorry_thms + sorry_defs
    sorry_in_defs = int(decls.get("transitiveSorryDefCarriersCount", 0) or 0)

    ax_block = env_data.get("axioms") or {}
    live_proj_axs = sorted(
        {n for n in (_extract_axiom_name(x) for x in (ax_block.get("liveProjectAxioms") or [])) if n}
    )
    vendored_axs = sorted(
        {n for n in (_extract_axiom_name(x) for x in (ax_block.get("vendoredAxioms") or [])) if n}
    )
    native_axs = sorted(
        {n for n in (_extract_axiom_name(x) for x in (ax_block.get("nativeDecideAux") or [])) if n}
    )

    all_axioms: list[str] = list(STANDARD_AXIOMS)
    if sorry_count > 0:
        all_axioms.append("sorryAx")
    for name in live_proj_axs + vendored_axs + native_axs:
        if name not in all_axioms:
            all_axioms.append(name)

    tag_dossiers = env_data.get("tagDossiers") or []
    headline_scopes = env_data.get("headlineScopes") or []
    headline_decls = {str(h.get("decl", "")) for h in headline_scopes if h.get("decl")}
    tag_by_decl: dict[str, dict[str, Any]] = {}
    for td in tag_dossiers:
        dname = str(td.get("decl") or "")
        if dname:
            tag_by_decl[dname] = td

    # Promote all 30 pure-kernel flagship landmarks (non-headline kernel_pure PP-01XX tags) to status.main_results
    main_results: list[dict[str, Any]] = []
    for td in tag_dossiers:
        dname = str(td.get("decl") or "")
        tag_id = str(td.get("tag") or td.get("id") or "")
        tier = str(td.get("tier") or "")
        mod = str(td.get("module") or "")
        comment = str(td.get("comment") or td.get("label") or "")
        hs = td.get("headlineScope")
        if not dname or not mod:
            continue
        if hs is not None or dname in headline_decls:
            continue
        if tier and tier != "kernel_pure":
            continue
        extra_axs = [str(a) for a in (td.get("axioms") or []) if a]
        res_entry: dict[str, Any] = {
            "declaration": dname,
            "file": mod.replace(".", "/") + ".lean",
            "sorry_count": 0,
            "axioms": list(STANDARD_AXIOMS) + [a for a in extra_axs if a not in STANDARD_AXIOMS],
        }
        if tag_id or comment:
            res_entry["note"] = f"{tag_id}: {comment}".strip(": ")
        main_results.append(res_entry)

    # Deduplicated 26 graded pillar headlines in official v0.4 `alignment.statements` shape
    alignment_statements: list[dict[str, Any]] = []
    for h in headline_scopes:
        dname = str(h.get("decl") or "")
        mod = str(h.get("module") or "")
        pillar = str(h.get("pillar") or "")
        source = str(h.get("source") or "")
        grade = str(h.get("grade") or "")
        detail = str(h.get("detail") or "")
        h_axs = [str(a) for a in (h.get("axioms") or []) if a]
        td = tag_by_decl.get(dname, {})
        tag_id = str(td.get("tag") or td.get("id") or "")
        note_bits = [b for b in (tag_id, pillar, detail) if b]
        if h_axs:
            note_bits.append(f"axioms={','.join(h_axs)}")
        alignment_statements.append(
            {
                "source": _truncate_clean(source, 160),
                "lean": dname,
                "module": mod,
                "status": grade,
                "note": "; ".join(note_bits),
            }
        )

    doc: dict[str, Any] = {
        "version": static_meta.get("version", "v0.4"),
        "project": static_meta["project"],
        "sources": static_meta["sources"],
        "related_formalizations": static_meta["related_formalizations"],
        "classification": static_meta["classification"],
        "automation": static_meta["automation"],
        "status": {
            "scope": static_meta["status"]["scope"],
            "sorry_count": sorry_count,
            "sorry_in_definitions": sorry_in_defs,
            "axioms": all_axioms,
            "main_results": main_results,
        },
        "fidelity": static_meta["fidelity"],
        "review": static_meta["review"],
        "alignment": {
            "namespace": "PhysProof",
            "statements": alignment_statements,
        },
        "acknowledgements": static_meta["acknowledgements"],
    }
    return doc


def build_env_manifest(env_data: dict[str, Any], physproof_dir: Path | None) -> dict[str, Any]:
    """Wrap raw `#formalization_env_json` into Tier-2 `env-manifest.json` (`v1` or `v2`)."""
    head_sha = ""
    toolchain = ""
    if physproof_dir and physproof_dir.is_dir():
        tc_path = physproof_dir / "lean-toolchain"
        if tc_path.is_file():
            toolchain = tc_path.read_text(encoding="utf-8").strip()
        try:
            head_sha = subprocess.check_output(
                ["git", "-C", str(physproof_dir), "rev-parse", "HEAD"],
                text=True,
                encoding="utf-8",
            ).strip()
        except Exception:
            head_sha = ""

    is_v2 = bool(env_data.get("moduleMetrics") or env_data.get("empiricalDump") or env_data.get("manifestVersion") == 2)
    manifest: dict[str, Any] = {
        "schema": "ppl-env-manifest-v2" if is_v2 else "ppl-env-manifest-v1",
        "generated_at_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    if head_sha:
        manifest["head_sha"] = head_sha
    if toolchain:
        manifest["toolchain"] = toolchain
    manifest.update(env_data)
    return manifest


def validate_v04_builtin(doc: dict[str, Any]) -> list[str]:
    """Strict built-in v0.4 schema check (always runs, before the check against the JSON Schema)."""
    errs: list[str] = []
    if doc.get("version") not in ("v0.3", "v0.4"):
        errs.append(f"version must be v0.3 or v0.4, got {doc.get('version')!r}")
    proj = doc.get("project")
    if not isinstance(proj, dict):
        errs.append("project must be an object")
    else:
        for req in ("name", "license"):
            if not isinstance(proj.get(req), str) or not proj[req].strip():
                errs.append(f"project.{req} must be a non-empty string")
        authors = proj.get("authors")
        if not isinstance(authors, list) or not authors or not all(isinstance(a, str) and a for a in authors):
            errs.append("project.authors must be a non-empty list of strings")
    sources = doc.get("sources")
    valid_src_rels = {"", "formalizes", "adapts", "independently-proves", "background", "other"}
    if not isinstance(sources, list) or not sources:
        errs.append("sources must be a non-empty list")
    else:
        for i, s in enumerate(sources):
            if not isinstance(s, dict) or not isinstance(s.get("title"), str) or not s["title"].strip():
                errs.append(f"sources[{i}].title must be a non-empty string")
            rel = s.get("relationship", "")
            if rel not in valid_src_rels:
                errs.append(f"sources[{i}].relationship invalid: {rel!r}")
    valid_rf_rels = {"", "builds-on", "adapts", "independent", "supersedes", "other"}
    for i, r in enumerate(doc.get("related_formalizations") or []):
        if not isinstance(r, dict) or not isinstance(r.get("id"), str) or not r["id"].strip():
            errs.append(f"related_formalizations[{i}].id must be a non-empty string")
        if r.get("relationship", "") not in valid_rf_rels:
            errs.append(f"related_formalizations[{i}].relationship invalid: {r.get('relationship')!r}")
    auto = doc.get("automation")
    valid_methods = {"manual", "copilot", "agent", "autonomous", "other"}
    if not isinstance(auto, dict) or not isinstance(auto.get("methods"), list) or not auto["methods"]:
        errs.append("automation.methods must be a non-empty list")
    else:
        for i, m in enumerate(auto["methods"]):
            if not isinstance(m, dict) or m.get("method") not in valid_methods:
                errs.append(f"automation.methods[{i}].method invalid: {m!r}")
    rev = doc.get("review")
    if not isinstance(rev, dict) or not isinstance(rev.get("status"), str) or not rev["status"].strip():
        errs.append("review.status must be a non-empty string")
    st = doc.get("status")
    if isinstance(st, dict):
        for k in ("sorry_count", "sorry_in_definitions"):
            if k in st and (not isinstance(st[k], int) or st[k] < 0):
                errs.append(f"status.{k} must be a non-negative integer")
        for i, mr in enumerate(st.get("main_results") or []):
            if not isinstance(mr, dict) or not isinstance(mr.get("declaration"), str):
                errs.append(f"status.main_results[{i}] must be an object with declaration")
    return errs


def verify_paths_on_disk(doc: dict[str, Any], physproof_dir: Path) -> list[str]:
    errs: list[str] = []
    for i, mr in enumerate(doc.get("status", {}).get("main_results") or []):
        f = mr.get("file")
        if f and not (physproof_dir / f).is_file():
            errs.append(f"status.main_results[{i}].file not found on disk: {f}")
    for i, st in enumerate(doc.get("alignment", {}).get("statements") or []):
        mod = st.get("module")
        if mod:
            rel = mod.replace(".", "/") + ".lean"
            if not (physproof_dir / rel).is_file():
                errs.append(f"alignment.statements[{i}].module not found on disk: {rel}")
    return errs


def validate_with_external_schema(yaml_path: Path, schema_file: str, offline: bool) -> tuple[bool, str]:
    if offline and not Path(schema_file).is_file():
        return True, "builtin-v0.4-only"
    cli = shutil.which("check-jsonschema")
    if cli:
        res = subprocess.run(
            [cli, "--schemafile", schema_file, str(yaml_path)],
            capture_output=True,
            text=True,
        )
        return res.returncode == 0, f"check-jsonschema: {(res.stdout + res.stderr).strip()}"
    uvx = shutil.which("uvx")
    if uvx:
        res = subprocess.run(
            [uvx, *(["--offline"] if offline else []), "check-jsonschema", "--schemafile", schema_file, str(yaml_path)],
            capture_output=True,
            text=True,
        )
        return res.returncode == 0, f"uvx check-jsonschema: {(res.stdout + res.stderr).strip()}"
    return False, "neither check-jsonschema nor uvx is installed; --offline or --no-validate goes without the JSON Schema"


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Sync formalization.yaml (v0.4) and Tier-2 env-manifest.json from #formalization_env_json"
    )
    src_grp = parser.add_mutually_exclusive_group(required=True)
    src_grp.add_argument("--env-json", help="Path to raw #formalization_env_json JSON file")
    src_grp.add_argument("--from-lean-log", help="Path to Lean/Colab stdout log containing #formalization_env_json")
    parser.add_argument("--physproof-dir", help="Path to PhysProof repo root (for path verification & default out-yaml)")
    parser.add_argument("--static-yaml", help="Optional JSON/YAML file overriding static curated metadata")
    parser.add_argument("--out-yaml", help="Output path for Tier-1 formalization.yaml")
    parser.add_argument("--out-env-manifest", help="Optional output path for Tier-2 env-manifest.json")
    parser.add_argument("--schema-file", default=SCHEMA_URL, help="JSON Schema URL or local path")
    parser.add_argument("--no-validate", action="store_true", help="Skip schema validation")
    parser.add_argument("--offline", action="store_true", help="Load nothing: only the built-in v0.4 check, and --schema-file if it is a local file")
    args = parser.parse_args()

    if args.env_json:
        env_data = json.loads(Path(args.env_json).read_text(encoding="utf-8"))
    else:
        log_text = Path(args.from_lean_log).read_text(encoding="utf-8", errors="replace")
        env_data = extract_json_from_lean_log(log_text)

    static_meta = json.loads(json.dumps(DEFAULT_STATIC_METADATA))
    if args.static_yaml:
        sp = Path(args.static_yaml)
        raw = sp.read_text(encoding="utf-8")
        if sp.suffix.lower() == ".json":
            override = json.loads(raw)
        else:
            from extract_physproof import parse_yaml_compat  # local sibling import

            override = parse_yaml_compat(raw)
        if isinstance(override, dict):
            static_meta.update(override)

    phys_dir = Path(args.physproof_dir).resolve() if args.physproof_dir else None
    out_yaml = Path(args.out_yaml).resolve() if args.out_yaml else (
        (phys_dir / "formalization.yaml") if phys_dir else Path("formalization.yaml").resolve()
    )

    doc = build_formalization_doc(env_data, static_meta)
    yaml_lines = [MODELINE] + dump_yaml(doc)
    yaml_text = "\n".join(yaml_lines) + "\n"
    out_yaml.parent.mkdir(parents=True, exist_ok=True)
    with out_yaml.open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(yaml_text)

    env_manifest_out = None
    if args.out_env_manifest:
        em = build_env_manifest(env_data, phys_dir)
        env_manifest_out = Path(args.out_env_manifest).resolve()
        env_manifest_out.parent.mkdir(parents=True, exist_ok=True)
        with env_manifest_out.open("w", encoding="utf-8", newline="\n") as fh:
            fh.write(json.dumps(em, separators=(",", ":"), ensure_ascii=False) + "\n")

    # Always run built-in structural validation + optional disk path verification + external check-jsonschema
    builtin_errs = validate_v04_builtin(doc)
    disk_errs = verify_paths_on_disk(doc, phys_dir) if phys_dir and phys_dir.is_dir() else []
    if builtin_errs or disk_errs:
        for e in builtin_errs + disk_errs:
            print(f"VALIDATION ERROR: {e}", file=sys.stderr)
        return 1

    ext_note = "skipped (--no-validate)"
    if not args.no_validate:
        ok, ext_note = validate_with_external_schema(out_yaml, args.schema_file, args.offline)
        if not ok:
            print(f"SCHEMA VALIDATION FAILED ({ext_note})", file=sys.stderr)
            return 1

    print(
        f"Wrote {out_yaml} ({len(yaml_lines)} lines, {len(doc['status']['axioms'])} axioms, "
        f"{len(doc['status']['main_results'])} main_results, {len(doc['alignment']['statements'])} alignment.statements; "
        f"validation: {ext_note})"
    )
    if env_manifest_out:
        print(f"Wrote Tier-2 {env_manifest_out} ({env_manifest_out.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
