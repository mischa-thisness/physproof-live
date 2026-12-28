// Fail-closed append-only guard for PUT / of lab/pi-manifest.json, lab/silicon-manifest.json and lab/zeta-manifest.json.
// Imported directly by src/worker.ts and tested in Node.

export interface LabManifestR2Like {
  get(key: string): Promise<{ text(): Promise<string>; etag?: string } | null>;
  put(
    key: string,
    value: string,
    opts: {
      httpMetadata: { contentType: string };
      customMetadata: { crc32: string };
      onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string };
    }
  ): Promise<unknown>;
}

export interface LabManifestPutResult {
  status: number;
  body: Record<string, unknown>;
}

/** The same JSON value, whatever the order of the keys. */
function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => Object.hasOwn(b, k) && sameJson((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
}

async function processLabManifestPut(
  lab: 'pi' | 'silicon' | 'zeta',
  text: string,
  r2: LabManifestR2Like,
  crc32Hex: (s: string) => string
): Promise<LabManifestPutResult> {
  const file = `lab/${lab}-manifest.json`;
  if (text.length > 524288) {
    return { status: 400, body: { error: `lab_${lab}_manifest_too_large` } };
  }
  let parsed: {
    schema?: string;
    append_only?: boolean;
    dispatches?: Array<{ seq?: unknown; id?: unknown }>;
  };
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 400, body: { error: `invalid_lab_${lab}_manifest_json` } };
  }
  if (
    parsed.schema !== `ppl-lab-${lab}-v1` ||
    parsed.append_only !== true ||
    !Array.isArray(parsed.dispatches)
  ) {
    return { status: 400, body: { error: `invalid_lab_${lab}_manifest_schema` } };
  }
  let prevSeq = 0;
  for (const dp of parsed.dispatches) {
    const seq = typeof dp?.seq === 'number' && Number.isInteger(dp.seq) ? dp.seq : 0;
    const id = typeof dp?.id === 'string' ? dp.id.trim() : '';
    if (seq <= prevSeq || !id) {
      return { status: 400, body: { error: `invalid_lab_${lab}_dispatches` } };
    }
    prevSeq = seq;
  }

  let prevObj: { text(): Promise<string>; etag?: string } | null;
  try {
    prevObj = await r2.get(file);
  } catch {
    return { status: 503, body: { error: `lab_${lab}_r2_read_failed` } };
  }
  if (prevObj !== null) {
    let prevDoc: { dispatches?: Array<{ seq?: unknown; id?: unknown }> };
    try {
      prevDoc = JSON.parse(await prevObj.text()) as {
        dispatches?: Array<{ seq?: unknown; id?: unknown }>;
      };
    } catch {
      return { status: 503, body: { error: `lab_${lab}_r2_corrupt` } };
    }
    // Without the stored list nothing can be compared, so nothing may be replaced.
    if (!Array.isArray(prevDoc?.dispatches)) {
      return { status: 503, body: { error: `lab_${lab}_r2_corrupt` } };
    }
    const prevList = prevDoc.dispatches;
    if (parsed.dispatches.length < prevList.length) {
      return { status: 409, body: { error: `lab_${lab}_append_only_violation` } };
    }
    for (let i = 0; i < prevList.length; i++) {
      if (!sameJson(parsed.dispatches[i], prevList[i])) {
        return { status: 409, body: { error: `lab_${lab}_append_only_violation` } };
      }
    }
  }

  const crc = crc32Hex(text);
  const onlyIf =
    prevObj === null
      ? { etagDoesNotMatch: '*' }
      : typeof prevObj.etag === 'string' && prevObj.etag
        ? { etagMatches: prevObj.etag }
        : undefined;
  const putRes = await r2.put(file, text, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { crc32: crc },
    ...(onlyIf ? { onlyIf } : {}),
  });
  if (putRes === null) {
    return { status: 409, body: { error: `lab_${lab}_concurrent_write_conflict` } };
  }
  return {
    status: 200,
    body: { ok: true, file, bytes: text.length, crc32: crc },
  };
}

type ManifestPut = (
  text: string,
  r2: LabManifestR2Like,
  crc32Hex: (s: string) => string
) => Promise<LabManifestPutResult>;

export const processLabPiManifestPut: ManifestPut = (...args) => processLabManifestPut('pi', ...args);
export const processLabSiliconManifestPut: ManifestPut = (...args) => processLabManifestPut('silicon', ...args);
export const processLabZetaManifestPut: ManifestPut = (...args) => processLabManifestPut('zeta', ...args);
