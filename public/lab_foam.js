// #lab/foam: boundary networks, gauge transforms and gluing of the SU(2) theta spin foam. The numbers come from
// lab_foam.wasm; this file only builds the page and handles events. It draws only while something changes.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;
const PREGEOMETRY = 'PhysProof.Foundations.Pregeometry.';
const MODULES = ['SpinfoamBoundary', 'SpinfoamBoundaryGluing', 'SpinfoamBoundaryExamples'];

const EVAL = { theta: 0, bad: 1, flipped: 4 };
const VIEW = { yaw: -24, pitch: 24 };
const GLUE_MS = 700;
const SWEEP = 400;
const HALF = [3.5, 0.62]; // number at the edge of the shorter side of the two plots
const ARC_POINTS = 25;
const LOOP_POINTS = 49;
const SIGN = ['false', 'true'];
const SUB = ['₀', '₁', '₂'];
const ENDS = ['false → true', 'true → false', 'false → true'];
const REPS = [
  { name: 'su2FundRep', spin: '1/2', dim: 2 },
  { name: 'su2FundRep', spin: '1/2', dim: 2 },
  { name: 'su2AdjRep', spin: '1', dim: 3 },
];
const TENSOR = ['ι_false(a, b) = (σ_{a₂})_{b₁ a₀}', 'ι_true(a, b) = ½ (σ_{b₂})_{b₀ a₁}'];
const ELEMENTS = ['h₀', 'h₁', 'h₂', 'g(false)', 'g(true)'];
const ANGLES = [
  { key: 'psi', label: 'ψ', max: 180, title: 'ANGLE ψ', text: 'U = cos ψ + i sin ψ (n·σ), 0° ≤ ψ ≤ 180°. ψ = 180° is −1, which acts as −1 in spin 1/2 and as the identity in spin 1.', plain: 'How far this matrix turns a spin. At 0 it does nothing.' },
  { key: 'polar', label: 'θ', max: 180, title: 'POLAR ANGLE OF THE AXIS', text: 'n = (sin θ cos φ, sin θ sin φ, cos θ). The axis has no effect at ψ = 0° and ψ = 180°.', plain: 'How far the axis of the turn leans away from the z direction.' },
  { key: 'azimuth', label: 'φ', max: 359, title: 'AZIMUTH OF THE AXIS', text: 'n = (sin θ cos φ, sin θ sin φ, cos θ). The azimuth has no effect at θ = 0° and θ = 180°.', plain: 'The compass direction of the axis of the turn.' },
];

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
function tip(node, title, tag, technical, plain) {
  node.dataset.tip = `${technical}\x1e${plain}`;
  node.dataset.tipTitle = title;
  node.dataset.tipTag = tag;
  return node;
}
function button(id, label, action, ...about) {
  const node = el('button', 'btn btn-xs', label);
  node.type = 'button';
  node.id = `sf-${id}`;
  node.addEventListener('click', action);
  return about.length ? tip(node, ...about) : node;
}
/** Changes the text only if it differs, so that an unchanged value costs no layout and is not read out again. */
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
/** Like put, with the index of Σ_a, h_e, ι_true or σ_{b₂} set low. */
function putFormula(node, text) {
  if (node.dataset.text === text) return;
  node.dataset.text = text;
  node.replaceChildren(...text.split(/_(\{[^}]*\}|false|true|[a-zℓ](?![a-zA-Z]))/).map((part, i) => (i % 2 ? el('sub', '', part.replace(/[{}]/g, '')) : part)));
}
function set(node, name, value) {
  if (node.getAttribute(name) !== String(value)) node.setAttribute(name, value);
}
const fixed = (x, digits) => {
  const text = x.toFixed(digits);
  return Number(text) === 0 ? (0).toFixed(digits) : text.replace('-', '−');
};
const complex = ([re, im], digits = 6) => {
  const imaginary = fixed(im, digits);
  return `${fixed(re, digits)} ${imaginary.startsWith('−') ? '−' : '+'} ${imaginary.replace('−', '')} i`;
};
const small = (x) => {
  if (x === 0) return '0';
  if (x >= 0.001) return fixed(x, 3);
  const [mantissa, exponent] = x.toExponential(1).split('e');
  return `${mantissa}e${exponent.replace('-', '−')}`;
};

function addStylesheet() {
  if (document.getElementById('lab-foam-css-link')) return;
  const link = el('link');
  link.id = 'lab-foam-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_foam.css');
  document.head.append(link);
}

