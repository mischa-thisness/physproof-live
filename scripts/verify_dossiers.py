#!/usr/bin/env python3
"""Hybrid 1C Citation Lockfile Refresher + 14-Gate Offline Dossier & E3 Calibration Verifier.

Modes:
  1. Default (100% offline CI, <100 ms, zero network calls):
     Enforces all 14 governance gates across `dossiers/<area>/<Subsector>.json`,
     `PhysProof/citation_lock.json`, `public/data/env-manifest.json`, `public/data/soc.json`,
     and the Automated 4-Pair E3 Calibration Suite.
  2. `--refresh-citations` (authoring-time ONLY, stdlib `urllib` only):
     Incrementally updates `PhysProof/citation_lock.json` across ALL THREE citation stores:
       - `PhysProof/references.bib`
       - `PhysProof/Validation/TagRegistry.lean`
       - All unique non-empty `Measurement.doi` literals in `PhysProof/Validation/**/*.lean`
     Queries Crossref `/works/<doi>` and batched arXiv Atom API (`>= 3.2s` serial delay,
     zero `doi.org` HTML redirects), with typed `manual_primary_source` exemptions for
     pre-DOI classics and hardware/ISA specs.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
sys.path.insert(0, str(SCRIPT_DIR))

import chronicle_build as cb  # noqa: E402
import extract_physproof as ep  # noqa: E402
import gate15_trust_parity as g15  # noqa: E402
import privacy_scan as pscan  # noqa: E402

USER_AGENT = "PhysProof-CitationLock/1.0 (https://physproof.thisness.us)"
SYNTHETIC_DOI_RE = re.compile(r"^10\.0000/", re.IGNORECASE)
CANON_KEY_RE = re.compile(r"^(doi:|arxiv:|manual:).+")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
ARXIV_ID_RE = re.compile(r"^(?:[a-z-]+(?:\.[A-Z]{2})?/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?$", re.IGNORECASE)

# Pre-DOI classics, primary philosophical/historical specs, textbooks/software without DOIs
MANUAL_PRIMARY_SOURCE_EXEMPTIONS: dict[str, str] = {
    "JaffeWitten2000": "Clay Mathematics Institute Millennium Prize problem statement (no publisher DOI)",
    "GelfandVilenkin1964": "Classic 1964 monograph (Academic Press, pre-DOI)",
    "Treves1967": "Classic 1967 monograph (Academic Press, pre-DOI)",
    "Folland2008": "AMS Mathematical Surveys and Monographs Vol. 149 (no publisher DOI assigned)",
    "Taylor1997": "University Science Books 2nd ed. textbook (pre-DOI)",
    "DLMF": "NIST Digital Library of Mathematical Functions (living digital reference)",
    "Wheeler1990": "Santa Fe Institute Studies proceedings chapter (Addison-Wesley 1990, pre-DOI)",
    "Muller1993": "Primary historical Brainfuck v2 language specification (Aminet 1993, pre-DOI)",
    "Kraft1949": "MIT M.S. thesis (1949, pre-DOI primary source for Kraft's inequality)",
    "Ville1939": "Classic 1939 monograph (Gauthier-Villars, pre-DOI primary source for Ville's inequality)",
    "ErdosTuran1948": "Indagationes Mathematicae 10, 370-378 (1948, pre-DOI primary source for Erdos-Turan discrepancy inequality)",
    "Wall1949": "UC Berkeley Ph.D. thesis (1949, pre-DOI primary source for Wall's equivalence of Borel normality and equidistribution)",
    "PyateckiiShapiro1951": "Izvestiya Akademii Nauk SSSR Ser. Mat. 15, 47-52 (1951, pre-DOI primary source for Hot-Spot normality criterion)",
    "KuipersNiederreiter1974": "Wiley-Interscience monograph (1974, pre-DOI standard treatise on uniform distribution of sequences)",
    "Chalmers1995": "Journal of Consciousness Studies 2(3):200-219 (1995, publisher has no DOI)",
    "Tao2026ICM": "ICM 2026 public lecture slides (primary web release)",
    "Tegmark2026IPAM": "IPAM 2026 public lecture recording (primary web release)",
    "StacksProject": "The Stacks Project living open-source textbook",
    "AxiomMathStacks2026": "Open-source Lean 4 formalization repository",
    "Mathlib4": "Open-source Lean 4 mathematical library repository",
    "LeanQuantumInfo2024": "Open-source Lean 4 quantum information repository",
    "OpenAIMath2026": "Open-source Lean 4 formalization repository",
    "DouglasBochner2026": "Open-source Lean 4 Bochner-Minlos repository",
    "PrimeNumberTheoremAnd": "Open-source Lean 4 complex analysis repository",
    "BatteriesLean": "Open-source Lean 4 Batteries repository",
    "PhysProof2026": "Primary PhysProof Lean 4 repository",
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_json(obj: Any) -> str:
    return sha256_bytes(json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))


def normalize_doi(raw: str) -> str:
    d = raw.strip()
    d = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", d, flags=re.IGNORECASE)
    d = re.sub(r"^doi:\s*", "", d, flags=re.IGNORECASE)
    return d.strip().lower()


def normalize_arxiv(raw: str) -> str:
    a = raw.strip()
    a = re.sub(r"^https?://arxiv\.org/(?:abs|pdf)/", "", a, flags=re.IGNORECASE)
    a = re.sub(r"^arxiv:\s*", "", a, flags=re.IGNORECASE)
    a = re.sub(r"\.pdf$", "", a, flags=re.IGNORECASE)
    return a.strip().lower()


def collect_three_citation_stores(physproof_dir: Path) -> tuple[dict[str, dict[str, Any]], dict[str, str], dict[str, Any]]:
    """Collect unified canonical keys across references.bib, TagRegistry.lean, and Validation/**/*.lean."""
    bib_path = physproof_dir / "references.bib"
    tag_path = physproof_dir / "PhysProof" / "Validation" / "TagRegistry.lean"
    shards_dir = physproof_dir / "PhysProof" / "Validation" / "Shards"
    shard_paths = sorted(shards_dir.glob("*Gates.lean")) if shards_dir.is_dir() else []
    val_dir = physproof_dir / "PhysProof" / "Validation"

    bib_entries, _, _ = ep.extract_bibtex(physproof_dir)
    bib_sha = sha256_bytes(bib_path.read_bytes()) if bib_path.is_file() else ""
    if tag_path.is_file():
        if not shard_paths:
            tag_sha = sha256_bytes(tag_path.read_bytes())
        else:
            h = hashlib.sha256()
            h.update(tag_path.read_bytes())
            for sp in shard_paths:
                h.update(b"\n--SHARD:" + sp.name.encode("utf-8") + b"\n")
                h.update(sp.read_bytes())
            tag_sha = h.hexdigest()
    else:
        tag_sha = ""

    items: dict[str, dict[str, Any]] = {}
    bib_to_canonical: dict[str, str] = {}

    def register(ckey: str, kind: str, ident: str, store: str, bib_key: str = "", meta: dict[str, Any] | None = None, file_ref: str = "") -> None:
        rec = items.setdefault(
            ckey,
            {
                "canonical_key": ckey,
                "kind": kind,
                "identifier": ident,
                "stores": set(),
                "bib_keys": set(),
                "files": set(),
                "bib_meta": {},
            },
        )
        rec["stores"].add(store)
        if bib_key:
            rec["bib_keys"].add(bib_key)
        if file_ref:
            rec["files"].add(file_ref)
        if meta:
            rec["bib_meta"].update(meta)

    # Store 1: references.bib
    for bkey, entry in sorted(bib_entries.items()):
        doi_raw = (entry.get("doi") or "").strip()
        eprint_raw = (entry.get("eprint") or "").strip()
        meta = {k: entry[k] for k in ("title", "author", "editor", "year", "journal", "booktitle", "publisher", "url", "note") if k in entry}
        if doi_raw:
            dnorm = normalize_doi(doi_raw)
            ckey = f"doi:{dnorm}"
            bib_to_canonical[bkey] = ckey
            register(ckey, "doi", dnorm, "references.bib", bib_key=bkey, meta=meta)
            # Also track companion arXiv eprint if present
            if eprint_raw and (entry.get("archiveprefix", "arXiv").lower() == "arxiv" or ARXIV_ID_RE.match(eprint_raw)):
                anorm = normalize_arxiv(eprint_raw)
                register(f"arxiv:{anorm}", "arxiv", anorm, "references.bib", bib_key=bkey, meta=meta)
        elif eprint_raw and (entry.get("archiveprefix", "arXiv").lower() == "arxiv" or ARXIV_ID_RE.match(eprint_raw)):
            anorm = normalize_arxiv(eprint_raw)
            ckey = f"arxiv:{anorm}"
            bib_to_canonical[bkey] = ckey
            register(ckey, "arxiv", anorm, "references.bib", bib_key=bkey, meta=meta)
        else:
            ckey = f"manual:{bkey}"
            bib_to_canonical[bkey] = ckey
            register(ckey, "manual", bkey, "references.bib", bib_key=bkey, meta=meta)

    # Store 2: TagRegistry.lean (+ any sharded verification roots under Validation/Shards/)
    for src_path in ([tag_path] if tag_path.is_file() else []) + shard_paths:
        store_lbl = src_path.name
        tag_code = ep.strip_lean_comments_preserve_strings(src_path.read_text(encoding="utf-8", errors="replace"))
        for m in ep.LIT_REF_RE.finditer(tag_code):
            kind = m.group(1).upper()
            rid = m.group(2).strip()
            if kind == "DOI":
                dnorm = normalize_doi(rid)
                register(f"doi:{dnorm}", "doi", dnorm, store_lbl)
            elif kind == "ARXIV":
                anorm = normalize_arxiv(rid)
                register(f"arxiv:{anorm}", "arxiv", anorm, store_lbl)
            elif kind == "BIB":
                ckey = bib_to_canonical.get(rid, f"manual:{rid}")
                ktype = ckey.split(":", 1)[0]
                register(ckey, ktype, ckey.split(":", 1)[1], store_lbl, bib_key=rid)

    # Store 3: All unique non-empty Measurement.doi literals in Validation/**/*.lean
    val_doi_set: set[str] = set()
    val_doi_files: list[str] = []
    if val_dir.is_dir():
        for p in sorted(val_dir.rglob("*.lean")):
            rel = p.relative_to(physproof_dir).as_posix()
            txt = p.read_text(encoding="utf-8", errors="replace")
            for m in re.finditer(r'\bdoi\s*:=\s*"([^"]*)"', txt):
                raw_d = m.group(1).strip()
                if not raw_d:
                    continue
                dnorm = normalize_doi(raw_d)
                val_doi_set.add(dnorm)
                val_doi_files.append(f"{rel}:{dnorm}")
                register(f"doi:{dnorm}", "doi", dnorm, "validation", file_ref=rel)

    val_dois_sha = sha256_json(sorted(val_doi_set))
    sources_meta = {
        "references_bib_sha256": bib_sha,
        "tag_registry_sha256": tag_sha,
        "validation_dois_sha256": val_dois_sha,
        "validation_doi_count": len(val_doi_set),
        "references_bib_count": len(bib_entries),
        "total_canonical_entries": len(items),
    }

    # Finalize sets -> sorted lists and compute deterministic per-entry source_sha256
    final_items: dict[str, dict[str, Any]] = {}
    for ckey in sorted(items.keys()):
        r = items[ckey]
        stores = sorted(r["stores"])
        bkeys = sorted(r["bib_keys"])
        files = sorted(r["files"])
        bmeta = r["bib_meta"]
        src_hash = sha256_json(
            {
                "canonical_key": ckey,
                "identifier": r["identifier"],
                "bib_keys": bkeys,
                "bib_meta": bmeta,
            }
        )
        final_items[ckey] = {
            "canonical_key": ckey,
            "kind": r["kind"],
            "identifier": r["identifier"],
            "stores": stores,
            "bib_keys": bkeys,
            "files": files,
            "bib_meta": bmeta,
            "source_sha256": src_hash,
        }
    return final_items, dict(sorted(bib_to_canonical.items())), sources_meta


def _extract_tokens(text: str) -> set[str]:
    return {t for t in re.findall(r"[a-z0-9]{3,}", text.lower()) if t not in {"the", "and", "for", "with", "from", "that", "this", "into", "over", "using"}}


def _check_semantic_match(bib_meta: dict[str, Any], resolved: dict[str, Any]) -> tuple[bool, str]:
    if not bib_meta:
        return True, "validation_only_doi"
    notes: list[str] = []
    bib_year_s = str(bib_meta.get("year") or "").strip()
    res_year = resolved.get("year")
    if bib_year_s.isdigit() and isinstance(res_year, int):
        if abs(int(bib_year_s) - res_year) > 3:
            notes.append(f"year_delta({bib_year_s} vs {res_year})")
    bib_title = str(bib_meta.get("title") or "")
    res_title = str(resolved.get("title") or "")
    if bib_title and res_title:
        bt = _extract_tokens(bib_title)
        rt = _extract_tokens(res_title)
        if bt and rt:
            overlap = len(bt & rt) / max(1, min(len(bt), len(rt)))
            if overlap < 0.25:
                notes.append(f"low_title_overlap({overlap:.2f})")
    return len(notes) == 0, "; ".join(notes)


def _fetch_datacite_doi(doi: str) -> dict[str, Any]:
    """Fallback to DataCite REST API /dois/<doi> for Zenodo/CERN/NIST/HEPData/4TU DOIs."""
    quoted = urllib.parse.quote(doi, safe="/")
    url = f"https://api.datacite.org/dois/{quoted}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="replace"))
            attrs = ((data.get("data") or {}).get("attributes") or {})
            titles = attrs.get("titles") or []
            title = str((titles[0] or {}).get("title") or "").strip() if titles else ""
            creators_raw = attrs.get("creators") or []
            authors: list[str] = []
            for a in creators_raw[:8]:
                fam = str(a.get("familyName") or "").strip()
                giv = str(a.get("givenName") or "").strip()
                name = f"{fam}, {giv}".strip(", ") if fam else str(a.get("name") or "").strip()
                if name:
                    authors.append(name)
            raw_yr = attrs.get("publicationYear")
            year = int(raw_yr) if isinstance(raw_yr, int) or (isinstance(raw_yr, str) and raw_yr.isdigit()) else None
            container = str(attrs.get("publisher") or "").strip()
            retracted = title.lower().startswith("retracted:") or title.lower().startswith("retraction:")
            return {
                "ok": True,
                "status": "verified",
                "provider": "datacite",
                "retracted": retracted,
                "resolved": {
                    "title": title,
                    "authors": authors,
                    "year": year,
                    "container": container,
                },
            }
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return {"ok": False, "status": "not_found", "provider": "crossref+datacite", "retracted": False, "notes": "HTTP 404 from Crossref & DataCite"}
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(2.0 * (attempt + 1))
                continue
            return {"ok": False, "status": "network_error", "provider": "datacite", "retracted": False, "notes": f"DataCite HTTP {e.code}"}
        except Exception as exc:
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            return {"ok": False, "status": "network_error", "provider": "datacite", "retracted": False, "notes": str(exc)[:120]}
    return {"ok": False, "status": "network_error", "provider": "datacite", "retracted": False, "notes": "exhausted retries"}


def _fetch_crossref_doi(doi: str) -> dict[str, Any]:
    """Query Crossref /works/<doi> directly using stdlib urllib (zero doi.org HTML redirects), falling back to DataCite on 404."""
    quoted = urllib.parse.quote(doi, safe="/")
    url = f"https://api.crossref.org/works/{quoted}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode("utf-8", errors="replace"))
            msg = data.get("message") or {}
            titles = msg.get("title") or []
            title = str(titles[0]).strip() if titles else ""
            authors_raw = msg.get("author") or []
            authors: list[str] = []
            for a in authors_raw[:8]:
                fam = str(a.get("family") or "").strip()
                giv = str(a.get("given") or "").strip()
                name = f"{fam}, {giv}".strip(", ") if fam else str(a.get("name") or "").strip()
                if name:
                    authors.append(name)
            year = None
            for dk in ("published-print", "published-online", "issued", "created"):
                parts = ((msg.get(dk) or {}).get("date-parts") or [[]])[0]
                if parts and isinstance(parts[0], int):
                    year = parts[0]
                    break
            containers = msg.get("container-title") or []
            container = str(containers[0]).strip() if containers else str(msg.get("publisher") or "").strip()
            # Retraction check via Crossref update-to / relation / title markers
            retracted = False
            for upd in msg.get("update-to") or []:
                if "retract" in str(upd.get("type") or "").lower() or "retract" in str(upd.get("label") or "").lower():
                    retracted = True
            rel = msg.get("relation") or {}
            if isinstance(rel, dict) and ("is-retracted-by" in rel or "has-retraction" in rel):
                retracted = True
            if title.lower().startswith("retracted:") or title.lower().startswith("retraction:"):
                retracted = True
            return {
                "ok": True,
                "status": "verified",
                "provider": "crossref",
                "retracted": retracted,
                "resolved": {
                    "title": title,
                    "authors": authors,
                    "year": year,
                    "container": container,
                },
            }
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return _fetch_datacite_doi(doi)
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                time.sleep(2.0 * (attempt + 1))
                continue
            return {"ok": False, "status": "network_error", "provider": "crossref", "retracted": False, "notes": f"HTTP {e.code}"}
        except Exception as exc:
            if attempt < 2:
                time.sleep(1.5 * (attempt + 1))
                continue
            return {"ok": False, "status": "network_error", "provider": "crossref", "retracted": False, "notes": str(exc)[:120]}
    return {"ok": False, "status": "network_error", "provider": "crossref", "retracted": False, "notes": "exhausted retries"}


def _fetch_arxiv_batch(arxiv_ids: list[str]) -> dict[str, dict[str, Any]]:
    """Query batched arXiv Atom API using stdlib urllib (caller enforces >= 3.2s serial delay)."""
    if not arxiv_ids:
        return {}
    id_param = ",".join(arxiv_ids)
    url = f"https://export.arxiv.org/api/query?id_list={urllib.parse.quote(id_param, safe=',/')}&max_results={len(arxiv_ids) + 5}"
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    results: dict[str, dict[str, Any]] = {}
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            xml_bytes = resp.read()
        root = ET.fromstring(xml_bytes)
        ns = {"atom": "http://www.w3.org/2005/Atom"}
        for entry in root.findall("atom:entry", ns):
            id_el = entry.find("atom:id", ns)
            title_el = entry.find("atom:title", ns)
            pub_el = entry.find("atom:published", ns)
            if id_el is None or not id_el.text:
                continue
            raw_id = id_el.text.strip()
            norm = re.sub(r"^https?://arxiv\.org/abs/", "", raw_id, flags=re.IGNORECASE)
            norm_nov = re.sub(r"v\d+$", "", norm, flags=re.IGNORECASE).lower()
            title = re.sub(r"\s+", " ", (title_el.text or "")).strip() if title_el is not None else ""
            if not title or title.lower() == "error":
                continue
            authors = []
            for a in entry.findall("atom:author", ns)[:8]:
                nm = a.find("atom:name", ns)
                if nm is not None and nm.text:
                    authors.append(nm.text.strip())
            year = None
            if pub_el is not None and pub_el.text and len(pub_el.text) >= 4 and pub_el.text[:4].isdigit():
                year = int(pub_el.text[:4])
            retracted = "withdrawn" in title.lower() or "retracted" in title.lower()
            rec = {
                "ok": True,
                "status": "verified",
                "provider": "arxiv_atom",
                "retracted": retracted,
                "resolved": {
                    "title": title,
                    "authors": authors,
                    "year": year,
                    "container": "arXiv",
                },
            }
            results[norm.lower()] = rec
            results[norm_nov] = rec
    except Exception as exc:
        for aid in arxiv_ids:
            results[aid.lower()] = {
                "ok": False,
                "status": "network_error",
                "provider": "arxiv_atom",
                "retracted": False,
                "notes": str(exc)[:120],
            }
    return results


def refresh_citation_lock(physproof_dir: Path, lock_path: Path, force: bool = False, mirror_path: Path | None = None) -> int:
    """Authoring-time incremental O(delta) Hybrid 1C lockfile generator (stdlib urllib only)."""
    t0 = time.perf_counter()
    items, bib_to_canon, sources_meta = collect_three_citation_stores(physproof_dir)

    existing: dict[str, Any] = {}
    if lock_path.is_file() and not force:
        try:
            old_doc = json.loads(lock_path.read_text(encoding="utf-8"))
            existing = old_doc.get("entries") or {}
        except Exception:
            existing = {}

    now_utc = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    new_entries: dict[str, Any] = {}

    dois_to_fetch: list[str] = []
    arxiv_to_fetch: list[str] = []
    reused = 0

    for ckey, item in items.items():
        prev = existing.get(ckey)
        if (
            not force
            and isinstance(prev, dict)
            and prev.get("source_sha256") == item["source_sha256"]
            and prev.get("status") in ("verified", "manual_primary_source", "banned_synthetic")
        ):
            # Keep verified cached resolution while refreshing store/file metadata
            kept = dict(prev)
            kept["stores"] = item["stores"]
            kept["bib_keys"] = item["bib_keys"]
            kept["files"] = item["files"]
            new_entries[ckey] = kept
            reused += 1
            continue

        if item["kind"] == "doi":
            if SYNTHETIC_DOI_RE.match(item["identifier"]):
                new_entries[ckey] = {
                    "canonical_key": ckey,
                    "kind": "doi",
                    "identifier": item["identifier"],
                    "stores": item["stores"],
                    "bib_keys": item["bib_keys"],
                    "files": item["files"],
                    "source_sha256": item["source_sha256"],
                    "status": "banned_synthetic",
                    "retracted": False,
                    "provider": "policy_ban",
                    "checked_at_utc": now_utc,
                    "resolved": None,
                    "semantic_match": False,
                    "notes": "Synthetic 10.0000/ demo DOI banned by C2 and Gate 4",
                }
            elif ckey.startswith("doi:10.48550/arxiv."):
                arxiv_to_fetch.append(ckey)
            else:
                dois_to_fetch.append(ckey)
        elif item["kind"] == "arxiv":
            arxiv_to_fetch.append(ckey)
        else:
            bkey = item["identifier"]
            bm = item["bib_meta"]
            rationale = MANUAL_PRIMARY_SOURCE_EXEMPTIONS.get(bkey, "Primary pre-DOI or software/web reference in references.bib")
            yr = int(bm["year"]) if str(bm.get("year") or "").isdigit() else None
            new_entries[ckey] = {
                "canonical_key": ckey,
                "kind": "manual",
                "identifier": bkey,
                "stores": item["stores"],
                "bib_keys": item["bib_keys"],
                "files": item["files"],
                "source_sha256": item["source_sha256"],
                "status": "manual_primary_source",
                "retracted": False,
                "provider": "manual_exemption",
                "checked_at_utc": now_utc,
                "resolved": {
                    "title": bm.get("title", ""),
                    "authors": [bm["author"]] if bm.get("author") else [],
                    "year": yr,
                    "container": bm.get("journal") or bm.get("booktitle") or bm.get("publisher") or bm.get("url") or "",
                },
                "semantic_match": True,
                "notes": rationale,
            }

    print(
        f"[citation-lock] {len(items)} total canonical entries "
        f"(reused={reused}, dois_to_fetch={len(dois_to_fetch)}, arxiv_to_fetch={len(arxiv_to_fetch)})",
        flush=True,
    )

    # Fetch DOIs via Crossref polite API (zero doi.org redirects)
    for idx, ckey in enumerate(dois_to_fetch, 1):
        item = items[ckey]
        res = _fetch_crossref_doi(item["identifier"])
        sem_ok = False
        sem_note = res.get("notes", "")
        if res["status"] == "verified" and res.get("resolved"):
            sem_ok, s_note = _check_semantic_match(item["bib_meta"], res["resolved"])
            if s_note:
                sem_note = (sem_note + "; " + s_note).strip("; ")
        new_entries[ckey] = {
            "canonical_key": ckey,
            "kind": "doi",
            "identifier": item["identifier"],
            "stores": item["stores"],
            "bib_keys": item["bib_keys"],
            "files": item["files"],
            "source_sha256": item["source_sha256"],
            "status": res["status"],
            "retracted": bool(res.get("retracted", False)),
            "provider": res.get("provider", "crossref"),
            "checked_at_utc": now_utc,
            "resolved": res.get("resolved"),
            "semantic_match": sem_ok,
            "notes": sem_note,
        }
        if idx % 25 == 0 or idx == len(dois_to_fetch):
            print(f"  [crossref] {idx}/{len(dois_to_fetch)} DOIs queried...", flush=True)
        time.sleep(0.08)

    # Fetch arXiv IDs (and DataCite 10.48550/arXiv.* DOIs) in batches of 25 with strict >= 3.2s serial delay
    batch_size = 25
    for b_start in range(0, len(arxiv_to_fetch), batch_size):
        if b_start > 0:
            time.sleep(3.25)
        batch_keys = arxiv_to_fetch[b_start : b_start + batch_size]
        batch_ids = [
            items[k]["identifier"].lower().removeprefix("10.48550/arxiv.")
            if k.startswith("doi:10.48550/arxiv.")
            else items[k]["identifier"]
            for k in batch_keys
        ]
        batch_res = _fetch_arxiv_batch(batch_ids)
        for ckey in batch_keys:
            item = items[ckey]
            is_datacite_arxiv = ckey.startswith("doi:10.48550/arxiv.")
            aid = (
                item["identifier"].lower().removeprefix("10.48550/arxiv.")
                if is_datacite_arxiv
                else item["identifier"].lower()
            )
            aid_nov = re.sub(r"v\d+$", "", aid)
            res = batch_res.get(aid) or batch_res.get(aid_nov)
            if not res:
                res = {
                    "ok": False,
                    "status": "not_found",
                    "provider": "arxiv_atom_via_doi" if is_datacite_arxiv else "arxiv_atom",
                    "retracted": False,
                    "notes": "Not found in arXiv Atom API",
                }
            elif is_datacite_arxiv:
                res = {**res, "provider": "arxiv_atom_via_doi"}
            sem_ok = False
            sem_note = res.get("notes", "")
            if res["status"] == "verified" and res.get("resolved"):
                sem_ok, s_note = _check_semantic_match(item["bib_meta"], res["resolved"])
                if s_note:
                    sem_note = (sem_note + "; " + s_note).strip("; ")
            new_entries[ckey] = {
                "canonical_key": ckey,
                "kind": item["kind"],
                "identifier": item["identifier"],
                "stores": item["stores"],
                "bib_keys": item["bib_keys"],
                "files": item["files"],
                "source_sha256": item["source_sha256"],
                "status": res["status"],
                "retracted": bool(res.get("retracted", False)),
                "provider": res.get("provider", "arxiv_atom"),
                "checked_at_utc": now_utc,
                "resolved": res.get("resolved"),
                "semantic_match": sem_ok,
                "notes": sem_note,
            }
        print(f"  [arxiv] {min(b_start + batch_size, len(arxiv_to_fetch))}/{len(arxiv_to_fetch)} arXiv IDs queried...", flush=True)

    lock_doc = {
        "schema": "physproof-citation-lock-v1",
        "generated_at_utc": now_utc,
        "sources": sources_meta,
        "bib_to_canonical": bib_to_canon,
        "entries": {k: new_entries[k] for k in sorted(new_entries.keys())},
    }
    encoded = json.dumps(lock_doc, indent=2, ensure_ascii=False) + "\n"
    lock_path.parent.mkdir(parents=True, exist_ok=True)
    lock_path.write_text(encoded, encoding="utf-8", newline="\n")
    if mirror_path:
        mirror_path.parent.mkdir(parents=True, exist_ok=True)
        mirror_path.write_text(json.dumps(lock_doc, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")

    counts: dict[str, int] = {}
    for v in new_entries.values():
        st = str(v.get("status", "unknown"))
        counts[st] = counts.get(st, 0) + 1
    dt_s = time.perf_counter() - t0
    print(f"[citation-lock] Wrote {lock_path} ({len(new_entries)} entries in {dt_s:.2f}s): {counts}")
    return 0


def validate_dossier_schema(doc: Any, label: str) -> list[str]:
    """Deterministic zero-dependency validator matching `dossiers/schema.v1.json` 1:1."""
    errs: list[str] = []
    if not isinstance(doc, dict):
        return [f"{label}: root must be an object"]

    req_top = {
        "module", "fingerprints", "coverage_tier", "provenance", "summary",
        "epistemic_audit", "literature", "empirical", "bridge", "open_next_step",
    }
    missing = req_top - set(doc.keys())
    extra = set(doc.keys()) - req_top
    if missing:
        errs.append(f"{label}: missing top-level keys {sorted(missing)}")
    if extra:
        errs.append(f"{label}: unexpected top-level keys {sorted(extra)}")
    if missing:
        return errs

    mod = doc["module"]
    if not isinstance(mod, str) or not re.match(
        r"^(?:PhysProof|(?:PhysProof|ClassicalInfo|QuantumInfo|EllipticPdes)(?:\.[A-Za-z0-9_']+)+)$",
        mod,
    ):
        errs.append(f"{label}: invalid module name {mod!r}")

    fp = doc["fingerprints"]
    if not isinstance(fp, dict) or set(fp.keys()) != {"decl_sig_sha256", "axiom_closure_sha256", "empirical_links_sha256"}:
        errs.append(f"{label}: fingerprints must have exact 3 sha256 keys")
    else:
        for k, v in fp.items():
            if not isinstance(v, str) or not SHA256_RE.match(v):
                errs.append(f"{label}: fingerprints.{k} must be 64-char hex sha256")

    if doc["coverage_tier"] not in ("deep", "standard", "kernel_only"):
        errs.append(f"{label}: invalid coverage_tier {doc['coverage_tier']!r}")

    prov = doc["provenance"]
    if not isinstance(prov, dict) or set(prov.keys()) != {"dossier_version", "code_license", "upstream_code"}:
        errs.append(f"{label}: invalid provenance object")
    else:
        if prov["dossier_version"] != "research_v2":
            errs.append(f"{label}: provenance.dossier_version must be 'research_v2'")
        if prov["code_license"] not in ("CC0-1.0", "Apache-2.0", "MIT"):
            errs.append(f"{label}: invalid code_license {prov['code_license']!r}")
        uc = prov["upstream_code"]
        if uc is not None:
            if not isinstance(uc, dict) or set(uc.keys()) != {"repo", "commit", "source_path", "license"}:
                errs.append(f"{label}: invalid provenance.upstream_code")

    summ = doc["summary"]
    if not isinstance(summ, dict) or set(summ.keys()) != {"plain_thesis", "formal_envelope", "proof_engine"}:
        errs.append(f"{label}: invalid summary object")
    else:
        for k in ("plain_thesis", "formal_envelope", "proof_engine"):
            if not isinstance(summ[k], str) or len(summ[k].strip()) < 15:
                errs.append(f"{label}: summary.{k} too short or non-string")

    ea = doc["epistemic_audit"]
    ea_keys = {"headline_scope_grade", "permanent_sorry_protected", "permanent_e3_ceiling", "adversarial_guards", "audit_notes"}
    valid_grades = {"none", "whole", "more_general", "clauses", "special_case", "conditional_on", "toy_model", "statement_only", "refutes"}
    if not isinstance(ea, dict) or set(ea.keys()) != ea_keys:
        errs.append(f"{label}: invalid epistemic_audit object")
    else:
        if ea["headline_scope_grade"] not in valid_grades:
            errs.append(f"{label}: invalid headline_scope_grade {ea['headline_scope_grade']!r}")
        if not isinstance(ea["permanent_sorry_protected"], bool) or not isinstance(ea["permanent_e3_ceiling"], bool):
            errs.append(f"{label}: permanent_sorry_protected/permanent_e3_ceiling must be bool")
        if not isinstance(ea["adversarial_guards"], list) or not all(isinstance(x, str) and x for x in ea["adversarial_guards"]):
            errs.append(f"{label}: adversarial_guards must be list of strings")

    lit = doc["literature"]
    if not isinstance(lit, dict) or set(lit.keys()) != {"bib_keys", "lineage", "hypothesis_delta", "ecosystem_parity"}:
        errs.append(f"{label}: invalid literature object")
    else:
        if not isinstance(lit["bib_keys"], list) or not lit["bib_keys"]:
            errs.append(f"{label}: literature.bib_keys must be non-empty list")
        lin = lit["lineage"]
        if not isinstance(lin, dict) or set(lin.keys()) != {"origin", "direct_formalized_source", "modern_refinements"}:
            errs.append(f"{label}: invalid literature.lineage")
        else:
            for lk in ("origin", "direct_formalized_source"):
                lv = lin[lk]
                if not isinstance(lv, dict) or set(lv.keys()) != {"bib_key", "ref", "role"}:
                    errs.append(f"{label}: invalid literature.lineage.{lk}")
            if not isinstance(lin["modern_refinements"], list):
                errs.append(f"{label}: literature.lineage.modern_refinements must be list")
        par = lit["ecosystem_parity"]
        par_keys = {"novelty_class", "mathlib4", "physlib_physlean", "coq_rocq", "isabelle_afp", "other_lean"}
        valid_nov = {"first_known_formalization", "first_in_lean4", "stronger_or_cleaner", "independent_reformalization", "upstream_port", "scaffolding_or_toy"}
        if not isinstance(par, dict) or set(par.keys()) != par_keys or par.get("novelty_class") not in valid_nov:
            errs.append(f"{label}: invalid literature.ecosystem_parity")

    emp = doc["empirical"]
    emp_keys = {"tier", "modality", "observable", "e3_kernel_witnesses", "corpus_validation_links", "benchmarks", "regime_and_breakdown"}
    valid_mod = {
        "direct_experiment", "analog_quantum_simulation", "lattice_monte_carlo",
        "observational_astrophysics", "engineering_benchmark", "exhaustive_computation",
        "formal_compiler_simulation", "none",
    }
    if not isinstance(emp, dict) or set(emp.keys()) != emp_keys:
        errs.append(f"{label}: invalid empirical object")
    else:
        if emp["tier"] not in ("E0", "E1", "E2", "E3", "E4"):
            errs.append(f"{label}: invalid empirical.tier {emp['tier']!r}")
        if emp["modality"] not in valid_mod:
            errs.append(f"{label}: invalid empirical.modality {emp['modality']!r}")
        for i, w in enumerate(emp["e3_kernel_witnesses"]):
            if not isinstance(w, dict) or set(w.keys()) != {"validation_module", "validation_theorem", "theory_decl", "measurement_decl", "citation_key"}:
                errs.append(f"{label}: invalid e3_kernel_witnesses[{i}]")
        for i, b in enumerate(emp["benchmarks"]):
            bkeys = {"experiment", "bib_key", "citation_key", "year", "method_apparatus", "measured_value", "error_budget", "agreement_sigma", "falsifies_rivals", "indirect_downstream", "in_physproof_omnibus"}
            if not isinstance(b, dict) or set(b.keys()) != bkeys:
                errs.append(f"{label}: invalid empirical.benchmarks[{i}]")
            else:
                eb = b["error_budget"]
                if not isinstance(eb, dict) or set(eb.keys()) != {"stat_1sigma", "sys_1sigma", "theory_or_model_err"}:
                    errs.append(f"{label}: invalid error_budget in benchmarks[{i}]")
                if not CANON_KEY_RE.match(str(b["citation_key"])):
                    errs.append(f"{label}: invalid citation_key in benchmarks[{i}]")
        rb = emp["regime_and_breakdown"]
        if not isinstance(rb, dict) or set(rb.keys()) != {"validity_envelope", "where_idealization_breaks", "missing_omnibus_upgrade"}:
            errs.append(f"{label}: invalid empirical.regime_and_breakdown")

    br = doc["bridge"]
    br_keys = {"tier", "status", "target_layer", "target_symbol", "rationale", "lean_sketch"}
    if not isinstance(br, dict) or set(br.keys()) != br_keys:
        errs.append(f"{label}: invalid bridge object")
    else:
        if br["tier"] not in ("B0", "B1", "B2a", "B2b", "B3"):
            errs.append(f"{label}: invalid bridge.tier {br['tier']!r}")
        if br["status"] not in ("none", "candidate", "verified"):
            errs.append(f"{label}: invalid bridge.status {br['status']!r}")
        if br["target_layer"] not in ("none", "isa", "os", "silicon", "os|silicon"):
            errs.append(f"{label}: invalid bridge.target_layer {br['target_layer']!r}")

    if not isinstance(doc["open_next_step"], str) or len(doc["open_next_step"].strip()) < 10:
        errs.append(f"{label}: open_next_step must be a concrete string")

    return errs


def load_third_party_manifest(physproof_dir: Path | None) -> dict[str, dict[str, Any]]:
    """Map PhysProof module name -> upstream attribution entry from LICENSES/third-party-manifest.json."""
    out: dict[str, dict[str, Any]] = {}
    if not physproof_dir:
        return out
    mp = physproof_dir / "LICENSES" / "third-party-manifest.json"
    if not mp.is_file():
        return out
    doc = json.loads(mp.read_text(encoding="utf-8"))
    for src in doc.get("upstreams") or doc.get("sources") or []:
        repo = src.get("repo") or src.get("upstream") or ""
        commit = src.get("commit") or src.get("rev") or ""
        lic = src.get("license") or "Apache-2.0"
        for f in src.get("files") or []:
            if isinstance(f, str):
                p = f.replace("\\", "/")
                mod = p[:-5].replace("/", ".") if p.endswith(".lean") else p
                out[mod] = {"repo": repo, "commit": commit, "source_path": p, "license": lic}
            elif isinstance(f, dict):
                p = str(f.get("path") or f.get("local_path") or f.get("file") or "").replace("\\", "/")
                mod = p[:-5].replace("/", ".") if p.endswith(".lean") else p
                out[mod] = {
                    "repo": f.get("repo") or repo,
                    "commit": f.get("commit") or commit,
                    "source_path": f.get("upstream_path") or f.get("source_path") or p,
                    "license": f.get("license") or lic,
                }
    for f in doc.get("protected_files") or doc.get("entries") or []:
        if isinstance(f, dict):
            p = str(f.get("path") or f.get("file") or "").replace("\\", "/")
            mod = p[:-5].replace("/", ".") if p.endswith(".lean") else p
            if mod not in out:
                up_srcs = f.get("upstream_sources") or []
                src_path = ""
                if isinstance(up_srcs, list) and up_srcs and isinstance(up_srcs[0], dict):
                    src_path = str(up_srcs[0].get("path") or "")
                out[mod] = {
                    "repo": f.get("upstream_repo") or f.get("repo") or f.get("upstream") or "",
                    "commit": f.get("upstream_commit") or f.get("commit") or "",
                    "source_path": src_path or f.get("upstream_path") or f.get("source_path") or p,
                    "license": f.get("license") or "Apache-2.0",
                }
    return out


def _decl_exists(decl_name: str, all_decls: set[str], mod_decls: set[str]) -> bool:
    if decl_name in mod_decls or decl_name in all_decls:
        return True
    if f"PhysProof.{decl_name}" in mod_decls or f"PhysProof.{decl_name}" in all_decls:
        return True
    suffix = "." + decl_name
    return any(d.endswith(suffix) for d in mod_decls) or any(d.endswith(suffix) for d in all_decls)


def verify_all_gates(
    dossiers_dir: Path,
    env_manifest_path: Path,
    soc_json_path: Path,
    lock_path: Path,
    physproof_dir: Path | None,
    lean_os_dir: Path | None,
    physproof_soc_dir: Path | None,
    physproof_system_dir: Path | None = None,
    run_hygiene: bool = True,
) -> tuple[bool, dict[str, Any]]:
    """Run all 12 offline CI gates + Automated 4-Pair E3 Calibration Suite (<100 ms, zero network)."""
    t0 = time.perf_counter()
    errors: list[str] = []
    warnings: list[str] = []

    if not env_manifest_path.is_file():
        return False, {"errors": [f"Missing env-manifest: {env_manifest_path}"], "warnings": []}
    if not lock_path.is_file():
        return False, {"errors": [f"Missing citation lockfile: {lock_path}"], "warnings": []}

    env_doc = json.loads(env_manifest_path.read_text(encoding="utf-8"))
    lock_doc = json.loads(lock_path.read_text(encoding="utf-8"))
    soc_doc = json.loads(soc_json_path.read_text(encoding="utf-8")) if soc_json_path.is_file() else {}

    mod_metrics: dict[str, Any] = env_doc.get("moduleMetrics") or {}
    emp_dump: dict[str, Any] = env_doc.get("empiricalDump") or {}
    lock_entries: dict[str, Any] = lock_doc.get("entries") or {}
    bib_to_canon: dict[str, str] = lock_doc.get("bib_to_canonical") or {}

    # Build declaration indices from env-manifest + lazy area shards (if present)
    all_decls: set[str] = set()
    decls_by_mod: dict[str, set[str]] = {}
    for mod_name, mm in mod_metrics.items():
        dset: set[str] = set()
        for row in mm.get("declSigs") or []:
            if isinstance(row, list) and row:
                dset.add(str(row[0]))
        for dn in mm.get("declNames") or []:
            dset.add(str(dn))
        for g in (mm.get("epistemicAudit") or {}).get("adversarialGuards") or []:
            dset.add(str(g))
        decls_by_mod[mod_name] = dset
        all_decls.update(dset)
    # Also load declNames from compiled public/data/dossier-*.json shards if declSigs were compacted out of env-manifest
    data_dir = env_manifest_path.parent
    for shard_p in sorted(data_dir.glob("dossier-*.json")):
        try:
            sdoc = json.loads(shard_p.read_text(encoding="utf-8"))
            for mod_name, ment in (sdoc.get("modules") or {}).items():
                kt = ment.get("kernel_truth") or {}
                dset = decls_by_mod.setdefault(mod_name, set())
                for dn in kt.get("decl_names") or []:
                    dset.add(str(dn))
                    all_decls.add(str(dn))
                for g in (kt.get("epistemic_audit") or {}).get("adversarial_guards") or []:
                    dset.add(str(g))
                    all_decls.add(str(g))
        except Exception:
            pass
    for m in emp_dump.get("measurements") or []:
        if m.get("name"):
            all_decls.add(str(m["name"]))
    for p in emp_dump.get("predictions") or []:
        for k in ("experiment", "instanceDecl", "consistentProof"):
            if p.get(k):
                all_decls.add(str(p[k]))
    for dc in emp_dump.get("discharges") or []:
        if dc.get("certDecl"):
            all_decls.add(str(dc["certDecl"]))
    for w in emp_dump.get("e3Witnesses") or []:
        for k in ("validationTheorem", "theoryDecl", "measurementDecl"):
            if w.get(k):
                all_decls.add(str(w[k]))

    # Index HeadlineScopeLedger grades and PermanentSorryRegistry
    hs_by_mod: dict[str, list[dict[str, Any]]] = {}
    for h in env_doc.get("headlineScopes") or []:
        if h.get("module"):
            hs_by_mod.setdefault(str(h["module"]), []).append(h)
    perm_sorry_set = set(env_doc.get("permanentSorryModules") or [])

    # Index B3 verified modules from soc.json
    b3_soc_by_mod: dict[str, dict[str, Any]] = {}
    for edge in soc_doc.get("theorem_to_silicon_chain") or []:
        pm = edge.get("physproof_module") or edge.get("physproofModule")
        if pm:
            b3_soc_by_mod[str(pm)] = edge

    # Index Engine 2A E3 witnesses filtered by Citation Lockfile C2 verification!
    verified_e3_by_mod: dict[str, list[dict[str, Any]]] = {}
    for w in emp_dump.get("e3Witnesses") or []:
        doi_norm = normalize_doi(str(w.get("doi") or ""))
        ckey = f"doi:{doi_norm}" if doi_norm else ""
        l_ent = lock_entries.get(ckey) if ckey else None
        c2_lock_ok = (
            bool(doi_norm)
            and not SYNTHETIC_DOI_RE.match(doi_norm)
            and isinstance(l_ent, dict)
            and l_ent.get("status") == "verified"
            and l_ent.get("retracted") is False
        )
        if w.get("c1Pass") and w.get("c2KernelPass") and w.get("c3Pass") and w.get("c4Pass") and c2_lock_ok:
            verified_e3_by_mod.setdefault(str(w["theoryModule"]), []).append({**w, "citation_key": ckey})

    # Index measurements by name
    meas_by_name = {str(m["name"]): m for m in (emp_dump.get("measurements") or []) if m.get("name")}
    pred_by_exp = {str(p["experiment"]): p for p in (emp_dump.get("predictions") or []) if p.get("experiment")}

    # Gate 4 (Lockfile freshness & untouched Validation/ DOI audit report)
    val_audit = {"total": 0, "verified": 0, "banned_synthetic": 0, "not_found": 0, "mismatch": 0, "network_error": 0, "issues": []}
    for ckey, ent in lock_entries.items():
        if "validation" in (ent.get("stores") or []):
            val_audit["total"] += 1
            st = str(ent.get("status", "unknown"))
            if st == "verified" and not ent.get("retracted"):
                val_audit["verified"] += 1
            elif st == "banned_synthetic":
                val_audit["banned_synthetic"] += 1
                val_audit["issues"].append(f"{ckey}: banned_synthetic ({', '.join(ent.get('files') or [])})")
            else:
                val_audit[st] = val_audit.get(st, 0) + 1
                val_audit["issues"].append(f"{ckey}: {st} ({ent.get('notes', '')}) in {', '.join(ent.get('files') or [])}")

    if physproof_dir and physproof_dir.is_dir():
        live_items, _, live_sources = collect_three_citation_stores(physproof_dir)
        locked_sources = lock_doc.get("sources") or {}
        for sk in ("references_bib_sha256", "tag_registry_sha256", "validation_dois_sha256"):
            if locked_sources.get(sk) != live_sources.get(sk):
                errors.append(
                    f"[Gate 4] citation_lock.json stale on {sk} (lock={str(locked_sources.get(sk))[:12]} vs live={str(live_sources.get(sk))[:12]}). Run --refresh-citations."
                )
        for ckey, live_it in live_items.items():
            if ckey not in lock_entries:
                errors.append(f"[Gate 4] Canonical citation key missing from citation_lock.json: {ckey}")
            elif lock_entries[ckey].get("source_sha256") != live_it["source_sha256"]:
                errors.append(f"[Gate 4] source_sha256 mismatch in citation_lock.json for {ckey}")

    # Load third-party manifest & companion repos for Gates 8 & 9
    third_party = load_third_party_manifest(physproof_dir)
    companion_decls: set[str] = set()
    comp_dirs: list[Path] = []
    if physproof_system_dir and physproof_system_dir.is_dir():
        comp_dirs.append(physproof_system_dir)
    for legacy_dir in (lean_os_dir, physproof_soc_dir):
        if legacy_dir and legacy_dir.is_dir():
            comp_dirs.append(legacy_dir)
    for comp_dir in comp_dirs:
        for lp in comp_dir.rglob("*.lean"):
            if ".lake" in lp.parts:
                continue
            txt = lp.read_text(encoding="utf-8", errors="replace")
            for m in re.finditer(r"\b(?:theorem|lemma|def|abbrev|structure|inductive)\s+([A-Za-z0-9_.']+)", txt):
                companion_decls.add(m.group(1))
        for vp in comp_dir.rglob("*.v"):
            if ".lake" in vp.parts:
                continue
            txt = vp.read_text(encoding="utf-8", errors="replace")
            for m in re.finditer(r"\bmodule\s+([A-Za-z0-9_]+)", txt):
                companion_decls.add(m.group(1))

    # Load all pilot / research dossiers under dossiers/<area>/*.json
    dossier_files = sorted(p for p in dossiers_dir.rglob("*.json") if p.name != "schema.v1.json")
    if not dossier_files:
        errors.append(f"[Gate 1] No dossier JSON files found under {dossiers_dir}")

    dossiers_by_mod: dict[str, dict[str, Any]] = {}
    for df in dossier_files:
        rel_lbl = df.relative_to(REPO_ROOT).as_posix()
        try:
            doc = json.loads(df.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"[Gate 1] {rel_lbl}: invalid JSON ({exc})")
            continue

        # Gate 1: JSON Schema
        s_errs = validate_dossier_schema(doc, rel_lbl)
        if s_errs:
            errors.extend(f"[Gate 1] {e}" for e in s_errs)
            continue

        mod = doc["module"]
        dossiers_by_mod[mod] = doc
        mm = mod_metrics.get(mod)
        if not mm:
            errors.append(f"[Gate 2] {rel_lbl}: module {mod!r} missing from env-manifest.json moduleMetrics")
            continue

        # Gate 2: Triple Fingerprint Check
        fp_exp = mm.get("fingerprints") or {}
        for fpk in ("decl_sig_sha256", "axiom_closure_sha256", "empirical_links_sha256"):
            if doc["fingerprints"].get(fpk) != fp_exp.get(fpk):
                errors.append(
                    f"[Gate 2] {rel_lbl}: {fpk} drift (dossier={doc['fingerprints'].get(fpk)[:12]} vs env={str(fp_exp.get(fpk))[:12]})"
                )

        # Gate 3: Declaration Existence
        m_decls = decls_by_mod.get(mod, set())
        for g in doc["epistemic_audit"]["adversarial_guards"]:
            if not _decl_exists(g, all_decls, m_decls):
                errors.append(f"[Gate 3] {rel_lbl}: adversarial_guard {g!r} absent from Layer-2 env-manifest")
        for w in doc["empirical"]["e3_kernel_witnesses"]:
            for fk in ("validation_theorem", "theory_decl", "measurement_decl"):
                if not _decl_exists(w[fk], all_decls, m_decls):
                    errors.append(f"[Gate 3] {rel_lbl}: e3 witness {fk}={w[fk]!r} absent from Layer-2 env-manifest")
        for lk in doc["empirical"]["corpus_validation_links"]:
            if not _decl_exists(lk["measurement_decl"], all_decls, m_decls):
                errors.append(f"[Gate 3] {rel_lbl}: corpus_validation_link measurement_decl={lk['measurement_decl']!r} absent")
            if lk["omnibus_test"] and not _decl_exists(lk["omnibus_test"], all_decls, m_decls):
                errors.append(f"[Gate 3] {rel_lbl}: corpus_validation_link omnibus_test={lk['omnibus_test']!r} absent")
            if lk["discharge_cert"] and not _decl_exists(lk["discharge_cert"], all_decls, m_decls):
                errors.append(f"[Gate 3] {rel_lbl}: corpus_validation_link discharge_cert={lk['discharge_cert']!r} absent")

        # Gate 4: Hard-fail on ALL dossier-referenced citations
        referenced_bibs: set[str] = set(doc["literature"]["bib_keys"])
        lin = doc["literature"]["lineage"]
        referenced_bibs.add(lin["origin"]["bib_key"])
        referenced_bibs.add(lin["direct_formalized_source"]["bib_key"])
        for mr in lin["modern_refinements"]:
            referenced_bibs.add(mr["bib_key"])
        referenced_ckeys: set[str] = set()
        for b in doc["empirical"]["benchmarks"]:
            referenced_bibs.add(b["bib_key"])
            referenced_ckeys.add(b["citation_key"])
        for w in doc["empirical"]["e3_kernel_witnesses"]:
            referenced_ckeys.add(w["citation_key"])
        upg = doc["empirical"]["regime_and_breakdown"].get("missing_omnibus_upgrade")
        if isinstance(upg, dict):
            for nc in upg.get("new_citations") or []:
                referenced_ckeys.add(nc)

        for bk in sorted(referenced_bibs):
            ck = bib_to_canon.get(bk)
            if not ck:
                errors.append(f"[Gate 4] {rel_lbl}: bib_key {bk!r} not in citation_lock.json bib_to_canonical")
            else:
                referenced_ckeys.add(ck)

        for ck in sorted(referenced_ckeys):
            if ck.startswith("doi:") and SYNTHETIC_DOI_RE.match(ck[4:]):
                errors.append(f"[Gate 4] {rel_lbl}: synthetic demo DOI banned: {ck}")
                continue
            lent = lock_entries.get(ck)
            if not isinstance(lent, dict):
                errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} absent from citation_lock.json")
            elif lent.get("status") not in ("verified", "manual_primary_source"):
                errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} has status={lent.get('status')!r} (must be verified/manual_primary_source)")
            elif lent.get("retracted") is True:
                errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} is RETRACTED")

        # Gate 5: Summary <= 120 words total
        summ = doc["summary"]
        total_words = len(f"{summ['plain_thesis']} {summ['formal_envelope']} {summ['proof_engine']}".split())
        if total_words > 120:
            errors.append(f"[Gate 5] {rel_lbl}: summary has {total_words} words (limit <= 120)")

        # Gate 6: HeadlineScopeLedger consistency
        mod_hs = hs_by_mod.get(mod, [])
        expected_grade = "none"
        if mod_hs:
            expected_grade = min(
                (str(h["grade"]) for h in mod_hs),
                key=lambda g: ep.SCOPE_CONSERVATIVE_ORDER.get(g, 99),
            )
        if doc["epistemic_audit"]["headline_scope_grade"] != expected_grade:
            errors.append(
                f"[Gate 6] {rel_lbl}: headline_scope_grade={doc['epistemic_audit']['headline_scope_grade']!r} contradicts HeadlineScopeLedger ({expected_grade!r})"
            )

        # Gate 7: PermanentSorryRegistry consistency
        exp_perm = mod in perm_sorry_set
        if doc["epistemic_audit"]["permanent_sorry_protected"] != exp_perm:
            errors.append(
                f"[Gate 7] {rel_lbl}: permanent_sorry_protected={doc['epistemic_audit']['permanent_sorry_protected']} contradicts PermanentSorryRegistry ({exp_perm})"
            )

        # Gate 8: License / Upstream Provenance match
        if physproof_dir and physproof_dir.is_dir():
            up = third_party.get(mod)
            if up:
                if doc["provenance"]["code_license"] != up["license"]:
                    errors.append(f"[Gate 8] {rel_lbl}: code_license={doc['provenance']['code_license']!r} != manifest {up['license']!r}")
                uc = doc["provenance"]["upstream_code"]
                if not uc or (up["repo"] and up["repo"].lower() not in uc["repo"].lower()) or (up["commit"] and not uc["commit"].startswith(up["commit"][:8])):
                    errors.append(f"[Gate 8] {rel_lbl}: upstream_code mismatch against LICENSES/third-party-manifest.json ({up})")
            elif not mod.startswith(("ClassicalInfo.", "QuantumInfo.", "EllipticPdes.")):
                if doc["provenance"]["code_license"] != "CC0-1.0" or doc["provenance"]["upstream_code"] is not None:
                    errors.append(f"[Gate 8] {rel_lbl}: in-house CC0-1.0 module must not declare third-party license/upstream")

        # Gate 9: Bridge Gate
        br = doc["bridge"]
        if br["tier"] == "B3":
            if br["status"] != "verified":
                errors.append(f"[Gate 9] {rel_lbl}: B3 bridge must have status='verified'")
            if mod not in b3_soc_by_mod:
                errors.append(f"[Gate 9] {rel_lbl}: B3 module not found in SiliconScopeLedger / soc.json")
            if not br["target_symbol"] or not br["rationale"]:
                errors.append(f"[Gate 9] {rel_lbl}: B3 bridge must specify target_symbol and rationale")
            if br["lean_sketch"] is not None:
                errors.append(f"[Gate 9] {rel_lbl}: B3 verified bridge should have lean_sketch=null")
        elif br["tier"] in ("B1", "B2a", "B2b"):
            if br["status"] != "candidate":
                errors.append(f"[Gate 9] {rel_lbl}: {br['tier']} bridge must have status='candidate'")
            if not br["target_symbol"] or not br["rationale"] or not br["lean_sketch"]:
                errors.append(f"[Gate 9] {rel_lbl}: {br['tier']} bridge requires non-null target_symbol, rationale, and lean_sketch")
            elif companion_decls:
                sym = br["target_symbol"].split()[0].strip("`")
                leaf = sym.rsplit(".", 1)[-1]
                if sym not in companion_decls and leaf not in companion_decls:
                    errors.append(f"[Gate 9] {rel_lbl}: candidate target_symbol {sym!r} not found in physproof-system / lean-os / physproof-soc")
        else:  # B0
            if br["status"] != "none" or br["target_layer"] != "none" or br["target_symbol"] is not None or br["rationale"] is not None or br["lean_sketch"] is not None:
                errors.append(f"[Gate 9] {rel_lbl}: B0 bridge must have status='none', target_layer='none', and null target_symbol/rationale/lean_sketch")

        # Gate 10: Empirical Gate & Permanent E3 Ceiling
        emp = doc["empirical"]
        tier = emp["tier"]
        mod_e3 = verified_e3_by_mod.get(mod, [])
        has_toy_or_stmt = any(str(h.get("grade")) in ("toy_model", "statement_only") for h in mod_hs)
        if mod == "PhysProof.Targets.YangMillsMassGap":
            if tier == "E3" or not doc["epistemic_audit"]["permanent_e3_ceiling"]:
                errors.append(f"[Gate 10] {rel_lbl}: YangMillsMassGap has a PERMANENT E3 CEILING (must never be E3 and permanent_e3_ceiling must be true)")
            upg_ym = emp["regime_and_breakdown"].get("missing_omnibus_upgrade")
            if not isinstance(upg_ym, dict) or upg_ym.get("status") != "permanently_ineligible":
                errors.append(f"[Gate 10] {rel_lbl}: YangMillsMassGap missing_omnibus_upgrade.status must be 'permanently_ineligible'")

        if tier == "E3":
            if has_toy_or_stmt or exp_perm or doc["epistemic_audit"]["permanent_e3_ceiling"]:
                errors.append(f"[Gate 10] {rel_lbl}: E3 FORBIDDEN on toy_model / statement_only / PermanentSorryRegistry / permanent_e3_ceiling module")
            if not mod_e3:
                errors.append(f"[Gate 10] {rel_lbl}: E3 claimed but Engine 2A 4-conjunct predicate found 0 verified E3 witnesses")
            if not emp["e3_kernel_witnesses"]:
                errors.append(f"[Gate 10] {rel_lbl}: E3 requires non-empty e3_kernel_witnesses")
            else:
                valid_pairs = {(w["validationModule"], w["validationTheorem"], w["measurementDecl"]) for w in mod_e3}
                for cw in emp["e3_kernel_witnesses"]:
                    key = (cw["validation_module"], cw["validation_theorem"], cw["measurement_decl"])
                    if key not in valid_pairs:
                        errors.append(f"[Gate 10] {rel_lbl}: e3_kernel_witness {key} not verified by Engine 2A 4-conjunct predicate")
        elif tier == "E2":
            if not emp["corpus_validation_links"]:
                errors.append(f"[Gate 10] {rel_lbl}: E2 requires non-empty corpus_validation_links referencing real env-manifest Measurements")
            for lk in emp["corpus_validation_links"]:
                if lk["measurement_decl"] not in meas_by_name:
                    errors.append(f"[Gate 10] {rel_lbl}: E2 link measurement_decl {lk['measurement_decl']!r} not in env-manifest measurements")
                if lk["omnibus_test"] and lk["omnibus_test"] not in pred_by_exp:
                    errors.append(f"[Gate 10] {rel_lbl}: E2 link omnibus_test {lk['omnibus_test']!r} not in env-manifest predictions")
        elif tier == "E1":
            if not emp["benchmarks"]:
                errors.append(f"[Gate 10] {rel_lbl}: E1 requires verified benchmarks with locked citation_key and GUM error_budget")
        elif tier == "E0":
            if emp["modality"] != "none" or emp["observable"] is not None or emp["benchmarks"] or emp["e3_kernel_witnesses"]:
                errors.append(f"[Gate 10] {rel_lbl}: E0 must have modality='none', observable=null, benchmarks=[], e3_kernel_witnesses=[]")

    # Standalone Pillar Shard 14-Gate Verification (e.g. public/data/dossier-numbertheory.json)
    shard_dossiers_checked = 0
    for shard_p in sorted(data_dir.glob("dossier-*.json")):
        try:
            sdoc = json.loads(shard_p.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"[Gate 1] {shard_p.name}: invalid shard JSON ({exc})")
            continue
        if sdoc.get("schema") != "ppl-dossier-shard-v2" or not isinstance(sdoc.get("modules"), dict):
            errors.append(f"[Gate 1] {shard_p.name}: invalid ppl-dossier-shard-v2 envelope")
            continue
        has_standalone_rd = False
        for mod, ment in sorted(sdoc["modules"].items()):
            rd = ment.get("research_dossier")
            if not isinstance(rd, dict) or mod in dossiers_by_mod:
                continue
            has_standalone_rd = True
            shard_dossiers_checked += 1
            rel_lbl = f"{shard_p.name}:{mod}"
            s_errs = validate_dossier_schema(rd, rel_lbl)
            if s_errs:
                errors.extend(f"[Gate 1] {e}" for e in s_errs)
                continue
            if rd["module"] != mod:
                errors.append(f"[Gate 1] {rel_lbl}: research_dossier.module {rd['module']!r} != key {mod!r}")
            kt = ment.get("kernel_truth") or {}
            kt_fp = kt.get("fingerprints") or {}
            for fpk in ("decl_sig_sha256", "axiom_closure_sha256", "empirical_links_sha256"):
                if rd["fingerprints"].get(fpk) != kt_fp.get(fpk):
                    errors.append(f"[Gate 2] {rel_lbl}: {fpk} mismatch vs kernel_truth")
            m_decls = set(kt.get("decl_names") or [])
            for g in rd["epistemic_audit"]["adversarial_guards"]:
                if not _decl_exists(g, all_decls, m_decls):
                    errors.append(f"[Gate 3] {rel_lbl}: adversarial_guard {g!r} absent from shard decl_names")
            ref_bibs: set[str] = set(rd["literature"]["bib_keys"])
            lin = rd["literature"]["lineage"]
            ref_bibs.add(lin["origin"]["bib_key"])
            ref_bibs.add(lin["direct_formalized_source"]["bib_key"])
            for mr in lin["modern_refinements"]:
                ref_bibs.add(mr["bib_key"])
            ref_ckeys: set[str] = set()
            for b in rd["empirical"]["benchmarks"]:
                ref_bibs.add(b["bib_key"])
                ref_ckeys.add(b["citation_key"])
            for bk in sorted(ref_bibs):
                ck = bib_to_canon.get(bk)
                if not ck:
                    errors.append(f"[Gate 4] {rel_lbl}: bib_key {bk!r} not in citation-lock.json")
                else:
                    ref_ckeys.add(ck)
            for ck in sorted(ref_ckeys):
                if ck.startswith("doi:") and SYNTHETIC_DOI_RE.match(ck[4:]):
                    errors.append(f"[Gate 4] {rel_lbl}: synthetic demo DOI banned: {ck}")
                    continue
                lent = lock_entries.get(ck)
                if not isinstance(lent, dict):
                    errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} absent from citation-lock.json")
                elif lent.get("status") not in ("verified", "manual_primary_source"):
                    errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} status={lent.get('status')!r}")
                elif lent.get("retracted") is True:
                    errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} is RETRACTED")
            summ = rd["summary"]
            tw = len(f"{summ['plain_thesis']} {summ['formal_envelope']} {summ['proof_engine']}".split())
            if tw > 120:
                errors.append(f"[Gate 5] {rel_lbl}: summary has {tw} words (limit <= 120)")
            br = rd["bridge"]
            if br["tier"] == "B0":
                if br["status"] != "none" or br["target_layer"] != "none" or br["target_symbol"] is not None or br["rationale"] is not None or br["lean_sketch"] is not None:
                    errors.append(f"[Gate 9] {rel_lbl}: B0 bridge must have status='none', target_layer='none', and null fields")
            emp = rd["empirical"]
            if emp["tier"] == "E0":
                if emp["modality"] != "none" or emp["observable"] is not None or emp["benchmarks"] or emp["e3_kernel_witnesses"]:
                    errors.append(f"[Gate 10] {rel_lbl}: E0 must have modality='none', observable=null, benchmarks=[], e3_kernel_witnesses=[]")
            elif emp["tier"] == "E1":
                if not emp["benchmarks"]:
                    errors.append(f"[Gate 10] {rel_lbl}: E1 requires verified benchmarks")
        if has_standalone_rd:
            stxt = shard_p.read_text(encoding="utf-8", errors="replace")
            for label, rx in pscan.PATTERNS:
                for m in rx.finditer(stxt):
                    errors.append(f"[Gate 12] PII/Secret in {shard_p.name}: [{label}] {m.group(0)[:40]}")

    # Gate 11: Automated 4-Pair E3 Calibration Suite + Adversarial Negative Control Checks
    calibration: list[dict[str, Any]] = []

    # Pair 1: BellTheorem.lean <-> BellTest.hensen2015_chsh_long_chain (10.1038/nature15759) -> E3 PASS
    p1_hits = [
        w for w in verified_e3_by_mod.get("PhysProof.Physics.Quantum.BellTheorem", [])
        if w["validationTheorem"] == "PhysProof.hensen2015_chsh_long_chain"
        and w["measurementDecl"] == "PhysProof.hensen2015"
        and w["citation_key"] == "doi:10.1038/nature15759"
    ]
    p1_ok = len(p1_hits) >= 1
    calibration.append({"pair": "Pair 1 (BellTheorem <-> BellTest.hensen2015_chsh_long_chain)", "expected": "E3 PASS", "passed": p1_ok, "hits": len(p1_hits)})
    if not p1_ok:
        errors.append("[Gate 11] Calibration Pair 1 FAILED: BellTheorem <-> BellTest.hensen2015_chsh_long_chain did not pass E3 predicate")

    # Pair 2: MargolusLevitin.lean <-> LandauerLadderTest.lean (unused line-4 import / disjoint And.intro) -> E3 REJECT (C1)
    p2_hits = [
        w for w in verified_e3_by_mod.get("PhysProof.Foundations.InformationThermodynamics.MargolusLevitin", [])
        if w["validationModule"] == "PhysProof.Validation.LandauerLadderTest"
    ]
    p2_ok = len(p2_hits) == 0
    calibration.append({"pair": "Pair 2 (MargolusLevitin <-> LandauerLadderTest unused import)", "expected": "E3 REJECT (C1)", "passed": p2_ok, "hits": len(p2_hits)})
    if not p2_ok:
        errors.append(f"[Gate 11] Calibration Pair 2 FAILED: MargolusLevitin <-> LandauerLadderTest falsely passed E3 ({p2_hits})")

    # Pair 3: EmpiricalDischarge.lean demoCertificate / 10.0000/physproof.empirical-discharge.demo -> E3 REJECT (C2)
    demo_meas = meas_by_name.get("PhysProof.demoMeasurement")
    demo_lock = lock_entries.get("doi:10.0000/physproof.empirical-discharge.demo")
    p3_in_e3 = any(
        w.get("measurementDecl") == "PhysProof.demoMeasurement" or SYNTHETIC_DOI_RE.match(str(w.get("doi") or ""))
        for ws in verified_e3_by_mod.values() for w in ws
    )
    p3_ok = (
        (not p3_in_e3)
        and isinstance(demo_meas, dict) and (demo_meas.get("c2KernelPass") is False)
        and isinstance(demo_lock, dict) and (demo_lock.get("status") == "banned_synthetic")
    )
    calibration.append({"pair": "Pair 3 (EmpiricalDischarge demoCertificate 10.0000/...)", "expected": "E3 REJECT (C2)", "passed": p3_ok})
    if not p3_ok:
        errors.append("[Gate 11] Calibration Pair 3 FAILED: demoCertificate / 10.0000/ synthetic DOI was not rejected by C2 + citation_lock")

    # Pair 4: Awareness.PhysProof <-> AwarenessTest AND YangMillsMassGap <-> GlueballTest -> E3 REJECT (C4)
    p4_aw = verified_e3_by_mod.get("PhysProof.Foundations.Awareness.PhysProof", [])
    p4_ym = verified_e3_by_mod.get("PhysProof.Targets.YangMillsMassGap", [])
    p4_aw_rej_c4 = any(
        r.get("theoryModule") == "PhysProof.Foundations.Awareness.PhysProof" and r.get("c4Blocked") is True
        for r in (emp_dump.get("e3RejectedCandidates") or [])
    )
    p4_ok = (len(p4_aw) == 0) and (len(p4_ym) == 0) and p4_aw_rej_c4
    calibration.append({"pair": "Pair 4 (Awareness.PhysProof & YangMillsMassGap toy_model ceiling)", "expected": "E3 REJECT (C4)", "passed": p4_ok, "awareness_c4_rejected": p4_aw_rej_c4})
    if not p4_ok:
        errors.append(f"[Gate 11] Calibration Pair 4 FAILED: Awareness ({len(p4_aw)}) or YangMillsMassGap ({len(p4_ym)}) escaped C4 ceiling (c4_rejected_witness={p4_aw_rej_c4})")

    # Negative-control assertions across pilot dossiers
    fp_bridges = 0
    for neg_b_mod in ("PhysProof.Targets.YangMillsMassGap", "PhysProof.Analysis.ModularTheory.TomitaFundamental"):
        d = dossiers_by_mod.get(neg_b_mod)
        if not d or d["bridge"]["tier"] != "B0" or d["bridge"]["status"] != "none":
            fp_bridges += 1
            errors.append(f"[Gate 11] False-positive bridge on negative control {neg_b_mod}")

    fab_exps = 0
    for neg_e_mod in ("PhysProof.Foundations.Metatheory.HonestGaps", "PhysProof.Foundations.ItFromBit.TuringComplete"):
        d = dossiers_by_mod.get(neg_e_mod)
        if not d or d["empirical"]["tier"] != "E0" or len(d["empirical"]["benchmarks"]) != 0:
            fab_exps += 1
            errors.append(f"[Gate 11] Fabricated experiment on E0 negative control {neg_e_mod}")

    # Gate 12: Zero-PII & Lean Hygiene
    pii_findings: list[str] = []
    chronicle_dir = REPO_ROOT / "chronicle"
    scan_targets = list(dossier_files) + [
        dossiers_dir / "schema.v1.json",
        lock_path,
        chronicle_dir / "milestones.json",
        chronicle_dir / "schema.v1.json",
    ]
    for sp in scan_targets:
        if not sp.is_file():
            continue
        txt = sp.read_text(encoding="utf-8", errors="replace")
        for label, rx in pscan.PATTERNS:
            for m in rx.finditer(txt):
                pii_findings.append(f"{sp.name}: [{label}] {m.group(0)[:40]}")
    if pii_findings:
        errors.extend(f"[Gate 12] PII/Secret: {f}" for f in pii_findings)

    # Gate 13 & Gate 14: Epistemic Chronicle Schema, Module/Tag/RTL Integrity, HEAD Metric Parity & Compiled JSON Parity
    chron_src_path = chronicle_dir / "milestones.json"
    chronicle_checked = False
    if chron_src_path.is_file():
        chronicle_checked = True
        tags_path_c = data_dir / "tags.json"
        if not tags_path_c.is_file():
            tags_path_c = REPO_ROOT / "public" / "data" / "tags.json"
        proofs_path_c = data_dir / "proofs.json"
        if not proofs_path_c.is_file():
            proofs_path_c = REPO_ROOT / "public" / "data" / "proofs.json"
        meta_path_c = data_dir / "meta.json"
        if not meta_path_c.is_file():
            meta_path_c = REPO_ROOT / "public" / "data" / "meta.json"
        tags_doc_c = json.loads(tags_path_c.read_text(encoding="utf-8")) if tags_path_c.is_file() else {}
        proofs_doc_c = json.loads(proofs_path_c.read_text(encoding="utf-8")) if proofs_path_c.is_file() else {}
        meta_doc_c = json.loads(meta_path_c.read_text(encoding="utf-8")) if meta_path_c.is_file() else {}
        chron_errs = cb.verify_chronicle_against_corpus(
            chronicle_src_path=chron_src_path,
            env_doc=env_doc,
            soc_doc=soc_doc,
            tags_doc=tags_doc_c,
            proofs_doc=proofs_doc_c,
            lock_doc=lock_doc,
            meta_doc=meta_doc_c,
            dossiers_dir=dossiers_dir,
            compiled_chronicle_path=data_dir / "chronicle.json",
            compiled_history_path=data_dir / "history.json",
        )
        errors.extend(chron_errs)

    hygiene_ok = True
    if run_hygiene and physproof_dir and physproof_dir.is_dir():
        hyg_script = SCRIPT_DIR / "check_lean_hygiene.py"
        if hyg_script.is_file():
            res = subprocess.run(
                [sys.executable, str(hyg_script), "--physproof-dir", str(physproof_dir)],
                capture_output=True,
                text=True,
            )
            if res.returncode != 0:
                hygiene_ok = False
                errors.append(f"[Gate 12] check_lean_hygiene.py failed: {(res.stdout + res.stderr).strip()[:300]}")

    # Gate 15: 5-Repo TRUST-SCHEMA-v1, Cross-File Parity, Docs Panel Coverage, Glossary DAG & Target Existence (<100 ms offline)
    g15_meta_p = data_dir / "meta.json"
    if not g15_meta_p.is_file():
        g15_meta_p = REPO_ROOT / "public" / "data" / "meta.json"
    g15_proofs_p = data_dir / "proofs.json"
    if not g15_proofs_p.is_file():
        g15_proofs_p = REPO_ROOT / "public" / "data" / "proofs.json"
    g15_ok, g15_report = g15.run_gate15(
        REPO_ROOT,
        meta_path=g15_meta_p,
        proofs_path=g15_proofs_p,
        physproof_dir=physproof_dir,
        system_dir=physproof_system_dir,
    )
    if not g15_ok:
        errors.extend(g15_report.get("errors") or [])

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    report = {
        "ok": len(errors) == 0,
        "elapsed_ms": elapsed_ms,
        "dossiers_checked": len(dossiers_by_mod),
        "shard_dossiers_checked": shard_dossiers_checked,
        "citation_lock_entries": len(lock_entries),
        "validation_doi_audit": val_audit,
        "calibration_suite": calibration,
        "negative_controls": {
            "false_positive_bridges": f"{fp_bridges}/2",
            "fabricated_experiments": fab_exps,
        },
        "hygiene_checked": run_hygiene and bool(physproof_dir and physproof_dir.is_dir()),
        "hygiene_ok": hygiene_ok,
        "chronicle_checked": chronicle_checked,
        "gate15": g15_report,
        "errors": errors,
        "warnings": warnings,
    }
    return len(errors) == 0, report


def main() -> int:
    parser = argparse.ArgumentParser(description="Hybrid 1C citation lockfile refresher + 12-Gate offline dossier verifier")
    parser.add_argument("--physproof-dir", help="Path to PhysProof repo root (auto-detects ../PhysProof if present)")
    parser.add_argument("--system-dir", help="Path to physproof-system repo root (auto-detects ../physproof-system if present)")
    parser.add_argument("--dossiers-dir", default=str(REPO_ROOT / "dossiers"))
    parser.add_argument("--env-manifest", default=str(REPO_ROOT / "public" / "data" / "env-manifest.json"))
    parser.add_argument("--soc-json", default=str(REPO_ROOT / "public" / "data" / "soc.json"))
    parser.add_argument("--lock-file", "--citation-lock", dest="lock_file", help="Path to citation_lock.json (defaults to <physproof>/citation_lock.json or public/data/citation-lock.json)")
    parser.add_argument("--refresh-citations", action="store_true", help="Authoring-time ONLY: refresh citation_lock.json via Crossref + batched arXiv Atom API")
    parser.add_argument("--force-refresh", action="store_true", help="With --refresh-citations, re-query even unchanged entries")
    parser.add_argument("--skip-hygiene", action="store_true", help="Skip spawning check_lean_hygiene.py (e.g. when already run separately)")
    parser.add_argument("--self-test", action="store_true", help="Run Gate 15 fail-closed mutation negative controls (< 100 ms, offline)")
    parser.add_argument("--json-report", help="Optional path to write verification report JSON")
    args = parser.parse_args()

    if args.self_test:
        st_ok, st_rep = g15.run_self_test(REPO_ROOT)
        print(
            f"Gate 15 --self-test {'PASSED' if st_ok else 'FAILED'} in {st_rep['elapsed_ms']:.2f}ms "
            f"({st_rep['controls_passed']}/{st_rep['controls_total']} controls)"
        )
        if not st_ok:
            for f in st_rep["failures"]:
                print(f"  - {f}", file=sys.stderr)
            return 1
        return 0

    phys_cand = ep.resolve_physproof_dir(args.physproof_dir)
    phys_dir = phys_cand if (phys_cand / "PhysProof").is_dir() else None

    if args.lock_file:
        lock_path = Path(args.lock_file).resolve()
    elif phys_dir:
        lock_path = phys_dir / "citation_lock.json"
    else:
        lock_path = REPO_ROOT / "public" / "data" / "citation-lock.json"

    mirror_path = REPO_ROOT / "public" / "data" / "citation-lock.json"

    if args.refresh_citations:
        if not phys_dir:
            print("ERROR: --refresh-citations requires --physproof-dir pointing to PhysProof repo.", file=sys.stderr)
            return 2
        return refresh_citation_lock(phys_dir, lock_path, force=args.force_refresh, mirror_path=mirror_path)

    sys_cand = Path(args.system_dir).resolve() if args.system_dir else (REPO_ROOT.parent / "physproof-system").resolve()
    lean_os_cand = (REPO_ROOT.parent / "lean-os").resolve()
    soc_cand = (REPO_ROOT.parent / "physproof-soc").resolve()
    ok, report = verify_all_gates(
        dossiers_dir=Path(args.dossiers_dir).resolve(),
        env_manifest_path=Path(args.env_manifest).resolve(),
        soc_json_path=Path(args.soc_json).resolve(),
        lock_path=lock_path,
        physproof_dir=phys_dir,
        lean_os_dir=lean_os_cand if lean_os_cand.is_dir() else None,
        physproof_soc_dir=soc_cand if soc_cand.is_dir() else None,
        physproof_system_dir=sys_cand if sys_cand.is_dir() else None,
        run_hygiene=not args.skip_hygiene,
    )

    if args.json_report:
        Path(args.json_report).write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    va = report["validation_doi_audit"]
    cal = report["calibration_suite"]
    cal_pass = sum(1 for c in cal if c["passed"])
    status_lbl = "PASSED" if ok else "FAILED"
    g15_rep = report.get("gate15") or {}
    print(
        f"Dossier 15-Gate Offline Verifier {status_lbl} in {report['elapsed_ms']:.1f}ms "
        f"({report['dossiers_checked']} dossiers + {report.get('shard_dossiers_checked', 0)} shard dossiers, {report['citation_lock_entries']} locked citations, "
        f"chronicle={'OK' if report.get('chronicle_checked') and ok else ('CHECKED' if report.get('chronicle_checked') else 'SKIP')}, "
        f"Gate15={'OK' if g15_rep.get('ok') else 'FAIL'}[{g15_rep.get('elapsed_ms', 0):.1f}ms], "
        f"E3 Calibration {cal_pass}/{len(cal)}, FP bridges={report['negative_controls']['false_positive_bridges']}, "
        f"fabricated_exps={report['negative_controls']['fabricated_experiments']})"
    )
    for c in cal:
        mark = "PASS" if c["passed"] else "FAIL"
        print(f"  [E3-CAL {mark}] {c['pair']} -> expected {c['expected']}")
    print(
        f"  [Validation/ DOI Audit Report] total={va['total']} · verified={va['verified']} · "
        f"banned_synthetic={va['banned_synthetic']} · not_found={va.get('not_found', 0)} · "
        f"network_error={va.get('network_error', 0)}"
    )
    for iss in va["issues"][:25]:
        print(f"    [warn-audit] {iss}")
    if len(va["issues"]) > 25:
        print(f"    ... (+{len(va['issues']) - 25} more untouched Validation/ DOI audit items)")

    if report["errors"]:
        print(f"\nERRORS ({len(report['errors'])}):", file=sys.stderr)
        for e in report["errors"]:
            print(f"  - {e}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
