#!/usr/bin/env python3
"""Pass on to the live feed what happens on GitHub: cards that agents wrote, short notes on their branches, and summaries.

    python3 scripts/live_watch.py --recap 3       # runs until it is stopped, one round a minute
    python3 scripts/live_watch.py --once --dry-run --catch-up 60

An agent that found something worth telling adds a line to the message of its commit. It becomes a card in the feed if Claude
Code on this computer finds in it no claim of a result, unless it is on main, and nothing about other people's work:

    Live: DEAD END | An agent's trial with three layers failed. | The agent wants to try another cut-off next.

With `--recap 3`, live_cards.py also writes a few cards every three hours about what the agents thought and committed. The
rest is routine and gets at most one note an hour for each topic: the first line of the latest commit, if an agent wrote it
and nothing in it could be private or a claim. Branches without such a line or a test result say nothing. On the computer
that starts the Colab machines it also says how many are at work, and when nothing of their work has reached the feed.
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
from datetime import datetime
from pathlib import Path

from live_cards import MIN_LINES, fetch, second_reading, thoughts, write_cards
from live_note import CLAIM_RE, PLAIN_RE, UNSAFE_RE, about_others, card_event, clean, note_event, own_words, post

OWNER = "mischa-thisness"
REPOS = {
    "PhysProof": "The Lean library",
    "physproof-live": "This site",
    "physproof-system": "The operating system and the chip",
    "physproof-forge": "The tools for paid machines",
}
STATE = Path(os.environ.get("XDG_STATE_HOME") or Path.home() / ".local/state") / "physproof-live-watch.json"
MACHINES = Path.home() / ".config" / "bitflux"  # the lists of Colab machines that this computer started
OURS_RE = re.compile(r"(physproof|vendor|lean|rung2|pi-lab)[-_]")  # other projects use machines too
MACHINES_KEY = "machines:"
CARD_KEY = "card:"
AT_WORK_S = 900  # a machine that got no command for longer is not counted
SILENT_S = 600
ROUND_S = 60
QUIET_S = 3600  # at most one note in this time for each topic
MACHINES_QUIET_S = 1800
TRY_AGAIN_S = 1800  # after a summary that could not be written
CARD_RE = re.compile(r"^Live: *([A-Z ]+?) *\| *(.+?) *\| *(.+)$", re.M)
RESULT_RE = re.compile(r"^passed (\d+), failed (\d+)(?:, blocked (\d+))?", re.M)
ERRORS = "-errors"  # the branch with the compiler's output for the branch of the same name
AGENT_RE = re.compile(r"(?P<claude>claude)[/-]|(?P<gemini>neon|gemini|agy|antigravity)[/-]")
SKIP_RE = re.compile(r"^(dependabot|renovate|gh-pages|backup|zima)\b")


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
    if clean(line) != line or clean(words) != words or not PLAIN_RE.fullmatch(words) or UNSAFE_RE.search(words) or about_others(words):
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
    """Where a branch stands: what compiles, how many commits are new, and the latest that can be quoted. A bare count says nothing."""
    parts = []
    if result:
        parts.append(f"{result[0]} of {plural(result[1], 'file')} compile in the last test.")
    mine = [m for m in messages if not re.match(r"Merge (branch|remote|pull)", m)]
    if mine:
        said = next((words for m in reversed(mine) if agent_of(m) and (words := safe_words(m, is_draft=not is_main))), "")
        if said:
            parts.append(f"{plural(len(mine), 'new commit')}{' on main' if is_main else ''}. The latest: {short(said, 180)}.")
    return " ".join(" ".join(parts).split())


class Watch:
    def __init__(self, state: dict, *, catch_up_s: float = 0, repos: tuple[str, ...] = tuple(REPOS), recap_s: float = 0, recap_url: str = "") -> None:
        self.state = state
        self.repos = repos
        self.catch_up_s = catch_up_s
        self.recap_s = recap_s
        self.recap_url = recap_url
        for key in ("refs", "topics", "posted", "waiting"):
            state.setdefault(key, {})
        # Titles of cards that went out, cards that wait for the second reading or for sending, and commits for the next summary.
        for key in ("cards", "cards_to_check", "cards_waiting", "commits"):
            state.setdefault(key, [])
        for key in ("sessions", "steps"):  # until the end of 2026 it counted steps here
            state.pop(key, None)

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
            if branch != "main" and any(len(c.get("parents", ())) > 1 for c in commits):  # main was merged in: its commits aren't this branch's
                own = {c["sha"] for c in api(f"{repo}/compare/main...{new}")["commits"]}
                commits = [c for c in commits if c["sha"] in own]
        else:
            commits = [api(f"{repo}/commits/{new}")]
        messages = [c["commit"]["message"] for c in commits]
        wait["messages"] += messages
        for message in messages:
            if agent := agent_of(message):
                self.read_message(message, agent, is_main=branch == "main")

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

    # -- cards ------------------------------------------------------------------------------------------------------------
    def read_message(self, message: str, agent: str, *, is_main: bool) -> None:
        """Takes the cards out of the message of a commit, and keeps the rest for the next summary."""
        for tag, title, text in CARD_RE.findall(message):
            if title in self.state["cards"] or any(title in c["says"] for c in self.state["cards_to_check"]) or any(title in e["text"] for e in self.state["cards_waiting"]):
                continue  # the same commit came to another branch or to main
            try:
                event = card_event(tag, title, text, model=agent, is_draft=not is_main)
                allowed = ["not_supported", "outdated", *(["claims_result", "speaks_for_us"] if is_main else [])]  # who writes such a line knows more than the message says
                self.state["cards_to_check"].append({"event": event, "says": f"{tag}. {title} {text}", "lines": message[:2000], "allowed": allowed})
            except ValueError as err:
                log(f"a card in a commit: {err}")
        said = clean(" ".join(line for line in message.splitlines() if line and not re.match(r"[A-Z][\w-]+: ", line)))[:600]
        if self.recap_s and said and all(c["text"] != said for c in self.state["commits"]):
            self.state["commits"] = [*self.state["commits"], {"ts": time.time(), "who": agent, "text": said}][-300:]

    def write_recap(self, now: float) -> None:
        """Every few hours, a few cards about what the agents thought and committed. A stretch with little in it waits for the next."""
        since = self.state.setdefault("recap_at", now)
        if not self.recap_s or now - since < self.recap_s or now < self.state.get("recap_not_before", 0):
            return
        self.state["recap_not_before"] = now + TRY_AGAIN_S
        lines = [{"id": f"C{i}", **c} for i, c in enumerate(self.state["commits"], 1)] + thoughts(self.recap_url, max(since, now - 2 * self.recap_s))
        if len(lines) < MIN_LINES:
            return
        self.state["cards_waiting"] += write_cards(lines, self.state["cards"], now=now, log=log)
        self.state["recap_at"] = now
        self.state["commits"] = []

    def check_cards(self, now: float) -> None:
        if not self.state["cards_to_check"] or now < self.state.get("check_not_before", 0):
            return
        self.state["check_not_before"] = now + TRY_AGAIN_S
        self.state["cards_waiting"] += second_reading(self.state["cards_to_check"], log=log)
        self.state["cards_to_check"] = []
        del self.state["check_not_before"]

    def cards_to_post(self, now: float) -> list[tuple[str, dict]]:
        for step in (self.check_cards, self.write_recap):
            try:
                step(now)
            except Exception as err:  # noqa: BLE001  the cards that are ready go out all the same
                log(f"cards: {type(err).__name__}")
        return [(CARD_KEY, event) for event in self.state["cards_waiting"]]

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
        if now - self.state["posted"].get(MACHINES_KEY, 0) < MACHINES_QUIET_S:
            return []
        self.state["machines_new"] = state
        text = machines_text(count, state["live"], quiet if is_silent else 0)
        return [(MACHINES_KEY, note_event("Colab machines", text, model="Colab", is_draft=False))]

    # -- one round --------------------------------------------------------------------------------------------------------
    def look(self, url: str = "") -> list[tuple[str, dict]]:
        now = time.time()
        out = []
        looks = [(repo, lambda r=repo: self.look_at_repo(r)) for repo in self.repos]
        for name, look in looks:
            try:
                look()
            except Exception as err:  # noqa: BLE001  one source must not stop the others
                log(f"{name}: {type(err).__name__}")
        collects = [lambda: self.pushes_to_post(now), lambda: self.cards_to_post(now)] + ([lambda: self.machines_to_post(now, url)] if url else [])
        for collect in collects:
            try:
                out += collect()
            except Exception as err:  # noqa: BLE001
                log(f"notes: {type(err).__name__}")
        return out

    def mark_posted(self, key: str, event: dict) -> None:
        if key == CARD_KEY:
            self.state["cards_waiting"].remove(event)
            self.state["cards"] = [*self.state["cards"], re.search(r"\| plain=(.+?) \|", event["text"])[1]][-300:]
            return
        self.state["posted"][key] = time.time()
        self.state["waiting"].pop(key, None)
        if key == MACHINES_KEY:
            self.state["machines"] = self.state.pop("machines_new")


def parse_time(text: str) -> float:
    return datetime.fromisoformat(text.replace("Z", "+00:00")).timestamp()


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


OTHER = "another project"
PATH_RE = re.compile(r"(?:(?<![\w.:/~-])|(?<=file://))(?:~|/|[\w.@+-]+/)(?:\\ |[\w.@+/-])*|(?<![\w./~-])\.\.")
GO_RE = re.compile(r"\s*cd[ \t]+(?P<to>[~/][\w.@+/-]*)[ \t]*(?:\n|;|&&)")
# After one of these, a command may work somewhere else, on another computer, or in a folder that only its variable knows.
MOVES_RE = re.compile(
    r"\b(?:cd|pushd|popd|chdir|eval|ssh|scp|rsync|find)\b|\s(?:-\w*C|--chdir|--directory|--git-dir|--work-tree|-R|--repo)\b|\$\{?\w+\}?/"
    r"|(?<![\w./])\.\.(?:/(?![\w.])|(?![\w./]))|[\"']Projects/|\brepos/"
)
_REPO_OF: dict[str, str] = {}


def repo_of(folder: str) -> str:
    """The name of our repository that a folder belongs to, OTHER, or nothing for a folder that says nothing, such as /tmp."""
    if folder not in _REPO_OF:
        _REPO_OF[folder] = OTHER  # for copies that name each other as their source
        try:
            urls = re.findall(r"^\S+ (.+)$", run("git", "-C", folder, "config", "--get-regexp", r"^remote\..*\.url$", timeout=10), re.M)
        except (subprocess.SubprocessError, OSError):
            urls = []
        github = [re.match(rf"(?:https://(?:[^@/]+@)?github\.com/|(?:ssh://)?git@github\.com[:/]){OWNER}/([\w.-]+?)(\.git)?/?$", url) for url in urls]
        names = [m.group(1) for m in github if m] or [repo_of(url) for url in urls if url.startswith("/")]  # or a copy of a copy
        home = str(Path.home())
        if urls:
            _REPO_OF[folder] = names[0] if names and set(names) <= set(REPOS) else OTHER
        else:  # tools keep their files in hidden folders, and the coordination board is ours but in no repository
            is_neutral = folder in (home, f"{home}/Projects") or not folder.startswith(f"{home}/") or folder.startswith(f"{home}/.")
            _REPO_OF[folder] = "" if is_neutral or folder.lower().startswith(f"{home}/projects/physproof".lower()) else OTHER
    return _REPO_OF[folder]


def folder_of(path: str, cwd: str) -> str:
    """The folder a path is in, or the closest one above it that exists."""
    folder = Path(os.path.normpath(os.path.join(cwd, os.path.expanduser(path.replace("\\ ", " ")))))
    while not os.path.isdir(folder) and folder != folder.parent:
        if str(folder.parent) in (str(Path.home()), f"{Path.home()}/Projects"):
            break  # a name right below these that is gone, or that was cut off, may be another project
        folder = folder.parent
    return str(folder)


def start_of(command: str, cwd: str) -> str:
    """The folder a command works in: where it goes first, if it goes nowhere else after that, or the session's folder."""
    go = GO_RE.match(command)
    folder = os.path.normpath(os.path.expanduser(go["to"])) if go else ""
    return folder if go and os.path.isdir(folder) and not MOVES_RE.search(command, go.end()) else cwd


