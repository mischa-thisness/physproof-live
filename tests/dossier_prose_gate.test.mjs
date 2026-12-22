import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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

test('Gate 24 rejects truncated sentences and dangling words/bigrams', () => {
  const out = runPy(`
import json, verify_dossiers as vd
cases = {
    "no_punct": vd._check_sentence_complete("In the Schwarzschild metric the photon sphere sits at r = 3M"),
    "end_the": vd._check_sentence_complete("The operator acts on the."),
    "end_than": vd._check_sentence_complete("This bound is sharper than."),
    "end_whereas_the": vd._check_sentence_complete("Papers use smooth forms whereas the."),
    "end_at_distant": vd._check_sentence_complete("Null rays deflect at distant."),
    "end_in_addition": vd._check_sentence_complete("Textbooks check vanishing derivative at r = 3M; in addition."),
    "end_if_and_only": vd._check_sentence_complete("An element centralizes the torus if and only."),
    "end_formalized": vd._check_sentence_complete("Centrifugal barrier repulsion Formalized."),
    "end_prep_inside": vd._check_sentence_complete("Embeds Spin(16) maximal subalgebras inside."),
    "end_verb_induces": vd._check_sentence_complete("Embedding a subalgebra rescales invariant forms and induces."),
    "end_det_adj": vd._check_sentence_complete("Splits Cantor integers into an explicit."),
    "odd_norm_bars": vd._check_sentence_complete("Bounds positivity from inner-product norms ||sum c_i."),
    "ok_complete": vd._check_sentence_complete("The 1D Schwarzschild null effective potential V_eff(r) = (1 - 2M/r)/r^2 peaks globally at r = 3M."),
    "ok_backtick": vd._check_sentence_complete("The Lean proof discharges positivity explicitly via \`schwarzschildLapse_pos\`."),
    "ok_predicate_adj": vd._check_sentence_complete("The Killing form is strictly positive and finite."),
    "ok_in_general": vd._check_sentence_complete("This equivalence fails in general."),
}
print(json.dumps({k: v is None for k, v in cases.items()}))
`);
  assert.equal(out.no_punct, false);
  assert.equal(out.end_the, false);
  assert.equal(out.end_than, false);
  assert.equal(out.end_whereas_the, false);
  assert.equal(out.end_at_distant, false);
  assert.equal(out.end_in_addition, false);
  assert.equal(out.end_if_and_only, false);
  assert.equal(out.end_formalized, false);
  assert.equal(out.end_prep_inside, false);
  assert.equal(out.end_verb_induces, false);
  assert.equal(out.end_det_adj, false);
  assert.equal(out.odd_norm_bars, false);
  assert.equal(out.ok_complete, true);
  assert.equal(out.ok_backtick, true);
  assert.equal(out.ok_predicate_adj, true);
  assert.equal(out.ok_in_general, true);
});

test('Gate 24 enforces module specificity, anti-boilerplate regex, and sorryAx truthfulness', () => {
  const out = runPy(`
import json, verify_dossiers as vd
doc = {
    "module": "PhysProof.Physics.Gravity.PhotonSphere",
    "summary": {"plain_thesis": "Schwarzschild photon sphere maximum at r = 3M.", "formal_envelope": "Proves photonSphere_max."},
    "pedagogy": {"key_equation_ascii": "V_eff(r) = (1 - 2M/r)/r^2"},
    "ai_rlvr": {"headline_decl": "photonSphere_max"},
}
anchors = vd._module_anchor_tokens(doc["module"], doc, {"PhysProof.photonSphere_max", "PhysProof.schwarzschildLapse"})
print(json.dumps({
    "generic_fails": vd._passage_has_module_anchor("All hypotheses remain explicit in the Lean 4 statement.", anchors, {"PhysProof.photonSphere_max"}),
    "specific_passes": vd._passage_has_module_anchor("The Schwarzschild null potential peaks at r = 3M.", anchors, {"PhysProof.photonSphere_max"}),
    "boiler_old": bool(vd._G22_BOILER_RE.search("Formalized and typechecked directly inside the Lean 4 kernel.")),
    "boiler_wip": bool(vd._G22_BOILER_RE.search("all hypotheses remain explicit in the Lean 4 statement.")),
    "sorry_false_claim": bool(vd._G24_SORRY_FALSE_CLAIM_RE.search("Proved sorry-free inside the Lean 4 kernel.")),
    "sorry_honest": bool(vd._G24_SORRY_FALSE_CLAIM_RE.search("Retains a permanent research-frontier sorry on the spectral gap conjecture.")),
}))
`);
  assert.equal(out.generic_fails, false);
  assert.equal(out.specific_passes, true);
  assert.equal(out.boiler_old, true);
  assert.equal(out.boiler_wip, true);
  assert.equal(out.sorry_false_claim, true);
  assert.equal(out.sorry_honest, false);
});
