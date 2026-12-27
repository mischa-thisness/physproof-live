#!/usr/bin/env python3
"""Run the corpus sync's checks on a local PhysProof commit, before it is pushed.

A push to PhysProof `main` on GitHub starts the `sync-corpus` job in `.github/workflows/ci.yml`. The job stops, and the
live site keeps the previous corpus, when a proof has no matching dossier here or `citation_lock.json` is out of date.
This runs the same scripts on throwaway copies of the exact commits the job would use, so uncommitted work is neither
read nor changed. It also verifies the pinned proofs the way PhysProof's own CI does, with the guard on physproof-forge main.

  npm run check:sync                       check PhysProof HEAD against physproof-live origin/main
  npm run check:sync -- --live-ref HEAD    check it against dossiers committed here but not pushed yet
  npm run check:sync -- --install-hook     run the check before every PhysProof push to GitHub main

A pass is remembered for that exact set of commits, so the hook lets a push that was already checked through at once.
Not covered: the job's last step, `npm run verify` on the fresh data, and `formalization.yaml` when `check-jsonschema` is
not installed.

Exit codes: 0 the checks pass, 1 they fail, 2 the check could not run.
"""
from __future__ import annotations

import argparse
import os
import re
import shlex
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor, wait
from pathlib import Path

HOOK_MARKER = "physproof-presync"
STAGE_TIMEOUT_S = 900
PINS_STAGE = "pinned proofs"
PINS_DIR = "PhysProof/Validation/pins"
PASSES_KEPT = 50
LEFTOVER_AGE_S = 2 * 3600  # far longer than any check can take
# Git sets GIT_DIR and friends while a hook runs. Left in place, commands meant for one repository act on another.
ENV = {k: v for k, v in os.environ.items() if not k.startswith("GIT_") or k.startswith(("GIT_SSH", "GIT_CONFIG"))}
ENV["PYTHONDONTWRITEBYTECODE"] = "1"

HINTS = (
    (re.compile(r"missing dossiers|decl_sig_sha256|stale non-committed"),
     "Update the matching dossiers in physproof-live and push physproof-live first, then push PhysProof."),
    (re.compile(r"citation_lock\.json"),
     "Refresh the lock and commit it in PhysProof: python scripts/verify_dossiers.py --refresh-citations "
     "--physproof-dir <PhysProof> --citation-lock <PhysProof>/citation_lock.json"),
    (re.compile(r"STATEMENT_AND_DEFS_PIN VERIFICATION FAILED"),
     "A pinned proof, or something it depends on, changed. Review the listed definitions first: a new pin tells CI to trust "
     "them. Then commit it in PhysProof: python <physproof-forge>/guards/rsi_guard.py pin --repo <PhysProof> --file <file> "
     f"--decl <name> --out <PhysProof>/{PINS_DIR}/<name>.pin.json"),
)


class CannotRun(Exception):
    """The check itself could not run, which says nothing about the commit."""


def say(msg: str) -> None:
    print(f"[presync] {msg}", file=sys.stderr, flush=True)


def scratch_dir(prefix: str) -> Path:
    """A new temporary folder on disk. `/tmp` is often held in memory, and these copies are hundreds of MB.

    A process that is killed outright cannot clean up after itself, so old folders with the same prefix are removed here.
    """
    base = os.environ.get("TMPDIR")
    root = Path(base) if base else Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / "physproof-checks"
    root.mkdir(parents=True, exist_ok=True)
    for old in root.glob(f"{prefix}*"):
        try:
            if time.time() - old.stat().st_mtime > LEFTOVER_AGE_S:
                shutil.rmtree(old, ignore_errors=True)
        except OSError:
            pass  # another check removed it first
    return Path(tempfile.mkdtemp(prefix=prefix, dir=root))


_running: set[subprocess.Popen[str]] = set()
_stopping = threading.Event()


def stop(signum: int, _frame: object) -> None:
    """End the stages first; otherwise leaving waits for them, and the caller may lose patience before the cleanup."""
    signal.signal(signum, signal.SIG_IGN)  # a repeated signal must not cut the cleanup short
    _stopping.set()
    for proc in list(_running):
        proc.terminate()
    sys.exit(128 + signum)


