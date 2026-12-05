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
import math
import os
import re
import struct
import subprocess
import time
from collections import Counter
from pathlib import Path

DECL_NAME_RE = re.compile(
    r"^\s*(?:(?:private|protected|noncomputable|partial|unsafe|local|scoped|meta)\s+)*"
    r"(?:theorem|lemma|def|abbrev|structure|class|inductive|opaque)\s+([A-Za-z_][A-Za-z0-9_.']*)",
    re.MULTILINE,
)
NS_OPEN_RE = re.compile(r"^\s*namespace\s+([A-Za-z0-9_.]+)", re.MULTILINE)
NS_END_RE = re.compile(r"^\s*end(?:\s+([A-Za-z0-9_.]+))?\s*$", re.MULTILINE)
TAG_RE = re.compile(r'^\s*add_to_phys_tag\s+"([^"]+)"\s+"([^"]+)"\s+([A-Za-z0-9_.\']+)', re.MULTILINE)
TIER_RE = re.compile(r'^\s*add_to_phys_tier\s+([A-Za-z0-9_]+)\s+"([^"]+)"\s+([A-Za-z0-9_.\']+)', re.MULTILINE)
LIT_REF_RE = re.compile(r'^\s*add_to_lit_ref\s+([A-Za-z0-9_]+)\s+"([^"]+)"\s+"([^"]*)"\s+([A-Za-z0-9_.\']+)', re.MULTILINE)


def ref_url(kind: str, ref_id: str) -> str:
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
    return ""


def index_file_decls(code: str, mod_name: str, full_map: dict[str, str], short_map: dict[str, list[str]]) -> None:
    if mod_name.endswith(".TagRegistry"):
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
            raw_name = m_decl.group(1)
            prefix = ".".join(seg for frame in ns_stack for seg in frame)
            fqn = f"{prefix}.{raw_name}" if prefix and not raw_name.startswith("_root_.") else raw_name.removeprefix("_root_.")
            full_map.setdefault(fqn, mod_name)
            leaf = fqn.rsplit(".", 1)[-1]
            short_map.setdefault(leaf, []).append(mod_name)


def extract_tags(repo: Path, head_sha: str, full_map: dict[str, str], short_map: dict[str, list[str]], known_mods: set[str]) -> dict:
    reg_path = repo / "PhysProof" / "Validation" / "TagRegistry.lean"
    if not reg_path.is_file():
        return {"schema": "ppl-tags-v1", "head_sha": head_sha, "count": 0, "tags": []}
    code = strip_lean_comments_and_strings(reg_path.read_text(encoding="utf-8", errors="replace"))
    # Keep string literals intact for tag/ref extraction while stripping comments
    raw_src = reg_path.read_text(encoding="utf-8", errors="replace")
    # Strip only comments (line -- and block /- ... -/)
    no_comments = re.sub(r"/-.*?-/", "", raw_src, flags=re.DOTALL)
    no_comments = re.sub(r"--[^\n]*", "", no_comments)

    tiers: dict[str, tuple[str, str]] = {}
    for m in TIER_RE.finditer(no_comments):
        tiers[m.group(3)] = (m.group(1), m.group(2))

    refs_by_decl: dict[str, list[dict[str, str]]] = {}
    for m in LIT_REF_RE.finditer(no_comments):
        kind, rid, note, decl = m.group(1), m.group(2), m.group(3), m.group(4)
        entry: dict[str, str] = {"kind": kind, "id": rid, "note": note}
        u = ref_url(kind, rid)
        if u:
            entry["url"] = u
        refs_by_decl.setdefault(decl, []).append(entry)

    def resolve_decl_module(decl: str) -> str:
        if decl in full_map:
            return full_map[decl]
        # Suffix match on fully-qualified names
        for k, v in full_map.items():
            if k.endswith("." + decl) or decl.endswith("." + k):
                return v
        leaf = decl.rsplit(".", 1)[-1]
        cands = short_map.get(leaf, [])
        if len(cands) == 1:
            return cands[0]
        if len(cands) > 1:
            # Prefer module whose path shares tokens with decl namespace
            decl_toks = set(t.lower() for t in decl.split(".")[:-1])
            best = max(cands, key=lambda m: sum(1 for t in m.split(".") if t.lower() in decl_toks))
            return best
        return "PhysProof.Validation.TagRegistry" if "PhysProof.Validation.TagRegistry" in known_mods else ""

    tags = []
    for m in TAG_RE.finditer(no_comments):
        tid, label, decl = m.group(1), m.group(2), m.group(3)
        tier, group = tiers.get(decl, ("kernel_pure", "general"))
        mod = resolve_decl_module(decl)
        tags.append(
            {
                "id": tid,
                "label": label,
                "decl": decl,
                "module": mod,
                "tier": tier,
                "group": group,
                "refs": refs_by_decl.get(decl, []),
            }
        )
    return {
        "schema": "ppl-tags-v1",
        "head_sha": head_sha,
        "count": len(tags),
        "tags": tags,
    }


