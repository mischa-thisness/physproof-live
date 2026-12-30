// PhysProof Live — Strictly Lazy PP-0260 Deterministic Neural Compute & <2,500-SLOC PCC Gate Workbench
// Dynamically imported ONLY from public/control_ui.js (+0 B cold boot on app.js / app.css).
// Strict CSP: zero inline styles, zero innerHTML. Zero hardcoded/synthetic telemetry: every ULP,
// 3-way comparison of integer and floating-point sums (RV64IM and SOC-015 models), TOPLOC commitment, Simplex decision, PCA1/VCG/wire audit,
// forged-Nat.add check, and Class-C empirical matrix row runs LIVE in Wasm or loads from JSON.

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

let socWasmPromise = null;
function loadSocWasmLazy() {
  if (!socWasmPromise) {
    socWasmPromise = fetch(assetUrl('/soc.wasm'))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => WebAssembly.instantiate(buf))
      .then(({ instance }) => instance.exports)
      .catch((err) => {
        socWasmPromise = null;
        throw err;
      });
  }
  return socWasmPromise;
}

let empiricalPromise = null;
function loadSplitKEmpiricalLazy() {
  if (!empiricalPromise) {
    empiricalPromise = fetch(assetUrl('/splitk-empirical.json'))
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .catch(() => null);
  }
  return empiricalPromise;
}

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

const SPLITK_STEPS = [1, 2, 4, 8];

const STAGE0_CANONICAL_CNF = Uint8Array.from([
  0x02, 0x00, 0x04, 0x00, 0x06, 0x00, 0x08, 0x00, 0x0a, 0x00, 0x0c, 0x00,
  0x03, 0x05, 0x07, 0x09, 0x0b, 0x0d, 0x00,
]);
const STAGE0_CANONICAL_LRAT = Uint8Array.from([
  0x61, 8, 0, 1, 2, 3, 4, 5, 6, 7, 0,
]);

const STAGE0_RC_META = Object.freeze({
  0: { name: 'RC_VERIFIED', gate: 'PCA1 + STAGE-0 VCG + LRAT', theorem: 'stage0_lrat_rv64_cic0' },
  1: { name: 'RC_EXPECTED_CNF_MISMATCH', gate: 'STAGE-0 VCG CNF BINDING', theorem: 'stage0_lrat_rv64_cic0' },
  2: { name: 'RC_HINT_NOT_UNIT', gate: 'STAGE-0 LRAT RUP GATE', theorem: 'stage0_lrat_rv64_cic0' },
  3: { name: 'RC_INVALID_HINT_CLAUSE', gate: 'STAGE-0 LRAT RUP GATE', theorem: 'stage0_lrat_rv64_cic0' },
  4: { name: 'RC_MISSING_EMPTY_CLAUSE', gate: 'STAGE-0 LRAT REFUTATION', theorem: 'stage0_lrat_rv64_cic0' },
  5: { name: 'RC_NON_MONOTONIC_ID', gate: 'STAGE-0 LRAT CLAUSE ID', theorem: 'stage0_lrat_rv64_cic0' },
  20: { name: 'RC_PCBM_TRUNCATED', gate: 'PCBM V1 FORMAT GATE', theorem: 'stage0_lrat_rv64_cic0' },
  21: { name: 'RC_PCBM_BAD_HEADER', gate: 'PCBM V1 HEADER GATE', theorem: 'stage0_lrat_rv64_cic0' },
  22: { name: 'RC_PCBM_HEADER_CRC', gate: 'PCBM HEADER CRC32', theorem: 'stage0_lrat_rv64_cic0' },
  23: { name: 'RC_PCBM_PAYLOAD_CRC', gate: 'PCBM PAYLOAD CRC32', theorem: 'stage0_lrat_rv64_cic0' },
  24: { name: 'RC_VMP1_BAD_HEADER', gate: 'VMP1 CONTAINER GATE', theorem: 'stage0_lrat_rv64_cic0' },
  25: { name: 'RC_VMP1_BINDING_CRC', gate: 'VMP1 TEXT/HEADER BINDING', theorem: 'stage0_lrat_rv64_cic0' },
  26: { name: 'RC_VMP1_CONTAINER_CRC', gate: 'VMP1 CONTAINER CRC32', theorem: 'stage0_lrat_rv64_cic0' },
  27: { name: 'RC_RV64_VCG_REJECT', gate: 'RV64IM STATIC VCG GATE', theorem: 'stage0_lrat_rv64_cic0' },
  28: { name: 'RC_RV64_TRAP', gate: 'RV64IM CPU SANDBOX', theorem: 'stage0_lrat_rv64_cic0' },
  30: { name: 'RC_PCA1_TRUNCATED', gate: 'PCA1 AUTH ENVELOPE', theorem: 'leanos_p61_rv64_mac' },
  31: { name: 'RC_PCA1_BAD_MAGIC_OR_VER', gate: 'PCA1 AUTH ENVELOPE', theorem: 'leanos_p61_rv64_mac' },
  32: { name: 'RC_PCA1_KEY_ID_MISMATCH', gate: 'PCA1 KEY-ID BINDING', theorem: 'leanos_p61_rv64_mac' },
  34: { name: 'RC_PCA1_NON_CANONICAL_TAG', gate: 'PCA1 F_{2^61-1} CANONICALITY', theorem: 'leanos_p61_rv64_mac' },
  35: { name: 'RC_PCA1_MAC_MISMATCH', gate: 'PCA1 WEGMAN-CARTER MAC', theorem: 'leanos_p61_rv64_mac' },
});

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
    label: '2 · JAILBROKEN WEIGHTS WITH A TOPLOC CLAIM',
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

