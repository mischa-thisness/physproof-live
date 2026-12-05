// PhysProof Live — Real-Time Cloudflare & Browser Telemetry Observatory
import { startTelemetry } from './telemetry.js';

const el = (id) => document.getElementById(id);
const sessionsBody = el('sessions-body');
const breakdownsEl = el('breakdowns');
const inspectorEl = el('inspector');
const inspSidEl = el('insp-sid');
const evStreamEl = el('ev-stream');
const evCountEl = el('ev-count');
const selfVpEl = el('self-vp');
const wsDotEl = el('ws-dot');
const wsStateEl = el('ws-state');

let sessionsMap = new Map();
let eventsList = [];
let selectedSid = null;
let totalEventsCount = 0;

function updateSelfViewport() {
  const dpr = +(window.devicePixelRatio || 1).toFixed(2);
  selfVpEl.textContent = `this window: ${window.innerWidth}×${window.innerHeight} @${dpr}x (${Math.round(window.innerWidth * dpr)}×${Math.round(window.innerHeight * dpr)}px)`;
}
updateSelfViewport();
window.addEventListener('resize', updateSelfViewport, { passive: true });

el('copy-sql').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(el('sql-snippet').textContent);
    el('copy-sql').textContent = 'COPIED ✓';
    setTimeout(() => (el('copy-sql').textContent = 'COPY SQL'), 1000);
  } catch (_) {}
});

function fmtTime(ts) {
  return new Date(ts).toISOString().slice(11, 19);
}

function fmtAgo(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h`;
}

function renderTotalsAndBreakdowns() {
  const arr = [...sessionsMap.values()].sort((a, b) => b.last_seen - a.last_seen);
  const active = arr.filter((s) => s.live).length;
  const total = arr.length || 1;
  const med = (vals) => {
    const c = vals.filter((v) => v > 0).sort((a, b) => a - b);
    return c.length ? c[Math.floor(c.length / 2)] : 0;
  };

  el('t-active').textContent = String(active);
  el('t-sessions').textContent = String(arr.length);
  el('t-events').textContent = String(totalEventsCount);
  const mTtfb = med(arr.map((s) => s.ttfb_ms));
  const mBoot = med(arr.map((s) => s.cold_boot_ms));
  el('t-ttfb').textContent = mTtfb ? `${mTtfb.toFixed(1)}ms` : '—';
  el('t-boot').textContent = mBoot ? `${mBoot.toFixed(1)}ms` : '—';
  el('t-h3').textContent = `${Math.round((100 * arr.filter((s) => s.http_proto === 'HTTP/3').length) / total)}%`;
  el('t-webgpu').textContent = `${Math.round((100 * arr.filter((s) => s.webgpu).length) / total)}%`;
  el('t-hz').textContent = `${Math.round((100 * arr.filter((s) => s.hz >= 100).length) / total)}%`;

  // Sessions table
  const frag = document.createDocumentFragment();
  for (const s of arr) {
    const tr = document.createElement('tr');
    if (s.sid === selectedSid) tr.className = 'selected';
    tr.addEventListener('click', () => {
      selectedSid = s.sid;
      renderTotalsAndBreakdowns();
      renderInspector(s);
    });

    const tdState = document.createElement('td');
    const stSpan = document.createElement('span');
    stSpan.className = s.live ? 'badge badge-live' : 'badge';
    stSpan.textContent = s.live ? `LIVE · ${fmtAgo(s.last_seen)}` : `IDLE · ${fmtAgo(s.last_seen)}`;
    tdState.appendChild(stSpan);

    const tdVp = document.createElement('td');
    tdVp.className = s.live ? 'vp-flash' : '';
    const phys = `${Math.round(s.vw * s.dpr)}×${Math.round(s.vh * s.dpr)}`;
    tdVp.textContent = `${s.vw}×${s.vh} @${s.dpr}x`;
    tdVp.title = `Physical: ${phys}px | Resizes: ${s.resize_count}`;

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

  // Breakdown cards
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
    div.className = 'a-card';
    const h3 = document.createElement('h3');
    h3.textContent = title;
    div.appendChild(h3);
    for (const [lbl, cnt] of items) {
      const row = document.createElement('div');
      row.className = 'a-bar-row';
      const l = document.createElement('span');
      l.className = 'a-bar-lbl';
      l.textContent = lbl;
      l.title = lbl;
      const c = document.createElement('span');
      c.className = 'a-bar-cnt';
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

function renderEvents() {
  evCountEl.textContent = String(totalEventsCount);
  const frag = document.createDocumentFragment();
  for (const ev of eventsList.slice(0, 80)) {
    const row = document.createElement('div');
    row.className = 'a-ev-row';
    const t = document.createElement('span');
    t.className = 'a-ev-t';
    t.textContent = fmtTime(ev.ts);
    const k = document.createElement('span');
    k.className = `a-ev-k a-ev-k-${ev.kind}`;
    k.textContent = ev.kind.toUpperCase();
    const s = document.createElement('span');
    s.className = 'a-ev-s';
    s.textContent = `[${ev.colo}] ${ev.summary}`;
    s.title = s.textContent;
    row.append(t, k, s);
    frag.appendChild(row);
  }
  evStreamEl.replaceChildren(frag);
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}/ws/telemetry`);
  let pingTimer = null;

  ws.addEventListener('open', () => {
    wsDotEl.className = 'dot streaming';
    wsStateEl.textContent = 'LIVE WS';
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
      eventsList = msg.events || [];
      totalEventsCount = msg.totals?.total_events || eventsList.length;
      renderTotalsAndBreakdowns();
      renderEvents();
    } else if (msg.type === 'update') {
      if (msg.session) sessionsMap.set(msg.session.sid, msg.session);
      if (msg.event) {
        eventsList.unshift(msg.event);
        if (eventsList.length > 100) eventsList.pop();
        totalEventsCount = Math.max(totalEventsCount + 1, msg.event.seq || 0);
      }
      renderTotalsAndBreakdowns();
      renderEvents();
    }
  });

  ws.addEventListener('close', () => {
    if (pingTimer) clearInterval(pingTimer);
    wsDotEl.className = 'dot';
    wsStateEl.textContent = 'RECONNECTING';
    setTimeout(connect, 2000);
  });
}

connect();
// Also report this analytics page itself as a live telemetry client
startTelemetry({ coldBootMs: +performance.now().toFixed(1) });