def repo_of_step(given: object, cwd: str, *, is_glob: bool = False) -> str:
    """The one of our repositories in which a step works, or nothing if it is somewhere else or also touches another project."""
    given = given if isinstance(given, dict) else {}
    paths = [given[k] for k in ("file_path", "notebook_path", "path") if isinstance(given.get(k), str)]
    start = cwd
    if isinstance(pattern := given.get("pattern"), str) and "/" in pattern and is_glob:
        paths.append(re.split(r"[*?\[{]", pattern)[0])
    if isinstance(command := given.get("command"), str):
        command = re.sub(r"\$(?:PWD\b|\{PWD\})", ".", re.sub(r"\$(?:HOME\b|\{HOME\})", "~", command))
        paths += PATH_RE.findall(command)
        start = start_of(command, cwd)
    repos = [repo for folder in dict.fromkeys(folder_of(p, start) for p in paths) if (repo := repo_of(folder))] or [repo_of(cwd)]
    return "" if OTHER in repos or repo_of(cwd) == OTHER else repos[0]


def log(text: str) -> None:
    print(time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), text, file=sys.stderr, flush=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Pass on pushes, cards and summaries to the live feed.")
    ap.add_argument("--url", default=os.environ.get("PHYSPROOF_SYNC_URL", "https://physproof.thisness.us"))
    ap.add_argument("--state", type=Path, default=STATE, help="Where it remembers what it has seen")
    ap.add_argument("--catch-up", type=float, default=0, metavar="MIN", help="On the first run, also pass on pushes of the last MIN minutes")
    ap.add_argument("--recap", type=float, default=0, metavar="HOURS", help="Let Claude Code on this computer write a few cards about each stretch of so many hours")
    ap.add_argument("--machines", action="store_true", help="Also say how many Colab machines this computer has at work")
    ap.add_argument("--once", action="store_true", help="One round, then stop")
    ap.add_argument("--dry-run", action="store_true", help="Print the notes, send and remember nothing")
    args = ap.parse_args()
    state = json.loads(args.state.read_text()) if args.state.is_file() else {}
    watch = Watch(state, catch_up_s=args.catch_up * 60, recap_s=args.recap * 3600, recap_url=args.url)
    while True:
        started = time.monotonic()
        for key, event in watch.look(args.url if args.machines else ""):
            if args.dry_run:
                print(json.dumps(event, ensure_ascii=False))
                continue
            try:
                post([event], url=args.url)
                watch.mark_posted(key, event)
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
