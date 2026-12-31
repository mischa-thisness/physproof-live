// One line that tells visitors with a touch screen how to open the explanations, once in each browser. Loaded by tip_touch.js.
// The ENGINE page says the same in its own text, so the line waits for another page.

const KEY = 'ppl_touch_hint';
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return true; } }; // a browser that can't remember it would show it on every visit
const REST_MS = 800; // the touch may have opened another page

let bar = null, timer = 0;
/** Takes the line away: after ✕, on the next page, or once somebody has opened an explanation. */
export function done() {
  bar?.remove();
  bar = null;
}

function touched(e) {
  if (e.pointerType !== 'touch') return;
  clearTimeout(timer);
  timer = setTimeout(show, REST_MS);
}

function show() {
  if (document.querySelector('#engine-view:not([hidden])')) return;
  for (const type of ['pointerup', 'pointercancel']) removeEventListener(type, touched, true);
  if (seen()) return;
  localStorage.setItem(KEY, '1');
  const mk = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  bar = mk('div', 'tip-hint', '');
  bar.setAttribute('role', 'status');
  const x = mk('button', 'tip-sheet-x', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', 'Close hint');
  x.addEventListener('click', done);
  bar.append(mk('p', '', 'Tap a label to read what it means. Hold a button to see what it does.'), x);
  document.body.append(bar);
  for (const type of ['hashchange', 'ppl:view-change']) addEventListener(type, done, { once: true });
}

/** Shows the line soon after the first touch, also after one that scrolls. */
export function offerHint() {
  if (!seen()) for (const type of ['pointerup', 'pointercancel']) addEventListener(type, touched, true);
}
/** Somebody has found the explanations without it. */
export function learned() {
  try { localStorage.setItem(KEY, '1'); } catch { /* the line never shows then */ }
  done();
}
