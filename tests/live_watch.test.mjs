// What the watcher may pass on to the public feed: numbers and first lines of commits, never a claim, a prompt or another project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runPy } from './helpers/run_py.mjs';

const FAKE = `
import base64, json, pathlib, tempfile, time
import live_watch as w, physproof_streamd as streamd
refs, answers = {}, {}
def run(*cmd, timeout=60):
    if cmd[1] == "ls-remote": return "".join(f"{sha}\\trefs/heads/{b}\\n" for b, sha in refs.get(cmd[2].split("/")[-1][:-4], {}).items())
    raise AssertionError(cmd)
w.run = run
w.api = lambda path: answers[path]
commit = lambda *messages: {"commits": [{"commit": {"message": m}} for m in messages]}
`;

test('pushes: the state of a branch, its latest commit, and no claim before it is on main', () => {
  const out = runPy(`${FAKE}
w.SESSIONS = pathlib.Path("/nowhere")
refs["PhysProof"] = {"main": "m1", "claude/burst-causal-action": "a1", "claude/project-thread-abc": "p1", "dependabot/npm": "d1"}
watch = w.Watch({})
first = watch.look()
refs["PhysProof"] = {"main": "m2", "claude/burst-causal-action": "a2", "claude/burst-causal-action-errors": "e1", "claude/project-thread-abc": "p2", "dependabot/npm": "d2"}
answers["PhysProof/compare/m1...m2"] = commit("Merge pull request #9 from x/y", "feat(lean): The bound is proved (#9)")
answers["PhysProof/compare/a1...a2"] = commit("Finish the flat limit", "We proved the curved limit")
answers["PhysProof/compare/p1...p2"] = commit("fix: ask nobody@example.org about it")
answers["PhysProof/contents/ERRORS.txt?ref=e1"] = {"content": base64.b64encode(b"FAIL x\\n\\npassed 17, failed 1, blocked 2 (a file)\\n").decode()}
answers["PhysProof/commits/e1"] = commit("Compiler output")["commits"][0]
answers["PhysProof/pulls?head=mischa-thisness:claude/burst-causal-action&state=all&per_page=1"] = []
answers["PhysProof/pulls?head=mischa-thisness:claude/project-thread-abc&state=all&per_page=1"] = [{"title": "feat: Theorem X proved"}]
second = watch.look()
for key, _ in second: watch.mark_posted(key)
refs["PhysProof"]["claude/burst-causal-action"] = "a3"
answers["PhysProof/compare/a2...a3"] = commit("One more")
third = watch.look()
print(json.dumps([len(first), [streamd.scrub_obj(e, [])["text"] for _, e in second], len(third)]))`);
  assert.equal(out[0], 0, 'the first look only remembers');
  assert.deepEqual(out[1], [
    'The library of proofs: 1 new commit on main. The latest: The bound is proved.',
    'Causal action: 17 of 20 files compile in the last test. 2 new commits. The latest: Finish the flat limit. This is a draft that nobody has reviewed yet.',
    'The library of proofs: 1 new commit. The latest: Ask [REDACTED_EMAIL] about it. This is a draft that nobody has reviewed yet.',
  ]);
  assert.equal(out[2], 0, 'the next note on a topic waits');
});

test('sessions: only counts, only from our repositories, and never from a session that also works elsewhere', () => {
  const out = runPy(`${FAKE}
w._REPO_OF.update({"/ours": "PhysProof", "/other": ""})
w.SESSIONS = pathlib.Path(tempfile.mkdtemp())
use = lambda cwd, *names: json.dumps({"type": "assistant", "cwd": cwd, "message": {"content": [{"type": "text", "text": "SECRET WORDS"}] + [{"type": "tool_use", "name": n, "input": {"command": "SECRET"}} for n in names]}}) + "\\n"
files = {n: w.SESSIONS / n / "s.jsonl" for n in ("ours", "mixed", "other")}
for n, f in files.items():
    f.parent.mkdir()
    f.write_text(use("/other" if n == "other" else "/ours", "Read"))
watch = w.Watch({}, repos=())
first = watch.look()
with files["ours"].open("a") as f: f.write(use("/ours", "Read", "Edit", "Bash", "Bash", "Task") + '{"type": "user", "cwd": "/ours", "mess')
with files["mixed"].open("a") as f: f.write(use("/ours", "Bash") + use("/other", "Read") + use("/ours", "Edit"))
with files["other"].open("a") as f: f.write(use("/ours", "Edit"))
second = watch.look()
print(json.dumps([len(first), [e["text"] for _, e in second]]))`);
  assert.deepEqual(out, [0, ['The library of proofs, on a computer: 1 file read, 1 edit, 2 commands since the last note. This is a draft that nobody has reviewed yet.']]);
});

test('machines: only ours are counted, a change is news, and work without a report is said out loud', () => {
  const out = runPy(`${FAKE}
from datetime import datetime
now = time.time()
w.SESSIONS = pathlib.Path("/nowhere")
w.MACHINES = pathlib.Path(tempfile.mkdtemp())
at = lambda age: ["stdin", None, datetime.fromtimestamp(now - age).strftime("%Y-%m-%d %H:%M:%S")]
def machines(**ages): (w.MACHINES / "colab_sessions_primary.json").write_text(json.dumps({n.replace("_", "-"): {"last_execution": at(a), "token": "SECRET"} for n, a in ages.items()}))
last = [60]
w.fetch = lambda url, q: {"runs": [{"status": "running", "updated_at": (now - 5) * 1000}] if last[0] < 600 else []} if "builds" in q else {"events": [{"module": "", "ts": (now - last[0]) * 1000}, {"module": "note:colab-machines", "ts": now * 1000}]}
watch, said = w.Watch({}, repos=()), []
def look():
    notes = watch.look("https://x")
    for key, e in notes: watch.mark_posted(key)
    said.append([e["text"] for _, e in notes])
    for key in watch.state["posted"]: watch.state["posted"][key] -= 301
machines(); look()
machines(physproof_a=10, physproof_b=20, lazy_x=5, physproof_old=4000); look(); look()
last[0] = 720; look()
machines(); look()
print(json.dumps(said))`);
  assert.deepEqual(out, [
    [],
    ['Colab machines: 2 machines are at work. 1 of them sends every file as it compiles. The others report when a test is done.'],
    [],
    ['Colab machines: 2 machines are at work. But nothing has reached this feed for 12 minutes, so a sender may be missing.'],
    ['Colab machines: None is at work any more.'],
  ]);
});
