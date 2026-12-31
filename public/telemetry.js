// Passive, zero-jank Browser + Live Viewport + Display + GPU + Core Web Vitals telemetry probe
// Fires after first paint, debounced on viewport resize, and on pagehide. Zero cookies.

const ENDPOINT = '/';

function getSid() {
  try {
    let id = sessionStorage.getItem('ppl_sid');
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 16);
      sessionStorage.setItem('ppl_sid', id);
    }
    return id;
  } catch (_) {
    return (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2)).slice(0, 16);
  }
}

function classifyFormFactor(vw, isCoarse) {
  if (vw < 320) return 'watch';
  if (vw < 768) return 'phone';
  if (vw < 1024) return 'tablet';
  if (vw >= 1200 && isCoarse) return 'tv';
  if (vw >= 2200) return '4k-wide';
  return 'desktop';
}

function parseFallbackUA(ua) {
  let browser = 'Unknown';
  let browserVersion = '';
  let engine = 'Unknown';
  let os = 'Unknown';
  if (/Edg\/([\d.]+)/.test(ua)) { browser = 'Edge'; browserVersion = RegExp.$1; engine = 'Blink'; }
  else if (/Chrome\/([\d.]+)/.test(ua)) { browser = 'Chrome'; browserVersion = RegExp.$1; engine = 'Blink'; }
  else if (/Firefox\/([\d.]+)/.test(ua)) { browser = 'Firefox'; browserVersion = RegExp.$1; engine = 'Gecko'; }
  else if (/Version\/([\d.]+).*Safari/.test(ua)) { browser = 'Safari'; browserVersion = RegExp.$1; engine = 'WebKit'; }
  if (/Windows NT/.test(ua)) os = 'Windows';
  else if (/iPhone|iPad/.test(ua)) os = 'iOS'; // before macOS: an iPhone says "like Mac OS X"
  else if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/Linux/.test(ua)) os = 'Linux';
  return { browser, browserVersion, engine, os };
}

function readDisplayMetrics() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const dpr = +(window.devicePixelRatio || 1).toFixed(3);
  const coarse = matchMedia('(pointer: coarse)').matches;
  const fine = matchMedia('(pointer: fine)').matches;
  const pointer = coarse ? 'coarse' : fine ? 'fine' : 'none';
  const hover = matchMedia('(hover: hover)').matches ? 'hover' : 'none';
  const colorGamut = matchMedia('(color-gamut: rec2020)').matches
    ? 'rec2020'
    : matchMedia('(color-gamut: p3)').matches
      ? 'p3'
      : 'srgb';
  const hdr = matchMedia('(dynamic-range: high)').matches;
  const colorScheme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const vv = window.visualViewport;
  return {
    vw,
    vh,
    physW: Math.round(vw * dpr),
    physH: Math.round(vh * dpr),
    outerW: window.outerWidth,
    outerH: window.outerHeight,
    screenW: screen.width,
    screenH: screen.height,
    availW: screen.availWidth,
    availH: screen.availHeight,
    visualVw: vv ? Math.round(vv.width) : vw,
    visualVh: vv ? Math.round(vv.height) : vh,
    pinchScale: vv ? +vv.scale.toFixed(2) : 1,
    dpr,
    formFactor: classifyFormFactor(vw, coarse),
    orientation: screen.orientation?.type || (vw >= vh ? 'landscape' : 'portrait'),
    colorDepth: screen.colorDepth,
    colorGamut,
    hdr,
    pointer,
    hover,
    colorScheme,
    reducedMotion,
    maxTouchPoints: navigator.maxTouchPoints || 0,
  };
}

