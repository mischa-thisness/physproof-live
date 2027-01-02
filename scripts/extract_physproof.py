#!/usr/bin/env python3
"""Deterministic extractor for mischa-thisness/PhysProof -> PPL3 + PPLG + tags.json + meta.json.

Consumes pure-Lean metadata only (no legacy v1 CMS @dashboard/PLAIN comment parsing):
  - 1-line `/-! ... -/` module docstrings
  - `PhysProof/Validation/TagRegistry.lean` (`PP-XXXX` tags, tiers, `lit_ref` incl. RS/BHATIA/BIB)
  - `PhysProof/Validation/HeadlineScopeLedger.lean` (honest 8-grade scope ledger)
  - `PhysProof/Validation/PermanentSorryRegistry.lean` (compiler-checked permanent-gap registry,
    with comment fallback ONLY when the registry file does not yet exist)
  - `formalization.yaml` (v0.4 project/sources/related_formalizations/classification/review)
  - `references.bib` (centralized BibTeX lookup table)

Portable path resolution:
  1. --physproof-dir CLI flag
  2. PHYSPROOF_DIR environment variable
  3. Relative sibling ../PhysProof
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import os
import re
import struct
import subprocess
import sys
import time
import tomllib
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any

import check_lean_hygiene as hyg
import metadata_v2
import privacy_scan
import sync_copy_counts
from status_sources import SourceMissing, matches, proved_mutants, python_constant, read

try:
    import yaml as _pyyaml  # type: ignore
except ImportError:
    _pyyaml = None

SCOPE_GRADES: tuple[str, ...] = (
    "whole",
    "more_general",
    "clauses",
    "special_case",
    "conditional_on",
    "toy_model",
    "statement_only",
    "refutes",
)
SCOPE_GRADE_TO_NIB: dict[str, int] = {g: i + 1 for i, g in enumerate(SCOPE_GRADES)}
# When a single module carries multiple headline scopes, pick the most conservative / honest grade for its PPL3 nibble.
SCOPE_CONSERVATIVE_ORDER: dict[str, int] = {
    "toy_model": 0,
    "statement_only": 1,
    "conditional_on": 2,
    "refutes": 3,
    "special_case": 4,
    "clauses": 5,
    "whole": 6,
    "more_general": 7,
}

CANONICAL_PILLAR_META: tuple[tuple[str, str, str], ...] = (
    ("operator-spectral", "P1", "Operator & Spectral Theory"),
    ("quantum-info", "P2", "Quantum Info & Foundations"),
    ("qft-gauge-geometry", "P3", "QFT, Gauge & Geometry"),
    ("many-body-condensed", "P4", "Many-Body & Condensed Matter"),
    ("classical-pde", "P5", "Classical, PDE & Control"),
    ("gravity-holography", "P6", "Gravity, Cosmology & Holography"),
    ("compute-info-silicon", "P7", "Compute, Info & Silicon"),
    ("number-theory-zeta", "P8", "Number Theory, π & Zeta"),
    ("empirical-epistemic", "P9", "Empirical & Epistemic Validation"),
)

PILLAR_ALIAS_TO_CANONICAL: dict[str, str] = {
    "analysis": "operator-spectral",
    "yang-mills": "qft-gauge-geometry",
    "gup": "qft-gauge-geometry",
    "qft": "qft-gauge-geometry",
    "condensed-matter": "many-body-condensed",
    "symplectic": "classical-pde",
    "quantum-cyclic-universe": "gravity-holography",
    "qcu": "gravity-holography",
    "gravity": "gravity-holography",
    "bootstrap": "compute-info-silicon",
    "number-theory": "number-theory-zeta",
    "riemann": "number-theory-zeta",
    "awareness": "empirical-epistemic",
    "validation": "empirical-epistemic",
}


def build_pillar_summaries(
    tags: list[dict[str, Any]],
    scopes: list[dict[str, Any]],
    proofs: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    """Aggregate all 9 canonical GUT-PCI pillars with per-grade counts, modules, tags, and verify targets."""
    proofs_by_mod: dict[str, list[str]] = {}
    proof_by_decl: dict[str, str] = {}
    for pr in proofs or []:
        key = str(pr.get("key") or "")
        if not key:
            continue
        if pr.get("decl"):
            proof_by_decl[str(pr["decl"])] = key
        if pr.get("module"):
            proofs_by_mod.setdefault(str(pr["module"]), []).append(key)

    buckets: dict[str, dict[str, Any]] = {}
    for pid, code, label in CANONICAL_PILLAR_META:
        buckets[pid] = {
            "id": pid,
            "code": code,
            "label": label,
            "grades": {g: 0 for g in SCOPE_GRADES},
            "grade_modules": {g: set() for g in SCOPE_GRADES},
            "modules": set(),
            "tag_ids": [],
            "verify_keys": set(),
        }

    def _canon_pillar(raw: Any) -> str:
        s = str(raw or "").strip()
        if s in buckets:
            return s
        return PILLAR_ALIAS_TO_CANONICAL.get(s, "")

    for t in tags or []:
        pid = _canon_pillar((t.get("scope") or {}).get("pillar") or t.get("group"))
        if pid not in buckets:
            continue
        b = buckets[pid]
        if t.get("id"):
            b["tag_ids"].append(str(t["id"]))
        mod = str(t.get("module") or "")
        if mod:
            b["modules"].add(mod)
            for k in proofs_by_mod.get(mod, ()):
                b["verify_keys"].add(k)
        decl = str(t.get("decl") or "")
        if decl in proof_by_decl:
            b["verify_keys"].add(proof_by_decl[decl])

    for sc in scopes or []:
        pid = _canon_pillar(sc.get("pillar"))
        if pid not in buckets:
            continue
        b = buckets[pid]
        grade = str(sc.get("grade") or "")
        if grade in b["grades"]:
            b["grades"][grade] += 1
        mod = str(sc.get("module") or "")
        if mod:
            b["modules"].add(mod)
            if grade in b["grade_modules"]:
                b["grade_modules"][grade].add(mod)
            for k in proofs_by_mod.get(mod, ()):
                b["verify_keys"].add(k)
        decl = str(sc.get("decl") or "")
        if decl in proof_by_decl:
            b["verify_keys"].add(proof_by_decl[decl])

    out: list[dict[str, Any]] = []
    for pid, _, _ in CANONICAL_PILLAR_META:
        b = buckets[pid]
        mods = sorted(b["modules"])
        vkeys = sorted(b["verify_keys"])
        tids = sorted(set(b["tag_ids"]))
        grade_mods = {g: sorted(ms) for g, ms in b["grade_modules"].items() if ms}
        out.append(
            {
                "id": b["id"],
                "code": b["code"],
                "label": b["label"],
                "tag_count": len(tids),
                "module_count": len(mods),
                "scoped_count": sum(b["grades"].values()),
                "grades": b["grades"],
                "grade_modules": grade_mods,
                "modules": mods,
                "tag_ids": tids,
                "verify_keys": vkeys,
                "verify_count": len(vkeys),
            }
        )
    return out

LIT_WORK_LABELS: dict[str, str] = {
    "STACKS": "Stacks Project",
    "EGA": "EGA",
    "SGA": "SGA",
    "YM": "Clay Yang–Mills",
    "GJ": "Glimm–Jaffe",
    "OS": "Osterwalder–Schrader",
    "SW": "Streater–Wightman",
    "RS": "Reed–Simon",
    "BHATIA": "Bhatia",
    "BIB": "BibTeX",
    "ITFROMBIT": "It from Bit",
    "AWARENESS": "AWARENESS",
    "ELEPHANT": "In-Verse Elephant (project paper)",
    "WIKIDATA": "Wikidata",
    "DLMF": "DLMF",
    "ARXIV": "arXiv",
    "DOI": "DOI",
    "PDG": "PDG",
    "CODATA": "CODATA",
}

DECL_NAME_RE = re.compile(
    r"^\s*(?:(?:public|private|protected|noncomputable|partial|unsafe|local|scoped|meta)\s+)*"
    r"(?:theorem|lemma|def|abbrev|structure|class|inductive|instance|opaque)\s+([^\s:(\[{\"]+?)(?=[\s:(\[{]|$)",
    re.MULTILINE,
)
NS_OPEN_RE = re.compile(r"^\s*namespace\s+([^\s]+)", re.MULTILINE)
NS_END_RE = re.compile(r"^\s*end(?:\s+([^\s]+))?\s*$", re.MULTILINE)
TAG_RE = re.compile(r'^\s*add_to_phys_tag\s+"([^"]+)"\s+"([^"]+)"\s+([^\s"]+)', re.MULTILINE)
TIER_RE = re.compile(r'^\s*add_to_phys_tier\s+([A-Za-z0-9_]+)\s+"([^"]+)"\s+([^\s"]+)', re.MULTILINE)
LIT_REF_RE = re.compile(r'^\s*add_to_lit_ref\s+([A-Za-z0-9_]+)\s+"([^"]+)"\s+"([^"]*)"\s+([^\s"]+)', re.MULTILINE)

# What may stand on the same line before a declaration's keyword: `omit [Foo α] in`, attributes such as `@[simp]`, modifiers.
# The counts of the project's modules and of the vendored ones both start with this.
DECL_LEAD = (
    r"^[ \t]*(?:(?:omit|include|open|set_option|variable)\b[^\n]*?\bin\s+)*"
    r"(?:@\[(?:[^\[\]]|\[(?:[^\[\]]|\[[^\[\]]*\])*\])*\]\s*)*"
    r"(?:(?:public|private|protected|noncomputable|partial|unsafe|nonrec|local|scoped|meta)\s+)*"
)
DECL_RE = re.compile(DECL_LEAD + r"(?:theorem|lemma|def|abbrev|structure|class|inductive|instance|opaque)\b", re.MULTILINE)
THM_RE = re.compile(DECL_LEAD + r"(?:theorem|lemma)\b", re.MULTILINE)
AXIOM_RE = re.compile(
    r"^\s*(?:(?:private|protected|local|scoped)\s+)*axiom\s+([A-Za-z_][A-Za-z0-9_']*)",
    re.MULTILINE,
)
IMPORT_RE = re.compile(r"^\s*(?:(?:public|private|meta)\s+)*import\s+(?:all\s+)?([A-Za-z0-9_.]+)", re.MULTILINE)
# `warn.sorry` is the name of a Lean option, not an open proof. public/lean_viewer.js has the same pattern.
SORRY_WORD_RE = re.compile(r"(?<!\bwarn\.)\bsorry\b")
UNSAFE_WORD_RE = re.compile(r"\bunsafe\b")
PURE_GUARD_RE = re.compile(r"\bassert_pure_kernel\b")
# Fallback ONLY when PhysProof/Validation/PermanentSorryRegistry.lean does not yet exist.
PERM_GAP_FALLBACK_RE = re.compile(
    r"FORMALIZATION GAP|PERMANENT_SORRY|permanent sorry|open problem",
    re.IGNORECASE,
)


def strip_lean_comments_and_strings(src: str) -> str:
    """Nesting-aware Lean 4 comment and string-literal stripper (preserves line count)."""
    return metadata_v2.strip_lean_comments(src, keep_strings=False)


def strip_lean_comments_preserve_strings(src: str) -> str:
    """Nesting-aware Lean 4 comment stripper that keeps string literals intact."""
    return metadata_v2.strip_lean_comments(src, keep_strings=True)


SUMMARY_MAX_CHARS = 240  # the longest header line that AGENTS.md of PhysProof allows


def clip_summary(text: str) -> str:
    """Return the text on one line. A longer one ends after a whole word, with an ellipsis."""
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= SUMMARY_MAX_CHARS:
        return text
    return text[: SUMMARY_MAX_CHARS - 1].rsplit(" ", 1)[0].rstrip(" ,;:") + "…"


def extract_module_docstring(src: str) -> str:
    """Extract concise module summary directly from the first `/-! ... -/` module docstring.

    Cleanly supports crisp 1-line `/-! ... -/` headers as well as multi-line Mathlib-style
    module docstrings (e.g. vendored modules). Completely ignores legacy `/- @dashboard` / `/- PLAIN`.
    """
    i = 0
    n = len(src)
    blocks: list[str] = []
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if ch == "-" and nxt == "-":
            while i < n and src[i] != "\n":
                i += 1
            continue
        if ch == '"':
            i += 1
            while i < n:
                if src[i] == "\\" and i + 1 < n:
                    i += 2
                elif src[i] == '"':
                    i += 1
                    break
                else:
                    i += 1
            continue
        if ch == "/" and nxt == "-":
            is_mod_doc = i + 2 < n and src[i + 2] == "!"
            start = i + 3 if is_mod_doc else i + 2
            depth = 1
            j = start
            while j < n and depth > 0:
                if src[j] == "/" and j + 1 < n and src[j + 1] == "-":
                    depth += 1
                    j += 2
                elif src[j] == "-" and j + 1 < n and src[j + 1] == "/":
                    depth -= 1
                    if depth == 0:
                        if is_mod_doc:
                            blocks.append(src[start:j])
                        j += 2
                        break
                    j += 2
                else:
                    j += 1
            i = j
            if blocks and not blocks[-1].lstrip().startswith("##"):
                break
            continue
        i += 1

    if not blocks:
        # Fallback 1: first non-copyright `/- ... -/` header or `/-- ... -/` declaration docstring
        for m in re.finditer(r"/(?:--|-)\s*(.*?)\s*-/", src, re.S):
            cand = m.group(1).strip()
            if not cand or cand.startswith("@dashboard") or cand.startswith("PLAIN"):
                continue
            low = cand.lower()
            if "copyright" in low and ("license" in low or "apache" in low or "mit" in low or "authors:" in low):
                continue
            blocks.append(cand)
            break
    if not blocks:
        # Fallback 2: leading `--` header comment lines (ignoring pure copyright lines)
        lead_lines = []
        for ln in src.splitlines()[:24]:
            st = ln.strip()
            if not st:
                if lead_lines:
                    break
                continue
            if st.startswith("--"):
                txt = st.lstrip("-").strip()
                if txt and "copyright" not in txt.lower() and "license" not in txt.lower():
                    lead_lines.append(txt)
            else:
                break
        if lead_lines:
            blocks.append(" ".join(lead_lines))
    if not blocks:
        return ""
    # Prefer the first non-section-header `/-!` block; fall back to first `/-!` if all start with `##`.
    chosen = next((b for b in blocks if not b.lstrip().startswith("##")), blocks[0])
    raw = chosen.strip()
    if not raw:
        return ""
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    if not lines:
        return ""
    if len(lines) == 1:
        line = re.sub(r"^#+\s*", "", lines[0]).strip()
        return clip_summary(line)
    for ln in lines:
        if not ln.startswith("#"):
            return clip_summary(ln)
    return clip_summary(lines[0].lstrip("# ").strip())


def _unescape_lean_string(raw: str) -> str:
    # Lean 4 string line continuation: backslash + newline + leading spaces on next line
    s = re.sub(r"\\\r?\n[ \t]*", "", raw)
    s = s.replace('\\"', '"').replace("\\n", "\n").replace("\\t", "\t").replace("\\\\", "\\")
    return re.sub(r"\s+", " ", s).strip()


# LaTeX commands in `references.bib` and the characters they stand for. Any other command stays as it is.
_TEX_SYMBOLS = {
    **{name: chr(0x3B1 + i) for i, name in enumerate(
        "alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho varsigma sigma tau upsilon phi chi psi omega".split()
    )},
    "Gamma": "Γ", "Delta": "Δ", "Theta": "Θ", "Lambda": "Λ", "Xi": "Ξ", "Pi": "Π", "Sigma": "Σ", "Phi": "Φ", "Psi": "Ψ", "Omega": "Ω",
    "l": "ł", "L": "Ł", "o": "ø", "O": "Ø", "aa": "å", "AA": "Å", "ae": "æ", "AE": "Æ", "oe": "œ", "OE": "Œ", "ss": "ß", "i": "ı", "j": "ȷ",
    "to": "→", "dots": "…", "ldots": "…", "times": "×", "infty": "∞",
}
_TEX_ACCENTS = {
    "'": "\u0301", "`": "\u0300", '"': "\u0308", "^": "\u0302", "~": "\u0303", "=": "\u0304", ".": "\u0307",
    "u": "\u0306", "v": "\u030c", "H": "\u030b", "c": "\u0327", "k": "\u0328", "d": "\u0323", "b": "\u0331", "r": "\u030a",
}


def _tex_accent(m: re.Match[str]) -> str:
    letter = m.group(3).lstrip("\\")  # an accent takes the place of the dot, so `\'{\i}` is í
    return unicodedata.normalize("NFC", letter + _TEX_ACCENTS[m.group(1) or m.group(2)])


def _bib_text(raw: str, *, for_hash: bool = False) -> str:
    """A value of `references.bib` as plain text.

    PhysProof's citation_lock.json stores a hash of each title and author in the form that `for_hash` gives. That form
    drops accents and garbles some commands (`\\beta` becomes `eta`), so it must neither change nor be shown.
    """
    s = raw.strip()
    if (s.startswith("{") and s.endswith("}")) or (s.startswith('"') and s.endswith('"')):
        s = s[1:-1].strip()
    # Clean common LaTeX escapes and protective braces
    s = s.replace("--", "–").replace(r"\&", "&").replace(r"\%", "%").replace(r"\_", "_")
    if for_hash:
        s = re.sub(r"\\['`\"^~=.uvHcdbrt]\{?([A-Za-z])\}?", r"\1", s)
        s = re.sub(r"[{}]", "", s)
        return re.sub(r"\s+", " ", s).strip()
    # An accent named by a letter, such as `\v c` or `\c{c}`, needs a space or a brace, or it is the start of a longer command.
    s = re.sub(r"""\\(?:(['`"^~=.])|([uvHckdbr])(?=[\s{]))\s*\{?(\\[ij]\b|[A-Za-z])\}?""", _tex_accent, s)
    s = re.sub(r"\\(?:mathrm|mathbf|mathit|mathcal|text|textrm|textit|textbf|emph)\b\s*", "", s)
    s = re.sub(r"\\mathbb\s*\{?([CHNPQRZ])\}?", lambda m: dict(zip("CHNPQRZ", "ℂℍℕℙℚℝℤ"))[m.group(1)], s)
    s = re.sub(r"\\([A-Za-z]+)", lambda m: _TEX_SYMBOLS.get(m.group(1), m.group(0)), s)
    s = re.sub(r"[{}]", "", s)
    return re.sub(r"\s+", " ", s).strip()


def extract_bibtex(repo: Path, *, for_hash: bool = True) -> tuple[dict[str, dict[str, str]], dict[str, str], dict[str, str]]:
    """Parse root `references.bib` (or `docs/references.bib`) using stdlib only. `for_hash` is explained at `_bib_text`."""
    bib_path = repo / "references.bib"
    if not bib_path.is_file():
        bib_path = repo / "docs" / "references.bib"
    if not bib_path.is_file():
        return {}, {}, {}

    text = bib_path.read_text(encoding="utf-8", errors="replace")
    entries: dict[str, dict[str, str]] = {}
    doi_to_key: dict[str, str] = {}
    arxiv_to_key: dict[str, str] = {}

    i = 0
    n = len(text)
    while i < n:
        at = text.find("@", i)
        if at < 0:
            break
        m_hdr = re.match(r"@([A-Za-z]+)\s*([{(])\s*([^,\s}]+)\s*,", text[at:])
        if not m_hdr:
            i = at + 1
            continue
        etype = m_hdr.group(1).lower()
        open_ch = m_hdr.group(2)
        close_ch = "}" if open_ch == "{" else ")"
        key = m_hdr.group(3).strip()
        pos = at + m_hdr.end()
        if etype in ("comment", "preamble", "string"):
            # Skip non-citation directives
            depth = 1
            while pos < n and depth > 0:
                if text[pos] == open_ch:
                    depth += 1
                elif text[pos] == close_ch:
                    depth -= 1
                pos += 1
            i = pos
            continue

        # Parse comma-separated fields until matching close_ch
        fields: dict[str, str] = {"type": etype}
        while pos < n:
            while pos < n and text[pos] in " \t\r\n,":
                pos += 1
            if pos >= n or text[pos] == close_ch:
                pos += 1
                break
            m_f = re.match(r"([A-Za-z0-9_-]+)\s*=\s*", text[pos:])
            if not m_f:
                pos += 1
                continue
            fname = m_f.group(1).lower()
            pos += m_f.end()
            # Parse field value (may be concatenated with `#`)
            val_parts: list[str] = []
            while pos < n:
                while pos < n and text[pos] in " \t\r\n":
                    pos += 1
                if pos >= n:
                    break
                if text[pos] == "{":
                    start_v = pos
                    depth = 1
                    pos += 1
                    while pos < n and depth > 0:
                        if text[pos] == "\\" and pos + 1 < n:
                            pos += 2
                        elif text[pos] == "{":
                            depth += 1
                            pos += 1
                        elif text[pos] == "}":
                            depth -= 1
                            pos += 1
                        else:
                            pos += 1
                    val_parts.append(text[start_v:pos])
                elif text[pos] == '"':
                    start_v = pos
                    pos += 1
                    while pos < n:
                        if text[pos] == "\\" and pos + 1 < n:
                            pos += 2
                        elif text[pos] == '"':
                            pos += 1
                            break
                        else:
                            pos += 1
                    val_parts.append(text[start_v:pos])
                else:
                    start_v = pos
                    while pos < n and text[pos] not in ",}" + close_ch + "#\r\n":
                        pos += 1
                    val_parts.append(text[start_v:pos].strip())
                while pos < n and text[pos] in " \t\r\n":
                    pos += 1
                if pos < n and text[pos] == "#":
                    pos += 1
                    continue
                break
            cleaned = " ".join(_bib_text(vp, for_hash=for_hash) for vp in val_parts if vp.strip()).strip()
            if cleaned:
                fields[fname] = cleaned

        entry: dict[str, str] = {"type": etype}
        for keep in ("title", "author", "editor", "year", "journal", "booktitle", "publisher", "doi", "eprint", "archiveprefix", "url", "note"):
            if keep in fields:
                entry[keep] = fields[keep]
        if "url" not in entry:
            if "doi" in entry:
                entry["url"] = f"https://doi.org/{entry['doi']}"
            elif "eprint" in entry and (entry.get("archiveprefix", "arXiv").lower() == "arxiv" or re.match(r"^\d{4}\.\d{4,5}", entry["eprint"])):
                entry["url"] = f"https://arxiv.org/abs/{entry['eprint']}"
        entries[key] = entry
        if "doi" in entry:
            doi_to_key[entry["doi"].lower()] = key
        if "eprint" in entry:
            arxiv_to_key[entry["eprint"].lower()] = key
        i = pos

    return entries, doi_to_key, arxiv_to_key


def _parse_yaml_scalar(raw: str) -> Any:
    s = raw.strip()
    if s == "" or s in ("null", "~", "Null", "NULL"):
        return None
    if s in ("true", "True", "TRUE"):
        return True
    if s in ("false", "False", "FALSE"):
        return False
    if (s.startswith('"') and s.endswith('"')) or (s.startswith("'") and s.endswith("'")):
        if s[0] == "'":
            return s[1:-1].replace("''", "'")
        try:
            return json.loads(s)
        except Exception:
            return s[1:-1]
    if s.startswith("[") and s.endswith("]"):
        inner = s[1:-1].strip()
        if not inner:
            return []
        parts: list[str] = []
        cur: list[str] = []
        quote = ""
        for ch in inner:
            if quote:
                cur.append(ch)
                if ch == quote:
                    quote = ""
            elif ch in ("'", '"'):
                quote = ch
                cur.append(ch)
            elif ch == ",":
                parts.append("".join(cur).strip())
                cur = []
            else:
                cur.append(ch)
        if cur:
            parts.append("".join(cur).strip())
        return [_parse_yaml_scalar(p) for p in parts if p]
    if s == "{}":
        return {}
    if re.fullmatch(r"-?\d+", s):
        return int(s)
    if re.fullmatch(r"-?\d+\.\d+", s):
        return float(s)
    return s


def _strip_yaml_comment(line: str) -> str:
    quote = ""
    i = 0
    while i < len(line):
        ch = line[i]
        if quote:
            if ch == "\\" and quote == '"' and i + 1 < len(line):
                i += 2
                continue
            if ch == quote:
                quote = ""
        else:
            if ch in ('"', "'"):
                quote = ch
            elif ch == "#" and (i == 0 or line[i - 1] in " \t"):
                return line[:i].rstrip()
        i += 1
    return line.rstrip()


def parse_yaml_compat(text: str) -> Any:
    """Parse YAML via PyYAML when installed, else a deterministic stdlib YAML subset parser."""
    if _pyyaml is not None:
        return _pyyaml.safe_load(text)

    # Preprocess into (indent, content) lines, ignoring blank/comment lines
    raw_lines = text.splitlines()
    lines: list[tuple[int, str]] = []
    for ln in raw_lines:
        stripped = _strip_yaml_comment(ln)
        if not stripped.strip():
            continue
        indent = len(ln) - len(ln.lstrip(" "))
        lines.append((indent, stripped[indent:]))

    def parse_block(idx: int, min_indent: int) -> tuple[Any, int]:
        if idx >= len(lines):
            return None, idx
        ind0, txt0 = lines[idx]
        if ind0 < min_indent:
            return None, idx
        if txt0 == "-" or txt0.startswith("- "):
            arr: list[Any] = []
            while idx < len(lines) and lines[idx][0] == ind0 and (lines[idx][1] == "-" or lines[idx][1].startswith("- ")):
                rest = lines[idx][1][1:].lstrip(" ") if len(lines[idx][1]) > 1 else ""
                item_indent = ind0 + 2
                idx += 1
                if not rest:
                    val, idx = parse_block(idx, ind0 + 1)
                    arr.append(val)
                elif re.match(r"^[A-Za-z0-9_.-]+\s*:", rest):
                    # Inline mapping start on `- key: val`
                    lines.insert(idx, (item_indent, rest))
                    val, idx = parse_block(idx, item_indent)
                    arr.append(val)
                else:
                    # Possibly wrapped scalar list item
                    parts = [rest]
                    while idx < len(lines) and lines[idx][0] > ind0 and not lines[idx][1].startswith("- ") and not re.match(r"^[A-Za-z0-9_.-]+\s*:", lines[idx][1]):
                        parts.append(lines[idx][1])
                        idx += 1
                    arr.append(_parse_yaml_scalar(" ".join(parts)))
            return arr, idx

        obj: dict[str, Any] = {}
        while idx < len(lines) and lines[idx][0] == ind0:
            cur = lines[idx][1]
            if cur == "-" or cur.startswith("- "):
                break
            m = re.match(r'^("[^"]+"|\'[^\']+\'|[A-Za-z0-9_.-]+)\s*:(.*)$', cur)
            if not m:
                idx += 1
                continue
            k = str(_parse_yaml_scalar(m.group(1)))
            v_raw = m.group(2).strip()
            idx += 1
            if v_raw in ("|", "|-", "|+", ">", ">-", ">+"):
                block_parts: list[str] = []
                b_ind = None
                while idx < len(lines) and lines[idx][0] > ind0:
                    if b_ind is None:
                        b_ind = lines[idx][0]
                    block_parts.append(lines[idx][1])
                    idx += 1
                joiner = "\n" if v_raw.startswith("|") else " "
                obj[k] = joiner.join(block_parts)
            elif v_raw == "":
                if idx < len(lines) and (lines[idx][0] > ind0 or (lines[idx][0] == ind0 and (lines[idx][1] == "-" or lines[idx][1].startswith("- ")))):
                    val, idx = parse_block(idx, lines[idx][0])
                    obj[k] = val
                else:
                    obj[k] = None
            else:
                # Handle wrapped plain or quoted multi-line scalar values
                parts = [v_raw]
                is_sq = v_raw.startswith("'") and not (len(v_raw) > 1 and v_raw.endswith("'"))
                is_dq = v_raw.startswith('"') and not (len(v_raw) > 1 and v_raw.endswith('"'))
                while idx < len(lines) and lines[idx][0] > ind0:
                    nxt_txt = lines[idx][1]
                    if not (is_sq or is_dq) and (nxt_txt.startswith("- ") or re.match(r"^[A-Za-z0-9_.-]+\s*:", nxt_txt)):
                        break
                    parts.append(nxt_txt)
                    idx += 1
                    if is_sq and nxt_txt.endswith("'"):
                        break
                    if is_dq and nxt_txt.endswith('"'):
                        break
                obj[k] = _parse_yaml_scalar(" ".join(parts))
        return obj, idx

    result, _ = parse_block(0, 0)
    return result if isinstance(result, dict) else {}


def extract_formalization_yaml(repo: Path) -> tuple[dict[str, Any], dict[str, Any]]:
    """Parse `formalization.yaml` v0.4 into (full_payload_for_tags_json, compact_summary_for_meta_json)."""
    fy_path = repo / "formalization.yaml"
    if not fy_path.is_file():
        return {}, {}
    try:
        doc = parse_yaml_compat(fy_path.read_text(encoding="utf-8", errors="replace"))
    except Exception as err:
        raise SystemExit(f"{fy_path} is not valid YAML: {err}") from None
    if not isinstance(doc, dict) or not doc:
        raise SystemExit(f"{fy_path} contains no fields")

    project = doc.get("project") if isinstance(doc.get("project"), dict) else {}
    classification = doc.get("classification") if isinstance(doc.get("classification"), dict) else {}
    sources_raw = doc.get("sources") if isinstance(doc.get("sources"), list) else []
    related_raw = doc.get("related_formalizations") if isinstance(doc.get("related_formalizations"), list) else []
    status = doc.get("status") if isinstance(doc.get("status"), dict) else {}
    review = doc.get("review") if isinstance(doc.get("review"), dict) else {}
    alignment = doc.get("alignment") if isinstance(doc.get("alignment"), dict) else {}

    sources = []
    for s in sources_raw:
        if not isinstance(s, dict):
            continue
        item: dict[str, Any] = {"title": str(s.get("title", ""))}
        for k in ("authors", "id", "type", "location", "relationship", "note"):
            if s.get(k):
                item[k] = s[k]
        if item["title"]:
            sources.append(item)

    related = []
    for r in related_raw:
        if not isinstance(r, dict):
            continue
        item = {"id": str(r.get("id", ""))}
        for k in ("relationship", "note"):
            if r.get(k):
                item[k] = r[k]
        if item["id"]:
            related.append(item)

    arxiv_codes = [str(x) for x in (classification.get("arxiv") or []) if x]
    msc_codes = [str(x) for x in (classification.get("msc2020") or []) if x]
    axioms_list = status.get("axioms") if isinstance(status.get("axioms"), list) else []
    main_results_list = status.get("main_results") if isinstance(status.get("main_results"), list) else []
    align_stmts = alignment.get("statements") if isinstance(alignment.get("statements"), list) else (
        alignment.get("tagged_results") if isinstance(alignment.get("tagged_results"), list) else []
    )

    full_payload: dict[str, Any] = {
        "version": str(doc.get("version", "v0.4")),
        "project": {
            "name": str(project.get("name", "PhysProof")),
            "description": str(project.get("description", "")),
            "authors": [str(a) for a in (project.get("authors") or [])],
            "license": str(project.get("license", "CC0-1.0")),
        },
        "classification": {
            "arxiv": arxiv_codes,
            "msc2020": msc_codes,
        },
        "sources": sources,
        "related_formalizations": related,
        "review": {
            "status": str(review.get("status", "")),
            "notes": str(review.get("notes", "")),
        },
        "status_summary": {
            "scope": str(status.get("scope", "")),
            "sorry_count": status.get("sorry_count"),
            "sorry_in_definitions": status.get("sorry_in_definitions"),
            "axioms_count": len(axioms_list),
            "main_results_count": len(main_results_list),
            "alignment_count": len(align_stmts),
        },
    }

    compact_summary: dict[str, Any] = {
        "version": full_payload["version"],
        "license": full_payload["project"]["license"],
        "arxiv": arxiv_codes,
        "msc2020": msc_codes,
        "sources_count": len(sources),
        "related_count": len(related),
        "review_status": full_payload["review"]["status"],
        "sorry_count": status.get("sorry_count"),
        "sorry_in_definitions": status.get("sorry_in_definitions"),
        "axioms_count": len(axioms_list),
        "main_results_count": len(main_results_list),
    }
    return full_payload, compact_summary


def extract_permanent_sorry_modules(repo: Path) -> tuple[set[str], str]:
    """Read permanent-gap module names directly from `PermanentSorryRegistry.lean` when present."""
    reg_path = repo / "PhysProof" / "Validation" / "PermanentSorryRegistry.lean"
    if not reg_path.is_file():
        return set(), "comment_fallback"
    raw = reg_path.read_text(encoding="utf-8", errors="replace")
    code = strip_lean_comments_preserve_strings(raw)
    m = re.search(
        r"\bpermanentSorryModules\b[\s\S]*?:=\s*\[([\s\S]*?)\]",
        code,
    )
    body = m.group(1) if m else code
    mods: set[str] = set()
    for nm in re.findall(r"`(PhysProof(?:\.[A-Za-z0-9_']+)+)", body):
        mods.add(nm)
    if not mods:
        for nm in re.findall(r'"(PhysProof(?:\.[A-Za-z0-9_\']+)+)"', body):
            mods.add(nm)
    return mods, "PermanentSorryRegistry.lean"


def ref_url(kind: str, ref_id: str, bib_map: dict[str, dict[str, str]] | None = None) -> str:
    k = kind.upper()
    if k == "WIKIDATA":
        return f"https://www.wikidata.org/wiki/{ref_id}"
    if k == "DOI":
        return f"https://doi.org/{ref_id}"
    if k == "ARXIV":
        return f"https://arxiv.org/abs/{ref_id}"
    if k == "DLMF":
        return f"https://dlmf.nist.gov/{ref_id}"
    if k == "STACKS":
        return f"https://stacks.math.columbia.edu/tag/{ref_id}"
    if k == "PDG":
        return "https://pdg.lbl.gov/"
    if k == "CODATA":
        return "https://physics.nist.gov/cuu/Constants/"
    if k == "BIB" and bib_map and ref_id in bib_map:
        return bib_map[ref_id].get("url", "")
    return ""


def _bib_citation_brief(entry: dict[str, str]) -> str:
    author = entry.get("author") or entry.get("editor") or ""
    year = entry.get("year") or ""
    title = entry.get("title") or ""
    parts = [p for p in (author, f"({year})" if year else "", title) if p]
    return " ".join(parts)[:200]


def _shard_gate_files(repo: Path) -> list[Path]:
    shards_dir = repo / "PhysProof" / "Validation" / "Shards"
    if not shards_dir.is_dir():
        return []
    return sorted(shards_dir.glob("*Gates.lean"))


def index_file_decls(code: str, mod_name: str, full_map: dict[str, str], short_map: dict[str, list[str]]) -> None:
    if mod_name.endswith(".TagRegistry") or mod_name.endswith(".HeadlineScopeLedger") or ".Validation.Shards." in mod_name:
        return
    ns_stack: list[list[str]] = []
    for line in code.splitlines():
        m_ns = NS_OPEN_RE.match(line)
        if m_ns:
            ns_stack.append(m_ns.group(1).split("."))
            continue
        m_end = NS_END_RE.match(line)
        if m_end and ns_stack:
            end_name = m_end.group(1)
            if not end_name:
                ns_stack.pop()
            else:
                parts = end_name.split(".")
                cur = ns_stack[-1]
                if cur == parts or cur[-len(parts):] == parts:
                    ns_stack.pop()
            continue
        m_decl = DECL_NAME_RE.match(line)
        if m_decl:
            raw_name = m_decl.group(1).rstrip(".")
            prefix = ".".join(seg for frame in ns_stack for seg in frame)
            fqn = f"{prefix}.{raw_name}" if prefix and not raw_name.startswith("_root_.") else raw_name.removeprefix("_root_.")
            full_map.setdefault(fqn, mod_name)
            leaf = fqn.rsplit(".", 1)[-1]
            short_map.setdefault(leaf, []).append(mod_name)


def make_decl_resolver(full_map: dict[str, str], short_map: dict[str, list[str]], known_mods: set[str]):
    def resolve_decl_module(decl: str) -> str:
        if decl in full_map:
            return full_map[decl]
        for k, v in full_map.items():
            if k.endswith("." + decl) or decl.endswith("." + k):
                return v
        leaf = decl.rsplit(".", 1)[-1]
        cands = short_map.get(leaf, [])
        if len(cands) == 1:
            return cands[0]
        if len(cands) > 1:
            decl_toks = set(t.lower() for t in decl.split(".")[:-1])
            return max(cands, key=lambda m: sum(1 for t in m.split(".") if t.lower() in decl_toks))
        return "PhysProof.Validation.TagRegistry" if "PhysProof.Validation.TagRegistry" in known_mods else ""
    return resolve_decl_module


def extract_headline_scopes(
    repo: Path,
    resolve_decl_module,
) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]], dict[str, list[dict[str, Any]]], dict[str, int]]:
    """Parse real (non-#guard_msgs) `headline_scope` entries from `HeadlineScopeLedger.lean` (+ sharded gate roots)."""
    ledger_path = repo / "PhysProof" / "Validation" / "HeadlineScopeLedger.lean"
    counts: dict[str, int] = {g: 0 for g in SCOPE_GRADES}
    if not ledger_path.is_file():
        return [], {}, {}, counts

    raw = "\n\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in [ledger_path, *_shard_gate_files(repo)]
    )
    code = strip_lean_comments_preserve_strings(raw)

    # Strip `#guard_msgs ... in headline_scope ... (axioms := [...])` (+ optional not_verified) negative controls first!
    code = re.sub(
        r"#guard_msgs(?:\s*\([^)]*\))?\s+in\s+headline_scope\b[\s\S]*?\(axioms\s*:=\s*\[[^\]]*\]\)"
        r'(?:\s*\(not_verified\s*:=\s*"(?:\\.|[^"\\])*"\))?',
        "",
        code,
    )

    hs_re = re.compile(
        r"headline_scope\s+([^\s(]+)\s+"
        r'\(pillar\s*:=\s*"((?:\\.|[^"\\])*)"\)\s+'
        r'\(source\s*:=\s*"((?:\\.|[^"\\])*)"\)\s+'
        r'\(grade\s*:=\s*([a-z_]+)(?:\s+"((?:\\.|[^"\\])*)")?\)\s+'
        r'(?:\(not_verified\s*:=\s*"((?:\\.|[^"\\])*)"\)\s+)?'
        r"\(axioms\s*:=\s*\[([^\]]*)\]\)"
        r'(?:\s+\(not_verified\s*:=\s*"((?:\\.|[^"\\])*)"\))?',
        re.DOTALL,
    )

    scopes: list[dict[str, Any]] = []
    by_decl: dict[str, dict[str, Any]] = {}
    by_mod: dict[str, list[dict[str, Any]]] = {}

    for m in hs_re.finditer(code):
        decl = m.group(1)
        pillar = _unescape_lean_string(m.group(2))
        source = _unescape_lean_string(m.group(3))
        grade = m.group(4).strip()
        detail = _unescape_lean_string(m.group(5) or "")
        ax_raw = m.group(7)
        not_verified = _unescape_lean_string(m.group(6) or m.group(8) or "")
        axioms = [_unescape_lean_string(a) for a in re.findall(r'"((?:\\.|[^"\\])*)"', ax_raw)]
        mod = resolve_decl_module(decl)
        entry: dict[str, Any] = {
            "decl": decl,
            "module": mod,
            "pillar": pillar,
            "source": source,
            "grade": grade,
            "detail": detail,
            "axioms": axioms,
        }
        if not_verified:
            entry["not_verified"] = not_verified
        scopes.append(entry)
        by_decl[decl] = entry
        if mod:
            by_mod.setdefault(mod, []).append(entry)
        if grade in counts:
            counts[grade] += 1

    # Lean checks these numbers. An entry in a form that the pattern above doesn't know would otherwise vanish without a word.
    stated = sum(int(n) for n in re.findall(r"^assert_headline_scope_count\s+(\d+)", code, re.M))
    if stated and stated != len(scopes):
        raise SystemExit(f"headline_scope: read {len(scopes)} entries, but the Lean files state {stated}")

    return scopes, by_decl, by_mod, counts


