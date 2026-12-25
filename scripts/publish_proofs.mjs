#!/usr/bin/env node
/**
 * Checks proof files as a visitor's browser does, and uploads them only if every one of them proves
 * its theorem. The server stores whatever it is sent, so a bad file has to be stopped here.
 *
 *   node scripts/publish_proofs.mjs KEY.ndjson.gz...            only check
 *   node scripts/publish_proofs.mjs --upload KEY.ndjson.gz...   check, then upload (SYNC_URL, SYNC_TOKEN)
 *   node scripts/publish_proofs.mjs --upload --entries KEY.ndjson.gz...
 *                                  also upload the entries of these proofs in the list, and read everything back
 *
 * With --entries, every file must be the version that public/data/proof-checks.json says all three checkers accepted.
 *
 * KEY is the key in public/data/proofs.json, where it says which theorem the file has to prove.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');

// Chrome gives a web worker 500 KB of stack, and Node twice as much. With as much as in Chrome, a file that passes here
// does not then fail for visitors. Less would refuse genuine proofs: the published ones need up to 456 KB. Node keeps
// 192 KB for itself.
const BROWSER_STACK_MB = (500 + 192) / 1024;

/** Loads kernel.wasm. The function returned checks one unpacked file and gives the kernel's report. */
export async function loadKernel(wasmBytes = fs.readFileSync(path.join(ROOT, 'public', 'kernel.wasm')), stackSizeMb = BROWSER_STACK_MB) {
  const module = await WebAssembly.compile(wasmBytes);
  return (ndjson, decl) =>
    new Promise((resolve, reject) => {
      new Worker(new URL(import.meta.url), { workerData: { module, ndjson, decl }, resourceLimits: { stackSizeMb } })
        .once('message', resolve)
        .once('error', reject)
        .once('exit', () => reject(new Error('The check ended without a report')));
    });
}

/** Runs in a thread of its own, with a new instance for each file, because a wrong proof makes the kernel abort. */
async function check({ module, ndjson, decl }) {
  const { exports: kernel } = await WebAssembly.instantiate(module, { env: { on_progress: () => {} } });
  const copyIn = (bytes) => {
    const at = kernel.alloc(bytes.length);
    new Uint8Array(kernel.memory.buffer, at, bytes.length).set(bytes);
    return at;
  };
  const target = new TextEncoder().encode(decl);
  let packed;
  try {
    packed = BigInt.asUintN(64, kernel.verify_ndjson(copyIn(ndjson), ndjson.length, copyIn(target), target.length));
  } catch (err) {
    const objection =
      err instanceof WebAssembly.RuntimeError
        ? `the kernel stopped (${err.message})`
        : `a browser has too little stack to check this file, which says nothing about the proof (${err.message})`;
    return { ok: false, proves_target: false, objection };
  }
  const report = new Uint8Array(kernel.memory.buffer, Number(packed >> 32n), Number(packed & 0xffffffffn));
  return JSON.parse(new TextDecoder().decode(report));
}

/**
 * Unpacks a .gz file, but like a browser only if nothing follows its end. Given two files in a row, `gunzipSync` and
 * the DecompressionStream of Node 22 just append the second one.
 */
async function gunzip(bytes) {
  const unpacked = zlib.gunzipSync(bytes);
  // The packed data begins after 10 bytes and the parts of the header that these flags announce.
  const flags = bytes[3];
  let start = 10;
  if (flags & 4) start += 2 + bytes.readUInt16LE(start);
  if (flags & 8) start = bytes.indexOf(0, start) + 1; // file name
  if (flags & 16) start = bytes.indexOf(0, start) + 1; // comment
  if (flags & 2) start += 2;
  const { engine } = zlib.inflateRawSync(bytes.subarray(start), { info: true });
  const end = start + engine.bytesWritten + 8; // checksum and length
  if (end !== bytes.length) throw new Error(`${bytes.length - end} bytes follow its end`);
  return unpacked;
}

