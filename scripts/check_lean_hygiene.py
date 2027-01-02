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
     `trustedArith`, `prelude` header directives, `mkEmptyEnvironment`,
     `Kernel.Environment`/`toKernelEnv`, `enableInitializersExecution`, and
     per-file pinned `native_decide` ratchet).
 10. Automated `TRUST.md` vs `HeadlineScopeLedger.lean` headline count & grade parity.
 11. Bidirectional `LICENSES/third-party-manifest.json` integrity (`protected_files`
     and `vendored_trees` file counts, disk existence, and license files).
 12. Optional `--vendor-audit` pass across `vendor/**/*.lean` enforcing zero
     escape hatches (incl. zero `native_decide`), zero PII/secrets, mandatory
     `vendored_trees` registration, and strict Apache-2.0 sub-license purity.
     Files that define proof commands of their own pass only if a list in
     `scripts/vendor_exceptions/` names them with their checksum and the whole
     folder is, byte for byte, what Lean's kernel accepted.
"""
from __future__ import annotations

import argparse
import functools
import hashlib
import json
import os
import re
import subprocess
import sys
import time
from collections import defaultdict
from collections.abc import Iterator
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
HEADER_DANGLING_WORD_RE = re.compile(
    r"(?:(?i:\b(?:and|or|nor|in|of|to|with|by|for|from|an|the|is|are|that|which|where|as|at|on))|\ba)\.$"
)
HEADER_PREMISE_SETUP_RE = re.compile(
    r"^(?:Let|Given|Suppose|Assume|Fix)\b|^For\s+(?:any|all|each|every|a\b|an\b|`)"
)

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
    "PhysProof/Util/AxiomCooccurrence.lean",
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
    "PhysProof/Validation/Omnibus.lean",
    "PhysProof/Validation/RootGates.lean",
    "PhysProof/Validation/PermanentSorryRegistry.lean",
    "PhysProof/Foundations/InformationTheory/CompassionateDecisionAudit.lean",
    "PhysProof/Foundations/Metatheory/PisoAuditCli.lean",
    "PhysProof/Foundations/Metatheory/StatementCoupling.lean",
}

EVAL_LEGACY_ALLOWLIST: set[str] = {
    "PhysProof/Computable/HydrogenSpectrum.lean",
    "PhysProof/Foundations/AlgorithmicInfo/KolmogorovComplexity.lean",
    "PhysProof/Foundations/ItFromBit/GapDetector.lean",
    "PhysProof/Foundations/ItFromBit/Interpreter.lean",
}

VENDOR_SORRY_PINNED_CEILINGS: dict[str, int] = {
    "vendor/elliptic-pde": 0,
    "vendor/lean-quantuminfo": 13,
}

# Vendored folders in which a fixed number of named files may define proof commands of their own.
# Each folder needs Mischa's yes. The list holds the checksum of each file and how often each rule
# matches in it. It counts only while the whole folder is byte for byte what Lean's kernel accepted.
VENDOR_EXCEPTION_DIR = Path(__file__).resolve().parent / "vendor_exceptions"
VENDOR_EXCEPTION_LISTS: dict[str, tuple[str, int]] = {
    "vendor/openai-cosmic-censorship": ("openai-cosmic-censorship.json", 42),
    "vendor/openai-math/OAI/MathematicalPhysics/NewtonianGravity": ("openai-newtonian-gravity.json", 23),
}
# Rules that a list may relax. Everything else stays forbidden in every vendored file.
VENDOR_EXCEPTION_RULES: frozenset[str] = frozenset({"elab", "meta_elab_attr", "initialize", "IO.", "modifyEnv"})
# These two files store tables of numbers as text, and the letters GPL stand in that text by chance.
# Only here may a list name the licence rule. In every other file the rule stays as it is.
VENDOR_CHANCE_LETTERS: dict[str, frozenset[str]] = {
    f"vendor/openai-math/OAI/MathematicalPhysics/NewtonianGravity/Two/VF/Checker/{name}.lean": frozenset({"GPL/AGPL copyleft"})
    for name in ("Tile1", "Tile3")
}
STANDARD_AXIOMS: frozenset[str] = frozenset({"propext", "Classical.choice", "Quot.sound"})

# Exact per-file ceiling for `native_decide` tactic invocations (burned down permanently to 0).
NATIVE_DECIDE_PINNED_COUNTS: dict[str, int] = {}

# Narrowly scoped Aesop attribute matcher: ONLY masks the `unsafe` keyword inside
# valid `@[aesop ...]`, `attribute [aesop ...]`, or `add_aesop_rules ...` clauses
# (never `[^\n]*`, preventing `add_aesop_rules unsafe ; unsafe def evil` bypasses).
AESOP_ATTR_RE = re.compile(
    r"(?:@\[|\battribute\s*\[)\s*aesop\b(?:[^\[\]\n;]|\[[^\[\]\n;]*\])*\]"
    r"|\badd_aesop_rules\b(?:\s*\([^)\n;]*\)|\s+(?:safe|unsafe|norm|\d+%?|apply|forward|constructors|cases|tactic|simp|destruct|unfold|erule))+"
)
NATIVE_DECIDE_RE = re.compile(r"(?<!`)\bnative_decide\b")
SORRY_TOKEN_RE = re.compile(r"(?<!`)\bsorry\b")
EVAL_CMD_RE = re.compile(r"(?<!`)#eval\b")
PRELUDE_HEADER_RE = re.compile(
    r"\A\ufeff?\s*(?:module\s+)?(?P<kw>prelude)(?![A-Za-z0-9_'₀-₉ₐ-ₓ])"
)
ZERO_ESCAPE_HATCH_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("implemented_by", re.compile(r"(?<!`)\bimplemented_by\b")),
    ("csimp", re.compile(r"(?<!`)\bcsimp\b")),
    ("@[extern]", re.compile(r"(?:@\[|\battribute\s*\[)(?:[^\[\]\n]|\[[^\[\]\n]*\])*\bextern\b")),
    ("debug.skipKernelTC", re.compile(r"(?<!`)\b(?:debug\.)?skipKernelTC\b")),
    ("trustedArith", re.compile(r"(?<!`)\btrustedArith\b")),
    ("unsafe", re.compile(r"(?<!`)\bunsafe\b")),
    (
        "ofReduceBool/ofReduceNat/trustCompiler",
        re.compile(r"(?<!`)\b(?:_root_\.)?(?:Lean\.)?(?:ofReduceBool|ofReduceNat|trustCompiler)\b"),
    ),
    ("bv_decide", re.compile(r"(?<!`)\bbv_decide\b")),
    ("addDeclCore", re.compile(r"(?<!`)\baddDeclCore\b")),
    ("doCheck := false", re.compile(r"\bdoCheck\s*:=\s*false\b")),
    ("setEnv", re.compile(r"(?<!`)\bsetEnv\b")),
    ("modifyEnv", re.compile(r"(?<!`)\bmodifyEnv\b")),
    ("sorryAx", re.compile(r"(?<!`)\bsorryAx\b")),
    ("prelude", PRELUDE_HEADER_RE),
    ("mkEmptyEnvironment", re.compile(r"(?<!`)\bmkEmptyEnvironment\b")),
    (
        "Kernel.Environment/toKernelEnv",
        re.compile(r"(?<!`)\b(?:Kernel\.Environment|toKernelEnv)\b"),
    ),
    ("enableInitializersExecution", re.compile(r"(?<!`)\benableInitializersExecution\b")),
]
NON_TCB_META_IO_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("run_elab", re.compile(r"(?<!`)\brun_elab\b")),
    ("run_cmd", re.compile(r"(?<!`)\brun_cmd\b")),
    ("initialize", re.compile(r"(?<!`)\binitialize\b")),
    ("elab", re.compile(r"(?<!`)\belab(?:_rules)?\b")),
    (
        "meta_elab_attr",
        re.compile(
            r"(?:@\[|\battribute\s*\[)(?:[^\[\]\n]|\[[^\[\]\n]*\])*\b(?:command_elab|term_elab|tactic|macro|init)\b"
        ),
    ),
    ("IO.", re.compile(r"(?<!`)\bIO\.[A-Za-z_]")),
]
LAKEFILE_FORBIDDEN_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("skipKernelTC", re.compile(r"\b(?:debug\.)?skipKernelTC\b")),
    ("trustedArith", re.compile(r"\btrustedArith\b")),
    ("implemented_by", re.compile(r"\bimplemented_by\b")),
    ("csimp", re.compile(r"\bcsimp\b")),
    ("unsafe", re.compile(r"\bunsafe\b")),
    ("extern", re.compile(r"(?:@\[|\battribute\s*\[)(?:[^\[\]\n]|\[[^\[\]\n]*\])*\bextern\b")),
    ("ofReduceBool/trustCompiler", re.compile(r"\b(?:Lean\.)?(?:ofReduceBool|ofReduceNat|trustCompiler)\b")),
    ("addDeclCore", re.compile(r"\baddDeclCore\b")),
    ("doCheck := false", re.compile(r"\bdoCheck\s*:=\s*false\b")),
    ("mkEmptyEnvironment", re.compile(r"\bmkEmptyEnvironment\b")),
    ("Kernel.Environment/toKernelEnv", re.compile(r"\b(?:Kernel\.Environment|toKernelEnv)\b")),
    ("enableInitializersExecution", re.compile(r"\benableInitializersExecution\b")),
    ("--trust flag", re.compile(r"(?:--trust|-t)(?:=|\s+)[1-9]|\b-t[1-9]\b")),
]

# Paths quarantined from autonomous RSI edits (`CNL-20261208-15A8` Gate 0 P0-B + `CNL-20261208-2E61` G0-Sec).
IMMUTABLE_EXACT_PATHS: set[str] = {
    "PhysProof.lean",
    "PhysProof/Linter.lean",
    "PhysProof/Axioms/LiveAxiomInventory.lean",
    "PhysProof/Axioms/MathLibDebt.lean",
    "PhysProof/Axioms/DegenerateStatements.lean",
    "PhysProof/Foundations/InformationTheory/CompassionateDecisionAudit.lean",
    "PhysProof/Foundations/Metatheory/PisoAuditCli.lean",
    "PhysProof/Foundations/Metatheory/StatementCoupling.lean",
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
    "PhysProof/Axioms/",
    "PhysProof/Validation/",
    "PhysProof/Util/",
    "LICENSES/",
    "vendor/",
    ".github/",
)
IMMUTABLE_EXACT_PATHS_LOWER: frozenset[str] = frozenset(p.lower() for p in IMMUTABLE_EXACT_PATHS)
IMMUTABLE_PREFIXES_LOWER: tuple[str, ...] = tuple(p.lower() for p in IMMUTABLE_PREFIXES)
GAP_CORRECTNESS_RE = re.compile(r"^PhysProof/Foundations/ItFromBit/GapCorrectness[^/]*\.lean$", re.IGNORECASE)


BACKTICK_NAME_LIT_RE = re.compile(
    r"(?<![A-Za-z0-9_'])`+[A-Za-z_][A-Za-z0-9_']*(?:\.[A-Za-z_][A-Za-z0-9_']*)*"
)


# A pattern that starts with plain text, perhaps after a look-behind, `\b` and an optional group.
_LITERAL_START_RE = re.compile(r"(?:\(\?<![^)]*\))?(?:\\b)?(?:\(\?:[^()]*\)\?)?([A-Za-z_/#]+)(?=\\b|\\\.|\[|\(\?:|$)")


@functools.cache
def _required_text(rx: re.Pattern[str]) -> str:
    """Text that every match contains because the pattern starts with it, or "" if that isn't clear."""
    if "|" in rx.pattern or rx.flags & (re.IGNORECASE | re.VERBOSE):
        return ""
    m = _LITERAL_START_RE.match(rx.pattern)
    return m.group(1) if m else ""


