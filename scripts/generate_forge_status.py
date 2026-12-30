#!/usr/bin/env python3
"""Generate zero-PII `public/data/forge-status.json` from `mischa-thisness/physproof-forge`.

Pure Python stdlib (zero third-party dependencies). No figure is written in this script. Each one is

- counted in the forge's files or by one of the forge's own programs, which also read `PhysProof`, `physproof-system`
  and the milestones of this repository, or
- read out of the report of an earlier run that can't be repeated here. The mark `recorded` next to such figures gives
  the date and the path of the report, and the names of the fields.

If a figure can't be found, the script stops and leaves the present file as it is. A run takes about a minute, most of
it for the forge's mutation suite.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tomllib
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from presync_check import scratch_dir
from sibling_repos import reference_checkout
from status_sources import SourceMissing, proved_mutants, python_constant, read


ROOT = Path(__file__).resolve().parent.parent

BAKEOFF_REPORT = "docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md"
WAVE3_REPORT = "docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md"


def _git(repo: Path, *args: str) -> str:
    return subprocess.run(["git", "-C", str(repo), *args], check=True, capture_output=True, text=True).stdout.strip()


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
    if not m:
        raise SourceMissing(f"TRUST.md has no {marker} block")
    return m.group(1)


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
        raise SourceMissing(f"{repo.name} has no folder {subdir}/")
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


def _report(repo: Path, *command: str | Path, file: Path | None = None, **env: str) -> dict[str, Any]:
    """Run a program of a sibling repository and return its JSON report, which it prints or writes to `file`.

    A program whose check fails reports that too, so only a missing report is an error."""
    run = subprocess.run(
        [sys.executable, *map(str, command)],
        cwd=repo,
        env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1", **env},
        stdout=subprocess.PIPE,
        text=True,
    )
    try:
        return json.loads(read(file) if file else run.stdout)
    except (SourceMissing, json.JSONDecodeError):
        name = {"-m": command[1], "-c": "the scanner"}.get(str(command[0]), command[0])
        raise SourceMissing(f"{name} in {repo.name} gave no report (exit code {run.returncode})") from None


def _recorded(forge: Path, report: str, **patterns: str) -> dict[str, Any]:
    """Figures of an earlier run, found in its report with one pattern each, and the mark that says when it ran."""
    text = read(forge / report)
    figures: dict[str, Any] = {}
    for name, pattern in patterns.items():
        # `1,506.71 MiB` stands for 1506.71, and `2 / 12` for 2/12.
        found = {re.sub(r"`|(?<=\d),(?=\d{3})", "", value).replace(" / ", "/") for value in re.findall(pattern, text, re.M)}
        if len(found) != 1:
            raise SourceMissing(f"{Path(report).name} gives {len(found)} different values for {name}: {sorted(found)}")
        value = found.pop()
        try:
            figures[name] = json.loads(value)
        except json.JSONDecodeError:
            figures[name] = value
    return {**figures, "recorded": {"date": Path(report).name[:10], "receipt": report, "fields": list(figures)}}


# The report of the program only names a sample. Its scanner names them all.
OPEN_WORK = """import json, sys
from pathlib import Path
from campaigns.axiom_burndown_sim import scan_real_corpus_frontier
found = scan_real_corpus_frontier(Path(sys.argv[1]))["obligations"]
print(json.dumps([{"kind": o.kind, "module": o.module, "name": o.decl_name} for o in found]))"""


def _score(label: str, split: str) -> str:
    """The pattern for the stock Lean result in one row of the bake-off table."""
    return rf"^\| \*\*{re.escape(label)}\*\* \| `{split}` \|[^|]*\| (?:\*\*)?`(\d+ / \d+)`"


def _guard_mutants(forge: Path, tmp: Path) -> dict[str, Any]:
    """Weaken each guard of the forge in turn, and count how often its tests notice."""
    out = tmp / "guard-mutants.json"
    workers = max(1, (os.cpu_count() or 1) // 2)
    report = _report(forge, "-m", "guards.guard_mutation", "--workers", str(workers), "--json", out, file=out, TMPDIR=str(tmp))
    if not report["baseline_ok"]:
        raise SourceMissing("the mutation suite did not start, because the forge's own tests fail")
    return report


def _sim_memory(forge: Path, system: Path, physproof: Path, tmp: Path) -> dict[str, Any]:
    """The self-improvement memory of the forge, for the amber card in `#engine`."""
    audit = _report(
        forge, "-m", "forge.audit_distiller",
        "--chronicle", ROOT / "chronicle" / "milestones.json", "--sim-ledger", tmp / "audit-ledger.json",
    )
    frontier = _report(forge, "-m", "campaigns.axiom_burndown_sim", "--physproof-dir", physproof)
    open_work = _report(forge, "-c", OPEN_WORK, physproof)
    if len(open_work) != frontier["total_frontier_count"]:
        raise SourceMissing(f"the forge names {len(open_work)} open statements but counts {frontier['total_frontier_count']}")
    canary = _report(forge, "-m", "campaigns.crsi_sim_bakeoff", "--alpha-blindness-check")
    seed = tmp / "seed.json"
    _report(system, "os/scripts/rv64_cegis_superopt.py", "--backend", "python", "--sim-ledger", seed, file=seed)
    kernels = _report(forge, "-m", "campaigns.pqc_superopt_swarm", "--system-sim-ledger", seed)
    bridge = _report(forge, "-m", "forge.sim_bridge", "--system-sim", seed)["bundle"]

    transfer = kernels["system_sim_transfer"]
    churn = transfer["repair_churn_gate"]
    # The transfer program has fields for these mutants as well, but fills in the numbers that it requires.
    rtl = json.loads(read(ROOT / "public" / "data" / "soc.json"))["mutant_kill_feed"]
    proved = sum(proved_mutants(system).values())

    ledger, policy = forge / "forge" / "sim_ledger.py", forge / "guards" / "model_policy.py"
    return {
        "forge_sim_schema": python_constant(ledger, "SCHEMA_FORGE_SIM"),
        "system_sim_schema": transfer["schema"],
        "source_commits": {name: _git(repo, "rev-parse", "HEAD") for name, repo in [
            ("physproof-forge", forge), ("physproof-system", system), ("PhysProof", physproof),
        ]},
        "kernel_authority": python_constant(ledger, "KERNEL_AUTHORITY"),
        "model_floor": "Gemini Neon",
        "default_model": python_constant(policy, "DEFAULT_PHYSPROOF_MODEL"),
        "helium_exception": f"corpus_module_swarm (>= {python_constant(policy, 'MIN_CORPUS_SWARM_MODULES')} modules)",
        "sub_neon_open_weights_disabled": python_constant(forge / "forge" / "prover_swarm.py", "SUB_NEON_OPEN_WEIGHTS_DISABLED"),
        "rule9_prune_ready": "rule9_prune" in python_constant(ledger, "ALLOWED_ATTEMPT_MODES"),
        "latest_bakeoff": _recorded(
            forge,
            BAKEOFF_REPORT,
            compute_pool=r"^\| \*\*Compute Pool & Teardown\*\* \| Colab `(\w+)`",
            evolve_baseline=_score("Baseline R0 (Naive)", "X_evolve"),
            evolve_rule9_pruned=_score("Round 4 Rule-9 Pruned", "X_evolve"),
            heldout_baseline=_score("Blind Baseline R0 (One-Shot)", "X_heldout"),
            heldout_rule9_pruned=_score("Blind Round-4 Rule-9 Pruned", "X_heldout"),
            heldout_delta=r"a \*\*`(\+\d+)` \([^)]*\) blind generalization gain\*\*",
            rule9_probe_reduction_pct=r"^\| \*\*Round 4 Rule-9 Pruned\*\* .*\(`-([\d.]+)%`\)",
            slean_median_ms=r"`([\d.]+) ms` median",
            slean_peak_rss_mib=r"`([\d.,]+) MiB` peak RSS",
            stock_lean_false_greens=r"\(`(\d+)` `slean`→stock false greens\)",
            cu_consumed=r"\*\*`([\d.]+) CU`\*\*",
            sim_ledger_sha256=r"^\| \*\*`sim_ledger_sha256`.* \| `([0-9a-f]{64})`",
            trust_tier=r"^\| \*\*Receipt Schema\*\* .*`trust_tier = (\w+)`",
        ),
        "cross_isa_transfer": {
            "source_isa": transfer["source_isa"],
            "target_isas": transfer["target_isas"],
            "verified_kernels_total": sum(kernel["verified"] for kernel in kernels["kernels"]),
            "transfer_verified_kernels": transfer["transfer_verified_kernels"],
            "repair_churn_ratio": churn["repair_churn_ratio"],
            "repair_churn_cap": churn["max_repair_churn_ratio"],
            "mutant_retention": f"{rtl['killed_count'] + proved}/{rtl['total_count'] + proved}",
            "pqc_mutants_killed": f"{transfer['pqc_mutants_killed']}/{transfer['pqc_mutants_total']}",
            "transferred_ledger_sha256": transfer["transferred_ledger_sha256"],
            **_recorded(forge, BAKEOFF_REPORT, wasm_bytes_delta=r"^\| \*\*Wasm / ROM Binary Delta\*\* \| \*\*`\+(\d+) B`"),
        },
        "wave3_upgrades": {
            # The two Colab runs of this wave together: the report doesn't say what a single part of it cost.
            **_recorded(forge, WAVE3_REPORT, cu_consumed=r"^- \*\*Live Compute Spend:\*\* \*\*`([\d.]+) CU`\*\* combined"),
            "audit_distiller": {
                "schema": audit["schema"],
                "distilled_count": audit["distilled_count"],
                "covered_count": audit["covered_by_interlock_count"],
                "open_gap_count": audit["open_gap_count"],
            },
            "frontier_burndown": {
                "schema": frontier["schema"],
                "protected_permanent_count": frontier["protected_permanent_count"],
                "excluded_protected_sorry_hits": frontier["excluded_protected_sorry_hits"],
                "open_sorry_count": frontier["open_sorry_count"],
                "live_axiom_count": frontier["live_axiom_count"],
                "total_frontier_count": frontier["total_frontier_count"],
                "evolve_count": frontier["stratified_split"]["evolve_count"],
                "held_out_count": frontier["stratified_split"]["held_out_count"],
                "open": open_work,
            },
            "sim_bridge": {
                "schema": bridge["schema"],
                "system_to_forge_skeletons": bridge["skeleton_count"],
                **_recorded(forge, WAVE3_REPORT, forge_to_system_skeletons=r"\*\*`(\d+)` `ForgeSIM → SystemSIM`\*\*"),
            },
            "alpha_blindness_canary": {
                "schema": canary["schema"],
                "structural_parity": f"{canary['structural_parity_count']}/{canary['held_out_checked']}",
                **_recorded(
                    forge,
                    WAVE3_REPORT,
                    live_alpha_solved=r"confirmed \*\*`(\d+ / \d+` \(`\d+/\d+` `CIC_0` \+ `\d+/\d+` standard\))",
                ),
            },
            "nanoda_fastpath": {
                "schema": python_constant(forge / "forge" / "nanoda_fastpath.py", "SCHEMA_NANODA_FASTPATH"),
                **_recorded(
                    forge,
                    WAVE3_REPORT,
                    decl=r"^- \*\*Declaration:\*\* `(\w+)`",
                    decls_checked=r"`decls_checked = (\d+)` in",
                    gz_bytes=r"raw / `([\d,]+) B` gzipped",
                    wasm_elapsed_ms=r"`decls_checked = \d+` in `([\d.]+) ms`",
                    axioms=r"^  - .*`axioms = (\[.*?\])`",
                    verify_ready=r"^- .*`verify_ready = (\w+)`",
                    kernel_statement_and_type_cone_sha256=r"`kernel_statement_and_type_cone_sha256`: `([0-9a-f]{64})`",
                ),
            },
        },
    }


def build_forge_status(forge: Path, system: Path, physproof: Path, tmp: Path) -> dict[str, Any]:
    trust_text = read(forge / "TRUST.md")
    ratchets: list[dict[str, str]] = []
    for row in _parse_md_table(_extract_block(trust_text, "TRUST-RATCHETS")):
        if len(row) >= 4:
            ratchets.append({
                "key": row[0],
                "op": row[1],
                "bound": row[2],
                "enforcing_gate": row[3],
            })
    if not ratchets:
        raise SourceMissing("the TRUST-RATCHETS block of TRUST.md has no readable row")

    pins: dict[str, str] = {}
    for row in _parse_md_table(_extract_block(trust_text, "TRUST-PINS")):
        if len(row) >= 2:
            pins[row[0]] = row[1]
    if not pins:
        raise SourceMissing("the TRUST-PINS block of TRUST.md has no readable row")

    test_files = sorted((forge / "tests").glob("test_*.py"))
    test_cases = sum(len(re.findall(r"^\s*def\s+test_", read(path), re.M)) for path in test_files)
    docs_files = sorted(p.relative_to(forge).as_posix() for p in (forge / "docs").rglob("*.md"))

    guards = _list_py_modules(forge, "guards")
    campaigns = _list_py_modules(forge, "campaigns")
    control = _list_py_modules(forge, "control")
    wave2 = _list_py_modules(forge, "wave2")
    forge_core = _list_py_modules(forge, "forge")

    sim_memory = _sim_memory(forge, system, physproof, tmp)
    mutants = _guard_mutants(forge, tmp)
    head_sha = _git(forge, "rev-parse", "HEAD")
    return {
        "schema": "ppl-forge-status-v1",
        "repo": "mischa-thisness/physproof-forge",
        "layer": "Layer 6.5 (Zero-Trust Off-Kernel Synthesis & Gate-0 Anti-Goodhart Guards)",
        "license": "MIT",
        "generated_at_utc": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "head_sha": head_sha,
        "head_sha_short": head_sha[:12],
        "head_commit_iso": _git(forge, "show", "-s", "--format=%cI", "HEAD"),
        "target_toolchain": f"leanprover/lean4:v{python_constant(forge / 'forge' / 'slean_repl_prober.py', 'DEFAULT_LEAN_VERSION')}",
        "kernel_authority": sim_memory["kernel_authority"],
        "autonomous_rsi_default_enabled": python_constant(
            forge / "campaigns" / "nightly_orchestrator.py", "AUTONOMOUS_RSI_DEFAULT_ENABLED"
        ),
        "core_runtime_zero_deps": tomllib.loads(read(forge / "pyproject.toml"))["project"]["dependencies"] == [],
        "trust_contract": {
            "schema": "TRUST-SCHEMA-v1",
            "path": "TRUST.md",
            "sha256": hashlib.sha256(trust_text.encode("utf-8")).hexdigest(),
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
            "guard_mutants_defined": mutants["total"],
            "docs_count": len(docs_files),
        },
        "sim_memory": {**sim_memory, "guard_mutants_killed": mutants["killed"]},
        "guards": guards,
        "campaigns": campaigns,
        "control": control,
        "wave2": wave2,
        "forge_core": forge_core,
        "docs": docs_files,
        "source_proxy_base": "https://physproof.thisness.us/?repo=forge&src=",
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ("physproof-forge", "physproof-system", "PhysProof"):
        option = name.removeprefix("physproof-").lower()
        ap.add_argument(f"--{option}-dir", type=Path, default=ROOT.parent / name, help=f"checkout of {name}")
    ap.add_argument("--out", type=Path, default=ROOT / "public" / "data" / "forge-status.json")
    args = ap.parse_args()

    repos = []
    for repo in (args.forge_dir, args.system_dir, args.physproof_dir):
        if not repo.is_dir():
            raise SystemExit(f"No checkout at {repo}")
        checkout, note = reference_checkout(repo.resolve())
        if note:
            print(note)
        repos.append(checkout)

    tmp = scratch_dir("physproof-forge-status-")
    try:
        data = build_forge_status(*repos, tmp)
    except SourceMissing as err:
        raise SystemExit(f"{args.out.name} was not written: {err}") from None
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    args.out.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    counts = data["counts"]
    print(
        f"Wrote {args.out.name}: head={data['head_sha_short']} · guards={counts['guard_modules']} · "
        f"campaigns={counts['campaign_modules']} · tests={counts['test_cases']} ({counts['test_files']} files) · "
        f"mutants={data['sim_memory']['guard_mutants_killed']}/{counts['guard_mutants_defined']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
