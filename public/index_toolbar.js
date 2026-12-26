// PhysProof Live — Strictly Lazy INDEX Toolbar Popovers & Concept/Synonym Search Engine
// Loaded on first interaction with Area, Vendor, or Search (+0 B cold boot, strict CSP: zero inline styles/innerHTML).

const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensureToolbarCss() {
  if (typeof document === 'undefined' || document.getElementById('idx-tb-css-link')) return;
  const link = document.createElement('link');
  link.id = 'idx-tb-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/index_toolbar.css');
  document.head.appendChild(link);
}

export const AREA_GLYPHS = Object.freeze({
  All: '#ag-all',
  Physics: '#ag-physics',
  Foundations: '#ag-foundations',
  ThirdParty: '#ag-thirdparty',
  Analysis: '#ag-analysis',
  Validation: '#ag-validation',
  Targets: '#ag-targets',
  Algebra: '#ag-algebra',
  Geometry: '#ag-geometry',
  'vendor/EllipticPdes': '#ag-elliptic',
  QuantumInfo: '#ag-quantum',
  Util: '#ag-util',
  Combinatorics: '#ag-combinatorics',
  Mathlib: '#ag-mathlib',
  NumberTheory: '#ag-numbertheory',
  Wheeler: '#ag-wheeler',
  Topology: '#ag-topology',
  '(Root)': '#ag-root',
  Axioms: '#ag-axioms',
  CategoryTheory: '#ag-category',
  Computable: '#ag-computable',
  'vendor/openai-math': '#ag-openai',
  'vendor/openai-pi-exponent': '#ag-pi',
  'vendor/os-reconstruction': '#ag-physics',
  'vendor/gaussian-field': '#ag-physics',
  'lake/TauCeti': '#ag-tauceti',
  'lake/Mathlib': '#ag-mathlib',
});

export function areaGlyphId(name) {
  return AREA_GLYPHS[name] || '#ag-all';
}

export const VENDOR_SPECS = Object.freeze([
  { key: 'vendor/openai-math', label: 'OpenAI Math', sub: 'vendor/openai-math · Apache-2.0', glyph: '#ag-openai', lazy: true },
  { key: 'vendor/openai-pi-exponent', label: 'OpenAI π-Exp', sub: 'vendor/openai-pi-exponent · Apache-2.0', glyph: '#ag-pi', lazy: true },
  { key: 'vendor/os-reconstruction', label: 'OS Reconstruction', sub: 'vendor/os-reconstruction · adapted · Apache-2.0', glyph: '#ag-physics', lazy: true },
  { key: 'vendor/gaussian-field', label: 'Gaussian Field', sub: 'vendor/gaussian-field · adapted · Apache-2.0', glyph: '#ag-physics', lazy: true },
  { key: 'lake/Mathlib', label: 'Mathlib (imported)', sub: 'leanprover-community/mathlib4 · v4.37.0', glyph: '#ag-mathlib', lazy: true },
  { key: 'lake/TauCeti', label: 'TauCeti (imported)', sub: 'TauCetiProject/TauCeti · v4.37.0', glyph: '#ag-tauceti', lazy: true },
  { key: 'ThirdParty', label: 'DeepMind', sub: 'PhysProof.ThirdParty.DeepMind · core', glyph: '#ag-thirdparty', lazy: false },
  { key: 'vendor/EllipticPdes', label: 'EllipticPDE', sub: 'vendor/elliptic-pde · core Apache-2.0', glyph: '#ag-elliptic', lazy: false },
]);

function mkSvg(href, cls = 'idx-ag-ico') {
  const s = document.createElementNS(SVG_NS, 'svg');
  s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(SVG_NS, 'use');
  u.setAttribute('href', href);
  s.appendChild(u);
  return s;
}

