// Stops a deploy that would put something else online than GitHub's newest `main`, or that changes scripts, styles or Wasm
// files but keeps the version number of the live site.
//
// wrangler uploads the folder as it is. On 2026-12-24, three versions went live that were not on GitHub, and the last one
// lacked a fix that was. So this folder has to be at the newest commit there, and the files that go online must not differ
// from it. Whether GitHub's check of that commit is green, you have to look up yourself.
//
// Browsers keep scripts, styles and Wasm files for a day (public/_headers) under `?v=<ASSET_REV>`. With an old number,
// returning visitors mix old and new files: on 2026-12-23 the glossary could stay empty that way.
//
// wrangler runs this before `npm run deploy` and `wrangler deploy`, also with --dry-run: see `build` in wrangler.jsonc.
// `watch_dir` there names `public` as well, because `wrangler dev` then only notices changes in the folders it names, and
// the Worker imports data from `public`.
//
// `npm run check:predeploy` runs the check alone. It changes no file and no branch, but it may download commits. If it can't
// compare, it stops the deploy as well.
// scripts/deploy_check.mjs (`npm run deploy:verify`) is the check of the live site after a deploy.
//
//   DEPLOY_ANYWAY=1      report, but don't stop: to repair the live site, to go back to an older version on purpose, or for
//                        a dry run
//   DEPLOY_CHECK_SITE    another address than the live site, for the tests
//   DEPLOY_CHECK_GITHUB  another repository than the one on GitHub, for the tests
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const ROOT = path.resolve(import.meta.dirname, '..');
const SITE = process.env.DEPLOY_CHECK_SITE || 'https://physproof.thisness.us';
// The public address, because `origin` can also be another folder. It needs no login, so git must not ask for one.
const GITHUB = process.env.DEPLOY_CHECK_GITHUB || 'https://github.com/mischa-thisness/physproof-live.git';
const GIT_ENV = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '', GIT_OPTIONAL_LOCKS: '0' };
// If the server falls silent, git ends by itself after 15 seconds. Stopped from outside, it would leave a process behind.
const GIT_CONFIG = ['credential.helper=', 'http.lowSpeedLimit=1', 'http.lowSpeedTime=15'].flatMap((setting) => ['-c', setting]);
const UPLOADED = ['public', 'src', 'wrangler.jsonc'];
const KEPT_BY_BROWSERS = /\.(js|css|wasm)$/;
// wrangler builds for these commands too, but they don't change the live site.
const OTHER_COMMANDS = ['dev', 'types', 'versions upload'];
const PARALLEL_REQUESTS = 12;
const LINES_LISTED = 20;
const LINE_LENGTH = 110;

const list = (lines) => [
  ...lines.slice(0, LINES_LISTED).map((line) => `  ${line.length > LINE_LENGTH ? `${line.slice(0, LINE_LENGTH)}…` : line}`),
  ...(lines.length > LINES_LISTED ? [`  … and ${lines.length - LINES_LISTED} more`] : []),
];

/** The lines that git prints. */
async function git(args, seconds = 20) {
  const options = { cwd: ROOT, env: GIT_ENV, timeout: seconds * 1000, maxBuffer: 1 << 26 };
  try {
    const { stdout } = await promisify(execFile)('git', [...GIT_CONFIG, ...args], options);
    return stdout.split('\n').filter(Boolean);
  } catch (err) {
    throw new Error(err.killed ? `git ${args[0]} took longer than ${seconds} s` : err.stderr?.match(/^fatal: (.*)/m)?.[1] || err.message);
  }
}

async function compareWithGitHub() {
  const [answer] = await git(['ls-remote', GITHUB, 'refs/heads/main']);
  if (!answer) throw new Error('it has no branch called main');
  const newest = answer.split('\t')[0];
  // Commits that this folder lacks can only be named after a download. By address, that moves no branch.
  await git(['cat-file', '-e', `${newest}^{commit}`]).catch(() =>
    git(['fetch', '--quiet', '--no-tags', '--no-write-fetch-head', '--no-auto-maintenance', GITHUB, 'refs/heads/main'], 60),
  );
  const [lacking, unpublished, changed] = await Promise.all([
    git(['log', '--format=%h %s', `HEAD..${newest}`]),
    git(['log', '--format=%h %s', `${newest}..HEAD`]),
    git(['status', '--porcelain', '--untracked-files=all', '--', ...UPLOADED]),
  ]);
  const rebuilt = changed.some((name) => name.endsWith('.wasm'));
  const problems = [
    [lacking, "Commits on GitHub's main that this folder lacks:", 'The site would go online without them. Get the newest main first.'],
    [
      unpublished,
      "Commits in this folder that are not on GitHub's main:",
      "Push them first, and deploy when GitHub's check is green. What is online should be there for everyone to look up.",
    ],
    [
      changed,
      'Uncommitted changes that wrangler would upload:',
      `Commit and push them, or undo them.${rebuilt ? "\n`npm run verify` rebuilds the Wasm files, and other tool versions give other bytes: `git restore 'public/*.wasm'` undoes that." : ''}`,
    ],
  ].filter(([lines]) => lines.length);
  if (!problems.length) return { ok: true, text: `This folder has GitHub's newest main (${newest.slice(0, 8)}).` };
  return { ok: false, text: problems.map(([lines, title, advice]) => [title, ...list(lines), advice].join('\n')).join('\n\n') };
}

