/**
 * PhysProof Live — Pure Single-URL Bare-Metal Cloudflare Worker (with Edge Rust Wasm)
 *
 * Entire application lives directly on `https://physproof.thisness.us/`:
 * - GET / (browser)           -> HTML shell with live R2 metadata + latest Colab build + inlined Rust Wasm (1 RTT!)
 *                                + 103 Early Hints Link preload for `/physproof.bin` + full Accept-CH Client Hints
 * - GET /?log=...             -> Pure single-URL forever append-only log & archive API (JSON cursor pages or full NDJSON streams):
 *                                `log=live&room=main|lean-os`, `log=telemetry`, `log=sessions`, `log=builds`, `log=archive`
 * - GET / (Upgrade: websocket)-> Multiplexed root WebSocket (`wss://physproof.thisness.us/?ch=live&room=main|lean-os` or `?ch=telemetry`)
 * - POST / (X-GitHub-Event)   -> Constant-time HMAC-SHA256 verified GitHub push sync -> repository_dispatch
 * - POST / (X-PhysProof-Op)   -> Constant-time Bearer-authenticated ingest (`ingest`), day-1 backfill (`telemetry-backfill`),
 *                                and immutable R2 archive seal (`archive-flush`) -> LiveTraceRoom + TelemetryHub + R2
 * - POST / (default JSON)     -> Passive browser/viewport/GPU telemetry -> Workers Analytics Engine + TelemetryHub DO (append-only forever) + R2 archive
 * - PUT /                     -> Constant-time Bearer-authenticated R2 publisher (`X-PhysProof-File`) validated in bare-metal `edge.wasm`
 * - GET /physproof.bin        -> R2 live PPL2 packed binary (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`)
 * - GET /graph.bin            -> R2 live PPLG GPU-aligned dependency DAG binary
 * - GET /tags.json            -> R2 permanent PP-XXXX tags, HeadlineScopeLedger grades, formalization.yaml & references.bib
 * - GET /env-manifest.json    -> R2 Tier-2 compiler-generated #formalization_env_json v1/v2 snapshot (optional)
 * - GET /chronicle.json       -> R2 lazy Epistemic Chronicle (milestones, 4x5 E×B matrix, audit catches, L6->L0 threads)
 * - GET /history.json         -> R2 lazy auto-appended longitudinal epistemic history curves
 * - GET /dossier-<area>.json  -> R2 lazy per-area Layer-2 + Layer-3 module dossier shard (zero cold-boot bytes)
 * - GET /proofs.json          -> R2 manifest of lean4export v3.1.0 proof closures for nanoda_lib kernel.wasm
 * - GET /proof-<k>.ndjson.gz  -> R2 gzipped lean4export v3.1.0 proof closure blob
 * - GET /lean-os.json         -> R2 verified lean-os RV64GC ROMs & superoptimization trace manifest
 * - GET /soc.json             -> R2 verified PhysProof-SoC RTL manifest, ECP5 PPA, mutants & ledger
 * - GET /soc.wasm             -> R2/asset cycle-accurate #![no_std] PhysProof-SoC RTL Wasm twin
 * - GET /soc-die.bin          -> R2 SKY130 LibreLane PPLS die geometry (404 until real GDS/DEF exists)
 */

import {
  CONTENT_SIGNAL_HEADER,
  DISCOVERY_LINKS,
  READONLY_CORS_HEADERS,
  buildLiveStatusSnapshot,
  buildTelemetrySummarySnapshot,
  handleDiscoveryRoute,
  handleLlmsFullText,
  handleMcpRequest,
  handleRootAgentNegotiation,
  negotiateRootFormat,
} from './agent_interop';
import { isScannerProbePath } from './actor_classify';
import {
  crc32HexWasm,
  validatePpl2Wasm,
  validatePplgWasm,
  validatePplsWasm,
  validateWasmMagicWasm,
} from './edge_wasm';
import {
  LiveTraceRoom,
  type ArchiveManifest,
  type IngestBatch,
} from './live_trace_room';
import {
  classifyTelemetryActor,
  TelemetryHub,
  type ClientTelemetryPayload,
  type EdgeContext,
  type HistoricalTelemetryBackfillRow,
} from './telemetry_hub';

export { LiveTraceRoom, TelemetryHub };

const ASSET_REV = '0.15.7';
const ROOT_CACHE_PATH = '/__edge_root_v32';
const ROOT_MD_CACHE_PATH = '/__edge_root_md_v32';
const ROOT_JSON_CACHE_PATH = '/__edge_root_json_v32';

const DO_TIMEOUT = Symbol('do_timeout');
const MAX_R2_CHUNKS_PER_REQ = 450;

const EARLY_HINTS_LINK = [
  `</app.css?v=${ASSET_REV}>; rel=preload; as=style`,
  `</app.js?v=${ASSET_REV}>; rel=preload; as=script; crossorigin=anonymous`,
  '</physproof.bin>; rel=preload; as=fetch; crossorigin=anonymous',
  ...DISCOVERY_LINKS,
].join(', ');

const STATIC_EXT_RE =
  /\.(?:woff2?|ttf|otf|wasm|js|mjs|css|json|bin|svg|ico|png|jpe?g|webp|map|gz|ndjson|txt|xml)$/i;

function withTimeout<T, F = T>(promise: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  return new Promise<T | F>((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    promise
      .then((v) => {
        clearTimeout(t);
        resolve(v);
      })
      .catch(() => {
        clearTimeout(t);
        resolve(fallback);
      });
  });
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtComma(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function fmtCompact(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
}

function getEdgeCache(): Cache | null {
  try {
    return (caches as unknown as { default?: Cache }).default ?? null;
  } catch (_) {
    return null;
  }
}

async function withEdgeCache(
  cacheUrl: string,
  request: Request,
  ctx: ExecutionContext,
  producer: () => Promise<Response>,
  bypass = false
): Promise<Response> {
  const cache = !bypass && (request.method === 'GET' || request.method === 'HEAD') ? getEdgeCache() : null;
  const revSep = cacheUrl.includes('?') ? '&' : '?';
  const cacheKey = new Request(`${cacheUrl}${revSep}_rev=${ASSET_REV}`, { method: 'GET' });
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const h = new Headers(hit.headers);
        h.set('X-Edge-Cache', 'HIT');
        return new Response(request.method === 'HEAD' ? null : hit.body, {
          status: hit.status,
          headers: h,
        });
      }
    } catch (_) {}
  }

  const res = await producer();
  if (cache && res.status === 200) {
    const h = new Headers(res.headers);
    h.set('X-Edge-Cache', 'MISS');
    if (request.method === 'HEAD') {
      const toStore = new Response(res.body, { status: 200, headers: h });
      ctx.waitUntil(cache.put(cacheKey, toStore).catch(() => {}));
      return new Response(null, { status: 200, headers: h });
    }
    const toStore = new Response(res.clone().body, { status: 200, headers: h });
    ctx.waitUntil(cache.put(cacheKey, toStore).catch(() => {}));
    return new Response(res.body, {
      status: 200,
      headers: h,
    });
  }
  return res;
}

async function purgeEdgeCache(origin: string, paths: string[]): Promise<void> {
  const cache = getEdgeCache();
  if (!cache) return;
  await Promise.all(
    paths.flatMap((p) => [
      cache.delete(new Request(`${origin}${p}`, { method: 'GET' })).catch(() => false),
      cache.delete(new Request(`${origin}${p}${p.includes('?') ? '&' : '?'}_rev=${ASSET_REV}`, { method: 'GET' })).catch(() => false),
    ])
  );
}

const ACCEPT_CH = [
  'Sec-CH-UA',
  'Sec-CH-UA-Mobile',
  'Sec-CH-UA-Platform',
  'Sec-CH-UA-Platform-Version',
  'Sec-CH-UA-Arch',
  'Sec-CH-UA-Bitness',
  'Sec-CH-UA-Model',
  'Sec-CH-UA-Full-Version-List',
  'Sec-CH-Viewport-Width',
  'Sec-CH-Viewport-Height',
  'Sec-CH-DPR',
  'Device-Memory',
  'ECT',
  'RTT',
  'Downlink',
  'Save-Data',
  'Sec-CH-Prefers-Color-Scheme',
  'Sec-CH-Prefers-Reduced-Motion',
].join(', ');

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'SAMEORIGIN',
};

function jsonResponse(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

const READONLY_AGENT_HEADERS: Record<string, string> = {
  'Content-Signal': CONTENT_SIGNAL_HEADER,
  ...READONLY_CORS_HEADERS,
};

function readonlyJsonResponse(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return jsonResponse(data, status, { ...READONLY_AGENT_HEADERS, ...extra });
}

function withReadonlyAgentHeaders(res: Response, extra: Record<string, string> = {}): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  for (const [k, v] of Object.entries(READONLY_AGENT_HEADERS)) headers.set(k, v);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

function bytesToBase64(bytes: Uint8Array): string {
  const CHUNK = 8192;
  if (bytes.length <= CHUNK) {
    return btoa(String.fromCharCode.apply(null, bytes as unknown as number[]));
  }
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    parts.push(String.fromCharCode.apply(null, slice as unknown as number[]));
  }
  return btoa(parts.join(''));
}

