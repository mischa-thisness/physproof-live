// The two pages of CONTROL: the controllers at #control and the live training at #control/training.
// The address says which page is shown. Each page brings its own code, so a link to the training doesn't wait for control.wasm or the proofs.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const ADDRESS = { controllers: '#control', training: '#control/training' };

/** The page that an address leads to. Every other address under #control leads to the controllers. */
export const pageAt = (hash) => (hash === ADDRESS.training ? 'training' : 'controllers');

function ensureControlCss() {
  if (document.getElementById('control-css-link')) return;
  const link = document.createElement('link');
  link.id = 'control-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/control.css');
  document.head.appendChild(link);
}

export async function mountControlPages(rootEl, opts = {}) {
  ensureControlCss();
  const q = (id) => rootEl.querySelector(`#${id}`);
  const runningEl = q('ctrl-tab-training-run');
  let shown = '', away = false, folded = false;

  const pages = {
    controllers: {
      load: async () => (await import(assetUrl('./control_ui.js'))).mountControlLab(rootEl, opts),
      sync: (view, isShown) => view.setPaused(away || folded || !isShown),
      failed: (text) => { q('ctrl-status').textContent = `CONTROL ERR: ${text}`; },
    },
    training: {
      load: async () => {
        const { mountControlTrain } = await import(assetUrl('./control_train.js'));
        q('ctrl-page-training').replaceChildren();
        const view = mountControlTrain(q('ctrl-page-training'), {
          shown: shown === 'training',
          onRunning: (text) => { runningEl.textContent = text; runningEl.hidden = !text; },
        });
        await view.ready;
        return view;
      },
      // It keeps listening behind the controllers, because its tab says whether something is running.
      sync: (view, isShown) => { view.setShown(isShown); view.setPaused(away); },
      failed: (text) => { q('ctrl-page-training').textContent = `TRAINING ERR: ${text}`; },
    },
  };
  for (const [name, page] of Object.entries(pages)) Object.assign(page, { box: q(`ctrl-page-${name}`), tab: q(`ctrl-tab-${name}`), top: 0 });

  const syncPage = (name) => { const { view, sync } = pages[name]; if (view) sync(view, name === shown); };
  /** Loads a page unless it is there already. A page that failed is tried again the next time. */
  const load = (name) => {
    const page = pages[name];
    if (page.view) return Promise.resolve();
    return (page.loading ||= page.load()
      .then((view) => { page.view = view; syncPage(name); }, (e) => page.failed(e.message || e))
      .finally(() => { page.loading = null; }));
  };

  function show(name) {
    if (name !== shown) {
      if (shown) pages[shown].top = rootEl.scrollTop;
      shown = name;
      for (const [key, { box, tab }] of Object.entries(pages)) {
        box.hidden = key !== name;
        if (key === name) tab.setAttribute('aria-current', 'page');
        else tab.removeAttribute('aria-current');
      }
      rootEl.scrollTop = pages[name].top;
      for (const key of Object.keys(pages)) syncPage(key);
    }
    return load(name);
  }
  // app.js sends this after every change of the address. A drawer has an address of its own, and the page behind it stays.
  window.addEventListener('ppl:view-change', () => { if (/^#control(?:\/|$)/.test(location.hash)) show(pageAt(location.hash)); });

  await show(pageAt(location.hash));
  load('training');

  return {
    /** While another view is open, nothing moves and nothing listens. */
    setPaused(next) {
      away = Boolean(next);
      for (const key of Object.keys(pages)) syncPage(key);
      if (!away) load(shown);
    },
    /** Both pictures of the controllers are folded, so their simulation rests. */
    setFolded(next) { folded = Boolean(next); syncPage('controllers'); },
    /** The address of the page that is open. */
    address: () => ADDRESS[shown],
  };
}
