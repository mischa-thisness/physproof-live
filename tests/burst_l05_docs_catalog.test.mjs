// The docs catalog: what the agent tools are told about filters, totals and files at the root of a repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_DOCS, PANEL_DOCS, getRecencyBucket, lookupDocByToken, searchDocsCatalog } from '../public/docs_data.js';
import { READONLY_TOOLS } from '../public/webmcp.js';

const tool = READONLY_TOOLS.find((t) => t.name === 'physproof_docs_catalog');
const at = (token, repo) => { const d = lookupDocByToken(token, repo); return d && `${d.repo}:${d.path}`; };

test('every advertised kind finds its documents, and matched_count counts all of them', async () => {
  for (const kind of tool.inputSchema.properties.kind.enum) {
    assert.ok((await tool.execute({ kind })).matched_count > 0, `kind ${kind} finds nothing`);
  }
  assert.equal((await tool.execute({ kind: 'idx' })).matched_count, ALL_DOCS.filter((d) => d.kind === 'INDEX').length);
  const list = await tool.execute({});
  assert.equal(list.matched_count, ALL_DOCS.length);
  assert.equal(list.docs.length, 30);
  assert.equal((await tool.execute({ limit: 3 })).docs.length, 3);
});

test('README.md, CHANGELOG.md and NOTICE.md mean the file at the root of the repo asked for', () => {
  assert.equal(at('PhysProof/README.md'), 'physproof:README.md');
  assert.equal(at('system:README.md'), 'system:README.md');
  assert.equal(at('README.md', 'live'), 'live:README.md');
  assert.equal(at('docs/README.md', 'live'), 'live:docs/README.md');
  assert.equal(at('NOTICE.md'), 'physproof:NOTICE.md');
  assert.equal(at('NOTICE.md', 'live'), 'live:NOTICE.md');
  assert.equal(at('physproof-system/NOTICE.md'), 'system:NOTICE.md');
  assert.equal(at('forge:NOTICE.md'), null, 'physproof-forge has none');
});

test('an unknown repo finds nothing instead of PhysProof', () => {
  assert.equal(at('mathlib4:README.md'), null);
  assert.equal(at('README.md', 'physprof'), null);
  assert.deepEqual(searchDocsCatalog({ repo: 'mathlib4' }), []);
  assert.equal(at('CNL-20261215-64E6', 'mathlib4'), 'live:docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md', 'a document number is valid everywhere');
  assert.equal(at('TRUST.md', ''), 'physproof:TRUST.md', 'no repo means PhysProof');
});

test('the label of an older document names its own time', () => {
  assert.equal(getRecencyBucket('2026-12-05', '2026-12-24').label, 'EARLIER IN DEC 2026');
  assert.equal(getRecencyBucket('2026-11-29', '2026-12-24').label, 'NOV 2026 & EARLIER');
  assert.equal(getRecencyBucket('2027-01-03', '2027-01-20').label, 'EARLIER IN JAN 2027');
  assert.equal(getRecencyBucket('2026-12-20', '2027-01-20').label, 'DEC 2026 & EARLIER');
});

test('the group of council decisions holds only council decisions', () => {
  const group = (label) => PANEL_DOCS.index.groups.find((g) => g.label === label).items;
  assert.deepEqual(group('EXECUTIVE COUNCIL DECISIONS').filter((d) => d.kind !== 'CNL'), []);
  assert.ok(group('DEEP RESEARCH DOSSIERS').some((d) => d.tag === 'DR-20261225-A8D6'));
});
