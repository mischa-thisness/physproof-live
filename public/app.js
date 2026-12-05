// PhysProof Live — Pure Single-URL Bare-Metal Rust no_std Wasm SIMD128 App
// One URL (`https://physproof.thisness.us/`): INDEX | LIVE | TELEMETRY with zero page reloads.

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
const hudEl = el('hud');
const controlsEl = el('index-controls');
const indexPaneEl = el('index-pane');
const graphViewEl = el('graph-view');
const riscvViewEl = el('riscv-view');
const livePaneEl = el('live-pane');
const kernelDrawerEl = el('kernel-drawer');
const telemetryViewEl = el('telemetry-view');

const tabIndexBtn = el('tab-index');
const tabGraphBtn = el('tab-graph');
const liveToggleBtn = el('live-toggle');
const tabTelBtn = el('tab-telemetry');
const tabRiscvBtn = el('tab-riscv');
const verifyToggleBtn = el('verify-toggle');
const liveCloseBtn = el('live-close');
const kernelCloseBtn = el('kernel-close');
const compactMq = window.matchMedia('(max-width: 767px)');
const isCompactViewport = () => compactMq.matches;
const kernelStatusEl = el('kernel-status');
const kernelListEl = el('kernel-list');
const kernelResultEl = el('kernel-result');
const graphCanvasEl = el('graph-canvas');
const graphOverlayEl = el('graph-overlay');
const graphStatusEl = el('graph-status');
const graphInspectorEl = el('graph-inspector');
const graphRelaxBtn = el('graph-relax');
const graphResetBtn = el('graph-reset');
const liveFeedEl = el('live-feed');
const liveFeedLeanOsEl = el('live-feed-lean-os');
const liveDotEl = el('live-dot');
const paneDotEl = el('pane-dot');
const paneDotMainEl = el('pane-dot-main');
const paneDotLeanOsEl = el('pane-dot-lean-os');
const telDotEl = el('tel-dot');
const riscvDotEl = el('riscv-dot');
const rvLiveToggleBtn = el('rv-live-toggle');
const rvLiveDotEl = el('rv-live-dot');
const rvLiveLabelEl = el('rv-live-label');
const liveModeGroupEl = el('live-mode-group');
const liveStreamsEl = el('live-streams');
const liveStatusEl = el('live-status-text');
const liveStatusMainEl = el('live-status-main');
const liveStatusLeanOsEl = el('live-status-lean-os');
const liveRateEl = el('live-rate');
const liveRateMainEl = el('live-rate-main');
const liveRateLeanOsEl = el('live-rate-lean-os');
const liveRigStripEl = el('live-rig-strip');
const rigBadgeEl = el('rig-badge');
const rigHostEl = el('rig-host');
const rigCuEl = el('rig-cu');
const rigMetricsEl = el('rig-metrics');
const liveRigSparkEl = el('live-rig-spark');
const leanOsRigStripEl = el('lean-os-rig-strip');
const loRigBadgeEl = el('lo-rig-badge');
const loRigHostEl = el('lo-rig-host');
const loRigCuEl = el('lo-rig-cu');
const loRigMetricsEl = el('lo-rig-metrics');
const loRigSparkEl = el('lo-rig-spark');

// Telemetry panel DOM refs
const sessionsBody = el('sessions-body');
const breakdownsEl = el('breakdowns');
const inspectorEl = el('inspector');
const inspSidEl = el('insp-sid');
const evStreamEl = el('ev-stream');
const evCountEl = el('ev-count');
const selfVpEl = el('self-vp');
const telWsStateEl = el('tel-ws-state');
const buildRunBadgeEl = el('build-run-badge');
const buildSpecGridEl = el('build-spec-grid');
const buildModulesBodyEl = el('build-modules-body');
const buildProfilerTopEl = el('build-profiler-top');
const buildSparkCpuEl = el('build-spark-cpu');
const buildSparkRamEl = el('build-spark-ram');
const buildSparkIoEl = el('build-spark-io');
const spCpuValEl = el('sp-cpu-val');
const spRamValEl = el('sp-ram-val');
const spIoValEl = el('sp-io-val');

let latestBuild = null;

let wasmInstance = null;
let queryView = null;
let outU32 = null;
let rows = [];
let meta = null;

let activeCount = 0;
let activeCursor = 0;
let areaFilter = -1;
let flagMask = 0;
let sortMode = 0;
let lastSpacerCount = -1;
let rowHeight = 28;
let scrollScheduled = false;
let currentMode = 'index'; // 'index' | 'graph' | 'telemetry' | 'riscv'
let graphController = null;
let graphLoading = false;
let riscvController = null;
let riscvLoading = false;
let kernelVerifier = null;
let proofMap = new Map();

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8');

