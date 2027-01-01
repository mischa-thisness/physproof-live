import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('a vendored file with proof commands of its own passes only if it is named, unchanged and checked by the kernel', () => {
  const py = `
import copy, hashlib, json, sys, tempfile
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import check_lean_hygiene as h

TREE = "vendor/borrowed"
SRC = {
    "A/Tactic.lean": 'elab "mine" : tactic => pure ()\\ninitialize cache : IO.Ref Nat <- IO.mkRef 0\\n',
    "A/Plain.lean": "theorem t : 1 = 1 := rfl\\n",
}
sha = lambda s: hashlib.sha256(s.encode()).hexdigest()
GOOD = {
    "tree": TREE,
    "kernel_check": {
        "accepted": True, "axioms": ["propext", "Classical.choice", "Quot.sound"],
        "files": 2, "tree_sha256": h.vendor_tree_digest({k: sha(v) for k, v in SRC.items()}),
    },
    "files": {"A/Tactic.lean": {"sha256": sha(SRC["A/Tactic.lean"]), "rules": {"elab": 1, "initialize": 1, "IO.": 2}}},
}

def run(doc=GOOD, src=SRC, count=1):
    with tempfile.TemporaryDirectory() as td:
        repo, lists = Path(td) / "repo", Path(td) / "lists"
        for rel, text in src.items():
            p = repo / TREE / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")
        lists.mkdir()
        if doc is not None:
            (lists / "borrowed.json").write_text(json.dumps(doc), encoding="utf-8")
        h.VENDOR_EXCEPTION_DIR, h.VENDOR_EXCEPTION_LISTS = lists, {TREE: ("borrowed.json", count)}
        v = defaultdict(list)
        h.check_vendor_tree(repo, [{"path": TREE, "license": "Apache-2.0"}], v)
        return dict(v)

def changed(**kw):
    doc = copy.deepcopy(GOOD)
    for path, value in kw.items():
        node, *rest = path.split("__")
        target = doc
        while rest:
            target, node, rest = target[node], rest[0], rest[1:]
        target[node] = value
    return doc

assert run() == {}, run()

# Every one of these must switch the whole exception off.
touched = dict(SRC, **{"A/Plain.lean": "theorem t : 2 = 2 := rfl\\n"})
more = dict(SRC, **{"A/More.lean": "theorem u : True := trivial\\n"})
fewer = {"A/Tactic.lean": SRC["A/Tactic.lean"]}
edited = dict(SRC, **{"A/Tactic.lean": SRC["A/Tactic.lean"] + "\\n"})
for name, result in {
    "no list": run(None),
    "kernel has not accepted": run(changed(kernel_check__accepted=False)),
    "kernel answer is not a plain yes": run(changed(kernel_check__accepted="yes")),
    "an axiom of its own": run(changed(kernel_check__axioms=["propext", "my_axiom"])),
    "no axioms recorded": run(changed(kernel_check__axioms=[])),
    "list for another folder": run(changed(tree="vendor/other")),
    "more files than allowed": run(count=0),
    "fewer files than allowed": run(count=2),
    "another file was edited": run(src=touched),
    "a file was added": run(src=more),
    "a file was removed": run(src=fewer),
    "the named file was edited": run(src=edited),
    "a rule that no list may relax": run(changed(files={"A/Tactic.lean": {**GOOD["files"]["A/Tactic.lean"], "rules": {"elab": 1, "initialize": 1, "IO.": 2, "csimp": 0}}})),
}.items():
    assert result.get("vendor_exception"), f"{name}: the exception still counts"
    assert result.get("vendor_meta_io"), f"{name}: the commands were not reported"

def exact(src, rules):
    doc = copy.deepcopy(GOOD)
    doc["files"]["A/Tactic.lean"] = {"sha256": sha(src["A/Tactic.lean"]), "rules": rules}
    doc["kernel_check"]["tree_sha256"] = h.vendor_tree_digest({k: sha(v) for k, v in src.items()})
    doc["kernel_check"]["files"] = len(src)
    return run(doc, src)

# The list must name every rule with its exact number of matches, and covers only the named file.
assert exact(SRC, {"elab": 1, "initialize": 1})["vendor_meta_io"], "an unlisted rule passed"
assert exact(SRC, {"elab": 2, "initialize": 1, "IO.": 2})["vendor_meta_io"], "a wrong number passed"
twin = dict(SRC, **{"A/Twin.lean": SRC["A/Tactic.lean"]})
assert all("A/Twin.lean" in m for m in exact(twin, {"elab": 1, "initialize": 1, "IO.": 2})["vendor_meta_io"])

# What no exception covers stays forbidden in the named file, too.
for bad in ["@[csimp] theorem c : 0 = 0 := rfl", "unsafe def u := 0", "theorem n : 1 = 1 := by native_decide", "theorem s : 1 = 2 := sorry"]:
    v = exact(dict(SRC, **{"A/Tactic.lean": SRC["A/Tactic.lean"] + bad + "\\n"}), {"elab": 1, "initialize": 1, "IO.": 2})
    assert v and "vendor_exception" not in v and "vendor_meta_io" not in v, (bad, v)
print("VENDOR_EXCEPTIONS_OK")
`;
  assert.match(execFileSync('python3', ['-c', py], { encoding: 'utf8' }), /VENDOR_EXCEPTIONS_OK/);
});
