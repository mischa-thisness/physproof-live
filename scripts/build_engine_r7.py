#!/usr/bin/env python3
"""Build public/data/engine-r7.json from audited Round 7 funnel and paired-benchmark JSONs.

Stdlib-only (>= 3.10). Fail-closed: verifies exact event partitions, hidden-control separation,
exact two-sided McNemar p-values, zero unmapped events, and zero kernel authority.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_FUNNEL = (
    ROOT.parent
    / "physproof-forge"
    / "docs"
    / "research"
    / "2026-12-31_engine3_round7_funnel.json"
)
DEFAULT_PAIRED = (
    ROOT.parent
    / "physproof-forge"
    / "docs"
    / "research"
    / "2026-12-31_engine1_benchmark40_raw_output.json"
)
DEFAULT_OUT = ROOT / "public" / "data" / "engine-r7.json"

EXAMPLE_ORDER = (
    "drafted",
    "stopped_by_machine",
    "sent_back_by_critic",
    "pin_changed",
    "sent_back_by_blind_reader",
    "proved_and_passed",
)
Q_KEYS = ("Q1", "Q2", "Q3", "Q4", "Q5", "Q6", "Q7")
DIFF_KEYS = ("easy", "medium", "hard", "frontier")


def exact_mcnemar_two_sided(b: int, c: int) -> float:
    """Exact two-sided binomial McNemar p-value for discordant counts (b, c)."""
    if b < 0 or c < 0:
        raise ValueError(f"Discordant counts must be non-negative: b={b}, c={c}")
    n = b + c
    if n == 0:
        return 1.0
    k = min(b, c)
    tail = sum(math.comb(n, i) for i in range(k + 1)) / (2**n)
    return min(1.0, 2.0 * tail)


def _require_int(obj: dict[str, Any], key: str) -> int:
    val = obj.get(key)
    if isinstance(val, bool) or not isinstance(val, int):
        raise ValueError(f"Expected int for {key!r}, got {val!r}")
    return val


def _require_num(obj: dict[str, Any], key: str) -> float:
    val = obj.get(key)
    if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(val):
        raise ValueError(f"Expected finite number for {key!r}, got {val!r}")
    return float(val)


def _require_str(obj: dict[str, Any], key: str) -> str:
    val = obj.get(key)
    if not isinstance(val, str) or not val.strip():
        raise ValueError(f"Expected non-empty str for {key!r}, got {val!r}")
    return val.strip()


def build_payload(funnel_path: Path, paired_path: Path) -> dict[str, Any]:
    funnel_raw = funnel_path.read_bytes()
    paired_raw = paired_path.read_bytes()
    funnel_sha = hashlib.sha256(funnel_raw).hexdigest()
    paired_sha = hashlib.sha256(paired_raw).hexdigest()

    fdoc = json.loads(funnel_raw.decode("utf-8"))
    pdoc = json.loads(paired_raw.decode("utf-8"))

    if fdoc.get("kernel_authority") != 0 or pdoc.get("kernel_authority") != 0:
        raise ValueError("Source JSONs must declare kernel_authority == 0")
    if fdoc.get("epistemic_label") != "computed_not_proved":
        raise ValueError("Funnel JSON must declare epistemic_label == 'computed_not_proved'")
    if fdoc.get("controls_counted_apart") is not True:
        raise ValueError("Funnel JSON must keep hidden controls counted apart")

    totals = fdoc["totals"]
    total_events = _require_int(totals, "total_events")
    project_events = _require_int(totals, "project_events")
    control_events = _require_int(totals, "control_events")
    unmapped_events = _require_int(fdoc, "unmapped_events")
    if project_events + control_events != total_events:
        raise ValueError(
            f"Event partition mismatch: {project_events} + {control_events} != {total_events}"
        )
    if unmapped_events != 0:
        raise ValueError(f"Expected 0 unmapped events, got {unmapped_events}")

    rf = fdoc["refute_funnel"]
    ctrl = fdoc["controls"]
    if ctrl.get("counted_apart") is not True:
        raise ValueError("controls.counted_apart must be True")
    if _require_int(ctrl, "total_control_events") != control_events:
        raise ValueError("controls.total_control_events disagrees with totals.control_events")

    cbq = fdoc["critic_by_question"]
    q_tags = {q: _require_int(cbq, q) for q in Q_KEYS}

    pe = fdoc["plain_examples"]
    examples = []
    for key in EXAMPLE_ORDER:
        item = pe[key]
        entry: dict[str, Any] = {
            "key": key,
            "count": _require_int(item, "count"),
            "status": _require_str(item, "status"),
            "title": _require_str(item, "title"),
            "plain_text": _require_str(item, "plain_text"),
        }
        if key == "proved_and_passed":
            entry["proved_count"] = _require_int(item, "proved_count")
        examples.append(entry)

    refute_funnel = {
        "total_events": total_events,
        "project_events": project_events,
        "control_events": control_events,
        "controls_counted_apart": True,
        "unmapped_events": unmapped_events,
        "drafted": _require_int(rf, "drafted"),
        "stopped_by_machine": _require_int(rf, "stopped_by_machine"),
        "sent_back_by_critic": _require_int(rf, "sent_back_by_critic"),
        "pin_changed": _require_int(rf, "pin_changed"),
        "sent_back_by_blind_reader": _require_int(rf, "sent_back_by_blind_reader"),
        "proved": _require_int(rf, "proved"),
        "passed": _require_int(rf, "passed"),
        "controls_passed": _require_int(ctrl, "logged_cumulative_controls_passed"),
        "controls_total": _require_int(ctrl, "logged_cumulative_controls_total"),
        "q_tags": q_tags,
        "examples": examples,
        "accounting_note": (
            "Counts are event-log rows (computed, not proved); hidden controls are counted apart "
            "from project events."
        ),
    }

    # Paired unseen-goal benchmark extraction and verification
    n_goals = _require_int(pdoc, "n_paired")
    max_rounds = _require_int(pdoc, "max_rounds")
    aborted_runs = _require_int(pdoc["aborted_run_disclosure"], "total_aborted_attempts")
    isolation_violations = _require_int(pdoc["isolation_audit"], "total_isolation_violations")

    b_arm = pdoc["baseline"]
    e_arm = pdoc["engine"]
    if _require_int(b_arm, "total_goals") != n_goals or _require_int(e_arm, "total_goals") != n_goals:
        raise ValueError("Arm goal totals disagree with n_paired")

    b_wall_ms = _require_num(b_arm, "total_wall_time_ms")
    e_wall_ms = _require_num(e_arm, "total_wall_time_ms")
    if b_wall_ms <= 0:
        raise ValueError("Baseline wall time must be positive")

    fc = pdoc["final_contingency"]
    rc = pdoc["cold_r1_contingency"]
    outcome = pdoc["outcome"]

    def _paired_counts(cont: dict[str, Any], mc: dict[str, Any], label: str) -> dict[str, Any]:
        both = len(cont["both_solved"])
        eng_only = len(cont["engine_only"])
        base_only = len(cont["baseline_only"])
        neither = len(cont["neither_solved"])
        if both + eng_only + base_only + neither != n_goals:
            raise ValueError(f"{label} contingency does not partition {n_goals} goals")
        if _require_int(mc, "b_engine_loop_only") != eng_only or _require_int(mc, "c_single_worker_only") != base_only:
            raise ValueError(f"{label} McNemar discordant counts disagree with contingency lists")
        p_calc = exact_mcnemar_two_sided(eng_only, base_only)
        p_doc = _require_num(mc, "p_value_two_sided")
        if abs(p_calc - p_doc) > 1e-12:
            raise ValueError(f"{label} McNemar p mismatch: computed {p_calc}, file {p_doc}")
        return {
            "both": both,
            "engine_only": eng_only,
            "baseline_only": base_only,
            "neither": neither,
            "mcnemar_p": p_calc,
        }

    paired_final = _paired_counts(fc, outcome["final_mcnemar"], "final")
    paired_r1 = _paired_counts(rc, outcome["cold_r1_mcnemar"], "cold_r1")

    by_tier_b = b_arm.get("by_tier", {})
    by_tier_e = e_arm.get("by_tier", {})
    standard_goals = int(by_tier_b.get("standard", {}).get("total", 0))
    zero_axiom_goals = int(by_tier_b.get("zero_axiom", {}).get("total", 0))
    if standard_goals + zero_axiom_goals != n_goals:
        raise ValueError("Tier breakdown does not partition n_goals")
    if int(by_tier_e.get("standard", {}).get("total", 0)) != standard_goals:
        raise ValueError("Engine tier breakdown disagrees with baseline")

    by_difficulty = {}
    for dk in DIFF_KEYS:
        bd = b_arm["by_difficulty"][dk]
        ed = e_arm["by_difficulty"][dk]
        tot = _require_int(bd, "total")
        if _require_int(ed, "total") != tot:
            raise ValueError(f"Difficulty {dk!r} total mismatch")
        by_difficulty[dk] = {
            "total": tot,
            "baseline_solved": _require_int(bd, "solved"),
            "frozen_solved": _require_int(ed, "solved"),
        }

    b_tokens = _require_int(b_arm, "total_tokens")
    e_tokens = _require_int(e_arm, "total_tokens")
    token_ratio = round(e_tokens / b_tokens, 4)
    doc_token_ratio = _require_num(pdoc["efficiency"], "token_ratio_engine_over_baseline")
    if abs(token_ratio - doc_token_ratio) > 1e-4:
        raise ValueError(f"Token ratio mismatch: {token_ratio} vs {doc_token_ratio}")
    wall_ratio = round(e_wall_ms / b_wall_ms, 3)

    prove_paired = {
        "n_goals": n_goals,
        "max_rounds": max_rounds,
        "alpha": _require_num(outcome["final_mcnemar"], "alpha"),
        "aborted_runs": aborted_runs,
        "isolation_violations": isolation_violations,
        "baseline": {
            "final_solved": _require_int(b_arm, "solved_count"),
            "cold_r1": _require_int(b_arm, "cold_r1_count"),
            "attempts": _require_int(b_arm, "total_attempts"),
            "total_tokens": b_tokens,
            "lean_wall_s": round(b_wall_ms / 1000.0, 2),
        },
        "frozen": {
            "final_solved": _require_int(e_arm, "solved_count"),
            "cold_r1": _require_int(e_arm, "cold_r1_count"),
            "attempts": _require_int(e_arm, "total_attempts"),
            "total_tokens": e_tokens,
            "lean_wall_s": round(e_wall_ms / 1000.0, 2),
        },
        "paired_final": paired_final,
        "paired_r1": paired_r1,
        "verdict": _require_str(outcome, "verdict_code"),
        "token_ratio": token_ratio,
        "wall_ratio": wall_ratio,
        "zero_axiom_goals": zero_axiom_goals,
        "standard_goals": standard_goals,
        "by_difficulty": by_difficulty,
    }

    return {
        "schema": "physproof-engine-r7/v1",
        "round": "round7",
        "kernel_authority": 0,
        "epistemic_label": "computed_not_proved",
        "sources": {
            "funnel_sha256": funnel_sha,
            "paired_sha256": paired_sha,
            "funnel_log_sha256": _require_str(fdoc, "source_log_sha256"),
            "paired_split_sha256": _require_str(pdoc, "heldout_split_sha256"),
            "paired_manifest_sha256": _require_str(pdoc, "manifest_sha256"),
        },
        "refute_funnel": refute_funnel,
        "prove_paired": prove_paired,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--funnel", type=Path, default=DEFAULT_FUNNEL, help="Path to Round 7 funnel JSON")
    parser.add_argument("--paired", type=Path, default=DEFAULT_PAIRED, help="Path to paired benchmark JSON")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="Output path for engine-r7.json")
    args = parser.parse_args(argv)

    payload = build_payload(args.funnel, args.paired)
    encoded = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(encoded, encoding="utf-8")
    print(f"Wrote {args.out.name} ({len(encoded.encode('utf-8'))} B)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
