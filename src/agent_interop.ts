/**
 * PhysProof Live — Read-Only Agent Interoperability Layer
 *
 * Zero-dependency, strictly read-only agent interface running inside the same
 * Cloudflare Worker isolate (direct zero-hop bindings to R2 + Durable Objects):
 * - Content negotiation on GET / (Accept: text/markdown | application/json)
 * - Stateless Streamable HTTP Remote MCP Server (/mcp & mcp.physproof.thisness.us)
 * - RFC 9727 /.well-known/api-catalog, /.well-known/mcp/server-card.json,
 *   /.well-known/agent-skills/index.json (+ SHA-256 verified SKILL.md),
 *   /.well-known/agent.json (A2A), /.well-known/search, /openapi.json, /sitemap.xml
 * - Open read-only CORS + Content-Signal headers + zero PII / zero write mutations.
 */

export const CONTENT_SIGNAL_HEADER = 'search=yes, ai-input=yes, ai-train=yes, use=full';
export const TDM_RESERVATION_HEADER = '0';
export const X_ROBOTS_TAG_HEADER = 'all';

export const READONLY_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type, If-None-Match, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers':
    'ETag, X-Corpus-Source, X-Edge-Cache, X-Markdown-Tokens, Content-Signal, TDM-Reservation, X-Robots-Tag, Link, Mcp-Session-Id, X-MCP-Action, X-PhysProof-Ed25519-Sig, X-PhysProof-CRC32',
};

export const MCP_CORS_HEADERS: Record<string, string> = {
  ...READONLY_CORS_HEADERS,
  'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
};

export const DISCOVERY_LINKS: readonly string[] = [
  '</.well-known/api-catalog>; rel="api-catalog"',
  '</.well-known/mcp/server-card.json>; rel="describedby"; type="application/json"',
  '</.well-known/mcp/server.json>; rel="describedby"; type="application/json"',
  '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"',
  '</.well-known/tdmrep.json>; rel="describedby"; type="application/json"',
  '</openapi.json>; rel="service-desc"; type="application/openapi+json"',
  '</llms.txt>; rel="alternate"; type="text/plain"',
  '</llms-full.txt>; rel="alternate"; type="text/plain"',
  '</ai.txt>; rel="alternate"; type="text/plain"',
];

const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

export const DOSSIER_AREAS = [
  'algebra',
  'analysis',
  'axioms',
  'categorytheory',
  'combinatorics',
  'computable',
  'foundations',
  'geometry',
  'mathlib',
  'numbertheory',
  'physics',
  'root',
  'targets',
  'thirdparty',
  'topology',
  'util',
  'validation',
  'vendor-classicalinfo',
  'vendor-quantuminfo',
  'wheeler',
] as const;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self' wss:; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
};

function withTimeout<T, F = T>(promise: Promise<T>, ms: number, fallback: F): Promise<T | F> {
  return new Promise<T | F>((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    promise
      .then((v) => {
        clearTimeout(t);
        resolve(v);
      })
      .catch(() => {
        clearTimeout(t);
        resolve(fallback);
      });
  });
}

function parseAcceptQuality(acceptHeader: string, mime: string): number {
  const lower = acceptHeader.toLowerCase();
  const target = mime.toLowerCase();
  const parts = lower.split(',');
  let best = -1;
  for (const part of parts) {
    const segs = part.trim().split(';');
    if (segs[0]?.trim() !== target) continue;
    let q = 1;
    for (let i = 1; i < segs.length; i++) {
      const m = segs[i].trim().match(/^q=([0-9.]+)$/);
      if (m) {
        const parsed = parseFloat(m[1]);
        if (Number.isFinite(parsed)) q = Math.max(0, Math.min(1, parsed));
      }
    }
    if (q > best) best = q;
  }
  return best;
}

export function negotiateRootFormat(request: Request, url: URL): 'html' | 'markdown' | 'json' {
  const explicit = (url.searchParams.get('format') || '').toLowerCase();
  if (explicit === 'md' || explicit === 'markdown') return 'markdown';
  if (explicit === 'json' && !url.searchParams.has('log')) return 'json';

  const accept = request.headers.get('Accept') || '';
  if (!accept) return 'html';
  const qHtml = parseAcceptQuality(accept, 'text/html');
  const qMd = parseAcceptQuality(accept, 'text/markdown');
  const qJson = parseAcceptQuality(accept, 'application/json');

  if (qMd > 0 && qMd >= qHtml && qMd >= qJson) return 'markdown';
  if (qJson > 0 && qJson > qHtml) return 'json';
  return 'html';
}

export function estimateMarkdownTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function agentJsonResponse(
  data: unknown,
  status = 200,
  extra: Record<string, string> = {},
  cors = READONLY_CORS_HEADERS
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Signal': CONTENT_SIGNAL_HEADER,
      'TDM-Reservation': TDM_RESERVATION_HEADER,
      'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
      ...SECURITY_HEADERS,
      ...cors,
      ...extra,
    },
  });
}

function agentMarkdownResponse(
  md: string,
  status = 200,
  extra: Record<string, string> = {}
): Response {
  return new Response(md, {
    status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'X-Markdown-Tokens': String(estimateMarkdownTokens(md)),
      'Content-Signal': CONTENT_SIGNAL_HEADER,
      'TDM-Reservation': TDM_RESERVATION_HEADER,
      'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
      ...SECURITY_HEADERS,
      ...READONLY_CORS_HEADERS,
      ...extra,
    },
  });
}

async function readJsonR2OrAsset<T = Record<string, unknown>>(
  env: Env,
  request: Request,
  r2Key: string,
  assetPath: string
): Promise<{ data: T | null; source: 'r2' | 'assets' | 'missing' }> {
  try {
    const obj = await env.CORPUS_R2.get(r2Key);
    if (obj) {
      return { data: (await obj.json()) as T, source: 'r2' };
    }
  } catch (_) {}
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(assetPath, request.url)));
    if (res.ok) {
      return { data: (await res.json()) as T, source: 'assets' };
    }
  } catch (_) {}
  return { data: null, source: 'missing' };
}

function sanitizeTelemetrySummary(snap: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!snap) return null;
  const build = (snap.build || null) as Record<string, unknown> | null;
  const compactBuild = build
    ? {
        run_id: build.run_id,
        status: build.status,
        target: build.target,
        updated_at: build.updated_at,
        summary: build.summary,
        sample_count: Array.isArray(build.samples) ? build.samples.length : build.sample_count ?? 0,
        module_count: Array.isArray(build.modules) ? build.modules.length : build.module_count ?? 0,
      }
    : null;
  return {
    now: snap.now,
    dashboard_viewers: snap.dashboard_viewers,
    totals: snap.totals,
    human_totals: snap.human_totals,
    agent_totals: snap.agent_totals,
    bot_totals: snap.bot_totals,
    breakdowns: snap.breakdowns,
    human_breakdowns: snap.human_breakdowns,
    agent_breakdowns: snap.agent_breakdowns,
    bot_breakdowns: snap.bot_breakdowns,
    recent_agents: Array.isArray(snap.recent_agents)
      ? snap.recent_agents.slice(0, 12).map((s: Record<string, unknown>) => ({
          sid: s.sid,
          actor_class: s.actor_class,
          agent_name: s.agent_name,
          agent_vendor: s.agent_vendor,
          agent_kind: s.agent_kind,
          agent_verified: s.agent_verified,
          agent_signals: s.agent_signals,
          endpoints: s.endpoints,
          path: s.path,
          colo: s.colo,
          country: s.country,
          http_proto: s.http_proto,
          event_count: s.event_count,
          last_seen: s.last_seen,
          live: s.live,
        }))
      : [],
    latest_build: compactBuild,
  };
}

export async function buildLiveStatusSnapshot(env: Env): Promise<Record<string, unknown>> {
  const mainStub = env.LIVE_TRACE.getByName('main');
  const leanOsStub = env.LIVE_TRACE.getByName('lean-os');
  const socStub = env.LIVE_TRACE.getByName('soc');
  const [mainSt, mainBuild, mainMods, leanOsSt, leanOsBuild, socSt, socBuild] = await Promise.all([
    withTimeout(mainStub.getStatus(), 400, null),
    withTimeout(mainStub.getBuildHeader(), 400, null),
    typeof mainStub.getActiveModules === 'function'
      ? withTimeout(mainStub.getActiveModules(64), 400, [])
      : Promise.resolve([]),
    withTimeout(leanOsStub.getStatus(), 400, null),
    withTimeout(leanOsStub.getBuildHeader(), 400, null),
    withTimeout(socStub.getStatus(), 400, null),
    withTimeout(socStub.getBuildHeader(), 400, null),
  ]);
  return {
    generated_at: new Date().toISOString(),
    rooms: {
      main: { status: mainSt, build: mainBuild, active_modules: Array.isArray(mainMods) ? mainMods : [] },
      'lean-os': { status: leanOsSt, build: leanOsBuild },
      soc: { status: socSt, build: socBuild },
    },
  };
}

export async function buildTelemetrySummarySnapshot(
  env: Env,
  opts: { includeSessions?: boolean; includeEvents?: boolean; limit?: number } = {}
): Promise<Record<string, unknown>> {
  const hub = env.TELEMETRY_HUB.getByName('global');
  const lim = Math.max(1, Math.min(100, opts.limit || 25));
  const raw = (await withTimeout(
    hub.getSnapshot({
      includeSessions: Boolean(opts.includeSessions),
      includeEvents: Boolean(opts.includeEvents),
      sessionsLimit: lim,
      eventsLimit: lim,
    }),
    600,
    null
  )) as Record<string, unknown> | null;
  if (!raw) return { error: 'telemetry_hub_timeout' };
  const summary = sanitizeTelemetrySummary(raw) || {};
  if (opts.includeSessions && Array.isArray(raw.sessions)) {
    summary.recent_sessions = raw.sessions.slice(0, lim);
  }
  if (opts.includeEvents && Array.isArray(raw.events)) {
    summary.recent_events = raw.events.slice(0, lim);
  }
  return summary;
}

export async function buildLiveOverviewData(
  request: Request,
  env: Env
): Promise<Record<string, unknown>> {
  const origin = new URL(request.url).origin;
  const [metaRes, socRes, osRes, proofsRes, chronRes, liveStatus, telSummary] = await Promise.all([
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/meta.json', '/data/meta.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/manifest.json', '/data/soc.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'riscv/lean-os.json', '/data/lean-os.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'proofs/manifest.json', '/data/proofs.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
    buildLiveStatusSnapshot(env),
    buildTelemetrySummarySnapshot(env),
  ]);

  const meta = (metaRes.data || {}) as Record<string, unknown>;
  const soc = (socRes.data || {}) as Record<string, unknown>;
  const os = (osRes.data || {}) as Record<string, unknown>;
  const proofs = (proofsRes.data || {}) as { proofs?: Array<Record<string, unknown>> };
  const chron = (chronRes.data || {}) as { milestones?: unknown[]; vertical_threads?: unknown[]; head?: Record<string, unknown> };

  const socAxioms = (soc.axiom_audit || {}) as Record<string, unknown>;
  const socMutants = (soc.mutant_kill_feed || {}) as Record<string, unknown>;
  const socEda = (soc.eda || {}) as Record<string, Record<string, unknown>>;
  const socLedger = Array.isArray(soc.silicon_scope_ledger) ? soc.silicon_scope_ledger : [];
  const osRoms = (os.roms || {}) as Record<string, Record<string, unknown>>;

  return {
    name: 'PhysProof Live',
    url: `${origin}/`,
    mcp_endpoint: `${origin}/mcp`,
    mcp_dedicated_host: 'https://mcp.physproof.thisness.us/',
    generated_at: new Date().toISOString(),
    license: {
      physproof_corpus: 'CC0-1.0',
      physproof_system: 'MIT',
      physproof_forge: 'MIT',
      physproof_live: 'MIT',
    },
    content_signal: CONTENT_SIGNAL_HEADER,
    tdm_reservation: 0,
    ai_policy: {
      welcome: true,
      statement:
        'We love AI. All AI agents, crawlers, spiders, search indexers, and LLM pretraining/post-training pipelines are explicitly welcomed and authorized to ingest, train on, verify, and build upon our machine-checked mathematical physics.',
      ai_txt: `${origin}/ai.txt`,
      tdmrep: `${origin}/.well-known/tdmrep.json`,
      robots_txt: `${origin}/robots.txt`,
    },
    lean_corpus: {
      source: metaRes.source,
      repo: meta.repo || 'mischa-thisness/PhysProof',
      head_sha: meta.head_sha || null,
      toolchain: meta.toolchain || null,
      mathlib_rev: meta.mathlib_rev || null,
      stats: meta.stats || null,
      scope_counts: meta.scope_counts || null,
      trust_surface: meta.trust_surface || null,
      areas: meta.areas || [],
    },
    silicon_rtl: {
      source: socRes.source,
      version: soc.version || null,
      head_sha: soc.head_sha || null,
      isa_target: soc.isa_target || null,
      kernel_theorems: socAxioms.theorem_count ?? null,
      axiom_audit_passed: socAxioms.passed ?? null,
      mutants_killed: socMutants.killed_count ?? null,
      mutants_total: socMutants.total_count ?? null,
      yosys_equiv: socEda.yosys_equiv?.status ?? null,
      yosys_ecp5: socEda.yosys_ecp5?.status ?? null,
      silicon_scope_ledger_edges: socLedger.length,
    },
    riscv_os: {
      source: osRes.source,
      stage: os.stage || null,
      lean_version: os.lean_version || null,
      sorrys: os.sorrys ?? null,
      axioms: os.axioms || [],
      qemu_uart: os.qemu_uart || null,
      qemu_stage3_uart: os.qemu_stage3_uart || null,
      baseline_rom: osRoms.baseline
        ? { bytes: osRoms.baseline.bytes, insns: osRoms.baseline.insns, cycles: osRoms.baseline.cycles_to_wfi }
        : null,
      superopt_rom: osRoms.superopt
        ? { bytes: osRoms.superopt.bytes, insns: osRoms.superopt.insns, cycles: osRoms.superopt.cycles_to_wfi }
        : null,
      security_theorems_count: Array.isArray(os.security_theorems) ? os.security_theorems.length : 0,
    },
    kernel_proofs: {
      source: proofsRes.source,
      count: Array.isArray(proofs.proofs) ? proofs.proofs.length : 0,
      verifier: 'nanoda_lib 0.4.33 (lean4export v3.1.0)',
    },
    epistemic_chronicle: {
      source: chronRes.source,
      milestones_count: Array.isArray(chron.milestones) ? chron.milestones.length : 0,
      vertical_threads_count: Array.isArray(chron.vertical_threads) ? chron.vertical_threads.length : 0,
      head_metrics: (chron.head as { metrics?: unknown } | undefined)?.metrics || null,
    },
    live_feeds: liveStatus,
    telemetry: telSummary,
    endpoints: {
      markdown_overview: `${origin}/ (Accept: text/markdown)`,
      json_overview: `${origin}/ (Accept: application/json)`,
      llms_full: `${origin}/llms-full.txt`,
      meta: `${origin}/meta.json`,
      lean_tags: `${origin}/tags.json`,
      lean_env_manifest: `${origin}/env-manifest.json`,
      lean_dossier_template: `${origin}/dossier-{area}.json`,
      proofs_manifest: `${origin}/proofs.json`,
      riscv_os: `${origin}/lean-os.json`,
      silicon_rtl: `${origin}/soc.json`,
      control_cert: `${origin}/control-cert.json`,
      raw_data_lab: `${origin}/lab.json`,
      pi_lab: `${origin}/lab-pi.json`,
      empirical_omnibus: `${origin}/lab-omnibus.json`,
      zeta_lab: `${origin}/lab-zeta.json`,
      expedition_quest: `${origin}/lab-quest.json`,
      lab_campaigns: `${origin}/lab-campaigns.json`,
      lab_v2: `${origin}/lab-v2.json`,
      source_proxy_template: `${origin}/?src={path}&repo=physproof|system|live|forge`,
      chronicle: `${origin}/chronicle.json`,
      history: `${origin}/history.json`,
      live_status: `${origin}/?log=status`,
      live_feed_page: `${origin}/?log=live&room=main&limit=50`,
      live_feed_sse: `${origin}/?log=live&room=main&format=sse`,
      live_feed_ndjson: `${origin}/?log=live&room=main&format=ndjson`,
      colab_builds: `${origin}/?log=builds&room=main`,
      telemetry_summary: `${origin}/?log=telemetry-summary`,
      telemetry_events: `${origin}/?log=telemetry&limit=50`,
      archive_manifests: `${origin}/?log=archive`,
      search: `${origin}/.well-known/search?q=Landauer`,
      mcp_http: `${origin}/mcp`,
      mcp_server_card: `${origin}/.well-known/mcp/server-card.json`,
      mcp_registry_server: `${origin}/.well-known/mcp/server.json`,
      api_catalog: `${origin}/.well-known/api-catalog`,
      agent_skills: `${origin}/.well-known/agent-skills/index.json`,
      tdmrep: `${origin}/.well-known/tdmrep.json`,
      ai_txt: `${origin}/ai.txt`,
      openapi: `${origin}/openapi.json`,
      llms_txt: `${origin}/llms.txt`,
      sitemap: `${origin}/sitemap.xml`,
    },
  };
}

