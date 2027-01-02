import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LIVE_ROOM_IDS,
  LIVE_ROOM_MAP,
  LIVE_ROOM_REGISTRY,
  MCP_PROMPTS,
  MCP_RESOURCES,
  MCP_RESOURCE_TEMPLATES,
  MCP_TOOLS,
  buildLiveStatusSnapshot,
  handleDiscoveryRoute,
  handleMcpRequest,
} from '../src/agent_interop.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeRobustMockEnv() {
  const roomEvents = {
    main: [
      { seq: 10, ts: 1797313000000, kind: 'thinking', module: 'PhysProof.Util.ZeroAxiomKit', model: 'Gemini 4 Neon', text: 'Inspecting ZeroAxiomKit closure' },
      { seq: 11, ts: 1797313005000, kind: 'tool', module: '', model: 'Gemini 4 Neon', text: 'invoked: read_file, run_command' },
      { seq: 12, ts: 1797313010000, kind: 'status', module: 'PhysProof.Util.ZeroAxiomKit', model: 'Gemini 4 Neon', text: '[DISPATCH|expedition] ZeroAxiomKit green' },
    ],
    'lean-os': [
      { seq: 568, ts: 1796879371679, kind: 'status', module: 'PhysProofOS.Stage3Sv39Ipc', model: 'Lean 4 kernel', text: 'Stage-3 superopt complete' },
    ],
    soc: [
      { seq: 700, ts: 1797132009716, kind: 'lean', module: 'PhysProofSoC.RefinementProof', model: 'PhysProof-SoC Gatekeeper', text: 'PhysProof-SoC v0.2.0 PASS: 48/48 kernel theorems' },
    ],
    lab: [
      { seq: 323, ts: 1797252406130, kind: 'status', module: 'PhysProof.Validation.RootGates', model: 'Wave 0-3 Expedition Polish', text: '[W3 LIVE SYNC COMPLETE] PhysProof green' },
      { seq: 324, ts: 1797288138944, kind: 'status', module: 'PhysProof.Validation.RootGates', model: 'Wave 0-3 Expedition Polish', text: '[EXPEDITION POLISH LIVE] #lab/quest Wave 2 cards' },
    ],
    control: [],
    engine: [],
  };

  const sampleBuild = {
    run_id: 'colab-test-001',
    status: 'completed',
    target: 'PhysProof',
    started_at: 1797292799000,
    updated_at: 1797293772000,
    finished_at: 1797293772000,
    host: { provider: 'Google Colab', cpu_model: 'AMD EPYC 7B12', cpu_cores: 8, ram_total_gb: 50.99 },
    summary: { elapsed_s: 973.47, cu_consumed: 0.0703, usd_consumed: 0.007, modules_built: 2, exit_code: 0 },
    samples: [
      { seq: 1, ts: 1797292800000, cpu_pct: 50, ram_used_gb: 12.5, ram_total_gb: 50.99, load1: 4.0 },
      { seq: 2, ts: 1797292805000, cpu_pct: 90, ram_used_gb: 24.5, ram_total_gb: 50.99, load1: 7.5 },
    ],
    modules: [
      { id: 1, ts: 1797292900000, module: 'PhysProof.Fast', phase: 'compile', elapsed_ms: 1200, elab_ms: 900, kernel_ms: 300, heartbeats: 1000, axioms: ['propext'], status: 'ok' },
      { id: 2, ts: 1797293100000, module: 'PhysProof.Slow', phase: 'compile', elapsed_ms: 9500, elab_ms: 8100, kernel_ms: 1400, heartbeats: 90000, axioms: ['propext', 'Classical.choice'], status: 'ok' },
    ],
    recent_runs: [{ run_id: 'colab-test-001', status: 'completed', target: 'PhysProof' }],
  };

  const r2Store = {
    'archive/builds/main/colab-r2-archived.json': {
      ...sampleBuild,
      run_id: 'colab-r2-archived',
      target: 'PhysProof.ArchiveTest',
    },
  };

  const makeStatus = (room) => {
    const evs = roomEvents[room] || [];
    return {
      session_id: evs.length ? `${room}-sess` : 'standby',
      active: room === 'main',
      active_module: evs.length ? evs[evs.length - 1].module : '',
      model: evs.length ? evs[evs.length - 1].model : '',
      started_at: evs.length ? evs[0].ts : 0,
      updated_at: evs.length ? evs[evs.length - 1].ts : 0,
      first_seq: evs.length ? evs[0].seq : 0,
      latest_seq: evs.length ? evs[evs.length - 1].seq : 0,
      total_events: evs.length,
      viewers: room === 'main' ? 3 : 0,
      archived_up_to_seq: 0,
    };
  };

  const filterEvents = (room, opts = {}) => {
    let evs = (roomEvents[room] || []).slice();
    if (typeof opts.after_seq === 'number') evs = evs.filter((e) => e.seq > opts.after_seq);
    if (typeof opts.before_seq === 'number') evs = evs.filter((e) => e.seq < opts.before_seq);
    if (opts.kind) evs = evs.filter((e) => e.kind === opts.kind);
    if (opts.module_prefix) evs = evs.filter((e) => e.module.toLowerCase().startsWith(opts.module_prefix.toLowerCase()));
    if (opts.query) {
      const q = opts.query.toLowerCase();
      evs = evs.filter((e) => `${e.module} ${e.model} ${e.text}`.toLowerCase().includes(q));
    }
    if (typeof opts.since_ts === 'number') evs = evs.filter((e) => e.ts >= opts.since_ts);
    const lim = opts.limit || 40;
    const sliced = evs.slice(-lim);
    const st = makeStatus(room);
    return {
      first_seq: st.first_seq,
      latest_seq: st.latest_seq,
      total_events: st.total_events,
      has_more_before: false,
      has_more_after: false,
      events: sliced,
      ...(opts.kind || opts.module_prefix || opts.query || opts.since_ts ? { filtered: true, scanned_window: (roomEvents[room] || []).length } : {}),
    };
  };

  return {
    CORPUS_R2: {
      get: async (key) => {
        if (Object.prototype.hasOwnProperty.call(r2Store, key)) {
          return { json: async () => r2Store[key] };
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
        getStatus: async () => makeStatus(room),
        getBuildHeader: async () => (room === 'main' ? { run_id: 'colab-test-001', status: 'completed' } : null),
        getStatusAndBuildHeader: async (includeMods = false) => ({
          status: makeStatus(room),
          build: room === 'main' ? { run_id: 'colab-test-001', status: 'completed' } : null,
          ...(includeMods ? { active_modules: [{ module: 'PhysProof.Util.ZeroAxiomKit', status: 'working' }] } : {}),
        }),
        getEventsPage: async (opts = {}) => filterEvents(room, opts),
        getFeedSnapshot: async (opts = {}) => ({
          status: makeStatus(room),
          events_page: filterEvents(room, opts),
          recent_builds: room === 'main' && opts.include_builds !== false ? sampleBuild.recent_runs : [],
          active_modules: opts.include_active_modules ? [{ module: 'PhysProof.Util.ZeroAxiomKit', status: 'working' }] : [],
        }),
        getAllBuildRuns: async () => (room === 'main' ? sampleBuild.recent_runs : []),
        getBuildSnapshot: async (runId) => {
          if (room !== 'main') return null;
          if (!runId || runId === 'colab-test-001') return sampleBuild;
          return null;
        },
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({
          now: Date.now(),
          dashboard_viewers: 1,
          totals: { total_events: 50, total_sessions: 10, generic_bot_sessions: 2 },
          human_totals: { total_sessions: 5, median_ttfb_ms: 15, median_boot_ms: 10, http3_pct: 90, webgpu_pct: 80 },
          agent_totals: { total_sessions: 3, total_events: 12 },
          agent_breakdowns: { agents: [{ label: 'Antigravity', count: 3 }] },
        }),
      }),
    },
  };
}

