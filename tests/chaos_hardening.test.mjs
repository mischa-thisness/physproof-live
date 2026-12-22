import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { isSafeHref } from '../public/md_viewer.js';
import {
  DOSSIER_AREAS,
  handleDiscoveryRoute,
  handleMcpRequest,
} from '../src/agent_interop.ts';
import { processLabPiManifestPut } from '../src/lab_pi_guard.ts';
import { processLabQuestManifestPut } from '../src/lab_quest_guard.ts';
import { processLabZetaManifestPut } from '../src/lab_zeta_guard.ts';

const ROOT = path.resolve(import.meta.dirname, '..');

function makeMockEnv() {
  return {
    CORPUS_R2: { get: async () => null },
    ASSETS: {
      fetch: async (req) => {
        const u = new URL(req.url);
        const filePath = path.join(ROOT, 'public', u.pathname.replace(/^\/+/, ''));
        if (!fs.existsSync(filePath)) return new Response('Not Found', { status: 404 });
        return new Response(fs.readFileSync(filePath), {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8' },
        });
      },
    },
    LIVE_TRACE: {
      getByName: (room) => ({
        getStatus: async () => ({ active: false, total_events: 7, active_module: '', room }),
        getBuildHeader: async () => null,
        getActiveModules: async () => [],
        getEventsPage: async () => ({
          events: [{ seq: 1, ts: 1700000000000, kind: 'status', module: room, text: `room=${room} ok` }],
          has_more_before: false,
          has_more_after: false,
        }),
        getAllBuildRuns: async () => [],
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({
          now: Date.now(),
          dashboard_viewers: 0,
          totals: { total_events: 10, total_sessions: 2, generic_bot_sessions: 0 },
          human_totals: { total_sessions: 2, median_ttfb_ms: 10, median_boot_ms: 8, http3_pct: 100, webgpu_pct: 100 },
          agent_totals: { total_sessions: 0, total_events: 0 },
          breakdowns: {},
          human_breakdowns: {},
          agent_breakdowns: {},
          bot_breakdowns: {},
          sessions: [],
          recent_agents: [],
          events: [],
          build: null,
        }),
      }),
    },
  };
}

test('Chaos 1: edge.wasm ssr_hydrate_html bounds check, single boot emission & strict engine shard regex', async () => {
  const bytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  const { instance } = await WebAssembly.instantiate(bytes);
  const e = instance.exports;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  // Repeated <!--PPL_BOOT--> placeholder must only emit the boot script once
  const html = '<html><!--PPL_BOOT--><span id="head-sha">x</span><!--PPL_BOOT--></html>';
  const htmlB = enc.encode(html);
  const revB = enc.encode('0.18.27');
  const bootB = enc.encode('<script id="ppl-boot">{"ok":true}</script>');
  const idB = enc.encode('head-sha');
  const valB = enc.encode('85fc9317');
  const metaLen = 7 + revB.byteLength + bootB.byteLength + 3 + idB.byteLength + valB.byteLength;
  const totalIn = htmlB.byteLength + metaLen;
  const ptr = e.scratch_ptr(totalIn + 16);
  assert.ok(ptr > 0);
  const mem = new Uint8Array(e.memory.buffer);
  const dv = new DataView(e.memory.buffer);
  mem.set(htmlB, ptr);
  let pos = ptr + htmlB.byteLength;
  dv.setUint16(pos, revB.byteLength, true);
  dv.setUint32(pos + 2, bootB.byteLength, true);
  pos += 6;
  mem.set(revB, pos); pos += revB.byteLength;
  mem.set(bootB, pos); pos += bootB.byteLength;
  mem[pos++] = 1;
  mem[pos++] = idB.byteLength;
  dv.setUint16(pos, valB.byteLength, true); pos += 2;
  mem.set(idB, pos); pos += idB.byteLength;
  mem.set(valB, pos); pos += valB.byteLength;

  const outLen = e.ssr_hydrate_html(htmlB.byteLength, metaLen);
  assert.ok(outLen > 0, 'Expected non-zero hydrated HTML output');
  const outStart = (ptr + totalIn + 15) & ~15;
  const outHtml = dec.decode(new Uint8Array(e.memory.buffer, outStart, outLen));
  const bootMatches = outHtml.match(/<script id="ppl-boot">/g) || [];
  assert.equal(bootMatches.length, 1, '<!--PPL_BOOT--> must be emitted at most once');
  assert.ok(outHtml.includes('>85fc9317<'));

  // Oversized lengths beyond memory must fail closed (return 0) without trapping
  assert.equal(e.ssr_hydrate_html(0x4000000, 16), 0);
  assert.equal(e.ssr_hydrate_html(16, 0x4000000), 0);

  // Worker digits-only regex parity for /engine-nodes-<digits>.bin
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(workerSrc.includes('/^\\/engine-nodes-[0-9]{1,8}\\.bin$/'));
});