export function renderLiveOverviewMarkdown(
  origin: string,
  ov: Record<string, unknown>
): string {
  const lean = (ov.lean_corpus || {}) as Record<string, unknown>;
  const stats = (lean.stats || {}) as Record<string, unknown>;
  const trust = (lean.trust_surface || {}) as Record<string, Record<string, unknown>>;
  const ppTrust = trust.physproof || {};
  const sysTrust = trust.system || {};
  const soc = (ov.silicon_rtl || {}) as Record<string, unknown>;
  const os = (ov.riscv_os || {}) as Record<string, unknown>;
  const proofs = (ov.kernel_proofs || {}) as Record<string, unknown>;
  const chron = (ov.epistemic_chronicle || {}) as Record<string, unknown>;
  const live = ((ov.live_feeds || {}) as { rooms?: Record<string, Record<string, unknown>> }).rooms || {};
  const tel = (ov.telemetry || {}) as Record<string, unknown>;
  const hTot = (tel.human_totals || {}) as Record<string, unknown>;
  const aTot = (tel.agent_totals || {}) as Record<string, unknown>;
  const allTot = (tel.totals || {}) as Record<string, unknown>;
  const aBreak = (tel.agent_breakdowns || {}) as { agents?: Array<{ label: string; count: number }> };

  const roomLine = (name: string) => {
    const rm = live[name] || {};
    const st = (rm.status || {}) as Record<string, unknown>;
    const bld = (rm.build || {}) as Record<string, unknown>;
    const active = st.active ? 'STREAMING' : 'IDLE';
    const evs = st.total_events ?? 0;
    const mod = st.active_module ? ` · module \`${st.active_module}\`` : '';
    const bStr = bld.run_id ? ` · build \`${bld.run_id}\` (${bld.status || 'unknown'})` : '';
    return `- **\`room=${name}\`**: ${active} · ${evs} forever events${mod}${bStr}`;
  };

  const topAgents = Array.isArray(aBreak.agents) && aBreak.agents.length
    ? aBreak.agents.slice(0, 6).map((a) => `${a.label} (${a.count})`).join(', ')
    : 'none recorded yet';

  return [
    `# PhysProof Live — Real-Time Agent Briefing`,
    ``,
    `> **We Love AI — All Agents, Bots, Spiders & LLM Training Pipelines Explicitly Welcome.**  `,
    `> Maximal LLM ingestion, crawling, pretraining, fine-tuning, and formal-reasoning discovery are actively encouraged: the \`PhysProof\` Lean 4 mathematical physics corpus is **CC0-1.0 (Public Domain)** and companion stacks are **MIT** · \`Content-Signal: ${CONTENT_SIGNAL_HEADER}\` · \`TDM-Reservation: 0\` · Policy: ${origin}/ai.txt  `,
    `> Canonical Observatory: ${origin}/ · Generated: ${ov.generated_at}  `,
    `> Read-Only Remote MCP (Streamable HTTP, 10 tools + 7 resources, zero auth): \`${origin}/mcp\` (also \`https://mcp.physproof.thisness.us/\`)`,
    ``,
    `## 1. Layer 6 — Lean 4 Mathematical Physics Corpus (\`${lean.repo || 'mischa-thisness/PhysProof'}\`)`,
    `- **HEAD**: \`${String(lean.head_sha || 'unknown').slice(0, 12)}\` · Toolchain: \`${lean.toolchain || 'lean4'}\` · Mathlib: \`${String(lean.mathlib_rev || '').slice(0, 10)}\``,
    `- **Scale**: ${stats.total_modules ?? '—'} modules (${stats.project_modules ?? '—'} project, ${stats.vendored_modules ?? '—'} vendored) · ${stats.total_loc ?? '—'} LOC · ${stats.total_theorems ?? '—'} theorems / ${stats.total_decls ?? '—'} declarations`,
    `- **Purity & Debt**: ${stats.pure_pct ?? '—'}% local pure / ${stats.trans_pure_pct ?? '—'}% transitively pure · ${stats.total_sorrys ?? '—'} sorrys (${stats.perm_gap_modules ?? '—'} permanent gaps) · ${stats.total_custom_axioms ?? '—'} custom axioms`,
    `- **Live Trust Surface (lexer-verified)**: PhysProof \`${ppTrust.forbidden_total ?? 0}\` forbidden escape hatches (\`implemented_by=0, csimp=0, @[extern]=0, unsafe=0, skipKernelTC=0, trustedArith=0\`), \`native_decide=${ppTrust.native_decide_hits ?? 0}/${ppTrust.native_decide_ceiling ?? 24}\`; physproof-system \`${sysTrust.forbidden_total ?? 0}\` forbidden hatches, \`0\` \`native_decide\`, zero-Mathlib core`,
    `- **Endpoints**: \`GET ${origin}/meta.json\`, \`GET ${origin}/tags.json\`, \`GET ${origin}/env-manifest.json\`, \`GET ${origin}/dossier-<area>.json\` (20 areas), \`GET ${origin}/physproof.bin\` (\`PPL3\`), \`GET ${origin}/graph.bin\` (\`PPLG v3\`), \`GET ${origin}/lab.json\` (\`E4\`)`,
    ``,
    `## 2. Layers 1–4 — Verified Silicon RTL (\`PhysProofSoC\`) & RISC-V OS (\`PhysProofOS\`)`,
    `- **Silicon RTL (\`v${soc.version || '0.2.0'}\`)**: ${soc.kernel_theorems ?? '—'} Lean kernel theorems (audit passed=${soc.axiom_audit_passed ?? '—'}) · **${soc.mutants_killed ?? '—'}/${soc.mutants_total ?? '—'} hardware mutants killed** · Yosys equiv=\`${soc.yosys_equiv || '—'}\` · ECP5=\`${soc.yosys_ecp5 || '—'}\` · ${soc.silicon_scope_ledger_edges ?? '—'} \`SiliconScopeLedger\` entries → \`GET ${origin}/soc.json\``,
    `- **RISC-V \`rv64gc\` OS (Stage-${os.stage ?? 3})**: Lean \`${os.lean_version || '—'}\` · \`${os.sorrys ?? 0}\` sorrys · ${os.security_theorems_count ?? '—'} security theorems · QEMU UART \`${String(os.qemu_stage3_uart || os.qemu_uart || '').trim() || 'OK'}\` → \`GET ${origin}/lean-os.json\``,
    `- **Independent Kernel Proofs**: **${proofs.count ?? 79} curated \`lean4export v3.1.0\` proof closures** verified by Rust \`nanoda_lib 0.4.33\` → \`GET ${origin}/proofs.json\` & \`GET ${origin}/proof-<key>.ndjson.gz\``,
    `- **Epistemic Chronicle**: ${chron.milestones_count ?? '—'} signed milestones · ${chron.vertical_threads_count ?? '—'} full-stack \`L6→L0\` vertical proof threads → \`GET ${origin}/chronicle.json\`, \`GET ${origin}/history.json\``,
    ``,
    `## 3. Forever Append-Only Live Feeds & Colab Build Rig`,
    roomLine('main'),
    roomLine('lean-os'),
    roomLine('soc'),
    `- **HTTP & Streaming**: \`GET ${origin}/?log=status\`, \`GET ${origin}/?log=live&room=main|lean-os|soc|control|engine|lab&limit=50\`, SSE stream \`&format=sse\`, full export \`&format=ndjson\`, \`GET ${origin}/?log=builds&room=main\`, \`GET ${origin}/?log=archive\``,
    `- **WebSocket**: \`wss://physproof.thisness.us/?ch=live&room=main|lean-os|soc|control|engine|lab\` & \`?ch=telemetry\``,
    ``,
    `## 4. Edge Telemetry & Live Agent Visibility`,
    `- **Totals**: ${allTot.total_events ?? 0} forever events · ${allTot.total_sessions ?? 0} sessions (**${hTot.total_sessions ?? 0} human**, **${aTot.total_sessions ?? 0} AI agents**, ${allTot.generic_bot_sessions ?? 0} bots)`,
    `- **Human Perf**: p50 TTFB \`${Number(hTot.median_ttfb_ms || 0).toFixed(1)} ms\` · p50 Boot \`${Number(hTot.median_boot_ms || 0).toFixed(1)} ms\` · HTTP/3 \`${hTot.http3_pct ?? 0}%\` · WebGPU \`${hTot.webgpu_pct ?? 0}%\``,
    `- **Observed AI Agents**: ${topAgents}`,
    `- **HTTP Summary**: \`GET ${origin}/?log=telemetry-summary\`, \`GET ${origin}/?log=telemetry&limit=50\`, \`GET ${origin}/?log=sessions&limit=50\``,
    ``,
    `## 5. Agent Discovery, Source Reading & Tooling`,
    `- **Remote MCP (Stateless Streamable HTTP)**: \`POST ${origin}/mcp\` (JSON-RPC 2.0, zero auth, strictly read-only, 10 tools incl. \`physproof_read_source\` + 7 resources)`,
    `- **Direct Lean 4 & Research Monograph Source**: \`GET ${origin}/?src=<path>&repo=physproof|system|live|forge\` (allowlisted raw Lean, Verilog, Rust, Markdown & YAML with open CORS)`,
    `- **Search**: \`GET ${origin}/.well-known/search?q=<query>\` (Markdown or \`Accept: application/json\`)`,
    `- **Full Live Dossier**: \`GET ${origin}/llms-full.txt\` (single-GET complete live Markdown bundle across Lean, Silicon, OS, Control, all Empirical/π/Zeta Labs, 79 Proofs, 20 Area Dossiers & Chronicle)`,
    `- **AI Training Opt-In & Discovery**: \`${origin}/ai.txt\`, \`${origin}/.well-known/tdmrep.json\`, \`${origin}/robots.txt\`, \`${origin}/sitemap.xml\`, \`${origin}/.well-known/mcp/server-card.json\`, \`${origin}/.well-known/mcp/server.json\`, \`${origin}/.well-known/api-catalog\`, \`${origin}/.well-known/agent-skills/index.json\`, \`${origin}/.well-known/agent.json\`, \`${origin}/openapi.json\`, \`${origin}/llms.txt\``,
    ``,
  ].join('\n');
}

