// The agent tools read the site's files from storage, as the site itself does. When they ask for a key that nothing writes,
// nobody sees an error: they answer with the copy in the last release, which looks the same and gets older.
// And a sync deletes nothing, so a stored file can outlive what it describes.
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { SYNC_TOKEN, serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'public', 'data');

/** Sends `body` to the site as the publishers do, and returns the site's answer. */
async function send(url, method, body, headers = {}) {
  const res = await fetch(url, { method, body, headers: { Authorization: `Bearer ${SYNC_TOKEN}`, ...headers } });
  return res.json();
}
const upload = (site, name, body, headers) => send(site, 'PUT', body, { 'X-PhysProof-File': name, ...headers });

/** Asks the site's agent interface, or one of its tools. */
const ask = async (site, method, params) => (await send(`${site}/mcp`, 'POST', JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }))).result;
const call = async (site, name, args) => (await ask(site, 'tools/call', { name, arguments: args })).structuredContent;

test('The agent tools return the bare-metal status that /metal-status.json shows', async (t) => {
  const site = await serveSite(t, new Map());

  // A newer status than the released copy.
  const newer = JSON.parse(fs.readFileSync(path.join(DATA, 'metal-status.json'), 'utf8'));
  newer.crate_count += 1;
  newer.commit_sha = 'f'.repeat(40);
  for (const isa of newer.isas) isa.name += ' (newer)';
  assert.equal((await upload(site, 'metal-status.json', JSON.stringify(newer))).ok, true);
  assert.deepEqual(await (await fetch(`${site}/metal-status.json`)).json(), newer);

  const { source, full_url, view_url, ...status } = await call(site, 'physproof_metal_status', {});
  assert.equal(source, 'r2');
  assert.deepEqual(status, newer);
  const { contents } = await ask(site, 'resources/read', { uri: 'physproof://metal' });
  assert.deepEqual(JSON.parse(contents[0].text), newer);
  const { hits } = await call(site, 'physproof_search', { query: 'rv64gc', limit: 40 });
  assert.match(hits.find((hit) => hit.layer === 'metal').title, /\(newer\)$/);
});

test('The agent tools return what the certificate says about the co-anchors and the conflicting measurements', async (t) => {
  const site = await serveSite(t, new Map());
  const certificate = await (await fetch(`${site}/epistemic-manifest.json`)).json();
  const { co_anchors, justification_logic: { justification_logic } } = certificate.predicate.noetheron_epistemology;
  assert.deepEqual(Object.keys(co_anchors), ['mm0_c', 'cake_lpr', 'ethos_eunoia_cpc', 'carcara_alethe']);
  assert.ok(justification_logic.claims.length && justification_logic.defeaters.length);

  const section = (name) => call(site, 'physproof_epistemic_quorum', { section: name });
  assert.deepEqual((await section('co_anchors')).co_anchors, co_anchors);
  assert.deepEqual((await section('defeaters')).justification_logic, justification_logic);
  const summary = await section('summary');
  assert.deepEqual([summary.co_anchors, summary.justification_logic], [co_anchors, justification_logic]);
  const { contents } = await ask(site, 'resources/read', { uri: 'physproof://trust' });
  assert.deepEqual(JSON.parse(contents[0].text).epistemic_quorum_summary.co_anchors, co_anchors);

  // Empty fields look like an answer, so no part of one may be empty.
  const empty = (value, at) => (value === null || typeof value !== 'object' ? (value === null ? [at] : [])
    : Object.keys(value).length ? Object.entries(value).flatMap(([key, v]) => empty(v, `${at}.${key}`)) : [at]);
  for (const name of ['summary', 'quorum', 'co_anchors', 'advisories', 'defeaters', 'fixtures']) {
    assert.deepEqual(empty(await section(name), name), [], 'the certificate has an answer that the tool does not return');
  }
});

