# Two programs kept apart, proved down to the processor's Verilog text

- **Author:** Mischa ([ORCID `0009-0007-6862-8864`](https://orcid.org/0009-0007-6862-8864))
- **Zenodo Preprint (Version 1.0):** [doi:10.5281/zenodo.25858984](https://doi.org/10.5281/zenodo.25858984) (concept DOI: [doi:10.5281/zenodo.25858983](https://doi.org/10.5281/zenodo.25858983))
- **Files:** [PDF (10 pages)](https://physproof.thisness.us/papers/two-programs-kept-apart.pdf) · [Source, Lean statement & simulation package (ZIP)](https://physproof.thisness.us/papers/two-programs-kept-apart.zip)
- **Archived Proof Source:** [`physproof-system` v0.10.0 (`doi:10.5281/zenodo.25855610`)](https://doi.org/10.5281/zenodo.25855610) (MIT licence)
- **Related Views:** [RISC-V OS Observatory (`#os`)](https://physproof.thisness.us/#os) · [Silicon & RTL Observatory (`#soc`)](https://physproof.thisness.us/#soc)
- **Licence:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (paper, figures, and simulation scripts); Lean proofs and Verilog RTL in `physproof-system` are under MIT.
- **Status:** Preprint of 1 January 2027 (UTC), archived on Zenodo. **Not submitted to a journal, not peer reviewed, and not checked by anybody outside the project.**

---

## Abstract

An operating system that runs two programs on one processor must not let one of them find out what the other knows. We prove this for a small but complete system in the proof assistant Lean 4, down to the Verilog text in which the processor is handed to hardware tools.

The system is a 64-bit RISC-V processor with a timer, address translation, and memory protection (762 lines of Verilog, 51,324 characters) and a kernel of 322 machine words that interrupts the running program about every 8,192 clock cycles and lets the other one continue. Both programs are arbitrary.

Take two runs that start with the same 8 KB of memory for program A and may differ in everything else outside the kernel image. Just before A's N-th instruction, if both runs get that far, A's program counter, registers, and memory are the same in both. The same holds for program B if the mailbox, through which A can send it one message, holds the same before each of B's instructions. Two more theorems say that the second run does get that far, for N up to about 2.8 × 10¹³, and that A cannot keep B from getting its first turn.

The theorems speak about the Verilog text itself, through a parser and a cycle semantics written in Lean, and assume nothing about when the timer interrupts. They do not cover how many clock cycles anything takes, and we prove that the serial port can reveal secrets. The semantics of Verilog is our own. No hardware has been built, AI systems drafted the proofs, and nobody outside the project has reviewed the work.

---

## What Is Proved — and What Is Not Claimed

- **System covered:** A 64-bit RISC-V processor model (`silicon/rtl/pp_rv64im_clint_core.v`, 762 lines of Verilog, 51,324 characters) parsed and executed under Lean-defined Verilog cycle semantics (`silicon/PhysProofSoC/VerilogSemantics.lean`), running a 322-word round-robin kernel switching between two arbitrary programs A and B.
- **Noninterference & liveness:** Program A's program counter, registers, and 8 KB memory before its N-th instruction depend only on A's initial memory (not on B or other external memory); program B's state depends only on B's initial memory and the shared mailbox values before each of B's instructions; the companion run reaches step N up to roughly 2.8 × 10¹³ steps, and A cannot starve B from its first turn.
- **No timer assumption:** The theorems make no assumption on when the timer interrupt fires.
- **Timing and serial-port limits:** Instruction timing (clock-cycle counts) is not covered, and the serial port (UART) is explicitly proved capable of leaking secrets.
- **Model boundary:** The Verilog semantics is our own Lean definition; no physical hardware has been built, and the accompanying Icarus Verilog simulation illustrates the theorems without proving anything.
- **No external peer review:** Nobody outside the PhysProof project has checked the preprint or proofs.

---

## Authorship & Reproducibility

The Lean proofs were drafted by two AI systems (Gemini and Claude) and checked by Lean's kernel (`leanprover/lean4:v4.37.0`). The text, figures, and literature survey were drafted by Claude. Mischa asked the questions, set the rules for what counts as proved, and decided on publication.

The accompanying [ZIP archive](https://physproof.thisness.us/papers/two-programs-kept-apart.zip) (also deposited under [doi:10.5281/zenodo.25858984](https://doi.org/10.5281/zenodo.25858984)) contains the 10-page PDF, LaTeX source (`main.tex`), figures, the copied main Lean theorem statement (`statement.txt`), and Icarus Verilog simulation scripts (`simulation/`). The full Lean proofs and RTL (`pp_rv64im_clint_core.v`, SHA-256 `51cda7d02a82d6a89bc4cf3442fc5790ec4355d3aca3243a07abeb8b099eb61c`) live in `physproof-system` v0.10.0 ([doi:10.5281/zenodo.25855610](https://doi.org/10.5281/zenodo.25855610)), checkable via:

```bash
cd integration && lake build PhysProofSystem.VerilogRoundRobinUart
lake env leanchecker PhysProofSystem.VerilogRoundRobinNoTimer
cd ../os && lake build PhysProofOS.RoundRobinTlb
```

---

## Citation

```bibtex
@misc{mischa2027twoprograms,
  author       = {Mischa},
  title        = {{Two programs kept apart, proved down to the processor's Verilog text}},
  year         = {2027},
  month        = jan,
  publisher    = {Zenodo},
  version      = {1.0},
  doi          = {10.5281/zenodo.25858984},
  url          = {https://doi.org/10.5281/zenodo.25858984},
  note         = {ORCID: 0009-0007-6862-8864. Preprint, not peer reviewed; licence CC BY 4.0.}
}
```
