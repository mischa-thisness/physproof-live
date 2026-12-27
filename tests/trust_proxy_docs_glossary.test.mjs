import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { performance } from 'node:perf_hooks';
import {
  ALLOWLISTED_REPO_IDS,
  SENSITIVE_SRC_DENY_RE,
  buildSourceJsonResponse,
  buildSourceRefCandidates,
  fetchAllowlistedSource,
  isAllowedSourceSha,
  isValidSourcePath,
  resolveSourceRepo,
} from '../src/source_registry.ts';
import {
  ALL_DOCS,
  PANEL_DOCS,
  REPO_SLUG,
  TRUST_CONTRACTS,
  lookupDocByToken,
  searchDocsCatalog,
} from '../public/docs_data.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Wave 2: ?src= SENSITIVE_SRC_DENY_RE, first-party .ts/.mjs scoping, 40-hex SHA cap & application/json+nosniff lock', async () => {
  const liveSpec = resolveSourceRepo('live');
  const ppSpec = resolveSourceRepo('physproof');
  const mathlibSpec = resolveSourceRepo('mathlib4');
  assert.ok(liveSpec && ppSpec && mathlibSpec);

  // Retired lean-quantum-info is fully decoupled from the allowlist (fail-closed)
  assert.equal(resolveSourceRepo('quantuminfo'), null);
  assert.equal(resolveSourceRepo('lean-quantum-info'), null);
  const retiredQi = await fetchAllowlistedSource({ rawPath: 'TRUST.md', repoParam: 'quantuminfo', userAgent: 'test' });
  assert.equal(retiredQi.ok, false);
  assert.equal(retiredQi.status, 400);

  // 1. SENSITIVE_SRC_DENY_RE unconditionally rejects dot-paths, build/Worker configs & secret/key filenames across ALL repos
  const deniedPaths = [
    '.agents/cortex.json',
    '.github/workflows/ci.yml',
    '.env',
    '.env.local',
    '.dev.vars',
    '.npmrc',
    '.git/config',
    'sub/.hidden.json',
    'wrangler.toml',
    'wrangler.json',
    'wrangler.jsonc',
    'worker-configuration.d.ts',
    'package.json',
    'package-lock.json',
    'tsconfig.json',
    'tsconfig.worker.json',
    'credits.json',
    'config/my_secret.json',
    'api_token.txt',
    'credentials.yaml',
    'private_key.txt',
    'id_rsa',
    'id_ed25519',
    'tls.pem',
    'server.key',
    'cert.p12',
    'cert.pfx',
  ];
  for (const p of deniedPaths) {
    assert.ok(SENSITIVE_SRC_DENY_RE.test(p), `SENSITIVE_SRC_DENY_RE must match ${p}`);
    assert.equal(isValidSourcePath(p, liveSpec), false, `live must reject ${p}`);
    assert.equal(isValidSourcePath(p, ppSpec), false, `physproof must reject ${p}`);
    assert.equal(isValidSourcePath(p, mathlibSpec), false, `mathlib4 must reject ${p}`);
  }

  // 2. First-party repos permit .ts/.mjs/.js/.css/.wgsl; third-party repos reject them
  for (const fp of ['src/worker.ts', 'src/live_trace_room.ts', 'src/agent_interop.ts', 'scripts/engine_attest.mjs', 'public/lean_viewer.css', 'public/graph.wgsl']) {
    assert.equal(isValidSourcePath(fp, liveSpec), true, `first-party live must permit ${fp}`);
    assert.equal(isValidSourcePath(fp, mathlibSpec), false, `third-party mathlib4 must reject ${fp}`);
  }

  // 3. Non-pinned shaParam must be exact lowercase 40-hex commit SHA and cap upstream probes <= 2
  assert.equal(isAllowedSourceSha(liveSpec, ''), true);
  assert.equal(isAllowedSourceSha(liveSpec, 'main'), true);
  assert.equal(isAllowedSourceSha(liveSpec, '98e165e0348c67854470d2e568d4b39310da3a5f'), true);
  assert.equal(isAllowedSourceSha(liveSpec, '98e165e'), false, '7-hex short SHA must be rejected');
  assert.equal(isAllowedSourceSha(liveSpec, '98E165E0348C67854470D2E568D4B39310DA3A5F'), false, 'uppercase 40-hex SHA must be rejected');
  assert.equal(isAllowedSourceSha(liveSpec, 'feature-branch'), false, 'arbitrary non-pinned branch must be rejected');
  const refs = buildSourceRefCandidates(ppSpec, '255e15edf7ead63e5606e5cb751b103e1b2396d8');
  assert.ok(refs.length <= 2, `Non-pinned 40-hex SHA probes must be capped <= 2, got ${refs.length}`);

  // 4. Negative controls on fetchAllowlistedSource + buildSourceJsonResponse + worker.ts handleSourceQuery
  const denyOut1 = await fetchAllowlistedSource({ rawPath: '.agents/cortex.json', repoParam: 'live', userAgent: 'test' });
  assert.equal(denyOut1.ok, false);
  assert.equal(denyOut1.status, 400);
  const denyOut2 = await fetchAllowlistedSource({ rawPath: 'wrangler.jsonc', repoParam: 'live', userAgent: 'test' });
  assert.equal(denyOut2.ok, false);
  assert.equal(denyOut2.status, 400);
  const denyOut3 = await fetchAllowlistedSource({ rawPath: 'src/worker.ts', repoParam: 'live', shaParam: 'deadbee', userAgent: 'test' });
  assert.equal(denyOut3.ok, false);
  assert.equal(denyOut3.status, 400);
  assert.equal(denyOut3.error, 'invalid_sha');

  // Verify buildSourceJsonResponse CANNOT be coerced to text/javascript or text/html via extra headers
  for (const spoofCt of ['text/javascript', 'application/javascript', 'text/html', 'text/css']) {
    const res = buildSourceJsonResponse({ ok: true, content: 'export const x = 1;' }, 200, { 'Content-Type': spoofCt });
    assert.equal(res.headers.get('Content-Type'), 'application/json; charset=utf-8');
    assert.equal(res.headers.get('X-Content-Type-Options'), 'nosniff');
  }

  // Verify probe cap <= 2 on non-pinned 40-hex commit SHA override
  let probeCount = 0;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    probeCount += 1;
    return new Response('not found', { status: 404 });
  };
  try {
    const miss = await fetchAllowlistedSource({
      rawPath: 'PhysProof.lean',
      repoParam: 'physproof',
      shaParam: '0123456789abcdef0123456789abcdef01234567',
      userAgent: 'test',
    });
    assert.equal(miss.ok, false);
    assert.equal(miss.status, 404);
    assert.ok(probeCount <= 2, `Expected <= 2 upstream probes for non-pinned 40-hex SHA, got ${probeCount}`);
  } finally {
    globalThis.fetch = origFetch;
  }

  // Verify src/worker.ts handleSourceQuery wires buildSourceJsonResponse + isAllowedSourceSha + repo-scoped isValidSourcePath
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(workerSrc.includes('buildSourceJsonResponse('), 'worker.ts handleSourceQuery must use buildSourceJsonResponse');
  assert.ok(workerSrc.includes('isAllowedSourceSha(repoSpec, shaParam)'), 'worker.ts must enforce 40-hex SHA cap');
  assert.ok(workerSrc.includes('isValidSourcePath(rawPath, repoSpec)'), 'worker.ts must validate source path against repoSpec');
});

