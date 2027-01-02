# What a proof checker does not check

**An audit of our own Lean library**

- **Author:** Mischa ([ORCID `0009-0007-6862-8864`](https://orcid.org/0009-0007-6862-8864))
- **Zenodo Preprint (Version 1.0):** [doi:10.5281/zenodo.25883744](https://doi.org/10.5281/zenodo.25883744) (concept DOI: [doi:10.5281/zenodo.25883743](https://doi.org/10.5281/zenodo.25883743))
- **Files:** [PDF (8 pages)](https://physproof.thisness.us/papers/library-audit-paper.pdf) · [Findings, answers, source & scripts (ZIP)](https://physproof.thisness.us/papers/library-audit-paper.zip)
- **Audited versions (26 December 2026):** [`PhysProof` at `87dc11c5`](https://github.com/mischa-thisness/PhysProof/tree/87dc11c5903f862425c62882127b18f743f641ce) · [`physproof-live` at `a22973a7`](https://github.com/mischa-thisness/physproof-live/tree/a22973a79277a213fed0e3e30a7b35df02a8c8f6)
- **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (paper, figure, dataset and scripts); quoted texts and code keep the licences of their sources.
- **Status:** Preprint of 1 January 2027, archived on Zenodo. **Not submitted to a journal, not peer reviewed, and not checked by anybody outside the project. Another AI system has checked a sample; no person has checked the texts.**

---

## Abstract

A proof assistant checks that a proof proves its formal statement. It does not check that the statement says what its name, its description or its web page says. We audited this second step in our own library, PhysProof, whose proofs and texts were largely drafted by AI systems.

Its ledger listed 282 headline theorems. All had passed Lean's kernel and the project's automatic checks. AI readers compared 275 of them with their texts and recorded 338 findings on 209 headlines. In 209 of the 338, the text said more than is proved. The readers rated 15 findings serious, 148 medium and 175 small. They found no proof that is empty or circular as a whole. The most common larger fault was a special case or a weaker bound presented as the full result.

As a check, another AI system, Gemini, judged a random sample of 50 findings mixed with 10 unmarked controls. Before it saw our explanations, both of its readers called the text wrong or misleading in 44 of the 50.

---

## What It Shows — and What It Does Not

- **The faults are in the texts.** Lean accepted every proof. 338 findings are not 338 wrong theorems: they count pairs of a headline and a fault, as AI readers saw them.
- **No error rate.** AI systems did every reading, and a person has confirmed none of the findings. The 15 serious findings were not in Gemini's sample.
- **What went against the audit:** Gemini did not confirm one finding, accepted three only after our explanation, found one wrong credit that the audit had missed, and found errors in 16 of our 60 explanations. The paper lists them.
- **Corrections:** exact replacements were drafted for 317 findings and went into the library and the website on 27 December 2026. This does not mean that the corrected texts are free of faults: later reviews found more.
- **Nothing about other libraries.** The audit covers one unusual library and ranks neither libraries nor AI systems.

---

## Authorship & Reproducibility

Mischa asked for the audit and for the check by Gemini, approved the corrections and decided on publication. Claude did all readings of the audit, collected the data and wrote the text. Gemini did the check.

The [ZIP archive](https://physproof.thisness.us/papers/library-audit-paper.zip) (also deposited under [doi:10.5281/zenodo.25883744](https://doi.org/10.5281/zenodo.25883744)) holds the paper and its LaTeX source, all 338 findings with the texts and the corrections, the 4 rejected findings, the random sample, Gemini's instructions and answers, a page on which a person can do the same check, and the scripts. From the unpacked folder:

```bash
python3 scripts/statistics.py data              # every count, from the dataset alone
python3 scripts/check_paper.py data main.tex    # compares the counts in the paper with it
```

If you find a mistake, please [open an issue](https://github.com/mischa-thisness/physproof-live/issues).

---

## Citation

```bibtex
@misc{mischa2027libraryaudit,
  author       = {Mischa},
  title        = {{What a proof checker does not check: an audit of our own Lean library}},
  year         = {2027},
  month        = jan,
  publisher    = {Zenodo},
  version      = {1.0},
  doi          = {10.5281/zenodo.25883744},
  url          = {https://doi.org/10.5281/zenodo.25883744},
  note         = {ORCID: 0009-0007-6862-8864. Preprint, not peer reviewed; licence CC BY 4.0.}
}
```
