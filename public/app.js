// PhysProof Live — Bare-Metal Rust no_std Wasm SIMD128 + 240Hz Virtualized GPU-Composited DOM
// Zero frameworks. Fixed 2 MiB WebAssembly.Memory. Fixed 52-node translate3d row pool.

import { startTelemetry } from './telemetry.js';

const QUERY_PTR = 0x00100;
const OUT_PTR = 0x00400;
const BIN_PTR = 0x03000;
const POOL_SIZE = 52;

if (new URLSearchParams(location.search).get('mode') === 'tv') {
  document.documentElement.classList.add('mode-tv');
}

const el = (id) => document.getElementById(id);
const qInput = el('q');
const areaSelect = el('area-select');
const sortSelect = el('sort-select');
const matchCountEl = el('match-count');
const viewportEl = el('viewport');
const spacerEl = el('spacer');
const watchAreasEl = el('watch-areas');
const liveToggleBtn = el('live-toggle');
const livePaneEl = el('live-pane');
const liveFeedEl = el('live-feed');
const liveDotEl = el('live-dot');
const paneDotEl = el('pane-dot');
const liveStatusEl = el('live-status-text');
const liveRateEl = el('live-rate');

let wasmInstance = null;
let queryView = null;
let outU32 = null;
let rows = [];
let areas = [];
let meta = null;

let activeCount = 0;
let activeCursor = 0;
let areaFilter = -1;
let flagMask = 0;
let sortMode = 0;
let lastSpacerCount = -1;
let rowHeight = 28;
let scrollScheduled = false;

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

function readRowHeight() {
  const v = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--row-h'), 10);
  rowHeight = Number.isFinite(v) && v > 0 ? v : 28;
}

function fmtNum(n) {
  return n.toLocaleString('en-US');
}

function fmtAge(days) {
  if (days === 0) return '0d';
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

function githubUrlFor(row) {
  const sha = meta?.head_sha || 'main';
  const rel = row.vendored
    ? `vendor/lean-quantuminfo/${row.path.replace(/\./g, '/')}.lean`
    : `${row.path.replace(/\./g, '/')}.lean`;
  return `https://github.com/mischa-thisness/PhysProof/blob/${sha}/${rel}`;
}

// Build fixed 52-node DOM row pool once (contain: strict + translate3d -> zero 240Hz frame drops)
const pool = [];
function initPool() {
  const frag = document.createDocumentFragment();
  for (let i = 0; i < POOL_SIZE; i++) {
    const a = document.createElement('a');
    a.className = 'vrow';
    a.target = '_blank';
    a.rel = 'noopener';
    a.tabIndex = -1;
    a.setAttribute('role', 'option');

    const sPath = document.createElement('span');
    sPath.className = 'c-path';
    const sLoc = document.createElement('span');
    sLoc.className = 'c-num c-loc';
    const sDecls = document.createElement('span');
    sDecls.className = 'c-num c-decls';
    const sImp = document.createElement('span');
    sImp.className = 'c-num c-imp';
    const sStat = document.createElement('span');
    sStat.className = 'c-stat';
    const sAge = document.createElement('span');
    sAge.className = 'c-num c-age hide-md';
    const sDesc = document.createElement('span');
    sDesc.className = 'c-desc';

    a.append(sPath, sLoc, sDecls, sImp, sStat, sAge, sDesc);
    a.addEventListener('mouseenter', () => {
      if (slot.rowPos >= 0) setCursor(slot.rowPos, false);
    });
    const slot = {
      el: a,
      sPath,
      sLoc,
      sDecls,
      sImp,
      sStat,
      sAge,
      sDesc,
      boundIdx: -1,
      boundY: -1,
      rowPos: -1,
      isActive: false,
    };
    pool.push(slot);
    frag.appendChild(a);
  }
  spacerEl.appendChild(frag);
}

function renderPool(force = false) {
  if (lastSpacerCount !== activeCount) {
    spacerEl.style.height = `${activeCount * rowHeight}px`;
    lastSpacerCount = activeCount;
  }
  const scrollTop = viewportEl.scrollTop;
  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - 3);

  for (let p = 0; p < POOL_SIZE; p++) {
    const slot = pool[p];
    const rowPos = startIdx + p;
    if (rowPos >= activeCount) {
      if (slot.boundIdx !== -2) {
        slot.el.style.transform = 'translate3d(0,-9999px,0)';
        slot.boundIdx = -2;
        slot.boundY = -9999;
        slot.rowPos = -1;
        if (slot.isActive) {
          slot.el.classList.remove('is-active');
          slot.isActive = false;
        }
      }
      continue;
    }

    const modId = outU32[rowPos];
    const y = rowPos * rowHeight;
    if (slot.boundY !== y) {
      slot.el.style.transform = `translate3d(0,${y}px,0)`;
      slot.boundY = y;
    }

    const shouldBeActive = rowPos === activeCursor;
    if (slot.isActive !== shouldBeActive) {
      slot.el.classList.toggle('is-active', shouldBeActive);
      slot.el.setAttribute('aria-selected', shouldBeActive ? 'true' : 'false');
      slot.isActive = shouldBeActive;
    }

    slot.rowPos = rowPos;
    if (force || slot.boundIdx !== modId) {
      const m = rows[modId];
      slot.el.href = m.url;
      slot.sPath.textContent = m.path;
      slot.sLoc.textContent = m.locStr;
      slot.sDecls.textContent = m.declsStr;
      slot.sImp.textContent = m.impStr;
      slot.sStat.textContent = m.status;
      slot.sStat.className = `c-stat ${m.statClass}`;
      slot.sAge.textContent = m.ageStr;
      slot.sDesc.textContent = m.desc;
      slot.boundIdx = modId;
    }
  }
}

