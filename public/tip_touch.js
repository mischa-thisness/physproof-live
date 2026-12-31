// The rollover texts on touch screens, on every page. A finger can't hover, so:
//   a tap on a heading, a figure or a label opens its text in a panel at the bottom of the screen, and
//   a button that is held down explains itself there without being pressed.
// Loaded by telemetry.js on devices with a touch screen. app.js loads tooltips.js with the first touch, and that hands its texts over.
// A mouse or a pen that hovers never opens the panel. Strict CSP: no innerHTML, positions through the CSSOM.

const V = new URL(import.meta.url).search;
const HOLD_MS = 450; // shorter than the 500 ms after which Android opens its own menu
const SLOP = 10; // a finger that moves further than this scrolls
// What a tap presses. It keeps its own meaning, and only holding it explains it.
const CONTROL = 'a[href],button,summary,label,select,[role="button"],[role="tab"],[role="option"],[role="link"],[role="menuitem"],[role="switch"],[role="slider"]';
const FIELD = 'input,textarea,[contenteditable="true"]';
const PRESSABLE = /^(pointer|grab|grabbing|crosshair|move|\w+-resize)$/; // elements with a click handler show such a cursor

const elementAt = (node) => (node?.nodeType === 1 ? node : node?.parentElement);
/** 'field', 'control' or 'label': what a tap on this element does. */
export function kindOf(el, cursorOf = (e) => getComputedStyle(e).cursor) {
  if (el.closest(FIELD)) return 'field';
  return el.closest(CONTROL) || PRESSABLE.test(cursorOf(el)) ? 'control' : 'label';
}
/** Links to other pages keep the menu that the browser opens when they are held. */
export const leavesPage = (el) => { const a = el.closest('a[href]'); return Boolean(a) && !/^#/.test(a.getAttribute('href')); };
/** A drawing that follows the finger, such as a chart that scrubs, keeps its touches. */
const followsFinger = (el, end) => {
  for (let e = el; e; e = e === end ? null : e.parentElement) if (!/^(auto|manipulation)$/.test(getComputedStyle(e).touchAction)) return getComputedStyle(end).cursor !== 'help';
  return false;
};

let handOver;
const texts = new Promise((done) => { handOver = done; });
/** Called by tooltips.js: `read(element)` gives the texts of a rollover, `append(node, text)` writes one. */
export const provideTexts = (read, append) => handOver({ read, append });

let sheet = null, parts = null, shown = null, watcher = null, hint = null;

function build(append) {
  const mk = (tag, cls, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
  sheet = mk('section', 'tip-sheet');
  sheet.id = 'tip-sheet';
  sheet.setAttribute('aria-label', 'Explanation');
  if ('popover' in sheet) sheet.setAttribute('popover', 'manual'); // above open drawers, and it never takes the focus
  sheet.hidden = true;
  const head = mk('div', 'tip-sheet-head'), title = mk('b', 'tip-sheet-title'), tag = mk('small', 'tip-sheet-tag');
  const x = mk('button', 'tip-sheet-x', '✕');
  x.type = 'button';
  x.setAttribute('aria-label', 'Close explanation');
  x.addEventListener('click', close);
  head.append(title, tag, x);
  const text = mk('div', 'tip-sheet-text'), plain = mk('p', 'tip-sheet-plain'), tech = mk('p', 'tip-sheet-tech'), live = mk('p', 'tip-sheet-live');
  text.setAttribute('aria-live', 'polite');
  text.append(plain, tech, live, mk('p', 'tip-sheet-hint', 'Tap the next label, or hold a button to see what it does.'));
  sheet.append(head, text);
  parts = { title, tag, plain, tech, live, text, append };

  // The head can be pulled down.
  let from = null;
  head.addEventListener('pointerdown', (e) => { if (e.target !== x) { from = e.clientY; head.setPointerCapture(e.pointerId); } });
  head.addEventListener('pointermove', (e) => { if (from !== null) sheet.style.translate = `0 ${Math.max(0, e.clientY - from)}px`; });
  const drop = (e) => { if (from === null) return; const far = e.type === 'pointerup' && e.clientY - from > 40; from = null; sheet.style.translate = ''; if (far) close(); };
  head.addEventListener('pointerup', drop);
  head.addEventListener('pointercancel', drop);
}

function open({ el, title, tag, plain, tech, live }) {
  close();
  hint?.learned();
  shown = el;
  const fill = (node, text) => { node.hidden = !text; node.replaceChildren(); if (text) parts.append(node, text); };
  // A text of the browser's own kind has no title: then its first line stands for it.
  fill(parts.title, title || (plain || tech ? 'What is this?' : ''));
  fill(parts.tag, tag);
  fill(parts.plain, plain || tech);
  fill(parts.tech, plain ? tech : '');
  fill(parts.live, live);
  // While a dialog is open, the browser lets nobody press anything outside it.
  const home = el.closest('dialog') ?? document.body;
  if (sheet.parentElement !== home) home.append(sheet);
  sheet.hidden = false;
  if (sheet.popover && !sheet.matches(':popover-open')) sheet.showPopover();
  parts.text.scrollTop = 0;
  if (window.CloseWatcher) { watcher = new CloseWatcher(); watcher.onclose = close; } // Back on Android closes the panel first
  el.setAttribute('data-explained', '');
  // Whatever is explained stays in sight above the panel.
  const hidden = el.getBoundingClientRect().bottom + 12 - (innerHeight - sheet.offsetHeight);
  for (let n = hidden > 0 && el.parentElement; n; n = n.parentElement) {
    if (n.scrollHeight <= n.clientHeight + 4 || !/auto|scroll/.test(getComputedStyle(n).overflowY)) continue;
    const room = el.getBoundingClientRect().top - Math.max(0, n.getBoundingClientRect().top) - 12;
    if (room > 0) n.scrollBy({ top: Math.min(hidden, room), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    break;
  }
}

function close() {
  if (!shown) return;
  shown.removeAttribute('data-explained');
  shown = null;
  watcher?.destroy();
  watcher = null;
  if (sheet.popover && sheet.matches(':popover-open')) sheet.hidePopover();
  sheet.hidden = true;
}

let asked = 0;
/** Opens the panel for this element. False if there is no text for it. */
async function explain(leaf) {
  const mine = ++asked;
  const { read, append } = await texts;
  const found = await read(leaf);
  if (mine !== asked) return true;
  if (!(found?.tech || found?.plain) || !found.el.isConnected || followsFinger(leaf, found.el)) { close(); return false; }
  if (!sheet) build(append);
  open(found);
  return true;
}

export function initTouchTips() {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = `/tip_touch.css${V}`;
  document.head.append(css);
  import(`./tip_hint.js${V}`).then((m) => { hint = m; m.offerHint(); }).catch(() => {});

  let press = null, timer = 0, held = null, scrolledAt = 0;
  const release = () => { clearTimeout(timer); press = null; };
  document.addEventListener('pointerdown', (e) => {
    release();
    held = null;
    const el = elementAt(e.target);
    if (e.pointerType !== 'touch' || !e.isPrimary || !el || sheet?.contains(el)) return;
    // The finger that stops a moving page, or that takes a selection away, asks for nothing.
    if (performance.now() - scrolledAt < 80 || String(getSelection() ?? '')) return;
    press = { el, x: e.clientX, y: e.clientY, kind: kindOf(el) };
    if (press.kind === 'control' && !leavesPage(el)) timer = setTimeout(() => { held = press?.el ?? null; press = null; if (held) explain(held).catch(() => {}); }, HOLD_MS);
  }, { capture: true, passive: true });
  document.addEventListener('pointermove', (e) => { if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) release(); }, { capture: true, passive: true });
  document.addEventListener('pointercancel', release, { capture: true, passive: true });
  document.addEventListener('scroll', () => { scrolledAt = performance.now(); if (press) release(); }, { capture: true, passive: true });
  document.addEventListener('pointerup', () => {
    if (press?.kind === 'label') explain(press.el).catch(() => {});
    release();
  }, { capture: true, passive: true });
  // The end of a long press is no click, and it opens no menu.
  const swallow = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  document.addEventListener('contextmenu', (e) => { if (held) swallow(e); }, { capture: true });
  document.addEventListener('click', (e) => {
    if (held) { held = null; swallow(e); return; }
    // A button does its own work now. A finger that lands just beside one presses it as well.
    const el = elementAt(e.target);
    if (e.isTrusted && el && kindOf(el) !== 'label') { asked++; close(); }
  }, { capture: true });

  // Escape closes only the panel and not the view below it.
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown) { e.stopImmediatePropagation(); close(); } }, { capture: true });
  addEventListener('hashchange', close);
  addEventListener('ppl:view-change', close);
}