def extract_tags(
    repo: Path,
    head_sha: str,
    resolve_decl_module,
    scope_by_decl: dict[str, dict[str, Any]],
    bib_map: dict[str, dict[str, str]],
    doi_to_key: dict[str, str],
    arxiv_to_key: dict[str, str],
) -> dict[str, Any]:
    reg_path = repo / "PhysProof" / "Validation" / "TagRegistry.lean"
    if not reg_path.is_file():
        return {"schema": "ppl-tags-v1", "head_sha": head_sha, "count": 0, "tags": []}

    raw_src = "\n\n".join(
        p.read_text(encoding="utf-8", errors="replace")
        for p in [reg_path, *_shard_gate_files(repo)]
    )
    no_comments = strip_lean_comments_preserve_strings(raw_src)

    tiers: dict[str, tuple[str, str]] = {}
    for m in TIER_RE.finditer(no_comments):
        tiers[m.group(3)] = (m.group(1), m.group(2))

    refs_by_decl: dict[str, list[dict[str, str]]] = {}
    for m in LIT_REF_RE.finditer(no_comments):
        kind, rid, note, decl = m.group(1), m.group(2), m.group(3), m.group(4)
        k_up = kind.upper()
        entry: dict[str, str] = {"kind": k_up, "id": rid, "note": note}
        if k_up in LIT_WORK_LABELS:
            entry["work_label"] = LIT_WORK_LABELS[k_up]
        u = ref_url(k_up, rid, bib_map)
        if u:
            entry["url"] = u
        # Cross-link against references.bib for BIB / DOI / ARXIV citations
        bkey = ""
        if k_up == "BIB" and rid in bib_map:
            bkey = rid
        elif k_up == "DOI" and rid.lower() in doi_to_key:
            bkey = doi_to_key[rid.lower()]
        elif k_up == "ARXIV" and rid.lower() in arxiv_to_key:
            bkey = arxiv_to_key[rid.lower()]
        if bkey:
            entry["bib_key"] = bkey
            entry["citation"] = _bib_citation_brief(bib_map[bkey])
        refs_by_decl.setdefault(decl, []).append(entry)

    tags = []
    for m in TAG_RE.finditer(no_comments):
        tid, label, decl = m.group(1), m.group(2), m.group(3)
        tier, group = tiers.get(decl, ("kernel_pure", "general"))
        mod = resolve_decl_module(decl)
        t_obj: dict[str, Any] = {
            "id": tid,
            "label": label,
            "decl": decl,
            "module": mod,
            "tier": tier,
            "group": group,
            "refs": refs_by_decl.get(decl, []),
        }
        sc = scope_by_decl.get(decl)
        if sc:
            scope_obj: dict[str, Any] = {
                "grade": sc["grade"],
                "detail": sc["detail"],
                "pillar": sc["pillar"],
                "axioms": sc["axioms"],
            }
            if sc.get("not_verified"):
                scope_obj["not_verified"] = sc["not_verified"]
            t_obj["scope"] = scope_obj
        tags.append(t_obj)

    return {
        "schema": "ppl-tags-v1",
        "head_sha": head_sha,
        "count": len(tags),
        "tags": tags,
    }