function scheduleRender() {
  if (scrollScheduled) return;
  scrollScheduled = true;
  requestAnimationFrame(() => {
    scrollScheduled = false;
    renderPool(false);
  });
}

function runSearch(resetScroll = true) {
  if (!wasmInstance) return;
  const raw = qInput.value.trim().toLowerCase();
  const { written } = encoder.encodeInto(raw, queryView);
  const t0 = performance.now();
  activeCount = wasmInstance.exports.search(written, areaFilter, flagMask, sortMode);
  const dtUs = (performance.now() - t0) * 1000;

  if (resetScroll) {
    viewportEl.scrollTop = 0;
    activeCursor = 0;
  } else if (activeCursor >= activeCount) {
    activeCursor = Math.max(0, activeCount - 1);
  }
  matchCountEl.textContent = `${activeCount}/${rows.length}`;
  el('stat-perf').textContent = dtUs === 0 ? '<100µs' : `${Math.round(dtUs)}µs`;
  renderPool(true);
}

function setCursor(nextPos, ensureVisible = true) {
  if (activeCount === 0) return;
  activeCursor = Math.max(0, Math.min(activeCount - 1, nextPos));
  if (ensureVisible) {
    const top = activeCursor * rowHeight;
    const bottom = top + rowHeight;
    const vpTop = viewportEl.scrollTop;
    const vpBottom = vpTop + viewportEl.clientHeight;
    if (top < vpTop) viewportEl.scrollTop = top;
    else if (bottom > vpBottom) viewportEl.scrollTop = bottom - viewportEl.clientHeight;
  }
  renderPool(false);
}

async function fetchFirstOk(urls) {
  for (const u of urls) {
    try {
      const r = await fetch(u);
      if (r.ok) return r;
    } catch (_) {}
  }
  throw new Error(`All fetch candidates failed: ${urls.join(', ')}`);
}

