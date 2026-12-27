#!/usr/bin/env node
// PhysProof Live — Post-Deploy Worker-vs-R2 Parity & Live PP-0260 Smoke Gate (CI-1)
// Verifies live deployed Worker + R2 assets, strict CSP, cold-boot budget, live Wasm 3-way
// 0-LSB lockstep (stage0_lrat.wasm RV64 == soc.wasm SOC-015), PCA1 tamper rejection, the contents of
// meta.json, epistemic-manifest.json, proofs.json, metal-status.json, soc.json, chronicle.json, and
// splitk-empirical.json, and parity of the first three and chronicle.json: one PhysProof commit, the
// hashes epistemic-manifest.json has of meta.json and proofs.json, and one source (R2 or the release).

import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const DEFAULT_BASE_URL = process.env.PHYSPROOF_LIVE_URL || 'https://physproof.thisness.us';
const DEFAULT_TIMEOUT_MS = 15_000;
const APP_JS_CAP_BYTES = 132_000;
const LRAT_WASM_CAP_BYTES = 16_384;
const SOC_WASM_CAP_BYTES = 32_768;

const PP0260_PROOF_KEYS = [
  'simplex_envelope0_cic0',
  'soc_q411_mac_tile_cic0',
  'leanos_pcc_wire_gate_cic0',
  'leanos_q411_pcbm_compiler_cic0',
];

const FORBIDDEN_COLD_BOOT_ASSETS = [
  'neural_gate_ui.js',
  'neural_gate.css',
  'stage0_lrat.wasm',
  'soc.wasm',
  'splitk-empirical.json',
];

const LRAT_REQUIRED_EXPORTS = [
  'lrat_buf_ptr',
  'lrat_buf_cap',
  'lrat_crc32',
  'pcbm_verify_v1_rv64',
  'q411_vs_fp_splitk_probe',
  'q411_rv64_dot_exec',
  'toploc_commit_write',
  'toploc_commit_check',
  'pcbm_exec_rv64_simplex',
  'simplex_last_decision',
  'pcc_wire_gate_audit',
  'pca1_mac61_sign_demo',
  'pca1_mac61_verify',
];

const SOC_REQUIRED_EXPORTS = [
  'soc_q411_mac_reset',
  'soc_q411_mac_step',
  'soc_q411_mac_finalize',
  'soc_q411_mac_acc',
  'soc_q411_mac_cycles',
  'soc_q411_mac_lanes',
  'soc_q411_mac_early_exit',
];

