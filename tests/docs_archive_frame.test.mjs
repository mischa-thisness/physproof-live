import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  ALL_DOCS,
  DOC_META,
  DOC_SORT_MODES,
  DOC_TYPES,
  DOC_TYPE_ORDER,
  EARLIEST_DOC_DATE,
  LATEST_DOC_DATE,
  PANEL_DOCS,
  formatDocDate,
  formatRelativeRecency,
  getRecencyBucket,
  searchDocsCatalog,
  sortDocs,
} from '../public/docs_data.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Docs Archive: 100% date/summary/archetype coverage across all indexed documents', () => {
  assert.ok(ALL_DOCS.length >= 104, `Expected >= 104 docs, got ${ALL_DOCS.length}`);
  assert.equal(DOC_TYPE_ORDER.length, 8, 'Must define all 8 semantic document archetypes');
  assert.equal(DOC_SORT_MODES.length, 6, 'Must expose all 6 intelligent sort modes');
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(EARLIEST_DOC_DATE));
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(LATEST_DOC_DATE));
  assert.ok(LATEST_DOC_DATE >= EARLIEST_DOC_DATE);

  const typeCounts = new Map();
  for (const doc of ALL_DOCS) {
    const key = `${doc.repo}:${doc.path}`;
    assert.ok(DOC_META[key], `Missing explicit DOC_META entry for ${key}`);
    assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(doc.date), `Invalid ISO date for ${key}: ${doc.date}`);
    assert.ok(DOC_TYPES[doc.doc_type], `Unknown doc_type for ${key}: ${doc.doc_type}`);
    assert.ok(doc.summary && doc.summary.length >= 40, `Missing/short plain-English summary for ${key}`);
    assert.ok(!doc.summary.includes('`'), `Summary for ${key} must not include raw backticks`);
    assert.ok(doc.signal && doc.signal.length >= 3, `Missing legible signal badge for ${key}`);
    assert.ok(doc.words > 0 && doc.read_min >= 1, `Missing word count/read estimate for ${key}`);
    typeCounts.set(doc.doc_type, (typeCounts.get(doc.doc_type) || 0) + 1);
  }
  for (const tid of DOC_TYPE_ORDER) {
    assert.ok((typeCounts.get(tid) || 0) >= 4, `Expected >= 4 docs in archetype "${tid}", got ${typeCounts.get(tid) || 0}`);
    assert.ok(!/^(?:CNL|DR)-\d/i.test(DOC_TYPES[tid].label), `Archetype label "${DOC_TYPES[tid].label}" must be human-legible`);
    assert.ok(DOC_TYPES[tid].descriptor.length >= 30, `Archetype "${tid}" must provide a helpful descriptor`);
  }
});

