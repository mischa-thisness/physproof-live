import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const wasmBytes = fs.readFileSync(path.join(PUB, 'lab_law.wasm'));
const w = (await WebAssembly.instantiate(wasmBytes)).instance.exports;

const near = (a, b, tol = 1e-12, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)} > ${tol})`);
};

/** Independent JS reference implementation of the finite-dimensional TPM work distribution. */
function referenceTPM(levels, beta, gap, theta, protocol) {
  const e0 = Array.from({ length: levels }, (_, i) => i);
  const e1 = Array.from({ length: levels }, (_, i) => i * gap);
  const w0 = e0.map((e) => Math.exp(-beta * e));
  const z0 = w0.reduce((a, b) => a + b, 0);
  const z1 = e1.reduce((a, e) => a + Math.exp(-beta * e), 0);
  const expNegBetaDf = z1 / z0;
  const deltaF = -Math.log(z1 / z0) / beta;
  const c2 = Math.cos(theta / 2) ** 2;
  const s2 = Math.sin(theta / 2) ** 2;

  const pairs = [];
  for (let n = 0; n < levels; n += 1) {
    const p0 = w0[n] / z0;
    for (let m = 0; m < levels; m += 1) {
      let trans;
      if (protocol === 1) {
        trans = m === 0 ? 1 : 0;
      } else if (levels === 2) {
        trans = n === m ? c2 : s2;
      } else {
        const tHi = (n >> 1) === (m >> 1) ? c2 : s2;
        const tLo = (n & 1) === (m & 1) ? c2 : s2;
        trans = tHi * tLo;
      }
      pairs.push({ n, m, work: e1[m] - e0[n], prob: p0 * trans });
    }
  }
  const probSum = pairs.reduce((a, p) => a + p.prob, 0);
  const meanWork = pairs.reduce((a, p) => a + p.prob * p.work, 0);
  const expWorkAvg = pairs.reduce((a, p) => a + p.prob * Math.exp(-beta * p.work), 0);
  const strictViol = pairs.filter((p) => p.work < deltaF - 1e-12).reduce((a, p) => a + p.prob, 0);
  const tail = (x) => pairs.filter((p) => p.work <= deltaF - x + 1e-12).reduce((a, p) => a + p.prob, 0);
  return { z0, z1, deltaF, expNegBetaDf, probSum, meanWork, expWorkAvg, strictViol, tail };
}

test('#lab/law: Wasm size cap and magic bytes', () => {
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'valid Wasm magic header');
  assert.ok(wasmBytes.length <= 25 * 1024, `lab_law.wasm is ${wasmBytes.length} B, limit is 25,600 B`);
});

test('#lab/law: exact pinned Hadamard witness matches JarzynskiTasakiEquality.lean', () => {
  const ref = referenceTPM(2, 1.0, 2.0, Math.PI / 2, 0);
  w.configure(2, 1.0, 2.0, Math.PI / 2, 0);

  near(w.z0(), ref.z0, 1e-14, 'Z0');
  near(w.z1(), ref.z1, 1e-14, 'Z1');
  near(w.delta_f(), ref.deltaF, 1e-14, 'ΔF');
  near(w.delta_f(), 0.1863336764752503, 1e-12, 'ΔF value');
  near(w.exp_neg_beta_df(), ref.expNegBetaDf, 1e-14, 'e^(-βΔF)');
  near(w.exact_prob_sum(), 1.0, 1e-14, 'prob sum');
  near(w.exact_exp_work_avg(), ref.z1 / ref.z0, 1e-14, '⟨e^(-W)⟩ = Z1/Z0');
  near(w.exact_exp_work_avg(), 0.8299965984314521, 1e-12, '⟨e^(-W)⟩ value');
  near(w.exact_mean_work(), 1 / (1 + Math.exp(-1)), 1e-14, '⟨W⟩ = p0(0)');
  near(w.exact_mean_work(), 0.7310585786300049, 1e-12, '⟨W⟩ value');
  assert.ok(w.delta_f() < w.exact_mean_work(), 'ΔF < ⟨W⟩');
  near(w.exact_strict_viol(), 0.5, 1e-14, 'P(W < ΔF) = 1/2');
  assert.ok(w.exact_tail(0.5) > 0, '0 < P(W ≤ ΔF - 1/2)');
  assert.ok(w.exact_tail(0.5) < w.tail_bound(0.5), 'P(W ≤ ΔF - 1/2) < exp(-1/2)');
  near(w.exact_tail(0.5), ref.tail(0.5), 1e-14, 'tail at x = 1/2');
  assert.equal(w.exact_max_tail_excess(), 0, 'tail never exceeds exp(-βx)');
});

test('#lab/law: pinned unconditional ground-state reset control breaks all three relations', () => {
  const ref = referenceTPM(2, 1.0, 2.0, Math.PI / 2, 1);
  w.configure(2, 1.0, 2.0, Math.PI / 2, 1);

  near(w.exact_prob_sum(), 1.0, 1e-14, 'reset prob sum = 1');
  near(w.exact_exp_work_avg(), 2 / ref.z0, 1e-14, 'reset ⟨e^(-W)⟩ = 2/Z0');
  assert.ok(Math.abs(w.exact_exp_work_avg() - ref.z1 / ref.z0) > 0.5, 'reset breaks Z1/Z0 equality');
  near(w.exact_mean_work(), ref.meanWork, 1e-14, 'reset ⟨W⟩');
  assert.ok(w.exact_mean_work() < w.delta_f(), 'reset breaks second law: ⟨W⟩ < ΔF');
  near(w.exact_strict_viol(), 1.0, 1e-14, 'reset violates on 100% of runs');
  near(w.exact_tail(0.1), 1.0, 1e-14, 'reset tail at x = 0.1 is 1');
  assert.ok(w.tail_bound(0.1) < w.exact_tail(0.1), 'exp(-0.1) < P(W ≤ ΔF - 0.1)');
  assert.ok(w.exact_max_tail_excess() > 0.15, 'positive tail excess under reset');
});

test('#lab/law: Wasm agrees with independent JS across 2-level and 4-level parameter grid', () => {
  for (const levels of [2, 4]) {
    for (const beta of [0.3, 1.0, 2.4]) {
      for (const gap of [0.5, 1.0, 2.0, 3.2]) {
        for (const theta of [0, Math.PI / 6, Math.PI / 2, (2 * Math.PI) / 3, Math.PI]) {
          for (const protocol of [0, 1]) {
            const ref = referenceTPM(levels, beta, gap, theta, protocol);
            w.configure(levels, beta, gap, theta, protocol);
            const tag = `d=${levels} β=${beta} g=${gap} θ=${theta.toFixed(2)} p=${protocol}`;
            near(w.z0(), ref.z0, 1e-12, `${tag} z0`);
            near(w.z1(), ref.z1, 1e-12, `${tag} z1`);
            near(w.delta_f(), ref.deltaF, 1e-12, `${tag} ΔF`);
            near(w.exact_prob_sum(), 1.0, 1e-12, `${tag} probSum`);
            near(w.exact_mean_work(), ref.meanWork, 1e-12, `${tag} meanW`);
            near(w.exact_exp_work_avg(), ref.expWorkAvg, 1e-12, `${tag} expW`);
            near(w.exact_strict_viol(), ref.strictViol, 1e-12, `${tag} strictViol`);
            for (const x of [0, 0.1, 0.5, 1.2]) {
              near(w.exact_tail(x), ref.tail(x), 1e-12, `${tag} tail(${x})`);
            }
            if (protocol === 0) {
              near(w.exact_exp_work_avg(), ref.expNegBetaDf, 1e-12, `${tag} unitary equality`);
              assert.ok(w.exact_mean_work() >= w.delta_f() - 1e-12, `${tag} unitary second law`);
              assert.equal(w.exact_max_tail_excess(), 0, `${tag} unitary tail bound`);
            } else {
              near(w.exact_exp_work_avg(), levels / ref.z0, 1e-12, `${tag} reset d/Z0`);
            }
          }
        }
      }
    }
  }
});

test('#lab/law: deterministic xoshiro256++ seeded replay and distinct seeds', () => {
  const snapshot = (seed, trials) => {
    w.configure(2, 1.0, 2.0, Math.PI / 2, 0);
    w.sample(trials, seed);
    const hits = [];
    for (let i = 0; i < w.bin_count(); i += 1) hits.push(w.bin_hits(i));
    return {
      hits,
      mean: w.emp_mean_work(),
      expW: w.emp_exp_work_avg(),
      viol: w.emp_viol_count(),
      trials: w.emp_trials(),
    };
  };
  const a1 = snapshot(20261231, 2000);
  const a2 = snapshot(20261231, 2000);
  const b1 = snapshot(20261232, 2000);
  const big = snapshot(20261231, 10000);

  assert.deepEqual(a1, a2, 'same seed produces identical replay');
  assert.notDeepEqual(a1.hits, b1.hits, 'new seed produces different counts');
  assert.equal(a1.hits.reduce((x, y) => x + y, 0), 2000);
  assert.equal(big.hits.reduce((x, y) => x + y, 0), 10000);
  assert.ok(Math.abs(big.viol / 10000 - 0.5) < 0.03, '10,000 tries track P(W < ΔF) = 1/2');
  assert.ok(Math.abs(big.mean - 0.7310585786) < 0.08, '10,000 tries track exact mean work');
});

test('#lab/law keeps to site hygiene, epistemic qualifiers, and plain-first rules', () => {
  for (const name of ['index.html', 'app.js']) {
    assert.ok(!text(name).includes('lab_law'), `${name} must not mention lab_law`);
  }
  const page = text('lab_law.js');
  const css = text('lab_law.css');
  assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(page), 'no inline styles, no innerHTML, no polling');
  assert.ok(!/^import /m.test(page), 'dynamic import only');
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css), 'clean OLED CSS');
  assert.match(page, /finite-dimensional isolated quantum systems/i);
  assert.match(page, /excludes open baths, measurement feedback, and black-hole horizons/i);
  assert.match(page, /COMPUTED IN WASM/);
  assert.match(page, /SIMULATED IN WASM/);
  assert.match(page, /Jarzynski/);
  assert.match(page, /Tasaki/);
  assert.match(page, /10\.1103\/PhysRevLett\.78\.2690/);
  assert.match(page, /cond-mat\/0009244/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
  assert.doesNotMatch(page, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|first (formal|machine|ever|proof)|ours as far as we know|PP-\d|—/i);
});

test('#lab/law in Chrome: plain intro first, zero Lean names on first screen, unitary vs reset, seeds', async (t) => {
  await visitLab(
    t,
    '#lab/law',
    `get('law-hist-chart')?.querySelector('.law-bar') && get('law-tail-chart')?.querySelector('.law-emp-tail')`,
    `
      const firstCard = document.querySelector('.law-root .lk-card');
      const firstBodyEl = firstCard.children[1];
      const details = get('law-theorems');
      const visibleOutsideDetails = () => {
        const clone = document.querySelector('.law-root').cloneNode(true);
        clone.querySelector('#law-theorems .law-details-body')?.remove();
        return clone.textContent;
      };
      const seen = {
        firstIsIntro: firstBodyEl.classList.contains('law-intro') && firstBodyEl.tagName === 'P',
        detailsClosed: !details.open,
        visibleText: visibleOutsideDetails(),
        initSeed: value('law-seed'),
        initViol: value('law-viol'),
        initTail: value('law-tail'),
        initRatio: value('law-ratio'),
        initMean: value('law-mean'),
        initStatus: value('law-status'),
        initBreachDots: get('law-tail-chart').querySelectorAll('.law-breach-dot').length,
      };
      await press('law-new-seed');
      seen.afterNewSeed = [value('law-seed'), value('law-viol')];
      await press('law-run-10000');
      seen.after10k = value('law-viol');
      await press('law-preset-reset');
      seen.reset = {
        tail: value('law-tail'),
        mean: value('law-mean'),
        ratio: value('law-ratio'),
        viol: value('law-viol'),
        status: value('law-status'),
        breachDots: get('law-tail-chart').querySelectorAll('.law-breach-dot').length,
      };
      await press('law-levels-4');
      seen.levels4Bins = get('law-hist-chart').querySelectorAll('.law-bar').length;
      await press('law-preset-witness');
      seen.backToWitness = [value('law-tail'), get('law-tail-chart').querySelectorAll('.law-breach-dot').length];
      details.open = true;
      await frames();
      seen.theoremText = details.textContent;
      details.open = false;
      await frames();
      return seen;
    `,
    (seen) => {
      assert.equal(seen.firstIsIntro, true, 'plain intro paragraph must be first');
      assert.equal(seen.detailsClosed, true, 'theorem declarations collapsed by default');
      for (const leanId of ['jarzynski_tasaki_equality_second_law_and_tail', 'jarzynski_two_level_witness_and_controls', 'groundResetChannel', 'CPTPMap.ofUnitary', 'tpmViolationTailProb']) {
        assert.ok(!seen.visibleText.includes(leanId), `first screen must not show Lean identifier ${leanId}`);
      }
      assert.equal(seen.initSeed, 'SEED 20261231');
      assert.match(seen.initViol, /\/2,000\)/);
      assert.equal(seen.initTail, '≤ e^(−βx)');
      assert.equal(seen.initBreachDots, 0);
      assert.equal(seen.afterNewSeed[0], 'SEED 20261232');
      assert.match(seen.after10k, /\/10,000\)/);
      assert.match(seen.reset.tail, /^BROKEN \(\+/);
      assert.equal(seen.reset.breachDots, 1, 'ground-state reset shows tail breach marker');
      assert.match(seen.reset.viol, /^100\.0%/);
      assert.match(seen.reset.status, /Unconditional ground-state reset breaks isolation/);
      assert.ok(seen.levels4Bins >= 4, '4-level system draws multiple work bars');
      assert.deepEqual(seen.backToWitness, ['≤ e^(−βx)', 0]);
      assert.match(seen.theoremText, /jarzynski_tasaki_equality_second_law_and_tail/);
      assert.match(seen.theoremText, /jarzynski_two_level_witness_and_controls/);
    }
  );
});
