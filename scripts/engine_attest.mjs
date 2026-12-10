#!/usr/bin/env node
/**
 * Stage-2 air-gapped Ed25519 attestation runner for split PPLE v1 binaries.
 * Zero third-party dependencies (Node 22 built-ins only) and strictly zero Lean execution.
 *
 * Wire contract (`docs/PPLE_V1_SPEC.md` & `src/worker.ts`):
 *   - kind === 0 -> canonical R2 key `engine/engine.bin`
 *   - kind === 1 -> canonical R2 key `engine/engine-nodes-<epoch_id>.bin` (epoch_id <= 99_999_999)
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

export const CANONICAL_INDEX_TARGET = 'engine/engine.bin';
export const CANONICAL_SHARD_TARGET_RE = /^engine\/engine-nodes-[0-9]{1,8}\.bin$/;
export const MAX_PPLE_BYTES = 16 * 1024 * 1024;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const GLOB_CHAR_RE = /[*?[\]!]/;
const WINDOWS_DRIVE_RE = /^[A-Za-z]:/;
const SHA40_RE = /^[0-9a-f]{40}$/;

/**
 * Validate and resolve a single workspace-relative POSIX file path.
 * Rejects empty strings, `..` traversal, absolute paths, drive letters, backslashes,
 * control characters, glob metacharacters, and leading `-` flag-like names.
 */
export function resolveWorkspaceRelativePath(rawPath, workspaceRoot = process.cwd()) {
  if (typeof rawPath !== 'string') {
    throw new Error('Artifact path must be a string');
  }
  const trimmed = rawPath.trim();
  if (!trimmed) {
    throw new Error('Empty artifact path entry is not allowed');
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    throw new Error(`Artifact path contains control characters: ${JSON.stringify(trimmed)}`);
  }
  if (trimmed.includes('\\')) {
    throw new Error(`Artifact path must use POSIX '/' separators (no backslashes): '${trimmed}'`);
  }
  if (trimmed.startsWith('/') || WINDOWS_DRIVE_RE.test(trimmed) || path.isAbsolute(trimmed)) {
    throw new Error(`Absolute artifact paths are forbidden: '${trimmed}'`);
  }
  if (trimmed.startsWith('-')) {
    throw new Error(`Artifact path must not start with '-': '${trimmed}'`);
  }
  if (GLOB_CHAR_RE.test(trimmed)) {
    throw new Error(`Glob metacharacters are forbidden in artifact path: '${trimmed}'`);
  }

  const rawSegments = trimmed.split('/');
  const cleanSegments = [];
  for (const seg of rawSegments) {
    if (!seg) {
      throw new Error(`Artifact path contains empty path segment: '${trimmed}'`);
    }
    if (seg === '..') {
      throw new Error(`Path traversal ('..') is forbidden in artifact path: '${trimmed}'`);
    }
    if (seg === '.') {
      continue;
    }
    cleanSegments.push(seg);
  }
  if (cleanSegments.length === 0) {
    throw new Error(`Artifact path resolves to workspace root: '${trimmed}'`);
  }

  const normalizedPosix = cleanSegments.join('/');
  const rootAbs = path.resolve(workspaceRoot);
  const absolutePath = path.resolve(rootAbs, normalizedPosix);
  const rel = path.relative(rootAbs, absolutePath);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) {
    throw new Error(`Artifact path escapes workspace root: '${trimmed}'`);
  }

  return {
    relativePath: rel.split(path.sep).join('/'),
    absolutePath,
  };
}

/**
 * Parse a comma-separated list of workspace-relative PPLE v1 artifact paths.
 * Empty/whitespace-only input returns `[]`. Empty comma segments or duplicate paths fail closed.
 */
export function parseArtifactPaths(rawInput, workspaceRoot = process.cwd()) {
  if (rawInput == null) return [];
  if (typeof rawInput !== 'string') {
    throw new Error('pple_artifact_path input must be a string');
  }
  if (!rawInput.trim()) return [];

  const tokens = rawInput.split(',');
  const results = [];
  const seen = new Set();
  for (const token of tokens) {
    const resolved = resolveWorkspaceRelativePath(token, workspaceRoot);
    if (seen.has(resolved.relativePath)) {
      throw new Error(`Duplicate artifact path in batch: '${resolved.relativePath}'`);
    }
    seen.add(resolved.relativePath);
    results.push(resolved);
  }
  return results;
}