test('Docs Archive: recency sorting, date formatting, buckets & multi-field search', () => {
  const newest = sortDocs(ALL_DOCS, 'newest');
  for (let i = 1; i < newest.length; i++) {
    assert.ok(newest[i - 1].date >= newest[i].date, `newest sort violated at #${i}: ${newest[i - 1].date} < ${newest[i].date}`);
  }

  const oldest = sortDocs(ALL_DOCS, 'oldest');
  for (let i = 1; i < oldest.length; i++) {
    assert.ok(oldest[i - 1].date <= oldest[i].date, `oldest sort violated at #${i}: ${oldest[i - 1].date} > ${oldest[i].date}`);
  }
  assert.equal(oldest[0].date, EARLIEST_DOC_DATE);
  assert.equal(newest[0].date, LATEST_DOC_DATE);

  const byDepth = sortDocs(ALL_DOCS, 'depth');
  for (let i = 1; i < byDepth.length; i++) {
    assert.ok(byDepth[i - 1].words >= byDepth[i].words, `depth sort violated at #${i}`);
  }

  const byType = sortDocs(ALL_DOCS, 'type');
  for (let i = 1; i < byType.length; i++) {
    assert.ok(DOC_TYPES[byType[i - 1].doc_type].order <= DOC_TYPES[byType[i].doc_type].order, `type sort violated at #${i}`);
  }

  assert.equal(formatDocDate('2026-12-20'), 'Dec 20, 2026');
  assert.equal(formatDocDate('2026-11-29'), 'Nov 29, 2026');
  assert.equal(formatRelativeRecency('2026-12-20', '2026-12-20'), 'Latest');
  assert.equal(formatRelativeRecency('2026-12-19', '2026-12-20'), '1d ago');
  assert.equal(formatRelativeRecency('2026-12-15', '2026-12-20'), '5d ago');
  assert.equal(getRecencyBucket('2026-12-20', '2026-12-20', false).key, 'latest');
  assert.equal(getRecencyBucket('2026-12-19', '2026-12-20', true).key, 'living');
  assert.equal(getRecencyBucket('2026-11-29', '2026-12-20', false).key, 'earlier');

  // Search across archetypes, summaries, dates & ref IDs
  const councils = searchDocsCatalog({ docType: 'council', sort: 'newest', limit: 50 });
  assert.ok(councils.length >= 21 && councils.every((d) => d.doc_type === 'council'));
  assert.ok(councils[0].date >= councils[councils.length - 1].date);

  const launches = searchDocsCatalog({ docType: 'launch', sort: 'newest' });
  assert.ok(launches.length >= 6 && launches.every((d) => d.doc_type === 'launch'));

  const bySummary = searchDocsCatalog({ q: 'strangler-fig' });
  assert.ok(bySummary.some((d) => d.ref_id === 'CNL-20261220-3702'), 'Search must match document summaries');

  const byDate = searchDocsCatalog({ q: '2026-11-29' });
  assert.ok(byDate.some((d) => d.path.includes('2026-11-29')), 'Search must match ISO dates');

  // System repo filter also surfaces consolidated docs/metal/ receipts & specs
  const sysDocs = searchDocsCatalog({ repo: 'system', limit: 100 });
  assert.ok(sysDocs.some((d) => d.path.startsWith('docs/metal/')), 'repo=system filter must include consolidated docs/metal/ specs & receipts');
  assert.ok(ALL_DOCS.every((d) => ['physproof', 'system', 'live', 'forge'].includes(d.repo)), 'ALL_DOCS must only use canonical 4-repo IDs (no phantom metal repo)');
});