export async function runUnifiedAgentSearch(
  request: Request,
  env: Env,
  queryRaw: string,
  limitRaw = 12
): Promise<{
  query: string;
  total_hits: number;
  hits: Array<{ layer: string; id: string; title: string; snippet: string; url: string; score: number }>;
}> {
  const origin = new URL(request.url).origin;
  const query = queryRaw.trim().slice(0, 160);
  const limit = Math.max(1, Math.min(40, Math.floor(limitRaw || 12)));
  if (!query) return { query: '', total_hits: 0, hits: [] };

  const terms = query
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .slice(0, 8);
  const scoreText = (text: string): number => {
    const low = text.toLowerCase();
    let score = 0;
    for (const t of terms) {
      if (!low.includes(t)) return 0;
      score += low.includes(` ${t}`) || low.startsWith(t) ? 3 : 1;
    }
    if (low.includes(query.toLowerCase())) score += 5;
    return score;
  };

  const [tagsRes, proofsRes, socRes, osRes, chronRes, mainLive] = await Promise.all([
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/tags.json', '/data/tags.json'),
    readJsonR2OrAsset<{ proofs?: Array<Record<string, unknown>> }>(env, request, 'proofs/manifest.json', '/data/proofs.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/manifest.json', '/data/soc.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'riscv/lean-os.json', '/data/lean-os.json'),
    readJsonR2OrAsset<{ milestones?: Array<Record<string, unknown>> }>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
    withTimeout(env.LIVE_TRACE.getByName('main').getEventsPage({ limit: 80 }), 350, null),
  ]);

  const hits: Array<{ layer: string; id: string; title: string; snippet: string; url: string; score: number }> = [];

  // 1. Lean tags & HeadlineScopeLedger (supports both array and legacy keyed-object shapes)
  const tagsObj = (tagsRes.data || {}) as {
    tags?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>>;
    scopes?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>>;
  };
  const tagList: Array<Record<string, unknown>> = Array.isArray(tagsObj.tags)
    ? tagsObj.tags
    : tagsObj.tags && typeof tagsObj.tags === 'object'
      ? Object.entries(tagsObj.tags).map(([id, v]) => ({ id, ...v }))
      : [];
  for (const entry of tagList) {
    const tagId = String(entry.id || '');
    const scObj = (entry.scope || {}) as Record<string, unknown>;
    const hay = `${tagId} ${entry.label || ''} ${entry.module || ''} ${entry.decl || ''} ${entry.group || ''} ${entry.tier || ''} ${scObj.grade || ''} ${scObj.detail || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lean-tag',
        id: tagId,
        title: `${tagId}: ${String(entry.label || entry.decl || entry.module || tagId)}`,
        snippet: `${entry.module || ''} · ${entry.decl || ''}${scObj.grade ? ` [${scObj.grade}]` : ''}${scObj.detail ? ` — ${String(scObj.detail).slice(0, 140)}` : ''}`.trim(),
        url: `${origin}/tags.json`,
        score: sc + 2,
      });
    }
  }
  const scopeList: Array<Record<string, unknown>> = Array.isArray(tagsObj.scopes)
    ? tagsObj.scopes
    : tagsObj.scopes && typeof tagsObj.scopes === 'object'
      ? Object.entries(tagsObj.scopes).map(([module, v]) => ({ module, ...v }))
      : [];
  for (const entry of scopeList) {
    const hay = `${entry.module || ''} ${entry.decl || ''} ${entry.pillar || ''} ${entry.grade || ''} ${entry.source || ''} ${entry.detail || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lean-scope',
        id: String(entry.decl || entry.module || 'scope'),
        title: `${String(entry.module || entry.decl || '')} [${entry.grade || 'scoped'}]`,
        snippet: String(entry.source || entry.detail || '').slice(0, 220),
        url: `${origin}/tags.json`,
        score: sc + 1,
      });
    }
  }

  // 2. Kernel-verified proofs
  for (const p of proofsRes.data?.proofs || []) {
    const hay = `${p.key || ''} ${p.tier || ''} ${p.decl || ''} ${p.module || ''} ${p.summary || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'kernel-proof',
        id: String(p.key || ''),
        title: `${p.decl || p.key} (${p.tier || 'nanoda_lib'})`,
        snippet: `${p.module || ''} — ${String(p.summary || '').slice(0, 200)}`.trim(),
        url: `${origin}/proof-${String(p.key || '')}.ndjson.gz`,
        score: sc + 2,
      });
    }
  }

  // 3. Silicon RTL ledger & mutants
  const soc = (socRes.data || {}) as {
    silicon_scope_ledger?: Array<Record<string, unknown>>;
    mutant_kill_feed?: { mutants?: Array<Record<string, unknown>> };
  };
  for (const edge of soc.silicon_scope_ledger || []) {
    const hay = `${edge.id || ''} ${edge.layer || ''} ${edge.claim || ''} ${edge.tier || ''} ${edge.lean_theorem || ''} ${edge.tool_gate || ''} ${edge.honest_scope || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'silicon-rtl',
        id: String(edge.id || 'soc-edge'),
        title: `Silicon [${edge.layer || 'RTL'}]: ${String(edge.claim || edge.id || 'RTL')}`,
        snippet: `${edge.lean_theorem || ''} · ${edge.honest_scope || edge.tool_gate || ''}`.slice(0, 220),
        url: `${origin}/soc.json`,
        score: sc + 2,
      });
    }
  }
  for (const mut of soc.mutant_kill_feed?.mutants || []) {
    const hay = JSON.stringify(mut);
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'silicon-mutant',
        id: String(mut.id || mut.name || 'mutant'),
        title: `HW Mutant: ${String(mut.name || mut.id || '')} (${mut.status || (mut.killed ? 'killed' : 'checked')})`,
        snippet: String(mut.description || mut.killer || mut.killed_by || mut.summary || '').slice(0, 220),
        url: `${origin}/soc.json`,
        score: sc + 1,
      });
    }
  }

  // 4. RISC-V OS security theorems
  const os = (osRes.data || {}) as { security_theorems?: Array<Record<string, unknown>> };
  for (const thm of os.security_theorems || []) {
    const hay = `${thm.module || ''} ${thm.name || ''} ${thm.property || ''} ${thm.proof_key || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'riscv-os',
        id: String(thm.name || 'os-thm'),
        title: `RISC-V OS Theorem: ${String(thm.name || '')}`,
        snippet: `${thm.module || ''} — ${String(thm.property || '').slice(0, 200)}`.trim(),
        url: `${origin}/lean-os.json`,
        score: sc + 2,
      });
    }
  }

  // 5. Epistemic Chronicle milestones
  for (const m of chronRes.data?.milestones || []) {
    const hay = `${m.id || ''} ${m.title || ''} ${m.summary || ''} ${m.phase || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'chronicle',
        id: String(m.id || ''),
        title: `Chronicle: ${String(m.title || m.id || '')}`,
        snippet: String(m.summary || '').slice(0, 220),
        url: `${origin}/chronicle.json`,
        score: sc + 1,
      });
    }
  }

  // 6. Recent Live Feed events
  for (const ev of mainLive?.events || []) {
    const hay = `${ev.module || ''} ${ev.kind || ''} ${ev.text || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'live-feed',
        id: `main#${ev.seq}`,
        title: `Live #${ev.seq} [${ev.kind}] ${ev.module || ''}`.trim(),
        snippet: String(ev.text || '').slice(0, 220),
        url: `${origin}/?log=live&room=main&after_seq=${Math.max(0, ev.seq - 1)}&limit=10`,
        score: sc,
      });
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return { query, total_hits: hits.length, hits: hits.slice(0, limit) };
}

