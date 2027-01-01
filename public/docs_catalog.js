// PhysProof Live — Strictly Lazy-Loaded Documentation Archive Module Frame
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML, zero emojis).
// Imports canonical 4-repo catalog, dates, summaries & 8 archetypes from pure-ESM public/docs_data.js.

const ASSET_SEARCH = new URL(import.meta.url).search;
const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const SVG_NS = 'http://www.w3.org/2000/svg';
const PREFS_KEY = 'ppl_docs_frame_v1';

const [docsData, { COUNTS }] = await Promise.all([
  import(`./docs_data.js${ASSET_SEARCH}`),
  import(`./counts_generated.js${ASSET_SEARCH}`),
]);
export const {
  ALL_DOCS,
  DOC_SORT_MODES,
  DOC_TYPES,
  DOC_TYPE_ORDER,
  EARLIEST_DOC_DATE,
  LATEST_DOC_DATE,
  PANEL_DOCS,
  REPO_INFO,
  enrichDocItem,
  formatDocDate,
  formatRelativeRecency,
  getRecencyBucket,
  ghDocUrl,
  sortDocs,
} = docsData;

function ensureDocsCss() {
  if (typeof document === 'undefined' || document.getElementById('lv-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lv-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lean_viewer.css');
  document.head.appendChild(link);
}

export const DOCS_VIEW_TABS = [
  ['papers', 'PAPERS'],
  ['index', 'INDEX'],
  ['graph', 'GRAPH'],
  ['journal', 'JOURNAL'],
  ['os', 'OS'],
  ['soc', 'SILICON'],
  ['lab', 'LAB'],
  ['control', 'CONTROL'],
  ['telemetry', 'TELEMETRY'],
  ['engine', 'ENGINE'],
  ['live', 'LIVE'],
  ['verify', 'VERIFY'],
];

const REPO_ORDER = ['physproof', 'system', 'forge', 'live'];

// Pure createElementNS 14x14 OLED vector iconography (zero innerHTML, zero inline styles, zero emojis)
const ICON_SPECS = Object.freeze({
  council: [
    ['path', { d: 'M7 2v9.6M4.6 11.6h4.8M2.8 4.4h8.4' }],
    ['path', { d: 'M2.8 4.4L1.7 7.8h2.2zM11.2 4.4l-1.1 3.4h2.2z' }],
  ],
  research: [
    ['circle', { cx: '6.1', cy: '6.1', r: '3.9' }],
    ['path', { d: 'M9 9l3.1 3.1M6.1 4.2v3.8M4.2 6.1h3.8' }],
  ],
  blueprint: [
    ['rect', { x: '2', y: '2', width: '10', height: '10', rx: '1' }],
    ['path', { d: 'M2 5.4h10M5.4 5.4V12M7.6 8.5h2.5' }],
  ],
  receipt: [
    ['path', { d: 'M2.6 2h8.8v10l-1.5-1.1L8.4 12 7 10.9 5.6 12l-1.5-1.1L2.6 12z' }],
    ['path', { d: 'M4.9 6.5l1.5 1.5 2.8-3' }],
  ],
  launch: [
    ['path', { d: 'M7 1.7l4.6 10.1L7 9.1l-4.6 2.7z' }],
    ['path', { d: 'M7 5.1v4' }],
  ],
  audit: [
    ['rect', { x: '1.8', y: '2.5', width: '10.4', height: '9', rx: '1.2' }],
    ['path', { d: 'M2.6 7.2h1.9l1.2-2.6 1.8 4.9 1.3-2.3h2.6' }],
  ],
  trust: [
    ['path', { d: 'M7 1.6l4.6 1.7v3.4c0 2.9-1.9 4.8-4.6 5.7-2.7-.9-4.6-2.8-4.6-5.7V3.3z' }],
    ['path', { d: 'M5 6.8l1.4 1.4 2.8-2.9' }],
  ],
  archive: [
    ['path', { d: 'M1.9 2.6h10.2v2.5H1.9zM2.9 5.1v6.4h8.2V5.1M5.4 8h3.2' }],
  ],
  glossary: [
    ['path', { d: 'M7 3.3c-1.3-1-3.3-1.1-4.8-.5v8.3c1.5-.6 3.5-.5 4.8.5 1.3-1 3.3-1.1 4.8-.5V2.8c-1.5-.6-3.5-.5-4.8.5zM7 3.3v8.3' }],
  ],
  expand: [
    ['path', { d: 'M1.5 5.2V1.5h3.7M12.5 5.2V1.5H8.8M1.5 8.8v3.7h3.7M12.5 8.8v3.7H8.8' }],
  ],
  restore: [
    ['path', { d: 'M5.2 1.5v3.7H1.5M8.8 1.5v3.7h3.7M5.2 12.5V8.8H1.5M8.8 12.5V8.8h3.7' }],
  ],
  ext: [
    ['path', { d: 'M5.5 3.3H2.6v8.1h8.1V8.5M7.5 2.6h3.9v3.9M11.4 2.6L6.3 7.7' }],
  ],
});

function makeIcon(name, cls = 'docs-ico') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 14 14');
  svg.setAttribute('width', '13');
  svg.setAttribute('height', '13');
  svg.setAttribute('class', cls);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.35');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  const spec = ICON_SPECS[name] || ICON_SPECS.archive;
  for (const [tag, attrs] of spec) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    svg.appendChild(node);
  }
  return svg;
}

