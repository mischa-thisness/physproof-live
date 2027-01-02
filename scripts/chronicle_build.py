#!/usr/bin/env python3
"""Offline Epistemic Chronicle & Longitudinal History compiler and Gate 13+ validator.

Compiles `chronicle/milestones.json` + live extracted `HEAD` telemetry (`env-manifest.json`,
`soc.json`, `tags.json`, `proofs.json`, `citation-lock.json`, `meta.json`) into:
  - `<out_dir>/chronicle.json` (`schema: "ppl-chronicle-v1"`)
  - `<out_dir>/history.json` (`schema: "ppl-history-v1"`)

Strictly 100% offline and zero-PII. Imported by `scripts/extract_physproof.py` and
`scripts/verify_dossiers.py`.
"""
from __future__ import annotations

import datetime as dt
import json
import re
from pathlib import Path
from typing import Any

import empirical_grades

E_TIERS = ("E0", "E1", "E2", "E3")
E_MIG_TIERS = ("E0", "E1", "E2", "E3", "E3.5", "E4")
B_TIERS = ("B0", "B1", "B2a", "B2b", "B3")
METRIC_KEYS = (
    "dual_b3_e3",
    "b3_edges",
    "e3_modules",
    "e3_witnesses",
    "whole_headlines",
    "deep_dossiers",
    "live_axioms",
    "vendored_axioms",
    "native_decide",
    "unused_physics_hyp",
    "val_404_dois",
    "wasm_proofs",
)
TOUCHED_KEYS = (
    "added",
    "b3_promoted",
    "e3_promoted",
    "dual_b3_e3",
    "refactored_or_repaired",
    "root_gates",
)
MOD_RE = re.compile(r"^(?:PhysProof|(?:PhysProof|ClassicalInfo|QuantumInfo|EllipticPdes)(?:\.[A-Za-z0-9_']+)+)$")
SHA_RE = re.compile(r"^[0-9a-f]{7,40}$")
TAG_RE = re.compile(r"^PP-\d{4}$")
DATE_UTC_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$")
SYNTHETIC_DOI_RE = re.compile(r"^10\.0000/", re.IGNORECASE)


FEED_TAGS = ("BREAKTHROUGH", "AHA", "MEASURED", "PHYSICS", "DISPATCH")
# What an entry of the journal is about: new theorems, the chip and its system, a correction, or tools, tests and pages.
ENTRY_CLASSES = ("PROOF", "RTL", "FIX", "TOOL")


def _normalize_doi(raw: str) -> str:
    d = str(raw or "").strip()
    d = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", d, flags=re.IGNORECASE)
    d = re.sub(r"^doi:\s*", "", d, flags=re.IGNORECASE)
    return d.strip().rstrip(".").lower()


def compute_eb_matrix(
    env_doc: dict[str, Any],
    soc_doc: dict[str, Any],
    dossiers_dir: Path | None = None,
) -> dict[str, Any]:
    """Deterministically compute 4x5 (E0..E3) x (B0..B3) cell counts & non-origin module lists."""
    mod_metrics: dict[str, Any] = env_doc.get("moduleMetrics") or {}
    b3_soc = {
        str(edge.get("physproof_module") or edge.get("physproofModule"))
        for edge in (soc_doc.get("theorem_to_silicon_chain") or [])
        if edge.get("physproof_module") or edge.get("physproofModule")
    }
    l3_by_mod: dict[str, dict[str, Any]] = {}
    if dossiers_dir and dossiers_dir.is_dir():
        for dp in sorted(dossiers_dir.rglob("*.json")):
            if dp.name.startswith("schema."):
                continue
            try:
                doc = json.loads(dp.read_text(encoding="utf-8"))
                if isinstance(doc, dict) and doc.get("module"):
                    l3_by_mod[str(doc["module"])] = doc
            except Exception:
                pass

    counts: dict[str, dict[str, int]] = {e: {b: 0 for b in B_TIERS} for e in E_TIERS}
    cells: dict[str, list[str]] = {}
    dual_b3_e3_mods: list[str] = []
    e4_mods: list[str] = []

    for mod in sorted(mod_metrics.keys()):
        mm = mod_metrics[mod] or {}
        l3 = l3_by_mod.get(mod)
        raw_e = str(mm.get("empiricalTier") or "E0")
        if raw_e == "E4":
            e4_mods.append(mod)
        if raw_e in ("E4", "E3.5", "E3"):
            # This table has no rows above E3. A validation file is the test itself, so
            # it counts as E2, and the theorem that it tests counts as E3.
            e_tier = "E2" if mod.startswith("PhysProof.Validation.") else "E3"
        elif raw_e in E_TIERS:
            e_tier = raw_e
        else:
            e_tier = "E0"
        if mod in b3_soc:
            b_tier = "B3"
        elif mm.get("bridgeTier") in B_TIERS:
            b_tier = str(mm["bridgeTier"])
        elif l3 and (l3.get("bridge") or {}).get("tier") in B_TIERS:
            b_tier = str(l3["bridge"]["tier"])
        else:
            b_tier = "B0"

        counts[e_tier][b_tier] += 1
        if e_tier == "E3" and b_tier == "B3":
            dual_b3_e3_mods.append(mod)
        if not (e_tier == "E0" and b_tier == "B0"):
            cells.setdefault(f"{e_tier}:{b_tier}", []).append(mod)

    return {
        "rows": list(E_TIERS),
        "cols": list(B_TIERS),
        "total_modules": len(mod_metrics),
        "counts": counts,
        "cells": cells,
        "dual_b3_e3_modules": dual_b3_e3_mods,
        "e4_modules": e4_mods,
    }


