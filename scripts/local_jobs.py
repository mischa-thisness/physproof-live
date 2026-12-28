#!/usr/bin/env python3
"""Show the PhysProof builds of this computer in the live feed and on the telemetry page, whoever starts them.

    python3 scripts/local_jobs.py                        # runs until it is stopped, and sends nothing while no build runs
    python3 scripts/local_jobs.py --dry-run --duration 60

Nobody has to start a build in a special way. Every second this looks for compilers, solvers and long calculations that
work in one of our four repositories, and sends how long they run, which files they compile, with what result, and how busy
the machine is. Linux only: it reads /proc, and the result of a process that it did not start through a pidfd.

The feed keeps everything forever and is public, so very little leaves this file: the names of modules that are on GitHub's
main, the number of other files ("drafts"), the kind of work, times, results and the load of the machine. No folders, no
commands, no names of programs, and nothing about work that touches another project. A build that already has a sender,
such as `compute_telem.py local`, is left out. A file that compiles in less than half a second may be missed.
"""
from __future__ import annotations

import argparse
import fcntl
import os
import re
import select
import signal
import struct
import subprocess
import sys
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import compute_telem as telem
import live_watch
import physproof_streamd as streamd

LEAN = {"lake", "lean", "leanchecker", "nanoda_bin", "lean4export"}
RUST = {"cargo", "rustc"}
SOLVERS = {"yosys", "verilator", "z3", "cvc5", "cadical", "kissat", "bitwuzla", "sby"}
CALC_RE = re.compile(r"python[\d.]*|julia|octave|octave-cli|sage|gap|gp|maxima|WolframKernel")
KINDS = {"lean": "Lean build", "rust": "Rust build", "solver": "Solver run", "machine": "Simulated machine", "calc": "Calculation"}
AREAS = {
    "PhysProof": "the Lean library",
    "physproof-live": "this site",
    "physproof-system": "the operating system and the chip",
    "physproof-forge": "the research tools",
}
SENDERS = {"compute_telem.py", "colab_profiled_build.py", "local_jobs.py", "physproof_streamd.py"}
NO_BUILD_RE = re.compile(rb"\0(serve|--server|--worker|cache|--no-build)(\0|$)")  # the Lean of an editor, downloads, and asking what is left to compile
MODULE_RE = re.compile(r"[A-Z][\w']*(\.[\w'-]+)*")
DRAFT = "Draft"
CALC_MIN_CPU_S = 20.0  # a script counts as a calculation after this much processor time, if it keeps a core half busy
MIN_BUSY_S = 5.0  # shorter work is not shown
GAP_S = 45.0  # commands that follow each other this closely in one folder are one run. What counts is the last result of each
SAMPLE_S = 1.0
FLUSH_S = 2.0
GPU_S = 5.0
IDLE_S = 1.0
BUSY_S = 0.4
PUBLISHED_S = 600.0
MAX_NAMES = 12
MAX_WAITING = 5000

TICKS = os.sysconf("SC_CLK_TCK")
# Results of work that was stopped: by `timeout`, a closed terminal, Ctrl+C or `kill`. Not 137, which is also how Linux ends
# a program when the memory is full: that is a failure.
STOPPED = {124, 129, 130, 143}
PIDFD_GET_INFO = (3 << 30) | (64 << 16) | (0xFF << 8) | 11  # _IOWR(0xFF, 11, struct pidfd_info), its first 64 bytes
PIDFD_INFO_EXIT = 1 << 3


# -- Processes --------------------------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Proc:
    pid: int
    ppid: int
    name: str
    start: int  # in ticks since boot: with the pid it names a process for good
    cpu_s: float

    @property
    def key(self) -> tuple[int, int, str]:  # the name too, because a new process first bears that of the one that made it
        return self.pid, self.start, self.name


def processes() -> dict[int, Proc]:
    out = {}
    for entry in os.scandir("/proc"):
        if not entry.name.isdigit():
            continue
        try:
            raw = Path(entry.path, "stat").read_text(errors="replace")
        except OSError:  # it has just ended
            continue
        name, rest = raw[raw.index("(") + 1 : raw.rindex(")")], raw[raw.rindex(")") + 2 :].split()
        if rest[0] != "Z":
            pid = int(entry.name)
            out[pid] = Proc(pid, int(rest[1]), name, int(rest[19]), (int(rest[11]) + int(rest[12])) / TICKS)
    return out


