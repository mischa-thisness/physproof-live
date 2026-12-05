/**
 * PhysProof Live — Bare-Metal Cloudflare Worker
 *
 * Routes:
 * - Static Assets ($0 unlimited direct edge hits for /app.css, /app.js, /physproof.wasm, /fonts/*)
 * - GET / & /live & /analytics -> Static HTML + 103 Early Hints + Accept-CH Client Hints
 * - GET /api/head              -> R2 live head metadata (falls back to Static Assets)
 * - GET /api/index.bin         -> R2 live PPL2 packed binary (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`)
 * - GET /api/live/status       -> LiveTraceRoom DO session & viewer status
 * - GET /ws/live               -> WebSocket upgrade -> LiveTraceRoom DO (Hibernation + SQLite replay)
 * - POST /api/live/ingest      -> Bearer-authenticated batch ingest from physproof-streamd
 * - POST /api/telemetry        -> Merges request.cf + Client Hints + browser/viewport/GPU -> Workers Analytics Engine + TelemetryHub DO
 * - GET /api/telemetry/summary -> Full live telemetry snapshot & breakdowns from TelemetryHub DO
 * - GET /ws/telemetry          -> Live WebSocket feed to /analytics observatory
 * - POST /webhook/github       -> HMAC-SHA256 verified GitHub push sync
 * - PUT /api/sync/corpus       -> Bearer-authenticated R2 corpus publisher
 */

import { LiveTraceRoom, type IngestBatch } from './live_trace_room';
import {
  TelemetryHub,
  type ClientTelemetryPayload,
  type EdgeContext,
} from './telemetry_hub';

export { LiveTraceRoom, TelemetryHub };

const EARLY_HINTS_LINK =
  '</physproof.wasm>; rel=preload; as=fetch; crossorigin, </api/index.bin>; rel=preload; as=fetch; crossorigin';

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

function extractEdgeContext(request: Request): EdgeContext {
  const cf = (request.cf || {}) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  const h = (name: string) => (request.headers.get(name) || '').slice(0, 128);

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
  };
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

async function handleHead(request: Request, env: Env): Promise<Response> {
  try {
    const obj = await env.CORPUS_R2.get('head/meta.json');
    if (obj) {
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=30, stale-while-revalidate=3600',
          ETag: obj.httpEtag,
          'X-Corpus-Source': 'r2',
          ...SECURITY_HEADERS,
        },
      });
    }
  } catch (err) {
    console.error(JSON.stringify({ event: 'r2_head_fallback', error: String(err) }));
  }

  const assetUrl = new URL('/data/meta.json', request.url);
  const assetRes = await env.ASSETS.fetch(new Request(assetUrl, { method: 'GET' }));
  const headers = new Headers(assetRes.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=3600');
  headers.set('X-Corpus-Source', 'assets');
  return new Response(assetRes.body, { status: assetRes.status, headers });
}

async function handleIndexBin(request: Request, env: Env): Promise<Response> {
  try {
    const obj = await env.CORPUS_R2.get('head/physproof.bin');
    if (obj) {
      return new Response(obj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/x-protobuf',
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400',
          'Use-As-Dictionary': 'match="/api/index.bin"',
          ETag: obj.httpEtag,
          'X-Corpus-Source': 'r2',
          ...SECURITY_HEADERS,
        },
      });
    }
  } catch (err) {
    console.error(JSON.stringify({ event: 'r2_bin_fallback', error: String(err) }));
  }

  const assetUrl = new URL('/data/physproof.bin', request.url);
  const assetRes = await env.ASSETS.fetch(new Request(assetUrl, { method: 'GET' }));
  const headers = new Headers(assetRes.headers);
  headers.set('Content-Type', 'application/x-protobuf');
  headers.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
  headers.set('Use-As-Dictionary', 'match="/api/index.bin"');
  headers.set('X-Corpus-Source', 'assets');
  return new Response(assetRes.body, { status: assetRes.status, headers });
}

function getRoomStub(env: Env, url: URL) {
  const roomName =
    (url.searchParams.get('room') || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'main';
  return env.LIVE_TRACE.getByName(roomName);
}

async function handleLiveStatus(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const stub = getRoomStub(env, url);
  const [liveState, headRes] = await Promise.all([stub.getStatus(), handleHead(request, env)]);

  let headSha = 'unknown';
  try {
    const meta = (await headRes.json()) as { head_sha?: string };
    if (meta.head_sha) headSha = meta.head_sha;
  } catch (_) {}

  const wsProto = url.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${wsProto}//${url.host}/ws/live`;

  return jsonResponse(
    {
      status: 'ok',
      phase: env.PHASE || 'phase-2',
      mode: liveState.active ? 'streaming' : 'standby',
      active: liveState.active,
      ws_url: wsUrl,
      repo: env.PHYSPROOF_REPO || 'mischa-thisness/PhysProof',
      head_sha: headSha,
      session: liveState,
    },
    200,
    { 'Cache-Control': 'no-store' }
  );
}

async function handleLiveWs(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  return getRoomStub(env, url).fetch(request);
}

async function handleLiveIngest(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
  const expected = (env as unknown as Record<string, string | undefined>).LIVE_INGEST_TOKEN;
  if (!expected) return jsonResponse({ error: 'live_ingest_token_not_configured' }, 503);
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !(await constantTimeEqual(token, expected))) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }
  let batch: IngestBatch;
  try {
    batch = (await request.json()) as IngestBatch;
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }
  const url = new URL(request.url);
  const res = await getRoomStub(env, url).ingest(batch);
  return jsonResponse(res, 200, { 'Cache-Control': 'no-store' });
}

