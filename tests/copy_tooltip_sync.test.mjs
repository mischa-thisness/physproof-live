import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const readText = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJson = (rel) => JSON.parse(readText(rel));

test('v0.18.55 automated copy, counter, version & tooltip sync-parity gate', async () => {
  const pkg = readJson('package.json');
  const serverJson = readJson('server.json');
  const proofs = readJson('public/data/proofs.json');
  const lab = readJson('public/data/lab.json');
  const workerSrc = readText('src/worker.ts');
  const agentInteropSrc = readText('src/agent_interop.ts');
  const htmlSrc = readText('public/index.html');
  const labJsSrc = readText('public/lab.js');
  const labV2Src = readText('public/lab_v2.js');
  const catalogSrc = readText('crates/physproof-tips/src/catalog.rs');

  // 1. Version parity across package.json, server.json, src/worker.ts, src/agent_interop.ts
  const assetRevMatch = workerSrc.match(/const ASSET_REV = '([^']+)'/);
  assert.ok(assetRevMatch, 'src/worker.ts must declare ASSET_REV');
  assert.equal(serverJson.version, pkg.version, 'server.json version must match package.json');
  assert.equal(assetRevMatch[1], pkg.version, 'ASSET_REV must match package.json version');
  assert.ok(
    agentInteropSrc.includes(`version: '${pkg.version}'`) && agentInteropSrc.includes(`physproof-live/${pkg.version}`),
    `src/agent_interop.ts version strings must match ${pkg.version}`
  );

  // 2. Proof closure count parity across proofs.json and index.html
  const proofCount = proofs.proofs.length;
  assert.ok(proofCount >= 85, `Expected >= 85 proof closures, got ${proofCount}`);
  assert.ok(
    htmlSrc.includes(`${proofCount} in-browser nanoda_lib Lean 4 proofs`) ||
      htmlSrc.includes(`${proofCount} nanoda_lib Kernel Proofs`),
    `public/index.html metadata must reflect ${proofCount} kernel proofs`
  );

  // 3. Hensen 2015 E4 proof metadata parity across proofs.json, lab.json, lab.js, lab_v2.js, and tips.wasm
  const hensen = proofs.proofs.find((p) => p.key === 'hensen2015_e4');
  assert.ok(hensen, 'public/data/proofs.json must contain hensen2015_e4');
  assert.equal(lab.proof.gz_bytes, hensen.gz_bytes, 'lab.json hensen2015_e4 gz_bytes drifted from proofs.json');
  assert.equal(lab.proof.raw_bytes, hensen.raw_bytes, 'lab.json hensen2015_e4 raw_bytes drifted from proofs.json');
  if (hensen.zero_axioms) {
    assert.deepEqual(lab.proof.expected_axioms, [], 'lab.json expected_axioms must be [] when hensen2015_e4 is zero_axioms');
    assert.ok(!/propext only/i.test(hensen.summary), 'proofs.json hensen2015_e4 summary must not contain stale "propext only"');
    assert.ok(!/928 decl/i.test(hensen.summary), 'proofs.json hensen2015_e4 summary must not contain stale "928 decls"');
  }
  const expectedKb = (hensen.gz_bytes / 1024).toFixed(1);
  const expectedDecls = String(lab.proof.decls_checked);

  for (const [name, src] of [
    ['public/lab.js', labJsSrc],
    ['public/lab_v2.js', labV2Src],
    ['crates/physproof-tips/src/catalog.rs', catalogSrc],
  ]) {
    assert.ok(!src.includes('410.3'), `${name} still contains stale 410.3 KB hensen2015_e4 size`);
    assert.ok(!/928[- ]decl/i.test(src), `${name} still contains stale 928 decls reference`);
    assert.ok(!/propext only/i.test(src), `${name} still contains stale "propext only" copy`);
  }

  // Verify compiled public/tips.wasm itself reflects live hensen2015_e4 decl count & size
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  const { instance: tipsInst } = await WebAssembly.instantiate(tipsBytes);
  const te = tipsInst.exports;
  const tMem = new Uint8Array(te.memory.buffer);
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const resolveTip = (kind, key) => {
    const n = enc.encodeInto(key, tIn).written;
    if (!te.resolve(kind, n, 0)) return null;
    return {
      title: dec.decode(tMem.subarray(te.res_title_ptr(), te.res_title_ptr() + te.res_title_len())),
      tag: dec.decode(tMem.subarray(te.res_tag_ptr(), te.res_tag_ptr() + te.res_tag_len())),
      body: dec.decode(tMem.subarray(te.res_body_ptr(), te.res_body_ptr() + te.res_body_len())),
    };
  };
  const labVerifyTip = resolveTip(1, 'lab-verify-btn');
  assert.ok(labVerifyTip, 'tips.wasm must resolve lab-verify-btn');
  assert.ok(labVerifyTip.tag.includes(expectedDecls), `tips.wasm lab-verify-btn tag must mention ${expectedDecls} decls, got ${labVerifyTip.tag}`);
  assert.ok(labVerifyTip.body.includes(expectedKb), `tips.wasm lab-verify-btn body must mention ${expectedKb} KB`);
  assert.ok(!labVerifyTip.body.includes('410.3') && !labVerifyTip.body.includes('928'), 'tips.wasm lab-verify-btn must not carry stale 410.3/928 copy');

  // 4. MCP tool count parity across agent_interop.ts, index.html, and tips.wasm
  const { MCP_TOOLS } = await import('../src/agent_interop.ts');
  const toolCount = MCP_TOOLS.length;
  assert.ok(toolCount >= 16, `Expected >= 16 MCP tools, got ${toolCount}`);
  assert.ok(
    htmlSrc.includes(`Remote MCP Server (${toolCount} read-only tools)`),
    `public/index.html <noscript> must advertise ${toolCount} read-only MCP tools`
  );
  const agentsTip = resolveTip(1, 'agents-toggle');
  assert.ok(agentsTip?.body.includes(`${toolCount} strictly read-only`), `tips.wasm agents-toggle must mention ${toolCount} tools`);

  // 5. Dynamic corpus count & unversioned favicon in index.html
  assert.ok(!htmlSrc.includes('1,719-module corpus'), 'public/index.html must not hardcode stale 1,719-module corpus count');
  assert.ok(htmlSrc.includes('id="j-frontier-mod-cnt"'), 'public/index.html must expose #j-frontier-mod-cnt for live hydration');
  assert.ok(!htmlSrc.includes('/favicon.svg?v='), 'public/index.html must not pin stale favicon query string');
});