def compute_live_head_metrics(
    *,
    env_doc: dict[str, Any],
    soc_doc: dict[str, Any],
    tags_doc: dict[str, Any],
    proofs_doc: dict[str, Any],
    lock_doc: dict[str, Any],
    meta_doc: dict[str, Any] | None = None,
    dossiers_dir: Path | None = None,
) -> dict[str, int | None]:
    """Compute live HEAD values for all 12 canonical chronicle metrics directly from artifacts.

    `unused_physics_hyp` is None if the count is missing from the metadata.
    """
    eb = compute_eb_matrix(env_doc, soc_doc, dossiers_dir)
    lock_entries: dict[str, Any] = lock_doc.get("entries") or {}
    emp_dump: dict[str, Any] = env_doc.get("empiricalDump") or {}

    # Verified E3 witnesses & modules via 4-conjunct predicate + citation lockfile
    e3_witnesses = 0
    e3_mods: set[str] = set()
    for w in empirical_grades.counted_witnesses(emp_dump.get("e3Witnesses")):
        doi_norm = _normalize_doi(w.get("doi") or "")
        ckey = f"doi:{doi_norm}" if doi_norm else ""
        lent = lock_entries.get(ckey) if ckey else None
        lock_ok = (
            bool(doi_norm)
            and not SYNTHETIC_DOI_RE.match(doi_norm)
            and isinstance(lent, dict)
            and lent.get("status") == "verified"
            and lent.get("retracted") is False
        )
        if w.get("c1Pass") and w.get("c2KernelPass") and w.get("c3Pass") and w.get("c4Pass") and lock_ok:
            e3_witnesses += 1
            e3_mods.add(str(w.get("theoryModule") or ""))

    # Validation/ 404 DOI count
    val_404 = 0
    for ent in lock_entries.values():
        if isinstance(ent, dict) and "validation" in (ent.get("stores") or []):
            if str(ent.get("status") or "") == "not_found":
                val_404 += 1

    # Headline scopes (whole count)
    scopes = tags_doc.get("scopes") or env_doc.get("headlineScopes") or []
    whole_headlines = sum(1 for sc in scopes if str(sc.get("grade") or "") == "whole")

    # Deep dossiers count
    if dossiers_dir and dossiers_dir.is_dir():
        deep_dossiers = sum(1 for p in dossiers_dir.rglob("*.json") if not p.name.startswith("schema."))
    else:
        deep_dossiers = int(env_doc.get("deepDossierCount") or 0)

    # Axioms & trust surface
    ax = env_doc.get("axioms") or {}
    live_axioms = int(ax.get("liveProjectAxiomsCount") or 0)
    vendored_axioms = int(ax.get("vendoredAxiomsCount") or 0)

    pp_trust = ((meta_doc or {}).get("trust_surface") or {}).get("physproof") or {}
    native_decide = int(
        pp_trust.get("native_decide_hits")
        if pp_trust.get("native_decide_hits") is not None
        else (ax.get("nativeDecideAuxCount") or 0)
    )
    unused_phys = int(pp_trust["unused_physics_hyp"]) if pp_trust.get("unused_physics_hyp") is not None else None

    b3_edges = len(soc_doc.get("theorem_to_silicon_chain") or [])
    wasm_proofs = len(proofs_doc.get("proofs") or [])

    return {
        "dual_b3_e3": len(eb["dual_b3_e3_modules"]),
        "b3_edges": b3_edges,
        "e3_modules": len(e3_mods),
        "e3_witnesses": e3_witnesses,
        "whole_headlines": whole_headlines,
        "deep_dossiers": deep_dossiers,
        "live_axioms": live_axioms,
        "vendored_axioms": vendored_axioms,
        "native_decide": native_decide,
        "unused_physics_hyp": unused_phys,
        "val_404_dois": val_404,
        "wasm_proofs": wasm_proofs,
    }


