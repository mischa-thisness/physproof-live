/**
 * PhysProof Live — Universal Allowlisted Source Repository Registry
 *
 * Shared by `GET /?src=...&repo=...&sha=...` (`src/worker.ts`) and MCP `physproof_read_source`
 * (`src/agent_interop.ts`). Strictly allowlisted to public first-party PhysProof repos and
 * the pinned Lean 4 / Mathlib / leanprover-community / TauCeti / nanoda_lib dependency closure
 * (zero open-proxy SSRF, zero path traversal, Cloudflare Edge cached).
 */

export interface SourceRepoSpec {
  id: string;
  owner: string;
  repo: string;
  fullName: string;
  pinnedRef: string;
  fallbackRefs: readonly string[];
  license: string;
  aliases: readonly string[];
  defaultEntry: string;
}

export const SOURCE_REPO_SPECS: readonly SourceRepoSpec[] = [
  {
    id: 'physproof',
    owner: 'mischa-thisness',
    repo: 'PhysProof',
    fullName: 'mischa-thisness/PhysProof',
    pinnedRef: 'main',
    fallbackRefs: ['main'],
    license: 'CC0-1.0',
    aliases: ['physproof', 'mischa-thisness/physproof'],
    defaultEntry: 'PhysProof.lean',
  },
  {
    id: 'system',
    owner: 'mischa-thisness',
    repo: 'physproof-system',
    fullName: 'mischa-thisness/physproof-system',
    pinnedRef: 'main',
    fallbackRefs: ['main', '1a09ef11a3e9fadef964d8262aa7d0d7e6785e30'],
    license: 'MIT',
    aliases: ['system', 'physproof-system', 'mischa-thisness/physproof-system'],
    defaultEntry: 'README.md',
  },
  {
    id: 'live',
    owner: 'mischa-thisness',
    repo: 'physproof-live',
    fullName: 'mischa-thisness/physproof-live',
    pinnedRef: 'main',
    fallbackRefs: ['main'],
    license: 'MIT',
    aliases: ['live', 'physproof-live', 'mischa-thisness/physproof-live'],
    defaultEntry: 'README.md',
  },
  {
    id: 'forge',
    owner: 'mischa-thisness',
    repo: 'physproof-forge',
    fullName: 'mischa-thisness/physproof-forge',
    pinnedRef: 'main',
    fallbackRefs: ['main'],
    license: 'MIT',
    aliases: ['forge', 'physproof-forge', 'mischa-thisness/physproof-forge'],
    defaultEntry: 'README.md',
  },
  {
    id: 'metal',
    owner: 'mischa-thisness',
    repo: 'verified-metal',
    fullName: 'mischa-thisness/verified-metal',
    pinnedRef: 'main',
    fallbackRefs: ['main'],
    license: 'MIT',
    aliases: ['metal', 'verified-metal', 'mischa-thisness/verified-metal'],
    defaultEntry: 'README.md',
  },
  {
    id: 'quantuminfo',
    owner: 'mischa-thisness',
    repo: 'lean-quantum-info',
    fullName: 'mischa-thisness/lean-quantum-info',
    pinnedRef: '98e165e0348c67854470d2e568d4b39310da3a5f',
    fallbackRefs: ['main'],
    license: 'MIT',
    aliases: ['quantuminfo', 'lean-quantum-info', 'mischa-thisness/lean-quantum-info'],
    defaultEntry: 'README.md',
  },
  {
    id: 'mathlib4',
    owner: 'leanprover-community',
    repo: 'mathlib4',
    fullName: 'leanprover-community/mathlib4',
    pinnedRef: 'fc4f59e577feb1a4956671bc04ac18aaaf8cd842',
    fallbackRefs: ['v4.36.0', 'master'],
    license: 'Apache-2.0',
    aliases: ['mathlib', 'mathlib4', 'leanprover-community/mathlib4'],
    defaultEntry: 'Mathlib.lean',
  },
  {
    id: 'batteries',
    owner: 'leanprover-community',
    repo: 'batteries',
    fullName: 'leanprover-community/batteries',
    pinnedRef: 'b4b25a3886a16daacaf6615c2eea7170a6e8f458',
    fallbackRefs: ['main'],
    license: 'Apache-2.0',
    aliases: ['batteries', 'std4', 'leanprover-community/batteries'],
    defaultEntry: 'Batteries.lean',
  },
  {
    id: 'aesop',
    owner: 'leanprover-community',
    repo: 'aesop',
    fullName: 'leanprover-community/aesop',
    pinnedRef: '66ff77cf0c4c898799e4b94d14db55f7a02d0c5a',
    fallbackRefs: ['master', 'main'],
    license: 'Apache-2.0',
    aliases: ['aesop', 'leanprover-community/aesop'],
    defaultEntry: 'Aesop.lean',
  },
  {
    id: 'quote4',
    owner: 'leanprover-community',
    repo: 'quote4',
    fullName: 'leanprover-community/quote4',
    pinnedRef: 'ff055a2fcc835935e0ae607339b455a5f5896b4b',
    fallbackRefs: ['master', 'main'],
    license: 'Apache-2.0',
    aliases: ['qq', 'quote4', 'leanprover-community/quote4'],
    defaultEntry: 'Qq.lean',
  },
  {
    id: 'proofwidgets4',
    owner: 'leanprover-community',
    repo: 'ProofWidgets4',
    fullName: 'leanprover-community/ProofWidgets4',
    pinnedRef: '2f0f3520daeac2d9310ff25b7a877a0e5cdaa203',
    fallbackRefs: ['main'],
    license: 'Apache-2.0',
    aliases: ['proofwidgets', 'proofwidgets4', 'leanprover-community/proofwidgets4'],
    defaultEntry: 'ProofWidgets.lean',
  },
  {
    id: 'import-graph',
    owner: 'leanprover-community',
    repo: 'import-graph',
    fullName: 'leanprover-community/import-graph',
    pinnedRef: '8370c640afcd1cc3fb1cb9bf1560cc66eafee5e0',
    fallbackRefs: ['main'],
    license: 'Apache-2.0',
    aliases: ['import-graph', 'importgraph', 'leanprover-community/import-graph'],
    defaultEntry: 'ImportGraph.lean',
  },
  {
    id: 'leansearchclient',
    owner: 'leanprover-community',
    repo: 'LeanSearchClient',
    fullName: 'leanprover-community/LeanSearchClient',
    pinnedRef: '4fb58e749ef3fc0395fe274f6cab70c2ea85f1c9',
    fallbackRefs: ['main'],
    license: 'Apache-2.0',
    aliases: ['leansearchclient', 'leanprover-community/leansearchclient'],
    defaultEntry: 'LeanSearchClient.lean',
  },
  {
    id: 'plausible',
    owner: 'leanprover-community',
    repo: 'plausible',
    fullName: 'leanprover-community/plausible',
    pinnedRef: '054b228ce0ac61d767c6e71ba73a24728f191b72',
    fallbackRefs: ['main'],
    license: 'Apache-2.0',
    aliases: ['plausible', 'leanprover-community/plausible'],
    defaultEntry: 'Plausible.lean',
  },
  {
    id: 'lean4-cli',
    owner: 'leanprover',
    repo: 'lean4-cli',
    fullName: 'leanprover/lean4-cli',
    pinnedRef: '50810f72af7618bee62fe9800dc26e806c188703',
    fallbackRefs: ['v4.36.0', 'main'],
    license: 'Apache-2.0',
    aliases: ['cli', 'lean4-cli', 'leanprover/lean4-cli'],
    defaultEntry: 'Cli.lean',
  },
  {
    id: 'lean4',
    owner: 'leanprover',
    repo: 'lean4',
    fullName: 'leanprover/lean4',
    pinnedRef: 'v4.36.0',
    fallbackRefs: ['v4.36.0', 'master'],
    license: 'Apache-2.0',
    aliases: ['lean4', 'lean', 'leanprover/lean4'],
    defaultEntry: 'src/Init/Prelude.lean',
  },
  {
    id: 'tauceti',
    owner: 'TauCetiProject',
    repo: 'TauCeti',
    fullName: 'TauCetiProject/TauCeti',
    pinnedRef: 'd91980bdc255e6e50506be147ad9bcb88eb9fcc0',
    fallbackRefs: ['v4.36.0', 'main'],
    license: 'Apache-2.0',
    aliases: ['tauceti', 'taucetiproject/tauceti'],
    defaultEntry: 'TauCeti.lean',
  },
  {
    id: 'nanoda',
    owner: 'ammkrn',
    repo: 'nanoda_lib',
    fullName: 'ammkrn/nanoda_lib',
    pinnedRef: 'master',
    fallbackRefs: ['main'],
    license: 'Apache-2.0',
    aliases: ['nanoda', 'nanoda_lib', 'ammkrn/nanoda_lib'],
    defaultEntry: 'README.md',
  },
] as const;

