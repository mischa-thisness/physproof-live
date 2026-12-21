#!/usr/bin/env python3
"""
Auto-sync & verify live copy, counter, and tooltip parity across physproof-live.

Canonical sources of truth:
  - public/data/proofs.json  -> total nanoda_lib proof closure count & hensen2015_e4 size/axioms
  - public/data/lab.json     -> hensen2015_e4 decls_checked (synced with proofs.json)
  - src/agent_interop.ts     -> MCP_TOOLS read-only tool count
  - package.json             -> release version

Usage:
  python scripts/sync_copy_counts.py --check   # exit 1 on any drift (run by npm test / verify)
  python scripts/sync_copy_counts.py --write   # auto-sync drifted counters & metadata in place
"""

from __future__ import annotations

import argparse
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


def read_text(rel: str) -> str:
    return (ROOT / rel).read_text(encoding="utf-8")


def write_text(rel: str, content: str) -> None:
    (ROOT / rel).write_text(content, encoding="utf-8", newline="\n")


def load_truth() -> dict:
    pkg = json.loads(read_text("package.json"))
    proofs = json.loads(read_text("public/data/proofs.json"))
    lab = json.loads(read_text("public/data/lab.json"))
    agent_ts = read_text("src/agent_interop.ts")

    proof_list = proofs.get("proofs", [])
    hensen = next((p for p in proof_list if p.get("key") == "hensen2015_e4"), None)
    if hensen is None:
        raise RuntimeError("public/data/proofs.json missing hensen2015_e4")

    # Count MCP tools and static resources in src/agent_interop.ts
    m_block = re.search(r"export const MCP_TOOLS\b.*?=\s*\[(.*?)\n\](?:\s+as\s+const)?;", agent_ts, re.S)
    if not m_block:
        raise RuntimeError("src/agent_interop.ts missing MCP_TOOLS declaration")
    mcp_tool_count = len(re.findall(r"^\s*name:\s*'physproof_[a-z0-9_]+',", m_block.group(1), re.M))

    m_res = re.search(r"export const MCP_RESOURCES\b.*?=\s*\[(.*?)\n\](?:\s+as\s+const)?;", agent_ts, re.S)
    if not m_res:
        raise RuntimeError("src/agent_interop.ts missing MCP_RESOURCES declaration")
    mcp_resource_count = len(re.findall(r"\buri:\s*'physproof://[^']+'", m_res.group(1)))
    if mcp_resource_count < 1:
        raise RuntimeError("src/agent_interop.ts MCP_RESOURCES regex matched 0 resources")

    # Extract cone decls from proofs.json summary if present, fallback to lab.json
    m_decls = re.search(r"(\d+)\s+cone decls", str(hensen.get("summary", "")))
    hensen_decls = int(m_decls.group(1)) if m_decls else int(lab["proof"]["decls_checked"])

    return {
        "version": str(pkg["version"]),
        "proof_count": len(proof_list),
        "mcp_tool_count": mcp_tool_count,
        "mcp_resource_count": mcp_resource_count,
        "hensen_gz_bytes": int(hensen["gz_bytes"]),
        "hensen_raw_bytes": int(hensen["raw_bytes"]),
        "hensen_kb": f"{int(hensen['gz_bytes']) / 1024:.1f}",
        "hensen_decls": hensen_decls,
        "hensen_zero_axioms": bool(hensen.get("zero_axioms")),
    }


def apply_regex_rules(rel: str, rules: list[tuple[str, str]], do_write: bool, findings: list[str]) -> None:
    orig = read_text(rel)
    updated = orig
    for pat, repl in rules:
        updated = re.sub(pat, repl, updated)
    if updated != orig:
        if do_write:
            write_text(rel, updated)
            findings.append(f"FIXED {rel}")
        else:
            findings.append(f"DRIFT {rel}")


