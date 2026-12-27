// PhysProof Live — Strictly Lazy-Loaded Persistent-DOM Interactive Full-Stack Glossary
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML, zero emojis, 0 Hz static).

const ASSET_SEARCH = (() => {
  try { return new URL(import.meta.url).search || ''; } catch { return ''; }
})();
const [glossaryData, glossaryMatch, { appendRichSpan }] = await Promise.all([
  import(`./glossary_data.js${ASSET_SEARCH}`),
  import(`./glossary_match.js${ASSET_SEARCH}`),
  import(`./rich_span.js${ASSET_SEARCH}`),
]);

let glyphsModPromise = null;
function ensureGlyphStylesheet() {
  if (typeof document === 'undefined' || !document.head || document.getElementById('sg-glyphs-css')) return;
  const link = document.createElement('link');
  link.id = 'sg-glyphs-css';
  link.rel = 'stylesheet';
  link.href = `/glossary_glyphs.css${ASSET_SEARCH}`;
  document.head.appendChild(link);
}
function loadGlyphsModule() {
  ensureGlyphStylesheet();
  if (!glyphsModPromise) glyphsModPromise = import(`./glossary_glyphs.js${ASSET_SEARCH}`).catch(() => null);
  return glyphsModPromise;
}

export const {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  GLOSSARY_TRAILS,
  DEFAULT_GLOSSARY_METRICS,
  formatGlossaryProse,
  getGlossaryEntry,
  searchGlossary,
  tokenizeGlossaryQuery,
} = glossaryData;
export const { GLOSSARY_MATCH_INDEX, lookupGlossaryTerm, matchGlossaryTermsInText } = glossaryMatch;

const SVG_NS = 'http://www.w3.org/2000/svg';
function makeReceiptIcon() {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 12 12');
  svg.setAttribute('width', '11');
  svg.setAttribute('height', '11');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(SVG_NS, 'path');
  p.setAttribute('d', 'M6 1L10.5 3v3c0 2.6-1.9 4.5-4.5 5C3.4 10.5 1.5 8.6 1.5 6V3zM4.2 6.2L5.5 7.5 8 4.8');
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.25');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  return svg;
}
const CAT_LABEL = Object.fromEntries(GLOSSARY_CATEGORIES.map((c) => [c.id, c.label]));
const RING_LABEL = {
  cic0: 'CIC₀',
  std3: 'STD-3',
  'b3-crown': 'B3×E3',
  frontier: 'FRONTIER',
  'empirical-c': 'CLASS C',
  concept: '',
  banned: 'BANNED',
};
const MOTION_MODES = [
  ['off', '0 Hz'],
  ['hover', 'HOVER'],
  ['ambient', 'AMBIENT'],
];
const ENTRY_BY_ID = new Map(GLOSSARY_ENTRIES.map((e) => [e.id, e]));
const MAX_COLLAPSED_CHIPS = 6;
const MAX_VISIBLE_DAG = 4;

function syncGlossaryHash(id) {
  try {
    if (typeof history !== 'undefined' && typeof location !== 'undefined' && id) {
      const target = `#glossary/${encodeURIComponent(id)}`;
      if (location.hash !== target) history.replaceState(null, '', target);
    }
  } catch (_) {}
}

function buildDagGroup(prefix, ids, onJumpConcept, metrics) {
  if (!ids || !ids.length) return null;
  const grp = document.createElement('div');
  grp.className = 'lv-gloss-dag-grp';
  const lbl = document.createElement('span');
  lbl.className = 'lv-gloss-dag-lbl';
  lbl.dataset.tipKey = prefix === 'PREREQ' ? 'gloss.dag_prereq' : 'gloss.dag_next';
  lbl.textContent = prefix;
  grp.appendChild(lbl);

  const overflow = [];
  for (let i = 0; i < ids.length; i++) {
    const target = ENTRY_BY_ID.get(ids[i]);
    if (!target) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv-gloss-ref';
    b.textContent = formatGlossaryProse(target.term, metrics).split(' (')[0];
    b.dataset.tipKey = 'gloss.dag_chip';
    b.dataset.tipLive = formatGlossaryProse(target.term, metrics);
    b.addEventListener('click', () => onJumpConcept(target.id));
    if (i >= MAX_VISIBLE_DAG) {
      b.hidden = true;
      overflow.push(b);
    }
    grp.appendChild(b);
  }
  if (overflow.length) {
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'lv-gloss-ref';
    more.textContent = `+${overflow.length}`;
    more.dataset.tipKey = 'gloss.dag_more';
    more.dataset.tipLive = `${overflow.length} more related concepts`;
    more.addEventListener('click', () => {
      const show = overflow[0].hidden;
      for (const el of overflow) el.hidden = !show;
      more.textContent = show ? '−' : `+${overflow.length}`;
    });
    grp.appendChild(more);
  }
  return grp;
}