async function mcpPost(env, payload, extraHeaders = {}) {
  const res = await handleMcpRequest(
    new Request('https://physproof.thisness.us/mcp', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'MCP-Protocol-Version': '2025-11-25',
        ...extraHeaders,
      },
      body: JSON.stringify(payload),
    }),
    env
  );
  return { res, json: await res.json() };
}

test('Canonical 6-room registry & atomic status snapshot include lab, control, engine with zero null status', async () => {
  const env = makeRobustMockEnv();
  assert.deepEqual([...LIVE_ROOM_IDS], ['main', 'lean-os', 'soc', 'lab', 'control', 'engine']);
  assert.equal(LIVE_ROOM_REGISTRY.length, 6);
  assert.equal(LIVE_ROOM_MAP.lab.short_label, 'LAB');

  const snap = await buildLiveStatusSnapshot(env, 'https://physproof.thisness.us');
  assert.deepEqual(snap.room_order, ['main', 'lean-os', 'soc', 'lab', 'control', 'engine']);
  assert.equal(snap.summary.total_rooms, 6);
  assert.equal(snap.summary.active_rooms, 1);
  assert.equal(snap.summary.total_events, 7);

  for (const id of LIVE_ROOM_IDS) {
    const rm = snap.rooms[id];
    assert.ok(rm, `Room ${id} must exist in live status snapshot`);
    assert.ok(rm.status !== null, `Room ${id} status must never be null`);
    assert.ok(rm.label && rm.short_label && rm.layer && rm.mode && rm.view_url && rm.description);
  }
  assert.equal(snap.rooms.lab.status.session_id, 'lab-sess');
  assert.equal(snap.rooms.lab.status.total_events, 2);
});