test('Wave 2: Unified 4-repo docs_data.js covers 100% docs/**/*.md, all 4 TRUST.md contracts & contextual DOC_LOOKUP', () => {
  assert.deepEqual(Object.keys(REPO_SLUG).sort(), ['forge', 'live', 'physproof', 'system']);
  assert.equal(TRUST_CONTRACTS.length, 4, 'All 4 active repos must expose TRUST.md contracts');
  assert.ok(ALL_DOCS.length >= 75, `Expected >=75 unique docs across 4 repos, got ${ALL_DOCS.length}`);

  // All 11 panels defined
  for (const p of ['index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'engine', 'verify', 'live', 'telemetry']) {
    assert.ok(PANEL_DOCS[p], `Missing PANEL_DOCS.${p}`);
  }

  // Contextual lookupDocByToken must NOT shadow TRUST.md or docs/README.md across repos
  assert.equal(lookupDocByToken('TRUST.md', 'physproof')?.repo, 'physproof');
  assert.equal(lookupDocByToken('TRUST.md', 'system')?.repo, 'system');
  assert.equal(lookupDocByToken('TRUST.md', 'live')?.repo, 'live');
  assert.equal(lookupDocByToken('TRUST.md', 'forge')?.repo, 'forge');
  assert.equal(lookupDocByToken('system:TRUST.md')?.repo, 'system');
  assert.equal(lookupDocByToken('CNL-20261215-64E6')?.repo, 'live');
  assert.equal(lookupDocByToken('DR-20261213-D264')?.repo, 'system');
  assert.equal(lookupDocByToken('DR-20261220-4B50')?.repo, 'physproof');
  assert.equal(lookupDocByToken('DR-20261220-6205')?.repo, 'physproof');
  assert.equal(lookupDocByToken('CNL-20261220-BEA0')?.repo, 'physproof');
  assert.equal(lookupDocByToken('CNL-20261208-2E61')?.repo, 'forge');

  // Verify 100% of on-disk docs/**/*.md across sibling repos (when checked out locally) are indexed
  const indexedSet = new Set(ALL_DOCS.map((d) => `${d.repo}:${d.path}`));
  const repoDirs = [
    ['physproof', path.resolve(ROOT, '..', 'PhysProof')],
    ['system', path.resolve(ROOT, '..', 'physproof-system')],
    ['live', ROOT],
    ['forge', path.resolve(ROOT, '..', 'physproof-forge')],
  ];
  for (const [rid, dir] of repoDirs) {
    if (!fs.existsSync(dir)) continue;
    assert.ok(fs.existsSync(path.join(dir, 'TRUST.md')), `Missing TRUST.md in ${rid}`);
    assert.ok(indexedSet.has(`${rid}:TRUST.md`), `docs_data.js missing ${rid}:TRUST.md`);
    const docsDir = path.join(dir, 'docs');
    if (!fs.existsSync(docsDir)) continue;
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const full = path.join(d, ent.name);
        // docs/shared/ holds parts that docs_gate.py copies into other documents.
        if (ent.isDirectory()) { if (ent.name !== 'shared') walk(full); }
        else if (ent.isFile() && ent.name.endsWith('.md')) {
          const rel = path.relative(dir, full).replace(/\\/g, '/');
          assert.ok(indexedSet.has(`${rid}:${rel}`), `Unindexed doc in docs_data.js: ${rid}:${rel}`);
        }
      }
    };
    walk(docsDir);
  }

  assert.ok(searchDocsCatalog({ repo: 'forge' }).length >= 12, 'Expected >=12 forge docs (11 docs/ + TRUST.md)');
  assert.ok(searchDocsCatalog({ q: 'CNL-20261215-64E6' }).length >= 1);
  assert.equal(ALLOWLISTED_REPO_IDS.length, 17);
});