function readNavTiming() {
  const nav = performance.getEntriesByType('navigation')[0];
  if (!nav) return {};
  return {
    navProto: nav.nextHopProtocol || '',
    ttfbMs: +Math.max(0, nav.responseStart - nav.requestStart).toFixed(2),
    dnsMs: +Math.max(0, nav.domainLookupEnd - nav.domainLookupStart).toFixed(2),
    tlsMs: nav.secureConnectionStart > 0 ? +Math.max(0, nav.connectEnd - nav.secureConnectionStart).toFixed(2) : 0,
    domInteractiveMs: +Math.max(0, nav.domInteractive).toFixed(2),
    fullLoadMs: +(nav.loadEventEnd > 0 ? nav.loadEventEnd : Math.max(0, performance.now())).toFixed(2),
    transferBytes: nav.transferSize || 0,
  };
}

function readNetInfo() {
  const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
  if (!c) return {};
  return {
    netType: c.effectiveType || '',
    netRttMs: typeof c.rtt === 'number' ? c.rtt : 0,
    netDownlinkMbps: typeof c.downlink === 'number' ? c.downlink : 0,
    saveData: Boolean(c.saveData),
  };
}

function detectWasmSimd() {
  try {
    return (
      typeof WebAssembly !== 'undefined' &&
      WebAssembly.validate(
        new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11])
      )
    );
  } catch (_) {
    return false;
  }
}

function detectBrowserAutomation(ua) {
  const hints = [];
  const webdriver = Boolean(navigator.webdriver);
  const webmcp = Boolean(navigator.modelContext || document.modelContext);
  if (webdriver) hints.push('webdriver');
  if (webmcp) hints.push('webmcp');
  if (/HeadlessChrome/i.test(ua)) hints.push('headless-ua');
  if (
    typeof window.__playwright__binding__ !== 'undefined' ||
    typeof window.__pwInitScripts !== 'undefined'
  ) {
    hints.push('playwright');
  }
  if (typeof window.__puppeteer_evaluation_script__ !== 'undefined') hints.push('puppeteer');
  if (typeof window.callPhantom !== 'undefined' || typeof window._phantom !== 'undefined') {
    hints.push('phantom');
  }
  return { webdriver, webmcp, automationHints: hints };
}

async function readBrowserIdentity() {
  const ua = navigator.userAgent || '';
  const fb = parseFallbackUA(ua);
  const auto = detectBrowserAutomation(ua);
  const out = {
    ...fb,
    ...auto,
    osVersion: '',
    cpuArch: '',
    bitness: '',
    deviceModel: '',
    mobile: /Mobi|Android/i.test(ua),
    ua: ua.slice(0, 240),
    lang: navigator.language || '',
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || '',
    cores: navigator.hardwareConcurrency || 0,
    ramGB: navigator.deviceMemory || 0,
    wasmSimd: detectWasmSimd(),
    sharedArrayBuffer: typeof SharedArrayBuffer !== 'undefined',
    offscreenCanvas: typeof OffscreenCanvas !== 'undefined',
    webTransport: typeof WebTransport !== 'undefined',
  };

  if (navigator.userAgentData?.getHighEntropyValues) {
    try {
      const he = await navigator.userAgentData.getHighEntropyValues([
        'architecture',
        'bitness',
        'fullVersionList',
        'mobile',
        'model',
        'platform',
        'platformVersion',
      ]);
      if (he.platform) out.os = he.platform;
      if (he.platformVersion) out.osVersion = he.platformVersion;
      if (he.architecture) out.cpuArch = he.architecture;
      if (he.bitness) out.bitness = he.bitness;
      if (he.model) out.deviceModel = he.model;
      if (typeof he.mobile === 'boolean') out.mobile = he.mobile;
      const list = (he.fullVersionList || []).filter((b) => !/Not.?A/i.test(b.brand));
      const primary =
        list.find((b) => /Chrome|Edge|Opera|Brave|Arc|Vivaldi/i.test(b.brand)) || list[0];
      if (primary) {
        out.browser = primary.brand.replace('Google ', '');
        out.browserVersion = primary.version;
        out.engine = 'Blink';
      }
    } catch (_) {}
  }

  if (navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      if (est.quota) out.storageQuotaGB = +(est.quota / 1073741824).toFixed(1);
    } catch (_) {}
  }

  return out;
}