test('physproof_live_feed: atomic lab snapshot, server-side filters, room="all" merge, strict invalid room error', async () => {
  const env = makeRobustMockEnv();

  // 1. Atomic room=lab returns both populated status & events_page + metadata + URLs
  const { res: labRes, json: labJson } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'physproof_live_feed', arguments: { room: 'lab', limit: 10 } },
  });
  assert.equal(labRes.status, 200);
  assert.equal(labRes.headers.get('MCP-Protocol-Version'), '2025-11-25');
  assert.equal(labJson.result.isError, false);
  const labSc = labJson.result.structuredContent;
  assert.equal(labSc.room, 'lab');
  assert.equal(labSc.room_meta.label, 'Empirical & Math Labs');
  assert.equal(labSc.status.session_id, 'lab-sess');
  assert.equal(labSc.events_page.events.length, 2);
  assert.equal(labSc.sse_stream_url, 'https://physproof.thisness.us/?log=live&room=lab&format=sse');
  assert.equal(labSc.ndjson_sample_url, 'https://physproof.thisness.us/?log=live&room=lab&format=ndjson&limit=50');

  // 2. Server-side filter by kind + query on main
  const { json: filtJson } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: { name: 'physproof_live_feed', arguments: { room: 'main', kind: 'status', query: 'DISPATCH' } },
  });
  assert.equal(filtJson.result.isError, false);
  assert.equal(filtJson.result.structuredContent.events_page.events.length, 1);
  assert.equal(filtJson.result.structuredContent.events_page.events[0].seq, 12);

  // 3. Cross-room merged timeline (room="all")
  const { json: allJson } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 3,
    method: 'tools/call',
    params: { name: 'physproof_live_feed', arguments: { room: 'all', kind: 'status', limit: 10 } },
  });
  assert.equal(allJson.result.isError, false);
  const allSc = allJson.result.structuredContent;
  assert.equal(allSc.room, 'all');
  assert.equal(allSc.rooms.length, 6);
  assert.equal(allSc.events.length, 4); // 1 main + 1 lean-os + 2 lab
  const times = allSc.events.map((ev) => ev.ts);
  assert.deepEqual(times, times.toSorted((a, b) => a - b), 'merged events must be timestamp-sorted');

  // 4. Invalid room returns isError=true instead of silent fallback
  const { json: badRoom } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 4,
    method: 'tools/call',
    params: { name: 'physproof_live_feed', arguments: { room: 'bogus-room' } },
  });
  assert.equal(badRoom.result.isError, true);
  assert.ok(badRoom.result.content[0].text.includes('invalid_room:bogus-room'));
});

