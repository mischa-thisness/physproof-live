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

# The licence rule: only a file that the script itself names may hold the letters by chance, and only as often as the list says.
GPL = "GPL/AGPL copyleft"
data = dict(SRC, **{"A/Tactic.lean": SRC["A/Tactic.lean"] + 'def d := "3[GPL[IB ;GpL]o"\\n'})
rules = {"elab": 1, "initialize": 1, "IO.": 2, GPL: 2}
assert exact(data, rules)["vendor_exception"] and exact(data, rules)["vendor_sublicense_mismatch"], "a list alone relaxed the licence rule"
h.VENDOR_CHANCE_LETTERS = {TREE + "/A/Tactic.lean": frozenset({GPL})}
assert exact(data, rules) == {}, exact(data, rules)
assert exact(data, {**rules, GPL: 1})["vendor_sublicense_mismatch"], "a wrong number passed"
assert exact(data, {k: n for k, n in rules.items() if k != GPL})["vendor_sublicense_mismatch"], "an unlisted match passed"
mit = dict(data, **{"A/Tactic.lean": data["A/Tactic.lean"] + "-- MIT License\\n"})
assert exact(mit, rules)["vendor_sublicense_mismatch"], "another licence passed"
other = dict(data, **{"A/Plain.lean": "-- GPL\\n"})
assert any("A/Plain.lean" in m for m in exact(other, rules)["vendor_sublicense_mismatch"]), "another file passed"
print("VENDOR_EXCEPTIONS_OK")
`;
  assert.match(execFileSync('python3', ['-c', py], { encoding: 'utf8' }), /VENDOR_EXCEPTIONS_OK/);
});

test('the lists for vendored files name as many files as allowed, and only rules that a list may relax', () => {
  const py = `
import json, re, sys
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import check_lean_hygiene as h
on_disk = {p.name for p in h.VENDOR_EXCEPTION_DIR.iterdir()}
assert on_disk == {name for name, _ in h.VENDOR_EXCEPTION_LISTS.values()}, on_disk
named = set()
for tree, (name, count) in h.VENDOR_EXCEPTION_LISTS.items():
    doc = json.loads((h.VENDOR_EXCEPTION_DIR / name).read_text(encoding="utf-8"))
    assert doc["tree"] == tree and len(doc["files"]) == count, name
    assert doc["kernel_check"]["accepted"] is True and set(doc["kernel_check"]["axioms"]) <= h.STANDARD_AXIOMS
    assert re.fullmatch(r"[0-9a-f]{64}", doc["kernel_check"]["tree_sha256"])
    for path, entry in doc["files"].items():
        full = f"{tree}/{path}"
        extra = set(entry["rules"]) - h.VENDOR_EXCEPTION_RULES
        assert extra <= h.VENDOR_CHANCE_LETTERS.get(full, frozenset()), (full, extra)
        assert re.fullmatch(r"[0-9a-f]{64}", entry["sha256"]) and all(n > 0 for n in entry["rules"].values())
        if extra: named.add(full)
assert named == set(h.VENDOR_CHANCE_LETTERS), named
print("LISTS_OK")
`;
  assert.match(execFileSync('python3', ['-c', py], { encoding: 'utf8' }), /LISTS_OK/);
});
