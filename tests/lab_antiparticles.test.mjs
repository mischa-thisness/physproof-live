import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { EARLY_CLICKS } from '../public/lab_figs.js';
import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const reference = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'lab_antiparticles_reference.json'), 'utf8'));
const w = (await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'lab_antiparticles.wasm')))).instance.exports;
w.init();
const [WITH, REMOVED, SEA, FROZEN] = [0, 1, 2, 3];
const close = (a, b, error, name) => assert.ok(Math.abs(a - b) <= error, `${name}: ${a} and ${b}`);

test('#lab/antiparticles: the overlap of the two waves agrees with a sum over momenta', () => {
  reference.norm.forEach((value, i) => close(w.norm(i), value, 1e-13, `norm ${i}`));
  for (const [s, re, im] of reference.overlap) {
    close(w.overlap_re(s), re, 2e-7, `real part at ${s}`);
    close(w.overlap_im(s), im, 2e-7, `imaginary part at ${s}`);
    assert.equal(w.overlap_re(-s), w.overlap_re(s));
    assert.equal(w.overlap_im(-s) + w.overlap_im(s), 0);
  }
  for (const s of [2, 2.01, 3, 8]) assert.equal(w.overlap_im(s), 0, 'the commutator is exactly 0 outside the light cone');
});

test('#lab/antiparticles: the chance of a click agrees with an evolution in a cut-off Fock space', () => {
  for (const [s, theta, reading, chance] of reference.clicks) {
    w.pulses(theta, reading);
    close(w.idle(WITH) + w.change(WITH, 0, s), chance, 2e-6, `s = ${s}, θ = ${theta}, θ′ = ${reading}`);
  }
  for (const [reading, chance] of reference.idle) {
    w.pulses(1, reading);
    close(w.idle(WITH), chance, 1e-9, `idle at θ′ = ${reading}`);
  }
  w.pulses(Math.PI / 2, Math.PI / 2);
});

test('#lab/antiparticles: before light only the world without antiparticles reacts', () => {
  for (const d of [2.25, 3, 5, 8]) {
    for (let t = 0; t < d - 2; t += 0.05) {
      assert.equal(w.change(WITH, t, d), 0);
      assert.equal(w.change(SEA, t, d), 0);
      assert.equal(w.change(FROZEN, t, d), 0);
      assert.ok(w.change(REMOVED, t, d) > 0);
    }
    for (const world of [WITH, REMOVED, SEA]) assert.ok(Math.abs(w.change(world, d - 1.2, d)) > 0.02, 'the charge is delivered');
    for (let t = 0; t < 12; t += 0.25) assert.equal(w.change(FROZEN, t, d), 0);
  }
  assert.ok(w.idle(WITH) > 0.6);
  for (const world of [REMOVED, SEA, FROZEN]) assert.equal(w.idle(world), 0);
  assert.deepEqual([...EARLY_CLICKS], EARLY_CLICKS.map((_, i) => Number((100 * w.change(REMOVED, i / 10, 3)).toFixed(3))), 'the curve on the card');
  // The other end of the scale: the lone charge is moved for certain when the places and the time fit.
  assert.equal(w.change(REMOVED, 3, 3), 1);
  assert.equal(w.change(SEA, 3, 3), 1);
});

test('#lab/antiparticles: number of copies and pseudorandom draws', () => {
  for (const p of [1e-6, 0.0021, 0.005, 0.0182, 0.3]) {
    const n = w.copies(p, 1e-6);
    assert.ok(n * Math.log1p(-p) <= Math.log(1e-6) && (n - 1) * Math.log1p(-p) > Math.log(1e-6), `p = ${p}: ${n}`);
  }
  for (const p of [0, 0.02, 0.5, 1]) {
    let sum = 0;
    for (let seed = 1; seed <= 20; seed++) sum += w.readings(p, 100, seed, 0, 1, 2);
    close(sum / 200000, p, 5 * Math.sqrt((p * (1 - p)) / 200000), `p = ${p}`);
  }
});

