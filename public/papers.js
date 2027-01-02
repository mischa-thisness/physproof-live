// Papers of this project that the site serves as files under /papers/, and the pages that link to them.
// A page passes its own address or module name and gets the paper with the reason why it belongs there.

const DARK_ENERGY = {
  title: 'Is dark energy nothing but counting noise?',
  subtitle: 'A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae',
  pdf: '/papers/dark-energy.pdf',
  zip: '/papers/dark-energy.zip',
  doi: '10.5281/zenodo.25858954',
  doiUrl: 'https://doi.org/10.5281/zenodo.25858954',
  conceptDoi: '10.5281/zenodo.25858953',
  docPath: 'docs/papers/dark-energy-counting-noise.md',
  state: 'Preprint of 1 January 2027 (Zenodo 10.5281/zenodo.25858954, 6 pages, licence CC BY 4.0). Not submitted to a journal, not peer reviewed, and not checked by anybody outside the project. Others published tests with the same main conclusion before ours; the paper lists them.',
};

const TWO_PROGRAMS = {
  title: 'Two programs kept apart, proved down to the processor\'s Verilog text',
  pdf: '/papers/two-programs-kept-apart.pdf',
  zip: '/papers/two-programs-kept-apart.zip',
  doi: '10.5281/zenodo.25858984',
  doiUrl: 'https://doi.org/10.5281/zenodo.25858984',
  conceptDoi: '10.5281/zenodo.25858983',
  docPath: 'docs/papers/two-programs-kept-apart.md',
  state: 'Preprint of 1 January 2027 (Zenodo 10.5281/zenodo.25858984, 10 pages, licence CC BY 4.0). Not submitted to a journal, not peer reviewed, and not checked by anybody outside the project. Covers a Lean semantics of our Verilog text; no hardware has been built.',
};

const LIBRARY_AUDIT = {
  title: 'What a proof checker does not check: an audit of our own Lean library',
  pdf: '/papers/library-audit-paper.pdf',
  zip: '/papers/library-audit-paper.zip',
  doi: '10.5281/zenodo.25883744',
  doiUrl: 'https://doi.org/10.5281/zenodo.25883744',
  conceptDoi: '10.5281/zenodo.25883743',
  docPath: 'docs/papers/library-audit.md',
  state: 'Preprint of 1 January 2027 (Zenodo 10.5281/zenodo.25883744, 8 pages, licence CC BY 4.0). Not submitted to a journal, not peer reviewed, and not checked by anybody outside the project. AI systems did the audit and checked a sample; no person has checked the texts.',
};

const GRAVITY_HALTING = {
  title: 'How a softened core tames uncomputable gravity',
  pdf: '/papers/gravity-halting.pdf',
  zip: '/papers/gravity-halting.zip',
  state: 'Draft of 1 January 2027, 4 pages, licence CC BY 4.0. Not submitted to a journal, not peer reviewed, and not checked by anybody outside the project. The theorems about point masses and about discrete curvature are OpenAI’s (31 December 2026); the four that build on them are ours. Newton’s inverse-square pull is assumed, not derived from information; nothing changes #lab/chain.',
};

export const ALL_PAPERS = Object.freeze([TWO_PROGRAMS, LIBRARY_AUDIT, DARK_ENERGY]);
export const DRAFT_PAPERS = Object.freeze([GRAVITY_HALTING]);

const NO_PROOF = 'The paper is a test against data, not a proof, and nothing in this file decides its result.';
const NO_GR_PROOF = 'Newton’s pull and the softening are put in, not derived from information. No proof in it is about general relativity or horizons, and it changes no link on the map.';

const PLACES = {
  'lab/noise': [DARK_ENERGY, 'The test on this page, with all numbers, checks and limits.'],
  'lab/chain/B7': [DARK_ENERGY, 'The test named above, with all numbers, checks and limits.'],
  'lab/exhibits/dark-energy': [DARK_ENERGY, 'Another question about dark energy, partly with the same supernovae: is it nothing but the noise in a count of spacetime grains? It uses none of the results on this page.'],
  'PhysProof.Foundations.Pregeometry.PoissonCount': [DARK_ENERGY, `It tests a model of dark energy that starts from the law of the count proved here. ${NO_PROOF}`],
  'PhysProof.Foundations.Pregeometry.CountingNoise': [DARK_ENERGY, `It tests a model of dark energy that is built on this noise: the variance of a count grows with the volume. ${NO_PROOF}`],
  'PhysProof.Foundations.Pregeometry.CountingNoisePersistence': [DARK_ENERGY, `It tests the model of dark energy that this formula is about. ${NO_PROOF}`],
  os: [TWO_PROGRAMS, 'Reports the Lean 4 noninterference and liveness proofs for this 322-word round-robin kernel and 64-bit RISC-V processor model down to its Verilog text, including timing and UART limits.'],
  soc: [TWO_PROGRAMS, 'Reports the Lean 4 isolation proofs down to the 762-line RISC-V Verilog text of this processor model, with Lean-defined cycle semantics and explicit timing and serial-port limits.'],
  'lab/cliff': [GRAVITY_HALTING, `The theorems of this page with their exact conditions. ${NO_GR_PROOF}`],
  'lab/exhibits/gravity-halting': [GRAVITY_HALTING, `The theorems behind this exhibit with their exact conditions. ${NO_GR_PROOF}`],
};

export const PAPER_PLACES = Object.freeze(Object.keys(PLACES));

/** The paper that belongs to a page, with `why`, or null. */
export function paperAt(place) {
  if (!Object.hasOwn(PLACES, place)) return null;
  const [paper, why] = PLACES[place];
  return { ...paper, why };
}
