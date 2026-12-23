// Runs the real Worker in Node: the same routes and upload checks as the live site, with its storage in memory.
import fs from 'node:fs';
import http from 'node:http';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { buffer } from 'node:stream/consumers';

const PUBLIC = path.resolve(import.meta.dirname, '..', '..', 'public');
export const SYNC_TOKEN = 'token-for-tests';

// Wrangler resolves these imports when it bundles the Worker: Cloudflare's own module, paths without `.ts`, and Wasm files.
registerHooks({
  resolve(spec, context, next) {
    if (spec === 'cloudflare:workers') return { shortCircuit: true, url: 'data:text/javascript,export class DurableObject {}' };
    return next(/^\.{1,2}\/[^.]+$/.test(spec) ? `${spec}.ts` : spec, context);
  },
  load(url, context, next) {
    if (!url.endsWith('.wasm')) return next(url, context);
    const source = `import fs from 'node:fs'; export default new WebAssembly.Module(fs.readFileSync(new URL(${JSON.stringify(url)})));`;
    return { shortCircuit: true, format: 'module', source };
  },
});

/** Serves the site on a local port until test `t` ends. `storage` maps each R2 key to its content, `secrets` are further tokens and keys. */
export async function serveSite(t, storage, secrets = {}) {
  const { default: worker } = await import('../../src/worker.ts');
  const env = {
    SYNC_TOKEN,
    ...secrets,
    CORPUS_R2: {
      get: async (key) => (storage.has(key) ? Object.assign(new Response(storage.get(key)), { httpEtag: '"test"' }) : null),
      put: async (key, content) => { storage.set(key, content); },
    },
    ASSETS: {
      fetch: async (request) => {
        const file = path.join(PUBLIC, new URL(request.url).pathname);
        return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('not found', { status: 404 });
      },
    },
    LIVE_TRACE: {
      getByName: () => ({ ingest: async ({ build }) => ({ ok: true, build }), getStatus: async () => ({}), getBuildHeader: async () => null }),
    },
    TELEMETRY_HUB: { getByName: () => ({ record: async () => ({}) }) },
    ANALYTICS: { writeDataPoint() {} },
  };
  const server = http.createServer(async (req, res) => {
    const body = req.method === 'GET' ? undefined : await buffer(req);
    const request = new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body });
    const response = await worker.fetch(request, env, { waitUntil() {}, passThroughOnException() {} });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}
