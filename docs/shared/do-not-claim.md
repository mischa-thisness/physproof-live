When you describe PhysProof, do not say any of the following. None of it is true today.

- **"The chip was made."** The SKY130 layout is a demo tile. It has not been fabricated. Its speed is computed by a tool and not measured: setup and hold are met at 50 MHz in all nine corners, and the figure for the slowest is 53.63 MHz. Up to 141 signals in the slow corners still change too slowly, and one net exceeds its fanout limit. Lean proves nothing about the layout.
- **"The hardware or the operating system is verified."** The proofs are about Lean models and about the exact machine words of small boot images. The table [What Is Proved, and About What](https://github.com/mischa-thisness/physproof-system#what-is-proved-and-about-what) gives the limits.
- **"The results were peer reviewed."** No human peer review is claimed. AI models drafted much of the work.
- **"PhysProof solved the Yang–Mills mass gap, or another open problem."** Headlines graded `toy_model` are small models, open targets hold a visible `sorry` or a named axiom, and the grades are in [`HeadlineScopeLedger.lean`](https://github.com/mischa-thisness/PhysProof/blob/main/PhysProof/Validation/HeadlineScopeLedger.lean).
- **"A passing check shows that the statement is the right one."** A kernel checks that a proof fits its statement. Whether the statement says what the prose says is for a reader to judge.
