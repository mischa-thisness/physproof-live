// #lab/bits: a horizon that takes in whole bits only, read as an echo, against GW250114 and an estimate for LISA.
// The closed formulas are evaluated here; the LISA numbers come from scripts/whole_bit_inspirals.py.

const VERSION = new URL(import.meta.url).search;
const REPO = 'https://github.com/mischa-thisness/physproof-live/blob/main/';
const FIRST_LAW = 'PhysProof.Physics.Gravity.SchwarzschildPPN';
const SUN_SECONDS = 4.925490947e-6;
const BIT_STEP = 4 * Math.log(2);
const ALL = 24; // slider position that stands for every echo

/** The event and its limit, arXiv:2610.12429: 90% credible, delays of 12 to 300 ms; `looser` belongs to the other prior. */
export const EVENT = Object.freeze({ spin: 0.6725, mass: 67.9, limit: 0.059, looser: 0.073, delays: [12, 300] });
/** Spin, signal-to-noise ratio of the difference for the published line width, and for lines 5.63 times wider. */
export const LISA = Object.freeze([[0, 57.8, 22.8], [0.3, 67.7, 21.1], [0.5, 145, 34.3], [0.7, 223, 16.6], [0.9, 46.6, 0.0017]]);
const LISA_NEEDS = 5;
/** 68% forecast for |R|² at spin 0.9, arXiv:2602.11039. */
const FORECAST = { spin: 0.9, reflectivity: Math.sqrt(1e-3) };

export const STEPS = Object.freeze([
  ['4 ln 2', BIT_STEP, 'one bit per step', 'S = N ln 2: every step doubles the number of states. This is the hypothesis of the page.', 'One more yes-or-no answer fits into the hole with every step.'],
  ['4 ln 3', 4 * Math.log(3), 'three states per step', 'S = N ln 3.', 'Each step stores one answer out of three.'],
  ['8 ln 2', 2 * BIT_STEP, 'two bits per step', 'Steps of two bits.', 'The hole takes in two bits at a time.'],
  ['4π', 4 * Math.PI, 'other step size', 'S = Nπ: not a whole number of states.', 'A step size without a simple count of states.'],
  ['8π', 8 * Math.PI, 'other step size', 'S = 2πN: not a whole number of states. For GW250114 the echo would come after 9.9 ms, before the searched range starts.', 'With steps this large the echo would come too early for the search.'],
]);

/** Everything about one horizon, in units of its mass (G = c = 1). `step` is the area step in Planck areas, `widening` a factor on the published width. */
export function horizon(spin, step = BIT_STEP, widening = 1) {
  const root = Math.sqrt(1 - spin * spin);
  const gravity = root / (2 * (1 + root));
  const spacing = (gravity * step) / (8 * Math.PI);
  const width = widening * 1.005 * Math.exp(-6.42 + 1.8 * spin ** 2 + 1.9 * spin ** 12 - 0.1 * spin ** 14);
  return { rotation: spin / (2 * (1 + root)), spacing, width, echo: Math.exp((-Math.PI * width) / spacing), delay: (2 * Math.PI) / spacing };
}
/** Absorption over the classical value, `offset` line spacings away from a line. With a number of echoes: only the sum up to that echo. */
export function absorption(echo, offset, echoes = Infinity) {
  const angle = 2 * Math.PI * offset;
  if (echoes === Infinity) return (1 - echo * echo) / (1 + echo * echo - 2 * echo * Math.cos(angle));
  let sum = 1;
  for (let k = 1; k <= echoes; k++) sum += 2 * echo ** k * Math.cos(k * angle);
  return sum;
}
/** Factor on the line width that brings the first echo down to a limit. */
export const wideningFor = (limit, echo) => Math.log(limit) / Math.log(echo);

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
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
function addStylesheet() {
  if (document.getElementById('lab-bits-css-link')) return;
  const link = el('link');
  link.id = 'lab-bits-css-link';
  link.rel = 'stylesheet';
  link.href = `/lab_bits.css${VERSION}`;
  document.head.append(link);
}

