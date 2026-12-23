// PhysProof Live — Strictly Lazy-Loaded Persistent-DOM Interactive Full-Stack Glossary
// Zero cold-boot cost (+0 B on GET /), strict CSP (zero inline styles, zero innerHTML, zero emojis, 0 Hz static).

import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  GLOSSARY_TRAILS,
  DEFAULT_GLOSSARY_METRICS,
  formatGlossaryProse,
  getGlossaryEntry,
  searchGlossary,
  tokenizeGlossaryQuery,
} from './glossary_data.js';
import {
  GLOSSARY_MATCH_INDEX,
  lookupGlossaryTerm,
  matchGlossaryTermsInText,
} from './glossary_match.js';
import { appendRichSpan } from './rich_span.js';

export {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  GLOSSARY_TRAILS,
  DEFAULT_GLOSSARY_METRICS,
  GLOSSARY_MATCH_INDEX,
  formatGlossaryProse,
  getGlossaryEntry,
  searchGlossary,
  tokenizeGlossaryQuery,
  lookupGlossaryTerm,
  matchGlossaryTermsInText,
};

const CAT_LABEL = Object.fromEntries(GLOSSARY_CATEGORIES.map((c) => [c.id, c.label]));
const ENTRY_BY_ID = new Map(GLOSSARY_ENTRIES.map((e) => [e.id, e]));
const MAX_COLLAPSED_CHIPS = 6;
const MAX_VISIBLE_DAG = 2;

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
  lbl.dataset.tipKey = prefix.includes('Prereq') ? 'gloss.dag_prereq' : 'gloss.dag_next';
  lbl.textContent = prefix;
  grp.appendChild(lbl);

  const overflow = [];
  for (let i = 0; i < ids.length; i++) {
    const target = ENTRY_BY_ID.get(ids[i]);
    if (!target) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv-gloss-dag-chip';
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
    more.className = 'lv-gloss-dag-more';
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

export function renderGlossaryDrawer(container, opts = {}) {
  const {
    initialTerm = '',
    initialQuery = '',
    initialCat = 'all',
    metrics = null,
    liveConceptCounts = null,
    renderLatexNodes = null,
    onOpenSource = null,
    onOpenDoc = null,
    onJumpView = null,
    onVerifyProof = null,
    onCountChange = null,
  } = opts;

  const liveMap = liveConceptCounts instanceof Map ? liveConceptCounts : new Map();
  const liveIds = new Set(liveMap.keys());

  let activeCat = initialCat || 'all';
  let query = initialQuery || '';
  let activeTrailId = '';
  let activeTrailIdx = 0;
  let trailsExpanded = false;
  let kbdIdx = -1;
  let visibleCards = [];

  const targetEntry = initialTerm ? getGlossaryEntry(initialTerm) : null;
  if (targetEntry && activeCat !== 'all' && targetEntry.cat !== activeCat) activeCat = 'all';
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

  // 2. Collapsible Guided Curriculum Trails bar (3 tracks, 7-8 stops each, auto-folds on search)
  const trailsWrap = document.createElement('div');
  trailsWrap.className = 'lv-gloss-trails';

  const trailsHdr = document.createElement('div');
  trailsHdr.className = 'lv-gloss-trails-hdr';
  const trailsToggle = document.createElement('button');
  trailsToggle.type = 'button';
  trailsToggle.className = 'lv-gloss-trails-toggle';
  trailsToggle.dataset.tipKey = 'gloss.trails_toggle';
  trailsToggle.setAttribute('aria-expanded', 'false');
  trailsToggle.textContent = `▸ GUIDED TRAILS (${GLOSSARY_TRAILS.length} TRACKS · 8 STOPS EACH)`;
  const trailStepper = document.createElement('div');
  trailStepper.className = 'lv-gloss-trail-step';
  trailStepper.hidden = true;
  trailsHdr.append(trailsToggle, trailStepper);

  const trailsList = document.createElement('div');
  trailsList.className = 'lv-gloss-trails-list';
  trailsList.hidden = true;

  const trailBtns = new Map();
  for (const tr of GLOSSARY_TRAILS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lv-gloss-trail-btn';
    b.dataset.trailId = tr.id;
    b.dataset.tipKey = 'gloss.trail_card';
    const tName = document.createElement('span');
    tName.className = 'lv-gloss-trail-name';
    tName.textContent = tr.title;
    const tSub = document.createElement('span');
    tSub.className = 'lv-gloss-trail-sub';
    tSub.textContent = tr.subtitle;
    b.append(tName, tSub);
    b.addEventListener('click', () => startTrail(tr.id, 0));
    trailBtns.set(tr.id, b);
    trailsList.appendChild(b);
  }
  trailsToggle.addEventListener('click', () => {
    trailsExpanded = !trailsExpanded;
    trailsList.hidden = !trailsExpanded;
    trailsToggle.setAttribute('aria-expanded', trailsExpanded ? 'true' : 'false');
    trailsToggle.textContent = `${trailsExpanded ? '▾' : '▸'} GUIDED TRAILS (${GLOSSARY_TRAILS.length} TRACKS · 8 STOPS EACH)`;
  });
  trailsWrap.append(trailsHdr, trailsList);

  const listEl = document.createElement('div');
  listEl.className = 'lv-gloss-list';

  const emptyEl = document.createElement('div');
  emptyEl.className = 'lv-gloss-empty';
  emptyEl.hidden = true;

  // 3. Build ALL 119 <article> cards ONCE (persistent DOM)
  const cardRecs = new Map();
  const canonicalOrder = [];
  const initFrag = document.createDocumentFragment();

  function jumpToConcept(id, syncHash = true) {
    const hit = getGlossaryEntry(id);
    if (!hit) return false;
    currentTermId = hit.id;
    if (activeCat !== 'all' && hit.cat !== activeCat) setActiveCategory('all', false);
    if (query) query = '';
    applyFilter(hit.id);
    if (syncHash) syncGlossaryHash(hit.id);
    return true;
  }

  for (const e of GLOSSARY_ENTRIES) {
    const card = document.createElement('article');
    card.className = 'lv-gloss-card';
    card.dataset.glossaryId = e.id;
    card.dataset.slug = e.id;

    const termStr = formatGlossaryProse(e.term, metrics);
    const techStr = formatGlossaryProse(e.tech, metrics);
    const intStr = formatGlossaryProse(e.intuition, metrics);

    const hdr = document.createElement('div');
    hdr.className = 'lv-gloss-card-hdr';
    const title = document.createElement('h3');
    title.className = 'lv-gloss-term';
    appendRichSpan(title, termStr, { renderLatexNodes });

    const hdrRight = document.createElement('div');
    hdrRight.className = 'lv-gloss-hdr-r';
    const liveCnt = liveMap.get(e.id) || 0;
    if (liveCnt > 0) {
      const lBadge = document.createElement('span');
      lBadge.className = 'lv-gloss-live-tag';
      lBadge.textContent = `LIVE ×${liveCnt}`;
      lBadge.dataset.tipKey = 'gloss.live_tag';
      lBadge.dataset.tipLive = `Seen ${liveCnt} time${liveCnt === 1 ? '' : 's'} in current live session snapshot`;
      hdrRight.appendChild(lBadge);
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
    hdr.append(title, hdrRight);
    card.appendChild(hdr);

    if (e.aliases?.length) {
      const al = document.createElement('div');
      al.className = 'lv-gloss-aliases';
      al.textContent = `Also: ${e.aliases.join(' · ')}`;
      card.appendChild(al);
    }

    const techP = document.createElement('p');
    techP.className = 'lv-gloss-tech';
    appendRichSpan(techP, techStr, { renderLatexNodes });
    card.appendChild(techP);

    const intP = document.createElement('p');
    intP.className = 'lv-gloss-int';
    appendRichSpan(intP, intStr, { renderLatexNodes });
    card.appendChild(intP);

    // Action chips (capped <= 6 visible when collapsed + overflow toggle)
    const actionChips = [];
    if (e.verifyProof) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'lv-gloss-chip is-verify';
      b.textContent = '▶ VERIFY LIVE';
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
      b.className = 'lv-gloss-chip is-src';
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
      b.className = 'lv-gloss-chip is-doc';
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
      b.className = 'lv-gloss-chip is-receipt';
      b.textContent = `⚔ ${rc.label}`;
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
      b.className = 'lv-gloss-chip is-view';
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
        moreBtn.className = 'lv-gloss-chip is-more';
        moreBtn.dataset.tipKey = 'gloss.chip_more';
        moreBtn.textContent = `+${overflowChips.length} more`;
        moreBtn.addEventListener('click', () => {
          const reveal = overflowChips[0].hidden;
          for (const oc of overflowChips) oc.hidden = !reveal;
          moreBtn.textContent = reveal ? 'LESS' : `+${overflowChips.length} more`;
        });
        links.appendChild(moreBtn);
      }
      card.appendChild(links);
    }

    // Concept DAG footer (<= 2 Prereq + <= 2 Next Rung visible with +N overflow)
    if (e.prereqs?.length || e.next?.length) {
      const dagEl = document.createElement('div');
      dagEl.className = 'lv-gloss-dag';
      const pGrp = buildDagGroup('← Prereq:', e.prereqs, (id) => jumpToConcept(id, true), metrics);
      const nGrp = buildDagGroup('Next Rung →', e.next, (id) => jumpToConcept(id, true), metrics);
      if (pGrp) dagEl.appendChild(pGrp);
      if (nGrp) dagEl.appendChild(nGrp);
      card.appendChild(dagEl);
    }

    const rec = {
      id: e.id,
      entry: e,
      card,
      title,
      techP,
      intP,
      termStr,
      techStr,
      intStr,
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
    prevBtn.className = 'btn btn-xs';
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
    nextBtn.className = 'btn btn-xs';
    nextBtn.dataset.tipKey = 'gloss.trail_next';
    nextBtn.textContent = 'NEXT →';
    nextBtn.disabled = activeTrailIdx >= tr.stops.length - 1;
    nextBtn.addEventListener('click', () => startTrail(tr.id, activeTrailIdx + 1));

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn-xs';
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

  function updateCardHighlights(rec, qTokens, hlKey) {
    if (rec.hlKey === hlKey) return;
    rec.hlKey = hlKey;
    rec.title.replaceChildren();
    appendRichSpan(rec.title, rec.termStr, { queryTokens: qTokens, renderLatexNodes });
    rec.techP.replaceChildren();
    appendRichSpan(rec.techP, rec.techStr, { queryTokens: qTokens, renderLatexNodes });
    rec.intP.replaceChildren();
    appendRichSpan(rec.intP, rec.intStr, { queryTokens: qTokens, renderLatexNodes });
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
      trailsToggle.textContent = `▸ GUIDED TRAILS (${GLOSSARY_TRAILS.length} TRACKS · 8 STOPS EACH)`;
    }

    const matchSet = new Set(items.map((e) => e.id));
    visibleCards = [];
    for (const rec of canonicalOrder) {
      const show = matchSet.has(rec.id);
      rec.card.hidden = !show;
      rec.card.classList.toggle('is-target', Boolean(scrollToId && rec.id === scrollToId));
      rec.card.classList.remove('is-kbd-active');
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
      cb.classList.toggle('is-info', on);
      cb.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    if (triggerFilter) applyFilter();
  }

  for (const cat of GLOSSARY_CATEGORIES) {
    const cnt = cat.id === 'all' ? GLOSSARY_ENTRIES.length : GLOSSARY_ENTRIES.filter((x) => x.cat === cat.id).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lv-lint-chip${cat.id === activeCat ? ' is-info' : ''}`;
    btn.dataset.tipKey = `gloss.cat.${cat.id}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', cat.id === activeCat ? 'true' : 'false');
    btn.textContent = `${cat.label} (${cnt})`;
    btn.addEventListener('click', () => setActiveCategory(cat.id, true));
    catBtns.set(cat.id, btn);
    topBar.appendChild(btn);
  }

  // Static 0 Hz snapshot-on-open LIVE (N) concept filter pill
  const liveBtn = document.createElement('button');
  liveBtn.type = 'button';
  liveBtn.className = `lv-lint-chip lv-gloss-live-pill${activeCat === 'live' ? ' is-info' : ''}`;
  liveBtn.dataset.tipKey = 'gloss.cat.live';
  liveBtn.setAttribute('role', 'tab');
  liveBtn.setAttribute('aria-selected', activeCat === 'live' ? 'true' : 'false');
  liveBtn.textContent = `LIVE (${liveIds.size})`;
  liveBtn.addEventListener('click', () => setActiveCategory(activeCat === 'live' ? 'all' : 'live', true));
  catBtns.set('live', liveBtn);
  topBar.appendChild(liveBtn);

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
    if (ev.key === 'Enter' && kbdIdx >= 0 && visibleCards[kbdIdx]) {
      ev.preventDefault();
      visibleCards[kbdIdx].primaryBtn?.click();
      return true;
    }
    return false;
  }

  root.addEventListener('keydown', handleKeyDown);
  root.append(topBar, trailsWrap, listEl);
  container.replaceChildren(root);
  applyFilter(targetEntry?.id || '');
  if (targetEntry?.id) syncGlossaryHash(targetEntry.id);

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
  };
}
