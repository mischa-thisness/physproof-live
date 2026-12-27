// PhysProof Live — Lazy Noetheron Wasm32 & Prover-Independent Co-Anchor UI
// Loaded strictly inside `#verify` (`kernel_ui.js`) and `#soc` (`soc_metal_panel.js`):
//   +0 B cold boot, strict CSP (pure DOM API, zero HTML-string or inline-style writes, 0 Hz CSS).

const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch (_) {
    return '';
  }
})();

const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const { fig } = await import(assetUrl('./figures.js'));

// The live certificate, which every corpus sync replaces. The copy under /data/ is as old as the release.
const CERTIFICATE_URL = '/epistemic-manifest.json';

let cssLoaded = false;
export function ensureNoetheronCssLoaded() {
  if (cssLoaded || typeof document === 'undefined') return;
  cssLoaded = true;
  if (document.querySelector('#metal-soc-css-link, link[data-metal-soc-css="1"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = assetUrl('/metal_soc.css');
  link.dataset.metalSocCss = '1';
  document.head.appendChild(link);
}

let wasmInstPromise = null;
let fixturesPromise = null;
let manifestPromise = null;

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function decodeBase64(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToHex(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i++) s += u8[i].toString(16).padStart(2, '0');
  return s;
}

export function fetchEpistemicManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(CERTIFICATE_URL, { credentials: 'same-origin', cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((doc) => {
        if (!doc) manifestPromise = null;
        return doc;
      });
  }
  return manifestPromise;
}

function loadNoetheronWasm() {
  if (!wasmInstPromise) {
    wasmInstPromise = fetch(assetUrl('/noetheron.wasm'), { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} fetching /noetheron.wasm`);
        return r.arrayBuffer();
      })
      .then(async (buf) => ({ exports: (await WebAssembly.instantiate(buf, {})).instance.exports, bytes: buf.byteLength }))
      .catch((err) => {
        wasmInstPromise = null; // the next check asks again
        throw err;
      });
  }
  return wasmInstPromise;
}

function loadNoetheronFixtures() {
  if (!fixturesPromise) {
    fixturesPromise = fetch(assetUrl('/data/noetheron-fixtures.json'), { credentials: 'same-origin' })
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} fetching /data/noetheron-fixtures.json`);
        return r.json();
      })
      .catch((err) => {
        fixturesPromise = null;
        throw err;
      });
  }
  return fixturesPromise;
}

export const NOETHERON_PRESETS = [
  { id: 'all', label: 'VERIFY ALL 4 (PARITY CHECK)', cls: 'btn btn-xs btn-verify' },
  { id: 'bdag_valid', label: 'BDAG CIC_0', cls: 'btn btn-xs btn-verify' },
  { id: 'bdag_spoof94', label: 'MUTANT #94 SPOOF', cls: 'btn btn-xs' },
  { id: 'edag_class_a', label: 'EDAG CLASS A (Rb-Cs)', cls: 'btn btn-xs btn-verify' },
  { id: 'edag_mutant', label: 'MUTANT CAL-OVERLAP', cls: 'btn btn-xs' },
];

export async function runNoetheronCheck(presetId = 'all') {
  const t0 = performance.now();
  const [inst, fixDoc] = await Promise.all([loadNoetheronWasm(), loadNoetheronFixtures()]);
  const ex = inst.exports;
  const mem = new Uint8Array(ex.memory.buffer);
  const inPtr = ex.noetheron_input_ptr();
  const digPtr = ex.noetheron_digest_ptr();

  const keys =
    presetId === 'all'
      ? ['bdag_valid', 'bdag_spoof94', 'edag_class_a', 'edag_mutant']
      : [presetId];

  const rows = [];
  for (const k of keys) {
    const spec = fixDoc?.fixtures?.[k];
    if (!spec) throw new Error(`Unknown fixture key: ${k}`);
    const bytes = decodeBase64(spec.base64);
    mem.set(bytes, inPtr);
    const s0 = performance.now();
    const rc =
      spec.kind === 'bdag'
        ? ex.noetheron_verify_bdag(bytes.length, 0)
        : ex.noetheron_verify_edag(bytes.length);
    const dtMs = performance.now() - s0;
    const digest = bytesToHex(mem.slice(digPtr, digPtr + 8));
    const flags = spec.kind === 'edag' ? ex.noetheron_last_flags() : 0;
    const expected = spec.kind === 'bdag' ? fixDoc.expected_hsig_prefix16 : fixDoc.expected_edag_prefix16;
    const passed = spec.expect_ok ? rc === 0 && parity(digest, expected) !== 'DRIFT' : rc !== 0;
    rows.push({
      key: k,
      filename: spec.filename,
      kind: spec.kind,
      bytes: bytes.length,
      expectOk: Boolean(spec.expect_ok),
      rc,
      passed,
      digest,
      flags,
      dtMs,
      description: spec.description,
    });
  }

  const totalMs = performance.now() - t0;
  const allPassed = rows.every((r) => r.passed);
  return {
    allPassed,
    totalMs,
    rows,
    wasmBytes: inst.bytes,
    expectedHSig: fixDoc.expected_hsig_prefix16,
    expectedEdag: fixDoc.expected_edag_prefix16,
  };
}

