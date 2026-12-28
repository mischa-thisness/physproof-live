import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const SCRIPTS = path.resolve(import.meta.dirname, '..', 'scripts');
const isLinux = process.platform === 'linux';

// A folder with two repositories: ours, whose main on GitHub has two files, and one of another project. `lake` and `lean` are
// scripts that only wait, because a process is known by the name of its file. Nothing is sent: `sent` holds the batches.
const HEAD = `
import json, os, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, ${JSON.stringify(SCRIPTS)})
import local_jobs as lj
HOME = Path(os.environ["HOME"])
def repo(name, url):
    root = HOME / "Projects" / name
    root.mkdir(parents=True)
    run = lambda *a: subprocess.run(["git", "-C", str(root), "-c", "user.name=t", "-c", "user.email=t@example.org", "-c", "commit.gpgsign=false", *a], check=True, capture_output=True)
    run("init", "-q")
    run("remote", "add", "origin", url)
    return root, run
def write(root, file, text=""):
    (root / file).parent.mkdir(parents=True, exist_ok=True)
    (root / file).write_text(text)
OURS, git = repo("PhysProof", "https://github.com/mischa-thisness/PhysProof.git")
for f in ("PhysProof/A/One.lean", "PhysProof/A/Two.lean", "vendor/x/OAI/Three.lean", "lake-manifest.json"):
    write(OURS, f, '{"packages": [{"name": "mathlib"}]}' if f.endswith("json") else "")
git("add", "-A"); git("commit", "-qm", "x"); git("update-ref", "refs/remotes/origin/main", "HEAD")
write(OURS, "PhysProof/A/HiddenIdea.lean")
OTHER, _ = repo("secret-project", "https://github.com/someone/secret-project.git")
write(OTHER, "PhysProof/A/One.lean")
BIN = HOME / ".tools"; BIN.mkdir()
(BIN / "lean").write_text("#!/bin/sh\\nsleep \${WAIT:-1}\\nexit \${CODE:-0}\\n")
(BIN / "lake").write_text('#!/bin/sh\\nif [ "$1" = env ]; then shift; "$@"; exit $?; fi\\nshift\\nfor f in $FILES; do "${'$'}{0%/*}/lean" "$f" -o x; done\\nexit 0\\n')
for f in ("lean", "lake"): (BIN / f).chmod(0o755)
everything = lj.processes
def of_this_test():  # a real build on this computer is none of its business
    procs = everything()
    return {pid: p for pid, p in procs.items() if any(a.pid == os.getpid() for a in lj.ancestors(p, procs))}
lj.processes = of_this_test
sent = []
class Recorder:
    def post(self, batch):
        sent.append(json.loads(json.dumps(batch)))
        return True
class Sampler:
    def sample(self): return {"ts": 1, "cpu_pct": 50.0, "ram_used_gb": 9.0, "ram_total_gb": 62.0}
    def probe_host(self, include_edge=True): return {"provider": "Local Workstation", "runtime_tier": "Lenovo Legion (Linux)", "edge": include_edge}
lj.MIN_BUSY_S, lj.GAP_S, lj.FLUSH_S, lj.SAMPLE_S = 0.5, 1.0, 0.2, 0.2
def start(root, *cmd, **env):
    return subprocess.Popen([str(BIN / cmd[0]), *cmd[1:]], cwd=root, env={**os.environ, "PATH": f"{BIN}:{os.environ['PATH']}", **env})
def watch(*procs, seconds=8):
    w = lj.Watch(Recorder(), Sampler(), gpu=lambda: {"util_pct": 7.0, "vram_used_gb": 2.5})
    until = time.monotonic() + seconds
    while time.monotonic() < until and (any(p.poll() is None for p in procs) or w.runs):
        w.step(); w.wait()
    return w
def texts(): return [e["text"] for b in sent for e in b["events"]]
def answer(x): print("ANSWER " + json.dumps(x))
`;
// The service of this computer takes a program with `local_jobs.py` among its words for a sender, and leaves out what it starts.
// Without that, these made-up builds would stand in the public feed.
function python(code) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'local-jobs-'));
  try {
    const env = { PATH: process.env.PATH, HOME: home, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' };
    const run = spawnSync('python3', ['-c', HEAD + code, 'local_jobs.py'], { encoding: 'utf8', env, timeout: 60_000 });
    const line = run.stdout.split('\n').findLast((l) => l.startsWith('ANSWER '));
    assert.ok(line, run.stderr);
    return JSON.parse(line.slice(7));
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

test('only files that are on main have a name', { skip: !isLinux }, () => {
  assert.deepEqual(python(`
p = lj.Published()
name = lambda f, root=OURS: p.name_of(str(root / f), str(root))
answer([
    name("PhysProof/A/One.lean"), name("vendor/x/OAI/Three.lean"), name("PhysProof/A/HiddenIdea.lean"), name("../elsewhere/PhysProof/A/One.lean"),
    name(".lake/packages/mathlib/Mathlib/Order/Basic.lean"), name(".lake/packages/unknown/Private/Thing.lean"), name("PhysProof/A/One.lean", OTHER),
    lj.targets_of(["lake", "build", "--no-ansi", "PhysProof.A.One", "+PhysProof.A.Two:olean", "PhysProof.A.HiddenIdea"], str(OURS), p),
    lj.targets_of(["lake", "build"], str(OURS), p),
])`), [
    'PhysProof.A.One', 'OAI.Three', '', '', 'Mathlib.Order.Basic', '', '',
    [['PhysProof.A.One', 'PhysProof.A.Two'], 1], [[], 0],
  ]);
});

test('a build is found by itself, and neither drafts, folders nor other projects get a name', { skip: !isLinux }, () => {
  const { sent, hasCodes } = python(`
ours = start(OURS, "lake", "build", "PhysProof.A.One", "PhysProof.A.HiddenIdea", FILES="PhysProof/A/One.lean PhysProof/A/HiddenIdea.lean")
other = start(OTHER, "lake", "build", FILES="PhysProof/A/One.lean")
watch(ours, other)
p = start(OURS, "lean", "x", WAIT="0.3", CODE="3")
fd = os.pidfd_open(p.pid); p.wait()
answer({"sent": sent, "hasCodes": lj.exit_code(fd) == 3})`);
  assert.equal(new Set(sent.map((b) => b.build.run_id)).size, 1, 'the other project is left out');
  assert.equal(sent[0].build.target, 'PhysProof.A.One + 1 draft file');
  assert.equal(sent[0].build.host.edge, false, 'nothing about where the computer is');
  assert.equal(sent.slice(1).some((b) => b.build.host), false, 'the machine is described once');
  assert.ok(sent.some((b) => b.build.samples.some((s) => s.cpu_pct === 50 && s.gpu_pct === 7 && s.gpu_mem_gb === 2.5)));
  assert.doesNotMatch(JSON.stringify(sent), /Hidden|secret|local-jobs-|\/(?!\d)|\.lean|lake/i);
  const last = sent.at(-1).build;
  if (!hasCodes) return assert.equal(last.status, 'ended'); // before Linux 6.15 nobody but its parent learns how a process ended
  assert.equal(last.status, 'completed');
  assert.equal(last.summary.exit_code, 0);
  const lines = sent.flatMap((b) => b.events.filter((e) => e.kind === 'lean').map((e) => e.text.replace(/[\d.]+s/, 'Xs')));
  assert.deepEqual(lines, ['✔ [1/1] Built PhysProof.A.One (Xs)', '✔ [2/2] Built Draft (Xs)']);
  assert.deepEqual(sent.flatMap((b) => b.build.modules.map((m) => m.module)), ['PhysProof.A.One']);
});

test('single files count once, and one that fails makes the run fail', { skip: !isLinux }, () => {
  const { sent, hasCodes } = python(`
p = start(OURS, "lake", "env", "lean", "PhysProof/A/Two.lean", CODE="1")
fd = os.pidfd_open(p.pid)
watch(p)
answer({"sent": sent, "hasCodes": lj.exit_code(fd) == 1})`);
  assert.equal(sent[0].build.target, 'PhysProof.A.Two');
  if (!hasCodes) return;
  assert.equal(sent.at(-1).build.status, 'failed');
  assert.match(sent.at(-1).events.at(-1).text, /^Lean build on the Legion laptop ended with an error after \d+s\. 0 files compiled, 1 failed\.$/);
});

test('tries of the same file are one run, and its last result counts', { skip: !isLinux }, () => {
  const { sent, hasCodes } = python(`
file = ["lean", "PhysProof/A/HiddenIdea.lean"]
first = start(OURS, *file, CODE="1", WAIT="0.6")
fd = os.pidfd_open(first.pid)
class Second:
    p = None
    def poll(self):
        if first.poll() is None: return None
        self.p = self.p or start(OURS, *file, WAIT="0.6")
        return self.p.poll()
watch(first, Second())
answer({"sent": sent, "hasCodes": lj.exit_code(fd) == 1})`);
  assert.equal(new Set(sent.map((b) => b.build.run_id)).size, 1);
  assert.equal(sent.at(-1).build.target, '1 draft file: the Lean library');
  if (!hasCodes) return;
  assert.equal(sent.at(-1).build.status, 'completed');
  assert.match(sent.at(-1).events.at(-1).text, / is done after \d+s\. 1 file compiled\.$/);
});

test('a build that was stopped did not fail, unless a file has an error', { skip: !isLinux }, () => {
  const runs = python(`
import signal
def stopped(sig, second="0"):
    del sent[:]
    p = start(OURS, "lake", "build", "PhysProof.A.One", FILES="PhysProof/A/One.lean PhysProof/A/Two.lean", CODE=second, WAIT="0.8")
    # like \`timeout\`, which stops the command and everything that it has started
    until = time.monotonic() + 1.3
    w = lj.Watch(Recorder(), Sampler(), gpu=lambda: {})
    while time.monotonic() < until: w.step(); w.wait()
    children = [c.pid for c in of_this_test().values() if c.ppid == p.pid]
    for pid in [p.pid, *children]: os.kill(pid, sig)
    fd = os.pidfd_open(p.pid); p.wait(); code = lj.exit_code(fd)
    until = time.monotonic() + 6
    while time.monotonic() < until and w.runs: w.step(); w.wait()
    b = sent[-1]
    return [code, b["build"]["status"], b["build"]["summary"].get("exit_code"), [m["status"] for x in sent for m in x["build"]["modules"]], b["events"][-1]["text"].split(" laptop ")[1].split(" after ")[0]]
answer([stopped(signal.SIGTERM), stopped(signal.SIGTERM, "1"), stopped(signal.SIGKILL)])`);
  if (runs[0][0] == null) return; // before Linux 6.15, as above
  assert.deepEqual(runs, [
    [143, 'ended', 143, ['ok'], 'was stopped before its end'],
    [143, 'failed', 143, ['failed'], 'ended with an error'],
    [137, 'failed', 137, ['ok', 'failed'], 'ended with an error'],
  ]);
});

test('an editor, a download, a question what is left to compile and a build with its own sender are left out, and a stopped watcher claims no result', { skip: !isLinux }, () => {
  assert.deepEqual(python(`
w = watch(start(OURS, "lean", "--server"), start(OURS, "lake", "exe", "cache", "get", FILES=""), start(OURS, "lake", "build", "--no-build", "PhysProof.A.One", FILES="", CODE="3"), seconds=2)
out = [len(sent)]
sender = HOME / "compute_telem.py"
sender.write_text("import subprocess, sys; subprocess.run(sys.argv[1:])")
watch(subprocess.Popen([sys.executable, str(sender), str(BIN / "lean"), "PhysProof/A/One.lean"], cwd=OURS), seconds=2)
out.append(len(sent))
p = start(OURS, "lean", "PhysProof/A/One.lean", WAIT="2")
w = watch(p, seconds=1.2)
w.stop()
p.wait()
answer(out + [sent[-1]["build"]["status"], "exit_code" in sent[-1]["build"]["summary"]])`), [0, 0, 'ended', false]);
});
