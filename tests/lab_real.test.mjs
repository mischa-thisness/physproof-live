import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { CARDS, THEMES } from '../public/lab_cards.js';
import { EXAM_RECOGNITION, FIVE_TESTS, PATTERN_HIGHLIGHTS, REAL_META, RIDDLE_PAIRS } from '../public/real_data.js';
import { visitLab } from './helpers/lab_page.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const wasmBytes = fs.readFileSync(path.join(PUB, 'lab_real.wasm'));
const w = (await WebAssembly.instantiate(wasmBytes)).instance.exports;

const near = (a, b, tol = 1e-11, msg = '') => {
  assert.ok(Math.abs(a - b) <= tol, `${msg}: expected ${a} ≈ ${b} (diff ${Math.abs(a - b)} > ${tol})`);
};

// Independent JS reference for 16-pt Gauss-Legendre 2D four-event quadrature
const GL8_X = [
  0.09501250983763744, 0.28160355077925891, 0.45801677765722739, 0.61787624440264375,
  0.75540440835500303, 0.86563120238783174, 0.94457502307323258, 0.98940093499164993,
];
const GL8_W = [
  0.18945061045506850, 0.18260341504492359, 0.16915651939500254, 0.14959598881657673,
  0.12462897125553387, 0.09515851168249278, 0.06225352393864789, 0.02715245941175409,
];

function refDiamond2d(c, mode) {
  if (mode === 1 || c <= 0) return { four: 0, oo: 0, tau: 0, six: 0 };
  const t = new Array(16);
  const wg = new Array(16);
  for (let k = 0; k < 8; k += 1) {
    t[7 - k] = 0.5 * (1 - GL8_X[k]);
    wg[7 - k] = 0.5 * GL8_W[k];
    t[8 + k] = 0.5 * (1 + GL8_X[k]);
    wg[8 + k] = 0.5 * GL8_W[k];
  }
  const Z = 1 + 0.25 * c;
  const u = t.map((x) => (2 * Z * x) / (1 + Math.sqrt(1 + c * Z * x)));
  const D = Array.from({ length: 16 }, () => new Float64Array(16));
  const cd = Array.from({ length: 16 }, () => new Float64Array(16));
  let d2Vol = 0, d2Mu = 0, cMu = 0;
  for (let i = 0; i < 16; i += 1) {
    for (let j = 0; j < 16; j += 1) {
      const uv = u[i] * u[j];
      const C = (uv + 0.25 * c * uv * uv) / Z;
      const diff = C - t[i] * t[j];
      const dens = (Z * (1 + c * uv)) / ((1 + 0.5 * c * u[i]) * (1 + 0.5 * c * u[j]));
      D[i][j] = diff;
      cd[i][j] = dens;
      const wij = wg[i] * wg[j];
      d2Vol += wij * diff * diff;
      d2Mu += wij * dens * diff * diff;
      cMu += wij * dens * C;
    }
  }
  const rowM = new Float64Array(16);
  const colM = new Float64Array(16);
  let grandM = 0;
  for (let i = 0; i < 16; i += 1) {
    for (let j = 0; j < 16; j += 1) {
      rowM[i] += wg[j] * D[i][j];
      colM[j] += wg[i] * D[i][j];
    }
    grandM += wg[i] * rowM[i];
  }
  const Phi = Array.from({ length: 16 }, (_, i) => Float64Array.from({ length: 16 }, (__, j) => D[i][j] - rowM[i] - colM[j] + grandM));
  let t1 = 0, t2 = 0, t3m = 0;
  for (let i = 0; i < 16; i += 1) {
    for (let j = 0; j < 16; j += 1) {
      const wij = wg[i] * wg[j];
      const p = Phi[i][j];
      t1 += wij * p * p;
      t2 += wij * cd[i][j] * p * p;
      t3m += wij * cd[i][j] * p;
    }
  }
  const A = Array.from({ length: 16 }, () => new Float64Array(16));
  for (let i = 0; i < 16; i += 1) {
    for (let k = 0; k < 16; k += 1) {
      let acc = 0;
      for (let j = 0; j < 16; j += 1) acc += wg[j] * cd[i][j] * Phi[k][j];
      A[i][k] = acc;
    }
  }
  let cross = 0;
  for (let i = 0; i < 16; i += 1) for (let k = 0; k < 16; k += 1) cross += wg[i] * wg[k] * A[i][k] * A[k][i];
  const t4 = 2 * t1 + 2 * cross;
  const oo = 96 * t1 + 64 * t2 + 32 * t3m * t3m + 16 * t4;
  const tau = 4 * cMu - 1;
  return { four: d2Mu + 2 * d2Vol, oo, tau, six: (3 / 16) * oo + (3 / 8) * tau * tau };
}

