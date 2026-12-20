// PhysProof Live — Strictly Lazy-Loaded Contextual Research & Council Docs Popover UI
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML).
// Imports canonical 4-repo catalog from zero-DOM pure-ESM public/docs_data.js.

import {
  ALL_DOCS,
  PANEL_DOCS,
  REPO_SLUG,
  TRUST_CONTRACTS,
  ghDocUrl,
  lookupDocByToken,
  searchDocsCatalog,
} from './docs_data.js';

export { ALL_DOCS, PANEL_DOCS, REPO_SLUG, TRUST_CONTRACTS, ghDocUrl, lookupDocByToken, searchDocsCatalog };

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensureDocsCss() {
  if (typeof document === 'undefined' || document.getElementById('lv-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lv-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lean_viewer.css');
  document.head.appendChild(link);
}

export const DOCS_VIEW_TABS = [
  ['index', 'ARCHIVE'],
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

const KIND_CLASS = {
  CNL: 'is-cnl',
  DR: 'is-dr',
  SPEC: 'is-spec',
  AUDIT: 'is-audit',
  TRUST: 'is-spec',
  INDEX: 'is-idx',
  GLOSS: 'is-dr',
};

let popEl = null;
let activePanel = '';
let activeBtn = null;
let wiredListeners = false;
let lastOpenDocCb = null;

export function closeDocsPopover(restoreFocus = false) {
  const prevBtn = activeBtn;
  if (popEl) popEl.hidden = true;
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'false');
  activePanel = '';
  activeBtn = null;
  if (restoreFocus && prevBtn && typeof prevBtn.focus === 'function') prevBtn.focus();
}

function renderDocsPopover(panelKey, isFooterAnchor, onOpenDoc) {
  const effKey = PANEL_DOCS[panelKey] ? panelKey : 'index';
  const spec = PANEL_DOCS[effKey];
  if (!spec || !popEl) return;
  activePanel = effKey;

  const frag = document.createDocumentFragment();
  const hdr = document.createElement('div');
  hdr.className = 'docs-pop-hdr';
  const hTxt = document.createElement('span');
  hTxt.textContent = spec.title;
  const xBtn = document.createElement('button');
  xBtn.type = 'button';
  xBtn.className = 'btn btn-xs btn-round';
  xBtn.setAttribute('aria-label', 'Close documents menu');
  xBtn.textContent = '✕';
  xBtn.addEventListener('click', () => closeDocsPopover(true));
  hdr.append(hTxt, xBtn);
  frag.appendChild(hdr);

  // Unified 11-view contextual tab switcher so any panel's docs are 1 click away
  const tabs = document.createElement('div');
  tabs.className = 'docs-pop-tabs';
  tabs.setAttribute('role', 'tablist');
  tabs.setAttribute('aria-label', 'Documentation scope by view');
  for (const [key, lbl] of DOCS_VIEW_TABS) {
    if (!PANEL_DOCS[key]) continue;
    const tb = document.createElement('button');
    tb.type = 'button';
    tb.className = key === effKey ? 'docs-pop-tab active' : 'docs-pop-tab';
    tb.setAttribute('role', 'tab');
    tb.setAttribute('aria-selected', key === effKey ? 'true' : 'false');
    tb.textContent = lbl;
    tb.addEventListener('click', (ev) => {
      ev.stopPropagation();
      renderDocsPopover(key, isFooterAnchor, onOpenDoc);
    });
    tabs.appendChild(tb);
  }
  frag.appendChild(tabs);

  if (spec.subtitle) {
    const sub = document.createElement('div');
    sub.className = 'docs-pop-sub';
    sub.textContent = spec.subtitle;
    frag.appendChild(sub);
  }

  const body = document.createElement('div');
  body.className = 'docs-pop-body';
  body.setAttribute('role', 'menu');

  // Quick-access Interactive Glossary banner inside Docs Hub
  const gLink = document.createElement('a');
  gLink.className = 'docs-pop-item';
  gLink.setAttribute('role', 'menuitem');
  gLink.href = '#glossary';
  gLink.title = 'Open searchable Formal Verification, Lean 4, Physics, OS & Silicon Glossary';
  const gBadge = document.createElement('span');
  gBadge.className = 'docs-pop-badge is-dr';
  gBadge.textContent = 'GLOSSARY';
  const gTitle = document.createElement('span');
  gTitle.className = 'docs-pop-title';
  gTitle.textContent = 'Full Stack Glossary: 119 Terms, 3 Guided Trails & Concept DAG';
  const gTag = document.createElement('span');
  gTag.className = 'docs-pop-repo';
  gTag.textContent = '#glossary';
  gLink.append(gBadge, gTitle, gTag);
  gLink.addEventListener('click', (ev) => {
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
    ev.preventDefault();
    closeDocsPopover(false);
    onOpenDoc?.('glossary', { kind: 'glossary' });
  });
  body.appendChild(gLink);

  for (const grp of spec.groups) {
    const sec = document.createElement('div');
    sec.className = 'docs-pop-sec';
    const gl = document.createElement('div');
    gl.className = 'docs-pop-lbl';
    gl.textContent = grp.label;
    sec.appendChild(gl);
    for (const item of grp.items) {
      const url = ghDocUrl(item.repo, item.path);
      const a = document.createElement('a');
      a.className = 'docs-pop-item';
      a.setAttribute('role', 'menuitem');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.title = `${REPO_SLUG[item.repo]}/${item.path} — click to read in Markdown Viewer (Ctrl+click for GitHub)`;

      const badge = document.createElement('span');
      badge.className = `docs-pop-badge ${KIND_CLASS[item.kind] || ''}`.trim();
      badge.textContent = item.tag;

      const title = document.createElement('span');
      title.className = 'docs-pop-title';
      title.textContent = item.title;

      const repoTag = document.createElement('span');
      repoTag.className = 'docs-pop-repo';
      repoTag.textContent = REPO_SLUG[item.repo] || item.repo;

      a.append(badge, title, repoTag);
      a.addEventListener('click', (ev) => {
        if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
        ev.preventDefault();
        closeDocsPopover(false);
        onOpenDoc?.(url, { kind: 'md', repo: item.repo, relPath: item.path, sha: 'main', githubUrl: url });
      });
      sec.appendChild(a);
    }
    body.appendChild(sec);
  }
  frag.appendChild(body);

  popEl.classList.toggle('docs-pop-footer', isFooterAnchor);
  popEl.classList.toggle('docs-pop-left', !isFooterAnchor && effKey === 'index');
  popEl.replaceChildren(frag);
}

export function toggleDocsPopover(panelKey, triggerBtn, onOpenDoc, resolveContextPanel = null) {
  ensureDocsCss();
  const isFooterAnchor = panelKey === 'auto' || triggerBtn?.id === 'footer-docs-btn' || !triggerBtn;
  const resolvedKey = panelKey === 'auto'
    ? (typeof resolveContextPanel === 'function' ? resolveContextPanel() : 'index')
    : panelKey;
  const effKey = PANEL_DOCS[resolvedKey] ? resolvedKey : 'index';
  lastOpenDocCb = onOpenDoc;

  if (!popEl) {
    popEl = document.createElement('div');
    popEl.id = 'docs-panel-pop';
    popEl.className = 'docs-pop';
    popEl.hidden = true;
    popEl.setAttribute('role', 'dialog');
    popEl.setAttribute('aria-label', 'Contextual Research and Council Documents');
    document.body.appendChild(popEl);
  }

  if (!wiredListeners) {
    wiredListeners = true;
    document.addEventListener('click', (e) => {
      if (!popEl || popEl.hidden) return;
      if (e.target.closest?.('#docs-panel-pop') || e.target.closest?.('button[data-docs-panel]')) return;
      closeDocsPopover(false);
    });
    document.addEventListener('keydown', (e) => {
      if (!popEl || popEl.hidden) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeDocsPopover(true);
        return;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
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
    });
    window.addEventListener('ppl:view-change', () => closeDocsPopover(false));
  }

  if (!popEl.hidden && activeBtn === (triggerBtn || null) && (isFooterAnchor || activePanel === effKey)) {
    closeDocsPopover(false);
    return;
  }

  if (activeBtn && activeBtn !== triggerBtn) activeBtn.setAttribute('aria-expanded', 'false');
  activeBtn = triggerBtn || null;
  if (activeBtn) activeBtn.setAttribute('aria-expanded', 'true');

  renderDocsPopover(effKey, isFooterAnchor, lastOpenDocCb);
  popEl.hidden = false;
  popEl.querySelector('.docs-pop-item')?.focus?.();
}
