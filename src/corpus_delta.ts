// Pure RFC 9842 Compression Dictionary Transport helpers for /physproof.bin.
// Imported by src/worker.ts and directly unit-tested in Node without Workers runtime shims.

/**
 * The library's data change with every release. A browser may use its copy for a minute and then has to ask, which costs a 304.
 * There is no stale-while-revalidate here: with it, the first visit after a release showed the data of the visit before, without the new entries and pages.
 */
export const CORPUS_CACHE_CONTROL = 'public, max-age=60, s-maxage=300';

export function parseAvailableDictionaryHex(header: string | null): string | null {
  if (!header) return null;
  const trimmed = header.trim();
  const m = trimmed.match(/^:([A-Za-z0-9+/=]{43,48}):$/);
  if (!m) return null;
  try {
    const bin = atob(m[1]);
    if (bin.length !== 32) return null;
    let hex = '';
    for (let i = 0; i < 32; i++) hex += bin.charCodeAt(i).toString(16).padStart(2, '0');
    return hex;
  } catch {
    return null;
  }
}

export function selectDeltaEncoding(acceptEncoding: string | null): 'dcb' | 'dcz' | null {
  if (!acceptEncoding) return null;
  const weights = new Map<string, number>();
  for (const rawPart of acceptEncoding.split(',')) {
    const part = rawPart.trim().toLowerCase();
    if (!part) continue;
    const [encRaw, ...params] = part.split(';').map((s) => s.trim());
    if (encRaw !== 'dcb' && encRaw !== 'dcz') continue;
    let q = 1;
    for (const p of params) {
      if (p.startsWith('q=')) {
        const parsed = Number(p.slice(2));
        if (Number.isFinite(parsed)) q = parsed;
      }
    }
    if (q > 0) weights.set(encRaw, q);
  }
  const qDcb = weights.get('dcb') || 0;
  const qDcz = weights.get('dcz') || 0;
  if (qDcb <= 0 && qDcz <= 0) return null;
  return qDcb >= qDcz ? 'dcb' : 'dcz';
}

export function resolveCorpusDeltaRequest(request: Request, origin: string): {
  dictHex: string | null;
  deltaEnc: 'dcb' | 'dcz' | null;
  cacheUrl: string;
} {
  const dictHex = parseAvailableDictionaryHex(request.headers.get('Available-Dictionary'));
  const deltaEnc = dictHex ? selectDeltaEncoding(request.headers.get('Accept-Encoding')) : null;
  const cacheUrl =
    dictHex && deltaEnc
      ? `${origin}/physproof.bin?dict=${dictHex}&enc=${deltaEnc}`
      : `${origin}/physproof.bin`;
  return { dictHex, deltaEnc, cacheUrl };
}

export async function produceBinaryCorpusResponse(args: {
  request: Request;
  dictHex: string | null;
  deltaEnc: 'dcb' | 'dcz' | null;
  getR2: (key: string) => Promise<{ body: BodyInit | null; httpEtag: string; customMetadata?: Record<string, string> } | null>;
  fetchFallbackAsset: () => Promise<Response>;
  securityHeaders: Record<string, string>;
  readonlyAgentHeaders: Record<string, string>;
  withReadonlyAgentHeaders: (res: Response, extra?: Record<string, string>) => Response;
}): Promise<Response> {
  const { dictHex, deltaEnc, getR2, fetchFallbackAsset, securityHeaders, readonlyAgentHeaders, withReadonlyAgentHeaders } = args;
  try {
    const fullObj = await getR2('head/physproof.bin');
    if (dictHex && deltaEnc) {
      try {
        const deltaObj = await getR2(`head/physproof-deltas/${dictHex}.${deltaEnc}`);
        const expectedTarget = fullObj?.customMetadata?.sha256 || '';
        const deltaTarget = deltaObj?.customMetadata?.target_sha256 || '';
        const targetMatches = !expectedTarget || !deltaTarget || expectedTarget === deltaTarget;
        if (deltaObj && targetMatches) {
          return new Response(deltaObj.body, {
            status: 200,
            headers: {
              'Content-Type': 'application/x-protobuf',
              'Content-Encoding': deltaEnc,
              Vary: 'Accept-Encoding, Available-Dictionary',
              'Cache-Control': CORPUS_CACHE_CONTROL,
              'Use-As-Dictionary': 'match="/physproof.bin"',
              // httpEtag already has its quotes.
              ETag: deltaObj.httpEtag.replace(/"$/, `-${deltaEnc}"`),
              'X-Corpus-Source': `r2-delta-${deltaEnc}`,
              'X-Dictionary-SHA256': dictHex,
              ...securityHeaders,
              ...readonlyAgentHeaders,
            },
            encodeBody: 'manual',
          } as ResponseInit & { encodeBody?: string });
        }
      } catch (err) {
        console.error(JSON.stringify({ event: 'r2_delta_fallback', error: String(err) }));
      }
    }
    if (fullObj) {
      return new Response(fullObj.body, {
        status: 200,
        headers: {
          'Content-Type': 'application/x-protobuf',
          Vary: 'Accept-Encoding, Available-Dictionary',
          'Cache-Control': CORPUS_CACHE_CONTROL,
          'Use-As-Dictionary': 'match="/physproof.bin"',
          ETag: fullObj.httpEtag,
          'X-Corpus-Source': 'r2',
          ...securityHeaders,
          ...readonlyAgentHeaders,
        },
      });
    }
  } catch (err) {
    console.error(JSON.stringify({ event: 'r2_bin_fallback', error: String(err) }));
  }

  const assetRes = await fetchFallbackAsset();
  return withReadonlyAgentHeaders(assetRes, {
    'Content-Type': 'application/x-protobuf',
    Vary: 'Accept-Encoding, Available-Dictionary',
    'Cache-Control': CORPUS_CACHE_CONTROL,
    'Use-As-Dictionary': 'match="/physproof.bin"',
    'X-Corpus-Source': 'assets',
  });
}
