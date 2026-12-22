import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EMOJI_RE = /\p{Extended_Pictographic}/u;

function crc32Fake(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

function makeMockR2() {
  const store = new Map();
  let seq = 0;
  return {
    store,
    async get(key) {
      const rec = store.get(key);
      if (!rec) return null;
      return {
        etag: rec.etag,
        async text() {
          return rec.value;
        },
      };
    },
    async put(key, value, opts) {
      const cur = store.get(key) || null;
      if (opts?.onlyIf?.etagMatches && (!cur || cur.etag !== opts.onlyIf.etagMatches)) {
        return null;
      }
      if (opts?.onlyIf?.etagDoesNotMatch === '*' && cur) {
        return null;
      }
      seq += 1;
      const etag = `etag-${seq}`;
      store.set(key, { value, etag, opts });
      return { etag };
    },
  };
}

test('lab_sweep_guard: supports concurrent U1+U2 lane-scoped merges without clobbering sibling lanes', async () => {
  const { processLabSweepManifestPut } = await import('../src/lab_sweep_guard.ts');
  const r2 = makeMockR2();

  // 1. Seed full manifest
  const seed = fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-sweep.json'), 'utf8');
  const rSeed = await processLabSweepManifestPut(seed, r2, crc32Fake);
  assert.equal(rSeed.status, 200);
  assert.equal(rSeed.body.revision, 1);

  // 2. U1 merges C2 lane + canary + frame
  const rU1 = await processLabSweepManifestPut(
    JSON.stringify({
      schema: 'ppl-lab-sweep-v1',
      merge_lane: 'u1_c2',
      status: 'LIVE',
      pools: { u1: { slot: 'U1', status: 'RUNNING', sku: 'A100', cu_spent: 2.5 } },
      c2: { status: 'RUNNING', events_done: 12, events: [{ id: 'GW250114_082203', m_raw: 63.7, chi_raw: 0.72 }] },
      append_canaries: [{ id: 'live-c2-test', lane: 'C2', name: 'c2_live_canary', verdict: 'KILLED', detail: 'ok' }],
      append_frames: [{ id: 'f-u1-1', seq: 1, lane: 'C2', summary: 'Event 12 reweighted' }],
    }),
    r2,
    crc32Fake
  );
  assert.equal(rU1.status, 200);
  assert.equal(rU1.body.revision, 2);

  // 3. U2 merges C3a lane concurrently without clobbering U1's C2 state
  const rU2 = await processLabSweepManifestPut(
    JSON.stringify({
      schema: 'ppl-lab-sweep-v1',
      merge_lane: 'u2_c3a',
      status: 'LIVE',
      pools: { u2: { slot: 'U2', status: 'RUNNING', sku: 'L4', cu_spent: 0.8 } },
      c3a: { status: 'RUNNING', files_done: 14, files_total: 57, dimuon_pairs: 3100000 },
      append_frames: [{ id: 'f-u2-1', seq: 2, lane: 'C3a', summary: 'File 14/57 streamed' }],
    }),
    r2,
    crc32Fake
  );
  assert.equal(rU2.status, 200);
  assert.equal(rU2.body.revision, 3);

  const merged = JSON.parse(r2.store.get('head/lab-sweep.json').value);
  assert.equal(merged.pools.u1.sku, 'A100', 'U1 telemetry preserved after U2 write');
  assert.equal(merged.pools.u2.sku, 'L4', 'U2 telemetry merged cleanly');
  assert.equal(merged.c2.events_done, 12, 'U1 C2 lane preserved');
  assert.equal(merged.c3a.files_done, 14, 'U2 C3a lane updated');
  assert.ok(merged.frames.some((f) => f.id === 'f-u1-1') && merged.frames.some((f) => f.id === 'f-u2-1'));
  assert.ok(merged.canaries.some((c) => c.id === 'live-c2-test'));

  // 4. Reject invalid schema & invalid lane
  const rBad = await processLabSweepManifestPut(JSON.stringify({ schema: 'wrong' }), r2, crc32Fake);
  assert.equal(rBad.status, 400);
  const rBadLane = await processLabSweepManifestPut(
    JSON.stringify({ schema: 'ppl-lab-sweep-v1', merge_lane: 'bogus' }),
    r2,
    crc32Fake
  );
  assert.equal(rBadLane.status, 400);

  // 5. Sanitize bare Python NaN / -Infinity floats in live sweep JSON payloads
  const rNan = await processLabSweepManifestPut(
    '{"schema":"ppl-lab-sweep-v1","merge_lane":"u1_c4","c4":{"status":"RUNNING","nss_trace":[{"neg_ln_x":0.5,"weight":0.0,"ln_z":-Infinity},{"neg_ln_x":1.0,"weight":NaN,"ln_z":-12.5}]}}',
    r2,
    crc32Fake
  );
  assert.equal(rNan.status, 200, 'bare NaN/-Infinity must be sanitized to null instead of HTTP 400');

  // 6. Concurrent ETag race -> 409
  const racingR2 = {
    async get() {
      return { etag: 'stale-etag', async text() { return seed; } };
    },
    async put() {
      return null;
    },
  };
  const rRace = await processLabSweepManifestPut(
    JSON.stringify({ schema: 'ppl-lab-sweep-v1', merge_lane: 'u1_c4', c4: { status: 'RUNNING' } }),
    racingR2,
    crc32Fake
  );
  assert.equal(rRace.status, 409);
  assert.equal(rRace.body.error, 'lab_sweep_concurrent_write_conflict');
});

test('lab_sweep module: strict CSP, zero cold-boot overhead, OLED #000000, zero emojis, zero keyframes', () => {
  const jsSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_sweep.js'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab_sweep.css'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');

  assert.ok(!htmlSrc.includes('lab_sweep.js') && !htmlSrc.includes('lab_sweep.css'), 'strictly lazy (+0 B cold boot)');
  assert.ok(!appSrc.includes('lab_sweep.js') && !appSrc.includes('lab-sweep.json'), 'app.js must not eagerly load #lab/sweep');
  assert.ok(labSrc.includes('lab-tab-sweep') && labSrc.includes('./lab_sweep.js') && labSrc.includes('/lab-sweep.json'));
  assert.ok(!/\.style\.|innerHTML\s*=/.test(jsSrc), 'public/lab_sweep.js must have zero inline styles and zero innerHTML');
  assert.ok(!EMOJI_RE.test(jsSrc) && !EMOJI_RE.test(cssSrc), 'zero emojis in lab_sweep assets');
  assert.ok(cssSrc.includes('#000000'), 'OLED #000000 base required');
  assert.ok(!cssSrc.includes('@keyframes'), '0 Hz CSS: zero @keyframes in lab_sweep.css');
  assert.ok(jsSrc.includes('prefers-reduced-motion'), 'must honor prefers-reduced-motion');
  assert.ok(workerSrc.includes("pathname === '/lab-sweep.json'") && workerSrc.includes("target === 'head/lab-sweep.json'"));

  // Wave 3 Creative-Intelligence interactive controls & Click-to-Drop physics invariants
  assert.ok(jsSrc.includes('BREAK: LINEAR GAUSSIAN SCORE') && jsSrc.includes('HARDENED: EXACT POISSON LLR'), 'Inst 3 Break-the-Physics toggle required');
  assert.ok(jsSrc.includes('BREAK: NAIVE IBP') && jsSrc.includes('HARDENED: BACK-SUBSTITUTING CROWN'), 'Inst 4 Break-the-Physics toggle required');
  assert.ok(jsSrc.includes('BREAK: NON-KRAFT AST DEPTH') && jsSrc.includes('HARDENED: PREFIX-FREE .bdag + UnitChart'), 'Inst 5 Break-the-Physics toggle required');
  assert.ok(jsSrc.includes('evalQ411MlpJs') && jsSrc.includes('rolloutPhaseDrop') && jsSrc.includes('babCanvas.addEventListener(\'click\''), 'Inst 4 Click-to-Drop live Q4.11 phase trajectories required');
  assert.ok(jsSrc.includes('Wave3UnstableCtrlCert') && jsSrc.includes('KERNEL AUTH = 1'), 'Lean v4.37.0 kernel_authority=1 link required');
  assert.ok(jsSrc.includes('wave3_unstable_ctrl_cic0') && jsSrc.includes('VERIFY IN WASM (#126)'), 'Direct #126 nanoda_lib Wasm verify pill required on Instrument 4');
});
