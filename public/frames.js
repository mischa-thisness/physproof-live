// PhysProof Live — Thin DOM Shim for Bare-Metal Rust `ui.wasm` 6-Tier Modular Frame Engine
// All viewport classification, priority folding, 4K 3-col packing, presets & auto-reclaim execute in #![no_std] Rust Wasm.
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);

const ui = await loadUiWasm();
const STORAGE_KEY = 'ppl_frames_v1';
const BUCKET_NAMES = ['narrow', 'laptop', 'wide'];
const TIER_NAMES = ['P0', 'P1', 'P2'];
const PRESET_IDS = { reset: 0, full: 1, focus: 2, audit: 3 };

// Minimal DOM selectors & header anchors only (all layout/priority/4K math lives in Rust `ui.wasm` VIEW_SPECS)
const VIEW_META = {
  riscv: {
    vid: 0, viewId: 'riscv-view', barSel: '#riscv-view .graph-bar', gridSel: '#riscv-view .rv-grid',
    pSel: '#riscv-view .rv-col:not(.rv-right)', sSel: '#riscv-view .rv-right',
    items: [
      ['os-uart', 'UART0'], ['os-disasm', 'DISASSEMBLY'], ['os-superopt', 'SUPEROPT'],
      ['os-gprs', 'GENERAL PURPOSE'], ['os-csrs', 'PRIVILEGED'], ['os-theorems', 'THEOREMS'], ['os-memmap', 'PMP MEMORY'],
    ],
  },
  soc: {
    vid: 1, viewId: 'soc-view', barSel: '#soc-view .soc-bar', gridSel: '#soc-view .soc-grid',
    pSel: '#soc-view .soc-left', sSel: '#soc-view .soc-right',
    items: [
      ['soc-viz', 'SILICON VISUALIZER'], ['soc-wave', 'LOGIC ANALYZER'], ['soc-ledger', 'LEDGER'],
      ['soc-mutants', 'MUTANT'], ['soc-pareto', 'ECP5'], ['soc-proofs', 'NANODA_LIB'], ['soc-landauer', 'LANDAUER'],
    ],
  },
  telemetry: {
    vid: 2, viewId: 'telemetry-view', barSel: '#telemetry-view .tel-cohort-right', gridSel: '#telemetry-view .tel-grid',
    pSel: '#telemetry-view .tel-left', sSel: '#telemetry-view .tel-right',
    items: [
      ['tel-sessions', 'SESSIONS'], ['tel-radar', '#tel-agent-radar'], ['tel-breakdowns', 'BREAKDOWN'],
      ['tel-archive', 'ARCHIVE'], ['tel-inspector', 'INSPECTOR'], ['tel-stream', 'TELEMETRY LOG'], ['tel-wasm', 'WASM ENGINE'],
    ],
  },
  journal: {
    vid: 3, viewId: 'journal-view', barSel: '#journal-view .journal-bar', gridSel: '#journal-view .j-shell',
    items: [
      ['j-eb', '#journal-eb-matrix'], ['j-history', '#journal-history'],
      ['j-threads', '#journal-threads'], ['j-milestones', '#journal-milestones'], ['j-areas', '#journal-areas'],
    ],
  },
  control: {
    vid: 4, viewId: 'control-view', barSel: '#control-view .ctrl-toolbar', gridSel: '#control-view .ctrl-grid',
    pSel: '#control-view .ctrl-left', sSel: '#control-view .ctrl-right',
    items: [
      ['ctrl-phase', 'PHASE'], ['ctrl-osc', 'OSCILLOSCOPE'], ['ctrl-tbl', 'CLOSED-LOOP'],
      ['ctrl-proofs', 'KERNEL'], ['ctrl-ledger', 'LEDGER'], ['ctrl-mlp', 'MLP'],
    ],
  },
  lab: {
    vid: 5, viewId: 'lab-view', barSel: '#lab-view .lab-tb-right', gridSel: '#lab-view .lab-grid', hdrSel: '.lab-card-hdr',
    items: [['lab-p1', 'PANEL 1'], ['lab-p2', 'PANEL 2'], ['lab-p3', 'PANEL 3'], ['lab-p4', 'PANEL 4']],
  },
};

const SVG_NS = 'http://www.w3.org/2000/svg';
function makeFullscreenIcon(isMax) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '12');
  svg.setAttribute('height', '12');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'square');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', isMax
    ? 'M5 1v4H1M9 1v4h4M5 13V9H1M9 13V9h4'
    : 'M1 5V1h4M13 5V1H9M1 9v4h4M13 9v4H9');
  svg.appendChild(p);
  return svg;
}

