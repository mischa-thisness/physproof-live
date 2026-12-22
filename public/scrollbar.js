// PhysProof Live — Subtle Native-Feel Overlay Scrollbars (0px layout width, hidden at rest, 240Hz GPU thumb)
// Loaded strictly lazily via import(assetUrl('/scrollbar.js')) after first paint / first scroll.

const SKIP_X_SEL = '.mode-group,.lab-suite-tabs,.rig-inst-tabs,.build-inst-tabs,#journal-anchors,.graph-bar-primary';
const EDGE_WAKE_PX = 16;
const MIN_THUMB_PX = 24;
const HIDE_AFTER_SCROLL_MS = 920;
const HIDE_AFTER_LEAVE_MS = 280;

let initialized = false;
let cssReady = false;
const SB_SEARCH = (() => {
  try {
    return new URL(import.meta.url).search || '';
  } catch {
    return '';
  }
})();

function ensureScrollbarCss(onReady) {
  if (typeof document === 'undefined') return;
  let link = document.getElementById('pp-sb-css-link');
  if (link) {
    if (cssReady || link.sheet) {
      cssReady = true;
      onReady?.();
    } else {
      link.addEventListener('load', () => {
        cssReady = true;
        onReady?.();
      }, { once: true });
    }
    return;
  }
  link = document.createElement('link');
  link.id = 'pp-sb-css-link';
  link.rel = 'stylesheet';
  link.href = `/scrollbar.css${SB_SEARCH}`;
  link.addEventListener('load', () => {
    cssReady = true;
    onReady?.();
  }, { once: true });
  document.head.appendChild(link);
}

function isOverflowScrollable(val) {
  return val === 'auto' || val === 'scroll' || val === 'overlay';
}

function canScrollY(el) {
  if (!el || el.nodeType !== 1 || el === document.documentElement || el === document.body) return false;
  if (el.clientHeight <= 24 || el.scrollHeight <= el.clientHeight + 2) return false;
  return isOverflowScrollable(getComputedStyle(el).overflowY);
}

function canScrollX(el) {
  if (!el || el.nodeType !== 1 || el === document.documentElement || el === document.body) return false;
  if (el.clientWidth <= 40 || el.scrollWidth <= el.clientWidth + 2) return false;
  if (el.matches?.(SKIP_X_SEL)) return false;
  return isOverflowScrollable(getComputedStyle(el).overflowX);
}

function makeThumbEl(id, horizontal) {
  const root = document.createElement('div');
  root.id = id;
  root.className = horizontal ? 'pp-sb is-x' : 'pp-sb';
  root.setAttribute('aria-hidden', 'true');
  root.hidden = !cssReady;
  const pill = document.createElement('div');
  pill.className = 'pp-sb-t';
  root.appendChild(pill);
  document.body.appendChild(root);
  return root;
}

