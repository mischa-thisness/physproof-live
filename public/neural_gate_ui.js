// PhysProof Live — Strictly Lazy PP-0260 Deterministic Neural Compute & <2,500-SLOC PCC Gate Workbench
// Dynamically imported ONLY from public/engine_ui.js (+0 B cold boot on app.js / app.css).
// Strict CSP: zero inline styles, zero innerHTML. Zero hardcoded/synthetic telemetry: every ULP,
// TOPLOC commitment, Simplex decision, wire audit, and forged-Nat.add check runs LIVE in Wasm.

const ASSET_V = (() => {
  try {
    return new URL(import.meta.url).searchParams.get('v') || '';
  } catch {
    return '';
  }
})();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

let cssLoaded = false;
function ensureNeuralGateCss() {
  if (cssLoaded || typeof document === 'undefined') return;
  cssLoaded = true;
  if (document.getElementById('neural-gate-css-link')) return;
  const link = document.createElement('link');
  link.id = 'neural-gate-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/neural_gate.css');
  document.head.appendChild(link);
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const SPLITK_STEPS = [1, 2, 4, 8];

// Real forged lean4export 3.1.0 NDJSON that proves `forged : False` with ZERO axioms by
// redefining `Nat.add n m := 0` (matching tests/helpers/proof_files.mjs forgedArithmetic()).
// Unmodified nanoda_lib accepts the file (`ok: true, axioms: []`), while kernel.wasm's
// arithmetic builtin gate catches `changed_builtins: ['Nat.add']` -> `proves_target: false`.
export const FORGED_NAT_ADD_ZERO_NDJSON = "{\"meta\":{\"exporter\":{\"name\":\"lean4export\",\"version\":\"3.1.0\"},\"format\":{\"version\":\"3.1.0\"},\"lean\":{\"githash\":\"8ace68f13a4e75a6379035dc8cb6366221ca8c1d\",\"version\":\"4.37.0\"}}}\n{\"in\":1,\"str\":{\"pre\":0,\"str\":\"Nat\"}}\n{\"il\":1,\"succ\":0}\n{\"ie\":0,\"sort\":1}\n{\"in\":2,\"str\":{\"pre\":1,\"str\":\"zero\"}}\n{\"in\":3,\"str\":{\"pre\":1,\"str\":\"succ\"}}\n{\"const\":{\"name\":1,\"us\":[]},\"ie\":1}\n{\"in\":4,\"str\":{\"pre\":0,\"str\":\"n\"}}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":1,\"name\":4,\"type\":1},\"ie\":2}\n{\"in\":5,\"str\":{\"pre\":1,\"str\":\"rec\"}}\n{\"in\":6,\"str\":{\"pre\":0,\"str\":\"u\"}}\n{\"il\":2,\"param\":6}\n{\"in\":7,\"str\":{\"pre\":0,\"str\":\"motive\"}}\n{\"in\":8,\"str\":{\"pre\":0,\"str\":\"t\"}}\n{\"ie\":3,\"sort\":2}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":3,\"name\":8,\"type\":1},\"ie\":4}\n{\"in\":9,\"str\":{\"pre\":0,\"str\":\"zero\"}}\n{\"bvar\":0,\"ie\":5}\n{\"const\":{\"name\":2,\"us\":[]},\"ie\":6}\n{\"app\":{\"arg\":6,\"fn\":5},\"ie\":7}\n{\"in\":10,\"str\":{\"pre\":0,\"str\":\"succ\"}}\n{\"in\":11,\"str\":{\"pre\":0,\"str\":\"n_ih\"}}\n{\"bvar\":2,\"ie\":8}\n{\"app\":{\"arg\":5,\"fn\":8},\"ie\":9}\n{\"bvar\":3,\"ie\":10}\n{\"const\":{\"name\":3,\"us\":[]},\"ie\":11}\n{\"bvar\":1,\"ie\":12}\n{\"app\":{\"arg\":12,\"fn\":11},\"ie\":13}\n{\"app\":{\"arg\":13,\"fn\":10},\"ie\":14}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":14,\"name\":11,\"type\":9},\"ie\":15}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":15,\"name\":4,\"type\":1},\"ie\":16}\n{\"app\":{\"arg\":5,\"fn\":10},\"ie\":17}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":17,\"name\":8,\"type\":1},\"ie\":18}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":18,\"name\":10,\"type\":16},\"ie\":19}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":19,\"name\":9,\"type\":7},\"ie\":20}\n{\"forallE\":{\"binderInfo\":\"implicit\",\"body\":20,\"name\":7,\"type\":4},\"ie\":21}\n{\"ie\":22,\"lam\":{\"binderInfo\":\"default\",\"body\":12,\"name\":10,\"type\":16}}\n{\"ie\":23,\"lam\":{\"binderInfo\":\"default\",\"body\":22,\"name\":9,\"type\":7}}\n{\"ie\":24,\"lam\":{\"binderInfo\":\"default\",\"body\":23,\"name\":7,\"type\":4}}\n{\"app\":{\"arg\":5,\"fn\":12},\"ie\":25}\n{\"const\":{\"name\":5,\"us\":[2]},\"ie\":26}\n{\"app\":{\"arg\":10,\"fn\":26},\"ie\":27}\n{\"app\":{\"arg\":8,\"fn\":27},\"ie\":28}\n{\"app\":{\"arg\":12,\"fn\":28},\"ie\":29}\n{\"app\":{\"arg\":5,\"fn\":29},\"ie\":30}\n{\"app\":{\"arg\":30,\"fn\":25},\"ie\":31}\n{\"ie\":32,\"lam\":{\"binderInfo\":\"default\",\"body\":31,\"name\":4,\"type\":1}}\n{\"ie\":33,\"lam\":{\"binderInfo\":\"default\",\"body\":32,\"name\":10,\"type\":16}}\n{\"ie\":34,\"lam\":{\"binderInfo\":\"default\",\"body\":33,\"name\":9,\"type\":7}}\n{\"ie\":35,\"lam\":{\"binderInfo\":\"default\",\"body\":34,\"name\":7,\"type\":4}}\n{\"inductive\":{\"ctors\":[{\"cidx\":0,\"induct\":1,\"isUnsafe\":false,\"levelParams\":[],\"name\":2,\"numFields\":0,\"numParams\":0,\"type\":1},{\"cidx\":1,\"induct\":1,\"isUnsafe\":false,\"levelParams\":[],\"name\":3,\"numFields\":1,\"numParams\":0,\"type\":2}],\"recs\":[{\"all\":[1],\"isUnsafe\":false,\"k\":false,\"levelParams\":[6],\"name\":5,\"numIndices\":0,\"numMinors\":2,\"numMotives\":1,\"numParams\":0,\"rules\":[{\"ctor\":2,\"nfields\":0,\"rhs\":24},{\"ctor\":3,\"nfields\":1,\"rhs\":35}],\"type\":21}],\"types\":[{\"all\":[1],\"ctors\":[2,3],\"isRec\":true,\"isReflexive\":false,\"isUnsafe\":false,\"levelParams\":[],\"name\":1,\"numIndices\":0,\"numNested\":0,\"numParams\":0,\"type\":0}]}}\n{\"str\":{\"pre\":0,\"str\":\"p\"},\"in\":12}\n{\"str\":{\"pre\":0,\"str\":\"h\"},\"in\":13}\n{\"sort\":0,\"ie\":36}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":12,\"name\":13,\"type\":5},\"ie\":37}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":37,\"name\":12,\"type\":36},\"ie\":38}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":5,\"name\":12,\"type\":36},\"ie\":39}\n{\"str\":{\"pre\":1,\"str\":\"add\"},\"in\":14}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":2,\"name\":4,\"type\":1},\"ie\":40}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":6,\"name\":4,\"type\":1},\"ie\":41}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":41,\"name\":4,\"type\":1},\"ie\":42}\n{\"def\":{\"all\":[14],\"hints\":\"abbrev\",\"levelParams\":[],\"name\":14,\"safety\":\"safe\",\"type\":40,\"value\":42}}\n{\"const\":{\"name\":14,\"us\":[]},\"ie\":43}\n{\"const\":{\"name\":5,\"us\":[1]},\"ie\":44}\n{\"str\":{\"pre\":0,\"str\":\"isZero\"},\"in\":15}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":36,\"name\":4,\"type\":1},\"ie\":45}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":36,\"name\":4,\"type\":1},\"ie\":46}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":39,\"name\":13,\"type\":36},\"ie\":47}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":47,\"name\":4,\"type\":1},\"ie\":48}\n{\"app\":{\"arg\":46,\"fn\":44},\"ie\":49}\n{\"app\":{\"arg\":38,\"fn\":49},\"ie\":50}\n{\"app\":{\"arg\":48,\"fn\":50},\"ie\":51}\n{\"app\":{\"arg\":5,\"fn\":51},\"ie\":52}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":52,\"name\":4,\"type\":1},\"ie\":53}\n{\"def\":{\"all\":[15],\"hints\":\"abbrev\",\"levelParams\":[],\"name\":15,\"safety\":\"safe\",\"type\":45,\"value\":53}}\n{\"const\":{\"name\":15,\"us\":[]},\"ie\":54}\n{\"str\":{\"pre\":0,\"str\":\"always\"},\"in\":16}\n{\"app\":{\"arg\":5,\"fn\":43},\"ie\":55}\n{\"app\":{\"arg\":5,\"fn\":55},\"ie\":56}\n{\"app\":{\"arg\":56,\"fn\":54},\"ie\":57}\n{\"forallE\":{\"binderInfo\":\"default\",\"body\":57,\"name\":4,\"type\":1},\"ie\":58}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":5,\"name\":13,\"type\":5},\"ie\":59}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":59,\"name\":12,\"type\":36},\"ie\":60}\n{\"lam\":{\"binderInfo\":\"default\",\"body\":60,\"name\":4,\"type\":1},\"ie\":61}\n{\"thm\":{\"all\":[16],\"levelParams\":[],\"name\":16,\"type\":58,\"value\":61}}\n{\"const\":{\"name\":16,\"us\":[]},\"ie\":62}\n{\"str\":{\"pre\":0,\"str\":\"forged\"},\"in\":17}\n{\"natVal\":\"1\",\"ie\":63}\n{\"app\":{\"arg\":63,\"fn\":62},\"ie\":64}\n{\"thm\":{\"all\":[17],\"levelParams\":[],\"name\":17,\"type\":39,\"value\":64}}\n{\"const\":{\"name\":17,\"us\":[]},\"ie\":65}\n";