function loadStore() {
  try {
    const p = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (p && typeof p === 'object') return { narrow: p.narrow || {}, laptop: p.laptop || {}, wide: p.wide || {} };
  } catch (_) {}
  return { narrow: {}, laptop: {}, wide: {} };
}
const saveStore = (s) => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (_) {} };

const DRAWER_IDS = ['live-pane', 'kernel-drawer', 'mod-dossier'];

export function createFrameManager({ getCurrentMode, onFrameStateChange } = {}) {
  const store = loadStore();
  const enhanced = new Set();
  const registry = new Map();
  const lastSig = new Map();
  let maximized = null; // { viewKey, idx }
  let hovered = null; // { viewKey, idx }
  let popEl = null;
  let menuView = null;
  let menuBtn = null;

  // Width left for the page beside any docked drawer (overlays do not count).
  function paneWidth() {
    const ws = document.getElementById('workspace');
    let w = ws?.clientWidth || window.innerWidth || 1440;
    if (!ws?.clientWidth) return w;
    for (const id of DRAWER_IDS) {
      const d = document.getElementById(id);
      if (d && !d.hidden && !/absolute|fixed/.test(getComputedStyle(d).position)) w -= d.offsetWidth;
    }
    return Math.max(320, w);
  }

  // Two widths on purpose: the window picks which saved fold choices apply, the pane decides what folds by default.
  // So opening LIVE folds panels that no longer fit, never overrides a choice, and closing it restores them.
  function solveWasm(viewKey) {
    const cfg = VIEW_META[viewKey];
    const recs = registry.get(viewKey);
    if (!cfg || !recs) return null;
    const vw = window.innerWidth || 1440;
    const drawerOpen = document.getElementById('workspace')?.dataset.drawerOpen === 'true' ? 1 : 0;
    const probe = ui.solve_frames_layout(cfg.vid, vw, drawerOpen, 0, 0, 0, -1);
    const bucket = BUCKET_NAMES[(probe >>> 4) & 0xf] || 'laptop';
    const bStore = store[bucket] || {};
    let foldSet = 0, foldVal = 0, hideMask = 0;
    for (let i = 0; i < recs.length; i++) {
      const bit = 1 << i;
      const isShown = recs[i].frameEl.dataset.shown === 'true'; // a link leads here, so it is open until it is folded by hand
      if (isShown) foldSet |= bit;
      const ov = bStore[recs[i].id];
      if (!ov || isShown) continue;
      if (typeof ov.folded === 'boolean') { foldSet |= bit; if (ov.folded) foldVal |= bit; }
      if (ov.hidden) hideMask |= bit;
    }
    const maxIdx = maximized?.viewKey === viewKey ? maximized.idx : -1;
    const packed = ui.solve_frames_layout(cfg.vid, paneWidth(), drawerOpen, foldSet, foldVal, hideMask, maxIdx);
    const n = (packed >>> 16) & 0xff;
    const states = new Uint8Array(ui.memory.buffer, ui.out_ptr(), n).slice();
    return {
      bucket,
      want3Col: ((packed >>> 8) & 1) === 1,
      colCollapsed: ((packed >>> 9) & 1) === 1,
      states,
    };
  }

  function positionMenu() {
    if (!popEl || popEl.hidden || !menuBtn) return;
    const r = menuBtn.getBoundingClientRect();
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const pw = popEl.offsetWidth || Math.min(300, vw - 24);
    const ph = popEl.offsetHeight || 260;
    const left = Math.max(12, Math.min(vw - pw - 12, Math.round(r.right - pw)));
    const belowTop = Math.round(r.bottom + 6);
    const top = belowTop + ph <= vh - 12 ? belowTop : Math.max(12, Math.round(r.top - ph - 6));
    popEl.style.left = `${left}px`;
    popEl.style.top = `${top}px`;
    popEl.style.right = 'auto';
  }

  function closeMenu(restoreFocus = false) {
    const prevBtn = menuBtn;
    if (popEl) popEl.hidden = true;
    prevBtn?.setAttribute('aria-expanded', 'false');
    menuView = menuBtn = null;
    if (restoreFocus) prevBtn?.focus?.();
  }

  function ensurePopover() {
    if (popEl) return popEl;
    popEl = document.createElement('div');
    popEl.id = 'frames-pop';
    popEl.className = 'frames-pop';
    popEl.setAttribute('role', 'dialog');
    popEl.setAttribute('aria-label', 'Modular frames and layout presets');
    popEl.hidden = true;
    popEl.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(popEl);
    document.addEventListener('click', (e) => {
      if (popEl && !popEl.hidden && !e.target.closest('#frames-pop,.frames-menu-btn')) closeMenu();
    });
    return popEl;
  }

  function wrapHeader(hdrEl, id, idx, viewKey) {
    const parent = hdrEl.parentElement;
    if (!parent || parent.classList.contains('pp-frame')) return null;
    const selfFrame = parent.classList.contains('j-sec') || parent.id === 'tel-agent-radar' || parent.classList.contains('lab-card');
    const bodyEl = document.createElement('div');
    bodyEl.className = 'pp-frame-body';
    let frameEl;
    if (selfFrame) {
      frameEl = parent;
      frameEl.classList.add('pp-frame');
      for (let s = hdrEl.nextElementSibling, n; s; s = n) { n = s.nextElementSibling; bodyEl.appendChild(s); }
      frameEl.appendChild(bodyEl);
    } else {
      frameEl = document.createElement('div');
      frameEl.className = 'pp-frame';
      parent.insertBefore(frameEl, hdrEl);
      frameEl.appendChild(hdrEl);
      for (let s = frameEl.nextElementSibling, n; s && !s.classList.contains('tel-sec-hdr') && !s.classList.contains('pp-frame') && s.id !== 'tel-agent-radar'; s = n) {
        n = s.nextElementSibling;
        bodyEl.appendChild(s);
      }
      frameEl.appendChild(bodyEl);
    }
    frameEl.dataset.frame = id;
    const title = (hdrEl.querySelector('span')?.textContent || id).trim();

    // Append <i>/<button> strictly AFTER first <span> so tips.wasm tooltips.js:208 stays 100% pure
    const right = document.createElement('i');
    right.className = 'f-hdr-right';
    const tierEl = document.createElement('i');
    tierEl.className = 'f-tier-lbl';
    tierEl.dataset.tipKey = 'frames.tier';
    const maxBtn = document.createElement('button');
    maxBtn.type = 'button';
    maxBtn.className = 'f-max-btn';
    maxBtn.appendChild(makeFullscreenIcon(false));
    maxBtn.dataset.tipKey = 'frames.max';
    maxBtn.setAttribute('aria-label', `Fullscreen ${title}`);
    right.append(tierEl, maxBtn);
    hdrEl.appendChild(right);

    const homeParent = frameEl.parentElement;
    const homeOrder = homeParent ? Array.from(homeParent.children).indexOf(frameEl) : idx;
    const rec = { id, idx, title, frameEl, hdrEl, tierEl, maxBtn, homeParent, homeOrder };

    frameEl.addEventListener('mouseenter', () => { hovered = { viewKey, idx }; });
    hdrEl.addEventListener('click', (e) => {
      if (e.target.closest('button, a, input, select')) {
        if (e.target.closest('.f-max-btn')) { e.stopPropagation(); toggleMaximize(viewKey, idx); }
        return;
      }
      const sol = solveWasm(viewKey);
      if (!sol) return;
      const curFolded = ((sol.states[idx] >>> 2) & 1) === 1;
      delete frameEl.dataset.shown;
      store[sol.bucket][id] = { ...(store[sol.bucket][id] || {}), folded: !curFolded };
      saveStore(store);
      applyViewLayout(viewKey);
      if (menuView === viewKey) renderMenu(viewKey);
    });
    return rec;
  }

  function collectHeaders(viewEl, cfg) {
    const hSel = cfg.hdrSel || '.tel-sec-hdr';
    const out = [];
    const seen = new Set();
    const add = (n) => { if (n && !seen.has(n)) { seen.add(n); out.push(n); } };
    const cols = cfg.pSel ? [document.querySelector(cfg.pSel), document.querySelector(cfg.sSel)] : [document.querySelector(cfg.gridSel) || viewEl];
    for (const c of cols) {
      if (!c) continue;
      for (const ch of c.children) {
        if (ch.matches(hSel)) add(ch);
        else if (!cfg.pSel || ch.id === 'tel-agent-radar' || ch.classList.contains('j-sec')) add(ch.querySelector(`:scope > ${hSel}`));
      }
    }
    return out;
  }

  function enhanceView(viewKey) {
    const cfg = VIEW_META[viewKey];
    if (!cfg || enhanced.has(viewKey)) { if (cfg) applyViewLayout(viewKey); return; }
    const viewEl = document.getElementById(cfg.viewId);
    if (!viewEl) return;
    const hdrs = collectHeaders(viewEl, cfg);
    if (!hdrs.length) return;
    enhanced.add(viewKey);

    const hSel = cfg.hdrSel || '.tel-sec-hdr';
    const used = new Set();
    const recs = [];
    // Compute priority tier labels directly from ui.wasm preset mask (`focus` folds all non-P0; `audit` folds P0; phone vs laptop differentiates P1/P2)
    const focusFold = ui.frame_preset_masks(cfg.vid, 2) >>> 16;
    const laptopProbe = ui.solve_frames_layout(cfg.vid, 1400, 0, 0, 0, 0, -1);
    const laptopStates = new Uint8Array(ui.memory.buffer, ui.out_ptr(), (laptopProbe >>> 16) & 0xff).slice();

    for (let i = 0; i < cfg.items.length; i++) {
      const [id, key] = cfg.items[i];
      const hdrEl = key.startsWith('#')
        ? document.querySelector(`${key} > ${hSel}`)
        : hdrs.find((h) => !used.has(h) && (h.querySelector('span')?.textContent || h.textContent || '').toUpperCase().includes(key));
      if (!hdrEl) continue;
      used.add(hdrEl);
      const rec = wrapHeader(hdrEl, id, recs.length, viewKey);
      if (rec) {
        const tierIdx = ((focusFold >>> i) & 1) === 0 ? 0 : ((laptopStates[i] >>> 2) & 1) ? 2 : 1;
        rec.tier = TIER_NAMES[tierIdx];
        rec.frameEl.dataset.frameTier = rec.tier;
        rec.tierEl.textContent = rec.tier;
        recs.push(rec);
      }
    }
    registry.set(viewKey, recs);

    const barEl = cfg.barSel ? document.querySelector(cfg.barSel) : null;
    if (barEl && recs.length && !barEl.querySelector('.frames-menu-btn')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'frames-menu-btn';
      btn.textContent = 'FRAMES ▾';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'frames-pop');
      btn.dataset.tipKey = 'frames.menu';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (menuView === viewKey && popEl && !popEl.hidden) closeMenu(false);
        else {
          const pop = ensurePopover();
          menuView = viewKey;
          menuBtn = btn;
          btn.setAttribute('aria-expanded', 'true');
          renderMenu(viewKey);
          pop.hidden = false;
          positionMenu();
        }
      });
      barEl.appendChild(btn);
    }
    applyViewLayout(viewKey);
  }

  // Some views are their own scroll box, and a maximized frame sits at the top of the content.
  // Start from the top while maximized, and give the reader their place back on exit.
  const heldScroll = new Map();
  function holdViewScroll(viewKey) {
    const viewEl = document.getElementById(VIEW_META[viewKey]?.viewId);
    if (!viewEl || maximized?.viewKey !== viewKey || heldScroll.has(viewKey)) return;
    heldScroll.set(viewKey, viewEl.scrollTop);
    viewEl.style.overflowY = 'hidden';
    viewEl.scrollTop = 0;
  }
  function releaseViewScroll(viewKey) {
    const viewEl = document.getElementById(VIEW_META[viewKey]?.viewId);
    if (!viewEl || maximized?.viewKey === viewKey || !heldScroll.has(viewKey)) return;
    viewEl.style.overflowY = '';
    viewEl.scrollTop = heldScroll.get(viewKey);
    heldScroll.delete(viewKey);
  }

  function applyViewLayout(viewKey) {
    const cfg = VIEW_META[viewKey];
    const recs = registry.get(viewKey);
    if (!cfg || !recs) return;
    const sol = solveWasm(viewKey);
    if (!sol) return;

    const gridEl = cfg.gridSel ? document.querySelector(cfg.gridSel) : null;
    const pCol = cfg.pSel ? document.querySelector(cfg.pSel) : null;
    const sCol = cfg.sSel ? document.querySelector(cfg.sSel) : null;
    let col3 = gridEl ? gridEl.querySelector(':scope > .pp-col-3') : null;

    if (gridEl && pCol && sCol) {
      if (sol.want3Col) {
        if (!col3) { col3 = document.createElement('aside'); col3.className = 'pp-col-3'; gridEl.appendChild(col3); }
        col3.dataset.colEmpty = 'false';
        gridEl.dataset.cols = '3';
        delete gridEl.dataset.colCollapsed;
      } else {
        delete gridEl.dataset.cols;
        if (col3) col3.dataset.colEmpty = 'true';
        if (sol.colCollapsed) gridEl.dataset.colCollapsed = 'true';
        else delete gridEl.dataset.colCollapsed;
      }
    }

    const foldedMap = {};
    const byCol = [[], [], [], []];
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i];
      const st = sol.states[i] || 0;
      const targetCol = st & 3;
      const folded = ((st >>> 2) & 1) === 1;
      const hidden = ((st >>> 3) & 1) === 1;
      const isMax = ((st >>> 4) & 1) === 1;
      rec.frameEl.dataset.folded = String(folded);
      rec.frameEl.dataset.frameHidden = String(hidden);
      rec.frameEl.dataset.maximized = String(isMax);
      if (rec._isMax !== isMax) {
        rec._isMax = isMax;
        rec.maxBtn.replaceChildren(makeFullscreenIcon(isMax));
        rec.maxBtn.setAttribute('aria-label', `${isMax ? 'Exit fullscreen' : 'Fullscreen'} ${rec.title}`);
      }
      foldedMap[rec.id] = folded || hidden;
      if (targetCol > 0) byCol[targetCol].push(rec);
    }

    if (gridEl && pCol && sCol) {
      const colEls = [null, pCol, sCol, col3];
      for (let c = 1; c <= 3; c++) {
        const dest = colEls[c];
        if (!dest || !byCol[c].length) continue;
        if (!sol.want3Col) byCol[c].sort((a, b) => (a.homeParent === b.homeParent ? a.homeOrder - b.homeOrder : a.homeParent === pCol ? -1 : 1));
        for (const r of byCol[c]) dest.appendChild(r.frameEl);
      }
      const sig = `${gridEl.dataset.cols || ''}|${gridEl.dataset.colCollapsed || ''}`;
      if (lastSig.get(viewKey) !== sig) {
        lastSig.set(viewKey, sig);
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
      }
    }

    onFrameStateChange?.(viewKey, foldedMap);
    releaseViewScroll(viewKey);
  }

  function toggleMaximize(viewKey, idx) {
    maximized = maximized?.viewKey === viewKey && maximized.idx === idx ? null : { viewKey, idx };
    holdViewScroll(viewKey);
    applyViewLayout(viewKey);
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  }

  function exitMaximize() {
    if (!maximized) return false;
    const vk = maximized.viewKey;
    maximized = null;
    applyViewLayout(vk);
    requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    return true;
  }

  function applyPreset(viewKey, preset) {
    const cfg = VIEW_META[viewKey];
    const recs = registry.get(viewKey);
    const sol = solveWasm(viewKey);
    if (!cfg || !recs || !sol) return;
    const masks = ui.frame_preset_masks(cfg.vid, PRESET_IDS[preset] ?? 0);
    for (const rec of recs) delete rec.frameEl.dataset.shown;
    const setMask = masks & 0xffff;
    const valMask = masks >>> 16;
    for (let i = 0; i < recs.length; i++) {
      if (preset === 'reset' || ((setMask >>> i) & 1) === 0) delete store[sol.bucket][recs[i].id];
      else store[sol.bucket][recs[i].id] = { folded: ((valMask >>> i) & 1) === 1, hidden: false };
    }
    if (preset === 'reset' && maximized?.viewKey === viewKey) maximized = null;
    saveStore(store);
    applyViewLayout(viewKey);
    if (menuView === viewKey) renderMenu(viewKey);
  }

  function renderMenu(viewKey) {
    const pop = ensurePopover();
    const recs = registry.get(viewKey) || [];
    const sol = solveWasm(viewKey);
    if (!sol) return;
    pop.replaceChildren();

    const hdr = document.createElement('div');
    hdr.className = 'sp-hdr';
    hdr.dataset.tipKey = 'frames.pop_hdr';
    const title = document.createElement('span');
    title.textContent = `FRAMES · ${sol.bucket.toUpperCase()} TIER`;
    const xBtn = document.createElement('button');
    xBtn.type = 'button'; xBtn.className = 'btn btn-xs btn-round'; xBtn.textContent = '✕';
    xBtn.dataset.tipKey = 'frames.close';
    xBtn.addEventListener('click', () => closeMenu(true));
    hdr.append(title, xBtn);

    const presets = document.createElement('div');
    presets.className = 'frames-pop-presets';
    for (const [k, l] of [['full', 'Full'], ['focus', 'Focus P0'], ['audit', 'Audit'], ['reset', 'Reset']]) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn btn-xs'; b.dataset.ctrl = k === 'reset' ? 'ghost' : 'chip'; b.dataset.tipKey = `frames.preset_${k}`; b.textContent = l;
      b.addEventListener('click', () => applyPreset(viewKey, k));
      presets.appendChild(b);
    }

    const list = document.createElement('div');
    list.className = 'frames-pop-list';
    for (let i = 0; i < recs.length; i++) {
      const r = recs[i];
      const st = sol.states[i] || 0;
      const folded = ((st >>> 2) & 1) === 1;
      const hidden = ((st >>> 3) & 1) === 1;
      const row = document.createElement('div'); row.className = 'frames-pop-item';
      const lbl = document.createElement('label');
      lbl.dataset.tipKey = 'frames.toggle';
      const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = !hidden;
      cb.addEventListener('change', () => {
        delete r.frameEl.dataset.shown;
        store[sol.bucket][r.id] = { ...(store[sol.bucket][r.id] || {}), hidden: !cb.checked };
        saveStore(store); applyViewLayout(viewKey); renderMenu(viewKey);
      });
      const txt = document.createElement('span'); txt.textContent = `${r.title} (${r.tier})`;
      lbl.append(cb, txt);
      const fb = document.createElement('button');
      fb.type = 'button'; fb.className = 'btn btn-xs'; fb.dataset.ctrl = 'ghost'; fb.dataset.tipKey = 'frames.fold'; fb.textContent = folded ? 'Unfold' : 'Fold';
      fb.addEventListener('click', () => {
        delete r.frameEl.dataset.shown;
        store[sol.bucket][r.id] = { ...(store[sol.bucket][r.id] || {}), folded: !folded, hidden: false };
        saveStore(store); applyViewLayout(viewKey); renderMenu(viewKey);
      });
      row.append(lbl, fb);
      list.appendChild(row);
    }
    pop.append(hdr, presets, list);
  }

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { for (const vk of enhanced) applyViewLayout(vk); positionMenu(); }, 80);
  });
  // A docked drawer can also change width without a window resize, for example when LIVE shows a second room.
  let lastPaneW = paneWidth();
  const drawerObserver = new ResizeObserver(() => {
    const w = paneWidth();
    if (w === lastPaneW) return;
    lastPaneW = w;
    for (const vk of enhanced) applyViewLayout(vk);
  });
  for (const id of DRAWER_IDS) { const d = document.getElementById(id); if (d) drawerObserver.observe(d); }

  window.addEventListener('ppl:show-frame', () => {
    for (const vk of enhanced) applyViewLayout(vk);
  });

  return {
    enhanceView,
    refreshAll() { for (const vk of enhanced) applyViewLayout(vk); },
    isMenuOpen() { return Boolean(popEl && !popEl.hidden); },
    closeMenu,
    isMaximized() { return Boolean(maximized); },
    exitMaximize,
    focusActiveFrame() {
      const m = getCurrentMode?.();
      const recs = registry.get(m);
      if (!m || !recs?.length) return false;
      if (maximized?.viewKey === m) return exitMaximize();
      const idx = hovered?.viewKey === m ? hovered.idx : Math.max(0, recs.findIndex((r) => r.tier === 'P0'));
      toggleMaximize(m, idx);
      return true;
    },
    toggleRightColumn(viewKey) {
      const m = viewKey || getCurrentMode?.();
      const cfg = VIEW_META[m];
      const recs = registry.get(m);
      const sol = solveWasm(m);
      if (!cfg || !recs || !sol) return false;
      const mask = ui.frame_right_col_mask(cfg.vid, paneWidth());
      if (!mask) return false;
      let allFolded = true;
      for (let i = 0; i < recs.length; i++) if (((mask >>> i) & 1) && ((sol.states[i] >>> 2) & 1) === 0) allFolded = false;
      for (let i = 0; i < recs.length; i++) {
        if (!((mask >>> i) & 1)) continue;
        delete recs[i].frameEl.dataset.shown;
        store[sol.bucket][recs[i].id] = { ...(store[sol.bucket][recs[i].id] || {}), folded: !allFolded, hidden: false };
      }
      saveStore(store); applyViewLayout(m);
      if (menuView === m) renderMenu(m);
      return true;
    },
    resetActiveView() {
      const m = getCurrentMode?.();
      if (m && registry.has(m)) applyPreset(m, 'reset');
    },
  };
}
