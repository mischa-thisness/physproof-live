import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runEngineAttest } from '../scripts/engine_attest.mjs';
import { buildPpleIndex, buildPpleShard, EDGE_WASM_PATH } from './helpers/pple.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('when a later upload fails, the receipt says which artifacts are already live', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l19-attest-'));
  try {
    fs.writeFileSync(path.join(dir, 'index.bin'), buildPpleIndex({ episodes: [{ id: 1, target: 'PhysProof.A' }], cells: [] }));
    fs.writeFileSync(path.join(dir, 'shard.bin'), buildPpleShard({ epoch: 1, nodes: [{ episodeId: 1, nodeId: 0, parentId: 0xffffffff, summary: 'root' }] }));
    const output = path.join(dir, 'out.txt');
    const run = runEngineAttest({
      workspaceRoot: dir,
      edgeWasmPath: EDGE_WASM_PATH,
      kernelWasmPath: path.join(ROOT, 'public', 'kernel.wasm'),
      log: () => {},
      fetchImpl: async (url, init) => new Response('{}', { status: init.headers['X-PhysProof-File'] === 'engine/engine.bin' ? 500 : 200 }),
      env: {
        TARGET_SHA: 'a'.repeat(40),
        PPLE_PATH: 'index.bin,shard.bin',
        DRY_RUN: 'false',
        ENGINE_ATTEST_ED25519_PRIVKEY: crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
        SYNC_TOKEN: 'test',
        SYNC_URL: 'https://example.org/',
        GITHUB_OUTPUT: output,
      },
    });
    await assert.rejects(run, /engine\/engine\.bin failed \(500\)/);
    const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'engine-attest-receipt.json'), 'utf8'));
    assert.equal(receipt.r2_published, false);
    assert.deepEqual(
      receipt.artifacts.map((a) => [a.r2_target_file, a.r2_published]),
      [['engine/engine.bin', false], ['engine/engine-nodes-1.bin', true]]
    );
    assert.match(fs.readFileSync(output, 'utf8'), /receipt_written=true/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'engine-attest.yml'), 'utf8');
  assert.match(workflow, /if: \$\{\{ !cancelled\(\) && steps\.attest\.outputs\.receipt_written == 'true' \}\}/);
});