function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY) || 'null');
    if (p && typeof p === 'object') {
      return {
        sortMode: DOC_SORT_MODES.some((m) => m.id === p.sortMode) ? p.sortMode : 'newest',
        summaries: p.density === 'cards',
      };
    }
  } catch (_) {}
  return { sortMode: 'newest', summaries: false };
}

function savePrefs() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ sortMode, density: summaries ? 'cards' : 'compact' })); } catch (_) {}
}

// Colour only for an outcome: passed, held back, rejected.
function signalToneClass(doc) {
  const s = String(doc.signal || '').toLowerCase();
  if (s.includes('reject')) return 'is-ax';
  if (s.includes('pivot') || s.includes('defer') || s.includes('hold')) return 'is-sorry';
  if (s.includes('approved') || s.includes('pass') || s.includes('go ·')) return 'is-pure';
  return '';
}

const formatWords = (n) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

const initPrefs = loadPrefs();
let popEl = null;
let livePaneObserver = null;
let activePanel = 'all';
let activeType = 'all';
let activeRepo = 'all';
let sortMode = initPrefs.sortMode;
let summaries = initPrefs.summaries;
let searchQuery = '';
let isExpanded = false;
let activeBtn = null;
let wiredListeners = false;
let lastOpenDocCb = null;
let lastResolveCtxFn = null;

// Persistent DOM refs inside the frame so typing in search never destroys input focus
let frameDom = null;

export function syncDocsDock() {
  if (typeof document === 'undefined') return;
  const liveEl = document.getElementById('live-pane');
  const liveOpen = Boolean(liveEl && !liveEl.hidden);
  const open = Boolean(popEl && !popEl.hidden);
  const pairedLive = open && !isExpanded && liveOpen;
  document.body.classList.toggle('has-docs-open', open);
  document.body.classList.toggle('has-docs-live', pairedLive);
  if (popEl) popEl.classList.toggle('is-paired-live', pairedLive);
}

function syncExpandBtn() {
  const b = frameDom?.expandBtn;
  if (!b) return;
  b.replaceChildren(makeIcon(isExpanded ? 'restore' : 'expand'), document.createTextNode(isExpanded ? 'RESTORE' : 'EXPAND'));
  b.setAttribute('aria-label', isExpanded ? 'Restore documentation sidebar' : 'Expand documentation sidebar');
}

function resetExpandState() {
  isExpanded = false;
  if (popEl) popEl.classList.remove('is-expanded');
  syncExpandBtn();
}

export function closeDocsPopover(restoreFocus = false) {
  const prevBtn = activeBtn;
  if (popEl) popEl.hidden = true;
  resetExpandState();
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'false');
  activeBtn = null;
  syncDocsDock();
  if (restoreFocus && prevBtn && typeof prevBtn.focus === 'function') prevBtn.focus();
}

