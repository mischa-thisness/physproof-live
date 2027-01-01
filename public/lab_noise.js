// #lab/noise: dark energy as the counting noise of a discrete spacetime, against DESI DR2 and Pantheon+ distances.
// All arithmetic is in crates/physproof-noise; this file only draws and listens.

const VERSION = new URL(import.meta.url).search;
const { paperAt } = await import(`./papers.js${VERSION}`);
const COUNT_MODULE = 'PhysProof.Foundations.Pregeometry.PoissonCount';
const assetUrl = (path) => `${path}${VERSION}`;

const SLOTS = 48; // histories kept in the core, plus the closest one in the next slot
const CLOSEST = SLOTS;
const CONSTANT = SLOTS + 1; // any slot beyond the kept ones is the best constant
const STEP = 0.02; // in ln a between the nodes that the core reports, two of its own steps
const SEEN = 69; // last node of the picture
const END = Math.log(4) / STEP; // right edge of the picture, redshift 3
const SN_SEEN = 60; // last node that supernovae or BAO reach
const BAO_POINTS = 13;
const SN_BINS = 19;
const LEVELS = 45; // of the histogram, 8 per decade from 1
const BLOCK = 10_000;
const SLICE_MS = 8;
const REDRAW_MS = 200;

/** Result of the test: alpha, ln B with B averaged over two runs, half the difference of the two (0 for a single run). */
export const TEST_CURVE = Object.freeze([
  [0.002, -64.74, 0.22], [0.003, -30.25, 0.05], [0.004, -17.27, 0.11], [0.005, -12.73, 0.1], [0.006, -10.76, 0.01], [0.007, -9.68, 0.09],
  [0.008, -9.40, 0.14], [0.009, -9.31, 0.02], [0.01, -9.96, 0.19], [0.011, -9.80, 0.09], [0.012, -10.34, 0.13], [0.013, -10.24, 0.31],
  [0.014, -11.20, 0.16], [0.016, -11.18, 0],
]);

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
function button(id, label, action) {
  const node = el('button', 'btn btn-xs', label);
  node.type = 'button';
  node.id = id;
  node.addEventListener('click', action);
  return node;
}
/** Sets the text only if it differs, so that an unchanged value costs no layout. */
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
const fixed = (value, digits) => value.toFixed(digits).replace('-', '−');
const oneDigit = (value) => value.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).replace('-', '−');
const whole = (value) => Math.round(value).toLocaleString('en-US').replace('-', '−');
const signed = (value, digits) => (value > 0 ? '+' : '') + fixed(value, digits);

function addStylesheet() {
  if (document.getElementById('lab-noise-css-link')) return;
  const link = el('link');
  link.id = 'lab-noise-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_noise.css');
  document.head.append(link);
}
async function loadCore() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(assetUrl('/lab_noise.wasm')));
  instance.exports.init();
  return instance.exports;
}

