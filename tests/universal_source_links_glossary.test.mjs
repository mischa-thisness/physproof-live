import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { siblingFiles } from './helpers/siblings.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Universal 16-repo Lean/Mathlib/leanprover-community/system module, facet & URL resolution', async () => {
  const {
    REPO_META,
    stripLakeFacet,
    parseGitHubSourceUrl,
    repoAndRelPathForModule,
    normalizeLeanModuleName,
  } = await import('../public/lean_viewer.js');

  assert.equal(Object.keys(REPO_META).length, 17, 'REPO_META must include all 17 allowlisted repos');

  // Lake build facets stripped cleanly
  assert.deepEqual(stripLakeFacet('Cache.Main:c.o'), { base: 'Cache.Main', facet: 'c.o' });
  assert.deepEqual(stripLakeFacet('cache:exe'), { base: 'cache', facet: 'exe' });
  assert.deepEqual(stripLakeFacet('Batteries.Tactic.OpenPrivate:c.o'), {
    base: 'Batteries.Tactic.OpenPrivate',
    facet: 'c.o',
  });

  // Cache.Main, Cache.Requests, :c.o, cache:exe -> leanprover-community/mathlib4
  for (const [input, expRepo, expPath] of [
    ['Cache.Main', 'mathlib4', 'Cache/Main.lean'],
    ['Cache.Requests', 'mathlib4', 'Cache/Requests.lean'],
    ['Cache.Main:c.o', 'mathlib4', 'Cache/Main.lean'],
    ['Cache.Requests:c.o', 'mathlib4', 'Cache/Requests.lean'],
    ['cache:exe', 'mathlib4', 'Cache/Main.lean'],
    ['Mathlib.Tactic.Linarith', 'mathlib4', 'Mathlib/Tactic/Linarith.lean'],
    ['Batteries.Tactic.OpenPrivate', 'batteries', 'Batteries/Tactic/OpenPrivate.lean'],
    ['Batteries.Tactic.OpenPrivate:c.o', 'batteries', 'Batteries/Tactic/OpenPrivate.lean'],
    ['Aesop', 'aesop', 'Aesop.lean'],
    ['Qq', 'quote4', 'Qq.lean'],
    ['ProofWidgets', 'proofwidgets4', 'ProofWidgets.lean'],
    ['ImportGraph', 'import-graph', 'ImportGraph.lean'],
    ['ImportGraph.Imports', 'import-graph', 'ImportGraph/Imports.lean'],
    ['executables.Graph', 'import-graph', 'executables/Graph.lean'],
    ['LeanSearchClient', 'leansearchclient', 'LeanSearchClient.lean'],
    ['Plausible', 'plausible', 'Plausible.lean'],
    ['Cli', 'lean4-cli', 'Cli.lean'],
    ['Init.Prelude', 'lean4', 'src/Init/Prelude.lean'],
    ['Std.Data.HashMap', 'lean4', 'src/Std/Data/HashMap.lean'],
    ['Lean.Expr', 'lean4', 'src/Lean/Expr.lean'],
    ['Lake.Build.Facets', 'lean4', 'src/lake/Lake/Build/Facets.lean'],
    ['TauCeti', 'tauceti', 'TauCeti.lean'],
    ['TauCeti.Core', 'tauceti', 'TauCeti/Core.lean'],
    ['OAI.NumberTheory.PiExponent.Main', 'physproof', 'vendor/openai-pi-exponent/OAI/NumberTheory/PiExponent/Main.lean'],
    ['OAI.MeasureTheory.SelfSimilar.SuffixLaw', 'physproof', 'vendor/openai-math/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean'],
    ['OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean', 'physproof', 'vendor/openai-math/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean'],
    ['OAI/NumberTheory/PiExponent/Main.lean', 'physproof', 'vendor/openai-pi-exponent/OAI/NumberTheory/PiExponent/Main.lean'],
    ['EllipticPdes.Basic', 'physproof', 'vendor/elliptic-pde/EllipticPdes/Basic.lean'],
    ['OSReconstruction.PhysProofBridge.Generators', 'physproof', 'vendor/os-reconstruction/OSReconstruction/PhysProofBridge/Generators.lean'],
    ['HeatKernel/Axioms.lean', 'physproof', 'vendor/gaussian-field/HeatKernel/Axioms.lean'],
    ['PhysProofOS.Firmware', 'system', 'os-aeneas/PhysProofOS/Firmware.lean'],
    ['PhysProofOS.FirmwareRefinement', 'system', 'os-aeneas/PhysProofOS/FirmwareRefinement.lean'],
    ['PhysProofSoC.Mutants', 'system', 'silicon/PhysProofSoC/Mutants/Mutant01_DropPmpLockLatch.lean'],
    ['rtl/physproof_soc.v', 'system', 'silicon/rtl/physproof_soc.v'],
    ['crates/soc-wasm', 'system', 'silicon/crates/soc-wasm/src/lib.rs'],
  ]) {
    const r = repoAndRelPathForModule(input);
    assert.equal(r.repo, expRepo, `${input} repo mismatch`);
    assert.equal(r.relPath, expPath, `${input} path mismatch`);
  }

  // Leaf filename resolution against corpus rows
  const fakeRows = [{ path: 'PhysProof.Foundations.Metatheory.LiveAxiomInventory' }];
  const leafRes = repoAndRelPathForModule('LiveAxiomInventory.lean', {}, fakeRows);
  assert.equal(leafRes.repo, 'physproof');
  assert.equal(leafRes.relPath, 'PhysProof/Foundations/Metatheory/LiveAxiomInventory.lean');

  // Allowlisted bare & blob GitHub URL parsing (leanprover-community/*, leanprover/*, TauCeti, etc.)
  const igUrl = parseGitHubSourceUrl('https://github.com/leanprover-community/import-graph');
  assert.equal(igUrl?.repo, 'import-graph');
  assert.equal(igUrl?.relPath, 'ImportGraph.lean');
  assert.equal(igUrl?.sha, REPO_META['import-graph'].pinnedRef);

  const qqUrl = parseGitHubSourceUrl('https://github.com/leanprover-community/quote4');
  assert.equal(qqUrl?.repo, 'quote4');
  assert.equal(qqUrl?.relPath, 'Qq.lean');

  const blobUrl = parseGitHubSourceUrl('https://github.com/leanprover-community/mathlib4/blob/v4.37.0/Cache/Main.lean#L42');
  assert.equal(blobUrl?.repo, 'mathlib4');
  assert.equal(blobUrl?.relPath, 'Cache/Main.lean');
  assert.equal(blobUrl?.sha, 'v4.37.0');
  assert.equal(blobUrl?.line, 42);

  // Disallowed external or retired GitHub repo must return null (strict allowlist)
  assert.equal(parseGitHubSourceUrl('https://github.com/evil-org/random-repo/blob/main/foo.lean'), null);
  assert.equal(parseGitHubSourceUrl('https://github.com/mischa-thisness/lean-quantum-info/blob/main/TRUST.md'), null);

  assert.equal(normalizeLeanModuleName('Cache.Main:c.o'), 'Cache.Main');
  assert.equal(
    normalizeLeanModuleName('vendor/openai-pi-exponent/OAI/NumberTheory/PiExponent/Main.lean'),
    'OAI.NumberTheory.PiExponent.Main'
  );
  assert.equal(
    normalizeLeanModuleName('vendor/openai-math/OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean'),
    'OAI.MeasureTheory.SelfSimilar.SuffixLaw'
  );
  // Real lockfile verification (never false-green string-only assertions)
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'external_source_targets_lock.json'), 'utf8'));
  assert.ok(lock.targets['lean4:src/lake/Lake/Build/Facets.lean'], 'Lockfile must verify lean4:src/lake/Lake/Build/Facets.lean');
  assert.ok(!lock.targets['lean4:src/lake/Lake/Build/Facet.lean'], 'Deleted Lake.Build.Facet must not appear in lockfile');
});

