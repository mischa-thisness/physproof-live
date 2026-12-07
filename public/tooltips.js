// PhysProof Live — Irreducible DOM Binding Shim for `public/tips.wasm` (#![no_std] Rust SIMD128)
// All 436+ educational entries, UTF-8 normalization, multi-domain matching, dynamic RV64/PMP
// formatting, live-footnote filtering, and viewport placement geometry execute inside `tips.wasm`.
// JS stays strictly limited to DOM events, element inspection, Popover top-layer & textContent.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const SHOW_DELAY_MS = 240;
const WARM_DELAY_MS = 45;
const WARM_WINDOW_MS = 380;

const TONES = ['neutral', 'live', 'pure', 'sorry', 'ax', 'pillar'];

const KIND_ID = 1;
const KIND_ATTR = 2;
const KIND_KEY = 3;
const KIND_INDEX_COL = 4;
const KIND_TH = 5;
const KIND_TEL_HUD = 6;
const KIND_SOC_HUD = 7;
const KIND_BUILD_KPI = 8;
const KIND_BUILD_SPEC = 9;
const KIND_SPARK = 10;
const KIND_BUILD_PILL = 11;
const KIND_SOC_STAGE = 12;
const KIND_GRAPH_HUD = 13;
const KIND_GRAPH_SHAPE = 14;
const KIND_GRAPH_LEGEND = 15;
const KIND_BREAKDOWN = 16;
const KIND_KV = 17;
const KIND_LIVE_TAG = 18;
const KIND_RV_GPR = 19;
const KIND_RV_PMP = 20;
const KIND_BADGE = 21;
const KIND_ACTION = 22;
const KIND_SEC_HDR = 23;

const LIVE_FOOTNOTE_IDS = new Set([
  'head-sha',
  'stat-pure',
  'stat-decls',
  'stat-perf',
  't-ttfb',
  't-boot',
  'ghud-blast',
  'live-tz-pill',
  'col-preset-live',
]);

const enc = new TextEncoder();
const dec = new TextDecoder();

let wasmPromise = null;
let initialized = false;

async function loadTipsWasm() {
  if (!wasmPromise) {
    wasmPromise = (async () => {
      const url = assetUrl('/tips.wasm');
      let inst;
      if (typeof WebAssembly.compileStreaming === 'function') {
        try {
          const mod = await WebAssembly.compileStreaming(fetch(url));
          inst = await WebAssembly.instantiate(mod);
        } catch (_) {
          const buf = await (await fetch(url)).arrayBuffer();
          inst = (await WebAssembly.instantiate(buf)).instance;
        }
      } else {
        const buf = await (await fetch(url)).arrayBuffer();
        inst = (await WebAssembly.instantiate(buf)).instance;
      }
      const e = inst.exports;
      const mem = new Uint8Array(e.memory.buffer);
      const inBuf = new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap());
      return { e, mem, inBuf };
    })();
  }
  return wasmPromise;
}

function writeKey(inBuf, str) {
  if (!str) return 0;
  return enc.encodeInto(String(str), inBuf).written;
}

function readResult(w) {
  const { e, mem } = w;
  const tp = e.res_title_ptr();
  const tl = e.res_title_len();
  const gp = e.res_tag_ptr();
  const gl = e.res_tag_len();
  const bp = e.res_body_ptr();
  const bl = e.res_body_len();
  return {
    title: tl ? dec.decode(mem.subarray(tp, tp + tl)) : '',
    tag: gl ? dec.decode(mem.subarray(gp, gp + gl)) : '',
    body: bl ? dec.decode(mem.subarray(bp, bp + bl)) : '',
    tone: TONES[e.res_tone()] || 'neutral',
  };
}

function queryWasm(w, kind, str, flags = 0) {
  const n = writeKey(w.inBuf, str);
  if (!n) return null;
  return w.e.resolve(kind, n, flags) ? readResult(w) : null;
}

function readTitleAttr(el) {
  if (!el || typeof el.getAttribute !== 'function') return '';
  return el.getAttribute('title') || el.dataset?.pplOrigTitle || '';
}

