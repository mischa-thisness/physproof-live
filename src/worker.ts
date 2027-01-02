/**
 * PhysProof Live — Pure Single-URL Bare-Metal Cloudflare Worker (with Edge Rust Wasm)
 *
 * Entire application lives directly on `https://physproof.thisness.us/`:
 * - GET / (browser)           -> HTML shell with live R2 metadata + latest Colab build + inlined Rust Wasm (1 RTT!)
 *                                + 103 Early Hints Link preload for `/physproof.bin` + full Accept-CH Client Hints
 * - GET /?log=...             -> Pure single-URL forever append-only log & archive API (JSON cursor pages or full NDJSON streams):
 *                                `log=live&room=main|lean-os`, `log=telemetry`, `log=sessions`, `log=visits`, `log=builds`, `log=archive`
 * - GET / (Upgrade: websocket)-> Multiplexed root WebSocket (`wss://physproof.thisness.us/?ch=live&room=main|lean-os` or `?ch=telemetry`)
 * - POST / (X-GitHub-Event)   -> Constant-time HMAC-SHA256 verified GitHub push sync -> repository_dispatch
 * - POST / (X-PhysProof-Op)   -> Constant-time Bearer-authenticated ingest (`ingest`), day-1 backfill (`telemetry-backfill`),
 *                                and immutable R2 archive seal (`archive-flush`) -> LiveTraceRoom + TelemetryHub + R2
 * - POST / (default JSON)     -> Passive browser/viewport/GPU telemetry -> Workers Analytics Engine + TelemetryHub DO (append-only forever) + R2 archive
 * - PUT /                     -> Constant-time Bearer-authenticated R2 publisher (`X-PhysProof-File`) validated in bare-metal `edge.wasm`
 * - GET /physproof.bin        -> R2 live PPL3 packed binary (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`)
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
  TDM_RESERVATION_HEADER,
  X_ROBOTS_TAG_HEADER,
  buildLiveStatusSnapshot,
  buildTelemetrySummarySnapshot,
  handleDiscoveryRoute,
  handleLlmsFullText,
  handleMcpRequest,
  handleRootAgentNegotiation,
  libraryHasArea,
  negotiateRootFormat,
  readEngineDecodedData,
} from './agent_interop';
import { isScannerProbePath } from './actor_classify';
import { produceBinaryCorpusResponse, resolveCorpusDeltaRequest } from './corpus_delta';
import {
  processLabPiManifestPut,
  processLabSiliconManifestPut,
  processLabZetaManifestPut,
} from './lab_manifest_guard';
import {
  authorizeSyncPutTarget,
  isMetalStatusTarget as isMetalStatusTargetName,
  metalStatusFeedLine,
  validateMetalStatusPayload,
} from './metal_status_policy';
import {
  crc32HexWasm,
  validatePpl2Wasm,
  validatePpleWasm,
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
import { SSR_TOKEN_RE, ssrInjectHeaderMetrics } from './ssr_hydrate';
import {
  buildSourceJsonResponse,
  buildSourceRefCandidates,
  fetchAllowlistedSource,
  isAllowedSourceSha,
  isValidSourcePath,
  resolveSourceRepo,
} from './source_registry';

export { LiveTraceRoom, TelemetryHub };
void SSR_TOKEN_RE;

const ASSET_REV = '0.19.175';
const ROOT_CACHE_PATH = '/__edge_root_v309';
const ROOT_MD_CACHE_PATH = '/__edge_root_md_v61';
const ROOT_JSON_CACHE_PATH = '/__edge_root_json_v61';

const DO_TIMEOUT = Symbol('do_timeout');
const MAX_R2_CHUNKS_PER_REQ = 450;
const ALLOWED_ROOMS = new Set(['main', 'lean-os', 'soc', 'control', 'engine', 'lab'] as const);
type AllowedRoom = 'main' | 'lean-os' | 'soc' | 'control' | 'engine' | 'lab';
const MAX_INGEST_BYTES = 256 * 1024;
const MAX_INGEST_ROWS = 100;
const TEL_BEACON_BURST_WINDOW_MS = 30_000;
const TEL_BEACON_BURST_MAX = 24;
const TEL_GLOBAL_WINDOW_MS = 10_000;
const TEL_GLOBAL_NEW_SID_MAX = 60;

// Anyone can post telemetry, and every field stays in the session row that the dashboard loads 500 of. So only the
// fields that public/telemetry.js sends are kept, and long texts are cut: a row stays small whatever is posted.
const TEL_TEXT_MAX = 256;
const TEL_LIST_MAX = 32;
const TEL_LIST_TEXT_MAX = 128;
const TEL_FIELDS: Record<'text' | 'number' | 'flag' | 'list', Set<string>> = {
  text: new Set([
    'path', 'formFactor', 'orientation', 'colorGamut', 'pointer', 'hover', 'colorScheme', 'browser', 'browserVersion',
    'engine', 'os', 'osVersion', 'cpuArch', 'bitness', 'deviceModel', 'ua', 'lang', 'tz', 'gpuVendor', 'gpuArch',
    'gpuDevice', 'gpuDesc', 'glRenderer', 'glVendor', 'netType', 'navProto', 'httpMethod',
  ]),
  number: new Set([
    'ts', 'vw', 'vh', 'physW', 'physH', 'outerW', 'outerH', 'screenW', 'screenH', 'availW', 'availH', 'visualVw',
    'visualVh', 'pinchScale', 'dpr', 'hz', 'colorDepth', 'maxTouchPoints', 'cores', 'ramGB', 'gpuMaxBufMB', 'gpuInitMs',
    'glMaxTex', 'storageQuotaGB', 'netRttMs', 'netDownlinkMbps', 'ttfbMs', 'dnsMs', 'tlsMs', 'domInteractiveMs',
    'fullLoadMs', 'transferBytes', 'coldBootMs', 'wasmComputeMs', 'wasmBytes', 'wasmSearchUs', 'fcpMs', 'lcpMs', 'cls',
    'inpMs', 'loafCount', 'heapMB', 'resizeCount',
  ]),
  flag: new Set([
    'hdr', 'reducedMotion', 'mobile', 'webgpu', 'gpuSubgroups', 'gpuF16', 'webgl2', 'wasmSimd', 'sharedArrayBuffer',
    'offscreenCanvas', 'webTransport', 'saveData', 'webdriver', 'webmcp',
  ]),
  list: new Set(['fontsLoaded', 'automationHints', 'endpoints']),
};

/** Cuts a text and blanks control characters and broken pairs, which take six bytes each in JSON. */
function telText(value: string, max: number): string {
  return value.slice(0, max).replace(/[\p{Cc}\p{Cs}]/gu, ' ');
}

/** The known fields of a posted telemetry message that have the right type, without `sid` and `kind`. */
function knownTelemetryFields(posted: Record<string, unknown>): Partial<ClientTelemetryPayload> {
  const known: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(posted)) {
    if (typeof value === 'string' && TEL_FIELDS.text.has(name)) known[name] = telText(value, TEL_TEXT_MAX);
    else if (typeof value === 'number' && TEL_FIELDS.number.has(name)) known[name] = value;
    else if (typeof value === 'boolean' && TEL_FIELDS.flag.has(name)) known[name] = value;
    else if (Array.isArray(value) && TEL_FIELDS.list.has(name)) {
      known[name] = value
        .filter((item): item is string => typeof item === 'string')
        .slice(0, TEL_LIST_MAX)
        .map((item) => telText(item, TEL_LIST_TEXT_MAX));
    }
  }
  return known;
}

const telBeaconBurst = new Map<string, { winStart: number; count: number }>();
let telGlobalWinStart = 0;
let telGlobalNewSids = 0;

const EARLY_HINTS_LINK = [
  `</app.css?v=${ASSET_REV}>; rel=preload; as=style`,
  '</fonts/google-sans-code-latin.woff2>; rel=preload; as=font; type=font/woff2; crossorigin',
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
  const inm = request.headers.get('If-None-Match');
  const etagMatches = (respHeaders: Headers): boolean => {
    if (!inm) return false;
    const etag = respHeaders.get('ETag');
    if (!etag) return false;
    const norm = (s: string) => s.trim().replace(/^W\//, '');
    const target = norm(etag);
    return inm === '*' || inm.split(',').some((t) => norm(t) === target);
  };
  if (cache) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const h = new Headers(hit.headers);
        h.set('X-Edge-Cache', 'HIT');
        if (etagMatches(h)) {
          return new Response(null, { status: 304, headers: h });
        }
        return new Response(request.method === 'HEAD' ? null : hit.body, {
          status: hit.status,
          headers: h,
        });
      }
    } catch (_) {}
  }

  const res = await producer();
  const resCc = (res.headers.get('Cache-Control') || '').toLowerCase();
  const cacheable = cache && res.status === 200 && !resCc.includes('no-store') && !resCc.includes('private');
  if (cacheable) {
    const h = new Headers(res.headers);
    h.set('X-Edge-Cache', 'MISS');
    if (request.method === 'HEAD') {
      const toStore = new Response(res.body, { status: 200, headers: h });
      ctx.waitUntil(cache.put(cacheKey, toStore).catch(() => {}));
      return new Response(null, { status: etagMatches(h) ? 304 : 200, headers: h });
    }
    const toStore = new Response(res.clone().body, { status: 200, headers: h });
    ctx.waitUntil(cache.put(cacheKey, toStore).catch(() => {}));
    if (etagMatches(h)) {
      return new Response(null, { status: 304, headers: h });
    }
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
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self' wss:; img-src 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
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
  'TDM-Reservation': TDM_RESERVATION_HEADER,
  'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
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

function resolveAllowedRoom(raw: string | null): AllowedRoom | null {
  if (raw === null || raw === '') return 'main';
  const cleaned = raw.trim();
  return ALLOWED_ROOMS.has(cleaned as AllowedRoom) ? (cleaned as AllowedRoom) : null;
}

function sanitizeRoom(raw: string | null): AllowedRoom {
  return resolveAllowedRoom(raw) ?? 'main';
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
  '/agent-prompt.txt',
  '/server.json',
  '/ai.txt',
  '/openapi.json',
  '/robots.txt',
  '/sitemap.xml',
  '/meta.json',
  '/epistemic-manifest.json',
  '/ro-crate-metadata.json',
  '/datasets.json',
  '/rlvr-dossiers.jsonl',
  '/soc.json',
  '/metal-status.json',
  '/noetheron-fixtures.json',
  '/lean-os.json',
  '/forge-status.json',
  '/bench-v1.json',
  '/proofs.json',
  '/proof-checks.json',
  '/tags.json',
  '/env-manifest.json',
  '/grad-frontier.json',
  '/counts.json',
  '/citation-lock.json',
  '/chronicle.json',
  '/history.json',
  '/changes.json',
  '/feed.xml',
  '/CITATION.cff',
  '/formalization.yaml',
  '/control-cert.json',
  '/phase2-controllers.json',
  '/splitk-empirical.json',
  '/tours.json',
  '/exhibits.json',
  '/lab.json',
  '/lab-pi.json',
  '/lab-quest.json',
  '/lab-silicon.json',
  '/lab-sweep.json',
  '/lab-magic.json',
  '/lab-ym.json',
  '/lab-chain.json',
  '/lab-zeta.json',
  '/lab-v2.json',
  '/lab-omnibus.json',
  '/lab-campaigns.json',
  '/live-stories.json',
  '/live-journal.json',
  '/live-pictures.json',
  '/build-profile.json',
  '/engine.bin',
  '/engine.json',
  '/physproof.bin',
  '/vendor.bin',
  '/graph.bin',
  '/pci-simplex.bin',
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
  if (/^\/plain-[a-zA-Z0-9_-]{1,64}\.json$/.test(pathname)) return true;
  if (/^\/proof-[a-zA-Z0-9_-]{1,64}\.ndjson\.gz$/.test(pathname)) return true;
  if (/^\/papers\/[a-zA-Z0-9._-]{1,80}\.(?:pdf|zip)$/.test(pathname)) return true;
  if (/^\/engine-nodes-[0-9]{1,8}\.bin$/.test(pathname)) return true;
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
  if (pathname === '/' && searchParams.has('src')) {
    const repo = (searchParams.get('repo') || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24);
    return repo ? `/?src&repo=${repo}` : '/?src';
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
  const safeMcpToken = /^(?:tool|res|method|prompt):[a-zA-Z0-9_/:.-]{1,64}$/.test(firstMcpToken)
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

  // Group multi-endpoint agent runs per hour. No IP address is stored; the record holds location and network provider.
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
  if (!expected) return false;
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token) return false;
  return constantTimeEqual(token, expected);
}

async function requireIngestBearer(
  request: Request,
  env: Env,
  room: AllowedRoom = 'main'
): Promise<Response | null> {
  const envMap = env as unknown as Record<string, string | undefined>;
  const isEngine = room === 'engine';
  const expected = isEngine ? envMap.ENGINE_INGEST_TOKEN : envMap.LIVE_INGEST_TOKEN;
  if (!expected) {
    return jsonResponse(
      { error: isEngine ? 'engine_ingest_token_not_configured' : 'live_ingest_token_not_configured' },
      503
    );
  }
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !(await constantTimeEqual(token, expected))) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }
  return null;
}