test('Docs Archive: 100% bidirectional on-disk existence, GitHub icon click safety & viewer navigation guards', async () => {
  const repoDirs = {
    physproof: path.resolve(ROOT, '..', 'PhysProof'),
    system: path.resolve(ROOT, '..', 'physproof-system'),
    live: ROOT,
    forge: path.resolve(ROOT, '..', 'physproof-forge'),
  };
  const checkedRepos = Object.entries(repoDirs).filter(([, dir]) => fs.existsSync(dir));
  assert.ok(checkedRepos.length >= 1, 'Expected at least physproof-live repo on disk');
  for (const doc of ALL_DOCS) {
    const dir = repoDirs[doc.repo];
    if (!dir || !fs.existsSync(dir)) continue;
    const full = path.join(dir, doc.path);
    assert.ok(fs.existsSync(full) && fs.statSync(full).isFile(), `Indexed doc missing on disk: ${doc.repo}:${doc.path}`);
  }

  // Verify app.js only intercepts [data-doc-repo][data-doc-path] so docs_catalog.js GitHub ↗ icon is never swallowed
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const docsCatSrc = fs.readFileSync(path.join(ROOT, 'public', 'docs_catalog.js'), 'utf8');
  const lvSrc = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');
  assert.ok(appSrc.includes("closest?.('[data-doc-repo][data-doc-path]')"), 'app.js must require both data-doc-repo and data-doc-path');
  assert.ok(docsCatSrc.includes("closest?.('[data-open-github=\"1\"]')) {\n      ev.stopPropagation();"), 'docs_catalog.js must stopPropagation on GitHub external icon clicks');
  assert.ok(lvSrc.includes("REPO_BY_OWNER_SLUG.set('metal', 'system')"), 'lean_viewer.js must map legacy metal alias to system');
  assert.ok(lvSrc.includes("clean.replace(/-+/g, '-')"), 'lean_viewer.js jumpToSlug must accept GitHub double-hyphen anchors');

  // Verify source_registry backward-compatible fallback for legacy metal doc & crate paths
  const { buildSourcePathCandidates, resolveSourceRepo } = await import('../src/source_registry.ts');
  const sysSpec = resolveSourceRepo('metal');
  assert.equal(sysSpec?.id, 'system');
  assert.ok(
    buildSourcePathCandidates(sysSpec, 'docs/BARE_METAL_FLIGHT_AND_QTEST_BBC_RECEIPT.md').includes('docs/metal/BARE_METAL_FLIGHT_AND_QTEST_BBC_RECEIPT.md'),
    'source_registry must fall back legacy metal receipt paths to docs/metal/'
  );
  assert.ok(
    buildSourcePathCandidates(sysSpec, 'crates/stage0-lrat-check/src/lib.rs').includes('metal/tcb/stage0-lrat-check/src/lib.rs'),
    'source_registry must fall back legacy crates/ paths to metal/tcb/'
  );

  // Verify md_viewer.js does not turn arbitrary bare filenames or R2 keys into dead 404 buttons, and splits Lean decls
  const { classifyBacktickIdentifier } = await import('../public/md_viewer.js');
  assert.equal(classifyBacktickIdentifier('STATUS.md'), null, 'Unindexed bare .md filenames must not link');
  assert.equal(classifyBacktickIdentifier('Stage0LratValidation.lean'), null, 'Bare non-root .lean filenames must not link');
  assert.equal(classifyBacktickIdentifier('head/metal-status.json'), null, 'R2 object keys must not link');
  assert.equal(classifyBacktickIdentifier('lakefile.toml', 'physproof')?.href, 'lakefile.toml', 'PhysProof root lakefile.toml must link');
  assert.equal(classifyBacktickIdentifier('lakefile.toml', 'system'), null, 'Multi-package physproof-system has no root lakefile.toml and must not link');
  assert.equal(classifyBacktickIdentifier('lakefile.toml', 'live'), null, 'physproof-live has no lakefile.toml and must not link');
  const journalSrc = fs.readFileSync(path.join(ROOT, 'public', 'journal.js'), 'utf8');
  assert.ok(journalSrc.includes("if (ev.target?.closest?.('[data-doc-repo]')) return;"), 'journal.js must not re-render cards when clicking article doc buttons');
  assert.equal(
    classifyBacktickIdentifier('PhysProofISA.ItsCrypto.wcMac61')?.href,
    'ppl-src::PhysProofISA.ItsCrypto#decl=wcMac61',
    'Dotted Lean declarations must route to parent module + #decl anchor'
  );
});

