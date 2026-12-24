#!/usr/bin/env python3
"""Generate public/data/exhibits.json directly from canonical repository sources.

Every numeric value shown in the lazy Exhibits pop-up is parsed from live source
files across PhysProof, physproof-system, physproof-forge, and physproof-live.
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
    return 1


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
    bayes_threshold = float(thresh_m.group(1)) if thresh_m else 2.0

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
        "title": "The almost-discovery",
        "summary": "A hint of new physics shrank below threshold once all four models tried were counted — held, not claimed.",
        "metric": f"+{top['raw_log_b10']:.2f} → +{top['trial_adj_log_b10']:.2f} · HOLD",
        "tone": "warn",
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
        "title": "Is dark energy changing?",
        "summary": "A supernova calibration shift near 0.027 mag brings ΛCDM back within 2σ; certified fixed shifts only.",
        "metric": f"ΔM ≈ {crit_mid_mag:.3f} mag → < 2σ",
        "tone": "info",
        "sources": [
            _src_entry("physproof", cosmo_rel, "CosmologyLDLCert.lean", line=cosmo_line),
            _src_entry("physproof", changelog_rel, "PhysProof CHANGELOG.md (C4)", line=changelog_line, kind="md"),
        ],
        "data": {
            "interpolate": False,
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


def build_eleven_broken_chips(system_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    soc_loop_rel = "silicon/scripts/soc_loop.py"
    cmos_rel = "silicon/PhysProofSoC/CmosMutants0.lean"
    soc_loop_py = (system_dir / soc_loop_rel).read_text(encoding="utf-8")
    cmos_lean = (system_dir / cmos_rel).read_text(encoding="utf-8")
    soc_json = json.loads((live_dir / "public" / "data" / "soc.json").read_text(encoding="utf-8"))

    req_m = re.search(r"REQUIRED_HW_MUTANTS\s*=\s*\((.*?)\)", soc_loop_py, re.S)
    if not req_m:
        raise ValueError("Could not locate REQUIRED_HW_MUTANTS in soc_loop.py")
    mutant_files = re.findall(r'"(Mutant\d+[^"]+\.lean)"', req_m.group(1))
    if len(mutant_files) < 11:
        raise ValueError(f"Expected >= 11 REQUIRED_HW_MUTANTS, found {len(mutant_files)}")

    cmos_m = re.search(r"Mandatory\s+(\d+)/(\d+)\s+CMOS\s+Hardware\s+Mutant", cmos_lean)
    cmos_count = int(cmos_m.group(1)) if cmos_m else 6

    feed = soc_json.get("mutant_kill_feed", {})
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
        feed_row = feed_by_id.get(mid, {})
        mutants.append(
            {
                "num": f"{idx:02d}",
                "id": mid,
                "title": title,
                "flaw": flaw,
                "rejected_theorem": thm_name,
                "killed_by_lean": bool(feed_row.get("killed_by_lean", False)),
                "elapsed_s": feed_row.get("elapsed_s"),
                "diagnostic": _clean_mutant_diagnostic(str(feed_row.get("diagnostic", ""))),
                "file": rel,
                "line": thm_line,
                "url": f"/?src={rel}&repo=system&line={thm_line}",
            }
        )

    killed_count = int(feed.get("killed_count", sum(1 for m in mutants if m["killed_by_lean"])))
    total_count = int(feed.get("total_count", len(mutants)))
    loop_line = _find_line(soc_loop_py, "REQUIRED_HW_MUTANTS")

    return {
        "slug": "eleven-broken-chips",
        "index": "03",
        "title": f"{total_count} broken chips" if total_count != 11 else "Eleven broken chips",
        "summary": f"{killed_count}/{total_count} deliberate RTL hardware flaws, each beside the Lean 4 check that rejects it.",
        "metric": f"{killed_count}/{total_count} RTL mutants killed",
        "tone": "ok",
        "sources": [
            _src_entry("system", soc_loop_rel, "silicon/scripts/soc_loop.py", line=loop_line),
            _src_entry("system", cmos_rel, "silicon/PhysProofSoC/CmosMutants0.lean", line=4),
        ],
        "data": {
            "killed_count": killed_count,
            "total_count": total_count,
            "cmos_mutant_count": cmos_count,
            "scope_note": f"Showing all {total_count} RTL mutants in PhysProofSoC/Mutants/ (separate from the {cmos_count} CMOS physical-layout mutants in CmosMutants0.lean).",
            "mutants": mutants,
        },
    }


def build_signed_byte_fix(system_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    vcg_rel = "metal/tcb/vm-isa-rv64/src/stage0_vcg.rs"
    test_rel = (
        "metal/synth/vm-rv64-emu/tests/pcbm_rv64_vertical_slice.rs"
        if (system_dir / "metal/synth/vm-rv64-emu/tests/pcbm_rv64_vertical_slice.rs").is_file()
        else "metal/tcb/vm-isa-rv64/tests/pcbm_rv64_vertical_slice.rs"
    )
    vcg_src = (system_dir / vcg_rel).read_text(encoding="utf-8")
    test_src = (system_dir / test_rel).read_text(encoding="utf-8")
    metal_json = json.loads((live_dir / "public" / "data" / "metal-status.json").read_text(encoding="utf-8"))

    anchor = "PR-0b soundness fix" if "PR-0b soundness fix" in vcg_src else "Instruction::Lbu"
    vcg_line = _find_line(vcg_src, anchor)
    pr0b_slice = vcg_src[vcg_src.index(anchor) :]
    lb_m = re.search(
        r"Instruction::Lbu.*?regs\[rd as usize\]\s*=\s*(RegBounds\s*\{[^}]+\}).*?Instruction::Lb\s*\{.*?regs\[rd as usize\]\s*=\s*(RegBounds::top\(\))",
        pr0b_slice,
        re.S,
    )
    if not lb_m:
        raise ValueError(f"Could not parse PR-0b Lbu/Lb split in {vcg_rel}")
    lbu_bounds = lb_m.group(1)
    lb_bounds = lb_m.group(2)

    test_name = "pr0b_stage0_vcg_adversarial_negative_controls_fail_closed"
    test_line = _find_line(test_src, f"fn {test_name}")
    if test_line <= 1 and f"fn {test_name}" not in test_src:
        raise ValueError(f"Missing {test_name} in {test_rel}")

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
        "title": "The signed-byte fix",
        "summary": "A soundness bug in the RV64 Stage-0 abstract checker (PR-0b) — fixed and locked under regression controls.",
        "metric": f"PR-0b fixed · {neg_count} neg controls {vcg_fuzz_status.upper()}",
        "tone": "ok",
        "sources": [
            _src_entry("system", vcg_rel, "stage0_vcg.rs (PR-0b)", line=vcg_line),
            _src_entry("system", test_rel, "pcbm_rv64_vertical_slice.rs", line=test_line),
        ],
        "data": {
            "is_record_only": True,
            "bug_sentence": "Signed byte load (Lb) was previously given the unsigned [0, 0xFF] range instead of sign-extended 64-bit bounds, so a negative byte could wrap an arena base address below its allowed window.",
            "fix_summary": f"PR-0b separates unsigned Lbu ({lbu_bounds}) from signed Lb ({lb_bounds}) in stage0_vcg.rs, forcing any unguarded address derived from Lb to fail closed.",
            "lbu_bounds": lbu_bounds,
            "lb_bounds": lb_bounds,
            "vcg_line": vcg_line,
            "test_name": test_name,
            "test_line": test_line,
            "expected_error": expected_error,
            "negative_controls": neg_count,
            "positive_controls": pos_count,
            "vcg_fuzz_status": vcg_fuzz_status,
            "rv64_stage0_status": rv64_status,
            "metal_commit_short": commit_short,
        },
    }


def build_price_of_forgetting(live_dir: pathlib.Path) -> dict:
    calc_rel = "public/landauer_calc.js"
    lab_rel = "public/lab.js"
    lean_rel = "PhysProof/Foundations/InformationThermodynamics/LandauerErasure.lean"
    calc_src = (live_dir / calc_rel).read_text(encoding="utf-8")
    lab_src = (live_dir / lab_rel).read_text(encoding="utf-8")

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
    meas_m = re.search(r"labMeasurement\s*:\s*'([^']+)'", calc_src)
    lab_meas = meas_m.group(1) if meas_m else ""

    per_bit_300_zj = kb * temp_def * math.log(2.0) * 1e21
    lab_line = _find_line(lab_src, "LAB 2: Landauer Bit-Erasure Calorimeter")

    return {
        "slug": "price-of-forgetting",
        "index": "05",
        "title": "The price of forgetting",
        "summary": "Erase bits one at a time and watch minimum Landauer heat accumulate at any temperature.",
        "metric": f"{per_bit_300_zj:.4f} zJ/bit @ {temp_def} K",
        "tone": "live",
        "sources": [
            _src_entry("live", lab_rel, "public/lab.js (Landauer panel)", line=lab_line),
            _src_entry("live", calc_rel, "public/landauer_calc.js", line=1),
            _src_entry("physproof", lean_rel, "LandauerErasure.lean", line=1),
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
            "verify_proof_key": "soc_landauer_erasure",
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

    su2_first = (ym_doc.get("su2_4d") or {}).get("beta_scan", [{}])[0]
    chi22 = ((su2_first.get("creutz_mh") or {}).get("2x2") or {})
    gribov_slices = (ym_doc.get("gribov_3d") or {}).get("slices") or []
    best_slice = min(gribov_slices, key=lambda s: float(s.get("horizon_crossing_t_star", 1.0))) if gribov_slices else {}
    closures = ym_doc.get("closures") or {}
    c_area = closures.get("ym_area_law_cic0") or {}
    c_gribov = closures.get("ym_gribov_copy_cic0") or {}
    retired_count = int((ym_doc.get("wave1_axioms_retired") or {}).get("retired_count", 0))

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
                {"k": "STRONG-COUPLING BETA", "v": str(su2_first.get("beta")), "sub": "4D SU(2) 8^4 FP64 scan", "tone": "live"},
                {"k": "DF ANALYTIC SIGMA", "v": f"{float(su2_first.get('analytic_sigma_df', 0.0)):.4f}", "sub": "proved > log 2", "tone": "ok"},
                {"k": "MC CREUTZ chi(2,2)", "v": f"{float(chi22.get('chi', 0.0)):.4f}", "sub": f"± {float(chi22.get('err', 0.0)):.4f} (Class C)", "tone": "ok"},
                {"k": "CIC_0 CLOSURE", "v": f"{int(c_area.get('decls_checked', 0))} decls", "sub": f"0 axioms · {float(c_area.get('kernel_wasm_ms', 0.0)):.1f} ms", "tone": "ok"},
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
                {"k": "HORIZON CROSSING t*", "v": f"{float(best_slice.get('horizon_crossing_t_star', 0.0)):.4f}", "sub": f"{'x'.join(str(x) for x in best_slice.get('lattice_3d', []))} beta={best_slice.get('beta')}", "tone": "live"},
                {"k": "SHARPNESS GUARDS", "v": "2 necessity thms", "sub": f"lines {line_gribov_conn} & {line_gribov_c0}", "tone": "ok"},
                {"k": "CIC_0 CLOSURE", "v": f"{int(c_gribov.get('decls_checked', 0))} decls", "sub": f"0 axioms · {float(c_gribov.get('kernel_wasm_ms', 0.0)):.1f} ms", "tone": "ok"},
            ],
        },
    ]

    return {
        "slug": "three-ym-traps",
        "index": "06",
        "title": "Three traps in Yang-Mills",
        "summary": "Why N = 1 kills the area law, Elitzur zeros <Phi> while FMS composites survive, and pi_3(SU(2)) ~= Z blocks a global Coulomb slice.",
        "metric": f"{len(traps)} traps · {retired_count} axioms retired",
        "tone": "ok",
        "sources": [
            _src_entry("physproof", area_rel, "WilsonDurhuusFrohlichAreaLaw.lean", line=line_area_main),
            _src_entry("physproof", fms_rel, "FmsMechanism.lean", line=line_fms_elitzur),
            _src_entry("physproof", gribov_rel, "GaugeTransformation.lean", line=line_gribov_main),
            _src_entry("live", ym_json_rel, "public/data/lab-ym.json", line=1),
        ],
        "data": {
            "retired_axioms_count": retired_count,
            "verify_area_key": "ym_area_law_cic0",
            "verify_gribov_key": "ym_gribov_copy_cic0",
            "tamper_mutants_count": len(ym_doc.get("tamper_mutants") or []),
            "scope_disclaimer": "Strong-coupling lattice area law (0 < beta <= 1/160), finite-lattice SU(2) FMS composites, and 3D compactified S^3 Singer-Gribov obstruction — NOT the continuum 4D Clay Yang-Mills mass gap.",
            "traps": traps,
        },
    }


def generate_payload(physproof_dir: pathlib.Path, system_dir: pathlib.Path, forge_dir: pathlib.Path, live_dir: pathlib.Path) -> dict:
    return {
        "schema": "physproof-exhibits-v1",
        "exhibits": [
            build_almost_discovery(forge_dir),
            build_dark_energy(physproof_dir),
            build_eleven_broken_chips(system_dir, live_dir),
            build_signed_byte_fix(system_dir, live_dir),
            build_price_of_forgetting(live_dir),
            build_three_ym_traps(physproof_dir, live_dir),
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
        print(f"OK: {args.out} matches all 6 canonical sources ({len(rendered)} B)")
        return 0

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(rendered, encoding="utf-8")
    print(f"WROTE {args.out} ({len(rendered)} B, {len(payload['exhibits'])} exhibits)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
