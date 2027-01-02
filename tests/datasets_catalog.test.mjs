import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  DOSSIER_AREAS,
  buildDatasetsCatalog,
  handleDiscoveryRoute,
  handleMcpRequest,
  MCP_TOOLS,
} from '../src/agent_interop.ts';
import { ASSETS } from './helpers/worker.mjs';
import { ALL_PAPERS } from '../public/papers.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ORIGIN = 'https://physproof.thisness.us';
const LICENCE_URL = {
  'CC0-1.0': 'https://creativecommons.org/publicdomain/zero/1.0/',
  'Apache-2.0': 'https://www.apache.org/licenses/LICENSE-2.0',
  MIT: 'https://opensource.org/licenses/MIT',
};

function makeAssetsEnv(r2Overrides = {}, r2Heads = {}) {
  return {
    CORPUS_R2: {
      get: async (key) => {
        if (Object.prototype.hasOwnProperty.call(r2Overrides, key)) {
          const val = r2Overrides[key];
          if (val instanceof Error) throw val;
          if (val === null) return null;
          if (typeof val === 'string') {
            return {
              text: async () => val,
              json: async () => JSON.parse(val),
            };
          }
          return {
            text: async () => JSON.stringify(val),
            json: async () => val,
          };
        }
        return null;
      },
      head: async (key) => {
        if (Object.prototype.hasOwnProperty.call(r2Heads, key)) {
          const val = r2Heads[key];
          if (val instanceof Error) throw val;
          return val;
        }
        return null;
      },
    },
    ASSETS,
  };
}