function escapeJsonForScript(raw: string): string {
  return raw.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function sanitizeRoom(raw: string | null): string {
  return (raw || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'main';
}

function parseOptionalInt(raw: string | null): number | undefined {
  if (raw === null || raw === '') return undefined;
  const v = parseInt(raw, 10);
  return Number.isFinite(v) ? v : undefined;
}

function extractEdgeContext(
  request: Request,
  accessMode: EdgeContext['accessMode'] = 'browser-js'
): EdgeContext {
  const cf = (request.cf || {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const h = (name: string) => (request.headers.get(name) || '').slice(0, 256);
  const sigAgent = h('Signature-Agent').slice(0, 128);
  const hasWebBotAuth = Boolean(
    sigAgent || (request.headers.get('Signature-Input') && request.headers.get('Signature'))
  );
  const mcpHeader = h('MCP-Protocol-Version').slice(0, 48);
  const mcpProtocol =
    mcpHeader ||
    (request.headers.has('Mcp-Session-Id') || accessMode === 'mcp' ? 'streamable-http' : '');

  return {
    colo: str(cf.colo) || 'DEV',
    country: str(cf.country) || 'XX',
    region: str(cf.region),
    regionCode: str(cf.regionCode),
    city: str(cf.city),
    continent: str(cf.continent),
    postalCode: str(cf.postalCode),
    edgeTz: str(cf.timezone),
    asn: num(cf.asn),
    asOrg: str(cf.asOrganization),
    httpProtocol: str(cf.httpProtocol) || 'HTTP/1.1',
    tlsVersion: str(cf.tlsVersion),
    tlsCipher: str(cf.tlsCipher),
    clientTcpRtt: num(cf.clientTcpRtt),
    acceptEncoding: str(cf.clientAcceptEncoding) || h('Accept-Encoding'),
    chUa: h('Sec-CH-UA'),
    chPlatform: h('Sec-CH-UA-Platform').replace(/^"|"$/g, ''),
    chPlatformVersion: h('Sec-CH-UA-Platform-Version').replace(/^"|"$/g, ''),
    chArch: h('Sec-CH-UA-Arch').replace(/^"|"$/g, ''),
    chBitness: h('Sec-CH-UA-Bitness').replace(/^"|"$/g, ''),
    chModel: h('Sec-CH-UA-Model').replace(/^"|"$/g, ''),
    chMobile: h('Sec-CH-UA-Mobile'),
    chDpr: h('Sec-CH-DPR'),
    chViewportWidth: h('Sec-CH-Viewport-Width'),
    rawUa: h('User-Agent').slice(0, 240),
    accept: h('Accept').slice(0, 200),
    signatureAgent: sigAgent,
    hasWebBotAuth,
    mcpProtocol,
    secFetchMode: h('Sec-Fetch-Mode').slice(0, 32),
    secFetchSite: h('Sec-Fetch-Site').slice(0, 32),
    verifiedBotCategory: str(cf.verifiedBotCategory).slice(0, 64),
    accessMode,
  };
}

const EDGE_UI_ASSET_RE =
  /\.(?:js|mjs|css|wasm|woff2?|ttf|otf|svg|ico|png|jpe?g|webp|map)$|^\/(?:favicon\.ico|fonts\/)/i;
const ALLOWED_EDGE_AGENT_EXACT = new Set<string>([
  '/',
  '/index.html',
  '/mcp',
  '/mcp/',
  '/llms.txt',
  '/llms-full.txt',
  '/openapi.json',
  '/robots.txt',
  '/sitemap.xml',
  '/meta.json',
  '/soc.json',
  '/lean-os.json',
  '/proofs.json',
  '/tags.json',
  '/env-manifest.json',
  '/chronicle.json',
  '/history.json',
  '/control-cert.json',
  '/lab.json',
  '/physproof.bin',
  '/graph.bin',
  '/soc-die.bin',
]);
const EDGE_AGENT_DEDUPE_MS = 10_000;
const EDGE_AGENT_BURST_WINDOW_MS = 30_000;
const EDGE_AGENT_BURST_MAX = 8;
const edgeAgentRecent = new Map<string, number>();
const edgeAgentBurst = new Map<string, { winStart: number; count: number }>();

function isAllowedEdgeAgentPath(pathname: string): boolean {
  if (ALLOWED_EDGE_AGENT_EXACT.has(pathname)) return true;
  if (pathname.startsWith('/.well-known/') || pathname.startsWith('/mcp/')) return true;
  if (/^\/dossier-[a-zA-Z0-9_-]{1,64}\.json$/.test(pathname)) return true;
  if (/^\/proof-[a-zA-Z0-9_-]{1,64}\.ndjson\.gz$/.test(pathname)) return true;
  return false;
}

function buildSafeTelemetryTarget(url: URL): string {
  const { pathname, searchParams } = url;
  if (pathname === '/' && searchParams.has('log')) {
    const parts = [`log=${(searchParams.get('log') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24)}`];
    const room = searchParams.get('room');
    if (room) parts.push(`room=${sanitizeRoom(room)}`);
    const fmt = searchParams.get('format');
    if (fmt) parts.push(`format=${fmt.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16)}`);
    return `/?${parts.join('&')}`;
  }
  if (pathname === '/' && searchParams.has('format')) {
    const fmt = (searchParams.get('format') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 16);
    if (fmt) return `/?format=${fmt}`;
  }
  return pathname.slice(0, 128) || '/';
}

function maybeRecordEdgeAgent(
  request: Request,
  url: URL,
  env: Env,
  ctx: ExecutionContext,
  mcpAction = ''
): void {
  const method = request.method;
  const hasMcpHeader =
    request.headers.has('MCP-Protocol-Version') || request.headers.has('Mcp-Session-Id');
  const isMcpRoute =
    url.pathname === '/mcp' ||
    url.pathname.startsWith('/mcp/') ||
    (url.hostname === 'mcp.physproof.thisness.us' &&
      (url.pathname === '/' || url.pathname === '') &&
      (method === 'POST' || hasMcpHeader));
  const isMcpPath = isMcpRoute || hasMcpHeader;
  if (method !== 'GET' && method !== 'HEAD' && !(method === 'POST' && isMcpPath)) return;
  if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') return;
  if (EDGE_UI_ASSET_RE.test(url.pathname)) return;
  if (isScannerProbePath(url.pathname) || !isAllowedEdgeAgentPath(url.pathname)) return;

  const accessMode: EdgeContext['accessMode'] = isMcpPath ? 'mcp' : 'edge-http';
  const edge = extractEdgeContext(request, accessMode);
  const firstMcpToken = (mcpAction || '').split(',')[0].trim();
  const safeMcpToken = /^(?:tool|res|method):[a-zA-Z0-9_/:.-]{1,64}$/.test(firstMcpToken)
    ? firstMcpToken
    : '';
  const targetPath = isMcpPath && safeMcpToken ? `/mcp/${safeMcpToken}` : buildSafeTelemetryTarget(url);

  // Never log same-origin browser subresource fetches unless explicit agent protocol headers are sent
  const hasExplicitAgentHeader = Boolean(
    edge.signatureAgent ||
      edge.hasWebBotAuth ||
      edge.mcpProtocol ||
      /\btext\/markdown\b/i.test(edge.accept || '')
  );
  if (edge.secFetchSite === 'same-origin' && !hasExplicitAgentHeader) return;

  const actor = classifyTelemetryActor({
    as_org: edge.asOrg,
    ua: edge.rawUa,
    accept: edge.accept,
    signature_agent: edge.signatureAgent,
    has_web_bot_auth: edge.hasWebBotAuth,
    mcp_protocol: edge.mcpProtocol,
    verified_bot_category: edge.verifiedBotCategory,
    path: targetPath,
    access_mode: accessMode,
  });
  if (actor.actor_class !== 'agent') return;

  // Group multi-endpoint agent runs per hour without storing any IP or PII
  const now = Date.now();
  const hourBucket = Math.floor(now / 3_600_000);
  const sidSeed = `${actor.agent_name || edge.rawUa || 'agent'}|${actor.agent_kind}|${edge.colo}|${edge.asn}|${hourBucket}`;
  const sid = `ag_${crc32HexWasm(sidSeed)}`;
  const dedupeKey = `${sid}|${method}|${targetPath}`;
  const lastSeenAt = edgeAgentRecent.get(dedupeKey) || 0;
  if (now - lastSeenAt < EDGE_AGENT_DEDUPE_MS) return;

  // Per-session burst guard (max 8 edge events per sid per 30 s window) prevents DO SQLite hammering
  const burst = edgeAgentBurst.get(sid);
  if (burst && now - burst.winStart < EDGE_AGENT_BURST_WINDOW_MS) {
    if (burst.count >= EDGE_AGENT_BURST_MAX) return;
    burst.count += 1;
  } else {
    if (edgeAgentBurst.size >= 256) {
      const oldestSid = edgeAgentBurst.keys().next().value;
      if (oldestSid) edgeAgentBurst.delete(oldestSid);
    }
    edgeAgentBurst.set(sid, { winStart: now, count: 1 });
  }

  if (edgeAgentRecent.size >= 256) {
    const oldestKey = edgeAgentRecent.keys().next().value;
    if (oldestKey) edgeAgentRecent.delete(oldestKey);
  }
  edgeAgentRecent.set(dedupeKey, now);

  const payload: ClientTelemetryPayload = {
    sid,
    kind: 'agent_req',
    path: targetPath,
    ts: now,
    httpMethod: method,
    browser: actor.agent_name || 'AI Agent',
    os: actor.agent_vendor || edge.asOrg || 'Agent',
    formFactor: isMcpPath ? 'mcp' : 'agent-http',
    ua: edge.rawUa,
    endpoints: [targetPath],
  };

  try {
    env.ANALYTICS.writeDataPoint({
      indexes: [sid],
      blobs: [
        'agent_req',
        sid,
        actor.agent_name || 'AI Agent',
        actor.agent_vendor || '',
        actor.agent_kind || 'ai-agent',
        isMcpPath ? 'mcp' : 'agent-http',
        actor.agent_verified ? 'verified' : 'unverified',
        actor.agent_signals.slice(0, 3).join(',').slice(0, 96),
        (edge.accept || '').slice(0, 96),
        '',
        edge.colo,
        edge.country,
        edge.region,
        edge.city,
        edge.asOrg,
        edge.httpProtocol,
        edge.tlsVersion,
        method,
        targetPath,
        edge.edgeTz,
      ],
      doubles: [0, 0, 0, 0, 0, 0, 0, 0, edge.clientTcpRtt || 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    });
  } catch (err) {
    console.error(JSON.stringify({ event: 'analytics_engine_agent_err', error: String(err) }));
  }

  const hub = env.TELEMETRY_HUB.getByName('global');
  ctx.waitUntil(
    hub
      .record(payload, edge)
      .then((res) => {
        if (res.should_archive) {
          return hub.syncArchiveToR2(false);
        }
      })
      .catch((err) => {
        console.error(JSON.stringify({ event: 'telemetry_hub_agent_err', error: String(err) }));
      })
  );
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const [sigA, sigB] = await Promise.all([
    crypto.subtle.sign('HMAC', key, enc.encode(a)),
    crypto.subtle.sign('HMAC', key, enc.encode(b)),
  ]);
  const ba = new Uint8Array(sigA);
  const bb = new Uint8Array(sigB);
  let diff = 0;
  for (let i = 0; i < ba.length; i++) diff |= ba[i] ^ bb[i];
  return diff === 0 && a.length === b.length;
}

async function isAuthorizedSyncBypass(request: Request, env: Env): Promise<boolean> {
  const expected = (env as unknown as Record<string, string | undefined>).SYNC_TOKEN;
  if (!expected) return true;
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;
  return constantTimeEqual(token, expected);
}

async function requireIngestBearer(request: Request, env: Env): Promise<Response | null> {
  const expected = (env as unknown as Record<string, string | undefined>).LIVE_INGEST_TOKEN;
  if (!expected) return jsonResponse({ error: 'live_ingest_token_not_configured' }, 503);
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !(await constantTimeEqual(token, expected))) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }
  return null;
}

async function verifyGitHubSignature(
  secret: string,
  payload: ArrayBuffer,
  headerSig: string | null
): Promise<boolean> {
  if (!headerSig || !headerSig.startsWith('sha256=')) return false;
  const hex = headerSig.slice(7);
  if (hex.length !== 64 || !/^[0-9a-f]+$/i.test(hex)) return false;
  const sigBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    sigBytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify']
  );
  return crypto.subtle.verify('HMAC', key, sigBytes, payload);
}

async function readLiveMeta(request: Request, env: Env): Promise<{ meta: unknown; source: string }> {
  try {
    const obj = await env.CORPUS_R2.get('head/meta.json');
    if (obj) {
      return { meta: await obj.json(), source: 'r2' };
    }
  } catch (err) {
    console.error(JSON.stringify({ event: 'r2_meta_fallback', error: String(err) }));
  }
  const res = await env.ASSETS.fetch(new Request(new URL('/data/meta.json', request.url)));
  return { meta: await res.json(), source: 'assets' };
}

async function readLatestBuildHeaderR2(env: Env, key = 'builds/latest.json'): Promise<unknown> {
  try {
    let obj =
      key === 'builds/latest.json' ? await env.CORPUS_R2.get('builds/header-latest.json') : null;
    if (!obj) {
      obj = await env.CORPUS_R2.get(key);
    }
    if (obj) {
      const full = (await obj.json()) as Record<string, unknown>;
      const now = Date.now();
      const rawRuns = Array.isArray(full.recent_runs)
        ? (full.recent_runs as Array<{ status?: string; updated_at?: number }>)
        : [];
      const activeRuns = rawRuns
        .filter(
          (r) =>
            r &&
            r.status === 'running' &&
            typeof r.updated_at === 'number' &&
            now - r.updated_at < 5 * 60 * 1000
        )
        .slice(0, 5);
      const totalRuns =
        typeof full.total_runs === 'number' && Number.isFinite(full.total_runs)
          ? full.total_runs
          : rawRuns.length || 1;
      // Strip large 300+ sample arrays & historical recent_runs from 1-RTT HTML payload (<2 KB forever)
      return {
        run_id: full.run_id,
        status: full.status,
        target: full.target,
        started_at: full.started_at,
        updated_at: full.updated_at,
        finished_at: full.finished_at,
        host: full.host,
        summary: full.summary,
        sample_count:
          typeof full.sample_count === 'number'
            ? full.sample_count
            : Array.isArray(full.samples)
              ? full.samples.length
              : 0,
        module_count:
          typeof full.module_count === 'number'
            ? full.module_count
            : Array.isArray(full.modules)
              ? full.modules.length
              : 0,
        total_runs: totalRuns,
        recent_runs: activeRuns,
      };
    }
  } catch (_) {}
  return null;
}

interface MetaSsrShape {
  head_sha?: string;
  toolchain?: string;
  mathlib_rev?: string;
  stats?: {
    project_modules?: number;
    total_modules?: number;
    pure_pct?: number;
    trans_pure_pct?: number;
    trans_pure_modules?: number;
    tainted_modules?: number;
    total_sorrys?: number;
    total_custom_axioms?: number;
    guarded_modules?: number;
    native_decide_modules?: number;
    pillar_modules?: number;
    scoped_modules?: number;
    scope_headlines?: number;
    perm_gap_modules?: number;
    bib_entries?: number;
    areas?: number;
    max_depth?: number;
    max_blast?: number;
    total_loc?: number;
    total_decls?: number;
    total_theorems?: number;
    vendored_modules?: number;
  };
}

const SSR_HEAD_SHA_TOKEN =
  'id="head-sha" class="pill pill-muted pill-link hide-watch" type="button" title="HEAD commit — open latest Milestone Card in #journal">…<';

const SSR_TOKEN_RE =
  /href="\/app\.css"|href="\/app\.js"|src="\/app\.js"|id="(?:head-sha" class="pill pill-muted pill-link hide-watch" type="button" title="HEAD commit — open latest Milestone Card in #journal">…|toolchain" class="pill pill-muted hide-md">lean4|mathlib-pin" class="pill pill-muted hide-md">mathlib|edge-pill" class="pill pill-muted hide-md">edge|stat-modules">—|stat-pure">—|stat-pure-sub">local \/ transitive ⊤|stat-sorry">—|stat-sorry-sub">open proof debt|stat-axioms">—|stat-axioms-sub">kernel-guarded · !ND|stat-loc">—|stat-decls">—|stat-vendored">—|stat-pillars">—|stat-pillars-sub">max depth · honest scope)<|<!--PPL_BOOT-->/g;

function ssrInjectHeaderMetrics(
  html: string,
  metaRaw: unknown,
  colo: string,
  proto: string,
  bootScriptTag?: string
): string {
  const m = (metaRaw || {}) as MetaSsrShape;
  const s = m.stats || {};
  const sha = m.head_sha ? escapeHtml(m.head_sha.slice(0, 10)) : '…';
  const tc = m.toolchain ? escapeHtml(m.toolchain.replace('leanprover/lean4:', 'lean ')) : 'lean4';
  const ml = m.mathlib_rev ? escapeHtml(`mathlib ${m.mathlib_rev.slice(0, 7)}`) : 'mathlib';
  const edgeLbl = escapeHtml(`${colo} · ${proto}`);
  const mods = fmtComma(s.project_modules ?? s.total_modules ?? 0);
  const pureStr =
    typeof s.trans_pure_pct === 'number'
      ? `${(s.pure_pct ?? 0).toFixed(1)}% / ${s.trans_pure_pct.toFixed(1)}%⊤`
      : `${(s.pure_pct ?? 0).toFixed(1)}%`;
  const sorryStr = fmtComma(s.total_sorrys ?? 0);
  const axStr = fmtComma(s.total_custom_axioms ?? 0);
  const locStr = fmtComma(s.total_loc ?? 0);
  const declsStr =
    typeof s.total_theorems === 'number' && s.total_theorems > 0
      ? `${fmtCompact(s.total_theorems)}t / ${fmtCompact(s.total_decls ?? 0)}`
      : fmtComma(s.total_decls ?? 0);
  const vendStr = fmtComma(s.vendored_modules ?? 0);
  const pilStr =
    typeof s.pillar_modules === 'number'
      ? `${fmtComma(s.pillar_modules)} PP · L${s.max_depth ?? '—'}`
      : `L${s.max_depth ?? '—'}`;
  const pureSub =
    typeof s.trans_pure_modules === 'number'
      ? `${fmtComma(s.trans_pure_modules)}/${mods} trans. pure`
      : 'local / transitive ⊤';
  const sorrySub =
    typeof s.tainted_modules === 'number'
      ? `${fmtComma(s.tainted_modules)} tainted · max ↓${fmtComma(s.max_blast ?? 0)}`
      : 'open proof debt';
  const axSub =
    typeof s.guarded_modules === 'number'
      ? `${fmtComma(s.guarded_modules)} guarded · ${s.native_decide_modules ?? 0} !ND`
      : 'kernel-guarded · !ND';
  const pilSub =
    typeof s.scope_headlines === 'number' && s.scope_headlines > 0
      ? `${fmtComma(s.scope_headlines)} scoped · ${s.areas ?? 20} areas`
      : typeof s.scoped_modules === 'number'
        ? `${fmtComma(s.scoped_modules)} scoped · ${s.areas ?? 20} areas`
        : 'max depth · honest scope';

  const replacements: Record<string, string> = {
    'href="/app.css"': `href="/app.css?v=${ASSET_REV}"`,
    'href="/app.js"': `href="/app.js?v=${ASSET_REV}"`,
    'src="/app.js"': `src="/app.js?v=${ASSET_REV}"`,
    [SSR_HEAD_SHA_TOKEN]: `id="head-sha" class="pill pill-muted pill-link hide-watch" type="button" title="HEAD commit — open latest Milestone Card in #journal">${sha}<`,
    'id="toolchain" class="pill pill-muted hide-md">lean4<': `id="toolchain" class="pill pill-muted hide-md">${tc}<`,
    'id="mathlib-pin" class="pill pill-muted hide-md">mathlib<': `id="mathlib-pin" class="pill pill-muted hide-md">${ml}<`,
    'id="edge-pill" class="pill pill-muted hide-md">edge<': `id="edge-pill" class="pill pill-muted hide-md">${edgeLbl}<`,
    'id="stat-modules">—<': `id="stat-modules">${mods}<`,
    'id="stat-pure">—<': `id="stat-pure">${pureStr}<`,
    'id="stat-pure-sub">local / transitive ⊤<': `id="stat-pure-sub">${pureSub}<`,
    'id="stat-sorry">—<': `id="stat-sorry">${sorryStr}<`,
    'id="stat-sorry-sub">open proof debt<': `id="stat-sorry-sub">${sorrySub}<`,
    'id="stat-axioms">—<': `id="stat-axioms">${axStr}<`,
    'id="stat-axioms-sub">kernel-guarded · !ND<': `id="stat-axioms-sub">${axSub}<`,
    'id="stat-loc">—<': `id="stat-loc">${locStr}<`,
    'id="stat-decls">—<': `id="stat-decls">${declsStr}<`,
    'id="stat-vendored">—<': `id="stat-vendored">${vendStr}<`,
    'id="stat-pillars">—<': `id="stat-pillars">${pilStr}<`,
    'id="stat-pillars-sub">max depth · honest scope<': `id="stat-pillars-sub">${pilSub}<`,
  };
  if (bootScriptTag !== undefined) {
    replacements['<!--PPL_BOOT-->'] = bootScriptTag;
  }

  return html.replace(SSR_TOKEN_RE, (match) => replacements[match] ?? match);
}

async function handleRootHtml(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  const cacheUrl = `${url.origin}${ROOT_CACHE_PATH}`;

  return withEdgeCache(
    cacheUrl,
    request,
    ctx,
    async () => {
      const liveStub = env.LIVE_TRACE.getByName('main');
      const leanOsStub = env.LIVE_TRACE.getByName('lean-os');
      const socStub = env.LIVE_TRACE.getByName('soc');
      const [htmlRes, wasmRes, metaPack, liveState, liveBuild, leanOsState, leanOsBuild, socState] =
        await Promise.all([
          env.ASSETS.fetch(new Request(new URL('/index.html', request.url))),
          env.ASSETS.fetch(new Request(new URL('/physproof.wasm', request.url))),
          readLiveMeta(request, env),
          withTimeout(liveStub.getStatus(), 350, null),
          withTimeout(liveStub.getBuildHeader(), 350, DO_TIMEOUT),
          withTimeout(leanOsStub.getStatus(), 350, null),
          withTimeout(leanOsStub.getBuildHeader(), 350, DO_TIMEOUT),
          withTimeout(socStub.getStatus(), 350, null),
        ]);
      // Only fall back to R2 on actual DO timeout (never on authoritative null -> zero R2 NoSuchKey errors!)
      const buildSnap =
        liveBuild === DO_TIMEOUT
          ? await readLatestBuildHeaderR2(env, 'builds/latest.json')
          : liveBuild;
      const buildLeanOsSnap = leanOsBuild === DO_TIMEOUT ? null : leanOsBuild;

      const [htmlText, wasmBuf] = await Promise.all([htmlRes.text(), wasmRes.arrayBuffer()]);
      const wasmB64 = bytesToBase64(new Uint8Array(wasmBuf));
      const cf = (request.cf as Record<string, unknown> | undefined) || {};
      const colo = typeof cf.colo === 'string' && cf.colo ? cf.colo : 'DEV';
      const httpProtocol =
        typeof cf.httpProtocol === 'string' && cf.httpProtocol ? cf.httpProtocol : 'HTTP/3';

      const bootPayload = escapeJsonForScript(
        JSON.stringify({
          meta: metaPack.meta,
          metaSource: metaPack.source,
          wasmB64,
          wasmBytes: wasmBuf.byteLength,
          live: liveState,
          liveLeanOs: leanOsState,
          liveSoc: socState,
          build: buildSnap,
          buildLeanOs: buildLeanOsSnap,
          edge: { colo, httpProtocol },
        })
      );

      // Single-pass Zero-CLS SSR: inject real header/HUD values + boot JSON before byte 1 reaches the browser!
      const injected = ssrInjectHeaderMetrics(
        htmlText,
        metaPack.meta,
        colo,
        httpProtocol,
        `<script id="ppl-boot" type="application/json">${bootPayload}</script>`
      );

      const headers = new Headers(htmlRes.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set('Cache-Control', 'public, max-age=15, s-maxage=120, stale-while-revalidate=600');
      headers.set('Accept-CH', ACCEPT_CH);
      headers.set('Vary', 'Accept, Accept-Encoding');
      headers.set('Link', EARLY_HINTS_LINK);
      headers.set('X-Corpus-Source', metaPack.source);
      for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
      for (const [k, v] of Object.entries(READONLY_AGENT_HEADERS)) headers.set(k, v);

      return new Response(injected, { status: 200, headers });
    },
    bypass
  );
}

/**
 * Pure single-URL forever append-only log & archive query router (`GET /?log=...`).
 * Zero truncation: supports cursor pagination AND full-history streaming NDJSON export from event #1.
 */
async function handleLogQuery(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const logType = url.searchParams.get('log') || '';
  const format = url.searchParams.get('format') || 'json';
  const beforeSeq = parseOptionalInt(url.searchParams.get('before_seq'));
  const afterSeq = parseOptionalInt(url.searchParams.get('after_seq'));
  const limit = parseOptionalInt(url.searchParams.get('limit'));

  if (logType === 'status') {
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      `${url.origin}/__edge_log_status`,
      request,
      ctx,
      async () => {
        const snap = await buildLiveStatusSnapshot(env);
        return readonlyJsonResponse(snap, 200, {
          'Cache-Control': 'public, max-age=5, s-maxage=10, stale-while-revalidate=60',
        });
      },
      bypass
    );
  }

  if (logType === 'telemetry-summary') {
    const includeSessions = url.searchParams.get('include_sessions') === '1';
    const includeEvents = url.searchParams.get('include_events') === '1';
    const lim = Math.max(1, Math.min(100, limit ?? 25));
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    const cacheKey = `${url.origin}/__edge_log_tel_summary?s=${includeSessions ? 1 : 0}&e=${includeEvents ? 1 : 0}&l=${lim}`;
    return withEdgeCache(
      cacheKey,
      request,
      ctx,
      async () => {
        const snap = await buildTelemetrySummarySnapshot(env, {
          includeSessions,
          includeEvents,
          limit: lim,
        });
        return readonlyJsonResponse(snap, 200, {
          'Cache-Control': 'public, max-age=5, s-maxage=10, stale-while-revalidate=60',
        });
      },
      bypass
    );
  }

  if (logType === 'live') {
    const room = sanitizeRoom(url.searchParams.get('room'));
    const stub = env.LIVE_TRACE.getByName(room);
    if (format === 'sse') {
      const enc = new TextEncoder();
      const lastEvId = parseOptionalInt(request.headers.get('Last-Event-ID'));
      const startAfter = afterSeq ?? lastEvId;
      const follow = url.searchParams.get('follow') !== '0';
      const sseLimit = Math.max(1, Math.min(200, limit ?? 30));
      const durationMs =
        Math.max(1, Math.min(25, parseOptionalInt(url.searchParams.get('duration')) ?? 20)) * 1000;
      let activeWs: WebSocket | null = null;
      let kaTimer: ReturnType<typeof setInterval> | null = null;
      let endTimer: ReturnType<typeof setTimeout> | null = null;
      let closed = false;

      const cleanup = () => {
        if (kaTimer) {
          clearInterval(kaTimer);
          kaTimer = null;
        }
        if (endTimer) {
          clearTimeout(endTimer);
          endTimer = null;
        }
        if (activeWs) {
          try {
            activeWs.close(1000, 'sse_end');
          } catch (_) {}
          activeWs = null;
        }
      };

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const safeEnqueue = (chunk: string) => {
            if (closed) return;
            try {
              controller.enqueue(enc.encode(chunk));
            } catch (_) {
              closed = true;
              cleanup();
            }
          };
          const safeClose = () => {
            if (closed) return;
            closed = true;
            cleanup();
            try {
              controller.close();
            } catch (_) {}
          };

          try {
            safeEnqueue('retry: 2000\n');
            const [status, page] = await Promise.all([
              withTimeout(stub.getStatus(), 500, null),
              withTimeout(stub.getEventsPage({ after_seq: startAfter, limit: sseLimit }), 800, null),
            ]);
            if (status) {
              safeEnqueue(`event: status\ndata: ${JSON.stringify({ room, ...status })}\n\n`);
            }
            let lastSeq = startAfter ?? 0;
            if (page && Array.isArray(page.events)) {
              for (const ev of page.events) {
                safeEnqueue(`id: ${ev.seq}\nevent: trace\ndata: ${JSON.stringify(ev)}\n\n`);
                if (ev.seq > lastSeq) lastSeq = ev.seq;
              }
            }
            if (!follow || closed) {
              safeClose();
              return;
            }
            const wsRes = await stub.fetch(
              new Request(`https://do.internal/?since_seq=${lastSeq}`, {
                headers: { Upgrade: 'websocket' },
              })
            );
            const ws = (wsRes as unknown as { webSocket?: WebSocket }).webSocket;
            if (!ws) {
              safeClose();
              return;
            }
            activeWs = ws;
            ws.accept();
            ws.addEventListener('message', (msgEv) => {
              if (closed || typeof msgEv.data !== 'string' || msgEv.data === 'pong') return;
              try {
                const msg = JSON.parse(msgEv.data) as {
                  type?: string;
                  events?: Array<{ seq: number }>;
                  build_delta?: unknown;
                };
                if ((msg.type === 'batch' || msg.type === 'hello') && Array.isArray(msg.events)) {
                  for (const ev of msg.events) {
                    if (typeof ev?.seq === 'number' && ev.seq > lastSeq) {
                      lastSeq = ev.seq;
                      safeEnqueue(`id: ${ev.seq}\nevent: trace\ndata: ${JSON.stringify(ev)}\n\n`);
                    }
                  }
                }
                if (msg.build_delta) {
                  safeEnqueue(`event: build_delta\ndata: ${JSON.stringify(msg.build_delta)}\n\n`);
                }
              } catch (_) {}
            });
            ws.addEventListener('close', safeClose);
            ws.addEventListener('error', safeClose);
            kaTimer = setInterval(() => safeEnqueue(': keepalive\n\n'), 10_000);
            endTimer = setTimeout(safeClose, durationMs);
          } catch (_) {
            safeClose();
          }
        },
        cancel() {
          closed = true;
          cleanup();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          'X-Accel-Buffering': 'no',
          ...SECURITY_HEADERS,
          ...READONLY_AGENT_HEADERS,
        },
      });
    }
    if (format === 'ndjson') {
      const enc = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let cursor = afterSeq ?? 0;
          try {
            // Zero-copy R2 archive fast path when exporting from #1: stream 10k-event rollups first,
            // then remaining 500-event raw chunks capped at MAX_R2_CHUNKS_PER_REQ so Worker subrequests stay <<1,000.
            if (cursor === 0) {
              let partialObjectEmitted = false;
              try {
                const mObj = await env.CORPUS_R2.get(`archive/live/${room}/manifest.json`);
                if (mObj) {
                  const manifest = (await mObj.json()) as ArchiveManifest;
                  let r2Gets = 0;

                  if (Array.isArray(manifest?.rollups) && manifest.rollups.length > 0) {
                    const sortedRollups = manifest.rollups
                      .slice()
                      .sort((a, b) => a.min_seq - b.min_seq);
                    for (const r of sortedRollups) {
                      if (r.max_seq <= cursor) continue;
                      if (r.min_seq <= cursor) break; // overlap -> fall back cleanly to DO SQLite tail at after_seq: cursor
                      if (r2Gets >= MAX_R2_CHUNKS_PER_REQ) break;
                      r2Gets += 1;
                      const rObj = await env.CORPUS_R2.get(r.key);
                      if (!rObj?.body) break;
                      const reader = rObj.body.getReader();
                      while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (value) {
                          partialObjectEmitted = true;
                          controller.enqueue(value);
                        }
                      }
                      cursor = r.max_seq;
                      partialObjectEmitted = false;
                    }
                  }

                  if (Array.isArray(manifest?.chunks) && manifest.chunks.length > 0) {
                    const sortedChunks = manifest.chunks
                      .slice()
                      .sort((a, b) => a.min_seq - b.min_seq);
                    for (const ch of sortedChunks) {
                      if (ch.max_seq <= cursor) continue;
                      if (ch.min_seq <= cursor) break; // overlap -> fall back cleanly to DO SQLite tail at after_seq: cursor
                      if (r2Gets >= MAX_R2_CHUNKS_PER_REQ) break;
                      r2Gets += 1;
                      const cObj = await env.CORPUS_R2.get(ch.key);
                      if (!cObj?.body) break;
                      const reader = cObj.body.getReader();
                      while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (value) {
                          partialObjectEmitted = true;
                          controller.enqueue(value);
                        }
                      }
                      cursor = ch.max_seq;
                      partialObjectEmitted = false;
                    }
                  }
                }
              } catch (err) {
                if (partialObjectEmitted) throw err;
                // Keep cursor at last fully streamed seq so DO tail continues cleanly without duplicates
              }
            }
            // Append only the unsealed DO SQLite tail
            while (true) {
              const page = await stub.getEventsPage({ after_seq: cursor, limit: 1500 });
              if (!page.events.length) break;
              const chunk = page.events.map((e) => JSON.stringify(e)).join('\n') + '\n';
              controller.enqueue(enc.encode(chunk));
              cursor = page.events[page.events.length - 1].seq;
              if (!page.has_more_after) break;
            }
            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Content-Disposition': `attachment; filename="physproof-live-${room}-full.ndjson"`,
          'Cache-Control': 'no-store',
          ...SECURITY_HEADERS,
          ...READONLY_AGENT_HEADERS,
        },
      });
    }
    const page = await stub.getEventsPage({ before_seq: beforeSeq, after_seq: afterSeq, limit });
    return readonlyJsonResponse({ room, ...page }, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'telemetry') {
    const stub = env.TELEMETRY_HUB.getByName('global');
    const includePayload = url.searchParams.get('include_payload') === '1' || format === 'ndjson';
    if (format === 'ndjson') {
      const enc = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let cursor = afterSeq ?? 0;
          try {
            // Zero-copy R2 archive fast path when exporting from #1 (avoids DO SQLite & JSON re-encoding)
            if (cursor === 0) {
              let partialObjectEmitted = false;
              try {
                const mObj = await env.CORPUS_R2.get('archive/telemetry/manifest.json');
                if (mObj) {
                  const manifest = (await mObj.json()) as ArchiveManifest;
                  if (Array.isArray(manifest?.chunks) && manifest.chunks.length > 0) {
                    const sortedChunks = manifest.chunks
                      .slice()
                      .sort((a, b) => a.min_seq - b.min_seq);
                    let r2Gets = 0;
                    for (const ch of sortedChunks) {
                      if (ch.max_seq <= cursor) continue;
                      if (ch.min_seq <= cursor) break;
                      if (r2Gets >= MAX_R2_CHUNKS_PER_REQ) break;
                      r2Gets += 1;
                      const cObj = await env.CORPUS_R2.get(ch.key);
                      if (!cObj?.body) break;
                      const reader = cObj.body.getReader();
                      while (true) {
                        const { done, value } = await reader.read();
                        if (done) break;
                        if (value) {
                          partialObjectEmitted = true;
                          controller.enqueue(value);
                        }
                      }
                      cursor = ch.max_seq;
                      partialObjectEmitted = false;
                    }
                  }
                }
              } catch (err) {
                if (partialObjectEmitted) throw err;
                // Keep cursor at last fully streamed seq so DO tail continues cleanly
              }
            }
            while (true) {
              const page = await stub.getEventsPage({
                after_seq: cursor,
                limit: 1500,
                include_payload: true,
              });
              if (!page.events.length) break;
              const chunk = page.events.map((e) => JSON.stringify(e)).join('\n') + '\n';
              controller.enqueue(enc.encode(chunk));
              cursor = page.events[page.events.length - 1].seq;
              if (!page.has_more_after) break;
            }
            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Content-Disposition': 'attachment; filename="physproof-telemetry-events-full.ndjson"',
          'Cache-Control': 'no-store',
          ...SECURITY_HEADERS,
          ...READONLY_AGENT_HEADERS,
        },
      });
    }
    const page = await stub.getEventsPage({
      before_seq: beforeSeq,
      after_seq: afterSeq,
      limit,
      include_payload: includePayload,
    });
    return readonlyJsonResponse(page, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'sessions') {
    const stub = env.TELEMETRY_HUB.getByName('global');
    const offset = parseOptionalInt(url.searchParams.get('offset')) ?? 0;
    if (format === 'ndjson') {
      const enc = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let off = 0;
          try {
            while (true) {
              const page = await stub.getSessionsPage({ limit: 500, offset: off });
              if (!page.sessions.length) break;
              const chunk = page.sessions.map((row) => JSON.stringify(row)).join('\n') + '\n';
              controller.enqueue(enc.encode(chunk));
              off += page.sessions.length;
              if (!page.has_more) break;
            }
            controller.close();
          } catch (err) {
            controller.error(err);
          }
        },
      });
      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'application/x-ndjson; charset=utf-8',
          'Content-Disposition': 'attachment; filename="physproof-telemetry-sessions-full.ndjson"',
          'Cache-Control': 'no-store',
          ...SECURITY_HEADERS,
          ...READONLY_AGENT_HEADERS,
        },
      });
    }
    const page = await stub.getSessionsPage({ limit, offset });
    return readonlyJsonResponse(page, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'builds') {
    const room = sanitizeRoom(url.searchParams.get('room'));
    const runId = (url.searchParams.get('run_id') || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 96);
    const stub = env.LIVE_TRACE.getByName(room);
    if (runId) {
      const snap = await stub.getBuildSnapshot(runId);
      if (snap) return readonlyJsonResponse({ room, build: snap }, 200, { 'Cache-Control': 'no-store' });
      const r2Obj = await env.CORPUS_R2.get(`archive/builds/${room}/${runId}.json`);
      if (r2Obj) {
        const build = await r2Obj.json();
        return readonlyJsonResponse({ room, build }, 200, { 'Cache-Control': 'public, max-age=300' });
      }
      return readonlyJsonResponse({ error: 'build_run_not_found' }, 404);
    }
    const [runs, latest] = await Promise.all([stub.getAllBuildRuns(), stub.getBuildSnapshot()]);
    return readonlyJsonResponse({ room, total_runs: runs.length, runs, latest }, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'archive') {
    const readJson = async (key: string) => {
      try {
        const obj = await env.CORPUS_R2.get(key);
        return obj ? await obj.json() : null;
      } catch (_) {
        return null;
      }
    };
    let [mainManifest, leanOsManifest, socManifest, telemetryManifest] = await Promise.all([
      readJson('archive/live/main/manifest.json'),
      readJson('archive/live/lean-os/manifest.json'),
      readJson('archive/live/soc/manifest.json'),
      readJson('archive/telemetry/manifest.json'),
    ]);
    const forceSync =
      url.searchParams.get('sync') === '1' && (await isAuthorizedSyncBypass(request, env));
    // Auto-seal initial immutable R2 archive & apply one-time day-1 backfill if not yet sealed
    if (!mainManifest || !leanOsManifest || !socManifest || !telemetryManifest || forceSync) {
      await Promise.all([
        env.LIVE_TRACE.getByName('main').syncArchiveToR2('main', true),
        env.LIVE_TRACE.getByName('lean-os').syncArchiveToR2('lean-os', true),
        env.LIVE_TRACE.getByName('soc').syncArchiveToR2('soc', true),
        env.TELEMETRY_HUB.getByName('global').ensureInitialBackfillAndArchive(),
      ]);
      [mainManifest, leanOsManifest, socManifest, telemetryManifest] = await Promise.all([
        readJson('archive/live/main/manifest.json'),
        readJson('archive/live/lean-os/manifest.json'),
        readJson('archive/live/soc/manifest.json'),
        readJson('archive/telemetry/manifest.json'),
      ]);
    }
    return readonlyJsonResponse(
      {
        retention: 'forever',
        storage: 'Cloudflare Durable Objects SQLite (append-only) + R2 immutable CRC32 NDJSON archive',
        manifests: {
          live_main: mainManifest,
          live_lean_os: leanOsManifest,
          live_soc: socManifest,
          telemetry: telemetryManifest,
        },
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  return readonlyJsonResponse({ error: 'unknown_log_type' }, 400);
}

async function handleMetaManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/meta.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('head/meta.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=60, stale-while-revalidate=3600',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/meta.json', request.url)));
      return withReadonlyAgentHeaders(assetRes, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=3600',
        'X-Corpus-Source': 'assets',
      });
    },
    bypass
  );
}