function rootWsUrl(channel, room = '') {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return room
    ? `${proto}//${location.host}/?ch=${channel}&room=${encodeURIComponent(room)}`
    : `${proto}//${location.host}/?ch=${channel}`;
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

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

function fmtClock(ts) {
  return new Date(ts).toISOString().slice(11, 19);
}

function fmtAgo(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h`;
}

function githubUrlFor(row) {
  const sha = meta?.head_sha || 'main';
  const rel = row.vendored
    ? `vendor/lean-quantuminfo/${row.path.replace(/\./g, '/')}.lean`
    : `${row.path.replace(/\./g, '/')}.lean`;
  return `https://github.com/mischa-thisness/PhysProof/blob/${sha}/${rel}`;
}

// Fixed 52-node DOM row pool (contain: strict + translate3d -> 0 dropped 240Hz frames)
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
    a.addEventListener('mouseenter', () => {
      if (slot.rowPos >= 0) setCursor(slot.rowPos, false);
    });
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
  if (!wasmInstance) return 0;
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
  return dtUs;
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

function populateHeader(edgeInfo) {
  const s = meta.stats;
  el('head-sha').textContent = meta.head_sha.slice(0, 10);
  el('head-sha').title = `${meta.head_sha} — ${meta.head_msg || ''}`;
  el('toolchain').textContent = meta.toolchain.replace('leanprover/lean4:', 'lean ');
  el('mathlib-pin').textContent = `mathlib ${meta.mathlib_rev.slice(0, 7)}`;
  el('build-cmd').textContent = meta.build_cmd;
  if (edgeInfo?.colo) {
    el('edge-pill').textContent = `${edgeInfo.colo} · ${edgeInfo.httpProtocol}`;
  }

  el('stat-modules').textContent = fmtNum(s.project_modules);
  el('stat-pure').textContent = `${s.pure_pct}%`;
  el('stat-sorry').textContent = fmtNum(s.total_sorrys);
  el('stat-axioms').textContent = fmtNum(s.total_custom_axioms);
  el('stat-loc').textContent = fmtNum(s.total_loc);
  el('stat-decls').textContent = fmtNum(s.total_decls);
  el('stat-vendored').textContent = fmtNum(s.vendored_modules);
  if (qInput && s.total_modules) {
    qInput.placeholder = `Filter ${fmtNum(s.total_modules)} modules… (/ or Ctrl+F, multi-term AND)`;
  }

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

// ============================================================================
// CHANNEL 1: DUAL PARALLEL LIVE FEEDS
//   - PhysProof Lean Source: wss://physproof.thisness.us/?ch=live&room=main
//   - Lean OS // RV64GC:     wss://physproof.thisness.us/?ch=live&room=lean-os
// ============================================================================
let liveMode = 'parallel'; // 'parallel' | 'main' | 'lean-os'

function renderTraceEventNode(ev, room) {
  const wrap = document.createElement('div');
  wrap.className = `ev ev-${ev.kind || 'status'}`;

  const hdr = document.createElement('div');
  hdr.className = 'ev-meta';

  const tag = document.createElement('span');
  tag.className = 'ev-tag';
  tag.textContent = (ev.kind || 'status').toUpperCase();

  const ts = document.createElement('span');
  ts.textContent = `#${ev.seq} ${fmtClock(ev.ts || Date.now())}`;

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
    if (room === 'lean-os' || ev.module.startsWith('LeanOS.') || ev.module.startsWith('firmware/')) {
      mod.title = 'Open Lean OS RISC-V cockpit';
      mod.addEventListener('click', () => {
        switchView('riscv');
      });
    } else {
      mod.title = 'Jump to module (flies camera in Graph, filters in Index)';
      mod.addEventListener('click', () => {
        if (currentMode === 'graph' && graphController) {
          if (isCompactViewport() && !livePaneEl.hidden) toggleLive(false);
          graphController.flyToModule(ev.module, { select: true, targetZoom: 2.5 });
          return;
        }
        switchView('index');
        qInput.value = ev.module;
        runSearch(true);
      });
    }
    hdr.append(mod);
  }

  const body = document.createElement('div');
  body.className = 'ev-body';
  body.textContent = ev.text || '';

  wrap.append(hdr, body);
  return wrap;
}

function renderCompactRigStrip(build, els, defaultBadge) {
  if (!build || !els?.strip) return;
  const h = build.host || {};
  const sm = build.summary || {};
  const samples = Array.isArray(build.samples) ? build.samples : [];
  const last = samples.length ? samples[samples.length - 1] : null;
  const isRunning = build.status === 'running';

  els.strip.hidden = false;
  els.badge.textContent = isRunning ? `${defaultBadge} LIVE` : (build.status || 'DONE').toUpperCase();
  els.badge.className = isRunning ? 'badge badge-live' : 'badge';
  const hostBits = [
    h.runtime_tier || h.machine_type || (defaultBadge === 'COLAB' ? 'Google Colab' : 'Lean OS'),
    h.cpu_cores ? `${h.cpu_cores}c` : '',
    h.ram_total_gb ? `${h.ram_total_gb}GB` : '',
    h.gcp_zone || h.gcp_region || '',
    h.asn ? `${h.asn}` : '',
  ].filter(Boolean);
  els.host.textContent = hostBits.join(' · ') || build.target || defaultBadge;
  const cuRate = sm.cu_per_hr || h.cu_per_hr || 0;
  const cuUsed =
    sm.cu_consumed != null
      ? `${Number(sm.cu_consumed).toFixed(4)} CU`
      : cuRate
      ? `${cuRate} CU/hr`
      : '';
  const elap = sm.elapsed_s ? `${Number(sm.elapsed_s).toFixed(1)}s` : '';
  els.cu.textContent = [elap, cuUsed].filter(Boolean).join(' · ');

  if (last) {
    const diskIo = (last.disk_r_mbs || 0) + (last.disk_w_mbs || 0);
    const netIo = (last.net_rx_mbs || 0) + (last.net_tx_mbs || 0);
    els.metrics.textContent =
      `CPU ${last.cpu_pct.toFixed(0)}% · RAM ${last.ram_used_gb.toFixed(1)}/${last.ram_total_gb.toFixed(0)}GB · IO ${diskIo.toFixed(1)}MB/s · NET ${netIo.toFixed(1)}MB/s`;
  } else {
    els.metrics.textContent = sm.cache_status || build.target || 'awaiting samples…';
  }
  if (samples.length >= 2 && els.spark) {
    const ramPct = samples.map((x) => (x.ram_total_gb > 0 ? (100 * x.ram_used_gb) / x.ram_total_gb : 0));
    drawSparkline(
      els.spark,
      [
        { vals: samples.map((x) => x.cpu_pct), color: '#38bdf8' },
        { vals: ramPct, color: '#34d399' },
      ],
      100
    );
  }
}

function createLiveRoomChannel(room, opts) {
  const ch = {
    room,
    ws: null,
    seq: 0,
    reconnectTimer: null,
    reconnectAttempt: 0,
    pendingEvents: [],
    frameScheduled: false,
    eventsInSec: 0,
    rateTs: performance.now(),
    pinnedBottom: true,
    wantConnected: false,
    session: null,
    lastRate: 0,
    lastManifestSeq: 0,
  };

  opts.feedEl.addEventListener(
    'scroll',
    () => {
      ch.pinnedBottom =
        opts.feedEl.scrollHeight - opts.feedEl.scrollTop - opts.feedEl.clientHeight < 48;
    },
    { passive: true }
  );

  function updateColumnHeader(session) {
    if (!session) return;
    ch.session = session;
    const streaming = Boolean(session.active);
    opts.dotEl.className = streaming ? 'dot streaming' : 'dot online';
    const viewers = session.viewers || 0;
    opts.statusEl.textContent = streaming
      ? `LIVE · ${viewers}v`
      : `STANDBY · ${viewers}v`;
    syncCombinedLiveChrome();
  }

  function flushFrame() {
    ch.frameScheduled = false;
    if (!ch.pendingEvents.length) return;
    const frag = document.createDocumentFragment();
    for (const ev of ch.pendingEvents) {
      if (ev.seq > ch.seq) ch.seq = ev.seq;
      frag.appendChild(renderTraceEventNode(ev, room));
    }
    ch.pendingEvents = [];
    opts.feedEl.appendChild(frag);
    while (opts.feedEl.childElementCount > 400) opts.feedEl.firstElementChild.remove();
    if (ch.pinnedBottom) opts.feedEl.scrollTop = opts.feedEl.scrollHeight;
    const now = performance.now();
    if (now - ch.rateTs >= 1000) {
      ch.lastRate = ch.eventsInSec;
      opts.rateEl.textContent = `${ch.eventsInSec} ev/s · #${ch.seq}`;
      ch.eventsInSec = 0;
      ch.rateTs = now;
      syncCombinedRate();
    }
  }

  function queueEvents(events, reset = false) {
    if (reset) {
      opts.feedEl.replaceChildren();
      ch.seq = 0;
      ch.pendingEvents = [];
    }
    if (!events || !events.length) return;
    ch.eventsInSec += events.length;
    for (const ev of events) ch.pendingEvents.push(ev);
    if (!ch.frameScheduled) {
      ch.frameScheduled = true;
      requestAnimationFrame(flushFrame);
    }
  }

  function connect() {
    ch.wantConnected = true;
    if (ch.ws && (ch.ws.readyState === WebSocket.OPEN || ch.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (ch.reconnectTimer) {
      clearTimeout(ch.reconnectTimer);
      ch.reconnectTimer = null;
    }
    const base = rootWsUrl('live', room);
    const url = ch.seq > 0 ? `${base}&since_seq=${ch.seq}` : base;
    const ws = new WebSocket(url);
    ch.ws = ws;

    let pingTimer = null;
    ws.addEventListener('open', () => {
      ch.reconnectAttempt = 0;
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, 25000);
    });

    ws.addEventListener('message', (ev) => {
      if (ev.data === 'pong') return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.session) updateColumnHeader(msg.session);
      if (msg.build && opts.onBuild) opts.onBuild(msg.build);
      if (msg.type === 'reset') {
        queueEvents(msg.events || [], true);
        if (opts.onEvents) opts.onEvents(msg.events || [], 'reset');
      } else if (msg.type === 'hello') {
        if (msg.events?.length) {
          queueEvents(msg.events, false);
          if (opts.onEvents) opts.onEvents(msg.events, 'hello');
        } else if (!opts.feedEl.childElementCount) {
          queueEvents(
            [{ seq: 0, ts: Date.now(), kind: 'status', text: opts.emptyMsg }],
            false
          );
        }
      } else if (msg.type === 'batch') {
        queueEvents(msg.events || [], false);
        if (opts.onEvents && msg.events?.length) opts.onEvents(msg.events, 'batch');
      }
    });

    ws.addEventListener('close', () => {
      if (pingTimer) clearInterval(pingTimer);
      if (ch.ws === ws) ch.ws = null;
      if (ch.wantConnected) {
        ch.reconnectAttempt = Math.min(ch.reconnectAttempt + 1, 6);
        opts.statusEl.textContent = 'RECONNECTING';
        ch.reconnectTimer = setTimeout(connect, Math.min(15000, 500 * 2 ** ch.reconnectAttempt));
      }
    });
  }

  function disconnect(reason = 'closed') {
    ch.wantConnected = false;
    if (ch.reconnectTimer) {
      clearTimeout(ch.reconnectTimer);
      ch.reconnectTimer = null;
    }
    if (ch.ws) {
      ch.ws.close(1000, reason);
      ch.ws = null;
    }
  }

  return { ch, connect, disconnect, updateColumnHeader };
}

const mainRigEls = {
  strip: liveRigStripEl,
  badge: rigBadgeEl,
  host: rigHostEl,
  cu: rigCuEl,
  metrics: rigMetricsEl,
  spark: liveRigSparkEl,
};

const leanOsRigEls = {
  strip: leanOsRigStripEl,
  badge: loRigBadgeEl,
  host: loRigHostEl,
  cu: loRigCuEl,
  metrics: loRigMetricsEl,
  spark: loRigSparkEl,
};

const recentMainTraceEvents = [];

const mainLiveRoom = createLiveRoomChannel('main', {
  feedEl: liveFeedEl,
  dotEl: paneDotMainEl,
  statusEl: liveStatusMainEl,
  rateEl: liveRateMainEl,
  emptyMsg: 'Connected to PhysProof Lean Source room (wss://physproof.thisness.us/?ch=live&room=main).',
  onBuild: (b) => {
    renderBuildTelemetry(b);
    if (graphController?.ingestBuildSnapshot) graphController.ingestBuildSnapshot(b);
  },
  onEvents: (events, kind) => {
    if (kind === 'reset') recentMainTraceEvents.length = 0;
    if (Array.isArray(events)) {
      for (const e of events) {
        if (e && e.module) recentMainTraceEvents.push(e);
      }
      while (recentMainTraceEvents.length > 250) recentMainTraceEvents.shift();
    }
    if (graphController?.ingestTraceEvents) {
      graphController.ingestTraceEvents(events, kind, mainLiveRoom.ch.session);
    }
  },
});

const leanOsLiveRoom = createLiveRoomChannel('lean-os', {
  feedEl: liveFeedLeanOsEl,
  dotEl: paneDotLeanOsEl,
  statusEl: liveStatusLeanOsEl,
  rateEl: liveRateLeanOsEl,
  emptyMsg: 'Connected to Lean OS RV64GC room (wss://physproof.thisness.us/?ch=live&room=lean-os).',
  onBuild: (b) => renderCompactRigStrip(b, leanOsRigEls, 'LEAN-OS'),
  onEvents: (events, kind) => {
    if (kind !== 'batch' || !riscvController?.reloadManifest) return;
    for (const e of events) {
      if (e.seq > leanOsLiveRoom.ch.lastManifestSeq && typeof e.text === 'string' && e.text.includes('manifest_updated')) {
        leanOsLiveRoom.ch.lastManifestSeq = e.seq;
        riscvController.reloadManifest(e.seq);
      }
    }
  },
});

function syncCombinedRate() {
  const totalRate = mainLiveRoom.ch.lastRate + leanOsLiveRoom.ch.lastRate;
  liveRateEl.textContent = `${totalRate} ev/s · main #${mainLiveRoom.ch.seq} · lean-os #${leanOsLiveRoom.ch.seq}`;
}

function syncCombinedLiveChrome() {
  const mainOn = Boolean(mainLiveRoom.ch.session?.active);
  const loOn = Boolean(leanOsLiveRoom.ch.session?.active);
  const activeCnt = (mainOn ? 1 : 0) + (loOn ? 1 : 0);
  const anyOn = activeCnt > 0;

  liveDotEl.className = anyOn ? 'dot streaming' : 'dot online';
  paneDotEl.className = anyOn ? 'dot streaming' : 'dot online';
  el('live-label').textContent = activeCnt === 2 ? 'LIVE ● 2' : anyOn ? 'LIVE ●' : 'LIVE';

  if (activeCnt === 2) liveStatusEl.textContent = '2 FEEDS LIVE';
  else if (mainOn) liveStatusEl.textContent = 'PHYSPROOF LIVE';
  else if (loOn) liveStatusEl.textContent = 'LEAN OS LIVE';
  else liveStatusEl.textContent = 'STANDBY';

  if (riscvDotEl) riscvDotEl.className = loOn ? 'dot streaming' : 'dot online';
  if (rvLiveDotEl) rvLiveDotEl.className = loOn ? 'dot streaming' : anyOn ? 'dot online' : 'dot';
  if (rvLiveLabelEl) rvLiveLabelEl.textContent = loOn ? 'LEAN OS LIVE ●' : 'LIVE FEED';
  if (graphController?.updateStreamSession && mainLiveRoom.ch.session) {
    graphController.updateStreamSession(mainLiveRoom.ch.session);
  }
}

function updateLiveHeader(mainSession, leanOsSession) {
  if (mainSession) mainLiveRoom.updateColumnHeader(mainSession);
  if (leanOsSession) leanOsLiveRoom.updateColumnHeader(leanOsSession);
  syncCombinedLiveChrome();
}

function syncLiveConnections() {
  const drawerOpen = !livePaneEl.hidden;
  const wantMain = currentMode === 'graph' || (drawerOpen && (liveMode === 'parallel' || liveMode === 'main'));
  const wantLeanOs =
    currentMode === 'riscv' || (drawerOpen && (liveMode === 'parallel' || liveMode === 'lean-os'));

  if (wantMain) mainLiveRoom.connect();
  else mainLiveRoom.disconnect('paused');

  if (wantLeanOs) leanOsLiveRoom.connect();
  else leanOsLiveRoom.disconnect('paused');
}

function setLiveMode(mode) {
  if (!['parallel', 'main', 'lean-os'].includes(mode)) return;
  liveMode = mode;
  liveStreamsEl.dataset.mode = mode;
  livePaneEl.classList.toggle('is-parallel', mode === 'parallel');
  if (liveModeGroupEl) {
    for (const b of liveModeGroupEl.querySelectorAll('.fbtn')) {
      b.classList.toggle('active', b.dataset.liveMode === mode);
    }
  }
  syncLiveConnections();
}

function drawSparkline(canvas, seriesList, maxVal) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#020305';
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal guide lines
  ctx.strokeStyle = '#12161e';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, Math.round(h * 0.5) + 0.5);
  ctx.lineTo(w, Math.round(h * 0.5) + 0.5);
  ctx.stroke();

  let top = maxVal || 1;
  if (!maxVal) {
    for (const s of seriesList) {
      for (const v of s.vals) if (v > top) top = v;
    }
    top = Math.max(top * 1.15, 1);
  }

  for (const s of seriesList) {
    const vals = s.vals;
    if (!vals || vals.length < 2) continue;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const step = w / Math.max(1, vals.length - 1);
    for (let i = 0; i < vals.length; i++) {
      const x = i * step;
      const clamped = Math.max(0, Math.min(top, vals[i]));
      const y = h - 3 - (clamped / top) * (h - 6);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function renderBuildTelemetry(build) {
  if (!build) return;
  latestBuild = build;
  const h = build.host || {};
  const sm = build.summary || {};
  const samples = Array.isArray(build.samples) ? build.samples : [];
  const last = samples.length ? samples[samples.length - 1] : null;
  const isRunning = build.status === 'running';

  // 1. Live drawer compact rig strip (PhysProof main room)
  renderCompactRigStrip(build, mainRigEls, 'COLAB');

  // 2. Full TELEMETRY tab panel
  if (buildRunBadgeEl) {
    const badgeParts = [
      build.run_id,
      (build.status || 'done').toUpperCase(),
      sm.elapsed_s ? `${Number(sm.elapsed_s).toFixed(1)}s` : '',
      sm.cu_consumed != null ? `${Number(sm.cu_consumed).toFixed(4)} CU ($${Number(sm.usd_consumed || 0).toFixed(4)})` : '',
    ].filter(Boolean);
    buildRunBadgeEl.textContent = badgeParts.join(' · ');
  }

  if (samples.length) {
    const peakCpu = Math.max(...samples.map((x) => x.cpu_pct));
    const peakRam = Math.max(...samples.map((x) => x.ram_used_gb));
    const ramCap = last.ram_total_gb || h.ram_total_gb || 51;
    const peakIo = Math.max(...samples.map((x) => (x.disk_r_mbs || 0) + (x.disk_w_mbs || 0) + (x.net_rx_mbs || 0) + (x.net_tx_mbs || 0)));
    spCpuValEl.textContent = `now ${last.cpu_pct.toFixed(1)}% · peak ${peakCpu.toFixed(0)}% · load ${last.load1.toFixed(2)}`;
    spRamValEl.textContent = `now ${last.ram_used_gb.toFixed(2)}/${ramCap.toFixed(1)} GB · peak ${peakRam.toFixed(2)} GB`;
    spIoValEl.textContent = `disk ${(last.disk_r_mbs + last.disk_w_mbs).toFixed(1)} · net ${(last.net_rx_mbs + last.net_tx_mbs).toFixed(1)} · peak ${peakIo.toFixed(1)} MB/s`;

    drawSparkline(buildSparkCpuEl, [{ vals: samples.map((x) => x.cpu_pct), color: '#38bdf8' }], 100);
    drawSparkline(buildSparkRamEl, [{ vals: samples.map((x) => x.ram_used_gb), color: '#34d399' }], ramCap);
    drawSparkline(
      buildSparkIoEl,
      [
        { vals: samples.map((x) => (x.disk_r_mbs || 0) + (x.disk_w_mbs || 0)), color: '#fbbf24' },
        { vals: samples.map((x) => (x.net_rx_mbs || 0) + (x.net_tx_mbs || 0)), color: '#38bdf8' },
      ],
      0
    );
  }

  if (buildSpecGridEl) {
    const specs = [
      ['GOOGLE COLAB TIER / MACHINE', `${h.provider || 'Google Colab'} · ${h.runtime_tier || 'CPU High-RAM'} · ${h.machine_type || '—'}`],
      ['CPU MODEL / ARCH / CORES', `${h.cpu_model || '—'} (${h.cpu_arch || 'x86_64'}, ${h.cpu_cores || '—'}vCPU @ ${h.cpu_mhz || '—'} MHz · ${h.cpu_cache || '—'})`],
      ['RAM / SWAP / ACCELERATOR', `${h.ram_total_gb || '—'} GB RAM (${h.ram_avail_gb || '—'} GB avail) · Swap ${h.swap_total_gb ?? 0} GB · ${h.accelerator || 'None (CPU High-RAM)'}`],
      ['DISK / FS / THROUGHPUT', `${h.disk_fs || '—'} · ${h.disk_free_gb || '—'}/${h.disk_total_gb || '—'} GB free · R ${h.disk_read_mbs || '—'} / W ${h.disk_write_mbs || '—'} MB/s`],
      ['OS / KERNEL / LEAN 4', `${h.distro || 'Ubuntu'} · ${h.kernel || '—'} · ${h.lean_version || 'lean4'}`],
      ['GCP ZONE / ASN / EGRESS', `${h.gcp_zone || h.gcp_region || '—'} (${h.country || '—'}) · ${h.asn || '—'} ${h.as_org || ''} · CF ${h.edge_colo || '—'} · ${h.egress_rtt_ms ?? '—'}ms / ${h.egress_mbps ?? '—'} Mbps`],
      ['LAKE CACHE & CU BURN', `${sm.cache_status || '—'} (${sm.cache_elapsed_s ?? '—'}s · ${sm.cache_mbps ?? '—'} MB/s) · ${sm.cu_per_hr || h.cu_per_hr || 0.26} CU/hr · ${samples.length}×500ms samples`],
      ['BUILD TARGET / HEAD', `${build.target || '—'} · sha ${(sm.head_sha || meta?.head_sha || '').slice(0, 10)} · exit ${sm.exit_code ?? (isRunning ? '…' : 0)}`],
    ];
    const frag = document.createDocumentFragment();
    for (const [k, v] of specs) {
      const cell = document.createElement('div');
      cell.className = 'build-spec-cell';
      const ek = document.createElement('span');
      ek.className = 'sk';
      ek.textContent = k;
      const ev = document.createElement('span');
      ev.className = 'sv';
      ev.textContent = v;
      cell.append(ek, ev);
      frag.appendChild(cell);
    }
    buildSpecGridEl.replaceChildren(frag);
  }

  if (buildModulesBodyEl) {
    const mods = Array.isArray(build.modules) ? build.modules : [];
    const mFrag = document.createDocumentFragment();
    if (!mods.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = 'No profiled module telemetry recorded yet.';
      tr.appendChild(td);
      mFrag.appendChild(tr);
    } else {
      for (const m of mods) {
        const tr = document.createElement('tr');
        const tdMod = document.createElement('td');
        tdMod.textContent = m.module;
        tdMod.title = m.module;
        const tdPh = document.createElement('td');
        tdPh.textContent = (m.phase || 'compile').toUpperCase();
        const tdWall = document.createElement('td');
        tdWall.className = 'num';
        tdWall.textContent = m.elapsed_ms ? `${(m.elapsed_ms / 1000).toFixed(2)}s` : '—';
        const tdElab = document.createElement('td');
        tdElab.className = 'num';
        tdElab.textContent = m.elab_ms ? `${m.elab_ms.toFixed(0)}ms` : '—';
        const tdKern = document.createElement('td');
        tdKern.className = 'num c-pure';
        tdKern.textContent = m.kernel_ms ? `${m.kernel_ms.toFixed(0)}ms` : '—';
        const tdHb = document.createElement('td');
        tdHb.className = 'num';
        tdHb.textContent = m.heartbeats ? fmtNum(m.heartbeats) : '—';
        const tdAx = document.createElement('td');
        const axList = Array.isArray(m.axioms) ? m.axioms : [];
        const std = new Set(['propext', 'Classical.choice', 'Quot.sound']);
        const hasCustom = axList.some((a) => !std.has(a));
        tdAx.className = axList.length ? (hasCustom ? 'ax-custom' : 'ax-ok') : '';
        tdAx.textContent = axList.length ? axList.join(', ') : 'standard/none';
        tdAx.title = tdAx.textContent;
        const tdSt = document.createElement('td');
        tdSt.className = m.status === 'ok' ? 'c-pure' : m.status === 'failed' ? 'c-ax' : 'c-live';
        tdSt.textContent = (m.status || 'ok').toUpperCase();
        tr.append(tdMod, tdPh, tdWall, tdElab, tdKern, tdHb, tdAx, tdSt);
        mFrag.appendChild(tr);
      }
    }
    buildModulesBodyEl.replaceChildren(mFrag);
  }

  if (buildProfilerTopEl) {
    const top = Array.isArray(sm.profiler_top) ? sm.profiler_top : [];
    const pFrag = document.createDocumentFragment();
    if (top.length) {
      const lbl = document.createElement('span');
      lbl.textContent = 'LEAN PROFILER HOTSPOTS:';
      pFrag.appendChild(lbl);
      for (const item of top.slice(0, 10)) {
        const chip = document.createElement('span');
        chip.className = 'prof-chip';
        const st = document.createElement('strong');
        st.textContent = `${Number(item.ms).toFixed(1)}ms `;
        chip.append(st, document.createTextNode(item.item));
        pFrag.appendChild(chip);
      }
    }
    buildProfilerTopEl.replaceChildren(pFrag);
  }
}

function syncNavState() {
  const compact = isCompactViewport();
  const liveOpen = !livePaneEl.hidden;
  const kernelOpen = !kernelDrawerEl.hidden;
  const isIndexMode = currentMode === 'index';
  const mobileOverlayOpen = compact && (liveOpen || kernelOpen);

  // On compact viewports, hide index HUD/search chrome while LIVE or VERIFY overlays fill workspace
  const showIndexChrome = isIndexMode && !mobileOverlayOpen;
  hudEl.hidden = !showIndexChrome;
  controlsEl.hidden = !showIndexChrome;
  watchAreasEl.style.display = showIndexChrome ? '' : 'none';

  const showBaseTabs = !mobileOverlayOpen;
  const isIndex = showBaseTabs && isIndexMode;
  const isGraph = showBaseTabs && currentMode === 'graph';
  const isTel = showBaseTabs && currentMode === 'telemetry';
  const isRiscv = showBaseTabs && currentMode === 'riscv';

  tabIndexBtn.classList.toggle('active', isIndex);
  tabIndexBtn.setAttribute('aria-selected', isIndex ? 'true' : 'false');
  tabGraphBtn.classList.toggle('active', isGraph);
  tabGraphBtn.setAttribute('aria-selected', isGraph ? 'true' : 'false');
  tabTelBtn.classList.toggle('active', isTel);
  tabTelBtn.setAttribute('aria-selected', isTel ? 'true' : 'false');
  tabRiscvBtn.classList.toggle('active', isRiscv);
  tabRiscvBtn.setAttribute('aria-selected', isRiscv ? 'true' : 'false');

  liveToggleBtn.classList.toggle('active', liveOpen);
  liveToggleBtn.setAttribute('aria-pressed', liveOpen ? 'true' : 'false');
  liveToggleBtn.setAttribute('aria-selected', liveOpen ? 'true' : 'false');
  if (rvLiveToggleBtn) rvLiveToggleBtn.classList.toggle('active', liveOpen);

  verifyToggleBtn.setAttribute('aria-pressed', kernelOpen ? 'true' : 'false');
}

function toggleLive(forceState, forceMode = null) {
  const next = typeof forceState === 'boolean' ? forceState : livePaneEl.hidden;
  if (next && currentMode === 'telemetry') switchView('index');
  if (next && !kernelDrawerEl.hidden) ensureKernelDrawer(false);
  livePaneEl.hidden = !next;
  if (next) {
    if (forceMode) setLiveMode(forceMode);
    else syncLiveConnections();
    if (currentMode === 'index' && location.hash !== '#live') history.replaceState(null, '', '#live');
  } else {
    syncLiveConnections();
    if (location.hash === '#live' || location.hash === '#live-lean-os' || location.hash === '#live-physproof') {
      history.replaceState(null, '', '/');
    }
  }
  syncNavState();
}

// ============================================================================
// CHANNEL 2: LIVE CLOUDFLARE & BROWSER TELEMETRY (wss://physproof.thisness.us/?ch=telemetry)
// ============================================================================
let telWs = null;
let telReconnectTimer = null;
let sessionsMap = new Map();
let telEvents = [];
let selectedSid = null;
let totalTelEvents = 0;

function updateSelfVp() {
  const dpr = +(window.devicePixelRatio || 1).toFixed(2);
  selfVpEl.textContent = `this window: ${window.innerWidth}×${window.innerHeight} @${dpr}x (${Math.round(window.innerWidth * dpr)}×${Math.round(window.innerHeight * dpr)}px)`;
}

function renderTelemetryTables() {
  const arr = [...sessionsMap.values()].sort((a, b) => b.last_seen - a.last_seen);
  const active = arr.filter((s) => s.live).length;
  const total = arr.length || 1;
  const med = (vals) => {
    const c = vals.filter((v) => v > 0).sort((a, b) => a - b);
    return c.length ? c[Math.floor(c.length / 2)] : 0;
  };

  el('t-active').textContent = String(active);
  el('t-sessions').textContent = String(arr.length);
  el('t-events').textContent = String(totalTelEvents);
  const mTtfb = med(arr.map((s) => s.ttfb_ms));
  const mBoot = med(arr.map((s) => s.cold_boot_ms));
  el('t-ttfb').textContent = mTtfb ? `${mTtfb.toFixed(1)}ms` : '—';
  el('t-boot').textContent = mBoot ? `${mBoot.toFixed(1)}ms` : '—';
  el('t-h3').textContent = `${Math.round((100 * arr.filter((s) => s.http_proto === 'HTTP/3').length) / total)}%`;
  el('t-webgpu').textContent = `${Math.round((100 * arr.filter((s) => s.webgpu).length) / total)}%`;
  el('t-hz').textContent = `${Math.round((100 * arr.filter((s) => s.hz >= 100).length) / total)}%`;

  const frag = document.createDocumentFragment();
  for (const s of arr) {
    const tr = document.createElement('tr');
    if (s.sid === selectedSid) tr.className = 'selected';
    tr.addEventListener('click', () => {
      selectedSid = s.sid;
      renderTelemetryTables();
      renderInspector(s);
    });

    const tdState = document.createElement('td');
    const stSpan = document.createElement('span');
    stSpan.className = s.live ? 'badge badge-live' : 'badge';
    stSpan.textContent = s.live ? `LIVE · ${fmtAgo(s.last_seen)}` : `IDLE · ${fmtAgo(s.last_seen)}`;
    tdState.appendChild(stSpan);

    const tdVp = document.createElement('td');
    tdVp.className = s.live ? 'vp-flash' : '';
    tdVp.textContent = `${s.vw}×${s.vh} @${s.dpr}x`;
    tdVp.title = `Physical: ${Math.round(s.vw * s.dpr)}×${Math.round(s.vh * s.dpr)}px | Resizes: ${s.resize_count}`;

    const tdHz = document.createElement('td');
    tdHz.className = s.hz >= 100 ? 'c-pure' : '';
    tdHz.textContent = s.hz ? `${s.hz}Hz` : '—';

    const tdForm = document.createElement('td');
    tdForm.textContent = (s.form_factor || 'unknown').toUpperCase();

    const tdBrowser = document.createElement('td');
    tdBrowser.textContent = s.browser || 'Unknown';

    const tdOs = document.createElement('td');
    tdOs.textContent = `${s.os} (${s.cpu_arch})`;

    const tdGpu = document.createElement('td');
    const gpuTag = s.webgpu ? (s.subgroups ? 'WGPU+SG' : 'WGPU') : 'NO-WGPU';
    tdGpu.textContent = `[${gpuTag}] ${s.gpu_summary}`;
    tdGpu.title = s.gpu_summary;

    const tdEdge = document.createElement('td');
    tdEdge.textContent = `${s.colo} · ${s.country} · ${s.http_proto}`;

    const tdPerf = document.createElement('td');
    tdPerf.className = 'num';
    tdPerf.textContent = `${s.cold_boot_ms ? s.cold_boot_ms.toFixed(1) + 'ms' : '—'} / ${s.ttfb_ms ? s.ttfb_ms.toFixed(0) + 'ms' : '—'}`;

    tr.append(tdState, tdVp, tdHz, tdForm, tdBrowser, tdOs, tdGpu, tdEdge, tdPerf);
    frag.appendChild(tr);
  }
  sessionsBody.replaceChildren(frag);

  if (!selectedSid && arr.length > 0) {
    selectedSid = arr[0].sid;
    renderInspector(arr[0]);
  } else if (selectedSid && sessionsMap.has(selectedSid)) {
    renderInspector(sessionsMap.get(selectedSid));
  }

  const tally = (fn) => {
    const m = new Map();
    for (const x of arr) {
      const k = fn(x) || 'unknown';
      m.set(k, (m.get(k) || 0) + 1);
    }
    return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  };
  const cards = [
    ['BROWSERS', tally((x) => x.browser)],
    ['OS & ARCH', tally((x) => `${x.os} (${x.cpu_arch})`)],
    ['FORM FACTORS', tally((x) => x.form_factor)],
    ['REFRESH RATES', tally((x) => (x.hz >= 200 ? '240Hz+' : x.hz >= 100 ? '120-165Hz' : x.hz > 0 ? '60Hz' : 'unmeasured'))],
    ['GPUs', tally((x) => x.gpu_summary)],
    ['CLOUDFLARE PoPs', tally((x) => `${x.colo} · ${x.country}`)],
    ['PROTOCOLS', tally((x) => x.http_proto)],
  ];
  const cFrag = document.createDocumentFragment();
  for (const [title, items] of cards) {
    const div = document.createElement('div');
    div.className = 'tel-card';
    const h3 = document.createElement('h3');
    h3.textContent = title;
    div.appendChild(h3);
    for (const [lbl, cnt] of items) {
      const row = document.createElement('div');
      row.className = 'tel-bar-row';
      const l = document.createElement('span');
      l.className = 'tel-bar-lbl';
      l.textContent = lbl;
      l.title = lbl;
      const c = document.createElement('span');
      c.className = 'tel-bar-cnt';
      c.textContent = String(cnt);
      row.append(l, c);
      div.appendChild(row);
    }
    cFrag.appendChild(div);
  }
  breakdownsEl.replaceChildren(cFrag);
}

function renderInspector(session) {
  if (!session) return;
  inspSidEl.textContent = `sid:${session.sid} (${session.event_count} ev)`;
  const c = session.detail?.client || {};
  const e = session.detail?.edge || {};

  const groups = [
    [
      'LIVE VIEWPORT & DISPLAY',
      [
        ['CSS Viewport', `${c.vw || session.vw} × ${c.vh || session.vh} px (resizes: ${session.resize_count})`],
        ['Physical Pixels', `${c.physW || Math.round(session.vw * session.dpr)} × ${c.physH || Math.round(session.vh * session.dpr)} px (DPR ${c.dpr || session.dpr})`],
        ['Outer Window', `${c.outerW || '—'} × ${c.outerH || '—'}`],
        ['Screen / Avail', `${c.screenW || '—'}×${c.screenH || '—'} / ${c.availW || '—'}×${c.availH || '—'}`],
        ['Visual Viewport', `${c.visualVw || '—'}×${c.visualVh || '—'} (zoom ${c.pinchScale || 1}x)`],
        ['Refresh Rate', c.hz ? `${c.hz} Hz` : 'measuring…'],
        ['Form Factor', `${c.formFactor || session.form_factor} · ${c.orientation || '—'}`],
        ['Color / HDR', `${c.colorDepth || '—'}-bit · gamut=${c.colorGamut || '—'} · HDR=${c.hdr ? 'yes' : 'no'}`],
        ['Input / Prefs', `pointer=${c.pointer || '—'} · hover=${c.hover || '—'} · touchPts=${c.maxTouchPoints ?? '—'} · scheme=${c.colorScheme || '—'}`],
      ],
    ],
    [
      'BROWSER, ENGINE & OS',
      [
        ['Browser', `${c.browser || session.browser} ${c.browserVersion || ''} (${c.engine || '—'})`],
        ['OS & Platform', `${c.os || '—'} ${c.osVersion || ''} · arch=${c.cpuArch || '—'}-${c.bitness || ''}`],
        ['Device Model', c.deviceModel || (c.mobile ? 'Mobile' : 'Desktop')],
        ['Locale / TZ', `${c.lang || '—'} · ${c.tz || '—'}`],
        ['User-Agent', c.ua || '—'],
      ],
    ],
    [
      'HARDWARE, GPU & WASM',
      [
        ['CPU / RAM', `${c.cores || '—'} logical cores · ${c.ramGB ? c.ramGB + ' GB bucket' : '—'}`],
        ['WebGPU', c.webgpu ? `YES · ${c.gpuVendor}/${c.gpuArch} · subgroups=${c.gpuSubgroups} · f16=${c.gpuF16} · maxBuf=${c.gpuMaxBufMB}MB (${c.gpuInitMs}ms)` : 'NO'],
        ['WebGL2 GPU', c.glRenderer || '—'],
        ['WebGL2 MaxTex', c.glMaxTex ? `${c.glMaxTex}px (${c.glVendor})` : '—'],
        ['Web Platform', `WasmSIMD=${c.wasmSimd} · SAB=${c.sharedArrayBuffer} · Offscreen=${c.offscreenCanvas} · WebTransport=${c.webTransport} · Storage=${c.storageQuotaGB || '—'}GB`],
      ],
    ],
    [
      'CLOUDFLARE EDGE (request.cf + Client Hints)',
      [
        ['PoP / Location', `${e.colo || '—'} · ${[e.city, e.region, e.country].filter(Boolean).join(', ')} (${e.continent || '—'})`],
        ['ASN / ISP', e.asn ? `AS${e.asn} · ${e.asOrg || ''}` : '—'],
        ['Protocol / TLS', `${e.httpProtocol || '—'} · ${e.tlsVersion || '—'} · ${e.tlsCipher || '—'}`],
        ['Edge TCP RTT', e.clientTcpRtt ? `${e.clientTcpRtt} ms` : '—'],
        ['Accept-Encoding', e.acceptEncoding || '—'],
        ['Sec-CH-UA', e.chUa || '—'],
        ['Sec-CH-Platform', `${e.chPlatform || '—'} ${e.chPlatformVersion || ''} (${e.chArch || '—'}-${e.chBitness || ''})`],
      ],
    ],
    [
      'NETWORK, CORE WEB VITALS & APP PERF',
      [
        ['Nav / Net', `proto=${c.navProto || '—'} · net=${c.netType || '—'} · rtt=${c.netRttMs ?? '—'}ms · dl=${c.netDownlinkMbps ?? '—'}Mbps`],
        ['TTFB / DNS / TLS', `${c.ttfbMs ?? '—'}ms / ${c.dnsMs ?? '—'}ms / ${c.tlsMs ?? '—'}ms`],
        ['Cold Boot / Wasm', `${c.coldBootMs ?? '—'}ms · Wasm=${c.wasmBytes || '—'} B · Search=${c.wasmSearchUs ?? '—'}µs`],
        ['CWV (FCP/LCP/CLS)', `FCP=${c.fcpMs ?? '—'}ms · LCP=${c.lcpMs ?? '—'}ms · CLS=${c.cls ?? '—'} · INP=${c.inpMs ?? '—'}ms`],
        ['240Hz LoAF / Heap', `LoAFs=${c.loafCount ?? 0} · JS Heap=${c.heapMB ?? '—'} MB · Fonts=${(c.fontsLoaded || []).join(', ') || 'system'}`],
      ],
    ],
  ];

  const frag = document.createDocumentFragment();
  for (const [title, kvs] of groups) {
    const sec = document.createElement('div');
    sec.className = 'insp-group';
    const h4 = document.createElement('h4');
    h4.textContent = title;
    sec.appendChild(h4);
    for (const [k, v] of kvs) {
      const row = document.createElement('div');
      row.className = 'insp-kv';
      const ek = document.createElement('span');
      ek.className = 'insp-k';
      ek.textContent = k;
      const ev = document.createElement('span');
      ev.className = 'insp-v';
      ev.textContent = String(v);
      row.append(ek, ev);
      sec.appendChild(row);
    }
    frag.appendChild(sec);
  }
  inspectorEl.replaceChildren(frag);
}

function renderTelEvents() {
  evCountEl.textContent = String(totalTelEvents);
  const frag = document.createDocumentFragment();
  for (const ev of telEvents.slice(0, 80)) {
    const row = document.createElement('div');
    row.className = 'tel-ev-row';
    const t = document.createElement('span');
    t.className = 'tel-ev-t';
    t.textContent = fmtClock(ev.ts);
    const k = document.createElement('span');
    k.className = `tel-ev-k tel-ev-k-${ev.kind}`;
    k.textContent = ev.kind.toUpperCase();
    const s = document.createElement('span');
    s.className = 'tel-ev-s';
    s.textContent = `[${ev.colo}] ${ev.summary}`;
    s.title = s.textContent;
    row.append(t, k, s);
    frag.appendChild(row);
  }
  evStreamEl.replaceChildren(frag);
}

function connectTelemetryWs() {
  if (telWs && (telWs.readyState === WebSocket.OPEN || telWs.readyState === WebSocket.CONNECTING)) {
    return;
  }
  if (telReconnectTimer) {
    clearTimeout(telReconnectTimer);
    telReconnectTimer = null;
  }
  const ws = new WebSocket(rootWsUrl('telemetry'));
  telWs = ws;
  let pingTimer = null;

  ws.addEventListener('open', () => {
    telDotEl.className = 'dot streaming';
    telWsStateEl.textContent = 'LIVE WS';
    pingTimer = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) ws.send('ping');
    }, 25000);
  });

  ws.addEventListener('message', (ev) => {
    if (ev.data === 'pong') return;
    let msg;
    try { msg = JSON.parse(ev.data); } catch (_) { return; }
    if (msg.type === 'snapshot') {
      sessionsMap = new Map((msg.sessions || []).map((s) => [s.sid, s]));
      telEvents = msg.events || [];
      totalTelEvents = msg.totals?.total_events || telEvents.length;
      if (msg.build) renderBuildTelemetry(msg.build);
      renderTelemetryTables();
      renderTelEvents();
    } else if (msg.type === 'build') {
      if (msg.build) renderBuildTelemetry(msg.build);
    } else if (msg.type === 'update') {
      if (msg.session) sessionsMap.set(msg.session.sid, msg.session);
      if (msg.event) {
        telEvents.unshift(msg.event);
        if (telEvents.length > 100) telEvents.pop();
        totalTelEvents = Math.max(totalTelEvents + 1, msg.event.seq || 0);
      }
      renderTelemetryTables();
      renderTelEvents();
    }
  });

  ws.addEventListener('close', () => {
    if (pingTimer) clearInterval(pingTimer);
    if (telWs === ws) telWs = null;
    telDotEl.className = 'dot';
    if (currentMode === 'telemetry') {
      telWsStateEl.textContent = 'RECONNECTING';
      telReconnectTimer = setTimeout(connectTelemetryWs, 2000);
    } else {
      telWsStateEl.textContent = 'IDLE';
    }
  });
}