def uptime() -> float:
    return time.clock_gettime(time.CLOCK_BOOTTIME)


def age_s(proc: Proc) -> float:
    return max(0.0, uptime() - proc.start / TICKS)


def split_args(raw: bytes) -> list[str]:
    return raw.decode(errors="replace").rstrip("\0").split("\0")


def read_args(pid: int) -> list[str]:
    return split_args(Path(f"/proc/{pid}/cmdline").read_bytes())


def is_sender(args: list[str]) -> bool:
    return any(os.path.basename(a) in SENDERS for a in args)


def exit_code(fd: int) -> int | None:
    """The exit code of a process that has ended, as a shell shows it. None while its parent has not asked for it yet."""
    buf = bytearray(64)
    struct.pack_into("Q", buf, 0, PIDFD_INFO_EXIT)
    try:
        fcntl.ioctl(fd, PIDFD_GET_INFO, buf)
    except OSError:
        return None
    if not struct.unpack_from("Q", buf, 0)[0] & PIDFD_INFO_EXIT:
        return None
    code = os.waitstatus_to_exitcode(struct.unpack_from("i", buf, 60)[0])
    return code if code >= 0 else 128 - code


def ancestors(proc: Proc, procs: dict[int, Proc]) -> list[Proc]:
    out = []
    while (proc := procs.get(proc.ppid)) and proc.pid > 1 and proc not in out:
        out.append(proc)
    return out


def agent_of(proc: Proc, procs: dict[int, Proc]) -> str:
    """Whose logo a run gets: the closest agent above the process, or the one that its surroundings name."""
    for p in ancestors(proc, procs):
        if p.name == "claude":
            return "Claude"
        if p.name in ("agy", "antigravity", "language_server"):
            return "Antigravity"
    try:
        names = {line.split(b"=", 1)[0] for line in Path(f"/proc/{proc.pid}/environ").read_bytes().split(b"\0")}
    except OSError:
        return "Local"
    return "Claude" if b"CLAUDECODE" in names else "Antigravity" if any(n.startswith(b"ANTIGRAVITY") for n in names) else "Local"


# -- What may be named ------------------------------------------------------------------------------------------------


def git(folder: str, *args: str) -> str:
    return live_watch.run("git", "-C", folder, *args, timeout=20)


def module_name(path: str) -> str:
    """`vendor/x/OAI/Y.lean` -> `OAI.Y`: a module starts at the first folder with a capital letter."""
    parts = path.removesuffix(".lean").split("/")
    first = next((i for i, p in enumerate(parts) if p[:1].isupper()), None)
    name = "" if first is None else ".".join(parts[first:])
    return name if path.endswith(".lean") and MODULE_RE.fullmatch(name) else ""


class Published:
    """What GitHub's main has, for each folder: the paths of its Lean files, their modules, and the libraries it uses."""

    def __init__(self) -> None:
        self.known: dict[str, tuple[float, dict[str, str], frozenset[str]]] = {}

    def look_up(self, root: str, depth: int = 0) -> tuple[dict[str, str], frozenset[str]]:
        if root in self.known and time.monotonic() - self.known[root][0] < PUBLISHED_S:
            return self.known[root][1:]
        files, libraries = {}, frozenset()
        try:
            for line in git(root, "config", "--get-regexp", r"^remote\..*\.url$").splitlines():
                key, url = line.split(" ", 1)
                if re.search(rf"github\.com[:/]{live_watch.OWNER}/", url):
                    main = f"refs/remotes/{key.removeprefix('remote.').removesuffix('.url')}/main"
                    paths = git(root, "ls-tree", "-r", "--name-only", main).splitlines()
                    files = {p: name for p in paths if (name := module_name(p))}
                    if "lake-manifest.json" in paths:
                        libraries = frozenset(re.findall(r'"name": *"([\w-]+)"', git(root, "show", f"{main}:lake-manifest.json")))
                    break
                if url.startswith("/") and depth < 3:  # a copy of a copy: what counts is what the first one got from GitHub
                    files, libraries = self.look_up(url, depth + 1)
        except (subprocess.SubprocessError, OSError):
            pass  # without the list every file is a draft
        self.known[root] = (time.monotonic(), files, libraries)
        return files, libraries

    def name_of(self, source: str, root: str) -> str:
        """The module that a source file holds, or nothing if it is not on main."""
        path = os.path.relpath(source, root)
        files, libraries = self.look_up(root)
        if m := re.fullmatch(r"\.lake/packages/([^/]+)/(.+)", path):
            return module_name(m[2]) if m[1] in libraries else ""
        return files.get(path, "")