function isLiveFootnoteSource(node) {
  if (!node || node.nodeType !== 1) return false;
  if (node.dataset?.tipLive) return true;
  if (node.id && LIVE_FOOTNOTE_IDS.has(node.id)) return true;
  const cl = node.classList;
  return Boolean(
    cl &&
      (cl.contains('c-pp') ||
        cl.contains('c-sil') ||
        cl.contains('rv-pmp-id') ||
        cl.contains('rv-pmp-range') ||
        cl.contains('build-inst-tab') ||
        cl.contains('rig-inst-tab') ||
        cl.contains('g-ref-chip') ||
        cl.contains('md-culp-btn') ||
        cl.contains('ev-fold') ||
        cl.contains('ev-fold-mod') ||
        cl.contains('ev-fold-ts'))
  );
}

function collectLiveFootnote(w, el, matchedTarget) {
  if (matchedTarget?.parentElement?.id === 'tbl-hdr') return '';
  if (matchedTarget?.classList?.contains('ghud-shape-btn') || matchedTarget?.classList?.contains('ghud-leg-item')) {
    return '';
  }
  const check = (raw) => {
    const s = String(raw || '').trim();
    if (!s) return '';
    const n = writeKey(w.inBuf, s);
    return n && w.e.is_live_footnote(n) ? s : '';
  };
  let cur = el;
  for (let hops = 0; cur && cur.nodeType === 1 && hops < 5; hops++, cur = cur.parentElement) {
    if (isLiveFootnoteSource(cur)) {
      const hit = check(cur.dataset?.tipLive || readTitleAttr(cur));
      if (hit) return hit;
    }
    if (cur === matchedTarget) break;
  }
  const dynChild = matchedTarget?.querySelector?.(
    '#stat-pure, #stat-decls, #stat-perf, #t-ttfb, #t-boot, #ghud-blast, .rv-pmp-id, .rv-pmp-range'
  );
  return dynChild ? check(dynChild.dataset?.tipLive || readTitleAttr(dynChild)) : '';
}

