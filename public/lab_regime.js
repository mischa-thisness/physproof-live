// #lab/regime: finite phase-torus recurrence vs infinite shift escape, and 3D BCC QCA [1,1,1] diagonal delays vs GRB 221009A.
// All arithmetic is in crates/physproof-regime; this file only draws and listens.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;
const DISP_POINTS = 60;

const PRESET_LABELS = Object.freeze([
  'IRRATIONAL (φ⁻¹, √2, √3, π)',
  'RATIONAL (1/2, 1/3, 1/5, 1/7)',
  'NEAR-RESONANT BEATS',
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
function tip(node, title, tag, technical, plain) {
  node.dataset.tip = `${technical}\x1e${plain}`;
  node.dataset.tipTitle = title;
  node.dataset.tipTag = tag;
  return node;
}
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
/** Draws a chart in real pixels, so its text keeps its size and room on a phone. The given size counts while it isn't laid out. */
function sizeOf(chart, W, H) {
  const box = chart.getBoundingClientRect();
  const size = [Math.round(box.width) || W, Math.round(box.height) || H];
  chart.setAttribute('viewBox', `0 0 ${size.join(' ')}`);
  return size;
}
function fmtSci(val) {
  if (!Number.isFinite(val)) return '—';
  if (val === 0) return '0';
  const a = Math.abs(val);
  if (a >= 0.01 && a < 10000) return val.toFixed(a >= 100 ? 1 : a >= 1 ? 3 : 4).replace('-', '−');
  const exp = Math.floor(Math.log10(a));
  const mant = val / (10 ** exp);
  return `${mant.toFixed(2).replace('-', '−')} × 10^${exp}`.replace('-', '−');
}
function fmtRatio(val) {
  if (!Number.isFinite(val)) return '—';
  if (val >= 1e5) return `${fmtSci(val)}×`;
  if (val >= 10) return `${val.toFixed(1)}×`;
  return `${val.toFixed(2)}×`;
}
function addStylesheet() {
  if (document.getElementById('lab-regime-css-link')) return;
  const link = el('link');
  link.id = 'lab-regime-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_regime.css');
  document.head.append(link);
}
async function loadCore() {
  const { instance } = await WebAssembly.instantiateStreaming(fetch(assetUrl('/lab_regime.wasm')));
  instance.exports.init();
  return instance.exports;
}

function makeSlider(id, label, min, max, step, value, fmt, onChange) {
  const wrap = el('label', 'rg-slider');
  const head = el('span', 'rg-slider-head');
  const nameEl = el('span', '', label);
  const valEl = el('span', 'rg-slider-value', fmt(value));
  valEl.id = `${id}-val`;
  head.append(nameEl, valEl);
  const input = el('input');
  input.type = 'range';
  input.id = id;
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  input.addEventListener('input', () => {
    const v = Number(input.value);
    put(valEl, fmt(v));
    onChange(v);
  });
  wrap.append(head, input);
  return { wrap, input, valEl };
}

function legendItem(cls, label) {
  const li = el('li');
  const sw = svg('svg', { viewBox: '0 0 24 10', 'aria-hidden': 'true' });
  sw.append(svg('path', { d: 'M1 5H23', class: cls }));
  li.append(sw, label);
  return li;
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const w = await loadCore();

  let modes = 3;
  let preset = 0;
  let eps = 0.35;
  let nMax = 400;
  let cursor = 40;

  let energyTev = 13.0;
  let redshiftZ = 0.151;
  let scaleMult = 1.0;

  let paused = false;

  const root = el('div', 'rg-root');
  root.id = 'rg-root';

  /* Epistemic scope banner */
  const kind = el('ul', 'rg-kind');
  kind.id = 'rg-kind';
  for (const [label, text, warn] of [
    ['MIRRORS LEAN FORMULAS', 'finite phase-torus recurrence, c₀₀(ℤ) bilateral shift, [1,1,1] diagonal composite-photon pair (2 ω_Weyl(k/2)) & comparison product-cosine group velocities, and Planck-2018 GRB 221009A delays (assuming grid scale = E_Pl)', false],
    ['DIRECTIONAL & COMPARISON SCOPE', 'the linear asymmetry of the D’Ariano-Perinotti Weyl formula applies along [1,1,1] and vanishes on coordinate planes (~73% of sky directions pass LHAASO by our own calculation, not proved in Lean, so this does not exclude a 3D lattice); cos kx cos ky cos kz is our own comparison formula', true],
    ['BROWSER FLOATING-POINT', 'this WebAssembly core evaluates arbitrary slider parameters in IEEE-754 double precision; no Lean proof covers the browser implementation or fits raw burst light curves (13 TeV is an example value; LHAASO analyzed 0.2–7 TeV)', true],
  ]) {
    const li = el('li');
    li.append(el('b', warn ? 'is-warn' : '', label), ` ${text}`);
    kind.append(li);
  }
  root.append(kind);

  /* ================= PANEL 1: FINITE PHASE TORUS VS INFINITE SHIFT ================= */
  const torusPanel = el('section', 'pn rg-pn');
  torusPanel.append(el('h3', 'rg-title', '1. FINITE PHASE-TORUS RECURRENCE VS INFINITE-DIMENSIONAL SHIFT ESCAPE'));
  torusPanel.append(tip(
    el('p', 'fx-t rg-formula', 'D_torus(n) = Σ_j |c_j|² |e^{2πi n ω_j} − 1|²   vs   D_shift(n) = ‖Sⁿ e₀ − e₀‖² = 2 (∀ n ≥ 1)'),
    'Finite-dimensional recurrence vs infinite-dimensional escape', 'EQUATIONS',
    'On any finite diagonal phase torus Fin m, Dirichlet simultaneous approximation forces infinitely many returns D_torus(n) < ε² past every horizon N₀. On c₀₀(ℤ) = ℤ →₀ ℂ, the isometric bilateral shift S = shiftZ 1 keeps ‖Sⁿ e₀ − e₀‖² = 2 for every n ≥ 1.',
    'A finite quantum system with discrete frequencies always comes arbitrarily close to where it started. An infinite shift register moves one slot away each tick and never returns.'
  ));

  const torusStage = el('div', 'rg-stage');
  const torusLeft = el('div', 'rg-left');
  const torusSvg = svg('svg', {
    class: 'rg-svg',
    id: 'rg-torus-svg',
    viewBox: '0 0 640 290',
    tabindex: 0,
    role: 'group',
    'aria-label': 'Squared distance from initial state for finite phase torus versus infinite bilateral shift. Use left and right arrow keys to move the step cursor.',
  });
  const torusLegend = el('ul', 'rg-legend');
  torusLegend.append(
    legendItem('rg-torus-line', 'Finite torus D_torus(n)'),
    legendItem('rg-shift-line', 'Infinite shift D_shift(n) = 2'),
    legendItem('rg-eps-line', 'Tolerance ε²'),
  );
  const torusStatus = el('p', 'rg-status', '');
  torusStatus.id = 'rg-torus-status';
  torusLeft.append(torusSvg, torusLegend, torusStatus);

  const torusSide = el('div', 'rg-side');
  const presetRow = el('div', 'rg-row');
  const presetBtns = PRESET_LABELS.map((lbl, idx) => {
    const b = el('button', `btn btn-xs rg-btn${idx === preset ? ' is-active' : ''}`, lbl);
    b.type = 'button';
    b.id = `rg-preset-${idx}`;
    b.addEventListener('click', () => {
      preset = idx;
      presetBtns.forEach((btn, i) => btn.classList.toggle('is-active', i === preset));
      updateTorus();
    });
    presetRow.append(b);
    return b;
  });

  const sModes = makeSlider('rg-modes', 'Modes m (Fin m)', 1, 4, 1, modes, (v) => String(v), (v) => { modes = v; updateTorus(); });
  const sEps = makeSlider('rg-eps', 'Return tolerance ε', 0.05, 1.0, 0.05, eps, (v) => v.toFixed(2), (v) => { eps = v; updateTorus(); });
  const sNMax = makeSlider('rg-nmax', 'Window steps N_max', 50, 2000, 50, nMax, (v) => String(v), (v) => {
    nMax = v;
    sCursor.input.max = String(nMax);
    if (cursor > nMax) {
      cursor = nMax;
      sCursor.input.value = String(cursor);
      put(sCursor.valEl, String(cursor));
    }
    updateTorus();
  });
  const sCursor = makeSlider('rg-cursor', 'Step cursor n', 0, nMax, 1, cursor, (v) => String(v), (v) => { cursor = v; updateTorus(); });

  const circleSvg = svg('svg', {
    class: 'rg-circle',
    id: 'rg-circle-svg',
    viewBox: '0 0 260 220',
    'aria-label': 'Unit circle showing mode phase angles at the selected step n',
  });

  const torusTable = el('table', 'rg-table');
  const torusCells = {};
  for (const [key, lbl] of [
    ['first', 'First return n ≥ 1 (< ε²)'],
    ['count', 'Returns in [1, N_max]'],
    ['min', 'Minimum D_torus(n) (n ≥ 1)'],
    ['atN', 'Torus D(n) at cursor'],
    ['shiftN', 'Shift D(n) at cursor'],
    ['dirichlet', 'Lean Dirichlet bound K^m'],
  ]) {
    const tr = el('tr');
    const th = el('th', '', lbl);
    const td = el('td', '', '—');
    td.id = `rg-torus-${key}`;
    torusCells[key] = td;
    tr.append(th, td);
    torusTable.append(tr);
  }

  torusSide.append(presetRow, sModes.wrap, sEps.wrap, sNMax.wrap, sCursor.wrap, circleSvg, torusTable);
  torusStage.append(torusLeft, torusSide);
  torusPanel.append(torusStage);
  root.append(torusPanel);

  /* ================= PANEL 2: 3D BCC [1,1,1] DIAGONAL DISPERSION & GRB 221009A DELAYS ================= */
  const livPanel = el('section', 'pn rg-pn');
  livPanel.append(el('h3', 'rg-title', '2. 3D BCC [1,1,1] DIAGONAL PHOTON-PAIR GROUP VELOCITIES & GRB 221009A DELAYS'));
  livPanel.append(tip(
    el('p', 'fx-t rg-formula', 'Photon pair [1,1,1]: 1 − v_g ~ k/(3√3)  ⇒  E_QG,1 = 3√3 E_Pl    |    Comparison cos³q [1,1,1]: 1 − v_g ~ (1/6) k²  ⇒  E_QG,2 = 3 E_Pl'),
    'Composite-photon pair vs comparison formula along [1,1,1]', 'EQUATIONS',
    'In Bisio, D’Ariano & Perinotti (2016, Eq. 43), light is a pair of half-momentum Weyl particles: ω_pair(k) = 2 ω_Weyl(k/2) from D’Ariano-Perinotti (2014, Eq. 29), halving the linear slow-down along the [1,1,1] diagonal to 1 − v_g ~ k/(3√3) (E_QG,1 = 3√3 E_Pl ≈ 6.34×10¹⁹ GeV when the grid scale is set to E_Pl). Our own comparison formula cos kx cos ky cos kz yields E_QG,2 = 3 E_Pl. On coordinate planes (kx=0, ky=0, or kz=0), the linear term vanishes and ~73% of sky directions pass LHAASO.',
    'When light is modeled as a pair of half-momentum grid particles, its linear slow-down along the cube diagonal is half as large as a single particle’s — about 1.58× LHAASO’s limit when the grid scale is set to the Planck energy — while ~73% of sky directions pass and our even comparison formula stays 15 orders of magnitude below the quadratic limit.'
  ));

  const livPair = el('div', 'rg-pair');
  const dispCol = el('div', 'rg-left');
  const dispSvg = svg('svg', {
    class: 'rg-svg',
    id: 'rg-disp-svg',
    viewBox: '0 0 560 290',
    'aria-label': 'Log-log plot of group velocity deviation 1 minus v_g versus dimensionless wavevector k for composite-photon pair versus comparison product-cosine formula',
  });
  const dispLegend = el('ul', 'rg-legend');
  dispLegend.append(
    legendItem('rg-weyl-line', 'Photon pair 2 ω_Weyl(k/2) [1,1,1] (linear)'),
    legendItem('rg-weyl-asym', 'Derived [1,1,1] slope k/(3√3)'),
    legendItem('rg-even-line', 'Comparison cos³q [1,1,1] 1 − v_g (quadratic)'),
  );
  dispCol.append(dispSvg, dispLegend);

  const lagCol = el('div', 'rg-side');
  const energyBtns = el('div', 'rg-row');
  for (const [id, lbl, eVal, zVal] of [
    ['rg-grb-7', '7 TeV · LHAASO range', 7.0, 0.151],
    ['rg-grb-13', '13 TeV example · z = 0.151', 13.0, 0.151],
    ['rg-grb-100', '100 TeV example · z = 0.151', 100.0, 0.151],
  ]) {
    const b = el('button', 'btn btn-xs rg-btn', lbl);
    b.type = 'button';
    b.id = id;
    b.addEventListener('click', () => {
      energyTev = eVal;
      redshiftZ = zVal;
      sEnergy.input.value = String(Math.log10(energyTev));
      put(sEnergy.valEl, `${energyTev.toFixed(1)} TeV`);
      sZ.input.value = String(redshiftZ);
      put(sZ.valEl, redshiftZ.toFixed(3));
      updateLiv();
    });
    energyBtns.append(b);
  }

  const sEnergy = makeSlider('rg-energy', 'Photon energy E (log₁₀ TeV)', -1, 2.5, 0.05, Math.log10(energyTev),
    (lv) => `${(10 ** lv).toFixed(lv < 0 ? 2 : 1)} TeV`,
    (lv) => { energyTev = 10 ** lv; updateLiv(); });
  const sZ = makeSlider('rg-z', 'Source redshift z (Planck-2018 flat ΛCDM)', 0.01, 2.0, 0.005, redshiftZ,
    (v) => v.toFixed(3),
    (v) => { redshiftZ = v; updateLiv(); });
  const sScale = makeSlider('rg-scale', 'Custom scale multiplier E_eff / E_Pl', 0.5, 10.0, 0.1, scaleMult,
    (v) => `${v.toFixed(1)} E_Pl`,
    (v) => { scaleMult = v; updateLiv(); });

  const lagSvg = svg('svg', {
    class: 'rg-svg',
    id: 'rg-lag-svg',
    viewBox: '0 0 520 230',
    'aria-label': 'Log-scale comparison of cosmological arrival delays in seconds across photon pair, LHAASO limits, Fermi-LAT limit, and parity-even QCA',
  });

  const livTable = el('table', 'rg-table');
  const livCells = {};
  for (const [key, lbl] of [
    ['k12', 'Planck-2018 κ₁(z), κ₂(z)'],
    ['weyl', 'Photon pair [1,1,1] lag (E_QG,1 = 3√3 E_Pl)'],
    ['lh1', 'LHAASO 2024 linear ceiling (10²⁰ GeV)'],
    ['rWeyl', 'Photon pair [1,1,1] / LHAASO linear ratio'],
    ['even', 'Comparison cos³q [1,1,1] lag (E_QG,2 = 3 E_Pl)'],
    ['lh2', 'LHAASO 2024 quad ceiling (6.9×10¹¹ GeV)'],
    ['rEven', 'LHAASO quad / comparison cos³q margin'],
    ['rFermi', 'LHAASO vs Fermi-LAT 2013 tightening'],
  ]) {
    const tr = el('tr');
    const th = el('th', '', lbl);
    const td = el('td', '', '—');
    td.id = `rg-liv-${key}`;
    livCells[key] = td;
    tr.append(th, td);
    livTable.append(tr);
  }
  const livStatus = el('p', 'rg-status', '');
  livStatus.id = 'rg-liv-status';
  lagCol.append(energyBtns, sEnergy.wrap, sZ.wrap, sScale.wrap, lagSvg, livTable, livStatus);
  livPair.append(dispCol, lagCol);
  livPanel.append(livPair);
  root.append(livPanel);

  /* ================= FACTS & SOURCES ================= */
  const factsPanel = el('section', 'pn rg-pn');
  factsPanel.append(el('h3', 'rg-title', 'WHAT IS PROVED IN LEAN VS WHAT THIS PAGE COMPUTES'));
  const dl = el('dl', 'rg-facts');
  const addFact = (dtText, ddNodeOrText) => {
    dl.append(el('dt', '', dtText));
    const dd = el('dd');
    if (typeof ddNodeOrText === 'string') dd.textContent = ddNodeOrText;
    else dd.append(ddNodeOrText);
    dl.append(dd);
  };
  addFact('Proved in Lean', 'Unitary purity invariance, integer-step Dirichlet phase-torus recurrence vs c₀₀(ℤ) bilateral shift non-recurrence, exact inverted arccos [1,1,1] diagonal group velocities and low-energy slopes for the D’Ariano-Perinotti Weyl formula 2/(3√3), the Bisio-D’Ariano-Perinotti composite-photon pair 2 ω_Weyl(k/2) 1/(3√3), and our comparison cos kx cos ky cos kz formula (1/6), vanishing of the linear asymmetry on coordinate planes, 15-slice Darboux bounds on κ₁(0.151) ∈ [0.1552, 0.1575] and κ₂(0.151) ∈ [0.1662, 0.1703], and fixed-parameter Jacob-Piran lag inequalities (with grid scale = E_Pl).');
  addFact('Not proved in Lean', 'This browser WebAssembly core uses IEEE-754 floating-point arithmetic for arbitrary sliders; no Lean proof covers the Wasm code, that the grid’s energy scale equals the Planck energy, cosmological parameter uncertainties, raw GRB 221009A light-curve fitting (LHAASO analyzed 0.2–7 TeV; 13 TeV is an example value), that either formula belongs to a full quantum walk of light, or that a [1,1,1] diagonal bound excludes a 3D lattice (~73% of sky directions pass).');
  addFact('Sources', 'Bocchieri & Loinger, Phys. Rev. 107:337 (1957, 10.1103/PhysRev.107.337); Jacob & Piran, JCAP 01:031 (2008, 10.1088/1475-7516/2008/01/031); Vasileiou et al. (Fermi-LAT), Phys. Rev. D 87:122001 (2013, arXiv:1305.3463); D’Ariano & Perinotti, Phys. Rev. A 90:062106 (2014, 10.1103/PhysRevA.90.062106); Bisio, D’Ariano & Perinotti, Ann. Phys. 368:177 (2016, 10.1016/j.aop.2016.02.009) Eq. 43; Planck 2018 VI; LHAASO Collaboration, Phys. Rev. Lett. 133:071501 (2024, 10.1103/PhysRevLett.133.071501).');
  if (typeof onOpenSource === 'function') {
    const modRow = el('span', 'rg-row');
    for (const [lbl, mod] of [
      ['FiniteRecurrenceVersusShift.lean', 'PhysProof.Physics.Quantum.FiniteRecurrenceVersusShift'],
      ['QuadraticQCALIV.lean', 'PhysProof.Physics.QuantumGravity.QuadraticQCALIV'],
    ]) {
      const b = el('button', 'btn btn-xs rg-link', lbl);
      b.type = 'button';
      b.dataset.leanMod = mod;
      b.addEventListener('click', () => onOpenSource(mod));
      modRow.append(b);
    }
    addFact('Lean modules', modRow);
  }
  factsPanel.append(dl);
  root.append(factsPanel);

  container.textContent = '';
  container.append(root);

  /* ================= RENDERERS (PURE DOM/SVG FROM WASM BUFFERS) ================= */

  function drawTorusSvg() {
    const [W, H] = sizeOf(torusSvg, 640, 290), L = 30, R = 24, T = 18, B = 32;
    const pw = W - L - R, ph = H - T - B;
    const yMax = 4.0;
    const xOf = (n) => L + (n / nMax) * pw;
    const yOf = (d) => T + (1 - Math.min(d, yMax) / yMax) * ph;

    const dist = new Float64Array(w.memory.buffer, w.torus_dist_ptr(), nMax + 1);
    torusSvg.textContent = '';

    for (const yv of [0, 1, 2, 3, 4]) {
      const yy = yOf(yv);
      torusSvg.append(svg('path', { d: `M${L} ${yy.toFixed(1)}H${W - R}`, class: yv === 0 ? 'rg-axis' : 'rg-grid' }));
      torusSvg.append(svg('text', { x: L - 6, y: (yy + 4).toFixed(1), 'text-anchor': 'end', class: 'rg-tick' }, String(yv)));
    }
    for (let t = 0; t <= 4; t++) {
      const nv = Math.round((t / 4) * nMax);
      const xx = xOf(nv);
      torusSvg.append(svg('path', { d: `M${xx.toFixed(1)} ${T}V${H - B}`, class: 'rg-grid' }));
      torusSvg.append(svg('text', { x: xx.toFixed(1), y: H - 10, 'text-anchor': 'middle', class: 'rg-tick' }, `n=${nv}`));
    }

    // Shift flat line D = 2 (n >= 1)
    const yShift = yOf(2.0);
    torusSvg.append(svg('path', { d: `M${xOf(1).toFixed(1)} ${yShift.toFixed(1)}H${(W - R).toFixed(1)}`, class: 'rg-shift-line' }));

    // Tolerance line eps^2
    const eps2 = eps * eps;
    const yEps = yOf(eps2);
    torusSvg.append(svg('path', { d: `M${L} ${yEps.toFixed(1)}H${W - R}`, class: 'rg-eps-line' }));

    // Torus curve
    const parts = [];
    for (let n = 0; n <= nMax; n++) {
      parts.push(`${n === 0 ? 'M' : 'L'}${xOf(n).toFixed(1)} ${yOf(dist[n]).toFixed(1)}`);
    }
    torusSvg.append(svg('path', { d: parts.join(' '), class: 'rg-torus-line' }));

    // Highlight up to 24 return hits
    let drawnHits = 0;
    for (let n = 1; n <= nMax && drawnHits < 24; n++) {
      if (dist[n] < eps2) {
        torusSvg.append(svg('circle', { cx: xOf(n).toFixed(1), cy: yOf(dist[n]).toFixed(1), r: '2.8', class: 'rg-hit-dot' }));
        drawnHits++;
      }
    }

    // Cursor line
    const xc = xOf(cursor);
    torusSvg.append(svg('path', { d: `M${xc.toFixed(1)} ${T}V${H - B}`, class: 'rg-cursor' }));
    torusSvg.append(svg('text', { x: L + 6, y: T + 12, class: 'rg-name' }, 'Squared l² distance D(n)'));
  }

  function drawCircleSvg() {
    const cx = 130, cy = 110, rad = 76;
    const ph = new Float64Array(w.memory.buffer, w.phasors_ptr(), 16);
    circleSvg.textContent = '';
    circleSvg.append(svg('circle', { cx, cy, r: rad, class: 'rg-unit-ring' }));
    circleSvg.append(svg('path', { d: `M${cx - rad - 10} ${cy}H${cx + rad + 10}M${cx} ${cy - rad - 10}V${cy + rad + 10}`, class: 'rg-grid' }));
    circleSvg.append(svg('circle', { cx: cx + rad, cy, r: '4.5', class: 'rg-phasor-start' }));
    circleSvg.append(svg('text', { x: cx + rad + 8, y: cy + 4, class: 'rg-tick' }, 'n=0'));
    for (let j = 0; j < modes; j++) {
      const c = ph[j * 4], s = ph[j * 4 + 1];
      const px = cx + rad * c;
      const py = cy - rad * s;
      circleSvg.append(svg('path', { d: `M${cx} ${cy}L${px.toFixed(1)} ${py.toFixed(1)}`, class: 'rg-phasor-arm' }));
      circleSvg.append(svg('circle', { cx: px.toFixed(1), cy: py.toFixed(1), r: '3.6', class: 'rg-phasor-tip' }));
    }
    circleSvg.append(svg('text', { x: 8, y: 16, class: 'rg-name' }, `Phase torus T^${modes} at n = ${cursor}`));
  }

  function updateTorus() {
    w.eval_torus(modes, preset, eps, nMax, cursor);
    const firstRet = w.torus_stat(0);
    const retCount = Math.round(w.torus_stat(1));
    const minPos = w.torus_stat(2);
    const kPow = w.torus_stat(4);
    const atN = w.torus_stat(5);
    const shiftN = w.torus_stat(6);

    put(torusCells.first, firstRet > 0 ? `n = ${Math.round(firstRet)}` : `> ${nMax}`);
    put(torusCells.count, String(retCount));
    put(torusCells.min, fmtSci(minPos));
    put(torusCells.atN, fmtSci(atN));
    put(torusCells.shiftN, shiftN.toFixed(3));
    put(torusCells.dirichlet, kPow > 1e6 ? fmtSci(kPow) : String(Math.round(kPow)));
    put(torusStatus, firstRet > 0
      ? `Finite T^${modes} returns inside ε² = ${(eps * eps).toFixed(3)} at n = ${Math.round(firstRet)} (${retCount} returns in [1, ${nMax}]); infinite shift stays fixed at D = 2.000.`
      : `Increase window N_max (Dirichlet bound K^${modes} = ${kPow > 1e6 ? fmtSci(kPow) : Math.round(kPow)}); infinite shift stays fixed at D = 2.000 for every n ≥ 1.`);
    drawTorusSvg();
    drawCircleSvg();
  }

  function drawDispSvg() {
    const [W, H] = sizeOf(dispSvg, 560, 290), L = 50, R = 18, T = 20, B = 34;
    const pw = W - L - R, ph = H - T - B;
    const lxMin = -4, lxMax = Math.log10(0.5);
    const lyMin = -9, lyMax = 0;
    const xOf = (k) => L + ((Math.log10(k) - lxMin) / (lxMax - lxMin)) * pw;
    const yOf = (d) => T + (1 - (Math.max(lyMin, Math.min(lyMax, Math.log10(Math.max(d, 1e-12)))) - lyMin) / (lyMax - lyMin)) * ph;

    const buf = new Float64Array(w.memory.buffer, w.disp_curve_ptr(), DISP_POINTS * 4);
    dispSvg.textContent = '';

    for (const ly of [-8, -6, -4, -2, 0]) {
      const yy = yOf(10 ** ly);
      dispSvg.append(svg('path', { d: `M${L} ${yy.toFixed(1)}H${W - R}`, class: ly === 0 ? 'rg-axis' : 'rg-grid' }));
      dispSvg.append(svg('text', { x: L - 6, y: (yy + 4).toFixed(1), 'text-anchor': 'end', class: 'rg-tick' }, `10^${ly}`.replace('-', '−')));
    }
    for (const lx of [-4, -3, -2, -1]) {
      const xx = xOf(10 ** lx);
      dispSvg.append(svg('path', { d: `M${xx.toFixed(1)} ${T}V${H - B}`, class: 'rg-grid' }));
      dispSvg.append(svg('text', { x: xx.toFixed(1), y: H - 10, 'text-anchor': 'middle', class: 'rg-tick' }, `10^${lx}`.replace('-', '−')));
    }

    const pWeyl = [], pAsym = [], pEven = [];
    for (let i = 0; i < DISP_POINTS; i++) {
      const k = buf[i * 4];
      const dw = buf[i * 4 + 1];
      const de = buf[i * 4 + 2];
      const da = buf[i * 4 + 3];
      const cmd = i === 0 ? 'M' : 'L';
      pWeyl.push(`${cmd}${xOf(k).toFixed(1)} ${yOf(dw).toFixed(1)}`);
      pAsym.push(`${cmd}${xOf(k).toFixed(1)} ${yOf(da).toFixed(1)}`);
      pEven.push(`${cmd}${xOf(k).toFixed(1)} ${yOf(de).toFixed(1)}`);
    }
    dispSvg.append(svg('path', { d: pAsym.join(' '), class: 'rg-weyl-asym' }));
    dispSvg.append(svg('path', { d: pWeyl.join(' '), class: 'rg-weyl-line' }));
    dispSvg.append(svg('path', { d: pEven.join(' '), class: 'rg-even-line' }));
    dispSvg.append(svg('text', { x: L + 8, y: T + 14, class: 'rg-name' }, W < 540 ? '1 − v_g(k) vs k = E/E_Pl, along [1,1,1]' : 'Exact [1,1,1] group-velocity slow-down 1 − v_g(k) vs k = E/E_Pl'));
  }

  function drawLagSvg() {
    const [W, H] = sizeOf(lagSvg, 520, 290);
    // On a phone each label stands above its bar instead of beside it.
    const above = W < 480;
    const L = above ? 12 : 148, R = 112, T = above ? 6 : 18, B = 28;
    const pw = W - L - R, ph = H - T - B;
    const xOf = (sec) => {
      const lv = Math.max(minLog, Math.min(maxLog, Math.log10(Math.max(sec, 1e-25))));
      return L + ((lv - minLog) / (maxLog - minLog)) * pw;
    };

    const bars = [
      ['Photon pair [1,1,1]', w.liv_stat(2), 'rg-bar-fail'],
      ['LHAASO n=1 ceiling', w.liv_stat(3), 'rg-bar-limit'],
      ['Fermi-LAT 2013 n=2', w.liv_stat(6), 'rg-bar-ref'],
      ['LHAASO n=2 ceiling', w.liv_stat(5), 'rg-bar-limit'],
      ['Custom n=2 (slider)', w.liv_stat(14), 'rg-bar-ref'],
      ['Comparison [1,1,1]', w.liv_stat(4), 'rg-bar-pass'],
    ];
    const minLog = -20, maxLog = Math.max(4, ...bars.map(([, sec]) => Math.log10(sec)).filter(Number.isFinite));

    lagSvg.textContent = '';
    for (const lv of above ? [-18, -9, 0] : [-18, -12, -6, 0]) {
      const xx = xOf(10 ** lv);
      lagSvg.append(svg('path', { d: `M${xx.toFixed(1)} ${T}V${H - B}`, class: 'rg-grid' }));
      lagSvg.append(svg('text', { x: xx.toFixed(1), y: H - 8, 'text-anchor': 'middle', class: 'rg-tick' }, `10^${lv}s`.replace('-', '−')));
    }
    const rowH = ph / bars.length;
    bars.forEach(([label, val, cls], idx) => {
      const y = T + idx * rowH + (above ? 17 : 4);
      const h = Math.max(10, rowH - (above ? 22 : 9));
      const x1 = xOf(val);
      lagSvg.append(svg('text', above ? { x: L, y: (y - 5).toFixed(1), class: 'rg-tick' } : { x: L - 8, y: (y + h / 2 + 4).toFixed(1), 'text-anchor': 'end', class: 'rg-tick' }, label));
      lagSvg.append(svg('rect', { x: L, y: y.toFixed(1), width: Math.max(2, x1 - L).toFixed(1), height: h.toFixed(1), class: cls }));
      lagSvg.append(svg('text', { x: (x1 + 5).toFixed(1), y: (y + h / 2 + 4).toFixed(1), class: 'rg-tick' }, `${fmtSci(val)} s`));
    });
  }

  function updateLiv() {
    w.eval_liv(energyTev, redshiftZ, scaleMult);
    const k1 = w.liv_stat(0);
    const k2 = w.liv_stat(1);
    const lagWeyl = w.liv_stat(2);
    const lagLh1 = w.liv_stat(3);
    const lagEven = w.liv_stat(4);
    const lagLh2 = w.liv_stat(5);
    const rWeyl = w.liv_stat(7);
    const rEven = w.liv_stat(8);
    const rFermi = w.liv_stat(9);

    put(livCells.k12, `${k1.toFixed(4)}, ${k2.toFixed(4)}`);
    put(livCells.weyl, `${fmtSci(lagWeyl)} s`);
    put(livCells.lh1, `${fmtSci(lagLh1)} s`);
    put(livCells.rWeyl, `${fmtRatio(rWeyl)} (exceeds)`);
    livCells.rWeyl.className = 'is-fail';
    put(livCells.even, `${fmtSci(lagEven)} s`);
    put(livCells.lh2, `${fmtSci(lagLh2)} s`);
    put(livCells.rEven, `${fmtRatio(rEven)} below`);
    livCells.rEven.className = 'is-pass';
    put(livCells.rFermi, `${fmtRatio(rFermi)} tighter`);

    put(livStatus, `Along [1,1,1] at E = ${energyTev.toFixed(1)} TeV, z = ${redshiftZ.toFixed(3)} (assuming grid scale = E_Pl): composite-photon pair linear lag exceeds LHAASO by ${fmtRatio(rWeyl)} (~73% of sky directions pass and the term vanishes on coordinate planes, so this does not exclude a 3D lattice); comparison cos³q quadratic lag sits ${fmtRatio(rEven)} below LHAASO.`);
    drawLagSvg();
  }

  torusSvg.addEventListener('keydown', (event) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!by || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    cursor = Math.max(0, Math.min(nMax, cursor + by));
    sCursor.input.value = String(cursor);
    put(sCursor.valEl, String(cursor));
    updateTorus();
  });

  updateTorus();
  drawDispSvg();
  updateLiv();
  // The observer reports each chart once at the start, and then whenever its size changes.
  const draw = new Map([[torusSvg, drawTorusSvg], [dispSvg, drawDispSvg], [lagSvg, drawLagSvg]]);
  const waiting = new Set();
  let fitting = 0;
  function fit() {
    for (const chart of waiting) draw.get(chart)();
    waiting.clear();
  }
  // In the next frame: a new size inside the callback is reported as an error.
  const resized = new ResizeObserver((entries) => {
    for (const { target } of entries) waiting.add(target);
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fit);
  });
  for (const chart of draw.keys()) resized.observe(chart);

  return {
    setPaused(value) {
      paused = Boolean(value);
      if (!paused) {
        updateTorus();
        updateLiv();
      }
    },
  };
}
