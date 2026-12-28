// #lab/sprinkle: Poisson sprinklings into a causal diamond of flat 1+1D Minkowski space, and the mean of the
// Benincasa-Dowker action. All arithmetic is in crates/physproof-sprinkle; this file only draws and listens.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;

const LIMIT = 'PhysProof.Foundations.Pregeometry.BenincasaDowkerTwoDimensionalLimit';
const WAVE = 'PhysProof.Foundations.Pregeometry.BenincasaDowkerTwoDimensionalDAlembertian';
const RUN_BLOCK = 10_000;
const RUN_MOST = 100_000;
const GRID_TARGET = 1000;
const TIP_TARGET = 100_000;
const SLICE_MS = 7;
const REDRAW_MS = 250;

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}
function svg(tag, attributes = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== null) node.textContent = text;
  return node;
}
/** A rollover: the technical sentence first, then the same in plain words. */
function tip(node, title, tag, technical, plain) {
  node.dataset.tip = `${technical}\x1e${plain}`;
  node.dataset.tipTitle = title;
  node.dataset.tipTag = tag;
  return node;
}
function button(label, action, className = '') {
  const node = el('button', `btn btn-xs ${className}`.trim(), label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
/** Sets the text only if it differs, so that an unchanged value costs no layout. */
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
const fixed = (value, digits) => value.toFixed(digits).replace('-', '−');
const whole = (value) => value.toLocaleString('en-US').replace('-', '−');
const digitsFor = (error) => (error >= 10 ? 0 : error >= 1 ? 1 : error >= 0.1 ? 2 : 3);
const showMean = (value) => (value < 10 ? fixed(value, 2) : value < 100 ? fixed(value, 1) : whole(Math.round(value)));

function addStylesheet() {
  if (document.getElementById('lab-sprinkle-css-link')) return;
  const link = el('link');
  link.id = 'lab-sprinkle-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_sprinkle.css');
  document.head.append(link);
}
async function loadCore() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(assetUrl('/lab_sprinkle.wasm')));
  return instance.exports;
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const w = await loadCore();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  let expected = 200; // rho V
  let rapidity = 0;
  let seed = 1;
  let points = 0;
  let selected = -1;
  let probe = -1;
  const shown = [true, false, false];
  let size = { width: 0, height: 0 };
  let unit = 1;
  let baseFrame = 0;
  let paused = false;
  let halted = false;
  let runTarget = RUN_BLOCK;
  let loop = 0;
  let lastDraw = 0;

  const card = (title) => {
    const section = el('section', 'pn bd-card');
    section.append(el('h3', 'bd-title', title));
    return section;
  };

  /* Picture */

  const main = card('POISSON SPRINKLING OF A CAUSAL DIAMOND IN FLAT 1+1D MINKOWSKI SPACE');
  const figure = el('div', 'bd-figure');
  figure.id = 'bd-figure';
  figure.tabIndex = 0;
  figure.setAttribute('role', 'group');
  figure.setAttribute('aria-label', 'Sprinkled causal set in the diamond. Arrow keys select a point, Shift with arrow keys a second one, Escape clears.');
  const base = el('canvas');
  const overlay = el('canvas');
  const corner = el('div', 'bd-corner bd-corner-top');
  const scaleNote = el('div', 'bd-corner bd-corner-bottom');
  figure.append(base, overlay, corner, scaleNote);
  const status = el('p', 'bd-status');
  status.id = 'bd-status';
  status.setAttribute('role', 'status');

  const legend = el('ul', 'bd-legend');
  const key = (mark, label, title, technical, plain) => {
    const item = el('li');
    const sample = svg('svg', { viewBox: '0 0 14 12', 'aria-hidden': 'true' });
    sample.append(mark);
    item.append(sample, el('span', '', label));
    legend.append(tip(item, title, 'ORDER', technical, plain));
  };
  key(svg('circle', { cx: 7, cy: 6, r: 4, fill: 'var(--neon)' }), 'L₀', 'Layer L₀ of q', 'L₀ = {y ≺ q : |(y, q)| = 0}, the elements linked to q from below. The open interval (y, q) excludes both ends.', 'The direct predecessors: nothing lies between them and the chosen point.');
  key(svg('rect', { x: 3.4, y: 2.4, width: 7.2, height: 7.2, fill: 'var(--pillar)' }), 'L₁', 'Layer L₁ of q', 'L₁ = {y ≺ q : |(y, q)| = 1}.', 'Points in the past with exactly one point in between.');
  key(svg('path', { d: 'M7 1.5L11.8 10H2.2Z', fill: 'var(--ink-0)' }), 'L₂', 'Layer L₂ of q', 'L₂ = {y ≺ q : |(y, q)| = 2}.', 'Points in the past with exactly two points in between.');
  key(svg('circle', { cx: 7, cy: 6, r: 2.6, fill: '#7f93b5' }), 'rest of past', 'Past of q', 'J⁻(q): t(q) − t(y) ≥ |x(q) − x(y)|. In null coordinates u(y) ≤ u(q) and v(y) ≤ v(q).', 'Everything that could have influenced the chosen point.');
  key(svg('circle', { cx: 7, cy: 6, r: 3, fill: 'none', stroke: '#c5cedb', 'stroke-width': 1.3 }), 'future', 'Future of q', 'J⁺(q): the elements z with q ≺ z.', 'Everything the chosen point can influence.');
  key(svg('path', { d: 'M1 11L13 1', stroke: '#6d82a6', 'stroke-width': 1.2 }), 'pair counted in N₀, N₁ or N₂', 'Counted pairs', 'One line per ordered pair x ≺ y with |(x, y)| = k for the values k switched on. For k = 0 this is the Hasse diagram.', 'A thin line joins two points if one can influence the other and few points lie in between.');

  const left = el('div', 'bd-left');
  left.append(figure, legend);

  /* This realization */

  const right = el('div', 'bd-right');
  const sum = el('div', 'bd-sum');
  sum.id = 'bd-sum';
  const term = (label, weight, className, ...texts) => {
    const cell = el('div', `bd-term ${className}`.trim());
    const value = el('span', 'bd-term-v');
    cell.append(el('span', 'bd-term-k', label), value, el('span', 'bd-term-k', weight));
    cell.tabIndex = 0;
    sum.append(tip(cell, ...texts));
    return value;
  };
  const terms = [
    term('N', '× 1', '', 'Number of elements N', 'EXACT INTEGER', 'N is Poisson distributed with mean ρV. The coefficient of N in S is 1 (bdElementCoefficient 2).', 'How many points this sprinkling has. It differs from one sprinkling to the next.'),
    term('N₀', '× (−2)', '', 'Interval count N₀', 'EXACT INTEGER', 'N₀ = #{x ≺ y : |(x, y)| = 0}, the number of links (causalSetIntervalCount 0). It enters S with coefficient −2.', 'Pairs in cause-and-effect order with nothing in between.'),
    term('N₁', '× 4', '', 'Interval count N₁', 'EXACT INTEGER', 'N₁ = #{x ≺ y : |(x, y)| = 1} (causalSetIntervalCount 1). It enters S with coefficient +4.', 'Ordered pairs with exactly one point in between.'),
    term('N₂', '× (−2)', '', 'Interval count N₂', 'EXACT INTEGER', 'N₂ = #{x ≺ y : |(x, y)| = 2} (causalSetIntervalCount 2). It enters S with coefficient −2.', 'Ordered pairs with exactly two points in between.'),
    term('S', 'sum', 'bd-term-s', 'Action of this sprinkling', 'ONE REALIZATION', 'S = N − 2N₀ + 4N₁ − 2N₂ for the causal set in the picture. The identity is causalSetAction2d_eq; the integers are counted in WebAssembly.', 'The action of this one random set. It is usually far from 1; only the average over many sets is 1.'),
  ];

  const sliders = {};
  function slider(name, label, { min, max, step, value, write }, texts) {
    const row = el('label', 'bd-slider');
    const head = el('span', 'bd-slider-head');
    const out = el('span', 'bd-slider-value');
    head.append(el('span', '', label), out);
    const input = el('input');
    input.type = 'range';
    input.id = `bd-${name}`;
    Object.assign(input, { min, max, step, value });
    input.addEventListener('input', () => write(Number(input.value)));
    row.append(head, input);
    sliders[name] = { input, out };
    return tip(row, ...texts);
  }
  const TEN = w.ln(10);
  const controls = [
    slider('density', 'Expected number ρV', { min: -1, max: 3.3, step: 0.01, value: 2.3, write: (x) => { expected = w.exp(x * TEN); sprinkle(); restart(); } }, ['Expected number ρV', 'CONTROL', 'Density ρ times spacetime volume V = widthU·widthV/2, logarithmic from 0.1 to about 2,000. N ~ Poisson(ρV), and the N positions are independent and uniform in the diamond.', 'How many points to expect. More points mean a finer sampling of the same piece of spacetime.']),
    slider('boost', 'Rapidity η of the diamond', { min: -1.2, max: 1.2, step: 0.05, value: 0, write: (x) => { rapidity = x; layout(); } }, ['Rapidity η', 'CONTROL', 'widthU = √2·e^η and widthV = √2·e^(−η), so V = widthU·widthV/2 = 1 for every η. The order depends only on the signs of Δu and Δv, so every interval count is unchanged.', 'The same region seen by a moving observer. Its shape changes, its volume and all counts stay.']),
  ];

  const buttons = el('div', 'bd-row');
  const fresh = button('NEW SPRINKLING', () => { seed += 1; sprinkle(); });
  fresh.id = 'bd-new';
  tip(fresh, 'New sprinkling', 'CONTROL', 'Draws N ~ Poisson(ρV) and N uniform positions with the next seed of xoshiro256++.', 'Throws a new set of random points into the same diamond.');
  buttons.append(fresh);
  const pairButtons = [0, 1, 2].map((k) => {
    const node = button(`N${'₀₁₂'[k]} PAIRS`, () => { shown[k] = !shown[k]; node.setAttribute('aria-pressed', String(shown[k])); drawBase(); }, 'bd-toggle');
    node.id = `bd-pairs-${k}`;
    node.setAttribute('aria-pressed', String(shown[k]));
    buttons.append(tip(node, `Pairs counted in N${'₀₁₂'[k]}`, 'DISPLAY', `Draws a line for each pair x ≺ y with exactly ${k} elements strictly between.`, `Shows or hides the lines for pairs with ${k === 0 ? 'nothing' : k === 1 ? 'one point' : 'two points'} in between.`));
    return node;
  });

  /* Histogram */

  const meanBox = el('div', 'bd-mean');
  const meanRow = (label, className, ...texts) => {
    const row = el('div', 'bd-mean-row');
    const value = el('span', className);
    row.append(el('span', '', label), value);
    row.tabIndex = 0;
    meanBox.append(tip(row, ...texts));
    return value;
  };
  const provedOut = meanRow('E[S] = 1 − e^(−ρV), proved', 'bd-proved', 'Expectation of S', 'PROVED IN LEAN', 'expected_sprinkledAction: ∫ S d(Poisson law of the diamond D, mean r) = 1 − e^(−r), for every D and every r ≥ 0. The decimal digits shown are floating point.', 'The exact average over all possible sprinklings.');
  const meanOut = meanRow('sample mean ± standard error', 'bd-numeric', 'Sample mean of S', 'MONTE CARLO', 'Mean of S over independent sprinklings with standard error s/√n. Compared with the theorem expected_sprinkledAction, but not itself covered by a proof.', 'The average over the sprinklings done so far, and how far it may be off by chance.');
  const spreadOut = meanRow('sample standard deviation of S', 'bd-numeric', 'Scatter of S', 'MONTE CARLO', 'Sample standard deviation s of S. No theorem about the variance is on this page.', 'How far a single sprinkling typically lies from the average.');
  const histogram = svg('svg', { class: 'bd-chart', id: 'bd-histogram', role: 'img', 'aria-label': 'Histogram of the action over many sprinklings' });
  tip(histogram, 'Distribution of S', 'MONTE CARLO', 'Histogram of S over the sampled sprinklings at the current ρV, over mean ± 4s, linear counts. Green: proved E[S]. Amber: sample mean ± 1 standard error. Cyan: the bin of the sprinkling in the picture.', 'Each bar says how often a value of the action came up. The bars are wide even though the average is close to 1.');
  const runRow = el('div', 'bd-row');
  const runButton = button('PAUSE', () => {
    if (done()) runTarget = Math.min(RUN_MOST, runTarget + RUN_BLOCK);
    else halted = !halted;
    wake();
  });
  runButton.id = 'bd-run';
  tip(runButton, 'Monte Carlo run', 'CONTROL', 'Sprinklings run in WebAssembly in slices of 7 ms per frame. 10,000 at a time, at most 100,000 per value of ρV.', 'Stops or continues the averaging. It stops by itself when the target is reached.');
  const progress = el('span', 'bd-note');
  progress.id = 'bd-progress';
  runRow.append(runButton, progress);

  right.append(sum, status, ...controls, buttons, meanBox, histogram, runRow);
  const stage = el('div', 'bd-stage');
  stage.append(left, right);
  main.append(stage);

  /* Expectations and curves */

  const means = card('EXPECTATIONS AGAINST MONTE CARLO');
  const counts = el('table', 'bd-table bd-counts');
  counts.id = 'bd-counts';
  const headOf = (labels) => {
    const row = el('tr');
    for (const [label, className = '', ...texts] of labels) {
      const cell = el('th', className, label);
      cell.scope = 'col';
      if (texts.length) tip(cell, ...texts);
      row.append(cell);
    }
    const head = el('thead');
    head.append(row);
    return head;
  };
  counts.append(headOf([
    ['at the current ρV'],
    ['this sprinkling'],
    ['sample mean ± s.e.', 'bd-head-numeric', 'Sample mean', 'MONTE CARLO', 'Mean over the sprinklings of the run, with the standard error of the mean.', 'The average found by trying many sprinklings.'],
    ['proved expectation, evaluated', 'bd-head-proved', 'Proved expectation', 'FORMULA PROVED, DIGITS NUMERICAL', 'expected_sprinkledIntervalCount: E[N_k] = r²∫₀¹∫₀¹(1−x)(1−y)(rxy)^k/k!·e^(−rxy) dx dy. Evaluated here by tanh-sinh quadrature after the substitution w = xy, which leaves one integral. That evaluation is unverified floating point.', 'What the proved formula gives when a computer works it out in ordinary rounded numbers.'],
    ['(mean − E)/s.e.', '', 'Deviation in standard errors', 'MONTE CARLO', 'Difference between sample mean and formula, in units of the estimated standard error. Values within about ±2 are expected in most cases.', 'How surprising the difference is. Small numbers are normal chance.'],
  ]));
  const countBody = el('tbody');
  const countRows = ['N', 'N₀', 'N₁', 'N₂', 'S'].map((name, i) => {
    const row = el('tr');
    const head = el('th', '', name);
    head.scope = 'row';
    const cells = [el('td'), el('td'), el('td'), el('td')];
    row.append(head, ...cells);
    row.tabIndex = 0;
    tip(row, `E[${name}]`, 'FORMULA PROVED, DIGITS NUMERICAL', ['expected_sprinkledElementCount: E[N] = r.', ...[0, 1, 2].map((k) => `expected_sprinkledIntervalCount with k = ${k}.`), 'expected_sprinkledAction: E[S] = 1 − e^(−r).'][i], ['The average number of points.', 'The average number of direct links.', 'The average number of pairs with one point in between.', 'The average number of pairs with two points in between.', 'Four large averages combine, and almost everything cancels: about 1 is left.'][i]);
    countBody.append(row);
    return cells;
  });
  counts.append(countBody);
  const scroll = el('div', 'bd-scroll');
  scroll.append(counts);

  const charts = el('div', 'bd-charts');
  const chart = (id, title, note, ...texts) => {
    const box = el('div', 'bd-chart-box');
    const head = el('h4', 'bd-sub', title);
    head.tabIndex = 0;
    tip(head, ...texts);
    const node = svg('svg', { class: 'bd-chart bd-chart-tall', id, role: 'img', 'aria-label': title });
    box.append(head, node, el('p', 'bd-note', note));
    charts.append(box);
    return node;
  };
  const curve = chart('bd-curve', 'MEAN OF S AGAINST ρV', 'Green: 1 − e^(−ρV), proved for every ρV ≥ 0. Dashed: limit 1. Amber: sample means ± 1 s.e. of 1,000 sprinklings each; bars that leave the frame are cut.', 'Mean of S', 'PROVED CURVE, SAMPLED POINTS', 'E[S] = 1 − e^(−ρV) with Monte Carlo means at 14 values of ρV. The bars are ± 1 standard error and grow with ρV because the scatter of S grows.', 'The average quickly settles at 1. The measured points get less certain on the right, because single results scatter more.');
  const spread = chart('bd-spread', 'SCATTER OF SINGLE SPRINKLINGS', 'Sample standard deviation of S, both axes logarithmic. The Lean files prove no statement about this growth. Convergence of the mean does not make a single sprinkling converge.', 'Standard deviation of S', 'MONTE CARLO', 'Sample standard deviation s of S over the same sprinklings. Variance is not treated in the Lean files.', 'With more points, single results lie further from the average, not closer.');
  const wave = chart('bd-wave', 'DISCRETE d’ALEMBERTIAN AT THE TIP', 'unitDiamond, V = 1/2, φ = (t² − x²)². Green: proved finite-ρ integral, evaluated numerically. Dashed: proved limit −16 = (−∂ₜ² + ∂ₓ²)φ(1, 0). Amber: sample means ± 1 s.e. of 100,000 sprinklings each.', 'E[Bφ] at the future tip', 'PROVED CURVE AND LIMIT, SAMPLED POINTS', 'B φ(q) = 2ρ(−φ(q) + 2Σ_{L₀}φ − 4Σ_{L₁}φ + 2Σ_{L₂}φ) with q the future tip. Its mean is given by expected_discreteDAlembertian2d_integral, its limit by quarticWaveField_dalembertian_tendsto.', 'A wave operator built only from counting neighbours in the past. On average it approaches the usual one; single sprinklings scatter very widely.');
  means.append(scroll, charts);

  /* Proofs */

  const proofs = card('PROVED IN LEAN');
  proofs.firstChild.classList.add('bd-head-proved');
  const table = el('table', 'bd-table bd-proofs');
  table.append(headOf([['theorem', 'bd-head-proved'], ['statement'], ['hypotheses']]));
  const body = el('tbody');
  for (const [name, statement, hypotheses, plain] of [
    ['causalSetAction2d_eq', 'benincasaDowkerAction 2 2 on C, ordered by Precedes, equals |C| − 2N₀ + 4N₁ − 2N₂', 'C any finite set of events (t, x)', 'The action is a simple count of points and close pairs.'],
    ['expected_sprinkledIntervalCount', 'E[N_k] = r²∫₀¹∫₀¹(1−x)(1−y)·(rxy)^k/k!·e^(−rxy) dx dy', 'D any Diamond (past, future with |Δx| < Δt); r ≥ 0; k ∈ ℕ', 'An exact formula for the average number of pairs with k points in between.'],
    ['expected_sprinkledAction', 'E[S] = 1 − e^(−r)', 'D any Diamond; r ≥ 0', 'The average action depends only on the expected number of points.'],
    ['expected_sprinkledAction_density', 'E_ρ[S] = 1 − e^(−ρV), V = Lebesgue volume of D.region', 'D any Diamond; density ρ ≥ 0. diamond_region_volume_real: V = widthU·widthV/2', 'The same with density and volume.'],
    ['expected_sprinkledAction_tendsto', 'E_ρ[S] → 1 as ρ → ∞', 'D any fixed Diamond', 'With ever denser points, the average tends to 1.'],
    ['expected_fixedSizeAction_pos', 'E[S | n points] = 1 exactly', 'D any Diamond; n ≥ 1 independent uniform points', 'With a fixed number of points the average is exactly 1, already for a single point.'],
    ['expected_sprinkledAction_conditioned_nonempty', 'E[S | N ≥ 1] = 1', 'D any Diamond; r > 0', 'The difference from 1 comes only from the chance that no point falls into the diamond.'],
    ['expected_bdgAction2d_tendsto', 'E_ρ[2S] → 2 as ρ → ∞', 'D any fixed Diamond', 'The same limit in the other common normalisation.'],
    ['sprinkledAction_twoPoint_zero_prob, sprinkledAction_twoPoint_two_prob', 'P(N = 2, S = 0) = P(N = 2, S = 2) = P(N = 2)/2', 'D any Diamond; r ≥ 0. Both are positive if r > 0', 'Two related points give 0, two unrelated points give 2. Single results really differ from the average.'],
    ['expected_discreteDAlembertian2d_integral', 'E_ρ[Bφ(q)] = 2ρ(−φ(q) + 2r∫₀¹∫₀¹ φ(place(1−s, 1−t))·K(rst) ds dt), K(z) = (1 − 2z + z²/2)e^(−z), r = ρV, q = D.future', 'D any Diamond; φ continuous; ρ ≥ 0', 'An exact formula for the average of the discrete wave operator.'],
    ['expected_discreteDAlembertian2d_tendsto_minkowskiBox', 'E_ρ[Bφ(q)] → (−∂ₜ² + ∂ₓ²)φ(q) as ρ → ∞', 'φ a DiamondTestField D: continuous, with continuous φ_t, φ_st, φ_sst, φ_sstt in the null coordinates (1−s, 1−t); φ = 0 on the edge t = 1; φ_t = φ_st = 0 on the edge s = 1. Also φ is C² at q', 'For suitable fields that vanish at the lower edges, the average tends to the usual wave operator.'],
    ['quarticWaveField_dalembertian_tendsto', 'E_ρ[Bφ(1, 0)] → −16 for φ = (t² − x²)²', 'unitDiamond: past (0, 0), future (1, 0)', 'The example in the plot above.'],
  ]) {
    const row = el('tr');
    const head = el('th', 'bd-name', name);
    head.scope = 'row';
    row.append(head, el('td', '', statement), el('td', '', hypotheses));
    row.tabIndex = 0;
    body.append(tip(row, name, 'PROVED IN LEAN', `${statement}. Hypotheses: ${hypotheses}.`, plain));
  }
  table.append(body);
  const open = (label, module, id, title, technical, plain) => {
    const node = button(label, () => onOpenSource?.(module));
    node.id = id;
    node.dataset.leanMod = module;
    return tip(node, title, 'LEAN SOURCE', technical, plain);
  };
  const links = el('div', 'bd-row');
  links.append(
    open('OPEN THE PROOF IN LEAN', LIMIT, 'bd-source', 'Action: Lean source', LIMIT, 'Opens the file with the proof of the average action.'),
    open('OPEN THE d’ALEMBERTIAN IN LEAN', WAVE, 'bd-source-wave', 'd’Alembertian: Lean source', WAVE, 'Opens the file with the proof about the wave operator.')
  );
  for (const [label, href, title] of [
    ['BENINCASA, DOWKER 2010 ↗', 'https://doi.org/10.1103/PhysRevLett.104.181301', 'The scalar curvature of a causal set, Phys. Rev. Lett. 104, 181301.'],
    ['BENINCASA, DOWKER, SCHMITZER 2011 ↗', 'https://doi.org/10.1088/0264-9381/28/10/105018', 'The random discrete action for 2-dimensional spacetime, Class. Quantum Grav. 28, 105018, arXiv:1011.5191.'],
    ['BUCK, DOWKER, JUBB, SURYA 2015 ↗', 'https://doi.org/10.1088/0264-9381/32/20/205004', 'Boundary terms for causal sets, Class. Quantum Grav. 32, 205004, arXiv:1502.05388.'],
  ]) {
    const link = el('a', 'btn btn-xs', label);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(tip(link, 'Paper', 'LITERATURE', title, 'Opens the paper at its publisher.'));
  }
  const list = (items) => {
    const node = el('ul', 'bd-list');
    for (const item of items) node.append(el('li', '', item));
    return node;
  };
  const column = (title, className, items) => {
    const node = el('div', 'bd-chart-box');
    node.append(el('h4', `bd-sub ${className}`, title), list(items));
    return node;
  };
  const pair = el('div', 'bd-pair');
  pair.append(
    column('NUMERICAL ILLUSTRATION', 'bd-head-numeric', [
      'N, N₀, N₁, N₂ and S of each sprinkling are exact integer counts made in WebAssembly. No proof covers this code.',
      'Positions are 52-bit floating-point numbers from a seeded pseudo-random generator, not samples of the Poisson law in the theorem.',
      'Sample means, standard errors, standard deviations and all sampled plots are Monte Carlo estimates.',
      'The digits of E[N_k], 1 − e^(−ρV) and the finite-ρ d’Alembertian come from proved formulas, evaluated in floating point without error bounds.',
      'The agreement of sample means with the formulas is a check of the page, not evidence for the theorems.',
    ]),
    column('NOT COVERED', 'bd-head-open', [
      'Variance, almost sure convergence, or convergence of single sprinklings. Only expectations are proved to converge.',
      'The action or operator smeared over a non-local scale.',
      'Curved 1+1D spacetimes and the curvature term of the action.',
      'Dimension 3 and higher, including 4.',
      'Regions of the plane other than causal diamonds.',
      'Test fields that do not vanish as required on the two past edges. Constant fields are treated separately: expected_discreteDAlembertian2d_const.',
    ])
  );
  proofs.append(
    el('p', 'bd-p', 'E is the expectation over the Poisson law: N ~ Poisson(r), then N independent uniform points in the diamond D. bdAction2d_flat_diamond_continuum_limit bundles the statements on E[S] for every D. Axiom closure of each theorem listed: [propext, Classical.choice, Quot.sound].'),
    table,
    links,
    pair
  );

  const root = el('div', 'bd-root');
  root.append(main, means, proofs);
  container.replaceChildren(root);

  /* The picture */

  let colour = {};
  const readColours = () => {
    const style = getComputedStyle(root);
    colour = Object.fromEntries(['neon', 'pillar', 'ink-0', 'ink-1', 'sorry'].map((name) => [name, style.getPropertyValue(`--${name}`).trim()]));
  };
  const view = (Type, pointer, length) => new Type(w.memory.buffer, pointer, length);
  const context = (canvas) => {
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const [width, height] = [Math.round(size.width * ratio), Math.round(size.height * ratio)];
    if (canvas.width !== width || canvas.height !== height) Object.assign(canvas, { width, height });
    const c = canvas.getContext('2d');
    c.setTransform(ratio, 0, 0, ratio, 0, 0);
    c.clearRect(0, 0, size.width, size.height);
    return c;
  };
  function sprinkle() {
    points = w.sprinkle(expected, seed);
    selected = -1;
    probe = -1;
    [points, w.count(0), w.count(1), w.count(2), w.action_shown()].forEach((value, i) => put(terms[i], whole(value)));
    put(sliders.density.out, showMean(expected));
    layout();
    drawNumbers();
  }
  function layout() {
    put(sliders.boost.out, `${fixed(rapidity, 2)}  (v/c = ${fixed(1 - 2 / (1 + w.exp(2 * rapidity)), 2)})`);
    put(corner, `seed ${seed}, N = ${whole(points)}, time runs up`);
    drawBase();
  }
  function drawBase() {
    if (baseFrame || paused || !size.width) return;
    baseFrame = requestAnimationFrame(() => {
      baseFrame = 0;
      unit = w.project(size.width, size.height, 22, rapidity);
      paintBase();
      paintOverlay();
    });
  }
  const quad = (c, corners) => {
    c.beginPath();
    corners.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
  };
  /** Pixel of the null coordinates (u, v) in [0, 1]². */
  const at = (u, v) => {
    const k = view(Float32Array, w.corner_ptr(), 8);
    return [k[0] + u * (k[2] - k[0]) + v * (k[6] - k[0]), k[1] + u * (k[3] - k[1]) + v * (k[7] - k[1])];
  };
  const PAIR_COLOURS = ['#6d82a6', '#8a63b8', '#8b8f98'];
  function paintBase() {
    const c = context(base);
    const xy = view(Float32Array, w.screen_ptr(), 2 * points);
    c.lineWidth = 1;
    c.strokeStyle = '#131a25';
    c.beginPath();
    for (let i = 1; i < 8; i++) for (const [a, b] of [[at(i / 8, 0), at(i / 8, 1)], [at(0, i / 8), at(1, i / 8)]]) {
      c.moveTo(...a);
      c.lineTo(...b);
    }
    c.stroke();
    c.strokeStyle = '#53637b';
    quad(c, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
    c.stroke();

    const pairs = view(Uint16Array, w.pairs_ptr(), 3 * w.pair_total());
    c.lineWidth = points > 700 ? 0.5 : 0.8;
    [2, 1, 0].filter((k) => shown[k]).forEach((k) => {
      c.strokeStyle = PAIR_COLOURS[k];
      c.globalAlpha = (k ? 0.55 : 1) * (points > 1200 ? 0.2 : points > 700 ? 0.32 : points > 250 ? 0.55 : 0.85);
      c.beginPath();
      for (let p = 0; p < pairs.length; p += 3) {
        if (pairs[p + 2] !== k) continue;
        const [i, j] = [2 * pairs[p], 2 * pairs[p + 1]];
        c.moveTo(xy[i], xy[i + 1]);
        c.lineTo(xy[j], xy[j + 1]);
      }
      c.stroke();
    });
    c.globalAlpha = 1;
    c.fillStyle = colour['ink-0'];
    const radius = points > 1200 ? 1.2 : points > 500 ? 1.6 : points > 120 ? 2.1 : 3;
    c.beginPath();
    for (let i = 0; i < points; i++) {
      c.moveTo(xy[2 * i] + radius, xy[2 * i + 1]);
      c.arc(xy[2 * i], xy[2 * i + 1], radius, 0, 2 * Math.PI);
    }
    c.fill();
    // Scale bar for V = 1: the view is fitted to the diamond, so the bar shrinks when a boost stretches it.
    const [x, y] = [size.width - 10, size.height - 29];
    c.strokeStyle = colour['ink-1'];
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(x - unit / 4, y);
    c.lineTo(x, y);
    c.stroke();
    put(scaleNote, 'V = 1, bar = √V/4');
  }
  const SHAPES = [
    (c, x, y, r) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, 2 * Math.PI); },
    (c, x, y, r) => c.rect(x - 0.9 * r, y - 0.9 * r, 1.8 * r, 1.8 * r),
    (c, x, y, r) => { c.moveTo(x, y - 1.25 * r); c.lineTo(x + 1.15 * r, y + 0.8 * r); c.lineTo(x - 1.15 * r, y + 0.8 * r); c.closePath(); },
  ];
  function paintOverlay() {
    const c = context(overlay);
    if (selected < 0) return void describe();
    const xy = view(Float32Array, w.screen_ptr(), 2 * points);
    const [u, v] = [w.point_u(selected), w.point_v(selected)];
    const layers = [4, 5, 6].map((what) => w.classify(selected, what));
    const past = w.classify(selected, 1);
    const future = w.classify(selected, 2);
    const between = probe >= 0 ? w.interval(selected, probe) : -1;
    const classes = view(Uint8Array, w.class_ptr(), points);

    c.fillStyle = '#000000';
    c.globalAlpha = 0.6;
    c.fillRect(0, 0, size.width, size.height - 40);
    c.globalAlpha = 1;
    c.lineWidth = 1;
    quad(c, [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]);
    c.strokeStyle = '#53637b';
    c.stroke();
    for (const [corners, fill] of [[[at(0, 0), at(u, 0), at(u, v), at(0, v)], '#0a1826'], [[at(u, v), at(1, v), at(1, 1), at(u, 1)], '#11141b']]) {
      quad(c, corners);
      c.globalAlpha = 0.72;
      c.fillStyle = fill;
      c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = '#4b5c78';
      c.stroke();
    }
    if (between >= 0) {
      const [pu, pv] = [w.point_u(probe), w.point_v(probe)];
      quad(c, [at(u, v), at(pu, v), at(pu, pv), at(u, pv)]);
      c.strokeStyle = colour.sorry;
      c.lineWidth = 1.4;
      c.stroke();
    }
    const spot = (i) => [xy[2 * i], xy[2 * i + 1]];
    const small = points > 1200 ? 1.7 : points > 500 ? 2 : points > 120 ? 2.4 : 3.2;
    const big = points > 1200 ? 3.4 : points > 120 ? 4.4 : 5.4;
    const each = (wanted, draw) => {
      c.beginPath();
      for (let i = 0; i < points; i++) if ((classes[i] & 127) === wanted) draw(...spot(i));
    };
    c.fillStyle = '#7f93b5';
    each(1, (x, y) => SHAPES[0](c, x, y, small));
    c.fill();
    c.strokeStyle = colour['ink-1'];
    c.lineWidth = 1.2;
    each(2, (x, y) => SHAPES[0](c, x, y, small));
    c.fillStyle = '#000000';
    c.fill();
    c.stroke();
    // Links of the selected point downwards.
    c.strokeStyle = colour.neon;
    c.lineWidth = 1;
    each(4, (x, y) => { c.moveTo(...spot(selected)); c.lineTo(x, y); });
    c.stroke();
    [colour.neon, colour.pillar, colour['ink-0']].forEach((fill, k) => {
      c.fillStyle = fill;
      each(4 + k, (x, y) => SHAPES[k](c, x, y, big));
      c.fill();
    });
    if (between >= 0) {
      c.strokeStyle = colour.sorry;
      c.lineWidth = 1.4;
      c.beginPath();
      for (let i = 0; i < points; i++) if (classes[i] & 128) SHAPES[0](c, ...spot(i), big + 3);
      c.stroke();
    }
    const ring = (i, stroke, r) => {
      c.beginPath();
      SHAPES[0](c, ...spot(i), r);
      c.strokeStyle = stroke;
      c.lineWidth = 2;
      c.stroke();
    };
    c.beginPath();
    SHAPES[0](c, ...spot(selected), big);
    c.fillStyle = colour['ink-0'];
    c.fill();
    ring(selected, colour.neon, big + 3.5);
    if (probe >= 0) ring(probe, colour.sorry, big + 3.5);
    describe({ layers, past, future, between });
  }
  function describe(found) {
    if (!found) {
      put(status, points ? 'Select a point q for its past, future and layers L₀, L₁, L₂. Point at a second one for the number of elements between the two.' : 'The sprinkling is empty: N = 0 and S = 0. This happens with probability e^(−ρV), and is why E[S] < 1.');
      return;
    }
    const { layers, past, future, between } = found;
    const pairText = probe < 0 ? 'Point at a second element for the interval between them.'
      : between < 0 ? 'Second element: unrelated to q (spacelike), so the pair is not counted.'
      : `Second element: ${probe < selected ? 'in the past' : 'in the future'} of q, ${between} ${between === 1 ? 'element' : 'elements'} between. ${between < 3 ? `The pair counts in N${'₀₁₂'[between]}, weight ${['−2', '+4', '−2'][between]}.` : 'The pair does not enter S.'}`;
    put(status, `q: |past| = ${past}, |future| = ${future}, unrelated: ${points - 1 - past - future}\n|L₀| = ${layers[0]}, |L₁| = ${layers[1]}, |L₂| = ${layers[2]}\n${pairText}`);
  }
  function choose(i, second = -1) {
    if (i === selected && second === probe) return;
    selected = i;
    probe = second;
    paintOverlay();
  }
  const local = (event) => {
    const box = figure.getBoundingClientRect();
    return [event.clientX - box.left, event.clientY - box.top];
  };
  figure.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch' || selected < 0) return;
    const i = w.nearest(...local(event), 14);
    choose(selected, i === selected ? -1 : i);
  });
  figure.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch' && selected >= 0) choose(selected);
  });
  let touched = false;
  figure.addEventListener('pointerdown', (event) => { touched = event.pointerType === 'touch'; });
  figure.addEventListener('click', (event) => {
    const i = w.nearest(...local(event), 26);
    // A finger cannot hover: the point tapped before becomes the second one of the pair.
    choose(i, touched && i >= 0 && i !== selected ? selected : -1);
  });
  figure.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (event.key === 'Escape' && selected >= 0) choose(-1);
    else if (way && points) {
      if (selected < 0) choose(w.nearest(size.width / 2, size.height / 2, 1e6));
      else {
        const from = event.shiftKey && probe >= 0 ? probe : selected;
        const next = w.neighbour(from, ...way);
        if (next >= 0) choose(...(event.shiftKey ? [selected, next === selected ? -1 : next] : [next]));
      }
    } else return;
    event.preventDefault();
    event.stopPropagation();
  });

  /* Charts */

  const tidy = (value) => value.toFixed(1);
  /** Fills an SVG in its own pixels. `x` and `y` are {from, to, log, ticks: [[value, label]]}. */
  function plot(node, x, y, fill, margin = { left: 38, right: 8, top: 8, bottom: 32 }, label = 'ρV') {
    const { width, height } = node.getBoundingClientRect();
    if (width < 40) return;
    const scale = (axis, a, b) => {
      const f = axis.log ? w.ln : (value) => value;
      const [low, high] = [f(axis.from), f(axis.to)];
      return (value) => a + ((b - a) * (f(value) - low)) / (high - low);
    };
    const px = scale(x, margin.left, width - margin.right);
    const py = scale(y, height - margin.bottom, margin.top);
    const clamp = (value) => Math.max(margin.top, Math.min(height - margin.bottom, value));
    node.setAttribute('viewBox', `0 0 ${tidy(width)} ${tidy(height)}`);
    const parts = [];
    let grid = '';
    for (const [value, text] of y.ticks) {
      grid += `M${margin.left} ${tidy(py(value))}H${tidy(width - margin.right)}`;
      parts.push(svg('text', { x: margin.left - 5, y: tidy(py(value) + 4), 'text-anchor': 'end' }, text));
    }
    for (const [value, text] of x.ticks) parts.push(svg('text', { x: tidy(px(value)), y: tidy(height - margin.bottom + 14), 'text-anchor': 'middle' }, text));
    parts.push(svg('text', { x: tidy(width - margin.right), y: tidy(height - 4), 'text-anchor': 'end' }, label));
    const inside = fill({ px, py, clamp, width, height, bottom: height - margin.bottom, margin });
    node.replaceChildren(svg('path', { class: 'bd-grid', d: grid }), ...inside, svg('path', { class: 'bd-axis', d: `M${margin.left} ${margin.top}V${tidy(height - margin.bottom)}H${tidy(width - margin.right)}` }), ...parts);
  }
  const line = (points2) => points2.map(([a, b], i) => `${i ? 'L' : 'M'}${tidy(a)} ${tidy(b)}`).join('');
  const steps = (from, to, count, f) => Array.from({ length: count + 1 }, (_, i) => f(from * w.exp((w.ln(to / from) * i) / count)));
  /** Points with bars of one standard error, cut at the frame. A mean outside the frame is an arrowhead at its edge. */
  function measured(count, meanAt, stat, { px, py, clamp }) {
    let bars = '';
    let dots = '';
    for (let i = 0; i < count; i++) {
      if (stat(i, 0) < 100) continue;
      const [x, mean, error] = [px(meanAt(i)), stat(i, 1), stat(i, 3)];
      const y = py(mean);
      bars += `M${tidy(x)} ${tidy(clamp(py(mean - error)))}V${tidy(clamp(py(mean + error)))}`;
      if (clamp(y) === y) dots += `M${tidy(x - 3)} ${tidy(y)}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`;
      else dots += `M${tidy(x)} ${tidy(clamp(y))}l-4 ${y < clamp(y) ? 7 : -7}h8Z`;
    }
    return [svg('path', { class: 'bd-line-numeric', d: bars }), svg('path', { class: 'bd-dots', d: dots })];
  }
  const DECADES = [[0.1, '0.1'], [1, '1'], [10, '10'], [100, '100'], [1000, '1000']];

  function drawHistogram() {
    const bins = w.histogram(61);
    if (!bins) return histogram.replaceChildren();
    const [low, step] = [w.bin_low(), w.bin_width()];
    const heights = Array.from({ length: bins }, (_, i) => w.bin(i));
    const top = Math.max(...heights);
    const [mean, error] = [w.run_stat(4, 1), w.run_stat(4, 3)];
    const [from, to] = [low - 0.5, low + bins * step - 0.5];
    const each = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find((s) => (to - from) / s <= 7) ?? 2000;
    const ticks = [];
    const edge = (to - from) * 0.05; // a label nearer to the frame than this would be cut
    for (let t = Math.ceil((from + edge) / each) * each; t <= to - edge; t += each) ticks.push([t, whole(t)]);
    plot(histogram, { from, to, ticks }, { from: 0, to: top * 1.22, ticks: [] }, ({ px, py, bottom, width }) => {
      let bars = '';
      let here = '';
      const s = w.action_shown();
      heights.forEach((n, i) => {
        const [a, b] = [px(from + i * step), px(from + (i + 1) * step)];
        const d = `M${tidy(a + 0.5)} ${tidy(bottom)}V${tidy(py(n))}H${tidy(b - 0.5)}V${tidy(bottom)}Z`;
        if (s >= low + i * step && s < low + (i + 1) * step) here = `${d}M${tidy(a)} ${tidy(bottom)}h${tidy(b - a)}v3h${tidy(a - b)}Z`;
        else bars += d;
      });
      const [a, b, m, e] = [px(mean - error), px(mean + error), px(mean), px(w.expected_action(expected))];
      const flip = m > width * 0.6;
      const outside = here ? '' : `, S = ${whole(s)} is ${s < low ? 'left' : 'right'} of the frame`;
      return [
        svg('path', { class: 'bd-bars', d: bars }),
        svg('path', { class: 'bd-bar-here', d: here }),
        svg('path', { class: 'bd-band', d: `M${tidy(a)} 20H${tidy(b)}V${tidy(bottom)}H${tidy(a)}Z` }),
        svg('path', { class: 'bd-line-numeric', d: `M${tidy(m)} 20V${tidy(bottom)}` }),
        svg('path', { class: 'bd-line-proved', d: `M${tidy(e)} 8V${tidy(bottom)}` }),
        svg('text', { class: 'bd-t-proved', x: tidy(e + (flip ? -5 : 5)), y: 16, 'text-anchor': flip ? 'end' : 'start' }, 'proved mean'),
        svg('text', { x: 9, y: 16 }, `n = ${whole(w.run_stat(4, 0))}${outside}`),
      ];
    }, { left: 4, right: 4, top: 8, bottom: 32 }, 'action S of one sprinkling');
  }
  const gridStat = (i, what) => w.grid_stat(i, 4, what);
  const here = (px, top, bottom) => svg('path', { class: 'bd-here', d: `M${tidy(px(expected))} ${top}V${tidy(bottom)}` });
  function drawCurves() {
    const x = { from: 0.08, to: 2500, log: true, ticks: DECADES };
    plot(curve, x, { from: -3, to: 5, ticks: [-2, 0, 1, 2, 4].map((v) => [v, whole(v)]) }, (at2) => [
      here(at2.px, at2.margin.top, at2.bottom),
      svg('path', { class: 'bd-line-limit', d: `M${tidy(at2.px(0.08))} ${tidy(at2.py(1))}H${tidy(at2.px(2500))}` }),
      svg('path', { class: 'bd-line-proved', d: line(steps(0.08, 2500, 90, (r) => [at2.px(r), at2.py(w.expected_action(r))])) }),
      ...measured(w.grid_size(), w.grid_mean, gridStat, at2),
    ]);
    plot(spread, x, { from: 0.2, to: 1000, log: true, ticks: DECADES.slice(1) }, (at2) => {
      const dots = [];
      for (let i = 0; i < w.grid_size(); i++) if (gridStat(i, 0) > 99) dots.push([at2.px(w.grid_mean(i)), at2.py(gridStat(i, 2))]);
      return [
        here(at2.px, at2.margin.top, at2.bottom),
        svg('path', { class: 'bd-line-numeric', d: line(dots) }),
        svg('path', { class: 'bd-dots', d: dots.map(([a, b]) => `M${tidy(a - 3)} ${tidy(b)}a3 3 0 1 0 6 0a3 3 0 1 0 -6 0`).join('') }),
      ];
    });
    plot(wave, { from: 0.08, to: 130, log: true, ticks: DECADES.slice(0, 4) }, { from: -21, to: 2, ticks: [0, -4, -8, -12, -16, -20].map((v) => [v, whole(v)]) }, (at2) => [
      svg('path', { class: 'bd-line-limit', d: `M${tidy(at2.px(0.08))} ${tidy(at2.py(-16))}H${tidy(at2.px(130))}` }),
      svg('path', { class: 'bd-line-proved', d: line(steps(0.08, 130, 90, (r) => [at2.px(r), at2.py(w.expected_tip(r))])) }),
      ...measured(w.tip_size(), w.tip_mean, w.tip_stat, at2),
    ]);
  }
  function drawNumbers() {
    const n = w.run_stat(4, 0);
    const [mean, sd, error] = [1, 2, 3].map((what) => w.run_stat(4, what));
    put(provedOut, fixed(w.expected_action(expected), 4));
    put(meanOut, n > 1 ? `${fixed(mean, digitsFor(error))} ± ${fixed(error, digitsFor(error))}` : '…');
    put(spreadOut, n > 1 ? fixed(sd, sd < 10 ? 2 : 0) : '…');
    const exact = [expected, ...[0, 1, 2].map((k) => w.expected_count(expected, k)), w.expected_action(expected)];
    const here2 = [points, w.count(0), w.count(1), w.count(2), w.action_shown()];
    countRows.forEach((cells, i) => {
      const [m, e] = [w.run_stat(i, 1), w.run_stat(i, 3)];
      const digits = digitsFor(e) + 1;
      put(cells[0], whole(here2[i]));
      put(cells[1], n > 1 ? `${fixed(m, digits)} ± ${fixed(e, digits)}` : '…');
      put(cells[2], fixed(exact[i], n > 1 ? Math.max(3, digits) : 3));
      put(cells[3], n > 1 && e > 0 ? fixed((m - exact[i]) / e, 1) : '…');
    });
  }

  /* Monte Carlo in short slices */

  const runLeft = () => w.run_stat(4, 0) < runTarget;
  const least = (count, stat, target) => {
    let best = -1;
    let few = target;
    for (let i = 0; i < count; i++) if (stat(i, 0) < few) [best, few] = [i, stat(i, 0)];
    return best;
  };
  const done = () => !runLeft() && least(w.grid_size(), gridStat, GRID_TARGET) < 0 && least(w.tip_size(), w.tip_stat, TIP_TARGET) < 0;
  function work(until) {
    let turn = 0;
    while (performance.now() < until) {
      turn += 1;
      const grid = least(w.grid_size(), gridStat, GRID_TARGET);
      const wavePoint = least(w.tip_size(), w.tip_stat, TIP_TARGET);
      if (runLeft() && (turn % 2 || (grid < 0 && wavePoint < 0))) w.run_step(Math.min(runTarget - w.run_stat(4, 0), expected > 300 ? 2 : 50));
      else if (grid >= 0 && (turn % 4 || wavePoint < 0)) w.grid_step(grid, w.grid_mean(grid) > 300 ? 2 : 50);
      else if (wavePoint >= 0) w.tip_step(wavePoint, 500);
      else if (!runLeft()) return;
    }
  }
  function showRun() {
    const n = w.run_stat(4, 0);
    const label = done() ? (runTarget < RUN_MOST ? '10,000 MORE' : 'TARGET REACHED') : halted ? 'CONTINUE' : 'PAUSE';
    put(runButton, label);
    runButton.disabled = done() && runTarget >= RUN_MOST;
    put(progress, `${whole(n)} of ${whole(runTarget)} sprinklings at ρV = ${showMean(expected)}${!runLeft() && !done() ? ', curves below still running' : ''}`);
  }
  function drawResults() {
    lastDraw = performance.now();
    drawNumbers();
    drawHistogram();
    drawCurves();
    showRun();
  }
  function wake() {
    if (loop || paused) return;
    if (halted || done()) return void drawResults();
    loop = requestAnimationFrame(() => {
      loop = 0;
      const start = performance.now();
      work(start + SLICE_MS);
      if (done() || start - lastDraw > (still.matches ? 4 : 1) * REDRAW_MS) drawResults();
      if (!done()) wake();
    });
  }
  function restart() {
    runTarget = RUN_BLOCK;
    w.run_reset(expected, seed);
    lastDraw = 0;
    wake();
  }

  readColours();
  expected = w.exp(2.3 * TEN);
  w.grid_reset(1);
  w.tip_reset(1);
  let fitting = 0;
  function fit() {
    const [width, height] = [figure.clientWidth, figure.clientHeight];
    if (width !== size.width || height !== size.height) {
      size = { width, height };
      drawBase();
    }
    if (!paused) drawResults();
  }
  // In the next frame: a new size inside the callback is reported as an error.
  const watcher = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fit);
  });
  watcher.observe(figure);
  watcher.observe(charts);
  sprinkle();
  restart();

  return {
    setPaused(value) {
      paused = Boolean(value);
      if (paused) {
        cancelAnimationFrame(loop);
        cancelAnimationFrame(baseFrame);
        loop = 0;
        baseFrame = 0;
      } else {
        drawBase();
        wake();
      }
    },
  };
}
