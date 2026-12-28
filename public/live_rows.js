// PhysProof Live — small parts that both lists of the live panel use: news and builds, and visits (lazy, +0 B cold boot)

/** `3 h 26 min`, `3 min 40 s` */
export function spanText(ms) {
  const s = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  if (s >= 3600) return `${Math.floor(s / 3600)} h ${Math.floor((s % 3600) / 60)} min`;
  return s >= 600 ? `${Math.floor(s / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ''}` : `${s} s`;
}

export function node(tag, cls = '', text = '') {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
}

const SVG = 'http://www.w3.org/2000/svg';

/** One bar for each quarter of an hour. `layers` lie on top of each other: `[bins, class of the bars]`. */
export function stripSvg(layers, label, high = 18) {
  const top = Math.max(1, ...layers.flatMap(([bins]) => bins));
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: `0 0 960 ${high}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': label })) svg.setAttribute(k, v);
  layers.forEach(([bins, cls], layer) => bins.forEach((n, i) => {
    if (layer && !n) return;
    const h = n ? Math.max(2, Math.sqrt(n / top) * high) : 1;
    const bar = document.createElementNS(SVG, 'rect');
    for (const [k, v] of Object.entries({ x: i * 10, y: high - h, width: 8, height: h, class: n ? cls : '' })) bar.setAttribute(k, v);
    svg.append(bar);
  }));
  return svg;
}

/** The sign for "there is more here": three dots and an arrow, which points up when it is open. The button needs an aria-label. */
export function moreSign(isOpen = false) {
  const sign = node('span', isOpen ? 'more-sign is-open' : 'more-sign', '…');
  const arrow = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 8 6', width: 8, height: 6, 'aria-hidden': 'true' })) arrow.setAttribute(k, v);
  const line = document.createElementNS(SVG, 'path');
  for (const [k, v] of Object.entries({ d: 'M1 1.2L4 4.4L7 1.2', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round' })) line.setAttribute(k, v);
  arrow.append(line);
  sign.append(arrow);
  return sign;
}

/** A curve with the area under it, as wide as its place. `points` are pairs of 0 to 1: when, and how much. */
export function curveSvg(points, label) {
  const svg = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ viewBox: '0 0 100 16', preserveAspectRatio: 'none', role: 'img', 'aria-label': label })) svg.setAttribute(k, v);
  if (points.length < 2) return svg;
  const dots = points.map(([x, y]) => `${(100 * x).toFixed(1)} ${(15.5 - 15 * Math.min(1, Math.max(0, y))).toFixed(1)}`);
  const [first, last] = [points[0], points.at(-1)].map(([x]) => (100 * x).toFixed(1));
  for (const [cls, d] of [['is-area', `M${first} 16L${dots.join('L')}L${last} 16Z`], ['is-line', `M${dots.join('L')}`]]) {
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('class', cls);
    path.setAttribute('d', d);
    svg.append(path);
  }
  return svg;
}

/**
 * Fills the bar of one feed: a button for each kind, and a search field that opens below them. It works on this feed
 * alone. `tip` gives the dataset entry that names the rollover of a kind.
 */
export function fillFeedBar(bar, { names, tip, name, onPick, onQuery, onFirst, onNewest }) {
  const button = (cls, text, onClick, key) => {
    const b = node('button', cls, text);
    b.type = 'button';
    if (key) b.dataset.tipKey = key;
    b.addEventListener('click', onClick);
    return b;
  };
  const kinds = node('div', 'live-filters');
  kinds.setAttribute('role', 'group');
  kinds.setAttribute('aria-label', 'Kind of entry');
  const buttons = names.map((kind) => {
    const b = button('fbtn', kind, () => onPick(kind));
    Object.assign(b.dataset, tip(kind.toLowerCase()));
    return b;
  });
  kinds.append(...buttons);
  const input = node('input', 'log-search-in');
  Object.assign(input, { type: 'search', autocomplete: 'off', spellcheck: false, placeholder: 'module, tag, run, is:error …' });
  input.setAttribute('aria-label', `Search the ${name} feed`);
  input.dataset.tipKey = 'live.search';
  const field = node('div', 'live-search-bar');
  field.setAttribute('role', 'search');
  field.hidden = true;
  field.append(input, button('btn btn-xs btn-nav-round', '↑ Newest', onNewest, 'live.newest'), button('btn btn-xs btn-nav-round', '↓ First', onFirst, 'live.first'));
  const toggle = button('btn btn-xs lf-search-btn', '', () => open(field.hidden), 'live.search_open');
  const lens = document.createElementNS(SVG, 'svg');
  for (const [k, v] of Object.entries({ class: 'ev-tchip-ico', viewBox: '0 0 14 14', width: 11, height: 11, 'aria-hidden': 'true' })) lens.setAttribute(k, v);
  const shape = document.createElementNS(SVG, 'path');
  shape.setAttribute('d', 'M9.5 6.1a3.4 3.4 0 1 1-6.8 0a3.4 3.4 0 1 1 6.8 0M8.6 8.6L12 12');
  for (const [k, v] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': 1.4, 'stroke-linecap': 'round' })) shape.setAttribute(k, v);
  lens.append(shape);
  toggle.append(lens);
  toggle.setAttribute('aria-label', `Search the ${name} feed`);
  const open = (isOpen) => {
    field.hidden = !isOpen;
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.classList.toggle('is-open', isOpen);
    if (isOpen) input.focus();
  };
  toggle.setAttribute('aria-expanded', 'false');
  const ask = () => {
    toggle.classList.toggle('has-query', Boolean(input.value.trim()));
    onQuery(input.value);
  };
  input.addEventListener('input', ask);
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (!input.value) {
      open(false);
      return toggle.focus();
    }
    input.value = '';
    ask();
  });
  bar.replaceChildren(kinds, toggle, field);
  const show = (kind) => {
    for (const b of buttons) {
      b.classList.toggle('active', b.textContent === kind);
      b.setAttribute('aria-pressed', String(b.textContent === kind));
    }
  };
  show(names[0]);
  return { show, openSearch: () => open(true) };
}