async function ensureKernelDrawer(openState, autoProof = null) {
  const next = typeof openState === 'boolean' ? openState : kernelDrawerEl.hidden;
  kernelDrawerEl.hidden = !next;
  if (next && !livePaneEl.hidden) toggleLive(false);
  syncNavState();
  if (!next) return;
  if (!kernelVerifier) {
    const mod = await import('/kernel_ui.js');
    kernelVerifier = mod.createKernelVerifier({
      listEl: kernelListEl,
      resultEl: kernelResultEl,
      statusEl: kernelStatusEl,
    });
  }
  const mf = await kernelVerifier.loadManifest();
  proofMap = new Map((mf.proofs || []).map((p) => [p.module, p]));
  if (autoProof) {
    const target = typeof autoProof === 'string'
      ? (mf.proofs || []).find((p) => p.key === autoProof || p.decl === autoProof)
      : autoProof;
    if (target) kernelVerifier.verifyProof(target);
  }
}

async function ensureGraphMounted() {
  if (graphController || graphLoading) return;
  graphLoading = true;
  try {
    try {
      const pr = await fetch('/proofs.json');
      if (pr.ok) {
        const mf = await pr.json();
        proofMap = new Map((mf.proofs || []).map((p) => [p.module, p]));
      }
    } catch (_) {}
    const { mountGraphBlueprinter } = await import('/graph.js');
    graphController = await mountGraphBlueprinter({
      canvas: graphCanvasEl,
      overlayCanvas: graphOverlayEl,
      statusEl: graphStatusEl,
      inspectorEl: graphInspectorEl,
      rows,
      meta,
      proofMap,
      onVerifyModule: (proof) => ensureKernelDrawer(true, proof),
      onOpenInIndex: (modPath) => {
        switchView('index');
        qInput.value = modPath;
        runSearch(true);
      },
      onOpenLiveFeed: () => toggleLive(true, 'main'),
    });
    if (mainLiveRoom.ch.session) {
      graphController.updateStreamSession(mainLiveRoom.ch.session);
    }
    if (latestBuild?.modules) {
      graphController.ingestBuildSnapshot(latestBuild);
    }
    if (recentMainTraceEvents.length) {
      graphController.ingestTraceEvents(recentMainTraceEvents, 'hello', mainLiveRoom.ch.session);
    }
  } catch (err) {
    graphStatusEl.textContent = `GRAPH ERR: ${err.message || err}`;
  } finally {
    graphLoading = false;
  }
}