const scopeCache = new Map();
function getScopedDocs(panelKey) {
  const spec = PANEL_DOCS[panelKey];
  if (!spec) return ALL_DOCS;
  if (scopeCache.has(panelKey)) return scopeCache.get(panelKey);
  const seen = new Set();
  const out = [];
  for (const grp of spec.groups || []) {
    for (const item of grp.items || []) {
      const rpKey = `${item.repo}:${(item.path || '').toLowerCase()}`;
      if (seen.has(rpKey)) continue;
      seen.add(rpKey);
      const canonical = ALL_DOCS.find((d) => `${d.repo}:${d.path.toLowerCase()}` === rpKey);
      out.push(canonical ? { ...canonical, title: item.title || canonical.title } : enrichDocItem(item, [panelKey]));
    }
  }
  scopeCache.set(panelKey, out);
  return out;
}

const hayCache = new WeakMap();
function matchesSearch(doc, tokens) {
  if (!tokens.length) return true;
  let hay = hayCache.get(doc);
  if (hay === undefined) {
    const tm = DOC_TYPES[doc.doc_type];
    hay = `${doc.title} ${doc.summary} ${doc.signal} ${doc.date} ${doc.doc_type} ${tm?.fullLabel || ''} ${tm?.descriptor || ''} ${doc.ref_id} ${doc.tag} ${doc.repo} ${doc.repo_slug} ${doc.path} ${(doc.panels || []).join(' ')}`.toLowerCase();
    hayCache.set(doc, hay);
  }
  return tokens.every((t) => hay.includes(t));
}

function matchesRepo(doc, repoKey) {
  return repoKey === 'all' || doc.repo === repoKey;
}

function groupDocsForDisplay(docs, panelKey, mode) {
  if (mode === 'curated' && panelKey !== 'all' && PANEL_DOCS[panelKey]) {
    const spec = PANEL_DOCS[panelKey];
    const allowed = new Set(docs.map((d) => `${d.repo}:${d.path.toLowerCase()}`));
    const lookup = new Map(docs.map((d) => [`${d.repo}:${d.path.toLowerCase()}`, d]));
    const sections = [];
    for (const grp of spec.groups || []) {
      const items = [];
      for (const it of grp.items || []) {
        const k = `${it.repo}:${it.path.toLowerCase()}`;
        if (allowed.has(k)) items.push(lookup.get(k));
      }
      if (items.length) sections.push({ key: grp.label, label: grp.label, desc: '', items });
    }
    return sections;
  }

  const ordered = sortDocs(docs, mode === 'curated' ? 'newest' : mode);
  if (mode === 'depth') {
    return [{
      key: 'depth',
      label: 'RANKED BY READING DEPTH & TECHNICAL SCOPE',
      desc: 'Longest monographs, audits & comprehensive architecture treatises first',
      items: ordered,
    }];
  }
  if (mode === 'type') {
    const byType = new Map();
    for (const t of DOC_TYPE_ORDER) byType.set(t, []);
    for (const d of ordered) {
      const arr = byType.get(d.doc_type);
      if (arr) arr.push(d);
    }
    const out = [];
    for (const t of DOC_TYPE_ORDER) {
      const items = byType.get(t);
      if (!items?.length) continue;
      const meta = DOC_TYPES[t];
      out.push({
        key: t,
        label: meta.plural.toUpperCase(),
        desc: meta.descriptor,
        items,
      });
    }
    return out;
  }
  if (mode === 'repo') {
    const buckets = new Map(REPO_ORDER.map((r) => [r, []]));
    for (const d of ordered) buckets.get(d.repo)?.push(d);
    return REPO_ORDER
      .filter((r) => buckets.get(r).length > 0)
      .map((r) => {
        const info = REPO_INFO[r];
        return {
          key: r,
          label: `${info.slug.toUpperCase()} · ${info.layer}`,
          desc: info.label,
          items: buckets.get(r),
        };
      });
  }
  if (mode === 'oldest') {
    const byMonth = new Map();
    for (const d of ordered) {
      const ym = d.date ? String(d.date).slice(0, 7) : 'NO DATE';
      const lbl = ym === '2026-11' ? 'NOVEMBER 2026 · ORIGINS' : ym === '2026-12' ? 'DECEMBER 2026 · CHRONOLOGICAL' : ym;
      if (!byMonth.has(ym)) byMonth.set(ym, { key: ym, label: lbl, desc: 'Earliest to most recent', items: [] });
      byMonth.get(ym).items.push(d);
    }
    return [...byMonth.values()];
  }

  // Default: 'newest' — papers first, then crisp recency horizons
  const papers = ordered.filter((d) => d.paper);
  const regular = ordered.filter((d) => !d.paper);
  const out = [];
  if (papers.length) {
    out.push({
      key: 'papers',
      label: 'PAPERS & PREPRINTS',
      desc: 'Archived preprints with permanent Zenodo DOIs, PDFs, reproducible data/code packages, and explicit scope limits',
      items: papers,
    });
  }
  const bucketOrder = ['latest', 'week', 'dec', 'earlier', 'living'];
  const buckets = new Map();
  for (const d of regular) {
    const b = getRecencyBucket(d.date, undefined, d.living);
    if (!buckets.has(b.key)) buckets.set(b.key, { key: b.key, label: b.label, desc: b.desc, items: [] });
    buckets.get(b.key).items.push(d);
  }
  for (const k of bucketOrder) {
    if (buckets.has(k)) out.push(buckets.get(k));
  }
  return out;
}

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text) n.textContent = text;
  return n;
};