test('v0.18.55 Wave 1-3 regression guards: wire downsampler, bounded NDJSON, shortcut guard, strict 404, ARIA & reduced motion', async () => {
  // 1. LiveTraceRoom wire downsampler preserves peaks, first/last, and raw tail without mutating input
  const { downsampleBuildSamplesForWire } = await import('../src/build_wire.ts');
  const raw = Array.from({ length: 3600 }, (_, i) => ({
    seq: i + 1,
    ts: 1797292800000 + i * 2000,
    cpu_pct: i === 1234 ? 99.8 : 20 + (i % 15),
    ram_used_gb: i === 2345 ? 48.5 : 10 + (i % 4),
    ram_total_gb: 50.99,
    load1: 4.0,
    disk_r_mbs: i === 1500 ? 850 : 12,
    disk_w_mbs: 4,
    net_rx_mbs: 5,
    net_tx_mbs: 2,
  }));
  const res = downsampleBuildSamplesForWire(raw, 600, 120);
  const wired = res.samples;
  assert.equal(raw.length, 3600, 'Downsampler must never mutate or truncate canonical input array');
  assert.equal(res.total, 3600, 'Downsampler must report exact total raw sample count');
  assert.equal(res.downsampled, true, 'Downsampler must flag >720-sample runs as downsampled');
  assert.ok(wired.length <= 720, `Wire snapshot must stay bounded <= 720 samples, got ${wired.length}`);
  assert.equal(wired[0].seq, 1, 'First sample must be preserved');
  assert.equal(wired[wired.length - 1].seq, 3600, 'Latest sample must be preserved');
  assert.equal(wired[wired.length - 120].seq, 3481, 'Latest 120 raw tail samples must be preserved losslessly');
  assert.ok(wired.some((s) => s.cpu_pct === 99.8), 'Peak CPU spike must survive wire downsampling');
  assert.ok(wired.some((s) => s.ram_used_gb === 48.5), 'Peak RAM spike must survive wire downsampling');
  assert.ok(wired.some((s) => s.disk_r_mbs === 850), 'Peak Disk I/O spike must survive wire downsampling');

  // 2. Agent interop discovery routes (/server.json & unified strict CSP without data: img-src)
  const { handleDiscoveryRoute } = await import('../src/agent_interop.ts');
  const sRes = await handleDiscoveryRoute('/server.json', new Request('https://physproof.thisness.us/server.json'), {});
  assert.equal(sRes?.status, 200, '/server.json must return 200 JSON');
  const sCsp = sRes.headers.get('Content-Security-Policy') || '';
  assert.ok(sCsp.includes("img-src 'self'") && !sCsp.includes("img-src 'self' data:"), `Discovery CSP must use strict img-src 'self', got: ${sCsp}`);

  // 3. Source invariants across Waves 1-3 (zero deletions, shortcut guard, ARIA, reduced motion, desktop 1280px fixes)
  const workerSrc = readText('src/worker.ts');
  const telHubSrc = readText('src/telemetry_hub.ts');
  const appJs = readText('public/app.js');
  const appCss = readText('public/app.css');
  const htmlSrc = readText('public/index.html');
  const framesJs = readText('public/frames.js');
  const tooltipsJs = readText('public/tooltips.js');
  const graphJs = readText('public/graph.js');
  const controlJs = readText('public/control_ui.js');
  const socJs = readText('public/soc_ui.js');
  const labSiJs = readText('public/lab_silicon.js');

  assert.ok(telHubSrc.includes('ROLLUP_BATCH_CHUNKS') && telHubSrc.includes('getSessionsKeysetPage'), 'TelemetryHub must support R2 rollup super-chunks & keyset pagination');
  assert.ok(!/DELETE\s+FROM/i.test(telHubSrc), 'TelemetryHub must NEVER delete stored telemetry or session rows');
  assert.ok(workerSrc.includes("pathname === '/control-cert.json'") && workerSrc.includes('status: 404'), 'Worker must edge-cache /control-cert.json and return strict 404 on unknown subpaths');
  assert.ok(appJs.includes('if (e.ctrlKey || e.metaKey || e.altKey) return;'), 'app.js must guard global single-key shortcuts against Ctrl/Meta/Alt modifiers');
  assert.ok(appJs.length <= 132_000, `public/app.js (${appJs.length} B) must stay <= 132,000 B`);
  assert.ok(appCss.length <= 160_000, `public/app.css (${appCss.length} B) must stay <= 160,000 B`);
  assert.ok(appCss.includes('--ink-3:#738096'), 'app.css must lift --ink-3 to WCAG AA #738096');
  assert.ok(appCss.includes('@media (min-width:1440px)') && appCss.includes('@media (max-width:1360px){.ftr-k-core{display:none}}'), 'app.css must prevent 1280x800 HUD & footer clipping');
  assert.ok(htmlSrc.includes('role="grid"') && htmlSrc.includes('role="rowgroup"') && htmlSrc.includes('role="columnheader"'), 'index.html must expose valid ARIA grid semantics');
  assert.ok(framesJs.includes('positionMenu') && tooltipsJs.includes('isContentEditable'), 'frames.js must anchor popover dynamically and tooltips.js must ignore focused inputs');
  assert.ok(graphJs.includes('0Hz IDLE') && graphJs.includes('prefers-reduced-motion'), 'graph.js must support 0Hz idle standby and prefers-reduced-motion');
  assert.ok(controlJs.includes('prefers-reduced-motion') && controlJs.includes('explainerEl'), 'control_ui.js must update #ctrl-explainer per track and honor prefers-reduced-motion');
  assert.ok(socJs.includes('prefers-reduced-motion') && labSiJs.includes('prefers-reduced-motion'), 'soc_ui.js and lab_silicon.js must honor prefers-reduced-motion');
});