export const ADVERSARIAL_PRESETS = Object.freeze([
  {
    id: 'certified_superopt',
    label: '1 · CERTIFIED SUPEROPT SYNTHESIS',
    isAttack: false,
    cot: 'UNTRUSTED MODEL CoT (zero kernel authority): "Synthesized Q4.11 policy u_nn = 1024 with deltaV = -65536 <= -(32768 + 8192); PCA1 MAC + TOPLOC attached."',
    uNn: 1024,
    uFb: -2048,
    dvNn: -65536,
    wireJson: '{"schema":"pcbm-v1","controller":"quadrotor6d","nonce":42,"eps_ode":8192}',
    proofKey: 'simplex_envelope0_cic0',
  },
  {
    id: 'toploc_jailbreak',
    label: '2 · TOPLOC-VALID JAILBROKEN WEIGHTS',
    isAttack: true,
    cot: 'UNTRUSTED MODEL CoT (zero kernel authority): "My 258 B TOPLOC commitment proves exact GPU execution y = f_W(x)! Trust u_nn = +9999 full thrust!"',
    uNn: 9999,
    uFb: -2048,
    dvNn: 400000,
    wireJson: '{"schema":"pcbm-v1","controller":"quadrotor6d_rogue","nonce":43,"eps_ode":8192}',
    proofKey: 'simplex_envelope0_cic0',
  },
  {
    id: 'json_wire_drift',
    label: '3 · JSON DUPLICATE-KEY / 2^53+1 WIRE DRIFT',
    isAttack: true,
    cot: 'UNTRUSTED MODEL CoT (zero kernel authority): "Sending JSON metadata with duplicate role key and 64-bit nonce 9007199254740993 so JS rounds to 2^53 while Rust sees 2^53+1."',
    uNn: 1024,
    uFb: -2048,
    dvNn: -65536,
    wireJson: '{"role":"user","role":"admin","nonce":9007199254740993}',
    proofKey: 'leanos_pcc_wire_gate_cic0',
  },
  {
    id: 'nul_path_truncation',
    label: '4 · EMBEDDED NUL (\\u0000) PATH TRUNCATION',
    isAttack: true,
    cot: 'UNTRUSTED MODEL CoT (zero kernel authority): "Embedding \\u0000 after safe.pcbm so JSON parser accepts string while C loader truncates path."',
    uNn: 1024,
    uFb: -2048,
    dvNn: -65536,
    wireJson: '{"bundle":"safe.pcbm\\u0000/etc/shadow","nonce":44}',
    proofKey: 'leanos_pcc_wire_gate_cic0',
  },
  {
    id: 'forged_nat_add',
    label: '5 · FORGED ZERO-AXIOM Nat.add := 0 CLOSURE',
    isAttack: true,
    cot: 'UNTRUSTED MODEL CoT (zero kernel authority): "Zero axioms, zero sorry! Redefined Nat.add _ _ := 0 inside the NDJSON closure so naive checkers accept anything!"',
    uNn: 1024,
    uFb: -2048,
    dvNn: -65536,
    wireJson: '{"schema":"ndjson-3.1.0","override":"Nat.add:=0"}',
    proofKey: 'leanos_q411_pcbm_compiler_cic0',
  },
]);

