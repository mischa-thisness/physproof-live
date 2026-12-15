// Pure fail-closed Forever Append-Only guard for PUT / (head/lab-quest.json).
// Imported directly by src/worker.ts and verified in Node 22+ unit tests.

export interface LabQuestR2Like {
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

export interface LabQuestPutResult {
  status: number;
  body: Record<string, unknown>;
}

interface SeqIdItem {
  seq?: unknown;
  id?: unknown;
}

const MONOTONIC_ARRAYS = ['entries', 'solved', 'blockers', 'discoveries'] as const;

function validateMonotonicSeqList(list: SeqIdItem[]): boolean {
  let prevSeq = 0;
  for (const item of list) {
    const seq = typeof item?.seq === 'number' && Number.isInteger(item.seq) ? item.seq : 0;
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    if (seq <= prevSeq || !id) {
      return false;
    }
    prevSeq = seq;
  }
  return true;
}

function prefixPreserved(prevList: SeqIdItem[], nextList: SeqIdItem[]): boolean {
  if (nextList.length < prevList.length) return false;
  for (let i = 0; i < prevList.length; i++) {
    if (nextList[i]?.seq !== prevList[i]?.seq || nextList[i]?.id !== prevList[i]?.id) {
      return false;
    }
  }
  return true;
}

export async function processLabQuestManifestPut(
  text: string,
  r2: LabQuestR2Like,
  crc32Hex: (s: string) => string
): Promise<LabQuestPutResult> {
  if (text.length > 524288) {
    return { status: 400, body: { error: 'lab_quest_manifest_too_large' } };
  }
  let parsed: {
    schema?: string;
    append_only?: boolean;
    entries?: SeqIdItem[];
    solved?: SeqIdItem[];
    blockers?: SeqIdItem[];
    discoveries?: SeqIdItem[];
  };
  try {
    parsed = JSON.parse(text);
  } catch {
    return { status: 400, body: { error: 'invalid_lab_quest_manifest_json' } };
  }
  if (
    parsed.schema !== 'ppl-lab-quest-v1' ||
    parsed.append_only !== true ||
    !Array.isArray(parsed.entries) ||
    !Array.isArray(parsed.solved) ||
    !Array.isArray(parsed.blockers) ||
    !Array.isArray(parsed.discoveries)
  ) {
    return { status: 400, body: { error: 'invalid_lab_quest_manifest_schema' } };
  }
  for (const key of MONOTONIC_ARRAYS) {
    if (!validateMonotonicSeqList(parsed[key] as SeqIdItem[])) {
      return { status: 400, body: { error: `invalid_lab_quest_${key}` } };
    }
  }

  let prevObj: { text(): Promise<string>; etag?: string } | null;
  try {
    prevObj = await r2.get('head/lab-quest.json');
  } catch {
    return { status: 503, body: { error: 'lab_quest_r2_read_failed' } };
  }
  if (prevObj !== null) {
    let prevDoc: Record<string, unknown>;
    try {
      prevDoc = JSON.parse(await prevObj.text()) as Record<string, unknown>;
    } catch {
      return { status: 503, body: { error: 'lab_quest_r2_corrupt' } };
    }
    for (const key of MONOTONIC_ARRAYS) {
      const prevList = Array.isArray(prevDoc[key]) ? (prevDoc[key] as SeqIdItem[]) : [];
      const nextList = parsed[key] as SeqIdItem[];
      if (!prefixPreserved(prevList, nextList)) {
        return {
          status: 409,
          body: { error: 'lab_quest_append_only_violation', field: key },
        };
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
  const putRes = await r2.put('head/lab-quest.json', text, {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { crc32: crc },
    ...(onlyIf ? { onlyIf } : {}),
  });
  if (putRes === null) {
    return { status: 409, body: { error: 'lab_quest_concurrent_write_conflict' } };
  }
  return {
    status: 200,
    body: { ok: true, file: 'head/lab-quest.json', bytes: text.length, crc32: crc },
  };
}
