// Pre-paint direct-hash router + opt-in larger reading size restore (strict CSP external script).
// Runs in <head> before first paint to prevent Index flash and CLS on direct view links (#graph, #soc, #journal, etc.).
(() => {
  const root = document.documentElement;
  try {
    if (localStorage.getItem('ppl_read_lg') === '1') root.classList.add('read-lg');
  } catch {}

  const h = location.hash || '';
  const curScript = document.currentScript;
  const revQ = (() => {
    try {
      const s = curScript && curScript.src ? new URL(curScript.src).search : '';
      return s || '';
    } catch {
      return '';
    }
  })();
  const loadCss = (id, href) => new Promise((res) => {
    if (document.getElementById(id)) { res(); return; }
    const l = document.createElement('link');
    l.id = id;
    l.rel = 'stylesheet';
    l.href = `${href}${revQ}`;
    l.addEventListener('load', res, { once: true });
    l.addEventListener('error', res, { once: true });
    document.head.appendChild(l);
  });

  // app.js opens the pane of #verify or #live-soc beside the table, takes the figures away under it on phones, and folds them elsewhere, often after the first paint.
  // The page has this shape from the start, until app.js sets `hidden` on the element, or 5 s at the most.
  const holdUntilHiddenChanges = (key, id, value = '') => {
    root.dataset[key] = value;
    const observer = new MutationObserver((records) => { if (records.some((r) => r.target.id === id)) release(); });
    const timer = setTimeout(() => release(), 5000);
    const release = () => { observer.disconnect(); clearTimeout(timer); delete root.dataset[key]; };
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
  };
  if (h === '#verify' || h.startsWith('#verify/')) {
    holdUntilHiddenChanges('preVerify', 'kernel-drawer');
    loadCss('kernel-css-link', '/kernel.css');
    loadCss('metal-soc-css-link', '/metal_soc.css');
  } else if (/^#live(-physproof|-lean-os|-soc)?$/.test(h)) holdUntilHiddenChanges('preLive', 'live-pane', 'room');
  else if (!h && !location.search && window.innerWidth >= 1024) {
    // The start page is the index with the PhysProof feed beside it, where both have room. A narrower one has only the index.
    root.dataset.home = '';
    holdUntilHiddenChanges('preLive', 'live-pane', 'room');
  }
  try {
    const saved = localStorage.getItem('ppl_hud_collapsed');
    if (saved === '1' || (saved === null && window.innerWidth <= 1440)) holdUntilHiddenChanges('preHud', 'hud-compact');
  } catch {}

  let mode = '';
  let labSub = '';
  if (h === '#graph') mode = 'graph';
  else if (h === '#journal' || h.startsWith('#journal/')) mode = 'journal';
  else if (h === '#os' || h === '#riscv') mode = 'riscv';
  else if (h === '#soc' || h.startsWith('#soc/')) mode = 'soc';
  else if (h === '#control') mode = 'control';
  else if (h === '#engine' || h.startsWith('#engine/')) mode = 'engine';
  else if (h === '#quality' || h.startsWith('#quality/')) mode = 'quality';
  else if (h === '#telemetry' || h.startsWith('#telemetry/')) mode = 'telemetry';
  else if (h === '#lab' || h.startsWith('#lab/')) {
    mode = 'lab';
    labSub = h.length > 5 ? h.slice(5) : '';
  }

  let cssReady = Promise.resolve();
  if (mode) {
    root.dataset.preRoute = mode;
    root.dataset.preHydrating = mode;

    const cssByMode = {
      graph: [['graph-css-link', '/graph.css']],
      journal: [['journal-css-link', '/journal.css'], ['viz-kit-css-link', '/viz_kit.css']],
      riscv: [['riscv-css-link', '/riscv.css']],
      soc: [['riscv-css-link', '/riscv.css'], ['metal-soc-css-link', '/metal_soc.css']],
      control: [['control-css-link', '/control.css']],
      engine: [['engine-css-link', '/engine.css']],
      quality: [['quality-css-link', '/quality.css']],
      telemetry: [['tel-viz-css-link', '/telemetry_viz.css'], ['viz-kit-css-link', '/viz_kit.css']],
      lab: [['lab-css-link', '/lab.css']],
    };
    const subCss = {
      sweep: ['lab-sweep-css-link', '/lab_sweep.css'],
      gap: ['lab-gap-css-link', '/lab_gap.css'],
      zeta: ['lab-zeta-css-link', '/lab_zeta.css'],
      pi: ['lab-pi-css-link', '/lab_pi.css'],
      quest: ['lab-quest-css-link', '/lab_quest.css'],
      silicon: ['lab-silicon-css-link', '/lab_silicon.css'],
      v2: ['lab-v2-css-link', '/lab_v2.css'],
      omnibus: ['lab-v2-css-link', '/lab_v2.css'],
      campaigns: ['lab-v2-css-link', '/lab_v2.css'],
      bridges: ['lab-v2-css-link', '/lab_v2.css'],
      micro_labs: ['lab-v2-css-link', '/lab_v2.css'],
      telemetry: ['lab-v2-css-link', '/lab_v2.css'],
    };
    const list = [...(cssByMode[mode] || [])];
    if (mode === 'lab' && subCss[labSub]) list.push(subCss[labSub]);

    const waits = list.map(([id, href]) => loadCss(id, href));
    cssReady = Promise.race([
      Promise.all(waits),
      new Promise((res) => setTimeout(res, 650)),
    ]);

    // Fail-safe reveal so a broken network can never leave the view hidden
    const failSafe = setTimeout(() => {
      delete root.dataset.preRoute;
      delete root.dataset.preHydrating;
    }, 1800);

    window.__pplRouteReady = (readyMode) => {
      if (!root.dataset.preHydrating) return;
      if (readyMode && readyMode !== 'index' && readyMode !== root.dataset.preRoute) return;
      cssReady.then(() => {
        clearTimeout(failSafe);
        delete root.dataset.preRoute;
        const finish = () => { delete root.dataset.preHydrating; };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(finish);
        else finish();
      });
    };
  }

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('reading-size-toggle');
    if (!btn) return;
    const sync = () => {
      const on = root.classList.contains('read-lg');
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      btn.textContent = on ? 'LARGE' : 'DEFAULT';
      btn.classList.toggle('active', on);
    };
    sync();
    btn.addEventListener('click', () => {
      const next = !root.classList.contains('read-lg');
      root.classList.toggle('read-lg', next);
      try { localStorage.setItem('ppl_read_lg', next ? '1' : '0'); } catch {}
      sync();
      window.dispatchEvent(new Event('resize'));
    });
  }, { once: true });
})();
