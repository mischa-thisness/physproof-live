// PhysProof Live — Strictly Lazy #lab/quest Cockpit (4-Wave Split-Kernel Empirical Expedition)
// Zero cold-boot bytes on / · Forever append-only room=lab WS · Reuses kernel.wasm · Zero inline styles · Zero innerHTML · Strict CSP.
const { MISSING, fig, fixed, has, loadProofs, percentOf, plain, ratioOf, sumOf } = await import(`./figures.js${new URL(import.meta.url).search}`);

const SVG_NS = 'http://www.w3.org/2000/svg';
const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

function ensureQuestCss() {
  if (typeof document === 'undefined' || document.getElementById('lab-quest-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lab-quest-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_quest.css');
  document.head.appendChild(link);
}

function domEl(tag, cls = '', text = null) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== null && text !== undefined) node.textContent = String(text);
  return node;
}

const tip = (el, key) => { if (el && key) el.dataset.tipKey = key; return el; };
const leanMod = (el, mod) => { if (el && mod) el.dataset.leanMod = mod; return el; };
function etierTipKey(etier) {
  const n = Number(etier);
  if (n === 4) return 'lab.quest.etier_e4';
  if (n === 5) return 'lab.quest.etier_e35';
  if (n === 3) return 'lab.quest.etier_e3';
  return 'lab.quest.etier_kernel';
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  return node;
}

export function etierBadgeMeta(etier, scopeKind = '') {
  const n = etier;
  const sk = String(scopeKind || '').toLowerCase();
  if (n === 4) return { label: 'etier=4 (E4 · COUNTS IN KERNEL)', cls: 'lq-pill lq-st-e4' };
  if (n === 5) return { label: 'etier=5 (E3.5 · DATA REDUCED OFF-KERNEL)', cls: 'lq-pill lq-st-e5' };
  if (n === 3) return { label: 'etier=3 (E3 · FORMAL BRIDGE)', cls: 'lq-pill lq-st-e3' };
  if (n === 0 && sk === 'pure_math') {
    return { label: 'PURE KERNEL (MATH THEOREM)', cls: 'lq-pill lq-st-done' };
  }
  if (n === 0 && sk === 'runtime_harness') {
    return { label: 'RUNTIME / WASM FIX', cls: 'lq-pill lq-st-active' };
  }
  return { label: `etier=${plain(n)}`, cls: 'lq-pill lq-st-queued' };
}

export function statusPillCls(status) {
  const s = String(status || '').toUpperCase();
  if (s.includes('DONE') || s.includes('VERIFIED') || s.includes('PASS')) return 'lq-pill lq-st-done';
  if (s.includes('ACTIVE') || s.includes('PROGRESS') || s.includes('LIVE')) return 'lq-pill lq-st-active';
  if (s.includes('HOLD') || s.includes('CRIT') || s.includes('BLOCK') || s.includes('FAIL')) return 'lq-pill lq-st-crit';
  if (s.includes('GATED') || s.includes('HUMAN') || s.includes('WARN') || s.includes('HIGH')) return 'lq-pill lq-st-warn';
  return 'lq-pill lq-st-queued';
}

function buildFourTupleBar({ etier, scope_kind, causal_status, kernel_scope, off_kernel_scope }) {
  const bar = domEl('div', 'lq-tuple-bar');
  const pills = domEl('div', 'lq-meta-row');
  if (etier !== undefined && etier !== null) {
    const em = etierBadgeMeta(etier, scope_kind);
    pills.appendChild(tip(domEl('span', em.cls, em.label), etierTipKey(etier)));
  }
  pills.appendChild(tip(domEl('span', 'lq-pill', `causal=${causal_status || MISSING}`), 'lab.quest.causal'));
  bar.appendChild(pills);
  for (const [k, v] of [['KERNEL SCOPE', kernel_scope], ['OFF-KERNEL SCOPE', off_kernel_scope]]) {
    const it = tip(domEl('div', 'lq-field'), 'lab.quest.kernel_scope');
    it.append(domEl('span', 'lab-t', k), domEl('span', 'lq-field-v', v || '—'));
    bar.appendChild(it);
  }
  return bar;
}