const rowCache = new Map();

/** One document, one row: type, date and age, title and summary, verdict and ledger id, repository and length. */
function buildDocRow(doc) {
  const url = ghDocUrl(doc.repo, doc.path);
  const tMeta = DOC_TYPES[doc.doc_type] || DOC_TYPES.blueprint;
  const repoInfo = REPO_INFO[doc.repo] || REPO_INFO.physproof;

  const row = el('a', 'docs-pop-item docs-card');
  row.href = url;
  row.target = '_blank';
  row.rel = 'noopener';
  row.dataset.docType = doc.doc_type;
  row.dataset.docDate = doc.date;
  row.dataset.docRepo = doc.repo;

  const type = el('span', 'docs-c-type');
  type.dataset.tipKey = `docs.type_${doc.doc_type}`;
  type.dataset.tipLive = `${repoInfo.slug}/${doc.path} · ${formatDocDate(doc.date)}`;
  type.append(makeIcon(doc.doc_type), document.createTextNode(doc.paper ? 'Paper' : tMeta.label));

  const when = el('span', 'docs-c-when');
  const date = el('time', '', formatDocDate(doc.date));
  date.setAttribute('datetime', doc.date);
  when.append(date, el('span', 'docs-recency', doc.living ? 'Living' : formatRelativeRecency(doc.date)));

  const what = el('span', 'docs-c-what');
  what.dataset.tipTitle = doc.title;
  what.dataset.tipTag = doc.ref_id || tMeta.label;
  what.dataset.tip = `${doc.summary || tMeta.descriptor} · ${repoInfo.slug}/${doc.path}`;
  what.append(el('span', 'docs-pop-title', doc.title));
  if (doc.summary) what.append(el('span', 'docs-card-summary', doc.summary));

  const sig = el('span', 'docs-c-sig');
  if (doc.signal) sig.append(el('span', `docs-signal ${signalToneClass(doc)}`, doc.signal));
  if (doc.ref_id) sig.append(el('span', 'docs-ref-id', doc.ref_id));

  const src = el('span', 'docs-c-src');
  src.append(el('span', 'docs-pop-repo', repoInfo.short));
  if (doc.words) src.append(el('span', 'docs-words', formatWords(doc.words)));
  if (doc.read_min) src.lastChild.append(el('span', 'docs-min', ` · ${doc.read_min} min`));

  const gh = el('span', 'docs-gh-ico');
  gh.dataset.openGithub = '1';
  gh.dataset.tipKey = 'docs.open_github';
  gh.dataset.tipLive = `${repoInfo.slug}/${doc.path}`;
  gh.appendChild(makeIcon('ext'));

  row.append(type, when, what, sig, src, gh);
  row.addEventListener('click', (ev) => {
    if (ev.target?.closest?.('[data-open-github="1"]')) {
      ev.stopPropagation();
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    ev.preventDefault();
    if (typeof lastOpenDocCb === 'function') {
      // Lean/Markdown viewer fires `ppl:viewer-open` synchronously upon opening so #live-pane never jumps
      lastOpenDocCb(url, { kind: 'md', repo: doc.repo, relPath: doc.path, sha: 'main', githubUrl: url });
    } else {
      closeDocsPopover(false);
    }
  });
  if (!doc.paper) return row;
  const wrap = el('div', 'docs-paper-wrap');
  const bar = el('div', 'docs-paper-bar');
  const pLink = (label, href) => {
    const a = el('a', 'docs-paper-link', `${label} ↗`);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  };
  bar.append(
    pLink('PDF', doc.paper.pdf),
    pLink('DATA & CODE (ZIP)', doc.paper.zip),
    pLink(`ZENODO DOI ${doc.paper.doi}`, doc.paper.doiUrl),
    el('span', 'docs-paper-lic', `${doc.paper.license} · Not peer reviewed`),
  );
  wrap.append(row, bar);
  return wrap;
}

function docRow(doc) {
  const key = `${doc.repo}:${doc.path}:${doc.title}`;
  if (!rowCache.has(key)) rowCache.set(key, buildDocRow(doc));
  return rowCache.get(key);
}

// Marks the search words through the CSS Custom Highlight API: the rows stay as they are.
function markHits(root, tokens) {
  if (typeof Highlight !== 'function' || !globalThis.CSS?.highlights) return;
  const ranges = [];
  if (tokens.length) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const txt = n.data.toLowerCase();
      if (txt.length !== n.data.length) continue;
      for (const t of tokens) {
        for (let i = txt.indexOf(t); i >= 0; i = txt.indexOf(t, i + t.length)) {
          const r = new Range();
          r.setStart(n, i);
          r.setEnd(n, i + t.length);
          ranges.push(r);
        }
      }
    }
  }
  CSS.highlights.set('docs-hit', new Highlight(...ranges));
}

