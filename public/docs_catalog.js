// PhysProof Live — Strictly Lazy-Loaded Documentation Archive Module Frame
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML, zero emojis).
// Imports canonical 4-repo catalog, dates, summaries & 8 archetypes from pure-ESM public/docs_data.js.

const ASSET_SEARCH = (() => {
  try { return new URL(import.meta.url).search || ''; } catch { return ''; }
})();
const ASSET_V = (() => {
  try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const SVG_NS = 'http://www.w3.org/2000/svg';
const PREFS_KEY = 'ppl_docs_frame_v1';

const [docsData, { COUNTS }] = await Promise.all([
  import(`./docs_data.js${ASSET_SEARCH}`),
  import(`./counts_generated.js${ASSET_SEARCH}`),
]);
export const {
  ALL_DOCS,
  DOC_META,
  DOC_SORT_MODES,
  DOC_TYPES,
  DOC_TYPE_ORDER,
  EARLIEST_DOC_DATE,
  LATEST_DOC_DATE,
  PANEL_DOCS,
  REPO_INFO,
  REPO_SLUG,
  TRUST_CONTRACTS,
  enrichDocItem,
  formatDocDate,
  formatRelativeRecency,
  getRecencyBucket,
  ghDocUrl,
  lookupDocByToken,
  searchDocsCatalog,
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

const REPO_FILTERS = [
  ['all', 'All Repositories', 'ALL'],
  ['physproof', 'PhysProof', 'L6'],
  ['system', 'physproof-system', 'L1–L4'],
  ['forge', 'physproof-forge', 'L6.5'],
  ['live', 'physproof-live', 'L5/L7'],
];

const TYPE_SHORT_DESC = Object.freeze({
  council: 'Rulings & charters',
  research: 'Dossiers & monographs',
  blueprint: 'Plans & locked specs',
  receipt: 'GPU, QEMU & CEGIS runs',
  launch: '/goal & /swarm prompts',
  audit: 'Live site & V8 audits',
  trust: 'TRUST-SCHEMA-v1',
  archive: 'History & repo indexes',
});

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
  all: [
    ['rect', { x: '2', y: '2', width: '4', height: '4', rx: '0.6' }],
    ['rect', { x: '8', y: '2', width: '4', height: '4', rx: '0.6' }],
    ['rect', { x: '2', y: '8', width: '4', height: '4', rx: '0.6' }],
    ['rect', { x: '8', y: '8', width: '4', height: '4', rx: '0.6' }],
  ],
  library: [
    ['path', { d: 'M2.3 2.5h3v9h-3zM5.6 2.5h3v9h-3zM9 3.1l2.7-.6 1 8.8-2.7.6z' }],
  ],
  search: [
    ['circle', { cx: '6.2', cy: '6.2', r: '3.9' }],
    ['path', { d: 'M9.1 9.1l3 3' }],
  ],
  sort: [
    ['path', { d: 'M4.4 2.3v9.4M2.2 9.4l2.2 2.3 2.2-2.3M9.6 11.7V2.3M7.4 4.6l2.2-2.3 2.2 2.3' }],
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
  clock: [
    ['circle', { cx: '7', cy: '7', r: '4.9' }],
    ['path', { d: 'M7 4.2v3l2.1 1.3' }],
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
  const spec = ICON_SPECS[name] || ICON_SPECS.all;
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
        density: p.density === 'compact' ? 'compact' : 'cards',
      };
    }
  } catch (_) {}
  return { sortMode: 'newest', density: 'cards' };
}

function savePrefs(sortMode, density) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify({ sortMode, density })); } catch (_) {}
}

function signalToneClass(doc) {
  const s = String(doc.signal || '').toLowerCase();
  if (doc.doc_type === 'trust') return 'is-pure';
  if (s.includes('reject')) return 'is-ax';
  if (s.includes('pivot') || s.includes('defer') || s.includes('hold')) return 'is-sorry';
  if (s.includes('approved') || s.includes('pass') || s.includes('go ·') || s.includes('mutants') || s.includes('0-ax')) return 'is-pure';
  if (s.includes('grade a') || s.includes('monograph') || s.includes('synthesis')) return 'is-live';
  if (s.includes('superseded')) return 'is-muted';
  return 'is-neutral';
}

function formatWordsBadge(doc) {
  if (!doc.words) return '';
  const wLabel = doc.words >= 1000 ? `${(doc.words / 1000).toFixed(1)}k words` : `${doc.words} words`;
  return doc.read_min ? `~${doc.read_min} min · ${wLabel}` : wLabel;
}

