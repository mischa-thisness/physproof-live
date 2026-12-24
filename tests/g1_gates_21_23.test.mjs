import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

function runPy(code) {
  const res = spawnSync('python3', ['-c', code], {
    cwd: ROOT,
    encoding: 'utf8',
    env: { ...process.env, PYTHONPATH: path.join(ROOT, 'scripts') },
  });
  assert.equal(res.status, 0, `Python failed:\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`);
  return JSON.parse(res.stdout.trim());
}

test('G1 AST hash detects post-lambda (=>) and >24-line signature mutations', () => {
  const out = runPy(`
import json, metadata_v2 as mv2
src1 = """
theorem continuous_lie : Continuous (fun p : Space × Space => ⁅p.1, p.2⁆) := by
  exact cont_bracket
"""
src2 = """
theorem continuous_lie : Continuous (fun p : Space × Space => 0) := by
  exact continuous_const
"""
long1 = "theorem long_sig\\n" + "".join(f"  (h{i} : P{i})\\n" for i in range(30)) + "  : Q_good := by\\n  trivial\\n"
long2 = "theorem long_sig\\n" + "".join(f"  (h{i} : P{i})\\n" for i in range(30)) + "  : Q_bad := by\\n  trivial\\n"
print(json.dumps({
    "h1": mv2.compute_lean_decl_sig_sha256(src1, "Test"),
    "h2": mv2.compute_lean_decl_sig_sha256(src2, "Test"),
    "lh1": mv2.compute_lean_decl_sig_sha256(long1, "Test"),
    "lh2": mv2.compute_lean_decl_sig_sha256(long2, "Test"),
    "sig1": mv2.extract_lean_decl_sigs_from_source(src1, "Test")[0][2],
    "lsig1": mv2.extract_lean_decl_sigs_from_source(long1, "Test")[0][2],
}))
`);
  assert.notEqual(out.h1, out.h2, 'post-=> lambda conclusion mutation must change AST hash');
  assert.notEqual(out.lh1, out.lh2, '>24-line signature conclusion mutation must change AST hash');
  assert.ok(out.sig1.includes('=> ⁅p.1, p.2⁆'), `expected full lambda body in sig: ${out.sig1}`);
  assert.ok(out.lsig1.includes('Q_good'), `expected Q_good in >24-line sig: ${out.lsig1}`);
});

test('names from the source parser join the stored Lean list only after the declarations changed', () => {
  const out = runPy(`
import json, metadata_v2 as mv2
src = """
namespace Demo
noncomputable section
def a : Nat := 1
end
def b : Nat := 2
end Demo
"""
lean = ["Demo.a", "Demo.a.match_1", "Demo.b"]
parsed = [row[0] for row in mv2.extract_lean_decl_sigs_from_source(src, "Demo")]
print(json.dumps({
    "parsed": parsed,
    "unchanged": mv2.merge_decl_names(lean, parsed, unchanged=True),
    "changed": mv2.merge_decl_names(lean, parsed, unchanged=False),
    "new_module": mv2.merge_decl_names([], parsed, unchanged=True),
}))
`);
  assert.deepEqual(out.parsed, ['Demo.a', 'b'], 'the parser drops the namespace after `noncomputable section`');
  assert.deepEqual(out.unchanged, ['Demo.a', 'Demo.a.match_1', 'Demo.b'], 'a current Lean list stays as it is');
  assert.deepEqual(out.changed, ['Demo.a', 'Demo.a.match_1', 'Demo.b', 'b']);
  assert.deepEqual(out.new_module, ['Demo.a', 'b']);
});