/** The four strips over one redshift axis: range of values, ticks and height share. */
const STRIPS = [
  { key: 'lambda', share: 0.4, low: -5, high: 7, ticks: [-4, -2, 0, 2, 4, 6], name: 'Λ(z) / Λ of the constant', show: (v) => fixed(v, 0) },
  { key: 'sn', share: 0.2, low: -0.42, high: 0.42, ticks: [-0.3, 0, 0.3], name: 'Δμ, supernovae (mag)', show: (v) => signed(v, 1) },
  { key: 'dm', share: 0.2, low: -0.12, high: 0.12, ticks: [-0.1, 0, 0.1], name: 'ΔD_M / D_M, across the sky', show: (v) => `${signed(v * 100, 0)}%` },
  { key: 'dh', share: 0.2, low: -0.45, high: 0.45, ticks: [-0.3, 0, 0.3], name: 'ΔD_H / D_H, along the line of sight', show: (v) => `${signed(v * 100, 0)}%` },
];
const RED_TICKS = [0, 0.25, 0.5, 1, 1.5, 2, 3];
const redshift = (node) => Math.exp(STEP * node) - 1;

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const w = await loadCore();
  const xConstant = w.constant_of(2) ** -1 - 1 - 1 / 3400;

  let alpha = 0.01;
  let share = 0; // constant part over the best constant
  let seed = 1;
  let selected = 0;
  let toDraw = 0;
  let size = { width: 0, height: 0 };
  let frame = 0;
  let loop = 0;
  let lastDraw = 0;
  let paused = false;
  const runs = new Map(); // alpha -> ln B from this browser

  const panel = (title) => {
    const section = el('section', 'pn cd-pn');
    section.append(el('h3', 'cd-title', title));
    return section;
  };

  /* What kind of result this is */

  const kind = el('ul', 'cd-kind');
  kind.id = 'cd-kind';
  for (const [label, text] of [
    ['DATA TEST', 'no Lean proof covers it'],
    ['OWN TEST', 'plan fixed before any data were loaded; nobody outside the project has checked it'],
    ['ONE VERSION', 'counts against Model 1 of Ahmed et al. 2004, not against discrete spacetime'],
    ['CORRECTED 2026-12-28', 'the first version had a flaw, described below; the verdict is the same'],
  ]) {
    const item = el('li');
    item.append(el('b', '', label), ` ${text}`);
    kind.append(item);
  }
  const link = (label, href) => {
    const node = el('a', 'cd-link', `${label} ↗`);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener';
    return node;
  };
  const paper = paperAt('lab/noise');
  const own = el('p', 'cd-paper');
  own.id = 'cd-paper';
  own.append(el('b', '', 'PREPRINT'), ' ', link(`${paper.title} (PDF)`, paper.pdf), ' · ', link('data and code (ZIP)', paper.zip), ' · ', link(`Zenodo DOI`, paper.doiUrl), el('span', 'cd-note', `${paper.why} ${paper.state}`));

  /* Picture */

  const main = panel('RANDOM HISTORIES OF Λ = NOISE AGAINST MEASURED DISTANCES');
  const formula = tip(
    el('p', 'fx-t cd-formula', 'E²(a) = a⁻³ + a_eq a⁻⁴ + x(a),   x = x₀ + (8πα/3) S/V,   Var ΔS = ΔV,   H1: x₀ = 0'),
    'Model 1 of Everpresent Λ', 'EQUATIONS',
    'E = H/H_m with H_m² = Ω_m H₀², a_eq = 1/3400, c = 1. V is the 4-volume of the past light cone, computed with the back-reaction of Λ on a(t). S is a random walk whose variance grows by the increase of V. α is the only free number of H1.',
    'If spacetime is made of countable grains, their number in a region fluctuates like any random count. In this model that leftover is dark energy: it wanders up and down as the visible past grows.'
  );
  const figure = svg('svg', { class: 'cd-figure', id: 'cd-figure', tabindex: 0, role: 'group', 'aria-label': 'Random histories over redshift 0 to 3 with the measured distances. Left and right arrow keys select a history.' });
  const clips = svg('defs');
  const frameLayer = svg('g', { 'aria-hidden': 'true' });
  const crowdLayer = svg('g', { 'aria-hidden': 'true' });
  const dataLayer = svg('g', { 'aria-hidden': 'true' });
  const chosenLayer = svg('g', { 'aria-hidden': 'true' });
  figure.append(clips, frameLayer, crowdLayer, dataLayer, chosenLayer);
  const strips = STRIPS.map((strip) => {
    const rect = svg('rect');
    const clip = svg('clipPath', { id: `cd-clip-${strip.key}` });
    clip.append(rect);
    clips.append(clip);
    const inside = { 'clip-path': `url(#cd-clip-${strip.key})` };
    const parts = {
      grid: svg('path', { class: 'cd-grid' }),
      crowd: svg('path', { class: 'cd-crowd', ...inside }),
      crashed: svg('path', { class: 'cd-crowd is-crashed', ...inside }),
      forbidden: svg('path', { class: 'cd-forbidden', ...inside }),
      constant: svg('path', { class: 'cd-constant' }),
      data: svg('path', { class: 'cd-data', ...inside }),
      dots: svg('path', { class: 'cd-dots', ...inside }),
      chosen: svg('path', { class: 'cd-chosen', ...inside }),
      marks: svg('path', { class: 'cd-marks', ...inside }),
      labels: svg('g'),
    };
    frameLayer.append(parts.forbidden, parts.grid, parts.labels);
    crowdLayer.append(parts.crowd, parts.crashed);
    dataLayer.append(parts.constant, parts.data, parts.dots);
    chosenLayer.append(parts.chosen, parts.marks);
    return { ...strip, ...parts, rect, top: 0, bottom: 0 };
  });

  const status = el('p', 'cd-status');
  status.id = 'cd-status';
  status.setAttribute('role', 'status');

  const legend = el('ul', 'cd-legend');
  const key = (className, d, label, ...texts) => {
    const item = el('li');
    const sample = svg('svg', { viewBox: '0 0 26 10', 'aria-hidden': 'true' });
    sample.append(svg('path', { d, class: className }));
    item.append(sample, el('span', '', label));
    legend.append(tip(item, ...texts));
  };
  key('cd-chosen', 'M1 7L6 3L11 6L17 2L25 5', 'selected history', 'Selected history', 'SIMULATION', 'One realization of the random walk S, with its own best BAO scale c/(H_m r_d) and its own best supernova offset.', 'One made-up universe that follows the rule. It gets the best possible chance: its overall scale is fitted to the data.');
  key('cd-crowd', 'M1 7L6 3L11 6L17 2L25 5', 'last 48 histories', 'Last 48 histories', 'SIMULATION', 'Independent realizations at the same α. Only completed histories are compared with data.', 'Other universes drawn under the same rule.');
  key('cd-crowd is-crashed', 'M1 7L6 3L11 6L17 2L25 5', 'E² < 0, history ends', 'Ended histories', 'SIMULATION', 'x(a) < −a⁻³ − a_eq a⁻⁴ before a = 1, the shaded region. The main result averages over completed histories only, which favours the model.', 'In these universes dark energy turned so negative that the expansion could not go on. They never reach today.');
  key('cd-constant', 'M1 5H25', 'best constant Λ', 'Best constant Λ', 'REFERENCE', `Flat universe with constant Λ, Ω_m = ${fixed(w.constant_of(2), 4)}, the minimum of χ² for the same data. All strips show differences from it.`, 'The ordinary picture: dark energy that never changes. Everything is drawn relative to it.');
  key('cd-data', 'M13 0V10M10 0H16M10 10H16M13 5h.01', 'measured, ±1σ', 'Measurements', 'DATA', 'Pantheon+ in 19 redshift bins, weighted with the full covariance in each bin, and the 13 DESI DR2 BAO values. Errors are correlated: bins share calibration, and D_M and D_H at one redshift share a survey sample. χ² uses the full covariances.', 'Real distances to exploding stars and galaxies, with their uncertainty.');

  /* Controls */

  const slider = (id, label, range, read, write, show, texts) => {
    const row = tip(el('label', 'cd-slider'), ...texts);
    const head = el('span', 'cd-slider-head');
    const value = el('span', 'cd-slider-value', show(read()));
    head.append(el('span', '', label), value);
    const input = el('input');
    input.type = 'range';
    input.id = id;
    Object.assign(input, range);
    input.value = read();
    input.addEventListener('input', () => {
      write(Number(input.value));
      put(value, show(read()));
      restart();
    });
    row.append(head, input);
    return { row, set: () => { input.value = read(); put(value, show(read())); } };
  };
  const alphaSlider = slider('cd-alpha', 'Noise strength α', { min: 0.001, max: 0.025, step: 0.001 }, () => alpha, (v) => (alpha = v), (v) => v.toFixed(3), [
    'Noise strength α', 'FREE NUMBER OF THE MODEL',
    'Λ = 8πα S/V. The prior of the test is uniform on [0.001, 0.025], the range of Das, Nasiri and Yazdi. Above about 0.016 almost no history completes.',
    'How strong the random wandering is. Weak noise gives too little dark energy, strong noise breaks most universes.',
  ]);
  const shareSlider = slider('cd-share', 'Constant part x₀ / x_Λ', { min: 0, max: 1.5, step: 0.05 }, () => share, (v) => (share = v), (v) => v.toFixed(2), [
    'Constant part x₀', 'H1b, NOT THE TESTED HYPOTHESIS',
    'x = x₀ + noise. H1 sets x₀ = 0, so all dark energy is noise. x₀/x_Λ = 1 starts from the best constant, x_Λ = 1/Ω_m − 1 − a_eq.',
    'Adds ordinary, unchanging dark energy under the noise. At 1 with weak noise, the universes fit well. That version is still open.',
  ]);
  const buttons = el('div', 'cd-row');
  const drawOne = tip(button('cd-one', 'DRAW ONE', () => {
    selected = w.draw(alpha, share * xConstant, 1);
    refresh();
  }), 'Draw one history', 'CONTROL', 'One realization: 922 independent normal numbers, 921 steps of 0.01 in ln a from a = 10⁻⁴ to today.', 'Rolls the dice once and shows the resulting universe.');
  const drawMany = tip(button('cd-many', `DRAW ${whole(BLOCK)}`, () => {
    toDraw += BLOCK;
    drawTally();
    wake();
  }), `Draw ${whole(BLOCK)} histories`, 'CONTROL', 'Runs in WebAssembly in slices of 8 ms per frame and adds to the histogram. The closest history is kept.', 'Tries ten thousand universes in about a second and remembers the best one.');
  const showClosest = tip(button('cd-closest', 'CLOSEST SO FAR', () => {
    if (w.number_of(CLOSEST)) selected = CLOSEST;
    refresh();
  }), 'Closest history so far', 'CONTROL', 'The completed history with the smallest χ² since the last change of a slider. A best fit among many is no evidence for the model; the evidence averages over all histories.', 'Picks the luckiest universe drawn so far. One lucky hit among thousands does not make the rule right.');
  buttons.append(drawOne, drawMany, showClosest);

  /* Numbers of the selected history */

  const table = el('table', 't-t cd-chi');
  table.id = 'cd-chi';
  const headRow = el('tr');
  for (const [i, text] of ['χ²', 'selected', 'constant', 'difference'].entries()) {
    const cell = el('th', i ? 'r' : '', text);
    cell.scope = 'col';
    headRow.append(cell);
  }
  const thead = el('thead');
  thead.append(headRow);
  const tbody = el('tbody');
  const chiRows = [
    ['DESI DR2, 13 values', 'χ² of the BAO distances', 'D_M/r_d, D_H/r_d and D_V/r_d at seven effective redshifts, full covariance, minimized over the scale c/(H_m r_d).', 'How badly the universe misses the galaxy map. Smaller is better.'],
    ['Pantheon+, 1,590 values', 'χ² of the supernovae', 'Light curves at z > 0.01, full statistical and systematic covariance, no SH0ES calibration, minimized over the common magnitude offset.', 'How badly the universe misses the brightness of exploding stars.'],
    ['Sum', 'χ² of both', 'The difference to the best constant is what the histogram shows. Negative means a better fit than the best constant.', 'The total miss. A universe that beats ordinary dark energy would show a negative difference.'],
  ].map(([label, title, technical, plain]) => {
    const row = el('tr');
    const name = el('th', '', label);
    name.scope = 'row';
    const cells = [el('td', 'r'), el('td', 'r'), el('td', 'r')];
    for (const [i, text] of ['selected', 'constant', 'difference'].entries()) cells[i].dataset.label = text;
    row.append(name, ...cells);
    tbody.append(tip(row, title, 'LIVE', technical, plain));
    return cells;
  });
  table.append(thead, tbody);

  const tally = el('p', 'cd-tally');
  tally.id = 'cd-tally';
  const histogram = svg('svg', { class: 'cd-histogram', id: 'cd-histogram', role: 'img', 'aria-label': 'Histogram of the chi-squared excess of completed histories over the best constant, logarithmic axis' });
  const histogramBox = tip(el('div', 'cd-chart'), 'χ² above the best constant', 'LIVE', 'Completed histories by χ² − χ²(best constant), 8 bins per decade. The first bin also holds everything below 1. The line marks the selected history.', 'How far the drawn universes miss the data compared with ordinary dark energy. Further right is worse, and each step of the axis is ten times worse.');
  histogramBox.append(histogram);

  const side = el('div', 'cd-side');
  side.append(alphaSlider.row, shareSlider.row, buttons, status, table, tally, histogramBox);
  const stage = el('div', 'cd-stage');
  const left = el('div', 'cd-left');
  left.append(figure, legend);
  stage.append(left, side);
  main.append(formula, stage);

  /* Evidence */

  const evidence = panel('EVIDENCE RATIO AGAINST A CONSTANT Λ');
  const chart = svg('svg', { class: 'cd-evidence', id: 'cd-evidence', role: 'img', 'aria-label': 'Logarithm of the evidence ratio against noise strength, with the thresholds fixed in advance' });
  const chartBox = tip(el('div', 'cd-chart'), 'ln B against α', 'RESULT', 'B = Z(noise)/Z(constant), Z the likelihood averaged over the prior: over all completed histories at fixed α, and over Ω_m uniform on [0.01, 1] for the constant. Amber: the test, two runs of 10,240 histories at each α, with bars that span both; one smaller run at 0.016. Cyan rings: runs of this browser. Values below −20 for α < 0.004 are outside the chart. Bands: the verdicts fixed in advance.', 'One number per noise strength. At zero both ideas explain the data equally well. At −9, the constant explains them about 8,000 times better.');
  chartBox.append(chart);
  const runButton = tip(button('cd-run', '', () => {
    if (w.evidence_of(0) === 1 || w.evidence_of(0) === 2) w.evidence_stop();
    else {
      running = alpha;
      w.evidence_start(alpha, seed++);
    }
    drawEvidence();
    wake();
  }), 'Repeat the test here', 'CONTROL', 'Tempered sequential Monte Carlo over the 922 random numbers: 1,000 completed histories, reweighted from prior to posterior, 12 preconditioned Crank–Nicolson moves per temperature. Same algorithm as the test, with a tenth of its histories and steps twice as long. Runs scatter by about 0.5.', 'Your browser repeats the central calculation of the test with fresh random numbers. It takes some seconds and adds a point to the chart.');
  const progress = el('span', 'cd-progress');
  progress.id = 'cd-progress';
  progress.setAttribute('role', 'status');
  const runRow = el('div', 'cd-row');
  runRow.append(runButton, progress);
  let running = 0;

  const results = el('table', 't-t cd-results');
  results.id = 'cd-results';
  const resultHead = el('tr');
  for (const [i, text] of ['ln B, noise : constant', 'averaged over α', 'best single α', 'strict'].entries()) {
    const cell = el('th', i ? 'r' : '', text);
    cell.scope = 'col';
    resultHead.append(cell);
  }
  const resultTop = el('thead');
  resultTop.append(resultHead);
  const resultBody = el('tbody');
  for (const [label, average, best, strict, technical, plain] of [
    ['DESI DR2 + Pantheon+ (primary)', '−10.6', '−9.3', '−11.6', 'The combination named in the plan. e^10.6 ≈ 40,000. Threshold for “strongly disfavoured”: −5.', 'The main result: the constant is favoured by about 40,000 to 1.'],
    ['DESI DR2 + DES-Dovekie', '−10.3', '−9.3', '−11.5', 'Pantheon+ exchanged for the recalibrated five-year sample of the Dark Energy Survey.', 'The same test with another collection of exploding stars gives the same answer.'],
    ['DESI DR2 + Union3', '−5.7', '−4.7', '−6.9', 'Pantheon+ exchanged for Union3, given in 22 bins. The best single α alone stays above −5.', 'A third collection says the same, but less strongly.'],
    ['Primary + three CMB numbers', '−16.0', '−14.4', '−17.1', 'Adds the acoustic angle and the densities of baryons and matter, and grants the model a normal early universe.', 'With the afterglow of the big bang included, the idea does even worse.'],
  ]) {
    const row = el('tr');
    const name = el('th', '', label);
    name.scope = 'row';
    row.append(name);
    for (const [value, column] of [[average, 'averaged'], [best, 'best α'], [strict, 'strict']]) {
      const cell = el('td', 'r', value);
      cell.dataset.label = column;
      row.append(cell);
    }
    resultBody.append(tip(row, label, 'RESULT OF THE TEST', technical, plain));
  }
  results.append(resultTop, resultBody);
  const chartSide = el('div', 'cd-left');
  chartSide.append(chartBox, runRow);
  const resultSide = el('div', 'cd-left');
  const verdict = el('p', 'cd-verdict', 'Counting noise with mean zero as the whole of dark energy is strongly disfavoured: ln B = −10.6 against a constant Λ, about 40,000 to 1. The threshold for this verdict, −5, was fixed before any data were loaded.');
  verdict.id = 'cd-verdict';
  resultSide.append(
    verdict,
    results,
    el('p', 'cd-note', 'α uniform on [0.001, 0.025], completed histories only; strict: ended histories count as failures. Above α = 0.014 fewer than 0.4% of the histories complete; there the value at 0.014 was used. Counting that range as zero gives −10.9.'),
    el('p', 'cd-note', 'Constant plus noise (H1b) is not excluded: α < 0.0032 at 95%, x₀ free. The data show no preference for noise there: ln B peaks at +1.2 near α = 0.001 and is −1.5 averaged over α.')
  );
  const evidenceStage = el('div', 'cd-pair');
  evidenceStage.append(chartSide, resultSide);
  evidence.append(evidenceStage);

  /* Text */

  const facts = (title, rows) => {
    const section = panel(title);
    const list = el('dl', 'cd-facts');
    for (const [name, text] of rows) {
      const body = el('dd');
      body.append(...[text].flat());
      list.append(el('dt', '', name), body);
    }
    section.append(list);
    return section;
  };
  const plan = facts('PLAN, FIXED 2026-12-27 BEFORE ANY DATA WERE LOADED', [
    ['Hypothesis H1', 'Λ has mean zero and is Poisson noise of the number of spacetime elements, about ±1/√V: Model 1 of Ahmed, Dodelson, Greene and Sorkin.'],
    ['Data', 'DESI DR2 BAO and Pantheon+ at z > 0.01. Both distance scales are integrated out in both models.'],
    ['Verdicts', 'ln B > 3: favours the noise. −3 to 3: undecided. −5 to −3: disfavoured. Below −5: strongly disfavoured.'],
    ['Known before', 'Das, Nasiri and Yazdi (2023) had compared the model with supernovae and the CMB: 16 of 90,000 histories fitted Pantheon+ with SH0ES better than constant Λ. In a separate run of 100,000, none fitted the CMB as well.'],
    ['Checks', 'Published Ω_m of DESI and DES reproduced with constant Λ. Fake data made with either model: the right one won in all 18 cases. Steps from 0.02 down to 0.00125. At α = 0.008 the sampler agrees with 500 million histories drawn without it.'],
  ]);
  const deviations = facts('DEVIATIONS FROM THE PLAN', [
    ['Sampler', 'Plain Monte Carlo left about two effective histories. The tempered sampler replaced it.'],
    ['Line of sight', 'D_H is averaged over each tracer’s redshift range. A first version did this wrongly; the constant-Λ check found it before the model met real data.'],
    ['α > 0.014', 'Computed only at 0.016, with fewer histories: ln B = −11.2.'],
    ['Afterwards', 'α ≥ 0.05 was looked at after the first result. At 0.1 and 0.2 ln B is about −30 or lower.'],
  ]);
  const correction = facts('CORRECTED 2026-12-28, AFTER THE FIRST RESULT', [
    ['What was wrong', 'This page and the test took the distance of the nearest supernovae, z < 0.02, partly from the expansion rate today. In the calculation that rate depends on one random number that no other distance depends on. So the noise could fit these supernovae for free, which favoured it by about one unit of ln B with Pantheon+.'],
    ['Also changed', 'Steps of 0.02 in ln a were too coarse. That counted against the noise by a similar amount, so the averages hardly moved.'],
    ['Before → now', 'Pantheon+ −10.4 → −10.6, DES −10.6 → −10.3, Union3 −5.9 → −5.7, with CMB −15.7 → −16.0. At the best single α, Pantheon+ −8.8 → −9.3. The threshold and the verdict are the same.'],
    ['How it was found', 'The test was written a second time from scratch, and the two programs were compared.'],
  ]);
  const others = facts('EARLIER TESTS BY OTHERS', [
    ['Not the first', 'These tests of Model 1 with DESI DR2 were public before ours, and the first version of this page did not name them. As far as we could find, none is peer reviewed. The first three reach the same main conclusion.'],
    ['Simon, Aug 2026', ['Six of 90,000 histories fit Pantheon+ with SH0ES better than constant Λ. All six fail once cosmic chronometers and DESI DR2 are added: ', link('doi', 'https://doi.org/10.5281/zenodo.21870908')]],
    ['Natsume, Oct 2026', ['None of 550,000 histories fits DESI DR2 together with Pantheon+. Shows that the share of completed histories depends on the time step: ', link('GitHub', 'https://github.com/blackhole174290/everpresent-lambda-desi')]],
    ['Jacala, Dec 2026', ['DESI DR2 alone, plan written in advance: a constant is preferred. Constant plus noise stays open below α = 0.0029: ', link('GitHub', 'https://github.com/rdnjm/substrate-gravity-tests')]],
    ['Adamini, Dec 2026', ['Plain versions fail; proposes others in which the noise is coupled to structure. We have not tested those: ', link('GitHub', 'https://github.com/nicolasadamini/causal-set-gravity-lambda')]],
  ]);
  const lean = button('cd-lean', 'POISSON COUNT IN LEAN', () => onOpenSource?.(COUNT_MODULE));
  lean.dataset.leanMod = COUNT_MODULE;
  const scope = facts('WHAT THE RESULT DOES NOT SAY', [
    ['Discrete spacetime', 'The result does not count against causal sets or discrete spacetime as such.'],
    ['Other rules', 'Noise that differs from place to place and other random processes were not tested. A mean other than zero is H1b, which stays open.'],
    ['This page', 'Repeats the primary test in floating-point arithmetic, with steps of 0.01 in ln a. The core is a port of the project’s script counting_noise_test.py and is compared with it on fixed random numbers. The numbers in the table come from a second program, written anew, with steps of 0.005. Averaged over eight runs at each α from 0.004 to 0.014, the two differ by at most 0.6 in ln B. The supernova bins are for the eye; χ² uses all 1,590 values.'],
    ['Lean', 'No theorem in PhysProof covers the model, the data or this code. Proved is only the law of the count it starts from: for Poisson N in a volume V at density ρ, ⟨N⟩ = ⟨(N − ρV)²⟩ = ρV (expected_count, count_variance).'],
  ]);
  const leanRow = el('div', 'cd-row');
  leanRow.append(lean);
  scope.append(leanRow);
  const sources = facts('IDEA, DATA, CREDIT', [
    ['Idea', ['R. D. Sorkin, about 1990; review: ', link('arXiv:0710.1675', 'https://arxiv.org/abs/0710.1675')]],
    ['Model 1', ['M. Ahmed, S. Dodelson, P. B. Greene, R. Sorkin, Everpresent Λ, Phys. Rev. D 69, 103523 (2004): ', link('doi', 'https://doi.org/10.1103/PhysRevD.69.103523')]],
    ['Equations', ['S. Das, A. Nasiri, Y. K. Yazdi, Aspects of Everpresent Λ I, JCAP 10 (2023) 047: ', link('doi', 'https://doi.org/10.1088/1475-7516/2023/10/047'), '; II: ', link('arXiv:2307.13743', 'https://arxiv.org/abs/2307.13743')]],
    ['DESI DR2', ['DESI Collaboration, Phys. Rev. D 112, 083515 (2025), CC BY 4.0: ', link('doi', 'https://doi.org/10.1103/tr6y-kpc6')]],
    ['Pantheon+', ['D. Brout et al., Astrophys. J. 938, 110 (2022), CC BY 4.0: ', link('doi', 'https://doi.org/10.3847/1538-4357/ac8e04'), '; data: ', link('GitHub', 'https://github.com/PantheonPlusSH0ES/DataRelease')]],
    ['Files', 'Read from the Cobaya copies of both releases, which state no licence of their own. This page ships the 13 DESI values with their covariance, and sums over the Pantheon+ values from which no single supernova can be read back.'],
  ]);
  const pair = (...nodes) => {
    const node = el('div', 'cd-pair');
    node.append(...nodes);
    return node;
  };
  const root = el('div', 'cd-root');
  root.append(kind, own, main, evidence, pair(correction, others), pair(plan, scope), pair(deviations, sources));
  container.replaceChildren(root);

  /* Drawing */

  const at = (node) => 46 + ((size.width - 56) * node) / END;
  const line = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
  const height = (strip, value) => {
    const y = strip.bottom - ((value - strip.low) / (strip.high - strip.low)) * (strip.bottom - strip.top);
    return Math.max(-2000, Math.min(4000, y));
  };

  function drawFrame() {
    const { width, height: tall } = size;
    figure.setAttribute('viewBox', `0 0 ${width} ${tall}`);
    const gap = 21;
    const room = tall - 22 - gap * strips.length;
    let y = 0;
    for (const strip of strips) {
      strip.top = y + gap;
      strip.bottom = strip.top + room * strip.share;
      y = strip.bottom;
      for (const [name, value] of Object.entries({ x: at(0), y: strip.top, width: at(END) - at(0), height: strip.bottom - strip.top })) strip.rect.setAttribute(name, value);
      const across = strip.ticks.map((v) => `M${at(0)} ${height(strip, v).toFixed(1)}H${at(END)}`);
      const down = RED_TICKS.map((z) => `M${at(Math.log1p(z) / STEP).toFixed(1)} ${strip.top}V${strip.bottom.toFixed(1)}`);
      strip.grid.setAttribute('d', across.join('') + down.join(''));
      strip.labels.replaceChildren(
        svg('text', { class: 'cd-name', x: at(0), y: strip.top - 6 }, strip.name),
        ...strip.ticks.map((v) => svg('text', { class: 'cd-tick', x: at(0) - 6, y: height(strip, v) + 4, 'text-anchor': 'end' }, strip.show(v)))
      );
      strip.constant.setAttribute('d', `M${at(0)} ${height(strip, strip.key === 'lambda' ? 1 : 0).toFixed(1)}H${at(END)}`);
    }
    const edge = Array.from({ length: SEEN + 1 }, (_, k) => {
      const back = 1 + redshift(k);
      return [at(k), height(strips[0], -(back ** 3 + back ** 4 / 3400) / xConstant)];
    });
    strips[0].forbidden.setAttribute('d', `${line(edge)}V${strips[0].bottom}H${at(0)}Z`);
    const last = strips.at(-1);
    last.labels.append(
      ...RED_TICKS.filter((z) => width > 500 || z !== 0.25).map((z) => svg('text', { class: 'cd-tick', x: at(Math.log1p(z) / STEP), y: tall - 6, 'text-anchor': z === 0 ? 'start' : z === 3 ? 'end' : 'middle' }, z === 0 ? 'z = 0' : String(z)))
    );
    drawData();
  }

  function drawData() {
    const bars = { sn: '', dm: '', dh: '' };
    const dots = { sn: '', dm: '', dh: '' };
    const point = (name, z, value, error) => {
      const strip = strips.find(({ key: k }) => k === name);
      const x = at(Math.log1p(z) / STEP).toFixed(1);
      const [top, middle, bottom] = [value + error, value, value - error].map((v) => height(strip, v).toFixed(1));
      bars[name] += `M${x} ${top}V${bottom}`;
      dots[name] += `M${x} ${middle}h.01`;
    };
    for (let j = 0; j < SN_BINS; j++) point('sn', w.sn_data(j, 0), w.sn_data(j, 1), w.sn_data(j, 2));
    for (let j = 0; j < BAO_POINTS; j++) point(w.bao_data(j, 1) === 2 ? 'dh' : 'dm', w.bao_data(j, 0), w.bao_data(j, 2), w.bao_data(j, 3));
    for (const strip of strips.slice(1)) {
      strip.data.setAttribute('d', bars[strip.key]);
      strip.dots.setAttribute('d', dots[strip.key]);
    }
  }

  /** Path of Λ(z) of one history; an ended one stops where E² turns negative. */
  function lambdaPath(slot) {
    const x = new Float64Array(w.memory.buffer, w.x_ptr(slot), 84);
    const end = w.crash_of(slot);
    const points = [];
    for (let k = Math.max(0, end); k <= SEEN; k++) points.push([at(k), height(strips[0], x[k] / xConstant)]);
    return points.length > 1 ? line(points) : '';
  }
  function curvePaths(slot) {
    const values = Array.from(new Float64Array(w.memory.buffer, w.curve(slot), 124));
    const nodes = Array.from({ length: SN_SEEN + 1 }, (_, k) => k);
    const radial = [];
    for (let j = 0; j < BAO_POINTS; j++) if (w.bao_data(j, 1) === 2) radial.push([at(Math.log1p(w.bao_data(j, 0)) / STEP), height(strips[3], w.bao_model(slot, j))]);
    return {
      sn: line(nodes.map((k) => [at(k), height(strips[1], values[k])])),
      dm: line(nodes.map((k) => [at(k), height(strips[2], values[62 + k])])),
      dh: line(radial),
      radial,
    };
  }

  function draw() {
    lastDraw = performance.now();
    const paths = { lambda: '', crashed: '', sn: '', dm: '', dh: '' };
    for (let slot = 0; slot < SLOTS; slot++) {
      if (!w.number_of(slot) || slot === selected) continue;
      const ended = w.crash_of(slot) >= 0;
      paths[ended ? 'crashed' : 'lambda'] += lambdaPath(slot);
      if (ended) continue;
      const curves = curvePaths(slot);
      for (const name of ['sn', 'dm', 'dh']) paths[name] += curves[name];
    }
    for (const strip of strips) strip.crowd.setAttribute('d', paths[strip.key]);
    strips[0].crashed.setAttribute('d', paths.crashed);
    drawSelected();
    drawTally();
    drawEvidence();
  }

  function drawSelected() {
    const end = w.crash_of(selected);
    const done = end < 0;
    strips[0].chosen.setAttribute('d', lambdaPath(selected));
    strips[0].chosen.classList.toggle('is-crashed', !done);
    const curves = done ? curvePaths(selected) : { sn: '', dm: '', dh: '', radial: [] };
    for (const strip of strips.slice(1)) strip.chosen.setAttribute('d', curves[strip.key]);
    strips[3].marks.setAttribute('d', curves.radial.map(([x, y]) => `M${(x - 5).toFixed(1)} ${y.toFixed(1)}h10`).join(''));
    const name = selected === CLOSEST ? `Closest of ${whole(w.tally(1))} completed: history ${whole(w.number_of(selected))}` : `History ${whole(w.number_of(selected))}`;
    const share0 = done ? new Float64Array(w.memory.buffer, w.x_ptr(selected), 1)[0] / xConstant : 0;
    put(status, done
      ? `${name}. Reaches today with Λ(0) = ${fixed(share0, 2)} of the constant.`
      : `${name}. ${end > SEEN ? 'E² < 0 before z = 3' : `E² < 0 at z = ${fixed(redshift(end), 2)}`}, so no distances to compare.`);
    const sums = [[0], [1], [0, 1]];
    for (const [i, cells] of chiRows.entries()) {
      const of = (slot) => sums[i].reduce((sum, which) => sum + w.fit_of(slot, which), 0);
      const reference = of(CONSTANT);
      put(cells[0], done ? oneDigit(of(selected)) : '–');
      put(cells[1], oneDigit(reference));
      put(cells[2], done ? (of(selected) > reference ? '+' : '') + oneDigit(of(selected) - reference) : '–');
    }
    drawHistogram();
  }

  function drawTally() {
    const [drawn, completed, better] = [0, 1, 2].map((which) => w.tally(which));
    put(tally, `${whole(drawn)} drawn, ${whole(completed)} complete (${fixed((100 * completed) / drawn, 1)}%), ${whole(better)} fit${better === 1 ? 's' : ''} better than the best constant.`);
    put(drawMany, toDraw ? `${whole(toDraw)} TO GO` : `DRAW ${whole(BLOCK)}`);
    drawMany.disabled = toDraw > 0;
  }

  function drawHistogram() {
    const [wide, tall] = [histogramBox.clientWidth, 170];
    if (!wide) return;
    histogram.setAttribute('viewBox', `0 0 ${wide} ${tall}`);
    const counts = Array.from(new Uint32Array(w.memory.buffer, w.histogram_ptr(), LEVELS));
    const most = Math.max(1, ...counts);
    const [first, last, floor] = [4, wide - 8, tall - 32];
    const place = (level) => first + ((last - first) * level) / LEVELS;
    const bars = counts.map((n, i) => (n ? `M${(place(i) + 0.5).toFixed(1)} ${floor}V${(floor - Math.max(1.5, ((floor - 12) * n) / most)).toFixed(1)}H${(place(i + 1) - 0.5).toFixed(1)}V${floor}Z` : '')).join('');
    const nodes = [svg('path', { class: 'cd-bars', d: bars }), svg('path', { class: 'cd-axis', d: `M${first} ${floor + 0.5}H${last}` })];
    for (let decade = 0; decade <= 5; decade++) nodes.push(svg('text', { class: 'cd-tick', x: place(decade * 8), y: tall - 17, 'text-anchor': decade ? 'middle' : 'start' }, decade ? whole(10 ** decade) : '≤ 1'));
    nodes.push(svg('text', { class: 'cd-tick', x: last, y: tall - 3, 'text-anchor': 'end' }, 'χ² above the best constant'));
    if (w.crash_of(selected) < 0) {
      const x = place(Math.max(0, Math.min(LEVELS, Math.log10(Math.max(1, w.fit_of(selected, 2))) * 8))).toFixed(1);
      nodes.push(svg('path', { class: 'cd-chosen', d: `M${x} 4V${floor}` }));
    }
    histogram.replaceChildren(...nodes);
  }

  function drawEvidence() {
    const phase = w.evidence_of(0);
    const busy = phase === 1 || phase === 2;
    if (phase === 3) runs.set(running, w.evidence_of(4));
    put(runButton, busy ? 'STOP' : `RUN THE TEST AT α = ${alpha.toFixed(3)}`);
    runButton.disabled = !busy && share > 0;
    if (phase === 1) put(progress, `${whole(w.evidence_of(5))} histories drawn, ${fixed(100 * w.evidence_of(1), 1)}% complete`);
    else if (phase === 2) put(progress, `inverse temperature ${w.evidence_of(2) < 0.01 ? w.evidence_of(2).toExponential(1).replace('-', '−') : fixed(w.evidence_of(2), 2)} of 1, move ${w.evidence_of(6) + 1} of 12`);
    else if (phase === 3) put(progress, `α = ${running.toFixed(3)}: ln B = ${fixed(w.evidence_of(4), 1)}, ${fixed(100 * w.evidence_of(1), 1)}% complete`);
    else if (phase === 4) put(progress, `α = ${running.toFixed(3)}: only ${whole(w.evidence_of(5) * w.evidence_of(1))} of ${whole(w.evidence_of(5))} histories complete, too few`);
    else put(progress, share > 0 ? 'Only for H1, x₀ = 0.' : '');

    const wide = chartBox.clientWidth;
    if (!wide) return;
    const tall = 250;
    chart.setAttribute('viewBox', `0 0 ${wide} ${tall}`);
    const [first, last, top, floor] = [34, wide - 8, 8, tall - 34];
    const x = (a) => first + ((last - first) * a) / 0.025;
    const y = (v) => top + ((4 - v) / 24) * (floor - top);
    const nodes = [];
    for (const [high, low, name, className] of [[4, 3, '', 'is-0'], [3, -3, 'undecided', 'is-1'], [-3, -5, 'disfavoured', 'is-2'], [-5, -20, 'strongly disfavoured', 'is-3']]) {
      nodes.push(svg('rect', { class: `cd-band ${className}`, x: first, y: y(high), width: last - first, height: y(low) - y(high) }));
      if (name) nodes.push(svg('text', { class: 'cd-tick', x: last - 6, y: low === -20 ? y(low) - 6 : (y(high) + y(low)) / 2 + (low === -5 ? 4 : -8), 'text-anchor': 'end' }, name));
    }
    for (const v of [0, -5, -10, -15, -20]) nodes.push(svg('text', { class: 'cd-tick', x: first - 6, y: y(v) + 4, 'text-anchor': 'end' }, fixed(v, 0)));
    for (const a of [0, 0.005, 0.01, 0.015, 0.02, 0.025]) nodes.push(svg('text', { class: 'cd-tick', x: x(a), y: tall - 19, 'text-anchor': a === 0.025 ? 'end' : a ? 'middle' : 'start' }, a ? String(a) : '0'));
    nodes.push(svg('text', { class: 'cd-tick', x: last, y: tall - 4, 'text-anchor': 'end' }, 'noise strength α'));
    nodes.push(svg('path', { class: 'cd-constant', d: `M${first} ${y(0)}H${last}` }));
    const seen = TEST_CURVE.filter(([, b]) => b >= -20);
    nodes.push(svg('path', { class: 'cd-test', d: line(seen.map(([a, b]) => [x(a), y(b)])) }));
    nodes.push(svg('path', { class: 'cd-test', d: seen.map(([a, b, e]) => `M${x(a).toFixed(1)} ${y(b + e).toFixed(1)}V${y(b - e).toFixed(1)}`).join('') }));
    nodes.push(svg('path', { class: 'cd-test-dots', d: seen.map(([a, b]) => `M${x(a).toFixed(1)} ${y(b).toFixed(1)}h.01`).join('') }));
    for (const [a, b] of runs) nodes.push(svg('circle', { class: 'cd-run-dot', cx: x(a), cy: y(b), r: 4.5 }));
    if (share === 0) nodes.push(svg('path', { class: 'cd-now', d: `M${x(alpha).toFixed(1)} ${floor}v-7` }));
    chart.replaceChildren(...nodes);
  }

  /* Work and events */

  function refresh() {
    if (frame || paused) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }
  const busy = () => toDraw > 0 || w.evidence_of(0) === 1 || w.evidence_of(0) === 2;
  function wake() {
    if (loop || paused || !busy()) return;
    loop = requestAnimationFrame(() => {
      loop = 0;
      const until = performance.now() + SLICE_MS;
      while (busy() && performance.now() < until) {
        if (toDraw > 0) {
          const n = Math.min(toDraw, 40);
          const slot = w.draw(alpha, share * xConstant, n);
          if (selected !== CLOSEST) selected = slot;
          toDraw -= n;
        } else w.evidence_work(40);
      }
      if (!busy() || performance.now() - lastDraw > REDRAW_MS) {
        if (toDraw === 0 && w.evidence_of(0) > 0) {
          lastDraw = performance.now();
          drawTally();
          drawEvidence();
          if (!busy()) draw();
        } else draw();
      }
      wake();
    });
  }
  /** New sliders, new histories. A completed one is selected, if there is one among the first 48. */
  function restart() {
    toDraw = 0;
    w.reset(seed++);
    w.draw(alpha, share * xConstant, SLOTS);
    selected = 0;
    while (selected < SLOTS - 1 && w.crash_of(selected) >= 0) selected++;
    if (w.crash_of(selected) >= 0) selected = 0;
    refresh();
  }

  /** The history whose Λ(z) passes nearest to a point of the picture. */
  function nearest(px, py) {
    const node = Math.round(((px - 46) / (size.width - 56)) * END);
    if (node < 0 || node > SEEN) return -1;
    let [best, distance] = [-1, 24];
    for (let slot = 0; slot < SLOTS; slot++) {
      if (!w.number_of(slot) || w.crash_of(slot) >= node) continue;
      const d = Math.abs(height(strips[0], new Float64Array(w.memory.buffer, w.x_ptr(slot), 84)[node] / xConstant) - py);
      if (d < distance) [best, distance] = [slot, d];
    }
    return best;
  }
  const pick = (event) => {
    const box = figure.getBoundingClientRect();
    const slot = nearest(event.clientX - box.left, event.clientY - box.top);
    if (slot < 0 || slot === selected || toDraw) return;
    selected = slot;
    refresh();
  };
  figure.addEventListener('pointermove', (event) => event.pointerType === 'mouse' && pick(event));
  figure.addEventListener('click', pick);
  figure.addEventListener('keydown', (event) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!by || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    selected = selected === CLOSEST ? 0 : (selected + by + SLOTS) % SLOTS;
    refresh();
  });

  function fitFigure() {
    const [width, tall] = [figure.clientWidth, figure.clientHeight];
    if (!width) return;
    if (width !== size.width || tall !== size.height) {
      size = { width, height: tall };
      drawFrame();
    }
    refresh();
  }
  // In the next frame: a new size inside the callback is reported as an error.
  let fitting = 0;
  const watcher = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fitFigure);
  });
  for (const node of [figure, histogramBox, chartBox]) watcher.observe(node);
  restart();

  return {
    setPaused(value) {
      paused = Boolean(value);
      cancelAnimationFrame(loop);
      cancelAnimationFrame(frame);
      loop = 0;
      frame = 0;
      if (!paused) {
        refresh();
        wake();
      }
    },
  };
}