function resolveElement(w, el) {
  if (!el || el.nodeType !== 1) return null;
  const ds = el.dataset || {};
  const cl = el.classList;
  let r = null;

  if (el.id && (r = queryWasm(w, KIND_ID, el.id))) return r;
  if (ds.tipKey && (r = queryWasm(w, KIND_KEY, ds.tipKey))) return r;
  if (ds.tip) {
    return { title: ds.tipTitle || '', tag: ds.tipTag || '', tone: ds.tipTone || 'neutral', body: ds.tip };
  }

  for (const [k, pre] of [
    ['preset', 'preset:'], ['flag', 'flag:'], ['forbid', 'forbid:'], ['liveOnly', 'liveOnly:'],
    ['liveMode', 'liveMode:'], ['lfMode', 'lfMode:'], ['lfCat', 'lfCat:'], ['layout', 'layout:'],
    ['lens', 'lens:'], ['sizeMetric', 'sizeMetric:'], ['kDom', 'kDom:'], ['attack', 'attack:'], ['socView', 'socView:'], ['socLens', 'socLens:'],
  ]) {
    if (ds[k] && (r = queryWasm(w, KIND_ATTR, pre + ds[k]))) return r;
  }

  if (el.parentElement?.id === 'tbl-hdr' && (r = queryWasm(w, KIND_INDEX_COL, el.textContent))) return r;
  if (el.tagName === 'TH' && (r = queryWasm(w, KIND_TH, el.textContent))) return r;
  if (cl.contains('hud-cell') && el.closest?.('.tel-hud') && (r = queryWasm(w, KIND_TEL_HUD, el.querySelector('.k')?.textContent))) return r;
  if (cl.contains('soc-hud-cell') && (r = queryWasm(w, KIND_SOC_HUD, el.querySelector('.ghud-k')?.textContent))) return r;
  if (cl.contains('build-kpi') && (r = queryWasm(w, KIND_BUILD_KPI, el.querySelector('.bk')?.textContent))) return r;
  if (cl.contains('build-spec-cell') && (r = queryWasm(w, KIND_BUILD_SPEC, el.querySelector('.sk')?.textContent))) return r;
  if (cl.contains('spark-box') && (r = queryWasm(w, KIND_SPARK, el.querySelector('.spark-hdr span')?.textContent))) return r;
  if (el.parentElement?.classList?.contains('build-mod-pills') && (r = queryWasm(w, KIND_BUILD_PILL, el.textContent))) return r;
  if (cl.contains('soc-stage') && (r = queryWasm(w, KIND_SOC_STAGE, el.querySelector('.soc-stage-num')?.textContent))) return r;
  if (cl.contains('ghud-row') && (r = queryWasm(w, KIND_GRAPH_HUD, el.querySelector('.ghud-k')?.textContent))) return r;
  if (cl.contains('ghud-shape-btn') && (r = queryWasm(w, KIND_GRAPH_SHAPE, el.querySelector('.ghud-shape-lbl')?.textContent))) return r;
  if (cl.contains('ghud-leg-item')) {
    const sp = el.querySelectorAll('span');
    if (sp[1] && (r = queryWasm(w, KIND_GRAPH_LEGEND, sp[1].textContent))) return r;
  }
  if (el.tagName === 'H3' && el.parentElement?.classList?.contains('tel-card') && (r = queryWasm(w, KIND_BREAKDOWN, el.textContent))) return r;
  if (cl.contains('insp-kv') && (r = queryWasm(w, KIND_KV, el.querySelector('.insp-k')?.textContent))) return r;
  if (cl.contains('md-kpi') && (r = queryWasm(w, KIND_KV, el.querySelector('.k')?.textContent))) return r;
  if (cl.contains('rv-reg') && (r = queryWasm(w, KIND_RV_GPR, el.querySelector('.rv-rk')?.textContent, cl.contains('changed') ? 1 : 0))) return r;
  if (cl.contains('rv-pmp-row')) {
    const pid = (el.querySelector('.rv-pmp-id')?.textContent || '').trim();
    const role = (el.querySelector('.rv-pmp-role')?.textContent || '').trim();
    const fl = (cl.contains('is-locked') ? 1 : 0) | (cl.contains('is-monly') ? 2 : 0) | (cl.contains('is-off') ? 4 : 0);
    if ((r = queryWasm(w, KIND_RV_PMP, `${pid}\x1f${role}`, fl))) return r;
  }
  if (cl.contains('ev-tag') && (r = queryWasm(w, KIND_LIVE_TAG, el.textContent))) return r;
  if (cl.contains('ev-fold')) return queryWasm(w, KIND_ACTION, 'live.fold');
  if (cl.contains('ev-subwarn')) return queryWasm(w, KIND_ACTION, 'live.subwarn');
  if (cl.contains('ev-mod')) return queryWasm(w, KIND_ACTION, 'live.mod');
  if (cl.contains('build-inst-tab') || cl.contains('rig-inst-tab')) return queryWasm(w, KIND_ACTION, 'colab.tab');
  if (cl.contains('build-inst-summary')) return queryWasm(w, KIND_ACTION, 'colab.summary');
  if (cl.contains('r-act')) return queryWasm(w, KIND_KEY, cl.contains('r-act-v') ? 'row.act.verify' : el.tagName === 'A' ? 'row.act.github' : 'row.act.graph');
  if (cl.contains('c-sil')) return queryWasm(w, KIND_KEY, 'row.badge.silicon');
  if (cl.contains('c-pp')) return queryWasm(w, KIND_KEY, 'row.badge.pp');
  if (cl.contains('c-ldot')) return queryWasm(w, KIND_KEY, 'row.badge.ldot');
  if (cl.contains('badge') && (r = queryWasm(w, KIND_BADGE, el.textContent))) return r;
  if (cl.contains('k-verify-btn')) return queryWasm(w, KIND_ACTION, 'verify.cpu');
  if (cl.contains('rv-thm-link')) return queryWasm(w, KIND_ACTION, 'thm.source');
  if (
    ((el.tagName === 'BUTTON' || el.tagName === 'A') && el.closest?.('.md-actions, .g-mod-actions')) ||
    (el.tagName === 'BUTTON' && cl.contains('btn-verify'))
  ) {
    if ((r = queryWasm(w, KIND_ACTION, el.textContent, 1))) return r;
  }
  if (cl.contains('pill') && (r = queryWasm(w, KIND_ACTION, el.textContent, 2))) return r;
  if (el.tagName === 'A') {
    const href = el.getAttribute('href') || '';
    if (el.hasAttribute('download') && href.includes('format=ndjson')) {
      return queryWasm(w, KIND_ACTION, href.includes('log=sessions') ? 'dl.sessions' : href.includes('log=telemetry') ? 'dl.telemetry' : 'dl.live');
    }
    if (href === '/?log=archive') return queryWasm(w, KIND_ACTION, 'dl.archive');
    if (el.closest?.('footer.ftr')) {
      const fk = href === '/llms.txt' ? 'ftr.llms' : href.includes('physproof-live') ? 'ftr.live' : href.includes('physproof-system') ? 'ftr.system' : href.includes('physproof-soc') ? 'ftr.soc' : href.includes('lean-os') ? 'ftr.leanos' : href.includes('/PhysProof') ? 'ftr.physproof' : '';
      if (fk && (r = queryWasm(w, KIND_ACTION, fk))) return r;
    }
  }
  if (cl.contains('tel-sec-hdr') && (r = queryWasm(w, KIND_SEC_HDR, el.querySelector('span')?.textContent || el.textContent))) return r;

  const nativeTitle = readTitleAttr(el).trim();
  return nativeTitle ? { title: '', tag: '', tone: 'neutral', body: nativeTitle, isFallback: true } : null;
}

