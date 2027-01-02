// Strictly read-only W3C WebMCP tool registration (lazy-loaded post-paint ONLY when navigator.modelContext exists)
// Zero cold-boot bytes for standard browsers; zero DOM or state mutation; 23/23 1:1 tool-name, parameter-schema, & 17-repo enum parity with Remote MCP (/mcp).

const [
  { COUNTS },
  { GLOSSARY_CATEGORIES, GLOSSARY_ENTRIES, GLOSSARY_TRAILS, formatGlossaryProse, getGlossaryEntry, glossaryMetrics, searchGlossary },
  { ALL_DOCS, PANEL_DOCS, REPO_SLUG, TRUST_CONTRACTS, lookupDocByToken, searchDocsCatalog },
  { ALIASES: LAB_CARD_ALIASES, CARDS: LAB_CARDS, GRADE: LAB_CARD_GRADE, STATUS: LAB_CARD_STATUS, THEMES: LAB_CARD_THEMES },
  { ALL_PAPERS, PAPER_PLACES, paperAt },
  { PILLAR_CATALOG, STACK_GRADES, summarizePillars },
] = await Promise.all([
  import(`./counts_generated.js${new URL(import.meta.url).search}`),
  import(`./glossary_data.js${new URL(import.meta.url).search}`),
  import(`./docs_data.js${new URL(import.meta.url).search}`),
  import(`./lab_cards.js${new URL(import.meta.url).search}`),
  import(`./papers.js${new URL(import.meta.url).search}`),
  import(`./pillars_popover.js${new URL(import.meta.url).search}`),
]);

async function fetchJson(path) {
  const res = await fetch(path, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
}

const VALID_ROOMS = new Set(['main', 'lean-os', 'soc', 'lab', 'control', 'engine']);
const ALL_ROOMS = ['main', 'lean-os', 'soc', 'lab', 'control', 'engine'];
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
  magic: '/lab-magic.json',
  ym: '/lab-ym.json',
  chain: '/lab-chain.json',
  exhibits: '/exhibits.json',
};
const LAB_ARRAY_FIELDS = {
  omnibus: ['predictions', 'refutations', 'bands', 'raw_discharges'],
  pi: ['rungs', 'dispatches', 'bbp_checkpoints'],
  zeta: ['stages', 'dispatches', 'rh_gates', 'strogatz_atlas'],
  silicon: ['mutants', 'energy_ladder', 'dispatches'],
  quest: ['waves', 'solved', 'blockers', 'discoveries', 'entries'],
  sweep: ['canaries', 'frames'],
  campaigns: ['campaigns', 'bridges', 'raw_e4_discharges'],
  v2: ['lenses', 'campaign_cards', 'bridge_cards'],
  bell: ['pp_tags', 'negative_controls'],
  magic: ['lean_modules', 'peres_mermin_e3_benchmarks', 'certificates', 'tamper_mutants'],
  ym: ['mutants', 'closures', 'tamper_mutants'],
  chain: ['links', 'joints'],
  exhibits: ['exhibits'],
};

function buildLabCatalog() {
  const themes = LAB_CARD_THEMES.map(([name, keys]) => ({ name, keys: [...keys] }));
  const cards = LAB_CARD_THEMES.flatMap(([theme, keys]) =>
    keys
      .filter((k) => Object.prototype.hasOwnProperty.call(LAB_CARDS, k))
      .map((key) => {
        const [title, formula, result, tone, status, grade, facts] = LAB_CARDS[key];
        const st = LAB_CARD_STATUS[status];
        return {
          key,
          theme,
          title,
          formula,
          result,
          tone,
          status,
          status_label: st ? st[0] : '',
          grade: grade || null,
          grade_label: grade && LAB_CARD_GRADE[grade] ? LAB_CARD_GRADE[grade] : null,
          facts,
          view_url: `/#lab/${key}`,
        };
      })
  );
  return {
    total_cards: cards.length,
    themes_count: themes.length,
    themes,
    cards,
    status_legend: Object.fromEntries(
      Object.entries(LAB_CARD_STATUS).map(([k, [label, tone, tech, plain]]) => [k, { label, tone, tech, plain }])
    ),
    grade_legend: LAB_CARD_GRADE,
    aliases: LAB_CARD_ALIASES,
  };
}

function buildPapersCatalog() {
  return {
    count: ALL_PAPERS.length,
    papers: ALL_PAPERS.map((p) => ({
      ...p,
      pdf_url: p.pdf,
      zip_url: p.zip,
      proxy_url: `/?src=${encodeURIComponent(p.docPath)}&repo=live`,
    })),
    places: PAPER_PLACES.map((place) => {
      const hit = paperAt(place);
      return { place, paper_title: hit?.title ?? null, doi: hit?.doi ?? null, pdf_url: hit?.pdf ?? null, why: hit?.why ?? null };
    }),
  };
}