test('/datasets.json: Schema.org DataCatalog & Dataset completeness, live parity, and zero broken routes', async () => {
  const env = makeAssetsEnv();
  const res = await handleDiscoveryRoute('/datasets.json', new Request(`${ORIGIN}/datasets.json`), env);
  assert.equal(res?.status, 200);
  assert.ok(res?.headers.get('Content-Type')?.includes('application/ld+json'));
  assert.ok(res?.headers.get('ETag')?.startsWith('"ppl-ds-'));
  assert.ok(res?.headers.get('Last-Modified'));
  assert.ok(res?.headers.get('Link')?.includes('</datasets.json>'));
  assert.ok(res?.headers.get('Content-Signal')?.includes('ai-train=yes'));
  assert.equal(res?.headers.get('TDM-Reservation'), '0');

  const doc = await res.json();
  assert.equal(doc['@context'], 'https://schema.org');
  assert.equal(doc['@type'], 'DataCatalog');
  assert.equal(doc['@id'], `${ORIGIN}/datasets.json`);
  assert.equal(doc.identifier, 'urn:physproof:datasets');
  assert.equal(doc.schema, 'ppl-datasets-v2');
  assert.equal(doc.isAccessibleForFree, true);
  assert.equal(doc.inLanguage, 'en');
  assert.equal(doc.creator?.name, 'Mischa');
  assert.equal(doc.creator?.identifier, 'https://orcid.org/0009-0007-6862-8864');
  assert.equal(doc.publisher?.name, 'PhysProof');
  assert.equal(doc.sameAs?.length, 12);
  assert.ok(doc.sameAs.includes('https://zenodo.org/communities/physproof/'));
  assert.equal(doc.citation?.length, 3);
  for (const { doiUrl } of ALL_PAPERS) {
    assert.ok(doc.sameAs.includes(doiUrl), doiUrl);
    assert.ok(doc.citation.some((paper) => paper.identifier === doiUrl), doiUrl);
  }
  assert.equal(doc.datasetCount, doc.dataset.length);
  assert.equal(doc.dataset.length, 15);
  assert.ok(typeof doc.dateModified === 'string' && !Number.isNaN(Date.parse(doc.dateModified)));
  assert.equal(doc.generated_at, doc.dateModified);

  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'meta.json'), 'utf8'));
  const proofs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const citations = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'citation-lock.json'), 'utf8'));
  const tags = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'tags.json'), 'utf8'));
  const chronicle = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'chronicle.json'), 'utf8'));
  const bench = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'bench-v1.json'), 'utf8'));
  const magic = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-magic.json'), 'utf8'));

  assert.equal(doc.head_sha, meta.head_sha);
  assert.equal(doc.toolchain, meta.toolchain);
  assert.equal(doc.corpus_summary?.total_modules, meta.stats.total_modules);
  assert.equal(doc.corpus_summary?.areas, DOSSIER_AREAS.length);

  // Verify every Dataset entry conforms to Schema.org Dataset + DataDownload rules
  const seenIds = new Set();
  const seenIdentifiers = new Set();
  const advertisedPaths = new Set();

  for (const ds of doc.dataset) {
    assert.equal(ds['@type'], 'Dataset');
    assert.ok(typeof ds['@id'] === 'string' && ds['@id'].startsWith(`${ORIGIN}/datasets.json#`));
    assert.ok(!seenIds.has(ds['@id']), `duplicate @id: ${ds['@id']}`);
    seenIds.add(ds['@id']);
    assert.ok(typeof ds.identifier === 'string' && ds.identifier.startsWith('physproof:'));
    assert.ok(!seenIdentifiers.has(ds.identifier), `duplicate identifier: ${ds.identifier}`);
    seenIdentifiers.add(ds.identifier);
    assert.ok(typeof ds.name === 'string' && ds.name.length > 5);
    assert.ok(typeof ds.description === 'string' && ds.description.length > 20, `missing description on ${ds.identifier}`);
    assert.ok(typeof ds.url === 'string' && ds.url.startsWith(`${ORIGIN}/`));
    assert.equal(ds.isAccessibleForFree, true);
    for (const lic of [ds.license].flat()) assert.ok(Object.values(LICENCE_URL).includes(lic), `unknown licence on ${ds.identifier}: ${lic}`);
    assert.ok(Array.isArray(ds.distribution) && ds.distribution.length >= 1, `missing distribution on ${ds.identifier}`);
    advertisedPaths.add(new URL(ds.url).pathname);

    for (const dl of ds.distribution) {
      assert.equal(dl['@type'], 'DataDownload');
      assert.ok(typeof dl.name === 'string' && dl.name.length > 2);
      assert.ok(typeof dl.contentUrl === 'string' && dl.contentUrl.startsWith(`${ORIGIN}/`));
      assert.ok(typeof dl.encodingFormat === 'string' && dl.encodingFormat.includes('/'));
      advertisedPaths.add(new URL(dl.contentUrl).pathname);
    }
  }

  // Verify live counts on key datasets
  const byId = Object.fromEntries(doc.dataset.map((d) => [d.identifier, d]));
  assert.equal(byId['physproof:area-dossiers'].areas.length, DOSSIER_AREAS.length);
  assert.equal(byId['physproof:area-dossiers'].distribution.length, DOSSIER_AREAS.length);
  assert.equal(byId['physproof:kernel-proof-closures'].count, proofs.proofs.length);
  assert.equal(byId['physproof:kernel-proof-closures'].summary.total, proofs.proofs.length);
  assert.equal(byId['physproof:citation-lock'].count, Object.keys(citations.entries).length);
  assert.equal(byId['physproof:tags-and-scope-ledger'].count, tags.count);
  assert.equal(byId['physproof:chronicle-and-history'].count, chronicle.milestones.length);
  assert.equal(byId['physproof:physproof-bench'].summary.wave_id, bench.wave_id);
  assert.equal(byId['physproof:physproof-bench'].summary.kernel_authority, 0);
  assert.equal(byId['physproof:empirical-labs'].distribution.length, 12);
  assert.equal(byId['physproof:empirical-labs'].summary.magic_certificates, magic.certificates.length);
  assert.ok(
    byId['physproof:empirical-labs'].distribution.some((d) => d.contentUrl === `${ORIGIN}/lab-chain.json`),
    'empirical-labs must include /lab-chain.json'
  );
  assert.ok(
    byId['physproof:empirical-labs'].distribution.some((d) => d.contentUrl === `${ORIGIN}/lab-magic.json`),
    'empirical-labs must include /lab-magic.json'
  );
  assert.ok(
    byId['physproof:empirical-labs'].distribution.some((d) => d.contentUrl === `${ORIGIN}/lab-ym.json`),
    'empirical-labs must include /lab-ym.json'
  );
  assert.ok(
    byId['physproof:system-silicon-os-forge'].distribution.some((d) => d.contentUrl === `${ORIGIN}/control-cert.json`),
    'system-silicon-os-forge must include /control-cert.json'
  );

  // Every advertised URL path must be wired in worker.ts ALLOWED_EDGE_AGENT_EXACT (or wildcard) & wrangler.jsonc
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  for (const p of advertisedPaths) {
    if (p.startsWith('/dossier-') || p.startsWith('/.well-known/')) continue;
    assert.ok(workerSrc.includes(`'${p}'`), `worker.ts missing advertised dataset route ${p}`);
    assert.ok(wranglerSrc.includes(`"${p}"`), `wrangler.jsonc run_worker_first missing ${p}`);
  }
});