test('Chaos 2: MCP POST DoS guards (32 KiB limit, batch <= 8 cap, non-object rejection) & lab room parity', async () => {
  const env = makeMockEnv();
  const postRaw = (raw) =>
    handleMcpRequest(
      new Request('https://mcp.physproof.thisness.us/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: raw,
      }),
      env
    );

  // 1. Oversized payload (> 32 KiB) -> 413
  const bigRes = await postRaw('{"jsonrpc":"2.0","id":1,"method":"ping","pad":"' + 'x'.repeat(34000) + '"}');
  assert.equal(bigRes.status, 413);

  // 2. Oversized batch (> 8) -> 400
  const batch9 = Array.from({ length: 9 }, (_, i) => ({ jsonrpc: '2.0', id: i + 1, method: 'ping' }));
  const batchRes = await postRaw(JSON.stringify(batch9));
  assert.equal(batchRes.status, 400);

  // 3. Valid small batch (<= 8) -> 200
  const batch2 = [
    { jsonrpc: '2.0', id: 1, method: 'ping' },
    { jsonrpc: '2.0', id: 2, method: 'ping' },
  ];
  const okBatch = await postRaw(JSON.stringify(batch2));
  assert.equal(okBatch.status, 200);
  const okBatchJson = await okBatch.json();
  assert.equal(okBatchJson.length, 2);

  // 4. JSON null / primitive -> 400
  assert.equal((await postRaw('null')).status, 400);
  assert.equal((await postRaw('"hello"')).status, 400);
  assert.equal((await postRaw('123')).status, 400);

  // 5. physproof_live_feed accepts room='lab'
  const labRes = await postRaw(
    JSON.stringify({
      jsonrpc: '2.0',
      id: 42,
      method: 'tools/call',
      params: { name: 'physproof_live_feed', arguments: { room: 'lab', limit: 5 } },
    })
  );
  assert.equal(labRes.status, 200);
  const labJson = await labRes.json();
  const payload = JSON.parse(labJson.result.content[0].text);
  assert.equal(payload.room, 'lab');

  // 6. DOSSIER_AREAS covers all 22 live verified areas (19 on disk incl. quantuminfo & vendor-ellipticpdes + 3 R2-retained)
  assert.ok(DOSSIER_AREAS.includes('quantuminfo') && DOSSIER_AREAS.includes('vendor-ellipticpdes'));
  assert.equal(DOSSIER_AREAS.length, 22);
});

test('Chaos 3: /.well-known/search emits Vary: Accept for both Markdown and JSON', async () => {
  const env = makeMockEnv();
  const mdRes = await handleDiscoveryRoute(
    '/.well-known/search',
    new Request('https://physproof.thisness.us/.well-known/search?q=Landauer'),
    env
  );
  assert.equal(mdRes?.status, 200);
  assert.equal(mdRes?.headers.get('Vary'), 'Accept');

  const jsonRes = await handleDiscoveryRoute(
    '/.well-known/search',
    new Request('https://physproof.thisness.us/.well-known/search?q=Landauer', {
      headers: { Accept: 'application/json' },
    }),
    env
  );
  assert.equal(jsonRes?.status, 200);
  assert.equal(jsonRes?.headers.get('Vary'), 'Accept');
});

test('Chaos 4: R2 append-only manifest guards enforce optimistic ETag onlyIf locking & return 409 on race', async () => {
  const dummyCrc = () => 'deadbeef';
  let capturedOpts = null;

  // Simulate concurrent race where R2 put returns null (conditional precondition failed)
  const racingR2 = {
    get: async () => ({
      etag: 'etag-v1',
      text: async () =>
        JSON.stringify({
          schema: 'ppl-lab-pi-v1',
          append_only: true,
          dispatches: [{ seq: 1, id: 'dp-1', title: 'first' }],
        }),
    }),
    put: async (_key, _val, opts) => {
      capturedOpts = opts;
      return null;
    },
  };

  const piPayload = JSON.stringify({
    schema: 'ppl-lab-pi-v1',
    append_only: true,
    dispatches: [
      { seq: 1, id: 'dp-1', title: 'first' },
      { seq: 2, id: 'dp-2', title: 'second' },
    ],
  });
  const piRes = await processLabPiManifestPut(piPayload, racingR2, dummyCrc);
  assert.equal(piRes.status, 409);
  assert.equal(piRes.body.error, 'lab_pi_concurrent_write_conflict');
  assert.deepEqual(capturedOpts?.onlyIf, { etagMatches: 'etag-v1' });

  // Verify initial create uses etagDoesNotMatch: '*' across Zeta & Quest guards too
  let zetaOpts = null;
  const zetaRace = await processLabZetaManifestPut(
    JSON.stringify({ schema: 'ppl-lab-zeta-v1', append_only: true, dispatches: [{ seq: 1, id: 'z-1' }] }),
    {
      get: async () => null,
      put: async (_k, _v, opts) => {
        zetaOpts = opts;
        return null;
      },
    },
    dummyCrc
  );
  assert.equal(zetaRace.status, 409);
  assert.deepEqual(zetaOpts?.onlyIf, { etagDoesNotMatch: '*' });

  let questOpts = null;
  const questRace = await processLabQuestManifestPut(
    JSON.stringify({
      schema: 'ppl-lab-quest-v1',
      append_only: true,
      entries: [],
      solved: [],
      blockers: [],
      discoveries: [],
    }),
    {
      get: async () => null,
      put: async (_k, _v, opts) => {
        questOpts = opts;
        return null;
      },
    },
    dummyCrc
  );
  assert.equal(questRace.status, 409);
  assert.deepEqual(questOpts?.onlyIf, { etagDoesNotMatch: '*' });
});

