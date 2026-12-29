// What the watcher may pass on to the public feed: numbers and first lines of commits, never a claim, a prompt or another project.
import test from 'node:test';
import assert from 'node:assert/strict';
import { runPy } from './helpers/run_py.mjs';

const FAKE = `
import base64, json, pathlib, tempfile, time
import live_note, live_watch as w, physproof_streamd as streamd
refs, answers = {}, {}
def run(*cmd, timeout=60):
    if cmd[1] == "ls-remote": return "".join(f"{sha}\\trefs/heads/{b}\\n" for b, sha in refs.get(cmd[2].split("/")[-1][:-4], {}).items())
    raise AssertionError(cmd)
w.run = run
w.own_words = live_note.own_words = lambda: ['Zanzibar']
by = '\\n\\nCo-Authored-By: Claude Opus <x>'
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
answers["PhysProof/compare/m1...m2"] = commit("Merge pull request #9 from x/y", "feat(lean): The bound is proved (#9)" + by, "A note to myself")
answers["PhysProof/compare/a1...a2"] = commit("Finish the flat limit" + by, "We proved the curved limit" + by)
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
watch.state["posted"].clear(); watch.state["waiting"].clear()
refs["PhysProof"]["claude/burst-causal-action"] = "a4"
merged = [{"sha": s, "parents": [1] * n, "commit": {"message": m + by}} for s, n, m in (("s1", 1, "Work of somebody else"), ("s2", 1, "My own step"), ("s3", 2, "Merge main"))]
answers["PhysProof/compare/a3...a4"] = {"commits": merged}
answers["PhysProof/compare/main...a4"] = {"commits": merged[1:2]}
fourth = [e["text"] for _, e in watch.look()]
print(json.dumps([len(first), [streamd.scrub_obj(e, [])["text"] for _, e in second], len(third), fourth]))`);
  assert.deepEqual(out[3], ['Causal action: 1 new commit. The latest: My own step. This is a draft that nobody has reviewed yet.'], 'what came with main is not counted again');
  assert.equal(out[0], 0, 'the first look only remembers');
  assert.deepEqual(out[1], [
    'The Lean library: 2 new commits on main. The latest: The bound is proved.',
    'Causal action: 17 of 20 files compile in the last test. 2 new commits. The latest: Finish the flat limit. This is a draft that nobody has reviewed yet.',
    'The Lean library: 1 new commit. This is a draft that nobody has reviewed yet.',
  ]);
  assert.equal(out[2], 0, 'the next note on a topic waits');
});

test('pushes: words that could be private or a claim are left out, and so are those of a branch that no agent made', () => {
  const [kept, dropped, topics, crash] = runPy(`${FAKE}
key = "gh" + "p_" + "Zz9" * 12
kept = ["fix(live): the list keeps what agents did (#71)", "Finish the 3+1D Poisson mean limit", "Page #lab/cone: improved labels", "Lower bound for β ≤ 2 in 1+1D"]
private = ["password: hunter2correct", key, "fix: use " + key, "sk" + "-ant-api03-" + "Qw7" * 12, "https://bob:pa55@db.example.com/x broken", "See postgres://bob:pa55@db/x",
    "Copy ~/Documents/x.pdf", "Read /mnt/data/x", "Look at fd7a:115c:a1e0::1", "Server 192" + ".168.7.41 is down", "Ask jane.doe@example.com", "ssh jane@host.ts.net", "Set key=hunter2", "證明", "Login is jane, pass hunter2", "Zx81kQ7mPq93LtVw2Yb8 works", "Call +49 170 1234567", "Read %2Fhome%2Fjane", "A trip to Zanzibar", "Sync m-laptop-om first"]
claims = ["We proved it", "Disproved the conjecture", "Proof complete", "No sorry left", "Mass gap: QED", "Theorem X verified", "P_versus_NP_proved", "Proving complete", "Mass gap holds", "No axioms left", "It is true for all n", "Pr\u043eved it"]
topics = [w.topic_of("PhysProof", b, t) for b, t in [("claude/burst-" + key, ""), ("client-smith/merger", "A deal with Smith"), ("claude/burst-causal-action", "證明"), ("claude/burst-causal-action", "Ask jane.doe@example.com"), ("neon/spin-foam", ""), ("claude/x-proof-complete", "Proof complete")]]
w.SESSIONS = pathlib.Path("/nowhere")
words, w.own_words = w.own_words, lambda: []
unlisted = w.safe_words(kept[1])
w.own_words = words
refs["PhysProof"] = {"claude/a": "1", "claude/b": "1"}
watch = w.Watch({})
watch.look()
refs["PhysProof"] = {"claude/a": "2", "claude/b": "2"}
answers["PhysProof/compare/1...2"] = commit("Tidy the names" + by, "My papers from Tuesday")
answers["PhysProof/pulls?head=mischa-thisness:claude/b&state=all&per_page=1"] = []
print(json.dumps([[w.safe_words(x) for x in kept], [w.safe_words(x) for x in private + claims] + [unlisted], topics, [e["text"] for _, e in watch.look()]]))`);
  assert.deepEqual(kept, ['The list keeps what agents did', 'Finish the 3+1D Poisson mean limit', 'Page #lab/cone: improved labels', 'Lower bound for β ≤ 2 in 1+1D']);
  assert.deepEqual(dropped.filter(Boolean), []);
  assert.deepEqual(topics, ['The Lean library', 'The Lean library', 'Causal action', 'Causal action', 'Spin foam', 'The Lean library']);
  assert.deepEqual(crash, ['B: 2 new commits. The latest: Tidy the names. This is a draft that nobody has reviewed yet.'], 'a failed question about one branch leaves the others alone');
});

