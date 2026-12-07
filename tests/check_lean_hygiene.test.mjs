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

# Clean file with string literals, comments, backtick Name literal, and @[aesop unsafe] must pass with 0 violations
clean_src = '''import Lean

/-! Clean Module — Negative control for escape-hatch ratchet. -/

-- unsafe implemented_by csimp @[extern "x"] debug.skipKernelTC trustedArith native_decide
/- nested /- unsafe implemented_by -/ csimp -/
def nameLit := \`native_decide
def strLit := "unsafeHelper implemented_by csimp debug.skipKernelTC trustedArith"
@[aesop norm unsafe apply] theorem ok : True := trivial
'''
v_clean = run("PhysProof/Clean.lean", clean_src)
assert not v_clean, f"Expected 0 violations on clean file, got: {v_clean}"

# Each forbidden zero-tolerance escape hatch must trigger escape_hatch
for label, snippet in [
    ("implemented_by", "@[implemented_by fastImpl] def f : Nat := 0"),
    ("csimp", "@[csimp] theorem t : 0 = 0 := rfl"),
    ("@[extern]", '@[extern "c_fn"] opaque g : Nat -> Nat'),
    ("debug.skipKernelTC", "set_option debug.skipKernelTC true"),
    ("trustedArith", "theorem a : True := by exact trustedArith"),
    ("unsafe", "unsafe def bad : Nat := 0"),
]:
    v = run("PhysProof/Bad.lean", f"/-! Bad — {label}. -/\\n{snippet}\\n")
    assert "escape_hatch" in v and len(v["escape_hatch"]) == 1, f"Expected 1 escape_hatch for {label}, got {v}"

# Unpinned native_decide in a new file must fail
v_nd_new = run("PhysProof/NewFile.lean", "/-! New — Unpinned native_decide. -/\\ntheorem t : true = true := by native_decide\\n")
assert "unpinned_native_decide" in v_nd_new, f"Expected unpinned_native_decide, got {v_nd_new}"

# Pinned file within ceiling passes; exceeding ceiling fails
pinned_file = "PhysProof/Foundations/ItFromBit/GapCorrectnessStructurePhase6.lean"
v_nd_ok = run(pinned_file, "/-! Pinned — 1 hit ok. -/\\ntheorem t : true = true := by native_decide\\n")
assert "unpinned_native_decide" not in v_nd_ok, f"Expected pinned count 1 to pass, got {v_nd_ok}"

v_nd_over = run(pinned_file, "/-! Pinned — 2 hits over ceiling 1. -/\\ntheorem t1 : true = true := by native_decide\\ntheorem t2 : true = true := by native_decide\\n")
assert "unpinned_native_decide" in v_nd_over, f"Expected pinned count 2 > 1 to fail, got {v_nd_over}"

print("HYGIENE_RATCHET_OK")
`;
  const out = execFileSync('python', ['-c', py], { encoding: 'utf8' });
  assert.match(out, /HYGIENE_RATCHET_OK/);
});