function populateHeader() {
  const s = meta.stats;
  el('head-sha').textContent = meta.head_sha.slice(0, 10);
  el('head-sha').title = `${meta.head_sha} — ${meta.head_msg || ''}`;
  el('toolchain').textContent = meta.toolchain.replace('leanprover/lean4:', 'lean ');
  el('mathlib-pin').textContent = `mathlib ${meta.mathlib_rev.slice(0, 7)}`;
  el('build-cmd').textContent = meta.build_cmd;

  el('stat-modules').textContent = fmtNum(s.project_modules);
  el('stat-pure').textContent = `${s.pure_pct}%`;
  el('stat-sorry').textContent = fmtNum(s.total_sorrys);
  el('stat-axioms').textContent = fmtNum(s.total_custom_axioms);
  el('stat-loc').textContent = fmtNum(s.total_loc);
  el('stat-decls').textContent = fmtNum(s.total_decls);
  el('stat-vendored').textContent = fmtNum(s.vendored_modules);

  // Area dropdown + watch quick-drilldown bar
  const optFrag = document.createDocumentFragment();
  const wFrag = document.createDocumentFragment();

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'warea active';
  allBtn.dataset.area = '-1';
  allBtn.textContent = `All (${s.total_modules})`;
  wFrag.appendChild(allBtn);

  for (const a of meta.areas) {
    const opt = document.createElement('option');
    opt.value = String(a.id);
    opt.textContent = `${a.name} (${a.count})`;
    optFrag.appendChild(opt);

    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'warea';
    b.dataset.area = String(a.id);
    b.textContent = `${a.name} ${a.count}`;
    wFrag.appendChild(b);
  }
  areaSelect.appendChild(optFrag);
  watchAreasEl.appendChild(wFrag);
}

// Phase 2 Live Thinking Trace & Build Feed (Cloudflare Durable Objects WebSocket + SQLite replay)
let liveWs = null;
let liveSeq = 0;
let liveReconnectTimer = null;
let liveReconnectAttempt = 0;
let livePendingEvents = [];
let liveFrameScheduled = false;
let liveEventsInSec = 0;
let liveRateTs = performance.now();
let livePinnedBottom = true;

liveFeedEl.addEventListener(
  'scroll',
  () => {
    livePinnedBottom = liveFeedEl.scrollHeight - liveFeedEl.scrollTop - liveFeedEl.clientHeight < 48;
  },
  { passive: true }
);

function formatClock(ts) {
  const d = new Date(ts);
  return d.toISOString().slice(11, 19);
}

function renderTraceEventNode(ev) {
  const wrap = document.createElement('div');
  wrap.className = `ev ev-${ev.kind || 'status'}`;

  const hdr = document.createElement('div');
  hdr.className = 'ev-meta';

  const tag = document.createElement('span');
  tag.className = 'ev-tag';
  tag.textContent = (ev.kind || 'status').toUpperCase();

  const ts = document.createElement('span');
  ts.textContent = `#${ev.seq} ${formatClock(ev.ts || Date.now())}`;

  hdr.append(tag, ts);

  if (ev.model) {
    const mdl = document.createElement('span');
    mdl.textContent = ev.model;
    hdr.append(mdl);
  }
  if (ev.module) {
    const mod = document.createElement('span');
    mod.className = 'ev-mod';
    mod.textContent = ev.module;
    mod.title = 'Filter index to this module';
    mod.addEventListener('click', () => {
      qInput.value = ev.module;
      runSearch(true);
    });
    hdr.append(mod);
  }

  const body = document.createElement('div');
  body.className = 'ev-body';
  body.textContent = ev.text || '';

  wrap.append(hdr, body);
  return wrap;
}

function updateLiveHeader(session) {
  if (!session) return;
  const streaming = Boolean(session.active);
  liveDotEl.className = streaming ? 'dot streaming' : 'dot online';
  paneDotEl.className = streaming ? 'dot streaming' : 'dot online';
  const viewers = session.viewers || 0;
  liveStatusEl.textContent = streaming
    ? `LIVE · ${viewers} ${viewers === 1 ? 'VIEWER' : 'VIEWERS'}`
    : `STANDBY · ${viewers} ${viewers === 1 ? 'VIEWER' : 'VIEWERS'}`;
  el('live-label').textContent = streaming ? 'LIVE ●' : 'LIVE';
}

