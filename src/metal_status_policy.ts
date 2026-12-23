export interface MetalStatusIsa {
  id?: string;
  name?: string;
  maturity_stratum?: string;
  isolation_mode?: string;
  isolation?: string;
  privilege_transition?: string;
  rom_bytes?: number | null;
  status?: string;
}

export interface MetalStatusPayload {
  schema?: string;
  repo?: string;
  metal_subdir?: string;
  commit_sha?: string;
  crate_count?: number;
  external_deps?: number;
  isas?: MetalStatusIsa[];
  gates?: Record<string, string>;
}

export const ALLOWED_METAL_ISOLATION_MODES: ReadonlySet<string> = new Set([
  'hardware_pmp_qemu',
  'hardware_pmp_silicon',
  'hardware_stage2_qemu',
  'hardware_stage2_silicon',
  'prototype_unisolated',
]);

export const REFUTED_METAL_ISOLATION_RE =
  /(?:VTTBR_EL2\s+Stage-2\s+Firewall|PVH\s+32->64\s+Ring-0\s*->\s*VMX\/EPT|4KB\s+EPT\s+W\^X\s*\+\s*Locked\s+VT-d)/i;

/** The line about an uploaded file in the live feed. It gives each gate the state that the file gives it. */
export function metalStatusFeedLine({ commit_sha, crate_count, gates }: MetalStatusPayload): string {
  const states = Object.entries(gates ?? {}).map(([gate, state]) => `${gate}=${state}`);
  return [
    ['[PHYSPROOF-METAL|SILICON-GATE]', ...states].join(' '),
    commit_sha ? `sha=${String(commit_sha).slice(0, 12)}` : '',
    crate_count ? `crates=${crate_count}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export function isMetalStatusTarget(target: string | null): boolean {
  return target === 'metal-status.json' || target === 'head/metal-status.json';
}

export async function authorizeSyncPutTarget(args: {
  target: string | null;
  token: string;
  syncExpected?: string;
  eq: (a: string, b: string) => Promise<boolean>;
}): Promise<{ ok: true; via: 'sync' } | { ok: false; status: 401 | 503; error: string }> {
  const { token, syncExpected, eq } = args;
  if (!syncExpected) {
    return { ok: false, status: 503, error: 'sync_token_not_configured' };
  }
  if (token && (await eq(token, syncExpected))) {
    return { ok: true, via: 'sync' };
  }
  return { ok: false, status: 401, error: 'unauthorized' };
}

export function validateMetalStatusPayload(
  text: string
):
  | { ok: true; parsed: MetalStatusPayload }
  | { ok: false; status: 400; error: string; isa?: string; isolation_mode?: string } {
  let parsed: MetalStatusPayload;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, status: 400, error: 'invalid_metal_status_json' };
  }
  if (!parsed || typeof parsed !== 'object' || parsed.schema !== 'vm-status-v1') {
    return { ok: false, status: 400, error: 'invalid_metal_status_schema' };
  }
  if (!Array.isArray(parsed.isas) || parsed.isas.length === 0) {
    return { ok: false, status: 400, error: 'invalid_metal_status_isas' };
  }
  for (const isa of parsed.isas) {
    const mode = String(isa?.isolation_mode || '').trim();
    if (!ALLOWED_METAL_ISOLATION_MODES.has(mode)) {
      return {
        ok: false,
        status: 400,
        error: 'invalid_metal_isolation_mode',
        isa: isa?.id ?? 'unknown',
        isolation_mode: mode,
      };
    }
    const isoText = `${String(isa?.isolation || '')} ${String(isa?.privilege_transition || '')}`;
    if (mode === 'prototype_unisolated' && REFUTED_METAL_ISOLATION_RE.test(isoText)) {
      return {
        ok: false,
        status: 400,
        error: 'refuted_metal_isolation_claim',
        isa: isa?.id ?? 'unknown',
      };
    }
  }
  return { ok: true, parsed };
}