def git(repo: Path, *args: str, timeout: int = 120) -> str:
    try:
        res = subprocess.run(["git", "-C", str(repo), *args], capture_output=True, text=True, env=ENV, timeout=timeout)
    except subprocess.TimeoutExpired:
        raise CannotRun(f"git {args[0]} in {repo.name} took longer than {timeout} s") from None
    if res.returncode:
        raise CannotRun(f"git {args[0]} in {repo.name} failed: {res.stderr.strip()[:300]}")
    return res.stdout.strip()


def commit_sha(repo: Path, ref: str) -> str:
    return git(repo, "rev-parse", "--verify", f"{ref}^{{commit}}")


def common_git_dir(repo: Path) -> Path:
    return Path(git(repo, "rev-parse", "--path-format=absolute", "--git-common-dir"))


def snapshot(repo: Path, sha: str, dest: Path) -> None:
    git(repo, "clone", "-q", "--shared", "--no-checkout", "--no-tags", str(repo), str(dest))
    git(dest, "checkout", "-q", "--detach", sha)


def touches_vendor(repo: Path, base: str | None, sha: str) -> bool:
    """The vendor audit reads only these two folders. When the base is unknown, it is run."""
    if not base:
        return True
    try:
        return bool(git(repo, "diff", "--name-only", base, sha, "--", "vendor", "LICENSES"))
    except CannotRun:
        return True