const digits = (value, count = 3) => Number(value.toPrecision(count)).toString().replace('-', '−');
const percent = (value) => (value < 0.001 ? '< 0.1%' : `${(100 * value).toFixed(value < 0.0995 ? 1 : 0)}%`);
function scaled(value, units) {
  const [size, name] = units.find(([limit]) => value >= limit) ?? units.at(-1);
  return `${digits(value / size)} ${name}`;
}
const TIME = [[86400, 'd'], [3600, 'h'], [60, 'min'], [1, 's'], [1e-3, 'ms']];
const FREQUENCY = [[1, 'Hz'], [1e-3, 'mHz'], [1e-6, 'µHz']];
const massText = (mass) => {
  if (mass < 1000) return `${digits(mass)} M☉`;
  const power = Math.floor(Math.log10(mass) + 1e-9);
  const front = digits(mass / 10 ** power, 2);
  return `${front === '1' ? '' : `${front} × `}10${[...String(power)].map((d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]).join('')} M☉`;
};
const line = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** One drawing that follows the width of its box. `draw` returns the nodes. */
function chart(id, className, label, draw) {
  const picture = svg('svg', { id, class: `wb-chart ${className}`, role: 'img', 'aria-label': label });
  const refresh = () => {
    const [width, height] = [picture.clientWidth, picture.clientHeight];
    if (!width || !height) return;
    picture.setAttribute('viewBox', `0 0 ${width} ${height}`);
    picture.replaceChildren(...draw(width, height));
  };
  return { picture, refresh };
}
/** A drawn line with a wide invisible one on top, so that it is easy to point at. */
function marked(className, d, ...texts) {
  const group = svg('g');
  group.append(svg('path', { class: className, d }), svg('path', { class: 'wb-hit', d }));
  return tip(group, ...texts);
}
const label = (x, y, text, anchor = 'start', className = 'wb-tick') => svg('text', { x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': anchor, class: className }, text);
/** The name of a line above the drawing, where nothing crosses it, after a short piece of that line. Same rollover as the line. */
function key(right, name, lineClass, textClass, ...texts) {
  const group = svg('g');
  const start = right - 7.4 * name.length;
  group.append(svg('path', { class: lineClass, d: `M${(start - 24).toFixed(1)} 8h18` }), label(start, 12, name, 'start', textClass));
  return tip(group, ...texts);
}

export async function mountLabPanel(container, { onOpenSource } = {}) {
  addStylesheet();
  const state = { spin: EVENT.spin, mass: EVENT.mass, widening: 1, step: 0, echoes: ALL };
  const isEvent = () => state.spin === EVENT.spin && state.mass === EVENT.mass;
  const now = () => horizon(state.spin, STEPS[state.step][1], state.widening);
  const seconds = () => state.mass * SUN_SECONDS;

  const panel = (title) => {
    const section = el('section', 'pn');
    section.append(el('h3', 'wb-title', title));
    return section;
  };

  /* What kind of result this is */

  const kind = el('ul', 'wb-kind');
  kind.id = 'wb-kind';
  for (const [name, text] of [
    ['OLD IDEA', 'Bekenstein 1974, Mukhanov 1986; not ours'],
    ['OWN CALCULATION', 'echo strength and delay; nobody outside the project has checked it, no Lean proof covers it'],
    ['IN TROUBLE', 'one black hole, limit from a preprint without peer review'],
    ['OPEN', 'the idea isn’t refuted: a freshly merged black hole may wash the echo out'],
  ]) {
    const item = el('li');
    item.append(el('b', '', name), ` ${text}`);
    kind.append(item);
  }

  /* Lines and echoes */

  const main = panel('ABSORPTION LINES OF THE HORIZON = SUM OF ITS ECHOES');
  const formula = tip(
    el('p', 'fx-t wb-formula', 'S = A/4 = N ln 2  ⇒  ω = mΩ_H + nΔ,  Δ = T ln 2 = κα/8π,  α = 4 ln 2\nP/P_GR = (1 − r²)/(1 + r² − 2r cos 2πδ) = 1 + 2 Σₖ rᵏ cos 2πkδ,  r = e^(−πΓ/Δ),  t = 2π/Δ,  δ = (ω − mΩ_H)/Δ'),
    'From whole bits to an echo', 'DERIVATION',
    'G = c = ħ = k_B = 1. The first law dM = T dS + Ω_H dJ turns entropy steps into lines. Lorentzian lines of equal spacing Δ and full width Γ, with the average absorption tied to the classical value, sum to the first expression. It is the Poisson kernel, so its Fourier coefficients rᵏ are echoes of a horizon that reflects the fraction r of the amplitude after the time t, if the barrier outside reflects fully.',
    'If a black hole stores a whole number of yes-or-no answers, it can only swallow certain amounts of energy. A wave that doesn’t match is partly thrown back, again and again. That is an echo.'
  );

  const comb = chart('wb-comb', 'wb-tall', 'Absorption of the horizon over the classical value, against frequency in line spacings', (W, H) => {
    const { echo, spacing } = now();
    const echoes = state.echoes === ALL ? Infinity : state.echoes;
    const [left, right, top, bottom] = [40, W - 10, 24, H - 38];
    const span = 2.5;
    const count = Math.max(300, Math.round(right - left));
    const values = Array.from({ length: count + 1 }, (_, i) => absorption(echo, -span + (2 * span * i) / count, echoes));
    const high = Math.max(2, 1.12 * absorption(echo, 0));
    const low = Math.min(0, 1.1 * Math.min(...values));
    const x = (offset) => left + ((offset + span) / (2 * span)) * (right - left);
    const y = (value) => bottom - ((value - low) / (high - low)) * (bottom - top);
    const nodes = [];
    const unit = [0.5, 1, 2, 5, 10, 20].find((u) => (high - low) / u <= 6) ?? 50;
    for (let v = Math.ceil(low / unit) * unit; v <= high; v += unit) {
      nodes.push(svg('path', { class: 'wb-grid', d: `M${left} ${y(v).toFixed(1)}H${right}` }), label(left - 6, y(v) + 4, digits(v), 'end'));
    }
    const hertz = spacing / (2 * Math.PI) / seconds();
    for (let n = -2; n <= 2; n++) {
      nodes.push(label(x(n), bottom + 15, `n = ${digits(n)}`, 'middle'));
      nodes.push(tip(svg('rect', { class: 'wb-area', x: x(n) - 18, y: bottom + 2, width: 36, height: 16 }), `Line n = ${digits(n)}`, 'FREQUENCY', `ω = mΩ_H ${n < 0 ? '−' : '+'} ${Math.abs(n)}Δ. For this black hole, neighbouring lines lie ${scaled(hertz, FREQUENCY)} apart in ω/2π.`, n ? 'A wave at this frequency carries just the right energy for whole steps.' : 'The reference frequency: a wave here turns exactly with the horizon.'));
    }
    nodes.push(label(0, 12, 'P / P_GR'), label(right, H - 4, `δ, one unit = ${scaled(hertz, FREQUENCY)}`, 'end'));
    nodes.push(marked('wb-classical', `M${left} ${y(1).toFixed(1)}H${right}`, 'General relativity', 'REFERENCE', 'P = P_GR at every frequency. Reached for Γ ≫ Δ, r → 0.', 'An ordinary black hole swallows waves of every frequency without steps.'));
    nodes.push(marked('wb-now', line(values.map((v, i) => [x(-span + (2 * span * i) / count), y(v)])), echoes === Infinity ? 'Absorption with whole bits' : `Sum up to echo ${echoes}`, 'CALCULATED HERE', echoes === Infinity ? `Closed form. Peak (1 + r)/(1 − r) = ${digits((1 + echo) / (1 - echo))}, valley (1 − r)/(1 + r) = ${digits((1 - echo) / (1 + echo))}, average 1.` : `1 + 2 Σ rᵏ cos 2πkδ for k ≤ ${echoes}. Only the full sum is an absorption; a partial one can be negative.`, 'The horizon swallows more on a line and less between two lines. Add the echoes one by one and see how they build the lines.'));
    return nodes;
  });

  const train = chart('wb-train', 'wb-short', 'Strength of the echoes at the horizon against time', (W, H) => {
    const { echo, delay } = now();
    const time = delay * seconds();
    const [left, right, top, bottom] = [40, W - 10, 24, H - 38];
    const shown = 6;
    const x = (k) => left + 8 + (k / shown) * (right - left - 30);
    const y = (value) => bottom - value * (bottom - top);
    const nodes = [];
    for (const v of [0, 0.5, 1]) nodes.push(svg('path', { class: 'wb-grid', d: `M${left} ${y(v).toFixed(1)}H${right}` }), label(left - 6, y(v) + 4, `${100 * v}%`, 'end'));
    for (let k = 0; k <= shown; k++) {
      const strength = echo ** k;
      const counted = k <= state.echoes;
      const stem = svg('g', { class: counted ? 'wb-stem' : 'wb-stem is-off' });
      stem.append(
        svg('path', { d: `M${x(k).toFixed(1)} ${bottom}V${y(strength).toFixed(1)}` }),
        svg('circle', { cx: x(k).toFixed(1), cy: y(strength).toFixed(1), r: 3.5 }),
        svg('rect', { class: 'wb-area', x: (x(k) - 12).toFixed(1), y: top, width: 24, height: bottom - top })
      );
      nodes.push(k
        ? tip(stem, `Echo ${k}`, counted ? 'IN THE SUM' : 'NOT IN THE SUM', `Amplitude r^${k} = ${percent(strength)} at the horizon after ${scaled(k * time, TIME)}.`, k === 1 ? 'The first wave that comes back. This is the one that was searched for.' : `The wave has been thrown back ${k} times and is weaker each time.`)
        : tip(stem, 'Wave that falls in', 'START', 'Amplitude 1 at the horizon, time 0.', 'The wave that arrives at the horizon first. All echoes are compared with it.'));
      if (k && (k < 3 || strength > 0.12)) {
        const text = percent(strength);
        const fits = x(1) - x(0) > 14 + 7 * text.length;
        nodes.push(fits
          ? label(x(k) + 7, Math.max(top + 4, y(strength) + 1), text, 'start', 'wb-value')
          : label(x(k), Math.min(y(strength), y(EVENT.limit)) - (k % 2 ? 8 : 22), text, 'middle', 'wb-value'));
      }
      nodes.push(label(x(k), bottom + 15, k ? `${k}t` : '0', 'middle'));
    }
    nodes.push(label(0, 12, 'amplitude at the horizon'), label(right, H - 4, `t = ${scaled(time, TIME)}`, 'end'));
    if (isEvent() && time * 1000 >= EVENT.delays[0] && time * 1000 <= EVENT.delays[1]) {
      const d = `M${(x(1) - 26).toFixed(1)} ${y(EVENT.limit).toFixed(1)}H${(x(1) + 26).toFixed(1)}`;
      const texts = ['Limit from GW250114', 'MEASURED', `|R| < ${EVENT.limit} at 90% for delays of ${EVENT.delays.join(' to ')} ms, ${EVENT.looser} with another prior: arXiv:2610.12429, a preprint.`, 'The first echo should end below this bar. For whole bits with the published line width it does not.'];
      nodes.push(marked('wb-limit', d, ...texts), key(right, 'limit 5.9%', 'wb-limit', 'wb-limit-name', ...texts));
    }
    return nodes;
  });

  /* Controls */

  const sliders = [];
  const slider = (id, name, range, read, write, show, texts) => {
    const row = tip(el('label', 'wb-slider'), ...texts);
    const head = el('span', 'wb-slider-head');
    const value = el('span', 'wb-slider-value');
    head.append(el('span', '', name), value);
    const input = el('input');
    input.type = 'range';
    input.id = id;
    Object.assign(input, range);
    input.addEventListener('input', () => {
      write(Number(input.value));
      refresh();
    });
    row.append(head, input);
    sliders.push(() => {
      input.value = read();
      put(value, show());
    });
    return row;
  };
  const massOf = (position) => (Math.abs(position - Math.log10(EVENT.mass)) < 0.026 ? EVENT.mass : Number((10 ** position).toPrecision(2)));
  const controls = el('div', 'wb-side');
  const presets = el('div', 'wb-row');
  const preset = (id, name, spin, mass, ...texts) => tip(button(id, name, () => {
    Object.assign(state, { spin, mass, widening: 1, step: 0, echoes: ALL });
    refresh();
  }), ...texts);
  presets.append(
    preset('wb-event', 'GW250114', EVENT.spin, EVENT.mass, 'GW250114', 'MEASURED BLACK HOLE', `Remnant with spin ${EVENT.spin} and detector-frame mass ${EVENT.mass} M☉, the values of the echo search. Resets the other controls.`, 'A very loud merger, heard on 14 January 2025. The strongest test of this idea so far on this page.'),
    preset('wb-lisa', 'LISA, 10⁶ M☉', 0.7, 1e6, 'A target for LISA', 'EXAMPLE', 'Spin 0.7, 10⁶ M☉. Resets the other controls.', 'A heavy, quiet black hole in the centre of a galaxy. A space detector could follow a small object that spirals into it.'),
    preset('wb-still', 'NO SPIN', 0, EVENT.mass, 'Black hole without spin', 'EXAMPLE', `a = 0, ${EVENT.mass} M☉. The only case whose first law is proved in PhysProof.`, 'The simplest black hole. Its lines are the sharpest and its echo is the strongest.')
  );
  const stepRow = el('div', 'wb-row');
  stepRow.id = 'wb-steps';
  const stepButtons = STEPS.map(([name, , tag, technical, plain], index) => {
    const node = button(`wb-step-${index}`, name, () => {
      state.step = index;
      refresh();
    });
    stepRow.append(tip(node, `Area step α = ${name}`, tag.toUpperCase(), `${technical} Same line width as for 4 ln 2, which is an assumption.`, plain));
    return node;
  });
  const stepLabel = tip(el('span', 'wb-row-name', 'α'), 'Area step α', 'HYPOTHESIS', 'Area step in Planck areas: Δ = κα/8π, so r = exp(−8π²Γ/κα).', 'How much the surface of the black hole grows with each step.');
  stepRow.prepend(stepLabel);
  controls.append(
    presets,
    slider('wb-spin', 'Spin a', { min: 0, max: 0.9, step: 0.0025 }, () => state.spin, (v) => (state.spin = v), () => digits(state.spin, 4), ['Spin a', 'BLACK HOLE', 'a = J/M² from 0 to 0.9. Faster spin: lower κ, closer lines, wider lines, weaker echo.', 'How fast the black hole turns. 1 would be the limit.']),
    slider('wb-mass', 'Mass M', { min: 1, max: 7, step: 0.05 }, () => Math.log10(state.mass), (v) => (state.mass = massOf(v)), () => massText(state.mass), ['Mass M', 'BLACK HOLE', 'Detector-frame mass. It sets the scale of time and frequency only; r does not depend on it.', 'A heavier black hole echoes later, but not weaker.']),
    slider('wb-width', 'Line width Γ / published', { min: 1, max: 8, step: 0.01 }, () => state.widening, (v) => (state.widening = v), () => `× ${state.widening.toFixed(2)}`, ['Line width', 'WEAKEST POINT', 'MΓ = 1.005 exp(−6.42 + 1.8a² + 1.9a¹² − 0.1a¹⁴), arXiv:2105.11140, times this factor. It assumes that the average emission is Hawking’s.', 'How blurred the steps are. Nobody has measured it. If the steps are blurred enough, the echo disappears.']),
    stepRow,
    slider('wb-echoes', 'Echoes in the sum', { min: 0, max: ALL, step: 1 }, () => state.echoes, (v) => (state.echoes = v), () => (state.echoes === ALL ? 'all' : String(state.echoes)), ['Echoes in the sum', 'FOURIER SERIES', 'k ≤ this number. 0 gives general relativity, all gives the closed form.', 'Start at zero and add echoes. The steps of the horizon appear by themselves.'])
  );

  const table = el('table', 't-t wb-numbers');
  table.id = 'wb-numbers';
  const body = el('tbody');
  const cells = {};
  for (const [key, name, ...texts] of [
    ['spacing', 'Δ/2π', 'Line spacing', 'CALCULATED HERE', 'κα/16π², converted with the mass.', 'Distance between two lines, as a frequency.'],
    ['ratio', 'Γ/Δ', 'Width over spacing', 'CALCULATED HERE', 'Below about 1 the lines stand apart.', 'How far the lines run into each other. Small means sharp steps.'],
    ['echo', 'r, first echo', 'First echo', 'CALCULATED HERE', 'e^(−πΓ/Δ), amplitude at the horizon. The energy is its square.', 'How much of the wave comes back the first time.'],
    ['delay', 't, delay', 'Delay of the echo', 'CALCULATED HERE', '2π/Δ. Does not depend on the line width.', 'How long after the first wave the echo leaves the horizon.'],
    ['needed', 'Γ needed for r = 5.9%', 'Width that would hide the echo', 'CALCULATED HERE', `Factor on the published width for r = ${EVENT.limit}. The limit was measured at GW250114 only.`, 'The lines would have to be this many times more blurred for the echo to drop to the limit.'],
  ]) {
    const row = el('tr');
    const head = el('th', '', name);
    head.scope = 'row';
    cells[key] = el('td', 'r');
    row.append(head, cells[key]);
    body.append(tip(row, ...texts));
  }
  table.append(body);
  controls.append(table);
  const status = el('p', 'wb-status');
  status.id = 'wb-status';
  status.setAttribute('role', 'status');
  controls.append(status);

  const stage = el('div', 'wb-stage');
  const pictures = el('div', 'wb-stack');
  pictures.append(comb.picture, train.picture);
  stage.append(pictures, controls);
  main.append(formula, stage);

  /* Prediction against data */

  const data = panel('FIRST ECHO AGAINST SPIN, WITH THE LIMIT FROM GW250114');
  const against = chart('wb-against', 'wb-tall', 'First echo against spin on a logarithmic axis, with the limit from GW250114 and a forecast for LISA', (W, H) => {
    const step = STEPS[state.step][1];
    const [left, right, top, bottom] = [40, W - 14, 24, H - 38];
    const x = (spin) => left + (spin / 0.92) * (right - left);
    const y = (value) => bottom - ((Math.log10(Math.max(value, 0.01)) + 2) / 2) * (bottom - top);
    const nodes = [];
    for (const v of [0.01, 0.03, 0.1, 0.3, 1]) nodes.push(svg('path', { class: 'wb-grid', d: `M${left} ${y(v).toFixed(1)}H${right}` }), label(left - 6, y(v) + 4, `${100 * v}%`, 'end'));
    for (const a of [0, 0.2, 0.4, 0.6, 0.8]) nodes.push(label(x(a), bottom + 15, String(a), 'middle'));
    nodes.push(label(0, 12, 'r, first echo'), label(right, H - 4, 'spin a', 'end'));
    const curve = (widening) => {
      const points = [];
      for (let i = 0; i <= 180; i++) {
        const { echo } = horizon(i / 200, step, widening);
        if (echo < 0.01) break;
        points.push([x(i / 200), y(echo)]);
      }
      return line(points);
    };
    if (state.widening !== 1) nodes.push(marked('wb-published', curve(1), 'Published line width', 'CALCULATED HERE', 'r(a) for Γ of arXiv:2105.11140.', 'The echo that the idea predicts if its lines are as sharp as published.'));
    nodes.push(marked('wb-now', curve(state.widening), `Whole steps, width × ${state.widening.toFixed(2)}`, 'CALCULATED HERE', 'r = exp(−πΓ/Δ) for the chosen step and width.', 'The echo that the idea predicts at every spin, with your settings.'));
    nodes.push(marked('wb-limit', `M${(x(EVENT.spin) - 16).toFixed(1)} ${y(EVENT.limit).toFixed(1)}h32M${x(EVENT.spin).toFixed(1)} ${y(EVENT.limit).toFixed(1)}v22m-5 -7l5 7l5 -7`, 'Limit from GW250114', 'MEASURED', `|R| < ${EVENT.limit} (90%), arXiv:2610.12429, preprint. One black hole, one spin. ln B = −2.9 against an echo.`, 'The real black hole showed no echo stronger than this.'));
    nodes.push(label(x(EVENT.spin) - 22, y(EVENT.limit) + 4, 'GW250114 < 5.9%', 'end', 'wb-limit-name'));
    nodes.push(marked('wb-forecast', `M${(x(FORECAST.spin) - 6).toFixed(1)} ${(y(FORECAST.reflectivity) - 6).toFixed(1)}h12v12h-12z`, 'Forecast for LISA', 'PUBLISHED FORECAST', '|R|² = 1.00 × 10⁻³ (68%) at a = 0.90 for a reflection equal at all frequencies, arXiv:2602.11039. Not a measurement.', 'The weakest reflection that a planned detector in space could notice.'));
    nodes.push(label(x(FORECAST.spin) + 6, y(FORECAST.reflectivity) + 20, 'LISA forecast', 'end'));
    const { echo } = now();
    if (echo >= 0.01) {
      const dot = svg('circle', { class: 'wb-dot', cx: x(state.spin).toFixed(1), cy: y(echo).toFixed(1), r: 5 });
      nodes.push(tip(dot, 'Your black hole', 'SELECTED', `a = ${digits(state.spin, 4)}, r = ${percent(echo)}.`, 'The settings from above.'));
    }
    return nodes;
  });
  const verdict = el('p', 'wb-verdict', 'GW250114: predicted r = 60% after 90 ms, measured r < 5.9% (90%) for 12 to 300 ms. The prediction is 10 times too large; with the other prior, 8 times. Lines 5.2 to 5.6 times wider than published would hide it.');
  verdict.id = 'wb-verdict';

  const results = el('table', 't-t wb-results');
  results.id = 'wb-results';
  const headRow = el('tr');
  for (const [i, text] of ['Area step α at GW250114', 'r', 'delay', 'searched'].entries()) {
    const cell = el('th', i ? 'r' : '', text);
    cell.scope = 'col';
    headRow.append(cell);
  }
  const resultHead = el('thead');
  resultHead.append(headRow);
  const resultBody = el('tbody');
  for (const [name, step, , technical, plain] of STEPS) {
    const { echo, delay } = horizon(EVENT.spin, step);
    const milliseconds = delay * EVENT.mass * SUN_SECONDS * 1000;
    const row = el('tr');
    const head = el('th', '', name);
    head.scope = 'row';
    row.append(head);
    for (const [column, text] of [['r', percent(echo)], ['delay', `${milliseconds.toFixed(1)} ms`], ['searched', milliseconds >= EVENT.delays[0] && milliseconds <= EVENT.delays[1] ? 'yes' : 'no']]) {
      const cell = el('td', 'r', text);
      cell.dataset.label = column;
      row.append(cell);
    }
    resultBody.append(tip(row, `Steps of ${name}`, 'CALCULATED HERE', technical, plain));
  }
  results.append(resultHead, resultBody);

  const dataText = el('div', 'wb-stack');
  dataText.append(verdict, results);
  const dataStage = el('div', 'wb-pair');
  dataStage.append(against.picture, dataText);
  data.append(dataStage);

  /* LISA */

  const future = panel('LISA: 10 M☉ INTO 10⁶ M☉, LAST TWO YEARS, SNR 50, AFTER REFIT');
  const estimate = chart('wb-estimate', 'wb-mid', 'Signal-to-noise ratio of the difference to general relativity for five spins and two line widths', (W, H) => {
    const [left, right, top, bottom] = [40, W - 14, 24, H - 38];
    const x = (spin) => left + 20 + (spin / 0.9) * (right - left - 40);
    const y = (value) => bottom - ((Math.log10(Math.max(value, 1)) - 0) / 2.7) * (bottom - top);
    const nodes = [];
    for (const v of [1, 10, 100]) nodes.push(svg('path', { class: 'wb-grid', d: `M${left} ${y(v).toFixed(1)}H${right}` }), label(left - 6, y(v) + 4, String(v), 'end'));
    nodes.push(label(0, 12, 'SNR of the difference'), label(right, H - 4, 'spin a', 'end'));
    const texts = ['Threshold', 'FIXED BEFOREHAND', `SNR ≥ ${LISA_NEEDS} and a phase difference of at least 1 rad, written down before any inspiral was computed.`, 'Above this line, the difference would stand out clearly.'];
    nodes.push(marked('wb-threshold', `M${left} ${y(LISA_NEEDS).toFixed(1)}H${right}`, ...texts), key(right, `threshold ${LISA_NEEDS}`, 'wb-threshold', 'wb-tick', ...texts));
    for (const [spin, sharp, wide] of LISA) {
      nodes.push(label(x(spin), bottom + 15, String(spin), 'middle'));
      for (const [value, className, shift, name] of [[sharp, 'wb-dot', -7, 'published width'], [wide, 'wb-dot is-wide', 7, 'width × 5.63']]) {
        const group = svg('g');
        group.append(svg('path', { class: `wb-bar ${className}`, d: `M${(x(spin) + shift).toFixed(1)} ${bottom}V${y(value).toFixed(1)}` }), svg('circle', { class: className, cx: (x(spin) + shift).toFixed(1), cy: y(value).toFixed(1), r: 4 }), svg('rect', { class: 'wb-area', x: (x(spin) + shift - 7).toFixed(1), y: top, width: 14, height: bottom - top }));
        nodes.push(tip(group, `Spin ${spin}, ${name}`, 'OWN ESTIMATE', `SNR ${value} for the difference that is left after mass, mass ratio, spin, start radius and phase are fitted again.${value < 1 ? ' Below the axis.' : ''}`, value >= LISA_NEEDS ? 'LISA could tell this from an ordinary black hole.' : 'LISA could not tell this from an ordinary black hole.'));
      }
    }
    return nodes;
  });
  const futureTable = el('table', 't-t wb-results');
  futureTable.id = 'wb-lisa-table';
  const futureHead = el('thead');
  const futureHeadRow = el('tr');
  for (const [text, className] of [['Spin a', ''], ['Γ published', 'r is-sharp'], ['Γ × 5.63', 'r is-wide']]) {
    const cell = el('th', className, text);
    cell.scope = 'col';
    futureHeadRow.append(cell);
  }
  futureHead.append(futureHeadRow);
  const futureBody = el('tbody');
  for (const [spin, sharp, wide] of LISA) {
    const row = el('tr');
    const head = el('th', '', String(spin));
    head.scope = 'row';
    row.append(head);
    for (const [column, value] of [['Γ published', sharp], ['Γ × 5.63', wide]]) {
      const cell = el('td', value >= LISA_NEEDS ? 'r' : 'r is-below', String(value));
      cell.dataset.label = column;
      row.append(cell);
    }
    futureBody.append(tip(row, `Spin ${spin}`, 'OWN ESTIMATE', 'SNR of the difference: 50 times the rms phase that is left after the refit. Teukolsky fluxes, l = 2 to 6, circular equatorial orbit.', 'How clearly LISA could tell a horizon with whole bits from an ordinary one. 5 is the threshold.'));
  }
  futureTable.append(futureHead, futureBody);
  const futureText = el('div', 'wb-stack');
  futureText.append(
    futureTable,
    el('p', 'wb-note', 'Quiet black holes, so no merger that could wash the lines out. Launch planned for 2035. Lines wide enough to hide the echo of GW250114 would still be seen up to spin 0.7, not at 0.9.'),
    el('p', 'wb-note', 'Checks: very wide lines give general relativity, passed. Slow passage through each line, passed. Constant reflection at spin 0.9, failed: the estimate is 22 times less sensitive than arXiv:2602.11039, allowed was 10. It errs on the cautious side; the reason is not known.')
  );
  const futureStage = el('div', 'wb-pair');
  futureStage.append(estimate.picture, futureText);
  future.append(futureStage);

  /* Text */

  const facts = (title, rows) => {
    const section = panel(title);
    const list = el('dl', 'wb-facts');
    for (const [name, text] of rows) {
      const entry = el('dd');
      entry.append(...[text].flat());
      list.append(el('dt', '', name), entry);
    }
    section.append(list);
    return section;
  };
  const link = (name, href) => {
    const node = el('a', 'wb-link', `${name} ↗`);
    node.href = href;
    node.target = '_blank';
    node.rel = 'noopener';
    return node;
  };
  const doi = (id) => link('doi', `https://doi.org/${id}`);
  const arxiv = (id) => link(`arXiv:${id}`, `https://arxiv.org/abs/${id}`);

  const objections = facts('STRONGEST OBJECTIONS', [
    ['Fresh horizon', ['Lines may be washed out for about 100 damping times after a merger (Coates, Völkel, Kokkotas 2022, ', doi('10.1088/1361-6382/ac4618'), '). Then GW250114 says nothing about whole bits.']],
    ['Line width', ['Assumed, not measured. The same authors argued in 2019 that the lines can overlap (', doi('10.1103/PhysRevLett.123.171104'), ').']],
    ['Uneven steps', 'Lines at random places give no clear echo. In our estimate LISA would still see them: SNR 86, 253 and 227 at spins 0.3, 0.5 and 0.7.'],
    ['The limit', ['Preprint without peer review. How the wave right after the merger should be modelled is disputed (Kankani, McWilliams 2026, ', doi('10.1103/hnwk-v3m1'), ').']],
    ['The hypothesis', 'S = N ln 2 is assumed. Nothing in PhysProof implies it.'],
  ]);
  const lean = button('wb-lean', 'FIRST LAW, NO SPIN, IN LEAN', () => onOpenSource?.(FIRST_LAW));
  lean.dataset.leanMod = FIRST_LAW;
  const scope = facts('WHAT IS WHOSE, AND WHAT IS CHECKED', [
    ['Not ours', 'Whole steps of the area, the line widths, echoes from quantized horizons, and their use for LISA.'],
    ['Ours', 'The closed form with the average tied to the classical value, its reading as an echo of strength e^(−πΓ/Δ), the comparison with GW250114, and the LISA estimate. Others may have made the same comparison; our search for it was not exhaustive.'],
    ['Order', 'The LISA rule was fixed before the inspirals were computed. The comparison with GW250114 was added afterwards.'],
    ['Lean', 'Proved is only T·dS/dM = 1 for a black hole without spin (first_law_entropy). With spin the first law is taken from the literature. No theorem covers the lines, the echo or the data.'],
    ['Code', [link('LISA estimate', `${REPO}scripts/whole_bit_inspirals.py`), ' and ', link('this page', `${REPO}public/lab_bits.js`), '; floating-point arithmetic.']],
  ]);
  const leanRow = el('div', 'wb-row');
  leanRow.append(lean);
  scope.append(leanRow);
  const sources = facts('SOURCES', [
    ['Idea', ['J. D. Bekenstein, Lett. Nuovo Cimento 11, 467 (1974): ', doi('10.1007/BF02762768'), '; V. F. Mukhanov, JETP Lett. 44, 63 (1986); Bekenstein, Mukhanov, Phys. Lett. B 360, 7 (1995): ', doi('10.1016/0370-2693(95)01148-J')]],
    ['Echoes', ['Cardoso, Foit, Kleban 2019: ', arxiv('1902.10164')]],
    ['Line widths', [arxiv('2105.11140')]],
    ['Inspirals', ['Agullo et al. 2021: ', doi('10.1103/PhysRevLett.126.041302'), '; Datta, Phukon 2021: ', doi('10.1103/PhysRevD.104.124062')]],
    ['Limit', ['Prasad, Sarkar, Sarkar 2026, preprint: ', arxiv('2610.12429')]],
    ['LISA forecast', [arxiv('2602.11039')]],
  ]);
  const texts = el('div', 'wb-pair');
  const leftTexts = el('div', 'wb-stack wb-wide-gap');
  leftTexts.append(objections, sources);
  texts.append(leftTexts, scope);

  const root = el('div', 'wb-root');
  root.append(kind, main, data, future, texts);
  container.replaceChildren(root);

  /* Work */

  let frame = 0;
  let paused = false;
  const charts = [comb, train, against, estimate];
  function draw() {
    for (const set of sliders) set();
    for (const [index, node] of stepButtons.entries()) node.setAttribute('aria-pressed', String(index === state.step));
    const { spacing, width, echo, delay } = now();
    const time = delay * seconds();
    put(cells.spacing, scaled(spacing / (2 * Math.PI) / seconds(), FREQUENCY));
    put(cells.ratio, digits(width / spacing));
    put(cells.echo, `${percent(echo)}, energy ${percent(echo * echo)}`);
    put(cells.delay, scaled(time, TIME));
    put(cells.needed, `× ${wideningFor(EVENT.limit, echo ** (1 / state.widening)).toFixed(2)}`);
    const searched = time * 1000 >= EVENT.delays[0] && time * 1000 <= EVENT.delays[1];
    const verdictNow = echo <= EVENT.limit ? 'r is below the limit of 5.9%: no conflict.' : `r is ${digits(echo / EVENT.limit, 2)} times the limit of 5.9%.`;
    put(status, !isEvent() ? 'No measured limit for this black hole. The one from GW250114 holds for spin 0.67 and 67.9 M☉.' : searched ? `GW250114: ${verdictNow}` : 'GW250114: the delay lies outside the searched 12 to 300 ms, so the limit does not apply.');
    for (const { refresh: redraw } of charts) redraw();
  }
  function refresh() {
    if (frame || paused) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }
  const sizes = new Map();
  const watcher = new ResizeObserver((entries) => {
    let changed = false;
    for (const { target, contentRect } of entries) {
      const size = `${contentRect.width}x${contentRect.height}`;
      if (sizes.get(target) !== size) changed = true;
      sizes.set(target, size);
    }
    if (changed) refresh();
  });
  for (const { picture } of charts) watcher.observe(picture);
  refresh();

  return {
    setPaused(value) {
      paused = Boolean(value);
      cancelAnimationFrame(frame);
      frame = 0;
      if (!paused) refresh();
    },
  };
}
