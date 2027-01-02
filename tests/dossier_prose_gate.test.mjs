import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { runPy } from './helpers/run_py.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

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

test('try_it, history, outside_review, novelty_checked and further_reading are validated', () => {
  const out = runPy(`
import copy, glob, json, verify_dossiers as vd
base = json.load(open("dossiers/Physics/Gravity/PhotonSphere.json", encoding="utf-8"))
good = copy.deepcopy(base)
good["pedagogy"]["try_it"] = "Put r = 3M into V_eff and compare the value at r = 2.9M."
good["history"] = "Schwarzschild found the metric in 1916."
good["outside_review"] = "No outside review of this proof is recorded."
good["novelty_checked"] = {"date": "2026-12-25", "searched": "Mathlib master", "found": "No matching theorem."}
good["further_reading"] = [{"citation": "Synge 1966, The escape of photons", "id": "doi:10.1093/mnras/131.3.463"}]
def errs(**kw):
    d = copy.deepcopy(good)
    for k, v in kw.items():
        d[k] = v
    return vd.validate_dossier_schema(d, "t")
bad_try = copy.deepcopy(good); bad_try["pedagogy"]["try_it"] = "Short."
bad_key = copy.deepcopy(good); bad_key["pedagogy"]["extra"] = "Not a known pedagogy field."
print(json.dumps({
    "base": vd.validate_dossier_schema(base, "t"),
    "good": errs(),
    "try_it": len(vd.validate_dossier_schema(bad_try, "t")),
    "ped_key": len(vd.validate_dossier_schema(bad_key, "t")),
    "history": len(errs(history="x")),
    "date": len(errs(novelty_checked={"date": "yesterday", "searched": "Mathlib", "found": "Nothing."})),
    "reading_url": len(errs(further_reading=[{"citation": "Some paper 1999", "id": "https://example.org"}])),
    "reading_empty": len(errs(further_reading=[])),
}))
`);
  assert.deepEqual(out.base, []);
  assert.deepEqual(out.good, []);
  for (const k of ['try_it', 'ped_key', 'history', 'date', 'reading_url', 'reading_empty']) {
    assert.ok(out[k] > 0, `${k} must be rejected`);
  }
});

test('the compact form keeps try_it and never invents novelty answers', () => {
  const out = runPy(`
import json, metadata_v2 as mv2
doc = json.load(open("dossiers/Physics/Gravity/PhotonSphere.json", encoding="utf-8"))
doc["coverage_tier"] = "standard"
doc["pedagogy"]["try_it"] = "Put r = 3M into V_eff and compare the value at r = 2.9M."
doc["further_reading"] = [{"citation": "Synge 1966, The escape of photons", "id": "doi:10.1093/mnras/131.3.463"}]
wire = mv2.wire_compact_dossier(doc)
back = mv2.hydrate_wire_dossier(wire, doc["module"])
print(json.dumps({
    "wire_ped": len(wire["pedagogy"]),
    "try_it": back["pedagogy"].get("try_it"),
    "reading": back.get("further_reading"),
    "parity": sorted({v for k, v in back["literature"]["ecosystem_parity"].items() if k != "novelty_class"}),
}))
`);
  assert.equal(out.wire_ped, 5);
  assert.match(out.try_it, /r = 2\.9M/);
  assert.equal(out.reading.length, 1);
  assert.deepEqual(out.parity, ['Not recorded in the compact form.']);
  const ui = readFileSync(path.join(ROOT, 'public', 'dossier_ui.js'), 'utf8');
  assert.ok(!ui.includes('Absent from Physlib'), 'the page must not claim a search that was not recorded');
});

test('the compact form keeps the laboratory comparisons and names the right source', () => {
  const out = runPy(`
import json, metadata_v2 as mv2
doc = json.load(open("dossiers/Physics/Quantum/MerminGHZ.json", encoding="utf-8"))
wire = mv2.wire_compact_dossier(doc)
back = mv2.hydrate_wire_dossier(wire, doc["module"])
later = json.load(open("dossiers/Physics/Quantum/PBRTheorem.json", encoding="utf-8"))
later["coverage_tier"] = "standard"
later_back = mv2.hydrate_wire_dossier(mv2.wire_compact_dossier(later), later["module"])
print(json.dumps({
    "tier": doc["coverage_tier"],
    "full": doc["empirical"]["benchmarks"], "back": back["empirical"]["benchmarks"],
    "source": doc["literature"]["lineage"]["direct_formalized_source"],
    "back_source": back["literature"]["lineage"]["direct_formalized_source"],
    "later": later["literature"]["lineage"]["modern_refinements"],
    "back_later": later_back["literature"]["lineage"]["modern_refinements"],
}))
`);
  assert.equal(out.tier, 'standard');
  assert.ok(out.full.length > 1);
  assert.equal(out.back.length, out.full.length);
  for (const [i, b] of out.full.entries()) {
    for (const key of ['experiment', 'method_apparatus', 'measured_value', 'agreement_sigma', 'year', 'bib_key', 'citation_key']) {
      assert.equal(out.back[i][key], b[key], key);
    }
    assert.equal(out.back[i].error_budget.stat_1sigma, b.error_budget.stat_1sigma);
  }
  assert.deepEqual(out.back_source, out.source);
  assert.ok(out.later.length > 0);
  assert.deepEqual(out.back_later, out.later);
});

test('deep pages keep their plain words and dropped assumptions in the compact form', () => {
  const out = runPy(`
import glob, json, metadata_v2 as mv2
n = rows = 0
bad = []
texts = []
for f in sorted(glob.glob("dossiers/**/*.json", recursive=True)):
    doc = json.load(open(f, encoding="utf-8"))
    if not isinstance(doc, dict) or not doc.get("module"):
        continue
    wire = mv2.wire_compact_dossier(doc)
    back = mv2.hydrate_wire_dossier(wire, doc["module"])
    if back["summary"] != doc["summary"] or not isinstance(wire["summary"], list):
        texts.append(doc["module"])
    if doc.get("coverage_tier") != "deep":
        continue
    n += 1
    rows += isinstance(wire.get("pedagogy"), list)
    if back.get("pedagogy") != doc.get("pedagogy") or back.get("counterfactuals") != (doc.get("counterfactuals") or []):
        bad.append(doc["module"])
odd = {"hypothesis_label": "a", "formal_binder": "b", "what_breaks_if_dropped": "c", "note": "must stay"}
more = {"plain_thesis": "a", "formal_envelope": "b", "proof_engine": "c", "note": "must stay"}
print(json.dumps({"n": n, "rows": rows, "bad": bad, "texts": texts, "more": mv2._wire_summary(more) == more, "odd": mv2._wire_counterfactual(odd, "M"), "far": mv2._wire_counterfactual(
    {"hypothesis_label": "a", "formal_binder": "b", "what_breaks_if_dropped": "c", "witness_kind": "k", "kernel_witness_decl": "d", "witness_module": "Other"}, "M")}))
`);
  assert.ok(out.n > 400);
  assert.ok(out.rows > 0);
  assert.deepEqual(out.bad, []);
  assert.deepEqual(out.texts, [], 'the three texts of every summary come back as they were');
  assert.equal(out.more, true, 'a summary with a field more keeps its names');
  assert.equal(out.odd, null, 'a row must not drop a field it has no place for');
  assert.deepEqual(out.far, ['a', 'b', 'c', 'k', 'd', 'Other']);
});