function decodeHexOrBase64Bytes(raw: string, expectedLen: number): Uint8Array<ArrayBuffer> | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.length === expectedLen * 2 && /^[0-9a-f]+$/i.test(s)) {
    const out = new Uint8Array(new ArrayBuffer(expectedLen));
    for (let i = 0; i < expectedLen; i++) {
      out[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  try {
    const norm = s.replace(/-/g, '+').replace(/_/g, '/');
    const pad = norm.length % 4 === 0 ? norm : norm + '='.repeat(4 - (norm.length % 4));
    const bin = atob(pad);
    const out = new Uint8Array(new ArrayBuffer(bin.length));
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    // Support 44-byte SPKI DER Ed25519 public key (RFC 8410) when expectedLen === 32
    if (expectedLen === 32 && out.byteLength === 44 && out[0] === 0x30 && out[1] === 0x2a && out[11] === 0x00) {
      return out.slice(12);
    }
    return out.byteLength === expectedLen ? out : null;
  } catch (_) {
    return null;
  }
}

async function verifyEd25519PpleSignature(
  pubKeyRaw: string,
  sigRaw: string,
  payload: Uint8Array<ArrayBuffer>
): Promise<boolean> {
  const pubBytes = decodeHexOrBase64Bytes(pubKeyRaw, 32);
  const sigBytes = decodeHexOrBase64Bytes(sigRaw, 64);
  if (!pubBytes || !sigBytes) return false;
  try {
    const key = await crypto.subtle.importKey('raw', pubBytes, 'Ed25519', false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, sigBytes, payload);
  } catch (_) {
    return false;
  }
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
    pillar_tags?: number;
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
    project_loc?: number;
    project_decls?: number;
    project_theorems?: number;
    vendored_modules?: number;
  };
}

// SSR header/HUD single-pass token hydration lives in `./ssr_hydrate.ts` (backed by `edge.wasm`).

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
      const [
        htmlRes,
        wasmRes,
        metaPack,
        liveState,
        liveBuild,
        liveModules,
        leanOsState,
        leanOsBuild,
        socState,
      ] = await Promise.all([
        env.ASSETS.fetch(new Request(new URL('/index.html', request.url))),
        env.ASSETS.fetch(new Request(new URL('/physproof.wasm', request.url))),
        readLiveMeta(request, env),
        withTimeout(liveStub.getStatus(), 350, null),
        withTimeout(liveStub.getBuildHeader(), 350, DO_TIMEOUT),
        typeof liveStub.getActiveModules === 'function'
          ? withTimeout(liveStub.getActiveModules(64), 350, [])
          : Promise.resolve([]),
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

      if (!htmlRes.ok || !wasmRes.ok) {
        return new Response('upstream_asset_unavailable', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS },
        });
      }
      const doDegraded = liveState === null || liveBuild === DO_TIMEOUT || leanOsState === null || socState === null;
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
          liveModules: Array.isArray(liveModules) ? liveModules : [],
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
        ASSET_REV,
        `<script id="ppl-boot" type="application/json">${bootPayload}</script>`
      );

      const headers = new Headers(htmlRes.headers);
      headers.set('Content-Type', 'text/html; charset=utf-8');
      headers.set(
        'Cache-Control',
        doDegraded ? 'no-store' : 'public, max-age=15, s-maxage=120, stale-while-revalidate=600'
      );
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
        const snap = await buildLiveStatusSnapshot(env, url.origin);
        const roomsObj = (snap as { rooms?: Record<string, { status?: unknown } | null> })?.rooms || {};
        const degraded =
          !roomsObj.main ||
          roomsObj.main.status === null ||
          !roomsObj['lean-os'] ||
          roomsObj['lean-os'].status === null ||
          !roomsObj.soc ||
          roomsObj.soc.status === null ||
          !roomsObj.lab ||
          roomsObj.lab.status === null;
        return readonlyJsonResponse(snap, 200, {
          'Cache-Control': degraded ? 'no-store' : 'public, max-age=5, s-maxage=10, stale-while-revalidate=60',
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
        const isErr = Boolean(snap && typeof snap === 'object' && 'error' in (snap as Record<string, unknown>));
        return readonlyJsonResponse(snap, isErr ? 503 : 200, {
          'Cache-Control': isErr ? 'no-store' : 'public, max-age=5, s-maxage=10, stale-while-revalidate=60',
        });
      },
      bypass
    );
  }

  if (logType === 'live') {
    const room = resolveAllowedRoom(url.searchParams.get('room'));
    if (!room) return readonlyJsonResponse({ error: 'invalid_room' }, 400);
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
            if (closed) {
              cleanup(); // The reader left while the socket was being opened, so nothing else would close it.
              return;
            }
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
    const filterKind = url.searchParams.get('kind') || undefined;
    const filterModule = url.searchParams.get('module') || undefined;
    const filterQuery = url.searchParams.get('q') || url.searchParams.get('query') || undefined;
    const filterSinceTs = parseOptionalInt(url.searchParams.get('since_ts'));

    if (format === 'ndjson') {
      // Optional bounded NDJSON sample when caller explicitly specifies &limit=N (or filters);
      // omitting &limit= preserves the exact full-history zero-copy R2 forever export from #1.
      if (
        (typeof limit === 'number' && limit > 0) ||
        filterKind ||
        filterModule ||
        filterQuery ||
        filterSinceTs
      ) {
        const boundedLim = Math.max(1, Math.min(2000, limit ?? 200));
        const page = await stub.getEventsPage({
          before_seq: beforeSeq,
          after_seq: afterSeq,
          limit: boundedLim,
          kind: filterKind,
          module_prefix: filterModule,
          query: filterQuery,
          since_ts: filterSinceTs,
        });
        const body = page.events.length
          ? page.events.map((e) => JSON.stringify(e)).join('\n') + '\n'
          : '';
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Content-Disposition': `inline; filename="physproof-live-${room}-sample.ndjson"`,
            'Cache-Control': 'no-store',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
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
    const page = await stub.getEventsPage({
      before_seq: beforeSeq,
      after_seq: afterSeq,
      limit,
      kind: filterKind,
      module_prefix: filterModule,
      query: filterQuery,
      since_ts: filterSinceTs,
    });
    return readonlyJsonResponse({ room, ...page }, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'telemetry') {
    const stub = env.TELEMETRY_HUB.getByName('global');
    const includePayload = url.searchParams.get('include_payload') === '1' || format === 'ndjson';
    if (format === 'ndjson') {
      // Bounded NDJSON sample fast-path when caller specifies &limit=N (mirrors log=live);
      // omitting &limit= preserves the exact full-history zero-copy R2 forever export from #1.
      if (typeof limit === 'number' && limit > 0) {
        const boundedLim = Math.max(1, Math.min(2000, limit));
        const page = await stub.getEventsPage({
          before_seq: beforeSeq,
          after_seq: afterSeq,
          limit: boundedLim,
          include_payload: true,
        });
        const body = page.events.length
          ? page.events.map((e) => JSON.stringify(e)).join('\n') + '\n'
          : '';
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Content-Disposition': 'inline; filename="physproof-telemetry-events-sample.ndjson"',
            'Cache-Control': 'no-store',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
      const enc = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let cursor = afterSeq ?? 0;
          try {
            // Zero-copy R2 archive fast path when exporting from #1: stream 10k-event rollups first,
            // then remaining 500-event raw chunks capped at MAX_R2_CHUNKS_PER_REQ so Worker subrequests stay <<1,000.
            let subreqsUsed = 0;
            if (cursor === 0) {
              let partialObjectEmitted = false;
              try {
                const mObj = await env.CORPUS_R2.get('archive/telemetry/manifest.json');
                subreqsUsed += 1;
                if (mObj) {
                  const manifest = (await mObj.json()) as ArchiveManifest;
                  let r2Gets = 0;
                  if (Array.isArray(manifest?.rollups) && manifest.rollups.length > 0) {
                    const sortedRollups = manifest.rollups
                      .slice()
                      .sort((a, b) => a.min_seq - b.min_seq);
                    for (const r of sortedRollups) {
                      if (r.max_seq <= cursor) continue;
                      if (r.min_seq <= cursor) break;
                      if (r2Gets >= MAX_R2_CHUNKS_PER_REQ) break;
                      r2Gets += 1;
                      subreqsUsed += 1;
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
                      if (ch.min_seq <= cursor) break;
                      if (r2Gets >= MAX_R2_CHUNKS_PER_REQ) break;
                      r2Gets += 1;
                      subreqsUsed += 1;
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
            while (subreqsUsed < 900) {
              subreqsUsed += 1;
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
      query: url.searchParams.get('q')?.trim() || undefined,
    });
    return readonlyJsonResponse(page, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'visits') {
    const stub = env.TELEMETRY_HUB.getByName('global');
    const page = await stub.getVisitsPage({ before_seq: beforeSeq, after_seq: afterSeq, limit });
    return readonlyJsonResponse(page, 200, { 'Cache-Control': 'no-store' });
  }

  if (logType === 'sessions') {
    const stub = env.TELEMETRY_HUB.getByName('global');
    const offset = parseOptionalInt(url.searchParams.get('offset')) ?? 0;
    if (format === 'ndjson') {
      if (typeof limit === 'number' && limit > 0) {
        const boundedLim = Math.max(1, Math.min(2000, limit));
        const page = await stub.getSessionsPage({ limit: boundedLim, offset });
        const body = page.sessions.length
          ? page.sessions.map((row) => JSON.stringify(row)).join('\n') + '\n'
          : '';
        return new Response(body, {
          status: 200,
          headers: {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Content-Disposition': 'inline; filename="physproof-telemetry-sessions-sample.ndjson"',
            'Cache-Control': 'no-store',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
      const enc = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          let afterTs = 0;
          let afterSid = '';
          let subreqs = 0;
          try {
            while (subreqs < 900) {
              subreqs += 1;
              const page = await stub.getSessionsKeysetPage({
                limit: 500,
                after_last_seen: afterTs,
                after_sid: afterSid,
              });
              if (!page.sessions.length) break;
              const chunk = page.sessions.map((row) => JSON.stringify(row)).join('\n') + '\n';
              controller.enqueue(enc.encode(chunk));
              afterTs = page.next_last_seen;
              afterSid = page.next_sid;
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
    const room = resolveAllowedRoom(url.searchParams.get('room'));
    if (!room) return readonlyJsonResponse({ error: 'invalid_room' }, 400);
    const runId = (url.searchParams.get('run_id') || '').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 96);
    const wantFull = url.searchParams.get('full') === '1';
    const stub = env.LIVE_TRACE.getByName(room);
    if (runId) {
      const snap = await stub.getBuildSnapshot(runId, { full: wantFull });
      if (snap) return readonlyJsonResponse({ room, build: snap }, 200, { 'Cache-Control': 'no-store' });
      const r2Obj = await env.CORPUS_R2.get(`archive/builds/${room}/${runId}.json`);
      if (r2Obj) {
        const build = await r2Obj.json();
        return readonlyJsonResponse({ room, build }, 200, { 'Cache-Control': 'public, max-age=300' });
      }
      return readonlyJsonResponse({ error: 'build_run_not_found' }, 404);
    }
    const offset = parseOptionalInt(url.searchParams.get('offset')) ?? 0;
    const [page, latest] = await Promise.all([
      stub.getBuildRunsPage({ limit, offset }),
      offset > 0 ? null : stub.getBuildSnapshot(), // hundreds of KB, and the first page has it
    ]);
    return readonlyJsonResponse(
      {
        room,
        total_runs: page.total_runs,
        offset: page.offset,
        has_more: page.has_more,
        runs: page.runs,
        latest,
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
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
    const forceSync =
      url.searchParams.get('sync') === '1' && (await isAuthorizedSyncBypass(request, env));
    // Public GET /?log=archive is strictly read-only; seal/backfill runs ONLY on authorized ?sync=1 (or POST archive-flush).
    if (forceSync) {
      await Promise.all([
        env.LIVE_TRACE.getByName('main').syncArchiveToR2('main', true),
        env.LIVE_TRACE.getByName('lean-os').syncArchiveToR2('lean-os', true),
        env.LIVE_TRACE.getByName('soc').syncArchiveToR2('soc', true),
        env.LIVE_TRACE.getByName('control').syncArchiveToR2('control', true),
        env.LIVE_TRACE.getByName('engine').syncArchiveToR2('engine', true),
        env.LIVE_TRACE.getByName('lab').syncArchiveToR2('lab', true),
        env.TELEMETRY_HUB.getByName('global').ensureInitialBackfillAndArchive(),
      ]);
    }
    const [mainManifest, leanOsManifest, socManifest, controlManifest, engineManifest, labManifest, telemetryManifest] =
      await Promise.all([
        readJson('archive/live/main/manifest.json'),
        readJson('archive/live/lean-os/manifest.json'),
        readJson('archive/live/soc/manifest.json'),
        readJson('archive/live/control/manifest.json'),
        readJson('archive/live/engine/manifest.json'),
        readJson('archive/live/lab/manifest.json'),
        readJson('archive/telemetry/manifest.json'),
      ]);
    return readonlyJsonResponse(
      {
        retention: 'forever',
        storage: 'Cloudflare Durable Objects SQLite (append-only) + R2 immutable SHA-256 chained CRC32 NDJSON archive',
        manifests: {
          live_main: mainManifest,
          live_lean_os: leanOsManifest,
          live_soc: socManifest,
          live_control: controlManifest,
          live_engine: engineManifest,
          live_lab: labManifest,
          telemetry: telemetryManifest,
        },
      },
      200,
      { 'Cache-Control': 'no-store' }
    );
  }

  return readonlyJsonResponse({ error: 'unknown_log_type' }, 400);
}

/**
 * Pure single-URL Lean/Verilog/Rust/Markdown/Metadata source proxy (`GET /?src=...&repo=...&sha=...`).
 * Strictly allowlisted across all 17 public PhysProof + pinned Lean 4 / Mathlib / leanprover-community /
 * TauCeti / nanoda_lib repositories with Cloudflare Edge Caching so our in-app Lean 4, Markdown & Glossary
 * viewers stay 100% CSP `connect-src 'self'`.
 */
async function handleSourceQuery(
  request: Request,
  _env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const rawPath = (url.searchParams.get('src') || '').replace(/^\/+/, '');
  const repoParam = (url.searchParams.get('repo') || 'physproof').trim().toLowerCase();
  const shaParam = (url.searchParams.get('sha') || '').trim();

  const baseHeaders = { ...SECURITY_HEADERS, ...READONLY_AGENT_HEADERS };

  const repoSpec = resolveSourceRepo(repoParam);
  if (!repoSpec) {
    const knownDefault = repoParam === 'system' ? 'physproof-system' : repoParam === 'live' ? 'physproof-live' : 'PhysProof';
    return buildSourceJsonResponse({ ok: false, error: 'invalid_repo', default_repo: knownDefault }, 400, baseHeaders);
  }
  if (!rawPath || rawPath.includes('..') || !isValidSourcePath(rawPath, repoSpec)) {
    return buildSourceJsonResponse({ ok: false, error: 'invalid_source_path' }, 400, baseHeaders);
  }
  if (!isAllowedSourceSha(repoSpec, shaParam)) {
    return buildSourceJsonResponse({ ok: false, error: 'invalid_sha' }, 400, baseHeaders);
  }
  const cacheRef = buildSourceRefCandidates(repoSpec, shaParam)[0] || repoSpec.pinnedRef;
  const cacheUrl = `${url.origin}/__edge_src_v3?repo=${encodeURIComponent(repoSpec.fullName)}&ref=${encodeURIComponent(cacheRef)}&sha=${encodeURIComponent(shaParam)}&path=${encodeURIComponent(rawPath)}`;

  return withEdgeCache(cacheUrl, request, ctx, async () => {
    const out = await fetchAllowlistedSource({
      rawPath,
      repoParam: repoSpec.id,
      shaParam,
      userAgent: `physproof-live/${ASSET_REV} (+https://physproof.thisness.us)`,
      signal: AbortSignal.timeout(8000),
    });
    if (!out.ok) {
      return buildSourceJsonResponse(
        { ok: false, error: out.error, repo: out.repo, ref: out.ref, path: out.path },
        out.status,
        { ...baseHeaders, 'Cache-Control': out.status === 404 ? 'public, max-age=60' : 'no-store' }
      );
    }
    const isImmutableCommit = /^[0-9a-f]{40}$/i.test(out.ref) || /^v\d+\.\d+\.\d+$/i.test(out.ref);
    const cacheHdr = isImmutableCommit
      ? 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800'
      : 'public, max-age=300, s-maxage=900, stale-while-revalidate=86400';
    return buildSourceJsonResponse(out, 200, { ...baseHeaders, 'Cache-Control': cacheHdr });
  });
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
  const { dictHex, deltaEnc, cacheUrl } = resolveCorpusDeltaRequest(request, url.origin);
  return withEdgeCache(cacheUrl, request, ctx, async () =>
    produceBinaryCorpusResponse({
      request,
      dictHex,
      deltaEnc,
      getR2: (k) => env.CORPUS_R2.get(k),
      fetchFallbackAsset: () => env.ASSETS.fetch(new Request(new URL('/data/physproof.bin', request.url))),
      securityHeaders: SECURITY_HEADERS,
      readonlyAgentHeaders: READONLY_AGENT_HEADERS,
      withReadonlyAgentHeaders,
    })
  );
}

async function handleVendorBinary(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  return withEdgeCache(`${url.origin}/vendor.bin`, request, ctx, async () => {
    try {
      const obj = await env.CORPUS_R2.get('head/vendor.bin');
      if (obj) {
        return new Response(obj.body, {
          status: 200,
          headers: {
            'Content-Type': 'application/x-protobuf',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            'Use-As-Dictionary': 'match="/vendor.bin"',
            ETag: obj.httpEtag,
            'X-Corpus-Source': 'r2',
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      }
    } catch (err) {
      console.error(JSON.stringify({ event: 'r2_vendor_bin_fallback', error: String(err) }));
    }

    const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/vendor.bin', request.url)));
    return withReadonlyAgentHeaders(assetRes, {
      'Content-Type': 'application/x-protobuf',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
      'Use-As-Dictionary': 'match="/vendor.bin"',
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
      {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
        'X-Corpus-Source': 'assets',
      }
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
    if (assetRes.status !== 404) {
      return withReadonlyAgentHeaders(assetRes, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
        'X-Corpus-Source': 'assets',
      });
    }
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
      const notFound = () => readonlyJsonResponse({ error: 'dossier_shard_not_found', area: safe }, 404, { 'Cache-Control': 'public, max-age=60' });
      if (!(await libraryHasArea(env, request, safe))) return notFound();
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
      return notFound();
    },
    bypass
  );
}

async function handlePlainShard(
  areaSlug: string,
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const safe = areaSlug.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safe) return readonlyJsonResponse({ error: 'invalid_plain_area' }, 400);
  const url = new URL(request.url);
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/plain-${safe}.json`,
    request,
    ctx,
    async () => {
      const notFound = () => readonlyJsonResponse({ error: 'plain_shard_not_found', area: safe }, 404, { 'Cache-Control': 'public, max-age=60' });
      if (!(await libraryHasArea(env, request, safe))) return notFound();
      const assetRes = await env.ASSETS.fetch(new Request(new URL(`/data/plain-${safe}.json`, request.url)));
      if (assetRes.status !== 404) {
        return withReadonlyAgentHeaders(assetRes, {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        });
      }
      return notFound();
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
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypass ? 'no-store' : 'public, max-age=60, stale-while-revalidate=3600',
          'X-Corpus-Source': 'assets',
        }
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
  const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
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
  }, bypass);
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
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypassCache ? 'no-store' : 'public, max-age=60, stale-while-revalidate=3600',
          'X-Corpus-Source': 'assets',
        }
      );
    },
    bypassCache
  );
}

/** Only a site release changes this file, so a stored copy could only be out of date. */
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
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL('/data/lab.json', request.url))),
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypassCache ? 'no-store' : 'public, max-age=300, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        }
      );
    },
    bypassCache
  );
}

async function handleLabPiManifest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/lab-pi.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('lab/pi-manifest.json');
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': bypassCache
                ? 'no-store'
                : 'public, max-age=120, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL('/data/lab-pi.json', request.url))),
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypassCache ? 'no-store' : 'public, max-age=120, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        }
      );
    },
    bypassCache
  );
}

async function handleLabShardJson(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  routePath: string,
  r2Key: string | null, // null: only a site release changes this file
  assetFallbackPath: string
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}${routePath}`,
    request,
    ctx,
    async () => {
      try {
        const obj = r2Key ? await env.CORPUS_R2.get(r2Key) : null;
        if (obj) {
          return new Response(obj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': bypassCache
                ? 'no-store'
                : 'public, max-age=120, stale-while-revalidate=86400',
              ETag: obj.httpEtag,
              'X-Corpus-Source': 'r2',
              ...SECURITY_HEADERS,
              ...READONLY_AGENT_HEADERS,
            },
          });
        }
      } catch (_) {}
      return withReadonlyAgentHeaders(
        await env.ASSETS.fetch(new Request(new URL(assetFallbackPath, request.url))),
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypassCache ? 'no-store' : 'public, max-age=120, stale-while-revalidate=86400',
          'X-Corpus-Source': 'assets',
        }
      );
    },
    bypassCache
  );
}

async function handleMetalStatus(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
  return withEdgeCache(
    `${url.origin}/metal-status.json`,
    request,
    ctx,
    async () => {
      try {
        const obj = await env.CORPUS_R2.get('head/metal-status.json');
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
        await env.ASSETS.fetch(new Request(new URL('/data/metal-status.json', request.url))),
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypassCache ? 'no-store' : 'public, max-age=60, stale-while-revalidate=3600',
          'X-Corpus-Source': 'assets',
        }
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
        {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': bypassCache ? 'no-store' : 'public, max-age=60, stale-while-revalidate=3600',
          'X-Corpus-Source': 'assets',
        }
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
  const room = resolveAllowedRoom(url.searchParams.get('room'));
  if (!room) return jsonResponse({ error: 'invalid_room' }, 400);
  return env.LIVE_TRACE.getByName(room).fetch(request);
}

async function handleLiveIngest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  let rawRoom = url.searchParams.get('room');
  if (!rawRoom) {
    const opHdr = request.headers.get('X-PhysProof-Op') || '';
    const ampIdx = opHdr.indexOf('&');
    if (ampIdx > 0) {
      const opParams = new URLSearchParams(opHdr.slice(ampIdx + 1));
      rawRoom = opParams.get('room');
    }
  }
  const room = resolveAllowedRoom(rawRoom);
  if (!room) return jsonResponse({ error: 'invalid_room' }, 400);

  const authErr = await requireIngestBearer(request, env, room);
  if (authErr) return authErr;

  const contentLen = parseInt(request.headers.get('content-length') || '0', 10);
  if (Number.isFinite(contentLen) && contentLen > MAX_INGEST_BYTES) {
    return jsonResponse({ error: 'ingest_payload_too_large', max_bytes: MAX_INGEST_BYTES }, 413);
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch (_) {
    return jsonResponse({ error: 'invalid_body' }, 400);
  }
  if (new TextEncoder().encode(rawText).byteLength > MAX_INGEST_BYTES) {
    return jsonResponse({ error: 'ingest_payload_too_large', max_bytes: MAX_INGEST_BYTES }, 413);
  }

  let batchRaw: unknown;
  try {
    batchRaw = JSON.parse(rawText);
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  if (!batchRaw || typeof batchRaw !== 'object' || Array.isArray(batchRaw)) {
    return jsonResponse({ error: 'invalid_ingest_payload' }, 400);
  }
  const batch = batchRaw as IngestBatch;

  const rowCount =
    (Array.isArray(batch.events) ? batch.events.length : 0) +
    (Array.isArray(batch.build?.samples) ? batch.build.samples.length : 0) +
    (Array.isArray(batch.build?.modules) ? batch.build.modules.length : 0);
  if (rowCount > MAX_INGEST_ROWS) {
    return jsonResponse({ error: 'ingest_too_many_rows', max_rows: MAX_INGEST_ROWS }, 413);
  }

  const roomStub = env.LIVE_TRACE.getByName(room);
  const res = await roomStub.ingest(batch);
  if (!res.ok) {
    const status = res.error === 'run_finalized_immutable' ? 409 : 413;
    return jsonResponse(
      { ok: false, error: res.error || 'ingest_rejected', room },
      status,
      { 'Cache-Control': 'no-store' }
    );
  }

  const tasks: Array<Promise<unknown>> = [];
  if (res.build) {
    const snap = res.build;
    const isTerminal =
      batch.build?.status === 'completed' || batch.build?.status === 'failed';
    const shouldPersistBuild =
      room === 'engine' ? isTerminal : isTerminal || Boolean(batch.build?.host);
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
      const snapJson = JSON.stringify(snap);
      const crc = crc32HexWasm(snapJson);
      const permSnapJson = JSON.stringify({ ...snap, recent_runs: [] });
      const permCrc = crc32HexWasm(permSnapJson);
      if (room === 'engine') {
        // Strict write-once R2 archive for finalized engine episodes; zero in-flight R2 writes.
        tasks.push(
          env.CORPUS_R2.head(r2PermKey)
            .then((existing) => {
              if (existing) return null;
              return env.CORPUS_R2.put(r2PermKey, permSnapJson, {
                httpMetadata: { contentType: 'application/json; charset=utf-8' },
                customMetadata: { crc32: permCrc, write_once: 'true' },
              });
            })
            .catch((err) => console.error(JSON.stringify({ event: 'r2_engine_perm_err', error: String(err) })))
        );
      } else {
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
      }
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

  let body: { rows?: HistoricalTelemetryBackfillRow[] } | null;
  try {
    body = (await request.json()) as { rows?: HistoricalTelemetryBackfillRow[] } | null;
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  if (!body || typeof body !== 'object' || !Array.isArray(body.rows)) {
    return jsonResponse({ error: 'missing_rows_array' }, 400);
  }
  const res = await env.TELEMETRY_HUB.getByName('global').backfillHistorical(body.rows);
  return jsonResponse(res, 200, { 'Cache-Control': 'no-store' });
}

async function handleArchiveFlush(request: Request, env: Env): Promise<Response> {
  const authErr = await requireIngestBearer(request, env, 'main');
  if (authErr) return authErr;

  const [mainArc, leanOsArc, socArc, controlArc, engineArc, labArc, telArc] = await Promise.all([
    env.LIVE_TRACE.getByName('main').syncArchiveToR2('main', true),
    env.LIVE_TRACE.getByName('lean-os').syncArchiveToR2('lean-os', true),
    env.LIVE_TRACE.getByName('soc').syncArchiveToR2('soc', true),
    env.LIVE_TRACE.getByName('control').syncArchiveToR2('control', true),
    env.LIVE_TRACE.getByName('engine').syncArchiveToR2('engine', true),
    env.LIVE_TRACE.getByName('lab').syncArchiveToR2('lab', true),
    env.TELEMETRY_HUB.getByName('global').syncArchiveToR2(true),
  ]);
  return jsonResponse(
    {
      ok: true,
      archived_at: Date.now(),
      live_main: mainArc,
      live_lean_os: leanOsArc,
      live_soc: socArc,
      live_control: controlArc,
      live_engine: engineArc,
      live_lab: labArc,
      telemetry: telArc,
    },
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
  if (Number.isFinite(contentLen) && contentLen > 131072) {
    return jsonResponse({ error: 'payload_too_large' }, 413);
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch (_) {
    return jsonResponse({ error: 'invalid_body' }, 400);
  }
  if (new TextEncoder().encode(rawText).byteLength > 131072) {
    return jsonResponse({ error: 'payload_too_large' }, 413);
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(rawText);
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    return jsonResponse({ error: 'invalid_payload' }, 400);
  }
  const posted = parsedRaw as Record<string, unknown>;
  const payload = knownTelemetryFields(posted);

  const edge = extractEdgeContext(request, 'browser-js');
  const rawSid = typeof posted.sid === 'string' ? posted.sid : '';
  const cleanSid = rawSid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (rawSid && !cleanSid) {
    return jsonResponse({ error: 'invalid_sid' }, 400);
  }
  const sid = cleanSid || crypto.randomUUID();
  const kind = (typeof posted.kind === 'string' && posted.kind ? posted.kind : 'boot').slice(0, 16) as ClientTelemetryPayload['kind'];

  // Per-session & per-isolate burst guard prevents unauthenticated POST floods from hammering DO SQLite
  const now = Date.now();
  const existingBurst = telBeaconBurst.get(sid);
  if (existingBurst && now - existingBurst.winStart < TEL_BEACON_BURST_WINDOW_MS) {
    if (existingBurst.count >= TEL_BEACON_BURST_MAX) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...SECURITY_HEADERS } });
    }
    existingBurst.count += 1;
  } else {
    if (now - telGlobalWinStart >= TEL_GLOBAL_WINDOW_MS) {
      telGlobalWinStart = now;
      telGlobalNewSids = 0;
    }
    if (telGlobalNewSids >= TEL_GLOBAL_NEW_SID_MAX) {
      return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...SECURITY_HEADERS } });
    }
    telGlobalNewSids += 1;
    if (telBeaconBurst.size >= 512) {
      const oldestSid = telBeaconBurst.keys().next().value;
      if (oldestSid) telBeaconBurst.delete(oldestSid);
    }
    telBeaconBurst.set(sid, { winStart: now, count: 1 });
  }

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
      .record({ ...payload, kind, sid }, edge)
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

  let payload: {
    ref?: string;
    after?: string;
    repository?: { full_name?: string };
    head_commit?: { id?: string; timestamp?: string; message?: string };
  };
  try {
    const parsed = JSON.parse(new TextDecoder().decode(body));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'invalid_webhook_payload' }, 400);
    }
    payload = parsed as typeof payload;
  } catch (_) {
    return jsonResponse({ error: 'invalid_webhook_json' }, 400);
  }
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
      if (!dispatchToken) {
        console.error(JSON.stringify({ event: 'github_dispatch_token_missing', head_sha: pushRecord.head_sha }));
      } else {
        const res = await fetch('https://api.github.com/repos/mischa-thisness/physproof-live/dispatches', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${dispatchToken}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'physproof-live-worker',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ event_type: 'physproof-updated', client_payload: pushRecord }),
        });
        if (!res.ok) {
          console.error(JSON.stringify({ event: 'github_dispatch_refused', status: res.status, head_sha: pushRecord.head_sha }));
        }
      }
    })().catch((err) => {
      console.error(JSON.stringify({ event: 'github_push_forward_err', error: String(err), head_sha: pushRecord.head_sha }));
    })
  );

  return jsonResponse({ ok: true, queued: true, head_sha: pushRecord.head_sha }, 202);
}

/** Pages with figures from the list of proofs. */
const PROOF_LIST_PAGES = ['/proofs.json', '/datasets.json', '/ro-crate-metadata.json', '/llms-full.txt', ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH];

type ListedProof = { key: string; gz_bytes?: number; raw_bytes?: number };
type ProofList = { proofs: ListedProof[] };

/** The proofs in a list by their key, as far as the list can be read. */
function proofsByKey(list?: string): Map<string, ListedProof> {
  try {
    const { proofs } = JSON.parse(list ?? '') as ProofList;
    return new Map(proofs.filter((proof) => proof?.key).map((proof) => [proof.key, proof]));
  } catch (_) {
    return new Map();
  }
}

/** Gives each proof the packed and the unpacked size of its stored file. Returns how many had other sizes. */
async function correctSizes(env: Env, proofs: ListedProof[]): Promise<number> {
  const corrected = await Promise.all(
    proofs.map(async (proof) => {
      const file = await env.CORPUS_R2.get(`proofs/${proof.key}.ndjson.gz`, { range: { suffix: 4 } });
      if (!file) return false;
      const raw_bytes = new DataView(await file.arrayBuffer()).getUint32(0, true); // a gzip file ends with its unpacked size
      if (proof.gz_bytes === file.size && proof.raw_bytes === raw_bytes) return false;
      Object.assign(proof, { gz_bytes: file.size, raw_bytes });
      return true;
    })
  );
  return corrected.filter(Boolean).length;
}

/**
 * Stores the `whole` list of proofs that was `sent`, or only the entries in it, or corrects the stored list after the
 * file of `key` was uploaded. Several publishers upload to this list, and none of them knows what the others have added
 * since. So a proof that an upload lacks stays in the list, unless it is one to `remove`. For the same reason, the sizes
 * always come from the stored files. Returns null if there is no list yet to change.
 */
async function storeProofList(
  env: Env,
  { sent, whole, remove = [], key }: { sent?: string; whole?: boolean; remove?: string[]; key?: string }
): Promise<{ proofs: number; corrected_sizes: number; removed: string[]; kept?: string[] } | null> {
  for (let retries = 4; ; retries--) {
    try {
      const stored = await env.CORPUS_R2.get('proofs/manifest.json');
      const storedText = await stored?.text();
      const text = whole ? sent : storedText;
      if (text === undefined) return null;
      const list = JSON.parse(text) as ProofList;
      const before = JSON.stringify(list);
      const uploaded = proofsByKey(sent);
      const online = proofsByKey(storedText);
      const removed = remove.filter((name) => online.delete(name));
      // A key that comes several times gets the place of the first entry and the content of the last one.
      list.proofs = [...new Map([...(whole ? uploaded : []), ...online, ...uploaded]).values()];
      const corrected_sizes = await correctSizes(env, key ? list.proofs.filter((proof) => proof.key === key) : list.proofs);
      const next = JSON.stringify(list) === before ? text : `${JSON.stringify(list, null, 2)}\n`;
      if (next !== storedText) {
        const written = await env.CORPUS_R2.put('proofs/manifest.json', next, {
          httpMetadata: { contentType: 'application/json; charset=utf-8' },
          onlyIf: stored ? { etagMatches: stored.etag } : { etagDoesNotMatch: '*' },
        });
        if (!written) throw new Error('another upload changed the list of proofs in the meantime');
      }
      const kept = whole ? [...online.keys()].filter((name) => !uploaded.has(name)) : undefined;
      return { proofs: list.proofs.length, corrected_sizes, removed, kept };
    } catch (err) {
      if (retries === 0) throw err;
      key = undefined; // If many files arrive at the same time, one upload then corrects the list for all of them.
      await new Promise((resolve) => setTimeout(resolve, 1000)); // R2 takes one write per second for the same key
    }
  }
}

async function handleSyncUpload(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  const url = new URL(request.url);
  const target = request.headers.get('X-PhysProof-File') || url.searchParams.get('file');
  const sha = (request.headers.get('X-PhysProof-Sha') || url.searchParams.get('sha') || '')
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 40);

  const envMap = env as unknown as Record<string, string | undefined>;
  const syncExpected = envMap.SYNC_TOKEN;
  const isMetalStatusTarget = isMetalStatusTargetName(target);

  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  const authVerdict = await authorizeSyncPutTarget({
    token,
    syncExpected,
    eq: constantTimeEqual,
  });
  if (!authVerdict.ok) {
    return jsonResponse({ error: authVerdict.error }, authVerdict.status);
  }

  if (target === 'physproof.bin') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 896 * 1024) {
      return jsonResponse({ error: 'physproof_bin_size_out_of_bounds', max_bytes: 896 * 1024 }, 413);
    }
    const errCode = validatePpl2Wasm(buf);
    if (errCode !== 0) {
      return jsonResponse({ error: 'invalid_ppl2_wasm_check', code: errCode }, 400);
    }
    const crc = crc32HexWasm(new Uint8Array(buf));
    const digestBuf = await crypto.subtle.digest('SHA-256', buf);
    const binSha256 = Array.from(new Uint8Array(digestBuf), (b) => b.toString(16).padStart(2, '0')).join('');
    await env.CORPUS_R2.put('head/physproof.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
      customMetadata: { crc32: crc, sha256: binSha256 },
    });
    if (sha) {
      await env.CORPUS_R2.put(`snapshots/${sha}/physproof.bin`, buf, {
        httpMetadata: { contentType: 'application/x-protobuf' },
        customMetadata: { crc32: crc, sha256: binSha256 },
      });
    }
    ctx.waitUntil(
      purgeEdgeCache(url.origin, ['/physproof.bin', '/datasets.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH])
    );
    return jsonResponse({ ok: true, file: 'physproof.bin', bytes: buf.byteLength, crc32: crc, sha256: binSha256, sha });
  }

  const deltaMatch = target ? target.match(/^physproof-deltas\/([a-f0-9]{64})\.(dcb|dcz)$/) : null;
  if (deltaMatch) {
    const [, dictHex, enc] = deltaMatch;
    const buf = await request.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const hdrLen = enc === 'dcb' ? 36 : 40;
    if (u8.byteLength <= hdrLen || u8.byteLength > 896 * 1024) {
      return jsonResponse({ error: 'physproof_delta_size_out_of_bounds' }, 400);
    }
    const magicOk =
      enc === 'dcb'
        ? u8[0] === 0xff && u8[1] === 0x44 && u8[2] === 0x43 && u8[3] === 0x42
        : u8[0] === 0x5e && u8[1] === 0x2a && u8[2] === 0x4d && u8[3] === 0x18 && u8[4] === 0x20 && u8[5] === 0x00 && u8[6] === 0x00 && u8[7] === 0x00;
    if (!magicOk) {
      return jsonResponse({ error: 'invalid_rfc9842_delta_magic', enc }, 400);
    }
    const hashOff = enc === 'dcb' ? 4 : 8;
    const embeddedHex = Array.from(u8.subarray(hashOff, hashOff + 32), (b) => b.toString(16).padStart(2, '0')).join('');
    if (embeddedHex !== dictHex) {
      return jsonResponse({ error: 'delta_dict_sha256_mismatch' }, 400);
    }
    const targetSha256 = (request.headers.get('X-PhysProof-Target-Sha256') || '').trim().toLowerCase();
    await env.CORPUS_R2.put(`head/physproof-deltas/${dictHex}.${enc}`, buf, {
      httpMetadata: { contentType: 'application/x-protobuf', contentEncoding: enc },
      customMetadata: {
        dict_sha256: dictHex,
        target_sha256: /^[a-f0-9]{64}$/.test(targetSha256) ? targetSha256 : '',
        encoding: enc,
      },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, [`/physproof.bin?dict=${dictHex}&enc=${enc}`]));
    return jsonResponse({ ok: true, file: target, bytes: u8.byteLength, dict_sha256: dictHex, encoding: enc, sha });
  }

  if (target === 'vendor.bin') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 8 * 1024 * 1024) {
      return jsonResponse({ error: 'vendor_bin_size_out_of_bounds', max_bytes: 8 * 1024 * 1024 }, 413);
    }
    const errCode = validatePpl2Wasm(buf);
    if (errCode !== 0) {
      return jsonResponse({ error: 'invalid_vendor_ppl3_wasm_check', code: errCode }, 400);
    }
    const crc = crc32HexWasm(new Uint8Array(buf));
    await env.CORPUS_R2.put('head/vendor.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
      customMetadata: { crc32: crc },
    });
    if (sha) {
      await env.CORPUS_R2.put(`snapshots/${sha}/vendor.bin`, buf, {
        httpMetadata: { contentType: 'application/x-protobuf' },
        customMetadata: { crc32: crc },
      });
    }
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/vendor.bin', '/datasets.json']));
    return jsonResponse({ ok: true, file: 'vendor.bin', bytes: buf.byteLength, crc32: crc, sha });
  }

  if (target === 'graph.bin') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength === 0 || buf.byteLength > 4 * 1024 * 1024) {
      return jsonResponse({ error: 'graph_bin_size_out_of_bounds', max_bytes: 4 * 1024 * 1024 }, 413);
    }
    const errCode = validatePplgWasm(buf);
    if (errCode !== 0) {
      return jsonResponse({ error: 'invalid_pplg_wasm_check', code: errCode }, 400);
    }
    const crc = crc32HexWasm(new Uint8Array(buf));
    await env.CORPUS_R2.put('head/graph.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/graph.bin', '/datasets.json']));
    return jsonResponse({ ok: true, file: 'graph.bin', bytes: buf.byteLength, crc32: crc });
  }

  // The whole list, or only some entries of it. An older Worker does not know the second name and refuses it, so it
  // cannot take the entries for the whole list.
  if (target === 'proofs/manifest.json' || target === 'proofs/entries.json') {
    const sent = await request.text();
    const remove = (request.headers.get('X-PhysProof-Remove') ?? '').split(',').map((key) => key.trim());
    let keys: string[];
    try {
      keys = (JSON.parse(sent) as ProofList).proofs.map(({ key }) => key);
      if (!keys.every((key) => typeof key === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(key))) throw new Error('a key that no proof file can have');
    } catch (_) {
      return jsonResponse({ error: 'invalid_proofs_manifest_json' }, 400);
    }
    if (keys.some((key) => remove.includes(key))) return jsonResponse({ error: 'removed_proof_is_in_the_upload' }, 400);
    const result = await storeProofList(env, { sent, whole: target === 'proofs/manifest.json', remove });
    if (!result) return jsonResponse({ error: 'no_list_of_proofs_online' }, 409);
    ctx.waitUntil(purgeEdgeCache(url.origin, PROOF_LIST_PAGES));
    return jsonResponse({ ok: true, file: target, bytes: new TextEncoder().encode(sent).byteLength, ...result });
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
    const result = await storeProofList(env, { key: kName });
    ctx.waitUntil(purgeEdgeCache(url.origin, [`/proof-${kName}.ndjson.gz`, ...(result?.corrected_sizes ? PROOF_LIST_PAGES : [])]));
    return jsonResponse({ ok: true, file: target, bytes: buf.byteLength });
  }

  if (target === 'riscv/lean-os.json') {
    const text = await request.text();
    let parsed: {
      lean_version?: string;
      sorrys?: number;
      qemu_uart?: string;
      roms?: {
        baseline?: { insns?: number; bytes?: number; cycles_to_wfi?: number };
        superopt?: { insns?: number; bytes?: number; cycles_to_wfi?: number };
      };
      superopt_trace?: unknown[];
    };
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_lean_os_json' }, 400);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return jsonResponse({ error: 'invalid_lean_os_json' }, 400);
    }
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
        purgeEdgeCache(url.origin, ['/lean-os.json', '/datasets.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]),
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
    return jsonResponse({ ok: true, file: 'riscv/lean-os.json', bytes: new TextEncoder().encode(text).byteLength });
  }

  if (target === 'lab/pi-manifest.json' || target === 'lab-pi.json') {
    const text = await request.text();
    const res = await processLabPiManifestPut(text, env.CORPUS_R2, crc32HexWasm);
    if (res.status === 200) {
      ctx.waitUntil(purgeEdgeCache(url.origin, ['/lab-pi.json', '/datasets.json']));
    }
    return jsonResponse(res.body, res.status);
  }

  if (target === 'lab/zeta-manifest.json' || target === 'lab-zeta.json') {
    const text = await request.text();
    const res = await processLabZetaManifestPut(text, env.CORPUS_R2, crc32HexWasm);
    if (res.status === 200) {
      ctx.waitUntil(purgeEdgeCache(url.origin, ['/lab-zeta.json', '/datasets.json']));
    }
    return jsonResponse(res.body, res.status);
  }

  if (target === 'lab/silicon-manifest.json' || target === 'lab-silicon.json') {
    const text = await request.text();
    const res = await processLabSiliconManifestPut(text, env.CORPUS_R2, crc32HexWasm);
    if (res.status === 200) {
      ctx.waitUntil(purgeEdgeCache(url.origin, ['/lab-silicon.json', '/datasets.json']));
    }
    return jsonResponse(res.body, res.status);
  }



  // Only a site release changes these lists, so nothing would read a stored copy.
  if (target && /^(head\/)?(lab-(v2|omnibus|campaigns|quest|sweep)|exhibits)\.json$/.test(target)) {
    return jsonResponse({ error: 'only_a_site_release_changes_this_file', commit_it_as: `public/data/${target.replace('head/', '')}` }, 409);
  }

  if (isMetalStatusTarget) {
    const text = await request.text();
    if (text.length < 32 || text.length > 512 * 1024) {
      return jsonResponse({ error: 'invalid_metal_status_size', bytes: text.length }, 400);
    }
    const validation = validateMetalStatusPayload(text);
    if (!validation.ok) {
      return jsonResponse(
        {
          error: validation.error,
          ...(validation.isa ? { isa: validation.isa } : {}),
          ...(validation.isolation_mode !== undefined ? { isolation_mode: validation.isolation_mode } : {}),
        },
        validation.status
      );
    }
    const parsed = validation.parsed;
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/metal-status.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc, ...(parsed.commit_sha ? { commit_sha: String(parsed.commit_sha).slice(0, 40) } : {}) },
    });
    ctx.waitUntil(
      Promise.all([
        purgeEdgeCache(url.origin, ['/metal-status.json', '/datasets.json']),
        env.LIVE_TRACE.getByName('engine')
          .ingest({
            session_id: `physproof-metal-${String(parsed.commit_sha || 'ci').slice(0, 12)}`,
            active: false,
            active_module: 'PhysProofSystem.Metal.Stage0',
            model: 'PhysProof System Metal CI',
            events: [{ kind: 'status', module: 'PhysProofSystem.Metal.Stage0', text: metalStatusFeedLine(parsed) }],
          })
          .catch((err) => console.error(JSON.stringify({ event: 'metal_status_notify_err', error: String(err) }))),
      ])
    );
    return jsonResponse({ ok: true, file: 'head/metal-status.json', bytes: text.length, crc32: crc });
  }

  if (target === 'soc/manifest.json') {
    const text = await request.text();
    let parsed: {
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
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_soc_manifest_json' }, 400);
    }
    if (!parsed || typeof parsed !== 'object' || parsed.schema !== 'physproof-soc-manifest/v1') {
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
        purgeEdgeCache(url.origin, ['/soc.json', '/datasets.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]),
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
    let parsed: { schema?: string; count?: number };
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_tags_json' }, 400);
    }
    if (!parsed || typeof parsed !== 'object' || parsed.schema !== 'ppl-tags-v1') {
      return jsonResponse({ error: 'invalid_tags_schema' }, 400);
    }
    await env.CORPUS_R2.put('head/tags.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/tags.json', '/datasets.json', '/llms-full.txt']));
    return jsonResponse({ ok: true, file: 'tags.json', count: parsed.count ?? 0, bytes: text.length });
  }

  if (target === 'env-manifest.json') {
    const text = await request.text();
    let parsed: { schema?: string; leanVersion?: string };
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_env_manifest_json' }, 400);
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed.schema !== 'ppl-env-manifest-v1' &&
        parsed.schema !== 'ppl-env-manifest-v2' &&
        !parsed.leanVersion)
    ) {
      return jsonResponse({ error: 'invalid_env_manifest_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/env-manifest.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/env-manifest.json', '/datasets.json']));
    return jsonResponse({ ok: true, file: 'env-manifest.json', bytes: text.length, crc32: crc });
  }

  if (target === 'chronicle.json') {
    const text = await request.text();
    type ChronicleLink = { kind?: string; label?: string; target?: string; repo?: string };
    type ChronicleMilestone = {
      feed?: { tag: string; title: string; text: string };
      id?: string;
      short_label?: string;
      title?: string;
      summary?: string;
      pp_tags?: string[];
      rtl_blocks?: string[];
      touched_modules?: { added?: string[]; refactored_or_repaired?: string[] };
      adversarial_audit_catches?: unknown[];
      links?: ChronicleLink[];
    };
    let parsed: { schema?: string; milestones?: ChronicleMilestone[] };
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_chronicle_json' }, 400);
    }
    if (!parsed || typeof parsed !== 'object' || parsed.schema !== 'ppl-chronicle-v1' || !Array.isArray(parsed.milestones)) {
      return jsonResponse({ error: 'invalid_chronicle_schema' }, 400);
    }
    let prevTopId = '';
    try {
      const prevObj = await env.CORPUS_R2.get('head/chronicle.json');
      if (prevObj) {
        const prevDoc = (await prevObj.json()) as { milestones?: Array<{ id?: string }> };
        prevTopId = String(prevDoc?.milestones?.[0]?.id || '');
      }
    } catch (_) {
      prevTopId = '';
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/chronicle.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    const topMs = parsed.milestones[0];
    const topId = String(topMs?.id || '').trim();
    const shouldAnnounce = Boolean(topId && topId !== prevTopId);
    const bgTasks: Promise<unknown>[] = [
      purgeEdgeCache(url.origin, ['/chronicle.json', '/changes.json', '/feed.xml', '/datasets.json', '/llms-full.txt', ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH]),
    ];
    if (shouldAnnounce && topMs) {
      const cleanPipe = (s: unknown) => String(s || '').replace(/\|/g, '·').replace(/\s+/g, ' ').trim();
      const topMod =
        topMs.touched_modules?.added?.[0] ||
        topMs.touched_modules?.refactored_or_repaired?.[0] ||
        'PhysProof.Validation.RootGates';
      const catchCnt = Array.isArray(topMs.adversarial_audit_catches) ? topMs.adversarial_audit_catches.length : 0;
      const tagStr = Array.isArray(topMs.pp_tags) && topMs.pp_tags.length ? topMs.pp_tags.slice(0, 3).join(', ') : '';
      const deltaBits = [
        topMs.short_label ? cleanPipe(topMs.short_label) : '',
        tagStr,
        catchCnt > 0 ? `${catchCnt} audit catches` : '',
      ].filter(Boolean);
      const dpFields: string[] = [
        topMs.title ? `title=${cleanPipe(topMs.title)}` : '',
        deltaBits.length ? `delta=${deltaBits.join(' · ')}` : '',
        `journal=${topId}`,
      ];
      for (const lk of topMs.links || []) {
        const k = String(lk?.kind || '');
        const tgt = cleanPipe(lk?.target);
        if (!tgt) continue;
        if (k === 'article' && !dpFields.some((f) => f.startsWith('doc='))) {
          dpFields.push(`doc=${lk?.repo ? `${cleanPipe(lk.repo)}:${tgt}` : tgt}`);
        } else if (k === 'verify' && !dpFields.some((f) => f.startsWith('verify='))) {
          dpFields.push(`verify=${tgt}`);
        } else if (k === 'lab' && !dpFields.some((f) => f.startsWith('lab='))) {
          dpFields.push(`lab=${tgt}`);
        } else if (k === 'soc' && !dpFields.some((f) => f.startsWith('soc='))) {
          dpFields.push(`soc=${tgt}`);
        } else if (k === 'os' && !dpFields.some((f) => f.startsWith('os='))) {
          dpFields.push(`os=${tgt}`);
        } else if (k === 'engine' && !dpFields.some((f) => f.startsWith('engine='))) {
          dpFields.push(`engine=${tgt}`);
        }
      }
      if (!dpFields.some((f) => f.startsWith('soc=')) && Array.isArray(topMs.rtl_blocks) && topMs.rtl_blocks[0]) {
        dpFields.push(`soc=${cleanPipe(topMs.rtl_blocks[0])}`);
      }
      if (topMs.feed) {
        dpFields.push(`tag=${cleanPipe(topMs.feed.tag)}`, `plain=${cleanPipe(topMs.feed.title)}`, `say=${cleanPipe(topMs.feed.text)}`);
      }
      if (topMs.summary) dpFields.push(`summary=${cleanPipe(topMs.summary)}`);
      const dpText = `[DISPATCH|milestone] ${dpFields.filter(Boolean).join(' | ')}`;
      bgTasks.push(
        env.LIVE_TRACE.getByName('main')
          .ingest({
            session_id: `chronicle-${topId}`,
            active: false,
            active_module: topMod,
            model: 'Epistemic Chronicle',
            events: [{ kind: 'status', module: topMod, text: dpText }],
          })
          .catch((err) => console.error(JSON.stringify({ event: 'chronicle_dispatch_err', error: String(err) })))
      );
    }
    ctx.waitUntil(Promise.all(bgTasks));
    return jsonResponse({
      ok: true,
      file: 'chronicle.json',
      milestones: parsed.milestones.length,
      announced_milestone: shouldAnnounce ? topId : null,
      bytes: text.length,
      crc32: crc,
    });
  }

  if (target === 'history.json') {
    const text = await request.text();
    let parsed: { schema?: string; points?: unknown[] };
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_history_json' }, 400);
    }
    if (!parsed || typeof parsed !== 'object' || parsed.schema !== 'ppl-history-v1' || !Array.isArray(parsed.points)) {
      return jsonResponse({ error: 'invalid_history_schema' }, 400);
    }
    const crc = crc32HexWasm(text);
    await env.CORPUS_R2.put('head/history.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/history.json', '/changes.json', '/datasets.json']));
    return jsonResponse({
      ok: true,
      file: 'history.json',
      points: parsed.points.length,
      bytes: text.length,
      crc32: crc,
    });
  }

  if (target && /^dossiers\/[a-zA-Z0-9_-]{1,64}\.json$/.test(target)) {
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 32 || buf.byteLength > 20 * 1024 * 1024) {
      return jsonResponse({ error: 'invalid_dossier_shard_size', bytes: buf.byteLength }, 400);
    }
    const u8 = new Uint8Array(buf);
    // Zero-parse <12 MB isolate heap check: validate UTF-8 prefix envelope & closing brace without V8 JSON.parse()
    const headStr = new TextDecoder().decode(u8.subarray(0, Math.min(256, u8.byteLength)));
    const tailStr = new TextDecoder().decode(u8.subarray(Math.max(0, u8.byteLength - 32))).trim();
    if (!headStr.trimStart().startsWith('{') || !tailStr.endsWith('}')) {
      return jsonResponse({ error: 'invalid_dossier_shard_json' }, 400);
    }
    if (!/"schema"\s*:\s*"ppl-dossier-shard-v2"/.test(headStr)) {
      return jsonResponse({ error: 'invalid_dossier_shard_schema' }, 400);
    }
    const slug = target.slice('dossiers/'.length, -'.json'.length);
    const crc = crc32HexWasm(u8);
    await env.CORPUS_R2.put(`head/dossiers/${slug}.json`, buf, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, [`/dossier-${slug}.json`, '/datasets.json']));
    return jsonResponse({
      ok: true,
      file: target,
      area: slug,
      streaming_put: true,
      bytes: u8.byteLength,
      crc32: crc,
    });
  }

  if (target === 'pci-simplex.bin') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 8 || buf.byteLength > 512 * 1024) {
      return jsonResponse({ error: 'invalid_pcis_size', bytes: buf.byteLength }, 400);
    }
    const u8 = new Uint8Array(buf);
    if (u8[0] !== 0x50 || u8[1] !== 0x43 || u8[2] !== 0x49 || u8[3] !== 0x53 || u8[4] !== 1) {
      return jsonResponse({ error: 'invalid_pcis_magic' }, 400);
    }
    const dv = new DataView(u8.buffer, u8.byteOffset, 8);
    const nodeCount = dv.getUint16(6, true);
    if (u8.byteLength !== 8 + nodeCount * 4) {
      return jsonResponse({ error: 'pcis_length_mismatch', expected: 8 + nodeCount * 4, actual: u8.byteLength }, 400);
    }
    const crc = crc32HexWasm(u8);
    await env.CORPUS_R2.put('head/pci-simplex.bin', buf, {
      httpMetadata: { contentType: 'application/octet-stream' },
      customMetadata: { crc32: crc, nodes: String(nodeCount) },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/pci-simplex.bin', '/datasets.json']));
    return jsonResponse({ ok: true, file: 'pci-simplex.bin', nodes: nodeCount, bytes: u8.byteLength, crc32: crc });
  }

  if (target === 'rlvr-dossiers.jsonl') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > 16 * 1024 * 1024) {
      return jsonResponse({ error: 'invalid_rlvr_size', bytes: buf.byteLength }, 400);
    }
    const u8 = new Uint8Array(buf);
    // This copy replaces the released one for every reader, so it needs at least one record: a JSON object on its first line.
    try {
      const end = u8.indexOf(10);
      const first: unknown = JSON.parse(new TextDecoder().decode(end < 0 ? u8 : u8.subarray(0, end)));
      if (!first || typeof first !== 'object' || Array.isArray(first)) throw new Error('not a record');
    } catch (_) {
      return jsonResponse({ error: 'invalid_rlvr_jsonl' }, 400);
    }
    const crc = crc32HexWasm(u8);
    await env.CORPUS_R2.put('head/rlvr-dossiers.jsonl', buf, {
      httpMetadata: { contentType: 'application/x-ndjson; charset=utf-8' },
      customMetadata: { crc32: crc },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, ['/rlvr-dossiers.jsonl', '/datasets.json', '/ro-crate-metadata.json']));
    return jsonResponse({ ok: true, file: 'rlvr-dossiers.jsonl', bytes: u8.byteLength, crc32: crc });
  }

  if (
    target === 'engine/engine.bin' ||
    (target && /^engine\/engine-nodes-[0-9]{1,8}\.bin$/.test(target))
  ) {
    const pubKeyRaw = (env as unknown as Record<string, string | undefined>).ENGINE_ATTEST_PUBKEY;
    if (!pubKeyRaw) {
      return jsonResponse({ error: 'engine_attest_pubkey_not_configured' }, 503);
    }
    const sigRaw = request.headers.get('X-PhysProof-Ed25519-Sig') || '';
    if (!sigRaw) {
      return jsonResponse({ error: 'missing_ed25519_signature' }, 401);
    }
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 68 || buf.byteLength > 16 * 1024 * 1024) {
      return jsonResponse({ error: 'invalid_pple_size' }, 400);
    }
    const u8 = new Uint8Array(buf);
    const ppleErr = validatePpleWasm(u8);
    if (ppleErr !== 0) {
      return jsonResponse({ error: 'invalid_pple_wasm_check', code: ppleErr }, 400);
    }
    const dv = new DataView(u8.buffer, u8.byteOffset, 8);
    const kind = dv.getUint16(6, true);
    const expectedKind = target === 'engine/engine.bin' ? 0 : 1;
    if (kind !== expectedKind) {
      return jsonResponse({ error: 'pple_kind_mismatch', expected: expectedKind, actual: kind }, 400);
    }
    const sigValid = await verifyEd25519PpleSignature(pubKeyRaw, sigRaw, u8);
    if (!sigValid) {
      return jsonResponse({ error: 'invalid_ed25519_signature' }, 401);
    }
    // PPLE v1 binaries end with their 4-byte LE IEEE 802.3 CRC32 trailer; hashing the full
    // buffer collapses to the universal IEEE residue 0x2144df1c, so hash payload[0..n-4]
    // to match header.crc32_hex and the signed attestation receipt's pple_crc32_hex.
    const crc = crc32HexWasm(u8.subarray(0, u8.byteLength - 4));
    await env.CORPUS_R2.put(target, buf, {
      httpMetadata: { contentType: 'application/octet-stream' },
      customMetadata: {
        crc32: crc,
        ed25519_verified: 'true',
        ed25519_sig: sigRaw.trim().slice(0, 128),
        ...(sha ? { head_sha: sha } : {}),
      },
    });
    const publicPath =
      target === 'engine/engine.bin'
        ? '/engine.bin'
        : `/${target.slice('engine/'.length)}`;
    ctx.waitUntil(purgeEdgeCache(url.origin, [publicPath, '/engine.json', '/datasets.json']));
    return jsonResponse({
      ok: true,
      file: target,
      bytes: buf.byteLength,
      crc32: crc,
      ed25519_verified: true,
      ...(sha ? { sha } : {}),
    });
  }

  const genericJsonTargets: Record<string, { r2Key: string; purge: string[]; maxBytes: number }> = {
    'epistemic_manifest.json': {
      r2Key: 'head/epistemic_manifest.json',
      purge: ['/epistemic-manifest.json', '/ro-crate-metadata.json', '/datasets.json'],
      maxBytes: 2 * 1024 * 1024,
    },
    'epistemic-manifest.json': {
      r2Key: 'head/epistemic_manifest.json',
      purge: ['/epistemic-manifest.json', '/ro-crate-metadata.json', '/datasets.json'],
      maxBytes: 2 * 1024 * 1024,
    },
    'grad-frontier.json': {
      r2Key: 'head/grad-frontier.json',
      purge: ['/grad-frontier.json', '/datasets.json'],
      maxBytes: 4 * 1024 * 1024,
    },
    'citation-lock.json': {
      r2Key: 'head/citation-lock.json',
      purge: ['/citation-lock.json', '/datasets.json'],
      maxBytes: 4 * 1024 * 1024,
    },
    'phase2-controllers.json': {
      r2Key: 'control/phase2-controllers.json',
      purge: ['/phase2-controllers.json', '/datasets.json'],
      maxBytes: 2 * 1024 * 1024,
    },
    'tours.json': {
      r2Key: 'head/tours.json',
      purge: ['/tours.json', '/datasets.json'],
      maxBytes: 512 * 1024,
    },
    'noetheron-fixtures.json': {
      r2Key: 'soc/noetheron-fixtures.json',
      purge: ['/noetheron-fixtures.json', '/datasets.json'],
      maxBytes: 512 * 1024,
    },
    'head/lab-magic.json': {
      r2Key: 'head/lab-magic.json',
      purge: ['/lab-magic.json', '/datasets.json'],
      maxBytes: 512 * 1024,
    },
    'head/lab-ym.json': {
      r2Key: 'head/lab-ym.json',
      purge: ['/lab-ym.json', '/datasets.json'],
      maxBytes: 512 * 1024,
    },
    'lab-ym.json': {
      r2Key: 'head/lab-ym.json',
      purge: ['/lab-ym.json', '/datasets.json'],
      maxBytes: 512 * 1024,
    },
    'lab-magic.json': {
      r2Key: 'head/lab-magic.json',
      purge: ['/lab-magic.json', '/datasets.json'],
      maxBytes: 512 * 1024,
    },
  };
  if (target && Object.prototype.hasOwnProperty.call(genericJsonTargets, target)) {
    const spec = genericJsonTargets[target];
    const text = await request.text();
    if (!text || text.length > spec.maxBytes) {
      return jsonResponse({ error: 'json_payload_out_of_bounds', max_bytes: spec.maxBytes }, 413);
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_json_payload' }, 400);
    }
    // This copy replaces the released one for every reader, so `null`, a bare value or an empty object is refused.
    if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
      return jsonResponse({ error: 'invalid_json_payload' }, 400);
    }
    await env.CORPUS_R2.put(spec.r2Key, text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    ctx.waitUntil(purgeEdgeCache(url.origin, spec.purge));
    return jsonResponse({ ok: true, file: target, r2_key: spec.r2Key, bytes: new TextEncoder().encode(text).byteLength });
  }

  if (target === 'meta.json') {
    const text = await request.text();
    let parsed: { schema?: string; head_sha?: string };
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return jsonResponse({ error: 'invalid_meta_json' }, 400);
    }
    if (!parsed || typeof parsed !== 'object') return jsonResponse({ error: 'invalid_meta_json' }, 400);
    if ((parsed.schema !== 'ppl3' && parsed.schema !== 'ppl2') || !parsed.head_sha) {
      return jsonResponse({ error: 'invalid_meta_schema' }, 400);
    }
    await env.CORPUS_R2.put('head/meta.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    ctx.waitUntil(
      purgeEdgeCache(url.origin, ['/meta.json', '/datasets.json', '/ro-crate-metadata.json', '/llms-full.txt', ROOT_CACHE_PATH, ROOT_MD_CACHE_PATH, ROOT_JSON_CACHE_PATH])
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

  // Edge-cached Schema.org DataCatalog (/datasets.json) with ETag / 304 and instant PUT invalidation
  if (pathname === '/datasets.json' && (request.method === 'GET' || request.method === 'HEAD')) {
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      `${url.origin}/datasets.json`,
      request,
      ctx,
      async () => (await handleDiscoveryRoute('/datasets.json', new Request(request.url, { method: 'GET' }), env))!,
      bypass
    );
  }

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

  if (pathname === '/vendor.bin') {
    return handleVendorBinary(request, env, ctx);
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

  if (pathname === '/proof-checks.json') {
    return handleLabShardJson(request, env, ctx, '/proof-checks.json', null, '/data/proof-checks.json');
  }

  if (pathname === '/lean-os.json') {
    return handleLeanOsManifest(request, env, ctx);
  }

  if (pathname === '/lab.json') {
    return handleLabManifest(request, env, ctx);
  }

  if (pathname === '/lab-pi.json') {
    return handleLabPiManifest(request, env, ctx);
  }

  if (pathname === '/lab-zeta.json') {
    return handleLabShardJson(request, env, ctx, '/lab-zeta.json', 'lab/zeta-manifest.json', '/data/lab-zeta.json');
  }

  if (pathname === '/lab-silicon.json') {
    return handleLabShardJson(request, env, ctx, '/lab-silicon.json', 'lab/silicon-manifest.json', '/data/lab-silicon.json');
  }

  if (pathname === '/lab-quest.json') {
    return handleLabShardJson(request, env, ctx, '/lab-quest.json', null, '/data/lab-quest.json');
  }

  if (pathname === '/lab-sweep.json') {
    return handleLabShardJson(request, env, ctx, '/lab-sweep.json', null, '/data/lab-sweep.json');
  }

  if (pathname === '/lab-magic.json') {
    return handleLabShardJson(request, env, ctx, '/lab-magic.json', 'head/lab-magic.json', '/data/lab-magic.json');
  }

  if (pathname === '/lab-ym.json') {
    return handleLabShardJson(request, env, ctx, '/lab-ym.json', 'head/lab-ym.json', '/data/lab-ym.json');
  }

  if (pathname === '/lab-chain.json') {
    return handleLabShardJson(request, env, ctx, '/lab-chain.json', null, '/data/lab-chain.json');
  }

  if (pathname === '/live-stories.json') {
    return handleLabShardJson(request, env, ctx, '/live-stories.json', null, '/data/live-stories.json');
  }

  if (pathname === '/live-journal.json') {
    return handleLabShardJson(request, env, ctx, '/live-journal.json', null, '/data/live-journal.json');
  }

  if (pathname === '/live-pictures.json') {
    return handleLabShardJson(request, env, ctx, '/live-pictures.json', null, '/data/live-pictures.json');
  }

  if (pathname === '/build-profile.json') {
    return handleLabShardJson(request, env, ctx, '/build-profile.json', null, '/data/build-profile.json');
  }

  if (pathname === '/lab-v2.json') {
    return handleLabShardJson(request, env, ctx, '/lab-v2.json', null, '/data/lab-v2.json');
  }

  if (pathname === '/lab-omnibus.json') {
    return handleLabShardJson(request, env, ctx, '/lab-omnibus.json', null, '/data/lab-omnibus.json');
  }

  if (pathname === '/lab-campaigns.json') {
    return handleLabShardJson(request, env, ctx, '/lab-campaigns.json', null, '/data/lab-campaigns.json');
  }

  if (pathname === '/soc.json') {
    return handleSocManifest(request, env, ctx);
  }

  if (pathname === '/metal-status.json') {
    return handleMetalStatus(request, env, ctx);
  }

  if (pathname === '/epistemic-manifest.json') {
    return handleLabShardJson(request, env, ctx, '/epistemic-manifest.json', 'head/epistemic_manifest.json', '/data/epistemic_manifest.json');
  }

  if (pathname === '/grad-frontier.json') {
    return handleLabShardJson(request, env, ctx, '/grad-frontier.json', 'head/grad-frontier.json', '/data/grad-frontier.json');
  }

  if (pathname === '/counts.json') {
    return handleLabShardJson(request, env, ctx, '/counts.json', null, '/data/counts.json');
  }

  if (pathname === '/citation-lock.json') {
    return handleLabShardJson(request, env, ctx, '/citation-lock.json', 'head/citation-lock.json', '/data/citation-lock.json');
  }

  if (pathname === '/phase2-controllers.json') {
    return handleLabShardJson(request, env, ctx, '/phase2-controllers.json', 'control/phase2-controllers.json', '/data/phase2-controllers.json');
  }

  if (pathname === '/splitk-empirical.json') {
    return handleLabShardJson(request, env, ctx, '/splitk-empirical.json', 'head/splitk-empirical.json', '/data/splitk-empirical.json');
  }

  if (pathname === '/tours.json') {
    return handleLabShardJson(request, env, ctx, '/tours.json', 'head/tours.json', '/data/tours.json');
  }

  if (pathname === '/exhibits.json') {
    // null: only a site release changes this file, so stale R2 copies never shadow new exhibits.
    return handleLabShardJson(request, env, ctx, '/exhibits.json', null, '/data/exhibits.json');
  }

  if (pathname === '/noetheron-fixtures.json') {
    return handleLabShardJson(request, env, ctx, '/noetheron-fixtures.json', 'soc/noetheron-fixtures.json', '/data/noetheron-fixtures.json');
  }

  // null: no job uploads these two, so a copy put into R2 by hand would hide every newer release of them.
  if (pathname === '/forge-status.json') {
    return handleLabShardJson(request, env, ctx, '/forge-status.json', null, '/data/forge-status.json');
  }

  if (pathname === '/bench-v1.json') {
    return handleLabShardJson(request, env, ctx, '/bench-v1.json', null, '/data/bench-v1.json');
  }

  if (pathname === '/engine.json') {
    const epochRaw = url.searchParams.get('epoch');
    const epochNum = epochRaw ? parseInt(epochRaw, 10) : undefined;
    const tierRaw = (url.searchParams.get('trust_tier') || 'all').trim();
    const limRaw = parseInt(url.searchParams.get('limit') || '50', 10);
    // Every value that changes the answer is part of the key. The plain address keeps the plain key, which uploads purge.
    const limit = Math.max(1, Math.min(200, limRaw || 50));
    const isPlain = !epochNum && tierRaw === 'all' && limit === 50;
    const cacheKeyUrl = `${url.origin}/engine.json${isPlain ? '' : `?epoch=${epochNum || ''}&tier=${encodeURIComponent(tierRaw)}&limit=${limit}`}`;
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      cacheKeyUrl,
      request,
      ctx,
      async () => {
        const data = await readEngineDecodedData(env, url.origin, {
          epoch: typeof epochNum === 'number' && Number.isFinite(epochNum) ? epochNum : undefined,
          trust_tier: tierRaw,
          include_cells: true,
          include_live_room: true,
          limit,
        });
        return readonlyJsonResponse(data, 200, {
          'Cache-Control': bypass ? 'no-store' : 'public, max-age=60, stale-while-revalidate=600',
        });
      },
      bypass
    );
  }

  if (pathname === '/soc.wasm') {
    return handleSocWasm(request, env, ctx);
  }

  if (pathname === '/soc-die.bin') {
    return handleSocDieBinary(request, env, ctx);
  }

  if (pathname === '/engine.bin' || /^\/engine-nodes-[0-9]{1,8}\.bin$/.test(pathname)) {
    const r2Key = pathname === '/engine.bin' ? 'engine/engine.bin' : `engine${pathname}`;
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      `${url.origin}${pathname}`,
      request,
      ctx,
      async () => {
        const obj = await env.CORPUS_R2.get(r2Key);
        if (!obj) {
          return readonlyJsonResponse(
            { available: false, reason: 'awaiting_attested_pple_v1' },
            404,
            { 'Cache-Control': 'public, max-age=60' }
          );
        }
        const ed25519Sig = obj.customMetadata?.ed25519_sig || '';
        let crc32Meta = obj.customMetadata?.crc32 || '';
        let respBody: BodyInit | null = obj.body;
        // Heal legacy R2 objects whose customMetadata.crc32 stored the IEEE 802.3 residue
        // constant `2144df1c` (from hashing u8 including its 4-byte trailer): read the verified
        // 4-byte LE trailer CRC32 directly while keeping zero-copy streaming for fresh uploads.
        if (crc32Meta === '2144df1c') {
          const ab = await obj.arrayBuffer();
          respBody = ab;
          if (ab.byteLength >= 68) {
            crc32Meta = new DataView(ab, ab.byteLength - 4, 4)
              .getUint32(0, true)
              .toString(16)
              .padStart(8, '0');
          }
        }
        return new Response(respBody, {
          status: 200,
          headers: {
            'Content-Type': 'application/octet-stream',
            'Cache-Control': bypass ? 'no-store' : 'public, max-age=120, stale-while-revalidate=3600',
            ETag: obj.httpEtag,
            'X-Corpus-Source': 'r2',
            ...(ed25519Sig ? { 'X-PhysProof-Ed25519-Sig': ed25519Sig } : {}),
            ...(crc32Meta ? { 'X-PhysProof-CRC32': crc32Meta } : {}),
            ...SECURITY_HEADERS,
            ...READONLY_AGENT_HEADERS,
          },
        });
      },
      bypass
    );
  }

  const proofMatch = pathname.match(/^\/proof-([a-zA-Z0-9_-]{1,64})\.ndjson\.gz$/);
  if (proofMatch) {
    return handleProofBlob(proofMatch[1], request, env, ctx);
  }

  const dossierMatch = pathname.match(/^\/dossier-([a-zA-Z0-9_-]{1,64})\.json$/);
  if (dossierMatch) {
    return handleDossierShard(dossierMatch[1], request, env, ctx);
  }

  const plainMatch = pathname.match(/^\/plain-([a-zA-Z0-9_-]{1,64})\.json$/);
  if (plainMatch) {
    return handlePlainShard(plainMatch[1], request, env, ctx);
  }

  if (pathname === '/pci-simplex.bin') {
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      `${url.origin}/pci-simplex.bin`,
      request,
      ctx,
      async () => {
        try {
          const obj = await env.CORPUS_R2.get('head/pci-simplex.bin');
          if (obj) {
            return new Response(obj.body, {
              status: 200,
              headers: {
                'Content-Type': 'application/octet-stream',
                'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
                ETag: obj.httpEtag,
                'X-Corpus-Source': 'r2',
                ...SECURITY_HEADERS,
                ...READONLY_AGENT_HEADERS,
              },
            });
          }
        } catch (_) {}
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/pci-simplex.bin', request.url)));
        if (assetRes.status !== 404) {
          return withReadonlyAgentHeaders(assetRes, {
            'Content-Type': 'application/octet-stream',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            'X-Corpus-Source': 'assets',
          });
        }
        return readonlyJsonResponse({ error: 'pci_simplex_not_published' }, 404, { 'Cache-Control': 'public, max-age=60' });
      },
      bypass
    );
  }

  if (pathname === '/rlvr-dossiers.jsonl') {
    const bypass = url.searchParams.has('nocache') && (await isAuthorizedSyncBypass(request, env));
    return withEdgeCache(
      `${url.origin}/rlvr-dossiers.jsonl`,
      request,
      ctx,
      async () => {
        try {
          const obj = await env.CORPUS_R2.get('head/rlvr-dossiers.jsonl');
          if (obj) {
            return new Response(obj.body, {
              status: 200,
              headers: {
                'Content-Type': 'application/x-ndjson; charset=utf-8',
                'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
                ETag: obj.httpEtag,
                'X-Corpus-Source': 'r2',
                ...SECURITY_HEADERS,
                ...READONLY_AGENT_HEADERS,
              },
            });
          }
        } catch (_) {}
        const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/rlvr-dossiers.jsonl', request.url)));
        if (assetRes.status !== 404) {
          return withReadonlyAgentHeaders(assetRes, {
            'Content-Type': 'application/x-ndjson; charset=utf-8',
            'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
            'X-Corpus-Source': 'assets',
          });
        }
        return readonlyJsonResponse({ error: 'rlvr_dossiers_not_published' }, 404, { 'Cache-Control': 'public, max-age=60' });
      },
      bypass
    );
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
      if (op === 'ingest' || (op !== null && op.startsWith('ingest&'))) {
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
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ error: 'method_not_allowed' }, 405, {
        Allow: 'GET, HEAD, POST, PUT, OPTIONS',
      });
    }
    if (url.searchParams.has('log')) {
      return handleLogQuery(request, env, ctx);
    }
    if (url.searchParams.has('src')) {
      // Browser top-level document navigations to /?src=... boot the observatory SPA + Lean/Markdown Viewer;
      // API fetch/curl/agent calls (Accept: application/json, format=json/raw, or non-document Sec-Fetch-Dest) get the raw source JSON/text proxy.
      const fmtParam = (url.searchParams.get('format') || '').toLowerCase();
      const secDest = (request.headers.get('Sec-Fetch-Dest') || '').toLowerCase();
      const acceptHdr = (request.headers.get('Accept') || '').toLowerCase();
      const wantsBrowserSpa =
        !fmtParam &&
        (secDest === 'document' || (acceptHdr.includes('text/html') && !acceptHdr.includes('application/json')));
      if (wantsBrowserSpa) {
        return handleRootHtml(request, env, ctx);
      }
      return handleSourceQuery(request, env, ctx);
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
  if (pathname === '/control-cert.json') {
    return withEdgeCache(`${url.origin}/control-cert.json`, request, ctx, async () => {
      const certRes = await env.ASSETS.fetch(new Request(new URL('/control-cert.json', request.url)));
      if (certRes.status === 404) {
        return readonlyJsonResponse({ error: 'control_cert_not_found' }, 404, { 'Cache-Control': 'public, max-age=60' });
      }
      return withReadonlyAgentHeaders(certRes, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
        'X-Corpus-Source': 'assets',
      });
    });
  }
  const assetRes = await env.ASSETS.fetch(request);
  if (assetRes.status !== 404) {
    if (
      pathname === '/llms.txt' ||
      pathname === '/agent-prompt.txt' ||
      pathname === '/robots.txt' ||
      pathname.startsWith('/papers/')
    ) {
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

  // Explicit legacy aliases only; all other unknown subpaths return strict 404 (Pure Single-URL `/` architecture, zero soft-404s)
  if (pathname === '/live') return Response.redirect(new URL('/#live', request.url), 302);
  if (pathname === '/analytics') return Response.redirect(new URL('/#telemetry', request.url), 302);
  return readonlyJsonResponse(
    {
      error: 'not_found',
      message: 'Pure Single-URL observatory: use / with #hash views, /?log=..., /?src=..., or /mcp.',
      root: `${url.origin}/`,
    },
    404,
    { 'Cache-Control': 'public, max-age=60' }
  );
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
