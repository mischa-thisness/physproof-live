import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const wasmBytes = fs.readFileSync(path.join(PUB, 'lab_tent.wasm'));
const w = (await WebAssembly.instantiate(wasmBytes)).instance.exports;

const near = (a, b, tol = 1e-12, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)} > ${tol})`);
};

/**
 * Independent pure-JS complex Hermitian Jacobi eigensolver (distinct algorithm from
 * Wasm's Householder tridiagonalization + implicit QL) to cross-check reduced density
 * matrix spectra, purity, and von Neumann entropy from a state vector `psi`.
 */
function referenceCutSpectrum(psiRe, psiIm, m, n) {
  if (m <= 1 || n <= 1) {
    return { eigenvalues: [1], purity: 1, entropy: 0 };
  }
  const r = Math.min(m, n);
  const ar = Array.from({ length: r }, () => new Float64Array(r));
  const ai = Array.from({ length: r }, () => new Float64Array(r));

  if (m <= n) {
    for (let a = 0; a < m; a += 1) {
      for (let b = a; b < m; b += 1) {
        let gr = 0;
        let gi = 0;
        for (let j = 0; j < n; j += 1) {
          const xa = a * n + j;
          const xb = b * n + j;
          gr += psiRe[xa] * psiRe[xb] + psiIm[xa] * psiIm[xb];
          gi += psiIm[xa] * psiRe[xb] - psiRe[xa] * psiIm[xb];
        }
        ar[a][b] = gr;
        ai[a][b] = a === b ? 0 : gi;
        ar[b][a] = gr;
        ai[b][a] = a === b ? 0 : -gi;
      }
    }
  } else {
    for (let a = 0; a < n; a += 1) {
      for (let b = a; b < n; b += 1) {
        let gr = 0;
        let gi = 0;
        for (let i = 0; i < m; i += 1) {
          const xa = i * n + a;
          const xb = i * n + b;
          gr += psiRe[xa] * psiRe[xb] + psiIm[xa] * psiIm[xb];
          gi += psiRe[xa] * psiIm[xb] - psiIm[xa] * psiRe[xb];
        }
        ar[a][b] = gr;
        ai[a][b] = a === b ? 0 : gi;
        ar[b][a] = gr;
        ai[b][a] = a === b ? 0 : -gi;
      }
    }
  }

  let purity = 0;
  for (let a = 0; a < r; a += 1) {
    purity += ar[a][a] * ar[a][a];
    for (let b = a + 1; b < r; b += 1) {
      purity += 2 * (ar[a][b] * ar[a][b] + ai[a][b] * ai[a][b]);
    }
  }

  // Complex Hermitian Jacobi sweeps: zero A[p][q] using a 2x2 unitary U(p, q)
  for (let sweep = 0; sweep < 40; sweep += 1) {
    let maxOff = 0;
    for (let p = 0; p < r; p += 1) {
      for (let q = p + 1; q < r; q += 1) {
        const mag = Math.hypot(ar[p][q], ai[p][q]);
        if (mag > maxOff) maxOff = mag;
        if (mag <= 1e-16) continue;

        const pr = ar[p][q] / mag;
        const pi = ai[p][q] / mag;
        const app = ar[p][p];
        const aqq = ar[q][q];
        const tau = (aqq - app) / (2 * mag);
        const t = tau >= 0 ? 1 / (tau + Math.hypot(1, tau)) : -1 / (-tau + Math.hypot(1, tau));
        const c = 1 / Math.hypot(1, t);
        const s = t * c;
        // Phase-shifted s: sr + i si = s * (pr + i pi)
        const sr = s * pr;
        const si = s * pi;

        ar[p][p] = app - t * mag;
        ar[q][q] = aqq + t * mag;
        ar[p][q] = 0;
        ai[p][q] = 0;
        ar[q][p] = 0;
        ai[q][p] = 0;

        for (let k = 0; k < r; k += 1) {
          if (k === p || k === q) continue;
          const kpr = ar[k][p];
          const kpi = ai[k][p];
          const kqr = ar[k][q];
          const kqi = ai[k][q];
          // A'[k,p] = c * A[k,p] - (sr - i si) * A[k,q]
          const npr = c * kpr - (sr * kqr + si * kqi);
          const npi = c * kpi - (sr * kqi - si * kqr);
          // A'[k,q] = (sr + i si) * A[k,p] + c * A[k,q]
          const nqr = (sr * kpr - si * kpi) + c * kqr;
          const nqi = (sr * kpi + si * kpr) + c * kqi;
          ar[k][p] = npr;
          ai[k][p] = npi;
          ar[p][k] = npr;
          ai[p][k] = -npi;
          ar[k][q] = nqr;
          ai[k][q] = nqi;
          ar[q][k] = nqr;
          ai[q][k] = -nqi;
        }
      }
    }
    if (maxOff <= 1e-15) break;
  }

  const eigenvalues = Array.from({ length: r }, (_, i) => ar[i][i]).sort((a, b) => b - a);
  let entropy = 0;
  for (const lam of eigenvalues) {
    if (lam > 1e-15) entropy -= lam * Math.log(lam);
  }
  return { eigenvalues, purity, entropy };
}

function referencePageFormula(m, n) {
  if (m <= 1 || n <= 1) return 0;
  const p = Math.min(m, n);
  const q = Math.max(m, n);
  let sum = 0;
  for (let j = p * q; j > q; j -= 1) sum += 1 / j;
  return sum - (p - 1) / (2 * q);
}

test('#lab/tent: Wasm size cap, magic bytes, and zero leaked host paths', () => {
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'valid Wasm magic header');
  assert.ok(wasmBytes.length <= 25 * 1024, `lab_tent.wasm is ${wasmBytes.length} B, limit is 25,600 B`);
  const ascii = wasmBytes.toString('latin1');
  assert.ok(!/\/(home|Users)\//i.test(ascii), 'no local host paths embedded in Wasm');
});

test('#lab/tent: exact analytic formulas match HaarRandomStatePurity.lean and PageCurveTentBounds.lean witnesses', () => {
  // HaarRandomStatePurity witnesses
  near(w.haar_mean_purity(2, 2), 4 / 5, 1e-15, 'Fin 2 x Fin 2 mean purity');
  assert.ok(w.haar_mean_purity(2, 2) < 1, '4/5 < 1');
  near(w.haar_mean_purity(2, 4), 2 / 3, 1e-15, 'Fin 2 x Fin 4 mean purity');
  near(w.haar_mean_purity(1, 32), 1, 1e-15, 'Fin 1 x Fin 32 boundary purity');
  near(w.haar_mean_purity(32, 1), 1, 1e-15, 'Fin 32 x Fin 1 boundary purity');

  // PageCurveTentBounds witnesses
  // 2 x 2
  near(w.sharp_lower_bound(2, 2), Math.log(5 / 4), 1e-14, '2x2 sharp lower = ln(5/4)');
  near(w.tent_upper_bound(2, 2), Math.log(2), 1e-14, '2x2 upper = ln 2');
  near(w.page_exact_formula(2, 2), 1 / 3, 1e-14, '2x2 Page formula = 1/3');
  assert.ok(w.sharp_lower_bound(2, 2) < w.page_exact_formula(2, 2) && w.page_exact_formula(2, 2) < w.tent_upper_bound(2, 2));

  // 2 x 32 and 32 x 2
  const expected2x32 = Math.log(2) - Math.log(1 + 3 / 65);
  near(w.sharp_lower_bound(2, 32), expected2x32, 1e-14, '2x32 sharp lower');
  near(w.sharp_lower_bound(32, 2), expected2x32, 1e-14, '32x2 sharp lower symmetry');
  assert.ok(w.sharp_lower_bound(2, 32) > Math.log(2) - 46 / 1000, '2x32 > ln 2 - 46/1000');
  near(w.page_exact_formula(2, 32), referencePageFormula(2, 32), 1e-14, '2x32 Page formula');
  near(w.page_exact_formula(32, 2), w.page_exact_formula(2, 32), 1e-14, '32x2 Page symmetry');

  // 8 x 8
  near(w.tent_lower_bound(8, 8), Math.log(8) - Math.log(2), 1e-14, '8x8 tent lower');
  assert.ok(w.tent_lower_bound(8, 8) > Math.log(2), 'ln 8 - ln 2 > ln 2');
  near(w.sharp_lower_bound(8, 8), Math.log(65 / 16), 1e-14, '8x8 sharp lower');
  near(w.tent_upper_bound(8, 8), Math.log(8), 1e-14, '8x8 upper');

  // Ordering across all N in 6..10 and all cuts k = 0..N
  for (let nq = 6; nq <= 10; nq += 1) {
    for (let k = 0; k <= nq; k += 1) {
      const m = 1 << k;
      const n = 1 << (nq - k);
      const tLo = w.tent_lower_bound(m, n);
      const sLo = w.sharp_lower_bound(m, n);
      const pg = w.page_exact_formula(m, n);
      const up = w.tent_upper_bound(m, n);
      near(pg, referencePageFormula(m, n), 1e-13, `Page N=${nq} k=${k}`);
      assert.ok(tLo <= sLo + 1e-14, `tent_lower <= sharp_lower at ${m}x${n}`);
      assert.ok(sLo <= pg + 1e-14, `sharp_lower <= page at ${m}x${n}`);
      assert.ok(pg <= up + 1e-14, `page <= upper at ${m}x${n}`);
      near(sLo, -Math.log(w.haar_mean_purity(m, n)), 1e-13, `sharp lower = -ln(Haar purity) at ${m}x${n}`);
    }
  }
});

test('#lab/tent: Wasm Householder-QL eigenspectrum, purity, and entropy match independent JS Jacobi solver', () => {
  for (const nq of [6, 7, 8, 9, 10]) {
    const seed = 20270100 + nq;
    w.configure_and_run(nq, 1, seed, 0);
    const dim = 1 << nq;
    const psiRe = new Float64Array(dim);
    const psiIm = new Float64Array(dim);
    let norm2 = 0;
    for (let i = 0; i < dim; i += 1) {
      psiRe[i] = w.state_re(i);
      psiIm[i] = w.state_im(i);
      norm2 += psiRe[i] * psiRe[i] + psiIm[i] * psiIm[i];
    }
    near(norm2, 1.0, 1e-13, `N=${nq} state normalized`);

    const cutsToCheck = nq <= 8 ? [...Array(nq + 1).keys()] : [0, 1, 2, nq >> 1, nq - 2, nq - 1, nq];
    for (const k of cutsToCheck) {
      const m = 1 << k;
      const n = 1 << (nq - k);
      const r = Math.min(m, n);
      const ref = referenceCutSpectrum(psiRe, psiIm, m, n);
      near(w.cut_purity_mean(k), ref.purity, 1e-12, `N=${nq} k=${k} purity`);
      near(w.cut_entropy_mean(k), ref.entropy, 1e-12, `N=${nq} k=${k} entropy`);

      let eigSum = 0;
      let eigSq = 0;
      for (let j = 0; j < r; j += 1) {
        const lam = w.cut_eig(k, j);
        eigSum += lam;
        eigSq += lam * lam;
        near(lam, ref.eigenvalues[j], 1e-12, `N=${nq} k=${k} eig[${j}]`);
      }
      near(eigSum, 1.0, 1e-12, `N=${nq} k=${k} trace(rho) = 1`);
      near(eigSq, ref.purity, 1e-12, `N=${nq} k=${k} sum(lam^2) = tr(rho^2)`);
    }
  }
});

test('#lab/tent: deterministic seed replay, distinct seeds, and product-state control', () => {
  const snapshot = (nq, draws, seed, mode) => {
    w.configure_and_run(nq, draws, seed, mode);
    const ent = [];
    const pur = [];
    for (let k = 0; k <= nq; k += 1) {
      ent.push(w.cut_entropy_mean(k));
      pur.push(w.cut_purity_mean(k));
    }
    return { ent, pur };
  };

  const r1 = snapshot(8, 8, 20270101, 0);
  const r2 = snapshot(8, 8, 20270101, 0);
  const r3 = snapshot(8, 8, 20270102, 0);
  assert.deepEqual(r1, r2, 'same seed produces identical replay');
  assert.notEqual(r1.ent[4], r3.ent[4], 'different seed produces distinct draw');

  // Product-state control across N = 6..10
  for (let nq = 6; nq <= 10; nq += 1) {
    w.configure_and_run(nq, 1, 20270101, 1);
    for (let k = 0; k <= nq; k += 1) {
      assert.equal(w.cut_entropy_mean(k), 0, `product state S = 0 at N=${nq} k=${k}`);
      assert.equal(w.cut_purity_mean(k), 1, `product state purity = 1 at N=${nq} k=${k}`);
      assert.equal(w.cut_eig(k, 0), 1, `product state top eigenvalue = 1 at N=${nq} k=${k}`);
      for (let j = 1; j < w.cut_rank(k); j += 1) {
        assert.equal(w.cut_eig(k, j), 0, `product state eig[${j}] = 0 at N=${nq} k=${k}`);
      }
      if (k > 0 && k < nq) {
        assert.ok(w.cut_entropy_mean(k) < w.cut_sharp_lower(k), `product control breaks sharp lower at N=${nq} k=${k}`);
      }
    }
  }

  // Ensemble average convergence check at N = 6 (64 draws)
  w.configure_and_run(6, 64, 20270101, 0);
  for (let k = 1; k <= 5; k += 1) {
    const s = w.cut_entropy_mean(k);
    const p = w.cut_purity_mean(k);
    assert.ok(Math.abs(s - w.cut_page_ref(k)) < 0.08, `64-draw mean tracks Page at N=6 k=${k}`);
    assert.ok(Math.abs(p - w.cut_haar_purity(k)) < 0.04, `64-draw purity tracks Haar mean at N=6 k=${k}`);
  }
});

test('#lab/tent keeps to site hygiene, epistemic qualifiers, and plain-first rules', () => {
  for (const name of ['index.html', 'app.js']) {
    assert.ok(!text(name).includes('lab_tent'), `${name} must not mention lab_tent`);
  }
  const page = text('lab_tent.js');
  const css = text('lab_tent.css');
  assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(page), 'no inline styles, no innerHTML, no polling');
  assert.ok(!/^import /m.test(page), 'dynamic import only');
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css), 'clean OLED CSS');
  assert.match(page, /Nothing here is about gravity/i);
  assert.match(page, /nothing proves that black holes do this/i);
  assert.match(page, /COMPUTED IN WASM/);
  assert.match(page, /SIMULATED IN WASM/);
  assert.match(page, /Lubkin/);
  assert.match(page, /Page/);
  assert.match(page, /Foong/);
  assert.match(page, /10\.1063\/1\.523763/);
  assert.match(page, /10\.1103\/PhysRevLett\.71\.1291/);
  assert.match(page, /10\.1103\/PhysRevLett\.71\.3743/);
  assert.match(page, /10\.1103\/PhysRevLett\.72\.1148/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
  assert.doesNotMatch(page, /\bnovel\b|\bnew result\b|\bunique\b|breakthrough|first (formal|machine|ever|proof)|ours as far as we know|PP-\d|—/i);
});

test('#lab/tent in Chrome: plain intro first, zero Lean names on first screen, cuts, controls, seeds', async (t) => {
  await visitLab(
    t,
    '#lab/tent',
    `get('tent-curve-chart')?.querySelector('.tent-sample-dot') && get('tent-aux-chart')?.querySelector('.tent-sample-dot')`,
    `
      const firstCard = document.querySelector('.tent-root .lk-card');
      const firstBodyEl = firstCard.children[1];
      const details = get('tent-theorems');
      const visibleOutsideDetails = () => {
        const clone = document.querySelector('.tent-root').cloneNode(true);
        clone.querySelector('#tent-theorems .tent-details-body')?.remove();
        return clone.textContent;
      };
      const seen = {
        firstIsIntro: firstBodyEl.classList.contains('tent-intro') && firstBodyEl.tagName === 'P',
        detailsClosed: !details.open,
        visibleText: visibleOutsideDetails(),
        initSeed: value('tent-seed'),
        initK: value('tent-k-val'),
        initEnt: value('tent-entropy'),
        initPurity: value('tent-purity'),
        initDots: get('tent-curve-chart').querySelectorAll('.tent-sample-dot').length,
        initStatus: value('tent-status'),
      };
      // Check honest single-draw dip below sharp lower at N = 6, k = 1, 1 draw, seed 20270101
      await press('tent-qubits-6');
      const slider = get('tent-k');
      slider.value = '1';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await frames();
      seen.singleDrawDip = [value('tent-check'), value('tent-status')];
      // Restore N = 8, k = 4 before testing new seed and other controls
      await press('tent-qubits-8');
      slider.value = '4';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await frames();
      await press('tent-new-seed');
      seen.afterNewSeed = [value('tent-seed'), value('tent-entropy')];
      await press('tent-qubits-10');
      seen.qubits10Dots = get('tent-curve-chart').querySelectorAll('.tent-sample-dot').length;
      await press('tent-draws-24');
      seen.draws24Ent = value('tent-entropy');
      await press('tent-units-bits');
      seen.bitsEnt = value('tent-entropy');
      await press('tent-view-spectrum');
      seen.specBars = get('tent-aux-chart').querySelectorAll('.tent-spec-bar').length;
      await press('tent-view-purity');
      await press('tent-preset-control');
      seen.control = {
        ent: value('tent-entropy'),
        purity: value('tent-purity'),
        check: value('tent-check'),
        status: value('tent-status'),
      };
      await press('tent-preset-witness');
      seen.witness = {
        kVal: value('tent-k-val'),
        dots: get('tent-curve-chart').querySelectorAll('.tent-sample-dot').length,
        status: value('tent-status'),
      };
      slider.value = '0';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      await frames();
      seen.boundary = [value('tent-check'), value('tent-entropy'), value('tent-purity')];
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
      for (const leanId of [
        'haar_average_purity_eq',
        'haar_purity_exists_measure_and_witnesses',
        'haar_average_entropy_tent_bounds',
        'page_tent_witnesses_and_controls',
        'IsUnitaryInvariant',
        'Measure.dirac',
        'Ket.basis',
        'MState.pure',
        'traceRight',
        'HaarRandomStatePurity',
        'PageCurveTentBounds',
        'applyUnitary',
      ]) {
        assert.ok(!seen.visibleText.includes(leanId), `first screen must not show Lean identifier ${leanId}`);
      }
      assert.equal(seen.initSeed, 'SEED 20270101');
      assert.match(seen.initK, /k = 4 of 8 outside \(m = 16, n = 16\)/);
      assert.equal(seen.initDots, 9);
      assert.match(seen.initEnt, /nats$/);
      assert.equal(seen.singleDrawDip[0], 'IN BAND (DRAW DIP)');
      assert.match(seen.singleDrawDip[1], /dipping below the mean purity-deficit lower bound .* finite-sample scatter/);
      assert.equal(seen.afterNewSeed[0], 'SEED 20270102');
      assert.equal(seen.qubits10Dots, 11, 'N = 10 plots 11 cut points (k = 0..10)');
      assert.match(seen.draws24Ent, /±.*nats$/);
      assert.match(seen.bitsEnt, /bits$/);
      assert.equal(seen.specBars, 16, 'N = 10, k = 4 has rank min(16, 64) = 16 spectrum bars');
      assert.match(seen.control.ent, /^0\.000/);
      assert.match(seen.control.purity, /^1\.000 vs /);
      assert.equal(seen.control.check, 'BELOW BAND (CONTROL)');
      assert.match(seen.control.status, /Product-state control breaks unitary invariance/);
      assert.match(seen.witness.kVal, /k = 1 of 6 outside \(m = 2, n = 32\)/);
      assert.equal(seen.witness.dots, 7);
      assert.match(seen.witness.status, /2×32 match a pinned 6-qubit Lean witness/);
      assert.deepEqual(seen.boundary, ['EXACT BOUNDARY', '0.000 nats', '1.000 vs 1.000']);
      assert.match(seen.theoremText, /haar_average_purity_eq/);
      assert.match(seen.theoremText, /haar_average_entropy_tent_bounds/);
      assert.match(seen.theoremText, /page_tent_witnesses_and_controls/);
    }
  );
});