function makeSelect(cls, label, tipKey, options, onPick) {
  const sel = el('select', `sel ${cls}`);
  sel.setAttribute('aria-label', label);
  sel.dataset.tipKey = tipKey;
  for (const [value, text] of options) {
    const opt = el('option', '', text);
    opt.value = value;
    sel.appendChild(opt);
  }
  sel.addEventListener('change', () => onPick(sel.value));
  return sel;
}

function makeBtn(text, tipKey, onClick, cls = '') {
  const b = el('button', `btn ${cls}`.trim(), text);
  b.type = 'button';
  if (tipKey) b.dataset.tipKey = tipKey;
  b.addEventListener('click', onClick);
  return b;
}

function setSort(mode) {
  sortMode = mode;
  savePrefs();
  updateDocsFrame();
}

function resetFilters() {
  activeType = 'all';
  activeRepo = 'all';
  searchQuery = '';
  updateDocsFrame();
}

function buildFrameShell() {
  if (frameDom) return frameDom;

  popEl = el('aside', 'docs-pop docs-frame');
  popEl.id = 'docs-panel-pop';
  popEl.hidden = true;
  popEl.setAttribute('role', 'complementary');
  popEl.setAttribute('aria-label', 'PhysProof Documentation Archive Sidebar');

  // 1. Name, count, glossary, width, close
  const hdr = el('div', 'docs-pop-hdr');
  const titleEl = el('span', 'docs-hdr-title');
  titleEl.dataset.tipKey = 'docs.frame_hdr';
  const statEl = el('span', 'docs-stat');
  statEl.setAttribute('role', 'status');
  statEl.dataset.tipKey = 'docs.stat';
  const paperCount = ALL_DOCS.filter((d) => d.paper).length;
  const papersBtn = makeBtn(`PAPERS ${paperCount}`, '', () => {
    activePanel = activePanel === 'papers' ? 'all' : 'papers';
    updateDocsFrame();
  });
  const glossBtn = makeBtn(`GLOSSARY ${COUNTS.glossary_terms}`, 'docs.glossary_btn', () => {
    if (typeof lastOpenDocCb === 'function') lastOpenDocCb('glossary', { kind: 'glossary' });
    else closeDocsPopover(false);
  });
  const expandBtn = makeBtn('', 'docs.expand', () => {
    isExpanded = !isExpanded;
    popEl.classList.toggle('is-expanded', isExpanded);
    syncExpandBtn();
    syncDocsDock();
  }, 'docs-expand-btn');
  const xBtn = makeBtn('✕', 'docs.close', () => closeDocsPopover(true));
  xBtn.setAttribute('aria-label', 'Close documentation archive frame');
  hdr.append(titleEl, statEl, papersBtn, glossBtn, expandBtn, xBtn);

  // 2. Search, view, repository, order, summaries
  const barEl = el('div', 'docs-toolbar');
  const searchIn = el('input', 'docs-search-in');
  searchIn.type = 'search';
  searchIn.placeholder = '/ title, summary, verdict, date, id, path';
  searchIn.autocomplete = 'off';
  searchIn.spellcheck = false;
  searchIn.setAttribute('aria-label', 'Search documentation archive');
  searchIn.dataset.tipKey = 'docs.search';
  searchIn.addEventListener('input', () => {
    searchQuery = searchIn.value;
    updateDocsFrame();
  });
  const scopes = [['all', `ALL VIEWS ${ALL_DOCS.length}`]];
  for (const [key, lbl] of DOCS_VIEW_TABS) if (PANEL_DOCS[key]) scopes.push([key, `${lbl} ${getScopedDocs(key).length}`]);
  const scopeSel = makeSelect('docs-scope-sel', 'Documents of one view', 'docs.scope_tab', scopes, (v) => { activePanel = v; updateDocsFrame(); });
  const repoSel = makeSelect('docs-repo-sel', 'Repository', 'docs.repo_filter', [['all', ''], ...REPO_ORDER.map((r) => [r, ''])], (v) => { activeRepo = v; updateDocsFrame(); });
  const sortSel = makeSelect('docs-sort-sel', 'Sort documents', 'docs.sort', DOC_SORT_MODES.map((m) => [m.id, m.label]), setSort);
  const sumBtn = makeBtn('SUMMARIES', 'docs.density', () => {
    summaries = !summaries;
    savePrefs();
    updateDocsFrame();
  });
  const resetBtn = makeBtn('RESET', 'docs.reset', () => { resetFilters(); searchIn.focus(); });
  barEl.append(searchIn, scopeSel, repoSel, sortSel, sumBtn, resetBtn);

  // 3. Document types with live counts
  const typesEl = el('div', 'docs-types');
  typesEl.setAttribute('role', 'group');
  typesEl.setAttribute('aria-label', 'Document type');
  const typeBtns = new Map();
  for (const tid of ['all', ...DOC_TYPE_ORDER]) {
    const b = makeBtn('', `docs.type_${tid}`, () => {
      activeType = activeType === tid ? 'all' : tid;
      updateDocsFrame();
    });
    const cnt = el('span', 'docs-cnt');
    if (tid !== 'all') b.append(makeIcon(tid));
    b.append(document.createTextNode(DOC_TYPES[tid]?.label ?? 'All'), cnt);
    typeBtns.set(tid, { b, cnt });
    typesEl.appendChild(b);
  }

  // 4. Column heads; three of them sort
  const colsEl = el('div', 'docs-cols');
  const colBtns = new Map();
  const col = (text, tipKey, modes) => {
    const c = el(modes ? 'button' : 'span', 'docs-col', text);
    c.dataset.tipKey = tipKey;
    if (modes) {
      c.type = 'button';
      c.addEventListener('click', () => setSort(modes[(modes.indexOf(sortMode) + 1) % modes.length]));
      colBtns.set(c, { text, modes });
    }
    return c;
  };
  colsEl.append(
    col('TYPE', 'docs.col_type', ['type']),
    col('DATE', 'docs.col_date', ['newest', 'oldest']),
    col('TITLE', 'docs.col_title'),
    col('VERDICT / ID', 'docs.col_verdict'),
    col('REPO / WORDS', 'docs.col_repo', ['repo', 'depth']),
  );

  const bodyEl = el('div', 'docs-pop-body');
  popEl.append(hdr, barEl, typesEl, colsEl, bodyEl);
  document.body.appendChild(popEl);

  frameDom = { titleEl, statEl, papersBtn, expandBtn, searchIn, scopeSel, repoSel, sortSel, sumBtn, resetBtn, typeBtns, colBtns, bodyEl };
  syncExpandBtn();
  return frameDom;
}

