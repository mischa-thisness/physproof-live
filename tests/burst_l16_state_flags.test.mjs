import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveUsStateCode, resolveZoneGeoMeta } from '../public/tel_icons.js';

test('a state flag needs the whole state name and the right country', () => {
  const state = (info) => resolveUsStateCode(info);
  assert.equal(state({ country: 'US', region: 'West Virginia', city: 'Charleston' }), '');
  assert.equal(state({ country: 'US', region: 'District of Columbia', city: 'Washington' }), '');
  assert.equal(state({ country: 'US', region: 'Indiana', city: 'Columbus' }), '');
  assert.equal(state({ gcp_region: 'Columbus, Indiana' }), '');
  assert.deepEqual(resolveZoneGeoMeta({ country: 'GB', region: 'England', city: 'Boston' }), { country: 'GB', state: '', stateName: '' });
});

test('states that were right before stay right', () => {
  const state = (info) => resolveUsStateCode(info);
  assert.equal(state({ country: 'US', region: 'Virginia', city: 'Ashburn' }), 'VA');
  assert.equal(state({ country: 'US', region: 'Washington', city: 'Seattle' }), 'WA');
  assert.equal(state({ country: 'US', city: 'Boston' }), 'MA');
  assert.equal(state({ gcp_region: 'Moncks Corner, South Carolina' }), 'SC');
  assert.equal(state({ gcp_region: 'Moncks Corner' }), 'SC');
  assert.equal(state({ gcp_region: 'Ashburn, VA, US' }), 'VA');
  assert.equal(state({ gcp_zone: 'us-west1-b', gcp_region: 'us-west1', country: 'US' }), 'OR');
  assert.equal(state({ colo: 'SEA' }), 'WA');
});
