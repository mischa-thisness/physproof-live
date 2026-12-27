import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const SCRIPTS = path.resolve(import.meta.dirname, '..', 'scripts');

// Runs Python with an empty home folder. Nothing is sent: every sender is replaced, or records its batches in `sent`.
const HEAD = `
import argparse, contextlib, io, json, os, subprocess, sys, time
from pathlib import Path
sys.path.insert(0, ${JSON.stringify(SCRIPTS)})
import compute_telem as ct
sent = []
class Recorder:
    endpoint = "test"
    extra_redactions = []
    def post(self, batch):
        sent.append(batch)
        return True
def finals():
    return [(b["build"]["status"], (b["build"].get("summary") or {}).get("exit_code")) for b in sent if b["build"].get("status") not in (None, "running")]
ct.probe_cf_edge_only = lambda timeout=0: {}
def answer(x):
    print("ANSWER " + json.dumps(x))
`;
function python(code) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'l19-telem-'));
  try {
    const env = { PATH: process.env.PATH, HOME: home, PYTHONDONTWRITEBYTECODE: '1', PYTHONIOENCODING: 'utf-8' };
    const run = spawnSync('python3', ['-c', HEAD + code], { encoding: 'utf8', env, timeout: 60_000 });
    const line = run.stdout.split('\n').findLast((l) => l.startsWith('ANSWER '));
    assert.ok(line, run.stderr);
    return { answer: JSON.parse(line.slice(7)), stderr: run.stderr };
  } finally {
    fs.rmSync(home, { recursive: true, force: true });
  }
}

test('the sender tries again after an outage, and always sends the last batch of a run', () => {
  const { answer, stderr } = python(`
clock = [0.0]
up = [False]
tries = []
ct.time = type("T", (), {"monotonic": staticmethod(lambda: clock[0])})
def post(endpoint, token, batch):
    tries.append(batch["build"].get("status"))
    if not up[0]:
        raise OSError("no connection")
ct.streamd.post_batch = post
s = ct.BatchShipper(endpoint="https://example.org/", room="main", token="t", extra_redactions=[])
run = {"build": {"run_id": "r", "status": "running"}}
for _ in range(20):
    s.post(run)
paused = len(tries)
s.post({"build": {"run_id": "r", "status": "completed"}})
last = tries[-1]
up[0] = True
early = s.post(run)
clock[0] += 31
answer([paused, last, early, s.post(run), s.post(run)])
`);
  assert.deepEqual(answer, [8, 'completed', false, true, true]);
  assert.match(stderr, /paused after 8 failures/);
  assert.match(stderr, /stream works again/);
});

test('a build that is only watched ends without a result, not as a success', () => {
  const { answer } = python(`
tools = iter(["lake", ""])
ct.detect_local_build_proc = lambda: next(tools, "")
now = [0.0]
def sleep(s):
    now[0] += 3
ct.time = type("T", (), {"monotonic": staticmethod(lambda: now[0]), "sleep": staticmethod(sleep), "time": time.time})
ct.cmd_local_auto_burst(argparse.Namespace(cwd="", dry_run=False, duration=40, target="", model="m", interval=0.5), Recorder())
answer([finals(), sent[-1]["events"][-1]["text"]])
`);
  assert.deepEqual(answer[0], [['ended', null]]);
  assert.match(answer[1], /exit=unknown/);
});

test('a wrapped command that cannot start or is interrupted has failed', () => {
  const { answer } = python(`
def local(*command):
    sent.clear()
    try:
        rc = ct.cmd_local(argparse.Namespace(cwd="", run_id="", target="t", model="m", interval=0.5, duration=0, dry_run=False, command=["--", *command]), Recorder())
    except OSError:
        rc = "error"
    return [rc, *finals()]
out = [local("no-such-command-l19"), local(sys.executable, "-c", "pass"), local(sys.executable, "-c", "raise SystemExit(3)")]
class Interrupted:
    @property
    def stdout(self):
        raise KeyboardInterrupt
popen = subprocess.Popen
ct.subprocess.Popen = lambda *a, **k: Interrupted() if a[0][0] == "build" else popen(*a, **k)
out.append(local("build"))
answer(out)
`);
  assert.deepEqual(answer, [
    ['error', ['failed', 1]],
    [0, ['completed', 0]],
    [3, ['failed', 3]],
    [130, ['failed', 130]],
  ]);
});

test('the status of a module comes from the mark of Lake, not from words in its name', () => {
  const { answer } = python(`
answer([[r and [r["module"], r["status"], r["elapsed_ms"]] for r in map(ct.parse_built_module_line, data)] for data in [[
    "✖ [12/40] Building PhysProof.A.B (2.5s)",
    "✔ [13/40] Built PhysProof.Coding.Error (340ms)",
    "✖ [14/40] Building something",
    "✔ [15/40] Building PhysProof.C",
]]][0])
`);
  assert.deepEqual(answer, [['PhysProof.A.B', 'failed', 2500], ['PhysProof.Coding.Error', 'ok', 340], null, null]);
});