test('Every file that the viewer names itself exists in its repository', async () => {
  const { repoAndRelPathForModule } = await import('../public/lean_viewer.js');
  const target = (name) => { const { repo, relPath } = repoAndRelPathForModule(name); return `${repo}:${relPath}`; };
  assert.equal(target('VerifiedMetal.Trace2FSM'), 'system:metal/synth/vm-trace-learn/src/lstar.rs');
  assert.equal(target('VerifiedMetal.MetalSmt'), 'system:metal/synth/metal-smt/src/lib.rs');

  // GitHub's runs have no neighbouring repositories, so only a local run looks for the files.
  const viewer = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');
  const folders = { physproof: 'PhysProof', system: 'physproof-system', forge: 'physproof-forge' };
  const missing = [], named = [];
  for (const [repo, folder] of Object.entries(folders)) {
    const files = siblingFiles(path.resolve(ROOT, '..', folder));
    for (const [, file] of viewer.matchAll(new RegExp(`mk\\('${repo}', '([^']+)'`, 'g'))) {
      named.push(file);
      if (files && !files.has(file)) missing.push(`${repo}:${file} (looked in ${files.version})`);
    }
  }
  assert.ok(named.length >= 15, `the viewer no longer names its files like this: found ${named.length}`);
  assert.deepEqual(missing, []);
});