/** Table of the shared look. `heads` holds [label, tip key, right-aligned]. */
function buildTable(label, heads) {
  const el = domEl('table', 't-t lq-t');
  el.setAttribute('aria-label', label);
  const tr = domEl('tr');
  for (const [text, key, right] of heads) {
    const th = tip(domEl('th', right ? 'r' : '', text), key);
    th.scope = 'col';
    tr.appendChild(th);
  }
  const thead = domEl('thead');
  thead.appendChild(tr);
  const body = domEl('tbody');
  el.append(thead, body);
  const row = (...cells) => {
    const r = domEl('tr');
    cells.forEach((cell, i) => {
      const td = domEl('td', heads[i]?.[2] ? 'r' : '');
      td.dataset.head = heads[i]?.[0] || '';
      td.append(cell instanceof Node ? cell : document.createTextNode(String(cell ?? '—')));
      r.appendChild(td);
    });
    body.appendChild(r);
    return r;
  };
  return { el, row };
}

function panelHeader(title, tipKey, ...right) {
  const hdr = tip(domEl('div', 'lq-panel-hdr'), tipKey);
  hdr.append(domEl('h2', 'lq-panel-title', title), ...right);
  return hdr;
}

function buildCuMeterSvg(spentCu, capCu) {
  const frac = Math.min(1, Math.max(0, ratioOf(spentCu, capCu) ?? 0));
  const W = 240;
  const H = 10;
  const fillW = Math.max(frac > 0 ? 3 : 0, Math.round(frac * (W - 2)));
  const svg = svgEl('svg', {
    class: 'lq-cu-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': `Colab CU meter ${fig(spentCu, fixed(2))} of ${fig(capCu, fixed(1))} CU program cap`,
  });
  svg.appendChild(svgEl('rect', { x: 0.5, y: 0.5, width: W - 1, height: H - 1, rx: 2, class: 'lq-cu-bg' }));
  if (fillW > 0) {
    svg.appendChild(
      svgEl('rect', {
        x: 1,
        y: 1,
        width: fillW,
        height: H - 2,
        rx: 1.5,
        class: frac >= 0.75 ? 'lq-cu-fill-warn' : 'lq-cu-fill',
      })
    );
  }
  return svg;
}

function fmtShortTs(ts) {
  if (!ts) return '—';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(String(ts));
  if (Number.isNaN(d.getTime())) return String(ts).slice(0, 19);
  return d.toISOString().replace('T', ' ').slice(0, 19) + 'Z';
}