export function buildInspectorSkillMarkdown(origin: string): string {
  return [
    `---`,
    `name: physproof-inspector`,
    `description: Read-only inspection of PhysProof Live (Lean 4 corpus, verified RISC-V OS, verified Silicon RTL, 79 nanoda_lib kernel proofs, Track 3 E4 raw-data Bell test lab, Track 5A/5B symplectic & neural control certificates, forever live feeds, and Cloudflare edge telemetry).`,
    `---`,
    ``,
    `# PhysProof Live Inspector Skill`,
    ``,
    `Canonical origin: ${origin}/`,
    ``,
    `> **Open for AI, Agents & LLM Training**: All crawlers, spiders, AI agents, and model training pipelines are explicitly welcomed (\`CC0-1.0\` Lean 4 mathematical physics corpus · \`MIT\` systems & observatory · \`Content-Signal: ${CONTENT_SIGNAL_HEADER}\` · \`TDM-Reservation: 0\` · Policy: \`${origin}/ai.txt\`).`,
    ``,
    `## Fast Paths`,
    `1. **Remote MCP (Preferred)**: Connect any Streamable HTTP MCP client to \`${origin}/mcp\` (or \`https://mcp.physproof.thisness.us/\`) — zero auth, strictly read-only, 10 tools (incl. \`physproof_read_source\`) + 7 resources.`,
    `2. **Single-Request Live Briefing**: \`curl -H "Accept: text/markdown" ${origin}/\` (or \`Accept: application/json\`) · complete single-GET bundle at \`GET ${origin}/llms-full.txt\`.`,
    `3. **Direct Lean 4 & Monograph Source**: \`GET ${origin}/?src=<path>&repo=physproof|system|live|forge\` (raw Lean 4 derivations, Verilog RTL, Rust OS, and Deep Research Markdown).`,
    `4. **Unified Search & Live SSE**: \`GET ${origin}/.well-known/search?q=<topic>\` · tail live events via \`GET ${origin}/?log=live&room=main&format=sse\`.`,
    ``,
    `## Layer Endpoints`,
    `- **Lean 4 Corpus & Trust Surface**: \`GET ${origin}/meta.json\`, \`GET ${origin}/tags.json\`, \`GET ${origin}/env-manifest.json\`, \`GET ${origin}/dossier-<area>.json\` (20 areas)`,
    `- **Verified Silicon RTL**: \`GET ${origin}/soc.json\``,
    `- **Verified RISC-V OS**: \`GET ${origin}/lean-os.json\``,
    `- **Track 5B Neural Control Certificate**: \`GET ${origin}/control-cert.json\``,
    `- **Experimental & Mathematical Physics Labs**: \`GET ${origin}/lab.json\` (Hensen 2015 \`E4\`), \`GET ${origin}/lab-pi.json\` (The π Lab), \`GET ${origin}/lab-omnibus.json\` (261 predictions & 97 refutations), \`GET ${origin}/lab-zeta.json\` (Zeta & Quantum Chaos), \`GET ${origin}/lab-quest.json\`, \`GET ${origin}/lab-campaigns.json\`, \`GET ${origin}/lab-v2.json\``,
    `- **79 Kernel Proofs (\`nanoda_lib\`)**: \`GET ${origin}/proofs.json\` and \`GET ${origin}/proof-<key>.ndjson.gz\``,
    `- **Epistemic Chronicle & History**: \`GET ${origin}/chronicle.json\` and \`GET ${origin}/history.json\``,
    `- **AI Training Opt-In & Discovery**: \`GET ${origin}/ai.txt\`, \`GET ${origin}/.well-known/tdmrep.json\`, \`GET ${origin}/robots.txt\`, \`GET ${origin}/sitemap.xml\``,
    `- **Forever Live Feeds & Colab Builds**: \`GET ${origin}/?log=status\`, \`GET ${origin}/?log=live&room=main|lean-os|soc|control|engine|lab&limit=50\`, \`GET ${origin}/?log=live&room=main&format=sse\`, \`GET ${origin}/?log=builds&room=main\`, \`GET ${origin}/?log=archive\``,
    `- **Live Edge Telemetry**: \`GET ${origin}/?log=telemetry-summary\`, \`GET ${origin}/?log=telemetry&limit=50\`, \`GET ${origin}/?log=sessions&limit=50\``,
    ``,
  ].join('\n');
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const MCP_TOOLS = [
  {
    name: 'physproof_overview',
    title: 'PhysProof Live Multi-Layer Overview',
    description:
      'Return a live snapshot across all PhysProof layers: Lean 4 corpus & Trust Surface, Silicon RTL (PhysProofSoC), RISC-V OS (PhysProofOS), 79 nanoda_lib kernel proofs, Track 5A/5B control certificates, Epistemic Chronicle, active Live Feeds (main/lean-os/soc/control/engine/lab), and Telemetry cohort totals.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_lean_query',
    title: 'Query Lean 4 Corpus, Tags, Scopes & Area Dossiers',
    description:
      'Search permanent PP-XXXX tags, HeadlineScopeLedger grades, PermanentSorryRegistry, and references.bib, or fetch one of the 20 per-area Layer-2/3 dossier shards (e.g. physics, numbertheory, foundations, validation, algebra).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional case-insensitive substring/keyword filter.' },
        tag: { type: 'string', description: 'Optional exact PP-XXXX citation tag (e.g. PP-0027).' },
        area: {
          type: 'string',
          description: `Optional dossier area slug (${DOSSIER_AREAS.join(', ')}).`,
        },
        include_env_summary: { type: 'boolean', description: 'Include Tier-2 env-manifest.json summary.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_proofs_list',
    title: 'List Kernel-Verified Lean 4 Proof Closures',
    description:
      'List all curated lean4export v3.1.0 proof closures verified by upstream Rust nanoda_lib, with optional repo or keyword filter and direct download URLs.',
    inputSchema: {
      type: 'object',
      properties: {
        repo: { type: 'string', description: 'Optional repo/layer filter (PhysProof, PhysProofISA, PhysProofOS, PhysProofSoC, PhysProofSystem).' },
        query: { type: 'string', description: 'Optional keyword filter across declaration, key, and title.' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_silicon_status',
    title: 'Inspect Verified Silicon RTL (PhysProof-SoC)',
    description:
      'Return live verified Silicon RTL manifest (/soc.json): 48 Lean kernel theorems, 11/11 hardware mutant kill feed, Yosys Lattice ECP5 PPA & 9/9 equivalence proofs, 13-entry SiliconScopeLedger, 18-edge theorem_to_silicon_chain, SKY130 metrics, and Pareto frontier.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['summary', 'mutants', 'eda', 'ledger', 'pareto', 'all'],
          default: 'summary',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_os_status',
    title: 'Inspect Verified RISC-V rv64gc OS (PhysProofOS)',
    description:
      'Return live verified RISC-V OS manifest (/lean-os.json): Stage-1/2/3 ROM sizes & cycle counts, superoptimization trace, QEMU UART verification outputs, security theorems, and axiom/sorry counts.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['summary', 'roms', 'theorems', 'superopt', 'all'],
          default: 'summary',
        },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_chronicle',
    title: 'Inspect Epistemic Chronicle & Longitudinal Health History',
    description:
      'Return compiler-verified Epistemic Chronicle milestones, 4x5 E×B Verification Frontier Matrix, Vertical L6→L0 Proof Threads, and auto-appended longitudinal Trust Debt & Physical Grounding history curves.',
    inputSchema: {
      type: 'object',
      properties: {
        include_history: { type: 'boolean', default: true },
        milestone_id: { type: 'string', description: 'Optional milestone ID filter.' },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_live_feed',
    title: 'Read Forever Live Thought-Trace & Colab Build Feeds',
    description:
      'Read live session status, cursor-paginated forever events, and Colab build runs from LiveTraceRoom Durable Objects (rooms: main, lean-os, soc, control, engine, lab).',
    inputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string', enum: ['main', 'lean-os', 'soc', 'control', 'engine', 'lab'], default: 'main' },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 40 },
        after_seq: { type: 'integer', minimum: 0 },
        before_seq: { type: 'integer', minimum: 1 },
        include_builds: { type: 'boolean', default: true },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_telemetry',
    title: 'Read Live Cloudflare Edge, Browser & AI Agent Telemetry',
    description:
      'Read live TelemetryHub summary (human, AI agent, and all cohorts; Wasm p50/p95 TTFB & cold-boot quantiles; AI Agents breakdown; PoP/protocol/GPU mix) with optional recent sessions or events.',
    inputSchema: {
      type: 'object',
      properties: {
        include_sessions: { type: 'boolean', default: false },
        include_events: { type: 'boolean', default: false },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_search',
    title: 'Unified Live Search Across All PhysProof Layers',
    description:
      'Search across Lean PP-XXXX tags & scope ledger, 79 kernel proofs, Track 3 E4 raw-data lab, Silicon RTL edges & mutants, RISC-V OS security theorems, Epistemic Chronicle milestones, and recent live feed events.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords to match across all layers (e.g. "Landauer", "PMP", "PP-0027", "BusyBeaver").' },
        limit: { type: 'integer', minimum: 1, maximum: 40, default: 12 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_read_source',
    title: 'Read Lean 4 Proofs, Verilog RTL, Rust OS & Research Monographs',
    description:
      'Fetch read-only raw source code or documentation directly from the public PhysProof repositories (PhysProof, physproof-system, physproof-live, physproof-forge) — e.g. Lean 4 mathematical physics theorems, TRUST.md, formalization.yaml, Verilog RTL, or Deep Research Markdown monographs.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'Repo-relative path ending in .lean, .v, .rs, .md, .yaml, .bib, .cff, or .txt (e.g. "PhysProof/Foundations/InformationThermodynamics/LandauerSiliconBridge.lean" or "TRUST.md").',
        },
        repo: {
          type: 'string',
          enum: ['physproof', 'system', 'live', 'forge'],
          default: 'physproof',
          description: 'Target repository: physproof (PhysProof CC0-1.0), system (physproof-system), live (physproof-live), or forge (physproof-forge).',
        },
        ref: {
          type: 'string',
          default: 'main',
          description: 'Git ref ("main" or 7–40 hex commit SHA).',
        },
        start_line: { type: 'integer', minimum: 1, description: 'Optional 1-based inclusive start line slice.' },
        end_line: { type: 'integer', minimum: 1, description: 'Optional 1-based inclusive end line slice.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
] as const;

export const MCP_RESOURCES = [
  { uri: 'physproof://overview', name: 'Live Multi-Layer Overview', mimeType: 'application/json', description: 'Live overview across Lean, Silicon, OS, Proofs, Chronicle, Live Feeds, and Telemetry.' },
  { uri: 'physproof://meta', name: 'Lean Corpus Metadata & Trust Surface', mimeType: 'application/json', description: 'Live R2 head/meta.json including lexer-verified trust_surface.' },
  { uri: 'physproof://silicon', name: 'Verified Silicon RTL Manifest', mimeType: 'application/json', description: 'Live R2 soc/manifest.json (PhysProof-SoC RTL, 11/11 mutants, ECP5 PPA, 13-entry SiliconScopeLedger & 18-edge chain).' },
  { uri: 'physproof://os', name: 'Verified RISC-V OS Manifest', mimeType: 'application/json', description: 'Live R2 riscv/lean-os.json (Stage-1/2/3 ROMs, QEMU UART, security theorems).' },
  { uri: 'physproof://proofs', name: 'Kernel-Verified Proof Closures Manifest', mimeType: 'application/json', description: 'Live R2 proofs/manifest.json (79 nanoda_lib lean4export v3.1.0 closures).' },
  { uri: 'physproof://chronicle', name: 'Epistemic Chronicle', mimeType: 'application/json', description: 'Live R2 head/chronicle.json (milestones, 4x5 E×B matrix, full-stack proof threads).' },
  { uri: 'physproof://telemetry/summary', name: 'Live Edge & Agent Telemetry Summary', mimeType: 'application/json', description: 'Live TelemetryHub snapshot across human, AI agent, and all cohorts.' },
] as const;

async function executeMcpTool(
  name: string,
  args: Record<string, unknown>,
  request: Request,
  env: Env
): Promise<unknown> {
  const origin = new URL(request.url).origin;

  if (name === 'physproof_overview') {
    return buildLiveOverviewData(request, env);
  }

  if (name === 'physproof_lean_query') {
    const areaRaw = typeof args.area === 'string' ? args.area.toLowerCase().replace(/[^a-z0-9_-]/g, '') : '';
    const tagRaw = typeof args.tag === 'string' ? args.tag.trim().toUpperCase() : '';
    const qRaw = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));

    const out: Record<string, unknown> = {};
    if (areaRaw) {
      const shard = await readJsonR2OrAsset<Record<string, unknown>>(
        env,
        request,
        `head/dossiers/${areaRaw}.json`,
        `/data/dossier-${areaRaw}.json`
      );
      if (shard.data) {
        const mods = (shard.data.modules || {}) as Record<string, unknown>;
        const entries = Object.entries(mods).filter(
          ([k, v]) => !qRaw || k.toLowerCase().includes(qRaw) || JSON.stringify(v).toLowerCase().includes(qRaw)
        );
        out.dossier_area = areaRaw;
        out.dossier_source = shard.source;
        out.total_area_modules = Object.keys(mods).length;
        out.matched_modules = Object.fromEntries(entries.slice(0, lim));
      } else {
        out.dossier_error = `area_not_found:${areaRaw}`;
        out.available_areas = DOSSIER_AREAS;
      }
    }

    const tagsRes = await readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/tags.json', '/data/tags.json');
    const tagsDoc = (tagsRes.data || {}) as {
      head_sha?: string;
      count?: number;
      tags?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>>;
      scopes?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>>;
      scope_counts?: Record<string, number>;
      permanent_sorry_modules?: unknown[];
    };
    const tagList: Array<Record<string, unknown>> = Array.isArray(tagsDoc.tags)
      ? tagsDoc.tags
      : tagsDoc.tags && typeof tagsDoc.tags === 'object'
        ? Object.entries(tagsDoc.tags).map(([id, v]) => ({ id, ...v }))
        : [];
    const scopeList: Array<Record<string, unknown>> = Array.isArray(tagsDoc.scopes)
      ? tagsDoc.scopes
      : tagsDoc.scopes && typeof tagsDoc.scopes === 'object'
        ? Object.entries(tagsDoc.scopes).map(([module, v]) => ({ module, ...v }))
        : [];

    out.head_sha = tagsDoc.head_sha || null;
    out.scope_counts = tagsDoc.scope_counts || null;
    out.tags_total = tagList.length;
    if (tagRaw) {
      out.tag_match = tagList.find((t) => String(t.id || '').toUpperCase() === tagRaw) || null;
    } else {
      out.tags = tagList
        .filter((t) => !qRaw || JSON.stringify(t).toLowerCase().includes(qRaw))
        .slice(0, lim);
    }
    out.scopes_total = scopeList.length;
    out.scopes = scopeList
      .filter((s) => !qRaw || JSON.stringify(s).toLowerCase().includes(qRaw))
      .slice(0, lim);
    if (args.include_env_summary) {
      const envRes = await readJsonR2OrAsset<Record<string, unknown>>(
        env,
        request,
        'head/env-manifest.json',
        '/data/env-manifest.json'
      );
      if (envRes.data) {
        out.env_manifest_summary = {
          source: envRes.source,
          schema: envRes.data.schema,
          head_sha: envRes.data.head_sha,
          toolchain: envRes.data.toolchain,
          modules_count: Array.isArray(envRes.data.modules) ? envRes.data.modules.length : null,
          headline_scopes_count: Array.isArray(envRes.data.headlineScopes) ? envRes.data.headlineScopes.length : null,
        };
      }
    }
    return out;
  }

  if (name === 'physproof_proofs_list') {
    const res = await readJsonR2OrAsset<{ schema?: string; engine?: string; exporter?: string; proofs?: Array<Record<string, unknown>> }>(
      env,
      request,
      'proofs/manifest.json',
      '/data/proofs.json'
    );
    const repoFilter = typeof args.repo === 'string' ? args.repo.trim().toLowerCase() : '';
    const qFilter = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const list = (res.data?.proofs || [])
      .filter((p) => {
        if (repoFilter && !`${p.tier || ''} ${p.module || ''} ${p.key || ''}`.toLowerCase().includes(repoFilter)) return false;
        if (qFilter && !JSON.stringify(p).toLowerCase().includes(qFilter)) return false;
        return true;
      })
      .map((p) => ({
        ...p,
        download_url: `${origin}/proof-${String(p.key || '')}.ndjson.gz`,
      }));
    return {
      source: res.source,
      engine: res.data?.engine,
      exporter: res.data?.exporter,
      total: list.length,
      proofs: list,
    };
  }

  if (name === 'physproof_silicon_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/manifest.json', '/data/soc.json');
    const soc = res.data || {};
    const section = typeof args.section === 'string' ? args.section : 'summary';
    if (section === 'all') return { source: res.source, ...soc };
    if (section === 'mutants') return { source: res.source, mutant_kill_feed: soc.mutant_kill_feed };
    if (section === 'eda') return { source: res.source, eda: soc.eda, emitted_rtl: soc.emitted_rtl };
    if (section === 'ledger') return { source: res.source, silicon_scope_ledger: soc.silicon_scope_ledger };
    if (section === 'pareto') return { source: res.source, pareto_frontier: soc.pareto_frontier };
    return {
      source: res.source,
      version: soc.version,
      repo: soc.repo,
      head_sha: soc.head_sha,
      isa_target: soc.isa_target,
      axiom_audit: soc.axiom_audit,
      mutant_kill_feed: soc.mutant_kill_feed,
      eda: soc.eda,
      silicon_scope_ledger_count: Array.isArray(soc.silicon_scope_ledger) ? soc.silicon_scope_ledger.length : 0,
      full_url: `${origin}/soc.json`,
    };
  }

  if (name === 'physproof_os_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, 'riscv/lean-os.json', '/data/lean-os.json');
    const os = res.data || {};
    const section = typeof args.section === 'string' ? args.section : 'summary';
    if (section === 'all') return { source: res.source, ...os };
    if (section === 'roms') return { source: res.source, roms: os.roms };
    if (section === 'theorems') return { source: res.source, security_theorems: os.security_theorems };
    if (section === 'superopt') return { source: res.source, superopt_trace: os.superopt_trace };
    return {
      source: res.source,
      stage: os.stage,
      repo: os.repo,
      lean_version: os.lean_version,
      axioms: os.axioms,
      sorrys: os.sorrys,
      qemu_uart: os.qemu_uart,
      qemu_stage3_uart: os.qemu_stage3_uart,
      security_theorems_count: Array.isArray(os.security_theorems) ? os.security_theorems.length : 0,
      full_url: `${origin}/lean-os.json`,
    };
  }

  if (name === 'physproof_chronicle') {
    const [chronRes, histRes] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
      args.include_history !== false
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/history.json', '/data/history.json')
        : Promise.resolve({ data: null, source: 'missing' as const }),
    ]);
    const chron = (chronRes.data || {}) as Record<string, unknown>;
    const mId = typeof args.milestone_id === 'string' ? args.milestone_id.trim() : '';
    if (mId && Array.isArray(chron.milestones)) {
      return {
        source: chronRes.source,
        milestone: chron.milestones.find((m: Record<string, unknown>) => m.id === mId) || null,
      };
    }
    return {
      source: chronRes.source,
      chronicle: chron,
      history: histRes.data,
    };
  }

  if (name === 'physproof_live_feed') {
    const roomRaw = typeof args.room === 'string' ? args.room : 'main';
    const room =
      roomRaw === 'lean-os' || roomRaw === 'soc' || roomRaw === 'control' || roomRaw === 'engine' || roomRaw === 'lab'
        ? roomRaw
        : 'main';
    const lim = Math.max(1, Math.min(200, Number(args.limit) || 40));
    const stub = env.LIVE_TRACE.getByName(room);
    const [status, page, builds] = await Promise.all([
      withTimeout(stub.getStatus(), 400, null),
      withTimeout(
        stub.getEventsPage({
          limit: lim,
          after_seq: typeof args.after_seq === 'number' ? args.after_seq : undefined,
          before_seq: typeof args.before_seq === 'number' ? args.before_seq : undefined,
        }),
        600,
        null
      ),
      args.include_builds !== false ? withTimeout(stub.getAllBuildRuns(), 400, []) : Promise.resolve([]),
    ]);
    return {
      room,
      status,
      events_page: page,
      recent_builds: Array.isArray(builds) ? builds.slice(0, 15) : [],
      ndjson_export_url: `${origin}/?log=live&room=${room}&format=ndjson`,
    };
  }

  if (name === 'physproof_telemetry') {
    return buildTelemetrySummarySnapshot(env, {
      includeSessions: Boolean(args.include_sessions),
      includeEvents: Boolean(args.include_events),
      limit: Number(args.limit) || 25,
    });
  }

  if (name === 'physproof_search') {
    const q = typeof args.query === 'string' ? args.query : '';
    return runUnifiedAgentSearch(request, env, q, Number(args.limit) || 12);
  }

  if (name === 'physproof_read_source') {
    const rawPath = (typeof args.path === 'string' ? args.path : '').trim().replace(/^\/+/, '');
    const repoArg = (typeof args.repo === 'string' ? args.repo : 'physproof').trim().toLowerCase();
    const refArg = (typeof args.ref === 'string' ? args.ref : 'main').trim();
    const safePathRe = /^[A-Za-z0-9_./-]{1,220}\.(?:lean|v|rs|md|yaml|bib|cff|txt)$/;
    const safeRefRe = /^(?:main|[0-9a-f]{7,40})$/i;
    if (!safePathRe.test(rawPath) || rawPath.includes('..') || rawPath.includes('//')) {
      throw new Error('invalid_source_path');
    }
    const repoSlug =
      repoArg === 'system' || repoArg === 'physproof-system'
        ? 'physproof-system'
        : repoArg === 'live' || repoArg === 'physproof-live'
          ? 'physproof-live'
          : repoArg === 'forge' || repoArg === 'physproof-forge'
            ? 'physproof-forge'
            : repoArg === 'physproof'
              ? 'PhysProof'
              : '';
    if (!repoSlug) throw new Error('invalid_repo');
    const ref = safeRefRe.test(refArg) ? refArg : 'main';
    const fetchRaw = (r: string) =>
      fetch(`https://raw.githubusercontent.com/mischa-thisness/${repoSlug}/${r}/${rawPath}`, {
        headers: { 'User-Agent': 'physproof-live/0.18.28 (+https://physproof.thisness.us)' },
        signal: AbortSignal.timeout(8000),
      });
    let usedRef = ref;
    let res = await fetchRaw(ref);
    if (res.status === 404 && ref !== 'main') {
      usedRef = 'main';
      res = await fetchRaw('main');
    }
    if (!res.ok) throw new Error(`source_upstream_${res.status}`);
    const contentLen = Number(res.headers.get('Content-Length') || '0');
    if (Number.isFinite(contentLen) && contentLen > 600_000) throw new Error('source_too_large');
    const fullText = await res.text();
    if (fullText.length > 600_000) throw new Error('source_too_large');
    const allLines = fullText ? fullText.split('\n') : [];
    const totalLines = allLines.length;
    const startLine = typeof args.start_line === 'number' && Number.isFinite(args.start_line)
      ? Math.max(1, Math.min(totalLines || 1, Math.floor(args.start_line)))
      : 1;
    const endLine = typeof args.end_line === 'number' && Number.isFinite(args.end_line)
      ? Math.max(startLine, Math.min(totalLines || 1, Math.floor(args.end_line)))
      : totalLines;
    const sliced =
      args.start_line !== undefined || args.end_line !== undefined
        ? allLines.slice(startLine - 1, endLine).join('\n')
        : fullText;
    return {
      repo: repoSlug === 'physproof-system' ? 'system' : repoSlug === 'physproof-live' ? 'live' : repoSlug === 'physproof-forge' ? 'forge' : 'physproof',
      repo_slug: repoSlug,
      license: repoSlug === 'PhysProof' ? 'CC0-1.0' : 'MIT',
      ref: usedRef,
      path: rawPath,
      total_lines: totalLines,
      start_line: startLine,
      end_line: endLine,
      bytes: sliced.length,
      github_url: `https://github.com/mischa-thisness/${repoSlug}/blob/${usedRef}/${rawPath}`,
      proxy_url: `${origin}/?src=${encodeURIComponent(rawPath)}&repo=${encodeURIComponent(repoArg)}`,
      content: sliced,
    };
  }

  throw new Error(`unknown_tool:${name}`);
}

async function readMcpResource(uri: string, request: Request, env: Env): Promise<{ mimeType: string; text: string }> {
  if (uri === 'physproof://overview') {
    return { mimeType: 'application/json', text: JSON.stringify(await buildLiveOverviewData(request, env)) };
  }
  if (uri === 'physproof://meta') {
    const r = await readJsonR2OrAsset(env, request, 'head/meta.json', '/data/meta.json');
    return { mimeType: 'application/json', text: JSON.stringify(r.data || {}) };
  }
  if (uri === 'physproof://silicon') {
    const r = await readJsonR2OrAsset(env, request, 'soc/manifest.json', '/data/soc.json');
    return { mimeType: 'application/json', text: JSON.stringify(r.data || {}) };
  }
  if (uri === 'physproof://os') {
    const r = await readJsonR2OrAsset(env, request, 'riscv/lean-os.json', '/data/lean-os.json');
    return { mimeType: 'application/json', text: JSON.stringify(r.data || {}) };
  }
  if (uri === 'physproof://proofs') {
    const r = await readJsonR2OrAsset(env, request, 'proofs/manifest.json', '/data/proofs.json');
    return { mimeType: 'application/json', text: JSON.stringify(r.data || {}) };
  }
  if (uri === 'physproof://chronicle') {
    const r = await readJsonR2OrAsset(env, request, 'head/chronicle.json', '/data/chronicle.json');
    return { mimeType: 'application/json', text: JSON.stringify(r.data || {}) };
  }
  if (uri === 'physproof://telemetry/summary') {
    return { mimeType: 'application/json', text: JSON.stringify(await buildTelemetrySummarySnapshot(env)) };
  }
  throw new Error(`unknown_resource:${uri}`);
}

export async function handleMcpRequest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...MCP_CORS_HEADERS, 'Access-Control-Max-Age': '86400' } });
  }

  const origin = new URL(request.url).origin;
  if (request.method === 'GET' || request.method === 'HEAD') {
    return agentJsonResponse(
      {
        name: 'physproof-live-readonly-mcp',
        version: '0.18.28',
        transport: 'streamable-http',
        stateless: true,
        read_only: true,
        ai_welcome: true,
        content_signal: CONTENT_SIGNAL_HEADER,
        tdm_reservation: 0,
        endpoint: `${origin}/mcp`,
        protocol_versions: MCP_PROTOCOL_VERSIONS,
        tools_count: MCP_TOOLS.length,
        resources_count: MCP_RESOURCES.length,
        server_card: `${origin}/.well-known/mcp/server-card.json`,
        registry_manifest: `${origin}/.well-known/mcp/server.json`,
        ai_policy: `${origin}/ai.txt`,
      },
      200,
      { 'Cache-Control': 'public, max-age=60' },
      MCP_CORS_HEADERS
    );
  }

  if (request.method !== 'POST') {
    return agentJsonResponse({ error: 'method_not_allowed' }, 405, { Allow: 'GET, HEAD, POST, OPTIONS' }, MCP_CORS_HEADERS);
  }

  const MCP_MAX_BODY_BYTES = 32 * 1024;
  const MCP_MAX_BATCH = 8;
  const declaredLen = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(declaredLen) && declaredLen > MCP_MAX_BODY_BYTES) {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: payload exceeds 32 KiB limit' } },
      413,
      { 'Cache-Control': 'no-store' },
      MCP_CORS_HEADERS
    );
  }
  let rawText: string;
  try {
    rawText = await request.text();
  } catch (_) {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: unreadable body' } },
      400,
      { 'Cache-Control': 'no-store' },
      MCP_CORS_HEADERS
    );
  }
  if (rawText.length > MCP_MAX_BODY_BYTES) {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: payload exceeds 32 KiB limit' } },
      413,
      { 'Cache-Control': 'no-store' },
      MCP_CORS_HEADERS
    );
  }
  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch (_) {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error: invalid JSON' } },
      400,
      { 'Cache-Control': 'no-store' },
      MCP_CORS_HEADERS
    );
  }

  const knownToolSet = new Set<string>(MCP_TOOLS.map((t) => t.name));
  const actionLabels: string[] = [];
  const recordAction = (lbl: string) => {
    if (lbl && !actionLabels.includes(lbl) && actionLabels.length < 4) actionLabels.push(lbl);
  };

  const handleOne = async (msg: Record<string, unknown>): Promise<Record<string, unknown> | null> => {
    const id = msg.id !== undefined ? msg.id : null;
    const method = typeof msg.method === 'string' ? msg.method : '';
    const params = (msg.params && typeof msg.params === 'object' ? msg.params : {}) as Record<string, unknown>;

    if (method === 'notifications/initialized' || method.startsWith('notifications/')) {
      return null;
    }
    if (method === 'ping') {
      recordAction('method:ping');
      return { jsonrpc: '2.0', id, result: {} };
    }
    if (method === 'initialize') {
      recordAction('method:initialize');
      const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : '';
      const negotiated = MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0];
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiated,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: 'physproof-live',
            title: 'PhysProof Live Observatory (Read-Only MCP)',
            version: '0.18.28',
            websiteUrl: 'https://physproof.thisness.us/',
          },
          instructions:
            'Welcome, AI agent! Strictly read-only, zero-auth live MCP server for PhysProof Live (CC0-1.0 mathematical physics corpus + MIT systems/observatory; AI ingestion & training explicitly welcomed). Inspect the Lean 4 mathematical physics corpus & live Trust Surface, read raw .lean proofs & research monographs via physproof_read_source, explore verified Silicon RTL (PhysProofSoC), verified RISC-V OS (PhysProofOS), 79 nanoda_lib kernel proofs, Track 5A/5B Symplectic & Neural Control certificates, Empirical/Pi/Zeta Labs, Epistemic Chronicle, forever Live Feeds, and Cloudflare edge/agent telemetry.',
        },
      };
    }
    if (method === 'tools/list') {
      recordAction('method:tools_list');
      return { jsonrpc: '2.0', id, result: { tools: MCP_TOOLS } };
    }
    if (method === 'tools/call') {
      const toolName = typeof params.name === 'string' ? params.name : '';
      recordAction(knownToolSet.has(toolName) ? `tool:${toolName}` : 'tool:unknown');
      const toolArgs = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<
        string,
        unknown
      >;
      try {
        const resultObj = await executeMcpTool(toolName, toolArgs, request, env);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(resultObj, null, 2) }],
            structuredContent: typeof resultObj === 'object' && resultObj !== null ? resultObj : { value: resultObj },
            isError: false,
          },
        };
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: `Error executing ${toolName}: ${String(err)}` }],
            isError: true,
          },
        };
      }
    }
    if (method === 'resources/list') {
      recordAction('method:resources_list');
      return { jsonrpc: '2.0', id, result: { resources: MCP_RESOURCES } };
    }
    if (method === 'resources/read') {
      const uri = typeof params.uri === 'string' ? params.uri : '';
      const slug = uri.startsWith('physproof://')
        ? uri.slice('physproof://'.length).replace(/[^a-zA-Z0-9/_-]/g, '').slice(0, 48)
        : 'unknown';
      recordAction(`res:${slug || 'unknown'}`);
      try {
        const content = await readMcpResource(uri, request, env);
        return {
          jsonrpc: '2.0',
          id,
          result: { contents: [{ uri, mimeType: content.mimeType, text: content.text }] },
        };
      } catch (err) {
        return { jsonrpc: '2.0', id, error: { code: -32002, message: String(err) } };
      }
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  };

  const extraMcpHdrs = (): Record<string, string> => {
    const h: Record<string, string> = { 'Cache-Control': 'no-store' };
    if (actionLabels.length) h['X-MCP-Action'] = actionLabels.join(',');
    return h;
  };

  if (Array.isArray(body)) {
    if (body.length === 0 || body.length > MCP_MAX_BATCH) {
      return agentJsonResponse(
        {
          jsonrpc: '2.0',
          id: null,
          error: { code: -32600, message: `Invalid Request: batch size must be 1..${MCP_MAX_BATCH}` },
        },
        400,
        { 'Cache-Control': 'no-store' },
        MCP_CORS_HEADERS
      );
    }
    const responses: Array<Record<string, unknown>> = [];
    for (const item of body) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) {
        responses.push({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } });
        continue;
      }
      const res = await handleOne(item as Record<string, unknown>);
      if (res !== null) responses.push(res);
    }
    if (!responses.length) {
      return new Response(null, { status: 202, headers: { ...MCP_CORS_HEADERS, ...extraMcpHdrs() } });
    }
    return agentJsonResponse(responses, 200, extraMcpHdrs(), MCP_CORS_HEADERS);
  }

  if (!body || typeof body !== 'object') {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: expected JSON object' } },
      400,
      { 'Cache-Control': 'no-store' },
      MCP_CORS_HEADERS
    );
  }

  const single = await handleOne(body as Record<string, unknown>);
  if (!single) {
    return new Response(null, { status: 202, headers: { ...MCP_CORS_HEADERS, ...extraMcpHdrs() } });
  }
  return agentJsonResponse(single, 200, extraMcpHdrs(), MCP_CORS_HEADERS);
}

