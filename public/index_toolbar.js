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
  'lake/TauCeti': '#ag-tauceti',
  'lake/Mathlib': '#ag-mathlib',
});

export function areaGlyphId(name) {
  return AREA_GLYPHS[name] || '#ag-all';
}

// Curated bidirectional physics, math, foundations & hardware concept clusters for hybrid Wasm SIMD128 search
export const CONCEPT_CLUSTERS = Object.freeze([
  { label: 'awareness', terms: ['consciousness', 'conscious', 'awareness', 'aware', 'cognition', 'cognitive', 'observer', 'participatory', 'sentient', 'qualia', 'mind', 'selfreference'] },
  { label: 'thermodynamics', terms: ['heat', 'landauer', 'thermo', 'thermodynamics', 'entropy', 'boltzmann', 'dissipation', 'calorimeter', 'erasure', 'temperature', 'secondlaw', 'freeenergy'] },
  { label: 'entanglement', terms: ['entanglement', 'entangled', 'bell', 'chsh', 'epr', 'nonlocality', 'density', 'vonneumann', 'slocc', 'qubit', 'teleportation', 'decoherence', 'darwinism'] },
  { label: 'gravity', terms: ['gravity', 'gravitational', 'einstein', 'curvature', 'relativity', 'geodesic', 'metric', 'spacetime', 'lorentz', 'minkowski', 'riemannian', 'ricci', 'christoffel'] },
  { label: 'blackhole', terms: ['blackhole', 'kerr', 'hawking', 'horizon', 'holography', 'holographic', 'bekenstein', 'schwarzschild', 'area', 'ads', 'cft'] },
  { label: 'primes & zeta', terms: ['primes', 'prime', 'zeta', 'riemann', 'dirichlet', 'euler', 'numbertheory', 'montgomery', 'gue', 'lfunction', 'chebyshev'] },
  { label: 'quantum chaos', terms: ['chaos', 'chaotic', 'spectral', 'randommatrix', 'dpp', 'sine', 'eigenvalue', 'hamiltonian', 'berry', 'wigner'] },
  { label: 'pi & irrationality', terms: ['pi', 'irrational', 'irrationality', 'mahler', 'normality', 'normal', 'bbp', 'piexponent', 'transcendental', 'continuedfraction'] },
  { label: 'silicon & os', terms: ['chip', 'silicon', 'soc', 'rtl', 'cmos', 'riscv', 'rv64', 'pmp', 'hardware', 'verilog', 'firmware', 'microkernel', 'sky130', 'vault'] },
  { label: 'complexity', terms: ['complexity', 'busybeaver', 'kolmogorov', 'turing', 'computable', 'algorithmic', 'solomonoff', 'halting', 'chaitin', 'circuit', 'cellprobe'] },
  { label: 'quantum', terms: ['quantum', 'hilbert', 'operator', 'dirac', 'schrodinger', 'heisenberg', 'born', 'qft', 'gauge', 'fock', 'boson', 'fermion', 'pauli', 'spin'] },
  { label: 'symmetry & lie', terms: ['symmetry', 'noether', 'lie', 'group', 'cartan', 'killing', 'e8', 'representation', 'algebra', 'su2', 'su3', 'so3', 'poincare'] },
  { label: 'information', terms: ['information', 'shannon', 'channel', 'coding', 'mutual', 'kl', 'divergence', 'renyi', 'privacy', 'crypto', 'mac61', 'huffman', 'kraft'] },
  { label: 'metatheory', terms: ['proof', 'kernel', 'soundness', 'godel', 'metatheory', 'sheaf', 'incompleteness', 'consistency', 'tarski', 'fixedpoint', 'kleene', 'sorry'] },
  { label: 'topology', terms: ['topology', 'topological', 'bundle', 'fiber', 'connection', 'homotopy', 'cohomology', 'manifold', 'chern', 'stokes', 'deRham', 'curv'] },
  { label: 'particles', terms: ['particle', 'standardmodel', 'yangmills', 'quark', 'lepton', 'ckm', 'higgs', 'neutrino', 'gluon', 'photon', 'baryon', 'leptoquark'] },
  { label: 'cosmology', terms: ['universe', 'cosmology', 'cosmological', 'friedmann', 'flrw', 'desi', 'darkenergy', 'inflation', 'wheeler', 'pagewootters', 'noboundary'] },
  { label: 'control', terms: ['control', 'symplectic', 'lyapunov', 'duffing', 'pendulum', 'integrator', 'hamilton', 'lagrangian', 'cegis', 'neural', 'stability'] },
]);

const TERM_TO_CLUSTER = new Map();
for (const cl of CONCEPT_CLUSTERS) {
  for (const t of cl.terms) TERM_TO_CLUSTER.set(t.toLowerCase(), cl);
}

