// Headless Chrome helper shared by the browser tests. `node --test` waits for each test file's
// process to exit, so anything left open here (browser, pipe, server, timer) hangs the whole suite.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const LAUNCH_TIMEOUT_MS = 30_000;
const CDP_TIMEOUT_MS = 20_000;

export function findChromeBinary() {
  const candidates = [
    process.env.CHROME_BIN,
    '/opt/chrome-for-testing/current/chrome',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/google-chrome',
  ];
  return candidates.find((c) => c && fs.existsSync(c)) || null;
}

export function closeServer(srv) {
  srv.close();
  srv.closeAllConnections();
}

export async function launchChrome(chromeBin, { timeoutMs = LAUNCH_TIMEOUT_MS } = {}) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-chrome-'));
  // Own process group: /usr/bin/google-chrome-stable is a shell wrapper, so killing one pid can leave helpers behind.
  const proc = spawn(
    chromeBin,
    ['--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--remote-debugging-port=0', `--user-data-dir=${tmpDir}`, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'], detached: true }
  );
  const exited = new Promise((r) => { proc.once('exit', r); proc.once('error', r); });
  const killGroup = (sig) => { try { process.kill(-proc.pid, sig); } catch {} };

  const shutdown = async () => {
    if (proc.pid) {
      killGroup('SIGTERM');
      let timer;
      await Promise.race([exited, new Promise((r) => { timer = setTimeout(r, 2000); })]);
      clearTimeout(timer);
      killGroup('SIGKILL');
    }
    proc.stderr.destroy();
    fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  };

  let buf = '';
  let timer;
  try {
    const wsUrl = await new Promise((res, rej) => {
      timer = setTimeout(() => rej(new Error(`Chrome not ready after ${timeoutMs} ms: ${buf.slice(-800)}`)), timeoutMs);
      proc.once('error', rej);
      proc.once('exit', (code, sig) => rej(new Error(`Chrome exited before it was ready (${sig || code}): ${buf.slice(-800)}`)));
      proc.stderr.on('data', (d) => {
        if (buf.length < 65_536) buf += d.toString();
        const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (m) res(m[1]);
      });
    });
    return { cdpPort: Number(new URL(wsUrl).port), shutdown };
  } catch (err) {
    await shutdown();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function openCdpPage(cdpPort, url) {
  const http = (p, init = {}) => fetch(`http://127.0.0.1:${cdpPort}${p}`, { ...init, signal: AbortSignal.timeout(CDP_TIMEOUT_MS) });
  const created = await http(`/json/new?${encodeURIComponent(url)}`, { method: 'PUT' }).then((r) => r.json());
  const ws = new WebSocket(created.webSocketDebuggerUrl);
  const pending = new Map();
  const failAll = (why) => {
    for (const { rej } of pending.values()) rej(new Error(why));
    pending.clear();
  };
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', () => rej(new Error('CDP socket failed to open')), { once: true });
  });
  ws.addEventListener('close', () => failAll('CDP socket closed (page or browser went away)'));
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    const p = msg.id && pending.get(msg.id);
    if (!p) return;
    if (msg.error) p.rej(new Error(msg.error.message));
    else p.res(msg.result);
  });

  let nextId = 1;
  const send = (method, params = {}) => {
    const id = nextId++;
    let timer;
    return new Promise((res, rej) => {
      timer = setTimeout(
        () => rej(new Error(`CDP ${method} got no reply in ${CDP_TIMEOUT_MS} ms: ${String(params.expression || params.url || '').slice(0, 160)}`)),
        CDP_TIMEOUT_MS
      );
      pending.set(id, { res, rej });
      ws.send(JSON.stringify({ id, method, params }));
    }).finally(() => {
      clearTimeout(timer);
      pending.delete(id);
    });
  };
  const evalJs = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ': ' + JSON.stringify(r.exceptionDetails.exception));
    return r.result?.value;
  };
  const close = async () => {
    try { ws.close(); } catch {}
    await http(`/json/close/${created.id}`).catch(() => {});
  };
  try {
    await send('Page.enable');
    await send('Runtime.enable');
    // A new tab starts on about:blank. A script still running there dies when the real page takes over.
    const deadline = Date.now() + CDP_TIMEOUT_MS;
    while (url !== 'about:blank' && (await evalJs('location.href')) === 'about:blank') {
      if (Date.now() > deadline) throw new Error(`The tab stayed on about:blank: ${url}`);
      await new Promise((r) => setTimeout(r, 10));
    }
  } catch (err) {
    await close();
    throw err;
  }
  return { send, evalJs, close };
}
