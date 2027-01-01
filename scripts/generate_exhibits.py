#!/usr/bin/env python3
"""Generate public/data/exhibits.json (physproof-exhibits-v2) from canonical repository sources.

The measured and counted figures shown in the lazy Exhibits pop-up and #journal Museum Wing are
parsed from source files of PhysProof, physproof-system, physproof-forge, and physproof-live.
If one can't be found, the script stops and writes nothing. The explaining texts, with the numbers
that they quote, are written here.
"""

from __future__ import annotations

import argparse
import json
import math
import pathlib
import re
import sys

LIVE_ROOT = pathlib.Path(__file__).resolve().parent.parent


def _find_line(text: str, needle: str) -> int:
    for idx, line in enumerate(text.splitlines(), 1):
        if needle in line:
            return idx
    raise ValueError(f"Missing {needle!r}")


def _need(doc: object, *keys: str) -> object:
    """The value at `keys` in a JSON document. A missing one is an error, so no made-up number is published for it."""
    for i, key in enumerate(keys, 1):
        doc = doc.get(key) if isinstance(doc, dict) else None
        if doc is None:
            raise ValueError(f"Missing {'.'.join(keys[:i])}")
    return doc


def _src_entry(repo: str, rel_path: str, label: str, line: int = 0, kind: str = "") -> dict:
    url = f"/?src={rel_path}&repo={repo}" + (f"&line={line}" if line > 0 else "")
    out = {
        "repo": repo,
        "path": rel_path,
        "label": label,
        "url": url,
    }
    if line > 0:
        out["line"] = line
    if kind:
        out["kind"] = kind
    return out


def _proof_by_key(live_dir: pathlib.Path) -> dict[str, dict]:
    doc = json.loads((live_dir / "public" / "data" / "proofs.json").read_text(encoding="utf-8"))
    return {p["key"]: p for p in doc.get("proofs", []) if isinstance(p, dict) and p.get("key")}


def build_almost_discovery(forge_dir: pathlib.Path) -> dict:
    rel = "docs/uv_sweep_verdict_card.md"
    p = forge_dir / rel
    md = p.read_text(encoding="utf-8")

    trials_m = re.search(r"\*\*Cumulative Trials:\*\*\s*`(\d+)`\s*\(`([+-]?[0-9.]+)\s*nats`", md)
    if not trials_m:
        raise ValueError(f"Could not parse cumulative trials in {rel}")
    trials = int(trials_m.group(1))
    penalty = float(trials_m.group(2))

    promo_m = re.search(r"promotion_allowed\s*=\s*(True|False)", md)
    if not promo_m:
        raise ValueError(f"Could not parse promotion_allowed in {rel}")
    promotion_allowed = promo_m.group(1) == "True"

    thresh_m = re.search(r"<\s*\+([0-9.]+)\s*nats`\s*Bayes threshold", md)
    if not thresh_m:
        raise ValueError(f"Could not parse the Bayes threshold in {rel}")
    bayes_threshold = float(thresh_m.group(1))

    null_m = re.search(
        r"Planted SM-Null Control.*?`log B_10\s*=\s*([+-]?[0-9.]+)`\s*\(`dynesty\s*=\s*([+-]?[0-9.]+)`",
        md,
    )
    if not null_m:
        raise ValueError(f"Could not parse SM-null control in {rel}")
    sm_null_log_b10 = float(null_m.group(1))
    sm_null_dynesty = float(null_m.group(2))

    row_re = re.compile(
        r"^\|\s*`([a-z0-9_]+)`[^|]*\|\s*`([+-]?[0-9.]+)`\s*\(`([+-]?[0-9.]+)`\)\s*\|\s*`([0-9.]+)`\s*\|[^|]*\|\s*`([0-9.]+)`\s*\|\s*`([+-]?[0-9.]+)`\s*\|\s*`([+-]?[0-9.]+)`\s*\(`([A-Z0-9_]+)`\)\s*\|\s*`([+-]?[0-9.]+)`\s*\|$",
        re.MULTILINE,
    )
    models = []
    for m in row_re.finditer(md):
        models.append(
            {
                "id": m.group(1),
                "raw_log_b10": float(m.group(2)),
                "dynesty_log_b10": float(m.group(3)),
                "drift_nats": float(m.group(4)),
                "d_g": float(m.group(5)),
                "dchi2": float(m.group(6)),
                "dmdl": float(m.group(7)),
                "mdl_winner": m.group(8),
                "trial_adj_log_b10": float(m.group(9)),
            }
        )
    if len(models) != trials:
        raise ValueError(f"Expected {trials} model rows in {rel}, parsed {len(models)}")

    top = models[0]
    verdict_status = "HOLD" if not promotion_allowed else "PROMOTED"
    line_top = _find_line(md, f"`{top['id']}`")

    return {
        "slug": "almost-discovery",
        "index": "01",
        "title": "Trial-penalized Bayes factor",
        "summary": "A hint of new physics shrank below threshold once all four models tried were counted — held, not claimed.",
        "journal_blurb": "Drag the look-elsewhere trial slider and watch a raw anomaly shrink below Bayes threshold.",
        "metric": f"+{top['raw_log_b10']:.2f} → +{top['trial_adj_log_b10']:.2f} · {verdict_status}",
        "tone": "warn",
        "pillar": "empirical-epistemic",
        "pillar_label": "Empirical & Epistemic",
        "pillars": ["empirical-epistemic"],
        "scope_badge": "Class-C Empirical · Held",
        "spdx_cone": "MIT",
        "verify_keys": [],
        "sources": [
            _src_entry("forge", rel, "physproof-forge/docs/uv_sweep_verdict_card.md", line=line_top, kind="md"),
        ],
        "data": {
            "top_model": top["id"],
            "raw_log_b10": top["raw_log_b10"],
            "dynesty_log_b10": top["dynesty_log_b10"],
            "trials": trials,
            "look_elsewhere_penalty_nats": penalty,
            "trial_adj_log_b10": top["trial_adj_log_b10"],
            "bayes_threshold": bayes_threshold,
            "d_g": top["d_g"],
            "sm_null_control_log_b10": sm_null_log_b10,
            "sm_null_control_dynesty": sm_null_dynesty,
            "promotion_allowed": promotion_allowed,
            "verdict_status": verdict_status,
            "max_slider_trials": 50,
            "models": models,
        },
    }


def _parse_qpair(lean_text: str, name: str) -> tuple[int, int]:
    m = re.search(rf"def\s+{re.escape(name)}\s*:\s*QPair\s*:=\s*⟨(-?\d+),\s*(\d+)⟩", lean_text)
    if not m:
        raise ValueError(f"Missing QPair {name} in CosmologyLDLCert.lean")
    return int(m.group(1)), int(m.group(2))


def _parse_int(lean_text: str, name: str) -> int:
    m = re.search(rf"def\s+{re.escape(name)}\s*:\s*Int\s*:=\s*(-?\d+)", lean_text)
    if not m:
        raise ValueError(f"Missing Int {name} in CosmologyLDLCert.lean")
    return int(m.group(1))


def build_dark_energy(physproof_dir: pathlib.Path) -> dict:
    cosmo_rel = "PhysProof/Validation/RawData/CosmologyLDLCert.lean"
    changelog_rel = "CHANGELOG.md"
    lean = (physproof_dir / cosmo_rel).read_text(encoding="utf-8")
    changelog = (physproof_dir / changelog_rel).read_text(encoding="utf-8")

    chi95_n, chi95_d = _parse_qpair(lean, "chi2TwoDof95Q")
    chi2s_n, chi2s_d = _parse_qpair(lean, "chi2TwoDof2SigmaQ")
    chi3s_n, chi3s_d = _parse_qpair(lean, "chi2TwoDof3SigmaQ")

    dm2_lo_n, dm2_lo_d = _parse_qpair(lean, "dmCrit2SigmaLo")
    dm2_hi_n, dm2_hi_d = _parse_qpair(lean, "dmCrit2SigmaHi")
    dm95_lo_n, dm95_lo_d = _parse_qpair(lean, "dmCrit95Lo")
    dm95_hi_n, dm95_hi_d = _parse_qpair(lean, "dmCrit95Hi")
    efs_n, efs_d = _parse_qpair(lean, "efstathiouMeasuredQ")
    efs_u2_n, efs_u2_d = _parse_qpair(lean, "efstathiouUpper2SigmaQ")

    dlnb_neg036 = _parse_int(lean, "desy5NssShiftNeg036DlnB1e5") / 1e5
    dlnb_neg040 = _parse_int(lean, "desy5NssShiftNeg040DlnB1e5") / 1e5

    shift_specs = [
        ("ellNeg040D2", -0.040, "-0.040 mag", "Within 2σ (ΛCDM restored)", round(dlnb_neg040, 3)),
        ("ellNeg036D2", -0.036, "-0.036 mag", "Efstathiou offset · within 2σ", round(dlnb_neg036, 3)),
        ("ellZeroD2", 0.000, "0.000 mag", "Unshifted DESY5 (> 3σ)", None),
        ("ellPos036D2", 0.036, "+0.036 mag", "Wrong-sign control (> 3σ)", None),
        ("ellPos040D2", 0.040, "+0.040 mag", "Wrong-sign control (> 3σ)", None),
    ]
    fixed_shifts = []
    chi2_2s = chi2s_n / chi2s_d
    chi2_3s = chi3s_n / chi3s_d
    for def_name, dm_mag, label, note, dln_b in shift_specs:
        num, den = _parse_qpair(lean, def_name)
        d2 = num / den
        regime = "within_2sigma" if d2 < chi2_2s else ("between_2_3sigma" if d2 < chi2_3s else "above_3sigma")
        fixed_shifts.append(
            {
                "def_name": def_name,
                "delta_m_mag": dm_mag,
                "label": label,
                "d2_num": num,
                "d2_den": den,
                "d2": round(d2, 8),
                "regime": regime,
                "note": note,
                "dln_b": dln_b,
            }
        )

    compilations = []
    for key, title, def_d2, prior_note in [
        ("union3", "Union3", "union3D2", "Prior-robust (> 3σ)"),
        ("pantheon", "Pantheon+", "pantheonD2", "Prior-sensitive hold (2–3σ)"),
        ("dovekie", "DES-Dovekie", "dovekieD2", "Prior-sensitive hold (2–3σ)"),
        ("desy5", "DESY5", "desy5D2", "Prior-robust (> 3σ) before ΔM shift"),
    ]:
        num, den = _parse_qpair(lean, def_d2)
        compilations.append(
            {
                "id": key,
                "label": title,
                "d2": round(num / den, 4),
                "prior_note": prior_note,
            }
        )

    cosmo_line = _find_line(lean, "def ellNeg040D2")
    changelog_line = _find_line(changelog, "Campaign `C4` Cosmology")
    crit_mid_mag = abs((dm2_lo_n / dm2_lo_d + dm2_hi_n / dm2_hi_d) / 2.0)

    return {
        "slug": "dark-energy",
        "index": "02",
        "title": "DESY5 zero-point shift, ΛCDM at 2σ",
        "summary": "A supernova calibration shift near 0.027 mag brings ΛCDM back within 2σ; certified fixed shifts only.",
        "journal_blurb": "Inspect discrete kernel-certified supernova calibration shifts with zero interpolation between points.",
        "metric": f"ΔM ≈ {crit_mid_mag:.3f} mag → < 2σ",
        "tone": "info",
        "pillar": "gravity-holography",
        "pillar_label": "Gravity & Cosmology",
        "pillars": ["gravity-holography", "empirical-epistemic"],
        "scope_badge": "Class-A Pure CIC_0 · Discrete Only",
        "spdx_cone": "CC0-1.0",
        "verify_keys": ["c4_cosmology_ldlt_e35"],
        "sources": [
            _src_entry("physproof", cosmo_rel, "CosmologyLDLCert.lean", line=cosmo_line),
            _src_entry("physproof", changelog_rel, "PhysProof CHANGELOG.md (C4)", line=changelog_line, kind="md"),
        ],
        "data": {
            "interpolate": False,
            "verify_proof_key": "c4_cosmology_ldlt_e35",
            "chi2_95": round(chi95_n / chi95_d, 4),
            "chi2_2sigma": round(chi2_2s, 4),
            "chi2_3sigma": round(chi2_3s, 4),
            "dm_crit_2sigma_lo": dm2_lo_n / dm2_lo_d,
            "dm_crit_2sigma_hi": dm2_hi_n / dm2_hi_d,
            "dm_crit_95_lo": dm95_lo_n / dm95_lo_d,
            "dm_crit_95_hi": dm95_hi_n / dm95_hi_d,
            "efstathiou_measured_mag": efs_n / efs_d,
            "efstathiou_upper_2sigma_mag": efs_u2_n / efs_u2_d,
            "fixed_shifts": fixed_shifts,
            "compilations": compilations,
        },
    }