/**
 * Derive the canonical Cloudflare R2 target key strictly from a validated PPLE v1 header:
 *   - kind === 0 -> 'engine/engine.bin'
 *   - kind === 1 -> 'engine/engine-nodes-<epoch_id>.bin' (matching Worker regex [0-9]{1,8})
 */
export function derivePpleTargetFile(payload) {
  const u8 =
    payload instanceof Uint8Array
      ? payload
      : Buffer.isBuffer(payload)
        ? payload
        : new Uint8Array(payload);

  if (u8.byteLength < 68) {
    throw new Error(`PPLE v1 payload too small (${u8.byteLength} B < 68 B)`);
  }
  if (u8.byteLength > MAX_PPLE_BYTES) {
    throw new Error(`PPLE v1 payload exceeds 16 MiB Worker cap (${u8.byteLength} B)`);
  }
  if (u8[0] !== 0x50 || u8[1] !== 0x50 || u8[2] !== 0x4c || u8[3] !== 0x45) {
    throw new Error('Invalid PPLE v1 magic (expected "PPLE")');
  }

  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const version = dv.getUint16(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported PPLE version=${version} (expected 1)`);
  }
  const kind = dv.getUint16(6, true);
  if (kind === 0) {
    return {
      version,
      kind: 0,
      epochId: null,
      targetFile: CANONICAL_INDEX_TARGET,
    };
  }
  if (kind === 1) {
    const epochId = dv.getUint32(12, true);
    const targetFile = `engine/engine-nodes-${epochId}.bin`;
    if (!CANONICAL_SHARD_TARGET_RE.test(targetFile)) {
      throw new Error(
        `PPLE v1 shard epoch_id=${epochId} produces out-of-range R2 target '${targetFile}' (expected ${CANONICAL_SHARD_TARGET_RE})`
      );
    }
    return {
      version,
      kind: 1,
      epochId,
      targetFile,
    };
  }
  throw new Error(`Unsupported PPLE v1 kind=${kind} (expected 0 or 1)`);
}

function assertFileWithinWorkspace(absolutePath, workspaceRoot, rawLabel) {
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Artifact file not found: '${rawLabel}'`);
  }
  const stat = fs.statSync(absolutePath);
  if (!stat.isFile()) {
    throw new Error(`Artifact path is not a regular file: '${rawLabel}'`);
  }
  const realRoot = fs.realpathSync(workspaceRoot);
  const realFile = fs.realpathSync(absolutePath);
  const realRel = path.relative(realRoot, realFile);
  if (!realRel || realRel === '..' || realRel.startsWith(`..${path.sep}`) || path.isAbsolute(realRel)) {
    throw new Error(`Artifact symlink escapes workspace root: '${rawLabel}'`);
  }
}

function writeGitHubOutput(githubOutputPath, { receiptWritten, uploadPaths = [] }) {
  if (!githubOutputPath) return;
  const lines = [`receipt_written=${receiptWritten ? 'true' : 'false'}`];
  if (receiptWritten) {
    for (const p of uploadPaths) {
      if (CONTROL_CHAR_RE.test(p)) {
        throw new Error(`Refusing to write control characters to GITHUB_OUTPUT: ${JSON.stringify(p)}`);
      }
    }
    const delimiter = `PHYSPROOF_UPLOAD_${crypto.randomBytes(16).toString('hex')}`;
    lines.push(`upload_paths<<${delimiter}`, ...uploadPaths, delimiter);
  }
  fs.appendFileSync(githubOutputPath, `${lines.join('\n')}\n`);
}

function writeStepSummary(summaryPath, title, receipt) {
  if (!summaryPath) return;
  fs.appendFileSync(
    summaryPath,
    `## ${title}\n\n\`\`\`json\n${JSON.stringify(receipt, null, 2)}\n\`\`\`\n`
  );
}

/**
 * Execute Stage-2 verification, header-driven R2 key mapping, Ed25519 signing,
 * receipt emission, and optional sequential R2 publishing.
 */