test('the wrapper in the Colab cell: machine, price and the result of an interrupted cell', () => {
  const { answer } = python(`
import base64, builtins, urllib.request
def cell(source, ram_gb):
    code = ct.COLAB_WRAPPER_TEMPLATE
    for k, v in (("__MODE_JSON__", "file"), ("__PAYLOAD_B64_JSON__", base64.b64encode(source.encode()).decode()), ("__CWD_JSON__", "")):
        code = code.replace(k, json.dumps(v))
    real = builtins.open
    def fake_open(p, *a, **k):
        return io.StringIO(f"MemTotal: {int(ram_gb * 1048576)} kB\\n") if p == "/proc/meminfo" else real(p, *a, **k)
    out = io.StringIO()
    builtins.open = fake_open
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(code, "cell", "exec"), {"__name__": "cell"})
    except SystemExit:
        pass
    finally:
        builtins.open = real
    frames = [json.loads(l.split(ct.TELEM_PREFIX, 1)[1]) for l in out.getvalue().splitlines() if ct.TELEM_PREFIX in l]
    host, done = frames[0]["host"], frames[-1]
    return [host["runtime_tier"], host["cu_per_hr"], done["status"], done["summary"]["exit_code"]]
def no_network(*a, **k):
    raise OSError("no network in tests")
urllib.request.urlopen = no_network
ct.shutil.which = lambda name: None
answer([cell("pass", 12.7), cell("raise KeyboardInterrupt", 51), cell("raise SystemExit(4)", 51), cell("1/0", 51)])
`);
  assert.deepEqual(answer, [
    ['CPU Standard', 0.11, 'completed', 0],
    ['CPU High-RAM', 0.26, 'failed', 130],
    ['CPU High-RAM', 0.26, 'failed', 4],
    ['CPU High-RAM', 0.26, 'failed', 1],
  ]);
});

test('without the last message of the wrapper, a run is not published as completed', () => {
  const { answer } = python(`
class Proc:
    def __init__(self, code):
        self.stdout, self.code = iter(["some output\\n"]), code
    def wait(self):
        return self.code
def run(code):
    sent.clear()
    ct.subprocess.Popen = lambda *a, **k: Proc(code)
    ct.cmd_colab_exec(argparse.Namespace(file="", cmd="true", session="s", slot="u2", target="", run_id="r", remote_cwd="", dry_run=False, model="m", timeout=0), Recorder())
    return finals()
ct.shutil.which = lambda name: "colab"
answer([run(0), run(2)])
`);
  assert.deepEqual(answer, [[['ended', null]], [['failed', 2]]]);
});

test('history records longer than one read, or half written, arrive whole and once', () => {
  const { answer } = python(`
f = Path.home() / ".config" / "colab-cli" / "history" / "s.jsonl"
f.parent.mkdir(parents=True)
def record(text):
    return json.dumps({"event_type": "execution", "outputs": [{"text": text}]}, ensure_ascii=False).encode()
def read(offsets):
    return [l if len(l) < 20 else len(l) for _, l in ct.tail_colab_history_lines("s", offsets)]
f.write_bytes(record("old") + b"\\n" + record("x" * 100_000) + b"\\n")
o = {}
out = [read(o)]
def append(data):
    with f.open("ab") as h:
        h.write(data)
    out.append(read(o))
append(record("y" * 600_000) + b"\\n")
half = record("half\\u2028line")
append(half[:20])
append(half[20:])
append(b"\\n" + record("next") + b"\\n")
append(b"")
f.write_bytes(record("new file") + b"\\n")
out.append(read(o))
answer(out)
`);
  assert.deepEqual(answer, [[100_000], [600_000], [], ['half', 'line'], ['next'], [], ['new file']]);
});

test('two sessions with one name are two runs, an unknown account has no pool, and a session that is gone ends', () => {
  const { answer, stderr } = python(`
d = Path.home() / ".config" / "bitflux"
d.mkdir(parents=True)
(d / "accounts.json").write_text("{broken")
cli = Path.home() / ".config" / "colab-cli"
cli.mkdir()
ct.shutil.which = lambda name: None
def store(path, **meta):
    path.write_text(json.dumps({"physproof": meta}))
one = dict(endpoint="m-s-usc1c0-one", session_id="aaaaaaaa1")
store(cli / "sessions.json", endpoint="m-s-usc1c0-three", session_id="cccccccc1")
store(d / "colab_sessions_primary.json", **one)
store(d / "colab_sessions_secondary.json", endpoint="m-s-euw4c0-two", session_id="bbbbbbbb1", machine_shape="hm")
polls = [0]
def sleep(s):
    polls[0] += 1
    if polls[0] == 1:
        (d / "colab_sessions_secondary.json").write_text("{}")
    if polls[0] == 6:
        raise KeyboardInterrupt
ct.time = type("T", (), {"monotonic": time.monotonic, "time": time.time, "sleep": staticmethod(sleep)})
ct.cmd_colab_watch(argparse.Namespace(sessions="", all_physproof=True, duration=0, heartbeat=True, once=False, poll_interval=3, model="m"), Recorder())
first = [[b["build"]["run_id"], b["build"]["host"]["compute_pool"], b["build"]["host"]["accelerator"], b["build"]["host"]["cu_per_hr"]] for b in sent[:3]]
answer([first, [[b["build"]["run_id"], b["build"]["status"]] for b in sent if b["build"]["status"] != "running"], ct._resolve_pool_badge_for_email("nobody@example.org")])
`);
  assert.deepEqual(answer, [
    [
      ['colab-watch-physproof-cccccccc', '', 'None (CPU)', 0.11],
      ['colab-watch-physproof-aaaaaaaa', 'U1', 'None (CPU)', 0.11],
      ['colab-watch-physproof-bbbbbbbb', 'U2', 'None (CPU High-RAM)', 0.26],
    ],
    [['colab-watch-physproof-bbbbbbbb', 'ended']],
    '',
  ]);
  assert.equal(stderr.match(/cannot tell which pool/g)?.length, 1);
});
