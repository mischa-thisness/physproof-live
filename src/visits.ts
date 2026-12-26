// The telemetry feed's short view of the stored visits: who came, what they asked for, and which visits are our own.
// Pure functions over stored records, so that tests can run them on the whole history. Nothing here is stored.
import type { ClientTelemetryPayload, EdgeContext } from './telemetry_hub';

/**
 * - `person`: a browser that behaves like a person's
 * - `asked`: an AI program that looks something up because a person asked it to
 * - `search`, `directory`, `training`: robots that say who they are
 * - `robot`: a browser without a person
 * - `unnamed`: a program that does not say who it is
 */
export type VisitKind = 'person' | 'asked' | 'search' | 'directory' | 'training' | 'robot' | 'unnamed';

/** How to tell our own visits. Networks and devices come from the secret `OWN_VISITS`, never from the repository. */
export interface OwnRules {
  /** Numbers or exact names of the networks at home. */
  networks?: Array<number | string>;
  /** Our computers, by graphics chip and time zone. */
  devices?: Array<{ gpu: string; tz: string }>;
  /** Numbers of the VPN networks we use. Only scripts count as ours there, because strangers use them too. */
  tunnels?: number[];
}

export interface VisitorRecord {
  client?: Partial<ClientTelemetryPayload> | null;
  edge?: Partial<EdgeContext> | null;
  actorClass: string;
  browser: string;
  os: string;
  gpu: string;
  durationMs: number;
}

export interface Visitor {
  id: string;
  own?: 1;
  kind: VisitKind;
  /** Who it says it is, or the program it uses. Empty when it gives neither. */
  name: string;
  browser?: string;
  os?: string;
  gpu?: string;
  size?: string;
  colo?: string;
  /** Tells networks apart without naming them. */
  net?: number;
}

const OWN_PROGRAM_RE = /^(?:physproof|check|audit|verify)[\w-]*(?:\/|$)|\bantigravity\b|mischa-thisness|feed-audit/i;
/** A browser or a real robot sends a long text. A script sends one word, or names PowerShell. */
const SCRIPT_RE = /^\S+$|WindowsPowerShell/i;

const NAMED: ReadonlyArray<readonly [RegExp, string, VisitKind]> = [
  [/ChatGPT-User/i, 'ChatGPT', 'asked'],
  [/Claude-User/i, 'Claude', 'asked'],
  [/Perplexity-User/i, 'Perplexity', 'asked'],
  [/MistralAI-User/i, 'Le Chat', 'asked'],
  [/DuckAssistBot/i, 'DuckDuckGo', 'asked'],
  [/meta-externalfetcher/i, 'Meta AI', 'asked'],
  [/OAI-SearchBot/i, 'OpenAI', 'search'],
  [/Claude-SearchBot/i, 'Anthropic', 'search'],
  [/meta-webindexer/i, 'Meta', 'search'],
  [/PerplexityBot/i, 'Perplexity', 'search'],
  [/Epochal/i, 'Epochal', 'search'],
  [/KeenableBot/i, 'Keenable', 'search'],
  [/ExaSearchBot|ExaBot/i, 'Exa', 'search'],
  [/ShapBot/i, 'Parallel', 'search'],
  [/ibou/i, 'Ibou', 'search'],
  [/Barkrowler/i, 'Babbar', 'search'],
  [/MJ12bot/i, 'Majestic', 'search'],
  [/DotBot/i, 'Moz', 'search'],
  [/bingbot/i, 'Bing', 'search'],
  [/CensysInspect/i, 'Censys', 'search'],
  [/GPTBot/i, 'OpenAI', 'training'],
  [/ClaudeBot|Claude-Web|anthropic-ai/i, 'Anthropic', 'training'],
  [/meta-externalagent/i, 'Meta', 'training'],
  [/Google-Extended/i, 'Google', 'training'],
  [/Applebot-Extended/i, 'Apple', 'training'],
  [/Reflectionbot/i, 'Reflection AI', 'training'],
  [/Bytespider/i, 'ByteDance', 'training'],
  [/CCBot/i, 'Common Crawl', 'training'],
  [/GrokBot|xAI-/i, 'xAI', 'training'],
  [/Googlebot|Google-InspectionTool/i, 'Google', 'search'],
  [/Applebot/i, 'Apple', 'search'],
  [/AXON-Scout/i, 'AXON Scout', 'directory'],
  [/agentwebmap/i, 'Agent Web Map', 'directory'],
  [/CoordinAgent/i, 'CoordinAgent', 'directory'],
  [/AgentRegistry/i, 'AgentRegistry', 'directory'],
  [/AgentTrustBot/i, 'AgentTrust', 'directory'],
  [/MCPYellowPages/i, 'MCP Yellow Pages', 'directory'],
  [/MCPScope/i, 'MCPScope', 'directory'],
];
const SCRIPTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/python/i, 'Python'],
  [/aiohttp/i, 'Python'],
  [/^(?:node|undici|axios)\b|node-fetch/i, 'Node.js'],
  [/Go-http-client/i, 'Go'],
  [/^curl/i, 'curl'],
  [/^wget/i, 'wget'],
];