export async function mountQuestLabPanel(rootEl, hooks = {}) {
  const { onVerifyProof, onOpenSource } = hooks;
  ensureQuestCss();
  rootEl.textContent = '';

  const loading = domEl('div', 'lab-loading', 'LOADING /lab-quest.json · CONNECTING FOREVER APPEND-ONLY room=lab…');
  rootEl.appendChild(loading);

  let doc;
  let proofs;
  try {
    let res;
    [res, proofs] = await Promise.all([fetch('/lab-quest.json', { cache: 'no-store' }), loadProofs()]);
    if (!res.ok) res = await fetch('/data/lab-quest.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    doc = await res.json();
  } catch (err) {
    rootEl.textContent = '';
    rootEl.appendChild(domEl('div', 'lab-err-msg', `Failed to load /lab-quest.json: ${err.message || err}`));
    return null; // not kept: opening the tab tries again
  }

  rootEl.textContent = '';
  const wrap = domEl('div', 'lq-root');

  let kWorker = null;
  let kReqId = 0;
  let ws = null;
  let wsRetryTimer = null;
  let destroyed = false;

  function extractCardProofKeys(item) {
    const keys = [];
    if (item.proof_key) keys.push(String(item.proof_key));
    if (Array.isArray(item.proof_keys)) {
      for (const k of item.proof_keys) if (k && !keys.includes(String(k))) keys.push(String(k));
    }
    return keys;
  }

  /** The proof file of a card, with its entry in the list of proofs, which has the current size. */
  function resolveCardClosure(item) {
    const keys = extractCardProofKeys(item);
    const primaryKey = keys[0] || item.proof_key || '';
    // Not by the module: it can have several theorems, and a file proves one of them.
    const listed = primaryKey ? proofs.get(primaryKey) : [...proofs.values()].find((p) => item.decl && p.decl === item.decl);
    if (item.proof_url && item.decl) {
      return { key: primaryKey, url: item.proof_url, decl: item.decl, module: item.module || '', listed };
    }
    if (listed?.url && listed.decl) {
      return { key: primaryKey || listed.key || '', url: listed.url, decl: listed.decl, module: item.module || listed.module || '', listed };
    }
    if (primaryKey && item.decl) {
      return { key: primaryKey, url: `/proof-${primaryKey}.ndjson.gz`, decl: item.decl, module: item.module || '', listed };
    }
    return null;
  }

  function verifyClosureInCard(item, btnEl, statusEl, outEl) {
    const resolved = resolveCardClosure(item);
    if (!resolved) {
      if (item.proof_key && typeof onVerifyProof === 'function') {
        onVerifyProof(item.proof_key);
      }
      return;
    }
    btnEl.disabled = true;
    statusEl.className = 'lq-pill lq-st-warn';
    statusEl.textContent = 'FETCHING kernel.wasm + closure…';
    outEl.textContent = '';

    if (!kWorker) {
      kWorker = new Worker(assetUrl('/kernel_worker.js'), { type: 'module' });
    }
    const w = kWorker;
    const reqId = ++kReqId;
    const stopListening = () => {
      w.removeEventListener('message', onMsg);
      w.removeEventListener('error', onWorkerError);
    };
    // The worker could not start or crashed: the next click starts a new one.
    const onWorkerError = (ev) => {
      stopListening();
      if (kWorker === w) {
        w.terminate();
        kWorker = null;
      }
      const msg = ev?.message || 'the kernel worker could not start';
      btnEl.disabled = false;
      statusEl.className = 'lq-pill lq-st-crit';
      statusEl.textContent = `ERROR: ${msg}`;
      outEl.textContent = msg;
    };
    const onMsg = (ev) => {
      const m = ev.data || {};
      if (m.id !== reqId) return;
      if (m.type === 'stage') {
        if (m.stage === 'decompressing') {
          statusEl.textContent = `DECOMPRESSING ${(m.gzBytes / 1024).toFixed(1)} KB…`;
        } else if (m.stage === 'typechecking') {
          statusEl.textContent = `TYPECHECKING ${(m.rawBytes / (1024 * 1024)).toFixed(2)} MB…`;
        }
      } else if (m.type === 'progress') {
        statusEl.textContent = `KERNEL ${m.checked}/${m.total} decls…`;
      } else if (m.type === 'done') {
        stopListening();
        btnEl.disabled = false;
        const r = m.report || {};
        const t = m.timings || {};
        const ok = r.proves_target === true && r.standard_axioms_only === true;
        statusEl.className = ok ? 'lq-pill lq-st-done' : 'lq-pill lq-st-crit';
        statusEl.textContent = ok
          ? `VERIFIED ✓ · ${plain(t.verifyMs)} ms · ${plain(r.decls_checked)} decls`
          : `FAILED · ${r.objection || (r.proves_target === true ? 'uses more than the standard axioms' : 'kernel rejection')}`;
        const axTxt = Array.isArray(r.axioms) ? (r.axioms.length ? r.axioms.join(', ') : '0 axioms') : '—';
        outEl.textContent = `nanoda_lib 0.4.33 (wasm32): ok=${ok} · decls=${r.decls_checked ?? '—'} · axioms=[${axTxt}] · standard_only=${Boolean(r.standard_axioms_only)} · ${fig(ratioOf(t.gzBytes, 1024), fixed(1))} KB gz`;
      } else if (m.type === 'error') {
        stopListening();
        btnEl.disabled = false;
        statusEl.className = 'lq-pill lq-st-crit';
        statusEl.textContent = `ERROR: ${m.error}`;
        outEl.textContent = String(m.error || 'Verification failed');
      }
    };
    w.addEventListener('message', onMsg);
    w.addEventListener('error', onWorkerError);
    w.postMessage({
      id: reqId,
      url: resolved.url,
      targetDecl: resolved.decl,
    });
  }

  // === Top Epistemic Anti-Theater Notice ===
  const notice = tip(domEl('div', 'lq-notice'), 'lab.quest.charter');
  const noticeL = domEl('div', '');
  noticeL.append(
    domEl('span', 'lq-notice-tag', `CHARTER ${doc.charter_id || MISSING} · SPLIT KERNEL`),
    document.createTextNode(doc.epistemic_notice || '')
  );
  notice.appendChild(noticeL);
  wrap.appendChild(notice);

  // === Top KPI Strip & CU Meter ===
  const cu = doc.cu_budget || {};
  const { spent_cu: spentCu, cap_cu: capCu } = cu;
  const countOf = (key) => plain(doc[key]?.length);
  const waves = Array.isArray(doc.waves) ? doc.waves : [];
  const solved = Array.isArray(doc.solved) ? doc.solved : [];
  const blockers = Array.isArray(doc.blockers) ? doc.blockers : [];
  const discoveries = Array.isArray(doc.discoveries) ? doc.discoveries : [];
  const entries = Array.isArray(doc.entries) ? doc.entries : [];

  const money = (n) => fig(n, (x) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const measures = buildTable('Expedition totals', [['MEASURE', 'lab.quest.charter'], ['VALUE', 'lab.quest.charter', true], ['BOUND', 'lab.quest.cu_meter', true], ['CONDITION', 'lab.quest.cu_meter']]);
  const cuCell = domEl('div', 'lq-cu');
  cuCell.append(domEl('span', '', `${fig(percentOf(spentCu, capCu), fixed(2))}% OF CAP`), buildCuMeterSvg(spentCu, capCu));
  const kpi = (text, cls = '') => domEl('span', `lq-kpi-v ${cls}`.trim(), text);
  const wsKpiVal = kpi(`${countOf('entries')} entries`);
  for (const [key, ...cells] of [
    ['lab.quest.cu_meter', 'CU SPENT', kpi(`${fig(spentCu, fixed(2))} CU`), `≤ ${fig(capCu, fixed(1))} CU`, cuCell],
    ['lab.quest.cu_meter', 'CIRCUIT BREAKERS', kpi(`${fig(cu.per_run_cap_cu)} CU/run`), `≤ ${fig(cu.daily_cap_cu)} CU/day`, `${fig(cu.daytime_local_gpu_pct)}% daytime local 5090`],
    ['lab.quest.treasury', 'COLAB TREASURY', kpi(`${money(cu.reserve_current_cu)} CU`), `≥ ${fig(cu.reserve_floor_cu)} CU`, 'hard reserve floor · in-VM TTL watchdog'],
    ['lab.quest.solved_kpi', 'SOLVED · BLOCKERS · TENSION CARDS', kpi(`${countOf('solved')} · ${countOf('blockers')} · ${countOf('discoveries')}`), `${plain(sumOf(['solved', 'blockers', 'discoveries'], (key) => doc[key]?.length))} records`, '(etier, causal_status, kernel_scope, off_kernel_scope)'],
    ['lab.quest.live_kpi', 'APPEND-ONLY FEED', wsKpiVal, 'room=lab', 'wss /?ch=live&room=lab'],
  ]) tip(measures.row(...cells), key);

  const top = domEl('div', 'lq-top');
  top.appendChild(measures.el);
  const skus = Array.isArray(cu.active_skus) ? cu.active_skus : [];
  if (skus.length) {
    const table = buildTable('Colab machine types', [['COLAB SKU', 'lab.quest.sku'], ['CU/h', 'lab.quest.sku', true], ['STATUS', 'lab.quest.sku'], ['ROLE', 'lab.quest.sku']]);
    for (const sk of skus) {
      tip(table.row(domEl('span', 'lq-strong', sk.sku || 'Colab SKU'), fig(sk.cu_per_hr, fixed(2)), sk.status || 'NO STATUS', sk.role || ''), 'lab.quest.sku');
    }
    top.appendChild(table.el);
  }
  wrap.appendChild(top);

  // PANEL A: 4-Wave Expedition Matrix (W0 -> W1 -> W2 -> W3) + room=lab
  const panelA = domEl('section', 'pn');
  panelA.id = 'lq-panel-matrix';
  panelA.setAttribute('aria-label', 'Results of the finished 4-wave expedition, and the live room=lab activity ticker');
  const hdrAR = domEl('div', 'lq-hdr-right');
  const linkSse = tip(domEl('a', 'btn btn-xs', 'room=lab SSE ↗'), 'lab.quest.stream_btn');
  linkSse.href = '/?log=live&room=lab&format=sse';
  linkSse.target = '_blank';
  linkSse.rel = 'noopener';
  const linkNdjson = tip(domEl('a', 'btn btn-xs', 'room=lab NDJSON ↗'), 'lab.quest.stream_btn');
  linkNdjson.href = '/?log=live&room=lab&format=ndjson';
  linkNdjson.target = '_blank';
  linkNdjson.rel = 'noopener';
  hdrAR.append(linkSse, linkNdjson);
  const hdrA = panelHeader('A · W0 → W1 → W2 → W3 · C1–C5 · B1–B4 · GO-GATES GW0 → G8 → G2/G3/G4/G7 → G6', 'lab.quest.wave_matrix', hdrAR);

  const wavesTable = buildTable('The four waves', [['WAVE', 'lab.quest.wave_matrix'], ['SCOPE', 'lab.quest.wave_matrix'], ['GATE', 'lab.quest.go_gate'], ['CU SPENT', 'lab.quest.cu_meter', true], ['CU BUDGET', 'lab.quest.cu_meter', true], ['STATUS', 'lab.quest.go_gate']]);
  for (const w of waves) {
    wavesTable.row(
      domEl('span', 'lq-strong', w.id || 'W?'),
      String(w.name || w.title || w.id).replace(/^Wave \d+ · /, ''),
      w.gate || '—',
      fig(w.cu_spent, fixed(2)),
      fig(w.cu_budget, fixed(2)),
      domEl('span', statusPillCls(w.status), w.status || 'NO STATUS')
    );
  }

  // Live room=lab WebSocket Activity Ticker (Forever Append-Only)
  const wsBox = domEl('div', 'lq-ws-box');
  const wsHdr = tip(domEl('div', 'lq-ws-hdr'), 'lab.quest.ticker');
  const wsTitle = domEl('div', 'lq-ws-title');
  const wsDot = domEl('span', 'lq-ws-dot is-conn');
  const wsStatusTxt = domEl('span', '', 'room=lab · APPEND-ONLY · CONNECTING…');
  wsTitle.append(wsDot, wsStatusTxt);
  const wsCountPill = domEl('span', 'lq-pill lq-st-live', `${countOf('entries')} LOGGED`);
  wsHdr.append(wsTitle, wsCountPill);

  const wsList = domEl('div', 'lq-ws-list');
  wsList.id = 'lq-room-lab-feed';
  const seenEventKeys = new Set();
  let totalFeedCount = 0;

  function appendFeedRow({ key, ts, actor, kind, text }) {
    if (key && seenEventKeys.has(key)) return;
    if (key) seenEventKeys.add(key);
    totalFeedCount += 1;
    const row = tip(domEl('div', 'lq-ws-row'), 'lab.quest.ticker');
    const actorEl = domEl('span', 'lq-ws-actor', actor || 'room=lab');
    if (actor && String(actor).startsWith('PhysProof') && String(actor).includes('.')) leanMod(actorEl, String(actor));
    else tip(actorEl, 'lab.quest.ticker');
    row.append(
      domEl('span', 'lq-ws-ts', fmtShortTs(ts)),
      actorEl,
      domEl('span', 'lq-code-chip', String(kind || 'event').toUpperCase()),
      domEl('span', 'lq-ws-msg', text || '')
    );
    // Prepend newest on top while NEVER removing or truncating prior DOM rows (forever append-only)
    wsList.prepend(row);
    wsCountPill.textContent = `${totalFeedCount} LOGGED`;
    wsKpiVal.textContent = `${totalFeedCount} events`;
  }

  // Seed static append-only expedition entries from /lab-quest.json
  for (const ent of entries) {
    const bodyTxt = ent.summary || ent.detail || '';
    appendFeedRow({
      key: `entry:${ent.id || ent.seq}`,
      ts: ent.timestamp_utc,
      actor: ent.actor || ent.wave || 'quest',
      kind: ent.kind || 'entry',
      text: `${ent.title || ''}${bodyTxt ? ` — ${bodyTxt}` : ''}`,
    });
  }

  async function hydrateRoomLabHistory() {
    try {
      const r = await fetch('/?log=live&room=lab&format=json&limit=100', { cache: 'no-store' });
      if (!r.ok) return;
      const data = await r.json();
      const evs = Array.isArray(data.events) ? data.events : [];
      for (const ev of evs) {
        appendFeedRow({
          key: `ws:${ev.seq ?? ev.id ?? `${ev.ts}-${ev.text}`}`,
          ts: ev.ts || ev.created_at,
          actor: ev.module || ev.session_id || 'room=lab',
          kind: ev.kind || 'live',
          text: ev.text || '',
        });
      }
    } catch (_) {}
  }

  let paused = false;
  let wsRetryMs = 2000;

  function disconnectRoomLabWs() {
    if (wsRetryTimer) {
      clearTimeout(wsRetryTimer);
      wsRetryTimer = null;
    }
    if (ws) {
      const old = ws;
      ws = null;
      try { old.close(); } catch (_) {}
    }
  }

  function connectRoomLabWs() {
    if (destroyed || paused || ws || typeof WebSocket === 'undefined' || typeof location === 'undefined') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${location.host}/?ch=live&room=lab`;
    try {
      const sock = new WebSocket(wsUrl);
      ws = sock;
      sock.addEventListener('open', () => {
        if (ws !== sock) return;
        wsRetryMs = 2000;
        wsDot.className = 'lq-ws-dot is-live';
        wsStatusTxt.textContent = 'room=lab · APPEND-ONLY · CONNECTED';
      });
      sock.addEventListener('message', (ev) => {
        if (ws !== sock) return;
        try {
          const msg = JSON.parse(String(ev.data || '{}'));
          const batch = Array.isArray(msg.events) ? msg.events : msg.event ? [msg.event] : [];
          for (const item of batch) {
            appendFeedRow({
              key: `ws:${item.seq ?? item.id ?? `${item.ts}-${item.text}`}`,
              ts: item.ts || Date.now(),
              actor: item.module || msg.session_id || 'room=lab',
              kind: item.kind || 'live',
              text: item.text || '',
            });
          }
        } catch (_) {}
      });
      sock.addEventListener('close', () => {
        if (ws === sock) ws = null;
        if (destroyed || paused) return;
        wsDot.className = 'lq-ws-dot is-conn';
        wsStatusTxt.textContent = 'room=lab · APPEND-ONLY · RECONNECTING…';
        const jitter = Math.floor(Math.random() * 600);
        wsRetryTimer = setTimeout(() => {
          wsRetryTimer = null;
          connectRoomLabWs();
        }, wsRetryMs + jitter);
        wsRetryMs = Math.min(30000, wsRetryMs * 2);
      });
      sock.addEventListener('error', () => {
        if (ws === sock) wsDot.className = 'lq-ws-dot is-conn';
      });
    } catch (_) {
      ws = null;
      wsDot.className = 'lq-ws-dot';
      wsStatusTxt.textContent = 'room=lab · OFFLINE SNAPSHOT';
    }
  }

  const onVisChange = () => {
    if (document.hidden) disconnectRoomLabWs();
    else if (!paused && !destroyed) connectRoomLabWs();
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisChange);
  }

  hydrateRoomLabHistory();
  connectRoomLabWs();

  wsBox.append(wsHdr, wsList);
  panelA.append(hdrA, wavesTable.el, wsBox);
  wrap.appendChild(panelA);

  // PANEL B: "Things Solved & Kernel-Verified" Cards
  const panelB = domEl('section', 'pn');
  panelB.id = 'lq-panel-solved';
  panelB.setAttribute('aria-label', 'Things Solved and Kernel-Verified');
  const hdrB = panelHeader('B · KERNEL CERTIFICATES · nanoda_lib 0.4.33 wasm32', 'lab.quest.solved_card', domEl('span', 'lq-count', `${countOf('solved')} CARDS`));

  const solvedGrid = domEl('div', 'lq-rows');
  for (const item of solved) {
    const cardKeys = extractCardProofKeys(item);
    const resolvedClosure = resolveCardClosure(item);
    const primaryKey = resolvedClosure?.key || cardKeys[0] || '';
    const cardMod = item.module || resolvedClosure?.module || '';
    const cardDecl = item.decl || resolvedClosure?.decl || '';
    const hasFile = Boolean(resolvedClosure || primaryKey);
    const listed = resolvedClosure?.listed;
    const recorded = fmtShortTs(item.timestamp_utc);
    const card = domEl('article', 'lq-row lq-sol-card');
    const top = tip(domEl('div', 'lq-col'), 'lab.quest.solved_card');
    top.append(
      domEl('span', 'lq-pill lq-st-done', `#${plain(item.seq)} · ${item.wave || MISSING}${item.campaign ? ` · ${item.campaign}` : ''}`),
      domEl('span', 'lq-code-chip', `${item.commit_sha ? `SHA ${String(item.commit_sha).slice(0, 12)} · ` : ''}${recorded}`)
    );

    const metaRow = domEl('div', 'lq-meta-row');
    // The list has the current file, but only says whether it needs axioms, not which. The card has the values of its day.
    const onItsDay = `recorded ${recorded.slice(0, 10)}`;
    const axioms = !listed ? item.axioms : listed.zero_axioms ? [] : undefined;
    const before = axioms?.length === 0 && item.axioms?.length ? ` · [${item.axioms.join(', ')}], ${onItsDay}` : '';
    const axText = Array.isArray(axioms)
      ? `#print axioms: [${axioms.length ? axioms.join(', ') : '0 axioms (pure kernel)'}]${before}`
      : resolvedClosure
        ? 'axioms: verified on browser click'
        : 'axioms: see Lean cert';
    const declChip = domEl('span', 'lq-code-chip', `decl: ${cardDecl || '—'}`);
    if (cardDecl) declChip.dataset.leanDecl = cardDecl;
    if (cardMod) declChip.dataset.leanMod = cardMod;
    metaRow.append(
      tip(domEl('span', 'lq-code-chip', axText), 'lab.quest.axioms'),
      declChip,
      tip(
        domEl(
          'span',
          'lq-code-chip',
          hasFile || !proofs.size
            ? `${fig(ratioOf(listed?.gz_bytes, 1024), fixed(1))} KB gz${has(item.verify_ms) ? ` · ~${fig(item.verify_ms, fixed(1))} ms, ${onItsDay}` : ''}`
            : 'closure pending'
        ),
        'lab.quest.verify_wasm'
      )
    );

    const hasTupleMeta = (item.etier !== undefined && item.etier !== null) || Boolean(item.kernel_scope) || Boolean(item.off_kernel_scope);
    const tupleBar = hasTupleMeta ? buildFourTupleBar(item) : null;

    const actions = domEl('div', 'lq-sol-actions');
    const btnVerify = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY'), 'lab.quest.verify_wasm');
    btnVerify.type = 'button';
    if (primaryKey) btnVerify.dataset.proofKey = String(primaryKey);
    const vStatus = tip(domEl('span', 'lq-pill lq-st-queued', resolvedClosure ? 'NOT RUN' : 'DRAWER ONLY'), 'lab.quest.verify_wasm');
    const vOut = tip(domEl('div', 'lq-verify-out', ''), 'lab.quest.verify_wasm');
    btnVerify.addEventListener('click', () => verifyClosureInCard(item, btnVerify, vStatus, vOut));

    if (hasFile) actions.appendChild(btnVerify);
    if (cardMod) {
      const btnSrc = leanMod(domEl('button', 'btn btn-xs', 'LEAN SOURCE'), cardMod);
      btnSrc.type = 'button';
      btnSrc.addEventListener('click', () => onOpenSource?.(cardMod));
      actions.appendChild(btnSrc);
    }
    if (primaryKey) {
      const btnDrawer = tip(domEl('button', 'btn btn-xs', 'VERIFY DRAWER'), 'lab.quest.verify_wasm');
      btnDrawer.type = 'button';
      btnDrawer.addEventListener('click', () => onVerifyProof?.(primaryKey));
      actions.appendChild(btnDrawer);
    }
    for (const ek of cardKeys) {
      if (!ek || ek === primaryKey) continue;
      const bExtra = tip(domEl('button', 'btn btn-xs btn-verify', `VERIFY ${ek}`), 'lab.quest.verify_wasm');
      bExtra.type = 'button';
      bExtra.dataset.proofKey = String(ek);
      bExtra.addEventListener('click', () => onVerifyProof?.(ek));
      actions.appendChild(bExtra);
    }
    if (hasFile) actions.appendChild(vStatus);

    const what = domEl('div', 'lq-col');
    what.appendChild(tip(domEl('h3', 'lq-title', item.title || ''), 'lab.quest.solved_card'));
    if (item.equation) what.appendChild(tip(domEl('div', 'fx-t', item.equation), 'lab.quest.solved_card'));
    what.appendChild(tip(domEl('p', 'lq-text', item.plain_english || item.detail || ''), 'lab.quest.solved_card'));
    const proof = domEl('div', 'lq-col');
    proof.appendChild(metaRow);
    if (tupleBar) proof.appendChild(tupleBar);
    proof.append(actions, vOut);
    card.append(top, what, proof);
    solvedGrid.appendChild(card);
  }
  panelB.append(hdrB, solvedGrid);
  wrap.appendChild(panelB);

  // PANEL C: "Blockers Hit & How We Broke Through" Chronicle
  const panelC = domEl('section', 'pn');
  panelC.id = 'lq-panel-blockers';
  panelC.setAttribute('aria-label', 'Blockers Hit and How We Broke Through Chronicle');
  const hdrC = panelHeader('C · OBSTRUCTIONS AND FIXES', 'lab.quest.blocker_card', domEl('span', 'lq-count', `${countOf('blockers')} LOGGED`));

  const blkList = domEl('div', 'lq-rows');
  for (const b of blockers) {
    const sevOrSt = b.severity || b.status || 'no severity';
    const isHigh = String(sevOrSt).toLowerCase() !== 'critical';
    const bcard = domEl('article', 'lq-row');
    const bh = tip(domEl('div', 'lq-col'), 'lab.quest.blocker_card');
    bh.append(
      domEl('span', isHigh ? 'lq-pill lq-st-warn' : 'lq-pill lq-st-crit', `#${plain(b.seq)} · ${String(sevOrSt).toUpperCase()}`),
      tip(domEl('span', 'lq-pill', `${b.gate ? `GATE ${b.gate}` : (b.campaign || 'EXPEDITION')} · ${b.wave || MISSING}`), 'lab.quest.go_gate')
    );
    if (b.artifact_ref) bh.appendChild(domEl('span', 'lq-code-chip', b.artifact_ref));
    bh.appendChild(domEl('span', 'lq-ws-ts', fmtShortTs(b.timestamp_utc)));

    const field = (k, v, cls = '', key = 'lab.quest.blocker_card') => {
      const it = tip(domEl('div', 'lq-field'), key);
      it.append(domEl('span', `lab-t ${cls}`.trim(), k), domEl('div', 'lq-field-v', v));
      return it;
    };
    const broke = domEl('div', 'lq-col');
    broke.appendChild(tip(domEl('h3', 'lq-title', b.title || ''), 'lab.quest.blocker_card'));
    const fix = domEl('div', 'lq-col');
    if (b.what_broke || b.how_broken_through) {
      broke.appendChild(field('OBSTRUCTION', b.what_broke || '—', 'c-ax'));
      fix.appendChild(field('FIX', b.how_broken_through || '—', 'c-pure'));
    } else if (b.detail) {
      fix.appendChild(field('FIX', b.detail, 'c-pure'));
    }
    if (b.metric_before || b.metric_after) {
      fix.append(
        field('BEFORE', b.metric_before || '—', '', 'lab.quest.blocker_delta'),
        field('AFTER', b.metric_after || '—', '', 'lab.quest.blocker_delta')
      );
    }
    bcard.append(bh, broke, fix);
    blkList.appendChild(bcard);
  }
  panelC.append(hdrC, blkList);
  wrap.appendChild(panelC);

  // PANEL D: "Empirical Discoveries & Cross-Measure Tensions" Wall
  const panelD = domEl('section', 'pn');
  panelD.id = 'lq-panel-discoveries';
  panelD.setAttribute('aria-label', 'Empirical Discoveries and Cross-Measure Tensions Wall');
  const hdrD = panelHeader('D · MEASURE BRIDGES AND TENSIONS · σ-PULLS, e-VALUES, BAYES FACTORS', 'lab.quest.tension_wall', domEl('span', 'lq-count', `${countOf('discoveries')} FRONTS`));

  const discGrid = domEl('div', 'lq-rows');
  for (const d of discoveries) {
    const isHold = String(d.status || '').toUpperCase().includes('HOLD');
    const dcard = domEl('article', 'lq-row');
    const dh = domEl('div', 'lq-col');
    dh.append(
      tip(domEl('span', 'lq-strong', `${d.bridge_or_campaign || d.campaign || ''} · ${d.wave || ''}`), 'lab.quest.tension_wall'),
      tip(domEl('span', statusPillCls(d.status), d.status || 'NO STATUS'), isHold ? 'lab.quest.hold_status' : d.etier === undefined || d.etier === null ? 'lab.quest.tension_wall' : etierTipKey(d.etier)),
      domEl('span', 'lq-ws-ts', fmtShortTs(d.timestamp_utc))
    );
    const what = domEl('div', 'lq-col');
    what.appendChild(tip(domEl('h3', 'lq-title', d.title || ''), 'lab.quest.tension_wall'));
    if (d.sigma_pull || d.headline_stat) what.appendChild(tip(domEl('div', 'fx-t', d.sigma_pull || d.headline_stat), 'lab.quest.sigma_pull'));
    if (d.e_value_or_bf) what.appendChild(tip(domEl('div', 'fx-t', d.e_value_or_bf), 'lab.quest.evalue'));
    what.appendChild(tip(domEl('p', 'lq-text', d.plain_english || d.detail || ''), 'lab.quest.tension_wall'));
    const proof = domEl('div', 'lq-col');
    if ((d.etier !== undefined && d.etier !== null) || d.kernel_scope || d.off_kernel_scope) {
      proof.appendChild(buildFourTupleBar(d));
    }
    if (Array.isArray(d.primary_refs) && d.primary_refs.length > 0) {
      proof.appendChild(tip(domEl('div', 'lq-code-chip', d.primary_refs.join(' · ')), 'lab.quest.tension_wall'));
    }
    dcard.append(dh, what, proof);
    discGrid.appendChild(dcard);
  }
  panelD.append(hdrD, discGrid);
  wrap.appendChild(panelD);

  rootEl.appendChild(wrap);

  return {
    setPaused(nextPaused) {
      const next = Boolean(nextPaused);
      if (paused === next) return;
      paused = next;
      if (paused) {
        disconnectRoomLabWs();
      } else if (!destroyed) {
        wsRetryMs = 2000;
        connectRoomLabWs();
      }
    },
    destroy() {
      destroyed = true;
      paused = true;
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisChange);
      disconnectRoomLabWs();
      if (kWorker) {
        kWorker.terminate();
        kWorker = null;
      }
    },
  };
}