test('an empty axiom list is a measurement, and a missing one is not', () => {
  const out = runPy(`
import json, metadata_v2 as mv2
std = ["propext", "Classical.choice", "Quot.sound"]
print(json.dumps({
    "measured": mv2.measured_axioms({"axioms": std, "axiomMask": 7}, {}, has_decls=True),
    "measured_none": mv2.measured_axioms({"axioms": [], "axiomMask": 0}, {"axioms": ["propext"], "axiom_mask": 1}, has_decls=True),
    "stored": mv2.measured_axioms({}, {"axioms": ["propext"], "axiom_mask": 1}, has_decls=True),
    "never": mv2.measured_axioms({}, {}, has_decls=True),
    "stays_never": mv2.measured_axioms({"axioms": None, "axiomMask": None}, {"axioms": None, "axiom_mask": None}, has_decls=True),
    "no_declarations": mv2.measured_axioms({}, {}, has_decls=False),
}))
`);
  assert.deepEqual(out.measured, [['Classical.choice', 'Quot.sound', 'propext'], 7]);
  assert.deepEqual(out.measured_none, [[], 0], 'an older list must not replace a measured empty one');
  assert.deepEqual(out.stored, [['propext'], 1]);
  assert.deepEqual(out.never, [null, null], 'the page says "axioms not on file" for null and "0 axioms" for []');
  assert.deepEqual(out.stays_never, [null, null]);
  assert.deepEqual(out.no_declarations, [[], 0]);
});

test('G1 Gate 22 catches {}, {), trailing ..., chopped operators, and dangling eq while allowing [0, 1)', () => {
  const out = runPy(`
import json, verify_dossiers as vd
print(json.dumps({
    "bal_ok_interval": vd._delimiters_balanced("s in [0, 1) and r in (R, 2R]"),
    "bal_bad_brace": vd._delimiters_balanced("holds on {Re(s) > 0."),
    "bal_bad_mix": vd._delimiters_balanced("H = {)"),
    "chop_ge": vd._has_chopped_op_prose("orbit cardinality >=."),
    "chop_eq": vd._has_chopped_op_prose("actual_cartan_matrix =."),
    "chop_lt": vd._has_chopped_op_prose("(||T - I|| <)."),
    "chop_iso": vd._has_chopped_op_prose("constructive A_3 ~=."),
    "chop_pp": vd._has_chopped_op_prose("and natBits b ++."),
    "chop_pm": vd._has_chopped_op_prose("entries and +/."),
    "chop_brace": vd._has_chopped_op_prose("H = {)"),
    "chop_clean": vd._has_chopped_op_prose("Exact finite-dimensional real matrix algebra theorem."),
    "eq_dang_eq": vd._has_dangling_eq("E_box(n) ="),
    "eq_dang_le": vd._has_dangling_eq("||U - I|| <="),
    "eq_dang_bar": vd._has_dangling_eq(",  ||"),
    "eq_ok_norm": vd._has_dangling_eq("‖integralBoundedB E f x‖ ≤ C * ‖x‖"),
    "eq_ok_inner": vd._has_dangling_eq("<f, T(tau) f>_OS <= ||f||_OS * ||T(2*tau) f||_OS"),
}))
`);
  assert.equal(out.bal_ok_interval, true);
  assert.equal(out.bal_bad_brace, false);
  assert.equal(out.bal_bad_mix, false);
  assert.equal(out.chop_ge, true);
  assert.equal(out.chop_eq, true);
  assert.equal(out.chop_lt, true);
  assert.equal(out.chop_iso, true);
  assert.equal(out.chop_pp, true);
  assert.equal(out.chop_pm, true);
  assert.equal(out.chop_brace, true);
  assert.equal(out.chop_clean, false);
  assert.equal(out.eq_dang_eq, true);
  assert.equal(out.eq_dang_le, true);
  assert.equal(out.eq_dang_bar, true);
  assert.equal(out.eq_ok_norm, false);
  assert.equal(out.eq_ok_inner, false);
});

test('G1 grad-frontier.json exposes internally consistent purity counts', () => {
  const gf = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'grad-frontier.json'), 'utf8'));
  assert.ok(Number.isInteger(gf.summary.total_modules) && gf.summary.total_modules > 1700);
  assert.ok(Number.isInteger(gf.summary.zero_external) && gf.summary.zero_external > 0);
  assert.equal(gf.summary.zero_mathlib, gf.summary.zero_external);
  assert.ok(gf.summary.zero_external_excl_meta >= gf.summary.zero_external);
});