/** Networks of data centres. A browser there is a robot, whatever it says. */
const DATA_CENTRE_RE =
  /\b(?:google llc|google cloud|amazon|aws|microsoft|azure|oracle|digitalocean|hetzner|ovh|linode|akamai|vultr|choopa|contabo|hostinger|leaseweb|scaleway|tencent|aceville|collyer quay|alibaba|aliyun|bytedance|huawei cloud|meta platforms|facebook|cloudflare|fastly|hostroyale|host europe|ionos|github)\b/i;

function offsetMinutes(tz: string, at: number): number | null {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(at);
    const m = /GMT(?:([+-])(\d\d):(\d\d))?/.exec(parts.find((p) => p.type === 'timeZoneName')?.value || '');
    return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2] || 0) * 60 + Number(m[3] || 0)) : null;
  } catch (_) {
    return null;
  }
}

/** Reads the secret. What is missing or broken counts as no rule, and no error may quote the text. */
export function parseOwnRules(text: unknown): OwnRules {
  let rules: Record<string, unknown> | null = null;
  try {
    rules = JSON.parse(String(text)) as Record<string, unknown> | null;
  } catch (_) {}
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : []);
  const isNumber = (x: unknown): x is number => typeof x === 'number' && x > 0;
  return {
    networks: list(rules?.networks).filter((x): x is number | string => isNumber(x) || (typeof x === 'string' && x !== '')),
    devices: list(rules?.devices).filter((x): x is { gpu: string; tz: string } => {
      const d = x as { gpu?: unknown; tz?: unknown } | null;
      return typeof d?.gpu === 'string' && d.gpu !== '' && typeof d.tz === 'string';
    }),
    tunnels: list(rules?.tunnels).filter(isNumber),
  };
}

const uaOf = (r: VisitorRecord): string => String(r.edge?.rawUa || r.client?.ua || '');

export function isOwnVisit(r: VisitorRecord, rules: OwnRules): boolean {
  const ua = uaOf(r);
  if (OWN_PROGRAM_RE.test(ua)) return true;
  const asn = Number(r.edge?.asn) || 0;
  const org = String(r.edge?.asOrg || '');
  if ((rules.networks || []).some((x) => (typeof x === 'number' ? x === asn : x === org))) return true;
  if ((rules.devices || []).some((d) => d.gpu && r.gpu.includes(d.gpu) && r.client?.tz === d.tz)) return true;
  return (rules.tunnels || []).includes(asn) && SCRIPT_RE.test(ua);
}

/** Who a visitor is, by what the record holds. */
export function kindOfVisit(r: VisitorRecord, at: number): { kind: VisitKind; name: string } {
  const ua = uaOf(r);
  for (const [re, name, kind] of NAMED) if (re.test(ua)) return { kind, name };
  const asked = /\b([A-Z][A-Za-z]{2,20}?)-?User\//.exec(ua);
  if (asked) return { kind: 'asked', name: asked[1] };
  if (r.actorClass === 'agent') {
    const robot = /\b([A-Za-z][\w.-]{1,30}(?:bot|crawler|spider))\b/i.exec(ua);
    if (robot) return { kind: 'search', name: robot[1].replace(/bot$/i, '') || robot[1] };
  }
  const script = SCRIPTS.find(([re]) => re.test(ua) || re.test(r.browser))?.[1] || '';
  if (r.actorClass === 'agent' || script) return { kind: 'unnamed', name: script };
  if (r.actorClass !== 'human' || DATA_CENTRE_RE.test(String(r.edge?.asOrg || ''))) return { kind: 'robot', name: '' };
  // Nobody looks at a page for less than a second. A visit that goes on becomes a person's with its next event.
  if (r.durationMs < 1000) return { kind: 'robot', name: '' };
  // A clock that does not fit the place, on a visit that ends at once: a robot behind somebody's connection.
  const own = offsetMinutes(String(r.client?.tz || ''), at);
  const there = offsetMinutes(String(r.edge?.edgeTz || ''), at);
  if (own !== null && there !== null && own !== there && r.durationMs < 5000) return { kind: 'robot', name: '' };
  return { kind: 'person', name: /\bClaude\/\d/.test(ua) ? 'Claude' : '' };
}