async function handleBinaryCorpus(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  return withEdgeCache(`${url.origin}/physproof.bin`, request, ctx, async () => {
    try {
      const obj = await env.CORPUS_R2.get('head/physproof.bin');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/x-protobuf',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            'Use-As-Dictionary': 'match="/physproof.bin"',
            ETag: obj.httpEtag,
            'X-Corpus-Source': 'r2',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
    } catch (err) {
      console.error(JSON.stringify({ event: 'r2_bin_fallback', error: String(err) }));
    }

    const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/physproof.bin', request.url)));
    return withReadonlyAgentHeaders(assetRes, {
      'Content-Type': 'application/x-protobuf',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
      'Use-As-Dictionary': 'match="/physproof.bin"',
      'X-Corpus-Source': 'assets',
    });
  });
}

async function handleGraphBinary(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  return withEdgeCache(`${url.origin}/graph.bin`, request, ctx, async () => {
    try {
      const obj = await env.CORPUS_R2.get('head/graph.bin');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/x-protobuf',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            ETag: obj.httpEtag,
            'X-Corpus-Source': 'r2',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
    } catch (_) {}
    const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/graph.bin', request.url)));
    return withReadonlyAgentHeaders(assetRes, {
      'Content-Type': 'application/x-protobuf',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
      'X-Corpus-Source': 'assets',
    });
  });
}