test('/datasets.json: live R2 overrides propagate dynamically without hardcoded staleness', async () => {
  const customSha = 'deadbeef1234567890abcdef1234567890abcdef';
  const env = makeAssetsEnv(
    {
      'head/meta.json': {
        schema: 'ppl3',
        head_sha: customSha,
        head_ts: 1798500000,
        toolchain: 'leanprover/lean4:v4.38.0',
        bin_bytes: 512000,
        bin_sha256: '0123456789abcdef',
        stats: { total_modules: 2001, project_modules: 1960, vendored_modules: 41, total_theorems: 50000 },
        areas: [
          { id: 0, name: 'Physics', count: 512 },
          { id: 1, name: 'vendor/EllipticPdes', count: 41 },
        ],
      },
      'proofs/manifest.json': {
        proofs: [
          { key: 'a', module: 'PhysProof.A', zero_axioms: true, gz_bytes: 1000, raw_bytes: 5000 },
          { key: 'b', module: 'PhysProofOS.B', zero_axioms: false, gz_bytes: 2000, raw_bytes: 8000 },
        ],
      },
      'forge/bench-v1.json': {
        schema: 'physproof-bench/v1',
        wave_id: 'exp4-wave99-test',
        generated_at_utc: '2026-12-30T12:00:00Z',
        kernel_authority: 0,
        trust_tier: 'class_c_empirical_unverified_by_kernel',
        run_mode: 'live_verified',
        duel_matrix: [{ target_id: 't1' }, { target_id: 't2' }, { target_id: 't3' }],
        leaderboard: [{ model: 'm1' }],
        required_blind_audit_modes: ['vacuity', 'warrant', 'axiom'],
      },
    },
    {
      'head/rlvr-dossiers.jsonl': {
        size: 1234567,
        uploaded: new Date('2099-12-31T01:02:03Z'),
        customMetadata: { crc32: 'aabbccdd' },
      },
      'head/env-manifest.json': {
        size: 7654321,
        uploaded: new Date('2026-12-29T00:00:00Z'),
        customMetadata: { crc32: '11223344' },
      },
    }
  );

  const doc = await buildDatasetsCatalog(new Request(`${ORIGIN}/datasets.json`), env);
  assert.equal(doc.head_sha, customSha);
  assert.equal(doc.toolchain, 'leanprover/lean4:v4.38.0');
  assert.equal(doc.version, customSha.slice(0, 12));
  assert.equal(doc.dateModified, '2099-12-31T01:02:03.000Z');
  assert.equal(doc.sources.meta, 'r2');
  assert.equal(doc.sources.proofs, 'r2');
  assert.equal(doc.sources.bench, 'assets', 'the benchmark comes with the release: an old copy in R2 must not win');

  const byId = Object.fromEntries(doc.dataset.map((d) => [d.identifier, d]));
  assert.deepEqual(byId['physproof:area-dossiers'].areas, ['physics', 'vendor-ellipticpdes']);
  assert.equal(byId['physproof:area-dossiers'].distribution[0].moduleCount, 512);
  assert.equal(byId['physproof:kernel-proof-closures'].count, 2);
  assert.deepEqual(byId['physproof:kernel-proof-closures'].summary, {
    total: 2,
    physproof: 1,
    system: 1,
    zero_axioms: 1,
    total_gz_bytes: 3000,
    total_raw_bytes: 13000,
  });
  assert.notEqual(byId['physproof:physproof-bench'].version, 'exp4-wave99-test');
  assert.equal(byId['physproof:rlvr-dossiers'].distribution[0].contentSize, '1234567');
  assert.equal(byId['physproof:rlvr-dossiers'].distribution[0].crc32, 'aabbccdd');
  assert.equal(byId['physproof:env-and-graph'].distribution[0].contentSize, '7654321');
});

