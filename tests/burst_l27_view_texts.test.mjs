import assert from 'node:assert/strict';
import test from 'node:test';

import { unexplained } from './helpers/view_texts.mjs';

test('a figure from another numbered element is not explained by the reference', () => {
  const reference = ['#core-1 | 5 steps', '#core-2 | 7 steps'];
  assert.deepEqual(unexplained(['#core-1 | 5 steps', '#core-2 | — steps'], reference), []);
  assert.deepEqual(unexplained(['#core-1 | 7 steps'], reference), ['#core-1 | 7 steps']);
});
