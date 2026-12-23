/**
 * Edge SSR single-pass hydration for `public/index.html`.
 *
 * Decoupled from literal CSS class / title / attribute strings so UI refactors
 * (additive `data-ctrl`, provenance popover relocation, class updates) never
 * silently drop Zero-CLS SSR hydration across any of the 16 hydrated tokens.
 */

export interface MetaSsrShape {
  head_sha?: string;
  toolchain?: string;
  mathlib_rev?: string;
  stats?: {
    total_modules?: number;
    project_modules?: number;
    pure_pct?: number;
    trans_pure_pct?: number;
    trans_pure_modules?: number;
    tainted_modules?: number;
    total_sorrys?: number;
    total_custom_axioms?: number;
    guarded_modules?: number;
    native_decide_modules?: number;
    pillar_modules?: number;
    scoped_modules?: number;
    scope_headlines?: number;
    bib_entries?: number;
    areas?: number;
    max_depth?: number;
    max_blast?: number;
    total_loc?: number;
    total_decls?: number;
    total_theorems?: number;
    vendored_modules?: number;
  };
}

export const SSR_HYDRATE_IDS = [
  'head-sha',
  'toolchain',
  'mathlib-pin',
  'edge-pill',
  'stat-modules',
  'stat-pure',
  'stat-pure-sub',
  'stat-sorry',
  'stat-sorry-sub',
  'stat-axioms',
  'stat-axioms-sub',
  'stat-loc',
  'stat-decls',
  'stat-vendored',
  'stat-pillars',
  'stat-pillars-sub',
] as const;

export const SSR_TOKEN_RE =
  /href="\/app\.css"|href="\/app\.js"|src="\/app\.js"|id="(head-sha|toolchain|mathlib-pin|edge-pill|stat-modules|stat-pure|stat-pure-sub|stat-sorry|stat-sorry-sub|stat-axioms|stat-axioms-sub|stat-loc|stat-decls|stat-vendored|stat-pillars|stat-pillars-sub)"([^>]*)>[^<]*<|<!--PPL_BOOT-->/g;

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function fmtComma(n: number): string {
  return Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function fmtCompact(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n));
}

/** A figure that meta.json lacks shows as a dash, never as 0 or another default. */
function shown(n: number | undefined, fmt: (n: number) => string = fmtComma): string {
  return typeof n === 'number' ? fmt(n) : '—';
}

const fmtPct = (n: number): string => `${n.toFixed(1)}%`;

export type EdgeSsrKernel = (
  html: string,
  idValues: Record<string, string>,
  assetRev: string,
  bootScriptTag?: string
) => string | null;

let registeredEdgeSsrKernel: EdgeSsrKernel | null = null;

/** Register bare-metal `edge.wasm` `ssr_hydrate_html` kernel (invoked by `edge_wasm.ts` at Worker startup). */
export function registerEdgeSsrKernel(kernel: EdgeSsrKernel | null): void {
  registeredEdgeSsrKernel = kernel;
}

export function ssrInjectHeaderMetrics(
  html: string,
  metaRaw: unknown,
  colo: string,
  proto: string,
  assetRev: string,
  bootScriptTag?: string
): string {
  const m = (metaRaw || {}) as MetaSsrShape;
  const s = m.stats || {};
  const sha = m.head_sha ? escapeHtml(m.head_sha.slice(0, 10)) : '…';
  const tc = m.toolchain ? escapeHtml(m.toolchain.replace('leanprover/lean4:', 'lean ')) : 'lean4';
  const ml = m.mathlib_rev ? escapeHtml(`mathlib ${m.mathlib_rev.slice(0, 7)}`) : 'mathlib';
  const edgeLbl = escapeHtml(`${colo} · ${proto}`);
  const mods = shown(s.project_modules);
  const pureStr =
    typeof s.trans_pure_pct === 'number'
      ? `${shown(s.pure_pct, fmtPct)} / ${fmtPct(s.trans_pure_pct)}⊤`
      : shown(s.pure_pct, fmtPct);
  const sorryStr = shown(s.total_sorrys);
  const axStr = shown(s.total_custom_axioms);
  const locStr = shown(s.total_loc);
  const declsStr =
    typeof s.total_theorems === 'number' && s.total_theorems > 0
      ? `${fmtCompact(s.total_theorems)}t / ${shown(s.total_decls, fmtCompact)}`
      : shown(s.total_decls);
  const vendStr = shown(s.vendored_modules);
  const pilStr =
    typeof s.pillar_modules === 'number'
      ? `${fmtComma(s.pillar_modules)} PP · L${s.max_depth ?? '—'}`
      : `L${s.max_depth ?? '—'}`;
  const pureSub =
    typeof s.trans_pure_modules === 'number'
      ? `${fmtComma(s.trans_pure_modules)}/${mods} trans. pure`
      : 'local / transitive ⊤';
  const sorrySub =
    typeof s.tainted_modules === 'number'
      ? `${fmtComma(s.tainted_modules)} tainted · max ↓${shown(s.max_blast)}`
      : 'open proof debt';
  const axSub =
    typeof s.guarded_modules === 'number'
      ? `${fmtComma(s.guarded_modules)} guarded · ${s.native_decide_modules ?? '—'} !ND`
      : 'kernel-guarded · !ND';
  const pilSub =
    typeof s.scope_headlines === 'number' && s.scope_headlines > 0
      ? `${fmtComma(s.scope_headlines)} scoped · ${s.areas ?? '—'} areas`
      : typeof s.scoped_modules === 'number'
        ? `${fmtComma(s.scoped_modules)} scoped · ${s.areas ?? '—'} areas`
        : 'max depth · honest scope';

  const idValues: Record<string, string> = {
    'head-sha': sha,
    toolchain: tc,
    'mathlib-pin': ml,
    'edge-pill': edgeLbl,
    'stat-modules': mods,
    'stat-pure': pureStr,
    'stat-pure-sub': pureSub,
    'stat-sorry': sorryStr,
    'stat-sorry-sub': sorrySub,
    'stat-axioms': axStr,
    'stat-axioms-sub': axSub,
    'stat-loc': locStr,
    'stat-decls': declsStr,
    'stat-vendored': vendStr,
    'stat-pillars': pilStr,
    'stat-pillars-sub': pilSub,
  };

  if (registeredEdgeSsrKernel) {
    const wasmOut = registeredEdgeSsrKernel(html, idValues, assetRev, bootScriptTag);
    if (wasmOut !== null) return wasmOut;
  }

  return html.replace(SSR_TOKEN_RE, (match, id?: string, attrs?: string) => {
    if (id) return `id="${id}"${attrs ?? ''}>${idValues[id]}<`;
    if (match === 'href="/app.css"') return `href="/app.css?v=${assetRev}"`;
    if (match === 'href="/app.js"') return `href="/app.js?v=${assetRev}"`;
    if (match === 'src="/app.js"') return `src="/app.js?v=${assetRev}"`;
    if (match === '<!--PPL_BOOT-->' && bootScriptTag !== undefined) return bootScriptTag;
    return match;
  });
}
