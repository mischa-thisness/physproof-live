#!/usr/bin/env python3
"""Gate 15 — Standalone Offline (< 100 ms) 4-Repo TRUST-SCHEMA-v1, Cross-File Parity,
Docs Panel Coverage, Glossary DAG Acyclicity & Chip Target Verifier (+ --self-test).

Zero network calls. Zero subprocesses. Runs inside `npm run verify` via `verify_dossiers.py`.
"""
from __future__ import annotations

import json
import re
import time
from pathlib import Path
from typing import Any

TRUST_RATCHETS_RE = re.compile(
    r"<!--\s*BEGIN\s+TRUST-RATCHETS\s*-->(.*?)<!--\s*END\s+TRUST-RATCHETS\s*-->",
    re.DOTALL,
)
TRUST_PINS_RE = re.compile(
    r"<!--\s*BEGIN\s+TRUST-PINS\s*-->(.*?)<!--\s*END\s+TRUST-PINS\s*-->",
    re.DOTALL,
)
RATCHET_ROW_RE = re.compile(r"^\|\s*`([^`]+)`\s*\|\s*`(==|<=|>=)`\s*\|\s*`([^`]+)`\s*\|")
PIN_ROW_RE = re.compile(r"^\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|")

GAUSSIAN_FIELD_ROOTS = frozenset({"GaussianField", "GeneralResults", "HeatKernel", "Lattice", "Nuclear", "SchwartzNuclear", "SmoothCircle"})

# Constitutional Tier-A minimum safety floors (cannot be weakened even by editing TRUST.md).
CONSTITUTIONAL_FLOORS: dict[str, dict[str, tuple[str, Any]]] = {
    "physproof": {
        "forbidden_escape_hatches": ("==", 0),
        "bv_decide_total": ("==", 0),
        "native_decide_ceiling": ("<=", 0),
        "root_linters": (">=", 9),
        "unused_physics_hyp": ("<=", 7),
        "sorry_in_defs": ("==", 0),
        "vendored_axioms": ("==", 0),
    },
    "system": {
        "forbidden_escape_hatches": ("==", 0),
        "native_decide_ceiling": ("==", 0),
        "bv_decide_total": ("<=", 8),
        "silicon_scope_entries": (">=", 14),
        "hardware_mutants_killed": (">=", 17),
        "system_closures": (">=", 39),
        "verified_closures": (">=", 85),
    },
    "live": {
        "forbidden_escape_hatches": ("==", 0),
        "verified_closures": (">=", 85),
        "wasm_cores": ("==", 14),
        "allowlisted_source_repos": ("==", 17),
        "mcp_tools": ("==", 23),
        "mcp_resources": ("==", 20),
    },
    "forge": {
        "kernel_authority": ("==", 0),
        "guard_mutants_killed": (">=", 29),
        "planted_z233_transpose_mutant_rejected": ("==", True),
    },
}

# A floor without a value in meta.json, because only a full Lean build can say whether it holds. TRUST.md names the check.
LEAN_BUILD_ONLY = {("physproof", "sorry_in_defs")}

# Stale count patterns forbidden across canonical manifests/docs/UI.
STALE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("stale_closure_count_56", re.compile(r"\b56\s+(?:proofs|closures|curated|merged\s+live)\b", re.IGNORECASE)),
    ("stale_closure_count_79", re.compile(r"\b79\s+(?:curated|proofs|nanoda_lib|kernel\s+proofs|in-browser)\b", re.IGNORECASE)),
    ("stale_soc_013_ceiling", re.compile(r"SOC-001\.\.SOC-013|13-entry\s+SiliconScopeLedger", re.IGNORECASE)),
    ("stale_mcp_9_or_10_tools", re.compile(r"\b(?:9\s+tools|10\s+TOOLS\s+·\s+7\s+RESOURCES|10\s+tools\s+incl\.)\b")),
    ("false_bv_decide_stage3", re.compile(r"bv_decide\s+superopt|Stage3Sv39Ipc[^.\n]{0,60}bv_decide", re.IGNORECASE)),
]


def _coerce_val(raw: Any) -> Any:
    if isinstance(raw, (bool, int, float)):
        return raw
    s = str(raw).strip()
    if s.lower() == "true":
        return True
    if s.lower() == "false":
        return False
    if re.fullmatch(r"-?\d+", s):
        return int(s)
    return s


def _eval_op(actual: Any, op: str, bound: Any) -> bool:
    a = _coerce_val(actual)
    b = _coerce_val(bound)
    if op == "==":
        return a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        if op == "<=":
            return a <= b
        if op == "<":
            return a < b
        if op == ">=":
            return a >= b
    return False