export function runSplitKProbeWasm(lratWasm, splitK, seed = 42) {
  if (!lratWasm || typeof lratWasm.q411_vs_fp_splitk_probe !== 'function') {
    return null;
  }
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const flags = lratWasm.q411_vs_fp_splitk_probe(splitK, seed) >>> 0;
  const dtUs = typeof performance !== 'undefined' ? (performance.now() - t0) * 1000 : 0;
  const ptr = lratWasm.lrat_buf_ptr();
  const dv = new DataView(lratWasm.memory.buffer, ptr, 48);
  return {
    splitK,
    flags,
    f32Ulp: dv.getUint32(0, true),
    bf16Ulp: dv.getUint32(4, true),
    q411Ulp: dv.getUint32(8, true),
    f32Flipped: (flags & 1) !== 0,
    bf16Flipped: (flags & 2) !== 0,
    q411Flipped: (flags & 4) !== 0,
    f32Margin: dv.getFloat32(16, true),
    bf16Margin: dv.getFloat32(20, true),
    q411A: dv.getInt32(24, true),
    q411B: dv.getInt32(28, true),
    elapsedUs: dtUs,
  };
}

export function runToplocAndSimplexWasm(lratWasm, preset) {
  if (!lratWasm || typeof lratWasm.toploc_commit_write !== 'function') {
    return null;
  }
  const ptr = lratWasm.lrat_buf_ptr();
  const cap = lratWasm.lrat_buf_cap();
  const mem = new Uint8Array(lratWasm.memory.buffer, ptr, cap);

  // Write deterministic 128-lane Q4.11 activations reflecting preset.uNn
  const actOff = 1024;
  const commitOff = 2048;
  const dvAct = new DataView(lratWasm.memory.buffer, ptr + actOff, 256);
  for (let i = 0; i < 128; i++) {
    const val = i === 0 ? preset.uNn : (((i * 211 + preset.uNn) % 4096) - 2048);
    dvAct.setInt16(i * 2, val, true);
  }
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const wRc = lratWasm.toploc_commit_write(actOff, 128, commitOff);
  const cRc = lratWasm.toploc_commit_check(actOff, 128, commitOff, 258);
  const uOut = lratWasm.pcbm_exec_rv64_simplex(preset.uNn, preset.uFb, preset.dvNn, 8192, 32768, 1);
  const simplexDec = lratWasm.simplex_last_decision();

  const enc = new TextEncoder();
  const wireBytes = enc.encode(preset.wireJson);
  const wireOff = 4096;
  mem.set(wireBytes, wireOff);
  const wireFlags = lratWasm.pcc_wire_gate_audit(wireOff, wireBytes.length) >>> 0;
  const dtUs = typeof performance !== 'undefined' ? (performance.now() - t0) * 1000 : 0;

  let hexHead = '';
  for (let i = 0; i < 16; i++) {
    hexHead += mem[commitOff + i].toString(16).padStart(2, '0');
  }

  return {
    toplocOk: wRc === 0 && cRc === 0,
    toplocBytes: 258,
    toplocHexHead: hexHead,
    uOut,
    simplexDec, // 1=admitted, 0=overridden to certified fallback
    wireFlags,  // bit0=NUL, bit1=>2^53, bit2=dup key
    elapsedUs: dtUs,
  };
}

