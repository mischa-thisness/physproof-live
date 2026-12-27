#!/usr/bin/env python3
"""Looks up every paper of the pages' reading lists and keeps its title, authors and year in `chronicle/reading-lock.json`.

A page's `further_reading` names papers that it does not use as evidence, so they are not in PhysProof's
`citation_lock.json`. This file is the proof that each of them exists and is what the page calls it. Gate 4 of
`verify_dossiers.py` reads it offline.

  python scripts/reading_lock.py            look up the papers that are missing, and drop the ones no page names
  python scripts/reading_lock.py --check    only say what is missing or wrong
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
LOCK_PATH = ROOT / "chronicle" / "reading-lock.json"
SCHEMA = "physproof-reading-lock-v1"
USER_AGENT = "reading-lock/1.0"
BATCH = 8
RETRACTED_TITLE_RE = re.compile(r"\W*(?:(?:retracted|withdrawn)(?: article| paper| chapter)?\s*[:\]]|retraction(?: note)?(?: to)?\s*:)", re.I)


def canonical(reading_id: str) -> str:
    return re.sub(r"v\d+$", "", reading_id.lower()) if reading_id.lower().startswith("arxiv:") else reading_id.lower()


def readings(dossier_dir: Path) -> dict[str, list[tuple[str, str]]]:
    """Every paper named in a `further_reading`, with the pages that name it and what they call it."""
    named: dict[str, list[tuple[str, str]]] = {}
    for path in sorted(dossier_dir.rglob("*.json")):
        doc = json.loads(path.read_text(encoding="utf-8"))
        for entry in doc.get("further_reading") or []:
            named.setdefault(canonical(entry["id"]), []).append((doc["module"], entry["citation"]))
    return named


def _words(text: str) -> str:
    """The words of a text in plain small letters, with one space between them."""
    text = text.replace("ß", "ss").replace("ø", "o").replace("Ø", "O").replace("ł", "l").replace("Ł", "L").replace("đ", "d")
    plain = "".join(c for c in unicodedata.normalize("NFKD", text) if not unicodedata.combining(c))
    return re.sub(r"[^a-z]+", " ", plain.lower()).strip()


def reading_problem(citation: str, paper: dict[str, Any] | None) -> str | None:
    """Why a citation does not fit the paper behind its id, or None. The first author and the year must agree."""
    if not paper:
        return "is not in chronicle/reading-lock.json. Run scripts/reading_lock.py"
    if paper.get("retracted"):
        return "was retracted"
    first = (paper.get("authors") or [""])[0]
    # Crossref shortens "von" to "v." and has lost some letters, which it writes as U+FFFD.
    family = (first.split(",")[0] if "," in first else first.split(" ")[-1]).split(" ")[-1]
    surname = "[a-z]{1,2}".join(_words(part).replace(" ", " ?") for part in family.split("\ufffd"))
    if re.search("[a-z]", _words(family)):
        named = re.search(rf"\b{surname}\b", _words(citation))
    else:
        named = family.casefold() in citation.casefold()
    if first and "ollaboration" not in first + citation and not named:
        return f"is by {first}"
    years = [int(y) for y in re.findall(r"\b(1[6-9]\d\d|20\d\d)\b", citation)]
    year = paper.get("year")
    if year and years and min(abs(y - year) for y in years) > 1:
        return f"is from {year}"
    if not years:
        return "has no year"
    return None


def _get(url: str) -> bytes | None:
    """One request at a time: Crossref allows one a second, and shared addresses are often told to wait."""
    for _ in range(40):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=30) as resp:
                return resp.read()
        except urllib.error.HTTPError as exc:
            if exc.code not in (403, 429, 500, 502, 503, 504):
                raise
            time.sleep(4)
    return None


def _person(author: dict[str, Any]) -> str:
    return f"{author['family']}, {author.get('given', '')}".strip(", ") if author.get("family") else str(author.get("name") or "")


def fetch_dois(ids: list[str]) -> dict[str, dict[str, Any]]:
    found: dict[str, dict[str, Any]] = {}
    for at in range(0, len(ids), BATCH):
        wanted = ",".join("doi:" + urllib.parse.quote(i[4:], safe="/") for i in ids[at : at + BATCH])
        body = _get(f"https://api.crossref.org/works?rows=40&filter={wanted}")
        for work in json.loads(body)["message"]["items"] if body else []:
            found["doi:" + work["DOI"].lower()] = paper_from_crossref(work)
        print(f"[reading-lock] {min(at + BATCH, len(ids))}/{len(ids)} DOIs asked", flush=True)
        time.sleep(2)
    return found


def paper_from_crossref(work: dict[str, Any]) -> dict[str, Any]:
    title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", (work.get("title") or [""])[0])).strip()
    # A retracted paper has the notice in `updated-by`. The notice itself has the paper in `update-to`.
    updates = [str(u.get("type") or "").lower() for key in ("updated-by", "update-to") for u in work.get(key) or []]
    return {
        "title": title,
        "authors": [name for name in map(_person, (work.get("author") or [])[:8]) if name],
        "year": ((work.get("issued") or {}).get("date-parts") or [[None]])[0][0],
        "container": (work.get("container-title") or [""])[0],
        "retracted": bool(RETRACTED_TITLE_RE.match(title)) or any("retract" in u or "withdraw" in u for u in updates),
        "provider": "crossref",
    }


def fetch_arxiv(ids: list[str]) -> dict[str, dict[str, Any]]:
    sys.path.insert(0, str(ROOT / "scripts"))
    from verify_dossiers import _fetch_arxiv_batch

    found: dict[str, dict[str, Any]] = {}
    for at in range(0, len(ids), 25):
        for reading_id, res in _fetch_arxiv_batch([i[6:] for i in ids[at : at + 25]]).items():
            if res.get("resolved") and "arxiv:" + reading_id in ids:
                found["arxiv:" + reading_id] = {**res["resolved"], "retracted": res["retracted"], "provider": "arxiv_atom"}
        time.sleep(3.25)
    return found


def load(path: Path = LOCK_PATH) -> dict[str, Any]:
    return json.loads(path.read_text(encoding="utf-8")) if path.is_file() else {"schema": SCHEMA, "papers": {}}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--check", action="store_true", help="look nothing up and write nothing")
    args = parser.parse_args()

    named = readings(ROOT / "dossiers")
    papers = load()["papers"]
    missing = sorted(i for i in named if i not in papers)
    if missing and not args.check:
        today = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")
        fresh = {
            **fetch_dois([i for i in missing if i.startswith("doi:")]),
            **fetch_arxiv([i for i in missing if i.startswith("arxiv:")]),
        }
        papers |= {i: {**fresh[i], "checked": today} for i in missing if i in fresh}
    if not args.check:
        doc = {"schema": SCHEMA, "papers": {i: papers[i] for i in sorted(named) if i in papers}}
        LOCK_PATH.write_text(json.dumps(doc, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")

    wrong = [
        f"{module}: {citation!r} ({i}) {problem}"
        for i, uses in named.items()
        for module, citation in uses
        if (problem := reading_problem(citation, papers.get(i)))
    ]
    print("\n".join(wrong))
    print(f"[reading-lock] {len(named)} papers on {len({m for uses in named.values() for m, _ in uses})} pages, {len(wrong)} to correct")
    return 1 if wrong else 0


if __name__ == "__main__":
    raise SystemExit(main())