DECL_RE = re.compile(
    r"^\s*(?:(?:private|protected|noncomputable|partial|unsafe|local|scoped|meta)\s+)*"
    r"(?:theorem|lemma|def|abbrev|structure|class|inductive|instance|opaque)\b",
    re.MULTILINE,
)
THM_RE = re.compile(
    r"^\s*(?:(?:private|protected|noncomputable|partial|unsafe|local|scoped|meta)\s+)*"
    r"(?:theorem|lemma)\b",
    re.MULTILINE,
)
AXIOM_RE = re.compile(
    r"^\s*(?:(?:private|protected|local|scoped)\s+)*axiom\s+([A-Za-z_][A-Za-z0-9_']*)",
    re.MULTILINE,
)
IMPORT_RE = re.compile(r"^\s*import\s+([A-Za-z0-9_.]+)", re.MULTILINE)
SORRY_WORD_RE = re.compile(r"\bsorry\b")
NATIVE_DECIDE_RE = re.compile(r"\bnative_decide\b")
UNSAFE_WORD_RE = re.compile(r"\bunsafe\b")
PURE_GUARD_RE = re.compile(r"\bassert_pure_kernel\b")
DASHBOARD_DESC_RE = re.compile(r"^desc:\s*(.+)$", re.MULTILINE)
DASHBOARD_LABEL_RE = re.compile(r"^label:\s*(.+)$", re.MULTILINE)
DASHBOARD_PHASE_RE = re.compile(r"^phase:\s*(\d+)", re.MULTILINE)
DASHBOARD_DIFF_RE = re.compile(r"^difficulty:\s*([A-Za-z0-9_-]+)", re.MULTILINE)
PLAIN_BLOCK_RE = re.compile(r"/-\s*PLAIN\b(.*?)-/", re.DOTALL)
PERM_GAP_RE = re.compile(r"FORMALIZATION GAP|PERMANENT_SORRY|permanent sorry|open problem", re.IGNORECASE)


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


def extract_dashboard_meta(src: str) -> tuple[int, str]:
    m_block = re.search(r"/-\s*@dashboard\b(.*?)-/", src, re.DOTALL)
    if not m_block:
        return -1, ""
    block = m_block.group(1)
    m_p = DASHBOARD_PHASE_RE.search(block)
    phase = int(m_p.group(1)) if m_p else -1
    m_d = DASHBOARD_DIFF_RE.search(block)
    diff = m_d.group(1).strip().lower().replace("_", "-") if m_d else ""
    return phase, diff


