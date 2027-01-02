import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { ASSETS } from './helpers/worker.mjs';
import {
  DATASET_RESOURCE_NAMES,
  LAB_SUITE_CONFIG,
  MCP_RESOURCES,
  MCP_RESOURCE_TEMPLATES,
  MCP_TOOLS,
  VERTICAL_PROOF_RAYS_DATA,
  WHATIF_MAX_CLEAR,
  handleDiscoveryRoute,
  handleMcpRequest,
  runUnifiedAgentSearch,
  runWhatIfPuritySimulation,
} from '../src/agent_interop.ts';
import { READONLY_TOOLS } from '../public/webmcp.js';
import { CARDS as LAB_CARDS, THEMES as LAB_CARD_THEMES } from '../public/lab_cards.js';
import { ALL_PAPERS } from '../public/papers.js';
import { VERTICAL_PROOF_RAYS } from '../public/vertical_ray.js';

const { default: worker } = await import('../src/worker.ts');

const ROOT = path.resolve(import.meta.dirname, '..');
const ORIGIN = 'https://physproof.thisness.us';
const dataJson = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', name), 'utf8'));

function makeEnv({ liveEvents = [], liveBuilds = [] } = {}) {
  const none = async () => null;
  const ctx = { waitUntil: () => {}, passThroughOnException: () => {} };
  const env = {
    CORPUS_R2: { get: none, head: none },
    ASSETS,
    ANALYTICS: { writeDataPoint: () => {} },
    LIVE_TRACE: {
      getByName: () => ({
        getStatus: async () => ({ active: liveEvents.length > 0, total_events: liveEvents.length }),
        getBuildHeader: async () => null,
        getStatusAndBuildHeader: async () => ({ status: { active: liveEvents.length > 0, total_events: liveEvents.length }, build: null }),
        getEventsPage: async () => ({
          first_seq: liveEvents[0]?.seq ?? 0,
          latest_seq: liveEvents.at(-1)?.seq ?? 0,
          total_events: liveEvents.length,
          events: liveEvents,
        }),
        getAllBuildRuns: async () => liveBuilds,
        getActiveModules: async () => [],
      }),
    },
    TELEMETRY_HUB: {
      getByName: () => ({
        getSnapshot: async () => ({ now: Date.now(), totals: { total_events: 0, total_sessions: 0 } }),
        record: async () => ({ should_archive: false }),
      }),
    },
  };
  return { env, ctx };
}

