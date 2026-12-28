// The real TelemetryHub and LiveTraceRoom in Node, with their tables in memory. Import it before anything from `src/`.
import { DatabaseSync } from 'node:sqlite';
import './worker.mjs'; // resolves the imports that Wrangler resolves

async function open(Durable, env, db = new DatabaseSync(':memory:')) {
  const exec = (text, ...values) => {
    if (!values.length && /;\s*\S/.test(text)) {
      db.exec(text);
      return { toArray: () => [], one: () => null };
    }
    const rows = db.prepare(text).all(...values);
    return { toArray: () => rows, one: () => rows[0], [Symbol.iterator]: () => rows[Symbol.iterator]() };
  };
  let ready;
  const ctx = {
    storage: { sql: { exec, databaseSize: 0 }, setAlarm: async () => {}, getAlarm: async () => null },
    blockConcurrencyWhile: (run) => (ready = run()),
    getWebSockets: () => [],
    setWebSocketAutoResponse() {},
    waitUntil() {},
  };
  const object = new Durable(ctx, env);
  await ready;
  return { object, db };
}

export async function openTelemetryHub(env = {}) {
  globalThis.WebSocketRequestResponsePair ||= class {};
  const { TelemetryHub } = await import('../../src/telemetry_hub.ts');
  const { object, db } = await open(TelemetryHub, env);
  return { hub: object, db };
}

/** `oldDb` is a room that an earlier version of the code has left. */
export async function openLiveRoom(env = {}, oldDb = undefined) {
  globalThis.WebSocketRequestResponsePair ||= class {};
  const { LiveTraceRoom } = await import('../../src/live_trace_room.ts');
  const { object, db } = await open(LiveTraceRoom, env, oldDb);
  return { room: object, db };
}