async function handleTagsManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  return withEdgeCache(`${url.origin}/tags.json`, request, ctx, async () => {
    try {
      const obj = await env.CORPUS_R2.get('head/tags.json');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            ETag: obj.httpEtag,
            'X-Corpus-Source': 'r2',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
    } catch (_) {}
    return withReadonlyAgentHeaders(
      await env.ASSETS.fetch(new Request(new URL('/data/tags.json', request.url))),
      { 'X-Corpus-Source': 'assets' }
    );
  });
}

async function handleEnvManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  return withEdgeCache(`${url.origin}/env-manifest.json`, request, ctx, async () => {
    try {
      const obj = await env.CORPUS_R2.get('head/env-manifest.json');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            ETag: obj.httpEtag,
            'X-Corpus-Source': 'r2',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
    } catch (_) {}
    const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/env-manifest.json', request.url)));
    if (assetRes.status !== 404) return withReadonlyAgentHeaders(assetRes, { 'X-Corpus-Source': 'assets' });
    return readonlyJsonResponse({ error: 'env_manifest_not_published' }, 404, { 'Cache-Control': 'public, max-age=60' });
  });
}

async function handleChronicleManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/chronicle.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('head/chronicle.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/chronicle.json', request.url)));
      if (assetRes.status !== 404) {
        return withReadonlyAgentHeaders(assetRes, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        });
      }
      return readonlyJsonResponse({ error: 'chronicle_not_published' }, 404, { 'Cache-Control': 'public, max-age=60' });
    },
    bypass
  );
}

