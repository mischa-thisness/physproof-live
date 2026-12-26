// The real TelemetryHub in Node, with its tables in memory. Import it before anything from `src/`.
import { DatabaseSync } from 'node:sqlite';
import './worker.mjs'; // resolves the imports that Wrangler resolves

export async function openTelemetryHub(env = {}) {
  globalThis.WebSocketRequestResponsePair ||= class {};
  const { TelemetryHub } = await import('../../src/telemetry_hub.ts');
  const db = new DatabaseSync(':memory:');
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
  const hub = new TelemetryHub(ctx, env);
  await ready;
  return { hub, db };
}