const initPrefs = loadPrefs();
let popEl = null;
let livePaneObserver = null;
let activePanel = 'all';
let activeType = 'all';
let activeRepo = 'all';
let sortMode = initPrefs.sortMode;
let density = initPrefs.density;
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

function resetExpandState() {
  isExpanded = false;
  if (popEl) popEl.classList.remove('is-expanded');
  if (frameDom?.expandIcoWrap) frameDom.expandIcoWrap.replaceChildren(makeIcon('expand', 'docs-btn-ico'));
  if (frameDom?.expandLbl) frameDom.expandLbl.textContent = 'EXPAND';
  if (frameDom?.expandBtn) frameDom.expandBtn.setAttribute('aria-label', 'Expand documentation sidebar');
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

export function isDocsPopoverOpen() {
  return Boolean(popEl && !popEl.hidden);
}

function getScopedDocs(panelKey) {
  if (!panelKey || panelKey === 'all') return ALL_DOCS;
  const spec = PANEL_DOCS[panelKey];
  if (!spec) return ALL_DOCS;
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
  return out;
}

function matchesSearch(doc, tokens) {
  if (!tokens.length) return true;
  const tm = DOC_TYPES[doc.doc_type];
  const hay = `${doc.title} ${doc.summary} ${doc.signal} ${doc.date} ${doc.doc_type} ${tm?.fullLabel || ''} ${tm?.descriptor || ''} ${doc.ref_id} ${doc.tag} ${doc.repo} ${doc.repo_slug} ${doc.path} ${(doc.panels || []).join(' ')}`.toLowerCase();
  return tokens.every((t) => hay.includes(t));
}

function matchesRepo(doc, repoKey) {
  if (!repoKey || repoKey === 'all') return true;
  if (repoKey === 'system') return doc.repo === 'system' || doc.repo === 'metal';
  return doc.repo === repoKey;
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
      if (items.length) sections.push({ key: grp.label, label: grp.label, desc: '', icon: '', tone: '', items });
    }
    return sections;
  }

  const ordered = sortDocs(docs, mode === 'curated' ? 'newest' : mode);
  if (mode === 'depth') {
    return [{
      key: 'depth',
      label: 'RANKED BY READING DEPTH & TECHNICAL SCOPE',
      desc: 'Longest monographs, audits & comprehensive architecture treatises first',
      icon: 'research',
      tone: 'is-research',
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
        icon: t,
        tone: meta.badgeClass,
        items,
      });
    }
    return out;
  }
  if (mode === 'repo') {
    const order = ['physproof', 'system', 'forge', 'live'];
    const buckets = new Map(order.map((r) => [r, []]));
    for (const d of ordered) {
      const rk = d.repo === 'metal' ? 'system' : d.repo;
      if (buckets.has(rk)) buckets.get(rk).push(d);
    }
    return order
      .filter((r) => buckets.get(r).length > 0)
      .map((r) => {
        const info = REPO_INFO[r];
        return {
          key: r,
          label: `${info.slug.toUpperCase()} · ${info.layer}`,
          desc: info.label,
          icon: 'library',
          tone: '',
          items: buckets.get(r),
        };
      });
  }
  if (mode === 'oldest') {
    const byMonth = new Map();
    for (const d of ordered) {
      const ym = d.date ? String(d.date).slice(0, 7) : 'NO DATE';
      const lbl = ym === '2026-11' ? 'NOVEMBER 2026 · ORIGINS' : ym === '2026-12' ? 'DECEMBER 2026 · CHRONOLOGICAL' : ym;
      if (!byMonth.has(ym)) byMonth.set(ym, { key: ym, label: lbl, desc: 'Earliest to most recent', icon: 'clock', tone: '', items: [] });
      byMonth.get(ym).items.push(d);
    }
    return [...byMonth.values()];
  }

  // Default: 'newest' — crisp recency horizons
  const bucketOrder = ['latest', 'week', 'dec', 'earlier', 'living'];
  const buckets = new Map();
  for (const d of ordered) {
    const b = getRecencyBucket(d.date, LATEST_DOC_DATE, d.living);
    if (!buckets.has(b.key)) buckets.set(b.key, { key: b.key, label: b.label, desc: b.desc, icon: b.key === 'living' ? 'trust' : 'clock', tone: b.key === 'latest' ? 'is-research' : b.key === 'living' ? 'is-trust' : '', items: [] });
    buckets.get(b.key).items.push(d);
  }
  return bucketOrder.filter((k) => buckets.has(k)).map((k) => buckets.get(k));
}

