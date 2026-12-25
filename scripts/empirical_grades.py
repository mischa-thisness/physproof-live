"""The evidence grades that are set by hand, and the links that count as no evidence.

  E4    outcome counts printed in the publication go into the kernel, and the
        statistic is computed there.
  E3.5  the data was tallied, reduced or fitted outside the kernel, and the kernel
        checks the result.
  E3    the kernel compares a theorem with a published measured value and its error.
  E0    no measurement, or one that has nothing to do with the theorem, or a number
        that comes from theory.

If in doubt, use the lower grade. A module earns E4 or E3.5 only by being named here.
Its folder, its name or an import never raises a grade.

`metadata_v2.py`, `chronicle_build.py` and `verify_dossiers.py` all read this file, so
the pages, the progress log and the checks cannot disagree.
"""
from __future__ import annotations

from typing import Any

_RAW = "PhysProof.Validation.RawData."

E4_MODULES: frozenset[str] = frozenset({
    _RAW + "MicroKernel",
    _RAW + "BellBridge",
    "PhysProof.Physics.Quantum.BellTheorem",
})

E35_MODULES: frozenset[str] = frozenset({
    _RAW + "NistBell2015Cert",
    _RAW + "CmsDimuonBMinusLCert",
    _RAW + "CosmologyLDLCert",
    _RAW + "LvkKerrAreaCert",
    _RAW + "QpuShotCert",
})

# Certificates that compare printed values and errors. The extractor looks for links
# from a theory module to a measurement, and these hold both sides themselves, so it
# finds none. Each page must list its published values as benchmarks instead.
E3_CERTIFICATES: frozenset[str] = frozenset({
    _RAW + "StorzSuperconductingBellCert",
    _RAW + "LandauerRawTrajectoryCert",
    _RAW + "LandauerRawBridge",
    _RAW + "AlphaRecoilTabletopCert",
    _RAW + "NeutrinoOscillationPoissonCert",
})

# Certificates from the list above whose papers are not in citation_lock.json yet.
# Remove an entry as soon as its papers are locked.
E3_AWAITING_CITATION_LOCK: dict[str, str] = {
    _RAW + "NeutrinoOscillationPoissonCert":
        "The KamLAND, Daya Bay and T2K papers are not in PhysProof's citation_lock.json.",
}