test('Wave 3A: Single-source glossary_data.js, <=8KB Br-11 glossary_match.js, acyclic DAG, 6 trails & <0.75ms p95 search (<1ms on GitHub)', async () => {
  const {
    GLOSSARY_CATEGORIES,
    GLOSSARY_ENTRIES,
    GLOSSARY_TRAILS,
    formatGlossaryProse,
    glossaryMetrics,
    searchGlossary,
  } = await import('../public/glossary_data.js');
  const {
    GLOSSARY_MATCH_INDEX,
    lookupGlossaryTerm,
    matchGlossaryTermsInText,
  } = await import('../public/glossary_match.js');
  const { appendRichSpan } = await import('../public/rich_span.js');

  assert.equal(GLOSSARY_CATEGORIES.length, 11, 'ALL + 10 domain categories');
  assert.equal(GLOSSARY_ENTRIES.length, 222);
  assert.equal(GLOSSARY_MATCH_INDEX.length, 222);
  assert.equal(GLOSSARY_TRAILS.length, 6);
  for (const tr of GLOSSARY_TRAILS) {
    assert.ok(tr.stops.length >= 7 && tr.stops.length <= 8, `Trail ${tr.id} must have 7-8 stops`);
  }

  // Single-source generated public/glossary_match.js parity + TRUST.md pinned Brotli-11 cap check (+0 B cold boot)
  const { generateGlossaryMatchSource } = await import('../scripts/build_glossary_match.mjs');
  const matchRawStr = fs.readFileSync(path.join(ROOT, 'public', 'glossary_match.js'), 'utf8');
  assert.equal(matchRawStr, generateGlossaryMatchSource(), 'public/glossary_match.js drifted from scripts/build_glossary_match.mjs');
  const trustMd = fs.readFileSync(path.join(ROOT, 'TRUST.md'), 'utf8');
  const capMatch = trustMd.match(/\|\s*`glossary_match_br11_cap_bytes`\s*\|\s*`(\d+)`\s*\|/);
  assert.ok(capMatch, 'TRUST.md must pin glossary_match_br11_cap_bytes');
  const pinnedMatchCap = Number(capMatch[1]);
  const matchBr11 = zlib.brotliCompressSync(Buffer.from(matchRawStr, 'utf8'), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  assert.ok(matchBr11 <= pinnedMatchCap, `glossary_match.js Brotli-11 ${matchBr11} B exceeds TRUST.md cap ${pinnedMatchCap} B`);

  // Verify 0 .md in sources[], sources ∩ docs == empty, 222/222 parity, 0 dup aliases, symmetric acyclic DAG & valid metadata enums
  const VALID_LAYERS = new Set(['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L6.5', 'L7', 'Cross']);
  const VALID_RINGS = new Set(['cic0', 'std3', 'b3-crown', 'frontier', 'empirical-c', 'concept', 'banned']);
  const idSet = new Set(GLOSSARY_ENTRIES.map((e) => e.id));
  const byId = new Map(GLOSSARY_ENTRIES.map((e) => [e.id, e]));
  const seenAliases = new Map();
  for (const e of GLOSSARY_ENTRIES) {
    assert.ok(lookupGlossaryTerm(e.id), `glossary_match missing ${e.id}`);
    assert.ok(VALID_LAYERS.has(e.layer), `${e.id} invalid layer: ${e.layer}`);
    assert.ok(VALID_RINGS.has(e.trustRing), `${e.id} invalid trustRing: ${e.trustRing}`);
    assert.equal('glyphCat' in e, false, `${e.id} must not carry redundant glyphCat field`);
    for (const a of e.aliases || []) {
      const ak = String(a).trim().toLowerCase();
      assert.ok(!seenAliases.has(ak), `Duplicate alias ${JSON.stringify(a)} across ${seenAliases.get(ak)} and ${e.id}`);
      seenAliases.set(ak, e.id);
    }
    const sSet = new Set();
    for (const s of e.sources || []) {
      assert.ok(!s.target.toLowerCase().endsWith('.md'), `${e.id} has misplaced .md in sources[]: ${s.target}`);
      sSet.add(`${s.repo || ''}:${s.target.toLowerCase()}`);
    }
    for (const d of e.docs || []) {
      assert.ok(!sSet.has(`${d.repo || ''}:${d.path.toLowerCase()}`), `${e.id} duplicates doc in sources[]: ${d.path}`);
    }
    assert.ok((e.prereqs || []).length + (e.next || []).length > 0, `Orphan glossary node: ${e.id}`);
    for (const p of e.prereqs || []) {
      assert.ok(idSet.has(p), `${e.id} references unknown prereq id ${p}`);
      assert.ok((byId.get(p).next || []).includes(e.id), `One-sided prereq edge ${p} -> ${e.id}`);
    }
    for (const n of e.next || []) {
      assert.ok(idSet.has(n), `${e.id} references unknown next id ${n}`);
      assert.ok((byId.get(n).prereqs || []).includes(e.id), `One-sided next edge ${e.id} -> ${n}`);
    }
  }
  // Verify 100% direct DAG hops on all 6 guided curriculum trails
  for (const tr of GLOSSARY_TRAILS) {
    for (let i = 0; i < tr.stops.length - 1; i++) {
      const a = tr.stops[i];
      const b = tr.stops[i + 1];
      assert.ok((byId.get(a).next || []).includes(b), `Trail ${tr.id} non-direct hop ${a} -> ${b}`);
      assert.ok((byId.get(b).prereqs || []).includes(a), `Trail ${tr.id} missing back-edge ${b} <- ${a}`);
    }
  }

  // Verify live_ui.js imports glossary_match.js + docs_data.js (never heavy glossary_ui.js)
  const liveUiSrc = fs.readFileSync(path.join(ROOT, 'public', 'live_ui.js'), 'utf8');
  assert.ok(liveUiSrc.includes('./glossary_match.js') && !liveUiSrc.includes('./glossary_ui.js'));

  // Multi-word ranked + 1-edit fuzzy search benchmark (p95 < 0.75 ms, on GitHub < 1 ms)
  assert.ok(searchGlossary('sv39 pmp').some((e) => e.id === 'sv39'));
  assert.ok(searchGlossary('symplectik').some((e) => e.id === 'symplectic-integrators'), '1-edit fuzzy fallback must match');
  assert.equal(formatGlossaryProse('{{proofs_total}} closures, {{mutants_killed}}'), '— closures, —');
  assert.equal(formatGlossaryProse('{{proofs_total}} closures, {{mutants_killed}}', { proofs_total: 143, mutants_killed: 21 }), '143 closures, 21');
  const figuresNow = glossaryMetrics(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'meta.json'), 'utf8')));
  assert.equal(formatGlossaryProse('{{proofs_total}} closures, {{mutants_killed}}', figuresNow), '146 closures, 21');
  const queries = ['sv39 pmp', 'nanoda', 'landauer silicon', 'bv_decide', 'cmos0', 'epistemic ratchet', 'symplectik', 'mac61'];
  for (const q of queries) searchGlossary(q); // warmup
  const times = [];
  for (let i = 0; i < 200; i++) {
    const q = queries[i % queries.length];
    const t0 = performance.now();
    searchGlossary(q);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const p95 = times[Math.floor(times.length * 0.95)];
  const p95Budget = process.env.CI ? 1.0 : 0.75;
  assert.ok(p95 < p95Budget, `Glossary search p95 ${p95.toFixed(4)} ms exceeds ${p95Budget} ms budget`);

  // Verify O(|text|) matcher hits expected terms and rejects English/CSR false positives
  const mHits = matchGlossaryTermsInText('Verified bv_decide with SKY130A, nanoda_lib, and Sv39 PMP.');
  assert.ok(mHits.length >= 4);
  assert.deepEqual(matchGlossaryTermsInText('I am sorry we decided to skip the class A amplifier'), []);
  assert.deepEqual(matchGlossaryTermsInText('What about grind stone, aesop fable, omega factor, and lake shore?'), []);
  const csrHits = matchGlossaryTermsInText('Lee ran a test on the PMP unit with TOR mode and CSR access.');
  assert.ok(csrHits.some((h) => h.entry.id === 'warl') && !csrHits.some((h) => h.entry.id === 'webgpu-dag'), 'CSR must route to RISC-V warl, not webgpu-dag');
  const csrSp = matchGlossaryTermsInText('CSR sparse matrix format stores row pointers.');
  assert.ok(csrSp.some((h) => h.entry.id === 'webgpu-dag') && !csrSp.some((h) => h.entry.id === 'warl'), 'CSR sparse matrix must route to webgpu-dag, not warl');
  const csrWg = matchGlossaryTermsInText('WebGPU shader evaluates CSR sparse matrix multiplication.');
  assert.ok(csrWg.some((h) => h.entry.id === 'webgpu-dag') && !csrWg.some((h) => h.entry.id === 'warl'), 'WebGPU CSR sparse must not trigger warl');
  const csrLand = matchGlossaryTermsInText('Landauer merasure CSR tracks bit erasures in supervisor mode.');
  assert.ok(csrLand.some((h) => h.entry.id === 'warl') && csrLand.some((h) => h.entry.id === 'landauer-csrs'), 'Landauer merasure/supervisor CSR cue must route CSR to warl');
  assert.deepEqual(matchGlossaryTermsInText('The word omega appears with no Lean words around it.'), []);
  const leanSorry = matchGlossaryTermsInText('I asked about Lean 4 and felt sorry for missing a deadline.');
  assert.ok(leanSorry.some((h) => h.entry.id === 'lean4') && !leanSorry.some((h) => h.entry.id === 'sorry'));
  const leanCtxHits = matchGlossaryTermsInText('Lean tactic proof using omega, aesop, grind, and sorryAx.');
  assert.ok(['omega', 'aesop', 'grind', 'sorry'].every((id) => leanCtxHits.some((h) => h.entry.id === id)));

  // Epistemic trust-ring sanity checks (Neon + Opus review fixes)
  assert.equal(byId.get('bv-decide').trustRing, 'banned');
  assert.equal(byId.get('bv-decide').layer, 'Cross');
  assert.equal(byId.get('savi-mdl-e-process').trustRing, 'std3');
  assert.equal(byId.get('guard-mutation-ci').trustRing, 'std3');
  assert.equal(byId.get('hw-mutants').trustRing, 'std3');
  assert.ok(byId.get('wheeler-dewitt').trap.includes('placeholder'));
  assert.ok(byId.get('lab-ym')?.view?.subTab === 'ym');

  // Hardened lazy symbology bundle checks (<= 10,000 B Br-11 combined, 222/222 parity, 0 Hz default, strict CSP)
  const { GLYPH_COUNT, loadGlyphMotionMode } = await import('../public/glossary_glyphs.js');
  assert.equal(GLYPH_COUNT, GLOSSARY_ENTRIES.length);
  assert.equal(loadGlyphMotionMode(), 'off');
  const gJsRaw = fs.readFileSync(path.join(ROOT, 'public', 'glossary_glyphs.js'));
  const gCssRaw = fs.readFileSync(path.join(ROOT, 'public', 'glossary_glyphs.css'));
  const gTotalBr11 =
    zlib.brotliCompressSync(gJsRaw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length +
    zlib.brotliCompressSync(gCssRaw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length;
  assert.ok(gTotalBr11 <= 10_000, `glossary_glyphs.{js,css} combined Br-11 ${gTotalBr11} B exceeds 10,000 B cap`);
  assert.ok(!/\.style\.|innerHTML\s*=/.test(gJsRaw.toString('utf8')), 'glossary_glyphs.js must stay strict CSP');
  assert.ok(!/[⚔⚡🔥🚀✨🎯🔒🎉💡🧪]|\p{Emoji_Presentation}/u.test(fs.readFileSync(path.join(ROOT, 'public', 'glossary_ui.js'), 'utf8')), 'glossary_ui.js must contain 0 emojis or U+2694');

  // Symbols that the source viewer lacked once
  const lvJsSrc = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.js'), 'utf8');
  for (const sym of ["'|': '‖'", "leftrightarrow: '↔'", "hookrightarrow: '↪'", "succ: '≻'", "cmd === 'mathfrak'"]) {
    assert.ok(lvJsSrc.includes(sym), `public/lean_viewer.js missing LaTeX fix: ${sym}`);
  }
  // Every LaTeX command in a glossary text is part of a formula, and the viewer knows it. It would show any other by its name.
  const latexSyms = new Function(`${lvJsSrc.match(/const LATEX_SYMS = \{[\s\S]*?\n\};/)[0]} return LATEX_SYMS;`)();
  const knownCmds = new Set([...Object.keys(latexSyms), ...[...lvJsSrc.matchAll(/\bcmd === '([^']+)'/g)].map((m) => m[1])]);
  const latexLeaks = [];
  for (const e of GLOSSARY_ENTRIES) {
    for (const text of [e.term, e.tech, e.intuition, e.eq, e.trap, ...(e.aliases || [])]) {
      const prose = String(text || '').replace(/`[^`\n]+`/g, '').replace(/\$(?!\s)([^$\n]+?)(?<!\s)\$/g, (_, formula) => {
        for (const [, cmd] of formula.matchAll(/\\([A-Za-z]+|.)/g)) if (!knownCmds.has(cmd)) latexLeaks.push(`${e.id}: \\${cmd}`);
        return '';
      });
      if (/\\[A-Za-z]/.test(prose)) latexLeaks.push(`${e.id}: LaTeX outside a formula in ${prose}`);
    }
  }
  assert.deepEqual(latexLeaks, []);

  // Verify <mark class="lv-hl"> highlighting emitted cleanly via appendRichSpan
  const origDoc = globalThis.document;
  const kids = [];
  globalThis.document = {
    createElement: (tag) => ({ tagName: tag.toUpperCase(), className: '', textContent: '' }),
    createTextNode: (textContent) => ({ tagName: '#TEXT', textContent }),
  };
  try {
    appendRichSpan({ appendChild: (c) => kids.push(c) }, 'Verified Sv39 virtual memory', { queryTokens: ['sv39'] });
  } finally {
    globalThis.document = origDoc;
  }
  assert.ok(kids.some((k) => k.tagName === 'MARK' && k.className === 'lv-hl' && k.textContent === 'Sv39'));
});

test('Wave 3B: KIND_OFFSETS tips.wasm <=640,000 B lazy (+0 B cold boot), 0 raw backticks, >=969 records & 23 TOOLS pill parity', async () => {
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  assert.ok(tipsBytes.length <= 640_000, `tips.wasm ${tipsBytes.length} B exceeds 640,000 B lazy cap (+0 B cold boot)`);
  const catSrc = fs.readFileSync(path.join(ROOT, 'crates', 'physproof-tips', 'src', 'catalog.rs'), 'utf8');
  assert.equal(catSrc.includes('`'), false, 'catalog.rs must contain 0 raw backticks');
  assert.ok(catSrc.includes('KIND_OFFSETS: [u32; 25]'), 'catalog.rs must emit compile-time KIND_OFFSETS');

  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const e = instance.exports;
  const mem = new Uint8Array(e.memory.buffer);
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const count = e.entry_count();
  assert.ok(count >= 969, `Expected >=969 entries, got ${count}`);

  // Verify 0 raw backticks across every single entry body in tips.wasm
  for (let i = 0; i < count; i++) {
    assert.equal(e.select_entry(i), 1);
    const body = dec.decode(mem.subarray(e.res_body_ptr(), e.res_body_ptr() + e.res_body_len()));
    assert.ok(!body.includes('`'), `tips.wasm record #${i} still contains raw backtick`);
  }

  // Verify KIND_ACTION PILL_RULES resolves "23 TOOLS" -> pill.mcp_tools with "23 strictly read-only"
  const inBuf = new Uint8Array(e.memory.buffer, e.in_ptr(), e.in_cap());
  const { written } = enc.encodeInto('23 TOOLS · 20 RESOURCES', inBuf);
  assert.equal(e.resolve(22, written, 2), 1, 'tips.wasm must resolve 23 TOOLS pill');
  const mcpBody = dec.decode(mem.subarray(e.res_body_ptr(), e.res_body_ptr() + e.res_body_len()));
  assert.ok(mcpBody.includes('23 strictly read-only'), `Expected 23 tools in pill.mcp_tools, got: ${mcpBody}`);
});

test('Wave 3C: Sanctuary md_viewer.js backtick IDs, TRUST.md HUD provenance states, ambient caps, <60ms 2500-line render (<120ms on GitHub) & 0Hz/CSP caps', async () => {
  const {
    AMBIENT_CONCEPT_LIMITS,
    analyzeMarkdown,
    classifyBacktickIdentifier,
    evaluateTrustContractHud,
    renderMarkdownDocument,
  } = await import('../public/md_viewer.js');

  // 1. Backticked formal identifier linking + sensitive path rejection
  assert.equal(classifyBacktickIdentifier('PP-0027')?.href, 'ppl-pp:PP-0027');
  assert.equal(classifyBacktickIdentifier('SOC-014')?.href, 'ppl-src:system:PhysProofSoC.SiliconScopeLedger');
  assert.equal(classifyBacktickIdentifier('CNL-20261215-64E6')?.href, 'ppl-doc:live:docs/council/CNL-20261215-64E6_physproof_trust_docs_glossary_charter.md');
  assert.equal(classifyBacktickIdentifier('PhysProofSoC.Cmos0')?.href, 'ppl-src::PhysProofSoC.Cmos0');
  assert.equal(classifyBacktickIdentifier('physproof-live/scripts/check_lean_hygiene.py')?.href, 'physproof-live/scripts/check_lean_hygiene.py');
  assert.equal(classifyBacktickIdentifier('src/worker.ts')?.href, 'src/worker.ts');
  assert.equal(classifyBacktickIdentifier('.agents/cortex.json'), null, 'must never link dot-paths');
  assert.equal(classifyBacktickIdentifier('wrangler.jsonc'), null, 'must never link wrangler.jsonc');

  // 2. TRUST.md Contract vs Reality HUD across all 4 states (R2_MATCH, R2_AHEAD, FALLBACK, RAT_FAIL)
  const sampleTrust = [
    '# TRUST',
    '<!-- BEGIN TRUST-RATCHETS -->',
    'forbidden_escape_hatches: == 0',
    'verified_closures: >= 85',
    '<!-- END TRUST-RATCHETS -->',
    '<!-- BEGIN TRUST-PINS -->',
    'pinned_sha: 255e15edf7ead63e5606e5cb751b103e1b2396d8',
    '<!-- END TRUST-PINS -->',
  ].join('\n');
  const proofs85 = new Map(Array.from({ length: 85 }, (_, i) => [`p_${i}`, { zero_axioms: false }]));
  const hMatch = evaluateTrustContractHud(sampleTrust, { head_sha: '255e15edf7ead63e5606e5cb751b103e1b2396d8', trust_surface: { escape_hatches: 0 } }, proofs85, { repo: 'physproof' });
  assert.equal(hMatch.state, 'R2_MATCH');
  assert.equal(hMatch.verdict, 'CONTRACT VERIFIED');
  assert.ok(hMatch.provenanceLabel.startsWith('SOURCE: LIVE R2 @ 255e15e'));

  const hAhead = evaluateTrustContractHud(sampleTrust, { head_sha: 'abcdef1234567890abcdef1234567890abcdef12', trust_surface: { escape_hatches: 0 } }, proofs85, { repo: 'physproof' });
  assert.equal(hAhead.state, 'R2_AHEAD');
  assert.equal(hAhead.verdict, 'CONTRACT VERIFIED');
  assert.ok(hAhead.provenanceLabel.startsWith('SOURCE: LIVE R2 @ abcdef1'));

  const hFallback = evaluateTrustContractHud(sampleTrust, null, null, { repo: 'physproof', ref: 'main' });
  assert.equal(hFallback.state, 'FALLBACK');
  assert.equal(hFallback.verdict, 'NOT CHECKED');
  assert.ok(hFallback.provenanceLabel.startsWith('SOURCE: STATIC FALLBACK @ 255e15e'));

  const hPartly = evaluateTrustContractHud(sampleTrust, { head_sha: '255e15ed', trust_surface: {} }, proofs85, { repo: 'physproof' });
  assert.equal(hPartly.summary, '2 Tier-A ratchets (1/2 live)', 'a limit without a live value is not counted as checked');
  assert.equal(hPartly.verdict, '1 OF 2 LIMITS CHECKED');

  for (const row of ['| `lines` | `<` | `2500` | a gate |', '| `lines` | `< 2500` | a gate |', 'lines: < 2500']) {
    const contractLine = (lines) =>
      evaluateTrustContractHud(`<!-- BEGIN TRUST-RATCHETS -->\n${row}\n<!-- END TRUST-RATCHETS -->`, { trust_contracts: { repos: { system: { live_actuals: { lines } } } } }, null, { repo: 'system' }).summary;
    assert.equal(contractLine(2499), '1 Tier-A ratchets (1/1 live)', row);
    assert.equal(contractLine(2500), '1 breach (lines=2500 vs <2500)', row);
    assert.equal(contractLine(undefined), '1 Tier-A ratchets (schema pinned)', row);
  }

  const hBreach = evaluateTrustContractHud(sampleTrust, { head_sha: '255e15ed', trust_surface: { escape_hatches: 1 } }, proofs85, { repo: 'physproof' });
  assert.equal(hBreach.state, 'RAT_FAIL');
  assert.equal(hBreach.verdict, 'RATCHET BREACH');
  assert.equal(hBreach.breached.length, 1);

  // Verify real TRUST.md Markdown table parsing against real public/data/meta.json & module-keyed proofMap.all (exact app.js shape)
  const realMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'meta.json'), 'utf8'));
  const realProofsDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8'));
  const modProofMap = new Map(realProofsDoc.proofs.map((p) => [p.module, p]));
  modProofMap.all = realProofsDoc.proofs;
  assert.ok(modProofMap.size < realProofsDoc.proofs.length && modProofMap.all.length === 146, 'Module-keyed proofMap has fewer unique modules than 146 closures');
  const realLiveTrust = fs.readFileSync(path.join(ROOT, 'TRUST.md'), 'utf8');
  const hRealLive = evaluateTrustContractHud(realLiveTrust, realMeta, modProofMap, { repo: 'live' });
  assert.equal(hRealLive.isTrustContract, true);
  assert.equal(hRealLive.verdict, 'CONTRACT VERIFIED');
  assert.equal(hRealLive.ratchetCount, 8, `Expected 8 parsed Markdown table ratchets in live TRUST.md, got ${hRealLive.ratchetCount}`);
  assert.equal(hRealLive.checked, 8, `Expected 8/8 live-checked ratchets in live TRUST.md, got ${hRealLive.checked}`);
  assert.equal(hRealLive.breached.length, 0);
  assert.equal(hRealLive.state, 'R2_MATCH');
  assert.ok(hRealLive.provenanceLabel.startsWith('SOURCE: LIVE R2 @'));

  // 3. Minimal headless DOM stub to verify ambient linking caps & a 2,500-line Markdown render < 60 ms (on GitHub < 120 ms)
  const NOOP = () => {};
  const protoEl = {
    appendChild(c) {
      if (c && c.tagName === '#FRAG') { for (let i = 0; i < c.children.length; i++) this.children.push(c.children[i]); }
      else if (c) this.children.push(c);
      return c;
    },
    append(...xs) { for (let i = 0; i < xs.length; i++) this.appendChild(xs[i]); },
    setAttribute: NOOP,
    addEventListener: NOOP,
    get lastElementChild() { return this.children[this.children.length - 1] || null; },
  };
  const makeNode = (tag) => {
    const el = Object.create(protoEl);
    el.tagName = tag;
    el.className = '';
    el.classList = { add(c) { el.className = el.className ? `${el.className} ${c}` : c; }, contains(c) { return el.className.includes(c); } };
    el.dataset = {};
    el.children = [];
    el.textContent = '';
    return el;
  };
  const origDoc = globalThis.document;
  globalThis.document = {
    createElement: (t) => makeNode(String(t).toUpperCase()),
    createDocumentFragment: () => makeNode('#FRAG'),
    createTextNode: (t) => ({ tagName: '#TEXT', textContent: String(t), children: [] }),
  };
  try {
    const walk = (n, fn, anc = []) => {
      fn(n, anc);
      const nextAnc = [...anc, n.tagName];
      for (const ch of n.children || []) walk(ch, fn, nextAnc);
    };

    const mdSample = [
      '# Heading with nanoda_lib and Sv39 and Landauer',
      '',
      '## Section One with SKY130A',
      '',
      'This paragraph discusses nanoda_lib verification alongside extensive mathematical explanation padding to surpass one hundred twenty characters cleanly before discussing Landauer thermodynamics and also mentioning Sv39 virtual memory and Mathlib4.',
      '',
      '| Col with nanoda_lib | Col with Sv39 |',
      '| --- | --- |',
      '| Cell with Landauer | Cell with SKY130A |',
      '',
      '```lean',
      'theorem foo : nanoda_lib = Sv39 := rfl',
      '```',
      '',
      'A [link with Landauer](https://example.com) and inline `Sv39` and math $Landauer$.',
      '',
      '## Section Two',
      '## Section Three',
      '## Section Four',
      '## Section Five',
      '',
      ...Array.from({ length: 24 }, (_, k) =>
        `Paragraph ${k} discusses nanoda_lib and extensive spacing characters padding over one hundred thirty characters cleanly before discussing Landauer thermodynamics and Sv39 virtual memory.`
      ),
    ].join('\n');

    const analysis = analyzeMarkdown(mdSample);
    const tree = renderMarkdownDocument(analysis, {
      renderLatexNodes: (x) => globalThis.document.createTextNode(x),
      onNavigateLink: () => true,
      conceptsMode: 'subtle',
      relPath: 'docs/test.md',
    });

    let totalAmbient = 0;
    const perBlock = new Map();
    walk(tree, (n, anc) => {
      if (n.className === 'lv-md-concept') {
        totalAmbient++;
        // Strictly 0 ambient links in headings, tables, pre, code, a, math
        for (const bad of ['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'TABLE', 'PRE', 'CODE', 'A']) {
          assert.ok(!anc.includes(bad), `Ambient concept link forbidden inside <${bad}>`);
        }
      }
      if (n.tagName === 'P' || n.tagName === 'LI') {
        let c = 0;
        walk(n, (k) => { if (k.className === 'lv-md-concept') c++; });
        perBlock.set(n, c);
        assert.ok(c <= AMBIENT_CONCEPT_LIMITS.maxPerBlock, `Block exceeded ${AMBIENT_CONCEPT_LIMITS.maxPerBlock} ambient links (got ${c})`);
      }
    });
    assert.ok(totalAmbient > 0 && totalAmbient <= AMBIENT_CONCEPT_LIMITS.maxPerDoc, `Doc ambient links ${totalAmbient} out of bounds (1..${AMBIENT_CONCEPT_LIMITS.maxPerDoc})`);

    // conceptsMode: 'off' must emit 0 ambient concept buttons
    const treeOff = renderMarkdownDocument(analysis, {
      renderLatexNodes: (x) => globalThis.document.createTextNode(x),
      onNavigateLink: () => true,
      conceptsMode: 'off',
      relPath: 'docs/test.md',
    });
    let offAmbient = 0;
    walk(treeOff, (n) => { if (n.className === 'lv-md-concept') offAmbient++; });
    assert.equal(offAmbient, 0, 'CONCEPTS: OFF must emit 0 ambient links');

    // 2,500-line Markdown render benchmark (< 60 ms, on GitHub < 120 ms)
    const bigLines = [];
    for (let i = 0; i < 500; i++) {
      bigLines.push(`## Section ${i}`, '', `Paragraph ${i} discusses \`PhysProofSoC.Cmos0\` and \`PP-0027\` with formal invariants and steady state bounds.`, '', '- Bullet item verifying `SOC-014` and `src/worker.ts`.');
    }
    const bigMd = bigLines.join('\n');
    const bigA = analyzeMarkdown(bigMd);
    assert.ok(bigA.lines.length >= 2500);
    // Warmup + median of 3 runs
    renderMarkdownDocument(bigA, { renderLatexNodes: (x) => globalThis.document.createTextNode(x), onNavigateLink: () => true });
    const runs = [];
    for (let r = 0; r < 3; r++) {
      const t0 = performance.now();
      renderMarkdownDocument(bigA, { renderLatexNodes: (x) => globalThis.document.createTextNode(x), onNavigateLink: () => true });
      runs.push(performance.now() - t0);
    }
    runs.sort((a, b) => a - b);
    const dt = runs[1];
    const renderBudget = process.env.CI ? 120 : 60;
    assert.ok(dt < renderBudget, `2,500-line Markdown render median took ${dt.toFixed(2)} ms (cap < ${renderBudget} ms)`);
    // 3b. TRUST.md Plain-Language Rollover Helper: 0 characters added to body, dual-layer (\x1e) rollovers across headings/rows/HUD/terms, clean OFF toggle
    const collectText = (n) => {
      if (!n) return '';
      if (typeof n.textContent === 'string' && (!n.children || !n.children.length)) return n.textContent;
      let out = '';
      for (const c of n.children || []) out += collectText(c);
      return out || String(n.textContent || '');
    };
    const collectEls = (n, out = []) => {
      if (!n) return out;
      out.push(n);
      for (const c of n.children || []) collectEls(c, out);
      return out;
    };
    const trustTargets = [
      ['live', path.join(ROOT, 'TRUST.md')],
      ['physproof', path.join(ROOT, '..', 'PhysProof', 'TRUST.md')],
      ['system', path.join(ROOT, '..', 'physproof-system', 'TRUST.md')],
      ['forge', path.join(ROOT, '..', 'physproof-forge', 'TRUST.md')],
    ];
    for (const [repoId, trustPath] of trustTargets) {
      if (!fs.existsSync(trustPath)) continue;
      const tRaw = fs.readFileSync(trustPath, 'utf8');
      const tA = analyzeMarkdown(tRaw);
      const tOn = renderMarkdownDocument(tA, {
        repo: repoId,
        relPath: 'TRUST.md',
        liveMeta: realMeta,
        liveProofMap: modProofMap,
        trustGuideMode: 'on',
        renderLatexNodes: (x) => globalThis.document.createTextNode(x),
        onNavigateLink: () => true,
      });
      const tOff = renderMarkdownDocument(tA, {
        repo: repoId,
        relPath: 'TRUST.md',
        liveMeta: realMeta,
        liveProofMap: modProofMap,
        trustGuideMode: 'off',
        renderLatexNodes: (x) => globalThis.document.createTextNode(x),
        onNavigateLink: () => true,
      });
      const artOn = collectEls(tOn).find((e) => e.tagName === 'ARTICLE');
      const artOff = collectEls(tOff).find((e) => e.tagName === 'ARTICLE');
      assert.ok(artOn && artOff, `${repoId}/TRUST.md must render <article>`);
      assert.equal(collectText(artOn), collectText(artOff), `${repoId}/TRUST.md plain-language rollovers must add 0 characters to body text`);
      const onEls = collectEls(artOn);
      const offEls = collectEls(artOff);
      const onTipped = onEls.filter((e) => Boolean(e.dataset?.tip));
      const offTipped = offEls.filter((e) => Boolean(e.dataset?.tip));
      assert.equal(offTipped.length, 0, `${repoId}/TRUST.md trustGuideMode=off must attach 0 body rollovers`);
      assert.ok(onTipped.length >= 12, `${repoId}/TRUST.md expected >=12 plain-language rollovers, got ${onTipped.length}`);
      const h2Els = onEls.filter((e) => e.tagName === 'H2');
      assert.ok(h2Els.length >= 3 && h2Els.every((h) => Boolean(h.dataset?.tip)), `${repoId}/TRUST.md every H2 section heading must carry a plain-language rollover`);
      assert.ok(onTipped.every((e) => e.dataset.tip.includes('\x1e')), `${repoId}/TRUST.md rollovers must use dual-layer (\\x1e) format`);
      const hudEls = collectEls(tOn).filter((e) => String(e.className || '').includes('lv-trust-tip-hud'));
      assert.equal(hudEls.length, 3, `${repoId}/TRUST.md HUD must attach plain-language rollovers to all 3 strip elements`);
      const guideToggle = collectEls(tOn).find((e) => String(e.className || '').includes('lv-trust-guide-toggle'));
      assert.ok(guideToggle && guideToggle.textContent === 'PLAIN GUIDE: ON', `${repoId}/TRUST.md must render PLAIN GUIDE toggle in metadata bar`);
    }
  } finally {
    globalThis.document = origDoc;
  }

  // 4. Hard CSP, 0 Hz animation ban, and byte-budget ceilings
  const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'));
  const lvCss = fs.readFileSync(path.join(ROOT, 'public', 'lean_viewer.css'), 'utf8');
  assert.ok(appJs.length <= 132_000, `public/app.js ${appJs.length} B exceeds 132,000 B hard gate`);
  assert.ok(!/@keyframes/i.test(lvCss), 'public/lean_viewer.css must contain 0 @keyframes pulse animations (0 Hz Sanctuary)');
  assert.ok(!/max-width:\s*72ch/i.test(lvCss) && /\.lv-md-layout\s+\.lv-md-doc\s*\{[^}]*max-width:\s*none/i.test(lvCss), 'Markdown doc body must fill full frame width on desktop widescreens');
  assert.ok(lvCss.lastIndexOf('@media (max-width: 900px)') > lvCss.indexOf('.lv-md-layout {'), 'Mobile @media (max-width: 900px) overrides must cascade after .lv-md-layout');
  for (const f of ['rich_span.js', 'glossary_ui.js', 'md_viewer.js', 'docs_catalog.js', 'trust_explainers.js']) {
    const s = fs.readFileSync(path.join(ROOT, 'public', f), 'utf8');
    assert.ok(!/\.style\.|innerHTML\s*=/.test(s), `public/${f} must have 0 .style. and 0 innerHTML`);
  }
});

test('Wave 4: 22/22 Remote MCP == WebMCP tool-name & 17-repo enum parity + physproof_glossary, physproof_docs_catalog & resources', async () => {
  const { MCP_TOOLS, MCP_RESOURCES, handleMcpRequest } = await import('../src/agent_interop.ts');
  const { READONLY_TOOLS: WEBMCP_TOOLS } = await import('../public/webmcp.js');

  assert.equal(MCP_TOOLS.length, 23, 'Remote MCP must expose exactly 23 tools');
  assert.equal(MCP_RESOURCES.length, 20, 'Remote MCP must expose exactly 20 static resources');
  assert.equal(WEBMCP_TOOLS.length, 23, 'WebMCP must expose exactly 23 tools');

  // Exact 23/23 1:1 tool-name parity
  const remoteNames = MCP_TOOLS.map((t) => t.name).sort();
  const webmcpNames = WEBMCP_TOOLS.map((t) => t.name).sort();
  assert.deepEqual(webmcpNames, remoteNames, 'WebMCP and Remote MCP tool names must match 23/23');

  // Exact 16-repo enum parity on physproof_read_source
  const remoteReadSrc = MCP_TOOLS.find((t) => t.name === 'physproof_read_source');
  const webmcpReadSrc = WEBMCP_TOOLS.find((t) => t.name === 'physproof_read_source');
  assert.deepEqual(
    [...webmcpReadSrc.inputSchema.properties.repo.enum].sort(),
    [...remoteReadSrc.inputSchema.properties.repo.enum].sort(),
    'WebMCP physproof_read_source repo enum must match all 16 allowlisted repos'
  );
  assert.equal(webmcpReadSrc.inputSchema.properties.repo.enum.length, 17);

  // Execute physproof_glossary & physproof_docs_catalog + physproof://glossary & physproof://trust via Remote MCP JSON-RPC
  const mockEnv = {
    CORPUS_R2: {
      async get(key) {
        if (key === 'head/meta.json') {
          return { async json() { return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'meta.json'), 'utf8')); } };
        }
        if (key === 'proofs/manifest.json') {
          return { async json() { return JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8')); } };
        }
        return null;
      },
    },
    ASSETS: { async fetch() { return new Response('', { status: 404 }); } },
  };
  const callRpc = async (method, params = {}) => {
    const req = new Request('https://physproof.thisness.us/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const res = await handleMcpRequest(req, mockEnv);
    assert.equal(res.status, 200);
    return res.json();
  };

  const listTools = await callRpc('tools/list');
  assert.equal(listTools.result.tools.length, 23);
  const listRes = await callRpc('resources/list');
  assert.equal(listRes.result.resources.length, 20);

  const gRes = await callRpc('tools/call', { name: 'physproof_glossary', arguments: { query: 'sv39 pmp' } });
  const gPayload = JSON.parse(gRes.result.content[0].text);
  assert.equal(gPayload.total_entries, 222);
  assert.ok(gPayload.entries.some((e) => e.id === 'sv39'), 'physproof_glossary must match sv39 for "sv39 pmp"');

  const trRes = await callRpc('tools/call', { name: 'physproof_glossary', arguments: { trail: 'cic0-to-silicon' } });
  const trPayload = JSON.parse(trRes.result.content[0].text);
  assert.equal(trPayload.entries.length, 8);

  const dRes = await callRpc('tools/call', { name: 'physproof_docs_catalog', arguments: { repo: 'forge' } });
  const dPayload = JSON.parse(dRes.result.content[0].text);
  assert.ok(dPayload.matched_count >= 12);
  assert.equal(dPayload.trust_contracts.length, 4);

  const rGloss = await callRpc('resources/read', { uri: 'physproof://glossary' });
  const rGlossJson = JSON.parse(rGloss.result.contents[0].text);
  assert.equal(rGlossJson.total_entries, 222);
  assert.equal(rGlossJson.trails.length, 6);

  const rTrust = await callRpc('resources/read', { uri: 'physproof://trust' });
  const rTrustJson = JSON.parse(rTrust.result.contents[0].text);
  assert.equal(rTrustJson.schema, 'TRUST-SCHEMA-v1');
  assert.equal(rTrustJson.exported_closures, 146);
  assert.equal(rTrustJson.contracts.length, 4);

  // Execute WebMCP local tools directly
  const wmGloss = await WEBMCP_TOOLS.find((t) => t.name === 'physproof_glossary').execute({ query: 'sv39 pmp' });
  assert.equal(wmGloss.total_entries, 222);
  assert.ok(wmGloss.entries.some((e) => e.id === 'sv39'));
  const wmDocs = await WEBMCP_TOOLS.find((t) => t.name === 'physproof_docs_catalog').execute({ token: 'system:TRUST.md' });
  assert.equal(wmDocs.doc?.repo, 'system');
});
