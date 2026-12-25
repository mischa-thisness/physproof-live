import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { TOURS, toursOf } from '../public/tours.js';

const ROOT = path.join(import.meta.dirname, '..');
const dossierModules = () => {
  const modules = new Set();
  for (const file of fs.readdirSync(path.join(ROOT, 'dossiers'), { recursive: true })) {
    if (file.endsWith('.json')) modules.add(JSON.parse(fs.readFileSync(path.join(ROOT, 'dossiers', file), 'utf8')).module);
  }
  return modules;
};

test('Every stop of a tour is a module page that exists, and no tour stops twice at one page', () => {
  const pages = dossierModules();
  assert.equal(new Set(TOURS.map((t) => t.id)).size, TOURS.length);
  for (const { id, title, about, stops } of TOURS) {
    assert.ok(stops.length >= 5 && stops.length <= 8, `${id} has ${stops.length} stops`);
    assert.equal(new Set(stops.map((s) => s.module)).size, stops.length, `${id} stops twice at one page`);
    for (const text of [title, about, ...stops.map((s) => s.why)]) {
      assert.ok(text.length <= 130, `${id}: too long: ${text}`);
      assert.doesNotMatch(text, /[–—→]/, `${id}: ${text}`);
    }
    for (const text of [about, ...stops.map((s) => s.why)]) assert.match(text, /[.?]$/, `${id}: ${text}`);
    assert.deepEqual(stops.filter((s) => !pages.has(s.module)).map((s) => s.module), [], `${id} names pages that do not exist`);
  }
});

test('A page finds the tours that stop there, and its place in each', () => {
  const [tour] = TOURS;
  assert.deepEqual(toursOf(tour.stops[2].module, [tour]), [{ tour, at: 2 }]);
  assert.deepEqual(toursOf('PhysProof.NoSuchModule'), []);
  const two = [tour, { ...tour, id: 'other', stops: tour.stops.slice(2) }];
  assert.deepEqual(toursOf(tour.stops[2].module, two).map((f) => f.at), [2, 0]);
});
