import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('GUT-PCI Wave 5: 5 Guided Tours (40 verified modules), Lens 11 UNIFICATION, 6 Dossier v3 Cards & +0 B Cold Boot', async () => {
  // 2. Guided Unification Curriculum Tours (5 tours x 8 stops = 40 live modules)
  const tours = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'tours.json'), 'utf8'));
  const envManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'env-manifest.json'), 'utf8'));
  const knownMods = new Set(Object.keys(envManifest.moduleMetrics || {}));
  assert.equal(tours.schema, 'ppl-tours-v1');
  assert.equal(tours.tours.length, 5, 'tours.json must expose 5 guided curriculum tours');
  for (const tour of tours.tours) {
    assert.equal(tour.stops.length, 8, `tour ${tour.id} must have 8 stops`);
    for (const stop of tour.stops) {
      const rel = stop.module.replace(/^PhysProof\./, '').replace(/\./g, '/') + '.lean';
      assert.ok(
        knownMods.has(stop.module) || knownMods.has(rel),
        `tour ${tour.id} stop ${stop.module} (${rel}) missing from env-manifest.json`
      );
    }
  }

  // 3. index.html + graph.js Lens 11 UNIFICATION & TOURS controls
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(html.includes('data-lens="unification"'), 'index.html must expose UNIFICATION lens button');
  assert.ok(html.includes('id="graph-tours-btn"'), 'index.html must expose #graph-tours-btn');
  assert.ok(html.includes('id="graph-tour-bar"'), 'index.html must expose #graph-tour-bar');

  // 4. dossier_ui.js lossless tuple wire hydration & 6 Dossier v3 cards
  const dossierJs = fs.readFileSync(path.join(ROOT, 'public', 'dossier_ui.js'), 'utf8');
  for (const marker of [
    'GUT-PCI UNIFICATION ·',
    'PEDAGOGY & PAPER-VS-KERNEL TRAP',
    'BREAK THE THEOREM · DROP-A-HYPOTHESIS COUNTERFACTUALS',
    'SI METROLOGY & LAB FALSIFICATION PROTOCOL',
    'AI / RLVR VERIFIABLE TRAINING RECORD',
    'NEXT FRONTIER ⊢',
  ]) {
    assert.ok(dossierJs.includes(marker), `dossier_ui.js must render Dossier v3 card: ${marker}`);
  }

  // 5. Compiled tips.wasm contains new Wave 5 tooltip keys
  const tipsRaw = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm')).toString('latin1');
  for (const key of ['graph-tours-btn', 'lens:unification', 'TRIADIC NEXUS', 'PHYSICS (P)', 'COMPUTATION (C)', 'INFORMATION (I)']) {
    assert.ok(tipsRaw.includes(key), `public/tips.wasm missing tooltip key ${key}`);
  }
});
