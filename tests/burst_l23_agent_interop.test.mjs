import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import {
  DOSSIER_AREAS,
  MCP_RESOURCES,
  buildChangesSnapshot,
  buildLiveOverviewData,
  handleDiscoveryRoute,
  handleLlmsFullText,
  handleMcpRequest,
  renderLiveOverviewMarkdown,
  runUnifiedAgentSearch,
} from '../src/agent_interop.ts';

const ORIGIN = 'https://physproof.thisness.us';
const PUBLIC = new URL('../public/', import.meta.url);
const data = (name) => JSON.parse(fs.readFileSync(new URL(`data/${name}`, PUBLIC), 'utf8'));

/** An environment without storage: every file comes from public/, or from `files`, or nothing does (`missing`). */
function mockEnv({ missing = false, files = {} } = {}) {
  const none = async () => null;
  return {
    CORPUS_R2: { get: none },
    ASSETS: {
      fetch: async (req) => {
        const name = new URL(req.url).pathname.slice(1);
        if (files[name]) return new Response(JSON.stringify(files[name]));
        const file = new URL(name, PUBLIC);
        return missing || !fs.existsSync(file) ? new Response('Not Found', { status: 404 }) : new Response(fs.readFileSync(file));
      },
    },
    LIVE_TRACE: { getByName: () => ({ getStatus: none, getBuildHeader: none, getStatusAndBuildHeader: async () => ({ status: null, build: null }) }) },
    TELEMETRY_HUB: { getByName: () => ({ getSnapshot: none }) },
  };
}

const req = (path = '/') => new Request(ORIGIN + path);

