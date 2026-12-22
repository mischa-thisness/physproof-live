#!/usr/bin/env python3
"""Download the Mathlib and TauCeti files that PhysProof imports directly, at the commits PhysProof pins.

`vendor.bin` lists those modules, but their sources are not in the PhysProof repository: Lake puts them in
`.lake/packages`, which a plain checkout (CI, or a machine that never built PhysProof) does not have. The extractor
only reads them as text, so this fetches just those files (about 1,250, some 20 MB) and nothing is built or run.

    python scripts/fetch_lake_sources.py --physproof-dir ../PhysProof --out _lake_src
    python scripts/extract_physproof.py --physproof-dir ../PhysProof --lake-packages _lake_src ...
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import subprocess
import time
from pathlib import Path

from extract_physproof import LAKE_SOURCE_AREAS, direct_lake_imports, resolve_physproof_dir

SOURCE_URLS = {
    "mathlib": "https://github.com/leanprover-community/mathlib4",
    "TauCeti": "https://github.com/TauCetiProject/TauCeti",
}


def pinned_commits(repo: Path) -> dict[str, str]:
    manifest = json.loads((repo / "lake-manifest.json").read_text(encoding="utf-8"))
    pins = {p["name"]: p for p in manifest["packages"]}
    commits: dict[str, str] = {}
    for pkg, url in SOURCE_URLS.items():
        entry = pins.get(pkg, {})
        if entry.get("url", "").removesuffix(".git") != url or not re.fullmatch(r"[0-9a-f]{40}", entry.get("rev", "")):
            raise SystemExit(f"lake-manifest.json does not pin {pkg} to a commit of {url}")
        commits[pkg] = entry["rev"]
    return commits


def fetch(dest: Path, url: str, commit: str, files: list[str]) -> None:
    def git(*args: str, stdin: str | None = None) -> None:
        subprocess.run(["git", "-C", str(dest), *args], check=True, input=stdin, text=True)

    dest.mkdir(parents=True)
    try:
        git("init", "-q")
        git("remote", "add", "origin", url)
        git("fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", commit)
        git("sparse-checkout", "set", "--no-cone", "--stdin", stdin="".join(f"/{f}\n" for f in files))
        git("-c", "advice.detachedHead=false", "checkout", "-q", commit)
    except subprocess.CalledProcessError:
        shutil.rmtree(dest)
        raise


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--physproof-dir", help="PhysProof checkout (default: $PHYSPROOF_DIR or ../PhysProof)")
    parser.add_argument("--out", required=True, help="Directory for the mathlib/ and TauCeti/ sources")
    args = parser.parse_args()

    repo = resolve_physproof_dir(args.physproof_dir)
    out = Path(args.out).resolve()
    if ".lake" in out.parts:
        raise SystemExit("--out must not be inside .lake: Lake would take these partial copies for full packages")

    commits = pinned_commits(repo)
    imports = direct_lake_imports(repo)
    for pkg, _ in LAKE_SOURCE_AREAS:
        files = [f"{m.replace('.', '/')}.lean" for m in imports[pkg]]
        if not files:
            continue
        t0 = time.perf_counter()
        dest = out / pkg
        # Only ever replaces an earlier sparse copy like the ones made here, never some other directory.
        if (dest / ".git" / "info" / "sparse-checkout").is_file():
            shutil.rmtree(dest)
        for attempt in range(3):
            try:
                fetch(dest, SOURCE_URLS[pkg], commits[pkg], files)
                break
            except subprocess.CalledProcessError:
                if attempt == 2:
                    raise
                time.sleep(5 * (attempt + 1))
        absent = [f for f in files if not (dest / f).is_file()]
        if absent:
            raise SystemExit(f"{pkg}@{commits[pkg][:12]} has no {absent[0]} ({len(absent)} of {len(files)} files missing)")
        print(f"{pkg}@{commits[pkg][:12]}: {len(files):,} files in {time.perf_counter() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
