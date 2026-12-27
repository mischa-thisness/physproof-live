import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const data = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', name), 'utf8'));
const { READONLY_TOOLS } = await import('../public/webmcp.js');
const tool = (name) => READONLY_TOOLS.find((t) => t.name === name);

async function call(name, args) {
  const files = { '/forge-status.json': 'forge-status.json', '/epistemic-manifest.json': 'epistemic_manifest.json', '/noetheron-fixtures.json': 'noetheron-fixtures.json' };
  const before = globalThis.fetch;
  globalThis.fetch = async (u) => ({ ok: true, json: async () => data(files[u]) });
  try {
    return await tool(name).execute(args);
  } finally {
    globalThis.fetch = before;
  }
}

test('the browser tools return the section that was asked for', async () => {
  const forge = data('forge-status.json');
  assert.deepEqual(await call('physproof_forge_status', { section: 'guards' }), { kernel_authority: 0, guards: forge.guards });
  assert.deepEqual(await call('physproof_forge_status', { section: 'docs' }), { docs: forge.docs });
  assert.deepEqual(await call('physproof_forge_status', { section: 'all' }), forge);
  const summary = await call('physproof_forge_status', {});
  assert.deepEqual(summary.counts, forge.counts);
  assert.ok(!('guards' in summary) && !('campaigns' in summary));

  const manifest = data('epistemic_manifest.json');
  const fixtures = data('noetheron-fixtures.json');
  assert.deepEqual(await call('physproof_epistemic_quorum', { section: 'all' }), { manifest, noetheron_fixtures: fixtures });
  assert.deepEqual(await call('physproof_epistemic_quorum', { section: 'fixtures' }), { noetheron_fixtures: fixtures });
  const { justification_logic } = await call('physproof_epistemic_quorum', { section: 'defeaters' });
  assert.ok(justification_logic);
  assert.deepEqual(justification_logic, manifest.predicate.noetheron_epistemology.justification_logic.justification_logic);
  for (const [section, keys] of [['quorum', ['closures', 'arena_quorum']], ['co_anchors', ['co_anchors']], ['advisories', ['security_advisories']]]) {
    const got = await call('physproof_epistemic_quorum', { section });
    assert.deepEqual(Object.keys(got), keys);
    for (const k of keys) assert.ok(got[k], `${section}.${k}`);
  }
  const epSummary = await call('physproof_epistemic_quorum', {});
  assert.equal(epSummary.subjects_count, manifest.subject.length);
  assert.ok(!('predicate' in epSummary));
});

test('matched_count is the number of matches, not of the documents returned', async () => {
  const res = await call('physproof_docs_catalog', { repo: 'physproof', limit: 5 });
  assert.equal(res.docs.length, 5);
  assert.ok(res.matched_count > 30);
});

test('the numbers in the tool texts are those of the data', () => {
  const soc = data('soc.json').silicon_scope_ledger;
  assert.ok(tool('physproof_silicon_status').description.includes(`${soc.length}-entry SiliconScopeLedger ${soc[0].id}..${soc.at(-1).id}`));
  const read = tool('physproof_read_source');
  assert.ok(read.description.includes(`all ${read.inputSchema.properties.repo.enum.length} allowlisted repositories`));
});

test('a row of a trust table gets its own explanation, not that of a word inside it', async () => {
  const { lookupTrustRowTip, lookupTrustKeyTip } = await import('../public/trust_explainers.js');
  const title = (text) => lookupTrustRowTip(text)?.title;
  assert.equal(title('Stratum 2 — Independent Non-Lean Co-Anchors & External Equivalence'), 'Stratum 2 — Independent Co-Anchors & EDA Equivalence');
  assert.equal(title('Gate G0-Kernel — lean4export 3.1.0 NDJSON Cone Pinning'), 'Gate G0-Kernel — Elaborated NDJSON Cone Pinning');
  // The rows and code words that are about the attribute still have its card.
  const extern = lookupTrustKeyTip('extern');
  for (const text of ['@[extern] / attribute [...] extern', '@[extern "c_fn"]']) assert.equal(lookupTrustRowTip(text), extern, text);
  assert.equal(lookupTrustKeyTip('external equivalence'), null);
});