def targets_of(args: list[str], root: str, published: Published) -> tuple[list[str], int]:
    """What `lake build` was asked for: the modules on main, and how many others."""
    if "build" not in args:
        return [], 0
    modules = set(published.look_up(root)[0].values())
    asked = [a.removeprefix("+").split(":")[0].split("/")[-1] for a in args[args.index("build") + 1 :] if not a.startswith("-")]
    asked = [a for a in dict.fromkeys(asked) if MODULE_RE.fullmatch(a)]
    return [a for a in asked if a in modules], sum(a not in modules for a in asked)


# -- Runs -------------------------------------------------------------------------------------------------------------


@dataclass
class Tracked:
    """A process whose end is awaited: a command that somebody started, or the compiler at work on one file."""

    fd: int
    started: float  # in seconds since boot
    name: str | None  # of the file it compiles, "" for a draft. None for everything else
    path: str  # of that file. It stays here
    command: str  # with its folder, if somebody started this process: it stays here too
    ended: float = 0.0


@dataclass
class Run:
    root: str
    repo: str
    kind: str
    model: str
    started: float
    last_busy: float
    names: list[str] = field(default_factory=list)
    drafts: set[str] = field(default_factory=set)
    extra_drafts: int = 0
    tracked: dict[tuple, Tracked] = field(default_factory=dict)
    commands: dict[int, str] = field(default_factory=dict)  # what each process of the run is: a "build" or one "file"
    codes: dict[str, int | None] = field(default_factory=dict)  # the last result of each command
    files: dict[str, bool] = field(default_factory=dict)  # whether each file compiled when it was last tried
    done: int = 0
    run_id: str = ""
    is_known: bool = False  # the site has the machine's description
    samples: list[dict] = field(default_factory=list)
    modules: list[dict] = field(default_factory=list)
    events: list[dict] = field(default_factory=list)
    flushed: float = 0.0

    def label(self) -> str:
        """What is built. The page turns a list of modules into words and shows everything else as it is."""
        n = len(self.drafts) + self.extra_drafts
        drafts = [f"{n} draft {'file' if n == 1 else 'files'}"] if n else []
        if self.names:
            return " + ".join(self.names[:MAX_NAMES] + drafts)
        return f"{drafts[0] if drafts else KINDS[self.kind]}: {AREAS[self.repo]}"

    def busy_s(self) -> float:
        return self.last_busy - self.started

    def say(self, text: str, kind: str = "status", module: str = "") -> None:
        self.events.append({"kind": kind, "module": module, "text": text, "ts": int(time.time() * 1000)})


def clock(seconds: float) -> str:
    s = round(seconds)
    return f"{s // 3600}h {s // 60 % 60:02d}m" if s >= 3600 else f"{s // 60}m {s % 60:02d}s" if s >= 60 else f"{s}s"


