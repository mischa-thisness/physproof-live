// PhysProof Live — Narrow-screen navigation (+0 B on app.js, strict CSP).
// Loaded lazily by telemetry.js after first paint, and only at 960px and narrower. It watches the DOM, so app.js needs no hooks.
//  1. Phones: Back closes the open drawer instead of leaving the site.
//  2. Phones: LIVE opened from TELEMETRY returns there when closed, because LIVE covers the whole screen.
//  3. The selected tab stays in view when the tab strip scrolls sideways.

const VIEWS = { graph: '#graph', telemetry: '#telemetry', riscv: '#os', soc: '#soc', journal: '#journal', control: '#control', lab: '#lab', engine: '#engine' };
// Top-most drawer first: Back closes one at a time.
const DRAWERS = [
  ['.lv-drawer', '.lv-drawer button[aria-label="Close Lean source viewer"]'],
  ['#mod-dossier', '#md-close'],
  ['#kernel-drawer', '#kernel-close'],
  ['#live-pane', '#live-close'],
];

const $ = (sel) => document.querySelector(sel);
const isShown = (sel) => { const n = $(sel); return Boolean(n && !n.hidden); };
const currentView = () => Object.keys(VIEWS).find((v) => isShown(`#${v}-view`)) || 'index';

/** URL of the view behind the drawers, without any drawer hash such as #live or #verify. `part` is the open lab, or the open page of CONTROL. */
export function viewUrl(view, hash, part = '') {
  const root = VIEWS[view];
  if (!root) return '/';
  if (hash === root || hash.startsWith(`${root}/`)) return `/${hash}`;
  return part ? `/${root}/${part}` : `/${root}`;
}

let started = false;
export function initPhoneNav() {
  if (started) return;
  started = true;
  const phone = window.matchMedia('(max-width: 767px)');

  // While a drawer is open, the current history entry is one pushed here; the entry under it is `baseUrl`.
  let baseUrl = null;
  let view = currentView();
  let liveShown = isShown('#live-pane');
  let returnTo = null;

  function sync() {
    const prevView = view;
    const wasLive = liveShown;
    view = currentView();
    liveShown = isShown('#live-pane');
    const anyOpen = DRAWERS.some(([sel]) => isShown(sel));

    if (phone.matches && liveShown && !wasLive && prevView === 'telemetry' && view === 'index') returnTo = 'telemetry';
    else if (view !== prevView) returnTo = null;
    if (returnTo && !liveShown) {
      const goBack = !anyOpen && phone.matches;
      returnTo = null;
      if (goBack) { $('#tab-telemetry')?.click(); return; } // the view change calls sync() again
    }

    const open = phone.matches && anyOpen;
    if (open && baseUrl === null) {
      const openUrl = location.href;
      const under = returnTo || view;
      const part = under === 'lab' ? $('.lc-card.active')?.dataset.lab : under === 'control' && isShown('#ctrl-page-training') ? 'training' : '';
      history.replaceState(null, '', viewUrl(under, location.hash, part));
      baseUrl = location.href;
      history.pushState(null, '', openUrl);
    } else if (!open && baseUrl !== null) {
      // Closed by its own button: drop the entry pushed above, unless the page has moved on to another view.
      const unused = location.href === baseUrl;
      baseUrl = null;
      if (unused) history.back();
    }
  }

  window.addEventListener('popstate', () => {
    if (baseUrl === null || location.href !== baseUrl) return;
    baseUrl = null;
    const top = DRAWERS.find(([sel]) => isShown(sel));
    if (top) $(top[1])?.click();
  });

  const shownObserver = new MutationObserver(sync);
  const watch = (node) => node && shownObserver.observe(node, { attributes: true, attributeFilter: ['hidden'] });
  for (const v of Object.keys(VIEWS)) watch($(`#${v}-view`));
  for (const [sel] of DRAWERS) watch($(sel));
  // The source viewer is created the first time it is opened.
  if (!$('.lv-drawer')) {
    const lateObserver = new MutationObserver(() => {
      const viewer = $('.lv-drawer');
      if (!viewer) return;
      lateObserver.disconnect();
      watch(viewer);
      sync();
    });
    lateObserver.observe(document.body, { childList: true });
  }

  const strip = $('.mode-group');
  let shownTab = null;
  const revealTab = () => {
    const tab = strip?.querySelector('.mode-btn.active');
    if (!tab || tab === shownTab) return;
    shownTab = tab;
    if (strip.scrollWidth <= strip.clientWidth) return;
    const t = tab.getBoundingClientRect();
    const s = strip.getBoundingClientRect();
    strip.scrollLeft += t.left + t.width / 2 - (s.left + s.width / 2);
  };
  if (strip) new MutationObserver(() => requestAnimationFrame(revealTab)).observe(strip, { attributes: true, attributeFilter: ['class'], subtree: true });

  sync();
  revealTab();
}
