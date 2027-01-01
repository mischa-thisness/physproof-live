import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { CARDS } from '../public/lab_cards.js';
import { DOORS, DOORS_META, FIVE_RULES, HORIZON_PRESETS, UNIMODULAR_CUTOFFS, UNIMODULAR_SECTORS } from '../public/lab_doors.js';
import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const wasmBytes = fs.readFileSync(path.join(PUB, 'lab_doors.wasm'));
const w = (await WebAssembly.instantiate(wasmBytes)).instance.exports;

const near = (a, b, tol = 1e-12, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)} > ${tol})`);
};

/** Independent JS reference for spikyUniformStateParam(c, d) at L = ln(d). */
function refSpiky(lnD, c) {
  const invD = Math.exp(-lnD);
  if (c >= lnD || c <= lnD * invD) {
    return { p0: invD, s: lnD, gap: 0, v: 0, ratio: 0 };
  }
  const p = c / lnD;
  const ln1mInvD = invD < 1e-7 ? -invD - 0.5 * invD * invD : Math.log(1 - invD);
  const r = Math.log(1 - p) - ln1mInvD;
  const lnP = Math.log(p);
  const lnQ = -lnD + r;
  const s = -(p * lnP + (1 - p) * lnQ);
  const gap = Math.max(0, p * (lnD + lnP) + (1 - p) * r);
  const v = p * (1 - p) * (lnP - lnQ) ** 2;
  return { p0: p, s, gap, v, ratio: v / s };
}

test('#lab/doors: Wasm size cap, magic header, and zero host paths', () => {
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'valid Wasm magic header');
  assert.ok(wasmBytes.length <= 25 * 1024, `lab_doors.wasm is ${wasmBytes.length} B, limit is 25,600 B`);
  assert.doesNotMatch(wasmBytes.toString('latin1'), /\/home\/|\/Users\/|\\Users\\/, 'no build host path in Wasm');
});

test('#lab/doors: Wasm horizon entropy/variance matches independent JS and Lean witnesses', () => {
  // 1. Uniform quiet horizon: exact D = 0, V = 0, S = ln d
  w.horizon_eval(20.0, 0.0);
  near(w.horizon_s(), 20.0, 1e-13, 'quiet S');
  near(w.horizon_gap(), 0.0, 1e-15, 'quiet D');
  near(w.horizon_var(), 0.0, 1e-15, 'quiet V');
  near(w.horizon_ratio(), 0.0, 1e-15, 'quiet V/S');

  // 2. Lean witness_perturbed_two (d = 2, p = [3/4, 1/4])
  w.horizon_eval_perturbed(2);
  const s2Ref = 2 * Math.log(2) - 0.75 * Math.log(3);
  const d2Ref = 0.75 * Math.log(3) - Math.log(2);
  const v2Ref = (3 / 16) * Math.log(3) ** 2;
  near(w.horizon_s(), s2Ref, 1e-13, 'perturbed d=2 S');
  near(w.horizon_gap(), d2Ref, 1e-13, 'perturbed d=2 D');
  near(w.horizon_var(), v2Ref, 1e-13, 'perturbed d=2 V');
  assert.ok(w.horizon_var() < w.horizon_pinsker_var(), 'perturbed d=2 strictly below Pinsker bound');

  // 3. Lean witness_spiky_three (d = 3, c = 1): V > S and V/S > 1
  w.horizon_eval(Math.log(3), 1.0);
  const ref3 = refSpiky(Math.log(3), 1.0);
  near(w.horizon_s(), ref3.s, 1e-12, 'spiky d=3 S');
  near(w.horizon_gap(), ref3.gap, 1e-12, 'spiky d=3 D');
  near(w.horizon_var(), ref3.v, 1e-12, 'spiky d=3 V');
  assert.ok(w.horizon_var() > w.horizon_s(), 'spiky d=3 satisfies V > S');
  assert.ok(w.horizon_ratio() > 1.0, 'spiky d=3 satisfies V/S > 1');
  assert.ok(w.horizon_var() <= w.horizon_pinsker_var(), 'spiky d=3 obeys Pinsker bound');
  assert.ok(w.horizon_var() <= w.horizon_tailsplit_var(), 'spiky d=3 obeys tail-split bound');

  // 4. Domain guard matching Lean's spikyUniformProbParam: c >= ln d returns uniform fallback (no 1-1e-12 clamp artifact)
  w.horizon_eval(Math.log(3), 2.0);
  assert.equal(w.horizon_out_of_domain(), 1, 'c >= ln(3) sets out_of_domain flag');
  near(w.horizon_s(), Math.log(3), 1e-13, 'out-of-domain falls back to uniform S');
  near(w.horizon_gap(), 0.0, 1e-15, 'out-of-domain falls back to D = 0');
  near(w.horizon_var(), 0.0, 1e-15, 'out-of-domain falls back to V = 0');
  near(w.horizon_ratio(), 0.0, 1e-15, 'out-of-domain falls back to V/S = 0');

  // 5. Sweep across c and ln d (including large ln d = 100 and asymptote ln d = 500)
  for (const lnD of [4.0, 20.0, 40.0, 100.0, 500.0]) {
    for (const c of [0.25, 0.5, 0.9, 1.0, 1.5, 2.2]) {
      w.horizon_eval(lnD, c);
      const ref = refSpiky(lnD, c);
      near(w.horizon_s(), ref.s, 1e-10 * lnD, `lnD=${lnD} c=${c} S`);
      near(w.horizon_gap(), ref.gap, 1e-10, `lnD=${lnD} c=${c} D`);
      near(w.horizon_var(), ref.v, 1e-9 * lnD, `lnD=${lnD} c=${c} V`);
      near(w.horizon_ratio(), ref.ratio, 1e-10, `lnD=${lnD} c=${c} V/S`);
      assert.ok(w.horizon_var() <= w.horizon_pinsker_var() + 1e-12, `Pinsker bound lnD=${lnD} c=${c}`);
      assert.ok(w.horizon_var() <= w.horizon_tailsplit_var() + 1e-12, `tail-split bound lnD=${lnD} c=${c}`);
      const ubRatio = w.tailsplit_ratio_bound(w.horizon_gap(), lnD);
      assert.ok(ubRatio >= w.horizon_ratio() - 1e-12, `tail-split ratio bound lnD=${lnD} c=${c}`);
    }
  }

  // 6. Sharp 1-nat asymptotic separation at ln d = 500
  w.horizon_eval(500.0, 0.5);
  assert.ok(w.tailsplit_ratio_bound(0.5, 500.0) < 0.7, 'below 1-nat cliff: proved tail-split forces V/S < 1');
  w.horizon_eval(500.0, 1.5);
  assert.ok(w.horizon_gap() > 1.45 && w.horizon_gap() < 1.51, 'D -> 1.5 at large d');
  assert.ok(w.horizon_ratio() > 1.44 && w.horizon_ratio() < 1.51, 'V/S -> 1.5 > 1 at large d');
});

test('#lab/doors: Wasm door physics calculators match opened primary-source recomputations', () => {
  // Door 0: G_eff / G = 1 / (1 + x)
  near(w.rescaled_g_ratio(0.0), 1.0, 1e-15, 'GR recovery');
  near(w.rescaled_g_ratio(1.0), 0.5, 1e-15, 'x=1 halves G_eff');
  near(w.rescaled_g_ratio(-1.0), 0.0, 1e-15, 'outside positivity region returns 0');

  // Door 1: Signed shares (wrong sign for white-noise CSL, right sign for causal-set endothermic)
  const baryonXi = 4.158761088413833e-31;
  near(w.unimodular_signed_share(1.6387154872418017e-32, baryonXi, 0), -0.039403934306474285, 1e-12, 'Majorana CSL share');
  near(w.unimodular_signed_share(1.227377996517139e-34, baryonXi, 0), -0.00029513068205254015, 1e-12, 'XENONnT SR0 CSL share');
  near(w.unimodular_signed_share(9.838e-22, 6.894e-19, 1), 9.838e-22 / 6.894e-19, 1e-12, 'causal-set photon drift share');

  // Door 2: Eot-Wash 2020 at |alpha| = 1/3 (lambda_R = 54.0 um)
  near(w.fr_a2_from_lambda(54.0e-6), 9.72e-10, 1e-22, 'Eot-Wash |a_2|');
  near(w.fr_m0_mev_from_lambda(54.0e-6), 3.6542033395999347, 1e-10, 'Eot-Wash m_0 meV');
  near(w.fr_a2_from_lambda(57.5e-6), 1.1020833333333335e-9, 1e-22, 'HUST-2020 |a_2|');

  // Door 4: GQuEST 5 m peak ASD at alpha = 1
  near(w.gquest_peak_asd(1.0, 5.0), 2.9253625378580164e-22, 1e-34, 'GQuEST 5 m peak ASD');

  // Door 5: Single-point causal-set smearing floor
  near(w.causal_set_lk_floor(0.6, DOORS_META.r_hubble_m), 58.35330478374486, 1e-9, 'causal-set alpha=3/5 R_H');
  near(w.causal_set_lk_floor(0.6, DOORS_META.r_ds_m), 65.37555045025555, 1e-9, 'causal-set alpha=3/5 R_dS');
  near(w.causal_set_lk_floor(2 / 3, DOORS_META.r_hubble_m), 673001.5674553049, 1e-5, 'causal-set alpha=2/3 R_H');

  // Door 6: 1 M_sun log-area shift
  near(w.log_area_shift_solar(1.0, 1.0), 9.533875039598674e-78, 1e-90, '1 M_sun log-area shift');
});

test('#lab/doors keeps strict hygiene, plain wording, modest claims, and zero banned words', () => {
  assert.equal(DOORS.length, 7, 'seven doors present');
  assert.equal(FIVE_RULES.length, 5, 'five rules written out');
  assert.equal(DOORS_META.proposals_total, 25);
  assert.equal(DOORS_META.evaluated_rows, 13);
  assert.equal(DOORS_META.one_line_drops, 12);
  assert.equal(DOORS_META.passing_all_five, 0);
  assert.equal(DOORS_META.kernel_authority, 0);
  assert.equal(UNIMODULAR_SECTORS.length, 4);
  assert.equal(UNIMODULAR_CUTOFFS.length, 4);
  assert.equal(HORIZON_PRESETS.length, 5);

  for (const name of ['index.html', 'app.js']) {
    assert.ok(!text(name).includes('lab_doors'), `${name} must not mention lab_doors (+0 B cold boot)`);
  }
  const page = text('lab_doors.js');
  const css = text('lab_doors.css');
  const cardText = JSON.stringify(CARDS.doors);
  assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(page), 'strict CSP: no inline styles, innerHTML, eval, polling');
  assert.ok(!/^import /m.test(page), 'dynamic ?v= import only');
  assert.ok(/kit\.sources\(\[/.test(page), 'wires kit.sources([ hover chips on one line');
  assert.ok(!/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css), 'clean OLED CSS');

  // Strict banned-word & internal-ID check (no em-dash, no internal lane IDs, no hype, no "promising")
  const banned = /ASSUME-\d|SCOUT-\d|\br7-|\bForge\b|\bfirst\b|\bnew (?!URL\()|\bnovel\b|\bunique\b|breakthrough|gravity from information|spacetime emerges|\bpromising\b|PP-\d|—/i;
  assert.doesNotMatch(page, banned, 'lab_doors.js must contain zero banned words, internal lane IDs, or em-dash');

  // Door 0 exact theorem wording preserved inside expert details, absent from plain summary
  assert.match(DOORS[0].expert, /positive rescaling of a future light direction/);
  assert.doesNotMatch(DOORS[0].plain, /additive|degree-2|future-null|SO\+\(1,3\)|preconnected/i);

  // Door 3: zero excluded / 9-to-11-decades / ultra-local / numerical comparison claims; both Lean tradeoffs present
  const door3Json = JSON.stringify(DOORS[3]);
  assert.doesNotMatch(page, /ultra-local continuous models fail|9 to 11 decades|Gisler|FOM_D2|172 kDa|osmium|Kafri|2403\.08912|2203\.01982|2507\.21211|2502\.04996|1612\.07735|2501\.13030/i);
  assert.doesNotMatch(cardText, /ultra-local|9 to 11 decades|excluded|ruled out/i);
  assert.doesNotMatch(door3Json, /excluded|ruled out|9 to 11/i);
  assert.match(door3Json, /OppenheimDecoherenceTradeoff/);
  assert.match(door3Json, /ContinuousClassicalQuantumTradeoff/);
  assert.match(door3Json, /experimental measurements are not yet compared on this page/i);

  // Door 4: modest wording only, zero "excluded" or "ruled out"
  const door4Json = JSON.stringify(DOORS[4]);
  assert.doesNotMatch(door4Json, /excluded|ruled out/i);
  assert.doesNotMatch(page, /α = 1 EXCLUDED|EXCLUDED \(3σ/i);
  assert.match(door4Json, /our rough estimate from published data speaks against α = 1/);
  assert.match(cardText, /speaks against α = 1/);

  // 25 proposals / 0 pass context: 13 rows, 12 one-line drops, 5 rules of our own choice
  assert.match(page, /13 have a row in the table and 12 were dropped in one line/);
  assert.match(page, /five rules of our own choice/i);
  assert.match(cardText, /13 with a row in the table, 12 dropped in one line/);
  assert.match(cardText, /5 rules of our own choice/);

  // No ALL CAPS whole findings in door verdicts, candidate statuses, or intro verdicts
  for (const door of DOORS) {
    assert.ok(door.plain.split(/[.!?]+/).filter((s) => s.trim()).length >= 2, `Door ${door.num} needs 2-3 plain sentences`);
    assert.ok(door.expert.length > 80, `Door ${door.num} needs expert technical details`);
    assert.doesNotMatch(door.verdictLabel, /^[A-Z0-9 ·:()/-]{12,}$/, `Door ${door.num} verdictLabel must not be ALL CAPS`);
  }
  assert.doesNotMatch(page, /LOCAL CURVATURE DOOR: CLOSED|25 PROPOSALS CHECKED: 0 PASS ALL FIVE RULES|OPEN DOORS ARE OPEN, NOT FAVORED|RULED OUT FOR MECHANISM|FAILS AT Q3 \(NO NUMBER\)|CLOSED \(RESCALES G ONLY\)/);
  assert.doesNotMatch(page, /CONTAINS sorry|NOT YET PROVED|PINNED STATEMENT|PINNED TARGET/i);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
});

test('#lab/doors in Chrome: plain doors, Q1-Q5 legend, For experts toggle, Door 3 & Door 4, horizon slider', async (t) => {
  await visitLab(
    t,
    '#lab/doors',
    `get('dr-matrix-svg')?.querySelector('circle') && get('dr-horizons-svg')?.querySelector('path') && get('dr-cliff-svg')?.querySelector('.dr-line-spiky')`,
    `
      const firstCard = document.querySelector('.dr-root .lk-card');
      const firstBodyEl = firstCard.children[1];
      const details = get('dr-theorems');
      const doorExpert = get('dr-door-expert');
      const visibleOutsideExpert = () => {
        const clone = document.querySelector('.dr-root').cloneNode(true);
        clone.querySelector('#dr-theorems .dr-details-body')?.remove();
        clone.querySelector('#dr-door-expert .dr-expert-body')?.remove();
        return clone.textContent;
      };
      const seen = {
        firstIsIntro: firstBodyEl.classList.contains('dr-intro') && firstBodyEl.tagName === 'P',
        detailsClosed: !details.open,
        doorExpertClosed: !doorExpert.open,
        doorExpertSummary: doorExpert.querySelector('summary')?.textContent,
        qGuideText: value('dr-q-guide'),
        qCount: document.querySelectorAll('#dr-q-guide dt').length,
        visibleText: visibleOutsideExpert(),
        initDoorBadge: value('dr-insp-badge'),
        initBench: value('dr-bench-out'),
        initHRatio: value('drh-ratio'),
        initHGap: value('drh-gap'),
      };

      // Open For experts on Door 0 and confirm exact theorem wording is inside
      doorExpert.open = true;
      await frames();
      seen.door0Expert = value('dr-door-expert-text');
      doorExpert.open = false;
      await frames();

      // Switch to Door 1 (Energy leak)
      await press('dr-door-unimodular');
      seen.door1Badge = value('dr-insp-badge');
      seen.door1Baryons = value('dr-bench-out');
      seen.door1Status = value('dr-door-status');

      // Switch to Door 2 (Curvature entropy)
      await press('dr-door-curvature');
      seen.door2Out = value('dr-bench-out');

      // Switch to Door 3 (Classical gravity): check plain text + For experts
      await press('dr-door-classical');
      seen.door3Visible = visibleOutsideExpert();
      seen.door3Badge = value('dr-insp-badge');
      seen.door3Out = value('dr-bench-out');
      doorExpert.open = true;
      await frames();
      seen.door3Expert = value('dr-door-expert-text');
      doorExpert.open = false;
      await frames();

      // Switch to Door 4 (Variance = mean): check modest wording and zero excluded / ruled out
      await press('dr-door-variance');
      seen.door4Visible = [value('dr-insp-desc'), value('dr-bench-out'), value('dr-cand-list'), value('dr-door-status')].join(' ');
      seen.door4Out = value('dr-bench-out');
      doorExpert.open = true;
      await frames();
      seen.door4Expert = value('dr-door-expert-text');
      doorExpert.open = false;
      await frames();

      // Switch to Door 5 & Door 6, then back to Door 0
      await press('dr-door-discrete');
      seen.door5Out = value('dr-bench-out');
      await press('dr-door-area');
      seen.door6Out = value('dr-bench-out');
      await press('dr-door-local');

      // Test Horizon Presets: Quiet -> Trembling -> Tiny d=3 -> 1-Nat Cliff
      await press('dr-preset-quiet');
      seen.hQuiet = [value('drh-gap'), value('drh-ratio')];
      await press('dr-preset-tremble');
      seen.hTremble = [value('drh-gap'), value('drh-ratio'), value('dr-horizon-status')];
      await press('dr-preset-d3');
      seen.hD3 = [value('drh-ratio')];
      await press('dr-preset-cliff');
      seen.hCliff = [value('drh-gap'), value('drh-ratio')];

      // Expand theorem box and confirm all 8 Lean theorem families & source chips are marked PROVED IN LEAN
      details.open = true;
      await frames();
      seen.theoremText = details.textContent;
      seen.proofTitle = details.querySelector('.lk-title')?.textContent;
      seen.rowTipTags = [...details.querySelectorAll('tbody tr')].map((tr) => tr.dataset.tipTag);
      seen.sourceCount = details.querySelectorAll('[data-lean-mod]').length;
      details.open = false;
      await frames();
      return seen;
    `,
    (seen) => {
      assert.equal(seen.firstIsIntro, true, 'plain intro paragraph must appear first');
      assert.equal(seen.detailsClosed, true, 'theorem declarations collapsed by default');
      assert.equal(seen.doorExpertClosed, true, 'For experts collapsed by default');
      assert.equal(seen.doorExpertSummary, 'For experts');
      assert.equal(seen.qCount, 5, 'Q1 through Q5 written out above the table');
      assert.match(seen.qGuideText, /Q1.*Q2.*Q3.*Q4.*Q5/);
      assert.match(seen.qGuideText, /13 have a row in the table and 12 were dropped in one line/);
      assert.match(seen.qGuideText, /Five rules of our own choice/);

      // Technical jargon & Lean identifiers hidden behind "For experts" on initial view
      for (const hiddenTerm of [
        'additive',
        'degree-2 future-null',
        'SO+(1,3)',
        'preconnected open U',
        'lorentzInvariant_null_curvature_scalar_eq_const_ricci',
        'pointwise_curvature_clausius_solutions_eq_gr_rescaled_G',
        'entropy_fluctuation_sharp_oneNat_threshold',
        'flrw_variable_lambda_integral_and_bounds',
        'nonlinear_chain_solutions_eq_gr_solutions',
        'oppenheim_matrix_schur_tradeoff',
        'continuousCQ_ccp_iff_block_psd_and_tradeoffs',
        'smearedSprinkledOperator4_power_tendsto_in_prob',
        'spikyUniformStateParam',
      ]) {
        assert.ok(!seen.visibleText.includes(hiddenTerm), `default visible screen must hide technical term ${hiddenTerm}`);
      }
      assert.match(seen.door0Expert, /positive rescaling of a future light direction/);
      assert.match(seen.door0Expert, /SO\+\(1,3\)/);
      assert.match(seen.door0Expert, /preconnected open U/);

      assert.equal(seen.initDoorBadge, 'CLOSED');
      assert.match(seen.initBench, /0\.6667 × G/);

      assert.equal(seen.door1Badge, 'OPEN');
      assert.match(seen.door1Baryons, /4\.159 × 10⁻³¹/);
      assert.match(seen.door1Baryons, /wrong sign/);
      assert.match(seen.door1Status, /Marked open/);

      assert.match(seen.door2Out, /9\.72 × 10⁻¹⁰ m²/);
      assert.match(seen.door2Out, /3\.65 meV/);

      assert.equal(seen.door3Badge, 'OPEN');
      assert.match(seen.door3Out, /Finite-jump model/);
      assert.doesNotMatch(seen.door3Visible, /ultra-local|9 to 11 decades|excluded/i);
      assert.match(seen.door3Expert, /OppenheimDecoherenceTradeoff/);
      assert.match(seen.door3Expert, /ContinuousClassicalQuantumTradeoff/);
      assert.match(seen.door3Expert, /Experimental measurements are not yet compared on this page/);

      assert.match(seen.door4Out, /2\.925 × 10⁻²²/);
      assert.match(seen.door4Out, /our rough estimate from published data speaks against α = 1/);
      assert.doesNotMatch(seen.door4Visible, /excluded|ruled out/i);
      assert.doesNotMatch(seen.door4Expert, /excluded|ruled out/i);

      assert.match(seen.door5Out, /58\.35 m/);
      assert.match(seen.door6Out, /9\.53 × 10⁻⁷⁸/);

      assert.deepEqual(seen.hQuiet, ['0.000 nats', '0.000 (V < S)']);
      assert.match(seen.hTremble[1], /V ≥ S/);
      assert.match(seen.hTremble[2], /Knowing S alone does not fix V/);
      assert.match(seen.hD3[0], /V ≥ S/);
      assert.match(seen.hCliff[0], /nats$/);

      assert.match(seen.theoremText, /lorentzInvariant_null_curvature_scalar_eq_const_ricci/);
      assert.match(seen.theoremText, /pointwise_curvature_clausius_solutions_eq_gr_rescaled_G/);
      assert.match(seen.theoremText, /continuousCQ_ccp_iff_block_psd_and_tradeoffs/);
      assert.doesNotMatch(seen.theoremText, /CONTAINS sorry/i);
      assert.match(seen.theoremText, /entropy_fluctuation_sharp_oneNat_threshold/);
      assert.equal(seen.proofTitle, 'PROVED IN LEAN');
      assert.deepEqual(seen.rowTipTags, Array(8).fill('PROVED IN LEAN'), 'all 8 theorem rows tagged PROVED IN LEAN');
      assert.equal(seen.sourceCount, 8, 'all 8 backing Lean modules have source chips');
    }
  );
});
