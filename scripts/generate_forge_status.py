#!/usr/bin/env python3
"""Generate zero-PII `public/data/forge-status.json` from `mischa-thisness/physproof-forge`.

Pure Python stdlib (zero third-party dependencies). Inspects TRUST.md ratchets & pins,
pyproject.toml zero-dependency invariant, Gate-0 guard modules, campaign modules,
control/wave2/forge modules, unit test inventory, and docs count.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parent.parent


def _git_head(repo: Path) -> tuple[str, str]:
    try:
        sha = subprocess.check_output(
            ["git", "-C", str(repo), "rev-parse", "HEAD"], text=True, stderr=subprocess.DEVNULL
        ).strip()
        iso = subprocess.check_output(
            ["git", "-C", str(repo), "show", "-s", "--format=%cI", "HEAD"],
            text=True,
            stderr=subprocess.DEVNULL,
        ).strip()
        return sha, iso
    except Exception:
        return "", ""


def _parse_md_table(block: str) -> list[list[str]]:
    rows: list[list[str]] = []
    for line in block.splitlines():
        s = line.strip()
        if not s.startswith("|") or s.startswith("| :---") or s.startswith("|---"):
            continue
        raw_cells = [c.strip() for c in s.strip("|").split("|")]
        cells = [c[1:-1] if (len(c) >= 2 and c.startswith("`") and c.endswith("`") and "`" not in c[1:-1]) else c for c in raw_cells]
        if cells and cells[0] not in ("Ratchet Key", "Pin Key"):
            rows.append(cells)
    return rows


def _extract_block(text: str, marker: str) -> str:
    m = re.search(
        rf"<!--\s*BEGIN\s+{re.escape(marker)}\s*-->(.*?)<!--\s*END\s+{re.escape(marker)}\s*-->",
        text,
        re.S,
    )
    return m.group(1) if m else ""


def _first_docstring_line(py_file: Path) -> str:
    try:
        src = py_file.read_text(encoding="utf-8", errors="replace")
    except Exception:
        return ""
    m = re.search(r'(?:"""|\'\'\')(.*?)(?:"""|\'\'\')', src[:1200], re.S)
    if not m:
        return ""
    for line in m.group(1).splitlines():
        clean = line.strip()
        if clean:
            return clean[:180]
    return ""


def _list_py_modules(repo: Path, subdir: str) -> list[dict[str, Any]]:
    d = repo / subdir
    if not d.is_dir():
        return []
    out: list[dict[str, Any]] = []
    for p in sorted(d.rglob("*.py")):
        if p.name == "__init__.py" or "__pycache__" in p.parts:
            continue
        rel = p.relative_to(repo).as_posix()
        loc = sum(1 for _ in p.read_text(encoding="utf-8", errors="replace").splitlines())
        out.append({
            "path": rel,
            "name": p.stem,
            "loc": loc,
            "summary": _first_docstring_line(p),
        })
    return out


def build_forge_status(forge_dir: Path) -> dict[str, Any]:
    head_sha, commit_iso = _git_head(forge_dir)
    trust_path = forge_dir / "TRUST.md"
    trust_text = trust_path.read_text(encoding="utf-8") if trust_path.is_file() else ""
    trust_sha = hashlib.sha256(trust_text.encode("utf-8")).hexdigest() if trust_text else ""

    ratchets: list[dict[str, str]] = []
    for row in _parse_md_table(_extract_block(trust_text, "TRUST-RATCHETS")):
        if len(row) >= 4:
            ratchets.append({
                "key": row[0],
                "op": row[1],
                "bound": row[2],
                "enforcing_gate": row[3],
            })

    pins: dict[str, str] = {}
    for row in _parse_md_table(_extract_block(trust_text, "TRUST-PINS")):
        if len(row) >= 2:
            pins[row[0]] = row[1]

    pyproject_text = (forge_dir / "pyproject.toml").read_text(encoding="utf-8") if (forge_dir / "pyproject.toml").is_file() else ""
    zero_deps = bool(re.search(r"dependencies\s*=\s*\[\s*\]", pyproject_text))

    # Count guard mutants statically from guards/guard_mutation.py MUTANT_SPECS / MutantSpec definitions
    gm_path = forge_dir / "guards" / "guard_mutation.py"
    gm_text = gm_path.read_text(encoding="utf-8") if gm_path.is_file() else ""
    mutant_specs_count = len(re.findall(r"\bMutantSpec\s*\(", gm_text))
    pinned_mutants = int(pins["guard_mutants_killed"]) if pins.get("guard_mutants_killed", "").isdigit() else mutant_specs_count

    test_files = sorted(p for p in (forge_dir / "tests").glob("test_*.py")) if (forge_dir / "tests").is_dir() else []
    test_cases = 0
    for tf in test_files:
        test_cases += len(re.findall(r"^\s*def\s+test_", tf.read_text(encoding="utf-8", errors="replace"), re.M))

    docs_files = sorted(
        p.relative_to(forge_dir).as_posix()
        for p in (forge_dir / "docs").rglob("*.md")
    ) if (forge_dir / "docs").is_dir() else []

    guards = _list_py_modules(forge_dir, "guards")
    campaigns = _list_py_modules(forge_dir, "campaigns")
    control = _list_py_modules(forge_dir, "control")
    wave2 = _list_py_modules(forge_dir, "wave2")
    forge_core = _list_py_modules(forge_dir, "forge")

    return {
        "schema": "ppl-forge-status-v1",
        "repo": "mischa-thisness/physproof-forge",
        "layer": "Layer 6.5 (Zero-Trust Off-Kernel Synthesis & Gate-0 Anti-Goodhart Guards)",
        "license": "MIT",
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "head_sha": head_sha,
        "head_sha_short": head_sha[:12],
        "head_commit_iso": commit_iso,
        "target_toolchain": "leanprover/lean4:v4.37.0",
        "kernel_authority": 0,
        "autonomous_rsi_default_enabled": False,
        "core_runtime_zero_deps": zero_deps,
        "trust_contract": {
            "schema": "TRUST-SCHEMA-v1",
            "path": "TRUST.md",
            "sha256": trust_sha,
            "ratchets": ratchets,
            "pins": pins,
        },
        "counts": {
            "guard_modules": len(guards),
            "campaign_modules": len(campaigns),
            "control_modules": len(control),
            "wave2_modules": len(wave2),
            "forge_modules": len(forge_core),
            "test_files": len(test_files),
            "test_cases": test_cases,
            "guard_mutants_defined": mutant_specs_count,
            "guard_mutants_killed_pinned": pinned_mutants,
            "docs_count": len(docs_files),
        },
        "guards": guards,
        "campaigns": campaigns,
        "control": control,
        "wave2": wave2,
        "forge_core": forge_core,
        "docs": docs_files,
        "source_proxy_base": "https://physproof.thisness.us/?repo=forge&src=",
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--forge-dir", default=str(ROOT.parent / "physproof-forge"))
    ap.add_argument("--out", default=str(ROOT / "public" / "data" / "forge-status.json"))
    args = ap.parse_args()
    forge_dir = Path(args.forge_dir).resolve()
    if not forge_dir.is_dir():
        raise SystemExit(f"physproof-forge directory not found: {forge_dir}")
    data = build_forge_status(forge_dir)
    out = Path(args.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(
        f"Wrote {out.relative_to(ROOT)}: head={data['head_sha_short']} · "
        f"guards={data['counts']['guard_modules']} · campaigns={data['counts']['campaign_modules']} · "
        f"tests={data['counts']['test_cases']} ({data['counts']['test_files']} files) · "
        f"mutants={data['counts']['guard_mutants_killed_pinned']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