function buildDocCard(doc, compact, onOpenDoc) {
  const url = ghDocUrl(doc.repo, doc.path);
  const tMeta = DOC_TYPES[doc.doc_type] || DOC_TYPES.blueprint;
  const repoInfo = REPO_INFO[doc.repo] || REPO_INFO.physproof;

  const card = document.createElement('a');
  card.className = compact ? `docs-pop-item docs-card is-compact ${tMeta.badgeClass}` : `docs-pop-item docs-card ${tMeta.badgeClass}`;
  card.setAttribute('role', 'menuitem');
  card.href = url;
  card.target = '_blank';
  card.rel = 'noopener';
  card.dataset.docType = doc.doc_type;
  card.dataset.docDate = doc.date;
  card.dataset.docRepo = doc.repo;
  card.dataset.tipKey = `docs.type_${doc.doc_type}`;
  card.dataset.tipLive = `${repoInfo.slug}/${doc.path} · ${formatDocDate(doc.date)}`;

  // Row 1: Archetype symbol + human label | Title | Tabular Date + Recency
  const top = document.createElement('div');
  top.className = 'docs-card-top';

  const badge = document.createElement('span');
  badge.className = `docs-pop-badge ${tMeta.badgeClass}`;
  badge.append(makeIcon(doc.doc_type, 'docs-badge-ico'), document.createTextNode(tMeta.label));

  const title = document.createElement('span');
  title.className = 'docs-pop-title';
  title.textContent = doc.title;

  const dateCol = document.createElement('span');
  dateCol.className = 'docs-date-col';
  const dateTxt = document.createElement('time');
  dateTxt.className = 'docs-date-txt';
  dateTxt.setAttribute('datetime', doc.date);
  dateTxt.textContent = doc.living ? `Rev ${formatDocDate(doc.date)}` : formatDocDate(doc.date);

  const relTxt = document.createElement('span');
  const relLabel = doc.living ? 'Living' : formatRelativeRecency(doc.date, LATEST_DOC_DATE);
  relTxt.className = doc.living
    ? 'docs-recency is-living'
    : relLabel === 'Latest' || relLabel === '1d ago' || relLabel === '2d ago'
      ? 'docs-recency is-fresh'
      : 'docs-recency';
  relTxt.textContent = relLabel;

  dateCol.append(dateTxt, relTxt);
  top.append(badge, title, dateCol);
  card.appendChild(top);

  // Row 2: Plain-English summary (Cards mode)
  if (!compact && doc.summary) {
    const sum = document.createElement('p');
    sum.className = 'docs-card-summary';
    sum.textContent = doc.summary;
    card.appendChild(sum);
  }

  // Row 3: Descriptors, Verdict/Grade signal, Stack Layer, Read Depth & Quiet Ref ID
  if (!compact) {
    const meta = document.createElement('div');
    meta.className = 'docs-card-meta';

    const leftMeta = document.createElement('span');
    leftMeta.className = 'docs-meta-l';

    if (doc.signal) {
      const sig = document.createElement('span');
      sig.className = `docs-signal ${signalToneClass(doc)}`;
      sig.textContent = doc.signal;
      leftMeta.appendChild(sig);
    }

    const repoPill = document.createElement('span');
    repoPill.className = 'docs-pop-repo';
    repoPill.textContent = `${repoInfo.layer} · ${repoInfo.short}`;
    leftMeta.appendChild(repoPill);

    const readStr = formatWordsBadge(doc);
    if (readStr) {
      const rd = document.createElement('span');
      rd.className = 'docs-read-meta';
      rd.textContent = readStr;
      leftMeta.appendChild(rd);
    }

    const rightMeta = document.createElement('span');
    rightMeta.className = 'docs-meta-r';

    if (doc.ref_id) {
      const refEl = document.createElement('span');
      refEl.className = 'docs-ref-id';
      refEl.textContent = doc.ref_id;
      rightMeta.appendChild(refEl);
    }

    const ghBtn = document.createElement('span');
    ghBtn.className = 'docs-gh-ico';
    ghBtn.dataset.openGithub = '1';
    ghBtn.dataset.tipKey = 'docs.open_github';
    ghBtn.dataset.tipLive = `${repoInfo.slug}/${doc.path}`;
    ghBtn.appendChild(makeIcon('ext', 'docs-ext-svg'));
    rightMeta.appendChild(ghBtn);

    meta.append(leftMeta, rightMeta);
    card.appendChild(meta);
  }

  card.addEventListener('click', (ev) => {
    if (ev.target?.closest?.('[data-open-github="1"]')) {
      ev.stopPropagation();
      return;
    }
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    ev.preventDefault();
    if (typeof onOpenDoc === 'function') {
      // Lean/Markdown viewer fires `ppl:viewer-open` synchronously upon opening so #live-pane never jumps
      onOpenDoc(url, { kind: 'md', repo: doc.repo, relPath: doc.path, sha: 'main', githubUrl: url });
    } else {
      closeDocsPopover(false);
    }
  });

  return card;
}