/** Whether this digest is the one that QEMU got, as the fixture file has it. */
const parity = (digest, expected) => (!expected ? 'NOT CHECKED, no digest on file' : digest === expected ? 'EXACT' : 'DRIFT');

export function formatNoetheronReport(res) {
  const lines = [
    `[${res.allPassed ? 'NOETHERON.WASM PASS' : 'NOETHERON.WASM FAIL'} · ${res.totalMs.toFixed(2)} ms · ${(res.wasmBytes / 1024).toFixed(1)} KiB · 0 external deps]`,
  ];
  for (const r of res.rows) {
    const verdict = r.expectOk
      ? r.rc === 0
        ? 'ACCEPT (rc=0)'
        : `UNEXPECTED REJECT (rc=${r.rc})`
      : r.rc !== 0
        ? `KILLED FAIL-CLOSED (rc=${r.rc})`
        : 'MUTANT SURVIVED (rc=0)';
    const extra =
      r.kind === 'bdag' && r.rc === 0
        ? ` · H_sig=${r.digest} (RV64GC QEMU parity=${parity(r.digest, res.expectedHSig)})`
        : r.kind === 'edag' && r.rc === 0
          ? ` · CLASS A=0x${r.flags.toString(16).padStart(4, '0')} · digest=${r.digest} (RV64GC parity=${parity(r.digest, res.expectedEdag)})`
          : '';
    lines.push(`  • ${r.filename} (${r.bytes} B): ${verdict}${extra} [${r.dtMs.toFixed(2)} ms]`);
  }
  return lines.join('\n');
}

/** The figures the panel shows, or null if the certificate is missing or lacks any of them. */
export function summarizeManifest(doc) {
  const ep = doc?.predicate?.epistemic || {};
  const noeth = doc?.predicate?.noetheron_epistemology || {};
  const arena = ep.arena_quorum || {};
  const co = noeth.co_anchors || {};
  const jl = noeth.justification_logic?.justification_logic || {};
  // Proof files whose current version this checker has not seen. If it accepted all, there are none.
  const unchecked = (checker) => (checker?.pass === checker?.total ? 0 : checker?.not_checked);

  const figures = {
    subjects: doc?.subject?.length,
    advisories: ep.security_advisories?.length,
    advisoriesClosed: ep.security_advisories?.filter((a) => /^(mitigated|fixed|closed)/.test(a.status)).length,
    nanodaPass: arena.nanoda_lib_hardened?.pass,
    nanodaTotal: arena.nanoda_lib_hardened?.total,
    nanodaUnchecked: unchecked(arena.nanoda_lib_hardened),
    conRonPass: arena.con_ron_verified?.pass,
    conRonTotal: arena.con_ron_verified?.total,
    conRonUnchecked: unchecked(arena.con_ron_verified),
    conLechePass: arena.con_leche_verified?.pass,
    conLecheTotal: arena.con_leche_verified?.total,
    conLecheUnchecked: unchecked(arena.con_leche_verified),
    bvDecideRetired: noeth.bv_decide_retired?.retired_count,
    bvDecideLeft: noeth.bv_decide_retired?.remaining_bv_decide_hits,
    mutantsKilled: noeth.mutants_killed?.total_killed,
    mutantsTotal: noeth.mutants_killed?.total_mutants,
    qemuMs: noeth.rv64gc_qemu_boot?.boot_ms,
    mm0Count: co.mm0_c?.claims_verified,
    mm0Total: co.mm0_c?.total_count,
    mm0ControlRejected: Number(co.mm0_c?.negative_control_rejected),
    mm0Ms: co.mm0_c?.verify_ms,
    cakeCount: co.cake_lpr?.verified_count,
    cakeTotal: co.cake_lpr?.total_count,
    cakeMs: co.cake_lpr?.verify_ms,
    ethosCount: co.ethos_eunoia_cpc?.verified_count,
    ethosTotal: co.ethos_eunoia_cpc?.total_count,
    carcaraCount: co.carcara_alethe?.verified_count,
    carcaraTotal: co.carcara_alethe?.total_count,
    carcaraStrict: co.carcara_alethe?.strict_zero_hole_valid,
    claimsCount: jl.claims?.length,
    defeatersCount: jl.defeaters?.length,
    quarantinedCount: jl.defeaters?.filter((d) => d.quarantined_branch === true).length,
  };
  return Object.values(figures).every(Number.isFinite) ? figures : null;
}