export function createIndexToolbar(api) {
  let areaPop = null;
  let vendorPop = null;
  let wired = false;

  const closeAll = (restore = false) => {
    const aWas = areaPop && !areaPop.hidden;
    const vWas = vendorPop && !vendorPop.hidden;
    if (areaPop) areaPop.hidden = true;
    if (vendorPop) vendorPop.hidden = true;
    api.areaBtn?.setAttribute('aria-expanded', 'false');
    api.vendorBtn?.setAttribute('aria-expanded', 'false');
    if (restore && aWas) api.areaBtn?.focus?.();
    else if (restore && vWas) api.vendorBtn?.focus?.();
  };

  function wireGlobal() {
    if (wired) return;
    wired = true;
    document.addEventListener('click', (e) => {
      if (areaPop && !areaPop.hidden && !e.target.closest?.('#area-wrap')) {
        areaPop.hidden = true;
        api.areaBtn?.setAttribute('aria-expanded', 'false');
      }
      if (vendorPop && !vendorPop.hidden && !e.target.closest?.('#vendor-wrap')) {
        vendorPop.hidden = true;
        api.vendorBtn?.setAttribute('aria-expanded', 'false');
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && ((areaPop && !areaPop.hidden) || (vendorPop && !vendorPop.hidden))) {
        e.preventDefault();
        e.stopPropagation();
        closeAll(true);
      }
    });
  }

  function renderAreaMenu() {
    if (!areaPop) return;
    const state = api.getState();
    const frag = document.createDocumentFragment();
    const mkRow = (val, name, count, glyph) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = state.areaFilter === val ? 'idx-pop-item active' : 'idx-pop-item';
      b.dataset.tipKey = 'idx.area_pop.item';
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', state.areaFilter === val ? 'true' : 'false');
      const nm = document.createElement('span');
      nm.className = 'idx-pop-name';
      nm.textContent = name;
      const cnt = document.createElement('span');
      cnt.className = 'idx-pop-cnt';
      cnt.textContent = api.fmtNum(count);
      b.append(mkSvg(glyph, 'idx-ag-ico'), nm, cnt);
      b.addEventListener('click', () => {
        api.selectArea(val);
        closeAll(true);
      });
      return b;
    };

    const hdr = document.createElement('div');
    hdr.className = 'idx-pop-hdr';
    hdr.dataset.tipKey = 'idx.area_pop.hdr';
    const hSp = document.createElement('span');
    hSp.textContent = `CORPUS AREAS (${state.coreAreas.length})`;
    hdr.appendChild(hSp);
    frag.appendChild(hdr);

    const list = document.createElement('div');
    list.className = 'idx-pop-list';
    list.setAttribute('role', 'listbox');
    list.appendChild(mkRow(-1, 'All areas', state.totalVisibleModules, '#ag-all'));
    for (const a of state.coreAreas) {
      list.appendChild(mkRow(a.id, a.name, a.count, areaGlyphId(a.name)));
    }
    if (state.vendorAreas.length) {
      const sep = document.createElement('div');
      sep.className = 'idx-pop-sep';
      sep.dataset.tipKey = 'idx.area_pop.sep';
      sep.textContent = 'ACTIVE VENDORS';
      list.appendChild(sep);
      for (const va of state.vendorAreas) {
        list.appendChild(mkRow(state.vendorAreaBase + va.id, va.name, va.count, areaGlyphId(va.name)));
      }
    }
    frag.appendChild(list);
    areaPop.replaceChildren(frag);
  }

  function renderVendorMenu() {
    if (!vendorPop) return;
    const st = api.getState();
    const frag = document.createDocumentFragment();

    const hdr = document.createElement('div');
    hdr.className = 'idx-pop-hdr';
    hdr.dataset.tipKey = 'idx.vendor_pop.hdr';
    const title = document.createElement('span');
    title.textContent = st.vendorLoading ? 'VENDORS · LOADING /vendor.bin…' : 'EXTERNAL & VENDORED PACKAGES';
    const acts = document.createElement('span');
    acts.className = 'idx-pop-acts';
    const mkAct = (lbl, fn, active = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = active ? 'btn btn-xs active' : 'btn btn-xs';
      b.dataset.tipKey = `idx.vendor_pop.${lbl.toLowerCase()}`;
      b.textContent = lbl;
      b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); renderVendorMenu(); });
      return b;
    };
    acts.append(
      mkAct('ALL', () => api.setAllVendors(true)),
      mkAct('ONLY', () => api.toggleVendorOnly(), st.vendorOnly),
      mkAct('NONE', () => api.setAllVendors(false)),
    );
    hdr.append(title, acts);
    frag.appendChild(hdr);

    const list = document.createElement('div');
    list.className = 'idx-pop-list';
    for (const spec of VENDOR_SPECS) {
      const count = st.vendorCounts[spec.key];
      const checked = st.selectedVendors.has(spec.key);
      const isSolo = st.soloVendorKey === spec.key;

      const row = document.createElement('div');
      row.className = checked || isSolo ? 'idx-vrow is-on' : 'idx-vrow';

      const mainBtn = document.createElement('button');
      mainBtn.type = 'button';
      mainBtn.className = 'idx-vrow-main';
      mainBtn.setAttribute('aria-pressed', checked ? 'true' : 'false');
      mainBtn.dataset.tipKey = 'idx.vendor_toggle';
      mainBtn.dataset.tipLive = `${spec.label} (${spec.sub})`;

      const chk = document.createElement('span');
      chk.className = checked ? 'idx-chk is-on' : 'idx-chk';
      chk.textContent = checked ? '✓' : '';

      const meta = document.createElement('span');
      meta.className = 'idx-vrow-txt';
      const nm = document.createElement('span');
      nm.className = 'idx-pop-name';
      nm.textContent = spec.label;
      const sub = document.createElement('span');
      sub.className = 'idx-vrow-sub';
      sub.textContent = spec.sub;
      meta.append(nm, sub);

      const cnt = document.createElement('span');
      cnt.className = 'idx-pop-cnt';
      cnt.textContent = count > 0 || (count === 0 && !spec.lazy) ? api.fmtNum(count) : spec.lazy ? 'lazy' : '—';

      mainBtn.append(chk, mkSvg(spec.glyph, 'idx-ag-ico'), meta, cnt);
      mainBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        api.toggleVendorKey(spec.key);
        renderVendorMenu();
      });

      const soloBtn = document.createElement('button');
      soloBtn.type = 'button';
      soloBtn.className = isSolo ? 'btn btn-xs idx-solo active' : 'btn btn-xs idx-solo';
      soloBtn.textContent = 'SOLO';
      soloBtn.dataset.tipKey = 'idx.vendor_solo';
      soloBtn.dataset.tipLive = `Solo ${spec.label}`;
      soloBtn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        api.soloVendorKey(spec.key);
        renderVendorMenu();
      });

      row.append(mainBtn, soloBtn);
      list.appendChild(row);
    }
    frag.appendChild(list);

    const foot = document.createElement('div');
    foot.className = 'idx-pop-foot';
    foot.dataset.tipKey = 'idx.vendor_pop.foot';
    foot.textContent = 'Lazy packages load from /vendor.bin (+0 B cold boot). Core packages (DeepMind, EllipticPDE) are always indexed.';
    frag.appendChild(foot);

    vendorPop.replaceChildren(frag);
  }

  function toggleArea() {
    ensureToolbarCss();
    wireGlobal();
    if (!areaPop) {
      areaPop = document.createElement('div');
      areaPop.id = 'area-pop';
      areaPop.className = 'idx-pop idx-pop-area';
      areaPop.hidden = true;
      areaPop.setAttribute('role', 'dialog');
      areaPop.setAttribute('aria-label', 'Select corpus area');
      api.areaWrap?.appendChild(areaPop);
    }
    const open = areaPop.hidden;
    closeAll(false);
    if (open) {
      renderAreaMenu();
      areaPop.hidden = false;
      api.areaBtn?.setAttribute('aria-expanded', 'true');
      areaPop.querySelector('.idx-pop-item.active, .idx-pop-item')?.focus?.();
    }
  }

  function toggleVendor() {
    ensureToolbarCss();
    wireGlobal();
    if (!vendorPop) {
      vendorPop = document.createElement('div');
      vendorPop.id = 'vendor-pop';
      vendorPop.className = 'idx-pop idx-pop-vendor';
      vendorPop.hidden = true;
      vendorPop.setAttribute('role', 'dialog');
      vendorPop.setAttribute('aria-label', 'Select vendored and upstream packages');
      api.vendorWrap?.appendChild(vendorPop);
    }
    const open = vendorPop.hidden;
    closeAll(false);
    if (open) {
      api.ensureVendorCounts?.();
      renderVendorMenu();
      vendorPop.hidden = false;
      api.vendorBtn?.setAttribute('aria-expanded', 'true');
    }
  }

  const smPill = document.getElementById('search-mode-pill');
  const sgBtn = document.getElementById('search-graph-btn');
  let lastRayLabel = '';
  let lastRayPaths = [];
  if (sgBtn && !sgBtn._rayWired) {
    sgBtn._rayWired = true;
    sgBtn.addEventListener('click', () => {
      if (lastRayPaths.length) api.isolateGraph?.(lastRayPaths, lastRayLabel);
    });
  }
  const mfpWhatIf = document.getElementById('mfp-whatif-btn');
  if (mfpWhatIf && !mfpWhatIf._wired) {
    mfpWhatIf._wired = true;
    mfpWhatIf.addEventListener('click', () => { api.closeMoreFilters?.(); api.openWhatIf?.(); });
  }
  const mfpGradZero = document.getElementById('mfp-grad-zero');
  if (mfpGradZero && !mfpGradZero._wired) {
    mfpGradZero._wired = true;
    mfpGradZero.addEventListener('click', () => { api.closeMoreFilters?.(); api.filterGrad?.('zero'); });
  }
  const mfpGradNear = document.getElementById('mfp-grad-near');
  if (mfpGradNear && !mfpGradNear._wired) {
    mfpGradNear._wired = true;
    mfpGradNear.addEventListener('click', () => { api.closeMoreFilters?.(); api.filterGrad?.('near'); });
  }

  function syncSearchChrome({ hq, wasmTier, outCount, rawQuery, coreMatchedPaths }) {
    if (smPill) {
      if (hq?.expanded && hq.labels?.length && outCount > 0) {
        smPill.textContent = `~ ${hq.labels.slice(0, 2).join(', ')}`;
        smPill.removeAttribute('title');
        smPill.dataset.tipKey = 'idx.search_hybrid';
        smPill.dataset.tipLive = hq.typoCorrected ? 'Typo recovered + synonym cluster expansion' : 'Synonym cluster expansion';
        smPill.hidden = false;
      } else if (wasmTier === 2 && outCount > 0) {
        smPill.textContent = '≈ fuzzy';
        smPill.removeAttribute('title');
        smPill.dataset.tipKey = 'idx.search_fuzzy';
        delete smPill.dataset.tipLive;
        smPill.hidden = false;
      } else {
        smPill.hidden = true;
      }
    }
    if (sgBtn) {
      const qTrim = String(rawQuery || '').trim();
      const paths = Array.isArray(coreMatchedPaths) ? coreMatchedPaths : [];
      if (qTrim && paths.length >= 1 && paths.length <= 600) {
        const tag = hq?.expanded && hq.labels?.length ? `~ ${hq.labels[0]}` : wasmTier === 2 ? `≈ ${qTrim}` : qTrim.slice(0, 18);
        lastRayLabel = `Ray: ${tag} (${paths.length})`;
        lastRayPaths = paths;
        sgBtn.textContent = `⌖ GRAPH (${paths.length})`;
        sgBtn.removeAttribute('title');
        sgBtn.dataset.tipLive = `${paths.length} matched modules`;
        sgBtn.hidden = false;
        ensureToolbarCss();
      } else {
        lastRayPaths = [];
        sgBtn.hidden = true;
      }
    }
  }

  return {
    toggleArea,
    toggleVendor,
    syncSearchChrome,
    refresh() {
      if (areaPop && !areaPop.hidden) renderAreaMenu();
      if (vendorPop && !vendorPop.hidden) renderVendorMenu();
    },
    closeAll,
    isOpen: () => Boolean((areaPop && !areaPop.hidden) || (vendorPop && !vendorPop.hidden)),
  };
}

