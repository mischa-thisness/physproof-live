import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('check_lean_hygiene escape-hatch ratchet catches real hooks and ignores comments, strings, backticks, and aesop', () => {
  const py = `
import sys
from collections import defaultdict
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import check_lean_hygiene as h

def run(rel, src):
    v = defaultdict(list)
    h.check_file(rel, src, set(), v)
    return dict(v)

# Clean file with string literals, comments, backtick Name literals, benign identifier prelude, and @[aesop unsafe] must pass with 0 violations
clean_src = '''import Lean

/-! Clean Module — Negative control for escape-hatch ratchet. -/

-- unsafe implemented_by csimp @[extern "x"] debug.skipKernelTC trustedArith native_decide prelude mkEmptyEnvironment Kernel.Environment toKernelEnv enableInitializersExecution
/- nested /- unsafe implemented_by prelude -/ csimp -/
def prelude := 42
def prelude' := prelude
def nameLit := (\`native_decide, \`mkEmptyEnvironment, \`Kernel.Environment.addDecl, \`Lean.toKernelEnv)
def strLit := "unsafeHelper implemented_by csimp debug.skipKernelTC trustedArith prelude mkEmptyEnvironment Kernel.Environment"
@[aesop norm unsafe apply] theorem ok : True := trivial
'''
# Line comments are allowed in ThirdParty/ only
v_clean = run("PhysProof/ThirdParty/Clean.lean", clean_src)
assert not v_clean, f"Expected 0 violations on clean file, got: {v_clean}"

# Built-in --self-test suite must pass cleanly
h.run_self_test()

# Each forbidden zero-tolerance escape hatch must trigger escape_hatch
for label, snippet in [
    ("implemented_by", "@[implemented_by fastImpl] def f : Nat := 0"),
    ("csimp", "@[csimp] theorem t : 0 = 0 := rfl"),
    ("@[extern]", '@[extern "c_fn"] opaque g : Nat -> Nat'),
    ("debug.skipKernelTC", "set_option debug.skipKernelTC true"),
    ("trustedArith", "theorem a : True := by exact trustedArith"),
    ("unsafe", "unsafe def bad : Nat := 0"),
    ("mkEmptyEnvironment", "def badEnv := Lean.mkEmptyEnvironment"),
    ("Kernel.Environment/toKernelEnv", "def badKern := Kernel.Environment.addDecl e {} d"),
    ("Kernel.Environment/toKernelEnv", "def badKern2 := env.toKernelEnv"),
    ("enableInitializersExecution", "def badInit := Lean.enableInitializersExecution"),
]:
    v = run("PhysProof/Bad.lean", f"/-! Bad — {label}. -/\\n{snippet}\\n")
    assert "escape_hatch" in v and len(v["escape_hatch"]) == 1, f"Expected 1 escape_hatch for {label}, got {v}"

# lean4#17202 empty-environment prelude header variants (bare, post-docstring, module prelude, UTF-8 BOM) MUST fail closed
for variant, full_src in [
    ("bare_prelude", "prelude\\n/-! Empty-env exploit. -/\\ninductive Bool.true.{u} : Type (u + 1)\\n"),
    ("doc_then_prelude", "/-! Docstring before prelude. -/\\nprelude\\ninductive Bool.true.{u} : Type (u + 1)\\n"),
    ("module_prelude", "module prelude\\n/-! Lean 4.36 module prelude. -/\\ninductive Bool.true.{u} : Type (u + 1)\\n"),
    ("module_comment_prelude", "module\\n-- hide prelude\\nprelude\\n/-! Split module prelude. -/\\n"),
    ("bom_prelude", "\\ufeffprelude\\n/-! UTF-8 BOM prelude. -/\\ninductive Bool.true.{u} : Type (u + 1)\\n"),
]:
    v_pre = run("PhysProof/PreludeBad.lean", full_src)
    assert "escape_hatch" in v_pre and any("\`prelude\`" in msg for msg in v_pre["escape_hatch"]), (
        f"Expected prelude escape_hatch for {variant}, got {v_pre}"
    )

# Vendor tree and lakefile.lean MUST also reject lean4#17202 empty-environment vectors
import tempfile
from pathlib import Path
with tempfile.TemporaryDirectory() as td:
    tmp_repo = Path(td)
    (tmp_repo / "vendor" / "fake").mkdir(parents=True)
    (tmp_repo / "vendor" / "fake" / "Exploit.lean").write_text(
        "prelude\\ninductive Bool.true.{u} : Type (u + 1)\\n",
        encoding="utf-8",
    )
    (tmp_repo / "lakefile.lean").write_text(
        "prelude\\ndef e := mkEmptyEnvironment\\n",
        encoding="utf-8",
    )
    v_v = defaultdict(list)
    h.check_vendor_tree(tmp_repo, [{"path": "vendor/fake", "license": "MIT"}], v_v)
    assert any("\`prelude\`" in msg for msg in v_v["vendor_escape_hatch"]), f"Vendor tree missed prelude: {dict(v_v)}"
    v_lf = defaultdict(list)
    h.check_lakefiles(tmp_repo, v_lf)
    assert any("\`prelude\`" in msg for msg in v_lf["lakefile_escape_hatch"]), f"Lakefile missed prelude: {dict(v_lf)}"
    assert any("\`mkEmptyEnvironment\`" in msg for msg in v_lf["lakefile_escape_hatch"]), f"Lakefile missed mkEmptyEnvironment: {dict(v_lf)}"

# Unpinned native_decide in any file must fail (ceiling permanently ratcheted to 0)
assert h.NATIVE_DECIDE_PINNED_COUNTS == {}, f"Expected zero-native_decide ratchet, got {h.NATIVE_DECIDE_PINNED_COUNTS}"
v_nd_new = run("PhysProof/NewFile.lean", "/-! New — Unpinned native_decide. -/\\ntheorem t : true = true := by native_decide\\n")
assert "unpinned_native_decide" in v_nd_new, f"Expected unpinned_native_decide, got {v_nd_new}"

# Former pinned GapCorrectness file must now reject even 1 native_decide (ceiling 0)
former_pinned = "PhysProof/Foundations/ItFromBit/GapCorrectnessStructurePhase6.lean"
v_nd_zero = run(former_pinned, "/-! Zero ceiling — 1 hit must fail. -/\\ntheorem t : true = true := by native_decide\\n")
assert "unpinned_native_decide" in v_nd_zero, f"Expected ceiling 0 to reject 1 hit, got {v_nd_zero}"

# Ratchet mechanism itself: synthetic ceiling 1 passes on 1 hit and fails on 2 hits
h.NATIVE_DECIDE_PINNED_COUNTS["PhysProof/SyntheticPinned.lean"] = 1
try:
    v_nd_ok = run("PhysProof/SyntheticPinned.lean", "/-! Pinned — 1 hit ok. -/\\ntheorem t : true = true := by native_decide\\n")
    assert "unpinned_native_decide" not in v_nd_ok, f"Expected synthetic ceiling 1 to pass, got {v_nd_ok}"

    v_nd_over = run("PhysProof/SyntheticPinned.lean", "/-! Pinned — 2 hits over ceiling 1. -/\\ntheorem t1 : true = true := by native_decide\\ntheorem t2 : true = true := by native_decide\\n")
    assert "unpinned_native_decide" in v_nd_over, f"Expected synthetic count 2 > 1 to fail, got {v_nd_over}"
finally:
    h.NATIVE_DECIDE_PINNED_COUNTS.pop("PhysProof/SyntheticPinned.lean", None)

print("HYGIENE_RATCHET_OK")
`;
  const out = execFileSync('python', ['-c', py], { encoding: 'utf8' });
  assert.match(out, /HYGIENE_RATCHET_OK/);
});

