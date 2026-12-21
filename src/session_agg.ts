import { classifyTelemetryActor, type ActorClass } from './actor_classify.ts';

export type SessionScalarRow = {
  sid: string;
  last_seen: number;
  active: number;
  event_count: number;
  hz: number;
  form_factor: string;
  browser: string;
  os: string;
  cpu_arch: string;
  gpu_summary: string;
  webgpu: number;
  colo: string;
  country: string;
  http_proto: string;
  ttfb_ms: number;
  cold_boot_ms: number;
  wasm_us: number;
  as_org: string;
  is_bot: number;
  actor_class: string;
  agent_name: string;
  agent_vendor: string;
  agent_kind: string;
  path: string;
};

export type SessionScalarInput = Omit<
  SessionScalarRow,
  'actor_class' | 'agent_name' | 'agent_vendor' | 'agent_kind' | 'path'
> & {
  actor_class?: string;
  agent_name?: string;
  agent_vendor?: string;
  agent_kind?: string;
  path?: string;
};

export interface CohortAggState {
  count: number;
  h3Count: number;
  webgpuCount: number;
  highHzCount: number;
  eventSum: number;
  ttfbVals: number[];
  bootVals: number[];
  wasmVals: number[];
  browsers: Record<string, number>;
  os: Record<string, number>;
  form_factors: Record<string, number>;
  gpus: Record<string, number>;
  colos: Record<string, number>;
  protocols: Record<string, number>;
  refresh_rates: Record<string, number>;
  actor_classes: Record<string, number>;
  agents: Record<string, number>;
  agent_kinds: Record<string, number>;
  mcp_tools: Record<string, number>;
}

export interface SessionAggState {
  v: 1;
  all: CohortAggState;
  human: CohortAggState;
  agent: CohortAggState;
  bot: CohortAggState;
  botSessions: number;
  genericBotSessions: number;
}

export interface ActiveCohortCounts {
  all: number;
  human: number;
  agent: number;
  bot: number;
}

export const SESSION_AGG_QUANTILE_CAP = 2048;

export function makeCohortAggState(): CohortAggState {
  return {
    count: 0,
    h3Count: 0,
    webgpuCount: 0,
    highHzCount: 0,
    eventSum: 0,
    ttfbVals: [],
    bootVals: [],
    wasmVals: [],
    browsers: {},
    os: {},
    form_factors: {},
    gpus: {},
    colos: {},
    protocols: {},
    refresh_rates: {},
    actor_classes: {},
    agents: {},
    agent_kinds: {},
    mcp_tools: {},
  };
}

export function createSessionAggState(): SessionAggState {
  return {
    v: 1,
    all: makeCohortAggState(),
    human: makeCohortAggState(),
    agent: makeCohortAggState(),
    bot: makeCohortAggState(),
    botSessions: 0,
    genericBotSessions: 0,
  };
}

export function resolveSessionActorClass(r: SessionScalarInput): ActorClass {
  if (r.actor_class === 'agent' || r.actor_class === 'bot') {
    return r.actor_class;
  }
  if (r.actor_class === 'human' && r.is_bot === 0) {
    return 'human';
  }
  const cls = classifyTelemetryActor({
    browser: r.browser,
    gpu_summary: r.gpu_summary,
    webgpu: r.webgpu,
    as_org: r.as_org,
    path: r.path || '',
  }).actor_class;
  if (r.is_bot === 1 && cls === 'human') return 'bot';
  return cls;
}

function adjustBucket(rec: Record<string, number>, rawKey: string, delta: number): void {
  const k = rawKey || 'unknown';
  const next = (rec[k] || 0) + delta;
  if (next <= 0) delete rec[k];
  else rec[k] = next;
}

function pushReservoir(arr: number[], seen: number, v: number): void {
  if (arr.length < SESSION_AGG_QUANTILE_CAP) {
    arr.push(v);
  } else {
    const slot = (seen * 2654435761) >>> 0;
    if (slot % Math.max(1, seen) < SESSION_AGG_QUANTILE_CAP) {
      arr[slot % SESSION_AGG_QUANTILE_CAP] = v;
    }
  }
}

function refreshBucketForHz(hz: number): string {
  return hz >= 200 ? '240Hz+' : hz >= 100 ? '120-165Hz' : hz > 0 ? '60Hz' : 'unmeasured';
}

function agentLabelFor(r: SessionScalarInput, cls: ActorClass): string {
  if (r.agent_name) {
    return r.agent_vendor ? `${r.agent_name} (${r.agent_vendor})` : r.agent_name;
  }
  return cls === 'agent' ? r.browser : '';
}

function mcpToolFor(pathStr?: string): string {
  if (typeof pathStr !== 'string') return '';
  const m = pathStr.match(/^\/mcp\/((?:tool|res|method|prompt):[a-zA-Z0-9_/:.-]+)$/);
  return m ? m[1] : '';
}

