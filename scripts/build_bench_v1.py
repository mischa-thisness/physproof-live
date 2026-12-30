#!/usr/bin/env python3
"""Write `public/data/bench-v1.json` from the receipts of the third benchmark round in physproof-forge.

The third round comes from the receipts, number by number. The first two rounds have no receipt with their full tables,
so their entries in `wave_history` are taken over from the present file. What the benchmark says about an account
(remaining quota, names of other sessions) is left out."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
RECEIPT = "docs/research/2026-12-28_physproof_bench_wave3_receipt.json"
REPORT = "docs/research/2026-12-28_physproof_bench_wave3_and_strict_ood_forgesim_receipt.md"
STRICT = "docs/research/2026-12-28_strict_ood_forgesim_bakeoff_receipt.json"
WAVE = "exp4-wave3-2026-12-28"
ROUND = re.compile(
    r"^\| \*\*Round (\d)\*\* \| [^|]+ \| \**`(\d+)/(\d+)`\** \| \**`(\d+)/(\d+)`\** \| \**`(\d+)/(\d+)`\** \| `[\d.]+ s` \| `([\d.]+) CU`", re.M
)


def rounds_of(report: str) -> list[dict[str, Any]]:
    rows = [
        {
            "round": int(n), "solved": int(a), "total": int(b), "cic0_solved": int(c), "cic0_total": int(d),
            "standard_solved": int(e), "standard_total": int(f), "cu_consumed": float(cu),
        }
        for n, a, b, c, d, e, f, cu in ROUND.findall(report)
    ]
    if [row["round"] for row in rows] != [1, 2, 3] or any(r["cic0_solved"] + r["standard_solved"] != r["solved"] for r in rows):
        raise SystemExit(f"{REPORT}: the table of the three rounds has changed")
    return rows


def episode_of(loop: dict[str, Any]) -> dict[str, Any]:
    verdict = loop["promoted_verdict"] or {}
    return {
        "decl_name": loop["decl_name"],
        "outcome": loop["outcome"],
        "promoted": loop["promoted"],
        "execution_mode": loop["execution_mode"],
        "rounds_executed": loop["rounds_executed"],
        "patience": loop["saturation_state"]["metrics"]["patience"],
        "gate_checks": verdict.get("gate_checks", {}),
        "first_unjustified_step": loop["round_history"][-1]["first_unjustified_step"],
    }


def strict_of(strict: dict[str, Any]) -> dict[str, Any]:
    seen, unseen = strict["evolve_progression"], strict["blind_heldout_one_shot"]

    def arm(run: dict[str, Any]) -> dict[str, int]:
        return {"solved": run["passed_count"], "total": run["total_targets"], "probes": run["total_probes"]}

    if not unseen["ood_evolve_to_heldout_transfer"]["genuinely_blind_ood"]:
        raise SystemExit(f"{STRICT}: the test on unseen targets was not blind")
    return {
        "date": strict["generated_utc"][:10],
        "receipt": STRICT,
        "evolve": {"before": arm(seen["baseline_r0"]), "after": arm(seen["round4_rule9_pruned"])},
        "held_out": {"before": arm(unseen["baseline_r0"]), "after": arm(unseen["round4_rule9_pruned"])},
    }


def build(forge: Path, present: dict[str, Any]) -> dict[str, Any]:
    receipt = json.loads((forge / RECEIPT).read_text("utf-8"))
    report = (forge / REPORT).read_text("utf-8")
    strict = json.loads((forge / STRICT).read_text("utf-8"))
    bench = dict(receipt["bench_v1_report"])
    bench.pop("claude_quota_gate", None)
    bench["wave_id"] = WAVE
    bench["colab_verification"] = {k: v for k, v in bench["colab_verification"].items() if k != "pre_existing_sessions_preserved"}
    bench["corpus_surface"] = {k: v for k, v in bench["corpus_surface"].items() if v.get("scanned", True)}

    rounds = rounds_of(report)
    leader = bench["leaderboard"][0]
    if rounds[-1]["solved"] != leader["targets_passed"]:
        raise SystemExit("the last round and the table of results give different totals")
    earlier = [wave for wave in present["wave_history"] if wave["wave_id"] != WAVE]
    if [wave["wave_id"][:10] for wave in earlier] != ["exp4-wave1", "exp4-wave2"]:
        raise SystemExit("the present bench-v1.json lacks the first two rounds")
    # The second round kept its table of tasks outside wave_history, where the newest round stands.
    if present["wave_id"].startswith("exp4-wave2") and "duel_matrix" not in earlier[1]:
        earlier[1] = {**earlier[1], "duel_matrix": present["duel_matrix"]}
    controls, split = bench["planted_anti_goodhart_controls"], bench["corpus_surface"]["forgesim_split"]
    newest = {
        "wave_id": WAVE,
        "label": "Wave 3 · three rounds with error messages (20 targets)",
        "date": bench["generated_at_utc"][:10],
        "run_mode": bench["run_mode"],
        "targets_total": leader["targets_total"],
        "anchor_total": leader["anchor_total"],
        "frontier_total": leader["frontier_total"],
        "evolve_count": leader["evolve_total"],
        "heldout_count": leader["heldout_total"],
        "cic0_total": leader["cic0_total"],
        "traps_killed": controls["traps_killed"],
        "traps_total": controls["total_traps"],
        "false_greens": controls["false_greens"],
        "cu_consumed": round(sum(row["cu_consumed"] for row in rounds), 5),
        "leaderboard": bench["leaderboard"],
    }
    if split["heldout_firewall_enforced"] is not True:
        raise SystemExit("the held-out split was not sealed")
    # Which run each older summary belongs to, because both stand next to the newest results.
    older = {"wave_id": "exp4-wave2-2026-12-23"}
    return {
        **bench,
        "receipts": [RECEIPT, REPORT, STRICT],
        "rounds": rounds,
        "per_target_summary": receipt["per_target_summary"],
        "false_green_probes": receipt["false_green_probes"],
        "engine_loop": [episode_of(receipt[key]) for key in ("engine_loop_promoted_episode", "engine_loop_p8_saturation_episode")],
        "strict_ood": strict_of(strict),
        "disclosure": receipt["audit_and_ablation_disclosure"],
        "frontier_tier_meta": {**older, **present["frontier_tier_meta"]},
        "ablation_summary": {**older, **present["ablation_summary"]},
        "wave_history": [*earlier, newest],
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--forge-dir", type=Path, default=ROOT.parent / "physproof-forge")
    parser.add_argument("--out", type=Path, default=ROOT / "public" / "data" / "bench-v1.json")
    parser.add_argument("--check", action="store_true", help="write nothing, and fail if the file would change")
    args = parser.parse_args()
    before = args.out.read_text("utf-8")
    text = json.dumps(build(args.forge_dir, json.loads(before)), ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if text != before:
            print(f"{args.out.name} is not what the receipts give", file=sys.stderr)
        return int(text != before)
    args.out.write_text(text, "utf-8")
    print(f"wrote {args.out.name}: {len(text):,} characters")
    return 0


if __name__ == "__main__":
    sys.exit(main())
