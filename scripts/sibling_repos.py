#!/usr/bin/env python3
"""Choose which version of a neighbouring repository the offline checks compare against.

The site is built from the `main` branches on GitHub, but the checks read the neighbouring checkouts
(`../PhysProof`, `../physproof-system`). When such a checkout is merely behind, its files are an old version and
every newer module, dossier or document looks wrong. In that case, and only then, the checks read `origin/main`
instead, from a throwaway copy. The checkout itself is never touched, so uncommitted work in it is safe.

A checkout with commits of its own is used as it is: checking local work before pushing it is a normal thing to do.
Nothing here goes online. `origin/main` is as fresh as the last `git fetch`.
"""
from __future__ import annotations

import atexit
import shutil
import subprocess
from pathlib import Path

from presync_check import scratch_dir


def _git(repo: Path, *args: str) -> str | None:
    res = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True)
    return res.stdout.strip() if res.returncode == 0 else None


def commits_behind(repo: Path) -> tuple[int, str]:
    """`(commits behind, sha of origin/main)`; `(0, "")` unless the checkout is purely behind `origin/main`."""
    if not (repo / ".git").exists():
        return 0, ""
    counts = _git(repo, "rev-list", "--left-right", "--count", "HEAD...origin/main")
    sha = _git(repo, "rev-parse", "--verify", "origin/main^{commit}")
    if not counts or not sha:
        return 0, ""
    ahead, behind = (int(n) for n in counts.split())
    return (behind, sha) if behind and not ahead else (0, "")


def reference_checkout(repo: Path) -> tuple[Path, str]:
    """`(directory to read, note)`. The note is empty when the checkout itself is used."""
    behind, sha = commits_behind(repo)
    if not behind:
        return repo, ""
    tmp = scratch_dir("physproof-sibling-")
    atexit.register(shutil.rmtree, tmp, ignore_errors=True)
    copy = tmp / repo.name
    subprocess.run(["git", "clone", "-q", "--shared", "--no-checkout", "--no-tags", str(repo), str(copy)], check=True, capture_output=True)
    subprocess.run(["git", "-C", str(copy), "checkout", "-q", "--detach", sha], check=True, capture_output=True)
    return copy, f"{repo.name}: local checkout is {behind} commit(s) behind origin/main, so origin/main {sha[:8]} was checked instead"