test('/datasets.json: deterministic ETag, 304 Not Modified, HEAD, OPTIONS, 405, and MCP parity', async () => {
  const env = makeAssetsEnv();

  const res1 = await handleDiscoveryRoute('/datasets.json', new Request(`${ORIGIN}/datasets.json`), env);
  const res2 = await handleDiscoveryRoute('/datasets.json', new Request(`${ORIGIN}/datasets.json`), env);
  assert.equal(res1?.status, 200);
  assert.equal(res2?.status, 200);
  const etag = res1.headers.get('ETag');
  assert.ok(etag);
  assert.equal(res2.headers.get('ETag'), etag, 'ETag must be deterministic across identical underlying data');

  // Conditional GET with exact, weak, and wildcard If-None-Match -> 304
  for (const inm of [etag, `W/${etag}`, '*']) {
    const res304 = await handleDiscoveryRoute(
      '/datasets.json',
      new Request(`${ORIGIN}/datasets.json`, { headers: { 'If-None-Match': inm } }),
      env
    );
    assert.equal(res304?.status, 304);
    assert.equal(await res304.text(), '');
  }

  // HEAD -> 200 with empty body and matching ETag
  const resHead = await handleDiscoveryRoute(
    '/datasets.json',
    new Request(`${ORIGIN}/datasets.json`, { method: 'HEAD' }),
    env
  );
  assert.equal(resHead?.status, 200);
  assert.equal(resHead.headers.get('ETag'), etag);
  assert.equal(await resHead.text(), '');

  // OPTIONS -> 204
  const resOpt = await handleDiscoveryRoute(
    '/datasets.json',
    new Request(`${ORIGIN}/datasets.json`, { method: 'OPTIONS' }),
    env
  );
  assert.equal(resOpt?.status, 204);

  // POST -> 405 Method Not Allowed
  const resPost = await handleDiscoveryRoute(
    '/datasets.json',
    new Request(`${ORIGIN}/datasets.json`, { method: 'POST' }),
    env
  );
  assert.equal(resPost?.status, 405);
  assert.equal(resPost.headers.get('Allow'), 'GET, HEAD, OPTIONS');

  // MCP resource physproof://datasets parity
  const mcpRes = await handleMcpRequest(
    new Request(`${ORIGIN}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'MCP-Protocol-Version': '2025-11-25' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'resources/read', params: { uri: 'physproof://datasets' } }),
    }),
    env
  );
  assert.equal(mcpRes.status, 200);
  const mcpBody = await mcpRes.json();
  const mcpDoc = JSON.parse(mcpBody.result.contents[0].text);
  const httpDoc = await res1.json();
  assert.deepEqual(mcpDoc, httpDoc);
});

test('/datasets.json: fault resilience on corrupt R2 JSON, throwing R2, and total missing assets (zero fabricated counts)', async () => {
  const brokenEnv = {
    CORPUS_R2: {
      get: async (key) => {
        if (key === 'head/meta.json') throw new Error('r2_transient_timeout');
        if (key === 'proofs/manifest.json') return { json: async () => 'not-an-object' };
        if (key === 'head/citation-lock.json') return { json: async () => JSON.parse('{bad json') };
        if (key === 'forge/bench-v1.json') return { json: async () => [1, 2, 3] };
        return null;
      },
      head: async () => {
        throw new Error('head_unavailable');
      },
    },
    ASSETS: {
      fetch: async () => new Response('Not Found', { status: 404 }),
    },
  };

  const res = await handleDiscoveryRoute('/datasets.json', new Request(`${ORIGIN}/datasets.json`), brokenEnv);
  assert.equal(res?.status, 200);
  const doc = await res.json();
  assert.equal(doc['@type'], 'DataCatalog');
  assert.equal(doc.head_sha, null);
  assert.equal(doc.toolchain, null);
  assert.equal(doc.dateModified, null);
  assert.equal(doc.corpus_summary, null);
  assert.equal(doc.dataset.length, 15);

  const byId = Object.fromEntries(doc.dataset.map((d) => [d.identifier, d]));
  // Honest nulls when manifests are absent (never fabricating stale counts)
  assert.equal(byId['physproof:kernel-proof-closures'].count, null);
  assert.equal(byId['physproof:citation-lock'].count, null);
  assert.equal(byId['physproof:tags-and-scope-ledger'].count, null);
  assert.equal(byId['physproof:chronicle-and-history'].count, null);
  assert.deepEqual(byId['physproof:area-dossiers'].areas, [...DOSSIER_AREAS]);
});

test('worker.ts: edge-caches /datasets.json and purges it on every upstream dataset upload', () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(
    workerSrc.includes("pathname === '/datasets.json'") && workerSrc.includes('withEdgeCache'),
    'worker.ts must edge-cache /datasets.json'
  );
  // Every major dataset PUT handler must purge /datasets.json
  for (const token of [
    "'/meta.json', '/datasets.json'",
    "'/proofs.json', '/datasets.json'",
    "'/tags.json', '/datasets.json'",
    "'/chronicle.json', '/changes.json', '/feed.xml', '/datasets.json'",
    "'/history.json', '/changes.json', '/datasets.json'",
    "'/soc.json', '/datasets.json'",
    "'/lean-os.json', '/datasets.json'",
    "'/metal-status.json', '/datasets.json'",
    "'/rlvr-dossiers.jsonl', '/datasets.json'",
    "'/lab-magic.json', '/datasets.json'",
    "'/lab-ym.json', '/datasets.json'",
    "'/epistemic-manifest.json', '/ro-crate-metadata.json', '/datasets.json'",
  ]) {
    assert.ok(workerSrc.includes(token), `worker.ts missing purgeEdgeCache entry for ${token}`);
  }
});

test('/rlvr-dossiers.jsonl: every description names exactly the licences that the rows carry', async () => {
  const rows = fs.readFileSync(path.join(ROOT, 'public', 'data', 'rlvr-dossiers.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const inRows = [...new Set(rows.map((r) => r.license_signal.split(':')[0]))].sort();
  assert.ok(rows.length > 1000);

  const doc = await buildDatasetsCatalog(new Request(`${ORIGIN}/datasets.json`), makeAssetsEnv());
  const ds = doc.dataset.find((d) => d.identifier === 'physproof:rlvr-dossiers');
  assert.deepEqual([ds.license].flat().sort(), inRows.map((l) => LICENCE_URL[l]).sort());

  const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const tool = MCP_TOOLS.find((t) => t.name === 'physproof_rlvr_query');
  const around = (f, needle) => {
    const hits = read(f).split('\n').filter((l) => l.includes(needle));
    assert.ok(hits.length > 0, `${f} no longer describes ${needle}`);
    return hits.map((l) => { const i = l.indexOf(needle); return l.slice(Math.max(0, i - 160), i + 260); });
  };
  const texts = [
    ds.description,
    tool.description,
    ...around('public/webmcp.js', 'RLVR formal-physics dossier training corpus'),
    ...around('public/agent-prompt.txt', '/rlvr-dossiers.jsonl'),
    ...around('public/llms.txt', 'RLVR training export'),
    ...around('README.md', 'RLVR training export'),
    ...around('src/agent_interop.ts', 'RLVR formal-physics dossier training corpus'),
    ...around('src/agent_interop.ts', 'RLVR Formal-Physics Training Corpus (JSONL'),
  ];
  for (const text of texts) {
    for (const lic of inRows) assert.ok(text.includes(lic), `"${text.slice(0, 120)}" does not name ${lic}`);
  }
});