test('Every stored file the agent tools read is one the site writes', async (t) => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const storage = new Map();
  const site = await serveSite(t, storage, { ENGINE_ATTEST_PUBKEY: publicKey.export({ format: 'jwk' }).x, LIVE_INGEST_TOKEN: SYNC_TOKEN });

  // Fill the storage the way the publishers do: all released files, two engine files and a finished build.
  const uploadedAs = { 'proofs.json': 'proofs/manifest.json', 'lean-os.json': 'riscv/lean-os.json', 'soc.json': 'soc/manifest.json' };
  const keyOf = {};
  for (const file of fs.readdirSync(DATA)) {
    const name = uploadedAs[file] ?? file.replace(/^dossier-/, 'dossiers/');
    const { ok, error } = await upload(site, name, fs.readFileSync(path.join(DATA, file)));
    // Only a release changes a file that is refused for one of these reasons.
    assert.ok(ok || ['invalid_file_param', 'only_a_site_release_changes_this_file'].includes(error), `${file} was refused: ${error}`);
    if (ok) keyOf[file] = [...storage.keys()].at(-1);
  }
  for (const file of ['engine.bin', 'engine-nodes-3.bin', 'engine-nodes-4.bin']) {
    const body = fs.readFileSync(path.join(ROOT, 'fixtures', file));
    const { ok, error } = await upload(site, `engine/${file}`, body, { 'X-PhysProof-Ed25519-Sig': sign(null, body, privateKey).toString('hex') });
    assert.ok(ok, `${file} was refused: ${error}`);
  }
  const build = { run_id: 'run-1', status: 'completed' };
  assert.equal((await send(`${site}/?room=lab`, 'POST', JSON.stringify({ build }), { 'X-PhysProof-Op': 'ingest' })).ok, true);

  // Most keys in the source stand next to the released copy to fall back on: 'head/tags.json', '/data/tags.json'.
  const source = fs.readFileSync(path.join(ROOT, 'src', 'agent_interop.ts'), 'utf8');
  const pairs = [...source.matchAll(/'([a-z]+\/[^']+)',\s+(?:assetPath: )?'\/data\/([^']+)'/g)];
  for (const [, key, file] of pairs) assert.equal(key, keyOf[file], `the agent tools look for ${file} under another key than the site`);

  // The rest has to be in storage as well. A variable part, as in `head/dossiers/${area}.json`, can stand for any name.
  const keys = new Set([...source.matchAll(/(['"`])([a-z]+\/[\w${}./-]+\.(?:json|jsonl|bin))\1/g)].map(([, , key]) => key));
  assert.ok(pairs.length && keys.has('head/dossiers/${area}.json'), 'the keys are no longer written like this in the source');
  const written = [...storage.keys()].join('\n');
  const fits = (key) => new RegExp(`^${key.replaceAll('.', '\\.').replace(/\$\{.+?\}/g, '[^/\\n]+')}$`, 'm').test(written);
  assert.deepEqual([...keys].filter((key) => !fits(key)), [], 'nothing writes these keys, so the tools answer with the released copy');
});

test('The listed dossier areas are the released ones, and each one is served', async (t) => {
  const { DOSSIER_AREAS } = await import('../src/agent_interop.ts');
  const released = fs.readdirSync(DATA).filter((file) => file.startsWith('dossier-'));
  assert.deepEqual(DOSSIER_AREAS.map((area) => `dossier-${area}.json`).sort(), released.sort());
  const site = await serveSite(t, new Map());
  for (const file of released) assert.equal((await fetch(`${site}/${file}`)).status, 200, file);
});

test('Dossiers come and go with the areas in meta.json, without a deployment', async (t) => {
  const storage = new Map();
  const site = await serveSite(t, storage);
  const meta = JSON.parse(fs.readFileSync(path.join(DATA, 'meta.json'), 'utf8'));
  const sync = (areas) => upload(site, 'meta.json', JSON.stringify({ ...meta, areas }));
  const answers = async () => ({
    page: (await fetch(`${site}/dossier-vendor-example.json`)).status,
    tool: (await call(site, 'physproof_lean_query', { area: 'vendor-example' })).matched_modules,
    resource: (await ask(site, 'resources/read', { uri: 'physproof://dossier/vendor-example' }))?.contents.length,
  });

  const modules = { 'Example.Basic': {} };
  await upload(site, 'dossiers/vendor-example.json', JSON.stringify({ schema: 'ppl-dossier-shard-v2', area: 'vendor/Example', modules }));
  await sync([...meta.areas, { id: meta.areas.length, name: 'vendor/Example', count: 1 }]);
  assert.deepEqual(await answers(), { page: 200, tool: modules, resource: 1 });

  await sync(meta.areas);
  assert.ok(storage.has('head/dossiers/vendor-example.json'), 'nothing deletes it');
  assert.deepEqual(await answers(), { page: 404, tool: undefined, resource: undefined });

  await sync(undefined);
  assert.deepEqual(await answers(), { page: 200, tool: modules, resource: 1 }, 'without a list, nothing may disappear');
});

test('An old stored copy does not hide the released results of the finished lab runs', async (t) => {
  const storage = new Map();
  const site = await serveSite(t, storage);
  for (const name of ['lab-quest.json', 'lab-sweep.json']) {
    storage.set(`head/${name}`, JSON.stringify({ title: 'an old copy' }));
    const released = JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));
    assert.deepEqual(await (await fetch(`${site}/${name}`)).json(), released);

    // Nothing would read an upload, so the site refuses it and says where the file belongs.
    for (const target of [name, `head/${name}`]) {
      assert.equal((await upload(site, target, JSON.stringify(released))).commit_it_as, `public/data/${name}`);
    }
  }
});

test('In the expedition list, only the Bell test of 2015 with its printed counts has grade E4', () => {
  const quest = JSON.parse(fs.readFileSync(path.join(DATA, 'lab-quest.json'), 'utf8'));
  const e4 = [...quest.solved, ...quest.discoveries].filter(({ etier }) => etier === 4);
  assert.deepEqual(e4.map(({ id }) => id), ['sol-hensen2015-e4']);
  assert.ok(quest.waves.every(({ status }) => status === 'DONE'), 'the list shows a finished expedition as unfinished');
});
