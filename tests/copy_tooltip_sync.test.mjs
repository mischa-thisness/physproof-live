import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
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

  // 2. Proof closure count parity across proofs.json, index.html, server.json, and catalog.rs
  const proofCount = proofs.proofs.length;
  assert.ok(proofCount >= 86, `Expected >= 86 proof closures, got ${proofCount}`);
  assert.ok(
    htmlSrc.includes(`${proofCount} in-browser nanoda_lib Lean 4 proofs`) ||
      htmlSrc.includes(`${proofCount} nanoda_lib Kernel Proofs`),
    `public/index.html metadata must reflect ${proofCount} kernel proofs`
  );
  assert.ok(
    String(serverJson.description || '').includes(`${proofCount} nanoda_lib kernel proofs`),
    `server.json description must advertise ${proofCount} nanoda_lib kernel proofs`
  );
  assert.ok(
    catalogSrc.includes(`${proofCount}/${proofCount} R2 closures scanned`) &&
      catalogSrc.includes(`Audits all ${proofCount} exported R2 nanoda_lib NDJSON closures`),
    `crates/physproof-tips/src/catalog.rs must match ${proofCount} exported R2 closures`
  );
  assert.ok(!/928\s+Lean\s+declarations/i.test(catalogSrc), 'catalog.rs must not contain stale "928 Lean declarations" copy');

  // A proof file can be replaced by one of another size, so only proofs.json has its size.
  for (const name of ['lab-quest.json', 'lab-silicon.json']) {
    assert.doesNotMatch(readText(`public/data/${name}`), /"(gz_bytes|gz_kb|after_gz_kb)"/, `public/data/${name} must not copy sizes from proofs.json`);
  }

  // Run scripts/sync_copy_counts.py --check to guarantee zero drift across all synced targets
  const pyBin = process.platform === 'win32' ? 'python' : 'python3';
  const syncOut = execFileSync(pyBin, [path.join(ROOT, 'scripts', 'sync_copy_counts.py'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.ok(syncOut.includes('sync_copy_counts OK'), `sync_copy_counts.py --check failed: ${syncOut}`);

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

  // The site stores and publishes these details of every visit, so no tooltip may say that it does not.
  if (readText('src/worker.ts').includes('cf.postalCode')) {
    const session = (kind, key) => resolveTip(kind, key)?.body ?? assert.fail(`tips.wasm must resolve ${key}`);
    for (const body of [session(17, 'POP / LOCATION'), session(3, 'insp.grp.edge'), session(1, 'insp-sid')]) {
      assert.match(body, /postal code/);
      assert.match(body, /anyone can read it/);
    }
    assert.match(session(22, 'dl.sessions'), /not anonymized/);
    assert.doesNotMatch(dec.decode(tipsBytes), /anonymized visitor|strictly city\/region|zero invasive tracking|without leaking precision/);
  }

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

test('v0.18.59 Wave 4 structural performance: O(1) incremental session_agg, lazy CSS/JS splits, shared kernel worker, beacon throttle & tablet header', async () => {
  // 1. Direct unit test of O(1) incremental cohort & breakdown aggregation (src/session_agg.ts)
  const { createSessionAggState, applySessionDelta, finalizeSessionAgg } = await import('../src/session_agg.ts');
  const quantiles = (vals) => {
    const clean = vals.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
    if (!clean.length) return { p50: 0, p95: 0 };
    return {
      p50: clean[Math.floor((clean.length - 1) * 0.5)],
      p95: clean[Math.floor((clean.length - 1) * 0.95)],
    };
  };
  const agg = createSessionAggState();
  const baseRow = (overrides) => ({
    sid: 's-1',
    last_seen: 1797300000000,
    active: 1,
    event_count: 1,
    hz: 120,
    form_factor: 'desktop',
    browser: 'Chrome',
    os: 'Windows',
    cpu_arch: 'x86_64',
    gpu_summary: 'RTX 5090',
    webgpu: 1,
    colo: 'LAX',
    country: 'US',
    http_proto: 'HTTP/3',
    ttfb_ms: 0,
    cold_boot_ms: 0,
    wasm_us: 0,
    as_org: 'Residential',
    is_bot: 0,
    actor_class: 'human',
    agent_name: '',
    agent_vendor: '',
    agent_kind: '',
    path: '/',
    ...overrides,
  });

  // Insert 3 sessions: human, AI agent on MCP tool, and generic bot
  const human1 = baseRow({ sid: 'h1', event_count: 2, ttfb_ms: 0, cold_boot_ms: 0, wasm_us: 0 });
  const agent1 = baseRow({
    sid: 'a1',
    event_count: 5,
    hz: 0,
    browser: 'Claude-MCP',
    webgpu: 0,
    http_proto: 'HTTP/2',
    ttfb_ms: 14,
    cold_boot_ms: 0,
    wasm_us: 0,
    is_bot: 1,
    actor_class: 'agent',
    agent_name: 'Claude',
    agent_vendor: 'Anthropic',
    agent_kind: 'mcp_client',
    path: '/mcp/tool:physproof_stats',
  });
  const bot1 = baseRow({
    sid: 'b1',
    event_count: 1,
    hz: 0,
    browser: 'Googlebot',
    webgpu: 0,
    http_proto: 'HTTP/2',
    is_bot: 1,
    actor_class: 'bot',
    path: '/robots.txt',
  });

  applySessionDelta(agg, null, human1);
  applySessionDelta(agg, null, agent1);
  applySessionDelta(agg, null, bot1);

  // Upsert human1: richer metrics arrive, browser & GPU refine, event_count increments
  const human1Next = baseRow({
    sid: 'h1',
    event_count: 7,
    browser: 'Chrome 135',
    gpu_summary: 'NVIDIA RTX 5090',
    ttfb_ms: 28,
    cold_boot_ms: 16,
    wasm_us: 420,
  });
  applySessionDelta(agg, human1, human1Next);

  const snap1 = finalizeSessionAgg(agg, { all: 2, human: 1, agent: 1, bot: 0 }, quantiles);
  assert.equal(snap1.scalarCount, 3);
  assert.equal(snap1.allAgg.metrics.total_sessions, 3);
  assert.equal(snap1.allAgg.metrics.active_sessions, 2);
  assert.equal(snap1.allAgg.metrics.total_events, 13);
  assert.equal(snap1.allAgg.metrics.bot_sessions, 2);
  assert.equal(snap1.allAgg.metrics.agent_sessions, 1);
  assert.equal(snap1.allAgg.metrics.generic_bot_sessions, 1);
  assert.equal(snap1.humanAgg.metrics.total_sessions, 1);
  assert.equal(snap1.humanAgg.metrics.total_events, 7);
  assert.equal(snap1.humanAgg.metrics.median_ttfb_ms, 28);
  assert.equal(snap1.humanAgg.metrics.median_boot_ms, 16);
  assert.equal(snap1.humanAgg.metrics.median_wasm_us, 420);
  assert.equal(snap1.humanAgg.metrics.http3_pct, 100);
  assert.equal(snap1.humanAgg.metrics.webgpu_pct, 100);
  assert.equal(snap1.humanAgg.metrics.high_hz_pct, 100);
  // Old 'Chrome' and 'RTX 5090' buckets must be cleanly pruned to 0 (not leaked or negative)
  assert.equal(snap1.humanAgg.breakdowns.browsers.length, 1);
  assert.equal(snap1.humanAgg.breakdowns.browsers[0].label, 'Chrome 135');
  assert.equal(snap1.humanAgg.breakdowns.gpus[0].label, 'NVIDIA RTX 5090');
  assert.equal(snap1.agentAgg.breakdowns.mcp_tools[0].label, 'tool:physproof_stats');
  assert.equal(snap1.agentAgg.breakdowns.agents[0].label, 'Claude (Anthropic)');

  // Cohort switch: human1 reclassifies to agent
  const humanAsAgent = baseRow({
    ...human1Next,
    is_bot: 1,
    actor_class: 'agent',
    agent_name: 'Codex',
    agent_vendor: 'OpenAI',
    agent_kind: 'cli_agent',
    path: '/mcp/tool:physproof_search',
  });
  applySessionDelta(agg, human1Next, humanAsAgent);
  const snap2 = finalizeSessionAgg(agg, { all: 2, human: 0, agent: 2, bot: 0 }, quantiles);
  assert.equal(snap2.allAgg.metrics.total_sessions, 3);
  assert.equal(snap2.humanAgg.metrics.total_sessions, 0);
  assert.equal(snap2.agentAgg.metrics.total_sessions, 2);
  assert.equal(snap2.allAgg.metrics.agent_sessions, 2);
  assert.equal(snap2.allAgg.metrics.bot_sessions, 3);
  assert.equal(snap2.allAgg.metrics.generic_bot_sessions, 1);

  // 2. Cold-boot CSS reduction (>15 KB reclaimed into strictly lazy @layer views sheets) & tablet 768px header fix
  const appCss = readText('public/app.css');
  const appJs = readText('public/app.js');
  const htmlSrc = readText('public/index.html');
  assert.ok(appCss.length <= 145_000, `public/app.css (${appCss.length} B) must stay <= 145,000 B after lazy view extraction`);
  assert.ok(appCss.includes('@media (min-width:768px) and (max-width:960px)'), 'public/app.css must prevent 768px tablet header clipping');
  for (const [cssFile, loaderFile, loaderFn] of [
    ['public/riscv.css', 'public/riscv_ui.js', 'ensureRiscvCss'],
    ['public/control.css', 'public/control_ui.js', 'ensureControlCss'],
    ['public/lab.css', 'public/lab.js', 'ensureLabCss'],
  ]) {
    const cssText = readText(cssFile);
    const loaderText = readText(loaderFile);
    const base = path.basename(cssFile);
    assert.ok(cssText.includes('@layer views{') && cssText.length > 1000, `${cssFile} must exist with @layer views styles`);
    assert.ok(loaderText.includes(loaderFn) && loaderText.includes(`/${base}`), `${loaderFile} must lazily inject /${base}`);
    assert.ok(!htmlSrc.includes(base) && !appJs.includes(base), `/${base} must remain strictly lazy (absent from index.html & app.js)`);
  }

  // 3. Monolithic live_ui.js split: #telemetry Cloud Compute build deck lives in strictly lazy build_telemetry_ui.js
  const liveJs = readText('public/live_ui.js');
  const buildTelJs = readText('public/build_telemetry_ui.js');
  assert.ok(liveJs.length <= 345_000, `public/live_ui.js (${liveJs.length} B) must stay <= 345,000 B after build deck extraction`);
  assert.ok(buildTelJs.includes('export function createBuildTelemetryDeck('), 'public/build_telemetry_ui.js must export createBuildTelemetryDeck');
  assert.ok(liveJs.includes("import(liveAssetUrl('/build_telemetry_ui.js'))"), 'public/live_ui.js must lazily import build_telemetry_ui.js only on #telemetry');
  assert.ok(!appJs.includes('build_telemetry_ui.js') && !htmlSrc.includes('build_telemetry_ui.js'), 'build_telemetry_ui.js must not load on cold boot');

  // 4. Unified singleton kernel_worker.js in lab.js, ~18 FPS passive beacon throttle in graph.js, and O(1) TelemetryHub
  const labJs = readText('public/lab.js');
  const graphJs = readText('public/graph.js');
  const telHubSrc = readText('src/telemetry_hub.ts');
  assert.ok(labJs.includes('verifyProofInSharedWorker') && !labJs.includes('new Worker('), 'public/lab.js must share kernel_ui.js idle-reaped worker with zero duplicate Workers');
  assert.ok(graphJs.includes('BEACON_THROTTLE_MS') && graphJs.includes('passiveBeaconOnly'), 'public/graph.js must throttle passive live-beacon pulsing when idle');
  assert.ok(telHubSrc.includes('hub_session_agg_v1') && telHubSrc.includes('applySessionDelta'), 'src/telemetry_hub.ts must maintain O(1) incremental session_agg counters');
  assert.ok(!/DELETE\s+FROM/i.test(telHubSrc), 'src/telemetry_hub.ts must remain strictly forever append-only (zero DELETE FROM)');
});

test('tips.wasm exhaustive dual-layer hygiene, forbidden meta-label guard & literal tip-key resolution', async () => {
  const tipsBytes = fs.readFileSync(path.join(ROOT, 'public', 'tips.wasm'));
  assert.ok(tipsBytes.length <= 640_000, `public/tips.wasm ${tipsBytes.length} B exceeds 640,000 B lazy cap (+0 B cold boot)`);
  const { instance } = await WebAssembly.instantiate(tipsBytes);
  const te = instance.exports;
  const tMem = new Uint8Array(te.memory.buffer);
  const tIn = new Uint8Array(te.memory.buffer, te.in_ptr(), te.in_cap());
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const readRes = () => ({
    title: dec.decode(tMem.subarray(te.res_title_ptr(), te.res_title_ptr() + te.res_title_len())),
    tag: dec.decode(tMem.subarray(te.res_tag_ptr(), te.res_tag_ptr() + te.res_tag_len())),
    body: dec.decode(tMem.subarray(te.res_body_ptr(), te.res_body_ptr() + te.res_body_len())),
  });
  const resolveTip = (kind, key, flags = 0) => {
    const n = enc.encodeInto(String(key), tIn).written;
    return n && te.resolve(kind, n, flags) ? readRes() : null;
  };

  const FORBIDDEN_META_RE =
    /plain language explainer|plain-language explainer|plain english:|in plain english|plain-english|plain-language|plain guide:|plain-spoken|\beli5\b|tl;dr:/i;

  const entryCount = te.entry_count();
  assert.ok(entryCount >= 1700, `Expected >= 1700 tips.wasm entries after full coverage merge, got ${entryCount}`);
  for (let i = 0; i < entryCount; i++) {
    assert.equal(te.select_entry(i), 1, `tips.wasm select_entry(${i}) failed`);
    const { title, tag, body } = readRes();
    const sepIdx = body.indexOf('\x1e');
    assert.ok(sepIdx > 0 && body.indexOf('\x1e', sepIdx + 1) === -1, `tips.wasm entry #${i} (${title}) must contain exactly one \\x1e separator`);
    assert.ok(body.slice(0, sepIdx).trim().length > 0 && body.slice(sepIdx + 1).trim().length > 0, `tips.wasm entry #${i} (${title}) has empty tech or plain half`);
    const blob = `${title}\n${tag}\n${body}`;
    assert.equal(blob.includes('`'), false, `tips.wasm entry #${i} (${title}) contains raw backtick`);
    assert.equal(FORBIDDEN_META_RE.test(blob), false, `tips.wasm entry #${i} (${title}) contains forbidden meta-label: ${blob.match(FORBIDDEN_META_RE)?.[0]}`);
  }

  for (const rel of ['public/trust_explainers.js', 'public/lean_viewer.js']) {
    const txt = readText(rel);
    assert.equal(txt.includes('Plain English: '), false, `${rel} must not contain 'Plain English: ' prefixes`);
  }

  // Verify every literal data-tip-key / dataset.tipKey / setAttribute('data-tip-key', ...) / tip(..., '...') resolves in tips.wasm (KIND_KEY = 3)
  const pubDir = path.join(ROOT, 'public');
  const scanFiles = ['index.html', ...fs.readdirSync(pubDir).filter((f) => f.endsWith('.js'))];
  const literalKeys = new Set();
  const patterns = [
    /data-tip-key="([^"$\\{}]+)"/g,
    /data-tip-key='([^'$\\{}]+)'/g,
    /dataset\.tipKey\s*=\s*['"]([a-zA-Z0-9._:-]+)['"]/g,
    /setAttribute\(\s*['"]data-tip-key['"]\s*,\s*['"]([a-zA-Z0-9._:-]+)['"]\s*\)/g,
    /\btip\(\s*[^,)]+,\s*['"]([a-z][a-z0-9_]*(?:\.[a-zA-Z0-9_-]+)+)['"]\s*\)/g,
  ];
  for (const fname of scanFiles) {
    const src = fs.readFileSync(path.join(pubDir, fname), 'utf8');
    for (const re of patterns) {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(src))) {
        const k = m[1].trim();
        if (k) literalKeys.add(`${k}  (${fname})`);
      }
    }
  }
  const missingKeys = [];
  const checkedKeys = new Set();
  for (const entry of literalKeys) {
    const [k] = entry.split('  (');
    if (checkedKeys.has(k)) continue;
    checkedKeys.add(k);
    if (!resolveTip(3, k, 0)) missingKeys.push(entry);
  }
  assert.deepEqual(missingKeys, [], `Unresolved literal data-tip-key references: ${missingKeys.join(', ')}`);

  // Verify new lib.rs routing rules & guards
  assert.ok(resolveTip(1, 'live-rate-lab'), 'ID_ALIASES must resolve live-rate-lab');
  assert.ok(resolveTip(1, 'live-rate-telemetry'), 'ID_ALIASES must resolve live-rate-telemetry');
  assert.ok(resolveTip(5, 'COMPILED LEAN MODULE'), 'TH_ALIASES must resolve COMPILED LEAN MODULE');
  assert.ok(resolveTip(9, 'REQUESTED BUILD TARGETS (3 goals)'), 'KIND_BUILD_SPEC must resolve REQUESTED BUILD TARGETS');
  assert.ok(resolveTip(21, 'E3.5 PUBLIC PIPELINE'), 'BADGE_RULES must resolve E3.5');
  assert.ok(resolveTip(21, 'PURE CIC₀ · 0 AX'), 'BADGE_RULES must resolve PURE CIC');
  assert.equal(resolveTip(22, 'VERIFY ALL 592', 1)?.title, resolveTip(22, 'VERIFY 592', 1)?.title, 'ACT_BTN_RULES must route ALL 592 to act.verify_592');
  assert.equal(resolveTip(22, 'PhysProofSoC · Tier-0 CIC₀', 2)?.title, resolveTip(22, 'kcard.soc', 0)?.title, 'PILL_RULES must route PhysProofSoC to kcard.soc');
  assert.equal(resolveTip(22, 'PhysProofOS · Tier-0 CIC₀', 2)?.title, resolveTip(22, 'kcard.os', 0)?.title, 'PILL_RULES must route PhysProofOS to kcard.os');
  assert.equal(resolveTip(22, 'The π Lab · Rung 1A', 2)?.title, resolveTip(22, 'kcard.pi', 0)?.title, 'PILL_RULES must route The π Lab to kcard.pi');
  assert.equal(resolveTip(22, 'Wave 2 · C1', 2)?.title, resolveTip(22, 'kcard.wave2', 0)?.title, 'PILL_RULES must route Wave 2 to kcard.wave2');
  assert.equal(resolveTip(22, 'Wave 3 · C2', 2)?.title, resolveTip(22, 'kcard.wave3', 0)?.title, 'PILL_RULES must route Wave 3 to kcard.wave3');
  assert.equal(resolveTip(22, 'Needs B3 RTL link', 2), null, 'PILL_RULES must NOT false-match Needs B3 RTL link to kcard.soc');
  for (const href of [
    'https://github.com/users/mischa-thisness/projects/3',
    'https://github.com/mischa-thisness/physproof-system/tree/main/os',
    'https://github.com/mischa-thisness/physproof-system/tree/main/silicon',
    '/llms-full.txt',
    '/ai.txt',
    '/.well-known/tdmrep.json',
    '/.well-known/mcp/server.json',
    '/?log=live&room=main&format=sse&follow=0&limit=10',
  ]) {
    assert.ok(resolveTip(22, href, 3), `HREF_RULES must resolve ${href}`);
  }
});
