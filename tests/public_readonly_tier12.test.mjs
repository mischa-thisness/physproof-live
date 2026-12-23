import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DOSSIER_AREAS,
  LAB_SUITE_CONFIG,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_RESOURCE_TEMPLATES,
  MCP_TOOLS,
  handleDiscoveryRoute,
  handleMcpRequest,
} from '../src/agent_interop.ts';
import { decodePpleIndex, decodePpleShard } from '../src/pple_decode.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeTier12MockEnv() {
  const engineBin = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine.bin'));
  const shard3Bin = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine-nodes-3.bin'));
  return {
    CORPUS_R2: {
      get: async (key) => {
        if (key === 'engine/engine.bin') {
          return {
            arrayBuffer: async () => engineBin.buffer.slice(engineBin.byteOffset, engineBin.byteOffset + engineBin.byteLength),
            customMetadata: { crc32: '78474319', ed25519_sig: 'deadbeef'.repeat(16) },
          };
        }
        if (key === 'engine/engine-nodes-3.bin') {
          return {
            arrayBuffer: async () => shard3Bin.buffer.slice(shard3Bin.byteOffset, shard3Bin.byteOffset + shard3Bin.byteLength),
            customMetadata: { crc32: 'e80dfa75', ed25519_sig: 'cafebabe'.repeat(16) },
          };
        }
        return null;
      },
    },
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
        getStatus: async () => ({ session_id: `${room}-s`, active: false, total_events: 1 }),
        getBuildHeader: async () => null,
        getStatusAndBuildHeader: async () => ({ status: { session_id: `${room}-s`, active: false, total_events: 1 }, build: null }),
        getEventsPage: async () => ({ events: [] }),
        getFeedSnapshot: async () => ({ status: { session_id: `${room}-s`, active: false, total_events: 1 }, events_page: { events: [] }, recent_builds: [], active_modules: [] }),
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({ now: Date.now(), totals: { total_events: 1, total_sessions: 1 } }),
      }),
    },
  };
}