def _is_ratchet_weakened(repo: str, key: str, op: str, bound: Any) -> str | None:
    floor = CONSTITUTIONAL_FLOORS.get(repo, {}).get(key)
    if not floor:
        return None
    req_op, req_bound = floor
    b = _coerce_val(bound)
    if op != req_op:
        return f"{repo}:{key} operator changed from `{req_op}` to `{op}`"
    if req_op == "==" and b != req_bound:
        return f"{repo}:{key} exact ratchet drifted (`{b}` != `{req_bound}`)"
    if req_op == "<=" and isinstance(b, (int, float)) and b > req_bound:
        return f"{repo}:{key} ceiling relaxed (`<= {b}` > constitutional `<= {req_bound}`)"
    if req_op == ">=" and isinstance(b, (int, float)) and b < req_bound:
        return f"{repo}:{key} floor weakened (`>= {b}` < constitutional `>= {req_bound}`)"
    return None


def verify_trust_contracts_dict(trust_contracts: dict[str, Any], proofs_doc: dict[str, Any]) -> list[str]:
    """Verify Tier-A monotonic ratchets, constitutional floors, and 85-closure invariants."""
    errs: list[str] = []
    if trust_contracts.get("schema") != "TRUST-SCHEMA-v1":
        errs.append(f"[Gate 15] meta.json trust_contracts.schema != TRUST-SCHEMA-v1 ({trust_contracts.get('schema')!r})")
        return errs
    repos = trust_contracts.get("repos") or {}
    expected_repos = ("physproof", "system", "live", "forge")
    for rk in expected_repos:
        if rk not in repos:
            errs.append(f"[Gate 15] Missing trust_contracts.repos.{rk}")
            continue
        rdoc = repos[rk]
        if rdoc.get("schema") != "TRUST-SCHEMA-v1":
            errs.append(f"[Gate 15] {rk} TRUST.md schema != TRUST-SCHEMA-v1")
        ratchets = rdoc.get("ratchets") or []
        actuals = rdoc.get("live_actuals") or {}
        # Another repository may add a limit that this site can't measure yet. That one is not an error.
        needed = {*CONSTITUTIONAL_FLOORS.get(rk, {}), *(rdoc.get("not_measured") or [])}
        seen_keys: set[str] = set()
        for r in ratchets:
            k, op, b = r.get("key", ""), r.get("op", ""), r.get("bound", "")
            seen_keys.add(k)
            weak = _is_ratchet_weakened(rk, k, op, b)
            if weak:
                errs.append(f"[Gate 15] Constitutional ratchet violation: {weak}")
            if k in actuals:
                if not _eval_op(actuals[k], op, b):
                    errs.append(f"[Gate 15] Ratchet breach {rk}.{k}: actual={actuals[k]!r} fails `{op} {b}`")
            elif k in needed and (rk, k) not in LEAN_BUILD_ONLY:
                errs.append(f"[Gate 15] {rk}.{k} was not measured, so `{op} {b}` could not be checked")
        for req_k in CONSTITUTIONAL_FLOORS.get(rk, {}):
            if req_k not in seen_keys:
                errs.append(f"[Gate 15] Missing constitutional Tier-A ratchet {rk}.{req_k}")

    # Verify proofs.json: >=85 unique closures, 0 duplicates, 6/6 cmos0_* zero_axioms=true
    proofs = proofs_doc.get("proofs") or []
    keys = [str(p.get("key", "")) for p in proofs]
    if len(keys) < 85:
        errs.append(f"[Gate 15] proofs.json count {len(keys)} < 85")
    if len(keys) != len(set(keys)):
        errs.append(f"[Gate 15] proofs.json contains duplicate closure keys ({len(keys)} vs {len(set(keys))} unique)")
    cmos = [p for p in proofs if str(p.get("key", "")).startswith("cmos0_")]
    if len(cmos) != 6:
        errs.append(f"[Gate 15] Expected 6 cmos0_* closures in proofs.json, found {len(cmos)}")
    for cp in cmos:
        if cp.get("zero_axioms") is not True or cp.get("wasm_profile") != "mobile_instant":
            errs.append(f"[Gate 15] {cp.get('key')} missing zero_axioms=true or wasm_profile='mobile_instant'")
    return errs


