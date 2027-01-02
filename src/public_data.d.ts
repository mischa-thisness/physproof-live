declare module '*counts_generated.js' {
  export const COUNTS: Readonly<{
    schema: string;
    version: string;
    toolchain: string;
    lean_version: string;
    lean_minor: string;
    proofs_total: number;
    proofs_physproof: number;
    proofs_system: number;
    proofs_zero_axioms: number;
    docs_indexed: number;
    predictions: number;
    refutations: number;
    bands: number;
    citations: number;
    citations_verified: number;
    citations_manual: number;
    citations_banned_control: number;
    glossary_terms: number;
    mcp_tools: number;
    mcp_resources: number;
    hensen_gz_bytes: number;
    hensen_raw_bytes: number;
    hensen_kb: string;
    hensen_decls: number;
    hensen_zero_axioms: boolean;
  }>;
}

declare module '*glossary_data.js' {
  export interface GlossarySource {
    label: string;
    target: string;
    repo?: string;
    relPath?: string;
  }
  export interface GlossaryDoc {
    label: string;
    repo?: string;
    path: string;
  }
  export interface GlossaryReceipt {
    label: string;
    repo?: string;
    target?: string;
    path?: string;
  }
  export interface GlossaryView {
    label: string;
    view: string;
    subTab?: string;
  }
  export interface GlossaryEntry {
    id: string;
    term: string;
    cat: string;
    aliases: string[];
    match: string[];
    tech: string;
    intuition: string;
    sources: GlossarySource[];
    docs: GlossaryDoc[];
    view: GlossaryView | null;
    layer: string;
    trustRing: string;
    eq: string;
    trap: string;
    prereqs: string[];
    next: string[];
    verifyProof: string;
    receipts: GlossaryReceipt[];
  }
  export interface GlossaryTrail {
    id: string;
    title: string;
    subtitle: string;
    stops: string[];
  }
  export const GLOSSARY_CATEGORIES: ReadonlyArray<{ id: string; label: string }>;
  export const GLOSSARY_TRAILS: ReadonlyArray<GlossaryTrail>;
  export const GLOSSARY_ENTRIES: ReadonlyArray<GlossaryEntry>;
  export function formatGlossaryProse(text: string, metrics?: Record<string, string | number> | null): string;
  export function glossaryMetrics(meta: Record<string, unknown> | null | undefined, proofs?: number): Record<string, string>;
  export function getGlossaryEntry(key: string): GlossaryEntry | null;
  export function searchGlossary(
    query?: string,
    cat?: string,
    opts?: { liveIds?: Set<string> | null; layer?: string; trustRing?: string }
  ): GlossaryEntry[];
}

declare module '*docs_data.js' {
  export interface DocItem {
    badge: string;
    kind: string;
    title: string;
    repo: string;
    path: string;
    paper?: {
      pdf: string;
      zip: string;
      doi: string;
      doiUrl: string;
      conceptDoi?: string;
      license?: string;
    } | null;
    panels?: string[];
  }
  export interface PanelDocsGroup {
    label: string;
    items: DocItem[];
  }
  export interface PanelDocsEntry {
    title: string;
    subtitle: string;
    groups: PanelDocsGroup[];
  }
  export const REPO_SLUG: Readonly<Record<string, string>>;
  export const TRUST_CONTRACTS: ReadonlyArray<DocItem>;
  export const PANEL_DOCS: Readonly<Record<string, PanelDocsEntry>>;
  export const ALL_DOCS: ReadonlyArray<DocItem>;
  export function lookupDocByToken(rawToken: string, ctxRepo?: string): DocItem | null;
  export function searchDocsCatalog(opts?: {
    q?: string;
    repo?: string;
    kind?: string;
    panel?: string;
    limit?: number;
  }): DocItem[];
}

declare module '*search_concepts.js' {
  export interface SearchQuerySlot {
    primary: string;
    compact: string;
    synonyms: string[];
    isPhrase: boolean;
  }
  export interface PreparedAgentSearchQuery {
    raw: string;
    normalized: string;
    slots: SearchQuerySlot[];
  }
  export function prepareAgentSearchQuery(rawQuery: string): PreparedAgentSearchQuery;
  export function scoreAgentText(hayRaw: string, prepared: PreparedAgentSearchQuery, titleBoostRaw?: string): number;
}

declare module '*lab_cards.js' {
  export const STATUS: Readonly<Record<string, readonly [string, string, string, string]>>;
  export const GRADE: Readonly<Record<string, string>>;
  export const THEMES: ReadonlyArray<readonly [string, readonly string[]]>;
  export const CARDS: Readonly<
    Record<string, readonly [string, string, string, string, string, string, Readonly<Record<string, string>>]>
  >;
  export const ALIASES: Readonly<Record<string, string>>;
  export function orderedThemes(pages?: ReadonlyArray<{ key: string }>): Array<readonly [string, readonly string[]]>;
}

declare module '*papers.js' {
  export interface ProjectPaper {
    title: string;
    subtitle: string;
    pdf: string;
    zip: string;
    doi: string;
    doiUrl: string;
    conceptDoi: string;
    docPath: string;
    state: string;
  }
  export const ALL_PAPERS: ReadonlyArray<ProjectPaper>;
  export const PAPER_PLACES: ReadonlyArray<string>;
  export function paperAt(place: string): (ProjectPaper & { why: string }) | null;
}

declare module '*pillars_popover.js' {
  export const PILLAR_CATALOG: ReadonlyArray<{ id: string; code: string; label: string }>;
  export const STACK_GRADES: ReadonlyArray<{ id: string; label: string; short: string; desc: string }>;
  export interface PillarSummaryEntry {
    id: string;
    code: string;
    label: string;
    tagCount: number;
    moduleCount: number;
    scopedCount: number;
    grades: Record<string, number>;
    gradeModules: Record<string, string[]>;
    modules: string[];
    verifyKeys: string[];
    verifyCount: number;
  }
  export interface PillarsSummaryResult {
    pillars: PillarSummaryEntry[];
    maxScoped: number;
    totalTags: number;
    totalScoped: number;
    totalProofs: number;
    totalGrades: Record<string, number>;
    gradeModules: Record<string, string[]>;
  }
  export function summarizePillars(tagsDoc: unknown, proofsDoc?: unknown): PillarsSummaryResult;
}