async function mcpRpc(env, method, params = {}) {
  const res = await handleMcpRequest(
    new Request(`${ORIGIN}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env
  );
  assert.equal(res.status, 200);
  return res.json();
}

async function mcpTool(env, name, args = {}) {
  const { result } = await mcpRpc(env, 'tools/call', { name, arguments: args });
  assert.equal(result.isError, false, `${name} failed: ${JSON.stringify(result.content)}`);
  return result.structuredContent;
}

test('1:1 Remote MCP <-> Browser WebMCP schema parity across all 23 tools', () => {
  assert.equal(MCP_TOOLS.length, 23);
  assert.equal(READONLY_TOOLS.length, MCP_TOOLS.length);
  assert.deepEqual(
    READONLY_TOOLS.map((t) => t.name),
    MCP_TOOLS.map((t) => t.name),
    'WebMCP and Remote MCP tool lists must match in exact order'
  );

  for (let i = 0; i < MCP_TOOLS.length; i++) {
    const remote = MCP_TOOLS[i];
    const web = READONLY_TOOLS[i];
    const rSchema = remote.inputSchema;
    const wSchema = web.inputSchema;
    assert.equal(wSchema.additionalProperties, false, `${web.name}: additionalProperties must be false`);
    assert.deepEqual(
      wSchema.required || [],
      rSchema.required || [],
      `${web.name}: required keys drifted from Remote MCP`
    );
    const rKeys = Object.keys(rSchema.properties || {}).sort();
    const wKeys = Object.keys(wSchema.properties || {}).sort();
    assert.deepEqual(wKeys, rKeys, `${web.name}: parameter keys drifted from Remote MCP`);

    for (const k of rKeys) {
      const rp = rSchema.properties[k];
      const wp = wSchema.properties[k];
      assert.equal(wp.type, rp.type, `${web.name}.${k}: type mismatch`);
      assert.deepEqual(wp.enum || null, rp.enum || null, `${web.name}.${k}: enum mismatch`);
      if (rp.items) assert.deepEqual(wp.items, rp.items, `${web.name}.${k}: array items mismatch`);
      if (rp.default !== undefined) assert.equal(wp.default, rp.default, `${web.name}.${k}: default mismatch`);
      if (rp.minimum !== undefined) assert.equal(wp.minimum, rp.minimum, `${web.name}.${k}: minimum mismatch`);
      if (rp.maximum !== undefined) assert.equal(wp.maximum, rp.maximum, `${web.name}.${k}: maximum mismatch`);
    }
  }
});

test('every JSON dataset in public/data/ has a working root HTTP route, wrangler entry, and OpenAPI path', async () => {
  const { env, ctx } = makeEnv();
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src/worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const openapi = await (await handleDiscoveryRoute('/openapi.json', new Request(`${ORIGIN}/openapi.json`), env)).json();

  const expectedRoutes = new Map([
    ['epistemic_manifest.json', '/epistemic-manifest.json'],
    ['lab.json', '/lab.json'],
  ]);

  const jsonFiles = fs
    .readdirSync(path.join(ROOT, 'public/data'))
    .filter((f) => f.endsWith('.json') && !f.startsWith('dossier-') && !f.startsWith('plain-'));

  for (const file of jsonFiles) {
    const route = expectedRoutes.get(file) || `/${file}`;
    assert.ok(workerSrc.includes(`'${route}'`), `worker.ts missing route ${route}`);
    assert.ok(wranglerSrc.includes(`"${route}"`), `wrangler.jsonc run_worker_first missing ${route}`);
    assert.ok(openapi.paths[route], `openapi.json missing path ${route}`);

    const res = await worker.fetch(new Request(`${ORIGIN}${route}`), env, ctx);
    assert.equal(res.status, 200, `GET ${route} must return 200`);
    const parsed = await res.json();
    assert.ok(parsed && typeof parsed === 'object', `GET ${route} must return valid JSON`);
  }

  // Plain-English area shards: /plain-<area>.json & physproof://plain/{area}
  const plainRes = await worker.fetch(new Request(`${ORIGIN}/plain-physics.json`), env, ctx);
  assert.equal(plainRes.status, 200);
  const plainPhysics = await plainRes.json();
  assert.equal(plainPhysics.schema, 'ppl-plain-shard-v1');
  assert.ok(Object.keys(plainPhysics.modules).length > 100);
  assert.ok(openapi.paths['/plain-{area}.json'], 'openapi.json missing /plain-{area}.json');
  assert.equal((await worker.fetch(new Request(`${ORIGIN}/plain-nonexistent.json`), env, ctx)).status, 404);
  assert.equal((await worker.fetch(new Request(`${ORIGIN}/plain-vendor-ellipticpdes.json`), env, ctx)).status, 404);

  // OpenAPI /?src= repo enum exposes all 17 allowlisted repos
  const repoParam = openapi.paths['/'].get.parameters.find((p) => p.name === 'repo');
  assert.equal(repoParam.schema.enum.length, 17);
});

test('VERTICAL_PROOF_RAYS_DATA in agent_interop.ts matches public/vertical_ray.js 1:1', () => {
  assert.deepEqual(VERTICAL_PROOF_RAYS_DATA, VERTICAL_PROOF_RAYS);
});

test('Remote MCP tools cover all live page features (labs, exhibits, catalog, plain, pictures, pillars, checks, splitk, tours, papers, stories)', async () => {
  const now = Date.now();
  const { env } = makeEnv({
    liveEvents: [
      { seq: 1, ts: now - 60_000, kind: 'thinking', model: 'Gemini Neon (XHigh)', module: 'PhysProof.Test', text: 'checking parity' },
    ],
  });

  // 1. physproof_lab_query: summary, catalog (42 cards), magic, ym, chain, exhibits
  const summary = await mcpTool(env, 'physproof_lab_query', { suite: 'summary' });
  assert.equal(summary.catalog_cards_count, Object.keys(LAB_CARDS).length);
  assert.equal(summary.catalog_themes_count, LAB_CARD_THEMES.length);
  for (const k of Object.keys(LAB_SUITE_CONFIG)) {
    assert.ok(summary.suites[k], `summary missing suite ${k}`);
  }
  const cat = await mcpTool(env, 'physproof_lab_query', { suite: 'catalog', limit: 100 });
  assert.equal(cat.total_cards, Object.keys(LAB_CARDS).length);
  assert.ok(cat.cards.some((c) => c.key === 'doors'));
  assert.ok(cat.cards.some((c) => c.key === 'exhibits/broken-chips'));
  const catProved = await mcpTool(env, 'physproof_lab_query', { suite: 'catalog', section: 'proved', limit: 100 });
  assert.ok(catProved.cards.length > 0 && catProved.cards.every((c) => c.status === 'proved'));

  const magic = await mcpTool(env, 'physproof_lab_query', { suite: 'magic' });
  assert.ok(magic.polytope_summary && magic.certificates.total > 0);
  const ym = await mcpTool(env, 'physproof_lab_query', { suite: 'ym' });
  assert.ok(ym.epistemic_scope && ym.closures.total > 0);
  const chain = await mcpTool(env, 'physproof_lab_query', { suite: 'chain' });
  assert.ok(chain.links.total >= 14 && chain.joints.total > 0);
  const exhibits = await mcpTool(env, 'physproof_lab_query', { suite: 'exhibits' });
  assert.equal(exhibits.exhibits.total, dataJson('exhibits.json').exhibits.length);

  // 2. physproof_lean_query: include_plain, include_pictures, include_pillars
  const lean = await mcpTool(env, 'physproof_lean_query', {
    area: 'physics',
    include_plain: true,
    include_pictures: true,
    include_pillars: true,
    limit: 5,
  });
  assert.ok(lean.plain_texts?.matched_count > 0);
  assert.ok(lean.pictures?.total > 0);
  assert.equal(lean.pillars?.catalog?.length, 9);
  assert.equal(lean.pillars?.summary?.pillars?.length, 9);

  // 3. physproof_proofs_list(include_checks) & physproof_epistemic_quorum(proof_checks)
  const proofs = await mcpTool(env, 'physproof_proofs_list', { include_checks: true });
  assert.ok(proofs.checkers?.nanoda_lib_hardened);
  assert.ok(proofs.proofs.some((p) => p.checks && p.checks.gz_sha256 && p.checks.nanoda_lib_hardened === 'pass'));
  const epChecks = await mcpTool(env, 'physproof_epistemic_quorum', { section: 'proof_checks' });
  assert.equal(epChecks.proof_checks.schema, 'ppl-proof-checks-v1');

  // 4. physproof_control_status(include_splitk)
  const ctrl = await mcpTool(env, 'physproof_control_status', { include_splitk: true });
  assert.equal(ctrl.splitk_empirical?.schema, 'physproof-splitk-empirical-v1');

  // 5. physproof_silicon_status(chain, cmos, paper) & physproof_os_status(paper)
  const socSum = await mcpTool(env, 'physproof_silicon_status', { section: 'summary' });
  assert.equal(socSum.paper?.doi, '10.5281/zenodo.25858984');
  const socChain = await mcpTool(env, 'physproof_silicon_status', { section: 'chain' });
  assert.ok(Array.isArray(socChain.theorem_to_silicon_chain) && socChain.theorem_to_silicon_chain.length > 0);
  const socCmos = await mcpTool(env, 'physproof_silicon_status', { section: 'cmos' });
  assert.ok('cmos0' in socCmos && 'sky130' in socCmos);
  const osSum = await mcpTool(env, 'physproof_os_status', { section: 'summary' });
  assert.equal(osSum.paper?.doi, '10.5281/zenodo.25858984');

  // 6. physproof_chronicle sections
  const catches = await mcpTool(env, 'physproof_chronicle', { section: 'catches' });
  assert.ok(Array.isArray(catches.audit_catches));
  const chronSum = await mcpTool(env, 'physproof_chronicle', { section: 'summary' });
  assert.ok(chronSum.milestones_count > 50);

  // 7. physproof_live_feed: include_stories + who_is_at_work
  const live = await mcpTool(env, 'physproof_live_feed', { room: 'main', include_stories: true, limit: 10 });
  assert.ok(live.top_stories?.total > 20);
  assert.ok(live.journal_cards?.total > 50);
  assert.equal(live.who_is_at_work?.agents?.[0]?.name, 'Gemini');
  assert.equal(live.who_is_at_work?.agents?.[0]?.is_active, true);

  // 8. physproof_docs_catalog: include_papers / panel=papers
  const docsPapers = await mcpTool(env, 'physproof_docs_catalog', { panel: 'papers' });
  assert.equal(docsPapers.papers?.count, ALL_PAPERS.length);
  assert.ok(docsPapers.papers.papers.every((p) => p.pdf_url.startsWith(`${ORIGIN}/papers/`)));

  // 9. physproof_graph_query: tours
  const tours = await mcpTool(env, 'physproof_graph_query', { include_tours: true });
  assert.equal(tours.total_tours, dataJson('tours.json').tours.length);

  // 10. physproof_search covers new layers + optional vendor.bin
  const exSearch = await runUnifiedAgentSearch(new Request(ORIGIN), env, 'broken-chips', 20);
  assert.ok(exSearch.hits.some((h) => h.layer === 'exhibit' || h.layer === 'lab-card'));
  const paperSearch = await runUnifiedAgentSearch(new Request(ORIGIN), env, 'Everpresent', 20);
  assert.ok(paperSearch.hits.some((h) => h.layer === 'paper'));
  const vendorSearch = await mcpTool(env, 'physproof_search', { query: 'GaussianField.NuclearSVD', include_vendor: true, limit: 10 });
  assert.equal(vendorSearch.include_vendor, true);
  assert.ok(vendorSearch.hits.some((h) => h.layer === 'vendor-module' && h.id === 'GaussianField.NuclearSVD'));
});

test('What-If Transitive Purity simulation matches compiled public/ui.wasm bit-for-bit', async () => {
  const { env } = makeEnv();
  const simRank = await runWhatIfPuritySimulation(new Request(ORIGIN), env, { rank_marginal: true, debt_mode: 'all', limit: 10 });
  assert.equal(simRank.available, true);
  assert.ok(simRank.proj_total > 1000);
  assert.ok(simRank.top_marginal_roots.length > 0);
  const topMod = simRank.top_marginal_roots[0].module;

  const simClear = await mcpTool(env, 'physproof_graph_query', {
    simulate_clear: [topMod],
    debt_mode: 'all',
    rank_whatif: true,
    limit: 10,
  });
  assert.equal(simClear.whatif.unlocked_count, simRank.top_marginal_roots[0].marginal_unlock);
  assert.equal(simClear.whatif.sim_pure, simRank.base_pure + simClear.whatif.unlocked_count);

  // Cross-check against compiled public/ui.wasm directly!
  const uiWasmBytes = fs.readFileSync(path.join(ROOT, 'public/ui.wasm'));
  const pplgBytes = fs.readFileSync(path.join(ROOT, 'public/data/graph.bin'));
  const { instance } = await WebAssembly.instantiate(uiWasmBytes);
  const exp = instance.exports;
  const ptr = exp.bulk_ptr(pplgBytes.byteLength);
  new Uint8Array(exp.memory.buffer, ptr, pplgBytes.byteLength).set(pplgBytes);
  const v = exp.whatif_load_pplg(pplgBytes.byteLength);
  assert.ok(v > 0);
  const out = new Uint32Array(exp.memory.buffer, exp.out_ptr(), 5);
  assert.equal(simRank.proj_total, out[1], 'proj_total must match ui.wasm');
  assert.equal(simRank.base_pure, out[2], 'base_pure must match ui.wasm');
  assert.equal(simRank.total_debt_roots, out[3], 'total_debt_roots must match ui.wasm');

  const rc = exp.whatif_rank_marginal(0, 6, 10);
  assert.ok(rc > 0);
  const rankBuf = new Uint32Array(exp.memory.buffer, exp.whatif_rank_ptr(), rc * 3);
  assert.equal(simRank.top_marginal_roots[0].marginal_unlock, rankBuf[1], 'top marginal_unlock must match ui.wasm');
  assert.equal(simRank.top_marginal_roots[0].raw_blast, rankBuf[2], 'top raw_blast must match ui.wasm');

  // Verify HTTP /.well-known/graph?whatif_clear=...&rank_whatif=1 endpoint
  const httpRes = await handleDiscoveryRoute(
    '/.well-known/graph',
    new Request(`${ORIGIN}/.well-known/graph?whatif_clear=${encodeURIComponent(topMod)}&rank_whatif=1&limit=5`),
    env
  );
  assert.equal(httpRes.status, 200);
  const httpJson = await httpRes.json();
  assert.equal(httpJson.unlocked_count, simClear.whatif.unlocked_count);
});

test('the What-If list takes 32 module names and refuses 33, in the tool, over HTTP and in both schemas', async () => {
  const { env } = makeEnv();
  const names = (n) => Array.from({ length: n }, (_, i) => `PhysProof.NoSuchModule${i}`);
  const http = (list) =>
    handleDiscoveryRoute('/.well-known/graph', new Request(`${ORIGIN}/.well-known/graph?whatif_clear=${list.join(',')}`), env);

  const ok = await http(names(WHATIF_MAX_CLEAR));
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).unresolved_modules.length, WHATIF_MAX_CLEAR);
  const refused = await http(names(WHATIF_MAX_CLEAR + 1));
  assert.equal(refused.status, 400);
  assert.deepEqual(await refused.json(), { error: 'too_many_whatif_modules', given: 33, max: 32 });

  await assert.rejects(
    runWhatIfPuritySimulation(new Request(ORIGIN), env, { clear_modules: names(WHATIF_MAX_CLEAR + 1) }),
    /too_many_whatif_modules:33/
  );
  const tool = MCP_TOOLS.find((t) => t.name === 'physproof_graph_query');
  assert.equal(tool.inputSchema.properties.simulate_clear.maxItems, WHATIF_MAX_CLEAR);
  const webmcp = fs.readFileSync(path.join(ROOT, 'public/webmcp.js'), 'utf8');
  assert.match(webmcp, new RegExp(`simulate_clear: \\{[^\\n]*maxItems: ${WHATIF_MAX_CLEAR} \\}`));
});

test('a What-If name is found exactly, in another case, or by its last part', async () => {
  const { env } = makeEnv();
  const rank = await runWhatIfPuritySimulation(new Request(ORIGIN), env, { rank_marginal: true, limit: 1 });
  const full = rank.top_marginal_roots[0].module;
  const sim = (name) => runWhatIfPuritySimulation(new Request(ORIGIN), env, { clear_modules: [name] });
  const exact = await sim(full);
  assert.deepEqual(exact.cleared_modules, [full]);
  assert.deepEqual((await sim(` ${full.toUpperCase()} `)).cleared_modules, [full]);
  const tail = full.split('.').slice(-2).join('.').toLowerCase();
  const byTail = await sim(tail);
  assert.equal(byTail.cleared_modules.length, 1);
  assert.ok(byTail.cleared_modules[0].toLowerCase().endsWith(`.${tail}`));
  // The same module named twice is cleared once.
  const twice = await runWhatIfPuritySimulation(new Request(ORIGIN), env, { clear_modules: [full, full.toLowerCase()] });
  assert.deepEqual(twice.cleared_modules, [full]);
});

test('texts for agents take the sizes of the labs and the list of papers from the lists themselves', async () => {
  const { env } = makeEnv();
  const cards = Object.keys(LAB_CARDS).length;
  const suites = Object.keys(LAB_SUITE_CONFIG).length;
  const lab = MCP_TOOLS.find((t) => t.name === 'physproof_lab_query');
  assert.ok(lab.description.includes(`${cards}-card`) && lab.description.includes(`all ${suites} PhysProof Lab JSON manifests`));
  for (const file of ['public/webmcp.js', 'public/llms.txt', 'public/agent-prompt.txt']) {
    const text = fs.readFileSync(path.join(ROOT, file), 'utf8');
    assert.doesNotMatch(text, /\b\d+[- ](?:card\b|#lab cards|JSON lab suites|lab JSON suites|suites \+)/, `${file} has a typed-in size`);
  }
  const api = await (await handleDiscoveryRoute('/openapi.json', new Request(`${ORIGIN}/openapi.json`), env)).json();
  for (const p of ALL_PAPERS) assert.ok(api.paths[p.pdf]?.get?.summary.includes(p.title), `openapi.json misses ${p.pdf}`);
  assert.equal(Object.keys(api.paths).filter((k) => k.startsWith('/papers/')).length, ALL_PAPERS.length);
});

test('all 8 MCP resource templates, 14 dataset URIs, and completions/complete resolve cleanly', async () => {
  const { env } = makeEnv();
  assert.equal(MCP_RESOURCES.length, 20);
  assert.equal(MCP_RESOURCE_TEMPLATES.length, 8);

  const trust = JSON.parse((await mcpRpc(env, 'resources/read', { uri: 'physproof://trust' })).result.contents[0].text);
  assert.deepEqual(trust.vertical_proof_rays, VERTICAL_PROOF_RAYS_DATA);

  const ctrl = JSON.parse((await mcpRpc(env, 'resources/read', { uri: 'physproof://control' })).result.contents[0].text);
  assert.equal(ctrl.splitk_empirical?.schema, 'physproof-splitk-empirical-v1');

  for (const uri of [
    'physproof://plain/physics',
    'physproof://lab/catalog',
    'physproof://lab/magic',
    'physproof://lab/ym',
    'physproof://lab/chain',
    'physproof://lab/exhibits',
    ...DATASET_RESOURCE_NAMES.map((n) => `physproof://dataset/${n}`),
  ]) {
    const res = await mcpRpc(env, 'resources/read', { uri });
    assert.ok(res.result?.contents?.[0]?.text, `Failed to read MCP resource ${uri}: ${JSON.stringify(res.error)}`);
    const parsed = JSON.parse(res.result.contents[0].text);
    assert.ok(parsed && typeof parsed === 'object');
  }

  const suiteComp = await mcpRpc(env, 'completions/complete', {
    ref: { type: 'ref/resource', uri: 'physproof://lab/{suite}' },
    argument: { name: 'suite', value: '' },
  });
  for (const expected of ['magic', 'ym', 'chain', 'exhibits', 'catalog']) {
    assert.ok(suiteComp.result.completion.values.includes(expected), `suite completion missing ${expected}`);
  }

  const dsComp = await mcpRpc(env, 'completions/complete', {
    ref: { type: 'ref/resource', uri: 'physproof://dataset/{name}' },
    argument: { name: 'name', value: '' },
  });
  assert.deepEqual(dsComp.result.completion.values, [...DATASET_RESOURCE_NAMES]);
});