def validate_chronicle_source(doc: Any, label: str = "chronicle/milestones.json") -> list[str]:
    """Deterministic zero-dependency validator matching `chronicle/schema.v1.json` 1:1."""
    errs: list[str] = []
    if not isinstance(doc, dict):
        return [f"{label}: root must be an object"]
    req_root = {"schema", "baseline", "milestones", "vertical_threads"}
    opt_root = {"open_expeditions"}
    if not req_root.issubset(doc.keys()) or not set(doc.keys()).issubset(req_root | opt_root):
        return [f"{label}: root keys must be {sorted(req_root)} (+ optional {sorted(opt_root)}), got {sorted(doc.keys())}"]
    if doc.get("schema") != "ppl-chronicle-src-v1":
        errs.append(f"{label}: schema must be 'ppl-chronicle-src-v1'")

    def check_metrics(obj: Any, ctx: str, allow_neg: bool = False) -> None:
        if not isinstance(obj, dict) or set(obj.keys()) != set(METRIC_KEYS):
            errs.append(f"{ctx}: keys must equal {list(METRIC_KEYS)}")
            return
        for k, v in obj.items():
            if k in ("e3_modules", "e3_witnesses") and v is None:
                continue
            if not isinstance(v, int) or isinstance(v, bool):
                errs.append(f"{ctx}.{k}: must be integer")
            elif not allow_neg and v < 0:
                errs.append(f"{ctx}.{k}: must be >= 0")

    base = doc.get("baseline")
    req_base = {"id", "short_label", "date_utc", "physproof_sha", "system_sha", "live_sha", "toolchain", "metrics"}
    if not isinstance(base, dict) or set(base.keys()) != req_base:
        errs.append(f"{label}.baseline: invalid keys")
    else:
        if not DATE_UTC_RE.match(str(base.get("date_utc") or "")):
            errs.append(f"{label}.baseline.date_utc: invalid ISO-8601 UTC timestamp")
        if not SHA_RE.match(str(base.get("physproof_sha") or "")):
            errs.append(f"{label}.baseline.physproof_sha: invalid sha")
        check_metrics(base.get("metrics"), f"{label}.baseline.metrics", allow_neg=False)

    milestones = doc.get("milestones")
    if not isinstance(milestones, list) or len(milestones) < 6:
        errs.append(f"{label}.milestones: must be array with >= 6 milestones")
    else:
        seen_ids: set[str] = set()
        prev_date: str | None = None
        req_m = {
            "id", "short_label", "date_utc", "class", "title", "summary", "commits", "toolchain",
            "worker_rev", "audit_verdict", "metrics", "deltas", "touched_modules",
            "pp_tags", "rtl_blocks", "eb_migrations", "adversarial_audit_catches",
        }
        opt_m = {"links", "feed"}
        valid_link_kinds = {"article", "verify", "lab", "soc", "os", "engine"}
        valid_link_repos = {"physproof", "system", "live", "forge", "metal"}
        for i, m in enumerate(milestones):
            ctx = f"{label}.milestones[{i}]"
            if not isinstance(m, dict) or (set(m.keys()) - opt_m) != req_m:
                errs.append(f"{ctx}: invalid keys")
                continue
            mid = str(m["id"])
            if mid in seen_ids:
                errs.append(f"{ctx}: duplicate id {mid!r}")
            seen_ids.add(mid)
            d_utc = str(m["date_utc"])
            if not DATE_UTC_RE.match(d_utc):
                errs.append(f"{ctx}.date_utc: invalid timestamp {d_utc!r}")
            elif prev_date is not None and d_utc > prev_date:
                errs.append(f"{ctx}.date_utc: milestones must be in reverse-chronological order ({d_utc} > {prev_date})")
            prev_date = d_utc

            cm = m["commits"]
            if not isinstance(cm, dict) or set(cm.keys()) != {"physproof", "physproof_system", "physproof_live"}:
                errs.append(f"{ctx}.commits: invalid keys")
            else:
                if not SHA_RE.match(str(cm["physproof"] or "")):
                    errs.append(f"{ctx}.commits.physproof: invalid SHA")
                if cm["physproof_system"] is not None and not SHA_RE.match(str(cm["physproof_system"])):
                    errs.append(f"{ctx}.commits.physproof_system: invalid SHA")
                if not SHA_RE.match(str(cm["physproof_live"] or "")):
                    errs.append(f"{ctx}.commits.physproof_live: invalid SHA")

            av = m["audit_verdict"]
            if not isinstance(av, dict) or set(av.keys()) != {"status", "lean_audit", "escape_hatches", "print_axioms"}:
                errs.append(f"{ctx}.audit_verdict: invalid keys")
            elif av.get("status") != "PASS" or av.get("escape_hatches") != 0:
                errs.append(f"{ctx}.audit_verdict: must have status='PASS' and escape_hatches=0")

            if m["class"] not in ENTRY_CLASSES:
                errs.append(f"{ctx}.class: must be one of {', '.join(ENTRY_CLASSES)}")

            # The entry in the live feed, in plain words: a title and one or two sentences.
            feed = m.get("feed")
            if feed is not None:
                if not isinstance(feed, dict) or set(feed.keys()) != {"tag", "title", "text"}:
                    errs.append(f"{ctx}.feed: must have tag, title and text")
                elif feed["tag"] not in FEED_TAGS:
                    errs.append(f"{ctx}.feed.tag: must be one of {', '.join(FEED_TAGS)}")
                elif not (0 < len(str(feed["title"])) <= 110 and 0 < len(str(feed["text"])) <= 260):
                    errs.append(f"{ctx}.feed: the title may have 110 characters and the text 260")

            check_metrics(m["metrics"], f"{ctx}.metrics", allow_neg=False)
            check_metrics(m["deltas"], f"{ctx}.deltas", allow_neg=True)

            tm = m["touched_modules"]
            if not isinstance(tm, dict) or set(tm.keys()) != set(TOUCHED_KEYS):
                errs.append(f"{ctx}.touched_modules: invalid keys")
            else:
                for tk in TOUCHED_KEYS:
                    vals = tm[tk]
                    if not isinstance(vals, list) or not all(isinstance(x, str) and MOD_RE.match(x) for x in vals):
                        errs.append(f"{ctx}.touched_modules.{tk}: invalid module path list")

            if not isinstance(m["pp_tags"], list) or not all(isinstance(x, str) and TAG_RE.match(x) for x in m["pp_tags"]):
                errs.append(f"{ctx}.pp_tags: invalid PP-XXXX list")
            if not isinstance(m["rtl_blocks"], list) or not all(isinstance(x, str) and x for x in m["rtl_blocks"]):
                errs.append(f"{ctx}.rtl_blocks: invalid RTL block list")

            for j, mig in enumerate(m["eb_migrations"]):
                if not isinstance(mig, dict) or set(mig.keys()) != {"module", "from_e", "from_b", "to_e", "to_b", "note"}:
                    errs.append(f"{ctx}.eb_migrations[{j}]: invalid keys")
                else:
                    if not MOD_RE.match(str(mig["module"])):
                        errs.append(f"{ctx}.eb_migrations[{j}].module: invalid module")
                    if mig["from_e"] not in E_MIG_TIERS or mig["to_e"] not in E_MIG_TIERS:
                        errs.append(f"{ctx}.eb_migrations[{j}]: invalid E tier")
                    if mig["from_b"] not in B_TIERS or mig["to_b"] not in B_TIERS:
                        errs.append(f"{ctx}.eb_migrations[{j}]: invalid B tier")

            for j, ac in enumerate(m["adversarial_audit_catches"]):
                if not isinstance(ac, dict) or set(ac.keys()) != {
                    "id", "title", "module", "severity", "caught_before_merge", "rejected_shortcut", "kernel_fix"
                }:
                    errs.append(f"{ctx}.adversarial_audit_catches[{j}]: invalid keys")
                elif not MOD_RE.match(str(ac["module"])):
                    errs.append(f"{ctx}.adversarial_audit_catches[{j}].module: invalid module")

            if "links" in m:
                if not isinstance(m["links"], list):
                    errs.append(f"{ctx}.links: must be a list")
                else:
                    for j, lk in enumerate(m["links"]):
                        if not isinstance(lk, dict) or not {"kind", "label", "target"}.issubset(lk.keys()) or not set(lk.keys()).issubset({"kind", "label", "target", "repo"}):
                            errs.append(f"{ctx}.links[{j}]: invalid keys")
                        elif lk.get("kind") not in valid_link_kinds:
                            errs.append(f"{ctx}.links[{j}].kind: invalid kind {lk.get('kind')!r}")
                        elif lk.get("kind") == "article" and lk.get("repo") not in valid_link_repos:
                            errs.append(f"{ctx}.links[{j}].repo: article link requires valid repo")

    threads = doc.get("vertical_threads")
    if not isinstance(threads, list) or len(threads) < 3:
        errs.append(f"{label}.vertical_threads: must have >= 3 L6->L0 threads")
    else:
        req_t = {
            "id", "bridge_num", "pp_tag", "title", "tier_badge", "dual_grounded",
            "theory_module", "bridge_module", "rtl_block", "proof_key", "layers",
        }
        for i, th in enumerate(threads):
            ctx = f"{label}.vertical_threads[{i}]"
            if not isinstance(th, dict) or set(th.keys()) != req_t:
                errs.append(f"{ctx}: invalid keys")
                continue
            if not TAG_RE.match(str(th["pp_tag"])):
                errs.append(f"{ctx}.pp_tag: invalid tag")
            for mk in ("theory_module", "bridge_module"):
                if not MOD_RE.match(str(th[mk])):
                    errs.append(f"{ctx}.{mk}: invalid module")
            if not isinstance(th["layers"], list) or len(th["layers"]) < 4:
                errs.append(f"{ctx}.layers: must have >= 4 layers")

    if "open_expeditions" in doc:
        exps = doc.get("open_expeditions")
        if not isinstance(exps, list):
            errs.append(f"{label}.open_expeditions: must be an array")
        else:
            seen_eids: set[str] = set()
            req_e = {"id", "kind", "status", "title", "repo", "issue", "wave", "summary", "done", "remaining"}
            opt_e = {"links"}
            valid_ekinds = {"expedition", "wave", "side_quest", "milestone", "council_revisit"}
            valid_estats = {"active", "next", "gated", "planned", "council"}
            valid_erepos = {"PhysProof", "physproof-system", "physproof-live", "physproof-forge"}
            valid_lkinds = {"article", "verify", "lab", "soc", "os"}
            valid_lrepos = {"physproof", "system", "live", "forge", "metal"}
            issue_re = re.compile(r"^[A-Za-z0-9_-]+#\d+$")
            for i, ex in enumerate(exps):
                ctx = f"{label}.open_expeditions[{i}]"
                if not isinstance(ex, dict) or (set(ex.keys()) - opt_e) != req_e:
                    errs.append(f"{ctx}: invalid keys")
                    continue
                eid = str(ex["id"])
                if eid in seen_eids:
                    errs.append(f"{ctx}: duplicate id {eid!r}")
                seen_eids.add(eid)
                if ex.get("kind") not in valid_ekinds:
                    errs.append(f"{ctx}.kind: invalid kind {ex.get('kind')!r}")
                if ex.get("status") not in valid_estats:
                    errs.append(f"{ctx}.status: invalid status {ex.get('status')!r}")
                if ex.get("repo") not in valid_erepos:
                    errs.append(f"{ctx}.repo: invalid repo {ex.get('repo')!r}")
                if not issue_re.match(str(ex.get("issue") or "")):
                    errs.append(f"{ctx}.issue: invalid issue ref {ex.get('issue')!r}")
                if "links" in ex:
                    if not isinstance(ex["links"], list):
                        errs.append(f"{ctx}.links: must be a list")
                    else:
                        for j, lk in enumerate(ex["links"]):
                            if not isinstance(lk, dict) or not {"kind", "label", "target"}.issubset(lk.keys()) or not set(lk.keys()).issubset({"kind", "label", "target", "repo"}):
                                errs.append(f"{ctx}.links[{j}]: invalid keys")
                            elif lk.get("kind") not in valid_lkinds:
                                errs.append(f"{ctx}.links[{j}].kind: invalid kind {lk.get('kind')!r}")
                            elif lk.get("kind") == "article" and lk.get("repo") not in valid_lrepos:
                                errs.append(f"{ctx}.links[{j}].repo: article link requires valid repo")

    return errs


