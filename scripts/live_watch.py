#!/usr/bin/env python3
"""Pass on to the live feed what happens where no sender runs: pushes of all threads, and Claude's sessions on this computer.

    python3 scripts/live_watch.py                 # runs until it is stopped, one round a minute
    python3 scripts/live_watch.py --once --dry-run --catch-up 60

Work in the cloud and short test builds have no sender, but both push to GitHub, so their branches say where they stand. The
first line of a commit is passed on only if an agent wrote it and nothing in it could be private or a claim. Otherwise the
commit is only counted, because the feed keeps everything forever. Of a
session on this computer only the number of files read, edits and commands is sent: no words, names or paths. Only the four
repositories below count. A session that also works somewhere else is left out. On the computer that starts the Colab
machines it also says how many are at work, and when they are at work but nothing has reached the feed.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path

from live_note import CLAIM_RE, clean, note_event, own_words, post

OWNER = "mischa-thisness"
REPOS = {
    "PhysProof": "The Lean library",
    "physproof-live": "This site",
    "physproof-system": "The operating system and the chip",
    "physproof-forge": "The tools for paid machines",
}
STATE = Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "physproof-live-watch.json"
SESSIONS = Path.home() / ".claude" / "projects"
MACHINES = Path.home() / ".config" / "bitflux"  # the lists of Colab machines that this computer started
OURS_RE = re.compile(r"(physproof|vendor|lean|rung2|pi-lab)[-_]")  # other projects use machines too
MACHINES_KEY = "machines:"
AT_WORK_S = 900  # a machine that got no command for longer is not counted
SILENT_S = 600
ROUND_S = 60
QUIET_S = 300  # at most one note in this time for each topic
RESULT_RE = re.compile(r"^passed (\d+), failed (\d+)(?:, blocked (\d+))?", re.M)
ERRORS = "-errors"  # the branch with the compiler's output for the branch of the same name
AGENT_RE = re.compile(r"(?P<claude>claude)[/-]|(?P<gemini>neon|gemini|agy|antigravity)[/-]")
# Words that may be passed on: plain letters, numbers and signs. No addresses, folders, names of code, or long strings.
PLAIN_RE = re.compile(r"[A-Za-z0-9 ,.;:'\"“”‘’()+\-–—/#%&×…²³⁺α-ωΑ-Ω−≤≥→é]+")
UNSAFE_RE = re.compile(
    r"://|(^|\s)\.{0,2}/|/[^\s/]+/|\d+\.\d+\.\d+\.\d+|[0-9a-f]*:[0-9a-f]*:|\S{25,}|\b\w+\.(com|net|org|io|dev|local|us)\b"
    r"|\b[a-z]+-[a-z]+-om\b|\bzima\b|passw|secret|token|credential|private|\b(pass|pin|key|keys|login|iban|user)\b"
    r"|(\d ?){6}|%[0-9a-f]{2}|\b(?=[a-z]*\d)(?=\d*[a-z])[a-z0-9]{10,}\b",
    re.I,
)
SKIP_RE = re.compile(r"^(dependabot|renovate|gh-pages|backup|zima)\b")
TOOLS = {"Read": "read", "Grep": "read", "Glob": "read", "Edit": "edits", "Write": "edits", "MultiEdit": "edits", "NotebookEdit": "edits", "Bash": "commands"}


def run(*cmd: str, timeout: int = 60) -> str:
    return subprocess.run(cmd, check=True, capture_output=True, text=True, timeout=timeout, stdin=subprocess.DEVNULL).stdout


def api(path: str) -> object:
    return json.loads(run("gh", "api", f"repos/{OWNER}/{path}"))


def plural(n: int, one: str) -> str:
    return f"{n} {one}" if n == 1 else f"{n} {one}s"


def plain_subject(message: str) -> str:
    """The first line of a commit or the title of a pull request, without `fix(live): ` and numbers of pull requests."""
    line = re.sub(r"^[a-z]+(\([^)]*\))?!?:\s*", "", message.strip().split("\n")[0])
    line = " ".join(re.sub(r"\(?#\d+\)?", "", line).split()).rstrip(" .:")
    return line[:1].upper() + line[1:]


def short(text: str, limit: int) -> str:
    return text if len(text) <= limit else text[: limit - 2].rsplit(" ", 1)[0].rstrip(",:;") + " …"


def safe_words(raw: str, *, is_draft: bool = True) -> str:
    """The first line of `raw` in plain words, or nothing if it could hold something private or, for a draft, a claim."""
    if not own_words():  # only the list in ~/.config/physproof-live/redact.txt knows names, so without it no words are safe
        return ""
    line = raw.strip().split("\n")[0]
    words = plain_subject(line)
    # The rules know secrets by their first letters, so the text is checked as it came and again as it will be sent.
    if clean(line) != line or clean(words) != words or not PLAIN_RE.fullmatch(words) or UNSAFE_RE.search(words):
        return ""
    return "" if is_draft and CLAIM_RE.search(words) else words


def agent_of(message: str) -> str:
    """The agent that wrote a commit, by its own last lines, or nothing."""
    found = re.findall(r"^co-authored-by: *(claude|gemini|antigravity)\b", message, re.I | re.M)
    return "" if not found else "Claude" if found[-1].lower() == "claude" else "Antigravity"


def topic_of(repo: str, branch: str, title: str = "") -> str:
    """What the work on a branch is about: its pull request says it best, then the name of the branch, then the repository."""
    if AGENT_RE.match(branch):
        slug = re.sub(r"^(burst|landing|wip)-", "", branch.split("/")[-1])
        name = "" if slug.startswith("project-thread-") or clean(branch) != branch else slug.replace("-", " ")
        for raw in (title, name):
            if re.search(r"[a-z0-9]", words := safe_words(raw), re.I):
                return short(words, 60)
    return REPOS[repo]


def push_text(messages: list[str], result: tuple[int, int] | None, *, is_main: bool) -> str:
    """Where a branch stands: what compiles, how many commits are new, and the latest that can be quoted."""
    parts = []
    if result:
        parts.append(f"{result[0]} of {plural(result[1], 'file')} compile in the last test.")
    mine = [m for m in messages if not re.match(r"Merge (branch|remote|pull)", m)]
    if mine:
        said = next((words for m in reversed(mine) if agent_of(m) and (words := safe_words(m, is_draft=not is_main))), "")
        parts.append(f"{plural(len(mine), 'new commit')}{' on main' if is_main else ''}." + (f" The latest: {short(said, 180)}." if said else ""))
    return " ".join(" ".join(parts).split())


class Watch:
    def __init__(self, state: dict, *, catch_up_s: float = 0, repos: tuple[str, ...] = tuple(REPOS)) -> None:
        self.state = state
        self.repos = repos
        self.catch_up_s = catch_up_s
        for key in ("refs", "topics", "posted", "waiting", "sessions"):
            state.setdefault(key, {})

    # -- GitHub ---------------------------------------------------------------------------------------------------------
    def look_at_repo(self, repo: str) -> None:
        lines = run("git", "ls-remote", f"git@github.com:{OWNER}/{repo}.git", "refs/heads/*").splitlines()
        now = {ref.removeprefix("refs/heads/"): sha for sha, ref in (line.split("\t") for line in lines)}
        known = self.state["refs"].get(repo)
        seen = dict(known or {})
        for branch, sha in now.items():
            if seen.get(branch) == sha or SKIP_RE.match(branch):
                continue
            if known is not None or self.catch_up_s:
                try:
                    self.look_at_push(repo, branch, seen.get(branch), sha, is_first_look=known is None)
                except Exception as err:  # noqa: BLE001  one odd branch must not stop the others
                    log(f"a branch of {repo}: {type(err).__name__}")
            seen[branch] = sha
        self.state["refs"][repo] = {b: s for b, s in seen.items() if b in now}

    def look_at_push(self, repo: str, branch: str, old: str | None, new: str, *, is_first_look: bool) -> None:
        if is_first_look:
            when = api(f"{repo}/commits/{new}")["commit"]["committer"]["date"]
            if time.time() - parse_time(when) > self.catch_up_s:
                return
        base = branch.removesuffix(ERRORS)
        key = f"{repo}:{base}"
        wait = self.state["waiting"].setdefault(key, {"messages": [], "result": None})
        if base != branch:
            text = base64.b64decode(api(f"{repo}/contents/ERRORS.txt?ref={new}")["content"]).decode(errors="replace")
            if found := RESULT_RE.search(text):
                passed, *others = (int(n or 0) for n in found.groups())
                wait["result"] = [passed, passed + sum(others)]
            return
        if old:
            try:
                commits = api(f"{repo}/compare/{old}...{new}")["commits"]
            except subprocess.CalledProcessError:  # the branch was rewritten
                commits = [api(f"{repo}/commits/{new}")]
        else:
            commits = [api(f"{repo}/commits/{new}")]
        wait["messages"] += [c["commit"]["message"] for c in commits]

    def pushes_to_post(self, now: float) -> list[tuple[str, dict]]:
        out = []
        for key, wait in list(self.state["waiting"].items()):
            if now - self.state["posted"].get(key, 0) < QUIET_S:
                continue
            try:
                if event := self.push_event(key, wait):
                    out.append((key, event))
                    continue
            except Exception as err:  # noqa: BLE001  one odd branch must not stop the others
                log(f"a note on a branch: {type(err).__name__}")
            del self.state["waiting"][key]
        return out

    def push_event(self, key: str, wait: dict) -> dict | None:
        repo, branch = key.split(":", 1)
        is_main = branch == "main"
        on = AGENT_RE.match(branch)
        agent = next(filter(None, map(agent_of, reversed(wait["messages"]))), "") or ("Claude" if on and on["claude"] else "Antigravity" if on else "")
        text = push_text(wait["messages"], wait["result"], is_main=is_main)
        if not text:
            return None
        if key not in self.state["topics"]:
            pulls = [] if is_main else api(f"{repo}/pulls?head={OWNER}:{branch}&state=all&per_page=1")
            is_agents = bool(pulls) and "[Claude Code](" in (pulls[0].get("body") or "")
            self.state["topics"][key] = topic_of(repo, branch, pulls[0]["title"] if is_agents else "")
        return note_event(self.state["topics"][key], text, model=agent or "GitHub", is_draft=not is_main)

    # -- Claude's sessions on this computer -------------------------------------------------------------------------------
    def look_at_sessions(self, now: float) -> None:
        for path in SESSIONS.glob("*/**/*.jsonl") if SESSIONS.is_dir() else ():
            info = path.stat()
            if now - info.st_mtime > 3600:
                continue
            seen = self.state["sessions"].setdefault(str(path), {"at": info.st_size, "is_ours": None, "read": 0, "edits": 0, "commands": 0})
            with path.open("rb") as f:
                if seen["is_ours"] is None:
                    seen["is_ours"] = True
                    old = f.read(seen["at"])
                    seen["at"] = old.rfind(b"\n") + 1  # the last line may be half written
                    count_tools(old.splitlines(), seen, is_counted=False)
                f.seek(seen["at"])
                new = f.read()
            whole = new[: new.rfind(b"\n") + 1]
            seen["at"] += len(whole)
            count_tools(whole.splitlines(), seen, is_counted=True)

    def sessions_to_post(self, now: float) -> list[tuple[str, dict]]:
        total: dict[str, dict] = {}
        for seen in self.state["sessions"].values():
            if seen["is_ours"] and seen.get("repo") and seen["read"] + seen["edits"] + seen["commands"]:
                t = total.setdefault(seen["repo"], {"read": 0, "edits": 0, "commands": 0})
                for k in t:
                    t[k] += seen[k]
        out = []
        for repo, t in total.items():
            key = f"session:{repo}"
            if now - self.state["posted"].get(key, 0) < QUIET_S:
                continue
            did = [f"{plural(t['read'], 'file')} read"] if t["read"] else []
            did += [plural(t[k], k[:-1]) for k in ("edits", "commands") if t[k]]
            out.append((key, note_event(f"{REPOS[repo]}, on a computer", f"{', '.join(did)} since the last note.")))
        return out

    # -- Colab machines ---------------------------------------------------------------------------------------------------
    def machines_to_post(self, now: float, url: str) -> list[tuple[str, dict]]:
        count = machines_at_work(now)
        before = self.state.get("machines", {})
        if not count and not before.get("count"):
            return []
        events = [e for e in fetch(url, "log=live&room=main&limit=200")["events"] if e.get("module") != "note:colab-machines"]
        runs = fetch(url, "log=builds&room=main&limit=20")["runs"]
        live = sum(r["status"] == "running" and now - r["updated_at"] / 1000 < SILENT_S for r in runs)
        quiet = now - max((e["ts"] for e in events), default=0) / 1000
        is_silent = count > 0 and quiet > SILENT_S
        state = {"count": count, "live": min(live, count), "is_silent": is_silent}
        # A change is news. Silence is said again every half hour, because it must not look like rest.
        if state == before and not (is_silent and now - self.state["posted"].get(MACHINES_KEY, 0) > 1800):
            return []
        if now - self.state["posted"].get(MACHINES_KEY, 0) < QUIET_S:
            return []
        self.state["machines_new"] = state
        text = machines_text(count, state["live"], quiet if is_silent else 0)
        return [(MACHINES_KEY, note_event("Colab machines", text, model="Colab", is_draft=False))]

    # -- one round --------------------------------------------------------------------------------------------------------
    def look(self, url: str = "") -> list[tuple[str, dict]]:
        now = time.time()
        out = []
        looks = [(repo, lambda r=repo: self.look_at_repo(r)) for repo in self.repos] + [("sessions", lambda: self.look_at_sessions(now))]
        for name, look in looks:
            try:
                look()
            except Exception as err:  # noqa: BLE001  one source must not stop the others
                log(f"{name}: {type(err).__name__}")
        collects = [lambda: self.pushes_to_post(now), lambda: self.sessions_to_post(now)] + ([lambda: self.machines_to_post(now, url)] if url else [])
        for collect in collects:
            try:
                out += collect()
            except Exception as err:  # noqa: BLE001
                log(f"notes: {type(err).__name__}")
        return out

    def mark_posted(self, key: str) -> None:
        self.state["posted"][key] = time.time()
        self.state["waiting"].pop(key, None)
        if key == MACHINES_KEY:
            self.state["machines"] = self.state.pop("machines_new")
        if key.startswith("session:"):
            for seen in self.state["sessions"].values():
                if seen.get("repo") == key.removeprefix("session:"):
                    seen.update(read=0, edits=0, commands=0)


def parse_time(text: str) -> float:
    return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp()


def fetch(url: str, query: str) -> dict:
    req = urllib.request.Request(f"{url.rstrip('/')}/?{query}", headers={"User-Agent": "physproof-live-watch/1.0", "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.load(resp)


def machines_at_work(now: float) -> int:
    """How many of our Colab machines got a command lately. The names stay here."""
    count = 0
    for path in MACHINES.glob("colab_sessions_*.json"):
        for name, machine in json.loads(path.read_text() or "{}").items():
            last = (machine.get("last_execution") or [None])[-1]
            count += bool(OURS_RE.match(name) and last and now - datetime.fromisoformat(last).timestamp() < AT_WORK_S)
    return count


def machines_text(count: int, live: int, quiet_s: float) -> str:
    if not count:
        return "None is at work any more."
    text = f"{plural(count, 'machine')} {'is' if count == 1 else 'are'} at work."
    if quiet_s:
        return f"{text} But nothing has reached this feed for {round(quiet_s / 60)} minutes, so a sender may be missing."
    if live == count:
        return f"{text} {'It sends' if count == 1 else 'All send'} every file as it compiles."
    return f"{text} {live or 'None'} of them {'sends' if live == 1 else 'send'} every file as it compiles. The others report when a test is done."


_REPO_OF: dict[str, str] = {}


def repo_of(folder: str) -> str:
    """The name of our repository that a folder belongs to, or nothing."""
    if folder not in _REPO_OF:
        try:
            url = run("git", "-C", folder, "remote", "get-url", "origin", timeout=10).strip()
        except (subprocess.SubprocessError, OSError):
            url = ""
        found = re.match(rf"(?:https://(?:[^@/]+@)?github\.com/|(?:ssh://)?git@github\.com[:/]){OWNER}/([\w.-]+?)(\.git)?/?$", url)
        _REPO_OF[folder] = found.group(1) if found and found.group(1) in REPOS else ""
    return _REPO_OF[folder]


def count_tools(lines: list[bytes], seen: dict, *, is_counted: bool) -> None:
    """Counts what a session did. One line from a folder outside our repositories, and the whole session is left out for good."""
    for raw in lines:
        try:
            line = json.loads(raw)
        except ValueError:
            continue
        if not isinstance(line, dict):
            continue
        if isinstance(folder := line.get("cwd"), str) and folder:
            if repo := repo_of(folder):
                seen["repo"] = repo
            else:
                seen["is_ours"] = False
        message = line.get("message") if line.get("type") == "assistant" else None
        content = message.get("content") if isinstance(message, dict) else None
        for part in content if is_counted and isinstance(content, list) else ():
            if isinstance(part, dict) and part.get("type") == "tool_use" and (kind := TOOLS.get(part.get("name"))):
                seen[kind] += 1


def log(text: str) -> None:
    print(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), text, file=sys.stderr, flush=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Pass on pushes and local Claude sessions to the live feed.")
    ap.add_argument("--url", default=os.environ.get("PHYSPROOF_SYNC_URL", "https://physproof.thisness.us"))
    ap.add_argument("--state", type=Path, default=STATE, help="Where it remembers what it has seen")
    ap.add_argument("--catch-up", type=float, default=0, metavar="MIN", help="On the first run, also pass on pushes of the last MIN minutes")
    ap.add_argument("--no-github", action="store_true", help="Only the sessions on this computer: one computer is enough for GitHub")
    ap.add_argument("--machines", action="store_true", help="Also say how many Colab machines this computer has at work")
    ap.add_argument("--once", action="store_true", help="One round, then stop")
    ap.add_argument("--dry-run", action="store_true", help="Print the notes, send and remember nothing")
    args = ap.parse_args()
    state = json.loads(args.state.read_text()) if args.state.is_file() else {}
    watch = Watch(state, catch_up_s=args.catch_up * 60, repos=() if args.no_github else tuple(REPOS))
    while True:
        started = time.monotonic()
        for key, event in watch.look(args.url if args.machines else ""):
            if args.dry_run:
                print(json.dumps(event, ensure_ascii=False))
                continue
            try:
                post([event], url=args.url)
                watch.mark_posted(key)
            except Exception as err:  # noqa: BLE001  it is tried again in the next round
                log(f"not sent: {type(err).__name__}")
        if not args.dry_run:
            args.state.parent.mkdir(parents=True, exist_ok=True)
            new = args.state.with_suffix(".new")
            new.write_text(json.dumps(state))
            new.replace(args.state)
        if args.once:
            return
        time.sleep(max(1, ROUND_S - (time.monotonic() - started)))


if __name__ == "__main__":
    main()
