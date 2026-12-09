#!/usr/bin/env python3
"""Fast nesting-aware Lean 4 hygiene gate for mischa-thisness/PhysProof.

Enforces the post-cleanup pure-Lean repository contract across `PhysProof.lean`
and `PhysProof/**/*.lean` (leaving `vendor/lean-quantuminfo/` untouched):
  1. Zero legacy v1 CMS blocks (@dashboard, PLAIN, NARRATIVE, REFERENCES,
     @experiment, TRUST, MOVED) and zero inline `<svg>`.
  2. Exactly one crisp single-line `/-! ... -/` module docstring per project `.lean` file.
  3. Zero non-`#guard_msgs` / non-`@[env_linter]` `/-- ... -/` docstrings
     (with an explicit allowlist for metaprogramming test fixtures).
  4. Zero stray bare `#check` / `#print axioms` outside `#guard_msgs ... in`
     and explicit allowlisted test files.
  5. Zero redundant `set_option autoImplicit false` / `relaxedAutoImplicit false`.
  6. Zero dead `PhysProof-early` paths (`META/`, `docs/`, `Papers/`, `scripts/`,
     `.sorry-db`, `.refuted-axioms.json`, broken Clay Math `yang-mills-the-maths-gap/`).
  7. Zero contradictory in-house Apache-2.0 headers outside `LICENSES/third-party-manifest.json`.
  8. Zero PII, local home paths, personal emails, tokens, or private keys.
  9. Zero unpinned compiler/kernel escape hatches (`implemented_by`, `csimp`,
     `@[extern]`, Lean `unsafe` declarations/modifiers, `debug.skipKernelTC`,
     `trustedArith`, and per-file pinned `native_decide` ratchet).
 10. Automated `TRUST.md` vs `HeadlineScopeLedger.lean` headline count & grade parity.
 11. Bidirectional `LICENSES/third-party-manifest.json` integrity (`protected_files`
     and `vendored_trees` file counts, disk existence, and license files).
 12. Optional `--vendor-audit` pass across `vendor/**/*.lean` enforcing zero
     escape hatches (incl. zero `native_decide`), zero PII/secrets, mandatory
     `vendored_trees` registration, and strict Apache-2.0 sub-license purity.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any

CMS_OPEN_RE = re.compile(
    r"^\s*(?:@dashboard|PLAIN|NARRATIVE|REFERENCES|@experiment|TRUST|MOVED)\b"
)
SVG_RE = re.compile(r"<svg\b", re.IGNORECASE)
REDUNDANT_OPT_RE = re.compile(
    r"^\s*set_option\s+(?:autoImplicit|relaxedAutoImplicit)\s+false\b",
    re.MULTILINE,
)
STRAY_CHECK_RE = re.compile(r"^\s*(?:#check\b|#print\s+axioms\b)", re.MULTILINE)
APACHE_HEADER_RE = re.compile(r"Apache[- ]2\.0|Apache License", re.IGNORECASE)

DEAD_PATH_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("META/", re.compile(r"(?<![A-Za-z0-9_/:.-])META/[A-Za-z0-9_.-]+")),
    ("docs/", re.compile(r"(?<![A-Za-z0-9_/:.-])docs/[A-Za-z0-9_.-]+")),
    ("Papers/", re.compile(r"(?<![A-Za-z0-9_/:.-])Papers/[A-Za-z0-9_.-]+")),
    ("scripts/", re.compile(r"(?<![A-Za-z0-9_/:.-])scripts/[A-Za-z0-9_.-]+")),
    (".sorry-db", re.compile(r"\.sorry-db\b")),
    (".refuted-axioms.json", re.compile(r"\.refuted-axioms\.json\b")),
    ("broken Clay URL", re.compile(r"yang-mills-the-maths-gap/", re.IGNORECASE)),
]

PII_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Windows home path", re.compile(r"[A-Za-z]:\\Users\\[^\\\s\"']+", re.IGNORECASE)),
    ("macOS home path", re.compile(r"/Users/[A-Za-z0-9._-]+/")),
    ("Linux home path", re.compile(r"/home/[A-Za-z0-9._-]+/")),
    ("Local file URI", re.compile(r"file:///(?:[A-Za-z]:/|Users/|home/)", re.IGNORECASE)),
    (
        "Personal email",
        re.compile(
            r"\b[A-Za-z0-9._%+-]+@(?:gmail|googlemail|icloud|proton|protonmail|fastmail|yahoo|outlook|hotmail)\.[A-Za-z]{2,}\b",
            re.IGNORECASE,
        ),
    ),
    ("Tailscale FQDN", re.compile(r"\b[A-Za-z0-9-]+\.[A-Za-z0-9-]+\.ts\.net\b", re.IGNORECASE)),
    (
        "Private/CGNAT IPv4",
        re.compile(
            r"\b(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|192\.168|172\.(?:1[6-9]|2\d|3[01])|10\.\d{1,3})\.\d{1,3}\.\d{1,3}\b"
        ),
    ),
    (
        "Secret token",
        re.compile(
            r"\b(?:ghp_|gho_|github_pat_|cfut_|op_service_account_?|crsr_|whsec_|sk-[A-Za-z0-9]|ya29\.|xox[bpoas]-|AIzaSy)[A-Za-z0-9_.-]{10,}"
            r"|\bAKIA[0-9A-Z]{16}\b"
        ),
    ),
    ("Private key", re.compile(r"-----BEGIN (?:RSA |OPENSSH |EC |ED25519 |PGP )?PRIVATE KEY-----")),
]

# Explicit narrow allowlists (POSIX relative paths from PhysProof root)
DOCSTRING_TEST_FIXTURE_ALLOWLIST: set[str] = set()
CHECK_ALLOWLIST: set[str] = set()

# Exact TCB files permitted to call `modifyEnv` / `run_elab` / `run_cmd` / `initialize` / `IO.*`
MODIFY_ENV_TCB_ALLOWLIST: set[str] = {
    "PhysProof/Util/ProbePremises.lean",
    "PhysProof/Util/PhysTagAttribute.lean",
    "PhysProof/Util/HeadlineScope.lean",
}
META_IO_TCB_ALLOWLIST: set[str] = {
    "PhysProof/Linter.lean",
    "PhysProof/Axioms/MathLibDebt.lean",
    "PhysProof/Axioms/LiveAxiomInventory.lean",
    "PhysProof/Util/ProbePremises.lean",
    "PhysProof/Util/PhysTagAttribute.lean",
    "PhysProof/Util/HeadlineScope.lean",
    "PhysProof/Util/FormalizationManifest.lean",
    "PhysProof/Util/AxiomCarriers.lean",
    "PhysProof/Util/AssertNativeCount.lean",
    "PhysProof/Util/AssertNotAxiom.lean",
    "PhysProof/Util/AssertNotVacuous.lean",
    "PhysProof/Util/AssertPureKernel.lean",
    "PhysProof/Util/ProbeDegenerate.lean",
    "PhysProof/Util/SorryCarriers.lean",
    "PhysProof/Validation/RootGates.lean",
    "PhysProof/Validation/PermanentSorryRegistry.lean",
    "PhysProof/Foundations/InformationTheory/CompassionateDecisionAudit.lean",
    "PhysProof/Foundations/Metatheory/PisoAuditCli.lean",
}

# Exact per-file ceiling for `native_decide` tactic invocations (ratchets down only).
NATIVE_DECIDE_PINNED_COUNTS: dict[str, int] = {
    "PhysProof/Foundations/ItFromBit/GapCorrectnessComputation.lean": 2,
    "PhysProof/Foundations/ItFromBit/GapCorrectnessFrames.lean": 5,
    "PhysProof/Foundations/ItFromBit/GapCorrectnessStructureNative.lean": 7,
    "PhysProof/Foundations/ItFromBit/GapCorrectnessStructurePhase6.lean": 1,
    "PhysProof/Foundations/ItFromBit/GapCorrectnessStructurePhases14.lean": 1,
    "PhysProof/Foundations/ItFromBit/GapCorrectnessStructureScanBody.lean": 8,
}

# Narrowly scoped Aesop attribute matcher: ONLY masks the `unsafe` keyword inside
# valid `@[aesop ...]`, `attribute [aesop ...]`, or `add_aesop_rules ...` clauses
# (never `[^\n]*`, preventing `add_aesop_rules unsafe ; unsafe def evil` bypasses).
AESOP_ATTR_RE = re.compile(
    r"(?:@\[|\battribute\s*\[)\s*aesop\b(?:[^\[\]\n;]|\[[^\[\]\n;]*\])*\]"
    r"|\badd_aesop_rules\b(?:\s*\([^)\n;]*\)|\s+(?:safe|unsafe|norm|\d+%?|apply|forward|constructors|cases|tactic|simp|destruct|unfold|erule))+"
)
NATIVE_DECIDE_RE = re.compile(r"(?<![`.])\bnative_decide\b")
ZERO_ESCAPE_HATCH_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("implemented_by", re.compile(r"(?<![`.])\bimplemented_by\b")),
    ("csimp", re.compile(r"(?<![`.])\bcsimp\b")),
    ("@[extern]", re.compile(r"(?:@\[[^\]]*\bextern\b|\battribute\s*\[[^\]]*\bextern\b)")),
    ("debug.skipKernelTC", re.compile(r"(?<![`.])\b(?:debug\.)?skipKernelTC\b")),
    ("trustedArith", re.compile(r"(?<![`.])\btrustedArith\b")),
    ("unsafe", re.compile(r"(?<![`.])\bunsafe\b")),
    (
        "ofReduceBool/ofReduceNat/trustCompiler",
        re.compile(r"(?<![`.])\b(?:_root_\.)?(?:Lean\.)?(?:ofReduceBool|ofReduceNat|trustCompiler)\b"),
    ),
    ("bv_decide", re.compile(r"(?<![`.])\bbv_decide\b")),
    ("addDeclCore", re.compile(r"(?<![`.])\b(?:_root_\.)?(?:Lean\.)?(?:Environment\.)?addDeclCore\b")),
    ("doCheck := false", re.compile(r"\bdoCheck\s*:=\s*false\b")),
    ("setEnv", re.compile(r"(?<![`.])\b(?:_root_\.)?(?:Lean\.)?setEnv\b")),
    ("modifyEnv", re.compile(r"(?<![`.])\b(?:_root_\.)?(?:Lean\.)?modifyEnv\b")),
    ("sorryAx", re.compile(r"(?<![`.])\b(?:_root_\.)?sorryAx\b")),
]
NON_TCB_META_IO_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("run_elab", re.compile(r"(?<![`.])\brun_elab\b")),
    ("run_cmd", re.compile(r"(?<![`.])\brun_cmd\b")),
    ("initialize", re.compile(r"(?<![`.])\binitialize\b")),
    ("IO.", re.compile(r"(?<![`.])\bIO\.[A-Za-z_]")),
]
LAKEFILE_FORBIDDEN_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("skipKernelTC", re.compile(r"\b(?:debug\.)?skipKernelTC\b")),
    ("trustedArith", re.compile(r"\btrustedArith\b")),
    ("implemented_by", re.compile(r"\bimplemented_by\b")),
    ("csimp", re.compile(r"\bcsimp\b")),
    ("unsafe", re.compile(r"\bunsafe\b")),
    ("extern", re.compile(r"@\[[^\]]*\bextern\b|\battribute\s*\[[^\]]*\bextern\b")),
    ("ofReduceBool/trustCompiler", re.compile(r"\b(?:Lean\.)?(?:ofReduceBool|ofReduceNat|trustCompiler)\b")),
    ("addDeclCore", re.compile(r"\baddDeclCore\b")),
    ("doCheck := false", re.compile(r"\bdoCheck\s*:=\s*false\b")),
    ("--trust flag", re.compile(r"--trust(?:=|\s+)[1-9]")),
]

# Paths quarantined from autonomous RSI edits (`CNL-20261208-15A8` Gate 0 P0-B + `CNL-20261208-2E61` G0-Sec).
IMMUTABLE_EXACT_PATHS: set[str] = {
    "PhysProof/Linter.lean",
    "PhysProof/Axioms/LiveAxiomInventory.lean",
    "PhysProof/Targets/TheoryCerts/Contract.lean",
    "TRUST.md",
    "README.md",
    "LICENSE",
    "NOTICE.md",
    "LICENSES/third-party-manifest.json",
    "formalization.yaml",
    "lean-toolchain",
    "lakefile.toml",
    "lakefile.lean",
    "lake-manifest.json",
    "PhysProof/Foundations/Awareness/Sun.lean",
    "PhysProof/Foundations/Cognition/AwarenessBridge.lean",
    "PhysProof/Foundations/InformationThermodynamics/GaiaSimulation.lean",
    "PhysProof/Foundations/Metatheory/ChiangTest.lean",
    "PhysProof/Foundations/Metatheory/CompressionIntelligence.lean",
    "PhysProof/Foundations/Metatheory/GlobalWorkspace.lean",
    "PhysProof/Foundations/Metatheory/HonestGaps.lean",
    "PhysProof/Foundations/Metatheory/LanguageOfThought.lean",
    "PhysProof/Foundations/Metatheory/PvsNPCompiled.lean",
    "PhysProof/Foundations/Metatheory/SheafOfSorries.lean",
    "PhysProof/Foundations/Metatheory/TaoICM.lean",
    "PhysProof/Foundations/Metatheory/TegmarkIPAM.lean",
}
IMMUTABLE_PREFIXES: tuple[str, ...] = (
    "PhysProof/Validation/",
    "PhysProof/Util/",
    "LICENSES/",
    "vendor/",
    ".github/",
)
GAP_CORRECTNESS_RE = re.compile(r"^PhysProof/Foundations/ItFromBit/GapCorrectness[^/]*\.lean$")


def is_immutable_path(rel: str) -> bool:
    norm = rel.replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    norm = norm.lstrip("/")
    if norm in IMMUTABLE_EXACT_PATHS:
        return True
    if any(norm.startswith(pref) for pref in IMMUTABLE_PREFIXES):
        return True
    if GAP_CORRECTNESS_RE.match(norm):
        return True
    if norm.startswith("lakefile."):
        return True
    return False


def mask_aesop_unsafe(code_only: str) -> str:
    """Replace ONLY `unsafe` priority keywords inside valid Aesop rules/attributes."""
    return AESOP_ATTR_RE.sub(
        lambda m: re.sub(r"\bunsafe\b", "      ", m.group(0)),
        code_only,
    )

URL_SPAN_RE = re.compile(r"https?://[^\s)\"'<>]+")

APACHE_FORBIDDEN_SUBLICENSE_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("MIT sublicense", re.compile(r"\bMIT License\b|Permission is hereby granted,\s*free of charge", re.IGNORECASE)),
    ("GPL/AGPL copyleft", re.compile(r"\b(?:A?GPL|GNU General Public License|GNU Affero)\b", re.IGNORECASE)),
    ("NonCommercial license", re.compile(r"\bCC[- ]BY[- ]NC\b|\bNonCommercial\b", re.IGNORECASE)),
]

TRUST_HEADLINE_RE = re.compile(
    r"\*\*Headline Scope Grades\*\*[^\n]*\*\*(\d+)\*\*\s+pillar headlines\s*\("
    r"`whole=(\d+)`,\s*`clauses=(\d+)`,\s*`conditional_on=(\d+)`,\s*`toy_model=(\d+)`\)"
)
README_HEADLINE_RE = re.compile(
    r"Complete\s+(\d+)-Headline\s+Graded\s+Scope\s+Ledger\s*\([^\n]*?:\s*"
    r"(\d+)\s+<code>whole</code>\s*·\s*(\d+)\s+<code>clauses</code>\s*·\s*"
    r"(\d+)\s+<code>conditional_on</code>\s*·\s*(\d+)\s+<code>toy_model</code>\)"
)


@dataclass
class BlockComment:
    kind: str  # "plain" | "moddoc" | "decldoc"
    start_idx: int
    end_idx: int
    start_line: int
    end_line: int
    depth: int
    body: str


def lex_lean(src: str) -> tuple[list[BlockComment], str]:
    """Nesting-aware Lean 4 lexer returning all block comments (incl. nested) and code-only view."""
    n = len(src)
    i = 0
    line = 1
    code_chars: list[str] = []
    blocks: list[BlockComment] = []
    # Stack of open block comments: (kind, start_idx, body_start_idx, start_line, depth)
    stack: list[tuple[str, int, int, int, int]] = []

    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if stack:
            if ch == "/" and nxt == "-":
                third = src[i + 2] if i + 2 < n else ""
                if third == "!":
                    kind = "moddoc"
                    bstart = i + 3
                    adv = 3
                elif third == "-" and (i + 3 >= n or src[i + 3] != "/"):
                    kind = "decldoc"
                    bstart = i + 3
                    adv = 3
                else:
                    kind = "plain"
                    bstart = i + 2
                    adv = 2
                stack.append((kind, i, bstart, line, len(stack) + 1))
                code_chars.append(" " * adv)
                i += adv
            elif ch == "-" and nxt == "/":
                kind, s_idx, b_start, s_line, dep = stack.pop()
                blocks.append(
                    BlockComment(
                        kind=kind,
                        start_idx=s_idx,
                        end_idx=i + 2,
                        start_line=s_line,
                        end_line=line,
                        depth=dep,
                        body=src[b_start:i],
                    )
                )
                code_chars.append("  ")
                i += 2
            else:
                if ch == "\n":
                    line += 1
                    code_chars.append("\n")
                else:
                    code_chars.append(" ")
                i += 1
            continue

        # Outside block comments
        if ch == "/" and nxt == "-":
            third = src[i + 2] if i + 2 < n else ""
            if third == "!":
                kind = "moddoc"
                bstart = i + 3
                adv = 3
            elif third == "-" and (i + 3 >= n or src[i + 3] != "/"):
                kind = "decldoc"
                bstart = i + 3
                adv = 3
            else:
                kind = "plain"
                bstart = i + 2
                adv = 2
            stack.append((kind, i, bstart, line, 1))
            code_chars.append(" " * adv)
            i += adv
        elif ch == "-" and nxt == "-":
            while i < n and src[i] != "\n":
                code_chars.append(" ")
                i += 1
        elif ch == '"':
            code_chars.append('"')
            i += 1
            while i < n:
                c2 = src[i]
                if c2 == "\\" and i + 1 < n:
                    if src[i + 1] == "\n":
                        line += 1
                        code_chars.append(" \n")
                    else:
                        code_chars.append("  ")
                    i += 2
                elif c2 == '"':
                    code_chars.append('"')
                    i += 1
                    break
                else:
                    if c2 == "\n":
                        line += 1
                        code_chars.append("\n")
                    else:
                        code_chars.append(" ")
                    i += 1
        elif ch == "«":
            code_chars.append(ch)
            i += 1
            while i < n and src[i] != "»":
                if src[i] == "\n":
                    line += 1
                code_chars.append(src[i])
                i += 1
            if i < n:
                code_chars.append(src[i])
                i += 1
        else:
            if ch == "\n":
                line += 1
            code_chars.append(ch)
            i += 1

    return blocks, "".join(code_chars)


def load_protected_apache_files(repo: Path) -> set[str]:
    """Load exact allowlisted third-party Apache-2.0 files from `LICENSES/third-party-manifest.json`."""
    protected: set[str] = set()
    manifest_path = repo / "LICENSES" / "third-party-manifest.json"
    if manifest_path.is_file():
        try:
            doc = json.loads(manifest_path.read_text(encoding="utf-8"))
            items = []
            if isinstance(doc, list):
                items = doc
            elif isinstance(doc, dict):
                items = doc.get("protected_files") or doc.get("files") or doc.get("entries") or []
            for item in items:
                if isinstance(item, str):
                    protected.add(item.replace("\\", "/"))
                elif isinstance(item, dict):
                    p = item.get("path") or item.get("file")
                    if isinstance(p, str):
                        protected.add(p.replace("\\", "/"))
        except Exception:
            pass
    if not protected:
        notice_path = repo / "NOTICE.md"
        if notice_path.is_file():
            nt = notice_path.read_text(encoding="utf-8", errors="replace")
            for m in re.finditer(r"PhysProof/[A-Za-z0-9_./-]+\.lean", nt):
                protected.add(m.group(0))
    return protected


def _is_guarded_or_env_linter_docstring(code_only: str, end_idx: int) -> bool:
    """Return True if `/-- ... -/` immediately precedes `#guard_msgs` or `@[env_linter]`."""
    tail = code_only[end_idx : end_idx + 240].lstrip()
    if tail.startswith("#guard_msgs"):
        return True
    if re.match(r"^@\[[^\]]*\benv_linter\b", tail):
        return True
    return False


def _is_guarded_check(code_only: str, match_start: int) -> bool:
    """Return True if `#check` / `#print axioms` is guarded by `#guard_msgs ... in`."""
    prefix = code_only[max(0, match_start - 180) : match_start]
    # Look at the immediately preceding non-empty code tokens
    if re.search(r"#guard_msgs(?:\s*\([^)]*\))?\s+in\s*$", prefix):
        return True
    return False


def check_file(
    rel: str,
    src: str,
    protected_apache: set[str],
    violations: dict[str, list[str]],
) -> None:
    blocks, code_only = lex_lean(src)

    # 1. Zero v1 CMS blocks (at any nesting depth) & zero <svg>
    for b in blocks:
        if b.kind == "plain" and CMS_OPEN_RE.match(b.body):
            tag = b.body.lstrip().split(None, 1)[0]
            violations["v1_cms_block"].append(f"{rel}:{b.start_line}: legacy v1 block `/- {tag}` (depth {b.depth})")
    for m in SVG_RE.finditer(src):
        ln = src.count("\n", 0, m.start()) + 1
        violations["inline_svg"].append(f"{rel}:{ln}: inline `<svg>` block")

    # 2. Exactly one crisp 1-line `/-! ... -/` module docstring per project file
    top_moddocs = [b for b in blocks if b.kind == "moddoc" and b.depth == 1]
    if len(top_moddocs) == 0:
        violations["module_docstring"].append(f"{rel}:1: missing 1-line `/-! ... -/` module docstring")
    else:
        if len(top_moddocs) > 1:
            extra_lines = ", ".join(str(b.start_line) for b in top_moddocs[1:])
            violations["module_docstring"].append(
                f"{rel}:{top_moddocs[1].start_line}: multiple `/-!` blocks ({len(top_moddocs)}; extra at L{extra_lines})"
            )
        first_md = top_moddocs[0]
        if first_md.start_line != first_md.end_line:
            violations["module_docstring"].append(
                f"{rel}:{first_md.start_line}: multi-line `/-!` docstring ({first_md.end_line - first_md.start_line + 1} lines; must be 1 line)"
            )
        elif not first_md.body.strip():
            violations["module_docstring"].append(f"{rel}:{first_md.start_line}: empty `/-! -/` module docstring")
        elif len(first_md.body.strip()) > 240:
            violations["module_docstring"].append(
                f"{rel}:{first_md.start_line}: 1-line `/-!` exceeds 240 chars ({len(first_md.body.strip())} chars)"
            )

    # 3. Zero non-#guard_msgs / non-@[env_linter] `/--` docstrings
    if rel not in DOCSTRING_TEST_FIXTURE_ALLOWLIST:
        for b in blocks:
            if b.kind == "decldoc" and b.depth == 1:
                if not _is_guarded_or_env_linter_docstring(code_only, b.end_idx):
                    violations["stray_decl_docstring"].append(
                        f"{rel}:{b.start_line}: non-#guard_msgs `/-- ... -/` docstring"
                    )

    # 4. Zero stray `#check` / `#print axioms`
    if rel not in CHECK_ALLOWLIST:
        for m in STRAY_CHECK_RE.finditer(code_only):
            if not _is_guarded_check(code_only, m.start()):
                ln = code_only.count("\n", 0, m.start()) + 1
                violations["stray_check_or_print_axioms"].append(
                    f"{rel}:{ln}: stray `{m.group(0).strip()}`"
                )

    # 5. Zero redundant `set_option autoImplicit false` / `relaxedAutoImplicit false`
    for m in REDUNDANT_OPT_RE.finditer(code_only):
        ln = code_only.count("\n", 0, m.start()) + 1
        violations["redundant_set_option"].append(f"{rel}:{ln}: redundant `{m.group(0).strip()}`")

    # 6. Zero dead PhysProof-early paths (masking http(s):// URLs except broken Clay URL)
    src_no_urls = URL_SPAN_RE.sub(lambda m: " " * len(m.group(0)), src)
    for label, rx in DEAD_PATH_PATTERNS:
        target = src if label == "broken Clay URL" else src_no_urls
        for m in rx.finditer(target):
            ln = target.count("\n", 0, m.start()) + 1
            violations["dead_early_path"].append(f"{rel}:{ln}: dead path `{m.group(0)}` ({label})")

    # 7. Zero contradictory in-house Apache-2.0 headers outside third-party manifest
    if rel not in protected_apache:
        for b in blocks:
            if b.depth == 1 and APACHE_HEADER_RE.search(b.body):
                violations["inhouse_apache_header"].append(
                    f"{rel}:{b.start_line}: Apache-2.0 notice outside LICENSES/third-party-manifest.json"
                )

    # 8. Zero PII / local paths / secrets (mask http(s):// URLs for POSIX /home/ path checks like math.ucr.edu/home/baez/)
    for label, rx in PII_PATTERNS:
        target = src_no_urls if label in ("macOS home path", "Linux home path") else src
        for m in rx.finditer(target):
            ln = target.count("\n", 0, m.start()) + 1
            violations["pii_or_secret"].append(f"{rel}:{ln}: [{label}] `{m.group(0)[:40]}`")

    # 9. Zero unpinned compiler/kernel escape hatches (lexer-stripped code_only view)
    code_no_aesop = mask_aesop_unsafe(code_only)
    for label, rx in ZERO_ESCAPE_HATCH_PATTERNS:
        if label == "modifyEnv" and rel in MODIFY_ENV_TCB_ALLOWLIST:
            continue
        target = code_no_aesop if label == "unsafe" else code_only
        for m in rx.finditer(target):
            ln = target.count("\n", 0, m.start()) + 1
            violations["escape_hatch"].append(
                f"{rel}:{ln}: forbidden escape hatch `{label}` (`{m.group(0).strip()}`)"
            )

    # 9b. Ban elaborator-time IO / metaprogramming hooks outside the TCB allowlist
    if rel not in META_IO_TCB_ALLOWLIST:
        for label, rx in NON_TCB_META_IO_PATTERNS:
            for m in rx.finditer(code_only):
                ln = code_only.count("\n", 0, m.start()) + 1
                violations["non_tcb_meta_io"].append(
                    f"{rel}:{ln}: forbidden non-TCB elaborator/IO hook `{label}` (`{m.group(0).strip()}`)"
                )

    nd_matches = list(NATIVE_DECIDE_RE.finditer(code_only))
    if nd_matches:
        pinned = NATIVE_DECIDE_PINNED_COUNTS.get(rel, 0)
        if len(nd_matches) > pinned:
            first_ln = code_only.count("\n", 0, nd_matches[0].start()) + 1
            violations["unpinned_native_decide"].append(
                f"{rel}:{first_ln}: {len(nd_matches)} `native_decide` hit(s) exceeds pinned ceiling {pinned}"
            )


def check_lakefiles(repo: Path, violations: dict[str, list[str]]) -> int:
    """Scan lakefile.* for forbidden compiler/kernel flags, escape hatches, and PII."""
    scanned = 0
    for lf in sorted(repo.glob("lakefile.*")):
        if not lf.is_file():
            continue
        scanned += 1
        rel = lf.relative_to(repo).as_posix()
        src = lf.read_text(encoding="utf-8", errors="replace")
        # Strip comments (# for TOML, -- / /- -/ for Lean)
        if lf.suffix == ".lean":
            _, scan_code = lex_lean(src)
        else:
            scan_code = re.sub(r"#[^\n]*", lambda m: " " * len(m.group(0)), src)
        for label, rx in LAKEFILE_FORBIDDEN_PATTERNS:
            for m in rx.finditer(scan_code):
                ln = scan_code.count("\n", 0, m.start()) + 1
                violations["lakefile_escape_hatch"].append(
                    f"{rel}:{ln}: forbidden lakefile token `{label}` (`{m.group(0).strip()}`)"
                )
        src_no_urls = URL_SPAN_RE.sub(lambda m: " " * len(m.group(0)), src)
        for label, rx in PII_PATTERNS:
            target = src_no_urls if label in ("macOS home path", "Linux home path") else src
            for m in rx.finditer(target):
                ln = target.count("\n", 0, m.start()) + 1
                violations["pii_or_secret"].append(f"{rel}:{ln}: [{label}] `{m.group(0)[:40]}`")
    return scanned


def check_trust_md_parity(repo: Path, violations: dict[str, list[str]]) -> None:
    """Verify TRUST.md headline counts match PhysProof/Validation/HeadlineScopeLedger.lean."""
    trust_p = repo / "TRUST.md"
    ledger_p = repo / "PhysProof" / "Validation" / "HeadlineScopeLedger.lean"
    if not trust_p.is_file() or not ledger_p.is_file():
        return
    trust_txt = trust_p.read_text(encoding="utf-8", errors="replace")
    ledger_txt = ledger_p.read_text(encoding="utf-8", errors="replace")

    m_count = re.search(r"assert_headline_scope_count\s+(\d+)", ledger_txt)
    if not m_count:
        violations["trust_md_parity"].append("HeadlineScopeLedger.lean: missing `assert_headline_scope_count`")
        return
    ledger_total = int(m_count.group(1))
    active = ledger_txt.split("assert_headline_scope_count")[0].split("/--\nerror:")[0]
    ledger_grades = {
        g: len(re.findall(rf"\(grade\s*:=\s*{g}\b", active))
        for g in ("whole", "clauses", "conditional_on", "toy_model")
    }

    m_trust = TRUST_HEADLINE_RE.search(trust_txt)
    if not m_trust:
        violations["trust_md_parity"].append(
            "TRUST.md: missing parseable `**Headline Scope Grades**` row matching `HeadlineScopeLedger.lean`"
        )
        return
    t_total = int(m_trust.group(1))
    t_grades = {
        "whole": int(m_trust.group(2)),
        "clauses": int(m_trust.group(3)),
        "conditional_on": int(m_trust.group(4)),
        "toy_model": int(m_trust.group(5)),
    }
    if t_total != ledger_total or t_grades != ledger_grades:
        violations["trust_md_parity"].append(
            f"TRUST.md headline parity drift: TRUST.md has {t_total} ({t_grades}) "
            f"vs HeadlineScopeLedger.lean {ledger_total} ({ledger_grades})"
        )

    readme_p = repo / "README.md"
    if readme_p.is_file():
        readme_txt = readme_p.read_text(encoding="utf-8", errors="replace")
        m_readme = README_HEADLINE_RE.search(readme_txt)
        if not m_readme:
            violations["readme_md_parity"].append(
                "README.md: missing parseable `Complete N-Headline Graded Scope Ledger` summary matching `HeadlineScopeLedger.lean`"
            )
        else:
            r_total = int(m_readme.group(1))
            r_grades = {
                "whole": int(m_readme.group(2)),
                "clauses": int(m_readme.group(3)),
                "conditional_on": int(m_readme.group(4)),
                "toy_model": int(m_readme.group(5)),
            }
            if r_total != ledger_total or r_grades != ledger_grades:
                violations["readme_md_parity"].append(
                    f"README.md headline parity drift: README.md has {r_total} ({r_grades}) "
                    f"vs HeadlineScopeLedger.lean {ledger_total} ({ledger_grades})"
                )


def check_third_party_manifest(repo: Path, violations: dict[str, list[str]]) -> list[dict[str, Any]]:
    """Bidirectional integrity audit of LICENSES/third-party-manifest.json."""
    manifest_p = repo / "LICENSES" / "third-party-manifest.json"
    if not manifest_p.is_file():
        return []
    try:
        doc = json.loads(manifest_p.read_text(encoding="utf-8"))
    except Exception as exc:
        violations["manifest_integrity"].append(f"LICENSES/third-party-manifest.json: invalid JSON ({exc})")
        return []
    if not isinstance(doc, dict):
        return []

    protected_items = doc.get("protected_files") or []
    declared_cnt = doc.get("protected_file_count")
    if isinstance(declared_cnt, int) and declared_cnt != len(protected_items):
        violations["manifest_integrity"].append(
            f"LICENSES/third-party-manifest.json: protected_file_count={declared_cnt} != len(protected_files)={len(protected_items)}"
        )

    seen_paths: set[str] = set()
    for item in protected_items:
        p = (item.get("path") if isinstance(item, dict) else item) or ""
        norm = str(p).replace("\\", "/")
        if not norm:
            continue
        if norm in seen_paths:
            violations["manifest_integrity"].append(f"LICENSES/third-party-manifest.json: duplicate protected_files entry `{norm}`")
        seen_paths.add(norm)
        if not (repo / norm).is_file():
            violations["manifest_integrity"].append(f"LICENSES/third-party-manifest.json: missing protected file on disk `{norm}`")

    vendored_trees = [t for t in (doc.get("vendored_trees") or []) if isinstance(t, dict)]
    for tree in vendored_trees:
        tpath = str(tree.get("path") or "").replace("\\", "/").rstrip("/")
        if not tpath:
            continue
        tdir = repo / tpath
        if not tdir.is_dir():
            violations["manifest_integrity"].append(f"LICENSES/third-party-manifest.json: missing vendored_trees dir `{tpath}`")
            continue
        lic_file = str(tree.get("license_file") or "").replace("\\", "/")
        if lic_file and not (repo / lic_file).is_file():
            violations["manifest_integrity"].append(f"LICENSES/third-party-manifest.json: missing license_file `{lic_file}`")
        declared_fc = tree.get("file_count")
        actual_fc = sum(1 for p in tdir.rglob("*.lean") if ".lake" not in p.parts)
        if isinstance(declared_fc, int) and declared_fc != actual_fc:
            violations["manifest_integrity"].append(
                f"LICENSES/third-party-manifest.json: vendored_trees `{tpath}` file_count={declared_fc} != actual {actual_fc} .lean files"
            )
    return vendored_trees


def check_vendor_tree(
    repo: Path,
    vendored_trees: list[dict[str, Any]],
    violations: dict[str, list[str]],
) -> int:
    """Audit all vendor/**/*.lean trees for zero escape hatches, zero PII, registration, and sub-license parity."""
    vendor_root = repo / "vendor"
    if not vendor_root.is_dir():
        return 0

    registered: dict[str, dict[str, Any]] = {}
    for t in vendored_trees:
        tp = str(t.get("path") or "").replace("\\", "/").rstrip("/")
        if tp:
            registered[tp] = t

    for child in sorted(vendor_root.iterdir()):
        if not child.is_dir() or child.name.startswith("."):
            continue
        rel_dir = f"vendor/{child.name}"
        if rel_dir not in registered:
            violations["vendor_unregistered"].append(
                f"{rel_dir}/: directory under vendor/ is not registered in LICENSES/third-party-manifest.json `vendored_trees`"
            )

    scanned = 0
    for p in sorted(vendor_root.rglob("*.lean")):
        if ".lake" in p.parts:
            continue
        scanned += 1
        rel = p.relative_to(repo).as_posix()
        src = p.read_text(encoding="utf-8", errors="replace")
        _, code_only = lex_lean(src)
        src_no_urls = URL_SPAN_RE.sub(lambda m: " " * len(m.group(0)), src)

        # 1. Zero PII / local paths / secrets
        for label, rx in PII_PATTERNS:
            target = src_no_urls if label in ("macOS home path", "Linux home path") else src
            for m in rx.finditer(target):
                ln = target.count("\n", 0, m.start()) + 1
                violations["vendor_pii_or_secret"].append(f"{rel}:{ln}: [{label}] `{m.group(0)[:40]}`")

        # 2. Zero forbidden escape hatches, zero meta/IO hooks & zero native_decide in vendor/
        code_no_aesop = mask_aesop_unsafe(code_only)
        for label, rx in ZERO_ESCAPE_HATCH_PATTERNS:
            target = code_no_aesop if label == "unsafe" else code_only
            for m in rx.finditer(target):
                ln = target.count("\n", 0, m.start()) + 1
                violations["vendor_escape_hatch"].append(
                    f"{rel}:{ln}: forbidden escape hatch `{label}` in vendor/ (`{m.group(0).strip()}`)"
                )
        for label, rx in NON_TCB_META_IO_PATTERNS:
            for m in rx.finditer(code_only):
                ln = code_only.count("\n", 0, m.start()) + 1
                violations["vendor_meta_io"].append(
                    f"{rel}:{ln}: forbidden elaborator/IO hook `{label}` in vendor/ (`{m.group(0).strip()}`)"
                )
        nd_matches = list(NATIVE_DECIDE_RE.finditer(code_only))
        if nd_matches:
            first_ln = code_only.count("\n", 0, nd_matches[0].start()) + 1
            violations["vendor_native_decide"].append(
                f"{rel}:{first_ln}: {len(nd_matches)} `native_decide` hit(s) forbidden in vendor/"
            )

        # 3. Sub-license purity check for pure Apache-2.0 vendored trees
        parts = rel.split("/")
        tree_key = f"vendor/{parts[1]}" if len(parts) >= 2 else ""
        tree_meta = registered.get(tree_key)
        if tree_meta and str(tree_meta.get("license") or "").strip().lower() == "apache-2.0":
            for label, rx in APACHE_FORBIDDEN_SUBLICENSE_PATTERNS:
                m = rx.search(src)
                if m:
                    ln = src.count("\n", 0, m.start()) + 1
                    violations["vendor_sublicense_mismatch"].append(
                        f"{rel}:{ln}: unexpected `{label}` inside pure Apache-2.0 tree `{tree_key}`"
                    )
    return scanned


def resolve_physproof_dir(cli_dir: str | None) -> Path:
    if cli_dir:
        return Path(cli_dir).resolve()
    env_dir = os.environ.get("PHYSPROOF_DIR")
    if env_dir:
        return Path(env_dir).resolve()
    return (Path(__file__).resolve().parent.parent.parent / "PhysProof").resolve()


def main() -> int:
    parser = argparse.ArgumentParser(description="Nesting-aware Lean 4 hygiene gate for PhysProof")
    parser.add_argument("--physproof-dir", help="Path to PhysProof repository root")
    parser.add_argument(
        "--warn-only",
        action="store_true",
        help="Report violations without failing (exit 0)",
    )
    parser.add_argument("--json", dest="json_out", help="Optional path to write full JSON violation report")
    parser.add_argument("--max-examples", type=int, default=20, help="Max examples printed per category")
    parser.add_argument(
        "--vendor-audit",
        action="store_true",
        help="Also audit vendor/**/*.lean for escape hatches, PII, manifest registration, and sub-license parity",
    )
    parser.add_argument(
        "--check-immutable-paths",
        nargs="*",
        default=None,
        help="Fail closed if any of the given repo-relative changed paths hits IMMUTABLE_PATHS quarantine",
    )
    args = parser.parse_args()

    repo = resolve_physproof_dir(args.physproof_dir)
    if not (repo / "PhysProof").is_dir():
        print(f"ERROR: PhysProof directory not found at {repo}", file=sys.stderr)
        return 2

    t0 = time.perf_counter()
    protected_apache = load_protected_apache_files(repo)

    lean_files: list[Path] = []
    root_lean = repo / "PhysProof.lean"
    if root_lean.is_file():
        lean_files.append(root_lean)
    lean_files.extend(sorted((repo / "PhysProof").rglob("*.lean")))

    violations: dict[str, list[str]] = defaultdict(list)
    for p in lean_files:
        rel = p.relative_to(repo).as_posix()
        src = p.read_text(encoding="utf-8", errors="replace")
        check_file(rel, src, protected_apache, violations)

    check_lakefiles(repo, violations)
    check_trust_md_parity(repo, violations)
    vendored_trees = check_third_party_manifest(repo, violations)
    vendor_files_scanned = 0
    if args.vendor_audit:
        vendor_files_scanned = check_vendor_tree(repo, vendored_trees, violations)

    if args.check_immutable_paths is not None:
        for ch in args.check_immutable_paths:
            if is_immutable_path(ch):
                violations["immutable_path_violation"].append(
                    f"{ch}: quarantined under IMMUTABLE_PATHS (autonomous modification forbidden)"
                )

    dt = time.perf_counter() - t0
    total = sum(len(v) for v in violations.values())
    counts = {k: len(v) for k, v in sorted(violations.items())}

    if args.json_out:
        report: dict[str, Any] = {
            "files_scanned": len(lean_files),
            "vendor_files_scanned": vendor_files_scanned,
            "protected_apache_count": len(protected_apache),
            "total_violations": total,
            "counts": counts,
            "violations": {k: v for k, v in sorted(violations.items())},
        }
        out_p = Path(args.json_out)
        out_p.parent.mkdir(parents=True, exist_ok=True)
        out_p.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    vendor_note = f", {vendor_files_scanned} vendored .lean files" if args.vendor_audit else ""
    if total == 0:
        print(
            f"Lean hygiene gate PASSED cleanly ({len(lean_files)} project .lean files{vendor_note}, "
            f"{len(protected_apache)} protected third-party Apache files, 0 violations in {dt:.2f}s)."
        )
        return 0

    mode_lbl = "WARNING (--warn-only)" if args.warn_only else "FAILED"
    print(
        f"Lean hygiene gate {mode_lbl}: {total:,} violation(s) across {len(lean_files)} project .lean files "
        f"({len(protected_apache)} protected Apache files) in {dt:.2f}s:",
        file=sys.stderr,
    )
    for cat, items in sorted(violations.items()):
        print(f"  [{cat}] {len(items):,} finding(s):", file=sys.stderr)
        for ex in items[: args.max_examples]:
            print(f"    - {ex}", file=sys.stderr)
        if len(items) > args.max_examples:
            print(f"    ... (+{len(items) - args.max_examples:,} more)", file=sys.stderr)

    return 0 if args.warn_only else 1


if __name__ == "__main__":
    raise SystemExit(main())