async function rpc(env, method, params) {
  const res = await handleMcpRequest(
    new Request(`${ORIGIN}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env
  );
  return res.json();
}

async function tool(env, name, args = {}) {
  const { result } = await rpc(env, 'tools/call', { name, arguments: args });
  assert.equal(result.isError, false, JSON.stringify(result.content));
  return result.structuredContent;
}

test('search reads the text of lab dispatches and hardware mutants, and shows it', async () => {
  const env = mockEnv();
  const khinchin = await runUnifiedAgentSearch(req(), env, 'Khinchin', 40);
  assert.ok(khinchin.hits.some((h) => h.id === 'pi-disp-001'));
  for (const q of ['Khinchin', 'Hodge', 'closure', 'NMOS', 'Rubidium', 'PmpLockLatch']) {
    const { hits } = await runUnifiedAgentSearch(req(), env, q, 40);
    const shown = hits.filter((h) => /^(lab-(pi|zeta|quest|silicon)|silicon-mutant)$/.test(h.layer));
    if (q !== 'closure') assert.ok(shown.length, q);
    for (const h of shown) assert.ok(h.snippet.length > 5 && !h.snippet.includes('undefined'), `${q}: ${h.id}`);
  }
});

test('changes: an unknown commit matches nothing, and the deltas start at the matched point', async () => {
  const env = mockEnv();
  const { milestones } = data('chronicle.json');
  const { points } = data('history.json');

  const unknown = await buildChangesSnapshot(req(), env, { since: 'zzzzzzz' });
  assert.equal(unknown.matched_milestones, 0);
  assert.deepEqual(unknown.history_window.metric_deltas, {});
  assert.match(unknown.note, /matches no/);

  const m = milestones[3];
  const byId = await buildChangesSnapshot(req(), env, { since: m.id });
  assert.equal(byId.matched_milestones, 4);
  assert.ok(byId.history_window.from_utc >= m.date_utc);

  const sync = points.findLast((p) => p.source === 'sync-corpus' && !milestones.some((x) => Object.values(x.commits).includes(p.physproof_sha)));
  if (sync) {
    const bySync = await buildChangesSnapshot(req(), env, { since: sync.physproof_sha.slice(0, 9) });
    const first = points.find((p) => p.physproof_sha === sync.physproof_sha);
    assert.equal(bySync.history_window.from_utc, first.date_utc);
    assert.equal(bySync.matched_milestones, milestones.filter((x) => x.date_utc >= first.date_utc).length);
  }

  const future = await buildChangesSnapshot(req(), env, { since: '2999-01-01' });
  assert.equal(future.history_window.points_count, 0);
  assert.deepEqual(future.history_window.metric_deltas, {});

  const all = await buildChangesSnapshot(req(), env);
  assert.equal(all.matched_milestones, milestones.length);
  assert.equal(all.history_window.points_count, points.length);
});

test('proofs list: the repo filter tells the libraries apart', async () => {
  const env = mockEnv();
  const { proofs } = data('proofs.json');
  const count = (lib) => proofs.filter((p) => p.module.split('.')[0] === lib).length;
  for (const lib of ['PhysProof', 'PhysProofISA', 'PhysProofOS', 'PhysProofSoC']) {
    assert.equal((await tool(env, 'physproof_proofs_list', { repo: lib })).total, count(lib), lib);
  }
  for (const repo of ['PhysProofSystem', 'physproof-system']) {
    assert.equal((await tool(env, 'physproof_proofs_list', { repo })).total, proofs.length - count('PhysProof'));
  }
});

test('control status: each phase 2 system has a name, a module and program sizes', async () => {
  const { systems } = (await tool(mockEnv(), 'physproof_control_status')).phase2_controllers;
  const bundle = data('phase2-controllers.json').systems;
  assert.deepEqual(Object.keys(systems), Object.keys(bundle));
  for (const [id, s] of Object.entries(systems)) {
    assert.deepEqual(s, {
      title: bundle[id].label,
      dim: bundle[id].dim,
      lean_module: bundle[id].lean_module,
      rom_bytes: bundle[id].pcbm.rv64im.pcbm_size_bytes,
      insns: bundle[id].pcbm.rv64im.instruction_count,
    });
  }
});

test('graph query: zero-external, constructive_pct and the exact match', async () => {
  const env = mockEnv();
  const zero = await tool(env, 'physproof_graph_query', { only_zero_external: true, limit: 100 });
  const { modules, summary } = data('grad-frontier.json');
  assert.ok(zero.matched_count > 0 && zero.matched_count <= summary.zero_external);
  for (const m of zero.modules) assert.deepEqual(modules[m.module][4], [], m.module);

  const metrics = data('env-manifest.json').moduleMetrics;
  const noData = Object.keys(metrics).find((k) => metrics[k].constructivity.constructive_pct === 255);
  const byPct = await tool(env, 'physproof_graph_query', { sort_by: 'constructive_pct', limit: 100 });
  for (const m of byPct.modules) assert.ok(m.constructivity.constructive_pct <= 100 && m.constructivity.constructive_pct !== null);
  assert.equal(byPct.modules[0].constructivity.constructive_pct, 100);

  const exact = await tool(env, 'physproof_graph_query', { module: noData, include_grad_frontier: true });
  assert.equal(exact.exact_match.constructivity.constructive_pct, null);
  assert.deepEqual(exact.grad_frontier_summary, summary);
  assert.ok(exact.network_audit.top_type_hubs.length > 0);
  const bare = await tool(env, 'physproof_graph_query', { module: noData, include_network_audit: false });
  assert.equal(bare.network_audit, undefined);
});

test('RLVR query: the licence at the top is the licence of the rows', async () => {
  const env = mockEnv();
  const apache = await tool(env, 'physproof_rlvr_query', { query: 'Apache-2.0:attribution-required' });
  assert.ok(apache.matched_count > 0);
  assert.equal(apache.license, 'Apache-2.0:attribution-required');
  const all = await tool(env, 'physproof_rlvr_query');
  assert.match(all.license, /^mixed.*Apache-2\.0:attribution-required/);
});

test('lab query: an unknown section is an error that names the valid ones', async () => {
  const { result } = await rpc(mockEnv(), 'tools/call', { name: 'physproof_lab_query', arguments: { suite: 'omnibus', section: 'bogus' } });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /invalid_lab_section:bogus.*predictions/);
  const all = await tool(mockEnv(), 'physproof_lab_query', { suite: 'omnibus', section: 'all' });
  assert.ok(all.predictions && all.refutations);
});

test('the glossary resource fills every placeholder', async () => {
  const { result } = await rpc(mockEnv(), 'resources/read', { uri: 'physproof://glossary' });
  assert.doesNotMatch(result.contents[0].text, /\{\{\w+\}\}/);
});

test('without the manifests no text or tool states a good result', async () => {
  const env = mockEnv({ missing: true });
  const md = renderLiveOverviewMarkdown(ORIGIN, await buildLiveOverviewData(req(), env));
  assert.doesNotMatch(md, /`0` sorrys|UART `OK`|`0` forbidden|csimp=0|native_decide=0|\*\*\d+ curated/);
  const full = await (await handleLlmsFullText(req('/llms-full.txt'), env)).text();
  assert.doesNotMatch(full, /passed=true|Sorrys\*\*: 0/);

  const forge = await tool(env, 'physproof_forge_status');
  assert.deepEqual([forge.source, forge.core_runtime_zero_deps, forge.kernel_authority], ['missing', null, null]);
  assert.equal((await tool(env, 'physproof_metal_status', { isa: 'rv64gc' })).external_deps, null);
  const trust = JSON.parse((await rpc(env, 'resources/read', { uri: 'physproof://trust' })).result.contents[0].text);
  assert.equal(trust.exported_closures, null);

  const named = ['meta', 'silicon', 'os', 'proofs', 'chronicle', 'control', 'epistemic', 'metal', 'forge', 'bench', 'grad-frontier', 'citations', 'lab/pi'];
  for (const name of named) {
    const { error } = await rpc(env, 'resources/read', { uri: `physproof://${name}` });
    assert.match(error?.message || '', /manifest_unavailable/, name);
    assert.ok((await rpc(mockEnv(), 'resources/read', { uri: `physproof://${name}` })).result, name);
  }
});