/** Independent JS transitive closure + direct C4/B2/C3/f2/height check on a 64-dot Hasse graph. */
function refOrderStats(n, edges) {
  const reach = Array.from({ length: n }, () => new Uint8Array(n));
  for (let e = 0; e < edges.length; e += 2) reach[edges[e]][edges[e + 1]] = 1;
  for (let k = 0; k < n; k += 1) {
    for (let i = 0; i < n; i += 1) {
      if (!reach[i][k]) continue;
      for (let j = 0; j < n; j += 1) if (reach[k][j]) reach[i][j] = 1;
    }
  }
  let compPairs = 0;
  const inDeg = new Array(n).fill(0);
  const outDeg = new Array(n).fill(0);
  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < n; j += 1) {
      if (reach[i][j]) {
        compPairs += 1;
        outDeg[i] += 1;
        inDeg[j] += 1;
      }
    }
  }
  let c3 = 0;
  for (let v = 0; v < n; v += 1) c3 += inDeg[v] * outDeg[v];
  let c4 = 0;
  let b2 = 0;
  let n0 = 0;
  for (let u = 0; u < n; u += 1) {
    for (let v = 0; v < n; v += 1) {
      if (!reach[u][v]) continue;
      c4 += inDeg[u] * outDeg[v];
      let between = 0;
      for (let k = 0; k < n; k += 1) if (reach[u][k] && reach[k][v]) between += 1;
      if (between === 0) n0 += 1;
      if (between >= 2) b2 += (between * (between - 1)) / 2;
    }
  }
  // Exact induced B2 = sum comb(between, 2) - C4
  const b2Induced = b2 - c4;
  return { compPairs, f2: compPairs / ((n * (n - 1)) / 2), c3, c4, b2Induced, n0 };
}