def find_all(rx: re.Pattern[str], text: str) -> Iterator[re.Match[str]]:
    """Like `rx.finditer(text)`, but most files lack the word that a rule forbids, and looking for that is much faster."""
    return rx.finditer(text) if _required_text(rx) in text else iter(())


def mask_backtick_names(code_only: str) -> str:
    """Mask pure Lean `Name` literals (e.g. `` `Lean.ofReduceBool ``) while keeping syntax quotations `` `(...) ``."""
    return BACKTICK_NAME_LIT_RE.sub(lambda m: " " * len(m.group(0)), code_only)


def normalize_immutable_input_path(rel: str) -> str:
    if any(ord(c) < 32 for c in rel):
        raise ValueError(f"Control character forbidden in path: {rel!r}")
    norm = rel.replace("\\", "/")
    while norm.startswith("./"):
        norm = norm[2:]
    norm = "/".join(seg for seg in norm.split("/") if seg and seg != ".")
    if norm.startswith("-"):
        raise ValueError(f"Leading '-' option-like filename forbidden: {rel!r}")
    return norm


def is_immutable_path(rel: str) -> bool:
    """The same rule as `is_immutable_path` in physproof-forge/guards/rsi_guard.py."""
    norm = normalize_immutable_input_path(rel)
    if ".." in norm.split("/"):
        return True
    norm_ci = norm.lower()
    if norm_ci in IMMUTABLE_EXACT_PATHS_LOWER:
        return True
    if norm_ci.startswith(IMMUTABLE_PREFIXES_LOWER):
        return True
    if GAP_CORRECTNESS_RE.match(norm):
        return True
    if norm_ci.startswith("lakefile."):
        return True
    return False


