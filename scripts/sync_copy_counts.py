#!/usr/bin/env python3
"""
Single-source count generator, copy syncer, and drift verifier for physproof-live.

Canonical sources of truth:
  - package.json                  -> release version
  - public/data/meta.json         -> Lean 4 toolchain & semver, number of library areas
  - public/data/proofs.json       -> nanoda_lib proof closure counts (total, PhysProof, system, zero_axioms) & hensen2015_e4
  - public/data/epistemic_manifest.json -> how many proofs each checker accepted (nanoda_lib, con-ron, con-leche)
  - public/data/lab.json          -> hensen2015_e4 decls_checked
  - public/data/lab-omnibus.json  -> predictions, refutations, bands
  - public/data/citation-lock.json-> locked scientific citations (total, verified, manual, banned_control)
  - public/docs_data.js           -> ALL_DOCS indexed document count
  - public/glossary_data.js       -> GLOSSARY_ENTRIES count
  - src/agent_interop.ts          -> MCP_TOOLS & MCP_RESOURCES counts

Generated outputs (committed and checked):
  - public/data/counts.json
  - public/counts_generated.js

Usage:
  python scripts/sync_copy_counts.py --check [--root DIR]  # exit 1 on any drift (run by npm test / verify)
  python scripts/sync_copy_counts.py --write [--root DIR]  # regenerate counts & auto-sync prose files in place
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

DEFAULT_ROOT = pathlib.Path(__file__).resolve().parent.parent


def read_text(root: pathlib.Path, rel: str) -> str:
    return (root / rel).read_text(encoding="utf-8")


def write_text(root: pathlib.Path, rel: str, content: str) -> None:
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8", newline="\n")


def _count_js_docs(docs_src: str) -> int:
    # Mirror public/docs_data.js: deduplicate (repo, path.lower()) across TRUST_CONTRACTS + PANEL_DOCS.
    pairs: set[tuple[str, str]] = set()
    for pat in (
        r"export const TRUST_CONTRACTS\s*=\s*\[(.*?)\n\];",
        r"export const PANEL_DOCS\s*=\s*\{(.*?)\n\};",
    ):
        m = re.search(pat, docs_src, re.S)
        if not m:
            continue
        for hit in re.finditer(r"repo:\s*['\"]([^'\"]+)['\"][^}]*?path:\s*['\"]([^'\"]+)['\"]", m.group(1), re.S):
            pairs.add((hit.group(1), hit.group(2).lower()))
    if not pairs:
        raise RuntimeError("public/docs_data.js missing PANEL_DOCS/TRUST_CONTRACTS")
    return len(pairs)


def _count_js_glossary(gloss_src: str) -> int:
    return len(re.findall(r"^\s*G\(", gloss_src, re.M))


def load_truth(root: pathlib.Path) -> dict:
    pkg = json.loads(read_text(root, "package.json"))
    meta = json.loads(read_text(root, "public/data/meta.json"))
    proofs = json.loads(read_text(root, "public/data/proofs.json"))
    lab = json.loads(read_text(root, "public/data/lab.json"))
    omnibus = json.loads(read_text(root, "public/data/lab-omnibus.json"))
    citations_doc = json.loads(read_text(root, "public/data/citation-lock.json"))
    docs_src = read_text(root, "public/docs_data.js")
    gloss_src = read_text(root, "public/glossary_data.js")
    agent_ts = read_text(root, "src/agent_interop.ts")

    proof_list = proofs.get("proofs", [])
    proofs_total = len(proof_list)
    proofs_physproof = sum(
        1 for p in proof_list if str(p.get("module", "")).startswith("PhysProof.")
    )
    proofs_system = proofs_total - proofs_physproof
    proofs_zero_axioms = sum(1 for p in proof_list if bool(p.get("zero_axioms")))

    hensen = next((p for p in proof_list if p.get("key") == "hensen2015_e4"), None)
    if hensen is None:
        raise RuntimeError("public/data/proofs.json missing hensen2015_e4")

    m_tools = re.search(r"export const MCP_TOOLS\b.*?=\s*\[(.*?)\n\](?:\s+as\s+const)?;", agent_ts, re.S)
    if not m_tools:
        raise RuntimeError("src/agent_interop.ts missing MCP_TOOLS declaration")
    mcp_tools = len(re.findall(r"^\s*name:\s*'physproof_[a-z0-9_]+',", m_tools.group(1), re.M))

    m_res = re.search(r"export const MCP_RESOURCES\b.*?=\s*\[(.*?)\n\](?:\s+as\s+const)?;", agent_ts, re.S)
    if not m_res:
        raise RuntimeError("src/agent_interop.ts missing MCP_RESOURCES declaration")
    mcp_resources = len(re.findall(r"uri:\s*'physproof://", m_res.group(1)))

    m_decls = re.search(r"(\d+)\s+cone decls", str(hensen.get("summary", "")))
    hensen_decls = int(m_decls.group(1)) if m_decls else int(lab["proof"]["decls_checked"])

    toolchain = str(meta.get("toolchain") or "leanprover/lean4:v4.37.0")
    m_ver = re.search(r"v?(\d+\.\d+\.\d+)", toolchain)
    lean_version = m_ver.group(1) if m_ver else "4.37.0"
    lean_minor = ".".join(lean_version.split(".")[:2])

    cit_entries = citations_doc.get("entries", {})
    cit_total = len(cit_entries)
    cit_verified = sum(1 for v in cit_entries.values() if v.get("status") == "verified")
    cit_manual = sum(1 for v in cit_entries.values() if v.get("status") == "manual_primary_source")
    cit_banned = sum(1 for v in cit_entries.values() if v.get("status") == "banned_synthetic")

    predictions = len(omnibus.get("predictions", []))
    refutations = len(omnibus.get("refutations", []))
    bands = len(omnibus.get("bands", []))

    docs_indexed = _count_js_docs(docs_src)
    glossary_terms = _count_js_glossary(gloss_src)

    return {
        "schema": "ppl-counts-v1",
        "version": str(pkg["version"]),
        "toolchain": toolchain,
        "lean_version": lean_version,
        "lean_minor": lean_minor,
        "proofs_total": proofs_total,
        "proofs_physproof": proofs_physproof,
        "proofs_system": proofs_system,
        "proofs_zero_axioms": proofs_zero_axioms,
        "docs_indexed": docs_indexed,
        "predictions": predictions,
        "refutations": refutations,
        "bands": bands,
        "citations": cit_total,
        "citations_verified": cit_verified,
        "citations_manual": cit_manual,
        "citations_banned_control": cit_banned,
        "glossary_terms": glossary_terms,
        "mcp_tools": mcp_tools,
        "mcp_resources": mcp_resources,
        "hensen_gz_bytes": int(hensen["gz_bytes"]),
        "hensen_raw_bytes": int(hensen["raw_bytes"]),
        "hensen_kb": f"{int(hensen['gz_bytes']) / 1024:.1f}",
        "hensen_decls": hensen_decls,
        "hensen_zero_axioms": bool(hensen.get("zero_axioms")),
    }


def checker_rules(root: pathlib.Path) -> list[tuple[str, str]]:
    """Rules that put each checker's own result next to its name. The number of proofs can't stand in for it:
    a checker may not have run on the newest ones yet, or may not have accepted all of them."""
    cert = json.loads(read_text(root, "public/data/epistemic_manifest.json"))
    arena = cert["predicate"]["epistemic"]["arena_quorum"]
    keys = {"nanoda_lib": "nanoda_lib_hardened", "con-ron": "con_ron_verified", "con-leche": "con_leche_verified"}
    return [(rf"`\d+/\d+` `{name}`", f"`{arena[key]['pass']}/{arena[key]['total']}` `{name}`") for name, key in keys.items()]


def render_counts_json(t: dict) -> str:
    return json.dumps(t, indent=2, ensure_ascii=False) + "\n"


def render_counts_js(t: dict) -> str:
    payload = json.dumps(t, indent=2, ensure_ascii=False)
    return (
        "// Generated by scripts/sync_copy_counts.py from live manifests. Do not edit by hand.\n"
        f"export const COUNTS = Object.freeze({payload});\n"
    )


def apply_regex_rules(
    root: pathlib.Path,
    rel: str,
    rules: list[tuple[str, str]],
    do_write: bool,
    findings: list[str],
) -> None:
    orig = read_text(root, rel)
    updated = orig
    for pat, repl in rules:
        updated = re.sub(pat, repl, updated)
    if updated != orig:
        if do_write:
            write_text(root, rel, updated)
            findings.append(f"FIXED {rel}")
        else:
            findings.append(f"DRIFT {rel}")


# Explicit short allowlist for dated historical references that accurately record
# an older toolchain or milestone on the day it happened.
HISTORY_LINE_ALLOWLIST: tuple[tuple[str, re.Pattern[str]], ...] = (
    # Historical Phase-2 shipped U2 L4 build receipt (Lean v4.36.0 at build time)
    ("public/control_ui.js", re.compile(r"SHIPPED ON U2 L4.*Lean v4\.36\.0")),
    # Historical v4.36 -> v4.37.0 upgrade description
    ("public/engine_ui.js", re.compile(r"v4\.36->v4\.37\.0")),
    # Historical retired v4.32.2 lean-quantum-info fork explainer
    ("public/trust_explainers.js", re.compile(r"retired v4\.32\.2 fork")),
    # Historical Wave-1 79-closure axiom archaeology baseline study
    ("crates/physproof-tips/src/catalog.rs", re.compile(r"79-closure Wave-1 baseline")),
    ("public/lab_silicon.js", re.compile(r"(?:79-closure|79-CLOSURE|59/79 closures)")),
    # Pinned external upstream openai/math repo on Lean v4.34.1
    ("src/source_registry.ts", re.compile(r"External Benchmark.*Lean v4\.34\.1")),
    ("public/lean_viewer.js", re.compile(r"openai-math.*Lean v4\.34\.1")),
)


def _is_history_allowed(rel: str, line: str) -> bool:
    for path_prefix, pat in HISTORY_LINE_ALLOWLIST:
        if rel == path_prefix and pat.search(line):
            return True
    return False


def scan_for_drift(root: pathlib.Path, t: dict) -> list[str]:
    """Scan active code and prose files for stale numeric counts next to domain nouns."""
    issues: list[str] = []
    n = t["proofs_total"]
    pp = t["proofs_physproof"]
    sys_n = t["proofs_system"]
    docs_n = t["docs_indexed"]
    gloss_n = t["glossary_terms"]
    preds = t["predictions"]
    cits = t["citations"]
    tools = t["mcp_tools"]
    res_n = t["mcp_resources"]
    lean_ver = t["lean_version"]
    lean_min = t["lean_minor"]
    ver = t["version"]

    # Files scanned for generic live-count drift (dated history files CHANGELOG.md,
    # chronicle/**, docs/**, dossiers/**, public/data/**, tests/**, public/docs_data.js
    # are deliberately excluded as dated history or structured data).
    targets: list[str] = [
        "README.md",
        "AGENTS.md",
        "TRUST.md",
        "server.json",
        "public/index.html",
        "public/llms.txt",
        "public/agent-prompt.txt",
        "crates/physproof-tips/src/catalog.rs",
    ]
    for folder, ext in (("public", ".js"), ("src", ".ts")):
        for p in sorted((root / folder).glob(f"*{ext}")):
            rel = str(p.relative_to(root))
            if rel in ("public/counts_generated.js", "public/docs_data.js"):
                continue
            targets.append(rel)

    # Patterns checking any number next to live domain nouns
    proof_pats = [
        re.compile(
            r"(?<!\d)(\d{2,4})\s+(?:in-browser\s+|curated\s+|self-contained\s+)?(?:real\s+)?"
            r"(?:`?lean4export[^`]*`?\s+)?(?:`?nanoda_lib`?(?:\s*(?:\+|&|and)\s*`?con-ron`?)?\s+)?"
            r"(?:Lean\s+4\s+)?(?:kernel[\s-]verified\s+|kernel\s+|exported\s+R2\s+nanoda_lib\s+NDJSON\s+)?"
            r"(?:proof\s+closures|kernel\s+proofs|proofs|closures)\b",
            re.I,
        ),
        re.compile(r"Verified Standalone Proof Closures \((\d+)\)", re.I),
        re.compile(r"id=\"stack-proof-cnt\">(\d+)<", re.I),
        re.compile(r"(\d+)/\1\s+(?:R2\s+closures|nanoda_lib)", re.I),
        re.compile(r"(?<!\d)(\d{2,4})-closure\b", re.I),
        re.compile(r"`(\d{2,4})`\s+`?Lean\s+v?4\.\d+\.\d+`?\s+browser\s+closures", re.I),
        re.compile(r"\*\*(\d{2,4})\*\*\s+(?:real\s+`?lean4export|`?nanoda_lib`?)", re.I),
        re.compile(r"`(\d{2,4})`\s+proofs\b", re.I),
        re.compile(r"headM\.wasm_proofs\s*\?\?\s*(\d+)"),
    ]
    doc_pats = [
        re.compile(r"(?<!\d)`?(\d{2,4})`?\s+indexed\s+docs\b", re.I),
        re.compile(r"\|\s*`docs_indexed`\s*\|\s*`(\d+)`\s*\|"),
    ]
    gloss_pats = [
        re.compile(r"GLOSSARY\s*·\s*(\d{2,4})\b"),
        re.compile(r"\|\s*`glossary_terms`\s*\|\s*`(\d+)`\s*\|"),
        re.compile(r"(?:\*\*|`)?(\d{2,4})(?:\*\*|`)?-term\s+(?:single-source\s+)?Glossary\b"),
        re.compile(r"`#glossary`(?:\s+with|\s*\()\s*`?(\d{2,4})`?\s+terms\b"),
        re.compile(r"`(\d{2,4})`\s+glossary\s+terms\b"),
    ]
    pred_pats = [
        re.compile(r"(?<!\d)`?(\d{3,4})`?\s+(?:DirectPriorFree\s+)?predictions\b", re.I),
    ]
    cit_pats = [
        re.compile(r"(?<!\d)`?(\d{3,4})`?\s+(?:locked\s+(?:scientific\s+)?)?(?:verified\s+)?citations\b", re.I),
        re.compile(r"/citation-lock\.json\s*\((\d{3,4})\s+entries\)", re.I),
        re.compile(r"Locked Scientific Citations[^(]*\((\d{3,4})\s+entries\)", re.I),
        re.compile(r"mapping\s+(\d{3,4})\s+verified\s+DOIs", re.I),
        re.compile(r"\"(\d{3,4})\s+CITATIONS\""),
    ]
    tool_pats = [
        re.compile(r"(?<!\d)`?(\d{1,3})`?\s+(?:strictly\s+)?read-only(?:\s+JSON-RPC\s+2\.0)?\s+(?:MCP\s+)?tools\b", re.I),
        re.compile(r"(?<!\d)`?(\d{1,3})`?-tool\s*/\s*`?\d+`?-resource", re.I),
    ]
    res_pats = [
        re.compile(r"(?<!\d)`?(\d{1,3})`?\s+static\s+resources\b", re.I),
        re.compile(r"`?\d+`?-tool\s*/\s*`?(\d{1,3})`?-resource", re.I),
    ]
    lean_pat = re.compile(r"\bLean\s+v?(4\.\d+(?:\.\d+)?)\b", re.I)
    split_pat = re.compile(r"`?(\d{2,3})`?\s+`?PhysProof`?\s*\+\s*`?(\d{2,3})`?\s+`?(?:physproof-system|system)`?")
    # Fallback literals in agent_interop.ts (ignore : 0 empty fallback)
    fallback_pat = re.compile(r"(?:proofs\.length|Object\.keys\([^)]*entries[^)]*\)\.length)\s*:\s*([1-9]\d+)")

    for rel in targets:
        p = root / rel
        if not p.exists():
            continue
        txt = p.read_text(encoding="utf-8")
        for lineno, line in enumerate(txt.splitlines(), 1):
            if _is_history_allowed(rel, line):
                continue

            # Proof / closure totals (ignore small subset counts < 70 like 6 pure-CIC0, 15 pi, 41/43 system)
            for pat in proof_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val >= 70 and val != n:
                        # Allow explicit constitutional floor (>= 85) and PhysProof-only subset when paired with system count
                        ctx = line[max(0, m.start() - 20): min(len(line), m.end() + 25)]
                        if re.search(r"(?:>=|floor|≥)\s*" + str(val), ctx):
                            continue
                        if val == pp and ("PhysProof" in line and "physproof-system" not in m.group(0)):
                            continue
                        issues.append(f"SCAN {rel}:{lineno}: proof/closure count {val} != {n} :: {line.strip()[:120]}")

            for m in split_pat.finditer(line):
                v_pp, v_sys = int(m.group(1)), int(m.group(2))
                if (v_pp, v_sys) != (pp, sys_n):
                    issues.append(f"SCAN {rel}:{lineno}: proof split {v_pp}+{v_sys} != {pp}+{sys_n} :: {line.strip()[:120]}")

            for pat in doc_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val != docs_n:
                        issues.append(f"SCAN {rel}:{lineno}: docs count {val} != {docs_n} :: {line.strip()[:120]}")

            for pat in gloss_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val != gloss_n:
                        issues.append(f"SCAN {rel}:{lineno}: glossary count {val} != {gloss_n} :: {line.strip()[:120]}")

            for pat in pred_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val != preds:
                        issues.append(f"SCAN {rel}:{lineno}: predictions count {val} != {preds} :: {line.strip()[:120]}")

            for pat in cit_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val != cits:
                        issues.append(f"SCAN {rel}:{lineno}: citations count {val} != {cits} :: {line.strip()[:120]}")

            for pat in tool_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val != tools:
                        issues.append(f"SCAN {rel}:{lineno}: MCP tools count {val} != {tools} :: {line.strip()[:120]}")

            for pat in res_pats:
                for m in pat.finditer(line):
                    val = int(m.group(1))
                    if val != res_n:
                        issues.append(f"SCAN {rel}:{lineno}: MCP resources count {val} != {res_n} :: {line.strip()[:120]}")

            for m in lean_pat.finditer(line):
                found_v = m.group(1)
                if found_v not in (lean_ver, lean_min):
                    issues.append(f"SCAN {rel}:{lineno}: Lean version {found_v} != {lean_ver} :: {line.strip()[:120]}")

            if rel == "src/agent_interop.ts":
                for m in fallback_pat.finditer(line):
                    val = int(m.group(1))
                    issues.append(f"SCAN {rel}:{lineno}: hardcoded fallback count {val} (use COUNTS) :: {line.strip()[:120]}")

            # Release version drift in top-level README / AGENTS active headers
            if rel in ("README.md", "AGENTS.md"):
                for m in re.finditer(r"`v(0\.\d+\.\d+)`", line):
                    if m.group(1) != ver:
                        issues.append(f"SCAN {rel}:{lineno}: version v{m.group(1)} != v{ver} :: {line.strip()[:120]}")

    return issues


def run(root: pathlib.Path, do_write: bool) -> int:
    t = load_truth(root)
    n = t["proofs_total"]
    pp = t["proofs_physproof"]
    sys_n = t["proofs_system"]
    docs_n = t["docs_indexed"]
    gloss_n = t["glossary_terms"]
    preds = t["predictions"]
    refs = t["refutations"]
    cits = t["citations"]
    mcp_n = t["mcp_tools"]
    res_n = t["mcp_resources"]
    lean_ver = t["lean_version"]
    decls = t["hensen_decls"]
    kb = t["hensen_kb"]
    areas = len(json.loads(read_text(root, "public/data/meta.json"))["areas"])
    findings: list[str] = []

    # 0. Generated single-source files: public/data/counts.json & public/counts_generated.js
    for rel, content in (
        ("public/data/counts.json", render_counts_json(t)),
        ("public/counts_generated.js", render_counts_js(t)),
    ):
        p = root / rel
        if not p.exists() or p.read_text(encoding="utf-8") != content:
            if do_write:
                write_text(root, rel, content)
                findings.append(f"FIXED {rel}")
            else:
                findings.append(f"DRIFT {rel}")

    # 1. server.json
    apply_regex_rules(
        root,
        "server.json",
        [
            (r'"version":\s*"[^"]+"', f'"version": "{t["version"]}"'),
            (r"\b\d+ nanoda_lib kernel proofs\b", f"{n} nanoda_lib kernel proofs"),
            (r"\b\d+ citations\b", f"{cits} citations"),
            (r"exposing \d+ read-only tools, \d+ static resources", f"exposing {mcp_n} read-only tools, {res_n} static resources"),
        ],
        do_write,
        findings,
    )

    # 2. public/index.html
    apply_regex_rules(
        root,
        "public/index.html",
        [
            (r"\b\d+ in-browser nanoda_lib Lean 4 proofs\b", f"{n} in-browser nanoda_lib Lean 4 proofs"),
            (r"\b\d+ nanoda_lib Kernel Proof Closures\b", f"{n} nanoda_lib Kernel Proof Closures"),
            (r"\b\d+ nanoda_lib Kernel Proofs\b", f"{n} nanoda_lib Kernel Proofs"),
            (r'id="stack-proof-cnt">\d+<', f'id="stack-proof-cnt">{n}<'),
            (r"Remote MCP Server \(\d+ read-only tools\)", f"Remote MCP Server ({mcp_n} read-only tools)"),
            (r"\b\d+ Locked Citations\b", f"{cits} Locked Citations"),
            (r"Empirical Validation Omnibus \(\d+ Predictions / \d+ Refutations\)", f"Empirical Validation Omnibus ({preds} Predictions / {refs} Refutations)"),
            (r"Lean 4\.\d+(?:\.\d+)? -> Verilog/ECP5", f"Lean {lean_ver} -> Verilog/ECP5"),
            (r"/favicon\.svg\?v=[^\"]+", "/favicon.svg"),
        ],
        do_write,
        findings,
    )

    # 3. public/agent-prompt.txt
    apply_regex_rules(
        root,
        "public/agent-prompt.txt",
        [
            (r"^\d+ Read-Only MCP Tools", f"{mcp_n} Read-Only MCP Tools"),
            (r"^\d+ Static Resources:", f"{res_n} Static Resources:"),
            (r"\(Lean, Silicon, OS, \d+ Proofs,", f"(Lean, Silicon, OS, {n} Proofs,"),
            (r"List & inspect all \d+ in-browser nanoda_lib", f"List & inspect all {n} in-browser nanoda_lib"),
            (r"Search/lookup \d+ locked scientific citations", f"Search/lookup {cits} locked scientific citations"),
            (r"/citation-lock\.json\s+— \d+ locked scientific citations", f"/citation-lock.json      — {cits} locked scientific citations"),
            (r"— \d+ per-area Lean 4 module shards", f"— {areas} per-area Lean 4 module shards"),
        ],
        do_write,
        findings,
    )

    # 4. public/llms.txt
    apply_regex_rules(
        root,
        "public/llms.txt",
        [
            (r"\(`v0\.\d+\.\d+`,", f"(`v{t['version']}`,"),
            (r"`\d+` proofs: `\d+` `PhysProof` \+ `\d+` `physproof-system`",
             f"`{n}` proofs: `{pp}` `PhysProof` + `{sys_n}` `physproof-system`"),
            *checker_rules(root),
            (r"all \d+ `nanoda_lib` kernel proofs", f"all {n} `nanoda_lib` kernel proofs"),
            (r"`VERIFY KERNEL` drawer \(`\d+` proofs\)", f"`VERIFY KERNEL` drawer (`{n}` proofs)"),
            (r"`\d+` indexed docs", f"`{docs_n}` indexed docs"),
            (r"`\d+`-term single-source Glossary", f"`{gloss_n}`-term single-source Glossary"),
            (r"`#glossary` \(`\d+` terms\)", f"`#glossary` (`{gloss_n}` terms)"),
            (r"paired with the `\d+`-term Glossary", f"paired with the `{gloss_n}`-term Glossary"),
            (r"Empirical Validation Omnibus \(`\d+` DirectPriorFree predictions & `\d+` formal refutations\)",
             f"Empirical Validation Omnibus (`{preds}` DirectPriorFree predictions & `{refs}` formal refutations)"),
            (r"— \d+ curated `lean4export v3\.1\.0` proof closures \(`\d+` `PhysProof` \+ `\d+` `system`",
             f"— {n} curated `lean4export v3.1.0` proof closures (`{pp}` `PhysProof` + `{sys_n}` `system`"),
            (r"\[\d+ areas\]", f"[{areas} areas]"),
            (r"\(\d+ area shards", f"({areas} area shards"),
        ],
        do_write,
        findings,
    )

    # 5. README.md
    apply_regex_rules(
        root,
        "README.md",
        [
            (r"\*\*\d+\*\* `nanoda_lib` & `con-ron` proofs \[`\d+` `PhysProof` \+ `\d+` `physproof-system`\]",
             f"**{n}** `nanoda_lib` & `con-ron` proofs [`{pp}` `PhysProof` + `{sys_n}` `physproof-system`]"),
            (r"`\d+` locked citations", f"`{cits}` locked citations"),
            (r"\(`/citation-lock\.json`\)\s*\(`\d+` citations\)", f"(`/citation-lock.json`) (`{cits}` citations)"),
            (r"\(https://physproof\.thisness\.us/citation-lock\.json\) \(`\d+` citations\)",
             f"(https://physproof.thisness.us/citation-lock.json) (`{cits}` citations)"),
            (r"all `PP-XXXX` tags, `\d+` proofs,", f"all `PP-XXXX` tags, `{n}` proofs,"),
            (r"verifying \*\*\d+\*\* `lean4export v3\.1\.0` NDJSON closures \(\*\*`\d+`\*\* `PhysProof` \+ \*\*`\d+`\*\* `physproof-system`",
             f"verifying **{n}** `lean4export v3.1.0` NDJSON closures (**`{pp}`** `PhysProof` + **`{sys_n}`** `physproof-system`"),
            *checker_rules(root),
            (r"\*\*`v0\.\d+\.\d+`\*\*", f"**`v{t['version']}`**"),
            (r"\(`v0\.\d+\.\d+`\)", f"(`v{t['version']}`)"),
            (r"`VERIFY KERNEL` drawer \(`\d+` proofs\)", f"`VERIFY KERNEL` drawer (`{n}` proofs)"),
            (r"`\d+` indexed docs", f"`{docs_n}` indexed docs"),
            (r"\*\*\d+\*\*-term single-source Glossary", f"**{gloss_n}**-term single-source Glossary"),
            (r"\*\*`\d+`\*\*-term single-source Glossary", f"**`{gloss_n}`**-term single-source Glossary"),
            (r"\*\*`\d+`-term Glossary\*\*", f"**`{gloss_n}`-term Glossary**"),
            (r"`#glossary` \(`\d+` terms\)", f"`#glossary` (`{gloss_n}` terms)"),
            (r"`\d+` glossary terms", f"`{gloss_n}` glossary terms"),
            (r"indexing \*\*`\d+` docs\*\*", f"indexing **`{docs_n}` docs**"),
            (r"fetching \*\*\d+\*\* real `lean4export v3\.1\.0` proof closures \(\*\*`\d+`\*\* `PhysProof` \+ \*\*`\d+`\*\* `physproof-system`",
             f"fetching **{n}** real `lean4export v3.1.0` proof closures (**`{pp}`** `PhysProof` + **`{sys_n}`** `physproof-system`"),
            (r"download any of the \d+ exported proof files", f"download any of the {n} exported proof files"),
            (r", `\d+` `nanoda_lib` closures\) \| Lean `v4\.\d+\.\d+` \+ Mathlib",
             f", `{pp}` `nanoda_lib` closures) | Lean `v{lean_ver}` + Mathlib"),
            (r"\| `v0\.\d+\.\d+` single-URL bare-metal Wasm observatory",
             f"| `v{t['version']}` single-URL bare-metal Wasm observatory"),
            (r", `\d+` `Lean v4\.\d+\.\d+` browser closures",
             f", `{n}` `Lean v{lean_ver}` browser closures"),
        ],
        do_write,
        findings,
    )

    # 6. AGENTS.md & TRUST.md
    apply_regex_rules(
        root,
        "AGENTS.md",
        [
            (r"\(`v0\.\d+\.\d+`\)", f"(`v{t['version']}`)"),
            (r"with `\d+` indexed docs", f"with `{docs_n}` indexed docs"),
            (r"`#glossary` with `\d+` terms", f"`#glossary` with `{gloss_n}` terms"),
            (r"with `\d+` proofs \[`\d+` `PhysProof` \+ `\d+` `physproof-system`\]",
             f"with `{n}` proofs [`{pp}` `PhysProof` + `{sys_n}` `physproof-system`]"),
        ],
        do_write,
        findings,
    )
    apply_regex_rules(
        root,
        "TRUST.md",
        [
            (r"\| `docs_indexed` \| `\d+` \|", f"| `docs_indexed` | `{docs_n}` |"),
            (r"\| `glossary_terms` \| `\d+` \|", f"| `glossary_terms` | `{gloss_n}` |"),
        ],
        do_write,
        findings,
    )

    # 7. public/data/lab.json
    lab_raw = read_text(root, "public/data/lab.json")
    lab_doc = json.loads(lab_raw)
    lab_dirty = False
    p = lab_doc.get("proof", {})
    if p.get("decls_checked") != decls:
        p["decls_checked"] = decls
        lab_dirty = True
    if p.get("gz_bytes") != t["hensen_gz_bytes"]:
        p["gz_bytes"] = t["hensen_gz_bytes"]
        lab_dirty = True
    if p.get("raw_bytes") != t["hensen_raw_bytes"]:
        p["raw_bytes"] = t["hensen_raw_bytes"]
        lab_dirty = True
    if t["hensen_zero_axioms"] and p.get("expected_axioms") != []:
        p["expected_axioms"] = []
        p["zero_axioms"] = True
        lab_dirty = True
    if lab_dirty:
        if do_write:
            write_text(root, "public/data/lab.json", json.dumps(lab_doc, indent=2, ensure_ascii=False) + "\n")
            findings.append("FIXED public/data/lab.json")
        else:
            findings.append("DRIFT public/data/lab.json")

    # 8. crates/physproof-tips/src/catalog.rs
    apply_regex_rules(
        root,
        "crates/physproof-tips/src/catalog.rs",
        [
            (r"exposing \d+ strictly read-only JSON-RPC 2\.0 tools", f"exposing {mcp_n} strictly read-only JSON-RPC 2.0 tools"),
            (r"NANODA_LIB \\u\{00B7\} \d+ DECLS", f"NANODA_LIB \\\\u{{00B7}} {decls} DECLS"),
            (r"/proof-hensen2015_e4\.ndjson\.gz \(\d+\.\d+ KB\)", f"/proof-hensen2015_e4.ndjson.gz ({kb} KB)"),
            (r"all \d+ Lean declarations step by step", f"all {decls} Lean declarations step by step"),
            (r"(\d+)/\1 R2 closures scanned", f"{n}/{n} R2 closures scanned"),
            (r"Lab 2 \\u\{00B7\} \d+-Closure Axiom Archaeology", f"Lab 2 \\\\u{{00B7}} {n}-Closure Axiom Archaeology"),
            (r"Audits all \d+ exported R2 nanoda_lib NDJSON closures", f"Audits all {n} exported R2 nanoda_lib NDJSON closures"),
            (r"\b\d+-closure Init axiom archaeology", f"{n}-closure Init axiom archaeology"),
            (r'"\d+-CLOSURE SCAN"', f'"{n}-CLOSURE SCAN"'),
            (r'"\d+ CITATIONS"', f'"{cits} CITATIONS"'),
            (r"mapping \d+ verified DOIs", f"mapping {cits} verified DOIs"),
            (r"Lean 4\.\d+(?:\.\d+)? Proof", f"Lean {lean_ver} Proof"),
            (r"independently by Lean 4\.\d+(?:\.\d+)? and exported", f"independently by Lean {lean_ver} and exported"),
            (r"Lean 4\.\d+(?:\.\d+)? RTL Kernel Proofs", f"Lean {lean_ver} RTL Kernel Proofs"),
            (r"inside Lean 4\.\d+(?:\.\d+)? with zero sorrys", f"inside Lean {lean_ver} with zero sorrys"),
            (r"CI Lean 4\.\d+(?:\.\d+)? \+ Mathlib", f"CI Lean {lean_ver} + Mathlib"),
        ],
        do_write,
        findings,
    )

    # 9. public/data/lab-quest.json
    lq_raw = read_text(root, "public/data/lab-quest.json")
    if re.search(r"928\s+decls|420131|propext only", lq_raw):
        if do_write:
            lq_new = re.sub(
                r"Init-only MicroKernel \(928 decls, propext only, 0 Mathlib, 0 native_decide\)",
                f"Pure CIC_0 MicroKernel ({decls} cone decls, 0 axioms, 0 Mathlib, 0 native_decide)",
                lq_raw,
            )
            lq_new = re.sub(
                r"Hensen 2015 is already kernel-verified in browser Wasm \(928 decls, propext only, 132\.6 ms\)",
                f"Hensen 2015 is already kernel-verified in browser Wasm ({decls} cone decls, pure CIC_0 / 0 axioms, 162.9 ms)",
                lq_new,
            )
            lq_new = lq_new.replace('"gz_bytes": 420131', f'"gz_bytes": {t["hensen_gz_bytes"]}')
            if lq_new != lq_raw:
                write_text(root, "public/data/lab-quest.json", lq_new)
                findings.append("FIXED public/data/lab-quest.json")
        else:
            findings.append("DRIFT public/data/lab-quest.json")

    # 10. public/glossary_data.js
    apply_regex_rules(
        root,
        "public/glossary_data.js",
        [(r"\bLean (v?)4\.\d+\.\d+", rf"Lean \g<1>{lean_ver}")],
        do_write,
        findings,
    )

    if not do_write:
        findings.extend(scan_for_drift(root, t))

    if findings:
        for f in findings:
            print(f)
        return 0 if do_write else 1

    print(
        f"sync_copy_counts OK: v{t['version']} · Lean {lean_ver} · {n} proofs ({pp}+{sys_n}) · "
        f"{docs_n} docs · {preds} predictions · {cits} citations · {mcp_n} tools/{res_n} res"
    )
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify parity without writing (default)")
    mode.add_argument("--write", action="store_true", help="Regenerate counts & auto-sync drifted copy in place")
    ap.add_argument("--root", type=pathlib.Path, default=DEFAULT_ROOT, help="Repository root directory")
    args = ap.parse_args()
    return run(root=args.root.resolve(), do_write=args.write)


if __name__ == "__main__":
    raise SystemExit(main())