test('/llms-full.txt shows references, grades, properties, dates and the axioms of the certificate', async () => {
  const full = await (await handleLlmsFullText(req('/llms-full.txt'), mockEnv())).text();
  assert.ok(!full.includes('[object Object]'));
  const tag = data('tags.json').tags.find((t) => t.refs.length);
  const line = full.split('\n').find((l) => l.startsWith(`- **${tag.id}**`));
  assert.ok(line.includes(`[${tag.scope.grade}]`) && line.includes(`refs: ${tag.refs[0].kind} ${tag.refs[0].id}`), line);
  const [m] = data('chronicle.json').milestones;
  assert.ok(full.includes(`- **${m.id}** (${m.date_utc}) — ${m.title}: ${m.summary}`));
  const [thm] = data('lean-os.json').security_theorems;
  assert.ok(full.includes(`\`${thm.name}\` — ${thm.property}`));

  const lab = data('lab.json');
  assert.ok(full.includes(`(${lab.proof.decls_checked} decls, axioms \`[${lab.proof.expected_axioms.join(', ')}]\`)`));
  const withAxiom = { ...lab, proof: { ...lab.proof, expected_axioms: ['propext'] } };
  const other = await (await handleLlmsFullText(req('/llms-full.txt'), mockEnv({ files: { 'data/lab.json': withAxiom } }))).text();
  assert.ok(other.includes('axioms `[propext]`'));
});

test('the catalogues agree with the data that the site serves', async () => {
  const env = mockEnv();
  const openapi = await (await handleDiscoveryRoute('/openapi.json', req('/openapi.json'), env)).json();
  const kind = openapi.paths['/'].get.parameters.find((p) => p.name === 'kind');
  assert.ok(kind.schema.enum.includes('dispatch'));
  assert.ok(openapi.paths['/llms-full.txt'].get.summary.includes(`${DOSSIER_AREAS.length} Area Dossiers`));

  const catalog = await (await handleDiscoveryRoute('/.well-known/api-catalog', req('/.well-known/api-catalog'), env)).text();
  for (const file of ['exhibits.json', 'lab-magic.json', 'lab-ym.json']) assert.ok(catalog.includes(`/${file}"`), file);

  const edges = data('soc.json').theorem_to_silicon_chain.length;
  assert.ok(MCP_RESOURCES.find((r) => r.uri === 'physproof://silicon').description.includes(`${edges}-edge chain`));
});