def mask_aesop_unsafe(code_only: str) -> str:
    """Replace ONLY `unsafe` priority keywords inside valid Aesop rules/attributes."""
    if "unsafe" not in code_only:
        return code_only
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
    r"`whole=(\d+)`,\s*`clauses=(\d+)`,\s*(?:`special_case=(\d+)`,\s*)?`conditional_on=(\d+)`,\s*`toy_model=(\d+)`"
    r"(?:,\s*`refutes=(\d+)`)?\)"
)
README_HEADLINE_RE = re.compile(
    r"Complete\s+(\d+)-Headline\s+Graded\s+Scope\s+Ledger\s*\([^\n]*?:\s*"
    r"(\d+)\s+<code>whole</code>\s*·\s*(\d+)\s+<code>clauses</code>\s*·\s*"
    r"(?:(\d+)\s+<code>special_case</code>\s*·\s*)?"
    r"(\d+)\s+<code>conditional_on</code>\s*·\s*(\d+)\s+<code>toy_model</code>"
    r"(?:\s*·\s*(\d+)\s+<code>refutes</code>)?\)"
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


_CHAR_LIT_RE = re.compile(r"'(?:\\x[0-9a-fA-F]{2}|\\u[0-9a-fA-F]{4}|\\.|[^'\\\n])'")


# Text that the lexer can copy or blank out in one step, because it holds no character that could start something.
_PLAIN_CODE_RE = re.compile(r"[^{}/\-r'\"«]*(?:r(?!#)[^{}/\-r'\"«]*)*")
_PLAIN_COMMENT_RE = re.compile(r"[^/\-]*")
_PLAIN_STRING_RE = re.compile(r"[^\\\"{]*")
_NOT_NEWLINE_RE = re.compile(r"[^\n]+")


def _blank(text: str) -> str:
    """Replace everything except line breaks with spaces."""
    return _NOT_NEWLINE_RE.sub(lambda m: " " * len(m.group(0)), text)


def _is_lean_ident_char(ch: str) -> bool:
    return ch.isalnum() or ch in "_'₀₁₂₃₄₅₆₇₈₉ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ" or (ord(ch) > 127 and not ch.isspace())


def _raw_str_hashes(src: str, pos: int) -> int:
    n = len(src)
    if pos >= n or src[pos] != "r":
        return 0
    if pos > 0 and _is_lean_ident_char(src[pos - 1]):
        return 0
    j = pos + 1
    while j < n and src[j] == "#":
        j += 1
    k = j - (pos + 1)
    return k if (k >= 1 and j < n and src[j] == '"') else 0


def lex_lean(src: str) -> tuple[list[BlockComment], str]:
    """Nesting-aware Lean 4 lexer handling Char literals, raw strings, `{...}` interpolations & nested comments."""
    n = len(src)
    line = 1
    code_chars: list[str] = []
    blocks: list[BlockComment] = []

    def blank_until(i: int, end: int) -> int:
        """Blank out `src[i:end]`, but keep its line breaks."""
        nonlocal line
        line += src.count("\n", i, end)
        code_chars.append(_blank(src[i:end]))
        return end

    def lex_span(i: int, stop_on_rbrace: bool) -> int:
        nonlocal line
        stack: list[tuple[str, int, int, int, int]] = []
        brace_depth = 1 if stop_on_rbrace else 0
        while i < n:
            if stack:
                i = blank_until(i, _PLAIN_COMMENT_RE.match(src, i).end())
            else:
                end = _PLAIN_CODE_RE.match(src, i).end()
                line += src.count("\n", i, end)
                code_chars.append(src[i:end])
                i = end
            if i >= n:
                break
            ch = src[i]
            nxt = src[i + 1] if i + 1 < n else ""
            if stack:
                if ch == "/" and nxt == "-":
                    third = src[i + 2] if i + 2 < n else ""
                    if third == "!":
                        kind, bstart, adv = "moddoc", i + 3, 3
                    elif third == "-" and (i + 3 >= n or src[i + 3] != "/"):
                        kind, bstart, adv = "decldoc", i + 3, 3
                    else:
                        kind, bstart, adv = "plain", i + 2, 2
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
                    code_chars.append(" ")
                    i += 1
                continue

            if stop_on_rbrace:
                if ch == "{":
                    brace_depth += 1
                    code_chars.append("{")
                    i += 1
                    continue
                if ch == "}":
                    brace_depth -= 1
                    code_chars.append("}")
                    i += 1
                    if brace_depth == 0:
                        return i
                    continue

            if ch == "/" and nxt == "-":
                third = src[i + 2] if i + 2 < n else ""
                if third == "!":
                    kind, bstart, adv = "moddoc", i + 3, 3
                elif third == "-" and (i + 3 >= n or src[i + 3] != "/"):
                    kind, bstart, adv = "decldoc", i + 3, 3
                else:
                    kind, bstart, adv = "plain", i + 2, 2
                stack.append((kind, i, bstart, line, 1))
                code_chars.append(" " * adv)
                i += adv
                continue

            if ch == "-" and nxt == "-":
                end = src.find("\n", i)
                i = blank_until(i, n if end < 0 else end)
                continue

            raw_k = _raw_str_hashes(src, i)
            if raw_k > 0:
                end_tok = '"' + ("#" * raw_k)
                open_len = 2 + raw_k
                code_chars.append('"' + (" " * (open_len - 1)))
                i += open_len
                end = src.find(end_tok, i)
                i = blank_until(i, n if end < 0 else end)
                if end >= 0:
                    code_chars.append((" " * (len(end_tok) - 1)) + '"')
                    i += len(end_tok)
                continue

            if ch == "'" and (i == 0 or not _is_lean_ident_char(src[i - 1])):
                m_ch = _CHAR_LIT_RE.match(src, i)
                if m_ch:
                    code_chars.append(" " * len(m_ch.group(0)))
                    i += len(m_ch.group(0))
                    continue

            if ch == '"':
                is_interp = i >= 2 and src[i - 1] == "!" and _is_lean_ident_char(src[i - 2])
                code_chars.append('"')
                i += 1
                while i < n:
                    i = blank_until(i, _PLAIN_STRING_RE.match(src, i).end())
                    if i >= n:
                        break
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
                    elif is_interp and c2 == "{":
                        code_chars.append("{")
                        i = lex_span(i + 1, stop_on_rbrace=True)
                    else:
                        code_chars.append(" ")
                        i += 1
                continue

            if ch == "«":
                end = src.find("»", i)
                end = n if end < 0 else end + 1
                line += src.count("\n", i, end)
                code_chars.append(src[i:end])
                i = end
                continue

            code_chars.append(ch)
            i += 1
        return i

    lex_span(0, stop_on_rbrace=False)
    return blocks, "".join(code_chars)


# Forward-only scoped ceilings synced with G4 (3cf2cffb + RootGates.lean `#ratchet_simp_and_mathlib_instances`)
UNSCOPED_AT_SIMP_ALL_CEILING = 4203
UNSCOPED_AT_SIMP_NON_TP_CEILING = 1380
UNSCOPED_ATTR_SIMP_ALL_CEILING = 2
UNSCOPED_ATTR_SIMP_NON_TP_CEILING = 0

AT_SIMP_RE = re.compile(r"@\[([^\]]*(?<!-)\bsimp\b[^\]]*)\]")
ATTR_SIMP_RE = re.compile(r"\battribute\s*\[([^\]]*(?<!-)\bsimp\b[^\]]*)\]")
INSTANCE_DECL_RE = re.compile(
    r"^[ \t]*(?:@\[[^\]]*\]\s*)*(?:(?:scoped|local|noncomputable|private|protected|public|meta|unsafe|partial)\s+)*instance\b[^\n]*",
    re.MULTILINE,
)
DIFF_HUNK_RE = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@")


def find_unscoped_simp_hits(code_only: str) -> list[tuple[int, str, str]]:
    """Return `(line_no, kind, raw)` for unscoped `@[simp]` (`kind='at'`) and `attribute [simp]` (`kind='attr'`) hits."""
    code_s = mask_backtick_names(code_only)
    hits: list[tuple[int, str, str]] = []
    for kind, rx in (("at", AT_SIMP_RE), ("attr", ATTR_SIMP_RE)):
        for m in rx.finditer(code_s):
            inner = m.group(1)
            if re.search(r"\b(?:scoped|local)\b", inner):
                continue
            ls_start = code_s.rfind("\n", 0, m.start()) + 1
            prefix = code_s[ls_start : m.start()]
            if re.search(r"\b(?:scoped|local)\b", prefix):
                continue
            ln = code_s.count("\n", 0, m.start()) + 1
            hits.append((ln, kind, m.group(0).strip()))
    hits.sort(key=lambda t: t[0])
    return hits


def find_unscoped_instance_hits(code_only: str) -> list[tuple[int, str]]:
    """Return `(line_no, raw)` for unscoped `instance` / `private instance` declarations.

    Lean 4 exports `private instance` globally in `instanceExtension`, so only
    explicit `scoped` or `local` suppresses the finding.
    """
    code_s = mask_backtick_names(code_only)
    hits: list[tuple[int, str]] = []
    for m in INSTANCE_DECL_RE.finditer(code_s):
        raw_line = m.group(0)
        # Inspect declaration prefix up to `instance` keyword
        inst_pos = re.search(r"\binstance\b", raw_line)
        prefix = raw_line[: inst_pos.start()] if inst_pos else raw_line
        if re.search(r"\b(?:scoped|local)\b", prefix):
            continue
        # Also allow `scoped` / `local` placed inside an immediately preceding `@[...]` line
        ln_start = m.start()
        prev_end = ln_start - 1
        if prev_end > 0:
            prev_ln_start = code_s.rfind("\n", 0, prev_end) + 1
            prev_ln = code_s[prev_ln_start:prev_end].strip()
            if prev_ln in ("scoped", "local") or (prev_ln.startswith("@[") and re.search(r"\b(?:scoped|local)\b", prev_ln)):
                continue
        ln = code_s.count("\n", 0, m.start()) + 1
        hits.append((ln, raw_line.strip()[:80]))
    return hits


def check_git_diff_scoped_ratchet(repo: Path, base_ref: str, violations: dict[str, list[str]]) -> None:
    """Reject newly added unscoped `@[simp]`, `attribute [simp]`, `instance`, or `private instance` lines."""
    res = subprocess.run(
        [
            "git",
            "-C",
            str(repo),
            "diff",
            "--no-ext-diff",
            "--no-color",
            "--src-prefix=a/",
            "--dst-prefix=b/",
            "--unified=0",
            "--diff-filter=AM",
            base_ref,
            "--",
            "PhysProof.lean",
            "PhysProof",
        ],
        capture_output=True,
        text=True,
    )
    if res.returncode != 0:
        violations["forward_scoped_git_diff"].append(f"git diff {base_ref!r} failed: {res.stderr.strip()[:200]}")
        return
    added_lines: dict[str, set[int]] = defaultdict(set)
    cur_file = ""
    for line in res.stdout.splitlines():
        if line.startswith("+++ b/"):
            cand = line[6:].strip()
            cur_file = cand if cand.endswith(".lean") else ""
        elif cur_file and line.startswith("@@ "):
            mh = DIFF_HUNK_RE.match(line)
            if mh:
                start = int(mh.group(1))
                count = int(mh.group(2)) if mh.group(2) is not None else 1
                for ln in range(start, start + count):
                    added_lines[cur_file].add(ln)
    for rel, lines_set in sorted(added_lines.items()):
        p = repo / rel
        if not p.is_file() or not lines_set:
            continue
        src = p.read_text(encoding="utf-8", errors="replace")
        _, code_only = lex_lean(src)
        for ln, kind, raw in find_unscoped_simp_hits(code_only):
            if ln in lines_set:
                violations["forward_unscoped_simp"].append(
                    f"{rel}:{ln}: newly added unscoped `simp` ({kind}: `{raw}`) — use `scoped` or `local`"
                )
        for ln, raw in find_unscoped_instance_hits(code_only):
            if ln in lines_set:
                violations["forward_unscoped_instance"].append(
                    f"{rel}:{ln}: newly added unscoped `instance` (`{raw}`) — use `scoped` or `local` (note: `private instance` is global in Lean 4)"
                )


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


# `--` comments in Lean files of our own, as of 2026-12-25. The number may only fall. ThirdParty/ keeps its authors' comments.
NARRATION_COMMENT_CEILING = {
    "PhysProof/Algebra/LieGroup/CompactSimple.lean": 5,
    "PhysProof/Algebra/LieGroup/E8GeckContravariantForm.lean": 3,
    "PhysProof/Analysis/UnboundedOperator/StonesTheorem.lean": 1,
}
# The limits of PhysProof/Util/HeadlineScope.lean and PhysTagAttribute.lean. Lean finds a longer text only in the root build,
# after about two hours.
HEADLINE_TEXT_LIMITS = {"grade": 60, "source": 200, "not_verified": 160}
TAG_COMMENT_LIMIT = 24
_LEAN_STR = r'"((?:[^"\\]|\\.|\\\n)*)"'
_HEADLINE_FIELD_RE = re.compile(r"\((grade|source|not_verified)\s*:=\s*(?:[a-z_]+\s+)?" + _LEAN_STR, re.S)
_TAG_COMMENT_RE = re.compile(r'^add_to_(?:phys_tag "PP-\d{4}"|lit_ref \S+ "[^"\n]*") ' + _LEAN_STR, re.M)
_LEAN_ESCAPE_RE = re.compile(r"\\(\n\s*|.)", re.S)


def check_headline_texts(rel: str, src: str, violations: dict[str, list[str]]) -> None:
    """Text lengths that Lean itself checks, but only in the root build."""
    if "/Validation/" not in rel:
        return

    def report(m: re.Match[str], text: str, name: str, limit: int) -> None:
        text = _LEAN_ESCAPE_RE.sub(lambda e: "" if e.group(1).startswith("\n") else e.group(1), text)
        if len(text) > limit:
            ln = src.count("\n", 0, m.start()) + 1
            violations["headline_text_length"].append(f"{rel}:{ln}: {name} has {len(text)} characters, at most {limit} are allowed")

    for m in _HEADLINE_FIELD_RE.finditer(src):
        report(m, m.group(2), f"`{m.group(1)}` text", HEADLINE_TEXT_LIMITS[m.group(1)])
    for m in _TAG_COMMENT_RE.finditer(src):
        report(m, m.group(1), "tag or reference comment", TAG_COMMENT_LIMIT)


def check_file(
    rel: str,
    src: str,
    protected_apache: set[str],
    violations: dict[str, list[str]],
) -> str:
    """Add the violations of one file to `violations`. Returns its code with comments and strings blanked out."""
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
        else:
            full_md_len = first_md.end_idx - first_md.start_idx
            body_clean = first_md.body.strip()
            if full_md_len > 240:
                violations["module_docstring"].append(
                    f"{rel}:{first_md.start_line}: 1-line `/-! ... -/` exceeds 240 chars ({full_md_len} chars)"
                )
            if " — " not in body_clean:
                violations["module_docstring"].append(
                    f"{rel}:{first_md.start_line}: [Gate 12b] 1-line `/-!` must follow `Title — Summary.` with ` — ` em-dash separator"
                )
            else:
                md_title, md_summ = body_clean.split(" — ", 1)
                md_title = md_title.strip()
                md_summ = md_summ.strip()
                if not md_title or len(md_title.split()) > 12:
                    violations["module_docstring"].append(
                        f"{rel}:{first_md.start_line}: [Gate 12b] header title must be 1–12 words (`{md_title[:50]}`)"
                    )
                if not md_summ.endswith(".") or md_summ.endswith("?."):
                    violations["module_docstring"].append(
                        f"{rel}:{first_md.start_line}: [Gate 12b] header summary must end with `.` (not `?` or fragment)"
                    )
                if HEADER_DANGLING_WORD_RE.search(md_summ):
                    violations["module_docstring"].append(
                        f"{rel}:{first_md.start_line}: [Gate 12b] header summary ends on a dangling preposition/conjunction/article"
                    )
                if HEADER_PREMISE_SETUP_RE.match(md_summ):
                    violations["module_docstring"].append(
                        f"{rel}:{first_md.start_line}: [Gate 12b] header summary starts with variable-setup opener instead of theorem summary"
                    )
                if md_summ.count("`") % 2 == 1:
                    violations["module_docstring"].append(
                        f"{rel}:{first_md.start_line}: [Gate 12b] header summary has unbalanced backtick"
                    )

    # 3. Zero non-#guard_msgs / non-@[env_linter] `/--` docstrings
    if rel not in DOCSTRING_TEST_FIXTURE_ALLOWLIST:
        for b in blocks:
            if b.kind == "decldoc" and b.depth == 1:
                if not _is_guarded_or_env_linter_docstring(code_only, b.end_idx):
                    violations["stray_decl_docstring"].append(
                        f"{rel}:{b.start_line}: non-#guard_msgs `/-- ... -/` docstring"
                    )

    # 3b. No `--` narration comments
    if rel.startswith("PhysProof/") and not rel.startswith("PhysProof/ThirdParty/"):
        src_lines = src.splitlines()
        masked = code_only.splitlines()
        inside = [(b.start_idx, b.end_idx) for b in blocks]
        hits, pos = [], 0
        for ln, line in enumerate(src_lines, 1):
            at = line.find("--")
            while at >= 0:
                here = pos + at
                if not line[at - 1 : at + 2].startswith("/-") and not any(a <= here < b for a, b in inside):
                    if not masked[ln - 1][at:].strip():
                        hits.append(ln)
                    break
                at = line.find("--", at + 2)
            pos += len(line) + 1
        if len(hits) > NARRATION_COMMENT_CEILING.get(rel, 0):
            violations["narration_comment"].extend(f"{rel}:{ln}: `--` comment; say it in the header or in the page" for ln in hits)

    # 3c. Text limits of headlines and tags
    check_headline_texts(rel, src, violations)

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
        for m in find_all(rx, target):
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
        for m in find_all(rx, target):
            ln = target.count("\n", 0, m.start()) + 1
            violations["pii_or_secret"].append(f"{rel}:{ln}: [{label}] `{m.group(0)[:40]}`")

    # 9. Zero unpinned compiler/kernel escape hatches (backtick-masked, guillemet-normalized code_only view)
    code_scan = mask_backtick_names(code_only).replace("«", "").replace("»", "")
    code_no_aesop = mask_aesop_unsafe(code_scan)
    for label, rx in ZERO_ESCAPE_HATCH_PATTERNS:
        if label == "modifyEnv" and rel in MODIFY_ENV_TCB_ALLOWLIST:
            continue
        target = code_no_aesop if label == "unsafe" else code_scan
        for m in find_all(rx, target):
            pos = m.start("kw") if "kw" in rx.groupindex else m.start()
            tok = (m.group("kw") if "kw" in rx.groupindex else m.group(0)).strip()
            ln = target.count("\n", 0, pos) + 1
            violations["escape_hatch"].append(
                f"{rel}:{ln}: forbidden escape hatch `{label}` (`{tok}`)"
            )

    # 9b. Ban elaborator-time IO / metaprogramming hooks outside the TCB allowlist
    if rel not in META_IO_TCB_ALLOWLIST:
        for label, rx in NON_TCB_META_IO_PATTERNS:
            for m in find_all(rx, code_scan):
                ln = code_scan.count("\n", 0, m.start()) + 1
                violations["non_tcb_meta_io"].append(
                    f"{rel}:{ln}: forbidden non-TCB elaborator/IO hook `{label}` (`{m.group(0).strip()}`)"
                )
        if rel not in EVAL_LEGACY_ALLOWLIST:
            for m in find_all(EVAL_CMD_RE, code_scan):
                ln = code_scan.count("\n", 0, m.start()) + 1
                violations["non_tcb_meta_io"].append(
                    f"{rel}:{ln}: forbidden non-TCB `#eval` compile-time execution hook"
                )

    nd_matches = list(find_all(NATIVE_DECIDE_RE, code_scan))
    if nd_matches:
        pinned = NATIVE_DECIDE_PINNED_COUNTS.get(rel, 0)
        if len(nd_matches) > pinned:
            first_ln = code_scan.count("\n", 0, nd_matches[0].start()) + 1
            violations["unpinned_native_decide"].append(
                f"{rel}:{first_ln}: {len(nd_matches)} `native_decide` hit(s) exceeds pinned ceiling {pinned}"
            )
    return code_only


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
            m_pre = PRELUDE_HEADER_RE.search(scan_code.replace("«", "").replace("»", ""))
            if m_pre:
                ln = scan_code.count("\n", 0, m_pre.start("kw")) + 1
                violations["lakefile_escape_hatch"].append(
                    f"{rel}:{ln}: forbidden lakefile token `prelude` (`{m_pre.group('kw')}`)"
                )
        else:
            scan_code = re.sub(r"#[^\n]*", lambda m: " " * len(m.group(0)), src)
        for label, rx in LAKEFILE_FORBIDDEN_PATTERNS:
            for m in find_all(rx, scan_code):
                ln = scan_code.count("\n", 0, m.start()) + 1
                violations["lakefile_escape_hatch"].append(
                    f"{rel}:{ln}: forbidden lakefile token `{label}` (`{m.group(0).strip()}`)"
                )
        src_no_urls = URL_SPAN_RE.sub(lambda m: " " * len(m.group(0)), src)
        for label, rx in PII_PATTERNS:
            target = src_no_urls if label in ("macOS home path", "Linux home path") else src
            for m in find_all(rx, target):
                ln = target.count("\n", 0, m.start()) + 1
                violations["pii_or_secret"].append(f"{rel}:{ln}: [{label}] `{m.group(0)[:40]}`")
    return scanned


def _shard_gate_files(repo: Path) -> list[Path]:
    shards_dir = repo / "PhysProof" / "Validation" / "Shards"
    if not shards_dir.is_dir():
        return []
    return sorted(shards_dir.glob("*Gates.lean"))


def check_trust_md_parity(repo: Path, violations: dict[str, list[str]]) -> None:
    """Verify TRUST.md headline counts match HeadlineScopeLedger.lean (+ any sharded gate roots)."""
    trust_p = repo / "TRUST.md"
    ledger_p = repo / "PhysProof" / "Validation" / "HeadlineScopeLedger.lean"
    if not trust_p.is_file() or not ledger_p.is_file():
        return
    trust_txt = trust_p.read_text(encoding="utf-8", errors="replace")

    ledger_total = 0
    ledger_grades = {g: 0 for g in ("whole", "clauses", "special_case", "conditional_on", "toy_model", "refutes")}
    for src_p in [ledger_p, *_shard_gate_files(repo)]:
        src_txt = src_p.read_text(encoding="utf-8", errors="replace")
        rel_lbl = src_p.relative_to(repo).as_posix()
        m_count = re.search(r"assert_headline_scope_count\s+(\d+)", src_txt)
        if not m_count:
            violations["trust_md_parity"].append(f"{rel_lbl}: missing `assert_headline_scope_count`")
            return
        file_total = int(m_count.group(1))
        active = re.split(r"/--\r?\nerror:", src_txt.split("assert_headline_scope_count")[0])[0]
        file_grades = {
            g: len(re.findall(rf"\(grade\s*:=\s*{g}\b", active))
            for g in ("whole", "clauses", "special_case", "conditional_on", "toy_model", "refutes")
        }
        other_grades_total = sum(
            len(re.findall(rf"\(grade\s*:=\s*{g}\b", active))
            for g in ("more_general", "statement_only")
        )
        if sum(file_grades.values()) + other_grades_total != file_total:
            violations["trust_md_parity"].append(
                f"{rel_lbl}: sum of grades ({sum(file_grades.values()) + other_grades_total}) "
                f"!= assert_headline_scope_count {file_total}"
            )
        ledger_total += file_total
        for g in ledger_grades:
            ledger_grades[g] += file_grades[g]

    def _opt_int(match: re.Match[str], idx: int) -> int:
        return int(match.group(idx)) if (match.lastindex or 0) >= idx and match.group(idx) is not None else 0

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
        "special_case": _opt_int(m_trust, 4),
        "conditional_on": int(m_trust.group(5)),
        "toy_model": int(m_trust.group(6)),
        "refutes": _opt_int(m_trust, 7),
    }
    if t_total != ledger_total or t_grades != ledger_grades:
        violations["trust_md_parity"].append(
            f"TRUST.md headline parity drift: TRUST.md has {t_total} ({t_grades}) "
            f"vs HeadlineScopeLedger.lean {ledger_total} ({ledger_grades})"
        )

    # The README used to hold the full ledger; it is now in docs/ATLAS.md. One of them has to have it,
    # and every copy has to be right.
    copies = []
    for rel in ("README.md", "docs/ATLAS.md"):
        page = repo / rel
        if page.is_file():
            m_page = README_HEADLINE_RE.search(page.read_text(encoding="utf-8", errors="replace"))
            if m_page:
                copies.append((rel, m_page))
    if not copies and (repo / "README.md").is_file():
        violations["readme_md_parity"].append(
            "README.md or docs/ATLAS.md: missing parseable `Complete N-Headline Graded Scope Ledger` summary matching `HeadlineScopeLedger.lean`"
        )
    for rel, m_page in copies:
        p_total = int(m_page.group(1))
        p_grades = {
            "whole": int(m_page.group(2)),
            "clauses": int(m_page.group(3)),
            "special_case": _opt_int(m_page, 4),
            "conditional_on": int(m_page.group(5)),
            "toy_model": int(m_page.group(6)),
            "refutes": _opt_int(m_page, 7),
        }
        if p_total != ledger_total or p_grades != ledger_grades:
            violations["readme_md_parity"].append(
                f"{rel} headline parity drift: {rel} has {p_total} ({p_grades}) "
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


def vendor_tree_digest(file_hashes: dict[str, str]) -> str:
    """One checksum for a folder, from the path and the SHA-256 of each Lean file, in the format of `sha256sum`."""
    return hashlib.sha256("".join(f"{file_hashes[k]}  {k}\n" for k in sorted(file_hashes)).encode("utf-8")).hexdigest()


def load_vendor_exceptions(
    repo: Path,
    violations: dict[str, list[str]],
    lists: dict[str, tuple[str, int]] | None = None,
    list_dir: Path | None = None,
) -> dict[str, dict[str, int]]:
    """The hits that named vendored files may have: path in the repository -> rule -> number of matches.

    A folder gets none of them unless its list is complete, Lean's kernel accepted the proof with the
    standard axioms only, and every Lean file of the folder is unchanged since then.
    """
    allowed: dict[str, dict[str, int]] = {}
    for tree, (name, count) in (VENDOR_EXCEPTION_LISTS if lists is None else lists).items():
        tdir = repo / tree
        if not tdir.is_dir():
            continue
        try:
            doc = json.loads(((list_dir or VENDOR_EXCEPTION_DIR) / name).read_text(encoding="utf-8"))
            files, kernel = doc["files"], doc["kernel_check"]
            problems = []
            if doc["tree"] != tree:
                problems.append(f"the list is for `{doc['tree']}`")
            if len(files) != count:
                problems.append(f"the list names {len(files)} files, {count} are allowed")
            bad_rules = sorted({
                r for path, f in files.items()
                for r in set(f["rules"]) - VENDOR_EXCEPTION_RULES - VENDOR_CHANCE_LETTERS.get(f"{tree}/{path}", frozenset())
            })
            if bad_rules:
                problems.append(f"rules that no list may relax: {', '.join(bad_rules)}")
            if kernel["accepted"] is not True:
                problems.append("Lean's kernel has not accepted the proof yet")
            if not kernel["axioms"] or not set(kernel["axioms"]) <= STANDARD_AXIOMS:
                problems.append("the main theorem must rest on Lean's three standard axioms only")
            hashes = {
                p.relative_to(tdir).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                for p in tdir.rglob("*.lean")
                if ".lake" not in p.parts
            }
            for path, entry in sorted(files.items()):
                if hashes.get(path) != entry["sha256"]:
                    problems.append(f"`{path}` is missing or differs from its checksum")
            if len(hashes) != kernel["files"] or vendor_tree_digest(hashes) != kernel["tree_sha256"]:
                problems.append("the folder is not the one that Lean's kernel checked")
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
            problems = [f"the list can't be read ({type(exc).__name__}: {exc})"]
        if problems:
            violations["vendor_exception"].extend(f"{tree}/: {msg}" for msg in problems)
            continue
        for path, entry in files.items():
            allowed[f"{tree}/{path}"] = dict(entry["rules"])
    return allowed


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

    exceptions = load_vendor_exceptions(repo, violations)
    scanned = 0
    sorry_by_tree: dict[str, int] = defaultdict(int)
    for p in sorted(vendor_root.rglob("*.lean")):
        if ".lake" in p.parts:
            continue
        scanned += 1
        rel = p.relative_to(repo).as_posix()
        src = p.read_text(encoding="utf-8", errors="replace")
        _, code_only = lex_lean(src)
        code_scan = mask_backtick_names(code_only).replace("«", "").replace("»", "")
        src_no_urls = URL_SPAN_RE.sub(lambda m: " " * len(m.group(0)), src)

        # 1. Zero PII / local paths / secrets
        for label, rx in PII_PATTERNS:
            target = src_no_urls if label in ("macOS home path", "Linux home path") else src
            for m in find_all(rx, target):
                ln = target.count("\n", 0, m.start()) + 1
                violations["vendor_pii_or_secret"].append(f"{rel}:{ln}: [{label}] `{m.group(0)[:40]}`")

        # 2. Zero forbidden escape hatches, zero meta/IO/#eval hooks & zero native_decide in vendor/
        code_no_aesop = mask_aesop_unsafe(code_scan)
        expected = exceptions.get(rel, {})
        for label, rx in ZERO_ESCAPE_HATCH_PATTERNS:
            target = code_no_aesop if label == "unsafe" else code_scan
            hits = list(find_all(rx, target))
            if hits and len(hits) == expected.get(label):
                continue
            for m in hits:
                pos = m.start("kw") if "kw" in rx.groupindex else m.start()
                tok = (m.group("kw") if "kw" in rx.groupindex else m.group(0)).strip()
                ln = target.count("\n", 0, pos) + 1
                violations["vendor_escape_hatch"].append(
                    f"{rel}:{ln}: forbidden escape hatch `{label}` in vendor/ (`{tok}`)"
                )
        for label, rx in NON_TCB_META_IO_PATTERNS:
            hits = list(find_all(rx, code_scan))
            if hits and len(hits) == expected.get(label):
                continue
            for m in hits:
                ln = code_scan.count("\n", 0, m.start()) + 1
                violations["vendor_meta_io"].append(
                    f"{rel}:{ln}: forbidden elaborator/IO hook `{label}` in vendor/ (`{m.group(0).strip()}`)"
                )
        for m in find_all(EVAL_CMD_RE, code_scan):
            ln = code_scan.count("\n", 0, m.start()) + 1
            violations["vendor_meta_io"].append(
                f"{rel}:{ln}: forbidden `#eval` compile-time execution hook in vendor/"
            )
        nd_matches = list(find_all(NATIVE_DECIDE_RE, code_scan))
        if nd_matches:
            first_ln = code_scan.count("\n", 0, nd_matches[0].start()) + 1
            violations["vendor_native_decide"].append(
                f"{rel}:{first_ln}: {len(nd_matches)} `native_decide` hit(s) forbidden in vendor/"
            )

        # 3. Sub-license purity & per-tree vendored sorry ceiling ratchet
        parts = rel.split("/")
        tree_key = f"vendor/{parts[1]}" if len(parts) >= 2 else ""
        sorry_hits = sum(1 for _ in find_all(SORRY_TOKEN_RE, code_scan))
        if sorry_hits:
            sorry_by_tree[tree_key] += sorry_hits
        tree_meta = registered.get(tree_key)
        if tree_meta and str(tree_meta.get("license") or "").strip().lower() == "apache-2.0":
            for label, rx in APACHE_FORBIDDEN_SUBLICENSE_PATTERNS:
                hits = list(rx.finditer(src))
                if hits and len(hits) != expected.get(label):
                    ln = src.count("\n", 0, hits[0].start()) + 1
                    violations["vendor_sublicense_mismatch"].append(
                        f"{rel}:{ln}: unexpected `{label}` inside pure Apache-2.0 tree `{tree_key}`"
                    )

    for tree_key, total_sorrys in sorted(sorry_by_tree.items()):
        ceiling = VENDOR_SORRY_PINNED_CEILINGS.get(tree_key, 0)
        if total_sorrys > ceiling:
            violations["vendor_sorry_ceiling"].append(
                f"{tree_key}/: {total_sorrys} `sorry` token(s) exceeds pinned ceiling {ceiling}"
            )
    return scanned


def check_all_lean_barrel(repo: Path, violations: dict[str, list[str]]) -> None:
    """Enforce `PhysProof.lean` 3-line contract & `PhysProof/All.lean` sorted barrel completeness."""
    all_p = repo / "PhysProof" / "All.lean"
    root_gates_p = repo / "PhysProof" / "Validation" / "RootGates.lean"
    if not all_p.is_file() and not root_gates_p.is_file():
        return

    root_p = repo / "PhysProof.lean"
    if root_p.is_file():
        root_lines = root_p.read_text(encoding="utf-8", errors="replace").splitlines()
        if len(root_lines) != 3 or root_lines[0].strip() != "import PhysProof.Validation.RootGates":
            violations["barrel_completeness"].append(
                f"PhysProof.lean: must remain exact 3 lines importing `PhysProof.Validation.RootGates` (found {len(root_lines)} lines)"
            )

    if not all_p.is_file():
        violations["barrel_completeness"].append("PhysProof/All.lean: missing root barrel file")
        return

    all_txt = all_p.read_text(encoding="utf-8", errors="replace")
    _, all_code = lex_lean(all_txt)
    imported_mods = [
        m.group(1).replace("«", "").replace("»", "")
        for m in re.finditer(r"^[ \t]*(?:public\s+)?import\s+([^\s]+)", all_code, re.MULTILINE)
    ]
    if imported_mods != sorted(imported_mods):
        violations["barrel_completeness"].append(
            "PhysProof/All.lean: imports must be strictly sorted alphabetically"
        )
    if len(imported_mods) != len(set(imported_mods)):
        violations["barrel_completeness"].append(
            "PhysProof/All.lean: duplicate module imports detected"
        )

    shard_files = _shard_gate_files(repo)
    shard_excluded = {p.relative_to(repo).as_posix() for p in shard_files}
    excluded = {"PhysProof/All.lean", "PhysProof/Validation/RootGates.lean"} | shard_excluded
    disk_mods = sorted(
        p.relative_to(repo).as_posix()[:-5].replace("/", ".")
        for p in (repo / "PhysProof").rglob("*.lean")
        if ".lake" not in p.parts and p.relative_to(repo).as_posix() not in excluded
    )
    imp_set = set(imported_mods)
    disk_set = set(disk_mods)

    shard_imp_set: set[str] = set()
    required_shard_gates = (
        "assert_pure_kernel",
        "assert_vendored_axiom_inventory_matches_env",
        "assert_vendored_openai_pi_exponent_zero_sorry",
        "#lint only ",
        "#probe_headline_premises",
    )
    for sp in shard_files:
        srel = sp.relative_to(repo).as_posix()
        stxt = sp.read_text(encoding="utf-8", errors="replace")
        _, scode = lex_lean(stxt)
        for gate in required_shard_gates:
            if gate not in scode:
                violations["barrel_completeness"].append(
                    f"{srel}: sharded verification root missing mandatory gate `{gate}`"
                )
        s_imps = [
            m.group(1).replace("«", "").replace("»", "")
            for m in re.finditer(r"^[ \t]*(?:(?:public|meta)\s+)*import\s+(?:all\s+)?(PhysProof\.[^\s]+)", scode, re.MULTILINE)
        ]
        if len(s_imps) != len(set(s_imps)):
            violations["barrel_completeness"].append(f"{srel}: duplicate PhysProof imports detected")
        for smod in s_imps:
            if smod not in disk_set:
                violations["barrel_completeness"].append(
                    f"{srel}: imported module `{smod}` does not exist on disk"
                )
            shard_imp_set.add(smod)

    orphaned = sorted(disk_set - (imp_set | shard_imp_set))
    stale = sorted(imp_set - disk_set)
    for mod in orphaned:
        violations["barrel_completeness"].append(
            f"PhysProof/All.lean: orphaned module on disk missing from All.lean or Validation/Shards/*Gates.lean (`{mod}` — would bypass root gates!)"
        )
    for mod in stale:
        violations["barrel_completeness"].append(
            f"PhysProof/All.lean: imported module `{mod}` does not exist on disk"
        )


MAX_NANODA_COMPAT_LEAN_MINOR = (4, 37)
TOOLCHAIN_VERSION_RE = re.compile(r"leanprover/lean4:v(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9_.-]+)?")


def check_lean_toolchain_compat_text(text: str) -> str | None:
    """Block Lean >= v4.38.0 bumps until nanoda_lib implements NDJSON format 3.2.0."""
    m = TOOLCHAIN_VERSION_RE.search(text.strip())
    if not m:
        return f"lean-toolchain: unrecognized Lean toolchain format ({text.strip()!r})"
    major, minor, patch = int(m.group(1)), int(m.group(2)), int(m.group(3))
    if (major, minor) > MAX_NANODA_COMPAT_LEAN_MINOR:
        return (
            f"lean-toolchain: v{major}.{minor}.{patch} emits lean4export format 3.2.0 "
            f"(byteArrayVal + 5 inductive flags), unsupported by pinned nanoda_lib 0.4.33 "
            f"(max supported <= v{MAX_NANODA_COMPAT_LEAN_MINOR[0]}.{MAX_NANODA_COMPAT_LEAN_MINOR[1]}.x)"
        )
    return None


def check_lean_toolchain_compat(repo: Path, violations: dict[str, list[str]]) -> None:
    tc = repo / "lean-toolchain"
    if not tc.is_file():
        return
    err = check_lean_toolchain_compat_text(tc.read_text(encoding="utf-8", errors="replace"))
    if err:
        violations["toolchain_nanoda_compat"].append(err)


def run_self_test() -> None:
    """Built-in positive & adversarial negative-control lexer tests (incl. lean4#17202)."""
    clean_src = (
        "import Lean\n\n"
        "/-! Clean Module — Negative control for escape-hatch ratchet. -/\n\n"
        "-- prelude mkEmptyEnvironment Kernel.Environment toKernelEnv enableInitializersExecution\n"
        "/- nested /- prelude unsafe implemented_by -/ csimp -/\n"
        "def prelude := 42\n"
        "def prelude' := prelude\n"
        "def nameLits := (`native_decide, `Lean.ofReduceBool, `mkEmptyEnvironment, `Kernel.Environment.addDecl)\n"
        'def strLit := "prelude mkEmptyEnvironment Kernel.Environment toKernelEnv unsafeHelper"\n'
        "@[aesop norm unsafe apply] theorem ok : True := trivial\n"
    )
    v_clean: dict[str, list[str]] = defaultdict(list)
    check_file("PhysProof/ThirdParty/Clean.lean", clean_src, set(), v_clean)
    assert not v_clean, f"False positive on clean sample: {dict(v_clean)}"

    # Adversarial zero-ceiling escape hatches MUST fail closed
    for label, full_src in [
        ("implemented_by", "/-! Bad. -/\n@[implemented_by fastImpl] def f : Nat := 0\n"),
        ("csimp", "/-! Bad. -/\n@[csimp] theorem t : 0 = 0 := rfl\n"),
        ("@[extern]", '/-! Bad. -/\n@[extern "c_fn"] opaque g : Nat -> Nat\n'),
        ("debug.skipKernelTC", "/-! Bad. -/\nset_option debug.skipKernelTC true\n"),
        ("trustedArith", "/-! Bad. -/\ntheorem a : True := by exact trustedArith\n"),
        ("unsafe", "/-! Bad. -/\nunsafe def bad : Nat := 0\n"),
        ("bv_decide", "/-! Bad. -/\ntheorem b : True := by bv_decide\n"),
        ("ofReduceBool/ofReduceNat/trustCompiler", "/-! Bad. -/\ndef x := Lean.ofReduceBool\n"),
        ("addDeclCore", "/-! Bad. -/\ndef z := env.addDeclCore 0 d none false\n"),
        ("doCheck := false", "/-! Bad. -/\ndef z := f (doCheck := false)\n"),
        ("setEnv", "/-! Bad. -/\ndef s := MonadEnv.setEnv env\n"),
        ("modifyEnv", "/-! Bad. -/\ndef m := MonadEnv.modifyEnv f\n"),
        ("sorryAx", "/-! Bad. -/\ndef a := sorryAx Prop false\n"),
        ("prelude", "prelude\n/-! lean4#17202 empty-env header. -/\ninductive Bool.true.{u} : Type (u + 1)\n"),
        ("prelude", "/-! Doc before prelude. -/\nprelude\ninductive Bool.true.{u} : Type (u + 1)\n"),
        ("prelude", "module prelude\n/-! Lean 4.36 module prelude header. -/\ninductive Bool.true.{u} : Type (u + 1)\n"),
        ("prelude", "\ufeffprelude\n/-! BOM prelude header. -/\ninductive Bool.true.{u} : Type (u + 1)\n"),
        ("mkEmptyEnvironment", "/-! lean4#17202 side env. -/\ndef e := Lean.mkEmptyEnvironment\n"),
        ("Kernel.Environment/toKernelEnv", "/-! lean4#17202 kernel addDecl. -/\ndef k := Kernel.Environment.addDecl e {} d\n"),
        ("Kernel.Environment/toKernelEnv", "/-! lean4#17202 toKernelEnv. -/\ndef k := env.toKernelEnv\n"),
        ("enableInitializersExecution", "/-! Init hook. -/\ndef e := Lean.enableInitializersExecution\n"),
    ]:
        v_bad: dict[str, list[str]] = defaultdict(list)
        check_file("PhysProof/Bad.lean", full_src, set(), v_bad)
        hits = v_bad.get("escape_hatch", [])
        assert any(f"`{label}`" in h for h in hits), f"Self-test missed `{label}`: {dict(v_bad)}"

    # Gate 12b 1-line header crispness negative controls
    for hdr_case, bad_hdr in [
        ("missing_emdash", "/-! Missing em dash separator. -/\ndef x := 1\n"),
        ("question_mark", "/-! Title — Does this end in a question? -/\ndef x := 1\n"),
        ("dangling_word", "/-! Title — Proves positivity of the operator in. -/\ndef x := 1\n"),
        ("premise_setup", "/-! Title — Let H be a separable complex Hilbert space. -/\ndef x := 1\n"),
    ]:
        v_hdr: dict[str, list[str]] = defaultdict(list)
        check_file("PhysProof/BadHeader.lean", bad_hdr, set(), v_hdr)
        assert v_hdr.get("module_docstring"), f"Gate 12b missed `{hdr_case}`: {dict(v_hdr)}"

    for label, rel, bad in [
        ("narration_comment", "PhysProof/Bad.lean", "/-! Title — Summary. -/\ndef x := 1 -- the first value\n"),
        ("headline_text_length", "PhysProof/Validation/Bad.lean", '/-! Title — Summary. -/\nheadline_scope X\n  (grade := clauses "' + "a" * 61 + '")\n'),
        ("headline_text_length", "PhysProof/Validation/Bad.lean", '/-! Title — Summary. -/\nadd_to_lit_ref BIB "K" "' + "a" * 25 + '" X\n'),
    ]:
        v_new: dict[str, list[str]] = defaultdict(list)
        check_file(rel, bad, set(), v_new)
        assert v_new.get(label), f"Self-test missed `{label}`"

    # Gate G0-1: Lean >= v4.38.0 toolchain compatibility ratchet for nanoda_lib 0.4.33 (format 3.1.0)
    assert check_lean_toolchain_compat_text("leanprover/lean4:v4.37.0\n") is None
    assert check_lean_toolchain_compat_text("leanprover/lean4:v4.37.2-rc1\n") is None
    assert check_lean_toolchain_compat_text("leanprover/lean4:v4.38.0\n") is not None
    assert check_lean_toolchain_compat_text("leanprover/lean4:v4.38.0-rc1\n") is not None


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
    parser.add_argument(
        "--files", nargs="+", metavar="FILE",
        help="Check only these Lean files (paths in the repository) plus the lists and counts. Seconds instead of a minute, for work in progress",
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
    parser.add_argument(
        "--check-immutable-stdin0",
        action="store_true",
        help="Read NUL-delimited repo-relative changed paths from stdin and check IMMUTABLE_PATHS quarantine",
    )
    parser.add_argument(
        "--git-diff",
        dest="git_diff",
        help="Forward-only scoped ratchet: reject newly added unscoped `@[simp]`, `attribute [simp]`, `instance`, or `private instance` lines vs <base>",
    )
    parser.add_argument(
        "--self-test",
        action="store_true",
        help="Run built-in positive/negative lexer escape-hatch self-tests before scanning",
    )
    parser.add_argument(
        "--self-test-only",
        action="store_true",
        help="Run built-in positive/negative lexer escape-hatch self-tests and exit without scanning a repo",
    )
    args = parser.parse_args()

    if args.self_test or args.self_test_only:
        run_self_test()
        if args.self_test_only:
            print("Lean hygiene gate self-test PASSED cleanly.")
            return 0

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
    if args.files:
        lean_files = [(repo / f).resolve() for f in args.files]
        missing = [str(p) for p in lean_files if not p.is_file()]
        if missing:
            print(f"ERROR: no such file: {', '.join(missing)}", file=sys.stderr)
            return 2

    violations: dict[str, list[str]] = defaultdict(list)
    unscoped_at_simp_all = 0
    unscoped_at_simp_non_tp = 0
    unscoped_attr_simp_all = 0
    unscoped_attr_simp_non_tp = 0
    for p in lean_files:
        rel = p.relative_to(repo).as_posix()
        src = p.read_text(encoding="utf-8", errors="replace")
        code_only = check_file(rel, src, protected_apache, violations)
        for _ln, kind, _raw in find_unscoped_simp_hits(code_only):
            if kind == "at":
                unscoped_at_simp_all += 1
                if not rel.startswith("PhysProof/ThirdParty/"):
                    unscoped_at_simp_non_tp += 1
            else:
                unscoped_attr_simp_all += 1
                if not rel.startswith("PhysProof/ThirdParty/"):
                    unscoped_attr_simp_non_tp += 1

    if unscoped_at_simp_all > UNSCOPED_AT_SIMP_ALL_CEILING:
        violations["unscoped_simp_ceiling"].append(
            f"unscoped `@[simp]` count {unscoped_at_simp_all} exceeds pinned ceiling {UNSCOPED_AT_SIMP_ALL_CEILING} (all)"
        )
    if unscoped_at_simp_non_tp > UNSCOPED_AT_SIMP_NON_TP_CEILING:
        violations["unscoped_simp_ceiling"].append(
            f"unscoped `@[simp]` count {unscoped_at_simp_non_tp} exceeds pinned ceiling {UNSCOPED_AT_SIMP_NON_TP_CEILING} (non-ThirdParty)"
        )
    if unscoped_attr_simp_all > UNSCOPED_ATTR_SIMP_ALL_CEILING:
        violations["unscoped_simp_ceiling"].append(
            f"unscoped `attribute [simp]` count {unscoped_attr_simp_all} exceeds pinned ceiling {UNSCOPED_ATTR_SIMP_ALL_CEILING} (all)"
        )
    if unscoped_attr_simp_non_tp > UNSCOPED_ATTR_SIMP_NON_TP_CEILING:
        violations["unscoped_simp_ceiling"].append(
            f"unscoped `attribute [simp]` count {unscoped_attr_simp_non_tp} exceeds pinned ceiling {UNSCOPED_ATTR_SIMP_NON_TP_CEILING} (non-ThirdParty)"
        )

    if args.git_diff:
        check_git_diff_scoped_ratchet(repo, args.git_diff, violations)

    check_all_lean_barrel(repo, violations)
    check_lakefiles(repo, violations)
    check_lean_toolchain_compat(repo, violations)
    check_trust_md_parity(repo, violations)
    vendored_trees = check_third_party_manifest(repo, violations)
    vendor_files_scanned = 0
    if args.vendor_audit:
        vendor_files_scanned = check_vendor_tree(repo, vendored_trees, violations)

    changed_to_check: list[str] = []
    if args.check_immutable_paths is not None:
        changed_to_check.extend(args.check_immutable_paths)
    if args.check_immutable_stdin0:
        raw_in = sys.stdin.buffer.read()
        for part in raw_in.split(b"\x00"):
            if part:
                changed_to_check.append(part.decode("utf-8", errors="strict"))
    for ch in changed_to_check:
        try:
            if is_immutable_path(ch):
                violations["immutable_path_violation"].append(
                    f"{ch}: quarantined under IMMUTABLE_PATHS (autonomous modification forbidden)"
                )
        except ValueError as exc:
            violations["immutable_path_violation"].append(f"{ch}: invalid path ({exc})")

    dt = time.perf_counter() - t0
    total = sum(len(v) for v in violations.values())
    counts = {k: len(v) for k, v in sorted(violations.items())}

    if args.json_out:
        report: dict[str, Any] = {
            "files_scanned": len(lean_files),
            "vendor_files_scanned": vendor_files_scanned,
            "protected_apache_count": len(protected_apache),
            "unscoped_at_simp_all": unscoped_at_simp_all,
            "unscoped_at_simp_non_tp": unscoped_at_simp_non_tp,
            "unscoped_attr_simp_all": unscoped_attr_simp_all,
            "unscoped_attr_simp_non_tp": unscoped_attr_simp_non_tp,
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