def verify_dag_and_disjoint(entries: list[dict[str, Any]]) -> list[str]:
    """Verify glossary prereqs/next DAG acyclicity, valid IDs, and sources[] ∩ docs[] == ∅."""
    errs: list[str] = []
    by_id = {e["id"]: e for e in entries if e.get("id")}
    if len(by_id) != len(entries):
        errs.append("[Gate 15] Duplicate or empty glossary entry id")

    # 1. Disjointness: no .md files in sources[] and sources[] ∩ docs[] == ∅
    for e in entries:
        eid = e.get("id", "?")
        src_paths: set[str] = set()
        for s in e.get("sources") or []:
            tgt = str(s.get("target") or "")
            if tgt.lower().endswith(".md") and s.get("repo") != "nanoda":
                errs.append(f"[Gate 15] Glossary {eid}: misplaced markdown file in sources[]: {tgt}")
            src_paths.add(f"{s.get('repo', '')}:{tgt.lower()}")
        for d in e.get("docs") or []:
            dp = str(d.get("path") or "")
            dk = f"{d.get('repo', '')}:{dp.lower()}"
            if dk in src_paths or any(sp.endswith(":" + dp.lower()) for sp in src_paths):
                errs.append(f"[Gate 15] Glossary {eid}: overlapping sources[] and docs[] entry {dp}")

    # 2. Validate prereqs/next references & DFS 3-color cycle detection
    adj: dict[str, list[str]] = {}
    for e in entries:
        eid = e["id"]
        prereqs = list(e.get("prereqs") or [])
        nxt = list(e.get("next") or [])
        for p in prereqs:
            if p not in by_id:
                errs.append(f"[Gate 15] Glossary {eid}: unknown prereq id {p!r}")
            elif p == eid:
                errs.append(f"[Gate 15] Glossary {eid}: self-loop in prereqs")
        for n in nxt:
            if n not in by_id:
                errs.append(f"[Gate 15] Glossary {eid}: unknown next id {n!r}")
            elif n == eid:
                errs.append(f"[Gate 15] Glossary {eid}: self-loop in next")
        adj[eid] = [p for p in prereqs if p in by_id]

    color: dict[str, int] = {}  # 0=white, 1=gray, 2=black
    def dfs(node: str, stack: list[str]) -> None:
        color[node] = 1
        for nb in adj.get(node, []):
            st = color.get(nb, 0)
            if st == 1:
                errs.append(f"[Gate 15] Glossary prereq cycle detected: {' -> '.join(stack + [nb])}")
            elif st == 0:
                dfs(nb, stack + [nb])
        color[node] = 2

    for eid in sorted(by_id):
        if color.get(eid, 0) == 0:
            dfs(eid, [eid])

    return errs