async function ensureRiscvMounted() {
  if (riscvController || riscvLoading) return;
  riscvLoading = true;
  try {
    const { mountRiscvCockpit } = await import('/riscv_ui.js');
    riscvController = await mountRiscvCockpit(riscvViewEl, {
      onVerifyProof: (proofKey) => ensureKernelDrawer(true, proofKey),
    });
  } catch (err) {
    const st = el('rv-status');
    if (st) st.textContent = `RISC-V ERR: ${err.message || err}`;
  } finally {
    riscvLoading = false;
  }
}

function switchView(mode) {
  if (isCompactViewport()) {
    if (!livePaneEl.hidden) livePaneEl.hidden = true;
    if (!kernelDrawerEl.hidden) kernelDrawerEl.hidden = true;
  }
  currentMode = mode;
  const isIndex = mode === 'index';
  const isGraph = mode === 'graph';
  const isTel = mode === 'telemetry';
  const isRiscv = mode === 'riscv';
  indexPaneEl.hidden = !isIndex;
  graphViewEl.hidden = !isGraph;
  telemetryViewEl.hidden = !isTel;
  riscvViewEl.hidden = !isRiscv;

  if (isTel) {
    livePaneEl.hidden = true;
    updateSelfVp();
    connectTelemetryWs();
    if (location.hash !== '#telemetry') history.replaceState(null, '', '#telemetry');
  } else if (isGraph) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureGraphMounted();
    if (location.hash !== '#graph') history.replaceState(null, '', '#graph');
  } else if (isRiscv) {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    ensureRiscvMounted();
    if (location.hash !== '#riscv') history.replaceState(null, '', '#riscv');
  } else {
    if (telWs) { telWs.close(1000, 'mode_switch'); telWs = null; }
    if (location.hash === '#telemetry' || location.hash === '#graph' || location.hash === '#riscv' || location.hash === '#live' || location.hash === '#live-physproof' || location.hash === '#live-lean-os' || location.hash === '#verify') {
      history.replaceState(null, '', '/');
    }
    renderPool(false);
  }
  syncLiveConnections();
  syncNavState();
}

