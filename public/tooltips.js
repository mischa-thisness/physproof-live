// PhysProof Live — DOM Shim for tips.wasm (#![no_std] Rust SIMD128)
const { appendRichSpan } = await import(`./rich_span.js${new URL(import.meta.url).search}`);
const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const SHOW_DELAY_MS = 240, WARM_DELAY_MS = 45, WARM_WINDOW_MS = 380, LINGER_MS = 90;
const TONES = ['neutral', 'live', 'pure', 'sorry', 'ax', 'pillar'];
const [
  KIND_ID, KIND_ATTR, KIND_KEY, KIND_INDEX_COL, KIND_TH, KIND_TEL_HUD, KIND_SOC_HUD,
  KIND_BUILD_KPI, KIND_BUILD_SPEC, KIND_SPARK, KIND_BUILD_PILL, KIND_SOC_STAGE,
  KIND_GRAPH_HUD, KIND_GRAPH_SHAPE, KIND_GRAPH_LEGEND, KIND_BREAKDOWN, KIND_KV,
  KIND_LIVE_TAG, KIND_RV_GPR, KIND_RV_PMP, KIND_BADGE, KIND_ACTION, KIND_SEC_HDR, KIND_EB_CELL,
] = Array.from({ length: 24 }, (_, i) => i + 1);
const LIVE_FOOTNOTE_IDS = new Set([
  'head-sha', 'stat-pure', 'stat-decls', 'stat-perf', 't-sessions',
  't-ttfb', 't-boot', 't-active', 't-agents', 't-events', 't-h3', 't-webgpu', 't-hz',
  'ghud-blast', 'live-tz-pill', 'tel-bot-badge',
]);

const DATA_ATTRS = [
  ['preset', 'preset:'], ['flag', 'flag:'], ['forbid', 'forbid:'], ['liveOnly', 'liveOnly:'],
  ['liveMode', 'liveMode:'], ['lfCat', 'lfCat:'], ['layout', 'layout:'],
  ['lens', 'lens:'], ['sizeMetric', 'sizeMetric:'], ['kDom', 'kDom:'], ['attack', 'attack:'],
  ['socView', 'socView:'], ['socLens', 'socLens:'], ['cohort', 'cohort:'], ['jJump', 'jJump:'],
  ['telScope', 'telScope:'], ['wires', 'wires:'], ['expFilter', 'expFilter:'],
];

const CELL_SEL = [
  ['soc-hud-cell', KIND_SOC_HUD, '.ghud-k'], ['build-kpi', KIND_BUILD_KPI, '.bk'],
  ['build-spec-cell', KIND_BUILD_SPEC, '.sk'], ['spark-box', KIND_SPARK, '.spark-hdr span'],
  ['bsc-spark-box', KIND_SPARK, '.bsc-spark-hdr span'],
  ['soc-stage', KIND_SOC_STAGE, '.soc-stage-num'], ['ghud-row', KIND_GRAPH_HUD, '.ghud-k'],
  ['ghud-shape-btn', KIND_GRAPH_SHAPE, '.ghud-shape-lbl'], ['insp-kv', KIND_KV, '.insp-k'],
  ['md-kpi', KIND_KV, '.k'], ['md-contract-row', KIND_KV, '.md-ck'],
  ['md-bar-box', KIND_KV, '.md-bar-lbl span'],
  ['tel-arch-kv', KIND_KV, '.k'], ['bad-econ-kv', KIND_KV, '.k'],
  ['eng-kv-cell', KIND_KV, '.eng-kv-k'], ['eng-stat-box', KIND_KV, 'span:first-child'],
  ['rig-spec-cell', KIND_KV, '.rig-spec-k'], ['soc-land-kv', KIND_KV, '.k'],
  ['ctrl-mlp-kv', KIND_KV, '.k'],
];

const CLS_ACT = [
  ['ev-fold', 'live.fold'], ['ev-subwarn', 'live.subwarn'], ['ev-mod', 'live.mod'],
  ['build-inst-tab', 'colab.tab'],
  ['build-inst-summary', 'colab.summary'], ['build-target-chip', 'colab.target'],
  ['prof-chip', 'colab.prof'], ['k-verify-btn', 'verify.cpu'], ['rv-thm-link', 'thm.source'],
  ['ag-pop-meta', 'ag.meta_strip'],
  ['j-mod-chip', 'journal.mod_chip'],
  ['j-prov-link', 'journal.prov'], ['g-why-sum', 'graph.why'], ['g-why-chip', 'graph.why_chip'],
  ['md-bridge-card', 'dossier.bridge'], ['md-e3-card', 'dossier.e3_witness'],
];