def run_stage(name: str, cwd: Path, *cmds: list[str]) -> tuple[str, bool, str]:
    t0, out = time.monotonic(), ""
    ok = True
    for cmd in cmds:
        if _stopping.is_set():
            return name, False, out
        proc = subprocess.Popen(cmd, cwd=cwd, env=ENV, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        _running.add(proc)
        try:
            if _stopping.is_set():
                proc.kill()  # started after stop() ran, so it ignores SIGTERM as this process does
            out += proc.communicate(timeout=STAGE_TIMEOUT_S)[0]
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.communicate()
            raise CannotRun(f"{name} took longer than {STAGE_TIMEOUT_S} s") from None
        finally:
            _running.discard(proc)
        if proc.returncode:
            ok = False
            break
    if _stopping.is_set():
        return name, False, out
    say(f"{'ok    ' if ok else 'FAILED'} {name} ({time.monotonic() - t0:.0f} s)")
    return name, ok, out


def error_lines(out: str) -> list[str]:
    """The listed errors when the script lists them, otherwise the end of its output."""
    lines = [ln.rstrip() for ln in out.splitlines() if ln.strip()]
    start = next((i for i, ln in enumerate(lines) if re.match(r"ERRORS \(\d+\)", ln)), None)
    if start is None:
        return lines[-15:]
    found = []
    for ln in lines[start + 1:]:
        if not ln.lstrip().startswith("- "):
            break
        found.append(ln)
    return found[:30] or lines[-15:]


def check(physproof: Path, live: Path, system: Path, forge: Path, ref: str, live_ref: str, base: str | None) -> int:
    pp_sha = commit_sha(physproof, ref)
    with ThreadPoolExecutor() as pool:
        list(pool.map(lambda r: git(r, "fetch", "-q", "origin", "main", timeout=60), (live, system, forge)))
    live_sha, sys_sha, forge_sha = commit_sha(live, live_ref), commit_sha(system, "origin/main"), commit_sha(forge, "origin/main")
    what = f"PhysProof {pp_sha[:8]} with physproof-live {live_sha[:8]}, physproof-system {sys_sha[:8]} and physproof-forge {forge_sha[:8]}"

    passes = common_git_dir(physproof) / "physproof-presync-passed"
    key = f"{pp_sha} {live_sha} {sys_sha} {forge_sha}"
    known = passes.read_text(encoding="utf-8").splitlines() if passes.is_file() else []
    if key in known:
        say(f"already passed: {what}")
        return 0

    say(f"checking {what}, about 90 s")
    tmp = scratch_dir("physproof-presync-")
    try:
        # The same layout as the job: the other repositories inside the physproof-live checkout.
        root = tmp / "live"
        pp, sy, fo = root / "_physproof_src", root / "_physproof_system_src", root / "_physproof_forge_src"
        snapshot(live, live_sha, root)
        snapshot(physproof, pp_sha, pp)
        snapshot(system, sys_sha, sy)
        snapshot(forge, forge_sha, fo)
        (root / "_fresh").mkdir()
        py = sys.executable or "python3"
        hygiene = [py, "scripts/check_lean_hygiene.py", "--physproof-dir", pp.name]
        if touches_vendor(physproof, base, pp_sha):
            hygiene.append("--vendor-audit")
        extract = [py, "scripts/extract_physproof.py", "--physproof-dir", pp.name, "--system-dir", sy.name, "--forge-dir", fo.name,
                   "--out-dir", "_fresh", "--env-manifest-raw", "public/data/env-manifest.json", "--build-profile", "public/data/build-profile.json"]
        verify = [py, "scripts/verify_dossiers.py", "--skip-hygiene", "--physproof-dir", pp.name, "--system-dir", sy.name,
                  "--env-manifest", "_fresh/env-manifest.json", "--citation-lock", f"{pp.name}/citation_lock.json"]
        pins = [py, f"{fo.name}/guards/rsi_guard.py", "verify-pin", "--repo", pp.name, "--pins-dir", f"{pp.name}/{PINS_DIR}"]
        stages = [("Lean hygiene", [hygiene]), ("dossiers and citation lock", [extract, verify]), (PINS_STAGE, [pins])]
        if (root / "scripts" / "generate_exhibits.py").is_file():
            exhibits_chk = [py, "scripts/generate_exhibits.py", "--check", "--physproof-dir", pp.name, "--system-dir", sy.name, "--forge-dir", fo.name]
            stages.append(("exhibits", [exhibits_chk]))
        schema = shutil.which("check-jsonschema", path=ENV.get("PATH"))
        if schema:
            stages.append(("formalization.yaml", [[schema, "--schemafile", "scripts/formalization.schema.json", f"{pp.name}/formalization.yaml"]]))
        with ThreadPoolExecutor() as pool:
            futures = [pool.submit(run_stage, name, root, *cmds) for name, cmds in stages]
            # Python runs stop() only between two steps of this thread. A signal that arrives just before a wait without a
            # time limit would be handled when the slowest stage ends, so this wait is cut into short ones.
            while wait(futures, timeout=0.5).not_done:
                pass
            results = [f.result() for f in futures]
    finally:
        shutil.rmtree(tmp, ignore_errors=True)

    failed = [(name, out) for name, ok, out in results if not ok]
    if not failed:
        passes.write_text("\n".join([*known, key][-PASSES_KEPT:]) + "\n", encoding="utf-8")
        say("passed: the corpus sync's checks and the pin check accept this commit")
        return 0
    text = ""
    for name, out in failed:
        lines = error_lines(out)
        text += "\n".join(lines) + "\n"
        print(f"\n{name}:\n" + "\n".join(lines), file=sys.stderr)
    print(file=sys.stderr)
    names = {name for name, _ in failed}
    effects = ["stop the corpus sync"] * bool(names - {PINS_STAGE}) + ["fail PhysProof's own CI"] * (PINS_STAGE in names)
    say(f"FAILED: pushing this to PhysProof main would {' and '.join(effects)}")
    for pattern, hint in HINTS:
        if pattern.search(text):
            say(f"fix: {hint}")
    return 1


def pushed_to_main(stdin: str) -> list[tuple[str, str | None]]:
    """`(new sha, sha now on the remote)` for each update of `main` in git's pre-push input."""
    updates = []
    for line in stdin.splitlines():
        parts = line.split()
        if len(parts) == 4 and parts[2] == "refs/heads/main" and set(parts[1]) != {"0"}:
            updates.append((parts[1], parts[3] if set(parts[3]) != {"0"} else None))
    return updates


def install_hook(physproof: Path, live: Path) -> int:
    hook = common_git_dir(physproof) / "hooks" / "pre-push"
    if git(physproof, "rev-parse", "--path-format=absolute", "--git-path", "hooks") != str(hook.parent):
        raise CannotRun("PhysProof uses a custom core.hooksPath; add the hook there by hand")
    if hook.exists() and HOOK_MARKER not in hook.read_text(encoding="utf-8", errors="replace"):
        raise CannotRun(f"{hook} already exists and is not this hook; it was left as it is")
    main_checkout = common_git_dir(live).parent  # a linked worktree may be removed later
    hook.parent.mkdir(exist_ok=True)
    hook.write_text(f"""#!/bin/sh
# {HOOK_MARKER}: run the corpus sync's checks before a push to GitHub main.
# Written by physproof-live/scripts/presync_check.py --install-hook. The check itself is read from physproof-live origin/main.
unset $(git rev-parse --local-env-vars)
live={shlex.quote(str(main_checkout))}
check="$(git -C "$live" show origin/main:scripts/presync_check.py)" || {{
  echo "[presync] scripts/presync_check.py was not found in $live, so this push was not checked and was stopped." >&2
  echo "[presync] Reinstall the hook from physproof-live, or push once without it: git push --no-verify" >&2
  exit 1
}}
exec python3 -c "$check" --live-dir "$live" --pre-push "$1" "$2"
""", encoding="utf-8")
    hook.chmod(0o755)
    say(f"installed {hook}")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(prog="presync_check.py", description="Run the corpus sync's checks on a local PhysProof commit")
    parser.add_argument("--physproof-dir", type=Path, help="PhysProof checkout (default: next to physproof-live)")
    parser.add_argument("--system-dir", type=Path, help="physproof-system checkout (default: next to physproof-live)")
    parser.add_argument("--forge-dir", type=Path, help="physproof-forge checkout (default: next to physproof-live)")
    parser.add_argument("--live-dir", type=Path, help="physproof-live checkout (default: the one holding this script)")
    parser.add_argument("--ref", default="HEAD", help="PhysProof commit to check (default: HEAD)")
    parser.add_argument("--live-ref", default="origin/main", help="physproof-live commit to check against (default: origin/main)")
    parser.add_argument("--install-hook", action="store_true", help="Install the PhysProof pre-push hook and exit")
    parser.add_argument("--pre-push", nargs=2, metavar=("REMOTE", "URL"), help="Used by the hook; reads git's pre-push input")
    args = parser.parse_args()
    for name in ("SIGTERM", "SIGHUP"):  # SIGHUP does not exist on Windows
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), stop)
    try:
        live = (args.live_dir or Path(__file__).resolve().parent.parent).resolve()
        beside = common_git_dir(live).parent.parent
        system = (args.system_dir or beside / "physproof-system").resolve()
        forge = (args.forge_dir or beside / "physproof-forge").resolve()
        if args.pre_push:
            updates = pushed_to_main(sys.stdin.read())
            if "github.com" not in args.pre_push[1] or not updates:
                return 0
            return max(check(Path.cwd(), live, system, forge, sha, "origin/main", base) for sha, base in updates)
        physproof = (args.physproof_dir or beside / "PhysProof").resolve()
        if args.install_hook:
            return install_hook(physproof, live)
        for repo, ref in ((physproof, args.ref), (live, args.live_ref)):
            if ref == "HEAD" and git(repo, "status", "--porcelain", "--untracked-files=no"):
                say(f"note: {repo.name} has uncommitted changes, which are not checked")
        git(physproof, "fetch", "-q", "origin", "main", timeout=60)
        return check(physproof, live, system, forge, args.ref, args.live_ref, commit_sha(physproof, "origin/main"))
    except CannotRun as e:
        say(f"could not run: {e}")
        if args.pre_push:
            say("the push was stopped because it was not checked. To push without the check: git push --no-verify")
        return 2


if __name__ == "__main__":
    sys.exit(main())