test('check_lean_hygiene forward-only scoped simp/instance ceilings & --git-diff guard', () => {
  const py = `
import subprocess, sys, tempfile
from collections import defaultdict
from pathlib import Path
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import check_lean_hygiene as h

# 1. Exact pinned ceilings matching G4 / #34
assert h.UNSCOPED_AT_SIMP_ALL_CEILING == 4203
assert h.UNSCOPED_AT_SIMP_NON_TP_CEILING == 1380
assert h.UNSCOPED_ATTR_SIMP_ALL_CEILING == 2
assert h.UNSCOPED_ATTR_SIMP_NON_TP_CEILING == 0

# 2. Lexer-aware unscoped simp classification
clean_simp = '''
/-! Clean — Scoped/local/erased simp allowed. -/
-- @[simp] in line comment
/- @[simp] in block comment -/
def s := "@[simp] attribute [simp]"
scoped @[simp] theorem t1 : True := trivial
local @[simp] theorem t2 : True := trivial
@[scoped simp] theorem t3 : True := trivial
@[local simp] theorem t4 : True := trivial
attribute [scoped simp] t1
attribute [local simp] t2
scoped attribute [simp] t1
local attribute [simp] t2
attribute [-simp] t1
'''
_, cc = h.lex_lean(clean_simp)
assert h.find_unscoped_simp_hits(cc) == [], f"False positive on scoped/commented simp: {h.find_unscoped_simp_hits(cc)}"

bad_simp = '''
@[simp] theorem b1 : True := trivial
@[simp, norm_cast] theorem b2 : True := trivial
@[to_additive (attr := simp)] theorem b3 : True := trivial
attribute [simp] b1
attribute [simp, ext] b2
'''
_, bc = h.lex_lean(bad_simp)
simp_hits = h.find_unscoped_simp_hits(bc)
assert len(simp_hits) == 5, f"Expected 5 unscoped simp hits, got {simp_hits}"
assert [k for _, k, _ in simp_hits] == ['at', 'at', 'at', 'attr', 'attr']

# 3. Lexer-aware unscoped instance (incl. private instance) classification
clean_inst = '''
-- instance Foo : Bar := sorry
def s := "private instance X : Y := sorry"
scoped instance s1 : True := trivial
local instance s2 : True := trivial
@[scoped instance] instance s3 : True := trivial
'''
_, ci = h.lex_lean(clean_inst)
assert h.find_unscoped_instance_hits(ci) == [], f"False positive on scoped/commented instance: {h.find_unscoped_instance_hits(ci)}"

bad_inst = '''
instance i1 : True := trivial
noncomputable instance i2 : True := trivial
private instance i3 : True := trivial
noncomputable private instance i4 : True := trivial
'''
_, bi = h.lex_lean(bad_inst)
inst_hits = h.find_unscoped_instance_hits(bi)
assert len(inst_hits) == 4, f"Expected 4 unscoped instance hits, got {inst_hits}"

# 4. --git-diff rejects newly added unscoped @[simp] / attribute [simp] / instance / private instance
#    while ignoring legacy unchanged lines and allowing scoped/local/comments
with tempfile.TemporaryDirectory() as td:
    r = Path(td)
    subprocess.run(["git", "init", "-q"], cwd=r, check=True)
    subprocess.run(["git", "config", "user.email", "test@example.invalid"], cwd=r, check=True)
    subprocess.run(["git", "config", "user.name", "Test"], cwd=r, check=True)
    pp = r / "PhysProof"
    pp.mkdir()
    f = pp / "Demo.lean"
    f.write_text(
        "/-! Demo — Legacy baseline. -/\\n"
        "@[simp] theorem legacy_s : True := trivial\\n"
        "instance legacy_i : True := trivial\\n",
        encoding="utf-8",
    )
    subprocess.run(["git", "add", "."], cwd=r, check=True)
    subprocess.run(["git", "commit", "-q", "-m", "base"], cwd=r, check=True)

    # Clean edit: scoped simp, local instance, attribute [-simp], comment
    f.write_text(
        "/-! Demo — Legacy baseline. -/\\n"
        "@[simp] theorem legacy_s : True := trivial\\n"
        "instance legacy_i : True := trivial\\n"
        "-- @[simp] private instance ignored\\n"
        "scoped @[simp] theorem new_ok_s : True := trivial\\n"
        "local instance new_ok_i : True := trivial\\n"
        "attribute [-simp] legacy_s\\n",
        encoding="utf-8",
    )
    v_ok = defaultdict(list)
    h.check_git_diff_scoped_ratchet(r, "HEAD", v_ok)
    assert not v_ok, f"Expected clean --git-diff on scoped/local additions, got {dict(v_ok)}"

    # Bad edit: newly added unscoped @[simp], attribute [simp], instance, private instance
    f.write_text(
        "/-! Demo — Legacy baseline. -/\\n"
        "@[simp] theorem legacy_s : True := trivial\\n"
        "instance legacy_i : True := trivial\\n"
        "@[simp] theorem bad_new_s : True := trivial\\n"
        "attribute [simp] bad_new_s\\n"
        "private instance bad_new_pi : True := trivial\\n"
        "noncomputable instance bad_new_i : True := trivial\\n",
        encoding="utf-8",
    )
    v_bad = defaultdict(list)
    h.check_git_diff_scoped_ratchet(r, "HEAD", v_bad)
    assert len(v_bad.get("forward_unscoped_simp", [])) == 2, f"Expected 2 forward_unscoped_simp, got {dict(v_bad)}"
    assert len(v_bad.get("forward_unscoped_instance", [])) == 2, f"Expected 2 forward_unscoped_instance, got {dict(v_bad)}"

print("SCOPED_RATCHET_OK")
`;
  const out = execFileSync('python', ['-c', py], { encoding: 'utf8' });
  assert.match(out, /SCOPED_RATCHET_OK/);
});
