/**
 * PhysProof Live — Pure Single-URL Bare-Metal Cloudflare Worker
 *
 * Entire application lives directly on `https://physproof.thisness.us/`:
 * - GET / (browser)           -> HTML shell with live R2 metadata + latest Colab build + inlined 1.6 KB Rust Wasm (1 RTT!)
 *                                + 103 Early Hints Link preload for `/physproof.bin` + full Accept-CH Client Hints
 * - GET / (Upgrade: websocket)-> Multiplexed root WebSocket (`wss://physproof.thisness.us/?ch=live&room=main|lean-os` or `?ch=telemetry`)
 * - POST / (X-GitHub-Event)   -> Constant-time HMAC-SHA256 verified GitHub push sync -> repository_dispatch
 * - POST / (X-PhysProof-Op)   -> Constant-time Bearer-authenticated live trace & build ingest (`?room=main|lean-os`) -> LiveTraceRoom + TelemetryHub + R2
 * - POST / (default JSON)     -> Passive browser/viewport/GPU telemetry -> Workers Analytics Engine + TelemetryHub DO
 * - PUT /                     -> Constant-time Bearer-authenticated R2 publisher (`X-PhysProof-File`)
 * - GET /physproof.bin        -> R2 live PPL2 packed binary (`application/x-protobuf`, RFC 9842 `Use-As-Dictionary`)
 * - GET /graph.bin            -> R2 live PPLG GPU-aligned dependency DAG binary
 * - GET /tags.json            -> R2 permanent PP-XXXX pillar/landmark tags & literature citations
 * - GET /proofs.json          -> R2 manifest of lean4export v3.1.0 proof closures for nanoda_lib kernel.wasm
 * - GET /proof-<k>.ndjson.gz  -> R2 gzipped lean4export v3.1.0 proof closure blob
 * - GET /lean-os.json         -> R2 verified lean-os RV64GC ROMs & superoptimization trace manifest
 */

import { LiveTraceRoom, type IngestBatch } from './live_trace_room';
import {
  TelemetryHub,
  type ClientTelemetryPayload,
  type EdgeContext,
} from './telemetry_hub';

export { LiveTraceRoom, TelemetryHub };

const EARLY_HINTS_LINK = '</physproof.bin>; rel=preload; as=fetch; crossorigin';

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

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function escapeJsonForScript(raw: string): string {
  return raw.replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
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

async function readLatestBuildR2(env: Env, key = 'builds/latest.json'): Promise<unknown> {
  try {
    const obj = await env.CORPUS_R2.get(key);
    if (obj) return await obj.json();
  } catch (_) {}
  return null;
}

async function handleRootHtml(request: Request, env: Env): Promise<Response> {
  const liveStub = env.LIVE_TRACE.getByName('main');
  const leanOsStub = env.LIVE_TRACE.getByName('lean-os');
  const [htmlRes, wasmRes, metaPack, liveState, liveBuild, leanOsState, leanOsBuild] =
    await Promise.all([
      env.ASSETS.fetch(new Request(new URL('/index.html', request.url))),
      env.ASSETS.fetch(new Request(new URL('/physproof.wasm', request.url))),
      readLiveMeta(request, env),
      liveStub.getStatus().catch(() => null),
      liveStub.getBuildSnapshot().catch(() => null),
      leanOsStub.getStatus().catch(() => null),
      leanOsStub.getBuildSnapshot().catch(() => null),
    ]);
  const [buildSnap, buildLeanOsSnap] = await Promise.all([
    liveBuild ? Promise.resolve(liveBuild) : readLatestBuildR2(env, 'builds/latest.json'),
    leanOsBuild ? Promise.resolve(leanOsBuild) : readLatestBuildR2(env, 'builds/lean-os-latest.json'),
  ]);

  const [htmlText, wasmBuf] = await Promise.all([htmlRes.text(), wasmRes.arrayBuffer()]);
  const wasmB64 = bytesToBase64(new Uint8Array(wasmBuf));

  const bootPayload = escapeJsonForScript(
    JSON.stringify({
      meta: metaPack.meta,
      metaSource: metaPack.source,
      wasmB64,
      wasmBytes: wasmBuf.byteLength,
      live: liveState,
      liveLeanOs: leanOsState,
      build: buildSnap,
      buildLeanOs: buildLeanOsSnap,
      edge: {
        colo: (request.cf as Record<string, unknown> | undefined)?.colo || 'DEV',
        httpProtocol: (request.cf as Record<string, unknown> | undefined)?.httpProtocol || 'HTTP/1.1',
      },
    })
  );

  const injected = htmlText.replace(
    '<!--PPL_BOOT-->',
    `<script id="ppl-boot" type="application/json">${bootPayload}</script>`
  );

  const headers = new Headers(htmlRes.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=300');
  headers.set('Accept-CH', ACCEPT_CH);
  headers.set('Vary', 'Accept-Encoding, Sec-CH-UA, Sec-CH-UA-Platform');
  headers.set('Link', EARLY_HINTS_LINK);
  headers.set('X-Corpus-Source', metaPack.source);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);

  return new Response(injected, { status: 200, headers });
}

async function handleBinaryCorpus(request: Request, env: Env): Promise<Response> {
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
        },
      });
    }
  } catch (err) {
    console.error(JSON.stringify({ event: 'r2_bin_fallback', error: String(err) }));
  }

  const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/physproof.bin', request.url)));
  const headers = new Headers(assetRes.headers);
  headers.set('Content-Type', 'application/x-protobuf');
  headers.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
  headers.set('Use-As-Dictionary', 'match="/physproof.bin"');
  headers.set('X-Corpus-Source', 'assets');
  return new Response(assetRes.body, { status: assetRes.status, headers });
}

