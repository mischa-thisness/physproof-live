// Stops a deploy that changes scripts, styles or Wasm files but keeps the version number of the live site.
//
// Browsers keep these files for a day (public/_headers), most of them under `?v=<ASSET_REV>`. With an old number,
// returning visitors mix old and new files: on 2026-12-23 the glossary could stay empty that way.
//
// wrangler runs this before `npm run deploy` and `wrangler deploy`, also with --dry-run: see `build` in wrangler.jsonc.
// `watch_dir` there names `public` as well, because `wrangler dev` then only notices changes in the folders it names, and
// the Worker imports data from `public`.
//
// `npm run check:predeploy` runs the check alone. It only reads. If it can't compare, it stops the deploy as well.
// scripts/deploy_check.mjs (`npm run deploy:verify`) is the check of the live site after a deploy.
//
//   DEPLOY_ANYWAY=1      report, but don't stop: to repair the live site, or to go back to an older version on purpose
//   DEPLOY_CHECK_SITE    another address than the live site, for the tests
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SITE = process.env.DEPLOY_CHECK_SITE || 'https://physproof.thisness.us';
const KEPT_BY_BROWSERS = /\.(js|css|wasm)$/;
// wrangler builds for these commands too, but they don't change the live site.
const OTHER_COMMANDS = ['dev', 'types', 'versions upload'];
const PARALLEL_REQUESTS = 12;
const FILES_LISTED = 20;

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

async function check() {
  const own = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8').match(/const ASSET_REV = '([^']+)'/)?.[1];
  if (!own) throw new Error('src/worker.ts names no ASSET_REV');
  const live = await readLiveVersion();
  const order = own.localeCompare(live, 'en', { numeric: true });
  if (order > 0) return { ok: true, text: `v${own} is new (v${live} is live).` };
  if (order < 0) {
    return {
      ok: false,
      text: `This folder has v${own}, but v${live} is live. The deploy would bring the older version back.\nGet the newest main first.`,
    };
  }
  const changed = await findChangedFiles(live);
  if (!changed.length) return { ok: true, text: `v${own} stays, and no script, style or Wasm file differs from the live site.` };
  const more = changed.length - FILES_LISTED;
  return {
    ok: false,
    text: [
      `v${own} is already live, and ${changed.length === 1 ? 'this file differs' : `these ${changed.length} files differ`} from the live site:`,
      ...changed.slice(0, FILES_LISTED).map((name) => `  ${name}`),
      ...(more > 0 ? [`  … and ${more} more`] : []),
      'Browsers keep the old copies for a day, so returning visitors would mix old and new files.',
      'If the changes are yours, raise the number first: in package.json, server.json, src/agent_interop.ts, src/worker.ts',
      '(ASSET_REV, and ROOT_CACHE_PATH by 1) and tests/wasm_and_worker.test.mjs. Then run `npm run sync:copy`.',
      'If they are not, this folder is behind the live site: get the newest main first.',
      ...(changed.some((name) => name.endsWith('.wasm'))
        ? ["`npm run verify` rebuilds the Wasm files, and other tool versions give other bytes: `git restore 'public/*.wasm'` undoes that."]
        : []),
    ].join('\n'),
  };
}

if (!OTHER_COMMANDS.includes(process.env.WRANGLER_COMMAND)) {
  const { ok, text } = await check().catch((err) => ({
    ok: false,
    text: `Could not compare with ${SITE}: ${err.message}${err.cause ? ` (${err.cause.message || err.cause.code})` : ''}.`,
  }));
  if (ok) {
    console.log(`Deploy check: ${text}`);
  } else if (process.env.DEPLOY_ANYWAY === '1') {
    console.warn(`Deploy check: going on because of DEPLOY_ANYWAY=1. ${text}`);
  } else {
    console.error(`Deploy check: STOP. ${text}`);
    console.error('To repair the live site, or to go back to an older version on purpose, set DEPLOY_ANYWAY=1.');
    process.exitCode = 1;
  }
}