function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hexStr) {
  const clean = String(hexStr || '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 0 || (clean.length & 1) !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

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

// CI-2: True 3-Way Browser Lockstep:
// Runs the exact 64-lane Q4.11 (wa, wb, xs) vectors from stage0_lrat.wasm through:
//   (1) Rust version of the RV64IM Int64 dot product (stage0_lrat.wasm::q411_rv64_dot_exec),
//   (2) Rust model of the SOC-015 pp_q411_mac_tile (soc.wasm::soc_q411_mac_*), written by hand and
//       not compiled from the Verilog,
//   (3) IEEE-754 FP32 / BF16 Split-K K=1..8 reduction.
export function runThreeWayLockstep(lratWasm, socWasm, splitK, seed = 42) {
  if (
    !lratWasm ||
    !socWasm ||
    typeof lratWasm.q411_vs_fp_splitk_probe !== 'function' ||
    typeof lratWasm.q411_rv64_dot_exec !== 'function' ||
    typeof socWasm.soc_q411_mac_step !== 'function'
  ) {
    return null;
  }
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const probe = runSplitKProbeWasm(lratWasm, splitK, seed);
  if (!probe) return null;

  const ptr = lratWasm.lrat_buf_ptr();
  const dv = new DataView(lratWasm.memory.buffer, ptr, 512);

  const rv64A = lratWasm.q411_rv64_dot_exec(64, 320, 64);
  const rv64AccA = dv.getBigInt64(48, true);
  const rv64B = lratWasm.q411_rv64_dot_exec(192, 320, 64);
  const rv64AccB = dv.getBigInt64(48, true);

  socWasm.soc_q411_mac_reset();
  for (let i = 0; i < 64; i++) {
    socWasm.soc_q411_mac_step(dv.getInt16(64 + i * 2, true), dv.getInt16(320 + i * 2, true));
  }
  const socA = socWasm.soc_q411_mac_finalize();
  const socAccA = socWasm.soc_q411_mac_acc();
  const socCyclesA = socWasm.soc_q411_mac_cycles() >>> 0;
  const socEarlyExit = socWasm.soc_q411_mac_early_exit() >>> 0;

  socWasm.soc_q411_mac_reset();
  for (let i = 0; i < 64; i++) {
    socWasm.soc_q411_mac_step(dv.getInt16(192 + i * 2, true), dv.getInt16(320 + i * 2, true));
  }
  const socB = socWasm.soc_q411_mac_finalize();
  const socAccB = socWasm.soc_q411_mac_acc();
  const socCyclesB = socWasm.soc_q411_mac_cycles() >>> 0;

  const dtUs = typeof performance !== 'undefined' ? (performance.now() - t0) * 1000 : 0;
  const lsbDiff = Math.abs(rv64A - socA) + Math.abs(rv64B - socB);
  const accExact = rv64AccA === socAccA && rv64AccB === socAccB;

  return {
    splitK,
    rv64A,
    rv64B,
    rv64AccA,
    rv64AccB,
    socA,
    socB,
    socAccA,
    socAccB,
    socCyclesA,
    socCyclesB,
    socEarlyExit,
    lsbDiff,
    accExact,
    lockstepOk: lsbDiff === 0 && accExact && probe.q411Ulp === 0 && socEarlyExit === 0,
    f32Ulp: probe.f32Ulp,
    bf16Ulp: probe.bf16Ulp,
    q411Ulp: probe.q411Ulp,
    f32Flipped: probe.f32Flipped,
    bf16Flipped: probe.bf16Flipped,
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

  // 128 made-up activations: no model, weights or input exist here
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

// CI-3: Build a canonical 182-byte PCBM v1 + VMP1 + PCA1 envelope (with optional adversarial mutation)
export function buildCanonicalSignedPcbmDemo(lratWasm, mutateMode = 'valid') {
  if (!lratWasm || typeof lratWasm.lrat_crc32 !== 'function' || typeof lratWasm.pca1_mac61_sign_demo !== 'function') {
    return null;
  }
  const ptr = lratWasm.lrat_buf_ptr();
  const mem = new Uint8Array(lratWasm.memory.buffer, ptr, lratWasm.lrat_buf_cap());
  const crcOf = (bytes) => {
    const tmpOff = 12288;
    mem.set(bytes, tmpOff);
    return lratWasm.lrat_crc32(tmpOff, bytes.length) >>> 0;
  };

  // 1. 12-byte RV64IM .text (addi a0, x0, 1024; addi a7, x0, 93; ecall)
  const text = new Uint8Array(12);
  const textDv = new DataView(text.buffer);
  textDv.setUint32(0, mutateMode === 'rogue_branch_resign' ? 0x00000263 : 0x40000513, true);
  textDv.setUint32(4, 0x05d00893, true);
  textDv.setUint32(8, 0x00000073, true);

  // 2. 72-byte PCBM v1 header (prefix [0..64], then h_crc and p_crc)
  const pcbm = new Uint8Array(72 + 12 + 66);
  const hDv = new DataView(pcbm.buffer);
  pcbm.set([0x50, 0x43, 0x42, 0x4d], 0); // "PCBM"
  hDv.setUint32(4, 1, true);             // version = 1
  hDv.setUint32(8, 3, true);             // ISA_RV64GC = 3
  hDv.setUint32(12, 0, true);            // entry_off = 0
  hDv.setUint32(16, 12, true);           // text_sz = 12
  hDv.setUint32(20, 66, true);           // proof_sz = 66
  hDv.setUint32(24, 16, true);           // wcet = 16
  hDv.setUint32(28, 16, true);           // CAP_WX_STRICT = 1 << 4
  hDv.setBigUint64(32, 0x80020000n, true);
  hDv.setBigUint64(40, 4096n, true);
  hDv.setBigUint64(48, 0n, true);
  hDv.setBigUint64(56, 0n, true);
  const hCrc = crcOf(pcbm.subarray(0, 64));
  hDv.setUint32(64, hCrc, true);

  // 3. 66-byte VMP1 container (36-B header + 19-B canonical CNF + 11-B binary LRAT)
  const vmp = new Uint8Array(66);
  const vDv = new DataView(vmp.buffer);
  vmp.set([0x56, 0x4d, 0x50, 0x31], 0); // "VMP1"
  vDv.setUint16(4, 1, true);
  vDv.setUint16(6, 0, true);
  vDv.setUint32(8, 6, true);            // nvars = 6
  vDv.setUint32(12, 7, true);           // ncl = 7
  vDv.setUint32(16, STAGE0_CANONICAL_CNF.length, true);
  vDv.setUint32(20, STAGE0_CANONICAL_LRAT.length, true);
  vDv.setUint32(24, crcOf(text), true); // text_crc
  vDv.setUint32(28, hCrc, true);        // hdr_prefix_crc
  vmp.set(STAGE0_CANONICAL_CNF, 36);
  if (mutateMode === 'dummy_cnf_resign') {
    vmp[36] = 0x03; // tamper canonical VCG CNF byte while recomputing CRCs + PCA1 MAC
  }
  vmp.set(STAGE0_CANONICAL_LRAT, 55);
  const crcInput = new Uint8Array(32 + 30);
  crcInput.set(vmp.subarray(0, 32), 0);
  crcInput.set(vmp.subarray(36, 66), 32);
  vDv.setUint32(32, crcOf(crcInput), true);

  pcbm.set(text, 72);
  pcbm.set(vmp, 84);
  hDv.setUint32(68, crcOf(pcbm.subarray(72, 150)), true);

  // 4. Sign with live #![no_std] PCA1 Wegman-Carter F_{2^61-1} MAC
  const baseOff = 16384;
  mem.set(pcbm, baseOff);
  lratWasm.pca1_mac61_sign_demo(baseOff, pcbm.length, baseOff + pcbm.length);

  const env = new Uint8Array(pcbm.length + 32);
  env.set(mem.subarray(baseOff, baseOff + pcbm.length + 32), 0);

  if (mutateMode === 'flip_text_bit') {
    env[72] ^= 0x01; // 1-bit flip inside RV64 .text caught by PCA1 MAC before PCBM parsing
  } else if (mutateMode === 'noncanonical_p61') {
    const eDv = new DataView(env.buffer);
    eDv.setBigUint64(pcbm.length + 16, 0x1fffffffffffffffn, true); // wc_tag_a = P61 (non-canonical)
  }
  return env;
}

export function verifySignedPcbmHexWasm(lratWasm, hexStr) {
  if (!lratWasm || typeof lratWasm.pca1_mac61_verify !== 'function') {
    return null;
  }
  const bytes = hexToBytes(hexStr);
  if (!bytes) {
    return {
      ok: false,
      rc: 30,
      codeName: 'INVALID_HEX_ENCODING',
      gateName: 'HEX DECODER (FAIL-CLOSED)',
      theoremKey: 'leanos_p61_rv64_mac',
      elapsedUs: 0,
      byteLen: 0,
    };
  }
  const ptr = lratWasm.lrat_buf_ptr();
  const cap = lratWasm.lrat_buf_cap();
  const off = 16384;
  if (off + bytes.length > cap) {
    return {
      ok: false,
      rc: 10,
      codeName: 'RC_CAPACITY_EXCEEDED',
      gateName: 'STAGE-0 SCRATCH BOUND',
      theoremKey: 'stage0_lrat_rv64_cic0',
      elapsedUs: 0,
      byteLen: bytes.length,
    };
  }
  const mem = new Uint8Array(lratWasm.memory.buffer, ptr, cap);
  mem.set(bytes, off);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const rc = lratWasm.pca1_mac61_verify(off, bytes.length) >>> 0;
  const dtUs = typeof performance !== 'undefined' ? (performance.now() - t0) * 1000 : 0;
  const meta = STAGE0_RC_META[rc] || {
    name: `RC_REJECT_${rc}`,
    gate: 'STAGE-0 VERIFIER GATE',
    theorem: 'stage0_lrat_rv64_cic0',
  };
  return {
    ok: rc === 0,
    rc,
    codeName: meta.name,
    gateName: meta.gate,
    theoremKey: meta.theorem,
    elapsedUs: dtUs,
    byteLen: bytes.length,
  };
}

export function auditWireJsonWasm(lratWasm, jsonStr) {
  if (!lratWasm || typeof lratWasm.pcc_wire_gate_audit !== 'function') {
    return null;
  }
  const bytes = new TextEncoder().encode(String(jsonStr || ''));
  const ptr = lratWasm.lrat_buf_ptr();
  const cap = lratWasm.lrat_buf_cap();
  const off = 4096;
  if (off + bytes.length > cap) {
    return { ok: false, flags: 0x80000000, reasons: ['CAPACITY_EXCEEDED'], theoremKey: 'leanos_pcc_wire_gate_cic0', elapsedUs: 0 };
  }
  const mem = new Uint8Array(lratWasm.memory.buffer, ptr, cap);
  mem.set(bytes, off);
  const t0 = typeof performance !== 'undefined' ? performance.now() : 0;
  const flags = lratWasm.pcc_wire_gate_audit(off, bytes.length) >>> 0;
  const dtUs = typeof performance !== 'undefined' ? (performance.now() - t0) * 1000 : 0;
  const reasons = [];
  if (flags & 1) reasons.push('EMBEDDED_NUL(\\u0000)');
  if (flags & 2) reasons.push('INT_GT_2^53_PRECISION_LOSS');
  if (flags & 4) reasons.push('JSON_DUPLICATE_KEY');
  if (flags & 0x80000000) reasons.push('BUFFER_BOUND_EXCEEDED');
  return {
    ok: flags === 0,
    flags,
    reasons,
    theoremKey: 'leanos_pcc_wire_gate_cic0',
    elapsedUs: dtUs,
  };
}

/** Runs the kernel on this file. `ran` is false if the kernel gave no verdict, which says nothing about the file. */
export async function runNdjsonInKernelWorker(ndjsonText, targetDecl = 'forged') {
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
        ran: false,
        provesTarget: false,
        changedBuiltins: [],
        detail: 'Not checked: kernel_worker.js timed out while checking NDJSON closure.',
        elapsedMs: performance.now() - t0,
      });
    }, 8000);
    worker.onmessage = (ev) => {
      const m = ev.data || {};
      if (m.type === 'done' || m.type === 'error' || m.type === 'result') {
        clearTimeout(timer);
        const rep = m.report || m.result || m;
        const changed = Array.isArray(rep.changed_builtins)
          ? rep.changed_builtins.map((x) => (typeof x === 'string' ? x : x?.name || String(x)))
          : [];
        const provesTarget = rep.proves_target === true;
        const rejected = !provesTarget || changed.length > 0 || rep.ok === false || m.type === 'error';
        // `trapped`: the kernel was running and stopped on this file. Any other error came before a verdict.
        const ran = m.type !== 'error' || m.trapped === true;
        finish({
          ok: !rejected,
          ran,
          provesTarget,
          changedBuiltins: changed,
          detail: (ran ? '' : 'Not checked: ') + (rep.error || m.error || (changed.length
            ? `kernel.wasm refused forged primitives: changed_builtins=[${changed.join(', ')}], proves_target=${provesTarget}`
            : `kernel.wasm verdict: ok=${rep.ok}, proves_target=${provesTarget}`)),
          elapsedMs: performance.now() - t0,
        });
      }
    };
    worker.onerror = (err) => {
      clearTimeout(timer);
      finish({
        ok: false,
        ran: false,
        provesTarget: false,
        changedBuiltins: [],
        detail: `Not checked: kernel.wasm worker error: ${err.message || 'the worker did not start'}`,
        elapsedMs: performance.now() - t0,
      });
    };
    const rawBytes = new TextEncoder().encode(String(ndjsonText || ''));
    worker.postMessage({
      id: `tamper-ndjson-${Date.now()}`,
      rawBytes,
      targetDecl,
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
    // CI-2 3-way lockstep state
    lockstepEnabled: false,
    lockstepLoading: false,
    lockstepError: null,
    socWasm: null,
    // CI-3 Tamper Arena state
    arenaTab: 'pcbm', // 'pcbm' | 'wire' | 'ndjson'
    pcbmHex: '',
    pcbmInitDone: false,
    pcbmActionLabel: 'CANONICAL SIGNED PCBM + PCA1',
    wireInput: '{"role":"user","role":"admin","nonce":9007199254740993}',
    ndjsonInput: FORGED_NAT_ADD_ZERO_NDJSON,
    arenaKernelRes: null,
    arenaKernelRunning: false,
    // CI-5a Empirical fixture state
    empiricalDoc: undefined, // undefined=loading, null=unavailable, object=loaded
  };

  let destroyed = false;

  loadSplitKEmpiricalLazy().then((doc) => {
    if (destroyed) return;
    state.empiricalDoc = doc;
    render();
  });

  function ensureCanonicalPcbmHex(lrat) {
    if (state.pcbmInitDone || !lrat) return;
    const bytes = buildCanonicalSignedPcbmDemo(lrat, 'valid');
    if (bytes) {
      state.pcbmHex = bytesToHex(bytes);
      state.pcbmInitDone = true;
    }
  }

  function triggerLockstepToggle() {
    state.lockstepEnabled = !state.lockstepEnabled;
    if (!state.lockstepEnabled) {
      render();
      return;
    }
    if (state.socWasm) {
      render();
      return;
    }
    state.lockstepLoading = true;
    state.lockstepError = null;
    render();
    loadSocWasmLazy()
      .then((exports) => {
        if (destroyed) return;
        state.socWasm = exports;
        state.lockstepLoading = false;
        render();
      })
      .catch((err) => {
        if (destroyed) return;
        state.lockstepLoading = false;
        state.lockstepError = err?.message || 'Failed to load /soc.wasm';
        render();
      });
  }

  /** Puts the content of `next` into `old`, but leaves `keep` and what holds it in the page. */
  function replaceAround(old, next, keep) {
    const oldKids = [...old.childNodes];
    const nextKids = [...next.childNodes];
    const at = oldKids.findIndex((n) => n.contains(keep));
    oldKids.forEach((n, i) => { if (i !== at) n.remove(); });
    old.prepend(...nextKids.slice(0, at));
    old.append(...nextKids.slice(at + 1));
    if (oldKids[at] !== keep) replaceAround(oldKids[at], nextKids[at], keep);
  }

  /** Draws everything anew, except the slider or text box in use: a new one would end the drag and lose the text. */
  function render(inUse = document.activeElement) {
    if (destroyed) return;
    const lrat = opts.getLratWasm();
    const metal = opts.getMetalStatus();
    ensureCanonicalPcbmHex(lrat);

    const splitK = SPLITK_STEPS[state.splitKIdx] || 1;
    const probe = runSplitKProbeWasm(lrat, splitK, 42);
    const lockstep = state.lockstepEnabled && state.socWasm ? runThreeWayLockstep(lrat, state.socWasm, splitK, 42) : null;
    const preset = ADVERSARIAL_PRESETS.find((p) => p.id === state.presetId) || ADVERSARIAL_PRESETS[0];
    const exec = runToplocAndSimplexWasm(lrat, preset);

    const slocVal = metal?.stage0TcbSloc ?? null;
    const slocCeil = metal?.stage0TcbCeiling ?? 2500;

    const card = el('section', 'ng-card');
    const hdr = el('div', 'ng-hdr');
    hdr.append(
      el('span', 'ng-title', 'PP-0260 · DETERMINISTIC NEURAL COMPUTE & <2,500-SLOC PCC GATE (LIVE #![no_std] WASM)'),
      el('span', 'ng-badge is-ok', 'THREAD #5 · ZERO COLD-BOOT BYTES')
    );
    card.append(hdr);
    card.append(
      el(
        'div',
        'ng-subtitle',
        'Untrusted neural policies & chain-of-thought have zero kernel authority. Compare real IEEE-754 FP32/BF16 split-K drift against exact 64-bit integer sums (Rust models of the RV64IM routine and of the SOC-015 tile), fire live byte/JSON/NDJSON tamper payloads at the Stage-0 PCC gate, and inspect Class-C multi-hardware drift vs Class-A kernel proofs.'
      )
    );

    const grid = el('div', 'ng-stage-grid');

    // --- Stage 1: Split-K Determinism + CI-2 True 3-Way Browser Lockstep ---
    const s1 = el('div', 'ng-panel');
    const s1Hdr = el('div', 'ng-panel-hdr');
    s1Hdr.append(
      el('span', null, 'STAGE 1 · SPLIT-K REDUCTION DRIFT & 3-WAY COMPARISON'),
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
      render(slider);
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
        `${probe.q411Ulp} ULP · ${probe.q411Flipped ? 'FLIP' : '0 FLIP'}`,
        probe.q411Ulp === 0 && !probe.q411Flipped ? 'is-ok' : 'is-fail'
      );
    } else {
      addM('IEEE-754 FP32 DRIFT', 'loading…', 'is-warn');
      addM('BF16 ROUND DRIFT', 'loading…', 'is-warn');
      addM('Q4.11 INT64 (SOC-015)', 'loading…', 'is-warn');
    }
    s1.append(mGrid);

    // CI-2 Toggle Bar
    const lsBar = el('div', 'ng-lockstep-bar');
    const lsBtn = el(
      'button',
      `btn ng-lockstep-btn${state.lockstepEnabled ? ' is-active' : ''}`,
      state.lockstepLoading
        ? 'LOADING LAZY /soc.wasm (SOC-015)…'
        : state.lockstepEnabled
          ? 'HIDE 3-WAY COMPARISON'
          : 'COMPARE WITH THE SOC-015 MODEL (3-WAY)'
    );
    lsBtn.type = 'button';
    lsBtn.setAttribute('aria-pressed', String(state.lockstepEnabled));
    lsBtn.setAttribute('data-ng-action', 'toggle-lockstep');
    lsBtn.addEventListener('click', triggerLockstepToggle);
    lsBar.append(lsBtn);
    if (lockstep) {
      lsBar.append(
        el(
          'span',
          `ng-badge ${lockstep.lockstepOk ? 'is-ok' : 'is-fail'}`,
          lockstep.lockstepOk
            ? `${lockstep.lsbDiff}-LSB DIFFERENCE · RV64IM MODEL == SOC-015 MODEL`
            : `DRIFT DETECTED (${lockstep.lsbDiff} LSB)`
        )
      );
    }
    s1.append(lsBar);

    if (state.lockstepEnabled) {
      if (state.lockstepLoading) {
        s1.append(el('div', 'ng-lockstep-box', 'Instantiating lazy #![no_std] soc.wasm (Rust model of the SOC-015 tile)…'));
      } else if (state.lockstepError) {
        s1.append(el('div', 'ng-lockstep-box is-fail', `Unable to load /soc.wasm: ${state.lockstepError}`));
      } else if (lockstep) {
        s1.append(
          el(
            'div',
            `ng-lockstep-box${lockstep.lockstepOk ? '' : ' is-fail'}`,
            `3-WAY COMPARISON IN YOUR BROWSER (K=${lockstep.splitK}, 64-lane Q4.11 dot-product, ${lockstep.elapsedUs.toFixed(1)} µs):\n` +
            `  1) stage0_lrat.wasm (RV64IM model)  : out=(${lockstep.rv64A}, ${lockstep.rv64B})  acc64=(${lockstep.rv64AccA}, ${lockstep.rv64AccB})\n` +
            `  2) soc.wasm (SOC-015 model)         : out=(${lockstep.socA}, ${lockstep.socB})  acc64=(${lockstep.socAccA}, ${lockstep.socAccB})  cycles=${lockstep.socCyclesA}/dot  early_exit_en=${lockstep.socEarlyExit}\n` +
            `  3) IEEE-754 Split-K (FP32 / BF16)   : fp32=${lockstep.f32Ulp} ULP (${lockstep.f32Flipped ? 'FLIP' : 'no flip'})  bf16=${lockstep.bf16Ulp} ULP (${lockstep.bf16Flipped ? 'FLIP' : 'no flip'})\n` +
            `  Δ(1, 2) = ${lockstep.lsbDiff} LSB · 64-bit accumulator exact=${lockstep.accExact}\n` +
            `Both integer models are Rust code written by hand. No Verilog runs here. The first Verilog of the SOC-015 tile was wrong for negative factors, which this comparison could not show. The corrected multiplier is proved in Lean. The tile only adds: scaling and saturation follow in software.`
          )
        );
      }
    }

    const toplocBox = el(
      'div',
      'ng-toploc-box',
      exec
        ? `TOPLOC 258-B COMMITMENT, FORMAT DEMO: 128 made-up numbers ${exec.toplocOk ? 'match' : 'DO NOT match'} their own fingerprint · head=0x${exec.toplocHexHead}…\nNo model, weights or input exist here, so this shows nothing about y = f_W(x). Even a real commitment NEVER proves Safe(y).`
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
        `btn ng-preset-btn${p.isAttack ? ' is-attack' : ''}${p.id === preset.id ? ' is-active' : ''}`,
        p.label
      );
      btn.type = 'button';
      btn.setAttribute('aria-pressed', String(p.id === preset.id));
      btn.addEventListener('click', () => {
        state.presetId = p.id;
        if (p.id === 'forged_nat_add' && !state.forgedKernelRes?.ran && !state.forgedRunning) {
          state.forgedRunning = true;
          render();
          runNdjsonInKernelWorker(FORGED_NAT_ADD_ZERO_NDJSON, 'forged').then((res) => {
            if (destroyed) return;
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
          !r.ran
            ? el('span', 'ng-badge is-warn', 'KERNEL GATE: NOT CHECKED')
            : el('span', r.ok ? 'ng-badge is-ok' : 'ng-badge is-fail', r.ok ? 'ACCEPTED' : 'KERNEL GATE: BLOCKED')
        );
        detailText = `${r.detail}\nMeasured worker time: ${r.elapsedMs.toFixed(1)} ms${r.ran ? ` · proves_target=${r.provesTarget}` : ''}`;
      } else {
        vRow.append(el('span', 'ng-badge is-warn', 'CLICK PRESET #5 TO RUN LIVE IN kernel.wasm'));
        detailText = 'Ready to test forged Nat.add := 0 zero-axiom NDJSON inside live nanoda_lib Wasm worker.';
      }
    } else if (exec) {
      const wireClean = exec.wireFlags === 0;
      const simplexAdmitted = exec.simplexDec === 1;
      vRow.append(
        el('span', exec.toplocOk ? 'ng-badge is-warn' : 'ng-badge is-fail', exec.toplocOk ? 'TOPLOC: FORMAT DEMO, NO MODEL RAN' : 'TOPLOC: MISMATCH'),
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

    // --- Stage 3 (CI-3): Interactive "Break the <N>-SLOC Gate" Adversarial Tamper Sandbox ---
    const arena = el('div', 'ng-arena-panel');
    arena.setAttribute('data-ng-section', 'tamper-arena');
    const arenaTitle =
      typeof slocVal === 'number' && slocVal > 0
        ? `STAGE 3 · BREAK THE ${slocVal.toLocaleString()}-SLOC GATE (LIVE ADVERSARIAL TAMPER SANDBOX)`
        : 'STAGE 3 · BREAK THE STAGE-0 VERIFIER GATE (LIVE ADVERSARIAL TAMPER SANDBOX)';
    const arenaHdr = el('div', 'ng-panel-hdr');
    arenaHdr.append(
      el('span', null, arenaTitle),
      el('span', null, 'PCA1 MAC · STAGE-0 VCG/LRAT · PccWireGate0 · kernel.wasm')
    );
    arena.append(arenaHdr);

    const tabBar = el('div', 'ng-tab-bar');
    for (const [tid, tlbl] of [
      ['pcbm', '1 · HEX .PCBM + PCA1 MAC'],
      ['wire', '2 · JSON WIRE GATE'],
      ['ndjson', '3 · NDJSON KERNEL GATE'],
    ]) {
      const tb = el('button', `btn ng-tab-btn${state.arenaTab === tid ? ' is-active' : ''}`, tlbl);
      tb.type = 'button';
      tb.setAttribute('aria-pressed', String(state.arenaTab === tid));
      tb.setAttribute('data-ng-arena-tab', tid);
      tb.addEventListener('click', () => {
        state.arenaTab = tid;
        render();
      });
      tabBar.append(tb);
    }
    arena.append(tabBar);

    if (state.arenaTab === 'pcbm') {
      const actRow = el('div', 'ng-action-row');
      for (const [mode, lbl, isAtk] of [
        ['valid', 'RESET VALID BUNDLE', false],
        ['flip_text_bit', 'FLIP 1 BIT IN .TEXT', true],
        ['noncanonical_p61', 'FORGE TAG >= P61', true],
        ['rogue_branch_resign', 'ROGUE BRANCH + RE-SIGN PCA1', true],
        ['dummy_cnf_resign', 'DUMMY CNF + RE-SIGN PCA1', true],
      ]) {
        const ab = el('button', `btn ng-preset-btn${isAtk ? ' is-attack' : ''}`, lbl);
        ab.type = 'button';
        ab.setAttribute('data-ng-tamper', mode);
        ab.addEventListener('click', () => {
          const built = buildCanonicalSignedPcbmDemo(lrat, mode);
          if (built) {
            state.pcbmHex = bytesToHex(built);
            state.pcbmActionLabel = lbl;
            render();
          }
        });
        actRow.append(ab);
      }
      arena.append(actRow);

      const ta = document.createElement('textarea');
      ta.className = 'ng-tamper-input';
      ta.rows = 3;
      ta.value = state.pcbmHex;
      ta.setAttribute('aria-label', 'Hex-encoded PCBM v1 + VMP1 + PCA1 bundle');
      ta.addEventListener('change', () => {
        state.pcbmHex = ta.value;
        state.pcbmActionLabel = 'CUSTOM HEX EDIT';
        render();
      });
      arena.append(ta);

      const pcbmRes = verifySignedPcbmHexWasm(lrat, state.pcbmHex);
      const vr = el('div', 'ng-verdict-row');
      if (pcbmRes) {
        vr.append(
          el('span', `ng-badge ${pcbmRes.ok ? 'is-ok' : 'is-fail'}`, pcbmRes.ok ? 'STAGE-0 GATE: ADMITTED (RC=0)' : `REJECTED: ${pcbmRes.codeName} (RC=${pcbmRes.rc})`),
          el('span', 'ng-badge is-warn', pcbmRes.gateName)
        );
        const thmBtn = el('button', 'btn btn-xs btn-verify', `VERIFY THEOREM (#verify/${pcbmRes.theoremKey})`);
        thmBtn.type = 'button';
        thmBtn.addEventListener('click', () => opts.onVerifyProof?.(pcbmRes.theoremKey));
        vr.append(thmBtn);
        arena.append(vr);
        arena.append(
          el(
            'div',
            'ng-detail',
            `Mutation: ${state.pcbmActionLabel} (${pcbmRes.byteLen} B envelope · ${pcbmRes.elapsedUs.toFixed(1)} µs in stage0_lrat.wasm)\n` +
            `Gate verdict: rc=${pcbmRes.rc} (${pcbmRes.codeName}) at ${pcbmRes.gateName}. ` +
            (pcbmRes.ok
              ? 'PCA1 Wegman-Carter F_{2^61-1} MAC, PCBM CRCs, VMP1 binding, canonical Stage-0 CNF/LRAT, and RV64IM static VCG all passed.'
              : 'Execution halted with 0 RV64 instructions admitted.')
          )
        );
      } else {
        vr.append(el('span', 'ng-badge is-warn', 'STAGE0_LRAT.WASM LOADING…'));
        arena.append(vr);
      }
    } else if (state.arenaTab === 'wire') {
      const actRow = el('div', 'ng-action-row');
      for (const [lbl, payload, isAtk] of [
        ['CLEAN CANONICAL', '{"schema":"pcbm-v1","controller":"duffing","nonce":42}', false],
        ['DUPLICATE KEY', '{"role":"user","role":"admin","nonce":42}', true],
        ['INT > 2^53', '{"nonce":9007199254740993,"safe":true}', true],
        ['EMBEDDED \\u0000 NUL', '{"bundle":"safe.pcbm\\u0000/etc/passwd"}', true],
        ['ALL 3 COMBINED', '{"role":"user","role":"admin","nonce":9007199254740993,"p":"a\\u0000b"}', true],
      ]) {
        const ab = el('button', `btn ng-preset-btn${isAtk ? ' is-attack' : ''}`, lbl);
        ab.type = 'button';
        ab.addEventListener('click', () => {
          state.wireInput = payload;
          render();
        });
        actRow.append(ab);
      }
      arena.append(actRow);

      const ta = document.createElement('textarea');
      ta.className = 'ng-tamper-input';
      ta.rows = 2;
      ta.value = state.wireInput;
      ta.setAttribute('aria-label', 'JSON wire payload for PccWireGate0 audit');
      ta.addEventListener('change', () => {
        state.wireInput = ta.value;
        render();
      });
      arena.append(ta);

      const wireRes = auditWireJsonWasm(lrat, state.wireInput);
      const vr = el('div', 'ng-verdict-row');
      if (wireRes) {
        vr.append(
          el('span', `ng-badge ${wireRes.ok ? 'is-ok' : 'is-fail'}`, wireRes.ok ? 'PccWireGate0: CLEAN (0x0)' : `BLOCKED AT WIRE (0x${wireRes.flags.toString(16)})`)
        );
        const thmBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY PccWireGate0 (#verify/leanos_pcc_wire_gate_cic0)');
        thmBtn.type = 'button';
        thmBtn.addEventListener('click', () => opts.onVerifyProof?.(wireRes.theoremKey));
        vr.append(thmBtn);
        arena.append(vr);
        arena.append(
          el(
            'div',
            'ng-detail',
            `Audited in ${wireRes.elapsedUs.toFixed(1)} µs · Flags: ${wireRes.reasons.length ? wireRes.reasons.join(' + ') : 'NONE (canonical wire frame)'}`
          )
        );
      }
    } else {
      const actRow = el('div', 'ng-action-row');
      const runBtn = el('button', 'btn ng-lockstep-btn', state.arenaKernelRunning ? 'AUDITING IN kernel.wasm…' : 'AUDIT LIVE IN kernel.wasm WORKER');
      runBtn.type = 'button';
      runBtn.setAttribute('data-ng-tamper', 'run-ndjson');
      runBtn.addEventListener('click', () => {
        if (state.arenaKernelRunning) return;
        state.arenaKernelRunning = true;
        render();
        runNdjsonInKernelWorker(state.ndjsonInput, 'forged').then((res) => {
          if (destroyed) return;
          state.arenaKernelRunning = false;
          state.arenaKernelRes = res;
          render();
        });
      });
      const resetBtn = el('button', 'btn ng-preset-btn is-attack', 'LOAD FORGED Nat.add := 0 NDJSON');
      resetBtn.type = 'button';
      resetBtn.addEventListener('click', () => {
        state.ndjsonInput = FORGED_NAT_ADD_ZERO_NDJSON;
        state.arenaKernelRes = null;
        render();
      });
      actRow.append(runBtn, resetBtn);
      arena.append(actRow);

      const ta = document.createElement('textarea');
      ta.className = 'ng-tamper-input';
      ta.rows = 3;
      ta.value = state.ndjsonInput;
      ta.setAttribute('aria-label', 'lean4export 3.1.0 NDJSON closure payload');
      ta.addEventListener('change', () => {
        state.ndjsonInput = ta.value;
      });
      arena.append(ta);

      const vr = el('div', 'ng-verdict-row');
      if (state.arenaKernelRunning) {
        vr.append(el('span', 'ng-badge is-warn', 'RUNNING nanoda_lib 0.4.33 + ARITHMETIC GATE…'));
      } else if (state.arenaKernelRes) {
        const kr = state.arenaKernelRes;
        if (!kr.ran) {
          vr.append(el('span', 'ng-badge is-warn', 'KERNEL GATE: NOT CHECKED'));
        } else {
          vr.append(
            el('span', `ng-badge ${kr.ok ? 'is-ok' : 'is-fail'}`, kr.ok ? 'KERNEL ACCEPTED' : `KERNEL GATE: REJECTED (proves_target=${kr.provesTarget})`),
            el('span', 'ng-badge is-warn', `changed_builtins=[${kr.changedBuiltins.join(', ')}]`)
          );
        }
      } else {
        vr.append(el('span', 'ng-badge is-warn', 'CLICK "AUDIT LIVE IN kernel.wasm WORKER" TO EXECUTE'));
      }
      const thmBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY COMPILER0 (#verify/leanos_q411_pcbm_compiler_cic0)');
      thmBtn.type = 'button';
      thmBtn.addEventListener('click', () => opts.onVerifyProof?.('leanos_q411_pcbm_compiler_cic0'));
      vr.append(thmBtn);
      arena.append(vr);
      if (state.arenaKernelRes) {
        arena.append(
          el(
            'div',
            'ng-detail',
            `${state.arenaKernelRes.detail}\nWorker elapsed: ${state.arenaKernelRes.elapsedMs.toFixed(1)} ms${state.arenaKernelRes.ran ? ` · proves_target=${state.arenaKernelRes.provesTarget}` : ''}`
          )
        );
      }
    }
    card.append(arena);

    // --- Stage 4 (CI-5a): Multi-Hardware Class-C Empirical Split-K Matrix vs Class-A Proof Separation ---
    const empGrid = el('div', 'ng-emp-grid');
    empGrid.setAttribute('data-ng-section', 'class-c-empirical');

    const cPanel = el('div', 'ng-class-c-panel');
    const cHdr = el('div', 'ng-panel-hdr');
    cHdr.append(
      el('span', null, 'STAGE 4 · MULTI-HARDWARE EMPIRICAL SPLIT-K & BATCH-GEMM DRIFT'),
      el('span', 'ng-badge is-warn', 'CLASS-C EMPIRICAL · 0 KERNEL AUTHORITY')
    );
    cPanel.append(cHdr);

    if (state.empiricalDoc === undefined) {
      cPanel.append(el('div', 'ng-class-copy', 'Loading /splitk-empirical.json hardware measurements…'));
    } else if (!state.empiricalDoc || !Array.isArray(state.empiricalDoc.runs) || state.empiricalDoc.runs.length === 0) {
      cPanel.append(el('div', 'ng-class-copy', 'Empirical hardware matrix unavailable (/splitk-empirical.json not loaded). No synthetic figures shown.'));
    } else {
      cPanel.append(el('div', 'ng-class-copy', state.empiricalDoc.controller_fixture || 'Empirical Split-K & Batch-GEMM ULP measurements.'));
      const wrap = el('div', 'ng-emp-table-wrap');
      const tbl = el('table', 't-t ng-emp-table');
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      const heads = ['HARDWARE CLASS', 'DUFFING FP16 (K=2..8)', 'DUFFING BF16 (K=2..8)', 'BATCH B=1 vs B=256 (FP32)', '64-LANE FLIP', 'Q4.11 INT64'];
      for (const h of heads) {
        hr.append(el('th', null, h));
      }
      thead.append(hr);
      tbl.append(thead);

      const tbody = document.createElement('tbody');
      for (const run of state.empiricalDoc.runs) {
        const tr = document.createElement('tr');
        const mlp = run.duffing_width8_mlp || {};
        // The largest value, or undefined if a missing one could be larger than the zeros that are there.
        const worst = (values) => {
          const top = Math.max(0, ...values.filter(Number.isFinite));
          return top > 0 || values.every(Number.isFinite) ? top : undefined;
        };
        const maxOf = (series, key) => worst(['2', '4', '8'].map((k) => series?.[k]?.[key]));
        const cell = (ok, text) => (ok === undefined ? el('td', null, 'NOT MEASURED') : el('td', ok ? 'ng-emp-cell-ok' : 'ng-emp-cell-drift', text));
        const ulpCell = (ulp, drifted, total) => cell(ulp === undefined ? undefined : ulp === 0, `${ulp} ULP (${drifted ?? '?'}/${total ?? '?'})`);
        const mlpCell = (series) => ulpCell(maxOf(series, 'max_ulp'), maxOf(series, 'drifted_states'), series?.['2']?.total_states);
        const bg = run.batch_gemm_invariance?.fp32 || {};
        const b64 = run.boundary_64lane_probe || {};
        const flips = ['fp32', 'bf16', 'fp16'].flatMap((dt) => ['2', '4', '8'].map((k) => b64[dt]?.[k]?.argmax_flip));
        const anyFlip = flips.includes(true) || (flips.every((f) => f === false) ? false : undefined);
        const q411Ulp = maxOf(mlp.q411_int64, 'max_ulp');
        const q411Bg = worst([run.batch_gemm_invariance?.q411_int64?.b1_vs_b256_max_ulp]);

        tr.append(
          el('td', null, String(run.hardware_class || 'UNKNOWN')),
          mlpCell(mlp.fp16),
          mlpCell(mlp.bf16),
          ulpCell(worst([bg.b1_vs_b256_max_ulp]), bg.drifted_rows, bg.total_rows),
          cell(anyFlip === undefined ? undefined : !anyFlip, anyFlip ? 'YES (FP32/BF16)' : 'NO'),
          cell(
            q411Ulp > 0 || q411Bg > 0 ? false : q411Ulp === 0 && q411Bg === 0 ? true : undefined,
            `${q411Ulp ?? '?'} ULP · ${q411Bg ?? '?'} BATCH`
          )
        );
        [...tr.children].forEach((td, i) => { if (i) td.dataset.h = heads[i]; });
        tbody.append(tr);
      }
      tbl.append(tbody);
      wrap.append(tbl);
      cPanel.append(wrap);
    }
    empGrid.append(cPanel);

    const aPanel = el('div', 'ng-class-a-panel');
    const aHdr = el('div', 'ng-panel-hdr');
    aHdr.append(
      el('span', null, 'CLASS-A KERNEL-PROVED INVARIANT'),
      el('span', 'ng-badge is-ok', 'PURE CIC_0 · 0 AXIOMS')
    );
    aPanel.append(aHdr);
    aPanel.append(
      el(
        'div',
        'ng-class-copy',
        'Class-C empirical rows (left, amber) observe real ULP divergence on specific silicon and carry zero kernel authority. Class-A proofs (green) universally quantify over ALL partition counts K, ALL Q4.11 weights/states, and the tile’s 4-cycle schedule in pure CIC_0. They are about integers. A separate Lean proof connects them to the printed circuit of the tile.'
      )
    );
    const aLinks = el('div', 'ng-links');
    for (const [k, lbl] of [
      ['soc_q411_mac_tile_cic0', 'SOC-015 SPLIT-K PROOF'],
      ['simplex_envelope0_cic0', 'PP-0260 SIMPLEX PROOF'],
      ['leanos_q411_pcbm_compiler_cic0', 'COMPILER0 PROOF'],
    ]) {
      const b = el('button', 'btn btn-xs btn-verify', lbl);
      b.type = 'button';
      b.addEventListener('click', () => opts.onVerifyProof?.(k));
      aLinks.append(b);
    }
    aPanel.append(aLinks);
    empGrid.append(aPanel);
    card.append(empGrid);

    // --- Footer: <2,500-SLOC Multi-Kernel Quorum Meter ---
    const qBar = el('div', 'ng-quorum-bar');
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
      ['leanos_p61_rv64_mac', 'VERIFY PCA1 MAC'],
      ['leanos_q411_pcbm_compiler_cic0', 'VERIFY COMPILER0'],
    ]) {
      const b = el('button', 'btn btn-xs btn-verify', lbl);
      b.type = 'button';
      b.addEventListener('click', () => opts.onVerifyProof?.(k));
      links.append(b);
    }
    qBar.append(links);
    card.append(qBar);

    const label = hostEl.contains(inUse) && inUse.matches('input, textarea') ? inUse.getAttribute('aria-label') : null;
    if (label && [...card.querySelectorAll('input, textarea')].some((n) => n.getAttribute('aria-label') === label)) {
      replaceAround(hostEl.firstChild, card, inUse);
    } else {
      hostEl.replaceChildren(card);
    }
  }

  render();
  return {
    refresh: () => render(),
    destroy: () => {
      destroyed = true;
      hostEl.textContent = '';
    },
  };
}