function measureHz(frames = 22) {
  return new Promise((resolve) => {
    const deltas = [];
    let prev = 0;
    let count = 0;
    function step(now) {
      if (prev > 0) deltas.push(now - prev);
      prev = now;
      count++;
      if (count <= frames) requestAnimationFrame(step);
      else {
        deltas.sort((a, b) => a - b);
        const med = deltas[Math.floor(deltas.length / 2)] || 16.67;
        resolve(+(1000 / med).toFixed(1));
      }
    }
    requestAnimationFrame(step);
  });
}

async function probeGPU() {
  const out = {
    webgpu: false,
    gpuVendor: '',
    gpuArch: '',
    gpuDevice: '',
    gpuDesc: '',
    gpuSubgroups: false,
    gpuF16: false,
    gpuMaxBufMB: 0,
    gpuInitMs: 0,
    webgl2: false,
    glRenderer: '',
    glVendor: '',
    glMaxTex: 0,
  };

  // 1. WebGL2 renderer string (1x1 offscreen canvas, default adapter to avoid waking dGPU on passive INDEX visits)
  try {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    const gl = c.getContext('webgl2');
    if (gl) {
      out.webgl2 = true;
      out.glMaxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      out.glRenderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
      out.glVendor = dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '') : String(gl.getParameter(gl.VENDOR) || '');
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch (_) {}

  // 2. WebGPU adapter probe (passive, default adapter, never blocks boot)
  if (navigator.gpu?.requestAdapter) {
    const t0 = performance.now();
    try {
      const adapter = await navigator.gpu.requestAdapter();
      out.gpuInitMs = +(performance.now() - t0).toFixed(1);
      if (adapter) {
        out.webgpu = true;
        const info = adapter.info || {};
        out.gpuVendor = info.vendor || '';
        out.gpuArch = info.architecture || '';
        out.gpuDevice = info.device || '';
        out.gpuDesc = info.description || '';
        out.gpuSubgroups = adapter.features?.has('subgroups') || false;
        out.gpuF16 = adapter.features?.has('shader-f16') || false;
        if (adapter.limits?.maxBufferSize) {
          out.gpuMaxBufMB = Math.round(adapter.limits.maxBufferSize / 1048576);
        }
      }
    } catch (_) {}
  }

  return out;
}

function sendTelemetry(payload, useBeacon = false) {
  const body = JSON.stringify(payload);
  if (useBeacon && navigator.sendBeacon) {
    try {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(ENDPOINT, blob)) return;
    } catch (_) {}
  }
  fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {});
}