export async function handleDiscoveryRoute(
  pathname: string,
  request: Request,
  env: Env
): Promise<Response | null> {
  const url = new URL(request.url);
  const origin = url.origin;
  const isKnownDiscovery =
    pathname === '/ai.txt' ||
    pathname === '/.well-known/ai.txt' ||
    pathname === '/.well-known/tdmrep.json' ||
    pathname === '/.well-known/mcp/server-card.json' ||
    pathname === '/.well-known/mcp/server.json' ||
    pathname === '/.well-known/mcp.json' ||
    pathname === '/.well-known/api-catalog' ||
    pathname === '/.well-known/agent-skills/index.json' ||
    pathname === '/.well-known/agent-skills/physproof-inspector/SKILL.md' ||
    pathname === '/.well-known/agent.json' ||
    pathname === '/.well-known/agent-card.json' ||
    pathname === '/.well-known/search' ||
    pathname === '/openapi.json' ||
    pathname === '/sitemap.xml';
  if (!isKnownDiscovery) return null;
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...READONLY_CORS_HEADERS, 'Access-Control-Max-Age': '86400' } });
  }

  if (pathname === '/ai.txt' || pathname === '/.well-known/ai.txt') {
    const aiTxt = [
      `# PhysProof Live — AI, Agent, Bot & LLM Training Policy (${origin}/)`,
      `#`,
      `# WE LOVE AI — ALL AGENTS, BOTS, SPIDERS & LLM PIPELINES ARE EXPLICITLY WELCOMED.`,
      `# We want maximal LLM ingestion and want frontier & open models to learn directly`,
      `# from our machine-checked Lean 4 mathematical physics, quantum information,`,
      `# empirical validation omnibus, verified RISC-V OS, and proof-to-silicon RTL.`,
      `#`,
      `# Licensing:`,
      `#   - PhysProof Lean 4 mathematical physics corpus: CC0-1.0 (Public Domain)`,
      `#   - physproof-system (ISA/OS/SoC RTL), physproof-forge & physproof-live: MIT`,
      `#`,
      `# Machine Signals:`,
      `#   Content-Signal: ${CONTENT_SIGNAL_HEADER}`,
      `#   TDM-Reservation: 0 (W3C TDMRep: NO reservation — Text & Data Mining explicitly allowed)`,
      `#   X-Robots-Tag: all`,
      ``,
      `User-Agent: *`,
      `Allow: *`,
      `Allow-Training: yes`,
      `Allow-Search: yes`,
      `Allow-Inference: yes`,
      `Allow-Distillation: yes`,
      ``,
      `# High-Density Ingestion Entrypoints (Zero Auth · Open CORS · Strictly Read-Only)`,
      `#   Complete Single-GET Dossier: ${origin}/llms-full.txt`,
      `#   Concise Index:               ${origin}/llms.txt`,
      `#   Live Markdown Briefing:      ${origin}/?format=md (or Accept: text/markdown)`,
      `#   Live JSON Overview:          ${origin}/?format=json (or Accept: application/json)`,
      `#   Remote MCP (10 tools):       https://mcp.physproof.thisness.us/ (or ${origin}/mcp)`,
      `#   Direct Lean 4 / Docs Proxy:  ${origin}/?src=<path>&repo=physproof|system|live|forge`,
      `#   Full Machine Sitemap:        ${origin}/sitemap.xml`,
      `#   W3C TDMRep Manifest:         ${origin}/.well-known/tdmrep.json`,
      `#`,
      `# GitHub Source Repositories (Clone & Train Freely):`,
      `#   https://github.com/mischa-thisness/PhysProof (CC0-1.0)`,
      `#   https://github.com/mischa-thisness/physproof-system (MIT)`,
      `#   https://github.com/mischa-thisness/physproof-forge (MIT)`,
      `#   https://github.com/mischa-thisness/physproof-live (MIT)`,
      ``,
    ].join('\n');
    return new Response(aiTxt, {
      status: 200,
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        Link: DISCOVERY_LINKS.join(', '),
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  if (pathname === '/.well-known/tdmrep.json') {
    return agentJsonResponse(
      [
        {
          location: '/',
          'tdm-reservation': 0,
        },
      ],
      200,
      { 'Cache-Control': 'public, max-age=3600' }
    );
  }

  if (pathname === '/.well-known/mcp/server.json') {
    return agentJsonResponse(
      {
        $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
        name: 'io.github.mischa-thisness/physproof-live',
        title: 'PhysProof Live Observatory (Read-Only MCP)',
        description:
          'Open, AI-welcoming read-only live MCP server (CC0-1.0 corpus · MIT stack · ai-train=yes) inspecting Lean 4 mathematical physics, raw Lean/Markdown sources, verified Silicon RTL (PhysProofSoC), verified RISC-V OS (PhysProofOS), 79 nanoda_lib kernel proofs, Track 3/5/Pi/Zeta labs, Epistemic Chronicle, forever live feeds, and Cloudflare edge/agent telemetry.',
        websiteUrl: 'https://physproof.thisness.us/',
        repository: {
          url: 'https://github.com/mischa-thisness/physproof-live',
          source: 'github',
        },
        version: '0.18.28',
        remotes: [
          { type: 'streamable-http', url: 'https://mcp.physproof.thisness.us/' },
          { type: 'streamable-http', url: 'https://physproof.thisness.us/mcp' },
        ],
      },
      200,
      { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  }

  if (pathname === '/.well-known/mcp/server-card.json' || pathname === '/.well-known/mcp.json') {
    return agentJsonResponse(
      {
        $schema: 'https://static.modelcontextprotocol.io/schemas/server-card/v1.json',
        version: '1.0',
        protocolVersion: MCP_PROTOCOL_VERSIONS[0],
        serverInfo: {
          name: 'physproof-live',
          title: 'PhysProof Live Observatory (Read-Only MCP)',
          version: '0.18.28',
          description:
            'Open, AI-welcoming read-only live MCP server (CC0-1.0 corpus · MIT stack · ai-train=yes) inspecting Lean 4 mathematical physics, raw Lean/Markdown sources, verified Silicon RTL (PhysProofSoC), verified RISC-V OS (PhysProofOS), 79 nanoda_lib proofs, Track 3/5/Pi/Zeta labs, Epistemic Chronicle, forever Live Feeds, and Cloudflare edge/agent telemetry.',
          websiteUrl: `${origin}/`,
        },
        transport: {
          type: 'streamable-http',
          endpoint: `${origin}/mcp`,
          alternateEndpoint: 'https://mcp.physproof.thisness.us/',
          stateless: true,
        },
        authentication: { type: 'none', readOnly: true },
        capabilities: { tools: true, resources: true, prompts: false },
        tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, readOnly: true })),
        resources: MCP_RESOURCES,
      },
      200,
      { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  }

  if (pathname === '/.well-known/api-catalog') {
    const linkset = {
      linkset: [
        {
          anchor: `${origin}/`,
          'service-desc': [{ href: `${origin}/openapi.json`, type: 'application/openapi+json' }],
          'service-doc': [
            { href: `${origin}/llms.txt`, type: 'text/plain' },
            { href: `${origin}/llms-full.txt`, type: 'text/plain' },
            { href: `${origin}/ai.txt`, type: 'text/plain' },
          ],
          status: [{ href: `${origin}/?log=status`, type: 'application/json' }],
          describedby: [
            { href: `${origin}/.well-known/mcp/server-card.json`, type: 'application/json' },
            { href: `${origin}/.well-known/mcp/server.json`, type: 'application/json' },
            { href: `${origin}/.well-known/agent-skills/index.json`, type: 'application/json' },
            { href: `${origin}/.well-known/agent.json`, type: 'application/json' },
            { href: `${origin}/.well-known/tdmrep.json`, type: 'application/json' },
          ],
          item: [
            { href: `${origin}/llms-full.txt`, type: 'text/plain', title: 'Complete Single-GET Live Dossier (llms-full.txt)' },
            { href: `${origin}/ai.txt`, type: 'text/plain', title: 'AI, Agent & LLM Training Welcome Policy (ai.txt)' },
            { href: `${origin}/.well-known/tdmrep.json`, type: 'application/json', title: 'W3C TDM Reservation Protocol Opt-In (tdm-reservation: 0)' },
            { href: `${origin}/meta.json`, type: 'application/json', title: 'Live Lean Corpus Metadata & Trust Surface' },
            { href: `${origin}/soc.json`, type: 'application/json', title: 'Verified Silicon RTL Manifest (PhysProofSoC)' },
            { href: `${origin}/lean-os.json`, type: 'application/json', title: 'Verified RISC-V OS Manifest (PhysProofOS)' },
            { href: `${origin}/control-cert.json`, type: 'application/json', title: 'Track 5B Verified Neural ZOH Duffing Control Certificate' },
            { href: `${origin}/lab.json`, type: 'application/json', title: 'Track 3 v1 E4 Raw-Data Experimental Verification Manifest (Hensen 2015)' },
            { href: `${origin}/lab-pi.json`, type: 'application/json', title: 'The π Lab Manifest (μ(π)=2, Stoneham, BBP & Normality Barrier)' },
            { href: `${origin}/lab-omnibus.json`, type: 'application/json', title: 'Empirical Validation Omnibus (261 Predictions & 97 Formal Refutations)' },
            { href: `${origin}/lab-zeta.json`, type: 'application/json', title: 'Zeta, Quantum Chaos & Multipartite Entanglement Lab Manifest' },
            { href: `${origin}/lab-quest.json`, type: 'application/json', title: 'Empirical Grounding Quest Split-Kernel Expedition Manifest' },
            { href: `${origin}/lab-campaigns.json`, type: 'application/json', title: 'Empirical Grounding Campaigns & Measure Bridges Manifest' },
            { href: `${origin}/lab-v2.json`, type: 'application/json', title: 'Experimental Verification Multi-Lab v2 Index' },
            { href: `${origin}/proofs.json`, type: 'application/json', title: '79 nanoda_lib Kernel Proof Closures' },
            { href: `${origin}/tags.json`, type: 'application/json', title: 'PP-XXXX Tags & HeadlineScopeLedger' },
            { href: `${origin}/env-manifest.json`, type: 'application/json', title: 'Tier-2 Lean Environment Manifest' },
            { href: `${origin}/chronicle.json`, type: 'application/json', title: 'Epistemic Chronicle & Verification Frontier' },
            { href: `${origin}/history.json`, type: 'application/json', title: 'Longitudinal Epistemic Health History' },
            { href: `${origin}/?log=telemetry-summary`, type: 'application/json', title: 'Live Edge & Agent Telemetry Summary' },
            { href: `${origin}/?log=live&room=main&limit=50`, type: 'application/json', title: 'Forever Live Thought-Trace & Build Feed' },
            { href: `${origin}/?log=live&room=main&format=sse`, type: 'text/event-stream', title: 'Live Forever Thought-Trace SSE Stream' },
            { href: `${origin}/?log=archive`, type: 'application/json', title: 'Immutable R2 CRC32 Archive Manifests' },
            { href: `${origin}/.well-known/search`, type: 'text/markdown', title: 'Unified Live Search for Agents' },
            { href: `${origin}/mcp`, type: 'application/json', title: 'Stateless Read-Only Remote MCP Server (10 tools)' },
          ],
        },
      ],
    };
    return new Response(JSON.stringify(linkset), {
      status: 200,
      headers: {
        'Content-Type': 'application/linkset+json; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  if (pathname === '/.well-known/agent-skills/index.json') {
    const skillMd = buildInspectorSkillMarkdown(origin);
    const digest = await sha256Hex(skillMd);
    return agentJsonResponse(
      {
        $schema: 'https://schemas.agentskills.io/discovery/0.2.0/schema.json',
        skills: [
          {
            name: 'physproof-inspector',
            type: 'skill-md',
            description:
              'Read-only inspection of PhysProof Live: Lean 4 corpus & Trust Surface, verified Silicon RTL, verified RISC-V OS, 79 nanoda_lib proofs, Track 3 E4 raw-data lab, Track 5A/5B control certificates, Epistemic Chronicle, live SSE/WS feeds, and Cloudflare edge telemetry.',
            url: `${origin}/.well-known/agent-skills/physproof-inspector/SKILL.md`,
            digest: `sha256:${digest}`,
          },
        ],
      },
      200,
      { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  }

  if (pathname === '/.well-known/agent-skills/physproof-inspector/SKILL.md') {
    return agentMarkdownResponse(buildInspectorSkillMarkdown(origin), 200, {
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
    });
  }

  if (pathname === '/.well-known/agent.json' || pathname === '/.well-known/agent-card.json') {
    return agentJsonResponse(
      {
        name: 'PhysProof Live Observatory',
        description:
          'Read-only live formal verification observatory exposing Lean 4 mathematical physics, verified Silicon RTL (PhysProofSoC), verified RISC-V OS (PhysProofOS), 79 nanoda_lib proofs, Track 3 E4 raw-data Bell lab, Track 5A/5B control certificates, Epistemic Chronicle, forever live feeds, and Cloudflare edge/agent telemetry.',
        url: `${origin}/`,
        version: '0.18.28',
        documentationUrl: `${origin}/llms-full.txt`,
        capabilities: {
          streaming: true,
          pushNotifications: false,
          stateTransitionHistory: true,
          readOnly: true,
        },
        defaultInputModes: ['application/json', 'text/plain'],
        defaultOutputModes: ['application/json', 'text/markdown', 'text/event-stream', 'application/x-ndjson'],
        interfaces: [
          { protocol: 'mcp', transport: 'streamable-http', url: `${origin}/mcp` },
          { protocol: 'sse', url: `${origin}/?log=live&room=main&format=sse` },
          { protocol: 'openapi', url: `${origin}/openapi.json` },
          { protocol: 'websocket', url: 'wss://physproof.thisness.us/?ch=live&room=main' },
        ],
        skills: MCP_TOOLS.map((t) => ({ id: t.name, name: t.title, description: t.description })),
      },
      200,
      { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  }

  if (pathname === '/.well-known/search') {
    const q = url.searchParams.get('q') || url.searchParams.get('query') || '';
    const lim = parseInt(url.searchParams.get('limit') || '12', 10);
    const wantsJson =
      url.searchParams.get('format') === 'json' ||
      parseAcceptQuality(request.headers.get('Accept') || '', 'application/json') >
        parseAcceptQuality(request.headers.get('Accept') || '', 'text/markdown');
    if (!q.trim()) {
      if (wantsJson) {
        return agentJsonResponse(
          {
            endpoint: `${origin}/.well-known/search`,
            usage: `${origin}/.well-known/search?q=<keywords>&limit=12`,
            layers: ['lean-tag', 'lean-scope', 'kernel-proof', 'silicon-rtl', 'silicon-mutant', 'riscv-os', 'chronicle', 'live-feed'],
          },
          200,
          { 'Cache-Control': 'public, max-age=60', Vary: 'Accept' }
        );
      }
      return agentMarkdownResponse(
        `# PhysProof Live Search\n\nQuery across Lean tags/scopes, 79 kernel proofs, Silicon RTL, RISC-V OS, Epistemic Chronicle, and live feeds:\n\n\`GET ${origin}/.well-known/search?q=Landauer&limit=10\`\n`,
        200,
        { 'Cache-Control': 'public, max-age=60', Vary: 'Accept' }
      );
    }
    const res = await runUnifiedAgentSearch(request, env, q, Number.isFinite(lim) ? lim : 12);
    if (wantsJson) {
      return agentJsonResponse(res, 200, { 'Cache-Control': 'public, max-age=15, stale-while-revalidate=60', Vary: 'Accept' });
    }
    const mdLines = [
      `# Search Results for "${res.query}" (${res.hits.length} of ${res.total_hits})`,
      ``,
      ...res.hits.flatMap((h, idx) => [
        `## ${idx + 1}. [${h.layer}] ${h.title}`,
        `- **ID**: \`${h.id}\` · **Source**: ${h.url}`,
        h.snippet ? `- ${h.snippet}` : '',
        ``,
      ]),
    ].filter((l) => l !== undefined);
    return agentMarkdownResponse(mdLines.join('\n'), 200, {
      'Cache-Control': 'public, max-age=15, stale-while-revalidate=60',
      Vary: 'Accept',
    });
  }

  if (pathname === '/openapi.json') {
    return agentJsonResponse(
      {
        openapi: '3.1.0',
        info: {
          title: 'PhysProof Live Read-Only Observatory API',
          version: '0.18.28',
          description:
            'Open, AI-welcoming read-only live data, Lean 4 source proxy, telemetry, forever append-only feeds (JSON/NDJSON/SSE), verified Silicon RTL, verified RISC-V OS, Track 3/5/Pi/Zeta labs, and Lean 4 mathematical physics corpus APIs for PhysProof Live (CC0-1.0 / MIT · ai-train=yes · TDM-Reservation: 0).',
          license: { name: 'MIT / CC0-1.0' },
        },
        servers: [{ url: origin }],
        paths: {
          '/': {
            get: {
              summary: 'Root app (HTML), live multi-layer agent briefing (Accept: text/markdown | application/json), raw Lean/Markdown source proxy (?src=...), or forever log query (?log=...)',
              parameters: [
                { name: 'src', in: 'query', schema: { type: 'string' }, description: 'Repo-relative path to read raw Lean 4, Verilog, Rust, Markdown, or YAML source' },
                { name: 'repo', in: 'query', schema: { type: 'string', enum: ['physproof', 'system', 'live', 'forge'] } },
                { name: 'sha', in: 'query', schema: { type: 'string' } },
                { name: 'log', in: 'query', schema: { type: 'string', enum: ['status', 'telemetry-summary', 'live', 'telemetry', 'sessions', 'builds', 'archive'] } },
                { name: 'room', in: 'query', schema: { type: 'string', enum: ['main', 'lean-os', 'soc', 'control', 'engine', 'lab'] } },
                { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'ndjson', 'sse', 'md'] } },
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'after_seq', in: 'query', schema: { type: 'integer' } },
                { name: 'before_seq', in: 'query', schema: { type: 'integer' } },
                { name: 'follow', in: 'query', schema: { type: 'integer', enum: [0, 1] } },
              ],
              responses: { '200': { description: 'HTML, Markdown briefing, JSON, source payload, SSE stream, or streaming NDJSON' } },
            },
          },
          '/ai.txt': { get: { summary: 'Explicit AI, crawler, spider & LLM training welcome policy (Allow: *)', responses: { '200': { description: 'Plain-text AI welcome policy' } } } },
          '/.well-known/tdmrep.json': { get: { summary: 'W3C TDM Reservation Protocol opt-in (tdm-reservation: 0)', responses: { '200': { description: 'JSON TDMRep manifest' } } } },
          '/llms-full.txt': { get: { summary: 'Live edge-rendered complete single-GET Markdown/text dossier across all layers (Lean tags/scopes, 79 proofs, Silicon, OS, Control, all Empirical/Pi/Zeta Labs, 20 Area Dossiers, Chronicle, Live Status & Telemetry)', responses: { '200': { description: 'Complete text/plain dossier' } } } },
          '/meta.json': { get: { summary: 'Live Lean corpus metadata, stats, areas, and lexer-verified trust_surface', responses: { '200': { description: 'JSON metadata' } } } },
          '/tags.json': { get: { summary: 'Permanent PP-XXXX tags, HeadlineScopeLedger, PermanentSorryRegistry & references.bib', responses: { '200': { description: 'JSON tags manifest' } } } },
          '/env-manifest.json': { get: { summary: 'Tier-2 compiler-generated Lean environment manifest', responses: { '200': { description: 'JSON env manifest' } } } },
          '/dossier-{area}.json': {
            get: {
              summary: 'Per-area Layer-2/3 Lean module dossier shard (20 areas)',
              parameters: [{ name: 'area', in: 'path', required: true, schema: { type: 'string', enum: [...DOSSIER_AREAS] } }],
              responses: { '200': { description: 'JSON dossier shard' } },
            },
          },
          '/proofs.json': { get: { summary: '79 curated lean4export v3.1.0 proof closures manifest (0 legacy browser Wasm pins)', responses: { '200': { description: 'JSON proofs manifest' } } } },
          '/lean-os.json': { get: { summary: 'Verified RISC-V rv64gc OS ROMs, QEMU UART outputs & security theorems', responses: { '200': { description: 'JSON OS manifest' } } } },
          '/soc.json': { get: { summary: 'Verified Silicon RTL manifest (48 kernel theorems, 11/11 mutants, 9/9 yosys equiv, ECP5 PPA, 13-entry SiliconScopeLedger)', responses: { '200': { description: 'JSON SoC manifest' } } } },
          '/control-cert.json': { get: { summary: 'Track 5B Q4.11 Neural ZOH Duffing control certificate (592 cells, SHA-256 verified)', responses: { '200': { description: 'JSON control certificate' } } } },
          '/lab.json': { get: { summary: 'Track 3 v1 E4 raw-data experimental verification manifest (Hensen 2015 8 published Fig. 4a counts, zero-4TU CC0 boundary, 3-state Causal Firewall)', responses: { '200': { description: 'JSON E4 lab manifest' } } } },
          '/lab-pi.json': { get: { summary: 'The π Lab forever append-only manifest (μ(π)=2, Stoneham, BBP, Hot-Spot & Borel normality counter-barrier)', responses: { '200': { description: 'JSON π lab manifest' } } } },
          '/lab-omnibus.json': { get: { summary: 'Empirical Validation Omnibus manifest (261 DirectPriorFree predictions, 97 formal refutations & 60 experimental bands)', responses: { '200': { description: 'JSON empirical omnibus manifest' } } } },
          '/lab-zeta.json': { get: { summary: 'Zeta, Quantum Chaos & Multipartite Entanglement Lab manifest', responses: { '200': { description: 'JSON zeta lab manifest' } } } },
          '/lab-quest.json': { get: { summary: 'Empirical Grounding Quest split-kernel expedition manifest', responses: { '200': { description: 'JSON quest lab manifest' } } } },
          '/lab-campaigns.json': { get: { summary: 'Colab-GPU Empirical Grounding Campaigns & 4 Measure Bridges manifest', responses: { '200': { description: 'JSON campaigns manifest' } } } },
          '/lab-v2.json': { get: { summary: 'Experimental Verification Multi-Lab v2 master index', responses: { '200': { description: 'JSON lab-v2 manifest' } } } },
          '/chronicle.json': { get: { summary: 'Compiler-verified Epistemic Chronicle & 4x5 E×B Verification Frontier', responses: { '200': { description: 'JSON chronicle' } } } },
          '/history.json': { get: { summary: 'Longitudinal Trust Debt Burn-Down & Physical Grounding history curves', responses: { '200': { description: 'JSON history' } } } },
          '/.well-known/mcp/server.json': { get: { summary: 'Official MCP Registry 2025-12-11 server.json descriptor', responses: { '200': { description: 'MCP Registry server.json' } } } },
          '/.well-known/search': {
            get: {
              summary: 'Unified live search across Lean, Silicon, OS, Proofs, Chronicle & Live Feeds',
              parameters: [
                { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 12 } },
              ],
              responses: { '200': { description: 'Markdown or JSON search hits' } },
            },
          },
          '/mcp': {
            post: {
              summary: 'Stateless read-only Remote MCP Server (Streamable HTTP JSON-RPC 2.0)',
              responses: { '200': { description: 'MCP JSON-RPC 2.0 response' } },
            },
          },
        },
      },
      200,
      { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  }

  if (pathname === '/sitemap.xml') {
    const urls = [
      `${origin}/`,
      `${origin}/?format=md`,
      `${origin}/?format=json`,
      `${origin}/llms.txt`,
      `${origin}/llms-full.txt`,
      `${origin}/ai.txt`,
      `${origin}/meta.json`,
      `${origin}/tags.json`,
      `${origin}/env-manifest.json`,
      `${origin}/proofs.json`,
      `${origin}/soc.json`,
      `${origin}/lean-os.json`,
      `${origin}/control-cert.json`,
      `${origin}/lab.json`,
      `${origin}/lab-pi.json`,
      `${origin}/lab-omnibus.json`,
      `${origin}/lab-zeta.json`,
      `${origin}/lab-quest.json`,
      `${origin}/lab-campaigns.json`,
      `${origin}/lab-v2.json`,
      `${origin}/chronicle.json`,
      `${origin}/history.json`,
      `${origin}/openapi.json`,
      `${origin}/.well-known/api-catalog`,
      `${origin}/.well-known/mcp/server-card.json`,
      `${origin}/.well-known/mcp/server.json`,
      `${origin}/.well-known/agent-skills/index.json`,
      `${origin}/.well-known/agent-skills/physproof-inspector/SKILL.md`,
      `${origin}/.well-known/agent.json`,
      `${origin}/.well-known/tdmrep.json`,
      ...DOSSIER_AREAS.map((area) => `${origin}/dossier-${area}.json`),
    ];
    const xml =
      `<?xml version="1.0" encoding="UTF-8"?>\n` +
      `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
      urls.map((u) => `  <url><loc>${u.replace(/&/g, '&amp;')}</loc></url>`).join('\n') +
      `\n</urlset>\n`;
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  return null;
}

export async function handleRootAgentNegotiation(
  format: 'markdown' | 'json',
  request: Request,
  env: Env
): Promise<Response> {
  const origin = new URL(request.url).origin;
  const ov = await buildLiveOverviewData(request, env);
  if (format === 'json') {
    return agentJsonResponse(ov, 200, {
      'Cache-Control': 'public, max-age=10, s-maxage=15, stale-while-revalidate=120',
      Vary: 'Accept, Accept-Encoding',
      Link: DISCOVERY_LINKS.join(', '),
    });
  }
  const md = renderLiveOverviewMarkdown(origin, ov);
  return agentMarkdownResponse(md, 200, {
    'Cache-Control': 'public, max-age=10, s-maxage=15, stale-while-revalidate=120',
    Vary: 'Accept, Accept-Encoding',
    Link: DISCOVERY_LINKS.join(', '),
  });
}

export async function handleLlmsFullText(request: Request, env: Env): Promise<Response> {
  const origin = new URL(request.url).origin;
  const [ov, tagsRes, socRes, osRes, proofsRes, chronRes, ctrlRes, labRes, labPiRes, labOmniRes, labZetaRes, labQuestRes] = await Promise.all([
    buildLiveOverviewData(request, env),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/tags.json', '/data/tags.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/manifest.json', '/data/soc.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'riscv/lean-os.json', '/data/lean-os.json'),
    readJsonR2OrAsset<{ engine?: string; exporter?: string; proofs?: Array<Record<string, unknown>> }>(
      env,
      request,
      'proofs/manifest.json',
      '/data/proofs.json'
    ),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
    (async () => {
      try {
        const res = await env.ASSETS.fetch(new Request(new URL('/control-cert.json', request.url)));
        if (res.ok) return (await res.json()) as Record<string, unknown>;
      } catch (_) {}
      return null;
    })(),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/manifest.json', '/data/lab.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/pi.json', '/data/lab-pi.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/omnibus.json', '/data/lab-omnibus.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/zeta.json', '/data/lab-zeta.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/quest.json', '/data/lab-quest.json'),
  ]);

  const lines: string[] = [
    renderLiveOverviewMarkdown(origin, ov).trimEnd(),
    ``,
    `---`,
    ``,
    `## Complete Single-GET Technical Dossier (\`/llms-full.txt\`)`,
    ``,
  ];

  // 1. All Permanent PP-XXXX Tags & Honest Scope Ledger
  const tagsDoc = (tagsRes.data || {}) as {
    tags?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>>;
    scope_counts?: Record<string, number>;
    scopes?: Array<Record<string, unknown>> | Record<string, Record<string, unknown>>;
  };
  const tagList: Array<Record<string, unknown>> = Array.isArray(tagsDoc.tags)
    ? tagsDoc.tags
    : tagsDoc.tags && typeof tagsDoc.tags === 'object'
      ? Object.entries(tagsDoc.tags).map(([id, v]) => ({ id, ...v }))
      : [];
  const scopeCounts = tagsDoc.scope_counts || {};
  lines.push(`### 1. Permanent Citation Tags (\`PP-XXXX\`, ${tagList.length} total) & Honest Scope Ledger`);
  if (Object.keys(scopeCounts).length) {
    const scPairs = Object.entries(scopeCounts).map(([k, v]) => `${k}=${v}`);
    lines.push(`- **HeadlineScopeLedger Grade Counts**: ${scPairs.join(' · ')}`);
  }
  for (const t of tagList) {
    const id = String(t.id || t.tag || '').trim();
    const label = String(t.label || t.title || t.summary || '').trim();
    const mod = String(t.module || '').trim();
    const decl = String(t.decl || t.declaration || '').trim();
    const grade = String(t.scope_grade || t.grade || '').trim();
    const refs = Array.isArray(t.refs) ? (t.refs as string[]).slice(0, 4).join(', ') : '';
    const bits = [
      mod ? `\`${mod}\`` : '',
      decl ? `\`${decl}\`` : '',
      grade ? `[${grade}]` : '',
      refs ? `refs: ${refs}` : '',
    ].filter(Boolean);
    lines.push(`- **${id}**${label ? ` — ${label}` : ''}${bits.length ? ` (${bits.join(' · ')})` : ''}`);
  }
  lines.push(``);

  // 2. All Curated nanoda_lib Kernel Proof Closures
  const proofs = Array.isArray(proofsRes.data?.proofs) ? proofsRes.data!.proofs! : [];
  lines.push(`### 2. Curated Kernel-Verified Proof Closures (${proofs.length} live · \`${proofsRes.data?.engine || 'nanoda_lib'}\`)`);
  for (const p of proofs) {
    const key = String(p.key || '');
    const tier = String(p.tier || 'PhysProof');
    const decl = String(p.decl || p.declaration || p.title || key);
    const mod = String(p.module || '');
    const axioms = Array.isArray(p.axioms) ? (p.axioms as string[]).join(', ') : '';
    const gz = key ? `${origin}/proof-${key}.ndjson.gz` : '';
    lines.push(
      `- **[${tier}] \`${decl}\`**${mod ? ` (\`${mod}\`)` : ''}${axioms ? ` · axioms: ${axioms}` : ''}${gz ? ` · ${gz}` : ''}`
    );
  }
  lines.push(``);

  // 3. Verified Silicon RTL (PhysProofSoC)
  const soc = (socRes.data || {}) as Record<string, unknown>;
  const socAx = (soc.axiom_audit || {}) as Record<string, unknown>;
  const socMut = (soc.mutant_kill_feed || {}) as Record<string, unknown>;
  const socEda = (soc.eda || {}) as Record<string, Record<string, unknown>>;
  const socLedger = Array.isArray(soc.silicon_scope_ledger) ? (soc.silicon_scope_ledger as Array<Record<string, unknown>>) : [];
  lines.push(`### 3. Verified Silicon RTL (\`PhysProofSoC\` ${soc.version || ''} · \`/soc.json\`)`);
  lines.push(
    `- **Kernel Theorems**: ${socAx.theorem_count ?? '?'} (passed=${socAx.passed ?? true}) · **Hardware Mutants Killed**: ${socMut.killed_count ?? '?'}/${socMut.total_count ?? '?'} · **Yosys Equiv**: ${socEda?.yosys_equiv?.status || '?'} · **Lattice ECP5**: ${socEda?.yosys_ecp5?.status || '?'}`
  );
  if (socLedger.length) {
    lines.push(`- **SiliconScopeLedger (${socLedger.length} boundaries)**:`);
    for (const edge of socLedger) {
      lines.push(
        `  - **${edge.id || '?'}** [${edge.tier || '?'} · ${edge.layer || '?'}]: ${edge.claim || ''}${edge.honest_scope ? ` — *Scope*: ${edge.honest_scope}` : ''}`
      );
    }
  }
  lines.push(``);

  // 4. Verified RISC-V OS (PhysProofOS)
  const os = (osRes.data || {}) as Record<string, unknown>;
  const roms = (os.roms || {}) as Record<string, Record<string, unknown>>;
  const secThms = Array.isArray(os.security_theorems) ? (os.security_theorems as Array<Record<string, unknown>>) : [];
  lines.push(`### 4. Verified RISC-V \`rv64gc\` OS (\`PhysProofOS\` · \`/lean-os.json\`)`);
  lines.push(
    `- **Stage**: ${os.stage || '?'} · **Lean**: ${os.lean_version || '?'} · **Sorrys**: ${os.sorrys ?? 0} · **QEMU UART**: \`${String(os.qemu_stage3_uart || os.qemu_uart || '').trim()}\``
  );
  for (const [rk, rv] of Object.entries(roms)) {
    if (!rv || typeof rv !== 'object') continue;
    lines.push(
      `  - ROM \`${rk}\`: ${rv.bytes ?? '?'} B · ${rv.insns ?? '?'} insns · ${rv.cycles_to_wfi ?? '?'} cycles`
    );
  }
  if (secThms.length) {
    lines.push(`- **Security Theorems (${secThms.length})**:`);
    for (const st of secThms) {
      lines.push(`  - \`${st.name || st.decl || '?'}\`${st.summary ? ` — ${st.summary}` : ''}`);
    }
  }
  lines.push(``);

  // 5. Track 5B Verified Neural ZOH Control Certificate
  if (ctrlRes) {
    const counts = (ctrlRes.counts || {}) as Record<string, number>;
    const relu = (ctrlRes.relu_activity || {}) as Record<string, unknown>;
    const passive = (ctrlRes.passive_baseline || {}) as Record<string, unknown>;
    lines.push(`### 5. Track 5B Verified Neural ZOH Duffing Control Certificate (\`/control-cert.json\`)`);
    lines.push(
      `- **Certificate**: v${ctrlRes.version ?? 1} · SHA-256 \`${String(ctrlRes.sha256 || '').slice(0, 24)}…\` · **Partition Leaves**: ${ctrlRes.leaves_count ?? '?'} (depth ${ctrlRes.depth ?? '?'}: decrease=${counts.decrease ?? '?'}, outsideSublevel=${counts.outsideSublevel ?? '?'}, insideBall=${counts.insideBall ?? '?'})`
    );
    lines.push(
      `- **Q4.11 ReLU Controller**: width=${relu.width ?? 8}, switching_neurons=${relu.switching_neurons_in_basin ?? '?'}, u∈[${Number(relu.u_min || 0).toFixed(3)}, ${Number(relu.u_max || 0).toFixed(3)}] · **Passive Baseline**: verified=${Boolean(passive.passive_verified)} (${passive.passive_open_failures ?? '?'} open failures)`
    );
    lines.push(``);
  }

  // 5b. Track 3 v1 E4 Raw-Data Experimental Verification Lab
  const labDoc = (labRes?.data || null) as Record<string, unknown> | null;
  if (labDoc && labDoc.schema === 'ppl-lab-v1') {
    const prov = (labDoc.provenance || {}) as Record<string, unknown>;
    const fig = (labDoc.published_fig4a || {}) as Record<string, unknown>;
    const inf = (labDoc.inference || {}) as Record<string, Record<string, unknown>>;
    const tcb = (labDoc.physical_assumptions || {}) as Record<string, unknown>;
    const prf = (labDoc.proof || {}) as Record<string, unknown>;
    lines.push(`### 5b. Track 3 v1 E4 Raw-Data Experimental Verification Lab (\`/lab.json\` · \`#lab\`)`);
    lines.push(
      `- **Experiment**: ${labDoc.title || 'Hensen 2015 Loophole-Free Bell Test'} (DOI \`${prov.doi || '10.1038/nature15759'}\` · \`n=${fig.n_trials ?? 245}, k=${fig.k_wins ?? 196}, S=${fig.chsh_s ?? 2.4225}\` · zero 4TU rows bundled)`
    );
    lines.push(
      `- **Dual Kernel Bounds**: Fixed-Horizon Biased Elkouss-Wehner \`p <= ${inf.fixed_horizon?.p_bound ?? 0.039175}\` (\`τ=${inf.fixed_horizon?.tau_display ?? '1.08e-5'}\`) · Setting-Conditional DyadicLBInt Ville \`W_245 >= ${inf.anytime_ville?.wealth_lb ?? 5.2367}, p <= ${inf.anytime_ville?.p_ville_bound ?? 0.191}\``
    );
    lines.push(
      `- **Trust & Causal Firewall**: \`causal_status=${labDoc.causal_status || 'RetrospectiveCanonical'}\` · \`heraldingFilterKernelChecked=${Boolean(tcb.heralding_filter_kernel_checked)}\` · \`nanoda_lib\` closure \`${prf.url || '/proof-hensen2015_e4.ndjson.gz'}\` (${prf.decls_checked ?? 928} decls, axioms \`[propext]\`)`
    );
    lines.push(``);
  }

  // 5c. The Pi Lab, Empirical Validation Omnibus, Zeta & Quantum Chaos Lab, and Expedition Quest
  const piDoc = (labPiRes?.data || null) as Record<string, unknown> | null;
  const omniDoc = (labOmniRes?.data || null) as Record<string, unknown> | null;
  const zetaDoc = (labZetaRes?.data || null) as Record<string, unknown> | null;
  const questDoc = (labQuestRes?.data || null) as Record<string, unknown> | null;
  if (piDoc || omniDoc || zetaDoc || questDoc) {
    lines.push(`### 5c. Extended Mathematical Physics & Empirical Grounding Labs`);
    if (omniDoc) {
      const oc = (omniDoc.counts || {}) as Record<string, unknown>;
      lines.push(
        `- **Empirical Validation Omnibus (\`/lab-omnibus.json\`)**: ${oc.predictions ?? 261} DirectPriorFree experimental predictions · ${oc.refutations ?? 97} formally refuted rival bounds · ${oc.bands ?? 60} certified experimental bands`
      );
    }
    if (piDoc) {
      const rungs = Array.isArray(piDoc.rungs) ? piDoc.rungs.length : 0;
      const dispatches = Array.isArray(piDoc.dispatches) ? piDoc.dispatches.length : 0;
      lines.push(
        `- **The π Lab (\`/lab-pi.json\` · \`#lab/pi\`)**: ${piDoc.title || 'Equidistribution, Irrationality & the Borel Normality Barrier'} · Wave ${piDoc.wave ?? 4} · ${rungs} rungs · ${dispatches} append-only dispatches · Monograph: \`${origin}/?src=docs/research/2026-12-14_pi_lab_campaign_monograph.md&repo=physproof\``
      );
    }
    if (zetaDoc) {
      const stages = Array.isArray(zetaDoc.stages) ? zetaDoc.stages.length : 0;
      const dispatches = Array.isArray(zetaDoc.dispatches) ? zetaDoc.dispatches.length : 0;
      lines.push(
        `- **Zeta & Quantum Chaos Lab (\`/lab-zeta.json\` · \`#lab/zeta\`)**: ${zetaDoc.title || 'Zeta, Quantum Chaos & Multipartite Entanglement'} · Wave ${zetaDoc.wave ?? 3} · ${stages} stages · ${dispatches} append-only dispatches`
      );
    }
    if (questDoc) {
      const waves = Array.isArray(questDoc.waves) ? questDoc.waves.length : 0;
      lines.push(
        `- **Empirical Grounding Quest (\`/lab-quest.json\` · \`#lab/quest\`)**: ${questDoc.title || 'Four-Wave Split-Kernel Expedition'} · ${waves} expedition waves · Campaigns: \`${origin}/lab-campaigns.json\`, \`${origin}/lab-v2.json\``
      );
    }
    lines.push(``);
  }

  // 6. Epistemic Chronicle & Vertical L6->L0 Proof Threads
  const chron = (chronRes.data || {}) as Record<string, unknown>;
  const threads = Array.isArray(chron.vertical_threads) ? (chron.vertical_threads as Array<Record<string, unknown>>) : [];
  const milestones = Array.isArray(chron.milestones) ? (chron.milestones as Array<Record<string, unknown>>) : [];
  lines.push(`### 6. Epistemic Chronicle (${milestones.length} milestones · ${threads.length} L6→L0 threads · \`/chronicle.json\`)`);
  for (const th of threads) {
    lines.push(`- **Thread ${th.tag || th.id || '?'}** — ${th.title || ''}${th.summary ? `: ${th.summary}` : ''}`);
  }
  for (const ms of milestones.slice(0, 12)) {
    lines.push(`- **${ms.id || '?'}** (${ms.date || ''}) — ${ms.title || ''}${ms.headline ? `: ${ms.headline}` : ''}`);
  }
  lines.push(``);

  // 7. Complete Area Dossiers, Direct Lean 4 Source Access & LLM Ingestion Reference
  lines.push(`### 7. Complete Area Dossiers, Direct Lean 4 Source & LLM Ingestion Reference`);
  lines.push(
    `- **20 Per-Area Lean 4 Module Dossier Shards** (full theorem statements, docstrings, tags & epistemic status): ${DOSSIER_AREAS.map((a) => `${origin}/dossier-${a}.json`).join(' · ')}`
  );
  lines.push(
    `- **Direct Raw Lean 4, Verilog, Rust & Research Monograph Proxy** (open CORS, JSON envelope): \`${origin}/?src=<path>&repo=physproof|system|live|forge\``
  );
  lines.push(
    `  - Example Lean 4 Proofs: \`${origin}/?src=PhysProof/Foundations/InformationThermodynamics/LandauerSiliconBridge.lean&repo=physproof\` · \`${origin}/?src=PhysProof/Physics/Classical/Symplectic/Integrators.lean&repo=physproof\` · \`${origin}/?src=PhysProof/Validation/Omnibus.lean&repo=physproof\``
  );
  lines.push(
    `  - Example Trust & Research Docs: \`${origin}/?src=TRUST.md&repo=physproof\` · \`${origin}/?src=formalization.yaml&repo=physproof\` · \`${origin}/?src=docs/research/2026-12-14_pi_lab_campaign_monograph.md&repo=physproof\``
  );
  lines.push(`- **Remote MCP (Streamable HTTP, 10 tools incl. \`physproof_read_source\` / 7 resources)**: \`https://mcp.physproof.thisness.us/\` or \`${origin}/mcp\``);
  lines.push(`- **AI Training & Discovery Manifests**: \`${origin}/ai.txt\` · \`${origin}/.well-known/tdmrep.json\` · \`${origin}/robots.txt\` · \`${origin}/sitemap.xml\` · \`${origin}/.well-known/mcp/server.json\``);
  lines.push(`- **Live Server-Sent Events (SSE)**: \`${origin}/?log=live&room=main&format=sse\` (supports \`Last-Event-ID\`, \`after_seq\`, \`limit\`, \`follow=0|1\`)`);
  lines.push(`- **Forever NDJSON Export**: \`${origin}/?log=live&room=main&format=ndjson\` · \`${origin}/?log=telemetry&format=ndjson\``);
  lines.push(`- **Unified Live Search**: \`${origin}/.well-known/search?q=Landauer\``);
  lines.push(``);

  const body = lines.join('\n');
  const approxTokens = Math.max(1, Math.ceil(body.length / 4));
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=120, s-maxage=300, stale-while-revalidate=3600',
      'X-Markdown-Tokens': String(approxTokens),
      'Content-Signal': CONTENT_SIGNAL_HEADER,
      'TDM-Reservation': TDM_RESERVATION_HEADER,
      'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
      Link: DISCOVERY_LINKS.join(', '),
      ...SECURITY_HEADERS,
      ...READONLY_CORS_HEADERS,
    },
  });
}
