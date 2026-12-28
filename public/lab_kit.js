// Parts shared by #lab/antiparticles and #lab/influence: elements, rollovers, buttons, panels, the table of theorems.
// Loaded by these pages only.

const VERSION = new URL(import.meta.url).search;

export function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}
export function svg(tag, attributes = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== null) node.textContent = text;
  return node;
}
/** Rollover: name, kind, the technical line, then the same in plain words. */
export function tip(node, title, tag, technical, plain) {
  node.dataset.tip = `${technical}\x1e${plain}`;
  node.dataset.tipTitle = title;
  node.dataset.tipTag = tag;
  return node;
}
export function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
export function set(node, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    const text = String(value);
    if (node.getAttribute(name) !== text) node.setAttribute(name, text);
  }
}

/** The style sheet that the pages share, and the page's own. */
export function styles(page) {
  for (const name of ['lab_kit', page]) {
    if (document.getElementById(`${name}-css-link`)) continue;
    const link = el('link');
    link.id = `${name}-css-link`;
    link.rel = 'stylesheet';
    link.href = `/${name}.css${VERSION}`;
    document.head.append(link);
  }
}
export async function core(page) {
  const response = await fetch(`/${page}.wasm${VERSION}`);
  if (!response.ok) throw new Error(`${page}.wasm: HTTP ${response.status}`);
  return (await WebAssembly.instantiate(await response.arrayBuffer(), {})).instance.exports;
}
/** A colour of the page as one pixel of a canvas. */
export function pixel(name) {
  const g = el('canvas').getContext('2d');
  g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  g.fillRect(0, 0, 1, 1);
  return new Uint32Array(g.getImageData(0, 0, 1, 1).data.buffer)[0];
}

export function button(label, action, [title, tag, technical, plain], id = '') {
  const node = el('button', 'btn btn-xs', label);
  node.type = 'button';
  if (id) node.id = id;
  node.addEventListener('click', action);
  return tip(node, title, tag, technical, plain);
}
export function press(node, on) {
  set(node, { 'aria-pressed': on });
}
export function card(title, className = '') {
  const section = el('section', `pn lk-card ${className}`.trim());
  section.append(el('h3', 'lk-title', title));
  return section;
}
export function row(...nodes) {
  const node = el('div', 'lk-row');
  node.append(...nodes);
  return node;
}
export function pair(...nodes) {
  const node = el('div', 'lk-pair');
  node.append(...nodes);
  return node;
}
/** A row of buttons of which one is on. Items: [value, label, rollover]. */
export function choice(name, label, items, pick) {
  const group = row(...items.map(([value, text, parts]) => {
    const node = button(text, () => pick(value), parts, `${name}-${value}`);
    node.dataset.value = value;
    return node;
  }));
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  group.show = (value) => { for (const node of group.children) press(node, node.dataset.value === String(value)); };
  return group;
}
/** Named readings: returns the element that holds each value. */
export function facts(id, items) {
  const box = el('dl', 'lk-facts');
  const values = {};
  for (const [key, label, tag, technical, plain] of items) {
    const item = tip(el('div', 'lk-fact'), label, tag, technical, plain);
    item.tabIndex = 0;
    values[key] = el('dd');
    values[key].id = `${id}-${key}`;
    item.append(el('dt', '', label), values[key]);
    box.append(item);
  }
  return { box, values };
}

/** A table of examples against conditions, one button per row. Conditions: [name, technical, plain]. Rows: [key, name,
 *  one mark per condition, tag, technical, plain]. */
export function cases(id, conditions, rows, pick) {
  const box = el('table', 'lk-cases');
  const head = el('tr');
  head.append(el('td'));
  for (const [name, technical, plain] of conditions) {
    const node = tip(el('th', '', name), name, 'DEFINITION IN LEAN', technical, plain);
    node.scope = 'col';
    node.tabIndex = 0;
    head.append(node);
  }
  const body = el('tbody');
  const buttons = rows.map(([key, name, marks, tag, technical, plain], i) => {
    const line = el('tr');
    const node = button('', () => pick(i), [name, tag, technical, plain], `${id}-${key}`);
    node.append(el('span', '', name));
    const title = el('th');
    title.scope = 'row';
    title.append(node);
    line.append(title, ...marks.map((yes, j) => {
      const cell = el('td', yes ? 'is-yes' : 'is-no', yes ? '✓' : '✗');
      cell.setAttribute('aria-label', `${conditions[j][0]}: ${yes ? 'yes' : 'no'}`);
      return cell;
    }));
    body.append(line);
    return node;
  });
  const thead = el('thead');
  thead.append(head);
  box.append(thead, body);
  const show = (which) => buttons.forEach((node, i) => {
    press(node, i === which);
    node.closest('tr').classList.toggle('is-on', i === which);
  });
  return { box, show };
}

/** The panel PROVED IN LEAN. Rows: [name, statement, hypotheses, technical, plain]. */
export function proved(intro, rows, sources) {
  const section = card('PROVED IN LEAN', 'lk-proof');
  const table = el('table', 'lk-table');
  const head = el('tr');
  for (const text of ['Theorem', 'Statement', 'Hypotheses']) {
    const node = el('th', '', text);
    node.scope = 'col';
    head.append(node);
  }
  const thead = el('thead');
  thead.append(head);
  const tbody = el('tbody');
  for (const [name, statement, hypotheses, technical, plain] of rows) {
    const line = tip(el('tr'), name, 'PROVED IN LEAN', technical, plain);
    line.tabIndex = 0;
    const title = el('th', '', name);
    title.scope = 'row';
    line.append(title, el('td', '', statement), el('td', '', hypotheses));
    tbody.append(line);
  }
  table.append(thead, tbody);
  section.append(el('p', 'lk-note', intro), table, sources);
  return section;
}
/** Buttons that open Lean files, then links to papers. */
export function sources(files, papers, onOpenSource) {
  const links = row(...files.map(([label, module, technical, plain]) => {
    const node = button(label, () => onOpenSource?.(module), [label, 'LEAN SOURCE', `${module}: ${technical}`, plain]);
    node.dataset.leanMod = module;
    return node;
  }));
  for (const [label, href, technical, plain] of papers) {
    const link = tip(el('a', 'btn btn-xs', `${label} ↗`), label, 'SOURCE', technical, plain);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  }
  return links;
}
export function list(title, className, items) {
  const section = card(title, className);
  const node = el('ul', 'lk-list');
  for (const text of items) node.append(el('li', '', text));
  section.append(node);
  return section;
}

/** Calls `draw(node)` for each picture once it has a size, and again when the size changes. */
export function sized(nodes, draw) {
  const sizes = new Map(nodes.map((node) => [node, '']));
  let fitting = 0;
  const fit = () => {
    for (const node of nodes) {
      const now = `${node.clientWidth} ${node.clientHeight}`;
      if (!node.clientWidth || sizes.get(node) === now) continue;
      sizes.set(node, now);
      if (node.namespaceURI.endsWith('svg')) node.setAttribute('viewBox', `0 0 ${now}`);
      draw(node);
    }
  };
  // In the next frame: a new size inside the callback is reported as an error.
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(fitting);
    fitting = requestAnimationFrame(fit);
  });
  for (const node of nodes) observer.observe(node);
  return observer;
}
