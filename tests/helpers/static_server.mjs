import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const PUB = path.resolve(import.meta.dirname, '../../public');

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.wasm': 'application/wasm',
  '.bin': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.gz': 'application/gzip',
};

/**
 * Serves `public/`. `live` maps the paths of files that change between releases, and requests such as `?log=builds`, to
 * their content (bytes or JSON), cached as on the site, or to null if they fail to load. An answer without `limit` and
 * `offset` in its name is for every page. `hold` maps paths to promises that their answers wait for. `requests` lists what was asked for, and by which file.
 */
export function startStaticServer(live = {}, hold = {}) {
  let pending = 0;
  const requests = [];
  const srv = http.createServer(async (req, res) => {
    pending++;
    res.on('close', () => pending--);
    const u = new URL(req.url, 'http://127.0.0.1');
    requests.push({ pathname: u.pathname, search: u.search, by: req.headers.referer });
    if (hold[u.pathname]) await hold[u.pathname];
    const [request] = u.search.match(/^\?(log|message)=[\w-]+/) ?? [];
    const anyPage = u.search.replace(/&(limit|offset)=\d+/g, '');
    let p = [u.search, anyPage, request].find((name) => live[name] !== undefined) ?? u.pathname;
    if (request && p === u.pathname) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        u.searchParams.get('log') === 'status'
          ? JSON.stringify({ rooms: {} })
          : JSON.stringify({ events: [], sessions: [], human_totals: {}, agent_totals: {}, totals: {} })
      );
      return;
    }
    if (p === '/' || p === '') p = '/index.html';
    if (live[p] === null) {
      res.writeHead(503);
      res.end();
      return;
    }
    if (live[p]) {
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(p)] ?? MIME['.json'],
        'Cache-Control': request ? 'no-store' : 'public, max-age=120, stale-while-revalidate=86400',
      });
      res.end(Buffer.isBuffer(live[p]) ? live[p] : JSON.stringify(live[p]));
      return;
    }
    let fp = path.join(PUB, p);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      const alt = path.join(PUB, 'data', p.replace(/^\/+/, ''));
      if (fs.existsSync(alt) && !fs.statSync(alt).isDirectory()) fp = alt;
    }
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
      res.writeHead(404);
      res.end('not found');
      return;
    }
    const ext = path.extname(fp);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port, requests, pending: () => pending }));
  });
}
