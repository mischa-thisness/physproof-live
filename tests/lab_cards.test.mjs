import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { ALIASES, CARDS, GRADE, orderedThemes, STATUS, THEMES } from '../public/lab_cards.js';
import * as figs from '../public/lab_figs.js';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const json = (name) => JSON.parse(text(name));
const data = (name) => json(`data/${name}.json`);
const count = (n) => n.toLocaleString('en-US');
const keys = Object.keys(CARDS);
const words = (key) => { const [title, formula, result, , , , facts] = CARDS[key]; return [title, formula, result, ...Object.values(facts)].join(' | '); };
const has = (key, ...parts) => { for (const part of parts) assert.ok(words(key).includes(String(part)), `the card of ${key} must say ${part}`); };
const { exhibits } = data('exhibits');
const exhibit = (slug) => exhibits.find((e) => e.slug === slug).data;

test('every lab and every exhibit has one place, one card and one drawing', () => {
  const lab = text('lab.js');
  const panels = [...lab.matchAll(/labPanels\.set\('(\w+)'/g)].map(([, key]) => key).filter((key) => key !== 'exhibits');
  const pages = [...lab.match(/const RESULT_PAGES = [\s\S]*?\n\]\)/)[0].matchAll(/^  \{ key: '(\w+)'/gm)].map(([, key]) => key);
  const all = [...panels, ...pages, ...exhibits.map(({ slug }) => `exhibits/${slug}`)].sort();
  const placed = THEMES.flatMap(([, own]) => own);
  assert.equal(new Set(placed).size, placed.length, 'no lab stands in the list twice');
  assert.deepEqual([...placed].sort(), [...keys].sort());
  // A page without a card is allowed: it shows its icon, title and badge under NEW.
  assert.deepEqual(keys.filter((key) => !all.includes(key)), [], 'no card without a page');
  assert.deepEqual(all.filter((key) => !CARDS[key] && !pages.includes(key)), []);
  assert.deepEqual(orderedThemes([{ key: 'chain' }, { key: 'brandnew' }]).at(-1), ['NEW', ['brandnew']]);
  for (const key of keys) {
    const [title, formula, result, tone, status, grade, facts] = CARDS[key];
    assert.ok(title && formula && result && /^c-(pure|live|sorry|ax)$/.test(tone), key);
    assert.ok(STATUS[status] && (!grade || GRADE[grade]), `status and grade of ${key}`);
    assert.ok(facts['NOT COVERED'] || key === 'exhibits/magic-and-contextuality', `${key} must say what it doesn't cover`);
    assert.ok(facts.INTERACT, key);
    assert.ok(figs.hasFigure(key) && figs.figureParts(key).length, `drawing of ${key}`);
    for (const part of figs.figureParts(key)) {
      assert.equal(part.length, 7);
      const [x, y, w, h, ...texts] = part;
      assert.ok(x >= 0 && y >= 0 && x + w <= 1.001 && y + h <= 1.001 && texts.every((t) => t.length > 3), `part ${texts[0]} of ${key}`);
    }
  }
  for (const e of exhibits) for (const alias of e.aliases ?? []) assert.equal(ALIASES[`exhibits/${alias}`], `exhibits/${e.slug}`);
});