function flushLiveFrame() {
  liveFrameScheduled = false;
  if (!livePendingEvents.length) return;
  const frag = document.createDocumentFragment();
  for (const ev of livePendingEvents) {
    if (ev.seq > liveSeq) liveSeq = ev.seq;
    frag.appendChild(renderTraceEventNode(ev));
  }
  livePendingEvents = [];
  liveFeedEl.appendChild(frag);
  while (liveFeedEl.childElementCount > 400) {
    liveFeedEl.firstElementChild.remove();
  }
  if (livePinnedBottom) {
    liveFeedEl.scrollTop = liveFeedEl.scrollHeight;
  }
  const now = performance.now();
  if (now - liveRateTs >= 1000) {
    liveRateEl.textContent = `${liveEventsInSec} ev/s · seq ${liveSeq}`;
    liveEventsInSec = 0;
    liveRateTs = now;
  }
}

function queueLiveEvents(events, reset = false) {
  if (reset) {
    liveFeedEl.replaceChildren();
    liveSeq = 0;
    livePendingEvents = [];
  }
  if (!events || !events.length) return;
  liveEventsInSec += events.length;
  for (const ev of events) livePendingEvents.push(ev);
  if (!liveFrameScheduled) {
    liveFrameScheduled = true;
    requestAnimationFrame(flushLiveFrame);
  }
}

function connectLiveWs(baseWsUrl) {
  if (liveWs && (liveWs.readyState === WebSocket.OPEN || liveWs.readyState === WebSocket.CONNECTING)) {
    return;
  }
  if (liveReconnectTimer) {
    clearTimeout(liveReconnectTimer);
    liveReconnectTimer = null;
  }
  const url = liveSeq > 0 ? `${baseWsUrl}?since_seq=${liveSeq}` : baseWsUrl;
  const ws = new WebSocket(url);
  liveWs = ws;

  let pingTimer = null;
  ws.addEventListener('open', () => {
    liveReconnectAttempt = 0;
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 25000);
  });

  ws.addEventListener('message', (ev) => {
    if (ev.data === 'pong') return;
    let msg;
    try {
      msg = JSON.parse(ev.data);
    } catch (_) {
      return;
    }
    if (msg.session) updateLiveHeader(msg.session);
    if (msg.type === 'reset') {
      queueLiveEvents(msg.events || [], true);
    } else if (msg.type === 'hello') {
      if (msg.events && msg.events.length) {
        queueLiveEvents(msg.events, false);
      } else if (!liveFeedEl.childElementCount) {
        queueLiveEvents(
          [
            {
              seq: 0,
              ts: Date.now(),
              kind: 'status',
              text: `Connected to LiveTraceRoom Durable Object (WebSocket Hibernation). Standing by for Antigravity thought traces & live lake build streams.`,
            },
          ],
          false
        );
      }
    } else if (msg.type === 'batch') {
      queueLiveEvents(msg.events || [], false);
    }
  });

  ws.addEventListener('close', () => {
    if (pingTimer) clearInterval(pingTimer);
    if (liveWs === ws) liveWs = null;
    if (!livePaneEl.hidden) {
      liveReconnectAttempt = Math.min(liveReconnectAttempt + 1, 6);
      const delay = Math.min(15000, 500 * 2 ** liveReconnectAttempt);
      liveStatusEl.textContent = 'RECONNECTING';
      liveReconnectTimer = setTimeout(() => connectLiveWs(baseWsUrl), delay);
    }
  });
}

async function checkLiveStatus(connectSocket = false) {
  try {
    const r = await fetch('/api/live/status');
    if (!r.ok) return;
    const st = await r.json();
    if (st.session) updateLiveHeader(st.session);
    if (connectSocket && st.ws_url) {
      connectLiveWs(st.ws_url);
    }
  } catch (_) {
    if (connectSocket) liveStatusEl.textContent = 'OFFLINE';
  }
}