# Entries typed as measurements whose value comes from theory or is assumed.
THEORY_VALUES: dict[str, str] = {
    "PhysProof.mandelstam_tamm_saturation_coefficient": "pi/2, from the 1945 theory paper",
    "PhysProof.margolus_levitin_saturation_coefficient": "pi/2, from the 1998 theory paper",
    "PhysProof.lloyd_computation_ceiling_coefficient": "2/pi, from the 2000 theory paper",
    "PhysProof.lloyd_2000_ultimate_ceiling_ops_per_second": "derived in the 2000 theory paper",
    "PhysProof.lqg_min_nonzero_spin_label": "a label of the theory",
    "PhysProof.lqg_spin_half_casimir": "j(j+1) for j = 1/2",
    "PhysProof.lqg_barbero_immirzi_parameter": "fixed by counting black-hole states in the theory",
    "PhysProof.immirzi_meissner_2004": "fixed by counting black-hole states in the theory",
    "PhysProof.immirzi_dreyer_2003": "fixed by a calculation, since replaced",
    "PhysProof.awareness_A2_temperature": "an assumed room temperature, from this project's own paper",
    "PhysProof.szilard_theoretical_ceiling": "ln 2, from theory",
    "PhysProof.buzek_hillery_universal_1to2_ceiling": "5/6, from theory",
    "PhysProof.sdc_linear_optics_classical_bound": "log2(3), from theory",
    "PhysProof.kerr_shadow_radius_coefficient": "sqrt(27), from theory",
    "PhysProof.laughlin_1983_fqhe_fractional_charge_third": "1/3, from the 1983 theory paper",
    "PhysProof.lqc_critical_density_ratio": "computed in loop quantum cosmology",
    "PhysProof.heisenberg_to_sql_ratio_n3": "1/sqrt(3), from theory",
    "PhysProof.heisenberg_to_sql_ratio_n4": "1/2, from theory",
    "PhysProof.mm_ratio_dim2": "computed for causal sets",
    "PhysProof.mm_ratio_dim4": "computed for causal sets, and wrong: the formula gives 1/20",
    "PhysProof.mm_ratio_dim5": "computed for causal sets, and wrong: the formula gives about 0.0213",
    "PhysProof.mm_ratio_dim6": "computed for causal sets, and wrong: the formula gives 1/112",
    "PhysProof.mm_ratio_dim7": "computed for causal sets, and wrong: the formula gives about 0.0037",
    "PhysProof.mm_dim_inferred_from_ratio": "computed for causal sets",
    "PhysProof.bbn_deuterium_predicted_yeh2021": "a prediction, not an observation",
    "PhysProof.de_sitter_temperature_log10_eV": "computed from theory",
    "PhysProof.duda_2013_rans_overhead": "a theoretical range for a code, not a measurement",
    "PhysProof.biosphere_neuronal_rate_measurement": "an order-of-magnitude estimate",
    **dict.fromkeys((
        "PhysProof.bd_2d_chain_action",
        "PhysProof.bd_2d_coeff_c0",
        "PhysProof.bd_2d_coeff_c1",
        "PhysProof.bd_2d_coeff_c2",
        "PhysProof.grover_3qubit_iterations",
        "PhysProof.hbt_coherent_g2_zero",
        "PhysProof.hbt_thermal_g2_zero",
        "PhysProof.hom_classical_ceiling",
        "PhysProof.holevo_qubit_bound",
        "PhysProof.lqc_area_gap_over_planck_squared",
        "PhysProof.lqc_bounce_identity",
        "PhysProof.mermin_ghz_lhv_ceiling",
        "PhysProof.mermin_ghz_qm_ideal",
        "PhysProof.page_wootters_qm_ceiling",
        "PhysProof.sdc_quantum_theoretical_maximum",
        "PhysProof.schwarzschild_bousso_saturation_ratio",
        "PhysProof.su3_gauge_dimension",
    ), "a closed formula of the theory"),
    **dict.fromkeys((
        "PhysProof.awareness_A1_witness_length",
        "PhysProof.awareness_A3_classifier_buckets",
        "PhysProof.awareness_A4_error_budget",
    ), "chosen by this project"),
    **dict.fromkeys((
        "PhysProof.josephson_constant_KJ_2019",
        "PhysProof.josephson_si_2019",
        "PhysProof.qhe_resistance",
        "PhysProof.von_klitzing_constant_RK_2019",
    ), "a definition of a unit"),
    **dict.fromkeys((
        "PhysProof.bmv_accumulated_entangling_phase",
        "PhysProof.bmv_required_coherence_time",
        "PhysProof.bmv_superposition_separation",
        "PhysProof.bmv_test_mass",
    ), "a proposed experiment that nobody has done"),
    **dict.fromkeys((
        "PhysProof.apple_m4_max_2025_ops_per_second",
        "PhysProof.commodity_laptop_2003_ops_per_second",
        "PhysProof.cosmic_horizon_bousso_bound_log10",
        "PhysProof.de_sitter_entropy_log10",
        "PhysProof.glueball_0pp",
        "PhysProof.lamb_shift_qed_prediction",
        "PhysProof.observable_universe_entropy_log10",
        "PhysProof.shannon_hartley_v92",
        "PhysProof.shapiro_step_10ghz",
        "PhysProof.smbh_entropy_dominance_fraction",
        "PhysProof.string_tension",
        "PhysProof.universe_entropy_egan_lineweaver_log10",
    ), "a prediction, a simulation or an estimate"),
}

# Entries whose value or source does not hold.
MISQUOTED_VALUES: dict[str, str] = {
    "PhysProof.giustina_chsh": "the paper gives no CHSH value; it reports J = 7.27e-6",
    "PhysProof.giustina2015": "the paper gives no CHSH value; it reports J = 7.27e-6",
    "PhysProof.shalm_chsh": "the paper gives no CHSH value; it reports p-values",
    "PhysProof.shalm2015": "the paper gives no CHSH value; it reports p-values",
    "PhysProof.cummins_nmr_cloning_fidelity": "0.8333 is the ideal 5/6; the paper gives no measured fidelity",
    "PhysProof.sciarrino_1to3_phase_covariant_cloning": "0.833 is the theoretical optimum; the paper measured 0.76 and 0.80",
    "PhysProof.eqg_lower_bound_linear": "ten times below the limit that the paper gives",
    "PhysProof.magic_state_input_fidelity": "the DOI belongs to another paper, and no source was found",
    "PhysProof.moreva_2014_external_visibility": "the text of the paper does not state this number",
    "PhysProof.moreva_2014_internal_stationarity_fidelity": "the text of the paper does not state this number",
    "PhysProof.graphene_rxy_nu2": "equal to the theory value, with an error far too small for 2005",
    "PhysProof.graphene_rxy_nu6": "equal to the theory value, with an error far too small for 2005",
    "PhysProof.graphene_rxy_nu10": "equal to the theory value, with an error far too small for 2005",
    "PhysProof.graphene_berry_phase": "equal to the theory value, with an error far too small for 2005",
    "PhysProof.bcs_gap_ratio": "3.53 is the theoretical constant",
    "PhysProof.hom_dip_on_chip_modern": "the repository marks its source as unverified",
}

