// A deploy has to stop if it changes files that browsers keep under the number of the live site. In most of these tests, a
// small server plays the live site, and a copy of scripts/predeploy_check.mjs runs in a folder with made-up files.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { classifyTelemetryActor } from '../src/actor_classify.ts';
import { closeServer } from './helpers/chrome.mjs';
import { serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPT = path.join('scripts', 'predeploy_check.mjs');
const LIVE_FILES = { 'app.js': 'script', 'app.css': 'style', 'core.wasm': 'wasm', 'lab/part.js': 'part', 'page.html': 'page', 'data/x.json': '{}' };
const { DEPLOY_ANYWAY, WRANGLER_COMMAND, ...ENV } = process.env;

/** Plays the live site. `answers` replaces single answers, as `{ 'app.js': { status: 503 } }`; '' is the start page. */
async function startSite(t, { version = '1.2.9', answers = {} } = {}) {
  const asked = [];
  const visitors = new Set();
  const srv = http.createServer((req, res) => {
    asked.push(req.url);
    visitors.add(req.headers['user-agent']);
    const name = new URL(req.url, 'http://x').pathname.slice(1);
    const page = `<link href="/app.css?v=${version}"><script type="module" src="/app.js?v=${version}"></script>`;
    const body = name === '' ? page : LIVE_FILES[name];
    const answer = { status: body === undefined ? 404 : 200, headers: {}, body: body ?? 'Not found', ...answers[name] };
    res.writeHead(answer.status, answer.headers);
    res.end(answer.body);
  });
  await new Promise((resolve) => { srv.listen(0, '127.0.0.1', resolve); });
  t.after(() => closeServer(srv));
  return { address: `http://127.0.0.1:${srv.address().port}`, asked, visitors };
}

function makeFolder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-deploy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const run = (args, options) =>
  new Promise((resolve) => {
    execFile(process.execPath, args, options, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, text: stdout + stderr }));
  });

/** Runs the check in a folder that has the live files and the number `own`, except for `changes`. */
async function check(t, { own = '1.2.9', changes = {}, env = {}, ...live }) {
  const dir = makeFolder(t);
  const files = Object.entries({ ...LIVE_FILES, ...changes }).map(([name, content]) => [`public/${name}`, content]);
  files.push(['src/worker.ts', `const ASSET_REV = '${own}';\n`], [SCRIPT, fs.readFileSync(path.join(ROOT, SCRIPT))]);
  for (const [name, content] of files) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), content);
  }
  const { address, ...site } = await startSite(t, live);
  return { ...(await run([SCRIPT], { cwd: dir, env: { ...ENV, DEPLOY_CHECK_SITE: address, ...env } })), ...site };
}

const GOES_ON = {
  'nothing changed': [{}, /v1\.2\.9 stays/],
  'only a page and data changed, which browsers do not keep': [{ changes: { 'page.html': 'new', 'data/x.json': '{"a":1}' } }, /v1\.2\.9 stays/],
  'a new file, which no browser has yet': [{ changes: { 'new.js': 'new' } }, /v1\.2\.9 stays/],
  'changed files under a new number': [{ own: '1.2.10', changes: { 'app.js': 'new' } }, /v1\.2\.10 is new \(v1\.2\.9 is live\)/],
};

const STOPS = {
  'a changed script': [{ changes: { 'app.js': 'new' } }, /v1\.2\.9 is already live, and this file differs from the live site:\n {2}app\.js\n/],
  'a changed style sheet': [{ changes: { 'app.css': 'new' } }, /this file differs from the live site:\n {2}app\.css\n/],
  'a changed script in a folder': [{ changes: { 'lab/part.js': 'new' } }, /this file differs from the live site:\n {2}lab\/part\.js\n/],
  'a changed Wasm file, with the way back after npm run verify': [
    { changes: { 'core.wasm': 'rebuilt', 'app.js': 'new' } },
    /these 2 files differ from the live site:\n {2}app\.js\n {2}core\.wasm\n[^]*git restore 'public\/\*\.wasm'/,
  ],
  'DEPLOY_ANYWAY is set, but not to 1': [{ changes: { 'app.js': 'new' }, env: { DEPLOY_ANYWAY: '0' } }, /v1\.2\.9 is already live/],
  'an older number, although no file changed': [{ own: '1.2.8' }, /This folder has v1\.2\.8, but v1\.2\.9 is live/],
  'an older number that only looks higher': [{ version: '1.2.10' }, /This folder has v1\.2\.9, but v1\.2\.10 is live/],
  // Without an answer, nobody knows whether files changed.
  'the start page fails': [{ answers: { '': { status: 500 } } }, /Could not compare with http[^]*the start page answered 500/],
  'the start page names no number': [{ answers: { '': { body: '<p>Hello</p>' } } }, /Could not compare with http[^]*names no version/],
  'one script fails to load': [{ answers: { 'lab/part.js': { status: 503 } } }, /Could not compare with http[^]*\/lab\/part\.js answered 503/],
  'the live site is out of reach': [{ env: { DEPLOY_CHECK_SITE: 'http://127.0.0.1:1' } }, /Could not compare with http:\/\/127\.0\.0\.1:1: /],
  'the Worker names no number': [{ own: '' }, /Could not compare with http[^]*src\/worker\.ts names no ASSET_REV/],
};