function countEl(n) {
  const c = document.createElement('span');
  c.className = 'docs-cnt';
  c.textContent = String(n);
  return c;
}

export function renderGlossaryDrawer(container, opts = {}) {
  const {
    initialTerm = '',
    metrics = null,
    liveConceptCounts = null,
    renderLatexNodes = null,
    onOpenSource = null,
    onOpenDoc = null,
    onJumpView = null,
    onVerifyProof = null,
    onCountChange = null,
    onQueryClear = null,
  } = opts;

  const liveMap = liveConceptCounts instanceof Map ? liveConceptCounts : new Map();
  const liveIds = new Set(liveMap.keys());

  let activeCat = 'all';
  let query = '';
  let activeTrailId = '';
  let activeTrailIdx = 0;
  let trailsExpanded = false;
  let kbdIdx = -1;
  let visibleCards = [];

  const targetEntry = initialTerm ? getGlossaryEntry(initialTerm) : null;
  let currentTermId = targetEntry?.id || '';

  const root = document.createElement('div');
  root.className = 'lv-gloss';
  root.tabIndex = -1;

  // 1. Category tab bar + static 0 Hz snapshot-on-open LIVE (N) filter pill
  const topBar = document.createElement('div');
  topBar.className = 'lv-gloss-cats';
  topBar.setAttribute('role', 'tablist');
  topBar.setAttribute('aria-label', 'Glossary categories');
  const catBtns = new Map();

  // 2. Collapsible Guided Curriculum Trails bar (dynamic tracks, 8 stops each, auto-folds on search)
  const trailsWrap = document.createElement('div');

  const trailsToggle = document.createElement('button');
  trailsToggle.type = 'button';
  trailsToggle.className = 'btn lv-gloss-trails-toggle';
  trailsToggle.dataset.tipKey = 'gloss.trails_toggle';
  trailsToggle.setAttribute('aria-expanded', 'false');
  trailsToggle.textContent = `TRAILS ${GLOSSARY_TRAILS.length}`;
  const trailStepper = document.createElement('div');
  trailStepper.className = 'lv-gloss-trail-step';
  trailStepper.hidden = true;

  const trailsList = document.createElement('div');
  trailsList.className = 'lv-gloss-trails-list';
  trailsList.hidden = true;

  const trailBtns = new Map();
  for (const tr of GLOSSARY_TRAILS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv-gloss-trail-btn';
    b.dataset.tipLive = tr.subtitle;
    b.dataset.trailId = tr.id;
    b.dataset.tipKey = 'gloss.trail_card';
    const tName = document.createElement('span');
    tName.className = 'lv-gloss-trail-name';
    tName.textContent = tr.title;
    const tSub = document.createElement('span');
    tSub.className = 'lv-gloss-trail-sub';
    tSub.textContent = tr.stops.map((id) => formatGlossaryProse(ENTRY_BY_ID.get(id)?.term || id, metrics).split(' (')[0]).join(' → ');
    b.append(tName, tSub);
    b.addEventListener('click', () => startTrail(tr.id, 0));
    trailBtns.set(tr.id, b);
    trailsList.appendChild(b);
  }
  trailsToggle.addEventListener('click', () => {
    trailsExpanded = !trailsExpanded;
    trailsList.hidden = !trailsExpanded;
    trailsToggle.setAttribute('aria-expanded', trailsExpanded ? 'true' : 'false');
  });
  trailsWrap.append(trailStepper, trailsList);

  const listEl = document.createElement('div');
  listEl.className = 'lv-gloss-list';
  listEl.id = 'lv-gloss-list';
  listEl.setAttribute('role', 'tabpanel');

  const emptyEl = document.createElement('div');
  emptyEl.className = 'lv-gloss-empty';
  emptyEl.hidden = true;

  // 3. Build ALL <article> cards ONCE (persistent DOM, zero innerHTML, zero inline styles)
  const cardRecs = new Map();
  const canonicalOrder = [];
  const initFrag = document.createDocumentFragment();

  function jumpToConcept(id, syncHash = true) {
    const hit = getGlossaryEntry(id);
    if (!hit) return false;
    currentTermId = hit.id;
    if (activeCat !== 'all' && hit.cat !== activeCat) setActiveCategory('all', false);
    if (query) {
      query = '';
      onQueryClear?.();
    }
    applyFilter(hit.id);
    if (syncHash) syncGlossaryHash(hit.id);
    return true;
  }

  for (const e of GLOSSARY_ENTRIES) {
    const card = document.createElement('article');
    card.className = 'lv-gloss-card';
    card.dataset.glossaryId = e.id;
    card.dataset.slug = e.id;
    if (e.layer) card.dataset.layer = e.layer;
    if (e.trustRing) card.dataset.trustRing = e.trustRing;

    const termStr = formatGlossaryProse(e.term, metrics);
    const techStr = formatGlossaryProse(e.tech, metrics);
    const intStr = formatGlossaryProse(e.intuition, metrics);
    const eqStr = e.eq ? formatGlossaryProse(e.eq, metrics) : '';
    const trapStr = e.trap ? formatGlossaryProse(e.trap, metrics) : '';
    const aliasStr = e.aliases?.length ? `${e.aliases.join(' · ')}` : '';

    const hdr = document.createElement('div');
    hdr.className = 'lv-gloss-card-hdr';
    const sgSlot = document.createElement('span');
    sgSlot.className = 'sg-slot';
    sgSlot.setAttribute('aria-hidden', 'true');
    sgSlot.dataset.sgId = e.id;
    sgSlot.dataset.sgCat = e.cat;
    sgSlot.dataset.sgRing = e.trustRing || 'concept';
    const title = document.createElement('h3');
    title.className = 'lv-gloss-term';
    const termBtn = document.createElement('button');
    termBtn.type = 'button';
    termBtn.setAttribute('aria-expanded', 'false');
    termBtn.dataset.tipTitle = termStr;
    termBtn.dataset.tipTag = [CAT_LABEL[e.cat], e.layer, RING_LABEL[e.trustRing]].filter(Boolean).join(' · ');
    termBtn.dataset.tip = `${eqStr || aliasStr || `#glossary/${e.id}`}\x1e${intStr}`;
    appendRichSpan(termBtn, termStr, { renderLatexNodes });
    title.append(termBtn);
    hdr.append(sgSlot, title);

    const hdrRight = document.createElement('div');
    hdrRight.className = 'lv-gloss-meta';
    const liveCnt = liveMap.get(e.id) || 0;
    if (liveCnt > 0) {
      const lBadge = document.createElement('span');
      lBadge.className = 'lv-gloss-live-tag';
      lBadge.textContent = `LIVE ×${liveCnt}`;
      lBadge.dataset.tipKey = 'gloss.live_tag';
      lBadge.dataset.tipLive = `Seen ${liveCnt} time${liveCnt === 1 ? '' : 's'} in current live session snapshot`;
      hdrRight.appendChild(lBadge);
    }
    if (e.layer) {
      const layerBadge = document.createElement('span');
      layerBadge.className = 'lv-gloss-layer';
      layerBadge.textContent = e.layer;
      hdrRight.appendChild(layerBadge);
    }
    const rLbl = RING_LABEL[e.trustRing];
    if (rLbl) {
      const ringBadge = document.createElement('span');
      ringBadge.className = `lv-gloss-ring is-${e.trustRing}`;
      ringBadge.textContent = rLbl;
      hdrRight.appendChild(ringBadge);
    }
    const catBadge = document.createElement('span');
    catBadge.className = `lv-gloss-cat cat-${e.cat}`;
    catBadge.dataset.tipKey = 'gloss.card_cat';
    catBadge.textContent = CAT_LABEL[e.cat] || e.cat.toUpperCase();

    const permBtn = document.createElement('button');
    permBtn.type = 'button';
    permBtn.className = 'lv-gloss-perm';
    permBtn.textContent = '#';
    permBtn.dataset.tipKey = 'gloss.perm';
    permBtn.dataset.tipLive = `#glossary/${e.id}`;
    permBtn.setAttribute('aria-label', `Copy permalink for ${termStr}`);
    permBtn.addEventListener('click', async () => {
      syncGlossaryHash(e.id);
      const url = typeof location !== 'undefined' ? `${location.origin}/#glossary/${e.id}` : `#glossary/${e.id}`;
      try {
        await navigator.clipboard.writeText(url);
        permBtn.textContent = '✓';
        setTimeout(() => { permBtn.textContent = '#'; }, 1000);
      } catch (_) {}
    });
    hdrRight.append(catBadge, permBtn);
    const main = document.createElement('div');
    main.className = 'lv-gloss-main';
    card.append(hdr, main);

    let al = null;
    if (aliasStr) {
      al = document.createElement('div');
      al.className = 'lv-gloss-aliases';
      appendRichSpan(al, aliasStr, { renderLatexNodes });
      hdr.appendChild(al);
    }
    hdr.appendChild(hdrRight);

    let eqEl = null;
    if (eqStr) {
      eqEl = document.createElement('div');
      eqEl.className = 'lv-gloss-eq';
      appendRichSpan(eqEl, eqStr, { renderLatexNodes });
      main.appendChild(eqEl);
    }

    const techP = document.createElement('p');
    techP.className = 'lv-gloss-tech';
    appendRichSpan(techP, techStr, { renderLatexNodes });
    main.appendChild(techP);

    const intP = document.createElement('p');
    intP.className = 'lv-gloss-int';
    appendRichSpan(intP, intStr, { renderLatexNodes });
    intP.hidden = true;
    main.appendChild(intP);
    const setOpen = (on) => {
      intP.hidden = !on;
      termBtn.setAttribute('aria-expanded', String(on));
    };
    termBtn.addEventListener('click', () => {
      setOpen(intP.hidden);
      currentTermId = e.id;
      syncGlossaryHash(e.id);
    });

    let trapEl = null;
    let trapBody = null;
    if (trapStr) {
      trapEl = document.createElement('p');
      trapEl.className = 'lv-gloss-trap';
      const tLbl = document.createElement('span');
      tLbl.className = 'lv-gloss-trap-lbl';
      tLbl.textContent = 'TRAP ';
      trapBody = document.createElement('span');
      appendRichSpan(trapBody, trapStr, { renderLatexNodes });
      trapEl.append(tLbl, trapBody);
      main.appendChild(trapEl);
    }

    const refs = document.createElement('div');
    refs.className = 'lv-gloss-refs';
    main.appendChild(refs);
    // Action chips (capped <= 6 visible when collapsed + overflow toggle)
    const actionChips = [];
    if (e.verifyProof) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-gloss-ref is-verify';
      b.textContent = '▶ VERIFY';
      b.dataset.tipKey = 'gloss.chip_verify';
      b.dataset.tipLive = e.verifyProof;
      b.addEventListener('click', () => {
        if (onVerifyProof) onVerifyProof(e.verifyProof);
        else onJumpView?.('verify', e.verifyProof);
      });
      actionChips.push(b);
    }
    for (const s of e.sources || []) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-gloss-ref is-src';
      b.textContent = `⊢ ${s.label}`;
      b.dataset.tipKey = 'gloss.chip_src';
      b.dataset.tipLive = s.target;
      b.addEventListener('click', () =>
        onOpenSource?.(s.target, { repo: s.repo || '', relPath: s.relPath || '', pushHistory: true })
      );
      actionChips.push(b);
    }
    for (const d of e.docs || []) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-gloss-ref is-doc';
      b.textContent = `§ ${d.label}`;
      b.dataset.tipKey = 'gloss.chip_doc';
      b.dataset.tipLive = d.path;
      b.addEventListener('click', () =>
        onOpenDoc?.(d.path, { kind: 'md', repo: d.repo || 'physproof', relPath: d.path, sha: 'main', pushHistory: true })
      );
      actionChips.push(b);
    }
    for (const rc of e.receipts || []) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-gloss-ref is-receipt';
      b.append(makeReceiptIcon(), document.createTextNode(` ${rc.label}`));
      const isMd = Boolean(rc.path);
      b.dataset.tipKey = 'gloss.chip_receipt';
      b.dataset.tipLive = isMd ? rc.path : rc.target;
      b.addEventListener('click', () => {
        if (isMd) onOpenDoc?.(rc.path, { kind: 'md', repo: rc.repo || 'live', relPath: rc.path, sha: 'main', pushHistory: true });
        else onOpenSource?.(rc.target, { repo: rc.repo || 'system', pushHistory: true });
      });
      actionChips.push(b);
    }
    if (e.view) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-gloss-ref is-view';
      b.dataset.tipKey = 'gloss.chip_view';
      b.textContent = `${e.view.label} ↗`;
      b.addEventListener('click', () => onJumpView?.(e.view.view, e.view.subTab || null));
      actionChips.push(b);
    }

    if (actionChips.length) {
      const links = document.createElement('div');
      links.className = 'lv-gloss-links';
      const overflowChips = [];
      for (let i = 0; i < actionChips.length; i++) {
        if (i >= MAX_COLLAPSED_CHIPS) {
          actionChips[i].hidden = true;
          overflowChips.push(actionChips[i]);
        }
        links.appendChild(actionChips[i]);
      }
      if (overflowChips.length) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'lv-gloss-ref is-more';
        moreBtn.dataset.tipKey = 'gloss.chip_more';
        moreBtn.textContent = `+${overflowChips.length}`;
        moreBtn.addEventListener('click', () => {
          const reveal = overflowChips[0].hidden;
          for (const oc of overflowChips) oc.hidden = !reveal;
          moreBtn.textContent = reveal ? '−' : `+${overflowChips.length}`;
        });
        links.appendChild(moreBtn);
      }
      refs.appendChild(links);
    }

    // Concept DAG footer (up to 4 links each way, the rest behind +N)
    if (e.prereqs?.length || e.next?.length) {
      const dagEl = document.createElement('div');
      dagEl.className = 'lv-gloss-dag';
      const pGrp = buildDagGroup('PREREQ', e.prereqs, (id) => jumpToConcept(id, true), metrics);
      const nGrp = buildDagGroup('NEXT', e.next, (id) => jumpToConcept(id, true), metrics);
      if (pGrp) dagEl.appendChild(pGrp);
      if (nGrp) dagEl.appendChild(nGrp);
      refs.appendChild(dagEl);
    }

    const rec = {
      id: e.id,
      entry: e,
      card,
      title: termBtn,
      setOpen,
      al,
      eqEl,
      techP,
      intP,
      trapBody,
      termStr,
      aliasStr,
      eqStr,
      techStr,
      intStr,
      trapStr,
      primaryBtn: actionChips[0] || permBtn,
      hlKey: '',
    };
    cardRecs.set(e.id, rec);
    canonicalOrder.push(rec);
    initFrag.appendChild(card);
  }
  initFrag.appendChild(emptyEl);
  listEl.appendChild(initFrag);

  function renderTrailStepper() {
    const tr = GLOSSARY_TRAILS.find((x) => x.id === activeTrailId);
    if (!tr) {
      trailStepper.hidden = true;
      trailStepper.replaceChildren();
      return;
    }
    trailStepper.hidden = false;
    const stopId = tr.stops[activeTrailIdx];
    const stopEntry = ENTRY_BY_ID.get(stopId);
    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn';
    prevBtn.dataset.tipKey = 'gloss.trail_prev';
    prevBtn.textContent = '← PREV';
    prevBtn.disabled = activeTrailIdx <= 0;
    prevBtn.addEventListener('click', () => startTrail(tr.id, activeTrailIdx - 1));

    const posLbl = document.createElement('span');
    posLbl.className = 'lv-gloss-trail-pos';
    posLbl.dataset.tipKey = 'gloss.trail_pos';
    posLbl.textContent = `Stop ${activeTrailIdx + 1}/${tr.stops.length}: ${stopEntry ? formatGlossaryProse(stopEntry.term, metrics).split(' (')[0] : stopId}`;

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn';
    nextBtn.dataset.tipKey = 'gloss.trail_next';
    nextBtn.textContent = 'NEXT →';
    nextBtn.disabled = activeTrailIdx >= tr.stops.length - 1;
    nextBtn.addEventListener('click', () => startTrail(tr.id, activeTrailIdx + 1));

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn';
    clearBtn.textContent = '✕';
    clearBtn.dataset.tipKey = 'gloss.trail_exit';
    clearBtn.addEventListener('click', () => {
      activeTrailId = '';
      for (const b of trailBtns.values()) b.classList.remove('is-active');
      renderTrailStepper();
    });

    trailStepper.replaceChildren(prevBtn, posLbl, nextBtn, clearBtn);
  }

  function startTrail(trailId, idx = 0) {
    const tr = GLOSSARY_TRAILS.find((x) => x.id === trailId);
    if (!tr) return;
    activeTrailId = tr.id;
    activeTrailIdx = Math.max(0, Math.min(tr.stops.length - 1, idx));
    for (const [tid, b] of trailBtns.entries()) b.classList.toggle('is-active', tid === activeTrailId);
    renderTrailStepper();
    jumpToConcept(tr.stops[activeTrailIdx], true);
  }

  // Highlights matching search tokens via <mark class="lv-hl"> inside appendRichSpan (rich_span.js).
  function updateCardHighlights(rec, qTokens, hlKey) {
    if (rec.hlKey === hlKey) return;
    rec.hlKey = hlKey;
    const hlOpts = { queryTokens: qTokens, renderLatexNodes };
    rec.title.replaceChildren();
    appendRichSpan(rec.title, rec.termStr, hlOpts);
    if (rec.al && rec.aliasStr) {
      rec.al.replaceChildren();
      appendRichSpan(rec.al, rec.aliasStr, hlOpts);
    }
    if (rec.eqEl && rec.eqStr) {
      rec.eqEl.replaceChildren();
      appendRichSpan(rec.eqEl, rec.eqStr, hlOpts);
    }
    rec.techP.replaceChildren();
    appendRichSpan(rec.techP, rec.techStr, hlOpts);
    rec.intP.replaceChildren();
    appendRichSpan(rec.intP, rec.intStr, hlOpts);
    if (rec.trapBody && rec.trapStr) {
      rec.trapBody.replaceChildren();
      appendRichSpan(rec.trapBody, rec.trapStr, hlOpts);
    }
  }

  function setKbdFocus(nextIdx) {
    if (kbdIdx >= 0 && visibleCards[kbdIdx]) {
      visibleCards[kbdIdx].card.classList.remove('is-kbd-active');
    }
    if (!visibleCards.length || nextIdx < 0) {
      kbdIdx = -1;
      return;
    }
    kbdIdx = Math.max(0, Math.min(visibleCards.length - 1, nextIdx));
    const rec = visibleCards[kbdIdx];
    rec.card.classList.add('is-kbd-active');
    rec.card.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
  }

  let wasRanked = false;

  function applyFilter(scrollToId = '') {
    const qTokens = tokenizeGlossaryQuery(query);
    const hlKey = qTokens.join('\u0001');
    const items = searchGlossary(query, activeCat, { liveIds });
    onCountChange?.(items.length, GLOSSARY_ENTRIES.length);

    // Auto-fold trails panel during active search
    if (qTokens.length > 0 && trailsExpanded) {
      trailsExpanded = false;
      trailsList.hidden = true;
      trailsToggle.setAttribute('aria-expanded', 'false');
    }

    const matchSet = new Set(items.map((e) => e.id));
    visibleCards = [];
    for (const rec of canonicalOrder) {
      const show = matchSet.has(rec.id);
      rec.card.hidden = !show;
      rec.card.classList.toggle('is-target', Boolean(scrollToId && rec.id === scrollToId));
      rec.card.classList.remove('is-kbd-active');
      // The plain reading opens for the entry that was asked for, and where only it holds the search words.
      const seen = `${rec.termStr} ${rec.aliasStr} ${rec.eqStr} ${rec.techStr} ${rec.trapStr}`.toLowerCase();
      const plain = rec.intStr.toLowerCase();
      if (rec.id === scrollToId || qTokens.length || rec.hlKey) {
        rec.setOpen(rec.id === scrollToId || qTokens.some((t) => plain.includes(t) && !seen.includes(t)));
      }
      if (show) updateCardHighlights(rec, qTokens, hlKey);
      else if (rec.hlKey && !hlKey) updateCardHighlights(rec, [], '');
    }

    // Reorder DOM nodes in-place only when query ranking is active or resetting back to canonical order
    if (qTokens.length > 0) {
      wasRanked = true;
      for (const e of items) {
        const rec = cardRecs.get(e.id);
        if (rec) {
          listEl.appendChild(rec.card);
          visibleCards.push(rec);
        }
      }
      listEl.appendChild(emptyEl);
    } else {
      if (wasRanked) {
        wasRanked = false;
        for (const rec of canonicalOrder) listEl.appendChild(rec.card);
        listEl.appendChild(emptyEl);
      }
      for (const rec of canonicalOrder) {
        if (!rec.card.hidden) visibleCards.push(rec);
      }
    }

    kbdIdx = -1;
    emptyEl.hidden = items.length > 0;
    if (!items.length) {
      const catName = activeCat === 'live' ? 'LIVE SNAPSHOT' : (CAT_LABEL[activeCat] || 'ALL');
      emptyEl.textContent = `No glossary entries matching "${query}" in ${catName}.`;
    }

    if (scrollToId) {
      currentTermId = scrollToId;
      const hit = cardRecs.get(scrollToId);
      if (hit && !hit.card.hidden) {
        requestAnimationFrame(() => hit.card.scrollIntoView({ block: 'center', behavior: 'instant' }));
      }
    }
  }

  function setActiveCategory(catId, triggerFilter = true) {
    activeCat = catId;
    for (const [cid, cb] of catBtns.entries()) {
      const on = cid === activeCat;
      cb.classList.toggle('active', on);
      cb.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (triggerFilter) applyFilter();
  }

  for (const cat of GLOSSARY_CATEGORIES) {
    const cnt = cat.id === 'all' ? GLOSSARY_ENTRIES.length : GLOSSARY_ENTRIES.filter((x) => x.cat === cat.id).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn${cat.id === activeCat ? ' active' : ''}`;
    btn.dataset.tipKey = `gloss.cat.${cat.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', 'lv-gloss-list');
    btn.setAttribute('aria-selected', cat.id === activeCat ? 'true' : 'false');
    btn.append(`${cat.label} `, countEl(cnt));
    btn.addEventListener('click', () => setActiveCategory(cat.id, true));
    catBtns.set(cat.id, btn);
    topBar.appendChild(btn);
  }
  topBar.addEventListener('keydown', (ev) => {
    const keys = [...catBtns.keys()];
    const cur = keys.indexOf(activeCat);
    if (cur < 0) return;
    let nextKey = '';
    if (ev.key === 'ArrowRight') nextKey = keys[(cur + 1) % keys.length];
    else if (ev.key === 'ArrowLeft') nextKey = keys[(cur + keys.length - 1) % keys.length];
    else if (ev.key === 'Home') nextKey = keys[0];
    else if (ev.key === 'End') nextKey = keys[keys.length - 1];
    else return;
    ev.preventDefault();
    setActiveCategory(nextKey, true);
    catBtns.get(nextKey)?.focus?.();
  });

  // Static 0 Hz snapshot-on-open LIVE (N) concept filter pill
  const liveBtn = document.createElement('button');
  liveBtn.type = 'button';
  liveBtn.className = 'btn';
  liveBtn.dataset.tipKey = 'gloss.cat.live';
  liveBtn.setAttribute('role', 'tab');
  liveBtn.setAttribute('aria-controls', 'lv-gloss-list');
  liveBtn.setAttribute('aria-selected', activeCat === 'live' ? 'true' : 'false');
  liveBtn.append('LIVE ', countEl(liveIds.size));
  liveBtn.addEventListener('click', () => setActiveCategory(activeCat === 'live' ? 'all' : 'live', true));
  catBtns.set('live', liveBtn);
  topBar.appendChild(liveBtn);

  // Visible 0 Hz | HOVER | AMBIENT glyph motion control (WCAG 2.2.2; defaults to 0 Hz static)
  const motionGroup = document.createElement('div');
  motionGroup.dataset.ctrl = 'seg';
  motionGroup.className = 'lv-gloss-motion';
  motionGroup.setAttribute('role', 'group');
  motionGroup.setAttribute('aria-label', 'Glossary glyph motion');
  motionGroup.dataset.tipKey = 'gloss.motion_toggle';
  const motionBtns = new Map();
  let glyphMountCtl = null;
  let activeMotionMode = 'off';
  const syncMotionUi = (mode) => {
    activeMotionMode = mode;
    root.dataset.sgMotion = mode;
    for (const [mId, mb] of motionBtns.entries()) {
      const on = mId === mode;
      mb.classList.toggle('active', on);
      mb.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  };
  for (const [mId, mLbl] of MOTION_MODES) {
    const mb = document.createElement('button');
    mb.type = 'button';
    mb.className = `fbtn${mId === 'off' ? ' active' : ''}`;
    mb.textContent = mLbl;
    mb.setAttribute('aria-pressed', mId === 'off' ? 'true' : 'false');
    mb.addEventListener('click', async () => {
      const gm = await loadGlyphsModule();
      const next = gm ? gm.setGlyphMotionMode(root, mId) : mId;
      syncMotionUi(next);
    });
    motionBtns.set(mId, mb);
    motionGroup.appendChild(mb);
  }
  syncMotionUi('off');

  function handleKeyDown(ev) {
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      setKbdFocus(kbdIdx < 0 ? 0 : kbdIdx + 1);
      return true;
    }
    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      setKbdFocus(kbdIdx <= 0 ? 0 : kbdIdx - 1);
      return true;
    }
    // Enter on a button or link inside the drawer belongs to that control, not to the marked card or a key of the page.
    if (ev.key === 'Enter' && ev.target?.closest?.('.lv-gloss button, .lv-gloss a')) {
      ev.stopPropagation();
      return false;
    }
    // In the search field Enter starts at the first entry.
    if (ev.key === 'Enter' && visibleCards.length) {
      ev.preventDefault();
      if (kbdIdx < 0) {
        setKbdFocus(0);
        return true;
      }
      visibleCards[kbdIdx].primaryBtn?.click();
      return true;
    }
    return false;
  }

  root.addEventListener('keydown', handleKeyDown);
  const tools = document.createElement('div');
  tools.className = 'lv-gloss-tools';
  tools.append(topBar, trailsToggle, motionGroup);
  root.append(tools, trailsWrap, listEl);
  container.replaceChildren(root);
  applyFilter(targetEntry?.id || '');
  if (targetEntry?.id) syncGlossaryHash(targetEntry.id);

  // Strictly lazy-load symbology glyphs after cards mount (+0 B cold boot, 0 Hz default)
  if (typeof document !== 'undefined' && typeof document.createElementNS === 'function') {
    loadGlyphsModule().then((gm) => {
      if (!gm || !root.isConnected) return;
      const savedMode = gm.loadGlyphMotionMode();
      syncMotionUi(savedMode);
      glyphMountCtl = gm.mountGlossaryGlyphs(root, { size: 24, scrollRoot: container });
    });
  }

  return {
    setQuery(nextQ) {
      query = String(nextQ || '');
      applyFilter();
    },
    handleKeyDown,
    jumpToTerm(slug) {
      return jumpToConcept(slug, true);
    },
    getActiveTerm() {
      return currentTermId;
    },
    destroy() {
      glyphMountCtl?.disconnect?.();
    },
  };
}