test('WebMCP upgraded tools execute cleanly against same-origin JSON routes', async () => {
  const routes = {
    '/tags.json': 'tags.json',
    '/proofs.json': 'proofs.json',
    '/proof-checks.json': 'proof-checks.json',
    '/dossier-physics.json': 'dossier-physics.json',
    '/plain-physics.json': 'plain-physics.json',
    '/live-pictures.json': 'live-pictures.json',
    '/soc.json': 'soc.json',
    '/lean-os.json': 'lean-os.json',
    '/chronicle.json': 'chronicle.json',
    '/lab-chain.json': 'lab-chain.json',
    '/control-cert.json': '../control-cert.json',
    '/phase2-controllers.json': 'phase2-controllers.json',
    '/splitk-empirical.json': 'splitk-empirical.json',
  };
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (routes[u]) {
      const p = path.join(ROOT, 'public/data', routes[u]);
      return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  const callWeb = (name, args) => READONLY_TOOLS.find((t) => t.name === name).execute(args);
  try {
    const cat = await callWeb('physproof_lab_query', { suite: 'catalog', limit: 100 });
    assert.equal(cat.total_cards, Object.keys(LAB_CARDS).length);

    const lean = await callWeb('physproof_lean_query', {
      area: 'physics',
      include_plain: true,
      include_pictures: true,
      include_pillars: true,
      limit: 3,
    });
    assert.ok(lean.plain_texts?.matched_count > 0);
    assert.equal(lean.pillars?.catalog?.length, 9);
    assert.ok(lean.pictures?.total > 0);

    const proofs = await callWeb('physproof_proofs_list', { repo: 'PhysProofOS', include_checks: true });
    assert.ok(proofs.total > 0 && proofs.proofs.every((p) => p.module.startsWith('PhysProofOS.')));
    assert.ok(proofs.proofs[0].checks?.gz_sha256 && proofs.proofs[0].checks?.nanoda_lib_hardened === 'pass');

    const epChecks = await callWeb('physproof_epistemic_quorum', { section: 'proof_checks' });
    assert.equal(epChecks.proof_checks.schema, 'ppl-proof-checks-v1');

    const soc = await callWeb('physproof_silicon_status', { section: 'chain' });
    assert.ok(soc.theorem_to_silicon_chain.length > 0);

    const os = await callWeb('physproof_os_status', { section: 'summary' });
    assert.equal(os.paper?.doi, '10.5281/zenodo.25858984');

    const catches = await callWeb('physproof_chronicle', { section: 'catches' });
    assert.ok(Array.isArray(catches.audit_catches));

    const docs = await callWeb('physproof_docs_catalog', { include_papers: true, limit: 5 });
    assert.equal(docs.papers?.count, ALL_PAPERS.length);

    const ctrl = await callWeb('physproof_control_status', { include_splitk: true, include_live_room: false });
    assert.equal(ctrl.splitk_empirical?.schema, 'physproof-splitk-empirical-v1');
  } finally {
    globalThis.fetch = origFetch;
  }
});