function openTabView(targetMode, toggleToIndex = true) {
  const mobileOverlayOpen = isCompactViewport() && (!livePaneEl.hidden || !kernelDrawerEl.hidden);
  if (mobileOverlayOpen) {
    switchView(targetMode);
    return;
  }
  switchView(toggleToIndex && currentMode === targetMode ? 'index' : targetMode);
}

function wireEvents() {
  viewportEl.addEventListener('scroll', scheduleRender, { passive: true });
  window.addEventListener('resize', () => {
    readRowHeight();
    lastSpacerCount = -1;
    syncNavState();
    if (currentMode === 'telemetry') updateSelfVp();
    else renderPool(false);
  }, { passive: true });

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

  const indexFlagGroup = controlsEl.querySelector('.flag-group');
  indexFlagGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('.fbtn');
    if (!btn) return;
    flagMask = parseInt(btn.dataset.flag, 10);
    for (const b of indexFlagGroup.querySelectorAll('.fbtn')) b.classList.toggle('active', b === btn);
    runSearch(true);
  });

  if (liveModeGroupEl) {
    liveModeGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn || !btn.dataset.liveMode) return;
      setLiveMode(btn.dataset.liveMode);
    });
  }
  if (rvLiveToggleBtn) {
    rvLiveToggleBtn.addEventListener('click', () => {
      if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
      toggleLive();
    });
  }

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

  el('copy-sql').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(el('sql-snippet').textContent);
      el('copy-sql').textContent = 'COPIED ✓';
      setTimeout(() => (el('copy-sql').textContent = 'COPY SQL'), 1000);
    } catch (_) {}
  });

  el('brand-home').addEventListener('click', (e) => {
    e.preventDefault();
    if (!livePaneEl.hidden) toggleLive(false);
    if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
    switchView('index');
  });
  tabIndexBtn.addEventListener('click', () => openTabView('index', false));
  tabGraphBtn.addEventListener('click', () => openTabView('graph', true));
  liveToggleBtn.addEventListener('click', () => {
    if (!kernelDrawerEl.hidden) ensureKernelDrawer(false);
    toggleLive();
  });
  if (liveCloseBtn) liveCloseBtn.addEventListener('click', () => toggleLive(false));
  tabTelBtn.addEventListener('click', () => openTabView('telemetry', true));
  tabRiscvBtn.addEventListener('click', () => openTabView('riscv', true));
  verifyToggleBtn.addEventListener('click', () => ensureKernelDrawer());
  kernelCloseBtn.addEventListener('click', () => ensureKernelDrawer(false));
  graphRelaxBtn.addEventListener('click', () => {
    const next = graphRelaxBtn.getAttribute('aria-pressed') !== 'true';
    graphRelaxBtn.setAttribute('aria-pressed', next ? 'true' : 'false');
    graphController?.setRelax(next);
  });
  graphResetBtn.addEventListener('click', () => graphController?.resetView());

  window.addEventListener('hashchange', () => {
    if (location.hash === '#telemetry') switchView('telemetry');
    else if (location.hash === '#graph') switchView('graph');
    else if (location.hash === '#riscv') switchView('riscv');
    else if (location.hash === '#verify') ensureKernelDrawer(true);
    else if (location.hash === '#live') toggleLive(true, 'parallel');
    else if (location.hash === '#live-physproof') toggleLive(true, 'main');
    else if (location.hash === '#live-lean-os') toggleLive(true, 'lean-os');
    else switchView('index');
  });

  window.addEventListener('keydown', (e) => {
    const activeTag = document.activeElement?.tagName;
    const inInput = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      if (currentMode === 'graph' && graphController?.focusSearch) {
        graphController.focusSearch();
        return;
      }
      if (currentMode !== 'index') switchView('index');
      qInput.focus();
      qInput.select();
      return;
    }
    if (!inInput && e.key === '/') {
      e.preventDefault();
      if (currentMode === 'graph' && graphController?.focusSearch) {
        graphController.focusSearch();
        return;
      }
      if (currentMode !== 'index') switchView('index');
      qInput.focus();
      return;
    }
    if (currentMode === 'graph' && !inInput) {
      if (e.key === ' ') {
        e.preventDefault();
        graphController?.togglePlay();
        return;
      }
      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        el('graph-follow')?.click();
        return;
      }
    }
    if (e.key === 'Escape') {
      if (document.activeElement === qInput && qInput.value) {
        qInput.value = '';
        runSearch(true);
      } else if (inInput) {
        document.activeElement?.blur?.();
        if (currentMode === 'index') viewportEl.focus();
      } else if (!kernelDrawerEl.hidden) {
        ensureKernelDrawer(false);
      } else if (currentMode !== 'index') {
        switchView('index');
      } else if (!livePaneEl.hidden) {
        toggleLive(false);
      }
      return;
    }
    if (!inInput && e.key === '1') { e.preventDefault(); switchView('index'); return; }
    if (!inInput && (e.key === '2' || e.key.toLowerCase() === 'g')) { e.preventDefault(); switchView(currentMode === 'graph' ? 'index' : 'graph'); return; }
    if (!inInput && (e.key === '3' || e.key.toLowerCase() === 'l')) { e.preventDefault(); toggleLive(); return; }
    if (!inInput && (e.key === '4' || e.key.toLowerCase() === 't')) {
      e.preventDefault();
      switchView(currentMode === 'telemetry' ? 'index' : 'telemetry');
      return;
    }
    if (!inInput && (e.key === '5' || e.key.toLowerCase() === 'r')) {
      e.preventDefault();
      switchView(currentMode === 'riscv' ? 'index' : 'riscv');
      return;
    }
    if (!inInput && e.key.toLowerCase() === 'v') { e.preventDefault(); ensureKernelDrawer(); return; }
    if (currentMode !== 'index') return;
    if (e.key === 'ArrowDown' || (!inInput && e.key === 'j')) { e.preventDefault(); setCursor(activeCursor + 1); return; }
    if (e.key === 'ArrowUp' || (!inInput && e.key === 'k')) { e.preventDefault(); setCursor(activeCursor - 1); return; }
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

  // Read Worker-injected single-RTT bootstrap payload (live R2 meta + inlined 1.6 KB Rust Wasm + live status)
  let baked = null;
  const bootEl = document.getElementById('ppl-boot');
  if (bootEl?.textContent) {
    try { baked = JSON.parse(bootEl.textContent); } catch (_) {}
  }

  const mem = new WebAssembly.Memory({ initial: 32, maximum: 32 });
  const binPromise = fetch('/physproof.bin').then((r) => (r.ok ? r : fetch('/data/physproof.bin'))).then((r) => r.arrayBuffer());
  const wasmPromise = baked?.wasmB64
    ? Promise.resolve(base64ToBytes(baked.wasmB64))
    : fetch('/physproof.wasm').then((r) => r.arrayBuffer());
  const metaPromise = baked?.meta
    ? Promise.resolve(baked.meta)
    : fetch('/data/meta.json').then((r) => r.json());

  const [wasmBytes, binBuf, metaJson] = await Promise.all([wasmPromise, binPromise, metaPromise]);
  meta = metaJson;
  if (baked?.live || baked?.liveLeanOs) updateLiveHeader(baked.live, baked.liveLeanOs);
  if (baked?.build) renderBuildTelemetry(baked.build);
  if (baked?.buildLeanOs) renderCompactRigStrip(baked.buildLeanOs, leanOsRigEls, 'LEAN-OS');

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

  populateHeader(baked?.edge);
  const firstSearchUs = +Math.max(1, runSearch(true)).toFixed(1);
  const bootMs = +(performance.now() - tBoot).toFixed(1);
  const wasmLen = wasmBytes.byteLength || baked?.wasmBytes || 0;
  el('stat-perf').title = `Single-URL boot: ${bootMs} ms | Inlined Wasm: ${wasmLen} B`;

  if (location.hash === '#telemetry') switchView('telemetry');
  else if (location.hash === '#graph') switchView('graph');
  else if (location.hash === '#riscv') switchView('riscv');
  else if (location.hash === '#verify') ensureKernelDrawer(true);
  else if (location.hash === '#live') toggleLive(true, 'parallel');
  else if (location.hash === '#live-physproof') toggleLive(true, 'main');
  else if (location.hash === '#live-lean-os') toggleLive(true, 'lean-os');

  startTelemetry({
    coldBootMs: bootMs,
    wasmBytes: wasmLen,
    wasmSearchUs: firstSearchUs,
  });
}

boot().catch((err) => {
  matchCountEl.textContent = 'LOAD ERR';
  console.error('physproof-live boot failed:', err);
});
