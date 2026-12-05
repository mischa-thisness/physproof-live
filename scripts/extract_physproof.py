#!/usr/bin/env python3
"""Deterministic extractor for mischa-thisness/PhysProof -> PPL2 binary + meta.json.

Portable path resolution:
  1. --physproof-dir CLI flag
  2. PHYSPROOF_DIR environment variable
  3. Relative sibling ../PhysProof
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import struct
import subprocess
import time
from collections import Counter
from pathlib import Path

DECL_RE = re.compile(
    r"^\s*(?:(?:private|protected|noncomputable|partial|unsafe|local|scoped|meta)\s+)*"
    r"(?:theorem|lemma|def|abbrev|structure|class|inductive|instance|opaque)\b",
    re.MULTILINE,
)
AXIOM_RE = re.compile(
    r"^\s*(?:(?:private|protected|local|scoped)\s+)*axiom\s+([A-Za-z_][A-Za-z0-9_']*)",
    re.MULTILINE,
)
IMPORT_RE = re.compile(r"^\s*import\s+([A-Za-z0-9_.]+)", re.MULTILINE)
SORRY_WORD_RE = re.compile(r"\bsorry\b")
DASHBOARD_DESC_RE = re.compile(r"^desc:\s*(.+)$", re.MULTILINE)
DASHBOARD_LABEL_RE = re.compile(r"^label:\s*(.+)$", re.MULTILINE)


def strip_lean_comments_and_strings(src: str) -> str:
    out: list[str] = []
    i = 0
    n = len(src)
    depth = 0
    while i < n:
        ch = src[i]
        nxt = src[i + 1] if i + 1 < n else ""
        if depth > 0:
            if ch == "/" and nxt == "-":
                depth += 1
                i += 2
            elif ch == "-" and nxt == "/":
                depth -= 1
                i += 2
            else:
                if ch == "\n":
                    out.append("\n")
                i += 1
        else:
            if ch == "/" and nxt == "-":
                depth = 1
                i += 2
            elif ch == "-" and nxt == "-":
                while i < n and src[i] != "\n":
                    i += 1
            elif ch == '"':
                out.append('"')
                i += 1
                while i < n:
                    if src[i] == "\\" and i + 1 < n:
                        i += 2
                    elif src[i] == '"':
                        out.append('"')
                        i += 1
                        break
                    else:
                        if src[i] == "\n":
                            out.append("\n")
                        i += 1
            else:
                out.append(ch)
                i += 1
    return "".join(out)


def extract_description(src: str) -> str:
    m_block = re.search(r"/-\s*@dashboard\b(.*?)-/", src, re.DOTALL)
    if m_block:
        block = m_block.group(1)
        m_desc = DASHBOARD_DESC_RE.search(block)
        if m_desc and m_desc.group(1).strip():
            return m_desc.group(1).strip()[:180]
        m_lbl = DASHBOARD_LABEL_RE.search(block)
        if m_lbl and m_lbl.group(1).strip():
            return m_lbl.group(1).strip()[:180]
    m_doc = re.search(r"/-!(.*?)-/", src, re.DOTALL)
    if m_doc:
        lines = [ln.strip() for ln in m_doc.group(1).splitlines() if ln.strip()]
        for ln in lines:
            if not ln.startswith("#"):
                return ln[:180]
        if lines:
            return lines[0].lstrip("# ").strip()[:180]
    return ""


def get_git_info(repo: Path) -> tuple[str, int, str, dict[str, int]]:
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
    cur_ts = head_ts
    for line in log_out.splitlines():
        if line.startswith("COMMIT:"):
            cur_ts = int(line[7:])
        elif line and line not in file_ts:
            file_ts[line] = cur_ts
    return sha, head_ts, msg, file_ts


def resolve_physproof_dir(cli_dir: str | None) -> Path:
    if cli_dir:
        return Path(cli_dir).resolve()
    env_dir = os.environ.get("PHYSPROOF_DIR")
    if env_dir:
        return Path(env_dir).resolve()
    return (Path(__file__).resolve().parent.parent.parent / "PhysProof").resolve()


def main() -> None:
    parser = argparse.ArgumentParser(description="Extract PhysProof into PPL2 binary + meta.json")
    parser.add_argument("--physproof-dir", help="Path to local PhysProof repository")
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parent.parent / "public" / "data"),
        help="Output directory for physproof.bin and meta.json",
    )
    parser.add_argument(
        "--write-unicode-list",
        help="Optional path to write sorted non-ASCII codepoints JSON for font subsetting",
    )
    args = parser.parse_args()

    repo = resolve_physproof_dir(args.physproof_dir)
    if not (repo / "PhysProof").is_dir():
        raise SystemExit(f"PhysProof directory not found at {repo}")

    out_dir = Path(args.out_dir).resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    t0 = time.perf_counter()
    head_sha, head_ts, head_msg, file_ts = get_git_info(repo)
    toolchain = (repo / "lean-toolchain").read_text(encoding="utf-8").strip()
    manifest = json.loads((repo / "lake-manifest.json").read_text(encoding="utf-8"))
    mathlib_rev = ""
    for pkg in manifest.get("packages", []):
        if pkg.get("name") == "mathlib":
            mathlib_rev = pkg.get("rev", "")
            break

    lean_files: list[tuple[Path, str, str, bool]] = []
    for p in sorted((repo / "PhysProof").rglob("*.lean")):
        rel = p.relative_to(repo).as_posix()
        mod_name = rel[:-5].replace("/", ".")
        lean_files.append((p, rel, mod_name, False))

    vendor_root = repo / "vendor" / "lean-quantuminfo"
    if vendor_root.is_dir():
        for p in sorted(vendor_root.rglob("*.lean")):
            rel = p.relative_to(repo).as_posix()
            sub = p.relative_to(vendor_root).as_posix()[:-5].replace("/", ".")
            lean_files.append((p, rel, sub, True))

    modules = []
    mod_imports: dict[str, list[str]] = {}
    non_ascii: Counter[str] = Counter()

    for p, rel, mod_name, vendored in lean_files:
        src = p.read_text(encoding="utf-8", errors="replace")
        for ch in src:
            if ord(ch) > 127:
                non_ascii[ch] += 1
        loc = src.count("\n") + (1 if src and not src.endswith("\n") else 0)
        desc = extract_description(src)
        code = strip_lean_comments_and_strings(src)
        decls = len(DECL_RE.findall(code))
        sorrys = len(SORRY_WORD_RE.findall(code))
        axioms = len(AXIOM_RE.findall(code))
        imps = IMPORT_RE.findall(code)
        mod_imports[mod_name] = imps

        parts = mod_name.split(".")
        if vendored:
            area = f"vendor/{parts[0]}"
        else:
            area = parts[1] if len(parts) > 2 else "(Root)"

        fts = file_ts.get(rel, head_ts)
        age_days = max(0, int((head_ts - fts) // 86400))
        modules.append(
            {
                "path": mod_name,
                "rel": rel,
                "area": area,
                "desc": desc,
                "loc": loc,
                "decls": decls,
                "sorrys": sorrys,
                "axioms": axioms,
                "imports_out": len(imps),
                "imports_in": 0,
                "vendored": vendored,
                "pure": (sorrys == 0 and axioms == 0),
                "age_days": age_days,
            }
        )

    known = {m["path"]: idx for idx, m in enumerate(modules)}
    for m in modules:
        for imp in mod_imports.get(m["path"], ()):
            if imp in known:
                modules[known[imp]]["imports_in"] += 1

    area_counts = Counter(m["area"] for m in modules)
    areas = [a for a, _ in area_counts.most_common()]
    area_to_id = {a: i for i, a in enumerate(areas)}

    total_loc = sum(m["loc"] for m in modules)
    total_decls = sum(m["decls"] for m in modules)
    total_sorrys = sum(m["sorrys"] for m in modules)
    total_axioms = sum(m["axioms"] for m in modules)
    proj_count = sum(1 for m in modules if not m["vendored"])
    vendored_count = sum(1 for m in modules if m["vendored"])
    pure_count = sum(1 for m in modules if m["pure"] and not m["vendored"])

    strings_buf = bytearray()
    area_table_buf = bytearray()
    for a in areas:
        b = a.encode("utf-8")
        off = len(strings_buf)
        strings_buf.extend(b)
        area_table_buf.extend(struct.pack("<IHHI", off, len(b), area_counts[a], 0))

    records_buf = bytearray()
    for m in modules:
        pb = m["path"].encode("utf-8")
        db = m["desc"].encode("utf-8")
        rec_off = len(strings_buf)
        strings_buf.extend(pb)
        strings_buf.append(9)  # '\t'
        strings_buf.extend(db)
        strings_buf.append(0)  # '\0'
        total_len = min(len(pb) + 1 + len(db), 65535)
        flags = (
            (1 if m["pure"] else 0)
            | (2 if m["sorrys"] else 0)
            | (4 if m["axioms"] else 0)
            | (8 if m["vendored"] else 0)
        )
        rec = struct.pack(
            "<IHHIHHBBBBBBH",
            rec_off,
            min(len(pb), 65535),
            min(len(db), 65535),
            m["loc"],
            min(m["decls"], 65535),
            area_to_id[m["area"]],
            min(m["sorrys"], 255),
            min(m["axioms"], 255),
            min(m["imports_out"], 255),
            min(m["imports_in"], 255),
            flags,
            min(m["age_days"], 255),
            total_len,
        )
        assert len(rec) == 24
        records_buf.extend(rec)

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
        b"PPL2",
        2,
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
        0,
    )
    assert len(header) == 64

    bin_blob = bytes(header) + bytes(area_table_buf) + bytes(records_buf) + bytes(strings_buf)
    bin_sha256 = hashlib.sha256(bin_blob).hexdigest()
    (out_dir / "physproof.bin").write_bytes(bin_blob)

    meta = {
        "schema": "ppl2",
        "repo": "mischa-thisness/PhysProof",
        "repo_url": "https://github.com/mischa-thisness/PhysProof",
        "head_sha": head_sha,
        "head_ts": head_ts,
        "head_msg": head_msg,
        "toolchain": toolchain,
        "mathlib_rev": mathlib_rev,
        "license": "CC0-1.0",
        "build_cmd": "lake exe cache get && lake build",
        "bin_bytes": len(bin_blob),
        "bin_sha256": bin_sha256[:16],
        "stats": {
            "total_modules": len(modules),
            "project_modules": proj_count,
            "vendored_modules": vendored_count,
            "areas": len(areas),
            "total_loc": total_loc,
            "total_decls": total_decls,
            "total_sorrys": total_sorrys,
            "total_custom_axioms": total_axioms,
            "pure_project_modules": pure_count,
            "pure_pct": round(100.0 * pure_count / max(1, proj_count), 2),
        },
        "areas": [{"id": i, "name": a, "count": area_counts[a]} for i, a in enumerate(areas)],
    }
    (out_dir / "meta.json").write_text(
        json.dumps(meta, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )

    if args.write_unicode_list:
        u_path = Path(args.write_unicode_list)
        u_path.parent.mkdir(parents=True, exist_ok=True)
        bmp = sorted(ord(ch) for ch in non_ascii if ord(ch) <= 0xFFFF)
        smp = sorted(ord(ch) for ch in non_ascii if ord(ch) > 0xFFFF)
        u_path.write_text(
            json.dumps(
                {
                    "unique_total": len(non_ascii),
                    "bmp": [f"U+{cp:04X}" for cp in bmp],
                    "smp": [f"U+{cp:04X}" for cp in smp],
                },
                indent=2,
            ),
            encoding="utf-8",
        )

    dt = time.perf_counter() - t0
    print(
        f"Extracted {len(modules)} modules ({total_loc:,} LOC, {total_decls:,} decls, "
        f"{pure_count}/{proj_count} pure [{meta['stats']['pure_pct']}%]) -> "
        f"physproof.bin ({len(bin_blob):,} B, sha256:{bin_sha256[:12]}) in {dt:.2f}s"
    )


if __name__ == "__main__":
    main()