const chipName = (gpu: string): string => {
  const inner = /ANGLE \([^,]+, (?:ANGLE Metal Renderer: )?([^,(]+)/.exec(gpu)?.[1] || (/^(?:none|ANGLE)/.test(gpu) ? '' : gpu);
  return inner.replace(/\s+(?:Direct3D|OpenGL|D3D).*$/, '').trim().slice(0, 60);
};

export function describeVisitor(id: string, r: VisitorRecord, rules: OwnRules, at: number): Visitor {
  const own = isOwnVisit(r, rules);
  const who = kindOfVisit(r, at);
  const isBrowser = r.actorClass !== 'agent';
  const c = r.client || {};
  const ua = uaOf(r);
  return {
    id,
    ...(own ? { own: 1 as const } : {}),
    kind: who.kind,
    name: own && !isBrowser ? (/PowerShell/.test(ua) ? 'PowerShell' : /^(?!Mozilla\b)[\w.-]+/.exec(ua)?.[0] || who.name) : who.name,
    ...(isBrowser
      ? {
          browser: r.browser.replace(/^(\D*\d+).*$/, '$1'),
          os: r.os.replace(/^(\D*\d*).*$/, '$1').trim(),
          gpu: chipName(r.gpu),
          ...(Number(c.vw) > 0 ? { size: `${Math.round(Number(c.vw))} × ${Math.round(Number(c.vh))}` } : {}),
        }
      : {}),
    ...(r.edge?.colo ? { colo: String(r.edge.colo) } : {}),
    ...(!own && r.edge?.asn ? { net: Number(r.edge.asn) } : {}),
  };
}

/** One stored event in the short view: number, time, place in the list of visitors, kind, then what it says. */
export type VisitEvent = [seq: number, ts: number, visitor: number, kind: string, path?: string | null, cls?: number, fcp?: number];

export type StoredVisitEvent = { seq: number; ts: number; kind: string; summary: string; path: string | null; cls: number | null; fcp: number | null };

export function visitEvent(r: StoredVisitEvent, visitor: number): VisitEvent {
  if (r.kind === 'agent_req') return [r.seq, r.ts, visitor, r.kind, r.path || '/'];
  // A value of 0 ms was never measured: the tab was in the background and had drawn nothing yet.
  if (r.kind === 'vitals' || r.kind === 'leave') {
    const said = (name: string) => new RegExp(`\\b${name}=([\\d.]+)`).exec(r.summary)?.[1];
    return [r.seq, r.ts, visitor, r.kind, null, Number(r.cls ?? said('cls')) || 0, Math.round(Number(r.fcp ?? said('fcp')) || 0)];
  }
  return [r.seq, r.ts, visitor, r.kind];
}

export interface VisitFactsSummary {
  /** For each named robot (`kind:name`): its first visit, and on how many days (UTC) it came. */
  known: Record<string, [firstTs: number, days: number]>;
  /** Who outside our own programs has read the list of tools, and who has used one. */
  tools: { listed: string[]; listedUnnamed: number; listedAt: number; used: string[]; usedUnnamed: number };
}

interface VisitFact {
  key: string;
  name: string;
  first: number;
  last: number;
  listed: boolean;
  used: boolean;
}

/** What the whole history says about robots and tools. It is built once and then only reads the sessions that changed. */
export class VisitFacts {
  private bySid = new Map<string, VisitFact>();
  upTo = 0;

  note(sid: string, r: VisitorRecord, v: Visitor, firstSeen: number, lastSeen: number): void {
    this.upTo = Math.max(this.upTo, lastSeen);
    if (v.own) return;
    const paths = r.client?.endpoints || [];
    const listed = paths.includes('/mcp/method:tools_list');
    const used = paths.some((p) => p.startsWith('/mcp/tool:'));
    const isNamed = v.kind === 'asked' || v.kind === 'search' || v.kind === 'directory' || v.kind === 'training';
    if (!isNamed && !listed && !used) return;
    this.bySid.set(sid, { key: isNamed ? `${v.kind}:${v.name}` : '', name: isNamed ? v.name : '', first: firstSeen, last: lastSeen, listed, used });
  }

  summary(): VisitFactsSummary {
    const known: VisitFactsSummary['known'] = {};
    const days = new Map<string, Set<number>>();
    const listed = new Set<string>();
    const used = new Set<string>();
    let listedUnnamed = 0;
    let listedAt = 0;
    let usedUnnamed = 0;
    for (const f of this.bySid.values()) {
      if (f.key) {
        const seen = days.get(f.key) || new Set<number>();
        seen.add(Math.floor(f.first / 86_400_000)).add(Math.floor(f.last / 86_400_000));
        days.set(f.key, seen);
        known[f.key] = [Math.min(known[f.key]?.[0] ?? f.first, f.first), seen.size];
      }
      if (f.listed) listedAt = Math.max(listedAt, f.last);
      if (f.listed && f.name) listed.add(f.name);
      else if (f.listed) listedUnnamed += 1;
      if (f.used && f.name) used.add(f.name);
      else if (f.used) usedUnnamed += 1;
    }
    return { known, tools: { listed: [...listed], listedUnnamed, listedAt, used: [...used], usedUnnamed } };
  }
}