test('Chaos 5: md_viewer isSafeHref blocks control chars, protocol-relative // & dangerous schemes', () => {
  const blocked = [
    '',
    'javascript:alert(1)',
    'java\tscript:alert(1)',
    'java\nscript:alert(1)',
    'java\rscript:alert(1)',
    '\u0000javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'vbscript:msgbox(1)',
    '//evil.example/payload',
    '///evil.example/payload',
    'https://physproof.thisness.us/\u0007bell',
  ];
  for (const url of blocked) {
    assert.equal(isSafeHref(url), false, `Expected blocked href: ${JSON.stringify(url)}`);
  }

  const allowed = [
    '#section-1',
    '/meta.json',
    './TRUST.md',
    '../README.md',
    'docs/spec.md',
    'https://physproof.thisness.us/',
    'http://localhost:8787/',
    'mailto:ops@example.com',
  ];
  for (const url of allowed) {
    assert.equal(isSafeHref(url), true, `Expected allowed href: ${JSON.stringify(url)}`);
  }
});

test('Chaos 6: Wasm byte caps, SIMD graph.wasm shrink, & frontend/worker hardening invariants', async () => {
  const size = (rel) => fs.statSync(path.join(ROOT, rel)).size;
  assert.ok(size('public/app.js') <= 132_000, `app.js cap exceeded: ${size('public/app.js')}`);
  assert.ok(size('public/app.css') <= 160_000, `app.css cap exceeded: ${size('public/app.css')}`);
  assert.ok(size('public/log.wasm') < 16_384, `log.wasm cap exceeded: ${size('public/log.wasm')}`);
  assert.ok(size('public/ui.wasm') < 16_384, `ui.wasm cap exceeded: ${size('public/ui.wasm')}`);
  assert.ok(size('public/graph.wasm') < 32_768, `graph.wasm cap exceeded: ${size('public/graph.wasm')}`);
  assert.ok(size('public/tips.wasm') <= 640_000, `tips.wasm lazy cap exceeded: ${size('public/tips.wasm')} (+0 B cold boot)`);

  // graph.wasm load_pplg must fail cleanly (return 0) on truncated/invalid payload without trapping
  const graphWasm = await WebAssembly.instantiate(fs.readFileSync(path.join(ROOT, 'public', 'graph.wasm')));
  assert.equal(graphWasm.instance.exports.load_pplg(16), 0);

  // Worker security & caching invariants
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(workerSrc.includes('method_not_allowed') && workerSrc.includes('405'));
  assert.ok(workerSrc.includes('If-None-Match') && workerSrc.includes('status: 304'));
  assert.ok(workerSrc.includes('AbortSignal.timeout(8000)'));
  assert.ok(workerSrc.includes('doDegraded'));
  assert.ok(/ASSET_REV = '\d+\.\d+\.\d+'/.test(workerSrc) && /ROOT_CACHE_PATH = '\/__edge_root_v\d+'/.test(workerSrc));

  // Hidden-view lifecycle pause & stale count invariants
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('riscvController?.setPaused?.(!isRiscv)'));
  assert.ok(appSrc.includes('labController?.setPaused?.(mode !== \'lab\')'));
  assert.ok(appSrc.includes("currentMode !== 'soc' || Boolean(st['soc-wave'])"));
  assert.ok(appSrc.includes("currentMode !== 'control' || Boolean(st['ctrl-phase'] && st['ctrl-osc'])"));

  const counts = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'counts.json'), 'utf8'));
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.ok(htmlSrc.includes(`id="stack-proof-cnt">${counts.proofs_total}<`));
});