def get_git_info(repo: Path) -> tuple[str, int, str, dict[str, int], dict[str, int]]:
    head_out = subprocess.check_output(
        ["git", "-C", str(repo), "log", "-1", "--format=%H|%ct|%s"],
        text=True,
        encoding="utf-8",
    ).strip()
    sha, ts_s, msg = head_out.split("|", 2)
    head_ts = int(ts_s)

    log_out = subprocess.check_output(
        ["git", "-C", str(repo), "log", "--format=COMMIT:%ct", "--name-only"],
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    file_ts: dict[str, int] = {}
    file_commits: dict[str, int] = {}
    cur_ts = head_ts
    for line in log_out.splitlines():
        if line.startswith("COMMIT:"):
            cur_ts = int(line[7:])
        elif line:
            if line not in file_ts:
                file_ts[line] = cur_ts
            file_commits[line] = file_commits.get(line, 0) + 1
    return sha, head_ts, msg, file_ts, file_commits


def resolve_physproof_dir(cli_dir: str | None) -> Path:
    if cli_dir:
        return Path(cli_dir).resolve()
    env_dir = os.environ.get("PHYSPROOF_DIR")
    if env_dir:
        return Path(env_dir).resolve()
    return (Path(__file__).resolve().parent.parent.parent / "PhysProof").resolve()


def resolve_system_dir(cli_dir: str | None) -> Path | None:
    if cli_dir:
        p = Path(cli_dir).resolve()
        return p if p.is_dir() else None
    env_dir = os.environ.get("PHYSPROOF_SYSTEM_DIR")
    if env_dir:
        p = Path(env_dir).resolve()
        return p if p.is_dir() else None
    cand = (Path(__file__).resolve().parent.parent.parent / "physproof-system").resolve()
    return cand if cand.is_dir() else None


def _scan_escape_hatches(files: list[Path], hyg: Any, repo_root: Path | None = None) -> tuple[dict[str, int], int, int]:
    key_map = {
        "implemented_by": "implemented_by",
        "csimp": "csimp",
        "@[extern]": "extern",
        "debug.skipKernelTC": "skip_kernel_tc",
        "trustedArith": "trusted_arith",
        "unsafe": "unsafe",
        "ofReduceBool/ofReduceNat/trustCompiler": "reduce_bool_or_trust_compiler",
        "bv_decide": "bv_decide",
        "addDeclCore": "add_decl_core",
        "doCheck := false": "do_check_false",
        "setEnv": "set_env",
        "modifyEnv": "modify_env",
        "sorryAx": "sorry_ax",
    }
    counts: dict[str, int] = {v: 0 for v in key_map.values()}
    nd_hits = 0
    nd_files = 0
    modify_allow = getattr(hyg, "MODIFY_ENV_TCB_ALLOWLIST", set())
    mask_aesop = getattr(hyg, "mask_aesop_unsafe", None)
    mask_bt = getattr(hyg, "mask_backtick_names", None)
    for fp in files:
        rel = ""
        if repo_root is not None:
            try:
                rel = fp.relative_to(repo_root).as_posix()
            except ValueError:
                rel = fp.as_posix()
        src = fp.read_text(encoding="utf-8", errors="replace")
        _, code_only = hyg.lex_lean(src)
        code_scan = (mask_bt(code_only) if callable(mask_bt) else code_only).replace("«", "").replace("»", "")
        code_no_aesop = mask_aesop(code_scan) if callable(mask_aesop) else hyg.AESOP_ATTR_RE.sub("", code_scan)
        for label, pat in hyg.ZERO_ESCAPE_HATCH_PATTERNS:
            if label == "modifyEnv" and rel in modify_allow:
                continue
            target = code_no_aesop if label == "unsafe" else code_scan
            hits = sum(1 for _ in hyg.find_all(pat, target))
            if hits:
                k = key_map.get(label, label)
                counts[k] = counts.get(k, 0) + hits
        f_nd = sum(1 for _ in hyg.find_all(hyg.NATIVE_DECIDE_RE, code_scan))
        if f_nd:
            nd_hits += f_nd
            nd_files += 1
    return counts, nd_hits, nd_files


def uses_native_decide(code: str) -> bool:
    """Whether the code calls the tactic. A quoted name, as in a check that looks for the tactic, doesn't count."""
    return bool(hyg.NATIVE_DECIDE_RE.search(hyg.mask_backtick_names(code)))


ARENA_KEYS = ("nanoda_lib_hardened", "con_ron_verified", "con_leche_verified")


def checker_results(record_path: Path, proofs: list[dict[str, Any]], kernel_sha256: str) -> dict[str, dict[str, int]]:
    """How many of the listed proofs each checker accepted, according to the record of scripts/check_proofs.mjs."""
    try:
        record = json.loads(read(record_path))
        files, versions = record["files"], record["checkers"]
    except (SourceMissing, ValueError, KeyError) as err:
        raise SystemExit(f"{record_path.name} can't be used ({type(err).__name__}: {err})") from None
    # A result is about the theorem that the file was checked for.
    checked = [file for p in proofs if (file := files.get(p["key"])) and file.get("decl") == p.get("decl")]
    results = {}
    for key in ARENA_KEYS:
        # The certificate names the build of kernel.wasm, so a result of another build doesn't count.
        current = key != "nanoda_lib_hardened" or versions.get(key) == f"kernel.wasm sha256:{kernel_sha256}"
        counts = Counter(file[key] for file in checked if current and key in file)
        results[key] = {
            "pass": counts["pass"],
            "total": len(proofs),
            "declined": counts["declined"],
            "rejected_or_err": counts["rejected_or_err"],
            "not_checked": len(proofs) - counts.total(),
        }
    return results


def _measured(repo: str, readings: dict[str, Any]) -> dict[str, Any]:
    """The values that this run could read. The others are left out, never filled in, and Gate 15 reports them."""
    values = {}
    for name, reading in readings.items():
        try:
            value = reading() if callable(reading) else reading
        except (SourceMissing, KeyError) as err:
            print(f"Not measured: {repo} {name} ({type(err).__name__}: {err})")
            continue
        if value is not None:
            values[name] = value
    return values


def _count_files(folder: Path, pattern: str) -> int:
    if not folder.is_dir():
        raise SourceMissing(f"the folder {folder.name} is missing")
    return sum(1 for _ in folder.rglob(pattern))


def _count_vendored(repo: Path, word: str, pattern: re.Pattern[str]) -> int:
    """How often `pattern` occurs in vendored code. Only a file that contains `word` needs the slow lexer."""
    files = [p for p in (repo / "vendor").rglob("*.lean") if ".lake" not in p.parts]
    if not files:
        raise SourceMissing("there is no vendored code")
    sources = (p.read_text(encoding="utf-8", errors="replace") for p in files)
    return sum(len(pattern.findall(hyg.mask_backtick_names(hyg.lex_lean(src)[1]))) for src in sources if word in src)


def _lean_strings(path: Path, name: str) -> set[str]:
    """The entries of `def <name> : List String := [...]`."""
    return set(re.findall(r'"([^"]+)"', matches(path, rf"^def {name} : List String :=\s*\[([^\]]*)\]")[0]))


CORE_PACKAGES = ("isa", "os", "silicon", "integration")


def _core_without_mathlib(system_dir: Path) -> bool:
    """Whether the four core packages need nothing but each other, so that Mathlib can't come in."""
    needed = [
        package
        for name in CORE_PACKAGES
        for package in tomllib.loads(read(system_dir / name / "lakefile.toml")).get("require", [])
    ]
    return all(Path(package.get("path", "")).name in CORE_PACKAGES for package in needed)


def _forge_dependencies(forge_dir: Path) -> list[str]:
    return tomllib.loads(read(forge_dir / "pyproject.toml"))["project"]["dependencies"]


def _copyleft_dependencies(forge_dir: Path) -> int:
    """The forge needs no package at runtime, so none can be copyleft. If it ever does, somebody has to read a licence."""
    needed = _forge_dependencies(forge_dir)
    if needed:
        raise SourceMissing(f"nobody has checked the licence of {', '.join(needed)}")
    return 0


PLANTED_SWAP = """
from campaigns.c4_jax_cosmology import load_typed_desi_bao_vector, make_planted_desi_z233_transpose_mutant
try:
    load_typed_desi_bao_vector(make_planted_desi_z233_transpose_mutant())
except ValueError as err:
    print(err)
"""


VERIFIER_LINES = """
import sys
from pathlib import Path
sys.path.insert(0, "scripts")
from check_trust_surface import scan_metal_tcb_boundary
crates, lines, _ = scan_metal_tcb_boundary(Path("."))
if not crates:
    sys.exit("metal/ has no crates")
print(lines)
"""


def _run_inside(repo: Path, program: str) -> str:
    """What a short Python program prints that uses the repository's own code."""
    run = subprocess.run([sys.executable, "-B", "-c", program], cwd=repo, capture_output=True, text=True)
    if run.returncode:
        raise SourceMissing(f"the code of {repo.name} did not run ({run.stderr.strip()[-200:]})")
    return run.stdout


def _planted_swap_rejected(forge_dir: Path) -> bool:
    """Gives the forge's loader measurements with two values swapped. It has to refuse them for exactly that reason."""
    return "c4_desi_lya_dh_dm_transpose_detected" in _run_inside(forge_dir, PLANTED_SWAP)


def compute_trust_surface(repo: Path, system_dir: Path | None) -> dict[str, Any]:
    pp_files = sorted((repo / "PhysProof").rglob("*.lean"))
    root_pp = repo / "PhysProof.lean"
    if root_pp.is_file():
        pp_files = [root_pp, *pp_files]
    pp_counts, pp_nd_hits, pp_nd_files = _scan_escape_hatches(pp_files, hyg, repo)
    pp_forbidden_total = sum(pp_counts.values())

    unused_physics_hyp: int | None = None
    audited_decls: int | None = None
    rg_path = repo / "PhysProof" / "Validation" / "RootGates.lean"
    if rg_path.is_file():
        rg_txt = rg_path.read_text(encoding="utf-8", errors="replace")
        m_rg = re.search(
            r"Found\s+(\d+)\s+errors\s+in\s+(\d+)\s+declarations[^\n]*\n+\s*/-\s*The\s+`unusedPhysicsHyp`\s+linter\s+reports:",
            rg_txt,
        )
        if m_rg:
            unused_physics_hyp = int(m_rg.group(1))
            audited_decls = int(m_rg.group(2))

    pp_surface: dict[str, Any] = {
        "lean_files": len(pp_files),
        **pp_counts,
        "forbidden_total": pp_forbidden_total,
        "native_decide_hits": pp_nd_hits,
        "native_decide_files": pp_nd_files,
        "native_decide_ceiling": sum(hyg.NATIVE_DECIDE_PINNED_COUNTS.values()),
        "unused_physics_hyp": unused_physics_hyp,
        "audited_decls": audited_decls,
        "trust_url": "https://github.com/mischa-thisness/PhysProof/blob/main/TRUST.md",
    }

    # Without a scan there are no counts: a 0 here would say that somebody looked.
    sys_surface: dict[str, Any] = {
        "scanned": False,
        "trust_url": "https://github.com/mischa-thisness/physproof-system/blob/main/TRUST.md",
    }
    if system_dir and system_dir.is_dir():
        sys_files: list[Path] = []
        for sub in ("isa", "os", "os-aeneas", "silicon", "integration", "scripts"):
            base = system_dir / sub
            if not base.is_dir():
                continue
            for fp in sorted(base.rglob("*.lean")):
                parts = fp.relative_to(base).parts
                if any(part in (".lake", "_lake", "build", ".git") for part in parts):
                    continue
                sys_files.append(fp)
        if sys_files:
            s_counts, s_nd_hits, s_nd_files = _scan_escape_hatches(sys_files, hyg)
            # `bv_decide` has a limit of its own in `physproof-system/TRUST.md`, so it is not part of the total.
            s_forb = sum(v for k, v in s_counts.items() if k != "bv_decide")
            sys_surface.update(
                {
                    "scanned": True,
                    "lean_files": len(sys_files),
                    **s_counts,
                    "forbidden_total": s_forb,
                    "native_decide_hits": s_nd_hits,
                    "native_decide_files": s_nd_files,
                    **_measured("physproof-system", {
                        "bv_decide_ceiling": lambda: int(matches(system_dir / "TRUST.md", r"^\| `bv_decide_total` \| `<=` \| `(\d+)`")[0]),
                        "zero_mathlib_core": lambda: _core_without_mathlib(system_dir),
                    }),
                }
            )

    return {
        "physproof": pp_surface,
        "system": sys_surface,
    }


TRUST_RATCHETS_RE = re.compile(
    r"(<!--\s*BEGIN\s+TRUST-RATCHETS\s*-->)(.*?)(<!--\s*END\s+TRUST-RATCHETS\s*-->)",
    re.DOTALL,
)
TRUST_PINS_RE = re.compile(
    r"(<!--\s*BEGIN\s+TRUST-PINS\s*-->)(.*?)(<!--\s*END\s+TRUST-PINS\s*-->)",
    re.DOTALL,
)
TRUST_ROW_RE = re.compile(r"^\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|")
TRUST_PIN_ROW_RE = re.compile(r"^\|\s*`([^`]+)`\s*\|\s*`([^`]+)`\s*\|")


def parse_trust_contract(path: Path) -> dict[str, Any]:
    """Parse Two-Tier TRUST-SCHEMA-v1 (Tier A ratchets + Tier B pins) from a TRUST.md file."""
    raw = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    sha = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    m_schema = re.search(r"\*\*Schema:\*\*\s*`([^`]+)`", raw)
    m_status = re.search(r"\*\*Status:\*\*\s*`([^`]+)`", raw)
    ratchets: list[dict[str, str]] = []
    m_r = TRUST_RATCHETS_RE.search(raw)
    if m_r:
        for line in m_r.group(2).splitlines():
            rm = TRUST_ROW_RE.match(line.strip())
            if rm:
                ratchets.append({"key": rm.group(1), "op": rm.group(2), "bound": rm.group(3)})
    pins: dict[str, str] = {}
    m_p = TRUST_PINS_RE.search(raw)
    if m_p:
        for line in m_p.group(2).splitlines():
            pm = TRUST_PIN_ROW_RE.match(line.strip())
            if pm:
                pins[pm.group(1)] = pm.group(2)
    return {
        "schema": m_schema.group(1) if m_schema else "",
        "status": m_status.group(1) if m_status else "ACTIVE",
        "trust_md_sha256": sha,
        "ratchets": ratchets,
        "contract_pins": pins,
    }


def stamped_trust_pins(path: Path, readings: dict[str, Any], closures: str) -> str:
    """The text of a TRUST.md with fresh values in its Tier-B TRUST-PINS table.

    The table says which values it wants. Everything else stays as it is, above all the Tier-A limits. Only two counts
    that a text repeats next to its value change with it: `9/9` killed, and which repository the closures come from.
    """
    raw = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    table = TRUST_PINS_RE.search(raw)
    if not table:
        raise ValueError(f"{path}: missing <!-- BEGIN TRUST-PINS --> ... <!-- END TRUST-PINS --> block")
    lines = table.group(2).split("\n")
    for i, line in enumerate(lines):
        row = TRUST_PIN_ROW_RE.match(line)
        if row:
            value = _measured(path.parent.name, {row.group(1): readings.get(row.group(1))}).get(row.group(1))
            if value is None:
                raise SystemExit(f"No TRUST.md was changed: nothing measures the pin {row.group(1)} of {path.parent.name}")
            text = str(value).lower() if isinstance(value, bool) else str(value)
            source = re.sub(r"`\d+/\d+` killed", f"`{text}/{text}` killed", line[row.end(2) :])
            source = re.sub(r"`\d+` `PhysProof` \+ `\d+` `system`", closures, source)
            lines[i] = line[: row.start(2)] + text + source
    return raw[: table.start(2)] + "\n".join(lines) + raw[table.end(2) :]


def _git_head_sha(repo_dir: Path | None) -> str:
    if not repo_dir or not repo_dir.is_dir():
        return ""
    try:
        res = subprocess.run(
            ["git", "-C", str(repo_dir), "rev-parse", "HEAD"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if res.returncode == 0:
            return res.stdout.strip()
    except Exception:
        pass
    return ""


SYSTEM_PROOFS = ("leanos_", "soc_", "system_", "cmos0_", "stage0_")


def compute_trust_contracts(
    *,
    physproof_dir: Path,
    system_dir: Path | None,
    live_dir: Path,
    forge_dir: Path | None,
    trust_surface: dict[str, Any],
    proofs_doc: dict[str, Any],
    stamp_trust: bool = False,
) -> dict[str, Any]:
    """The TRUST.md contract of each repository, with the values that this run measured for it.

    Two limits of PhysProof have no value here, because only a full Lean build can say whether they hold:
    `sorry_in_defs` and `permanent_sorry_registry_valid`. The table in its TRUST.md names the Lean checks.
    A limit that a repository adds has none either until it gets a reading below. The page counts it as not checked.
    """
    proofs = proofs_doc.get("proofs") or []
    system_closures = sum(1 for p in proofs if str(p.get("key", "")).startswith(SYSTEM_PROOFS))
    counts = sync_copy_counts.load_truth(live_dir)
    data = live_dir / "public" / "data"
    pp, sy = trust_surface["physproof"], trust_surface["system"]
    validation = physproof_dir / "PhysProof" / "Validation"
    folders = {"physproof": physproof_dir, "live": live_dir}

    # Each value is one reading: a number that is already known, or a function that finds it in its source.
    readings: dict[str, dict[str, Any]] = {
        "physproof": {
            "lean_files": pp["lean_files"],
            "audited_decls": pp["audited_decls"],
            "unused_physics_hyp": pp["unused_physics_hyp"],
            "forbidden_escape_hatches": pp["forbidden_total"],
            "native_decide_hits": pp["native_decide_hits"],
            "native_decide_ceiling": pp["native_decide_ceiling"],
            "bv_decide_total": pp["bv_decide"],
            "root_linters": lambda: len(set(" ".join(matches(validation / "RootGates.lean", r"^#lint only (.+?) in PhysProof$")).split())),
            "vendored_axioms": lambda: _count_vendored(physproof_dir, "axiom", AXIOM_RE),
            "vendored_sorrys": lambda: _count_vendored(physproof_dir, "sorry", hyg.SORRY_TOKEN_RE),
            "physproof_closures": len(proofs) - system_closures,
            "quantum_info_cleanroom_files": lambda: _count_files(physproof_dir / "PhysProof" / "QuantumInfo", "*.lean"),
        },
        "live": {
            "forbidden_escape_hatches": pp["forbidden_total"] + sy["forbidden_total"] if sy["scanned"] else None,
            "verified_closures": len(proofs),
            # Only the cores written in Rust: core64.wasm is a circuit, compiled from Verilog.
            "wasm_cores": len({p.name for p in (live_dir / "public").glob("*.wasm")} - {"core64.wasm"} | {p.name for p in (live_dir / "src").glob("edge.wasm")}),
            "allowlisted_source_repos": lambda: len(matches(live_dir / "src" / "source_registry.ts", r"^\s+id:\s*'[^']+',")),
            "mcp_tools": counts["mcp_tools"],
            "mcp_resources": counts["mcp_resources"],
            "docs_indexed": counts["docs_indexed"],
            "glossary_terms": counts["glossary_terms"],
            "privacy_scan_findings": lambda: len(privacy_scan.scan(live_dir)[1]),
            "cold_boot_inline_scripts": lambda: sum(
                " src=" not in tag and "application/ld+json" not in tag
                for tag in matches(live_dir / "public" / "index.html", r"<script\b([^>]*)>")
            ),
        },
    }
    if system_dir:
        folders["system"] = system_dir
        silicon = system_dir / "silicon" / "PhysProofSoC"

        def theorems(name: str) -> int:
            return len(matches(silicon / name, r"^\s*(?:private\s+|protected\s+)?theorem\s"))

        def rtl_mutants() -> int:
            return json.loads(read(data / "soc.json"))["mutant_kill_feed"]["killed_count"]

        def cmos_mutants() -> int:
            return proved_mutants(system_dir)["cmos"]

        readings["system"] = {
            "lean_files": sy.get("lean_files"),
            "forbidden_escape_hatches": sy.get("forbidden_total"),
            "native_decide_hits": sy.get("native_decide_hits"),
            "native_decide_ceiling": sy.get("native_decide_hits"),
            "bv_decide_total": sy.get("bv_decide"),
            "silicon_scope_entries": lambda: int(matches(silicon / "SiliconScopeLedger.lean", r"theorem\s+ledger_count_exact\s*:\s*v01Ledger\.length\s*=\s*(\d+)")[0]),
            "hardware_mutants_killed": lambda: rtl_mutants() + cmos_mutants(),
            "rtl_mutants_killed": rtl_mutants,
            "cmos_mutants_killed": cmos_mutants,
            "cmos0_theorems": lambda: theorems("Cmos0.lean"),
            "cmos_mutants_theorems": lambda: theorems("CmosMutants0.lean"),
            "cmos_bridge_theorems": lambda: theorems("CmosBridge.lean"),
            "system_closures": system_closures,
            "verified_closures": len(proofs),
            "zero_mathlib_core": sy.get("zero_mathlib_core"),
            "metal_tcb_verifier_sloc": lambda: int(_run_inside(system_dir, VERIFIER_LINES)),
            "wasm_roms": lambda: len(json.loads(read(data / "lean-os.json"))["roms"]),
            "ledger_roms": lambda: int(matches(silicon / "SiliconScopeLedger.lean", r"(\d+) ledger ROMs")[0]),
            "qemu_roms": lambda: len(python_constant(system_dir / "os" / "scripts" / "boot_roms.py", "ROMS")),
        }
    if forge_dir:
        folders["forge"] = forge_dir
        readings["forge"] = {
            "kernel_authority": lambda: python_constant(forge_dir / "forge" / "sim_ledger.py", "KERNEL_AUTHORITY"),
            "guard_mutants_killed": lambda: len(matches(forge_dir / "guards" / "guard_mutation.py", r"(?<!class )GuardMutant\(")),
            "planted_z233_transpose_mutant_rejected": lambda: _planted_swap_rejected(forge_dir),
            "autonomous_rsi_default_enabled": lambda: python_constant(forge_dir / "campaigns" / "nightly_orchestrator.py", "AUTONOMOUS_RSI_DEFAULT_ENABLED"),
            "copyleft_runtime_deps": lambda: _copyleft_dependencies(forge_dir),
            "docs_count": lambda: _count_files(forge_dir / "docs", "*.md"),
        }

    if stamp_trust:
        inventory = physproof_dir / "PhysProof" / "Axioms" / "AxiomLists.lean"

        def byte_cap(file: str) -> int:
            return int(matches(live_dir / "tests" / "size_limits.test.mjs", rf"'{re.escape(file)}': ([\d_]+)")[0].replace("_", ""))

        def live_axioms() -> int:
            debt = _lean_strings(inventory, "mathlibDebtItems") - _lean_strings(inventory, "retiredMathlibDebtItems")
            frontier = _lean_strings(inventory, "frontierResearchItems") - _lean_strings(inventory, "retiredFrontierResearchItems")
            return len(debt) + len(frontier) + len(_lean_strings(inventory, "unlistedLiveAxiomItems"))

        def retired_axioms_locked() -> int:
            return len(set(matches(validation / "RootGates.lean", r'assert_axiom_retired\s+"([^"]+)"')))

        def deleted_placeholder_axioms() -> int:
            return len(metadata_v2.collect_unproved_retired_placeholders(physproof_dir))

        def forge_runtime() -> str:
            python = tomllib.loads(read(forge_dir / "pyproject.toml"))["project"]["requires-python"]
            return f"Python {python.replace('>=', '>= ')} stdlib ({len(_forge_dependencies(forge_dir))} third-party deps)"

        # Values that only the pin tables have.
        pins: dict[str, dict[str, Any]] = {
            "physproof": {
                "mathlib_rev": lambda: next((p["rev"] for p in json.loads(read(physproof_dir / "lake-manifest.json"))["packages"] if p["name"] == "mathlib"), None),
                "native_decide_files": pp["native_decide_files"],
                "bv_decide_hits": pp["bv_decide"],
                "live_project_axioms": live_axioms,
                "retired_axioms": retired_axioms_locked,
                "deleted_placeholder_axioms": deleted_placeholder_axioms,
                "permanent_sorry_modules": len(extract_permanent_sorry_modules(physproof_dir)[0]) or None,
            },
            "system": {"bv_decide_hits": sy.get("bv_decide")},
            "live": {
                "nanoda_lib_version": lambda: next((p["version"] for p in tomllib.loads(read(live_dir / "crates" / "physproof-kernel" / "Cargo.lock"))["package"] if p["name"] == "nanoda_lib"), None),
                "app_js_cap_bytes": lambda: byte_cap("public/app.js"),
                "app_css_cap_bytes": lambda: byte_cap("public/app.css"),
                "tips_wasm_cap_bytes": lambda: byte_cap("public/tips.wasm"),
                "glossary_match_br11_cap_bytes": lambda: int(matches(live_dir / "tests" / "trust_proxy_docs_glossary.test.mjs", r"\bmatchBr11 <= ([\d_]+)")[0].replace("_", "")),
            },
            "forge": {
                "core_runtime": forge_runtime,
                "duffing_certified_cells": lambda: int(matches(physproof_dir / "PhysProof" / "Targets" / "NeuralControl" / "DuffingCert" / "Assembly.lean", r"\bduffing_cert_leaf_count\b[^=]*=\s*(\d+)")[0]),
            },
        }
        closures = f"`{len(proofs) - system_closures}` `PhysProof` + `{system_closures}` `system`"
        stamped = {}
        for name, folder in folders.items():
            if (folder / "TRUST.md").is_file():
                every_repo = {"pinned_sha": _git_head_sha(folder) or None, "toolchain": lambda folder=folder: read(folder / "lean-toolchain").strip()}
                stamped[folder / "TRUST.md"] = stamped_trust_pins(folder / "TRUST.md", every_repo | readings[name] | pins[name], closures)
        for path, text in stamped.items():
            path.write_text(text, encoding="utf-8", newline="\n")

    repos = {}
    for name in ("physproof", "system", "live", "forge"):
        if name in folders and (folders[name] / "TRUST.md").is_file():
            contract, values = parse_trust_contract(folders[name] / "TRUST.md"), _measured(name, readings[name])
            for limit in contract["ratchets"]:
                if limit["key"] not in readings[name]:
                    print(f"Not checked here: the limit {limit['key']} of {name}")
            repos[name] = {**contract, "live_actuals": values, "not_measured": [key for key in readings[name] if key not in values]}
    return {"schema": "TRUST-SCHEMA-v1", "repos": repos}


VENDOR_DECL_NAME_RE = re.compile(
    r"^\s*(?:(?:public|private|protected|noncomputable|partial|unsafe|local|scoped|meta)\s+)*"
    r"(?:theorem|lemma|def|abbrev|structure|class|inductive|opaque)\s+([A-Za-z_][A-Za-z0-9_'.]*)",
    re.MULTILINE,
)
VENDOR_IMPORT_RE = re.compile(
    r"^\s*(?:(?:public|private|meta)\s+)*import\s+(?:all\s+)?([A-Za-z0-9_.]+)",
    re.MULTILINE,
)


# Upstream libraries whose directly imported modules are listed in `vendor.bin`: (Lake package, area).
LAKE_SOURCE_AREAS: tuple[tuple[str, str], ...] = (("TauCeti", "lake/TauCeti"), ("mathlib", "lake/Mathlib"))


def direct_lake_imports(repo: Path) -> dict[str, list[str]]:
    """The TauCeti and Mathlib modules that `PhysProof/**/*.lean` imports directly, by Lake package name."""
    found: dict[str, set[str]] = {pkg: set() for pkg, _ in LAKE_SOURCE_AREAS}
    for pf in (repo / "PhysProof").rglob("*.lean"):
        for imp in VENDOR_IMPORT_RE.findall(pf.read_text(encoding="utf-8", errors="replace")):
            if imp.startswith("TauCeti."):
                found["TauCeti"].add(imp)
            elif imp.startswith("Mathlib."):
                found["mathlib"].add(imp)
    return {pkg: sorted(mods) for pkg, mods in found.items()}


def extract_vendor_bin(
    repo: Path,
    out_dir: Path,
    head_ts: int,
    file_ts: dict[str, int],
    file_commits: dict[str, int],
    lake_packages: Path | None = None,
) -> dict[str, Any]:
    """Extract all remaining audited vendor/*.lean trees (e.g. openai-math, openai-pi-exponent) and the directly
    imported TauCeti + Mathlib modules into a strictly lazy PPL3 binary sidecar (`vendor.bin`, +0 B cold boot on
    `physproof.bin`).

    The library sources are not part of the PhysProof repository. If any of them is missing, no `vendor.bin` is
    written and an existing one is left alone: a list that silently lost its library modules must not replace a full
    one. `scripts/fetch_lake_sources.py` downloads them."""
    vendor_base = repo / "vendor"
    core_vendor_trees = {"lean-quantuminfo", "elliptic-pde"}
    vfiles: list[tuple[Path, str, str, str]] = []
    if vendor_base.is_dir():
        for tree_dir in sorted(vendor_base.iterdir()):
            if not tree_dir.is_dir() or tree_dir.name in core_vendor_trees or tree_dir.name.startswith("."):
                continue
            area_name = f"vendor/{tree_dir.name}"
            for p in sorted(tree_dir.rglob("*.lean")):
                if ".lake" in p.parts:
                    continue
                rel = p.relative_to(repo).as_posix()
                mod_name = p.relative_to(tree_dir).as_posix()[:-5].replace("/", ".")
                vfiles.append((p, rel, mod_name, area_name))

    lake_pkgs = lake_packages or repo / ".lake" / "packages"
    lake_imports = direct_lake_imports(repo)
    missing: list[str] = []
    for pkg, area_name in LAKE_SOURCE_AREAS:
        for mod_name in lake_imports[pkg]:
            rel = f"{mod_name.replace('.', '/')}.lean"
            lp = lake_pkgs / pkg / rel
            if lp.is_file():
                vfiles.append((lp, rel, mod_name, area_name))
            else:
                missing.append(mod_name)
    if missing:
        return {"count": 0, "bytes": 0, "missing": missing}

    if not vfiles:
        return {"count": 0, "bytes": 0, "missing": [], "sha256": "", "loc": 0, "decls": 0, "theorems": 0, "sorrys": 0, "axioms": 0, "max_depth": 0}

    mods: list[dict[str, Any]] = []
    mod_imports: dict[str, list[str]] = {}
    for p, rel, mod_name, area_name in vfiles:
        src = p.read_text(encoding="utf-8", errors="replace")
        loc = src.count("\n") + (1 if src and not src.endswith("\n") else 0)
        desc = extract_module_docstring(src)
        code = strip_lean_comments_and_strings(src)
        code_no_check = re.sub(r"^\s*#(?:check|eval|print|reduce)\b.*$", "", code, flags=re.M)
        decls = len(DECL_RE.findall(code))
        theorems = len(THM_RE.findall(code))
        sorrys = len(SORRY_WORD_RE.findall(code_no_check))
        axioms = len(AXIOM_RE.findall(code_no_check))
        guard_count = len(PURE_GUARD_RE.findall(code))
        has_nd = uses_native_decide(code)
        has_unsafe = bool(UNSAFE_WORD_RE.search(code))
        imps = VENDOR_IMPORT_RE.findall(code)
        mod_imports[mod_name] = imps
        if not desc:
            names = [n.rsplit(".", 1)[-1] for n in VENDOR_DECL_NAME_RE.findall(code)[:3]]
            sub_domain = mod_name.split(".")[1] if "." in mod_name else area_name
            if names:
                desc = f"{sub_domain} · {', '.join(names)}"
            else:
                desc = f"{area_name} Lean 4 module ({theorems} thm, {decls} decls)"
        ts = file_ts.get(rel, head_ts)
        age_days = max(0, int((head_ts - ts) // 86400))
        commits = file_commits.get(rel, 1)
        mods.append(
            {
                "path": mod_name,
                "area": area_name,
                "desc": desc[:140],
                "loc": loc,
                "decls": decls,
                "theorems": theorems,
                "sorrys": sorrys,
                "axioms": axioms,
                "imports_out": len(imps),
                "imports_in": 0,
                "pure": (sorrys == 0 and axioms == 0),
                "guarded": guard_count > 0,
                "native_decide": has_nd,
                "unsafe_kw": has_unsafe,
                "commits": commits,
                "age_days": age_days,
            }
        )

    known = {m["path"]: i for i, m in enumerate(mods)}
    n_mods = len(mods)
    out_adj: list[list[int]] = [[] for _ in range(n_mods)]
    in_adj: list[list[int]] = [[] for _ in range(n_mods)]
    for si, m in enumerate(mods):
        seen_d: set[int] = set()
        for imp in mod_imports.get(m["path"], ()):
            di = known.get(imp)
            if di is not None and di != si and di not in seen_d:
                seen_d.add(di)
                mods[di]["imports_in"] += 1
                out_adj[si].append(di)
                in_adj[di].append(si)

    # Iterative topological depth (safe for deep DAGs without hitting Python recursion limit)
    depth_arr = [0] * n_mods
    indeg = [len(out_adj[i]) for i in range(n_mods)]
    q = [i for i in range(n_mods) if indeg[i] == 0]
    qi = 0
    while qi < len(q):
        u = q[qi]
        qi += 1
        du = depth_arr[u] + 1
        for par in in_adj[u]:
            if du > depth_arr[par]:
                depth_arr[par] = du
            indeg[par] -= 1
            if indeg[par] == 0:
                q.append(par)
    max_depth = max(depth_arr) if depth_arr else 0

    trans_taint = [False] * n_mods
    debt_hop = [-1] * n_mods
    debt_roots: list[int] = []
    for idx, m in enumerate(mods):
        if m["sorrys"] > 0 or m["axioms"] > 0:
            trans_taint[idx] = True
            debt_hop[idx] = 0
            debt_roots.append(idx)
    qi = 0
    q_hop = list(debt_roots)
    while qi < len(q_hop):
        cur = q_hop[qi]
        qi += 1
        nh = debt_hop[cur] + 1
        for nxt in in_adj[cur]:
            if debt_hop[nxt] == -1 or nh < debt_hop[nxt]:
                debt_hop[nxt] = nh
                trans_taint[nxt] = True
                q_hop.append(nxt)

    blast_arr = [0] * n_mods
    for root in debt_roots:
        seen = bytearray(n_mods)
        seen[root] = 1
        stk = [root]
        cnt = 0
        while stk:
            cur = stk.pop()
            for nxt in in_adj[cur]:
                if not seen[nxt]:
                    seen[nxt] = 1
                    cnt += 1
                    stk.append(nxt)
        blast_arr[root] = cnt

    area_counts = Counter(m["area"] for m in mods)
    areas = sorted(area_counts.keys())
    area_to_id = {a: i for i, a in enumerate(areas)}

    strings_buf = bytearray()
    area_table_buf = bytearray()
    for a in areas:
        ab = a.encode("utf-8")
        off = len(strings_buf)
        strings_buf.extend(ab)
        strings_buf.append(0)
        area_table_buf.extend(struct.pack("<III", off, len(ab), area_counts[a]))

    records_buf = bytearray()
    total_loc = sum(m["loc"] for m in mods)
    total_decls = sum(m["decls"] for m in mods)
    total_theorems = sum(m["theorems"] for m in mods)
    total_sorrys = sum(m["sorrys"] for m in mods)
    total_axioms = sum(m["axioms"] for m in mods)
    pure_count = sum(1 for m in mods if m["pure"])

    for idx, m in enumerate(mods):
        pb = m["path"].encode("utf-8")
        db = m["desc"].encode("utf-8")
        rec_off = len(strings_buf)
        strings_buf.extend(pb)
        strings_buf.append(32)
        strings_buf.extend(db)
        strings_buf.append(0)
        total_len = min(len(pb) + 1 + len(db), 65535)
        is_tainted = trans_taint[idx]
        flags = (
            (1 if m["pure"] else 0)
            | (2 if m["sorrys"] else 0)
            | (4 if m["axioms"] else 0)
            | 8  # FLAG_VENDOR
            | (16 if (m["pure"] and not is_tainted) else 0)
            | (32 if is_tainted else 0)
            | (64 if m["guarded"] else 0)
            | (128 if m["native_decide"] else 0)
            | (2048 if m["unsafe_kw"] else 0)
        )
        hop_nib = 15 if debt_hop[idx] < 0 else min(14, debt_hop[idx])
        rec = struct.pack(
            "<IHHIHHHHHHBBBBBBBB",
            rec_off,
            min(len(pb), 65535),
            min(len(db), 65535),
            m["loc"],
            min(m["decls"], 65535),
            area_to_id[m["area"]],
            min(m["theorems"], 65535),
            flags,
            min(blast_arr[idx], 65535),
            total_len,
            min(m["sorrys"], 255),
            min(m["axioms"], 255),
            min(m["imports_out"], 255),
            min(m["imports_in"], 255),
            min(m["age_days"], 255),
            min(depth_arr[idx], 255),
            min(m["commits"], 255),
            hop_nib,
        )
        records_buf.extend(rec)

    while len(area_table_buf) % 16 != 0:
        area_table_buf.append(0)
    while len(records_buf) % 16 != 0:
        records_buf.append(0)
    while len(strings_buf) % 16 != 0:
        strings_buf.append(0)
    strings_buf.extend(b"\x00" * 16)

    areas_offset = 64
    records_offset = areas_offset + len(area_table_buf)
    strings_offset = records_offset + len(records_buf)
    header = struct.pack(
        "<4sIIIIIIIIIIIIIII",
        b"PPL3",
        3,
        n_mods,
        len(areas),
        total_loc,
        total_decls,
        total_sorrys,
        total_axioms,
        pure_count,
        n_mods,
        areas_offset,
        records_offset,
        strings_offset,
        len(strings_buf),
        head_ts,
        total_theorems,
    )
    vblob = bytes(header) + bytes(area_table_buf) + bytes(records_buf) + bytes(strings_buf)
    vsha = hashlib.sha256(vblob).hexdigest()
    (out_dir / "vendor.bin").write_bytes(vblob)
    return {
        "count": n_mods,
        "bytes": len(vblob),
        "missing": [],
        "sha256": vsha,
        "loc": total_loc,
        "decls": total_decls,
        "theorems": total_theorems,
        "sorrys": total_sorrys,
        "axioms": total_axioms,
        "max_depth": max_depth,
    }


def report_vendor_held_back(missing: list[str]) -> None:
    text = (
        f"vendor.bin was not written: {len(missing):,} library module(s) that PhysProof imports were not found "
        f"(first: {missing[0]}). Any existing list is kept. Run scripts/fetch_lake_sources.py, then pass --lake-packages."
    )
    print(f"::warning title=Library list not refreshed::{text}" if os.environ.get("GITHUB_ACTIONS") else f"WARNING: {text}")


def extract_grad_frontier(repo: Path, out_dir: Path, head_sha: str, git_ref: str | None = None) -> dict[str, Any]:
    """Compute exact direct + transitive external (Mathlib, TauCeti, OAI, EllipticPdes) graduation distance for every PhysProof module.

    Writes compact integer-pooled lazy JSON (`grad-frontier.json`, +0 B cold boot).
    """
    pp_dir = repo / "PhysProof"
    imp_re = re.compile(r"^\s*((?:(?:public|private|meta)\s+)*)import\s+(?:all\s+)?([A-Za-z0-9_.]+)", re.M)
    files: list[tuple[str, str]] = []
    if git_ref:
        ls_res = subprocess.run(
            ["git", "-C", str(repo), "ls-tree", "-r", "--name-only", git_ref, "PhysProof.lean", "PhysProof"],
            capture_output=True,
            text=True,
            check=True,
        )
        for rel in sorted(l.strip() for l in ls_res.stdout.splitlines() if l.strip().endswith(".lean")):
            mod = "PhysProof" if rel == "PhysProof.lean" else rel[:-5].replace("/", ".")
            files.append((rel, mod))
    else:
        if (repo / "PhysProof.lean").is_file():
            files.append(("PhysProof.lean", "PhysProof"))
        if pp_dir.is_dir():
            for p in sorted(pp_dir.rglob("*.lean")):
                if ".lake" in p.parts:
                    continue
                rel = p.relative_to(repo).as_posix()
                mod = "PhysProof." + p.relative_to(pp_dir).as_posix()[:-5].replace("/", ".")
                files.append((rel, mod))

    known_mods = {m for _, m in files}
    pp_deps: dict[str, list[str]] = {}
    pp_deps_nometa: dict[str, list[str]] = {}
    dir_ml: dict[str, set[str]] = {}
    dir_tc: dict[str, set[str]] = {}
    dir_other: dict[str, set[str]] = {}
    dir_ml_nm: dict[str, set[str]] = {}
    dir_tc_nm: dict[str, set[str]] = {}
    dir_other_nm: dict[str, set[str]] = {}

    for rel, mod in files:
        if git_ref:
            show_res = subprocess.run(["git", "-C", str(repo), "show", f"{git_ref}:{rel}"], capture_output=True, text=True, check=True)
            src_txt = show_res.stdout
        else:
            src_txt = (repo / rel).read_text(encoding="utf-8", errors="replace")
        code = strip_lean_comments_and_strings(src_txt)
        pdeps: list[str] = []
        pdeps_nm: list[str] = []
        mls: set[str] = set()
        tcs: set[str] = set()
        others: set[str] = set()
        mls_nm: set[str] = set()
        tcs_nm: set[str] = set()
        others_nm: set[str] = set()
        for mods_str, im in imp_re.findall(code):
            is_meta_imp = "meta" in mods_str.split()
            if im in known_mods:
                pdeps.append(im)
                if not is_meta_imp:
                    pdeps_nm.append(im)
            elif im.startswith("Mathlib.") or im == "Mathlib":
                mls.add(im)
                if not is_meta_imp:
                    mls_nm.add(im)
            elif im.startswith("TauCeti.") or im == "TauCeti":
                tcs.add(im)
                if not is_meta_imp:
                    tcs_nm.add(im)
            elif im.startswith("OAI.") or im == "OAI" or im.startswith("EllipticPdes.") or im == "EllipticPdes":
                others.add(im)
                if not is_meta_imp:
                    others_nm.add(im)
        pp_deps[mod] = pdeps
        pp_deps_nometa[mod] = pdeps_nm
        dir_ml[mod] = mls
        dir_tc[mod] = tcs
        dir_other[mod] = others
        dir_ml_nm[mod] = mls_nm
        dir_tc_nm[mod] = tcs_nm
        dir_other_nm[mod] = others_nm

    # Exact DAG transitive union of external Mathlib, TauCeti, OAI & EllipticPdes imports (cycle-safe memoized DFS)
    trans_ml: dict[str, set[str]] = {}
    trans_tc: dict[str, set[str]] = {}
    trans_other: dict[str, set[str]] = {}
    visiting: set[str] = set()

    def solve(m: str) -> tuple[set[str], set[str], set[str]]:
        if m in trans_ml:
            return trans_ml[m], trans_tc[m], trans_other[m]
        if m in visiting:
            return set(dir_ml.get(m, ())), set(dir_tc.get(m, ())), set(dir_other.get(m, ()))
        visiting.add(m)
        ml = set(dir_ml.get(m, ()))
        tc = set(dir_tc.get(m, ()))
        oth = set(dir_other.get(m, ()))
        for dep in pp_deps.get(m, ()):
            dml, dtc, doth = solve(dep)
            ml.update(dml)
            tc.update(dtc)
            oth.update(doth)
        visiting.remove(m)
        trans_ml[m] = ml
        trans_tc[m] = tc
        trans_other[m] = oth
        return ml, tc, oth

    trans_nm: dict[str, set[str]] = {}
    visiting_nm: set[str] = set()

    def solve_nm(m: str) -> set[str]:
        if m in trans_nm:
            return trans_nm[m]
        if m in visiting_nm:
            return set(dir_ml_nm.get(m, ())) | set(dir_tc_nm.get(m, ())) | set(dir_other_nm.get(m, ()))
        visiting_nm.add(m)
        tot_s = set(dir_ml_nm.get(m, ())) | set(dir_tc_nm.get(m, ())) | set(dir_other_nm.get(m, ()))
        for dep in pp_deps_nometa.get(m, ()):
            tot_s.update(solve_nm(dep))
        visiting_nm.remove(m)
        trans_nm[m] = tot_s
        return tot_s

    for _, mod in files:
        solve(mod)
        solve_nm(mod)

    zero_excl_meta_cnt = sum(1 for _, mod in files if len(trans_nm[mod]) == 0)

    ext_index: dict[str, int] = {}
    ext_pool: list[str] = []

    def intern(name: str) -> int:
        idx = ext_index.get(name)
        if idx is None:
            idx = len(ext_pool)
            ext_index[name] = idx
            ext_pool.append(name)
        return idx

    mod_table: dict[str, list[Any]] = {}
    zero_cnt = near_cnt = light_cnt = deep_cnt = 0
    all_ml: set[str] = set()
    all_tc: set[str] = set()
    all_other: set[str] = set()

    for _, mod in files:
        dml = dir_ml[mod]
        dtc = dir_tc[mod]
        doth = dir_other[mod]
        tml = trans_ml[mod]
        ttc = trans_tc[mod]
        toth = trans_other[mod]
        all_ml.update(tml)
        all_tc.update(ttc)
        all_other.update(toth)
        tot = len(tml) + len(ttc) + len(toth)
        if tot == 0:
            zero_cnt += 1
        elif tot <= 5:
            near_cnt += 1
        elif tot <= 20:
            light_cnt += 1
        else:
            deep_cnt += 1
        # Prioritize direct external blockers first (incl. OAI / EllipticPdes), then transitive blockers (up to 10 total)
        direct_list = sorted(dml) + sorted(dtc) + sorted(doth)
        rem_trans = sorted(tml - dml) + sorted(ttc - dtc) + sorted(toth - doth)
        blockers = (direct_list + rem_trans)[:10]
        mod_table[mod] = [len(dml), len(dtc), len(tml), len(ttc), [intern(b) for b in blockers]]

    payload = {
        "schema": "physproof-grad-frontier/v1",
        "head_sha": head_sha,
        "summary": {
            "total_modules": len(files),
            "zero_mathlib": zero_cnt,
            "zero_external": zero_cnt,
            "zero_external_excl_meta": zero_excl_meta_cnt,
            "near_zero_le5": near_cnt,
            "light_6_20": light_cnt,
            "deep_gt20": deep_cnt,
            "unique_mathlib_imported": len(all_ml),
            "unique_tauceti_imported": len(all_tc),
            "unique_external_other_imported": len(all_other),
        },
        "ext_pool": ext_pool,
        "modules": mod_table,
    }
    raw = json.dumps(payload, separators=(",", ":"), ensure_ascii=True).encode("utf-8")
    out_path = out_dir / "grad-frontier.json"
    out_path.write_bytes(raw)
    return {
        "bytes": len(raw),
        "sha256": hashlib.sha256(raw).hexdigest(),
        **payload["summary"],
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract PhysProof into PPL3 + PPLG + tags.json + meta.json")
    parser.add_argument("--physproof-dir", help="Path to local PhysProof repository")
    parser.add_argument("--system-dir", help="Optional path to local physproof-system repository for live trust-surface scan")
    parser.add_argument("--forge-dir", help="Optional path to local physproof-forge repository for its trust contract and epistemic_manifest.json (default: next to physproof-live)")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parent.parent / "public" / "data"),
        help="Output directory for physproof.bin, graph.bin, tags.json, and meta.json",
    )
    parser.add_argument(
        "--write-unicode-list",
        help="Optional path to write sorted non-ASCII codepoints JSON for font subsetting",
    )
    parser.add_argument("--env-manifest-raw", help="Optional path to Engine 2A raw #formalization_env_v2_file JSON")
    parser.add_argument("--build-profile", help="Optional path to Engine 2B build-profile.json")
    parser.add_argument("--dossiers-dir", help="Optional path to Layer-3 dossiers/ directory")
    parser.add_argument("--citation-lock", help="Optional path to citation_lock.json")
    parser.add_argument("--chronicle-src", help="Optional path to chronicle/milestones.json")
    parser.add_argument("--existing-history", help="Optional existing live history.json to preserve and append to")
    parser.add_argument("--live-proofs", help="Copy of the live /proofs.json, for a sync: epistemic_manifest.json then covers this list instead of public/data/proofs.json")
    parser.add_argument("--proof-checks", help="Results of the proof checkers for the files online, for a sync: written by scripts/check_proofs.mjs --sync (default: public/data/proof-checks.json)")
    parser.add_argument("--print-funnels", action="store_true", help="Print Step 2 Dual Zero-Token Discovery Funnels (A + B)")
    parser.add_argument("--write-funnels", help="Optional path to write discovery funnels JSON")
    parser.add_argument("--stamp-trust", action="store_true", help="Stamp Tier-B TRUST-PINS in all 4 active repo TRUST.md contracts and emit in-toto v1.2 epistemic_manifest.json (never weakens Tier-A ratchets)")
    parser.add_argument("--export-rocrate", help="Optional output path to mechanically export an RO-Crate 1.3.0 (Schema.org JSON-LD) metadata file from epistemic_manifest.json")
    parser.add_argument("--vendor-only", action="store_true", help="Only extract the lazy audited vendor.bin PPL3 sidecar (vendor/openai-math + vendor/openai-pi-exponent + imported TauCeti/Mathlib modules)")
    parser.add_argument("--lake-packages", help="Directory holding the mathlib/ and TauCeti/ sources (default: <physproof-dir>/.lake/packages; see scripts/fetch_lake_sources.py)")
    parser.add_argument("--grad-only", action="store_true", help="Only extract the lazy Zero-Mathlib Graduation Distance sidecar (grad-frontier.json)")
    args = parser.parse_args()

    repo = resolve_physproof_dir(args.physproof_dir)
    if not (repo / "PhysProof").is_dir():
        raise SystemExit(f"PhysProof directory not found at {repo}")

    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)
    lake_packages = Path(args.lake_packages).resolve() if args.lake_packages else None

    t0 = time.perf_counter()
    head_sha, head_ts, head_msg, file_ts, file_commits = get_git_info(repo)
    if args.vendor_only:
        vres = extract_vendor_bin(repo, out_dir, head_ts, file_ts, file_commits, lake_packages)
        if vres["missing"]:
            report_vendor_held_back(vres["missing"])
            raise SystemExit(1)
        dt = time.perf_counter() - t0
        print(
            f"Extracted {vres['count']:,} lazy vendor modules ({vres['loc']:,} LOC, "
            f"{vres['theorems']:,}/{vres['decls']:,} thms/decls, {vres['sorrys']} sorry, {vres['axioms']} axiom, "
            f"max_depth=L{vres['max_depth']}) -> vendor.bin PPL3 ({vres['bytes']:,} B, sha256:{vres['sha256'][:12]}) in {dt:.2f}s"
        )
        return
    if args.grad_only:
        gres = extract_grad_frontier(repo, out_dir, head_sha)
        dt = time.perf_counter() - t0
        print(
            f"Extracted Graduation Distance frontier ({gres['total_modules']:,} mods: "
            f"{gres['zero_mathlib']:,} ZERO-MATHLIB · {gres['near_zero_le5']:,} NEAR-ZERO <=5 · "
            f"{gres['light_6_20']:,} LIGHT · {gres['deep_gt20']:,} DEEP; "
            f"{gres['unique_mathlib_imported']} Mathlib + {gres['unique_tauceti_imported']} TauCeti) "
            f"-> grad-frontier.json ({gres['bytes']:,} B, sha256:{gres['sha256'][:12]}) in {dt:.2f}s"
        )
        return
    toolchain = (repo / "lean-toolchain").read_text(encoding="utf-8").strip()
    manifest = json.loads((repo / "lake-manifest.json").read_text(encoding="utf-8"))
    mathlib_rev = ""
    for pkg in manifest.get("packages", []):
        if pkg.get("name") == "mathlib":
            mathlib_rev = pkg.get("rev", "")
            break

    perm_sorry_mods, perm_sorry_source = extract_permanent_sorry_modules(repo)
    bib_map, doi_to_key, arxiv_to_key = extract_bibtex(repo, for_hash=False)
    formalization_full, formalization_compact = extract_formalization_yaml(repo)

    lean_files: list[tuple[Path, str, str, bool]] = []
    root_lean_p = repo / "PhysProof.lean"
    if root_lean_p.is_file():
        lean_files.append((root_lean_p, "PhysProof.lean", "PhysProof", False))
    for p in sorted((repo / "PhysProof").rglob("*.lean")):
        rel = p.relative_to(repo).as_posix()
        mod_name = rel[:-5].replace("/", ".")
        lean_files.append((p, rel, mod_name, False))

    for vsub in ("lean-quantuminfo", "elliptic-pde"):
        vendor_root = repo / "vendor" / vsub
        if vendor_root.is_dir():
            for p in sorted(vendor_root.rglob("*.lean")):
                rel = p.relative_to(repo).as_posix()
                sub = p.relative_to(vendor_root).as_posix()[:-5].replace("/", ".")
                lean_files.append((p, rel, sub, True))

    modules = []
    mod_imports: dict[str, list[str]] = {}
    non_ascii: Counter[str] = Counter()
    decl_full_map: dict[str, str] = {}
    decl_short_map: dict[str, list[str]] = {}

    for p, rel, mod_name, vendored in lean_files:
        src = p.read_text(encoding="utf-8", errors="replace")
        for ch in src:
            if ord(ch) > 127:
                non_ascii[ch] += 1
        loc = src.count("\n") + (1 if src and not src.endswith("\n") else 0)
        desc = extract_module_docstring(src)
        code = strip_lean_comments_and_strings(src)
        if not vendored:
            index_file_decls(code, mod_name, decl_full_map, decl_short_map)
        decls = len(DECL_RE.findall(code))
        theorems = len(THM_RE.findall(code))
        sorrys = len(SORRY_WORD_RE.findall(code))
        axioms = len(AXIOM_RE.findall(code))
        guard_count = len(PURE_GUARD_RE.findall(code))
        has_nd = uses_native_decide(code)
        has_unsafe = bool(UNSAFE_WORD_RE.search(code))
        if perm_sorry_source == "PermanentSorryRegistry.lean":
            has_perm_gap = mod_name in perm_sorry_mods
        else:
            has_perm_gap = bool(PERM_GAP_FALLBACK_RE.search(src))
        imps = IMPORT_RE.findall(code)
        mod_imports[mod_name] = imps

        parts = mod_name.split(".")
        if vendored:
            area = f"vendor/{parts[0]}"
        else:
            area = parts[1] if len(parts) > 2 else "(Root)"

        fts = file_ts.get(rel, head_ts)
        age_days = max(0, int((head_ts - fts) // 86400))
        commits = max(1, file_commits.get(rel, 1))
        modules.append(
            {
                "path": mod_name,
                "rel": rel,
                "area": area,
                "desc": desc,
                "loc": loc,
                "decls": decls,
                "theorems": theorems,
                "sorrys": sorrys,
                "axioms": axioms,
                "imports_out": len(imps),
                "imports_in": 0,
                "vendored": vendored,
                "pure": (sorrys == 0 and axioms == 0),
                "guarded": guard_count > 0,
                "guard_count": guard_count,
                "native_decide": has_nd,
                "unsafe_kw": has_unsafe,
                "perm_gap": has_perm_gap,
                "commits": commits,
                "age_days": age_days,
            }
        )

    known = {m["path"]: idx for idx, m in enumerate(modules)}
    n_mods = len(modules)
    out_adj: list[list[int]] = [[] for _ in range(n_mods)]
    in_adj: list[list[int]] = [[] for _ in range(n_mods)]
    edges: list[tuple[int, int]] = []
    for src_idx, m in enumerate(modules):
        seen_dst: set[int] = set()
        for imp in mod_imports.get(m["path"], ()):
            if imp in known:
                dst_idx = known[imp]
                if dst_idx != src_idx and dst_idx not in seen_dst:
                    seen_dst.add(dst_idx)
                    modules[dst_idx]["imports_in"] += 1
                    out_adj[src_idx].append(dst_idx)
                    in_adj[dst_idx].append(src_idx)
                    edges.append((src_idx, dst_idx))

    # O(V+E) topological depth (longest path from L0 foundations)
    depth_arr = [-1] * n_mods
    visiting = [False] * n_mods

    def calc_depth(u: int) -> int:
        if depth_arr[u] >= 0:
            return depth_arr[u]
        if visiting[u]:
            return 0
        visiting[u] = True
        best = 0
        for dep in out_adj[u]:
            d = calc_depth(dep) + 1
            if d > best:
                best = d
        visiting[u] = False
        depth_arr[u] = best
        return best

    max_depth = 0
    for idx in range(n_mods):
        d = calc_depth(idx)
        if d > max_depth:
            max_depth = d

    # O(V+E) transitive sorry/axiom closure, shortest debt hop, root blast radius, & top culprits
    trans_sorry = [False] * n_mods
    trans_axiom = [False] * n_mods
    debt_hop = [-1] * n_mods
    sorry_roots: list[int] = []
    axiom_roots: list[int] = []
    debt_roots: list[int] = []
    for idx, m in enumerate(modules):
        if m["sorrys"] > 0:
            trans_sorry[idx] = True
            sorry_roots.append(idx)
        if m["axioms"] > 0:
            trans_axiom[idx] = True
            axiom_roots.append(idx)
        if m["sorrys"] > 0 or m["axioms"] > 0:
            debt_hop[idx] = 0
            debt_roots.append(idx)

    def prop_flag(seeds: list[int], target: list[bool]) -> None:
        q = list(seeds)
        qi = 0
        while qi < len(q):
            cur = q[qi]
            qi += 1
            for nxt in in_adj[cur]:
                if not target[nxt]:
                    target[nxt] = True
                    q.append(nxt)

    prop_flag(sorry_roots, trans_sorry)
    prop_flag(axiom_roots, trans_axiom)

    q_hop = list(debt_roots)
    qi = 0
    while qi < len(q_hop):
        cur = q_hop[qi]
        qi += 1
        nh = debt_hop[cur] + 1
        for nxt in in_adj[cur]:
            if debt_hop[nxt] == -1 or nh < debt_hop[nxt]:
                debt_hop[nxt] = nh
                q_hop.append(nxt)

    blast_arr = [0] * n_mods
    culprits_by_mod: dict[int, list[str]] = {}
    max_blast = 0
    top_blast_mod = ""
    for root in debt_roots:
        seen = bytearray(n_mods)
        seen[root] = 1
        stack = [root]
        cnt = 0
        while stack:
            cur = stack.pop()
            for nxt in in_adj[cur]:
                if not seen[nxt]:
                    seen[nxt] = 1
                    cnt += 1
                    stack.append(nxt)
                    lst = culprits_by_mod.setdefault(nxt, [])
                    if len(lst) < 4:
                        lst.append(modules[root]["path"])
        blast_arr[root] = cnt
        if cnt > max_blast:
            max_blast = cnt
            top_blast_mod = modules[root]["path"]

    # Extract HeadlineScopeLedger + PP-XXXX tags BEFORE packing PPL3 so pillar/scope flags & tokens bake into binary
    resolve_decl_module = make_decl_resolver(decl_full_map, decl_short_map, set(known.keys()))
    scopes_list, scope_by_decl, scopes_by_mod, scope_counts = extract_headline_scopes(repo, resolve_decl_module)
    tags_payload = extract_tags(repo, head_sha, resolve_decl_module, scope_by_decl, bib_map, doi_to_key, arxiv_to_key)
    tags_by_mod: dict[str, list[dict[str, Any]]] = {}
    for t in tags_payload["tags"]:
        if t.get("module"):
            tags_by_mod.setdefault(t["module"], []).append(t)

    area_counts = Counter(m["area"] for m in modules)
    areas = [a for a, _ in area_counts.most_common()]
    area_to_id = {a: i for i, a in enumerate(areas)}

    total_loc = sum(m["loc"] for m in modules)
    total_decls = sum(m["decls"] for m in modules)
    total_theorems = sum(m["theorems"] for m in modules)
    total_sorrys = sum(m["sorrys"] for m in modules)
    total_axioms = sum(m["axioms"] for m in modules)
    proj_count = sum(1 for m in modules if not m["vendored"])
    vendored_count = sum(1 for m in modules if m["vendored"])
    pure_count = sum(1 for m in modules if m["pure"] and not m["vendored"])
    trans_pure_count = sum(
        1 for idx, m in enumerate(modules) if (not m["vendored"]) and (not trans_sorry[idx]) and (not trans_axiom[idx])
    )
    tainted_count = proj_count - trans_pure_count
    guarded_count = sum(1 for m in modules if (not m["vendored"]) and m["guarded"])
    nd_count = sum(1 for m in modules if (not m["vendored"]) and m["native_decide"])
    pillar_mod_count = sum(1 for m in modules if m["path"] in tags_by_mod)
    scoped_mod_count = sum(1 for m in modules if m["path"] in scopes_by_mod)
    perm_gap_mod_count = sum(1 for m in modules if m["perm_gap"])
    documented_proj_count = sum(1 for m in modules if (not m["vendored"]) and bool(m["desc"]))

    strings_buf = bytearray()
    area_table_buf = bytearray()
    for a in areas:
        b = a.encode("utf-8")
        off = len(strings_buf)
        strings_buf.extend(b)
        area_table_buf.extend(struct.pack("<IHHI", off, len(b), area_counts[a], 0))

    records_buf = bytearray()
    dossiers: dict[str, dict[str, Any]] = {}
    pq_by_mod: dict[str, dict[str, Any]] = {}
    for idx, m in enumerate(modules):
        m_tags = tags_by_mod.get(m["path"], [])
        m_scopes = scopes_by_mod.get(m["path"], [])
        toks: list[str] = []
        for t in m_tags:
            toks.append(t["id"])
            if t.get("label"):
                toks.append(t["label"])
            for rf in t.get("refs", []):
                if rf.get("id"):
                    toks.append(rf["id"])
        for sc in m_scopes:
            toks.append(sc["grade"])
            if sc.get("pillar"):
                pil = sc["pillar"]
                toks.append(pil)
                for alias in {
                    "operator-spectral": ("analysis",),
                    "qft-gauge-geometry": ("yang-mills", "gup", "qft"),
                    "many-body-condensed": ("condensed-matter", "analysis"),
                    "classical-pde": ("symplectic",),
                    "gravity-holography": ("quantum-cyclic-universe", "qcu", "gravity"),
                    "compute-info-silicon": ("bootstrap",),
                    "number-theory-zeta": ("number-theory", "riemann"),
                    "empirical-epistemic": ("awareness", "validation"),
                }.get(pil, ()):
                    if alias not in toks:
                        toks.append(alias)
        tag_tokens = " ".join(toks)

        pb = m["path"].encode("utf-8")
        db = m["desc"].encode("utf-8")
        tb = tag_tokens.encode("utf-8")
        rec_off = len(strings_buf)
        strings_buf.extend(pb)
        strings_buf.append(9)  # '\t'
        strings_buf.extend(db)
        if tb:
            strings_buf.append(9)  # '\t'
            strings_buf.extend(tb)
            total_len = min(len(pb) + 1 + len(db) + 1 + len(tb), 65535)
        else:
            total_len = min(len(pb) + 1 + len(db), 65535)
        strings_buf.append(0)  # '\0'

        is_tainted = trans_sorry[idx] or trans_axiom[idx]
        is_trans_pure = (not m["vendored"]) and (not is_tainted)
        import quality_ledger_build as _qlb
        pq_bits, pq_rec = _qlb.compute_module_pq(
            m["path"],
            sorrys=m["sorrys"],
            axioms=m["axioms"],
            guarded=bool(m["guarded"]),
            vendored=bool(m["vendored"]),
            m_scopes=m_scopes,
            m_tags=m_tags,
        )
        pq_by_mod[m["path"]] = pq_rec
        flags = (
            (1 if m["pure"] else 0)
            | (2 if m["sorrys"] else 0)
            | (4 if m["axioms"] else 0)
            | (8 if m["vendored"] else 0)
            | (16 if is_trans_pure else 0)
            | (32 if is_tainted else 0)
            | (64 if m["guarded"] else 0)
            | (128 if m["native_decide"] else 0)
            | (256 if m_tags else 0)
            | (512 if m_scopes else 0)  # FLAG_SCOPED (replaces retired FLAG_PLAIN)
            | (1024 if m["perm_gap"] else 0)
            | (2048 if m["unsafe_kw"] else 0)
            | pq_bits  # bits 12..15: FLAG_PQ_{LAW,GROUNDED,BRIDGE,TEXT} (+0 B on PPL3)
        )
        hop_nib = 15 if debt_hop[idx] < 0 else min(14, debt_hop[idx])
        if m_scopes:
            primary_grade = min(
                (sc["grade"] for sc in m_scopes),
                key=lambda g: SCOPE_CONSERVATIVE_ORDER.get(g, 99),
            )
            scope_nib = SCOPE_GRADE_TO_NIB.get(primary_grade, 0)
        else:
            scope_nib = 0
        meta_pack = (scope_nib << 4) | hop_nib

        # 32-byte naturally aligned PPL3 record
        rec = struct.pack(
            "<IHHIHHHHHHBBBBBBBB",
            rec_off,
            min(len(pb), 65535),
            min(len(db), 65535),
            m["loc"],
            min(m["decls"], 65535),
            area_to_id[m["area"]],
            min(m["theorems"], 65535),
            flags,
            min(blast_arr[idx], 65535),
            total_len,
            min(m["sorrys"], 255),
            min(m["axioms"], 255),
            min(m["imports_out"], 255),
            min(m["imports_in"], 255),
            min(m["age_days"], 255),
            min(depth_arr[idx], 255),
            min(m["commits"], 255),
            meta_pack,
        )
        assert len(rec) == 32
        records_buf.extend(rec)

        culps = culprits_by_mod.get(idx, [])
        if m["guard_count"] > 0 or m["perm_gap"] or culps:
            de: dict[str, Any] = {}
            if m["guard_count"] > 0:
                de["guards"] = m["guard_count"]
            if m["perm_gap"]:
                de["perm_gap"] = True
            if culps:
                de["culprits"] = culps
            dossiers[m["path"]] = de

    while len(area_table_buf) % 16 != 0:
        area_table_buf.append(0)
    while len(records_buf) % 16 != 0:
        records_buf.append(0)
    while len(strings_buf) % 16 != 0:
        strings_buf.append(0)
    # 16 guard zero bytes so SIMD128 v128_load at tail never overreads
    strings_buf.extend(b"\x00" * 16)

    areas_offset = 64
    records_offset = areas_offset + len(area_table_buf)
    strings_offset = records_offset + len(records_buf)

    header = struct.pack(
        "<4sIIIIIIIIIIIIIII",
        b"PPL3",
        3,
        len(modules),
        len(areas),
        total_loc,
        total_decls,
        total_sorrys,
        total_axioms,
        pure_count,
        vendored_count,
        areas_offset,
        records_offset,
        strings_offset,
        len(strings_buf),
        head_ts,
        total_theorems,
    )
    assert len(header) == 64

    bin_blob = bytes(header) + bytes(area_table_buf) + bytes(records_buf) + bytes(strings_buf)
    if len(modules) > 8192:
        raise RuntimeError(f"PPL3 module count ({len(modules)}) exceeds physproof.wasm OUT_CAP (8192)")
    if len(strings_buf) > 0xC0000:
        raise RuntimeError(f"PPL3 string pool ({len(strings_buf)} B) exceeds physproof.wasm LOWER_CAP (786432 B)")
    if len(bin_blob) > 0xE0000:
        raise RuntimeError(f"PPL3 physproof.bin ({len(bin_blob)} B) exceeds physproof.wasm BIN_CAP (917504 B)")
    bin_sha256 = hashlib.sha256(bin_blob).hexdigest()
    (out_dir / "physproof.bin").write_bytes(bin_blob)
    vendor_bin_res = extract_vendor_bin(repo, out_dir, head_ts, file_ts, file_commits, lake_packages)
    if vendor_bin_res["missing"]:
        report_vendor_held_back(vendor_bin_res["missing"])
    extract_grad_frontier(repo, out_dir, head_sha)

    # Compact GPU-ready PPLG binary DAG (16B aligned node records + 8B directed edges)
    area_members: dict[int, list[int]] = {i: [] for i in range(len(areas))}
    for idx, m in enumerate(modules):
        area_members[area_to_id[m["area"]]].append(idx)

    total_n = max(1, len(modules))
    sector_start: dict[int, float] = {}
    sector_span: dict[int, float] = {}
    cursor_ang = 0.0
    gap = 0.035
    usable_tau = max(0.5, 2.0 * math.pi - gap * len(areas))
    for aid in range(len(areas)):
        frac = len(area_members[aid]) / total_n
        span = max(0.06, usable_tau * frac)
        sector_start[aid] = cursor_ang
        sector_span[aid] = span
        cursor_ang += span + gap

    coords: list[tuple[float, float, float]] = [(0.0, 0.0, 2.5)] * len(modules)
    for aid, mems in area_members.items():
        mems_sorted = sorted(mems, key=lambda i: (-modules[i]["imports_in"], modules[i]["path"]))
        count = max(1, len(mems_sorted))
        a0 = sector_start[aid]
        sp = sector_span[aid]
        for rank, idx in enumerate(mems_sorted):
            ring_f = (rank / max(1, count - 1)) if count > 1 else 0.35
            r = 0.14 + 0.78 * (ring_f ** 0.72)
            sub = ((rank * 0.61803398875) % 1.0)
            theta = a0 + sp * (0.08 + 0.84 * sub)
            x = r * math.cos(theta)
            y = r * math.sin(theta)
            rad = min(16.0, max(2.1, 0.85 + 0.42 * (max(1, modules[idx]["loc"]) ** 0.43)))
            coords[idx] = (x, y, rad)

    # Compact GPU-ready PPLG v2 binary DAG (16B node + 8B edge + 16B-aligned v2 extension)
    # plus Engine 2B merger, lazy /dossier-<area>.json shards, and Step 2 Discovery Funnels.
    mv2_res = metadata_v2.build_metadata_v2_and_pplg(
        repo=repo,
        out_dir=out_dir,
        head_sha=head_sha,
        toolchain=toolchain,
        modules=modules,
        known=known,
        areas=areas,
        area_to_id=area_to_id,
        coords=coords,
        edges=edges,
        out_adj=out_adj,
        in_adj=in_adj,
        mod_imports=mod_imports,
        tags_by_mod=tags_by_mod,
        scopes_by_mod=scopes_by_mod,
        scope_grade_to_nib=SCOPE_GRADE_TO_NIB,
        scope_conservative_order=SCOPE_CONSERVATIVE_ORDER,
        env_raw_path=Path(args.env_manifest_raw).resolve() if args.env_manifest_raw else None,
        build_profile_path=Path(args.build_profile).resolve() if args.build_profile else None,
        dossiers_dir=Path(args.dossiers_dir).resolve() if args.dossiers_dir else None,
        citation_lock_path=Path(args.citation_lock).resolve() if args.citation_lock else None,
    )
    graph_blob_len = mv2_res["graph_bytes"]
    graph_edge_count = mv2_res["graph_edges"]

    repo_root_live = Path(__file__).resolve().parent.parent
    proofs_json_p = out_dir / "proofs.json"
    if not proofs_json_p.is_file():
        proofs_json_p = repo_root_live / "public" / "data" / "proofs.json"
    proofs_doc_t = json.loads(proofs_json_p.read_text(encoding="utf-8")) if proofs_json_p.is_file() else {}

    perm_gap_mod_list = sorted(m["path"] for m in modules if m["perm_gap"])
    tags_payload["scopes"] = scopes_list
    tags_payload["scope_counts"] = scope_counts
    tags_payload["pillars"] = build_pillar_summaries(
        tags_payload.get("tags") or [],
        scopes_list,
        proofs_doc_t.get("proofs") or [],
    )
    tags_payload["bib"] = bib_map
    tags_payload["formalization"] = formalization_full
    tags_payload["permanent_sorry_source"] = perm_sorry_source
    tags_payload["permanent_sorry_modules"] = perm_gap_mod_list
    tags_payload["dossiers"] = dossiers

    tags_json = json.dumps(tags_payload, separators=(",", ":"), ensure_ascii=False)
    with (out_dir / "tags.json").open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(tags_json)

    sys_dir_resolved = resolve_system_dir(args.system_dir)
    trust_surface = compute_trust_surface(repo, sys_dir_resolved)
    forge_cand = Path(args.forge_dir or repo_root_live.parent / "physproof-forge").resolve()
    trust_contracts = compute_trust_contracts(
        physproof_dir=repo,
        system_dir=sys_dir_resolved,
        live_dir=repo_root_live,
        forge_dir=forge_cand if forge_cand.is_dir() else None,
        trust_surface=trust_surface,
        proofs_doc=proofs_doc_t,
        stamp_trust=bool(args.stamp_trust),
    )

    meta: dict[str, Any] = {
        "schema": "ppl3",
        "repo": "mischa-thisness/PhysProof",
        "repo_url": "https://github.com/mischa-thisness/PhysProof",
        "head_sha": head_sha,
        "head_ts": head_ts,
        "head_msg": head_msg,
        "toolchain": toolchain,
        "mathlib_rev": mathlib_rev,
        "license": formalization_compact.get("license") or "CC0-1.0",
        "build_cmd": "lake exe cache get && lake build",
        "bin_bytes": len(bin_blob),
        "bin_sha256": bin_sha256[:16],
        "trust_surface": trust_surface,
        "trust_contracts": trust_contracts,
        "stats": {
            "total_modules": len(modules),
            "project_modules": proj_count,
            "vendored_modules": vendored_count,
            "audited_vendored_modules": (
                sum(
                    1
                    for p in (repo / "vendor").rglob("*.lean")
                    if ".lake" not in p.parts
                )
                if (repo / "vendor").is_dir()
                else vendored_count
            ),
            "areas": len(areas),
            "total_loc": total_loc,
            "total_decls": total_decls,
            "total_theorems": total_theorems,
            # Without the vendored modules, as the journal counts and as `project_modules` does.
            "project_loc": sum(m["loc"] for m in modules if not m["vendored"]),
            "project_decls": sum(m["decls"] for m in modules if not m["vendored"]),
            "project_theorems": sum(m["theorems"] for m in modules if not m["vendored"]),
            "total_sorrys": total_sorrys,
            "total_custom_axioms": total_axioms,
            "pure_project_modules": pure_count,
            "pure_pct": round(100.0 * pure_count / max(1, proj_count), 2),
            "trans_pure_modules": trans_pure_count,
            "trans_pure_pct": round(100.0 * trans_pure_count / max(1, proj_count), 2),
            "tainted_modules": tainted_count,
            "guarded_modules": guarded_count,
            "native_decide_modules": nd_count,
            "pillar_tags": len(tags_payload["tags"]),
            "pillar_modules": pillar_mod_count,
            "scoped_modules": scoped_mod_count,
            "scope_headlines": len(scopes_list),
            "perm_gap_modules": perm_gap_mod_count,
            "perm_gap_source": perm_sorry_source,
            "documented_project_modules": documented_proj_count,
            "bib_entries": len(bib_map),
            "max_depth": max_depth,
            "max_blast": max_blast,
            "top_blast_module": top_blast_mod,
        },
        "scope_counts": scope_counts,
        "formalization": formalization_compact,
        "areas": [{"id": i, "name": a, "count": area_counts[a]} for i, a in enumerate(areas)],
    }
    with (out_dir / "meta.json").open("w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(meta, separators=(",", ":"), ensure_ascii=False))

    # Emit content-addressed `in-toto v1.2` / `SLSA v1.2` `epistemic_manifest.json` (CNL-20261220-3702 PR-0.2)
    from datetime import datetime as _dt, timezone as _tz

    def _file_sha256(p: Path | None) -> str:
        if not p or not p.is_file():
            return ""
        return hashlib.sha256(p.read_bytes()).hexdigest()

    # A release build vouches for the two data files in the repository, a sync for the ones the site serves.
    data_home = "physproof-live:public/data/"
    proofs_list = proofs_doc_t.get("proofs") or []
    if args.live_proofs:
        data_home = "physproof.thisness.us:"
        proofs_json_p = Path(args.live_proofs)
        proofs_list = json.loads(proofs_json_p.read_text(encoding="utf-8"))["proofs"]

    subjects: list[dict[str, Any]] = []
    for label, spath in (
        ("physproof:TRUST.md", repo / "TRUST.md"),
        ("physproof:formalization.yaml", repo / "formalization.yaml"),
        ("physproof-system:TRUST.md", (sys_dir_resolved / "TRUST.md") if sys_dir_resolved else None),
        ("physproof-forge:TRUST.md", (forge_cand / "TRUST.md") if forge_cand.is_dir() else None),
        ("physproof-live:TRUST.md", repo_root_live / "TRUST.md"),
        (f"{data_home}proofs.json", proofs_json_p),
        ("physproof-live:public/kernel.wasm", repo_root_live / "public" / "kernel.wasm"),
        ("physproof-live:public/noetheron.wasm", repo_root_live / "public" / "noetheron.wasm"),
        (f"{data_home}meta.json", out_dir / "meta.json"),
    ):
        digest = _file_sha256(spath)
        if digest:
            subjects.append({"name": label, "digest": {"sha256": digest}})

    sys_prefixes_m = ("leanos_", "soc_", "system_", "cmos0_", "stage0_")
    sys_cnt_m = sum(1 for p in proofs_list if str(p.get("key", "")).startswith(sys_prefixes_m))
    pp_cnt_m = len(proofs_list) - sys_cnt_m
    zero_ax_cnt_m = sum(1 for p in proofs_list if p.get("zero_axioms") is True)

    existing_manifest_p = out_dir / "epistemic_manifest.json"
    baseline_manifest_p = existing_manifest_p if existing_manifest_p.is_file() else (repo_root_live / "public" / "data" / "epistemic_manifest.json")
    existing_co_anchors: dict[str, Any] = {"mm0_c": [], "cakeml": [], "carcara": [], "ethos": []}
    existing_jl: dict[str, Any] = {"claims": [], "defeaters": []}
    prev_arena: dict[str, Any] = {}
    prev_extra_ep: dict[str, Any] = {}
    prev_extra_pred: dict[str, Any] = {}
    if baseline_manifest_p.is_file():
        try:
            prev_m = json.loads(baseline_manifest_p.read_text(encoding="utf-8"))
            prev_pred = prev_m.get("predicate") or {}
            prev_ep = prev_pred.get("epistemic") or {}
            if isinstance(prev_ep.get("co_anchors"), dict):
                existing_co_anchors = prev_ep["co_anchors"]
            if isinstance(prev_ep.get("justification_logic"), dict):
                existing_jl = prev_ep["justification_logic"]
            if isinstance(prev_ep.get("arena_quorum"), dict):
                prev_arena = prev_ep["arena_quorum"]
            for ek, ev in prev_ep.items():
                if ek not in ("schema", "closures", "security_advisories", "arena_quorum", "co_anchors", "justification_logic", "trust_contracts_summary"):
                    prev_extra_ep[ek] = ev
            for pk, pv in prev_pred.items():
                if pk not in ("buildDefinition", "runDetails", "epistemic"):
                    prev_extra_pred[pk] = pv
        except (ValueError, AttributeError) as err:
            # Parts of the manifest exist nowhere else, so a new one must not be written over a damaged one.
            raise SystemExit(f"{baseline_manifest_p} can't be read, and parts of it are carried over: {err}. Restore it first.") from None

    proof_checks_p = Path(args.proof_checks) if args.proof_checks else repo_root_live / "public" / "data" / "proof-checks.json"
    arena_data = {
        key: {k: v for k, v in prev_arena.get(key, {}).items() if k in ("version", "preflight_guards", "checker")} | counts
        for key, counts in checker_results(proof_checks_p, proofs_list, _file_sha256(repo_root_live / "public" / "kernel.wasm")).items()
    }

    epistemic_manifest: dict[str, Any] = {
        "_type": "https://in-toto.io/Statement/v1",
        "subject": subjects,
        "predicateType": "https://slsa.dev/provenance/v1",
        "predicate": {
            "buildDefinition": {
                "buildType": "https://physproof.thisness.us/epistemic-manifest/v1",
                "externalParameters": {
                    "council_authority": "CNL-20261220-3702",
                    "toolchain": toolchain,
                    "mathlib_rev": mathlib_rev,
                    "physproof_sha": head_sha,
                    "system_sha": _git_head_sha(sys_dir_resolved),
                    "forge_sha": _git_head_sha(forge_cand if forge_cand.is_dir() else None),
                    "live_sha": _git_head_sha(repo_root_live),
                },
                "resolvedDependencies": [
                    {"uri": f"pkg:physproof/{s['name']}", "digest": s["digest"]} for s in subjects
                ],
            },
            "runDetails": {
                "builder": {"id": "https://physproof.thisness.us/scripts/extract_physproof/v1"},
                "metadata": {
                    "invocationId": f"epistemic-{head_sha[:12]}",
                    "finishedOn": _dt.fromtimestamp(head_ts, tz=_tz.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                },
            },
            "epistemic": {
                "schema": "physproof-epistemic-manifest/v1",
                "closures": {
                    "total": len(proofs_list),
                    "physproof": pp_cnt_m,
                    "system": sys_cnt_m,
                    "zero_axioms": zero_ax_cnt_m,
                    "proofs_json_sha256": _file_sha256(proofs_json_p),
                    "checked_versions": "physproof-live:public/data/proof-checks.json",
                },
                "security_advisories": [
                    {"id": "lean4#17202", "status": "mitigated_preflight", "summary": "Universe-polymorphic Bool/Bool.true and prelude headers blocked across kernel.wasm, ndjson_pin.py, and check_lean_hygiene.py"},
                    {"id": "nanoda_lib#94", "status": "mitigated_preflight", "summary": "Structural Name segment escaping + canonical 3-axiom AST verification across kernel.wasm, ndjson_pin.py, and ndjson_signature_gate.py"},
                    {"id": "nanoda_lib#95", "status": "mitigated_preflight", "summary": "Constructor return type imax 0 u / non-parameter level mismatch rejected pre-parse in kernel.wasm and ndjson_pin.py"},
                    {"id": "nanoda_lib#96", "status": "mitigated_preflight", "summary": "Single-kind NDJSON record enforcement (matched_kinds == 1, exact top-level keys, cross-kind duplicate rejection) across kernel.wasm, ndjson_pin.py, and ndjson_signature_gate.py"},
                    {"id": "nanoda_lib#100", "status": "mitigated_preflight", "summary": "Inductive-inductive mutual block references rejected pre-parse in kernel.wasm and ndjson_pin.py"},
                    {"id": "nanoda_lib#101", "status": "mitigated_preflight", "summary": "Self-nested inductive non-termination blocked pre-parse in kernel.wasm and ndjson_pin.py"},
                    {"id": "nanoda_lib#102", "status": "mitigated_preflight", "summary": "Indexed 1-constructor / out-of-bounds Expr::Proj returns ok:false JSON pre-parse in kernel.wasm (zero Wasm abort) and raises ValueError in ndjson_pin.py"},
                ],
                "arena_quorum": arena_data,
                "co_anchors": existing_co_anchors,
                "justification_logic": existing_jl,
                **prev_extra_ep,
                "trust_contracts_summary": {
                    rk: {
                        "schema": rv.get("schema", ""),
                        "trust_md_sha256": rv.get("trust_md_sha256", ""),
                        "ratchets_count": len(rv.get("ratchets") or []),
                        "contract_pins": rv.get("contract_pins") or {},
                    }
                    for rk, rv in (trust_contracts.get("repos") or {}).items()
                },
            },
            **prev_extra_pred,
        },
    }
    manifest_json = json.dumps(epistemic_manifest, indent=2, ensure_ascii=False) + "\n"
    existing_manifest_p.write_text(manifest_json, encoding="utf-8", newline="\n")

    if args.export_rocrate:
        rocrate_doc = {
            "@context": "https://w3id.org/ro/crate/1.2/context",
            "@graph": [
                {
                    "@id": "ro-crate-metadata.json",
                    "@type": "CreativeWork",
                    "about": {"@id": "./"},
                    "conformsTo": {"@id": "https://w3id.org/ro/crate/1.2"},
                },
                {
                    "@id": "./",
                    "@type": "Dataset",
                    "name": "PhysProof Prover-Independent Epistemic Manifest",
                    "description": "Mechanically generated RO-Crate export of PhysProof 4-repo TRUST contracts, Lean 4 / nanoda_lib / con-ron / con-leche closure quorum, and Autophysis epistemology manifest (CNL-20261220-3702).",
                    "license": "https://creativecommons.org/publicdomain/zero/1.0/",
                    "datePublished": _dt.fromtimestamp(head_ts, tz=_tz.utc).strftime("%Y-%m-%d"),
                    "creator": {"@id": "https://orcid.org/0009-0007-6862-8864"},
                    "sameAs": [
                        "https://zenodo.org/communities/physproof/",
                        "https://doi.org/10.5281/zenodo.25855823",
                        "https://doi.org/10.5281/zenodo.25855609",
                        "https://doi.org/10.5281/zenodo.25855667",
                        "https://doi.org/10.5281/zenodo.25628749",
                        "https://doi.org/10.5281/zenodo.25858984",
                        "https://doi.org/10.5281/zenodo.25883744",
                        "https://doi.org/10.5281/zenodo.25858954",
                    ],
                    "hasPart": [{"@id": f"urn:sha256:{s['digest']['sha256']}"} for s in subjects],
                },
                {
                    "@id": "https://orcid.org/0009-0007-6862-8864",
                    "@type": "Person",
                    "name": "Mischa",
                    "identifier": "https://orcid.org/0009-0007-6862-8864",
                    "url": "https://github.com/mischa-thisness",
                },
                *[
                    {
                        "@id": f"urn:sha256:{s['digest']['sha256']}",
                        "@type": "File",
                        "name": s["name"],
                        "sha256": s["digest"]["sha256"],
                    }
                    for s in subjects
                ],
            ],
        }
        rc_path = Path(args.export_rocrate)
        rc_path.parent.mkdir(parents=True, exist_ok=True)
        rc_path.write_text(json.dumps(rocrate_doc, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")

    # Compile Epistemic Chronicle (`chronicle.json`) & Longitudinal History (`history.json`)
    repo_root = Path(__file__).resolve().parent.parent
    chron_src = Path(args.chronicle_src).resolve() if args.chronicle_src else (repo_root / "chronicle" / "milestones.json")
    chron_res: dict[str, Any] | None = None
    if chron_src.is_file():
        import chronicle_build as _cb

        def _load_first_json(*cands: Path | None) -> dict[str, Any]:
            for c in cands:
                if c and c.is_file():
                    return json.loads(c.read_text(encoding="utf-8"))
            return {}

        default_data_dir = repo_root / "public" / "data"
        env_doc_c = _load_first_json(out_dir / "env-manifest.json", default_data_dir / "env-manifest.json")
        soc_doc_c = _load_first_json(out_dir / "soc.json", default_data_dir / "soc.json")
        proofs_doc_c = _load_first_json(out_dir / "proofs.json", default_data_dir / "proofs.json")
        lock_doc_c = _load_first_json(
            Path(args.citation_lock).resolve() if args.citation_lock else None,
            repo / "citation_lock.json",
            out_dir / "citation-lock.json",
            default_data_dir / "citation-lock.json",
        )
        ddir_c = Path(args.dossiers_dir).resolve() if args.dossiers_dir else (repo_root / "dossiers")
        exist_hist = Path(args.existing_history).resolve() if args.existing_history else None
        chron_res = _cb.build_chronicle_and_history(
            chronicle_src_path=chron_src,
            out_dir=out_dir,
            head_sha=head_sha,
            head_ts=head_ts,
            toolchain=toolchain,
            env_doc=env_doc_c,
            soc_doc=soc_doc_c,
            tags_doc=tags_payload,
            proofs_doc=proofs_doc_c,
            lock_doc=lock_doc_c,
            meta_doc=meta,
            dossiers_dir=ddir_c,
            existing_history_path=exist_hist,
            system_sha=str(soc_doc_c.get("head_sha") or "") or None,
        )
        import quality_ledger_build as _qlb_out
        _qlb_out.build_quality_ledger_and_verify_sigs(
            out_dir=out_dir,
            head_sha=head_sha,
            modules=modules,
            pq_by_mod=pq_by_mod,
            scopes_list=scopes_list,
            tags_by_mod=tags_by_mod,
            env_doc=env_doc_c,
            proofs_doc=proofs_doc_c,
        )

    if args.write_unicode_list:
        u_path = Path(args.write_unicode_list)
        u_path.parent.mkdir(parents=True, exist_ok=True)
        bmp = sorted(ord(ch) for ch in non_ascii if ord(ch) <= 0xFFFF)
        smp = sorted(ord(ch) for ch in non_ascii if ord(ch) > 0xFFFF)
        with u_path.open("w", encoding="utf-8", newline="\n") as fh:
            fh.write(
                json.dumps(
                    {
                        "unique_total": len(non_ascii),
                        "bmp": [f"U+{cp:04X}" for cp in bmp],
                        "smp": [f"U+{cp:04X}" for cp in smp],
                    },
                    indent=2,
                )
            )

    if args.write_funnels:
        fp = Path(args.write_funnels)
        fp.parent.mkdir(parents=True, exist_ok=True)
        fp.write_text(json.dumps(mv2_res["funnels"], indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")

    dt = time.perf_counter() - t0
    print(
        f"Extracted {len(modules)} modules ({total_loc:,} LOC, {total_theorems:,}/{total_decls:,} thms/decls, "
        f"{pure_count}/{proj_count} local pure, {trans_pure_count}/{proj_count} trans-pure [{meta['stats']['trans_pure_pct']}%]) -> "
        f"physproof.bin PPL3 ({len(bin_blob):,} B, sha256:{bin_sha256[:12]}), "
        + ("" if vendor_bin_res["missing"] else f"vendor.bin PPL3 ({vendor_bin_res['count']:,} mods, {vendor_bin_res['bytes']:,} B), ")
        + f"graph.bin PPLG v3 ({graph_blob_len:,} B, {graph_edge_count:,} edges), "
        f"tags.json ({len(tags_json):,} B, {tags_payload['count']} PP-XXXX tags, {len(scopes_list)} scopes, "
        f"{len(bib_map)} bib, {perm_gap_mod_count} perm_gaps via {perm_sorry_source}), "
        f"dossiers ({mv2_res['shard_count']} shards, {mv2_res['deep_dossier_count']} deep, "
        f"{mv2_res['e3_verified_count']} E3, {mv2_res['b3_verified_count']} B3)"
        + (
            f", chronicle ({chron_res['chronicle_bytes']:,} B, {chron_res['milestone_count']} milestones, "
            f"{chron_res['dual_b3_e3_count']} dual B3+E3), history ({chron_res['history_bytes']:,} B, {chron_res['history_points']} pts)"
            if chron_res
            else ""
        )
        + f" in {dt:.2f}s"
    )
    if args.print_funnels:
        print()
        print(metadata_v2.format_funnels_report(mv2_res["funnels"]))


if __name__ == "__main__":
    main()