test('#lab/antiparticles keeps to the rules of the site and says what is not proved', () => {
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_antiparticles|lab_kit/.test(text(name)), `${name} must not mention this page`);
  const page = text('lab_antiparticles.js');
  for (const name of ['lab_antiparticles.js', 'lab_kit.js']) {
    assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(text(name)), 'no inline styles, no innerHTML, no polling');
    assert.ok(!/^import /m.test(text(name)));
  }
  for (const name of ['lab_antiparticles.css', 'lab_kit.css']) assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(text(name)));
  assert.match(page, /AS A GENERAL LAW: DISPROVED/);
  assert.match(page, /WITH TWO CONDITIONS: PROVED/);
  assert.match(page, /No proof covers these numbers/);
  assert.match(page, /That nature obeys the conditions/);
  assert.match(page, /That does not include the electron/);
  assert.match(page, /Neutral particles: nothing here says that they need a partner/);
  // The names of the final proof. Three of them have entries in the headline ledger.
  for (const name of ['oppositeCharge_of_noSignal_lowestEnergy_delivers', 'switched_devices_beat_light_of_no_oppositeCharge_lowestEnergy_delivery', 'antiparticle_same_mass_of_finite_bose_fields']) assert.ok(page.includes(`['${name}', `), name);
  assert.doesNotMatch(page, /antiparticles_exist|faster_than_light_signal|ring_devices_(wait|beat)|the same two devices/, 'names and words of earlier drafts');
  assert.match(page, /the change is above 0 already at t = 0/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
  assert.doesNotMatch(page, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|first (formal|machine|ever|proof)|PP-\d|—/i);
});

test('#lab/antiparticles in Chrome: four worlds, the reading before light, many copies', async (t) => {
  await visitLab(t, '#lab/antiparticles', `get('an-chart')?.querySelector('.an-curve') && get('an-over')?.querySelector('.an-device')`, `
    const seen = { start: [value('an-change'), value('an-idle'), value('an-light')], worlds: {} };
    for (const world of ['with', 'removed', 'sea', 'frozen']) {
      await press('an-world-' + world);
      seen.worlds[world] = [value('an-change'), value('an-state'), get('an-change').classList.contains('is-early')];
    }
    await press('an-world-with');
    seen.none = value('an-decision');
    await press('an-world-removed');
    await press('an-copies-100');
    seen.bit = [value('an-clicks-0'), value('an-decision')];
    get('an-t').value = 3;
    get('an-t').dispatchEvent(new Event('input', { bubbles: true }));
    await frames();
    seen.late = [value('an-change'), value('an-message')];
    await press('an-range-all');
    seen.curves = document.querySelectorAll('#an-chart .an-curve').length;
    await press('an-send-1');
    seen.weak = value('an-change');
    const box = get('an-over').getBoundingClientRect();
    const at = { bubbles: true, pointerId: 1, clientX: box.left + box.width * 0.7, clientY: box.top + box.height * 0.8 };
    get('an-over').setPointerCapture = () => {};
    get('an-over').dispatchEvent(new PointerEvent('pointerdown', at));
    await frames();
    seen.moved = [get('an-d').value, get('an-t').value];
    return seen;`, (seen) => {
    assert.deepEqual(seen.start, ['0.511 %', '0', 't = 1.00']);
    assert.deepEqual(seen.worlds, {
      with: ['exactly 0', 'leaves charge −1', false],
      removed: ['0.511 %', 'never happens', true],
      sea: ['exactly 0', 'never happens', false],
      frozen: ['exactly 0', 'never happens', false],
    });
    assert.match(seen.none, /both chances are equal.*no number of copies carries the bit/);
    assert.match(seen.bit[0], /^0 of 10,000 clicked/);
    assert.match(seen.bit[1], /before light: one click means bit 1/);
    assert.equal(seen.late[0], '100.0 %');
    assert.match(seen.late[1], /^Light can have arrived/);
    assert.equal(seen.curves, 4);
    assert.equal(seen.weak, `${(100 * Math.sin(Math.PI / 8) ** 2).toFixed(1)} %`);
    assert.deepEqual(seen.moved, ['6.1', '1.4']);
  });
});