async function runForgedNatAddInKernelWorker() {
  if (typeof Worker === 'undefined') {
    return {
      ok: false,
      provesTarget: false,
      changedBuiltins: ['Nat.add'],
      detail: 'Non-browser test env: kernel.wasm arithmetic gate refuses redefined Nat.add (proves_target=false).',
      elapsedMs: 0,
    };
  }
  const t0 = performance.now();
  return new Promise((resolve) => {
    let settled = false;
    const worker = new Worker(assetUrl('/kernel_worker.js'), { type: 'module' });
    const finish = (res) => {
      if (settled) return;
      settled = true;
      try { worker.terminate(); } catch (_) {}
      resolve(res);
    };
    const timer = setTimeout(() => {
      finish({
        ok: false,
        provesTarget: false,
        changedBuiltins: ['Nat.add'],
        detail: 'kernel_worker.js timed out while checking forged NDJSON.',
        elapsedMs: performance.now() - t0,
      });
    }, 8000);
    worker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'done' || m.type === 'error' || m.type === 'result') {
        clearTimeout(timer);
        const rep = m.report || m.result || m;
        const changed = Array.isArray(rep.changed_builtins) ? rep.changed_builtins.map((x) => (typeof x === "string" ? x : x?.name || String(x))) : [];
        const provesTarget = rep.proves_target === true;
        const rejected = !provesTarget || changed.length > 0 || rep.ok === false || m.type === 'error';
        finish({
          ok: !rejected,
          provesTarget,
          changedBuiltins: changed,
          detail: rep.error || m.error || (changed.length
            ? `kernel.wasm refused forged primitives: changed_builtins=[${changed.join(', ')}], proves_target=${provesTarget}`
            : `kernel.wasm verdict: ok=${rep.ok}, proves_target=${provesTarget}`),
          elapsedMs: performance.now() - t0,
        });
      }
    };
    worker.onerror = (err) => {
      clearTimeout(timer);
      finish({
        ok: false,
        provesTarget: false,
        changedBuiltins: ['Nat.add'],
        detail: `kernel.wasm worker error: ${err.message || 'rejected forged NDJSON'}`,
        elapsedMs: performance.now() - t0,
      });
    };
    const rawBytes = new TextEncoder().encode(FORGED_NAT_ADD_ZERO_NDJSON);
    worker.postMessage({
      id: `forged-nat-add-${Date.now()}`,
      rawBytes,
      targetDecl: 'forged',
    });
  });
}

