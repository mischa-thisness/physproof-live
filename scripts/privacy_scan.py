#!/usr/bin/env python3
"""Zero-PII, zero-hardcoded-path, and zero-secret repository scanner for physproof-live."""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SKIP_DIRS = {
    ".git",
    "node_modules",
    "target",
    ".cloudflare",
    ".wrangler",
    "dist",
    "__pycache__",
    "_physproof_src",
    "_physproof_system_src",
    "_physproof_forge_src",
    "_fresh",
    "_lake_src",
}

SKIP_EXTS = {".wasm", ".bin", ".woff2", ".png", ".jpg", ".ico", ".lock", ".pyc"}

PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    # JSON and source code double each backslash.
    ("Windows user home path", re.compile(r"[A-Za-z]:\\+Users\\+[^\\\s\"']+", re.IGNORECASE)),
    ("macOS user home path", re.compile(r"/Users/[A-Za-z0-9._-]+/")),
    ("Linux user home path", re.compile(r"/home/[A-Za-z0-9._-]+/")),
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
        "Private/Tailscale IPv4",
        re.compile(
            r"(?<![0-9.])(?:100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])|192\.168|172\.(?:1[6-9]|2\d|3[01])|10\.(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5]))\.(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])\.(?:\d{1,2}|1\d\d|2[0-4]\d|25[0-5])(?![0-9./])"
        ),
    ),
    (
        "Secret/API token",
        re.compile(
            r"\b(?:ghp_|gho_|github_pat_|cfut_|op_service_account_?|crsr_|whsec_|sk-[A-Za-z0-9]|ya29\.|xox[bpoas]-|AIzaSy)[A-Za-z0-9_.-]{10,}"
            r"|\bAKIA[0-9A-Z]{16}\b"
        ),
    ),
    ("Private key block", re.compile(r"-----BEGIN (?:RSA |OPENSSH |EC |ED25519 |PGP )?PRIVATE KEY-----")),
]


def scan(root: Path) -> tuple[int, list[str]]:
    """`(files read, findings)`."""
    findings: list[str] = []
    scanned = 0
    for p in root.rglob("*"):
        if any(part in SKIP_DIRS for part in p.relative_to(root).parts):
            continue
        if not p.is_file() or p.suffix.lower() in SKIP_EXTS:
            continue
        if p.name in ("privacy_scan.py", "check_lean_hygiene.py"):
            continue
        scanned += 1
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        rel = p.relative_to(root).as_posix()
        for label, rx in PATTERNS:
            for m in rx.finditer(text):
                line_no = text.count("\n", 0, m.start()) + 1
                findings.append(f"{rel}:{line_no}: [{label}] matched `{m.group(0)[:48]}`")
    return scanned, findings


def main() -> int:
    scanned, findings = scan(ROOT)
    if findings:
        print("PRIVACY SCAN FAILED:", file=sys.stderr)
        for f in findings:
            print("  -", f, file=sys.stderr)
        return 1

    print(f"Privacy scan passed cleanly ({scanned} text files checked, 0 findings).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