function buildFrameShell() {
  if (frameDom) return frameDom;

  popEl = document.createElement('aside');
  popEl.id = 'docs-panel-pop';
  popEl.className = 'docs-pop docs-frame';
  popEl.hidden = true;
  popEl.setAttribute('role', 'complementary');
  popEl.setAttribute('aria-label', 'PhysProof Documentation Archive Sidebar');

  // 1. Module Title Header
  const hdr = document.createElement('div');
  hdr.className = 'docs-pop-hdr docs-frame-hdr';
  hdr.dataset.tipKey = 'docs.frame_hdr';

  const hdrLeft = document.createElement('div');
  hdrLeft.className = 'docs-hdr-l';
  hdrLeft.appendChild(makeIcon('library', 'docs-hdr-ico'));
  const titleEl = document.createElement('span');
  titleEl.className = 'docs-hdr-title';
  titleEl.textContent = 'PHYSPROOF DOCUMENTATION ARCHIVE';
  const statsPill = document.createElement('span');
  statsPill.className = 'docs-hdr-pill';
  statsPill.textContent = `${ALL_DOCS.length} DOCS · ${formatDocDate(EARLIEST_DOC_DATE)} – ${formatDocDate(LATEST_DOC_DATE)}`;
  hdrLeft.append(titleEl, statsPill);

  const hdrRight = document.createElement('div');
  hdrRight.className = 'docs-hdr-r';

  const glossBtn = document.createElement('button');
  glossBtn.type = 'button';
  glossBtn.className = 'btn btn-xs docs-gloss-btn';
  glossBtn.dataset.tipKey = 'docs.glossary_btn';
  glossBtn.append(makeIcon('glossary', 'docs-btn-ico'), document.createTextNode(`GLOSSARY · ${COUNTS.glossary_terms}`));
  glossBtn.addEventListener('click', () => {
    if (typeof lastOpenDocCb === 'function') lastOpenDocCb('glossary', { kind: 'glossary' });
    else closeDocsPopover(false);
  });

  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = 'btn btn-xs docs-expand-btn';
  expandBtn.dataset.tipKey = 'docs.expand';
  expandBtn.setAttribute('aria-label', 'Expand documentation sidebar');
  const expandIcoWrap = document.createElement('span');
  expandIcoWrap.className = 'docs-expand-ico';
  expandIcoWrap.appendChild(makeIcon('expand', 'docs-btn-ico'));
  const expandLbl = document.createElement('span');
  expandLbl.textContent = 'EXPAND';
  expandBtn.append(expandIcoWrap, expandLbl);
  expandBtn.addEventListener('click', () => {
    isExpanded = !isExpanded;
    popEl.classList.toggle('is-expanded', isExpanded);
    expandIcoWrap.replaceChildren(makeIcon(isExpanded ? 'restore' : 'expand', 'docs-btn-ico'));
    expandLbl.textContent = isExpanded ? 'RESTORE' : 'EXPAND';
    expandBtn.setAttribute('aria-label', isExpanded ? 'Restore documentation sidebar' : 'Expand documentation sidebar');
    syncDocsDock();
  });

  const xBtn = document.createElement('button');
  xBtn.type = 'button';
  xBtn.className = 'btn btn-xs btn-round';
  xBtn.dataset.tipKey = 'docs.close';
  xBtn.setAttribute('aria-label', 'Close documentation archive frame');
  xBtn.textContent = '✕';
  xBtn.addEventListener('click', () => closeDocsPopover(true));

  hdrRight.append(glossBtn, expandBtn, xBtn);
  hdr.append(hdrLeft, hdrRight);

  // 2. View Scope Tab Bar (ALL + 11 Observatory Views)
  const tabsEl = document.createElement('div');
  tabsEl.className = 'docs-pop-tabs';
  tabsEl.setAttribute('role', 'tablist');
  tabsEl.setAttribute('aria-label', 'Documentation scope by observatory view');
  const tabBtns = new Map();
  for (const [key, lbl] of [['all', 'ALL DOCS'], ...DOCS_VIEW_TABS]) {
    if (key !== 'all' && !PANEL_DOCS[key]) continue;
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = 'docs-pop-tab';
    tb.setAttribute('role', 'tab');
    tb.dataset.scopeTab = key;
    tb.dataset.tipKey = 'docs.scope_tab';
    const cnt = key === 'all' ? ALL_DOCS.length : getScopedDocs(key).length;
    const tName = document.createElement('span');
    tName.textContent = lbl;
    const tCnt = document.createElement('span');
    tCnt.className = 'docs-tab-cnt';
    tCnt.textContent = String(cnt);
    tb.append(tName, tCnt);
    tb.addEventListener('click', (ev) => {
      ev.stopPropagation();
      activePanel = key;
      updateDocsFrame();
    });
    tabBtns.set(key, tb);
    tabsEl.appendChild(tb);
  }

  // 3. Split Module Interior: Left Symbology & Repo Rail + Right Controls & Document Feed
  const gridEl = document.createElement('div');
  gridEl.className = 'docs-frame-grid';

  const railEl = document.createElement('aside');
  railEl.className = 'docs-rail';
  railEl.setAttribute('aria-label', 'Document types and repository filters');

  const typeHdr = document.createElement('div');
  typeHdr.className = 'docs-rail-hdr';
  typeHdr.dataset.tipKey = 'docs.rail_types';
  typeHdr.textContent = 'DOCUMENT TYPES';
  const typeListEl = document.createElement('div');
  typeListEl.className = 'docs-rail-list';

  const repoHdr = document.createElement('div');
  repoHdr.className = 'docs-rail-hdr';
  repoHdr.dataset.tipKey = 'docs.rail_repos';
  repoHdr.textContent = 'REPOSITORIES';
  const repoListEl = document.createElement('div');
  repoListEl.className = 'docs-rail-list docs-rail-repos';

  railEl.append(typeHdr, typeListEl, repoHdr, repoListEl);

  const mainEl = document.createElement('div');
  mainEl.className = 'docs-main';

  // Toolbar: Search + Sort + Density + Reset
  const barEl = document.createElement('div');
  barEl.className = 'docs-toolbar';

  const searchWrap = document.createElement('div');
  searchWrap.className = 'docs-search-wrap';
  searchWrap.appendChild(makeIcon('search', 'docs-search-ico'));
  const searchIn = document.createElement('input');
  searchIn.type = 'search';
  searchIn.className = 'docs-search-in';
  searchIn.placeholder = 'Search title, summary, verdict, date, or ID…';
  searchIn.autocomplete = 'off';
  searchIn.spellcheck = false;
  searchIn.setAttribute('aria-label', 'Search documentation archive');
  searchIn.dataset.tipKey = 'docs.search';
  searchIn.addEventListener('input', () => {
    searchQuery = searchIn.value;
    updateDocsFrame();
  });
  const searchClearBtn = document.createElement('button');
  searchClearBtn.type = 'button';
  searchClearBtn.className = 'docs-search-clr';
  searchClearBtn.setAttribute('aria-label', 'Clear search');
  searchClearBtn.textContent = '✕';
  searchClearBtn.hidden = true;
  searchClearBtn.addEventListener('click', () => {
    searchQuery = '';
    searchIn.value = '';
    updateDocsFrame();
    searchIn.focus();
  });
  searchWrap.append(searchIn, searchClearBtn);

  const sortWrap = document.createElement('div');
  sortWrap.className = 'docs-sort-wrap';
  sortWrap.dataset.tipKey = 'docs.sort';
  sortWrap.appendChild(makeIcon('sort', 'docs-sort-ico'));
  const sortSel = document.createElement('select');
  sortSel.className = 'sel docs-sort-sel';
  sortSel.setAttribute('aria-label', 'Sort documents');
  for (const m of DOC_SORT_MODES) {
    const opt = document.createElement('option');
    opt.value = m.id;
    opt.textContent = m.label;
    sortSel.appendChild(opt);
  }
  sortSel.value = sortMode;
  sortSel.addEventListener('change', () => {
    sortMode = sortSel.value;
    savePrefs(sortMode, density);
    updateDocsFrame();
  });
  sortWrap.appendChild(sortSel);

  const densityGrp = document.createElement('div');
  densityGrp.className = 'docs-density-grp';
  densityGrp.setAttribute('role', 'group');
  densityGrp.setAttribute('aria-label', 'Document list density');
  densityGrp.dataset.tipKey = 'docs.density';
  const cardsBtn = document.createElement('button');
  cardsBtn.type = 'button';
  cardsBtn.className = 'docs-dens-btn';
  cardsBtn.textContent = 'CARDS';
  cardsBtn.addEventListener('click', () => {
    density = 'cards';
    savePrefs(sortMode, density);
    updateDocsFrame();
  });
  const compactBtn = document.createElement('button');
  compactBtn.type = 'button';
  compactBtn.className = 'docs-dens-btn';
  compactBtn.textContent = 'COMPACT';
  compactBtn.addEventListener('click', () => {
    density = 'compact';
    savePrefs(sortMode, density);
    updateDocsFrame();
  });
  densityGrp.append(cardsBtn, compactBtn);

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'btn btn-xs docs-reset-btn';
  resetBtn.textContent = 'RESET';
  resetBtn.dataset.tipKey = 'docs.reset';
  resetBtn.hidden = true;
  resetBtn.addEventListener('click', () => {
    activeType = 'all';
    activeRepo = 'all';
    searchQuery = '';
    searchIn.value = '';
    updateDocsFrame();
  });

  barEl.append(searchWrap, sortWrap, densityGrp, resetBtn);

  // Context & Archetype Descriptor Banner
  const ctxBar = document.createElement('div');
  ctxBar.className = 'docs-pop-sub docs-ctx-bar';
  const ctxLeft = document.createElement('div');
  ctxLeft.className = 'docs-ctx-l';
  const ctxRight = document.createElement('div');
  ctxRight.className = 'docs-ctx-r';
  ctxBar.append(ctxLeft, ctxRight);

  // Scrollable Document Feed Body
  const bodyEl = document.createElement('div');
  bodyEl.className = 'docs-pop-body';
  bodyEl.setAttribute('role', 'menu');

  mainEl.append(barEl, ctxBar, bodyEl);
  gridEl.append(railEl, mainEl);

  // 4. Footer Status Bar
  const ftrEl = document.createElement('div');
  ftrEl.className = 'docs-frame-ftr';
  const ftrStat = document.createElement('span');
  ftrStat.className = 'docs-ftr-stat';
  const ftrKeys = document.createElement('span');
  ftrKeys.className = 'docs-ftr-keys';
  const addKeyHint = (k, lbl) => {
    const kbd = document.createElement('kbd');
    kbd.textContent = k;
    ftrKeys.append(kbd, document.createTextNode(` ${lbl} `));
  };
  addKeyHint('/', 'search ·');
  addKeyHint('↑↓', 'navigate ·');
  addKeyHint('Enter', 'read ·');
  addKeyHint('Esc', 'close');
  ftrEl.append(ftrStat, ftrKeys);

  popEl.append(hdr, tabsEl, gridEl, ftrEl);
  document.body.appendChild(popEl);

  frameDom = {
    titleEl,
    statsPill,
    expandBtn,
    expandIcoWrap,
    expandLbl,
    tabBtns,
    typeListEl,
    repoListEl,
    searchIn,
    searchClearBtn,
    sortSel,
    cardsBtn,
    compactBtn,
    resetBtn,
    ctxLeft,
    ctxRight,
    bodyEl,
    ftrStat,
  };
  return frameDom;
}

