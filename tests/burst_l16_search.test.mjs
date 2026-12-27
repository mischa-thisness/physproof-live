import assert from 'node:assert/strict';
import test from 'node:test';

import { expandHybridQuery, prepareAgentSearchQuery, scoreAgentText } from '../public/search_concepts.js';

test('correct words are not widened as if they were typos of a physics term', () => {
  for (const word of ['function', 'measure', 'model', 'formal', 'since', 'price', 'condition', 'isolation']) {
    assert.deepEqual(expandHybridQuery(word), { query: word, expanded: false, labels: [], typoCorrected: false });
  }
});

test('real typos and plurals still find their concept', () => {
  const cases = { conciousness: 'awareness', entanglment: 'entanglement', thermodinamics: 'thermodynamics', gravty: 'gravity', proofs: 'metatheory' };
  for (const [word, label] of Object.entries(cases)) {
    const r = expandHybridQuery(word);
    assert.deepEqual([r.labels, r.typoCorrected], [[label], true], word);
  }
});

test('a short synonym counts only as a whole word', () => {
  const darkEnergy = prepareAgentSearchQuery('dark energy');
  assert.equal(scoreAgentText('Software wallet', darkEnergy), 0);
  assert.ok(scoreAgentText('Software for the w0 wa plane', darkEnergy) > 0, 'a later whole word must be found after a partial one');
  assert.ok(scoreAgentText('PhysProof.Physics.Unification.E8Lattice', prepareAgentSearchQuery('grand unified theory')) > 0);
});

test('the de Rham synonym matches lowercased text', () => {
  assert.ok(scoreAgentText('deRham complex', prepareAgentSearchQuery('stokes')) > 0);
});