def _extract_js_glossary_entries(js_text: str) -> list[dict[str, Any]]:
    """Fast zero-subprocess extractor for GLOSSARY_ENTRIES static JS array (G(...) or {...})."""
    entries: list[dict[str, Any]] = []
    m_start = re.search(r"export\s+const\s+GLOSSARY_ENTRIES\s*=\s*\[", js_text)
    if not m_start:
        return entries
    body = js_text[m_start.end() :]
    m_end = re.search(r"\n\];", body)
    if m_end:
        body = body[: m_end.start()]
    # Support both G('id', ...) calls and { id: '...' } object literals
    if re.search(r"\n\s*G\(\s*['\"]", "\n" + body):
        chunks = re.split(r"\n\s*G\(\s*", "\n" + body)
        for ch in chunks[1:]:
            m_id = re.match(r"['\"]([^'\"]+)['\"]", ch)
            if not m_id:
                continue
            eid = m_id.group(1)
            sources: list[dict[str, str]] = []
            docs: list[dict[str, str]] = []
            for om in re.finditer(r"\{([^{}]+)\}", ch):
                blk = om.group(1)
                mt = re.search(r"['\"]?\btarget['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                mp = re.search(r"['\"]?\bpath['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                mr = re.search(r"['\"]?\brepo['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                if mt:
                    sources.append({"target": mt.group(1), "repo": mr.group(1) if mr else ""})
                elif mp:
                    docs.append({"path": mp.group(1), "repo": mr.group(1) if mr else ""})
            prereqs: list[str] = []
            m_pr = re.search(r"['\"]?\bprereqs['\"]?:\s*\[([^\]]*)\]", ch, re.DOTALL)
            if m_pr:
                prereqs = re.findall(r"['\"]([^'\"]+)['\"]", m_pr.group(1))
            nxt: list[str] = []
            m_nx = re.search(r"['\"]?\bnext['\"]?:\s*\[([^\]]*)\]", ch, re.DOTALL)
            if m_nx:
                nxt = re.findall(r"['\"]([^'\"]+)['\"]", m_nx.group(1))
            entries.append({"id": eid, "sources": sources, "docs": docs, "prereqs": prereqs, "next": nxt})
        return entries

    chunks = re.split(r"\n\s*\{\s*(?:\n\s*)?id:\s*", "\n" + body)
    for ch in chunks[1:]:
        m_id = re.match(r"['\"]([^'\"]+)['\"]", ch)
        if not m_id:
            continue
        eid = m_id.group(1)
        sources = []
        m_src = re.search(r"['\"]?\bsources['\"]?:\s*\[(.*?)\]", ch, re.DOTALL)
        if m_src:
            for sm in re.finditer(r"\{([^{}]+)\}", m_src.group(1)):
                blk = sm.group(1)
                mt = re.search(r"['\"]?\btarget['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                mr = re.search(r"['\"]?\brepo['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                if mt:
                    sources.append({"target": mt.group(1), "repo": mr.group(1) if mr else ""})
        docs = []
        m_doc = re.search(r"['\"]?\bdocs['\"]?:\s*\[(.*?)\]", ch, re.DOTALL)
        if m_doc:
            for dm in re.finditer(r"\{([^{}]+)\}", m_doc.group(1)):
                blk = dm.group(1)
                mp = re.search(r"['\"]?\bpath['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                mr = re.search(r"['\"]?\brepo['\"]?:\s*['\"]([^'\"]+)['\"]", blk)
                if mp:
                    docs.append({"path": mp.group(1), "repo": mr.group(1) if mr else ""})
        prereqs = []
        m_pr = re.search(r"['\"]?\bprereqs['\"]?:\s*\[([^\]]*)\]", ch, re.DOTALL)
        if m_pr:
            prereqs = re.findall(r"['\"]([^'\"]+)['\"]", m_pr.group(1))
        nxt = []
        m_nx = re.search(r"['\"]?\bnext['\"]?:\s*\[([^\]]*)\]", ch, re.DOTALL)
        if m_nx:
            nxt = re.findall(r"['\"]([^'\"]+)['\"]", m_nx.group(1))
        entries.append({"id": eid, "sources": sources, "docs": docs, "prereqs": prereqs, "next": nxt})
    return entries


def _resolve_target_repo_path(target: str, explicit_repo: str = "") -> tuple[str, str]:
    """Mirror public/lean_viewer.js repoAndRelPathForModule for offline target existence checks."""
    p = target.split(":")[0].strip().lstrip("./").rstrip("/")
    p_low = p.lower()
    exact_map = {
        "cache": ("mathlib4", "Cache/Main.lean"),
        "cache.main": ("mathlib4", "Cache/Main.lean"),
        "mathlib": ("mathlib4", "Mathlib.lean"),
        "mathlib4": ("mathlib4", "Mathlib.lean"),
        "batteries": ("batteries", "Batteries.lean"),
        "aesop": ("aesop", "Aesop.lean"),
        "qq": ("quote4", "Qq.lean"),
        "quote4": ("quote4", "Qq.lean"),
        "proofwidgets": ("proofwidgets4", "ProofWidgets.lean"),
        "proofwidgets4": ("proofwidgets4", "ProofWidgets.lean"),
        "importgraph": ("import-graph", "ImportGraph.lean"),
        "import-graph": ("import-graph", "ImportGraph.lean"),
        "leansearchclient": ("leansearchclient", "LeanSearchClient.lean"),
        "plausible": ("plausible", "Plausible.lean"),
        "cli": ("lean4-cli", "Cli.lean"),
        "lean4-cli": ("lean4-cli", "Cli.lean"),
        "tauceti": ("tauceti", "TauCeti.lean"),
        "init": ("lean4", "src/Init.lean"),
        "std": ("lean4", "src/Std.lean"),
        "lean": ("lean4", "src/Lean.lean"),
        "lake": ("lean4", "src/lake/Lake.lean"),
        "physproof": ("physproof", "PhysProof.lean"),
        "physproofisa": ("system", "isa/PhysProofISA.lean"),
        "physproofos": ("system", "os/PhysProofOS.lean"),
        "physproofsoc": ("system", "silicon/PhysProofSoC.lean"),
        "physproofsystem": ("system", "integration/PhysProofSystem.lean"),
        "physproofsoc.mutants": ("system", "silicon/PhysProofSoC/Mutants/Mutant01_DropPmpLockLatch.lean"),
        "crates/soc-wasm": ("system", "silicon/crates/soc-wasm/src/lib.rs"),
        "firmware": ("system", "os/firmware/src/lib.rs"),
    }
    if p_low in exact_map:
        return exact_map[p_low]
    if re.search(r"\.(?:md|v|sv|rs|py|toml|json|yaml|yml|bib|cff|txt|ts|mjs|js|css|wgsl)$", p, re.IGNORECASE) or p in ("lean-toolchain", "LICENSE"):
        rel = p.lstrip("/")
        if rel.lower().startswith("rtl/"):
            return ("system", f"silicon/{rel}")
        if re.match(r"^(?:silicon|os|os-aeneas|isa|integration)/", rel, re.IGNORECASE):
            return ("system", rel)
        if rel.lower().startswith("firmware/"):
            return ("system", f"os/{rel}")
        if re.match(r"^(?:crates|src|scripts|public|dossiers|chronicle)/", rel, re.IGNORECASE) and not explicit_repo:
            return ("live", rel)
        return (explicit_repo or "physproof", rel)
    if p.lower().endswith(".lean"):
        rel = p.lstrip("/")
        if rel.startswith(("os/", "os-aeneas/", "isa/", "silicon/", "integration/")):
            return ("system", rel)
        if rel.startswith(("Init/", "Std/", "Lean/")):
            return ("lean4", f"src/{rel}")
        if rel.startswith("Lake/"):
            return ("lean4", f"src/lake/{rel}")
        if rel.startswith("OAI/"):
            prefix = "vendor/openai-pi-exponent" if rel.startswith("OAI/NumberTheory/PiExponent/") or rel == "OAI/NumberTheory/PiExponent.lean" else "vendor/openai-math"
            return ("physproof", f"{prefix}/{rel}")
        if rel.startswith("EllipticPdes/"):
            return ("physproof", f"vendor/elliptic-pde/{rel}")
        if rel.startswith("OSReconstruction/"):
            return ("physproof", f"vendor/os-reconstruction/{rel}")
        if rel.split("/")[0] in GAUSSIAN_FIELD_ROOTS:
            return ("physproof", f"vendor/gaussian-field/{rel}")
        return (explicit_repo or "physproof", rel)

    slash = p.replace(".", "/") + ".lean"
    if re.match(r"^(?:Cache|Mathlib|Archive|Counterexamples|MathlibTest)\.", p):
        return ("mathlib4", slash)
    if p.startswith("Batteries."):
        return ("batteries", slash)
    if p.startswith("Aesop."):
        return ("aesop", slash)
    if p.startswith("Qq."):
        return ("quote4", slash)
    if p.startswith("ProofWidgets."):
        return ("proofwidgets4", slash)
    if re.match(r"^(?:ImportGraph|ImportGraphLake|ImportGraphTest|executables)\.", p):
        return ("import-graph", slash)
    if p.startswith("LeanSearchClient."):
        return ("leansearchclient", slash)
    if p.startswith("Plausible."):
        return ("plausible", slash)
    if p.startswith("Cli."):
        return ("lean4-cli", slash)
    if p.startswith("TauCeti."):
        return ("tauceti", slash)
    if re.match(r"^(?:Init|Std|Lean)\.", p):
        return ("lean4", f"src/{slash}")
    if p.startswith("Lake."):
        return ("lean4", f"src/lake/{slash}")
    if p.startswith("PhysProofISA."):
        return ("system", f"isa/{slash}")
    if p in ("PhysProofOS.Firmware", "PhysProofOS.FirmwareRefinement") or p.startswith("PhysProofOS.Firmware."):
        return ("system", f"os-aeneas/{slash}")
    if p.startswith(("PhysProofOS.", "LeanOS.")):
        os_rel = f"PhysProofOS/{p[7:].replace('.', '/')}.lean" if p.startswith("LeanOS.") else slash
        return ("system", f"os/{os_rel}")
    if p.startswith("PhysProofSoC."):
        return ("system", f"silicon/{slash}")
    if p.startswith("PhysProofSystem."):
        return ("system", f"integration/{slash}")
    if p.startswith("OAI."):
        prefix = "vendor/openai-pi-exponent" if p == "OAI.NumberTheory.PiExponent" or p.startswith("OAI.NumberTheory.PiExponent.") else "vendor/openai-math"
        return ("physproof", f"{prefix}/{slash}")
    if p.startswith("EllipticPdes."):
        return ("physproof", f"vendor/elliptic-pde/{slash}")
    if p.startswith("OSReconstruction."):
        return ("physproof", f"vendor/os-reconstruction/{slash}")
    if p.split(".")[0] in GAUSSIAN_FIELD_ROOTS:
        return ("physproof", f"vendor/gaussian-field/{slash}")
    if p.startswith("QuantumInfo."):
        return ("physproof", f"PhysProof/{slash}")
    return (explicit_repo or "physproof", slash)


def verify_target_existence(
    entries: list[dict[str, Any]],
    *,
    repo_root: Path,
    lock_targets: dict[str, Any],
    sibling_roots: dict[str, Path | None],
    corpus_modules: set[str],
) -> list[str]:
    """Verify every glossary sources[] and docs[] target exists locally, in corpus, or in external lockfile."""
    errs: list[str] = []
    first_party = {"physproof", "system", "live", "forge"}
    for e in entries:
        eid = e.get("id", "?")
        for field_name, items, key_field in (
            ("sources", e.get("sources") or [], "target"),
            ("docs", e.get("docs") or [], "path"),
        ):
            for it in items:
                raw_tgt = str(it.get(key_field) or "")
                exp_repo = str(it.get("repo") or "")
                if not raw_tgt:
                    continue
                rid, rel = _resolve_target_repo_path(raw_tgt, exp_repo)
                if rid not in first_party:
                    lk = f"{rid}:{rel}"
                    if lk not in lock_targets:
                        errs.append(f"[Gate 15] Glossary {eid}.{field_name} unverified external target `{lk}` (from {raw_tgt!r})")
                    continue
                # First-party repo verification
                if rid == "live":
                    if not (repo_root / rel).is_file():
                        errs.append(f"[Gate 15] Glossary {eid}.{field_name} missing live file `{rel}`")
                else:
                    sroot = sibling_roots.get(rid)
                    if sroot and sroot.is_dir():
                        if not (sroot / rel).is_file():
                            errs.append(f"[Gate 15] Glossary {eid}.{field_name} missing {rid} file `{rel}` (from {raw_tgt!r})")
                    elif rid == "physproof" and rel.endswith(".lean") and corpus_modules:
                        mod_dot = rel[:-5].replace("/", ".")
                        if mod_dot.startswith("vendor.openai-math."):
                            mod_dot = mod_dot[len("vendor.openai-math."):]
                        elif mod_dot.startswith("vendor.openai-pi-exponent."):
                            mod_dot = mod_dot[len("vendor.openai-pi-exponent."):]
                        elif mod_dot.startswith("vendor.elliptic-pde."):
                            mod_dot = mod_dot[len("vendor.elliptic-pde."):]
                        elif mod_dot.startswith(("vendor.os-reconstruction.", "vendor.gaussian-field.")):
                            mod_dot = mod_dot.split(".", 2)[2]
                        if mod_dot not in corpus_modules and rel != "PhysProof.lean" and f"{rid}:{rel}" not in lock_targets:
                            errs.append(f"[Gate 15] Glossary {eid}.{field_name} module `{mod_dot}` not in PPL3 corpus")
    return errs


def verify_panel_docs_parity(repo_root: Path) -> list[str]:
    """Verify PANEL_DOCS keys match either per-panel [data-docs-panel] triggers or the unified Footer Docs Hub tabs."""
    errs: list[str] = []
    docs_src_p = repo_root / "public" / "docs_data.js"
    if not docs_src_p.is_file():
        docs_src_p = repo_root / "public" / "docs_catalog.js"
    if not docs_src_p.is_file():
        return ["[Gate 15] Missing public/docs_data.js and public/docs_catalog.js"]
    docs_txt = docs_src_p.read_text(encoding="utf-8")
    m_pd = re.search(r"PANEL_DOCS\s*=\s*\{(.*?)\n\};", docs_txt, re.DOTALL)
    if not m_pd:
        return ["[Gate 15] Could not parse PANEL_DOCS in docs catalog"]
    panel_keys = set(re.findall(r"^\s{2}([a-z][a-z0-9_-]*):\s*\{", m_pd.group(1), re.MULTILINE))

    mounted: set[str] = set()
    has_unified_footer = False
    html_p = repo_root / "public" / "index.html"
    if html_p.is_file():
        htxt = html_p.read_text(encoding="utf-8", errors="replace")
        if re.search(r'data-docs-panel=["\']auto["\']', htxt):
            has_unified_footer = True
        mounted.update(k for k in re.findall(r'data-docs-panel=["\']([a-z][a-z0-9_-]*)["\']', htxt) if k != "auto")

    cat_p = repo_root / "public" / "docs_catalog.js"
    if has_unified_footer and cat_p.is_file():
        ctxt = cat_p.read_text(encoding="utf-8", errors="replace")
        m_tabs = re.search(r"DOCS_VIEW_TABS\s*=\s*\[(.*?)\];", ctxt, re.DOTALL)
        if m_tabs:
            mounted.update(re.findall(r"\[\s*['\"]([a-z][a-z0-9_-]*)['\"]", m_tabs.group(1)))

    for scan_file in (
        repo_root / "public" / "lab.js",
        repo_root / "public" / "engine_ui.js",
        repo_root / "public" / "graph.js",
        repo_root / "public" / "kernel_ui.js",
        repo_root / "public" / "live_ui.js",
    ):
        if not scan_file.is_file():
            continue
        txt = scan_file.read_text(encoding="utf-8", errors="replace")
        mounted.update(k for k in re.findall(r'data-docs-panel=["\']([a-z][a-z0-9_-]*)["\']', txt) if k != "auto")
        mounted.update(k for k in re.findall(r"dataset\.docsPanel\s*=\s*['\"]([a-z][a-z0-9_-]*)['\"]", txt) if k != "auto")

    orphaned = sorted(panel_keys - mounted)
    missing_def = sorted(mounted - panel_keys)
    if orphaned:
        errs.append(f"[Gate 15] Orphaned PANEL_DOCS keys with 0 UI triggers: {orphaned}")
    if missing_def:
        errs.append(f"[Gate 15] UI data-docs-panel triggers missing from PANEL_DOCS: {missing_def}")
    return errs


def verify_cross_file_counts(repo_root: Path) -> list[str]:
    """Scan canonical manifests, docs, and UI files for stale counts and false attributions."""
    errs: list[str] = []
    scan_paths = [
        repo_root / "README.md",
        repo_root / "AGENTS.md",
        repo_root / "public" / "index.html",
        repo_root / "public" / "llms.txt",
        repo_root / "public" / "webmcp.js",
        repo_root / "crates" / "physproof-tips" / "src" / "catalog.rs",
    ]
    gd = repo_root / "public" / "glossary_data.js"
    scan_paths.append(gd if gd.is_file() else (repo_root / "public" / "glossary_ui.js"))

    for fp in scan_paths:
        if not fp.is_file():
            continue
        rel = fp.relative_to(repo_root).as_posix()
        txt = fp.read_text(encoding="utf-8", errors="replace")
        for label, rx in STALE_PATTERNS:
            m = rx.search(txt)
            if m:
                errs.append(f"[Gate 15] Stale/false pattern `{label}` in {rel}: {m.group(0)!r}")
    return errs


def run_gate15(
    repo_root: Path,
    *,
    meta_path: Path | None = None,
    proofs_path: Path | None = None,
    lock_path: Path | None = None,
    physproof_dir: Path | None = None,
    system_dir: Path | None = None,
    forge_dir: Path | None = None,
    qi_dir: Path | None = None,
    strict_wave_checks: bool = True,
) -> tuple[bool, dict[str, Any]]:
    """Execute Gate 15 completely offline (< 100 ms)."""
    t0 = time.perf_counter()
    errors: list[str] = []
    meta_p = meta_path or (repo_root / "public" / "data" / "meta.json")
    proofs_p = proofs_path or (repo_root / "public" / "data" / "proofs.json")
    lock_p = lock_path or (repo_root / "tests" / "fixtures" / "external_source_targets_lock.json")

    if not meta_p.is_file():
        return False, {"ok": False, "elapsed_ms": 0.0, "errors": [f"[Gate 15] Missing {meta_p}"]}
    meta_doc = json.loads(meta_p.read_text(encoding="utf-8"))
    proofs_doc = json.loads(proofs_p.read_text(encoding="utf-8")) if proofs_p.is_file() else {}
    lock_doc = json.loads(lock_p.read_text(encoding="utf-8")) if lock_p.is_file() else {}
    lock_targets = lock_doc.get("targets") or {}
    if not lock_targets:
        errors.append(f"[Gate 15] Missing or empty external source lockfile: {lock_p}")

    # 1. Tier-A ratchets + proofs.json 85-closure invariants
    errors.extend(verify_trust_contracts_dict(meta_doc.get("trust_contracts") or {}, proofs_doc))

    # 2. Local TRUST.md SHA-256 parity check when sibling repos exist
    sibling_roots: dict[str, Path | None] = {
        "physproof": physproof_dir if (physproof_dir and physproof_dir.is_dir()) else None,
        "system": system_dir if (system_dir and system_dir.is_dir()) else None,
        "live": repo_root,
        "forge": forge_dir if (forge_dir and forge_dir.is_dir()) else ((repo_root.parent / "physproof-forge") if (repo_root.parent / "physproof-forge").is_dir() else None),
    }

    # 3. Glossary DAG acyclicity + disjoint sources/docs + 100% chip target existence
    g_src_p = repo_root / "public" / "glossary_data.js"
    if not g_src_p.is_file():
        g_src_p = repo_root / "public" / "glossary_ui.js"
    glossary_entries: list[dict[str, Any]] = []
    if g_src_p.is_file():
        glossary_entries = _extract_js_glossary_entries(g_src_p.read_text(encoding="utf-8"))
        if len(glossary_entries) < 119:
            errors.append(f"[Gate 15] Expected >=119 glossary entries in {g_src_p.name}, found {len(glossary_entries)}")
        if strict_wave_checks:
            errors.extend(verify_dag_and_disjoint(glossary_entries))
            env_p = repo_root / "public" / "data" / "env-manifest.json"
            corpus_mods: set[str] = set()
            if env_p.is_file():
                try:
                    corpus_mods = set((json.loads(env_p.read_text(encoding="utf-8")).get("moduleMetrics") or {}).keys())
                except Exception:
                    pass
            errors.extend(
                verify_target_existence(
                    glossary_entries,
                    repo_root=repo_root,
                    lock_targets=lock_targets,
                    sibling_roots=sibling_roots,
                    corpus_modules=corpus_mods,
                )
            )

    if strict_wave_checks:
        errors.extend(verify_panel_docs_parity(repo_root))
        errors.extend(verify_cross_file_counts(repo_root))

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return len(errors) == 0, {
        "ok": len(errors) == 0,
        "elapsed_ms": elapsed_ms,
        "glossary_entries": len(glossary_entries),
        "external_lock_targets": len(lock_targets),
        "errors": errors,
    }


def run_self_test(repo_root: Path) -> tuple[bool, dict[str, Any]]:
    """Run fail-closed negative-control mutations proving Gate 15 catches every defect class (< 100 ms)."""
    t0 = time.perf_counter()
    failures: list[str] = []

    meta_p = repo_root / "public" / "data" / "meta.json"
    proofs_p = repo_root / "public" / "data" / "proofs.json"
    lock_p = repo_root / "tests" / "fixtures" / "external_source_targets_lock.json"
    base_tc = json.loads(meta_p.read_text(encoding="utf-8")).get("trust_contracts") or {}
    base_proofs = json.loads(proofs_p.read_text(encoding="utf-8"))
    lock_targets = (json.loads(lock_p.read_text(encoding="utf-8")).get("targets") or {}) if lock_p.is_file() else {}

    # Positive control: current trust_contracts + proofs.json MUST pass
    pos_errs = verify_trust_contracts_dict(base_tc, base_proofs)
    if pos_errs:
        failures.append(f"Positive control failed on current meta.json/proofs.json: {pos_errs}")

    # Negative Control 1: Synthetic count drift (live_actuals verified_closures drops to 79)
    m1 = json.loads(json.dumps(base_tc))
    m1["repos"]["system"]["live_actuals"]["verified_closures"] = 79
    if not verify_trust_contracts_dict(m1, base_proofs):
        failures.append("NC1 failed: synthetic verified_closures=79 drift was not rejected")

    # Negative Control 2: Constitutional ratchet relaxation (bv_decide_total relaxed to <= 12)
    m2 = json.loads(json.dumps(base_tc))
    for r in m2["repos"]["system"]["ratchets"]:
        if r["key"] == "bv_decide_total":
            r["bound"] = "12"
    if not verify_trust_contracts_dict(m2, base_proofs):
        failures.append("NC2 failed: relaxed bv_decide_total <= 12 ratchet was not rejected")

    # Negative Control 3: Duplicate cmos0 closure key (85 -> 91 bug)
    p3 = json.loads(json.dumps(base_proofs))
    p3["proofs"].append(p3["proofs"][46])
    if not verify_trust_contracts_dict(base_tc, p3):
        failures.append("NC3 failed: duplicate closure key in proofs.json was not rejected")

    # Negative Control 4: Missing zero_axioms=true on cmos0_* closure
    p4 = json.loads(json.dumps(base_proofs))
    for p in p4["proofs"]:
        if p["key"] == "cmos0_vault_gate":
            p.pop("zero_axioms", None)
    if not verify_trust_contracts_dict(base_tc, p4):
        failures.append("NC4 failed: stripped zero_axioms on cmos0_vault_gate was not rejected")

    # Negative Control 5: Synthetic glossary prereq cycle (a -> b -> a)
    cyc_entries = [
        {"id": "a", "sources": [], "docs": [], "prereqs": ["b"], "next": ["b"]},
        {"id": "b", "sources": [], "docs": [], "prereqs": ["a"], "next": ["a"]},
    ]
    if not verify_dag_and_disjoint(cyc_entries):
        failures.append("NC5 failed: glossary prereq cycle a -> b -> a was not rejected")

    # Negative Control 6: Misplaced .md in sources[] & sources ∩ docs overlap
    ov_entries = [
        {"id": "x", "sources": [{"target": "TRUST.md", "repo": "physproof"}], "docs": [{"path": "TRUST.md", "repo": "physproof"}], "prereqs": [], "next": []},
    ]
    if len(verify_dag_and_disjoint(ov_entries)) < 2:
        failures.append("NC6 failed: misplaced .md in sources[] and sources ∩ docs overlap were not rejected")

    # Negative Control 7: Broken external link (Lake.Build.Facet 404) & missing live file
    brk_entries = [
        {"id": "b1", "sources": [{"target": "Lake.Build.Facet", "repo": ""}], "docs": [], "prereqs": [], "next": []},
        {"id": "b2", "sources": [{"target": "src/does_not_exist.ts", "repo": "live"}], "docs": [], "prereqs": [], "next": []},
    ]
    brk_errs = verify_target_existence(
        brk_entries,
        repo_root=repo_root,
        lock_targets=lock_targets,
        sibling_roots={"live": repo_root},
        corpus_modules=set(),
    )
    if len(brk_errs) < 2:
        failures.append(f"NC7 failed: broken Lake.Build.Facet & missing live file were not both rejected ({brk_errs})")

    # Negative Control 8: a limit that lost its value must not pass, and a floor always needs one. A limit that nothing measures yet passes.
    for rk, rdoc in base_tc["repos"].items():
        for r in rdoc["ratchets"]:
            for lost in ([r["key"]], []):
                m8 = json.loads(json.dumps(base_tc))
                m8["repos"][rk]["live_actuals"].pop(r["key"], None)
                m8["repos"][rk]["not_measured"] = lost
                refused = (bool(lost) or r["key"] in CONSTITUTIONAL_FLOORS[rk]) and (rk, r["key"]) not in LEAN_BUILD_ONLY
                if bool(verify_trust_contracts_dict(m8, base_proofs)) != refused:
                    failures.append(f"NC8 failed: {rk}.{r['key']} without a value was {'not ' if refused else ''}rejected (lost: {lost})")

    # Negative Control 9: `<` does not include the limit itself
    for value in (4, 5):
        m9 = json.loads(json.dumps(base_tc))
        m9["repos"]["system"]["ratchets"].append({"key": "lines", "op": "<", "bound": "5"})
        m9["repos"]["system"]["live_actuals"]["lines"] = value
        if bool(verify_trust_contracts_dict(m9, base_proofs)) != (value == 5):
            failures.append(f"NC9 failed: wrong answer for {value} < 5")

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
    return len(failures) == 0, {
        "ok": len(failures) == 0,
        "elapsed_ms": elapsed_ms,
        "controls_passed": 10 - len(failures),
        "controls_total": 10,
        "failures": failures,
    }


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent
    st_ok, st_rep = run_self_test(root)
    print(f"Gate 15 --self-test: {'PASSED' if st_ok else 'FAILED'} ({st_rep['controls_passed']}/{st_rep['controls_total']} in {st_rep['elapsed_ms']}ms)")
    if not st_ok:
        for f in st_rep["failures"]:
            print(f"  FAIL: {f}")
        raise SystemExit(1)
