#!/usr/bin/env python3
"""One line of a running job that the site can draw at once, without a release.

A job prints lines such as

    [WATCH|ring|tick] {"v":1,"run":"ring-cal-07","n":12,"t":1798900000,"plan":"1a2b3c4","part":"planted signals","done":410,"of":2000,"num":{"found":388}}

The program that started the job passes them on to the live feed. It holds the key of the feed, the job never does.
Kinds: `tick` (numbers of this moment), `state` (everything that somebody needs who opens the page now), `end`.
A line never says whether a pass mark was met. That stands in the commit with the result.

    from watch_line import Watch
    w = Watch("ring", "ring-cal-07", plan="1a2b3c4")
    w.tick("planted signals", 410, 2000, num={"found": 388})
    w.state("planted signals", 410, 2000, series={"ratio": [[1, 1.4], [2, 1.5]]})
    w.end("done")

On the command line: `watch_line.py check < LOG` and, in physproof-live/scripts, `watch_line.py send --job turn ... [--post]`.
Python 3.10, standard library only.
"""
from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time

JOBS = ("ring", "swing", "turn", "engine")
KINDS = ("tick", "state", "end")
ENDS = ("done", "failed", "stopped")
ROOM = "lab"  # one room for all jobs: the room `engine` has a key of its own
MAX_LINE = 3500
MAX_TEXT = 120
MAX_NUMBERS = 24
MAX_SERIES = 8
MAX_POINTS = 64
TICK_S, STATE_S = 15.0, 240.0
LINE = re.compile(r"^\[WATCH\|([a-z]+)\|([a-z]+)\] (\{.*\})$")
NAME = re.compile(r"^[a-z][a-z0-9_]{0,31}$")
RUN = re.compile(r"^[a-z0-9][a-z0-9-]{2,47}$")
PLAN = re.compile(r"^[0-9a-f]{7,40}$")
FIELDS = {"v", "run", "n", "t", "plan", "part", "done", "of", "num", "series", "note", "status"}
# A path, an address or a key has no business here, and a verdict comes only with the commit of the result.
BAD_TEXT = re.compile(r"[/\\@]|://|token|secret|passw|\bkeys?\b|\b(?:passed|proved|confirmed|refuted|verdict|first ever)\b", re.I)


def _number(x: object) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool) and math.isfinite(x)


def problems(job: str, kind: str, d: object) -> list[str]:
    """Everything that is wrong with the content of a line. An empty list means that it may go out."""
    if not isinstance(d, dict):
        return ["not an object"]
    bad: list[str] = []
    if job not in JOBS:
        bad.append(f"unknown job {job}")
    if kind not in KINDS:
        bad.append(f"unknown kind {kind}")
    if set(d) - FIELDS:
        bad.append(f"unknown fields {sorted(set(d) - FIELDS)}")
    if d.get("v") != 1:
        bad.append("v is not 1")
    if not isinstance(d.get("run"), str) or not RUN.match(d["run"]):
        bad.append("run is missing or odd")
    if not isinstance(d.get("plan"), str) or not PLAN.match(d["plan"]):
        bad.append("plan is not the id of a commit")
    for key in ("n", "t", "done", "of"):
        if not _number(d.get(key)) or d[key] < 0:
            bad.append(f"{key} is not a number")
    texts = [d.get("part"), d.get("note", "")]
    num, series = d.get("num", {}), d.get("series", {})
    if not isinstance(num, dict) or len(num) > MAX_NUMBERS:
        bad.append("num is no small table")
        num = {}
    for name, x in num.items():
        if not NAME.match(str(name)):
            bad.append(f"odd name {name}")
        if isinstance(x, str):
            texts.append(x)
        elif not _number(x):
            bad.append(f"{name} is neither a finite number nor a text")
    if not isinstance(series, dict) or len(series) > MAX_SERIES:
        bad.append("series is no small table")
        series = {}
    for name, rows in series.items():
        if not NAME.match(str(name)):
            bad.append(f"odd name {name}")
        if not isinstance(rows, list) or len(rows) > MAX_POINTS:
            bad.append(f"{name} has more than {MAX_POINTS} points")
        elif not all(isinstance(r, list) and 1 <= len(r) <= 4 and all(_number(x) for x in r) for r in rows):
            bad.append(f"{name} holds something else than finite numbers")
    for text in texts:
        if not isinstance(text, str) or len(text) > MAX_TEXT:
            bad.append("a text is missing or too long")
        elif BAD_TEXT.search(text):
            bad.append("a text holds a path, an address, a key or a verdict")
    if kind == "end" and d.get("status") not in ENDS:
        bad.append("an end needs a status")
    if kind != "end" and "status" in d:
        bad.append("only an end has a status")
    return bad