function applyRowToCohort(acc: CohortAggState, r: SessionScalarInput, cls: ActorClass, sign: 1 | -1, sampleMetrics: boolean): void {
  acc.count = Math.max(0, acc.count + sign);
  acc.eventSum = Math.max(0, acc.eventSum + sign * (r.event_count || 0));
  if (r.http_proto === 'HTTP/3') acc.h3Count = Math.max(0, acc.h3Count + sign);
  if (r.webgpu === 1) acc.webgpuCount = Math.max(0, acc.webgpuCount + sign);
  if (r.hz >= 100) acc.highHzCount = Math.max(0, acc.highHzCount + sign);
  if (sign === 1 && sampleMetrics) {
    pushReservoir(acc.ttfbVals, acc.count, r.ttfb_ms);
    pushReservoir(acc.bootVals, acc.count, r.cold_boot_ms);
    pushReservoir(acc.wasmVals, acc.count, r.wasm_us);
  }
  adjustBucket(acc.browsers, r.browser, sign);
  adjustBucket(acc.os, r.os, sign);
  adjustBucket(acc.form_factors, r.form_factor, sign);
  adjustBucket(acc.gpus, r.gpu_summary, sign);
  adjustBucket(acc.colos, `${r.colo} (${r.country})`, sign);
  adjustBucket(acc.protocols, r.http_proto, sign);
  adjustBucket(acc.refresh_rates, refreshBucketForHz(r.hz), sign);
  adjustBucket(acc.actor_classes, r.actor_class || (r.is_bot === 1 ? 'bot' : 'human'), sign);
  const aLbl = agentLabelFor(r, cls);
  if (aLbl) adjustBucket(acc.agents, aLbl, sign);
  if (r.agent_kind) adjustBucket(acc.agent_kinds, r.agent_kind, sign);
  const mcp = mcpToolFor(r.path);
  if (mcp) adjustBucket(acc.mcp_tools, mcp, sign);
}

/**
 * O(1) incremental session counter & breakdown update.
 * Pass prev=null when inserting a brand-new session, or prev=existingRow on upsert.
 */
export function applySessionDelta(
  state: SessionAggState,
  prev: SessionScalarInput | null,
  next: SessionScalarInput
): void {
  if (prev) {
    const prevCls = resolveSessionActorClass(prev);
    applyRowToCohort(state.all, prev, prevCls, -1, false);
    if (prevCls === 'agent') {
      applyRowToCohort(state.agent, prev, prevCls, -1, false);
      state.botSessions = Math.max(0, state.botSessions - 1);
    } else if (prevCls === 'bot') {
      applyRowToCohort(state.bot, prev, prevCls, -1, false);
      state.genericBotSessions = Math.max(0, state.genericBotSessions - 1);
      state.botSessions = Math.max(0, state.botSessions - 1);
    } else {
      applyRowToCohort(state.human, prev, prevCls, -1, false);
    }
  }
  const nextCls = resolveSessionActorClass(next);
  const sampleMetrics =
    !prev ||
    ((prev.ttfb_ms || 0) <= 0 && (next.ttfb_ms || 0) > 0) ||
    ((prev.cold_boot_ms || 0) <= 0 && (next.cold_boot_ms || 0) > 0) ||
    ((prev.wasm_us || 0) <= 0 && (next.wasm_us || 0) > 0);
  applyRowToCohort(state.all, next, nextCls, 1, sampleMetrics);
  if (nextCls === 'agent') {
    applyRowToCohort(state.agent, next, nextCls, 1, sampleMetrics);
    state.botSessions += 1;
  } else if (nextCls === 'bot') {
    applyRowToCohort(state.bot, next, nextCls, 1, sampleMetrics);
    state.genericBotSessions += 1;
    state.botSessions += 1;
  } else {
    applyRowToCohort(state.human, next, nextCls, 1, sampleMetrics);
  }
}

export function finalizeSessionAgg(
  state: SessionAggState,
  activeCounts: ActiveCohortCounts,
  quantilesFn: (vals: number[]) => { p50: number; p95: number }
) {
  const toPairs = (rec: Record<string, number>) =>
    Object.entries(rec)
      .filter(([, c]) => c > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label, count }));
  const agentSessions = state.agent.count;
  const finalizeCohort = (acc: CohortAggState, activeCount: number) => {
    const denom = acc.count || 1;
    const ttfbQ = quantilesFn(acc.ttfbVals);
    const bootQ = quantilesFn(acc.bootVals);
    const wasmQ = quantilesFn(acc.wasmVals);
    return {
      metrics: {
        active_sessions: activeCount,
        total_sessions: acc.count,
        total_events: acc.eventSum,
        bot_sessions: state.botSessions,
        agent_sessions: agentSessions,
        generic_bot_sessions: state.genericBotSessions,
        median_ttfb_ms: ttfbQ.p50,
        p95_ttfb_ms: ttfbQ.p95,
        median_boot_ms: bootQ.p50,
        p95_boot_ms: bootQ.p95,
        median_wasm_us: wasmQ.p50,
        http3_pct: acc.count ? Math.round((100 * acc.h3Count) / denom) : 0,
        webgpu_pct: acc.count ? Math.round((100 * acc.webgpuCount) / denom) : 0,
        high_hz_pct: acc.count ? Math.round((100 * acc.highHzCount) / denom) : 0,
      },
      breakdowns: {
        browsers: toPairs(acc.browsers),
        os: toPairs(acc.os),
        form_factors: toPairs(acc.form_factors),
        gpus: toPairs(acc.gpus),
        colos: toPairs(acc.colos),
        protocols: toPairs(acc.protocols),
        refresh_rates: toPairs(acc.refresh_rates),
        actor_classes: toPairs(acc.actor_classes),
        agents: toPairs(acc.agents),
        agent_kinds: toPairs(acc.agent_kinds),
        mcp_tools: toPairs(acc.mcp_tools),
      },
    };
  };
  return {
    scalarCount: state.all.count,
    allAgg: finalizeCohort(state.all, activeCounts.all),
    humanAgg: finalizeCohort(state.human, activeCounts.human),
    agentAgg: finalizeCohort(state.agent, activeCounts.agent),
    botAgg: finalizeCohort(state.bot, activeCounts.bot),
  };
}
