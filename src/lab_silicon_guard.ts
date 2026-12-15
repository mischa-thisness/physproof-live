// Pure fail-closed Forever Append-Only guard for PUT / (lab/silicon-manifest.json).
// Imported directly by src/worker.ts and verified in Node 22 unit tests.

export interface LabSiliconR2Like {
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

export interface LabSiliconPutResult {
  status: number;
  body: Record<string, unknown>;
}

export async function processLabSiliconManifestPut(
  text: string,
  r2: LabSiliconR2Like,
  crc32Hex: (s: string) => string
): Promise<LabSiliconPutResult> {
  if (text.length > 524288) {
    return { status: 400, body: { error: 'lab_silicon_manifest_too_large' } };
  }
  let parsed: {
    schema?: string;
    append_only?: boolean;
    dispatches?: Array<{ seq?: unknown; id?: unknown }>;
  };
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 400, body: { error: 'invalid_lab_silicon_manifest_json' } };
  }
  if (
    parsed.schema !== 'ppl-lab-silicon-v1' ||
    parsed.append_only !== true ||
    !Array.isArray(parsed.dispatches)
  ) {
    return { status: 400, body: { error: 'invalid_lab_silicon_manifest_schema' } };
  }
  let prevSeq = 0;
  for (const dp of parsed.dispatches) {
    const seq = typeof dp?.seq === 'number' && Number.isInteger(dp.seq) ? dp.seq : 0;
    const id = typeof dp?.id === 'string' ? dp.id.trim() : '';
    if (seq <= prevSeq || !id) {
      return { status: 400, body: { error: 'invalid_lab_silicon_dispatches' } };
    }
    prevSeq = seq;
  }

  let prevObj: { text(): Promise<string>; etag?: string } | null;
  try {
    prevObj = await r2.get('lab/silicon-manifest.json');
  } catch {
    return { status: 503, body: { error: 'lab_silicon_r2_read_failed' } };
  }
  if (prevObj !== null) {
    let prevDoc: { dispatches?: Array<{ seq?: unknown; id?: unknown }> };
    try {
      prevDoc = JSON.parse(await prevObj.text()) as {
        dispatches?: Array<{ seq?: unknown; id?: unknown }>;
      };
    } catch {
      return { status: 503, body: { error: 'lab_silicon_r2_corrupt' } };
    }
    const prevList = Array.isArray(prevDoc.dispatches) ? prevDoc.dispatches : [];
    if (parsed.dispatches.length < prevList.length) {
      return { status: 409, body: { error: 'lab_silicon_append_only_violation' } };
    }
    for (let i = 0; i < prevList.length; i++) {
      if (
        parsed.dispatches[i]?.seq !== prevList[i]?.seq ||
        parsed.dispatches[i]?.id !== prevList[i]?.id
      ) {
        return { status: 409, body: { error: 'lab_silicon_append_only_violation' } };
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
  const putRes = await r2.put('lab/silicon-manifest.json', text, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { crc32: crc },
    ...(onlyIf ? { onlyIf } : {}),
  });
  if (putRes === null) {
    return { status: 409, body: { error: 'lab_silicon_concurrent_write_conflict' } };
  }
  return {
    status: 200,
    body: { ok: true, file: 'lab/silicon-manifest.json', bytes: text.length, crc32: crc },
  };
}
