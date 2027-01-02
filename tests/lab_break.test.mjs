import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { ASSUMPTIONS, BREAK_META, DECAY_FIELDS, RANGE3_GAPS, RANGE3_MODELS, RANGE3_UNSAT_COUNT, SYSTEMS } from '../public/break_data.js';
import { CARDS } from '../public/lab_cards.js';
import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const wasmBytes = fs.readFileSync(path.join(PUB, 'lab_break.wasm'));
const w = (await WebAssembly.instantiate(wasmBytes)).instance.exports;

const near = (a, b, tol = 1e-11, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)} > ${tol})`);
};

/** Independent JS OLS fit y = intercept + slope * u. */
function refOls(us, ys) {
  const n = us.length;
  const mu = us.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i += 1) {
    const du = us[i] - mu;
    const dy = ys[i] - my;
    sxx += du * du;
    sxy += du * dy;
    syy += dy * dy;
  }
  if (sxx <= 1e-30) return { intercept: my, slope: 0, r2: syy <= 1e-30 ? 1 : 0 };
  const slope = sxy / sxx;
  const intercept = my - slope * mu;
  let rss = 0;
  for (let i = 0; i < n; i += 1) {
    const r = ys[i] - (intercept + slope * us[i]);
    rss += r * r;
  }
  return { intercept, slope, r2: syy <= 1e-30 ? 1 : 1 - rss / syy };
}

function refBasis(L, basisKind, ringN) {
  if (basisKind === 0) return 1;
  if (basisKind === 1) return Math.log(L);
  if (basisKind === 2) return L;
  if (basisKind === 3) return Math.sqrt(L);
  if (basisKind === 4) return Math.log((ringN / Math.PI) * Math.sin((Math.PI * L) / ringN));
  return Math.log(L);
}

function writeBuf(ptr, arr) {
  new Float64Array(w.memory.buffer, ptr, arr.length).set(arr);
}

test('#lab/break: Wasm size cap, magic header, and elementary math accuracy', () => {
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'valid Wasm magic header');
  assert.ok(wasmBytes.length <= 25 * 1024, `lab_break.wasm is ${wasmBytes.length} B, limit is 25,600 B`);
  for (const x of [0.001, 0.25, 1.0, 2.718281828, 16.0, 2048.0]) {
    near(w.ln_f64(x), Math.log(x), 1e-13, `ln_f64(${x})`);
  }
  for (const x of [-15.0, -2.5, 0.0, 1.0, 8.5]) {
    near(w.exp_f64(x), Math.exp(x), 1e-12 * Math.max(1, Math.exp(x)), `exp_f64(${x})`);
  }
  for (const x of [0.0, 0.1, Math.PI / 6, Math.PI / 2, Math.PI * 0.75, 2.9]) {
    near(w.sin_f64(x), Math.sin(x), 1e-13, `sin_f64(${x})`);
  }
  assert.equal(w.boundary_cells(3, 16, 0), 6 * 16 * 16);
  assert.equal(w.boundary_cells(2, 24, 0), 4 * 24);
  assert.equal(w.boundary_cells(1, 128, 0), 2);
  assert.equal(w.boundary_cells(1, 128, 1), 1);
  assert.equal(w.bulk_cells(3, 16), 4096);
});

test('#lab/break: Wasm curve regression & interpolation match independent JS across all 12 lattice systems', () => {
  assert.equal(BREAK_META.kernel_authority, 0);
  assert.equal(ASSUMPTIONS.length, 5);
  assert.equal(SYSTEMS.length, 12, '4 controls + 8 climbing families');
  assert.equal(SYSTEMS.filter((s) => s.group === 'control').length, 4);
  assert.equal(SYSTEMS.filter((s) => s.group === 'breaker').length, 8);

  for (const s of SYSTEMS) {
    const n = s.sizes.length;
    writeBuf(w.x_buf_ptr(), s.sizes);
    writeBuf(w.y0_buf_ptr(), s.perWall);
    w.analyze_curve(n, s.basisKind, s.ringN);

    const us = s.sizes.map((L) => refBasis(L, s.basisKind, s.ringN));
    const ref = refOls(us, s.perWall);
    near(w.fit_intercept(), ref.intercept, 1e-11, `${s.id} intercept`);
    near(w.fit_slope(), ref.slope, 1e-11, `${s.id} slope`);
    near(w.fit_r2(), ref.r2, 1e-11, `${s.id} r2`);

    near(w.interp_curve(n, s.sizes[0], s.logX), s.perWall[0], 1e-12, `${s.id} start interp`);
    near(w.interp_curve(n, s.sizes[n - 1], s.logX), s.perWall[n - 1], 1e-12, `${s.id} end interp`);
    const midL = s.sizes[Math.floor(n / 2)];
    near(w.interp_curve(n, midL, s.logX), s.perWall[Math.floor(n / 2)], 1e-12, `${s.id} exact knot interp`);
  }

  // Spot-check uneven-bond naive 64-bit cliff vs 70+ digit exact value at L = 64 and L = 128
  const rainbow = SYSTEMS.find((s) => s.id === 'f2_rainbow');
  const idx64 = rainbow.sizes.indexOf(64);
  const idx128 = rainbow.sizes.indexOf(128);
  near(rainbow.variants[0].perWall[idx64], 7.498048, 1e-6, 'uneven-bond 70-digit L=64');
  near(rainbow.variants[1].perWall[idx64], 5.971118, 1e-6, 'uneven-bond naive 64-bit L=64');
  assert.ok(rainbow.variants[0].perWall[idx128] - rainbow.variants[1].perWall[idx128] > 8.2, '64-bit loses >8.2 nats at L=128');
});

test('#lab/break: Wasm range-3 regression & 3D slab fading match independent JS', () => {
  const unsatGaps = RANGE3_GAPS.slice(0, RANGE3_UNSAT_COUNT);
  for (const m of RANGE3_MODELS) {
    for (const cap of ['0.5x', '1x', '2x']) {
      const ys = m.caps[cap].slice(0, RANGE3_UNSAT_COUNT);
      writeBuf(w.x_buf_ptr(), unsatGaps);
      writeBuf(w.y0_buf_ptr(), ys);
      w.analyze_cap_gap(RANGE3_UNSAT_COUNT);
      const ref = refOls(unsatGaps.map((g) => -Math.log(g)), ys);
      near(w.cg_slope(), ref.slope, 1e-11, `${m.id} ${cap} slope`);
      near(w.cg_r2(), ref.r2, 1e-11, `${m.id} ${cap} r2`);
    }
  }
  const f2d = RANGE3_MODELS.find((m) => m.id === 'fermion_2d');
  assert.ok(f2d.chernCaps['1x'][0] > f2d.caps['1x'][0], 'Chern leads at gap = 1.0');
  assert.ok(f2d.caps['1x'][4] > f2d.chernCaps['1x'][4], 'Inversion-even overtakes at gap = 0.0625');

  for (const f of DECAY_FIELDS) {
    for (const [tk, tv] of Object.entries(f.tiers)) {
      const n = tv.d.length;
      writeBuf(w.x_buf_ptr(), tv.d);
      writeBuf(w.y0_buf_ptr(), tv.series[0]);
      writeBuf(w.y1_buf_ptr(), tv.series[1]);
      writeBuf(w.y2_buf_ptr(), tv.series[2]);
      w.analyze_decay_tier(n, f.mode);

      let maxSp = 0;
      for (let i = 0; i < n; i += 1) {
        const vals = [tv.series[0][i], tv.series[1][i], tv.series[2][i]];
        const mx = Math.max(...vals);
        const mn = Math.min(...vals);
        maxSp = Math.max(maxSp, (mx - mn) / mx);
      }
      near(w.decay_max_ptwise_spread(), maxSp, 1e-11, `${f.id}/${tk} spread`);

      if (f.id === 'scalar_m0' && tk === 't1') assert.ok(maxSp > 0.25);
      if (f.id === 'scalar_m0' && tk === 't2') assert.ok(maxSp < 0.07);
      if (f.id === 'scalar_m05' && tk === 't2') assert.ok(maxSp < 0.10);
      if (f.id === 'dirac_m0' && tk === 't2') assert.ok(maxSp > 0.29);
      if (f.id === 'dirac_m0' && tk === 't3') assert.ok(maxSp < 0.13);
      if (f.id === 'dirac_m0' && tk === 'odd') assert.ok(maxSp < 0.13);
      if (f.id === 'dirac_m05' && tk === 't2') assert.ok(maxSp > 0.32);
      if (f.id === 'dirac_m05' && tk === 'odd') {
        assert.ok(maxSp < 0.15);
        assert.ok(w.decay_r2(0) < 0.990, `massive Dirac odd grid a=1/3 pure-exp R^2 = ${w.decay_r2(0)} < 0.990`);
      }
    }
  }
});

test('#lab/break keeps strict hygiene, computed card class, label 32, zero verified on computed data, and live Lean links', () => {
  for (const name of ['index.html', 'app.js']) {
    assert.ok(!text(name).includes('lab_break'), `${name} must not mention lab_break (+0 B cold boot)`);
  }
  const page = text('lab_break.js');
  const dataFile = text('break_data.js');
  const css = text('lab_break.css');
  const labJs = text('lab.js');
  const cardText = JSON.stringify(CARDS.break);

  // Label 32 and computed card class (status = 'none', grade = '', no LEAN fact)
  assert.match(labJs, /key: 'break', label: '32 WHERE THE AREA RULE BREAKS'/);
  assert.equal(CARDS.break[4], 'none', 'break card uses computed (NO LEAN PROOF) status');
  assert.equal(CARDS.break[5], '', 'break card has empty grade');
  assert.equal('LEAN' in CARDS.break[6], false, 'break card has no LEAN row');

  for (const [label, src] of [['lab_break.js', page], ['break_data.js', dataFile]]) {
    assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(src), `${label}: strict CSP, no inline styles or innerHTML`);
    assert.ok(!/^import /m.test(src), `${label}: dynamic ?v= import only`);
    const banned = /AREA-\d|LAB-\d|\br8-|\bRound 8\b|\bForge\b|\bfirst\b|\bnew (?!URL\(|Float64Array|Map|J\. Phys\.)|\bnovel\b|\bunique\b|breakthrough|AI discovered|gravity from information|spacetime emerges|\bpromising\b|PP-\d|pending landing|\bverified\b|—/i;
    assert.doesNotMatch(src, banned, `${label}: zero banned words, pending landing, verified-on-computed, or em-dash`);
  }
  assert.ok(/kit\.sources\(\[/.test(page), 'wires kit.sources([ hover chips on one line');
  assert.ok(css.includes('#000000') && !/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css), 'clean OLED CSS');
  assert.match(page, /A lattice of springs or fermions is not spacetime/);
  assert.match(cardText, /lattice of springs or fermions is not spacetime/);
  assert.match(page, /growth seen up to size L/);
  assert.match(page, /no growth above area seen up to size L/);
  assert.match(page, /HarmonicLatticeAreaLawND/);
  assert.match(page, /GaplessBundle3DAreaViolation/);
  assert.match(page, /chains that don’t touch/);
  assert.match(dataFile, /\+52\.8%/);
  assert.match(dataFile, /0\.885 to 1\.351/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
});

test('#lab/break in Chrome: visible notice fits phone screen, zero shop talk, real 5 Lean links, slider & switches', async (t) => {
  await visitLab(
    t,
    '#lab/break',
    `get('bk-curve-svg')?.querySelector('.bk-pt-main, .bk-pt-settle') && get('bk-r3-svg')?.querySelector('.bk-line-main') && get('bk-decay-svg')?.querySelector('.bk-line-s2')`,
    `
      const details = get('bk-theorems');
      const notice = get('bk-spacetime-notice');
      const visibleOutsideDetails = () => {
        const clone = document.querySelector('.bk-root').cloneNode(true);
        clone.querySelector('#bk-theorems .bk-details-body')?.remove();
        return clone.textContent;
      };
      const noticeRect = notice.getBoundingClientRect();
      const seen = {
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        noticeVisible: notice.offsetHeight > 0 && !notice.closest('details'),
        noticeBottom: Math.round(noticeRect.bottom),
        noticeText: notice.textContent,
        detailsClosed: !details.open,
        visibleText: visibleOutsideDetails(),
        initPerWall: value('bk-perwall'),
        initOutcome: value('bk-outcome'),
        initShare: value('bk-assume-share'),
        initCell: value('bk-assume-cell'),
      };

      // Both labels above the curve share one line: for every system there is a gap between them.
      seen.labelGaps = [];
      for (const b of document.querySelectorAll('button[id^="bk-sys-"]')) {
        await press(b.id);
        const labels = [...get('bk-curve-svg').querySelectorAll('text')];
        const [unit, tag] = [/^per (wall )?cell/, /^(CLIMBS|FLATTENS) /].map((s) => labels.find((n) => s.test(n.textContent)).getBoundingClientRect());
        seen.labelGaps.push([b.id, Math.round(tag.left - unit.right)]);
      }

      // Switch to flat control (3D massless springs) and verify flattening
      await press('bk-sys-nc_boson3d');
      seen.ncBoson = {
        perWall: value('bk-perwall'),
        outcome: value('bk-outcome'),
        share: value('bk-assume-share'),
      };

      // Move box-size slider to SMALLEST
      await press('bk-min-l');
      seen.ncMinL = [value('bk-slider-val'), value('bk-perwall')];

      // Switch to uneven-bond chain and toggle plain 64-bit broken run
      await press('bk-sys-f2_rainbow');
      seen.f2Exact = [value('bk-perwall'), value('bk-outcome')];
      await press('bk-var-fp64');
      seen.f2Fp64 = [value('bk-perwall'), value('bk-outcome')];

      // Switch to heated 3D springs (isolates cell cap alone)
      await press('bk-sys-f5_thermal');
      seen.f5Assumptions = [
        value('bk-assume-share'),
        value('bk-assume-cell'),
        value('bk-assume-bend'),
        value('bk-assume-shift'),
        value('bk-assume-turn'),
      ];

      // Switch Range-3 to 2D fermions at base limit, gap 1.0 vs 0.0625
      await press('bk-r3m-fermion_2d');
      await press('bk-r3g-0');
      seen.r3Gap1 = [value('bkr3-sigma'), value('bkr3-ratio')];
      await press('bk-r3g-4');
      seen.r3Gap0625 = [value('bkr3-sigma'), value('bkr3-ratio')];

      // Switch 3D slab fading to Massless Dirac finer (FAIL) -> finest (PASS) -> Fresh odd (PASS)
      await press('bk-df-dirac_m0');
      seen.diracT2 = [value('bkd-spread'), value('bkd-verdict')];
      await press('bk-dt-t3');
      seen.diracT3 = [value('bkd-spread'), value('bkd-verdict')];
      await press('bk-dt-odd');
      seen.diracOdd = [value('bkd-spread'), value('bkd-verdict')];

      // Switch 3D slab fading to Fermi surface control and confirm +52.8% doubling jump
      await press('bk-df-fermi_ctrl');
      seen.fermiDecay = [value('bkd-verdict'), get('bk-decay-note').textContent];

      // Check collapsed theorem details expand cleanly and wire all 5 landed Lean links
      details.open = true;
      await frames();
      seen.theoremText = details.textContent;
      seen.leanMods = [...details.querySelectorAll('button[data-lean-mod]')].map((b) => b.dataset.leanMod);
      details.open = false;
      await frames();
      return seen;
    `,
    (seen) => {
      assert.equal(seen.noticeVisible, true, 'lattice-is-not-spacetime notice must be visible and NOT inside a fold');
      assert.match(seen.noticeText, /A lattice of springs or fermions is not spacetime/);
      // On both desktop and 375x812 phone screens, intro + visible lattice notice must fit comfortably above the fold!
      assert.ok(seen.noticeBottom <= seen.viewportH, `opening + notice bottom ${seen.noticeBottom}px must fit inside ${seen.viewportW}x${seen.viewportH}`);
      assert.equal(seen.detailsClosed, true, 'theorem declarations collapsed by default');
      assert.equal(seen.labelGaps.length, 12);
      assert.deepEqual(seen.labelGaps.filter(([, gap]) => gap < 6), [], `labels above the curve overlap at ${seen.viewportW}px`);

      // Zero Lean identifiers and zero shop talk on visible page text outside details
      for (const forbidden of [
        'OneSurfaceFactor.entropy_has_factor',
        'IsCellEntropyUpTo',
        'ShareFadesAcross',
        'HarmonicLatticeAreaLawND',
        'GaplessBundle3DAreaViolation',
        'Tier 1',
        'Tier 2',
        'Tier 3',
        'plain ln L',
        'ring chord',
        'UV/box cap',
        'UV cap',
        'w >= 4 d',
        'basis g(L)',
        'ΔBIC',
        'w/ξ < 4',
        'w→2w',
        'pending landing',
      ]) {
        assert.ok(!seen.visibleText.includes(forbidden), `visible page must not show shop talk or Lean identifier: ${forbidden}`);
      }
      assert.doesNotMatch(seen.visibleText, /\bOLS\b/, 'visible page must not show OLS jargon');
      assert.doesNotMatch(seen.visibleText, /\bF[1-8]\b/, 'visible page must not use F1..F8 labels');
      assert.doesNotMatch(seen.visibleText, /\bverified\b/i, 'visible page must not call computed values verified');

      assert.equal(seen.initShare, 'FAILS');
      assert.equal(seen.initCell, 'FAILS');
      assert.match(seen.initOutcome, /growth seen up to size 16/);

      assert.match(seen.ncBoson.outcome, /no growth above area seen up to size 16/);
      assert.equal(seen.ncBoson.share, 'HOLDS');
      assert.equal(seen.ncMinL[0], 'L = 3 (3D)');
      assert.match(seen.ncMinL[1], /^0\.0208/);

      assert.match(seen.f2Exact[0], /^14\.2654/);
      assert.match(seen.f2Fp64[0], /^5\.9711/);
      assert.match(seen.f2Fp64[1], /no growth above area seen/);

      assert.deepEqual(seen.f5Assumptions, ['HOLDS', 'FAILS', 'HOLDS', 'HOLDS', 'HOLDS']);

      assert.match(seen.r3Gap1[0], /^2\.0925/);
      assert.match(seen.r3Gap1[1], /^0\.95×/);
      assert.match(seen.r3Gap0625[0], /^3\.5284/);
      assert.match(seen.r3Gap0625[1], /^1\.21×/);

      assert.match(seen.diracT2[0], /^29\.31%/);
      assert.match(seen.diracT2[1], /^FAIL/);
      assert.match(seen.diracT3[0], /^12\.25%/);
      assert.match(seen.diracT3[1], /^PASS/);
      assert.match(seen.diracOdd[0], /^12\.21%/);
      assert.match(seen.diracOdd[1], /^PASS/);

      assert.match(seen.fermiDecay[0], /\+52\.8%/);
      assert.match(seen.fermiDecay[1], /0\.885 to 1\.351/);

      assert.match(seen.theoremText, /OneSurfaceFactor\.entropy_has_factor/);
      assert.match(seen.theoremText, /HarmonicLatticeAreaLawND/);
      assert.match(seen.theoremText, /GaplessBundle3DAreaViolation/);
      assert.match(seen.theoremText, /chains that don’t touch/);
      assert.deepEqual(seen.leanMods, [
        'PhysProof.Physics.Gravity.OneSurfaceFactor',
        'PhysProof.Physics.Quantum.HarmonicLatticeAreaLaw1D',
        'PhysProof.Physics.Quantum.HarmonicLatticeAreaLawND',
        'PhysProof.Physics.CondensedMatter.FermionicFockEntropyBridge',
        'PhysProof.Physics.CondensedMatter.GaplessBundle3DAreaViolation',
      ]);
    }
  );
});