test('Docs Archive Frame: strict CSP, +0 B cold boot, 0 Hz CSS, SVG iconography & tips.wasm parity', async () => {
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const docsCatSrc = fs.readFileSync(path.join(ROOT, 'public', 'docs_catalog.js'), 'utf8');
  const docsDataSrc = fs.readFileSync(path.join(ROOT, 'public', 'docs_data.js'), 'utf8');
  const lvCss = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.css'), 'utf8');
  const lvJs = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');

  // Strict CSP & cold-boot isolation
  assert.ok(!htmlSrc.includes('docs_catalog.js') && !htmlSrc.includes('docs_data.js'), 'Docs modules must remain strictly lazy (+0 B cold boot)');
  assert.ok(!/\.style\.|innerHTML\s*=/.test(docsCatSrc), 'docs_catalog.js must have 0 .style. and 0 innerHTML');
  assert.ok(!/\.style\.|innerHTML\s*=/.test(docsDataSrc), 'docs_data.js must have 0 .style. and 0 innerHTML');
  assert.ok(!/@keyframes/i.test(lvCss), 'lean_viewer.css must preserve 0 Hz Sanctuary (0 @keyframes)');

  // Right-aligned wide sidebar + push-left Live Feed CSS & SVG iconography presence (zero blocking modal backdrop)
  assert.ok(!lvCss.includes('.docs-backdrop'), 'lean_viewer.css must not render a blocking modal backdrop over Live Feed');
  assert.ok(!docsCatSrc.includes('docs-frame-backdrop'), 'docs_catalog.js must not mount a blocking modal backdrop');
  for (const cls of [
    '--docs-w:',
    '--docs-live-w:',
    '.docs-pop',
    'body.has-docs-live .docs-pop:not(.is-expanded)',
    'body.has-docs-live #live-pane:not([hidden])',
    '@container (max-width: 680px)',
    '.docs-frame-grid',
    '.docs-rail',
    '.docs-card-summary',
    '.docs-date-col',
    '.docs-pop-badge.is-council',
    '.docs-pop-badge.is-research',
    '.docs-pop-badge.is-blueprint',
    '.docs-pop-badge.is-receipt',
    '.docs-pop-badge.is-launch',
    '.docs-pop-badge.is-audit',
    '.docs-pop-badge.is-trust',
    '.docs-pop-badge.is-archive',
  ]) {
    assert.ok(lvCss.includes(cls), `lean_viewer.css missing ${cls}`);
  }
  assert.ok(docsCatSrc.includes("createElementNS(SVG_NS, 'svg')"), 'docs_catalog.js must build crisp SVG symbology via createElementNS');
  assert.ok(docsCatSrc.includes('syncDocsDock') && docsCatSrc.includes('has-docs-live'), 'docs_catalog.js must sync right sidebar + push-left Live Feed state');
  assert.ok(docsCatSrc.includes('ppl:docs-open') && docsCatSrc.includes('ppl:viewer-open'), 'docs_catalog.js must coordinate clean handoff with Sanctuary viewer');
  assert.ok(lvJs.includes('reopenDocsFrame') && lvJs.includes('ppl:viewer-open') && lvJs.includes('ppl:docs-open'), 'lean_viewer.js must expose DOCS return button and clean sidebar handoff');

  // Verify every docs.* and lv.docs_archive key resolves in public/tips.wasm with dual-layer \x1e format
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const te = instance.exports;
  const tMem = new Uint8Array(te.memory.buffer);
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  const resolveKey = (k) => {
    const n = enc.encodeInto(k, tIn).written;
    if (!te.resolve(3, n, 0)) return null;
    return dec.decode(tMem.subarray(te.res_body_ptr(), te.res_body_ptr() + te.res_body_len()));
  };

  for (const k of [
    'lv.docs_archive',
    'docs.frame_hdr',
    'docs.glossary_btn',
    'docs.expand',
    'docs.close',
    'docs.scope_tab',
    'docs.rail_types',
    'docs.rail_repos',
    'docs.type_all',
    'docs.type_council',
    'docs.type_research',
    'docs.type_blueprint',
    'docs.type_receipt',
    'docs.type_launch',
    'docs.type_audit',
    'docs.type_trust',
    'docs.type_archive',
    'docs.repo_filter',
    'docs.search',
    'docs.sort',
    'docs.density',
    'docs.reset',
    'docs.open_github',
  ]) {
    const body = resolveKey(k);
    assert.ok(body && body.includes('\x1e'), `tips.wasm missing dual-layer tooltip for ${k}`);
  }

  // Ensure all 11 PANEL_DOCS views still exist alongside ALL ARCHIVE
  for (const p of ['index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'engine', 'verify', 'live', 'telemetry']) {
    assert.ok(PANEL_DOCS[p] && PANEL_DOCS[p].groups.length >= 1, `PANEL_DOCS.${p} missing`);
  }
});