test('#lab/real: Wasm size cap, magic header, Wilson bounds, and side shuffle balance', () => {
  assert.deepEqual([...wasmBytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'valid Wasm magic header');
  assert.ok(wasmBytes.length <= 25 * 1024, `lab_real.wasm is ${wasmBytes.length} B, limit is 25,600 B`);

  const bits = Array.from({ length: 12 }, (_, i) => w.side_flip(20270102, i));
  assert.ok(bits.includes(0) && bits.includes(1), 'side_flip must mix left and right sides');
  near(w.wilson_lo(100, 100), 0.9630065, 1e-5, 'Wilson 100/100 lo');
  near(w.wilson_hi(100, 100), 1.0, 1e-12, 'Wilson 100/100 hi');
  near(w.wilson_lo(0, 0), 0.0, 1e-12, 'Wilson 0/0 lo');
  near(w.wilson_hi(0, 0), 1.0, 1e-12, 'Wilson 0/0 hi');
});

test('#lab/real: Wasm 2D four-event quadrature runs live on flat & reparametrized flat (no shortcuts) and passes perturbed negative control', () => {
  for (const c of [0, 0.25, 0.5, 1.0, 2.0, 3.0]) {
    w.eval_diamond_2d(c, 0);
    const ref = refDiamond2d(c, 0);
    near(w.diamond_four_event_stat(), ref.four, 1e-14, `fourEventStat c=${c}`);
    near(w.diamond_order_only_stat(), ref.oo, 1e-14, `orderOnlyStat c=${c}`);
    near(w.diamond_two_valued_stat(), ref.oo / 16, 1e-14, `twoValued c=${c}`);
    near(w.diamond_kendall_tau(), ref.tau, 1e-13, `kendallTau c=${c}`);
    near(w.diamond_six_pattern_excess(), ref.six, 1e-13, `sixPatternExcess c=${c}`);
    if (c === 0) {
      assert.ok(w.diamond_four_event_stat() >= 0 && w.diamond_four_event_stat() < 1e-15, 'raw flat fourEventStat < 1e-15');
      assert.ok(w.diamond_order_only_stat() >= 0 && w.diamond_order_only_stat() < 1e-15, 'raw flat orderOnlyStat < 1e-15');
      assert.ok(Math.abs(w.diamond_gauss_curvature(0.5, 0.5, 0, 0)) < 1e-15, 'flat K_mid < 1e-15');
    } else {
      assert.ok(w.diamond_four_event_stat() > 0, `c=${c} directed > 0`);
      assert.ok(w.diamond_order_only_stat() > 0, `c=${c} order-only > 0`);
      near(w.diamond_gauss_curvature(0.5, 0.5, c, 0), (-2 * c) / (1 + 0.25 * c) ** 3, 1e-14, `K_mid c=${c}`);
    }
  }
  // Exact Lean witness check at c = 1: (1 + uv)^3 K = -2
  near((1 + 0.25) ** 3 * w.diamond_gauss_curvature(0.5, 0.5, 1.0, 0), -2.0, 1e-14, 'Lean c=1 curvature identity');

  // Reparametrized flat control: Omega(u, v) = (1 + u)(1 + v) computed live through 16x16 quadrature -> raw value < 1e-15
  w.eval_diamond_2d(2.5, 1);
  assert.ok(w.diamond_four_event_stat() >= 0 && w.diamond_four_event_stat() < 1e-15, 'raw reparam fourEventStat < 1e-15');
  assert.ok(w.diamond_order_only_stat() >= 0 && w.diamond_order_only_stat() < 1e-15, 'raw reparam orderOnlyStat < 1e-15');
  assert.ok(w.diamond_six_pattern_excess() >= 0 && w.diamond_six_pattern_excess() < 1e-15, 'raw reparam sixPatternExcess < 1e-15');
  assert.ok(Math.abs(w.diamond_gauss_curvature(0.5, 0.5, 2.5, 1)) < 1e-15, 'reparam K_mid < 1e-15');
  near(w.diamond_density(1, 1, 2.5, 1) / w.diamond_density(0, 0, 2.5, 1), 4.0, 1e-14, 'reparam 4x corner ratio');

  // Negative control proving zero early-return shortcuts: feeding a perturbed marginal into flat or reparam flat gives > 1e-4
  for (const [label, c, mode] of [['flat perturbed', 0.0, 0], ['reparam perturbed', 1.0, 1]]) {
    w.eval_diamond_2d_perturbed(c, mode, 0.25);
    assert.ok(w.diamond_four_event_stat() > 1e-4, `${label}: fourEventStat must exceed 1e-4 (${w.diamond_four_event_stat()})`);
    assert.ok(w.diamond_order_only_stat() > 1e-4, `${label}: orderOnlyStat must exceed 1e-4 (${w.diamond_order_only_stat()})`);
  }
});

test('#lab/real: Wasm 64-dot transitive closure & 16 induced 4-event counts match independent JS across all 12 networks', () => {
  assert.equal(REAL_META.kernel_authority, 0);
  assert.equal(RIDDLE_PAIRS.length, 6);
  assert.equal(FIVE_TESTS.length, 5);
  assert.equal(PATTERN_HIGHLIGHTS.length, 7);
  assert.equal(EXAM_RECOGNITION.length, 7);

  for (const p of RIDDLE_PAIRS) {
    for (const side of ['real', 'fake']) {
      const net = p[side];
      assert.equal(net.nSub, 64);
      new Uint16Array(w.memory.buffer, w.edge_buf_ptr(), net.edges.length).set(net.edges);
      w.analyze_order64(net.nSub, net.edges.length / 2);

      const ref = refOrderStats(net.nSub, net.edges);
      assert.equal(w.order_comp_pairs(), ref.compPairs, `Pair ${p.pairId} ${side} pairs`);
      near(w.order_f2(), ref.f2, 1e-12, `Pair ${p.pairId} ${side} f2`);
      assert.equal(w.order_c3(), ref.c3, `Pair ${p.pairId} ${side} c3`);
      assert.equal(w.order_interval(0), ref.n0, `Pair ${p.pairId} ${side} N0`);
      assert.equal(w.order_p4_count(15), ref.c4, `Pair ${p.pairId} ${side} C4`);
      assert.equal(w.order_p4_count(14), ref.b2Induced, `Pair ${p.pairId} ${side} B2`);

      let sumP4 = 0;
      for (let i = 0; i < 16; i += 1) sumP4 += w.order_p4_count(i);
      assert.equal(sumP4, 635376, `Pair ${p.pairId} ${side} all 16 4-posets sum to C(64, 4)`);
    }
  }

  // Pair 1 fake is the pinch-point bottleneck (single connected piece, caught by simple counting, fools all 3 neural nets)
  const p1Fake = RIDDLE_PAIRS[0].fake;
  assert.equal(p1Fake.heightFull, 31);
  assert.ok(p1Fake.probs.simple < 0.05 && p1Fake.probs.mpnn > 0.97 && p1Fake.probs.motif > 0.97 && p1Fake.probs.attn > 0.97);
  new Uint16Array(w.memory.buffer, w.edge_buf_ptr(), p1Fake.edges.length).set(p1Fake.edges);
  w.analyze_order64(p1Fake.nSub, p1Fake.edges.length / 2);
  assert.equal(w.order_n_components(), 1);

  // Pair 2 fake is strictly two-layer (h = 2, zero 3-chains, zero 4-chains, zero diamonds)
  const p2Fake = RIDDLE_PAIRS[1].fake;
  new Uint16Array(w.memory.buffer, w.edge_buf_ptr(), p2Fake.edges.length).set(p2Fake.edges);
  w.analyze_order64(p2Fake.nSub, p2Fake.edges.length / 2);
  assert.equal(w.order_height(), 2);
  assert.equal(w.order_c3(), 0);
  assert.equal(w.order_p4_count(15), 0);
  assert.equal(w.order_p4_count(14), 0);
});

test('#lab/real keeps strict hygiene, computed card class, label 33, zero shop talk, and zero cold-boot impact', () => {
  for (const name of ['index.html', 'app.js']) {
    assert.ok(!text(name).includes('lab_real') && !text(name).includes('real_data'), `${name} must stay +0 B cold boot`);
  }
  const page = text('lab_real.js');
  const dataFile = text('real_data.js');
  const css = text('lab_real.css');
  const labJs = text('lab.js');

  // Label 33 and computed card class under SPACETIME & COSMOS
  assert.match(labJs, /key: 'real', label: '33 REAL SPACETIME OR FAKE\?'/);
  assert.ok(THEMES[0][0] === 'SPACETIME & COSMOS' && THEMES[0][1].includes('real'), 'real registered under SPACETIME & COSMOS');
  assert.equal(CARDS.real[3], 'c-sorry', 'real card uses c-sorry tone');
  assert.equal(CARDS.real[4], 'none', 'real card uses computed (NO LEAN PROOF) status');
  assert.equal(CARDS.real[5], '', 'real card has empty grade');
  assert.equal('LEAN' in CARDS.real[6], false, 'real card has no LEAN row');

  for (const [label, src] of [['lab_real.js', page], ['real_data.js', dataFile]]) {
    assert.ok(!/\.style\b|innerHTML|\beval\(|setInterval/.test(src), `${label}: strict CSP, no inline styles or innerHTML`);
    assert.ok(!/^import /m.test(src), `${label}: dynamic ?v= import only`);
    const banned = /ORDER-\d|LAB-\d|\bO[1-5]\b|Trap-\d|\br8-|\bRound 8\b|\bForge\b|first (?:ever|formal|machine|proof|theorem|verification)|\bnew (?!URL\(|Float64Array|Uint16Array|Map)|\bnovel\b|\bunique\b|breakthrough|AI discovered|gravity from information|spacetime emerges|\bpromising\b|PP-\d|pending landing|\bverified\b|\bFPR\b|\bFNR\b|\bMAE\b|\bAUC\b|\bOLS\b|pnorm_|clustered_thomas|quasilattice_4d|growth_memory_poset|ds2_x_s2|flrw_radiation|tilted_box|mpnn_ens|motif_ens|logistic_l2|sparse_pattern|ridge_l2|—/i;
    assert.doesNotMatch(src, banned, `${label}: zero shop talk, banned words, verified-on-computed, or em-dash`);
  }
  assert.ok(/kit\.sources\(/.test(page), 'wires kit.sources hover chips');
  assert.ok(css.includes('#000000') && !/@keyframes|gradient|font-family:(?!var\(--font\))/.test(css), 'clean OLED CSS');
  assert.match(page, /A trained model is evidence, never a proof/);
  assert.match(page, /We first counted orders split into two separate pieces as fakes/);
  assert.match(page, /not an even sprinkling of one region without holes, gaps or narrow necks, with round light cones/);
  assert.match(page, /\[propext, Classical\.choice, Quot\.sound\]/);
});

test('#lab/real in Chrome: phone notice fits above fold, zero shop talk, riddle & 2D slider work, 4 landed Lean links', async (t) => {
  await visitLab(
    t,
    '#lab/real',
    `get('rl-net-a')?.querySelector('.rl-dot') && get('rl-net-b')?.querySelector('.rl-dot') && get('rl-diamond-svg')?.querySelector('.rl-cell') && get('rl-stat-svg')?.querySelector('.rl-line-oo')`,
    `
      const details = get('rl-theorems');
      const notice = get('rl-model-notice');
      const visibleOutsideDetails = () => {
        const clone = document.querySelector('.rl-root').cloneNode(true);
        clone.querySelector('#rl-theorems .rl-details-body')?.remove();
        return clone.textContent;
      };
      const noticeRect = notice.getBoundingClientRect();

      // Check SVG top-row label gaps on all 4 dual-labeled SVGs (never touch or overlap!)
      const topGap = (id) => {
        const texts = [...get(id).querySelectorAll('text')].filter((n) => Number(n.getAttribute('y')) <= 20);
        if (texts.length < 2) return 999;
        texts.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        return Math.round(texts[1].getBoundingClientRect().left - texts[0].getBoundingClientRect().right);
      };

      const seen = {
        viewportW: window.innerWidth,
        viewportH: window.innerHeight,
        noticeVisible: notice.offsetHeight > 0 && !notice.closest('details'),
        noticeBottom: Math.round(noticeRect.bottom),
        detailsClosed: !details.open,
        visibleText: visibleOutsideDetails(),
        pairBtnLabels: [...document.querySelectorAll('button[id^="rl-pair-"]')].map((b) => b.textContent),
        preRevealPatHidden: get('rl-pat-body').hidden,
        preRevealMetaA: get('rl-meta-a').textContent,
        gaps: {
          netA: topGap('rl-net-a'),
          netB: topGap('rl-net-b'),
          diamond: topGap('rl-diamond-svg'),
          stat: topGap('rl-stat-svg'),
        },
        initYou: value('rl-sbv-you'),
        initWorst: value('rl-sbw-mpnn'),
        initCurvOo: value('rld-oo'),
        initCurvDir: value('rld-dir'),
        initCurvGauss: value('rld-gauss'),
      };

      // Helper to verify zero text clipping and zero bar-text overlap inside #rl-pattern-svg
      const checkPatternSvgLayout = () => {
        const svgEl = get('rl-pattern-svg');
        const box = svgEl.getBoundingClientRect();
        const rects = [...svgEl.querySelectorAll('rect')].map((r) => r.getBoundingClientRect());
        const texts = [...svgEl.querySelectorAll('text')].map((n) => ({ t: n.textContent, r: n.getBoundingClientRect() }));
        const clipped = texts.filter(({ r }) => r.left < box.left + 0.5 || r.right > box.right - 0.5).map((x) => x.t);
        const overlaps = [];
        for (const { t, r } of texts) {
          for (const b of rects) {
            if (r.left < b.right + 1 && r.right > b.left - 1 && r.top < b.bottom && r.bottom > b.top) {
              overlaps.push(t);
              break;
            }
          }
        }
        return { clipped, overlaps };
      };

      // Pick Network A on Pair 1 and inspect reveal + pattern bar layout
      await press('rl-pick-a');
      seen.afterPickA = {
        verdict: get('rl-riddle-verdict').textContent,
        you: value('rl-sbv-you'),
        simpleSub: get('rl-sbs-simple').textContent,
        mpnnWorst: value('rl-sbw-mpnn'),
        patVisible: !get('rl-pat-body').hidden,
        patLayout: checkPatternSvgLayout(),
      };

      // Switch to Pair 2 (two-layer fake), reveal it, and verify zero 3-step chains + clean bar layout
      await press('rl-pair-1');
      seen.pair2PreRevealHidden = get('rl-pat-body').hidden;
      await press('rl-reveal');
      seen.pair2Chains = value('rlp-chains3');
      seen.pair2PatLayout = checkPatternSvgLayout();
      await press('rl-pscale-full1024');
      seen.pair2Dist = value('rlp-dist');

      // Test 2D curvature controls: Flat -> Strong -> Reparametrized Flat
      await press('rl-btn-flat');
      seen.flat = [value('rld-oo'), value('rld-dir'), value('rld-gauss'), value('rld-ratio')];
      await press('rl-btn-strong');
      seen.strong = [value('rld-oo'), value('rld-dir'), value('rld-gauss'), value('rld-ratio')];
      await press('rl-reparam-btn');
      seen.reparam = [value('rld-oo'), value('rld-dir'), value('rld-gauss'), value('rld-ratio'), value('rld-status')];
      seen.reparamGap = topGap('rl-stat-svg');

      // Expand collapsed theorems and verify all 4 landed Lean module links
      details.open = true;
      await frames();
      seen.theoremText = details.textContent;
      seen.leanMods = [...details.querySelectorAll('button[data-lean-mod]')].map((b) => b.dataset.leanMod);
      details.open = false;
      await frames();
      return seen;
    `,
    (seen) => {
      assert.equal(seen.noticeVisible, true, 'trained-model-is-not-proof notice must be visible outside fold');
      assert.ok(seen.noticeBottom <= seen.viewportH, `opening + notice bottom ${seen.noticeBottom}px must fit inside ${seen.viewportW}x${seen.viewportH}`);
      assert.equal(seen.detailsClosed, true, 'Lean theorems collapsed by default');
      assert.deepEqual(seen.pairBtnLabels, ['Pair 1', 'Pair 2', 'Pair 3', 'Pair 4', 'Pair 5', 'Pair 6'], 'riddle buttons must stay neutral before pick');
      assert.equal(seen.preRevealPatHidden, true, '4-event pattern chart must stay hidden before pick');
      assert.equal(seen.pair2PreRevealHidden, true, 'unrevealed Pair 2 pattern chart must stay hidden before pick');
      assert.doesNotMatch(seen.preRevealMetaA, /height|piece/i, 'no structural spoiler before pick');
      assert.equal(seen.afterPickA.patVisible, true, 'pattern chart appears after pick');
      assert.deepEqual(seen.afterPickA.patLayout, { clipped: [], overlaps: [] }, `Pair 1 pattern chart clipped/overlapped at ${seen.viewportW}px`);
      assert.deepEqual(seen.pair2PatLayout, { clipped: [], overlaps: [] }, `Pair 2 pattern chart clipped/overlapped at ${seen.viewportW}px`);

      for (const [k, gap] of Object.entries(seen.gaps)) {
        assert.ok(gap >= 4, `SVG ${k} top labels collided (${gap}px) at ${seen.viewportW}px`);
      }
      assert.ok(seen.reparamGap >= 4, `stat SVG top labels collided in reparam mode (${seen.reparamGap}px) at ${seen.viewportW}px`);

      for (const forbidden of [
        'ORDER-4', 'ORDER-7', 'Trap-4',
        'pnorm_4d_pinf', 'clustered_thomas_4d', 'quasilattice_4d', 'mpnn_ens_logit',
        'FourEventDiamondTest', 'FourEventOrderOnlyTest', 'MyrheimMeyer4DSprinkling', 'SingleOrderSpacetimeIdentification',
      ]) {
        assert.ok(!seen.visibleText.includes(forbidden), `visible page must not show shop talk or Lean identifier: ${forbidden}`);
      }
      assert.doesNotMatch(seen.visibleText, /\b(?:O[1-5]|FPR|FNR|MAE|AUC|OLS)\b/, 'visible page must not show internal metric/tag jargon');
      assert.doesNotMatch(seen.visibleText, /\bverified\b/i, 'visible page must not call computed values verified');
      assert.match(seen.visibleText, /Worst fake family fooled: 100%/);

      assert.equal(seen.initYou, '0 / 0');
      assert.match(seen.initWorst, /100%/);
      assert.match(seen.initCurvOo, /^1\.5170 × 10⁻⁴$/);
      assert.match(seen.initCurvDir, /^0\.8533 × 10⁻⁴$/);
      assert.equal(seen.initCurvGauss, '-1.0240');

      assert.match(seen.afterPickA.you, /^[01] \/ 1/);
      assert.match(seen.afterPickA.verdict, /You guessed right|Fooled by the fake/);
      assert.match(seen.afterPickA.simpleSub, /Shown pairs:/);
      assert.match(seen.afterPickA.mpnnWorst, /100%/);

      assert.match(seen.pair2Chains, /\b0\b/, 'Pair 2 two-layer fake must display 0 three-step chains');
      assert.ok(Number(seen.pair2Dist) > 0.3, `Pair 2 pattern L1 distance ${seen.pair2Dist} > 0.3`);

      assert.deepEqual(seen.flat, ['0.0000', '0.0000', '0.0000', '1.00×']);
      assert.deepEqual(seen.strong, ['3.5541 × 10⁻⁴', '1.9992 × 10⁻⁴', '-1.1195', '4.00×']);
      assert.deepEqual(seen.reparam, ['0.0000', '0.0000', '0.0000', '4.00×', 'REPARAMETRIZED FLAT · ZERO']);

      assert.deepEqual(seen.leanMods, [
        'PhysProof.Foundations.Pregeometry.FourEventDiamondTest',
        'PhysProof.Foundations.Pregeometry.FourEventOrderOnlyTest',
        'PhysProof.Foundations.Pregeometry.MyrheimMeyer4DSprinkling',
        'PhysProof.Foundations.Pregeometry.SingleOrderSpacetimeIdentification',
      ]);
      assert.match(seen.theoremText, /FourEventOrderOnlyTest/);
      assert.match(seen.theoremText, /FourEventDiamondTest/);
    }
  );
});
