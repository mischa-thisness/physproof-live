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
 * - Open read-only CORS + Content-Signal headers + zero write mutations. Session records hold visitor details and are public.
 */

import { ALLOWLISTED_REPO_IDS, fetchAllowlistedSource } from './source_registry.ts';
import { decodePpleIndex, decodePpleShard } from './pple_decode.ts';
import { COUNTS } from '../public/counts_generated.js';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_ENTRIES,
  GLOSSARY_TRAILS,
  formatGlossaryProse,
  getGlossaryEntry,
  glossaryMetrics,
  searchGlossary,
} from '../public/glossary_data.js';
import {
  ALL_DOCS,
  PANEL_DOCS,
  REPO_SLUG,
  TRUST_CONTRACTS,
  lookupDocByToken,
  searchDocsCatalog,
} from '../public/docs_data.js';
import {
  prepareAgentSearchQuery,
  scoreAgentText,
} from '../public/search_concepts.js';
import {
  ALIASES as LAB_CARD_ALIASES,
  CARDS as LAB_CARDS,
  GRADE as LAB_CARD_GRADE,
  STATUS as LAB_CARD_STATUS,
  THEMES as LAB_CARD_THEMES,
} from '../public/lab_cards.js';
import { ALL_PAPERS, PAPER_PLACES, paperAt } from '../public/papers.js';
import { PILLAR_CATALOG, STACK_GRADES, summarizePillars } from '../public/pillars_popover.js';

export const CONTENT_SIGNAL_HEADER = 'search=yes, ai-input=yes, ai-train=yes, use=full';
export const TDM_RESERVATION_HEADER = '0';
export const X_ROBOTS_TAG_HEADER = 'all';

export const READONLY_CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Accept, Content-Type, If-None-Match, Mcp-Session-Id, MCP-Protocol-Version',
  'Access-Control-Expose-Headers':
    'ETag, X-Corpus-Source, X-Edge-Cache, X-Markdown-Tokens, Content-Signal, TDM-Reservation, X-Robots-Tag, Link, Mcp-Session-Id, MCP-Protocol-Version, X-MCP-Action, X-PhysProof-Ed25519-Sig, X-PhysProof-CRC32',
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
  '</datasets.json>; rel="describedby"; type="application/ld+json"',
  '</ro-crate-metadata.json>; rel="describedby"; type="application/ld+json"',
  '</openapi.json>; rel="service-desc"; type="application/openapi+json"',
  '</feed.xml>; rel="alternate"; type="application/atom+xml"',
  '</CITATION.cff>; rel="cite-as"; type="text/yaml"',
  '</llms.txt>; rel="alternate"; type="text/plain"',
  '</llms-full.txt>; rel="alternate"; type="text/plain"',
  '</ai.txt>; rel="alternate"; type="text/plain"',
];

const MCP_PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];

export type LiveRoomId = 'main' | 'lean-os' | 'soc' | 'lab' | 'control' | 'engine';

export interface LiveRoomDescriptor {
  id: LiveRoomId;
  label: string;
  short_label: string;
  layer: string;
  mode: 'primary' | 'campaign' | 'on-demand';
  hash_route: string;
  description: string;
}

export const LIVE_ROOM_REGISTRY: readonly LiveRoomDescriptor[] = [
  {
    id: 'main',
    label: 'PhysProof Lean',
    short_label: 'PHYSPROOF',
    layer: 'L6 Lean 4 + Mathlib',
    mode: 'primary',
    hash_route: '/#live',
    description:
      'Primary forever thought-trace, Lean 4 proof compilation, expedition dispatches, and Colab High-RAM build telemetry for mischa-thisness/PhysProof.',
  },
  {
    id: 'lean-os',
    label: 'Lean OS (RV64GC)',
    short_label: 'LEAN OS',
    layer: 'L2–L4 Formally Modelled RISC-V OS',
    mode: 'primary',
    hash_route: '/#os',
    description:
      'Verified RISC-V rv64gc firmware, Aeneas/Lean 4 proofs, kernel-verified superoptimization (0 bv_decide in Superopt*; <=8 Stage-1 bv_decide in Rv64Isa/BootProof), and QEMU UART verification stream (PhysProofOS).',
  },
  {
    id: 'soc',
    label: 'Silicon RTL (PhysProofSoC)',
    short_label: 'SILICON',
    layer: 'L1 Formally Modelled Silicon RTL',
    mode: 'primary',
    hash_route: '/#soc',
    description:
      'Verified Verilog RTL emission, pure-CIC_0 Cmos0 spine, 21/21 hardware mutant kill-feed (15 RTL + 6 CMOS), Verilator, Yosys equivalence/ECP5 PPA, and SKY130A synthesis stream.',
  },
  {
    id: 'lab',
    label: 'Empirical & Math Labs',
    short_label: 'LAB',
    layer: 'L6.5 Multi-Lab & Expedition',
    mode: 'campaign',
    hash_route: '/#lab/quest',
    description:
      'Forever append-only activity feed for the Empirical Grounding Quest (#lab/quest), Zeta & Quantum Chaos (#lab/zeta), The π Lab (#lab/pi), and Colab GPU verification campaigns.',
  },
  {
    id: 'control',
    label: 'Neural Control CEGIS',
    short_label: 'CONTROL',
    layer: 'Track 5A/5B Control Lab',
    mode: 'on-demand',
    hash_route: '/#control',
    description:
      'Opt-in live CEGIS & Q4.11 Neural ZOH Lyapunov synthesis stream for Track 5B (#control); stays in zero-write standby between active GPU synthesis runs.',
  },
  {
    id: 'engine',
    label: 'Autonomous Engine Telemetry',
    short_label: 'ENGINE',
    layer: 'L7 PPLE v1 Synthesis Engine',
    mode: 'on-demand',
    hash_route: '/#engine',
    description:
      'Volatile pre-attestation telemetry stream for autonomous synthesis episodes (#engine) awaiting air-gapped Ed25519 attestation; stays in standby between engine runs.',
  },
] as const;

export const LIVE_ROOM_IDS: readonly LiveRoomId[] = LIVE_ROOM_REGISTRY.map((r) => r.id);

export const LIVE_ROOM_MAP: Readonly<Record<LiveRoomId, LiveRoomDescriptor>> = Object.fromEntries(
  LIVE_ROOM_REGISTRY.map((r) => [r.id, r])
) as Record<LiveRoomId, LiveRoomDescriptor>;

export function isLiveRoomId(value: unknown): value is LiveRoomId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LIVE_ROOM_MAP, value);
}

const DO_RPC_TIMEOUT_MS = 1500;

export const LAB_SUITE_CONFIG = {
  bell: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab.json',
    publicPath: '/lab.json',
    hashRoute: '/#lab/bell',
    title: 'Track 3 v1 E4 Bell Test Lab (Hensen 2015)',
  },
  pi: {
    r2Key: 'lab/pi-manifest.json',
    assetPath: '/data/lab-pi.json',
    publicPath: '/lab-pi.json',
    hashRoute: '/#lab/pi',
    title: 'The π Lab (Equidistribution, Irrationality & Normality Barrier)',
  },
  omnibus: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab-omnibus.json',
    publicPath: '/lab-omnibus.json',
    hashRoute: '/#lab/omnibus',
    title: 'Empirical Validation Omnibus (156 Predictions · 72 Refutations · 43 Bands)',
  },
  zeta: {
    r2Key: 'lab/zeta-manifest.json',
    assetPath: '/data/lab-zeta.json',
    publicPath: '/lab-zeta.json',
    hashRoute: '/#lab/zeta',
    title: 'Zeta, Quantum Chaos & Multipartite Entanglement Lab',
  },
  silicon: {
    r2Key: 'lab/silicon-manifest.json',
    assetPath: '/data/lab-silicon.json',
    publicPath: '/lab-silicon.json',
    hashRoute: '/#lab/silicon',
    title: 'Formally Modelled Silicon & Zero-Axiom Archaeology Lab (#lab/silicon)',
  },
  quest: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab-quest.json',
    publicPath: '/lab-quest.json',
    hashRoute: '/#lab/quest',
    title: 'Empirical Grounding Quest Split-Kernel Expedition',
  },
  sweep: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab-sweep.json',
    publicPath: '/lab-sweep.json',
    hashRoute: '/#lab/sweep',
    title: 'GPU Sweep Results — Combo A (C2 Kerr + C4 FP64 Cosmology + C3a CERN Dimuon + CROWN-BaB + MDL)',
  },
  campaigns: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab-campaigns.json',
    publicPath: '/lab-campaigns.json',
    hashRoute: '/#lab/campaigns',
    title: 'Empirical Grounding Colab-GPU Campaigns & Measure Bridges',
  },
  v2: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab-v2.json',
    publicPath: '/lab-v2.json',
    hashRoute: '/#lab/v2',
    title: 'Experimental Verification Multi-Lab v2 Master Index',
  },
  magic: {
    r2Key: 'head/lab-magic.json',
    assetPath: '/data/lab-magic.json',
    publicPath: '/lab-magic.json',
    hashRoute: '/#lab/magic',
    title: 'Quantum Contextuality, Stabilizer Polytopes & Pure-Peano CIC_0 Farkas Lab',
  },
  ym: {
    r2Key: 'head/lab-ym.json',
    assetPath: '/data/lab-ym.json',
    publicPath: '/lab-ym.json',
    hashRoute: '/#lab/ym',
    title: 'Constructive Yang-Mills Area Law, FMS Higgs & 3D Singer-Gribov Observatory',
  },
  chain: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/lab-chain.json',
    publicPath: '/lab-chain.json',
    hashRoute: '/#lab/chain',
    title: 'From Information to Einstein’s Equation, Link by Link',
  },
  exhibits: {
    r2Key: null, // only a site release changes it
    assetPath: '/data/exhibits.json',
    publicPath: '/exhibits.json',
    hashRoute: '/#lab/all',
    title: 'Curated Observatory Exhibits',
  },
} as const;

export type LabSuiteKey = keyof typeof LAB_SUITE_CONFIG;

// Texts for agents name these sizes; they follow the lists, so a new card or suite needs no edit here.
const LAB_SUITE_COUNT = Object.keys(LAB_SUITE_CONFIG).length;
const LAB_CARD_COUNT = Object.keys(LAB_CARDS).length;
const LAB_THEME_COUNT = LAB_CARD_THEMES.length;

/** Most module names one What-If request may clear. The tool schemas and /openapi.json state the same number. */
export const WHATIF_MAX_CLEAR = 32;

export const DATASET_RESOURCE_NAMES = [
  'tours',
  'exhibits',
  'chain',
  'papers',
  'proof-checks',
  'pillars',
  'vertical-rays',
  'splitk',
  'live-stories',
  'live-journal',
  'live-pictures',
  'lab-cards',
  'counts',
  'build-profile',
] as const;

export type DatasetResourceName = (typeof DATASET_RESOURCE_NAMES)[number];

/** Canonical mirror of public/vertical_ray.js VERTICAL_PROOF_RAYS (locked 1:1 by tests/agent_feature_parity.test.mjs). */
export const VERTICAL_PROOF_RAYS_DATA = Object.freeze([
  Object.freeze({
    id: 'stage0_tri_isa',
    label: 'STAGE-0 BOOT',
    badge: 'PURE CIC₀ · 0 AXIOMS · 3 ISAs',
    summary: 'Lrat0 → stage0_lrat.wasm → RV64 translation validation → SKY130 vault gate.',
    layers: Object.freeze([
      { id: 'lrat0_lean', layer: 'L1 · LEAN 4 PURE CIC₀', label: 'PhysProofSoC.Lrat0 (#103)', kind: 'nanoda', proofKey: 'soc_lrat0_stage0_cic0', decl: 'PhysProofSoC.Lrat0.lrat0_stage0_cic0_headline_bundle', url: '/proof-soc_lrat0_stage0_cic0.ndjson.gz', detail: 'Universal LRAT & VCG-binding soundness (0 axioms, 0 Quot)' },
      { id: 'lrat_wasm', layer: 'L2 · 3-ISA RUST WASM', label: 'stage0_lrat.wasm', kind: 'lrat_wasm', detail: 'Live #![no_std] binary RUP+VCG gate across RV64GC, AArch64 & x86-64' },
      { id: 'rv64_tv', layer: 'L3 · RV64 BINARY TV', label: 'Stage0LratValidation (#109)', kind: 'nanoda', proofKey: 'stage0_lrat_rv64_cic0', decl: 'PhysProofOS.Stage0LratValidation.stage0_lrat_rv64_validation_cic0_bundle', url: '/proof-stage0_lrat_rv64_cic0.ndjson.gz', detail: 'RV64GC machine-code translation validation of the compiled Stage-0 checker (0 axioms)' },
      { id: 'cmos_vault', layer: 'L4 · SKY130 SILICON', label: 'Cmos0 Vault Gate', kind: 'nanoda', proofKey: 'cmos0_vault_gate', decl: 'PhysProofSoC.Cmos0.cmos0_vault_gate_blocks_non_mmode', url: '/proof-cmos0_vault_gate.ndjson.gz', detail: 'Transistor-level SKY130 130 nm CMOS M-mode vault gate (0 axioms)' },
    ]),
  }),
  Object.freeze({
    id: 'neural_control_pcbm',
    label: 'NEURAL CONTROL',
    badge: 'PURE CIC₀ · Q4.11 · BIT-EXACT',
    summary: 'α-CROWN bound → Q4.11 Lyapunov checks on sample boxes → Stage-0 gate → PMP lock byte.',
    layers: Object.freeze([
      { id: 'alpha_crown', layer: 'L1 · α-CROWN SPEC', label: 'Alpha-CROWN Beats Chord', kind: 'nanoda', proofKey: 'alpha_crown_beats_chord', decl: 'PhysProof.NeuralControl.KernelReplay.alpha_zero_slope_beats_symmetric_chord_lower', url: '/proof-alpha_crown_beats_chord.ndjson.gz', detail: 'Exact integer affine relaxation beats symmetric chord lower bound (0 axioms)' },
      { id: 'cartpole4d', layer: 'L2 · 4D CARTPOLE', label: 'CartPole4D Cert (#104)', kind: 'nanoda', proofKey: 'cartpole4d_crown_e4', decl: 'PhysProof.NeuralControl.KernelReplay.CartPole4DCert.cartpole4d_crown_e4_certificate', url: '/proof-cartpole4d_crown_e4.ndjson.gz', detail: '3 of 2,199 Q4.11 Aff4 boxes replayed (tightest, one outside, one inside), leaf counts, 1-LSB & u=0 rejected, lowered to 242-insn .pcbm' },
      { id: 'lrat_gate', layer: 'L3 · .pcbm ADMISSION', label: 'stage0_lrat.wasm Gate', kind: 'lrat_wasm', detail: 'Linear-time O(|P|) VMP1 admission gate enforcing bounded WCET & locked arena' },
      { id: 'pmp_lock', layer: 'L4 · CMOS PMP LOCK', label: 'Cmos0 PMP Lock-Byte', kind: 'nanoda', proofKey: 'cmos0_pmp_lock_byte', decl: 'PhysProofSoC.Cmos0.cmos0_pmp_lock_byte_immutable', url: '/proof-cmos0_pmp_lock_byte.ndjson.gz', detail: 'Irreversible hardware PMP lock-byte enforcing W^X actuator memory envelope' },
    ]),
  }),
  Object.freeze({
    id: 'landauer_silicon',
    label: 'LANDAUER',
    badge: 'DUAL B3+E3 · 300 K CMOS',
    summary: 'Published bit-erasure measurements (E3) → zeroize RTL → 300 K SKY130 slice → Stage-0 gate.',
    layers: Object.freeze([
      { id: 'landauer_e4', layer: 'L1 · E3 LAB DATA', label: 'Landauer Erasure E3', kind: 'nanoda', proofKey: 'landauer_raw_trajectory_e4', decl: 'PhysProof.Validation.RawData.LandauerRawTrajectoryCert.landauer_raw_trajectory_certificate', url: '/proof-landauer_raw_trajectory_e4.ndjson.gz', detail: 'Zero-axiom Lean certificate over one published value' },
      { id: 'landauer_rtl', layer: 'L2 · SILICON RTL', label: 'LandauerTile Zeroize', kind: 'nanoda', proofKey: 'soc_landauer_zeroize', decl: 'PhysProofSoC.LandauerTile.bitErasures_zeroize_exact', url: '/proof-soc_landauer_zeroize.ndjson.gz', detail: 'Exact hardware bit-erasure counter on CUSTOM0 zeroize instruction' },
      { id: 'landauer_cmos', layer: 'L3 · SKY130 300 K', label: 'Cmos0 Landauer Slice', kind: 'nanoda', proofKey: 'cmos0_landauer_sky130', decl: 'PhysProofSoC.Cmos0.cmos0_landauer_slice_sky130_300k', url: '/proof-cmos0_landauer_sky130.ndjson.gz', detail: 'Transistor-level SKY130 300 K thermodynamic lower-bound compliance (0 axioms)' },
      { id: 'lrat_gate', layer: 'L4 · STAGE-0 GATE', label: 'stage0_lrat.wasm Gate', kind: 'lrat_wasm', detail: 'In-TCB bare-metal proof admission gate verified locally on visitor CPU' },
    ]),
  }),
  Object.freeze({
    id: 'wcmac61_crypto',
    label: 'CRYPTOGRAPHY',
    badge: 'SOC-012 CT · B3 SILICON',
    summary: 'wcMac61 over GF(2^61 − 1) → RV64 ROM → Mac61Tile → constant-time multiplier control.',
    layers: Object.freeze([
      { id: 'mac_spec', layer: 'L1 · ITS CRYPTO SPEC', label: 'wcMac61 Unique Key', kind: 'nanoda', proofKey: 'leanos_wc_mac61', decl: 'PhysProofISA.ItsCrypto.wcMac61_universal_unique_key', url: '/proof-leanos_wc_mac61.ndjson.gz', detail: 'Information-theoretic 2^-61 forgery bound in finite field GF(2^61 - 1)' },
      { id: 'mac_rv64', layer: 'L2 · RV64 ROM', label: 'P61 RV64 Machine Code', kind: 'nanoda', proofKey: 'leanos_p61_rv64_mac', decl: 'PhysProofOS.P61Rv64Mac.wcMac61Routine_universal_unique_key', url: '/proof-leanos_p61_rv64_mac.ndjson.gz', detail: 'Executable RV64IM routine proved refinement-equivalent to wcMac61' },
      { id: 'mac_rtl', layer: 'L3 · RTL TILE EQ', label: 'hwMac61 == wcMac61', kind: 'nanoda', proofKey: 'soc_mac61_eq', decl: 'PhysProofSoC.Mac61Tile.hwMac61_eq_wcMac61', url: '/proof-soc_mac61_eq.ndjson.gz', detail: 'Synthesizable Verilog Mac61Tile bit-exact equivalence' },
      { id: 'ct_mul', layer: 'L4 · SOC-012 CT RTL', label: 'pp_ct_mul_ctrl (CT)', kind: 'nanoda', proofKey: 'soc_rtl_ir_ct_mul', decl: 'PhysProofSoC.RtlIr.ir_ct_mul_ctrl_operand_independent', url: '/proof-soc_rtl_ir_ct_mul.ndjson.gz', detail: 'Operand-independent constant-time multiplier latency (0 secret-timing leak)' },
    ]),
  }),
]);

function buildLabCatalogData(origin: string) {
  const themeByKey = new Map<string, string>();
  const themes = LAB_CARD_THEMES.map(([name, keys]) => {
    for (const k of keys) themeByKey.set(k, name);
    return { name, keys: [...keys] };
  });
  const cards = LAB_CARD_THEMES.flatMap(([themeName, keys]) =>
    keys
      .filter((k) => Object.prototype.hasOwnProperty.call(LAB_CARDS, k))
      .map((key) => {
        const [title, formula, result, tone, status, grade, facts] = LAB_CARDS[key];
        const statusInfo = LAB_CARD_STATUS[status];
        return {
          key,
          theme: themeName,
          title,
          formula,
          result,
          tone,
          status,
          status_label: statusInfo ? statusInfo[0] : '',
          grade: grade || null,
          grade_label: grade && LAB_CARD_GRADE[grade] ? LAB_CARD_GRADE[grade] : null,
          facts,
          view_url: `${origin}/#lab/${key}`,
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

function buildPapersCatalogData(origin: string) {
  return {
    count: ALL_PAPERS.length,
    papers: ALL_PAPERS.map((p) => ({
      ...p,
      pdf_url: `${origin}${p.pdf}`,
      zip_url: `${origin}${p.zip}`,
      proxy_url: `${origin}/?src=${encodeURIComponent(p.docPath)}&repo=live`,
    })),
    places: PAPER_PLACES.map((place) => {
      const hit = paperAt(place);
      return {
        place,
        paper_title: hit?.title ?? null,
        doi: hit?.doi ?? null,
        pdf_url: hit ? `${origin}${hit.pdf}` : null,
        why: hit?.why ?? null,
      };
    }),
  };
}

function computeWhoIsAtWork(
  events: Array<Record<string, unknown>>,
  builds: Array<Record<string, unknown>>,
  nowMs = Date.now()
): {
  agents: Array<{ name: string; is_active: boolean; running_builds: number; last_ts: number; age_ms: number | null }>;
  quiet_ms: number;
} {
  const agentOf = (model: unknown): string => {
    const s = String(model || '');
    if (/claude/i.test(s)) return 'Claude';
    if (/gemini|antigravity/i.test(s)) return 'Gemini';
    return '';
  };
  const steps = new Map<string, { ts: number; isNote: boolean }>();
  for (const ev of events) {
    const name = agentOf(ev.model);
    const ts = Number(ev.ts) || 0;
    if (!name || ts <= 0) continue;
    const prev = steps.get(name);
    if (!prev || ts >= prev.ts) {
      steps.set(name, { ts, isNote: String(ev.kind || '').toLowerCase() === 'status' });
    }
  }
  const runningByAgent = new Map<string, number>();
  let anyRunning = false;
  for (const b of builds) {
    const st = String(b.status || '').toLowerCase();
    const last = Number(b.updated_at || b.started_at || 0);
    if (st === 'running' && last > 0 && nowMs - last < 5 * 60 * 1000) {
      anyRunning = true;
      const name = agentOf(b.model || asRecord(b.host)?.model);
      if (name) runningByAgent.set(name, (runningByAgent.get(name) || 0) + 1);
    }
  }
  const names = new Set<string>([...steps.keys(), ...runningByAgent.keys()]);
  const agents = [...names]
    .map((name) => {
      const st = steps.get(name);
      const running = runningByAgent.get(name) || 0;
      const lastTs = st?.ts || 0;
      const ageMs = lastTs > 0 ? Math.max(0, nowMs - lastTs) : null;
      const isActive = running > 0 || (ageMs !== null && ageMs <= 10 * 60 * 1000);
      return { name, is_active: isActive, running_builds: running, last_ts: lastTs, age_ms: ageMs };
    })
    .sort((a, b) => Number(b.is_active) - Number(a.is_active) || (a.age_ms ?? Infinity) - (b.age_ms ?? Infinity));
  const quietMs = agents.length > 0 && !agents[0].is_active && !anyRunning ? (agents[0].age_ms ?? 0) : 0;
  return { agents, quiet_ms: quietMs };
}

/** The library's areas, for lists and descriptions. Whether an area exists at the moment is up to `libraryHasArea`. */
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
  'quantuminfo',
  'root',
  'targets',
  'thirdparty',
  'topology',
  'util',
  'validation',
  'vendor-ellipticpdes',
] as const;

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; style-src 'self'; font-src 'self'; connect-src 'self' wss:; img-src 'self'; frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'",
};

interface CachedEnvManifestEntry {
  at: number;
  source: string;
  data: Record<string, unknown>;
}
let envManifestMemCache: CachedEnvManifestEntry | null = null;
const ENV_MANIFEST_MEM_TTL_MS = 60_000;

async function readCachedEnvManifest(
  env: Env,
  request: Request
): Promise<{ data: Record<string, unknown> | null; source: string }> {
  const now = Date.now();
  if (envManifestMemCache && now - envManifestMemCache.at < ENV_MANIFEST_MEM_TTL_MS) {
    return { data: envManifestMemCache.data, source: envManifestMemCache.source };
  }
  const res = await readJsonR2OrAsset<Record<string, unknown>>(
    env,
    request,
    'head/env-manifest.json',
    '/data/env-manifest.json'
  );
  if (res.data) {
    envManifestMemCache = { at: now, source: res.source, data: res.data };
  }
  return res;
}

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
  r2Key: string | null,
  assetPath: string
): Promise<{ data: T | null; source: 'r2' | 'assets' | 'missing' }> {
  try {
    const obj = r2Key ? await env.CORPUS_R2.get(r2Key) : null;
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

/**
 * Whether the library has this area at the moment. A sync uploads the dossiers of every area but deletes none,
 * so storage keeps those of an area that is gone. `meta.json` lists the areas, and every sync replaces it.
 * If the list is missing, no area is refused.
 */
export async function libraryHasArea(env: Env, request: Request, slug: string): Promise<boolean> {
  const { data } = await readJsonR2OrAsset<{ areas?: Array<{ name: string }> }>(env, request, 'head/meta.json', '/data/meta.json');
  // The same names as in `area_to_slug` of scripts/metadata_v2.py: 'vendor/EllipticPdes' is 'vendor-ellipticpdes'.
  const slugs = data?.areas?.map(({ name }) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
  return !slugs || slugs.includes(slug);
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

async function readRoomStatusAtomic(
  env: Env,
  room: LiveRoomId,
  includeActiveModules: boolean
): Promise<{ status: unknown; build: unknown; active_modules?: unknown[] }> {
  const stub = env.LIVE_TRACE.getByName(room) as unknown as {
    getStatusAndBuildHeader?: (incMods?: boolean) => Promise<{ status: unknown; build: unknown; active_modules?: unknown[] }>;
    getStatus?: () => Promise<unknown>;
    getBuildHeader?: () => Promise<unknown>;
    getActiveModules?: (limit?: number) => Promise<unknown[]>;
  };
  if (typeof stub.getStatusAndBuildHeader === 'function') {
    const snap = await withTimeout(stub.getStatusAndBuildHeader(includeActiveModules), DO_RPC_TIMEOUT_MS, null);
    if (snap) return snap;
  }
  const [status, build, mods] = await Promise.all([
    typeof stub.getStatus === 'function' ? withTimeout(stub.getStatus(), DO_RPC_TIMEOUT_MS, null) : Promise.resolve(null),
    typeof stub.getBuildHeader === 'function'
      ? withTimeout(stub.getBuildHeader(), DO_RPC_TIMEOUT_MS, null)
      : Promise.resolve(null),
    includeActiveModules && typeof stub.getActiveModules === 'function'
      ? withTimeout(stub.getActiveModules(64), DO_RPC_TIMEOUT_MS, [])
      : Promise.resolve(undefined),
  ]);
  return includeActiveModules
    ? { status, build, active_modules: Array.isArray(mods) ? mods : [] }
    : { status, build };
}

export async function buildLiveStatusSnapshot(
  env: Env,
  origin = 'https://physproof.thisness.us'
): Promise<Record<string, unknown>> {
  const entries = await Promise.all(
    LIVE_ROOM_REGISTRY.map(async (meta) => {
      const includeMods = meta.id === 'main' || meta.id === 'lab';
      const snap = await readRoomStatusAtomic(env, meta.id, includeMods);
      const roomPayload: Record<string, unknown> = {
        id: meta.id,
        label: meta.label,
        short_label: meta.short_label,
        layer: meta.layer,
        mode: meta.mode,
        view_url: `${origin}${meta.hash_route}`,
        description: meta.description,
        status: snap.status,
        build: snap.build,
      };
      if (includeMods) {
        roomPayload.active_modules = Array.isArray(snap.active_modules) ? snap.active_modules : [];
      }
      return [meta.id, roomPayload] as const;
    })
  );

  const rooms: Record<string, Record<string, unknown>> = {};
  let activeRooms = 0;
  let totalEvents = 0;
  for (const [id, payload] of entries) {
    rooms[id] = payload;
    const st = payload.status as { active?: boolean; total_events?: number } | null;
    if (st?.active) activeRooms += 1;
    if (typeof st?.total_events === 'number' && Number.isFinite(st.total_events)) {
      totalEvents += st.total_events;
    }
  }

  return {
    generated_at: new Date().toISOString(),
    room_order: [...LIVE_ROOM_IDS],
    summary: {
      total_rooms: LIVE_ROOM_REGISTRY.length,
      active_rooms: activeRooms,
      total_events: totalEvents,
    },
    rooms,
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
    buildLiveStatusSnapshot(env, origin),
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
      silicon_scope_ledger_edges: socRes.data ? socLedger.length : null,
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
      security_theorems_count: Array.isArray(os.security_theorems) ? os.security_theorems.length : null,
    },
    kernel_proofs: {
      source: proofsRes.source,
      count: Array.isArray(proofs.proofs) ? proofs.proofs.length : null,
      verifier: 'nanoda_lib 0.4.33 (lean4export v3.1.0)',
    },
    epistemic_chronicle: {
      source: chronRes.source,
      milestones_count: Array.isArray(chron.milestones) ? chron.milestones.length : null,
      vertical_threads_count: Array.isArray(chron.vertical_threads) ? chron.vertical_threads.length : null,
      head_metrics: (chron.head as { metrics?: unknown } | undefined)?.metrics || null,
    },
    observatory_surface: {
      lab_cards_count: Object.keys(LAB_CARDS).length,
      lab_themes_count: LAB_CARD_THEMES.length,
      vertical_proof_rays_count: VERTICAL_PROOF_RAYS_DATA.length,
      preprint_papers_count: ALL_PAPERS.length,
      pillars_count: PILLAR_CATALOG.length,
    },
    live_feeds: liveStatus,
    telemetry: telSummary,
    endpoints: {
      markdown_overview: `${origin}/ (Accept: text/markdown)`,
      json_overview: `${origin}/ (Accept: application/json)`,
      llms_full: `${origin}/llms-full.txt`,
      meta: `${origin}/meta.json`,
      counts: `${origin}/counts.json`,
      lean_tags: `${origin}/tags.json`,
      lean_env_manifest: `${origin}/env-manifest.json`,
      lean_grad_frontier: `${origin}/grad-frontier.json`,
      lean_citation_lock: `${origin}/citation-lock.json`,
      lean_dossier_template: `${origin}/dossier-{area}.json`,
      lean_plain_template: `${origin}/plain-{area}.json`,
      build_profile: `${origin}/build-profile.json`,
      rlvr_dossiers: `${origin}/rlvr-dossiers.jsonl`,
      epistemic_manifest: `${origin}/epistemic-manifest.json`,
      proofs_manifest: `${origin}/proofs.json`,
      proof_checks: `${origin}/proof-checks.json`,
      riscv_os: `${origin}/lean-os.json`,
      silicon_rtl: `${origin}/soc.json`,
      metal_workbench: `${origin}/metal-status.json`,
      noetheron_fixtures: `${origin}/noetheron-fixtures.json`,
      forge_status: `${origin}/forge-status.json`,
      bench_arena: `${origin}/bench-v1.json`,
      engine_json: `${origin}/engine.json`,
      control_cert: `${origin}/control-cert.json`,
      phase2_controllers: `${origin}/phase2-controllers.json`,
      splitk_empirical: `${origin}/splitk-empirical.json`,
      tours: `${origin}/tours.json`,
      exhibits: `${origin}/exhibits.json`,
      raw_data_lab: `${origin}/lab.json`,
      pi_lab: `${origin}/lab-pi.json`,
      empirical_omnibus: `${origin}/lab-omnibus.json`,
      zeta_lab: `${origin}/lab-zeta.json`,
      expedition_quest: `${origin}/lab-quest.json`,
      live_gpu_sweep: `${origin}/lab-sweep.json`,
      lab_magic: `${origin}/lab-magic.json`,
      lab_ym: `${origin}/lab-ym.json`,
      lab_chain: `${origin}/lab-chain.json`,
      lab_campaigns: `${origin}/lab-campaigns.json`,
      lab_silicon: `${origin}/lab-silicon.json`,
      lab_v2: `${origin}/lab-v2.json`,
      live_stories: `${origin}/live-stories.json`,
      live_journal: `${origin}/live-journal.json`,
      live_pictures: `${origin}/live-pictures.json`,
      papers: ALL_PAPERS.map((p) => `${origin}${p.pdf}`),
      source_proxy_template: `${origin}/?src={path}&repo=physproof|system|live|forge`,
      chronicle: `${origin}/chronicle.json`,
      history: `${origin}/history.json`,
      changes: `${origin}/changes.json`,
      atom_feed: `${origin}/feed.xml`,
      datasets_catalog: `${origin}/datasets.json`,
      ro_crate: `${origin}/ro-crate-metadata.json`,
      citation_cff: `${origin}/CITATION.cff`,
      formalization_yaml: `${origin}/formalization.yaml`,
      graph_traversal: `${origin}/.well-known/graph?module=PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge`,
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

  const roomLine = (meta: LiveRoomDescriptor) => {
    const rm = live[meta.id] || {};
    const st = (rm.status || {}) as Record<string, unknown>;
    const bld = (rm.build || {}) as Record<string, unknown>;
    const active = st.active ? 'STREAMING' : meta.mode === 'on-demand' && !(Number(st.total_events) > 0) ? 'ON-DEMAND STANDBY' : 'IDLE';
    const evs = st.total_events ?? 0;
    const mod = st.active_module ? ` · module \`${st.active_module}\`` : '';
    const bStr = bld.run_id ? ` · build \`${bld.run_id}\` (${bld.status || 'unknown'})` : '';
    return `- **${meta.label} (\`room=${meta.id}\`)**: ${active} · ${evs} forever events${mod}${bStr}`;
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
    `> Read-Only Remote MCP (Streamable HTTP, ${MCP_TOOLS.length} tools + ${MCP_RESOURCES.length} resources + ${MCP_RESOURCE_TEMPLATES.length} URI templates + ${MCP_PROMPTS.length} prompts, zero auth): \`${origin}/mcp\` (also \`https://mcp.physproof.thisness.us/\`)`,
    ``,
    `## 1. Layer 6 — Lean 4 Mathematical Physics Corpus (\`${lean.repo || 'mischa-thisness/PhysProof'}\`)`,
    `- **HEAD**: \`${String(lean.head_sha || 'unknown').slice(0, 12)}\` · Toolchain: \`${lean.toolchain || 'lean4'}\` · Mathlib: \`${String(lean.mathlib_rev || '').slice(0, 10)}\``,
    `- **Scale**: ${stats.total_modules ?? '—'} modules (${stats.project_modules ?? '—'} project, ${stats.vendored_modules ?? '—'} vendored) · ${stats.total_loc ?? '—'} LOC · ${stats.total_theorems ?? '—'} theorems / ${stats.total_decls ?? '—'} declarations`,
    `- **Purity & Debt**: ${stats.pure_pct ?? '—'}% local pure / ${stats.trans_pure_pct ?? '—'}% transitively pure · ${stats.total_sorrys ?? '—'} sorrys (${stats.perm_gap_modules ?? '—'} permanent gaps) · ${stats.total_custom_axioms ?? '—'} custom axioms`,
    `- **Live Trust Surface (lexer-verified)**: PhysProof \`${ppTrust.forbidden_total ?? '—'}\` forbidden escape hatches (\`implemented_by=${ppTrust.implemented_by ?? '—'}, csimp=${ppTrust.csimp ?? '—'}, @[extern]=${ppTrust.extern ?? '—'}, unsafe=${ppTrust.unsafe ?? '—'}, skipKernelTC=${ppTrust.skip_kernel_tc ?? '—'}, trustedArith=${ppTrust.trusted_arith ?? '—'}\`), \`native_decide=${ppTrust.native_decide_hits ?? '—'}/${ppTrust.native_decide_ceiling ?? '—'}\`; physproof-system \`${sysTrust.forbidden_total ?? '—'}\` forbidden hatches, \`${sysTrust.native_decide_hits ?? '—'}\` \`native_decide\`, zero-Mathlib core`,
    `- **Endpoints**: \`GET ${origin}/meta.json\`, \`GET ${origin}/tags.json\`, \`GET ${origin}/env-manifest.json\`, \`GET ${origin}/dossier-<area>.json\` (${DOSSIER_AREAS.length} areas), \`GET ${origin}/physproof.bin\` (\`PPL3\`), \`GET ${origin}/graph.bin\` (\`PPLG v3\`), \`GET ${origin}/lab.json\` (\`E4\`)`,
    ``,
    `## 2. Layers 1–4 — Formally Modelled Silicon RTL (\`PhysProofSoC\`) & RISC-V OS (\`PhysProofOS\`)`,
    `- **Silicon RTL (\`v${soc.version || '—'}\`)**: ${soc.kernel_theorems ?? '—'} Lean kernel theorems (audit passed=${soc.axiom_audit_passed ?? '—'}) · **${soc.mutants_killed ?? '—'}/${soc.mutants_total ?? '—'} hardware mutants killed** · Yosys equiv=\`${soc.yosys_equiv || '—'}\` · ECP5=\`${soc.yosys_ecp5 || '—'}\` · ${soc.silicon_scope_ledger_edges ?? '—'} \`SiliconScopeLedger\` entries → \`GET ${origin}/soc.json\``,
    `- **RISC-V \`rv64gc\` OS (Stage-${os.stage ?? '—'})**: Lean \`${os.lean_version || '—'}\` · \`${os.sorrys ?? '—'}\` sorrys · ${os.security_theorems_count ?? '—'} security theorems · QEMU UART \`${String(os.qemu_stage3_uart || os.qemu_uart || '').trim() || '—'}\` → \`GET ${origin}/lean-os.json\``,
    `- **Independent Kernel Proofs**: **${proofs.count ?? '—'} curated \`lean4export v3.1.0\` proof closures** verified by Rust \`nanoda_lib 0.4.33\` → \`GET ${origin}/proofs.json\` & \`GET ${origin}/proof-<key>.ndjson.gz\``,
    `- **Epistemic Chronicle**: ${chron.milestones_count ?? '—'} signed milestones · ${chron.vertical_threads_count ?? '—'} full-stack \`L6→L0\` vertical proof threads → \`GET ${origin}/chronicle.json\`, \`GET ${origin}/history.json\``,
    ``,
    `## 3. Forever Append-Only Live Feeds & Colab Build Rig (6 Canonical Rooms)`,
    ...LIVE_ROOM_REGISTRY.map((meta) => roomLine(meta)),
    `- **HTTP & Streaming**: \`GET ${origin}/?log=status\`, \`GET ${origin}/?log=live&room=main|lean-os|soc|lab|control|engine&limit=50\`, SSE stream \`&format=sse\`, full/bounded export \`&format=ndjson[&limit=N]\`, \`GET ${origin}/?log=builds&room=main\`, \`GET ${origin}/?log=archive\``,
    `- **WebSocket**: \`wss://physproof.thisness.us/?ch=live&room=main|lean-os|soc|lab|control|engine\` & \`?ch=telemetry\``,
    ``,
    `## 4. Edge Telemetry & Live Agent Visibility`,
    `- **Totals**: ${allTot.total_events ?? 0} forever events · ${allTot.total_sessions ?? 0} sessions (**${hTot.total_sessions ?? 0} human**, **${aTot.total_sessions ?? 0} AI agents**, ${allTot.generic_bot_sessions ?? 0} bots)`,
    `- **Human Perf**: p50 TTFB \`${Number(hTot.median_ttfb_ms || 0).toFixed(1)} ms\` · p50 Boot \`${Number(hTot.median_boot_ms || 0).toFixed(1)} ms\` · HTTP/3 \`${hTot.http3_pct ?? 0}%\` · WebGPU \`${hTot.webgpu_pct ?? 0}%\``,
    `- **Observed AI Agents**: ${topAgents}`,
    `- **HTTP Summary**: \`GET ${origin}/?log=telemetry-summary\`, \`GET ${origin}/?log=telemetry&limit=50\`, \`GET ${origin}/?log=sessions&limit=50\``,
    ``,
    `## 5. Agent Discovery, Source Reading & Tooling`,
    `- **Remote MCP (Stateless Streamable HTTP)**: \`POST ${origin}/mcp\` (JSON-RPC 2.0, zero auth, strictly read-only, ${MCP_TOOLS.length} tools + ${MCP_RESOURCES.length} resources + ${MCP_RESOURCE_TEMPLATES.length} URI templates + ${MCP_PROMPTS.length} guided prompts)`,
    `- **Direct Lean 4 & Research Monograph Source**: \`GET ${origin}/?src=<path>&repo=physproof|system|live|forge\` (allowlisted raw Lean, Verilog, Rust, Markdown & YAML with open CORS)`,
    `- **Search**: \`GET ${origin}/.well-known/search?q=<query>\` (Markdown or \`Accept: application/json\`)`,
    `- **Full Live Dossier**: \`GET ${origin}/llms-full.txt\` (single-GET complete live Markdown bundle across Lean, Silicon, OS, Control, all Empirical/π/Zeta Labs, ${COUNTS.proofs_total} Proofs, ${DOSSIER_AREAS.length} Area Dossiers & Chronicle)`,
    `- **AI Training Opt-In & Discovery**: \`${origin}/ai.txt\`, \`${origin}/.well-known/tdmrep.json\`, \`${origin}/robots.txt\`, \`${origin}/sitemap.xml\`, \`${origin}/.well-known/mcp/server-card.json\`, \`${origin}/.well-known/mcp/server.json\`, \`${origin}/.well-known/api-catalog\`, \`${origin}/.well-known/agent-skills/index.json\`, \`${origin}/.well-known/agent.json\`, \`${origin}/openapi.json\`, \`${origin}/llms.txt\``,
    ``,
  ].join('\n');
}

interface Ppl3CatalogEntry {
  module: string;
  relPath: string;
  desc: string;
}

interface RlvrSummaryEntry {
  pillar: string;
  headline_decl: string;
  informal_claim: string;
  anti_goodhart_lesson: string;
}

const cachedPpl3Catalogs = new Map<string, Ppl3CatalogEntry[]>();
let cachedRlvrKey = '';
let cachedRlvrMap: Map<string, RlvrSummaryEntry> | null = null;

function decodePpl3Catalog(ppl3: Uint8Array): Ppl3CatalogEntry[] {
  if (ppl3.byteLength < 64) return [];
  if (ppl3[0] !== 0x50 || ppl3[1] !== 0x50 || ppl3[2] !== 0x4c || ppl3[3] !== 0x33) return [];
  const dv = new DataView(ppl3.buffer, ppl3.byteOffset, ppl3.byteLength);
  const modCount = dv.getUint32(8, true);
  const recOff = dv.getUint32(44, true);
  const strOff = dv.getUint32(48, true);
  const strLen = dv.getUint32(52, true);
  if (modCount === 0 || recOff + modCount * 32 > ppl3.byteLength || strOff + strLen > ppl3.byteLength) return [];
  const key = `${ppl3.byteLength}:${modCount}:${dv.getUint32(56, true)}`;
  const cached = cachedPpl3Catalogs.get(key);
  if (cached) return cached;
  const dec = new TextDecoder('utf-8');
  const out: Ppl3CatalogEntry[] = new Array(modCount);
  for (let i = 0; i < modCount; i++) {
    const r = recOff + i * 32;
    const sOff = dv.getUint32(r, true);
    const pLen = dv.getUint16(r + 4, true);
    const dLen = dv.getUint16(r + 6, true);
    if (sOff + pLen > strLen) continue;
    const rawPath = dec.decode(ppl3.subarray(strOff + sOff, strOff + sOff + pLen));
    const mod = rawPath.endsWith('.lean') ? rawPath.slice(0, -5).replace(/\//g, '.') : rawPath;
    const relPath = rawPath.endsWith('.lean') ? rawPath : `${rawPath.replace(/\./g, '/')}.lean`;
    const descStart = sOff + pLen + 1;
    const desc =
      dLen > 0 && descStart + dLen <= strLen
        ? dec.decode(ppl3.subarray(strOff + descStart, strOff + descStart + dLen))
        : '';
    out[i] = { module: mod, relPath, desc };
  }
  const clean = out.filter(Boolean);
  if (cachedPpl3Catalogs.size >= 4) cachedPpl3Catalogs.clear();
  cachedPpl3Catalogs.set(key, clean);
  return clean;
}

function parseRlvrDossiers(text: string): Map<string, RlvrSummaryEntry> {
  if (!text) return new Map();
  const key = `${text.length}:${text.slice(0, 80)}:${text.slice(-80)}`;
  if (cachedRlvrMap && cachedRlvrKey === key) return cachedRlvrMap;
  const map = new Map<string, RlvrSummaryEntry>();
  for (const line of text.split('\n')) {
    if (!line || line[0] !== '{') continue;
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const mod = typeof obj.module === 'string' ? obj.module : '';
      if (!mod) continue;
      map.set(mod, {
        pillar: typeof obj.pillar === 'string' ? obj.pillar : '',
        headline_decl: typeof obj.headline_decl === 'string' ? obj.headline_decl : '',
        informal_claim: typeof obj.informal_claim === 'string' ? obj.informal_claim : '',
        anti_goodhart_lesson: typeof obj.anti_goodhart_lesson === 'string' ? obj.anti_goodhart_lesson : '',
      });
    } catch (_) {}
  }
  cachedRlvrKey = key;
  cachedRlvrMap = map;
  return map;
}

async function readTextR2OrAsset(
  env: Env,
  request: Request,
  r2Key: string,
  assetPath: string
): Promise<string | null> {
  try {
    const obj = await env.CORPUS_R2.get(r2Key);
    if (obj) return await obj.text();
  } catch (_) {}
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(assetPath, request.url)));
    if (res.ok) return await res.text();
  } catch (_) {}
  return null;
}

/** The text fields of the lab dispatches, rungs, stages, quest entries and mutants, the best summary first. */
const LAB_TEXT_FIELDS = [
  'summary', 'what_tested', 'hypothesis', 'plain_english', 'detail', 'what_broke', 'failure_mode', 'headline_stat', 'why_it_matters',
  'why_cool', 'blocker', 'aha_pivot', 'how_broken_through', 'evidence', 'next_attack', 'subtitle', 'equation', 'kernel_scope',
  'off_kernel_scope', 'targets', 'tag', 'stage', 'rung', 'code', 'theorem', 'decl', 'module', 'lean_module',
] as const;

function labRecordText(d: Record<string, unknown>): { hay: string; snippet: string } {
  const texts = LAB_TEXT_FIELDS.map((k) => d[k])
    .filter(Boolean)
    .map((v) => (typeof v === 'string' ? v : JSON.stringify(v)));
  return { hay: `${d.id ?? ''} ${d.name || ''} ${d.title || ''} ${d.status || ''} ${texts.join(' ')}`, snippet: (texts[0] || '').slice(0, 220) };
}

export async function runUnifiedAgentSearch(
  request: Request,
  env: Env,
  queryRaw: string,
  limitRaw = 12,
  includeVendor = false
): Promise<{
  query: string;
  include_vendor: boolean;
  total_hits: number;
  hits: Array<{ layer: string; id: string; title: string; snippet: string; url: string; score: number }>;
}> {
  const origin = new URL(request.url).origin;
  const query = queryRaw.trim().slice(0, 160);
  const limit = Math.max(1, Math.min(40, Math.floor(limitRaw || 12)));
  if (!query) return { query: '', include_vendor: Boolean(includeVendor), total_hits: 0, hits: [] };

  const prepared = prepareAgentSearchQuery(query);
  if (!prepared.slots.length) return { query, include_vendor: Boolean(includeVendor), total_hits: 0, hits: [] };
  const scoreText = (text: string, title = ''): number => scoreAgentText(text, prepared, title);

  const [
    tagsRes,
    proofsRes,
    socRes,
    osRes,
    chronRes,
    omniRes,
    piRes,
    zetaRes,
    silLabRes,
    questRes,
    bellRes,
    sweepRes,
    magicRes,
    ymRes,
    chainRes,
    exhibitsRes,
    toursRes,
    metalRes,
    forgeRes,
    ppl3Bytes,
    vendorBytes,
    rlvrText,
    ...roomLives
  ] = await Promise.all([
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/tags.json', '/data/tags.json'),
    readJsonR2OrAsset<{ proofs?: Array<Record<string, unknown>> }>(env, request, 'proofs/manifest.json', '/data/proofs.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/manifest.json', '/data/soc.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'riscv/lean-os.json', '/data/lean-os.json'),
    readJsonR2OrAsset<{ milestones?: Array<Record<string, unknown>> }>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab-omnibus.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/pi-manifest.json', '/data/lab-pi.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/zeta-manifest.json', '/data/lab-zeta.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/silicon-manifest.json', '/data/lab-silicon.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab-quest.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab-sweep.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/lab-magic.json', '/data/lab-magic.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/lab-ym.json', '/data/lab-ym.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab-chain.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/exhibits.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/tours.json', '/data/tours.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/metal-status.json', '/data/metal-status.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/forge-status.json'),
    readBinaryR2OrAsset(env, request, 'head/physproof.bin', '/data/physproof.bin'),
    includeVendor ? readBinaryR2OrAsset(env, request, 'head/vendor.bin', '/data/vendor.bin') : Promise.resolve(null),
    readTextR2OrAsset(env, request, 'head/rlvr-dossiers.jsonl', '/data/rlvr-dossiers.jsonl'),
    ...(['main', 'lab', 'soc', 'lean-os'] as const).map(async (r) => {
      const stub = env.LIVE_TRACE.getByName(r) as unknown as {
        getEventsPage?: (opts: { limit?: number }) => Promise<{ events?: Array<Record<string, unknown>> }>;
      };
      if (typeof stub.getEventsPage !== 'function') return { room: r, page: null };
      const page = await withTimeout(stub.getEventsPage({ limit: r === 'main' ? 80 : 30 }), 600, null);
      return { room: r, page };
    }),
  ]);

  const hits: Array<{ layer: string; id: string; title: string; snippet: string; url: string; score: number }> = [];

  // 0. Lean 4 modules (names + descriptions from physproof.bin PPL3 + dossier summaries from rlvr-dossiers.jsonl)
  const ppl3Catalog = ppl3Bytes ? decodePpl3Catalog(ppl3Bytes) : [];
  const rlvrMap = rlvrText ? parseRlvrDossiers(rlvrText) : new Map<string, RlvrSummaryEntry>();
  for (const mod of ppl3Catalog) {
    const rl = rlvrMap.get(mod.module);
    const titleStr = `${mod.module} ${rl?.headline_decl || ''}`.trim();
    const hay = `${mod.module} ${mod.desc} ${rl?.pillar || ''} ${rl?.headline_decl || ''} ${rl?.informal_claim || ''} ${rl?.anti_goodhart_lesson || ''}`;
    const sc = scoreText(hay, titleStr);
    if (sc > 0) {
      const snip = rl?.informal_claim
        ? `${mod.desc ? `${mod.desc} · ` : ''}${rl.informal_claim}`.slice(0, 220)
        : mod.desc.slice(0, 220);
      hits.push({
        layer: 'lean-module',
        id: mod.module,
        title: mod.module,
        snippet: snip || mod.relPath,
        url: `${origin}/?src=${encodeURIComponent(mod.relPath)}&repo=physproof`,
        score: sc + 3,
      });
    }
  }

  // 0b. Indexed Docs & Deep Research monographs
  for (const doc of ALL_DOCS) {
    const titleStr = `${doc.badge || ''} ${doc.title || ''}`.trim();
    const hay = `${doc.badge || ''} ${doc.kind || ''} ${doc.title || ''} ${doc.repo || ''} ${doc.path || ''}`;
    const sc = scoreText(hay, titleStr);
    if (sc > 0) {
      hits.push({
        layer: 'doc',
        id: doc.path,
        title: `${doc.badge ? `${doc.badge}: ` : ''}${doc.title}`,
        snippet: `${doc.repo} · ${doc.path}`.slice(0, 220),
        url: `${origin}/?src=${encodeURIComponent(doc.path)}&repo=${encodeURIComponent(doc.repo)}`,
        score: sc + 1,
      });
    }
  }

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
    const sc = scoreText(hay, `${tagId} ${entry.label || ''} ${entry.module || ''} ${entry.decl || ''}`);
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
    const sc = scoreText(hay, `${p.decl || p.key || ''} ${p.module || ''}`);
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
    const counterexample = asRecord(mut.counterexample)?.theorem;
    if (sc > 0) {
      hits.push({
        layer: 'silicon-mutant',
        id: String(mut.id || mut.name || 'mutant'),
        title: `HW Mutant: ${String(mut.name || mut.id || '')} (${mut.status || (mut.killed ? 'killed' : 'checked')})`,
        snippet: `${counterexample ? `counterexample ${counterexample} · ` : ''}${mut.diagnostic || mut.file || ''}`.slice(0, 220),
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

  // 6. Experimental & Mathematical Physics Labs (Omnibus, Pi, Zeta, Quest, E4 Bell)
  const omni = (omniRes.data || {}) as {
    predictions?: Array<Record<string, unknown>>;
    refutations?: Array<Record<string, unknown>>;
  };
  for (const p of omni.predictions || []) {
    const hay = `${p.id || ''} ${p.name || ''} ${p.dom || ''} ${p.mod || ''} ${p.thm || ''} ${p.doi || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-omnibus',
        id: String(p.id || p.thm || 'pred'),
        title: `Lab Omnibus [${p.dom || 'Physics'}]: ${String(p.name || p.thm || '')}`,
        snippet: `${p.mod || ''} · ${p.thm || ''} · val=${p.val ?? ''} (${p.prior_regime || ''})`.slice(0, 220),
        url: `${origin}/lab-omnibus.json`,
        score: sc + 1,
      });
    }
  }
  for (const r of omni.refutations || []) {
    const hay = `${r.datum || ''} ${r.dom || ''} ${r.thm || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-omnibus',
        id: String(r.thm || r.datum || 'refute'),
        title: `Lab Refutation [${r.dom || 'Physics'}]: ${String(r.datum || r.thm || '')}`,
        snippet: `${r.thm || ''} · val=${r.val ?? ''} vs rival [${r.rlo ?? ''}, ${r.rhi ?? ''}]`.slice(0, 220),
        url: `${origin}/lab-omnibus.json`,
        score: sc + 1,
      });
    }
  }
  const piDoc = (piRes.data || {}) as { rungs?: Array<Record<string, unknown>>; dispatches?: Array<Record<string, unknown>> };
  for (const d of [...(piDoc.rungs || []), ...(piDoc.dispatches || [])]) {
    const { hay, snippet } = labRecordText(d);
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-pi',
        id: String(d.id || d.title || 'pi'),
        title: `The π Lab: ${String(d.title || d.id || '')}`,
        snippet,
        url: `${origin}/lab-pi.json`,
        score: sc + 1,
      });
    }
  }
  const zetaDoc = (zetaRes.data || {}) as { stages?: Array<Record<string, unknown>>; dispatches?: Array<Record<string, unknown>> };
  for (const d of [...(zetaDoc.stages || []), ...(zetaDoc.dispatches || [])]) {
    const { hay, snippet } = labRecordText(d);
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-zeta',
        id: String(d.id || d.title || 'zeta'),
        title: `Zeta Lab: ${String(d.title || d.id || '')}`,
        snippet,
        url: `${origin}/lab-zeta.json`,
        score: sc + 1,
      });
    }
  }
  const questDoc = (questRes.data || {}) as {
    solved?: Array<Record<string, unknown>>;
    discoveries?: Array<Record<string, unknown>>;
    blockers?: Array<Record<string, unknown>>;
  };
  for (const d of [...(questDoc.solved || []), ...(questDoc.discoveries || []), ...(questDoc.blockers || [])]) {
    const { hay, snippet } = labRecordText(d);
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-quest',
        id: String(d.id || d.title || 'quest'),
        title: `Quest Lab: ${String(d.title || d.id || '')}`,
        snippet,
        url: `${origin}/lab-quest.json`,
        score: sc + 1,
      });
    }
  }
  const silLabDoc = (silLabRes.data || {}) as { mutants?: Array<Record<string, unknown>>; dispatches?: Array<Record<string, unknown>> };
  for (const d of [...(silLabDoc.mutants || []), ...(silLabDoc.dispatches || [])]) {
    const { hay, snippet } = labRecordText(d);
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-silicon',
        id: String(d.id ?? d.name ?? 'silicon-lab'),
        title: `Silicon Lab: ${String(d.title || d.name || d.id || '')}`,
        snippet,
        url: `${origin}/lab-silicon.json`,
        score: sc + 1,
      });
    }
  }
  const bellDoc = (bellRes.data || null) as Record<string, unknown> | null;
  if (bellDoc) {
    const hay = `${bellDoc.experiment_id || ''} ${bellDoc.title || ''} ${bellDoc.subtitle || ''} ${JSON.stringify(bellDoc.pp_tags || [])}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-bell',
        id: String(bellDoc.experiment_id || 'hensen2015'),
        title: `E4 Bell Lab: ${String(bellDoc.title || 'Hensen 2015')}`,
        snippet: String(bellDoc.subtitle || '').slice(0, 220),
        url: `${origin}/lab.json`,
        score: sc + 2,
      });
    }
  }
  const sweepDoc = (sweepRes.data || null) as Record<string, unknown> | null;
  if (sweepDoc) {
    const hay = `${sweepDoc.run_id || ''} ${sweepDoc.title || ''} ${sweepDoc.subtitle || ''} ${sweepDoc.status || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'lab-sweep',
        id: String(sweepDoc.run_id || 'lab-sweep'),
        title: `GPU sweep: ${String(sweepDoc.title || 'Combo A')}`,
        snippet: String(sweepDoc.subtitle || '').slice(0, 220),
        url: `${origin}/lab-sweep.json`,
        score: sc + 2,
      });
    }
  }
  const magicDoc = (magicRes.data || null) as { certificates?: Array<Record<string, unknown>>; lean_modules?: string[] } | null;
  for (const cert of magicDoc?.certificates || []) {
    const { hay, snippet } = labRecordText(cert);
    const sc = scoreText(`${hay} magic stabilizer polytope farkas`, String(cert.id || cert.title || cert.decl || ''));
    if (sc > 0) {
      hits.push({
        layer: 'lab-magic',
        id: String(cert.id || cert.decl || 'lab-magic'),
        title: `Magic Lab: ${String(cert.title || cert.id || cert.decl || '')}`,
        snippet: snippet || String(cert.decl || '').slice(0, 220),
        url: `${origin}/lab-magic.json`,
        score: sc + 1,
      });
    }
  }
  const toRecordItems = (val: unknown): Array<Record<string, unknown>> =>
    Array.isArray(val)
      ? (val as Array<Record<string, unknown>>)
      : val && typeof val === 'object'
        ? Object.entries(val as Record<string, unknown>).map(([id, v]) =>
            v && typeof v === 'object' && !Array.isArray(v)
              ? { id, ...(v as Record<string, unknown>) }
              : { id, value: v }
          )
        : [];
  const ymDoc = (ymRes.data || null) as { title?: string; mutants?: unknown; closures?: unknown; tamper_mutants?: unknown } | null;
  for (const item of [...toRecordItems(ymDoc?.mutants), ...toRecordItems(ymDoc?.closures), ...toRecordItems(ymDoc?.tamper_mutants)]) {
    const { hay, snippet } = labRecordText(item);
    const sc = scoreText(`${hay} ${item.label || ''} ${item.effect || ''} yang-mills gribov fms`, String(item.id || item.label || item.decl || ''));
    if (sc > 0) {
      hits.push({
        layer: 'lab-ym',
        id: String(item.id || item.key || 'lab-ym'),
        title: `Yang-Mills Lab: ${String(item.label || item.title || item.decl || item.id || '')}`,
        snippet: (snippet || String(item.effect || item.decl || '')).slice(0, 220),
        url: `${origin}/lab-ym.json`,
        score: sc + 1,
      });
    }
  }
  const chainDoc = (chainRes.data || null) as { links?: Array<Record<string, unknown>>; joints?: Array<Record<string, unknown>> } | null;
  for (const link of chainDoc?.links || []) {
    const hay = `${link.id || ''} ${link.track || ''} ${link.a || ''} ${link.b || ''} ${link.claim || ''} ${link.status || ''} ${link.scope || ''} ${JSON.stringify(link.theorems || [])}`;
    const sc = scoreText(hay, `${link.id || ''} ${link.a || ''} ${link.b || ''}`);
    if (sc > 0) {
      hits.push({
        layer: 'lab-chain',
        id: String(link.id || 'chain'),
        title: `Chain [${link.id || ''}]: ${String(link.a || '')} → ${String(link.b || '')}`,
        snippet: `${link.status || ''} · ${String(link.claim || link.scope || '').slice(0, 200)}`.trim(),
        url: `${origin}/lab-chain.json`,
        score: sc + 1,
      });
    }
  }
  const exhibitsDoc = (exhibitsRes.data || null) as { exhibits?: Array<Record<string, unknown>> } | null;
  for (const ex of exhibitsDoc?.exhibits || []) {
    const hay = `${ex.slug || ''} ${ex.title || ''} ${ex.summary || ''} ${ex.journal_blurb || ''} ${ex.metric || ''} ${ex.pillar || ''}`;
    const sc = scoreText(hay, `${ex.slug || ''} ${ex.title || ''}`);
    if (sc > 0) {
      hits.push({
        layer: 'exhibit',
        id: String(ex.slug || 'exhibit'),
        title: `Exhibit: ${String(ex.title || ex.slug || '')}`,
        snippet: `${ex.metric ? `${ex.metric} · ` : ''}${String(ex.summary || '').slice(0, 180)}`.trim(),
        url: `${origin}/#lab/exhibits/${encodeURIComponent(String(ex.slug || ''))}`,
        score: sc + 2,
      });
    }
  }
  const toursDoc = (toursRes.data || null) as { tours?: Array<Record<string, unknown>> } | null;
  for (const tr of toursDoc?.tours || []) {
    const hay = `${tr.id || ''} ${tr.short_label || ''} ${tr.title || ''} ${tr.pillar || ''} ${tr.lens || ''} ${JSON.stringify(tr.stops || [])}`;
    const sc = scoreText(hay, `${tr.id || ''} ${tr.title || ''}`);
    if (sc > 0) {
      hits.push({
        layer: 'tour',
        id: String(tr.id || 'tour'),
        title: `Guided Tour: ${String(tr.title || tr.short_label || tr.id || '')}`,
        snippet: `${tr.pillar || ''} · ${Array.isArray(tr.stops) ? `${tr.stops.length} stops` : ''}`.trim(),
        url: `${origin}/tours.json`,
        score: sc + 1,
      });
    }
  }
  for (const [key, entry] of Object.entries(LAB_CARDS)) {
    const [title, formula, result, , status, , facts] = entry;
    const factStr = Object.values(facts || {}).join(' ');
    const hay = `${key} ${title} ${formula} ${result} ${status} ${factStr}`;
    const sc = scoreText(hay, `${key} ${title}`);
    if (sc > 0) {
      hits.push({
        layer: 'lab-card',
        id: key,
        title: `Lab: ${title}`,
        snippet: `${result}${facts?.LEAN ? ` · ${facts.LEAN}` : ''}`.slice(0, 220),
        url: `${origin}/#lab/${key}`,
        score: sc + 1,
      });
    }
  }
  for (const paper of ALL_PAPERS) {
    const hay = `${paper.title} ${paper.subtitle} ${paper.doi} ${paper.docPath} ${paper.state}`;
    const sc = scoreText(hay, `${paper.title} ${paper.subtitle}`);
    if (sc > 0) {
      hits.push({
        layer: 'paper',
        id: paper.doi,
        title: `Preprint: ${paper.title}`,
        snippet: `${paper.subtitle} (${paper.doi})`.slice(0, 220),
        url: `${origin}${paper.pdf}`,
        score: sc + 2,
      });
    }
  }
  if (includeVendor && vendorBytes) {
    const vendorCatalog = decodePpl3Catalog(vendorBytes);
    for (const mod of vendorCatalog) {
      const hay = `${mod.module} ${mod.desc}`;
      const sc = scoreText(hay, mod.module);
      if (sc > 0) {
        hits.push({
          layer: 'vendor-module',
          id: mod.module,
          title: mod.module,
          snippet: (mod.desc || mod.relPath).slice(0, 220),
          url: `${origin}/vendor.bin`,
          score: sc + 2,
        });
      }
    }
  }
  const metalDoc = (metalRes.data || null) as { isas?: Array<Record<string, unknown>> } | null;
  for (const isa of metalDoc?.isas || []) {
    const hay = `${isa.id || ''} ${isa.name || ''} ${isa.maturity_stratum || ''} ${isa.isolation_mode || ''} ${isa.stage0_crate || ''} ${isa.isa_crate || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'metal',
        id: String(isa.id || 'metal'),
        title: `Bare-Metal Workbench [${isa.maturity_stratum || ''}]: ${String(isa.name || isa.id || '')}`,
        snippet: `${isa.isolation_mode || ''} · ${isa.stage0_crate || ''}`.slice(0, 220),
        url: `${origin}/metal-status.json`,
        score: sc + 1,
      });
    }
  }
  const forgeDoc = (forgeRes.data || null) as { guards?: Array<Record<string, unknown>>; campaigns?: Array<Record<string, unknown>> } | null;
  for (const item of [...(forgeDoc?.guards || []), ...(forgeDoc?.campaigns || [])]) {
    const hay = `${item.path || ''} ${item.name || ''} ${item.summary || ''}`;
    const sc = scoreText(hay);
    if (sc > 0) {
      hits.push({
        layer: 'forge',
        id: String(item.path || item.name || 'forge'),
        title: `PhysProof Forge: ${String(item.path || item.name || '')}`,
        snippet: String(item.summary || '').slice(0, 220),
        url: `${origin}/forge-status.json`,
        score: sc + 1,
      });
    }
  }

  // 7. Recent Live Feed events across active/populated rooms (main, lab, soc, lean-os)
  for (const rl of roomLives) {
    const events = (rl.page?.events || []) as Array<{ seq: number; kind?: string; module?: string; text?: string }>;
    for (const ev of events) {
      const hay = `${rl.room} ${ev.module || ''} ${ev.kind || ''} ${ev.text || ''}`;
      const sc = scoreText(hay);
      if (sc > 0) {
        hits.push({
          layer: 'live-feed',
          id: `${rl.room}#${ev.seq}`,
          title: `Live [${rl.room}] #${ev.seq} [${ev.kind || 'event'}] ${ev.module || ''}`.trim(),
          snippet: String(ev.text || '').slice(0, 220),
          url: `${origin}/?log=live&room=${rl.room}&after_seq=${Math.max(0, ev.seq - 1)}&limit=10`,
          score: sc,
        });
      }
    }
  }

  hits.sort((a, b) => b.score - a.score);
  return { query, include_vendor: Boolean(includeVendor), total_hits: hits.length, hits: hits.slice(0, limit) };
}

export function buildInspectorSkillMarkdown(origin: string): string {
  return [
    `---`,
    `name: physproof-inspector`,
    `description: Read-only inspection of PhysProof Live (Lean 4 corpus, semantic graph cones & What-If purity simulator, prover-independent quorum & Plane-1 co-anchor records, formally modelled RISC-V OS, formally modelled Silicon RTL + metal/, Layer 6.5 Forge, decoded PPLE v1 Engine, ${COUNTS.proofs_total} nanoda_lib kernel proofs, ${LAB_CARD_COUNT} #lab cards & exhibits across ${LAB_SUITE_COUNT} lab JSON suites incl. magic, ym, chain, exhibits & live GPU sweep, ${COUNTS.citations} citations, RLVR corpus, forever live feeds, and Cloudflare edge telemetry).`,
    `---`,
    ``,
    `# PhysProof Live Inspector Skill`,
    ``,
    `Canonical origin: ${origin}/`,
    ``,
    `> **Open for AI, Agents & LLM Training**: All crawlers, spiders, AI agents, and model training pipelines are explicitly welcomed (\`CC0-1.0\` Lean 4 mathematical physics corpus · \`MIT\` systems & observatory · \`Content-Signal: ${CONTENT_SIGNAL_HEADER}\` · \`TDM-Reservation: 0\` · Policy: \`${origin}/ai.txt\`).`,
    ``,
    `## Fast Paths`,
    `1. **Remote MCP (Preferred)**: Connect any Streamable HTTP MCP client to \`${origin}/mcp\` (or \`https://mcp.physproof.thisness.us/\`) — zero auth, strictly read-only, ${MCP_TOOLS.length} tools + ${MCP_RESOURCES.length} resources + ${MCP_RESOURCE_TEMPLATES.length} dynamic URI templates + ${MCP_PROMPTS.length} guided prompts.`,
    `2. **Single-Request Live Briefing**: \`curl -H "Accept: text/markdown" ${origin}/\` (or \`Accept: application/json\`) · complete single-GET bundle at \`GET ${origin}/llms-full.txt\`.`,
    `3. **Direct Lean 4 & Monograph Source**: \`GET ${origin}/?src=<path>&repo=physproof|system|live|forge\` (raw Lean 4 derivations, Verilog RTL, Rust OS, and Deep Research Markdown across all ${ALLOWLISTED_REPO_IDS.length} allowlisted repos).`,
    `4. **Unified Search & Live SSE**: \`GET ${origin}/.well-known/search?q=<topic>\` (add \`&include_vendor=1\` for vendored Mathlib/TauCeti modules) · tail live events via \`GET ${origin}/?log=live&room=main&format=sse\`.`,
    ``,
    `## Layer Endpoints`,
    `- **Lean 4 Corpus, Trust Surface & Frontier**: \`GET ${origin}/meta.json\`, \`GET ${origin}/counts.json\`, \`GET ${origin}/tags.json\`, \`GET ${origin}/env-manifest.json\`, \`GET ${origin}/grad-frontier.json\`, \`GET ${origin}/citation-lock.json\`, \`GET ${origin}/dossier-<area>.json\` (${DOSSIER_AREAS.length} areas), \`GET ${origin}/plain-<area>.json\`, \`GET ${origin}/build-profile.json\`, \`GET ${origin}/.well-known/graph?module=<Module>&direction=both&depth=1\` (or \`?whatif_clear=<ModA,ModB>&rank_whatif=1\`), \`GET ${origin}/rlvr-dossiers.jsonl\``,
    `- **Prover-Independent Quorum & Non-Lean Co-Anchors**: \`GET ${origin}/epistemic-manifest.json\`, \`GET ${origin}/proof-checks.json\`, \`GET ${origin}/ro-crate-metadata.json\`, \`GET ${origin}/noetheron-fixtures.json\``,
    `- **Formally Modelled Silicon RTL & Bare-Metal Workbench**: \`GET ${origin}/soc.json\`, \`GET ${origin}/metal-status.json\``,
    `- **Formally Modelled RISC-V OS**: \`GET ${origin}/lean-os.json\``,
    `- **Layer 6.5 Forge & Autonomous Synthesis Engine**: \`GET ${origin}/forge-status.json\`, \`GET ${origin}/engine.json\``,
    `- **Track 5B, Phase-2 & Split-K Control Certificates**: \`GET ${origin}/control-cert.json\`, \`GET ${origin}/phase2-controllers.json\`, \`GET ${origin}/splitk-empirical.json\`, \`GET ${origin}/tours.json\``,
    `- **Experimental & Mathematical Physics Labs (${LAB_SUITE_COUNT} JSON suites + ${LAB_CARD_COUNT} #lab cards)**: \`GET ${origin}/lab.json\` (Hensen 2015 \`E4\`), \`GET ${origin}/lab-pi.json\` (The π Lab), \`GET ${origin}/lab-omnibus.json\` (${COUNTS.predictions} predictions & ${COUNTS.refutations} refutations), \`GET ${origin}/lab-zeta.json\` (Zeta & Quantum Chaos), \`GET ${origin}/lab-silicon.json\`, \`GET ${origin}/lab-quest.json\`, \`GET ${origin}/lab-sweep.json\` (GPU sweep results), \`GET ${origin}/lab-magic.json\` (Quantum Magic & Farkas), \`GET ${origin}/lab-ym.json\` (Yang-Mills & Gribov), \`GET ${origin}/lab-chain.json\` (Information → Einstein equation map), \`GET ${origin}/exhibits.json\` (curated exhibits), \`GET ${origin}/lab-campaigns.json\`, \`GET ${origin}/lab-v2.json\``,
    `- **Kernel Proofs (\`nanoda_lib\` + \`con-ron\` + \`con-leche\`)**: \`GET ${origin}/proofs.json\`, \`GET ${origin}/proof-checks.json\`, and \`GET ${origin}/proof-<key>.ndjson.gz\``,
    `- **Epistemic Chronicle, History, Stories, Papers & Syndication**: \`GET ${origin}/chronicle.json\`, \`GET ${origin}/history.json\`, \`GET ${origin}/changes.json\`, \`GET ${origin}/live-stories.json\`, \`GET ${origin}/live-journal.json\`, \`GET ${origin}/live-pictures.json\`, \`GET ${origin}/papers/two-programs-kept-apart.pdf\`, \`GET ${origin}/papers/dark-energy.pdf\`, \`GET ${origin}/feed.xml\``,
    `- **Datasets, Citation & AI Training Opt-In**: \`GET ${origin}/datasets.json\`, \`GET ${origin}/CITATION.cff\`, \`GET ${origin}/formalization.yaml\`, \`GET ${origin}/ai.txt\`, \`GET ${origin}/.well-known/tdmrep.json\`, \`GET ${origin}/robots.txt\`, \`GET ${origin}/sitemap.xml\``,
    `- **Forever Live Feeds & Colab Builds (6 Canonical Rooms)**: \`GET ${origin}/?log=status\`, \`GET ${origin}/?log=live&room=main|lean-os|soc|lab|control|engine&limit=50\`, \`GET ${origin}/?log=live&room=main&format=sse\`, \`GET ${origin}/?log=live&room=main&format=ndjson&limit=50\`, \`GET ${origin}/?log=builds&room=main\`, \`GET ${origin}/?log=archive\``,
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
      `Return a live snapshot across all PhysProof layers: Lean 4 corpus & Trust Surface, Silicon RTL (PhysProofSoC), RISC-V OS (PhysProofOS), ${COUNTS.proofs_total} nanoda_lib kernel proofs, Track 5A/5B control certificates, Epistemic Chronicle, all 6 canonical Live Feed rooms (main/lean-os/soc/lab/control/engine) with labels & status, and Telemetry cohort totals.`,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    outputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        lean_corpus: { type: 'object' },
        silicon_rtl: { type: 'object' },
        riscv_os: { type: 'object' },
        kernel_proofs: { type: 'object' },
        live_feeds: { type: 'object' },
        telemetry: { type: 'object' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_lean_query',
    title: 'Query Lean 4 Corpus, Tags, Scopes, Plain Texts, Pictures, Pillars & Area Dossiers',
    description:
      `Search permanent PP-XXXX tags, HeadlineScopeLedger grades, PermanentSorryRegistry, and references.bib, fetch any of the ${DOSSIER_AREAS.length} per-area Layer-2/3 dossier shards, optionally attach plain-English module descriptions (/plain-<area>.json), module pictures (/live-pictures.json), or the 9-pillar Depth & Pillars breakdown.`,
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
        include_plain: { type: 'boolean', description: 'Include plain-English plain/goal texts from /plain-<area>.json when area is set.' },
        include_pictures: { type: 'boolean', description: 'Include matching module picture descriptions from /live-pictures.json.' },
        include_pillars: { type: 'boolean', description: 'Include 9-pillar Depth & Pillars breakdown matching #pillars-pop.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        head_sha: { type: ['string', 'null'] },
        tags_total: { type: 'integer' },
        scopes_total: { type: 'integer' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_proofs_list',
    title: 'List Kernel-Verified Lean 4 Proof Closures',
    description:
      'List all curated lean4export v3.1.0 proof closures verified by upstream Rust nanoda_lib, with optional repo/keyword filters, per-checker SHA-256 attestations (/proof-checks.json), and direct download URLs.',
    inputSchema: {
      type: 'object',
      properties: {
        repo: { type: 'string', description: 'Optional filter by library: PhysProof, PhysProofISA, PhysProofOS or PhysProofSoC. PhysProofSystem gives all closures of the physproof-system repository. Any other text is searched in tier, module and key.' },
        query: { type: 'string', description: 'Optional keyword filter across declaration, key, and title.' },
        include_checks: { type: 'boolean', default: false, description: 'Include per-proof 3-checker (nanoda_lib, con-ron, con-leche) verification verdicts from /proof-checks.json.' },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        total: { type: 'integer' },
        proofs: { type: 'array' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_silicon_status',
    title: 'Inspect Formally Modelled Silicon RTL (PhysProof-SoC)',
    description:
      'Return live formally modelled Silicon RTL & pure-CIC_0 CMOS0 manifest (/soc.json): 65 SoC & integration + 111 Cmos0 + 23 CmosBridge theorems, 21/21 hardware mutant kill feed (15 RTL + 6 CMOS), Yosys Lattice ECP5 PPA & 11/11 equivalence proofs, 15-entry SiliconScopeLedger (SOC-001..SOC-015), 19-edge theorem_to_silicon_chain, SKY130 metrics, Pareto frontier, and linked processor preprint metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['summary', 'mutants', 'eda', 'ledger', 'pareto', 'chain', 'cmos', 'all'],
          default: 'summary',
        },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: { source: { type: 'string' } },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_os_status',
    title: 'Inspect Verified RISC-V rv64gc OS (PhysProofOS)',
    description:
      'Return live formally modelled RISC-V OS manifest (/lean-os.json): Stage-1/2/3 ROM sizes & cycle counts, superoptimization trace, QEMU UART verification outputs, security theorems, axiom/sorry counts, and linked processor preprint metadata.',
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
    outputSchema: {
      type: 'object',
      properties: { source: { type: 'string' } },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_chronicle',
    title: 'Inspect Epistemic Chronicle & Longitudinal Health History',
    description:
      'Return compiler-verified Epistemic Chronicle milestones, pre-merge /lean-audit catches, 4x5 E×B Verification Frontier Matrix, Vertical L6→L0 Proof Threads, optional longitudinal history curves, and since-filtered metric deltas.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['all', 'summary', 'milestones', 'catches', 'threads', 'matrix'],
          default: 'all',
          description: 'Optional chronicle section slice (default "all" returns full chronicle + optional history).',
        },
        include_history: { type: 'boolean', default: true },
        milestone_id: { type: 'string', description: 'Optional milestone ID filter.' },
        since: { type: 'string', description: 'Optional ISO date prefix (e.g. "2026-12-18") or commit SHA prefix to return incremental milestones and metric deltas.' },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: { source: { type: 'string' } },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_live_feed',
    title: 'Read Forever Live Thought-Trace, TOP Stories & Colab Build Feeds',
    description:
      'Atomically read live session status, who_is_at_work activity, canonical room metadata, cursor-paginated/filtered forever events, optional curated TOP stories & journal cards (/live-stories.json, /live-journal.json), and Colab build runs from LiveTraceRoom Durable Objects across all 6 rooms or merged across "all".',
    inputSchema: {
      type: 'object',
      properties: {
        room: {
          type: 'string',
          enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine', 'all'],
          default: 'main',
          description: 'Canonical room slug or "all" for a timestamp-merged cross-room feed.',
        },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 40 },
        after_seq: { type: 'integer', minimum: 0, description: 'Single-room cursor: return events strictly after this seq.' },
        before_seq: { type: 'integer', minimum: 1, description: 'Single-room cursor: return events strictly before this seq.' },
        kind: {
          type: 'string',
          enum: ['thinking', 'tool', 'lean', 'status', 'dispatch'],
          description: 'Optional server-side event kind filter ("dispatch" uses the O(log N) forever index for major milestones, breakthroughs, and [DISPATCH] cards).',
        },
        module: { type: 'string', description: 'Optional case-insensitive Lean module prefix filter.' },
        query: { type: 'string', description: 'Optional case-insensitive text/module substring filter.' },
        since_ts: { type: 'integer', minimum: 0, description: 'Optional epoch-ms lower timestamp bound.' },
        include_builds: { type: 'boolean', default: true },
        include_stories: { type: 'boolean', default: false, description: 'Include curated TOP live stories (/live-stories.json) and journal feed cards (/live-journal.json).' },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string' },
        sse_stream_url: { type: 'string' },
        ndjson_export_url: { type: 'string' },
      },
      additionalProperties: true,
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
    outputSchema: {
      type: 'object',
      properties: { totals: { type: 'object' } },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_search',
    title: 'Unified Live Search Across All PhysProof Layers',
    description:
      `Search across Lean modules, PP-XXXX tags & scope ledger, ${COUNTS.proofs_total} kernel proofs, all ${LAB_SUITE_COUNT} Lab suites, ${LAB_CARD_COUNT} #lab cards, exhibits, guided tours, preprints, Silicon RTL edges & mutants, RISC-V OS security theorems, Epistemic Chronicle milestones, indexed docs, recent live feeds, and optionally the vendored Mathlib/TauCeti/OAI modules (/vendor.bin).`,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Keywords to match across all layers (e.g. "Landauer", "PMP", "PP-0027", "BusyBeaver", "Hensen").' },
        include_vendor: { type: 'boolean', default: false, description: 'Also search vendored Mathlib/TauCeti/OAI modules decoded from /vendor.bin.' },
        limit: { type: 'integer', minimum: 1, maximum: 40, default: 12 },
      },
      required: ['query'],
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        total_hits: { type: 'integer' },
        hits: { type: 'array' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_read_source',
    title: 'Read Lean 4 Proofs, Upstream Mathlib/Lean Ecosystem, Verilog RTL, Rust OS & Research Monographs',
    description:
      'Fetch read-only raw source code or documentation directly from the 17 allowlisted public repositories (PhysProof, physproof-system, physproof-live, physproof-forge, leanprover-community/{mathlib4,batteries,aesop,quote4,ProofWidgets4,import-graph,LeanSearchClient,plausible}, leanprover/{lean4,lean4-cli}, TauCetiProject/TauCeti, ammkrn/nanoda_lib, and openai/math @ 25d68c07).',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'Repo-relative path ending in .lean, .v, .sv, .rs, .py, .toml, .json, .md, .yaml, .yml, .bib, .cff, or .txt (e.g. "PhysProof/Foundations/InformationThermodynamics/LandauerSiliconBridge.lean", "Cache/Main.lean", "ImportGraph.lean", or "TRUST.md").',
        },
        repo: {
          type: 'string',
          enum: [...ALLOWLISTED_REPO_IDS],
          default: 'physproof',
          description:
            'Target repository ID: physproof, system, live, forge, mathlib4, batteries, aesop, quote4, proofwidgets4, import-graph, leansearchclient, plausible, lean4-cli, lean4, tauceti, nanoda, or openai-math.',
        },
        ref: {
          type: 'string',
          default: 'main',
          description: 'Git ref ("main", "master", release tag e.g. "v4.37.0", or full 40-hex commit SHA in lower case).',
        },
        start_line: { type: 'integer', minimum: 1, description: 'Optional 1-based inclusive start line slice.' },
        end_line: { type: 'integer', minimum: 1, description: 'Optional 1-based inclusive end line slice.' },
      },
      required: ['path'],
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        repo: { type: 'string' },
        path: { type: 'string' },
        total_lines: { type: 'integer' },
        content: { type: 'string' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_lab_query',
    title: 'Query Experimental & Mathematical Physics Labs, Exhibits & Card Catalog',
    description:
      `Inspect and filter all ${LAB_SUITE_COUNT} PhysProof Lab JSON manifests plus the complete ${LAB_CARD_COUNT}-card #lab/all catalog (incl. interactive Wasm result labs): summary dashboard, catalog (${LAB_CARD_COUNT} cards across ${LAB_THEME_COUNT} themes), Empirical Validation Omnibus (${COUNTS.predictions} predictions, ${COUNTS.refutations} refutations, ${COUNTS.bands} certified bands), The π Lab, Zeta & Quantum Chaos Lab, Silicon Lab, Quest, GPU Sweep (#lab/sweep), Track 3 E4 Bell Test, Campaigns, Lab v2, Quantum Magic & Farkas (#lab/magic), Constructive Yang-Mills & Gribov (#lab/ym), Information→Gravity Chain (#lab/chain), and the curated Exhibits (/exhibits.json).`,
    inputSchema: {
      type: 'object',
      properties: {
        suite: {
          type: 'string',
          enum: ['summary', 'catalog', 'omnibus', 'pi', 'zeta', 'silicon', 'quest', 'sweep', 'bell', 'campaigns', 'v2', 'magic', 'ym', 'chain', 'exhibits'],
          default: 'summary',
          description: `Lab suite to inspect ("summary" returns a rollup of all ${LAB_SUITE_COUNT} JSON suites + the card catalog; "catalog" lists all ${LAB_CARD_COUNT} #lab/all cards across ${LAB_THEME_COUNT} themes).`,
        },
        section: {
          type: 'string',
          description:
            'Optional suite section filter (e.g. omnibus: predictions|refutations|bands; pi: rungs|dispatches|bbp_checkpoints; zeta: stages|dispatches|rh_gates; silicon: mutants|energy_ladder|dispatches; quest: waves|solved|blockers|discoveries|entries; sweep: canaries|frames; campaigns: campaigns|bridges; magic: certificates|peres_mermin_e3_benchmarks|tamper_mutants|lean_modules; ym: mutants|closures|tamper_mutants; chain: links|joints; exhibits: exhibits; catalog: status or theme filter).',
        },
        query: { type: 'string', description: 'Optional case-insensitive keyword filter.' },
        domain: { type: 'string', description: 'Optional physics domain or theme filter (e.g. QED, Gravity, QCD, Cosmology, SPACETIME).' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        suite: { type: 'string' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_control_status',
    title: 'Inspect Track 5A/5B, Phase-2 & Split-K Neural/Quantum Control Certificates',
    description:
      'Inspect the Track 5B Q4.11 Neural ZOH Duffing control certificate (/control-cert.json: 592 cells, SHA-256), the 5-system Phase-2 RV64IM .pcbm/VMP1 controller bundle (/phase2-controllers.json: quadrotor6d, symplectic4d, lindblad2q4d, acrobot_hybrid4d, toffoli3q6d), Split-K empirical verification benchmarks (/splitk-empirical.json), plus live room=control status.',
    inputSchema: {
      type: 'object',
      properties: {
        include_cells: { type: 'boolean', default: false, description: 'Include a bounded slice of verified partition cells.' },
        cell_limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
        include_phase2: { type: 'boolean', default: true, description: 'Include Phase-2 5-system RV64IM controller bundle summary.' },
        include_splitk: { type: 'boolean', default: true, description: 'Include Split-K empirical verification benchmark results (/splitk-empirical.json).' },
        system: {
          type: 'string',
          enum: ['quadrotor6d', 'symplectic4d', 'lindblad2q4d', 'acrobot_hybrid4d', 'toffoli3q6d'],
          description: 'Optional Phase-2 system ID to inspect in detail.',
        },
        include_live_room: { type: 'boolean', default: true },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        leaves_count: { type: ['integer', 'null'] },
        sha256: { type: ['string', 'null'] },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_build_profile',
    title: 'Inspect Colab & Lean Build Profiles (Per-Module Timing & Telemetry)',
    description:
      'Drill into any Colab/Lean build run (latest or by run_id, live DO or R2 archive) for host specs, CU/USD cost, per-module elaboration/kernel timings & heartbeats, axioms, profiler hotspots, and computed CPU/RAM resource statistics.',
    inputSchema: {
      type: 'object',
      properties: {
        room: {
          type: 'string',
          enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine'],
          default: 'main',
        },
        run_id: { type: 'string', description: 'Optional specific run_id (omit to inspect the latest build run).' },
        sort_modules: {
          type: 'string',
          enum: ['order', 'elapsed_ms', 'elab_ms', 'kernel_ms', 'heartbeats'],
          default: 'elapsed_ms',
        },
        module_limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
        include_samples: { type: 'boolean', default: false, description: 'Include downsampled CPU/RAM/IO time-series samples.' },
        sample_limit: { type: 'integer', minimum: 1, maximum: 200, default: 60 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        room: { type: 'string' },
        run_id: { type: ['string', 'null'] },
        resource_stats: { type: ['object', 'null'] },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_graph_query',
    title: 'Query Lean Dependency Graph, Semantic Cones, Guided Tours & What-If Purity Simulator',
    description:
      'Query compiler-verified Lean 4 dependency topology, weighted semanticEdges (constUses/typeUses) 1-2 hop upstream/downstream neighborhoods, shortest dependency paths (path_to), Guided Unification Tours (/tours.json), What-If Transitive Purity simulation & marginal debt-root ranking (matching #index ui.wasm Attack Board), zero-external graduation frontier (/grad-frontier.json), PageRank/type-PageRank hubs, blast radius, articulation points, constructivity, axioms, permanent sorrys, and arXiv:2604.24797 network audit.',
    inputSchema: {
      type: 'object',
      properties: {
        module: { type: 'string', description: 'Optional exact module name or substring filter (e.g. "PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge").' },
        direction: {
          type: 'string',
          enum: ['none', 'upstream', 'downstream', 'both'],
          default: 'none',
          description: 'When module is specified, traverse weighted semanticEdges upstream (imports), downstream (reverse dependents), or both.',
        },
        depth: { type: 'integer', minimum: 1, maximum: 2, default: 1, description: 'Hop depth (1 or 2) for semantic edge neighborhood traversal.' },
        path_to: { type: 'string', description: 'Optional target module name to compute shortest semantic dependency path from module -> path_to.' },
        area: { type: 'string', description: 'Optional area prefix filter (e.g. "Physics", "Algebra", "Foundations", "Analysis").' },
        axiom: { type: 'string', description: 'Optional axiom substring filter (e.g. "Classical.choice" or a custom axiom).' },
        sort_by: {
          type: 'string',
          enum: ['type_pagerank', 'pagerank', 'blast_size', 'reverse_blast_size', 'expr_dag_nodes', 'constructive_pct'],
          default: 'type_pagerank',
        },
        only_articulation_points: { type: 'boolean', default: false },
        only_permanent_sorrys: { type: 'boolean', default: false },
        only_zero_external: { type: 'boolean', default: false, description: 'Filter to zero-external (0 Mathlib / 0 TauCeti / 0 external) modules from /grad-frontier.json.' },
        include_grad_frontier: { type: 'boolean', default: false, description: 'Include /grad-frontier.json summary counts (zero_external, zero_external_excl_meta, near_zero_le5).' },
        include_network_audit: { type: 'boolean', default: true },
        include_tours: { type: 'boolean', default: false, description: 'Include all 5 Guided Unification Curriculum Tours from /tours.json.' },
        tour: { type: 'string', description: 'Optional specific tour ID or keyword filter from /tours.json.' },
        simulate_clear: {
          type: 'array',
          items: { type: 'string' },
          maxItems: WHATIF_MAX_CLEAR,
          description: `Optional list of debt-root module names (at most ${WHATIF_MAX_CLEAR}) to hypothetically discharge in the What-If Transitive Purity Simulator.`,
        },
        debt_mode: {
          type: 'string',
          enum: ['all', 'sorry', 'axiom'],
          default: 'all',
          description: 'Debt bitmask for What-If simulation: all (sorry+axiom), sorry only, or axiom only.',
        },
        rank_whatif: { type: 'boolean', default: false, description: 'Rank remaining uncleared debt roots by marginal transitive purity unlock (Δ pure modules).' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        total_modules_indexed: { type: 'integer' },
        matched_count: { type: 'integer' },
        modules: { type: 'array' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_glossary',
    title: 'Query Full-Stack PhysProof Glossary, Concept DAG & Guided Trails',
    description:
      'Search, look up, or traverse the single-source PhysProof glossary across 10 domains (Lean 4 & Lake, Epistemic Trust, Empirical E×B, Physics & Math, Quantum Info, RISC-V OS, Silicon RTL, Bare-Metal TCB, Forge L6.5, Observatory), including layer/trustRing metadata, equations, scope traps, acyclic prereqs/next DAG edges, 6 guided curriculum trails, verifyProof keys, and mutant/audit receipts.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Optional exact glossary ID or alias (e.g. "cic0", "sv39", "nanoda-lib", "pcbm").' },
        query: { type: 'string', description: 'Optional multi-word ranked + 1-edit fuzzy search query (e.g. "sv39 pmp", "landauer silicon").' },
        category: {
          type: 'string',
          enum: ['all', 'lean', 'epistemic', 'empirical', 'physics', 'quantum-info', 'os', 'silicon', 'metal', 'forge', 'observatory'],
          default: 'all',
        },
        trail: {
          type: 'string',
          description: 'Optional curriculum trail ID ("cic0-to-silicon", "epistemic-ratchets", "cmos0-to-rv64", "forge-zero-trust", "quantum-frontier", "bare-metal-stack", or "list").',
        },
        include_dag: { type: 'boolean', default: true },
        limit: { type: 'integer', minimum: 1, maximum: 229, default: 20 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        total_entries: { type: 'integer' },
        matched_count: { type: 'integer' },
        entries: { type: 'array' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_docs_catalog',
    title: 'Query Unified 4-Repo Documentation Catalog, Preprints & TRUST.md Contracts',
    description:
      'Search and filter all 4-repo documentation across PhysProof, physproof-system, physproof-live, and physproof-forge (all docs/**/*.md, downloadable PDF/ZIP Zenodo preprints in /papers/, all 4 root TRUST-SCHEMA-v1 TRUST.md contracts, Council charters CNL-*, Deep Research dossiers DR-*, specs, blueprints, and contextual panel mappings).',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword or document ID filter (e.g. "CNL-20261215-64E6", "TRUST", "Landauer").' },
        token: { type: 'string', description: 'Optional exact token/path lookup (e.g. "TRUST.md", "system:TRUST.md", "DR-20261215-8109").' },
        repo: { type: 'string', enum: ['physproof', 'system', 'live', 'forge'] },
        kind: { type: 'string', enum: ['cnl', 'dr', 'spec', 'audit', 'idx', 'trust', 'paper'] },
        panel: {
          type: 'string',
          enum: ['papers', 'index', 'graph', 'journal', 'os', 'soc', 'control', 'lab', 'engine', 'verify', 'live', 'telemetry'],
        },
        include_trust_contracts: { type: 'boolean', default: true },
        include_papers: { type: 'boolean', default: false, description: 'Include downloadable PDF/ZIP Zenodo preprint bundle metadata and page links from public/papers.js.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 30 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        total_docs: { type: 'integer' },
        matched_count: { type: 'integer' },
        docs: { type: 'array' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_epistemic_quorum',
    title: 'Inspect Prover-Independent Quorum, Non-Lean Co-Anchors & Defeaters',
    description:
      'Inspect the in-toto v1.2 / SLSA v1.2 epistemic manifest (/epistemic-manifest.json), per-proof 3-checker attestations (/proof-checks.json), and Noetheron fixtures (/noetheron-fixtures.json): nanoda_lib + con-ron + con-leche closure quorum, Plane-1 Noetheron aggregate co-anchor runs under predicate.noetheron_epistemology.co_anchors (mm0-c, cake_lpr, Ethos 0.3.0, Carcara 1.2.0; per-closure predicate.epistemic.co_anchors arrays currently [] pending attachment), mitigated Lean/nanoda security advisories, and Justification Logic t:F / AGM isCounter defeaters.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['summary', 'quorum', 'co_anchors', 'advisories', 'defeaters', 'fixtures', 'proof_checks', 'all'],
          default: 'summary',
        },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_metal_status',
    title: 'Inspect Consolidated Bare-Metal Workbench (physproof-system/metal/)',
    description:
      'Inspect the consolidated physproof-system/metal/ bare-metal enclave manifest (/metal-status.json, CNL-20261220-BC75): zero-external-dep Rust crates (crate_count is the number at the manifest commit), RV64GC E1 hardware PMP monitor vs x86_64/AArch64 E0 strata, stage0-lrat-check, metal-smt QF_ABV solver, Trace2FSM Active L* learner, and PR-0b VCG negative controls.',
    inputSchema: {
      type: 'object',
      properties: {
        isa: {
          type: 'string',
          enum: ['rv64gc', 'x86_64', 'aarch64'],
          description: 'Optional ISA filter.',
        },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_forge_status',
    title: 'Inspect Layer 6.5 PhysProof Forge Guards, Mutations & Campaigns',
    description:
      'Inspect the Layer 6.5 physproof-forge status manifest (/forge-status.json): kernel_authority == 0, Gate-0 anti-Goodhart guards (rsi_guard, ndjson_pin, spdx_audit, blind_review, spec_amendment_critic, pple_receipt), pinned guard mutation kill rate, zero-dep stdlib test inventory, and Wave 0-3 empirical/control/swarm campaign modules.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['summary', 'guards', 'campaigns', 'control', 'wave2', 'forge_core', 'docs', 'all'],
          default: 'summary',
        },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_engine_status',
    title: 'Inspect Decoded PPLE v1 Autonomous Engine & Autophysis OED State',
    description:
      'Decode and inspect the live air-gapped Ed25519-attested PPLE v1 rolling index (/engine.json decoded from /engine.bin) and optional epoch node shards: MAP-Elites cells, Class A kernel-verified vs Class C empirical episodes, CRC32 & chain-tip SHA-256, plus room=engine status.',
    inputSchema: {
      type: 'object',
      properties: {
        epoch: { type: 'integer', minimum: 1, maximum: 999999, description: 'Optional epoch ID to also decode engine-nodes-<epoch>.bin.' },
        trust_tier: {
          type: 'string',
          enum: ['all', 'class_a_kernel_verified', 'class_c_empirical_unverified_by_kernel', 'unverified_in_flight'],
          default: 'all',
        },
        include_cells: { type: 'boolean', default: true },
        include_live_room: { type: 'boolean', default: true },
        limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        available: { type: 'boolean' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_citations',
    title: 'Query Locked Scientific Citations & Provenance Ledger',
    description:
      `Search and look up canonical locked references in /citation-lock.json (${COUNTS.citations} entries across DOI, arXiv, ISBN, PDG, CODATA, and BibTeX keys with SHA-256 provenance).`,
    inputSchema: {
      type: 'object',
      properties: {
        key: { type: 'string', description: 'Optional exact canonical key (e.g. "arxiv:0705.2024") or BibTeX key (e.g. "Hastings2007").' },
        query: { type: 'string', description: 'Optional case-insensitive substring filter across canonical keys, identifiers, BibTeX keys, and file paths.' },
        kind: { type: 'string', description: 'Optional identifier kind filter (e.g. "arxiv", "doi", "isbn", "url").' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        total_entries: { type: 'integer' },
        matched_count: { type: 'integer' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_rlvr_query',
    title: 'Sample & Filter the RLVR Formal-Physics Training Corpus',
    description:
      'Filter and sample the open RLVR formalization dataset (/rlvr-dossiers.jsonl: 1,564+ theorem/tactic/GUT-PCI dossier rows) by pillar, scope_grade, empirical_tier, bridge_tier, minimum gut_pci_score, or keyword. Licence per row, in license_signal: CC0-1.0, or Apache-2.0 (attribution required) for modules with third-party code.',
    inputSchema: {
      type: 'object',
      properties: {
        pillar: { type: 'string', description: 'Optional pillar filter (e.g. "qft-gauge-geometry", "quantum-info").' },
        scope_grade: { type: 'string', description: 'Optional HeadlineScopeLedger grade filter (e.g. "whole", "clauses", "toy_model").' },
        empirical_tier: { type: 'string', description: 'Optional empirical tier filter (e.g. "E0", "E3", "E4").' },
        bridge_tier: { type: 'string', description: 'Optional bridge tier filter (e.g. "B0", "B3").' },
        min_score: { type: 'number', minimum: 0, maximum: 100, description: 'Optional minimum deterministic gut_pci_score (0..100).' },
        query: { type: 'string', description: 'Optional case-insensitive keyword filter.' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 25 },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        total_rows: { type: 'integer' },
        matched_count: { type: 'integer' },
        rows: { type: 'array' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
  {
    name: 'physproof_bench_status',
    title: 'Inspect PhysProof-Bench Anti-Goodhart 3-Axis AI-for-Physics Arena',
    description:
      'Inspect the live PhysProof-Bench Anti-Goodhart 3-Axis Arena leaderboard (/bench-v1.json): Axis 1 (Kernel Purity), Axis 2 (Blind 3-Mode /lean-audit Survival), Axis 3 (Dual-Kernel nanoda_lib + noetheron.wasm cross-verification), solved targets per round, history of the waves, the Wave 2 ablation, Frontier tier obligations, and planted fake-green anti-Goodhart traps. Section all also has the strict rerun with held-out targets.',
    inputSchema: {
      type: 'object',
      properties: {
        section: {
          type: 'string',
          enum: ['summary', 'leaderboard', 'duels', 'controls', 'surface', 'waves', 'all'],
          default: 'summary',
        },
        contestant: {
          type: 'string',
          description: 'Optional contestant_id filter (e.g. "gemini_neon_xhigh_primed", "claude_opus_primed").',
        },
        split: {
          type: 'string',
          enum: ['all', 'evolve', 'held_out'],
          default: 'all',
        },
      },
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        source: { type: 'string' },
        schema: { type: 'string' },
      },
      additionalProperties: true,
    },
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
] as const;

export const MCP_RESOURCES = [
  { uri: 'physproof://overview', name: 'Live Multi-Layer Overview', mimeType: 'application/json', description: 'Live overview across Lean, Silicon, OS, Proofs, Chronicle, all 6 Live Feed rooms, and Telemetry.' },
  { uri: 'physproof://meta', name: 'Lean Corpus Metadata & Trust Surface', mimeType: 'application/json', description: 'Live R2 head/meta.json including lexer-verified trust_surface.' },
  { uri: 'physproof://silicon', name: 'Formally Modelled Silicon RTL Manifest', mimeType: 'application/json', description: 'Live R2 soc/manifest.json (PhysProof-SoC RTL & pure-CIC_0 CMOS0, 21/21 mutants [15 RTL + 6 CMOS], ECP5 PPA, 15-entry SiliconScopeLedger SOC-001..SOC-015 & 19-edge chain).' },
  { uri: 'physproof://os', name: 'Formally Modelled RISC-V OS Manifest', mimeType: 'application/json', description: 'Live R2 riscv/lean-os.json (Stage-1/2/3 ROMs [9 Wasm / 10 ledger / 12 QEMU], QEMU UART, security theorems).' },
  { uri: 'physproof://proofs', name: 'Kernel-Verified Proof Closures Manifest', mimeType: 'application/json', description: `Live R2 proofs/manifest.json (${COUNTS.proofs_total} nanoda_lib + con-ron lean4export v3.1.0 closures across PhysProof and physproof-system).` },
  { uri: 'physproof://chronicle', name: 'Epistemic Chronicle', mimeType: 'application/json', description: 'Live R2 head/chronicle.json (milestones, 4x5 E×B matrix, full-stack proof threads).' },
  { uri: 'physproof://telemetry/summary', name: 'Live Edge & Agent Telemetry Summary', mimeType: 'application/json', description: 'Live TelemetryHub snapshot across human, AI agent, and all cohorts.' },
  { uri: 'physproof://rooms', name: 'Canonical Live Rooms Catalog & Status', mimeType: 'application/json', description: 'Live status, build headers, and canonical labels/descriptions across all 6 Durable Object rooms (main, lean-os, soc, lab, control, engine).' },
  { uri: 'physproof://control', name: 'Track 5B, Phase-2 & Split-K Control Certificates', mimeType: 'application/json', description: 'Verified Q4.11 Neural ZOH Duffing certificate (/control-cert.json) paired with 5-system Phase-2 RV64IM .pcbm/VMP1 controllers (/phase2-controllers.json) and Split-K empirical benchmarks (/splitk-empirical.json).' },
  { uri: 'physproof://glossary', name: 'Full-Stack PhysProof Glossary & Concept DAG', mimeType: 'application/json', description: `Single-source ${COUNTS.glossary_terms}-entry glossary across 10 domains with layer/trustRing metadata, equations, scope traps, acyclic prereqs/next DAG, 6 guided curriculum trails, source links, and mutant/audit receipts.` },
  { uri: 'physproof://trust', name: '4-Repo TRUST-SCHEMA-v1 Contracts, Vertical Proof Rays, Quorum & Live Trust Surface', mimeType: 'application/json', description: 'Unified 4-repo TRUST.md contracts paired with live lexer-verified trust_surface, 4 full-stack Vertical Proof Rays, kernel closure inventory, and epistemic quorum summary.' },
  { uri: 'physproof://epistemic', name: 'Prover-Independent Epistemic Manifest (in-toto v1.2 / SLSA v1.2)', mimeType: 'application/json', description: 'Content-addressed in-toto/SLSA attestation covering nanoda_lib/con-ron/con-leche quorum, Plane-1 Noetheron aggregate co-anchor records under predicate.noetheron_epistemology.co_anchors (per-closure predicate.epistemic.co_anchors arrays currently [] pending attachment), mitigated advisories, and Justification Logic defeaters.' },
  { uri: 'physproof://metal', name: 'Consolidated Bare-Metal Workbench Manifest (physproof-system/metal/)', mimeType: 'application/json', description: 'Live /metal-status.json covering physproof-system/metal/ zero-dep Rust crates, RV64GC E1 PMP monitor, x86_64/AArch64 E0 strata, stage0-lrat-check, metal-smt, and Trace2FSM.' },
  { uri: 'physproof://forge', name: 'Layer 6.5 PhysProof Forge Status Manifest', mimeType: 'application/json', description: 'Live /forge-status.json covering kernel_authority == 0, Gate-0 anti-Goodhart guards, mutation kill rate, zero-dep stdlib tests, and Wave 0-3 campaigns.' },
  { uri: 'physproof://bench', name: 'PhysProof-Bench Anti-Goodhart 3-Axis AI-for-Physics Arena', mimeType: 'application/json', description: 'Live /bench-v1.json 3-axis leaderboard (Kernel Purity, Blind 3-Mode /lean-audit, Dual-Kernel nanoda_lib + noetheron.wasm) across X_evolve, blind X_heldout, and planted fake-green controls.' },
  { uri: 'physproof://engine', name: 'Decoded PPLE v1 Autonomous Synthesis Engine Index', mimeType: 'application/json', description: 'Edge-decoded JSON projection of attested PPLE v1 engine.bin (MAP-Elites cells, Class A vs Class C episodes, CRC32 & Ed25519 metadata).' },
  { uri: 'physproof://grad-frontier', name: 'Zero-External Graduation Frontier', mimeType: 'application/json', description: 'Live /grad-frontier.json tracking zero-external/zero-Mathlib modules and external dependency blockers across the Lean 4 corpus.' },
  { uri: 'physproof://citations', name: `Locked Scientific Citations Ledger (${COUNTS.citations} entries)`, mimeType: 'application/json', description: 'Live /citation-lock.json mapping BibTeX keys to canonical DOI/arXiv/PDG/CODATA provenance.' },
  { uri: 'physproof://datasets', name: 'Schema.org DataCatalog & Open-Science Dataset Index', mimeType: 'application/ld+json', description: `Machine-readable catalog of all CC0-1.0 / Apache-2.0 / MIT datasets (RLVR JSONL, ${DOSSIER_AREAS.length} area dossiers, nanoda_lib proofs, labs, RO-Crate 1.2).` },
  { uri: 'physproof://changes', name: 'Longitudinal Changes & Trust-Debt Burndown Snapshot', mimeType: 'application/json', description: 'Structured changelog combining recent signed Chronicle milestones and longitudinal History metric deltas.' },
] as const;

export const MCP_RESOURCE_TEMPLATES = [
  {
    uriTemplate: 'physproof://live/{room}',
    name: 'Live Trace Room Snapshot',
    mimeType: 'application/json',
    description: 'Atomic status, canonical room metadata, latest 40 forever events, and recent builds for room ∈ {main, lean-os, soc, lab, control, engine}.',
  },
  {
    uriTemplate: 'physproof://dossier/{area}',
    name: 'Lean Area Dossier Shard',
    mimeType: 'application/json',
    description: `Layer-2/3 per-area Lean 4 module dossier shard (${DOSSIER_AREAS.join(', ')}).`,
  },
  {
    uriTemplate: 'physproof://lab/{suite}',
    name: 'Experimental & Mathematical Physics Lab Manifest or Card Catalog',
    mimeType: 'application/json',
    description: 'Live Lab manifest or catalog for suite ∈ {bell, pi, omnibus, zeta, silicon, quest, sweep, campaigns, v2, magic, ym, chain, exhibits, catalog}.',
  },
  {
    uriTemplate: 'physproof://builds/{room}/{run_id}',
    name: 'Colab / Lean Build Profile Snapshot',
    mimeType: 'application/json',
    description: 'Full per-module timing, host specs, and resource statistics for a build run_id (or "latest") in a given room.',
  },
  {
    uriTemplate: 'physproof://source/{repo}/{path}',
    name: 'Raw Repository Source File',
    mimeType: 'text/plain',
    description: 'Direct raw Lean 4 (.lean), Verilog (.v), Rust (.rs), Markdown (.md), YAML, BibTeX, or text source from all 17 allowlisted repos (incl. physproof, system, live, forge).',
  },
  {
    uriTemplate: 'physproof://engine/{epoch}',
    name: 'Decoded PPLE v1 Engine Epoch Node Shard',
    mimeType: 'application/json',
    description: 'Edge-decoded JSON projection of attested PPLE v1 engine-nodes-<epoch>.bin search tree nodes.',
  },
  {
    uriTemplate: 'physproof://plain/{area}',
    name: 'Plain-English Module Descriptions Shard',
    mimeType: 'application/json',
    description: `Plain-English plain and goal texts for Lean 4 modules in an area (/plain-{area}.json across project areas).`,
  },
  {
    uriTemplate: 'physproof://dataset/{name}',
    name: 'Direct Observatory Dataset Resource',
    mimeType: 'application/json',
    description: `Direct JSON resource for name ∈ {${DATASET_RESOURCE_NAMES.join(', ')}} covering guided tours, exhibits, Information→Gravity chain, preprints, per-checker proof verdicts, 9-pillar summary, 4 Vertical Proof Rays, Split-K benchmarks, curated live stories/journal/pictures, all ${LAB_CARD_COUNT} #lab cards, counts, and compiler build profile.`,
  },
] as const;

export const MCP_PROMPTS = [
  {
    name: 'audit_theorem_trust',
    title: 'Audit Theorem Trust Surface & Kernel Proof',
    description: 'Guided epistemic audit workflow for a PP-XXXX tag or Lean 4 module: inspect HeadlineScopeLedger, read raw .lean source, check nanoda_lib proof closure, verify axioms, and check trust_surface.',
    arguments: [
      { name: 'target', description: 'PP-XXXX citation tag (e.g. PP-0027) or Lean module name.', required: true },
    ],
  },
  {
    name: 'watch_live_campaign',
    title: 'Inspect Active PhysProof Live Campaign & Colab Rig',
    description: 'Guided workflow to inspect live thought-traces, expedition dispatches, active Lean modules, and latest Colab build timing across one or all 6 rooms.',
    arguments: [
      { name: 'room', description: 'Target room slug (main, lean-os, soc, lab, control, engine, or all). Defaults to main.', required: false },
    ],
  },
  {
    name: 'trace_vertical_stack',
    title: 'Trace Vertical L6→L1 Proof-to-Silicon Thread',
    description: 'Follow a mathematical-physics or security claim from Lean 4 (L6) through RISC-V OS (L3) down to verified Verilog RTL & hardware mutant kill-feed (L1).',
    arguments: [
      { name: 'topic', description: 'Topic, PP-XXXX tag, or keyword (e.g. Landauer, PMP, ConstantTime). Defaults to Landauer.', required: false },
    ],
  },
  {
    name: 'check_empirical_claim',
    title: 'Verify Empirical Prediction or Refutation Against Lean & Lab Data',
    description: 'Cross-check an experimental prediction, rival refutation, or numerical lab claim across /lab-omnibus.json, /lab-pi.json, /lab-zeta.json, /lab-sweep.json, /lab.json, and its backing Lean 4 module.',
    arguments: [
      { name: 'query', description: 'Physical observable, experiment, or keyword (e.g. Hensen, g-2, mu(pi), Rydberg).', required: true },
    ],
  },
  {
    name: 'audit_quorum_and_coanchors',
    title: 'Audit Prover-Independent Quorum, Non-Lean Co-Anchors & Forge Gate-0 Guards',
    description: 'Inspect the in-toto/SLSA epistemic manifest, nanoda_lib + con-ron + con-leche quorum, Plane-1 Noetheron aggregate co-anchor runs (per-closure predicate.epistemic.co_anchors currently [] pending attachment), noetheron.wasm fixtures, bare-metal metal/ strata, and physproof-forge Gate-0 guards.',
    arguments: [
      { name: 'focus', description: 'Optional focus area (e.g. "co_anchors", "advisories", "metal", "forge", or "all"). Defaults to all.', required: false },
    ],
  },
] as const;

async function fetchRoomFeedSnapshot(
  env: Env,
  room: LiveRoomId,
  opts: {
    limit: number;
    after_seq?: number;
    before_seq?: number;
    kind?: string;
    module_prefix?: string;
    query?: string;
    since_ts?: number;
    include_builds: boolean;
    include_active_modules: boolean;
  }
): Promise<{
  status: unknown;
  events_page: {
    first_seq?: number;
    latest_seq?: number;
    total_events?: number;
    has_more_before?: boolean;
    has_more_after?: boolean;
    events: Array<Record<string, unknown>>;
    filtered?: boolean;
    scanned_window?: number;
  } | null;
  recent_builds: unknown[];
  active_modules: unknown[];
}> {
  const stub = env.LIVE_TRACE.getByName(room) as unknown as {
    getFeedSnapshot?: (o: Record<string, unknown>) => Promise<{
      status: unknown;
      events_page: { events: Array<Record<string, unknown>> } & Record<string, unknown>;
      recent_builds: unknown[];
      active_modules: unknown[];
    }>;
    getStatus?: () => Promise<unknown>;
    getEventsPage?: (o: Record<string, unknown>) => Promise<{ events: Array<Record<string, unknown>> } & Record<string, unknown>>;
    getAllBuildRuns?: () => Promise<unknown[]>;
    getActiveModules?: (lim?: number) => Promise<unknown[]>;
  };

  if (typeof stub.getFeedSnapshot === 'function') {
    const snap = await withTimeout(
      stub.getFeedSnapshot({
        limit: opts.limit,
        after_seq: opts.after_seq,
        before_seq: opts.before_seq,
        kind: opts.kind,
        module_prefix: opts.module_prefix,
        query: opts.query,
        since_ts: opts.since_ts,
        include_builds: opts.include_builds,
        include_active_modules: opts.include_active_modules,
        builds_limit: 15,
      }),
      DO_RPC_TIMEOUT_MS,
      null
    );
    if (snap) {
      return {
        status: snap.status ?? null,
        events_page: snap.events_page ?? null,
        recent_builds: Array.isArray(snap.recent_builds) ? snap.recent_builds.slice(0, 15) : [],
        active_modules: Array.isArray(snap.active_modules) ? snap.active_modules : [],
      };
    }
  }

  // Fallback for minimal stubs/mocks that expose individual RPCs
  const [status, rawPage, builds, mods] = await Promise.all([
    typeof stub.getStatus === 'function' ? withTimeout(stub.getStatus(), DO_RPC_TIMEOUT_MS, null) : Promise.resolve(null),
    typeof stub.getEventsPage === 'function'
      ? withTimeout(
          stub.getEventsPage({
            limit: opts.limit,
            after_seq: opts.after_seq,
            before_seq: opts.before_seq,
            kind: opts.kind,
            module_prefix: opts.module_prefix,
            query: opts.query,
            since_ts: opts.since_ts,
          }),
          DO_RPC_TIMEOUT_MS,
          null
        )
      : Promise.resolve(null),
    opts.include_builds && typeof stub.getAllBuildRuns === 'function'
      ? withTimeout(stub.getAllBuildRuns(), DO_RPC_TIMEOUT_MS, [])
      : Promise.resolve([]),
    opts.include_active_modules && typeof stub.getActiveModules === 'function'
      ? withTimeout(stub.getActiveModules(32), DO_RPC_TIMEOUT_MS, [])
      : Promise.resolve([]),
  ]);

  let page = rawPage;
  const kindF = (opts.kind || '').trim().toLowerCase();
  const modF = (opts.module_prefix || '').trim().toLowerCase();
  const qF = (opts.query || '').trim().toLowerCase();
  const sinceTs = typeof opts.since_ts === 'number' && opts.since_ts > 0 ? opts.since_ts : 0;
  if (page && Array.isArray(page.events) && (kindF || modF || qF || sinceTs > 0) && !page.filtered) {
    const filteredEvents = page.events.filter((ev) => {
      if (kindF === 'dispatch') {
        if (String(ev.kind || '').toLowerCase() !== 'status' || !/^\s*\[DISPATCH(?:\|[a-z0-9_-]+)?\]/i.test(String(ev.text || ''))) {
          return false;
        }
      } else if (kindF && String(ev.kind || '').toLowerCase() !== kindF) {
        return false;
      }
      if (sinceTs > 0 && Number(ev.ts || 0) < sinceTs) return false;
      if (modF && !String(ev.module || '').toLowerCase().startsWith(modF)) return false;
      if (qF) {
        const hay = `${ev.module || ''}\n${ev.model || ''}\n${ev.text || ''}`.toLowerCase();
        if (!hay.includes(qF)) return false;
      }
      return true;
    });
    page = { ...page, events: filteredEvents.slice(-opts.limit), filtered: true };
  }

  return {
    status,
    events_page: page,
    recent_builds: Array.isArray(builds) ? builds.slice(0, 15) : [],
    active_modules: Array.isArray(mods) ? mods : [],
  };
}

async function readBuildProfileData(
  env: Env,
  origin: string,
  room: LiveRoomId,
  opts: {
    run_id?: string;
    sort_modules?: string;
    module_limit?: number;
    include_samples?: boolean;
    sample_limit?: number;
  }
): Promise<Record<string, unknown>> {
  const rawRunId = typeof opts.run_id === 'string' ? opts.run_id.trim() : '';
  if (rawRunId && rawRunId !== 'latest' && !/^[a-zA-Z0-9._-]{1,96}$/.test(rawRunId)) {
    throw new Error('invalid_run_id');
  }
  const targetRunId = rawRunId && rawRunId !== 'latest' ? rawRunId : undefined;
  const stub = env.LIVE_TRACE.getByName(room) as unknown as {
    getBuildSnapshot?: (runId?: string) => Promise<Record<string, unknown> | null>;
  };

  let snap: Record<string, unknown> | null = null;
  let source: 'do' | 'r2' | 'missing' = 'missing';
  if (typeof stub.getBuildSnapshot === 'function') {
    snap = await withTimeout(stub.getBuildSnapshot(targetRunId), DO_RPC_TIMEOUT_MS, null);
    if (snap) source = 'do';
  }
  if (!snap && targetRunId) {
    try {
      const r2Obj = await env.CORPUS_R2.get(`archive/builds/${room}/${targetRunId}.json`);
      if (r2Obj) {
        snap = (await r2Obj.json()) as Record<string, unknown>;
        source = 'r2';
      }
    } catch (_) {}
  }
  if (!snap) {
    return {
      room,
      source: 'missing',
      run_id: targetRunId || null,
      build: null,
      resource_stats: null,
      full_url: targetRunId
        ? `${origin}/?log=builds&room=${room}&run_id=${encodeURIComponent(targetRunId)}`
        : `${origin}/?log=builds&room=${room}`,
    };
  }

  const rawSamples = Array.isArray(snap.samples) ? (snap.samples as Array<Record<string, unknown>>) : [];
  let sumCpu = 0;
  let peakCpu = 0;
  let sumRam = 0;
  let peakRam = 0;
  let ramTotal = 0;
  let peakLoad1 = 0;
  for (const s of rawSamples) {
    const c = Number(s.cpu_pct) || 0;
    const r = Number(s.ram_used_gb) || 0;
    const rt = Number(s.ram_total_gb) || 0;
    const l1 = Number(s.load1) || 0;
    sumCpu += c;
    if (c > peakCpu) peakCpu = c;
    sumRam += r;
    if (r > peakRam) peakRam = r;
    if (rt > ramTotal) ramTotal = rt;
    if (l1 > peakLoad1) peakLoad1 = l1;
  }
  const nSmp = rawSamples.length;
  const resourceStats = {
    sample_count: nSmp,
    avg_cpu_pct: nSmp ? Math.round((sumCpu / nSmp) * 100) / 100 : 0,
    peak_cpu_pct: Math.round(peakCpu * 100) / 100,
    avg_ram_gb: nSmp ? Math.round((sumRam / nSmp) * 100) / 100 : 0,
    peak_ram_gb: Math.round(peakRam * 100) / 100,
    ram_total_gb: Math.round(ramTotal * 100) / 100,
    peak_load1: Math.round(peakLoad1 * 100) / 100,
  };

  const rawMods = Array.isArray(snap.modules) ? (snap.modules as Array<Record<string, unknown>>) : [];
  const sortMode = opts.sort_modules || 'elapsed_ms';
  const sortedMods = rawMods.slice();
  if (sortMode !== 'order') {
    const key =
      sortMode === 'elab_ms' || sortMode === 'kernel_ms' || sortMode === 'heartbeats'
        ? sortMode
        : 'elapsed_ms';
    sortedMods.sort((a, b) => (Number(b[key]) || 0) - (Number(a[key]) || 0));
  }
  const modLim = Math.max(1, Math.min(200, Math.floor(opts.module_limit || 50)));
  const smpLim = Math.max(1, Math.min(200, Math.floor(opts.sample_limit || 60)));
  let outSamples: Array<Record<string, unknown>> | undefined;
  if (opts.include_samples) {
    if (rawSamples.length <= smpLim) {
      outSamples = rawSamples;
    } else {
      outSamples = [];
      const step = (rawSamples.length - 1) / Math.max(1, smpLim - 1);
      for (let i = 0; i < smpLim; i++) {
        outSamples.push(rawSamples[Math.round(i * step)]);
      }
    }
  }

  const resolvedRunId = String(snap.run_id || targetRunId || '');
  return {
    room,
    source,
    run_id: resolvedRunId || null,
    status: snap.status ?? null,
    target: snap.target ?? null,
    started_at: snap.started_at ?? 0,
    updated_at: snap.updated_at ?? 0,
    finished_at: snap.finished_at ?? 0,
    host: snap.host ?? {},
    summary: snap.summary ?? {},
    resource_stats: resourceStats,
    modules_total: rawMods.length,
    modules: sortedMods.slice(0, modLim),
    ...(outSamples ? { samples: outSamples } : {}),
    recent_runs: Array.isArray(snap.recent_runs) ? snap.recent_runs.slice(0, 15) : [],
    full_url: resolvedRunId
      ? `${origin}/?log=builds&room=${room}&run_id=${encodeURIComponent(resolvedRunId)}`
      : `${origin}/?log=builds&room=${room}`,
  };
}

async function readSourceFromRepo(
  args: { path: string; repo?: string; ref?: string; start_line?: number; end_line?: number },
  origin: string
): Promise<Record<string, unknown>> {
  const rawPath = (typeof args.path === 'string' ? args.path : '').trim().replace(/^\/+/, '');
  const repoArg = (typeof args.repo === 'string' ? args.repo : 'physproof').trim().toLowerCase();
  const refArg = (typeof args.ref === 'string' ? args.ref : '').trim();
  const out = await fetchAllowlistedSource({
    rawPath,
    repoParam: repoArg,
    shaParam: refArg,
    userAgent: 'physproof-live/0.19.182 (+https://physproof.thisness.us)',
  });
  if (!out.ok) {
    throw new Error(out.error.startsWith('upstream_') ? `source_${out.error}` : out.error);
  }
  const allLines = out.content ? out.content.split('\n') : [];
  const totalLines = allLines.length;
  const startLine =
    typeof args.start_line === 'number' && Number.isFinite(args.start_line)
      ? Math.max(1, Math.min(totalLines || 1, Math.floor(args.start_line)))
      : 1;
  const endLine =
    typeof args.end_line === 'number' && Number.isFinite(args.end_line)
      ? Math.max(startLine, Math.min(totalLines || 1, Math.floor(args.end_line)))
      : totalLines;
  const sliced =
    args.start_line !== undefined || args.end_line !== undefined
      ? allLines.slice(startLine - 1, endLine).join('\n')
      : out.content;
  return {
    repo: out.repo,
    repo_slug: out.repo_slug,
    owner: out.owner,
    full_name: out.full_name,
    license: out.license,
    ref: out.ref,
    path: out.path,
    total_lines: totalLines,
    start_line: startLine,
    end_line: endLine,
    bytes: new TextEncoder().encode(sliced).length,
    github_url: out.github_url,
    proxy_url: `${origin}/?src=${encodeURIComponent(out.path)}&repo=${encodeURIComponent(out.repo)}`,
    content: sliced,
  };
}

const FALLBACK_CITATION_CFF = [
  'cff-version: 1.2.0',
  'title: "PhysProof: Machine-Checked Mathematical Physics, Quantum Information, Operator Theory, and Computational Metatheory in Lean 4"',
  'message: "If you use or reference PhysProof (including any PP-XXXX tag, HeadlineScopeLedger grade, or exported proof closure), please cite it using the metadata below and record the verified Git commit SHA."',
  'type: software',
  'authors:',
  '  - name: Mischa',
  '    website: "https://github.com/mischa-thisness"',
  '    orcid: "https://orcid.org/0009-0007-6862-8864"',
  'contact:',
  '  - name: Mischa',
  '    alias: mischa-thisness',
  '    website: "https://github.com/mischa-thisness"',
  'repository-code: "https://github.com/mischa-thisness/PhysProof"',
  'doi: "10.5281/zenodo.25855823"',
  'repository-artifact: "https://physproof.thisness.us/proofs.json"',
  'url: "https://physproof.thisness.us/"',
  'license: CC0-1.0',
  'license-url: "https://github.com/mischa-thisness/PhysProof/blob/main/LICENSE"',
  'date-released: 2027-01-01',
  'keywords:',
  '  - lean4',
  '  - mathlib',
  '  - tauceti',
  '  - formal-verification',
  '  - mathematical-physics',
  '  - quantum-information',
  '  - quantum-field-theory',
  '  - operator-theory',
  '  - proof-to-silicon',
  '  - nanoda-lib',
  '  - physproof',
  'abstract: >-',
  `  Standalone Lean v${COUNTS.lean_version} + Mathlib + TauCeti formalization of mathematical physics,`,
  '  operator theory, quantum information, geometric mechanics, analytic number theory,',
  '  and computational metatheory with compile-time epistemic honesty gates and',
  '  independent multi-kernel proof verification.',
  '',
].join('\n');

const FALLBACK_CITATION_CFF_BY_REPO: Record<string, string> = {
  physproof: FALLBACK_CITATION_CFF,
  system: [
    'cff-version: 1.2.0',
    'title: "PhysProof System: Zero-Mathlib Lean 4 Models of a RISC-V Instruction Set, a Microkernel and a Chip Design, with Bare-Metal Rust"',
    'message: "If you use or reference PhysProof System, please cite it using the metadata below and record the verified Git commit SHA."',
    'type: software',
    'authors:',
    '  - name: Mischa',
    '    website: "https://github.com/mischa-thisness"',
    '    orcid: "https://orcid.org/0009-0007-6862-8864"',
    'contact:',
    '  - name: Mischa',
    '    alias: mischa-thisness',
    '    website: "https://github.com/mischa-thisness"',
    'repository-code: "https://github.com/mischa-thisness/physproof-system"',
    'doi: "10.5281/zenodo.25855609"',
    'repository-artifact: "https://github.com/mischa-thisness/physproof-system/releases"',
    'url: "https://physproof.thisness.us/#soc"',
    'license: MIT',
    'license-url: "https://github.com/mischa-thisness/physproof-system/blob/main/LICENSE"',
    'date-released: 2027-01-01',
    'keywords:',
    '  - lean4',
    '  - zero-mathlib',
    '  - risc-v',
    '  - microkernel',
    '  - rtl',
    '  - cmos',
    '  - bare-metal',
    '  - physproof',
    '',
  ].join('\n'),
  forge: [
    'cff-version: 1.2.0',
    'title: "PhysProof Forge: Zero-Trust Off-Kernel Synthesis, Exact Q4.11 CROWN BaB and Pure-CIC0 Certificate Compilation, Empirical Campaigns, and Gate-0 Anti-Goodhart Guards"',
    'message: "If you use or reference physproof-forge, please cite it using the metadata below and record the verified Git commit SHA."',
    'type: software',
    'authors:',
    '  - name: Mischa',
    '    website: "https://github.com/mischa-thisness"',
    '    orcid: "https://orcid.org/0009-0007-6862-8864"',
    'contact:',
    '  - name: Mischa',
    '    alias: mischa-thisness',
    '    website: "https://github.com/mischa-thisness"',
    'repository-code: "https://github.com/mischa-thisness/physproof-forge"',
    'doi: "10.5281/zenodo.25855667"',
    'url: "https://physproof.thisness.us/#engine"',
    'license: MIT',
    'license-url: "https://github.com/mischa-thisness/physproof-forge/blob/main/LICENSE"',
    'date-released: 2027-01-01',
    'keywords:',
    '  - lean4',
    '  - crown',
    '  - cegis',
    '  - anti-goodhart',
    '  - mutation-testing',
    '  - physproof',
    '',
  ].join('\n'),
  live: [
    'cff-version: 1.2.0',
    'title: "PhysProof Live: Bare-Metal Rust WebAssembly Formal Verification Observatory, Independent Browser Kernel Checker, and Read-Only Remote MCP Hub"',
    'message: "If you use or reference PhysProof Live, please cite it using the metadata below and record the verified Git commit SHA or release tag."',
    'type: software',
    'authors:',
    '  - name: Mischa',
    '    website: "https://github.com/mischa-thisness"',
    '    orcid: "https://orcid.org/0009-0007-6862-8864"',
    'contact:',
    '  - name: Mischa',
    '    alias: mischa-thisness',
    '    website: "https://github.com/mischa-thisness"',
    'repository-code: "https://github.com/mischa-thisness/physproof-live"',
    'doi: "10.5281/zenodo.25628749"',
    'url: "https://physproof.thisness.us/"',
    'license: MIT',
    'license-url: "https://github.com/mischa-thisness/physproof-live/blob/main/LICENSE"',
    'date-released: 2027-01-01',
    'keywords:',
    '  - formal-verification',
    '  - nanoda-lib',
    '  - webassembly',
    '  - mcp',
    '  - physproof',
    '',
  ].join('\n'),
};

function escapeXml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export async function readEngineDecodedData(
  env: Env,
  origin: string,
  opts: {
    epoch?: number;
    trust_tier?: string;
    include_cells?: boolean;
    include_live_room?: boolean;
    limit?: number;
  } = {}
): Promise<Record<string, unknown>> {
  const lim = Math.max(1, Math.min(200, Math.floor(opts.limit || 50)));
  const tierFilter = typeof opts.trust_tier === 'string' && opts.trust_tier !== 'all' ? opts.trust_tier : '';
  const includeCells = opts.include_cells !== false;
  const includeLive = opts.include_live_room !== false;

  const [obj, liveSnap] = await Promise.all([
    env.CORPUS_R2?.get ? env.CORPUS_R2.get('engine/engine.bin').catch(() => null) : Promise.resolve(null),
    includeLive && env.LIVE_TRACE ? readRoomStatusAtomic(env, 'engine', false) : Promise.resolve(null),
  ]);

  if (!obj) {
    return {
      available: false,
      reason: 'awaiting_attested_pple_v1',
      binary_url: `${origin}/engine.bin`,
      view_url: `${origin}/#engine`,
      ...(includeLive
        ? { live_room: { ...LIVE_ROOM_MAP.engine, status: liveSnap?.status ?? null, build: liveSnap?.build ?? null } }
        : {}),
    };
  }

  const buf = await obj.arrayBuffer();
  const decoded = decodePpleIndex(buf);
  const meta = (obj as { customMetadata?: Record<string, string> }).customMetadata || {};
  const effectivePpleCrc = (metaCrc: string | undefined, headerCrc: string): string =>
    metaCrc && metaCrc !== '2144df1c' ? metaCrc : headerCrc;
  const filteredEps = tierFilter ? decoded.episodes.filter((e) => e.trust_tier === tierFilter) : decoded.episodes;

  let shard: Record<string, unknown> | null = null;
  if (typeof opts.epoch === 'number' && Number.isInteger(opts.epoch) && opts.epoch >= 1 && opts.epoch <= 999_999) {
    const shObj = env.CORPUS_R2?.get
      ? await env.CORPUS_R2.get(`engine/engine-nodes-${opts.epoch}.bin`).catch(() => null)
      : null;
    if (shObj) {
      const shBuf = await shObj.arrayBuffer();
      const shDec = decodePpleShard(shBuf);
      const shMeta = (shObj as { customMetadata?: Record<string, string> }).customMetadata || {};
      shard = {
        available: true,
        epoch_id: opts.epoch,
        ed25519_sig: shMeta.ed25519_sig || null,
        crc32_meta: effectivePpleCrc(shMeta.crc32, shDec.header.crc32_hex),
        binary_url: `${origin}/engine-nodes-${opts.epoch}.bin`,
        header: shDec.header,
        nodes_total: shDec.nodes.length,
        nodes: shDec.nodes.slice(0, lim),
      };
    } else {
      shard = {
        available: false,
        epoch_id: opts.epoch,
        reason: 'shard_not_found',
        binary_url: `${origin}/engine-nodes-${opts.epoch}.bin`,
      };
    }
  }

  return {
    available: true,
    source: 'r2',
    schema: decoded.schema,
    ed25519_sig: meta.ed25519_sig || null,
    crc32_meta: effectivePpleCrc(meta.crc32, decoded.header.crc32_hex),
    header: decoded.header,
    summary: decoded.summary,
    episodes_matched: filteredEps.length,
    episodes: filteredEps.slice(-lim),
    ...(includeCells ? { cells: decoded.cells.slice(0, lim) } : {}),
    ...(shard ? { epoch_shard: shard } : {}),
    ...(includeLive
      ? { live_room: { ...LIVE_ROOM_MAP.engine, status: liveSnap?.status ?? null, build: liveSnap?.build ?? null } }
      : {}),
    binary_url: `${origin}/engine.bin`,
    view_url: `${origin}/#engine`,
  };
}

async function readBinaryR2OrAsset(
  env: Env,
  request: Request,
  r2Key: string,
  assetPath: string
): Promise<Uint8Array | null> {
  try {
    const obj = await env.CORPUS_R2.get(r2Key);
    if (obj) return new Uint8Array(await obj.arrayBuffer());
  } catch (_) {}
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(assetPath, request.url)));
    if (res.ok) return new Uint8Array(await res.arrayBuffer());
  } catch (_) {}
  return null;
}

function decodePpl3AndPplgGraph(
  ppl3: Uint8Array,
  pplg: Uint8Array
): { modules: string[]; flags: Uint16Array; edges: Array<[number, number, number, number]>; importEdges: Array<[number, number]> } | null {
  if (ppl3.byteLength < 64 || pplg.byteLength < 32) return null;
  if (ppl3[0] !== 0x50 || ppl3[1] !== 0x50 || ppl3[2] !== 0x4c || ppl3[3] !== 0x33) return null;
  if (pplg[0] !== 0x50 || pplg[1] !== 0x50 || pplg[2] !== 0x4c || pplg[3] !== 0x47) return null;
  const dv3 = new DataView(ppl3.buffer, ppl3.byteOffset, ppl3.byteLength);
  const modCount = dv3.getUint32(8, true);
  const recOff = dv3.getUint32(44, true);
  const strOff = dv3.getUint32(48, true);
  const strLen = dv3.getUint32(52, true);
  if (modCount === 0 || recOff + modCount * 32 > ppl3.byteLength || strOff + strLen > ppl3.byteLength) return null;

  const dvg = new DataView(pplg.buffer, pplg.byteOffset, pplg.byteLength);
  const gVer = dvg.getUint32(4, true);
  const gNodes = dvg.getUint32(8, true);
  const gEdges = dvg.getUint32(12, true);
  const gNodesOff = dvg.getUint32(20, true);
  const gEdgesOff = dvg.getUint32(24, true);
  const gExtOff = dvg.getUint32(28, true);
  if (gNodes !== modCount || gNodesOff + gNodes * 16 > pplg.byteLength || gEdgesOff + gEdges * 8 > pplg.byteLength) return null;

  const dec = new TextDecoder('utf-8');
  const modules: string[] = new Array(modCount);
  const flags = new Uint16Array(modCount);
  for (let i = 0; i < modCount; i++) {
    const r = recOff + i * 32;
    const sOff = dv3.getUint32(r, true);
    const pLen = dv3.getUint16(r + 4, true);
    if (sOff + pLen > strLen) return null;
    const rawPath = dec.decode(ppl3.subarray(strOff + sOff, strOff + sOff + pLen));
    modules[i] = rawPath.endsWith('.lean') ? rawPath.slice(0, -5).replace(/\//g, '.') : rawPath;
    flags[i] = (dvg.getUint32(gNodesOff + i * 16 + 8, true) >>> 16) & 0xffff;
  }

  const hasEdgeExt = (gVer >= 2 || gExtOff !== 0) && gExtOff + gNodes * 16 + gEdges * 4 <= pplg.byteLength;
  const edgeExtBase = gExtOff + gNodes * 16;
  const edges: Array<[number, number, number, number]> = [];
  const importEdges: Array<[number, number]> = [];
  for (let k = 0; k < gEdges; k++) {
    const u = dvg.getUint32(gEdgesOff + k * 8, true);
    const v = dvg.getUint32(gEdgesOff + k * 8 + 4, true);
    if (u >= modCount || v >= modCount) continue;
    let cu = 0;
    let tu = 0;
    let ekind = 0;
    if (hasEdgeExt) {
      const eOff = edgeExtBase + k * 4;
      ekind = dvg.getUint8(eOff + 2);
      cu = dvg.getUint16(eOff, true);
      tu = dvg.getUint8(eOff + 3);
    }
    if (ekind < 5) importEdges.push([u, v]);
    if (u === v || ekind === 6) continue; // skip opt-in E2 candidate edges in semantic neighborhood
    edges.push([u, v, cu, tu]);
  }
  return { modules, flags, edges, importEdges };
}

export async function runWhatIfPuritySimulation(
  request: Request,
  env: Env,
  opts: {
    clear_modules?: string[];
    debt_mode?: 'all' | 'sorry' | 'axiom';
    rank_marginal?: boolean;
    limit?: number;
  } = {}
): Promise<Record<string, unknown>> {
  const wanted = (opts.clear_modules || []).filter((m) => typeof m === 'string' && m.trim().length > 0);
  if (wanted.length > WHATIF_MAX_CLEAR) {
    throw new Error(`too_many_whatif_modules:${wanted.length}; at most ${WHATIF_MAX_CLEAR} module names per request`);
  }
  const [ppl3, pplg] = await Promise.all([
    readBinaryR2OrAsset(env, request, 'head/physproof.bin', '/data/physproof.bin'),
    readBinaryR2OrAsset(env, request, 'head/graph.bin', '/data/graph.bin'),
  ]);
  const decoded = ppl3 && pplg ? decodePpl3AndPplgGraph(ppl3, pplg) : null;
  if (!decoded) {
    return { available: false, reason: 'graph_binary_unavailable' };
  }
  const { modules, flags, importEdges } = decoded;
  const v = modules.length;
  const debtMode = opts.debt_mode === 'sorry' || opts.debt_mode === 'axiom' ? opts.debt_mode : 'all';
  const mask = debtMode === 'sorry' ? 2 : debtMode === 'axiom' ? 4 : 6;

  // Build reverse CSR adjacency (inAdj[d] holds modules s that import d — exact mirror of ui.wasm whatif_load_pplg)
  const inAdj: number[][] = Array.from({ length: v }, () => []);
  for (const [s, d] of importEdges) {
    if (s < v && d < v) inAdj[d].push(s);
  }

  let projTotal = 0;
  let totalDebtRoots = 0;
  for (let i = 0; i < v; i++) {
    if ((flags[i] & 8) === 0) projTotal += 1;
    if ((flags[i] & mask) !== 0) totalDebtRoots += 1;
  }

  // One pass over the library answers every requested name: the exact name, then the name in another case,
  // then the first module that ends with ".name".
  const wantedLow = new Map<string, { anyCase: number; suffix: number }>();
  for (const raw of wanted) wantedLow.set(raw.trim().toLowerCase(), { anyCase: -1, suffix: -1 });
  const wantedExact = new Map<string, number>(wanted.map((raw) => [raw.trim(), -1]));
  if (wanted.length > 0) {
    for (let i = 0; i < v; i++) {
      if (wantedExact.has(modules[i])) wantedExact.set(modules[i], i);
      const low = modules[i].toLowerCase();
      for (const [name, hit] of wantedLow) {
        if (low === name) {
          if (hit.anyCase === -1) hit.anyCase = i;
        } else if (hit.suffix === -1 && low.endsWith(`.${name}`)) {
          hit.suffix = i;
        }
      }
    }
  }
  const resolveIdx = (raw: string): number => {
    const q = raw.trim();
    const exact = wantedExact.get(q) ?? -1;
    if (exact !== -1) return exact;
    const hit = wantedLow.get(q.toLowerCase());
    return hit ? (hit.anyCase !== -1 ? hit.anyCase : hit.suffix) : -1;
  };

  const cleared = new Uint8Array(v);
  const clearedModules: string[] = [];
  const unresolvedModules: string[] = [];
  for (const raw of wanted) {
    const idx = resolveIdx(raw);
    if (idx === -1) {
      unresolvedModules.push(raw.trim());
    } else if (!cleared[idx]) {
      cleared[idx] = 1;
      clearedModules.push(modules[idx]);
    }
  }

  const queue = new Int32Array(v);
  const bfsPure = (useCleared: boolean, taintOut: Uint8Array): number => {
    taintOut.fill(0);
    let head = 0;
    let tail = 0;
    for (let i = 0; i < v; i++) {
      if ((flags[i] & mask) !== 0 && (!useCleared || cleared[i] === 0)) {
        taintOut[i] = 1;
        queue[tail++] = i;
      }
    }
    while (head < tail) {
      const cur = queue[head++];
      const nbrs = inAdj[cur];
      for (let j = 0; j < nbrs.length; j++) {
        const nb = nbrs[j];
        if (taintOut[nb] === 0) {
          taintOut[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
    let pure = 0;
    for (let i = 0; i < v; i++) {
      if ((flags[i] & 8) === 0 && taintOut[i] === 0) pure += 1;
    }
    return pure;
  };

  const singleBlast = (root: number, seen: Uint8Array): number => {
    seen.fill(0);
    seen[root] = 1;
    queue[0] = root;
    let head = 0;
    let tail = 1;
    while (head < tail) {
      const cur = queue[head++];
      const nbrs = inAdj[cur];
      for (let j = 0; j < nbrs.length; j++) {
        const nb = nbrs[j];
        if (seen[nb] === 0) {
          seen[nb] = 1;
          queue[tail++] = nb;
        }
      }
    }
    let cnt = 0;
    for (let i = 0; i < tail; i++) {
      if ((flags[queue[i]] & 8) === 0) cnt += 1;
    }
    return cnt;
  };

  const baseTaint = new Uint8Array(v);
  const simTaint = new Uint8Array(v);
  const basePure = bfsPure(false, baseTaint);
  const simPure = bfsPure(true, simTaint);
  const unlockedModules: string[] = [];
  let remainingRoots = 0;
  for (let i = 0; i < v; i++) {
    if ((flags[i] & 8) === 0 && baseTaint[i] !== 0 && simTaint[i] === 0) {
      unlockedModules.push(modules[i]);
    }
    if ((flags[i] & mask) !== 0 && cleared[i] === 0) remainingRoots += 1;
  }

  const lim = Math.max(1, Math.min(100, Math.floor(opts.limit || 25)));
  let topMarginalRoots: Array<{ module: string; marginal_unlock: number; raw_blast: number; has_sorry: boolean; has_axiom: boolean }> | undefined;
  if (opts.rank_marginal) {
    const tmpTaint = new Uint8Array(v);
    const ranked: Array<{ id: number; module: string; marginal_unlock: number; raw_blast: number; has_sorry: boolean; has_axiom: boolean }> = [];
    for (let i = 0; i < v; i++) {
      if ((flags[i] & mask) !== 0 && cleared[i] === 0) {
        cleared[i] = 1;
        const nextPure = bfsPure(true, tmpTaint);
        cleared[i] = 0;
        const marginal = Math.max(0, nextPure - simPure);
        const blast = singleBlast(i, tmpTaint);
        ranked.push({
          id: i,
          module: modules[i],
          marginal_unlock: marginal,
          raw_blast: blast,
          has_sorry: (flags[i] & 2) !== 0,
          has_axiom: (flags[i] & 4) !== 0,
        });
      }
    }
    ranked.sort((a, b) => b.marginal_unlock - a.marginal_unlock || b.raw_blast - a.raw_blast || a.id - b.id);
    topMarginalRoots = ranked.slice(0, lim).map(({ id: _id, ...rest }) => rest);
  }

  const round2 = (x: number) => Math.round(x * 100) / 100;
  return {
    available: true,
    debt_mode: debtMode,
    debt_mask: mask,
    proj_total: projTotal,
    total_debt_roots: totalDebtRoots,
    remaining_roots: remainingRoots,
    base_pure: basePure,
    base_pct: projTotal > 0 ? round2((100 * basePure) / projTotal) : 0,
    sim_pure: simPure,
    sim_pct: projTotal > 0 ? round2((100 * simPure) / projTotal) : 0,
    unlocked_count: unlockedModules.length,
    cleared_modules: clearedModules,
    unresolved_modules: unresolvedModules,
    unlocked_modules: unlockedModules.slice(0, lim),
    ...(topMarginalRoots ? { top_marginal_roots: topMarginalRoots } : {}),
  };
}

export async function runGraphNeighborhoodQuery(
  request: Request,
  env: Env,
  opts: {
    module: string;
    direction?: 'upstream' | 'downstream' | 'both';
    depth?: number;
    path_to?: string;
    limit?: number;
  }
): Promise<Record<string, unknown>> {
  const origin = new URL(request.url).origin;
  const envRes = await readCachedEnvManifest(env, request);
  const doc = envRes.data || {};
  const sem = (doc.semanticEdges || {}) as { modules?: string[]; edges?: Array<[number, number, number, number]> };
  let mods = Array.isArray(sem.modules) ? sem.modules : [];
  let edges = Array.isArray(sem.edges) ? sem.edges : [];
  let graphSource = 'env-manifest-semantic-edges';
  if (mods.length === 0 || edges.length === 0) {
    const [ppl3, pplg] = await Promise.all([
      readBinaryR2OrAsset(env, request, 'head/physproof.bin', '/data/physproof.bin'),
      readBinaryR2OrAsset(env, request, 'head/graph.bin', '/data/graph.bin'),
    ]);
    if (ppl3 && pplg) {
      const decoded = decodePpl3AndPplgGraph(ppl3, pplg);
      if (decoded) {
        mods = decoded.modules;
        edges = decoded.edges;
        graphSource = 'pplg-v3-binary';
      }
    }
  }
  const moduleMetrics = (doc.moduleMetrics || {}) as Record<string, Record<string, unknown>>;

  const idxByName = new Map<string, number>();
  for (let i = 0; i < mods.length; i++) idxByName.set(mods[i], i);

  const resolveModuleIdx = (raw: string): number => {
    const q = raw.trim();
    if (!q) return -1;
    const exact = idxByName.get(q);
    if (exact !== undefined) return exact;
    const low = q.toLowerCase();
    for (let i = 0; i < mods.length; i++) {
      if (mods[i].toLowerCase() === low) return i;
    }
    for (let i = 0; i < mods.length; i++) {
      if (mods[i].toLowerCase().endsWith(`.${low}`) || mods[i].toLowerCase().includes(low)) return i;
    }
    return -1;
  };

  const startIdx = resolveModuleIdx(opts.module || '');
  if (startIdx === -1) {
    return {
      source: envRes.source,
      found: false,
      query: opts.module || '',
      total_graph_modules: mods.length,
      total_semantic_edges: edges.length,
    };
  }

  const outAdj = new Map<number, Array<{ to: number; const_uses: number; type_uses: number }>>();
  const inAdj = new Map<number, Array<{ to: number; const_uses: number; type_uses: number }>>();
  for (const e of edges) {
    if (!Array.isArray(e) || e.length < 4) continue;
    const [u, v, cu, tu] = e;
    let oList = outAdj.get(u);
    if (!oList) {
      oList = [];
      outAdj.set(u, oList);
    }
    oList.push({ to: v, const_uses: cu, type_uses: tu });
    let iList = inAdj.get(v);
    if (!iList) {
      iList = [];
      inAdj.set(v, iList);
    }
    iList.push({ to: u, const_uses: cu, type_uses: tu });
  }

  const depth = Math.max(1, Math.min(2, Math.floor(opts.depth || 1)));
  const lim = Math.max(1, Math.min(100, Math.floor(opts.limit || 50)));
  const dir = opts.direction || 'both';

  const bfsCones = (adj: Map<number, Array<{ to: number; const_uses: number; type_uses: number }>>) => {
    const visited = new Set<number>([startIdx]);
    let frontier = [startIdx];
    const items: Array<{ module: string; hop: number; via: string; const_uses: number; type_uses: number }> = [];
    for (let hop = 1; hop <= depth; hop++) {
      const nextFrontier: number[] = [];
      for (const cur of frontier) {
        const nbrs = adj.get(cur) || [];
        for (const nb of nbrs) {
          if (visited.has(nb.to)) continue;
          visited.add(nb.to);
          nextFrontier.push(nb.to);
          items.push({
            module: mods[nb.to],
            hop,
            via: mods[cur],
            const_uses: nb.const_uses,
            type_uses: nb.type_uses,
          });
        }
      }
      frontier = nextFrontier;
    }
    items.sort((a, b) => a.hop - b.hop || (b.const_uses + b.type_uses) - (a.const_uses + a.type_uses));
    return { total: items.length, items: items.slice(0, lim) };
  };

  let shortestPath: Record<string, unknown> | undefined;
  if (typeof opts.path_to === 'string' && opts.path_to.trim()) {
    const targetIdx = resolveModuleIdx(opts.path_to);
    if (targetIdx === -1) {
      shortestPath = { found: false, reason: 'target_module_not_found', target_query: opts.path_to.trim() };
    } else if (targetIdx === startIdx) {
      shortestPath = { found: true, hops: 0, direction: 'self', path: [mods[startIdx]] };
    } else {
      const findPath = (adj: Map<number, Array<{ to: number; const_uses: number; type_uses: number }>>) => {
        const prev = new Map<number, number>();
        const queue: number[] = [startIdx];
        prev.set(startIdx, -1);
        let head = 0;
        while (head < queue.length) {
          const cur = queue[head++];
          if (cur === targetIdx) {
            const pathIds: number[] = [];
            let p: number | undefined = targetIdx;
            while (p !== undefined && p !== -1) {
              pathIds.push(p);
              p = prev.get(p);
            }
            pathIds.reverse();
            return pathIds.map((idx) => mods[idx]);
          }
          for (const nb of adj.get(cur) || []) {
            if (!prev.has(nb.to)) {
              prev.set(nb.to, cur);
              queue.push(nb.to);
            }
          }
        }
        return null;
      };
      const upPath = findPath(outAdj);
      const downPath = upPath ? null : findPath(inAdj);
      if (upPath) {
        shortestPath = { found: true, hops: upPath.length - 1, direction: 'upstream_imports', path: upPath };
      } else if (downPath) {
        shortestPath = { found: true, hops: downPath.length - 1, direction: 'downstream_dependents', path: downPath };
      } else {
        shortestPath = { found: false, from: mods[startIdx], to: mods[targetIdx], reason: 'no_directed_path' };
      }
    }
  }

  const startMod = mods[startIdx];
  const mMetric = moduleMetrics[startMod] || null;
  const relPath = `${startMod.replace(/\./g, '/')}.lean`;
  return {
    source: envRes.source,
    graph_source: graphSource,
    found: true,
    head_sha: doc.head_sha ?? null,
    module: startMod,
    source_url: `${origin}/?src=${encodeURIComponent(relPath)}&repo=physproof`,
    total_graph_modules: mods.length,
    total_semantic_edges: edges.length,
    depth,
    metrics: mMetric
      ? {
          decl_count: mMetric.declCount ?? null,
          scope_grade: mMetric.scopeGrade ?? null,
          empirical_tier: mMetric.empiricalTier ?? null,
          bridge_tier: mMetric.bridgeTier ?? null,
          topology: mMetric.topology ?? null,
          ast_decl_sig_sha256: mMetric.astDeclSigSha256 ?? null,
        }
      : null,
    ...(dir === 'upstream' || dir === 'both' ? { upstream: bfsCones(outAdj) } : {}),
    ...(dir === 'downstream' || dir === 'both' ? { downstream: bfsCones(inAdj) } : {}),
    ...(shortestPath ? { shortest_path: shortestPath } : {}),
  };
}

export async function buildRoCrateDocument(
  request: Request,
  env: Env
): Promise<Record<string, unknown>> {
  const origin = new URL(request.url).origin;
  const [epRes, metaRes] = await Promise.all([
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/epistemic_manifest.json', '/data/epistemic_manifest.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/meta.json', '/data/meta.json'),
  ]);
  const ep = (epRes.data || {}) as {
    subject?: Array<{ name: string; digest?: { sha256?: string } }>;
    predicate?: { runDetails?: { metadata?: { finishedOn?: string } } };
  };
  const meta = (metaRes.data || {}) as { head_sha?: string; generated_at_utc?: string };
  const subjects = Array.isArray(ep.subject) ? ep.subject : [];
  const published =
    String(ep.predicate?.runDetails?.metadata?.finishedOn || meta.generated_at_utc || new Date().toISOString()).slice(0, 10);

  return {
    '@context': 'https://w3id.org/ro/crate/1.2/context',
    '@graph': [
      {
        '@id': 'ro-crate-metadata.json',
        '@type': 'CreativeWork',
        about: { '@id': `${origin}/` },
        conformsTo: { '@id': 'https://w3id.org/ro/crate/1.2' },
      },
      {
        '@id': `${origin}/`,
        '@type': 'Dataset',
        name: 'PhysProof Prover-Independent Epistemic Manifest & Formal Physics Observatory',
        description:
          'Mechanically generated RO-Crate 1.2 export of PhysProof 4-repo TRUST contracts, Lean 4 / nanoda_lib / con-ron / con-leche closure quorum, Plane-1 Noetheron aggregate co-anchor runs (per-closure predicate.epistemic.co_anchors currently [] pending attachment), and Autophysis epistemology manifest.',
        license: 'https://creativecommons.org/publicdomain/zero/1.0/',
        datePublished: published,
        version: String(meta.head_sha || '').slice(0, 12) || '0.19.182',
        creator: { '@id': 'https://orcid.org/0009-0007-6862-8864' },
        sameAs: [
          'https://zenodo.org/communities/physproof/',
          'https://doi.org/10.5281/zenodo.25855823',
          'https://doi.org/10.5281/zenodo.25855609',
          'https://doi.org/10.5281/zenodo.25855667',
          'https://doi.org/10.5281/zenodo.25628749',
          'https://doi.org/10.5281/zenodo.25858984',
          'https://doi.org/10.5281/zenodo.25883744',
          'https://doi.org/10.5281/zenodo.25858954',
        ],
        hasPart: [
          { '@id': `${origin}/epistemic-manifest.json` },
          { '@id': `${origin}/rlvr-dossiers.jsonl` },
          { '@id': `${origin}/proofs.json` },
          { '@id': `${origin}/citation-lock.json` },
          ...subjects.map((s) => ({ '@id': `urn:sha256:${s.digest?.sha256 || s.name}` })),
        ],
      },
      {
        '@id': 'https://orcid.org/0009-0007-6862-8864',
        '@type': 'Person',
        name: 'Mischa',
        identifier: 'https://orcid.org/0009-0007-6862-8864',
        url: 'https://github.com/mischa-thisness',
      },
      ...subjects.map((s) => ({
        '@id': `urn:sha256:${s.digest?.sha256 || s.name}`,
        '@type': 'File',
        name: s.name,
        sha256: s.digest?.sha256 || null,
      })),
    ],
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function normalizeIsoTimestamp(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms =
      value >= 1_000_000_000 && value < 10_000_000_000
        ? value * 1000
        : value >= 1_000_000_000_000 && value < 10_000_000_000_000
          ? value
          : NaN;
    if (Number.isFinite(ms)) {
      const d = new Date(ms);
      if (Number.isFinite(d.getTime())) return d.toISOString();
    }
    return null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const ms = Date.parse(trimmed);
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return null;
}

function latestIsoTimestamp(values: ReadonlyArray<string | null | undefined>): string | null {
  let bestMs = -Infinity;
  for (const v of values) {
    if (!v) continue;
    const ms = Date.parse(v);
    if (Number.isFinite(ms) && ms > bestMs) bestMs = ms;
  }
  return Number.isFinite(bestMs) ? new Date(bestMs).toISOString() : null;
}

function areaNameToSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function headR2ObjectMeta(
  env: Env,
  r2Key: string
): Promise<{ size: number; uploaded: string | null; crc32: string | null; sha256: string | null } | null> {
  try {
    const r2 = env?.CORPUS_R2 as unknown as { head?: (k: string) => Promise<R2Object | null> } | undefined;
    if (!r2 || typeof r2.head !== 'function') return null;
    const obj = await r2.head(r2Key);
    if (!obj) return null;
    const cm = asRecord(obj.customMetadata);
    return {
      size: typeof obj.size === 'number' && Number.isFinite(obj.size) ? obj.size : 0,
      uploaded: normalizeIsoTimestamp(obj.uploaded instanceof Date ? obj.uploaded.toISOString() : obj.uploaded),
      crc32: typeof cm?.crc32 === 'string' ? cm.crc32 : null,
      sha256: typeof cm?.sha256 === 'string' ? cm.sha256 : null,
    };
  } catch (_) {
    return null;
  }
}

async function computeDatasetsEtag(body: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(body));
  const hex = Array.from(new Uint8Array(digest).subarray(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  return `"ppl-ds-${hex}"`;
}

function matchesIfNoneMatch(request: Request, etag: string): boolean {
  const inm = request.headers.get('If-None-Match');
  if (!inm) return false;
  const norm = (s: string) => s.trim().replace(/^W\//, '');
  const target = norm(etag);
  return inm.trim() === '*' || inm.split(',').some((t) => norm(t) === target);
}

export async function buildDatasetsCatalog(
  request: Request,
  env: Env
): Promise<Record<string, unknown>> {
  const origin = new URL(request.url).origin;
  const cc0License = 'https://creativecommons.org/publicdomain/zero/1.0/';
  const mitLicense = 'https://opensource.org/licenses/MIT';
  const apacheLicense = 'https://www.apache.org/licenses/LICENSE-2.0';
  const creator = {
    '@type': 'Person',
    '@id': 'https://orcid.org/0009-0007-6862-8864',
    identifier: 'https://orcid.org/0009-0007-6862-8864',
    name: 'Mischa',
    url: 'https://github.com/mischa-thisness',
    sameAs: ['https://orcid.org/0009-0007-6862-8864', 'https://github.com/mischa-thisness'],
  };
  const publisher = {
    '@type': 'Organization',
    name: 'PhysProof',
    url: `${origin}/`,
  };
  const makeDownload = (
    name: string,
    pathOrUrl: string,
    encodingFormat: string,
    extra: Record<string, unknown> = {}
  ): Record<string, unknown> => ({
    '@type': 'DataDownload',
    name,
    contentUrl: pathOrUrl.startsWith('http') ? pathOrUrl : `${origin}${pathOrUrl}`,
    encodingFormat,
    ...extra,
  });

  const [
    metaRes,
    proofsRes,
    epRes,
    citRes,
    gfRes,
    tagsRes,
    chronRes,
    histRes,
    benchRes,
    omnibusRes,
    sweepRes,
    magicRes,
    socRes,
    osRes,
    metalRes,
    forgeRes,
    phase2Res,
    rlvrHead,
    envHead,
  ] = await Promise.all([
    readJsonR2OrAsset<unknown>(env, request, 'head/meta.json', '/data/meta.json'),
    readJsonR2OrAsset<unknown>(env, request, 'proofs/manifest.json', '/data/proofs.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/epistemic_manifest.json', '/data/epistemic_manifest.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/citation-lock.json', '/data/citation-lock.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/grad-frontier.json', '/data/grad-frontier.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/tags.json', '/data/tags.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/history.json', '/data/history.json'),
    readJsonR2OrAsset<unknown>(env, request, null, '/data/bench-v1.json'),
    readJsonR2OrAsset<unknown>(env, request, null, '/data/lab-omnibus.json'),
    readJsonR2OrAsset<unknown>(env, request, null, '/data/lab-sweep.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/lab-magic.json', '/data/lab-magic.json'),
    readJsonR2OrAsset<unknown>(env, request, 'soc/manifest.json', '/data/soc.json'),
    readJsonR2OrAsset<unknown>(env, request, 'riscv/lean-os.json', '/data/lean-os.json'),
    readJsonR2OrAsset<unknown>(env, request, 'head/metal-status.json', '/data/metal-status.json'),
    readJsonR2OrAsset<unknown>(env, request, null, '/data/forge-status.json'),
    readJsonR2OrAsset<unknown>(env, request, 'control/phase2-controllers.json', '/data/phase2-controllers.json'),
    headR2ObjectMeta(env, 'head/rlvr-dossiers.jsonl'),
    headR2ObjectMeta(env, 'head/env-manifest.json'),
  ]);

  const meta = asRecord(metaRes.data);
  const metaStats = asRecord(meta?.stats);
  const metaTrustSurface = asRecord(asRecord(meta?.trust_surface)?.physproof);
  const headSha = typeof meta?.head_sha === 'string' && meta.head_sha.trim() ? meta.head_sha.trim() : null;
  const toolchain = typeof meta?.toolchain === 'string' && meta.toolchain.trim() ? meta.toolchain.trim() : null;
  const metaUpdated = normalizeIsoTimestamp(meta?.generated_at_utc) ?? normalizeIsoTimestamp(meta?.head_ts);

  // Live dossier areas from meta.areas (falling back to DOSSIER_AREAS only if meta.areas is absent)
  const metaAreasRaw = Array.isArray(meta?.areas) ? meta!.areas : [];
  const areaMetaBySlug = new Map<string, { name: string; count: number | null }>();
  for (const rawArea of metaAreasRaw) {
    const rec = asRecord(rawArea);
    if (!rec || typeof rec.name !== 'string' || !rec.name.trim()) continue;
    const slug = areaNameToSlug(rec.name);
    if (!slug) continue;
    areaMetaBySlug.set(slug, {
      name: rec.name.trim(),
      count: typeof rec.count === 'number' && Number.isFinite(rec.count) ? rec.count : null,
    });
  }
  const activeAreas: string[] =
    areaMetaBySlug.size > 0 ? Array.from(areaMetaBySlug.keys()).sort() : [...DOSSIER_AREAS];

  // Live proof closures breakdown (matches scripts/sync_copy_counts.py predicate)
  const proofsDoc = asRecord(proofsRes.data);
  const proofList = Array.isArray(proofsDoc?.proofs) ? proofsDoc!.proofs : null;
  const proofCount = proofList ? proofList.length : null;
  const proofsPhysproof = proofList
    ? proofList.filter((p) => String(asRecord(p)?.module || '').startsWith('PhysProof.')).length
    : null;
  const proofsSystem = proofCount !== null && proofsPhysproof !== null ? proofCount - proofsPhysproof : null;
  const proofsZeroAxioms = proofList ? proofList.filter((p) => Boolean(asRecord(p)?.zero_axioms)).length : null;
  const proofsGzBytes = proofList
    ? proofList.reduce((acc, p) => {
        const n = asRecord(p)?.gz_bytes;
        return acc + (typeof n === 'number' && Number.isFinite(n) ? n : 0);
      }, 0)
    : null;
  const proofsRawBytes = proofList
    ? proofList.reduce((acc, p) => {
        const n = asRecord(p)?.raw_bytes;
        return acc + (typeof n === 'number' && Number.isFinite(n) ? n : 0);
      }, 0)
    : null;

  // Live epistemic manifest summary
  const epDoc = asRecord(epRes.data);
  const epPred = asRecord(epDoc?.predicate);
  const epInner = asRecord(epPred?.epistemic);
  const epUpdated = normalizeIsoTimestamp(asRecord(asRecord(epPred?.runDetails)?.metadata)?.finishedOn);
  const epSubjects = Array.isArray(epDoc?.subject) ? epDoc!.subject.length : null;
  const epQuorum = asRecord(epInner?.arena_quorum);
  const epTrustContracts = asRecord(epInner?.trust_contracts_summary);

  // Live graduation frontier summary
  const gfDoc = asRecord(gfRes.data);
  const gfSummary = asRecord(gfDoc?.summary);
  const gfSha = typeof gfDoc?.head_sha === 'string' && gfDoc.head_sha.trim() ? gfDoc.head_sha.trim() : headSha;

  // Live citation-lock ledger summary
  const citDoc = asRecord(citRes.data);
  const citEntries = asRecord(citDoc?.entries);
  const citValues = citEntries ? Object.values(citEntries) : null;
  const citationCount = citValues ? citValues.length : null;
  const citationUpdated = normalizeIsoTimestamp(citDoc?.generated_at_utc);
  const citationSummary = citValues
    ? {
        total: citValues.length,
        verified: citValues.filter((v) => asRecord(v)?.status === 'verified').length,
        manual_primary_source: citValues.filter((v) => asRecord(v)?.status === 'manual_primary_source').length,
        banned_synthetic: citValues.filter((v) => asRecord(v)?.status === 'banned_synthetic').length,
      }
    : null;

  // Live tags / scope ledger summary
  const tagsDoc = asRecord(tagsRes.data);
  const tagsList = Array.isArray(tagsDoc?.tags) ? tagsDoc!.tags : null;
  const tagsCount =
    typeof tagsDoc?.count === 'number' && Number.isFinite(tagsDoc.count)
      ? tagsDoc.count
      : tagsList
        ? tagsList.length
        : null;
  const tagsScopesCount = Array.isArray(tagsDoc?.scopes) ? tagsDoc!.scopes.length : null;
  const tagsBibObj = asRecord(tagsDoc?.bib);
  const tagsBibCount = tagsBibObj ? Object.keys(tagsBibObj).length : null;
  const tagsPermSorryCount = Array.isArray(tagsDoc?.permanent_sorry_modules)
    ? tagsDoc!.permanent_sorry_modules.length
    : null;
  const tagsSha = typeof tagsDoc?.head_sha === 'string' && tagsDoc.head_sha.trim() ? tagsDoc.head_sha.trim() : headSha;

  // Live chronicle & longitudinal history summary
  const chronDoc = asRecord(chronRes.data);
  const histDoc = asRecord(histRes.data);
  const milestonesCount = Array.isArray(chronDoc?.milestones) ? chronDoc!.milestones.length : null;
  const openExpeditionsCount = Array.isArray(chronDoc?.open_expeditions) ? chronDoc!.open_expeditions.length : null;
  const historyPointsCount = Array.isArray(histDoc?.points) ? histDoc!.points.length : null;
  const chronicleUpdated = latestIsoTimestamp([
    normalizeIsoTimestamp(chronDoc?.generated_at_utc),
    normalizeIsoTimestamp(histDoc?.generated_at_utc),
  ]);

  // Live PhysProof-Bench v1 Anti-Goodhart Arena summary
  const benchDoc = asRecord(benchRes.data);
  const benchUpdated = normalizeIsoTimestamp(benchDoc?.generated_at_utc);
  const benchWaveId = typeof benchDoc?.wave_id === 'string' && benchDoc.wave_id.trim() ? benchDoc.wave_id.trim() : null;
  const benchTargets = Array.isArray(benchDoc?.duel_matrix) ? benchDoc!.duel_matrix.length : null;
  const benchModels = Array.isArray(benchDoc?.leaderboard) ? benchDoc!.leaderboard.length : null;
  const benchSummary = benchDoc
    ? {
        wave_id: benchWaveId,
        run_mode: typeof benchDoc.run_mode === 'string' ? benchDoc.run_mode : null,
        trust_tier: typeof benchDoc.trust_tier === 'string' ? benchDoc.trust_tier : null,
        kernel_authority: typeof benchDoc.kernel_authority === 'number' ? benchDoc.kernel_authority : null,
        targets_count: benchTargets,
        leaderboard_count: benchModels,
        required_blind_audit_modes: Array.isArray(benchDoc.required_blind_audit_modes)
          ? benchDoc.required_blind_audit_modes.length
          : null,
      }
    : null;

  // Live empirical labs summary (omnibus + sweep + magic + all 10 lab shards)
  const omnibusDoc = asRecord(omnibusRes.data);
  const omnibusCounts = asRecord(omnibusDoc?.counts);
  const sweepDoc = asRecord(sweepRes.data);
  const magicDoc = asRecord(magicRes.data);
  const magicCertCount = Array.isArray(magicDoc?.certificates) ? magicDoc!.certificates.length : null;
  const labsUpdated = latestIsoTimestamp([
    normalizeIsoTimestamp(omnibusDoc?.generated_utc),
    normalizeIsoTimestamp(sweepDoc?.updated_at_utc),
    normalizeIsoTimestamp(magicDoc?.generated_at_utc),
  ]);
  const labsSummary =
    omnibusCounts || sweepDoc || magicDoc
      ? {
          omnibus_predictions:
            typeof omnibusCounts?.predictions === 'number'
              ? omnibusCounts.predictions
              : Array.isArray(omnibusDoc?.predictions)
                ? omnibusDoc!.predictions.length
                : null,
          omnibus_refutations:
            typeof omnibusCounts?.refutations === 'number'
              ? omnibusCounts.refutations
              : Array.isArray(omnibusDoc?.refutations)
                ? omnibusDoc!.refutations.length
                : null,
          omnibus_bands:
            typeof omnibusCounts?.bands === 'number'
              ? omnibusCounts.bands
              : Array.isArray(omnibusDoc?.bands)
                ? omnibusDoc!.bands.length
                : null,
          sweep_run_id: typeof sweepDoc?.run_id === 'string' ? sweepDoc.run_id : null,
          sweep_status: typeof sweepDoc?.status === 'string' ? sweepDoc.status : null,
          magic_certificates: magicCertCount,
        }
      : null;

  // Live System / Silicon / OS / Bare-Metal / Control / Forge summary
  const socDoc = asRecord(socRes.data);
  const osDoc = asRecord(osRes.data);
  const metalDoc = asRecord(metalRes.data);
  const forgeDoc = asRecord(forgeRes.data);
  const phase2Doc = asRecord(phase2Res.data);
  const phase2SystemsObj = asRecord(phase2Doc?.systems);
  const phase2SystemsCount = phase2SystemsObj
    ? Object.keys(phase2SystemsObj).length
    : Array.isArray(phase2Doc?.systems)
      ? phase2Doc!.systems.length
      : null;
  const systemUpdated = latestIsoTimestamp([
    normalizeIsoTimestamp(socDoc?.generated_at_utc),
    normalizeIsoTimestamp(metalDoc?.generated_utc),
    normalizeIsoTimestamp(forgeDoc?.generated_at_utc),
    normalizeIsoTimestamp(phase2Doc?.generated_utc),
  ]);
  const systemSummary =
    socDoc || osDoc || metalDoc || forgeDoc || phase2Doc
      ? {
          soc_head_sha: typeof socDoc?.head_sha === 'string' ? socDoc.head_sha : null,
          soc_version: typeof socDoc?.version === 'string' ? socDoc.version : null,
          os_stage: typeof osDoc?.stage === 'number' ? osDoc.stage : null,
          os_sorrys: typeof osDoc?.sorrys === 'number' ? osDoc.sorrys : null,
          metal_commit_sha: typeof metalDoc?.commit_sha === 'string' ? metalDoc.commit_sha : null,
          metal_crate_count: typeof metalDoc?.crate_count === 'number' ? metalDoc.crate_count : null,
          metal_external_deps: typeof metalDoc?.external_deps === 'number' ? metalDoc.external_deps : null,
          forge_head_sha: typeof forgeDoc?.head_sha === 'string' ? forgeDoc.head_sha : null,
          forge_kernel_authority:
            typeof forgeDoc?.kernel_authority === 'number' ? forgeDoc.kernel_authority : null,
          phase2_systems: phase2SystemsCount,
        }
      : null;

  const dateModified = latestIsoTimestamp([
    metaUpdated,
    epUpdated,
    citationUpdated,
    chronicleUpdated,
    benchUpdated,
    labsUpdated,
    systemUpdated,
    rlvrHead?.uploaded ?? null,
    envHead?.uploaded ?? null,
  ]);
  const generatedAt = dateModified ?? new Date().toISOString();

  const labDistributions = [
    makeDownload('Empirical Validation Omnibus (lab-omnibus.json)', '/lab-omnibus.json', 'application/json'),
    makeDownload('GPU Sweep Results (lab-sweep.json)', '/lab-sweep.json', 'application/json'),
    makeDownload('Quantum Contextuality & Pure-Peano CIC_0 Farkas Lab (lab-magic.json)', '/lab-magic.json', 'application/json'),
    makeDownload('Constructive Yang-Mills, FMS Higgs & 3D Singer-Gribov Lab (lab-ym.json)', '/lab-ym.json', 'application/json'),
    makeDownload('Information to Einstein Equation Chain Map (lab-chain.json)', '/lab-chain.json', 'application/json'),
    makeDownload('Colab-GPU Empirical Grounding Campaigns & Bridges (lab-campaigns.json)', '/lab-campaigns.json', 'application/json'),
    makeDownload('Experimental Verification Multi-Lab v2 Index (lab-v2.json)', '/lab-v2.json', 'application/json'),
    makeDownload('Track 3 v1 E4 Bell Test Lab — Hensen 2015 (lab.json)', '/lab.json', 'application/json'),
    makeDownload('The Pi Lab — Equidistribution & Normality Barrier (lab-pi.json)', '/lab-pi.json', 'application/json'),
    makeDownload('Zeta, Quantum Chaos & Multipartite Entanglement Lab (lab-zeta.json)', '/lab-zeta.json', 'application/json'),
    makeDownload('Formally Modelled Silicon & Zero-Axiom Archaeology Lab (lab-silicon.json)', '/lab-silicon.json', 'application/json'),
    makeDownload('Empirical Grounding Quest Split-Kernel Expedition (lab-quest.json)', '/lab-quest.json', 'application/json'),
  ];

  const datasets: Array<Record<string, unknown>> = [
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#rlvr-dossiers`,
      identifier: 'physproof:rlvr-dossiers',
      name: 'PhysProof RLVR Formal-Physics Dossier Corpus (JSONL)',
      description:
        'Machine-readable NDJSON corpus pairing Lean 4 mathematical-physics modules with headline declarations, informal claims, tactic idioms, scope grades, empirical tiers, and anti-Goodhart lessons for RLVR training and evaluation. The licence is set per row in license_signal: CC0-1.0, or Apache-2.0 (attribution required) for modules with third-party code.',
      url: `${origin}/rlvr-dossiers.jsonl`,
      encodingFormat: 'application/x-ndjson',
      license: [cc0License, apacheLicense],
      isAccessibleForFree: true,
      creator,
      ...(headSha ? { version: headSha.slice(0, 12) } : {}),
      ...(rlvrHead?.uploaded || metaUpdated ? { dateModified: rlvrHead?.uploaded || metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('RLVR Formal-Physics Dossier Corpus (JSONL)', '/rlvr-dossiers.jsonl', 'application/x-ndjson', {
          ...(rlvrHead?.size ? { contentSize: String(rlvrHead.size) } : {}),
          ...(rlvrHead?.crc32 ? { crc32: rlvrHead.crc32 } : {}),
        }),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#area-dossiers`,
      identifier: 'physproof:area-dossiers',
      name: `PhysProof Per-Area Lean 4 Module Dossiers (${activeAreas.length} shards)`,
      description:
        'Per-area Layer-2/3 structured JSON dossiers covering every PhysProof Lean 4 module, including theorem statements, formalization grades, empirical/bridge tiers, and epistemic audit metadata.',
      url: `${origin}/dossier-physics.json`,
      urlTemplate: `${origin}/dossier-{area}.json`,
      areas: activeAreas,
      count: activeAreas.length,
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(headSha ? { version: headSha.slice(0, 12) } : {}),
      ...(metaUpdated ? { dateModified: metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: activeAreas.map((slug) => {
        const info = areaMetaBySlug.get(slug);
        const label = info ? `${info.name} (${info.count ?? '?'} modules)` : slug;
        return makeDownload(`Dossier Shard — ${label}`, `/dossier-${slug}.json`, 'application/json', {
          area: slug,
          ...(info && info.count !== null ? { moduleCount: info.count } : {}),
        });
      }),
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#kernel-proof-closures`,
      identifier: 'physproof:kernel-proof-closures',
      name:
        proofCount !== null
          ? `Independent Kernel Proof Closures (${proofCount} lean4export v3.1.0 NDJSON.GZ)`
          : 'Independent Kernel Proof Closures (lean4export v3.1.0 NDJSON.GZ)',
      description:
        'Standalone lean4export v3.1.0 proof closures independently re-checked outside Lean by nanoda_lib (Rust/Wasm) and con-ron, covering PhysProof mathematical physics and PhysProof System OS/ISA/SoC/pure-CIC_0 theorems.',
      url: `${origin}/proofs.json`,
      urlTemplate: `${origin}/proof-{key}.ndjson.gz`,
      count: proofCount,
      ...(proofCount !== null
        ? {
            summary: {
              total: proofCount,
              physproof: proofsPhysproof,
              system: proofsSystem,
              zero_axioms: proofsZeroAxioms,
              total_gz_bytes: proofsGzBytes,
              total_raw_bytes: proofsRawBytes,
            },
          }
        : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(epUpdated ? { dateModified: epUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Kernel Proof Closures Manifest (proofs.json)', '/proofs.json', 'application/json'),
        makeDownload('Per-Proof 3-Checker SHA-256 Attestations (proof-checks.json)', '/proof-checks.json', 'application/json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#epistemic-manifest`,
      identifier: 'physproof:epistemic-manifest',
      name: 'Prover-Independent Epistemic Manifest (in-toto v1.2 / SLSA v1.2) & RO-Crate 1.2',
      description:
        'Content-addressed in-toto v1.2 / SLSA v1.2 attestation and RO-Crate 1.2 provenance package recording the multi-checker kernel quorum, non-Lean co-anchors, security advisories, defeaters, and 4-repo TRUST-SCHEMA-v1 contracts.',
      url: `${origin}/epistemic-manifest.json`,
      roCrateUrl: `${origin}/ro-crate-metadata.json`,
      ...(epDoc
        ? {
            summary: {
              subject_count: epSubjects,
              quorum_checkers: epQuorum ? Object.keys(epQuorum) : [],
              trust_contract_repos: epTrustContracts ? Object.keys(epTrustContracts) : [],
            },
          }
        : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(epUpdated ? { dateModified: epUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('in-toto v1.2 / SLSA v1.2 Epistemic Manifest', '/epistemic-manifest.json', 'application/json'),
        makeDownload('RO-Crate 1.2 Scientific Provenance Metadata', '/ro-crate-metadata.json', 'application/ld+json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#env-and-graph`,
      identifier: 'physproof:env-and-graph',
      name: 'Lean 4 Compiler Environment, AST Hashes & Weighted Semantic Dependency Graph',
      description:
        'Compiler-extracted Lean 4 environment manifest containing declaration signatures, AST hashes, module metrics, and weighted semanticEdges, paired with the compact PPLG v3 binary graph and surgical BFS/shortest-path query endpoint.',
      url: `${origin}/env-manifest.json`,
      traversalUrl: `${origin}/.well-known/graph`,
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(headSha ? { version: headSha.slice(0, 12) } : {}),
      ...(envHead?.uploaded || metaUpdated ? { dateModified: envHead?.uploaded || metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Lean 4 Environment Manifest (env-manifest.json)', '/env-manifest.json', 'application/json', {
          ...(envHead?.size ? { contentSize: String(envHead.size) } : {}),
          ...(envHead?.crc32 ? { crc32: envHead.crc32 } : {}),
        }),
        makeDownload('Compact Semantic Dependency Graph (graph.bin / PPLG v3)', '/graph.bin', 'application/x-protobuf'),
        makeDownload('Surgical Semantic Graph Traversal API (/.well-known/graph)', '/.well-known/graph', 'application/json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#grad-frontier`,
      identifier: 'physproof:grad-frontier',
      name: 'Zero-External Graduation Frontier',
      description:
        'Module-by-module external dependency audit quantifying zero-Mathlib, zero-external, near-zero, and deep-dependency cones across the PhysProof Lean 4 corpus.',
      url: `${origin}/grad-frontier.json`,
      summary: gfSummary,
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(gfSha ? { version: gfSha.slice(0, 12) } : {}),
      ...(metaUpdated ? { dateModified: metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Zero-External Graduation Frontier (grad-frontier.json)', '/grad-frontier.json', 'application/json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#citation-lock`,
      identifier: 'physproof:citation-lock',
      name:
        citationCount !== null
          ? `Locked Scientific Citation Provenance Ledger (${citationCount} entries)`
          : 'Locked Scientific Citation Provenance Ledger',
      description:
        'Canonical BibTeX-to-DOI/arXiv/PDG/CODATA provenance lockfile verifying literature references across the formal corpus, including explicit manual primary-source markers and banned synthetic controls.',
      url: `${origin}/citation-lock.json`,
      count: citationCount,
      ...(citationSummary ? { summary: citationSummary } : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(citationUpdated ? { dateModified: citationUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Locked Scientific Citation Ledger (citation-lock.json)', '/citation-lock.json', 'application/json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#empirical-labs`,
      identifier: 'physproof:empirical-labs',
      name: `Empirical Validation Omnibus, GPU Sweep & Interactive Physics Labs (${labDistributions.length} manifests)`,
      description:
        'Experimental verification manifests spanning the DirectPriorFree empirical omnibus, GPU sweep results, Bell test E4 raw data, Pi/Zeta/Silicon/Quest labs, and pure-Peano CIC_0 quantum contextuality Farkas certificates.',
      url: `${origin}/lab-omnibus.json`,
      liveSweepUrl: `${origin}/lab-sweep.json`,
      count: labDistributions.length,
      ...(labsSummary ? { summary: labsSummary } : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(labsUpdated ? { dateModified: labsUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: labDistributions,
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#system-silicon-os-forge`,
      identifier: 'physproof:system-silicon-os-forge',
      name: 'Formally Modelled Silicon RTL, RISC-V OS, Bare-Metal Enclaves, Control & Layer 6.5 Forge Manifests',
      description:
        'Zero-Mathlib Lean 4 RISC-V ISA, Stage-3 microkernel, verified Verilog RTL & pure-CIC_0 CMOS0 silicon, bare-metal Rust enclave crates, Q4.11 CROWN-BaB & Phase-2 RV64IM controllers, Noetheron fixtures, PPLE v1 engine, and Layer 6.5 Forge guard manifests.',
      url: `${origin}/soc.json`,
      osUrl: `${origin}/lean-os.json`,
      metalUrl: `${origin}/metal-status.json`,
      forgeUrl: `${origin}/forge-status.json`,
      controlCertUrl: `${origin}/control-cert.json`,
      phase2ControlUrl: `${origin}/phase2-controllers.json`,
      noetheronFixturesUrl: `${origin}/noetheron-fixtures.json`,
      engineJsonUrl: `${origin}/engine.json`,
      ...(systemSummary ? { summary: systemSummary } : {}),
      encodingFormat: 'application/json',
      license: mitLicense,
      isAccessibleForFree: true,
      creator,
      ...(systemUpdated ? { dateModified: systemUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Formally Modelled Silicon RTL & CMOS0 Manifest (soc.json)', '/soc.json', 'application/json'),
        makeDownload('Formally Modelled RISC-V OS & QEMU Manifest (lean-os.json)', '/lean-os.json', 'application/json'),
        makeDownload('Bare-Metal Enclave Workbench Status (metal-status.json)', '/metal-status.json', 'application/json'),
        makeDownload('Layer 6.5 Forge Guard & Campaign Status (forge-status.json)', '/forge-status.json', 'application/json'),
        makeDownload('Track 5B Q4.11 Neural ZOH Duffing Control Certificate (control-cert.json)', '/control-cert.json', 'application/json'),
        makeDownload('Phase-2 5-System RV64IM Controller Bundle (phase2-controllers.json)', '/phase2-controllers.json', 'application/json'),
        makeDownload('Split-K Empirical Verification Benchmarks (splitk-empirical.json)', '/splitk-empirical.json', 'application/json'),
        makeDownload('Noetheron Plane-1 Binary Verification Fixtures (noetheron-fixtures.json)', '/noetheron-fixtures.json', 'application/json'),
        makeDownload('Decoded PPLE v1 Synthesis Engine Index (engine.json)', '/engine.json', 'application/json'),
        makeDownload('Attested Binary PPLE v1 Engine Index (engine.bin)', '/engine.bin', 'application/octet-stream'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#llms-full`,
      identifier: 'physproof:llms-full',
      name: 'Complete Single-GET LLM Corpus Dossier (llms-full.txt)',
      description:
        'Live edge-rendered plain-text corpus briefing plus concise index, universal bootstrap prompt, and explicit AI-training opt-in policy for single-fetch LLM ingestion.',
      url: `${origin}/llms-full.txt`,
      encodingFormat: 'text/plain',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(dateModified ? { dateModified } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Complete Single-GET Corpus Dossier (llms-full.txt)', '/llms-full.txt', 'text/plain'),
        makeDownload('Concise Observatory Index (llms.txt)', '/llms.txt', 'text/plain'),
        makeDownload('Universal Agent Bootstrap Prompt (agent-prompt.txt)', '/agent-prompt.txt', 'text/plain'),
        makeDownload('Explicit AI Training Welcome Policy (ai.txt)', '/ai.txt', 'text/plain'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#physproof-bench`,
      identifier: 'physproof:physproof-bench',
      name: 'PhysProof-Bench Anti-Goodhart 3-Axis Evaluation Arena (bench-v1.json)',
      description:
        'Class-C empirical benchmark manifest (kernel_authority == 0) tracking model performance across Kernel Purity, Blind 3-Mode /lean-audit survival, Dual-Kernel nanoda_lib + noetheron.wasm checks, X_evolve vs. X_heldout splits, and planted fake-green traps.',
      url: `${origin}/bench-v1.json`,
      ...(benchSummary ? { summary: benchSummary } : {}),
      encodingFormat: 'application/json',
      license: mitLicense,
      isAccessibleForFree: true,
      creator,
      ...(benchWaveId ? { version: benchWaveId } : {}),
      ...(benchUpdated ? { dateModified: benchUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('PhysProof-Bench v1 Evaluation Arena (bench-v1.json)', '/bench-v1.json', 'application/json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#tags-and-scope-ledger`,
      identifier: 'physproof:tags-and-scope-ledger',
      name:
        tagsCount !== null
          ? `Permanent PP-XXXX Citation Tags, HeadlineScopeLedger & Bibliography (${tagsCount} tags)`
          : 'Permanent PP-XXXX Citation Tags, HeadlineScopeLedger & Bibliography',
      description:
        'Stable PP-XXXX formalization citation registry paired with HeadlineScopeLedger epistemic grades, PermanentSorryRegistry research-frontier guardrails, and references.bib metadata.',
      url: `${origin}/tags.json`,
      count: tagsCount,
      ...(tagsDoc
        ? {
            summary: {
              tags: tagsCount,
              headline_scopes: tagsScopesCount,
              bib_entries: tagsBibCount,
              permanent_sorry_modules: tagsPermSorryCount,
            },
          }
        : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(tagsSha ? { version: tagsSha.slice(0, 12) } : {}),
      ...(metaUpdated ? { dateModified: metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('PP-XXXX Tags, Scope Ledger & Bibliography (tags.json)', '/tags.json', 'application/json'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#chronicle-and-history`,
      identifier: 'physproof:chronicle-and-history',
      name:
        milestonesCount !== null
          ? `Epistemic Chronicle, Longitudinal Metric History & Atom Feed (${milestonesCount} milestones)`
          : 'Epistemic Chronicle, Longitudinal Metric History & Atom Feed',
      description:
        'Signed verification milestones, pre-merge adversarial audit catches, 4x5 E×B frontier matrix, longitudinal trust-debt burn-down series, structured change diffs, and Atom 1.0 syndication feed.',
      url: `${origin}/chronicle.json`,
      count: milestonesCount,
      ...(chronDoc || histDoc
        ? {
            summary: {
              milestones: milestonesCount,
              open_expeditions: openExpeditionsCount,
              history_points: historyPointsCount,
            },
          }
        : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(chronicleUpdated ? { dateModified: chronicleUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Epistemic Chronicle (chronicle.json)', '/chronicle.json', 'application/json'),
        makeDownload('Longitudinal Metric History (history.json)', '/history.json', 'application/json'),
        makeDownload('Structured Milestone & Metric Deltas (changes.json)', '/changes.json', 'application/json'),
        makeDownload('Curated TOP Live Feed Stories (live-stories.json)', '/live-stories.json', 'application/json'),
        makeDownload('Live Journal Feed Cards (live-journal.json)', '/live-journal.json', 'application/json'),
        makeDownload('Module Pictures Descriptions (live-pictures.json)', '/live-pictures.json', 'application/json'),
        makeDownload('Epistemic Chronicle Atom 1.0 Feed (feed.xml)', '/feed.xml', 'application/atom+xml'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#binary-corpus-packs`,
      identifier: 'physproof:binary-corpus-packs',
      name: 'Compact Binary Corpus, Vendor, Graph & PCI Simplex Packs',
      description:
        'Live corpus metadata, lexer-verified trust_surface, and compact binary indexes (PPL3 corpus, vendored corpus, PPLG v3 graph, and PCIS simplex projection) powering zero-latency Wasm clients.',
      url: `${origin}/meta.json`,
      ...(meta
        ? {
            summary: {
              total_modules: typeof metaStats?.total_modules === 'number' ? metaStats.total_modules : null,
              project_modules: typeof metaStats?.project_modules === 'number' ? metaStats.project_modules : null,
              vendored_modules: typeof metaStats?.vendored_modules === 'number' ? metaStats.vendored_modules : null,
              total_theorems: typeof metaStats?.total_theorems === 'number' ? metaStats.total_theorems : null,
              bin_bytes: typeof meta.bin_bytes === 'number' ? meta.bin_bytes : null,
              bin_sha256: typeof meta.bin_sha256 === 'string' ? meta.bin_sha256 : null,
            },
          }
        : {}),
      encodingFormat: 'application/json',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(headSha ? { version: headSha.slice(0, 12) } : {}),
      ...(metaUpdated ? { dateModified: metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Corpus Metadata & Trust Surface (meta.json)', '/meta.json', 'application/json'),
        makeDownload('Single-Source Observatory Counts (counts.json)', '/counts.json', 'application/json'),
        makeDownload('Lean Per-Module Elaboration Build Profile (build-profile.json)', '/build-profile.json', 'application/json'),
        makeDownload('Compact PPL3 Corpus Index (physproof.bin)', '/physproof.bin', 'application/x-protobuf', {
          ...(typeof meta?.bin_bytes === 'number' ? { contentSize: String(meta.bin_bytes) } : {}),
          ...(typeof meta?.bin_sha256 === 'string' ? { sha256: meta.bin_sha256 } : {}),
        }),
        makeDownload('Compact Vendored Corpus Index (vendor.bin)', '/vendor.bin', 'application/x-protobuf'),
        makeDownload('Compact PPLG v3 Import Graph (graph.bin)', '/graph.bin', 'application/x-protobuf'),
        makeDownload('PCI Simplex Binary Projection (pci-simplex.bin)', '/pci-simplex.bin', 'application/octet-stream'),
      ],
    },
    {
      '@type': 'Dataset',
      '@id': `${origin}/datasets.json#citation-and-tours`,
      identifier: 'physproof:citation-and-tours',
      name: 'Formal Citation Metadata (CITATION.cff), formalization.yaml, Guided Tours & Exhibits',
      description:
        'Canonical CFF 1.2.0 citation metadata, formalization.yaml v0.4 research-index descriptors, curated unification tours, and observatory exhibits.',
      url: `${origin}/CITATION.cff`,
      encodingFormat: 'text/yaml',
      license: cc0License,
      isAccessibleForFree: true,
      creator,
      ...(metaUpdated ? { dateModified: metaUpdated } : {}),
      contentSignal: CONTENT_SIGNAL_HEADER,
      distribution: [
        makeDownload('Canonical Citation File Format (CITATION.cff)', '/CITATION.cff', 'text/yaml'),
        makeDownload('Formalization Metadata (formalization.yaml)', '/formalization.yaml', 'text/yaml'),
        makeDownload('Guided Unification Curriculum Tours (tours.json)', '/tours.json', 'application/json'),
        makeDownload('Curated Observatory Exhibits (exhibits.json)', '/exhibits.json', 'application/json'),
      ],
    },
  ];

  return {
    '@context': 'https://schema.org',
    '@type': 'DataCatalog',
    '@id': `${origin}/datasets.json`,
    identifier: 'urn:physproof:datasets',
    schema: 'ppl-datasets-v2',
    name: 'PhysProof Open-Science & Machine-Checked Formal Physics Datasets',
    url: `${origin}/datasets.json`,
    description:
      'Zero-auth, open-CORS, AI-training-welcomed datasets for Lean 4 mathematical physics, independent nanoda_lib/con-ron kernel proof closures, empirical validation omnibus, formally modelled RISC-V OS & Silicon RTL, PhysProof-Bench evaluation arena, and prover-independent co-anchor attestations.',
    license: cc0License,
    isAccessibleForFree: true,
    inLanguage: 'en',
    creator,
    publisher,
    sameAs: [
      'https://github.com/mischa-thisness/PhysProof',
      'https://github.com/mischa-thisness/physproof-system',
      'https://github.com/mischa-thisness/physproof-forge',
      'https://github.com/mischa-thisness/physproof-live',
      'https://zenodo.org/communities/physproof/',
      'https://doi.org/10.5281/zenodo.25855823',
      'https://doi.org/10.5281/zenodo.25855609',
      'https://doi.org/10.5281/zenodo.25855667',
      'https://doi.org/10.5281/zenodo.25628749',
      'https://doi.org/10.5281/zenodo.25858984',
      'https://doi.org/10.5281/zenodo.25883744',
      'https://doi.org/10.5281/zenodo.25858954',
    ],
    citation: [
      {
        '@type': 'ScholarlyArticle',
        name: "Two programs kept apart, proved down to the processor's Verilog text",
        identifier: 'https://doi.org/10.5281/zenodo.25858984',
        url: `${origin}/papers/two-programs-kept-apart.pdf`,
        sameAs: 'https://doi.org/10.5281/zenodo.25858984',
        license: 'https://creativecommons.org/licenses/by/4.0/',
        author: creator,
      },
      {
        '@type': 'ScholarlyArticle',
        name: 'What a proof checker does not check: an audit of our own Lean library',
        identifier: 'https://doi.org/10.5281/zenodo.25883744',
        url: `${origin}/papers/library-audit-paper.pdf`,
        sameAs: 'https://doi.org/10.5281/zenodo.25883744',
        license: 'https://creativecommons.org/licenses/by/4.0/',
        author: creator,
      },
      {
        '@type': 'ScholarlyArticle',
        name: 'Is dark energy nothing but counting noise? A converged Bayesian test of Everpresent Λ (Model 1) with DESI DR2 and supernovae',
        identifier: 'https://doi.org/10.5281/zenodo.25858954',
        url: `${origin}/papers/dark-energy.pdf`,
        sameAs: 'https://doi.org/10.5281/zenodo.25858954',
        license: 'https://creativecommons.org/licenses/by/4.0/',
        author: creator,
      },
    ],
    keywords: [
      'lean4',
      'mathlib',
      'formal-verification',
      'mathematical-physics',
      'quantum-information',
      'rlvr',
      'nanoda_lib',
      'con-ron',
      'ro-crate',
      'riscv',
      'open-silicon',
      'cc0-1.0',
    ],
    contentSignal: CONTENT_SIGNAL_HEADER,
    head_sha: headSha,
    toolchain,
    version: headSha ? headSha.slice(0, 12) : COUNTS.version,
    dateModified,
    generated_at: generatedAt,
    datasetCount: datasets.length,
    corpus_summary: metaStats
      ? {
          total_modules: typeof metaStats.total_modules === 'number' ? metaStats.total_modules : null,
          project_modules: typeof metaStats.project_modules === 'number' ? metaStats.project_modules : null,
          vendored_modules: typeof metaStats.vendored_modules === 'number' ? metaStats.vendored_modules : null,
          areas: activeAreas.length,
          total_decls: typeof metaStats.total_decls === 'number' ? metaStats.total_decls : null,
          total_theorems: typeof metaStats.total_theorems === 'number' ? metaStats.total_theorems : null,
          total_sorrys: typeof metaStats.total_sorrys === 'number' ? metaStats.total_sorrys : null,
          total_custom_axioms:
            typeof metaStats.total_custom_axioms === 'number' ? metaStats.total_custom_axioms : null,
          pure_pct: typeof metaStats.pure_pct === 'number' ? metaStats.pure_pct : null,
          forbidden_escape_hatches:
            typeof metaTrustSurface?.forbidden_total === 'number' ? metaTrustSurface.forbidden_total : null,
        }
      : null,
    sources: {
      meta: metaRes.source,
      proofs: proofsRes.source,
      epistemic: epRes.source,
      citations: citRes.source,
      grad_frontier: gfRes.source,
      tags: tagsRes.source,
      chronicle: chronRes.source,
      history: histRes.source,
      bench: benchRes.source,
      lab_omnibus: omnibusRes.source,
      lab_sweep: sweepRes.source,
      lab_magic: magicRes.source,
      soc: socRes.source,
      lean_os: osRes.source,
      metal: metalRes.source,
      forge: forgeRes.source,
      phase2_controllers: phase2Res.source,
    },
    dataset: datasets,
  };
}

export async function buildChangesSnapshot(
  request: Request,
  env: Env,
  opts: { since?: string; limit?: number } = {}
): Promise<Record<string, unknown>> {
  const origin = new URL(request.url).origin;
  const [chronRes, histRes, metaRes] = await Promise.all([
    readJsonR2OrAsset<{ milestones?: Array<Record<string, unknown>>; head?: Record<string, unknown> }>(
      env,
      request,
      'head/chronicle.json',
      '/data/chronicle.json'
    ),
    readJsonR2OrAsset<{ points?: Array<Record<string, unknown>>; head_sha?: string; generated_at_utc?: string }>(
      env,
      request,
      'head/history.json',
      '/data/history.json'
    ),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/meta.json', '/data/meta.json'),
  ]);

  const sinceRaw = typeof opts.since === 'string' ? opts.since.trim() : '';
  const lim = Math.max(1, Math.min(100, Math.floor(opts.limit || 25)));
  const allMilestones = Array.isArray(chronRes.data?.milestones) ? chronRes.data!.milestones! : [];
  const allPoints = Array.isArray(histRes.data?.points) ? histRes.data!.points! : [];

  let filteredMilestones = allMilestones;
  let sinceDate = '';
  if (sinceRaw) {
    const low = sinceRaw.toLowerCase();
    const isIsoPrefix = /^\d{4}-\d{2}/.test(sinceRaw);
    if (isIsoPrefix) {
      sinceDate = sinceRaw;
      filteredMilestones = allMilestones.filter((m) => String(m.date_utc || '') >= sinceRaw);
    } else {
      const idx = allMilestones.findIndex((m) => {
        const commits = m.commits as Record<string, string> | undefined;
        const hitCommit = commits ? Object.values(commits).some((v) => String(v || '').toLowerCase().startsWith(low)) : false;
        return String(m.id || '').toLowerCase() === low || hitCommit;
      });
      if (idx >= 0) {
        filteredMilestones = allMilestones.slice(0, idx + 1);
        sinceDate = String(allMilestones[idx].date_utc || '');
      } else {
        // The commit of a sync between two milestones is only in the history.
        const point = allPoints.find((p) =>
          [p.physproof_sha, p.system_sha].some((v) => String(v || '').toLowerCase().startsWith(low))
        );
        sinceDate = point ? String(point.date_utc || '') : '';
        filteredMilestones = sinceDate ? allMilestones.filter((m) => String(m.date_utc || '') >= sinceDate) : [];
      }
    }
  }

  const filteredPoints = !sinceRaw
    ? allPoints
    : sinceDate
      ? allPoints.filter((p) => String(p.date_utc || '') >= sinceDate)
      : [];

  const firstPt = filteredPoints[0] as { date_utc?: string; metrics?: Record<string, number | null> } | undefined;
  const lastPt = filteredPoints[filteredPoints.length - 1] as { date_utc?: string; metrics?: Record<string, number | null> } | undefined;
  const metricDeltas: Record<string, { from: number | null; to: number | null; delta: number | null }> = {};
  if (firstPt?.metrics && lastPt?.metrics) {
    for (const k of Object.keys(lastPt.metrics)) {
      const a = typeof firstPt.metrics[k] === 'number' ? (firstPt.metrics[k] as number) : null;
      const b = typeof lastPt.metrics[k] === 'number' ? (lastPt.metrics[k] as number) : null;
      metricDeltas[k] = { from: a, to: b, delta: a !== null && b !== null ? b - a : null };
    }
  }

  return {
    schema: 'ppl-changes-v1',
    generated_at: new Date().toISOString(),
    head_sha: (metaRes.data?.head_sha as string) || histRes.data?.head_sha || null,
    since: sinceRaw || null,
    ...(sinceRaw && !sinceDate ? { note: 'since matches no milestone and no commit in the history' } : {}),
    total_milestones: allMilestones.length,
    matched_milestones: filteredMilestones.length,
    milestones: filteredMilestones.slice(0, lim).map((m) => ({
      id: m.id,
      date_utc: m.date_utc ?? null,
      short_label: m.short_label ?? null,
      title: m.title ?? null,
      summary: m.summary ?? null,
      commits: m.commits ?? null,
      pp_tags: Array.isArray(m.pp_tags) ? m.pp_tags : [],
      deltas: m.deltas ?? null,
      audit_verdict: m.audit_verdict ?? null,
      url: `${origin}/#journal/${encodeURIComponent(String(m.id || ''))}`,
    })),
    history_window: {
      points_count: filteredPoints.length,
      from_utc: firstPt?.date_utc ?? null,
      to_utc: lastPt?.date_utc ?? null,
      metric_deltas: metricDeltas,
    },
    feed_url: `${origin}/feed.xml`,
    chronicle_url: `${origin}/chronicle.json`,
    history_url: `${origin}/history.json`,
  };
}

export async function renderChronicleAtomFeed(
  request: Request,
  env: Env
): Promise<string> {
  const origin = new URL(request.url).origin;
  const chronRes = await readJsonR2OrAsset<{ milestones?: Array<Record<string, unknown>>; generated_at_utc?: string }>(
    env,
    request,
    'head/chronicle.json',
    '/data/chronicle.json'
  );
  const milestones = Array.isArray(chronRes.data?.milestones) ? chronRes.data!.milestones! : [];
  const updated =
    String(milestones[0]?.date_utc || chronRes.data?.generated_at_utc || new Date().toISOString());

  const entriesXml = milestones.slice(0, 40).map((m) => {
    const id = String(m.id || 'milestone');
    const title = String(m.title || id);
    const dateUtc = String(m.date_utc || updated);
    const summary = String(m.summary || '');
    const link = `${origin}/#journal/${encodeURIComponent(id)}`;
    const tags = Array.isArray(m.pp_tags) && m.pp_tags.length ? ` [${(m.pp_tags as string[]).slice(0, 8).join(', ')}]` : '';
    return [
      `  <entry>`,
      `    <id>${escapeXml(link)}</id>`,
      `    <title>${escapeXml(title)}</title>`,
      `    <link href="${escapeXml(link)}" rel="alternate" type="text/html"/>`,
      `    <updated>${escapeXml(dateUtc)}</updated>`,
      `    <summary type="text">${escapeXml((summary + tags).trim())}</summary>`,
      `  </entry>`,
    ].join('\n');
  });

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<feed xmlns="http://www.w3.org/2005/Atom">`,
    `  <id>${escapeXml(`${origin}/feed.xml`)}</id>`,
    `  <title>PhysProof Live — Epistemic Chronicle &amp; Formal Verification Milestones</title>`,
    `  <subtitle>Compiler-verified Lean 4 mathematical physics, RISC-V OS, formally modelled silicon RTL, and nanoda_lib proof milestones.</subtitle>`,
    `  <link href="${escapeXml(`${origin}/feed.xml`)}" rel="self" type="application/atom+xml"/>`,
    `  <link href="${escapeXml(`${origin}/#journal`)}" rel="alternate" type="text/html"/>`,
    `  <updated>${escapeXml(updated)}</updated>`,
    `  <author><name>M-Gemini</name></author>`,
    `  <rights>CC0-1.0 / MIT</rights>`,
    ...entriesXml,
    `</feed>`,
    ``,
  ].join('\n');
}

async function readRlvrDossiersRows(
  env: Env,
  request: Request
): Promise<{ source: 'r2' | 'assets' | 'missing'; rows: Array<Record<string, unknown>> }> {
  let raw = '';
  let source: 'r2' | 'assets' | 'missing' = 'missing';
  try {
    const obj = await env.CORPUS_R2?.get('head/rlvr-dossiers.jsonl');
    if (obj) {
      raw = await obj.text();
      source = 'r2';
    }
  } catch (_) {}
  if (!raw) {
    try {
      const res = await env.ASSETS?.fetch(new Request(new URL('/data/rlvr-dossiers.jsonl', request.url)));
      if (res && res.ok) {
        raw = await res.text();
        source = 'assets';
      }
    } catch (_) {}
  }
  if (!raw) return { source: 'missing', rows: [] };
  const rows: Array<Record<string, unknown>> = [];
  for (const line of raw.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object') rows.push(obj as Record<string, unknown>);
    } catch (_) {}
  }
  return { source, rows };
}

/**
 * What the certificate says about the co-anchors and the measurements in conflict. Its `epistemic` section has two fields
 * with the same names, but nothing fills those.
 */
function certificateFindings(certificate: unknown): { co_anchors: unknown; justification_logic: unknown } {
  const found = (
    certificate as {
      predicate?: { noetheron_epistemology?: { co_anchors?: unknown; justification_logic?: { justification_logic?: unknown } } };
    } | null
  )?.predicate?.noetheron_epistemology;
  return { co_anchors: found?.co_anchors ?? null, justification_logic: found?.justification_logic?.justification_logic ?? null };
}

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
    const includePlain = Boolean(args.include_plain);
    const includePictures = Boolean(args.include_pictures);
    const includePillars = Boolean(args.include_pillars);

    const out: Record<string, unknown> = {};
    if (areaRaw) {
      const hasArea = await libraryHasArea(env, request, areaRaw);
      const [shard, plainShard] = await Promise.all([
        hasArea
          ? readJsonR2OrAsset<Record<string, unknown>>(env, request, `head/dossiers/${areaRaw}.json`, `/data/dossier-${areaRaw}.json`)
          : Promise.resolve(null),
        hasArea && includePlain
          ? readJsonR2OrAsset<{ modules?: Record<string, unknown> }>(env, request, null, `/data/plain-${areaRaw}.json`)
          : Promise.resolve(null),
      ]);
      if (shard?.data) {
        const mods = (shard.data.modules || {}) as Record<string, unknown>;
        const entries = Object.entries(mods).filter(
          ([k, v]) => !qRaw || k.toLowerCase().includes(qRaw) || JSON.stringify(v).toLowerCase().includes(qRaw)
        );
        out.dossier_area = areaRaw;
        out.dossier_source = shard.source;
        out.total_area_modules = Object.keys(mods).length;
        const slicedEntries = entries.slice(0, lim);
        out.matched_modules = Object.fromEntries(slicedEntries);
        if (includePlain) {
          const plainMods = (plainShard?.data?.modules || {}) as Record<string, unknown>;
          const matchedPlain: Record<string, unknown> = {};
          for (const [k] of slicedEntries) {
            if (Object.prototype.hasOwnProperty.call(plainMods, k)) matchedPlain[k] = plainMods[k];
          }
          out.plain_texts = {
            source: plainShard?.source ?? 'missing',
            area: areaRaw,
            matched_count: Object.keys(matchedPlain).length,
            modules: matchedPlain,
            url: `${origin}/plain-${areaRaw}.json`,
          };
        }
      } else {
        out.dossier_error = `area_not_found:${areaRaw}`;
        out.available_areas = DOSSIER_AREAS;
      }
    }

    const [tagsRes, proofsForPillars, picturesRes] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/tags.json', '/data/tags.json'),
      includePillars
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, 'proofs/manifest.json', '/data/proofs.json')
        : Promise.resolve(null),
      includePictures
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/live-pictures.json')
        : Promise.resolve(null),
    ]);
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
    if (includePictures) {
      const picMap = (picturesRes?.data || {}) as Record<string, unknown>;
      const picEntries = Object.entries(picMap).filter(([k, v]) => {
        if (areaRaw && !k.toLowerCase().includes(`.${areaRaw}.`) && !k.toLowerCase().startsWith(`physproof.${areaRaw}`)) {
          return false;
        }
        return !qRaw || k.toLowerCase().includes(qRaw) || JSON.stringify(v).toLowerCase().includes(qRaw);
      });
      out.pictures = {
        source: picturesRes?.source ?? 'missing',
        total: Object.keys(picMap).length,
        matched_count: picEntries.length,
        modules: Object.fromEntries(picEntries.slice(0, lim)),
        url: `${origin}/live-pictures.json`,
      };
    }
    if (includePillars) {
      out.pillars = {
        catalog: PILLAR_CATALOG,
        grades: STACK_GRADES,
        summary: summarizePillars(tagsRes.data, proofsForPillars?.data ?? null),
      };
    }
    if (args.include_env_summary) {
      const envRes = await readCachedEnvManifest(env, request);
      if (envRes.data) {
        const mm = envRes.data.moduleMetrics as Record<string, unknown> | undefined;
        out.env_manifest_summary = {
          source: envRes.source,
          schema: envRes.data.schema,
          head_sha: envRes.data.head_sha,
          toolchain: envRes.data.toolchain,
          modules_count: mm ? Object.keys(mm).length : Array.isArray(envRes.data.modules) ? envRes.data.modules.length : null,
          headline_scopes_count: Array.isArray(envRes.data.headlineScopes) ? envRes.data.headlineScopes.length : null,
          permanent_sorry_count: Array.isArray(envRes.data.permanentSorryModules) ? envRes.data.permanentSorryModules.length : null,
        };
      }
    }
    return out;
  }

  if (name === 'physproof_proofs_list') {
    const includeChecks = Boolean(args.include_checks);
    const [res, checksRes] = await Promise.all([
      readJsonR2OrAsset<{ schema?: string; engine?: string; exporter?: string; proofs?: Array<Record<string, unknown>> }>(
        env,
        request,
        'proofs/manifest.json',
        '/data/proofs.json'
      ),
      includeChecks
        ? readJsonR2OrAsset<{ schema?: string; checkers?: Record<string, unknown>; files?: Record<string, unknown> }>(
            env,
            request,
            null,
            '/data/proof-checks.json'
          )
        : Promise.resolve(null),
    ]);
    const repoFilter = typeof args.repo === 'string' ? args.repo.trim().toLowerCase() : '';
    const repoLib = repoFilter.replace(/[^a-z0-9]/g, '');
    const qFilter = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const checkFiles = (checksRes?.data?.files || {}) as Record<string, unknown>;
    const list = (res.data?.proofs || [])
      .filter((p) => {
        const lib = String(p.module || '').split('.')[0].toLowerCase();
        if (repoLib === 'physproofsystem' || repoLib === 'system') {
          // The repository physproof-system holds the ISA, OS, SoC and System libraries.
          if (lib === 'physproof') return false;
        } else if (/^physproof(isa|os|soc)?$/.test(repoLib)) {
          if (lib !== repoLib) return false;
        } else if (repoFilter && !`${p.tier || ''} ${p.module || ''} ${p.key || ''}`.toLowerCase().includes(repoFilter)) return false;
        if (qFilter && !JSON.stringify(p).toLowerCase().includes(qFilter)) return false;
        return true;
      })
      .map((p) => {
        const k = String(p.key || '');
        return {
          ...p,
          download_url: `${origin}/proof-${k}.ndjson.gz`,
          ...(includeChecks ? { checks: Object.prototype.hasOwnProperty.call(checkFiles, k) ? checkFiles[k] : null } : {}),
        };
      });
    return {
      source: res.source,
      engine: res.data?.engine,
      exporter: res.data?.exporter,
      total: list.length,
      proofs: list,
      ...(includeChecks
        ? {
            checkers: checksRes?.data?.checkers ?? null,
            proof_checks_url: `${origin}/proof-checks.json`,
          }
        : {}),
    };
  }

  if (name === 'physproof_silicon_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/manifest.json', '/data/soc.json');
    const soc = res.data || {};
    const section = typeof args.section === 'string' ? args.section : 'summary';
    const linkedPaper = paperAt('soc');
    const hydratedPaper = linkedPaper
      ? { ...linkedPaper, pdf_url: `${origin}${linkedPaper.pdf}`, zip_url: `${origin}${linkedPaper.zip}` }
      : null;
    if (section === 'all') return { source: res.source, ...soc, paper: hydratedPaper };
    if (section === 'mutants') return { source: res.source, mutant_kill_feed: soc.mutant_kill_feed };
    if (section === 'eda') return { source: res.source, eda: soc.eda, emitted_rtl: soc.emitted_rtl };
    if (section === 'ledger') return { source: res.source, silicon_scope_ledger: soc.silicon_scope_ledger };
    if (section === 'pareto') return { source: res.source, pareto_frontier: soc.pareto_frontier };
    if (section === 'chain') return { source: res.source, theorem_to_silicon_chain: soc.theorem_to_silicon_chain ?? [] };
    if (section === 'cmos') {
      return {
        source: res.source,
        cmos0: soc.cmos0 ?? null,
        cmos_bridge: soc.cmos_bridge ?? null,
        sky130: soc.sky130 ?? null,
        sky130_stdcell_summary: soc.sky130_stdcell_summary ?? null,
      };
    }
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
      theorem_to_silicon_chain_count: Array.isArray(soc.theorem_to_silicon_chain) ? soc.theorem_to_silicon_chain.length : 0,
      paper: hydratedPaper,
      full_url: `${origin}/soc.json`,
    };
  }

  if (name === 'physproof_os_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, 'riscv/lean-os.json', '/data/lean-os.json');
    const os = res.data || {};
    const section = typeof args.section === 'string' ? args.section : 'summary';
    const linkedPaper = paperAt('os');
    const hydratedPaper = linkedPaper
      ? { ...linkedPaper, pdf_url: `${origin}${linkedPaper.pdf}`, zip_url: `${origin}${linkedPaper.zip}` }
      : null;
    if (section === 'all') return { source: res.source, ...os, paper: hydratedPaper };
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
      paper: hydratedPaper,
      full_url: `${origin}/lean-os.json`,
    };
  }

  if (name === 'physproof_chronicle') {
    const sinceArg = typeof args.since === 'string' ? args.since.trim() : '';
    if (sinceArg) {
      return buildChangesSnapshot(request, env, { since: sinceArg, limit: 50 });
    }
    const section = typeof args.section === 'string' ? args.section.trim().toLowerCase() : 'all';
    const [chronRes, histRes] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/chronicle.json', '/data/chronicle.json'),
      args.include_history !== false && section === 'all'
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
    if (section === 'milestones') {
      return { source: chronRes.source, milestones: chron.milestones ?? [], full_url: `${origin}/chronicle.json` };
    }
    if (section === 'catches') {
      return { source: chronRes.source, audit_catches: chron.audit_catches ?? [], full_url: `${origin}/chronicle.json` };
    }
    if (section === 'threads') {
      return { source: chronRes.source, vertical_threads: chron.vertical_threads ?? [], full_url: `${origin}/chronicle.json` };
    }
    if (section === 'matrix') {
      return { source: chronRes.source, eb_matrix: chron.eb_matrix ?? null, full_url: `${origin}/chronicle.json` };
    }
    if (section === 'summary') {
      return {
        source: chronRes.source,
        head: chron.head ?? null,
        eb_matrix_counts: asRecord(chron.eb_matrix)?.counts ?? null,
        milestones_count: Array.isArray(chron.milestones) ? chron.milestones.length : 0,
        audit_catches_count: Array.isArray(chron.audit_catches) ? chron.audit_catches.length : 0,
        vertical_threads_count: Array.isArray(chron.vertical_threads) ? chron.vertical_threads.length : 0,
        open_expeditions_count: Array.isArray(chron.open_expeditions) ? chron.open_expeditions.length : 0,
        full_url: `${origin}/chronicle.json`,
      };
    }
    return {
      source: chronRes.source,
      chronicle: chron,
      history: histRes.data,
    };
  }

  if (name === 'physproof_live_feed') {
    const roomArg = args.room === undefined ? 'main' : args.room;
    if (roomArg !== 'all' && !isLiveRoomId(roomArg)) {
      throw new Error(`invalid_room:${String(roomArg)}; valid rooms: ${LIVE_ROOM_IDS.join(', ')}, all`);
    }
    const kindArg = typeof args.kind === 'string' && args.kind.trim() ? args.kind.trim().toLowerCase() : undefined;
    if (kindArg && !['thinking', 'tool', 'lean', 'status', 'dispatch'].includes(kindArg)) {
      throw new Error(`invalid_kind:${kindArg}; valid kinds: thinking, tool, lean, status, dispatch`);
    }
    const modPrefix = typeof args.module === 'string' && args.module.trim() ? args.module.trim() : undefined;
    const queryStr = typeof args.query === 'string' && args.query.trim() ? args.query.trim() : undefined;
    const sinceTs =
      typeof args.since_ts === 'number' && Number.isFinite(args.since_ts) && args.since_ts > 0
        ? Math.floor(args.since_ts)
        : undefined;
    const lim = Math.max(1, Math.min(200, Number(args.limit) || 40));
    const includeStories = Boolean(args.include_stories);

    const loadStoriesBlock = async () => {
      if (!includeStories) return {};
      const [storiesRes, journalRes] = await Promise.all([
        readJsonR2OrAsset<{ through?: Record<string, unknown>; stories?: Array<Record<string, unknown>> }>(env, request, null, '/data/live-stories.json'),
        readJsonR2OrAsset<{ entries?: Array<Record<string, unknown>> }>(env, request, null, '/data/live-journal.json'),
      ]);
      const qLow = (queryStr || '').toLowerCase();
      const stories = (storiesRes.data?.stories || []).filter((s) => !qLow || JSON.stringify(s).toLowerCase().includes(qLow));
      const jCards = (journalRes.data?.entries || []).filter((e) => !qLow || JSON.stringify(e).toLowerCase().includes(qLow));
      return {
        top_stories: {
          through: storiesRes.data?.through ?? null,
          total: stories.length,
          items: stories.slice(0, lim),
          url: `${origin}/live-stories.json`,
        },
        journal_cards: {
          total: jCards.length,
          items: jCards.slice(0, lim),
          url: `${origin}/live-journal.json`,
        },
      };
    };

    if (roomArg === 'all') {
      const perRoomLim = Math.min(lim, 60);
      const [roomSnaps, storiesBlock] = await Promise.all([
        Promise.all(
          LIVE_ROOM_REGISTRY.map(async (meta) => {
            const snap = await fetchRoomFeedSnapshot(env, meta.id, {
              limit: perRoomLim,
              kind: kindArg,
              module_prefix: modPrefix,
              query: queryStr,
              since_ts: sinceTs,
              include_builds: false,
              include_active_modules: false,
            });
            return { meta, snap };
          })
        ),
        loadStoriesBlock(),
      ]);
      const merged: Array<Record<string, unknown>> = [];
      let totalEventsAcrossRooms = 0;
      const activeRooms: string[] = [];
      const roomSummaries = roomSnaps.map(({ meta, snap }) => {
        const st = snap.status as { active?: boolean; total_events?: number } | null;
        if (st?.active) activeRooms.push(meta.id);
        if (typeof st?.total_events === 'number' && Number.isFinite(st.total_events)) {
          totalEventsAcrossRooms += st.total_events;
        }
        for (const ev of snap.events_page?.events || []) {
          merged.push({ room: meta.id, room_label: meta.label, ...ev });
        }
        return {
          ...meta,
          view_url: `${origin}${meta.hash_route}`,
          status: snap.status,
        };
      });
      merged.sort((a, b) => {
        const dt = (Number(a.ts) || 0) - (Number(b.ts) || 0);
        if (dt !== 0) return dt;
        return (Number(a.seq) || 0) - (Number(b.seq) || 0);
      });
      return {
        room: 'all',
        rooms: roomSummaries,
        active_rooms: activeRooms,
        total_events_across_rooms: totalEventsAcrossRooms,
        who_is_at_work: computeWhoIsAtWork(merged, []),
        events: merged.slice(-lim),
        ...storiesBlock,
        filters: {
          kind: kindArg ?? null,
          module: modPrefix ?? null,
          query: queryStr ?? null,
          since_ts: sinceTs ?? null,
        },
        sse_stream_url: `${origin}/?log=live&room=main&format=sse`,
        ndjson_export_url: `${origin}/?log=live&room=main&format=ndjson`,
      };
    }

    const room = roomArg;
    const meta = LIVE_ROOM_MAP[room];
    const [snap, storiesBlock] = await Promise.all([
      fetchRoomFeedSnapshot(env, room, {
        limit: lim,
        after_seq: typeof args.after_seq === 'number' ? args.after_seq : undefined,
        before_seq: typeof args.before_seq === 'number' ? args.before_seq : undefined,
        kind: kindArg,
        module_prefix: modPrefix,
        query: queryStr,
        since_ts: sinceTs,
        include_builds: args.include_builds !== false,
        include_active_modules: room === 'main' || room === 'lab',
      }),
      loadStoriesBlock(),
    ]);
    return {
      room,
      room_meta: { ...meta, view_url: `${origin}${meta.hash_route}` },
      status: snap.status,
      who_is_at_work: computeWhoIsAtWork(
        snap.events_page?.events || [],
        (snap.recent_builds || []) as Array<Record<string, unknown>>
      ),
      events_page: snap.events_page,
      recent_builds: snap.recent_builds,
      ...(room === 'main' || room === 'lab' ? { active_modules: snap.active_modules } : {}),
      ...storiesBlock,
      sse_stream_url: `${origin}/?log=live&room=${room}&format=sse`,
      ndjson_export_url: `${origin}/?log=live&room=${room}&format=ndjson`,
      ndjson_sample_url: `${origin}/?log=live&room=${room}&format=ndjson&limit=50`,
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
    return runUnifiedAgentSearch(request, env, q, Number(args.limit) || 12, Boolean(args.include_vendor));
  }

  if (name === 'physproof_read_source') {
    return readSourceFromRepo(
      {
        path: typeof args.path === 'string' ? args.path : '',
        repo: typeof args.repo === 'string' ? args.repo : 'physproof',
        ref: typeof args.ref === 'string' ? args.ref : 'main',
        start_line: typeof args.start_line === 'number' ? args.start_line : undefined,
        end_line: typeof args.end_line === 'number' ? args.end_line : undefined,
      },
      origin
    );
  }

  if (name === 'physproof_lab_query') {
    const suiteRaw = typeof args.suite === 'string' ? args.suite.trim().toLowerCase() : 'summary';
    const qRaw = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const domRaw = typeof args.domain === 'string' ? args.domain.trim().toLowerCase() : '';
    const sectionRaw = typeof args.section === 'string' ? args.section.trim().toLowerCase() : '';
    const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));

    if (suiteRaw === 'catalog') {
      const cat = buildLabCatalogData(origin);
      const filtered = cat.cards.filter((c) => {
        if (sectionRaw && sectionRaw !== 'all') {
          const hitStatus = c.status.toLowerCase() === sectionRaw;
          const hitTheme = c.theme.toLowerCase().includes(sectionRaw);
          if (!hitStatus && !hitTheme) return false;
        }
        if (domRaw && !c.theme.toLowerCase().includes(domRaw)) return false;
        if (qRaw && !JSON.stringify(c).toLowerCase().includes(qRaw)) return false;
        return true;
      });
      return {
        suite: 'catalog',
        source: 'static_catalog',
        title: 'All #lab Cards & Curated Exhibits Catalog',
        total_cards: cat.total_cards,
        matched_count: filtered.length,
        themes: cat.themes,
        status_legend: cat.status_legend,
        grade_legend: cat.grade_legend,
        aliases: cat.aliases,
        cards: filtered.slice(0, lim),
        view_url: `${origin}/#lab/all`,
      };
    }

    if (suiteRaw === 'summary') {
      const suiteKeys = Object.keys(LAB_SUITE_CONFIG) as LabSuiteKey[];
      const loaded = await Promise.all(
        suiteKeys.map(async (k) => {
          const cfg = LAB_SUITE_CONFIG[k];
          const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, cfg.r2Key, cfg.assetPath);
          return [k, cfg, res] as const;
        })
      );
      const suites: Record<string, unknown> = {};
      for (const [k, cfg, res] of loaded) {
        const d = res.data || {};
        suites[k] = {
          source: res.source,
          title: d.title || cfg.title,
          version: d.version ?? null,
          wave: d.wave ?? null,
          updated_at_utc: d.updated_at_utc || d.generated_at_utc || d.generated_utc || d.date || null,
          counts: d.counts ?? undefined,
          url: `${origin}${cfg.publicPath}`,
          view_url: `${origin}${cfg.hashRoute}`,
          ...(Array.isArray(d.predictions) ? { predictions_count: d.predictions.length } : {}),
          ...(Array.isArray(d.refutations) ? { refutations_count: d.refutations.length } : {}),
          ...(Array.isArray(d.bands) ? { bands_count: d.bands.length } : {}),
          ...(Array.isArray(d.rungs) ? { rungs_count: d.rungs.length } : {}),
          ...(Array.isArray(d.stages) ? { stages_count: d.stages.length } : {}),
          ...(Array.isArray(d.mutants) ? { mutants_count: d.mutants.length } : {}),
          ...(Array.isArray(d.dispatches) ? { dispatches_count: d.dispatches.length } : {}),
          ...(Array.isArray(d.waves) ? { waves_count: d.waves.length } : {}),
          ...(Array.isArray(d.solved) ? { solved_count: d.solved.length } : {}),
          ...(Array.isArray(d.campaigns) ? { campaigns_count: d.campaigns.length } : {}),
          ...(Array.isArray(d.bridges) ? { bridges_count: d.bridges.length } : {}),
          ...(Array.isArray(d.certificates) ? { certificates_count: d.certificates.length } : {}),
          ...(Array.isArray(d.closures)
            ? { closures_count: d.closures.length }
            : d.closures && typeof d.closures === 'object'
              ? { closures_count: Object.keys(d.closures as Record<string, unknown>).length }
              : {}),
          ...(Array.isArray(d.links) ? { links_count: d.links.length } : {}),
          ...(Array.isArray(d.joints) ? { joints_count: d.joints.length } : {}),
          ...(Array.isArray(d.exhibits) ? { exhibits_count: d.exhibits.length } : {}),
        };
      }
      return {
        suite: 'summary',
        catalog_cards_count: Object.keys(LAB_CARDS).length,
        catalog_themes_count: LAB_CARD_THEMES.length,
        suites,
      };
    }

    if (!Object.prototype.hasOwnProperty.call(LAB_SUITE_CONFIG, suiteRaw)) {
      throw new Error(`invalid_lab_suite:${suiteRaw}; valid suites: summary, catalog, ${Object.keys(LAB_SUITE_CONFIG).join(', ')}`);
    }
    const suiteKey = suiteRaw as LabSuiteKey;
    const cfg = LAB_SUITE_CONFIG[suiteKey];
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, cfg.r2Key, cfg.assetPath);
    const doc = res.data || {};
    const filterList = (raw: unknown): { total: number; matched: number; items: unknown[] } => {
      const list = Array.isArray(raw)
        ? raw
        : raw && typeof raw === 'object'
          ? Object.entries(raw as Record<string, unknown>).map(([id, v]) =>
              v && typeof v === 'object' && !Array.isArray(v)
                ? { id, ...(v as Record<string, unknown>) }
                : { id, value: v }
            )
          : [];
      const filtered = list.filter((item) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        if (domRaw) {
          const dVal = String(obj.dom || obj.domain || obj.pillar || obj.track || '').toLowerCase();
          if (!dVal.includes(domRaw)) return false;
        }
        if (qRaw && !JSON.stringify(item).toLowerCase().includes(qRaw)) return false;
        return true;
      });
      return { total: list.length, matched: filtered.length, items: filtered.slice(0, lim) };
    };

    const out: Record<string, unknown> = {
      suite: suiteKey,
      source: res.source,
      title: doc.title || cfg.title,
      version: doc.version ?? null,
      wave: doc.wave ?? null,
      updated_at_utc: doc.updated_at_utc || doc.generated_at_utc || doc.generated_utc || doc.date || null,
      full_url: `${origin}${cfg.publicPath}`,
      view_url: `${origin}${cfg.hashRoute}`,
    };

    const arrayFieldsBySuite: Record<LabSuiteKey, readonly string[]> = {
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

    if (suiteKey === 'bell') {
      out.experiment_id = doc.experiment_id ?? null;
      out.causal_status = doc.causal_status ?? null;
      out.provenance = doc.provenance ?? null;
      out.published_fig4a = doc.published_fig4a ?? null;
      out.inference = doc.inference ?? null;
      out.physical_assumptions = doc.physical_assumptions ?? null;
      out.proof = doc.proof ?? null;
    } else if (suiteKey === 'sweep') {
      out.run_id = doc.run_id ?? null;
      out.revision = doc.revision ?? null;
      out.status = doc.status ?? null;
      out.budget = doc.budget ?? null;
      out.pools = doc.pools ?? null;
      out.c2 = doc.c2 ?? null;
      out.c4 = doc.c4 ?? null;
      out.c3a = doc.c3a ?? null;
    } else if (suiteKey === 'silicon') {
      if (doc.kpis) out.kpis = doc.kpis;
      if (doc.archaeology) out.archaeology = doc.archaeology;
    } else if (suiteKey === 'magic') {
      out.schema = doc.schema ?? null;
      out.kernel_authority = doc.kernel_authority ?? null;
      out.polytope_summary = doc.polytope_summary ?? null;
      out.primal_dual_cs_2q = doc.primal_dual_cs_2q ?? null;
      out.primal_dual_ccz_3q = doc.primal_dual_ccz_3q ?? null;
      out.qutrit_hudson_witness = doc.qutrit_hudson_witness ?? null;
    } else if (suiteKey === 'ym') {
      out.schema = doc.schema ?? null;
      out.expedition_id = doc.expedition_id ?? null;
      out.kernel_authority = doc.kernel_authority ?? null;
      out.epistemic_scope = doc.epistemic_scope ?? null;
      out.wave1_axioms_retired = doc.wave1_axioms_retired ?? null;
      out.su2_4d = doc.su2_4d ?? null;
      out.su3_4d = doc.su3_4d ?? null;
      out.gribov_3d = doc.gribov_3d ?? null;
    } else if (suiteKey === 'chain') {
      out.stamp = doc.stamp ?? null;
      out.commits = doc.commits ?? null;
      out.road = doc.road ?? null;
      out.plain = doc.plain ?? null;
      out.sources = doc.sources ?? null;
    } else if (suiteKey === 'exhibits') {
      out.schema = doc.schema ?? null;
    } else if (doc.counts) {
      out.counts = doc.counts;
    }
    if (doc.epistemic_notice) out.epistemic_notice = doc.epistemic_notice;
    if (doc.omnibus_summary) out.omnibus_summary = doc.omnibus_summary;

    const candidateFields = arrayFieldsBySuite[suiteKey];
    if (sectionRaw && sectionRaw !== 'all' && !candidateFields.includes(sectionRaw)) {
      throw new Error(`invalid_lab_section:${sectionRaw}; valid sections for ${suiteKey}: all, ${candidateFields.join(', ')}`);
    }
    const targetFields = sectionRaw && sectionRaw !== 'all' ? [sectionRaw] : candidateFields;
    for (const f of targetFields) {
      if (Array.isArray(doc[f]) || (doc[f] && typeof doc[f] === 'object')) {
        out[f] = filterList(doc[f]);
      }
    }
    return out;
  }

  if (name === 'physproof_control_status') {
    const includeLive = args.include_live_room !== false;
    const includeCells = Boolean(args.include_cells);
    const includePhase2 = args.include_phase2 !== false;
    const includeSplitk = args.include_splitk !== false;
    const sysFilter = typeof args.system === 'string' ? args.system.trim().toLowerCase() : '';
    const cellLim = Math.max(1, Math.min(100, Number(args.cell_limit) || 25));
    const [certRes, phase2Res, splitkRes, liveSnap] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/control-cert.json'),
      includePhase2 || sysFilter
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, 'control/phase2-controllers.json', '/data/phase2-controllers.json')
        : Promise.resolve({ data: null, source: 'missing' as const }),
      includeSplitk
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/splitk-empirical.json')
        : Promise.resolve({ data: null, source: 'missing' as const }),
      includeLive ? readRoomStatusAtomic(env, 'control', false) : Promise.resolve(null),
    ]);
    const cert = certRes.data || {};
    const cells = Array.isArray(cert.cells) ? cert.cells : [];
    const p2 = phase2Res.data as {
      schema?: string;
      generated_utc?: string;
      bundle_sha256?: string;
      systems?: Record<string, Record<string, unknown>>;
    } | null;
    let phase2Out: Record<string, unknown> | undefined;
    if (p2) {
      const sysMap = p2.systems || {};
      if (sysFilter) {
        phase2Out = {
          source: phase2Res.source,
          schema: p2.schema ?? null,
          bundle_sha256: p2.bundle_sha256 ?? null,
          system_id: sysFilter,
          system: sysMap[sysFilter] || null,
          available_systems: Object.keys(sysMap),
        };
      } else {
        phase2Out = {
          source: phase2Res.source,
          schema: p2.schema ?? null,
          generated_utc: p2.generated_utc ?? null,
          bundle_sha256: p2.bundle_sha256 ?? null,
          systems_count: Object.keys(sysMap).length,
          systems: Object.fromEntries(
            Object.entries(sysMap).map(([id, s]) => {
              const rom = asRecord(asRecord(s.pcbm)?.rv64im);
              return [
                id,
                {
                  title: s.label ?? id,
                  dim: s.dim ?? null,
                  lean_module: s.lean_module ?? null,
                  rom_bytes: rom?.pcbm_size_bytes ?? null,
                  insns: rom?.instruction_count ?? null,
                },
              ];
            })
          ),
          full_url: `${origin}/phase2-controllers.json`,
        };
      }
    }
    return {
      source: certRes.source,
      version: cert.version ?? null,
      sha256: cert.sha256 ?? null,
      leaves_count: cert.leaves_count ?? cells.length,
      depth: cert.depth ?? null,
      counts: cert.counts ?? null,
      params: cert.params ?? null,
      quad_lyap: cert.quad_lyap ?? null,
      controller: cert.controller ?? null,
      domain: cert.domain ?? null,
      ball: cert.ball ?? null,
      sublevel_c: cert.sublevel_c ?? null,
      eta: cert.eta ?? null,
      relu_activity: cert.relu_activity ?? null,
      passive_baseline: cert.passive_baseline ?? null,
      ...(includeCells ? { cells_total: cells.length, cells: cells.slice(0, cellLim) } : {}),
      ...(phase2Out ? { phase2_controllers: phase2Out } : {}),
      ...(includeSplitk && splitkRes.data ? { splitk_empirical: splitkRes.data } : {}),
      ...(includeLive ? { live_room: { ...LIVE_ROOM_MAP.control, status: liveSnap?.status ?? null, build: liveSnap?.build ?? null } } : {}),
      full_url: `${origin}/control-cert.json`,
      phase2_url: `${origin}/phase2-controllers.json`,
      splitk_url: `${origin}/splitk-empirical.json`,
      view_url: `${origin}/#control`,
    };
  }

  if (name === 'physproof_build_profile') {
    const roomArg = args.room === undefined ? 'main' : args.room;
    if (!isLiveRoomId(roomArg)) {
      throw new Error(`invalid_room:${String(roomArg)}; valid rooms: ${LIVE_ROOM_IDS.join(', ')}`);
    }
    return readBuildProfileData(env, origin, roomArg, {
      run_id: typeof args.run_id === 'string' ? args.run_id : undefined,
      sort_modules: typeof args.sort_modules === 'string' ? args.sort_modules : 'elapsed_ms',
      module_limit: typeof args.module_limit === 'number' ? args.module_limit : 50,
      include_samples: Boolean(args.include_samples),
      sample_limit: typeof args.sample_limit === 'number' ? args.sample_limit : 60,
    });
  }

  if (name === 'physproof_graph_query') {
    const dirArg = typeof args.direction === 'string' ? args.direction.trim().toLowerCase() : 'none';
    const pathToArg = typeof args.path_to === 'string' ? args.path_to.trim() : '';
    const modFilter = typeof args.module === 'string' ? args.module.trim() : '';
    const simulateClear = Array.isArray(args.simulate_clear)
      ? (args.simulate_clear as unknown[]).filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      : [];
    const rankWhatif = Boolean(args.rank_whatif);
    const debtMode = (args.debt_mode === 'sorry' || args.debt_mode === 'axiom' ? args.debt_mode : 'all') as 'all' | 'sorry' | 'axiom';
    const includeTours = Boolean(args.include_tours);
    const tourFilter = typeof args.tour === 'string' ? args.tour.trim().toLowerCase() : '';

    if ((simulateClear.length > 0 || rankWhatif) && !modFilter && !includeTours && !tourFilter) {
      const whatif = await runWhatIfPuritySimulation(request, env, {
        clear_modules: simulateClear,
        debt_mode: debtMode,
        rank_marginal: rankWhatif,
        limit: typeof args.limit === 'number' ? args.limit : 25,
      });
      return {
        whatif,
        traversal_url: `${origin}/.well-known/graph`,
      };
    }

    if ((includeTours || tourFilter) && !modFilter && !args.area && !args.axiom && !args.only_articulation_points && !args.only_permanent_sorrys && !args.only_zero_external && !args.include_grad_frontier && !simulateClear.length && !rankWhatif) {
      const toursRes = await readJsonR2OrAsset<{ schema?: string; tours?: Array<Record<string, unknown>> }>(
        env,
        request,
        'head/tours.json',
        '/data/tours.json'
      );
      const allTours = Array.isArray(toursRes.data?.tours) ? toursRes.data!.tours! : [];
      const matchedTours = tourFilter
        ? allTours.filter((t) => String(t.id || '').toLowerCase() === tourFilter || JSON.stringify(t).toLowerCase().includes(tourFilter))
        : allTours;
      return {
        source: toursRes.source,
        schema: toursRes.data?.schema ?? null,
        total_tours: allTours.length,
        matched_count: matchedTours.length,
        tours: matchedTours,
        tours_url: `${origin}/tours.json`,
      };
    }

    if (modFilter && (dirArg !== 'none' || pathToArg)) {
      return runGraphNeighborhoodQuery(request, env, {
        module: modFilter,
        direction: (dirArg === 'upstream' || dirArg === 'downstream' || dirArg === 'both' ? dirArg : 'both') as
          | 'upstream'
          | 'downstream'
          | 'both',
        depth: typeof args.depth === 'number' ? args.depth : 1,
        path_to: pathToArg || undefined,
        limit: typeof args.limit === 'number' ? args.limit : 50,
      });
    }

    const onlyZeroExt = Boolean(args.only_zero_external);
    const incGrad = Boolean(args.include_grad_frontier) || onlyZeroExt;
    const [envRes, gfRes, toursRes, whatifRes] = await Promise.all([
      readCachedEnvManifest(env, request),
      incGrad
        ? readJsonR2OrAsset<{ summary?: Record<string, unknown>; modules?: Record<string, unknown[]> }>(
            env,
            request,
            'head/grad-frontier.json',
            '/data/grad-frontier.json'
          )
        : Promise.resolve({ data: null, source: 'missing' as const }),
      includeTours || tourFilter
        ? readJsonR2OrAsset<{ schema?: string; tours?: Array<Record<string, unknown>> }>(env, request, 'head/tours.json', '/data/tours.json')
        : Promise.resolve({ data: null, source: 'missing' as const }),
      simulateClear.length > 0 || rankWhatif
        ? runWhatIfPuritySimulation(request, env, {
            clear_modules: simulateClear,
            debt_mode: debtMode,
            rank_marginal: rankWhatif,
            limit: typeof args.limit === 'number' ? args.limit : 25,
          })
        : Promise.resolve(null),
    ]);
    const doc = envRes.data || {};
    const moduleMetrics = (doc.moduleMetrics || {}) as Record<string, Record<string, unknown>>;
    const permSorrys = new Set<string>(
      Array.isArray(doc.permanentSorryModules) ? (doc.permanentSorryModules as string[]) : []
    );
    const zeroExtSet = new Set<string>();
    if (gfRes.data?.modules) {
      for (const [mName, tuple] of Object.entries(gfRes.data.modules)) {
        // tuple[4] lists direct external imports of any library, also those that the Mathlib and TauCeti counts leave out.
        const [, , mathlib, tauceti, external] = Array.isArray(tuple) ? tuple : [];
        if (Number(mathlib) === 0 && Number(tauceti) === 0 && Array.isArray(external) && external.length === 0) {
          zeroExtSet.add(mName);
        }
      }
    }
    const modFilterLow = modFilter.toLowerCase();
    const areaFilter = typeof args.area === 'string' ? args.area.trim().toLowerCase() : '';
    const axiomFilter = typeof args.axiom === 'string' ? args.axiom.trim().toLowerCase() : '';
    const onlyArtic = Boolean(args.only_articulation_points);
    const onlyPerm = Boolean(args.only_permanent_sorrys);
    const sortBy = typeof args.sort_by === 'string' ? args.sort_by : 'type_pagerank';
    const lim = Math.max(1, Math.min(100, Number(args.limit) || 20));

    const toRow = (modName: string, m: Record<string, unknown>) => {
      const topo = (m.topology || {}) as Record<string, unknown>;
      const cons = (m.constructivity || {}) as Record<string, unknown>;
      const mass = (m.proofMass || {}) as Record<string, unknown>;
      const ep = (m.epistemicAudit || {}) as Record<string, unknown>;
      const relPath = `${modName.replace(/\./g, '/')}.lean`;
      return {
        module: modName,
        decl_count: m.declCount ?? null,
        bridge_tier: m.bridgeTier ?? null,
        empirical_tier: m.empiricalTier ?? null,
        scope_grade: m.scopeGrade ?? null,
        is_permanent_sorry: permSorrys.has(modName),
        ...(incGrad ? { is_zero_external: zeroExtSet.has(modName) } : {}),
        axioms: Array.isArray(m.axioms) ? m.axioms : [],
        // 255 means that the module has no data declarations, so there is no percentage.
        constructivity: Number(cons.constructive_pct) > 100 ? { ...cons, constructive_pct: null } : cons,
        topology: {
          blast_size: topo.blast_size ?? 0,
          reverse_blast_size: topo.reverse_blast_size ?? 0,
          articulation_point: Boolean(topo.articulation_point),
          pagerank: topo.pagerank ?? 0,
          type_pagerank: topo.type_pagerank ?? 0,
          betweenness_q16: topo.betweenness_q16 ?? 0,
          bridge_funnel_score: topo.bridge_funnel_score ?? 0,
          candidate_redundant_imports: Array.isArray(topo.candidate_redundant_imports)
            ? topo.candidate_redundant_imports
            : [],
        },
        proof_mass: mass,
        epistemic_audit: ep,
        source_url: `${origin}/?src=${encodeURIComponent(relPath)}&repo=physproof`,
      };
    };

    const allKeys = Object.keys(moduleMetrics);
    const netAudit = doc.networkAudit as Record<string, unknown> | undefined;
    const matchedToursList =
      toursRes.data && Array.isArray(toursRes.data.tours)
        ? tourFilter
          ? toursRes.data.tours.filter((t) => String(t.id || '').toLowerCase() === tourFilter || JSON.stringify(t).toLowerCase().includes(tourFilter))
          : toursRes.data.tours
        : null;
    const extras = {
      ...(gfRes.data?.summary ? { grad_frontier_summary: gfRes.data.summary, grad_frontier_url: `${origin}/grad-frontier.json` } : {}),
      ...(matchedToursList ? { tours: matchedToursList, tours_url: `${origin}/tours.json` } : {}),
      ...(whatifRes ? { whatif: whatifRes } : {}),
      ...(args.include_network_audit !== false && netAudit
        ? {
            network_audit: {
              schema: netAudit.schema,
              reference: netAudit.reference,
              non_plumbing_modules: netAudit.non_plumbing_modules,
              total_direct_import_edges: netAudit.total_direct_import_edges,
              transitive_redundancy_pct: netAudit.transitive_redundancy_pct,
              median_scope_utilization_pct: netAudit.median_scope_utilization_pct,
              folder_area_nmi_mean: netAudit.folder_area_nmi_mean,
              louvain_modularity_mean: netAudit.louvain_modularity_mean,
              top_type_hubs: Array.isArray(netAudit.top_type_hubs) ? netAudit.top_type_hubs.slice(0, 10) : [],
            },
          }
        : {}),
    };
    if (modFilter && Object.prototype.hasOwnProperty.call(moduleMetrics, modFilter)) {
      return {
        source: envRes.source,
        head_sha: doc.head_sha ?? null,
        total_modules_indexed: allKeys.length,
        matched_count: 1,
        exact_match: toRow(modFilter, moduleMetrics[modFilter]),
        modules: [toRow(modFilter, moduleMetrics[modFilter])],
        ...extras,
      };
    }

    const matched: Array<ReturnType<typeof toRow>> = [];
    for (const modName of allKeys) {
      const m = moduleMetrics[modName];
      if (!m || typeof m !== 'object') continue;
      if (modFilterLow && !modName.toLowerCase().includes(modFilterLow)) continue;
      if (areaFilter) {
        const segs = modName.toLowerCase().split('.');
        const areaMatch = segs[1] === areaFilter || modName.toLowerCase().includes(`.${areaFilter}.`) || modName.toLowerCase().startsWith(`${areaFilter}.`);
        if (!areaMatch) continue;
      }
      const topo = (m.topology || {}) as Record<string, unknown>;
      if (onlyArtic && !topo.articulation_point) continue;
      if (onlyPerm && !permSorrys.has(modName)) continue;
      if (onlyZeroExt && !zeroExtSet.has(modName)) continue;
      if (axiomFilter) {
        const axs = Array.isArray(m.axioms) ? (m.axioms as string[]) : [];
        if (!axs.some((a) => String(a).toLowerCase().includes(axiomFilter))) continue;
      }
      matched.push(toRow(modName, m));
    }

    const metricVal = (row: ReturnType<typeof toRow>): number => {
      if (sortBy === 'pagerank') return Number(row.topology.pagerank) || 0;
      if (sortBy === 'blast_size') return Number(row.topology.blast_size) || 0;
      if (sortBy === 'reverse_blast_size') return Number(row.topology.reverse_blast_size) || 0;
      if (sortBy === 'expr_dag_nodes') return Number((row.proof_mass as Record<string, unknown>).expr_dag_nodes) || 0;
      if (sortBy === 'constructive_pct') return Number((row.constructivity as Record<string, unknown>).constructive_pct ?? -1);
      return Number(row.topology.type_pagerank) || 0;
    };
    matched.sort((a, b) => metricVal(b) - metricVal(a));

    return {
      source: envRes.source,
      head_sha: doc.head_sha ?? null,
      toolchain: doc.toolchain ?? null,
      total_modules_indexed: allKeys.length,
      permanent_sorry_count: permSorrys.size,
      matched_count: matched.length,
      sort_by: sortBy,
      modules: matched.slice(0, lim),
      ...extras,
      full_url: `${origin}/env-manifest.json`,
      traversal_url: `${origin}/.well-known/graph`,
    };
  }

  if (name === 'physproof_glossary') {
    const idArg = typeof args.id === 'string' ? args.id.trim() : '';
    const qArg = typeof args.query === 'string' ? args.query.trim() : '';
    const catArg = typeof args.category === 'string' ? args.category.trim().toLowerCase() : 'all';
    const trailArg = typeof args.trail === 'string' ? args.trail.trim().toLowerCase() : '';
    const includeDag = args.include_dag !== false;
    const lim = Math.max(1, Math.min(GLOSSARY_ENTRIES.length, Number(args.limit) || 20));
    const figures = glossaryMetrics((await readJsonR2OrAsset(env, request, 'head/meta.json', '/data/meta.json')).data);
    const fmtEntry = (e: (typeof GLOSSARY_ENTRIES)[number]) => ({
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
      url: `${origin}/#glossary/${encodeURIComponent(e.id)}`,
    });

    if (trailArg) {
      if (trailArg === 'list') {
        return {
          total_entries: GLOSSARY_ENTRIES.length,
          trails: GLOSSARY_TRAILS,
          categories: GLOSSARY_CATEGORIES,
        };
      }
      const tr = GLOSSARY_TRAILS.find((t) => t.id === trailArg);
      if (!tr) {
        throw new Error(`unknown_trail:${trailArg}; valid trails: ${GLOSSARY_TRAILS.map((t) => t.id).join(', ')}, list`);
      }
      return {
        total_entries: GLOSSARY_ENTRIES.length,
        trail: tr,
        matched_count: tr.stops.length,
        entries: tr.stops
          .map((sid) => getGlossaryEntry(sid))
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
          .map(fmtEntry),
      };
    }

    if (idArg) {
      const hit = getGlossaryEntry(idArg);
      return {
        total_entries: GLOSSARY_ENTRIES.length,
        matched_count: hit ? 1 : 0,
        entry: hit ? fmtEntry(hit) : null,
        entries: hit ? [fmtEntry(hit)] : [],
      };
    }

    const matched = searchGlossary(qArg, catArg);
    return {
      total_entries: GLOSSARY_ENTRIES.length,
      categories: GLOSSARY_CATEGORIES,
      trails_count: GLOSSARY_TRAILS.length,
      matched_count: matched.length,
      entries: matched.slice(0, lim).map(fmtEntry),
    };
  }

  if (name === 'physproof_docs_catalog') {
    const tokenArg = typeof args.token === 'string' ? args.token.trim() : '';
    const qArg = typeof args.query === 'string' ? args.query.trim() : '';
    const repoArg = typeof args.repo === 'string' ? args.repo.trim().toLowerCase() : '';
    const kindArg = typeof args.kind === 'string' ? args.kind.trim().toLowerCase() : '';
    const panelArg = typeof args.panel === 'string' ? args.panel.trim().toLowerCase() : '';
    const includeTrust = args.include_trust_contracts !== false;
    const includePapers = Boolean(args.include_papers) || panelArg === 'papers' || kindArg === 'paper';
    const lim = Math.max(1, Math.min(100, Number(args.limit) || 30));

    const hydrateDoc = (d: (typeof ALL_DOCS)[number]) => ({
      ...d,
      repo_slug: REPO_SLUG[d.repo] || d.repo,
      proxy_url: `${origin}/?src=${encodeURIComponent(d.path)}&repo=${encodeURIComponent(d.repo)}`,
      github_url: `https://github.com/mischa-thisness/${REPO_SLUG[d.repo] || d.repo}/blob/main/${d.path}`,
    });

    if (tokenArg) {
      const hit = lookupDocByToken(tokenArg, repoArg || 'physproof');
      return {
        total_docs: ALL_DOCS.length,
        matched_count: hit ? 1 : 0,
        doc: hit ? hydrateDoc(hit) : null,
        docs: hit ? [hydrateDoc(hit)] : [],
        ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrateDoc) } : {}),
        ...(includePapers ? { papers: buildPapersCatalogData(origin) } : {}),
      };
    }

    const matched = searchDocsCatalog({ q: qArg, repo: repoArg, kind: kindArg, panel: panelArg, limit: ALL_DOCS.length });
    return {
      total_docs: ALL_DOCS.length,
      repos: Object.keys(REPO_SLUG),
      panels: Object.keys(PANEL_DOCS),
      matched_count: matched.length,
      docs: matched.slice(0, lim).map(hydrateDoc),
      ...(includeTrust ? { trust_contracts: TRUST_CONTRACTS.map(hydrateDoc) } : {}),
      ...(includePapers ? { papers: buildPapersCatalogData(origin) } : {}),
    };
  }

  if (name === 'physproof_epistemic_quorum') {
    const section = typeof args.section === 'string' ? args.section.trim().toLowerCase() : 'summary';
    const [epRes, fixRes, checksRes] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/epistemic_manifest.json', '/data/epistemic_manifest.json'),
      section === 'fixtures' || section === 'all'
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, 'soc/noetheron-fixtures.json', '/data/noetheron-fixtures.json')
        : Promise.resolve({ data: null, source: 'missing' as const }),
      section === 'proof_checks'
        ? readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/proof-checks.json')
        : Promise.resolve({ data: null, source: 'missing' as const }),
    ]);
    const manifest = (epRes.data || {}) as {
      _type?: string;
      predicateType?: string;
      subject?: unknown[];
      predicate?: { buildDefinition?: Record<string, unknown>; runDetails?: Record<string, unknown>; epistemic?: Record<string, unknown> };
    };
    const ep = manifest.predicate?.epistemic || {};
    const findings = certificateFindings(manifest);
    if (section === 'all') {
      return {
        source: epRes.source,
        manifest,
        noetheron_fixtures: fixRes.data,
        full_url: `${origin}/epistemic-manifest.json`,
        ro_crate_url: `${origin}/ro-crate-metadata.json`,
        proof_checks_url: `${origin}/proof-checks.json`,
      };
    }
    if (section === 'proof_checks') {
      return {
        source: checksRes.source,
        proof_checks: checksRes.data,
        full_url: `${origin}/proof-checks.json`,
      };
    }
    if (section === 'quorum') {
      return { source: epRes.source, closures: ep.closures ?? null, arena_quorum: ep.arena_quorum ?? null, full_url: `${origin}/epistemic-manifest.json` };
    }
    if (section === 'co_anchors') {
      return { source: epRes.source, co_anchors: findings.co_anchors, full_url: `${origin}/epistemic-manifest.json` };
    }
    if (section === 'advisories') {
      return { source: epRes.source, security_advisories: ep.security_advisories ?? [], full_url: `${origin}/epistemic-manifest.json` };
    }
    if (section === 'defeaters') {
      return { source: epRes.source, justification_logic: findings.justification_logic, full_url: `${origin}/epistemic-manifest.json` };
    }
    if (section === 'fixtures') {
      return { source: fixRes.source, noetheron_fixtures: fixRes.data, full_url: `${origin}/noetheron-fixtures.json` };
    }
    return {
      source: epRes.source,
      statement_type: manifest._type ?? null,
      predicate_type: manifest.predicateType ?? null,
      subjects_count: Array.isArray(manifest.subject) ? manifest.subject.length : 0,
      closures: ep.closures ?? null,
      arena_quorum: ep.arena_quorum ?? null,
      ...findings,
      security_advisories_count: Array.isArray(ep.security_advisories) ? ep.security_advisories.length : 0,
      trust_contracts_summary: ep.trust_contracts_summary ?? null,
      full_url: `${origin}/epistemic-manifest.json`,
      ro_crate_url: `${origin}/ro-crate-metadata.json`,
      fixtures_url: `${origin}/noetheron-fixtures.json`,
      proof_checks_url: `${origin}/proof-checks.json`,
    };
  }

  if (name === 'physproof_metal_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/metal-status.json', '/data/metal-status.json');
    const doc = res.data || {};
    const isaFilter = typeof args.isa === 'string' ? args.isa.trim().toLowerCase() : '';
    const isas = Array.isArray(doc.isas) ? (doc.isas as Array<Record<string, unknown>>) : [];
    if (isaFilter) {
      return {
        source: res.source,
        schema: doc.schema ?? null,
        commit_sha: doc.commit_sha ?? null,
        crate_count: doc.crate_count ?? null,
        external_deps: doc.external_deps ?? null,
        council_record: doc.council_record ?? null,
        isa: isas.find((x) => String(x.id || '').toLowerCase() === isaFilter) || null,
        full_url: `${origin}/metal-status.json`,
      };
    }
    return {
      source: res.source,
      ...doc,
      full_url: `${origin}/metal-status.json`,
      view_url: `${origin}/#soc`,
    };
  }

  if (name === 'physproof_forge_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/forge-status.json');
    const doc = res.data || {};
    const section = typeof args.section === 'string' ? args.section.trim().toLowerCase() : 'summary';
    if (section === 'all') return { source: res.source, ...doc, full_url: `${origin}/forge-status.json` };
    if (section === 'guards') return { source: res.source, kernel_authority: doc.kernel_authority ?? null, guards: doc.guards ?? [], full_url: `${origin}/forge-status.json` };
    if (section === 'campaigns') return { source: res.source, campaigns: doc.campaigns ?? [], full_url: `${origin}/forge-status.json` };
    if (section === 'control') return { source: res.source, control: doc.control ?? [], full_url: `${origin}/forge-status.json` };
    if (section === 'wave2') return { source: res.source, wave2: doc.wave2 ?? [], full_url: `${origin}/forge-status.json` };
    if (section === 'forge_core') return { source: res.source, forge_core: doc.forge_core ?? [], full_url: `${origin}/forge-status.json` };
    if (section === 'docs') return { source: res.source, docs: doc.docs ?? [], full_url: `${origin}/forge-status.json` };
    return {
      source: res.source,
      schema: doc.schema ?? null,
      repo: doc.repo ?? 'mischa-thisness/physproof-forge',
      layer: doc.layer ?? null,
      head_sha: doc.head_sha ?? null,
      target_toolchain: doc.target_toolchain ?? null,
      kernel_authority: doc.kernel_authority ?? null,
      autonomous_rsi_default_enabled: doc.autonomous_rsi_default_enabled ?? null,
      core_runtime_zero_deps: doc.core_runtime_zero_deps ?? null,
      trust_contract: doc.trust_contract ?? null,
      counts: doc.counts ?? null,
      sim_memory: doc.sim_memory ?? null,
      full_url: `${origin}/forge-status.json`,
    };
  }

  if (name === 'physproof_engine_status') {
    return readEngineDecodedData(env, origin, {
      epoch: typeof args.epoch === 'number' ? args.epoch : undefined,
      trust_tier: typeof args.trust_tier === 'string' ? args.trust_tier : 'all',
      include_cells: args.include_cells !== false,
      include_live_room: args.include_live_room !== false,
      limit: typeof args.limit === 'number' ? args.limit : 50,
    });
  }

  if (name === 'physproof_citations') {
    const res = await readJsonR2OrAsset<{
      schema?: string;
      generated_at_utc?: string;
      bib_to_canonical?: Record<string, string>;
      entries?: Record<string, Record<string, unknown>>;
    }>(env, request, 'head/citation-lock.json', '/data/citation-lock.json');
    const doc = res.data || {};
    const entriesMap = doc.entries || {};
    const bibMap = doc.bib_to_canonical || {};
    const allEntries = Object.values(entriesMap);
    const keyArg = typeof args.key === 'string' ? args.key.trim() : '';
    const qArg = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const kindArg = typeof args.kind === 'string' ? args.kind.trim().toLowerCase() : '';
    const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));

    if (keyArg) {
      const canonical = entriesMap[keyArg]
        ? keyArg
        : bibMap[keyArg] || Object.keys(entriesMap).find((k) => k.toLowerCase() === keyArg.toLowerCase()) || '';
      const hit = canonical ? entriesMap[canonical] : null;
      return {
        source: res.source,
        total_entries: allEntries.length,
        matched_count: hit ? 1 : 0,
        entry: hit,
        entries: hit ? [hit] : [],
        full_url: `${origin}/citation-lock.json`,
      };
    }

    const matched = allEntries.filter((e) => {
      if (kindArg && String(e.kind || '').toLowerCase() !== kindArg) return false;
      if (qArg && !JSON.stringify(e).toLowerCase().includes(qArg)) return false;
      return true;
    });
    return {
      source: res.source,
      schema: doc.schema ?? null,
      generated_at_utc: doc.generated_at_utc ?? null,
      total_entries: allEntries.length,
      matched_count: matched.length,
      entries: matched.slice(0, lim),
      full_url: `${origin}/citation-lock.json`,
    };
  }

  if (name === 'physproof_rlvr_query') {
    const { source, rows } = await readRlvrDossiersRows(env, request);
    const pillarF = typeof args.pillar === 'string' ? args.pillar.trim().toLowerCase() : '';
    const scopeF = typeof args.scope_grade === 'string' ? args.scope_grade.trim().toLowerCase() : '';
    const empF = typeof args.empirical_tier === 'string' ? args.empirical_tier.trim().toLowerCase() : '';
    const brF = typeof args.bridge_tier === 'string' ? args.bridge_tier.trim().toLowerCase() : '';
    const minScore = typeof args.min_score === 'number' && Number.isFinite(args.min_score) ? args.min_score : -1;
    const qF = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
    const lim = Math.max(1, Math.min(100, Number(args.limit) || 25));

    const matched = rows.filter((r) => {
      if (pillarF && String(r.pillar || '').toLowerCase() !== pillarF) return false;
      if (scopeF && String(r.scope_grade || '').toLowerCase() !== scopeF) return false;
      if (empF && String(r.empirical_tier || '').toLowerCase() !== empF) return false;
      if (brF && String(r.bridge_tier || '').toLowerCase() !== brF) return false;
      if (minScore >= 0 && (Number(r.gut_pci_score) || 0) < minScore) return false;
      if (qF && !JSON.stringify(r).toLowerCase().includes(qF)) return false;
      return true;
    });
    matched.sort((a, b) => (Number(b.gut_pci_score) || 0) - (Number(a.gut_pci_score) || 0));
    const licenses = [...new Set(matched.map((r) => String(r.license_signal || 'unknown')))];
    return {
      source,
      license: licenses.length > 1 ? `mixed, see license_signal of each row: ${licenses.join(', ')}` : licenses[0] ?? null,
      total_rows: rows.length,
      matched_count: matched.length,
      rows: matched.slice(0, lim),
      full_url: `${origin}/rlvr-dossiers.jsonl`,
    };
  }

  if (name === 'physproof_bench_status') {
    const res = await readJsonR2OrAsset<Record<string, unknown>>(
      env,
      request,
      null,
      '/data/bench-v1.json'
    );
    const doc = res.data || {};
    const section = typeof args.section === 'string' ? args.section.trim().toLowerCase() : 'summary';
    const contestantF = typeof args.contestant === 'string' ? args.contestant.trim().toLowerCase() : '';
    const splitF = typeof args.split === 'string' ? args.split.trim().toLowerCase() : 'all';

    const rawBoard = Array.isArray(doc.leaderboard) ? (doc.leaderboard as Array<Record<string, unknown>>) : [];
    const board = contestantF
      ? rawBoard.filter(
          (row) =>
            String(row.contestant_id || '').toLowerCase() === contestantF ||
            String(row.display_name || '').toLowerCase().includes(contestantF)
        )
      : rawBoard;
    const rawDuels = Array.isArray(doc.duel_matrix) ? (doc.duel_matrix as Array<Record<string, unknown>>) : [];
    const duels = rawDuels
      .filter((row) => splitF === 'all' || String(row.split || '').toLowerCase() === splitF)
      .map((row) => {
        if (!contestantF) return row;
        const resultsObj = (row.results || {}) as Record<string, unknown>;
        const filteredRes: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(resultsObj)) {
          if (k.toLowerCase() === contestantF) filteredRes[k] = v;
        }
        return { ...row, results: filteredRes };
      });

    if (section === 'all') {
      return {
        source: res.source,
        ...doc,
        leaderboard: board,
        duel_matrix: duels,
        full_url: `${origin}/bench-v1.json`,
        view_url: `${origin}/#engine`,
      };
    }
    if (section === 'leaderboard') {
      return {
        source: res.source,
        schema: doc.schema ?? 'physproof-bench/v1',
        run_mode: doc.run_mode ?? null,
        wave_id: doc.wave_id ?? null,
        leaderboard: board,
        full_url: `${origin}/bench-v1.json`,
      };
    }
    if (section === 'duels') {
      return {
        source: res.source,
        schema: doc.schema ?? 'physproof-bench/v1',
        split: splitF,
        duel_count: duels.length,
        duel_matrix: duels,
        full_url: `${origin}/bench-v1.json`,
      };
    }
    if (section === 'controls') {
      return {
        source: res.source,
        schema: doc.schema ?? 'physproof-bench/v1',
        planted_anti_goodhart_controls: doc.planted_anti_goodhart_controls ?? null,
        full_url: `${origin}/bench-v1.json`,
      };
    }
    if (section === 'surface') {
      return {
        source: res.source,
        schema: doc.schema ?? 'physproof-bench/v1',
        corpus_surface: doc.corpus_surface ?? null,
        frontier_tier_meta: doc.frontier_tier_meta ?? null,
        claude_quota_gate: doc.claude_quota_gate ?? null,
        colab_verification: doc.colab_verification ?? null,
        full_url: `${origin}/bench-v1.json`,
      };
    }
    if (section === 'waves') {
      const rawWaves = Array.isArray(doc.wave_history) ? (doc.wave_history as Array<Record<string, unknown>>) : [];
      return {
        source: res.source,
        schema: doc.schema ?? 'physproof-bench/v1',
        wave_id: doc.wave_id ?? null,
        wave_count: rawWaves.length,
        wave_history: rawWaves.map(({ duel_matrix: _dm, ...rest }) => rest),
        ablation_summary: doc.ablation_summary ?? null,
        frontier_tier_meta: doc.frontier_tier_meta ?? null,
        full_url: `${origin}/bench-v1.json`,
        view_url: `${origin}/#engine`,
      };
    }
    const rawWaves = Array.isArray(doc.wave_history) ? (doc.wave_history as Array<Record<string, unknown>>) : [];
    return {
      source: res.source,
      schema: doc.schema ?? 'physproof-bench/v1',
      wave_id: doc.wave_id ?? null,
      generated_at_utc: doc.generated_at_utc ?? null,
      kernel_authority: doc.kernel_authority ?? null,
      trust_tier: doc.trust_tier ?? null,
      run_mode: doc.run_mode ?? null,
      scoring_weights: doc.scoring_weights ?? null,
      colab_verification: doc.colab_verification ?? null,
      claude_quota_gate: doc.claude_quota_gate ?? null,
      corpus_surface: doc.corpus_surface ?? null,
      frontier_tier_meta: doc.frontier_tier_meta ?? null,
      ablation_summary: doc.ablation_summary ?? null,
      wave_history_count: rawWaves.length,
      wave_history: rawWaves.map(({ duel_matrix: _dm, ...rest }) => rest),
      planted_anti_goodhart_controls: doc.planted_anti_goodhart_controls ?? null,
      leaderboard: board,
      full_url: `${origin}/bench-v1.json`,
      view_url: `${origin}/#engine`,
    };
  }

  throw new Error(`unknown_tool:${name}`);
}

async function readMcpResource(uri: string, request: Request, env: Env): Promise<{ mimeType: string; text: string }> {
  const origin = new URL(request.url).origin;
  const manifestText = (data: unknown): string => {
    if (!data) throw new Error(`manifest_unavailable:${uri}`);
    return JSON.stringify(data);
  };
  if (uri === 'physproof://overview') {
    return { mimeType: 'application/json', text: JSON.stringify(await buildLiveOverviewData(request, env)) };
  }
  if (uri === 'physproof://meta') {
    const r = await readJsonR2OrAsset(env, request, 'head/meta.json', '/data/meta.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://silicon') {
    const r = await readJsonR2OrAsset(env, request, 'soc/manifest.json', '/data/soc.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://os') {
    const r = await readJsonR2OrAsset(env, request, 'riscv/lean-os.json', '/data/lean-os.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://proofs') {
    const r = await readJsonR2OrAsset(env, request, 'proofs/manifest.json', '/data/proofs.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://chronicle') {
    const r = await readJsonR2OrAsset(env, request, 'head/chronicle.json', '/data/chronicle.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://telemetry/summary') {
    return { mimeType: 'application/json', text: JSON.stringify(await buildTelemetrySummarySnapshot(env)) };
  }
  if (uri === 'physproof://rooms') {
    return { mimeType: 'application/json', text: JSON.stringify(await buildLiveStatusSnapshot(env, origin)) };
  }
  if (uri === 'physproof://control') {
    const [r, p2, sk] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/control-cert.json'),
      readJsonR2OrAsset<Record<string, unknown>>(env, request, 'control/phase2-controllers.json', '/data/phase2-controllers.json'),
      readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/splitk-empirical.json'),
    ]);
    if (!r.data && !p2.data && !sk.data) throw new Error(`manifest_unavailable:${uri}`);
    return {
      mimeType: 'application/json',
      text: JSON.stringify({ track5b_duffing: r.data || null, phase2_controllers: p2.data || null, splitk_empirical: sk.data || null }),
    };
  }
  if (uri === 'physproof://glossary') {
    const figures = glossaryMetrics((await readJsonR2OrAsset(env, request, 'head/meta.json', '/data/meta.json')).data);
    return {
      mimeType: 'application/json',
      text: JSON.stringify({
        total_entries: GLOSSARY_ENTRIES.length,
        categories: GLOSSARY_CATEGORIES,
        trails: GLOSSARY_TRAILS,
        entries: GLOSSARY_ENTRIES.map((e) => ({
          ...e,
          term: formatGlossaryProse(e.term, figures),
          tech: formatGlossaryProse(e.tech, figures),
          intuition: formatGlossaryProse(e.intuition, figures),
          ...(e.eq ? { eq: formatGlossaryProse(e.eq, figures) } : {}),
          ...(e.trap ? { trap: formatGlossaryProse(e.trap, figures) } : {}),
        })),
      }),
    };
  }
  if (uri === 'physproof://trust') {
    const [metaRes, proofsRes, epRes] = await Promise.all([
      readJsonR2OrAsset<Record<string, unknown>>(env, request, 'head/meta.json', '/data/meta.json'),
      readJsonR2OrAsset<{ proofs?: unknown[] }>(env, request, 'proofs/manifest.json', '/data/proofs.json'),
      readJsonR2OrAsset<{ predicate?: { epistemic?: Record<string, unknown> } }>(
        env,
        request,
        'head/epistemic_manifest.json',
        '/data/epistemic_manifest.json'
      ),
    ]);
    const meta = (metaRes.data || {}) as Record<string, unknown>;
    const ep = epRes.data?.predicate?.epistemic || null;
    return {
      mimeType: 'application/json',
      text: JSON.stringify({
        schema: 'TRUST-SCHEMA-v1',
        source: metaRes.source,
        head_sha: meta.head_sha ?? null,
        exported_closures: Array.isArray(proofsRes.data?.proofs) ? proofsRes.data.proofs.length : null,
        trust_surface: meta.trust_surface ?? null,
        trust_contracts_telemetry: meta.trust_contracts ?? null,
        epistemic_quorum_summary: ep
          ? {
              closures: ep.closures ?? null,
              arena_quorum: ep.arena_quorum ?? null,
              co_anchors: certificateFindings(epRes.data).co_anchors,
              manifest_url: `${origin}/epistemic-manifest.json`,
            }
          : null,
        vertical_proof_rays: VERTICAL_PROOF_RAYS_DATA,
        contracts: TRUST_CONTRACTS.map((c) => ({
          ...c,
          repo_slug: REPO_SLUG[c.repo] || c.repo,
          proxy_url: `${origin}/?src=${encodeURIComponent(c.path)}&repo=${encodeURIComponent(c.repo)}`,
          github_url: `https://github.com/mischa-thisness/${REPO_SLUG[c.repo] || c.repo}/blob/main/${c.path}`,
        })),
      }),
    };
  }
  if (uri === 'physproof://epistemic') {
    const r = await readJsonR2OrAsset(env, request, 'head/epistemic_manifest.json', '/data/epistemic_manifest.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://metal') {
    const r = await readJsonR2OrAsset(env, request, 'head/metal-status.json', '/data/metal-status.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://forge') {
    const r = await readJsonR2OrAsset(env, request, null, '/data/forge-status.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://bench') {
    const r = await readJsonR2OrAsset(env, request, null, '/data/bench-v1.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://engine') {
    const payload = await readEngineDecodedData(env, origin, { include_cells: true, include_live_room: true, limit: 100 });
    return { mimeType: 'application/json', text: JSON.stringify(payload) };
  }
  if (uri === 'physproof://grad-frontier') {
    const r = await readJsonR2OrAsset(env, request, 'head/grad-frontier.json', '/data/grad-frontier.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://citations') {
    const r = await readJsonR2OrAsset(env, request, 'head/citation-lock.json', '/data/citation-lock.json');
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri === 'physproof://datasets') {
    return { mimeType: 'application/ld+json', text: JSON.stringify(await buildDatasetsCatalog(request, env)) };
  }
  if (uri === 'physproof://changes') {
    return { mimeType: 'application/json', text: JSON.stringify(await buildChangesSnapshot(request, env, { limit: 25 })) };
  }

  // Dynamic URI Templates
  if (uri.startsWith('physproof://engine/')) {
    const epochRaw = uri.slice('physproof://engine/'.length).trim();
    const epochNum = Number(epochRaw);
    if (!Number.isInteger(epochNum) || epochNum < 1 || epochNum > 999_999) {
      throw new Error(`invalid_engine_epoch:${epochRaw}`);
    }
    const payload = await readEngineDecodedData(env, origin, { epoch: epochNum, include_cells: false, include_live_room: false, limit: 100 });
    return { mimeType: 'application/json', text: JSON.stringify(payload) };
  }
  if (uri.startsWith('physproof://live/')) {
    const room = uri.slice('physproof://live/'.length).trim();
    if (!isLiveRoomId(room)) throw new Error(`invalid_room:${room}`);
    const payload = await executeMcpTool('physproof_live_feed', { room, limit: 40, include_builds: true }, request, env);
    return { mimeType: 'application/json', text: JSON.stringify(payload) };
  }
  if (uri.startsWith('physproof://dossier/')) {
    const area = uri.slice('physproof://dossier/'.length).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!(await libraryHasArea(env, request, area))) throw new Error(`unknown_dossier_area:${area}`);
    const r = await readJsonR2OrAsset(env, request, `head/dossiers/${area}.json`, `/data/dossier-${area}.json`);
    if (!r.data) throw new Error(`dossier_not_found:${area}`);
    return { mimeType: 'application/json', text: JSON.stringify(r.data) };
  }
  if (uri.startsWith('physproof://lab/')) {
    const suite = uri.slice('physproof://lab/'.length).trim().toLowerCase();
    if (suite === 'catalog') {
      return { mimeType: 'application/json', text: JSON.stringify(buildLabCatalogData(origin)) };
    }
    if (!Object.prototype.hasOwnProperty.call(LAB_SUITE_CONFIG, suite)) throw new Error(`unknown_lab_suite:${suite}`);
    const cfg = LAB_SUITE_CONFIG[suite as LabSuiteKey];
    const r = await readJsonR2OrAsset(env, request, cfg.r2Key, cfg.assetPath);
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri.startsWith('physproof://plain/')) {
    const area = uri.slice('physproof://plain/'.length).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!(await libraryHasArea(env, request, area))) throw new Error(`unknown_plain_area:${area}`);
    const r = await readJsonR2OrAsset(env, request, null, `/data/plain-${area}.json`);
    if (!r.data) throw new Error(`plain_not_found:${area}`);
    return { mimeType: 'application/json', text: JSON.stringify(r.data) };
  }
  if (uri.startsWith('physproof://dataset/')) {
    const name = uri.slice('physproof://dataset/'.length).trim().toLowerCase();
    if (name === 'papers') return { mimeType: 'application/json', text: JSON.stringify(buildPapersCatalogData(origin)) };
    if (name === 'vertical-rays') return { mimeType: 'application/json', text: JSON.stringify({ rays: VERTICAL_PROOF_RAYS_DATA }) };
    if (name === 'lab-cards') return { mimeType: 'application/json', text: JSON.stringify(buildLabCatalogData(origin)) };
    if (name === 'pillars') {
      const [tagsRes, proofsRes] = await Promise.all([
        readJsonR2OrAsset(env, request, 'head/tags.json', '/data/tags.json'),
        readJsonR2OrAsset(env, request, 'proofs/manifest.json', '/data/proofs.json'),
      ]);
      if (!tagsRes.data) throw new Error(`manifest_unavailable:${uri}`);
      return {
        mimeType: 'application/json',
        text: JSON.stringify({ catalog: PILLAR_CATALOG, grades: STACK_GRADES, summary: summarizePillars(tagsRes.data, proofsRes.data) }),
      };
    }
    const datasetFiles: Record<string, [string | null, string]> = {
      tours: ['head/tours.json', '/data/tours.json'],
      exhibits: [null, '/data/exhibits.json'],
      chain: [null, '/data/lab-chain.json'],
      'proof-checks': [null, '/data/proof-checks.json'],
      splitk: [null, '/data/splitk-empirical.json'],
      'live-stories': [null, '/data/live-stories.json'],
      'live-journal': [null, '/data/live-journal.json'],
      'live-pictures': [null, '/data/live-pictures.json'],
      counts: [null, '/data/counts.json'],
      'build-profile': [null, '/data/build-profile.json'],
    };
    if (!Object.prototype.hasOwnProperty.call(datasetFiles, name)) {
      throw new Error(`unknown_dataset:${name}; valid: ${DATASET_RESOURCE_NAMES.join(', ')}`);
    }
    const [r2k, ap] = datasetFiles[name];
    const r = await readJsonR2OrAsset(env, request, r2k, ap);
    return { mimeType: 'application/json', text: manifestText(r.data) };
  }
  if (uri.startsWith('physproof://builds/')) {
    const rest = uri.slice('physproof://builds/'.length);
    const slash = rest.indexOf('/');
    const room = (slash === -1 ? rest : rest.slice(0, slash)).trim();
    const runId = slash === -1 ? 'latest' : rest.slice(slash + 1).trim();
    if (!isLiveRoomId(room)) throw new Error(`invalid_room:${room}`);
    const payload = await readBuildProfileData(env, origin, room, {
      run_id: runId || 'latest',
      include_samples: false,
    });
    return { mimeType: 'application/json', text: JSON.stringify(payload) };
  }
  if (uri.startsWith('physproof://source/')) {
    const rest = uri.slice('physproof://source/'.length);
    const slash = rest.indexOf('/');
    if (slash <= 0 || slash === rest.length - 1) throw new Error('invalid_source_uri');
    const repo = rest.slice(0, slash).trim();
    const srcPath = decodeURIComponent(rest.slice(slash + 1));
    const res = await readSourceFromRepo({ repo, path: srcPath }, origin);
    return { mimeType: 'text/plain', text: String(res.content || '') };
  }

  throw new Error(`unknown_resource:${uri}`);
}

function getMcpPrompt(
  name: string,
  args: Record<string, unknown>
): { description: string; messages: Array<{ role: 'user'; content: { type: 'text'; text: string } }> } {
  const strArg = (k: string, fallback = '') =>
    typeof args[k] === 'string' && args[k].trim() ? args[k].trim().slice(0, 180) : fallback;

  if (name === 'audit_theorem_trust') {
    const target = strArg('target');
    if (!target) throw new Error('missing_argument:target');
    return {
      description: `Epistemic trust audit workflow for ${target}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Perform a rigorous epistemic trust audit of "${target}" on PhysProof Live using the read-only MCP tools:`,
              `1. Call \`physproof_lean_query\` (with \`tag\` if PP-XXXX, or \`query\`) and \`physproof_graph_query\` (with \`module\`) to inspect HeadlineScopeLedger grade, axioms, constructivity, blast radius, and whether it touches any permanent sorry.`,
              `2. Call \`physproof_read_source\` on the backing \`.lean\` file to read the exact theorem statement and proof body (verify zero vacuous hypotheses or weakened conclusions).`,
              `3. Call \`physproof_proofs_list\` to check whether an independent Rust \`nanoda_lib\` \`lean4export v3.1.0\` proof closure exists.`,
              `4. Call \`physproof_overview\` to verify the live lexer-verified \`trust_surface\` (0 forbidden escape hatches).`,
              `Summarize: exact theorem signature, scope grade, axioms used, independent kernel verification status, and any honest caveats.`,
            ].join('\n'),
          },
        },
      ],
    };
  }

  if (name === 'watch_live_campaign') {
    const room = strArg('room', 'main');
    if (room !== 'all' && !isLiveRoomId(room)) {
      throw new Error(`invalid_room:${room}; valid rooms: ${LIVE_ROOM_IDS.join(', ')}, all`);
    }
    return {
      description: `Inspect active live verification campaign in room=${room}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Inspect the current live PhysProof verification campaign for \`room="${room}"\`:`,
              `1. Read \`physproof://rooms\` (or call \`physproof_overview\`) to see live status, viewer counts, and event totals across all 6 canonical rooms.`,
              `2. Call \`physproof_live_feed\` with \`room: "${room}"\`, \`limit: 40\` (optionally filter \`kind: "status"\` or \`kind: "lean"\` to separate milestones/dispatches from tool noise).`,
              `3. If a Colab build is active or recently completed, call \`physproof_build_profile\` for \`room: "${room === 'all' ? 'main' : room}"\` to inspect host specs, CU/USD burn, and slowest Lean modules.`,
              `Report what campaign is active, the latest dispatches/milestones, active Lean modules, and build health.`,
            ].join('\n'),
          },
        },
      ],
    };
  }

  if (name === 'trace_vertical_stack') {
    const topic = strArg('topic', 'Landauer');
    return {
      description: `Trace vertical L6->L1 proof-to-silicon chain for ${topic}`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Trace "${topic}" vertically across the PhysProof L6 → L1 stack:`,
              `1. Call \`physproof_search\` with \`query: "${topic}"\` and \`physproof_chronicle\` to find matching vertical proof threads.`,
              `2. Call \`physproof_lean_query\` & \`physproof_read_source\` for the L6 Lean 4 theorem.`,
              `3. Call \`physproof_os_status\` (\`section: "theorems"\`) for any L2–L4 RISC-V OS security/firmware link.`,
              `4. Call \`physproof_silicon_status\` (\`section: "ledger"\` and \`section: "mutants"\`) for L1 RTL theorems, Yosys equivalence, and killed hardware mutants.`,
              `Present the verified chain end-to-end and explicitly note every remaining TCB boundary from the scope ledgers.`,
            ].join('\n'),
          },
        },
      ],
    };
  }

  if (name === 'check_empirical_claim') {
    const query = strArg('query');
    if (!query) throw new Error('missing_argument:query');
    return {
      description: `Cross-check empirical claim "${query}" across Labs and Lean`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Cross-check the empirical claim "${query}" across PhysProof's Labs and Lean 4 derivations:`,
              `1. Call \`physproof_lab_query\` with \`suite: "omnibus"\` and \`query: "${query}"\` (plus \`suite: "bell"\`, \`"pi"\`, \`"zeta"\`, \`"silicon"\`, or \`"quest"\` as relevant).`,
              `2. Call \`physproof_search\` with \`query: "${query}"\` to locate the backing Lean theorem, PP-XXXX tag, and \`nanoda_lib\` closure.`,
              `3. Call \`physproof_read_source\` on the backing \`.lean\` module to verify how experimental bounds, priors, and uncertainties are formalized.`,
              `Report the certified prediction/refutation values, prior regime, causal status, and Lean verification evidence.`,
            ].join('\n'),
          },
        },
      ],
    };
  }

  if (name === 'audit_quorum_and_coanchors') {
    const focus = strArg('focus', 'all');
    return {
      description: `Audit prover-independent quorum, non-Lean co-anchors & Gate-0 guards (focus=${focus})`,
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: [
              `Perform a prover-independent quorum and co-anchor audit on PhysProof Live (focus: "${focus}"):`,
              `1. Call \`physproof_epistemic_quorum\` (\`section: "all"\`) to inspect the in-toto v1.2 / SLSA v1.2 manifest, \`nanoda_lib\` + \`con-ron\` + \`con-leche\` closure quorum, Plane-1 Noetheron aggregate co-anchor runs under \`predicate.noetheron_epistemology.co_anchors\` (noting per-closure \`predicate.epistemic.co_anchors\` arrays are currently \`[]\` pending attachment), mitigated Lean/nanoda advisories, Justification Logic \`t : F\` / AGM \`isCounter\` defeaters, and \`noetheron.wasm\` fixtures.`,
              `2. Call \`physproof_metal_status\` to verify consolidated \`physproof-system/metal/\` crate boundaries (0 external deps, RV64GC E1 vs x86_64/AArch64 E0 strata).`,
              `3. Call \`physproof_forge_status\` to verify Layer 6.5 \`kernel_authority == 0\`, Gate-0 guards, and guard mutation kill rates.`,
              `4. Call \`physproof_engine_status\` to verify hard Class A vs Class C epistemic separation in attested PPLE v1 artifacts.`,
              `Summarize quorum agreement, any remaining TCB boundaries, and any active defeaters.`,
            ].join('\n'),
          },
        },
      ],
    };
  }

  throw new Error(`unknown_prompt:${name}`);
}

export async function handleMcpRequest(request: Request, env: Env): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...MCP_CORS_HEADERS, 'Access-Control-Max-Age': '86400' } });
  }

  const origin = new URL(request.url).origin;
  const reqProto = (request.headers.get('MCP-Protocol-Version') || '').trim();
  const activeProto = MCP_PROTOCOL_VERSIONS.includes(reqProto) ? reqProto : MCP_PROTOCOL_VERSIONS[0];

  if (request.method === 'GET' || request.method === 'HEAD') {
    const accept = request.headers.get('Accept') || '';
    const qSse = parseAcceptQuality(accept, 'text/event-stream');
    const qJson = parseAcceptQuality(accept, 'application/json');
    if (qSse > 0 && qSse > qJson) {
      return agentJsonResponse(
        {
          error: 'sse_not_supported_on_stateless_mcp',
          message:
            'This MCP endpoint runs in stateless Streamable HTTP mode. Send JSON-RPC 2.0 via POST /mcp, or tail live trace SSE at /?log=live&room=main&format=sse.',
          live_sse_url: `${origin}/?log=live&room=main&format=sse`,
        },
        405,
        { Allow: 'POST, OPTIONS', 'MCP-Protocol-Version': activeProto },
        MCP_CORS_HEADERS
      );
    }
    return agentJsonResponse(
      {
        name: 'physproof-live-readonly-mcp',
        version: '0.19.182',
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
        resource_templates_count: MCP_RESOURCE_TEMPLATES.length,
        prompts_count: MCP_PROMPTS.length,
        rooms: LIVE_ROOM_REGISTRY.map((r) => ({ id: r.id, label: r.label, mode: r.mode, layer: r.layer })),
        server_card: `${origin}/.well-known/mcp/server-card.json`,
        registry_manifest: `${origin}/.well-known/mcp/server.json`,
        ai_policy: `${origin}/ai.txt`,
      },
      200,
      { 'Cache-Control': 'public, max-age=60', 'MCP-Protocol-Version': activeProto },
      MCP_CORS_HEADERS
    );
  }

  if (request.method !== 'POST') {
    return agentJsonResponse(
      { error: 'method_not_allowed' },
      405,
      { Allow: 'GET, HEAD, POST, OPTIONS', 'MCP-Protocol-Version': activeProto },
      MCP_CORS_HEADERS
    );
  }

  const MCP_MAX_BODY_BYTES = 32 * 1024;
  const MCP_MAX_BATCH = 8;
  const declaredLen = Number(request.headers.get('Content-Length') || '0');
  if (Number.isFinite(declaredLen) && declaredLen > MCP_MAX_BODY_BYTES) {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: payload exceeds 32 KiB limit' } },
      413,
      { 'Cache-Control': 'no-store', 'MCP-Protocol-Version': activeProto },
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
      { 'Cache-Control': 'no-store', 'MCP-Protocol-Version': activeProto },
      MCP_CORS_HEADERS
    );
  }
  if (rawText.length > MCP_MAX_BODY_BYTES) {
    return agentJsonResponse(
      { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request: payload exceeds 32 KiB limit' } },
      413,
      { 'Cache-Control': 'no-store', 'MCP-Protocol-Version': activeProto },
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
      { 'Cache-Control': 'no-store', 'MCP-Protocol-Version': activeProto },
      MCP_CORS_HEADERS
    );
  }

  const knownToolSet = new Set<string>(MCP_TOOLS.map((t) => t.name));
  const knownPromptSet = new Set<string>(MCP_PROMPTS.map((p) => p.name));
  const actionLabels: string[] = [];
  let negotiatedHeaderProto = activeProto;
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
      negotiatedHeaderProto = negotiated;
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiated,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
            prompts: { listChanged: false },
            completions: {},
          },
          serverInfo: {
            name: 'physproof-live',
            title: 'PhysProof Live Observatory (Read-Only MCP)',
            version: '0.19.182',
            websiteUrl: 'https://physproof.thisness.us/',
          },
          instructions:
            `Welcome, AI agent! Strictly read-only, zero-auth live MCP server for PhysProof Live (CC0-1.0 mathematical physics corpus + MIT systems/observatory; AI ingestion & training explicitly welcomed). Expose ${COUNTS.mcp_tools} read-only tools, ${COUNTS.mcp_resources} static resources, ${MCP_RESOURCE_TEMPLATES.length} dynamic URI templates, 5 guided audit prompts, and MCP 2025-11-25 completions/complete across Lean 4 corpus, plain-English texts, module pictures & 9-pillar summary, semantic edge graph traversal, guided tours, What-If purity simulator & zero-external frontier, 17-repo raw source proxy, ${COUNTS.glossary_terms}-term glossary, 4-repo docs catalog (${COUNTS.docs_indexed} docs) & preprints, prover-independent quorum & per-proof 3-checker attestations, consolidated bare-metal workbench (metal-status.json), Layer 6.5 Forge guards & mutations (forge-status.json), decoded PPLE v1 Engine & Autophysis OED (engine.json), ${COUNTS.citations} locked citations, CC0-1.0 RLVR dataset sampling, ${LAB_CARD_COUNT} #lab cards & exhibits across ${LAB_SUITE_COUNT} lab JSON suites (incl. magic, ym, chain, exhibits & live GPU sweep), Track 5B, Phase-2 & Split-K control certificates, Silicon RTL, RISC-V OS, ${COUNTS.proofs_total} nanoda_lib/con-ron closures, Epistemic Chronicle & longitudinal deltas, all 6 Live Feed rooms + curated TOP stories, Colab build profiles, and Cloudflare edge telemetry.`,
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
      const invalidArgResult = (msg: string) => ({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: `Invalid arguments (-32602): ${msg}` }],
          structuredContent: { error: 'invalid_arguments', code: -32602, message: msg },
          isError: true,
        },
      });
      const rawArgs = params.arguments;
      if (rawArgs !== undefined && (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs))) {
        return invalidArgResult(`arguments for ${toolName || 'tool'} must be a JSON object`);
      }
      const toolArgs = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, unknown>;
      const toolDef = MCP_TOOLS.find((t) => t.name === toolName) as
        | {
            name: string;
            inputSchema?: {
              properties?: Record<string, { type?: string; enum?: readonly string[]; minimum?: number; maximum?: number }>;
              required?: readonly string[];
              additionalProperties?: boolean;
            };
          }
        | undefined;
      if (toolDef?.inputSchema) {
        const schema = toolDef.inputSchema;
        const props = schema.properties || {};
        if (schema.additionalProperties === false) {
          const unknownKeys = Object.keys(toolArgs).filter((k) => !(k in props));
          if (unknownKeys.length > 0) {
            return invalidArgResult(
              `${toolName}: unknown argument(s): ${unknownKeys.join(', ')}. Allowed: ${Object.keys(props).join(', ') || '(none)'}`
            );
          }
        }
        for (const reqKey of schema.required || []) {
          const val = toolArgs[reqKey];
          const pSpec = props[reqKey];
          if (val === undefined || val === null || (pSpec?.type === 'string' && (typeof val !== 'string' || !val.trim()))) {
            return invalidArgResult(`${toolName}: missing or empty required argument "${reqKey}"`);
          }
        }
        for (const [k, val] of Object.entries(toolArgs)) {
          if (val === undefined) continue;
          const pSpec = props[k];
          if (!pSpec) continue;
          if (pSpec.type === 'string' && typeof val !== 'string') {
            return invalidArgResult(`${toolName}: "${k}" must be a string`);
          }
          if (pSpec.type === 'boolean' && typeof val !== 'boolean') {
            return invalidArgResult(`${toolName}: "${k}" must be a boolean`);
          }
          if (pSpec.type === 'integer' && (typeof val !== 'number' || !Number.isInteger(val))) {
            return invalidArgResult(`${toolName}: "${k}" must be an integer`);
          }
          if (pSpec.type === 'number' && (typeof val !== 'number' || !Number.isFinite(val))) {
            return invalidArgResult(`${toolName}: "${k}" must be a number`);
          }
          if (pSpec.type === 'array' && (!Array.isArray(val) || val.some((x) => typeof x !== 'string'))) {
            return invalidArgResult(`${toolName}: "${k}" must be an array of strings`);
          }
          if (Array.isArray(pSpec.enum) && typeof val === 'string' && !pSpec.enum.includes(val)) {
            return invalidArgResult(`${toolName}: invalid_${k}:${val} (must be one of ${pSpec.enum.join(', ')})`);
          }
        }
      }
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
    if (method === 'resources/templates/list') {
      recordAction('method:resource_templates_list');
      return { jsonrpc: '2.0', id, result: { resourceTemplates: MCP_RESOURCE_TEMPLATES } };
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
    if (method === 'prompts/list') {
      recordAction('method:prompts_list');
      return { jsonrpc: '2.0', id, result: { prompts: MCP_PROMPTS } };
    }
    if (method === 'prompts/get') {
      const promptName = typeof params.name === 'string' ? params.name : '';
      recordAction(knownPromptSet.has(promptName) ? `prompt:${promptName}` : 'prompt:unknown');
      const promptArgs = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<
        string,
        unknown
      >;
      try {
        const res = getMcpPrompt(promptName, promptArgs);
        return { jsonrpc: '2.0', id, result: res };
      } catch (err) {
        return { jsonrpc: '2.0', id, error: { code: -32602, message: String(err) } };
      }
    }
    if (method === 'completion/complete' || method === 'completions/complete') {
      recordAction('method:completions_complete');
      const refObj = (params.ref && typeof params.ref === 'object' ? params.ref : {}) as {
        type?: string;
        name?: string;
        uri?: string;
      };
      const argObj = (params.argument && typeof params.argument === 'object' ? params.argument : {}) as {
        name?: string;
        value?: string;
      };
      const argName = String(argObj.name || '').trim().toLowerCase();
      const prefix = String(argObj.value || '').trim().toLowerCase();
      let candidates: string[] = [];

      if (argName === 'room') {
        candidates = refObj.type === 'ref/prompt' ? [...LIVE_ROOM_IDS, 'all'] : [...LIVE_ROOM_IDS];
      } else if (argName === 'area') {
        candidates = [...DOSSIER_AREAS];
      } else if (argName === 'suite') {
        candidates = [...Object.keys(LAB_SUITE_CONFIG), 'catalog'];
      } else if (argName === 'name') {
        candidates = [...DATASET_RESOURCE_NAMES];
      } else if (argName === 'repo') {
        candidates = [...ALLOWLISTED_REPO_IDS];
      } else if (argName === 'epoch') {
        candidates = ['1', '2', '3'];
      } else if (argName === 'focus') {
        candidates = ['all', 'quorum', 'co_anchors', 'advisories', 'defeaters', 'metal', 'forge'];
      } else if (argName === 'run_id') {
        candidates = ['latest'];
      } else if (argName === 'target' || argName === 'topic') {
        const tagsRes = await readJsonR2OrAsset<{ tags?: Array<Record<string, unknown>> | Record<string, unknown> }>(
          env,
          request,
          'head/tags.json',
          '/data/tags.json'
        );
        const rawTags = tagsRes.data?.tags;
        const ids = Array.isArray(rawTags)
          ? rawTags.map((t) => String(t.id || '')).filter(Boolean)
          : rawTags && typeof rawTags === 'object'
            ? Object.keys(rawTags)
            : [];
        candidates = [...ids, 'Landauer', 'PMP', 'ConstantTime', 'BusyBeaver', 'SourceCoding'];
      } else if (argName === 'query') {
        candidates = ['Hensen', 'g-2', 'mu(pi)', 'Rydberg', 'Kerr', 'DESI', 'Landauer'];
      } else if (argName === 'path') {
        candidates = ['TRUST.md', 'README.md', 'formalization.yaml', 'CITATION.cff', 'PhysProof.lean'];
      }

      const filtered = candidates.filter((c) => !prefix || c.toLowerCase().includes(prefix));
      const maxVals = 50;
      return {
        jsonrpc: '2.0',
        id,
        result: {
          completion: {
            values: filtered.slice(0, maxVals),
            total: filtered.length,
            hasMore: filtered.length > maxVals,
          },
        },
      };
    }
    return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  };

  const extraMcpHdrs = (): Record<string, string> => {
    const h: Record<string, string> = {
      'Cache-Control': 'no-store',
      'MCP-Protocol-Version': negotiatedHeaderProto,
    };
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
    pathname === '/server.json' ||
    pathname === '/.well-known/mcp.json' ||
    pathname === '/.well-known/api-catalog' ||
    pathname === '/.well-known/agent-skills/index.json' ||
    pathname === '/.well-known/agent-skills/physproof-inspector/SKILL.md' ||
    pathname === '/.well-known/agent.json' ||
    pathname === '/.well-known/agent-card.json' ||
    pathname === '/.well-known/search' ||
    pathname === '/.well-known/graph' ||
    pathname === '/ro-crate-metadata.json' ||
    pathname === '/datasets.json' ||
    pathname === '/changes.json' ||
    pathname === '/feed.xml' ||
    pathname === '/CITATION.cff' ||
    pathname === '/formalization.yaml' ||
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
      `# empirical validation omnibus, formally modelled RISC-V OS, and proof-to-silicon RTL.`,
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
      `#   Remote MCP (${MCP_TOOLS.length} tools):       https://mcp.physproof.thisness.us/ (or ${origin}/mcp)`,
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

  if (pathname === '/.well-known/mcp/server.json' || pathname === '/server.json') {
    return agentJsonResponse(
      {
        $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
        name: 'io.github.mischa-thisness/physproof-live',
        title: 'PhysProof Live Observatory (Read-Only MCP)',
        description:
          `Open, AI-welcoming read-only live MCP server (CC0-1.0 corpus · MIT stack · ai-train=yes) inspecting Lean 4 mathematical physics, raw Lean/Markdown sources, semantic graph cones & What-If purity simulator, prover-independent quorum & Plane-1 Noetheron co-anchor records (per-closure co_anchors currently [] pending attachment), formally modelled Silicon RTL & bare-metal metal/, formally modelled RISC-V OS (PhysProofOS), Layer 6.5 Forge, decoded PPLE v1 Engine, ${COUNTS.proofs_total} nanoda_lib kernel proofs, ${LAB_CARD_COUNT} #lab cards & exhibits across ${LAB_SUITE_COUNT} JSON lab suites (incl. sweep, gap, magic, ym & chain), ${COUNTS.citations} citations, RLVR corpus, Epistemic Chronicle, forever live feeds, and Cloudflare edge/agent telemetry.`,
        websiteUrl: 'https://physproof.thisness.us/',
        repository: {
          url: 'https://github.com/mischa-thisness/physproof-live',
          source: 'github',
        },
        version: '0.19.182',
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
          version: '0.19.182',
          description:
            `Open, AI-welcoming read-only live MCP server (CC0-1.0 corpus · MIT stack · ai-train=yes) inspecting Lean 4 mathematical physics, raw Lean/Markdown sources, semantic graph cones & What-If purity simulator, prover-independent quorum & Plane-1 Noetheron co-anchor records (per-closure co_anchors currently [] pending attachment), formally modelled Silicon RTL & bare-metal metal/, RISC-V OS, Layer 6.5 Forge, decoded PPLE v1 Engine, ${COUNTS.proofs_total} nanoda_lib/con-ron proofs, ${LAB_CARD_COUNT} #lab cards & exhibits across ${LAB_SUITE_COUNT} JSON lab suites (incl. sweep, gap, magic, ym & chain), ${COUNTS.citations} locked citations, RLVR JSONL corpus, Epistemic Chronicle, forever Live Feeds, and Cloudflare edge/agent telemetry.`,
          websiteUrl: `${origin}/`,
        },
        transport: {
          type: 'streamable-http',
          endpoint: `${origin}/mcp`,
          alternateEndpoint: 'https://mcp.physproof.thisness.us/',
          stateless: true,
        },
        authentication: { type: 'none', readOnly: true },
        capabilities: { tools: true, resources: true, resourceTemplates: true, prompts: true, completions: true },
        rooms: LIVE_ROOM_REGISTRY.map((r) => ({ ...r, view_url: `${origin}${r.hash_route}` })),
        tools: MCP_TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, readOnly: true })),
        resources: MCP_RESOURCES,
        resourceTemplates: MCP_RESOURCE_TEMPLATES,
        prompts: MCP_PROMPTS,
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
            { href: `${origin}/epistemic-manifest.json`, type: 'application/json', title: 'Prover-Independent Epistemic Manifest (in-toto v1.2 / SLSA v1.2)' },
            { href: `${origin}/ro-crate-metadata.json`, type: 'application/ld+json', title: 'RO-Crate 1.2 Scientific Provenance Metadata' },
            { href: `${origin}/datasets.json`, type: 'application/ld+json', title: 'Schema.org DataCatalog & Open-Science Dataset Index' },
            { href: `${origin}/rlvr-dossiers.jsonl`, type: 'application/x-ndjson', title: 'RLVR Formal-Physics Training Corpus (JSONL; CC0-1.0 or Apache-2.0 per row)' },
            { href: `${origin}/soc.json`, type: 'application/json', title: 'Formally Modelled Silicon RTL Manifest (PhysProofSoC)' },
            { href: `${origin}/metal-status.json`, type: 'application/json', title: 'Consolidated Bare-Metal Workbench Manifest (physproof-system/metal/)' },
            { href: `${origin}/noetheron-fixtures.json`, type: 'application/json', title: 'Noetheron Plane-1 Binary Parity & Negative-Control Fixtures' },
            { href: `${origin}/lean-os.json`, type: 'application/json', title: 'Formally Modelled RISC-V OS Manifest (PhysProofOS)' },
            { href: `${origin}/forge-status.json`, type: 'application/json', title: 'Layer 6.5 PhysProof Forge Status, Guards & Campaigns' },
            { href: `${origin}/bench-v1.json`, type: 'application/json', title: 'PhysProof-Bench Anti-Goodhart 3-Axis AI-for-Physics Arena Leaderboard' },
            { href: `${origin}/engine.json`, type: 'application/json', title: 'Decoded PPLE v1 Autonomous Synthesis Engine & Autophysis OED JSON' },
            { href: `${origin}/control-cert.json`, type: 'application/json', title: 'Track 5B Verified Neural ZOH Duffing Control Certificate' },
            { href: `${origin}/phase2-controllers.json`, type: 'application/json', title: 'Phase-2 5-System RV64IM Neural/Quantum Control Bundle' },
            { href: `${origin}/splitk-empirical.json`, type: 'application/json', title: 'Split-K Empirical Verification Benchmarks' },
            { href: `${origin}/tours.json`, type: 'application/json', title: 'Guided Unification Curriculum Tours' },
            { href: `${origin}/lab.json`, type: 'application/json', title: 'Track 3 v1 E4 Raw-Data Experimental Verification Manifest (Hensen 2015)' },
            { href: `${origin}/lab-pi.json`, type: 'application/json', title: 'The π Lab Manifest (μ(π)=2, Stoneham, BBP & Normality Barrier)' },
            { href: `${origin}/lab-omnibus.json`, type: 'application/json', title: `Empirical Validation Omnibus (${COUNTS.predictions} Predictions & ${COUNTS.refutations} Formal Refutations)` },
            { href: `${origin}/lab-zeta.json`, type: 'application/json', title: 'Zeta, Quantum Chaos & Multipartite Entanglement Lab Manifest' },
            { href: `${origin}/lab-silicon.json`, type: 'application/json', title: 'Formally Modelled Silicon & Zero-Axiom Archaeology Lab Manifest' },
            { href: `${origin}/lab-quest.json`, type: 'application/json', title: 'Empirical Grounding Quest Split-Kernel Expedition Manifest' },
            { href: `${origin}/lab-sweep.json`, type: 'application/json', title: 'GPU Sweep Results (#lab/sweep)' },
            { href: `${origin}/lab-campaigns.json`, type: 'application/json', title: 'Empirical Grounding Campaigns & Measure Bridges Manifest' },
            { href: `${origin}/lab-v2.json`, type: 'application/json', title: 'Experimental Verification Multi-Lab v2 Index' },
            { href: `${origin}/lab-magic.json`, type: 'application/json', title: 'Quantum Contextuality & Pure-Peano CIC_0 Farkas Lab Manifest' },
            { href: `${origin}/lab-ym.json`, type: 'application/json', title: 'Constructive Yang-Mills, FMS Higgs & 3D Singer-Gribov Lab Manifest' },
            { href: `${origin}/lab-chain.json`, type: 'application/json', title: 'Information to Einstein Equation Chain Map (#lab/chain)' },
            { href: `${origin}/exhibits.json`, type: 'application/json', title: 'Curated Observatory Exhibits' },
            { href: `${origin}/proofs.json`, type: 'application/json', title: `${COUNTS.proofs_total} nanoda_lib + con-ron Kernel Proof Closures` },
            { href: `${origin}/proof-checks.json`, type: 'application/json', title: 'Per-Proof 3-Checker (nanoda_lib, con-ron, con-leche) SHA-256 Attestations' },
            { href: `${origin}/counts.json`, type: 'application/json', title: 'Single-Source Observatory Counts Snapshot' },
            { href: `${origin}/build-profile.json`, type: 'application/json', title: 'Per-Module Lean Compiler Build Profile' },
            { href: `${origin}/live-stories.json`, type: 'application/json', title: 'Curated TOP Live Feed Stories' },
            { href: `${origin}/live-journal.json`, type: 'application/json', title: 'Live Journal Feed Cards' },
            { href: `${origin}/live-pictures.json`, type: 'application/json', title: 'Module Picture Descriptions' },
            { href: `${origin}/tags.json`, type: 'application/json', title: 'PP-XXXX Tags & HeadlineScopeLedger' },
            { href: `${origin}/env-manifest.json`, type: 'application/json', title: 'Tier-2 Lean Environment Manifest & Semantic Edges' },
            { href: `${origin}/grad-frontier.json`, type: 'application/json', title: 'Zero-External Graduation Frontier' },
            { href: `${origin}/citation-lock.json`, type: 'application/json', title: `Locked Scientific Citations Provenance Ledger (${COUNTS.citations} entries)` },
            { href: `${origin}/chronicle.json`, type: 'application/json', title: 'Epistemic Chronicle & Verification Frontier' },
            { href: `${origin}/history.json`, type: 'application/json', title: 'Longitudinal Epistemic Health History' },
            { href: `${origin}/changes.json`, type: 'application/json', title: 'Structured Longitudinal Milestones & Metric Deltas' },
            { href: `${origin}/feed.xml`, type: 'application/atom+xml', title: 'Epistemic Chronicle Atom 1.0 Syndication Feed' },
            { href: `${origin}/CITATION.cff`, type: 'text/yaml', title: 'Canonical Citation File Format (CFF 1.2.0)' },
            { href: `${origin}/formalization.yaml`, type: 'text/yaml', title: 'Machine-Readable Formalization Provenance (v0.4)' },
            { href: `${origin}/.well-known/graph`, type: 'application/json', title: 'Surgical Semantic Dependency Graph Traversal & Shortest Path' },
            { href: `${origin}/?log=telemetry-summary`, type: 'application/json', title: 'Live Edge & Agent Telemetry Summary' },
            { href: `${origin}/?log=live&room=main&limit=50`, type: 'application/json', title: 'Forever Live Thought-Trace & Build Feed' },
            { href: `${origin}/?log=live&room=main&format=sse`, type: 'text/event-stream', title: 'Live Forever Thought-Trace SSE Stream' },
            { href: `${origin}/?log=archive`, type: 'application/json', title: 'Immutable R2 CRC32 Archive Manifests' },
            { href: `${origin}/.well-known/search`, type: 'text/markdown', title: 'Unified Live Search for Agents' },
            { href: `${origin}/mcp`, type: 'application/json', title: `Stateless Read-Only Remote MCP Server (${MCP_TOOLS.length} tools, ${MCP_RESOURCES.length} resources, ${MCP_RESOURCE_TEMPLATES.length} URI templates, ${MCP_PROMPTS.length} prompts)` },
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
              `Read-only inspection of PhysProof Live: Lean 4 corpus & Trust Surface, semantic graph cones & What-If purity simulator, prover-independent quorum & Plane-1 Noetheron co-anchor records, formally modelled Silicon RTL & bare-metal metal/, formally modelled RISC-V OS, Layer 6.5 Forge, decoded PPLE v1 Engine, ${COUNTS.proofs_total} nanoda_lib proofs, ${LAB_CARD_COUNT} #lab cards & exhibits across ${LAB_SUITE_COUNT} JSON lab suites (incl. sweep, gap, magic, ym & chain), ${COUNTS.citations} citations, RLVR corpus, Epistemic Chronicle, live SSE/WS feeds, and Cloudflare edge telemetry.`,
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
          `Read-only live formal verification observatory exposing Lean 4 mathematical physics, semantic graph traversal & What-If purity simulator, prover-independent quorum & Plane-1 Noetheron co-anchor records, formally modelled Silicon RTL & bare-metal metal/, formally modelled RISC-V OS, Layer 6.5 Forge, decoded PPLE v1 Engine, ${COUNTS.proofs_total} nanoda_lib/con-ron proofs, ${LAB_CARD_COUNT} #lab cards & exhibits across ${LAB_SUITE_COUNT} JSON lab suites (incl. sweep, gap, magic, ym & chain), ${COUNTS.citations} citations, RLVR corpus, Epistemic Chronicle, forever live feeds, and Cloudflare edge/agent telemetry.`,
        url: `${origin}/`,
        version: '0.19.182',
        documentationUrl: `${origin}/llms-full.txt`,
        capabilities: {
          streaming: true,
          pushNotifications: false,
          stateTransitionHistory: true,
          readOnly: true,
        },
        defaultInputModes: ['application/json', 'text/plain'],
        defaultOutputModes: ['application/json', 'application/ld+json', 'text/markdown', 'text/event-stream', 'application/x-ndjson', 'application/atom+xml'],
        interfaces: [
          { protocol: 'mcp', transport: 'streamable-http', url: `${origin}/mcp` },
          { protocol: 'sse', url: `${origin}/?log=live&room=main&format=sse` },
          { protocol: 'openapi', url: `${origin}/openapi.json` },
          { protocol: 'atom', url: `${origin}/feed.xml` },
          { protocol: 'websocket', url: 'wss://physproof.thisness.us/?ch=live&room=main' },
        ],
        skills: MCP_TOOLS.map((t) => ({ id: t.name, name: t.title, description: t.description })),
      },
      200,
      { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' }
    );
  }

  if (pathname === '/.well-known/graph') {
    const mod = (url.searchParams.get('module') || url.searchParams.get('m') || '').trim();
    const dirRaw = (url.searchParams.get('direction') || 'both').trim().toLowerCase();
    const dir = (dirRaw === 'upstream' || dirRaw === 'downstream' || dirRaw === 'both' ? dirRaw : 'both') as
      | 'upstream'
      | 'downstream'
      | 'both';
    const depth = parseInt(url.searchParams.get('depth') || '1', 10);
    const limit = parseInt(url.searchParams.get('limit') || '50', 10);
    const pathTo = (url.searchParams.get('path_to') || '').trim();
    const whatifClearRaw = (url.searchParams.get('whatif_clear') || '').trim();
    const rankWhatif = url.searchParams.get('rank_whatif') === '1' || url.searchParams.get('rank_whatif') === 'true';
    const debtModeRaw = (url.searchParams.get('debt_mode') || 'all').trim().toLowerCase();
    const debtMode = (debtModeRaw === 'sorry' || debtModeRaw === 'axiom' ? debtModeRaw : 'all') as 'all' | 'sorry' | 'axiom';
    if (!mod && (whatifClearRaw || rankWhatif)) {
      const clearMods = whatifClearRaw ? whatifClearRaw.split(',').map((s) => s.trim()).filter(Boolean) : [];
      if (clearMods.length > WHATIF_MAX_CLEAR) {
        return agentJsonResponse(
          { error: 'too_many_whatif_modules', given: clearMods.length, max: WHATIF_MAX_CLEAR },
          400,
          { 'Cache-Control': 'no-store' }
        );
      }
      const sim = await runWhatIfPuritySimulation(request, env, {
        clear_modules: clearMods,
        debt_mode: debtMode,
        rank_marginal: rankWhatif,
        limit: Number.isFinite(limit) ? limit : 25,
      });
      return agentJsonResponse(sim, sim.available ? 200 : 503, {
        'Cache-Control': 'public, max-age=60, stale-while-revalidate=600',
      });
    }
    if (!mod) {
      return agentJsonResponse(
        {
          endpoint: `${origin}/.well-known/graph`,
          usage: `${origin}/.well-known/graph?module=<LeanModule>&direction=upstream|downstream|both&depth=1|2[&path_to=<TargetModule>&limit=50]`,
          whatif_usage: `${origin}/.well-known/graph?whatif_clear=<ModA,ModB>&debt_mode=all|sorry|axiom&rank_whatif=1`,
          example: `${origin}/.well-known/graph?module=PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge&direction=both&depth=1`,
        },
        200,
        { 'Cache-Control': 'public, max-age=60' }
      );
    }
    const res = await runGraphNeighborhoodQuery(request, env, {
      module: mod,
      direction: dir,
      depth: Number.isFinite(depth) ? depth : 1,
      path_to: pathTo || undefined,
      limit: Number.isFinite(limit) ? limit : 50,
    });
    return agentJsonResponse(res, res.found ? 200 : 404, {
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=600',
    });
  }

  if (pathname === '/ro-crate-metadata.json') {
    const crate = await buildRoCrateDocument(request, env);
    return new Response(JSON.stringify(crate, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/ld+json; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  if (pathname === '/datasets.json') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return agentJsonResponse(
        { error: 'method_not_allowed', allow: 'GET, HEAD, OPTIONS' },
        405,
        { Allow: 'GET, HEAD, OPTIONS', 'Cache-Control': 'no-store' }
      );
    }
    const cat = await buildDatasetsCatalog(request, env);
    const body = JSON.stringify(cat, null, 2);
    const etag = await computeDatasetsEtag(body);
    const dateModified = typeof cat.dateModified === 'string' ? cat.dateModified : null;
    const headers: Record<string, string> = {
      'Content-Type': 'application/ld+json; charset=utf-8',
      'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
      ETag: etag,
      ...(dateModified ? { 'Last-Modified': new Date(dateModified).toUTCString() } : {}),
      Link: DISCOVERY_LINKS.join(', '),
      'Content-Signal': CONTENT_SIGNAL_HEADER,
      'TDM-Reservation': TDM_RESERVATION_HEADER,
      'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
      ...SECURITY_HEADERS,
      ...READONLY_CORS_HEADERS,
    };
    if (matchesIfNoneMatch(request, etag)) {
      return new Response(null, { status: 304, headers });
    }
    return new Response(request.method === 'HEAD' ? null : body, {
      status: 200,
      headers,
    });
  }

  if (pathname === '/changes.json') {
    const since = url.searchParams.get('since') || '';
    const lim = parseInt(url.searchParams.get('limit') || '25', 10);
    const snap = await buildChangesSnapshot(request, env, {
      since,
      limit: Number.isFinite(lim) ? lim : 25,
    });
    return agentJsonResponse(snap, 200, {
      'Cache-Control': 'public, max-age=60, stale-while-revalidate=600',
    });
  }

  if (pathname === '/feed.xml') {
    const xml = await renderChronicleAtomFeed(request, env);
    return new Response(xml, {
      status: 200,
      headers: {
        'Content-Type': 'application/atom+xml; charset=utf-8',
        'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  if (pathname === '/CITATION.cff') {
    const repoArg = (url.searchParams.get('repo') || 'physproof').trim().toLowerCase();
    const safeRepo =
      repoArg === 'system' || repoArg === 'forge' || repoArg === 'live'
        ? repoArg
        : 'physproof';
    const fetched = await fetchAllowlistedSource({
      rawPath: 'CITATION.cff',
      repoParam: safeRepo,
      userAgent: 'physproof-live/0.19.182 (+https://physproof.thisness.us)',
    });
    const text = fetched.ok
      ? fetched.content
      : (FALLBACK_CITATION_CFF_BY_REPO[safeRepo] || FALLBACK_CITATION_CFF);
    return new Response(text, {
      status: 200,
      headers: {
        'Content-Type': 'text/yaml; charset=utf-8',
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
        'X-Corpus-Source': fetched.ok ? 'github' : 'fallback',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  if (pathname === '/formalization.yaml') {
    const repoArg = (url.searchParams.get('repo') || 'physproof').trim().toLowerCase();
    const safeRepo = repoArg === 'system' ? 'system' : 'physproof';
    const fetched = await fetchAllowlistedSource({
      rawPath: 'formalization.yaml',
      repoParam: safeRepo,
      userAgent: 'physproof-live/0.19.182 (+https://physproof.thisness.us)',
    });
    if (!fetched.ok) {
      return agentJsonResponse({ error: fetched.error, repo: safeRepo, path: 'formalization.yaml' }, fetched.status, {
        'Cache-Control': 'public, max-age=60',
      });
    }
    return new Response(fetched.content, {
      status: 200,
      headers: {
        'Content-Type': 'text/yaml; charset=utf-8',
        'Cache-Control': 'public, max-age=1800, stale-while-revalidate=86400',
        'X-Corpus-Source': 'github',
        'Content-Signal': CONTENT_SIGNAL_HEADER,
        'TDM-Reservation': TDM_RESERVATION_HEADER,
        'X-Robots-Tag': X_ROBOTS_TAG_HEADER,
        ...SECURITY_HEADERS,
        ...READONLY_CORS_HEADERS,
      },
    });
  }

  if (pathname === '/.well-known/search') {
    const q = url.searchParams.get('q') || url.searchParams.get('query') || '';
    const lim = parseInt(url.searchParams.get('limit') || '12', 10);
    const includeVendor = url.searchParams.get('include_vendor') === '1' || url.searchParams.get('include_vendor') === 'true';
    const wantsJson =
      url.searchParams.get('format') === 'json' ||
      parseAcceptQuality(request.headers.get('Accept') || '', 'application/json') >
        parseAcceptQuality(request.headers.get('Accept') || '', 'text/markdown');
    if (!q.trim()) {
      if (wantsJson) {
        return agentJsonResponse(
          {
            endpoint: `${origin}/.well-known/search`,
            usage: `${origin}/.well-known/search?q=<keywords>&limit=12[&include_vendor=1]`,
            layers: ['lean-module', 'vendor-module', 'doc', 'paper', 'lean-tag', 'lean-scope', 'kernel-proof', 'silicon-rtl', 'silicon-mutant', 'riscv-os', 'chronicle', 'lab-omnibus', 'lab-pi', 'lab-zeta', 'lab-silicon', 'lab-quest', 'lab-bell', 'lab-sweep', 'lab-magic', 'lab-ym', 'lab-chain', 'exhibit', 'tour', 'lab-card', 'metal', 'forge', 'live-feed'],
          },
          200,
          { 'Cache-Control': 'public, max-age=60', Vary: 'Accept' }
        );
      }
      return agentMarkdownResponse(
        `# PhysProof Live Search\n\nQuery across Lean modules, tags/scopes, ${COUNTS.proofs_total} kernel proofs, Labs, Exhibits, Tours, Preprints, Silicon RTL, RISC-V OS, Epistemic Chronicle, and live feeds (add \`&include_vendor=1\` to search vendored modules):\n\n\`GET ${origin}/.well-known/search?q=Landauer&limit=10\`\n`,
        200,
        { 'Cache-Control': 'public, max-age=60', Vary: 'Accept' }
      );
    }
    const res = await runUnifiedAgentSearch(request, env, q, Number.isFinite(lim) ? lim : 12, includeVendor);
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
          version: '0.19.182',
          description:
            'Open, AI-welcoming read-only live data, Lean 4 source proxy, telemetry, forever append-only feeds (JSON/NDJSON/SSE), formally modelled Silicon RTL, formally modelled RISC-V OS, Track 3/5/Pi/Zeta labs, and Lean 4 mathematical physics corpus APIs for PhysProof Live (CC0-1.0 / MIT · ai-train=yes · TDM-Reservation: 0).',
          license: { name: 'MIT / CC0-1.0' },
        },
        servers: [{ url: origin }],
        paths: {
          '/': {
            get: {
              summary: 'Root app (HTML), live multi-layer agent briefing (Accept: text/markdown | application/json), raw Lean/Markdown source proxy (?src=...), or forever log query (?log=...)',
              parameters: [
                { name: 'src', in: 'query', schema: { type: 'string' }, description: 'Repo-relative path to read raw Lean 4, Verilog, Rust, Markdown, or YAML source' },
                { name: 'repo', in: 'query', schema: { type: 'string', enum: [...ALLOWLISTED_REPO_IDS] } },
                { name: 'sha', in: 'query', schema: { type: 'string' } },
                { name: 'log', in: 'query', schema: { type: 'string', enum: ['status', 'telemetry-summary', 'live', 'telemetry', 'sessions', 'visits', 'builds', 'archive'] } },
                { name: 'room', in: 'query', schema: { type: 'string', enum: ['main', 'lean-os', 'soc', 'lab', 'control', 'engine'] } },
                { name: 'format', in: 'query', schema: { type: 'string', enum: ['json', 'ndjson', 'sse', 'md'] } },
                { name: 'limit', in: 'query', schema: { type: 'integer' } },
                { name: 'after_seq', in: 'query', schema: { type: 'integer' } },
                { name: 'before_seq', in: 'query', schema: { type: 'integer' } },
                { name: 'kind', in: 'query', schema: { type: 'string', enum: ['thinking', 'tool', 'lean', 'status', 'dispatch'] } },
                { name: 'module', in: 'query', schema: { type: 'string' }, description: 'Lean module prefix filter for log=live' },
                { name: 'q', in: 'query', schema: { type: 'string' }, description: 'Case-insensitive substring filter for log=live' },
                { name: 'since_ts', in: 'query', schema: { type: 'integer' }, description: 'Epoch-ms lower timestamp filter for log=live' },
                { name: 'follow', in: 'query', schema: { type: 'integer', enum: [0, 1] } },
              ],
              responses: { '200': { description: 'HTML, Markdown briefing, JSON, source payload, SSE stream, or streaming NDJSON' } },
            },
          },
          '/ai.txt': { get: { summary: 'Explicit AI, crawler, spider & LLM training welcome policy (Allow: *)', responses: { '200': { description: 'Plain-text AI welcome policy' } } } },
          '/.well-known/tdmrep.json': { get: { summary: 'W3C TDM Reservation Protocol opt-in (tdm-reservation: 0)', responses: { '200': { description: 'JSON TDMRep manifest' } } } },
          '/llms-full.txt': { get: { summary: `Live edge-rendered complete single-GET Markdown/text dossier across all layers (Lean tags/scopes, ${COUNTS.proofs_total} proofs, Silicon, OS, Control, all Empirical/Pi/Zeta Labs, ${DOSSIER_AREAS.length} Area Dossiers, Chronicle, Live Status & Telemetry)`, responses: { '200': { description: 'Complete text/plain dossier' } } } },
          '/meta.json': { get: { summary: 'Live Lean corpus metadata, stats, areas, and lexer-verified trust_surface', responses: { '200': { description: 'JSON metadata' } } } },
          '/counts.json': { get: { summary: 'Single-source observatory counts snapshot', responses: { '200': { description: 'JSON counts' } } } },
          '/build-profile.json': { get: { summary: 'Per-module Lean compiler elaboration/kernel build profile', responses: { '200': { description: 'JSON build profile' } } } },
          '/vendor.bin': { get: { summary: 'Compact PPL3 binary index of vendored Mathlib/TauCeti/OAI modules', responses: { '200': { description: 'Binary PPL3 vendor index' } } } },
          '/epistemic-manifest.json': { get: { summary: 'Prover-independent in-toto v1.2 / SLSA v1.2 epistemic manifest (nanoda_lib/con-ron/con-leche quorum, Plane-1 Noetheron co-anchor records [per-closure co_anchors currently [] pending attachment], advisories, defeaters)', responses: { '200': { description: 'JSON epistemic manifest' } } } },
          '/ro-crate-metadata.json': { get: { summary: 'RO-Crate 1.2 scientific provenance JSON-LD metadata', responses: { '200': { description: 'JSON-LD RO-Crate metadata' } } } },
          '/datasets.json': { get: { summary: 'Schema.org DataCatalog indexing all CC0-1.0 / Apache-2.0 / MIT datasets (RLVR JSONL, dossiers, proofs, labs)', responses: { '200': { description: 'JSON-LD DataCatalog' } } } },
          '/rlvr-dossiers.jsonl': { get: { summary: 'RLVR formal-physics dossier training corpus (NDJSON); license_signal gives the licence of each row: CC0-1.0 or Apache-2.0 (attribution required)', responses: { '200': { description: 'NDJSON RLVR training records' } } } },
          '/tags.json': { get: { summary: 'Permanent PP-XXXX tags, HeadlineScopeLedger, PermanentSorryRegistry & references.bib', responses: { '200': { description: 'JSON tags manifest' } } } },
          '/env-manifest.json': { get: { summary: 'Tier-2 compiler-generated Lean environment manifest, AST hashes & semanticEdges', responses: { '200': { description: 'JSON env manifest' } } } },
          '/grad-frontier.json': { get: { summary: 'Zero-external / zero-Mathlib graduation frontier & dependency blockers', responses: { '200': { description: 'JSON graduation frontier' } } } },
          '/citation-lock.json': { get: { summary: `${COUNTS.citations} locked scientific citations & BibTeX-to-canonical provenance ledger`, responses: { '200': { description: 'JSON citation lock' } } } },
          '/dossier-{area}.json': {
            get: {
              summary: `Per-area Layer-2/3 Lean module dossier shard (${DOSSIER_AREAS.length} areas)`,
              parameters: [{ name: 'area', in: 'path', required: true, schema: { type: 'string', enum: [...DOSSIER_AREAS] } }],
              responses: { '200': { description: 'JSON dossier shard' } },
            },
          },
          '/plain-{area}.json': {
            get: {
              summary: 'Per-area plain-English plain & goal module descriptions shard',
              parameters: [{ name: 'area', in: 'path', required: true, schema: { type: 'string', enum: [...DOSSIER_AREAS] } }],
              responses: { '200': { description: 'JSON plain-English module texts shard' } },
            },
          },
          '/proofs.json': { get: { summary: `${COUNTS.proofs_total} curated lean4export v3.1.0 proof closures manifest verified by nanoda_lib + con-ron`, responses: { '200': { description: 'JSON proofs manifest' } } } },
          '/proof-checks.json': { get: { summary: 'Per-proof 3-checker (nanoda_lib, con-ron, con-leche) SHA-256 verification verdicts', responses: { '200': { description: 'JSON proof checks record' } } } },
          '/lean-os.json': { get: { summary: 'Verified RISC-V rv64gc OS ROMs (9 Wasm / 10 ledger / 12 QEMU), QEMU UART outputs & security theorems', responses: { '200': { description: 'JSON OS manifest' } } } },
          '/soc.json': { get: { summary: 'Formally Modelled Silicon RTL & pure-CIC_0 CMOS0 manifest (65 SoC & integration + 111 Cmos0 + 23 CmosBridge theorems, 21/21 mutants, 11/11 yosys equiv, ECP5 PPA, 15-entry SiliconScopeLedger SOC-001..SOC-015)', responses: { '200': { description: 'JSON SoC manifest' } } } },
          '/metal-status.json': { get: { summary: 'Consolidated physproof-system/metal/ bare-metal enclave workbench manifest (zero-dep Rust crates, RV64GC E1 vs x86_64/AArch64 E0)', responses: { '200': { description: 'JSON metal workbench status' } } } },
          '/noetheron-fixtures.json': { get: { summary: 'Noetheron Plane-1 binary parity & negative-control verification fixtures', responses: { '200': { description: 'JSON Noetheron fixtures' } } } },
          '/forge-status.json': { get: { summary: 'Layer 6.5 physproof-forge status manifest (kernel_authority == 0, Gate-0 guards, mutation kill rates, stdlib tests, campaigns)', responses: { '200': { description: 'JSON Forge status' } } } },
          '/bench-v1.json': { get: { summary: 'PhysProof-Bench Anti-Goodhart 3-Axis AI-for-Physics Arena leaderboard (Kernel Purity, Blind 3-Mode /lean-audit, Dual-Kernel nanoda_lib + noetheron.wasm, planted fake-green traps)', responses: { '200': { description: 'JSON PhysProof-Bench v1 arena manifest' } } } },
          '/engine.json': {
            get: {
              summary: 'Edge-decoded JSON projection of attested PPLE v1 engine.bin (+ optional epoch shard nodes)',
              parameters: [
                { name: 'epoch', in: 'query', schema: { type: 'integer' } },
                { name: 'trust_tier', in: 'query', schema: { type: 'string', enum: ['all', 'class_a_kernel_verified', 'class_c_empirical_unverified_by_kernel', 'unverified_in_flight'] } },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
              ],
              responses: { '200': { description: 'Decoded PPLE v1 JSON' } },
            },
          },
          '/control-cert.json': { get: { summary: 'Track 5B Q4.11 Neural ZOH Duffing control certificate (592 cells, SHA-256 verified)', responses: { '200': { description: 'JSON control certificate' } } } },
          '/phase2-controllers.json': { get: { summary: 'Phase-2 5-system RV64IM .pcbm/VMP1 controller bundle (quadrotor6d, symplectic4d, lindblad2q4d, acrobot_hybrid4d, toffoli3q6d)', responses: { '200': { description: 'JSON Phase-2 controllers bundle' } } } },
          '/engine-r7.json': { get: { summary: 'ENGINE round 7: statements sent back and why, and the blind paired test of looking things up (computed, not proved)', responses: { '200': { description: 'JSON round 7 receipt' } } } },
          '/splitk-empirical.json': { get: { summary: 'Split-K empirical hardware verification benchmarks (Class-C diagnostic)', responses: { '200': { description: 'JSON Split-K empirical benchmarks' } } } },
          '/tours.json': { get: { summary: 'Guided unification curriculum tours', responses: { '200': { description: 'JSON curriculum tours' } } } },
          '/exhibits.json': { get: { summary: 'Curated observatory exhibits', responses: { '200': { description: 'JSON observatory exhibits' } } } },
          '/lab.json': { get: { summary: 'Track 3 v1 E4 raw-data experimental verification manifest (Hensen 2015 8 published Fig. 4a counts, zero-4TU CC0 boundary, 3-state Causal Firewall)', responses: { '200': { description: 'JSON E4 lab manifest' } } } },
          '/lab-pi.json': { get: { summary: 'The π Lab forever append-only manifest (μ(π)=2, Stoneham, BBP, Hot-Spot & Borel normality counter-barrier)', responses: { '200': { description: 'JSON π lab manifest' } } } },
          '/lab-omnibus.json': { get: { summary: `Empirical Validation Omnibus manifest (${COUNTS.predictions} predictions, ${COUNTS.refutations} formal refutations & ${COUNTS.bands} experimental bands)`, responses: { '200': { description: 'JSON empirical omnibus manifest' } } } },
          '/lab-zeta.json': { get: { summary: 'Zeta, Quantum Chaos & Multipartite Entanglement Lab manifest', responses: { '200': { description: 'JSON zeta lab manifest' } } } },
          '/lab-silicon.json': { get: { summary: 'Formally Modelled Silicon & Zero-Axiom Archaeology Lab manifest (#lab/silicon)', responses: { '200': { description: 'JSON silicon lab manifest' } } } },
          '/lab-quest.json': { get: { summary: 'Empirical Grounding Quest split-kernel expedition manifest', responses: { '200': { description: 'JSON quest lab manifest' } } } },
          '/lab-sweep.json': { get: { summary: 'Results of the finished GPU sweep (#lab/sweep — C2 Kerr, C4 FP64 Cosmology, C3a CERN Dimuon, CROWN-BaB, MDL)', responses: { '200': { description: 'JSON GPU sweep results' } } } },
          '/lab-magic.json': { get: { summary: 'Quantum Contextuality, Stabilizer Polytopes & Pure-Peano CIC_0 Farkas Lab manifest (#lab/magic)', responses: { '200': { description: 'JSON quantum magic lab manifest' } } } },
          '/lab-ym.json': { get: { summary: 'Constructive Yang-Mills Area Law, FMS Higgs, 3D Singer-Gribov & Pure-CIC_0 Lab manifest (#lab/ym)', responses: { '200': { description: 'JSON Yang-Mills & Gribov lab manifest' } } } },
          '/lab-chain.json': { get: { summary: 'Information to Einstein Equation Link-by-Link Chain Map (#lab/chain)', responses: { '200': { description: 'JSON chain map manifest' } } } },
          '/lab-campaigns.json': { get: { summary: 'Colab-GPU Empirical Grounding Campaigns & 4 Measure Bridges manifest', responses: { '200': { description: 'JSON campaigns manifest' } } } },
          '/lab-v2.json': { get: { summary: 'Experimental Verification Multi-Lab v2 master index', responses: { '200': { description: 'JSON lab-v2 manifest' } } } },
          '/live-stories.json': { get: { summary: 'Curated TOP live feed stories in plain language', responses: { '200': { description: 'JSON live stories' } } } },
          '/live-journal.json': { get: { summary: 'Plain-language live feed cards derived from chronicle milestones', responses: { '200': { description: 'JSON live journal cards' } } } },
          '/live-pictures.json': { get: { summary: 'Module picture descriptions displayed in the live feed', responses: { '200': { description: 'JSON module pictures' } } } },
          ...Object.fromEntries(
            ALL_PAPERS.map((p) => [
              p.pdf,
              { get: { summary: `Preprint PDF: ${p.title} (CC BY 4.0, Zenodo DOI ${p.doi})`, responses: { '200': { description: 'PDF preprint' } } } },
            ])
          ),
          '/chronicle.json': { get: { summary: 'Compiler-verified Epistemic Chronicle & 4x5 E×B Verification Frontier', responses: { '200': { description: 'JSON chronicle' } } } },
          '/history.json': { get: { summary: 'Longitudinal Trust Debt Burn-Down & Physical Grounding history curves', responses: { '200': { description: 'JSON history' } } } },
          '/changes.json': {
            get: {
              summary: 'Structured longitudinal milestone diff & history metric deltas',
              parameters: [
                { name: 'since', in: 'query', schema: { type: 'string' }, description: 'ISO date prefix (YYYY-MM-DD) or commit SHA prefix' },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 25 } },
              ],
              responses: { '200': { description: 'JSON changes snapshot' } },
            },
          },
          '/feed.xml': { get: { summary: 'Atom 1.0 syndication feed of signed Epistemic Chronicle milestones', responses: { '200': { description: 'Atom 1.0 XML feed' } } } },
          '/CITATION.cff': {
            get: {
              summary: 'Canonical Citation File Format (CFF 1.2.0)',
              parameters: [{ name: 'repo', in: 'query', schema: { type: 'string', enum: ['physproof', 'system', 'forge', 'live'], default: 'physproof' } }],
              responses: { '200': { description: 'YAML CITATION.cff' } },
            },
          },
          '/formalization.yaml': {
            get: {
              summary: 'Machine-readable formalization provenance (v0.4)',
              parameters: [{ name: 'repo', in: 'query', schema: { type: 'string', enum: ['physproof', 'system'], default: 'physproof' } }],
              responses: { '200': { description: 'YAML formalization.yaml' } },
            },
          },
          '/.well-known/graph': {
            get: {
              summary: 'Surgical 1-2 hop semantic dependency graph traversal, shortest path, or What-If Transitive Purity simulation',
              parameters: [
                { name: 'module', in: 'query', schema: { type: 'string' } },
                { name: 'direction', in: 'query', schema: { type: 'string', enum: ['upstream', 'downstream', 'both'], default: 'both' } },
                { name: 'depth', in: 'query', schema: { type: 'integer', enum: [1, 2], default: 1 } },
                { name: 'path_to', in: 'query', schema: { type: 'string' } },
                { name: 'whatif_clear', in: 'query', schema: { type: 'string' }, description: `Comma-separated debt-root modules (at most ${WHATIF_MAX_CLEAR}) to hypothetically discharge in What-If purity simulation` },
                { name: 'debt_mode', in: 'query', schema: { type: 'string', enum: ['all', 'sorry', 'axiom'], default: 'all' } },
                { name: 'rank_whatif', in: 'query', schema: { type: 'integer', enum: [0, 1] } },
                { name: 'limit', in: 'query', schema: { type: 'integer', default: 50 } },
              ],
              responses: {
                '200': { description: 'JSON neighborhood, shortest path, or What-If purity simulation' },
                '400': { description: `More than ${WHATIF_MAX_CLEAR} modules in whatif_clear` },
              },
            },
          },
          '/.well-known/mcp/server.json': { get: { summary: 'Official MCP Registry 2025-12-11 server.json descriptor', responses: { '200': { description: 'MCP Registry server.json' } } } },
          '/.well-known/search': {
            get: {
              summary: 'Unified live search across Lean, Silicon, OS, Proofs, Labs, Exhibits, Tours, Preprints, Chronicle & Live Feeds',
              parameters: [
                { name: 'q', in: 'query', required: true, schema: { type: 'string' } },
                { name: 'include_vendor', in: 'query', schema: { type: 'integer', enum: [0, 1] } },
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
      `${origin}/counts.json`,
      `${origin}/build-profile.json`,
      `${origin}/epistemic-manifest.json`,
      `${origin}/ro-crate-metadata.json`,
      `${origin}/datasets.json`,
      `${origin}/rlvr-dossiers.jsonl`,
      `${origin}/tags.json`,
      `${origin}/env-manifest.json`,
      `${origin}/grad-frontier.json`,
      `${origin}/citation-lock.json`,
      `${origin}/proofs.json`,
      `${origin}/proof-checks.json`,
      `${origin}/soc.json`,
      `${origin}/metal-status.json`,
      `${origin}/noetheron-fixtures.json`,
      `${origin}/lean-os.json`,
      `${origin}/forge-status.json`,
      `${origin}/bench-v1.json`,
      `${origin}/engine.json`,
      `${origin}/control-cert.json`,
      `${origin}/phase2-controllers.json`,
      `${origin}/splitk-empirical.json`,
      `${origin}/engine-r7.json`,
      `${origin}/tours.json`,
      `${origin}/exhibits.json`,
      `${origin}/lab.json`,
      `${origin}/lab-pi.json`,
      `${origin}/lab-omnibus.json`,
      `${origin}/lab-zeta.json`,
      `${origin}/lab-silicon.json`,
      `${origin}/lab-quest.json`,
      `${origin}/lab-sweep.json`,
      `${origin}/lab-magic.json`,
      `${origin}/lab-ym.json`,
      `${origin}/lab-chain.json`,
      `${origin}/lab-campaigns.json`,
      `${origin}/lab-v2.json`,
      `${origin}/live-stories.json`,
      `${origin}/live-journal.json`,
      `${origin}/live-pictures.json`,
      ...ALL_PAPERS.map((p) => `${origin}${p.pdf}`),
      `${origin}/chronicle.json`,
      `${origin}/history.json`,
      `${origin}/changes.json`,
      `${origin}/feed.xml`,
      `${origin}/CITATION.cff`,
      `${origin}/formalization.yaml`,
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
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/pi-manifest.json', '/data/lab-pi.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab-omnibus.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, 'lab/zeta-manifest.json', '/data/lab-zeta.json'),
    readJsonR2OrAsset<Record<string, unknown>>(env, request, null, '/data/lab-quest.json'),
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
    const grade = String(asRecord(t.scope)?.grade || '').trim();
    const refs = Array.isArray(t.refs)
      ? (t.refs as Array<Record<string, unknown>>).slice(0, 4).map((r) => `${r.kind || ''} ${r.id || ''}`.trim()).join(', ')
      : '';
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

  // 3. Formally Modelled Silicon RTL (PhysProofSoC)
  const soc = (socRes.data || {}) as Record<string, unknown>;
  const socAx = (soc.axiom_audit || {}) as Record<string, unknown>;
  const socMut = (soc.mutant_kill_feed || {}) as Record<string, unknown>;
  const socEda = (soc.eda || {}) as Record<string, Record<string, unknown>>;
  const socLedger = Array.isArray(soc.silicon_scope_ledger) ? (soc.silicon_scope_ledger as Array<Record<string, unknown>>) : [];
  lines.push(`### 3. Formally Modelled Silicon RTL (\`PhysProofSoC\` ${soc.version || ''} · \`/soc.json\`)`);
  lines.push(
    `- **Kernel Theorems**: ${socAx.theorem_count ?? '?'} (passed=${socAx.passed ?? '?'}) · **Hardware Mutants Killed**: ${socMut.killed_count ?? '?'}/${socMut.total_count ?? '?'} · **Yosys Equiv**: ${socEda?.yosys_equiv?.status || '?'} · **Lattice ECP5**: ${socEda?.yosys_ecp5?.status || '?'}`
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

  // 4. Formally Modelled RISC-V OS (PhysProofOS)
  const os = (osRes.data || {}) as Record<string, unknown>;
  const roms = (os.roms || {}) as Record<string, Record<string, unknown>>;
  const secThms = Array.isArray(os.security_theorems) ? (os.security_theorems as Array<Record<string, unknown>>) : [];
  lines.push(`### 4. Verified RISC-V \`rv64gc\` OS (\`PhysProofOS\` · \`/lean-os.json\`)`);
  lines.push(
    `- **Stage**: ${os.stage || '?'} · **Lean**: ${os.lean_version || '?'} · **Sorrys**: ${os.sorrys ?? '?'} · **QEMU UART**: \`${String(os.qemu_stage3_uart || os.qemu_uart || '').trim()}\``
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
      lines.push(`  - \`${st.name || st.decl || '?'}\`${st.property ? ` — ${st.property}` : ''}`);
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
      `- **Trust & Causal Firewall**: \`causal_status=${labDoc.causal_status || 'RetrospectiveCanonical'}\` · \`heraldingFilterKernelChecked=${Boolean(tcb.heralding_filter_kernel_checked)}\` · \`nanoda_lib\` closure \`${prf.url || '/proof-hensen2015_e4.ndjson.gz'}\` (${prf.decls_checked ?? '?'} decls, axioms \`${Array.isArray(prf.expected_axioms) ? `[${prf.expected_axioms.join(', ')}]` : '?'}\`)`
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
        `- **Empirical Validation Omnibus (\`/lab-omnibus.json\`)**: ${oc.predictions ?? 178} registered predictions · ${oc.refutations ?? 83} formally refuted rival bounds · ${oc.bands ?? 45} certified bands`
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
    lines.push(`- **${ms.id || '?'}** (${ms.date_utc || '?'}) — ${ms.title || ''}${ms.summary ? `: ${ms.summary}` : ''}`);
  }
  lines.push(``);

  // 7. Complete Area Dossiers, Direct Lean 4 Source Access & LLM Ingestion Reference
  lines.push(`### 7. Complete Area Dossiers, Direct Lean 4 Source & LLM Ingestion Reference`);
  lines.push(
    `- **${DOSSIER_AREAS.length} Per-Area Lean 4 Module Dossier Shards** (full theorem statements, docstrings, tags & epistemic status): ${DOSSIER_AREAS.map((a) => `${origin}/dossier-${a}.json`).join(' · ')}`
  );
  lines.push(
    `- **Quorum, Metal, Forge, Engine, Frontier & RLVR Manifests**: \`${origin}/epistemic-manifest.json\` · \`${origin}/ro-crate-metadata.json\` · \`${origin}/datasets.json\` · \`${origin}/rlvr-dossiers.jsonl\` · \`${origin}/metal-status.json\` · \`${origin}/forge-status.json\` · \`${origin}/engine.json\` · \`${origin}/phase2-controllers.json\` · \`${origin}/grad-frontier.json\` · \`${origin}/citation-lock.json\` · \`${origin}/lab-sweep.json\` · \`${origin}/tours.json\` · \`${origin}/noetheron-fixtures.json\` · \`${origin}/changes.json\` · \`${origin}/feed.xml\` · \`${origin}/CITATION.cff\` · \`${origin}/formalization.yaml\` · \`${origin}/.well-known/graph\``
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
  lines.push(`- **Remote MCP (Streamable HTTP, ${MCP_TOOLS.length} tools + ${MCP_RESOURCES.length} resources + ${MCP_RESOURCE_TEMPLATES.length} URI templates + ${MCP_PROMPTS.length} prompts)**: \`https://mcp.physproof.thisness.us/\` or \`${origin}/mcp\``);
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