def verify_chronicle_against_corpus(
    *,
    chronicle_src_path: Path,
    env_doc: dict[str, Any],
    soc_doc: dict[str, Any],
    tags_doc: dict[str, Any],
    proofs_doc: dict[str, Any],
    lock_doc: dict[str, Any],
    meta_doc: dict[str, Any] | None = None,
    dossiers_dir: Path | None = None,
    compiled_chronicle_path: Path | None = None,
    compiled_history_path: Path | None = None,
) -> list[str]:
    """Gate 13 & Gate 14: verify chronicle source & compiled JSON artifacts against live corpus truth."""
    errors: list[str] = []
    if not chronicle_src_path.is_file():
        return [f"[Gate 13] Missing chronicle source file: {chronicle_src_path}"]

    try:
        src = json.loads(chronicle_src_path.read_text(encoding="utf-8"))
    except Exception as exc:
        return [f"[Gate 13] Invalid JSON in {chronicle_src_path}: {exc}"]

    s_errs = validate_chronicle_source(src)
    if s_errs:
        return [f"[Gate 13] {e}" for e in s_errs]

    mod_set = set((env_doc.get("moduleMetrics") or {}).keys())
    tag_set = {str(t.get("id")) for t in (tags_doc.get("tags") or []) if t.get("id")}
    rtl_set = {
        str(e.get("block")) for e in (soc_doc.get("theorem_to_silicon_chain") or []) if e.get("block")
    } | {
        str(p.get("module")) for p in (soc_doc.get("pareto_frontier") or []) if p.get("module")
    }
    proof_key_set = {str(p.get("key")) for p in (proofs_doc.get("proofs") or []) if p.get("key")}

    # Cross-check every module, PP-XXXX tag, and RTL block in every milestone
    for m in src["milestones"]:
        mid = m["id"]
        for tk in TOUCHED_KEYS:
            for mod in m["touched_modules"][tk]:
                if mod not in mod_set:
                    errors.append(f"[Gate 13] milestone {mid}: touched_modules.{tk} module {mod!r} absent from env-manifest.json")
        for mig in m["eb_migrations"]:
            if mig["module"] not in mod_set:
                errors.append(f"[Gate 13] milestone {mid}: eb_migrations module {mig['module']!r} absent from env-manifest.json")
        for ac in m["adversarial_audit_catches"]:
            if ac["module"] not in mod_set:
                errors.append(f"[Gate 13] milestone {mid}: audit catch module {ac['module']!r} absent from env-manifest.json")
        for tag in m["pp_tags"]:
            if tag not in tag_set:
                errors.append(f"[Gate 13] milestone {mid}: pp_tag {tag!r} absent from tags.json")
        for blk in m["rtl_blocks"]:
            if blk not in rtl_set:
                errors.append(f"[Gate 13] milestone {mid}: rtl_block {blk!r} absent from soc.json")
        for lk in m.get("links") or []:
            lkind = lk.get("kind")
            ltgt = str(lk.get("target") or "")
            if lkind == "verify" and ltgt not in proof_key_set:
                errors.append(f"[Gate 13] milestone {mid}: link verify target {ltgt!r} absent from proofs.json")
            elif lkind == "soc" and ltgt and ltgt != "soc" and ltgt not in rtl_set:
                errors.append(f"[Gate 13] milestone {mid}: link soc target {ltgt!r} absent from soc.json")
            elif lkind == "lab" and ltgt not in {"law", "which", "doors", "tent", "cliff", "bell", "pi", "zeta", "silicon", "quest", "sweep", "gap", "magic", "ym", "core", "cone", "influence", "antiparticles", "noise", "regime", "bits", "sixj", "foam", "sprinkle", "posets", "real", "chain", "order", "omnibus", "campaigns", "v2"}:
                errors.append(f"[Gate 13] milestone {mid}: link lab target {ltgt!r} invalid")
            elif lkind == "engine" and ltgt not in {"propose", "refute", "prove", "audit", "attack", "admit"}:
                errors.append(f"[Gate 13] milestone {mid}: link engine target {ltgt!r} invalid")
            elif lkind == "article" and not ltgt.endswith(".md"):
                errors.append(f"[Gate 13] milestone {mid}: link article target {ltgt!r} must end with .md")

    # Cross-check every vertical L6->L0 thread
    for th in src["vertical_threads"]:
        tid = th["id"]
        if th["pp_tag"] not in tag_set:
            errors.append(f"[Gate 13] vertical_thread {tid}: pp_tag {th['pp_tag']!r} absent from tags.json")
        for mk in ("theory_module", "bridge_module"):
            if th[mk] not in mod_set:
                errors.append(f"[Gate 13] vertical_thread {tid}: {mk} {th[mk]!r} absent from env-manifest.json")
        if th["rtl_block"] not in rtl_set:
            errors.append(f"[Gate 13] vertical_thread {tid}: rtl_block {th['rtl_block']!r} absent from soc.json")
        if th["proof_key"] not in proof_key_set:
            errors.append(f"[Gate 13] vertical_thread {tid}: proof_key {th['proof_key']!r} absent from proofs.json")
        for ly in th["layers"]:
            if ly["jump_kind"] == "module" and ly["jump_target"] not in mod_set:
                errors.append(f"[Gate 13] vertical_thread {tid}: layer jump module {ly['jump_target']!r} absent")
            elif ly["jump_kind"] == "soc" and ly["jump_target"] not in rtl_set:
                errors.append(f"[Gate 13] vertical_thread {tid}: layer jump rtl_block {ly['jump_target']!r} absent")
            elif ly["jump_kind"] == "verify" and ly["jump_target"] not in proof_key_set:
                errors.append(f"[Gate 13] vertical_thread {tid}: layer jump proof_key {ly['jump_target']!r} absent")

    # Cross-check optional open_expeditions links against live corpus artifacts
    for ex in src.get("open_expeditions") or []:
        eid = ex["id"]
        for lk in ex.get("links") or []:
            lkind = lk.get("kind")
            ltgt = str(lk.get("target") or "")
            if lkind == "verify" and ltgt not in proof_key_set:
                errors.append(f"[Gate 13] open_expedition {eid}: link verify target {ltgt!r} absent from proofs.json")
            elif lkind == "soc" and ltgt and ltgt != "soc" and ltgt not in rtl_set:
                errors.append(f"[Gate 13] open_expedition {eid}: link soc target {ltgt!r} absent from soc.json")
            elif lkind == "lab" and ltgt not in {"law", "which", "doors", "tent", "cliff", "bell", "pi", "zeta", "silicon", "quest", "sweep", "gap", "magic", "ym", "core", "cone", "influence", "antiparticles", "noise", "regime", "bits", "sixj", "foam", "sprinkle", "posets", "real", "chain", "order", "omnibus", "campaigns", "v2"}:
                errors.append(f"[Gate 13] open_expedition {eid}: link lab target {ltgt!r} invalid")
            elif lkind == "article" and not ltgt.endswith(".md"):
                errors.append(f"[Gate 13] open_expedition {eid}: link article target {ltgt!r} must end with .md")

    # Cross-check latest milestone metrics against live compiled HEAD corpus truth
    live_metrics = compute_live_head_metrics(
        env_doc=env_doc,
        soc_doc=soc_doc,
        tags_doc=tags_doc,
        proofs_doc=proofs_doc,
        lock_doc=lock_doc,
        meta_doc=meta_doc,
        dossiers_dir=dossiers_dir,
    )
    # Cross-check latest milestone metrics against live compiled HEAD corpus truth:
    # positive progress metrics may advance monotonically beyond the latest curated milestone
    # (triggering auto-journal dispatches in sync-corpus), while any regression or trust-debt
    # increase hard-fails Gate 13.
    head_ms = src["milestones"][0]
    pos_progress_keys = {
        "dual_b3_e3",
        "b3_edges",
        "e3_modules",
        "e3_witnesses",
        "whole_headlines",
        "deep_dossiers",
        "wasm_proofs",
    }
    debt_keys = {
        "live_axioms",
        "vendored_axioms",
        "native_decide",
        "unused_physics_hyp",
        "val_404_dois",
    }
    for k in METRIC_KEYS:
        exp_val = live_metrics[k]
        got_val = head_ms["metrics"][k]
        if exp_val is None:
            errors.append(f"[Gate 13] metric {k} is missing in the live corpus")
        elif k in pos_progress_keys:
            if exp_val < got_val:
                errors.append(
                    f"[Gate 13] HEAD milestone ({head_ms['id']}) metric {k}={got_val} regressed in live corpus ({exp_val})"
                )
        elif k in debt_keys:
            if exp_val > got_val:
                errors.append(
                    f"[Gate 13] HEAD milestone ({head_ms['id']}) debt metric {k}={got_val} increased in live corpus ({exp_val})"
                )
        elif got_val != exp_val:
            errors.append(
                f"[Gate 13] HEAD milestone ({head_ms['id']}) metric {k}={got_val} contradicts live corpus truth ({exp_val})"
            )

    # Gate 14: Verify compiled chronicle.json & history.json if present
    eb_live = compute_eb_matrix(env_doc, soc_doc, dossiers_dir)
    if compiled_chronicle_path and compiled_chronicle_path.is_file():
        try:
            cdoc = json.loads(compiled_chronicle_path.read_text(encoding="utf-8"))
            if cdoc.get("schema") != "ppl-chronicle-v1":
                errors.append(f"[Gate 14] chronicle.json schema must be 'ppl-chronicle-v1', got {cdoc.get('schema')!r}")
            eb_c = cdoc.get("eb_matrix") or {}
            if eb_c.get("counts") != eb_live["counts"]:
                errors.append("[Gate 14] chronicle.json eb_matrix.counts drifted from live env-manifest + soc.json")
            if eb_c.get("dual_b3_e3_modules") != eb_live["dual_b3_e3_modules"]:
                errors.append("[Gate 14] chronicle.json dual_b3_e3_modules drifted from live corpus")
            if (cdoc.get("head") or {}).get("metrics") != live_metrics:
                errors.append("[Gate 14] chronicle.json head.metrics drifted from live corpus")
        except Exception as exc:
            errors.append(f"[Gate 14] Invalid compiled chronicle.json: {exc}")

    if compiled_history_path and compiled_history_path.is_file():
        try:
            hdoc = json.loads(compiled_history_path.read_text(encoding="utf-8"))
            if hdoc.get("schema") != "ppl-history-v1":
                errors.append(f"[Gate 14] history.json schema must be 'ppl-history-v1', got {hdoc.get('schema')!r}")
            pts = hdoc.get("points") or []
            if len(pts) < 7:
                errors.append(f"[Gate 14] history.json must contain >= 7 verified points, got {len(pts)}")
            else:
                for idx in range(1, len(pts)):
                    if str(pts[idx].get("date_utc") or "") < str(pts[idx - 1].get("date_utc") or ""):
                        errors.append(f"[Gate 14] history.json points not chronologically ordered at index {idx}")
                last_m = (pts[-1].get("metrics") or {})
                for k in METRIC_KEYS:
                    if last_m.get(k) != live_metrics[k]:
                        errors.append(
                            f"[Gate 14] history.json latest point metric {k}={last_m.get(k)} != live corpus ({live_metrics[k]})"
                        )
        except Exception as exc:
            errors.append(f"[Gate 14] Invalid compiled history.json: {exc}")

    return errors


