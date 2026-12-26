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
function etierTipKey(etier, scopeKind = '') {
  const n = Number(etier);
  if (n === 4) return 'lab.quest.etier_e4';
  if (n === 5) return 'lab.quest.etier_e35';
  if (n === 3) return 'lab.quest.etier_e3';
  if (n === 0 && (scopeKind === 'pure_math' || scopeKind === 'runtime_harness')) return 'lab.quest.etier_kernel';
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
  if (etier !== undefined && etier !== null) {
    const em = etierBadgeMeta(etier, scope_kind);
    bar.appendChild(tip(domEl('span', em.cls, em.label), etierTipKey(etier, scope_kind)));
  }
  bar.appendChild(tip(domEl('span', 'lq-pill lq-st-gate', `causal=${causal_status || MISSING}`), 'lab.quest.causal'));

  const items = [
    ['KERNEL SCOPE', kernel_scope || '—'],
    ['OFF-KERNEL SCOPE', off_kernel_scope || '—'],
  ];
  for (const [k, v] of items) {
    const it = tip(domEl('span', 'lq-tuple-item'), 'lab.quest.kernel_scope');
    it.append(domEl('span', 'lq-tuple-k', k), domEl('span', 'lq-tuple-v', v));
    bar.appendChild(it);
  }
  return bar;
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
    if (keys.length === 0 && proofs.size > 0) {
      const txt = `${item.detail || ''} ${item.plain_english || ''}`;
      const toks = txt.match(/\b[a-z][a-z0-9_]{4,}\b/g) || [];
      for (const tok of toks) {
        if (proofs.has(tok) && !keys.includes(tok)) keys.push(tok);
      }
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
    const reqId = ++kReqId;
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
        kWorker.removeEventListener('message', onMsg);
        btnEl.disabled = false;
        const r = m.report || {};
        const t = m.timings || {};
        const ok = r.proves_target === true;
        statusEl.className = ok ? 'lq-pill lq-st-done' : 'lq-pill lq-st-crit';
        statusEl.textContent = ok
          ? `VERIFIED ✓ · ${plain(t.verifyMs)} ms · ${plain(r.decls_checked)} decls`
          : `FAILED · ${r.objection || 'kernel rejection'}`;
        const axTxt = Array.isArray(r.axioms) ? (r.axioms.length ? r.axioms.join(', ') : '0 axioms') : '—';
        outEl.textContent = `nanoda_lib 0.4.33 (wasm32): ok=${ok} · decls=${r.decls_checked ?? '—'} · axioms=[${axTxt}] · standard_only=${Boolean(r.standard_axioms_only)} · ${fig(ratioOf(t.gzBytes, 1024), fixed(1))} KB gz`;
      } else if (m.type === 'error') {
        kWorker.removeEventListener('message', onMsg);
        btnEl.disabled = false;
        statusEl.className = 'lq-pill lq-st-crit';
        statusEl.textContent = `ERROR: ${m.error}`;
        outEl.textContent = String(m.error || 'Verification failed');
      }
    };
    kWorker.addEventListener('message', onMsg);
    kWorker.postMessage({
      id: reqId,
      url: resolved.url,
      targetDecl: resolved.decl,
    });
  }

  // === Top Epistemic Anti-Theater Notice ===
  const notice = tip(domEl('div', 'lq-notice'), 'lab.quest.charter');
  const noticeL = domEl('div', '');
  noticeL.append(
    domEl('span', 'lq-notice-tag', `CHARTER ${doc.charter_id || MISSING} · SPLIT-KERNEL ANTI-THEATER`),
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

  const hudGrid = domEl('div', 'lq-hud-grid');

  const kpiCu = tip(domEl('div', 'lq-kpi'), 'lab.quest.cu_meter');
  const kpiCuK = domEl('div', 'lq-kpi-k');
  kpiCuK.append(domEl('span', '', 'CU SPENT BY THE EXPEDITION'), domEl('span', 'lq-pill lq-st-active', `${fig(percentOf(spentCu, capCu), fixed(2))}% OF CAP`));
  kpiCu.append(
    kpiCuK,
    domEl('div', 'lq-kpi-v is-neon', `${fig(spentCu, fixed(2))} / ${fig(capCu, fixed(1))} CU`),
    buildCuMeterSvg(spentCu, capCu),
    domEl('div', 'lq-kpi-sub', `Breakers: <=${fig(cu.per_run_cap_cu)} CU/run · <=${fig(cu.daily_cap_cu)} CU/day · ${fig(cu.daytime_local_gpu_pct)}% daytime local 5090`)
  );

  const kpiRes = tip(domEl('div', 'lq-kpi'), 'lab.quest.treasury');
  kpiRes.append(
    domEl('div', 'lq-kpi-k', 'COLAB TREASURY vs HARD RESERVE FLOOR'),
    domEl('div', 'lq-kpi-v is-pure', `${fig(cu.reserve_current_cu, (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))} CU`),
    domEl('div', 'lq-kpi-sub', `Hard reserve floor: ${fig(cu.reserve_floor_cu)} CU · In-VM TTL watchdog`)
  );

  const kpiSolved = tip(domEl('div', 'lq-kpi'), 'lab.quest.solved_kpi');
  kpiSolved.append(
    domEl('div', 'lq-kpi-k', 'KERNEL-VERIFIED · BLOCKERS CRACKED'),
    domEl('div', 'lq-kpi-v is-live', `${countOf('solved')} Solved · ${countOf('blockers')} Cracked`),
    domEl('div', 'lq-kpi-sub', `${countOf('discoveries')} empirical tension cards · 4-tuple (etier, causal, kernel, off-kernel)`)
  );

  const kpiFeed = tip(domEl('div', 'lq-kpi'), 'lab.quest.live_kpi');
  const wsKpiVal = domEl('div', 'lq-kpi-v is-neon', `room=lab · ${countOf('entries')} entries`);
  kpiFeed.append(
    domEl('div', 'lq-kpi-k', 'FOREVER APPEND-ONLY LIVE FEED'),
    wsKpiVal,
    domEl('div', 'lq-kpi-sub', 'wss://physproof.thisness.us/?ch=live&room=lab · results of the finished run in /lab-quest.json')
  );

  hudGrid.append(kpiCu, kpiRes, kpiSolved, kpiFeed);
  wrap.appendChild(hudGrid);

  // Visual 4-Wave Expedition Pipeline & Solved/Blocker Ratio Strip (lazy viz_kit)
  const questVizHost = domEl('div', 'vk-two-col');
  wrap.appendChild(questVizHost);
  import(assetUrl('./viz_kit.js'))
    .then((vk) => {
      if (!vk) return;
      const waveSteps = waves.map((w, idx) => {
        const st = String(w.status || 'NO STATUS').toUpperCase();
        const status = st.includes('DONE') || st.includes('PASS') ? 'pass' : st.includes('ACTIVE') ? 'active' : st.includes('GATE') ? 'warn' : 'pending';
        return {
          code: w.id || `W${idx}`,
          status,
          statusLabel: st,
          label: w.name || w.label || w.scope || `Wave ${idx}`,
          sub: w.gate || w.sku || w.target || '',
        };
      });
      if (waveSteps.length) {
        questVizHost.append(
          vk.buildGateStepper({
            title: '4-WAVE EXPEDITION PIPELINE (W0 → W3)',
            icon: 'lab-quest',
            badge: `${waves.length} WAVES`,
            badgeCls: 'c-live',
            steps: waveSteps,
          })
        );
      }
      questVizHost.append(
        vk.buildStackedBar({
          title: 'EXPEDITION ARTIFACT & DISCOVERY BALANCE',
          icon: 'goal',
          rightBadge: `${plain(sumOf(['solved', 'blockers', 'discoveries'], (key) => doc[key]?.length))} RECORDS`,
          rightTone: 'pure',
          compact: true,
          segments: [
            { label: 'Solved', value: solved.length, tone: 'pure' },
            { label: 'Blockers Cracked', value: blockers.length, tone: 'live' },
            { label: 'Tension Cards', value: discoveries.length, tone: 'sorry' },
          ].filter((s) => s.value > 0),
        })
      );
    })
    .catch(() => {});

  // === Colab SKU Badges ===
  const skus = Array.isArray(cu.active_skus) ? cu.active_skus : [];
  if (skus.length) {
    const skuStrip = domEl('div', 'lq-sku-strip');
    for (const sk of skus) {
      const active = String(sk.status || '').toUpperCase().includes('ACTIVE');
      const card = tip(domEl('div', `lq-sku-card${active ? ' is-active' : ''}`), 'lab.quest.sku');
      const top = domEl('div', 'lq-sku-top');
      top.append(
        domEl('span', 'lq-sku-name', sk.sku || 'Colab SKU'),
        domEl('span', 'lq-sku-rate', `${fig(sk.cu_per_hr, fixed(2))} CU/hr`),
        domEl('span', statusPillCls(sk.status), sk.status || 'NO STATUS')
      );
      card.append(top, domEl('div', 'lq-sku-role', sk.role || ''));
      skuStrip.appendChild(card);
    }
    wrap.appendChild(skuStrip);
  }

  // =========================================================================
  // PANEL A: 4-Wave Expedition Matrix (W0 -> W1 -> W2 -> W3) + room=lab
  // =========================================================================
  const panelA = domEl('section', 'lq-panel');
  panelA.id = 'lq-panel-matrix';
  panelA.setAttribute('aria-label', 'Results of the finished 4-wave expedition, and the live room=lab activity ticker');
  const hdrA = tip(domEl('div', 'lq-panel-hdr'), 'lab.quest.wave_matrix');
  const hdrAL = domEl('div', '');
  hdrAL.append(
    domEl('div', 'lq-panel-title', 'PANEL A · THE FOUR WAVES, ALL FINISHED (W0 → W1 → W2 → W3 · C1–C5 · B1–B4)'),
    domEl('div', 'lq-panel-sub', 'Fail-closed Go-Gate DAG (GW0 → G8 → G2/G3/G4/G7 → G6) + live forever-append-only room=lab ticker')
  );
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
  hdrA.append(hdrAL, hdrAR);

  const wavesGrid = domEl('div', 'lq-waves-grid');
  for (const w of waves) {
    const wst = String(w.status || '').toUpperCase();
    const col = domEl('div', `lq-wave-col${wst === 'ACTIVE' ? ' is-active' : wst === 'DONE' ? ' is-done' : ''}`);
    const wh = tip(domEl('div', 'lq-wave-hdr'), 'lab.quest.go_gate');
    const wt = domEl('div', 'lq-wave-top');
    wt.append(
      domEl('span', 'lq-wave-id', `${w.id || 'W?'} · GATE ${w.gate || '—'}`),
      domEl('span', statusPillCls(w.status), w.status || 'NO STATUS')
    );
    const wm = domEl('div', 'lq-wave-meta');
    if (w.cu_budget !== undefined || w.cu_spent !== undefined) {
      wm.appendChild(domEl('span', '', `CU: ${fig(w.cu_spent, fixed(2))} / ${fig(w.cu_budget, fixed(2))}`));
    }
    if (Array.isArray(w.items) && w.items.length > 0) {
      wm.appendChild(domEl('span', '', `${w.items.length} deliverables`));
    }
    wh.append(wt, domEl('div', 'lq-wave-name', w.name || w.title || w.id));
    if (wm.childNodes.length > 0) wh.appendChild(wm);

    const itemsWrap = domEl('div', 'lq-wave-items');
    for (const it of Array.isArray(w.items) ? w.items : []) {
      const ist = String(it.status || '').toUpperCase();
      const icls = ist.includes('DONE')
        ? ' is-done'
        : ist.includes('PROGRESS') || ist.includes('ACTIVE')
          ? ' is-active'
          : ist.includes('GATED') || ist.includes('HOLD')
            ? ' is-gated'
            : '';
      const icard = domEl('div', `lq-item-card${icls}`);
      const ih = tip(domEl('div', 'lq-item-hdr'), ist.includes('HOLD') || ist.includes('GATED') ? 'lab.quest.go_gate' : 'lab.quest.wave_matrix');
      ih.append(
        domEl('span', 'lq-item-code', it.id || ''),
        domEl('span', statusPillCls(it.status), it.status || 'NO STATUS')
      );
      const itags = domEl('div', 'lq-item-tags');
      const itBadge = etierBadgeMeta(it.etier, it.scope_kind);
      itags.append(
        tip(domEl('span', 'lq-code-chip', it.sku || MISSING), 'lab.quest.sku'),
        tip(domEl('span', itBadge.cls, it.etier === 0 ? (it.scope_kind === 'pure_math' ? 'PURE MATH' : 'RUNTIME') : `etier=${plain(it.etier)}`), etierTipKey(it.etier, it.scope_kind)),
        tip(domEl('span', 'lq-code-chip', it.causal_status || MISSING), 'lab.quest.causal')
      );
      icard.append(
        ih,
        tip(domEl('div', 'lq-item-title', it.title || ''), 'lab.quest.wave_matrix'),
        tip(domEl('div', 'lq-item-sum', it.summary || ''), 'lab.quest.wave_matrix'),
        itags
      );
      itemsWrap.appendChild(icard);
    }
    col.append(wh, itemsWrap);
    wavesGrid.appendChild(col);
  }

  // Live room=lab WebSocket Activity Ticker (Forever Append-Only)
  const wsBox = domEl('div', 'lq-ws-box');
  const wsHdr = tip(domEl('div', 'lq-ws-hdr'), 'lab.quest.ticker');
  const wsTitle = domEl('div', 'lq-ws-title');
  const wsDot = domEl('span', 'lq-ws-dot is-conn');
  const wsStatusTxt = domEl('span', '', 'LIVE room=lab ACTIVITY TICKER (FOREVER APPEND-ONLY · CONNECTING…)');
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
    wsCountPill.textContent = `${totalFeedCount} LOGGED (FOREVER)`;
    wsKpiVal.textContent = `room=lab · ${totalFeedCount} events`;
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
        wsStatusTxt.textContent = 'LIVE room=lab ACTIVITY TICKER (CONNECTED · FOREVER APPEND-ONLY)';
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
        wsStatusTxt.textContent = 'LIVE room=lab ACTIVITY TICKER (RECONNECTING…)';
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
      wsStatusTxt.textContent = 'LIVE room=lab ACTIVITY TICKER (OFFLINE SNAPSHOT)';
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
  panelA.append(hdrA, wavesGrid, wsBox);
  wrap.appendChild(panelA);

  // =========================================================================
  // PANEL B: "Things Solved & Kernel-Verified" Cards
  // =========================================================================
  const panelB = domEl('section', 'lq-panel');
  panelB.id = 'lq-panel-solved';
  panelB.setAttribute('aria-label', 'Things Solved and Kernel-Verified');
  const hdrB = tip(domEl('div', 'lq-panel-hdr'), 'lab.quest.solved_card');
  const hdrBL = domEl('div', '');
  hdrBL.append(
    domEl('div', 'lq-panel-title', 'PANEL B · THINGS SOLVED & KERNEL-VERIFIED (IN-BROWSER nanoda_lib 0.4.33 WASM)'),
    domEl('div', 'lq-panel-sub', 'Significance, equations, #print axioms, commit SHA, 4-tuple honesty badge & 1-click browser Wasm verification')
  );
  hdrB.append(hdrBL, domEl('span', 'lq-pill lq-st-done', `${countOf('solved')} CARDS`));

  const solvedGrid = domEl('div', 'lq-solved-grid');
  for (const item of solved) {
    const cardKeys = extractCardProofKeys(item);
    const resolvedClosure = resolveCardClosure(item);
    const primaryKey = resolvedClosure?.key || cardKeys[0] || '';
    const cardMod = item.module || resolvedClosure?.module || '';
    const cardDecl = item.decl || resolvedClosure?.decl || '';
    const hasFile = Boolean(resolvedClosure || primaryKey);
    const listed = resolvedClosure?.listed;
    const recorded = fmtShortTs(item.timestamp_utc);
    const card = domEl('article', `lq-sol-card${Number(item.etier) === 5 ? ' is-e5' : ''}`);
    const top = tip(domEl('div', 'lq-sol-top'), 'lab.quest.solved_card');
    top.append(
      domEl('span', 'lq-pill lq-st-done', `#${plain(item.seq)} · ${item.wave || MISSING}${item.campaign ? ` · ${item.campaign}` : ''} · SOLVED`),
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
    const btnVerify = tip(domEl('button', 'btn btn-xs btn-verify', 'VERIFY IN BROWSER (nanoda_lib Wasm)'), 'lab.quest.verify_wasm');
    btnVerify.type = 'button';
    if (primaryKey) btnVerify.dataset.proofKey = String(primaryKey);
    const vStatus = tip(domEl('span', 'lq-pill lq-st-queued', resolvedClosure ? 'READY · CLICK TO TYPECHECK' : 'DRAWER ONLY'), 'lab.quest.verify_wasm');
    const vOut = tip(domEl('div', 'lq-verify-out', ''), 'lab.quest.verify_wasm');
    btnVerify.addEventListener('click', () => verifyClosureInCard(item, btnVerify, vStatus, vOut));

    if (hasFile) actions.appendChild(btnVerify);
    if (cardMod) {
      const btnSrc = leanMod(domEl('button', 'btn btn-xs', 'OPEN LEAN SOURCE'), cardMod);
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
      const bExtra = tip(domEl('button', 'btn btn-xs btn-verify', `VERIFY ${ek} (nanoda_lib)`), 'lab.quest.verify_wasm');
      bExtra.type = 'button';
      bExtra.dataset.proofKey = String(ek);
      bExtra.addEventListener('click', () => onVerifyProof?.(ek));
      actions.appendChild(bExtra);
    }
    if (hasFile) actions.appendChild(vStatus);

    card.append(
      top,
      tip(domEl('h3', 'lq-sol-title', item.title || ''), 'lab.quest.solved_card'),
      tip(domEl('p', 'lq-sol-plain', item.plain_english || item.detail || ''), 'lab.quest.solved_card')
    );
    if (item.equation) card.appendChild(tip(domEl('div', 'lq-eq-box', item.equation), 'lab.quest.solved_card'));
    card.appendChild(metaRow);
    if (tupleBar) card.appendChild(tupleBar);
    card.append(actions, vOut);
    solvedGrid.appendChild(card);
  }
  panelB.append(hdrB, solvedGrid);
  wrap.appendChild(panelB);

  // =========================================================================
  // PANEL C: "Blockers Hit & How We Broke Through" Chronicle
  // =========================================================================
  const panelC = domEl('section', 'lq-panel');
  panelC.id = 'lq-panel-blockers';
  panelC.setAttribute('aria-label', 'Blockers Hit and How We Broke Through Chronicle');
  const hdrC = tip(domEl('div', 'lq-panel-hdr'), 'lab.quest.blocker_card');
  const hdrCL = domEl('div', '');
  hdrCL.append(
    domEl('div', 'lq-panel-title', 'PANEL C · BLOCKERS HIT & HOW WE BROKE THROUGH CHRONICLE (APPEND-ONLY)'),
    domEl('div', 'lq-panel-sub', 'Real engineering & scientific traps caught by live Tie-Breaker benchmarks and how each obstruction was cracked')
  );
  hdrC.append(hdrCL, domEl('span', 'lq-pill lq-st-crit', `${countOf('blockers')} BREAKTHROUGHS LOGGED`));

  const blkList = domEl('div', 'lq-blk-list');
  for (const b of blockers) {
    const sevOrSt = b.severity || b.status || 'no severity';
    const isHigh = String(sevOrSt).toLowerCase() !== 'critical';
    const bcard = domEl('article', `lq-blk-card${isHigh ? ' is-high' : ''}`);
    const bh = tip(domEl('div', 'lq-blk-hdr'), 'lab.quest.blocker_card');
    bh.append(
      domEl('span', isHigh ? 'lq-pill lq-st-warn' : 'lq-pill lq-st-crit', `#${plain(b.seq)} · ${String(sevOrSt).toUpperCase()}`),
      tip(domEl('span', 'lq-pill lq-st-gate', `${b.gate ? `GATE ${b.gate}` : (b.campaign || 'EXPEDITION')} · ${b.wave || MISSING}`), 'lab.quest.go_gate')
    );
    if (b.artifact_ref) bh.appendChild(domEl('span', 'lq-code-chip', b.artifact_ref));
    bh.appendChild(domEl('span', 'lq-ws-ts', fmtShortTs(b.timestamp_utc)));

    bcard.append(bh, tip(domEl('h3', 'lq-blk-title', b.title || ''), 'lab.quest.blocker_card'));
    if (b.what_broke || b.how_broken_through) {
      const bgrid = domEl('div', 'lq-blk-grid');
      const cBroke = tip(domEl('div', 'lq-blk-cell is-broke'), 'lab.quest.blocker_card');
      cBroke.append(domEl('span', 'lq-blk-k', 'WHAT BROKE / OBSTRUCTION HIT'), domEl('div', 'lq-blk-v', b.what_broke || ''));
      const cFix = tip(domEl('div', 'lq-blk-cell is-fix'), 'lab.quest.blocker_card');
      cFix.append(domEl('span', 'lq-blk-k', 'HOW WE BROKE THROUGH'), domEl('div', 'lq-blk-v', b.how_broken_through || ''));
      bgrid.append(cBroke, cFix);
      bcard.appendChild(bgrid);
    } else if (b.detail) {
      bcard.appendChild(tip(domEl('p', 'lq-sol-plain', b.detail), 'lab.quest.blocker_card'));
    }
    if (b.metric_before || b.metric_after) {
      const delta = tip(domEl('div', 'lq-delta-row'), 'lab.quest.blocker_delta');
      delta.append(
        domEl('span', 'lq-blk-k', 'DELTA:'),
        domEl('span', 'lq-delta-before', b.metric_before || '—'),
        domEl('span', 'lq-delta-arrow', '→'),
        domEl('span', 'lq-delta-after', b.metric_after || '—')
      );
      bcard.appendChild(delta);
    }
    blkList.appendChild(bcard);
  }
  panelC.append(hdrC, blkList);
  wrap.appendChild(panelC);

  // =========================================================================
  // PANEL D: "Empirical Discoveries & Cross-Measure Tensions" Wall
  // =========================================================================
  const panelD = domEl('section', 'lq-panel');
  panelD.id = 'lq-panel-discoveries';
  panelD.setAttribute('aria-label', 'Empirical Discoveries and Cross-Measure Tensions Wall');
  const hdrD = tip(domEl('div', 'lq-panel-hdr'), 'lab.quest.tension_wall');
  const hdrDL = domEl('div', '');
  hdrDL.append(
    domEl('div', 'lq-panel-title', 'PANEL D · EMPIRICAL DISCOVERIES & CROSS-MEASURE TENSIONS WALL'),
    domEl('div', 'lq-panel-sub', 'Real sigma-pulls, e-values, Bayes factors, 9-decade Kerr bounds & Delta M_zp-conditioned cosmology ellipsoids')
  );
  hdrD.append(hdrDL, domEl('span', 'lq-pill lq-st-e3', `${countOf('discoveries')} EMPIRICAL FRONTS`));

  const discGrid = domEl('div', 'lq-disc-grid');
  for (const d of discoveries) {
    const isHold = String(d.status || '').toUpperCase().includes('HOLD');
    const cardCls = isHold
      ? ' is-hold'
      : Number(d.etier) === 4
        ? ' is-e4'
        : Number(d.etier) === 5
          ? ' is-e5'
          : '';
    const dcard = domEl('article', `lq-disc-card${cardCls}`);
    const dh = domEl('div', 'lq-disc-hdr');
    dh.append(
      tip(domEl('span', 'lq-disc-lane', `${d.bridge_or_campaign || d.campaign || ''} · ${d.wave || ''}`), 'lab.quest.tension_wall'),
      domEl('span', 'lq-ws-ts', fmtShortTs(d.timestamp_utc)),
      tip(domEl('span', statusPillCls(d.status || (d.detail ? 'VERIFIED' : 'QUEUED')), d.status || (d.detail ? 'LOGGED' : 'QUEUED')), isHold ? 'lab.quest.hold_status' : etierTipKey(d.etier, d.scope_kind))
    );

    dcard.append(dh, tip(domEl('h3', 'lq-disc-title', d.title || ''), 'lab.quest.tension_wall'));
    if (d.sigma_pull || d.headline_stat || d.e_value_or_bf) {
      const stats = domEl('div', 'lq-disc-stats');
      const s1 = tip(domEl('div', 'lq-stat-chip'), 'lab.quest.sigma_pull');
      s1.append(domEl('span', 'lq-stat-k', 'SIGMA PULL / HEADLINE'), domEl('span', 'lq-stat-v', d.sigma_pull || d.headline_stat || '—'));
      const s2 = tip(domEl('div', 'lq-stat-chip'), 'lab.quest.evalue');
      s2.append(domEl('span', 'lq-stat-k', 'E-VALUE / BAYES FACTOR / SCALE'), domEl('span', 'lq-stat-v', d.e_value_or_bf || '—'));
      stats.append(s1, s2);
      dcard.appendChild(stats);
    }
    dcard.appendChild(tip(domEl('p', 'lq-disc-plain', d.plain_english || d.detail || ''), 'lab.quest.tension_wall'));
    if ((d.etier !== undefined && d.etier !== null) || d.kernel_scope || d.off_kernel_scope) {
      dcard.appendChild(buildFourTupleBar(d));
    }
    if (Array.isArray(d.primary_refs) && d.primary_refs.length > 0) {
      const refs = domEl('div', 'lq-refs-row');
      for (const r of d.primary_refs) refs.appendChild(tip(domEl('span', 'lq-code-chip', r), 'lab.quest.tension_wall'));
      dcard.appendChild(refs);
    }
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
