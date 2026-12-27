import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function runPy(code) {
  const out = execFileSync('python3', ['-c', code], {
    cwd: ROOT,
    encoding: 'utf-8',
    env: { ...process.env, PYTHONPATH: path.join(ROOT, 'scripts') },
  });
  return JSON.parse(out.trim());
}

test('Wave 1B anti-laundering: deleting 6 PregeometryTarget placeholders without proof gives 0.0 rise in sk_pure, eta, gut_score, and proved retired_axioms', () => {
  const res = runPy(`
import json, tempfile
from pathlib import Path
import metadata_v2 as m2

with tempfile.TemporaryDirectory() as td:
    repo = Path(td)
    (repo / "PhysProof" / "Axioms").mkdir(parents=True)
    (repo / "PhysProof" / "Validation").mkdir(parents=True)

    six = [
        "PregeometryThesisHolds.placeholder",
        "BitsToGeometryHolds.placeholder",
        "GeometryToGravityHolds.placeholder",
        "GravityToMatterHolds.placeholder",
        "BootstrapHolds.placeholder",
        "UniverseBitCountBoundHolds.placeholder",
    ]

    # Before deletion: none of the 6 are in retiredFrontierResearchItems; module still carries them in axioms
    (repo / "PhysProof" / "Axioms" / "AxiomLists.lean").write_text(
        'def retiredFrontierResearchItems : List String := ["CasiniBoundHolds.placeholder"]\\n',
        encoding="utf-8",
    )
    (repo / "PhysProof" / "Validation" / "RootGates.lean").write_text(
        'assert_axiom_retired "PhysProof.HolographicEntropy.CasiniBoundHolds.placeholder"\\n',
        encoding="utf-8",
    )

    unproved_before = m2.collect_unproved_retired_placeholders(repo)
    ho_b, hu_b, sk_b = m2.compute_purity_and_placeholder_flags(
        mpath="PhysProof.Targets.PregeometryTarget",
        axioms_known=True,
        custom_axioms=[f"PhysProof.PregeometryTarget.{s}" for s in six],
        prev_axioms=[f"PhysProof.PregeometryTarget.{s}" for s in six],
        has_sorry=False,
        uses_nd=False,
        is_probe_degen_dom=False,
        unproved_retired_placeholders=unproved_before,
    )
    eta_b = m2.compute_epistemic_eta(
        has_toy_or_stmt=False,
        has_opaque_placeholder=ho_b,
        has_unproved_retired_placeholder=hu_b,
        is_probe_degen_dom=False,
        has_custom_axioms=True,
        has_sorry=False,
    )
    score_b = round(min(20.0 if eta_b <= 0.20 else 100.0, eta_b * (sk_b + 34.5)), 1)

    # After Wave 2A unproved deletion (41 -> 35): 6 moved to retiredFrontierResearchItems, 0 added to assert_axiom_retired
    ret_list = ", ".join(f'"{x}"' for x in ["CasiniBoundHolds.placeholder"] + six)
    (repo / "PhysProof" / "Axioms" / "AxiomLists.lean").write_text(
        f'def retiredFrontierResearchItems : List String := [{ret_list}]\\n',
        encoding="utf-8",
    )
    unproved_after = m2.collect_unproved_retired_placeholders(repo)
    ho_a, hu_a, sk_a = m2.compute_purity_and_placeholder_flags(
        mpath="PhysProof.Targets.PregeometryTarget",
        axioms_known=True,
        custom_axioms=[],
        prev_axioms=[],
        has_sorry=False,
        uses_nd=False,
        is_probe_degen_dom=False,
        unproved_retired_placeholders=unproved_after,
    )
    eta_a = m2.compute_epistemic_eta(
        has_toy_or_stmt=False,
        has_opaque_placeholder=ho_a,
        has_unproved_retired_placeholder=hu_a,
        is_probe_degen_dom=False,
        has_custom_axioms=False,
        has_sorry=False,
    )
    score_a = round(min(20.0 if eta_a <= 0.20 else 100.0, eta_a * (sk_a + 34.5)), 1)

    # Positive control: when CasiniBoundHolds.placeholder IS proved (in assert_axiom_retired),
    # it is NOT flagged as an unproved deletion
    casini_unproved = "CasiniBoundHolds.placeholder" in unproved_after

    print(json.dumps({
        "unproved_before": len(unproved_before),
        "unproved_after": len(unproved_after),
        "sk_before": sk_b,
        "sk_after": sk_a,
        "eta_before": eta_b,
        "eta_after": eta_a,
        "score_before": score_b,
        "score_after": score_a,
        "has_unproved_flag_after": hu_a,
        "casini_flagged_unproved": casini_unproved,
    }))
`);

  assert.equal(res.unproved_before, 0);
  assert.equal(res.unproved_after, 6);
  assert.equal(res.has_unproved_flag_after, true);
  assert.equal(res.casini_flagged_unproved, false);
  assert.equal(res.sk_before, 0.0);
  assert.equal(res.sk_after, 0.0);
  assert.equal(res.eta_before, 0.2);
  assert.equal(res.eta_after, 0.2);
  assert.equal(res.score_after, res.score_before);
});