async function handleHistoryManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/history.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('head/history.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/history.json', request.url)));
      if (assetRes.status !== 404) {
        return withReadonlyAgentHeaders(assetRes, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        });
      }
      return readonlyJsonResponse({ error: 'history_not_published' }, 404, { 'Cache-Control': 'public, max-age=60' });
    },
    bypass
  );
}

async function handleDossierShard(
  areaSlug: string,
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const safe = areaSlug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safe) return readonlyJsonResponse({ error: 'invalid_dossier_area' }, 400);
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/dossier-${safe}.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get(`head/dossiers/${safe}.json`);
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      const assetRes = await env.ASSETS.fetch(new Request(new URL(`/data/dossier-${safe}.json`, request.url)));
      if (assetRes.status !== 404) {
        return withReadonlyAgentHeaders(assetRes, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        });
      }
      return readonlyJsonResponse({ error: 'dossier_shard_not_found', area: safe }, 404, { 'Cache-Control': 'public, max-age=60' });
    },
    bypass
  );
}

async function handleProofsManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/proofs.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('proofs/manifest.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'public, max-age=60, stale-while-revalidate=3600',
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL('/data/proofs.json', request.url))),
        { 'X-Corpus-Source': 'assets' }
      );
    },
    bypass
  );
}

async function handleProofBlob(
  key: string,
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safe) return readonlyJsonResponse({ error: 'invalid_proof_key' }, 400);
  const url = new URL(request.url);
  return withEdgeCache(`${url.origin}/proof-${safe}.ndjson.gz`, request, ctx, async () => {
    const obj = await env.CORPUS_R2.get(`proofs/${safe}.ndjson.gz`);
    if (!obj) return readonlyJsonResponse({ error: 'proof_not_found' }, 404);
    return new Response(obj.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/gzip',
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
        ETag: obj.httpEtag,
        ...SECURITY_HEADERS,
        ...READONLY_AGENT_HEADERS,
      },
    });
  });
}