test('no card stands higher than its page', () => {
  const { tags, scopes } = data('tags');
  const { proofs } = data('proofs');
  const grades = { whole: 'whole', clauses: 'clauses', special_case: 'special', toy_model: 'toy' };
  const known = new Set([...tags.map(({ decl }) => decl), ...scopes.map(({ decl }) => decl), ...proofs.map(({ decl }) => decl)].map((decl) => decl.split('.').pop()));
  // Proved in PhysProof or physproof-system, but neither tagged nor among the browser proofs.
  const untagged = new Set(['finite_phase_torus_orbit_recurs', 'infinite_shift_never_recurs', 'isCausalIso_iff', 'core64_correct', 'cartpole4d_crown_certificate', 'fixedOrder_and_mixed_winProb_bound', 'adaptiveOrder_and_mixed_winProb_bound', 'twoPlayer_consistent_admits_fixedOrder', 'jarzynski_two_level_witness_and_controls', 'singleOrder_identification_nonvacuity_and_controls', 'haar_average_purity_eq', 'softened_newtonian_global_flow_and_conservation', 'newtonian_cutoff_cliff_sharp_threshold', 'universal_prefix_halting_prob_uncomputable', 'simplicial_positive_curvature_orbit_regge_deficit_pos']);
  for (const key of keys) {
    const [, , , , status, grade, { LEAN = '' }] = CARDS[key];
    if (status === 'none') assert.ok(!LEAN && !grade, `${key} has no theorem`);
    if (status === 'proved') assert.ok(LEAN, `${key} must name its theorem`);
    for (const name of LEAN.replace(/ · \d.*| \(PP-\d+\)/g, '').split(', ').filter(Boolean)) {
      if (name.includes('*')) continue;
      assert.ok(known.has(name) || untagged.has(name), `${key}: ${name} is not known`);
      const scope = scopes.find(({ decl }) => decl.endsWith(`.${name}`));
      if (scope && grade) assert.ok(['whole', 'clauses', 'special', 'toy'].indexOf(grade) >= ['whole', 'clauses', 'special', 'toy'].indexOf(grades[scope.grade]), `${key} says ${grade}, the ledger ${scope.grade}`);
      if (/ · 0 axioms$/.test(LEAN)) assert.equal(proofs.find(({ decl }) => decl.endsWith(`.${name}`))?.zero_axioms, true, `${name} has 0 axioms`);
    }
  }
  assert.ok(proofs.filter(({ decl }) => /^ForgeFalsifier\.\w+\.disproved$/.test(decl)).every(({ zero_axioms: zero }) => zero));
  for (const page of ['noise', 'bits']) assert.match(text('lab.js').match(new RegExp(`key: '${page}'[\\s\\S]*?\\] \\},`))[0], /no Lean proof covers it/);
});

