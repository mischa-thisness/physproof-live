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

test('Wave 1B anti-laundering: all 24 withdrawn/narrower-replaced axioms give 0.0 score rise on origin modules while new proof modules and historical proved retirements stay credited', () => {
  const res = runPy(`
import json, re, subprocess, tempfile
from pathlib import Path
import metadata_v2 as m2

expected_24 = sorted([
    "BDActionContinuumLimitHolds.placeholder",
    "BarrettCraneAmplitudeHolds.placeholder",
    "BitCountDeterminesDimensionHolds.placeholder",
    "BitsToGeometryHolds.placeholder",
    "BondIsBekenstein.placeholder",
    "BootstrapHolds.placeholder",
    "CdtPhaseStructureHolds.placeholder",
    "CdtSpectralDimensionReductionHolds.placeholder",
    "EntanglementIsGeometryHolds.placeholder",
    "GeometryToGravityHolds.placeholder",
    "GravityToMatterHolds.placeholder",
    "HartleHawkingNoBoundaryHolds.placeholder",
    "HolographicPrincipleHolds.placeholder",
    "ItFromBitHandlesContinuousSymmetriesHolds.placeholder",
    "KleitmanRothschildHolds.placeholder",
    "LawWithoutLawHolds.placeholder",
    "PregeometryThesisHolds.placeholder",
    "ReggeParallelsWilsonHolds.placeholder",
    "SpinfoamBoundaryHolds.placeholder",
    "SpontaneousDimensionalReductionHolds.placeholder",
    "UniverseBitCountBoundHolds.placeholder",
    "correspondence_falsifier_axiom_discharged_to_H2",
    "correspondence_falsifier_specified_to_H1",
    "typeCheck_sound",
])

origin_modules = [
    "PhysProof.Targets.PregeometryTarget",
    "PhysProof.Targets.HolographicEntropy",
    "PhysProof.Physics.QFT.Constructive.SymmetryRecovery",
    "PhysProof.Foundations.Pregeometry.BenincasaDowkerAction",
    "PhysProof.Foundations.Pregeometry.CausalDynamicalTriangulations",
    "PhysProof.Foundations.Pregeometry.DimensionalEmergence",
    "PhysProof.Foundations.Pregeometry.FaithfulEmbedding",
    "PhysProof.Foundations.Pregeometry.ReggeCalculus",
    "PhysProof.Foundations.Pregeometry.SpinfoamModel",
    "PhysProof.Foundations.Pregeometry.TensorNetwork",
    "PhysProof.Physics.Quantum.WheelerDeWitt",
    "PhysProof.Foundations.Metatheory.Soundness",
    "PhysProof.Foundations.Metatheory.SheafOfSorries",
]

new_proof_modules = [
    "PhysProof.Foundations.Pregeometry.KleitmanRothschild",
    "PhysProof.Foundations.Pregeometry.SpinfoamBoundary",
    "PhysProof.Foundations.Pregeometry.BarrettCrane10j",
    "PhysProof.Foundations.Pregeometry.BenincasaDowker2D",
    "PhysProof.Foundations.Metatheory.VerifiedTypeInference",
    "PhysProof.Foundations.Metatheory.SheafOfSorriesFalsifier",
]

with tempfile.TemporaryDirectory() as td:
    repo = Path(td)
    (repo / "PhysProof" / "Axioms").mkdir(parents=True)
    (repo / "PhysProof" / "Validation").mkdir(parents=True)

    frontier_21 = [x for x in expected_24 if x.endswith(".placeholder")]
    ret_frontier = ", ".join(f'"{x}"' for x in ["CasiniBoundHolds.placeholder"] + frontier_21)
    (repo / "PhysProof" / "Axioms" / "AxiomLists.lean").write_text(
        f'def retiredFrontierResearchItems : List String := [{ret_frontier}]\\n',
        encoding="utf-8",
    )
    rg_lines = ['assert_axiom_retired "PhysProof.HolographicEntropy.CasiniBoundHolds.placeholder"'] + [
        f'assert_axiom_retired "PhysProof.Retired.{x}"' for x in expected_24
    ]
    (repo / "PhysProof" / "Validation" / "RootGates.lean").write_text(
        "\\n".join(rg_lines) + "\\n",
        encoding="utf-8",
    )
    unproved = m2.collect_unproved_retired_placeholders(repo)

    origin_results = {}
    for mpath in origin_modules:
        _, hu, sk = m2.compute_purity_and_placeholder_flags(
            mpath=mpath,
            axioms_known=True,
            custom_axioms=[],
            prev_axioms=[],
            has_sorry=False,
            uses_nd=False,
            is_probe_degen_dom=False,
            unproved_retired_placeholders=unproved,
        )
        eta = m2.compute_epistemic_eta(
            has_toy_or_stmt=False,
            has_opaque_placeholder=False,
            has_unproved_retired_placeholder=hu,
            is_probe_degen_dom=False,
            has_custom_axioms=False,
            has_sorry=False,
        )
        origin_results[mpath] = {"hu": hu, "sk": sk, "eta": eta}

    new_results = {}
    for mpath in new_proof_modules:
        _, hu, sk = m2.compute_purity_and_placeholder_flags(
            mpath=mpath,
            axioms_known=True,
            custom_axioms=[],
            prev_axioms=[],
            has_sorry=False,
            uses_nd=False,
            is_probe_degen_dom=False,
            unproved_retired_placeholders=unproved,
        )
        eta = m2.compute_epistemic_eta(
            has_toy_or_stmt=False,
            has_opaque_placeholder=False,
            has_unproved_retired_placeholder=hu,
            is_probe_degen_dom=False,
            has_custom_axioms=False,
            has_sorry=False,
        )
        new_results[mpath] = {"hu": hu, "sk": sk, "eta": eta}

    # Optional live-git parity check when sibling PhysProof checkout has both commits
    git_diff_24 = None
    pp_dir = Path("..").resolve() / "PhysProof"
    if (pp_dir / ".git").exists():
        def has_ref(r):
            return subprocess.run(["git", "-C", str(pp_dir), "rev-parse", "--verify", "--quiet", r],
                                  capture_output=True).returncode == 0
        if has_ref("c187149c") and has_ref("b924176f"):
            def live_set(ref):
                al = subprocess.check_output(
                    ["git", "-C", str(pp_dir), "show", f"{ref}:PhysProof/Axioms/AxiomLists.lean"],
                    text=True,
                )
                def ls(name):
                    m = re.search(rf"def\\s+{re.escape(name)}\\s*:\\s*List String\\s*:=\\s*\\[(.*?)\\]", al, re.S)
                    return set(re.findall(r'"([^"]+)"', m.group(1))) if m else set()
                return (ls("mathlibDebtItems") - ls("retiredMathlibDebtItems")) | (
                    ls("frontierResearchItems") - ls("retiredFrontierResearchItems")
                ) | ls("unlistedLiveAxiomItems")
            git_diff_24 = sorted(live_set("c187149c") - live_set("b924176f"))

    print(json.dumps({
        "list_24": sorted(m2.WITHDRAWN_UNPROVED_PLACEHOLDERS),
        "expected_24": expected_24,
        "collected": sorted(unproved),
        "casini_flagged": "CasiniBoundHolds.placeholder" in unproved,
        "origin_results": origin_results,
        "new_results": new_results,
        "git_diff_24": git_diff_24,
    }))
`);
  assert.deepEqual(res.list_24, res.expected_24);
  assert.deepEqual(res.collected, res.expected_24);
  assert.equal(res.casini_flagged, false);
  if (res.git_diff_24 !== null) {
    assert.deepEqual(res.list_24, res.git_diff_24);
  }
  for (const [mpath, r] of Object.entries(res.origin_results)) {
    assert.equal(r.hu, true, `${mpath} must remain flagged as unproved-withdrawn`);
    assert.equal(r.sk, 0.0, `${mpath} sk_pure must stay 0.0`);
    assert.equal(r.eta, 0.2, `${mpath} eta must stay 0.20`);
  }
  for (const [mpath, r] of Object.entries(res.new_results)) {
    assert.equal(r.hu, false, `new module ${mpath} must NOT be penalized for withdrawn placeholder`);
    assert.equal(r.sk, 10.0, `new module ${mpath} sk_pure must get full credit`);
    assert.equal(r.eta, 1.0, `new module ${mpath} eta must get full credit`);
  }
});
