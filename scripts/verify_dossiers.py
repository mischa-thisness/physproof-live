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
import empirical_grades  # noqa: E402
import extract_physproof as ep  # noqa: E402
import gate15_trust_parity as g15  # noqa: E402
import metadata_v2 as mv2  # noqa: E402
import privacy_scan as pscan  # noqa: E402
import sibling_repos  # noqa: E402
from reading_lock import canonical, load as load_reading_lock, reading_problem  # noqa: E402

USER_AGENT = "PhysProof-CitationLock/1.0 (https://physproof.thisness.us)"
SYNTHETIC_DOI_RE = re.compile(r"^10\.0000/", re.IGNORECASE)
CANON_KEY_RE = re.compile(r"^(doi:|arxiv:|manual:).+")
SHA256_RE = re.compile(r"^[0-9a-f]{64}$")
ARXIV_ID_RE = re.compile(r"^(?:[a-z-]+(?:\.[A-Z]{2})?/\d{7}|\d{4}\.\d{4,5})(?:v\d+)?$", re.IGNORECASE)
# Gate 16: what all dossiers together may take in their wire form, enough for 2,500 of 2 KB. A budget for page weight, not a technical limit.
MAX_TOTAL_WIRE_BYTES = 5_000_000

# Pre-DOI classics, primary philosophical/historical specs, textbooks/software without DOIs
MANUAL_PRIMARY_SOURCE_EXEMPTIONS: dict[str, str] = {
    "JaffeWitten2000": "Clay Mathematics Institute Millennium Prize problem statement (no publisher DOI)",
    "GelfandVilenkin1964": "Classic 1964 monograph (Academic Press, pre-DOI)",
    "KobayashiNomizu1963": "Classic 1963 monograph (Interscience / Wiley Vol. I, pre-DOI)",
    "ReedSimon1975": "Classic 1975 monograph (Academic Press Vol. II, pre-DOI)",
    "Treves1967": "Classic 1967 monograph (Academic Press, pre-DOI)",
    "Folland2008": "AMS Mathematical Surveys and Monographs Vol. 149 (no publisher DOI assigned)",
    "Taylor1997": "University Science Books 2nd ed. textbook (pre-DOI)",
    "DLMF": "NIST Digital Library of Mathematical Functions (living digital reference)",
    "Wheeler1990": "Santa Fe Institute Studies proceedings chapter (Addison-Wesley 1990, pre-DOI)",
    "Muller1993": "Primary historical Brainfuck v2 language specification (Aminet 1993, pre-DOI)",
    "Kraft1949": "MIT M.S. thesis (1949, pre-DOI primary source for Kraft's inequality)",
    "Ville1939": "Classic 1939 monograph (Gauthier-Villars, pre-DOI primary source for Ville's inequality)",
    "ErdosTuran1948": "Indagationes Mathematicae 10, 370-378 (1948, pre-DOI primary source for Erdos-Turan discrepancy inequality)",
    "ErdosKleitmanRothschild1976": "Atti dei Convegni Lincei 17, Tomo II, 19-27 (1976, conference volume without a DOI; primary source for counting graphs without a complete subgraph)",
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
    "DeepMindFormalPapers2026": "Open-source Lean 4 formalization repository (google-deepmind/formal-papers)",
    "SciLean2024": "Open-source Lean 4 scientific computing repository (lecopivo/SciLean)",
    "DouglasBochner2026": "Open-source Lean 4 Bochner-Minlos repository",
    "PrimeNumberTheoremAnd": "Open-source Lean 4 complex analysis repository",
    "BatteriesLean": "Open-source Lean 4 Batteries repository",
    "PhysProof2026": "Primary PhysProof Lean 4 repository",
    "Givens1954": "Oak Ridge National Laboratory report ORNL-1574 (1954, no DOI)",
    "Goodhart1975": "Papers in Monetary Economics Vol. I, Reserve Bank of Australia (1975, no DOI)",
    "Hilbert1917": "Nachrichten der Gesellschaft der Wissenschaften zu Goettingen (1917, no DOI)",
    "HintonZemel1993": "NeurIPS 6 proceedings paper (1993, publisher assigns no DOI)",
    "Jost1957": "Helvetica Physica Acta 30, 409-416 (1957, no DOI)",
    "LiebThirring1976": "Princeton University Press festschrift chapter (1976, no DOI)",
    "Meyer1988": "MIT Ph.D. thesis (1988, no DOI)",
    "Myrheim1978": "CERN preprint CERN-TH-2538 (1978, no DOI)",
    "Penrose1968": "Battelle Rencontres lecture notes, W. A. Benjamin (1968, no DOI)",
    "ReedSimon1978": "Classic 1978 monograph (Academic Press Vol. IV, pre-DOI)",
    "Riemann1859": "Monatsberichte der Berliner Akademie (1859, pre-DOI)",
    "Rokhlin1949": "Izvestiya Akademii Nauk SSSR Ser. Mat. 13, 329-340 (1949, pre-DOI)",
    "Simon1984": "Perspectives in Mathematics chapter (Birkhaeuser 1984, no DOI)",
    "Sinai1994": "Princeton Mathematical Series Vol. 44 monograph (1994, no DOI)",
    "Tao2025Mathstodon0725": "Public Mathstodon post of 25 July 2025 (primary web release)",
    "Tao2026Mathstodon0827": "Public Mathstodon post of 27 August 2026 (primary web release)",
    "Wigner1957": "Oak Ridge National Laboratory report ORNL-2309, pp. 59-70 (1957, no DOI)",
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def sha256_json(obj: Any) -> str:
    return sha256_bytes(json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))


_RETRACTED_TITLE_RE = re.compile(
    r"^\W*(?:retracted|retraction|withdrawn)(?:\s+(?:article|paper|chapter|note|notice))?(?:\s+to)?\s*[:\]]", re.IGNORECASE
)
# A paper can be retracted after it was locked, so `--refresh-citations` asks again about entries older than this.
RECHECK_AFTER_DAYS = 30


def normalize_doi(raw: str) -> str:
    d = raw.strip()
    d = re.sub(r"^https?://(?:dx\.)?doi\.org/", "", d, flags=re.IGNORECASE)
    d = re.sub(r"^doi:\s*", "", d, flags=re.IGNORECASE)
    return d.strip().rstrip(".").lower()


def normalize_arxiv(raw: str) -> str:
    a = raw.strip()
    a = re.sub(r"^https?://arxiv\.org/(?:abs|pdf)/", "", a, flags=re.IGNORECASE)
    a = re.sub(r"^arxiv:\s*", "", a, flags=re.IGNORECASE)
    a = re.sub(r"\.pdf$", "", a, flags=re.IGNORECASE)
    return a.strip().lower()