test('sessions: only counts, and only of steps that work in our repositories and touch no other project', () => {
  const out = runPy(`${FAKE}
root = pathlib.Path(tempfile.mkdtemp())
ours, other, plain = [str(root / n) for n in ("ours", "other", "plain")]
for d in (ours, other, plain): pathlib.Path(d).mkdir()
w._REPO_OF.update({ours: "PhysProof", other: w.OTHER, plain: "", "/": ""})
w.SESSIONS = root / "sessions"
def use(cwd, *steps): return json.dumps({"type": "assistant", "cwd": cwd, "message": {"content": [{"type": "text", "text": "SECRET WORDS"}] + [{"type": "tool_use", "name": n, "input": i} for n, i in steps]}}) + "\\n"
f = w.SESSIONS / "a" / "s.jsonl"
f.parent.mkdir(parents=True)
f.write_text(use(ours, ("Read", {"file_path": ours + "/OLD"})))
watch = w.Watch({}, repos=())
first = watch.look()
def add(text):
    with f.open("a") as file: file.write(text)
add(use(ours, ("Read", {"file_path": ours + "/SECRET.lean"}), ("Edit", {"file_path": ours + "/new/SECRET.lean"}), ("Bash", {"command": "SECRET"}), ("Task", {}), (["Bash"], None), ("Bash", None)))
add(use(plain, ("Bash", {"command": f"cd {ours} && ls"}), ("Bash", {"command": "ls"}), ("Bash", {"command": f"cp {ours}/a {other}/b"})))
add(use(ours, *[("Bash", {"command": c}) for c in ("cat ./../other/x", "cat new/../../other/x", "cat $PWD/../other/x", f"open file://{other}/x")], ("Glob", {"pattern": "../other/**"})))
add(use(ours, ("Bash", {"command": "echo /9j/" + "A" * 9000})))
add(use(ours, ("Bash", {"command": "cat ../other/x"}), ("Read", {"file_path": other + "/x"})) + use(other, ("Bash", {"command": f"cat {ours}/x"}), ("Edit", {"file_path": "x"})))
add('{"type": "user", "cwd": "/ours", "mess')
add('ge": 1}\\n' + json.dumps({"type": "assistant", "cwd": ours, "message": "SECRET"}) + '\\n[1]\\n')
second = watch.look()
watch.mark_posted(second[0][0])
print(json.dumps([len(first), [e["text"] for _, e in second], watch.state["steps"]]))`);
  assert.deepEqual(out, [0, ['The Lean library, on a computer: 1 file read, 1 edit, 4 commands since the last note.'], {}]);
});