test('New MCP tools: physproof_lab_query (8 suites incl. silicon), physproof_control_status, physproof_build_profile, physproof_graph_query', async () => {
  const env = makeRobustMockEnv();

  // 1. physproof_lab_query summary & omnibus & silicon
  const { json: labSum } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 10,
    method: 'tools/call',
    params: { name: 'physproof_lab_query', arguments: { suite: 'summary' } },
  });
  assert.equal(labSum.result.isError, false);
  const suites = labSum.result.structuredContent.suites;
  for (const k of ['bell', 'pi', 'omnibus', 'zeta', 'silicon', 'quest', 'campaigns', 'v2']) {
    assert.ok(suites[k], `lab summary must include ${k}`);
  }
  const registered = JSON.parse(fs.readFileSync(new URL('../public/data/counts.json', import.meta.url), 'utf8')).predictions;
  assert.equal(suites.omnibus.predictions_count, registered);

  const { json: omniQ } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 11,
    method: 'tools/call',
    params: { name: 'physproof_lab_query', arguments: { suite: 'omnibus', section: 'predictions', limit: 5 } },
  });
  assert.equal(omniQ.result.isError, false);
  assert.equal(omniQ.result.structuredContent.predictions.items.length, 5);
  assert.equal(omniQ.result.structuredContent.refutations, undefined);

  const { json: silLab } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 12,
    method: 'tools/call',
    params: { name: 'physproof_lab_query', arguments: { suite: 'silicon' } },
  });
  assert.equal(silLab.result.isError, false);
  assert.ok(silLab.result.structuredContent.mutants.total >= 5);

  // 2. physproof_control_status
  const { json: ctrl } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 13,
    method: 'tools/call',
    params: { name: 'physproof_control_status', arguments: { include_cells: true, cell_limit: 4 } },
  });
  assert.equal(ctrl.result.isError, false);
  assert.equal(ctrl.result.structuredContent.leaves_count, 592);
  assert.equal(ctrl.result.structuredContent.cells.length, 4);
  assert.equal(ctrl.result.structuredContent.live_room.id, 'control');

  // 3. physproof_build_profile (DO latest + R2 archive fallback + stats)
  const { json: bld } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 14,
    method: 'tools/call',
    params: { name: 'physproof_build_profile', arguments: { room: 'main', sort_modules: 'elapsed_ms', include_samples: true } },
  });
  assert.equal(bld.result.isError, false);
  const bsc = bld.result.structuredContent;
  assert.equal(bsc.source, 'do');
  assert.equal(bsc.run_id, 'colab-test-001');
  assert.equal(bsc.resource_stats.peak_cpu_pct, 90);
  assert.equal(bsc.resource_stats.avg_cpu_pct, 70);
  assert.equal(bsc.modules[0].module, 'PhysProof.Slow');

  const { json: bldR2 } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 15,
    method: 'tools/call',
    params: { name: 'physproof_build_profile', arguments: { room: 'main', run_id: 'colab-r2-archived' } },
  });
  assert.equal(bldR2.result.isError, false);
  assert.equal(bldR2.result.structuredContent.source, 'r2');
  assert.equal(bldR2.result.structuredContent.target, 'PhysProof.ArchiveTest');

  // 4. physproof_graph_query
  const { json: grp } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 16,
    method: 'tools/call',
    params: { name: 'physproof_graph_query', arguments: { area: 'Physics', sort_by: 'blast_size', limit: 5 } },
  });
  assert.equal(grp.result.isError, false);
  const gsc = grp.result.structuredContent;
  assert.ok(gsc.total_modules_indexed > 1000);
  assert.equal(gsc.modules.length, 5);
  assert.ok(gsc.modules[0].topology.blast_size >= gsc.modules[1].topology.blast_size);
  assert.ok(gsc.network_audit.total_direct_import_edges > 1000);

  const { json: permGrp } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 17,
    method: 'tools/call',
    params: { name: 'physproof_graph_query', arguments: { only_permanent_sorrys: true, limit: 20 } },
  });
  assert.equal(permGrp.result.isError, false);
  assert.ok(permGrp.result.structuredContent.modules.every((m) => m.is_permanent_sorry === true));
});