/** The report on a packed file. `verify` comes from loadKernel. */
export const checkPacked = (verify, packed, decl) =>
  gunzip(packed).then((ndjson) => verify(ndjson, decl), (err) => ({ objection: `cannot be unpacked (${err.message})` }));

/** Whether all three checkers accepted exactly this file for this theorem. */
function isRecorded(record, proof, body) {
  const entry = record.files[proof.key];
  return (
    entry?.decl === proof.decl &&
    entry.gz_sha256 === createHash('sha256').update(body).digest('hex') &&
    Object.keys(record.checkers).every((checker) => entry[checker] === 'pass')
  );
}

export async function publishProofs(files, options = {}) {
  const { upload = false, entries = false, env = process.env, fetchImpl = fetch, log = console.log } = options;
  const list = options.proofs ?? JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proofs.json'), 'utf8')).proofs;
  const record = options.record ?? (entries && JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'proof-checks.json'), 'utf8')));
  if (files.length === 0) throw new Error('No proof files given');
  if (upload && !(env.SYNC_URL && env.SYNC_TOKEN)) throw new Error('SYNC_URL / SYNC_TOKEN not configured');

  const verify = await loadKernel();
  const good = [];
  const bad = [];
  for (const file of files) {
    const name = path.basename(file);
    const proof = list.find((p) => name === `${p.key}.ndjson.gz`);
    const body = fs.readFileSync(file);
    const report = proof
      ? await checkPacked(verify, body, proof.decl)
      : { objection: 'public/data/proofs.json has no proof with this key' };
    if (report.proves_target === true && entries && !isRecorded(record, proof, body)) {
      bad.push(`${name}: public/data/proof-checks.json does not say that all three checkers accepted this version`);
    } else if (report.proves_target === true) {
      good.push({ name, body, proof });
      log(`${name} proves ${proof.decl}: ${report.decls_checked} declarations, axioms [${report.axioms.join(', ')}]`);
    } else {
      bad.push(`${name}: ${report.objection}`);
    }
  }
  if (bad.length > 0) throw new Error(`Nothing uploaded. Refused:\n  ${bad.join('\n  ')}`);

  if (!upload) return;
  const site = env.SYNC_URL.replace(/\/$/, '');
  const headers = { Authorization: `Bearer ${env.SYNC_TOKEN}`, 'User-Agent': 'physproof-live-ci/1.0' };
  const put = async (name, body) => {
    const res = await fetchImpl(`${site}/`, { method: 'PUT', headers: { ...headers, 'X-PhysProof-File': `proofs/${name}` }, body });
    const answer = await res.text();
    if (!res.ok) throw new Error(`Uploading ${name} failed (${res.status}): ${answer}`);
    log(`Uploaded ${name}: ${answer}`);
  };
  for (const { name, body } of good) await put(name, body);
  if (!entries) return;

  // Only these entries: other publishers have changed theirs on the site since this list was committed.
  await put('entries.json', JSON.stringify({ proofs: good.map(({ proof }) => proof) }));
  const get = async (name) => {
    const res = await fetchImpl(`${site}/${name}?nocache=1`, { headers });
    if (!res.ok) throw new Error(`Reading /${name} back failed (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  };
  const online = JSON.parse(await get('proofs.json')).proofs;
  for (const { name, body, proof } of good) {
    if (!body.equals(await get(`proof-${name}`))) throw new Error(`The site does not serve the uploaded ${name}`);
    if (!isDeepStrictEqual(online.find((p) => p.key === proof.key), proof)) throw new Error(`The entry of ${proof.key} on the site differs from the uploaded one`);
  }
  log(`The site serves ${good.length} files and their entries as uploaded.`);
}

// The real path, because Node resolves symlinks in `import.meta.url`.
const isMain = Boolean(process.argv[1]) && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url);

if (!isMainThread) {
  parentPort.postMessage(await check(workerData));
} else if (isMain) {
  const args = process.argv.slice(2);
  publishProofs(args.filter((a) => a !== '--upload' && a !== '--entries'), { upload: args.includes('--upload'), entries: args.includes('--entries') }).catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