export async function initTooltips(initialHoverEl = null) {
  if (initialized || typeof document === 'undefined') return;
  initialized = true;

  let w;
  try {
    w = await loadTipsWasm();
  } catch (_) {
    initialized = false;
    return;
  }

  let tipEl = document.getElementById('ppl-tooltip');
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.id = 'ppl-tooltip';
    tipEl.className = 'ppl-tip';
    tipEl.setAttribute('popover', 'manual');
    tipEl.setAttribute('role', 'tooltip');
    tipEl.hidden = true;
    tipEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(tipEl);
  }
  const hasPopover = typeof tipEl.showPopover === 'function' && tipEl.hasAttribute('popover');

  const headEl = document.createElement('div');
  headEl.className = 'ppl-tip-head';
  const titleEl = document.createElement('span');
  titleEl.className = 'ppl-tip-title';
  const tagEl = document.createElement('span');
  tagEl.className = 'ppl-tip-tag';
  headEl.append(titleEl, tagEl);
  const bodyEl = document.createElement('div');
  bodyEl.className = 'ppl-tip-body';
  const liveEl = document.createElement('div');
  liveEl.className = 'ppl-tip-live';
  tipEl.replaceChildren(headEl, bodyEl, liveEl);

  let activeTarget = null;
  let pendingTarget = null;
  let suppressedTarget = null;
  let showTimer = null;
  let lastHiddenAt = 0;
  let focusedTrigger = null;
  const stashedTitles = new Map();

  function stashTitles(leaf, stopAt) {
    let cur = leaf;
    for (let hops = 0; cur && cur.nodeType === 1 && hops < 8; hops++, cur = cur.parentElement) {
      if (cur.hasAttribute('title')) {
        const v = cur.getAttribute('title');
        if (!stashedTitles.has(cur)) stashedTitles.set(cur, v);
        cur.dataset.pplOrigTitle = v;
        cur.removeAttribute('title');
      }
      if (cur === stopAt) break;
    }
    if (stopAt?.querySelectorAll) {
      for (const ch of stopAt.querySelectorAll('[title]')) {
        const v = ch.getAttribute('title');
        if (!stashedTitles.has(ch)) stashedTitles.set(ch, v);
        ch.dataset.pplOrigTitle = v;
        ch.removeAttribute('title');
      }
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
    let cur = startEl;
    let fallback = null;
    for (let hops = 0; cur && cur.nodeType === 1 && hops < 6; hops++, cur = cur.parentElement) {
      if (cur.tagName === 'CANVAS' && !cur.id.includes('spark')) return null;
      if (cur.classList.contains('vrow') && !fallback) return null;
      const tip = resolveElement(w, cur);
      if (tip) {
        if (!tip.isFallback) return { el: cur, tip };
        if (!fallback) fallback = { el: cur, tip };
      }
      if (cur.tagName === 'MAIN' || cur.tagName === 'SECTION' || cur.tagName === 'BODY' || cur.classList.contains('vrow') || cur.classList.contains('ev')) {
        break;
      }
    }
    return fallback;
  }

  function show(targetEl, leafEl, tip, fromFocus) {
    activeTarget = targetEl;
    const liveNote = !tip.isFallback ? collectLiveFootnote(w, leafEl, targetEl) : '';
    headEl.hidden = !(tip.title || tip.tag);
    titleEl.textContent = tip.title || '';
    tagEl.hidden = !tip.tag;
    tagEl.textContent = tip.tag || '';
    bodyEl.textContent = tip.body || '';
    liveEl.hidden = !(liveNote && liveNote !== tip.body);
    liveEl.textContent = liveNote || '';

    tipEl.dataset.tone = tip.tone || 'neutral';
    tipEl.hidden = false;
    tipEl.setAttribute('aria-hidden', 'false');
    if (hasPopover) {
      try { if (!tipEl.matches(':popover-open')) tipEl.showPopover(); } catch (_) {}
    }

    // Geometry, flip & clamping computed in bare-metal Rust `tips.wasm::layout_box`
    const r = targetEl.getBoundingClientRect();
    const packed = w.e.layout_box(
      Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height),
      tipEl.offsetWidth || 340, tipEl.offsetHeight || 96,
      window.innerWidth || 1280, window.innerHeight || 720
    );
    const x = Number(packed >> 32n) | 0;
    const y = Number(packed & 0xffffffffn) | 0;
    tipEl.style.transform = `translate3d(${x}px,${y}px,0)`;
    tipEl.classList.add('is-visible');

    if (fromFocus && targetEl) {
      focusedTrigger = targetEl;
      targetEl.setAttribute('aria-describedby', 'ppl-tooltip');
    }
  }

  function hide() {
    if (showTimer) { clearTimeout(showTimer); showTimer = null; }
    pendingTarget = null;
    if (focusedTrigger) {
      if (focusedTrigger.getAttribute('aria-describedby') === 'ppl-tooltip') focusedTrigger.removeAttribute('aria-describedby');
      focusedTrigger = null;
    }
    if (activeTarget) { lastHiddenAt = performance.now(); activeTarget = null; }
    tipEl.classList.remove('is-visible');
    if (hasPopover) {
      try { if (tipEl.matches(':popover-open')) tipEl.hidePopover(); } catch (_) {}
    }
    tipEl.hidden = true;
    tipEl.setAttribute('aria-hidden', 'true');
    restoreTitles();
  }

  function schedule(leafEl, fromFocus) {
    const m = findMatch(leafEl);
    if (!m) { if (activeTarget || pendingTarget) hide(); return; }
    const { el: targetEl, tip } = m;
    if (!fromFocus && suppressedTarget && (suppressedTarget === targetEl || suppressedTarget.contains(targetEl))) return;
    stashTitles(leafEl, targetEl);
    if (activeTarget === targetEl) { show(targetEl, leafEl, tip, fromFocus); return; }
    if (pendingTarget === targetEl) return;
    if (showTimer) { clearTimeout(showTimer); showTimer = null; }
    pendingTarget = targetEl;
    const warm = Boolean(activeTarget) || performance.now() - lastHiddenAt < WARM_WINDOW_MS;
    showTimer = setTimeout(() => {
      showTimer = null;
      if (pendingTarget !== targetEl || !targetEl.isConnected) return;
      pendingTarget = null;
      show(targetEl, leafEl, tip, fromFocus);
    }, fromFocus ? 120 : warm ? WARM_DELAY_MS : SHOW_DELAY_MS);
  }

  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch' || e.target?.nodeType !== 1) return;
    if (suppressedTarget && !suppressedTarget.contains(e.target)) suppressedTarget = null;
    schedule(e.target, false);
  }, { passive: true });

  document.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'touch') return;
    const next = e.relatedTarget;
    if (suppressedTarget && (!next || !suppressedTarget.contains(next))) suppressedTarget = null;
    const anchor = activeTarget || pendingTarget;
    if (anchor && (!next || !anchor.contains(next))) hide();
  }, { passive: true });

  document.addEventListener('focusin', (e) => {
    if (e.target?.nodeType === 1 && e.target.matches?.(':focus-visible')) schedule(e.target, true);
  }, { passive: true });
  document.addEventListener('focusout', hide, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    suppressedTarget = activeTarget || pendingTarget || (e.target?.nodeType === 1 ? e.target : null);
    hide();
  }, { passive: true });
  document.addEventListener('scroll', () => { if (activeTarget || pendingTarget) hide(); }, { capture: true, passive: true });
  window.addEventListener('wheel', () => { if (activeTarget || pendingTarget) hide(); }, { passive: true });
  window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && (activeTarget || pendingTarget)) hide(); }, { passive: true });
  window.addEventListener('blur', hide, { passive: true });
  window.addEventListener('resize', hide, { passive: true });

  if (initialHoverEl && initialHoverEl.isConnected && initialHoverEl.matches?.(':hover')) {
    schedule(initialHoverEl, false);
  }
}