// The site's telemetry counts visitors by this name. Without "node-fetch" it would take the check for a person.
const get = (address) =>
  fetch(SITE + address, {
    headers: { accept: 'text/html, */*', 'user-agent': 'physproof-live-deploy-check (node-fetch)' },
    signal: AbortSignal.timeout(20_000),
  });

async function readLiveVersion() {
  const res = await get('/');
  const version = (await res.text()).match(/\/app\.js\?v=([\w.-]+)/)?.[1];
  if (!res.ok || !version) throw new Error(`the start page answered ${res.status} and ${version ? `names v${version}` : 'names no version'}`);
  return version;
}

async function findChangedFiles(version) {
  const names = fs
    .readdirSync(path.join(ROOT, 'public'), { recursive: true })
    .map((name) => name.split(path.sep).join('/'))
    .filter((name) => KEPT_BY_BROWSERS.test(name));
  const changed = [];
  const compare = async (name) => {
    const res = await get(`/${name}?v=${version}`);
    const live = Buffer.from(await res.arrayBuffer());
    if (res.status === 404) return; // A new file: no browser has an old copy.
    if (!res.ok) throw new Error(`/${name} answered ${res.status}`);
    if (res.headers.get('x-corpus-source') === 'r2') return; // Served from storage, so a deploy doesn't change it.
    if (!live.equals(fs.readFileSync(path.join(ROOT, 'public', name)))) changed.push(name);
  };
  await Promise.all(
    Array.from({ length: PARALLEL_REQUESTS }, async () => {
      while (names.length) await compare(names.pop());
    }),
  );
  return changed.sort();
}

async function compareWithSite() {
  const own = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8').match(/const ASSET_REV = '([^']+)'/)?.[1];
  if (!own) throw new Error('src/worker.ts names no ASSET_REV');
  const live = await readLiveVersion();
  const order = own.localeCompare(live, 'en', { numeric: true });
  if (order > 0) return { ok: true, text: `v${own} is new (v${live} is live).` };
  if (order < 0) {
    return {
      ok: false,
      text: [
        `This folder has v${own}, but v${live} is live. The deploy would bring the older version back.`,
        `Get the newest main first. If GitHub has no v${live} either, whoever deployed it has to push it.`,
      ].join('\n'),
    };
  }
  const changed = await findChangedFiles(live);
  if (!changed.length) return { ok: true, text: `v${own} stays, and no script, style or Wasm file differs from the live site.` };
  return {
    ok: false,
    text: [
      `v${own} is already live, and ${changed.length === 1 ? 'this file differs' : `these ${changed.length} files differ`} from the live site:`,
      ...list(changed),
      'Browsers keep the old copies for a day, so returning visitors would mix old and new files.',
      'If the changes are yours, raise the number first: in package.json, server.json, src/agent_interop.ts, src/worker.ts',
      '(ASSET_REV, and ROOT_CACHE_PATH by 1) and tests/wasm_and_worker.test.mjs. Then run `npm run sync:copy`.',
      'If they are not, this folder is behind the live site: get the newest main first.',
    ].join('\n'),
  };
}

if (!OTHER_COMMANDS.includes(process.env.WRANGLER_COMMAND)) {
  const unable = (address) => (err) => ({
    ok: false,
    text: `Could not compare with ${address}: ${err.message}${err.cause ? ` (${err.cause.message || err.cause.code})` : ''}.`,
  });
  const results = await Promise.all([compareWithGitHub().catch(unable(GITHUB)), compareWithSite().catch(unable(SITE))]);
  const ok = results.every((result) => result.ok);
  const text = results
    .sort((a, b) => a.ok - b.ok) // Problems first.
    .map((result) => result.text)
    .join(ok ? ' ' : '\n\n');
  if (ok) {
    console.log(`Deploy check: ${text}`);
  } else if (process.env.DEPLOY_ANYWAY === '1') {
    console.warn(`Deploy check: going on because of DEPLOY_ANYWAY=1. ${text}`);
  } else {
    console.error(`Deploy check: STOP. ${text}`);
    console.error('\nTo repair the live site, to go back to an older version on purpose, or for a dry run, set DEPLOY_ANYWAY=1.');
    process.exitCode = 1;
  }
}