async function handleTelemetryIngest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
  const contentLen = parseInt(request.headers.get('content-length') || '0', 10);
  if (contentLen > 32768) return jsonResponse({ error: 'payload_too_large' }, 413);

  let payload: ClientTelemetryPayload;
  try {
    payload = (await request.json()) as ClientTelemetryPayload;
  } catch (_) {
    return jsonResponse({ error: 'invalid_json' }, 400);
  }

  const edge = extractEdgeContext(request);
  const sid = (payload.sid || crypto.randomUUID()).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const kind = (payload.kind || 'boot').slice(0, 16);

  // 1. Fire-and-forget write to Cloudflare Workers Analytics Engine (20 blobs + 20 doubles, 0 ms latency)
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

  // 2. Persist live session & broadcast delta to /analytics WebSocket viewers in background
  ctx.waitUntil(
    env.TELEMETRY_HUB.getByName('global')
      .record({ ...payload, sid }, edge)
      .catch((err) => {
        console.error(JSON.stringify({ event: 'telemetry_hub_err', error: String(err) }));
      })
  );

  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store', ...SECURITY_HEADERS } });
}

async function handleTelemetrySummary(env: Env): Promise<Response> {
  const snap = await env.TELEMETRY_HUB.getByName('global').getSnapshot();
  return jsonResponse(snap, 200, { 'Cache-Control': 'no-store' });
}

async function handleTelemetryWs(request: Request, env: Env): Promise<Response> {
  return env.TELEMETRY_HUB.getByName('global').fetch(request);
}

async function handleGitHubWebhook(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
  if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405);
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
    message: (payload.head_commit?.message || '').split('\n')[0].slice(0, 140),
  };

  console.log(JSON.stringify({ event: 'github_push_received', ...pushRecord }));

  ctx.waitUntil(
    (async () => {
      await env.CORPUS_R2.put('events/latest-push.json', JSON.stringify(pushRecord), {
        httpMetadata: { contentType: 'application/json; charset=utf-8' },
      });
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

async function handleSyncUpload(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'PUT') return jsonResponse({ error: 'method_not_allowed' }, 405);
  const expected = (env as unknown as Record<string, string | undefined>).SYNC_TOKEN;
  if (!expected) return jsonResponse({ error: 'sync_token_not_configured' }, 503);
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  if (!token || !(await constantTimeEqual(token, expected))) {
    return jsonResponse({ error: 'unauthorized' }, 401);
  }

  const url = new URL(request.url);
  const target = url.searchParams.get('file');
  const sha = (url.searchParams.get('sha') || '').replace(/[^0-9a-f]/gi, '').slice(0, 40);

  if (target === 'physproof.bin') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 64) return jsonResponse({ error: 'invalid_ppl2_size' }, 400);
    const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
    if (magic !== 'PPL2') return jsonResponse({ error: 'invalid_ppl2_magic' }, 400);
    await env.CORPUS_R2.put('head/physproof.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
    });
    if (sha) {
      await env.CORPUS_R2.put(`snapshots/${sha}/physproof.bin`, buf, {
        httpMetadata: { contentType: 'application/x-protobuf' },
      });
    }
    return jsonResponse({ ok: true, file: 'physproof.bin', bytes: buf.byteLength, sha });
  }

  if (target === 'meta.json') {
    const text = await request.text();
    const parsed = JSON.parse(text) as { schema?: string; head_sha?: string };
    if (parsed.schema !== 'ppl2' || !parsed.head_sha) {
      return jsonResponse({ error: 'invalid_meta_schema' }, 400);
    }
    await env.CORPUS_R2.put('head/meta.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
    return jsonResponse({ ok: true, file: 'meta.json', head_sha: parsed.head_sha });
  }

  return jsonResponse({ error: 'invalid_file_param' }, 400);
}

async function serveHtmlAsset(request: Request, env: Env, assetPath: string): Promise<Response> {
  const res = await env.ASSETS.fetch(new Request(new URL(assetPath, request.url)));
  const headers = new Headers(res.headers);
  headers.set('Accept-CH', ACCEPT_CH);
  headers.set('Vary', 'Accept-Encoding, Sec-CH-UA, Sec-CH-UA-Platform');
  if (assetPath === '/index.html') {
    headers.set('Link', EARLY_HINTS_LINK);
  }
  return new Response(res.body, { status: res.status, headers });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/api/head') return handleHead(request, env);
    if (pathname === '/api/index.bin') return handleIndexBin(request, env);
    if (pathname === '/api/live/status') return handleLiveStatus(request, env);
    if (pathname === '/api/live/ingest') return handleLiveIngest(request, env);
    if (pathname === '/ws/live') return handleLiveWs(request, env);
    if (pathname === '/api/telemetry') return handleTelemetryIngest(request, env, ctx);
    if (pathname === '/api/telemetry/summary') return handleTelemetrySummary(env);
    if (pathname === '/ws/telemetry') return handleTelemetryWs(request, env);
    if (pathname === '/webhook/github') return handleGitHubWebhook(request, env, ctx);
    if (pathname === '/api/sync/corpus') return handleSyncUpload(request, env);

    if (pathname === '/favicon.ico') {
      return env.ASSETS.fetch(new Request(new URL('/favicon.svg', request.url)));
    }
    if (pathname === '/analytics') {
      return serveHtmlAsset(request, env, '/analytics.html');
    }
    if (pathname === '/live' || pathname === '/' || pathname === '/index.html') {
      return serveHtmlAsset(request, env, '/index.html');
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