/**
 * Build a strict-CSP Prover-Independent Quorum + 4 Non-Lean Co-Anchor + Noetheron Wasm panel.
 * @param {object} opts
 * @param {object|null} opts.manifestDoc
 * @param {boolean} [opts.collapsible=false] - true inside `#verify` drawer, false inside `#soc` workbench
 * @param {boolean} [opts.autoRun=false] - run all 4 Noetheron Wasm checks immediately on mount
 * @param {function|null} [opts.onOpenSource=null]
 */
export function buildNoetheronCoAnchorPanel({
  manifestDoc = null,
  collapsible = false,
  autoRun = false,
  onOpenSource = null,
} = {}) {
  ensureNoetheronCssLoaded();
  const s = summarizeManifest(manifestDoc);
  // Always each checker with its own numbers: one can have checked or accepted fewer proofs than the others.
  const result = (pass, total, unchecked) => `(${pass}/${total}${unchecked ? `, ${unchecked} not checked yet` : ''})`;
  const arena =
    s &&
    `nanoda_lib 0.4.33 ${result(s.nanodaPass, s.nanodaTotal, s.nanodaUnchecked)}` +
      ` + con-ron ${result(s.conRonPass, s.conRonTotal, s.conRonUnchecked)}` +
      ` + con-leche ${result(s.conLechePass, s.conLecheTotal, s.conLecheUnchecked)}`;

  const root = collapsible ? el('details', 'noeth-coanchor-box is-drawer') : el('section', 'soc-metal-lab noeth-coanchor-box');

  if (collapsible) {
    const sum = el('summary', 'noeth-summary');
    const titleSpan = el(
      'span',
      'noeth-summary-title',
      s
        ? `PROVER-INDEPENDENT QUORUM & 4 CO-ANCHORS · ${arena} · mm0-c + CakeML + Ethos + Carcara`
        : 'PROVER-INDEPENDENT QUORUM & 4 CO-ANCHORS · CERTIFICATE COULD NOT BE READ'
    );
    const pill = el('span', 'badge c-pure', 'NOETHERON.WASM');
    sum.append(titleSpan, pill);
    root.append(sum);
  } else {
    const hdr = el('div', 'soc-metal-card-top');
    hdr.append(
      el('span', 'soc-metal-card-name', 'IN-BROWSER NOETHERON.WASM (PLANE-1 CORE-BDAG + EXT-EDAG · PATH C-ZERO)'),
      el('span', 'badge c-pure', `${fig(manifestDoc?.predicate?.noetheron_epistemology?.noetheron_tcb_loc?.combined_loc)} TCB LOC`)
    );
    root.append(hdr);
  }

  const body = el('div', 'noeth-body');
  root.append(body);

  if (!s) {
    const message = 'The in-toto certificate could not be read, so none of its figures are shown. Reload the page to try again.';
    root.classList.add('is-cex');
    body.append(el('div', 'soc-metal-out is-cex', message));
    appendWasmChecks(body, autoRun, onOpenSource);
    return root;
  }

  // 4-Anchor Prover-Independent Quorum visual tile strip (lazy viz_kit)
  const quorumHost = el('div', 'noeth-quorum-viz');
  body.append(quorumHost);
  import(assetUrl('./viz_kit.js'))
    .then((vk) => {
      if (!vk) return;
      const hdrNode = root.querySelector('.noeth-summary-title, .soc-metal-card-name');
      if (hdrNode) vk.decorateHeader(hdrNode, 'quorum');
      quorumHost.replaceChildren(
        vk.buildMatrixTiles({
          title: '4 NON-LEAN PROVER-INDEPENDENT CO-ANCHORS (QUORUM)',
          icon: 'quorum',
          tiles: [
            { code: 'mm0-c', icon: 'audit', label: `${s.mm0Count}/${s.mm0Total} · ${s.mm0Ms}ms`, tone: 'pure', title: 'CC0 819-LOC C verifier.c (mm0-c -DBARE)' },
            { code: 'cake_lpr', icon: 'audit', label: `1 test formula · ${s.cakeMs}ms`, tone: 'sorry', title: `HOL4/CakeML verified LRAT checker. All ${s.cakeTotal} runs checked the same fixed four-clause formula, so they say nothing about the ${s.cakeTotal} certificates.` },
            { code: 'Ethos', icon: 'verify', label: `${s.ethosCount}/${s.ethosTotal} strict`, tone: 'live', title: 'Ethos 0.3.0 Eunoia CPC checker' },
            { code: 'Carcara', icon: 'verify', label: `${s.carcaraCount}/${s.carcaraTotal} (${s.carcaraStrict} 0-hole)`, tone: 'neon', title: 'Carcara 1.2.0 Alethe SMT checker' },
          ],
        })
      );
    })
    .catch(() => {});

  // Row 1: Triple-Checker Arena + 4 Non-Lean Co-Anchors + Epistemic Ratchets
  const grid = el('div', 'noeth-grid');
  const cards = [
    {
      label: 'TRIPLE-CHECKER ARENA',
      val: '3 CHECKERS',
      meta: `${arena} · ${s.advisoriesClosed}/${s.advisories} advisories closed · in-toto v1.2 (${s.subjects} SHA-256 subjects)`,
      cls: 'is-e1',
    },
    {
      label: 'CC0 mm0-c -DBARE + CakeML',
      val: `${s.mm0Count}/${s.mm0Total} VERIFIED + 1 TEST FORMULA`,
      meta: `819-LOC C mm0-c (0 Sorry, ${s.mm0Ms} ms) · tampered control ${s.mm0ControlRejected === 1 ? 'rejected' : 'NOT REJECTED'} · HOL4/CakeML cake_lpr (${s.cakeMs} ms) checked the same fixed formula ${s.cakeCount} times, not the certificates`,
      cls: 'is-e1',
    },
    {
      label: 'ETHOS 0.3.0 + CARCARA 1.2.0',
      val: `ETHOS ${s.ethosCount}/${s.ethosTotal} · CARCARA ${s.carcaraCount}/${s.carcaraTotal}`,
      meta: `${s.ethosTotal} QF_BV problems: ${s.bvDecideRetired} retired bv_decide, the rest RFC 8439 ChaCha20-Poly1305 (bv_decide=${s.bvDecideLeft}) · Ethos ${s.ethosCount}/${s.ethosTotal} strict 0-hole · Carcara ${s.carcaraStrict}/${s.carcaraTotal} zero-hole`,
      cls: 'is-e1',
    },
    {
      label: 'AUTOPHYSIS JL & PATH C-ZERO',
      val: `${s.mutantsKilled}/${s.mutantsTotal} MUTANTS`,
      meta: `${s.claimsCount} JL t:F claims · ${s.defeatersCount} AGM defeaters (${s.quarantinedCount} >3σ quarantined) · RV64GC QEMU ${s.qemuMs} ms`,
      cls: 'is-e1',
    },
  ];
  for (const c of cards) {
    const item = el('div', `noeth-stat ${c.cls}`);
    const top = el('div', 'noeth-stat-top');
    top.append(el('span', 'noeth-stat-lbl', c.label), el('span', 'badge c-pure', c.val));
    item.append(top, el('div', 'noeth-stat-meta', c.meta));
    grid.append(item);
  }
  body.append(grid);

  appendWasmChecks(body, autoRun, onOpenSource);
  return root;
}