# Ratios of a measured value to its prediction, used as another way to write 1.
RATIOS_USED_AS_ONE: dict[str, str] = {
    "PhysProof.aharonov_bohm_phase_ratio": "a measured-over-predicted ratio of 1 +- 0.03, used as another way to write 1",
}

# Checks that use a real measurement but do not test the theorem with it.
UNRELATED_CHECKS: dict[str, str] = {
    "PhysProof.cyclic_boltzmann_coarsegrained_probability_norm_below_observable_log_entropy":
        "says that a total probability of 1 is below the log entropy of the universe",
    "PhysProof.cyclic_commensurability_rounding_within_fixsen_cmb_uncertainty":
        "rounds the CMB temperature to its own error, which works for any number",
    "PhysProof.cyclic_fine_tuning_boltzmann_brain_horizon_expands_at_desitter_entropy":
        "says that exp(10) is below exp of an unrelated large number",
    "PhysProof.random_sat_first_moment_ceiling_exceeds_shannon_hartley_benchmark":
        "compares the density of logic puzzles with the capacity of a modem",
    "PhysProof.cosmology_complexity_ladder_negative_control_subcritical_density_fails":
        "compares the density of logic puzzles with the capacity of a modem",
    "PhysProof.random_sat_bridge_supercritical_tendsto_zero_above_shannon_scaled_density":
        "sets the density of logic puzzles to five times the capacity of a modem",
    "PhysProof.proof_economy_tao_chain_saturates_at_shannon_hartley_bottleneck":
        "puts the capacity of a modem into a model of mathematical work",
    "PhysProof.its_crypto_otp128_key_entropy_clears_rans_overhead":
        "compares the entropy of a 128-bit key with the overhead of a compression code",
    "PhysProof.cell_probe_p61_extraction_leakage_below_micius_qkd_floor":
        "compares a leakage bound with the key rate of a satellite link",
    "PhysProof.harmonic_oscillator_unit_zero_point_within_decca_casimir_ratio_band":
        "sets an energy to 1 and matches it to a force ratio of 1",
    "PhysProof.classical_broadcast_sufficient_fraction_below_photonic_fidelity":
        "compares a fraction of fragments with the fidelity of a photon state",
    "PhysProof.sdc_w6_operational_bell_ceiling_above_williams_matches_derived":
        "compares two theory values; the measurement is joined only by 'and'",
    "PhysProof.born_orthogonal_transition_within_kauten2017_sorkin_null":
        "matches a probability of 0 to an interference test",
}

# General tools. They appear inside real tests, but no measurement tests them.
GENERAL_TOOLS: dict[str, str] = {
    "PhysProof.Foundations.Units": "bookkeeping for physical dimensions",
    "PhysProof.Physics.Quantum.Pauli": "definitions of the three spin matrices",
    "PhysProof.QuantumInfo.HermitianMat": "definitions for matrices",
    "PhysProof.QuantumInfo.MState": "definitions for quantum states",
    "PhysProof.QuantumInfo.POVM": "definitions for quantum measurements",
    "PhysProof.QuantumInfo.Prob": "definitions for probabilities",
    "PhysProof.Foundations.InformationTheory.ShannonEntropy": "definitions for entropy",
}

