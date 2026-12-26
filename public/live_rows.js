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