export const ALLOWLISTED_REPO_IDS = SOURCE_REPO_SPECS.map((s) => s.id);

const REPO_BY_ALIAS = new Map<string, SourceRepoSpec>();
for (const spec of SOURCE_REPO_SPECS) {
  REPO_BY_ALIAS.set(spec.id.toLowerCase(), spec);
  REPO_BY_ALIAS.set(spec.repo.toLowerCase(), spec);
  REPO_BY_ALIAS.set(spec.fullName.toLowerCase(), spec);
  for (const a of spec.aliases) REPO_BY_ALIAS.set(a.toLowerCase(), spec);
}

// Defense-in-depth deny-list enforced across ALL repos, extensions, and SHAs (CNL-20261215-64E6).
export const SENSITIVE_SRC_DENY_RE =
  /(?:^|\/)\.[^/]+|(?:^|\/)(?:wrangler\.(?:toml|json|jsonc)|worker-configuration\.d\.ts|package(?:-lock)?\.json|tsconfig(?:\.[A-Za-z0-9_-]+)?\.json|credits\.json)$|(?:secret|token|credential|private[_-]?key|id_rsa|id_ed25519)|\.(?:pem|key|p12|pfx)$/i;

export const SAFE_SRC_PATH_RE =
  /^(?:lean-toolchain|LICENSE|[A-Za-z0-9_.'/-]{1,220}\.(?:lean|v|sv|rs|py|toml|json|md|yaml|yml|bib|cff|txt))$/;

// First-party PhysProof repositories (`owner === 'mischa-thisness'`) additionally permit
// `.ts`, `.mjs`, `.js`, `.css`, `.wgsl` source reads behind SENSITIVE_SRC_DENY_RE + application/json + nosniff.
export const SAFE_SRC_PATH_FIRST_PARTY_RE =
  /^(?:lean-toolchain|LICENSE|[A-Za-z0-9_.'/-]{1,220}\.(?:lean|v|sv|rs|py|toml|json|md|yaml|yml|bib|cff|txt|ts|mjs|js|css|wgsl))$/;

export const EXACT_COMMIT_SHA40_RE = /^[0-9a-f]{40}$/;

export const SAFE_SHA_RE =
  /^(?:main|master|[0-9a-f]{40}|v?[0-9]+(?:\.[0-9]+){1,3}(?:-[A-Za-z0-9._-]+)?)$/;

export function isValidSourcePath(rawPath: string, spec?: SourceRepoSpec | null): boolean {
  if (!rawPath || rawPath.length > 230) return false;
  if (rawPath.startsWith('/') || rawPath.includes('..') || rawPath.includes('//') || rawPath.includes('\\')) {
    return false;
  }
  if (SENSITIVE_SRC_DENY_RE.test(rawPath)) return false;
  if (spec && spec.owner === 'mischa-thisness') {
    return SAFE_SRC_PATH_FIRST_PARTY_RE.test(rawPath);
  }
  return SAFE_SRC_PATH_RE.test(rawPath);
}

export function isAllowedSourceSha(spec: SourceRepoSpec, shaParam: string): boolean {
  const req = String(shaParam || '').trim();
  if (!req) return true;
  if (req === spec.pinnedRef || spec.fallbackRefs.includes(req)) return true;
  if (spec.owner === 'mischa-thisness' && (req === 'main' || req === 'master')) return true;
  if (spec.owner !== 'mischa-thisness' && (req === 'main' || req === 'master')) return true;
  // Non-pinned commit overrides MUST be exact lowercase 40-hex commit SHAs (prevents short-SHA amplification).
  return EXACT_COMMIT_SHA40_RE.test(req);
}

export function resolveSourceRepo(repoParam: string): SourceRepoSpec | null {
  const key = String(repoParam || 'physproof').trim().toLowerCase();
  return REPO_BY_ALIAS.get(key) || null;
}

export function buildSourcePathCandidates(spec: SourceRepoSpec, rawPath: string): string[] {
  const out: string[] = [];
  const push = (p: string) => {
    const clean = p.replace(/^\/+/, '');
    if (clean && isValidSourcePath(clean, spec) && !out.includes(clean)) out.push(clean);
  };

  if (spec.id === 'physproof') {
    if (rawPath.startsWith('OAI/')) {
      const isPiExp = /^OAI\/NumberTheory\/PiExponent(?:\/|\.lean$)/.test(rawPath);
      push(`${isPiExp ? 'vendor/openai-pi-exponent' : 'vendor/openai-math'}/${rawPath}`);
      push(`${isPiExp ? 'vendor/openai-math' : 'vendor/openai-pi-exponent'}/${rawPath}`);
    } else if (rawPath.startsWith('vendor/openai-pi-exponent/OAI/')) {
      const rest = rawPath.slice('vendor/openai-pi-exponent/'.length);
      const isPiExp = /^OAI\/NumberTheory\/PiExponent(?:\/|\.lean$)/.test(rest);
      if (isPiExp) {
        push(rawPath);
        push(`vendor/openai-math/${rest}`);
      } else {
        push(`vendor/openai-math/${rest}`);
        push(rawPath);
      }
    } else if (rawPath.startsWith('vendor/openai-math/OAI/')) {
      const rest = rawPath.slice('vendor/openai-math/'.length);
      const isPiExp = /^OAI\/NumberTheory\/PiExponent(?:\/|\.lean$)/.test(rest);
      if (isPiExp) {
        push(`vendor/openai-pi-exponent/${rest}`);
        push(rawPath);
      } else {
        push(rawPath);
        push(`vendor/openai-pi-exponent/${rest}`);
      }
    }
    if (rawPath.startsWith('EllipticPdes/')) push(`vendor/elliptic-pde/${rawPath}`);
    push(rawPath);
    if (rawPath.startsWith('QuantumInfo/')) {
      push(`PhysProof/${rawPath}`);
    }
    return out;
  }

  if (spec.id === 'system') {
    if (rawPath.startsWith('rtl/')) push(`silicon/${rawPath}`);
    if (rawPath === 'silicon/PhysProofSoC/Mutants.lean' || rawPath === 'PhysProofSoC/Mutants.lean') {
      push('silicon/PhysProofSoC/Mutants/Mutant01_DropPmpLockLatch.lean');
    }
    if (rawPath === 'os/PhysProofOS/Firmware.lean') push('os-aeneas/PhysProofOS/Firmware.lean');
    if (rawPath === 'os/PhysProofOS/FirmwareRefinement.lean') push('os-aeneas/PhysProofOS/FirmwareRefinement.lean');
    push(rawPath);
    return out;
  }

  if (spec.id === 'lean4') {
    if (/^(?:Init|Std|Lean)(?:\/|\.lean$)/.test(rawPath)) push(`src/${rawPath}`);
    if (/^Lake(?:\/|\.lean$)/.test(rawPath)) push(`src/lake/${rawPath}`);
    push(rawPath);
    return out;
  }

  if (spec.id === 'mathlib4') {
    push(rawPath);
    if (rawPath === 'Cache.lean') push('Cache/Main.lean');
    return out;
  }

  push(rawPath);
  return out;
}

export function buildSourceRefCandidates(spec: SourceRepoSpec, shaParam: string): string[] {
  const req = String(shaParam || '').trim();
  const out: string[] = [];
  const push = (r: string) => {
    if (r && SAFE_SHA_RE.test(r) && !out.includes(r)) out.push(r);
  };
  // Non-pinned explicit 40-hex commit SHA override: cap probes strictly to <= 2 (requested SHA + pinnedRef).
  if (req && EXACT_COMMIT_SHA40_RE.test(req) && req !== spec.pinnedRef) {
    push(req);
    push(spec.pinnedRef);
    return out.slice(0, 2);
  }
  // For pinned upstream repos, if caller passed generic 'main' when repo uses a pinned SHA/master/tag,
  // try pinnedRef first so line numbers match our exact lake-manifest.json closure.
  const isUpstreamPinned = spec.owner !== 'mischa-thisness' && spec.pinnedRef !== 'main';
  if (req && SAFE_SHA_RE.test(req) && !(isUpstreamPinned && req === 'main')) {
    push(req);
  }
  push(spec.pinnedRef);
  for (const fb of spec.fallbackRefs) push(fb);
  if (req && SAFE_SHA_RE.test(req)) push(req);
  return out;
}

export interface FetchedSourceOk {
  ok: true;
  repo: string;
  repo_slug: string;
  owner: string;
  full_name: string;
  license: string;
  ref: string;
  path: string;
  lines: number;
  bytes: number;
  github_url: string;
  content: string;
}

export interface FetchedSourceErr {
  ok: false;
  status: number;
  error: string;
  repo: string;
  ref: string;
  path: string;
}

export type FetchedSourceResult = FetchedSourceOk | FetchedSourceErr;

export const SOURCE_RESPONSE_LOCK_HEADERS: Readonly<Record<string, string>> = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

export function buildSourceJsonResponse(
  data: unknown,
  status = 200,
  extra: Record<string, string> = {}
): Response {
  // Unconditionally lock JSON + nosniff regardless of caller Accept header or extra headers (zero CSP gadget).
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...extra,
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export async function fetchAllowlistedSource(args: {
  rawPath: string;
  repoParam: string;
  shaParam?: string;
  userAgent: string;
  signal?: AbortSignal;
}): Promise<FetchedSourceResult> {
  const rawPath = String(args.rawPath || '').trim().replace(/^\/+/, '');
  const spec = resolveSourceRepo(args.repoParam || 'physproof');
  if (!spec) {
    return { ok: false, status: 400, error: 'invalid_repo', repo: args.repoParam || '', ref: '', path: rawPath };
  }
  if (!isValidSourcePath(rawPath, spec)) {
    return { ok: false, status: 400, error: 'invalid_source_path', repo: spec.id, ref: '', path: rawPath };
  }
  const shaParam = String(args.shaParam || '').trim();
  if (!isAllowedSourceSha(spec, shaParam)) {
    return { ok: false, status: 400, error: 'invalid_sha', repo: spec.id, ref: shaParam, path: rawPath };
  }

  const paths = buildSourcePathCandidates(spec, rawPath);
  const refs = buildSourceRefCandidates(spec, shaParam);
  const isNonPinnedSha = Boolean(shaParam && shaParam !== spec.pinnedRef && !spec.fallbackRefs.includes(shaParam));
  const maxProbes = isNonPinnedSha ? 2 : 6;

  const fetchRaw = (owner: string, repo: string, ref: string, p: string) =>
    fetch(`https://raw.githubusercontent.com/${owner}/${repo}/${ref}/${p}`, {
      headers: { 'User-Agent': args.userAgent },
      signal: args.signal ?? AbortSignal.timeout(8000),
    });

  let lastStatus = 404;
  let lastRef = refs[0] || spec.pinnedRef;
  let lastPath = paths[0] || rawPath;

  const attempts: Array<{ owner: string; repo: string; id: string; license: string; ref: string; path: string }> = [];
  for (const p of paths) {
    for (const r of refs) {
      attempts.push({ owner: spec.owner, repo: spec.repo, id: spec.id, license: spec.license, ref: r, path: p });
    }
  }
  // Cross-repo fallback: archival ClassicalInfo / QuantumInfo slice lives in frozen mischa-thisness/lean-quantum-info @ 98e165e
  if (spec.id === 'physproof' && /^(?:QuantumInfo|ClassicalInfo)\//.test(rawPath)) {
    attempts.push({
      owner: 'mischa-thisness',
      repo: 'lean-quantum-info',
      id: 'quantuminfo',
      license: 'MIT',
      ref: '98e165e0348c67854470d2e568d4b39310da3a5f',
      path: rawPath,
    });
  }

  let matched: { res: Response; attempt: (typeof attempts)[number] } | null = null;
  for (const attempt of attempts.slice(0, maxProbes)) {
    lastRef = attempt.ref;
    lastPath = attempt.path;
    let res: Response;
    try {
      res = await fetchRaw(attempt.owner, attempt.repo, attempt.ref, attempt.path);
    } catch (_) {
      return {
        ok: false,
        status: 504,
        error: 'upstream_timeout',
        repo: spec.repo,
        ref: lastRef,
        path: lastPath,
      };
    }
    lastStatus = res.status;
    if (res.ok) {
      matched = { res, attempt };
      break;
    }
    if (res.status !== 404) {
      return {
        ok: false,
        status: 502,
        error: `upstream_${res.status}`,
        repo: spec.repo,
        ref: lastRef,
        path: lastPath,
      };
    }
  }

  if (!matched) {
    return {
      ok: false,
      status: 404,
      error: `upstream_${lastStatus}`,
      repo: spec.repo,
      ref: lastRef,
      path: lastPath,
    };
  }

  const { res, attempt } = matched;
  const contentLen = Number(res.headers.get('Content-Length') || '0');
  if (Number.isFinite(contentLen) && contentLen > 600_000) {
    return { ok: false, status: 413, error: 'source_too_large', repo: attempt.repo, ref: attempt.ref, path: attempt.path };
  }
  const content = await res.text();
  if (content.length > 600_000) {
    return { ok: false, status: 413, error: 'source_too_large', repo: attempt.repo, ref: attempt.ref, path: attempt.path };
  }
  const lines = content ? content.split('\n').length : 0;
  return {
    ok: true,
    repo: attempt.id,
    repo_slug: attempt.repo,
    owner: attempt.owner,
    full_name: `${attempt.owner}/${attempt.repo}`,
    license: attempt.license,
    ref: attempt.ref,
    path: attempt.path,
    lines,
    bytes: content.length,
    github_url: `https://github.com/${attempt.owner}/${attempt.repo}/blob/${attempt.ref}/${attempt.path}`,
    content,
  };
}