test('the numbers on the cards are those of the data files', () => {
  const chain = data('lab-chain');
  const status = (id) => chain.links.find((link) => link.id === id).status;
  assert.deepEqual([...figs.ROAD], chain.road.main.map(status), 'road in the drawing');
  assert.deepEqual([...figs.BRANCH], chain.road.causal.map(status), 'branch in the drawing');
  const links = (kind) => figs.ROAD.filter((s) => s === kind).length;
  has('chain', `${links('proved')} of ${figs.ROAD.length} links proved`, `${links('special')} special cases · ${links('literature') ? `${links('literature')} link${links('literature') === 1 ? '' : 's'} from the literature · ` : ''}${links('assumed')} assumed · ${links('missing')} missing`);

  const lab = data('lab');
  const { published_fig4a: bell, inference } = lab;
  has('bell', bell.chsh_s, `p ≤ ${inference.fixed_horizon.p_bound}`, `${bell.n_trials} trials, ${bell.k_wins} wins`);
  assert.equal(figs.BELL_COUNTS.flat().reduce((a, b) => a + b), bell.n_trials);

  const magic = data('lab-magic').polytope_summary;
  has('magic', magic.rom_cs_exact, `${magic.n2_vertices} pure`);
  const square = exhibit('magic-and-contextuality');
  has('exhibits/magic-and-contextuality', `≤ ${square.nchv_bound}`, `${square.quantum_score} > ${square.nchv_bound}`, `${square.e3_measurements[0].value} ± ${square.e3_measurements[0].uncertainty}`);

  const ym = exhibit('three-ym-traps');
  has('ym', ym.beta_points[0].analytic_sigma_df.toFixed(3));
  has('exhibits/three-ym-traps', `${ym.retired_axioms_count} axioms retired`);
  assert.deepEqual(figs.CREUTZ.map((row) => [...row]), ym.beta_points.map((b) => [b.beta, b.creutz_2x2, b.creutz_2x2_err]));

  const orders = fs.readFileSync(path.join(PUB, '..', 'crates', 'physproof-posets', 'src', 'lib.rs'), 'utf8').match(/const LIT_P: \[u128; 19\] = \[([^\]]*)\]/)[1].match(/\d+/g).map(Number);
  assert.deepEqual([...figs.POSET_RATIO], orders.slice(1).map((n, i) => Number((Math.log2(n) / (i + 1) ** 2).toFixed(3))));
  has('posets', `P₀ … P₃ = ${orders.slice(0, 4).join(', ')}`);
  for (const [page, ...parts] of [['foam', "'thetaSpinNetwork.eval 1 = 3"], ['sprinkle', 'E[S] = 1 − e^(−r)', '|C| − 2N₀ + 4N₁ − 2N₂'], ['sixj', 'beyond the 24 tetrahedral ones'], ['posets', 'Pₙ ≤ n! · Tₙ', 'log₂ Pₙ − n²/4 = o(n²)']]) {
    for (const part of parts) assert.ok(text(`lab_${page}.js`).includes(part), `#lab/${page} says ${part}`);
  }

  assert.deepEqual(figs.KERR_FITS.map((row) => [...row]), exhibit('kerr-spin-paradox').ringdown_rows.map((r) => [r.chi, r.factor_lo]));
  assert.deepEqual(figs.SHIFTS.map((row) => [...row]), exhibit('dark-energy').fixed_shifts.map((s) => [s.delta_m_mag, s.d2]));
  has('exhibits/dark-energy', Math.abs(exhibit('dark-energy').dm_crit_2sigma_lo).toFixed(3));
  for (const [alpha, value] of figs.NOISE_CURVE) assert.ok(text('lab_noise.js').includes(`[${alpha}, ${value}`), `ln B at α = ${alpha}`);
  assert.ok(text('lab.js').includes('ln B = −10.6'));

  const bound = (kelvin) => 1.380649e-23 * Math.LN2 * kelvin;
  const gate = exhibit('price-of-forgetting');
  has('landauer', (bound(300) * 1e21).toFixed(4));
  has('exhibits/price-of-forgetting', count(Math.round(gate.sky130_cmos_j_per_bit / bound(300))), '0.71 ± 0.03');
  assert.ok(gate.lab_measurement.includes('0.71 ± 0.03'));
  has('crypto', (1 / (2 ** 61 - 1)).toExponential(2).replace('e-19', '·10⁻¹⁹'));
  has('spectral', `${((100 * 0.35 ** 2) / (4 - 0.35 ** 2)).toFixed(2)} %`);

  const done = (stages) => stages.flatMap(({ targets = [] }) => targets).map((t) => t.status === 'PROVED & KERNEL-VERIFIED');
  for (const [key, list] of [['pi', done(data('lab-pi').rungs)], ['zeta', done(data('lab-zeta').stages)]]) has(key, `${list.filter(Boolean).length} of ${list.length} targets proved`);
  has('pi', data('lab-pi').campaign_summary_sub.match(/^\d+ theorems/)[0]);
  assert.ok(figs.decimalsOfPi(12).startsWith('141592653589'));
  const folklore = exhibit('folklore-shattered');
  has('exhibits/folklore-shattered', `${folklore.count} of ${folklore.count} disproved`, folklore.yoshida_breach_trace);
  assert.ok(Math.abs(figs.yoshidaTrace(folklore.yoshida_breach_h) - folklore.yoshida_breach_trace) < 1e-6);

  has('core', `${count(json('core64.json').compared.programs)} programs`, `${json('core64.json').compared.differences} differences`);
  const { kpis } = data('lab-silicon');
  has('silicon', `${kpis.sky130_inv_fj} fJ = ${count(kpis.sky130_landauer_ratio)} ×`);
  const { vOL, vIL, vIH, vOH } = exhibit('broken-chips').sky130_corner;
  has('silicon', `V_OL ${vOL} < V_IL ${vIL} < V_IH ${vIH} < V_OH ${vOH} mV`);
  const chips = exhibit('broken-chips');
  has('exhibits/broken-chips', `${chips.killed_count}/${chips.total_count} RTL + ${chips.cmos_mutant_count}/${chips.cmos_mutant_count} CMOS`, `${chips.combined_total} broken chips`);
  has('exhibits/signed-byte-fix', `${exhibit('signed-byte-fix').negative_controls} negative controls`);
  const crown = exhibit('neural-to-cmos-envelope');
  has('exhibits/neural-to-cmos-envelope', `${count(crown.leaf_count)} leaves`, crown.rho_label, `${crown.buridan_midpoint_mv} mV`);
  assert.deepEqual(figs.DRIFT_ULP.map(([, ulp]) => ulp), crown.splitk_rows.map((r) => r.k8_ulp));

  const { counts } = data('lab-omnibus');
  has('v2', `${counts.predictions} predictions · ${counts.refutations} refutations · ${counts.bands} bands`, `${counts.padded_gt_10x} bands are padded`, `${counts.raw_discharges} case`);
  const quest = data('lab-quest');
  has('quest', `${quest.solved.length} solved · ${quest.blockers.length} blockers`, `${quest.cu_budget.spent_cu} of ${quest.cu_budget.cap_cu}`);
  assert.deepEqual(figs.WAVES.map((row) => [...row]), quest.waves.map(({ id }) => [quest.solved.filter((s) => s.wave === id).length, quest.blockers.filter((s) => s.wave === id).length]));
  const { c2, c3a, c4, ctrl } = data('lab-sweep');
  has('sweep', `${count(c3a.dimuon_pairs)} dimuons`, `${c2.events_done} black hole mergers`, `${c4.models_done} cosmological models`, `${c3a.files_done} of ${c3a.files_total} CMS`, `${ctrl.leaves_checked_by_lean} of ${ctrl.leaves_total}`);
  const masses = c3a.observed_cls_grid.cls_95_g_curve;
  has('sweep', `${masses.filter((pt) => pt.excluded_020).length} of ${masses.length} masses excluded`);
  assert.deepEqual([...figs.DIMUONS], c3a.spectrum_counts.slice(0, figs.DIMUONS.length));
  const bayes = exhibit('almost-discovery');
  const best = Math.max(...bayes.models.map((m) => m.raw_log_b10));
  has('exhibits/almost-discovery', `+${best.toFixed(2)} → +${(best - Math.log(bayes.trials)).toFixed(2)}`, `N = ${bayes.trials} models`);
  has('exhibits/cheat-the-kernel', `${exhibit('cheat-the-kernel').exploits.length} exploits blocked · ${exhibit('cheat-the-kernel').guard_mutants_defined} mutants`);
});

