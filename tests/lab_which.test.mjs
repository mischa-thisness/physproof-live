import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { WHICH_CURVATURES, WHICH_META, WHICH_NULL, WHICH_SAMPLES, WHICH_SCALING } from '../public/lab_which_data.js';
import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const wasmBytes = fs.readFileSync(path.join(PUB, 'lab_which.wasm'));
const w = (await WebAssembly.instantiate(wasmBytes)).instance.exports;

const WILSON_Z95 = 1.959963984540054;
const near = (a, b, tol = 1e-12, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)} > ${tol})`);
};

/** Independent JS Wilson 95% score interval. */
function refWilson(k, n) {
  const p = k / n;
  const z2 = WILSON_Z95 * WILSON_Z95;
  const denom = 1 + z2 / n;
  const center = p + z2 / (2 * n);
  const half = WILSON_Z95 * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n);
  return [Math.max(0, (center - half) / denom), Math.min(1, (center + half) / denom)];
}

/** Independent JS conformally flat 4D causal order counter on flat array [t,x,y,z,...]. */
function refCausalOrder(pts, n) {
  const fut = Array.from({ length: n }, () => new Set());
  const past = Array.from({ length: n }, () => new Set());
  let c2 = 0;
  for (let a = 0; a < n; a += 1) {
    const ta = pts[4 * a], xa = pts[4 * a + 1], ya = pts[4 * a + 2], za = pts[4 * a + 3];
    for (let b = a + 1; b < n; b += 1) {
      const dt = pts[4 * b] - ta;
      const dx = pts[4 * b + 1] - xa;
      const dy = pts[4 * b + 2] - ya;
      const dz = pts[4 * b + 3] - za;
      if (dt * dt > dx * dx + dy * dy + dz * dz) {
        if (dt > 0) {
          fut[a].add(b);
          past[b].add(a);
        } else {
          fut[b].add(a);
          past[a].add(b);
        }
        c2 += 1;
      }
    }
  }
  let c3 = 0;
  let links = 0;
  let oneInt = 0;
  for (let a = 0; a < n; a += 1) {
    for (const b of fut[a]) {
      let between = 0;
      for (const c of fut[a]) {
        if (past[b].has(c)) between += 1;
      }
      c3 += between;
      if (between === 0) links += 1;
      else if (between === 1) oneInt += 1;
    }
  }
  const f2 = (2 * c2) / (n * (n - 1));
  const f3 = (6 * c3) / (n * (n - 1) * (n - 2));
  return { c2, c3, links, oneInt, f2, f3, outDeg: fut.map((s) => s.size), inDeg: past.map((s) => s.size) };
}

test('#lab/which: Wasm size cap and magic bytes', () => {
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'valid Wasm magic header');
  assert.ok(wasmBytes.length <= 25 * 1024, `lab_which.wasm is ${wasmBytes.length} B, limit is 25,600 B`);
});

test('#lab/which: Wasm causal order reconstruction matches independent JS and MAP-4b across all 24 clouds', () => {
  assert.equal(WHICH_SAMPLES.length, 24, 'all 24 representative MAP-4b clouds present');
  for (const s of WHICH_SAMPLES) {
    const ref = refCausalOrder(s.pts, s.n);
    const buf = new Float64Array(w.memory.buffer, w.pts_ptr(), s.pts.length);
    buf.set(s.pts);
    w.analyze(s.n, 20261231 ^ (s.id + 1));

    assert.equal(w.point_count(), s.n, `cloud ${s.id}: n`);
    assert.equal(w.c2_pairs(), ref.c2, `cloud ${s.id}: c2 vs JS`);
    assert.equal(w.c2_pairs(), s.c2_ref, `cloud ${s.id}: c2 vs MAP-4b`);
    assert.equal(w.c3_chains(), ref.c3, `cloud ${s.id}: c3 vs JS`);
    assert.equal(w.c3_chains(), s.c3_ref, `cloud ${s.id}: c3 vs MAP-4b`);
    assert.equal(w.n_links(), ref.links, `cloud ${s.id}: links vs JS`);
    assert.equal(w.n_links(), s.links_ref, `cloud ${s.id}: links vs MAP-4b`);
    assert.equal(w.n_1intervals(), ref.oneInt, `cloud ${s.id}: 1-int vs JS`);
    assert.equal(w.n_1intervals(), s.one_int_ref, `cloud ${s.id}: 1-int vs MAP-4b`);
    near(w.f2_fraction(), ref.f2, 1e-14, `cloud ${s.id}: f2 vs JS`);
    near(w.f2_fraction(), s.f2_ref, 1e-6, `cloud ${s.id}: f2 vs MAP-4b`);
    near(w.f3_fraction(), ref.f3, 1e-14, `cloud ${s.id}: f3 vs JS`);

    for (let i = 0; i < s.n; i += 1) {
      assert.equal(w.out_deg(i), ref.outDeg[i], `cloud ${s.id} v=${i} out_deg`);
      assert.equal(w.in_deg(i), ref.inDeg[i], `cloud ${s.id} v=${i} in_deg`);
    }
    assert.equal(w.link_count(), ref.links, `cloud ${s.id}: all Hasse cover links stored`);
    assert.ok(w.longest_chain_len() >= 2, `cloud ${s.id}: nontrivial longest chain`);
    // Every Hasse edge must point strictly upward in the coordinate-free order layout.
    for (let k = 0; k < w.link_count(); k += 1) {
      const u = w.link_u(k);
      const v = w.link_v(k);
      assert.ok(w.pos_y(u) < w.pos_y(v), `cloud ${s.id} link ${u}->${v}: upward layout`);
    }
    assert.equal(w.classify_f2(ref.f2, s.cal_thr), ref.f2 > s.cal_thr ? 1 : 0, `cloud ${s.id}: classify_f2`);
  }
});

test('#lab/which: Wilson 95% CIs, MAP-4b headline N_95 = 40,960, null control, and scaling power law', () => {
  assert.equal(WHICH_META.kernel_authority, 0);
  assert.equal(WHICH_META.raw_sha256, 'd73bab46a1e05a38e5f6797396f725e25724ce603bdc8c3e5b9f86a2fe1df7a2');

  // Verify Wilson CI across every curvature cell and every null cell
  for (const c of WHICH_CURVATURES) {
    for (const [n, k, tot] of c.cells) {
      const [lo, hi] = refWilson(k, tot);
      near(w.wilson_lo(k, tot), lo, 1e-12, `H=${c.key} N=${n} wilson_lo`);
      near(w.wilson_hi(k, tot), hi, 1e-12, `H=${c.key} N=${n} wilson_hi`);
    }
  }
  // H τ = 0.00 flat-vs-flat null control must stay within 0.055 of 0.50
  assert.equal(WHICH_NULL.length, 4);
  for (const [n, k, tot] of WHICH_NULL) {
    const acc = k / tot;
    assert.ok(Math.abs(acc - 0.5) <= 0.055, `null N=${n} acc=${acc}`);
    const [lo, hi] = refWilson(k, tot);
    near(w.wilson_lo(k, tot), lo, 1e-12, `null N=${n} wilson_lo`);
    near(w.wilson_hi(k, tot), hi, 1e-12, `null N=${n} wilson_hi`);
  }

  // Primary headline H τ = 0.50
  const c050 = WHICH_CURVATURES.find((c) => c.key === '0.50');
  assert.equal(c050.n95_grid, 40960);
  assert.equal(Math.round(c050.n95_interp), 40960);
  assert.equal(c050.n95_wilson_lb, 65536);
  const cell40k = c050.cells.find(([n]) => n === 40960);
  assert.equal(cell40k[1], 950);
  assert.equal(cell40k[2], 1000);
  const cell65k = c050.cells.find(([n]) => n === 65536);
  assert.equal(cell65k[1], 978);
  assert.ok(w.wilson_lo(cell65k[1], cell65k[2]) >= 0.95, 'Wilson LB >= 95% at N = 65,536');

  // Mild H τ = 0.25 stays below 95% at max tested N = 131,072
  const c025 = WHICH_CURVATURES.find((c) => c.key === '0.25');
  assert.equal(c025.n95_interp, null);
  assert.equal(c025.max_tested_n, 131072);
  near(c025.max_tested_acc, 0.765, 1e-6, 'H=0.25 max acc');

  // Power-law evaluation in Wasm matches JS Math.pow
  for (const h of [0.25, 0.5, 0.75, 1.0, 1.5, 2.0]) {
    const jsPred = WHICH_SCALING.prefactor * h ** WHICH_SCALING.slope;
    near(w.predict_n95(h, WHICH_SCALING.prefactor, WHICH_SCALING.slope), jsPred, 1e-8 * jsPred, `predict_n95(${h})`);
  }
});

test('#lab/which: deterministic xoshiro256++ seeded cloud selection', () => {
  const deck = (seed, poolLen) => Array.from({ length: poolLen }, (_, step) => w.pick_cloud(seed, step, poolLen));
  const a1 = deck(20261231, 24);
  const a2 = deck(20261231, 24);
  const b1 = deck(20261232, 24);
  assert.deepEqual(a1, a2, 'same seed yields identical cloud sequence');
  assert.notDeepEqual(a1, b1, 'different seed yields different cloud sequence');
  assert.deepEqual([...a1].sort((x, y) => x - y), Array.from({ length: 24 }, (_, i) => i), 'epoch is an exact permutation of all 24 clouds');
  const pairDeck = deck(20261231, 2);
  assert.notEqual(pairDeck[0], pairDeck[1], '2-cloud pool alternates without repeat');
});

test('#lab/which keeps to site hygiene, epistemic qualifiers, and plain-first rules', () => {
  for (const name of ['index.html', 'app.js']) {
    assert.ok(!text(name).includes('lab_which'), `${name} must not mention lab_which`);
  }
  const page = text('lab_which.js');
  const dataFile = text('lab_which_data.js');
  const css = text('lab_which.css');
  for (const [label, src] of [['lab_which.js', page], ['lab_which_data.js', dataFile]]) {
    assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(src), `${label}: no inline styles, innerHTML, eval, polling`);
    assert.ok(!/^import /m.test(src), `${label}: dynamic import only`);
    assert.doesNotMatch(src, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|first (formal|machine|ever|proof)|ours as far as we know|PP-\d|—|gravity from information|spacetime emerges|refutes causal sets/i, `${label}: zero banned words or em-dash`);
  }
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css), 'clean OLED CSS');
  assert.match(page, /Hauptvermutung/);
  assert.match(page, /unknown density/i);
  assert.match(page, /COMPUTED IN WASM/);
  assert.match(page, /COMPUTED IN FORGE \(NOT PROVED\)/);
  assert.match(page, /Bombelli/);
  assert.match(page, /Myrheim/);
  assert.match(page, /Meyer/);
  assert.match(page, /10\.1103\/PhysRevLett\.59\.521/);
  assert.match(page, /dspace\.mit\.edu\/handle\/1721\.1\/14328/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
});

test('#lab/which in Chrome: plain intro first, zero Lean names on first screen, riddle guess/reveal, curvature switch', async (t) => {
  await visitLab(
    t,
    '#lab/which',
    `get('wh-cloud-svg')?.querySelector('.wh-dot') && get('wh-acc-svg')?.querySelector('.wh-line-active') && get('wh-scale-svg')?.querySelector('.wh-line-fit')`,
    `
      const firstCard = document.querySelector('.wh-root .lk-card');
      const firstBodyEl = firstCard.children[1];
      const details = get('wh-theorems');
      const visibleOutsideDetails = () => {
        const clone = document.querySelector('.wh-root').cloneNode(true);
        clone.querySelector('#wh-theorems .wh-details-body')?.remove();
        return clone.textContent;
      };
      const seen = {
        firstIsIntro: firstBodyEl.classList.contains('wh-intro') && firstBodyEl.tagName === 'P',
        detailsClosed: !details.open,
        visibleText: visibleOutsideDetails(),
        initSeed: value('wh-seed'),
        initTrue: value('wh-true'),
        initF2: value('wh-f2'),
        initComp: value('wh-comp'),
        initYou: value('wh-you'),
        initN95: value('whc-n95'),
        initWilson: value('whc-wilson'),
        initStatus: value('wh-status'),
        initNullPts: get('wh-acc-svg').querySelectorAll('.wh-pt-null').length,
      };
      // Guess Flat on first cloud
      await press('wh-guess-flat');
      seen.afterGuess = {
        trueVal: value('wh-true'),
        f2Val: value('wh-f2'),
        compVal: value('wh-comp'),
        youVal: value('wh-you'),
        flatDisabled: get('wh-guess-flat').disabled,
        status: value('wh-status'),
      };
      // Load a new cloud
      await press('wh-new-cloud');
      seen.afterNewCloud = {
        trueVal: value('wh-true'),
        f2Val: value('wh-f2'),
        flatDisabled: get('wh-guess-flat').disabled,
      };
      // Reveal without scoring
      await press('wh-reveal');
      seen.afterReveal = {
        trueVal: value('wh-true'),
        youVal: value('wh-you'),
      };
      // Switch accuracy curve to H τ = 0.25 (never reaches 95% by 131k)
      await press('wh-cht-0.25');
      seen.curv025 = [value('whc-n95'), value('whc-wilson'), value('wh-status')];
      // Switch accuracy curve to H τ = 2.00
      await press('wh-cht-2.00');
      seen.curv200 = [value('whc-n95'), value('whc-wilson')];
      // Restore primary H τ = 0.50 and reset score
      await press('wh-cht-0.50');
      await press('wh-reset-score');
      seen.afterReset = value('wh-you');
      // Check collapsed theorem details expand cleanly
      details.open = true;
      await frames();
      seen.theoremText = details.textContent;
      details.open = false;
      await frames();
      return seen;
    `,
    (seen) => {
      assert.equal(seen.firstIsIntro, true, 'plain intro paragraph must appear first');
      assert.equal(seen.detailsClosed, true, 'theorem declarations collapsed by default');
      for (const leanId of [
        'singleOrder_identifies_finite_conformallyFlat_family',
        'singleOrder_identification_nonvacuity_and_controls',
        'ConformallyFlatIsometric',
        'unlabelledConformallyFlatPoissonLaw',
        'UnlabelledOrderTable',
        'HauptvermutungHolds',
      ]) {
        assert.ok(!seen.visibleText.includes(leanId), `first screen must not show Lean identifier ${leanId}`);
      }
      assert.equal(seen.initSeed, 'SEED 20261231');
      assert.equal(seen.initTrue, 'HIDDEN');
      assert.equal(seen.initF2, 'HIDDEN (GUESS FIRST)');
      assert.equal(seen.initComp, 'WAITING');
      assert.equal(seen.initYou, '0/0');
      assert.match(seen.initN95, /^40,960 \[34,469, 49,555\]$/);
      assert.match(seen.initWilson, /^65,536 \(97\.8%\)$/);
      assert.equal(seen.initNullPts, 4, 'H τ = 0.00 null control plots all 4 points');

      assert.match(seen.afterGuess.trueVal, /^(FLAT MINKOWSKI|CURVED \(DE SITTER\))$/);
      assert.match(seen.afterGuess.f2Val, /^0\.\d{5} \(\d[\d,]* pairs\)$/);
      assert.match(seen.afterGuess.compVal, /^(FLAT|CURVED) · (RIGHT|MISSED)$/);
      assert.match(seen.afterGuess.youVal, /^[01]\/1 \(/);
      assert.equal(seen.afterGuess.flatDisabled, true);

      assert.equal(seen.afterNewCloud.trueVal, 'HIDDEN');
      assert.equal(seen.afterNewCloud.f2Val, 'HIDDEN (GUESS FIRST)');
      assert.equal(seen.afterNewCloud.flatDisabled, false);

      assert.match(seen.afterReveal.trueVal, /^(FLAT MINKOWSKI|CURVED \(DE SITTER\))$/);
      assert.equal(seen.afterReveal.youVal, seen.afterGuess.youVal, 'Reveal does not alter visitor score');

      assert.match(seen.curv025[0], /^> 131,072 \(76\.5% max\)$/);
      assert.match(seen.curv025[1], /^NOT REACHED/);
      assert.match(seen.curv025[2], /reaches only 76\.5% at 131,072 dots/);

      assert.match(seen.curv200[0], /^219 \[182, 262\]$/);
      assert.match(seen.curv200[1], /^320 \(/);

      assert.equal(seen.afterReset, '0/0');
      assert.match(seen.theoremText, /singleOrder_identifies_finite_conformallyFlat_family/);
      assert.match(seen.theoremText, /singleOrder_identification_nonvacuity_and_controls/);
    }
  );
});
