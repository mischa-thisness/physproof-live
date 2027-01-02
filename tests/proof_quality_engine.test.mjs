import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');

test('Wave 5A: quality.wasm reproduces all 10 physical-reality reference exports', async () => {
  const bytes = fs.readFileSync(path.join(ROOT, 'public', 'quality.wasm'));
  assert.ok(bytes.length > 0, 'quality.wasm must be non-empty');
  const { instance } = await WebAssembly.instantiate(bytes);
  const e = instance.exports;

  // 1. Interacting 2Q GKSL vs zero-Hamiltonian surrogate (reproduces 0.275044 Frobenius gap at gamma=0.2, dt=0.25, j=0.3, drive=0.4)
  const gkslGap = e.gksl_frob_gap(0.2, 0.25, 0.3, 0.4);
  assert.ok(Math.abs(gkslGap - 0.275044) < 0.001, `Expected ~0.275044 GKSL gap, got ${gkslGap}`);
  assert.ok(Math.abs(e.gksl_frob_gap(0.0, 0.25, 0.0, 0.0)) < 1e-9, 'Zero dissipation + zero coupling + zero drive must give 0 gap');

  // 2. Landauer-W2 exact vs constant-offset surrogate (p0=p1=0.1, tau=0.5 -> 0.0 exact vs 0.32 surrogate)
  const exactId = e.landauer_w2_heat(0.1, 0.1, 1.0, 1.0, 0.5, 1.0, 0);
  const surrId = e.landauer_w2_heat(0.1, 0.1, 1.0, 1.0, 0.5, 1.0, 1);
  assert.ok(Math.abs(exactId) < 1e-9, `Identity erasure exact heat must be 0, got ${exactId}`);
  assert.ok(Math.abs(surrId - 0.32) < 1e-6, `Constant-offset surrogate must produce 0.32 spurious heat, got ${surrId}`);

  // 3. Kronecker torus Q-dependent (1, sqrt2, 1+sqrt2) vs Q-independent (1, sqrt2, sqrt3)
  const depMin = e.kronecker_torus_min_dist(1.0, Math.SQRT2, 1.0 + Math.SQRT2, 400);
  const indMin = e.kronecker_torus_min_dist(1.0, Math.SQRT2, Math.sqrt(3.0), 400);
  assert.ok(depMin > 0.20, `Q-dependent Kronecker must stay bounded away from target, got ${depMin}`);
  assert.ok(indMin < depMin, `Q-independent Kronecker (${indMin}) should get closer than dependent (${depMin})`);

  // 4. Discrepancy slope gap & ZOH escape
  const discGap = e.discrepancy_slope_gap(10000);
  assert.ok(discGap > 0.40, `Expected discrepancy slope gap > 0.40, got ${discGap}`);
  const esc = e.zoh_post_horizon_escape(0.65, 1.30, 1.0);
  assert.ok(esc > 0.20, `Expected post-horizon ZOH excess > 0.20, got ${esc}`);

  // 5. Bell binomial tail & NIST delta_crit & LQAS hypergeom / Ville bounds
  const pNull = e.bell_binomial_tail(245, 196, 0.75);
  assert.ok(pNull > 0.035 && pNull < 0.045, `Hensen 196/245 null p-value expected ~0.039, got ${pNull}`);
  const dCrit = e.bell_nist_delta_crit(0.995, 0.995, 0.995, 1.004);
  assert.ok(dCrit > 0.0 && dCrit < 0.5, `NIST delta_crit out of range: ${dCrit}`);
  const hUp = e.hypergeom_upper_bound(520, 40, 0, 0.05);
  assert.ok(hUp > 0.0 && hUp < 0.12, `Hypergeometric 0/40 upper bound unexpected: ${hUp}`);
  const vUp = e.ville_beta_binom_upper(40, 0, 0.05);
  assert.ok(vUp > 0.0 && vUp < 0.15, `Ville anytime upper bound unexpected: ${vUp}`);
});

test('Wave 5B: physproof.wasm supports sort_mode = 14 (PPL3 bits 12..15)', () => {
  const bytes = fs.readFileSync(path.join(ROOT, 'public', 'physproof.wasm'));
  assert.ok(bytes.length > 0, 'physproof.wasm must be non-empty');
  const rs = fs.readFileSync(path.join(ROOT, 'crates', 'physproof-wasm', 'src', 'lib.rs'), 'utf8');
  assert.ok(rs.includes('14 =>'), 'physproof-wasm must implement sort_mode 14');
  assert.ok(rs.includes('(flags >> 12) & 0x0f'), 'physproof-wasm sort_mode 14 must inspect PPL3 bits 12..15');
});

