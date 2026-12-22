#!/usr/bin/env python3
"""
Build RFC 9842 Compression Dictionary Transport deltas (`dcb` and `dcz`) for physproof.bin.

Framing per RFC 9842 (https://datatracker.ietf.org/doc/rfc9842/):
  - dcb (Dictionary-Compressed Brotli):
      0xff 0x44 0x43 0x42 (4-byte magic) || SHA-256(dict) (32 bytes) || raw Brotli(-D dict) stream
  - dcz (Dictionary-Compressed Zstandard):
      0x5e 0x2a 0x4d 0x18 0x20 0x00 0x00 0x00 (8-byte magic) || SHA-256(dict) (32 bytes) || zstd(-D dict --no-dictID)

Every generated delta is round-trip decompressed and verified byte-for-byte against `--current`.

Usage:
  python scripts/build_physproof_deltas.py --current _fresh/physproof.bin --git-history 5 --out-dir _fresh/deltas
  python scripts/build_physproof_deltas.py --current new.bin --prev old1.bin old2.bin --out-dir out/
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

DCB_MAGIC = b"\xffDCB"
DCZ_MAGIC = b"\x5e\x2a\x4d\x18\x20\x00\x00\x00"


def build_dcb(current_path: pathlib.Path, dict_path: pathlib.Path, dict_sha256: bytes) -> bytes | None:
    if not shutil.which("brotli"):
        return None
    raw = subprocess.check_output(["brotli", "-q", "11", "-D", str(dict_path), "-c", str(current_path)])
    # Round-trip verify byte-for-byte
    with tempfile.NamedTemporaryFile(delete=False) as tf:
        tf.write(raw)
        tf_path = pathlib.Path(tf.name)
    try:
        dec = subprocess.check_output(["brotli", "-d", "-D", str(dict_path), "-c", str(tf_path)])
        if dec != current_path.read_bytes():
            raise RuntimeError("dcb round-trip mismatch")
    finally:
        tf_path.unlink(missing_ok=True)
    return DCB_MAGIC + dict_sha256 + raw


def build_dcz(current_path: pathlib.Path, dict_path: pathlib.Path, dict_sha256: bytes) -> bytes | None:
    if not shutil.which("zstd"):
        return None
    raw = subprocess.check_output(["zstd", "-19", "-q", "--no-dictID", "-D", str(dict_path), "-c", str(current_path)])
    with tempfile.NamedTemporaryFile(delete=False) as tf:
        tf.write(raw)
        tf_path = pathlib.Path(tf.name)
    try:
        dec = subprocess.check_output(["zstd", "-d", "-q", "-D", str(dict_path), "-c", str(tf_path)])
        if dec != current_path.read_bytes():
            raise RuntimeError("dcz round-trip mismatch")
    finally:
        tf_path.unlink(missing_ok=True)
    return DCZ_MAGIC + dict_sha256 + raw


def collect_git_history(repo_root: pathlib.Path, rel_path: str, limit: int, current_sha256: str) -> list[tuple[str, bytes]]:
    try:
        shas = subprocess.check_output(
            ["git", "-C", str(repo_root), "log", f"-n{limit * 3}", "--format=%H", "--", rel_path],
            stderr=subprocess.DEVNULL,
        ).decode().splitlines()
    except Exception:
        return []
    seen = {current_sha256}
    out: list[tuple[str, bytes]] = []
    for commit_sha in shas:
        if len(out) >= limit:
            break
        try:
            blob = subprocess.check_output(
                ["git", "-C", str(repo_root), "show", f"{commit_sha}:{rel_path}"],
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            continue
        h = hashlib.sha256(blob).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        out.append((commit_sha[:12], blob))
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--current", type=pathlib.Path, required=True, help="Path to new physproof.bin")
    ap.add_argument("--out-dir", type=pathlib.Path, required=True, help="Output directory for .dcb/.dcz deltas")
    ap.add_argument("--prev", type=pathlib.Path, nargs="*", default=[], help="Explicit previous physproof.bin files")
    ap.add_argument("--git-history", type=int, default=0, help="Also extract last N distinct versions from git history")
    ap.add_argument("--git-repo", type=pathlib.Path, default=pathlib.Path("."), help="Git repository root")
    ap.add_argument("--git-path", default="public/data/physproof.bin", help="Repo-relative path in git history")
    args = ap.parse_args()

    cur_bytes = args.current.read_bytes()
    target_sha256 = hashlib.sha256(cur_bytes).hexdigest()
    args.out_dir.mkdir(parents=True, exist_ok=True)

    dicts: list[tuple[str, bytes]] = []
    seen = {target_sha256}
    for p in args.prev:
        b = p.read_bytes()
        h = hashlib.sha256(b).hexdigest()
        if h not in seen:
            seen.add(h)
            dicts.append((p.name, b))

    if args.git_history > 0:
        for label, b in collect_git_history(args.git_repo, args.git_path, args.git_history, target_sha256):
            h = hashlib.sha256(b).hexdigest()
            if h not in seen:
                seen.add(h)
                dicts.append((f"git:{label}", b))

    manifest_entries = []
    with tempfile.TemporaryDirectory() as td:
        td_path = pathlib.Path(td)
        cur_tmp = td_path / "current.bin"
        cur_tmp.write_bytes(cur_bytes)
        for idx, (label, dict_bytes) in enumerate(dicts):
            d_digest = hashlib.sha256(dict_bytes).digest()
            d_hex = d_digest.hex()
            d_tmp = td_path / f"dict_{idx}.bin"
            d_tmp.write_bytes(dict_bytes)

            entry = {
                "source": label,
                "dict_sha256": d_hex,
                "dict_bytes": len(dict_bytes),
                "dcb_bytes": None,
                "dcz_bytes": None,
            }
            dcb = build_dcb(cur_tmp, d_tmp, d_digest)
            if dcb is not None:
                (args.out_dir / f"{d_hex}.dcb").write_bytes(dcb)
                entry["dcb_bytes"] = len(dcb)
            dcz = build_dcz(cur_tmp, d_tmp, d_digest)
            if dcz is not None:
                (args.out_dir / f"{d_hex}.dcz").write_bytes(dcz)
                entry["dcz_bytes"] = len(dcz)
            manifest_entries.append(entry)

    manifest = {
        "schema": "ppl-deltas-v1",
        "generated_utc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "target_sha256": target_sha256,
        "target_bytes": len(cur_bytes),
        "deltas": manifest_entries,
    }
    (args.out_dir / "deltas-manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Built {len(manifest_entries)} RFC 9842 delta pair(s) for {target_sha256[:12]} ({len(cur_bytes):,} B)")
    for e in manifest_entries:
        print(f"  dict {e['dict_sha256'][:12]} ({e['source']}): dcb={e['dcb_bytes']} B, dcz={e['dcz_bytes']} B")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