function updateDocsFrame() {
  const dom = buildFrameShell();
  const scopeDocs = getScopedDocs(activePanel);
  const tokens = String(searchQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  const panelSpec = activePanel === 'all' ? null : PANEL_DOCS[activePanel];
  dom.titleEl.textContent = panelSpec ? panelSpec.title : 'DOCUMENTS';

  // Each count is taken with the other filters applied
  const qDocs = scopeDocs.filter((d) => matchesSearch(d, tokens));
  const inRepo = qDocs.filter((d) => matchesRepo(d, activeRepo));
  const inType = qDocs.filter((d) => activeType === 'all' || d.doc_type === activeType);
  const filtered = inRepo.filter((d) => activeType === 'all' || d.doc_type === activeType);

  if (dom.searchIn.value !== searchQuery) dom.searchIn.value = searchQuery;
  dom.scopeSel.value = activePanel;
  dom.papersBtn.setAttribute('aria-pressed', String(activePanel === 'papers'));
  dom.sortSel.value = sortMode;
  dom.sumBtn.setAttribute('aria-pressed', String(summaries));
  dom.resetBtn.hidden = activeType === 'all' && activeRepo === 'all' && !searchQuery;
  for (const [tid, { b, cnt }] of dom.typeBtns) {
    const n = tid === 'all' ? inRepo.length : inRepo.filter((d) => d.doc_type === tid).length;
    cnt.textContent = String(n);
    b.classList.toggle('is-zero', n === 0);
    b.setAttribute('aria-pressed', String(activeType === tid));
  }
  for (const opt of dom.repoSel.options) {
    const info = REPO_INFO[opt.value];
    const n = inType.filter((d) => matchesRepo(d, opt.value)).length;
    opt.textContent = info ? `${info.layer} ${info.slug} ${n}` : `ALL REPOS ${n}`;
  }
  dom.repoSel.value = activeRepo;
  for (const [c, { text, modes }] of dom.colBtns) {
    const on = modes.includes(sortMode);
    c.classList.toggle('active', on);
    c.textContent = on ? `${text} ${sortMode === 'oldest' || sortMode === 'type' || sortMode === 'repo' ? '▴' : '▾'}` : text;
  }

  const frag = document.createDocumentFragment();
  if (!filtered.length) {
    const empty = el('div', 'docs-empty');
    empty.append(el('span', '', `0 / ${scopeDocs.length}`), makeBtn(`SHOW ALL ${ALL_DOCS.length} DOCUMENTS`, '', () => { activePanel = 'all'; resetFilters(); }));
    frag.appendChild(empty);
  }
  for (const sec of filtered.length ? groupDocsForDisplay(filtered, activePanel, sortMode) : []) {
    const secEl = el('section', 'docs-pop-sec');
    const lbl = el('h3', 'docs-pop-lbl', sec.label);
    if (sec.desc) {
      lbl.dataset.tipTitle = sec.label;
      lbl.dataset.tip = sec.desc;
    }
    lbl.append(' ', el('span', 'docs-cnt', String(sec.items.length)));
    secEl.append(lbl, ...sec.items.map(docRow));
    frag.appendChild(secEl);
  }
  dom.bodyEl.classList.toggle('is-lines', !summaries);
  dom.bodyEl.replaceChildren(frag);
  dom.bodyEl.scrollTop = 0;
  markHits(dom.bodyEl, tokens);

  const dates = filtered.map((d) => d.date).filter(Boolean).sort();
  const span = dates.length ? ` · ${formatDocDate(dates[0])} – ${formatDocDate(dates.at(-1))}` : '';
  dom.statEl.textContent = `${filtered.length} / ${scopeDocs.length}${span}`;
}

function wireGlobalListeners() {
  if (wiredListeners) return;
  wiredListeners = true;
  // Capture phase so Esc and `/` target the open Docs sidebar before app.js closes Live Feed or focuses #q
  document.addEventListener('keydown', (e) => {
    if (!popEl || popEl.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeDocsPopover(true);
      return;
    }
    // Another field, such as the sort menu or the index search, keeps its own keys
    const field = document.activeElement;
    if (field !== frameDom?.searchIn && (/^(INPUT|TEXTAREA|SELECT)$/.test(field?.tagName) || field?.isContentEditable)) return;
    if (e.key === '/' && document.activeElement !== frameDom?.searchIn && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      frameDom?.searchIn?.focus();
      return;
    }
    if (e.key === 'Enter' && document.activeElement === frameDom?.searchIn) {
      e.preventDefault();
      popEl.querySelector('.docs-pop-item')?.click();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      if (document.activeElement?.tagName === 'SELECT') return;
      if (document.activeElement === frameDom?.searchIn && (e.key === 'Home' || e.key === 'End')) return;
      const items = [...popEl.querySelectorAll('.docs-pop-item')];
      if (!items.length) return;
      e.preventDefault();
      const curIdx = items.indexOf(document.activeElement);
      let nextIdx = 0;
      if (e.key === 'Home') nextIdx = 0;
      else if (e.key === 'End') nextIdx = items.length - 1;
      else if (e.key === 'ArrowDown') nextIdx = curIdx < 0 ? 0 : (curIdx + 1) % items.length;
      else if (e.key === 'ArrowUp') nextIdx = curIdx <= 0 ? items.length - 1 : curIdx - 1;
      items[nextIdx].focus();
      items[nextIdx].scrollIntoView?.({ block: 'nearest' });
    }
  }, true);

  // Keep Docs sidebar docked when toggling Live Feed or browsing views; yield cleanly to Verify Kernel or Source Viewer
  window.addEventListener('ppl:view-change', (ev) => {
    if (!popEl || popEl.hidden) return;
    if (ev?.detail?.view === 'verify') closeDocsPopover(false);
    else syncDocsDock();
  });
  window.addEventListener('ppl:viewer-open', () => {
    if (popEl && !popEl.hidden) closeDocsPopover(false);
  });

  // React instantly whenever #live-pane opens or closes so it smoothly slides left/restores
  const liveEl = document.getElementById('live-pane');
  if (liveEl && typeof MutationObserver === 'function' && !livePaneObserver) {
    livePaneObserver = new MutationObserver(() => syncDocsDock());
    livePaneObserver.observe(liveEl, { attributes: true, attributeFilter: ['hidden'] });
  }
}

export function reopenDocsFrame(onOpenDoc = null) {
  ensureDocsCss();
  if (typeof onOpenDoc === 'function') lastOpenDocCb = onOpenDoc;
  buildFrameShell();
  wireGlobalListeners();
  if (!activeBtn) activeBtn = document.getElementById('footer-docs-btn');
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'true');
  rowCache.clear(); // ages count from today
  updateDocsFrame();
  popEl.hidden = false;
  syncDocsDock();
  window.dispatchEvent(new CustomEvent('ppl:docs-open'));
  frameDom?.searchIn?.focus?.();
}