describe('Check before a deploy', { concurrency: 6 }, () => {
  for (const [name, [options, message]] of Object.entries(GOES_ON)) {
    test(`goes on: ${name}`, async (t) => {
      const { code, text } = await check(t, options);
      assert.match(text, message);
      assert.equal(code, 0, text);
    });
  }

  for (const [name, [options, message]] of Object.entries(STOPS)) {
    test(`stops: ${name}`, async (t) => {
      const [{ code, text }, forced] = await Promise.all([check(t, options), check(t, { ...options, env: { ...options.env, DEPLOY_ANYWAY: '1' } })]);
      assert.match(text, message);
      assert.match(text, /^Deploy check: STOP\. [^]*set DEPLOY_ANYWAY=1/);
      assert.equal(code, 1, text);
      assert.match(forced.text, message, 'DEPLOY_ANYWAY=1 has to report what the check found');
      assert.doesNotMatch(forced.text, /STOP/);
      assert.equal(forced.code, 0, forced.text);
    });
  }

  test('asks for every kind of file that public/_headers lets browsers keep, under the live number', async (t) => {
    const { asked, visitors } = await check(t, {});
    assert.deepEqual(asked.sort(), ['/', '/app.css?v=1.2.9', '/app.js?v=1.2.9', '/core.wasm?v=1.2.9', '/lab/part.js?v=1.2.9']);
    for (const ua of visitors) assert.equal(classifyTelemetryActor({ ua, path: '/', access_mode: 'edge-http' }).actor_class, 'bot', `The site would count "${ua}" as a person`);
    const headers = fs.readFileSync(path.join(ROOT, 'public', '_headers'), 'utf8');
    const kept = [...headers.matchAll(/^\/\*\.(\w+)\n(?: .*\n)*? +Cache-Control: .*max-age=(\d+)/gm)].filter(([, , seconds]) => seconds > 3600);
    assert.deepEqual(kept.map(([, kind]) => kind).sort(), ['css', 'js', 'wasm'], 'Other kinds than before: adapt KEPT_BY_BROWSERS and this test');
  });

  test('does nothing when wrangler builds for something else', async (t) => {
    for (const command of ['dev', 'types', 'versions upload']) {
      const { code, text, asked } = await check(t, { changes: { 'app.js': 'new' }, env: { WRANGLER_COMMAND: command } });
      assert.deepEqual({ code, text, asked }, { code: 0, text: '', asked: [] }, command);
    }
  });

  // The made-up site above can't show whether the real one still names its number and marks files from storage the same way.
  test('finds no difference between this folder and the real Worker, whatever soc.wasm is in storage', async (t) => {
    const site = await serveSite(t, new Map([['soc/soc.wasm', Buffer.from('uploaded later')]]));
    const { code, text } = await run([SCRIPT], { cwd: ROOT, env: { ...ENV, DEPLOY_CHECK_SITE: site } });
    assert.match(text, /stays, and no script, style or Wasm file differs/);
    assert.equal(code, 0, text);
  });

  test('is run by wrangler before a deploy, and a stop is final', async (t) => {
    const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    const wrangler = path.resolve(path.dirname(fileURLToPath(import.meta.resolve('wrangler'))), '..', 'bin', 'wrangler.js');
    const deploy = async (version) => {
      const { address } = await startSite(t, { version, answers: { 'app.js': { body: 'other' } } });
      const dir = makeFolder(t);
      const quiet = { WRANGLER_LOG_PATH: dir, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', NO_COLOR: '1' };
      return run([wrangler, 'deploy', '--dry-run', '--outdir', path.join(dir, 'out')], { cwd: ROOT, env: { ...ENV, ...quiet, DEPLOY_CHECK_SITE: address } });
    };
    const [same, next] = await Promise.all([deploy(own), deploy('0.0.1')]);
    assert.match(same.text, /Deploy check: STOP\./);
    assert.doesNotMatch(same.text, /Total Upload/, 'wrangler went on');
    assert.notEqual(same.code, 0);
    assert.match(next.text, /Deploy check: v[\d.]+ is new \(v0\.0\.1 is live\)[^]*Total Upload/);
    assert.equal(next.code, 0, next.text);
  });
});