function toggleLive(forceState) {
  const next = typeof forceState === 'boolean' ? forceState : livePaneEl.hidden;
  livePaneEl.hidden = !next;
  liveToggleBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
  if (next) {
    checkLiveStatus(true);
  } else if (liveWs) {
    liveWs.close(1000, 'drawer_closed');
    liveWs = null;
  }
}

function wireEvents() {
  viewportEl.addEventListener('scroll', scheduleRender, { passive: true });
  window.addEventListener('resize', () => {
    readRowHeight();
    lastSpacerCount = -1;
    renderPool(false);
  });

  qInput.addEventListener('input', () => runSearch(true));
  areaSelect.addEventListener('change', () => {
    areaFilter = parseInt(areaSelect.value, 10);
    for (const b of watchAreasEl.querySelectorAll('.warea')) {
      b.classList.toggle('active', parseInt(b.dataset.area, 10) === areaFilter);
    }
    runSearch(true);
  });
  sortSelect.addEventListener('change', () => {
    sortMode = parseInt(sortSelect.value, 10);
    runSearch(true);
  });

  watchAreasEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.warea');
    if (!btn) return;
    areaFilter = parseInt(btn.dataset.area, 10);
    areaSelect.value = String(areaFilter);
    for (const b of watchAreasEl.querySelectorAll('.warea')) b.classList.toggle('active', b === btn);
    runSearch(true);
  });

  document.querySelector('.flag-group').addEventListener('click', (e) => {
    const btn = e.target.closest('.fbtn');
    if (!btn) return;
    flagMask = parseInt(btn.dataset.flag, 10);
    for (const b of document.querySelectorAll('.fbtn')) b.classList.toggle('active', b === btn);
    runSearch(true);
  });

  document.querySelector('.tbl-hdr').addEventListener('click', (e) => {
    const th = e.target.closest('.th-sort');
    if (!th) return;
    sortMode = parseInt(th.dataset.sort, 10);
    sortSelect.value = String(sortMode);
    runSearch(true);
  });

  el('copy-build').addEventListener('click', async () => {
    const cmd = meta?.build_cmd || 'lake exe cache get && lake build';
    try {
      await navigator.clipboard.writeText(cmd);
      const code = el('build-cmd');
      code.textContent = 'COPIED ✓';
      setTimeout(() => (code.textContent = cmd), 1100);
    } catch (_) {}
  });

  liveToggleBtn.addEventListener('click', () => toggleLive());

  // Global keyboard + TV D-pad navigation
  window.addEventListener('keydown', (e) => {
    const inInput = document.activeElement === qInput;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      qInput.focus();
      qInput.select();
      return;
    }
    if (!inInput && e.key === '/') {
      e.preventDefault();
      qInput.focus();
      return;
    }
    if (e.key === 'Escape') {
      if (inInput && qInput.value) {
        qInput.value = '';
        runSearch(true);
      } else if (inInput) {
        viewportEl.focus();
      } else if (!livePaneEl.hidden) {
        toggleLive(false);
      }
      return;
    }
    if (!inInput && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      toggleLive();
      return;
    }
    if (e.key === 'ArrowDown' || (!inInput && e.key === 'j')) {
      e.preventDefault();
      setCursor(activeCursor + 1);
      return;
    }
    if (e.key === 'ArrowUp' || (!inInput && e.key === 'k')) {
      e.preventDefault();
      setCursor(activeCursor - 1);
      return;
    }
    if (e.key === 'PageDown') {
      e.preventDefault();
      setCursor(activeCursor + Math.max(1, Math.floor(viewportEl.clientHeight / rowHeight) - 2));
      return;
    }
    if (e.key === 'PageUp') {
      e.preventDefault();
      setCursor(activeCursor - Math.max(1, Math.floor(viewportEl.clientHeight / rowHeight) - 2));
      return;
    }
    if (e.key === 'Enter' && !inInput && activeCount > 0) {
      const m = rows[outU32[activeCursor]];
      if (m) window.open(m.url, '_blank', 'noopener');
    }
  });
}