export async function runEngineAttest(options = {}) {
  const env = options.env ?? process.env;
  const workspaceRoot = path.resolve(options.workspaceRoot ?? process.cwd());
  const kernelWasmPath = path.resolve(options.kernelWasmPath ?? path.join(workspaceRoot, 'public', 'kernel.wasm'));
  const edgeWasmPath = path.resolve(options.edgeWasmPath ?? path.join(workspaceRoot, 'src', 'edge.wasm'));
  const receiptFileName = options.receiptFileName ?? 'engine-attest-receipt.json';
  const receiptPath = path.resolve(workspaceRoot, receiptFileName);
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const log = options.log ?? ((msg) => console.log(msg));

  const targetSha = (env.TARGET_SHA ?? '').trim();
  const pplePathInput = env.PPLE_PATH ?? '';
  const closureGlob = (env.CLOSURE_GLOB ?? '').trim();
  const dryRun = env.DRY_RUN === 'true';
  const runId = env.RUN_ID || '';
  const runAttempt = env.RUN_ATTEMPT || '';
  const privPem = env.ENGINE_ATTEST_ED25519_PRIVKEY || '';
  const syncToken = env.SYNC_TOKEN || '';
  const syncUrl = env.SYNC_URL || '';
  const githubOutputPath = env.GITHUB_OUTPUT || '';
  const githubStepSummaryPath = env.GITHUB_STEP_SUMMARY || '';

  if (targetSha && !SHA40_RE.test(targetSha)) {
    throw new Error(`TARGET_SHA must be a 40-char lowercase hex git SHA (got '${targetSha}')`);
  }

  // 1. Verify pinned nanoda_lib kernel.wasm integrity & optional exported proof closures
  const kernelBytes = fs.readFileSync(kernelWasmPath);
  const kernelSha = crypto.createHash('sha256').update(kernelBytes).digest('hex');
  log(`Pinned nanoda_lib kernel.wasm sha256=${kernelSha} (${kernelBytes.length} B)`);

  const verifiedClosures = [];
  if (closureGlob) {
    const { instance } = await WebAssembly.instantiate(kernelBytes, {
      env: { on_progress: () => {} },
    });
    const { memory, alloc, dealloc, verify_ndjson } = instance.exports;
    const enc = new TextEncoder();
    const dec = new TextDecoder();
    const specs = closureGlob.split(',').map((s) => s.trim()).filter(Boolean);
    for (const spec of specs) {
      const sepIdx = spec.indexOf(':');
      if (sepIdx <= 0 || sepIdx === spec.length - 1 || spec.indexOf(':', sepIdx + 1) !== -1) {
        throw new Error(`Invalid closure spec '${spec}' (expected path:decl)`);
      }
      const rawPath = spec.slice(0, sepIdx).trim();
      const decl = spec.slice(sepIdx + 1).trim();
      if (!rawPath || !decl) {
        throw new Error(`Invalid closure spec '${spec}' (expected path:decl)`);
      }
      const { absolutePath } = resolveWorkspaceRelativePath(rawPath, workspaceRoot);
      assertFileWithinWorkspace(absolutePath, workspaceRoot, rawPath);
      const raw = zlib.gunzipSync(fs.readFileSync(absolutePath));
      const tBytes = enc.encode(decl);
      const inPtr = alloc(raw.length);
      const tPtr = alloc(Math.max(1, tBytes.length));
      new Uint8Array(memory.buffer, inPtr, raw.length).set(raw);
      new Uint8Array(memory.buffer, tPtr, tBytes.length).set(tBytes);
      const packed = verify_ndjson(inPtr, raw.length, tPtr, tBytes.length);
      const outPtr = Number(packed >> 32n);
      const outLen = Number(packed & 0xffffffffn);
      const report = JSON.parse(dec.decode(new Uint8Array(memory.buffer, outPtr, outLen).slice()));
      dealloc(inPtr, raw.length);
      dealloc(tPtr, Math.max(1, tBytes.length));
      dealloc(outPtr, outLen);
      if (!report.ok || !report.target_found || !report.target_is_proof || !report.standard_axioms_only) {
        throw new Error(`nanoda_lib rejected ${decl}: ${JSON.stringify(report)}`);
      }
      verifiedClosures.push({ decl, decls_checked: report.decls_checked, axioms: report.axioms });
      log(`nanoda_lib VERIFIED ${decl}: ${report.decls_checked} decls`);
    }
  }

  // 2. Parse comma-separated workspace-relative artifact paths & validate every binary via edge.wasm
  const artifactPaths = parseArtifactPaths(pplePathInput, workspaceRoot);
  if (artifactPaths.length === 0) {
    log('No pple_artifact_path provided; attestation preflight passed (dry scaffold mode).');
    writeGitHubOutput(githubOutputPath, { receiptWritten: false });
    return { status: 'preflight_only', verifiedClosures, receipt: null };
  }

  const edgeWasm = fs.readFileSync(edgeWasmPath);
  const edgeSha = crypto.createHash('sha256').update(edgeWasm).digest('hex');
  const { instance: edgeInst } = await WebAssembly.instantiate(edgeWasm);
  const { memory: eMem, scratch_ptr, validate_pple } = edgeInst.exports;

  const validatedItems = [];
  const seenTargets = new Map();

  for (const { relativePath, absolutePath } of artifactPaths) {
    assertFileWithinWorkspace(absolutePath, workspaceRoot, relativePath);
    const payload = fs.readFileSync(absolutePath);
    if (payload.length < 68 || payload.length > MAX_PPLE_BYTES) {
      throw new Error(
        `PPLE v1 artifact '${relativePath}' has invalid byte size ${payload.length} (must be 68..${MAX_PPLE_BYTES})`
      );
    }

    const ptr = scratch_ptr(payload.length);
    if (!ptr) {
      throw new Error(`edge.wasm scratch_ptr OOM for '${relativePath}' (${payload.length} B)`);
    }
    new Uint8Array(eMem.buffer, ptr, payload.length).set(payload);
    const errCode = validate_pple(payload.length);
    if (errCode !== 0) {
      throw new Error(`edge.wasm validate_pple rejected '${relativePath}' with code=${errCode}`);
    }

    const header = derivePpleTargetFile(payload);
    if (seenTargets.has(header.targetFile)) {
      throw new Error(
        `Duplicate R2 targetFile '${header.targetFile}' collision between '${seenTargets.get(header.targetFile)}' and '${relativePath}'`
      );
    }
    seenTargets.set(header.targetFile, relativePath);

    const payloadSha = crypto.createHash('sha256').update(payload).digest('hex');
    const crc32Hex = new DataView(payload.buffer, payload.byteOffset + payload.byteLength - 4, 4)
      .getUint32(0, true)
      .toString(16)
      .padStart(8, '0');

    log(
      `edge.wasm validate_pple PASSED '${relativePath}' -> ${header.targetFile} (kind=${header.kind}${header.epochId !== null ? `, epoch=${header.epochId}` : ''}, ${payload.length} B, crc32=${crc32Hex}, sha256=${payloadSha})`
    );

    validatedItems.push({
      relativePath,
      absolutePath,
      payload,
      payloadSha,
      crc32Hex,
      errCode,
      ...header,
    });
  }

  // 3. Ed25519 sign every validated artifact inside protected engine-attest Environment
  if (!privPem) {
    if (dryRun) {
      log(
        `Dry-run without ENGINE_ATTEST_ED25519_PRIVKEY: validation complete (${validatedItems.length} artifact(s) verified).`
      );
      writeGitHubOutput(githubOutputPath, { receiptWritten: false });
      return {
        status: 'dry_run_unsigned',
        verifiedClosures,
        validatedCount: validatedItems.length,
        receipt: null,
      };
    }
    throw new Error('ENGINE_ATTEST_ED25519_PRIVKEY secret not configured in engine-attest Environment');
  }

  const privKey = crypto.createPrivateKey(privPem);
  if (privKey.asymmetricKeyType !== 'ed25519') {
    throw new Error(
      `ENGINE_ATTEST_ED25519_PRIVKEY must be an Ed25519 key (got '${privKey.asymmetricKeyType || 'unknown'}')`
    );
  }
  const pubKey = crypto.createPublicKey(privKey);
  const pubSpkiDer = pubKey.export({ type: 'spki', format: 'der' });
  if (pubSpkiDer.length !== 44) {
    throw new Error(`Unexpected Ed25519 SPKI DER length=${pubSpkiDer.length} (expected 44)`);
  }
  const pubRawHex = pubSpkiDer.subarray(pubSpkiDer.length - 32).toString('hex');

  const signedItems = [];
  const artifactEntries = [];

  for (const item of validatedItems) {
    const sigBuf = crypto.sign(null, item.payload, privKey);
    const sigHex = sigBuf.toString('hex');
    const selfVerified = crypto.verify(null, item.payload, pubKey, sigBuf);
    if (!selfVerified) {
      throw new Error(`FATAL: Ed25519 self-verification failed immediately after signing '${item.relativePath}'`);
    }
    log(
      `Ed25519 signed '${item.relativePath}' -> ${item.targetFile} (sig=${sigHex.slice(0, 16)}..., pubkey=${pubRawHex.slice(0, 16)}..., self_verified=true)`
    );

    const entry = {
      pple_artifact_path: item.relativePath,
      r2_target_file: item.targetFile,
      pple_version: item.version,
      pple_kind: item.kind,
      pple_epoch_id: item.epochId,
      pple_bytes: item.payload.length,
      pple_sha256: item.payloadSha,
      pple_crc32_hex: item.crc32Hex,
      edge_wasm_validate_pple: item.errCode,
      ed25519_sig_hex: sigHex,
      ed25519_self_verified: selfVerified,
      r2_published: false,
    };
    artifactEntries.push(entry);
    signedItems.push({ ...item, sigHex, selfVerified, entry });
  }

  const receipt = {
    schema: 'pple-attestation-receipt/v1',
    environment: 'engine-attest',
    air_gapped_zero_lean_runner: true,
    dry_run: dryRun,
    r2_published: false,
    physproof_sha: targetSha,
    artifact_count: artifactEntries.length,
    edge_wasm_sha256: edgeSha,
    kernel_wasm_sha256: kernelSha,
    verified_closures: verifiedClosures,
    ed25519_pubkey_hex: pubRawHex,
    ed25519_self_verified: artifactEntries.every((a) => a.ed25519_self_verified),
    artifacts: artifactEntries,
    github_run_id: runId,
    github_run_attempt: runAttempt,
    signed_at_utc: new Date().toISOString(),
  };

  // Preserve backward-compatible top-level summary fields when exactly 1 artifact is supplied
  if (artifactEntries.length === 1) {
    const single = artifactEntries[0];
    receipt.pple_artifact_path = single.pple_artifact_path;
    receipt.r2_target_file = single.r2_target_file;
    receipt.pple_kind = single.pple_kind;
    receipt.pple_epoch_id = single.pple_epoch_id;
    receipt.pple_bytes = single.pple_bytes;
    receipt.pple_sha256 = single.pple_sha256;
    receipt.pple_crc32_hex = single.pple_crc32_hex;
    receipt.edge_wasm_validate_pple = single.edge_wasm_validate_pple;
    receipt.ed25519_sig_hex = single.ed25519_sig_hex;
  }

  const uploadPaths = [receiptFileName, ...artifactEntries.map((a) => a.pple_artifact_path)];

  if (dryRun) {
    fs.writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
    log(`DRY_RUN=true; skipping R2 PUT. Receipt written to ${receiptFileName}:`);
    log(JSON.stringify(receipt, null, 2));
    writeStepSummary(githubStepSummaryPath, 'Air-Gapped Ed25519 Dry-Run Attestation Receipt', receipt);
    writeGitHubOutput(githubOutputPath, { receiptWritten: true, uploadPaths });
    return { status: 'dry_run_signed', receipt, uploadPaths };
  }

  // 4. Live sequential R2 publish (leaf epoch shards kind=1 before rolling index kind=0)
  if (!targetSha) {
    throw new Error('TARGET_SHA (40-char immutable PhysProof SHA) is required for non-dry-run publish');
  }
  if (!syncToken || !syncUrl) {
    throw new Error('SYNC_TOKEN / SYNC_URL required for non-dry-run publish');
  }

  const baseUrl = syncUrl.replace(/\/$/, '');
  const publishOrder = [
    ...signedItems.filter((item) => item.kind === 1),
    ...signedItems.filter((item) => item.kind === 0),
  ];

  for (const item of publishOrder) {
    const res = await fetchImpl(`${baseUrl}/`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${syncToken}`,
        'X-PhysProof-File': item.targetFile,
        'X-PhysProof-Sha': targetSha,
        'X-PhysProof-Ed25519-Sig': item.sigHex,
        'User-Agent': 'physproof-engine-attest/1.0',
      },
      body: item.payload,
    });
    const bodyText = await res.text();
    if (!res.ok) {
      throw new Error(`Worker PUT ${item.targetFile} failed (${res.status}): ${bodyText}`);
    }
    item.entry.r2_published = true;
    log(`Published Ed25519-attested ${item.targetFile} (from ${item.relativePath}): ${bodyText}`);
  }

  receipt.r2_published = true;
  fs.writeFileSync(receiptPath, `${JSON.stringify(receipt, null, 2)}\n`);
  writeStepSummary(githubStepSummaryPath, 'Air-Gapped Ed25519 Live Attestation Receipt', receipt);
  writeGitHubOutput(githubOutputPath, { receiptWritten: true, uploadPaths });
  return { status: 'published', receipt, uploadPaths };
}

const isMain =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  runEngineAttest().catch((err) => {
    console.error(err?.stack || String(err));
    process.exit(1);
  });
}