def make(job: str, kind: str, d: dict) -> str:
    """The line, or ValueError. Long lines are refused, not cut."""
    bad = problems(job, kind, d)
    line = f"[WATCH|{job}|{kind}] " + json.dumps(d, ensure_ascii=True, separators=(",", ":"), allow_nan=False) if not bad else ""
    if len(line) > MAX_LINE:
        bad.append(f"{len(line)} characters, at most {MAX_LINE} are allowed")
    if bad:
        raise ValueError("; ".join(bad))
    return line


def parse(line: str) -> tuple[str, str, dict] | None:
    """(job, kind, content) of a good line, else None."""
    m = LINE.match(line.strip()) if len(line) <= MAX_LINE + 2 else None
    if not m:
        return None
    try:
        d = json.loads(m.group(3))
    except (ValueError, RecursionError):
        return None
    return (m.group(1), m.group(2), d) if not problems(m.group(1), m.group(2), d) else None


def thin(rows: list, most: int = MAX_POINTS) -> list:
    """At most `most` of the rows, evenly spread, with the first and the last."""
    if len(rows) <= most:
        return rows
    return [rows[round(i * (len(rows) - 1) / (most - 1))] for i in range(most)]


def short(x: float, digits: int = 5) -> float:
    """Five digits are enough for a picture. Whole numbers stay as they are, because one can hold a row of a small map."""
    return x if isinstance(x, int) else float(f"{x:.{digits}g}")


def bits(row: list[bool]) -> int:
    """A row of up to 48 yes-or-no cells as one whole number, which a browser can still read exactly."""
    if len(row) > 48:
        raise ValueError("at most 48 cells fit into one number")
    return sum(1 << i for i, x in enumerate(row) if x)


class Watch:
    """Prints the lines of one run. It never stops the job: a line that can't go out is counted and left out."""

    def __init__(self, job: str, run: str, plan: str, out=None, clock=time.time) -> None:
        self.job, self.run, self.plan, self.out, self.clock = job, run, plan, out, clock
        self.n = self.left_out = 0
        self.last = {"tick": -math.inf, "state": -math.inf}

    def _send(self, kind: str, part: str, done: float, of: float, **more) -> bool:
        now = self.clock()
        d = {"v": 1, "run": self.run, "n": self.n + 1, "t": int(now), "plan": self.plan, "part": part, "done": done, "of": of}
        d.update({k: v for k, v in more.items() if v})
        try:
            line = make(self.job, kind, d)
        except (ValueError, TypeError) as exc:
            self.left_out += 1
            if self.left_out <= 3:
                print(f"watch: a line was left out: {exc}", file=sys.stderr, flush=True)
            return False
        self.n += 1
        print(line, file=self.out or sys.stdout, flush=True)
        return True

    def _due(self, kind: str, every: float) -> bool:
        now = self.clock()
        if now - self.last[kind] < every:
            return False
        self.last[kind] = now
        return True

    def tick(self, part: str, done: float, of: float, num: dict | None = None) -> bool:
        return self._due("tick", TICK_S) and self._send("tick", part, done, of, num=num)

    def state(self, part: str, done: float, of: float, num: dict | None = None, series: dict | None = None, note: str = "", now: bool = False) -> bool:
        if now:
            self.last["state"] = -math.inf
        if not self._due("state", STATE_S):
            return False
        small = {k: [[short(x) for x in r] for r in thin(v)] for k, v in (series or {}).items()}
        return self._send("state", part, done, of, num=num, series=small, note=note)

    def end(self, status: str, part: str = "end", done: float = 1, of: float = 1, num: dict | None = None, note: str = "") -> bool:
        return self._send("end", part, done, of, num=num, note=note, status=status)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("check", help="reads a log and counts good and bad lines")
    s = sub.add_parser("send", help="sends one line by hand, for work that isn't a run. Prints only, unless --post is given")
    s.add_argument("--job", choices=JOBS, required=True)
    s.add_argument("--kind", choices=KINDS, default="state")
    s.add_argument("--json", required=True, help="the content without v, n and t")
    s.add_argument("--post", action="store_true")
    a = ap.parse_args(argv)
    if a.cmd == "check":
        good = bad = 0
        for raw in sys.stdin:
            if raw.startswith("[WATCH|"):
                good, bad = (good + 1, bad) if parse(raw) else (good, bad + 1)
                if not parse(raw):
                    print("bad:", raw[:160].rstrip())
        print(f"{good} good, {bad} bad")
        return 1 if bad else 0
    now = int(time.time())
    line = make(a.job, a.kind, {"v": 1, "n": now, "t": now, **json.loads(a.json)})
    print(line)
    if a.post:
        import live_note  # in physproof-live/scripts. It finds the key by itself and never shows it.

        live_note.post([{"kind": "status", "module": f"watch:{a.job}", "text": line}], url="https://physproof.thisness.us", room=ROOM)
    return 0


if __name__ == "__main__":
    sys.exit(main())