class Watch:
    def __init__(self, shipper: Any, sampler: Any, *, gpu: Any = telem.probe_nvidia_gpu) -> None:
        self.shipper = shipper
        self.sampler = sampler
        self.gpu = gpu
        self.host: dict[str, Any] = {}
        self.published = Published()
        self.runs: dict[str, Run] = {}
        self.places: dict[tuple, tuple[str, str] | None] = {}  # of each process: its repository and folder, or None
        self.gpu_seen: tuple[float, dict] = (float("-inf"), {})
        self.sampled = 0.0
        self.forgot = 0.0

    # -- which processes count ------------------------------------------------------------------------------------------
    def kind_of(self, p: Proc) -> str:
        if p.name in LEAN:
            return "lean"
        if p.name in RUST:
            return "rust"
        if p.name in SOLVERS:
            return "solver"
        if p.name.startswith("qemu-system"):
            return "machine"
        if p.cpu_s < CALC_MIN_CPU_S or p.cpu_s < age_s(p) / 2:
            return ""
        if CALC_RE.fullmatch(p.name):
            return "calc"
        try:  # a program that one of our repositories has built
            folder = os.path.dirname(os.readlink(f"/proc/{p.pid}/exe"))
        except OSError:
            return ""
        return "calc" if "/target/" in f"{folder}/" and live_watch.repo_of(folder) in live_watch.REPOS else ""

    def place_of(self, p: Proc) -> tuple[str, str] | None:
        """The repository and the folder that a process works in, or None if it is not ours or has a sender of its own."""
        if p.key not in self.places:
            self.places[p.key] = self.find_place(p)
        return self.places[p.key]

    def find_place(self, p: Proc) -> tuple[str, str] | None:
        try:
            cwd = os.readlink(f"/proc/{p.pid}/cwd")
            raw = Path(f"/proc/{p.pid}/cmdline").read_bytes()
        except OSError:
            return None
        if NO_BUILD_RE.search(raw) or is_sender(split_args(raw)):
            return None
        command = " ".join(a.replace(" ", "\\ ") for a in split_args(raw))
        repo = live_watch.repo_of_step({"command": command}, cwd)
        if repo not in live_watch.REPOS:
            return None
        paths = [live_watch.folder_of(a, cwd) for a in live_watch.PATH_RE.findall(command)]
        folder = next((f for f in [cwd, *paths] if live_watch.repo_of(f) == repo), "")
        try:
            return repo, git(folder, "rev-parse", "--show-toplevel").strip()
        except (subprocess.SubprocessError, OSError):
            return None

    # -- one look ---------------------------------------------------------------------------------------------------------
    def look(self) -> None:
        now = uptime()
        self.see_ends(now)
        procs = processes()
        kinds = {p.pid: kind for p in procs.values() if (kind := self.kind_of(p))}
        for p in sorted((procs[pid] for pid in kinds), key=lambda p: p.start):  # a command before what it starts
            kind = kinds[p.pid]
            above = ancestors(p, procs)
            if any(CALC_RE.fullmatch(a.name) and self.sends(a) for a in above):
                continue
            top = next((a for a in reversed(above) if a.pid in kinds and self.place_of(a)), p)  # the command that started it all
            place = self.place_of(top)
            if not place or (p is not top and not self.is_inside(p, place[1])):
                continue
            repo, root = place
            if kind == "calc" and repo == "physproof-live":  # scripts that make or test the page
                continue
            run = self.runs.get(root)
            if not run:
                started = min(now, top.start / TICKS)
                run = self.runs[root] = Run(root, repo, kinds[top.pid], agent_of(top, procs), started, now)
            run.last_busy = now
            if p is top or p.name == "lean":
                self.track(run, p, is_command=p is top)
        self.places = {k: v for k, v in self.places.items() if k[0] in procs}
        if not self.runs and now - self.forgot > PUBLISHED_S:  # a folder may hold another project by now
            self.forgot = now
            live_watch._REPO_OF.clear()

    @staticmethod
    def is_inside(p: Proc, root: str) -> bool:
        """Whether a part of a command works where the command does. The paths it names don't matter: libraries have other owners."""
        try:
            cwd = os.readlink(f"/proc/{p.pid}/cwd")
        except OSError:
            return False
        return f"{cwd}/".startswith(f"{root}/") or live_watch.repo_of(cwd) != live_watch.OTHER

    @staticmethod
    def sends(p: Proc) -> bool:
        try:
            return is_sender(read_args(p.pid))
        except OSError:
            return False

    def track(self, run: Run, p: Proc, *, is_command: bool) -> None:
        key = (p.pid, p.start)
        if key in run.tracked:
            return
        try:
            args, cwd = read_args(p.pid), os.readlink(f"/proc/{p.pid}/cwd")
            name, path = None, ""
            if p.name == "lake" and not any(a.endswith(".lean") for a in args[1:]):
                names, drafts = targets_of(args, run.root, self.published)
                run.names += [n for n in names if n not in run.names]
                run.extra_drafts = max(run.extra_drafts, drafts)
            elif source := next((a for a in args[1:] if a.endswith(".lean")), ""):
                # Also for `lake env lean FILE`, which ends with the result of the compiler that it starts.
                path = os.path.normpath(os.path.join(cwd, source))
                name = self.published.name_of(path, run.root)
                parent = (p.ppid, run.commands.get(p.ppid))
                if parent[1] == "file":  # that compiler
                    return
                if parent[1] != "build":
                    self.add_target(run, name, path)
            run.tracked[key] = Tracked(os.pidfd_open(p.pid), p.start / TICKS, name, path, "\0".join([cwd, *args]) if is_command else "")
            run.commands[p.pid] = "file" if name is not None else "build"
        except OSError:  # it ended while we looked
            pass

    @staticmethod
    def add_target(run: Run, name: str, path: str) -> None:
        if not name:
            run.drafts.add(path)
        elif name not in run.names:
            run.names.append(name)

    def see_ends(self, now: float) -> None:
        for run in self.runs.values():
            for key, t in list(run.tracked.items()):
                if not select.select([t.fd], [], [], 0)[0]:
                    continue
                t.ended = t.ended or now
                code = exit_code(t.fd)
                if code is None and now - t.ended < 3:  # its parent has not looked at it yet
                    continue
                os.close(t.fd)
                del run.tracked[key]
                run.last_busy = max(run.last_busy, t.ended)
                run.commands.pop(key[0], None)
                if t.command:
                    run.codes[t.command] = code
                if t.name is not None and code is not None and code not in STOPPED:  # a stopped file has no result
                    run.files[t.path] = code == 0
                    self.file_done(run, t.name, t.ended - t.started, is_ok=code == 0)

    @staticmethod
    def file_done(run: Run, name: str, seconds: float, *, is_ok: bool) -> None:
        run.done += 1
        # Written like a line of Lake, because that is what the site counts and colors.
        mark, word = ("✔", "Built") if is_ok else ("✖", "Building")
        run.say(f"{mark} [{run.done}/{run.done}] {word} {name or DRAFT} ({seconds:.1f}s)", "lean", name)
        if name:
            run.modules.append({
                "ts": int(time.time() * 1000), "module": name, "phase": "build", "elapsed_ms": round(seconds * 1000, 1),
                "elab_ms": 0.0, "kernel_ms": 0.0, "heartbeats": 0, "axioms": [], "status": "ok" if is_ok else "failed",
            })

    # -- what is sent -----------------------------------------------------------------------------------------------------
    def sample(self, now: float) -> None:
        if not self.runs or now - self.sampled < SAMPLE_S:
            return
        self.sampled = now
        if now - self.gpu_seen[0] >= GPU_S:
            self.gpu_seen = (now, self.gpu())
        smp = self.sampler.sample()
        for theirs, ours in (("util_pct", "gpu_pct"), ("vram_used_gb", "gpu_mem_gb")):
            if self.gpu_seen[1].get(theirs) is not None:
                smp[ours] = self.gpu_seen[1][theirs]
        for run in self.runs.values():
            if run.tracked:
                run.samples.append(smp)
                del run.samples[:-MAX_WAITING]

    def send(self, now: float) -> None:
        for root, run in list(self.runs.items()):
            is_over = not run.tracked and now - run.last_busy > GAP_S
            if not run.run_id:
                if run.busy_s() >= MIN_BUSY_S:
                    self.begin(run)
                elif is_over:
                    del self.runs[root]
                    continue
            if run.run_id and is_over:
                self.finish(run)
                del self.runs[root]
            elif run.run_id and now - run.flushed >= FLUSH_S:
                run.flushed = now
                self.ship(run)

    def machine(self) -> str:
        """The kind of computer. Its name in the network stays here."""
        tier = str(self.host.get("runtime_tier", ""))
        return "the Legion laptop" if "Legion" in tier else "the MacBook" if "MacBook" in tier else "our own computer"

    def begin(self, run: Run) -> None:
        self.host = self.host or self.sampler.probe_host(include_edge=False)
        run.run_id = telem.make_run_id("local")
        run.events.insert(0, {
            "kind": "status", "module": "", "ts": int(time.time() * 1000),
            "text": f"{KINDS[run.kind]} started on {self.machine()}, for {AREAS[run.repo]}.",
        })

    def finish(self, run: Run, *, is_cut_off: bool = False) -> None:
        is_unknown = not run.codes or None in run.codes.values()
        good_files = sum(run.files.values())
        bad_files = len(run.files) - good_files
        bad = next((c for c in run.codes.values() if c and c not in STOPPED), 0)
        stopped = next((c for c in run.codes.values() if c in STOPPED), 0)
        if is_cut_off:
            status, said = telem.RESULT_UNKNOWN, "is no longer watched, so its result is not known"
        elif bad or (stopped and bad_files):
            status, said = "failed", "ended with an error"
        elif stopped:  # the page reads "ended" with an exit code as stopped
            status, said = telem.RESULT_UNKNOWN, "was stopped before its end"
        elif is_unknown:
            status, said = telem.RESULT_UNKNOWN, "is no longer watched, so its result is not known"
        else:
            status, said = "completed", "is done"
        files = f" {live_watch.plural(good_files, 'file')} compiled" + (f", {bad_files} failed." if bad_files else ".") if run.files else ""
        run.say(f"{KINDS[run.kind]} on {self.machine()} {said} after {clock(run.busy_s())}.{files}")
        summary = {"elapsed_s": round(run.busy_s(), 2), "cu_per_hr": 0.0, "cu_consumed": 0.0, "usd_consumed": 0.0, "modules_built": good_files}
        if status != telem.RESULT_UNKNOWN or (stopped and not is_cut_off):
            summary["exit_code"] = bad or stopped
        for wait in (0, 2, 5):  # nothing comes after this
            time.sleep(wait)
            if self.ship(run, status=status, summary=summary):
                break

    def ship(self, run: Run, status: str = "running", summary: dict | None = None) -> bool:
        build = {"run_id": run.run_id, "status": status, "target": run.label(), "samples": run.samples, "modules": run.modules}
        if not run.is_known:
            build["host"] = self.host
        if summary:
            build["summary"] = summary
        is_sent = self.shipper.post({
            "session_id": run.run_id, "active": status == "running", "model": run.model,
            "active_module": next((t.name for t in run.tracked.values() if t.name), ""),
            "events": run.events, "build": build,
        })
        if is_sent:
            run.is_known = True
            run.samples, run.modules, run.events = [], [], []
        return is_sent

    # -- the loop ---------------------------------------------------------------------------------------------------------
    def wait(self) -> None:
        """Until something may have changed: at once when a process that is watched ends."""
        fds = [t.fd for run in self.runs.values() for t in run.tracked.values() if not t.ended]
        select.select(fds, [], [], BUSY_S if self.runs else IDLE_S)
        if fds:
            time.sleep(0.05)  # its parent now asks for the result

    def step(self) -> None:
        self.look()
        now = uptime()
        self.sample(now)
        self.send(now)

    def stop(self) -> None:
        for run in self.runs.values():
            if run.run_id:
                self.finish(run, is_cut_off=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Show the PhysProof builds of this computer in the live feed.")
    ap.add_argument("--endpoint", default=os.environ.get("PHYSPROOF_LIVE_ENDPOINT", telem.DEFAULT_ENDPOINT))
    ap.add_argument("--room", default="main")
    ap.add_argument("--duration", type=float, default=0, metavar="S", help="Stop after this many seconds")
    ap.add_argument("--dry-run", action="store_true", help="Print what would be sent, send nothing")
    args = ap.parse_args()
    if not sys.platform.startswith("linux"):
        ap.error("This works on Linux only.")
    token = "" if args.dry_run else streamd.resolve_token(None)
    shipper = telem.BatchShipper(
        endpoint=args.endpoint, room=args.room, token=token, extra_redactions=streamd.load_extra_redactions(None), dry_run=args.dry_run,
    )
    if args.dry_run:
        shipper.post = lambda batch: print(streamd.scrub_obj(batch, shipper.extra_redactions), flush=True) is None
    watch = Watch(shipper, telem.LocalSystemSampler(Path.home()))
    signal.signal(signal.SIGTERM, lambda *_: sys.exit(0))
    until = time.monotonic() + args.duration if args.duration else float("inf")
    try:
        while time.monotonic() < until:
            try:
                watch.step()
            except Exception as err:  # noqa: BLE001  one odd process must not stop the watcher
                live_watch.log(f"local jobs: {type(err).__name__}")
            watch.wait()
    except KeyboardInterrupt:
        pass
    finally:
        watch.stop()


if __name__ == "__main__":
    main()