async function handleGraphBinary(request: Request, env: Env): Promise<Response> {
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
        },
      });
    }
  } catch (_) {}
  const assetRes = await env.ASSETS.fetch(new Request(new URL('/data/graph.bin', request.url)));
  const headers = new Headers(assetRes.headers);
  headers.set('Content-Type', 'application/x-protobuf');
  headers.set('Cache-Control', 'public, max-age=300, stale-while-revalidate=86400');
  headers.set('X-Corpus-Source', 'assets');
  return new Response(assetRes.body, { status: assetRes.status, headers });
}

async function handleTagsManifest(request: Request, env: Env): Promise<Response> {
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
        },
      });
    }
  } catch (_) {}
  return env.ASSETS.fetch(new Request(new URL('/data/tags.json', request.url)));
}

async function handleProofsManifest(request: Request, env: Env): Promise<Response> {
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
        },
      });
    }
  } catch (_) {}
  return env.ASSETS.fetch(new Request(new URL('/data/proofs.json', request.url)));
}

async function handleProofBlob(key: string, env: Env): Promise<Response> {
  const safe = key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  if (!safe) return jsonResponse({ error: 'invalid_proof_key' }, 400);
  const obj = await env.CORPUS_R2.get(`proofs/${safe}.ndjson.gz`);
  if (!obj) return jsonResponse({ error: 'proof_not_found' }, 404);
  return new Response(obj.body, {
    status: 200,
    headers: {
      'Content-Type': 'application/gzip',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      ETag: obj.httpEtag,
      ...SECURITY_HEADERS,
    },
  });
}

async function handleLeanOsManifest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const bypassCache = url.searchParams.has('v') || url.searchParams.has('nocache');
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
        },
      });
    }
  } catch (_) {}
  return env.ASSETS.fetch(new Request(new URL('/data/lean-os.json', request.url)));
}

async function handleRootWebSocket(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const channel = url.searchParams.get('ch') || 'live';
  if (channel === 'telemetry') {
    return env.TELEMETRY_HUB.getByName('global').fetch(request);
  }
  const room =
    (url.searchParams.get('room') || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'main';
  return env.LIVE_TRACE.getByName(room).fetch(request);
}

async function handleLiveIngest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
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
  const room =
    (url.searchParams.get('room') || 'main').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'main';
  const res = await env.LIVE_TRACE.getByName(room).ingest(batch);
  if (res.build) {
    const snap = res.build;
    const shouldArchive =
      batch.build?.status === 'completed' ||
      batch.build?.status === 'failed' ||
      Boolean(batch.build?.host) ||
      Boolean(batch.build?.modules?.length);
    const r2Key = room === 'main' ? 'builds/latest.json' : `builds/${room}-latest.json`;
    ctx.waitUntil(
      Promise.all([
        room === 'main'
          ? env.TELEMETRY_HUB.getByName('global')
              .recordBuild(snap)
              .catch((err) =>
                console.error(JSON.stringify({ event: 'telemetry_build_err', error: String(err) }))
              )
          : Promise.resolve(),
        shouldArchive
          ? env.CORPUS_R2.put(r2Key, JSON.stringify(snap), {
              httpMetadata: { contentType: 'application/json; charset=utf-8' },
            }).catch((err) => console.error(JSON.stringify({ event: 'r2_build_archive_err', error: String(err) })))
          : Promise.resolve(),
      ])
    );
  }
  return jsonResponse({ ok: res.ok, room, latest_seq: res.latest_seq, viewers: res.viewers }, 200, {
    'Cache-Control': 'no-store',
  });
}