AUTO_DISPATCH_RULES: tuple[tuple[str, str, bool, str, str], ...] = (
    ("dual_b3_e3", "Dual B3+E3 Crown", True, "milestone_jump", "Dual silicon + lab crown promoted"),
    ("b3_edges", "B3 Silicon Edges", True, "threshold_hit", "Silicon RTL bridge expanded"),
    ("e3_modules", "E3 Lab Modules", True, "threshold_hit", "Empirical lab witness coverage expanded"),
    ("wasm_proofs", "Wasm Proofs", True, "threshold_hit", "Independent nanoda_lib Wasm proof closures expanded"),
    ("whole_headlines", "WHOLE Headlines", True, "threshold_hit", "Full-strength headline theorems promoted"),
    ("deep_dossiers", "Deep Dossiers", True, "threshold_hit", "Curated split-trust research dossiers expanded"),
    ("live_axioms", "Project Axioms", False, "threshold_hit", "Project axiom debt reduced"),
    ("vendored_axioms", "Vendored Axioms", False, "threshold_hit", "Vendored axiom debt eliminated"),
    ("native_decide", "native_decide", False, "threshold_hit", "Trusted native_decide reliance reduced"),
    ("unused_physics_hyp", "unusedPhysHyp", False, "threshold_hit", "Unused physics hypotheses cleaned"),
    ("val_404_dois", "Val 404 DOIs", False, "threshold_hit", "Broken citation DOIs resolved"),
)