const LIVE_CLS = [
  'c-pp', 'c-sil', 'rv-pmp-id', 'rv-pmp-range', 'build-inst-tab',
  'g-ref-chip', 'g-why-chip', 'md-culp-btn', 'ev-fold', 'ev-fold-mod', 'ev-fold-ts', 'radar-chip', 'j-mod-chip',
];

const enc = new TextEncoder();
const dec = new TextDecoder();
let wasmPromise = null;
let initialized = false;
let leanTipsMod = null;
let leanTipsPromise = null;
let leanCtx = null;
let plainTexts = null; // plain_texts.js, from the first module tip on

function ensureLeanTips() {
  if (leanTipsMod) return Promise.resolve(leanTipsMod);
  return (leanTipsPromise ||= import(assetUrl('/lean_tips.js')).then((m) => {
    leanTipsMod = m; if (leanCtx) m.setLeanTipContext?.(leanCtx); return m;
  }).catch(() => { leanTipsPromise = null; return null; }));
}

async function loadTipsWasm() {
  return (wasmPromise ||= (async () => {
    const url = assetUrl('/tips.wasm');
    let inst;
    try { inst = await WebAssembly.instantiate(await WebAssembly.compileStreaming(fetch(url))); }
    catch (_) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`tips.wasm HTTP ${res.status}`);
      inst = (await WebAssembly.instantiate(await res.arrayBuffer())).instance;
    }
    const e = inst.exports;
    if (typeof e.entry_count === 'function') globalThis.__pplTipsCount = e.entry_count();
    return { e, mem: new Uint8Array(e.memory.buffer), inBuf: new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap()) };
  })().catch((err) => {
    wasmPromise = null;
    throw err;
  }));
}

const writeKey = (inBuf, s) => (s ? enc.encodeInto(String(s), inBuf).written : 0);

function readResult({ e, mem }) {
  const s = (p, l) => (l ? dec.decode(mem.subarray(p, p + l)) : '');
  return {
    title: s(e.res_title_ptr(), e.res_title_len()),
    tag: s(e.res_tag_ptr(), e.res_tag_len()),
    body: s(e.res_body_ptr(), e.res_body_len()),
    tone: TONES[e.res_tone()] || 'neutral',
  };
}

function queryWasm(w, kind, str, flags = 0) {
  const n = writeKey(w.inBuf, str);
  return n && w.e.resolve(kind, n, flags) ? readResult(w) : null;
}

const readTitleAttr = (el) => el?.getAttribute?.('title') || el?.dataset?.pplOrigTitle || '';

function isLiveFootnoteSource(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.dataset?.tipLive || (node.id && LIVE_FOOTNOTE_IDS.has(node.id))) return true;
  const cl = node.classList;
  return Boolean(cl && LIVE_CLS.some((c) => cl.contains(c)));
}

function collectLiveFootnote(w, el, matchedTarget) {
  if (matchedTarget?.parentElement?.id === 'tbl-hdr') return '';
  if (matchedTarget?.classList?.contains('ghud-shape-btn') || matchedTarget?.classList?.contains('ghud-leg-item')) return '';
  const check = (raw) => {
    const s = String(raw || '').trim();
    const n = s ? writeKey(w.inBuf, s) : 0;
    return n && w.e.is_live_footnote(n) ? s : '';
  };
  for (let cur = el, hops = 0; cur && cur.nodeType === 1 && hops < 5; hops++, cur = cur.parentElement) {
    if (isLiveFootnoteSource(cur)) {
      const hit = check(cur.dataset?.tipLive || readTitleAttr(cur));
      if (hit) return hit;
    }
    if (cur === matchedTarget) break;
  }
  const dyn = matchedTarget?.querySelector?.('#stat-pure,#stat-decls,#stat-perf,#t-sessions,#t-ttfb,#t-boot,#t-active,#t-agents,#t-events,#t-h3,#t-webgpu,#t-hz,#ghud-blast,.rv-pmp-id,.rv-pmp-range');
  return dyn ? check(dyn.dataset?.tipLive || readTitleAttr(dyn)) : '';
}