def collect_three_citation_stores(physproof_dir: Path, git_ref: str | None = None) -> tuple[dict[str, dict[str, Any]], dict[str, str], dict[str, Any]]:
    """Collect unified canonical keys across references.bib, TagRegistry.lean, and Validation/**/*.lean."""
    bib_path = physproof_dir / "references.bib"
    tag_path = physproof_dir / "PhysProof" / "Validation" / "TagRegistry.lean"
    shards_dir = physproof_dir / "PhysProof" / "Validation" / "Shards"
    val_dir = physproof_dir / "PhysProof" / "Validation"

    def _read_bytes(rel: str) -> bytes | None:
        if git_ref:
            res = subprocess.run(["git", "-C", str(physproof_dir), "show", f"{git_ref}:{rel}"], capture_output=True)
            if res.returncode == 0:
                return res.stdout
            return None
        p = physproof_dir / rel
        return p.read_bytes() if p.is_file() else None

    if git_ref:
        ls_sh = subprocess.run(
            ["git", "-C", str(physproof_dir), "ls-tree", "--name-only", git_ref, "PhysProof/Validation/Shards/"],
            capture_output=True, text=True,
        )
        shard_rels = sorted(l.strip() for l in ls_sh.stdout.splitlines() if l.strip().endswith("Gates.lean"))
        ls_val = subprocess.run(
            ["git", "-C", str(physproof_dir), "ls-tree", "-r", "--name-only", git_ref, "PhysProof/Validation"],
            capture_output=True, text=True,
        )
        val_rels = sorted(l.strip() for l in ls_val.stdout.splitlines() if l.strip().endswith(".lean"))
    else:
        shard_rels = [p.relative_to(physproof_dir).as_posix() for p in sorted(shards_dir.glob("*Gates.lean"))] if shards_dir.is_dir() else []
        val_rels = [p.relative_to(physproof_dir).as_posix() for p in sorted(val_dir.rglob("*.lean"))] if val_dir.is_dir() else []

    bib_bytes = _read_bytes("references.bib")
    if git_ref and bib_bytes is not None:
        import tempfile
        with tempfile.TemporaryDirectory() as td:
            (Path(td) / "references.bib").write_bytes(bib_bytes)
            bib_entries, _, _ = ep.extract_bibtex(Path(td))
    else:
        bib_entries, _, _ = ep.extract_bibtex(physproof_dir)
    bib_sha = sha256_bytes(bib_bytes) if bib_bytes is not None else ""
    tag_bytes = _read_bytes("PhysProof/Validation/TagRegistry.lean")
    if tag_bytes is not None:
        if not shard_rels:
            tag_sha = sha256_bytes(tag_bytes)
        else:
            h = hashlib.sha256()
            h.update(tag_bytes)
            for srel in shard_rels:
                sb = _read_bytes(srel)
                if sb is not None:
                    h.update(b"\n--SHARD:" + Path(srel).name.encode("utf-8") + b"\n")
                    h.update(sb)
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
        if entry.get("type") or entry.get("_type"):
            meta["entry_type"] = str(entry.get("type") or entry.get("_type")).lower()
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
    tag_store_rels = (["PhysProof/Validation/TagRegistry.lean"] if tag_bytes is not None else []) + shard_rels
    for trel in tag_store_rels:
        store_lbl = Path(trel).name
        raw_tb = _read_bytes(trel)
        if raw_tb is None:
            continue
        tag_code = ep.strip_lean_comments_preserve_strings(raw_tb.decode("utf-8", errors="replace"))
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
    for rel in val_rels:
        raw_vb = _read_bytes(rel)
        if raw_vb is None:
            continue
        txt = raw_vb.decode("utf-8", errors="replace")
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
        bmeta_for_hash = {k: v for k, v in bmeta.items() if k != "entry_type"}
        src_hash = sha256_json(
            {
                "canonical_key": ckey,
                "identifier": r["identifier"],
                "bib_keys": bkeys,
                "bib_meta": bmeta_for_hash,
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
    bib_title = str(bib_meta.get("title") or "")
    res_title = str(resolved.get("title") or "")
    overlap = 1.0
    if bib_title and res_title:
        bt = _extract_tokens(bib_title)
        rt = _extract_tokens(res_title)
        if bt and rt:
            overlap = len(bt & rt) / max(1, min(len(bt), len(rt)))
            if overlap < 0.35:
                notes.append(f"low_title_overlap({overlap:.2f})")
    bib_year_s = str(bib_meta.get("year") or "").strip()
    res_year = resolved.get("year")
    is_book_reprint = (
        overlap >= 0.50
        and (
            str(bib_meta.get("entry_type") or "").lower() in ("book", "incollection", "inbook")
            or (bool(bib_meta.get("publisher")) and not bib_meta.get("journal"))
        )
    )
    if bib_year_s.isdigit() and isinstance(res_year, int):
        if abs(int(bib_year_s) - res_year) > 3 and not is_book_reprint:
            notes.append(f"year_delta({bib_year_s} vs {res_year})")
    return len(notes) == 0, "; ".join(notes)


def _title_says_retracted(title: str) -> bool:
    """True for titles publishers rewrite on retraction: 'RETRACTED: x', 'RETRACTED ARTICLE: x', 'Retraction Note to: x'."""
    return bool(_RETRACTED_TITLE_RE.match(title))


def _is_retraction_update(upd: Any) -> bool:
    """True for a Crossref update record (`updated-by` / `update-to` item) that retracts or withdraws a paper."""
    kind = f"{upd.get('type') or ''} {upd.get('label') or ''}".lower() if isinstance(upd, dict) else ""
    return "retract" in kind or "withdraw" in kind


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
            retracted = _title_says_retracted(title)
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
            # Retraction check. A retracted paper carries `updated-by`; `update-to` sits on the notice that retracts it.
            retracted = any(_is_retraction_update(u) for k in ("updated-by", "update-to") for u in msg.get(k) or [])
            rel = msg.get("relation") or {}
            if isinstance(rel, dict) and ("is-retracted-by" in rel or "has-retraction" in rel):
                retracted = True
            if _title_says_retracted(title):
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
    """Authoring-time incremental Hybrid 1C lockfile generator (stdlib urllib only).

    A lookup that fails keeps the entry the lock already has. Returns 1 when any lookup failed.
    """
    t0 = time.perf_counter()
    items, bib_to_canon, sources_meta = collect_three_citation_stores(physproof_dir)

    existing: dict[str, Any] = {}
    if lock_path.is_file():
        try:
            old_doc = json.loads(lock_path.read_text(encoding="utf-8"))
            existing = old_doc.get("entries") or {}
        except Exception:
            existing = {}

    now = dt.datetime.now(dt.timezone.utc)
    now_utc = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    recheck_before = (now - dt.timedelta(days=RECHECK_AFTER_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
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
            and (prev["status"] != "verified" or str(prev.get("checked_at_utc") or "") >= recheck_before)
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
            yr = int(bm["year"]) if str(bm.get("year") or "").isdigit() else None
            if bkey in MANUAL_PRIMARY_SOURCE_EXEMPTIONS:
                rationale = MANUAL_PRIMARY_SOURCE_EXEMPTIONS[bkey]
                man_status = "manual_primary_source"
                man_sem = True
            else:
                rationale = f"Unallowlisted DOI-less/arXiv-less reference {bkey!r} (must have DOI/arXiv or explicit MANUAL_PRIMARY_SOURCE_EXEMPTIONS entry)"
                man_status = "unallowlisted_manual"
                man_sem = False
            new_entries[ckey] = {
                "canonical_key": ckey,
                "kind": "manual",
                "identifier": bkey,
                "stores": item["stores"],
                "bib_keys": item["bib_keys"],
                "files": item["files"],
                "source_sha256": item["source_sha256"],
                "status": man_status,
                "retracted": False,
                "provider": "manual_exemption",
                "checked_at_utc": now_utc,
                "resolved": {
                    "title": bm.get("title", ""),
                    "authors": [bm["author"]] if bm.get("author") else [],
                    "year": yr,
                    "container": bm.get("journal") or bm.get("booktitle") or bm.get("publisher") or bm.get("url") or "",
                },
                "semantic_match": man_sem,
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

    failed = [k for k in dois_to_fetch + arxiv_to_fetch if new_entries[k]["status"] == "network_error"]
    kept_old = 0
    for ckey in failed:
        prev = existing.get(ckey)
        item = items[ckey]
        if isinstance(prev, dict) and prev.get("status") == "verified" and prev.get("source_sha256") == item["source_sha256"]:
            new_entries[ckey] = {**prev, "stores": item["stores"], "bib_keys": item["bib_keys"], "files": item["files"]}
            kept_old += 1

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
    if failed:
        print(
            f"ERROR: {len(failed)} lookup(s) failed ({', '.join(failed[:5])}{', ...' if len(failed) > 5 else ''}). "
            f"{kept_old} kept the entry the lock already had. Run the command again.",
            file=sys.stderr,
        )
        return 1
    return 0


V3_OPT_TOP_KEYS = {
    "pedagogy",
    "counterfactuals",
    "unification_pci",
    "metrology_si",
    "ai_rlvr",
    "explorer_hooks",
    "history",
    "outside_review",
    "novelty_checked",
    "further_reading",
}
READING_ID_RE = re.compile(r"^(?:doi:10\.\d{4,9}/\S+|arxiv:\S+)$")
ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Gate 16: what one dossier may take in its wire form, by coverage tier.
WIRE_BYTE_CAPS = {"deep": 7000, "standard": 4000, "kernel_only": 450}

PROSE_BACKTICK_RE = re.compile(r"`([A-Za-z_][A-Za-z0-9_.']*)`")
STD_EXTERNAL_PREFIXES = (
    "Mathlib.", "Finset.", "Matrix.", "MeasureTheory.", "ContinuousLinearMap.",
    "Filter.", "Topology.", "Nat.", "Int.", "Rat.", "Real.", "Complex.",
    "List.", "Array.", "BitVec.", "Partrec.", "Computable.", "Function.",
    "Set.", "Submodule.", "InnerProductSpace.", "NormedSpace.", "LinearMap.",
    "LinearPMap.", "TauCeti.", "OAI.", "EllipticPdes.", "PhysProofISA.",
    "PhysProofSoC.", "PhysProofOS.", "PhysProofSystem.", "Lean.", "Std.", "Init.",
)
STD_TACTIC_OR_KW_ALLOWLIST = {
    "sorry", "sorryAx", "propext", "Quot.sound", "Classical.choice", "native_decide",
    "bv_decide", "norm_num", "linarith", "nlinarith", "positivity", "omega", "decide",
    "simp", "aesop", "grind", "rfl", "ext", "funext", "congr", "ring", "field_simp",
    "exact", "apply", "intro", "have", "obtain", "rcases", "cases", "induction",
    "Type", "Prop", "Sort", "Unit", "Bool", "True", "False", "Empty", "PEmpty",
    "Fintype", "MeasurableSpace", "BorelSpace", "SeparableSpace", "CompleteSpace",
    "HilbertSpace", "UnboundedOperator", "MState", "CPTPMap", "POVM", "FinDist",
    "ProbDistribution", "Measurement", "DataDomain", "HeadlineScopeLedger",
    "PermanentSorryRegistry", "TagRegistry", "RootGates", "Omnibus", "PriorRegime",
    "whole", "clauses", "special_case", "conditional_on", "toy_model", "statement_only",
    "refutes", "more_general", "research_v2", "research_v3", "kernel_only",
}


def validate_dossier_schema(doc: Any, label: str) -> list[str]:
    """Deterministic zero-dependency validator matching `dossiers/schema.v1.json` & `dossiers/schema.v2.json`."""
    errs: list[str] = []
    if not isinstance(doc, dict):
        return [f"{label}: root must be an object"]

    req_top = {
        "module", "fingerprints", "coverage_tier", "provenance", "summary",
        "epistemic_audit", "literature", "empirical", "bridge", "open_next_step",
    }
    prov_ver = ((doc.get("provenance") or {}).get("dossier_version")) if isinstance(doc.get("provenance"), dict) else None
    allowed_top = (req_top | V3_OPT_TOP_KEYS) if prov_ver == "research_v3" else req_top
    missing = req_top - set(doc.keys())
    extra = set(doc.keys()) - allowed_top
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

    ctier = doc["coverage_tier"]
    if ctier not in ("deep", "standard", "kernel_only"):
        errs.append(f"{label}: invalid coverage_tier {ctier!r}")

    prov = doc["provenance"]
    valid_spdx = ("CC0-1.0", "Apache-2.0", "MIT", "CC0-1.0 AND Apache-2.0", "Apache-2.0 AND CC0-1.0")
    if not isinstance(prov, dict) or set(prov.keys()) != {"dossier_version", "code_license", "upstream_code"}:
        errs.append(f"{label}: invalid provenance object")
    else:
        if prov["dossier_version"] not in ("research_v2", "research_v3"):
            errs.append(f"{label}: provenance.dossier_version must be 'research_v2' or 'research_v3'")
        if prov["code_license"] not in valid_spdx:
            errs.append(f"{label}: invalid code_license {prov['code_license']!r}")
        uc = prov["upstream_code"]
        if uc is not None:
            if not isinstance(uc, dict) or set(uc.keys()) != {"repo", "commit", "source_path", "license"}:
                errs.append(f"{label}: invalid provenance.upstream_code")

    min_sum_len = 12 if prov_ver == "research_v3" else 15
    summ = doc["summary"]
    if not isinstance(summ, dict) or set(summ.keys()) != {"plain_thesis", "formal_envelope", "proof_engine"}:
        errs.append(f"{label}: invalid summary object")
    else:
        for k in ("plain_thesis", "formal_envelope", "proof_engine"):
            if not isinstance(summ[k], str) or len(summ[k].strip()) < min_sum_len:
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
        if emp["tier"] not in ("E0", "E1", "E2", "E3", "E3.5", "E4"):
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

    # Validate research_v3 additive sections when dossier_version == 'research_v3'
    if prov_ver == "research_v3":
        is_ko = ctier == "kernel_only"
        ped = doc.get("pedagogy")
        if not is_ko and not isinstance(ped, dict):
            errs.append(f"{label}: research_v3 non-kernel_only requires pedagogy object")
        elif isinstance(ped, dict):
            req_ped = {"physical_picture", "paper_vs_kernel_trap", "key_equation_ascii", "glossary_anchors"}
            if set(ped.keys()) - {"try_it"} != req_ped:
                errs.append(f"{label}: invalid pedagogy keys {sorted(ped.keys())}")
            else:
                if "try_it" in ped and (not isinstance(ped["try_it"], str) or len(ped["try_it"].strip()) < 15):
                    errs.append(f"{label}: pedagogy.try_it must be a string of at least 15 characters")
                for pfk in ("physical_picture", "paper_vs_kernel_trap"):
                    if ped[pfk] is not None and not isinstance(ped[pfk], str):
                        errs.append(f"{label}: pedagogy.{pfk} must be string or null")
                if not isinstance(ped["glossary_anchors"], list) or not all(isinstance(a, str) for a in ped["glossary_anchors"]):
                    errs.append(f"{label}: pedagogy.glossary_anchors must be list of strings")

        for tk in ("history", "outside_review"):
            if tk in doc and (not isinstance(doc[tk], str) or len(doc[tk].strip()) < 15):
                errs.append(f"{label}: {tk} must be a string of at least 15 characters")
        nck = doc.get("novelty_checked")
        if "novelty_checked" in doc and (
            not isinstance(nck, dict)
            or set(nck.keys()) != {"date", "searched", "found"}
            or not all(isinstance(v, str) and len(v.strip()) >= 5 for v in nck.values())
            or not ISO_DATE_RE.match(nck["date"])
        ):
            errs.append(f"{label}: novelty_checked needs a date, what was searched and what was found")
        rds = doc.get("further_reading")
        if "further_reading" in doc and (
            not isinstance(rds, list)
            or not 1 <= len(rds) <= 6
            or not all(
                isinstance(r, dict)
                and set(r.keys()) == {"citation", "id"}
                and isinstance(r["citation"], str)
                and len(r["citation"].strip()) >= 8
                and isinstance(r["id"], str)
                and READING_ID_RE.match(r["id"])
                for r in rds
            )
        ):
            errs.append(f"{label}: further_reading needs 1 to 6 entries, each a citation and a doi: or arxiv: id")

        cfs = doc.get("counterfactuals")
        if cfs is None or not isinstance(cfs, list):
            errs.append(f"{label}: research_v3 requires counterfactuals list")
        else:
            req_cf = {"hypothesis_label", "formal_binder", "what_breaks_if_dropped", "witness_kind", "kernel_witness_decl", "witness_module"}
            for idx_cf, cf in enumerate(cfs):
                if not isinstance(cf, dict) or set(cf.keys()) != req_cf:
                    errs.append(f"{label}: invalid counterfactuals[{idx_cf}] keys")
                elif cf.get("witness_kind") not in ("kernel_theorem", "omnibus_refutation", "structural_boundary"):
                    errs.append(f"{label}: invalid counterfactuals[{idx_cf}].witness_kind")

        upci = doc.get("unification_pci")
        if not isinstance(upci, dict):
            errs.append(f"{label}: research_v3 requires unification_pci object")
        else:
            req_up = {"physics_weight", "computation_weight", "information_weight", "unification_role", "primary_pillar", "cross_pillar_bridges"}
            if set(upci.keys()) != req_up:
                errs.append(f"{label}: invalid unification_pci keys")
            else:
                for wk in ("physics_weight", "computation_weight", "information_weight"):
                    wv = upci[wk]
                    if not isinstance(wv, (int, float)) or isinstance(wv, bool) or not (0.0 <= float(wv) <= 1.0):
                        errs.append(f"{label}: invalid unification_pci.{wk}={wv!r}")
                if upci["unification_role"] not in mv2.UNIFICATION_ROLES:
                    errs.append(f"{label}: invalid unification_pci.unification_role={upci['unification_role']!r}")
                if upci["primary_pillar"] not in mv2.CANONICAL_PILLARS:
                    errs.append(f"{label}: invalid unification_pci.primary_pillar={upci['primary_pillar']!r}")
                if not isinstance(upci["cross_pillar_bridges"], list):
                    errs.append(f"{label}: unification_pci.cross_pillar_bridges must be list")

        msi = doc.get("metrology_si")
        if msi is not None:
            req_msi = {"si_dimensions", "codata_or_pdg_anchor", "characteristic_lab_scale", "breakdown_scale", "falsification_protocol"}
            if not isinstance(msi, dict) or set(msi.keys()) != req_msi:
                errs.append(f"{label}: invalid metrology_si keys")
            else:
                fprot = msi["falsification_protocol"]
                if not isinstance(fprot, dict) or set(fprot.keys()) != {"observable_inequality", "apparatus_class", "refuting_outcome", "executable_check_ref"}:
                    errs.append(f"{label}: invalid metrology_si.falsification_protocol")

        rlvr = doc.get("ai_rlvr")
        if rlvr is not None and not isinstance(rlvr, dict):
            errs.append(f"{label}: ai_rlvr must be object or null")
        elif isinstance(rlvr, dict):
            req_rl = {"license_signal", "headline_decl", "informal_claim", "key_tactic_idioms", "anti_goodhart_lesson", "difficulty_tier"}
            if set(rlvr.keys()) != req_rl:
                errs.append(f"{label}: invalid ai_rlvr keys")
            elif rlvr["license_signal"] not in ("CC0-1.0:ai-train=yes", "Apache-2.0:attribution-required"):
                errs.append(f"{label}: invalid ai_rlvr.license_signal={rlvr['license_signal']!r}")
            elif rlvr["difficulty_tier"] not in ("undergrad_core", "grad_core", "grad_research", "frontier_research"):
                errs.append(f"{label}: invalid ai_rlvr.difficulty_tier={rlvr['difficulty_tier']!r}")

        eh = doc.get("explorer_hooks")
        if eh is not None:
            if not isinstance(eh, dict) or set(eh.keys()) != {"wasm_proof_keys", "lab_cockpit", "soc_block", "os_rom", "featured_decls"}:
                errs.append(f"{label}: invalid explorer_hooks keys")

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


def _decl_exists_in_mod(decl_name: str, mod: str, mod_decls: set[str]) -> bool:
    """Strict module-local declaration existence check (defeats cross-module `.mk`/`.ext` suffix collisions)."""
    if not mod_decls:
        return False
    if decl_name in mod_decls or f"{mod}.{decl_name}" in mod_decls or f"PhysProof.{decl_name}" in mod_decls:
        return True
    suffix = "." + decl_name
    return any(d.endswith(suffix) for d in mod_decls)


_G22_HALF_OPEN_1 = re.compile(r"\[(?:[^\[\]\(\)\{\}]|\{[^{}]*\})+,(?:[^\[\]\(\)\{\}]|\{[^{}]*\})+\)")
_G22_HALF_OPEN_2 = re.compile(r"\((?:[^\[\]\(\)\{\}]|\{[^{}]*\})+,(?:[^\[\]\(\)\{\}]|\{[^{}]*\})+\]")
_G22_BOILER_RE = re.compile(
    r"formalized and typechecked directly|without unverified domain shortcuts|"
    r"all hypotheses remain explicit in the lean 4 statement|"
    r"\bformalized and typechecked\b",
    re.IGNORECASE,
)
_G22_TRAILING_ELLIP_RE = re.compile(r"(?:\.\.\.|…)\s*$")
_G22_EQ_SKIP_PROSE_SUFFIXES = ("key_equation_ascii", "observable_inequality", "upstream_code.repo", "citation_key")
_G23_OAI_IMPORT_RE = re.compile(r"^\s*(?:(?:public|private|meta)\s+)*import\s+(?:all\s+)?OAI\.", re.M)
_G23_VENDOR_ALIAS_RE = re.compile(r":=\s*@?(?:OAI|EllipticPdes|OSReconstruction)\.")

_G24_SENT_END_RE = re.compile(r"""[.!?](?:["')\]`]*)$""")
_G24_DANGLING_LAST_WORDS = frozenset({
    "the", "a", "an", "of", "to", "in", "for", "with", "and", "or", "by", "at", "on", "as",
    "that", "which", "from", "into", "than", "whereas", "because", "without", "while", "where",
    "when", "if", "is", "are", "was", "were", "be", "being", "been", "has", "have", "had",
    "can", "could", "may", "might", "shall", "should", "will", "would", "must", "only", "not",
    "no", "nor", "all", "any", "its", "their", "our", "your", "my", "his", "her", "this",
    "these", "those", "over", "under", "between", "among", "across", "via", "such", "both",
    "each", "every", "some", "more", "most", "but", "so", "yet", "also", "even", "just",
    "still", "already", "rather", "instead", "within", "through", "around", "about", "against",
    "toward", "towards", "upon", "onto", "per", "unlike", "during", "before", "after", "since",
    "until", "unless", "whether", "whose", "whom", "who", "what", "how",
    "distant", "addition", "formalized", "typechecked", "other", "another",
    "requires", "requiring", "yields", "yielding", "gives", "giving", "makes", "making",
    "forces", "forcing", "ensures", "ensuring", "proves", "proving", "shows", "showing",
    "uses", "using", "mapping", "takes", "taking", "preserves", "preserving",
    "controlling", "reduces", "reducing", "splitting",
    "embeds", "embedding", "satisfies", "satisfying", "contains", "containing",
    "depends", "depending", "relies", "relying", "avoids", "avoiding",
    "prevents", "preventing", "blocks", "blocking", "converts", "converting",
    "lifts", "lifting", "pushes", "pushing", "normalizes", "normalizing",
    "couples", "coupling", "matching", "tracking",
    "bounding", "encodes", "encoding", "separates", "separating",
    "combines", "combining", "replaces", "replacing", "restricts", "restricting",
    "isolates", "isolating", "generates", "generating", "identifies", "identifying",
    "approximates", "approximating", "compares", "comparing", "evaluates", "evaluating",
    "computes", "computing", "establishes", "establishing", "characterizes", "characterizing",
    "eliminates", "eliminating", "handles", "handling", "treats", "treating",
    "assumes", "assuming", "invokes", "invoking", "cites", "citing",
    "omits", "omitting", "ignores", "ignoring", "drops", "dropping", "applies", "applying",
    "builds", "building", "carries", "carrying", "produces", "producing",
    "creates", "creating", "forming", "leaving", "keeps", "keeping",
    "turning", "setting", "gets", "getting", "lets", "letting",
    "becomes", "becoming", "very", "quite", "merely", "solely", "strictly",
    # Trailing prepositions / binary operators
    "inside", "outside", "within", "across", "between", "among", "under", "over",
    "beyond", "behind", "beneath", "beside", "near", "toward", "towards", "upon",
    "onto", "throughout", "along", "around", "against", "despite", "except",
    "without", "via", "per", "plus", "minus", "versus",
    # Unambiguously transitive-only 3rd-person singular verbs (non-nouns)
    "induces", "multiplies", "yields", "defines", "proves", "forces", "requires",
    "contains", "includes", "provides", "constructs", "verifies", "tracks",
    "embeds", "lacks", "allows", "permits", "forbids", "rejects", "accepts",
    "denies", "refuses", "admits", "avoids", "removes", "strips", "reduces",
    "extends", "integrates", "calculates", "derives", "obtains", "recovers",
    "extracts", "selects", "chooses", "picks", "validates", "certifies", "confirms",
    "exhibits", "demonstrates", "asserts", "expresses", "represents", "captures",
    "erases", "forgets", "compresses", "predicts", "judges", "substitutes",
    "cancels", "factorizes", "diagonalizes", "determines", "implies", "entails",
    "triggers", "causes", "receives", "invokes", "executes", "simulates",
    "describes", "classifies", "distinguishes", "locates", "connects", "joins",
    "unifies", "translates", "converts", "transforms", "rescales", "reweights",
    "accumulates", "collects", "gathers", "packs", "unpacks", "decodes", "parses",
    "emits", "delivers", "supplies", "assigns", "allocates", "reserves",
    "preserves", "maintains", "retains", "conserves", "violates", "destroys",
    "loses", "raises", "lowers", "tightens", "loosens", "strengthens", "weakens",
    "sharpens", "improves", "refines", "generalizes", "specializes", "instantiates",
    "realizes", "implements", "satisfies", "fulfills", "obeys", "respects",
    "exceeds", "surpasses", "underlies", "underpins", "justifies", "warrants",
    "disproves", "refutes", "contradicts", "negates", "falsifies", "invalidates",
    "excludes", "precludes", "prohibits", "bans", "bars", "halves",
})
_G24_DET_OR_PREP = frozenset({
    "a", "an", "the", "its", "their", "his", "her", "our", "my", "your",
    "this", "that", "these", "those", "any", "every", "each", "some", "no",
    "for", "of", "in", "on", "by", "to", "from", "with", "over", "under",
    "into", "onto", "as", "and", "or", "via", "at", "between", "within",
    "across", "through", "without",
})
_G24_ATTRIBUTIVE_ADJ_END = frozenset({
    "explicit", "implicit", "pure", "bilinear", "factorized", "measurable",
    "spectral", "linear-time", "bounded", "unbounded", "finite", "infinite",
    "discrete", "continuous", "compact", "local", "global", "strict", "exact",
    "canonical", "concrete", "real", "quantum", "classical", "algebraic",
    "analytic", "geometric", "topological", "uniform", "positive", "negative",
    "nonnegative", "nonpositive", "symmetric", "antisymmetric", "hermitian",
    "unitary", "orthogonal", "abelian", "nonabelian", "linear", "nonlinear",
    "quadratic", "cubic", "polynomial", "exponential", "logarithmic", "asymptotic",
    "physical", "formal", "numerical", "empirical", "computational", "effective",
    "intrinsic", "extrinsic", "internal", "external", "ambient", "initial",
    "final", "adjacent", "corresponding", "underlying", "associated", "isomorphic",
    "conformal", "isometric", "monotone", "monotonic", "convex", "concave",
    "rational", "integer", "natural", "single", "double", "triple", "multiple",
    "pairwise", "mutual", "coupled", "entangled", "separable", "thermal",
    "fermionic", "bosonic", "chiral", "modular", "causal", "spacelike",
    "timelike", "null", "relativistic", "static", "stationary", "dynamical",
    "kinetic", "gravitational", "electromagnetic", "magnetic", "electric",
    "nuclear", "atomic", "molecular", "rotational", "vibrational", "electronic",
    "optical", "chaotic", "ergodic", "stochastic", "deterministic",
    "probabilistic", "statistical", "thermodynamic", "entropic", "algorithmic",
    "computable", "decidable", "provable", "verifiable", "falsifiable",
    "faithful", "trusted", "verified", "certified", "sealed", "locked", "pinned",
    "arbitrary", "fixed", "given", "known", "unknown", "raw", "bare", "net",
    "partial", "minimal", "maximal", "optimal", "unique", "distinct", "direct",
    "indirect", "joint", "marginal", "conditional", "relative", "absolute",
    "smooth", "holomorphic", "harmonic", "elliptic", "hyperbolic", "parabolic",
    "dense", "complete", "integrable", "differentiable", "invertible", "singular",
    "nonsingular", "irreducible", "reducible", "connected", "open", "closed",
    "nontrivial", "non-trivial", "nonzero", "non-zero", "finite-dimensional",
    "infinite-dimensional", "self-adjoint", "positive-definite", "well-formed",
})
_G24_SAFE_ADJ_BIGRAMS = frozenset({
    ("in", "general"), ("in", "full"), ("in", "total"), ("the", "same"),
    ("at", "all"), ("in", "short"), ("in", "brief"), ("in", "detail"),
    ("in", "effect"), ("in", "practice"), ("in", "theory"), ("in", "turn"),
    ("in", "part"), ("in", "bulk"), ("by", "hand"), ("on", "hand"),
    ("at", "rest"), ("at", "hand"), ("to", "zero"), ("of", "zero"),
    ("from", "zero"), ("at", "zero"), ("near", "zero"), ("for", "free"),
    ("and", "positive"), ("and", "negative"), ("and", "finite"), ("and", "compact"),
    ("and", "bounded"), ("and", "continuous"), ("and", "complete"), ("and", "unique"),
    ("and", "exact"), ("and", "real"), ("and", "symmetric"), ("and", "unitary"),
    ("and", "closed"), ("and", "open"), ("and", "dense"), ("and", "smooth"),
    ("and", "convex"), ("and", "monotone"), ("and", "invertible"), ("and", "measurable"),
    ("and", "integrable"), ("and", "connected"), ("and", "irreducible"), ("and", "decidable"),
    ("and", "computable"), ("and", "nonnegative"), ("and", "nonzero"), ("and", "nontrivial"),
    ("or", "negative"), ("or", "positive"), ("or", "zero"), ("or", "finite"), ("or", "infinite"),
    ("or", "closed"), ("or", "open"), ("or", "real"), ("or", "complex"), ("or", "equal"),
})
_G24_DANGLING_BIGRAMS = frozenset({
    "whereas the", "at distant", "in addition", "if and", "and only", "such as",
    "rather than", "instead of", "as well", "according to", "due to", "up to",
    "out of", "part of", "kind of", "sort of", "number of", "set of", "pair of",
    "class of", "family of", "one of", "two of", "some of", "all of", "each of",
    "none of", "most of", "many of", "both of", "in the", "of the", "on the",
    "to the", "for the", "with the", "by the", "from the", "into the", "over the",
    "under the", "across the", "within the", "through the", "between the",
    "in lean", "whereas lean", "inside lean", "inside the",
})
_G24_GENERIC_STOPWORDS = frozenset({
    "the", "and", "for", "with", "from", "that", "this", "these", "those", "into", "onto",
    "over", "under", "within", "without", "where", "when", "while", "whereas", "because",
    "lean", "mathlib", "kernel", "theorem", "theorems", "lemma", "lemmas", "proof", "proofs",
    "module", "modules", "formal", "formalized", "formalization", "typechecked", "verified",
    "statement", "statements", "hypotheses", "hypothesis", "explicit", "explicitly",
    "system", "systems", "model", "models", "space", "spaces", "function", "functions",
    "property", "properties", "physproof", "foundations", "analysis", "physics", "algebra",
    "validation", "targets", "util", "pure", "core", "bridge", "cert", "test", "basic",
    "main", "def", "prop", "type", "nat", "int", "real", "bool", "list", "set", "all", "any",
    "zero", "one", "two", "non", "not", "only", "uses", "using", "via", "direct", "directly",
    "inside", "remain", "remains", "textbooks", "textbook", "informal", "paper", "papers",
    "standard", "classical", "general", "finite", "exact", "bound", "bounds", "value", "values",
    "proves", "shows", "gives", "makes", "requires", "must", "can", "are", "was", "were",
    "has", "have", "had", "its", "their", "every", "each", "both", "some", "more", "most",
    "than", "then", "also", "just", "only", "such", "here", "there", "which", "what", "does",
})
_G24_SORRY_FALSE_CLAIM_RE = re.compile(
    r"(?:formalized and typechecked|verified directly inside the lean 4 kernel|"
    r"pure-kernel verified|sorry-free|\b(?:0|zero|no)\s+sorry(?:\b|s\b)|"
    r"\baxiom-free\b|without\s+sorry)",
    re.IGNORECASE,
)


def _split_camel_and_ident(raw: str) -> list[str]:
    s = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", raw)
    s = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", s)
    toks = [t.lower() for t in re.findall(r"[A-Za-z][A-Za-z0-9']{1,}", s)]
    # Keep 2-char alphanumeric math symbols like e8, s3, l2, u1, su, so, sl, rg, pi
    return [t for t in toks if len(t) >= 3 or (len(t) == 2 and (any(c.isdigit() for c in t) or t in ("su", "so", "sl", "rg", "pi", "co", "lp", "gl", "sp", "hd", "kl", "mi")))]


def _check_sentence_complete(text: str) -> str | None:
    """Return error reason if `text` is not a complete sentence or ends in a dangling fragment."""
    st = text.strip()
    if not st:
        return "empty passage (use null instead of empty string)"
    if not _G24_SENT_END_RE.search(st):
        return f"does not end in sentence punctuation: {st[-50:]!r}"
    if st.count("||") % 2 == 1:
        return f"has unbalanced norm delimiter '||': {st[-60:]!r}"
    # Strip trailing sentence punctuation and closing quotes/parens/backticks
    core = re.sub(r"""[.!?"')\]`]+$""", "", st).strip()
    if not core:
        return "punctuation-only passage"
    # Extract last two alphabetic/hyphenated words (ignore trailing numeric/code tokens like `0` or `x`)
    raw_words = [w.strip(".,;:()[]{}\"'`") for w in core.split()]
    raw_words = [w for w in raw_words if w]
    if not raw_words:
        return "no words in passage"
    last_raw = raw_words[-1]
    # Allow explicit backticked identifiers or symbolic tokens containing digits/operators/underscores
    last_tok = core.split()[-1].rstrip(".!?\"')]} ")
    if not (last_tok.startswith("`") or "_" in last_raw or any(ch.isdigit() for ch in last_raw)):
        last_low = last_raw.lower()
        if last_low in _G24_DANGLING_LAST_WORDS:
            return f"ends in dangling word {last_raw!r}: {st[-60:]!r}"
        if len(raw_words) >= 2:
            prev_low = raw_words[-2].lower()
            bigram = f"{prev_low} {last_low}"
            if bigram in _G24_DANGLING_BIGRAMS:
                return f"ends in dangling phrase {bigram!r}: {st[-60:]!r}"
            if (prev_low in _G24_DET_OR_PREP) and (last_low in _G24_ATTRIBUTIVE_ADJ_END) and ((prev_low, last_low) not in _G24_SAFE_ADJ_BIGRAMS):
                return f"ends in chopped noun phrase {bigram!r}: {st[-60:]!r}"
    return None


def _norm_sentences_ge8(text: str) -> list[str]:
    out: list[str] = []
    for sent in re.split(r"(?<=[.!?])\s+", text.strip()):
        s_norm = re.sub(r"\s+", " ", sent.strip().lower()).strip("\"'`()[]")
        if len(s_norm.split()) >= 8:
            out.append(s_norm)
    return out


def _module_anchor_tokens(mod: str, doc: dict[str, Any], mod_decls: set[str], src_text: str | None = None) -> set[str]:
    anchors: set[str] = set()
    # 1. Module name segments (skip top-level area prefix like PhysProof/Physics/Analysis)
    parts = mod.split(".")
    tail_parts = parts[2:] if len(parts) > 2 else parts[-1:]
    for p in tail_parts:
        anchors.add(p.lower())
        anchors.update(_split_camel_and_ident(p))
    # 2. Module declaration names & their split identifiers
    for d in mod_decls:
        leaf = d.rsplit(".", 1)[-1]
        anchors.add(leaf.lower())
        anchors.update(_split_camel_and_ident(leaf))
    # 3. Equation terms, headline_decl, counterfactual binders, and literature lineage
    ped = doc.get("pedagogy") or {}
    if isinstance(ped, dict) and isinstance(ped.get("key_equation_ascii"), str):
        anchors.update(_split_camel_and_ident(ped["key_equation_ascii"]))
    rlvr = doc.get("ai_rlvr")
    if isinstance(rlvr, dict):
        if isinstance(rlvr.get("headline_decl"), str):
            hl = rlvr["headline_decl"].rsplit(".", 1)[-1]
            anchors.add(hl.lower())
            anchors.update(_split_camel_and_ident(hl))
        for rk in ("informal_claim", "anti_goodhart_lesson"):
            if isinstance(rlvr.get(rk), str):
                anchors.update(_split_camel_and_ident(rlvr[rk]))
    for cf in doc.get("counterfactuals") or []:
        if isinstance(cf, dict):
            for ck in ("hypothesis_label", "formal_binder", "what_breaks_if_dropped", "kernel_witness_decl"):
                if isinstance(cf.get(ck), str):
                    anchors.update(_split_camel_and_ident(cf[ck]))
    # 4. Domain concepts from summary & literature
    summ = doc.get("summary") or {}
    if isinstance(summ, dict):
        for sk in ("plain_thesis", "formal_envelope"):
            if isinstance(summ.get(sk), str):
                anchors.update(_split_camel_and_ident(summ[sk]))
    lit = doc.get("literature") or {}
    if isinstance(lit, dict) and isinstance(lit.get("hypothesis_delta"), str):
        anchors.update(_split_camel_and_ident(lit["hypothesis_delta"]))
    # 5. Live Lean source identifier tokens (declaration names & types) when available
    if src_text:
        for m in re.finditer(r"\b(?:theorem|lemma|def|abbrev|structure|inductive|class)\s+([A-Za-z0-9_.']+)", src_text):
            leaf = m.group(1).rsplit(".", 1)[-1]
            anchors.add(leaf.lower())
            anchors.update(_split_camel_and_ident(leaf))
    return {t for t in anchors if t not in _G24_GENERIC_STOPWORDS}


def _passage_has_module_anchor(text: str, anchors: set[str], mod_decls: set[str]) -> bool:
    if not anchors:
        return True
    toks = set(_split_camel_and_ident(text))
    # Also include exact snake_case / dotted identifiers in passage
    for m in re.findall(r"[A-Za-z][A-Za-z0-9_'.]{2,}", text):
        toks.add(m.lower())
        toks.add(m.rsplit(".", 1)[-1].lower())
    if toks & anchors:
        return True
    # Check direct substring match against any leaf decl name (>= 4 chars)
    low = text.lower()
    for d in mod_decls:
        leaf = d.rsplit(".", 1)[-1].lower()
        if len(leaf) >= 4 and leaf in low:
            return True
    return False


def _delimiters_balanced(s: str) -> bool:
    """Check balanced `()`, `[]`, AND `{}` while honoring valid mathematical half-open intervals `[a, b)` and `(a, b]`."""
    prev = None
    cur = s
    while cur != prev:
        prev = cur
        cur = _G22_HALF_OPEN_1.sub("<INTV>", cur)
        cur = _G22_HALF_OPEN_2.sub("<INTV>", cur)
    stack: list[str] = []
    pairs = {")": "(", "]": "[", "}": "{"}
    for ch in cur:
        if ch in "([{":
            stack.append(ch)
        elif ch in ")]}":
            if not stack or stack[-1] != pairs[ch]:
                return False
            stack.pop()
    return not stack


def _has_chopped_op_prose(s: str) -> bool:
    """Detect chopped operators/braces before period, closing bracket, or end of string."""
    st = s.strip()
    if not st:
        return False
    if re.search(r"\{\s*\)|\(\s*\}|\[\s*\)|\(\s*\]", st):
        return True
    if re.search(r"(?:>=|<=|!=|==|==>|<==|->|<-|=>|:=|~=|\+\+|\+/)\s*[.)\]]*$", st):
        return True
    if re.search(r"(?:\s(?:=|<|>|\+|-|\*|/|&|\||∧|∨|\.\.))\s*[.)\]]*$", st):
        return True
    if re.search(r"(?:\s(?:=|<|>|\+|-|\*|/|&|\||∧|∨|\.\.))\s*\.$", st):
        return True
    if re.search(r"\{[^{}]*\.$", st):
        return True
    return False


def _has_dangling_eq(s: str) -> bool:
    """Detect dangling binary/incomplete operators on `key_equation_ascii` / `observable_inequality`."""
    st = s.strip()
    if not st:
        return False
    if re.search(r"\{\s*\)|\(\s*\}|\[\s*\)|\(\s*\]", st):
        return True
    if re.search(r"(?:>=|<=|!=|==|==>|<==|->|<-|=>|:=|,|\s[=<>+\-*/&|∧∨])\s*$", st):
        return True
    if st.endswith(("||", "&&", "==", "!=", "<=", ">=", "->", "<-", "=>", ":=", "{", "(", "[", ",")):
        if st.endswith("||"):
            return st.count("||") % 2 != 0 or bool(re.search(r"[,;:=]\s*\|\|$", st))
        return True
    if "|" in st and st.count("|") % 2 != 0:
        stripped_sets = re.sub(r"\{[^{}]*\}", "", st)
        if stripped_sets.count("|") % 2 != 0 and not re.search(r"\|[^|]+\|$", stripped_sets):
            if re.search(r"\|<[^>]*$", stripped_sets):
                return True
    return False


def _walk_dossier_strings(obj: Any, path: str = ""):
    if isinstance(obj, str):
        yield path, obj
    elif isinstance(obj, dict):
        for k, v in obj.items():
            yield from _walk_dossier_strings(v, f"{path}.{k}" if path else k)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            yield from _walk_dossier_strings(v, f"{path}[{i}]")


def _module_to_lean_rel(mod: str) -> str:
    if mod == "PhysProof":
        return "PhysProof.lean"
    if mod.startswith("PhysProof."):
        return mod.replace(".", "/") + ".lean"
    return "vendor/elliptic-pde/" + mod.replace(".", "/") + ".lean"


def c4_ceiling_faults(env_doc: dict[str, Any], extra_witnesses: list[dict[str, Any]] | None = None) -> list[str]:
    """Evidence links that ignore the ceiling, with the capped modules worked out again from the grades in the manifest."""
    capped = set(env_doc.get("permanentSorryModules") or [])
    capped |= {str(h["module"]) for h in env_doc.get("headlineScopes") or [] if h.get("module") and h.get("grade") in ("toy_model", "statement_only")}
    dump = env_doc.get("empiricalDump") or {}
    faults = [
        f"{w.get('validationTheorem')} counts as evidence for the capped module {w['theoryModule']}"
        for w in [*(dump.get("e3Witnesses") or []), *(extra_witnesses or [])]
        if w.get("theoryModule") in capped
    ]
    faults += [
        f"rejected candidate {r.get('validationTheorem')} has the wrong c4Blocked mark for {r.get('theoryModule')}"
        for r in dump.get("e3RejectedCandidates") or []
        if (r.get("theoryModule") in capped) is not (r.get("c4Blocked") is True)
    ]
    return faults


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
    single_paths: list[Path] | None = None,
    git_ref: str | None = None,
    working_tree: bool = False,
    strict: bool = False,
) -> tuple[bool, dict[str, Any]]:
    """Run all 23 offline CI gates + Automated 4-Pair E3 Calibration Suite (zero network)."""
    t0 = time.perf_counter()
    errors: list[str] = []
    warnings: list[str] = []

    # Default to committed HEAD when PhysProof is a git repo (unless --working-tree is passed)
    # so Gate 4, Gate 21, and Gate 23 always read from a single consistent committed snapshot.
    effective_git_ref: str | None = git_ref
    if effective_git_ref is None and not working_tree and physproof_dir and (physproof_dir / ".git").exists():
        chk_head = subprocess.run(
            ["git", "-C", str(physproof_dir), "rev-parse", "--verify", "HEAD"],
            capture_output=True, text=True,
        )
        if chk_head.returncode == 0:
            effective_git_ref = "HEAD"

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
    reading_papers = load_reading_lock()["papers"]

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

    # Index HeadlineScopeLedger grades (from env-manifest + compiled tags.json shards) and PermanentSorryRegistry
    hs_by_mod: dict[str, list[dict[str, Any]]] = {}
    seen_hs_keys: set[tuple[str, str]] = set()
    for h in env_doc.get("headlineScopes") or []:
        if h.get("module"):
            hk = (str(h["module"]), str(h.get("decl") or ""))
            seen_hs_keys.add(hk)
            hs_by_mod.setdefault(str(h["module"]), []).append(h)
    tags_cand = data_dir / "tags.json"
    if not tags_cand.is_file():
        tags_cand = REPO_ROOT / "public" / "data" / "tags.json"
    if tags_cand.is_file():
        try:
            tdoc = json.loads(tags_cand.read_text(encoding="utf-8"))
            for h in (tdoc.get("scopes") or tdoc.get("headline_scopes") or []):
                if isinstance(h, dict) and h.get("module") and h.get("grade"):
                    hk = (str(h["module"]), str(h.get("decl") or ""))
                    if hk not in seen_hs_keys:
                        seen_hs_keys.add(hk)
                        hs_by_mod.setdefault(str(h["module"]), []).append(h)
        except Exception:
            pass
    perm_sorry_set = set(env_doc.get("permanentSorryModules") or [])

    # Index B3 verified modules from soc.json
    b3_soc_by_mod: dict[str, dict[str, Any]] = {}
    for edge in soc_doc.get("theorem_to_silicon_chain") or []:
        pm = edge.get("physproof_module") or edge.get("physproofModule")
        if pm:
            b3_soc_by_mod[str(pm)] = edge

    # Index Engine 2A E3 witnesses filtered by Citation Lockfile C2 verification!
    verified_e3_by_mod: dict[str, list[dict[str, Any]]] = {}
    for w in empirical_grades.counted_witnesses(emp_dump.get("e3Witnesses")):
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
        live_items, _, live_sources = collect_three_citation_stores(physproof_dir, git_ref=effective_git_ref)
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

    # Load glossary anchor IDs for Gate 16
    glossary_ids: set[str] = set()
    g_src_p = REPO_ROOT / "public" / "glossary_data.js"
    if g_src_p.is_file():
        glossary_ids = {str(e["id"]) for e in g15._extract_js_glossary_entries(g_src_p.read_text(encoding="utf-8")) if e.get("id")}

    # Index all Omnibus / Validation measurement DOIs for Gate 20
    omnibus_dois: set[str] = {
        f"doi:{normalize_doi(str(m.get('doi') or ''))}"
        for m in (emp_dump.get("measurements") or [])
        if m.get("doi")
    }

    total_wire_zone3_bytes = 0

    def _verify_one_dossier(doc: dict[str, Any], rel_lbl: str, fp_override: dict[str, Any] | None = None) -> None:
        nonlocal total_wire_zone3_bytes
        s_errs = validate_dossier_schema(doc, rel_lbl)
        if s_errs:
            errors.extend(f"[Gate 1] {e}" for e in s_errs)
            return

        mod = doc["module"]
        mm = mod_metrics.get(mod)
        if not mm:
            errors.append(f"[Gate 2] {rel_lbl}: module {mod!r} missing from env-manifest.json moduleMetrics")
            return

        prov_ver = doc["provenance"]["dossier_version"]
        is_v3 = prov_ver == "research_v3"
        ctier = doc["coverage_tier"]
        is_ko = ctier == "kernel_only"

        # Gate 2: Triple Fingerprint Check
        fp_exp = fp_override or mm.get("fingerprints") or {}
        for fpk in ("decl_sig_sha256", "axiom_closure_sha256", "empirical_links_sha256"):
            if doc["fingerprints"].get(fpk) != fp_exp.get(fpk):
                errors.append(
                    f"[Gate 2] {rel_lbl}: {fpk} drift (dossier={str(doc['fingerprints'].get(fpk))[:12]} vs env={str(fp_exp.get(fpk))[:12]})"
                )

        # Gate 3 & Gate 18a: Declaration Existence (module-local for adversarial_guards!)
        m_decls = decls_by_mod.get(mod, set())
        for g in doc["epistemic_audit"]["adversarial_guards"]:
            if is_v3:
                if not _decl_exists_in_mod(g, mod, m_decls):
                    errors.append(f"[Gate 18] {rel_lbl}: adversarial_guard {g!r} must resolve locally inside {mod}")
            elif not _decl_exists(g, all_decls, m_decls):
                errors.append(f"[Gate 3] {rel_lbl}: adversarial_guard {g!r} absent from Layer-2 env-manifest")
        if is_v3 and not is_ko:
            mm_guards = (mm.get("epistemicAudit") or {}).get("adversarial_guards") or (mm.get("epistemicAudit") or {}).get("adversarialGuards") or []
            if len(mm_guards) > 0 and len(doc["epistemic_audit"]["adversarial_guards"]) == 0:
                errors.append(f"[Gate 18] {rel_lbl}: module has {len(mm_guards)} kernel adversarialGuards but dossier lists 0")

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

        # Gate 4 & Gate 17a: Hard-fail on ALL dossier-referenced citations & semantic title match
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

        for reading in doc.get("further_reading") or []:
            problem = reading_problem(reading["citation"], reading_papers.get(canonical(reading["id"])))
            if problem:
                errors.append(f"[Gate 4] {rel_lbl}: further_reading {reading['id']} ({reading['citation']!r}) {problem}")

        cit_titles_blob: list[str] = []
        has_manual_repo_anchor = False
        for ck in sorted(referenced_ckeys):
            if ck.startswith("doi:") and SYNTHETIC_DOI_RE.match(ck[4:]):
                errors.append(f"[Gate 4] {rel_lbl}: synthetic demo DOI banned: {ck}")
                continue
            lent = lock_entries.get(ck)
            if not isinstance(lent, dict):
                errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} absent from citation_lock.json")
                continue
            if lent.get("status") not in ("verified", "manual_primary_source"):
                errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} has status={lent.get('status')!r} (must be verified/manual_primary_source)")
            elif lent.get("retracted") is True:
                errors.append(f"[Gate 4] {rel_lbl}: citation_key {ck!r} is RETRACTED")
            notes_s = str(lent.get("notes") or "")
            if "low_title_overlap" in notes_s:
                errors.append(f"[Gate 17] {rel_lbl}: citation_key {ck!r} failed semantic title match ({notes_s})")
            if lent.get("status") == "manual_primary_source":
                has_manual_repo_anchor = True
            res_obj = lent.get("resolved") or {}
            if isinstance(res_obj, dict):
                cit_titles_blob.append(str(res_obj.get("title") or ""))
                cit_titles_blob.append(str(res_obj.get("container") or ""))
            cit_titles_blob.extend(str(x) for x in (lent.get("bib_keys") or []))

        # Gate 5: Summary word cap
        summ = doc["summary"]
        total_words = len(f"{summ['plain_thesis']} {summ['formal_envelope']} {summ['proof_engine']}".split())
        word_cap = 120 if ctier == "deep" else (85 if ctier == "standard" else 65)
        if total_words > (word_cap if is_v3 else 120):
            errors.append(f"[Gate 5] {rel_lbl}: summary has {total_words} words (limit <= {word_cap if is_v3 else 120})")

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
            if tier in ("E3", "E3.5", "E4") or not doc["epistemic_audit"]["permanent_e3_ceiling"]:
                errors.append(f"[Gate 10] {rel_lbl}: YangMillsMassGap has a PERMANENT E3 CEILING (must never be >=E3 and permanent_e3_ceiling must be true)")
            upg_ym = emp["regime_and_breakdown"].get("missing_omnibus_upgrade")
            if not isinstance(upg_ym, dict) or upg_ym.get("status") != "permanently_ineligible":
                errors.append(f"[Gate 10] {rel_lbl}: YangMillsMassGap missing_omnibus_upgrade.status must be 'permanently_ineligible'")

        named = empirical_grades.named_grade(mod)
        if named and tier != named:
            errors.append(f"[Gate 10] {rel_lbl}: scripts/empirical_grades.py sets {named} for this module, but the page says {tier}")
        elif tier in ("E3.5", "E4") and not named:
            errors.append(f"[Gate 10] {rel_lbl}: {tier} is only for the modules named in scripts/empirical_grades.py")

        if tier == "E3":
            is_certificate = mod in empirical_grades.E3_CERTIFICATES
            if has_toy_or_stmt or exp_perm or doc["epistemic_audit"]["permanent_e3_ceiling"]:
                errors.append(f"[Gate 10] {rel_lbl}: E3 FORBIDDEN on toy_model / statement_only / PermanentSorryRegistry / permanent_e3_ceiling module")
            if is_certificate:
                # The certificate holds the published values itself, so there is no link to find.
                if not emp["benchmarks"] and mod not in empirical_grades.E3_AWAITING_CITATION_LOCK:
                    errors.append(f"[Gate 10] {rel_lbl}: an E3 certificate must list the published values it checks as benchmarks")
            elif not mod_e3:
                errors.append(f"[Gate 10] {rel_lbl}: E3 claimed but Engine 2A 4-conjunct predicate found 0 verified E3 witnesses")
            if not emp["e3_kernel_witnesses"]:
                if not is_certificate:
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

        # Measure wire-compacted Zone-3 bytes across all dossiers (v2 + v3)
        wire_doc = mv2.wire_compact_dossier(doc)
        wire_bytes = len(json.dumps(wire_doc, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
        total_wire_zone3_bytes += wire_bytes

        # Gates 16..20 (Dossier v3 Anti-Hallucination & Tiered Byte-Cap Suite)
        if is_v3:
            # Gate 16: Tiered Wire Byte Cap + Pedagogy Word Envelope + Glossary Anchors
            byte_cap = WIRE_BYTE_CAPS[ctier]
            if wire_bytes > byte_cap:
                errors.append(f"[Gate 16] {rel_lbl}: wire-compact dossier size {wire_bytes} B exceeds {ctier} cap ({byte_cap} B)")
            ped = doc.get("pedagogy")
            if isinstance(ped, dict):
                pp_val = ped.get("physical_picture")
                tr_val = ped.get("paper_vs_kernel_trap")
                if pp_val is not None:
                    pp_w = len(str(pp_val).split())
                    if pp_w == 0 or pp_w > 80:
                        errors.append(f"[Gate 16] {rel_lbl}: pedagogy.physical_picture has {pp_w} words (expected null or 1..80)")
                ti_val = ped.get("try_it")
                if ti_val is not None and not 1 <= len(str(ti_val).split()) <= 80:
                    errors.append(f"[Gate 16] {rel_lbl}: pedagogy.try_it has {len(str(ti_val).split())} words (expected 1..80)")
                if tr_val is not None:
                    tr_w = len(str(tr_val).split())
                    if tr_w == 0 or tr_w > 90:
                        errors.append(f"[Gate 16] {rel_lbl}: pedagogy.paper_vs_kernel_trap has {tr_w} words (expected null or 1..90)")
                if glossary_ids:
                    for ga in ped.get("glossary_anchors") or []:
                        if ga not in glossary_ids:
                            errors.append(f"[Gate 16] {rel_lbl}: pedagogy.glossary_anchors id {ga!r} not in public/glossary_data.js")

            # Gate 17: Citation Topic-Overlap & Counterfactual Witness Resolution
            if not is_ko and not mod_e3 and not emp["corpus_validation_links"] and not has_manual_repo_anchor:
                cit_toks = _extract_tokens(" ".join(cit_titles_blob))
                mod_toks = _extract_tokens(
                    " ".join([mod.replace(".", " "), summ["plain_thesis"], summ["formal_envelope"], " ".join(sorted(m_decls))])
                )
                if cit_toks and mod_toks and len(cit_toks & mod_toks) == 0:
                    errors.append(f"[Gate 17] {rel_lbl}: zero lexical domain overlap between cited paper titles and module {mod}")
            cfs = doc.get("counterfactuals") or []
            if not is_ko and len(m_decls) > 0 and len(cfs) < 1:
                errors.append(f"[Gate 17] {rel_lbl}: non-empty {ctier} theory dossier requires >= 1 counterfactual entry")
            for idx_cf, cf in enumerate(cfs):
                wk = cf.get("witness_kind")
                kw = cf.get("kernel_witness_decl")
                if wk in ("kernel_theorem", "omnibus_refutation"):
                    if not kw or not _decl_exists(str(kw), all_decls, m_decls):
                        errors.append(f"[Gate 17] {rel_lbl}: counterfactuals[{idx_cf}] witness {kw!r} absent from env-manifest")

            # Gate 18b: Prose Backtick Resolution & Unification PCI Simplex Validation
            prose_chunks = [
                summ["plain_thesis"],
                summ["formal_envelope"],
                summ["proof_engine"],
                doc["literature"]["hypothesis_delta"],
                doc["epistemic_audit"]["audit_notes"],
            ]
            if isinstance(ped, dict):
                prose_chunks.extend(
                    x for x in (ped.get("physical_picture"), ped.get("paper_vs_kernel_trap"))
                    if isinstance(x, str)
                )
            for tok in PROSE_BACKTICK_RE.findall(" ".join(prose_chunks)):
                if tok in STD_TACTIC_OR_KW_ALLOWLIST or tok.startswith(STD_EXTERNAL_PREFIXES):
                    continue
                if tok in mod_metrics or f"PhysProof.{tok}" in mod_metrics:
                    continue
                if ("." in tok or "_" in tok) and not tok.startswith("PP-"):
                    if not _decl_exists(tok, all_decls, m_decls) and tok not in companion_decls and tok.rsplit(".", 1)[-1] not in companion_decls:
                        errors.append(f"[Gate 18] {rel_lbl}: unresolved backticked Lean identifier `{tok}` in prose")

            upci = doc.get("unification_pci")
            if isinstance(upci, dict):
                w_tot = float(upci["physics_weight"]) + float(upci["computation_weight"]) + float(upci["information_weight"])
                if abs(w_tot - 1.0) > 0.006:
                    errors.append(f"[Gate 18] {rel_lbl}: unification_pci weights sum to {w_tot:.4f} (must equal 1.0 ± 0.006)")
                if upci["unification_role"] == "triadic_nexus":
                    if min(float(upci["physics_weight"]), float(upci["computation_weight"]), float(upci["information_weight"])) < 0.18:
                        errors.append(f"[Gate 18] {rel_lbl}: triadic_nexus requires min(w_P, w_C, w_I) >= 0.18")
                if mod.startswith(("PhysProof.Util.", "PhysProof.Axioms.")) or mod in ("PhysProof", "PhysProof.All", "PhysProof.Linter"):
                    if upci["unification_role"] != "plumbing_or_gate":
                        errors.append(f"[Gate 18] {rel_lbl}: utility/axiom/barrel module must use unification_role='plumbing_or_gate'")
                for cpb in upci.get("cross_pillar_bridges") or []:
                    tmod = str(cpb.get("target_module") or "")
                    if tmod not in mod_metrics:
                        errors.append(f"[Gate 18] {rel_lbl}: cross_pillar_bridge target_module {tmod!r} absent from env-manifest")

            # Gate 19: novelty_class Anti-Inflation Lock & metrology_si Firewall
            nov = doc["literature"]["ecosystem_parity"]["novelty_class"]
            if doc["provenance"]["upstream_code"] is not None or mod.startswith(("PhysProof.ThirdParty.", "EllipticPdes.")):
                if nov != "upstream_port":
                    errors.append(f"[Gate 19] {rel_lbl}: third-party/upstream module must set novelty_class='upstream_port' (got {nov!r})")
            elif expected_grade in ("toy_model", "statement_only") or exp_perm or is_ko:
                if nov not in ("scaffolding_or_toy", "upstream_port"):
                    errors.append(f"[Gate 19] {rel_lbl}: toy_model / permanent_sorry / kernel_only module must set novelty_class='scaffolding_or_toy' (got {nov!r})")
            elif nov == "first_known_formalization":
                par = doc["literature"]["ecosystem_parity"]
                for pk in ("mathlib4", "coq_rocq", "isabelle_afp"):
                    pv_low = str(par.get(pk) or "").strip().lower()
                    if not any(neg_w in pv_low for neg_w in ("none", "absent", "no ", "not ", "partial", "only ", "lacks", "without", "finite-dim only", "1d only")):
                        errors.append(f"[Gate 19] {rel_lbl}: first_known_formalization contradicted by non-absent {pk} parity {par.get(pk)!r}")

            msi = doc.get("metrology_si")
            if tier == "E0" and msi is not None:
                errors.append(f"[Gate 19] {rel_lbl}: E0 module must have metrology_si=null (zero fabricated SI units on pure math/logic)")
            elif tier != "E0" and not isinstance(msi, dict):
                errors.append(f"[Gate 19] {rel_lbl}: {tier} module requires non-null metrology_si with SI units and falsification protocol")

            # Gate 20: Omnibus Numeric/DOI Parity & SPDX-Locked ai_rlvr
            for idx_b, b in enumerate(emp["benchmarks"]):
                if b.get("in_physproof_omnibus") and omnibus_dois and b["citation_key"] not in omnibus_dois:
                    errors.append(f"[Gate 20] {rel_lbl}: benchmarks[{idx_b}] claims in_physproof_omnibus=true with citation_key {b['citation_key']!r} absent from Omnibus Measurements")
            rlvr = doc.get("ai_rlvr")
            if isinstance(rlvr, dict):
                exp_sig = "CC0-1.0:ai-train=yes" if doc["provenance"]["code_license"] == "CC0-1.0" else "Apache-2.0:attribution-required"
                if rlvr["license_signal"] != exp_sig:
                    errors.append(f"[Gate 20] {rel_lbl}: ai_rlvr.license_signal={rlvr['license_signal']!r} != SPDX-locked {exp_sig!r}")
                if m_decls and not _decl_exists_in_mod(str(rlvr["headline_decl"]), mod, m_decls):
                    errors.append(f"[Gate 20] {rel_lbl}: ai_rlvr.headline_decl {rlvr['headline_decl']!r} absent from {mod}")

    # Single-file or custom cone directory fast verification mode (`--single`)
    if single_paths:
        checked_single = 0
        for sp_in in single_paths:
            targets = sorted(p for p in sp_in.rglob("*.json") if not p.name.startswith("schema.")) if sp_in.is_dir() else [sp_in]
            if not targets:
                errors.append(f"[Gate 1] {sp_in.name}: no dossier JSON files in this folder")
            for df in targets:
                checked_single += 1
                rel_lbl = df.name
                try:
                    raw_obj = json.loads(df.read_text(encoding="utf-8"))
                except Exception as exc:
                    errors.append(f"[Gate 1] {rel_lbl}: invalid JSON ({exc})")
                    continue
                items_to_check = list(raw_obj.values()) if (isinstance(raw_obj, dict) and "module" not in raw_obj and all(isinstance(v, dict) for v in raw_obj.values())) else (raw_obj if isinstance(raw_obj, list) else [raw_obj])
                if not items_to_check:
                    errors.append(f"[Gate 1] {rel_lbl}: holds no dossier")
                for item_doc in items_to_check:
                    _verify_one_dossier(item_doc, f"{rel_lbl}:{item_doc.get('module', '?')}")
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
        return len(errors) == 0, {
            "ok": len(errors) == 0,
            "elapsed_ms": elapsed_ms,
            "dossiers_checked": checked_single,
            "shard_dossiers_checked": 0,
            "wire_zone3_bytes": total_wire_zone3_bytes,
            "citation_lock_entries": len(lock_entries),
            "validation_doi_audit": val_audit,
            "calibration_suite": [],
            # None: these checks look at the whole corpus and do not run on single files.
            "negative_controls": None,
            "hygiene_checked": False,
            "hygiene_ok": None,
            "chronicle_checked": False,
            "gate15": None,
            "errors": errors,
            "warnings": warnings,
        }

    # Load all pilot / research dossiers under dossiers/<area>/*.json
    dossier_files = sorted(p for p in dossiers_dir.rglob("*.json") if not p.name.startswith("schema."))
    if not dossier_files:
        errors.append(f"[Gate 1] No dossier JSON files found under {dossiers_dir}")

    dossiers_by_mod: dict[str, dict[str, Any]] = {}
    for df in dossier_files:
        try:
            rel_lbl = df.relative_to(REPO_ROOT).as_posix()
        except ValueError:
            rel_lbl = df.relative_to(dossiers_dir).as_posix()
        try:
            doc = json.loads(df.read_text(encoding="utf-8"))
        except Exception as exc:
            errors.append(f"[Gate 1] {rel_lbl}: invalid JSON ({exc})")
            continue
        if isinstance(doc, dict) and isinstance(doc.get("module"), str):
            dossiers_by_mod[doc["module"]] = doc
        _verify_one_dossier(doc, rel_lbl)

    # Standalone Pillar Shard 20-Gate Verification (routes shard-only dossiers through identical 20-gate verifier!)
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
            raw_rd = ment.get("research_dossier")
            if not isinstance(raw_rd, dict) or mod in dossiers_by_mod:
                continue
            has_standalone_rd = True
            shard_dossiers_checked += 1
            rel_lbl = f"{shard_p.name}:{mod}"
            kt = ment.get("kernel_truth") or {}
            ek = ment.get("empirical_kernel") or {}
            rd = mv2.hydrate_wire_dossier(raw_rd, mod, kt, ek)
            if rd["module"] != mod:
                errors.append(f"[Gate 1] {rel_lbl}: research_dossier.module {rd['module']!r} != key {mod!r}")
                continue
            _verify_one_dossier(rd, rel_lbl, fp_override=kt.get("fingerprints"))
        if has_standalone_rd:
            stxt = shard_p.read_text(encoding="utf-8", errors="replace")
            for label, rx in pscan.PATTERNS:
                for m in rx.finditer(stxt):
                    errors.append(f"[Gate 12] PII/Secret in {shard_p.name}: [{label}] {m.group(0)[:40]}")

    # Corpus-wide Gate 16 Zone-3 Total Wire Budget Ceiling (all shards together)
    if total_wire_zone3_bytes > MAX_TOTAL_WIRE_BYTES:
        errors.append(
            f"[Gate 16] Total corpus wire-compacted Zone-3 dossier bytes ({total_wire_zone3_bytes:,} B) exceeds {MAX_TOTAL_WIRE_BYTES:,} B ceiling"
        )

    # Gates 21-23 (CNL-20261221-1D2A fail-closed AST/parity/grammar/.thmInfo/wrapper suite)
    g21_checked = 0
    g21_head_total = 0
    g21_live_decls_by_mod: dict[str, set[str]] = {}
    g21_src_by_mod: dict[str, str] = {}
    if physproof_dir and physproof_dir.is_dir():
        if effective_git_ref:
            ls_p = subprocess.run(
                ["git", "-C", str(physproof_dir), "ls-tree", "-r", "--name-only", effective_git_ref, "PhysProof.lean", "PhysProof"],
                capture_output=True, text=True, check=True,
            )
            committed_rels = sorted(l.strip() for l in ls_p.stdout.splitlines() if l.strip().endswith(".lean"))
        else:
            ls_p = subprocess.run(
                ["git", "-C", str(physproof_dir), "ls-files", "PhysProof.lean", "PhysProof/**/*.lean", "PhysProof/*.lean"],
                capture_output=True, text=True, check=True,
            )
            committed_rels = sorted({l.strip() for l in ls_p.stdout.splitlines() if l.strip().endswith(".lean")})
        committed_mods = {("PhysProof" if r == "PhysProof.lean" else r[:-5].replace("/", ".")): r for r in committed_rels}
        g21_head_total = len(committed_mods)

        # Gate 21a: Strict 1:1 committed `.lean`-to-dossier parity
        missing_head_mods = sorted(set(committed_mods.keys()) - set(dossiers_by_mod.keys()))
        stale_pp_mods = sorted(m for m in dossiers_by_mod.keys() if (m == "PhysProof" or m.startswith("PhysProof.")) and m not in committed_mods)
        if missing_head_mods:
            errors.append(f"[Gate 21] {len(missing_head_mods)} committed .lean module(s) missing dossiers: {missing_head_mods[:10]}")
        if stale_pp_mods:
            errors.append(f"[Gate 21] {len(stale_pp_mods)} stale non-committed PhysProof dossier(s): {stale_pp_mods[:10]}")

        # Pre-batch committed file reads via a single `git cat-file --batch` call when `effective_git_ref` is set
        git_file_cache: dict[str, str] = {}
        if effective_git_ref:
            rels_to_read = sorted({committed_mods.get(m) or _module_to_lean_rel(m) for m in dossiers_by_mod.keys()})
            req_bytes = "".join(f"{effective_git_ref}:{r}\n" for r in rels_to_read).encode("utf-8")
            cf = subprocess.run(
                ["git", "-C", str(physproof_dir), "cat-file", "--batch"],
                input=req_bytes,
                capture_output=True,
                check=True,
            )
            buf = cf.stdout
            pos = 0
            for r in rels_to_read:
                nl = buf.find(b"\n", pos)
                if nl == -1:
                    break
                hdr = buf[pos:nl].decode("utf-8", errors="replace")
                pos = nl + 1
                parts = hdr.split()
                if len(parts) >= 3 and parts[1] == "blob":
                    sz = int(parts[2])
                    git_file_cache[r] = buf[pos:pos + sz].decode("utf-8", errors="replace")
                    pos += sz + 1  # trailing newline

        for mod, doc in sorted(dossiers_by_mod.items()):
            rel = committed_mods.get(mod) or _module_to_lean_rel(mod)
            src_text = git_file_cache.get(rel) if effective_git_ref else mv2.read_repo_source_text(physproof_dir, rel)
            if src_text is None:
                continue
            g21_checked += 1
            live_sigs = mv2.extract_lean_decl_sigs_from_source(src_text)
            g21_live_decls_by_mod[mod] = {r[0] for r in live_sigs}
            g21_src_by_mod[mod] = src_text
            live_ast_sha = mv2.sha256_canonical(live_sigs)
            mm = mod_metrics.get(mod) or {}

            # Gate 21b: Live AST declaration-signature SHA-256 verification (defeats frozen prev_kt replay)
            exp_ast_sha = mm.get("astDeclSigSha256")
            if exp_ast_sha:
                if exp_ast_sha != live_ast_sha:
                    errors.append(f"[Gate 21] {mod}: env-manifest astDeclSigSha256 drift (env={str(exp_ast_sha)[:12]} vs live={live_ast_sha[:12]})")
            else:
                env_fp_sha = (mm.get("fingerprints") or {}).get("decl_sig_sha256")
                if env_fp_sha != live_ast_sha:
                    errors.append(f"[Gate 21] {mod}: env-manifest decl_sig_sha256 drift (env={str(env_fp_sha)[:12]} vs live={live_ast_sha[:12]})")
                doc_fp_sha = (doc.get("fingerprints") or {}).get("decl_sig_sha256")
                if doc_fp_sha != live_ast_sha:
                    errors.append(f"[Gate 21] {mod}: dossier decl_sig_sha256 drift (dossier={str(doc_fp_sha)[:12]} vs live={live_ast_sha[:12]})")
            if not mm.get("declSigs") and (doc.get("fingerprints") or {}).get("decl_sig_sha256") != live_ast_sha:
                errors.append(f"[Gate 21] {mod}: dossier decl_sig_sha256 != live AST hash ({str((doc.get('fingerprints') or {}).get('decl_sig_sha256'))[:12]} vs {live_ast_sha[:12]})")

            # Gate 23: `.thmInfo`-only `ai_rlvr.headline_decl` + vendor `OAI.*`/`EllipticPdes.*` wrapper novelty lock
            by_full = {r[0]: r[1] for r in live_sigs}
            by_leaf: dict[str, str] = {}
            for q, kd, _ in live_sigs:
                if kd in ("theorem", "lemma") or q.rsplit(".", 1)[-1] not in by_leaf:
                    by_leaf[q.rsplit(".", 1)[-1]] = kd
            has_thm = any(r[1] in ("theorem", "lemma") for r in live_sigs)
            rlvr = doc.get("ai_rlvr")
            if isinstance(rlvr, dict):
                if not has_thm:
                    errors.append(f"[Gate 23] {mod}: 0-theorem module must set ai_rlvr=null (got headline_decl={rlvr.get('headline_decl')!r})")
                else:
                    hl = str(rlvr.get("headline_decl") or "")
                    hl_leaf = hl.rsplit(".", 1)[-1]
                    hl_kind = by_full.get(hl) or by_leaf.get(hl_leaf)
                    if hl_kind not in ("theorem", "lemma"):
                        errors.append(f"[Gate 23] {mod}: ai_rlvr.headline_decl {hl!r} has kind={hl_kind!r} (must be theorem/lemma)")
            elif has_thm and doc.get("coverage_tier") != "kernel_only":
                errors.append(f"[Gate 23] {mod}: non-kernel_only theorem-bearing module must not set ai_rlvr=null")

            if mod.startswith("PhysProof."):
                code_only = mv2.strip_lean_comments_keep_strings(src_text)
                if _G23_OAI_IMPORT_RE.search(code_only) or _G23_VENDOR_ALIAS_RE.search(code_only):
                    nov = ((doc.get("literature") or {}).get("ecosystem_parity") or {}).get("novelty_class")
                    if nov in ("first_in_lean4", "first_known_formalization"):
                        errors.append(f"[Gate 23] {mod}: vendor wrapper/alias must not claim novelty_class={nov!r}")
                    if isinstance(rlvr, dict):
                        tacs = rlvr.get("key_tactic_idioms") or []
                        if tacs in (["exact", "simp"], ["exact"], ["simp"]):
                            errors.append(f"[Gate 23] {mod}: vendor wrapper/alias carries fabricated key_tactic_idioms={tacs!r}")

    # Gate 22: Balanced `()`/`[]`/`{}`, 0 boilerplate splices, 0 trailing `...`/`…` anywhere, 0 chopped/dangling operators, 0 placeholder equations
    for mod, doc in sorted(dossiers_by_mod.items()):
        for fp, s in _walk_dossier_strings(doc):
            if _G22_BOILER_RE.search(s):
                errors.append(f"[Gate 22] {mod}: boilerplate splice in {fp}")
            if not _delimiters_balanced(s):
                errors.append(f"[Gate 22] {mod}: unbalanced ()/[]/{{}} delimiters in {fp}: {s[:80]!r}")
            if _G22_TRAILING_ELLIP_RE.search(s.rstrip()):
                errors.append(f"[Gate 22] {mod}: trailing ellipsis fragment in {fp}: {s[-60:]!r}")
            if fp.endswith(("key_equation_ascii", "observable_inequality")):
                if ": Prop (verified in " in s:
                    errors.append(f"[Gate 22] {mod}: placeholder equation in {fp}: {s!r}")
                if _has_dangling_eq(s):
                    errors.append(f"[Gate 22] {mod}: dangling operator in {fp}: {s[-60:]!r}")
            elif not fp.endswith(_G22_EQ_SKIP_PROSE_SUFFIXES) and _has_chopped_op_prose(s):
                errors.append(f"[Gate 22] {mod}: chopped-operator artifact in {fp}: {s[-60:]!r}")

    # Gate 24: Prose Integrity, Anti-Padding Repetition, Module Specificity & sorryAx Truthfulness
    sent_to_mods: dict[str, set[str]] = {}
    for mod, doc in sorted(dossiers_by_mod.items()):
        mm = mod_metrics.get(mod) or {}
        m_decls = set(mm.get("decls") or []) | set(g21_live_decls_by_mod.get(mod) or ())
        m_axioms = set(mm.get("axioms") or [])
        has_sorry = (
            ("sorryAx" in m_axioms)
            or bool(mm.get("has_sorry"))
            or int(mm.get("sorries") or 0) > 0
            or bool((doc.get("epistemic_audit") or {}).get("permanent_sorry_protected"))
        )
        anchors = _module_anchor_tokens(mod, doc, m_decls, g21_src_by_mod.get(mod))

        ped = doc.get("pedagogy")
        if isinstance(ped, dict):
            for pf in ("physical_picture", "paper_vs_kernel_trap"):
                val = ped.get(pf)
                if val is None:
                    continue
                if not isinstance(val, str):
                    errors.append(f"[Gate 24] {mod}: pedagogy.{pf} must be string or null")
                    continue
                reason = _check_sentence_complete(val)
                if reason:
                    errors.append(f"[Gate 24] {mod}: pedagogy.{pf} {reason}")
                if not _passage_has_module_anchor(val, anchors, m_decls):
                    errors.append(f"[Gate 24] {mod}: pedagogy.{pf} names nothing specific to {mod}")
                for sn in _norm_sentences_ge8(val):
                    sent_to_mods.setdefault(sn, set()).add(mod)
                if has_sorry and _G24_SORRY_FALSE_CLAIM_RE.search(val):
                    errors.append(f"[Gate 24] {mod}: pedagogy.{pf} claims kernel/sorry-free verification but module depends on sorryAx")

            if isinstance(ped.get("try_it"), str):
                reason = _check_sentence_complete(ped["try_it"])
                if reason:
                    errors.append(f"[Gate 24] {mod}: pedagogy.try_it {reason}")
        for tk in ("history", "outside_review"):
            if isinstance(doc.get(tk), str):
                reason = _check_sentence_complete(doc[tk])
                if reason:
                    errors.append(f"[Gate 24] {mod}: {tk} {reason}")

        # Also enforce complete-sentence & non-dangling endings on all summary, literature, audit, counterfactual, and ai_rlvr prose
        summ = doc.get("summary")
        if isinstance(summ, dict):
            for sf in ("plain_thesis", "formal_envelope", "proof_engine"):
                sv = summ.get(sf)
                if isinstance(sv, str) and sv.strip():
                    reason = _check_sentence_complete(sv)
                    if reason:
                        errors.append(f"[Gate 24] {mod}: summary.{sf} {reason}")
                    if has_sorry and _G24_SORRY_FALSE_CLAIM_RE.search(sv):
                        errors.append(f"[Gate 24] {mod}: summary.{sf} claims kernel/sorry-free verification on sorryAx module")
        lit = doc.get("literature")
        if isinstance(lit, dict):
            hd = lit.get("hypothesis_delta")
            if isinstance(hd, str) and hd.strip():
                reason = _check_sentence_complete(hd)
                if reason:
                    errors.append(f"[Gate 24] {mod}: literature.hypothesis_delta {reason}")
        ea = doc.get("epistemic_audit")
        if isinstance(ea, dict):
            an = ea.get("audit_notes")
            if isinstance(an, str) and an.strip():
                reason = _check_sentence_complete(an)
                if reason:
                    errors.append(f"[Gate 24] {mod}: epistemic_audit.audit_notes {reason}")
                if has_sorry and _G24_SORRY_FALSE_CLAIM_RE.search(an):
                    errors.append(f"[Gate 24] {mod}: epistemic_audit.audit_notes claims kernel/sorry-free verification on sorryAx module")
        ons = doc.get("open_next_step")
        if isinstance(ons, str) and ons.strip():
            reason = _check_sentence_complete(ons)
            if reason:
                errors.append(f"[Gate 24] {mod}: open_next_step {reason}")
        for idx_cf, cf in enumerate(doc.get("counterfactuals") or []):
            if isinstance(cf, dict):
                wb_str = cf.get("what_breaks_if_dropped")
                if isinstance(wb_str, str) and wb_str.strip():
                    reason = _check_sentence_complete(wb_str)
                    if reason:
                        errors.append(f"[Gate 24] {mod}: counterfactuals[{idx_cf}].what_breaks_if_dropped {reason}")
        rlvr = doc.get("ai_rlvr")
        if isinstance(rlvr, dict):
            for rf in ("informal_claim", "anti_goodhart_lesson"):
                rv = rlvr.get(rf)
                if isinstance(rv, str) and rv.strip():
                    reason = _check_sentence_complete(rv)
                    if reason:
                        errors.append(f"[Gate 24] {mod}: ai_rlvr.{rf} {reason}")
                    if has_sorry and _G24_SORRY_FALSE_CLAIM_RE.search(rv):
                        errors.append(f"[Gate 24] {mod}: ai_rlvr.{rf} claims kernel/sorry-free verification on sorryAx module")

    for sn, mods_set in sorted(sent_to_mods.items()):
        if len(mods_set) > 3:
            sample_mods = ", ".join(sorted(mods_set)[:4])
            errors.append(
                f"[Gate 24] Repeated >=8-word pedagogy sentence in {len(mods_set)} dossiers (>3): {sn[:90]!r} ({sample_mods}...)"
            )

    # Strict mode parity check: grad-frontier consistency + non-zero networkAudit scope utilization
    if strict:
        gf_p = data_dir / "grad-frontier.json"
        if gf_p.is_file():
            gf_doc = json.loads(gf_p.read_text(encoding="utf-8"))
            gf_sum = gf_doc.get("summary") or {}
            ze = gf_sum.get("zero_external")
            zm = gf_sum.get("zero_mathlib")
            ze_nm = gf_sum.get("zero_external_excl_meta")
            tot_m = gf_sum.get("total_modules")
            if not isinstance(ze, int) or ze <= 0:
                errors.append(f"[Gate 21] grad-frontier.json zero_external={ze!r} (expected positive int)")
            if zm != ze:
                errors.append(f"[Gate 21] grad-frontier.json zero_mathlib={zm!r} != zero_external={ze!r}")
            if not isinstance(ze_nm, int) or (isinstance(ze, int) and ze_nm < ze):
                errors.append(f"[Gate 21] grad-frontier.json zero_external_excl_meta={ze_nm!r} < zero_external={ze!r}")
            if g21_head_total > 0 and tot_m != g21_head_total:
                errors.append(f"[Gate 21] grad-frontier.json total_modules={tot_m!r} != HEAD committed modules ({g21_head_total})")
        else:
            errors.append(f"[Gate 21] --strict requires {gf_p}")
        msu = ((env_doc.get("networkAudit") or {}).get("median_scope_utilization_pct"))
        if msu is None or float(msu) <= 0.0:
            errors.append(f"[Gate 21] env-manifest networkAudit.median_scope_utilization_pct={msu!r} (expected > 0.0%)")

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

    # Pair 4: a module graded toy_model or statement_only, or with a permanent sorry, gets no E3 witness -> E3 REJECT (C4)
    p4_faults = c4_ceiling_faults(env_doc)
    # No registered test names such a module any more, so the check also has to catch a witness that is put in here.
    p4_control = [
        c4_ceiling_faults(env_doc, [{"theoryModule": m, "validationTheorem": "control", "c4Pass": True}])
        for m in ("PhysProof.Foundations.Awareness.PhysProof", "PhysProof.Targets.YangMillsMassGap")
    ]
    p4_caught = all(len(faults) > len(p4_faults) for faults in p4_control)
    p4_ok = not p4_faults and p4_caught
    calibration.append({"pair": "Pair 4 (Awareness.PhysProof & YangMillsMassGap toy_model ceiling)", "expected": "E3 REJECT (C4)", "passed": p4_ok, "control_witnesses_caught": p4_caught})
    if not p4_ok:
        errors.append(f"[Gate 11] Calibration Pair 4 FAILED: {p4_faults or 'a witness for Awareness or YangMillsMassGap would escape the C4 ceiling'}")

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
        dossiers_dir / "schema.v2.json",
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

    hygiene_ok: bool | None = None  # None: did not run
    if run_hygiene and physproof_dir and physproof_dir.is_dir():
        hyg_script = SCRIPT_DIR / "check_lean_hygiene.py"
        if hyg_script.is_file():
            res = subprocess.run(
                [sys.executable, str(hyg_script), "--physproof-dir", str(physproof_dir)],
                capture_output=True,
                text=True,
            )
            hygiene_ok = res.returncode == 0
            if not hygiene_ok:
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

    # Gate 25: Offline Proof Quality & Verify-Sigs 1:1 Parity (<35 ms, fail-closed on unbacked PPL3 bits 12..15)
    import quality_ledger_build as qlb
    g25_proofs_doc = json.loads(g15_proofs_p.read_text(encoding="utf-8")) if g15_proofs_p.is_file() else {}
    g25_errors = qlb.verify_gate25_proof_quality_parity(data_dir=data_dir, proofs_doc=g25_proofs_doc)
    if g25_errors:
        errors.extend(g25_errors)

    elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 1)
    report = {
        "ok": len(errors) == 0,
        "elapsed_ms": elapsed_ms,
        "dossiers_checked": len(dossiers_by_mod),
        "shard_dossiers_checked": shard_dossiers_checked,
        "wire_zone3_bytes": total_wire_zone3_bytes,
        "g21_ast_checked": g21_checked,
        "g21_head_total": g21_head_total,
        "citation_lock_entries": len(lock_entries),
        "validation_doi_audit": val_audit,
        "calibration_suite": calibration,
        "negative_controls": {
            "false_positive_bridges": f"{fp_bridges}/2",
            "fabricated_experiments": fab_exps,
        },
        "hygiene_checked": hygiene_ok is not None,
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
    parser.add_argument("--system-dir", "--physproof-system-dir", dest="system_dir", help="Path to physproof-system repo root (auto-detects ../physproof-system if present)")
    parser.add_argument("--dossiers-dir", default=str(REPO_ROOT / "dossiers"))
    parser.add_argument("--single", nargs="+", help="Fast 20-gate verification on specific dossier JSON file(s) or cone folder(s)")
    parser.add_argument("--env-manifest", default=str(REPO_ROOT / "public" / "data" / "env-manifest.json"))
    parser.add_argument("--soc-json", default=str(REPO_ROOT / "public" / "data" / "soc.json"))
    parser.add_argument("--lock-file", "--citation-lock", dest="lock_file", help="Path to citation_lock.json (defaults to <physproof>/citation_lock.json or public/data/citation-lock.json)")
    parser.add_argument("--refresh-citations", action="store_true", help="Authoring-time ONLY: refresh citation_lock.json via Crossref + batched arXiv Atom API")
    parser.add_argument("--force-refresh", action="store_true", help="With --refresh-citations, re-query even unchanged entries")
    parser.add_argument("--run-hygiene", action="store_true", help="Explicitly run check_lean_hygiene.py")
    parser.add_argument("--skip-hygiene", action="store_true", help="Skip spawning check_lean_hygiene.py (e.g. when already run separately)")
    parser.add_argument("--git-ref", help="Optional committed git ref in PhysProof repo to anchor Gate 4/21/23 reads (defaults to HEAD when git repo)")
    parser.add_argument("--working-tree", action="store_true", help="Inspect uncommitted working-tree files in PhysProof instead of committed HEAD")
    parser.add_argument("--strict", action="store_true", help="Enforce strict Gates 1-23 incl. grad-frontier zero_external (88) / excl_meta (94) and networkAudit scope utilization")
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
    # Compare with GitHub's main when an auto-detected neighbour is merely behind it. A named folder or ref is used as given.
    sibling_notes: list[str] = []
    if phys_dir and not (args.physproof_dir or args.git_ref or args.working_tree or os.environ.get("PHYSPROOF_DIR")):
        phys_dir, note = sibling_repos.reference_checkout(phys_dir)
        sibling_notes.append(note)
        if not args.lock_file:
            lock_path = phys_dir / "citation_lock.json"
    if sys_cand.is_dir() and not args.system_dir:
        sys_cand, note = sibling_repos.reference_checkout(sys_cand)
        sibling_notes.append(note)
    for note in filter(None, sibling_notes):
        print(f"NOTE {note}")
    # GitHub's check has no PhysProof beside it and reads the copy in public/data. Without this comparison a stale copy passes
    # here and fails there.
    if mirror_path.is_file() and lock_path.is_file() and lock_path.resolve() != mirror_path.resolve() and not args.single:
        ours, theirs = (json.loads(p.read_text(encoding="utf-8")).get("entries") for p in (mirror_path, lock_path))
        if ours != theirs:
            print(
                f"FAILED: public/data/citation-lock.json ({len(ours or [])} entries) differs from {lock_path} ({len(theirs or [])} entries). "
                f"GitHub's check reads the copy. Copy the file over it, then run `npm run sync:copy`.",
                file=sys.stderr,
            )
            return 1
    lean_os_cand = (REPO_ROOT.parent / "lean-os").resolve()
    soc_cand = (REPO_ROOT.parent / "physproof-soc").resolve()
    single_paths = [Path(p).resolve() for p in args.single] if args.single else None
    ok, report = verify_all_gates(
        dossiers_dir=Path(args.dossiers_dir).resolve(),
        env_manifest_path=Path(args.env_manifest).resolve(),
        soc_json_path=Path(args.soc_json).resolve(),
        lock_path=lock_path,
        physproof_dir=phys_dir,
        lean_os_dir=lean_os_cand if lean_os_cand.is_dir() else None,
        physproof_soc_dir=soc_cand if soc_cand.is_dir() else None,
        physproof_system_dir=sys_cand if sys_cand.is_dir() else None,
        run_hygiene=(args.run_hygiene or not args.skip_hygiene) and not single_paths,
        single_paths=single_paths,
        git_ref=args.git_ref,
        working_tree=args.working_tree,
        strict=args.strict,
    )

    if args.json_report:
        Path(args.json_report).write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    if single_paths:
        print(
            f"Dossier 20-Gate Single/Cone Verifier {'PASSED' if ok else 'FAILED'} in {report['elapsed_ms']:.1f}ms "
            f"({report['dossiers_checked']} file(s), wire_bytes={report.get('wire_zone3_bytes', 0):,} B)"
        )
        if report["errors"]:
            for e in report["errors"]:
                print(f"  - {e}", file=sys.stderr)
            return 1
        return 0

    va = report["validation_doi_audit"]
    cal = report["calibration_suite"]
    cal_pass = sum(1 for c in cal if c["passed"])
    status_lbl = "PASSED" if ok else "FAILED"
    g15_rep = report.get("gate15") or {}
    print(
        f"Dossier 24-Gate Offline Verifier {status_lbl} in {report['elapsed_ms']:.1f}ms "
        f"({report['dossiers_checked']} dossiers + {report.get('shard_dossiers_checked', 0)} shard dossiers, "
        f"G21_ast={report.get('g21_ast_checked', 0)}/{report.get('g21_head_total', 0)} HEAD, "
        f"zone3_wire={report.get('wire_zone3_bytes', 0):,}B, {report['citation_lock_entries']} locked citations, "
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