def compute_auto_dispatches(points: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Deterministically synthesize Gate-13-grounded auto-journal dispatches from history.json points."""
    ordered = sorted(points, key=lambda r: (str(r.get("date_utc") or ""), str(r.get("id") or "")))
    dispatches: list[dict[str, Any]] = []
    prev_metrics: dict[str, Any] | None = None
    for pt in ordered:
        metrics = pt.get("metrics") if isinstance(pt.get("metrics"), dict) else {}
        if pt.get("source") == "sync-corpus" and prev_metrics is not None:
            deltas: dict[str, int] = {}
            highlights: list[str] = []
            best_title = ""
            severity = "corpus_sync"
            trigger = "corpus_sync"
            for key, label, pos_good, rule_sev, headline in AUTO_DISPATCH_RULES:
                cur_v = metrics.get(key)
                prv_v = prev_metrics.get(key)
                if isinstance(cur_v, (int, float)) and isinstance(prv_v, (int, float)):
                    diff = int(cur_v - prv_v)
                    if diff != 0:
                        deltas[key] = diff
                        good = (diff > 0) if pos_good else (diff < 0)
                        sign = f"+{diff}" if diff > 0 else str(diff)
                        highlights.append(f"{sign} {label} ({int(cur_v)})")
                        if good:
                            if not best_title or rule_sev == "milestone_jump":
                                best_title = headline
                            if rule_sev == "milestone_jump":
                                severity = "milestone_jump"
                                trigger = "milestone_threshold"
                            elif severity != "milestone_jump":
                                severity = "threshold_hit"
                                trigger = "epistemic_threshold"
            sha_short = str(pt.get("physproof_sha") or pt.get("label") or "")[:7]
            if not best_title:
                if highlights:
                    best_title = f"Corpus checkpoint {sha_short} — metrics changed"
                else:
                    best_title = f"Corpus sync {sha_short}"
            # This text is written before the gates run, so it must not say that they passed.
            if highlights:
                summary = f"PhysProof commit {sha_short}: {', '.join(highlights[:4])}."
            else:
                summary = (
                    f"PhysProof commit {sha_short} has "
                    f"{int(metrics.get('dual_b3_e3', 0))} Dual B3+E3 crowns, {int(metrics.get('e3_modules', 0))} E3 modules, "
                    f"{int(metrics.get('b3_edges', 0))} B3 silicon edges, and {int(metrics.get('wasm_proofs', 0))} Wasm proofs."
                )
            dispatches.append(
                {
                    "id": f"dispatch-{pt.get('id') or sha_short}",
                    "date_utc": str(pt.get("date_utc") or ""),
                    "physproof_sha": str(pt.get("physproof_sha") or ""),
                    "system_sha": pt.get("system_sha"),
                    "label": sha_short,
                    "trigger": trigger,
                    "severity": severity,
                    "title": best_title,
                    "summary": summary,
                    "deltas": deltas,
                    "metrics": dict(metrics),
                }
            )
        if metrics:
            prev_metrics = metrics
    dispatches.reverse()
    return dispatches


def build_chronicle_and_history(
    *,
    chronicle_src_path: Path,
    out_dir: Path,
    head_sha: str,
    head_ts: int,
    toolchain: str,
    env_doc: dict[str, Any],
    soc_doc: dict[str, Any],
    tags_doc: dict[str, Any],
    proofs_doc: dict[str, Any],
    lock_doc: dict[str, Any],
    meta_doc: dict[str, Any],
    dossiers_dir: Path | None = None,
    existing_history_path: Path | None = None,
    system_sha: str | None = None,
) -> dict[str, Any]:
    """Compile `public/data/chronicle.json` and seed/append `public/data/history.json`."""
    src = json.loads(chronicle_src_path.read_text(encoding="utf-8"))
    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    head_date_utc = (
        dt.datetime.fromtimestamp(head_ts, tz=dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if head_ts > 0
        else now_utc
    )

    eb = compute_eb_matrix(env_doc, soc_doc, dossiers_dir)
    live_metrics = compute_live_head_metrics(
        env_doc=env_doc,
        soc_doc=soc_doc,
        tags_doc=tags_doc,
        proofs_doc=proofs_doc,
        lock_doc=lock_doc,
        meta_doc=meta_doc,
        dossiers_dir=dossiers_dir,
    )
    sys_sha_eff = (system_sha or str(soc_doc.get("head_sha") or "")).strip() or None

    # Seed chronological verified points from baseline + milestones (oldest -> newest)
    seeded: list[dict[str, Any]] = []
    base = src["baseline"]
    seeded.append(
        {
            "id": base["id"],
            "label": base["short_label"],
            "date_utc": base["date_utc"],
            "physproof_sha": base["physproof_sha"],
            "system_sha": base["system_sha"],
            "source": "milestone",
            "metrics": dict(base["metrics"]),
        }
    )
    for m in reversed(src["milestones"]):
        seeded.append(
            {
                "id": m["id"],
                "label": m["short_label"],
                "date_utc": m["date_utc"],
                "physproof_sha": m["commits"]["physproof"],
                "system_sha": m["commits"]["physproof_system"],
                "source": "milestone",
                "metrics": dict(m["metrics"]),
            }
        )

    def dedupe_key(pt: dict[str, Any]) -> tuple[str, str]:
        p = str(pt.get("physproof_sha") or "")[:12]
        s = str(pt.get("system_sha") or "")[:12]
        return (p, s)

    # Preserve any previously appended live CI points from existing history.json
    merged_by_key: dict[tuple[str, str], dict[str, Any]] = {}
    ordered_keys: list[tuple[str, str]] = []

    def upsert_point(pt: dict[str, Any], prefer_new: bool = False) -> None:
        k = dedupe_key(pt)
        if k not in merged_by_key:
            merged_by_key[k] = pt
            ordered_keys.append(k)
        elif prefer_new:
            merged_by_key[k] = pt

    for pt in seeded:
        upsert_point(pt, prefer_new=True)

    # Load existing live history (explicit --existing-history, out_dir/history.json, and repo baseline)
    # without breaking on the first file so transient R2 fetch misses never drop historical CI checkpoints.
    # A history that is there but can't be read stops the build: the shorter list would replace the live one.
    if existing_history_path and not existing_history_path.is_file():
        raise SystemExit(f"The existing history {existing_history_path} is missing.")
    repo_hist_fallback = chronicle_src_path.parent.parent / "public" / "data" / "history.json"
    for cand in (existing_history_path, out_dir / "history.json", repo_hist_fallback):
        if cand and cand.is_file():
            try:
                old_h = json.loads(cand.read_text(encoding="utf-8-sig"))
            except ValueError as exc:
                raise SystemExit(f"The existing history {cand} is not valid JSON: {exc}") from exc
            if not isinstance(old_h, dict) or old_h.get("schema") != "ppl-history-v1" or not isinstance(old_h.get("points"), list):
                raise SystemExit(f"The existing history {cand} is not a ppl-history-v1 file with a list of points.")
            for pt in old_h["points"]:
                if isinstance(pt, dict) and pt.get("physproof_sha") and isinstance(pt.get("metrics"), dict):
                    # Keep curated milestones authoritative; preserve CI-appended commits
                    if pt.get("source") != "milestone":
                        upsert_point(pt, prefer_new=False)

    # Idempotently append live HEAD commit (deduped by physproof_sha + system_sha)
    # when CI supplies --existing-history or when live metrics advance past milestones[0].
    latest_ms_metrics = src["milestones"][0]["metrics"]
    latest_ms_key = dedupe_key(seeded[-1])
    head_key = (head_sha[:12], (sys_sha_eff or "")[:12])
    latest_ms_date = str(seeded[-1].get("date_utc") or "")
    live_pt_date = max(head_date_utc, latest_ms_date, now_utc) if live_metrics != latest_ms_metrics else head_date_utc
    if head_key != latest_ms_key and (existing_history_path is not None or live_metrics != latest_ms_metrics):
        upsert_point(
            {
                "id": f"ci-{head_sha[:8]}",
                "label": head_sha[:7],
                "date_utc": live_pt_date,
                "physproof_sha": head_sha,
                "system_sha": sys_sha_eff,
                "source": "sync-corpus",
                "metrics": live_metrics,
            },
            prefer_new=True,
        )
    elif head_key == latest_ms_key and live_metrics != latest_ms_metrics:
        merged_by_key[latest_ms_key] = {**merged_by_key[latest_ms_key], "metrics": live_metrics}

    points = [merged_by_key[k] for k in ordered_keys]
    points.sort(key=lambda r: (str(r.get("date_utc") or ""), str(r.get("id") or "")))
    auto_dispatches = compute_auto_dispatches(points)

    chronicle_out = {
        "schema": "ppl-chronicle-v1",
        "generated_at_utc": now_utc,
        "head": {
            "physproof_sha": head_sha,
            "system_sha": sys_sha_eff,
            "date_utc": head_date_utc,
            "toolchain": toolchain,
            "metrics": live_metrics,
        },
        "eb_matrix": eb,
        "milestones": src["milestones"],
        "open_expeditions": src.get("open_expeditions") or [],
        "auto_dispatches": auto_dispatches,
        "vertical_threads": src["vertical_threads"],
        # How far each numbered theorem of an entry reaches, for the marks in its row.
        "pp_scope": {
            t["id"]: t["scope"]["grade"]
            for t in tags_doc.get("tags") or []
            if t.get("scope") and any(t["id"] in m["pp_tags"] for m in src["milestones"])
        },
    }
    chron_json = json.dumps(chronicle_out, separators=(",", ":"), ensure_ascii=False) + "\n"
    (out_dir / "chronicle.json").write_text(chron_json, encoding="utf-8", newline="\n")

    history_out = {
        "schema": "ppl-history-v1",
        "generated_at_utc": now_utc,
        "head_sha": head_sha,
        "system_sha": sys_sha_eff,
        "points": points,
    }
    hist_json = json.dumps(history_out, separators=(",", ":"), ensure_ascii=False) + "\n"
    (out_dir / "history.json").write_text(hist_json, encoding="utf-8", newline="\n")

    return {
        "chronicle_bytes": len(chron_json.encode("utf-8")),
        "history_bytes": len(hist_json.encode("utf-8")),
        "milestone_count": len(src["milestones"]),
        "open_expedition_count": len(src.get("open_expeditions") or []),
        "auto_dispatch_count": len(auto_dispatches),
        "history_points": len(points),
        "dual_b3_e3_count": len(eb["dual_b3_e3_modules"]),
    }
