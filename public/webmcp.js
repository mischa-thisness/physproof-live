// Strictly read-only W3C WebMCP tool registration (lazy-loaded post-paint ONLY when navigator.modelContext exists)
// Zero cold-boot bytes for standard browsers; zero DOM or state mutation.

async function fetchJson(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

const READONLY_TOOLS = [
  {
    name: 'physproof_overview',
    description:
      'Return live multi-layer overview of PhysProof Live (Lean 4 corpus & Trust Surface, Silicon RTL, RISC-V OS, 79 nanoda_lib proofs, Epistemic Chronicle, Control Lab, Live Feeds, and Telemetry).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    async execute() {
      return fetchJson('/?format=json');
    },
  },
  {
    name: 'physproof_inspect_silicon',
    description: 'Return verified Silicon RTL manifest (/soc.json: kernel theorems, hardware mutants, ECP5 PPA, SiliconScopeLedger).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    async execute() {
      return fetchJson('/soc.json');
    },
  },
  {
    name: 'physproof_inspect_os',
    description: 'Return verified RISC-V rv64gc OS manifest (/lean-os.json: Stage-1/2/3 ROMs, QEMU UART outputs, security theorems).',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    async execute() {
      return fetchJson('/lean-os.json');
    },
  },
  {
    name: 'physproof_read_live_feed',
    description: 'Read recent forever append-only live feed events from LiveTraceRoom (rooms: main, lean-os, soc, control, engine, lab).',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', enum: ['main', 'lean-os', 'soc', 'control', 'engine', 'lab'], default: 'main' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    async execute(args = {}) {
      const room =
        args.room === 'lean-os' || args.room === 'soc' || args.room === 'control' || args.room === 'engine' || args.room === 'lab'
          ? args.room
          : 'main';
      const limit = Math.max(1, Math.min(100, Number(args.limit) || 30));
      return fetchJson(`/?log=live&room=${encodeURIComponent(room)}&limit=${limit}`);
    },
  },
  {
    name: 'physproof_read_telemetry',
    description: 'Read live Cloudflare edge, browser, and AI agent telemetry summary (/?log=telemetry-summary).',
    inputSchema: {
      type: 'object',
      properties: {
        include_sessions: { type: 'boolean', default: false },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 15 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
    async execute(args = {}) {
      const inc = args.include_sessions ? '1' : '0';
      const limit = Math.max(1, Math.min(50, Number(args.limit) || 15));
      return fetchJson(`/?log=telemetry-summary&include_sessions=${inc}&limit=${limit}`);
    },
  },
  {
    name: 'physproof_list_proofs',
    description: 'List all 79 kernel-verified lean4export v3.1.0 proof closures (/proofs.json) verified by Rust nanoda_lib.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    async execute() {
      return fetchJson('/proofs.json');
    },
  },
  {
    name: 'physproof_search',
    description: 'Unified live search across Lean PP-XXXX tags, scopes, kernel proofs, Silicon RTL, RISC-V OS, Chronicle, and live feeds.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords to search across all layers.' },
        limit: { type: 'integer', minimum: 1, maximum: 30, default: 12 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true },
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
    annotations: { readOnlyHint: true },
    async execute(args = {}) {
      const p = String(args.path || '').trim();
      const repo = String(args.repo || 'physproof').trim();
      return fetchJson(`/?src=${encodeURIComponent(p)}&repo=${encodeURIComponent(repo)}`);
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