export function startTelemetry(appMetrics = {}, onLiveStatus = null, onCorpusMeta = null, getCurMeta = null) {
  const sbRev = (() => { try { return new URL(import.meta.url).search || ''; } catch { return ''; } })();
  import(`/scrollbar.js${sbRev}`).then((m) => m.initScrollbars?.()).catch(() => {});
  const narrowMq = window.matchMedia?.('(max-width: 960px)');
  const loadPhoneNav = () => { if (narrowMq?.matches) import(`/phone_nav.js${sbRev}`).then((m) => m.initPhoneNav()).catch(() => {}); };
  loadPhoneNav();
  narrowMq?.addEventListener?.('change', loadPhoneNav);
  if (window.matchMedia?.('(any-pointer: coarse)').matches) import(`/tip_touch.js${sbRev}`).then((m) => m.initTouchTips()).catch(() => {});
  const sid = getSid();
  let resizeCount = 0;
  let loafCount = 0;
  let fcpMs = 0;
  let lcpMs = 0;
  let cls = 0;
  let clsSessionVal = 0;
  let clsSessionStart = 0;
  let clsLastEntryTs = 0;
  let inpMs = 0;
  let bootSent = false;
  let interactionCount = 0;
  const topInteractions = new Map(); // bounded to top-50 slowest interactionIds -> max duration
  const countedInteractions = new Set(); // the last 200 ids: one interaction sends several events, but counts once

  function recordInteraction(id, dur) {
    const prev = topInteractions.get(id);
    if (prev !== undefined) {
      if (dur <= prev) return;
      topInteractions.set(id, dur);
    } else {
      if (!countedInteractions.has(id)) {
        interactionCount += 1;
        countedInteractions.add(id);
        if (countedInteractions.size > 200) countedInteractions.delete(countedInteractions.values().next().value);
      }
      if (topInteractions.size < 50) {
        topInteractions.set(id, dur);
      } else {
        let minKey = null;
        let minVal = Infinity;
        for (const [k, v] of topInteractions) {
          if (v < minVal) { minVal = v; minKey = k; }
        }
        if (dur > minVal && minKey !== null) {
          topInteractions.delete(minKey);
          topInteractions.set(id, dur);
        } else {
          return;
        }
      }
    }
    const vals = Array.from(topInteractions.values()).sort((a, b) => b - a);
    const idx = Math.min(vals.length - 1, Math.floor(interactionCount / 50));
    inpMs = +vals[idx].toFixed(1);
  }

  // Observe Core Web Vitals + Long Animation Frames (LoAF) passively
  if (typeof PerformanceObserver !== 'undefined') {
    const observe = (type, fn, extraOpts = null) => {
      try {
        const obs = new PerformanceObserver((list) => {
          for (const e of list.getEntries()) fn(e);
        });
        obs.observe(extraOpts ? { type, buffered: true, ...extraOpts } : { type, buffered: true });
      } catch (_) {}
    };
    observe('paint', (e) => {
      if (e.name === 'first-contentful-paint') fcpMs = +e.startTime.toFixed(1);
    });
    observe('largest-contentful-paint', (e) => {
      lcpMs = +e.startTime.toFixed(1);
    });
    // W3C max 5s session window (1s gap) CLS instead of unbounded cumulative sum
    observe('layout-shift', (e) => {
      if (e.hadRecentInput) return;
      const t = e.startTime || 0;
      if (clsSessionVal > 0 && (t - clsLastEntryTs >= 1000 || t - clsSessionStart >= 5000)) {
        clsSessionVal = 0;
      }
      if (clsSessionVal === 0) clsSessionStart = t;
      clsSessionVal += e.value;
      clsLastEntryTs = t;
      if (clsSessionVal > cls) cls = +clsSessionVal.toFixed(4);
    });
    // True W3C 98th-percentile INP with 16ms threshold (bounded O(1) top-50 tracker)
    observe(
      'event',
      (e) => {
        if (!e.interactionId) return;
        recordInteraction(e.interactionId, e.duration);
      },
      { durationThreshold: 16 }
    );
    observe('long-animation-frame', () => {
      loafCount += 1;
    });
  }

  const readHeapMB = () =>
    performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(2) : 0;

  // 1. Boot telemetry (after first paint + quick 22-frame Hz probe)
  Promise.all([readBrowserIdentity(), measureHz(22)]).then(([id, hz]) => {
    const disp = readDisplayMetrics();
    const nav = readNavTiming();
    const net = readNetInfo();
    const fontsLoaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family);
    bootSent = true;
    sendTelemetry({
      sid,
      kind: 'boot',
      path: location.pathname,
      ts: Date.now(),
      ...disp,
      hz,
      ...id,
      ...nav,
      ...net,
      ...appMetrics,
      fcpMs,
      lcpMs,
      cls,
      inpMs,
      loafCount,
      heapMB: readHeapMB(),
      fontsLoaded,
    });

    // 2. Passive GPU / WebGPU probe once idle
    const runIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 250));
    runIdle(async () => {
      const gpu = await probeGPU();
      sendTelemetry({
        sid,
        kind: 'gpu',
        path: location.pathname,
        ts: Date.now(),
        ...gpu,
        fcpMs,
        lcpMs,
        cls,
        loafCount,
        heapMB: readHeapMB(),
      });
    });
  });

  // 3. Live viewport resize telemetry (debounced 220ms so smooth 240Hz dragging never janks)
  let resizeTimer = null;
  const onResize = () => {
    if (resizeTimer) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeCount += 1;
      sendTelemetry({
        sid,
        kind: 'resize',
        path: location.pathname,
        ts: Date.now(),
        resizeCount,
        ...readDisplayMetrics(),
      });
    }, 220);
  };
  window.addEventListener('resize', onResize, { passive: true });
  window.visualViewport?.addEventListener('resize', onResize, { passive: true });
  screen.orientation?.addEventListener?.('change', onResize);

  // 4. Delta-aware forever vitals + lightweight keepalive (100% lossless on CWV bucket changes, zero idle flood)
  let lastVitalsSig = '';
  let lastSentTs = Date.now();
  const buildVitalsSig = (disp, heapMB) => {
    const loafBucket = loafCount > 0 ? Math.floor(Math.log2(loafCount)) + 1 : 0;
    const heapBucket = Math.floor(heapMB / 32);
    const inpBucket = Math.round(inpMs / 16);
    return `${disp.vw}x${disp.vh}@${disp.dpr}|${location.pathname}${location.hash}|${Math.round(fcpMs)}|${Math.round(lcpMs)}|${cls.toFixed(3)}|${inpBucket}|${loafBucket}|${heapBucket}`;
  };

  const flushVitalsOrKeepalive = (forceDeltaOnly = false) => {
    const disp = readDisplayMetrics();
    const heapMB = readHeapMB();
    const sig = buildVitalsSig(disp, heapMB);
    const now = Date.now();
    if (sig !== lastVitalsSig) {
      lastVitalsSig = sig;
      lastSentTs = now;
      const fallbackBoot = bootSent
        ? {}
        : { ...parseFallbackUA(navigator.userAgent || ''), ...readNavTiming(), ...appMetrics };
      sendTelemetry({
        sid,
        kind: 'vitals',
        path: location.pathname,
        ts: now,
        ...fallbackBoot,
        ...disp,
        fcpMs,
        lcpMs,
        cls,
        inpMs,
        loafCount,
        heapMB,
      });
    } else if (!forceDeltaOnly && now - lastSentTs >= 70000) {
      // Lightweight liveness ping (~60 B, 0 SQLite event inserts) refreshes ACTIVE NOW every >=70s
      lastSentTs = now;
      sendTelemetry({ sid, kind: 'heartbeat', ts: now });
    }
  };

  const pollLiveStatus = () => {
    if (typeof onLiveStatus !== 'function') return;
    fetch('/?log=status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.rooms) onLiveStatus(d.rooms);
      })
      .catch(() => {});
  };

  let lastMetaEtag = '';
  let lastMetaCheckAt = 0;
  let metaInFlight = false;
  const metaStatsChanged = (cur, fresh) => {
    const ps = cur?.stats || {};
    const ns = fresh?.stats;
    if (!ns) return false;
    return (
      fresh.head_sha !== cur?.head_sha ||
      (Boolean(fresh.bin_sha256) && fresh.bin_sha256 !== cur?.bin_sha256) ||
      ns.project_modules !== ps.project_modules ||
      ns.vendored_modules !== ps.vendored_modules ||
      ns.trans_pure_pct !== ps.trans_pure_pct ||
      ns.pure_pct !== ps.pure_pct ||
      ns.total_sorrys !== ps.total_sorrys ||
      ns.total_custom_axioms !== ps.total_custom_axioms ||
      ns.total_theorems !== ps.total_theorems ||
      ns.total_decls !== ps.total_decls ||
      ns.total_loc !== ps.total_loc ||
      ns.pillar_modules !== ps.pillar_modules ||
      ns.max_depth !== ps.max_depth ||
      ns.max_blast !== ps.max_blast
    );
  };
  const pollCorpusMeta = () => {
    if (typeof onCorpusMeta !== 'function' || metaInFlight) return;
    metaInFlight = true;
    lastMetaCheckAt = Date.now();
    const hdrs = lastMetaEtag ? { 'If-None-Match': lastMetaEtag } : undefined;
    fetch('/meta.json', { cache: 'no-cache', headers: hdrs })
      .then((r) => {
        if (r.status === 304 || !r.ok) return null;
        const et = r.headers.get('ETag');
        if (et) lastMetaEtag = et;
        return r.json();
      })
      .then((fresh) => {
        if (!fresh || typeof fresh !== 'object' || !fresh.stats) return;
        const cur = typeof getCurMeta === 'function' ? getCurMeta() : null;
        if (cur && !metaStatsChanged(cur, fresh)) return;
        const binChg = Boolean(fresh.bin_sha256 && cur?.bin_sha256 && fresh.bin_sha256 !== cur.bin_sha256);
        if (!binChg) {
          onCorpusMeta(fresh, null);
          return;
        }
        // The new header is shown only with its rows. If they do not arrive, forget the ETag, so the next poll tries again.
        return fetch(`/physproof.bin?v=${encodeURIComponent(fresh.bin_sha256)}`, { mode: 'cors', credentials: 'same-origin' })
          .then((br) => (br.ok ? br.arrayBuffer() : null))
          .catch(() => null)
          .then((buf) => {
            if (buf) onCorpusMeta(fresh, buf);
            else lastMetaEtag = '';
          });
      })
      .catch(() => {})
      .finally(() => {
        metaInFlight = false;
      });
  };

  // Prime ETag & reconcile any stale-while-revalidate SSR HTML ~10s after boot.
  const initMetaTimer = typeof onCorpusMeta === 'function'
    ? setTimeout(() => {
        if (document.visibilityState === 'visible') pollCorpusMeta();
      }, 10000)
    : null;

  // 36s cadence guarantees 2nd idle tick crosses >=70s (72s) while staying inside 90s ACTIVE_TTL_MS;
  // poll /?log=status & conditional /meta.json (0-byte 304 when unchanged) every 2nd tick (72s).
  let hbTick = 0;
  const onHbTick = () => {
    if (document.visibilityState === 'visible') {
      hbTick += 1;
      flushVitalsOrKeepalive(false);
      if (hbTick % 2 === 0) {
        pollLiveStatus();
        pollCorpusMeta();
      }
    }
  };
  let hbTimer = setInterval(onHbTick, 36000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushVitalsOrKeepalive(true);
    } else if (Date.now() - lastMetaCheckAt >= 45000) {
      pollLiveStatus();
      pollCorpusMeta();
    }
  });

  // 5. Clean pagehide departure beacon (include fallback identity + nav timing if user leaves before boot finishes)
  window.addEventListener('pagehide', () => {
    clearInterval(hbTimer);
    if (initMetaTimer) clearTimeout(initMetaTimer);
    const fallbackBoot = bootSent
      ? {}
      : { ...parseFallbackUA(navigator.userAgent || ''), ...readNavTiming(), ...appMetrics };
    sendTelemetry(
      {
        sid,
        kind: 'leave',
        path: location.pathname,
        ts: Date.now(),
        resizeCount,
        fcpMs,
        lcpMs,
        cls,
        inpMs,
        loafCount,
        heapMB: readHeapMB(),
        ...fallbackBoot,
        ...readDisplayMetrics(),
      },
      true
    );
  });

  // 6. Back/Forward can restore this page with its timer stopped by pagehide: start it again and report back at once.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    clearInterval(hbTimer);
    hbTimer = setInterval(onHbTick, 36000);
    lastSentTs = 0;
    flushVitalsOrKeepalive(false);
    pollLiveStatus();
    pollCorpusMeta();
  });
}