test('sessions: a command that starts with `cd` works in that folder, unless it goes anywhere else after that', () => {
  const out = runPy(`${FAKE}
import time
root = pathlib.Path(tempfile.mkdtemp())
start, ours, second, other = [str(root / n) for n in ("start", "ours", "second", "start/lazy")]
for d in (start, ours, second, other, start + "/scripts"): pathlib.Path(d).mkdir()
w._REPO_OF.update({start: "", start + "/scripts": w.OTHER, ours: "PhysProof", second: "physproof-live", other: w.OTHER, str(root): "", "/": ""})
def of(command, cwd=start): return w.repo_of_step({"command": command}, cwd)
go = f"cd {ours}"
wanted = [f"{go}; cat scripts/x", f"{go} && cat new/x | grep a/b", f"{go}\\ncat scripts/x", f" {go} ; cat scripts/x", f"{go}; cat ../second/x scripts/x"]
refused = ["cat scripts/x", "cd ../ours; cat scripts/x", "ls", f"cat scripts/x; {go}", f"cd {ours}/gone; cat scripts/x", f"cd {other}; cat {ours}/x", f"{go}; cat {other}/x", f"{go}; cat ../start/lazy/x",
  f"({go} && ls); cat scripts/x", f"({go} && ls); (cd lazy && ls scripts/)", f"{{ {go}; ls; }} | cat scripts/x", f"{go} & cat scripts/x", f"{go} | cat scripts/x", f"{go} || cat scripts/x", f'cd "$X"; cat scripts/x']
moves = ["cd ../start", "cd -", 'cd "$X"', "pushd $X", "builtin cd ..", "if cd ..; then ls; fi", "eval 'cd ..'", "git -C .. show", "make -C ..", "ssh host ls", "cat $X/a", "cat \${X}/a", "find lib -name a", "popd", 'eval "$X"', "scp h:a .", "rsync h:a .", "env --chdir lib ls", "tar -xC lib a", "tar --directory lib a", "python3 -c 'os.chdir(x)'",
  "git --git-dir ../x log", "git --work-tree ../x log", "gh pr view 3 -R a/b", "gh pr view 3 --repo a/b", "gh api repos/a/b", "cat ../{lazy/x,b}", "rg a ..", 'python3 -c "home / \\'Projects/lazy\\'"']
refused += [f"{go}; {move}; cat scripts/x" for move in moves]
began = time.monotonic()
for text in ("\\n" * 10**6, " " * 10**6, "cd a;" * 10**5, go + ";" + "cd a;" * 10**5, "cd /" + "a" * 10**6): w.start_of(text, start)
print(json.dumps([[of(c) for c in wanted], [c for c in refused if of(c)], of(f"{go}; ls", other), time.monotonic() - began < 5]))`);
  assert.deepEqual(out, [Array(5).fill('PhysProof'), [], '', true]);
});

test('folders: the git remotes decide, also through a copy of a copy, and a folder without any counts as another project', () => {
  const out = runPy(`${FAKE}
import os, subprocess
home = pathlib.Path(tempfile.mkdtemp()).resolve()
os.environ["HOME"] = str(home)
w.run = lambda *c, timeout=60: subprocess.run(c, capture_output=True, text=True, timeout=timeout, check=True).stdout
P = home / "Projects"
def repo(name, **remotes):
    (P / name / "sub").mkdir(parents=True)
    subprocess.run(["git", "init", "-q", P / name], check=True)
    for k, v in remotes.items(): subprocess.run(["git", "-C", P / name, "remote", "add", k, v], check=True)
repo("lib", origin="git@github.com:mischa-thisness/PhysProof.git", backup="ssh://box/lib.git")
repo("copy", local=str(P / "lib"), backup="ssh://box/copy.git")
repo("loop", local=str(P / "loop"))
repo("evil", origin="https://evil-github.com/mischa-thisness/PhysProof")
repo("mixed", origin="https://github.com/mischa-thisness/PhysProof", more="https://github.com/mischa-thisness/lazy")
repo("alone")
for d in ("physproof-board", "notes"): (P / d).mkdir()
(home / ".cache").mkdir()
print(json.dumps([w.repo_of(os.path.normpath(P / d)) for d in ("lib/sub", "copy", "loop", "evil", "mixed", "alone", "physproof-board", "notes", "../.cache", "..", "")] + [w.repo_of(w.folder_of("~/Projects/lib/new/x.lean", "/")), w.repo_of("/tmp")]))`);
  const other = 'another project';
  assert.deepEqual(out, ['PhysProof', 'PhysProof', other, other, other, other, '', other, '', '', '', 'PhysProof', '']);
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