export function toggleDocsPopover(panelKey, triggerBtn, onOpenDoc, resolveContextPanel = null) {
  ensureDocsCss();
  lastOpenDocCb = onOpenDoc || lastOpenDocCb;
  if (typeof resolveContextPanel === 'function') lastResolveCtxFn = resolveContextPanel;

  const resolvedKey = panelKey === 'auto'
    ? (typeof lastResolveCtxFn === 'function' ? lastResolveCtxFn() : 'index')
    : panelKey;
  // On Index or while Live Feed is open on the side, show the complete 104-doc archive; on dedicated subviews, scope to that view.
  const effKey = panelKey === 'auto' && (resolvedKey === 'index' || resolvedKey === 'live')
    ? 'all'
    : (resolvedKey === 'all' ? 'all' : (PANEL_DOCS[resolvedKey] ? resolvedKey : 'all'));

  buildFrameShell();
  wireGlobalListeners();

  if (!popEl.hidden && activeBtn === (triggerBtn || null)) {
    closeDocsPopover(false);
    return;
  }

  if (activeBtn && activeBtn !== triggerBtn) activeBtn.setAttribute('aria-expanded', 'false');
  activeBtn = triggerBtn || null;
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'true');

  activePanel = effKey;
  rowCache.clear(); // ages count from today
  updateDocsFrame();
  popEl.hidden = false;
  syncDocsDock();
  window.dispatchEvent(new CustomEvent('ppl:docs-open'));
  frameDom?.searchIn?.focus?.();
}
