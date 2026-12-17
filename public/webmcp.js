// Strictly read-only W3C WebMCP tool registration (lazy-loaded post-paint ONLY when navigator.modelContext exists)
// Zero cold-boot bytes for standard browsers; zero DOM or state mutation; 16/16 1:1 tool-name & 17-repo enum parity with Remote MCP (/mcp).

import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  GLOSSARY_TRAILS,
  formatGlossaryProse,
  getGlossaryEntry,
  searchGlossary,
} from './glossary_data.js';
import {
  ALL_DOCS,
  PANEL_DOCS,
  REPO_SLUG,
  TRUST_CONTRACTS,
  lookupDocByToken,
  searchDocsCatalog,
} from './docs_data.js';

async function fetchJson(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

const VALID_ROOMS = new Set(['main', 'lean-os', 'soc', 'lab', 'control', 'engine']);
const ALLOWLISTED_REPOS = [
  'physproof', 'system', 'live', 'forge', 'metal', 'quantuminfo',
  'mathlib4', 'batteries', 'aesop', 'quote4', 'proofwidgets4',
  'import-graph', 'leansearchclient', 'plausible', 'lean4-cli',
  'lean4', 'tauceti', 'nanoda',
];
const LAB_ENDPOINTS = {
  bell: '/lab.json',
  pi: '/lab-pi.json',
  omnibus: '/lab-omnibus.json',
  zeta: '/lab-zeta.json',
  silicon: '/lab-silicon.json',
  quest: '/lab-quest.json',
  campaigns: '/lab-campaigns.json',
  v2: '/lab-v2.json',
};

export const READONLY_TOOLS = [
  {
    name: 'physproof_overview',
    description:
      'Return live multi-layer overview of PhysProof Live (Lean 4 corpus & Trust Surface, Silicon RTL, RISC-V OS, 103 nanoda_lib proofs, Epistemic Chronicle, Control Lab, all 6 Live Feed rooms, and Telemetry).',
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
    description: 'List all 85 kernel-verified lean4export v3.1.0 proof closures (/proofs.json: 46 PhysProof + 39 system incl. 6 pure-CIC_0 cmos0_*) verified by Rust nanoda_lib.',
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
    description: 'Return verified Silicon RTL & pure-CIC_0 CMOS0 manifest (/soc.json: kernel theorems, 17/17 hardware mutants, ECP5 PPA, 14-entry SiliconScopeLedger SOC-001..SOC-014).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/soc.json');
    },
  },
  {
    name: 'physproof_os_status',
    description: 'Return verified RISC-V rv64gc OS manifest (/lean-os.json: Stage-1/2/3 ROMs, QEMU UART outputs, security theorems).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/lean-os.json');
    },
  },
  {
    name: 'physproof_chronicle',
    description: 'Return compiler-verified Epistemic Chronicle milestones, 4x5 E×B frontier matrix, L6→L0 threads, and optional longitudinal history (/chronicle.json, /history.json).',
    inputSchema: {
      type: 'object',
      properties: {
        include_history: { type: 'boolean', default: true },
        milestone_id: { type: 'string' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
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
        kind: { type: 'string', enum: ['thinking', 'tool', 'lean', 'status'] },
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
    description: 'Unified live search across Lean PP-XXXX tags, scopes, 85 kernel proofs, Labs, Silicon RTL, RISC-V OS, Chronicle, and live feeds.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords to search across all layers.' },
        limit: { type: 'integer', minimum: 1, maximum: 30, default: 12 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const q = String(args.query || '').trim();
      const limit = Math.max(1, Math.min(30, Number(args.limit) || 12));
      return fetchJson(`/.well-known/search?q=${encodeURIComponent(q)}&limit=${limit}&format=json`);
    },
  },
  {
    name: 'physproof_read_source',
    description:
      'Read raw Lean 4 mathematical physics theorems, upstream Mathlib/Lean4 sources, Verilog RTL, Rust OS & Verified Metal source, TRUST.md, or Deep Research Markdown monographs across all 18 allowlisted repositories via the read-only source proxy.',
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
    description: 'Inspect any of the 8 Experimental & Mathematical Physics Lab manifests (bell, pi, omnibus, zeta, silicon, quest, campaigns, v2).',
    inputSchema: {
      type: 'object',
      properties: {
        suite: { type: 'string', enum: ['bell', 'pi', 'omnibus', 'zeta', 'silicon', 'quest', 'campaigns', 'v2'], default: 'v2' },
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
    description: 'Inspect the Track 5B Q4.11 Neural ZOH Duffing control certificate (/control-cert.json).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/control-cert.json');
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
    description: 'Inspect compiler-verified Lean 4 module dependency graph metrics & network audit (/env-manifest.json).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/env-manifest.json');
    },
  },
  {
    name: 'physproof_glossary',
    description:
      'Search, look up, or traverse the 119-entry single-source PhysProof glossary across 7 domains, including acyclic prereqs/next DAG edges, 3 guided curriculum trails, verifyProof keys, and mutant/audit receipts.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        query: { type: 'string' },
        category: { type: 'string', enum: ['all', 'lean', 'epistemic', 'empirical', 'physics', 'os', 'silicon', 'observatory'], default: 'all' },
        trail: { type: 'string' },
        include_dag: { type: 'boolean', default: true },
        limit: { type: 'integer', minimum: 1, maximum: 119, default: 20 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const includeDag = args.include_dag !== false;
      const lim = Math.max(1, Math.min(119, Number(args.limit) || 20));
      const fmt = (e) => ({
        id: e.id,
        term: formatGlossaryProse(e.term),
        cat: e.cat,
        aliases: e.aliases,
        tech: formatGlossaryProse(e.tech),
        intuition: formatGlossaryProse(e.intuition),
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
      'Search and filter all 5-repo documentation across PhysProof, physproof-system, physproof-live, physproof-forge, and archival lean-quantum-info (all docs/**/*.md, all 5 TRUST.md contracts, CNL-*, DR-*, and panel mappings).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        token: { type: 'string' },
        repo: { type: 'string', enum: ['physproof', 'system', 'live', 'forge', 'quantuminfo'] },
        kind: { type: 'string', enum: ['cnl', 'dr', 'spec', 'audit', 'idx', 'trust'] },
        panel: { type: 'string', enum: ['index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'engine', 'verify', 'live', 'telemetry'] },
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
        limit: Math.max(1, Math.min(100, Number(args.limit) || 30)),
      });
      return { total_docs: ALL_DOCS.length, repos: Object.keys(REPO_SLUG), panels: Object.keys(PANEL_DOCS), matched_count: matched.length, docs: matched.map(hydrate), ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrate) } : {}) };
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