async function callMcp(env, method, params = {}) {
  const res = await handleMcpRequest(
    new Request('https://physproof.thisness.us/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env
  );
  assert.equal(res.status, 200);
  return { res, json: await res.json() };
}

test('Tier 1+2: PPLE v1 edge decoder handles real fixtures and fails closed on CRC32 tamper', () => {
  const rawIdx = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine.bin'));
  const idx = decodePpleIndex(rawIdx);
  assert.equal(idx.schema, 'pple-v1-json');
  assert.equal(idx.header.crc_ok, true);
  assert.equal(idx.summary.total_episodes, 31);
  assert.equal(idx.summary.total_cells, 18);
  assert.equal(idx.summary.tier_counts.class_a_kernel_verified, 21);
  assert.equal(idx.summary.tier_counts.class_c_empirical_unverified_by_kernel, 10);
  assert.equal(new Set(idx.episodes.map((e) => e.episode_id)).size, idx.episodes.length, 'engine.bin must have zero duplicate episode_ids');
  assert.equal(new Set(idx.cells.map((c) => c.cell_id)).size, idx.cells.length, 'engine.bin must have zero duplicate cell_ids');

  // Tamper 1 byte inside payload -> must reject with CRC32 mismatch
  const tampered = Buffer.from(rawIdx);
  tampered[70] ^= 0x01;
  assert.throws(() => decodePpleIndex(tampered), /pple_crc32_mismatch/);

  const rawShard = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine-nodes-3.bin'));
  const sh = decodePpleShard(rawShard);
  assert.equal(sh.schema, 'pple-v1-shard-json');
  assert.equal(sh.header.epoch_id, 3);
  assert.equal(sh.nodes.length, 16);
  assert.equal(sh.nodes[0].is_root, true);
});

test('Tier 1+2: PPLE v1 X-PhysProof-CRC32 & crc32_meta heal legacy IEEE residue 2144df1c and hash payload[0..n-4]', async () => {
  const engineBin = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine.bin'));
  const shard3Bin = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine-nodes-3.bin'));
  const baseEnv = makeTier12MockEnv();
  const legacyResidueEnv = {
    ...baseEnv,
    CORPUS_R2: {
      get: async (key) => {
        if (key === 'engine/engine.bin') {
          return {
            arrayBuffer: async () => engineBin.buffer.slice(engineBin.byteOffset, engineBin.byteOffset + engineBin.byteLength),
            customMetadata: { crc32: '2144df1c', ed25519_sig: 'deadbeef'.repeat(16) },
          };
        }
        if (key === 'engine/engine-nodes-3.bin') {
          return {
            arrayBuffer: async () => shard3Bin.buffer.slice(shard3Bin.byteOffset, shard3Bin.byteOffset + shard3Bin.byteLength),
            customMetadata: { crc32: '2144df1c', ed25519_sig: 'cafebabe'.repeat(16) },
          };
        }
        return null;
      },
    },
  };

  const { json: engJ } = await callMcp(legacyResidueEnv, 'tools/call', {
    name: 'physproof_engine_status',
    arguments: { epoch: 3 },
  });
  assert.equal(engJ.result.isError, false);
  const body = engJ.result.structuredContent;
  assert.notEqual(body.crc32_meta, '2144df1c', 'crc32_meta must not return universal IEEE residue 2144df1c');
  assert.equal(body.crc32_meta, body.header.crc32_hex);
  assert.equal(body.crc32_meta, '78474319');
  assert.notEqual(body.epoch_shard.crc32_meta, '2144df1c');
  assert.equal(body.epoch_shard.crc32_meta, body.epoch_shard.header.crc32_hex);
  assert.equal(body.epoch_shard.crc32_meta, 'e80dfa75');

  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(
    workerSrc.includes('crc32HexWasm(u8.subarray(0, u8.byteLength - 4))'),
    'worker.ts PUT path must compute PPLE v1 CRC32 over payload[0..n-4] rather than full u8 (residue 2144df1c)'
  );
  assert.ok(
    workerSrc.includes("if (crc32Meta === '2144df1c')"),
    'worker.ts GET /engine*.bin must heal legacy R2 residue metadata directly from verified 4-byte LE trailer'
  );
});

test('Tier 1+2: 6 new MCP tools, upgraded tools (sweep, phase2, semanticEdges graph, chronicle since), 8 new resources & completions/complete', async () => {
  const env = makeTier12MockEnv();

  assert.equal(MCP_TOOLS.length, 23);
  assert.equal(MCP_RESOURCES.length, 20);
  assert.equal(MCP_RESOURCE_TEMPLATES.length, 6);
  assert.equal(MCP_PROMPTS.length, 5);
  assert.ok(Object.prototype.hasOwnProperty.call(LAB_SUITE_CONFIG, 'sweep'));
  assert.ok(DOSSIER_AREAS.includes('quantuminfo') && DOSSIER_AREAS.includes('vendor-ellipticpdes'));

  // 1. initialize advertises completions capability
  const { json: initJ } = await callMcp(env, 'initialize', { protocolVersion: '2025-11-25' });
  assert.deepEqual(initJ.result.capabilities.completions, {});

  // 2. physproof_epistemic_quorum
  const { json: epJ } = await callMcp(env, 'tools/call', { name: 'physproof_epistemic_quorum', arguments: { section: 'summary' } });
  assert.equal(epJ.result.isError, false);
  assert.equal(epJ.result.structuredContent.statement_type, 'https://in-toto.io/Statement/v1');
  assert.ok(epJ.result.structuredContent.security_advisories_count >= 7);

  // 3. physproof_metal_status (full + ISA filter)
  const { json: mtJ } = await callMcp(env, 'tools/call', { name: 'physproof_metal_status', arguments: { isa: 'rv64gc' } });
  assert.equal(mtJ.result.isError, false);
  assert.equal(mtJ.result.structuredContent.isa?.id, 'rv64gc');
  assert.equal(mtJ.result.structuredContent.external_deps, 0);

  // 4. physproof_forge_status
  const { json: fgJ } = await callMcp(env, 'tools/call', { name: 'physproof_forge_status', arguments: { section: 'summary' } });
  assert.equal(fgJ.result.isError, false);
  assert.equal(fgJ.result.structuredContent.kernel_authority, 0);
  assert.equal(fgJ.result.structuredContent.core_runtime_zero_deps, true);
  assert.ok(fgJ.result.structuredContent.counts.guard_modules >= 8);
  assert.ok(fgJ.result.structuredContent.counts.guard_mutants_defined >= 145);
  assert.equal(fgJ.result.structuredContent.sim_memory?.forge_sim_schema, 'physproof-forge-sim/v1');
  assert.equal(fgJ.result.structuredContent.sim_memory?.system_sim_schema, 'physproof-system-sim/v1');
  assert.equal(fgJ.result.structuredContent.sim_memory?.model_floor, 'Gemini Neon');
  assert.equal(fgJ.result.structuredContent.sim_memory?.rule9_prune_ready, true);
  const forgeFile = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/forge-status.json'), 'utf8'));
  assert.deepEqual(fgJ.result.structuredContent.sim_memory, forgeFile.sim_memory, 'agents get the figures and marks of the file');

  // 4B. physproof_bench_status
  const { json: bnJ } = await callMcp(env, 'tools/call', { name: 'physproof_bench_status', arguments: { section: 'summary' } });
  assert.equal(bnJ.result.isError, false);
  assert.equal(bnJ.result.structuredContent.schema, 'physproof-bench/v1');
  assert.equal(bnJ.result.structuredContent.kernel_authority, 0);
  assert.equal(bnJ.result.structuredContent.planted_anti_goodhart_controls?.false_greens, 0);
  assert.ok(Array.isArray(bnJ.result.structuredContent.leaderboard) && bnJ.result.structuredContent.leaderboard.length >= 2);
  const { json: bnW } = await callMcp(env, 'tools/call', { name: 'physproof_bench_status', arguments: { section: 'waves' } });
  assert.equal(bnW.result.isError, false);
  assert.ok(Array.isArray(bnW.result.structuredContent.wave_history) && bnW.result.structuredContent.wave_history.length >= 2);
  assert.equal(bnW.result.structuredContent.ablation_summary?.forgesim_heldout_leakage_pct, 0);

  // 5. physproof_engine_status (decoded PPLE v1 index + Epoch 3 shard)
  const { json: engJ } = await callMcp(env, 'tools/call', {
    name: 'physproof_engine_status',
    arguments: { epoch: 3, trust_tier: 'class_a_kernel_verified', limit: 10 },
  });
  assert.equal(engJ.result.isError, false);
  assert.equal(engJ.result.structuredContent.available, true);
  assert.equal(engJ.result.structuredContent.summary.total_episodes, 31);
  assert.equal(engJ.result.structuredContent.episodes.length, 10);
  assert.ok(engJ.result.structuredContent.episodes.every((e) => e.trust_tier === 'class_a_kernel_verified'));
  assert.equal(engJ.result.structuredContent.epoch_shard.available, true);
  assert.equal(engJ.result.structuredContent.epoch_shard.nodes_total, 16);

  // 6. physproof_citations (exact BibTeX lookup + canonical lookup)
  const { json: citJ } = await callMcp(env, 'tools/call', { name: 'physproof_citations', arguments: { key: 'Hastings2007' } });
  assert.equal(citJ.result.isError, false);
  assert.equal(citJ.result.structuredContent.entry?.canonical_key, 'doi:10.1088/1742-5468/2007/08/p08024');
  assert.ok(citJ.result.structuredContent.total_entries >= 400);

  // 7. physproof_rlvr_query
  const { json: rlvrJ } = await callMcp(env, 'tools/call', { name: 'physproof_rlvr_query', arguments: { min_score: 20, limit: 5 } });
  assert.equal(rlvrJ.result.isError, false);
  assert.ok(rlvrJ.result.structuredContent.total_rows >= 1500);
  assert.equal(rlvrJ.result.structuredContent.rows.length, 5);
  assert.ok(rlvrJ.result.structuredContent.rows[0].gut_pci_score >= rlvrJ.result.structuredContent.rows[1].gut_pci_score);

  // 8. Upgraded physproof_lab_query (suite=sweep) & physproof_control_status (phase2)
  const { json: swJ } = await callMcp(env, 'tools/call', { name: 'physproof_lab_query', arguments: { suite: 'sweep' } });
  assert.equal(swJ.result.isError, false);
  assert.equal(swJ.result.structuredContent.suite, 'sweep');
  assert.ok(swJ.result.structuredContent.run_id);

  const { json: ctlJ } = await callMcp(env, 'tools/call', {
    name: 'physproof_control_status',
    arguments: { include_phase2: true, system: 'acrobot_hybrid4d' },
  });
  assert.equal(ctlJ.result.isError, false);
  assert.equal(ctlJ.result.structuredContent.phase2_controllers.system_id, 'acrobot_hybrid4d');
  assert.ok(ctlJ.result.structuredContent.phase2_controllers.system);

  // 9. Upgraded physproof_graph_query: surgical semanticEdges traversal + shortest path + grad-frontier
  const { json: coneJ } = await callMcp(env, 'tools/call', {
    name: 'physproof_graph_query',
    arguments: { module: 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge', direction: 'both', depth: 1, limit: 10 },
  });
  assert.equal(coneJ.result.isError, false);
  assert.equal(coneJ.result.structuredContent.found, true);
  assert.ok(coneJ.result.structuredContent.total_semantic_edges > 5000);
  assert.ok(Array.isArray(coneJ.result.structuredContent.upstream.items));

  const { json: gfJ } = await callMcp(env, 'tools/call', {
    name: 'physproof_graph_query',
    arguments: { only_zero_external: true, include_grad_frontier: true, limit: 10 },
  });
  assert.equal(gfJ.result.isError, false);
  const gfSum = gfJ.result.structuredContent.grad_frontier_summary;
  assert.ok(Number(gfSum.zero_external ?? gfSum.zero_mathlib) >= 88);
  assert.ok(gfJ.result.structuredContent.modules.every((m) => m.is_zero_external === true));

  // 10. Upgraded physproof_chronicle (since filter)
  const { json: chJ } = await callMcp(env, 'tools/call', {
    name: 'physproof_chronicle',
    arguments: { since: '2026-12-18' },
  });
  assert.equal(chJ.result.isError, false);
  assert.equal(chJ.result.structuredContent.schema, 'ppl-changes-v1');
  assert.ok(chJ.result.structuredContent.matched_milestones >= 1);

  // 11. New static resources & dynamic templates
  for (const uri of [
    'physproof://epistemic',
    'physproof://metal',
    'physproof://forge',
    'physproof://engine',
    'physproof://engine/3',
    'physproof://grad-frontier',
    'physproof://citations',
    'physproof://datasets',
    'physproof://changes',
    'physproof://dossier/quantuminfo',
    'physproof://dossier/vendor-ellipticpdes',
    'physproof://lab/sweep',
  ]) {
    const { json: rj } = await callMcp(env, 'resources/read', { uri });
    assert.ok(rj.result?.contents?.[0]?.text, `Resource ${uri} must resolve`);
  }

  // 12. New prompt + MCP 2025-11-25 completions/complete
  const { json: pJ } = await callMcp(env, 'prompts/get', { name: 'audit_quorum_and_coanchors', arguments: { focus: 'co_anchors' } });
  assert.ok(pJ.result.messages[0].content.text.includes('physproof_epistemic_quorum'));

  const { json: cmpSuite } = await callMcp(env, 'completions/complete', {
    ref: { type: 'ref/resource', uri: 'physproof://lab/{suite}' },
    argument: { name: 'suite', value: 'sw' },
  });
  assert.deepEqual(cmpSuite.result.completion.values, ['sweep']);

  const { json: cmpArea } = await callMcp(env, 'completions/complete', {
    ref: { type: 'ref/resource', uri: 'physproof://dossier/{area}' },
    argument: { name: 'area', value: 'quantum' },
  });
  assert.ok(cmpArea.result.completion.values.includes('quantuminfo'));
});

test('Tier 1+2: New public discovery & HTTP routes (/.well-known/graph, ro-crate, datasets, changes, feed.xml, CITATION.cff, openapi, sitemap)', async () => {
  const env = makeTier12MockEnv();

  // /.well-known/graph
  const gRes = await handleDiscoveryRoute(
    '/.well-known/graph',
    new Request('https://physproof.thisness.us/.well-known/graph?module=PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge&direction=both&depth=1'),
    env
  );
  assert.equal(gRes?.status, 200);
  const gJson = await gRes.json();
  assert.equal(gJson.found, true);
  assert.ok(gJson.total_semantic_edges > 5000);

  // /ro-crate-metadata.json
  const rcRes = await handleDiscoveryRoute('/ro-crate-metadata.json', new Request('https://physproof.thisness.us/ro-crate-metadata.json'), env);
  assert.equal(rcRes?.status, 200);
  assert.ok(rcRes?.headers.get('Content-Type')?.includes('application/ld+json'));
  const rcJson = await rcRes.json();
  assert.equal(rcJson['@context'], 'https://w3id.org/ro/crate/1.2/context');

  // /datasets.json
  const dsRes = await handleDiscoveryRoute('/datasets.json', new Request('https://physproof.thisness.us/datasets.json'), env);
  assert.equal(dsRes?.status, 200);
  const dsJson = await dsRes.json();
  assert.equal(dsJson['@type'], 'DataCatalog');
  assert.ok(dsJson.dataset.length >= 10);

  // /changes.json & /feed.xml
  const chRes = await handleDiscoveryRoute('/changes.json', new Request('https://physproof.thisness.us/changes.json?limit=5'), env);
  assert.equal(chRes?.status, 200);
  const chJson = await chRes.json();
  assert.equal(chJson.schema, 'ppl-changes-v1');
  assert.equal(chJson.milestones.length, 5);
  assert.ok(chJson.history_window.metric_deltas.wasm_proofs);

  const feedRes = await handleDiscoveryRoute('/feed.xml', new Request('https://physproof.thisness.us/feed.xml'), env);
  assert.equal(feedRes?.status, 200);
  assert.ok(feedRes?.headers.get('Content-Type')?.includes('application/atom+xml'));
  const feedXml = await feedRes.text();
  assert.ok(feedXml.includes('<feed xmlns="http://www.w3.org/2005/Atom">') && feedXml.includes('<entry>'));

  // /openapi.json & /sitemap.xml include all new Tier 1+2 endpoints
  const oaRes = await handleDiscoveryRoute('/openapi.json', new Request('https://physproof.thisness.us/openapi.json'), env);
  const oa = await oaRes.json();
  for (const p of ['/epistemic-manifest.json', '/metal-status.json', '/forge-status.json', '/bench-v1.json', '/engine.json', '/phase2-controllers.json', '/grad-frontier.json', '/citation-lock.json', '/rlvr-dossiers.jsonl', '/datasets.json', '/ro-crate-metadata.json', '/changes.json', '/feed.xml', '/CITATION.cff', '/formalization.yaml', '/.well-known/graph', '/lab-sweep.json']) {
    assert.ok(oa.paths[p], `openapi.json missing ${p}`);
  }

  const smRes = await handleDiscoveryRoute('/sitemap.xml', new Request('https://physproof.thisness.us/sitemap.xml'), env);
  const smXml = await smRes.text();
  for (const tok of ['/epistemic-manifest.json', '/metal-status.json', '/forge-status.json', '/bench-v1.json', '/engine.json', '/rlvr-dossiers.jsonl', '/dossier-quantuminfo.json', '/dossier-vendor-ellipticpdes.json', '/lab-sweep.json', '/feed.xml', '/datasets.json', '/ro-crate-metadata.json']) {
    assert.ok(smXml.includes(tok), `sitemap.xml missing ${tok}`);
  }

  // Worker & wrangler.jsonc wire all new routes
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  for (const rt of ['/epistemic-manifest.json', '/grad-frontier.json', '/citation-lock.json', '/phase2-controllers.json', '/tours.json', '/noetheron-fixtures.json', '/forge-status.json', '/bench-v1.json', '/engine.json']) {
    assert.ok(workerSrc.includes(`'${rt}'`), `src/worker.ts missing ${rt}`);
    assert.ok(wranglerSrc.includes(`"${rt}"`), `wrangler.jsonc missing ${rt}`);
  }
});

test('Tier 1+2 Analytics Telemetry: edge.wasm classify_actor == JS actor_classify parity across all new endpoints & session_agg prompt tracking', async () => {
  const { classifyTelemetryActorFallback } = await import('../src/actor_classify.ts');
  const { applySessionDelta, createSessionAggState, finalizeSessionAgg } = await import('../src/session_agg.ts');

  // Load real compiled src/edge.wasm and verify exact parity with JS fallback
  const edgeBytes = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  assert.ok(edgeBytes.length < 16384, `src/edge.wasm must stay < 16 KB, got ${edgeBytes.length}`);
  const { instance } = await WebAssembly.instantiate(edgeBytes);
  const e = instance.exports;
  const enc = new TextEncoder();

  const callEdgeClassify = (info) => {
    const bBytes = enc.encode(info.browser || '');
    const uBytes = enc.encode(info.ua || '');
    const aBytes = enc.encode(info.accept || '');
    const saBytes = enc.encode(info.signature_agent || '');
    const mpBytes = enc.encode(info.mcp_protocol || '');
    const vcBytes = enc.encode(info.verified_bot_category || '');
    const pBytes = enc.encode(info.path || '');
    const gBytes = enc.encode(info.gpu_summary || '');
    const aoBytes = enc.encode(info.as_org || '');
    const total = 24 + bBytes.length + 1 + uBytes.length + aBytes.length + saBytes.length + mpBytes.length + vcBytes.length + pBytes.length + gBytes.length + aoBytes.length;
    const ptr = e.scratch_ptr(total);
    assert.ok(ptr > 0, 'edge.wasm scratch_ptr failed');
    const mem = new Uint8Array(e.memory.buffer);
    const dv = new DataView(e.memory.buffer);
    const modeCode = info.access_mode === 'mcp' ? 3 : info.access_mode === 'edge-http' ? 2 : info.access_mode === 'browser' ? 1 : 0;
    const flags = modeCode << 10;
    dv.setUint16(ptr + 0, flags, true);
    dv.setUint16(ptr + 2, bBytes.length, true);
    dv.setUint16(ptr + 4, uBytes.length, true);
    dv.setUint16(ptr + 6, aBytes.length, true);
    dv.setUint16(ptr + 8, saBytes.length, true);
    dv.setUint16(ptr + 10, mpBytes.length, true);
    dv.setUint16(ptr + 12, vcBytes.length, true);
    dv.setUint16(ptr + 14, pBytes.length, true);
    dv.setUint16(ptr + 16, gBytes.length, true);
    dv.setUint16(ptr + 18, aoBytes.length, true);
    dv.setUint16(ptr + 20, 0, true);
    dv.setUint16(ptr + 22, 0, true);
    let pos = ptr + 24;
    mem.set(bBytes, pos); pos += bBytes.length;
    mem[pos++] = 0x20;
    for (const seg of [uBytes, aBytes, saBytes, mpBytes, vcBytes, pBytes, gBytes, aoBytes]) {
      mem.set(seg, pos);
      pos += seg.length;
    }
    const packed = BigInt.asUintN(64, e.classify_actor(ptr, total));
    return {
      actor_class: ['human', 'agent', 'bot'][Number(packed & 3n)],
      agent_kind: ['', 'ai-agent', 'ai-search', 'ai-training', 'mcp-client', 'markdown-agent', 'browser-agent', 'api-agent'][Number((packed >> 5n) & 7n)],
    };
  };

  // Every new discovery endpoint must classify as actor_class=agent, agent_kind=ai-agent in BOTH Wasm and JS
  const discoveryPaths = [
    '/agent-prompt.txt',
    '/server.json',
    '/ro-crate-metadata.json',
    '/datasets.json',
    '/feed.xml',
    '/CITATION.cff',
    '/formalization.yaml',
    '/.well-known/graph?module=PhysProof.Physics.Thermodynamics.Landauer',
  ];
  for (const p of discoveryPaths) {
    const inp = { ua: 'Mozilla/5.0', accept: '*/*', path: p, access_mode: 'edge-http' };
    const jsRes = classifyTelemetryActorFallback(inp);
    const wasmRes = callEdgeClassify(inp);
    assert.equal(jsRes.actor_class, 'agent', `JS must classify discovery ${p} as agent`);
    assert.equal(wasmRes.actor_class, jsRes.actor_class, `edge.wasm actor_class mismatch on ${p}`);
    assert.equal(wasmRes.agent_kind, jsRes.agent_kind, `edge.wasm agent_kind mismatch on ${p}`);
  }

  // Every new live-data endpoint must classify programmatic readers as api-agent in BOTH Wasm and JS
  const liveDataCases = [
    { path: '/epistemic-manifest.json', accept: 'application/json' },
    { path: '/metal-status.json', accept: 'application/json' },
    { path: '/noetheron-fixtures.json', accept: 'application/json' },
    { path: '/forge-status.json', accept: 'application/json' },
    { path: '/engine.json', accept: 'application/json' },
    { path: '/phase2-controllers.json', accept: 'application/json' },
    { path: '/grad-frontier.json', accept: 'application/json' },
    { path: '/citation-lock.json', accept: 'application/json' },
    { path: '/tours.json', accept: 'application/json' },
    { path: '/changes.json', accept: 'application/json' },
    { path: '/rlvr-dossiers.jsonl', accept: 'application/x-ndjson' },
    { path: '/lab-silicon.json', accept: 'application/json' },
    { path: '/lab-sweep.json', accept: 'application/json' },
    { path: '/vendor.bin', accept: 'application/x-protobuf' },
    { path: '/pci-simplex.bin', accept: 'application/x-protobuf' },
    { path: '/?src&repo=physproof', accept: 'application/json' },
  ];
  for (const c of liveDataCases) {
    const inp = { ua: 'CustomResearchClient/1.0', accept: c.accept, path: c.path, access_mode: 'edge-http' };
    const jsRes = classifyTelemetryActorFallback(inp);
    const wasmRes = callEdgeClassify(inp);
    assert.equal(jsRes.actor_class, 'agent', `JS must classify ${c.path} (${c.accept}) as agent`);
    assert.equal(jsRes.agent_kind, 'api-agent', `JS must classify ${c.path} as api-agent`);
    assert.equal(wasmRes.actor_class, jsRes.actor_class, `edge.wasm actor_class mismatch on ${c.path}`);
    assert.equal(wasmRes.agent_kind, jsRes.agent_kind, `edge.wasm agent_kind mismatch on ${c.path}`);
  }

  // Verify session_agg tracks tool:, res:, method:, AND prompt: MCP paths
  const st = createSessionAggState();
  const baseRow = {
    sid: 'ag_1', last_seen: 1, active: 1, event_count: 1, hz: 0, form_factor: 'edge',
    browser: 'MCP', os: 'edge', cpu_arch: 'edge', gpu_summary: 'none', webgpu: 0,
    colo: 'SEA', country: 'US', http_proto: 'HTTP/2', ttfb_ms: 0, cold_boot_ms: 0, wasm_us: 0,
    as_org: '', is_bot: 1, actor_class: 'agent', agent_name: 'MCP Client', agent_vendor: 'MCP', agent_kind: 'mcp-client',
  };
  applySessionDelta(st, null, { ...baseRow, sid: 'ag_1', path: '/mcp/tool:physproof_epistemic_quorum' });
  applySessionDelta(st, null, { ...baseRow, sid: 'ag_2', path: '/mcp/prompt:audit_quorum_and_coanchors' });
  applySessionDelta(st, null, { ...baseRow, sid: 'ag_3', path: '/mcp/method:completions_complete' });
  applySessionDelta(st, null, { ...baseRow, sid: 'ag_4', path: '/mcp/res:epistemic' });
  const fin = finalizeSessionAgg(st, { all: 4, human: 0, agent: 4, bot: 0 }, () => ({ p50: 0, p95: 0 }));
  const labels = new Set(fin.agentAgg.breakdowns.mcp_tools.map((x) => x.label));
  assert.ok(labels.has('tool:physproof_epistemic_quorum'));
  assert.ok(labels.has('prompt:audit_quorum_and_coanchors'), 'session_agg must record prompt: MCP calls');
  assert.ok(labels.has('method:completions_complete'));
  assert.ok(labels.has('res:epistemic'));
});