function svgNode(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
  return n;
}

function mountHudViz(el, containerId, svg, captionText) {
  const box = el(containerId);
  if (!box) return;
  const cap = document.createElement('span');
  cap.className = 'hud-viz-cap';
  cap.textContent = captionText;
  box.replaceChildren(svg, cap);
}

export function renderEngineHudViz({ el, searchLatencyHist, coldBootMsLast, meta }) {
  const box = el('hud-viz-engine');
  if (!box) return;
  const W = 96, H = 23;
  const svg = svgNode('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  svg.appendChild(svgNode('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
  const samples = searchLatencyHist.map((us) => Math.max(10, Math.min(2000, us))); // one slow search must not flatten the line
  const maxV = Math.max(120, ...samples);
  if (samples.length === 1) {
    const bw = 6, h = Math.max(3, Math.round((samples[0] / maxV) * (H - 4)));
    svg.appendChild(svgNode('rect', { x: W - bw - 2, y: H - 1 - h, width: bw, height: h, class: 'hsvg-bar-live' }));
  } else if (samples.length) {
    const pts = [], n = samples.length;
    for (let i = 0; i < n; i++) {
      pts.push([+(2 + ((W - 4) * i) / (n - 1)).toFixed(1), +(H - 2 - ((H - 5) * samples[i]) / maxV).toFixed(1)]);
    }
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    svg.append(
      svgNode('path', { d: `${lineD} L${pts[n - 1][0]} ${H - 1} L${pts[0][0]} ${H - 1} Z`, class: 'hsvg-area-live' }),
      svgNode('path', { d: lineD, class: 'hsvg-line-live' }),
      svgNode('circle', { cx: pts[n - 1][0], cy: pts[n - 1][1], r: 2, class: 'hsvg-dot-live' }),
    );
  }
  const bootTxt = `boot ${coldBootMsLast > 0 ? `${coldBootMsLast.toFixed(0)}ms` : '—'}`;
  const cores = meta?.trust_contracts?.repos?.live?.live_actuals?.wasm_cores;
  mountHudViz(el, 'hud-viz-engine', svg, `${bootTxt} · ${cores ?? '—'} wasm cores`);
}

// Widths of a stacked bar: every non-zero slice gets at least `min`, the others share the rest, and the sum is exactly `W`.
export function stackWidths(vals, W, min = 2) {
  const out = vals.map(() => 0);
  let rest = vals.map((v, i) => [v, i]).filter(([v]) => v > 0), room = W;
  const floor = Math.min(min, W / Math.max(1, rest.length));
  for (;;) {
    const sum = rest.reduce((a, [v]) => a + v, 0), small = rest.filter(([v]) => (room * v) / sum < floor);
    if (!small.length) { for (const [v, i] of rest) out[i] = (room * v) / sum; return out; }
    for (const [, i] of small) out[i] = floor;
    room -= floor * small.length;
    rest = rest.filter((r) => !small.includes(r));
  }
}

// The bar as drawn: `slices` is [[value, class], …]. Each slice starts exactly where the one before ends.
export function stackSlices(slices, W) {
  const widths = stackWidths(slices.map(([val]) => val), W), r1 = (v) => +v.toFixed(1), out = [];
  let cx = 0;
  slices.forEach(([val, cls], i) => {
    if (!val) return;
    out.push({ x: r1(cx), y: 1, width: r1(r1(cx + widths[i]) - r1(cx)), class: cls });
    cx += widths[i];
  });
  return out;
}

export function renderHudMicroViz({ el, wasmInstance, wasmMemory, meta, proofMap, fmtCompactNum, searchLatencyHist, coldBootMsLast }) {
  if (!wasmInstance?.exports?.compute_hud_viz || !wasmMemory) return;
  const nProjRaw = wasmInstance.exports.compute_hud_viz();
  if (!nProjRaw) return;
  const nProj = Math.max(1, nProjRaw), hv = new Uint32Array(wasmMemory.buffer, wasmInstance.exports.hud_viz_ptr(), 128), W = 96, H = 23;
  const mkSvg = (grid = true) => {
    const s = svgNode('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
    if (grid) s.appendChild(svgNode('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    return s;
  };
  const [medLoc, medDepth, p90Depth, medHop, permGaps, guarded, stdOnly, ndCnt, axUnsafe, recent14, totalRev] =
    [hv[16], hv[31], hv[80], hv[81], hv[46], hv[82], hv[83], hv[84], hv[85], hv[86], hv[87]];
  {
    const B = 16, svg = mkSvg(), pts = []; let maxB = 1;
    for (let i = 0; i < B; i++) if (hv[89 + i] > maxB) maxB = hv[89 + i];
    for (let i = 0; i < B; i++) pts.push([+(1 + ((W - 2) * i) / (B - 1)).toFixed(1), +(H - 2 - ((H - 4) * Math.sqrt(hv[89 + i] / maxB))).toFixed(1)]);
    const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
    svg.append(svgNode('path', { d: `${lineD} L${W - 1} ${H - 1} L1 ${H - 1} Z`, class: 'hsvg-area-live' }), svgNode('path', { d: lineD, class: 'hsvg-line-live' }), svgNode('circle', { cx: pts[B - 1][0], cy: pts[B - 1][1], r: 1.8, class: 'hsvg-dot-live' }));
    mountHudViz(el, 'hud-viz-mods', svg, `${recent14} active ≤14d · ${fmtCompactNum(totalRev)} commits`);
  }
  {
    const areas = []; let fullPure = 0;
    for (let a = 0; a < 32; a++) {
      const pk = hv[47 + a], total = pk & 0xffff;
      if (!total) continue;
      const pure = pk >>> 16;
      if (pure === total) fullPure++;
      areas.push({ total, pure });
    }
    areas.sort((a, b) => b.total - a.total);
    const top = areas.slice(0, 10), svg = mkSvg(), slotW = W / Math.max(1, top.length), bw = Math.max(4, slotW - 2.4).toFixed(1);
    top.forEach((st, i) => {
      const x = +(i * slotW + 1.2).toFixed(1), fullH = H - 3, pureH = Math.max(1, Math.round(fullH * (st.total > 0 ? st.pure / st.total : 0))), taintH = Math.max(0, fullH - pureH);
      if (taintH > 0) svg.appendChild(svgNode('rect', { x, y: 1, width: bw, height: taintH, class: 'hsvg-bar-sorry-dim' }));
      svg.appendChild(svgNode('rect', { x, y: 1 + taintH, width: bw, height: pureH, class: 'hsvg-bar-pure' }));
    });
    mountHudViz(el, 'hud-viz-pure', svg, `${fullPure}/${areas.length} areas 100% pure`);
  }
  const mkBars = (off, n, pad, useSqrt, clsFn) => {
    const svg = mkSvg(), slotW = W / n, bw = Math.max(3, slotW - pad).toFixed(1);
    let maxV = 1;
    for (let i = 0; i < n; i++) if (hv[off + i] > maxV) maxV = hv[off + i];
    for (let i = 0; i < n; i++) {
      const v = hv[off + i]; if (!v) continue;
      const bh = Math.max(2, Math.round((H - 3) * (useSqrt ? Math.sqrt(v / maxV) : v / maxV)));
      svg.appendChild(svgNode('rect', { x: +(i * slotW + pad / 2).toFixed(1), y: H - 1 - bh, width: bw, height: bh, class: clsFn(i) }));
    }
    return svg;
  };
  mountHudViz(el, 'hud-viz-sorry', mkBars(32, 8, 2, true, (i) => (i === 0 ? 'hsvg-bar-sorry' : 'hsvg-bar-sorry-dim')), `${permGaps} perm · med ${medHop} hops`);
  {
    const wasmCnt = proofMap?.size || 0, guardPct = Math.round((100 * guarded) / nProj), svg = mkSvg(false);
    const slices = [[guarded, 'hsvg-bar-pure'], [stdOnly, 'hsvg-bar-muted'], [ndCnt, 'hsvg-bar-sorry'], [axUnsafe, 'hsvg-bar-ax']];
    for (const slice of stackSlices(slices, W)) svg.appendChild(svgNode('rect', { ...slice, height: 5 }));
    const barSpecs = [[guarded, 'hsvg-bar-pure'], [stdOnly, 'hsvg-bar'], [wasmCnt, 'hsvg-bar-live'], [ndCnt + axUnsafe, 'hsvg-bar-ax']];
    const maxLog = Math.log2(nProj + 1), slotW = W / barSpecs.length;
    barSpecs.forEach(([val, cls], i) => {
      const bh = val > 0 ? Math.max(2, Math.round(((H - 9) * Math.log2(val + 1)) / maxLog)) : 1;
      svg.appendChild(svgNode('rect', { x: (i * slotW + 2).toFixed(1), y: H - 1 - bh, width: (slotW - 4).toFixed(1), height: bh, class: cls }));
    });
    svg.appendChild(svgNode('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    mountHudViz(el, 'hud-viz-axioms', svg, `${guardPct}% guarded${wasmCnt ? ` · ${wasmCnt} wasm` : ''}`);
  }
  const thmPct = Math.round((100 * meta?.stats?.total_theorems) / meta?.stats?.total_decls);
  mountHudViz(el, 'hud-viz-decls', mkBars(0, 16, 1.4, false, (i) => (i >= 10 ? 'hsvg-bar-live' : 'hsvg-bar')), `${Number.isFinite(thmPct) ? thmPct : '—'}% theorems · med ${medLoc} LOC`);
  mountHudViz(el, 'hud-viz-pillars', mkBars(18, 12, 1.6, true, () => 'hsvg-bar-pillar'), `depth med L${medDepth} · p90 L${p90Depth}`);
  renderEngineHudViz({ el, searchLatencyHist, coldBootMsLast, meta });
}

export async function runLiveMcpTest({ btn, outEl, fmtNum, meta, onAfter }) {
  const orig = btn.textContent, t0 = performance.now();
  const n = (value) => (Number.isFinite(value) ? fmtNum(value) : '—');
  const { mcp_tools: tools, mcp_resources: resources } = meta?.trust_contracts?.repos?.live?.live_actuals || {};
  btn.disabled = true; btn.textContent = 'RUNNING…';
  outEl.hidden = false; outEl.className = 'ag-mcp-test-out';
  outEl.textContent = 'POST /mcp · JSON-RPC 2.0 tools/call physproof_overview…';
  try {
    const res = await fetch('/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'physproof_overview', arguments: {} } }),
    });
    const ms = (performance.now() - t0).toFixed(1), actionHdr = res.headers.get('X-MCP-Action') || 'tool:physproof_overview', doc = await res.json(), sc = doc?.result?.structuredContent;
    if (!res.ok || doc?.error || doc?.result?.isError) throw new Error(doc?.error?.message || `HTTP ${res.status}`);
    const ls = sc?.lean_corpus?.stats || {}, soc = sc?.silicon_rtl || {}, os = sc?.riscv_os || {}, tel = sc?.telemetry || {};
    const pureStr = typeof ls.pure_pct === 'number' ? `${ls.pure_pct.toFixed(1)}%` : '—';
    outEl.className = 'ag-mcp-test-out is-ok';
    outEl.textContent = [
      `✓ HTTP ${res.status} · ${ms} ms · X-MCP-Action: ${actionHdr} · read-only (${n(tools)} tools · ${n(resources)} res)`,
      `  Lean 4: ${n(ls.project_modules ?? ls.total_modules)} modules · ${pureStr} pure · ${n(ls.total_sorrys)} sorrys · ${n(sc?.kernel_proofs?.count)} nanoda_lib proofs`,
      `  Silicon: ${n(soc.kernel_theorems)} thms · ${n(soc.mutants_killed)}/${n(soc.mutants_total)} mutants · OS: Stage ${os.stage || '—'} (${n(os.sorrys)} sorry)`,
      `  Telemetry: ${n(tel.agent_totals?.total_sessions)} AI agents · ${n(tel.human_totals?.total_sessions)} humans · ${n(tel.totals?.total_sessions)} total sessions`,
      `  Endpoints: /llms-full.txt · /epistemic-manifest.json · /datasets.json · /.well-known/graph · /engine.json · /feed.xml`,
    ].join('\n');
    onAfter?.();
  } catch (err) {
    outEl.className = 'ag-mcp-test-out is-err';
    outEl.textContent = `✗ MCP test failed (${(performance.now() - t0).toFixed(1)} ms): ${String(err)}`;
  } finally { btn.disabled = false; btn.textContent = orig; }
}