/** Adds the in-browser self-check, which needs no certificate. */
function appendWasmChecks(body, autoRun, onOpenSource) {
  // Row 2: Interactive Browser Noetheron Wasm controls + output
  const btnRow = el('div', 'soc-metal-btn-row');
  const out = el(
    'pre',
    'soc-metal-out',
    'Click VERIFY ALL 4 to instantiate /noetheron.wasm on your CPU and cross-check Plane-1 BDAG/EDAG + adversarial mutants.'
  );

  async function runPreset(presetId) {
    out.className = 'soc-metal-out';
    out.textContent = 'Running /noetheron.wasm on visitor CPU…';
    try {
      const res = await runNoetheronCheck(presetId);
      out.className = `soc-metal-out ${res.allPassed ? 'is-ok' : 'is-cex'}`;
      out.textContent = formatNoetheronReport(res);
    } catch (err) {
      out.className = 'soc-metal-out is-cex';
      out.textContent = `noetheron.wasm error: ${err?.message || err}`;
    }
  }

  for (const p of NOETHERON_PRESETS) {
    const b = el('button', p.cls, p.label);
    b.type = 'button';
    b.addEventListener('click', () => runPreset(p.id));
    btnRow.append(b);
  }

  const manifestLink = el('a', 'btn btn-xs', 'IN-TOTO V1.2 JSON');
  manifestLink.href = CERTIFICATE_URL;
  manifestLink.target = '_blank';
  manifestLink.rel = 'noopener noreferrer';
  btnRow.append(manifestLink);

  if (onOpenSource) {
    const bPlan = el('button', 'btn btn-xs', 'CNL-20261220-3702');
    bPlan.type = 'button';
    bPlan.addEventListener('click', () =>
      onOpenSource('docs/council/CNL-20261220-3702_noetheron_autophysis_execution_strategy.md', {
        repo: 'physproof',
        title: 'CNL-20261220-3702 Noetheron & Autophysis Council',
      })
    );
    btnRow.append(bPlan);
  }

  body.append(btnRow, out);

  if (autoRun) {
    runPreset('all');
  }
}