test('Wave 1B anti-laundering: withdrawn placeholders locked with assert_axiom_retired still give 0.0 score rise while proved retirements stay credited', () => {
  const res = runPy(`
import json, tempfile
from pathlib import Path
import metadata_v2 as m2

with tempfile.TemporaryDirectory() as td:
    repo = Path(td)
    (repo / "PhysProof" / "Axioms").mkdir(parents=True)
    (repo / "PhysProof" / "Validation").mkdir(parents=True)

    # Simulate claude/proofs-stack: withdrawn placeholders ARE in both retiredFrontierResearchItems
    # AND assert_axiom_retired, alongside genuinely proved retirements like KleitmanRothschildHolds.
    (repo / "PhysProof" / "Axioms" / "AxiomLists.lean").write_text(
        'def retiredFrontierResearchItems : List String := ['
        '"CasiniBoundHolds.placeholder", '
        '"KleitmanRothschildHolds.placeholder", '
        '"PregeometryThesisHolds.placeholder", '
        '"HolographicPrincipleHolds.placeholder", '
        '"LawWithoutLawHolds.placeholder"]\\n',
        encoding="utf-8",
    )
    (repo / "PhysProof" / "Validation" / "RootGates.lean").write_text(
        'assert_axiom_retired "PhysProof.HolographicEntropy.CasiniBoundHolds.placeholder"\\n'
        'assert_axiom_retired "PhysProof.Pregeometry.KleitmanRothschildHolds.placeholder"\\n'
        'assert_axiom_retired "PhysProof.PregeometryTarget.PregeometryThesisHolds.placeholder"\\n'
        'assert_axiom_retired "PhysProof.HolographicEntropy.HolographicPrincipleHolds.placeholder"\\n'
        'assert_axiom_retired "PhysProof.Pregeometry.LawWithoutLawHolds.placeholder"\\n',
        encoding="utf-8",
    )
    unproved = m2.collect_unproved_retired_placeholders(repo)
    _, hu_pg, sk_pg = m2.compute_purity_and_placeholder_flags(
        mpath="PhysProof.Targets.PregeometryTarget",
        axioms_known=True,
        custom_axioms=[],
        prev_axioms=[],
        has_sorry=False,
        uses_nd=False,
        is_probe_degen_dom=False,
        unproved_retired_placeholders=unproved,
    )
    _, hu_he, sk_he = m2.compute_purity_and_placeholder_flags(
        mpath="PhysProof.Targets.HolographicEntropy",
        axioms_known=True,
        custom_axioms=[],
        prev_axioms=[],
        has_sorry=False,
        uses_nd=False,
        is_probe_degen_dom=False,
        unproved_retired_placeholders=unproved,
    )
    _, hu_kr, sk_kr = m2.compute_purity_and_placeholder_flags(
        mpath="PhysProof.Foundations.Pregeometry.KleitmanRothschild",
        axioms_known=True,
        custom_axioms=[],
        prev_axioms=[],
        has_sorry=False,
        uses_nd=False,
        is_probe_degen_dom=False,
        unproved_retired_placeholders=unproved,
    )
    print(json.dumps({
        "unproved": sorted(unproved),
        "hu_pg": hu_pg, "sk_pg": sk_pg,
        "hu_he": hu_he, "sk_he": sk_he,
        "hu_kr": hu_kr, "sk_kr": sk_kr,
    }))
`);
  assert.deepEqual(res.unproved, [
    'HolographicPrincipleHolds.placeholder',
    'LawWithoutLawHolds.placeholder',
    'PregeometryThesisHolds.placeholder',
  ]);
  assert.equal(res.hu_pg, true);
  assert.equal(res.sk_pg, 0.0);
  assert.equal(res.hu_he, true);
  assert.equal(res.sk_he, 0.0);
  assert.equal(res.hu_kr, false);
  assert.equal(res.sk_kr, 10.0);
});