function osaLe(a, b, maxD) {
  const al = a.length, bl = b.length;
  if (Math.abs(al - bl) > maxD) return false;
  let i = 0;
  const m = Math.min(al, bl);
  while (i < m && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  if (i === m) return true;
  if (maxD === 0) return false;
  const d1 = maxD - 1;
  const ra = a.slice(i), rb = b.slice(i);
  if (osaLe(ra.slice(1), rb.slice(1), d1)) return true;
  if (osaLe(ra.slice(1), rb, d1)) return true;
  if (osaLe(ra, rb.slice(1), d1)) return true;
  if (ra.length > 1 && rb.length > 1 && ra.charCodeAt(0) === rb.charCodeAt(1) && ra.charCodeAt(1) === rb.charCodeAt(0)) {
    return osaLe(ra.slice(2), rb.slice(2), d1);
  }
  return false;
}

function lookupConceptCluster(word) {
  const exact = TERM_TO_CLUSTER.get(word);
  if (exact) return { cluster: exact, typo: false };
  if (word.length < 5) return null;
  const maxD = word.length >= 7 ? 2 : 1;
  for (const [k, cl] of TERM_TO_CLUSTER) {
    if (k.length >= 4 && osaLe(word, k, maxD)) return { cluster: cl, typo: true };
  }
  return null;
}

/**
 * Expand natural-language query terms using curated physics/math concept synonyms (and typo recovery
 * on synonym words) into `|`-separated SIMD128 OR-groups understood by physproof.wasm & vendor_index.js.
 */
export function expandHybridQuery(rawQuery) {
  const raw = String(rawQuery || '').trim();
  if (!raw) return { query: '', expanded: false, labels: [], typoCorrected: false };
  const toks = raw.split(/\s+/);
  const out = [];
  const labels = [];
  let expanded = false;
  let typoCorrected = false;

  for (const tok of toks) {
    const low = tok.toLowerCase();
    // Preserve structured operators, PP-XXXX tags, dotted module paths, and manual OR groups verbatim
    if (
      /^-?(?:is|scope|depth|loc|thm):/.test(low) ||
      /^pp-\d+/i.test(low) ||
      low.includes('.') ||
      low.includes('|') ||
      low.length < 2
    ) {
      out.push(tok);
      continue;
    }
    const clean = low.replace(/[^a-z0-9]/g, '');
    const hit = clean.length >= 2 ? lookupConceptCluster(clean) : null;
    if (hit) {
      const peers = hit.cluster.terms.slice(0, 8);
      const group = peers.includes(clean) ? peers.join('|') : `${clean}|${peers.join('|')}`;
      out.push(group);
      expanded = true;
      if (hit.typo) typoCorrected = true;
      if (!labels.includes(hit.cluster.label)) labels.push(hit.cluster.label);
    } else {
      out.push(tok);
    }
  }
  const joined = out.join(' ');
  return {
    query: joined.length <= 750 ? joined : raw,
    expanded: expanded && joined.length <= 750,
    labels,
    typoCorrected,
  };
}

/**
 * Match a lowercased haystack string against an expanded hybrid query (supports space-AND + `|` OR groups
 * + optional OSA Damerau-Levenshtein typo-tolerant fuzzy fallback matching physproof.wasm).
 */
export function matchesHybridText(hayLower, expandedQuery, fuzzy = false) {
  const q = String(expandedQuery || '').trim().toLowerCase();
  if (!q) return true;
  const terms = q.split(/\s+/).filter(Boolean);
  for (let t = 0; t < terms.length; t++) {
    const alts = terms[t].split('|');
    let ok = false;
    for (let j = 0; j < alts.length; j++) {
      const sub = alts[j];
      if (!sub) continue;
      if (hayLower.includes(sub)) { ok = true; break; }
      if (fuzzy && sub.length >= 4) {
        const maxD = sub.length >= 7 ? 2 : 1;
        const words = hayLower.match(/[a-z0-9]{3,}/g);
        if (words) {
          for (let w = 0; w < words.length; w++) {
            const wd = words[w];
            if (wd.length > sub.length + maxD && sub.length >= 5) {
              if (osaLe(sub, wd.slice(0, sub.length), 1) || osaLe(sub, wd.slice(0, sub.length + 1), 1)) { ok = true; break; }
            } else if (osaLe(sub, wd, maxD)) { ok = true; break; }
          }
        }
        if (ok) break;
      }
    }
    if (!ok) return false;
  }
  return true;
}

export const VENDOR_SPECS = Object.freeze([
  { key: 'vendor/openai-math', label: 'OpenAI Math', sub: 'vendor/openai-math · Apache-2.0', glyph: '#ag-openai', lazy: true },
  { key: 'vendor/openai-pi-exponent', label: 'OpenAI π-Exp', sub: 'vendor/openai-pi-exponent · Apache-2.0', glyph: '#ag-pi', lazy: true },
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
      const count = st.vendorCounts[spec.key] ?? 0;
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
      cnt.textContent = count > 0 ? api.fmtNum(count) : spec.lazy ? 'lazy' : '0';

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

export function renderEngineHudViz({ el, searchLatencyHist, coldBootMsLast }) {
  const box = el('hud-viz-engine');
  if (!box) return;
  const samples = searchLatencyHist.length ? searchLatencyHist : [45];
  const W = 96, H = 23;
  const svg = svgNode('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
  svg.appendChild(svgNode('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
  const maxV = Math.max(120, ...samples);
  if (samples.length === 1) {
    const bw = 6, h = Math.max(3, Math.round((samples[0] / maxV) * (H - 4)));
    svg.appendChild(svgNode('rect', { x: W - bw - 2, y: H - 1 - h, width: bw, height: h, class: 'hsvg-bar-live' }));
  } else {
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
  const bootTxt = coldBootMsLast > 0 ? `boot ${coldBootMsLast.toFixed(0)}ms` : '1-RTT boot';
  mountHudViz(el, 'hud-viz-engine', svg, `${bootTxt} · 10 wasm cores`);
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
    let cx = 0;
    for (const [val, cls] of [[guarded, 'hsvg-bar-pure'], [stdOnly, 'hsvg-bar-muted'], [ndCnt, 'hsvg-bar-sorry'], [axUnsafe, 'hsvg-bar-ax']]) {
      if (!val) continue;
      const sw = Math.max(2, (W * val) / nProj);
      svg.appendChild(svgNode('rect', { x: cx.toFixed(1), y: 1, width: Math.min(W - cx, sw).toFixed(1), height: 5, class: cls }));
      cx += sw;
    }
    const barSpecs = [[guarded, 'hsvg-bar-pure'], [stdOnly, 'hsvg-bar'], [wasmCnt, 'hsvg-bar-live'], [ndCnt + axUnsafe, 'hsvg-bar-ax']];
    const maxLog = Math.log2(nProj + 1), slotW = W / barSpecs.length;
    barSpecs.forEach(([val, cls], i) => {
      const bh = val > 0 ? Math.max(2, Math.round(((H - 9) * Math.log2(val + 1)) / maxLog)) : 1;
      svg.appendChild(svgNode('rect', { x: (i * slotW + 2).toFixed(1), y: H - 1 - bh, width: (slotW - 4).toFixed(1), height: bh, class: cls }));
    });
    svg.appendChild(svgNode('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
    mountHudViz(el, 'hud-viz-axioms', svg, `${guardPct}% guarded${wasmCnt ? ` · ${wasmCnt} wasm` : ''}`);
  }
  const thmPct = meta?.stats?.total_decls ? Math.round((100 * (meta.stats.total_theorems || 0)) / meta.stats.total_decls) : 0;
  mountHudViz(el, 'hud-viz-decls', mkBars(0, 16, 1.4, false, (i) => (i >= 10 ? 'hsvg-bar-live' : 'hsvg-bar')), `${thmPct}% theorems · med ${medLoc} LOC`);
  mountHudViz(el, 'hud-viz-pillars', mkBars(18, 12, 1.6, true, () => 'hsvg-bar-pillar'), `depth med L${medDepth} · p90 L${p90Depth}`);
  renderEngineHudViz({ el, searchLatencyHist, coldBootMsLast });
}

export async function runLiveMcpTest({ btn, outEl, fmtNum, onAfter }) {
  const orig = btn.textContent, t0 = performance.now();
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
    const pureStr = typeof ls.pure_pct === 'number' ? `${ls.pure_pct.toFixed(1)}%` : '?';
    outEl.className = 'ag-mcp-test-out is-ok';
    outEl.textContent = [
      `✓ HTTP ${res.status} · ${ms} ms · X-MCP-Action: ${actionHdr} · read-only (22 tools · 19 res · 6 tmpl · 5 prompts · completions)`,
      `  Lean 4: ${fmtNum(ls.project_modules ?? ls.total_modules ?? 0)} modules · ${pureStr} pure · ${fmtNum(ls.total_sorrys ?? 0)} sorrys · ${sc?.kernel_proofs?.count ?? '?'} nanoda_lib proofs`,
      `  Silicon: ${soc.kernel_theorems ?? '?'} thms · ${soc.mutants_killed ?? '?'}/${soc.mutants_total ?? '?'} mutants · OS: Stage ${os.stage || '?'} (${os.sorrys ?? 0} sorry)`,
      `  Telemetry: ${fmtNum(tel.agent_totals?.total_sessions ?? 0)} AI agents · ${fmtNum(tel.human_totals?.total_sessions ?? 0)} humans · ${fmtNum(tel.totals?.total_sessions ?? 0)} total sessions`,
      `  Endpoints: /llms-full.txt · /epistemic-manifest.json · /datasets.json · /.well-known/graph · /engine.json · /feed.xml`,
    ].join('\n');
    onAfter?.();
  } catch (err) {
    outEl.className = 'ag-mcp-test-out is-err';
    outEl.textContent = `✗ MCP test failed (${(performance.now() - t0).toFixed(1)} ms): ${String(err)}`;
  } finally { btn.disabled = false; btn.textContent = orig; }
}
