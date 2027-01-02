// Strictly read-only W3C WebMCP tool registration (lazy-loaded post-paint ONLY when navigator.modelContext exists)
// Zero cold-boot bytes for standard browsers; zero DOM or state mutation; 24/24 1:1 tool-name & 17-repo enum parity with Remote MCP (/mcp).

const [
  { COUNTS },
  { GLOSSARY_CATEGORIES, GLOSSARY_ENTRIES, GLOSSARY_TRAILS, formatGlossaryProse, getGlossaryEntry, glossaryMetrics, searchGlossary },
  { ALL_DOCS, PANEL_DOCS, REPO_SLUG, TRUST_CONTRACTS, lookupDocByToken, searchDocsCatalog },
] = await Promise.all([
  import(`./counts_generated.js${new URL(import.meta.url).search}`),
  import(`./glossary_data.js${new URL(import.meta.url).search}`),
  import(`./docs_data.js${new URL(import.meta.url).search}`),
]);

async function fetchJson(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

const VALID_ROOMS = new Set(['main', 'lean-os', 'soc', 'lab', 'control', 'engine']);
const ALLOWLISTED_REPOS = [
  'physproof', 'system', 'live', 'forge',
  'mathlib4', 'batteries', 'aesop', 'quote4', 'proofwidgets4',
  'import-graph', 'leansearchclient', 'plausible', 'lean4-cli',
  'lean4', 'tauceti', 'nanoda', 'openai-math',
];
const LAB_ENDPOINTS = {
  bell: '/lab.json',
  pi: '/lab-pi.json',
  omnibus: '/lab-omnibus.json',
  zeta: '/lab-zeta.json',
  silicon: '/lab-silicon.json',
  quest: '/lab-quest.json',
  sweep: '/lab-sweep.json',
  campaigns: '/lab-campaigns.json',
  v2: '/lab-v2.json',
};

export const READONLY_TOOLS = [
  {
    name: 'physproof_overview',
    description:
      `Return live multi-layer overview of PhysProof Live (Lean 4 corpus & Trust Surface, Silicon RTL, RISC-V OS, ${COUNTS.proofs_total} nanoda_lib proofs, Epistemic Chronicle, Control Lab, all 6 Live Feed rooms, and Telemetry).`,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/?format=json');
    },
  },
  {
    name: 'physproof_lean_query',
    description:
      'Search permanent PP-XXXX tags, HeadlineScopeLedger grades, PermanentSorryRegistry, and per-area Layer-2/3 dossier shards (/tags.json, /dossier-<area>.json).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        tag: { type: 'string' },
        area: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const out = {};
      if (typeof args.area === 'string' && args.area.trim()) {
        const area = args.area.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
        out.dossier = await fetchJson(`/dossier-${encodeURIComponent(area)}.json`);
      }
      const tags = await fetchJson('/tags.json');
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));
      const q = String(args.query || '').trim().toLowerCase();
      const tagRaw = String(args.tag || '').trim().toUpperCase();
      const tagList = Array.isArray(tags?.tags) ? tags.tags : Object.entries(tags?.tags || {}).map(([id, v]) => ({ id, ...v }));
      out.head_sha = tags?.head_sha || null;
      out.scope_counts = tags?.scope_counts || null;
      out.tags = tagRaw
        ? tagList.filter((t) => String(t.id || '').toUpperCase() === tagRaw)
        : tagList.filter((t) => !q || JSON.stringify(t).toLowerCase().includes(q)).slice(0, lim);
      return out;
    },
  },
  {
    name: 'physproof_proofs_list',
    description: `List all ${COUNTS.proofs_total} kernel-verified lean4export v3.1.0 proof closures (/proofs.json: ${COUNTS.proofs_physproof} PhysProof + ${COUNTS.proofs_system} system incl. 6 pure-CIC_0 cmos0_*) verified by Rust nanoda_lib.`,
    inputSchema: {
      type: 'object',
      properties: {
        repo: { type: 'string' },
        query: { type: 'string' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const data = await fetchJson('/proofs.json');
      const q = String(args.query || '').trim().toLowerCase();
      const r = String(args.repo || '').trim().toLowerCase();
      if (!q && !r) return data;
      const proofs = (data?.proofs || []).filter((p) => {
        if (r && !String(p.module || p.repo || '').toLowerCase().includes(r)) return false;
        if (q && !JSON.stringify(p).toLowerCase().includes(q)) return false;
        return true;
      });
      return { total: proofs.length, proofs };
    },
  },
  {
    name: 'physproof_silicon_status',
    description: 'Return formally modelled Silicon RTL & pure-CIC_0 CMOS0 manifest (/soc.json: kernel theorems, 21/21 hardware mutants, ECP5 PPA, 15-entry SiliconScopeLedger SOC-001..SOC-015).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/soc.json');
    },
  },
  {
    name: 'physproof_os_status',
    description: 'Return formally modelled RISC-V rv64gc OS manifest (/lean-os.json: Stage-1/2/3 ROMs, QEMU UART outputs, security theorems).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/lean-os.json');
    },
  },
  {
    name: 'physproof_chronicle',
    description: 'Return compiler-verified Epistemic Chronicle milestones, 4x5 E×B frontier matrix, L6→L0 threads, optional longitudinal history, or since-filtered metric deltas (/chronicle.json, /history.json, /changes.json).',
    inputSchema: {
      type: 'object',
      properties: {
        include_history: { type: 'boolean', default: true },
        milestone_id: { type: 'string' },
        since: { type: 'string' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      if (typeof args.since === 'string' && args.since.trim()) {
        return fetchJson(`/changes.json?since=${encodeURIComponent(args.since.trim())}`);
      }
      const [chronicle, history] = await Promise.all([
        fetchJson('/chronicle.json'),
        args.include_history !== false ? fetchJson('/history.json') : Promise.resolve(null),
      ]);
      const mid = String(args.milestone_id || '').trim();
      if (mid && Array.isArray(chronicle?.milestones)) {
        return { milestone: chronicle.milestones.find((m) => m.id === mid) || null };
      }
      return { chronicle, history };
    },
  },
  {
    name: 'physproof_live_feed',
    description:
      'Read forever append-only live feed events from LiveTraceRoom (rooms: main, lean-os, soc, lab, control, engine) with optional kind/module/query filters.',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine'], default: 'main' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
        kind: { type: 'string', enum: ['thinking', 'tool', 'lean', 'status', 'dispatch'] },
        module: { type: 'string' },
        query: { type: 'string' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const room = args.room === undefined ? 'main' : String(args.room);
      if (!VALID_ROOMS.has(room)) throw new Error(`invalid_room:${room}`);
      const limit = Math.max(1, Math.min(100, Number(args.limit) || 30));
      const qs = new URLSearchParams({ log: 'live', room, limit: String(limit) });
      if (typeof args.kind === 'string' && args.kind) qs.set('kind', args.kind);
      if (typeof args.module === 'string' && args.module) qs.set('module', args.module);
      if (typeof args.query === 'string' && args.query) qs.set('q', args.query);
      return fetchJson(`/?${qs.toString()}`);
    },
  },
  {
    name: 'physproof_telemetry',
    description: 'Read live Cloudflare edge, browser, and AI agent telemetry summary (/?log=telemetry-summary).',
    inputSchema: {
      type: 'object',
      properties: {
        include_sessions: { type: 'boolean', default: false },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const inc = args.include_sessions ? '1' : '0';
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 15));
      return fetchJson(`/?log=telemetry-summary&include_sessions=${inc}&limit=${limit}`);
    },
  },
  {
    name: 'physproof_search',
    description: `Unified live search across Lean module names & dossier summaries, PP-XXXX tags, scopes, ${COUNTS.proofs_total} kernel proofs, Labs, Silicon RTL, RISC-V OS, Chronicle, indexed Docs, and live feeds.`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords or natural-language question to search across all layers.' },
        limit: { type: 'integer', minimum: 1, maximum: 40, default: 12 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      if (!args || typeof args !== 'object' || Array.isArray(args)) {
        throw new Error('invalid_arguments: arguments must be an object with required "query"');
      }
      const allowed = new Set(['query', 'limit']);
      const unknown = Object.keys(args).filter((k) => !allowed.has(k));
      if (unknown.length) {
        throw new Error(`invalid_arguments: Unknown argument(s): ${unknown.join(', ')} (expected: query, limit)`);
      }
      if (typeof args.query !== 'string' || !args.query.trim()) {
        throw new Error('invalid_arguments: Missing or empty required string argument "query"');
      }
      const q = args.query.trim();
      const limit = Math.max(1, Math.min(40, Number(args.limit) || 12));
      return fetchJson(`/.well-known/search?q=${encodeURIComponent(q)}&limit=${limit}&format=json`);
    },
  },
  {
    name: 'physproof_read_source',
    description:
      'Read raw Lean 4 mathematical physics theorems, upstream Mathlib/Lean4 sources, Verilog RTL, Rust OS & Verified Metal source, TRUST.md, or Deep Research Markdown monographs across all 17 allowlisted repositories via the read-only source proxy.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Repo-relative path ending in an allowlisted extension (.lean, .v, .rs, .md, .ts, .mjs, .py, .yaml, .bib, .cff, .txt, etc.).' },
        repo: { type: 'string', enum: [...ALLOWLISTED_REPOS], default: 'physproof' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const p = String(args.path || '').trim();
      const repo = String(args.repo || 'physproof').trim();
      return fetchJson(`/?src=${encodeURIComponent(p)}&repo=${encodeURIComponent(repo)}`);
    },
  },
  {
    name: 'physproof_lab_query',
    description: 'Inspect any of the 9 Experimental & Mathematical Physics Lab manifests (bell, pi, omnibus, zeta, silicon, quest, sweep, campaigns, v2).',
    inputSchema: {
      type: 'object',
      properties: {
        suite: { type: 'string', enum: ['bell', 'pi', 'omnibus', 'zeta', 'silicon', 'quest', 'sweep', 'campaigns', 'v2'], default: 'v2' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const suite = String(args.suite || 'v2').toLowerCase();
      const ep = LAB_ENDPOINTS[suite];
      if (!ep) throw new Error(`invalid_lab_suite:${suite}`);
      return fetchJson(ep);
    },
  },
  {
    name: 'physproof_control_status',
    description: 'Inspect the Track 5B Q4.11 Neural ZOH Duffing control certificate (/control-cert.json) and 5-system Phase-2 RV64IM controller bundle (/phase2-controllers.json).',
    inputSchema: {
      type: 'object',
      properties: {
        include_phase2: { type: 'boolean', default: true },
        system: { type: 'string', enum: ['quadrotor6d', 'symplectic4d', 'lindblad2q4d', 'acrobot_hybrid4d', 'toffoli3q6d'] },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const [cert, phase2] = await Promise.all([
        fetchJson('/control-cert.json'),
        args.include_phase2 !== false || args.system ? fetchJson('/phase2-controllers.json') : Promise.resolve(null),
      ]);
      if (typeof args.system === 'string' && args.system && phase2?.systems) {
        return { track5b_duffing: cert, system_id: args.system, system: phase2.systems[args.system] || null };
      }
      return phase2 ? { ...cert, phase2_controllers: phase2 } : cert;
    },
  },
  {
    name: 'physproof_build_profile',
    description: 'Inspect Colab & Lean build profile telemetry for a room (latest or specific run_id).',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine'], default: 'main' },
        run_id: { type: 'string' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const room = args.room === undefined ? 'main' : String(args.room);
      if (!VALID_ROOMS.has(room)) throw new Error(`invalid_room:${room}`);
      const qs = new URLSearchParams({ log: 'builds', room });
      if (typeof args.run_id === 'string' && args.run_id) qs.set('run_id', args.run_id);
      return fetchJson(`/?${qs.toString()}`);
    },
  },
  {
    name: 'physproof_graph_query',
    description: 'Inspect compiler-verified Lean 4 dependency graph, 1-2 hop semantic edge cones, shortest paths (/.well-known/graph), and zero-external graduation frontier (/grad-frontier.json).',
    inputSchema: {
      type: 'object',
      properties: {
        module: { type: 'string' },
        direction: { type: 'string', enum: ['none', 'upstream', 'downstream', 'both'], default: 'none' },
        depth: { type: 'integer', minimum: 1, maximum: 2, default: 1 },
        path_to: { type: 'string' },
        only_zero_external: { type: 'boolean', default: false },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      if (typeof args.module === 'string' && args.module.trim() && ((args.direction && args.direction !== 'none') || args.path_to)) {
        const qs = new URLSearchParams({
          module: args.module.trim(),
          direction: String(args.direction && args.direction !== 'none' ? args.direction : 'both'),
          depth: String(Number(args.depth) || 1),
        });
        if (typeof args.path_to === 'string' && args.path_to.trim()) qs.set('path_to', args.path_to.trim());
        return fetchJson(`/.well-known/graph?${qs.toString()}`);
      }
      if (args.only_zero_external) return fetchJson('/grad-frontier.json');
      return fetchJson('/env-manifest.json');
    },
  },
  {
    name: 'physproof_glossary',
    description:
      'Search, look up, or traverse the single-source PhysProof glossary across 10 domains, including layer/trustRing metadata, equations, scope traps, acyclic prereqs/next DAG edges, 6 guided curriculum trails, verifyProof keys, and mutant/audit receipts.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        query: { type: 'string' },
        category: { type: 'string', enum: ['all', 'lean', 'epistemic', 'empirical', 'physics', 'quantum-info', 'os', 'silicon', 'metal', 'forge', 'observatory'], default: 'all' },
        trail: { type: 'string' },
        include_dag: { type: 'boolean', default: true },
        limit: { type: 'integer', minimum: 1, maximum: 229, default: 20 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const includeDag = args.include_dag !== false;
      const figures = glossaryMetrics(await fetchJson('/meta.json').catch(() => null));
      const lim = Math.max(1, Math.min(GLOSSARY_ENTRIES.length, Number(args.limit) || 20));
      const fmt = (e) => ({
        id: e.id,
        term: formatGlossaryProse(e.term, figures),
        cat: e.cat,
        layer: e.layer,
        trust_ring: e.trustRing,
        ...(e.eq ? { eq: formatGlossaryProse(e.eq, figures) } : {}),
        ...(e.trap ? { trap: formatGlossaryProse(e.trap, figures) } : {}),
        aliases: e.aliases,
        tech: formatGlossaryProse(e.tech, figures),
        intuition: formatGlossaryProse(e.intuition, figures),
        sources: e.sources,
        docs: e.docs,
        view: e.view,
        ...(e.verifyProof ? { verify_proof: e.verifyProof } : {}),
        ...(e.receipts?.length ? { receipts: e.receipts } : {}),
        ...(includeDag ? { prereqs: e.prereqs, next: e.next } : {}),
      });
      const trailArg = String(args.trail || '').trim().toLowerCase();
      if (trailArg) {
        if (trailArg === 'list') return { total_entries: GLOSSARY_ENTRIES.length, trails: GLOSSARY_TRAILS, categories: GLOSSARY_CATEGORIES };
        const tr = GLOSSARY_TRAILS.find((t) => t.id === trailArg);
        if (!tr) throw new Error(`unknown_trail:${trailArg}`);
        return { total_entries: GLOSSARY_ENTRIES.length, trail: tr, entries: tr.stops.map((s) => getGlossaryEntry(s)).filter(Boolean).map(fmt) };
      }
      if (typeof args.id === 'string' && args.id.trim()) {
        const hit = getGlossaryEntry(args.id.trim());
        return { total_entries: GLOSSARY_ENTRIES.length, matched_count: hit ? 1 : 0, entry: hit ? fmt(hit) : null, entries: hit ? [fmt(hit)] : [] };
      }
      const matched = searchGlossary(String(args.query || ''), String(args.category || 'all'));
      return { total_entries: GLOSSARY_ENTRIES.length, categories: GLOSSARY_CATEGORIES, matched_count: matched.length, entries: matched.slice(0, lim).map(fmt) };
    },
  },
  {
    name: 'physproof_docs_catalog',
    description:
      'Search and filter all 4-repo documentation across PhysProof, physproof-system, physproof-live, and physproof-forge (all docs/**/*.md, all 4 TRUST.md contracts, CNL-*, DR-*, and panel mappings).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        token: { type: 'string' },
        repo: { type: 'string', enum: ['physproof', 'system', 'live', 'forge'] },
        kind: { type: 'string', enum: ['cnl', 'dr', 'spec', 'audit', 'idx', 'trust', 'paper'] },
        panel: { type: 'string', enum: ['papers', 'index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'engine', 'verify', 'live', 'telemetry'] },
        include_trust_contracts: { type: 'boolean', default: true },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const includeTrust = args.include_trust_contracts !== false;
      const hydrate = (d) => ({
        ...d,
        repo_slug: REPO_SLUG[d.repo] || d.repo,
        proxy_url: `/?src=${encodeURIComponent(d.path)}&repo=${encodeURIComponent(d.repo)}`,
      });
      if (typeof args.token === 'string' && args.token.trim()) {
        const hit = lookupDocByToken(args.token.trim(), String(args.repo || 'physproof'));
        return { total_docs: ALL_DOCS.length, matched_count: hit ? 1 : 0, doc: hit ? hydrate(hit) : null, docs: hit ? [hydrate(hit)] : [], ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrate) } : {}) };
      }
      const matched = searchDocsCatalog({
        q: String(args.query || ''),
        repo: String(args.repo || ''),
        kind: String(args.kind || ''),
        panel: String(args.panel || ''),
        limit: ALL_DOCS.length,
      });
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 30));
      return { total_docs: ALL_DOCS.length, repos: Object.keys(REPO_SLUG), panels: Object.keys(PANEL_DOCS), matched_count: matched.length, docs: matched.slice(0, lim).map(hydrate), ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrate) } : {}) };
    },
  },
  {
    name: 'physproof_epistemic_quorum',
    description: 'Inspect the prover-independent in-toto v1.2 / SLSA v1.2 epistemic manifest (/epistemic-manifest.json) and Noetheron fixtures (/noetheron-fixtures.json).',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['summary', 'quorum', 'co_anchors', 'advisories', 'defeaters', 'fixtures', 'all'], default: 'summary' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      // The same sections as the server tool of this name (src/agent_interop.ts).
      const section = String(args.section || 'summary').trim().toLowerCase();
      if (section === 'fixtures') return { noetheron_fixtures: await fetchJson('/noetheron-fixtures.json') };
      const [manifest, fixtures] = await Promise.all([
        fetchJson('/epistemic-manifest.json'),
        section === 'all' ? fetchJson('/noetheron-fixtures.json') : null,
      ]);
      if (section === 'all') return { manifest, noetheron_fixtures: fixtures };
      const ep = manifest?.predicate?.epistemic || {};
      const found = manifest?.predicate?.noetheron_epistemology;
      const quorum = { closures: ep.closures ?? null, arena_quorum: ep.arena_quorum ?? null };
      const coAnchors = { co_anchors: found?.co_anchors ?? null };
      const defeaters = { justification_logic: found?.justification_logic?.justification_logic ?? null };
      if (section === 'quorum') return quorum;
      if (section === 'co_anchors') return coAnchors;
      if (section === 'advisories') return { security_advisories: ep.security_advisories ?? [] };
      if (section === 'defeaters') return defeaters;
      return {
        statement_type: manifest?._type ?? null,
        predicate_type: manifest?.predicateType ?? null,
        subjects_count: Array.isArray(manifest?.subject) ? manifest.subject.length : 0,
        ...quorum,
        ...coAnchors,
        ...defeaters,
        security_advisories_count: Array.isArray(ep.security_advisories) ? ep.security_advisories.length : 0,
        trust_contracts_summary: ep.trust_contracts_summary ?? null,
      };
    },
  },
  {
    name: 'physproof_metal_status',
    description: 'Inspect the consolidated physproof-system/metal/ bare-metal enclave workbench manifest (/metal-status.json).',
    inputSchema: {
      type: 'object',
      properties: { isa: { type: 'string', enum: ['rv64gc', 'x86_64', 'aarch64'] } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const doc = await fetchJson('/metal-status.json');
      if (typeof args.isa === 'string' && args.isa && Array.isArray(doc?.isas)) {
        return { ...doc, isa: doc.isas.find((x) => String(x.id || '').toLowerCase() === args.isa.toLowerCase()) || null };
      }
      return doc;
    },
  },
  {
    name: 'physproof_forge_status',
    description: 'Inspect Layer 6.5 physproof-forge Gate-0 guards, mutation kill rates, stdlib test inventory & campaigns (/forge-status.json).',
    inputSchema: {
      type: 'object',
      properties: { section: { type: 'string', enum: ['summary', 'guards', 'campaigns', 'control', 'wave2', 'forge_core', 'docs', 'all'], default: 'summary' } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const doc = await fetchJson('/forge-status.json');
      const section = String(args.section || 'summary').trim().toLowerCase();
      if (section === 'all') return doc;
      if (section === 'guards') return { kernel_authority: doc.kernel_authority ?? 0, guards: doc.guards ?? [] };
      if (['campaigns', 'control', 'wave2', 'forge_core', 'docs'].includes(section)) return { [section]: doc[section] ?? [] };
      const { guards, campaigns, control, wave2, forge_core, docs, ...summary } = doc;
      return summary;
    },
  },
  {
    name: 'physproof_engine_status',
    description: 'Inspect decoded PPLE v1 Autonomous Synthesis Engine & Autophysis OED JSON (/engine.json).',
    inputSchema: {
      type: 'object',
      properties: {
        epoch: { type: 'integer', minimum: 1, maximum: 999999 },
        trust_tier: { type: 'string', enum: ['all', 'class_a_kernel_verified', 'class_c_empirical_unverified_by_kernel', 'unverified_in_flight'], default: 'all' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const qs = new URLSearchParams();
      if (typeof args.epoch === 'number') qs.set('epoch', String(args.epoch));
      if (typeof args.trust_tier === 'string' && args.trust_tier !== 'all') qs.set('trust_tier', args.trust_tier);
      if (typeof args.limit === 'number') qs.set('limit', String(args.limit));
      const q = qs.toString();
      return fetchJson(q ? `/engine.json?${q}` : '/engine.json');
    },
  },
  {
    name: 'physproof_citations',
    description: `Search and look up canonical locked references in /citation-lock.json (${COUNTS.citations} entries).`,
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string' },
        query: { type: 'string' },
        kind: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const doc = await fetchJson('/citation-lock.json');
      const entriesMap = doc?.entries || {};
      const bibMap = doc?.bib_to_canonical || {};
      const all = Object.values(entriesMap);
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));
      const key = String(args.key || '').trim();
      if (key) {
        const canon = entriesMap[key] ? key : bibMap[key] || '';
        const hit = canon ? entriesMap[canon] : null;
        return { total_entries: all.length, matched_count: hit ? 1 : 0, entry: hit, entries: hit ? [hit] : [] };
      }
      const q = String(args.query || '').trim().toLowerCase();
      const kind = String(args.kind || '').trim().toLowerCase();
      const matched = all.filter((e) => (!kind || String(e.kind || '').toLowerCase() === kind) && (!q || JSON.stringify(e).toLowerCase().includes(q)));
      return { total_entries: all.length, matched_count: matched.length, entries: matched.slice(0, lim) };
    },
  },
  {
    name: 'physproof_rlvr_query',
    description: 'Filter and sample the RLVR formal-physics dossier training corpus (/rlvr-dossiers.jsonl). Licence per row, in license_signal: CC0-1.0 or Apache-2.0 (attribution required).',
    inputSchema: {
      type: 'object',
      properties: {
        pillar: { type: 'string' },
        scope_grade: { type: 'string' },
        empirical_tier: { type: 'string' },
        bridge_tier: { type: 'string' },
        min_score: { type: 'number', minimum: 0, maximum: 100 },
        query: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const res = await fetch('/rlvr-dossiers.jsonl');
      if (!res.ok) throw new Error(`HTTP ${res.status} for /rlvr-dossiers.jsonl`);
      const text = await res.text();
      const rows = text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => JSON.parse(l));
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));
      const pillar = String(args.pillar || '').trim().toLowerCase();
      const scope = String(args.scope_grade || '').trim().toLowerCase();
      const emp = String(args.empirical_tier || '').trim().toLowerCase();
      const br = String(args.bridge_tier || '').trim().toLowerCase();
      const minScore = typeof args.min_score === 'number' ? args.min_score : -1;
      const q = String(args.query || '').trim().toLowerCase();
      const matched = rows.filter((r) =>
        (!pillar || String(r.pillar || '').toLowerCase() === pillar) &&
        (!scope || String(r.scope_grade || '').toLowerCase() === scope) &&
        (!emp || String(r.empirical_tier || '').toLowerCase() === emp) &&
        (!br || String(r.bridge_tier || '').toLowerCase() === br) &&
        (minScore < 0 || (Number(r.gut_pci_score) || 0) >= minScore) &&
        (!q || JSON.stringify(r).toLowerCase().includes(q))
      );
      matched.sort((a, b) => (Number(b.gut_pci_score) || 0) - (Number(a.gut_pci_score) || 0));
      return { total_rows: rows.length, matched_count: matched.length, rows: matched.slice(0, lim) };
    },
  },
  {
    name: 'physproof_bench_status',
    description:
      'Inspect the live PhysProof-Bench Anti-Goodhart 3-Axis AI-for-Physics Arena leaderboard (/bench-v1.json): Kernel Purity, Blind 3-Mode /lean-audit Survival, Dual-Kernel nanoda_lib + noetheron.wasm replay, solved targets per round, history of the waves, the Wave 2 ablation, Frontier obligations, and planted fake-green traps.',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['summary', 'leaderboard', 'duels', 'controls', 'surface', 'waves', 'all'], default: 'summary' },
        contestant: { type: 'string' },
        split: { type: 'string', enum: ['all', 'evolve', 'held_out'], default: 'all' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const doc = await fetchJson('/bench-v1.json');
      const section = String(args.section || 'summary').trim().toLowerCase();
      const cFilter = String(args.contestant || '').trim().toLowerCase();
      const sFilter = String(args.split || 'all').trim().toLowerCase();
      const board = (Array.isArray(doc?.leaderboard) ? doc.leaderboard : []).filter(
        (r) => !cFilter || String(r.contestant_id || '').toLowerCase() === cFilter || String(r.display_name || '').toLowerCase().includes(cFilter)
      );
      const duels = (Array.isArray(doc?.duel_matrix) ? doc.duel_matrix : []).filter(
        (r) => sFilter === 'all' || String(r.split || '').toLowerCase() === sFilter
      );
      const waves = Array.isArray(doc?.wave_history) ? doc.wave_history.map(({ duel_matrix: _dm, ...rest }) => rest) : [];
      if (section === 'all') return { ...doc, leaderboard: board, duel_matrix: duels };
      if (section === 'leaderboard') return { schema: doc?.schema, run_mode: doc?.run_mode, wave_id: doc?.wave_id, leaderboard: board };
      if (section === 'duels') return { schema: doc?.schema, split: sFilter, duel_matrix: duels };
      if (section === 'controls') return { schema: doc?.schema, planted_anti_goodhart_controls: doc?.planted_anti_goodhart_controls };
      if (section === 'surface') return { schema: doc?.schema, corpus_surface: doc?.corpus_surface, frontier_tier_meta: doc?.frontier_tier_meta, colab_verification: doc?.colab_verification };
      if (section === 'waves') return { schema: doc?.schema, wave_id: doc?.wave_id, wave_count: waves.length, wave_history: waves, ablation_summary: doc?.ablation_summary, frontier_tier_meta: doc?.frontier_tier_meta };
      return {
        schema: doc?.schema,
        wave_id: doc?.wave_id,
        run_mode: doc?.run_mode,
        kernel_authority: doc?.kernel_authority,
        trust_tier: doc?.trust_tier,
        colab_verification: doc?.colab_verification,
        corpus_surface: doc?.corpus_surface,
        frontier_tier_meta: doc?.frontier_tier_meta,
        ablation_summary: doc?.ablation_summary,
        wave_history_count: waves.length,
        wave_history: waves,
        planted_anti_goodhart_controls: doc?.planted_anti_goodhart_controls,
        leaderboard: board,
      };
    },
  },
  {
    name: 'physproof_audit_quality',
    description:
      'Inspect the 5-Pillar AI Proof Quality & Physical Reality ledger (/quality-ledger.json, kernel_authority == 0): corpus-wide PPL3 bits 12..15 pillar summary, per-module physical law / witness grounding / COPB bridge / statement-to-text fidelity receipts, flagship bridge comparisons, and unfolded signature telemetry.',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['summary', 'modules', 'bridges', 'calibration', 'all'], default: 'summary' },
        module: { type: 'string' },
        pillar: { type: 'string', enum: ['all', 'law', 'grounded', 'bridge', 'text', 'upgrade'], default: 'all' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const doc = await fetchJson('/quality-ledger.json');
      const section = String(args.section || 'summary').trim().toLowerCase();
      const modF = String(args.module || '').trim().toLowerCase();
      const pillarF = String(args.pillar || 'all').trim().toLowerCase();
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));
      const rawMods = Array.isArray(doc?.headlines) ? doc.headlines : Array.isArray(doc?.modules) ? doc.modules : [];
      const filteredMods = rawMods.filter((m) => {
        if (modF && !String(m.module || m.path || '').toLowerCase().includes(modF)) return false;
        const flags = Number(m.pq_flags ?? m.flags ?? 0);
        if (pillarF === 'law') return (flags & 4096) !== 0;
        if (pillarF === 'grounded') return (flags & 8192) !== 0;
        if (pillarF === 'bridge') return (flags & 16384) !== 0;
        if (pillarF === 'text') return (flags & 32768) !== 0;
        if (pillarF === 'upgrade') return (flags & 16384) === 0;
        return true;
      });
      if (section === 'all') return { ...doc, matched_modules: filteredMods.length, modules: filteredMods.slice(0, lim) };
      if (section === 'bridges') return { schema: doc?.schema, kernel_authority: 0, bridges: doc?.bridges || [] };
      if (section === 'calibration') return { schema: doc?.schema, kernel_authority: 0, calibration: doc?.calibration_schedule || doc?.calibration || null };
      if (section === 'modules') return { schema: doc?.schema, kernel_authority: 0, total_modules: rawMods.length, matched_modules: filteredMods.length, modules: filteredMods.slice(0, lim) };
      return { schema: doc?.schema, kernel_authority: 0, summary: doc?.summary || null, bridge_count: Array.isArray(doc?.bridges) ? doc.bridges.length : 0, matched_modules: filteredMods.length, sample_modules: filteredMods.slice(0, Math.min(lim, 12)) };
    },
  },
];

let registered = false;

export function registerWebMcpTools() {
  if (registered) return;
  try {
    const mc = navigator.modelContext || document.modelContext;
    if (!mc) return;
    registered = true;
    if (typeof mc.registerTool === 'function') {
      for (const tool of READONLY_TOOLS) {
        try {
          mc.registerTool(tool);
        } catch (_) {}
      }
    } else if (typeof mc.provideContext === 'function') {
      mc.provideContext({ tools: READONLY_TOOLS });
    }
  } catch (_) {}
}