async function loadKernel() {
  const response = await fetch(assetUrl('/lab_foam.wasm'));
  if (!response.ok) throw new Error(`lab_foam.wasm: HTTP ${response.status}`);
  const { instance } = await WebAssembly.instantiate(await response.arrayBuffer());
  const wasm = instance.exports;
  return { wasm, out: new Float64Array(wasm.memory.buffer, wasm.io(), 4096) };
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const { wasm, out } = await loadKernel();
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');

  let layers = 1;
  let flipped = false;
  let view = { ...VIEW };
  let selected = 'f00';
  let hovered = null;
  let element = 0;
  let glue = null; // the time at which the second cylinder started to come down
  let gap = 0;
  let grown = 0;
  let drag = null;
  let frame = 0;
  let paused = false;
  let numbersChanged = true;
  const sizes = { scene: { w: 0, h: 0 }, plots: [{ w: 0, h: 0 }, { w: 0, h: 0 }] };

  const card = (title, about) => {
    const section = el('section', 'pn sf-card');
    const head = el('div', 'sf-head');
    const sub = el('p', 'sf-sub');
    putFormula(sub, about);
    head.append(el('h3', 'sf-title', title), sub);
    section.append(head);
    return section;
  };
  const row = (...nodes) => {
    const node = el('div', 'sf-row');
    node.append(...nodes);
    return node;
  };
  const evaluate = (mode, moved) => {
    wasm.eval(mode, moved ? 1 : 0);
    return [out[0], out[1]];
  };

  /* The foam */

  const main = card('SPIN FOAM BOUNDARY AND GLUING', 'Cylinder over the SU(2) theta network with spins 1/2, 1/2, 1. eval(h) = Σ_{a, b} Π_e ρ_e(h_e)(a_e, b_e) · Π_v ι_v(a, b). Gauge transform: h_e ↦ g(src e) h_e g(tgt e)⁻¹.');
  const picture = svg('svg', { id: 'sf-foam', class: 'sf-foam', tabindex: 0, role: 'application', 'aria-label': 'Spin foam. Arrow keys turn it, Page Up and Page Down step through its faces, edges and vertices.' });
  const sheetLayer = svg('g');
  const lineLayer = svg('g');
  const labelLayer = svg('g', { 'aria-hidden': 'true', class: 'sf-labels' });
  picture.append(sheetLayer, lineLayer, labelLayer);

  const cells = new Map(); // key → the nodes that show whether the cell is selected
  const cell = (key, tag, className, parent) => {
    const node = svg(tag, { class: className, 'data-cell': key });
    parent.append(node);
    cells.set(key, [...(cells.get(key) ?? []), node]);
    return node;
  };
  const sheets = [];
  const lines = [];
  for (let k = 0; k < 2; k++) {
    for (let e = 0; e < 3; e++) {
      const key = `f${k}${e}`;
      const group = cell(key, 'g', `sf-sheet ${e === 2 ? 'is-adj' : 'is-fund'}`, sheetLayer);
      const parts = Object.fromEntries(['fill', 'mesh', 'loop', 'head'].map((name) => [name, svg('path', { class: `sf-${name}` })]));
      group.append(...Object.values(parts));
      const label = svg('text', { class: 'sf-name', 'text-anchor': 'middle' });
      labelLayer.append(label);
      sheets.push({ k, e, key, group, label, depth: 0, ...parts });
    }
  }
  const edge = (key, className) => {
    const group = cell(key, 'g', `sf-edge ${className}`, lineLayer);
    const nodes = { group, hit: svg('path', { class: 'sf-hit' }), line: svg('path', { class: 'sf-line' }), twin: svg('path', { class: 'sf-line' }), head: svg('path', { class: 'sf-line' }), label: svg('text', { class: 'sf-name', 'text-anchor': 'middle' }) };
    group.append(nodes.hit, nodes.line, nodes.twin, nodes.head);
    labelLayer.append(nodes.label);
    return nodes;
  };
  const collars = [0, 1].map((k) => [0, 1].map((v) => edge(`c${k}${v}`, 'is-collar')));
  // Level 0 is the source graph, the last level the target graph, a level in between the seam.
  const levels = [0, 1, 2].map((level) => ({ side: svg('text', { class: 'sf-side' }), edges: [0, 1, 2].map((e) => edge(`e${level}${e}`, e === 2 ? 'is-adj' : 'is-fund')) }));
  const vertices = [0, 1, 2].map((level) => [0, 1].map((v) => {
    const group = cell(`v${level}${v}`, 'g', 'sf-vertex', lineLayer);
    const nodes = { group, hit: svg('circle', { r: 13, class: 'sf-hit' }), dot: svg('circle', { r: 4 }) };
    group.append(nodes.hit, nodes.dot);
    return nodes;
  }));
  labelLayer.append(...levels.map(({ side }) => side));

  const glueButton = button('glue', 'GLUE SECOND CYLINDER', () => {
    if (layers === 1) {
      layers = 2;
      if (still.matches || paused) [gap, grown] = [0, 1];
      else [glue, gap, grown] = [performance.now(), 0.7, 0];
    } else {
      [layers, glue, gap, grown] = [1, null, 0, 0];
      if (!cellKeys().includes(selected)) selected = 'f00';
    }
    refresh();
  }, 'GLUE ALONG THE MATCHING BOUNDARY', 'LabelledSpinFoam.glue', 'F₁.glue φ needs a BoundaryMatch φ from the target network of F₁ to the source network of F₂: graph, representations and vertex tensors agree. Faces are F₁.Face ⊕ F₂.Face. Every seam edge gets a dualized Kronecker intertwiner.', 'Puts a second copy on top of the first. The two edges that touch become one line inside the foam.');
  const flipButton = button('flip', 'FLIP FACE f₀', () => {
    flipped = !flipped;
    numbersChanged = true;
    refresh();
  }, 'REVERSED FACE ORIENTATION', 'thetaFlippedFaceFoam', 'Face f₀ of the first layer is traversed backwards and carries dualRep su2FundRep. On the boundary ¬matchesSide holds, so bdryRep dualizes once more and returns su2FundRep.', 'Turns the direction in which one sheet is read, and changes its label to match. The boundary network stays the same.');
  const viewButton = button('view', 'RESET VIEW', () => {
    view = { ...VIEW };
    refresh();
  }, 'RESET VIEW', 'VIEW', 'Yaw −24°, pitch 24°, parallel projection.', 'Turns the picture back to where it started.');

  const facts = el('dl', 'sf-facts');
  facts.id = 'sf-facts';
  const fact = (name, ...about) => {
    const box = tip(el('div'), name, ...about);
    const value = el('dd');
    box.append(el('dt', '', name), value);
    facts.append(box);
    return value;
  };
  const factFoam = fact('FOAM', 'LEAN NAME', 'The LabelledSpinFoam SU2 of the examples module that the picture shows.', 'The name of this foam in the proof.');
  const factCount = fact('V / E / F', 'COUNT', 'Vertices, edges and faces of the OrientedTwoComplex. thetaGluedFoam_face_count proves F = 6 for thetaGluedFoam.', 'How many corner points, lines and sheets there are.');
  const factSource = fact('SOURCE', 'NUMERICAL', 'sourceBoundary.eval(h) at the h of the controls, computed with floats. At h = 1 Lean proves the value 3.', 'The number that the lower network gives.');
  const factTarget = fact('TARGET', 'NUMERICAL', 'targetBoundary.eval(h) at the same h, computed with floats. At h = 1 Lean proves the value 3.', 'The number that the upper network gives.');
  const factFull = fact('FULL', 'NUMERICAL', 'fullOrientedBoundary.eval = star(source) · target, both ends with the same h, computed with floats. thetaCylinderFoam_full_eval_one proves 9 at h = 1. Needs unitary face representations.', 'Both ends together. It is the product of the two numbers, with the lower one conjugated.');

  const info = el('div', 'sf-info');
  info.id = 'sf-info';
  info.setAttribute('aria-live', 'polite');
  const infoTitle = el('p', 'sf-info-title');
  const infoText = el('p', 'sf-info-text');
  info.append(infoTitle, infoText);

  /* The five group elements */

  const chips = ELEMENTS.map((name, i) => button(`el-${i}`, name, () => {
    element = i;
    refresh();
  }, i < 3 ? `HOLONOMY ${name}` : `GAUGE TRANSFORM ${name}`, i < 3 ? `EDGE e${SUB[i]}` : `VERTEX ${SIGN[i - 3]}`, i < 3 ? `Element of SU(2) on edge e${SUB[i]}, ${ENDS[i]}, in the representation ${REPS[i].name}. The sliders set it.` : `Element of SU(2) at vertex ${SIGN[i - 3]}. It multiplies the holonomies of outgoing edges from the left and those of incoming edges from the right by its inverse.`, i < 3 ? 'How a spin is turned when it is carried along this edge.' : 'A change of reference frame at this one point.'));
  const sliders = ANGLES.map(({ key, label, max, title, text, plain }) => {
    const box = tip(el('label', 'sf-slider'), title, 'DEGREES', text, plain);
    const value = el('output', 'sf-value');
    const input = el('input');
    Object.assign(input, { type: 'range', id: `sf-${key}`, min: 0, max, step: 1 });
    input.addEventListener('input', () => setElement(element, ...sliders.map((slider) => Number(slider.input.value))));
    box.append(el('span', 'sf-symbol', label), input, value);
    return { input, value };
  });
  const formula = el('p', 'sf-formula');

  function setElement(i, psi, polar, azimuth) {
    wasm.set_el(i, psi, polar, azimuth);
    if (i < 3) wasm.trail_clear();
    else wasm.trail_add();
    numbersChanged = true;
    refresh();
  }
  /** Sets the holonomies and the gauge transform exactly to values of the Lean file. */
  function preset(holonomies, gauge) {
    holonomies.forEach((angles, i) => wasm.set_el(i, ...angles));
    wasm.trail_clear();
    if (gauge) {
      gauge.forEach((angles, i) => wasm.set_el(3 + i, ...angles));
      wasm.trail_add();
    }
    numbersChanged = true;
    refresh();
  }
  const UNIT = [0, 0, 0];
  const DIAG_I = [90, 0, 0];
  const ROT_J = [90, 90, 270];
  const holonomyButtons = row(
    button('trivial', 'h = 1', () => preset([UNIT, UNIT, UNIT]), 'TRIVIAL HOLONOMY', 'thetaSpinNetwork_eval_one', 'h₀ = h₁ = h₂ = 1. Lean proves thetaSpinNetwork.eval = 3.', 'Nothing is turned on any edge.'),
    button('diag', 'thetaDiagHolonomy', () => preset([DIAG_I, DIAG_I, UNIT]), 'DIAGONAL HOLONOMY', 'thetaSpinNetwork_eval_diag', 'h₀ = h₁ = diag(i, −i), h₂ = 1. Lean proves thetaSpinNetwork.eval = 1.', 'A half turn about z on two edges. The value drops from 3 to 1.'),
    button('bad', 'badThetaHolonomy, badThetaGauge', () => {
      element = 3;
      preset([DIAG_I, UNIT, UNIT], [ROT_J, UNIT]);
    }, 'NEGATIVE CONTROL', 'badTheta_breaks_gaugeInvariance', 'h = (diag(i, −i), 1, 1), g(false) = su2RotJ = [[0, −1], [1, 0]], g(true) = 1. Lean proves i/2 before and −i/2 after the transform for badThetaBdryTensor.', 'The example with which the proof shows that a wrong tensor gives a different answer in a different frame.'),
    button('random-h', 'RANDOM h', () => {
      for (let i = 0; i < 3; i++) wasm.random_el(i);
      wasm.trail_clear();
      numbersChanged = true;
      refresh();
    }, 'RANDOM HOLONOMIES', 'UNIFORM SLIDER POSITIONS', 'ψ, θ and φ are drawn uniformly in whole degrees. This is not Haar measure.', 'New random turns on all three edges.'),
    button('random-g', 'RANDOM g', () => {
      for (const i of [3, 4]) wasm.random_el(i);
      wasm.trail_add();
      numbersChanged = true;
      refresh();
    }, 'RANDOM GAUGE TRANSFORM', 'UNIFORM SLIDER POSITIONS', 'Draws g(false) and g(true). ψ, θ and φ are uniform in whole degrees, which is not Haar measure.', 'New random reference frames at both points.'),
    button('unit-g', 'g = 1', () => {
      for (const i of [3, 4]) wasm.set_el(i, ...UNIT);
      wasm.trail_add();
      numbersChanged = true;
      refresh();
    }, 'IDENTITY GAUGE TRANSFORM', 'g = 1', 'g(false) = g(true) = 1. The trail of values stays.', 'Back to the original reference frames.')
  );

  const matrixTable = el('table', 'sf-matrices');
  matrixTable.id = 'sf-matrices';
  const matrixHead = el('tr');
  for (const [text, ...about] of [
    ['e', 'EDGE', 'thetaSrc, thetaTgt', 'e₀ and e₂ run from vertex false to vertex true, e₁ runs back.', 'The three lines of the network.'],
    ['h_e', 'HOLONOMY', 'SU(2)', 'The 2 × 2 matrix of the edge, rounded to two decimals.', 'The turn along the edge, written as numbers.'],
    ['g(src e) h_e g(tgt e)⁻¹', 'TRANSFORMED HOLONOMY', 'gaugeTransform', 'The same edge after the gauge transform, rounded to two decimals.', 'The same turn as seen from the new reference frames.'],
  ]) {
    const node = tip(el('th'), ...about);
    putFormula(node, text);
    node.scope = 'col';
    matrixHead.append(node);
  }
  const matrixBody = el('tbody');
  const matrices = [0, 1, 2].map((e) => {
    const line = el('tr');
    const head = el('th', e === 2 ? 'is-adj' : 'is-fund', `e${SUB[e]}`);
    head.scope = 'row';
    const both = [0, 1].map(() => {
      const td = el('td');
      const grid = el('div', 'sf-matrix');
      const entries = [0, 1, 2, 3].map(() => el('span'));
      grid.append(...entries);
      td.append(grid);
      return { td, entries };
    });
    line.append(head, ...both.map(({ td }) => td));
    matrixBody.append(line);
    return both.map(({ entries }) => entries);
  });
  const matrixThead = el('thead');
  matrixThead.append(matrixHead);
  matrixTable.append(matrixThead, matrixBody);

  /* The two plots */

  const plots = [
    { name: 'thetaTensor', verdict: 'INTERTWINER', mode: EVAL.theta, marks: [-3, -2, -1, 1, 2, 3], about: ['thetaTensor', 'INTERTWINER', 'ι_false = (σ_{a₂})_{b₁ a₀}, ι_true = ½ (σ_{b₂})_{b₀ a₁}. Lean proves IsIntertwiner at both vertices, and from this eval(gaugeTransform g h) = eval(h) for all g and h.', 'With this tensor the value does not depend on the reference frames. Every change of frame lands on the same point.'] },
    { name: 'badThetaBdryTensor', verdict: 'NOT AN INTERTWINER', mode: EVAL.bad, marks: [-0.5, 0.5], about: ['badThetaBdryTensor', 'NEGATIVE CONTROL', 'ι_false(a, b) = 1 if a₀ = 0, b₁ = 0, a₂ = 2, else 0; ι_true is unchanged. Lean proves that it is not an intertwiner and that one transform takes i/2 to −i/2. The dashed circle |z| = 1/2 bounds all values, because each is half an entry of a unitary matrix; Lean does not state this bound.', 'With this tensor the value depends on the reference frame, so it is spread out instead of one point.'] },
  ].map((plot, k) => {
    const box = el('div', `sf-plot ${k ? 'is-bad' : 'is-good'}`);
    const head = tip(el('div', 'sf-plot-head'), ...plot.about);
    head.append(el('span', 'sf-plot-name', plot.name), el('span', 'sf-plot-verdict', plot.verdict));
    const node = svg('svg', { class: 'sf-argand', role: 'img', id: `sf-plot-${k}` });
    const axes = svg('path', { class: 'sf-axis' });
    const bound = svg('path', { class: 'sf-bound' });
    const trail = svg('path', { class: 'sf-trail' });
    const start = svg('circle', { r: 7, class: 'sf-start' });
    const now = svg('circle', { r: 3.2, class: 'sf-now' });
    const ticks = svg('g', { class: 'sf-ticks', 'aria-hidden': 'true' });
    node.append(axes, bound, trail, start, now, ticks);
    const values = el('dl', 'sf-values');
    const value = (label, ...about) => {
      const pair = tip(el('div'), ...about);
      const dd = el('dd');
      pair.append(el('dt', '', label), dd);
      values.append(pair);
      return dd;
    };
    const before = value('eval(h) ○', 'VALUE BEFORE THE TRANSFORM', 'NUMERICAL', `spinNetworkFunction with ${plot.name}: the sum over all 12 × 12 index values, in floats. The ring marks it.`, 'The number that belongs to the turns on the three edges.');
    const after = value('eval(g·h) ●', 'VALUE AFTER THE TRANSFORM', 'NUMERICAL', `The same sum at gaugeTransform g h, in floats. The dot marks it.${k ? '' : ' Lean proves equality with eval(h); the browser shows it up to rounding.'}`, 'The number after both reference frames were changed.');
    const spread = value('max |Δ|', 'LARGEST DISTANCE', 'NUMERICAL', 'Largest |eval(g·h) − eval(h)| over all transforms g since h last changed.', 'How far the value has moved at most.');
    box.append(head, node, values);
    return { ...plot, k, box, node, axes, bound, trail, start, now, ticks, before, after, spread };
  });
  const sweep = (which) => () => {
    wasm.trail_random(SWEEP, which);
    numbersChanged = true;
    refresh();
  };
  const sweepButtons = row(
    button('sweep', `${SWEEP} RANDOM g`, sweep(3), 'SWEEP OVER BOTH VERTICES', 'HAAR MEASURE, NUMERICAL', `${SWEEP} pairs g(false), g(true), Haar-distributed on SU(2) × SU(2). Each adds one value to both plots. The sliders stay.`, 'Tries many reference frames at once and marks each result.'),
    button('sweep-true', 'g(true) ONLY', sweep(2), 'SWEEP OVER ONE VERTEX', 'HAAR MEASURE, NUMERICAL', `${SWEEP} Haar-distributed g(true) with g(false) = 1. badThetaBdryTensor keeps the intertwiner at vertex true, so its value does not move either.`, 'Changes the frame only at the point where the second tensor is still a good one.'),
    button('clear', 'CLEAR', () => {
      wasm.trail_clear();
      numbersChanged = true;
      refresh();
    }, 'CLEAR THE TRAIL', 'PLOT', 'Removes the plotted values and resets max |Δ|.', 'Empties both plots.')
  );

  const stage = el('div', 'sf-stage');
  const foamColumn = el('div', 'sf-column sf-left');
  foamColumn.append(row(glueButton, flipButton, viewButton), facts, picture);
  const elementColumn = el('div', 'sf-column sf-middle');
  const chipRow = row(...chips);
  chipRow.setAttribute('role', 'group');
  chipRow.setAttribute('aria-label', 'Group element that the sliders set');
  elementColumn.append(chipRow, formula, ...sliders.map(({ input }) => input.parentNode), holonomyButtons, matrixTable, info);
  const plotColumn = el('div', 'sf-column sf-right');
  plotColumn.append(sweepButtons, ...plots.map(({ box }) => box));
  stage.append(foamColumn, elementColumn, plotColumn);
  main.append(stage);

  /* State sum */

  const sum = card('STATE SUM WITH LABELS L = {0, 1}', 'Two theta cylinders, face amplitude w_i(ℓ) on every face of layer i. Rows a and columns c list the labels of the three boundary edges, order e₂ e₁ e₀. A cylinder has no interior vertex, so its matrix is diagonal.');
  const weights = el('div', 'sf-weights');
  const weightInputs = [0, 1].flatMap((layer) => [0, 1].map((label) => {
    const name = `w${SUB[layer + 1]}(${label})`;
    const box = tip(el('label', 'sf-slider'), `FACE AMPLITUDE ${name}`, 'EXACT INTEGER', `faceAmp${SUB[layer + 1]} f ${label} for all three faces f of layer ${layer + 1}. The theorem allows any complex amplitudes, different on every face.`, 'The weight that a sheet contributes when it carries this label.');
    const value = el('output', 'sf-value');
    const input = el('input');
    Object.assign(input, { type: 'range', id: `sf-w${layer}${label}`, min: -3, max: 3, step: 1, value: 1 });
    input.addEventListener('input', () => {
      wasm.set_weight(layer, label, Number(input.value));
      drawSum();
    });
    box.append(el('span', 'sf-symbol', name), input, value);
    weights.append(box);
    return { layer, label, input, value };
  }));
  const setWeights = (values) => () => {
    weightInputs.forEach(({ layer, label, input }, i) => {
      input.value = values[i];
      wasm.set_weight(layer, label, values[i]);
    });
    drawSum();
  };
  const weightButtons = row(
    button('unit-weights', 'ALL WEIGHTS 1', setWeights([1, 1, 1, 1]), 'UNIT FOAM', 'cylinder_toUnitFoam_amplitude_eq_ite', 'All face amplitudes are 1. The amplitude of the cylinder is 1 if a = b and else 0.', 'With equal weights the cylinder changes nothing. Its table is the identity.'),
    button('mixed-weights', 'WEIGHTS 2, −1, 3, 1', setWeights([2, -1, 3, 1]), 'UNEQUAL WEIGHTS', 'EXAMPLE', 'w₁ = (2, −1), w₂ = (3, 1). Entries are products of three face amplitudes per layer.', 'An example in which the tables differ from the identity.')
  );
  const LABELS = Array.from({ length: 8 }, (_, i) => i.toString(2).padStart(3, '0'));
  const tables = el('div', 'sf-tables');
  const readout = el('p', 'sf-readout');
  readout.id = 'sf-entry';
  readout.setAttribute('aria-live', 'polite');
  let entry = { which: 2, a: 0, c: 0 };
  const grids = [
    ['A₁(a, b)', 'AMPLITUDE OF LAYER 1', 'toFoam F₁.boundary L w₁, amplitude a b: the sum over the face labels that restrict to a and b.', 'The table of the lower cylinder.'],
    ['A₂(b, c)', 'AMPLITUDE OF LAYER 2', 'toFoamReindexed φ L w₂, amplitude b c. Its source labels are read through the boundary match φ.', 'The table of the upper cylinder.'],
    ['seamContinuousAmplitude(a, c)', 'GLUED AMPLITUDE', 'The sum over all 2⁶ labels of the six faces of the glued foam. A label counts if it restricts to a and c and agrees across the seam.', 'The table of the glued foam, computed from its six sheets.'],
    ['Σ_b A₁(a, b) A₂(b, c)', 'MATRIX PRODUCT', 'The product of the first two tables, summed over the 2³ seam labels b.', 'Ordinary multiplication of the two tables.'],
  ].map(([name, title, text, plain], which) => {
    const figure = el('figure', 'sf-table');
    const node = svg('svg', { viewBox: '0 0 276 272', class: 'sf-grid', id: `sf-grid-${which}`, tabindex: 0, role: 'img' });
    const at = (i) => 28 + 31 * i;
    node.append(...LABELS.flatMap((label, i) => [
      svg('text', { x: at(i) + 15, y: 14, class: 'sf-index', 'text-anchor': 'middle' }, label),
      svg('text', { x: 23, y: at(i) + 14, class: 'sf-index', 'text-anchor': 'end' }, label),
    ]));
    const entries = Array.from({ length: 64 }, (_, i) => {
      const [a, c] = [i >> 3, i & 7];
      const group = svg('g', { class: 'sf-entry', 'data-entry': i });
      const text = svg('text', { x: at(c) + 15, y: at(a) + 14, 'text-anchor': 'middle' });
      group.append(svg('rect', { x: at(c), y: at(a) - 5, width: 30, height: 30 }), text);
      node.append(group);
      return { group, text };
    });
    const choose = (a, c) => {
      entry = { which, a, c };
      drawEntry();
    };
    node.addEventListener('pointerover', (event) => {
      const i = event.target.closest('[data-entry]')?.dataset.entry;
      if (i !== undefined) choose(i >> 3, i & 7);
    });
    node.addEventListener('keydown', (event) => {
      const step = { ArrowLeft: [0, 7], ArrowRight: [0, 1], ArrowUp: [7, 0], ArrowDown: [1, 0] }[event.key];
      if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      choose((entry.a + step[0]) & 7, (entry.c + step[1]) & 7);
    });
    const caption = tip(el('figcaption'), title, 'EXACT INTEGERS', text, plain);
    putFormula(caption, name);
    figure.append(caption, node);
    tables.append(figure);
    return { name, node, entries, values: [] };
  });
  const agreement = tip(el('p', 'sf-agreement'), 'ENTRY BY ENTRY', 'EXACT INTEGERS', 'Compares the glued amplitude with the matrix product at all 64 pairs (a, c). seamContinuousAmplitude_comp proves equality for every finite label set and all amplitudes.', 'Checks that gluing first and multiplying afterwards give the same table.');
  agreement.id = 'sf-agreement';
  sum.append(weights, weightButtons, tables, row(agreement, readout));

  /* What is proved */

  const proof = card('SCOPE', 'Axiom closure of every theorem listed: [propext, Classical.choice, Quot.sound].');
  const theoremTable = el('table', 'sf-theorems');
  const theoremHead = el('tr');
  for (const text of ['Theorem', 'Statement', 'Hypotheses']) {
    const node = el('th', '', text);
    node.scope = 'col';
    theoremHead.append(node);
  }
  const theoremBody = el('tbody');
  const ANY_FOAM = 'G any group. F : LabelledSpinFoam G, that is a finite oriented 2-complex with a CollaredBoundary, matrix representations on faces, and IsEdgeIntertwiner on every non-free edge.';
  for (const [module, name, statement, hypotheses, plain] of [
    [0, 'inducedBdryTensor_isIntertwiner_iff', 'The tensor induced at boundary vertex v is an intertwiner of the boundary network if and only if the tensor ι on the collar edge of v is an edge intertwiner of the foam.', 'B : CollaredBoundary K, G any group, matrix representations ρ on faces, one side, one boundary vertex.', 'A line inside the foam carries a good label exactly if the boundary point where it ends does.'],
    [0, 'LabelledSpinFoam.boundarySpinNetwork_gaugeTransform', '(F.boundarySpinNetwork side).eval (gaugeTransform g h) = (F.boundarySpinNetwork side).eval h, for all g and h.', ANY_FOAM, 'The number on the boundary does not depend on the reference frames.'],
    [0, 'LabelledSpinFoam.fullOrientedBoundary_eval', '(F.fullOrientedBoundary hU).eval (Sum.elim h₁ h₂) = star (F.sourceBoundary.eval h₁) · F.targetBoundary.eval h₂.', `${ANY_FOAM} hU: every face representation is unitary.`, 'Both ends together give the product of the two numbers.'],
    [1, 'cylinderSpinFoam_source_eval, cylinderSpinFoam_target_eval', 'Both boundary networks of cylinderSpinFoam Ψ evaluate like Ψ.', 'G any group, Ψ : SpinNetworkData G.', 'A network that is only carried forward comes out unchanged.'],
    [1, 'LabelledSpinFoam.glue_source_eval, LabelledSpinFoam.glue_target_eval', '(F₁.glue φ).sourceBoundary evaluates like F₁.sourceBoundary, and (F₁.glue φ).targetBoundary like F₂.targetBoundary.', 'G any group, φ : BoundaryMatch F₁ F₂, which matches graph, dimensions, representations and vertex tensors. No unitarity.', 'Joining two foams in the middle leaves the outer ends as they were.'],
    [1, 'StateSumBridge.cylinder_toUnitFoam_amplitude_eq_ite', 'With unit amplitudes the cylinder has amplitude a b = if a = b then 1 else 0.', 'Ψ : SpinNetworkData G, L finite with decidable equality.', 'With equal weights the cylinder is the identity.'],
    [1, 'StateSumBridge.seamContinuousAmplitude_comp', 'seamContinuousAmplitude a c = Σ_b amplitude₁ a b · amplitude₂ b c.', 'φ : BoundaryMatch F₁ F₂, L finite, any complex face and vertex amplitudes. They are supplied from outside, not computed from ρ and ι.', 'Gluing two foams multiplies their tables.'],
    [2, 'thetaSpinNetwork_eval_one, thetaSpinNetwork_eval_diag', 'thetaSpinNetwork.eval 1 = 3 and thetaSpinNetwork.eval thetaDiagHolonomy = 1.', 'None. G = SU(2), the network of this page.', 'Two values of the example, so it is not constant.'],
    [2, 'thetaCylinderFoam_full_eval_one, thetaGluedFoam_face_count', 'The full oriented boundary of the cylinder evaluates to 9 at h = 1. The glued foam has 6 faces.', 'None.', 'The two ends give 3 times 3. Two foams with three sheets each give six sheets.'],
    [2, 'thetaFlippedFaceFoam_source_flipped, thetaFlippedFaceFoam_source_eval_one', 'Face f₀ opposes the source side, ¬matchesSide, and the source network still evaluates to 3 at h = 1. The same holds at the target.', 'None.', 'Reading one sheet backwards does not change the boundary.'],
    [2, 'thetaMixedGluedFoam_seam0_same_orient, thetaMixedGluedFoam_seam1_opp_orient', 'At seam edge 0 both faces are incoming, at seam edge 1 one is outgoing and one incoming.', 'None.', 'The example covers two ways in which sheets can meet at the seam.'],
    [2, 'badTheta_eval_holonomy, badTheta_eval_gaugeTransform, badThetaEdgeTensor_not_isEdgeIntertwiner', 'With badThetaBdryTensor the value is i/2 at badThetaHolonomy and −i/2 after badThetaGauge. The collar-edge tensor is not an edge intertwiner.', 'None.', 'Without the intertwiner condition the result can fail.'],
  ]) {
    const line = tip(el('tr'), name, MODULES[module], `${statement} Hypotheses: ${hypotheses}`, plain);
    line.tabIndex = 0;
    const head = el('th', '', null);
    head.scope = 'row';
    head.append(...name.split(', ').map((part) => el('span', '', part)));
    const claim = el('td');
    putFormula(claim, statement);
    line.append(head, claim, el('td', '', hypotheses));
    theoremBody.append(line);
  }
  const theoremThead = el('thead');
  theoremThead.append(theoremHead);
  theoremTable.append(theoremThead, theoremBody);

  const list = (items) => {
    const node = el('ul', 'sf-list');
    node.append(...items.map((text) => el('li', '', text)));
    return node;
  };
  const block = (kind, title, ...nodes) => {
    const node = el('section', `sf-block is-${kind}`);
    node.append(el('h4', '', title), ...nodes);
    return node;
  };
  const links = row(
    ...MODULES.map((name, i) => {
      const node = button(`source-${i}`, `LEAN: ${name}`, () => onOpenSource?.(PREGEOMETRY + name), name, 'LEAN MODULE', PREGEOMETRY + name, ['Opens the file about the boundary.', 'Opens the file about gluing.', 'Opens the file with the examples of this page.'][i]);
      node.dataset.leanMod = PREGEOMETRY + name;
      return node;
    }),
    ...[['BAEZ 1998, DOI ↗', 'https://doi.org/10.1088/0264-9381/15/7/004'], ['arXiv:gr-qc/9709052 ↗', 'https://arxiv.org/abs/gr-qc/9709052']].map(([label, href]) => {
      const link = tip(el('a', 'btn btn-xs', label), 'SPIN FOAM MODELS', 'SOURCE', 'J. C. Baez, Spin Foam Models, Class. Quantum Grav. 15 (1998) 1827–1858. Definitions 1–4, Remark 3 and Appendix B.', 'The paper whose definitions the proof follows.');
      Object.assign(link, { href, target: '_blank', rel: 'noopener' });
      return link;
    })
  );
  proof.append(
    links,
    block('proved', 'PROVED IN LEAN', theoremTable),
    block('numerical', 'NUMERICAL ILLUSTRATION', list([
      'All live values of eval, max |Δ| and the matrices are computed in the browser with 64-bit floats. No proof covers this computation.',
      'The random transforms are samples. The statement for all g and h is the theorem, not the plot.',
      'The amplitude tables use exact integers. No proof covers this program either.',
      'The foam is drawn by a parallel projection. The Lean object is combinatorial and has no shape or size.',
    ])),
    block('open', 'NOT COVERED', list([
      'Embedded piecewise-linear complexes in ℝⁿ, compact Lie group topology, and a proof that su2FundRep and su2AdjRep are irreducible. Both are proved unitary.',
      'Pinched cobordisms. CollaredBoundary requires that source and target share no vertex and no edge.',
      'Orientation convention: source edges match incoming faces and target edges match outgoing faces. At the target this is opposite to Definition 3 in the paper.',
      'The full oriented boundary without unitary face representations. It is defined as sourceBoundary.dual ⊗ targetBoundary.',
      'Equivalence of spin foams from Appendix B, associativity of gluing, and the cylinder as an identity for gluing labelled foams.',
      'Amplitudes computed from the representations and intertwiners. The state sum takes them as given, and its seam vertices have weight 1.',
      'Any particular model of quantum gravity, its dynamics or its continuum limit.',
    ]))
  );

  const root = el('div', 'sf-root');
  root.append(main, sum, proof);
  container.replaceChildren(root);

  /* What a cell is */

  const last = () => layers;
  const isSeam = (level) => layers === 2 && level === 1;
  function cellKeys() {
    const keys = [];
    for (let k = 0; k < layers; k++) for (let e = 0; e < 3; e++) keys.push(`f${k}${e}`);
    for (let level = 0; level <= last(); level++) for (let e = 0; e < 3; e++) keys.push(`e${level}${e}`);
    for (let k = 0; k < layers; k++) keys.push(`c${k}0`, `c${k}1`);
    for (let level = 0; level <= last(); level++) keys.push(`v${level}0`, `v${level}1`);
    return keys;
  }
  function describe(key) {
    const [kind, k, i] = [key[0], Number(key[1]), Number(key[2])];
    const layer = layers === 2 ? `, layer ${k + 1}` : '';
    const reversed = flipped && k === 0 && i === 0;
    if (kind === 'f') {
      const { name, spin, dim } = REPS[i];
      return [`FACE f${SUB[i]}${layer}: ${reversed ? `dualRep ${name}` : name}, spin ${spin}, dimension ${dim}`,
        `Cycle of 4 sides: source edge ${reversed ? 'outgoing' : 'incoming'}, collar ${reversed || i === 1 ? 'false' : 'true'} incoming, target edge ${reversed ? 'incoming' : 'outgoing'}, collar ${reversed || i === 1 ? 'true' : 'false'} outgoing. ${reversed ? '¬matchesSide at both ends, so bdryRep = dualRep (dualRep su2FundRep) = su2FundRep.' : `matchesSide at both ends, so the face gives its representation to edge e${SUB[i]} of the boundary networks.`}`];
    }
    if (kind === 'e' && isSeam(k)) {
      const first = flipped && i === 0;
      return [`SEAM EDGE e${SUB[i]}: interior, two face sides`,
        `Face orientations (${first ? 'incoming' : 'outgoing'}, incoming). Its tensor is the Kronecker δ between f${SUB[i]} of layer 1 and f${SUB[i]} of layer 2${first ? ', dualized because both sides are incoming' : ''}. seamEdgeTensor is proved to be an edge intertwiner without unitarity.`];
    }
    if (kind === 'e') {
      const { name, spin, dim } = REPS[i];
      return [`${k ? 'TARGET' : 'SOURCE'} EDGE e${SUB[i]}: ${ENDS[i]}, ${name}, spin ${spin}, dimension ${dim}`,
        `Free edge: it lies in exactly one face side, of f${SUB[i]}. It carries the holonomy h${SUB[i]} of the controls, the same at source and target, and no tensor of its own.`];
    }
    if (kind === 'c') {
      return [`COLLAR EDGE ${SIGN[i]}${layer}: source side → target side`,
        `${TENSOR[i]}. All three faces meet here. The tensor of this edge is the tensor of the boundary vertex ${SIGN[i]} at ${layers === 2 ? 'its outer end' : 'both ends'}: one is an intertwiner exactly if the other is.`];
    }
    if (isSeam(k)) return [`SEAM VERTEX ${SIGN[i]}: interior`, 'Both collar edges and three seam edges meet here. It carries no tensor and no gauge transform of the boundary. In seamContinuousAmplitude its weight is 1.'];
    return [`${k ? 'TARGET' : 'SOURCE'} VERTEX ${SIGN[i]}: ${i ? 'e₁ leaves, e₀ and e₂ arrive' : 'e₀ and e₂ leave, e₁ arrives'}`,
      `${TENSOR[i]}, σ_k the Pauli matrices. Intertwiner between spin 1/2, 1/2 and 1. The gauge transform g(${SIGN[i]}) acts here.`];
  }
  function select(key) {
    selected = key;
    const [kind, level, i] = [key[0], Number(key[1]), Number(key[2])];
    if (!isSeam(level)) {
      if (kind === 'e') element = i;
      if (kind === 'v') element = 3 + i;
    }
    refresh();
  }

  /* Pointer and keyboard */

  const cellOf = (target) => target.closest?.('[data-cell]')?.dataset.cell ?? null;
  picture.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || drag) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, view: { ...view }, key: cellOf(event.target), moved: false, touch: event.pointerType === 'touch' };
    picture.setPointerCapture(event.pointerId);
  });
  picture.addEventListener('pointermove', (event) => {
    if (!drag) {
      const key = cellOf(event.target);
      if (key !== hovered && event.pointerType !== 'touch') {
        hovered = key;
        refresh();
      }
      return;
    }
    if (drag.id !== event.pointerId) return;
    const [dx, dy] = [event.clientX - drag.x, event.clientY - drag.y];
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) picture.classList.add('is-dragging');
    drag.moved = true;
    hovered = null;
    turnTo(drag.view.yaw - dx * 0.5, drag.touch ? view.pitch : drag.view.pitch + dy * 0.4);
  });
  picture.addEventListener('pointerup', (event) => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.moved && drag.key) select(drag.key);
    endDrag(event);
  });
  const endDrag = (event) => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    picture.classList.remove('is-dragging');
  };
  picture.addEventListener('pointercancel', endDrag);
  picture.addEventListener('lostpointercapture', endDrag);
  picture.addEventListener('pointerleave', () => {
    if (hovered === null) return;
    hovered = null;
    refresh();
  });
  picture.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const turn = { ArrowLeft: [5, 0], ArrowRight: [-5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key];
    const step = { PageDown: 1, PageUp: -1 }[event.key];
    if (!turn && !step) return;
    event.preventDefault();
    event.stopPropagation();
    hovered = null;
    if (turn) turnTo(view.yaw + turn[0], view.pitch + turn[1]);
    else {
      const keys = cellKeys();
      select(keys[(keys.indexOf(selected) + step + keys.length) % keys.length]);
    }
  });
  function turnTo(yaw, pitch) {
    view = { yaw: ((yaw % 360) + 360) % 360, pitch: Math.max(0, Math.min(80, pitch)) };
    refresh();
  }

  /* Drawing */

  function refresh() {
    if (frame || paused) return;
    frame = requestAnimationFrame((now) => {
      frame = 0;
      if (glue !== null) {
        const part = Math.min(1, Math.max(0, (now - glue) / GLUE_MS));
        const eased = part * part * (3 - 2 * part);
        [gap, grown] = [0.7 * (1 - eased), eased];
        if (part === 1) glue = null;
      }
      draw();
      if (glue !== null) refresh();
    });
  }

  function drawScene() {
    const { w, h } = sizes.scene;
    if (!w) return;
    wasm.scene(view.yaw, view.pitch, w, h, layers, gap, grown, flipped ? 1 : 0);
    let at = 0;
    const pair = () => `${out[at++].toFixed(1)} ${out[at++].toFixed(1)}`;
    const points = (count) => Array.from({ length: count }, pair);
    const path = (list) => `M${list.join('L')}`;
    const anchor = (node, dy = 0) => {
      const [x, y] = points(1)[0].split(' ');
      set(node, 'x', x);
      set(node, 'y', (Number(y) + dy).toFixed(1));
    };
    for (const sheet of sheets) {
      const { k, e } = sheet;
      const shown = k < layers;
      sheet.group.classList.toggle('is-off', !shown);
      sheet.label.classList.toggle('is-off', !shown);
      if (!shown) continue;
      sheet.depth = out[at++];
      const arcs = Array.from({ length: 5 }, () => points(ARC_POINTS));
      set(sheet.fill, 'd', `${path([...arcs[0], ...[...arcs[4]].reverse()])}Z`);
      const rulings = [];
      for (let i = 2; i < ARC_POINTS - 1; i += 2) rulings.push(`M${arcs[0][i]}L${arcs[4][i]}`);
      set(sheet.mesh, 'd', arcs.slice(1, 4).map(path).join('') + rulings.join(''));
      set(sheet.loop, 'd', path(points(LOOP_POINTS)));
      set(sheet.head, 'd', path(points(3)));
      const reversed = flipped && k === 0 && e === 0;
      sheet.group.classList.toggle('is-dual', reversed);
      const heads = [path(points(3)), path(points(3))];
      const below = e === 0 ? 18 : -9; // the front edge has its name below, the others above
      const [lower, upper] = [levels[k].edges[e], levels[k + 1].edges[e]];
      if (k === 0) {
        set(lower.line, 'd', path(arcs[0]));
        set(lower.hit, 'd', path(arcs[0]));
        set(lower.head, 'd', heads[0]);
        anchor(lower.label, below);
      } else {
        // While the second cylinder comes down, its source graph is still apart from the target graph of the first.
        set(lower.twin, 'd', gap > 0 ? path(arcs[0]) : '');
        at += 2;
      }
      set(upper.line, 'd', path(arcs[4]));
      set(upper.hit, 'd', path(arcs[4]));
      set(upper.head, 'd', heads[1]);
      anchor(upper.label, below);
      anchor(sheet.label, 4);
      put(sheet.label, `f${SUB[e]} ${reversed ? '½*' : e === 2 ? '1' : '½'}`);
    }
    for (let k = 0; k < 2; k++) {
      for (let v = 0; v < 2; v++) {
        const { group, line, hit, head } = collars[k][v];
        group.classList.toggle('is-off', k >= layers);
        if (k >= layers) continue;
        const [low, high] = points(2);
        set(line, 'd', path([low, high]));
        set(hit, 'd', path([low, high]));
        set(head, 'd', path(points(3)));
        [[k, low], [k + 1, high]].forEach(([level, point]) => {
          const [x, y] = point.split(' ');
          for (const circle of [vertices[level][v].dot, vertices[level][v].hit]) {
            set(circle, 'cx', x);
            set(circle, 'cy', y);
          }
          if (v === 0) {
            set(levels[level].side, 'y', Math.max(14, Number(y) + 4).toFixed(1));
            set(levels[level].side, 'x', 8);
          }
        });
      }
    }
    levels.forEach(({ side, edges }, level) => {
      const shown = level <= last();
      const seam = isSeam(level);
      side.classList.toggle('is-off', !shown);
      side.classList.toggle('is-seam', seam);
      put(side, seam ? 'SEAM' : level ? 'TARGET' : 'SOURCE');
      edges.forEach(({ group, label }, e) => {
        group.classList.toggle('is-off', !shown);
        group.classList.toggle('is-seam', seam);
        label.classList.toggle('is-off', !shown || seam);
        put(label, `e${SUB[e]}`);
      });
      vertices[level].forEach(({ group }) => {
        group.classList.toggle('is-off', !shown);
        group.classList.toggle('is-seam', seam);
      });
    });
    const order = sheets.filter(({ k }) => k < layers).sort((a, b) => b.depth - a.depth).map(({ group }) => group);
    const now = [...sheetLayer.children].filter((node) => !node.classList.contains('is-off'));
    if (order.some((node, i) => node !== now[i])) sheetLayer.append(...order);
  }

  function drawCells() {
    const shown = hovered ?? selected;
    for (const [key, nodes] of cells) for (const node of nodes) node.classList.toggle('is-selected', key === shown);
    const [title, text] = describe(shown);
    put(infoTitle, title);
    putFormula(infoText, text);
    put(glueButton, layers === 2 ? 'REMOVE SECOND CYLINDER' : 'GLUE SECOND CYLINDER');
    set(glueButton, 'aria-pressed', layers === 2);
    set(flipButton, 'aria-pressed', flipped);
    put(factFoam, layers === 2 ? (flipped ? 'thetaMixedGluedFoam' : 'thetaGluedFoam') : flipped ? 'thetaFlippedFaceFoam' : 'thetaCylinderFoam');
    put(factCount, layers === 2 ? '6 / 13 / 6' : '4 / 8 / 3');
  }

  function drawElements() {
    chips.forEach((chip, i) => {
      chip.classList.toggle('active', i === element);
      set(chip, 'aria-pressed', i === element);
    });
    wasm.get_el(element);
    sliders.forEach(({ input, value }, i) => {
      input.value = out[i];
      put(value, `${out[i]}°`);
    });
    put(formula, `${ELEMENTS[element]} = cos ψ + i sin ψ (n·σ)`);
  }

  function drawNumbers() {
    const sourceMode = flipped ? EVAL.flipped : EVAL.theta;
    const targetFlipped = flipped && layers === 1;
    put(factSource, complex(evaluate(sourceMode, false), 3));
    put(factTarget, complex(evaluate(targetFlipped ? EVAL.flipped : EVAL.theta, false), 3));
    wasm.eval_full(flipped ? 1 : 0, targetFlipped ? 1 : 0, 0);
    put(factFull, complex([out[0], out[1]], 3));
    wasm.matrices();
    const all = Array.from(out.subarray(0, 48));
    matrices.forEach((both, e) => both.forEach((entries, moved) => entries.forEach((node, i) => {
      const from = 8 * (e + 3 * moved) + 2 * i;
      put(node, complex([all[from], all[from + 1]], 2).replaceAll(' ', ''));
    })));
    for (const plot of plots) drawPlot(plot);
  }

  function drawPlot(plot) {
    const { k, mode, trail, start, now } = plot;
    const { w, h } = sizes.plots[k];
    const [before, after] = [evaluate(mode, false), evaluate(mode, true)];
    put(plot.before, complex(before));
    put(plot.after, complex(after));
    wasm.trail_info();
    const total = out[0];
    put(plot.spread, total ? `${small(out[1 + k])} over ${total} g` : 'no g yet');
    set(plot.node, 'aria-label', `Complex plane. eval(h) = ${complex(before)}, eval(g·h) = ${complex(after)}.`);
    if (!w) return;
    for (const [node, value] of [[start, before], [now, after]]) {
      wasm.plot_point(...value, w, h, HALF[k]);
      set(node, 'cx', out[0].toFixed(1));
      set(node, 'cy', out[1].toFixed(1));
    }
    const count = wasm.trail_points(k, w, h, HALF[k]);
    let d = '';
    for (let i = 0; i < count; i++) d += `M${out[2 * i].toFixed(1)} ${out[2 * i + 1].toFixed(1)}h0`;
    set(trail, 'd', d);
  }

  /** The axes change only with the size of the plot. */
  function drawAxes({ k, node, axes, bound, ticks, marks }) {
    const { w, h } = sizes.plots[k];
    set(node, 'viewBox', `0 0 ${w} ${h}`);
    const place = (re, im) => {
      wasm.plot_point(re, im, w, h, HALF[k]);
      return [out[0], out[1]];
    };
    const [x0, y0] = place(0, 0);
    let d = `M0 ${y0}H${w}M${x0} 0V${h}`;
    ticks.replaceChildren();
    for (const value of marks) {
      const [x] = place(value, 0);
      const [, y] = place(0, value);
      d += `M${x} ${y0 - 3}V${y0 + 3}M${x0 - 3} ${y}H${x0 + 3}`;
      const name = String(value).replace('-', '−');
      ticks.append(svg('text', { x: x + (k === 1 ? Math.sign(value) * 18 : 0), y: y0 + 15, 'text-anchor': 'middle' }, name));
      if (value === marks[0] || value === marks.at(-1)) ticks.append(svg('text', { x: x0 + 7, y: y + (k === 0 ? 4 : value > 0 ? -3 : 12) }, `${name}i`));
    }
    ticks.append(svg('text', { x: w - 5, y: y0 - 6, 'text-anchor': 'end' }, 'Re'), svg('text', { x: x0 - 6, y: 11, 'text-anchor': 'end' }, 'Im'));
    set(axes, 'd', d);
    if (k === 1) {
      const [x1] = place(0.5, 0);
      const r = x1 - x0;
      set(bound, 'd', `M${x0 - r} ${y0}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`);
    }
  }

  function draw() {
    drawScene();
    drawCells();
    drawElements();
    if (numbersChanged) drawNumbers();
    numbersChanged = false;
  }

  function drawEntry() {
    const { which, a, c } = entry;
    grids.forEach(({ entries }, k) => entries.forEach(({ group }, i) => group.classList.toggle('is-selected', i === 8 * a + c && (k === which || which > 1 && k > 1))));
    const [row1, column] = [LABELS[a], LABELS[c]];
    put(readout, which < 2
      ? `${which ? 'A₂' : 'A₁'}(${row1}, ${column}) = ${grids[which].text[8 * a + c]}`
      : `(${row1}, ${column}): glued ${grids[2].text[8 * a + c]}, product ${grids[3].text[8 * a + c]}`);
  }
  function drawSum() {
    for (const { layer, label, input, value } of weightInputs) put(value, fixed(Number(input.value), 0));
    grids.forEach((grid, which) => {
      wasm.amplitudes(which);
      grid.text = Array.from(out.subarray(0, 64), (value) => fixed(value, 0));
      grid.entries.forEach(({ group, text }, i) => {
        put(text, grid.text[i]);
        group.classList.toggle('is-zero', grid.text[i] === '0');
      });
      set(grid.node, 'aria-label', `${grid.name}: diagonal entries ${grid.text.filter((_, i) => i % 9 === 0).join(', ')}, all others 0. Arrow keys read single entries.`);
    });
    put(agreement, `${wasm.amplitudes_equal()} of 64 entries equal`);
    drawEntry();
  }

  const measure = (node) => {
    const box = node.getBoundingClientRect();
    return { w: Math.round(box.width), h: Math.round(box.height) };
  };
  function fitPictures() {
    const scene = measure(picture);
    if (scene.w && (scene.w !== sizes.scene.w || scene.h !== sizes.scene.h)) {
      sizes.scene = scene;
      set(picture, 'viewBox', `0 0 ${scene.w} ${scene.h}`);
      refresh();
    }
    for (const plot of plots) {
      const size = measure(plot.node);
      if (!size.w || (size.w === sizes.plots[plot.k].w && size.h === sizes.plots[plot.k].h)) continue;
      sizes.plots[plot.k] = size;
      drawAxes(plot);
      numbersChanged = true;
      refresh();
    }
  }
  // In the next frame: a new size inside the callback is reported as an error.
  let fitting = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fitPictures);
  });
  observer.observe(picture);
  for (const { node } of plots) observer.observe(node);

  wasm.seed(crypto.getRandomValues(new Uint32Array(1))[0]);
  // A generic start, on which the values of the second tensor fill an area.
  preset([[50, 60, 40], [110, 100, 200], [70, 35, 300]], [[60, 50, 120], [40, 110, 30]]);
  wasm.trail_random(SWEEP, 3);
  drawSum();
  draw();

  return {
    setPaused(next) {
      if (paused === Boolean(next)) return;
      paused = Boolean(next);
      if (!paused) return refresh();
      cancelAnimationFrame(frame);
      frame = 0;
      if (glue !== null) [glue, gap, grown] = [null, 0, 1];
    },
    destroy() {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(fitting);
      observer.disconnect();
    },
  };
}