function resolveElement(w, el) {
  if (!el || el.nodeType !== 1) return null;
  const ds = el.dataset || {};
  const cl = el.classList;
  let r = null;

  if (ds.tipKey && (r = queryWasm(w, KIND_KEY, ds.tipKey))) return r;
  if (el.id && (r = queryWasm(w, KIND_ID, el.id))) return r;
  if (ds.tip) return { title: ds.tipTitle || '', tag: ds.tipTag || '', tone: ds.tipTone || 'neutral', body: ds.tip };
  if ((r = leanTipsMod?.resolveLeanElement?.(el))) return r;

  for (const [k, pre] of DATA_ATTRS) {
    if (ds[k] && (r = queryWasm(w, KIND_ATTR, pre + ds[k]))) return r;
  }
  if (cl.contains('stack-row') || cl.contains('j-mx-l')) {
    const lbl = (el.querySelector('.stack-l,.j-mx-l > .c-neon')?.textContent || '').trim();
    if (lbl && (r = queryWasm(w, KIND_ATTR, 'stack:' + lbl))) return r;
  }
  if (cl.contains('eb-cell-g')) {
    const cell = el.getAttribute('data-cell') || '';
    if (cell && (r = queryWasm(w, KIND_EB_CELL, cell, 0))) return r;
  }
  if (cl.contains('j-eb-row-lbl') || cl.contains('j-eb-col-lbl') || cl.contains('j-eb-tot-lbl')) {
    if ((r = queryWasm(w, KIND_EB_CELL, el.textContent, 1))) return r;
  }

  if (el.parentElement?.id === 'tbl-hdr' && (r = queryWasm(w, KIND_INDEX_COL, el.textContent))) return r;
  if (el.tagName === 'TH' && (r = queryWasm(w, KIND_TH, el.textContent, el.closest?.('#control-view') ? 1 : 0))) return r;
  if (cl.contains('hud-cell') && el.closest?.('.tel-hud') && (r = queryWasm(w, KIND_TEL_HUD, el.querySelector('.k')?.textContent))) return r;

  for (const [cls, kind, sel] of CELL_SEL) {
    if (cl.contains(cls) && (r = queryWasm(w, kind, el.querySelector(sel)?.textContent))) return r;
  }

  if (el.parentElement?.classList?.contains('build-mod-pills') && (r = queryWasm(w, KIND_BUILD_PILL, el.textContent))) return r;
  if (cl.contains('ghud-leg-item')) {
    const sp = el.querySelectorAll('span');
    if (sp[1] && (r = queryWasm(w, KIND_GRAPH_LEGEND, sp[1].textContent))) return r;
  }
  if (cl.contains('gdb-key') && (r = queryWasm(w, KIND_GRAPH_LEGEND, el.textContent))) return r;
  if (el.tagName === 'H3' && el.parentElement?.classList?.contains('tel-card') && (r = queryWasm(w, KIND_BREAKDOWN, el.textContent))) return r;
  if (cl.contains('rv-reg') && (r = queryWasm(w, KIND_RV_GPR, el.querySelector('.rv-rk')?.textContent, cl.contains('changed') ? 1 : 0))) return r;
  if (cl.contains('rv-pmp-row')) {
    const pid = (el.querySelector('.rv-pmp-id')?.textContent || '').trim();
    const role = (el.querySelector('.rv-pmp-role')?.textContent || '').trim();
    const fl = (cl.contains('is-locked') ? 1 : 0) | (cl.contains('is-monly') ? 2 : 0) | (cl.contains('is-off') ? 4 : 0);
    if ((r = queryWasm(w, KIND_RV_PMP, `${pid}\x1f${role}`, fl))) return r;
  }
  if (cl.contains('ev-tag') && (r = queryWasm(w, KIND_LIVE_TAG, ds.liveTag || el.textContent))) return r;
  if (el.parentElement?.id === 'ctrl-preset-group' && (r = queryWasm(w, KIND_ACTION, el.textContent, 4))) return r;
  if (cl.contains('ctrl-trace-btn') && (r = queryWasm(w, KIND_ACTION, el.querySelector('span')?.textContent || el.textContent, 4))) return r;

  for (const [cls, key] of CLS_ACT) {
    if (cl.contains(cls)) return queryWasm(w, KIND_ACTION, key);
  }
  if (cl.contains('radar-chip')) return queryWasm(w, KIND_ACTION, cl.contains('is-bot-chip') ? 'radar.bot_chip' : 'radar.chip');
  if (cl.contains('r-act-src')) return queryWasm(w, KIND_KEY, 'row.act.source');
  if (cl.contains('r-act')) return queryWasm(w, KIND_KEY, cl.contains('r-act-v') ? 'row.act.verify' : el.tagName === 'A' ? 'row.act.github' : 'row.act.graph');
  if (cl.contains('c-sil')) return queryWasm(w, KIND_KEY, 'row.badge.silicon');
  if (cl.contains('c-pp')) return queryWasm(w, KIND_KEY, 'row.badge.pp');
  if (cl.contains('c-ldot')) return queryWasm(w, KIND_KEY, 'row.badge.ldot');

  if (cl.contains('md-chip')) {
    const txt = (el.textContent || '').trim();
    if ((r = queryWasm(w, KIND_EB_CELL, txt, 1))) return r;
    const up = txt.toUpperCase();
    const dk = up === 'FRESH' ? 'dossier.drift_fresh' : up === 'LAYER-2 ONLY' ? 'dossier.layer2' : (up.includes('DRIFT') || up.includes('STALE')) ? 'dossier.drift_stale' : '';
    if (dk && (r = queryWasm(w, KIND_ACTION, dk))) return r;
  }
  if (cl.contains('badge') && (r = queryWasm(w, KIND_BADGE, el.textContent, el.closest?.('#rv-superopt') ? 1 : 0))) return r;

  if (
    ((el.tagName === 'BUTTON' || el.tagName === 'A') && el.closest?.('.md-actions,.g-mod-actions,.j-cell-acts,.ctrl-proof-btns,.lv-hdr-r,.lv-toolbar,.lv-lint-bar,.bad-pareto-row,.md-frontier-row,.md-v3-cf-acts,.md-v3-gloss-row,.eng-btn-row,.eng-preset-bar')) ||
    (el.tagName === 'BUTTON' && cl.contains('btn-verify'))
  ) {
    if ((r = queryWasm(w, KIND_ACTION, el.textContent, 1))) return r;
  }
  if (cl.contains('pill') && (r = queryWasm(w, KIND_ACTION, el.textContent, 2))) return r;
  if (el.tagName === 'A') {
    const href = el.getAttribute('href') || '';
    if (href && (r = queryWasm(w, KIND_ACTION, href, el.closest?.('footer.ftr') ? 5 : 3))) return r;
  }
  if (cl.contains('tel-sec-hdr') && (r = queryWasm(w, KIND_SEC_HDR, el.querySelector('span')?.textContent || el.textContent))) return r;

  const nativeTitle = readTitleAttr(el).trim();
  return nativeTitle ? { title: '', tag: '', tone: 'neutral', body: nativeTitle, isFallback: true } : null;
}