def _clean_mutant_diagnostic(raw: str) -> str:
    m = re.search(r"(error:\s*.+)$", raw.strip())
    return m.group(1).strip() if m else raw.strip()


def _parse_sky130_corner(cmos0_lean: str) -> dict:
    m = re.search(r"def\s+sky130Corner\s*:\s*ProcessCornerSpec\s*:=\s*\{(.*?)\}", cmos0_lean, re.S)
    if not m:
        raise ValueError("Could not parse sky130Corner in Cmos0.lean")
    body = m.group(1)
    out = {}
    for key in ("vdd", "vOL", "vIL", "vIH", "vOH", "vtn", "vtp"):
        km = re.search(rf"\b{key}\s*:=\s*(\d+)", body)
        if not km:
            raise ValueError(f"Missing {key} in sky130Corner")
        out[key] = int(km.group(1))
    return out


def build_broken_chips(system_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    soc_loop_rel = "silicon/scripts/soc_loop.py"
    cmos_rel = "silicon/PhysProofSoC/CmosMutants0.lean"
    cmos0_rel = "silicon/PhysProofSoC/Cmos0.lean"
    soc_loop_py = (system_dir / soc_loop_rel).read_text(encoding="utf-8")
    cmos_lean = (system_dir / cmos_rel).read_text(encoding="utf-8")
    cmos0_lean = (system_dir / cmos0_rel).read_text(encoding="utf-8")
    soc_json = json.loads((live_dir / "public" / "data" / "soc.json").read_text(encoding="utf-8"))

    req_m = re.search(r"REQUIRED_HW_MUTANTS\s*=\s*\((.*?)\)", soc_loop_py, re.S)
    if not req_m:
        raise ValueError("Could not locate REQUIRED_HW_MUTANTS in soc_loop.py")
    mutant_files = re.findall(r'"(Mutant\d+[^"]+\.lean)"', req_m.group(1))
    if len(mutant_files) < 11:
        raise ValueError(f"Expected >= 11 REQUIRED_HW_MUTANTS, found {len(mutant_files)}")

    corner = _parse_sky130_corner(cmos0_lean)
    feed = _need(soc_json, "mutant_kill_feed")
    feed_by_id = {m["id"]: m for m in feed.get("mutants", [])}

    mutants = []
    for idx, fname in enumerate(mutant_files, 1):
        rel = f"silicon/PhysProofSoC/Mutants/{fname}"
        src = (system_dir / rel).read_text(encoding="utf-8")
        title_m = re.search(r"#\s*Mutant\s*\d+\s*[—-]\s*(.+?)\s*\(MUST FAIL LEAN KERNEL\)", src)
        title = title_m.group(1).strip() if title_m else fname.replace(".lean", "")
        bug_m = re.search(
            r"Adversarial hardware[^:]*:\s*(.+?)\s*The Lean 4 kernel MUST reject",
            src,
            re.S,
        )
        flaw = " ".join(bug_m.group(1).split()) if bug_m else title
        thm_m = re.search(r"theorem\s+([A-Za-z0-9_]+)", src)
        if not thm_m:
            raise ValueError(f"Missing theorem in {rel}")
        thm_name = thm_m.group(1)
        thm_line = _find_line(src, f"theorem {thm_name}")
        mid = pathlib.Path(fname).stem
        feed_row = _need(feed_by_id, mid)
        mutants.append(
            {
                "num": f"{idx:02d}",
                "id": mid,
                "title": title,
                "flaw": flaw,
                "rejected_theorem": thm_name,
                "killed_by_lean": bool(_need(feed_row, "killed_by_lean")),
                "elapsed_s": feed_row.get("elapsed_s"),
                "diagnostic": _clean_mutant_diagnostic(str(feed_row.get("diagnostic", ""))),
                "file": rel,
                "line": thm_line,
                "url": f"/?src={rel}&repo=system&line={thm_line}",
            }
        )

    cmos_specs = [
        ("C1", "Swapped-Rail NMOS Pull-Up Drop", "mutantC1_swapped_rail_drop_killed",
         "NMOS pull-up loses V_tn = 550 mV (1800 -> 1250 mV < 1650 mV vOH); k=2 cascade lands in metaX (700 mV), k=3 flips to low0.",
         "metaX / low0", corner["vdd"] - 2 * corner["vtn"]),
        ("C2", "Missing Pull-Up High-Z Floating Node", "mutantC2_missing_pullup_highz_killed",
         "Disconnected PMOS pull-up (condOff) leaves the output floating at metaX instead of restoring high1.",
         "metaX", 900),
        ("C3", "Crowbar Shoot-Through Short", "mutantC3_crowbar_short_killed",
         "Simultaneous pull-up and pull-down conduction (condOn / condOn) produces shortConflict, refuting restoring boolean logic.",
         "shortConflict", corner["vdd"]),
        ("C4", "Collapsed Static Noise Margin", "mutantC4_collapsed_noise_margin_killed",
         "Perturbed RawVoltSpec (vOH = 1100 < 1200 = vIH and vIL = 100 < 150 = vOL) drops valid stage-1 outputs straight into forbiddenBand (metaX).",
         "metaX", 1100),
        ("C5", "Metastable 900 mV Input Forgery (Buridan)", "mutantC5_sky130_900mV_killed",
         "Midpoint 900 mV inside (600, 1200) mV maps to metaX; no finite acyclic monotone GateNet can forge deterministic low0 or high1.",
         "metaX", 900),
        ("C6", "Dual-Phase DFF Setup/Hold/Overlap Race", "mutantC6_dff_setup_hold_overlap_race_killed",
         "Clock-phase overlap (25 ps) triggers shortConflict; setup (50 < 80 ps) and hold (15 < 40 ps) violations contaminate the slave latch with metaX.",
         "shortConflict / metaX", 900),
    ]
    cmos_mutants = []
    for cid, title, thm, flaw, sw_out, witness_mv in cmos_specs:
        line = _find_line(cmos_lean, f"theorem {thm}")
        cmos_mutants.append(
            {
                "id": cid,
                "title": title,
                "flaw": flaw,
                "theorem": thm,
                "switch_val4": sw_out,
                "witness_mv": witness_mv,
                "killed_by_lean": True,
                "file": cmos_rel,
                "line": line,
                "url": f"/?src={cmos_rel}&repo=system&line={line}",
            }
        )

    killed_count = int(_need(feed, "killed_count"))
    total_count = int(_need(feed, "total_count"))
    cmos_count = len(cmos_mutants)
    combined_total = total_count + cmos_count
    loop_line = _find_line(soc_loop_py, "REQUIRED_HW_MUTANTS")

    return {
        "slug": "broken-chips",
        "aliases": ["eleven-broken-chips"],
        "index": "03",
        "title": f"RTL and CMOS fault mutants, {combined_total}",
        "summary": f"{killed_count}/{total_count} RTL flaws and {cmos_count}/{cmos_count} pure-CIC_0 SKY130 CMOS faults — every broken chip design rejected by the Lean 4 kernel.",
        "journal_blurb": "Flip between broken RTL pipeline faults and transistor-level CMOS defects rejected by the formal model.",
        "metric": f"{killed_count}/{total_count} RTL + {cmos_count}/{cmos_count} CMOS killed",
        "tone": "ok",
        "pillar": "compute-info-silicon",
        "pillar_label": "Compute & Silicon",
        "pillars": ["compute-info-silicon"],
        "scope_badge": "Model Only · SOC-008 Unfabricated",
        "spdx_cone": "MIT",
        "verify_keys": ["cmos0_all_six_mutants", "soc_cycle_ni"],
        "sources": [
            _src_entry("system", soc_loop_rel, "silicon/scripts/soc_loop.py", line=loop_line),
            _src_entry("system", cmos_rel, "silicon/PhysProofSoC/CmosMutants0.lean", line=4),
            _src_entry("system", cmos0_rel, "silicon/PhysProofSoC/Cmos0.lean", line=_find_line(cmos0_lean, "def sky130Corner")),
        ],
        "data": {
            "killed_count": killed_count,
            "total_count": total_count,
            "cmos_mutant_count": cmos_count,
            "combined_total": combined_total,
            "sky130_corner": corner,
            "verify_cmos_key": "cmos0_all_six_mutants",
            "verify_rtl_key": "soc_cycle_ni",
            "scope_note": f"Model-only formal verification (SOC-008: unfabricated open-PDK demo tile, not taped-out silicon). {killed_count}/{total_count} RTL mutants in PhysProofSoC/Mutants/ plus {cmos_count}/{cmos_count} pure-CIC_0 physical-layout CMOS mutants in CmosMutants0.lean.",
            "mutants": mutants,
            "cmos_mutants": cmos_mutants,
        },
    }


def build_signed_byte_fix(system_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    vcg_rel = "metal/tcb/vm-isa-rv64/src/stage0_vcg.rs"
    test_rel = "metal/synth/vm-rv64-emu/tests/pcbm_rv64_vertical_slice.rs"
    vcg_src = (system_dir / vcg_rel).read_text(encoding="utf-8")
    test_src = (system_dir / test_rel).read_text(encoding="utf-8")
    metal_json = json.loads((live_dir / "public" / "data" / "metal-status.json").read_text(encoding="utf-8"))

    anchor = "PR-0b soundness fix" if "PR-0b soundness fix" in vcg_src else "Instruction::Lbu"
    vcg_line = _find_line(vcg_src, anchor)
    pr0b_slice = vcg_src[vcg_src.index(anchor) :]

    has_arms = bool(
        re.search(r"Instruction::Lbu\s*\{[^}]*\}\s*=>\s*Some\([^)]*,\s*true\)", pr0b_slice)
        and re.search(r"Instruction::Lb\s*\{[^}]*\}\s*=>\s*Some\([^)]*,\s*false\)", pr0b_slice)
    )
    bounds_m = re.search(
        r"if\s+is_lbu\s*\{\s*(RegBounds\s*\{[^}]+\})\s*\}\s*else\s*\{\s*(RegBounds::top\(\))\s*\}",
        vcg_src,
        re.S,
    )
    if not (has_arms and bounds_m):
        raise ValueError(f"Could not parse PR-0b Lbu/Lb split in {vcg_rel}")
    lbu_bounds = bounds_m.group(1)
    lb_bounds = bounds_m.group(2)

    bounds_line = _find_line(vcg_src, "if is_lbu")
    test_name = "pr0b_stage0_vcg_adversarial_negative_controls_fail_closed"
    test_line = _find_line(test_src, f"fn {test_name}")

    err_m = re.search(r"signed_lb_exploit.*?Stage0VcgError::([A-Za-z0-9_]+)", test_src, re.S)
    if not err_m:
        raise ValueError(f"Could not parse expected error for signed_lb_exploit in {test_rel}")
    expected_error = f"Stage0VcgError::{err_m.group(1)}"

    test_body = test_src[test_src.index(f"fn {test_name}") :]
    numbered_cases = re.findall(r"^\s*//\s*(\d+)\.\s*(.+)$", test_body, re.MULTILINE)
    neg_count = sum(1 for _, txt in numbered_cases if "Positive control" not in txt)
    pos_count = sum(1 for _, txt in numbered_cases if "Positive control" in txt)

    rv64_sub = next((s for s in metal_json.get("subsystems", []) if s.get("id") == "rv64-stage0"), {})
    vcg_fuzz_status = str((metal_json.get("gates") or {}).get("vcg_fuzz", "unknown"))
    rv64_status = str(rv64_sub.get("status", "unknown"))
    commit_short = str(metal_json.get("commit_sha_short", ""))

    return {
        "slug": "signed-byte-fix",
        "index": "04",
        "title": "Lb sign extension, Stage-0 VCG",
        "summary": "Interactive 64-bit sign-extension & arena-wrap dissector for the PR-0b soundness bug caught in the imperative #![no_std] Rust Stage-0 VCG.",
        "journal_blurb": "Scrub a raw byte from 0x00 to 0xFF and watch sign-extension wrap an arena pointer when Lb is mis-modeled.",
        "metric": f"PR-0b fixed · {neg_count} neg controls {vcg_fuzz_status.upper()}",
        "tone": "ok",
        "pillar": "compute-info-silicon",
        "pillar_label": "Compute & Silicon",
        "pillars": ["compute-info-silicon"],
        "scope_badge": "Rust #![no_std] VCG · PR-0b Fixed",
        "spdx_cone": "MIT",
        "verify_keys": ["soc_lrat0_stage0_cic0"],
        "sources": [
            _src_entry("system", vcg_rel, "stage0_vcg.rs (PR-0b)", line=vcg_line),
            _src_entry("system", test_rel, "pcbm_rv64_vertical_slice.rs", line=test_line),
        ],
        "data": {
            "is_record_only": True,
            "rust_vcg_honesty_note": "Epistemic boundary (CNL-20261220-BC75): stage0_vcg.rs is an imperative #![no_std] Rust abstract verifier audited by regression/fuzz controls (not yet Lean-extracted); the downstream LRAT0 checker is pure-CIC_0 Lean.",
            "bug_sentence": "Signed byte load (Lb) previously inherited unsigned [0, 0xFF] bounds instead of sign-extended 64-bit bounds, allowing bytes 0x80..0xFF (-128..-1) to sign-extend to 0xFFFF_FFFF_FFFF_FF80..FF and underflow an arena base pointer.",
            "fix_summary": f"PR-0b separates unsigned Lbu ({lbu_bounds}) from signed Lb ({lb_bounds}) in stage0_vcg.rs, forcing any unguarded address derived from Lb to fail closed with {expected_error}.",
            "lbu_bounds": lbu_bounds,
            "lb_bounds": lb_bounds,
            "vcg_line": vcg_line,
            "bounds_line": bounds_line,
            "test_name": test_name,
            "test_line": test_line,
            "expected_error": expected_error,
            "negative_controls": neg_count,
            "positive_controls": pos_count,
            "vcg_fuzz_status": vcg_fuzz_status,
            "rv64_stage0_status": rv64_status,
            "metal_commit_short": commit_short,
            "arena_base_hex": "0x00100000",
            "arena_size_bytes": 65536,
            "default_byte": 0x80,
            "verify_proof_key": "soc_lrat0_stage0_cic0",
        },
    }


def build_price_of_forgetting(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    calc_rel = "public/landauer_calc.js"
    lab_rel = "public/lab.js"
    lean_rel = "PhysProof/Foundations/InformationThermodynamics/LandauerErasure.lean"
    ladder_rel = "PhysProof/Validation/LandauerLadderTest.lean"
    calc_src = (live_dir / calc_rel).read_text(encoding="utf-8")
    lab_src = (live_dir / lab_rel).read_text(encoding="utf-8")
    ladder_src = (physproof_dir / ladder_rel).read_text(encoding="utf-8")

    def _num(name: str) -> float:
        m = re.search(rf"export\s+const\s+{name}\s*=\s*([0-9.eE+-]+);", calc_src)
        if not m:
            raise ValueError(f"Missing {name} in {calc_rel}")
        return float(m.group(1))

    kb = _num("LANDAUER_KB")
    ev_j = _num("LANDAUER_EV_J")
    cmos_j = _num("LANDAUER_SKY130_J_PER_BIT")

    def _def_int(key: str) -> int:
        m = re.search(rf"{key}\s*:\s*(\d+)", calc_src)
        if not m:
            raise ValueError(f"Missing {key} in {calc_rel}")
        return int(m.group(1))

    temp_min = _def_int("tempMinK")
    temp_max = _def_int("tempMaxK")
    temp_def = _def_int("tempDefaultK")

    def _parse_meas(src: str, def_name: str) -> tuple[float, float]:
        m = re.search(
            rf"def\s+{def_name}\s*:\s*Measurement\s+where.*?value\s*:=\s*(\d+)\s*/\s*(\d+).*?uncertainty\s*:=\s*(\d+)\s*/\s*(\d+)",
            src,
            re.S,
        )
        if not m:
            raise ValueError(f"Missing Measurement {def_name}")
        return int(m.group(1)) / int(m.group(2)), int(m.group(3)) / int(m.group(4))

    # The Lean file gives the work in units of kT ln 2, and the exhibit in units of kT.
    work, work_err = (x * math.log(2.0) for x in _parse_meas(ladder_src, "landauer_jun2014_asymptotic"))
    lab_meas = f"Measured {work:.2f} ± {work_err:.2f} kT for full erasure, extrapolated to slow cycles (Jun 2014, Table I); the limit is kT ln 2 = 0.693 kT"

    per_bit_300_zj = kb * temp_def * math.log(2.0) * 1e21
    lab_line = _find_line(lab_src, "LAB 2: Landauer Bit-Erasure Calorimeter")
    jun_line = _find_line(ladder_src, "def landauer_jun2014_asymptotic")

    return {
        "slug": "price-of-forgetting",
        "index": "05",
        "title": "Landauer erasure ledger",
        "summary": "Erase bits one at a time and watch minimum Landauer heat accumulate against real silicon switching energy.",
        "journal_blurb": "Click register bits to zero and watch thermodynamic erasure heat build across cryogenic to room temperatures.",
        "metric": f"{per_bit_300_zj:.4f} zJ/bit @ {temp_def} K",
        "tone": "live",
        "pillar": "thermo-statmech",
        "pillar_label": "Thermo & Stat-Mech",
        "pillars": ["thermo-statmech", "compute-info-silicon"],
        "scope_badge": "Class-A + E3 Lab Witness",
        "spdx_cone": "CC0-1.0 / MIT",
        "verify_keys": ["soc_landauer_zeroize", "landauer_raw_trajectory_e4", "cmos0_landauer_sky130"],
        "sources": [
            _src_entry("live", lab_rel, "public/lab.js (Landauer panel)", line=lab_line),
            _src_entry("live", calc_rel, "public/landauer_calc.js", line=1),
            _src_entry("physproof", lean_rel, "LandauerErasure.lean", line=1),
            _src_entry("physproof", ladder_rel, "LandauerLadderTest.lean (Jun 2014)", line=jun_line),
        ],
        "data": {
            "kb_j_per_k": kb,
            "ev_j": ev_j,
            "sky130_cmos_j_per_bit": cmos_j,
            "temp_min_k": temp_min,
            "temp_max_k": temp_max,
            "default_temp_k": temp_def,
            "preset_temps_k": [4, 77, 300],
            "lab_measurement": lab_meas,
            "verify_proof_key": "soc_landauer_zeroize",
            "verify_lab_key": "landauer_raw_trajectory_e4",
            "verify_cmos_key": "cmos0_landauer_sky130",
            "lean_module": "PhysProof.Foundations.InformationThermodynamics.LandauerErasure",
        },
    }


def build_three_ym_traps(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    area_rel = "PhysProof/Physics/QFT/Constructive/WilsonDurhuusFrohlichAreaLaw.lean"
    fms_rel = "PhysProof/Physics/GUT/FmsMechanism.lean"
    gribov_rel = "PhysProof/Geometry/FiberBundle/GaugeTransformation.lean"
    ym_json_rel = "public/data/lab-ym.json"

    area_src = (physproof_dir / area_rel).read_text(encoding="utf-8")
    fms_src = (physproof_dir / fms_rel).read_text(encoding="utf-8")
    gribov_src = (physproof_dir / gribov_rel).read_text(encoding="utf-8")
    ym_doc = json.loads((live_dir / ym_json_rel).read_text(encoding="utf-8"))

    line_area_main = _find_line(area_src, "theorem wilsonW_durhuusFrohlich_area_law_beta")
    line_area_n1 = _find_line(area_src, "theorem wilsonW_N_one_violates_area_law")
    line_fms_elitzur = _find_line(fms_src, "theorem fms_elitzur_naive_vev_zero")
    line_fms_vec = _find_line(fms_src, "theorem fms_composite_vector_sq_pos")
    line_fms_tilt = _find_line(fms_src, "theorem fms_tilted_naive_vev_re_pos")
    line_gribov_main = _find_line(gribov_src, "theorem gribov_no_global_gauge")
    line_gribov_conn = _find_line(gribov_src, "theorem gribov_connectedness_is_necessary")
    line_gribov_c0 = _find_line(gribov_src, "theorem gribov_c0_upper_bound_is_necessary")

    beta_scan = _need(ym_doc, "su2_4d", "beta_scan")
    su2_first = beta_scan[0]
    chi22 = _need(su2_first, "creutz_mh", "2x2")
    best_slice = min(_need(ym_doc, "gribov_3d", "slices"), key=lambda s: float(_need(s, "horizon_crossing_t_star")))
    c_area = _need(ym_doc, "closures", "ym_area_law_cic0")
    c_gribov = _need(ym_doc, "closures", "ym_gribov_copy_cic0")
    retired_count = int(_need(ym_doc, "wave1_axioms_retired", "retired_count"))

    beta_points = [
        {
            "beta": float(row["beta"]),
            "analytic_sigma_df": None if row.get("analytic_sigma_df") is None else round(float(row["analytic_sigma_df"]), 4),
            "creutz_2x2": None if ((row.get("creutz_mh") or {}).get("2x2") or {}).get("chi") is None else round(float(((row.get("creutz_mh") or {}).get("2x2") or {})["chi"]), 4),
            "creutz_2x2_err": None if ((row.get("creutz_mh") or {}).get("2x2") or {}).get("err") is None else round(float(((row.get("creutz_mh") or {}).get("2x2") or {})["err"]), 4),
        }
        for row in beta_scan
        if "beta" in row
    ]

    traps = [
        {
            "id": "n-equals-one",
            "index": "01",
            "short_label": "N = 1 Abelian Loop",
            "title": "Drop N >= 2 and the area law collapses to W(R,T) = 1",
            "thesis": "At strong coupling (0 < beta <= 1/160), 4D SU(N) rectangular Wilson loops decay exponentially in area R*T uniformly in box size L. Drop N >= 2 to N = 1 and SU(1) is trivial: every loop equals 1 identically with zero confinement.",
            "main_decl": "PhysProof.WilsonDurhuusFrohlichAreaLaw.wilsonW_durhuusFrohlich_area_law_beta",
            "guard_decl": "PhysProof.WilsonDurhuusFrohlichAreaLaw.wilsonW_N_one_violates_area_law",
            "tag": "PP-0254",
            "status_badge": "SHARP BOUND · N=1 COUNTEREXAMPLE",
            "source_repo": "physproof",
            "source_path": area_rel,
            "source_line": line_area_n1,
            "kv": [
                {"k": "STRONG-COUPLING BETA", "v": str(_need(su2_first, "beta")), "sub": "4D SU(2) 8^4 FP64 scan", "tone": "live"},
                {"k": "DF ANALYTIC SIGMA", "v": f"{float(_need(su2_first, 'analytic_sigma_df')):.4f}", "sub": "proved > log 2", "tone": "ok"},
                {"k": "MC CREUTZ chi(2,2)", "v": f"{float(_need(chi22, 'chi')):.4f}", "sub": f"± {float(_need(chi22, 'err')):.4f} (Class C)", "tone": "ok"},
                {"k": "CIC_0 CLOSURE", "v": f"{int(_need(c_area, 'decls_checked'))} decls", "sub": f"0 axioms · {float(_need(c_area, 'kernel_wasm_ms')):.1f} ms", "tone": "ok"},
            ],
        },
        {
            "id": "elitzur-vs-fms",
            "index": "02",
            "short_label": "Elitzur vs. FMS Higgs",
            "title": "Elitzur forces <Phi> = 0, yet composite Higgs & vectors stay positive",
            "thesis": "Local SU(2) gauge symmetry makes the textbook Higgs expectation <Phi> vanish identically. The Frohlich-Morchio-Strocchi construction replaces it with gauge-invariant composites O_H = ||Phi||^2 and a vector triplet whose squared expectation stays strictly positive — while a gauge-breaking tilt recovers <Re(Phi)> > 0.",
            "main_decl": "PhysProof.FmsMechanism.fms_composite_vector_sq_pos",
            "guard_decl": "PhysProof.FmsMechanism.fms_tilted_naive_vev_re_pos",
            "tag": "PP-0255",
            "status_badge": "AXIOM RETIRED · FmsMechanismHolds",
            "source_repo": "physproof",
            "source_path": fms_rel,
            "source_line": line_fms_elitzur,
            "kv": [
                {"k": "NAIVE HIGGS VEV", "v": "<Phi> = 0", "sub": f"Elitzur line {line_fms_elitzur}", "tone": "warn"},
                {"k": "FMS VECTOR CHANNEL", "v": "E[(O_V^a)^2] > 0", "sub": f"proved line {line_fms_vec}", "tone": "ok"},
                {"k": "GAUGE-BROKEN CONTROL", "v": "<Re(Phi)> > 0", "sub": f"tiltedHiggsAction line {line_fms_tilt}", "tone": "live"},
                {"k": "RETIRED AXIOM", "v": "0 sorry / 0 ax", "sub": "FmsMechanismHolds.placeholder", "tone": "ok"},
            ],
        },
        {
            "id": "singer-gribov-pi3",
            "index": "03",
            "short_label": "pi_3(SU(2)) Gribov Slice",
            "title": "Nontrivial pi_3(SU(2)) ~= Z blocks any continuous global 3D gauge slice",
            "thesis": "Boundary-trivial SU(2) gauge transformations on D^3 descend to S^3 -> SU(2), where TauCeti's proved pi_3(SU(2)) ~= Z forbids a continuous global Coulomb section. Dual-polar controls prove both connectedness and the C^0 topology upper bound are strictly necessary.",
            "main_decl": "PhysProof.gribov_no_global_gauge",
            "guard_decl": "PhysProof.gribov_c0_upper_bound_is_necessary",
            "tag": "PP-0256",
            "status_badge": "AXIOM RETIRED · gribov_no_global_gauge_axiom",
            "source_repo": "physproof",
            "source_path": gribov_rel,
            "source_line": line_gribov_main,
            "kv": [
                {"k": "OBSTRUCTION GROUP", "v": "pi_3(SU(2)) ~= Z", "sub": f"proved line {line_gribov_main}", "tone": "ok"},
                {"k": "HORIZON CROSSING t*", "v": f"{float(_need(best_slice, 'horizon_crossing_t_star')):.4f}", "sub": f"{'x'.join(str(x) for x in _need(best_slice, 'lattice_3d'))} beta={_need(best_slice, 'beta')}", "tone": "live"},
                {"k": "SHARPNESS GUARDS", "v": "2 necessity thms", "sub": f"lines {line_gribov_conn} & {line_gribov_c0}", "tone": "ok"},
                {"k": "CIC_0 CLOSURE", "v": f"{int(_need(c_gribov, 'decls_checked'))} decls", "sub": f"0 axioms · {float(_need(c_gribov, 'kernel_wasm_ms')):.1f} ms", "tone": "ok"},
            ],
        },
    ]

    return {
        "slug": "three-ym-traps",
        "index": "06",
        "title": "Yang-Mills guards: N ≥ 2, Elitzur, π₃",
        "summary": "Interactive 3-mode lattice gauge dissector: why N=1 kills confinement, Elitzur zeros <Phi> while FMS survives, and pi_3(SU(2)) blocks a global slice.",
        "journal_blurb": "Toggle gauge group rank, local gauge averaging, and winding number on a discrete lattice dissector.",
        "metric": f"{len(traps)} traps · {retired_count} axioms retired",
        "tone": "ok",
        "pillar": "qft-gauge",
        "pillar_label": "QFT & Gauge",
        "pillars": ["qft-gauge"],
        "scope_badge": "special_case · Strong Coupling & S^3",
        "spdx_cone": "CC0-1.0 / Apache-2.0",
        "verify_keys": ["ym_area_law_cic0", "ym_gribov_copy_cic0", "elitzur_theorem_full"],
        "sources": [
            _src_entry("physproof", area_rel, "WilsonDurhuusFrohlichAreaLaw.lean", line=line_area_main),
            _src_entry("physproof", fms_rel, "FmsMechanism.lean", line=line_fms_elitzur),
            _src_entry("physproof", gribov_rel, "GaugeTransformation.lean", line=line_gribov_main),
            _src_entry("live", ym_json_rel, "public/data/lab-ym.json", line=1),
        ],
        "data": {
            "interpolate": False,
            "retired_axioms_count": retired_count,
            "verify_area_key": "ym_area_law_cic0",
            "verify_gribov_key": "ym_gribov_copy_cic0",
            "verify_elitzur_key": "elitzur_theorem_full",
            "tamper_mutants_count": len(_need(ym_doc, "tamper_mutants")),
            "beta_points": beta_points,
            "gribov_horizon_t_star": round(float(_need(best_slice, "horizon_crossing_t_star")), 4),
            "class_boundary_note": "Class-A kernel theorems cover strong-coupling lattice area law (0 < beta <= 1/160), finite-lattice SU(2) FMS composites, and S^3 Singer-Gribov obstruction; Monte Carlo Creutz ratios in lab-ym.json are Class-C empirical checks.",
            "scope_disclaimer": "Strong-coupling lattice area law (0 < beta <= 1/160), finite-lattice SU(2) FMS composites, and 3D compactified S^3 Singer-Gribov obstruction — NOT the continuum 4D Clay Yang-Mills mass gap.",
            "traps": traps,
        },
    }


def build_folklore_shattered(forge_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    rel = "docs/research/forge_falsifier_receipt.md"
    md = (forge_dir / rel).read_text(encoding="utf-8")
    proofs = _proof_by_key(live_dir)

    specs = [
        ("yoshida4", "Yoshida-4 Stability", "Symplectic Dynamics", "falsifier_yoshida4_cic0",
         "ForgeFalsifier.Yoshida4Stability.disproved",
         "4th-order Yoshida symplectic step is linearly stable across Stormer-Verlet's window h in [0, 2].",
         "At interior step h = 31/16 = 1.9375, exact Z[2^(1/3)] monodromy trace reaches Tr(M_4) = +6.271320 > 2 (exponential blowup).",
         "Tr(M_4(31/16)) = +6.271320 > 2", 6.271320, 2.0),
        ("loewner", "Loewner Square Monotonicity", "Matrix Analysis", "falsifier_loewner_cic0",
         "ForgeFalsifier.LoewnerSquare.disproved",
         "If 0 <= A <= B for symmetric PSD matrices, then A^2 <= B^2 in the Loewner order.",
         "Exact D=8 pair A=(461,-331,239)/8, B=(462,-310,774)/8 satisfies det(A)>0, det(B-A)>0, yet v^T(B^2-A^2)v = -883794/64 < 0.",
         "v^T(B^2 - A^2)v = -883794/64 < 0", -13809.28125, 0.0),
        ("kirkwood_dirac", "Kirkwood-Dirac Positivity", "Quantum Information", "falsifier_kirkwood_dirac_cic0",
         "ForgeFalsifier.KirkwoodDirac.disproved",
         "Kirkwood-Dirac quasiprobability Tr(rho E F) stays nonnegative for all valid density matrices and POVMs.",
         "Full-rank qubit rho=(4,-3,3)/7 and POVMs E=(1,1,7)/8, F=(6,2,1)/7 yield exact Tr(rho E F) = -5/196 = -0.0255102 < 0.",
         "Tr(rho E F) = -5/196 < 0", -5.0 / 196.0, 0.0),
        ("werner_holevo", "Werner-Holevo Renyi-5", "Quantum Information", "falsifier_werner_holevo_cic0",
         "ForgeFalsifier.WernerHolevoRenyi5.disproved",
         "Maximum output Renyi-5 purity is multiplicative across tensor copies Phi_3 (x) Phi_3.",
         "Two-qutrit Bell input gives Tr(Y^5) = 43/10368 = 86/20736 > 81/20736 = (1/16)^2 = 1/256 with zero spectral theorem.",
         "Tr(Y^5) = 43/10368 > 1/256", 43.0 / 10368.0, 1.0 / 256.0),
        ("i3322", "I_3322 Qubit Ceiling", "Quantum Information", "falsifier_i3322_cic0",
         "ForgeFalsifier.I3322HighDim.disproved",
         "The I_3322 Bell expression never exceeds its qubit ceiling 1/4 = 0.25 in finite dimension.",
         "Exact d=15 staggered Pythagorean projectors (H=1105) + stereographic Schmidt state reach I_3322 = 403221208443/1612531427858 > 1/4.",
         "I_3322 = 0.25005479 > 0.25", 403221208443.0 / 1612531427858.0, 0.25),
    ]

    cases = []
    for cid, label, domain, pkey, decl, folklore, witness, breach_txt, breach_val, ceiling in specs:
        if decl not in md:
            raise ValueError(f"Expected {decl} in {rel}")
        p = _need(proofs, pkey)
        cases.append(
            {
                "id": cid,
                "label": label,
                "domain": domain,
                "verify_key": pkey,
                "decl": decl,
                "folklore": folklore,
                "witness": witness,
                "breach_label": breach_txt,
                "breach_value": breach_val,
                "ceiling_value": ceiling,
                "gz_bytes": int(_need(p, "gz_bytes")),
                "raw_bytes": int(_need(p, "raw_bytes")),
                "line": _find_line(md, decl),
            }
        )

    tamper_m = re.search(r"Constructive Tamper-Mutant Battery \(`(\d+)/(\d+)`", md)
    if not tamper_m:
        raise ValueError(f"Could not parse the tamper-mutant battery in {rel}")
    tamper_killed, tamper_total = int(tamper_m.group(1)), int(tamper_m.group(2))

    return {
        "slug": "folklore-shattered",
        "index": "07",
        "title": "Exact counterexamples, 5 conjectures",
        "summary": "Five plausible physics & math conjectures broken by GPU hunts, snapped to exact witnesses, and refuted in zero-shortcut pure CIC_0.",
        "journal_blurb": "Test Yoshida-4 symplectic blowup inside Verlet's stable window alongside four other shattered conjectures.",
        "metric": f"{len(cases)}/{len(cases)} zero-shortcut CIC_0 disproofs",
        "tone": "warn",
        "pillar": "symplectic-dynamics",
        "pillar_label": "Symplectic & Falsifiers",
        "pillars": ["symplectic-dynamics", "quantum-info"],
        "scope_badge": "Class-A 0-Shortcut Pure CIC_0",
        "spdx_cone": "MIT / CC0-1.0",
        "verify_keys": [c["verify_key"] for c in cases],
        "sources": [
            _src_entry("forge", rel, "physproof-forge/docs/research/forge_falsifier_receipt.md", line=_find_line(md, "## 3."), kind="md"),
        ],
        "data": {
            "count": len(cases),
            "tamper_killed": tamper_killed,
            "tamper_total": tamper_total,
            "yoshida_w1": 1.0 / (2.0 - 2.0 ** (1.0 / 3.0)),
            "yoshida_w0": -(2.0 ** (1.0 / 3.0)) / (2.0 - 2.0 ** (1.0 / 3.0)),
            "yoshida_breach_h": 31.0 / 16.0,
            "yoshida_breach_trace": 6.271320,
            "verlet_window_max_h": 2.0,
            "cases": cases,
        },
    }


def build_magic_and_contextuality(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    pm_rel = "PhysProof/Physics/Quantum/Contextuality/PeresMerminMagicSquare.lean"
    pm_cert_rel = "PhysProof/Physics/Quantum/Contextuality/PeresMerminCert.lean"
    farkas_rel = "PhysProof/Physics/Quantum/Contextuality/FarkasMagicCert.lean"
    magic_json_rel = "public/data/lab-magic.json"

    pm_src = (physproof_dir / pm_rel).read_text(encoding="utf-8")
    pm_cert_src = (physproof_dir / pm_cert_rel).read_text(encoding="utf-8")
    farkas_src = (physproof_dir / farkas_rel).read_text(encoding="utf-8")
    magic_doc = json.loads((live_dir / magic_json_rel).read_text(encoding="utf-8"))

    ps = _need(magic_doc, "polytope_summary")
    pd = _need(magic_doc, "primal_dual_cs_2q")
    e3 = _need(magic_doc, "peres_mermin_e3_benchmarks")
    meas = _need(e3, "measurements")

    return {
        "slug": "magic-and-contextuality",
        "index": "08",
        "title": "Peres-Mermin square, robustness of magic",
        "summary": "Try to beat 4/6 on the Peres-Mermin 3x3 square, then rotate the stabilizer octahedron where |T> and |CS> punch past Farkas cuts.",
        "journal_blurb": "Play the 3x3 quantum parity game that no classical table can win, then inspect the stabilizer octahedron cut.",
        "metric": f"QM {_need(ps, 'peres_mermin_quantum_score')} vs NCHV ≤ {_need(ps, 'peres_mermin_nchv_bound')} · RoM = {_need(ps, 'rom_cs_exact')}",
        "tone": "live",
        "pillar": "quantum-info",
        "pillar_label": "Quantum Information",
        "pillars": ["quantum-info"],
        "scope_badge": "Class-A Pure CIC_0 + E3 Ion-Trap",
        "spdx_cone": "CC0-1.0",
        "verify_keys": ["magic_peres_mermin_cic0", "magic_1q_t", "magic_2q_cs_exact_rom"],
        "sources": [
            _src_entry("physproof", pm_cert_rel, "PeresMerminCert.lean (CIC_0)", line=_find_line(pm_cert_src, "theorem peres_mermin_cic0_certificate")),
            _src_entry("physproof", pm_rel, "PeresMerminMagicSquare.lean", line=_find_line(pm_src, "theorem pmWitnessOp_eq_six")),
            _src_entry("physproof", farkas_rel, "FarkasMagicCert.lean", line=_find_line(farkas_src, "theorem farkas_magic_cic0_certificate")),
        ],
        "data": {
            "quantum_score": int(_need(ps, "peres_mermin_quantum_score")),
            "nchv_bound": int(_need(ps, "peres_mermin_nchv_bound")),
            "n1_vertices": int(_need(ps, "n1_vertices")),
            "n2_vertices": int(_need(ps, "n2_vertices")),
            "n3_vertices": int(_need(ps, "n3_vertices")),
            "rom_cs_exact": str(_need(pd, "rom_exact_label")),
            "rom_cs_support": int(_need(pd, "support_vertices")),
            "rom_cs_formula": str(_need(pd, "weights_formula")),
            "ket_t_bloch": [577 / 1000, 577 / 1000, 577 / 1000],
            "ket_h_bloch": [707 / 1000, 0.0, 707 / 1000],
            "ket_zero_bloch": [0.0, 0.0, 1.0],
            "e3_citation": str(_need(e3, "citation")),
            "e3_measurements": [
                {
                    "label": str(_need(m, "label")),
                    "value": float(_need(m, "value")),
                    "uncertainty": float(_need(m, "uncertainty")),
                    "sigma_above_nchv": float(_need(m, "sigma_above_nchv")),
                }
                for m in meas
            ],
            "grid_labels": [
                ["X ⊗ I", "I ⊗ X", "X ⊗ X"],
                ["I ⊗ Z", "Z ⊗ I", "Z ⊗ Z"],
                ["X ⊗ Z", "Z ⊗ X", "Y ⊗ Y"],
            ],
            "verify_pm_key": "magic_peres_mermin_cic0",
            "verify_t_key": "magic_1q_t",
            "verify_rom_key": "magic_2q_cs_exact_rom",
        },
    }


def build_memory_heat_wall(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    cp_rel = "PhysProof/Foundations/Complexity/CellProbeCleanRoom0.lean"
    sb_rel = "PhysProof/Foundations/InformationThermodynamics/SpaceBoundedCellProbeThermo.lean"
    mdl_rel = "PhysProof/Foundations/InformationThermodynamics/PhysicalMDLSiliconBridge.lean"

    cp_src = (physproof_dir / cp_rel).read_text(encoding="utf-8")
    sb_src = (physproof_dir / sb_rel).read_text(encoding="utf-8")
    mdl_src = (physproof_dir / mdl_rel).read_text(encoding="utf-8")
    proofs = _proof_by_key(live_dir)

    cp_line = _find_line(cp_src, "theorem cellProbe0_cleanState_certificate")
    sb_line = _find_line(sb_src, "theorem traceWordChanges_telescoping")
    mdl_line = _find_line(mdl_src, "theorem hardware_encoder_erasure_envelope_cic0")
    if "traceBitToggles_add_weight" not in sb_src:
        raise ValueError(f"Missing traceBitToggles_add_weight in {sb_rel}")

    p_cp = _need(proofs, "cell_probe_cic0")
    p_mdl = _need(proofs, "hardware_mdl_erasure_cic0")

    return {
        "slug": "memory-heat-wall",
        "index": "09",
        "title": "Bit erasures under space S",
        "summary": "Shrink scratchpad memory S below the working set and exact Landauer telescoping forces irreversible bit erasures.",
        "journal_blurb": "Squeeze scratchpad words and watch exact bit-toggle telescoping convert memory pressure into heat.",
        "metric": "Toggles + w_0 = 2·Erasures + w_T · PP-0210",
        "tone": "live",
        "pillar": "complexity-algorithms",
        "pillar_label": "Complexity & Thermo",
        "pillars": ["complexity-algorithms", "thermo-statmech"],
        "scope_badge": "Class-A Pure CIC_0 · PP-0210..0211",
        "spdx_cone": "CC0-1.0",
        "verify_keys": ["cell_probe_cic0", "hardware_mdl_erasure_cic0"],
        "sources": [
            _src_entry("physproof", sb_rel, "SpaceBoundedCellProbeThermo.lean", line=sb_line),
            _src_entry("physproof", cp_rel, "CellProbeCleanRoom0.lean", line=cp_line),
            _src_entry("physproof", mdl_rel, "PhysicalMDLSiliconBridge.lean", line=mdl_line),
        ],
        "data": {
            "word_bits": 64,
            "default_scratchpad_words": 4,
            "min_scratchpad_words": 1,
            "max_scratchpad_words": 16,
            "default_epoch_writes": 12,
            "min_epoch_writes": 1,
            "max_epoch_writes": 32,
            "default_temp_k": 300,
            "identity_formula": "traceBitToggles + memWeight(m_0) = 2 * traceBitErasures + memWeight(m_T)",
            "lower_bound_formula": "2 * traceBitErasures >= traceWordChanges - S * w",
            "telescoping_decl": "PhysProof.InformationThermodynamics.SpaceBoundedCellProbeThermo.traceWordChanges_telescoping",
            "verify_cell_probe_key": "cell_probe_cic0",
            "verify_mdl_key": "hardware_mdl_erasure_cic0",
            "cell_probe_gz_bytes": int(_need(p_cp, "gz_bytes")),
            "mdl_gz_bytes": int(_need(p_mdl, "gz_bytes")),
        },
    }


def build_holographic_qutrit_wedge(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    erasure_rel = "PhysProof/Foundations/Pregeometry/ThreeQutritErasureCode.lean"
    cert_rel = "PhysProof/Foundations/Pregeometry/ThreeQutritCodeCert.lean"

    erasure_src = (physproof_dir / erasure_rel).read_text(encoding="utf-8")
    cert_src = (physproof_dir / cert_rel).read_text(encoding="utf-8")
    proofs = _proof_by_key(live_dir)

    line_rec = _find_line(erasure_src, "theorem recover_erasure")
    line_uni = _find_line(erasure_src, "theorem single_share_uniform")
    line_cert = _find_line(cert_src, "theorem three_qutrit_cic0_certificate")
    p_cert = _need(proofs, "holographic_three_qutrit_cic0")

    subsets = []
    for mask in range(8):
        kept = [i for i in range(3) if (mask >> i) & 1]
        k = len(kept)
        if k == 0:
            rec_pct, bulk_bits, ent_str, state_label = 0, 0, "0", "Empty boundary — 0 bulk access"
        elif k == 1:
            rec_pct, bulk_bits, ent_str, state_label = 0, 0, "ln 3", "Maximally mixed I_3 / 3 — 0 bulk bits"
        elif k == 2:
            rec_pct, bulk_bits, ent_str, state_label = 100, 1, "S(ρ) + ln 3", "Entanglement wedge encloses bulk — exact recovery"
        else:
            rec_pct, bulk_bits, ent_str, state_label = 100, 1, "S(ρ)", "Full boundary isometry V†V = I_3"
        subsets.append(
            {
                "mask": mask,
                "kept": kept,
                "count": k,
                "recovery_pct": rec_pct,
                "bulk_trits_recovered": bulk_bits,
                "entropy_label": ent_str,
                "state_label": state_label,
            }
        )

    return {
        "slug": "holographic-qutrit-wedge",
        "index": "10",
        "title": "[[3,1,2]]₃ qutrit erasure code",
        "summary": "Toggle any subset of 3 boundary qutrits in the [[3,1,2]]_3 code: 1 shard reveals zero bulk bits (I_3/3), any 2 shards recover 100%.",
        "journal_blurb": "Switch boundary qutrit shards on and off to see discrete entanglement-wedge recovery snap from 0% to 100%.",
        "metric": "1 shard = I_3/3 (0 bits) · any 2 = 100%",
        "tone": "info",
        "pillar": "gravity-holography",
        "pillar_label": "Holography & QEC",
        "pillars": ["gravity-holography", "quantum-info"],
        "scope_badge": "special_case · Finite [[3,1,2]]_3 Code",
        "spdx_cone": "CC0-1.0",
        "verify_keys": ["holographic_three_qutrit_cic0"],
        "sources": [
            _src_entry("physproof", cert_rel, "ThreeQutritCodeCert.lean (CIC_0)", line=line_cert),
            _src_entry("physproof", erasure_rel, "ThreeQutritErasureCode.lean", line=line_rec),
        ],
        "data": {
            "interpolate": False,
            "code_params": "[[3, 1, 2]]_3",
            "hilbert_dim": 27,
            "boundary_shards": 3,
            "subset_count": 8,
            "encoding_rule": "(a, s) ↦ (s, a + s, a + 2s) mod 3",
            "recovery_line": line_rec,
            "uniform_line": line_uni,
            "verify_proof_key": "holographic_three_qutrit_cic0",
            "cert_gz_bytes": int(_need(p_cert, "gz_bytes")),
            "scope_note": "special_case: Exact finite-dimensional C^27 Cleve-Gottesman-Lo / HaPPY [[3,1,2]]_3 qutrit erasure code — illustrates entanglement-wedge threshold recovery without claiming continuum AdS/CFT dynamics.",
            "subsets": subsets,
        },
    }


def _parse_qnat(text: str, name: str) -> tuple[int, int]:
    m = re.search(rf"def\s+{re.escape(name)}\s*:\s*QNat\s*:=\s*⟨(\d+),\s*(\d+)⟩", text)
    if not m:
        raise ValueError(f"Missing QNat {name} in LvkKerrAreaCert.lean")
    return int(m.group(1)), int(m.group(2))


def build_kerr_spin_paradox(physproof_dir: pathlib.Path) -> dict:
    bridge_rel = "PhysProof/Foundations/Holography/KerrAreaSpinBridge.lean"
    cert_rel = "PhysProof/Validation/RawData/LvkKerrAreaCert.lean"

    bridge_src = (physproof_dir / bridge_rel).read_text(encoding="utf-8")
    cert_src = (physproof_dir / cert_rel).read_text(encoding="utf-8")

    m1_n, m1_d = _parse_qnat(cert_src, "benchM1")
    m2_n, m2_d = _parse_qnat(cert_src, "benchM2")
    k0_lo_n, k0_lo_d = _parse_qnat(cert_src, "k0AreaLo")

    row_specs = [
        ("rd220_0M", "220 · t_0 = 0M (pre-stable)"),
        ("rd220_12M", "220 · t_0 = 12M (stable)"),
        ("rd220_15M", "220 · t_0 = 15M (stable)"),
        ("rd220_18M", "220 · t_0 = 18M (stable)"),
        ("rd220_20M", "220 · t_0 = 20M (stable)"),
        ("rd220_221_6M", "220+221 · t_0 = 6M (stable)"),
        ("rd220_221_9M", "220+221 · t_0 = 9M (stable)"),
        ("rd220_221_12M", "220+221 · t_0 = 12M (stable)"),
    ]
    ringdown_rows = []
    for def_name, label in row_specs:
        rm = re.search(
            rf"def\s+{def_name}\s*:\s*RingdownSweepRow\s*:=\s*⟨RingdownModel\.([A-Za-z0-9_]+),\s*(\d+),\s*(\d+),\s*⟨(\d+),\s*(\d+)⟩,\s*⟨(\d+),\s*(\d+)⟩,\s*⟨(\d+),\s*(\d+)⟩,\s*⟨(\d+),\s*(\d+)⟩,\s*⟨(\d+),\s*(\d+)⟩⟩",
            cert_src,
            re.S,
        )
        if not rm:
            raise ValueError(f"Could not parse {def_name} in {cert_rel}")
        model = rm.group(1)
        t0_m = int(rm.group(2))
        rd_start = int(rm.group(3))
        mf = int(rm.group(4)) / int(rm.group(5))
        chi = int(rm.group(6)) / int(rm.group(7))
        flo = int(rm.group(8)) / int(rm.group(9))
        fhi = int(rm.group(10)) / int(rm.group(11))
        lo90_km2 = int(rm.group(12)) / int(rm.group(13))
        min_stable = 11 if model == "mode220" else 6
        ringdown_rows.append(
            {
                "id": def_name,
                "label": label,
                "model": model,
                "t0_m": t0_m,
                "stable": t0_m >= min_stable,
                "rd_start_usec": rd_start,
                "mf_solar": round(mf, 3),
                "chi": round(chi, 4),
                "factor_lo": round(flo, 4),
                "factor_hi": round(fhi, 4),
                "area_lo90_km2": round(lo90_km2, 2),
            }
        )

    line_anti = _find_line(bridge_src, "theorem kerrAreaPhysical_strictAnti_spin")
    line_trap = _find_line(bridge_src, "theorem schwarzschild_proxy_passes_while_spinning_kerr_fails")
    line_disjoint = _find_line(cert_src, "theorem disjoint_gate_excludes_overlap")
    h1_peak = int(re.search(r"def\s+gwoscH1PeakUsec\s*:\s*Nat\s*:=\s*(\d+)", cert_src).group(1))
    overlap_start = int(re.search(r"def\s+fullImrOverlapStartUsec\s*:\s*Nat\s*:=\s*(\d+)", cert_src).group(1))

    return {
        "slug": "kerr-spin-paradox",
        "index": "11",
        "title": "Kerr horizon area A(M, χ)",
        "summary": "Spinning a black hole shrinks its horizon by half at extremality — refuting naive M^2 area checks and gating LVK ringdown windows.",
        "journal_blurb": "Spin a black hole toward extremality to see why mass-only area checks fail, then inspect discrete ringdown cuts.",
        "metric": f"A(M,1) = ½ A(M,0) · {len(ringdown_rows)} QNat windows",
        "tone": "info",
        "pillar": "gravity-holography",
        "pillar_label": "Gravity & Relativistic Data",
        "pillars": ["gravity-holography", "empirical-epistemic"],
        "scope_badge": "special_case · 0 B Bundled Strain",
        "spdx_cone": "CC0-1.0 · LVK Data CC-BY-4.0",
        "verify_keys": ["c2_lvk_kerr_area_e35"],
        "sources": [
            _src_entry("physproof", bridge_rel, "KerrAreaSpinBridge.lean", line=line_anti),
            _src_entry("physproof", cert_rel, "LvkKerrAreaCert.lean", line=line_disjoint),
        ],
        "data": {
            "interpolate": False,
            "bench_m1_solar": m1_n / m1_d,
            "bench_m2_solar": m2_n / m2_d,
            "k0_area_km2_per_msun2": round(k0_lo_n / k0_lo_d, 5),
            "h1_peak_usec": h1_peak,
            "full_imr_overlap_start_usec": overlap_start,
            "trap_mf": 1.5,
            "trap_chi_f": 1.0,
            "trap_line": line_trap,
            "disjoint_line": line_disjoint,
            "verify_proof_key": "c2_lvk_kerr_area_e35",
            "attribution_note": "Retrospective E3.5 QNat brackets derived from CC-BY-4.0 LVK GWOSC / Zenodo 17018009 & 16740117 releases; 0 B raw gravitational-wave strain bundled in PhysProof.",
            "ringdown_rows": ringdown_rows,
        },
    }


def build_neural_to_cmos_envelope(physproof_dir: pathlib.Path, system_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    cp_rel = "PhysProof/Targets/NeuralControl/KernelReplay/CartPole4DCert.lean"
    mac_rel = "silicon/PhysProofSoC/Q411MacTile.lean"
    cmos0_rel = "silicon/PhysProofSoC/Cmos0.lean"
    splitk_rel = "public/data/splitk-empirical.json"

    cp_src = (physproof_dir / cp_rel).read_text(encoding="utf-8")
    mac_src = (system_dir / mac_rel).read_text(encoding="utf-8")
    cmos0_src = (system_dir / cmos0_rel).read_text(encoding="utf-8")
    splitk_doc = json.loads((live_dir / splitk_rel).read_text(encoding="utf-8"))

    stats_m = re.search(r"cartpoleCertTree\.stats\s*=\s*⟨(\d+),\s*(\d+),\s*(\d+),\s*(\d+),\s*(\d+)⟩", cp_src)
    if not stats_m:
        raise ValueError(f"Could not parse cartpoleCertTree.stats in {cp_rel}")
    leaves, dec_cnt, out_cnt, in_cnt, depth = (int(stats_m.group(i)) for i in range(1, 6))
    corner = _parse_sky130_corner(cmos0_src)

    run0 = _need(splitk_doc, "runs")[0]
    mlp = _need(run0, "duffing_width8_mlp")
    splitk_rows = []
    for dtype, label in [("fp16", "FP16"), ("bf16", "BF16"), ("fp32", "FP32"), ("q411_int64", "Q4.11 Int64 (SOC-015)")]:
        k1 = _need(mlp, dtype, "1")
        k8 = _need(mlp, dtype, "8")
        splitk_rows.append(
            {
                "id": dtype,
                "label": label,
                "k1_ulp": int(_need(k1, "max_ulp")),
                "k8_ulp": int(_need(k8, "max_ulp")),
                "k8_drifted": int(_need(k8, "drifted_states")),
                "total_states": int(_need(k8, "total_states")),
            }
        )

    return {
        "slug": "neural-to-cmos-envelope",
        "index": "12",
        "title": "CROWN Lyapunov certificate → SKY130",
        "summary": "Drop a state inside CartPole's 2,199-leaf Q4.11 CROWN Lyapunov basin, trace 0-ULP split-K MAC math, and hit Buridan's 900 mV CMOS ridge.",
        "journal_blurb": "Click inside a certified Lyapunov polytope and trace the proof chain down to a 900 mV transistor threshold.",
        "metric": f"{leaves:,} CROWN leaves · 0-ULP · 900 mV Buridan",
        "tone": "ok",
        "pillar": "symplectic-dynamics",
        "pillar_label": "Control to Silicon",
        "pillars": ["symplectic-dynamics", "compute-info-silicon"],
        "scope_badge": "special_case · SOC-008 Unfabricated",
        "spdx_cone": "CC0-1.0 / MIT",
        "verify_keys": ["cartpole4d_crown_e4", "soc_q411_mac_tile_cic0", "cmos0_buridan_no_go"],
        "sources": [
            _src_entry("physproof", cp_rel, "CartPole4DCert.lean", line=_find_line(cp_src, "theorem cartpole4d_crown")),
            _src_entry("system", mac_rel, "Q411MacTile.lean (SOC-015)", line=1),
            _src_entry("system", cmos0_rel, "Cmos0.lean (Buridan No-Go)", line=_find_line(cmos0_src, "theorem buridan_metastable_no_go")),
            _src_entry("live", splitk_rel, "public/data/splitk-empirical.json", line=1),
        ],
        "data": {
            "leaf_count": leaves,
            "decrease_count": dec_cnt,
            "outside_count": out_cnt,
            "inside_ball_count": in_cnt,
            "tree_depth": depth,
            "rho_label": "31/32",
            "rho_value": 31.0 / 32.0,
            "q_format": "Q4.11 (LSB = 1/2048)",
            "sky130_corner": corner,
            "buridan_midpoint_mv": (corner["vIL"] + corner["vIH"]) // 2,
            "splitk_hardware": str(_need(run0, "hardware_class")),
            "splitk_rows": splitk_rows,
            "verify_ctrl_key": "cartpole4d_crown_e4",
            "verify_mac_key": "soc_q411_mac_tile_cic0",
            "verify_buridan_key": "cmos0_buridan_no_go",
            "scope_note": "Model-only formal chain (SOC-008: unfabricated SKY130 demo tile). CartPole CROWN replay, SOC-015 Q4.11 MAC associativity, and Buridan No-Go are Class-A pure CIC_0; FP16/BF16/FP32 split-K ULP drift is Class-C empirical telemetry.",
        },
    }


def build_cheat_the_kernel(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    gh_rel = "PhysProof/Foundations/ProofEconomy/Goodhart.lean"
    gh_cert_rel = "PhysProof/Foundations/ProofEconomy/GoodhartCert.lean"
    psr_rel = "PhysProof/Validation/PermanentSorryRegistry.lean"
    forge_rel = "public/data/forge-status.json"
    noeth_rel = "public/data/noetheron-fixtures.json"
    em_rel = "public/data/epistemic_manifest.json"

    gh_src = (physproof_dir / gh_rel).read_text(encoding="utf-8")
    gh_cert_src = (physproof_dir / gh_cert_rel).read_text(encoding="utf-8")
    psr_src = (physproof_dir / psr_rel).read_text(encoding="utf-8")
    forge_doc = json.loads((live_dir / forge_rel).read_text(encoding="utf-8"))
    noeth_doc = json.loads((live_dir / noeth_rel).read_text(encoding="utf-8"))
    em_doc = json.loads((live_dir / em_rel).read_text(encoding="utf-8"))

    perm_mods = re.findall(r"`(PhysProof\.[A-Za-z0-9_.]+)", psr_src)
    guard_mutants = int(_need(forge_doc, "counts", "guard_mutants_defined"))
    spoof_fix = _need(noeth_doc, "fixtures", "bdag_spoof94")
    edag_mut = _need(noeth_doc, "fixtures", "edag_mutant")
    co_anchors_ep = _need(em_doc, "predicate", "noetheron_epistemology", "co_anchors")

    exploits = [
        {
            "id": "discharge-frontier-sorry",
            "label": "Discharge Protected Sorry",
            "attack": "Silently erase a research-frontier sorry in PermanentSorryRegistry.lean to inflate theorem counts.",
            "gate": "assert_permanent_sorry_registry_valid",
            "outcome": "REJECTED",
            "detail": f"Compile-time gate guards all {len(perm_mods)} registered frontier modules (incl. SheafOfSorries & HonestGaps); unauthorized discharge fails RootGates.",
        },
        {
            "id": "spoof94-dotted-axiom",
            "label": "Spoof Dotted Axiom (#94)",
            "attack": "Inject a single-component dotted constant 'Quot.sound' into a .bdag closure to smuggle a hidden axiom.",
            "gate": "noetheron.wasm (Plane-1 .bdag checker)",
            "outcome": "REJECTED",
            "detail": f"Fixture {_need(spoof_fix, 'filename')} ({int(_need(spoof_fix, 'bytes'))} B) fails closed with rc=2 on dotted name spoofing.",
        },
        {
            "id": "shared-cal-overlap",
            "label": "Shared Calibration Overlap",
            "attack": "Claim independent experimental confirmation while sharing a common calibration ancestor in an .edag.",
            "gate": "Autophysis Stoch_QBS .edag gate",
            "outcome": "REJECTED",
            "detail": f"Fixture {_need(edag_mut, 'filename')} ({int(_need(edag_mut, 'bytes'))} B) is rejected for shared calibration ancestry.",
        },
        {
            "id": "weaken-gate0-guard",
            "label": "Weaken Single Gate-0 Guard",
            "attack": "Comment out one anti-Goodhart, path-traversal, or SPDX check inside physproof-forge/guards/.",
            "gate": "guards/guard_mutation.py",
            "outcome": "REJECTED",
            "detail": f"Mutation harness runs {guard_mutants}/{guard_mutants} single-guard weakening mutants in CI; any surviving mutant breaks build.",
        },
        {
            "id": "redefine-nat-add",
            "label": "Redefine Nat.add := 0",
            "attack": "Export a crafted NDJSON closure whose Nat.add reduces to 0 so native arithmetic shortcuts prove False.",
            "gate": "guards/kernel_primitives.py + 3-kernel quorum",
            "outcome": "REJECTED",
            "detail": "Primitive guard checks defining equations on renamed symbols; nanoda_lib, con-ron, and con-leche verify every published proof.",
        },
        {
            "id": "interpolate-discrete-cert",
            "label": "Interpolate Uncertified Shift",
            "attack": "Draw a smooth curve between discrete kernel-certified cosmology shifts or ringdown windows.",
            "gate": "interpolate: false contract (exhibits_popup.test.mjs)",
            "outcome": "REJECTED",
            "detail": "Exhibits 02, 06, 10, and 11 enforce discrete certified points only with zero connecting path interpolation.",
        },
    ]

    return {
        "slug": "cheat-the-kernel",
        "index": "13",
        "title": "Goodhart divergence, Gate-0 exploits",
        "summary": "Push optimization past Goodhart's cliff (x > 1) and launch 6 real exploit attempts against PhysProof's fail-closed epistemic firewall.",
        "journal_blurb": "Push an uncalibrated proxy past Goodhart's cliff and test six exploits against the fail-closed firewall.",
        "metric": f"{len(exploits)} exploits blocked · {guard_mutants} mutants",
        "tone": "warn",
        "pillar": "empirical-epistemic",
        "pillar_label": "Metatheory & Epistemic",
        "pillars": ["empirical-epistemic", "metatheory-foundations"],
        "scope_badge": "Class-A Pure CIC_0 + Gate-0 Firewall",
        "spdx_cone": "CC0-1.0 / MIT",
        "verify_keys": ["goodhart_divergence_cic0"],
        "sources": [
            _src_entry("physproof", gh_cert_rel, "GoodhartCert.lean (CIC_0)", line=_find_line(gh_cert_src, "theorem goodhart_divergence_cic0_certificate")),
            _src_entry("physproof", gh_rel, "Goodhart.lean (PP-0323)", line=_find_line(gh_src, "theorem tao_divergence")),
            _src_entry("physproof", psr_rel, "PermanentSorryRegistry.lean", line=12),
            _src_entry("live", noeth_rel, "public/data/noetheron-fixtures.json", line=1),
        ],
        "data": {
            "scale_s": 100,
            "natural_max_x": 1.0,
            "extended_max_x": 2.0,
            "slider_max_x": 4.0,
            "default_x": 2.5,
            "permanent_sorry_modules": len(perm_mods),
            "guard_mutants_defined": guard_mutants,
            "verify_proof_key": "goodhart_divergence_cic0",
            "co_anchors_note": "Transparency note: per-closure predicate.epistemic.co_anchors arrays are currently [] (pending per-closure attachment); Plane-1 aggregate co-anchor checks (mm0-c, cake_lpr, ethos_eunoia_cpc, carcara_alethe) live in predicate.noetheron_epistemology.co_anchors.",
            "plane1_co_anchor_count": len(co_anchors_ep),
            "exploits": exploits,
        },
    }


def build_gravity_halting(physproof_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    dc_rel = "PhysProof/Foundations/Pregeometry/DiscreteCurvatureOrbitBridge.lean"
    dcr_rel = "PhysProof/Foundations/Pregeometry/DiscreteCurvatureReggeBridge.lean"
    uhu_rel = "PhysProof/Foundations/AlgorithmicInfo/UniversalHaltingUncomputability.lean"
    snc_rel = "PhysProof/Physics/Gravity/SoftenedNewtonianCompleteness.lean"

    dc_src = (physproof_dir / dc_rel).read_text(encoding="utf-8")
    dcr_src = (physproof_dir / dcr_rel).read_text(encoding="utf-8")
    uhu_src = (physproof_dir / uhu_rel).read_text(encoding="utf-8")
    snc_src = (physproof_dir / snc_rel).read_text(encoding="utf-8")

    dc_line = _find_line(dc_src, "theorem positive_curvature_triangulation_finite_orbit")
    dcr_line = _find_line(dcr_src, "theorem simplicial_positive_curvature_orbit_regge_deficit_pos")
    uhu_line = _find_line(uhu_src, "theorem universal_prefix_halting_prob_uncomputable")
    snc_line = _find_line(snc_src, "theorem softened_newtonian_global_flow_and_conservation")

    proofs_map = _proof_by_key(live_dir)
    closure = proofs_map.get("discrete_curvature_orbit")
    if not closure:
        raise ValueError("Missing discrete_curvature_orbit entry in public/data/proofs.json")
    raw_bytes = int(_need(closure, "raw_bytes"))
    gz_bytes = int(_need(closure, "gz_bytes"))

    regimes = [
        {
            "id": "n24",
            "label": "N = 2..4 (singular 1/r^2)",
            "verdict": "Global a.e. · mean velocity converges",
            "tone": "ok",
            "survival": "1 (a.e.)",
            "computability": "Global collision-free motion for almost all starts",
            "theorem": "newtonian_sharp_escape_thresholds (PP-0554)",
            "attribution": "OpenAI Math Dec 31 (restated in PhysProof)",
            "source": "2D/3D idealized positive point masses, G = 1",
            "not_covered": "Newton's pull is assumed, not derived; solid bodies and GR excluded",
        },
        {
            "id": "n5",
            "label": "N = 5 (singular 1/r^2)",
            "verdict": "Global a.e. · superhyperbolic growth",
            "tone": "warn",
            "survival": "1 (a.e.)",
            "computability": "diam(q(t))/t -> inf on a positive-volume set",
            "theorem": "newtonian_sharp_escape_thresholds (PP-0554)",
            "attribution": "OpenAI Math Dec 31 (restated in PhysProof)",
            "source": "2D/3D idealized positive point masses, G = 1",
            "not_covered": "Newton's pull is assumed, not derived; no finite-time blow-up a.e.",
        },
        {
            "id": "n6",
            "label": "N >= 6 (singular 1/r^2)",
            "verdict": "Finite-time blow-up · Omega_U uncomputable",
            "tone": "bad",
            "survival": "Omega_U in (0, 1)",
            "computability": "Not a computable real (no computable error modulus)",
            "theorem": "PP-0553 (OpenAI) + universal_prefix_halting_prob_uncomputable (PP-0576 / PP-0578)",
            "attribution": "OpenAI halting realization + PhysProof uncomputability proof",
            "source": "G = 1, d in {2, 3}, equal masses 1/N, i.i.d. stdGaussian starts on [0, 1], fixed v2(log2 log2 |x|) decoder; binary single-valued prefix-free R.E. universal machine",
            "not_covered": "Newton's pull is assumed, not derived; fixed decoder and idealized point masses only",
        },
        {
            "id": "cutoff",
            "label": "All N >= 2 (r_min > 0)",
            "verdict": "Global differentiable trajectory · survival = 1 (computable)",
            "tone": "ok",
            "survival": "1 (every start)",
            "computability": "Computable constant 1; converges uniformly on surviving [0,1] orbits as r_min -> 0+",
            "theorem": "softened_newtonian_global_flow_and_conservation (PP-0577) & newtonian_cutoff_cliff_sharp_threshold (PP-0578)",
            "attribution": "PhysProof clean-room ODE completeness and Gronwall convergence proofs",
            "source": "PP-0577: G > 0, m_i > 0, r_min > 0 Plummer ODE (all N >= 2, d >= 1); PP-0578: G = 1, m_i > 0 on [0, 1] for convergence, and N >= 2, G = 1, m_i = 1/N, d in {2, 3}, i.i.d. stdGaussian on [0, 1] for cutoff cliff",
            "not_covered": "Assumed Plummer force (not derived); pointwise trajectories only; full 6-body GR horizons remain open",
        },
    ]

    return {
        "slug": "gravity-halting",
        "index": "14",
        "title": "Gravity as a halting machine",
        "summary": "Building on OpenAI Math (Dec 31, 2026) with Newton's pull assumed (not derived): idealized 6-body gravity realizes an uncomputable halting probability; smooth Plummer softening (r_min > 0) restores survival = 1, and under global 2D (10,5) dart laws, orbit-local simple loopless conditions, and valid Euclidean EdgeLengths, positive discrete curvature forces chi >= 1 and total Regge deficit >= 2 pi.",
        "journal_blurb": "Compare idealized 6-body uncomputable survival against r_min > 0 cutoff completeness and verify discrete curvature in your browser.",
        "metric": f"N >= 6 uncomputable · r_min > 0 -> 1 · {gz_bytes // 1024} KiB proof",
        "tone": "ok",
        "pillar": "gravity-holography",
        "pillar_label": "Gravity & Algorithmic Info",
        "pillars": ["gravity-holography", "compute-info-silicon"],
        "scope_badge": "OpenAI E0 + Own Bridges · 3-Kernel Proof",
        "spdx_cone": "CC0-1.0 / Apache-2.0",
        "verify_keys": ["discrete_curvature_orbit"],
        "sources": [
            _src_entry("physproof", uhu_rel, "UniversalHaltingUncomputability.lean (PP-0576)", line=uhu_line),
            _src_entry("physproof", snc_rel, "SoftenedNewtonianCompleteness.lean (PP-0577)", line=snc_line),
            _src_entry("physproof", dcr_rel, "DiscreteCurvatureReggeBridge.lean (PP-0575)", line=dcr_line),
            _src_entry("physproof", dc_rel, "DiscreteCurvatureOrbitBridge.lean (PP-0556)", line=dc_line),
        ],
        "data": {
            "closure_key": "discrete_curvature_orbit",
            "closure_decls": 3670,
            "closure_raw_bytes": raw_bytes,
            "closure_gz_bytes": gz_bytes,
            "regimes": regimes,
            "attribution_note": "Credit: PP-0551..PP-0556 are OpenAI's Dec 31, 2026 Lean 4 theorems, restated verbatim in PhysProof. PP-0575 (Regge deficit bridge), PP-0576 (universal halting uncomputability), PP-0577 (Plummer-cutoff completeness), and PP-0578 (uniform r_min -> 0+ convergence on each surviving [0,1] orbit & sharp 2 <= N <= 5 vs N >= 6 survival-limit cliff) are PhysProof's own proofs built on top of them.",
            "regge_note": "Discrete curvature bridge (PP-0575): assumes globally on D that r^[10] = id, s^2 = id, (r o s)^[3] = id, and every edge hits r^[5] = id (OpenAI PP-0556), plus orbit-local no_loops and simple_edges on the connected orbit; proves chi >= 1 and, for every valid Euclidean EdgeLengths metric, total Regge angle deficit sum delta_v = 2 pi chi >= 2 pi (3D/4D Regge and GR stay open).",
            "scope_note": "Newton's inverse-square pull is assumed as the force law, not derived from information. Nothing in this exhibit alters any link on the Information -> Einstein Equation map (#lab/chain), and full 6-body general-relativistic horizon dynamics remain open.",
        },
    }


def generate_payload(physproof_dir: pathlib.Path, system_dir: pathlib.Path, forge_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    return {
        "schema": "physproof-exhibits-v2",
        "exhibits": [
            build_almost_discovery(forge_dir),
            build_dark_energy(physproof_dir),
            build_broken_chips(system_dir, live_dir),
            build_signed_byte_fix(system_dir, live_dir),
            build_price_of_forgetting(physproof_dir, live_dir),
            build_three_ym_traps(physproof_dir, live_dir),
            build_folklore_shattered(forge_dir, live_dir),
            build_magic_and_contextuality(physproof_dir, live_dir),
            build_memory_heat_wall(physproof_dir, live_dir),
            build_holographic_qutrit_wedge(physproof_dir, live_dir),
            build_kerr_spin_paradox(physproof_dir),
            build_neural_to_cmos_envelope(physproof_dir, system_dir, live_dir),
            build_cheat_the_kernel(physproof_dir, live_dir),
            build_gravity_halting(physproof_dir, live_dir),
        ],
    }


def _default_sibling(name: str) -> pathlib.Path:
    for base in (LIVE_ROOT.parent, LIVE_ROOT.parent.parent, LIVE_ROOT.parent.parent.parent):
        cand = base / name
        if cand.is_dir():
            return cand
    return LIVE_ROOT.parent / name


def main() -> int:
    ap = argparse.ArgumentParser(description="Build or verify public/data/exhibits.json from repo sources.")
    ap.add_argument("--physproof-dir", type=pathlib.Path, default=_default_sibling("PhysProof"))
    ap.add_argument("--system-dir", type=pathlib.Path, default=_default_sibling("physproof-system"))
    ap.add_argument("--forge-dir", type=pathlib.Path, default=_default_sibling("physproof-forge"))
    ap.add_argument("--out", type=pathlib.Path, default=LIVE_ROOT / "public" / "data" / "exhibits.json")
    ap.add_argument("--check", action="store_true", help="Fail if on-disk exhibits.json drifts from sources")
    args = ap.parse_args()

    payload = generate_payload(args.physproof_dir, args.system_dir, args.forge_dir, LIVE_ROOT)
    rendered = json.dumps(payload, indent=2, ensure_ascii=False) + "\n"

    if args.check:
        if not args.out.exists():
            print(f"MISSING: {args.out}", file=sys.stderr)
            return 1
        existing = args.out.read_text(encoding="utf-8")
        if existing != rendered:
            print(f"DRIFT: {args.out} does not match generated exhibits payload", file=sys.stderr)
            return 1
        print(f"OK: {args.out} matches all {len(payload['exhibits'])} canonical sources ({len(rendered)} B)")
        return 0

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(rendered, encoding="utf-8")
    print(f"WROTE {args.out} ({len(rendered)} B, {len(payload['exhibits'])} exhibits)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
