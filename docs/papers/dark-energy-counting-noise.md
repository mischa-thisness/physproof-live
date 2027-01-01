# Is dark energy nothing but counting noise?

**A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae**

- **Author:** Mischa ([ORCID `0009-0007-6862-8864`](https://orcid.org/0009-0007-6862-8864))
- **Zenodo Preprint (Version 1.0):** [doi:10.5281/zenodo.25858954](https://doi.org/10.5281/zenodo.25858954) (concept DOI: [doi:10.5281/zenodo.25858953](https://doi.org/10.5281/zenodo.25858953))
- **Files:** [PDF (6 pages)](https://physproof.thisness.us/papers/dark-energy.pdf) · [Data, source & code package (ZIP)](https://physproof.thisness.us/papers/dark-energy.zip)
- **Related Views:** [Counting Noise Lab (`#lab/noise`)](https://physproof.thisness.us/#lab/noise) · [Dark Energy Exhibit (`#lab/exhibits/dark-energy`)](https://physproof.thisness.us/#lab/exhibits/dark-energy) · [Archived Software (`physproof-live`, doi:10.5281/zenodo.25628749)](https://doi.org/10.5281/zenodo.25628749)
- **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **Status:** Preprint of 1 January 2027, first shown on this website on 28 December 2026. The PDF and the ZIP here are the same files as on Zenodo. **Not peer reviewed, not submitted to a journal, and not checked by anybody outside the project.**

---

## Abstract

If spacetime is made of discrete elements, the cosmological constant Λ may be nothing but the counting noise of their number: zero on average and of order V⁻¹/², where V is the volume of our past light cone. We test the standard phenomenological version of this idea, Model 1 of Ahmed, Dodelson, Greene and Sorkin (2004), against DESI DR2 baryon acoustic oscillations and three supernova samples.

Histories of the model that fit these data exist, but they are rare: an average over 500 million random histories effectively rests on about 15 of them. We therefore compute the Bayesian evidence with a tempered sequential Monte Carlo sampler that acts on the random numbers of the histories. Averaged over the strength of the noise, the logarithm of the evidence relative to a constant Λ is ln B = −10.6 with Pantheon+, −10.3 with DES, and −5.7 with Union3, and at the most favourable noise strength −9.3, −9.3, and −4.7. Histories that recollapse are left out of these averages, which favours the model. Weak noise on top of a free constant is allowed, with a strength α < 0.0032 (95%, Pantheon+).

Several unreviewed studies of 2026 reached the main conclusion before us by other routes; what we add is an evidence that converges. The result concerns one model. It is not a test of causal set theory as such.

---

## Key Results Summary

Log-evidence `ln B` compares Everpresent Λ Model 1 (zero mean) against a constant Λ; negative values speak against the model.

| Dataset | Constant Λ smallest χ² | Constant Λ Ω_m | Model 1 averaged ln B | Model 1 best-α ln B |
| :--- | :---: | :---: | :---: | :---: |
| BAO (DESI DR2) | 10.28 | 0.2976 ± 0.0085 | — | −6.08 (α = 0.009) |
| BAO + Pantheon+ | 1416.19 | 0.3041 ± 0.0079 | −10.6 | −9.31 (α = 0.009) |
| BAO + DES | 1645.35 | 0.3059 ± 0.0076 | −10.3 | −9.29 (α = 0.008) |
| BAO + Union3 | 38.86 | 0.3037 ± 0.0083 | −5.7 | −4.74 (α = 0.008) |
| BAO + Pantheon+ + CMB | 1418.62 | 0.3017 ± 0.0038 | — | −14.49 (α = 0.010) |
| BAO + DES + CMB | 1647.90 | 0.3022 ± 0.0038 | — | −14.43 (α = 0.008) |
| BAO + Union3 + CMB | 41.29 | 0.3015 ± 0.0039 | — | −9.28 (α = 0.009) |

Weak counting noise added on top of a free cosmological constant remains allowed, bounded at α < 0.0032 (95% credible bound with BAO + Pantheon+).

---

## Scope, Limits & What Is Not Claimed

- **Data test, not a formal proof:** This paper is an empirical Bayesian test against observational data, not a Lean 4 theorem. None of the Lean modules linked from the observatory decide its empirical result.
- **Single phenomenological model:** The test covers Model 1 of Ahmed et al. (2004). It is not a test of causal set theory as such, nor of other dark-energy models.
- **Recollapsing histories omitted:** Histories that recollapse before today are omitted from the reported averages, which favours Model 1.
- **Prior 2026 work:** Several unreviewed 2026 studies reached the same main conclusion by other methods; Section 6 of the paper cites them.
- **No external peer review:** The preprint is not peer reviewed and has not been checked by anybody outside the PhysProof project.

---

## Authorship & Reproducibility

The programs, calculations, literature search, and text were drafted by an AI system (Claude, by Anthropic) working for the author (Mischa), who set the question and decided on publication.

The accompanying [ZIP archive](https://physproof.thisness.us/papers/dark-energy.zip) (also deposited under [doi:10.5281/zenodo.25858954](https://doi.org/10.5281/zenodo.25858954)) holds the LaTeX source (`main.tex`), compiled PDF, C/OpenMP and Python source code, output tables, figures, and the pre-download plan (`plan.md`). It bundles no third-party observational data; `code/download_data.py` fetches the public datasets at fixed versions.

---

## Citation

```bibtex
@misc{mischa2027darkenergy,
  author       = {Mischa},
  title        = {{Is dark energy nothing but counting noise? A converged Bayesian test of Everpresent Lambda (Model 1) with DESI DR2 and supernovae}},
  year         = {2027},
  month        = jan,
  publisher    = {Zenodo},
  version      = {1.0},
  doi          = {10.5281/zenodo.25858954},
  url          = {https://doi.org/10.5281/zenodo.25858954},
  note         = {ORCID: 0009-0007-6862-8864. Preprint, not peer reviewed; licence CC BY 4.0.}
}
```