test('Live Feed: every production entry resolves a source link, Lake facets parse, and THINK links source/docs/glossary', async () => {
  const {
    parseProofReceipt,
    resolveLiveEventSourceTarget,
    parseLiveRichTokens,
  } = await import('../public/live_ui.js');

  // 1. Lake facet build lines (SUB_BUILT = 4)
  const rMainCo = parseProofReceipt('✔ [61/62] Built Cache.Main:c.o (1.7s)', 4);
  assert.equal(rMainCo?.kind, 'built_mod');
  assert.equal(rMainCo?.mod, 'Cache.Main');
  assert.equal(rMainCo?.facet, 'c.o');

  const rReqCo = parseProofReceipt('✔ [60/62] Built Cache.Requests:c.o (5.1s)', 4);
  assert.equal(rReqCo?.mod, 'Cache.Requests');
  assert.equal(rReqCo?.facet, 'c.o');

  const rExe = parseProofReceipt('✔ [62/62] Built cache:exe (873ms)', 4);
  assert.equal(rExe?.mod, 'Cache.Main');
  assert.equal(rExe?.facet, 'exe');

  const rBat = parseProofReceipt('✔ [24/62] Built Batteries.Tactic.OpenPrivate:c.o (1.8s)', 4);
  assert.equal(rBat?.mod, 'Batteries.Tactic.OpenPrivate');
  assert.equal(rBat?.facet, 'c.o');

  // 2. Every production event class resolves a non-empty source target
  const sampleEvents = [
    { kind: 'lean', module: 'PhysProof.git', text: "info: importGraph: fetching revision 'f0ec96a5dd1e6b3bc30b24b8d4a8654f44400fb4' from https://github.com/leanprover-community/import-graph" },
    { kind: 'lean', module: 'PhysProof.git', text: 'info: Qq: materializing new dependency' },
    { kind: 'lean', module: 'PhysProof.git', text: 'Downloaded: 3150 file(s) [attempted 3150/9117 = 34%, 2339 KB/s]' },
    { kind: 'lean', module: 'PhysProof.git', text: 'info: TauCeti: downloading build outputs for revision 5eceea9073037a033fd61c84f586d182422eb7f2' },
    { kind: 'tool', module: '', text: 'invoked: read_file, edit_file, run_command' },
    { kind: 'status', module: 'PhysProofSoC.RefinementProof', text: '[1/5 LEAN] Building PhysProofSoC v0.2 kernel proofs' },
    { kind: 'tool', module: 'rtl/physproof_soc.v', text: '[5/5 EDA] Running Verilator / Icarus TB / Yosys ECP5 + equiv...' },
    { kind: 'thinking', module: '', text: 'Inspecting `OAI.NumberTheory.PiExponent.Main.main` and `LiveAxiomInventory.lean` for zero custom axioms and native_decide.' },
  ];
  for (const ev of sampleEvents) {
    const t = resolveLiveEventSourceTarget(ev, 'main', 'PhysProof.Validation.Omnibus');
    assert.ok(t && t.target, `Event must always resolve a clickable source target: ${ev.text}`);
  }
  assert.equal(
    resolveLiveEventSourceTarget(sampleEvents[0], 'main').url,
    'https://github.com/leanprover-community/import-graph'
  );
  assert.equal(resolveLiveEventSourceTarget(sampleEvents[1], 'main').repo, 'quote4');
  assert.equal(resolveLiveEventSourceTarget(sampleEvents[2], 'main').target, 'Cache.Main');
  assert.equal(resolveLiveEventSourceTarget(sampleEvents[3], 'main').repo, 'tauceti');
  assert.equal(resolveLiveEventSourceTarget(sampleEvents[4], 'main', 'PhysProof.Validation.Omnibus').target, 'PhysProof.Validation.Omnibus');

  // 3. Rich inline token parsing in THINK traces: Lean source, docs, GitHub URLs, and glossary terms
  const helpers = {
    resolveLeafFile: (f) => (f === 'LiveAxiomInventory.lean' ? 'PhysProof.Foundations.Metatheory.LiveAxiomInventory' : f),
    resolveDirModule: (p) => (p === 'PhysProof.QuantumInfo' ? 'PhysProof.QuantumInfo.DiamondSDP' : p),
    resolvePpTag: (id) => (id === 'PP-0027' ? 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge' : ''),
  };
  const thinkText =
    'Inspecting `OAI.NumberTheory.PiExponent.Main.main`, `LiveAxiomInventory.lean`, `PhysProof/QuantumInfo/`, TRUST.md, CNL-20261214-7FEF, PP-0027, and https://github.com/leanprover-community/import-graph for native_decide, Sv39, and blast radius.';
  const toks = parseLiveRichTokens(thinkText, helpers, { maxGlossary: 6 });

  const srcs = toks.filter((t) => t.kind === 'src');
  const docs = toks.filter((t) => t.kind === 'doc');
  const urls = toks.filter((t) => t.kind === 'url');
  const terms = toks.filter((t) => t.kind === 'term');

  assert.ok(srcs.some((s) => s.target === 'OAI.NumberTheory.PiExponent.Main' && s.decl === 'main'), 'must link OAI.NumberTheory.PiExponent.Main.main with decl');
  assert.ok(srcs.some((s) => s.target === 'PhysProof.Foundations.Metatheory.LiveAxiomInventory'), 'must resolve leaf .lean file');
  assert.ok(srcs.some((s) => s.target === 'PhysProof.QuantumInfo.DiamondSDP'), 'must resolve directory path');
  assert.ok(srcs.some((s) => s.target === 'PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge'), 'must resolve PP-0027');
  assert.ok(docs.some((d) => d.relPath === 'TRUST.md'), 'must link TRUST.md');
  assert.ok(docs.some((d) => d.value === 'CNL-20261214-7FEF'), 'must link CNL-20261214-7FEF');
  assert.ok(urls.some((u) => u.allowlisted && u.value.includes('leanprover-community/import-graph')), 'must link allowlisted GitHub URL');
  assert.ok(terms.some((t) => t.entry.id === 'native-decide'), 'must link glossary term native_decide');
  assert.ok(terms.some((t) => t.entry.id === 'sv39'), 'must link glossary term Sv39');
  assert.ok(terms.some((t) => t.entry.id === 'blast-radius'), 'must link glossary term blast radius');
});

test('Full Interactive Glossary, footer link near Docs, tips.wasm parity, #graph links & strict byte/CSP caps', async () => {
  const {
    GLOSSARY_CATEGORIES,
    GLOSSARY_ENTRIES,
    getGlossaryEntry,
    searchGlossary,
    matchGlossaryTermsInText,
  } = await import('../public/glossary_ui.js');

  assert.equal(GLOSSARY_CATEGORIES.length, 11, 'ALL + 10 domain categories');
  assert.ok(GLOSSARY_ENTRIES.length >= 80, `Expected >=80 glossary terms, found ${GLOSSARY_ENTRIES.length}`);

  const ids = new Set();
  for (const e of GLOSSARY_ENTRIES) {
    assert.ok(e.id && !ids.has(e.id), `Duplicate or empty glossary id: ${e.id}`);
    ids.add(e.id);
    assert.ok(e.term.length >= 2 && e.tech.length >= 40 && e.intuition.length >= 30, `Entry ${e.id} must have rich tech + intuition`);
  }
  assert.equal(getGlossaryEntry('import-graph')?.id, 'import-graph');
  assert.equal(getGlossaryEntry('Cache.Main')?.id, 'olean-cache');
  assert.ok(searchGlossary('Sv39', 'os').some((e) => e.id === 'sv39'));
  assert.ok(matchGlossaryTermsInText('Checked bv_decide with SKY130A and nanoda_lib').length >= 3);

  // Strict CSP, footer Glossary placement near Docs, lazy +0 B cold boot, and hard byte caps
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const appCss = fs.readFileSync(path.join(ROOT, 'public', 'app.css'), 'utf8');
  const glossarySrc = fs.readFileSync(path.join(ROOT, 'public', 'glossary_ui.js'), 'utf8');
  const graphSrc = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  const workerRegSrc = fs.readFileSync(path.join(ROOT, 'src', 'source_registry.ts'), 'utf8');

  const docsIdx = htmlSrc.indexOf('id="footer-docs-btn"');
  const glossIdx = htmlSrc.indexOf('id="glossary-link"');
  assert.ok(docsIdx > 0 && glossIdx > docsIdx && glossIdx - docsIdx < 360, 'Footer Glossary link must sit directly next to unified Docs ▾ button');
  assert.ok(!htmlSrc.includes('glossary_ui.js'), 'index.html must never statically preload glossary_ui.js (+0 B cold boot)');
  assert.ok(!/\.style\.|innerHTML\s*=/.test(glossarySrc), 'public/glossary_ui.js must keep strict CSP (0 .style., 0 innerHTML)');
  assert.ok(appJs.length <= 132_000, `public/app.js ${appJs.length} B exceeds 132,000 B hard cap`);
  assert.ok(appCss.length <= 160_000, `public/app.css ${appCss.length} B exceeds 160,000 B hard cap`);
  assert.ok(graphSrc.includes('g-why-src') && graphSrc.includes('g-why-more-btn') && graphSrc.includes('ImportGraph'), '#graph must include direct source buttons, expandable +N more, and ImportGraph links');
  assert.ok(workerRegSrc.includes('leanprover-community') && workerRegSrc.includes('import-graph') && workerRegSrc.includes('mathlib4'));

  // Verify tips.wasm includes glossary-link and stays <= 640,000 B lazy (+0 B cold boot)
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  assert.ok(tipsBytes.length <= 640_000, `public/tips.wasm ${tipsBytes.length} B exceeds 640,000 B lazy cap (+0 B cold boot)`);
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const e = instance.exports;
  const inBuf = new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap());
  const { written } = new TextEncoder().encodeInto('glossary-link', inBuf);
  assert.equal(e.resolve(1, written, 0), 1, 'tips.wasm must resolve #glossary-link footer tooltip');
});