def run(do_write: bool) -> int:
    t = load_truth()
    n = t["proof_count"]
    mcp_n = t["mcp_tool_count"]
    mcp_r = t["mcp_resource_count"]
    decls = t["hensen_decls"]
    kb = t["hensen_kb"]
    findings: list[str] = []

    # 1. server.json (proof count + version)
    apply_regex_rules(
        "server.json",
        [
            (r'"version":\s*"[^"]+"', f'"version": "{t["version"]}"'),
            (r"\b\d+ nanoda_lib kernel proofs\b", f"{n} nanoda_lib kernel proofs"),
        ],
        do_write,
        findings,
    )

    # 2. public/index.html (proof count + MCP tool/resource count + clean favicon)
    apply_regex_rules(
        "public/index.html",
        [
            (r"\b\d+ in-browser nanoda_lib Lean 4 proofs\b", f"{n} in-browser nanoda_lib Lean 4 proofs"),
            (r"\b\d+ nanoda_lib Kernel Proof Closures\b", f"{n} nanoda_lib Kernel Proof Closures"),
            (r"\b\d+ nanoda_lib Kernel Proofs\b", f"{n} nanoda_lib Kernel Proofs"),
            (r"Remote MCP Server \(\d+ read-only tools\)", f"Remote MCP Server ({mcp_n} read-only tools)"),
            (r"Remote MCP Server \(\d+ tools, \d+ resources\)", f"Remote MCP Server ({mcp_n} tools, {mcp_r} resources)"),
            (r"\b\d+ TOOLS · \d+ RESOURCES\b", f"{mcp_n} TOOLS · {mcp_r} RESOURCES"),
            (r"mcp\.physproof\.thisness\.us · \d+ tools · \d+ res", f"mcp.physproof.thisness.us · {mcp_n} tools · {mcp_r} res"),
            (r"/favicon\.svg\?v=[^\"]+", "/favicon.svg"),
        ],
        do_write,
        findings,
    )

    # 2b. public/glossary_data.js (DEFAULT_GLOSSARY_METRICS parity)
    apply_regex_rules(
        "public/glossary_data.js",
        [
            (r"proofs_total:\s*'\d+'", f"proofs_total: '{n}'"),
            (r"mcp_tools:\s*'\d+'", f"mcp_tools: '{mcp_n}'"),
            (r"mcp_resources:\s*'\d+'", f"mcp_resources: '{mcp_r}'"),
        ],
        do_write,
        findings,
    )

    # 3. public/data/lab.json (hensen2015_e4 proof metadata parity)
    lab_raw = read_text("public/data/lab.json")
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
            write_text("public/data/lab.json", json.dumps(lab_doc, indent=2, ensure_ascii=False) + "\n")
            findings.append("FIXED public/data/lab.json")
        else:
            findings.append("DRIFT public/data/lab.json")

    # 4. crates/physproof-tips/src/catalog.rs (proof counts, MCP tool/resource counts, hensen decls/size)
    apply_regex_rules(
        "crates/physproof-tips/src/catalog.rs",
        [
            (r"exposing \d+ strictly read-only JSON-RPC 2\.0 tools", f"exposing {mcp_n} strictly read-only JSON-RPC 2.0 tools"),
            (r"read-only Remote MCP server \(\d+ tools, \d+ resources\)", f"read-only Remote MCP server ({mcp_n} tools, {mcp_r} resources)"),
            (r"Streamable HTTP MCP server \(\d+ read-only tools, \d+ resources\)", f"Streamable HTTP MCP server ({mcp_n} read-only tools, {mcp_r} resources)"),
            (r"exposing \d+ read-only Remote MCP tools, \d+ resources", f"exposing {mcp_n} read-only Remote MCP tools, {mcp_r} resources"),
            (r"Advertises \d+ strictly read-only Streamable HTTP MCP tools and \d+ live resources", f"Advertises {mcp_n} strictly read-only Streamable HTTP MCP tools and {mcp_r} live resources"),
            (r"NANODA_LIB \\u\{00B7\} \d+ DECLS", f"NANODA_LIB \\\\u{{00B7}} {decls} DECLS"),
            (r"/proof-hensen2015_e4\.ndjson\.gz \(\d+\.\d+ KB\)", f"/proof-hensen2015_e4.ndjson.gz ({kb} KB)"),
            (r"all \d+ Lean declarations step by step", f"all {decls} Lean declarations step by step"),
            (r"(\d+)/\1 R2 closures scanned", f"{n}/{n} R2 closures scanned"),
            (r"Lab 2 \\u\{00B7\} \d+-Closure Axiom Archaeology", f"Lab 2 \\\\u{{00B7}} {n}-Closure Axiom Archaeology"),
            (r"Audits all \d+ exported R2 nanoda_lib NDJSON closures", f"Audits all {n} exported R2 nanoda_lib NDJSON closures"),
            (r"\b\d+-closure Init axiom archaeology", f"{n}-closure Init axiom archaeology"),
            (r'"\d+-CLOSURE SCAN"', f'"{n}-CLOSURE SCAN"'),
        ],
        do_write,
        findings,
    )

    # 5. public/data/lab-quest.json (ensure hensen2015_e4 has no stale 928 / 420131 / propext only)
    lq_raw = read_text("public/data/lab-quest.json")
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
                write_text("public/data/lab-quest.json", lq_new)
                findings.append("FIXED public/data/lab-quest.json")
        else:
            findings.append("DRIFT public/data/lab-quest.json")

    if findings:
        for f in findings:
            print(f)
        return 0 if do_write else 1

    print(
        f"sync_copy_counts OK: v{t['version']} · {n} proofs · {mcp_n} MCP tools · {mcp_r} resources · hensen2015_e4 ({kb} KB gz, {decls} decls)"
    )
    return 0


def main() -> int:
    ap = argparse.ArgumentParser()
    mode = ap.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Verify parity without writing (default)")
    mode.add_argument("--write", action="store_true", help="Auto-sync drifted copy/counters in place")
    args = ap.parse_args()
    return run(do_write=args.write)


if __name__ == "__main__":
    raise SystemExit(main())