# Modules whose tests put a measurement beside the theorem but do not compare the two.
# These do not count as a comparison: a true statement and a measurement joined only by
# "and", a measured value put into a formula with nothing measured on the other side,
# and invented inputs that give exactly 1.
NOT_COMPARED: dict[str, str] = {
    "PhysProof.Physics.Cosmology.CyclicUniverse.DeSitterConstraints":
        "the entropies and the temperature are estimates from theory",
    "PhysProof.Physics.CondensedMatter.TorsionalCalibration":
        "invented inputs give exactly 1, which is set beside a force ratio near 1",
    "PhysProof.Physics.CondensedMatter.TorsionalResonance":
        "invented inputs give exactly 1, which is set beside a force ratio near 1",
    "PhysProof.Foundations.QuantumDarwinism.ObjectivityBound":
        "the theorem and the photon measurement are joined only by 'and'",
    "PhysProof.Foundations.QuantumDarwinism.Redundancy":
        "the theorem and the photon measurement are joined only by 'and'",
    "PhysProof.Physics.GUT.StandardModelGroup":
        "the test shows the gap between 3/8 and the measured mixing angle, and tests nothing",
    "PhysProof.Physics.QFT.Constructive.RenormalizationGroup":
        "the theorem and the measured couplings are joined only by 'and'",
    "PhysProof.Physics.Quantum.CloningOptimality":
        "the theorem and the cloning measurement are joined only by 'and'",
    "PhysProof.Physics.Quantum.BekensteinBound":
        "a measured mass is put into the formula, and nothing is measured on the other side",
    "PhysProof.Physics.Quantum.HongOuMandel":
        "the 1987 visibility is put back into its own formula",
    "PhysProof.Physics.Quantum.IdentityChannelCapacity":
        "a capacity of 1 is compared with the key rate of a satellite link",
    "PhysProof.Physics.CondensedMatter.BCSGapRatio":
        "the values compared are the theoretical constant or cite the 1957 theory paper",
    "PhysProof.Physics.CondensedMatter.PartitionNoise":
        "a chosen charge is put into a formula that gives the same charge back",
    "PhysProof.Physics.CondensedMatter.ThermalPartitionNoise":
        "a chosen charge is put into a formula that gives the same charge back",
    "PhysProof.Physics.Quantum.AharonovBohmInterference":
        "the measured ratio is only another way to write 1",
    "PhysProof.Physics.Quantum.AharonovBohmLocalMeasurement":
        "the measured ratio is only another way to write 1",
    "PhysProof.Physics.Quantum.AharonovBohmPhaseChannel":
        "the measured ratio is only another way to write 1",
    "PhysProof.Physics.Quantum.AharonovBohmVisibility":
        "the measured ratio is only another way to write 1",
    "PhysProof.Physics.Quantum.AttemptedMeasurementTrials":
        "a measured value is put into an invented protocol, and nothing is measured on the other side",
    "PhysProof.Physics.Quantum.BinaryReadoutChannel":
        "a measured value is put into an invented protocol, and nothing is measured on the other side",
    "PhysProof.Physics.Quantum.RepeatedMeasurementWitness":
        "a measured value is put into an invented protocol, and nothing is measured on the other side",
    "PhysProof.Physics.Quantum.MetrologyDetectionChannel":
        "a measured value is put into an invented protocol, and nothing is measured on the other side",
    "PhysProof.Physics.Quantum.PageWoottersClockPOVM":
        "chosen angles land in the interval of an unrelated quantity",
    "PhysProof.Physics.Quantum.PageWoottersConditioning":
        "chosen angles land in the interval of an unrelated quantity",
    "PhysProof.Physics.Quantum.PageWoottersTwoTimeInstrument":
        "the text of the cited paper does not state the measured value",
}

# Real tests that the extractor misses, because the theorem is used in the proof and
# not named in the statement.
ADDED_WITNESSES: tuple[dict[str, Any], ...] = (
    {
        "theoryModule": "PhysProof.Foundations.Probability.BornRuleFromBits",
        "validationModule": "PhysProof.Validation.QuantumInfo.SorkinThreeSlitTest",
        "validationTheorem": "PhysProof.sorkin_kappa_kauten_matches_derived",
        "theoryDecl": "PhysProof.sorkin_third_order_vanishes",
        "measurementDecl": "PhysProof.sorkin_kappa_kauten2017",
        "doi": "10.1088/1367-2630/aa5d98",
        "c1Pass": True,
        "c2KernelPass": True,
        "c3Pass": True,
        "c4Pass": True,
    },
)


def exclusion_reason(witness: dict[str, Any]) -> str | None:
    """Why this link between a theorem and a measurement is not evidence, or None."""
    theory = str(witness.get("theoryModule") or "")
    reason = GENERAL_TOOLS.get(theory) or NOT_COMPARED.get(theory)
    if reason:
        return reason
    measurement = str(witness.get("measurementDecl") or "")
    value = (
        THEORY_VALUES.get(measurement)
        or MISQUOTED_VALUES.get(measurement)
        or RATIOS_USED_AS_ONE.get(measurement)
    )
    if value:
        return value
    return UNRELATED_CHECKS.get(str(witness.get("validationTheorem") or ""))


def counted_witnesses(raw: list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    """The extractor's E3 links without the excluded ones, plus the added ones."""
    kept = [w for w in raw or [] if exclusion_reason(w) is None]
    names = {(str(w.get("theoryModule")), str(w.get("validationTheorem"))) for w in kept}
    kept.extend(
        dict(w) for w in ADDED_WITNESSES
        if (w["theoryModule"], w["validationTheorem"]) not in names
    )
    return kept


def named_grade(module: str) -> str | None:
    """The grade a module gets by name, or None if its links decide."""
    if module in E4_MODULES:
        return "E4"
    if module in E35_MODULES:
        return "E3.5"
    if module in E3_CERTIFICATES:
        return "E3"
    return None