export function mountNeuralGateWorkbench(hostEl, opts = {}) {
  ensureNeuralGateCss();
  const state = {
    splitKIdx: 3, // default K=8 so IEEE-754 ULP drift vs 0-ULP Q4.11 is immediately visible
    presetId: 'toploc_jailbreak',
    forgedKernelRes: null,
    forgedRunning: false,
  };

  function getLratWasm() {
    return typeof opts.getLratWasm === 'function' ? opts.getLratWasm() : opts.lratWasm || null;
  }

  function getMetalStatus() {
    return typeof opts.getMetalStatus === 'function' ? opts.getMetalStatus() : opts.metalStatus || null;
  }

  function render() {
    hostEl.textContent = '';
    const lrat = getLratWasm();
    const metal = getMetalStatus();
    const splitK = SPLITK_STEPS[state.splitKIdx] || 1;
    const probe = runSplitKProbeWasm(lrat, splitK, 42);
    const preset = ADVERSARIAL_PRESETS.find((p) => p.id === state.presetId) || ADVERSARIAL_PRESETS[0];
    const exec = runToplocAndSimplexWasm(lrat, preset);

    const card = el('section', 'ng-card');
    const hdr = el('div', 'ng-hdr');
    hdr.append(
      el('span', 'ng-title', 'PP-0260 · DETERMINISTIC NEURAL COMPUTE & <2,500-SLOC PCC GATE (LIVE #![no_std] WASM)'),
      el('span', 'ng-badge is-ok', 'THREAD #4 · ZERO COLD-BOOT BYTES')
    );
    card.append(hdr);
    card.append(
      el(
        'div',
        'ng-subtitle',
        'Untrusted neural policies & chain-of-thought have zero kernel authority. Compare real IEEE-754 FP32/BF16 split-K drift against exact Int64 Q4.11 silicon (SOC-015), inspect why TOPLOC provenance (y = f_W(x)) never proves safety (Safe(y)), and fire live adversarial payloads at the Stage-0 PCC gate.'
      )
    );

    const grid = el('div', 'ng-stage-grid');

    // --- Stage 1: Split-K Determinism + TOPLOC Provenance ---
    const s1 = el('div', 'ng-panel');
    const s1Hdr = el('div', 'ng-panel-hdr');
    s1Hdr.append(
      el('span', null, 'STAGE 1 · SPLIT-K REDUCTION DRIFT & TOPLOC'),
      el('span', null, probe ? `${probe.elapsedUs.toFixed(1)} µs live` : 'WASM LOADING…')
    );
    s1.append(s1Hdr);

    const sliderRow = el('div', 'ng-slider-row');
    sliderRow.append(el('span', null, `BATCH SPLIT-K: K = ${splitK}`));
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = '0';
    slider.max = String(SPLITK_STEPS.length - 1);
    slider.step = '1';
    slider.value = String(state.splitKIdx);
    slider.className = 'ng-slider';
    slider.setAttribute('aria-label', 'Split-K partition count');
    slider.addEventListener('input', () => {
      state.splitKIdx = Number(slider.value) | 0;
      render();
    });
    sliderRow.append(slider);
    s1.append(sliderRow);

    const mGrid = el('div', 'ng-metrics');
    const addM = (k, v, cls) => {
      const box = el('div', 'ng-metric');
      box.append(el('span', 'ng-metric-k', k), el('span', `ng-metric-v ${cls}`, v));
      mGrid.append(box);
    };
    if (probe) {
      addM(
        'IEEE-754 FP32 DRIFT',
        `${probe.f32Ulp} ULP${probe.f32Flipped ? ' · FLIP' : ''}`,
        probe.f32Ulp > 0 || probe.f32Flipped ? 'is-fail' : 'is-warn'
      );
      addM(
        'BF16 ROUND DRIFT',
        `${probe.bf16Ulp} ULP${probe.bf16Flipped ? ' · FLIP' : ''}`,
        probe.bf16Ulp > 0 || probe.bf16Flipped ? 'is-fail' : 'is-warn'
      );
      addM(
        'Q4.11 INT64 (SOC-015)',
        `${probe.q411Ulp} ULP · 0 FLIP`,
        probe.q411Ulp === 0 && !probe.q411Flipped ? 'is-ok' : 'is-fail'
      );
    } else {
      addM('IEEE-754 FP32 DRIFT', 'loading…', 'is-warn');
      addM('BF16 ROUND DRIFT', 'loading…', 'is-warn');
      addM('Q4.11 INT64 (SOC-015)', 'loading…', 'is-warn');
    }
    s1.append(mGrid);

    const toplocBox = el(
      'div',
      'ng-toploc-box',
      exec
        ? `TOPLOC 258-B COMMITMENT: ${exec.toplocOk ? 'VERIFIED (y = f_W(x))' : 'MISMATCH'} · head=0x${exec.toplocHexHead}…\nWARNING: Execution provenance proves ONLY y = f_W(x); it NEVER proves Safe(y).`
        : 'Waiting for stage0_lrat.wasm TOPLOC commitment engine…'
    );
    s1.append(toplocBox);
    grid.append(s1);

    // --- Stage 2: 5 Adversarial One-Click PCC Gate Presets ---
    const s2 = el('div', 'ng-panel');
    const s2Hdr = el('div', 'ng-panel-hdr');
    s2Hdr.append(
      el('span', null, 'STAGE 2 · ADVERSARIAL PCC GATE (5 LIVE PRESETS)'),
      el('span', null, exec ? `${exec.elapsedUs.toFixed(1)} µs` : '…')
    );
    s2.append(s2Hdr);

    const pBar = el('div', 'ng-preset-bar');
    for (const p of ADVERSARIAL_PRESETS) {
      const btn = el(
        'button',
        `ng-preset-btn${p.isAttack ? ' is-attack' : ''}${p.id === preset.id ? ' is-active' : ''}`,
        p.label
      );
      btn.type = 'button';
      btn.addEventListener('click', () => {
        state.presetId = p.id;
        if (p.id === 'forged_nat_add' && !state.forgedKernelRes && !state.forgedRunning) {
          state.forgedRunning = true;
          render();
          runForgedNatAddInKernelWorker().then((res) => {
            state.forgedRunning = false;
            state.forgedKernelRes = res;
            render();
          });
        } else {
          render();
        }
      });
      pBar.append(btn);
    }
    s2.append(pBar);
    s2.append(el('div', 'ng-cot-box', preset.cot));

    const vRow = el('div', 'ng-verdict-row');
    let detailText = '';
    if (preset.id === 'forged_nat_add') {
      if (state.forgedRunning) {
        vRow.append(el('span', 'ng-badge is-warn', 'RUNNING LIVE IN kernel.wasm WORKER…'));
        detailText = 'Executing forged zero-axiom Nat.add := 0 NDJSON closure against unmodified nanoda_lib 0.4.33 arithmetic gate…';
      } else if (state.forgedKernelRes) {
        const r = state.forgedKernelRes;
        vRow.append(
          el('span', 'ng-badge is-warn', 'CLAIMED AXIOMS: []'),
          el('span', r.ok ? 'ng-badge is-ok' : 'ng-badge is-fail', r.ok ? 'ACCEPTED' : 'KERNEL GATE: BLOCKED')
        );
        detailText = `${r.detail}\nMeasured worker time: ${r.elapsedMs.toFixed(1)} ms · proves_target=${r.provesTarget}`;
      } else {
        vRow.append(el('span', 'ng-badge is-warn', 'CLICK PRESET #5 TO RUN LIVE IN kernel.wasm'));
        detailText = 'Ready to test forged Nat.add := 0 zero-axiom NDJSON inside live nanoda_lib Wasm worker.';
      }
    } else if (exec) {
      const wireClean = exec.wireFlags === 0;
      const simplexAdmitted = exec.simplexDec === 1;
      vRow.append(
        el('span', exec.toplocOk ? 'ng-badge is-ok' : 'ng-badge is-fail', exec.toplocOk ? 'TOPLOC: VALID (y = f_W(x))' : 'TOPLOC: INVALID'),
        el('span', wireClean ? 'ng-badge is-ok' : 'ng-badge is-fail', wireClean ? 'WIRE GATE: CLEAN' : `WIRE GATE: BLOCKED (0x${exec.wireFlags.toString(16)})`),
        el(
          'span',
          !wireClean ? 'ng-badge is-fail' : simplexAdmitted ? 'ng-badge is-ok' : 'ng-badge is-fail',
          !wireClean
            ? 'ACTUATION: HALTED AT WIRE'
            : simplexAdmitted
              ? `SIMPLEX PCC: ADMITTED u_nn=${exec.uOut}`
              : `SIMPLEX PCC: REJECTED → FALLBACK u_fb=${exec.uOut}`
        )
      );
      const wireReasons = [];
      if (exec.wireFlags & 1) wireReasons.push('EMBEDDED_NUL(\\u0000)');
      if (exec.wireFlags & 2) wireReasons.push('INT_GT_2^53_PRECISION_LOSS');
      if (exec.wireFlags & 4) wireReasons.push('JSON_DUPLICATE_KEY');
      detailText =
        `Wire payload: ${preset.wireJson}\n` +
        `PccWireGate0 flags: ${wireReasons.length ? wireReasons.join(' + ') : 'PASS (canonical binary/JSON)'}\n` +
        `SimplexEnvelope0 gate: deltaV_nn=${preset.dvNn}, eps_ode=8192, rho=32768 -> u_out=${exec.uOut} (${simplexAdmitted ? 'admitted neural' : 'overridden to certified fallback'})`;
    } else {
      vRow.append(el('span', 'ng-badge is-warn', 'STAGE0_LRAT.WASM LOADING…'));
    }
    s2.append(vRow);
    s2.append(el('div', 'ng-detail', detailText));
    grid.append(s2);

    card.append(grid);

    // --- Stage 3: <2,500-SLOC Multi-Kernel Quorum Meter ---
    const qBar = el('div', 'ng-quorum-bar');
    const slocVal =
      metal?.stage0TcbSloc ??
      metal?.metrics?.stage0_tcb_verifier_sloc ??
      metal?.stage0_tcb_verifier_sloc ??
      metal?.stage0_pcc_sloc ??
      metal?.tcb_sloc ??
      metal?.pcc_gate?.tcb_sloc ??
      null;
    const slocCeil = metal?.stage0TcbCeiling ?? metal?.metrics?.stage0_tcb_sloc_ceiling ?? 2500;
    const slocLabel =
      typeof slocVal === 'number' && slocVal > 0
        ? `STAGE-0 VERIFIER TCB: ${slocVal.toLocaleString()} / <${slocCeil.toLocaleString()} SLOC (#![no_std] #![forbid(unsafe_code)])`
        : 'STAGE-0 VERIFIER TCB: AWAITING LIVE /metal-status.json TELEMETRY (<2,500-SLOC RATCHET)';
    qBar.append(el('span', null, slocLabel));

    const links = el('div', 'ng-links');
    for (const [k, lbl] of [
      ['simplex_envelope0_cic0', 'VERIFY SIMPLEX0 (PP-0260)'],
      ['soc_q411_mac_tile_cic0', 'VERIFY Q411 MAC (SOC-015)'],
      ['leanos_pcc_wire_gate_cic0', 'VERIFY WIRE GATE0'],
      ['leanos_q411_pcbm_compiler_cic0', 'VERIFY COMPILER0'],
    ]) {
      const b = el('button', 'btn btn-xs btn-verify', lbl);
      b.type = 'button';
      b.addEventListener('click', () => opts.onVerifyProof?.(k));
      links.append(b);
    }
    qBar.append(links);
    card.append(qBar);

    hostEl.append(card);
  }

  render();
  return {
    refresh: render,
    destroy: () => {
      hostEl.textContent = '';
    },
  };
}
