// What a visitor can read in a view, for the browser tests that compare a view with its data files.

/** Runs in the page before its own scripts: notes the texts drawn on canvases, and errors nobody caught. */
function record() {
  window.__drawn = new Map();
  window.__errors = [];
  const { fillText } = CanvasRenderingContext2D.prototype;
  CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
    if (!window.__drawn.has(this.canvas)) window.__drawn.set(this.canvas, new Set());
    window.__drawn.get(this.canvas).add(String(text));
    return fillText.call(this, text, ...rest);
  };
  addEventListener('error', (event) => window.__errors.push(event.message));
  addEventListener('unhandledrejection', (event) => window.__errors.push(String(event.reason?.stack ?? event.reason)));
}
export const RECORD = `(${record})()`;

/** Runs in the page: every text of an element with its place, as `#id | text` or `.class | text`. */
function readTexts(selector) {
  const root = document.querySelector(selector);
  const elements = root ? [root, ...root.querySelectorAll('*:not(script, style)')] : [];
  const lines = new Set();
  const add = (el, what, text) => {
    const place = el.id ? `#${el.id}` : `.${(el.getAttribute('class') || el.localName).split(' ')[0]}`;
    if (text.trim()) lines.add(`${place}${what} | ${text.replace(/\s+/g, ' ').trim()}`);
  };
  for (const el of elements) {
    add(el, '', [...el.childNodes].map((node) => (node.nodeType === Node.TEXT_NODE ? node.data : '')).join(' '));
    for (const name of ['title', 'aria-label', 'data-tip', 'data-tip-title', 'data-tip-tag', 'data-tip-live', 'data-tip-body', 'placeholder']) add(el, ` ${name}`, el.getAttribute(name) ?? '');
  }
  for (const [canvas, texts] of window.__drawn) if (root?.contains(canvas)) for (const text of texts) add(canvas, '', text);
  return { lines: [...lines], elements: elements.length };
}
export const readView = (selector) => `(${readTexts})(${JSON.stringify(selector)})`;

export const textOf = (line) => line.slice(line.indexOf(' | ') + 3);
const placeOf = (line) => line.slice(0, line.indexOf(' | '));

// Dates and names with digits, such as RV64, x31, Q4.11, 12D, Track 5B or Lean 4. L45 is a depth, so it is a figure.
const NAMES = /\d{4}-\d\d-\d\d|Lean \d|(?!L\d+\b)[A-Za-zΑ-ωₐ-ₜ][\w.₀-₉-]*\d[\w.-]*|\b\d+[A-D]\b/g;
const FIGURE = /—|null|NaN|undefined|[+−-]?\d[\d,]*(?:\.\d+)?(?:e[+-]?\d+)?/g;
/** The figures in a line as they are written, where a dash stands for a missing one. */
const figuresOf = (line) => textOf(line).replace(NAMES, '').match(FIGURE) ?? [];
/** The same figures as numbers without their sign. */
export const numbersOf = (line) =>
  figuresOf(line)
    .map((figure) => Math.abs(Number(figure.replaceAll(',', '').replace('−', '-'))))
    .filter(Number.isFinite);
// The place keeps its digits: `#core-1` and `#core-2` are two elements.
const wordingOf = (line) => `${placeOf(line)} | ${textOf(line).replace(FIGURE, '#')}`;

/**
 * The lines with a figure that the reference does not show at the same place: in a line with the same wording or, if
 * there is none because a unit went away with its figure, in the same element. A line may also show one of the `texts`
 * of a file as it is, such as the name of a milestone.
 */
export function unexplained(lines, reference, texts = []) {
  const byWording = Map.groupBy(reference, wordingOf);
  const byPlace = Map.groupBy(reference, placeOf);
  const isShown = (line) => {
    const figures = figuresOf(line);
    const alike = byWording.get(wordingOf(line));
    if (alike) return alike.some((other) => figures.every((figure, i) => figure === '—' || figure === figuresOf(other)[i]));
    const known = new Set(byPlace.get(placeOf(line))?.flatMap(figuresOf));
    return figures.every((figure) => figure === '—' || known.has(figure));
  };
  const withoutTexts = (line) => texts.reduce((rest, text) => rest.replace(text, ''), line);
  return lines.filter((line) => !isShown(line) && figuresOf(withoutTexts(line)).some((figure) => figure !== '—'));
}