test('MCP 2025-11-25 resource templates, guided prompts, protocol headers, SSE 405 & upgraded search', async () => {
  const env = makeRobustMockEnv();

  // 1. initialize advertises prompts capability & echoes MCP-Protocol-Version
  const { res: initRes, json: initJson } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 1,
    method: 'initialize',
    params: { protocolVersion: '2025-11-25' },
  });
  assert.equal(initRes.headers.get('MCP-Protocol-Version'), '2025-11-25');
  assert.deepEqual(initJson.result.capabilities.prompts, { listChanged: false });

  // 2. GET /mcp with Accept: text/event-stream returns 405 per Streamable HTTP stateless spec; plain GET returns discovery JSON
  const sseGet = await handleMcpRequest(
    new Request('https://physproof.thisness.us/mcp', {
      method: 'GET',
      headers: { Accept: 'text/event-stream' },
    }),
    env
  );
  assert.equal(sseGet.status, 405);
  const infoGet = await handleMcpRequest(new Request('https://physproof.thisness.us/mcp', { method: 'GET' }), env);
  assert.equal(infoGet.status, 200);
  const infoJson = await infoGet.json();
  assert.equal(infoJson.tools_count, 24);
  assert.equal(infoJson.resources_count, 21);
  assert.equal(infoJson.resource_templates_count, 6);
  assert.equal(infoJson.prompts_count, 5);
  assert.equal(infoJson.rooms.length, 6);

  // 3. resources/templates/list + dynamic resources/read
  const { json: tmplJson } = await mcpPost(env, { jsonrpc: '2.0', id: 2, method: 'resources/templates/list' });
  assert.equal(tmplJson.result.resourceTemplates.length, MCP_RESOURCE_TEMPLATES.length);

  for (const uri of [
    'physproof://rooms',
    'physproof://control',
    'physproof://live/lab',
    'physproof://dossier/physics',
    'physproof://lab/omnibus',
    'physproof://builds/main/colab-test-001',
  ]) {
    const { json: rj } = await mcpPost(env, { jsonrpc: '2.0', id: 3, method: 'resources/read', params: { uri } });
    assert.ok(rj.result?.contents?.[0]?.text, `Resource ${uri} must resolve cleanly`);
  }

  // Traversal blocked on physproof://source/
  const { json: badSrc } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 4,
    method: 'resources/read',
    params: { uri: 'physproof://source/physproof/../../etc/passwd' },
  });
  assert.equal(badSrc.error.code, -32002);

  // 4. prompts/list + prompts/get
  const { json: pList } = await mcpPost(env, { jsonrpc: '2.0', id: 5, method: 'prompts/list' });
  assert.equal(pList.result.prompts.length, MCP_PROMPTS.length);

  const { res: pRes, json: pGet } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 6,
    method: 'prompts/get',
    params: { name: 'audit_theorem_trust', arguments: { target: 'PP-0027' } },
  });
  assert.equal(pRes.headers.get('X-MCP-Action'), 'prompt:audit_theorem_trust');
  assert.ok(pGet.result.messages[0].content.text.includes('PP-0027'));

  const { json: pBad } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 7,
    method: 'prompts/get',
    params: { name: 'nonexistent_prompt' },
  });
  assert.equal(pBad.error.code, -32602);

  // 5. Upgraded physproof_search finds Lab & multi-room live events
  const { json: srch } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 8,
    method: 'tools/call',
    params: { name: 'physproof_search', arguments: { query: 'Hensen 2015 Loophole-Free', limit: 20 } },
  });
  assert.equal(srch.result.isError, false);
  assert.ok(srch.result.structuredContent.hits.some((h) => h.layer === 'lab-bell'));

  const { json: srchLabFeed } = await mcpPost(env, {
    jsonrpc: '2.0',
    id: 9,
    method: 'tools/call',
    params: { name: 'physproof_search', arguments: { query: 'EXPEDITION POLISH', limit: 10 } },
  });
  assert.ok(srchLabFeed.result.structuredContent.hits.some((h) => h.id === 'lab#324'));

  // 6. Server Card & WebMCP 1:1 naming parity + LiveTraceRoom schema_ver fast-path & Worker bounded NDJSON
  const cardRes = await handleDiscoveryRoute(
    '/.well-known/mcp/server-card.json',
    new Request('https://physproof.thisness.us/.well-known/mcp/server-card.json'),
    env
  );
  const card = await cardRes.json();
  assert.equal(card.capabilities.prompts, true);
  assert.equal(card.capabilities.resourceTemplates, true);
  assert.equal(card.rooms.length, 6);

  const webmcpSrc = fs.readFileSync(path.join(ROOT, 'public', 'webmcp.js'), 'utf8');
  const remoteNames = new Set(MCP_TOOLS.map((t) => t.name));
  const webmcpNames = [...webmcpSrc.matchAll(/name:\s*'(physproof_[a-z_]+)'/g)].map((m) => m[1]);
  assert.equal(webmcpNames.length, 24);
  for (const n of webmcpNames) {
    assert.ok(remoteNames.has(n), `WebMCP tool ${n} must match a Remote MCP tool name 1:1`);
  }

  const roomSrc = fs.readFileSync(path.join(ROOT, 'src', 'live_trace_room.ts'), 'utf8');
  assert.ok(roomSrc.includes("schema_ver") && roomSrc.includes('async getFeedSnapshot(') && roomSrc.includes('async getStatusAndBuildHeader('));

  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(workerSrc.includes('physproof-live-${room}-sample.ndjson') && workerSrc.includes('!roomsObj.lab ||'));

  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const liveUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  assert.ok(htmlSrc.includes('data-live-room="lab"') && htmlSrc.includes('id="live-col-lab"'));
  assert.ok(liveUiSrc.includes("createLiveRoomChannel('lab'") && liveUiSrc.includes('getLabSession'));
});