test('Wave 5C: strict CSP hygiene (0 innerHTML, 0 .style.) in quality_ui.js & graph LENS_QUALITY = 12', () => {
  const qjs = fs.readFileSync(path.join(ROOT, 'public', 'quality_ui.js'), 'utf8');
  assert.ok(!/\.style\.|innerHTML\s*=/.test(qjs), 'public/quality_ui.js must have 0 .style. and 0 innerHTML');
  const gjs = fs.readFileSync(path.join(ROOT, 'public', 'graph.js'), 'utf8');
  assert.ok(gjs.includes('const LENS_QUALITY = 12;'), 'graph.js must define LENS_QUALITY = 12');
  assert.ok(gjs.includes('countOneBits(pq)'), 'graph.js WGSL must use countOneBits for LENS_QUALITY');
  const g3d = fs.readFileSync(path.join(ROOT, 'public', 'graph_3d.js'), 'utf8');
  assert.ok(g3d.includes('else if (lens === 12)'), 'graph_3d.js must implement lens === 12');
});

test('Wave 6: Remote MCP physproof_audit_quality & physproof://quality/ledger parity with WebMCP', async () => {
  const { MCP_TOOLS, MCP_RESOURCES, handleMcpRequest } = await import('../src/agent_interop.ts');
  const { READONLY_TOOLS: WEBMCP_TOOLS } = await import('../public/webmcp.js');

  assert.ok(MCP_TOOLS.some((t) => t.name === 'physproof_audit_quality'), 'Remote MCP must expose physproof_audit_quality');
  assert.ok(WEBMCP_TOOLS.some((t) => t.name === 'physproof_audit_quality'), 'WebMCP must expose physproof_audit_quality');
  assert.ok(MCP_RESOURCES.some((r) => r.uri === 'physproof://quality/ledger'), 'Remote MCP must expose physproof://quality/ledger');

  const sampleLedger = {
    schema: 'ppl-quality-ledger-v1',
    kernel_authority: 0,
    summary: { total_modules: 2, pq_law: 1, pq_grounded: 2, pq_bridge: 1, pq_text: 2 },
    modules: [
      { module: 'PhysProof.Physics.Contracts.FlagshipBridges', pq_flags: 0xf000 },
      { module: 'PhysProof.Util.HeadlineScope', pq_flags: 0xa000 },
    ],
    bridges: [{ id: 'PP-0293', slug: 'gksl' }],
    calibration: { total_sample: 116 },
  };
  const mockEnv = {
    CORPUS_R2: { async get() { return null; } },
    ASSETS: {
      async fetch(req) {
        if (new URL(req.url).pathname === '/data/quality-ledger.json') {
          return new Response(JSON.stringify(sampleLedger), { headers: { 'Content-Type': 'application/json' } });
        }
        return new Response('', { status: 404 });
      },
    },
  };
  const callRpc = async (method, params = {}) => {
    const res = await handleMcpRequest(
      new Request('https://physproof.thisness.us/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      }),
      mockEnv,
    );
    assert.equal(res.status, 200);
    return res.json();
  };

  const out = await callRpc('tools/call', { name: 'physproof_audit_quality', arguments: { section: 'modules', pillar: 'bridge' } });
  const parsed = JSON.parse(out.result.content[0].text);
  assert.equal(parsed.kernel_authority, 0);
  assert.equal(parsed.matched_modules, 1);
  assert.equal(parsed.modules[0].module, 'PhysProof.Physics.Contracts.FlagshipBridges');

  const resRead = await callRpc('resources/read', { uri: 'physproof://quality/ledger' });
  const resParsed = JSON.parse(resRead.result.contents[0].text);
  assert.equal(resParsed.schema, 'ppl-quality-ledger-v1');
});

test('Wave 6B: offline Gate 25 quality_ledger_build parity smoke check & worker CORPUS_CACHE_CONTROL', () => {
  const out = execFileSync(
    'python3',
    [
      '-c',
      `import sys; sys.path.insert(0, 'scripts'); import quality_ledger_build as q; ` +
      `assert q.FLAG_PQ_LAW == 4096 and q.FLAG_PQ_GROUNDED == 8192 and q.FLAG_PQ_BRIDGE == 16384 and q.FLAG_PQ_TEXT == 32768; ` +
      `print('OK')`,
    ],
    { cwd: ROOT, encoding: 'utf8' },
  );
  assert.equal(out.trim(), 'OK');
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  assert.ok(
    workerSrc.includes("'/quality-ledger.json', 'head/quality-ledger.json', '/data/quality-ledger.json', CORPUS_CACHE_CONTROL"),
    'worker.ts must serve /quality-ledger.json with CORPUS_CACHE_CONTROL (zero stale-while-revalidate)',
  );
  assert.ok(
    workerSrc.includes("'/verify-sigs.json', 'head/verify-sigs.json', '/data/verify-sigs.json', CORPUS_CACHE_CONTROL"),
    'worker.ts must serve /verify-sigs.json with CORPUS_CACHE_CONTROL (zero stale-while-revalidate)',
  );
  assert.ok(workerSrc.includes("'quality-ledger.json': {"), 'worker.ts PUT genericJsonTargets must include quality-ledger.json');
  assert.ok(workerSrc.includes("'verify-sigs.json': {"), 'worker.ts PUT genericJsonTargets must include verify-sigs.json');
});