def extract_plain_block(src: str) -> dict | None:
    m = PLAIN_BLOCK_RE.search(src)
    if not m:
        return None
    raw = m.group(1).strip()
    if not raw:
        return None
    # Strip embedded inline SVG diagrams from prose before line parsing
    raw = re.sub(r"<svg[\s\S]*?</svg>", "", raw, flags=re.IGNORECASE)
    raw = re.sub(r"<svg\b[\s\S]*$", "", raw, flags=re.IGNORECASE)
    conf = None
    breaks = ""
    prose_lines: list[str] = []
    for ln in raw.splitlines():
        s = ln.strip()
        if not s:
            continue
        if s.lower().startswith("confidence:"):
            try:
                conf = int(re.search(r"\d+", s).group(0))
            except Exception:
                conf = None
        elif s.lower().startswith("breaks:"):
            breaks = s.split(":", 1)[1].strip()
        elif s.startswith("<") and (s.startswith("<svg") or s.startswith("</svg") or s.startswith("<path") or s.startswith("<line") or s.startswith("<circle") or s.startswith("<rect") or s.startswith("<text")):
            continue
        else:
            prose_lines.append(s)
    text = re.sub(r"\s+", " ", " ".join(prose_lines)).strip()
    if not text:
        return None
    out: dict = {"text": text[:900]}
    if conf is not None:
        out["confidence"] = conf
    if breaks:
        out["breaks"] = breaks[:420]
    return out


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
    head_sha, head_ts, head_msg, file_ts, file_commits = get_git_info(repo)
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
    decl_full_map: dict[str, str] = {}
    decl_short_map: dict[str, list[str]] = {}

    for p, rel, mod_name, vendored in lean_files:
        src = p.read_text(encoding="utf-8", errors="replace")
        for ch in src:
            if ord(ch) > 127:
                non_ascii[ch] += 1
        loc = src.count("\n") + (1 if src and not src.endswith("\n") else 0)
        desc = extract_description(src)
        code = strip_lean_comments_and_strings(src)
        if not vendored:
            index_file_decls(code, mod_name, decl_full_map, decl_short_map)
        decls = len(DECL_RE.findall(code))
        theorems = len(THM_RE.findall(code))
        sorrys = len(SORRY_WORD_RE.findall(code))
        axioms = len(AXIOM_RE.findall(code))
        guard_count = len(PURE_GUARD_RE.findall(code))
        has_nd = bool(NATIVE_DECIDE_RE.search(code))
        has_unsafe = bool(UNSAFE_WORD_RE.search(code))
        has_perm_gap = bool(PERM_GAP_RE.search(src))
        phase, difficulty = extract_dashboard_meta(src)
        plain_obj = extract_plain_block(src)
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
                "phase": phase,
                "difficulty": difficulty,
                "plain": plain_obj,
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

    # Extract PP-XXXX tags BEFORE packing PPL3 so pillar flags & search tokens are baked into binary
    tags_payload = extract_tags(repo, head_sha, decl_full_map, decl_short_map, set(known.keys()))
    tags_by_mod: dict[str, list[dict]] = {}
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
    plain_mod_count = sum(1 for m in modules if m["plain"] is not None)

    strings_buf = bytearray()
    area_table_buf = bytearray()
    for a in areas:
        b = a.encode("utf-8")
        off = len(strings_buf)
        strings_buf.extend(b)
        area_table_buf.extend(struct.pack("<IHHI", off, len(b), area_counts[a], 0))

    records_buf = bytearray()
    plain_entries: dict[str, dict] = {}
    for idx, m in enumerate(modules):
        m_tags = tags_by_mod.get(m["path"], [])
        tag_tokens = ""
        if m_tags:
            toks = []
            for t in m_tags:
                toks.append(t["id"])
                if t.get("label"):
                    toks.append(t["label"])
                for rf in t.get("refs", []):
                    if rf.get("id"):
                        toks.append(rf["id"])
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
            | (512 if m["plain"] is not None else 0)
            | (1024 if m["perm_gap"] else 0)
            | (2048 if m["unsafe_kw"] else 0)
        )
        hop_nib = 15 if debt_hop[idx] < 0 else min(14, debt_hop[idx])
        phase_nib = 0 if m["phase"] < 0 else min(15, m["phase"] + 1)
        meta_pack = (phase_nib << 4) | hop_nib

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

        # Populate lazy plain.json dossier entry only for modules with rich prose/meta/culprits
        culps = culprits_by_mod.get(idx, [])
        if m["plain"] or m["difficulty"] or m["phase"] >= 0 or m["guard_count"] > 0 or m["perm_gap"] or culps:
            pe: dict = {}
            if m["plain"]:
                pe["plain"] = m["plain"]["text"]
                if "confidence" in m["plain"]:
                    pe["confidence"] = m["plain"]["confidence"]
                if "breaks" in m["plain"]:
                    pe["breaks"] = m["plain"]["breaks"]
            if m["phase"] >= 0:
                pe["phase"] = m["phase"]
            if m["difficulty"]:
                pe["difficulty"] = m["difficulty"]
            if m["guard_count"] > 0:
                pe["guards"] = m["guard_count"]
            if m["perm_gap"]:
                pe["perm_gap"] = True
            if culps:
                pe["culprits"] = culps
            plain_entries[m["path"]] = pe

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
    bin_sha256 = hashlib.sha256(bin_blob).hexdigest()
    (out_dir / "physproof.bin").write_bytes(bin_blob)

    # Compact GPU-ready PPLG binary DAG (16B aligned node records + 8B directed edges)
    # Deterministic area-sector concentric blueprint: high-fan-in core modules near center,
    # leaf validation modules along outer rings.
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
        # Sort highest imports_in first so foundational core modules sit nearer center
        mems_sorted = sorted(mems, key=lambda i: (-modules[i]["imports_in"], modules[i]["path"]))
        count = max(1, len(mems_sorted))
        a0 = sector_start[aid]
        sp = sector_span[aid]
        rings = max(2, int(math.ceil(math.sqrt(count * 0.7))))
        for rank, idx in enumerate(mems_sorted):
            ring_f = (rank / max(1, count - 1)) if count > 1 else 0.35
            r = 0.14 + 0.78 * (ring_f ** 0.72)
            # Golden-angle sub-distribution inside sector prevents radial overlap
            sub = ((rank * 0.61803398875) % 1.0)
            theta = a0 + sp * (0.08 + 0.84 * sub)
            x = r * math.cos(theta)
            y = r * math.sin(theta)
            rad = min(7.5, max(1.8, 1.35 + 0.55 * math.log2(modules[idx]["loc"] + 8)))
            coords[idx] = (x, y, rad)

    g_nodes_buf = bytearray()
    for idx, m in enumerate(modules):
        x, y, rad = coords[idx]
        flags = (
            (1 if m["pure"] else 0)
            | (2 if m["sorrys"] else 0)
            | (4 if m["axioms"] else 0)
            | (8 if m["vendored"] else 0)
        )
        g_nodes_buf.extend(struct.pack("<ffHHf", x, y, area_to_id[m["area"]], flags, rad))
    g_edges_buf = bytearray()
    for s_id, d_id in edges:
        g_edges_buf.extend(struct.pack("<II", s_id, d_id))

    g_nodes_off = 32
    g_edges_off = g_nodes_off + len(g_nodes_buf)
    g_hdr = struct.pack(
        "<4sIIIIIII",
        b"PPLG",
        1,
        len(modules),
        len(edges),
        len(areas),
        g_nodes_off,
        g_edges_off,
        0,
    )
    graph_blob = bytes(g_hdr) + bytes(g_nodes_buf) + bytes(g_edges_buf)
    (out_dir / "graph.bin").write_bytes(graph_blob)

    meta = {
        "schema": "ppl3",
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
            "total_theorems": total_theorems,
            "total_sorrys": total_sorrys,
            "total_custom_axioms": total_axioms,
            "pure_project_modules": pure_count,
            "pure_pct": round(100.0 * pure_count / max(1, proj_count), 2),
            "trans_pure_modules": trans_pure_count,
            "trans_pure_pct": round(100.0 * trans_pure_count / max(1, proj_count), 2),
            "tainted_modules": tainted_count,
            "guarded_modules": guarded_count,
            "native_decide_modules": nd_count,
            "pillar_modules": pillar_mod_count,
            "plain_modules": plain_mod_count,
            "max_depth": max_depth,
            "max_blast": max_blast,
            "top_blast_module": top_blast_mod,
        },
        "areas": [{"id": i, "name": a, "count": area_counts[a]} for i, a in enumerate(areas)],
    }
    (out_dir / "meta.json").write_text(
        json.dumps(meta, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )

    (out_dir / "tags.json").write_text(
        json.dumps(tags_payload, separators=(",", ":"), ensure_ascii=False), encoding="utf-8"
    )

    plain_payload = {
        "schema": "ppl-plain-v1",
        "head_sha": head_sha,
        "count": len(plain_entries),
        "plain_count": plain_mod_count,
        "modules": plain_entries,
    }
    plain_json = json.dumps(plain_payload, separators=(",", ":"), ensure_ascii=False)
    (out_dir / "plain.json").write_text(plain_json, encoding="utf-8")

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
        f"Extracted {len(modules)} modules ({total_loc:,} LOC, {total_theorems:,}/{total_decls:,} thms/decls, "
        f"{pure_count}/{proj_count} local pure, {trans_pure_count}/{proj_count} trans-pure [{meta['stats']['trans_pure_pct']}%]) -> "
        f"physproof.bin PPL3 ({len(bin_blob):,} B, sha256:{bin_sha256[:12]}), "
        f"graph.bin ({len(graph_blob):,} B, {len(edges):,} edges), "
        f"tags.json ({tags_payload['count']} PP-XXXX tags), "
        f"plain.json ({len(plain_json):,} B, {plain_mod_count} PLAIN) in {dt:.2f}s"
    )


if __name__ == "__main__":
    main()
