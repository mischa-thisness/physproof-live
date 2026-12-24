#!/usr/bin/env node
/**
 * Runs the three proof checkers on proof files and records in public/data/proof-checks.json which version of each file
 * they accepted. The certificate counts a proof only while the site serves that version.
 *
 *   npm run check:proofs                        the files on the site whose version has no result yet
 *   npm run check:proofs -- KEY.ndjson.gz...    these files, before they go online
 *   node scripts/check_proofs.mjs --sync DIR    for the corpus sync: reads DIR/live-proofs.json, writes DIR/proof-checks.json
 *
 * con-ron and con-leche are part of Lean, which a GitHub runner does not have. A sync therefore runs only nanoda_lib and
 * takes the results of the other two from the record. With SYNC_TOKEN, the site does not answer from its cache.
 */
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { gunzipSync } from 'node:zlib';

import { checkPacked, loadKernel } from './publish_proofs.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'public', 'data');
const RECORD = path.join(DATA, 'proof-checks.json');
const LABELS = { nanoda_lib_hardened: 'nanoda_lib', con_ron_verified: 'con-ron', con_leche_verified: 'con-leche' };
const AT_ONCE = 8; // files, which takes up to 3 GB of memory
const { SYNC_URL = 'https://physproof.thisness.us', SYNC_TOKEN } = process.env;

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** A file as the site has it, or null if it has none. */
async function download(name) {
  const headers = { 'User-Agent': 'physproof-live-ci/1.0', ...(SYNC_TOKEN && { Authorization: `Bearer ${SYNC_TOKEN}` }) };
  for (let retries = 2; ; retries--) {
    try {
      const res = await fetch(new URL(`${name}?nocache=1`, SYNC_URL), { headers });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (retries === 0) throw new Error(`/${name} could not be downloaded: ${err.cause?.message ?? err.message}`);
      await sleep(1000);
    }
  }
}

/**
 * nanoda_lib, in the build that the certificate names. A sync makes its certificate from the files in this folder. The record
 * is about the build in Git, because `npm run verify` rebuilds the one in the folder, with other bytes on each machine.
 */
async function nanoda() {
  const wasm = syncDir
    ? fs.readFileSync(path.join(ROOT, 'public', 'kernel.wasm'))
    : execFileSync('git', ['show', ':public/kernel.wasm'], { cwd: ROOT, maxBuffer: 1 << 26 });
  const verify = await loadKernel(wasm);
  return {
    version: `kernel.wasm sha256:${sha256(wasm)}`,
    async judge({ decl }, packed) {
      const { proves_target, objection } = await checkPacked(verify, packed, decl);
      return proves_target === true ? { result: 'pass' } : { result: 'rejected_or_err', objection };
    },
  };
}

/** con-ron or con-leche, from the Lean version of the library. */
function leanChecker(program) {
  const { toolchain } = readJson(path.join(DATA, 'meta.json'));
  const elan = process.env.ELAN_HOME ?? path.join(os.homedir(), '.elan');
  const binary = path.join(elan, 'toolchains', toolchain.replace('/', '--').replace(':', '---'), 'bin', process.platform === 'win32' ? `${program}.exe` : program);
  if (!fs.existsSync(binary)) throw new Error(`${program} is part of Lean. Install it with: elan toolchain install ${toolchain}`);
  return {
    version: toolchain,
    async judge({ key }, packed) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'proof-check-'));
      const file = path.join(dir, `${key}.ndjson`);
      try {
        fs.writeFileSync(file, gunzipSync(packed)); // it does not read from a pipe
        await promisify(execFile)(binary, ['--verified', '--jobs=2', file]);
        return { result: 'pass' };
      } catch (err) {
        const result = { 1: 'rejected_or_err', 2: 'declined', 3: 'rejected_or_err' }[err.code];
        if (!result) throw err; // no verdict, for example because it was stopped
        return { result, objection: err.stderr.trim() };
      } finally {
        fs.rmSync(dir, { recursive: true });
      }
    },
  };
}

const args = process.argv.slice(2);
const syncDir = args[0] === '--sync' ? args[1] : null;
const checkers = { nanoda_lib_hardened: await nanoda() };
if (!syncDir) Object.assign(checkers, { con_ron_verified: leanChecker('con-ron'), con_leche_verified: leanChecker('con-leche') });

// The proofs to check, and where their files come from.
let proofs;
let read = ({ key }) => download(`proof-${key}.ndjson.gz`);
if (syncDir) {
  ({ proofs } = readJson(path.join(syncDir, 'live-proofs.json')));
} else if (args.length === 0) {
  ({ proofs } = JSON.parse(await download('proofs.json')));
  if (!SYNC_TOKEN) console.log('Without SYNC_TOKEN, the site may answer with copies that are up to an hour old.');
} else {
  const given = new Map(args.map((file) => [path.basename(file, '.ndjson.gz'), file]));
  proofs = readJson(path.join(DATA, 'proofs.json')).proofs.filter(({ key }) => given.has(key));
  read = ({ key }) => fs.readFileSync(given.get(key));
  const listed = new Set(proofs.map(({ key }) => key));
  const unknown = args.filter((file) => !listed.has(path.basename(file, '.ndjson.gz')));
  if (unknown.length > 0) throw new Error(`public/data/proofs.json has no proof with the key of ${unknown.join(', ')}`);
}

// A result is about one version of the file, one theorem and one version of the checker.
const record = fs.existsSync(RECORD) ? readJson(RECORD) : { schema: 'ppl-proof-checks-v1', checkers: {}, files: {} };
for (const [name, { version }] of Object.entries(checkers)) {
  if (record.checkers[name] === version) continue;
  record.checkers[name] = version;
  for (const file of Object.values(record.files)) delete file[name];
}
const files = {}; // the results for the versions that this run has read

async function check(proof) {
  const { key, decl } = proof;
  const packed = await read(proof);
  if (!packed) return;
  const gz_sha256 = sha256(packed);
  const known = record.files[key];
  const file = known?.gz_sha256 === gz_sha256 && known.decl === decl ? known : { decl, gz_sha256 };
  for (const [name, { judge }] of Object.entries(checkers)) {
    // Only nanoda_lib looks for the theorem. The other two accept any file without a mistake, even an empty one.
    if (file[name] || (file.nanoda_lib_hardened ?? 'pass') !== 'pass') continue;
    const { result, objection } = await judge(proof, packed);
    file[name] = result;
    console.log(`${key}: ${LABELS[name]} ${objection ? `does not accept it: ${objection}` : 'accepts it'}`);
  }
  files[key] = file;
}
const queue = [...proofs];
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  while (queue.length > 0) await check(queue.shift());
}));

const results = Object.entries(syncDir ? files : { ...record.files, ...files }).sort(([a], [b]) => (a < b ? -1 : 1));
const written = JSON.stringify({ ...record, files: Object.fromEntries(results) }, null, 2);
fs.writeFileSync(syncDir ? path.join(syncDir, 'proof-checks.json') : RECORD, `${written}\n`);

for (const [name, label] of Object.entries(LABELS)) {
  const open = proofs.filter(({ key }) => files[key]?.[name] !== 'pass').map(({ key }) => key);
  console.log(`${label} accepts ${proofs.length - open.length} of ${proofs.length} proofs`);
  if (open.length === 0) continue;
  const problem = `${label} has not accepted the current version of ${open.join(', ')}`;
  if (syncDir) {
    console.log(`::warning title=proof files::${problem}. Run \`npm run check:proofs\` in physproof-live and commit public/data/proof-checks.json.`);
  } else {
    console.error(problem);
    process.exitCode = 1;
  }
}