function computeWhoIsAtWork(events = [], builds = [], nowMs = Date.now()) {
  const agentOf = (model) => (/claude/i.test(String(model || '')) ? 'Claude' : /gemini|antigravity/i.test(String(model || '')) ? 'Gemini' : '');
  const steps = new Map();
  for (const ev of events) {
    const name = agentOf(ev?.model);
    const ts = Number(ev?.ts) || 0;
    if (!name || ts <= 0) continue;
    const prev = steps.get(name);
    if (!prev || ts >= prev.ts) steps.set(name, { ts });
  }
  const runningByAgent = new Map();
  let anyRunning = false;
  for (const b of builds) {
    const st = String(b?.status || '').toLowerCase();
    const last = Number(b?.updated_at || b?.started_at || 0);
    if (st === 'running' && last > 0 && nowMs - last < 5 * 60 * 1000) {
      anyRunning = true;
      const name = agentOf(b?.model || b?.host?.model);
      if (name) runningByAgent.set(name, (runningByAgent.get(name) || 0) + 1);
    }
  }
  const names = new Set([...steps.keys(), ...runningByAgent.keys()]);
  const agents = [...names]
    .map((name) => {
      const lastTs = steps.get(name)?.ts || 0;
      const running = runningByAgent.get(name) || 0;
      const ageMs = lastTs > 0 ? Math.max(0, nowMs - lastTs) : null;
      const isActive = running > 0 || (ageMs !== null && ageMs <= 10 * 60 * 1000);
      return { name, is_active: isActive, running_builds: running, last_ts: lastTs, age_ms: ageMs };
    })
    .sort((a, b) => Number(b.is_active) - Number(a.is_active) || (a.age_ms ?? Infinity) - (b.age_ms ?? Infinity));
  return { agents, quiet_ms: agents.length && !agents[0].is_active && !anyRunning ? (agents[0].age_ms ?? 0) : 0 };
}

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
      'Search permanent PP-XXXX tags, HeadlineScopeLedger grades, PermanentSorryRegistry, per-area Layer-2/3 dossier shards (/tags.json, /dossier-<area>.json), plain-English texts (/plain-<area>.json), module pictures (/live-pictures.json), and the 9-pillar Depth & Pillars breakdown.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        tag: { type: 'string' },
        area: { type: 'string' },
        include_env_summary: { type: 'boolean' },
        include_plain: { type: 'boolean' },
        include_pictures: { type: 'boolean' },
        include_pillars: { type: 'boolean' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const out = {};
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));
      const q = String(args.query || '').trim().toLowerCase();
      const tagRaw = String(args.tag || '').trim().toUpperCase();
      const area = typeof args.area === 'string' && args.area.trim()
        ? args.area.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
        : '';

      const [dossier, plainShard, tags, proofsForPillars, pictures, envDoc] = await Promise.all([
        area ? fetchJson(`/dossier-${encodeURIComponent(area)}.json`) : Promise.resolve(null),
        area && args.include_plain ? fetchJson(`/plain-${encodeURIComponent(area)}.json`).catch(() => null) : Promise.resolve(null),
        fetchJson('/tags.json'),
        args.include_pillars ? fetchJson('/proofs.json').catch(() => null) : Promise.resolve(null),
        args.include_pictures ? fetchJson('/live-pictures.json').catch(() => null) : Promise.resolve(null),
        args.include_env_summary ? fetchJson('/env-manifest.json').catch(() => null) : Promise.resolve(null),
      ]);

      if (dossier) {
        const mods = dossier.modules || {};
        const entries = Object.entries(mods).filter(
          ([k, v]) => !q || k.toLowerCase().includes(q) || JSON.stringify(v).toLowerCase().includes(q)
        );
        out.dossier_area = area;
        out.total_area_modules = Object.keys(mods).length;
        const sliced = entries.slice(0, lim);
        out.matched_modules = Object.fromEntries(sliced);
        if (args.include_plain) {
          const pMods = plainShard?.modules || {};
          const matchedPlain = {};
          for (const [k] of sliced) {
            if (Object.prototype.hasOwnProperty.call(pMods, k)) matchedPlain[k] = pMods[k];
          }
          out.plain_texts = { area, matched_count: Object.keys(matchedPlain).length, modules: matchedPlain, url: `/plain-${area}.json` };
        }
      }

      const tagList = Array.isArray(tags?.tags) ? tags.tags : Object.entries(tags?.tags || {}).map(([id, v]) => ({ id, ...v }));
      const scopeList = Array.isArray(tags?.scopes) ? tags.scopes : Object.entries(tags?.scopes || {}).map(([module, v]) => ({ module, ...v }));
      out.head_sha = tags?.head_sha || null;
      out.scope_counts = tags?.scope_counts || null;
      out.tags_total = tagList.length;
      if (tagRaw) {
        out.tag_match = tagList.find((t) => String(t.id || '').toUpperCase() === tagRaw) || null;
      } else {
        out.tags = tagList.filter((t) => !q || JSON.stringify(t).toLowerCase().includes(q)).slice(0, lim);
      }
      out.scopes_total = scopeList.length;
      out.scopes = scopeList.filter((s) => !q || JSON.stringify(s).toLowerCase().includes(q)).slice(0, lim);

      if (args.include_pictures && pictures) {
        const picEntries = Object.entries(pictures).filter(([k, v]) => {
          if (area && !k.toLowerCase().includes(`.${area}.`) && !k.toLowerCase().startsWith(`physproof.${area}`)) return false;
          return !q || k.toLowerCase().includes(q) || JSON.stringify(v).toLowerCase().includes(q);
        });
        out.pictures = { total: Object.keys(pictures).length, matched_count: picEntries.length, modules: Object.fromEntries(picEntries.slice(0, lim)), url: '/live-pictures.json' };
      }
      if (args.include_pillars) {
        out.pillars = { catalog: PILLAR_CATALOG, grades: STACK_GRADES, summary: summarizePillars(tags, proofsForPillars) };
      }
      if (args.include_env_summary && envDoc) {
        const mm = envDoc.moduleMetrics;
        out.env_manifest_summary = {
          schema: envDoc.schema,
          head_sha: envDoc.head_sha,
          toolchain: envDoc.toolchain,
          modules_count: mm ? Object.keys(mm).length : Array.isArray(envDoc.modules) ? envDoc.modules.length : null,
          headline_scopes_count: Array.isArray(envDoc.headlineScopes) ? envDoc.headlineScopes.length : null,
          permanent_sorry_count: Array.isArray(envDoc.permanentSorryModules) ? envDoc.permanentSorryModules.length : null,
        };
      }
      return out;
    },
  },
  {
    name: 'physproof_proofs_list',
    description: `List all ${COUNTS.proofs_total} kernel-verified lean4export v3.1.0 proof closures (/proofs.json: ${COUNTS.proofs_physproof} PhysProof + ${COUNTS.proofs_system} system incl. 6 pure-CIC_0 cmos0_*) verified by Rust nanoda_lib, with optional per-checker attestations (/proof-checks.json).`,
    inputSchema: {
      type: 'object',
      properties: {
        repo: { type: 'string' },
        query: { type: 'string' },
        include_checks: { type: 'boolean', default: false },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const includeChecks = Boolean(args.include_checks);
      const [data, checksDoc] = await Promise.all([
        fetchJson('/proofs.json'),
        includeChecks ? fetchJson('/proof-checks.json').catch(() => null) : Promise.resolve(null),
      ]);
      const q = String(args.query || '').trim().toLowerCase();
      const r = String(args.repo || '').trim().toLowerCase();
      const repoLib = r.replace(/[^a-z0-9]/g, '');
      const checkFiles = checksDoc?.files || {};
      const proofs = (data?.proofs || [])
        .filter((p) => {
          const lib = String(p.module || '').split('.')[0].toLowerCase();
          if (repoLib === 'physproofsystem' || repoLib === 'system') {
            if (lib === 'physproof') return false;
          } else if (/^physproof(isa|os|soc)?$/.test(repoLib)) {
            if (lib !== repoLib) return false;
          } else if (r && !`${p.tier || ''} ${p.module || ''} ${p.key || ''}`.toLowerCase().includes(r)) {
            return false;
          }
          if (q && !JSON.stringify(p).toLowerCase().includes(q)) return false;
          return true;
        })
        .map((p) => {
          const k = String(p.key || '');
          return {
            ...p,
            download_url: `/proof-${k}.ndjson.gz`,
            ...(includeChecks ? { checks: Object.prototype.hasOwnProperty.call(checkFiles, k) ? checkFiles[k] : null } : {}),
          };
        });
      return {
        engine: data?.engine,
        exporter: data?.exporter,
        total: proofs.length,
        proofs,
        ...(includeChecks ? { checkers: checksDoc?.checkers ?? null, proof_checks_url: '/proof-checks.json' } : {}),
      };
    },
  },
  {
    name: 'physproof_silicon_status',
    description: 'Return formally modelled Silicon RTL & pure-CIC_0 CMOS0 manifest (/soc.json: kernel theorems, 21/21 hardware mutants, ECP5 PPA, 15-entry SiliconScopeLedger SOC-001..SOC-015, theorem_to_silicon_chain, and linked processor preprint).',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['summary', 'mutants', 'eda', 'ledger', 'pareto', 'chain', 'cmos', 'all'], default: 'summary' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const soc = await fetchJson('/soc.json');
      const section = String(args.section || 'summary').trim().toLowerCase();
      const paper = paperAt('soc');
      if (section === 'all') return { ...soc, paper };
      if (section === 'mutants') return { mutant_kill_feed: soc.mutant_kill_feed };
      if (section === 'eda') return { eda: soc.eda, emitted_rtl: soc.emitted_rtl };
      if (section === 'ledger') return { silicon_scope_ledger: soc.silicon_scope_ledger };
      if (section === 'pareto') return { pareto_frontier: soc.pareto_frontier };
      if (section === 'chain') return { theorem_to_silicon_chain: soc.theorem_to_silicon_chain ?? [] };
      if (section === 'cmos') {
        return { cmos0: soc.cmos0 ?? null, cmos_bridge: soc.cmos_bridge ?? null, sky130: soc.sky130 ?? null, sky130_stdcell_summary: soc.sky130_stdcell_summary ?? null };
      }
      return {
        version: soc.version,
        repo: soc.repo,
        head_sha: soc.head_sha,
        isa_target: soc.isa_target,
        axiom_audit: soc.axiom_audit,
        mutant_kill_feed: soc.mutant_kill_feed,
        eda: soc.eda,
        silicon_scope_ledger_count: Array.isArray(soc.silicon_scope_ledger) ? soc.silicon_scope_ledger.length : 0,
        theorem_to_silicon_chain_count: Array.isArray(soc.theorem_to_silicon_chain) ? soc.theorem_to_silicon_chain.length : 0,
        paper,
        full_url: '/soc.json',
      };
    },
  },
  {
    name: 'physproof_os_status',
    description: 'Return formally modelled RISC-V rv64gc OS manifest (/lean-os.json: Stage-1/2/3 ROMs, QEMU UART outputs, security theorems, and linked processor preprint).',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['summary', 'roms', 'theorems', 'superopt', 'all'], default: 'summary' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const os = await fetchJson('/lean-os.json');
      const section = String(args.section || 'summary').trim().toLowerCase();
      const paper = paperAt('os');
      if (section === 'all') return { ...os, paper };
      if (section === 'roms') return { roms: os.roms };
      if (section === 'theorems') return { security_theorems: os.security_theorems };
      if (section === 'superopt') return { superopt_trace: os.superopt_trace };
      return {
        stage: os.stage,
        repo: os.repo,
        lean_version: os.lean_version,
        axioms: os.axioms,
        sorrys: os.sorrys,
        qemu_uart: os.qemu_uart,
        qemu_stage3_uart: os.qemu_stage3_uart,
        security_theorems_count: Array.isArray(os.security_theorems) ? os.security_theorems.length : 0,
        paper,
        full_url: '/lean-os.json',
      };
    },
  },
  {
    name: 'physproof_chronicle',
    description: 'Return compiler-verified Epistemic Chronicle milestones, pre-merge /lean-audit catches, 4x5 E×B frontier matrix, L6→L0 threads, optional longitudinal history, or since-filtered metric deltas (/chronicle.json, /history.json, /changes.json).',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['all', 'summary', 'milestones', 'catches', 'threads', 'matrix'], default: 'all' },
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
      const section = String(args.section || 'all').trim().toLowerCase();
      const [chronicle, history] = await Promise.all([
        fetchJson('/chronicle.json'),
        args.include_history !== false && section === 'all' ? fetchJson('/history.json') : Promise.resolve(null),
      ]);
      const mid = String(args.milestone_id || '').trim();
      if (mid && Array.isArray(chronicle?.milestones)) {
        return { milestone: chronicle.milestones.find((m) => m.id === mid) || null };
      }
      if (section === 'milestones') return { milestones: chronicle?.milestones ?? [], full_url: '/chronicle.json' };
      if (section === 'catches') return { audit_catches: chronicle?.audit_catches ?? [], full_url: '/chronicle.json' };
      if (section === 'threads') return { vertical_threads: chronicle?.vertical_threads ?? [], full_url: '/chronicle.json' };
      if (section === 'matrix') return { eb_matrix: chronicle?.eb_matrix ?? null, full_url: '/chronicle.json' };
      if (section === 'summary') {
        return {
          head: chronicle?.head ?? null,
          eb_matrix_counts: chronicle?.eb_matrix?.counts ?? null,
          milestones_count: Array.isArray(chronicle?.milestones) ? chronicle.milestones.length : 0,
          audit_catches_count: Array.isArray(chronicle?.audit_catches) ? chronicle.audit_catches.length : 0,
          vertical_threads_count: Array.isArray(chronicle?.vertical_threads) ? chronicle.vertical_threads.length : 0,
          open_expeditions_count: Array.isArray(chronicle?.open_expeditions) ? chronicle.open_expeditions.length : 0,
          full_url: '/chronicle.json',
        };
      }
      return { chronicle, history };
    },
  },
  {
    name: 'physproof_live_feed',
    description:
      'Read forever append-only live feed events, who_is_at_work activity, optional curated TOP stories & journal cards (/live-stories.json, /live-journal.json), and Colab builds across all 6 rooms or merged across "all".',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine', 'all'], default: 'main' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 40 },
        after_seq: { type: 'integer', minimum: 0 },
        before_seq: { type: 'integer', minimum: 1 },
        kind: { type: 'string', enum: ['thinking', 'tool', 'lean', 'status', 'dispatch'] },
        module: { type: 'string' },
        query: { type: 'string' },
        since_ts: { type: 'integer', minimum: 0 },
        include_builds: { type: 'boolean', default: true },
        include_stories: { type: 'boolean', default: false },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const room = args.room === undefined ? 'main' : String(args.room);
      if (room !== 'all' && !VALID_ROOMS.has(room)) throw new Error(`invalid_room:${room}`);
      const limit = Math.max(1, Math.min(200, Number(args.limit) || 40));
      const qLow = String(args.query || '').trim().toLowerCase();

      const buildQs = (rm, lim) => {
        const qs = new URLSearchParams({ log: 'live', room: rm, limit: String(lim) });
        if (typeof args.after_seq === 'number') qs.set('after_seq', String(args.after_seq));
        if (typeof args.before_seq === 'number') qs.set('before_seq', String(args.before_seq));
        if (typeof args.kind === 'string' && args.kind) qs.set('kind', args.kind);
        if (typeof args.module === 'string' && args.module) qs.set('module', args.module);
        if (typeof args.query === 'string' && args.query) qs.set('q', args.query);
        if (typeof args.since_ts === 'number' && args.since_ts > 0) qs.set('since_ts', String(Math.floor(args.since_ts)));
        return qs;
      };

      const loadStories = async () => {
        if (!args.include_stories) return {};
        const [storiesDoc, journalDoc] = await Promise.all([
          fetchJson('/live-stories.json').catch(() => null),
          fetchJson('/live-journal.json').catch(() => null),
        ]);
        const stories = (storiesDoc?.stories || []).filter((s) => !qLow || JSON.stringify(s).toLowerCase().includes(qLow));
        const cards = (journalDoc?.entries || []).filter((e) => !qLow || JSON.stringify(e).toLowerCase().includes(qLow));
        return {
          top_stories: { through: storiesDoc?.through ?? null, total: stories.length, items: stories.slice(0, limit), url: '/live-stories.json' },
          journal_cards: { total: cards.length, items: cards.slice(0, limit), url: '/live-journal.json' },
        };
      };

      if (room === 'all') {
        const perLim = Math.min(limit, 60);
        const [pages, storiesBlock] = await Promise.all([
          Promise.all(ALL_ROOMS.map((rm) => fetchJson(`/?${buildQs(rm, perLim).toString()}`).catch(() => ({ room: rm, events: [] })))),
          loadStories(),
        ]);
        const merged = [];
        for (const p of pages) {
          for (const ev of p?.events || []) merged.push({ room: p.room, ...ev });
        }
        merged.sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0) || (Number(a.seq) || 0) - (Number(b.seq) || 0));
        return {
          room: 'all',
          who_is_at_work: computeWhoIsAtWork(merged, []),
          events: merged.slice(-limit),
          ...storiesBlock,
          sse_stream_url: '/?log=live&room=main&format=sse',
          ndjson_export_url: '/?log=live&room=main&format=ndjson',
        };
      }

      const [page, buildsDoc, storiesBlock] = await Promise.all([
        fetchJson(`/?${buildQs(room, limit).toString()}`),
        args.include_builds !== false ? fetchJson(`/?log=builds&room=${encodeURIComponent(room)}&limit=15`).catch(() => null) : Promise.resolve(null),
        loadStories(),
      ]);
      const recentBuilds = Array.isArray(buildsDoc?.runs) ? buildsDoc.runs.slice(0, 15) : [];
      return {
        ...page,
        who_is_at_work: computeWhoIsAtWork(page?.events || [], recentBuilds),
        ...(args.include_builds !== false ? { recent_builds: recentBuilds } : {}),
        ...storiesBlock,
        sse_stream_url: `/?log=live&room=${room}&format=sse`,
        ndjson_export_url: `/?log=live&room=${room}&format=ndjson`,
      };
    },
  },
  {
    name: 'physproof_telemetry',
    description: 'Read live Cloudflare edge, browser, and AI agent telemetry summary (/?log=telemetry-summary) with optional recent sessions or events.',
    inputSchema: {
      type: 'object',
      properties: {
        include_sessions: { type: 'boolean', default: false },
        include_events: { type: 'boolean', default: false },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const incS = args.include_sessions ? '1' : '0';
      const incE = args.include_events ? '1' : '0';
      const limit = Math.max(1, Math.min(100, Number(args.limit) || 25));
      return fetchJson(`/?log=telemetry-summary&include_sessions=${incS}&include_events=${incE}&limit=${limit}`);
    },
  },
  {
    name: 'physproof_search',
    description: `Unified live search across Lean module names & dossier summaries, PP-XXXX tags, scopes, ${COUNTS.proofs_total} kernel proofs, Labs, Exhibits, Tours, Preprints, Silicon RTL, RISC-V OS, Chronicle, indexed Docs, live feeds, and optionally vendored modules (/vendor.bin).`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords or natural-language question to search across all layers.' },
        include_vendor: { type: 'boolean', default: false },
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
      const allowed = new Set(['query', 'include_vendor', 'limit']);
      const unknown = Object.keys(args).filter((k) => !allowed.has(k));
      if (unknown.length) {
        throw new Error(`invalid_arguments: Unknown argument(s): ${unknown.join(', ')} (expected: query, include_vendor, limit)`);
      }
      if (typeof args.query !== 'string' || !args.query.trim()) {
        throw new Error('invalid_arguments: Missing or empty required string argument "query"');
      }
      const q = args.query.trim();
      const limit = Math.max(1, Math.min(40, Number(args.limit) || 12));
      const iv = args.include_vendor ? '&include_vendor=1' : '';
      return fetchJson(`/.well-known/search?q=${encodeURIComponent(q)}&limit=${limit}${iv}&format=json`);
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
        ref: { type: 'string', default: 'main' },
        start_line: { type: 'integer', minimum: 1 },
        end_line: { type: 'integer', minimum: 1 },
      },
      required: ['path'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const p = String(args.path || '').trim();
      const repo = String(args.repo || 'physproof').trim();
      const qs = new URLSearchParams({ src: p, repo });
      if (typeof args.ref === 'string' && args.ref.trim() && args.ref.trim() !== 'main') qs.set('sha', args.ref.trim());
      const doc = await fetchJson(`/?${qs.toString()}`);
      if (typeof doc?.content === 'string' && (args.start_line !== undefined || args.end_line !== undefined)) {
        const lines = doc.content.split('\n');
        const total = lines.length;
        const s = typeof args.start_line === 'number' ? Math.max(1, Math.min(total || 1, Math.floor(args.start_line))) : 1;
        const e = typeof args.end_line === 'number' ? Math.max(s, Math.min(total || 1, Math.floor(args.end_line))) : total;
        return { ...doc, total_lines: total, start_line: s, end_line: e, content: lines.slice(s - 1, e).join('\n') };
      }
      return doc;
    },
  },
  {
    name: 'physproof_lab_query',
    description: 'Inspect and filter the PhysProof Lab JSON manifests (bell, pi, omnibus, zeta, silicon, quest, sweep, campaigns, v2, magic, ym, chain, exhibits) plus the complete #lab/all card catalog ("catalog") and rollup ("summary").',
    inputSchema: {
      type: 'object',
      properties: {
        suite: {
          type: 'string',
          enum: ['summary', 'catalog', 'omnibus', 'pi', 'zeta', 'silicon', 'quest', 'sweep', 'bell', 'campaigns', 'v2', 'magic', 'ym', 'chain', 'exhibits'],
          default: 'summary',
        },
        section: { type: 'string' },
        query: { type: 'string' },
        domain: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const suite = String(args.suite || 'summary').trim().toLowerCase();
      const q = String(args.query || '').trim().toLowerCase();
      const dom = String(args.domain || '').trim().toLowerCase();
      const sec = String(args.section || '').trim().toLowerCase();
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));

      if (suite === 'catalog') {
        const cat = buildLabCatalog();
        const filtered = cat.cards.filter((c) => {
          if (sec && sec !== 'all' && c.status.toLowerCase() !== sec && !c.theme.toLowerCase().includes(sec)) return false;
          if (dom && !c.theme.toLowerCase().includes(dom)) return false;
          if (q && !JSON.stringify(c).toLowerCase().includes(q)) return false;
          return true;
        });
        return { suite: 'catalog', ...cat, matched_count: filtered.length, cards: filtered.slice(0, lim) };
      }

      if (suite === 'summary') {
        const entries = await Promise.all(
          Object.entries(LAB_ENDPOINTS).map(async ([k, ep]) => {
            const d = await fetchJson(ep).catch(() => null);
            return [k, d ? { title: d.title || k, url: ep, counts: d.counts ?? undefined } : { url: ep, unavailable: true }];
          })
        );
        return {
          suite: 'summary',
          catalog_cards_count: Object.keys(LAB_CARDS).length,
          catalog_themes_count: LAB_CARD_THEMES.length,
          suites: Object.fromEntries(entries),
        };
      }

      const ep = LAB_ENDPOINTS[suite];
      if (!ep) throw new Error(`invalid_lab_suite:${suite}`);
      const doc = await fetchJson(ep);
      if (!sec && !q && !dom && args.limit === undefined) return doc;
      const fields = LAB_ARRAY_FIELDS[suite] || [];
      if (sec && sec !== 'all' && !fields.includes(sec)) {
        throw new Error(`invalid_lab_section:${sec}; valid sections for ${suite}: all, ${fields.join(', ')}`);
      }
      const out = { suite, title: doc?.title || suite, full_url: ep };
      for (const f of sec && sec !== 'all' ? [sec] : fields) {
        const raw = doc?.[f];
        const list = Array.isArray(raw)
          ? raw
          : raw && typeof raw === 'object'
            ? Object.entries(raw).map(([id, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? { id, ...v } : { id, value: v }))
            : null;
        if (!list) continue;
        const matched = list.filter((item) => {
          if (dom && !String(item?.dom || item?.domain || item?.pillar || item?.track || '').toLowerCase().includes(dom)) return false;
          if (q && !JSON.stringify(item).toLowerCase().includes(q)) return false;
          return true;
        });
        out[f] = { total: list.length, matched: matched.length, items: matched.slice(0, lim) };
      }
      return out;
    },
  },
  {
    name: 'physproof_control_status',
    description: 'Inspect the Track 5B Q4.11 Neural ZOH Duffing control certificate (/control-cert.json), 5-system Phase-2 RV64IM controller bundle (/phase2-controllers.json), Split-K empirical benchmarks (/splitk-empirical.json), and room=control status.',
    inputSchema: {
      type: 'object',
      properties: {
        include_cells: { type: 'boolean', default: false },
        cell_limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
        include_phase2: { type: 'boolean', default: true },
        include_splitk: { type: 'boolean', default: true },
        system: { type: 'string', enum: ['quadrotor6d', 'symplectic4d', 'lindblad2q4d', 'acrobot_hybrid4d', 'toffoli3q6d'] },
        include_live_room: { type: 'boolean', default: true },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const includeCells = Boolean(args.include_cells);
      const cellLim = Math.max(1, Math.min(100, Number(args.cell_limit) || 25));
      const [cert, phase2, splitk, statusDoc] = await Promise.all([
        fetchJson('/control-cert.json'),
        args.include_phase2 !== false || args.system ? fetchJson('/phase2-controllers.json').catch(() => null) : Promise.resolve(null),
        args.include_splitk !== false ? fetchJson('/splitk-empirical.json').catch(() => null) : Promise.resolve(null),
        args.include_live_room !== false ? fetchJson('/?log=status').catch(() => null) : Promise.resolve(null),
      ]);
      const { cells: rawCells, ...certRest } = cert || {};
      const cells = Array.isArray(rawCells) ? rawCells : [];
      const out = {
        ...certRest,
        leaves_count: cert?.leaves_count ?? cells.length,
        ...(includeCells ? { cells_total: cells.length, cells: cells.slice(0, cellLim) } : {}),
        ...(splitk ? { splitk_empirical: splitk } : {}),
        ...(statusDoc?.rooms?.control ? { live_room: statusDoc.rooms.control } : {}),
        full_url: '/control-cert.json',
        phase2_url: '/phase2-controllers.json',
        splitk_url: '/splitk-empirical.json',
      };
      if (typeof args.system === 'string' && args.system && phase2?.systems) {
        out.phase2_controllers = { system_id: args.system, system: phase2.systems[args.system] || null, available_systems: Object.keys(phase2.systems) };
      } else if (phase2) {
        out.phase2_controllers = phase2;
      }
      return out;
    },
  },
  {
    name: 'physproof_build_profile',
    description: 'Inspect Colab & Lean build profile telemetry for a room (latest or specific run_id) with module sorting and optional resource samples.',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine'], default: 'main' },
        run_id: { type: 'string' },
        sort_modules: { type: 'string', enum: ['order', 'elapsed_ms', 'elab_ms', 'kernel_ms', 'heartbeats'], default: 'elapsed_ms' },
        module_limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        include_samples: { type: 'boolean', default: false },
        sample_limit: { type: 'integer', minimum: 1, maximum: 200, default: 60 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const room = args.room === undefined ? 'main' : String(args.room);
      if (!VALID_ROOMS.has(room)) throw new Error(`invalid_room:${room}`);
      const qs = new URLSearchParams({ log: 'builds', room });
      if (typeof args.run_id === 'string' && args.run_id && args.run_id !== 'latest') qs.set('run_id', args.run_id);
      if (args.include_samples) qs.set('full', '1');
      const data = await fetchJson(`/?${qs.toString()}`);
      const snap = data?.build || data?.latest || null;
      if (!snap) return data;
      const rawMods = Array.isArray(snap.modules) ? snap.modules.slice() : [];
      const sortMode = String(args.sort_modules || 'elapsed_ms');
      if (sortMode !== 'order') {
        const k = ['elab_ms', 'kernel_ms', 'heartbeats'].includes(sortMode) ? sortMode : 'elapsed_ms';
        rawMods.sort((a, b) => (Number(b[k]) || 0) - (Number(a[k]) || 0));
      }
      const modLim = Math.max(1, Math.min(200, Number(args.module_limit) || 50));
      const smpLim = Math.max(1, Math.min(200, Number(args.sample_limit) || 60));
      const rawSamples = Array.isArray(snap.samples) ? snap.samples : [];
      return {
        room,
        run_id: snap.run_id ?? null,
        status: snap.status ?? null,
        target: snap.target ?? null,
        host: snap.host ?? {},
        summary: snap.summary ?? {},
        modules_total: rawMods.length,
        modules: rawMods.slice(0, modLim),
        ...(args.include_samples ? { samples: rawSamples.slice(0, smpLim) } : {}),
        recent_runs: Array.isArray(data?.runs) ? data.runs.slice(0, 15) : snap.recent_runs || [],
      };
    },
  },
  {
    name: 'physproof_graph_query',
    description: 'Inspect compiler-verified Lean 4 dependency graph, 1-2 hop semantic edge cones, shortest paths (/.well-known/graph), Guided Tours (/tours.json), What-If Transitive Purity simulation, and zero-external graduation frontier (/grad-frontier.json).',
    inputSchema: {
      type: 'object',
      properties: {
        module: { type: 'string' },
        direction: { type: 'string', enum: ['none', 'upstream', 'downstream', 'both'], default: 'none' },
        depth: { type: 'integer', minimum: 1, maximum: 2, default: 1 },
        path_to: { type: 'string' },
        area: { type: 'string' },
        axiom: { type: 'string' },
        sort_by: {
          type: 'string',
          enum: ['type_pagerank', 'pagerank', 'blast_size', 'reverse_blast_size', 'expr_dag_nodes', 'constructive_pct'],
          default: 'type_pagerank',
        },
        only_articulation_points: { type: 'boolean', default: false },
        only_permanent_sorrys: { type: 'boolean', default: false },
        only_zero_external: { type: 'boolean', default: false },
        include_grad_frontier: { type: 'boolean', default: false },
        include_network_audit: { type: 'boolean', default: true },
        include_tours: { type: 'boolean', default: false },
        tour: { type: 'string' },
        simulate_clear: { type: 'array', items: { type: 'string' }, maxItems: 32 },
        debt_mode: { type: 'string', enum: ['all', 'sorry', 'axiom'], default: 'all' },
        rank_whatif: { type: 'boolean', default: false },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const mod = typeof args.module === 'string' ? args.module.trim() : '';
      const simClear = Array.isArray(args.simulate_clear) ? args.simulate_clear.filter((s) => typeof s === 'string' && s.trim()) : [];
      if (simClear.length > 32) throw new Error(`too_many_whatif_modules:${simClear.length}; at most 32 module names per request`);
      const rankWhatif = Boolean(args.rank_whatif);
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 20));
      const tourFilter = typeof args.tour === 'string' ? args.tour.trim().toLowerCase() : '';

      if ((simClear.length > 0 || rankWhatif) && !mod && !args.include_tours && !tourFilter) {
        const qs = new URLSearchParams({ debt_mode: String(args.debt_mode || 'all'), limit: String(lim) });
        if (simClear.length) qs.set('whatif_clear', simClear.join(','));
        if (rankWhatif) qs.set('rank_whatif', '1');
        return { whatif: await fetchJson(`/.well-known/graph?${qs.toString()}`), traversal_url: '/.well-known/graph' };
      }

      if ((args.include_tours || tourFilter) && !mod && !args.area && !args.axiom && !args.only_articulation_points && !args.only_permanent_sorrys && !args.only_zero_external && !args.include_grad_frontier && !simClear.length && !rankWhatif) {
        const tDoc = await fetchJson('/tours.json');
        const all = Array.isArray(tDoc?.tours) ? tDoc.tours : [];
        const matched = tourFilter ? all.filter((t) => String(t.id || '').toLowerCase() === tourFilter || JSON.stringify(t).toLowerCase().includes(tourFilter)) : all;
        return { schema: tDoc?.schema ?? null, total_tours: all.length, matched_count: matched.length, tours: matched, tours_url: '/tours.json' };
      }

      if (mod && ((args.direction && args.direction !== 'none') || args.path_to)) {
        const qs = new URLSearchParams({
          module: mod,
          direction: String(args.direction && args.direction !== 'none' ? args.direction : 'both'),
          depth: String(Number(args.depth) || 1),
          limit: String(lim),
        });
        if (typeof args.path_to === 'string' && args.path_to.trim()) qs.set('path_to', args.path_to.trim());
        return fetchJson(`/.well-known/graph?${qs.toString()}`);
      }

      const incGrad = Boolean(args.include_grad_frontier) || Boolean(args.only_zero_external);
      const [doc, gf, tDoc, whatif] = await Promise.all([
        fetchJson('/env-manifest.json'),
        incGrad ? fetchJson('/grad-frontier.json').catch(() => null) : Promise.resolve(null),
        args.include_tours || tourFilter ? fetchJson('/tours.json').catch(() => null) : Promise.resolve(null),
        simClear.length || rankWhatif
          ? fetchJson(`/.well-known/graph?${new URLSearchParams({ debt_mode: String(args.debt_mode || 'all'), limit: String(lim), ...(simClear.length ? { whatif_clear: simClear.join(',') } : {}), ...(rankWhatif ? { rank_whatif: '1' } : {}) }).toString()}`).catch(() => null)
          : Promise.resolve(null),
      ]);
      const mm = doc?.moduleMetrics || {};
      const perm = new Set(Array.isArray(doc?.permanentSorryModules) ? doc.permanentSorryModules : []);
      const zeroExt = new Set();
      for (const [mName, tuple] of Object.entries(gf?.modules || {})) {
        const [, , ml, tc, ext] = Array.isArray(tuple) ? tuple : [];
        if (Number(ml) === 0 && Number(tc) === 0 && Array.isArray(ext) && ext.length === 0) zeroExt.add(mName);
      }
      const areaF = String(args.area || '').trim().toLowerCase();
      const axF = String(args.axiom || '').trim().toLowerCase();
      const modLow = mod.toLowerCase();
      const sortBy = String(args.sort_by || 'type_pagerank');
      const matched = [];
      for (const [mName, m] of Object.entries(mm)) {
        if (!m || typeof m !== 'object') continue;
        if (modLow && !mName.toLowerCase().includes(modLow)) continue;
        if (areaF) {
          const segs = mName.toLowerCase().split('.');
          if (segs[1] !== areaF && !mName.toLowerCase().includes(`.${areaF}.`) && !mName.toLowerCase().startsWith(`${areaF}.`)) continue;
        }
        if (args.only_articulation_points && !m.topology?.articulation_point) continue;
        if (args.only_permanent_sorrys && !perm.has(mName)) continue;
        if (args.only_zero_external && !zeroExt.has(mName)) continue;
        if (axF && !(Array.isArray(m.axioms) && m.axioms.some((a) => String(a).toLowerCase().includes(axF)))) continue;
        const cons = m.constructivity || {};
        matched.push({
          module: mName,
          decl_count: m.declCount ?? null,
          bridge_tier: m.bridgeTier ?? null,
          empirical_tier: m.empiricalTier ?? null,
          scope_grade: m.scopeGrade ?? null,
          is_permanent_sorry: perm.has(mName),
          ...(incGrad ? { is_zero_external: zeroExt.has(mName) } : {}),
          axioms: Array.isArray(m.axioms) ? m.axioms : [],
          constructivity: Number(cons.constructive_pct) > 100 ? { ...cons, constructive_pct: null } : cons,
          topology: m.topology || {},
          proof_mass: m.proofMass || {},
        });
      }
      const val = (r) => {
        if (sortBy === 'pagerank') return Number(r.topology.pagerank) || 0;
        if (sortBy === 'blast_size') return Number(r.topology.blast_size) || 0;
        if (sortBy === 'reverse_blast_size') return Number(r.topology.reverse_blast_size) || 0;
        if (sortBy === 'expr_dag_nodes') return Number(r.proof_mass.expr_dag_nodes) || 0;
        if (sortBy === 'constructive_pct') return Number(r.constructivity.constructive_pct ?? -1);
        return Number(r.topology.type_pagerank) || 0;
      };
      matched.sort((a, b) => val(b) - val(a));
      return {
        head_sha: doc?.head_sha ?? null,
        total_modules_indexed: Object.keys(mm).length,
        matched_count: matched.length,
        sort_by: sortBy,
        modules: matched.slice(0, lim),
        ...(gf?.summary ? { grad_frontier_summary: gf.summary, grad_frontier_url: '/grad-frontier.json' } : {}),
        ...(args.include_network_audit !== false && doc?.networkAudit ? { network_audit: doc.networkAudit } : {}),
        ...(tDoc?.tours ? { tours: tourFilter ? tDoc.tours.filter((t) => String(t.id || '').toLowerCase() === tourFilter || JSON.stringify(t).toLowerCase().includes(tourFilter)) : tDoc.tours } : {}),
        ...(whatif ? { whatif } : {}),
      };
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
      'Search and filter all 4-repo documentation across PhysProof, physproof-system, physproof-live, and physproof-forge (all docs/**/*.md, downloadable preprints in /papers/, all 4 TRUST.md contracts, CNL-*, DR-*, and panel mappings).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        token: { type: 'string' },
        repo: { type: 'string', enum: ['physproof', 'system', 'live', 'forge'] },
        kind: { type: 'string', enum: ['cnl', 'dr', 'spec', 'audit', 'idx', 'trust', 'paper'] },
        panel: { type: 'string', enum: ['papers', 'index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'engine', 'verify', 'live', 'telemetry'] },
        include_trust_contracts: { type: 'boolean', default: true },
        include_papers: { type: 'boolean', default: false },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      const includeTrust = args.include_trust_contracts !== false;
      const panelArg = String(args.panel || '').trim().toLowerCase();
      const kindArg = String(args.kind || '').trim().toLowerCase();
      const includePapers = Boolean(args.include_papers) || panelArg === 'papers' || kindArg === 'paper';
      const hydrate = (d) => ({
        ...d,
        repo_slug: REPO_SLUG[d.repo] || d.repo,
        proxy_url: `/?src=${encodeURIComponent(d.path)}&repo=${encodeURIComponent(d.repo)}`,
      });
      if (typeof args.token === 'string' && args.token.trim()) {
        const hit = lookupDocByToken(args.token.trim(), String(args.repo || 'physproof'));
        return {
          total_docs: ALL_DOCS.length,
          matched_count: hit ? 1 : 0,
          doc: hit ? hydrate(hit) : null,
          docs: hit ? [hydrate(hit)] : [],
          ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrate) } : {}),
          ...(includePapers ? { papers: buildPapersCatalog() } : {}),
        };
      }
      const matched = searchDocsCatalog({
        q: String(args.query || ''),
        repo: String(args.repo || ''),
        kind: kindArg,
        panel: panelArg,
        limit: ALL_DOCS.length,
      });
      const lim = Math.max(1, Math.min(100, Number(args.limit) || 30));
      return {
        total_docs: ALL_DOCS.length,
        repos: Object.keys(REPO_SLUG),
        panels: Object.keys(PANEL_DOCS),
        matched_count: matched.length,
        docs: matched.slice(0, lim).map(hydrate),
        ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrate) } : {}),
        ...(includePapers ? { papers: buildPapersCatalog() } : {}),
      };
    },
  },
  {
    name: 'physproof_epistemic_quorum',
    description: 'Inspect the prover-independent in-toto v1.2 / SLSA v1.2 epistemic manifest (/epistemic-manifest.json), per-proof 3-checker attestations (/proof-checks.json), and Noetheron fixtures (/noetheron-fixtures.json).',
    inputSchema: {
      type: 'object',
      properties: {
        section: { type: 'string', enum: ['summary', 'quorum', 'co_anchors', 'advisories', 'defeaters', 'fixtures', 'proof_checks', 'all'], default: 'summary' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true },
    async execute(args = {}) {
      // The same sections as the server tool of this name (src/agent_interop.ts).
      const section = String(args.section || 'summary').trim().toLowerCase();
      if (section === 'fixtures') return { noetheron_fixtures: await fetchJson('/noetheron-fixtures.json') };
      if (section === 'proof_checks') return { proof_checks: await fetchJson('/proof-checks.json') };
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
        include_cells: { type: 'boolean', default: true },
        include_live_room: { type: 'boolean', default: true },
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
      const doc = await fetchJson(q ? `/engine.json?${q}` : '/engine.json');
      if (args.include_cells === false && doc && 'cells' in doc) {
        const { cells: _c, ...rest } = doc;
        if (args.include_live_room === false && 'live_room' in rest) {
          const { live_room: _lr, ...clean } = rest;
          return clean;
        }
        return rest;
      }
      if (args.include_live_room === false && doc && 'live_room' in doc) {
        const { live_room: _lr, ...rest } = doc;
        return rest;
      }
      return doc;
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
