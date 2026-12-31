// Papers of this project that the site serves as files under /papers/, and the pages that link to them.
// A page passes its own address or module name and gets the paper with the reason why it belongs there.

const DARK_ENERGY = {
  title: 'Is dark energy nothing but counting noise?',
  pdf: '/papers/dark-energy.pdf',
  zip: '/papers/dark-energy.zip',
  state: 'Draft of 28 December 2026, 6 pages, licence CC BY 4.0. Not submitted, not peer reviewed, and not checked by anybody outside the project. Others published tests with the same main conclusion before ours; the paper lists them.',
};

const NO_PROOF = 'The paper is a test against data, not a proof, and nothing in this file decides its result.';

const PLACES = {
  'lab/noise': [DARK_ENERGY, 'The test on this page, with all numbers, checks and limits.'],
  'lab/chain/B7': [DARK_ENERGY, 'The test named above, with all numbers, checks and limits.'],
  'lab/exhibits/dark-energy': [DARK_ENERGY, 'Another question about dark energy, partly with the same supernovae: is it nothing but the noise in a count of spacetime grains? It uses none of the results on this page.'],
  'PhysProof.Foundations.Pregeometry.PoissonCount': [DARK_ENERGY, `It tests a model of dark energy that starts from the law of the count proved here. ${NO_PROOF}`],
  'PhysProof.Foundations.Pregeometry.CountingNoise': [DARK_ENERGY, `It tests a model of dark energy that is built on this noise: the variance of a count grows with the volume. ${NO_PROOF}`],
  'PhysProof.Foundations.Pregeometry.CountingNoisePersistence': [DARK_ENERGY, `It tests the model of dark energy that this formula is about. ${NO_PROOF}`],
};

export const PAPER_PLACES = Object.freeze(Object.keys(PLACES));

/** The paper that belongs to a page, with `why`, or null. */
export function paperAt(place) {
  if (!Object.hasOwn(PLACES, place)) return null;
  const [paper, why] = PLACES[place];
  return { ...paper, why };
}