function updateDocsFrame() {
  const dom = buildFrameShell();
  const scopeDocs = getScopedDocs(activePanel);
  const qTokens = String(searchQuery || '').trim().toLowerCase().split(/\s+/).filter(Boolean);

  // Update header scope title
  const panelSpec = activePanel === 'all' ? null : PANEL_DOCS[activePanel];
  dom.titleEl.textContent = panelSpec ? panelSpec.title : 'PHYSPROOF DOCUMENTATION ARCHIVE';

  // Sync top view scope tabs
  for (const [key, tb] of dom.tabBtns) {
    const isActive = key === activePanel;
    tb.classList.toggle('active', isActive);
    tb.setAttribute('aria-selected', isActive ? 'true' : 'false');
  }

  // Filter pools for accurate faceted counts
  const qDocs = scopeDocs.filter((d) => matchesSearch(d, qTokens));
  const typeFacetPool = qDocs.filter((d) => matchesRepo(d, activeRepo));
  const repoFacetPool = qDocs.filter((d) => activeType === 'all' || d.doc_type === activeType);
  const filtered = typeFacetPool.filter((d) => activeType === 'all' || d.doc_type === activeType);

  // Sync toolbar state
  dom.searchClearBtn.hidden = !searchQuery;
  dom.sortSel.value = sortMode;
  dom.cardsBtn.classList.toggle('active', density === 'cards');
  dom.cardsBtn.setAttribute('aria-pressed', density === 'cards' ? 'true' : 'false');
  dom.compactBtn.classList.toggle('active', density === 'compact');
  dom.compactBtn.setAttribute('aria-pressed', density === 'compact' ? 'true' : 'false');
  dom.resetBtn.hidden = activeType === 'all' && activeRepo === 'all' && !searchQuery;

  // Rebuild Left Rail: Document Types with SVG iconography, short descriptor & live counts
  const typeCounts = new Map();
  for (const d of typeFacetPool) typeCounts.set(d.doc_type, (typeCounts.get(d.doc_type) || 0) + 1);
  const typeFrag = document.createDocumentFragment();

  const allTypeBtn = document.createElement('button');
  allTypeBtn.type = 'button';
  allTypeBtn.className = activeType === 'all' ? 'docs-rail-btn active' : 'docs-rail-btn';
  allTypeBtn.dataset.tipKey = 'docs.type_all';
  allTypeBtn.appendChild(makeIcon('all', 'docs-rail-ico'));
  const allTxt = document.createElement('span');
  allTxt.className = 'docs-rail-txt';
  const allMain = document.createElement('span');
  allMain.className = 'docs-rail-name';
  allMain.textContent = 'All Types';
  const allSub = document.createElement('span');
  allSub.className = 'docs-rail-desc';
  allSub.textContent = 'Every document class';
  allTxt.append(allMain, allSub);
  const allCnt = document.createElement('span');
  allCnt.className = 'docs-rail-cnt';
  allCnt.textContent = String(typeFacetPool.length);
  allTypeBtn.append(allTxt, allCnt);
  allTypeBtn.addEventListener('click', () => {
    activeType = 'all';
    updateDocsFrame();
  });
  typeFrag.appendChild(allTypeBtn);

  for (const tid of DOC_TYPE_ORDER) {
    const meta = DOC_TYPES[tid];
    const cnt = typeCounts.get(tid) || 0;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `docs-rail-btn ${meta.badgeClass}${activeType === tid ? ' active' : ''}${cnt === 0 ? ' is-zero' : ''}`;
    b.dataset.docType = tid;
    b.dataset.tipKey = `docs.type_${tid}`;
    b.appendChild(makeIcon(tid, 'docs-rail-ico'));
    const txt = document.createElement('span');
    txt.className = 'docs-rail-txt';
    const nm = document.createElement('span');
    nm.className = 'docs-rail-name';
    nm.textContent = meta.label;
    const ds = document.createElement('span');
    ds.className = 'docs-rail-desc';
    ds.textContent = TYPE_SHORT_DESC[tid] || '';
    txt.append(nm, ds);
    const cEl = document.createElement('span');
    cEl.className = 'docs-rail-cnt';
    cEl.textContent = String(cnt);
    b.append(txt, cEl);
    b.addEventListener('click', () => {
      activeType = activeType === tid ? 'all' : tid;
      updateDocsFrame();
    });
    typeFrag.appendChild(b);
  }
  dom.typeListEl.replaceChildren(typeFrag);

  // Rebuild Left Rail: Repositories
  const repoFrag = document.createDocumentFragment();
  for (const [rk, rLabel, rLayer] of REPO_FILTERS) {
    const cnt = rk === 'all' ? repoFacetPool.length : repoFacetPool.filter((d) => matchesRepo(d, rk)).length;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `docs-repo-btn${activeRepo === rk ? ' active' : ''}${cnt === 0 ? ' is-zero' : ''}`;
    b.dataset.tipKey = 'docs.repo_filter';
    const lTag = document.createElement('span');
    lTag.className = 'docs-repo-layer';
    lTag.textContent = rLayer;
    const nm = document.createElement('span');
    nm.className = 'docs-repo-name';
    nm.textContent = rLabel;
    const cEl = document.createElement('span');
    cEl.className = 'docs-rail-cnt';
    cEl.textContent = String(cnt);
    b.append(lTag, nm, cEl);
    b.addEventListener('click', () => {
      activeRepo = activeRepo === rk ? 'all' : rk;
      updateDocsFrame();
    });
    repoFrag.appendChild(b);
  }
  dom.repoListEl.replaceChildren(repoFrag);

  // Context & Archetype Descriptor Banner
  const ctxFrag = document.createDocumentFragment();
  if (activeType !== 'all' && DOC_TYPES[activeType]) {
    const tm = DOC_TYPES[activeType];
    const pill = document.createElement('span');
    pill.className = `docs-pop-badge ${tm.badgeClass}`;
    pill.append(makeIcon(activeType, 'docs-badge-ico'), document.createTextNode(tm.fullLabel));
    const desc = document.createElement('span');
    desc.className = 'docs-ctx-desc';
    desc.textContent = tm.descriptor;
    ctxFrag.append(pill, desc);
  } else {
    const desc = document.createElement('span');
    desc.className = 'docs-ctx-desc';
    desc.textContent = panelSpec
      ? panelSpec.subtitle
      : 'Complete 4-repo library of Council rulings, Deep Research monographs, blueprints, receipts & TRUST.md contracts.';
    ctxFrag.appendChild(desc);
  }
  dom.ctxLeft.replaceChildren(ctxFrag);

  const minDate = filtered.reduce((m, d) => (d.date < m ? d.date : m), filtered[0]?.date || EARLIEST_DOC_DATE);
  const maxDate = filtered.reduce((m, d) => (d.date > m ? d.date : m), filtered[0]?.date || LATEST_DOC_DATE);
  const spanStr = filtered.length ? (minDate === maxDate ? formatDocDate(maxDate) : `${formatDocDate(minDate)} – ${formatDocDate(maxDate)}`) : 'No matches';
  dom.ctxRight.textContent = `${filtered.length} / ${scopeDocs.length} docs`;

  // Render Grouped Document Cards
  const bodyFrag = document.createDocumentFragment();
  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'docs-empty';
    const emT = document.createElement('div');
    emT.className = 'docs-empty-title';
    emT.textContent = 'No documents match the current scope and filters.';
    const emB = document.createElement('button');
    emB.type = 'button';
    emB.className = 'btn btn-xs';
    emB.textContent = `SHOW ALL ${ALL_DOCS.length} DOCUMENTS`;
    emB.addEventListener('click', () => {
      activePanel = 'all';
      activeType = 'all';
      activeRepo = 'all';
      searchQuery = '';
      dom.searchIn.value = '';
      updateDocsFrame();
    });
    empty.append(emT, emB);
    bodyFrag.appendChild(empty);
  } else {
    const sections = groupDocsForDisplay(filtered, activePanel, sortMode);
    const isCompact = density === 'compact';
    for (const sec of sections) {
      const secEl = document.createElement('section');
      secEl.className = 'docs-pop-sec';
      const lblRow = document.createElement('div');
      lblRow.className = `docs-pop-lbl ${sec.tone || ''}`.trim();
      const lblL = document.createElement('span');
      lblL.className = 'docs-sec-l';
      if (sec.icon) lblL.appendChild(makeIcon(sec.icon, 'docs-sec-ico'));
      const lblTxt = document.createElement('span');
      lblTxt.textContent = sec.label;
      const lblCnt = document.createElement('span');
      lblCnt.className = 'docs-sec-cnt';
      lblCnt.textContent = String(sec.items.length);
      lblL.append(lblTxt, lblCnt);
      lblRow.appendChild(lblL);
      if (sec.desc) {
        const lblDesc = document.createElement('span');
        lblDesc.className = 'docs-sec-desc';
        lblDesc.textContent = sec.desc;
        lblRow.appendChild(lblDesc);
      }
      secEl.appendChild(lblRow);

      const listWrap = document.createElement('div');
      listWrap.className = isCompact ? 'docs-card-list is-compact' : 'docs-card-list';
      for (const doc of sec.items) {
        listWrap.appendChild(buildDocCard(doc, isCompact, lastOpenDocCb));
      }
      secEl.appendChild(listWrap);
      bodyFrag.appendChild(secEl);
    }
  }
  dom.bodyEl.replaceChildren(bodyFrag);
  dom.bodyEl.scrollTop = 0;

  // Footer live summary
  const sortObj = DOC_SORT_MODES.find((m) => m.id === sortMode) || DOC_SORT_MODES[0];
  dom.ftrStat.textContent = `${filtered.length} of ${ALL_DOCS.length} docs · ${sortObj.label} · ${spanStr}`;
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
    if (e.key === '/' && document.activeElement !== frameDom?.searchIn && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      frameDom?.searchIn?.focus();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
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
  updateDocsFrame();
  popEl.hidden = false;
  syncDocsDock();
  window.dispatchEvent(new CustomEvent('ppl:docs-open'));
  frameDom?.searchIn?.focus?.();
}
