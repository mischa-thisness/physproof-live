// Strictly read-only W3C WebMCP tool registration (lazy-loaded post-paint ONLY when navigator.modelContext exists)
// Zero cold-boot bytes for standard browsers; zero DOM or state mutation; 1:1 tool-name parity with Remote MCP (/mcp).

async function fetchJson(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

const VALID_ROOMS = new Set(['main', 'lean-os', 'soc', 'lab', 'control', 'engine']);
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

const READONLY_TOOLS = [
  {
    name: 'physproof_overview',
    description:
      'Return live multi-layer overview of PhysProof Live (Lean 4 corpus & Trust Surface, Silicon RTL, RISC-V OS, 79 nanoda_lib proofs, Epistemic Chronicle, Control Lab, all 6 Live Feed rooms, and Telemetry).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/?format=json');
    },
  },
  {
    name: 'physproof_silicon_status',
    description: 'Return verified Silicon RTL manifest (/soc.json: kernel theorems, hardware mutants, ECP5 PPA, SiliconScopeLedger).',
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
    name: 'physproof_proofs_list',
    description: 'List all 79 kernel-verified lean4export v3.1.0 proof closures (/proofs.json) verified by Rust nanoda_lib.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute() {
      return fetchJson('/proofs.json');
    },
  },
  {
    name: 'physproof_search',
    description: 'Unified live search across Lean PP-XXXX tags, scopes, kernel proofs, Labs, Silicon RTL, RISC-V OS, Chronicle, and live feeds.',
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
      'Read raw Lean 4 mathematical physics theorems, Verilog RTL, Rust OS source, TRUST.md, or Deep Research Markdown monographs via the read-only source proxy.',
    inputSchema: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Repo-relative path ending in .lean, .v, .rs, .md, .yaml, .bib, .cff, or .txt.' },
        repo: { type: 'string', enum: ['physproof', 'system', 'live', 'forge'], default: 'physproof' },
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