test('the list loads with the view and keeps the rules of the page', () => {
  for (const cold of ['index.html', 'app.js']) assert.ok(!/lab_(cards|figs)/.test(text(cold)), `${cold} must not load the list`);
  for (const name of ['lab_cards.js', 'lab_figs.js']) assert.ok(!/\.style\b|innerHTML|eval\(|setInterval|^import /m.test(text(name)), `${name}: no inline styles, no innerHTML, no timers at rest`);
});

const chromeBin = findChromeBinary();
test('#lab in the browser: list, open lab, way back, filter, keys, phone', { skip: chromeBin ? false : 'no Chrome found', timeout: 120_000 }, async (t) => {
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const open = async (address, width = 1440, height = 900) => {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.problems = [];
      addEventListener('error', (e) => problems.push(e.message));
      addEventListener('unhandledrejection', (e) => problems.push(String(e.reason)));
      addEventListener('securitypolicyviolation', (e) => problems.push('CSP ' + e.violatedDirective));
      window.until = async (ready, tries = 400) => { for (let i = 0; i < tries && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); return Boolean(ready()); };
      window.mode = () => document.getElementById('lab-view')?.dataset.labMode;
      window.active = () => document.querySelector('.lc-card.active')?.dataset.lab ?? '';
      window.frames2 = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));` });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
    assert.ok(await cdp.evalJs('until(() => mode() && document.fonts.status === "loaded")'), address);
    return cdp;
  };

  await t.test('desktop', async () => {
    const cdp = await open('#lab/all');
    const seen = await cdp.evalJs(`(async () => {
      const out = {};
      const list = document.querySelector('.lc-list');
      const cards = () => [...document.querySelectorAll('.lc-card')].filter((n) => !n.hidden);
      const get = (id) => document.getElementById(id);
      out.start = [mode(), cards().length, document.querySelector('.lc-count').textContent, getComputedStyle(document.querySelector('.lab-main')).display];
      out.column = new Set(cards().map((n) => Math.round(n.getBoundingClientRect().left))).size;
      out.clipped = [...document.querySelectorAll('.lc-list span, .lc-list h3')].filter((n) => n.clientWidth && n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent.slice(0, 40));
      out.noTip = [...document.querySelectorAll('.lc-card, .lc-chip, .lc-row, .lc-spots rect, .lc-fold, .lc-back')].filter((n) => !n.dataset.tip && !n.dataset.tipKey && !n.id.startsWith('lab-tab-')).length;
      const chip = [...document.querySelectorAll('.lc-chip')].find((n) => n.textContent.startsWith('OPEN'));
      chip.click();
      out.filter = [cards().map((n) => n.dataset.lab), document.querySelector('.lc-count').textContent, chip.getAttribute('aria-pressed')];
      chip.click();
      out.all = cards().length;
      list.scrollTop = 1500;
      await frames2();
      const at = list.scrollTop;
      const card = cards().find((n) => n.getBoundingClientRect().top > 300);
      const key = card.dataset.lab;
      card.click();
      await until(() => mode() === 'open');
      out.opened = [location.hash === '#lab/' + key, active() === key, card.getAttribute('aria-current')];
      history.back();
      await until(() => mode() === 'list');
      await frames2();
      out.back = [location.hash, Math.abs(list.scrollTop - at) < 2, active()];
      cards()[0].focus();
      cards()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      out.key = document.activeElement === cards()[1];
      const drawn = document.querySelector('#lab-tab-chain canvas');
      const ink = () => drawn.getContext('2d').getImageData(0, 0, drawn.width, drawn.height).data.reduce((a, b) => a + b, 0);
      list.scrollTop = 0;
      await frames2();
      const rest = ink();
      await new Promise((r) => setTimeout(r, 300));
      out.still = rest > 0 && ink() === rest;
      get('lab-tab-chain').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      await new Promise((r) => setTimeout(r, 700));
      out.moves = ink() !== rest;
      get('lab-tab-chain').dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
      out.rests = ink() === rest;
      out.problems = problems;
      return out;
    })()`);
    assert.deepEqual(seen.start, ['list', keys.length, `${keys.length} LABS`, 'none']);
    assert.equal(seen.column, 1, 'one vertical list');
    assert.deepEqual(seen.clipped, []);
    assert.equal(seen.noTip, 0);
    assert.deepEqual(seen.filter, [keys.filter((key) => CARDS[key][4] === 'open'), `3 OF ${keys.length} LABS`, 'true']);
    assert.equal(seen.all, keys.length);
    assert.deepEqual(seen.opened, [true, true, 'page']);
    assert.deepEqual(seen.back, ['#lab/all', true, '']);
    assert.deepEqual([seen.key, seen.still, seen.moves, seen.rests], [true, true, true, true]);
    assert.deepEqual(seen.problems, []);
  });

  await t.test('the start opens the first lab where the list fits beside it, and the list on phones', async () => {
    const first = THEMES[0][1][0];
    for (const [width, height, expected] of [[1440, 900, 'open'], [768, 1024, 'open'], [390, 844, 'list']]) {
      const cdp = await open('#lab', width, height);
      const now = () => cdp.evalJs('[mode(), active(), location.hash]');
      const start = expected === 'open' ? ['open', first, `#lab/${first}`] : ['list', '', '#lab'];
      assert.deepEqual(await now(), start, `${width} px`);
      if (expected === 'list') continue;
      assert.ok(await cdp.evalJs(`until(() => document.getElementById('lab-${first}-panel').childElementCount)`), 'the first lab loads');
      // The way to the full list, by button and by address, and the tab LAB comes back to where the reader was.
      await cdp.evalJs(`document.querySelector('.lc-back').click(); until(() => mode() === 'list')`);
      assert.deepEqual(await now(), ['list', '', '#lab/all']);
      await cdp.evalJs(`document.getElementById('tab-index').click(); document.getElementById('tab-lab').click()`);
      assert.deepEqual(await now(), ['list', '', '#lab/all']);
      await cdp.evalJs(`location.hash = '#lab'; until(() => mode() === 'open')`);
      assert.deepEqual(await now(), start);
      await cdp.evalJs(`location.hash = '#lab/cone'; until(() => active() === 'cone')`);
      await cdp.evalJs(`document.getElementById('tab-index').click(); document.getElementById('tab-lab').click()`);
      assert.deepEqual(await now(), ['open', 'cone', '#lab/cone']);
      assert.deepEqual(await cdp.evalJs('problems'), []);
    }
  });

  await t.test('addresses', async () => {
    const cdp = await open('#lab/exhibits');
    const go = (hash) => cdp.evalJs(`(async () => { location.hash = '${hash}'; await new Promise((r) => setTimeout(r, 250)); return [mode(), active(), document.querySelector('.lab-toolbar').dataset.lab ?? '']; })()`);
    assert.equal(await cdp.evalJs('mode()'), 'list');
    assert.deepEqual(await go('#lab/bell'), ['open', 'bell', 'bell']);
    assert.deepEqual(await go('#lab/hensen2015_e4'), ['open', 'bell', 'bell']);
    assert.deepEqual(await go('#exhibits/eleven-broken-chips'), ['open', 'exhibits/broken-chips', 'exhibits']);
    assert.deepEqual(await go('#lab/exhibits/dark-energy'), ['open', 'exhibits/dark-energy', 'exhibits']);
    assert.ok(await cdp.evalJs(`until(() => document.querySelector('#lab-exhibits-panel .exh-detail'))`));
    for (const lens of ['omnibus', 'campaigns', 'bridges', 'micro_labs']) assert.deepEqual(await go(`#lab/${lens}`), ['open', 'v2', 'v2']);
    assert.equal((await go('#lab/nothing-here'))[0], 'list');
    assert.equal((await go('#lab/exhibits/nothing-here'))[0], 'list');
    assert.equal((await go('#exhibits'))[0], 'list');
    assert.deepEqual(await cdp.evalJs('problems'), []);
  });

  for (const [width, height, beside] of [[1440, 900, 'wide'], [1024, 768, 'slim'], [390, 844, 'none'], [320, 640, 'none']]) {
    await t.test(`beside an open lab at ${width} px`, async () => {
      const cdp = await open('#lab/magic', width, height);
      const seen = await cdp.evalJs(`(async () => {
        await frames2();
        const view = document.getElementById('lab-view');
        const card = document.getElementById('lab-tab-magic').getBoundingClientRect();
        const list = document.querySelector('.lc-list').getBoundingClientRect();
        const out = [view.dataset.labList, view.scrollWidth - view.clientWidth, document.documentElement.scrollWidth - innerWidth, card.height > 0 && card.top >= list.top && card.bottom <= list.bottom + 1];
        const next = document.querySelector('.lc-next');
        if (next.offsetParent) { next.click(); await until(() => active() !== 'magic'); out.push(active()); document.querySelector('.lc-bar .btn').click(); await until(() => mode() === 'list'); out.push(mode(), view.scrollWidth - view.clientWidth, document.querySelector('.lc-list').scrollWidth - document.querySelector('.lc-list').clientWidth); }
        else { document.querySelector('.lc-fold').click(); out.push(view.dataset.labList); localStorage.removeItem('ppl_lab_list'); }
        return [out, problems];
      })()`);
      const after = beside === 'none' ? ['exhibits/magic-and-contextuality', 'list', 0, 0] : [beside === 'wide' ? 'slim' : 'wide'];
      assert.deepEqual(seen, [[beside, 0, 0, beside !== 'none', ...after], []]);
    });
  }
});
