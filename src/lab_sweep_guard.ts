// Fail-closed lane-merging R2 PUT guard for head/lab-sweep.json (#lab/sweep Live GPU Observatory).
// Supports concurrent parallel writers (U1: C2+C4 FP64, U2: C3a CERN GPU) without clobbering
// sibling lanes while preserving append-only frames and canary audit history.

export interface LabSweepR2Like {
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

export interface LabSweepPutResult {
  status: number;
  body: Record<string, unknown>;
}

const MAX_SWEEP_BYTES = 2_097_152; // 2.0 MiB hard cap for 5-instrument live observatory
const MAX_STORED_FRAMES = 750;
const ALLOWED_LANES = new Set(['full', 'u1_c2', 'u1_c4', 'u2_c3a', 'u3_ctrl', 'u1_mdl']);

interface SweepFrame {
  seq?: number;
  id?: string;
  ts_utc?: string;
  lane?: string;
  kind?: string;
  [k: string]: unknown;
}

function dedupeAppendById<T extends { id?: unknown }>(prev: T[], incoming: T[], limit: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of prev) {
    const key = typeof item?.id === 'string' && item.id ? item.id : JSON.stringify(item);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  for (const item of incoming) {
    const key = typeof item?.id === 'string' && item.id ? item.id : JSON.stringify(item);
    if (!seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out.length > limit ? out.slice(out.length - limit) : out;
}

export async function processLabSweepManifestPut(
  text: string,
  r2: LabSweepR2Like,
  crc32Hex: (s: string) => string
): Promise<LabSweepPutResult> {
  if (text.length > MAX_SWEEP_BYTES) {
    return { status: 400, body: { error: 'lab_sweep_manifest_too_large' } };
  }
  let incoming: Record<string, unknown>;
  try {
    const cleanText = text.replace(/(?<=[:,\[\s])(?:-?Infinity|NaN)(?=[,\}\]\s])/g, 'null');
    incoming = JSON.parse(cleanText) as Record<string, unknown>;
  } catch {
    return { status: 400, body: { error: 'invalid_lab_sweep_json' } };
  }
  if (!incoming || typeof incoming !== 'object' || incoming.schema !== 'ppl-lab-sweep-v1') {
    return { status: 400, body: { error: 'invalid_lab_sweep_schema' } };
  }
  const mergeLane = typeof incoming.merge_lane === 'string' ? incoming.merge_lane : 'full';
  if (!ALLOWED_LANES.has(mergeLane)) {
    return { status: 400, body: { error: 'invalid_lab_sweep_lane' } };
  }

  let prevObj: { text(): Promise<string>; etag?: string } | null;
  try {
    prevObj = await r2.get('head/lab-sweep.json');
  } catch {
    return { status: 503, body: { error: 'lab_sweep_r2_read_failed' } };
  }

  let prevDoc: Record<string, unknown> = {};
  if (prevObj !== null) {
    try {
      prevDoc = JSON.parse(await prevObj.text()) as Record<string, unknown>;
    } catch {
      return { status: 503, body: { error: 'lab_sweep_r2_corrupt' } };
    }
  }

  const prevRev = typeof prevDoc.revision === 'number' && Number.isInteger(prevDoc.revision) ? prevDoc.revision : 0;
  let merged: Record<string, unknown>;

  if (mergeLane === 'full' || !prevDoc.schema) {
    merged = {
      ...prevDoc,
      ...incoming,
      schema: 'ppl-lab-sweep-v1',
      revision: prevRev + 1,
      updated_at_utc:
        typeof incoming.updated_at_utc === 'string' ? incoming.updated_at_utc : new Date().toISOString(),
    };
    delete merged.merge_lane;
    delete merged.append_frames;
    delete merged.append_canaries;
    if (Array.isArray(prevDoc.frames) && Array.isArray(incoming.frames)) {
      merged.frames = dedupeAppendById(
        prevDoc.frames as SweepFrame[],
        incoming.frames as SweepFrame[],
        MAX_STORED_FRAMES
      );
    }
  } else {
    const prevPools =
      prevDoc.pools && typeof prevDoc.pools === 'object' ? (prevDoc.pools as Record<string, unknown>) : {};
    const incPools =
      incoming.pools && typeof incoming.pools === 'object' ? (incoming.pools as Record<string, unknown>) : {};
    const prevCanaries = Array.isArray(prevDoc.canaries) ? (prevDoc.canaries as Array<{ id?: unknown }>) : [];
    const incCanaries = Array.isArray(incoming.append_canaries)
      ? (incoming.append_canaries as Array<{ id?: unknown }>)
      : [];
    const prevFrames = Array.isArray(prevDoc.frames) ? (prevDoc.frames as SweepFrame[]) : [];
    const incFrames = Array.isArray(incoming.append_frames) ? (incoming.append_frames as SweepFrame[]) : [];

    merged = {
      ...prevDoc,
      schema: 'ppl-lab-sweep-v1',
      revision: prevRev + 1,
      updated_at_utc:
        typeof incoming.updated_at_utc === 'string' ? incoming.updated_at_utc : new Date().toISOString(),
      status: typeof incoming.status === 'string' ? incoming.status : prevDoc.status || 'LIVE',
      run_id: typeof incoming.run_id === 'string' ? incoming.run_id : prevDoc.run_id || 'overnight-combo-a',
      pools: { ...prevPools, ...incPools },
      canaries: dedupeAppendById(prevCanaries, incCanaries, 128),
      frames: dedupeAppendById(prevFrames, incFrames, MAX_STORED_FRAMES),
    };
    if (mergeLane === 'u1_c2' && incoming.c2 && typeof incoming.c2 === 'object') {
      merged.c2 = incoming.c2;
    }
    if (mergeLane === 'u1_c4' && incoming.c4 && typeof incoming.c4 === 'object') {
      merged.c4 = incoming.c4;
    }
    if (mergeLane === 'u2_c3a' && incoming.c3a && typeof incoming.c3a === 'object') {
      merged.c3a = incoming.c3a;
    }
    if (mergeLane === 'u3_ctrl' && incoming.ctrl && typeof incoming.ctrl === 'object') {
      merged.ctrl = incoming.ctrl;
    }
    if (mergeLane === 'u1_mdl' && incoming.mdl && typeof incoming.mdl === 'object') {
      merged.mdl = incoming.mdl;
    }
    if (incoming.budget && typeof incoming.budget === 'object') {
      const prevBud =
        prevDoc.budget && typeof prevDoc.budget === 'object' ? (prevDoc.budget as Record<string, unknown>) : {};
      merged.budget = { ...prevBud, ...(incoming.budget as Record<string, unknown>) };
    }
  }

  const outText = JSON.stringify(merged);
  if (outText.length > MAX_SWEEP_BYTES) {
    return { status: 400, body: { error: 'lab_sweep_merged_too_large' } };
  }
  const crc = crc32Hex(outText);
  const putOpts: {
    httpMetadata: { contentType: string };
    customMetadata: { crc32: string };
    onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string };
  } = {
    httpMetadata: { contentType: 'application/json; charset=utf-8' },
    customMetadata: { crc32: crc },
  };
  if (prevObj?.etag) {
    putOpts.onlyIf = { etagMatches: prevObj.etag };
  } else if (prevObj === null) {
    putOpts.onlyIf = { etagDoesNotMatch: '*' };
  }

  try {
    const putRes = await r2.put('head/lab-sweep.json', outText, putOpts);
    if (putRes === null) {
      return { status: 409, body: { error: 'lab_sweep_concurrent_write_conflict' } };
    }
  } catch (err) {
    const msg = String(err || '');
    if (msg.includes('412') || msg.toLowerCase().includes('precondition') || msg.toLowerCase().includes('etag')) {
      return { status: 409, body: { error: 'lab_sweep_concurrent_write_conflict' } };
    }
    return { status: 503, body: { error: 'lab_sweep_r2_write_failed' } };
  }

  return {
    status: 200,
    body: {
      ok: true,
      file: 'head/lab-sweep.json',
      lane: mergeLane,
      revision: merged.revision,
      bytes: outText.length,
      crc32: crc,
    },
  };
}