async function boot() {
  const tBoot = performance.now();
  readRowHeight();
  initPool();
  wireEvents();

  const mem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const [wasmRes, binRes, metaRes] = await Promise.all([
    fetch('/physproof.wasm'),
    fetchFirstOk(['/api/index.bin', '/data/physproof.bin']),
    fetchFirstOk(['/api/head', '/data/meta.json']),
  ]);

  const [wasmBytes, binBuf, metaJson] = await Promise.all([
    wasmRes.arrayBuffer(),
    binRes.arrayBuffer(),
    metaRes.json(),
  ]);

  meta = metaJson;
  areas = meta.areas;

  const { instance } = await WebAssembly.instantiate(wasmBytes, { env: { memory: mem } });
  wasmInstance = instance;

  const u8 = new Uint8Array(mem.buffer);
  u8.set(new Uint8Array(binBuf), BIN_PTR);
  const modCount = wasmInstance.exports.init();

  queryView = new Uint8Array(mem.buffer, QUERY_PTR, 768);
  outU32 = new Uint32Array(mem.buffer, OUT_PTR, 2048);

  const dv = new DataView(mem.buffer);
  const recBase = BIN_PTR + dv.getUint32(BIN_PTR + 44, true);
  const strBase = BIN_PTR + dv.getUint32(BIN_PTR + 48, true);

  rows = new Array(modCount);
  for (let i = 0; i < modCount; i++) {
    const r = recBase + i * 24;
    const off = dv.getUint32(r, true);
    const plen = dv.getUint16(r + 4, true);
    const dlen = dv.getUint16(r + 6, true);
    const loc = dv.getUint32(r + 8, true);
    const decls = dv.getUint16(r + 12, true);
    const sorrys = dv.getUint8(r + 16);
    const axioms = dv.getUint8(r + 17);
    const impOut = dv.getUint8(r + 18);
    const impIn = dv.getUint8(r + 19);
    const flags = dv.getUint8(r + 20);
    const age = dv.getUint8(r + 21);

    const path = decoder.decode(u8.subarray(strBase + off, strBase + off + plen));
    const desc = dlen
      ? decoder.decode(u8.subarray(strBase + off + plen + 1, strBase + off + plen + 1 + dlen))
      : '';
    const vendored = (flags & 8) !== 0;
    const status = sorrys > 0 ? `SORRY:${sorrys}` : axioms > 0 ? `AXIOM:${axioms}` : vendored ? 'VENDOR' : 'PURE';
    const statClass = sorrys > 0 ? 'c-sorry' : axioms > 0 ? 'c-ax' : vendored ? '' : 'c-pure';
    const row = {
      path,
      desc,
      vendored,
      locStr: String(loc),
      declsStr: String(decls),
      impStr: `${impIn}/${impOut}`,
      status,
      statClass,
      ageStr: fmtAge(age),
      url: '',
    };
    row.url = githubUrlFor(row);
    rows[i] = row;
  }

  populateHeader();
  const tS0 = performance.now();
  runSearch(true);
  const firstSearchUs = +(Math.max(0.01, performance.now() - tS0) * 1000).toFixed(1);

  const bootMs = +(performance.now() - tBoot).toFixed(1);
  el('stat-perf').title = `Cold boot: ${bootMs} ms | Wasm: ${wasmBytes.byteLength} B`;

  if (location.hash === '#live' || location.pathname === '/live') {
    toggleLive(true);
  } else {
    checkLiveStatus(false);
  }

  startTelemetry({
    coldBootMs: bootMs,
    wasmBytes: wasmBytes.byteLength,
    wasmSearchUs: firstSearchUs,
  });
}

boot().catch((err) => {
  matchCountEl.textContent = 'LOAD ERR';
  console.error('physproof-live boot failed:', err);
});