async function fetchWithTimeout(fetchImpl, url, timeoutMs, extraHeaders = {}) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(new Error(`timeout after ${timeoutMs} ms`)), timeoutMs);
  try {
    return await fetchImpl(url, {
      redirect: 'follow',
      signal: ac.signal,
      headers: {
        'User-Agent': 'physproof-deploy-check/1.0',
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

function record(checks, name, ok, detail) {
  checks.push({ name, ok: Boolean(ok), detail: String(detail) });
}

export async function runDeployVerify(opts = {}) {
  const baseUrl = String(opts.baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '');
  const fetchImpl = opts.fetchImpl || globalThis.fetch;
  const timeoutMs = Number(opts.timeoutMs || DEFAULT_TIMEOUT_MS);
  if (typeof fetchImpl !== 'function') {
    throw new Error('fetch implementation required');
  }

  const checks = [];
  const tStart = Date.now();

  // 1. Root HTML, strict CSP, cold-boot isolation, and ?v= asset revision
  let assetRev = '';
  try {
    const res = await fetchWithTimeout(fetchImpl, `${baseUrl}/`, timeoutMs, { Accept: 'text/html' });
    const html = await res.text();
    const csp = res.headers.get('content-security-policy') || '';
    const nosniff = res.headers.get('x-content-type-options') || '';
    record(checks, 'root_http_200', res.status === 200 && html.length > 2000, `status=${res.status}, bytes=${html.length}`);
    const cspOk = csp.includes("script-src 'self' 'wasm-unsafe-eval'") && csp.includes("worker-src 'self'");
    record(checks, 'root_strict_csp', cspOk && nosniff.toLowerCase() === 'nosniff', `csp_ok=${cspOk}, nosniff=${nosniff}`);

    const leaked = FORBIDDEN_COLD_BOOT_ASSETS.filter((a) => {
      const escaped = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:src|href)\\s*=\\s*["'][^"']*${escaped}`, 'i').test(html);
    });
    record(checks, 'cold_boot_zero_leak', leaked.length === 0, leaked.length === 0 ? '0 lazy PP-0260 assets preloaded/linked in root HTML' : `leaked=${leaked.join(',')}`);

    const mRev = html.match(/\/app\.js\?v=([a-zA-Z0-9._-]+)/);
    assetRev = mRev ? mRev[1] : '';
    record(checks, 'root_asset_rev', assetRev.length > 0, assetRev ? `v=${assetRev}` : 'missing /app.js?v= token');
  } catch (err) {
    record(checks, 'root_http_200', false, err.message || String(err));
  }

  const vq = assetRev ? `?v=${encodeURIComponent(assetRev)}` : '';

  // 2. app.js cold-boot size ratchet
  try {
    const res = await fetchWithTimeout(fetchImpl, `${baseUrl}/app.js${vq}`, timeoutMs);
    const buf = new Uint8Array(await res.arrayBuffer());
    record(
      checks,
      'app_js_cap',
      res.status === 200 && buf.byteLength > 10_000 && buf.byteLength <= APP_JS_CAP_BYTES,
      `status=${res.status}, bytes=${buf.byteLength} <= ${APP_JS_CAP_BYTES}`
    );
  } catch (err) {
    record(checks, 'app_js_cap', false, err.message || String(err));
  }

  // 3. Lazy PP-0260 JS/CSS/worker assets reachable
  for (const [label, relPath, mustContain] of [
    ['asset_neural_gate_ui', `/neural_gate_ui.js${vq}`, 'mountNeuralGateWorkbench'],
    ['asset_neural_gate_css', `/neural_gate.css${vq}`, '@layer views'],
    ['asset_kernel_worker', `/kernel_worker.js${vq}`, 'kernel.wasm'],
  ]) {
    try {
      const res = await fetchWithTimeout(fetchImpl, `${baseUrl}${relPath}`, timeoutMs);
      const txt = await res.text();
      record(
        checks,
        label,
        res.status === 200 && txt.includes(mustContain),
        `status=${res.status}, bytes=${txt.length}, has_${mustContain}=${txt.includes(mustContain)}`
      );
    } catch (err) {
      record(checks, label, false, err.message || String(err));
    }
  }

  // 4. Download & instantiate live stage0_lrat.wasm and soc.wasm, verify 3-way 0-LSB lockstep & PCA1 tamper rejection
  let lratInst = null;
  let socInst = null;
  try {
    const res = await fetchWithTimeout(fetchImpl, `${baseUrl}/stage0_lrat.wasm${vq}`, timeoutMs);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const sizeOk = res.status === 200 && bytes.byteLength > 1024 && bytes.byteLength < LRAT_WASM_CAP_BYTES;
    const { instance } = await WebAssembly.instantiate(bytes);
    lratInst = instance;
    const missing = LRAT_REQUIRED_EXPORTS.filter((s) => typeof instance.exports[s] !== 'function');
    record(
      checks,
      'wasm_stage0_lrat',
      sizeOk && missing.length === 0,
      `status=${res.status}, bytes=${bytes.byteLength} < ${LRAT_WASM_CAP_BYTES}, missing=[${missing.join(',')}]`
    );
  } catch (err) {
    record(checks, 'wasm_stage0_lrat', false, err.message || String(err));
  }

  try {
    const res = await fetchWithTimeout(fetchImpl, `${baseUrl}/soc.wasm${vq}`, timeoutMs);
    const bytes = new Uint8Array(await res.arrayBuffer());
    const sizeOk = res.status === 200 && bytes.byteLength > 1024 && bytes.byteLength < SOC_WASM_CAP_BYTES;
    const { instance } = await WebAssembly.instantiate(bytes);
    socInst = instance;
    const missing = SOC_REQUIRED_EXPORTS.filter((s) => typeof instance.exports[s] !== 'function');
    record(
      checks,
      'wasm_soc_soc015',
      sizeOk && missing.length === 0,
      `status=${res.status}, bytes=${bytes.byteLength} < ${SOC_WASM_CAP_BYTES}, src=${res.headers.get('x-corpus-source') || 'n/a'}, missing=[${missing.join(',')}]`
    );
  } catch (err) {
    record(checks, 'wasm_soc_soc015', false, err.message || String(err));
  }

  if (lratInst && socInst) {
    try {
      const le = lratInst.exports;
      const se = socInst.exports;
      le.q411_vs_fp_splitk_probe(8, 42);
      const ptr = le.lrat_buf_ptr();
      const dv = new DataView(le.memory.buffer, ptr, 512);
      const q411Ulp = dv.getUint32(8, true);
      const rv64A = le.q411_rv64_dot_exec(64, 320, 64);
      const rv64AccA = dv.getBigInt64(48, true);
      const rv64B = le.q411_rv64_dot_exec(192, 320, 64);
      const rv64AccB = dv.getBigInt64(48, true);

      se.soc_q411_mac_reset();
      for (let i = 0; i < 64; i++) {
        se.soc_q411_mac_step(dv.getInt16(64 + i * 2, true), dv.getInt16(320 + i * 2, true));
      }
      const socA = se.soc_q411_mac_finalize();
      const socAccA = se.soc_q411_mac_acc();
      const socCyc = se.soc_q411_mac_cycles();
      const socEarlyExit = se.soc_q411_mac_early_exit();

      se.soc_q411_mac_reset();
      for (let i = 0; i < 64; i++) {
        se.soc_q411_mac_step(dv.getInt16(192 + i * 2, true), dv.getInt16(320 + i * 2, true));
      }
      const socB = se.soc_q411_mac_finalize();
      const socAccB = se.soc_q411_mac_acc();

      const okLockstep =
        q411Ulp === 0 &&
        rv64A === socA &&
        rv64B === socB &&
        rv64AccA === socAccA &&
        rv64AccB === socAccB &&
        socCyc === 256 &&
        socEarlyExit === 0;
      record(
        checks,
        'live_3way_0lsb_lockstep',
        okLockstep,
        `rv64=(${rv64A},${rv64B}) soc=(${socA},${socB}) q411_ulp=${q411Ulp} cycles=${socCyc} early_exit=${socEarlyExit}`
      );

      // Quick fail-closed PCA1 tamper probe on downloaded stage0_lrat.wasm
      const mem = new Uint8Array(le.memory.buffer, ptr, le.lrat_buf_cap());
      const dummyOff = 8192;
      mem.fill(0, dummyOff, dummyOff + 256);
      mem.set([0x50, 0x43, 0x42, 0x4d], dummyOff); // "PCBM"
      const dvP = new DataView(le.memory.buffer, ptr + dummyOff, 256);
      dvP.setUint32(16, 12, true); // text_sz
      dvP.setUint32(20, 66, true); // proof_sz -> pcbm_len = 150
      const signRc = le.pca1_mac61_sign_demo(dummyOff, 150, dummyOff + 150);
      mem[dummyOff + 72] ^= 0x01; // flip 1 bit in .text
      const tamperRc = le.pca1_mac61_verify(dummyOff, 182);
      record(
        checks,
        'live_pca1_tamper_gate',
        signRc === 0 && tamperRc === 35,
        `sign_rc=${signRc}, tamper_rc=${tamperRc} (expected 35=MAC_MISMATCH)`
      );
    } catch (err) {
      record(checks, 'live_3way_0lsb_lockstep', false, err.message || String(err));
    }
  } else {
    record(checks, 'live_3way_0lsb_lockstep', false, 'skipped: Wasm instantiation failed');
  }

  // 5. Worker-vs-R2 JSON manifests & cross-manifest parity
  const fetchJson = async (relPath) => {
    const res = await fetchWithTimeout(fetchImpl, `${baseUrl}${relPath}`, timeoutMs, { Accept: 'application/json' });
    const bytes = new Uint8Array(await res.arrayBuffer());
    let json = null;
    try {
      json = JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {}
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    return { status: res.status, source: res.headers.get('x-corpus-source') || '', json, sha256 };
  };
  const served = {};

  try {
    const m = (served.meta = await fetchJson('/meta.json'));
    const metaDoc = m.json;
    const mods = Number(metaDoc?.stats?.project_modules ?? metaDoc?.stats?.total_modules ?? metaDoc?.stats?.modules ?? 0);
    const forbidden = metaDoc?.trust_surface?.physproof?.forbidden_total;
    const ok = m.status === 200 && mods > 0 && forbidden === 0;
    record(checks, 'manifest_meta', ok, `status=${m.status}, src=${m.source}, project_modules=${mods}, forbidden=${forbidden ?? 'missing'}`);
  } catch (err) {
    record(checks, 'manifest_meta', false, err.message || String(err));
  }

  try {
    const em = (served.epistemic = await fetchJson('/epistemic-manifest.json'));
    const isInToto = typeof em.json?._type === 'string' && em.json._type.includes('in-toto.io/Statement');
    const schema = em.json?.predicate?.epistemic?.schema;
    const subjects = Array.isArray(em.json?.subject) ? em.json.subject.length : 0;
    const ok = em.status === 200 && isInToto && schema === 'physproof-epistemic-manifest/v1' && subjects > 0;
    record(
      checks,
      'manifest_epistemic',
      ok,
      `status=${em.status}, src=${em.source}, type=${em.json?._type || 'missing'}, schema=${schema || 'missing'}, subjects=${subjects}`
    );
  } catch (err) {
    record(checks, 'manifest_epistemic', false, err.message || String(err));
  }

  try {
    const pf = (served.proofs = await fetchJson('/proofs.json'));
    const proofsDoc = pf.json;
    const list = Array.isArray(proofsDoc?.proofs) ? proofsDoc.proofs : [];
    const missingKeys = [];
    const nonZeroAx = [];
    for (const key of PP0260_PROOF_KEYS) {
      const entry = list.find((p) => p.key === key);
      if (!entry) missingKeys.push(key);
      else if (entry.zero_axioms !== true) nonZeroAx.push(key);
    }
    record(
      checks,
      'manifest_proofs_pp0260',
      pf.status === 200 && missingKeys.length === 0 && nonZeroAx.length === 0,
      `status=${pf.status}, total=${list.length}, missing=[${missingKeys.join(',')}], non_zero_ax=[${nonZeroAx.join(',')}]`
    );

    // Fetch all 4 PP-0260 proof closures from R2 and verify HTTP 200 + gzip magic bytes (1f 8b)
    const blobIssues = [];
    for (const key of PP0260_PROOF_KEYS) {
      const entry = list.find((p) => p.key === key);
      const blobPath = entry?.url || `/proof-${key}.ndjson.gz`;
      const bRes = await fetchWithTimeout(fetchImpl, `${baseUrl}${blobPath.startsWith('/') ? blobPath : `/${blobPath}`}`, timeoutMs);
      const bBuf = new Uint8Array(await bRes.arrayBuffer());
      if (bRes.status !== 200 || bBuf.byteLength < 32 || bBuf[0] !== 0x1f || bBuf[1] !== 0x8b) {
        blobIssues.push(`${key}(status=${bRes.status},bytes=${bBuf.byteLength})`);
      }
    }
    record(
      checks,
      'r2_pp0260_proof_closures',
      blobIssues.length === 0,
      blobIssues.length === 0 ? `${PP0260_PROOF_KEYS.length} gzip closures HTTP 200 + magic 1f8b` : `failed=${blobIssues.join(',')}`
    );
  } catch (err) {
    record(checks, 'manifest_proofs_pp0260', false, err.message || String(err));
  }

  try {
    const ms = await fetchJson('/metal-status.json');
    const sloc = Number(ms.json?.metrics?.stage0_tcb_verifier_sloc ?? ms.json?.stage0_tcb_verifier_sloc ?? 0);
    const extDeps = ms.json?.external_deps;
    const ok = ms.status === 200 && ms.json?.schema === 'vm-status-v1' && sloc > 0 && sloc < 2500 && extDeps === 0;
    record(
      checks,
      'manifest_metal_status',
      ok,
      `status=${ms.status}, src=${ms.source}, stage0_sloc=${sloc}/<2500, external_deps=${extDeps}`
    );
  } catch (err) {
    record(checks, 'manifest_metal_status', false, err.message || String(err));
  }

  try {
    const soc = await fetchJson('/soc.json');
    const soc015 = (soc.json?.silicon_scope_ledger || []).find((x) => x.id === 'SOC-015');
    const mutants = soc.json?.mutant_kill_feed?.mutants || [];
    const killedIds = ['Mutant12_Q411TruncateToI16', 'Mutant13_Q411SkipSaturation', 'Mutant14_Q411EarlyExitZeroWeight', 'Mutant15_Q411SplitKNonAssocRound'];
    const allKilled = killedIds.every((id) => mutants.some((m) => m.id === id && m.killed_by_lean === true));
    record(
      checks,
      'manifest_soc_soc015',
      soc.status === 200 && Boolean(soc015) && allKilled,
      `status=${soc.status}, src=${soc.source}, soc015=${Boolean(soc015)}, mutants_12_15_killed=${allKilled}`
    );
  } catch (err) {
    record(checks, 'manifest_soc_soc015', false, err.message || String(err));
  }

  try {
    const ch = (served.chronicle = await fetchJson('/chronicle.json'));
    const mCount = Array.isArray(ch.json?.milestones) ? ch.json.milestones.length : 0;
    record(checks, 'manifest_chronicle', ch.status === 200 && mCount > 0, `status=${ch.status}, milestones=${mCount}`);
  } catch (err) {
    record(checks, 'manifest_chronicle', false, err.message || String(err));
  }

  // epistemic-manifest.json names the commit and the files it was made from
  {
    const { meta, epistemic, proofs, chronicle } = served;
    const predicate = epistemic?.json?.predicate;
    const commit = predicate?.buildDefinition?.externalParameters?.physproof_sha;
    const subjects = Array.isArray(epistemic?.json?.subject) ? epistemic.json.subject : [];
    const metaSha = subjects.find((x) => String(x?.name).endsWith('meta.json'))?.digest?.sha256;
    const proofsSha = predicate?.epistemic?.closures?.proofs_json_sha256;
    const differs = [];
    if (!commit || meta?.json?.head_sha !== commit) differs.push(`commit of meta.json (${meta?.json?.head_sha || 'missing'})`);
    if (!commit || chronicle?.json?.head?.physproof_sha !== commit) {
      differs.push(`commit of chronicle.json (${chronicle?.json?.head?.physproof_sha || 'missing'})`);
    }
    if (!metaSha || meta?.sha256 !== metaSha) differs.push('hash of meta.json');
    if (!proofsSha || proofs?.sha256 !== proofsSha) differs.push('hash of proofs.json');
    if (!['r2', 'assets'].includes(meta?.source) || meta.source !== epistemic?.source) {
      differs.push(`source (meta.json from ${meta?.source || 'n/a'}, epistemic-manifest.json from ${epistemic?.source || 'n/a'})`);
    }
    record(
      checks,
      'manifest_parity',
      differs.length === 0,
      differs.length === 0
        ? `commit=${commit}, src=${meta.source}, hashes of meta.json and proofs.json match`
        : `epistemic-manifest.json (commit ${commit || 'missing'}) does not match: ${differs.join(', ')}. Right after a sync, copies up to 2 minutes old can be the cause`
    );
  }

  try {
    const sk = await fetchJson('/splitk-empirical.json');
    const runs = Array.isArray(sk.json?.runs) ? sk.json.runs : [];
    const allQ411Zero =
      runs.length >= 2 &&
      runs.every((r) => {
        const q = r?.duffing_width8_mlp?.q411_int64 || {};
        return ['1', '2', '4', '8'].every((k) => q[k]?.max_ulp === 0 && q[k]?.sign_flips === 0);
      });
    const ok =
      sk.status === 200 &&
      sk.json?.schema === 'physproof-splitk-empirical-v1' &&
      sk.json?.kernel_authority === 0 &&
      allQ411Zero;
    record(
      checks,
      'manifest_splitk_empirical',
      ok,
      `status=${sk.status}, runs=${runs.length} [${runs.map((r) => r.hardware_class).join(',')}], kernel_authority=${sk.json?.kernel_authority}`
    );
  } catch (err) {
    record(checks, 'manifest_splitk_empirical', false, err.message || String(err));
  }

  const failed = checks.filter((c) => !c.ok);
  return {
    ok: failed.length === 0,
    baseUrl,
    assetRev,
    elapsedMs: Date.now() - tStart,
    passedCount: checks.length - failed.length,
    totalCount: checks.length,
    checks,
  };
}

function parseCliArgs(argv) {
  let baseUrl = DEFAULT_BASE_URL;
  let timeoutMs = DEFAULT_TIMEOUT_MS;
  let asJson = false;
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--url' && argv[i + 1]) {
      baseUrl = argv[++i];
    } else if (a === '--timeout-ms' && argv[i + 1]) {
      timeoutMs = Number(argv[++i]) || DEFAULT_TIMEOUT_MS;
    } else if (a === '--json') {
      asJson = true;
    }
  }
  return { baseUrl, timeoutMs, asJson };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const { baseUrl, timeoutMs, asJson } = parseCliArgs(process.argv.slice(2));
  const report = await runDeployVerify({ baseUrl, timeoutMs });
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`[deploy:verify] target=${report.baseUrl} asset_rev=${report.assetRev || 'n/a'} (${report.elapsedMs} ms)`);
    for (const c of report.checks) {
      console.log(`  [${c.ok ? 'PASS' : 'FAIL'}] ${c.name}: ${c.detail}`);
    }
    console.log(`[deploy:verify] ${report.ok ? 'PASS' : 'FAIL'} (${report.passedCount}/${report.totalCount} checks)`);
  }
  process.exit(report.ok ? 0 : 1);
}
