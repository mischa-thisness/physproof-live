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
  commit_sha?: string;
  crate_count?: number;
  external_deps?: number;
  isas?: MetalStatusIsa[];
  metrics?: {
    smt_fuzz_total?: number;
    smt_fuzz_disagreements?: number;
    lrat0_axioms?: number;
  };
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

export function isMetalStatusTarget(target: string | null): boolean {
  return target === 'metal-status.json' || target === 'head/metal-status.json';
}

export async function authorizeSyncPutTarget(args: {
  target: string | null;
  token: string;
  syncExpected?: string;
  metalExpected?: string;
  eq: (a: string, b: string) => Promise<boolean>;
}): Promise<
  | { ok: true; via: 'sync' | 'metal' }
  | { ok: false; status: 401 | 503; error: string }
> {
  const { target, token, syncExpected, metalExpected, eq } = args;
  const isMetal = isMetalStatusTarget(target);

  if (isMetal) {
    if (!metalExpected && !syncExpected) {
      return { ok: false, status: 503, error: 'metal_status_token_not_configured' };
    }
  } else if (!syncExpected) {
    return { ok: false, status: 503, error: 'sync_token_not_configured' };
  }

  if (token && syncExpected && (await eq(token, syncExpected))) {
    return { ok: true, via: 'sync' };
  }
  if (isMetal && token && metalExpected && (await eq(token, metalExpected))) {
    return { ok: true, via: 'metal' };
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