export function initScrollbars(initialTarget = null) {
  if (initialized || typeof document === 'undefined' || !document.body) return;
  initialized = true;

  const lastPos = new WeakMap();

  function createAxis(horizontal) {
    const el = makeThumbEl(horizontal ? 'pp-sb-x' : 'pp-sb', horizontal);
    let active = null;
    let hideTimer = 0;
    let hoverThumb = false;
    let shownByEdge = false;
    let drag = null;
    let rafId = 0;

    const clearHide = () => {
      if (hideTimer) {
        clearTimeout(hideTimer);
        hideTimer = 0;
      }
    };

    const hideNow = () => {
      clearHide();
      if (drag) return;
      el.classList.remove('is-vis');
      active = null;
      shownByEdge = false;
    };

    const scheduleHide = (ms) => {
      clearHide();
      if (hoverThumb || drag) return;
      hideTimer = setTimeout(hideNow, ms);
    };

    const syncGeometry = (target) => {
      const t = target || active;
      if (!t || !t.isConnected || t.offsetHeight === 0 || t.offsetWidth === 0) {
        hideNow();
        return null;
      }
      const r = t.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (r.width < 20 || r.height < 20 || r.right <= 0 || r.left >= vw || r.bottom <= 0 || r.top >= vh) {
        hideNow();
        return null;
      }

      if (!horizontal) {
        const ch = t.clientHeight;
        const sh = t.scrollHeight;
        const maxScroll = sh - ch;
        if (maxScroll <= 2) {
          hideNow();
          return null;
        }
        const top = Math.max(0, r.top) + 3;
        const bottom = Math.min(vh, r.bottom) - 3;
        const trackH = bottom - top;
        if (trackH < MIN_THUMB_PX) {
          hideNow();
          return null;
        }
        const thumbH = Math.max(MIN_THUMB_PX, Math.min(trackH, Math.round((ch / sh) * trackH)));
        const travel = Math.max(1, trackH - thumbH);
        const ratio = Math.min(1, Math.max(0, t.scrollTop / maxScroll));
        const y = top + Math.round(ratio * travel);
        const x = Math.max(0, Math.min(vw - 10, Math.round(r.right - 10)));
        el.style.transform = `translate3d(${x}px,${y}px,0)`;
        el.style.height = `${thumbH}px`;
        return { travel, maxScroll };
      }

      const cw = t.clientWidth;
      const sw = t.scrollWidth;
      const maxScroll = sw - cw;
      if (maxScroll <= 2) {
        hideNow();
        return null;
      }
      const left = Math.max(0, r.left) + 3;
      const right = Math.min(vw, r.right) - 3;
      const trackW = right - left;
      if (trackW < MIN_THUMB_PX) {
        hideNow();
        return null;
      }
      const thumbW = Math.max(MIN_THUMB_PX, Math.min(trackW, Math.round((cw / sw) * trackW)));
      const travel = Math.max(1, trackW - thumbW);
      const ratio = Math.min(1, Math.max(0, t.scrollLeft / maxScroll));
      const x = left + Math.round(ratio * travel);
      const y = Math.max(0, Math.min(vh - 10, Math.round(r.bottom - 10)));
      el.style.transform = `translate3d(${x}px,${y}px,0)`;
      el.style.width = `${thumbW}px`;
      return { travel, maxScroll };
    };

    const showFor = (target, ms = HIDE_AFTER_SCROLL_MS, fromEdge = false) => {
      if (!cssReady) return;
      active = target;
      shownByEdge = fromEdge;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const geom = syncGeometry(active);
        if (!geom) return;
        el.hidden = false;
        el.classList.add('is-vis');
        if (ms > 0) scheduleHide(ms);
        else clearHide();
      });
    };

    el.addEventListener('pointerenter', () => {
      hoverThumb = true;
      clearHide();
    });
    el.addEventListener('pointerleave', () => {
      hoverThumb = false;
      if (!drag) scheduleHide(HIDE_AFTER_LEAVE_MS);
    });
    el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || !active) return;
      const geom = syncGeometry(active);
      if (!geom) return;
      e.preventDefault();
      e.stopPropagation();
      drag = {
        id: e.pointerId,
        target: active,
        startPos: horizontal ? e.clientX : e.clientY,
        startScroll: horizontal ? active.scrollLeft : active.scrollTop,
        travel: geom.travel,
      };
      el.classList.add('is-drag');
      try {
        el.setPointerCapture(e.pointerId);
      } catch (_) {}
      clearHide();
    });
    el.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const t = drag.target;
      if (!t || !t.isConnected) return;
      const delta = (horizontal ? e.clientX : e.clientY) - drag.startPos;
      if (!horizontal) {
        const maxScroll = Math.max(0, t.scrollHeight - t.clientHeight);
        t.scrollTop = Math.max(0, Math.min(maxScroll, drag.startScroll + (delta / drag.travel) * maxScroll));
      } else {
        const maxScroll = Math.max(0, t.scrollWidth - t.clientWidth);
        t.scrollLeft = Math.max(0, Math.min(maxScroll, drag.startScroll + (delta / drag.travel) * maxScroll));
      }
      syncGeometry(t);
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      try {
        el.releasePointerCapture(e.pointerId);
      } catch (_) {}
      drag = null;
      el.classList.remove('is-drag');
      if (!hoverThumb) scheduleHide(HIDE_AFTER_SCROLL_MS);
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    return {
      el,
      showFor,
      hideNow,
      scheduleHide,
      getActive: () => active,
      isFromEdge: () => shownByEdge,
      isBusy: () => Boolean(drag || hoverThumb),
    };
  }

  const axisY = createAxis(false);
  const axisX = createAxis(true);
  ensureScrollbarCss(() => {
    axisY.el.hidden = false;
    axisX.el.hidden = false;
    if (initialTarget) onScrollTarget(initialTarget);
  });

  const onScrollTarget = (target) => {
    if (!target || target.nodeType !== 1) return;
    const prev = lastPos.get(target);
    const st = target.scrollTop;
    const sl = target.scrollLeft;
    lastPos.set(target, { st, sl });

    const movedY = !prev || st !== prev.st;
    const movedX = Boolean(prev && sl !== prev.sl);

    if (movedY && canScrollY(target)) {
      axisY.showFor(target, HIDE_AFTER_SCROLL_MS);
    }
    if (movedX && canScrollX(target)) {
      axisX.showFor(target, HIDE_AFTER_SCROLL_MS);
    }
  };

  document.addEventListener(
    'scroll',
    (e) => onScrollTarget(e.target),
    { capture: true, passive: true }
  );

  // Subtle right/bottom edge proximity wake so desktop users can grab & scrub any scrollable pane on demand
  let pmRaf = 0;
  let lastPm = null;
  const checkPointerEdge = () => {
    pmRaf = 0;
    const e = lastPm;
    if (!e || e.pointerType === 'touch') return;
    if (axisY.isBusy() || axisX.isBusy()) return;
    if (e.target === axisY.el || e.target?.parentElement === axisY.el) return;
    if (e.target === axisX.el || e.target?.parentElement === axisX.el) return;

    let hitY = null;
    let cur = e.target;
    while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement) {
      if (cur.scrollHeight > cur.clientHeight + 2 && cur.clientHeight > 24) {
        const r = cur.getBoundingClientRect();
        if (e.clientX >= r.right - EDGE_WAKE_PX && e.clientX <= r.right + 2 && e.clientY >= r.top && e.clientY <= r.bottom) {
          if (canScrollY(cur)) {
            hitY = cur;
            break;
          }
        }
      }
      cur = cur.parentElement;
    }

    if (hitY) {
      axisY.showFor(hitY, 0, true);
    } else if (axisY.getActive() && axisY.isFromEdge()) {
      axisY.scheduleHide(HIDE_AFTER_LEAVE_MS);
    }
  };

  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch') return;
      lastPm = e;
      if (!pmRaf) pmRaf = requestAnimationFrame(checkPointerEdge);
    },
    { passive: true }
  );

  const dismiss = () => {
    axisY.hideNow();
    axisX.hideNow();
  };
  window.addEventListener('resize', dismiss, { passive: true });
  window.addEventListener('hashchange', dismiss, { passive: true });
  window.addEventListener('blur', dismiss, { passive: true });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') dismiss();
  });

  if (initialTarget && cssReady) onScrollTarget(initialTarget);
}