async function handleTelemetryIngest(
  request: Request,
  env: Env,
  ctx: ExecutionContext
): Promise<Response> {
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

  ctx.waitUntil(
    env.TELEMETRY_HUB.getByName('global')
      .record({ ...payload, sid }, edge)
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

  if (target === 'graph.bin') {
    const buf = await request.arrayBuffer();
    if (buf.byteLength < 32) return jsonResponse({ error: 'invalid_pplg_size' }, 400);
    const magic = new TextDecoder().decode(new Uint8Array(buf, 0, 4));
    if (magic !== 'PPLG') return jsonResponse({ error: 'invalid_pplg_magic' }, 400);
    await env.CORPUS_R2.put('head/graph.bin', buf, {
      httpMetadata: { contentType: 'application/x-protobuf' },
    });
    return jsonResponse({ ok: true, file: 'graph.bin', bytes: buf.byteLength });
  }

  if (target === 'proofs/manifest.json') {
    const text = await request.text();
    JSON.parse(text);
    await env.CORPUS_R2.put('proofs/manifest.json', text, {
      httpMetadata: { contentType: 'application/json; charset=utf-8' },
    });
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
      env.LIVE_TRACE.getByName('lean-os')
        .ingest({
          session_id: 'lean-os-sync',
          active: true,
          active_module: 'LeanOS.BootProof',
          model: 'Lean 4 + QEMU',
          events: [{ kind: 'lean', module: 'LeanOS.BootProof', text: summary }],
        })
        .catch((err) => console.error(JSON.stringify({ event: 'lean_os_sync_notify_err', error: String(err) })))
    );
    return jsonResponse({ ok: true, file: 'riscv/lean-os.json', bytes: text.length });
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
    return jsonResponse({ ok: true, file: 'tags.json', count: parsed.count ?? 0, bytes: text.length });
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

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { pathname } = url;

    if (pathname === '/physproof.bin') {
      return handleBinaryCorpus(request, env);
    }

    if (pathname === '/graph.bin') {
      return handleGraphBinary(request, env);
    }

    if (pathname === '/tags.json') {
      return handleTagsManifest(request, env);
    }

    if (pathname === '/proofs.json') {
      return handleProofsManifest(request, env);
    }

    if (pathname === '/lean-os.json') {
      return handleLeanOsManifest(request, env);
    }

    const proofMatch = pathname.match(/^\/proof-([a-zA-Z0-9_-]{1,64})\.ndjson\.gz$/);
    if (proofMatch) {
      return handleProofBlob(proofMatch[1], env);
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
        if (request.headers.get('X-PhysProof-Op') === 'ingest') {
          return handleLiveIngest(request, env, ctx);
        }
        return handleTelemetryIngest(request, env, ctx);
      }
      if (request.method === 'PUT') {
        return handleSyncUpload(request, env, ctx);
      }
      return handleRootHtml(request, env);
    }

    // Serve static assets (/app.css, /app.js, /telemetry.js, /fonts/*, /llms.txt, /robots.txt)
    const assetRes = await env.ASSETS.fetch(request);
    if (assetRes.status !== 404) return assetRes;

    // Clean redirect for any legacy subpaths back into the single root app
    if (pathname === '/live') return Response.redirect(new URL('/#live', request.url), 302);
    if (pathname === '/analytics') return Response.redirect(new URL('/#telemetry', request.url), 302);
    return Response.redirect(new URL('/', request.url), 302);
  },
} satisfies ExportedHandler<Env>;
