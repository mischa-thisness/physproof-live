// PhysProof Live — Lazy Forever Cloudflare & Browser Telemetry Observatory
// Loaded strictly on demand via import(assetUrl('/telemetry_ui.js')) when #telemetry or #agents-pop opens.

const TEL_KIND_NUM = { boot: 0, resize: 1, gpu: 2, vitals: 3, heartbeat: 4, leave: 5, agent_req: 6 };
const TEL_ROW_H = 24;
const TEL_POOL_SIZE = 64;

function getSessionActorClass(s) {
  if (!s) return 'human';
  if (s.actor_class === 'agent' || s.actor_class === 'bot' || s.actor_class === 'human') {
    return s.actor_class;
  }
  return Boolean(s.is_bot) ? 'bot' : 'human';
}

export function createTelemetryUi(ctx) {
  const {
    el,
    fmtNum,
    fmtDateClock,
    fmtLocalYmdHm,
    fmtFullLocalUtc,
    fmtAgo,
    getLocalTzShort,
    rootWsUrl,
    isPageVisible,
    applyFreshGlow,
    stampFreshBatch,
    loadLogWasmFactory,
  } = ctx;

  const sessionsBody = el('sessions-body');
  const breakdownsEl = el('breakdowns');
  const inspectorEl = el('inspector');
  const inspSidEl = el('insp-sid');
  const evStreamEl = el('ev-stream');
  const evCountEl = el('ev-count');
  const telSearchEl = el('tel-search');
  const telJumpLiveBtn = el('tel-jump-live');
  const telJumpOldestBtn = el('tel-jump-oldest');
  const telSinceEl = el('tel-since');
  const telCohortGroupEl = el('tel-cohort-group');
  const telCohortHumanBtn = el('tel-cohort-human');
  const telCohortAgentsBtn = el('tel-cohort-agents');
  const telCohortBotsBtn = el('tel-cohort-bots');
  const telCohortAllBtn = el('tel-cohort-all');
  const telBotBadgeEl = el('tel-bot-badge');
  const hudTelActiveBtn = el('hud-tel-active');
  const hudTelSessionsBtn = el('hud-tel-sessions');
  const hudTelAgentsBtn = el('hud-tel-agents');
  const hudTelEventsBtn = el('hud-tel-events');
  const hudTelTtfbBtn = el('hud-tel-ttfb');
  const hudTelBootBtn = el('hud-tel-boot');
  const hudTelH3Btn = el('hud-tel-h3');
  const hudTelWebgpuBtn = el('hud-tel-webgpu');
  const hudTelHzBtn = el('hud-tel-hz');
  const telSessionFilterPillEl = el('tel-session-filter-pill');
  const telArchiveStatsEl = el('tel-archive-stats');
  const telWasmDiagEl = el('tel-wasm-diag');
  const radarMixPillEl = el('radar-mix-pill');
  const radarMixLegendEl = el('radar-mix-legend');
  const radarChipsEl = el('radar-chips');
  const radarRecentBodyEl = el('radar-recent-body');
  const selfVpEl = el('self-vp');
  const telWsStateEl = el('tel-ws-state');
  const telDotEl = el('tel-dot');
  const agPopLiveSummaryEl = el('ag-pop-live-summary');
  const agPopLiveChipsEl = el('ag-pop-live-chips');

  let telWs = null;
  let telReconnectTimer = null;
  const sessionsMap = new Map();
  let selectedSid = null;
  let totalTelEvents = 0;
  let firstTelTs = 0;
  let firstTelSeq = 0;
  let earliestTelSeqLoaded = 0;
  let telLogStore = null;
  let telLogLoading = false;
  let telFallbackEvents = [];
  const telFallbackSeqSet = new Set();
  let telMatchedIndices = [];
  let telSearchQuery = '';
  let telHydrating = false;
  let telHydratedAll = false;
  let telHasMoreSessions = false;
  let telSessionsHydrated = false;
  let telRenderScheduled = false;
  let telPinnedTop = true;
  let telUnseenLive = 0;
  let telDidInitialGlow = false;
  let telCohort = 'human'; // 'human' | 'agents' | 'bots' | 'all'
  let telCohortUserPicked = false;
  let sessionQuickFilter = 'all'; // 'all' | 'active' | 'h3' | 'webgpu' | 'hz'
  let sessionSortBy = 'recent'; // 'recent' | 'ttfb' | 'boot'
  let lastCohortAgg = null; // { total, maps } for inline Deep Session Inspector aggregate breakouts (#46)
  let archiveLoaded = false;
  let lastTelSnapshot = null;
  let agentsPopLoaded = false;
  const telFreshAt = new Map();
  const sessionFreshAt = new Map();

  let telHydrateAbort = null;
  let telHydratePromise = null;
  let telTargetPages = 0;
  let telTablesTimer = null;
  let telTablesDirty = false;
  let telEventsTimer = null;
  let telEventsDirty = false;

  const telVSpacer = document.createElement('div');
  telVSpacer.className = 'vlog-spacer';
  const telVWin = document.createElement('div');
  telVWin.className = 'vlog-window';
  telVSpacer.appendChild(telVWin);
  if (evStreamEl) evStreamEl.replaceChildren(telVSpacer);

  const telPool = [];
  let telLastSpacerH = -1;

  function syncTelCohortUi(effectiveCohort, humanCount, agentCount, genericBotCount, allCount) {
    const isHuman = effectiveCohort === 'human';
    const isAgents = effectiveCohort === 'agents';
    const isBots = effectiveCohort === 'bots';
    const isAll = effectiveCohort === 'all';
    if (telCohortHumanBtn) {
      telCohortHumanBtn.classList.toggle('active', isHuman);
      telCohortHumanBtn.setAttribute('aria-pressed', isHuman ? 'true' : 'false');
      telCohortHumanBtn.textContent = humanCount > 0 ? `HUMAN (${fmtNum(humanCount)})` : 'HUMAN';
    }
    if (telCohortAgentsBtn) {
      telCohortAgentsBtn.classList.toggle('active', isAgents);
      telCohortAgentsBtn.setAttribute('aria-pressed', isAgents ? 'true' : 'false');
      telCohortAgentsBtn.textContent = agentCount > 0 ? `AGENTS (${fmtNum(agentCount)})` : 'AGENTS';
    }
    if (telCohortBotsBtn) {
      telCohortBotsBtn.classList.toggle('active', isBots);
      telCohortBotsBtn.setAttribute('aria-pressed', isBots ? 'true' : 'false');
      telCohortBotsBtn.textContent = genericBotCount > 0 ? `BOTS (${fmtNum(genericBotCount)})` : 'BOTS';
    }
    if (telCohortAllBtn) {
      telCohortAllBtn.classList.toggle('active', isAll);
      telCohortAllBtn.setAttribute('aria-pressed', isAll ? 'true' : 'false');
      telCohortAllBtn.textContent = allCount > 0 ? `ALL (${fmtNum(allCount)})` : 'ALL';
    }
    if (telBotBadgeEl) {
      if (isHuman) {
        telBotBadgeEl.textContent = `${fmtNum(agentCount)} agent · ${fmtNum(genericBotCount)} bot filtered`;
      } else if (isAgents) {
        telBotBadgeEl.textContent = `${fmtNum(agentCount)} AI agent${agentCount === 1 ? '' : 's'} · ${fmtNum(allCount)} total`;
      } else if (isBots) {
        telBotBadgeEl.textContent = `${fmtNum(genericBotCount)} automated bot${genericBotCount === 1 ? '' : 's'} · ${fmtNum(allCount)} total`;
      } else {
        telBotBadgeEl.textContent = `${fmtNum(allCount)} total · ${fmtNum(agentCount)} agent · ${fmtNum(genericBotCount)} bot`;
      }
      telBotBadgeEl.title = `${fmtNum(humanCount)} human · ${fmtNum(agentCount)} AI agent · ${fmtNum(genericBotCount)} automated/headless bot sessions`;
    }
  }

  function renderAgentRadar(
    allArr,
    humanCount,
    agentCount,
    botCount,
    allCount,
    agentBreakPairs,
    effectiveCohort = 'human'
  ) {
    const denom = Math.max(1, humanCount + agentCount + botCount);
    const hPct = Math.round((100 * humanCount) / denom);
    const aPct = Math.round((100 * agentCount) / denom);
    const bPct = Math.max(0, 100 - hPct - aPct);
    const rmH = el('rm-human');
    const rmA = el('rm-agent');
    const rmB = el('rm-bot');
    if (rmH) rmH.style.width = `${hPct}%`;
    if (rmA) rmA.style.width = `${aPct}%`;
    if (rmB) rmB.style.width = `${bPct}%`;

    if (radarMixPillEl) {
      radarMixPillEl.textContent = `${fmtNum(agentCount)} AI AGENT${agentCount === 1 ? '' : 'S'} · ${fmtNum(botCount)} BOT${botCount === 1 ? '' : 'S'}`;
    }
    if (radarMixLegendEl) {
      radarMixLegendEl.textContent = `${fmtNum(humanCount)} human (${hPct}%) · ${fmtNum(agentCount)} AI agents (${aPct}%) · ${fmtNum(botCount)} bots (${bPct}%)`;
    }

    const nonHuman = allArr.filter((s) => getSessionActorClass(s) !== 'human');

    if (radarChipsEl) {
      const cFrag = document.createDocumentFragment();
      const pairs = Array.isArray(agentBreakPairs) && agentBreakPairs.length
        ? agentBreakPairs
        : (() => {
            const m = new Map();
            for (const s of nonHuman) {
              if (getSessionActorClass(s) !== 'agent') continue;
              const lbl = s.agent_name
                ? s.agent_vendor
                  ? `${s.agent_name} (${s.agent_vendor})`
                  : s.agent_name
                : s.browser || 'AI Agent';
              m.set(lbl, (m.get(lbl) || 0) + 1);
            }
            return [...m.entries()].sort((a, b) => b[1] - a[1]);
          })();

      for (const [lbl, cnt] of pairs.slice(0, 10)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'radar-chip';
        btn.title = `Inspect ${lbl} sessions in AGENTS cohort`;
        const nameSpan = document.createElement('span');
        nameSpan.textContent = lbl;
        const cntSpan = document.createElement('span');
        cntSpan.className = 'radar-chip-cnt';
        cntSpan.textContent = fmtNum(cnt);
        btn.append(nameSpan, cntSpan);
        btn.addEventListener('click', () => {
          telCohort = 'agents';
          telCohortUserPicked = true;
          const match = nonHuman.find((s) => {
            const sLbl = s.agent_name
              ? s.agent_vendor
                ? `${s.agent_name} (${s.agent_vendor})`
                : s.agent_name
              : s.browser || '';
            return sLbl === lbl || (s.agent_name && lbl.startsWith(s.agent_name));
          });
          if (match) selectedSid = match.sid;
          renderTelemetryTables();
        });
        cFrag.appendChild(btn);
      }
      if (botCount > 0) {
        const bBtn = document.createElement('button');
        bBtn.type = 'button';
        bBtn.className = 'radar-chip is-bot-chip';
        bBtn.title = 'Inspect automated/headless bot & scraper sessions';
        const bn = document.createElement('span');
        bn.textContent = 'Automated / Headless Bots';
        const bc = document.createElement('span');
        bc.className = 'radar-chip-cnt';
        bc.textContent = fmtNum(botCount);
        bBtn.append(bn, bc);
        bBtn.addEventListener('click', () => {
          telCohort = 'bots';
          telCohortUserPicked = true;
          renderTelemetryTables();
        });
        cFrag.appendChild(bBtn);
      }
      if (!cFrag.childNodes.length) {
        const empty = document.createElement('span');
        empty.className = 'pill pill-muted';
        empty.textContent = 'Listening for AI agents & bots (try curl -H "Accept: text/markdown" https://physproof.thisness.us/ or /mcp)';
        cFrag.appendChild(empty);
      }
      radarChipsEl.replaceChildren(cFrag);
    }

    if (radarRecentBodyEl) {
      const rFrag = document.createDocumentFragment();
      const filteredNonHuman =
        effectiveCohort === 'bots'
          ? nonHuman.filter((s) => getSessionActorClass(s) === 'bot')
          : effectiveCohort === 'agents'
            ? nonHuman.filter((s) => getSessionActorClass(s) === 'agent')
            : nonHuman;
      const recent = filteredNonHuman.slice(0, 6);
      if (!recent.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td');
        td.colSpan = 7;
        td.textContent =
          effectiveCohort === 'bots'
            ? 'No automated / headless bot sessions recorded yet.'
            : effectiveCohort === 'agents'
              ? 'No AI agent sessions recorded yet.'
              : 'No AI agent or bot sessions recorded yet.';
        tr.appendChild(td);
        rFrag.appendChild(tr);
      } else {
        for (const s of recent) {
          const cls = getSessionActorClass(s);
          const isAg = cls === 'agent';
          const tr = document.createElement('tr');
          if (s.sid === selectedSid) tr.classList.add('selected');
          if (isAg) tr.classList.add('is-agent-row');
          else tr.classList.add('is-bot-row');
          tr.addEventListener('click', () => {
            selectedSid = s.sid;
            telCohort = isAg ? 'agents' : 'bots';
            telCohortUserPicked = true;
            renderTelemetryTables();
            renderInspector(s);
          });

          const tdCls = document.createElement('td');
          const pill = document.createElement('span');
          pill.className = isAg
            ? s.agent_verified
              ? 'badge badge-agent badge-agent-verified'
              : 'badge badge-agent'
            : 'badge badge-bot';
          pill.textContent = isAg ? (s.agent_verified ? 'AGENT ✓' : 'AGENT') : 'BOT';
          tdCls.appendChild(pill);

          const tdId = document.createElement('td');
          tdId.textContent = isAg ? s.agent_name || s.browser || 'AI Agent' : s.browser || 'Automated Bot';

          const tdKind = document.createElement('td');
          tdKind.textContent = isAg
            ? [s.agent_kind || 'ai-agent', s.agent_vendor || ''].filter(Boolean).join(' · ')
            : s.detail?.edge?.asOrg || s.gpu_summary || 'headless';

          const eps = Array.isArray(s.endpoints) && s.endpoints.length
            ? s.endpoints
            : Array.isArray(s.detail?.client?.endpoints) && s.detail.client.endpoints.length
              ? s.detail.client.endpoints
              : [s.path || '/'];
          const tdEp = document.createElement('td');
          tdEp.textContent = eps.length > 2 ? `${eps.slice(0, 2).join(', ')} (+${eps.length - 2})` : eps.join(', ');
          tdEp.title = eps.join(', ');

          const sigs = Array.isArray(s.agent_signals) && s.agent_signals.length
            ? s.agent_signals.slice(0, 3).join(' · ')
            : s.detail?.edge?.mcpProtocol
              ? `mcp:${s.detail.edge.mcpProtocol}`
              : s.gpu_summary || 'heuristic';
          const tdSig = document.createElement('td');
          tdSig.className = 'radar-sig-cell';
          tdSig.textContent = sigs;
          tdSig.title = Array.isArray(s.agent_signals) ? s.agent_signals.join(' · ') : sigs;

          const tdEdge = document.createElement('td');
          tdEdge.textContent = `${s.colo || '—'} · ${s.country || '—'}`;
          tdEdge.title = `${s.colo || '—'} · ${s.country || '—'} · ${s.http_proto || 'HTTP'}`;

          const tdSeen = document.createElement('td');
          tdSeen.className = 'num';
          tdSeen.textContent = s.live ? `LIVE · ${fmtAgo(s.last_seen)}` : fmtAgo(s.last_seen);

          tr.append(tdCls, tdId, tdKind, tdEp, tdSig, tdEdge, tdSeen);
          rFrag.appendChild(tr);
        }
      }
      radarRecentBodyEl.replaceChildren(rFrag);
    }
  }

  function syncTelJumpChrome() {
    if (!telJumpLiveBtn) return;
    telJumpLiveBtn.textContent = telUnseenLive > 0 ? `↑ LIVE (+${telUnseenLive})` : '↑ LIVE';
    telJumpLiveBtn.classList.toggle('is-unread', telUnseenLive > 0);
  }

  function updateSelfVp() {
    if (!selfVpEl) return;
    const dpr = +(window.devicePixelRatio || 1).toFixed(2);
    selfVpEl.textContent = `this window: ${window.innerWidth}×${window.innerHeight} @${dpr}x (${Math.round(window.innerWidth * dpr)}×${Math.round(window.innerHeight * dpr)}px)`;
  }

  function updateTelSinceLabel() {
    if (!telSinceEl) return;
    const loaded = telLogStore ? telLogStore.count() : telFallbackEvents.length;
    const total = Math.max(totalTelEvents, loaded);
    const since = firstTelTs ? `${fmtLocalYmdHm(firstTelTs)} ${getLocalTzShort()}` : 'beginning';
    if (telHydrating && loaded < total) {
      telSinceEl.textContent = `(syncing ${fmtNum(loaded)}/${fmtNum(total)} since ${since}…)`;
    } else if (!telHydratedAll && loaded < total) {
      telSinceEl.textContent = `(loaded ${fmtNum(loaded)}/${fmtNum(total)} since ${since} · scroll/search for #1)`;
    } else {
      telSinceEl.textContent = `(forever · ${fmtNum(loaded)} logged since ${since})`;
    }
  }

  function scheduleTelemetryTablesRender() {
    telTablesDirty = true;
    if (ctx.getCurrentMode() !== 'telemetry' || !isPageVisible()) return;
    if (telTablesTimer) return;
    telTablesTimer = setTimeout(() => {
      telTablesTimer = null;
      if (ctx.getCurrentMode() === 'telemetry' && isPageVisible()) {
        requestAnimationFrame(() => {
          if (ctx.getCurrentMode() === 'telemetry' && isPageVisible()) {
            telTablesDirty = false;
            renderTelemetryTables();
          }
        });
      }
    }, 250);
  }

  function scheduleTelEventsRender() {
    telEventsDirty = true;
    if (ctx.getCurrentMode() !== 'telemetry' || !isPageVisible()) return;
    if (telEventsTimer) return;
    telEventsTimer = setTimeout(() => {
      telEventsTimer = null;
      if (ctx.getCurrentMode() === 'telemetry' && isPageVisible()) {
        requestAnimationFrame(() => {
          if (ctx.getCurrentMode() === 'telemetry' && isPageVisible()) {
            telEventsDirty = false;
            renderTelEvents();
          }
        });
      }
    }, 120);
  }

  function telEventSearchText(ev, seq) {
    return `#${seq} ${ev.kind || ''} ${ev.source || 'live'} ${ev.sid || ''} ${ev.colo || ''} ${ev.browser || ''} ${ev.summary || ''}`;
  }

  function ingestTelEvent(ev) {
    if (!ev) return false;
    const seq = Number(ev.seq) || 0;
    if (seq > 0 && (earliestTelSeqLoaded === 0 || seq < earliestTelSeqLoaded)) earliestTelSeqLoaded = seq;
    if (ev.ts > 0 && (firstTelTs === 0 || ev.ts < firstTelTs)) firstTelTs = ev.ts;
    const searchStr = telEventSearchText(ev, seq);
    if (telLogStore) {
      return telLogStore.push(seq, ev.ts || 0, TEL_KIND_NUM[ev.kind] ?? 0, ev.source === 'ae_backfill' ? 1 : 0, searchStr, ev);
    }
    if (seq > 0 && telFallbackSeqSet.has(seq)) return false;
    if (seq > 0) telFallbackSeqSet.add(seq);
    telFallbackEvents.push(ev);
    return true;
  }

  function ingestTelBatch(evs) {
    if (!evs || !evs.length) return 0;
    if (telLogStore && typeof telLogStore.pushBatch === 'function') {
      const items = [];
      for (let i = 0; i < evs.length; i++) {
        const ev = evs[i];
        if (!ev) continue;
        const seq = Number(ev.seq) || 0;
        if (seq > 0 && (earliestTelSeqLoaded === 0 || seq < earliestTelSeqLoaded)) earliestTelSeqLoaded = seq;
        if (ev.ts > 0 && (firstTelTs === 0 || ev.ts < firstTelTs)) firstTelTs = ev.ts;
        items.push({
          seq,
          ts: ev.ts || 0,
          kindNum: TEL_KIND_NUM[ev.kind] ?? 0,
          flags: ev.source === 'ae_backfill' ? 1 : 0,
          searchText: telEventSearchText(ev, seq),
          obj: ev,
        });
      }
      return telLogStore.pushBatch(items);
    }
    let added = 0;
    for (const e of evs) {
      if (ingestTelEvent(e)) added++;
    }
    return added;
  }

  async function ensureTelLogStore() {
    if (telLogStore || telLogLoading) return;
    telLogLoading = true;
    try {
      const mod = await loadLogWasmFactory();
      const st = await mod.createWasmLogStore();
      if (telFallbackEvents.length) {
        const items = telFallbackEvents.map((ev) => {
          const seq = Number(ev.seq) || 0;
          return {
            seq,
            ts: ev.ts || 0,
            kindNum: TEL_KIND_NUM[ev.kind] ?? 0,
            flags: ev.source === 'ae_backfill' ? 1 : 0,
            searchText: telEventSearchText(ev, seq),
            obj: ev,
          };
        });
        st.pushBatch(items);
      }
      telLogStore = st;
      ctx.setSharedSparkWasm(st);
      telFallbackEvents = [];
      telFallbackSeqSet.clear();
      renderTelEvents();
      ctx.onSparkWasmReady();
    } catch (_) {
      telLogLoading = false;
    }
  }

  // Demand-driven lossless hydration back to telemetry event #1
  async function hydrateAllTelemetryHistory(maxPages = Infinity) {
    if (telHydrating && telHydratePromise) {
      telTargetPages = Math.max(telTargetPages, maxPages);
      return telHydratePromise;
    }
    const needSessions = telHasMoreSessions && !telSessionsHydrated;
    const needEvents = maxPages > 0 && !telHydratedAll;
    if (!needSessions && !needEvents) return;
    telHydrating = true;
    telTargetPages = maxPages;
    if (telHydrateAbort) {
      try { telHydrateAbort.abort(); } catch (_) {}
    }
    telHydrateAbort = new AbortController();
    const { signal } = telHydrateAbort;
    updateTelSinceLabel();
    let telPendingAdded = 0;
    const run = (async () => {
      try {
        await ensureTelLogStore();
        if (needSessions) {
          let sOffset = sessionsMap.size;
          while (ctx.getCurrentMode() === 'telemetry' && !signal.aborted) {
            const r = await fetch(`/?log=sessions&limit=500&offset=${sOffset}`, { signal });
            if (!r.ok) break;
            const page = await r.json();
            const sRows = Array.isArray(page.sessions) ? page.sessions : [];
            for (const s of sRows) sessionsMap.set(s.sid, s);
            if (sRows.length) scheduleTelemetryTablesRender();
            sOffset += sRows.length;
            if (!page.has_more || !sRows.length) {
              telSessionsHydrated = true;
              telHasMoreSessions = false;
              break;
            }
            await new Promise((res) => setTimeout(res, 16));
          }
        }
        let telPages = 0;
        while (ctx.getCurrentMode() === 'telemetry' && !signal.aborted && telPages < telTargetPages && !telHydratedAll) {
          const cursor = earliestTelSeqLoaded;
          if (cursor <= 1 || (firstTelSeq > 0 && cursor <= firstTelSeq)) {
            telHydratedAll = true;
            break;
          }
          const r = await fetch(`/?log=telemetry&before_seq=${cursor}&limit=1000`, { signal });
          if (!r.ok) break;
          const page = await r.json();
          if (page.first_seq) firstTelSeq = page.first_seq;
          if (page.first_ts && (firstTelTs === 0 || page.first_ts < firstTelTs)) firstTelTs = page.first_ts;
          if (page.total_events) totalTelEvents = Math.max(totalTelEvents, page.total_events);
          const evs = Array.isArray(page.events) ? page.events : [];
          if (!evs.length) {
            telHydratedAll = true;
            break;
          }
          const added = ingestTelBatch(evs);
          telPages++;
          if (added > 0) {
            telPendingAdded += added;
            if (telPages % 3 === 0) {
              renderTelEvents();
              telPendingAdded = 0;
            } else {
              updateTelSinceLabel();
            }
          }
          if (!page.has_more_before) {
            telHydratedAll = true;
            break;
          }
          await new Promise((res) => setTimeout(res, 16));
        }
      } catch (_) {
      } finally {
        if (telPendingAdded > 0) renderTelEvents();
        telHydrating = false;
        telHydratePromise = null;
        telTargetPages = 0;
        updateTelSinceLabel();
      }
    })();
    telHydratePromise = run;
    return run;
  }

  function renderTelemetryTables() {
    const allArr = [...sessionsMap.values()].sort((a, b) => b.last_seen - a.last_seen);
    const humanArr = [];
    const agentArr = [];
    const botArr = [];
    for (const s of allArr) {
      const cls = getSessionActorClass(s);
      if (cls === 'agent') agentArr.push(s);
      else if (cls === 'bot') botArr.push(s);
      else humanArr.push(s);
    }
    const effectiveCohort =
      !telCohortUserPicked && telCohort === 'human' && humanArr.length === 0 && allArr.length > 0
        ? 'all'
        : telCohort;
    const arr =
      effectiveCohort === 'human'
        ? humanArr
        : effectiveCohort === 'agents'
          ? agentArr
          : effectiveCohort === 'bots'
            ? botArr
            : allArr;
    const snapAllTotals = lastTelSnapshot?.totals || null;
    const snapCohortTotals =
      effectiveCohort === 'human'
        ? lastTelSnapshot?.human_totals || null
        : effectiveCohort === 'agents'
          ? lastTelSnapshot?.agent_totals || null
          : effectiveCohort === 'bots'
            ? lastTelSnapshot?.bot_totals || null
            : snapAllTotals;
    const snapCohortBreakdowns =
      effectiveCohort === 'human'
        ? lastTelSnapshot?.human_breakdowns || null
        : effectiveCohort === 'agents'
          ? lastTelSnapshot?.agent_breakdowns || null
          : effectiveCohort === 'bots'
            ? lastTelSnapshot?.bot_breakdowns || null
            : lastTelSnapshot?.breakdowns || null;
    const useSnapTotals = Boolean(telHasMoreSessions && snapCohortTotals);
    const totalAgentSessions = Math.max(agentArr.length, Number(snapAllTotals?.agent_sessions) || 0);
    const totalGenericBots = Math.max(
      botArr.length,
      Number(
        snapAllTotals?.generic_bot_sessions ??
          Math.max(0, (Number(snapAllTotals?.bot_sessions) || 0) - totalAgentSessions)
      )
    );
    const totalAllSessions = Math.max(allArr.length, Number(snapAllTotals?.total_sessions) || 0);
    const totalHumanSessions = Math.max(humanArr.length, Number(lastTelSnapshot?.human_totals?.total_sessions) || 0);
    syncTelCohortUi(effectiveCohort, totalHumanSessions, totalAgentSessions, totalGenericBots, totalAllSessions);
    const snapAgentPairs = Array.isArray(lastTelSnapshot?.agent_breakdowns?.agents)
      ? lastTelSnapshot.agent_breakdowns.agents.map((x) => [x.label, x.count])
      : null;
    renderAgentRadar(
      allArr,
      totalHumanSessions,
      totalAgentSessions,
      totalGenericBots,
      totalAllSessions,
      snapAgentPairs,
      effectiveCohort
    );
    if (el('t-agents')) el('t-agents').textContent = fmtNum(totalAgentSessions);
    if (el('t-agents-sub')) el('t-agents-sub').textContent = `${fmtNum(totalGenericBots)} bots · ${fmtNum(totalHumanSessions)} human`;

    const active = useSnapTotals
      ? Number(snapCohortTotals.active_sessions) || 0
      : arr.filter((s) => s.live).length;
    const shownSessions = useSnapTotals
      ? Number(snapCohortTotals.total_sessions) || arr.length
      : arr.length;
    const total = arr.length || 1;
    const calcQ = (vals) => {
      if (telLogStore) return telLogStore.quantiles(vals);
      const c = vals.filter((v) => v > 0).sort((a, b) => a - b);
      const p50 = c.length ? c[Math.floor(c.length / 2)] : 0;
      const p95 = c.length ? c[Math.floor(((c.length - 1) * 95) / 100)] : 0;
      return { p50, p95 };
    };

    el('t-active').textContent = String(active);
    el('t-sessions').textContent = fmtNum(shownSessions);
    el('t-sessions').title = `${fmtNum(totalHumanSessions)} human · ${fmtNum(totalAgentSessions)} AI agent · ${fmtNum(totalGenericBots)} bot (${effectiveCohort.toUpperCase()} cohort)`;
    el('t-events').textContent = fmtNum(Math.max(totalTelEvents, telLogStore ? telLogStore.count() : telFallbackEvents.length));

    const qTtfb = useSnapTotals
      ? { p50: Number(snapCohortTotals.median_ttfb_ms) || 0, p95: Number(snapCohortTotals.p95_ttfb_ms) || 0 }
      : calcQ(arr.map((s) => s.ttfb_ms));
    const qBoot = useSnapTotals
      ? { p50: Number(snapCohortTotals.median_boot_ms) || 0, p95: Number(snapCohortTotals.p95_boot_ms) || 0 }
      : calcQ(arr.map((s) => s.cold_boot_ms));
    el('t-ttfb').textContent = qTtfb.p50 ? `${qTtfb.p50.toFixed(1)}ms` : '—';
    el('t-ttfb').title = qTtfb.p95 ? `p50 ${qTtfb.p50.toFixed(1)}ms · p95 ${qTtfb.p95.toFixed(1)}ms (log.wasm)` : '';
    el('t-boot').textContent = qBoot.p50 ? `${qBoot.p50.toFixed(1)}ms` : '—';
    el('t-boot').title = qBoot.p95 ? `p50 ${qBoot.p50.toFixed(1)}ms · p95 ${qBoot.p95.toFixed(1)}ms (log.wasm)` : '';
    el('t-h3').textContent = useSnapTotals
      ? `${Number(snapCohortTotals.http3_pct) || 0}%`
      : `${arr.length ? Math.round((100 * arr.filter((s) => s.http_proto === 'HTTP/3').length) / total) : 0}%`;
    el('t-webgpu').textContent = useSnapTotals
      ? `${Number(snapCohortTotals.webgpu_pct) || 0}%`
      : `${arr.length ? Math.round((100 * arr.filter((s) => s.webgpu).length) / total) : 0}%`;
    el('t-hz').textContent = useSnapTotals
      ? `${Number(snapCohortTotals.high_hz_pct) || 0}%`
      : `${arr.length ? Math.round((100 * arr.filter((s) => s.hz >= 100).length) / total) : 0}%`;

    const frag = document.createDocumentFragment();
    let displayArr = arr;
    if (sessionQuickFilter === 'active') displayArr = arr.filter((s) => s.live);
    else if (sessionQuickFilter === 'h3') displayArr = arr.filter((s) => s.http_proto === 'HTTP/3');
    else if (sessionQuickFilter === 'webgpu') displayArr = arr.filter((s) => s.webgpu);
    else if (sessionQuickFilter === 'hz') displayArr = arr.filter((s) => s.hz >= 100);
    if (sessionSortBy === 'ttfb') {
      displayArr = displayArr.slice().sort((a, b) => (a.ttfb_ms || 1e9) - (b.ttfb_ms || 1e9));
    } else if (sessionSortBy === 'boot') {
      displayArr = displayArr.slice().sort((a, b) => (a.cold_boot_ms || 1e9) - (b.cold_boot_ms || 1e9));
    }
    if (telSessionFilterPillEl) {
      const fParts = [];
      if (sessionQuickFilter !== 'all') fParts.push(`filter: ${sessionQuickFilter.toUpperCase()}`);
      if (sessionSortBy !== 'recent') fParts.push(`sort: fastest ${sessionSortBy.toUpperCase()}`);
      telSessionFilterPillEl.hidden = fParts.length === 0;
      telSessionFilterPillEl.textContent = fParts.length ? `${fParts.join(' · ')} (${displayArr.length}/${arr.length}) ✕` : '';
    }
    hudTelActiveBtn?.classList.toggle('is-active-filter', sessionQuickFilter === 'active');
    hudTelAgentsBtn?.classList.toggle('is-active-filter', effectiveCohort === 'agents');
    hudTelH3Btn?.classList.toggle('is-active-filter', sessionQuickFilter === 'h3');
    hudTelWebgpuBtn?.classList.toggle('is-active-filter', sessionQuickFilter === 'webgpu');
    hudTelHzBtn?.classList.toggle('is-active-filter', sessionQuickFilter === 'hz');
    hudTelTtfbBtn?.classList.toggle('is-active-filter', sessionSortBy === 'ttfb');
    hudTelBootBtn?.classList.toggle('is-active-filter', sessionSortBy === 'boot');

    // Compute inline cohort aggregate maps for Deep Session Inspector hover/click breakouts (#46)
    const aggTally = (fn) => {
      const m = new Map();
      for (const x of arr) {
        const k = fn(x) || 'unknown';
        m.set(k, (m.get(k) || 0) + 1);
      }
      return { map: m, pairs: [...m.entries()].sort((a, b) => b[1] - a[1]) };
    };
    const hzBucketOf = (x) => (x.hz >= 200 ? '240Hz+' : x.hz >= 100 ? '120-165Hz' : x.hz > 0 ? '60Hz' : 'unmeasured');
    lastCohortAgg = {
      total: Math.max(1, arr.length),
      actor: aggTally((x) => getSessionActorClass(x)),
      browser: aggTally((x) => x.browser),
      os: aggTally((x) => (getSessionActorClass(x) === 'agent' && x.agent_vendor ? x.agent_vendor : `${x.os} (${x.cpu_arch})`)),
      form: aggTally((x) => x.form_factor),
      hz: aggTally(hzBucketOf),
      gpu: aggTally((x) => x.gpu_summary),
      colo: aggTally((x) => `${x.colo} · ${x.country}`),
      proto: aggTally((x) => x.http_proto),
    };

    for (const s of displayArr) {
      const actorClass = getSessionActorClass(s);
      const isAgent = actorClass === 'agent';
      const isGenericBot = actorClass === 'bot';
      const isEdgeOnly = s.vw === 0 && s.vh === 0;
      const tr = document.createElement('tr');
      if (s.sid === selectedSid) tr.classList.add('selected');
      if (isAgent) tr.classList.add('is-agent-row');
      else if (isGenericBot && (effectiveCohort === 'all' || effectiveCohort === 'bots')) tr.classList.add('is-bot-row');
      applyFreshGlow(tr, sessionFreshAt, s.sid, 'tr-fresh');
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
      if (isAgent) {
        const agPill = document.createElement('span');
        agPill.className = s.agent_verified ? 'badge badge-agent badge-agent-verified' : 'badge badge-agent';
        agPill.textContent = s.agent_verified ? 'AGENT ✓' : 'AGENT';
        agPill.title = [s.agent_name || s.browser, s.agent_vendor, s.agent_kind, s.agent_verified ? 'verified' : '']
          .filter(Boolean)
          .join(' · ');
        tdState.appendChild(agPill);
      } else if (isGenericBot && (effectiveCohort === 'all' || effectiveCohort === 'bots')) {
        const botPill = document.createElement('span');
        botPill.className = 'badge badge-bot';
        botPill.textContent = 'BOT';
        botPill.title = 'Detected automated / headless bot session';
        tdState.appendChild(botPill);
      }

      const tdVp = document.createElement('td');
      if (isEdgeOnly) {
        const eps = Array.isArray(s.detail?.client?.endpoints) ? s.detail.client.endpoints : [];
        tdVp.textContent = eps.length > 1 ? `${s.path || '/'} (+${eps.length - 1})` : s.path || '/';
        tdVp.title = eps.length ? `Edge endpoints: ${eps.join(', ')}` : `Edge endpoint: ${s.path || '/'}`;
      } else {
        tdVp.className = s.live ? 'vp-flash' : '';
        tdVp.textContent = `${s.vw}×${s.vh} @${s.dpr}x`;
        tdVp.title = `Physical: ${Math.round(s.vw * s.dpr)}×${Math.round(s.vh * s.dpr)}px | Resizes: ${s.resize_count}`;
      }

      const tdHz = document.createElement('td');
      tdHz.className = s.hz >= 100 ? 'c-pure' : '';
      tdHz.textContent = s.hz ? `${s.hz}Hz` : '—';

      const tdForm = document.createElement('td');
      tdForm.textContent = (s.form_factor || 'unknown').toUpperCase();

      const tdBrowser = document.createElement('td');
      if (isAgent && s.agent_name) {
        tdBrowser.textContent = s.agent_kind ? `${s.agent_name} [${s.agent_kind}]` : s.agent_name;
        tdBrowser.title = `${s.agent_name}${s.agent_vendor ? ' · ' + s.agent_vendor : ''} (${(s.agent_signals || []).join(', ')})`;
      } else {
        tdBrowser.textContent = s.browser || 'Unknown';
      }

      const tdOs = document.createElement('td');
      tdOs.textContent = isAgent && s.agent_vendor ? s.agent_vendor : `${s.os} (${s.cpu_arch})`;

      const tdGpu = document.createElement('td');
      if (isEdgeOnly && isAgent) {
        const acc = (s.detail?.edge?.accept || 'HTTP').split(',')[0];
        tdGpu.textContent = `[EDGE] ${acc}`;
        tdGpu.title = `Accept: ${s.detail?.edge?.accept || '—'} · Mode: ${s.detail?.edge?.accessMode || 'edge-http'}`;
      } else {
        const gpuTag = s.webgpu ? (s.subgroups ? 'WGPU+SG' : 'WGPU') : 'NO-WGPU';
        tdGpu.textContent = `[${gpuTag}] ${s.gpu_summary}`;
        tdGpu.title = s.gpu_summary;
      }

      const tdEdge = document.createElement('td');
      tdEdge.textContent = `${s.colo} · ${s.country} · ${s.http_proto}`;

      const tdPerf = document.createElement('td');
      tdPerf.className = 'num';
      tdPerf.textContent = isEdgeOnly
        ? `${fmtNum(s.event_count)} req`
        : `${s.cold_boot_ms ? s.cold_boot_ms.toFixed(1) + 'ms' : '—'} / ${s.ttfb_ms ? s.ttfb_ms.toFixed(0) + 'ms' : '—'}`;

      tr.append(tdState, tdVp, tdHz, tdForm, tdBrowser, tdOs, tdGpu, tdEdge, tdPerf);
      frag.appendChild(tr);
    }
    sessionsBody.replaceChildren(frag);

    const selectedInCohort = selectedSid ? displayArr.find((x) => x.sid === selectedSid) : null;
    if (selectedInCohort) {
      renderInspector(selectedInCohort);
    } else if (displayArr.length > 0) {
      selectedSid = displayArr[0].sid;
      renderInspector(displayArr[0]);
    } else {
      selectedSid = null;
      inspSidEl.textContent = effectiveCohort === 'agents' ? 'no AI agents yet' : 'no sessions match filter';
      inspectorEl.replaceChildren();
    }

    const tally = (fn) => {
      const m = new Map();
      for (const x of arr) {
        const k = fn(x) || 'unknown';
        m.set(k, (m.get(k) || 0) + 1);
      }
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    };
    const fromSnapPairs = (list) => (Array.isArray(list) ? list.map((x) => [x.label, x.count]) : []);
    const agentPairs = useSnapTotals && snapCohortBreakdowns
      ? fromSnapPairs(snapCohortBreakdowns.agents)
      : tally((x) =>
          x.agent_name
            ? x.agent_vendor
              ? `${x.agent_name} (${x.agent_vendor})`
              : x.agent_name
            : getSessionActorClass(x) === 'agent'
              ? x.browser
              : ''
        ).filter(([k]) => k && k !== 'unknown');
    const agentKindPairs = useSnapTotals && snapCohortBreakdowns
      ? fromSnapPairs(snapCohortBreakdowns.agent_kinds)
      : tally((x) => x.agent_kind || '').filter(([k]) => k && k !== 'unknown');
    const actorMixPairs = useSnapTotals && snapCohortBreakdowns
      ? fromSnapPairs(snapCohortBreakdowns.actor_classes)
      : tally((x) => getSessionActorClass(x));

    const mcpToolPairs = (() => {
      const m = new Map();
      const addMcpPath = (ep) => {
        if (typeof ep !== 'string') return;
        const match = ep.match(/^\/mcp\/((?:tool|res|method):[a-zA-Z0-9_/:.-]+)$/);
        if (match) m.set(match[1], (m.get(match[1]) || 0) + 1);
      };
      for (const s of arr) {
        const eps = Array.isArray(s.endpoints) && s.endpoints.length
          ? s.endpoints
          : Array.isArray(s.detail?.client?.endpoints) && s.detail.client.endpoints.length
            ? s.detail.client.endpoints
            : [s.path || ''];
        for (const ep of eps) addMcpPath(ep);
      }
      if (!m.size && useSnapTotals && snapCohortBreakdowns && Array.isArray(snapCohortBreakdowns.mcp_tools)) {
        return fromSnapPairs(snapCohortBreakdowns.mcp_tools);
      }
      return [...m.entries()].sort((a, b) => b[1] - a[1]);
    })();

    const cards = useSnapTotals && snapCohortBreakdowns
      ? [
          ...(effectiveCohort !== 'human' && (agentPairs.length || effectiveCohort === 'agents')
            ? [
                ['AI AGENTS', agentPairs.length ? agentPairs : [['none recorded yet', 0]]],
                ['AGENT KINDS', agentKindPairs.length ? agentKindPairs : [['none recorded yet', 0]]],
                ...(mcpToolPairs.length || effectiveCohort === 'agents'
                  ? [['TOP MCP TOOLS', mcpToolPairs.length ? mcpToolPairs : [['no tool calls yet', 0]]]]
                  : []),
              ]
            : []),
          ...(effectiveCohort === 'all' ? [['ACTOR MIX', actorMixPairs]] : []),
          ['BROWSERS / CLIENTS', fromSnapPairs(snapCohortBreakdowns.browsers)],
          ['OS / VENDORS', fromSnapPairs(snapCohortBreakdowns.os)],
          ['FORM FACTORS', fromSnapPairs(snapCohortBreakdowns.form_factors)],
          ['REFRESH RATES', fromSnapPairs(snapCohortBreakdowns.refresh_rates)],
          ['GPUs', fromSnapPairs(snapCohortBreakdowns.gpus)],
          ['CLOUDFLARE PoPs', fromSnapPairs(snapCohortBreakdowns.colos)],
          ['PROTOCOLS', fromSnapPairs(snapCohortBreakdowns.protocols)],
        ]
      : [
          ...(effectiveCohort !== 'human' && (agentPairs.length || effectiveCohort === 'agents')
            ? [
                ['AI AGENTS', agentPairs.length ? agentPairs : [['none recorded yet', 0]]],
                ['AGENT KINDS', agentKindPairs.length ? agentKindPairs : [['none recorded yet', 0]]],
                ...(mcpToolPairs.length || effectiveCohort === 'agents'
                  ? [['TOP MCP TOOLS', mcpToolPairs.length ? mcpToolPairs : [['no tool calls yet', 0]]]]
                  : []),
              ]
            : []),
          ...(effectiveCohort === 'all' ? [['ACTOR MIX', actorMixPairs]] : []),
          ['BROWSERS / CLIENTS', tally((x) => x.browser)],
          ['OS / VENDORS', tally((x) => (getSessionActorClass(x) === 'agent' && x.agent_vendor ? x.agent_vendor : `${x.os} (${x.cpu_arch})`))],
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
    const actorClass = getSessionActorClass(session);
    const endpointsList =
      Array.isArray(c.endpoints) && c.endpoints.length ? c.endpoints : [session.path || '/'];
    const signalsList = Array.isArray(session.agent_signals) ? session.agent_signals : [];

    const groups = [
      [
        'ACTOR & AGENT IDENTITY',
        [
          ['Actor Class', `${actorClass.toUpperCase()}${session.agent_kind ? ` (${session.agent_kind})` : ''}`],
          [
            'Agent / Vendor',
            session.agent_name
              ? `${session.agent_name}${session.agent_vendor ? ` · ${session.agent_vendor}` : ''}`
              : actorClass === 'human'
                ? '— (Human Browser)'
                : '— (Unidentified Automated)',
          ],
          [
            'Verification',
            session.agent_verified
              ? `VERIFIED (${e.signatureAgent || e.verifiedBotCategory || 'Web Bot Auth'})`
              : e.hasWebBotAuth
                ? 'RFC 9421 Signature Present'
                : 'Unverified',
          ],
          ['Signals', signalsList.length ? signalsList.join(' · ') : 'none'],
          [
            'Access / Accept',
            `${e.accessMode || 'browser-js'}${e.mcpProtocol ? ` · MCP ${e.mcpProtocol}` : ''} · Accept: ${e.accept || '—'}`,
          ],
          [
            'WebMCP / Auto',
            `WebMCP=${c.webmcp ? 'YES' : 'no'} · webdriver=${c.webdriver ? 'YES' : 'no'}${Array.isArray(c.automationHints) && c.automationHints.length ? ` (${c.automationHints.join(', ')})` : ''}`,
          ],
          ['Endpoints Seen', endpointsList.join(', ')],
        ],
      ],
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
          ['User-Agent', c.ua || e.rawUa || '—'],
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

    const aggLookup = {
      'Actor Class': { cat: 'actor', key: actorClass, label: 'ACTOR CLASS BREAKOUT' },
      'Refresh Rate': { cat: 'hz', key: session.hz >= 200 ? '240Hz+' : session.hz >= 100 ? '120-165Hz' : session.hz > 0 ? '60Hz' : 'unmeasured', label: 'REFRESH RATE BREAKOUT' },
      'Form Factor': { cat: 'form', key: session.form_factor || 'unknown', label: 'FORM FACTOR BREAKOUT' },
      'Browser': { cat: 'browser', key: session.browser || 'unknown', label: 'BROWSER BREAKOUT' },
      'OS & Platform': { cat: 'os', key: actorClass === 'agent' && session.agent_vendor ? session.agent_vendor : `${session.os} (${session.cpu_arch})`, label: 'OS / PLATFORM BREAKOUT' },
      'WebGL2 GPU': { cat: 'gpu', key: session.gpu_summary || 'unknown', label: 'GPU BREAKOUT' },
      'PoP / Location': { cat: 'colo', key: `${session.colo} · ${session.country}`, label: 'EDGE PoP BREAKOUT' },
      'Protocol / TLS': { cat: 'proto', key: session.http_proto || 'unknown', label: 'PROTOCOL BREAKOUT' },
    };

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
        const aggSpec = lastCohortAgg && aggLookup[k];
        let breakoutEl = null;
        if (aggSpec && lastCohortAgg[aggSpec.cat]) {
          const bucket = lastCohortAgg[aggSpec.cat];
          const cnt = bucket.map.get(aggSpec.key) || 0;
          if (cnt > 0) {
            const pct = Math.round((100 * cnt) / lastCohortAgg.total);
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'insp-agg-pill';
            chip.textContent = `${cnt}/${lastCohortAgg.total} · ${pct}%`;
            chip.title = `Cohort share (${aggSpec.label}) — click to expand full breakout`;
            breakoutEl = document.createElement('div');
            breakoutEl.className = 'insp-agg-breakout';
            breakoutEl.hidden = true;
            for (const [bLbl, bCnt] of bucket.pairs.slice(0, 8)) {
              const br = document.createElement('div');
              br.className = `insp-agg-row${bLbl === aggSpec.key ? ' is-self' : ''}`;
              const bl = document.createElement('span'); bl.textContent = bLbl;
              const bv = document.createElement('span'); bv.textContent = `${bCnt} (${Math.round((100 * bCnt) / lastCohortAgg.total)}%)`;
              br.append(bl, bv);
              breakoutEl.appendChild(br);
            }
            chip.addEventListener('click', () => {
              breakoutEl.hidden = !breakoutEl.hidden;
              chip.classList.toggle('is-open', !breakoutEl.hidden);
            });
            ev.appendChild(chip);
          }
        }
        row.append(ek, ev);
        sec.appendChild(row);
        if (breakoutEl) sec.appendChild(breakoutEl);
      }
      frag.appendChild(sec);
    }
    inspectorEl.replaceChildren(frag);
  }

  function initTelPool() {
    if (telPool.length || !telVWin) return;
    const frag = document.createDocumentFragment();
    for (let p = 0; p < TEL_POOL_SIZE; p++) {
      const row = document.createElement('div');
      row.className = 'tel-ev-row';
      row.style.transform = 'translate3d(0,-9999px,0)';
      const sq = document.createElement('span');
      sq.className = 'tel-ev-seq';
      const t = document.createElement('span');
      t.className = 'tel-ev-t';
      const k = document.createElement('span');
      k.className = 'tel-ev-k';
      const s = document.createElement('span');
      s.className = 'tel-ev-s';
      row.append(sq, t, k, s);
      telPool.push({ row, sq, t, k, s, boundSeq: -1, boundY: -9999, boundIdx: -1 });
      frag.appendChild(row);
    }
    telVWin.style.transform = 'translate3d(0,0,0)';
    telVWin.replaceChildren(frag);
  }

  function renderTelEventsWindow() {
    telRenderScheduled = false;
    if (!evStreamEl) return;
    initTelPool();
    const n = telMatchedIndices.length;
    const spH = Math.max(n * TEL_ROW_H, evStreamEl.clientHeight || 160);
    if (spH !== telLastSpacerH) {
      telVSpacer.style.height = `${spH}px`;
      telLastSpacerH = spH;
    }
    const sTop = evStreamEl.scrollTop;
    const first = Math.max(0, Math.floor(sTop / TEL_ROW_H) - 4);
    for (let p = 0; p < TEL_POOL_SIZE; p++) {
      const slot = telPool[p];
      const i = first + p;
      if (i >= n) {
        if (slot.boundY !== -9999) {
          slot.row.style.transform = 'translate3d(0,-9999px,0)';
          slot.boundY = -9999;
          slot.boundSeq = -1;
          slot.boundIdx = -1;
        }
        continue;
      }
      const ev = telLogStore ? telLogStore.get(telMatchedIndices[i]) : telFallbackEvents[telMatchedIndices[i]];
      if (!ev) continue;
      const y = i * TEL_ROW_H;
      if (slot.boundY !== y) {
        slot.row.style.transform = `translate3d(0,${y}px,0)`;
        slot.boundY = y;
      }
      const seqVal = Number(ev.seq) || 0;
      if (slot.boundSeq !== seqVal || slot.boundIdx !== i) {
        const row = slot.row;
        row.className = `tel-ev-row tel-kind-${ev.kind || 'boot'}${i === 0 && !telSearchQuery ? ' tel-ev-head' : ''}`;
        if (!(seqVal > 0 && applyFreshGlow(row, telFreshAt, seqVal, 'ev-fresh'))) {
          row.style.removeProperty('--fresh-delay');
        }
        slot.sq.textContent = `#${ev.seq}`;
        slot.t.textContent = fmtDateClock(ev.ts, true);
        slot.t.title = fmtFullLocalUtc(ev.ts);
        slot.k.className = `tel-ev-k tel-ev-k-${ev.kind}`;
        slot.k.textContent = ev.kind === 'agent_req' ? 'AGENT' : (ev.kind || 'boot').toUpperCase();
        const sTxt = `[${ev.colo}] ${ev.summary}`;
        slot.s.textContent = sTxt;
        slot.s.title = `#${ev.seq} · sid:${ev.sid} · ${fmtFullLocalUtc(ev.ts)} · ${sTxt}`;
        slot.boundSeq = seqVal;
        slot.boundIdx = i;
      }
    }
  }

  function renderTelEvents() {
    const loaded = telLogStore ? telLogStore.count() : telFallbackEvents.length;
    if (telLogStore) {
      const { hits, view } = telLogStore.filter(telSearchQuery, 0, true);
      telMatchedIndices = new Uint32Array(view.buffer.slice(view.byteOffset, view.byteOffset + hits * 4));
    } else {
      const q = telSearchQuery.trim().toLowerCase();
      telFallbackEvents.sort((a, b) => (b.seq || 0) - (a.seq || 0));
      const out = [];
      for (let i = 0; i < telFallbackEvents.length; i++) {
        const e = telFallbackEvents[i];
        if (!q || `#${e.seq} ${e.kind} ${e.sid} ${e.colo} ${e.browser} ${e.summary}`.toLowerCase().includes(q)) {
          out.push(i);
        }
      }
      telMatchedIndices = out;
    }
    const allCnt = Math.max(totalTelEvents, loaded);
    evCountEl.textContent = telSearchQuery
      ? `${fmtNum(telMatchedIndices.length)} / ${fmtNum(allCnt)}`
      : fmtNum(allCnt);
    el('t-events').textContent = fmtNum(allCnt);
    updateTelSinceLabel();
    renderTelEventsWindow();
  }

  function connectTelemetryWs() {
    ensureTelLogStore();
    if (telWs && (telWs.readyState === WebSocket.OPEN || telWs.readyState === WebSocket.CONNECTING)) {
      if (telHasMoreSessions && !telSessionsHydrated) hydrateAllTelemetryHistory(0);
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
      if (telDotEl) telDotEl.className = 'dot streaming';
      if (telWsStateEl) telWsStateEl.textContent = 'LIVE WS';
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send('ping');
      }, 25000);
    });

    ws.addEventListener('message', (ev) => {
      if (ev.data === 'pong') return;
      let msg;
      try { msg = JSON.parse(ev.data); } catch (_) { return; }
      if (msg.type === 'snapshot') {
        lastTelSnapshot = {
          totals: msg.totals || null,
          human_totals: msg.human_totals || null,
          agent_totals: msg.agent_totals || null,
          bot_totals: msg.bot_totals || null,
          breakdowns: msg.breakdowns || null,
          human_breakdowns: msg.human_breakdowns || null,
          agent_breakdowns: msg.agent_breakdowns || null,
          bot_breakdowns: msg.bot_breakdowns || null,
        };
        for (const s of msg.sessions || []) sessionsMap.set(s.sid, s);
        for (const s of msg.recent_agents || []) sessionsMap.set(s.sid, s);
        if (msg.totals?.first_event_ts) firstTelTs = msg.totals.first_event_ts;
        if (msg.totals?.first_event_seq) firstTelSeq = msg.totals.first_event_seq;
        totalTelEvents = Math.max(totalTelEvents, msg.totals?.total_events || 0);
        telHasMoreSessions = Boolean(msg.has_more_sessions);
        telSessionsHydrated = !telHasMoreSessions;
        telHydratedAll = !msg.has_more_events;
        const snapEvents = Array.isArray(msg.events) ? msg.events : [];
        ingestTelBatch(snapEvents);
        if (!telDidInitialGlow && snapEvents.length) {
          telDidInitialGlow = true;
          stampFreshBatch(telFreshAt, snapEvents, (e) => (Number(e?.seq) > 0 ? Number(e.seq) : null), true);
        }
        if (msg.build) ctx.onBuildSnapshot(msg.build);
        if (isPageVisible()) {
          telTablesDirty = false;
          telEventsDirty = false;
          renderTelemetryTables();
          renderTelEvents();
        } else {
          telTablesDirty = true;
          telEventsDirty = true;
        }
        if (telHasMoreSessions) {
          setTimeout(() => hydrateAllTelemetryHistory(0), 40);
        } else {
          updateTelSinceLabel();
        }
      } else if (msg.type === 'build') {
        if (msg.build) ctx.onBuildSnapshot(msg.build);
      } else if (msg.type === 'build_delta') {
        if (msg.build_delta) ctx.onBuildDelta(msg.build_delta);
      } else if (msg.type === 'update') {
        if (msg.session) {
          sessionsMap.set(msg.session.sid, msg.session);
          sessionFreshAt.set(msg.session.sid, performance.now());
        }
        if (msg.event) {
          if (ingestTelEvent(msg.event)) {
            const evSeq = Number(msg.event.seq) || 0;
            if (evSeq > 0) telFreshAt.set(evSeq, performance.now());
            totalTelEvents = Math.max(totalTelEvents + 1, telLogStore ? telLogStore.count() : telFallbackEvents.length);
            if (evStreamEl && !telSearchQuery && isPageVisible()) {
              if (telPinnedTop) {
                evStreamEl.scrollTop = 0;
              } else {
                evStreamEl.scrollTop += TEL_ROW_H;
                telUnseenLive++;
                syncTelJumpChrome();
              }
            }
          }
        }
        scheduleTelemetryTablesRender();
        scheduleTelEventsRender();
      }
    });

    ws.addEventListener('close', () => {
      if (pingTimer) clearInterval(pingTimer);
      if (telWs === ws) telWs = null;
      if (telDotEl) telDotEl.className = 'dot';
      if (ctx.getCurrentMode() === 'telemetry') {
        if (telWsStateEl) telWsStateEl.textContent = 'RECONNECTING';
        telReconnectTimer = setTimeout(connectTelemetryWs, 2000);
      } else {
        if (telWsStateEl) telWsStateEl.textContent = 'IDLE';
      }
    });
  }

  function renderAgentsPopLive(snap) {
    if (!snap || !agPopLiveSummaryEl) return;
    const h = Number(snap.human_totals?.total_sessions) || 0;
    const a = Number(snap.agent_totals?.total_sessions ?? snap.totals?.agent_sessions) || 0;
    const b = Number(snap.bot_totals?.total_sessions ?? snap.totals?.generic_bot_sessions) || 0;
    const tot = Number(snap.totals?.total_sessions) || h + a + b;
    agPopLiveSummaryEl.textContent = `LIVE OBSERVED TRAFFIC · ${fmtNum(a)} AI AGENTS · ${fmtNum(b)} BOTS · ${fmtNum(h)} HUMANS (${fmtNum(tot)} TOTAL)`;
    if (agPopLiveChipsEl) {
      const frag = document.createDocumentFragment();
      const list = Array.isArray(snap.agent_breakdowns?.agents) ? snap.agent_breakdowns.agents : [];
      for (const item of list.slice(0, 8)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'radar-chip';
        const nm = document.createElement('span');
        nm.textContent = item.label;
        const cn = document.createElement('span');
        cn.className = 'radar-chip-cnt';
        cn.textContent = fmtNum(item.count);
        btn.append(nm, cn);
        btn.addEventListener('click', () => {
          ctx.setAgentsOpen(false);
          telCohort = 'agents';
          telCohortUserPicked = true;
          ctx.switchView('telemetry');
          renderTelemetryTables();
        });
        frag.appendChild(btn);
      }
      if (!frag.childNodes.length) {
        const empty = document.createElement('span');
        empty.className = 'pill pill-muted';
        empty.textContent = 'Ready — connect any MCP client or fetch with Accept: text/markdown';
        frag.appendChild(empty);
      }
      agPopLiveChipsEl.replaceChildren(frag);
    }
  }

  function hydrateAgentsPop(forceRefresh = false) {
    if (!forceRefresh && lastTelSnapshot) {
      renderAgentsPopLive(lastTelSnapshot);
    } else if (forceRefresh || !agentsPopLoaded) {
      agentsPopLoaded = true;
      fetch('/?log=telemetry-summary')
        .then((r) => (r.ok ? r.json() : null))
        .then((doc) => {
          if (doc) renderAgentsPopLive(doc);
        })
        .catch(() => {
          agentsPopLoaded = false;
        });
    }
  }

  function setCohort(cohort, userPicked = true) {
    telCohort = cohort === 'all' || cohort === 'agents' || cohort === 'bots' ? cohort : 'human';
    if (userPicked) telCohortUserPicked = true;
    renderTelemetryTables();
  }

  async function hydrateArchiveStats() {
    if (!telArchiveStatsEl || archiveLoaded) return;
    archiveLoaded = true;
    try {
      const r = await fetch('/?log=archive');
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const doc = await r.json();
      const chunks = Array.isArray(doc?.chunks) ? doc.chunks : Array.isArray(doc?.archives) ? doc.archives : [];
      const totalEvs = chunks.reduce((a, c) => a + (Number(c.event_count || c.count || 0)), 0);
      const totalBytes = chunks.reduce((a, c) => a + (Number(c.bytes || c.size || 0)), 0);
      const frag = document.createDocumentFragment();
      const grid = document.createElement('div');
      grid.className = 'tel-arch-grid';
      for (const [k, v, cls] of [
        ['IMMUTABLE R2 CHUNKS', `${fmtNum(chunks.length)} CRC32-verified NDJSON chunks`, 'c-pure'],
        ['ARCHIVED EVENTS', totalEvs > 0 ? fmtNum(totalEvs) : `${fmtNum(Math.max(totalTelEvents, telLogStore ? telLogStore.count() : 0))} in DO SQLite`, 'c-live'],
        ['ARCHIVE PAYLOAD', totalBytes > 0 ? `${(totalBytes / 1024).toFixed(1)} KB` : 'Live hot DO SQLite', ''],
        ['RETENTION POLICY', 'Forever append-only · 0 ring caps · 0 deletes', 'c-pure'],
      ]) {
        const box = document.createElement('div');
        box.className = 'tel-arch-kv';
        const ek = document.createElement('span'); ek.className = 'k'; ek.textContent = k;
        const ev = document.createElement('span'); ev.className = `v ${cls}`.trim(); ev.textContent = v;
        box.append(ek, ev);
        grid.appendChild(box);
      }
      frag.appendChild(grid);
      telArchiveStatsEl.replaceChildren(frag);
    } catch (_) {
      archiveLoaded = false;
      telArchiveStatsEl.textContent = 'Forever append-only DO SQLite + immutable R2 CRC32 NDJSON archive active. Click EVENTS NDJSON, SESSIONS NDJSON, or R2 ARCHIVE above to inspect or download.';
    }
  }

  function renderWasmDiagnostics() {
    if (!telWasmDiagEl) return;
    const st = ctx.getEngineStats?.() || {};
    const hist = Array.isArray(st.searchLatencyHist) && st.searchLatencyHist.length ? st.searchLatencyHist : [45];
    const lastUs = hist[hist.length - 1] || 45;
    const medUs = [...hist].sort((a, b) => a - b)[Math.floor(hist.length / 2)] || lastUs;
    const cores = [
      ['physproof.wasm', 'Eager (inlined)', 'SIMD128 corpus search, v4 query parser, HUD stats & E×B tally'],
      ['edge.wasm', 'CF Worker Edge', 'Scanner path firewall & 16-token SSR hydration'],
      ['ui.wasm', 'Lazy (UI)', '6-tier modular frames solver, command palette ranker & E4 heralding'],
      ['log.wasm', 'Lazy (Live/Tel)', 'Zero-alloc forever log FTS, noise folding & quantile/sparkline math'],
      ['graph.wasm', 'Lazy (#graph)', 'O(V+E) 5-layout DAG solver, blast cone BFS & spatial picking'],
      ['riscv.wasm', 'Lazy (#os)', 'Cycle-accurate RV64GC + 8-PMP + Sv39 MMU emulator'],
      ['soc.wasm', 'Lazy (#soc)', '4-phase RTL simulator, Vault CE firewall & Landauer CSRs'],
      ['control.wasm', 'Lazy (#control)', 'Q4.11 ReLU MLP ZOH & symplectic integrators'],
      ['tips.wasm', 'Lazy (Hover)', '752-entry two-part technical + plain-English rollover catalog'],
      ['kernel.wasm', 'Lazy (Worker)', 'Upstream Rust nanoda_lib 0.4.33 independent Lean 4 kernel'],
    ];
    const frag = document.createDocumentFragment();
    const kpiRow = document.createElement('div');
    kpiRow.className = 'tel-arch-grid';
    for (const [k, v, cls] of [
      ['COLD BOOT', st.coldBootMs > 0 ? `${st.coldBootMs.toFixed(1)} ms` : '<20 ms', 'c-pure'],
      ['WASM SEARCH (MED / LAST)', `${medUs}µs / ${lastUs}µs`, 'c-live'],
      ['PPL3 CORPUS INDEX', st.binBytes ? `${(st.binBytes / 1024).toFixed(0)} KB (${fmtNum(st.modCount || 0)} mod)` : 'Loaded', ''],
      ['ACTIVE ARCHITECTURE', 'Zero-glue #![no_std] Rust Wasm · Strict CSP', 'c-pure'],
    ]) {
      const box = document.createElement('div');
      box.className = 'tel-arch-kv';
      const ek = document.createElement('span'); ek.className = 'k'; ek.textContent = k;
      const ev = document.createElement('span'); ev.className = `v ${cls}`.trim(); ev.textContent = v;
      box.append(ek, ev);
      kpiRow.appendChild(box);
    }
    const list = document.createElement('div');
    list.className = 'tel-wasm-list';
    for (const [name, tier, role] of cores) {
      const r = document.createElement('div');
      r.className = 'tel-wasm-row';
      const c1 = document.createElement('span'); c1.className = 'tw-name'; c1.textContent = name;
      const c2 = document.createElement('span'); c2.className = 'tw-tier'; c2.textContent = tier;
      const c3 = document.createElement('span'); c3.className = 'tw-role'; c3.textContent = role;
      r.append(c1, c2, c3);
      list.appendChild(r);
    }
    frag.append(kpiRow, list);
    telWasmDiagEl.replaceChildren(frag);
  }

  function activate() {
    updateSelfVp();
    connectTelemetryWs();
    hydrateArchiveStats();
    renderWasmDiagnostics();
    ctx.ensureLiveUiLoaded().then((lui) => lui?.ensureTelemetryBuildLoaded());
  }

  function deactivate() {
    if (telHydrateAbort) {
      try { telHydrateAbort.abort(); } catch (_) {}
      telHydrateAbort = null;
    }
    if (telWs) {
      telWs.close(1000, 'mode_switch');
      telWs = null;
    }
  }

  // Wire #telemetry DOM listeners ONCE upon lazy module creation
  if (evStreamEl) {
    evStreamEl.addEventListener(
      'scroll',
      () => {
        const sTop = evStreamEl.scrollTop;
        const atTop = sTop < 32;
        telPinnedTop = atTop;
        if (atTop && telUnseenLive > 0) {
          telUnseenLive = 0;
          syncTelJumpChrome();
        }
        if (!telHydratedAll && !telHydrating && ctx.getCurrentMode() === 'telemetry' && telMatchedIndices.length > 0) {
          const totalH = telMatchedIndices.length * TEL_ROW_H;
          const rem = totalH - (sTop + (evStreamEl.clientHeight || 240));
          if (rem < 480) hydrateAllTelemetryHistory(2);
        }
        if (!telRenderScheduled) {
          telRenderScheduled = true;
          requestAnimationFrame(renderTelEventsWindow);
        }
      },
      { passive: true }
    );
  }
  if (telCohortGroupEl) {
    telCohortGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn?.dataset.cohort) return;
      setCohort(btn.dataset.cohort, true);
    });
  }
  const toggleQuickFilter = (f) => () => {
    sessionQuickFilter = sessionQuickFilter === f ? 'all' : f;
    renderTelemetryTables();
    el('sessions-body')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  const toggleSessionSort = (s) => () => {
    sessionSortBy = sessionSortBy === s ? 'recent' : s;
    renderTelemetryTables();
    el('sessions-body')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  hudTelActiveBtn?.addEventListener('click', toggleQuickFilter('active'));
  hudTelSessionsBtn?.addEventListener('click', () => {
    sessionQuickFilter = 'all';
    sessionSortBy = 'recent';
    renderTelemetryTables();
    el('sessions-body')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  if (hudTelAgentsBtn) {
    hudTelAgentsBtn.addEventListener('click', () => {
      setCohort(telCohort === 'agents' ? 'human' : 'agents', true);
    });
  }
  hudTelEventsBtn?.addEventListener('click', () => {
    telSearchEl?.focus();
    evStreamEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
  hudTelTtfbBtn?.addEventListener('click', toggleSessionSort('ttfb'));
  hudTelBootBtn?.addEventListener('click', toggleSessionSort('boot'));
  hudTelH3Btn?.addEventListener('click', toggleQuickFilter('h3'));
  hudTelWebgpuBtn?.addEventListener('click', toggleQuickFilter('webgpu'));
  hudTelHzBtn?.addEventListener('click', toggleQuickFilter('hz'));
  telSessionFilterPillEl?.addEventListener('click', () => {
    sessionQuickFilter = 'all';
    sessionSortBy = 'recent';
    renderTelemetryTables();
  });
  if (telSearchEl) {
    telSearchEl.addEventListener('input', () => {
      telSearchQuery = telSearchEl.value;
      telPinnedTop = true;
      telUnseenLive = 0;
      syncTelJumpChrome();
      if (evStreamEl) evStreamEl.scrollTop = 0;
      renderTelEvents();
      if (telSearchQuery.trim() && !telHydratedAll && ctx.getCurrentMode() === 'telemetry') {
        hydrateAllTelemetryHistory(Infinity);
      }
    });
  }
  if (telJumpLiveBtn) {
    telJumpLiveBtn.addEventListener('click', () => {
      telPinnedTop = true;
      telUnseenLive = 0;
      syncTelJumpChrome();
      if (evStreamEl) evStreamEl.scrollTop = 0;
      renderTelEventsWindow();
    });
  }
  if (telJumpOldestBtn) {
    telJumpOldestBtn.addEventListener('click', async () => {
      telPinnedTop = false;
      if (!telHydratedAll && ctx.getCurrentMode() === 'telemetry') {
        await hydrateAllTelemetryHistory(Infinity);
      }
      if (evStreamEl) {
        evStreamEl.scrollTop = Math.max(0, telMatchedIndices.length * TEL_ROW_H - evStreamEl.clientHeight);
      }
      renderTelEventsWindow();
    });
  }
  const copySqlBtn = el('copy-sql');
  if (copySqlBtn) {
    copySqlBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(el('sql-snippet').textContent);
        copySqlBtn.textContent = 'COPIED ✓';
        setTimeout(() => (copySqlBtn.textContent = 'COPY SQL'), 1000);
      } catch (_) {}
    });
  }
  const toggleSqlBtn = el('toggle-sql');
  const sqlSnippetEl = el('sql-snippet');
  if (toggleSqlBtn && sqlSnippetEl) {
    toggleSqlBtn.addEventListener('click', () => {
      const willShow = sqlSnippetEl.hidden;
      sqlSnippetEl.hidden = !willShow;
      toggleSqlBtn.setAttribute('aria-expanded', willShow ? 'true' : 'false');
      toggleSqlBtn.textContent = willShow ? 'SQL ▴' : 'SQL ▾';
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!isPageVisible() || ctx.getCurrentMode() !== 'telemetry') return;
    if (telTablesDirty) {
      telTablesDirty = false;
      requestAnimationFrame(renderTelemetryTables);
    }
    if (telEventsDirty) {
      telEventsDirty = false;
      requestAnimationFrame(renderTelEvents);
    }
  });
  window.addEventListener(
    'resize',
    () => {
      if (ctx.getCurrentMode() === 'telemetry') updateSelfVp();
    },
    { passive: true }
  );

  return {
    activate,
    deactivate,
    setCohort,
    hydrateAgentsPop,
    updateSelfVp,
    renderTelemetryTables,
  };
}
