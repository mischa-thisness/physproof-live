// #lab/chain: from information to Einstein's equation, link by link.
// Every status, theorem and source comes from lab_chain.json; the page computes only how far a signal gets.

const VERSION = new URL(import.meta.url).search;
const { paperAt } = await import(`./papers.js${VERSION}`);
const REPO = 'https://github.com/mischa-thisness/PhysProof/blob/';

const NOT_LANDED = 'compiled and reviewed, not in the library yet';
/** label, technical note, plain words */
const KINDS = {
  proved: ['PROVED', 'Lean proof in the library, no project axiom, no sorry, as stated', 'The computer has checked every step of the argument, and it is part of the library.'],
  compiled: ['COMPILED, NOT IN LIBRARY YET', `Lean proof ${NOT_LANDED}; does not count as proved`, 'The computer has checked the proof and a second Claude session has read it, but it has not been added to the library. Until then it has its own mark.'],
  special: ['SPECIAL CASE', 'Lean proof in the library for a special case or a toy model', 'Proved, but only for a simpler or smaller situation than the step needs.'],
  literature: ['LITERATURE', 'derived in published papers, no Lean proof here', 'Others have shown this on paper. This library has not checked it.'],
  assumed: ['ASSUMED', 'enters as a definition or a hypothesis', 'Put in by hand. Nobody has derived it here.'],
  conjecture: ['CONJECTURE', 'proposed, proved nowhere', 'People believe or hope that it is true.'],
  missing: ['MISSING', 'neither proved nor stated precisely enough to assume', 'A hole in the road. No setting lets the signal pass.'],
};
const ACCEPTABLE = Object.keys(KINDS).filter((kind) => kind !== 'missing');
const label = (kind) => KINDS[kind][0];
const EXPERIMENT = {
  tested: 'TESTED', indirect: 'INDIRECT', against: 'TEST: AGAINST', none: 'NO TEST', math: 'MATHEMATICS',
};
const STEP_MS = 210;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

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
/** Rollover: title, tag, technical line, plain words. */
function tip(node, title, tag, technical, plain) {
  node.dataset.tipTitle = title;
  node.dataset.tipTag = tag;
  node.dataset.tip = `${technical}\x1e${plain}`;
  return node;
}
function button(text, action, className = '') {
  const node = el('button', `btn btn-xs ${className}`.trim(), text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
function addStylesheet() {
  if (document.getElementById('lab-chain-css-link')) return;
  const link = el('link');
  link.id = 'lab-chain-css-link';
  link.rel = 'stylesheet';
  link.href = `/lab_chain.css${VERSION}`;
  document.head.append(link);
}
function outside(text, url) {
  const node = el('a', 'ch-link', text);
  node.href = url;
  node.target = '_blank';
  node.rel = 'noopener noreferrer';
  return node;
}
const num = (value, digits = 2) => (Math.abs(value) < 0.5 * 10 ** -digits ? 0 : value).toFixed(digits).replace('-', '−');

function slider(name, { min, max, step, value, plain }, onInput) {
  const digits = step >= 1 ? 0 : 2;
  const row = el('label', 'ch-slider');
  const shown = el('output', 'ch-num', num(value, digits));
  const input = el('input');
  Object.assign(input, { type: 'range', min, max, step, value });
  input.setAttribute('aria-label', name);
  input.addEventListener('input', () => {
    shown.textContent = num(Number(input.value), digits);
    onInput(Number(input.value));
  });
  row.append(el('span', '', name), input, shown);
  return tip(row, name, 'CONTROL', `${num(min, digits)} to ${num(max, digits)}`, plain);
}

/** Points of a curve as an SVG path. */
const pathOf = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');

/** L14: a pencil of light rays with dA/dλ = θA, θ' = −θ²/2 − Ric(k,k), θ(0) = 0. */
function horizonDemo() {
  const state = { r: 1.2, t: 0.6, eps: 0.8 };
  const box = el('div', 'ch-demo');
  const picture = svg('svg', { viewBox: '0 0 460 210', class: 'ch-svg', role: 'img', 'aria-label': 'Light rays of a local horizon, their cross-section and the energy that crosses' });
  const out = el('p', 'ch-out');
  // For constant Ric(k,k) = r the exact solution is A(λ) = cos²(√(r/2) λ), or cosh² for r < 0.
  const area = (l) => (state.r >= 0 ? Math.cos(Math.sqrt(state.r / 2) * l) ** 2 : Math.cosh(Math.sqrt(-state.r / 2) * l) ** 2);
  const mismatch = (e) => (state.t * e * e / 2 - (1 - area(e))) / (e * e);
  function draw() {
    picture.replaceChildren();
    const X = (l) => 224 + l * 196;
    for (let i = -4; i <= 4; i += 1) {
      const points = [];
      for (let s = 0; s <= 40; s += 1) points.push([X(-1 + s / 40), 96 - i * 15 * Math.sqrt(area(-1 + s / 40))]);
      picture.append(svg('path', { d: pathOf(points), class: 'ch-ray' }));
    }
    const edge = 60 * Math.sqrt(area(-state.eps));
    picture.append(svg('path', { d: `M${X(-state.eps)} ${96 - edge}V${96 + edge}`, class: 'ch-cut' }));
    picture.append(svg('path', { d: `M${X(0)} 36V156`, class: 'ch-cut' }));
    const count = Math.round(Math.abs(state.t) * 9 * state.eps);
    for (let i = 0; i < count; i += 1) {
      const x = X(-state.eps * (i + 0.5) / count);
      const y = 52 + ((i * 47) % 88);
      picture.append(svg('path', { d: `M${x - 9} ${y + 9}L${x + 5} ${y - 5}m-6 0h6v6`, class: state.t >= 0 ? 'ch-heat' : 'ch-heat is-minus' }));
    }
    picture.append(svg('text', { x: X(-state.eps), y: 176, class: 'ch-t', 'text-anchor': 'middle' }, 'λ = −ε'));
    picture.append(svg('text', { x: X(0), y: 176, class: 'ch-t', 'text-anchor': 'middle' }, 'p'));
    picture.append(svg('text', { x: 24, y: 20, class: 'ch-t' }, 'null generators, k'));
    // Mismatch per ε² for shrinking ε, on the right.
    const gx = (e) => 262 + e * 180;
    const gy = (v) => 96 - Math.max(-1.2, Math.min(1.2, v)) * 58;
    picture.append(svg('path', { d: 'M262 96H446M262 30V162', class: 'ch-axis' }));
    const curve = [];
    for (let s = 1; s <= 50; s += 1) curve.push([gx(s / 50), gy(mismatch(s / 50))]);
    const limit = (state.t - state.r) / 2;
    picture.append(svg('path', { d: pathOf(curve), class: 'ch-curve' }));
    picture.append(svg('circle', { cx: gx(0), cy: gy(limit), r: 4.5, class: Math.abs(limit) < 0.005 ? 'ch-dot is-zero' : 'ch-dot' }));
    picture.append(svg('circle', { cx: gx(state.eps), cy: gy(mismatch(state.eps)), r: 3, class: 'ch-dot is-now' }));
    picture.append(svg('text', { x: 268, y: 20, class: 'ch-t' }, '(δQ − TδS)/ε²'));
    picture.append(svg('text', { x: 446, y: 176, class: 'ch-t', 'text-anchor': 'end' }, 'ε'));
    const heat = state.t * state.eps ** 2 / 2;
    const entropy = 1 - area(state.eps);
    out.textContent = `δQ = ${num(heat, 3)}   TδS = ${num(entropy, 3)}   limit ε→0 of (δQ − TδS)/ε² = ½(8πG T(k,k) − Ric(k,k)) = ${num(limit, 3)}${Math.abs(limit) < 0.005 ? '   CLAUSIUS HOLDS' : ''}`;
  }
  const equal = tip(button('SET Ric(k,k) = 8πG T(k,k)', () => {
    state.r = state.t;
    const input = box.querySelector('input');
    input.value = state.t;
    input.nextElementSibling.textContent = num(state.t);
    draw();
  }), 'Clausius holds', 'CONTROL', 'limit of (δQ − TδS)/ε² = 0', 'Makes the light rays bend exactly as the energy demands. Then heat equals temperature times entropy.');
  box.append(
    el('p', 'lab-t', 'LOCAL HORIZON, CONSTANT Ric(k,k), σ = 0, UNITS κ/8πG = 1'), picture, out,
    slider('Ric(k,k)', { min: -1.5, max: 2, step: 0.05, value: state.r, plain: 'How strongly spacetime focuses the light rays.' }, (v) => { state.r = v; draw(); }),
    slider('8πG T(k,k)', { min: -1.5, max: 2, step: 0.05, value: state.t, plain: 'How much energy falls through the horizon.' }, (v) => { state.t = v; draw(); }),
    slider('ε', { min: 0.05, max: 1, step: 0.05, value: state.eps, plain: 'How far back along the light rays we look. The rule is about very small pieces.' }, (v) => { state.eps = v; draw(); }), equal,
  );
  draw();
  return box;
}

/** L05 and L06: a two-level system; the entropy curve touches the energy line only at the Gibbs state. */
function qubitDemo() {
  const state = { beta: 1.2, p: 0.55 };
  const box = el('div', 'ch-demo');
  const picture = svg('svg', { viewBox: '0 0 460 210', class: 'ch-svg', role: 'img', 'aria-label': 'Entropy change against energy change for a two-level system' });
  const out = el('p', 'ch-out');
  const entropy = (p) => (p <= 0 || p >= 1 ? 0 : -p * Math.log(p) - (1 - p) * Math.log(1 - p));
  function draw() {
    picture.replaceChildren();
    const gibbs = 1 / (1 + Math.exp(state.beta));
    const X = (p) => 34 + p * 400;
    const Y = (s) => 130 - s * 82;
    const dS = (p) => entropy(p) - entropy(gibbs);
    const dE = (p) => state.beta * (p - gibbs);
    const curve = [];
    const line = [];
    for (let s = 0; s <= 80; s += 1) {
      curve.push([X(s / 80), Y(dS(s / 80))]);
      line.push([X(s / 80), Y(dE(s / 80))]);
    }
    picture.append(svg('path', { d: `M34 130H434`, class: 'ch-axis' }));
    picture.append(svg('path', { d: `M${X(state.p)} ${Y(dE(state.p))}V${Y(dS(state.p))}`, class: 'ch-gap' }));
    picture.append(svg('path', { d: pathOf(line), class: 'ch-line' }));
    picture.append(svg('path', { d: pathOf(curve), class: 'ch-curve' }));
    picture.append(svg('circle', { cx: X(gibbs), cy: Y(0), r: 4.5, class: 'ch-dot is-zero' }));
    picture.append(svg('text', { x: X(gibbs), y: Y(0) - 16, class: 'ch-t', 'text-anchor': 'middle' }, 'σ = e^{−βH}/Z'));
    picture.append(svg('text', { x: 434, y: 200, class: 'ch-t', 'text-anchor': 'end' }, 'p, population of the upper level'));
    picture.append(svg('text', { x: 34, y: 18, class: 'ch-t is-curve' }, 'ΔS'));
    picture.append(svg('text', { x: 66, y: 18, class: 'ch-t is-line' }, 'βΔE'));
    const gap = dE(state.p) - dS(state.p);
    out.textContent = `ΔS = ${num(dS(state.p), 3)}   βΔE = ${num(dE(state.p), 3)}   D(ρ‖σ) = βΔE − ΔS = ${num(gap, 3)} ≥ 0; slope equal at σ`;
  }
  box.append(
    el('p', 'lab-t', 'QUBIT, H = diag(0, 1), ρ = diag(1 − p, p)'), picture, out,
    slider('β', { min: 0.2, max: 2, step: 0.05, value: state.beta, plain: 'One over the temperature. Large means cold.' }, (v) => { state.beta = v; draw(); }),
    slider('p', { min: 0, max: 1, step: 0.01, value: state.p, plain: 'The chance to find the system in its upper level.' }, (v) => { state.p = v; draw(); }),
  );
  draw();
  return box;
}

/** B4 and B7: random points in a 2D causal diamond; the count jitters by √N, the order remembers the dimension. */
function sprinkleDemo() {
  const state = { mean: 200, seed: 7 };
  const box = el('div', 'ch-demo');
  const picture = svg('svg', { viewBox: '0 0 460 210', class: 'ch-svg', role: 'img', 'aria-label': 'Random points in a causal diamond' });
  const out = el('p', 'ch-out');
  function draw() {
    let seed = state.seed;
    const random = () => { // mulberry32
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    let n = 0;
    for (let sum = -Math.log(1 - random()); sum < state.mean; sum -= Math.log(1 - random())) n += 1;
    const points = Array.from({ length: n }, () => [random(), random()]);
    let related = 0;
    let lines = '';
    points.forEach(([u, v], i) => {
      for (let j = i + 1; j < n; j += 1) {
        const [a, b] = points[j];
        if ((a - u) * (b - v) > 0) {
          related += 1;
          if (Math.abs(a - u) * Math.abs(b - v) < 1.2 / state.mean) lines += `M${X(u, v)}L${X(a, b)}`;
        }
      }
    });
    picture.replaceChildren(
      svg('path', { d: `M${X(0, 0)}L${X(1, 0)}L${X(1, 1)}L${X(0, 1)}Z`, class: 'ch-axis' }),
      svg('path', { d: lines, class: 'ch-ray' }),
      ...points.map(([u, v]) => { const [x, y] = X(u, v).split(' '); return svg('circle', { cx: x, cy: y, r: 1.7, class: 'ch-grain' }); }),
      svg('text', { x: 350, y: 24, class: 'ch-t' }, 't ↑'),
    );
    const fraction = n > 1 ? related / (n * (n - 1) / 2) : 0;
    out.textContent = `N = ${n}, ρV = ${state.mean}, N − ρV = ${num(n - state.mean, 0)}, √(ρV) = ${num(Math.sqrt(state.mean), 1)}   related pairs = ${num(fraction, 3)}   (limit 1/2 in 1+1D)`;
  }
  const X = (u, v) => `${(230 + (v - u) * 96).toFixed(1)} ${(201 - (u + v) * 96).toFixed(1)}`;
  box.append(
    el('p', 'lab-t', 'POISSON SPRINKLING, 1+1D CAUSAL DIAMOND'), picture, out,
    slider('ρV', { min: 20, max: 400, step: 10, value: state.mean, plain: 'How many points to expect on average.' }, (v) => { state.mean = v; draw(); }),
    tip(button('NEW SAMPLE', () => { state.seed += 1; draw(); }), 'New sample', 'CONTROL', 'next seed of the Poisson process', 'Scatter the points again.'),
  );
  draw();
  return box;
}

const DEMOS = { L04: qubitDemo, L05: qubitDemo, L06: qubitDemo, L14: horizonDemo, B4: sprinkleDemo, B7: sprinkleDemo };

export async function mountLabPanel(container, { data = null, onOpenSource = null } = {}) {
  addStylesheet();
  const response = data ? null : await fetch(`/data/lab-chain.json${VERSION}`);
  if (response && !response.ok) throw new Error(`lab-chain.json ${response.status}`);
  const map = data ?? await response.json();
  const link = new Map(map.links.map((l) => [l.id, l]));
  const main = map.road.main;
  const causal = map.road.causal;
  const einstein = main.indexOf('L16') + 1; // the node after L16
  const counts = {};
  for (const id of main) counts[link.get(id).status] = (counts[link.get(id).status] ?? 0) + 1;

  const accepted = new Set(['proved']);
  let start = 0;
  // The line on the index leads to the link that was clicked in it.
  const indexLine = document.getElementById('chain-line');
  const clicked = () => (link.has(indexLine?.dataset.at) ? indexLine.dataset.at : null);
  let selected = clicked() ?? 'L14';
  let frame = 0;

  const root = el('div', 'ch-root');
  container.append(root);

  // Head: the finding, then what may be accepted.
  const head = el('section', 'ch-head');
  const title = el('h2', 'ch-title', `${counts.proved ?? 0} OF ${main.length} LINKS PROVED, ${counts.missing ? 'ROAD NOT COMPLETE' : 'NO LINK MISSING'}`);
  const verdict = el('p', 'ch-verdict');
  verdict.setAttribute('role', 'status');
  const tally = el('p', 'ch-tally');
  for (const kind of Object.keys(KINDS)) {
    if (counts[kind]) tally.append(tip(el('span', `ch-k is-${kind}`, `${counts[kind]} ${label(kind)}`), label(kind), `${counts[kind]} OF ${main.length}`, ...KINDS[kind].slice(1)));
  }
  head.append(title, tally);

  const controls = el('div', 'ch-controls');
  controls.append(el('span', 'lab-t', 'ACCEPT'));
  const present = new Set([...main, ...causal].map((id) => link.get(id).status));
  const offered = ACCEPTABLE.filter((kind) => present.has(kind));
  const chips = offered.map((kind) => {
    const chip = button(label(kind), () => {
      if (accepted.has(kind)) accepted.delete(kind); else accepted.add(kind);
      send();
    }, `ch-chip is-${kind}`);
    chip.dataset.kind = kind;
    tip(chip, `Accept: ${label(kind)}`, 'CONTROL', ...KINDS[kind].slice(1));
    controls.append(chip);
    return chip;
  });
  controls.append(tip(button('SEND SIGNAL', () => send(), 'ch-send'), 'Send the signal', 'CONTROL', 'crosses every link whose status is accepted, stops at the next one', 'The light runs along both roads until it meets a step that you have not accepted. Click a point on the upper road to start there.'));

  // The picture: both roads from information to Einstein's equation.
  const strip = svg('svg', { class: 'ch-strip', role: 'group', 'aria-label': 'Two roads from information to Einstein’s equation' });
  const stage = el('div', 'ch-strip-box');
  stage.append(strip);

  const body = el('div', 'ch-body');
  const list = el('div', 'ch-list');
  const detail = el('section', 'ch-detail');
  detail.setAttribute('aria-live', 'polite');
  body.append(list, detail);
  root.append(head, controls, stage, verdict, body);

  /** How many links of a road the signal crosses from a start node. */
  function reach(road, from) {
    let i = from;
    while (i < road.length && accepted.has(link.get(road[i]).status)) i += 1;
    return i;
  }
  function longest(road) {
    let best = [0, 0];
    for (let i = 0; i < road.length; i += 1) {
      const end = reach(road, i);
      if (end - i > best[1] - best[0]) best = [i, end];
    }
    return best;
  }

  const nodeName = (road, i) => (i < road.length ? link.get(road[i]).a : link.get(road[i - 1]).b);
  const parts = new Map(); // id → { group, row }
  let geometry = null;

  /** Rollover of one link: the claim, then the link in plain words. */
  const tipOf = (node, l) => tip(node, `${l.id}  ${l.a} ⟹ ${l.b}`, label(l.status), l.claim, l.plain);

  function layout() {
    const width = Math.max(320, stage.clientWidth);
    const small = width < 860;
    // Where two names do not fit side by side, every second one goes a level lower.
    const stagger = !small && width < 1400 ? 28 : 0;
    const height = small ? 168 : 196 + stagger;
    strip.setAttribute('viewBox', `0 0 ${width} ${height}`);
    strip.setAttribute('height', height);
    const pad = small ? 12 : 46;
    const step = (width - 2 * pad) / main.length;
    const y = small ? 48 : 58;
    const low = small ? 118 : 140 + stagger;
    const mainAt = (i) => [pad + i * step, y];
    const end = mainAt(einstein)[0];
    const drop = Math.min(step * 0.7, 46);
    const causalStep = (end - pad - 2 * drop) / causal.length;
    const causalAt = (i) => [pad + drop + i * causalStep, low];
    geometry = { width, small, y, low, mainAt, causalAt, end, pad };
    strip.replaceChildren();
    const glow = svg('g', { class: 'ch-glow' });
    strip.append(glow);
    strip.append(svg('path', { d: `M${pad} ${y}L${pad + drop} ${low}`, class: 'ch-lead' }), svg('path', { d: `M${end - drop} ${low}L${end} ${y}`, class: 'ch-lead' }));
    const cable = (id, [x1, y1], [x2]) => {
      const l = link.get(id);
      const group = svg('g', { class: `ch-cable is-${l.status}`, tabindex: 0, role: 'button', 'aria-label': `${id}, ${l.a} to ${l.b}: ${label(l.status)}` });
      const g = small ? 3 : 6;
      const [from, to] = [x1 + g, x2 - g];
      const mid = (from + to) / 2;
      group.append(svg('rect', { x: x1, y: y1 - 22, width: x2 - x1, height: 44, class: 'ch-hit' }));
      if (l.status === 'missing') {
        const f = Math.max(3, (to - from) * 0.22);
        group.append(svg('path', { d: `M${from} ${y1}h${f}l3 -5m-3 5l5 1m-5 -1l3 6M${to} ${y1}h${-f}l-3 -5m3 5l-5 1m5 -1l-3 6`, class: 'ch-wire' }));
      } else group.append(svg('path', { d: `M${from} ${y1}H${to}`, class: 'ch-wire' }));
      tipOf(group, l);
      group.append(svg('text', { x: mid, y: y1 - 12, 'text-anchor': 'middle', class: 'ch-id' }, small ? id.replace(/^[LB]0?/, '') : id));
      const choose = () => select(id, true);
      group.addEventListener('click', choose);
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(); }
      });
      strip.append(group);
      parts.set(id, { ...parts.get(id), group });
    };
    main.forEach((id, i) => cable(id, mainAt(i), mainAt(i + 1)));
    causal.forEach((id, i) => cable(id, causalAt(i), causalAt(i + 1)));
    const name = (words, x, top, room, big = false) => {
      const lines = [];
      for (const word of words.toUpperCase().split(' ')) {
        if (lines.length && (lines.at(-1) + word).length < room / 7.7) lines[lines.length - 1] += ` ${word}`;
        else lines.push(word);
      }
      const text = svg('text', { x, y: top, 'text-anchor': 'middle', class: `ch-name${big ? ' is-end' : ''}` });
      lines.slice(0, 3).forEach((line, k) => text.append(svg('tspan', { x, dy: k ? 13 : 0 }, line)));
      strip.append(text);
    };
    for (let i = 0; i <= main.length; i += 1) {
      const [x] = mainAt(i);
      const big = i === 0 || i === einstein;
      const node = svg('circle', { cx: x, cy: y, r: big ? 5.5 : 3.6, class: `ch-node${big ? ' is-end' : ''}${i === start ? ' is-start' : ''}` });
      if (i < main.length) {
        node.classList.add('is-live');
        tip(node, nodeName(main, i), 'START', 'click: send the signal from here', 'Take everything up to this point for granted and see how far the rest carries.');
        node.addEventListener('click', () => { start = i; layout(); send(); });
      }
      strip.append(node);
      if (!small && i) {
        name(nodeName(main, i).replace('Einstein’s equation', 'Einstein'), x, y + 18 + (i % 2 ? stagger : 0), i === main.length ? 2 * pad + 4 : step * (stagger ? 1.7 : 1), big);
      }
    }
    for (let i = 0; i <= causal.length; i += 1) {
      const [x] = causalAt(i);
      strip.append(svg('circle', { cx: x, cy: low, r: 3, class: 'ch-node' }));
      if (!small && i && i < causal.length) name(nodeName(causal, i), x, low + 18, causalStep);
    }
    const anchor = small ? { x: 2, 'text-anchor': 'start' } : { x: 8, 'text-anchor': 'start' };
    strip.append(svg('text', { ...anchor, y: 14, class: 'ch-road' }, small ? 'INFORMATION · ROAD OF HEAT' : 'INFORMATION RULES  ·  ROAD OF HEAT'));
    strip.append(svg('text', { x: pad + drop, y: height - (small ? 24 : 12), class: 'ch-road' }, 'ROAD OF CAUSAL ORDER'));
    if (small) strip.append(svg('text', { x: end, y: 74, 'text-anchor': 'middle', class: 'ch-name is-end' }, 'EINSTEIN'));
    // What is put in by hand.
    for (const [id, label] of [['L07', 'SPACETIME PUT IN'], ['L10', 'S ∝ A PUT IN']]) {
      const i = main.indexOf(id);
      const x = (mainAt(i)[0] + mainAt(i + 1)[0]) / 2;
      strip.append(svg('path', { d: `M${x} ${y - 25}v-7m-3 3l3 4l3 -4`, class: 'ch-input' }));
      if (!small) strip.append(svg('text', { x, y: y - 37, 'text-anchor': 'middle', class: 'ch-inlabel' }, label));
    }
    mark();
  }

  function mark() {
    for (const [id, { group, row }] of parts) {
      group?.classList.toggle('is-selected', id === selected);
      row?.classList.toggle('is-selected', id === selected);
      row?.setAttribute('aria-pressed', String(id === selected));
    }
    chips.forEach((chip) => chip.setAttribute('aria-pressed', String(accepted.has(chip.dataset.kind))));
  }

  function send() {
    cancelAnimationFrame(frame);
    mark();
    const stop = reach(main, start);
    const stopCausal = reach(causal, 0);
    const glow = strip.querySelector('.ch-glow');
    glow.replaceChildren();
    const beam = svg('path', { class: 'ch-beam' });
    const beam2 = svg('path', { class: 'ch-beam' });
    const spark = svg('circle', { r: 5, class: 'ch-spark' });
    const spark2 = svg('circle', { r: 4, class: 'ch-spark' });
    glow.append(beam, beam2, spark, spark2);
    const from = geometry.mainAt(start);
    const to = geometry.mainAt(stop);
    const from2 = geometry.causalAt(0);
    const to2 = geometry.causalAt(stopCausal);
    const begun = performance.now();
    const paint = (now) => {
      const t = calm.matches ? Infinity : (now - begun) / STEP_MS;
      const x = Math.min(to[0], from[0] + (to[0] - from[0]) * Math.min(1, t / Math.max(1, stop - start)));
      const x2 = Math.min(to2[0], from2[0] + (to2[0] - from2[0]) * Math.min(1, t / Math.max(1, stopCausal)));
      beam.setAttribute('d', `M${from[0]} ${from[1]}H${x}`);
      beam2.setAttribute('d', `M${from2[0]} ${from2[1]}H${x2}`);
      spark.setAttribute('cx', x); spark.setAttribute('cy', from[1]);
      spark2.setAttribute('cx', x2); spark2.setAttribute('cy', from2[1]);
      if (t < Math.max(stop - start, stopCausal, 1)) frame = requestAnimationFrame(paint);
      else {
        spark.classList.toggle('is-lost', stop < main.length);
        spark2.classList.toggle('is-lost', stopCausal < causal.length);
      }
    };
    paint(begun);
    const crossed = stop - start;
    const lines = [];
    const used = Object.keys(KINDS).map((kind) => [kind, main.slice(start, stop).filter((id) => link.get(id).status === kind).length]).filter(([, n]) => n);
    const basis = used.map(([kind, n]) => `${n} ${label(kind).toLowerCase()}`).join(' + ');
    const begin = nodeName(main, start).toUpperCase();
    if (stop < main.length) {
      const next = link.get(main[stop]);
      lines.push(stop >= einstein
        ? `HEAT: ${begin} reaches EINSTEIN’S EQUATION on ${basis}, and stops at ${next.id} (${label(next.status).toLowerCase()}).`
        : `HEAT: from ${begin} the signal crosses ${crossed} of ${main.length - start} links and stops at ${next.id}, ${next.a} ⟹ ${next.b} (${label(next.status).toLowerCase()}).`);
    }
    if (start === 0) {
      const next = link.get(causal[stopCausal]);
      lines.push(next ? `ORDER: stops at ${next.id}, ${next.a} ⟹ ${next.b} (${label(next.status).toLowerCase()}).` : 'ORDER: complete.');
    }
    const [a, b] = longest(main);
    if (b > a) lines.push(`Longest unbroken run: ${main[a]}${b - a > 1 ? ` to ${main[b - 1]}` : ''}, ${nodeName(main, a)} ⟹ ${nodeName(main, b)}, ${b - a} link${b - a > 1 ? 's' : ''}.`);
    verdict.replaceChildren(...lines.map((line) => el('span', '', line)));
  }

  // The list of links.
  function rowOf(id) {
    const l = link.get(id);
    const row = el('button', `ch-row is-${l.status}`);
    row.type = 'button';
    row.append(el('span', 'ch-row-id', id), el('span', 'ch-row-name', l.reverse ? `${l.b} ⟸ ${l.a}` : `${l.a} ⟹ ${l.b}`), el('span', 'ch-row-kind', label(l.status)), el('span', 'ch-row-claim', l.claim), el('span', 'ch-row-exp', EXPERIMENT[l.exp.kind]));
    tipOf(row, l);
    row.addEventListener('click', () => select(id, true));
    parts.set(id, { ...parts.get(id), row });
    return row;
  }
  const group = (label, ids) => {
    const box = el('section', 'pn');
    box.append(el('h3', 'lab-t', label), ...ids.map(rowOf));
    list.append(box);
  };
  group('ROAD OF HEAT', main);
  group('ROAD OF CAUSAL ORDER', causal);
  group('OFF THE ROADS', map.links.filter((l) => !main.includes(l.id) && !causal.includes(l.id)).map((l) => l.id));

  function theoremRow(t) {
    const item = el('li', 'ch-thm');
    const place = `${t.file.replace('PhysProof/', '')}${t.line ? `:${t.mainLine ?? t.line}` : ''}`;
    const name = el('code', 'ch-code', t.name);
    item.append(name);
    if (t.where === 'main') {
      const module = t.file.replace(/\.lean$/, '').replaceAll('/', '.');
      if (onOpenSource) {
        const open = el('button', 'ch-link ch-place', place);
        open.type = 'button';
        open.addEventListener('click', () => onOpenSource(module));
        open.dataset.leanMod = module;
        item.append(open);
      } else item.append(outside(place, `${REPO}${map.commits.main}/${t.file}#L${t.mainLine}`));
    } else {
      const commit = map.commits[t.where];
      item.append(commit ? outside(place, `${REPO}${commit}/${t.file}#L${t.line}`) : el('span', 'ch-place', place), el('span', 'ch-new', NOT_LANDED));
    }
    if (t.says) item.append(el('span', 'ch-says', t.says));
    return item;
  }
  function sources(keys) {
    const p = el('p', 'ch-src');
    keys.forEach((key) => {
      const s = map.sources[key];
      const span = el('span');
      span.append(outside(s.label, s.url));
      if (s.note) span.append(` ${s.note}`);
      p.append(span);
    });
    return p;
  }
  function block(label, ...content) {
    const box = el('div', 'ch-block');
    box.append(el('h4', 'lab-t', label), ...content);
    return box;
  }

  function select(id, moved = false) {
    selected = id;
    const l = link.get(id);
    detail.replaceChildren();
    const top = el('div', 'ch-top');
    top.append(el('span', 'ch-row-id', id), el('h3', 'ch-title', l.reverse ? `${l.b} ⟸ ${l.a}` : `${l.a} ⟹ ${l.b}`));
    const kind = el('p', `ch-k is-${l.status}`, label(l.status) + (l.scope ? ` · ${l.scope}` : ''));
    detail.append(top, el('p', 'fx-t ch-claim', l.claim), kind);
    if (l.theorems.length) {
      const items = el('ul', 'ch-ul');
      items.append(...l.theorems.map(theoremRow));
      detail.append(block('LEAN', items));
    }
    if (l.assumes.length) {
      const items = el('ul', 'ch-ul is-assume');
      items.append(...l.assumes.map((a) => el('li', '', a)));
      detail.append(block('HYPOTHESES', items));
    }
    if (l.gap) detail.append(block('NOT SHOWN', el('p', 'ch-p', l.gap)));
    if (l.near.length) {
      const items = el('ul', 'ch-ul');
      items.append(...l.near.map(theoremRow));
      detail.append(block('SIMILAR NAME, OTHER CONTENT', items));
    }
    if (DEMOS[id]) detail.append(DEMOS[id]());
    if (l.exp.text) detail.append(block(`EXPERIMENT · ${EXPERIMENT[l.exp.kind]}`, el('p', 'ch-p', l.exp.text), ...(l.exp.src.length ? [sources(l.exp.src)] : [])));
    const paper = paperAt(`lab/chain/${id}`);
    if (paper) {
      const files = el('p', 'ch-p');
      files.append(outside(`${paper.title} (PDF)`, paper.pdf), ' · ', outside('data and code (ZIP)', paper.zip), ' · ', outside('Zenodo DOI', paper.doiUrl));
      detail.append(block('OUR PREPRINT', files, el('p', 'ch-src', `${paper.why} ${paper.state}`)));
    }
    if (l.lit.length) detail.append(block('SOURCES', sources(l.lit)));
    const plain = el('details', 'ch-plain');
    plain.append(el('summary', 'lab-t', 'PLAIN WORDS'), el('p', 'ch-p', l.plain));
    detail.append(plain);
    mark();
    if (moved && detail.getBoundingClientRect().top > innerHeight * 0.75) detail.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  }

  // Joints, and what goes in by hand.
  const joints = el('section', 'pn');
  joints.append(el('h3', 'lab-t', 'JOINTS: DEFINITIONS THAT DO NOT FIT'));
  const table = el('div', 'ch-joints');
  for (const j of map.joints) {
    const item = el('article', `ch-joint${j.closed ? ' is-closed' : ''}`);
    const where = el('span', 'ch-between');
    j.between.forEach((id) => where.append(tipOf(button(id, () => { select(id, true); if (geometry && !geometry.small) root.scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth' }); }), link.get(id))));
    const top = el('div', 'ch-top');
    top.append(el('span', 'ch-row-id', j.id), el('h4', 'ch-title', j.title), where);
    item.append(top, el('p', 'ch-p', j.text), el('p', 'ch-fix', `${j.closed ? 'Closed: ' : 'To join: '}${j.fix}`));
    table.append(item);
  }
  joints.append(table);
  root.append(joints);

  const plain = el('details', 'ch-plain pn');
  plain.append(el('summary', 'lab-t', 'PLAIN WORDS: WHAT THIS PAGE SHOWS'));
  for (const text of map.plain) plain.append(el('p', 'ch-p', text));
  root.append(plain, el('p', 'ch-stamp', map.stamp));

  // One frame later, because drawing here would change the size that is being reported.
  let resized = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(resized);
    resized = requestAnimationFrame(() => { if (stage.clientWidth) { layout(); send(); } });
  });
  observer.observe(stage);
  layout();
  send();
  select(selected);
  const follow = () => { if (clicked()) select(clicked()); };
  indexLine?.addEventListener('click', follow);

  return {
    setPaused(paused) { if (paused) cancelAnimationFrame(frame); },
    destroy() { cancelAnimationFrame(frame); cancelAnimationFrame(resized); observer.disconnect(); indexLine?.removeEventListener('click', follow); },
  };
}
