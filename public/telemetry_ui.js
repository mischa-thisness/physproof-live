// PhysProof Live — Lazy Forever Cloudflare & Browser Telemetry Observatory
// Loaded strictly on demand via import(assetUrl('/telemetry_ui.js')) when #telemetry or #agents-pop opens.

const [{ loadUiWasm, uiHistogramEdges, uiHistogramLinear }, { createTelIcon, createGeoFlagPair, iconForFormFactor, iconForOs, svgNode: svgEl }, { stackSlices }, { MISSING, add, fig, fixed, has, percentOf, plain, ratioOf, sumOf }] = await Promise.all([
  import(`./ui_wasm.js${new URL(import.meta.url).search}`),
  import(`./tel_icons.js${new URL(import.meta.url).search}`),
  import(`./index_toolbar.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
]);

const wholePct = fixed(0, '%');
/** How many values lie in these bins. Without any measured value there is no 0 to show. */
const inBins = (hist, ...bins) => fig(hist.valid ? bins.reduce((sum, i) => sum + (hist.counts[i] ?? 0), 0) : undefined);
const physicalPx = (size, dpr) => fig(has(size, dpr) ? size * dpr : undefined, fixed(0));
// The browser rounds its clock, so a short search can measure as 0.
const searchTime = (us) => fig(us, (n) => (n === 0 ? '<100µs' : `${n}µs`));

const TEL_KIND_NUM = { boot: 0, resize: 1, gpu: 2, vitals: 3, heartbeat: 4, leave: 5, agent_req: 6 };
const TEL_ROW_H = 24;
const TEL_POOL_SIZE = 64;
const TTFB_EDGES = [25, 50, 75, 100, 150, 250, 400, 700, 1200];
const TTFB_LABELS = ['<25ms', '25–50ms', '50–75ms', '75–100ms', '100–150ms', '150–250ms', '250–400ms', '400–700ms', '700–1.2s', '1.2s+'];
const BOOT_EDGES = [10, 20, 30, 45, 70, 110, 180, 300, 600];
const BOOT_LABELS = ['<10ms', '10–20ms', '20–30ms', '30–45ms', '45–70ms', '70–110ms', '110–180ms', '180–300ms', '300–600ms', '600ms+'];
const HZ_EDGES = [65, 95, 125, 175];
const HZ_LABELS = ['≤60Hz', '75–90Hz', '120Hz', '144–165Hz', '240Hz+'];
const HZ_TICKS = ['≤60', '75+', '120', '144', '240+'];
const RECENCY_EDGES = [90_000, 600_000, 3_600_000, 21_600_000, 86_400_000, 604_800_000];
const RECENCY_TICKS = ['90s', '10m', '1h', '6h', '24h', '7d', '>7d'];
const RECENCY_LABELS = ['≤90s LIVE', '≤10m', '≤1h', '≤6h', '≤24h', '≤7d', '7d+'];

/** Only Cloudflare's bot list checks who an agent is. Older records also count a signature header that nobody checked. */
const isCheckedAgent = (s) => Boolean(s.agent_verified) && (s.agent_signals || []).some((signal) => signal.startsWith('cf:'));

/** "Name (Vendor)" of an AI agent, or '' if it has no name. */
function agentLabel(s) {
  if (!s.agent_name) return '';
  return s.agent_vendor ? `${s.agent_name} (${s.agent_vendor})` : s.agent_name;
}

function edgePosX(val, edges, W) {
  if (!Number.isFinite(val) || val <= 0 || !edges.length) return -1;
  const bins = edges.length + 1;
  const slot = W / bins;
  if (val < edges[0]) return Math.max(1, (val / edges[0]) * slot);
  for (let i = 1; i < edges.length; i++) {
    if (val < edges[i]) {
      const frac = (val - edges[i - 1]) / Math.max(1e-6, edges[i] - edges[i - 1]);
      return (i + frac) * slot;
    }
  }
  const tail = edges[edges.length - 1];
  return Math.min(W - 1, (edges.length + Math.min(0.92, (val - tail) / Math.max(tail, 1))) * slot);
}

function ensureTelemetryVizCss(assetUrl) {
  if (typeof document === 'undefined' || document.getElementById('tel-viz-css-link')) return;
  const link = document.createElement('link');
  link.id = 'tel-viz-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl ? assetUrl('/telemetry_viz.css') : '/telemetry_viz.css';
  document.head.appendChild(link);
}

function getSessionActorClass(s) {
  if (!s) return 'human';
  if (s.actor_class === 'agent' || s.actor_class === 'bot' || s.actor_class === 'human') {
    return s.actor_class;
  }
  return Boolean(s.is_bot) ? 'bot' : 'human';
}

// Row height of the windowed sessions table. Must match #sessions-body in telemetry_viz.css.
const SESS_ROW_H = 27;

// Keep the reader's place when the list re-renders; if the list got shorter, stop at its new end.
export function clampSessionsScrollTop(scrollTop, rowCount, rowH, theadH, viewH) {
  const end = Math.max(0, theadH + rowCount * rowH - viewH);
  return Math.min(Math.max(0, scrollTop), end);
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
    assetUrl,
  } = ctx;

  ensureTelemetryVizCss(assetUrl);

  const telemetryViewEl = el('telemetry-view');
  const telScopeGroupEl = el('tel-scope-group');
  const telScopeAllBtn = el('tel-scope-all');
  const telScopeComputeBtn = el('tel-scope-compute');
  const telScopeWebBtn = el('tel-scope-web');
  const telScopePillEl = el('tel-scope-pill');

  // Lazy OLED header symbology for #telemetry section headers
  if (telemetryViewEl) {
    import(assetUrl('/viz_kit.js'))
      .then((vk) => {
        if (!vk) return;
        const pickTelIcon = (txt) => {
          if (/COLAB|BUILD|LEAN 4/i.test(txt)) return 'build';
          if (/AGENT|BOT|RADAR|MCP/i.test(txt)) return 'agent';
          if (/GEO|COUNTRY|WORLD|WEB/i.test(txt)) return 'web';
          if (/SESSION|INSPECTOR/i.test(txt)) return 'wire';
          if (/HISTORY|ARCHIVE|TREND/i.test(txt)) return 'history';
          if (/EVENT|STREAM|LIVE/i.test(txt)) return 'dispatch';
          return 'telemetry';
        };
        telemetryViewEl.querySelectorAll('.tel-sec-hdr').forEach((h) => {
          if (!h.querySelector('svg')) vk.decorateHeader(h, pickTelIcon(h.textContent || ''));
        });
      })
      .catch(() => {});
  }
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
  const telChartsToggleBtn = el('tel-charts-toggle');
  const telChartDeckEl = el('tel-chart-deck');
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
  let latestTelSeqLoaded = 0;
  // Events missed while the view was away: loaded up to telGapAfterSeq, and again from telGapEndSeq on. 0 = no gap.
  let telGapAfterSeq = 0;
  let telGapEndSeq = 0;
  let telGapRun = 0;
  let telSessionOffset = 0; // how many of the most recent sessions are loaded without a hole
  let telLogStore = null;
  let telLogLoading = false;
  let uiWasmExp = null;
  loadUiWasm().then((e) => {
    uiWasmExp = e;
    if (lastHeaderVizCtx) renderTelemetryHeaderCharts(lastHeaderVizCtx);
  }).catch(() => {});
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
  let telScope = 'all'; // 'all' | 'compute' | 'web'
  let telDidActivate = false;
  let sessionQuickFilter = 'all'; // 'all' | 'active' | 'h3' | 'webgpu' | 'hz'
  let sessionSortBy = 'recent'; // 'recent' | 'ttfb' | 'boot'
  let lastCohortAgg = null; // { total, maps } for inline Deep Session Inspector aggregate breakouts (#46)
  let telChartsOpen = false;
  let lastHeaderVizCtx = null;
  let archiveLoaded = false;
  let lastTelSnapshot = null;
  let agentsPopLoaded = false;
  let inspectedSid = null;
  const openBreakouts = new Set(); // opened in the inspector, which is drawn again with every visitor event
  const telFreshAt = new Map();
  const sessionFreshAt = new Map();
  const SESS_OVERSCAN = 6;
  let sessionsDisplayArr = [];
  let sessionsEffectiveCohort = 'human';
  let sessRenderStart = -1;
  let sessRenderEnd = -1;
  let sessDataVersion = 0;
  let sessRenderedVersion = -1;
  let sessScrollRaf = 0;
  const sessionsWrapEl = sessionsBody?.closest('.tel-tbl-wrap') || null;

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
      telBotBadgeEl.textContent = `loaded ${fig(sessionsMap.size || (allCount === 0 ? 0 : undefined))} / ${fig(allCount)}`;
      telBotBadgeEl.title = `${fig(humanCount)} human · ${fig(agentCount)} AI agent · ${fig(genericBotCount)} automated/headless bot sessions`;
    }
  }

  function renderAgentRadar(
    allArr,
    humanCount,
    agentCount,
    botCount,
    agentBreakPairs,
    effectiveCohort = 'human'
  ) {
    const sessions = add(humanCount, agentCount, botCount);
    const [hPct, aPct, bPct] = [humanCount, agentCount, botCount].map((n) => percentOf(n, sessions));
    const rmH = el('rm-human');
    const rmA = el('rm-agent');
    const rmB = el('rm-bot');
    if (rmH) rmH.style.width = `${hPct ?? 0}%`;
    if (rmA) rmA.style.width = `${aPct ?? 0}%`;
    if (rmB) rmB.style.width = `${bPct ?? 0}%`;

    if (radarMixPillEl) {
      radarMixPillEl.textContent = `loaded ${fmtNum(allArr.filter((s) => getSessionActorClass(s) !== 'human').length)}`;
    }
    if (radarMixLegendEl) {
      radarMixLegendEl.textContent = `human ${fig(hPct, wholePct)} · AI agent ${fig(aPct, wholePct)} · bot ${fig(bPct, wholePct)}`;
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
              const lbl = agentLabel(s) || s.browser || 'AI Agent';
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
            const sLbl = agentLabel(s) || s.browser || '';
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
        empty.dataset.tipKey = 'pill.radar_empty';
        empty.textContent = '0 agent or bot sessions in ch=telemetry';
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
            ? '0 bot sessions'
            : effectiveCohort === 'agents'
              ? '0 AI agent sessions'
              : '0 AI agent or bot sessions';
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
            ? isCheckedAgent(s)
              ? 'badge badge-agent badge-agent-verified'
              : 'badge badge-agent'
            : 'badge badge-bot';
          pill.textContent = isAg ? (isCheckedAgent(s) ? 'AGENT ✓' : 'AGENT') : 'BOT';
          tdCls.appendChild(pill);

          const tdId = document.createElement('td');
          tdId.dataset.tipKey = 'tel.radar.id';
          tdId.textContent = isAg ? s.agent_name || s.browser || 'AI Agent' : s.browser || 'Automated Bot';

          const tdKind = document.createElement('td');
          tdKind.dataset.tipKey = 'tel.radar.kind';
          tdKind.textContent = isAg
            ? [s.agent_kind || 'ai-agent', s.agent_vendor || ''].filter(Boolean).join(' · ')
            : s.detail?.edge?.asOrg || s.gpu_summary || 'headless';

          const eps = Array.isArray(s.endpoints) && s.endpoints.length
            ? s.endpoints
            : Array.isArray(s.detail?.client?.endpoints) && s.detail.client.endpoints.length
              ? s.detail.client.endpoints
              : [s.path || '/'];
          const tdEp = document.createElement('td');
          tdEp.dataset.tipKey = 'tel.radar.endpoints';
          tdEp.textContent = eps.length > 2 ? `${eps.slice(0, 2).join(', ')} (+${eps.length - 2})` : eps.join(', ');
          tdEp.dataset.tipLive = eps.join(', ');

          const sigs = Array.isArray(s.agent_signals) && s.agent_signals.length
            ? s.agent_signals.slice(0, 3).join(' · ')
            : s.detail?.edge?.mcpProtocol
              ? `mcp:${s.detail.edge.mcpProtocol}`
              : s.gpu_summary || 'heuristic';
          const tdSig = document.createElement('td');
          tdSig.className = 'radar-sig-cell';
          tdSig.dataset.tipKey = 'tel.radar.signals';
          tdSig.textContent = sigs;
          tdSig.dataset.tipLive = Array.isArray(s.agent_signals) ? s.agent_signals.join(' · ') : sigs;

          const tdEdge = document.createElement('td');
          tdEdge.dataset.tipKey = 'tel.radar.edge';
          tdEdge.textContent = `${s.colo || '—'} · ${s.country || '—'}`;
          tdEdge.dataset.tipLive = `${s.colo || '—'} · ${s.country || '—'} · ${s.http_proto || 'HTTP'}`;

          const tdSeen = document.createElement('td');
          tdSeen.className = 'num';
          tdSeen.dataset.tipKey = 'tel.radar.seen';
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

  // How many events there are. Undefined until the server or the log has said so.
  function countTelEvents() {
    const loaded = telLogStore ? telLogStore.count() : telFallbackEvents.length;
    return totalTelEvents > 0 ? Math.max(totalTelEvents, loaded) : telHydratedAll ? loaded : undefined;
  }

  function updateTelSinceLabel() {
    const total = countTelEvents();
    if (!telSinceEl || total === undefined) return;
    const loaded = telLogStore ? telLogStore.count() : telFallbackEvents.length;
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
    if (seq > latestTelSeqLoaded) latestTelSeqLoaded = seq;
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
        if (seq > latestTelSeqLoaded) latestTelSeqLoaded = seq;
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
      telLogStore = st;
      ingestTelBatch(telFallbackEvents);
      ctx.setSharedSparkWasm(st);
      telFallbackEvents = [];
      telFallbackSeqSet.clear();
      renderTelEvents();
      if (lastHeaderVizCtx) renderTelemetryHeaderCharts(lastHeaderVizCtx);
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
          while (ctx.getCurrentMode() === 'telemetry' && !signal.aborted) {
            const offset = telSessionOffset;
            const r = await fetch(`/?log=sessions&limit=500&offset=${offset}`, { signal });
            if (!r.ok) break;
            const page = await r.json();
            if (!Array.isArray(page.sessions)) break;
            for (const s of page.sessions) sessionsMap.set(s.sid, s);
            if (telSessionOffset !== offset) continue; // a new snapshot came in between and starts the list again
            telSessionOffset += page.sessions.length;
            if (!page.has_more || !page.sessions.length) {
              telSessionsHydrated = true;
              telHasMoreSessions = false;
            }
            scheduleTelemetryTablesRender();
            if (telSessionsHydrated) break;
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
          if (!Array.isArray(page.events)) break;
          if (!page.events.length) {
            telHydratedAll = true;
            break;
          }
          const added = ingestTelBatch(page.events);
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

  // Loads the events between the newest one that was loaded before the view was away and the snapshot after it.
  async function fillTelEventGap() {
    const run = ++telGapRun; // a newer snapshot replaces the run before it, which may hang on a lost connection
    try {
      await ensureTelLogStore();
      while (run === telGapRun && telGapAfterSeq > 0 && ctx.getCurrentMode() === 'telemetry') {
        const cursor = telGapAfterSeq;
        const r = await fetch(`/?log=telemetry&after_seq=${cursor}&limit=1000`);
        if (!r.ok) break;
        const page = await r.json();
        if (run !== telGapRun || !Array.isArray(page.events)) break;
        let last = cursor;
        for (const e of page.events) last = Math.max(last, Number(e?.seq) || 0);
        if (ingestTelBatch(page.events) > 0) scheduleTelEventsRender();
        telGapAfterSeq = page.has_more_after && last > cursor && last + 1 < telGapEndSeq ? last : 0;
        if (telGapAfterSeq > 0) await new Promise((res) => setTimeout(res, 16));
      }
    } catch (_) {
      // telGapAfterSeq stays, so the next snapshot continues from there.
    }
  }

  function calcHistEdges(vals, edges, positiveOnly = true) {
    if (uiWasmExp && typeof uiWasmExp.compute_edge_histogram === 'function') {
      return uiHistogramEdges(uiWasmExp, vals, edges, positiveOnly);
    }
    const ec = edges.length;
    const counts = new Uint32Array(ec + 1);
    let valid = 0;
    let maxBin = 0;
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (!Number.isFinite(v) || (positiveOnly ? v <= 0 : v < 0)) continue;
      let b = 0;
      while (b < ec && v >= edges[b]) b++;
      counts[b]++;
      if (counts[b] > maxBin) maxBin = counts[b];
      valid++;
    }
    return { counts, valid, maxBin };
  }

  function calcHistLinear(vals, bins = 12, minVal = 0, maxVal = 0, positiveOnly = false) {
    if (uiWasmExp && typeof uiWasmExp.compute_histogram === 'function') {
      return uiHistogramLinear(uiWasmExp, vals, bins, minVal, maxVal, positiveOnly);
    }
    const counts = new Uint32Array(bins);
    let lo = minVal;
    let hi = maxVal;
    if (hi <= lo) {
      lo = Infinity;
      hi = -Infinity;
      for (let i = 0; i < vals.length; i++) {
        const v = vals[i];
        if (!Number.isFinite(v) || (positiveOnly && v <= 0)) continue;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { counts, valid: 0, maxBin: 0, minVal: 0, maxVal: 0 };
      if (hi <= lo) hi = lo + 1;
    }
    let valid = 0;
    let maxBin = 0;
    const inv = bins / (hi - lo);
    for (let i = 0; i < vals.length; i++) {
      const v = vals[i];
      if (!Number.isFinite(v) || (positiveOnly && v <= 0)) continue;
      const idx = v <= lo ? 0 : v >= hi ? bins - 1 : Math.min(bins - 1, Math.floor((v - lo) * inv));
      counts[idx]++;
      if (counts[idx] > maxBin) maxBin = counts[idx];
      valid++;
    }
    return { counts, valid, maxBin, minVal: lo, maxVal: hi };
  }

  /** `axis` is a list of [label, count] under equal bins, or `{ at: [[fraction, label], …] }` for a continuous scale. */
  function mountTelViz(vizId, svg, caption, hostBtn = null, liveTip = '', axis = null) {
    const box = el(vizId);
    if (!box) return;
    const nodes = [svg];
    if (axis) {
      const row = document.createElement('span');
      row.className = Array.isArray(axis) ? 'hud-bins' : 'hud-scale';
      for (const [a, b] of Array.isArray(axis) ? axis : axis.at) {
        const cell = document.createElement('span');
        if (Array.isArray(axis)) {
          const n = document.createElement('b');
          n.textContent = typeof b === 'string' ? b : fig(b);
          cell.append(n, document.createTextNode(a));
        } else {
          cell.textContent = b;
          cell.style.left = `${(100 * a).toFixed(1)}%`;
          if (a === 0) cell.className = 'is-first';
          else if (a === 1) cell.className = 'is-last';
        }
        row.appendChild(cell);
      }
      nodes.push(row);
    }
    if (caption) {
      const cap = document.createElement('span');
      cap.className = 'hud-viz-cap';
      cap.textContent = caption;
      nodes.push(cap);
    }
    box.replaceChildren(...nodes);
    if (hostBtn && liveTip) hostBtn.dataset.tipLive = liveTip;
  }

  function collectLoadedTelEventsSample() {
    const n = telLogStore ? telLogStore.count() : telFallbackEvents.length;
    const out = [];
    if (!n) return out;
    const step = n > 2000 ? Math.ceil(n / 2000) : 1;
    for (let i = 0; i < n; i += step) {
      const ev = telLogStore ? telLogStore.get(i) : telFallbackEvents[i];
      if (ev) out.push(ev);
    }
    return out;
  }

  const timeEnds = (hist) => (hist.valid > 1 ? { at: [[0, fmtDateClock(hist.minVal, false)], [1, fmtDateClock(hist.maxVal, false)]] } : null);
  const edgeTicks = (edges, picked) => ({ at: picked.map((i) => [(i + 1) / (edges.length + 1), String(edges[i])]) });

  function renderTelemetryHeaderCharts(info) {
    lastHeaderVizCtx = info;
    const {
      allArr,
      arr,
      humanCount,
      agentCount,
      botCount,
      agentPairs,
      qTtfb,
      qBoot,
      effectiveCohort,
      totalEventsCount,
      totalAllSessions,
    } = info;
    const W = 120;
    const H = 28;
    const now = Date.now();

    const makeBaseSvg = (withMid = true) => {
      const svg = svgEl('svg', { class: 'hud-svg', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' });
      if (withMid) svg.appendChild(svgEl('line', { x1: 0, y1: Math.round(H * 0.5), x2: W, y2: Math.round(H * 0.5), class: 'hsvg-grid-mid' }));
      svg.appendChild(svgEl('line', { x1: 0, y1: H - 1, x2: W, y2: H - 1, class: 'hsvg-grid' }));
      return svg;
    };

    const histogramSvg = (hist, clsOf, { minWidth = 4, gap = 2 } = {}) => {
      const svg = makeBaseSvg();
      const slotW = W / hist.counts.length;
      hist.counts.forEach((c, i) => {
        const height = c > 0 ? Math.max(2.5, Math.round(((H - 4) * c) / Math.max(1, hist.maxBin))) : 1;
        svg.appendChild(svgEl('rect', {
          x: (i * slotW + gap / 2).toFixed(1),
          y: H - 1 - height,
          width: Math.max(minWidth, slotW - gap).toFixed(1),
          height,
          class: c > 0 ? clsOf(i) : 'hsvg-bar-muted',
        }));
      });
      return svg;
    };

    // 1. ACTIVE NOW — 7-bucket session recency decay histogram
    const recAges = arr.map((s) => (s.live ? 1 : Math.max(1000, now - (s.last_seen || now))));
    const recHist = calcHistEdges(recAges, RECENCY_EDGES, false);
    {
      const svg = makeBaseSvg();
      const B = recHist.counts.length;
      const maxC = Math.max(1, recHist.maxBin);
      const slotW = W / B;
      const bw = Math.max(5, slotW - 2.6);
      const clsList = ['hsvg-bar-neon', 'hsvg-bar-live', 'hsvg-bar-live-dim', 'hsvg-bar-live-dim', 'hsvg-bar', 'hsvg-bar-slate', 'hsvg-bar-slate'];
      for (let i = 0; i < B; i++) {
        const c = recHist.counts[i];
        const bh = c > 0 ? Math.max(2.5, Math.round((H - 4) * Math.sqrt(c / maxC))) : 1;
        const x = +(i * slotW + 1.3).toFixed(1);
        svg.appendChild(svgEl('rect', { x, y: H - 1 - bh, width: bw.toFixed(1), height: bh, class: c > 0 ? clsList[i] : 'hsvg-bar-muted' }));
        if (i === 0 && c > 0) {
          svg.appendChild(svgEl('circle', { cx: (x + bw * 0.5).toFixed(1), cy: Math.max(2.2, H - 1 - bh - 2.2).toFixed(1), r: 1.8, class: 'hsvg-dot-neon' }));
        }
      }
      const tip = RECENCY_LABELS.map((l, i) => `${l}:${recHist.counts[i]}`).join(' · ');
      mountTelViz('tel-viz-active', svg, '', hudTelActiveBtn, tip, RECENCY_TICKS.map((t, i) => [t, inBins(recHist, i)]));
    }

    // 2. SESSIONS — 12-bucket chronological arrival bars + area sparkline
    const firstTsVals = arr.map((s) => Number(s.first_seen || s.last_seen || 0)).filter((t) => t > 0);
    const sessHist = calcHistLinear(firstTsVals, 12, 0, 0, true);
    {
      const svg = makeBaseSvg();
      const B = sessHist.counts.length;
      const maxC = Math.max(1, sessHist.maxBin);
      const slotW = W / B;
      const bw = Math.max(3, slotW - 2.2);
      const pts = [];
      for (let i = 0; i < B; i++) {
        const c = sessHist.counts[i];
        const bh = c > 0 ? Math.max(2, Math.round(((H - 5) * c) / maxC)) : 0;
        const x = +(i * slotW + 1.1).toFixed(1);
        if (bh > 0) {
          svg.appendChild(svgEl('rect', { x, y: H - 1 - bh, width: bw.toFixed(1), height: bh, class: 'hsvg-bar-live-dim' }));
        }
        const px = +(i * slotW + slotW * 0.5).toFixed(1);
        const py = +(H - 2 - ((H - 6) * c) / maxC).toFixed(1);
        pts.push([px, py]);
      }
      if (sessHist.valid > 0) {
        const lineD = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
        const areaD = `${lineD} L${pts[B - 1][0]} ${H - 1} L${pts[0][0]} ${H - 1} Z`;
        svg.appendChild(svgEl('path', { d: areaD, class: 'hsvg-area-live' }));
        svg.appendChild(svgEl('path', { d: lineD, class: 'hsvg-line-live' }));
        svg.appendChild(svgEl('circle', { cx: pts[B - 1][0], cy: pts[B - 1][1], r: 1.8, class: 'hsvg-dot-neon' }));
      }
      const pops = new Set(arr.map((s) => s.colo).filter(Boolean)).size;
      const spanDays = sessHist.maxVal > sessHist.minVal ? Math.max(1, Math.round((sessHist.maxVal - sessHist.minVal) / 86_400_000)) : 1;
      const tip = `${arr.length} ${effectiveCohort} sessions · ${pops} CF PoPs · ${spanDays}d window · peak ${sessHist.maxBin}/bin`;
      mountTelViz('tel-viz-sessions', svg, `max ${sessHist.maxBin} / bin · ${pops} PoPs`, hudTelSessionsBtn, tip, timeEnds(sessHist));
    }

    // 3. AI AGENTS — top actor-mix stacked ribbon + top-6 AI agent family histogram
    {
      const svg = makeBaseSvg(false);
      const segs = [
        [humanCount, 'hsvg-bar-pure'],
        [agentCount, 'hsvg-bar-neon'],
        [botCount, 'hsvg-bar-sorry'],
      ];
      for (const slice of stackSlices(segs, W)) svg.appendChild(svgEl('rect', { ...slice, height: 4 }));
      const topA = (agentPairs || []).slice(0, 6);
      const maxA = Math.max(1, ...topA.map((x) => Number(x[1]) || 0));
      const slots = Math.max(4, topA.length);
      const slotW = W / slots;
      const bw = Math.max(6, slotW - 3);
      for (let i = 0; i < topA.length; i++) {
        const cnt = Number(topA[i][1]) || 0;
        const bh = cnt > 0 ? Math.max(2.5, Math.round(((H - 9) * Math.sqrt(cnt / maxA)))) : 1;
        svg.appendChild(svgEl('rect', {
          x: (i * slotW + 1.5).toFixed(1),
          y: H - 1 - bh,
          width: bw.toFixed(1),
          height: bh,
          class: i === 0 ? 'hsvg-bar-neon' : i === 1 ? 'hsvg-bar-live' : 'hsvg-bar-pillar',
        }));
      }
      const agPct = fig(percentOf(agentCount, add(humanCount, agentCount, botCount)), wholePct);
      const topName = topA[0] ? String(topA[0][0]).replace(/\s*\([^)]*\)/, '').slice(0, 14) : '';
      const tip = `Mix: ${fig(humanCount)} human · ${fig(agentCount)} AI agents (${agPct}) · ${fig(botCount)} bots${topA.length ? ` | Top: ${topA.slice(0, 3).map(([k, v]) => `${k} (${plain(v)})`).join(', ')}` : ''}`;
      mountTelViz('tel-viz-agents', svg, topA[0] ? `max ${topName} ${plain(topA[0][1])}` : '', hudTelAgentsBtn, tip);
    }

    // 4. EVENTS — event-kind mix ribbon + 12-bin temporal burst histogram (or session event-count log histogram)
    const evSample = collectLoadedTelEventsSample();
    {
      const svg = makeBaseSvg(false);
      const kindCounts = { boot: 0, vitals: 0, resize: 0, gpu: 0, agent_req: 0, leave: 0, heartbeat: 0 };
      const evTs = [];
      for (const e of evSample) {
        const k = e.kind || 'boot';
        kindCounts[k] = (kindCounts[k] || 0) + 1;
        if (e.ts > 0) evTs.push(e.ts);
      }
      const kindSegs = [
        [kindCounts.boot, 'hsvg-bar-pure'],
        [kindCounts.vitals, 'hsvg-bar-neon'],
        [kindCounts.resize, 'hsvg-bar-live'],
        [kindCounts.gpu, 'hsvg-bar-sorry'],
        [kindCounts.agent_req, 'hsvg-bar-pillar'],
        [kindCounts.leave, 'hsvg-bar-ax'],
      ];
      for (const slice of stackSlices(kindSegs, W)) svg.appendChild(svgEl('rect', { ...slice, height: 4 }));
      const evHist = evTs.length >= 4
        ? calcHistLinear(evTs, 12, 0, 0, true)
        : calcHistEdges(arr.map((s) => Number(s.event_count) || 0), [2, 5, 10, 25, 50, 100, 250, 500], true);
      const B = evHist.counts.length;
      const maxC = Math.max(1, evHist.maxBin);
      const slotW = W / B;
      const bw = Math.max(3.5, slotW - 2);
      for (let i = 0; i < B; i++) {
        const c = evHist.counts[i];
        const bh = c > 0 ? Math.max(2, Math.round(((H - 9) * Math.sqrt(c / maxC)))) : 1;
        svg.appendChild(svgEl('rect', {
          x: (i * slotW + 1).toFixed(1),
          y: H - 1 - bh,
          width: bw.toFixed(1),
          height: bh,
          class: c > 0 ? (i === B - 1 ? 'hsvg-bar-neon' : 'hsvg-bar-live') : 'hsvg-bar-muted',
        }));
      }
      const activeKinds = kindSegs.filter((x) => x[0] > 0).length;
      const avgPerSess = ratioOf(totalEventsCount, totalAllSessions);
      const tip = `Kinds in window: boot ${kindCounts.boot} · vitals ${kindCounts.vitals} · gpu ${kindCounts.gpu} · resize ${kindCounts.resize} · agent ${kindCounts.agent_req} · leave ${kindCounts.leave}`;
      mountTelViz('tel-viz-events', svg, `${fig(avgPerSess, fixed(0))} / session · ${activeKinds} kinds`, hudTelEventsBtn, tip, evTs.length >= 4 ? timeEnds(evHist) : null);
    }

    // 5. MED TTFB — 10-bin log-scale latency histogram + p50/p95 needles
    const ttfbVals = arr.map((s) => Number(s.ttfb_ms) || 0).filter((v) => v > 0);
    const ttfbHist = calcHistEdges(ttfbVals, TTFB_EDGES, true);
    {
      const svg = histogramSvg(ttfbHist, (i) => (i <= 3 ? 'hsvg-bar-pure' : i <= 5 ? 'hsvg-bar-live' : 'hsvg-bar-sorry'));
      const x50 = edgePosX(qTtfb.p50, TTFB_EDGES, W);
      const x95 = edgePosX(qTtfb.p95, TTFB_EDGES, W);
      if (x95 > 0) svg.appendChild(svgEl('line', { x1: x95.toFixed(1), y1: 1, x2: x95.toFixed(1), y2: H - 1, class: 'hsvg-cursor-p95' }));
      if (x50 > 0) svg.appendChild(svgEl('line', { x1: x50.toFixed(1), y1: 0.5, x2: x50.toFixed(1), y2: H - 1, class: 'hsvg-cursor-p50' }));
      const cap = qTtfb.p95 ? `p95 ${qTtfb.p95.toFixed(0)}ms · n=${ttfbHist.valid}` : `${ttfbHist.valid} samples`;
      const tip = qTtfb.p50 ? `p50 ${qTtfb.p50.toFixed(1)}ms · p95 ${qTtfb.p95.toFixed(1)}ms · n=${ttfbHist.valid} (log.wasm)` : 'Awaiting TTFB samples';
      mountTelViz('tel-viz-ttfb', svg, cap, hudTelTtfbBtn, tip, edgeTicks(TTFB_EDGES, [0, 2, 4, 6, 8]));
    }

    // 6. MED BOOT — 10-bin log-scale cold-boot histogram + 20ms SLA dashed cursor + p50
    const bootVals = arr.map((s) => Number(s.cold_boot_ms) || 0).filter((v) => v > 0);
    const bootHist = calcHistEdges(bootVals, BOOT_EDGES, true);
    {
      const svg = histogramSvg(bootHist, (i) => (i <= 1 ? 'hsvg-bar-pure' : i <= 4 ? 'hsvg-bar-live' : 'hsvg-bar-sorry'));
      const xSla = edgePosX(20, BOOT_EDGES, W);
      const x50 = edgePosX(qBoot.p50, BOOT_EDGES, W);
      if (xSla > 0) svg.appendChild(svgEl('line', { x1: xSla.toFixed(1), y1: 0.5, x2: xSla.toFixed(1), y2: H - 1, class: 'hsvg-cursor-sla' }));
      if (x50 > 0) svg.appendChild(svgEl('line', { x1: x50.toFixed(1), y1: 0.5, x2: x50.toFixed(1), y2: H - 1, class: 'hsvg-cursor-p50' }));
      const under20 = fig(percentOf(bootHist.counts[0] + bootHist.counts[1], bootHist.valid), wholePct);
      const cap = qBoot.p95 ? `p95 ${qBoot.p95.toFixed(0)}ms · ${under20} ≤20ms` : `${bootHist.valid} samples`;
      const tip = qBoot.p50 ? `p50 ${qBoot.p50.toFixed(1)}ms · p95 ${qBoot.p95.toFixed(1)}ms · ${under20} ≤20ms SLA (log.wasm)` : 'Awaiting cold boot samples';
      mountTelViz('tel-viz-boot', svg, cap, hudTelBootBtn, tip, edgeTicks(BOOT_EDGES, [0, 2, 4, 6, 8]));
    }

    // 7. HTTP/3 — protocol stacked ribbon + 3 comparative columns (H3 / H2 / H1)
    let cH3 = 0;
    let cH2 = 0;
    let cH1 = 0;
    for (const s of arr) {
      const p = String(s.http_proto || '');
      if (p.includes('3')) cH3++;
      else if (p.includes('2')) cH2++;
      else if (p) cH1++;
    }
    {
      const svg = makeBaseSvg(false);
      const pSegs = [
        [cH3, 'hsvg-bar-pure', 'H3'],
        [cH2, 'hsvg-bar-h2', 'H2'],
        [cH1, 'hsvg-bar-sorry', 'H1'],
      ];
      for (const slice of stackSlices(pSegs, W)) svg.appendChild(svgEl('rect', { ...slice, height: 4 }));
      const maxP = Math.max(1, cH3, cH2, cH1);
      const slotW = W / 3;
      for (let i = 0; i < 3; i++) {
        const [val, cls] = pSegs[i];
        const bh = val > 0 ? Math.max(3, Math.round(((H - 10) * val) / maxP)) : 1;
        const x = +(i * slotW + 4).toFixed(1);
        const bw = +(slotW - 8).toFixed(1);
        svg.appendChild(svgEl('rect', { x, y: H - 1 - bh, width: bw, height: bh, class: val > 0 ? cls : 'hsvg-bar-muted' }));
      }
      const tip = `HTTP/3 QUIC: ${cH3} (${fig(percentOf(cH3, cH3 + cH2 + cH1), wholePct)}) · HTTP/2: ${cH2} · HTTP/1.x: ${cH1}`;
      mountTelViz('tel-viz-h3', svg, '', hudTelH3Btn, tip, [['h3', cH3], ['h2', cH2], ['h1', cH1]].map(([t, c]) => [t, arr.length ? c : undefined]));
    }

    // 8. WEBGPU — 4-tier GPU capability ladder (+SG / WGPU / GL2 / NONE)
    let gSg = 0;
    let gWgpu = 0;
    let gGl2 = 0;
    let gNone = 0;
    for (const s of arr) {
      if (s.webgpu && s.subgroups) gSg++;
      else if (s.webgpu) gWgpu++;
      else if (s.detail?.client?.webgl2 || (s.gpu_summary && !/none|unknown|edge/i.test(s.gpu_summary))) gGl2++;
      else gNone++;
    }
    {
      const svg = makeBaseSvg(false);
      const gSegs = [
        [gSg, 'hsvg-bar-neon', '+SG'],
        [gWgpu, 'hsvg-bar-pure', 'WG'],
        [gGl2, 'hsvg-bar-sorry', 'GL2'],
        [gNone, 'hsvg-bar-slate', 'NO'],
      ];
      for (const slice of stackSlices(gSegs, W)) svg.appendChild(svgEl('rect', { ...slice, height: 4 }));
      const maxG = Math.max(1, gSg, gWgpu, gGl2, gNone);
      const slotW = W / 4;
      for (let i = 0; i < 4; i++) {
        const [val, cls] = gSegs[i];
        const bh = val > 0 ? Math.max(3, Math.round(((H - 9) * val) / maxG)) : 1;
        svg.appendChild(svgEl('rect', {
          x: (i * slotW + 2.5).toFixed(1),
          y: H - 1 - bh,
          width: (slotW - 5).toFixed(1),
          height: bh,
          class: val > 0 ? cls : 'hsvg-bar-muted',
        }));
      }
      const tip = `WebGPU+Subgroups: ${gSg} · WebGPU: ${gWgpu} · WebGL2: ${gGl2} · None/Edge: ${gNone}`;
      mountTelViz('tel-viz-webgpu', svg, '', hudTelWebgpuBtn, tip, [['+subgr', gSg], ['WebGPU', gWgpu], ['WebGL2', gGl2], ['none', gNone]].map(([t, c]) => [t, arr.length ? c : undefined]));
    }

    // 9. 120HZ+ — 5-tier display refresh-rate histogram
    const hzVals = arr.map((s) => Number(s.hz) || 0).filter((v) => v > 0);
    const hzHist = calcHistEdges(hzVals, HZ_EDGES, true);
    {
      const hzCls = ['hsvg-bar-slate', 'hsvg-bar', 'hsvg-bar-live', 'hsvg-bar-live', 'hsvg-bar-neon'];
      const svg = histogramSvg(hzHist, (i) => hzCls[i], { minWidth: 7, gap: 3.5 });
      const tip = HZ_LABELS.map((l, i) => `${l}: ${inBins(hzHist, i)}`).join(' · ');
      mountTelViz('tel-viz-hz', svg, '', hudTelHzBtn, tip, HZ_TICKS.map((t, i) => [t, inBins(hzHist, i)]));
    }

    if (telChartsOpen) {
      renderTelemetryChartDeck({
        allArr,
        arr,
        ttfbHist,
        bootHist,
        hzHist,
        qTtfb,
        qBoot,
        protoCounts: [cH3, cH2, cH1],
        gpuCounts: [gSg, gWgpu, gGl2, gNone],
        effectiveCohort,
      });
    }
  }

  function renderTelemetryChartDeck(data) {
    if (!telChartDeckEl || !telChartsOpen) return;
    const { allArr, arr, ttfbHist, bootHist, hzHist, qTtfb, qBoot, protoCounts, gpuCounts, effectiveCohort } = data;
    const grid = document.createElement('div');
    grid.className = 'tcd-grid';
    // The drawing is as wide as its column, so its text keeps the size of the page.
    const deckW = telChartDeckEl.clientWidth || 1200;
    const cols = deckW > 1500 ? 4 : deckW > 880 ? 2 : 1;
    const W = Math.floor((deckW - 24 - (cols - 1) * 20) / cols);
    const X0 = 38;
    const H = 128;
    const padB = 18;
    const text = (x, y, value, cls = 'tcd-axis-txt', anchor = 'middle') => {
      const t = svgEl('text', { x: x.toFixed(1), y: y.toFixed(1), 'text-anchor': anchor, class: cls });
      t.textContent = value;
      return t;
    };
    /** An empty plot with a count axis from 0 to `max`. */
    const makePlot = (max, padT, x0 = X0, x1 = W, unit = 'n') => {
      const plotH = H - padB - padT;
      const parts = [];
      for (const v of max > 1 ? [0, max / 2, max] : [0, max]) {
        const y = padT + plotH * (1 - v / max);
        parts.push(svgEl('line', { x1: x0, y1: y, x2: x1, y2: y, class: v ? 'hsvg-grid-mid' : 'hsvg-grid' }));
        if (Number.isInteger(v)) parts.push(text(x0 - 6, y + 4, fmtNum(v), 'tcd-axis-txt', 'end'));
      }
      parts.push(text(x0 - 6, H - 3, unit, 'tcd-axis-txt', 'end'));
      return parts;
    };
    const makeSvg = () => svgEl('svg', { class: 'tcd-svg', viewBox: `0 0 ${W} ${H}`, height: H });

    const makeCard = (title, statTxt, tipKey = '') => {
      const card = document.createElement('div');
      card.className = 'tcd-card';
      if (tipKey) card.dataset.tipKey = tipKey;
      const hdr = document.createElement('div');
      hdr.className = 'tcd-hdr';
      const tl = document.createElement('span');
      tl.className = 'tcd-title';
      tl.textContent = title;
      const st = document.createElement('span');
      st.className = 'tcd-stat';
      st.textContent = statTxt;
      hdr.append(tl, st);
      const ro = document.createElement('div');
      ro.className = 'tcd-readout';
      card.append(hdr);
      return { card, ro };
    };

    const makeLatencyDeckCard = (title, hist, labels, edges, q, colorFn, slaVal = 0, tipKey = '') => {
      const statTxt = `${effectiveCohort.toUpperCase()} · n=${hist.valid}`;
      const { card, ro } = makeCard(title, statTxt, tipKey);
      const padT = 18;
      const plotH = H - padB - padT;
      const svg = makeSvg();
      const B = hist.counts.length;
      const maxC = Math.max(1, hist.maxBin);
      svg.append(...makePlot(maxC, padT, X0, W, 'ms'));
      const slotW = (W - X0) / B;
      const bw = Math.max(12, slotW - 5);
      const defaultHtml = () => {
        ro.replaceChildren(document.createTextNode(q.p50 ? 'solid p50 · dashed p95' : 'no measured values'));
      };
      defaultHtml();
      for (let i = 0; i < B; i++) {
        const c = hist.counts[i];
        const bh = c > 0 ? Math.max(3, Math.round((plotH * c) / maxC)) : 1.5;
        const x = +(X0 + i * slotW + 2.5).toFixed(1);
        const y = +(padT + plotH - bh).toFixed(1);
        const rect = svgEl('rect', { x, y, width: bw.toFixed(1), height: bh, class: `tcd-bar ${c > 0 ? colorFn(i) : 'hsvg-bar-muted'}` });
        const pct = hist.valid > 0 ? Math.round((100 * c) / hist.valid) : 0;
        rect.addEventListener('mouseenter', () => {
          const s = document.createElement('strong');
          s.textContent = labels[i];
          ro.replaceChildren(s, document.createTextNode(` ${c} sessions (${pct}% of measured)`));
        });
        rect.addEventListener('mouseleave', defaultHtml);
        svg.appendChild(rect);
        if (c > 0) {
          const vt = svgEl('text', { x: (x + bw * 0.5).toFixed(1), y: (y - 3).toFixed(1), 'text-anchor': 'middle', class: 'tcd-val-txt' });
          vt.textContent = String(c);
          svg.appendChild(vt);
        }
        if (i < B - 1) svg.appendChild(text(X0 + (i + 1) * slotW, H - 3, String(edges[i])));
      }
      if (slaVal > 0) {
        const xSla = X0 + edgePosX(slaVal, edges, W - X0);
        if (xSla > X0) {
          svg.appendChild(svgEl('line', { x1: xSla.toFixed(1), y1: 11, x2: xSla.toFixed(1), y2: padT + plotH, class: 'hsvg-cursor-sla' }));
          const lt = svgEl('text', { x: (xSla + 3).toFixed(1), y: 10, class: 'tcd-leg-txt' });
          lt.textContent = `${slaVal}ms SLA`;
          svg.appendChild(lt);
        }
      }
      const [x50, x95] = [q.p50, q.p95].map((v) => (v > 0 ? X0 + edgePosX(v, edges, W - X0) : 0));
      if (x95 > 0) svg.appendChild(svgEl('line', { x1: x95.toFixed(1), y1: padT, x2: x95.toFixed(1), y2: padT + plotH, class: 'hsvg-cursor-p95' }));
      if (x50 > 0) svg.appendChild(svgEl('line', { x1: x50.toFixed(1), y1: padT - 2, x2: x50.toFixed(1), y2: padT + plotH, class: 'hsvg-cursor-p50' }));
      card.append(svg, ro);
      return card;
    };

    // Card 1: TTFB Latency Histogram
    grid.appendChild(
      makeLatencyDeckCard(
        'EDGE TTFB [ms]',
        ttfbHist,
        TTFB_LABELS,
        TTFB_EDGES,
        qTtfb,
        (i) => (i <= 3 ? 'hsvg-bar-pure' : i <= 5 ? 'hsvg-bar-live' : 'hsvg-bar-sorry'),
        0,
        'tel.chart.ttfb'
      )
    );

    // Card 2: Cold Boot Latency Histogram with 20ms SLA marker
    grid.appendChild(
      makeLatencyDeckCard(
        'FULL LOAD [ms]',
        bootHist,
        BOOT_LABELS,
        BOOT_EDGES,
        qBoot,
        (i) => (i <= 1 ? 'hsvg-bar-pure' : i <= 4 ? 'hsvg-bar-live' : 'hsvg-bar-sorry'),
        20,
        'tel.chart.boot'
      )
    );

    // Card 3: Refresh Rate + GPU / HTTP/3 Capability Bars
    {
      const { card, ro } = makeCard('DISPLAY HZ · GPU · TRANSPORT', `${effectiveCohort.toUpperCase()} · n=${arr.length}`, 'tel.chart.hz');
      const padT = 18;
      const plotH = H - padB - padT;
      const svg = makeSvg();
      const half = Math.floor((W - X0) / 2);
      const setDefaultRo = () => {
        ro.replaceChildren(document.createTextNode(`refresh rate n=${hzHist.valid} · GPU API · HTTP version`));
      };
      setDefaultRo();
      const leftBars = HZ_LABELS.map((lbl, i) => ({
        lbl: HZ_TICKS[i],
        full: lbl,
        val: hzHist.counts[i],
        cls: ['hsvg-bar-slate', 'hsvg-bar', 'hsvg-bar-live', 'hsvg-bar-live', 'hsvg-bar-neon'][i],
      }));
      const rightBars = [
        { lbl: '+SG', full: 'WebGPU + Subgroups', val: gpuCounts[0], cls: 'hsvg-bar-neon' },
        { lbl: 'WG', full: 'WebGPU (base)', val: gpuCounts[1], cls: 'hsvg-bar-pure' },
        { lbl: 'GL2', full: 'WebGL2 only', val: gpuCounts[2], cls: 'hsvg-bar-sorry' },
        { lbl: 'H3', full: 'HTTP/3 QUIC', val: protoCounts[0], cls: 'hsvg-bar-pure' },
        { lbl: 'H2', full: 'HTTP/2', val: protoCounts[1], cls: 'hsvg-bar-h2' },
      ];
      const drawHalf = (bars, xOff, halfW, unit) => {
        const maxV = Math.max(1, ...bars.map((b) => b.val));
        svg.append(...makePlot(maxV, padT, xOff, xOff + halfW, unit));
        const sw = halfW / bars.length;
        const bw = Math.max(12, sw - 6);
        bars.forEach((b, i) => {
          const bh = b.val > 0 ? Math.max(3, Math.round((plotH * b.val) / maxV)) : 1.5;
          const x = +(xOff + i * sw + 3).toFixed(1);
          const y = +(padT + plotH - bh).toFixed(1);
          const rect = svgEl('rect', { x, y, width: bw.toFixed(1), height: bh, class: `tcd-bar ${b.val > 0 ? b.cls : 'hsvg-bar-muted'}` });
          rect.addEventListener('mouseenter', () => {
            const st = document.createElement('strong');
            st.textContent = b.full;
            ro.replaceChildren(st, document.createTextNode(` · ${b.val} sessions (${Math.round((100 * b.val) / Math.max(1, arr.length))}%)`));
          });
          rect.addEventListener('mouseleave', setDefaultRo);
          svg.appendChild(rect);
          if (b.val > 0) {
            const vt = svgEl('text', { x: (x + bw * 0.5).toFixed(1), y: Math.max(9, y - 2.5).toFixed(1), 'text-anchor': 'middle', class: 'tcd-val-txt' });
            vt.textContent = String(b.val);
            svg.appendChild(vt);
          }
          const at = svgEl('text', { x: (x + bw * 0.5).toFixed(1), y: H - 3, 'text-anchor': 'middle', class: 'tcd-axis-txt' });
          at.textContent = b.lbl;
          svg.appendChild(at);
        });
      };
      drawHalf(leftBars, X0, half - 26, 'Hz');
      drawHalf(rightBars, X0 + half + 12, half - 12, '');
      card.append(svg, ro);
      grid.appendChild(card);
    }

    // Card 4: 12-Bucket Chronological Actor-Stacked Session Timeline (Human / Agent / Bot)
    {
      const tsAll = allArr.map((s) => Number(s.first_seen || s.last_seen || 0)).filter((t) => t > 0);
      const minT = tsAll.length ? Math.min(...tsAll) : 0;
      const maxT = tsAll.length ? Math.max(...tsAll) : 0;
      const span = Math.max(1, maxT - minT);
      const B = 12;
      const hBins = new Uint32Array(B);
      const aBins = new Uint32Array(B);
      const bBins = new Uint32Array(B);
      for (const s of allArr) {
        const t = Number(s.first_seen || s.last_seen || 0);
        if (!t) continue;
        const idx = Math.min(B - 1, Math.floor(((t - minT) * B) / (span + 1)));
        const cls = getSessionActorClass(s);
        if (cls === 'agent') aBins[idx]++;
        else if (cls === 'bot') bBins[idx]++;
        else hBins[idx]++;
      }
      let maxStack = 1;
      for (let i = 0; i < B; i++) maxStack = Math.max(maxStack, hBins[i] + aBins[i] + bBins[i]);
      const spanDays = span >= 86_400_000 ? `${(span / 86_400_000).toFixed(1)}d` : `${Math.max(1, Math.round(span / 3_600_000))}h`;
      const { card, ro } = makeCard('SESSION ARRIVALS BY ACTOR', `${allArr.length} total · ${spanDays}`, 'tel.chart.actor');
      const padT = 18;
      const plotH = H - padB - padT;
      const svg = makeSvg();
      svg.append(...makePlot(maxStack, padT, X0, W, 't'));
      const setDef = () => {
        ro.replaceChildren(document.createTextNode('green human · cyan AI agent · amber bot'));
      };
      setDef();
      const slotW = (W - X0) / B;
      const bw = Math.max(10, slotW - 5);
      for (let i = 0; i < B; i++) {
        const tot = hBins[i] + aBins[i] + bBins[i];
        const x = +(X0 + i * slotW + 2.5).toFixed(1);
        let curY = padT + plotH;
        const segs = [
          [hBins[i], 'hsvg-bar-pure'],
          [aBins[i], 'hsvg-bar-neon'],
          [bBins[i], 'hsvg-bar-sorry'],
        ];
        for (const [val, cls] of segs) {
          if (!val) continue;
          const sh = Math.max(2, Math.round((plotH * val) / maxStack));
          curY -= sh;
          const r = svgEl('rect', { x, y: curY.toFixed(1), width: bw.toFixed(1), height: sh, class: `tcd-bar ${cls}` });
          r.addEventListener('mouseenter', () => {
            const tStart = minT + (span * i) / B;
            const st = document.createElement('strong');
            st.textContent = minT ? fmtDateClock(tStart, false) : `Bin #${i + 1}`;
            ro.replaceChildren(st, document.createTextNode(` · ${hBins[i]} human · ${aBins[i]} agent · ${bBins[i]} bot`));
          });
          r.addEventListener('mouseleave', setDef);
          svg.appendChild(r);
        }
        if (tot > 0) {
          const vt = svgEl('text', { x: (x + bw * 0.5).toFixed(1), y: Math.max(9, curY - 2.5).toFixed(1), 'text-anchor': 'middle', class: 'tcd-val-txt' });
          vt.textContent = String(tot);
          svg.appendChild(vt);
        }
      }
      if (minT && maxT) {
        const l0 = svgEl('text', { x: X0, y: H - 3, class: 'tcd-axis-txt' });
        l0.textContent = fmtDateClock(minT, false);
        const l1 = svgEl('text', { x: W - 2, y: H - 3, 'text-anchor': 'end', class: 'tcd-axis-txt' });
        l1.textContent = fmtDateClock(maxT, false);
        svg.append(l0, l1);
      }
      card.append(svg, ro);
      grid.appendChild(card);
    }

    grid.appendChild(latencyByPop(arr));
    telChartDeckEl.replaceChildren(grid);
  }

  function buildSessionRow(s, effectiveCohort) {
    const actorClass = getSessionActorClass(s);
    const isAgent = actorClass === 'agent';
    const isGenericBot = actorClass === 'bot';
    const isEdgeOnly = s.vw === 0 && s.vh === 0;
    const tr = document.createElement('tr');
    tr.dataset.sid = s.sid;
    if (s.sid === selectedSid) tr.classList.add('selected');
    if (isAgent) tr.classList.add('is-agent-row');
    else if (isGenericBot && (effectiveCohort === 'all' || effectiveCohort === 'bots')) tr.classList.add('is-bot-row');
    applyFreshGlow(tr, sessionFreshAt, s.sid, 'tr-fresh');
    tr.addEventListener('click', () => {
      selectedSid = s.sid;
      for (const prev of sessionsBody.querySelectorAll('tr.selected')) prev.classList.remove('selected');
      tr.classList.add('selected');
      renderInspector(s);
    });

    const tdState = document.createElement('td');
    const stSpan = document.createElement('span');
    stSpan.className = s.live ? 'badge badge-live' : 'badge';
    stSpan.textContent = s.live ? `LIVE · ${fmtAgo(s.last_seen)}` : `IDLE · ${fmtAgo(s.last_seen)}`;
    tdState.appendChild(stSpan);
    if (isAgent) {
      const agPill = document.createElement('span');
      agPill.className = isCheckedAgent(s) ? 'badge badge-agent badge-agent-verified' : 'badge badge-agent';
      agPill.textContent = isCheckedAgent(s) ? 'AGENT ✓' : 'AGENT';
      agPill.title = [s.agent_name || s.browser, s.agent_vendor, s.agent_kind, isCheckedAgent(s) ? 'verified' : '']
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
      tdVp.textContent = `${plain(s.vw)}×${plain(s.vh)} @${plain(s.dpr)}x`;
      tdVp.title = `Physical: ${physicalPx(s.vw, s.dpr)}×${physicalPx(s.vh, s.dpr)}px | Resizes: ${plain(s.resize_count)}`;
    }

    const tdHz = document.createElement('td');
    tdHz.className = s.hz >= 100 ? 'c-pure' : '';
    tdHz.textContent = s.hz ? `${s.hz}Hz` : '—';

    const tdForm = document.createElement('td');
    const formWrap = document.createElement('span');
    formWrap.className = 'tel-cell-ico';
    formWrap.append(
      createTelIcon(iconForFormFactor(s.form_factor, isAgent, isGenericBot), 'tel-ico-sm'),
      document.createTextNode((s.form_factor || 'unknown').toUpperCase())
    );
    tdForm.appendChild(formWrap);

    const tdBrowser = document.createElement('td');
    if (isAgent && s.agent_name) {
      tdBrowser.textContent = s.agent_kind ? `${s.agent_name} [${s.agent_kind}]` : s.agent_name;
      tdBrowser.title = `${s.agent_name}${s.agent_vendor ? ' · ' + s.agent_vendor : ''} (${(s.agent_signals || []).join(', ')})`;
    } else {
      tdBrowser.textContent = s.browser || 'Unknown';
    }

    const tdOs = document.createElement('td');
    const osText = isAgent && s.agent_vendor ? s.agent_vendor : `${s.os} (${s.cpu_arch})`;
    const osWrap = document.createElement('span');
    osWrap.className = 'tel-cell-ico';
    osWrap.append(
      createTelIcon(iconForOs(isAgent && s.agent_vendor ? s.agent_vendor : s.os, isAgent), 'tel-ico-sm'),
      document.createTextNode(osText)
    );
    tdOs.appendChild(osWrap);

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
    const edgeWrap = document.createElement('span');
    edgeWrap.className = 'tel-cell-ico';
    const edgeFlags = createGeoFlagPair({
      country: s.country,
      colo: s.colo,
      region: s.detail?.edge?.region,
      city: s.detail?.edge?.city,
    });
    if (edgeFlags) edgeWrap.appendChild(edgeFlags);
    edgeWrap.appendChild(document.createTextNode([s.colo, s.country, s.http_proto].map((text) => text || MISSING).join(' · ')));
    tdEdge.appendChild(edgeWrap);

    const tdPerf = document.createElement('td');
    tdPerf.className = 'num';
    tdPerf.textContent = isEdgeOnly
      ? `${fig(s.event_count)} req`
      : `${s.cold_boot_ms ? s.cold_boot_ms.toFixed(1) + 'ms' : '—'} / ${s.ttfb_ms ? s.ttfb_ms.toFixed(0) + 'ms' : '—'}`;

    tr.append(tdState, tdVp, tdHz, tdForm, tdBrowser, tdOs, tdGpu, tdEdge, tdPerf);
    return tr;
  }

  function makeSessionsSpacerRow(px) {
    const tr = document.createElement('tr');
    tr.className = 'tel-sess-spacer';
    tr.setAttribute('aria-hidden', 'true');
    const td = document.createElement('td');
    td.colSpan = 9;
    td.style.height = `${px}px`;
    tr.appendChild(td);
    return tr;
  }

  function renderSessionsWindow(force = false) {
    sessScrollRaf = 0;
    if (!sessionsBody) return;
    const n = sessionsDisplayArr.length;
    if (n === 0) {
      if (force || sessRenderStart !== 0 || sessRenderEnd !== 0) {
        const td = document.createElement('td');
        td.colSpan = 9;
        td.textContent = sessionsMap.size ? `0 of ${fmtNum(sessionsMap.size)} loaded sessions` : lastTelSnapshot ? 'ch=telemetry: no sessions loaded' : 'ch=telemetry: no snapshot';
        const tr = document.createElement('tr');
        tr.appendChild(td);
        sessionsBody.replaceChildren(tr);
        sessRenderStart = 0;
        sessRenderEnd = 0;
        sessRenderedVersion = sessDataVersion;
      }
      return;
    }
    const scrollTop = sessionsWrapEl ? sessionsWrapEl.scrollTop : 0;
    const viewH = sessionsWrapEl && sessionsWrapEl.clientHeight > 0 ? sessionsWrapEl.clientHeight : 320;
    const first = Math.max(0, Math.floor(scrollTop / SESS_ROW_H) - SESS_OVERSCAN);
    const last = Math.min(n, Math.ceil((scrollTop + viewH) / SESS_ROW_H) + SESS_OVERSCAN);
    if (!force && sessRenderedVersion === sessDataVersion && first === sessRenderStart && last === sessRenderEnd) {
      return;
    }
    const frag = document.createDocumentFragment();
    if (first > 0) frag.appendChild(makeSessionsSpacerRow(first * SESS_ROW_H));
    for (let i = first; i < last; i++) {
      frag.appendChild(buildSessionRow(sessionsDisplayArr[i], sessionsEffectiveCohort));
    }
    if (last < n) frag.appendChild(makeSessionsSpacerRow((n - last) * SESS_ROW_H));
    sessionsBody.replaceChildren(frag);
    sessRenderStart = first;
    sessRenderEnd = last;
    sessRenderedVersion = sessDataVersion;
  }

  function scheduleSessionsWindow() {
    if (sessScrollRaf) return;
    sessScrollRaf = requestAnimationFrame(() => renderSessionsWindow(false));
  }

  if (sessionsWrapEl) {
    sessionsWrapEl.addEventListener('scroll', scheduleSessionsWindow, { passive: true });
    if (typeof ResizeObserver === 'function') {
      new ResizeObserver(() => scheduleSessionsWindow()).observe(sessionsWrapEl);
    }
  }

  function quantilesOf(vals) {
    if (telLogStore) return telLogStore.quantiles(vals);
    const c = vals.filter((v) => v > 0).sort((a, b) => a - b);
    const p50 = c.length ? c[Math.floor(c.length / 2)] : 0;
    const p95 = c.length ? c[Math.floor(((c.length - 1) * 95) / 100)] : 0;
    return { p50, p95 };
  }

  /** TTFB and full load of the loaded sessions for each Cloudflare PoP, most sessions first. */
  function latencyByPop(arr) {
    const byPop = new Map();
    for (const s of arr) {
      if (!s.colo || !(s.ttfb_ms > 0 || s.cold_boot_ms > 0)) continue;
      if (!byPop.has(s.colo)) byPop.set(s.colo, []);
      byPop.get(s.colo).push(s);
    }
    const card = document.createElement('div');
    card.className = 'tcd-card tcd-wide';
    const h3 = document.createElement('div');
    h3.className = 'tcd-hdr';
    h3.textContent = 'EDGE LATENCY BY PoP [ms]';
    h3.dataset.tipKey = 'tel.latency';
    const tbl = document.createElement('table');
    tbl.className = 't-t tel-lat';
    const cell = (tag, text, cls = '', key = '') => {
      const c = document.createElement(tag);
      c.textContent = text;
      if (cls) c.className = cls;
      if (key) c.dataset.tipKey = `tel.lat.${key}`;
      return c;
    };
    const head = tbl.createTHead().insertRow();
    for (const [text, key] of [['PoP', 'pop'], ['n', 'n'], ['TTFB P50', 'ttfb'], ['TTFB P95', 'ttfb'], ['LOAD P50', 'load'], ['LOAD P95', 'load']]) {
      head.appendChild(cell('th', text, key === 'pop' ? '' : 'r', key));
    }
    const body = tbl.createTBody();
    const ms = (v) => fig(v || undefined, fixed(1));
    for (const [pop, list] of [...byPop].sort((a, b) => b[1].length - a[1].length).slice(0, 12)) {
      const row = body.insertRow();
      const name = cell('td', pop);
      const flags = createGeoFlagPair({ colo: pop, country: list[0].country });
      if (flags) name.prepend(flags, ' ');
      const [ttfb, load] = ['ttfb_ms', 'cold_boot_ms'].map((k) => quantilesOf(list.map((s) => Number(s[k]) || 0)));
      row.append(name, ...[fmtNum(list.length), ms(ttfb.p50), ms(ttfb.p95), ms(load.p50), ms(load.p95)].map((t, i) => {
        const td = cell('td', t, 'r');
        td.dataset.col = ['n', 'TTFB P50', 'TTFB P95', 'LOAD P50', 'LOAD P95'][i];
        return td;
      }));
    }
    if (!byPop.size) {
      const td = cell('td', 'ttfb_ms, cold_boot_ms: in none of the loaded sessions');
      td.colSpan = 6;
      body.insertRow().appendChild(td);
    }
    card.append(h3, tbl);
    return card;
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
    // Before the first totals nobody has counted anything yet, so there is no 0 to show.
    const counted = Boolean(snapAllTotals) || allArr.length > 0;
    // The server knows how many sessions there are. Its number missing, the loaded ones are the total only once all are loaded.
    const totalOf = (list, told) => (Number.isFinite(told) ? Math.max(list.length, told) : telHasMoreSessions ? undefined : list.length);
    const totalAgentSessions = totalOf(agentArr, snapAllTotals?.agent_sessions);
    const totalGenericBots = totalOf(
      botArr,
      snapAllTotals?.generic_bot_sessions ?? (has(snapAllTotals?.bot_sessions, totalAgentSessions) ? snapAllTotals.bot_sessions - totalAgentSessions : undefined)
    );
    const totalAllSessions = totalOf(allArr, snapAllTotals?.total_sessions);
    const totalHumanSessions = totalOf(humanArr, lastTelSnapshot?.human_totals?.total_sessions);
    if (!counted) {
      syncTelCohortUi(effectiveCohort);
      return;
    }
    syncTelCohortUi(effectiveCohort, totalHumanSessions, totalAgentSessions, totalGenericBots, totalAllSessions);
    const snapAgentPairs = Array.isArray(lastTelSnapshot?.agent_breakdowns?.agents)
      ? lastTelSnapshot.agent_breakdowns.agents.map((x) => [x.label, x.count])
      : null;
    renderAgentRadar(
      allArr,
      totalHumanSessions,
      totalAgentSessions,
      totalGenericBots,
      snapAgentPairs,
      effectiveCohort
    );
    if (el('t-agents')) el('t-agents').textContent = fig(percentOf(totalAgentSessions, add(totalHumanSessions, totalAgentSessions, totalGenericBots)), wholePct);
    if (el('t-agents-sub')) el('t-agents-sub').textContent = 'of sessions';

    const active = useSnapTotals ? snapCohortTotals.active_sessions : arr.filter((s) => s.live).length;
    const shownSessions = useSnapTotals ? snapCohortTotals.total_sessions : arr.length;
    const shareText = (told, test) => fig(useSnapTotals ? told : percentOf(arr.filter(test).length, arr.length), wholePct);

    el('t-active').textContent = fig(active);
    el('t-sessions').textContent = fig(shownSessions);
    el('t-sessions').title = `${fig(totalHumanSessions)} human · ${fig(totalAgentSessions)} AI agent · ${fig(totalGenericBots)} bot (${effectiveCohort.toUpperCase()} cohort)`;
    el('t-events').textContent = fig(countTelEvents());

    const qTtfb = useSnapTotals
      ? { p50: Number(snapCohortTotals.median_ttfb_ms) || 0, p95: Number(snapCohortTotals.p95_ttfb_ms) || 0 }
      : quantilesOf(arr.map((s) => s.ttfb_ms));
    const qBoot = useSnapTotals
      ? { p50: Number(snapCohortTotals.median_boot_ms) || 0, p95: Number(snapCohortTotals.p95_boot_ms) || 0 }
      : quantilesOf(arr.map((s) => s.cold_boot_ms));
    el('t-ttfb').textContent = qTtfb.p50 ? `${qTtfb.p50.toFixed(1)}ms` : '—';
    el('t-ttfb').title = qTtfb.p95 ? `p50 ${fig(qTtfb.p50 || undefined, fixed(1, 'ms'))} · p95 ${qTtfb.p95.toFixed(1)}ms (log.wasm)` : '';
    el('t-boot').textContent = qBoot.p50 ? `${qBoot.p50.toFixed(1)}ms` : '—';
    const localWasmMs = ctx.getEngineStats?.()?.wasmComputeMs || 0;
    el('t-boot').title = qBoot.p95
      ? `Full load (field): p50 ${fig(qBoot.p50 || undefined, fixed(1, 'ms'))} · p95 ${qBoot.p95.toFixed(1)}ms | Client Wasm compute: ${localWasmMs > 0 ? `${localWasmMs.toFixed(1)}ms` : '—'}`
      : '';
    renderWasmDiagnostics();
    el('t-h3').textContent = shareText(snapCohortTotals?.http3_pct, (s) => s.http_proto === 'HTTP/3');
    el('t-webgpu').textContent = shareText(snapCohortTotals?.webgpu_pct, (s) => s.webgpu);
    el('t-hz').textContent = shareText(snapCohortTotals?.high_hz_pct, (s) => s.hz >= 100);

    const agentChartPairs = snapAgentPairs && snapAgentPairs.length
      ? snapAgentPairs
      : (() => {
          const m = new Map();
          for (const s of agentArr) {
            const lbl = s.agent_name || s.browser || 'AI Agent';
            m.set(lbl, (m.get(lbl) || 0) + 1);
          }
          return [...m.entries()].sort((a, b) => b[1] - a[1]);
        })();
    renderTelemetryHeaderCharts({
      allArr,
      arr,
      humanCount: totalHumanSessions,
      agentCount: totalAgentSessions,
      botCount: totalGenericBots,
      agentPairs: agentChartPairs,
      qTtfb,
      qBoot,
      effectiveCohort,
      totalEventsCount: countTelEvents(),
      totalAllSessions,
    });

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

    sessionsDisplayArr = displayArr;
    sessionsEffectiveCohort = effectiveCohort;
    sessDataVersion += 1;
    if (sessionsWrapEl) {
      const tableEl = sessionsBody.parentElement;
      const listKind = effectiveCohort === 'human' ? 'human' : 'mixed';
      if (tableEl.dataset.list !== listKind) tableEl.dataset.list = listKind;
      const cur = sessionsWrapEl.scrollTop;
      if (cur > 0) {
        const kept = clampSessionsScrollTop(cur, displayArr.length, SESS_ROW_H, tableEl.tHead?.offsetHeight || 0, sessionsWrapEl.clientHeight || 320);
        if (kept !== cur) sessionsWrapEl.scrollTop = kept;
      }
    }
    renderSessionsWindow(true);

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

    const tally = (fn) => aggTally(fn).pairs;
    const fromSnapPairs = (list) => (Array.isArray(list) ? list.map((x) => [x.label, x.count]) : []);
    const agentPairs = useSnapTotals && snapCohortBreakdowns
      ? fromSnapPairs(snapCohortBreakdowns.agents)
      : tally((x) => agentLabel(x) || (getSessionActorClass(x) === 'agent' ? x.browser : '')).filter(([k]) => k && k !== 'unknown');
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
        const match = ep.match(/^\/mcp\/((?:tool|res|method|prompt):[a-zA-Z0-9_/:.-]+)$/);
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

    const agentCards = [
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
    ];
    const cards = useSnapTotals && snapCohortBreakdowns
      ? [
          ...agentCards,
          ['BROWSERS / CLIENTS', fromSnapPairs(snapCohortBreakdowns.browsers)],
          ['OS / VENDORS', fromSnapPairs(snapCohortBreakdowns.os)],
          ['FORM FACTORS', fromSnapPairs(snapCohortBreakdowns.form_factors)],
          ['REFRESH RATES', fromSnapPairs(snapCohortBreakdowns.refresh_rates)],
          ['GPUs', fromSnapPairs(snapCohortBreakdowns.gpus)],
          ['CLOUDFLARE PoPs', fromSnapPairs(snapCohortBreakdowns.colos)],
          ['PROTOCOLS', fromSnapPairs(snapCohortBreakdowns.protocols)],
        ]
      : [
          ...agentCards,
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
      const sum = items.reduce((n, [, cnt]) => n + (Number(cnt) || 0), 0);
      for (const [lbl, cnt] of items) {
        const row = document.createElement('div');
        row.className = 'tel-bar-row';
        row.style.backgroundSize = `${sum ? ((100 * (Number(cnt) || 0)) / sum).toFixed(1) : 0}% 100%`;
        const l = document.createElement('span');
        l.className = 'tel-bar-lbl';
        if (title === 'CLOUDFLARE PoPs' && typeof lbl === 'string') {
          const m = lbl.match(/^([A-Z]{3})\s*·\s*([A-Z]{2})\b/);
          const fl = m ? createGeoFlagPair({ colo: m[1], country: m[2] }) : null;
          if (fl) {
            l.classList.add('has-ico');
            l.append(fl, document.createTextNode(lbl));
          } else {
            l.textContent = lbl;
          }
        } else if (title === 'FORM FACTORS') {
          l.classList.add('has-ico');
          l.append(createTelIcon(iconForFormFactor(lbl, false, false), 'tel-ico-sm'), document.createTextNode(lbl));
        } else {
          l.textContent = lbl;
        }
        l.title = lbl;
        const c = document.createElement('span');
        c.className = 'tel-bar-cnt';
        c.textContent = plain(cnt);
        row.append(l, c);
        div.appendChild(row);
      }
      cFrag.appendChild(div);
    }
    breakdownsEl.replaceChildren(cFrag);
  }

  function renderInspector(session) {
    if (!session) return;
    if (session.sid !== inspectedSid) {
      inspectedSid = session.sid;
      openBreakouts.clear();
    }
    inspSidEl.textContent = `sid:${session.sid} (${plain(session.event_count)} ev)`;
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
            isCheckedAgent(session)
              ? `VERIFIED BY CLOUDFLARE (${e.verifiedBotCategory || 'known bot'})`
              : e.hasWebBotAuth
                ? 'Sent an RFC 9421 signature header; the signature is not checked'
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
          ['CSS Viewport', `${plain(c.vw || session.vw)} × ${plain(c.vh || session.vh)} px (resizes: ${plain(session.resize_count)})`],
          ['Physical Pixels', `${c.physW || physicalPx(session.vw, session.dpr)} × ${c.physH || physicalPx(session.vh, session.dpr)} px (DPR ${plain(c.dpr || session.dpr)})`],
          ['Outer Window', `${c.outerW || '—'} × ${c.outerH || '—'}`],
          ['Screen / Avail', `${c.screenW || '—'}×${c.screenH || '—'} / ${c.availW || '—'}×${c.availH || '—'}`],
          ['Visual Viewport', `${c.visualVw || '—'}×${c.visualVh || '—'} (zoom ${c.pinchScale || '—'}x)`],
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
          ['240Hz LoAF / Heap', `LoAFs=${c.loafCount ?? '—'} · JS Heap=${c.heapMB ?? '—'} MB · Fonts=${(c.fontsLoaded || []).join(', ') || 'system'}`],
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

    const inspGrpKeys = {
      'ACTOR & AGENT IDENTITY': 'insp.grp.actor',
      'LIVE VIEWPORT & DISPLAY': 'insp.grp.viewport',
      'BROWSER, ENGINE & OS': 'insp.grp.browser',
      'HARDWARE, GPU & WASM': 'insp.grp.gpu',
      'CLOUDFLARE EDGE (request.cf + Client Hints)': 'insp.grp.edge',
      'NETWORK, CORE WEB VITALS & APP PERF': 'insp.grp.perf',
    };
    const frag = document.createDocumentFragment();
    for (const [title, kvs] of groups) {
      const sec = document.createElement('div');
      sec.className = 'insp-group';
      const h4 = document.createElement('h4');
      if (inspGrpKeys[title]) h4.dataset.tipKey = inspGrpKeys[title];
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
        if (k === 'PoP / Location') {
          const fl = createGeoFlagPair({
            country: e.country || session.country,
            colo: e.colo || session.colo,
            region: e.region,
            city: e.city,
          });
          if (fl) {
            ev.classList.add('has-ico');
            ev.append(fl, document.createTextNode(String(v)));
          } else {
            ev.textContent = String(v);
          }
        } else if (k === 'OS & Platform') {
          ev.classList.add('has-ico');
          ev.append(createTelIcon(iconForOs(c.os || session.os, actorClass === 'agent'), 'tel-ico-sm'), document.createTextNode(String(v)));
        } else if (k === 'Form Factor') {
          ev.classList.add('has-ico');
          ev.append(createTelIcon(iconForFormFactor(c.formFactor || session.form_factor, actorClass === 'agent', actorClass === 'bot'), 'tel-ico-sm'), document.createTextNode(String(v)));
        } else {
          ev.textContent = String(v);
        }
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
            chip.dataset.tipKey = 'tel.agg_pill';
            chip.dataset.tipLive = `${aggSpec.label} — click to expand cohort breakout`;
            chip.textContent = `${cnt}/${lastCohortAgg.total} · ${pct}%`;
            breakoutEl = document.createElement('div');
            breakoutEl.className = 'insp-agg-breakout';
            breakoutEl.hidden = !openBreakouts.has(k);
            chip.classList.toggle('is-open', !breakoutEl.hidden);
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
              if (breakoutEl.hidden) openBreakouts.delete(k);
              else openBreakouts.add(k);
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
        slot.sq.dataset.tipKey = 'tel.ev.row';
        slot.sq.textContent = `#${ev.seq}`;
        slot.t.dataset.tipKey = 'tel.ev.row';
        slot.t.textContent = fmtDateClock(ev.ts, true);
        slot.t.dataset.tipLive = fmtFullLocalUtc(ev.ts);
        slot.k.className = `tel-ev-k tel-ev-k-${ev.kind}`;
        slot.k.dataset.tipKey = 'tel.ev.kind';
        slot.k.textContent = ev.kind === 'agent_req' ? 'AGENT' : (ev.kind || 'boot').toUpperCase();
        const sTxt = `[${ev.colo}] ${ev.summary}`;
        slot.s.dataset.tipKey = 'tel.ev.row';
        slot.s.textContent = sTxt;
        slot.s.dataset.tipLive = `#${ev.seq} · sid:${ev.sid} · ${fmtFullLocalUtc(ev.ts)} · ${sTxt}`;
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
    const allCnt = countTelEvents();
    evCountEl.textContent = telSearchQuery && allCnt !== undefined
      ? `${fmtNum(telMatchedIndices.length)} / ${fmtNum(allCnt)}`
      : fig(allCnt);
    el('t-events').textContent = fig(allCnt);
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
    // Hidden until it is known whether there are figures: full and empty have different heights, and nothing seen may move.
    if (!lastTelSnapshot && telemetryViewEl && !telemetryViewEl.dataset.snapshot) {
      telemetryViewEl.dataset.snapshot = 'wait';
      setTimeout(() => { if (telemetryViewEl.dataset.snapshot === 'wait') telemetryViewEl.dataset.snapshot = 'late'; }, 1500);
    }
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
        const snapSessions = msg.sessions || [];
        // The first page may end before the sessions that were loaded earlier, unless one of them is in it unchanged.
        const joins = snapSessions.some((s) => sessionsMap.get(s.sid)?.last_seen === s.last_seen);
        telSessionOffset = joins ? Math.max(telSessionOffset, snapSessions.length) : snapSessions.length;
        for (const s of snapSessions) sessionsMap.set(s.sid, s);
        for (const s of msg.recent_agents || []) sessionsMap.set(s.sid, s);
        if (msg.totals?.first_event_ts) firstTelTs = msg.totals.first_event_ts;
        if (msg.totals?.first_event_seq) firstTelSeq = msg.totals.first_event_seq;
        totalTelEvents = Math.max(totalTelEvents, msg.totals?.total_events || 0);
        telHasMoreSessions = msg.has_more_sessions !== false;
        telSessionsHydrated = !telHasMoreSessions;
        telHydratedAll = msg.has_more_events === false;
        const snapEvents = Array.isArray(msg.events) ? msg.events : [];
        const newestBefore = latestTelSeqLoaded;
        const snapFirstSeq = snapEvents.reduce((min, e) => (Number(e?.seq) > 0 ? Math.min(min, Number(e.seq)) : min), Infinity);
        ingestTelBatch(snapEvents);
        if (newestBefore > 0 && Number.isFinite(snapFirstSeq) && snapFirstSeq > newestBefore + 1) {
          telGapEndSeq = snapFirstSeq;
          if (telGapAfterSeq <= 0) telGapAfterSeq = newestBefore;
        }
        fillTelEventGap();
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
        // The build is drawn a frame or more later, and it is above the tables.
        const shownBy = performance.now() + 1000;
        const show = () => {
          if (msg.build && document.querySelector('#build-analytics-strip .tel-empty') && performance.now() < shownBy) requestAnimationFrame(show);
          else if (telemetryViewEl) telemetryViewEl.dataset.snapshot = 'here';
        };
        show();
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
      if (!lastTelSnapshot && telemetryViewEl) telemetryViewEl.dataset.snapshot = 'none';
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
    const h = snap.human_totals?.total_sessions;
    const a = snap.agent_totals?.total_sessions ?? snap.totals?.agent_sessions;
    const b = snap.bot_totals?.total_sessions ?? snap.totals?.generic_bot_sessions;
    const tot = snap.totals?.total_sessions ?? add(h, a, b);
    agPopLiveSummaryEl.textContent = `LIVE OBSERVED TRAFFIC · ${fig(a)} AI AGENTS · ${fig(b)} BOTS · ${fig(h)} HUMANS (${fig(tot)} TOTAL)`;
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
        cn.textContent = fig(item.count);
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
        empty.dataset.tipKey = 'ag.empty_pill';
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
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(renderAgentsPopLive)
        .catch(() => {
          agentsPopLoaded = false; // the next opening asks again
          if (agPopLiveSummaryEl && !lastTelSnapshot) agPopLiveSummaryEl.textContent = 'LIVE AGENT TELEMETRY · could not be loaded';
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
      const chunks = [];
      let rollupCount = 0;
      let sessionChunkCount = 0;
      let activeStreams = 0;
      if (!doc?.manifests || typeof doc.manifests !== 'object') throw new Error('no manifests');
      for (const m of Object.values(doc.manifests)) {
        if (!m || typeof m !== 'object') continue;
        const mChunks = Array.isArray(m.chunks) ? m.chunks : [];
        if (mChunks.length) {
          activeStreams += 1;
          chunks.push(...mChunks);
        }
        if (Array.isArray(m.rollups)) rollupCount += m.rollups.length;
        if (Array.isArray(m.session_chunks)) sessionChunkCount += m.session_chunks.length;
      }
      const totalEvs = sumOf(chunks, (c) => c.event_count ?? c.count);
      const totalBytes = sumOf(chunks, (c) => c.bytes ?? c.size);
      const chunkSuffix = rollupCount || sessionChunkCount
        ? ` (+${rollupCount} rollups, ${sessionChunkCount} sess)`
        : activeStreams > 0
          ? ` across ${activeStreams} streams`
          : '';
      const frag = document.createDocumentFragment();
      const grid = document.createElement('div');
      grid.className = 'tel-arch-grid';
      for (const [k, v, cls] of [
        ['IMMUTABLE R2 CHUNKS', `${fmtNum(chunks.length)} CRC32 NDJSON${chunkSuffix}`, 'c-pure'],
        ['ARCHIVED EVENTS', totalEvs === 0 ? `${fig(countTelEvents())} in DO SQLite` : fig(totalEvs), 'c-live'],
        ['ARCHIVE PAYLOAD', totalBytes === 0 ? 'Live hot DO SQLite' : totalBytes >= 1048576 ? `${(totalBytes / 1048576).toFixed(2)} MB` : fig(ratioOf(totalBytes, 1024), fixed(1, ' KB')), ''],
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
      telArchiveStatsEl.textContent = 'The archive summary could not be loaded. Click EVENTS NDJSON, SESSIONS NDJSON, or R2 ARCHIVE above to inspect or download.';
    }
  }

  function renderWasmDiagnostics() {
    if (!telWasmDiagEl) return;
    const st = ctx.getEngineStats?.() || {};
    const hist = st.searchLatencyHist || [];
    const lastUs = hist[hist.length - 1];
    const medUs = [...hist].sort((a, b) => a - b)[Math.floor(hist.length / 2)];
    const wasmPill = el('tel-wasm-pill');
    if (wasmPill) wasmPill.textContent = `${fig(ctx.getMeta?.()?.trust_contracts?.repos?.live?.live_actuals?.wasm_cores)} CORES · ZERO GLUE`;
    const cores = [
      ['physproof.wasm', 'Eager (inlined)', 'SIMD128 corpus search, v4 query parser, HUD stats & E×B tally'],
      ['edge.wasm', 'CF Worker Edge', 'SIMD128 AI-agent/bot classifier, scanner firewall, PPLE/PPLG validator & 16-token SSR'],
      ['ui.wasm', 'Lazy (UI)', '6-tier modular frames solver, command palette ranker & E4 heralding'],
      ['log.wasm', 'Lazy (Live/Tel)', 'Zero-alloc forever log FTS, noise folding & quantile/sparkline math'],
      ['graph.wasm', 'Lazy (#graph)', 'O(V+E) 5-layout DAG solver, blast cone BFS & spatial picking'],
      ['riscv.wasm', 'Lazy (#os)', 'RV64IM + 8-PMP + Sv39 MMU emulator'],
      ['soc.wasm', 'Lazy (#soc)', '4-phase RTL simulator, Vault CE firewall & Landauer CSRs'],
      ['stage0_lrat.wasm', 'Lazy (#soc)', 'Zero-dep RUP+Delete LRAT SAT proof checker matching pure-CIC0 Lrat0'],
      ['metal-smt.wasm', 'Lazy (#soc)', 'QF_BV CDCL bit-vector solver & stage0-lrat-check on built-in example limits'],
      ['metal-trace.wasm', 'Lazy (#soc)', 'Trace2FSM rules on a scripted .vmt trace, not one from hardware'],
      ['noetheron.wasm', 'Lazy (#soc)', 'Noetheron .bdag/.edag structural proof-DAG validator & mutant gate'],
      ['control.wasm', 'Lazy (#control)', 'Q4.11 ReLU MLP ZOH & symplectic integrators'],
      ['tips.wasm', 'Lazy (Hover)', globalThis.__pplTipsCount ? `${fmtNum(globalThis.__pplTipsCount)}-entry dual-layer technical + intuitive rollover catalog` : 'Dual-layer technical + intuitive rollover catalog'],
      ['kernel.wasm', 'Lazy (Worker)', 'Upstream Rust nanoda_lib 0.4.33 independent Lean 4 kernel'],
    ];
    const frag = document.createDocumentFragment();
    const kpiRow = document.createElement('div');
    kpiRow.className = 'tel-arch-grid';
    const wasmComputeLabel = st.wasmComputeMs > 0
      ? `${st.wasmComputeMs.toFixed(1)} ms (${searchTime(medUs)} search)`
      : `${searchTime(medUs)} med / ${searchTime(lastUs)} last`;
    for (const [k, v, cls] of [
      ['WASM COMPUTE TIME', wasmComputeLabel, 'c-pure'],
      ['PPL3 CORPUS INDEX', `${fig(ratioOf(st.binBytes || undefined, 1024), fixed(0, ' KB'))} (${fig(st.modCount)} mod)`, ''],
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
      r.dataset.tipKey = `wasm.core.${name.replace(/\.wasm$/, '')}`;
      const c1 = document.createElement('span'); c1.className = 'tw-name'; c1.textContent = name;
      const c2 = document.createElement('span'); c2.className = 'tw-tier'; c2.textContent = tier;
      const c3 = document.createElement('span'); c3.className = 'tw-role'; c3.textContent = role;
      r.append(c1, c2, c3);
      list.appendChild(r);
    }
    frag.append(kpiRow, list);
    telWasmDiagEl.replaceChildren(frag);
  }

  function parseHashScope() {
    const h = String(location.hash || '').toLowerCase();
    if (h === '#telemetry/compute') return 'compute';
    if (h === '#telemetry/web') return 'web';
    return null;
  }

  function setChartsOpen(open) {
    telChartsOpen = open;
    telChartDeckEl.hidden = !open;
    telChartsToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    telChartsToggleBtn.textContent = open ? 'HISTOGRAMS ▴' : 'HISTOGRAMS ▾';
    if (open && lastHeaderVizCtx) renderTelemetryHeaderCharts(lastHeaderVizCtx);
  }

  function setTelScope(nextScope, opts = {}) {
    const scope = nextScope === 'compute' || nextScope === 'web' ? nextScope : 'all';
    const { persist = true, syncHash = true } = opts;
    telScope = scope;
    if (telemetryViewEl) telemetryViewEl.dataset.telScope = scope;
    for (const [btn, key] of [
      [telScopeAllBtn, 'all'],
      [telScopeComputeBtn, 'compute'],
      [telScopeWebBtn, 'web'],
    ]) {
      if (!btn) continue;
      const on = key === scope;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
    }
    // WEB alone has room for the charts, a phone doesn't.
    if (scope === 'web' && window.innerWidth >= 1100 && telChartDeckEl && telChartsToggleBtn) setChartsOpen(true);
    if (telScopePillEl) {
      telScopePillEl.textContent = scope === 'compute'
        ? 'Cloud Compute Only (Colab / Lean 4)'
        : scope === 'web'
          ? 'Web & Edge Only (Cloudflare / Sessions)'
          : 'Cloud Compute + Web & Edge';
    }
    if (persist) {
      try { localStorage.setItem('ppl_tel_scope', scope); } catch (_) {}
    }
    if (syncHash && ctx.getCurrentMode() === 'telemetry') {
      const targetHash = scope === 'compute' ? '#telemetry/compute' : scope === 'web' ? '#telemetry/web' : '#telemetry';
      if (location.hash !== targetHash) history.replaceState(null, '', targetHash);
    }
    if (scope !== 'web') {
      ctx.ensureLiveUiLoaded().then((lui) => {
        requestAnimationFrame(() => {
          lui?.ensureTelemetryBuildLoaded?.();
          window.dispatchEvent(new Event('resize'));
        });
      });
    } else if (lastHeaderVizCtx) {
      requestAnimationFrame(() => renderTelemetryHeaderCharts(lastHeaderVizCtx));
    }
  }

  // Decorate scope tab buttons with crisp inline SVG icons once
  for (const [btn, ico, tone] of [
    [telScopeAllBtn, 'split', ''],
    [telScopeComputeBtn, 'cloud', 'is-cpu'],
    [telScopeWebBtn, 'globe', 'is-gpu'],
  ]) {
    if (btn && !btn.querySelector('svg')) {
      btn.prepend(createTelIcon(ico, `tel-ico-sm${tone ? ` ${tone}` : ''}`));
    }
  }
  if (telScopeGroupEl) {
    telScopeGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn?.dataset.telScope) return;
      setTelScope(btn.dataset.telScope, { persist: true, syncHash: true });
    });
  }

  function activate() {
    const hashScope = parseHashScope();
    let initialScope = hashScope;
    if (!initialScope && !telDidActivate) {
      try {
        const saved = localStorage.getItem('ppl_tel_scope');
        if (saved === 'compute' || saved === 'web' || saved === 'all') initialScope = saved;
      } catch (_) {}
    }
    telDidActivate = true;
    setTelScope(initialScope || 'all', { persist: false, syncHash: true });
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
  if (telChartsToggleBtn && telChartDeckEl) {
    telChartsToggleBtn.addEventListener('click', () => {
      setChartsOpen(!telChartsOpen);
    });
  }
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
  };
}