export async function initTooltips(canHover = false, ctx = null) {
  if (ctx) {
    leanCtx = ctx;
    leanTipsMod?.setLeanTipContext?.(ctx);
  }
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  let w;
  try {
    [w] = await Promise.all([loadTipsWasm(), ensureLeanTips()]);
  } catch (_) {
    initialized = false;
    return;
  }

  const tipEl = document.getElementById('ppl-tooltip'); // it is in index.html
  const hasPopover = Boolean(tipEl.showPopover);

  const mk = (tag, cls) => Object.assign(document.createElement(tag), { className: cls });
  const headEl = mk('div', 'ppl-tip-head'), titleEl = mk('span', 'ppl-tip-title'), tagEl = mk('span', 'ppl-tip-tag');
  headEl.append(titleEl, tagEl);
  const bodyEl = mk('div', 'ppl-tip-body'), intWrapEl = mk('div', 'ppl-tip-int'), liveEl = mk('div', 'ppl-tip-live');
  intWrapEl.hidden = true;
  tipEl.replaceChildren(headEl, intWrapEl, bodyEl, liveEl); // the plain explanation first, then the technical line
  // shownX, shownRect: where the pointer and the target were when the tip opened
  let shownTip = null, activeTarget = null, pendingTarget = null, suppressedTarget = null, showTimer = null, hideTimer = null, lastHiddenAt = 0, focusedTrigger = null, lastClientX = -1, shownX = -1, shownRect = null, open;
  const stashedTitles = new Map();

  function stashNodeTitle(node) {
    if (!node?.hasAttribute?.('title')) return;
    const v = node.getAttribute('title');
    stashedTitles.set(node, v); // the page may have given it a new one meanwhile
    if (node.dataset) node.dataset.pplOrigTitle = v;
    node.removeAttribute('title');
  }

  function stashTitles(leaf, stopAt) {
    for (let cur = leaf, hops = 0; cur && cur.nodeType === 1 && hops < 8; hops++, cur = cur.parentElement) {
      stashNodeTitle(cur);
      if (cur === stopAt) break;
    }
    if (stopAt?.querySelectorAll) {
      for (const ch of stopAt.querySelectorAll('[title]')) stashNodeTitle(ch);
    }
  }

  function restoreTitles() {
    for (const [node, orig] of stashedTitles.entries()) {
      if (node.isConnected && !node.hasAttribute('title')) node.setAttribute('title', orig);
      if (node.dataset) delete node.dataset.pplOrigTitle;
    }
    stashedTitles.clear();
  }

  function findMatch(startEl) {
    let fallback = null;
    for (let cur = startEl, hops = 0; cur && cur.nodeType === 1 && hops < 6; hops++, cur = cur.parentElement) {
      if (cur.tagName === 'SECTION' || cur.tagName === 'MAIN' || cur.tagName === 'BODY') break;
      if (cur.tagName === 'CANVAS' && !cur.id.includes('spark') && !cur.dataset?.tipKey && !cur.dataset?.tip) return null;
      if (cur.classList.contains('vrow') && !fallback) return null;
      const tip = resolveElement(w, cur);
      if (tip) {
        if (!tip.isFallback) return { el: cur, tip };
        if (!fallback) fallback = { el: cur, tip };
      }
      if (cur.classList.contains('vrow') || cur.classList.contains('ev')) break;
    }
    return fallback;
  }

  // A menu button keeps quiet while its menu is open, or its tip would cover the choices.
  const openMenuSel = `[aria-haspopup][aria-expanded="true"]${CSS.supports('selector(:open)') ? ',select:open' : ''}`;

  /** Left edge beside a menu row, on the side with room; null when neither side has any. */
  function besideRow(r, tipW) {
    if (r.right + 10 + tipW <= innerWidth) return r.right + 10;
    return r.left - 10 - tipW >= 0 ? r.left - 10 - tipW : null;
  }

  /** Loads the plain text of a module. A late answer counts only if this very tip is still up and its row still shows that module. */
  async function fetchPlain(targetEl, leafEl, tip, fromFocus) {
    try {
      plainTexts ||= await import(assetUrl('/plain_texts.js'));
      if (!(await plainTexts.loadPlain(tip.module))) return;
    } catch (_) { return; }
    if (activeTarget !== targetEl || shownTip !== tip || resolveElement(w, targetEl)?.module?.path !== tip.module.path) return;
    show(targetEl, leafEl, tip, fromFocus);
  }

  function textsOf(targetEl, leafEl, tip, own) {
    const raw = String(tip.body || ''), si = raw.indexOf('\x1e');
    const tech = si >= 0 ? raw.slice(0, si).trim() : raw;
    const live = tip.isFallback ? '' : collectLiveFootnote(w, leafEl, targetEl);
    return { tech, plain: own?.plain || (si >= 0 ? raw.slice(si + 1).trim() : ''), live: live !== tech && live !== raw ? live : '' };
  }
  /** What the rollover of `leaf` says, for the panel on touch screens: its element and texts, or null. */
  async function readTip(leaf) {
    const m = findMatch(leaf);
    if (!m) return null;
    const own = m.tip.module && await import(assetUrl('/plain_texts.js')).then((p) => p.loadPlain(m.tip.module)).catch(() => null);
    return { el: m.el, title: m.tip.title, tag: m.tip.tag, ...textsOf(m.el, leaf, m.tip, own) };
  }
  if (matchMedia('(any-pointer: coarse)').matches) import(assetUrl('/tip_touch.js')).then((m) => m.provideTexts(readTip, appendRichSpan)).catch(() => {});

  /** The very element, or its successor after the page has drawn that part again. */
  const isSame = (el, tip) => el === activeTarget || activeTarget?.isConnected === false && tip.title === shownTip.title && tip.body === shownTip.body;

  function show(targetEl, leafEl, tip, fromFocus) {
    if (targetEl.matches(openMenuSel)) return;
    hideTimer = clearTimeout(hideTimer);
    if (focusedTrigger !== targetEl) unmark();
    if (!isSame(targetEl, tip)) shownX = fromFocus ? -1 : lastClientX; // it stays where it opened, or it would jump along
    activeTarget = targetEl;
    shownTip = tip;
    const own = tip.module ? plainTexts?.peekPlain(tip.module) : null;
    if (own === undefined) fetchPlain(targetEl, leafEl, tip, fromFocus);
    const { tech, plain, live } = textsOf(targetEl, leafEl, tip, own);
    headEl.hidden = !(tip.title || tip.tag);
    titleEl.textContent = tip.title || '';
    tagEl.hidden = !tip.tag;
    tagEl.textContent = tip.tag || '';
    bodyEl.replaceChildren();
    appendRichSpan(bodyEl, tech);
    intWrapEl.hidden = !plain;
    intWrapEl.replaceChildren();
    if (plain) appendRichSpan(intWrapEl, plain);
    liveEl.hidden = !live;
    liveEl.textContent = live;

    tipEl.dataset.tone = tip.tone || 'neutral';
    tipEl.hidden = false;
    tipEl.setAttribute('aria-hidden', 'false');
    if (hasPopover) {
      try { if (!tipEl.matches(':popover-open')) tipEl.showPopover(); } catch (_) {}
    }

    const r = shownRect = targetEl.getBoundingClientRect();
    const rowX = targetEl.matches('option,[role="option"]') ? besideRow(r, tipEl.offsetWidth) : null;
    const args = [
      Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height),
      tipEl.offsetWidth, tipEl.offsetHeight,
      innerWidth, innerHeight,
    ];
    const packed = w.e.layout_box_at(...args, shownX);
    const x = rowX ?? (Number(packed >> 32n) | 0);
    const y = rowX === null ? Number(packed & 0xffffffffn) | 0 : Math.max(10, Math.min(r.top, innerHeight - tipEl.offsetHeight - 10));
    tipEl.style.transform = `translate3d(${Math.round(x)}px,${Math.round(y)}px,0)`;
    tipEl.classList.add('is-visible');

    if (fromFocus) {
      focusedTrigger = targetEl;
      targetEl.setAttribute('aria-describedby', 'ppl-tooltip');
    }
  }

  function hide(keepStashed = false) {
    clearTimeout(showTimer);
    pendingTarget = null;
    hideTimer = clearTimeout(hideTimer);
    unmark();
    if (activeTarget) { lastHiddenAt = performance.now(); activeTarget = null; }
    tipEl.classList.remove('is-visible');
    if (hasPopover) {
      try { if (tipEl.matches(':popover-open')) tipEl.hidePopover(); } catch (_) {}
    }
    tipEl.hidden = true;
    tipEl.setAttribute('aria-hidden', 'true');
    if (!keepStashed && !suppressedTarget) restoreTitles();
  }

  function unmark() {
    if (focusedTrigger?.getAttribute('aria-describedby') === 'ppl-tooltip') focusedTrigger.removeAttribute('aria-describedby');
    focusedTrigger = null;
  }

  /** The pointer went on. The tip stays for a moment, and then the one that is about to open takes its place without a blink. */
  const linger = () => {
    if (activeTarget) hideTimer ??= setTimeout(() => {
      const old = shownTip;
      if (pendingTarget) open();
      if (shownTip === old) hide();
    }, LINGER_MS);
  };

  function schedule(leafEl, fromFocus) {
    const m = findMatch(leafEl);
    if (!m) {
      clearTimeout(showTimer);
      pendingTarget = null;
      if (activeTarget) linger(); else hide();
      return;
    }
    const { el: targetEl, tip } = m;
    // The press that opened a native menu must not silence the tips of its options.
    const ownOption = targetEl.tagName === 'OPTION' && suppressedTarget?.tagName === 'SELECT';
    if (!fromFocus && suppressedTarget && !ownOption && (suppressedTarget === targetEl || suppressedTarget.contains(targetEl))) {
      stashTitles(leafEl, targetEl);
      return;
    }
    stashTitles(leafEl, targetEl);
    if (pendingTarget === targetEl) return;
    clearTimeout(showTimer);
    pendingTarget = null;
    if (isSame(targetEl, tip)) { show(targetEl, leafEl, tip, fromFocus); return; }
    linger();
    pendingTarget = targetEl;
    const warm = Boolean(activeTarget) || performance.now() - lastHiddenAt < WARM_WINDOW_MS;
    open = () => {
      clearTimeout(showTimer);
      pendingTarget = null;
      if (targetEl.isConnected) show(targetEl, leafEl, tip, fromFocus);
    };
    showTimer = setTimeout(open, fromFocus ? 120 : warm ? WARM_DELAY_MS : SHOW_DELAY_MS);
  }

  const on = (t, ev, fn, o = { passive: true }) => t.addEventListener(ev, fn, o);
  const hideIfAny = () => { if (activeTarget || pendingTarget) hide(); };
  on(document, 'pointerover', (e) => {
    if (e.pointerType === 'touch' || e.target?.nodeType !== 1) return;
    lastClientX = Math.round(e.clientX);
    if (suppressedTarget && !suppressedTarget.contains(e.target)) {
      suppressedTarget = null;
      if (!activeTarget && !pendingTarget) restoreTitles();
    }
    schedule(e.target, false);
  });
  on(document, 'pointerout', (e) => { // out of the window: everywhere else, `pointerover` on the next element follows
    if (e.pointerType === 'touch' || e.relatedTarget) return;
    suppressedTarget = null;
    hide();
  });
  on(document, 'pointermove', (e) => { if (pendingTarget && e.pointerType !== 'touch') lastClientX = Math.round(e.clientX); });
  on(document, 'focusin', (e) => {
    const t = e.target;
    if (t?.nodeType !== 1 || !t.matches?.(':focus-visible')) return;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
    lastClientX = -1;
    schedule(t, true);
  });
  on(document, 'focusout', () => { if (focusedTrigger || !(activeTarget || pendingTarget)?.matches(':hover')) hide(); });
  on(document, 'pointerdown', (e) => {
    const t = e.target?.nodeType === 1 ? e.target : null;
    suppressedTarget = activeTarget || pendingTarget || (t ? findMatch(t)?.el : null) || t;
    if (t) stashTitles(t, suppressedTarget);
    hide(true);
  });
  // Only if that moved what the tip is about: lists elsewhere on the page scroll by themselves when news comes.
  on(document, 'scroll', (e) => {
    if (!activeTarget && pendingTarget && e.target.contains(pendingTarget)) hide();
    const r = activeTarget?.isConnected && e.target.contains(activeTarget) && activeTarget.getBoundingClientRect();
    if (r && Math.hypot(r.left - shownRect.left, r.top - shownRect.top) > 2) hide();
  }, { capture: true });
  on(window, 'wheel', hideIfAny);
  on(window, 'keydown', (e) => {
    if (e.key === 'Escape') { hide(); return; }
    if (activeTarget || pendingTarget) queueMicrotask(() => {
      const a = activeTarget || pendingTarget;
      if (a && (!a.isConnected || a.closest('[hidden]'))) hide();
    });
  });
  on(window, 'hashchange', () => hide());
  on(window, 'ppl:view-change', () => hide());
  on(window, 'blur', () => { suppressedTarget = null; hide(); });
  on(window, 'resize', () => hide());
  // What the pointer rests on by now: it may have moved on since these files were asked for, and it sends no new event.
  const hovered = canHover && [...document.querySelectorAll(':hover')].at(-1);
  if (hovered) schedule(hovered, false);
}