async function handleLeanOsManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/lean-os.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('riscv/lean-os.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': bypassCache
                ? 'no-store'
                : 'public, max-age=60, stale-while-revalidate=3600',
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL('/data/lean-os.json', request.url))),
        { 'X-Corpus-Source': 'assets' }
      );
    },
    bypassCache
  );
}

async function handleLabManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/lab.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('lab/manifest.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': bypassCache
                ? 'no-store'
                : 'public, max-age=300, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL('/data/lab.json', request.url))),
        { 'X-Corpus-Source': 'assets' }
      );
    },
    bypassCache
  );
}

async function handleSocManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/soc.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('soc/manifest.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': bypassCache
                ? 'no-store'
                : 'public, max-age=60, stale-while-revalidate=3600',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL('/data/soc.json', request.url))),
        { 'X-Corpus-Source': 'assets' }
      );
    },
    bypassCache
  );
}

async function handleSocWasm(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  const revParam = (url.searchParams.get('v') || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 32);
  const isCurrentRev = revParam === ASSET_REV;
  const cacheControl = bypassCache
    ? 'no-store'
    : isCurrentRev
      ? 'public, max-age=86400, stale-while-revalidate=604800'
      : 'public, max-age=300, stale-while-revalidate=86400';
  const cacheUrl = isCurrentRev
    ? `${url.origin}/soc.wasm?v=${ASSET_REV}`
    : `${url.origin}/soc.wasm`;

  return withEdgeCache(
    cacheUrl,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('soc/soc.wasm');
        if (obj) {
          const bytes = await obj.arrayBuffer();
          return new Response(bytes, {
            status: 200,
            headers: {
              'Content-Type': 'application/wasm',
              'Cache-Control': cacheControl,
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      const assetRes = await env.ASSETS.fetch(new Request(new URL('/soc.wasm', request.url)));
      if (assetRes.status === 200) {
        const bytes = await assetRes.arrayBuffer();
        const headers = new Headers(assetRes.headers);
        for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
          if (!headers.has(k)) headers.set(k, v);
        }
        for (const [k, v] of Object.entries(READONLY_AGENT_HEADERS)) headers.set(k, v);
        headers.set('Content-Type', 'application/wasm');
        headers.set('Cache-Control', cacheControl);
        headers.set('X-Corpus-Source', 'assets');
        return new Response(bytes, { status: 200, headers });
      }
      return withReadonlyAgentHeaders(assetRes, {
        'Content-Type': 'application/wasm',
        'Cache-Control': cacheControl,
        'X-Corpus-Source': 'assets',
      });
    },
    bypassCache
  );
}

async function handleSocDieBinary(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/soc-die.bin`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('soc/soc-die.bin');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/x-protobuf',
              'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return readonlyJsonResponse(
        { available: false, reason: 'awaiting_sky130_librelane_ppls' },
        404,
        { 'Cache-Control': 'public, max-age=60' }
      );
    },
    bypassCache
  );
}

async function handleRootWebSocket(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const channel = url.searchParams.get('ch') || 'live';
  if (channel === 'telemetry') {
    return env.TELEMETRY_HUB.getByName('global').fetch(request);
  }
  const room = sanitizeRoom(url.searchParams.get('room'));
  return env.LIVE_TRACE.getByName(room).fetch(request);
}

async function handleLiveIngest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const authErr = await requireIngestBearer(request, env);
  if (authErr) return authErr;

  let batch: IngestBatch;
  try {
    batch = (await request.json()) as IngestBatch;
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  const url = new URL(request.url);
  const room = sanitizeRoom(url.searchParams.get('room'));
  const roomStub = env.LIVE_TRACE.getByName(room);
  const res = await roomStub.ingest(batch);

  const tasks: Array<Promise<unknown>> = [];
  if (res.build) {
    const snap = res.build;
    const snapJson = JSON.stringify(snap);
    const shouldPersistBuild =
      batch.build?.status === 'completed' ||
      batch.build?.status === 'failed' ||
      Boolean(batch.build?.host) ||
      Boolean(batch.build?.modules?.length);
    const r2LatestKey = room === 'main' ? 'builds/latest.json' : `builds/${room}-latest.json`;
    const r2PermKey = `archive/builds/${room}/${snap.run_id}.json`;
    if (room === 'main') {
      tasks.push(
        env.TELEMETRY_HUB.getByName('global')
          .recordBuild(snap)
          .catch((err) =>
            console.error(JSON.stringify({ event: 'telemetry_build_err', error: String(err) }))
          )
      );
    }
    if (shouldPersistBuild) {
      const crc = crc32HexWasm(snapJson);
      const permSnapJson = JSON.stringify({ ...snap, recent_runs: [] });
      const permCrc = crc32HexWasm(permSnapJson);
      tasks.push(
        env.CORPUS_R2.put(r2LatestKey, snapJson, {
          httpMetadata: { contentType: 'application/json; charset=utf-8' },
          customMetadata: { crc32: crc },
        }).catch((err) => console.error(JSON.stringify({ event: 'r2_build_latest_err', error: String(err) }))),
        env.CORPUS_R2.put(r2PermKey, permSnapJson, {
          httpMetadata: { contentType: 'application/json; charset=utf-8' },
          customMetadata: { crc32: permCrc },
        }).catch((err) => console.error(JSON.stringify({ event: 'r2_build_perm_err', error: String(err) })))
      );
      if (room === 'main') {
        const headerNow = Date.now();
        const activeRunsOnly = Array.isArray(snap.recent_runs)
          ? snap.recent_runs
              .filter((r) => r && r.status === 'running' && headerNow - r.updated_at < 5 * 60 * 1000)
              .slice(0, 5)
          : [];
        const headerJson = JSON.stringify({
          run_id: snap.run_id,
          status: snap.status,
          target: snap.target,
          started_at: snap.started_at,
          updated_at: snap.updated_at,
          finished_at: snap.finished_at,
          host: snap.host,
          summary: snap.summary,
          sample_count: Array.isArray(snap.samples) ? snap.samples.length : 0,
          module_count: Array.isArray(snap.modules) ? snap.modules.length : 0,
          total_runs: Array.isArray(snap.recent_runs) ? snap.recent_runs.length : 0,
          recent_runs: activeRunsOnly,
        });
        const headerCrc = crc32HexWasm(headerJson);
        tasks.push(
          env.CORPUS_R2.put('builds/header-latest.json', headerJson, {
            httpMetadata: { contentType: 'application/json; charset=utf-8' },
            customMetadata: { crc32: headerCrc },
          }).catch((err) =>
            console.error(JSON.stringify({ event: 'r2_build_header_latest_err', error: String(err) }))
          )
        );
      }
    }
  } else if (res.build_delta && room === 'main') {
    tasks.push(
      env.TELEMETRY_HUB.getByName('global')
        .recordBuildDelta(res.build_delta)
        .catch((err) =>
          console.error(JSON.stringify({ event: 'telemetry_build_delta_err', error: String(err) }))
        )
    );
  }
  if (res.should_archive) {
    tasks.push(
      roomStub
        .syncArchiveToR2(room, false)
        .catch((err) => console.error(JSON.stringify({ event: 'r2_live_archive_err', error: String(err) })))
    );
  }
  if (tasks.length) {
    ctx.waitUntil(Promise.all(tasks));
  }

  return jsonResponse(
    { ok: res.ok, room, latest_seq: res.latest_seq, total_events: res.total_events, viewers: res.viewers },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleTelemetryBackfill(request: Request, env: Env): Promise<Response> {
  const authErr = await requireIngestBearer(request, env);
  if (authErr) return authErr;

  let body: { rows?: HistoricalTelemetryBackfillRow[] };
  try {
    body = (await request.json()) as { rows?: HistoricalTelemetryBackfillRow[] };
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  if (!Array.isArray(body.rows)) {
    return jsonResponse({ error: 'missing_rows_array' }, 400);
  }
  const res = await env.TELEMETRY_HUB.getByName('global').backfillHistorical(body.rows);
  return jsonResponse(res, 200, { 'Cache-Control': 'no-store' });
}

async function handleArchiveFlush(request: Request, env: Env): Promise<Response> {
  const authErr = await requireIngestBearer(request, env);
  if (authErr) return authErr;

  const [mainArc, leanOsArc, socArc, telArc] = await Promise.all([
    env.LIVE_TRACE.getByName('main').syncArchiveToR2('main', true),
    env.LIVE_TRACE.getByName('lean-os').syncArchiveToR2('lean-os', true),
    env.LIVE_TRACE.getByName('soc').syncArchiveToR2('soc', true),
    env.TELEMETRY_HUB.getByName('global').syncArchiveToR2(true),
  ]);
  return jsonResponse(
    { ok: true, archived_at: Date.now(), live_main: mainArc, live_lean_os: leanOsArc, live_soc: socArc, telemetry: telArc },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleTelemetryIngest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const contentLen = parseInt(request.headers.get('content-length') || '0', 10);
  if (contentLen > 131072) return jsonResponse({ error: 'payload_too_large' }, 413);

  let payload: ClientTelemetryPayload;
  try {
    payload = (await request.json()) as ClientTelemetryPayload;
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const edge = extractEdgeContext(request, 'browser-js');
  const sid = (payload.sid || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const kind = (payload.kind || 'boot').slice(0, 16);

  // Write every substantive telemetry event to Workers Analytics Engine (skip 0-delta idle keepalives)
  if (kind !== 'heartbeat') {
    try {
      env.ANALYTICS.writeDataPoint({
      indexes: [sid],
      blobs: [
        kind,
        sid,
        payload.browser ? `${payload.browser} ${payload.browserVersion || ''}`.trim() : '',
        payload.os ? `${payload.os} ${payload.osVersion || ''}`.trim() : edge.chPlatform,
        payload.cpuArch || edge.chArch,
        payload.formFactor || '',
        payload.gpuVendor || '',
        payload.gpuArch || '',
        (payload.glRenderer || '').slice(0, 96),
        payload.colorGamut || '',
        edge.colo,
        edge.country,
        edge.region,
        edge.city,
        edge.asOrg,
        edge.httpProtocol,
        edge.tlsVersion,
        payload.navProto || '',
        payload.path || '/',
        payload.tz || edge.edgeTz,
      ],
      doubles: [
        payload.vw || 0,
        payload.vh || 0,
        payload.dpr || 0,
        payload.screenW || 0,
        payload.screenH || 0,
        payload.hz || 0,
        payload.cores || 0,
        payload.ramGB || 0,
        edge.clientTcpRtt || 0,
        payload.ttfbMs || 0,
        payload.coldBootMs || 0,
        payload.wasmSearchUs || 0,
        payload.fcpMs || 0,
        payload.lcpMs || 0,
        payload.cls || 0,
        payload.loafCount || 0,
        payload.heapMB || 0,
        payload.webgpu ? 1 : 0,
        payload.gpuSubgroups ? 1 : 0,
        payload.hdr ? 1 : 0,
      ],
    });
    } catch (err) {
      console.error(JSON.stringify({ event: 'analytics_engine_write_err', error: String(err) }));
    }
  }

  const hub = env.TELEMETRY_HUB.getByName('global');
  ctx.waitUntil(
    hub
      .record({ ...payload, sid }, edge)
      .then((res) => {
        if (res.should_archive) {
          return hub.syncArchiveToR2(false);
        }
      })
      .catch((err) => {
        console.error(JSON.stringify({ event: 'telemetry_hub_err', error: String(err) }));
      })
  );

  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...SECURITY_HEADERS } });
}

async function handleGitHubWebhook(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const secret = (env as unknown as Record<string, string | undefined>).GITHUB_WEBHOOK_SECRET;
  if (!secret) return jsonResponse({ error: 'webhook_secret_not_configured' }, 503);

  const body = await request.arrayBuffer();
  const sig = request.headers.get('X-Hub-Signature-256');
  const valid = await verifyGitHubSignature(secret, body, sig);
  if (!valid) return jsonResponse({ error: 'invalid_signature' }, 401);

  const ghEvent = request.headers.get('X-GitHub-Event') || 'unknown';
  if (ghEvent === 'ping') return jsonResponse({ ok: true, event: 'ping' }, 200);
  if (ghEvent !== 'push') return jsonResponse({ ok: true, ignored: ghEvent }, 200);

  const payload = JSON.parse(new TextDecoder().decode(body)) as {
    ref?: string;
    after?: string;
    repository?: { full_name?: string };
    head_commit?: { id?: string; timestamp?: string; message?: string };
  };
  if (payload.ref !== 'refs/heads/main') {
    return jsonResponse({ ok: true, ignored_ref: payload.ref }, 200);
  }

  const pushRecord = {
    repo: payload.repository?.full_name || env.PHYSPROOF_REPO,
    head_sha: payload.after || payload.head_commit?.id || '',
    received_at: new Date().toISOString(),
    message: (payload.head_commit?.message || '').split('\n')[0].slice(0, 200),
  };

  console.log(JSON.stringify({ event: 'github_push_received', ...pushRecord }));

  ctx.waitUntil(
    (async () => {
      const pushJson = JSON.stringify(pushRecord);
      await Promise.all([
        env.CORPUS_R2.put('events/latest-push.json', pushJson, {
          httpMetadata: { contentType: 'application/json; charset=utf-8' },
        }),
        env.CORPUS_R2.put(`archive/pushes/${Date.now()}-${pushRecord.head_sha.slice(0, 12)}.json`, pushJson, {
          httpMetadata: { contentType: 'application/json; charset=utf-8' },
        }),
      ]);
      const dispatchToken = (env as unknown as Record<string, string | undefined>)
        .GITHUB_DISPATCH_TOKEN;
      if (dispatchToken) {
        await fetch('https://api.github.com/repos/mischa-thisness/physproof-live/dispatches', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${dispatchToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'physproof-live-worker',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ event_type: 'physproof-updated', client_payload: pushRecord }),
        });
      }
    })()
  );

  return jsonResponse({ ok: true, queued: true, head_sha: pushRecord.head_sha }, 202);
}

async function handleSyncUpload(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const expected = (env as unknown as Record<string, string | undefined>).SYNC_TOKEN;
  if (!expected) return jsonResponse({ error: 'sync_token_not_configured' }, 503);
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !(await constantTimeEqual(token, expected))) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  const url = new URL(request.url);
  const target = request.headers.get('X-PhysProof-File') || url.searchParams.get('file');
  const sha = (request.headers.get('X-PhysProof-Sha') || url.searchParams.get('sha') || '')
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 40);

  if (target === 'physproof.bin') {
    const buf = await request.arrayBuffer();
    const errCode = validatePpl2Wasm(buf);
    if (errCode !== 0) {
      return jsonResponse({ error: 'invalid_ppl2_wasm_check', code: errCode }, 400);
    }
    const crc = crc32HexWasm(new Uint8Array(buf));
    await env.CORPUS_R2.put('head/physproof.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
      customMetadata: { crc32: crc },
    });
    if (sha) {
      await env.CORPUS_R2.put(`snapshots/${sha}/physproof.bin`, buf, {
        httpMetadata: { contentType: 'application/x-protobuf' },
        customMetadata: { crc32: crc },
      });
    }
    ctx.waitUntil(
      purgeEdgeCache(url.origin, ['/physproof.bin', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH])
    );
    return jsonResponse({ ok: true, file: 'physproof.bin', bytes: buf.byteLength, crc32: crc, sha });
  }

  if (target === 'graph.bin') {
    const buf = await request.arrayBuffer();
    const errCode = validatePplgWasm(buf);
    if (errCode !== 0) {
      return jsonResponse({ error: 'invalid_pplg_wasm_check', code: errCode }, 400);
    }
    const crc = crc32HexWasm(new Uint8Array(buf));
    await env.CORPUS_R2.put('head/graph.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/graph.bin']));
    return jsonResponse({ ok: true, file: 'graph.bin', bytes: buf.byteLength, crc32: crc });
  }

  if (target === 'proofs/manifest.json') {
    const text = await request.text();
    JSON.parse(text);
    await env.CORPUS_R2.put('proofs/manifest.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/proofs.json', '/llms-full.txt', ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]));
    return jsonResponse({ ok: true, file: 'proofs/manifest.json', bytes: text.length });
  }

  if (target && /^proofs\/[a-zA-Z0-9_-]{1,64}\.ndjson\.gz$/.test(target)) {
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 32 || buf.byteLength > 20 * 1024 * 1024) {
      return jsonResponse({ error: 'invalid_proof_size' }, 400);
    }
    await env.CORPUS_R2.put(target, buf, {
      httpMetadata: { contentType: 'application/gzip' },
    });
    const kName = target.slice('proofs/'.length, -'.ndjson.gz'.length);
    ctx.waitUntil(purgeEdgeCache(url.origin, [`/proof-${kName}.ndjson.gz`]));
    return jsonResponse({ ok: true, file: target, bytes: buf.byteLength });
  }

  if (target === 'riscv/lean-os.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as {
      lean_version?: string;
      sorrys?: number;
      qemu_uart?: string;
      roms?: {
        baseline?: { insns?: number; bytes?: number; cycles_to_wfi?: number };
        superopt?: { insns?: number; bytes?: number; cycles_to_wfi?: number };
      };
      superopt_trace?: unknown[];
    };
    await env.CORPUS_R2.put('riscv/lean-os.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    const base = parsed.roms?.baseline;
    const opt = parsed.roms?.superopt;
    const summary = [
      'manifest_updated riscv/lean-os.json',
      parsed.lean_version ? `Lean ${parsed.lean_version}` : '',
      typeof parsed.sorrys === 'number' ? `${parsed.sorrys} sorry` : '',
      opt?.bytes ? `superopt ${opt.bytes} B (${opt.insns ?? '?'} insns / ${opt.cycles_to_wfi ?? '?'} cyc)` : '',
      base?.bytes ? `baseline ${base.bytes} B (${base.insns ?? '?'} insns / ${base.cycles_to_wfi ?? '?'} cyc)` : '',
      parsed.qemu_uart ? `QEMU "${parsed.qemu_uart.trim()}"` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.waitUntil(
      Promise.all([
        purgeEdgeCache(url.origin, ['/lean-os.json', '/llms-full.txt', ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]),
        env.LIVE_TRACE.getByName('lean-os')
          .ingest({
            session_id: 'lean-os-sync',
            active: true,
            active_module: 'PhysProofOS.BootProof',
            model: 'Lean 4 + QEMU',
            events: [{ kind: 'lean', module: 'PhysProofOS.BootProof', text: summary }],
          })
          .catch((err) => console.error(JSON.stringify({ event: 'lean_os_sync_notify_err', error: String(err) }))),
      ])
    );
    return jsonResponse({ ok: true, file: 'riscv/lean-os.json', bytes: text.length });
  }

  if (target === 'lab/manifest.json' || target === 'lab.json') {
    const text = await request.text();
    if (text.length > 65536) {
      return jsonResponse({ error: 'lab_manifest_too_large' }, 400);
    }
    let parsed: { schema?: string; provenance?: { zero_bundled_raw_data?: boolean } };
    try {
      parsed = JSON.parse(text);
    } catch {
      return jsonResponse({ error: 'invalid_lab_manifest_json' }, 400);
    }
    if (parsed.schema !== 'ppl-lab-v1' || parsed.provenance?.zero_bundled_raw_data !== true) {
      return jsonResponse({ error: 'invalid_lab_manifest_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('lab/manifest.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/lab.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]));
    return jsonResponse({ ok: true, file: 'lab/manifest.json', bytes: text.length, crc32: crc });
  }

  if (target === 'soc/manifest.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as {
      schema?: string;
      version?: string;
      axiom_audit?: { theorem_count?: number; passed?: boolean };
      mutant_kill_feed?: { killed_count?: number; total_count?: number };
      emitted_rtl?: { bytes?: number };
      soc_wasm?: { wasm_size_bytes?: number };
      eda?: {
        yosys_equiv?: { status?: string };
        yosys_ecp5?: { status?: string };
      };
    };
    if (parsed.schema !== 'physproof-soc-manifest/v1') {
      return jsonResponse({ error: 'invalid_soc_manifest_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('soc/manifest.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    const summary = [
      'manifest_updated soc/manifest.json',
      parsed.version ? `v${parsed.version}` : '',
      parsed.axiom_audit?.theorem_count ? `${parsed.axiom_audit.theorem_count} kernel thms` : '',
      parsed.mutant_kill_feed?.total_count
        ? `${parsed.mutant_kill_feed.killed_count}/${parsed.mutant_kill_feed.total_count} mutants killed`
        : '',
      parsed.eda?.yosys_equiv?.status ? `equiv=${parsed.eda.yosys_equiv.status}` : '',
      parsed.eda?.yosys_ecp5?.status ? `ecp5=${parsed.eda.yosys_ecp5.status}` : '',
    ]
      .filter(Boolean)
      .join(' · ');
    ctx.waitUntil(
      Promise.all([
        purgeEdgeCache(url.origin, ['/soc.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]),
        env.LIVE_TRACE.getByName('soc')
          .ingest({
            session_id: 'physproof-soc-sync',
            active: true,
            active_module: 'PhysProofSoC.RefinementProof',
            model: 'PhysProof-SoC CI',
            events: [{ kind: 'lean', module: 'PhysProofSoC.RefinementProof', text: summary }],
          })
          .catch((err) => console.error(JSON.stringify({ event: 'soc_sync_notify_err', error: String(err) }))),
      ])
    );
    return jsonResponse({ ok: true, file: 'soc/manifest.json', bytes: text.length, crc32: crc });
  }

  if (target === 'soc/soc.wasm') {
    const buf = await request.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const wasmErr = validateWasmMagicWasm(u8);
    if (u8.byteLength < 64 || u8.byteLength > 512 * 1024 || wasmErr !== 0) {
      return jsonResponse({ error: 'invalid_soc_wasm', code: wasmErr }, 400);
    }
    const crc = crc32HexWasm(u8);
    await env.CORPUS_R2.put('soc/soc.wasm', buf, {
      httpMetadata: { contentType: 'application/wasm' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/soc.wasm', `/soc.wasm?v=${ASSET_REV}`]));
    return jsonResponse({ ok: true, file: 'soc/soc.wasm', bytes: buf.byteLength, crc32: crc });
  }

  if (target === 'soc/soc-die.bin') {
    const buf = await request.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const pplsErr = validatePplsWasm(u8);
    if (u8.byteLength > 16 * 1024 * 1024 || pplsErr !== 0) {
      return jsonResponse({ error: 'invalid_ppls_binary', code: pplsErr }, 400);
    }
    const crc = crc32HexWasm(u8);
    await env.CORPUS_R2.put('soc/soc-die.bin', buf, {
      httpMetadata: { contentType: 'application/octet-stream' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/soc-die.bin']));
    return jsonResponse({ ok: true, file: 'soc/soc-die.bin', bytes: buf.byteLength, crc32: crc });
  }

  if (target === 'tags.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; count?: number };
    if (parsed.schema !== 'ppl-tags-v1') {
      return jsonResponse({ error: 'invalid_tags_schema' }, 400);
    }
    await env.CORPUS_R2.put('head/tags.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/tags.json', '/llms-full.txt']));
    return jsonResponse({ ok: true, file: 'tags.json', count: parsed.count ?? 0, bytes: text.length });
  }

  if (target === 'env-manifest.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; leanVersion?: string };
    if (
      parsed.schema !== 'ppl-env-manifest-v1' &&
      parsed.schema !== 'ppl-env-manifest-v2' &&
      !parsed.leanVersion
    ) {
      return jsonResponse({ error: 'invalid_env_manifest_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/env-manifest.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/env-manifest.json']));
    return jsonResponse({ ok: true, file: 'env-manifest.json', bytes: text.length, crc32: crc });
  }

  if (target === 'chronicle.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; milestones?: unknown[] };
    if (parsed.schema !== 'ppl-chronicle-v1' || !Array.isArray(parsed.milestones)) {
      return jsonResponse({ error: 'invalid_chronicle_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/chronicle.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/chronicle.json', '/llms-full.txt', ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]));
    return jsonResponse({
      ok: true,
      file: 'chronicle.json',
      milestones: parsed.milestones.length,
      bytes: text.length,
      crc32: crc,
    });
  }

  if (target === 'history.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; points?: unknown[] };
    if (parsed.schema !== 'ppl-history-v1' || !Array.isArray(parsed.points)) {
      return jsonResponse({ error: 'invalid_history_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/history.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/history.json']));
    return jsonResponse({
      ok: true,
      file: 'history.json',
      points: parsed.points.length,
      bytes: text.length,
      crc32: crc,
    });
  }

  if (target && /^dossiers\/[a-zA-Z0-9_-]{1,64}\.json$/.test(target)) {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; area_slug?: string; modules?: Record<string, unknown> };
    if (parsed.schema !== 'ppl-dossier-shard-v2' || typeof parsed.modules !== 'object' || !parsed.modules) {
      return jsonResponse({ error: 'invalid_dossier_shard_schema' }, 400);
    }
    const slug = target.slice('dossiers/'.length, -'.json'.length);
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put(`head/dossiers/${slug}.json`, text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, [`/dossier-${slug}.json`]));
    return jsonResponse({
      ok: true,
      file: target,
      area: slug,
      module_count: Object.keys(parsed.modules).length,
      bytes: text.length,
      crc32: crc,
    });
  }

  if (target === 'meta.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; head_sha?: string };
    if ((parsed.schema !== 'ppl3' && parsed.schema !== 'ppl2') || !parsed.head_sha) {
      return jsonResponse({ error: 'invalid_meta_schema' }, 400);
    }
    await env.CORPUS_R2.put('head/meta.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    ctx.waitUntil(
      purgeEdgeCache(url.origin, ['/meta.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH])
    );
    return jsonResponse({ ok: true, file: 'meta.json', head_sha: parsed.head_sha });
  }

  return jsonResponse({ error: 'invalid_file_param' }, 400);
}

async function dispatchFetch(
  request: Request,
  url: URL,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const { pathname } = url;

  // Agent Discovery endpoints (/.well-known/*, /openapi.json, /sitemap.xml) on both primary & MCP hosts
  const discoveryRes = await handleDiscoveryRoute(pathname, request, env);
  if (discoveryRes) return discoveryRes;

  // Strictly Read-Only Stateless Streamable HTTP Remote MCP Server (/mcp & https://mcp.physproof.thisness.us/)
  if (
    pathname === '/mcp' ||
    pathname === '/mcp/' ||
    (url.hostname === 'mcp.physproof.thisness.us' && (pathname === '/' || pathname === ''))
  ) {
    return handleMcpRequest(request, env);
  }

  // Open read-only CORS preflight for public GET/HEAD data & discovery endpoints
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: { ...READONLY_CORS_HEADERS, 'Access-Control-Max-Age': '86400' },
    });
  }

  if (pathname === '/llms-full.txt') {
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      `${url.origin}/llms-full.txt`,
      request,
      ctx,
      () => handleLlmsFullText(request, env),
      bypass
    );
  }

  if (pathname === '/meta.json') {
    return handleMetaManifest(request, env, ctx);
  }

  if (pathname === '/physproof.bin') {
    return handleBinaryCorpus(request, env, ctx);
  }

  if (pathname === '/graph.bin') {
    return handleGraphBinary(request, env, ctx);
  }

  if (pathname === '/tags.json') {
    return handleTagsManifest(request, env, ctx);
  }

  if (pathname === '/env-manifest.json') {
    return handleEnvManifest(request, env, ctx);
  }

  if (pathname === '/chronicle.json') {
    return handleChronicleManifest(request, env, ctx);
  }

  if (pathname === '/history.json') {
    return handleHistoryManifest(request, env, ctx);
  }

  if (pathname === '/proofs.json') {
    return handleProofsManifest(request, env, ctx);
  }

  if (pathname === '/lean-os.json') {
    return handleLeanOsManifest(request, env, ctx);
  }

  if (pathname === '/lab.json') {
    return handleLabManifest(request, env, ctx);
  }

  if (pathname === '/soc.json') {
    return handleSocManifest(request, env, ctx);
  }

  if (pathname === '/soc.wasm') {
    return handleSocWasm(request, env, ctx);
  }

  if (pathname === '/soc-die.bin') {
    return handleSocDieBinary(request, env, ctx);
  }

  const proofMatch = pathname.match(/^\/proof-([a-zA-Z0-9_-]{1,64})\.ndjson\.gz$/);
  if (proofMatch) {
    return handleProofBlob(proofMatch[1], request, env, ctx);
  }

  const dossierMatch = pathname.match(/^\/dossier-([a-zA-Z0-9_-]{1,64})\.json$/);
  if (dossierMatch) {
    return handleDossierShard(dossierMatch[1], request, env, ctx);
  }

  if (pathname === '/favicon.ico') {
    return env.ASSETS.fetch(new Request(new URL('/favicon.svg', request.url)));
  }

  // Pure Single-URL Root Multiplexer: everything lives on `/`
  if (pathname === '/' || pathname === '/index.html') {
    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      return handleRootWebSocket(request, env);
    }
    if (request.method === 'POST') {
      if (request.headers.has('X-GitHub-Event')) {
        return handleGitHubWebhook(request, env, ctx);
      }
      const op = request.headers.get('X-PhysProof-Op');
      if (op === 'ingest') {
        return handleLiveIngest(request, env, ctx);
      }
      if (op === 'telemetry-backfill') {
        return handleTelemetryBackfill(request, env);
      }
      if (op === 'archive-flush') {
        return handleArchiveFlush(request, env);
      }
      return handleTelemetryIngest(request, env, ctx);
    }
    if (request.method === 'PUT') {
      return handleSyncUpload(request, env, ctx);
    }
    if (url.searchParams.has('log')) {
      return handleLogQuery(request, env, ctx);
    }
    const rootFmt = negotiateRootFormat(request, url);
    if (rootFmt === 'markdown' || rootFmt === 'json') {
      const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
      const cachePath = rootFmt === 'markdown' ? ROOT_MD_CACHE_PATH : ROOT_JSON_CACHE_PATH;
      return withEdgeCache(
        `${url.origin}${cachePath}`,
        request,
        ctx,
        () => handleRootAgentNegotiation(rootFmt, request, env),
        bypass
      );
    }
    return handleRootHtml(request, env, ctx);
  }

  // Never redirect vulnerability scanner probe paths to `/` — reject fast with 404 before touching ASSETS
  if (isScannerProbePath(pathname)) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        ...SECURITY_HEADERS,
      },
    });
  }

  // Serve static assets (/app.css, /app.js, /telemetry.js, /*.wasm, /fonts/*, /llms.txt, /robots.txt, /control-cert.json)
  const assetRes = await env.ASSETS.fetch(request);
  if (assetRes.status !== 404) {
    if (pathname === '/llms.txt' || pathname === '/robots.txt' || pathname === '/control-cert.json') {
      return withReadonlyAgentHeaders(assetRes);
    }
    return assetRes;
  }

  // Never redirect missing static assets (.woff2, .wasm, .js, .css, .json, /fonts/*) into a 7-RPC HTML render!
  if (STATIC_EXT_RE.test(pathname) || pathname.startsWith('/fonts/') || pathname.startsWith('/data/')) {
    return new Response('Not Found', {
      status: 404,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=60',
        ...SECURITY_HEADERS,
      },
    });
  }

  // Clean redirect for any legacy subpaths back into the single root app
  if (pathname === '/live') return Response.redirect(new URL('/#live', request.url), 302);
  if (pathname === '/analytics') return Response.redirect(new URL('/#telemetry', request.url), 302);
  return Response.redirect(new URL('/', request.url), 302);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const res = await dispatchFetch(request, url, env, ctx);
    // Zero-latency passive edge telemetry for non-JS AI agents, MCP clients & external API readers.
    // Strictly gated post-routing on valid 2xx/304 responses + allowlisted routes + non-scanner paths.
    if (res.status >= 200 && (res.status < 300 || res.status === 304)) {
      maybeRecordEdgeAgent(request, url, env, ctx, res.headers.get('X-MCP-Action') || '');
    }
    return res;
  },
} satisfies ExportedHandler<Env>;
