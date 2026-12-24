// A deploy has to stop if it would put something else online than GitHub's newest main, or if it changes files that browsers
// keep under the number of the live site. In most of these tests, a small server plays the live site, a second repository
// plays GitHub, and a copy of scripts/predeploy_check.mjs runs in a repository with made-up files.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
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
// Git sets GIT_DIR and friends while a hook runs. Left in place, the commands below would change this repository.
const clean = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(GIT_|DEPLOY_ANYWAY$|WRANGLER_COMMAND$)/.test(name)));
const ENV = { ...clean, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_SYSTEM: os.devNull,
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com' };
const git = (dir, ...args) => execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', env: ENV }).trim();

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

/**
 * Runs the check in a repository that has the live files and the number `own`, except for `changes`. It is GitHub's newest
 * main, except for the commits titled `onlyOnGitHub` and `onlyHere` and for the files in `uncommitted`.
 */
async function check(t, { own = '1.2.9', changes = {}, onlyOnGitHub = [], onlyHere = [], uncommitted = {}, env = {}, ...live }) {
  const dir = makeFolder(t);
  const folder = path.join(dir, 'site');
  const github = path.join(dir, 'github.git');
  const write = (files) => {
    for (const [name, content] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
      fs.writeFileSync(path.join(folder, name), content);
    }
  };
  write(Object.fromEntries(Object.entries({ ...LIVE_FILES, ...changes }).map(([name, content]) => [`public/${name}`, content])));
  write({ 'src/worker.ts': `const ASSET_REV = '${own}';\n`, 'wrangler.jsonc': '{}', 'README.md': 'x', [SCRIPT]: fs.readFileSync(path.join(ROOT, SCRIPT)) });
  git(dir, 'init', '-q', '-b', 'main', folder);
  git(folder, 'add', '-A');
  git(folder, 'commit', '-qm', 'base');
  git(dir, 'clone', '-q', '--bare', folder, github);
  for (const title of onlyOnGitHub) git(github, 'update-ref', 'refs/heads/main', git(github, 'commit-tree', '-p', 'main', '-m', title, 'main^{tree}'));
  for (const title of onlyHere) git(folder, 'commit', '-q', '--allow-empty', '-m', title);
  write(uncommitted);

  const state = () => [git(folder, 'for-each-ref'), git(folder, 'status', '--porcelain'), ...fs.readdirSync(path.join(folder, '.git'))].join('\n');
  const before = state();
  const { address, ...site } = await startSite(t, live);
  const result = await run([SCRIPT], { cwd: folder, env: { ...ENV, DEPLOY_CHECK_SITE: address, DEPLOY_CHECK_GITHUB: github, ...env } });
  assert.equal(state(), before, 'The check must not change the folder or its branches');
  return { ...result, ...site };
}

const GOES_ON = {
  'nothing changed': [{}, /v1\.2\.9 stays/],
  'only a page and data changed, which browsers do not keep': [{ changes: { 'page.html': 'new', 'data/x.json': '{"a":1}' } }, /v1\.2\.9 stays/],
  'a new file, which no browser has yet': [{ changes: { 'new.js': 'new' } }, /v1\.2\.9 stays/],
  'changed files under a new number': [{ own: '1.2.10', changes: { 'app.js': 'new' } }, /v1\.2\.10 is new \(v1\.2\.9 is live\)/],
  'the newest main': [{}, /This folder has GitHub's newest main \(\w{8}\)/],
  'uncommitted changes in files that do not go online': [{ uncommitted: { 'README.md': 'new', 'tests/new.test.mjs': 'new' } }, /has GitHub's newest main/],
};

const STOPS = {
  'a changed script': [{ changes: { 'app.js': 'new' } }, /v1\.2\.9 is already live, and this file differs from the live site:\n {2}app\.js\n/],
  'a changed style sheet': [{ changes: { 'app.css': 'new' } }, /this file differs from the live site:\n {2}app\.css\n/],
  'a changed script in a folder': [{ changes: { 'lab/part.js': 'new' } }, /this file differs from the live site:\n {2}lab\/part\.js\n/],
  'a changed Wasm file and a changed script': [
    { changes: { 'core.wasm': 'rebuilt', 'app.js': 'new' } },
    /these 2 files differ from the live site:\n {2}app\.js\n {2}core\.wasm\n/,
  ],
  'DEPLOY_ANYWAY is set, but not to 1': [{ changes: { 'app.js': 'new' }, env: { DEPLOY_ANYWAY: '0' } }, /v1\.2\.9 is already live/],
  'an older number, although no file changed': [{ own: '1.2.8' }, /This folder has v1\.2\.8, but v1\.2\.9 is live[^]*If GitHub has no v1\.2\.9 either, whoever deployed it has to push it/],
  'an older number that only looks higher': [{ version: '1.2.10' }, /This folder has v1\.2\.9, but v1\.2\.10 is live/],
  // Without an answer, nobody knows whether files changed.
  'the start page fails': [{ answers: { '': { status: 500 } } }, /Could not compare with http[^]*the start page answered 500/],
  'the start page names no number': [{ answers: { '': { body: '<p>Hello</p>' } } }, /Could not compare with http[^]*names no version/],
  'one script fails to load': [{ answers: { 'lab/part.js': { status: 503 } } }, /Could not compare with http[^]*\/lab\/part\.js answered 503/],
  'the live site is out of reach': [{ env: { DEPLOY_CHECK_SITE: 'http://127.0.0.1:1' } }, /Could not compare with http:\/\/127\.0\.0\.1:1: /],
  'the Worker names no number': [{ own: '' }, /Could not compare with http[^]*src\/worker\.ts names no ASSET_REV/],

  // A new number says nothing about where the files come from.
  'a commit that is only on GitHub': [
    { own: '1.2.10', onlyOnGitHub: ['fix: the sizes'] },
    /Commits on GitHub's main that this folder lacks:\n {2}\w+ fix: the sizes\nThe site would go online without them\. Get the newest main first\./,
  ],
  'a commit that is not on GitHub': [
    { own: '1.2.10', onlyHere: ['release: 1.2.10'] },
    /Commits in this folder that are not on GitHub's main:\n {2}\w+ release: 1\.2\.10\nPush them first, and deploy when GitHub's check is green\./,
  ],
  'commits on both sides, as with v0.19.42': [
    { own: '1.2.10', onlyOnGitHub: ['fix: one', 'fix: two'], onlyHere: ['release: 1.2.9', 'release: 1.2.10'] },
    /that this folder lacks:\n {2}\w+ fix: two\n {2}\w+ fix: one\n[^]*that are not on GitHub's main:\n {2}\w+ release: 1\.2\.10\n {2}\w+ release: 1\.2\.9\n/,
  ],
  'uncommitted changes in files that go online': [
    { own: '1.2.10', uncommitted: { 'public/app.js': 'new', 'public/new/a.js': 'new', 'src/worker.ts': "const ASSET_REV = '1.2.11';", 'wrangler.jsonc': '{ }' } },
    /Uncommitted changes that wrangler would upload:\n {3}M public\/app\.js\n {3}M src\/worker\.ts\n {3}M wrangler\.jsonc\n {2}\?\? public\/new\/a\.js\n/,
  ],
  'a rebuilt Wasm file, with the way back after npm run verify': [
    { own: '1.2.10', uncommitted: { 'public/core.wasm': 'rebuilt' } },
    /Uncommitted changes that wrangler would upload:\n {3}M public\/core\.wasm\n[^]*git restore 'public\/\*\.wasm'/,
  ],
  'GitHub is out of reach': [{ own: '1.2.10', env: { DEPLOY_CHECK_GITHUB: 'http://127.0.0.1:1/x.git' } }, /Could not compare with http:\/\/127\.0\.0\.1:1\/x\.git: unable to access/],
  'the address is no repository': [{ own: '1.2.10', env: { DEPLOY_CHECK_GITHUB: os.devNull } }, /Could not compare with [^\n]*does not appear to be a git repository/],
  'the folder is no repository': [{ own: '1.2.10', env: { GIT_DIR: 'nowhere' } }, /Could not compare with [^\n]*github\.git: not a git repository/],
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
      assert.match(text, /^Deploy check: STOP\. (?!This folder has GitHub's newest main)[^]*set DEPLOY_ANYWAY=1/, 'The problem comes first');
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

  // Editors set `GIT_ASKPASS` to a window of their own, and a credential helper may open a keychain.
  test('gives up when it would need a password, and asks nobody', async (t) => {
    const srv = http.createServer((req, res) => res.writeHead(401, { 'www-authenticate': 'Basic realm="x"' }).end());
    await new Promise((resolve) => { srv.listen(0, '127.0.0.1', resolve); });
    t.after(() => closeServer(srv));
    const dir = makeFolder(t);
    const [window, config] = [path.join(dir, 'ask.sh'), path.join(dir, 'config')];
    fs.writeFileSync(window, `#!/bin/sh\ntouch '${dir}/asked'\necho secret\n`, { mode: 0o755 });
    fs.writeFileSync(config, `[credential]\n\thelper = "!sh '${window}'"\n`);
    const env = { DEPLOY_CHECK_GITHUB: `http://127.0.0.1:${srv.address().port}/x.git`, GIT_ASKPASS: window, GIT_CONFIG_GLOBAL: config };
    const { code, text } = await check(t, { env });
    assert.match(text, /Could not compare with http[^\n]*terminal prompts disabled/);
    assert.equal(code, 1, text);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['ask.sh', 'config'], 'git asked for a password');
  });

  // The last two tests run in this folder, which may well have changes of its own. So they go on whatever GitHub's part says.
  const IN_THIS_FOLDER = { ...ENV, DEPLOY_ANYWAY: '1', DEPLOY_CHECK_GITHUB: os.devNull };

  // The made-up site above can't show whether the real one still names its number and marks files from storage the same way.
  test('finds no difference between this folder and the real Worker, whatever soc.wasm is in storage', async (t) => {
    const site = await serveSite(t, new Map([['soc/soc.wasm', Buffer.from('uploaded later')]]));
    const { code, text } = await run([SCRIPT], { cwd: ROOT, env: { ...IN_THIS_FOLDER, DEPLOY_CHECK_SITE: site } });
    assert.match(text, /stays, and no script, style or Wasm file differs/);
    assert.equal(code, 0, text);
  });

  test('is run by wrangler before a deploy, and a stop is final', async (t) => {
    const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
    const wrangler = path.resolve(path.dirname(fileURLToPath(import.meta.resolve('wrangler'))), '..', 'bin', 'wrangler.js');
    const deploy = async (version, env) => {
      const { address } = await startSite(t, { version, answers: { 'app.js': { body: 'other' } } });
      const dir = makeFolder(t);
      const quiet = { WRANGLER_LOG_PATH: dir, WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true', NO_COLOR: '1' };
      return run([wrangler, 'deploy', '--dry-run', '--outdir', path.join(dir, 'out')], { cwd: ROOT, env: { ...env, ...quiet, DEPLOY_CHECK_SITE: address } });
    };
    const [same, next] = await Promise.all([deploy(own, { ...IN_THIS_FOLDER, DEPLOY_ANYWAY: '' }), deploy('0.0.1', IN_THIS_FOLDER)]);
    assert.match(same.text, /Deploy check: STOP\./);
    assert.doesNotMatch(same.text, /Total Upload/, 'wrangler went on');
    assert.notEqual(same.code, 0);
    assert.match(next.text, /Deploy check: going on [^]*v[\d.]+ is new \(v0\.0\.1 is live\)[^]*Total Upload/);
    assert.equal(next.code, 0, next.text);
  });
});
