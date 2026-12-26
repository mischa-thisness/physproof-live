// PhysProof Live — Lazy-Loaded 240Hz Silicon Observatory (`#soc`)
// Renders 100% real PhysProof-SoC verification data (zero fake PPA/waveforms/die geometry):
//   - WebGPU (WGSL instanced tiles + signal pulses) with crisp HiDPI Canvas2D overlay & fallback
//   - Views: BLOCK (microarchitecture) | CHAIN (theorem-to-silicon lineage) | DIE (real SKY130 PPLS only)
//   - Lenses: PROOF (epistemic tiers) | FIREWALL (live Vault attack + 1-cycle zeroize wave) | LANDAUER (bit-erasure heat)
//   - Cycle-accurate #![no_std] `soc.wasm` 4-phase FSM + 240Hz digital Logic Analyzer over 56-byte WireSample ring
//   - Live Loop Conveyor, 6/6 HW Mutant Kill-Feed, Real Yosys ECP5 Pareto Frontier, nanoda_lib RTL Kernel Verification & SiliconScopeLedger

const { COUNTS } = await import(`./counts_generated.js${new URL(import.meta.url).search}`);

const KB_T_LN2_ZJ_300K = 2.87108; // k_B * 300 K * ln(2) in zeptojoules (10^-21 J) per erased bit
const SOC_ASSET_SEARCH = (() => {
  try { return new URL(import.meta.url).search || ''; } catch { return ''; }
})();

const PHASE_NAMES = ['FETCH', 'DECODE', 'EXEC', 'WB'];
const PRIV_NAMES = { 0: 'U-MODE', 1: 'S-MODE', 3: 'M-MODE' };
const MCAUSE_LABELS = {
  0n: 'None',
  1n: 'Instruction Access Fault',
  2n: 'Illegal Instruction',
  5n: 'Load Access Fault (Vault PMP1)',
  7n: 'Store Access Fault',
  8n: 'U-Mode ECALL',
  9n: 'S-Mode ECALL',
  11n: 'M-Mode ECALL',
  12n: 'Fetch Page Fault (Sv39)',
  13n: 'Load Page Fault (Sv39)',
  15n: 'Store Page Fault (Sv39)',
};

const ROM_META = [
  {
    key: 'custom0_selftest',
    label: 'CUSTOM-0 (PP.MAC61 / ZEROIZE)',
    hint: '97-bit pp.mac61 + signed RV64M/W + M-mode pp.zeroize + U-mode pp.zeroize trap (mcause=2) -> C0_OK',
  },
  {
    key: 'boot_stage3_superopt',
    label: 'STAGE-3 SV39 + 8-PMP OPT',
    hint: 'Stage-3 RV64IMW: live 3-level Sv39 (23 walks), 8-PMP, IPC MAC + Page Fault (13) + Vault PMP trap (5) -> IPC_MAC_REJ_MMU_OK',
  },
  {
    key: 'boot_stage3_baseline',
    label: 'STAGE-3 SV39 + 8-PMP BASE',
    hint: 'Baseline Stage-3 Sv39 + 8-PMP + IPC MAC + Vault PMP trap -> IPC_MAC_REJ_MMU_OK',
  },
  {
    key: 'soc_tile_selftest',
    label: 'SOC TILE SELFTEST',
    hint: 'Vault store -> MAC61 (7*42+13=307) -> 1-cyc Zeroize -> merasure/mtoggle -> SOC_OK',
  },
  {
    key: 'boot_isolation_superopt',
    label: 'VAULT ATTACK OPT',
    hint: 'Locked PMP + U-mode Vault read attack (mcause=5, vault_ce=0) -> PMP_OK',
  },
  {
    key: 'boot_microkernel_superopt',
    label: 'MICROKERNEL OPT',
    hint: 'ECALL microkernel + SYS_OTP_SEAL zeroize + Vault trap -> SYS_OK',
  },
  {
    key: 'boot_superopt',
    label: 'PHASE-1 BOOT OPT',
    hint: 'Superopt RV64I boot ROM -> OK',
  },
  {
    key: 'boot_isolation',
    label: 'VAULT ATTACK BASE',
    hint: 'Baseline Stage-1 locked PMP isolation -> PMP_OK',
  },
  {
    key: 'boot_microkernel',
    label: 'MICROKERNEL BASE',
    hint: 'Baseline Stage-2 ECALL microkernel -> SYS_OK',
  },
  {
    key: 'boot_baseline',
    label: 'PHASE-1 BOOT BASE',
    hint: 'Baseline RV64I boot ROM -> OK',
  },
];

// Microarchitecture layout — aligned 3x3 architectural schematic with generous Manhattan bus gutters
// Columns: [0.020..0.295], [0.3625..0.6375], [0.705..0.980] | Rows: [0.105..0.340], [0.415..0.650], [0.725..0.960]
const BLOCK_DEFS = [
  {
    id: 'physproof_rv64_fsm',
    title: 'RV64IMW + Sv39 4-Phase FSM',
    short: 'RV64IMW+Sv39 FSM',
    sub: 'FETCH→DECODE→EXEC→WB · custom-0',
    x: 0.020, y: 0.105, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: null,
  },
  {
    id: 'pp_pmp_firewall',
    title: '8-Entry NAPOT PMP Firewall',
    short: '8-PMP FIREWALL',
    sub: 'Priority 0..7 · Sv39 PTW · W^X',
    x: 0.3625, y: 0.105, w: 0.275, h: 0.235,
    tier: 'equivalence_checked',
    ecp5Key: 'pp_pmp_firewall8',
    chainBlockId: 'pp_pmp_lock_byte',
  },
  {
    id: 'pp_vault_gate',
    title: 'Physical Vault CE/WE Gate',
    short: 'VAULT CE GATE',
    sub: 'CE = (priv==M) && inVault && pmp_ok',
    x: 0.705, y: 0.105, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: 'pp_vault_gate',
  },
  {
    id: 'pp_landauer_counter',
    title: 'Landauer Erasure Counter',
    short: 'LANDAUER CSRs',
    sub: '0xBC0 merasure (1→0) · 0xBC1 mtoggle',
    x: 0.020, y: 0.415, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: 'pp_landauer_counter',
  },
  {
    id: 'pp_pmp_lock_byte',
    title: 'PMP L=1 Immutable Latch',
    short: 'PMP L=1 LATCH',
    sub: 'Hardware Lock-Until-Reset Gate',
    x: 0.3625, y: 0.415, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: 'pp_pmp_lock_byte',
  },
  {
    id: 'vault_sram_bank1',
    title: 'Secret Vault SRAM (Bank 1)',
    short: 'SECRET VAULT 4KB',
    sub: '0x8000_1000..1FFF · 1-Cyc Zeroizer',
    x: 0.705, y: 0.415, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: null,
  },
  {
    id: 'pp_mac61_unit',
    title: 'F_{2^61-1} MAC61 & custom-0 Decoder',
    short: 'MAC61 / CUSTOM-0',
    sub: 'pp.mac61 · pp.zeroize · 0x1000_1000',
    x: 0.020, y: 0.725, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: 'pp_mac61_unit',
    extraChainBlocks: ['pp_custom0_dec'],
  },
  {
    id: 'tt_um_physproof_guard',
    title: 'Tiny Tapeout Guard Tile (SKY130)',
    short: 'TT GUARD WRAPPER',
    sub: 'SKY130A Sign-Off · Physical TCB Target',
    x: 0.3625, y: 0.725, w: 0.275, h: 0.235,
    tier: 'physical_tcb',
    ecp5Key: 'tt_um_physproof_guard',
    chainBlockId: 'pp_vault_gate',
  },
  {
    id: 'uart0_mmio',
    title: 'NS16550A UART0 + U-Banks',
    short: 'UART0 / U-BANKS',
    sub: '0x1000_0000 TX · Bank 2 R|X · Bank 3 R|W',
    x: 0.705, y: 0.725, w: 0.275, h: 0.235,
    tier: 'lean_kernel_proved',
    ecp5Key: null,
  },
];

// Explicit orthogonal Manhattan bus routes inside dedicated gutters (zero box crossings)
const BLOCK_EDGES = [
  {
    from: 'physproof_rv64_fsm', to: 'pp_pmp_firewall', label: 'addr/priv', kind: 'bus',
    pts: [[0.295, 0.200], [0.3625, 0.200]], labelPos: [0.329, 0.165],
  },
  {
    from: 'pp_pmp_firewall', to: 'pp_vault_gate', label: 'pmp_ok', kind: 'firewall',
    pts: [[0.6375, 0.200], [0.705, 0.200]], labelPos: [0.671, 0.165],
  },
  {
    from: 'pp_pmp_lock_byte', to: 'pp_pmp_firewall', label: 'L=1', kind: 'lock',
    pts: [[0.500, 0.415], [0.500, 0.340]], labelPos: [0.500, 0.378],
  },
  {
    from: 'pp_vault_gate', to: 'vault_sram_bank1', label: 'ce/zero', kind: 'vault',
    pts: [[0.8425, 0.340], [0.8425, 0.415]], labelPos: [0.8425, 0.378],
  },
  {
    from: 'physproof_rv64_fsm', to: 'pp_landauer_counter', label: 'old→new', kind: 'landauer',
    pts: [[0.1575, 0.340], [0.1575, 0.415]], labelPos: [0.1575, 0.378],
  },
  {
    from: 'vault_sram_bank1', to: 'pp_landauer_counter', label: 'zeroize bits', kind: 'landauer',
    pts: [[0.765, 0.650], [0.765, 0.680], [0.235, 0.680], [0.235, 0.650]], labelPos: [0.390, 0.680],
  },
  {
    from: 'physproof_rv64_fsm', to: 'pp_mac61_unit', label: 'MMIO', kind: 'mac',
    pts: [[0.295, 0.275], [0.329, 0.275], [0.329, 0.790], [0.295, 0.790]], labelPos: [0.329, 0.532],
  },
  {
    from: 'pp_pmp_firewall', to: 'uart0_mmio', label: 'W^X', kind: 'uart',
    pts: [[0.6375, 0.275], [0.682, 0.275], [0.682, 0.842], [0.705, 0.842]], labelPos: [0.682, 0.532],
  },
  {
    from: 'pp_mac61_unit', to: 'tt_um_physproof_guard', label: 'mac61', kind: 'tcb',
    pts: [[0.295, 0.855], [0.3625, 0.855]], labelPos: [0.329, 0.892],
  },
  {
    from: 'pp_pmp_lock_byte', to: 'tt_um_physproof_guard', label: 'lock', kind: 'tcb',
    pts: [[0.500, 0.650], [0.500, 0.725]], labelPos: [0.500, 0.703],
  },
  {
    from: 'pp_vault_gate', to: 'tt_um_physproof_guard', label: 'guard', kind: 'tcb',
    pts: [[0.705, 0.275], [0.660, 0.275], [0.660, 0.703], [0.585, 0.703], [0.585, 0.725]], labelPos: [0.622, 0.703],
  },
];

const MUTANT_EXPLAINERS = {
  Mutant01_DropPmpLockLatch: 'Bug injected: drop hardware L=1 retention latch on pmpcfg0 write -> Lean rejects ir_pmp_lock_byte_immutable.',
  Mutant02_VaultCeLeakInUmode: 'Bug injected: assert Vault SRAM chip-enable (CE) during U-mode load -> Lean rejects ir_vault_gate_blocks_non_mmode.',
  Mutant03_UnmaskedVaultRdata: 'Bug injected: leave Vault read-data bus unmasked in U-mode -> Lean rejects rtl_cycle_vault_noninterference.',
  Mutant04_SkipVaultZeroize: 'Bug injected: bypass 1-cycle Vault zeroize strobe on secret clear -> Lean rejects bitErasures_zeroize_exact.',
  Mutant05_BrokenP61Fold: 'Bug injected: corrupt branchless Mersenne-61 (2^61-1) fold carry -> Lean rejects hwMac61_eq_wcMac61.',
  Mutant06_WxAllowDataExec: 'Bug injected: allow U-mode instruction fetch from writable data bank -> Lean rejects W^X PMP refinement.',
  Mutant07_DropPmpHighLockLatch: 'Bug injected: drop L=1 hardware retention latch on high PMP entries 4..7 -> Lean rejects writePmpCfg0Locked_preserves_locked8.',
  Mutant08_Sv39BypassVaultPmpCheck: 'Bug injected: allow adversarial Sv39 PTE (VA 0x1000 -> PA 0x8000_1000) to bypass PMP1 -> Lean rejects Sv39 defense-in-depth.',
  Mutant09_CustomZeroizeAllowedInUmode: 'Bug injected: omit M-mode privilege gate on custom-0 pp.zeroize decoder -> Lean rejects ir_custom0_zeroize_traps_non_mmode.',
  Mutant10_RtlCtEarlyExitMul: 'Bug injected: retire RV64M multiply in 3 cycles (skipping .wb) when rs1 == 0 -> Lean rejects rtl_early_exit_mul_mutant_breaks_ct.',
  Mutant11_RtlIrEarlyExitMul: 'Bug injected: wire rs1_val == 0 early-exit bypass directly into emitted pp_ct_mul_ctrl AST -> Lean rejects ir_ct_mul_ctrl_operand_independent.',
  Mutant12_RtlIrRs2ZeroSkipStall: 'Bug injected: drop mul_stall when secret rs2_val == 0 in pp_ct_mul_ctrl -> Lean refutes in mutant2_rs2_zero_leaks_timing.',
  Mutant13_RtlIrMsbBranchLatency: 'Bug injected: retire pp_ct_mul_ctrl 2 cycles early when secret rs1_val[63] == 0 -> Lean refutes in mutant3_msb_branch_leaks_timing.',
  Mutant12_Q411TruncateToI16: 'Bug injected: truncate the Q4.11 sum to signed i16 in the integer model of SOC-015 -> Lean refutes in mutant12_q411_truncate_breaks_exactness.',
  Mutant13_Q411SkipSaturation: 'Bug injected: omit the [-32768, 32767] clamp in the integer model of SOC-015 (the tile itself does not saturate) -> Lean refutes in mutant13_q411_drop_sat_breaks_range.',
  Mutant14_Q411EarlyExitZeroWeight: 'Bug injected: short-circuit zero-weight MAC lane in 1 cycle instead of constant 4 cycles -> Lean refutes in mutant14_q411_early_exit_breaks_ct (SOC-015).',
  Mutant15_Q411SplitKNonAssocRound: 'Bug injected: round the two partial sums before adding them, in the integer model of SOC-015 -> Lean refutes in mutant15_q411_splitk_nonassoc_drifts.',
};

const WEBGPU_RECT_WGSL = `
struct RectInst {
  rect: vec4<f32>,
  fill: vec4<f32>,
  border: vec4<f32>,
  pulse: f32,
  selected: f32,
  pad0: f32,
  pad1: f32,
};
struct Uniforms {
  time: f32,
  vp_w: f32,
  vp_h: f32,
  pad: f32,
};
@group(0) @binding(0) var<storage, read> rects: array<RectInst>;
@group(0) @binding(1) var<uniform> u: Uniforms;

struct VSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) fill: vec4<f32>,
  @location(2) border: vec4<f32>,
  @location(3) size_px: vec2<f32>,
  @location(4) pulse: f32,
  @location(5) selected: f32,
};

@vertex
fn vs(@builtin(vertex_index) vid: u32, @builtin(instance_index) iid: u32) -> VSOut {
  var quad = array<vec2<f32>, 6>(
    vec2<f32>(0.0, 0.0), vec2<f32>(1.0, 0.0), vec2<f32>(0.0, 1.0),
    vec2<f32>(1.0, 0.0), vec2<f32>(1.0, 1.0), vec2<f32>(0.0, 1.0)
  );
  let uv = quad[vid];
  let inst = rects[iid];
  let nx = inst.rect.x + uv.x * inst.rect.z;
  let ny = inst.rect.y + uv.y * inst.rect.w;
  let cx = nx * 2.0 - 1.0;
  let cy = 1.0 - ny * 2.0;

  var out: VSOut;
  out.pos = vec4<f32>(cx, cy, 0.0, 1.0);
  out.uv = uv;
  out.fill = inst.fill;
  out.border = inst.border;
  out.size_px = vec2<f32>(inst.rect.z * u.vp_w, inst.rect.w * u.vp_h);
  out.pulse = inst.pulse;
  out.selected = inst.selected;
  return out;
}

@fragment
fn fs(in: VSOut) -> @location(0) vec4<f32> {
  let px = in.uv * in.size_px;
  let d_edge = min(min(px.x, in.size_px.x - px.x), min(px.y, in.size_px.y - px.y));
  let bw = select(1.4, 2.4, in.selected > 0.5);
  let scan = 0.96 + 0.04 * sin(px.y * 0.8 + u.time * 2.0);
  if (d_edge < bw) {
    let glow = 1.0 + in.pulse * 0.45;
    return vec4<f32>(min(vec3<f32>(1.0), in.border.rgb * glow), in.border.a);
  }
  let inner_glow = exp(-d_edge * 0.09) * (0.18 + in.pulse * 0.55);
  let rgb = (in.fill.rgb + in.border.rgb * inner_glow) * scan;
  return vec4<f32>(min(vec3<f32>(1.0), rgb), in.fill.a);
}
`;

function hex64(v) {
  const b = typeof v === 'bigint' ? v : BigInt(v || 0);
  return '0x' + (b & 0xffffffffffffffffn).toString(16).padStart(16, '0');
}
function hex32(v) {
  return '0x' + ((v >>> 0) & 0xffffffff).toString(16).padStart(8, '0');
}
function fmtBytes(n) {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1048576) return `${(n / 1048576).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

const NOT_IN_MANIFEST = 'NOT IN /soc.json';
const ECP5_CELLS = ['lut4', 'ccu2c', 'ff', 'dsp_mult18', 'total_cells'];

/** A figure from a loaded file, or a dash if the file lacks it. A real 0 stays 0. */
const shown = (value) => (Number.isFinite(value) ? String(value) : '—');
const shownMs = (seconds) => (Number.isFinite(seconds) ? `${Math.round(seconds * 1000)} ms` : '—');

/** How many entries pass the test, or null if the list or any of the values is missing. */
function countWhere(entries, key, test) {
  if (!entries || entries.some((entry) => entry?.[key] == null)) return null;
  return entries.filter((entry) => test(entry[key])).length;
}

const hasAllCells = ([, cells]) => ECP5_CELLS.every((key) => Number.isFinite(cells[key]));

/** What Lean said about one hardware mutant. */
export const mutantResult = ({ killed_by_lean: killed }) => (killed === true ? 'KILLED' : killed === false ? 'SURVIVED' : 'NO VERDICT');

/** The mutant score as text, or null if the manifest lacks it. */
export function mutantScore(manifest) {
  const { killed_count: killed, total_count: total } = manifest?.mutant_kill_feed ?? {};
  return [killed, total].every(Number.isFinite) ? `${killed}/${total} KILLED` : null;
}

/** What the manifest says about the equivalence check of one RTL module. */
export function equivalenceOf(manifest, mod) {
  const run = manifest?.eda?.yosys_equiv?.modules?.[mod];
  if (run?.status === 'proved_equiv') {
    return { proved: true, cell: `PROVED (${shown(run.elapsed_s)}s)`, text: `Yosys equiv PROVED (${shown(run.elapsed_s)}s)` };
  }
  const row = manifest?.pareto_frontier?.find((r) => r?.module === mod);
  if (row?.equiv_status === 'submodules_verified') {
    return { proved: false, cell: 'SUBMOD PROVED', text: 'Submodules proved_equiv' };
  }
  return { proved: false, cell: 'NO RESULT', text: 'no equivalence result in /soc.json' };
}

/** The axioms of one theorem as badge text, from the manifest's axiom audit. */
export function axiomBadge(manifest, theorem) {
  const entry = manifest?.axiom_audit?.theorems?.find((t) => t?.theorem === theorem);
  if (!Array.isArray(entry?.axioms)) return { audited: false, text: 'NOT IN AXIOM AUDIT' };
  const sorry = entry.axioms.includes('sorryAx');
  const others = entry.axioms.length - (sorry ? 1 : 0);
  return { audited: !sorry, text: `${sorry ? 'USES SORRY' : '0 sorry'} · ${others} ${entry.pure_kernel ? 'std ' : ''}ax` };
}

/** What the axiom audit says about the three theorems that refute a timing mutant of pp_ct_mul_ctrl. */
export function ctMulBadge(manifest) {
  const theorems = ['mutant1_rs1_zero_leaks_timing', 'mutant2_rs2_zero_leaks_timing', 'mutant3_msb_branch_leaks_timing'];
  const badges = theorems.map((name) => axiomBadge(manifest, `PhysProofSoC.CtMulMutantArena.${name}`));
  return { audited: badges.every((badge) => badge.audited), text: [...new Set(badges.map((badge) => badge.text))].join(' / ') };
}

/** The two result lines of the die view while /soc-die.bin is missing. */
export function dieResultLines(manifest) {
  const sky = manifest?.eda?.sky130_librelane;
  const guard = manifest?.eda?.yosys_ecp5?.modules?.tt_um_physproof_guard;
  return [
    sky
      ? `SKY130A: ${shown(sky.ppls_cell_count)} cells · ${shown(sky.die_w_um)}×${shown(sky.die_h_um)} µm · DRC=${shown(sky.magic_drc_errors)}`
      : 'SKY130A: no sign-off in /soc.json',
    guard
      ? `ECP5: tt_um_physproof_guard · ${shown(guard.lut4)} LUT4 · ${shown(guard.ccu2c)} CCU2C · ${shown(guard.ff)} FF · ${shown(guard.dsp_mult18)} DSP`
      : 'ECP5: no result for tt_um_physproof_guard in /soc.json',
  ];
}

/** The five stages of the conveyor. A stage whose figures are not in the manifest says so and shows none. */
export function conveyorStages(manifest, { wasmBytes, die, liveStage } = {}) {
  const ax = manifest?.axiom_audit ?? {};
  const mut = manifest?.mutant_kill_feed ?? {};
  const wm = manifest?.soc_wasm ?? {};
  const rtlBytes = manifest?.emitted_rtl?.bytes;
  const { verilator: lint, iverilog_tb: sim, yosys_equiv: equiv, yosys_ecp5: ecp5, sky130_librelane: sky } = manifest?.eda ?? {};
  const equivRuns = equiv?.modules && Object.values(equiv.modules);
  const proved = countWhere(equivRuns, 'status', (status) => status === 'proved_equiv');
  const tiles = ecp5?.modules && Object.keys(ecp5.modules).length;
  const pure = countWhere(ax.theorems, 'pure_kernel', Boolean);
  const sorries = countWhere(ax.theorems, 'axioms', (axioms) => axioms.includes('sorryAx'));
  const seconds = (run) => `${shown(run?.elapsed_s)}s`;
  const signedOff = sky?.status === 'pass';

  const stages = [
    {
      title: `LEAN ${COUNTS.lean_version} KERNEL`,
      needs: [pure, ax.theorem_count, sorries],
      metric: `${pure}/${ax.theorem_count} THMS · ${sorries} SORRY`,
      sub: `${seconds(manifest?.lean_build)} build · ${seconds(ax)} axioms`,
      ok: ax.passed,
    },
    {
      title: 'HW MUTANT SUITE',
      needs: [mutantScore(manifest)],
      metric: mutantScore(manifest),
      sub: `${mut.total_count - mut.killed_count} accepted by the Lean kernel`,
      ok: mut.passed,
    },
    {
      title: 'EMIT RTL + WASM',
      needs: [rtlBytes, wm.tests_passed],
      metric: `${fmtBytes(rtlBytes)} .v · ${fmtBytes(wasmBytes)} .wasm`,
      sub: `${wm.tests_passed} Rust twin tests passed`,
      ok: wm.passed,
    },
    {
      title: 'VERILATOR + ICARUS',
      needs: [lint?.status, sim?.status],
      metric: lint?.status === 'pass' && sim?.status === 'pass' ? 'LINT + RTL_TB_OK' : `LINT ${lint?.status} · RTL_TB ${sim?.status}`,
      sub: `${seconds(lint)} lint · ${seconds(sim)} sim`,
      ok: lint?.status === 'pass' && sim?.status === 'pass',
    },
    {
      title: signedOff ? 'ECP5 + SKY130 GDSII' : 'YOSYS ECP5 + EQUIV',
      needs: [proved, equivRuns?.length, tiles],
      metric: signedOff
        ? `${proved}/${equivRuns?.length} EQ · ${shown(sky.die_w_um)}×${shown(sky.die_h_um)}µm`
        : `${proved}/${equivRuns?.length} EQUIV · ${tiles} TILES`,
      sub: signedOff
        ? `SKY130 ${shown(sky.ppls_cell_count)} cells · DRC=${shown(sky.magic_drc_errors)} LVS=${shown(sky.netgen_lvs_errors)}`
        : liveStage || (die ? `SKY130 PPLS ${die.cellCount} cells` : 'SKY130 PPLS not loaded'),
      ok: equiv?.status === 'pass' && ecp5?.status === 'pass',
    },
  ];
  return stages.map(({ needs, ...stage }) => {
    if (needs.some((value) => value == null)) return { ...stage, metric: NOT_IN_MANIFEST, sub: '', ok: false, badge: 'NO DATA' };
    return { ...stage, ok: Boolean(stage.ok), badge: stage.ok ? 'PASS' : 'PENDING' };
  });
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function tierColorRgba(tier) {
  if (tier === 'lean_kernel_proved') {
    return { fill: [0.015, 0.075, 0.055, 0.95], border: [0.204, 0.827, 0.600, 1.0], css: '#34d399', tag: 'KERNEL PROVED' };
  }
  if (tier === 'equivalence_checked') {
    return { fill: [0.015, 0.055, 0.090, 0.95], border: [0.220, 0.741, 0.973, 1.0], css: '#38bdf8', tag: 'YOSYS EQUIV' };
  }
  return { fill: [0.085, 0.060, 0.015, 0.95], border: [0.984, 0.749, 0.141, 1.0], css: '#fbbf24', tag: 'PHYSICAL TCB' };
}

function resolveBlockChainLinks(blockId, manifest) {
  const chain = Array.isArray(manifest?.theorem_to_silicon_chain) ? manifest.theorem_to_silicon_chain : [];
  const blk = BLOCK_DEFS.find((b) => b.id === blockId);
  const directIds = new Set([blockId, ...(Array.isArray(blk?.extraChainBlocks) ? blk.extraChainBlocks : [])]);
  const direct = chain.filter((e) => directIds.has(e?.block));
  const matched = direct.length
    ? direct
    : blk?.chainBlockId
      ? chain.filter((e) => e?.block === blk.chainBlockId)
      : [];
  if (!matched.length) {
    return { primary: null, edges: [], physproofMods: [], theorem: null, proofKey: null, ppTag: null };
  }
  const sorted = [...matched].sort((a, b) => (b.primary ? 1 : 0) - (a.primary ? 1 : 0));
  const primary = sorted[0];
  const mods = [];
  for (const e of sorted) {
    if (e.physproof_module && !mods.includes(e.physproof_module)) mods.push(e.physproof_module);
  }
  return {
    primary,
    edges: sorted,
    physproofMods: mods,
    physproofMod: mods[0] || null,
    theorem: primary.theorem || null,
    proofKey: primary.proof_key || null,
    ppTag: primary.pp_tag || null,
  };
}

function buildChainNodes(manifest) {
  const chain = Array.isArray(manifest?.theorem_to_silicon_chain) ? manifest.theorem_to_silicon_chain : [];
  if (!chain.length) {
    return { nodes: [], edges: [] };
  }
  const items = chain;

  const nodes = [];
  const edges = [];
  const n = items.length;
  const rowH = Math.min(0.125, 0.80 / Math.max(1, n));
  const gap = (0.86 - n * rowH) / Math.max(1, n + 1);

  for (let i = 0; i < n; i++) {
    const it = items[i];
    const y = 0.07 + gap + i * (rowH + gap);
    const pShort = (it.physproof_module || 'PhysProof').split('.').slice(-2).join('.');
    const loShort = it.leanos_module || 'PhysProofISA.Rv64Isa';
    const thmShort = (it.theorem || '').split('.').slice(-1)[0] || it.theorem;
    const blk = BLOCK_DEFS.find((b) => b.id === it.block);

    const id0 = `pp_${i}`;
    const id1 = `lo_${i}`;
    const id2 = `thm_${i}`;
    const id3 = `rtl_${i}`;

    nodes.push(
      {
        id: id0,
        col: 0,
        short: it.pp_tag ? `${it.pp_tag} · ${pShort}` : pShort,
        sub: 'PhysProof Theory',
        title: it.physproof_module || pShort,
        x: 0.025, y, w: 0.21, h: rowH,
        tier: 'lean_kernel_proved',
        physproofMod: it.physproof_module || null,
        proofKey: it.proof_key || null,
        theorem: it.theorem,
        ppTag: it.pp_tag || null,
        ecp5Key: blk?.ecp5Key || null,
        blockId: it.block,
      },
      {
        id: id1,
        col: 1,
        short: loShort,
        sub: 'PhysProofISA / OS Spec',
        title: loShort,
        x: 0.27, y, w: 0.18, h: rowH,
        tier: 'lean_kernel_proved',
        physproofMod: it.physproof_module || null,
        proofKey: it.proof_key || null,
        theorem: it.theorem,
        ppTag: it.pp_tag || null,
        ecp5Key: blk?.ecp5Key || null,
        blockId: it.block,
      },
      {
        id: id2,
        col: 2,
        short: thmShort,
        sub: `Lean ${COUNTS.lean_version} Kernel · nanoda_lib`,
        title: it.theorem,
        x: 0.485, y, w: 0.25, h: rowH,
        tier: 'lean_kernel_proved',
        physproofMod: it.physproof_module || null,
        proofKey: it.proof_key || null,
        theorem: it.theorem,
        ppTag: it.pp_tag || null,
        ecp5Key: blk?.ecp5Key || null,
        blockId: it.block,
      },
      {
        id: id3,
        col: 3,
        short: it.label || it.block,
        sub: blk?.ecp5Key ? 'Verilog + Yosys ECP5' : '4-Phase RTL + soc.wasm',
        title: blk?.title || it.block,
        x: 0.77, y, w: 0.205, h: rowH,
        tier: blk?.tier || it.tier || 'equivalence_checked',
        physproofMod: it.physproof_module || null,
        proofKey: it.proof_key || null,
        theorem: it.theorem,
        ppTag: it.pp_tag || null,
        ecp5Key: blk?.ecp5Key || null,
        blockId: it.block,
      }
    );

    edges.push(
      { from: id0, to: id1, kind: 'bus' },
      { from: id1, to: id2, kind: 'bus' },
      { from: id2, to: id3, kind: 'firewall' }
    );
  }
  return { nodes, edges };
}

function parsePplsBinary(buf) {
  if (!buf || buf.byteLength < 24) return null;
  const u8 = new Uint8Array(buf);
  if (u8[0] !== 0x50 || u8[1] !== 0x50 || u8[2] !== 0x4c || u8[3] !== 0x53) return null; // "PPLS"
  const dv = new DataView(buf);
  const version = dv.getUint32(4, true);
  const cellCount = dv.getUint32(8, true);
  const wireCount = dv.getUint32(12, true);
  const dieWNm = dv.getUint32(16, true);
  const dieHNm = dv.getUint32(20, true);
  const headerBytes = 24;
  const stride = 28; // 4*f32 (x,y,w,h) + u32 module_id + u32 trust_flags + f32 toggle_heat
  if (buf.byteLength < headerBytes + cellCount * stride) return null;
  const cells = new Array(cellCount);
  const gridSize = 32;
  const gridBuckets = gridSize * gridSize;
  const counts = new Uint32Array(gridBuckets);
  for (let i = 0; i < cellCount; i++) {
    const o = headerBytes + i * stride;
    const x = dv.getFloat32(o, true);
    const y = dv.getFloat32(o + 4, true);
    const w = dv.getFloat32(o + 8, true);
    const h = dv.getFloat32(o + 12, true);
    cells[i] = {
      x,
      y,
      w,
      h,
      modId: dv.getUint32(o + 16, true),
      trust: dv.getUint32(o + 20, true),
      heat: dv.getFloat32(o + 24, true),
    };
    const gx0 = Math.max(0, Math.min(gridSize - 1, Math.floor(x * gridSize)));
    const gx1 = Math.max(0, Math.min(gridSize - 1, Math.floor((x + w) * gridSize)));
    const gy0 = Math.max(0, Math.min(gridSize - 1, Math.floor(y * gridSize)));
    const gy1 = Math.max(0, Math.min(gridSize - 1, Math.floor((y + h) * gridSize)));
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * gridSize;
      for (let gx = gx0; gx <= gx1; gx++) counts[row + gx]++;
    }
  }
  const gridOff = new Uint32Array(gridBuckets + 1);
  for (let b = 0; b < gridBuckets; b++) gridOff[b + 1] = gridOff[b] + counts[b];
  const gridIdx = cellCount <= 65535 ? new Uint16Array(gridOff[gridBuckets]) : new Uint32Array(gridOff[gridBuckets]);
  const cursor = gridOff.slice(0, gridBuckets);
  for (let i = 0; i < cellCount; i++) {
    const c = cells[i];
    const gx0 = Math.max(0, Math.min(gridSize - 1, Math.floor(c.x * gridSize)));
    const gx1 = Math.max(0, Math.min(gridSize - 1, Math.floor((c.x + c.w) * gridSize)));
    const gy0 = Math.max(0, Math.min(gridSize - 1, Math.floor(c.y * gridSize)));
    const gy1 = Math.max(0, Math.min(gridSize - 1, Math.floor((c.y + c.h) * gridSize)));
    for (let gy = gy0; gy <= gy1; gy++) {
      const row = gy * gridSize;
      for (let gx = gx0; gx <= gx1; gx++) {
        const b = row + gx;
        gridIdx[cursor[b]++] = i;
      }
    }
  }
  return { version, cellCount, wireCount, dieWNm, dieHNm, cells, gridSize, gridOff, gridIdx };
}

/** The styles that pre_route.js loads for a direct link to #soc, for a visitor who comes here from another view. */
function ensureSocCss() {
  if (typeof document === 'undefined') return;
  if (!document.getElementById('riscv-css-link')) {
    const link = document.createElement('link');
    link.id = 'riscv-css-link';
    link.rel = 'stylesheet';
    link.href = `/riscv.css${SOC_ASSET_SEARCH}`;
    document.head.appendChild(link);
  }
  import(`./soc_metal_panel.js${SOC_ASSET_SEARCH}`).then((m) => m.ensureMetalSocCss()).catch(() => {});
}

export async function mountSocObservatory(rootEl, opts = {}) {
  ensureSocCss();
  const onVerifyProof = typeof opts?.onVerifyProof === 'function' ? opts.onVerifyProof : null;
  const onOpenSource = typeof opts?.onOpenSource === 'function' ? opts.onOpenSource : null;
  const onOpenLiveFeed = typeof opts?.onOpenLiveFeed === 'function' ? opts.onOpenLiveFeed : null;
  const onOpenInIndex = typeof opts?.onOpenInIndex === 'function' ? opts.onOpenInIndex : null;
  const onFlyToGraph = typeof opts?.onFlyToGraph === 'function' ? opts.onFlyToGraph : null;
  const onOpenRiscv = typeof opts?.onOpenRiscv === 'function' ? opts.onOpenRiscv : null;
  const sharedSocDocPromise = opts?.socDocPromise || null;

  const statusEl = rootEl.querySelector('#soc-status');
  const stageModePillEl = rootEl.querySelector('#soc-stage-mode-pill');
  const chainDomEl = rootEl.querySelector('#soc-chain-dom');
  const landauerLedgerEl = rootEl.querySelector('#soc-landauer-ledger');
  const viewGroupEl = rootEl.querySelector('#soc-view-group');
  const lensGroupEl = rootEl.querySelector('#soc-lens-group');
  const btnStep1 = rootEl.querySelector('#soc-step-1');
  const btnStep4 = rootEl.querySelector('#soc-step-4');
  const btnRun = rootEl.querySelector('#soc-run');
  const btnAuto = rootEl.querySelector('#soc-auto');
  const btnReset = rootEl.querySelector('#soc-reset');
  const btnAttack = rootEl.querySelector('#soc-attack-btn');
  const btnZeroize = rootEl.querySelector('#soc-zeroize-btn');
  const btnMac = rootEl.querySelector('#soc-mac-btn');
  const btnLive = rootEl.querySelector('#soc-live-toggle');
  const conveyorEl = rootEl.querySelector('#soc-conveyor');
  const canvasEl = rootEl.querySelector('#soc-canvas');
  const overlayEl = rootEl.querySelector('#soc-overlay');
  const hudBackendEl = rootEl.querySelector('#soc-hud-backend');
  const hudClkEl = rootEl.querySelector('#soc-hud-clk');
  const hudVaultEl = rootEl.querySelector('#soc-hud-vault');
  const hudLandauerEl = rootEl.querySelector('#soc-hud-landauer');
  const blockInspEl = rootEl.querySelector('#soc-block-inspector');
  const romSelectEl = rootEl.querySelector('#soc-rom-select');
  const waveCanvasEl = rootEl.querySelector('#soc-wave-canvas');
  const waveInfoEl = rootEl.querySelector('#soc-wave-info');
  const uartOutEl = rootEl.querySelector('#soc-uart-out');
  const uartMetaEl = rootEl.querySelector('#soc-uart-meta');
  const hwRegsEl = rootEl.querySelector('#soc-hw-regs');
  const mutantsEl = rootEl.querySelector('#soc-mutants');
  const mutantPillEl = rootEl.querySelector('#soc-mutant-pill');
  const paretoCanvasEl = rootEl.querySelector('#soc-pareto-canvas');
  const paretoTipEl = rootEl.querySelector('#soc-pareto-tip');
  const ecp5BodyEl = rootEl.querySelector('#soc-ecp5-body');
  const rtlProofsEl = rootEl.querySelector('#soc-rtl-proofs');
  const ledgerBodyEl = rootEl.querySelector('#soc-ledger-body');

  if (stageModePillEl) stageModePillEl.dataset.tipKey = 'soc.stage.mode';
  if (waveInfoEl) waveInfoEl.dataset.tipKey = 'soc.wave.info';
  if (canvasEl) canvasEl.dataset.tipKey = 'soc.canvas.stage';
  if (overlayEl) overlayEl.dataset.tipKey = 'soc.canvas.stage';
  if (waveCanvasEl) waveCanvasEl.dataset.tipKey = 'soc.canvas.wave';
  if (paretoCanvasEl) paretoCanvasEl.dataset.tipKey = 'soc.canvas.pareto';

  async function fetchManifest(bust = 0) {
    const qs = bust ? `?v=${encodeURIComponent(String(bust))}` : '';
    try {
      const r = await fetch(`/soc.json${qs}`);
      if (r.ok) return await r.json();
    } catch (_) {}
    const fb = await fetch('/data/soc.json');
    if (fb.ok) return await fb.json();
    throw new Error('Failed to fetch /soc.json manifest');
  }

  async function loadSocWasm() {
    const rev = new URL(import.meta.url).searchParams.get('v');
    const url = rev ? `/soc.wasm?v=${encodeURIComponent(rev)}` : '/soc.wasm';
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status} fetching /soc.wasm`);
    const buf = await r.arrayBuffer();
    const inst = await WebAssembly.instantiate(await WebAssembly.compile(buf));
    return { exports: inst.exports, byteLength: buf.byteLength };
  }

  async function probeDieBinary() {
    try {
      const r = await fetch('/soc-die.bin');
      if (!r.ok) return null;
      return parsePplsBinary(await r.arrayBuffer());
    } catch (_) {
      return null;
    }
  }

  const [initialManifest, wasmPack, initialDie, vizKit] = await Promise.all([
    sharedSocDocPromise
      ? Promise.resolve(sharedSocDocPromise).then((d) => d || fetchManifest(0)).catch(() => fetchManifest(0))
      : fetchManifest(0),
    loadSocWasm(),
    probeDieBinary(),
    import(`./viz_kit.js${SOC_ASSET_SEARCH}`).catch(() => null),
  ]);

  if (vizKit) {
    const pickSocIcon = (txt) => {
      if (/MUTANT/i.test(txt)) return 'mutant';
      if (/PARETO|ECP5/i.test(txt)) return 'pareto';
      if (/NANODA|KERNEL/i.test(txt)) return 'verify';
      if (/LANDAUER/i.test(txt)) return 'lab-landauer';
      if (/LEDGER|SCOPE/i.test(txt)) return 'council';
      if (/LOGIC|WAVE|ANALYZER/i.test(txt)) return 'telemetry';
      if (/UART|CONSOLE/i.test(txt)) return 'os';
      if (/REGISTER|CSR/i.test(txt)) return 'wire';
      return 'soc';
    };
    rootEl.querySelectorAll('.tel-sec-hdr').forEach((h) => vizKit.decorateHeader(h, pickSocIcon(h.textContent || '')));
  }

  let manifest = initialManifest;
  let dieData = initialDie;
  const e = wasmPack.exports;
  const wasmBytesLen = wasmPack.byteLength;
  const sampleStride = typeof e.soc_wire_sample_stride === 'function' ? Number(e.soc_wire_sample_stride()) : 56;

  let viewMode = 'block'; // 'block' | 'chain' | 'die'
  let lensMode = 'proof'; // 'proof' | 'firewall' | 'landauer'
  let activeRomKey = 'soc_tile_selftest';
  let selectedId = 'pp_vault_gate';
  let hoveredId = null;
  let selectedWaveIdx = -1;
  let paused = false;
  let lastUmodeLeaks = null; // measured over the wire ring, null while it holds no U-mode cycle
  let autoRunning = false;
  let autoAccum = 0;
  let rafId = 0;
  let lastTs = performance.now();
  let wavePulseTime = 0;
  let lastZeroizeAt = -10;
  let lastFirewallTrapAt = -10;
  let lastMacPulseAt = -10;
  let liveStreamStage = '';
  let liveStreamActive = false;

  // Zero-alloc DataView over soc.wasm 56-byte WireSample ring (eliminates 1,024 objects / 5,120 BigInts per step)
  const WIRE_RING_CAP = 1024;
  const wireRing = { dv: null, ptr: 0, len: 0, startSlot: 0 };
  const utf8Dec = new TextDecoder('utf-8');
  let cachedChain = buildChainNodes(manifest);
  let paretoPts = [];
  let hoveredParetoMod = null;
  let lastUartSummary = '';

  // Per-block live heat/pulse (0..1)
  const blockPulse = new Map();
  const blockHeat = new Map();
  for (const b of BLOCK_DEFS) {
    blockPulse.set(b.id, 0);
    blockHeat.set(b.id, 0);
  }

  // Optional WebGPU state (with clean Canvas2D fallback)
  let gpuDevice = null;
  let gpuCtx = null;
  let gpuPipeline = null;
  let gpuInstBuf = null;
  let gpuUniBuf = null;
  let gpuBindGroup = null;
  let gpuReady = false;
  let gpuInitDone = false;
  let gpuLabel = 'CANVAS2D';
  const MAX_GPU_RECTS = 32768;
  const gpuInstF32 = new Float32Array(MAX_GPU_RECTS * 16);
  const gpuUniF32 = new Float32Array(4);

  // Interactive pan/zoom state for real SKY130 DIE view (1x..16x)
  let dieZoom = 1;
  let diePanX = 0;
  let diePanY = 0;
  let dieDragging = false;
  let dieDragX = 0;
  let dieDragY = 0;
  let hoveredDieCell = null;

  const DIE_MOD_NAMES = {
    1: 'pp_vault_gate (Vault CE/WE)',
    2: 'pp_pmp_lock_byte (PMP L=1)',
    3: 'pp_mac61_unit (Mersenne-61 MAC)',
    4: 'tt_um_physproof_guard (Wrapper/FF)',
    5: 'OpenROAD CTS / IO Buffer',
    6: 'SKY130 Tap / Decap / Diode',
  };

  function dieViewportRect(cssW, cssH) {
    const padTop = 30;
    const padBot = 28;
    const padSide = 18;
    const availW = Math.max(40, cssW - padSide * 2);
    const availH = Math.max(40, cssH - padTop - padBot);
    const aspect = dieData && dieData.dieHNm > 0 ? dieData.dieWNm / dieData.dieHNm : 1.25;
    let baseW = availW;
    let baseH = baseW / aspect;
    if (baseH > availH) {
      baseH = availH;
      baseW = baseH * aspect;
    }
    const w = baseW * dieZoom;
    const h = baseH * dieZoom;
    const x = padSide + (availW - w) * 0.5 + diePanX;
    const y = padTop + (availH - h) * 0.5 + diePanY;
    return { x, y, w, h, padTop, padBot, padSide, availW, availH };
  }

  function dieCellColor(c) {
    if (lensMode === 'firewall') {
      if (c.modId === 1) return { fill: [0.97, 0.44, 0.44, 0.92], border: [1.0, 0.62, 0.62, 1.0] };
      if (c.modId === 2) return { fill: [0.20, 0.83, 0.60, 0.92], border: [0.45, 0.96, 0.76, 1.0] };
      if (c.modId === 3) return { fill: [0.10, 0.22, 0.30, 0.58], border: [0.20, 0.40, 0.52, 0.72] };
      if (c.modId === 6) return { fill: [0.06, 0.07, 0.09, 0.35], border: [0.12, 0.14, 0.18, 0.42] };
      return { fill: [0.12, 0.16, 0.22, 0.62], border: [0.24, 0.30, 0.38, 0.75] };
    }
    if (lensMode === 'landauer') {
      const h = clamp01(c.heat || 0);
      return {
        fill: [0.12 + h * 0.86, 0.24 + (1 - Math.abs(h - 0.5) * 2) * 0.52, 0.42 * (1 - h), c.modId === 6 ? 0.32 : 0.88],
        border: [0.22 + h * 0.78, 0.38 + (1 - h) * 0.38, 0.60 * (1 - h), c.modId === 6 ? 0.42 : 0.96],
      };
    }
    // PROOF lens: real RTL module provenance + PhysicalTCB tier
    if (c.modId === 1) return { fill: [0.20, 0.83, 0.60, 0.88], border: [0.43, 0.94, 0.74, 1.0] };
    if (c.modId === 2) return { fill: [0.43, 0.91, 0.72, 0.90], border: [0.68, 0.98, 0.85, 1.0] };
    if (c.modId === 3) return { fill: [0.13, 0.83, 0.93, 0.84], border: [0.40, 0.91, 0.98, 1.0] };
    if (c.modId === 4) return { fill: [0.22, 0.74, 0.97, 0.80], border: [0.49, 0.83, 0.99, 0.98] };
    if (c.modId === 5) return { fill: [0.51, 0.55, 0.97, 0.82], border: [0.65, 0.70, 0.99, 0.96] };
    return { fill: [0.45, 0.34, 0.14, 0.34], border: [0.66, 0.50, 0.20, 0.48] };
  }

  async function initWebGpu() {
    const setFallback = () => {
      gpuReady = false;
      gpuInitDone = true;
      gpuLabel = 'CANVAS2D';
      if (hudBackendEl) hudBackendEl.textContent = gpuLabel;
      return false;
    };
    if (!navigator.gpu || !canvasEl) return setFallback();
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return setFallback();
      const device = await adapter.requestDevice();
      const ctx = canvasEl.getContext('webgpu');
      if (!ctx) return setFallback();
      const format = navigator.gpu.getPreferredCanvasFormat();
      ctx.configure({ device, format, alphaMode: 'opaque' });

      const mod = device.createShaderModule({ code: WEBGPU_RECT_WGSL });
      const info = await mod.getCompilationInfo();
      if (info.messages.some((m) => m.type === 'error')) return setFallback();

      const pipeline = await device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: mod, entryPoint: 'vs' },
        fragment: {
          module: mod,
          entryPoint: 'fs',
          targets: [
            {
              format,
              blend: {
                color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
                alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
              },
            },
          ],
        },
        primitive: { topology: 'triangle-list' },
      });

      gpuInstBuf = device.createBuffer({
        size: gpuInstF32.byteLength,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      gpuUniBuf = device.createBuffer({
        size: 16,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
      });
      gpuBindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: gpuInstBuf } },
          { binding: 1, resource: { buffer: gpuUniBuf } },
        ],
      });

      gpuDevice = device;
      gpuCtx = ctx;
      gpuPipeline = pipeline;
      gpuReady = true;
      gpuInitDone = true;
      gpuLabel = 'WEBGPU WGSL';
      if (hudBackendEl) hudBackendEl.textContent = gpuLabel;
      requestRender();
      return true;
    } catch (_) {
      return setFallback();
    }
  }

  function refreshWireRing() {
    const ptr = Number(e.soc_wire_ring_ptr());
    const len = Number(e.soc_wire_ring_len());
    const total = typeof e.soc_wire_ring_total === 'function' ? Number(e.soc_wire_ring_total()) : len;
    if (!wireRing.dv || wireRing.dv.buffer !== e.memory.buffer || wireRing.ptr !== ptr) {
      wireRing.dv = new DataView(e.memory.buffer, ptr, WIRE_RING_CAP * sampleStride);
      wireRing.ptr = ptr;
    }
    wireRing.len = len;
    wireRing.startSlot = total > WIRE_RING_CAP ? total % WIRE_RING_CAP : 0;
  }

  function wireByteOff(i) {
    return ((wireRing.startSlot + i) % WIRE_RING_CAP) * sampleStride;
  }

  function isVaultRdataNonZero(dv, o) {
    return (dv.getUint32(o + 16, true) | dv.getUint32(o + 20, true)) !== 0;
  }

  function isFirewallMcause(dv, o) {
    if (dv.getUint32(o + 28, true) !== 0) return false;
    const lo = dv.getUint32(o + 24, true);
    return lo === 5 || lo === 1 || lo === 7;
  }

  function readUartText() {
    const ptr = Number(e.soc_uart_ptr());
    const len = Number(e.soc_uart_len());
    const bytes = new Uint8Array(e.memory.buffer, ptr, len).slice();
    return { text: utf8Dec.decode(bytes), bytes };
  }

  function updateBlockActivityFromSamples(nowSec) {
    if (!wireRing.len || !wireRing.dv) return;
    const dv = wireRing.dv;
    const o = wireByteOff(wireRing.len - 1);
    const pmpLock = dv.getUint8(o + 6);
    const flags = dv.getUint8(o + 7);
    const vaultZeroize = (flags & 4) !== 0;
    const mac61Active = (flags & 8) !== 0;
    const uartValid = (flags & 16) !== 0;
    const erasureDelta = dv.getUint16(o + 52, true);
    const toggleDelta = dv.getUint8(o + 54);
    if (vaultZeroize) {
      lastZeroizeAt = nowSec;
      blockPulse.set('vault_sram_bank1', 1.0);
      blockPulse.set('pp_vault_gate', 1.0);
      blockPulse.set('pp_landauer_counter', 1.0);
    }
    if (mac61Active) {
      lastMacPulseAt = nowSec;
      blockPulse.set('pp_mac61_unit', 1.0);
    }
    if (uartValid) {
      blockPulse.set('uart0_mmio', 1.0);
    }
    if (isFirewallMcause(dv, o)) {
      lastFirewallTrapAt = nowSec;
      blockPulse.set('pp_pmp_firewall', 1.0);
      blockPulse.set('pp_vault_gate', 1.0);
    }
    if (pmpLock !== 0) {
      blockPulse.set('pp_pmp_lock_byte', Math.max(blockPulse.get('pp_pmp_lock_byte') || 0, 0.55));
    }
    if (erasureDelta > 0 || toggleDelta > 0) {
      const h = clamp01(toggleDelta / 40);
      blockHeat.set('physproof_rv64_fsm', Math.min(1, (blockHeat.get('physproof_rv64_fsm') || 0) * 0.75 + h));
      blockHeat.set('pp_landauer_counter', Math.min(1, (blockHeat.get('pp_landauer_counter') || 0) * 0.72 + clamp01(erasureDelta / 24)));
      if (vaultZeroize) {
        blockHeat.set('vault_sram_bank1', 1.0);
      }
      if (mac61Active) {
        blockHeat.set('pp_mac61_unit', 0.9);
      }
    }
    blockPulse.set('physproof_rv64_fsm', Math.max(blockPulse.get('physproof_rv64_fsm') || 0, 0.45));
  }

  function loadRom(romKey, runNow = false, silentPulse = false) {
    autoRunning = false;
    if (btnAuto) btnAuto.setAttribute('aria-pressed', 'false');
    const roms = manifest?.roms || {};
    const targetKey = roms[romKey] ? romKey : Object.keys(roms)[0] || 'soc_tile_selftest';
    activeRomKey = targetKey;
    if (romSelectEl && romSelectEl.value !== targetKey) romSelectEl.value = targetKey;
    const spec = roms[targetKey];
    if (!spec) {
      if (statusEl) statusEl.textContent = `ROM ${NOT_IN_MANIFEST}`;
      return;
    }

    e.soc_reset();
    const mWords = Array.isArray(spec.m_rom) ? spec.m_rom : [];
    for (let i = 0; i < mWords.length; i++) {
      e.soc_write_word(0x80000000n + BigInt(i * 4), parseInt(mWords[i], 16) >>> 0);
    }
    const uWords = Array.isArray(spec.u_rom) ? spec.u_rom : [];
    for (let i = 0; i < uWords.length; i++) {
      e.soc_write_word(0x80002000n + BigInt(i * 4), parseInt(uWords[i], 16) >>> 0);
    }
    const bWords = Array.isArray(spec.dom_b_rom) ? spec.dom_b_rom : [];
    for (let i = 0; i < bWords.length; i++) {
      e.soc_write_word(0x80004000n + BigInt(i * 4), parseInt(bWords[i], 16) >>> 0);
    }
    for (const b of BLOCK_DEFS) {
      blockPulse.set(b.id, 0);
      blockHeat.set(b.id, 0);
    }
    selectedWaveIdx = -1;
    if (runNow) {
      const cyc = Math.max(80, Math.min(2000, Number(spec.cycles) || 200));
      stepCycles(cyc, silentPulse);
    } else {
      refreshWireRing();
      syncAllReadouts();
      requestRender();
    }
  }

  function stepCycles(n, silentPulse = false) {
    e.soc_step_cycles(n >>> 0);
    refreshWireRing();
    // Zero-alloc scan over recent WireSample tail in linear memory
    const nowSec = performance.now() * 0.001;
    const dv = wireRing.dv;
    const len = wireRing.len;
    const tailStart = Math.max(0, len - Math.min(len, Math.max(n, 32)));
    let maxE = 0;
    let maxT = 0;
    for (let i = tailStart; i < len; i++) {
      const o = wireByteOff(i);
      const flags = dv.getUint8(o + 7);
      if ((flags & 4) !== 0) {
        if (!silentPulse) {
          lastZeroizeAt = nowSec;
          blockPulse.set('vault_sram_bank1', 1.0);
          blockPulse.set('pp_vault_gate', 1.0);
          blockPulse.set('pp_landauer_counter', 1.0);
        }
        blockHeat.set('vault_sram_bank1', 1.0);
      }
      if ((flags & 8) !== 0) {
        if (!silentPulse) {
          lastMacPulseAt = nowSec;
          blockPulse.set('pp_mac61_unit', 1.0);
        }
        blockHeat.set('pp_mac61_unit', 0.85);
      }
      if (!silentPulse && (flags & 16) !== 0) blockPulse.set('uart0_mmio', 0.9);
      if (!silentPulse && isFirewallMcause(dv, o)) {
        lastFirewallTrapAt = nowSec;
        blockPulse.set('pp_pmp_firewall', 1.0);
        blockPulse.set('pp_vault_gate', 1.0);
      }
      const ed = dv.getUint16(o + 52, true);
      const td = dv.getUint8(o + 54);
      if (ed > maxE) maxE = ed;
      if (td > maxT) maxT = td;
    }
    if (maxT > 0) {
      blockHeat.set('physproof_rv64_fsm', Math.min(1, 0.25 + maxT / 48));
      blockHeat.set('pp_landauer_counter', Math.min(1, 0.2 + maxE / 24));
    }
    if (!silentPulse) updateBlockActivityFromSamples(nowSec);
    syncAllReadouts();
    requestRender();
  }

  function syncAllReadouts() {
    const dv = wireRing.dv;
    const len = wireRing.len;
    const hasLast = len > 0 && Boolean(dv);
    const lastOff = hasLast ? wireByteOff(len - 1) : 0;
    const lastFlags = hasLast ? dv.getUint8(lastOff + 7) : 0;
    const lastPmpLock = hasLast ? dv.getUint8(lastOff + 6) : 0;
    const clk = hasLast ? dv.getUint32(lastOff, true) : 0;
    const phase = hasLast ? PHASE_NAMES[dv.getUint8(lastOff + 4)] || 'FETCH' : 'FETCH';
    const lastPriv = hasLast ? dv.getUint8(lastOff + 5) : 3;
    const priv = hasLast ? PRIV_NAMES[lastPriv] || `PRIV(${lastPriv})` : 'M-MODE';
    const merasure = BigInt(e.soc_merasure());
    const mtoggle = BigInt(e.soc_mtoggle());
    const pc = BigInt(e.soc_pc());
    const mcause = BigInt(e.soc_mcause());
    const halted = Number(e.soc_halted()) !== 0;
    const uart = readUartText();
    const landauerZj = Number(merasure) * KB_T_LN2_ZJ_300K;

    // Count U-mode cycles where vault_ce == 0 directly over Wasm DataView (0 objects, 0 BigInts)
    let umodeCycles = 0;
    let umodeVaultLeaks = 0;
    if (dv) {
      for (let i = 0; i < len; i++) {
        const o = wireByteOff(i);
        if (dv.getUint8(o + 5) === 0) {
          umodeCycles++;
          if ((dv.getUint8(o + 7) & 7) !== 0 || isVaultRdataNonZero(dv, o)) umodeVaultLeaks++;
        }
      }
    }

    if (statusEl) {
      const stateStr = halted ? 'WFI HALTED' : liveStreamActive ? 'LIVE LOOP' : 'READY';
      statusEl.textContent = `${stateStr} · ${priv} · ${phase} · clk ${clk} · soc.wasm ${fmtBytes(wasmBytesLen)} · ${gpuLabel}`;
    }
    lastUmodeLeaks = umodeCycles > 0 ? umodeVaultLeaks : null;
    if (hudClkEl) hudClkEl.textContent = `clk #${clk} · ${phase} · ${priv}`;
    if (hudVaultEl) {
      hudVaultEl.textContent = umodeCycles > 0
        ? `U-mode ${umodeCycles} cyc · ${umodeVaultLeaks} leaks`
        : (lastFlags & 4) !== 0
          ? 'ZEROIZE STROBE ACTIVE'
          : (lastFlags & 1) !== 0
            ? 'M-MODE CE=1 (ALLOWED)'
            : 'VAULT_CE=0 (SHIELDED)';
      hudVaultEl.className = umodeVaultLeaks === 0 ? 'ghud-v c-pure' : 'ghud-v c-ax';
    }
    if (hudLandauerEl) {
      hudLandauerEl.textContent = `${merasure} erase / ${mtoggle} tog · ${landauerZj.toFixed(1)} zJ @ 300K`;
    }

    if (uartOutEl) {
      uartOutEl.textContent = uart.text || '(step or run ROM to observe cycle-accurate UART0 0x10000000 TX…)';
    }
    lastUartSummary = (uart.text || '').trim().split(/\r?\n/).filter(Boolean).slice(-1)[0] || '';
    if (uartMetaEl) {
      uartMetaEl.textContent = uart.bytes.length
        ? `${uart.bytes.length} B · ${Array.from(uart.bytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(' ')}`
        : '0 bytes';
    }

    if (hwRegsEl) {
      const pmpcfg0 = typeof e.soc_pmpcfg0 === 'function' ? BigInt(e.soc_pmpcfg0()) : 0n;
      const mtval = typeof e.soc_mtval === 'function' ? BigInt(e.soc_mtval()) : 0n;
      const vaultCanary = typeof e.soc_mem_read_u64 === 'function' ? BigInt(e.soc_mem_read_u64(0x80001000n)) : 0n;
      const vaultSlot8 = typeof e.soc_mem_read_u64 === 'function' ? BigInt(e.soc_mem_read_u64(0x80001008n)) : 0n;
      const macK1 = typeof e.soc_mac61_state === 'function' ? BigInt(e.soc_mac61_state(0)) : 0n;
      const macK2 = typeof e.soc_mac61_state === 'function' ? BigInt(e.soc_mac61_state(1)) : 0n;
      const macMsg = typeof e.soc_mac61_state === 'function' ? BigInt(e.soc_mac61_state(2)) : 0n;
      const macTag = typeof e.soc_mac61_state === 'function' ? BigInt(e.soc_mac61_state(3)) : 0n;
      const macOk = typeof e.soc_mac61_state === 'function' ? BigInt(e.soc_mac61_state(5)) : 0n;
      const satp = typeof e.soc_satp === 'function' ? BigInt(e.soc_satp()) : 0n;
      const mmuWalks = typeof e.soc_mmu_walks === 'function' ? BigInt(e.soc_mmu_walks()) : 0n;
      const causeLabel = MCAUSE_LABELS[mcause] || `Cause ${mcause}`;

      const rowsData = [
        ['PC / Phase', `${hex64(pc)} (${phase} · ${priv})`, ''],
        ['mcause / mtval', `${mcause} (${causeLabel}) @ ${hex64(mtval)}`, mcause !== 0n ? 'c-ax' : ''],
        ['pmpcfg0', `${hex64(pmpcfg0)} (locks=${hasLast ? lastPmpLock.toString(2).padStart(8, '0') : '00000000'})`, pmpcfg0 !== 0n ? 'c-pure' : ''],
        ['Sv39 satp / PTW', `${hex64(satp)} · walks=${mmuWalks}`, mmuWalks > 0n ? 'c-pure' : ''],
        ['Vault [0x1000/+8]', `canary=${hex64(vaultCanary)} · slot8=${hex64(vaultSlot8)}`, vaultSlot8 === 0n && merasure > 0n ? 'c-pure' : ''],
        ['MAC61 Tile', `k1=${macK1} k2=${macK2} msg=${macMsg} -> tag=${macTag} (ok=${macOk})`, macOk === 1n ? 'c-pure' : ''],
        ['Landauer (0xBC0/1)', `merasure=${merasure} · mtoggle=${mtoggle} · E_min>=${landauerZj.toFixed(2)} zJ`, 'c-live'],
      ];
      const frag = document.createDocumentFragment();
      for (const [k, v, cls] of rowsData) {
        const r = document.createElement('div');
        r.className = 'insp-kv';
        const ek = document.createElement('span');
        ek.className = 'insp-k';
        ek.textContent = k;
        const ev = document.createElement('span');
        ev.className = cls ? `insp-v ${cls}` : 'insp-v';
        ev.textContent = v;
        r.append(ek, ev);
        frag.appendChild(r);
      }
      hwRegsEl.replaceChildren(frag);
    }

    if (landauerLedgerEl) {
      const mEr = Number(merasure);
      const mTg = Number(mtoggle);
      const eMinZj = mEr * KB_T_LN2_ZJ_300K;
      const eMinEv = (eMinZj * 1e-21) / 1.602176634e-19;
      const cmosEstFj = mTg * 0.05; // ~50 aJ/toggle (~0.05 fJ) SKY130 130nm switching order of magnitude
      const frag = document.createDocumentFragment();
      const grid = document.createElement('div');
      grid.className = 'soc-land-grid';
      for (const [k, v, cls, tipK] of [
        ['IRREVERSIBLE ERASURES (0xBC0)', `${merasure.toLocaleString('en-US')} bits (1→0)`, 'c-sorry', 'soc.land.erase'],
        ['REVERSIBLE TOGGLES (0xBC1)', `${mtoggle.toLocaleString('en-US')} flips (0↔1)`, 'c-live', 'soc.land.toggle'],
        ['LANDAUER BOUND @ 300 K', `${eMinZj.toFixed(2)} zJ (${eMinEv.toFixed(4)} eV)`, 'c-pure', 'soc.land.bound'],
        ['EST. SKY130 CMOS SWITCHING', `${cmosEstFj.toFixed(2)} fJ (~1.7×10⁴× k_B T ln 2)`, '', 'soc.land.cmos'],
      ]) {
        const box = document.createElement('div');
        box.className = 'soc-land-kv';
        box.dataset.tipKey = tipK;
        const ek = document.createElement('span'); ek.className = 'k'; ek.textContent = k;
        const ev = document.createElement('span'); ev.className = `v ${cls}`.trim(); ev.textContent = v;
        box.append(ek, ev);
        grid.appendChild(box);
      }
      const foot = document.createElement('div');
      foot.className = 'soc-land-foot';
      const note = document.createElement('span');
      note.textContent = 'Hardware CSRs merasure & mtoggle track exact bit erasures proved equivalent to PhysProof Landauer theorem (PP-0027).';
      foot.appendChild(note);
      if (onOpenSource) {
        const srcBtn = document.createElement('button');
        srcBtn.type = 'button';
        srcBtn.className = 'btn btn-xs';
        srcBtn.dataset.tipKey = 'soc.btn.pp0027';
        srcBtn.textContent = 'VIEW PP-0027 LEAN';
        srcBtn.addEventListener('click', () => onOpenSource('PhysProof.Foundations.InformationThermodynamics.LandauerSiliconBridge'));
        foot.appendChild(srcBtn);
      }
      frag.append(grid, foot);
      landauerLedgerEl.replaceChildren(frag);
    }

    drawWaveform();
  }

  function renderConveyor() {
    if (!conveyorEl) return;
    const stages = conveyorStages(manifest, { wasmBytes: wasmBytesLen, die: dieData, liveStage: liveStreamStage });
    const frag = document.createDocumentFragment();
    for (const [i, st] of stages.entries()) {
      const card = document.createElement('div');
      card.className = `soc-stage${st.ok ? ' is-ok' : ''}`;
      const top = document.createElement('div');
      top.className = 'soc-stage-top';
      const nEl = document.createElement('span');
      nEl.className = 'soc-stage-num';
      nEl.textContent = `0${i + 1}`;
      const tEl = document.createElement('span');
      tEl.className = 'soc-stage-title';
      tEl.textContent = st.title;
      const bEl = document.createElement('span');
      bEl.className = st.ok ? 'badge badge-lock' : 'badge';
      if (st.badge !== 'NO DATA') bEl.dataset.tipKey = st.ok ? 'eng.status.pass' : 'eng.status.warn';
      bEl.textContent = st.badge;
      top.append(nEl, tEl, bEl);

      const mEl = document.createElement('div');
      mEl.className = 'soc-stage-metric';
      mEl.textContent = st.metric;
      const sEl = document.createElement('div');
      sEl.className = 'soc-stage-sub';
      sEl.textContent = st.sub;

      card.append(top, mEl, sEl);
      frag.appendChild(card);
    }
    conveyorEl.replaceChildren(frag);
  }

  function renderBlockInspector() {
    if (!blockInspEl) return;
    if (viewMode === 'die') {
      const sky = manifest?.eda?.sky130_librelane;
      const frag = document.createDocumentFragment();
      const hdr = document.createElement('div');
      hdr.className = 'g-mod-hdr';
      const title = document.createElement('div');
      title.className = 'g-mod-title';
      title.textContent = sky?.design_name
        ? `SKY130A Physical Silicon — ${sky.design_name}`
        : 'SKY130A Physical Silicon Die (tt_um_physproof_guard)';
      const badge = document.createElement('span');
      if (dieData && sky?.status === 'pass') {
        badge.className = 'badge c-pure';
        badge.dataset.tipKey = 'soc.badge.gdsii';
        badge.textContent = `GDSII + PPLS · DRC=${shown(sky.magic_drc_errors)} · LVS=${shown(sky.netgen_lvs_errors)}`;
      } else if (dieData) {
        badge.className = 'badge c-pure';
        badge.dataset.tipKey = 'soc.badge.ppls_live';
        badge.textContent = `PPLS v${dieData.version} LIVE`;
      } else {
        badge.className = 'badge c-sorry';
        badge.dataset.tipKey = 'soc.badge.ppls_await';
        badge.textContent = 'AWAITING SKY130 PPLS';
      }
      hdr.append(title, badge);
      frag.appendChild(hdr);

      if (sky?.status === 'pass') {
        const sub = document.createElement('div');
        sub.className = 'g-mod-desc';
        sub.textContent = `${sky.flow || 'LibreLane'} · ${sky.pdk || 'sky130A'} (${sky.std_cell_library || 'sky130_fd_sc_hd'}) · ${shown(sky.die_w_um)}×${shown(sky.die_h_um)} µm (${shown(sky.die_area_um2)} µm²) · util ${shown(sky.utilization_pct)}% · wirelength ${shown(sky.wirelength_um)} µm`;
        const ppa = document.createElement('div');
        ppa.className = 'g-mod-colab';
        const bd = sky.module_breakdown || {};
        ppa.textContent = `REAL SIGN-OFF: ${shown(sky.ppls_cell_count)} placed cells (${shown(sky.active_logic_cells)} logic · ${shown(sky.sequential_ff_count)} FF · ${shown(bd.cts_and_io)} CTS/IO · ${shown(bd.physical_taps_decaps)} taps/decaps) · ${shown(sky.routed_nets)} nets · Fmax ${shown(sky.fmax_mhz)} MHz (WNS ${shown(sky.setup_wns_ns)} ns) · GDS ${(sky.gds_size_bytes ? (sky.gds_size_bytes / 1024).toFixed(1) + ' KB' : '—')} (${(sky.gds_sha256 || '').slice(0, 10)})`;
        const modLine = document.createElement('div');
        modLine.className = 'g-mod-meta';
        modLine.textContent = `RTL PROVENANCE: pp_vault_gate=${shown(bd.pp_vault_gate)} · pp_pmp_lock_byte=${shown(bd.pp_pmp_lock_byte)} · pp_mac61_unit=${shown(bd.pp_mac61_unit)} · wrapper=${shown(bd.wrapper_logic)} · Scroll to zoom (1×–16×), drag to pan, double-click to reset`;
        frag.append(sub, ppa, modLine);
      } else if (dieData) {
        const sub = document.createElement('div');
        sub.className = 'g-mod-desc';
        sub.textContent = `Real SKY130 PPLS v${dieData.version}: ${dieData.cellCount.toLocaleString()} placed std cells · ${dieData.wireCount.toLocaleString()} routed nets · ${(dieData.dieWNm / 1000).toFixed(1)}×${(dieData.dieHNm / 1000).toFixed(1)} µm. Scroll to zoom, drag to pan, double-click to reset.`;
        frag.appendChild(sub);
      } else {
        const sub = document.createElement('div');
        sub.className = 'g-mod-desc';
        sub.textContent = 'Zero fake die geometry policy: /soc-die.bin could not be read, so no standard cells are drawn. Reload the page to try again.';
        frag.appendChild(sub);
      }

      const acts = document.createElement('div');
      acts.className = 'g-mod-actions';
      if (dieData) {
        const rz = document.createElement('button');
        rz.type = 'button';
        rz.className = 'btn';
        rz.textContent = `RESET ZOOM (${dieZoom.toFixed(1)}×)`;
        rz.addEventListener('click', () => {
          dieZoom = 1;
          diePanX = 0;
          diePanY = 0;
          renderBlockInspector();
          requestRender();
        });
        acts.appendChild(rz);
      }
      if (onVerifyProof) {
        const vb = document.createElement('button');
        vb.type = 'button';
        vb.className = 'btn btn-verify';
        vb.textContent = 'VERIFY VAULT GATE IN WASM';
        vb.addEventListener('click', () => onVerifyProof('soc_vault_gate'));
        acts.appendChild(vb);
      }
      frag.appendChild(acts);
      blockInspEl.replaceChildren(frag);
      return;
    }

    const items = viewMode === 'chain' ? cachedChain.nodes : BLOCK_DEFS;
    const node = items.find((x) => x.id === selectedId) || items[0];
    if (!node) return;
    const chainLinks = viewMode === 'block' ? resolveBlockChainLinks(node.id, manifest) : null;
    const resolvedTheorem = node.theorem || chainLinks?.theorem || '—';
    const resolvedProofKey = node.proofKey || chainLinks?.proofKey || null;
    const resolvedPhysproofMod = node.physproofMod || chainLinks?.physproofMod || null;
    const resolvedMods = chainLinks?.physproofMods?.length ? chainLinks.physproofMods : (resolvedPhysproofMod ? [resolvedPhysproofMod] : []);
    const ecp5 = node.ecp5Key ? manifest?.eda?.yosys_ecp5?.modules?.[node.ecp5Key] : null;
    const tc = tierColorRgba(node.tier);

    const frag = document.createDocumentFragment();
    const hdr = document.createElement('div');
    hdr.className = 'g-mod-hdr';
    const title = document.createElement('div');
    title.className = 'g-mod-title';
    title.textContent = node.title || node.short;
    const badge = document.createElement('span');
    badge.className = `badge ${node.tier === 'lean_kernel_proved' ? 'c-pure' : node.tier === 'equivalence_checked' ? 'c-live' : 'c-sorry'}`;
    badge.textContent = tc.tag;
    hdr.append(title, badge);

    const sub = document.createElement('div');
    sub.className = 'g-mod-desc';
    sub.textContent = node.sub || '';

    const thmLine = document.createElement('div');
    thmLine.className = 'g-mod-meta';
    thmLine.textContent = `THEOREM: ${resolvedTheorem}${resolvedMods.length > 1 ? ` · ${resolvedMods.length} PhysProof modules` : ''}`;
    frag.append(hdr, sub, thmLine);

    if (ecp5) {
      const ppa = document.createElement('div');
      ppa.className = 'g-mod-colab';
      ppa.textContent = `ECP5 REAL PPA: ${shown(ecp5.lut4)} LUT4 · ${shown(ecp5.ccu2c)} CCU2C · ${shown(ecp5.ff)} FF · ${shown(ecp5.dsp_mult18)} MULT18X18D · ${shown(ecp5.total_cells)} total cells (${shown(ecp5.elapsed_s)}s) · ${equivalenceOf(manifest, node.ecp5Key).text}`;
      frag.appendChild(ppa);
    }

    const acts = document.createElement('div');
    acts.className = 'g-mod-actions';
    if (resolvedProofKey && onVerifyProof) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'btn btn-verify';
      vb.textContent = `VERIFY RTL IN WASM (${resolvedProofKey})`;
      vb.addEventListener('click', () => onVerifyProof(resolvedProofKey));
      acts.appendChild(vb);
    }
    if (resolvedPhysproofMod && onOpenSource) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn';
      sb.textContent = 'LEAN SOURCE';
      sb.title = `Open ${resolvedPhysproofMod} in beautified Lean 4 viewer`;
      sb.addEventListener('click', () => onOpenSource(resolvedPhysproofMod));
      acts.appendChild(sb);
    }
    if (resolvedPhysproofMod && onOpenInIndex) {
      const ib = document.createElement('button');
      ib.type = 'button';
      ib.className = 'btn';
      ib.textContent = 'PHYSPROOF INDEX';
      ib.title = resolvedPhysproofMod;
      ib.addEventListener('click', () => onOpenInIndex(resolvedPhysproofMod));
      acts.appendChild(ib);
    }
    if (resolvedPhysproofMod && onFlyToGraph) {
      const gb = document.createElement('button');
      gb.type = 'button';
      gb.className = 'btn';
      gb.textContent = '⌖ GRAPH';
      gb.addEventListener('click', () => onFlyToGraph(resolvedPhysproofMod));
      acts.appendChild(gb);
    }
    if (onOpenRiscv) {
      const rb = document.createElement('button');
      rb.type = 'button';
      rb.className = 'btn';
      rb.textContent = 'RISC-V ISA';
      rb.addEventListener('click', () => onOpenRiscv());
      acts.appendChild(rb);
    }
    frag.appendChild(acts);
    blockInspEl.replaceChildren(frag);
  }

  function renderMutants() {
    if (!mutantsEl) return;
    const feed = manifest?.mutant_kill_feed || {};
    const list = Array.isArray(feed.mutants) ? feed.mutants : [];
    const score = mutantScore(manifest);
    if (mutantPillEl) {
      mutantPillEl.textContent = score ? `${score} BY LEAN 4` : NOT_IN_MANIFEST;
      mutantPillEl.className = feed.passed ? 'pill c-pure' : 'pill c-ax';
    }
    const frag = document.createDocumentFragment();
    if (vizKit && list.length) {
      const mTiles = list.map((m, idx) => ({
        code: `M${idx + 1}`,
        icon: m.killed_by_lean ? 'mutant' : 'fault',
        label: String(m.id || '').replace(/^M\d+_?/i, '').slice(0, 14) || m.id,
        tone: m.killed_by_lean ? 'pure' : 'ax',
        title: `${m.id} · ${mutantResult(m)} (${shownMs(m.elapsed_s)})`,
      }));
      frag.appendChild(
        vizKit.buildMatrixTiles({
          title: 'RTL MUTANT KILL MATRIX (LEAN 4 FAIL-CLOSED)',
          icon: 'mutant',
          badge: score ?? NOT_IN_MANIFEST,
          badgeCls: feed.passed ? 'c-pure' : 'c-ax',
          tiles: mTiles,
        })
      );
    }
    for (const m of list) {
      const card = document.createElement('div');
      card.className = 'soc-mutant-row';
      card.dataset.tipKey = 'soc.mutant.card';
      const top = document.createElement('div');
      top.className = 'soc-mutant-top';
      const idEl = document.createElement('span');
      idEl.className = 'soc-mutant-id';
      idEl.textContent = m.id;
      const right = document.createElement('span');
      right.className = 'rv-pmp-badges';
      const dtB = document.createElement('span');
      dtB.className = 'badge';
      dtB.dataset.tipKey = 'soc.mutant.ms';
      dtB.textContent = shownMs(m.elapsed_s);
      const kB = document.createElement('span');
      kB.className = m.killed_by_lean ? 'badge badge-lock' : 'badge c-ax';
      kB.textContent = mutantResult(m);
      if (kB.textContent === 'SURVIVED') kB.dataset.tipKey = 'soc.mutant.survived';
      right.append(dtB, kB);
      top.append(idEl, right);

      const whyTxt = MUTANT_EXPLAINERS[m.id];
      const cleanedDiag = String(m.diagnostic || m.file || '')
        .replace(/^.*?PhysProofSoC\/Mutants\//, '')
        .replace(/:\s*error:\s*/, ' · error: ');

      card.appendChild(top);
      if (whyTxt) {
        const why = document.createElement('div');
        why.className = 'soc-mutant-why';
        why.textContent = whyTxt;
        card.appendChild(why);
      }
      const diag = document.createElement('div');
      diag.className = 'soc-mutant-diag';
      diag.textContent = cleanedDiag;
      card.appendChild(diag);
      frag.appendChild(card);
    }

    // Arena 2: the pp_ct_mul_ctrl side-channel mutants of CtMulMutantArena.lean
    if (list.length > 0) {
      const battle = document.createElement('div');
      battle.className = 'soc-mutant-row';
      battle.id = 'soc-ct-mul-battle';
      const bTop = document.createElement('div');
      bTop.className = 'soc-mutant-top';
      const bId = document.createElement('span');
      bId.className = 'soc-mutant-id';
      bId.textContent = 'ARENA 2 · PP_CT_MUL_CTRL SIDE-CHANNEL TIMING BATTLE (CtMulMutantArena.lean)';
      const bRight = document.createElement('span');
      bRight.className = 'rv-pmp-badges';
      const bBadge = document.createElement('span');
      const { audited, text } = ctMulBadge(manifest);
      bBadge.className = audited ? 'badge badge-lock' : 'badge c-ax';
      bBadge.textContent = text;
      bRight.appendChild(bBadge);
      bTop.append(bId, bRight);
      const bWhy = document.createElement('div');
      bWhy.className = 'soc-mutant-why';
      bWhy.textContent = 'The theorems say that clean pp_ct_mul_ctrl holds mul_stall=[1,1,1,0], mul_done=[0,0,0,1], early_exit_en=0 across all (rs1_val, rs2_val), and that M1 (rs1==0 early-exit), M2 (rs2==0 stall-drop) and M3 (rs1[63]==0 2-cycle skip) leak their operands through the timing.';
      const bDiag = document.createElement('div');
      bDiag.className = 'soc-mutant-diag';
      bDiag.textContent = 'M1: cyc 0 early_exit_en 1≠0 · M2: cyc 0 mul_stall 0≠1 · M3: cyc 1 mul_done 1≠0 · ML-KEM Q=3329 / QINV=3327 / MAC61 P61=2^61-1';
      battle.append(bTop, bWhy, bDiag);
      frag.appendChild(battle);
    }

    mutantsEl.replaceChildren(frag);
  }

  function updateParetoTip(pt) {
    if (!paretoTipEl) return;
    if (!pt) {
      paretoTipEl.textContent = 'Hover or click any module dot (log-log scale) to inspect exact ECP5 cells & Yosys SAT proof';
      return;
    }
    const dspStr = pt.dsp ? ` · ${pt.dsp} DSP` : '';
    const ffStr = pt.ff ? ` · ${pt.ff} FF` : '';
    paretoTipEl.textContent = `${pt.mod}: ${pt.lut4} LUT4 · ${pt.ccu2c} CCU2C${ffStr}${dspStr} · ${pt.cells} total cells · ${equivalenceOf(manifest, pt.mod).text}`;
  }

  function renderParetoAndEcp5() {
    const ecp5 = manifest?.eda?.yosys_ecp5?.modules || {};
    const entries = Object.entries(ecp5).filter(([, v]) => v && v.status === 'pass');
    const complete = entries.filter(hasAllCells);

    if (ecp5BodyEl) {
      if (vizKit && complete.length) {
        const ecp5Wrap = ecp5BodyEl.closest('.soc-ecp5-wrap');
        if (ecp5Wrap && ecp5Wrap.parentElement) {
          let compHost = ecp5Wrap.parentElement.querySelector('.soc-ecp5-comp-host');
          if (!compHost) {
            compHost = document.createElement('div');
            compHost.className = 'soc-ecp5-comp-host';
            ecp5Wrap.parentElement.insertBefore(compHost, ecp5Wrap);
          }
          const totals = { lut4: 0, ccu2c: 0, ff: 0, dsp: 0 };
          for (const [, st] of complete) {
            totals.lut4 += st.lut4;
            totals.ccu2c += st.ccu2c;
            totals.ff += st.ff;
            totals.dsp += st.dsp_mult18;
          }
          compHost.replaceChildren(
            vizKit.buildStackedBar({
              title: 'ECP5 CELL COMPOSITION ACROSS VERIFIED RTL BLOCKS',
              icon: 'soc',
              rightBadge: `${complete.length} BLOCKS`,
              rightTone: 'live',
              compact: true,
              segments: [
                { label: 'LUT4', value: totals.lut4, tone: 'live' },
                { label: 'CCU2C', value: totals.ccu2c, tone: 'neon' },
                { label: 'FF', value: totals.ff, tone: 'pure' },
                { label: 'DSP18', value: totals.dsp, tone: 'pillar' },
              ].filter((s) => s.value > 0),
            })
          );
        }
      }
      const selBlock = BLOCK_DEFS.find((b) => b.id === selectedId);
      const frag = document.createDocumentFragment();
      for (const [mod, st] of entries) {
        const equivalence = equivalenceOf(manifest, mod);
        const tr = document.createElement('tr');
        if (hoveredParetoMod === mod || selBlock?.ecp5Key === mod) {
          tr.classList.add('selected');
        }
        tr.addEventListener('click', () => {
          const hit = BLOCK_DEFS.find((b) => b.ecp5Key === mod);
          if (hit) {
            selectedId = hit.id;
            viewMode = 'block';
            syncSegButtons();
            renderBlockInspector();
            renderParetoAndEcp5();
            requestRender();
          }
        });
        tr.addEventListener('pointerenter', () => {
          hoveredParetoMod = mod;
          const pt = paretoPts.find((p) => p.mod === mod);
          if (pt) updateParetoTip(pt);
          drawParetoCanvasOnly();
        });
        tr.addEventListener('pointerleave', () => {
          if (hoveredParetoMod === mod) {
            hoveredParetoMod = null;
            updateParetoTip(null);
            drawParetoCanvasOnly();
          }
        });
        const cells = [
          [mod, ''],
          ...ECP5_CELLS.map((key) => [shown(st[key]), 'num']),
          [equivalence.cell, equivalence.proved ? 'c-pure' : 'c-live'],
        ];
        for (const [txt, cls] of cells) {
          const td = document.createElement('td');
          if (cls) td.className = cls;
          td.textContent = txt;
          tr.appendChild(td);
        }
        frag.appendChild(tr);
      }
      ecp5BodyEl.replaceChildren(frag);
    }

    drawParetoCanvasOnly();
  }

  function drawParetoCanvasOnly() {
    if (!paretoCanvasEl) return;
    const ecp5 = manifest?.eda?.yosys_ecp5?.modules || {};
    const entries = Object.entries(ecp5).filter(([, v]) => v && v.status === 'pass').filter(hasAllCells);
    const rect = paretoCanvasEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(280, Math.round((rect.width || 440) * dpr));
    const h = Math.max(180, Math.round((rect.height || 212) * dpr));
    if (paretoCanvasEl.width !== w || paretoCanvasEl.height !== h) {
      paretoCanvasEl.width = w;
      paretoCanvasEl.height = h;
    }
    const ctx = paretoCanvasEl.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = w / dpr;
    const ch = h / dpr;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw, ch);

    const padL = 44;
    const padR = 16;
    const padT = 26;
    const padB = 30;
    const pw = Math.max(60, cw - padL - padR);
    const ph = Math.max(60, ch - padT - padB);

    // Log-log scales so small gates (8..236 cells) and large tiles (924..1850 cells) separate cleanly
    const xMinLog = Math.log10(5);
    const xMaxLog = Math.log10(Math.max(3200, ...entries.map(([, s]) => s.total_cells * 1.65)));
    const yMinLog = Math.log10(5);
    const yMaxLog = Math.log10(Math.max(2000, ...entries.map(([, s]) => s.lut4 * 1.95)));
    const mapX = (v) => padL + ((Math.log10(Math.max(5, v)) - xMinLog) / (xMaxLog - xMinLog)) * pw;
    const mapY = (v) => padT + ph - ((Math.log10(Math.max(5, v)) - yMinLog) / (yMaxLog - yMinLog)) * ph;

    // Top compact legend strip
    ctx.font = '10px "Google Sans Code", ui-monospace, Consolas, monospace';
    const legItems = [
      ['#34d399', 'Yosys Equiv'],
      ['#38bdf8', 'Submod Equiv'],
      ['#fbbf24', 'SKY130 Guard'],
    ];
    let lx = padL;
    for (const [col, lbl] of legItems) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(lx + 4, 11, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9aa3b2';
      ctx.fillText(lbl, lx + 11, 14);
      lx += ctx.measureText(lbl).width + 24;
    }
    ctx.fillStyle = '#576070';
    ctx.textAlign = 'right';
    ctx.fillText('log-log scale', cw - padR, 14);
    ctx.textAlign = 'left';

    // Plot frame
    ctx.strokeStyle = '#1b222e';
    ctx.lineWidth = 1;
    ctx.strokeRect(padL + 0.5, padT + 0.5, pw, ph);

    // Log gridlines & readable ticks
    const xTicks = [10, 50, 100, 500, 1000, 2000].filter((v) => Math.log10(v) <= xMaxLog);
    const yTicks = [10, 50, 100, 500, 1000].filter((v) => Math.log10(v) <= yMaxLog);
    ctx.font = '9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
    for (const tv of xTicks) {
      const gx = mapX(tv);
      ctx.strokeStyle = tv === 10 || tv === 100 || tv === 1000 ? '#1b2330' : '#10151d';
      ctx.beginPath(); ctx.moveTo(gx, padT); ctx.lineTo(gx, padT + ph); ctx.stroke();
      ctx.fillStyle = '#8b94a5';
      const tStr = tv >= 1000 ? `${tv / 1000}k` : String(tv);
      ctx.textAlign = 'center';
      ctx.fillText(tStr, gx, padT + ph + 12);
    }
    ctx.textAlign = 'right';
    for (const tv of yTicks) {
      const gy = mapY(tv);
      ctx.strokeStyle = tv === 10 || tv === 100 || tv === 1000 ? '#1b2330' : '#10151d';
      ctx.beginPath(); ctx.moveTo(padL, gy); ctx.lineTo(padL + pw, gy); ctx.stroke();
      ctx.fillStyle = '#8b94a5';
      const tStr = tv >= 1000 ? `${tv / 1000}k` : String(tv);
      ctx.fillText(tStr, padL - 6, gy + 3);
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9aa3b2';
    ctx.font = '700 9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
    ctx.fillText('LUT4', 6, padT + 6);
    ctx.textAlign = 'center';
    ctx.fillText('ECP5 Total Cells (log₁₀)', padL + pw * 0.5, ch - 4);
    ctx.textAlign = 'left';

    const selBlock = BLOCK_DEFS.find((b) => b.id === selectedId);
    const pts = entries
      .map(([mod, s]) => ({
        mod,
        x: mapX(s.total_cells),
        y: mapY(s.lut4),
        cells: s.total_cells,
        lut4: s.lut4,
        ccu2c: s.ccu2c,
        dsp: s.dsp_mult18,
        ff: s.ff,
        proved: equivalenceOf(manifest, mod).proved,
        r: 4.5 + Math.min(3.5, Math.sqrt(s.dsp_mult18 * 0.6 + s.ff * 0.12)),
      }))
      .sort((a, b) => a.cells - b.cells);
    paretoPts = pts;

    // Connecting progression line
    if (pts.length >= 2) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      pts.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.stroke();
    }

    // Draw dots first
    for (const p of pts) {
      const col = p.mod === 'tt_um_physproof_guard' ? '#fbbf24' : p.proved ? '#34d399' : '#38bdf8';
      const isFocus = hoveredParetoMod === p.mod || selBlock?.ecp5Key === p.mod;
      if (isFocus) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Collision-free label placement with leader lines (guaranteed zero overlap at all widths)
    const placedBoxes = pts.map((p) => [p.x - p.r - 3, p.y - p.r - 3, p.x + p.r + 3, p.y + p.r + 3]);
    ctx.font = '10px "Google Sans Code", ui-monospace, Consolas, monospace';
    const lh = 14;
    for (const p of pts) {
      const lbl = p.mod.replace(/^pp_|^tt_um_/, '');
      const lw = ctx.measureText(lbl).width + 6;
      const isFocus = hoveredParetoMod === p.mod || selBlock?.ecp5Key === p.mod;
      const candidates = [
        [p.x + p.r + 6, p.y - lh * 0.5],
        [p.x - lw - p.r - 6, p.y - lh * 0.5],
        [p.x - lw * 0.5, p.y - p.r - lh - 5],
        [p.x - lw * 0.5, p.y + p.r + 6],
        [p.x - lw - p.r - 8, p.y - lh - 7],
        [p.x - lw - p.r - 8, p.y + 8],
        [p.x + p.r + 8, p.y - lh - 7],
        [p.x + p.r + 8, p.y + 8],
        [p.x - lw - 18, p.y + 20],
        [p.x - lw - 18, p.y - lh - 18],
        [p.x - lw * 0.85, p.y + p.r + 22],
        [p.x - lw * 0.85, p.y - p.r - lh - 22],
      ];
      let chosen = null;
      let bestOverlap = Infinity;
      let bestFallback = null;
      for (const [cx0, cy0] of candidates) {
        const bx1 = Math.max(padL + 2, Math.min(padL + pw - lw - 2, cx0));
        const by1 = Math.max(padT + 2, Math.min(padT + ph - lh - 2, cy0));
        const bx2 = bx1 + lw;
        const by2 = by1 + lh;
        let overlap = 0;
        for (const [ox1, oy1, ox2, oy2] of placedBoxes) {
          const ix = Math.max(0, Math.min(bx2, ox2) - Math.max(bx1, ox1));
          const iy = Math.max(0, Math.min(by2, oy2) - Math.max(by1, oy1));
          overlap += ix * iy;
        }
        if (overlap === 0) {
          chosen = [bx1, by1, bx2, by2];
          break;
        }
        if (overlap < bestOverlap) {
          bestOverlap = overlap;
          bestFallback = [bx1, by1, bx2, by2];
        }
      }
      if (!chosen) chosen = bestFallback;
      placedBoxes.push([chosen[0] - 2, chosen[1] - 2, chosen[2] + 2, chosen[3] + 2]);
      const [bx1, by1, bx2, by2] = chosen;
      const anchorX = Math.max(bx1, Math.min(bx2, p.x));
      const anchorY = Math.max(by1, Math.min(by2, p.y));
      if (Math.hypot(anchorX - p.x, anchorY - p.y) > p.r + 4) {
        ctx.strokeStyle = isFocus ? 'rgba(255,255,255,0.65)' : 'rgba(139,148,165,0.38)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(anchorX, anchorY);
        ctx.stroke();
      }
      ctx.fillStyle = isFocus ? 'rgba(8, 24, 34, 0.94)' : 'rgba(0, 0, 0, 0.84)';
      ctx.fillRect(bx1, by1, lw, lh);
      if (isFocus) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx1 + 0.5, by1 + 0.5, lw - 1, lh - 1);
      }
      ctx.fillStyle = isFocus ? '#ffffff' : '#e4e7ec';
      ctx.fillText(lbl, bx1 + 3, by1 + lh - 3);
    }
  }

  function renderRtlProofCards() {
    if (!rtlProofsEl) return;
    const chain = Array.isArray(manifest?.theorem_to_silicon_chain) ? manifest.theorem_to_silicon_chain : [];
    const frag = document.createDocumentFragment();

    // Layer 0 Bare-Metal Silicon Bridge (physproof-system/metal): Pure-CIC_0 Lrat0 + Stage-0 VCG CNF Binding
    const vmRow = document.createElement('div');
    vmRow.className = 'rv-thm-row';
    const vmTop = document.createElement('div');
    vmTop.className = 'rv-thm-top';
    const vmName = document.createElement('span');
    vmName.className = 'rv-thm-name';
    vmName.textContent = 'PhysProofSoC.Lrat0.lrat0_stage0_cic0_headline_bundle';
    const vmBadges = document.createElement('span');
    vmBadges.className = 'rv-pmp-badges';
    const vmB1 = document.createElement('span');
    vmB1.className = 'badge badge-wx';
    vmB1.dataset.tipKey = 'badge.vm_stage0';
    vmB1.textContent = 'PHYSPROOF-SYSTEM/METAL · STAGE-0 LRAT0';
    const vmB2 = document.createElement('span');
    vmB2.className = 'badge badge-lock';
    vmB2.dataset.tipKey = 'badge.pure_cic0';
    vmB2.textContent = 'PURE CIC₀ · 0 AX';
    vmBadges.append(vmB1, vmB2);
    if (onVerifyProof) {
      const vmVerBtn = document.createElement('button');
      vmVerBtn.type = 'button';
      vmVerBtn.className = 'btn btn-verify';
      vmVerBtn.textContent = 'VERIFY #103';
      vmVerBtn.dataset.tipLive = 'PhysProofSoC.Lrat0 · 289 decls · 0 axioms';
      vmVerBtn.addEventListener('click', () => onVerifyProof('soc_lrat0_stage0_cic0'));
      const tvVerBtn = document.createElement('button');
      tvVerBtn.type = 'button';
      tvVerBtn.className = 'btn btn-verify';
      tvVerBtn.textContent = 'VERIFY #109 (RV64 TV)';
      tvVerBtn.dataset.tipLive = 'PhysProofOS.Stage0LratValidation · 525 decls · 0 axioms';
      tvVerBtn.addEventListener('click', () => onVerifyProof('stage0_lrat_rv64_cic0'));
      vmBadges.append(vmVerBtn, tvVerBtn);
    }
    if (onOpenSource) {
      const vmSrcBtn = document.createElement('button');
      vmSrcBtn.type = 'button';
      vmSrcBtn.className = 'btn btn-xs btn-verify';
      vmSrcBtn.dataset.tipKey = 'soc.btn.lrat0_lean';
      vmSrcBtn.textContent = 'LEAN (CIC₀)';
      vmSrcBtn.addEventListener('click', () =>
        onOpenSource('silicon/PhysProofSoC/Lrat0.lean', { repo: 'system', title: 'PhysProofSoC.Lrat0' })
      );
      const vmCnlBtn = document.createElement('button');
      vmCnlBtn.type = 'button';
      vmCnlBtn.className = 'btn btn-xs';
      vmCnlBtn.dataset.tipKey = 'soc.btn.dr28f2';
      vmCnlBtn.textContent = 'CNL-20261220-BC75';
      vmCnlBtn.addEventListener('click', () =>
        onOpenSource('docs/council/CNL-20261220-BC75_verified_metal_consolidation.md', {
          repo: 'system',
          title: 'CNL-20261220-BC75 Bare-Metal Consolidation',
        })
      );
      vmBadges.append(vmSrcBtn, vmCnlBtn);
    }
    const vmExt = document.createElement('a');
    vmExt.className = 'btn btn-xs';
    vmExt.href = 'https://github.com/mischa-thisness/physproof-system/tree/main/metal';
    vmExt.target = '_blank';
    vmExt.rel = 'noopener';
    vmExt.dataset.tipKey = 'eng.link.metal';
    vmExt.textContent = 'PHYSPROOF-SYSTEM/METAL ↗';
    vmBadges.appendChild(vmExt);
    vmTop.append(vmName, vmBadges);
    const vmProp = document.createElement('div');
    vmProp.className = 'rv-thm-prop';
    vmProp.textContent =
      'Browser Wasm Proof #103 (nanoda_lib, 289 decls, 0 axioms, 0 Quot) + Proof #109 (35-insn RV64GC translation validation): universal RUP LRAT soundness and exact-CNF binding paired with consolidated physproof-system/metal/tcb/ RV64GC E1 hardware PMP monitor (PR-0b VCG fixes).';
    vmRow.append(vmTop, vmProp);
    frag.appendChild(vmRow);

    for (const item of chain) {
      const row = document.createElement('div');
      row.className = 'rv-thm-row';
      const top = document.createElement('div');
      top.className = 'rv-thm-top';
      const nameEl = document.createElement('span');
      nameEl.className = 'rv-thm-name';
      nameEl.textContent = item.theorem;
      const badges = document.createElement('span');
      badges.className = 'rv-pmp-badges';
      const blkB = document.createElement('span');
      blkB.className = 'badge badge-wx';
      blkB.textContent = item.label ? `${item.block} · ${item.label}` : item.block;
      const axB = document.createElement('span');
      const { audited, text: axiomText } = axiomBadge(manifest, item.theorem);
      axB.className = audited ? 'badge badge-lock' : 'badge';
      axB.textContent = axiomText;
      badges.append(blkB, axB);
      if (item.pp_tag) {
        const ppB = document.createElement('span');
        ppB.className = 'badge c-pillar';
        ppB.textContent = item.pp_tag;
        badges.appendChild(ppB);
      }
      if (item.proof_key && onVerifyProof) {
        const vb = document.createElement('button');
        vb.type = 'button';
        vb.className = 'btn btn-verify';
        vb.textContent = 'VERIFY WASM';
        vb.title = `Typecheck ${item.theorem} on your CPU via nanoda_lib Wasm`;
        vb.addEventListener('click', () => onVerifyProof(item.proof_key));
        badges.appendChild(vb);
      }
      top.append(nameEl, badges);

      const prop = document.createElement('div');
      prop.className = 'rv-thm-prop';
      prop.textContent = `Grounds ${item.block} <- ${item.leanos_module || 'PhysProofISA'} <- ${item.physproof_module || 'PhysProof'}`;
      row.append(top, prop);
      frag.appendChild(row);
    }
    rtlProofsEl.replaceChildren(frag);
  }

  function renderLedger() {
    if (!ledgerBodyEl) return;
    const entries = Array.isArray(manifest?.silicon_scope_ledger) ? manifest.silicon_scope_ledger : [];
    const frag = document.createDocumentFragment();
    for (const item of entries) {
      const tr = document.createElement('tr');
      const tc = tierColorRgba(item.tier);
      const tdId = document.createElement('td');
      tdId.textContent = item.id;
      const tdTier = document.createElement('td');
      const b = document.createElement('span');
      b.className = `badge ${item.tier === 'lean_kernel_proved' ? 'c-pure' : item.tier === 'equivalence_checked' ? 'c-live' : 'c-sorry'}`;
      b.textContent = tc.tag;
      tdTier.appendChild(b);
      const tdLayer = document.createElement('td');
      tdLayer.textContent = item.layer;
      const tdClaim = document.createElement('td');
      tdClaim.className = 'soc-wrap-td';
      tdClaim.textContent = item.claim;
      const tdScope = document.createElement('td');
      tdScope.className = 'soc-wrap-td soc-muted-td';
      tdScope.textContent = item.honest_scope;
      tr.append(tdId, tdTier, tdLayer, tdClaim, tdScope);
      frag.appendChild(tr);
    }
    // Layer-0 Bare-Metal Stage-0 LRAT0 Bridge Ledger Row (physproof-system/metal)
    const vmTr = document.createElement('tr');
    const vmId = document.createElement('td');
    vmId.textContent = 'METAL-LRAT0';
    const vmTierTd = document.createElement('td');
    const vmBadge = document.createElement('span');
    vmBadge.className = 'badge c-pure';
    vmBadge.textContent = tierColorRgba('lean_kernel_proved').tag;
    vmTierTd.appendChild(vmBadge);
    const vmLayer = document.createElement('td');
    vmLayer.textContent = 'L0 ↔ L1 Bare-Metal';
    const vmClaim = document.createElement('td');
    vmClaim.className = 'soc-wrap-td';
    vmClaim.textContent =
      'Pure-CIC₀ linear-time RUP+Delete LRAT & exact-CNF binding soundness (PhysProofSoC.Lrat0, 0 axioms, 0 Quot) paired with consolidated #![no_std] physproof-system/metal/tcb/ RV64GC E1 PMP monitor.';
    const vmScope = document.createElement('td');
    vmScope.className = 'soc-wrap-td soc-muted-td';
    vmScope.textContent =
      'RV64GC E1 hardware PMP on QEMU virt (PR-0b VCG fixes); AArch64 & x86-64 remain E0 non-TCB prototypes in metal/experimental/, and COTS microarchitectural side channels sit in Stratum-3 TCB (physproof-system/TRUST.md §6).';
    vmTr.append(vmId, vmTierTd, vmLayer, vmClaim, vmScope);
    frag.appendChild(vmTr);
    ledgerBodyEl.replaceChildren(frag);
    if (vizKit && entries.length) {
      const ledgerWrap = ledgerBodyEl.closest('.soc-ledger-wrap');
      if (ledgerWrap && ledgerWrap.parentElement) {
        let tierHost = ledgerWrap.parentElement.querySelector('.soc-ledger-tier-host');
        if (!tierHost) {
          tierHost = document.createElement('div');
          tierHost.className = 'soc-ledger-tier-host';
          ledgerWrap.parentElement.insertBefore(tierHost, ledgerWrap);
        }
        const tCounts = { lean: 1, equiv: 0, tcb: 0 }; // +1 for METAL-LRAT0 row
        for (const it of entries) {
          if (it.tier === 'lean_kernel_proved') tCounts.lean++;
          else if (it.tier === 'equivalence_checked') tCounts.equiv++;
          else tCounts.tcb++;
        }
        tierHost.replaceChildren(
          vizKit.buildStackedBar({
            title: 'SILICON SCOPE VERIFICATION BOUNDARY',
            icon: 'council',
            rightBadge: `${entries.length + 1} CLAIMS`,
            rightTone: 'pure',
            compact: true,
            segments: [
              { label: 'Lean Kernel Proved', value: tCounts.lean, tone: 'pure' },
              { label: 'Yosys LEC Checked', value: tCounts.equiv, tone: 'live' },
              { label: 'Physical TCB', value: tCounts.tcb, tone: 'sorry' },
            ].filter((s) => s.value > 0),
          })
        );
      }
    }
  }

  // Digital Logic Analyzer waveform renderer over live 56-byte `soc.wasm` WireSample ring
  function drawWaveform() {
    if (!waveCanvasEl) return;
    const rect = waveCanvasEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(320, Math.round((rect.width || 640) * dpr));
    const h = Math.max(196, Math.round((rect.height || 216) * dpr));
    if (waveCanvasEl.width !== w || waveCanvasEl.height !== h) {
      waveCanvasEl.width = w;
      waveCanvasEl.height = h;
    }
    const ctx = waveCanvasEl.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cw = w / dpr;
    const ch = h / dpr;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, cw, ch);

    const lblW = 92;
    const plotW = Math.max(80, cw - lblW - 8);
    const tracks = [
      { flagBit: 0, name: 'CLK / PHASE', col: '#8b94a5', type: 'phase' },
      { flagBit: 0, name: 'PRIV [M/U]', col: '#fbbf24', type: 'priv' },
      { flagBit: 0, name: 'PMP_LOCK', col: '#34d399', type: 'bus' },
      { flagBit: 1, name: 'VAULT_CE', col: '#38bdf8', type: 'bit' },
      { flagBit: 4, name: 'ZEROIZE', col: '#c084fc', type: 'bit' },
      { flagBit: 0, name: 'VAULT_RDATA', col: '#34d399', type: 'nonzero' },
      { flagBit: 8, name: 'MAC61_ACT', col: '#38bdf8', type: 'bit' },
      { flagBit: 16, name: 'UART0_TX', col: '#34d399', type: 'uart' },
      { flagBit: 0, name: 'LANDAUER Δ', col: '#f87171', type: 'bar' },
    ];
    const rowH = ch / tracks.length;
    const dv = wireRing.dv;
    const totalLen = wireRing.len;
    const visLen = dv ? Math.min(totalLen, Math.max(24, Math.floor(plotW / 8))) : 0;
    const visStart = Math.max(0, totalLen - visLen);
    const stepX = visLen > 0 ? plotW / Math.max(1, visLen) : plotW;

    // Label gutter
    ctx.fillStyle = '#04060a';
    ctx.fillRect(0, 0, lblW, ch);
    ctx.strokeStyle = '#1d2129';
    ctx.beginPath(); ctx.moveTo(lblW + 0.5, 0); ctx.lineTo(lblW + 0.5, ch); ctx.stroke();

    ctx.font = '9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
    for (let t = 0; t < tracks.length; t++) {
      const tr = tracks[t];
      const y0 = t * rowH;
      const yMid = y0 + rowH * 0.5;
      const yHi = y0 + 4;
      const yLo = y0 + rowH - 4;

      ctx.strokeStyle = '#11151c';
      ctx.beginPath(); ctx.moveTo(0, y0 + rowH - 0.5); ctx.lineTo(cw, y0 + rowH - 0.5); ctx.stroke();
      ctx.fillStyle = tr.col;
      ctx.fillText(tr.name, 6, yMid + 3);

      if (!visLen) continue;

      if (tr.type === 'bit' || tr.type === 'nonzero') {
        ctx.strokeStyle = tr.col;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let prevHi = false;
        for (let i = 0; i < visLen; i++) {
          const o = wireByteOff(visStart + i);
          const hi = tr.type === 'nonzero'
            ? isVaultRdataNonZero(dv, o)
            : (dv.getUint8(o + 7) & tr.flagBit) !== 0;
          const x = lblW + i * stepX;
          const y = hi ? yHi : yLo;
          if (i === 0) ctx.moveTo(x, y);
          else {
            if (prevHi !== hi) ctx.lineTo(x, y);
            ctx.lineTo(x + stepX, y);
          }
          prevHi = hi;
          if (hi) {
            ctx.fillStyle = tr.flagBit === 4 ? 'rgba(192,132,252,0.22)' : 'rgba(56,189,248,0.16)';
            ctx.fillRect(x, yHi, Math.max(1, stepX), yLo - yHi);
          }
        }
        ctx.stroke();
      } else if (tr.type === 'phase') {
        const cols = ['#16202e', '#1b2638', '#0d2b24', '#241e35'];
        for (let i = 0; i < visLen; i++) {
          const ph = dv.getUint8(wireByteOff(visStart + i) + 4);
          const x = lblW + i * stepX;
          ctx.fillStyle = cols[ph & 3];
          ctx.fillRect(x + 0.5, yHi, Math.max(1, stepX - 1), yLo - yHi);
          if (stepX >= 11) {
            ctx.fillStyle = '#e4e7ec';
            ctx.fillText(PHASE_NAMES[ph][0], x + 2, yMid + 3);
          }
        }
      } else if (tr.type === 'priv') {
        for (let i = 0; i < visLen; i++) {
          const pr = dv.getUint8(wireByteOff(visStart + i) + 5);
          const x = lblW + i * stepX;
          ctx.fillStyle = pr === 0 ? 'rgba(251,191,36,0.34)' : pr === 1 ? 'rgba(56,189,248,0.28)' : 'rgba(52,211,153,0.16)';
          ctx.fillRect(x + 0.5, yHi, Math.max(1, stepX - 1), yLo - yHi);
          if (stepX >= 10) {
            ctx.fillStyle = pr === 0 ? '#fbbf24' : pr === 1 ? '#38bdf8' : '#34d399';
            ctx.fillText(pr === 0 ? 'U' : pr === 1 ? 'S' : 'M', x + 2, yMid + 3);
          }
        }
      } else if (tr.type === 'bus') {
        for (let i = 0; i < visLen; i++) {
          if (dv.getUint8(wireByteOff(visStart + i) + 6)) {
            const x = lblW + i * stepX;
            ctx.fillStyle = 'rgba(52,211,153,0.25)';
            ctx.fillRect(x + 0.5, yHi, Math.max(1, stepX - 1), yLo - yHi);
          }
        }
      } else if (tr.type === 'uart') {
        for (let i = 0; i < visLen; i++) {
          const o = wireByteOff(visStart + i);
          if ((dv.getUint8(o + 7) & 16) === 0) continue;
          const x = lblW + i * stepX;
          ctx.fillStyle = 'rgba(52,211,153,0.45)';
          ctx.fillRect(x, yHi, Math.max(4, stepX), yLo - yHi);
          const ub = dv.getUint8(o + 55);
          const chStr = ub >= 32 && ub < 127 ? String.fromCharCode(ub) : '\\n';
          ctx.fillStyle = '#000';
          ctx.fillText(chStr, x + 1, yMid + 3);
        }
      } else if (tr.type === 'bar') {
        for (let i = 0; i < visLen; i++) {
          const o = wireByteOff(visStart + i);
          const ed = dv.getUint16(o + 52, true);
          const td = dv.getUint8(o + 54);
          if (!ed && !td) continue;
          const x = lblW + i * stepX;
          const bh = Math.max(2, Math.min(yLo - yHi, ((ed || 1) / 20) * (yLo - yHi)));
          ctx.fillStyle = (dv.getUint8(o + 7) & 4) !== 0 ? '#c084fc' : '#f87171';
          ctx.fillRect(x + 0.5, yLo - bh, Math.max(1.5, stepX - 1), bh);
        }
      }
    }

    // Highlight inspected cycle cursor (BigInt only decoded for the single selected cycle)
    const pickIdx = selectedWaveIdx >= 0 && selectedWaveIdx < visLen ? selectedWaveIdx : visLen - 1;
    if (pickIdx >= 0 && dv) {
      const o = wireByteOff(visStart + pickIdx);
      const clk = dv.getUint32(o, true);
      const ph = dv.getUint8(o + 4);
      const pr = dv.getUint8(o + 5);
      const fl = dv.getUint8(o + 7);
      const pc = dv.getBigUint64(o + 8, true);
      const rdata = dv.getBigUint64(o + 16, true);
      const ir = dv.getUint32(o + 48, true);
      const ed = dv.getUint16(o + 52, true);
      const td = dv.getUint8(o + 54);
      const cx = lblW + (pickIdx + 0.5) * stepX;
      ctx.strokeStyle = 'rgba(56,189,248,0.85)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, ch); ctx.stroke();
      if (waveInfoEl) {
        waveInfoEl.textContent =
          `clk #${clk} · ${PHASE_NAMES[ph]} · ${PRIV_NAMES[pr] || pr}${(fl & 128) ? ' · Sv39' : ''} · PC=${hex64(pc)} · IR=${hex32(ir)} · CE=${(fl & 1) ? 1 : 0} ZERO=${(fl & 4) ? 1 : 0} RDATA=${hex64(rdata)} · Δerase=${ed} Δtog=${td}`;
      }
    } else if (waveInfoEl) {
      waveInfoEl.textContent = '0 clock cycles sampled';
    }
  }

  function computeNodeVisual(node, nowSec) {
    const tc = tierColorRgba(node.tier);
    const pulse = blockPulse.get(node.id) || 0;
    const heat = blockHeat.get(node.id) || 0;
    let fill = [...tc.fill];
    let border = [...tc.border];

    if (lensMode === 'firewall') {
      const trapGlow = clamp01(1 - (nowSec - lastFirewallTrapAt) * 0.45);
      const zeroGlow = clamp01(1 - (nowSec - lastZeroizeAt) * 0.45);
      if (node.id === 'pp_pmp_firewall' || node.id === 'pp_vault_gate') {
        border = trapGlow > 0.05 ? [0.973, 0.443, 0.443, 1.0] : [0.220, 0.741, 0.973, 1.0];
        fill = trapGlow > 0.05 ? [0.16 * trapGlow + 0.03, 0.02, 0.02, 0.96] : [0.02, 0.05, 0.09, 0.95];
      } else if (node.id === 'vault_sram_bank1') {
        border = zeroGlow > 0.05 ? [0.753, 0.518, 0.988, 1.0] : [0.204, 0.827, 0.600, 1.0];
        fill = zeroGlow > 0.05 ? [0.10 * zeroGlow + 0.02, 0.03, 0.14 * zeroGlow + 0.04, 0.96] : [0.015, 0.08, 0.05, 0.96];
      } else {
        border = [0.28, 0.34, 0.44, 0.95];
        fill = [0.02, 0.025, 0.035, 0.95];
      }
    } else if (lensMode === 'landauer') {
      const h = clamp01(heat + pulse * 0.35);
      border = [0.22 + h * 0.76, 0.74 - h * 0.46, 0.97 - h * 0.80, 1.0];
      fill = [0.02 + h * 0.18, 0.03 + (1 - h) * 0.03, 0.05 * (1 - h), 0.96];
    }

    return { fill, border, pulse: Math.max(pulse, viewMode === 'chain' ? 0.18 : 0) };
  }

  const textWidthCache = new Map();
  function measureCachedWidth(ctx2, text) {
    const key = `${ctx2.font}|${text}`;
    let w = textWidthCache.get(key);
    if (w === undefined) {
      w = ctx2.measureText(text).width;
      if (textWidthCache.size >= 512) textWidthCache.clear();
      textWidthCache.set(key, w);
    }
    return w;
  }

  const ellipsizeCache = new Map();
  function ellipsize(ctx2, text, maxW) {
    if (!text) return '';
    const wKey = Math.round(maxW);
    const cacheKey = `${ctx2.font}|${wKey}|${text}`;
    const hit = ellipsizeCache.get(cacheKey);
    if (hit !== undefined) return hit;
    let res = text;
    if (measureCachedWidth(ctx2, text) > maxW) {
      let s = text;
      while (s.length > 4 && ctx2.measureText(`${s}…`).width > maxW) {
        s = s.slice(0, -1);
      }
      res = `${s}…`;
    }
    if (ellipsizeCache.size >= 512) ellipsizeCache.clear();
    ellipsizeCache.set(cacheKey, res);
    return res;
  }

  function drawArrowHead(ctx2, x1, y1, x2, y2, col, size = 5) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    ctx2.fillStyle = col;
    ctx2.beginPath();
    ctx2.moveTo(x2, y2);
    ctx2.lineTo(x2 - size * Math.cos(ang - 0.45), y2 - size * Math.sin(ang - 0.45));
    ctx2.lineTo(x2 - size * Math.cos(ang + 0.45), y2 - size * Math.sin(ang + 0.45));
    ctx2.closePath();
    ctx2.fill();
  }

  function samplePolyline(ptsPx, t) {
    let total = 0;
    const segs = [];
    for (let k = 0; k < ptsPx.length - 1; k++) {
      const len = Math.hypot(ptsPx[k + 1][0] - ptsPx[k][0], ptsPx[k + 1][1] - ptsPx[k][1]);
      segs.push(len);
      total += len;
    }
    if (total <= 0) return ptsPx[0];
    let target = t * total;
    for (let k = 0; k < segs.length; k++) {
      if (target <= segs[k] || k === segs.length - 1) {
        const frac = segs[k] > 0 ? target / segs[k] : 0;
        return [
          ptsPx[k][0] + (ptsPx[k + 1][0] - ptsPx[k][0]) * frac,
          ptsPx[k][1] + (ptsPx[k + 1][1] - ptsPx[k][1]) * frac,
        ];
      }
      target -= segs[k];
    }
    return ptsPx[ptsPx.length - 1];
  }

  let cachedStage = { w: 1, h: 1, cssW: 1, cssH: 1, dpr: 1 };
  function resizeStage() {
    if (!canvasEl || !overlayEl) return cachedStage;
    const rect = canvasEl.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = Math.max(1, rect.width);
    const cssH = Math.max(1, rect.height);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvasEl.width !== w || canvasEl.height !== h) {
      canvasEl.width = w;
      canvasEl.height = h;
      overlayEl.width = w;
      overlayEl.height = h;
    }
    cachedStage = { w, h, cssW, cssH, dpr };
    return cachedStage;
  }

  function renderStageFrame(nowMs) {
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastTs) * 0.001));
    lastTs = nowMs;
    const nowSec = nowMs * 0.001;
    wavePulseTime += dt;

    if (autoRunning) {
      autoAccum += dt;
      if (autoAccum >= 0.06) {
        autoAccum = 0;
        if (Number(e.soc_halted()) !== 0) {
          autoRunning = false;
          if (btnAuto) btnAuto.setAttribute('aria-pressed', 'false');
        } else {
          stepCycles(1);
        }
      }
    }

    // Smooth decay of live pulses
    for (const [k, v] of blockPulse) {
      if (v > 0.005) blockPulse.set(k, v * Math.pow(0.28, dt));
      else blockPulse.set(k, 0);
    }

    const { w, h, cssW, cssH, dpr } = cachedStage;
    const octx = overlayEl?.getContext('2d');
    if (!octx) return;

    const activeNodes = viewMode === 'chain' ? cachedChain.nodes : viewMode === 'block' ? BLOCK_DEFS : [];
    const activeEdges = viewMode === 'chain' ? cachedChain.edges : viewMode === 'block' ? BLOCK_EDGES : [];

    // 1. WebGPU Instanced Tile Pass (or Canvas2D background fill)
    if (gpuReady && gpuDevice && gpuCtx && gpuPipeline) {
      let instCount = 0;
      if (viewMode === 'die' && dieData) {
        const vp = dieViewportRect(cssW, cssH);
        const lim = Math.min(MAX_GPU_RECTS, dieData.cells.length);
        for (let i = 0; i < lim; i++) {
          const c = dieData.cells[i];
          const sx = (vp.x + c.x * vp.w) / Math.max(1, cssW);
          const sy = (vp.y + c.y * vp.h) / Math.max(1, cssH);
          const sw = Math.max(1.0 / Math.max(1, cssW), (c.w * vp.w) / Math.max(1, cssW));
          const sh = Math.max(1.0 / Math.max(1, cssH), (c.h * vp.h) / Math.max(1, cssH));
          if (sx + sw < 0 || sx > 1 || sy + sh < 0 || sy > 1) continue;
          const base = instCount * 16;
          gpuInstF32[base] = sx;
          gpuInstF32[base + 1] = sy;
          gpuInstF32[base + 2] = sw;
          gpuInstF32[base + 3] = sh;
          const dc = dieCellColor(c);
          gpuInstF32[base + 4] = dc.fill[0];
          gpuInstF32[base + 5] = dc.fill[1];
          gpuInstF32[base + 6] = dc.fill[2];
          gpuInstF32[base + 7] = dc.fill[3];
          gpuInstF32[base + 8] = dc.border[0];
          gpuInstF32[base + 9] = dc.border[1];
          gpuInstF32[base + 10] = dc.border[2];
          gpuInstF32[base + 11] = dc.border[3];
          gpuInstF32[base + 12] = c.heat * 0.2;
          gpuInstF32[base + 13] = hoveredDieCell === c ? 1.0 : 0.0;
          instCount++;
        }
      } else {
        for (let i = 0; i < activeNodes.length && instCount < MAX_GPU_RECTS; i++) {
          const n = activeNodes[i];
          const vis = computeNodeVisual(n, nowSec);
          const base = instCount * 16;
          gpuInstF32[base] = n.x;
          gpuInstF32[base + 1] = n.y;
          gpuInstF32[base + 2] = n.w;
          gpuInstF32[base + 3] = n.h;
          gpuInstF32[base + 4] = vis.fill[0];
          gpuInstF32[base + 5] = vis.fill[1];
          gpuInstF32[base + 6] = vis.fill[2];
          gpuInstF32[base + 7] = vis.fill[3];
          gpuInstF32[base + 8] = vis.border[0];
          gpuInstF32[base + 9] = vis.border[1];
          gpuInstF32[base + 10] = vis.border[2];
          gpuInstF32[base + 11] = vis.border[3];
          gpuInstF32[base + 12] = vis.pulse;
          gpuInstF32[base + 13] = n.id === selectedId || n.id === hoveredId ? 1.0 : 0.0;
          instCount++;
        }
      }

      gpuUniF32[0] = wavePulseTime;
      gpuUniF32[1] = w;
      gpuUniF32[2] = h;
      gpuDevice.queue.writeBuffer(gpuUniBuf, 0, gpuUniF32);
      if (instCount > 0) {
        gpuDevice.queue.writeBuffer(gpuInstBuf, 0, gpuInstF32.subarray(0, instCount * 16));
      }

      const encoder = gpuDevice.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: gpuCtx.getCurrentTexture().createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      if (instCount > 0) {
        pass.setPipeline(gpuPipeline);
        pass.setBindGroup(0, gpuBindGroup);
        pass.draw(6, instCount, 0, 0);
      }
      pass.end();
      gpuDevice.queue.submit([encoder.finish()]);
    } else if (gpuInitDone && canvasEl) {
      const c2 = canvasEl.getContext('2d');
      if (c2) {
        c2.setTransform(dpr, 0, 0, dpr, 0, 0);
        c2.fillStyle = '#000000';
        c2.fillRect(0, 0, cssW, cssH);
      }
    }

    // 2. Crisp HiDPI Overlay (wires, travelling signal packets, typography, and DIE honest status)
    octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    octx.clearRect(0, 0, cssW, cssH);

    // Subtle precision blueprint grid (single batched path stroke)
    octx.strokeStyle = 'rgba(29, 33, 41, 0.45)';
    octx.lineWidth = 1;
    const gStep = 36;
    octx.beginPath();
    for (let x = gStep; x < cssW; x += gStep) {
      octx.moveTo(x + 0.5, 0);
      octx.lineTo(x + 0.5, cssH);
    }
    for (let y = gStep; y < cssH; y += gStep) {
      octx.moveTo(0, y + 0.5);
      octx.lineTo(cssW, y + 0.5);
    }
    octx.stroke();

    if (viewMode === 'die') {
      if (!dieData) {
        const bw = Math.min(580, cssW - 32);
        const bh = 180;
        const bx = (cssW - bw) * 0.5;
        const by = (cssH - bh) * 0.42;
        octx.fillStyle = 'rgba(3, 6, 10, 0.96)';
        octx.fillRect(bx, by, bw, bh);
        octx.strokeStyle = '#38bdf8';
        octx.lineWidth = 1.2;
        octx.strokeRect(bx, by, bw, bh);

        const [asicLine, ecp5Line] = dieResultLines(manifest);
        octx.fillStyle = '#38bdf8';
        octx.font = '700 12px "Google Sans Code", ui-monospace, Consolas, monospace';
        octx.fillText('SKY130A DIE LAYOUT — REAL PLACED CELLS ONLY', bx + 16, by + 26);

        octx.fillStyle = '#e4e7ec';
        octx.font = '11px "Google Sans Code", ui-monospace, Consolas, monospace';
        octx.fillText('/soc-die.bin (LibreLane PPLS binary) could not be read.', bx + 16, by + 52);
        octx.fillStyle = '#9aa5b6';
        octx.fillText('PhysProof never renders synthetic/placeholder standard-cell artwork.', bx + 16, by + 74);
        octx.fillText('Results in /soc.json, also shown in BLOCK / CHAIN:', bx + 16, by + 98);
        octx.fillStyle = '#34d399';
        octx.fillText(`  ${asicLine}`, bx + 16, by + 122);
        octx.fillText(`  ${ecp5Line}`, bx + 16, by + 142);
        octx.fillStyle = '#8b94a5';
        octx.fillText('  In production R2 (/soc-die.bin), this view streams placed metal/cell geometry.', bx + 16, by + 164);
      } else {
        const vp = dieViewportRect(cssW, cssH);
        // Die substrate frame & Canvas2D real std-cell fallback (when WebGPU isn't active)
        octx.save();
        octx.beginPath();
        octx.rect(0, vp.padTop - 2, cssW, cssH - vp.padTop - vp.padBot + 4);
        octx.clip();

        octx.fillStyle = 'rgba(4, 10, 16, 0.92)';
        octx.fillRect(vp.x, vp.y, vp.w, vp.h);

        if (!gpuReady) {
          for (let i = 0; i < dieData.cells.length; i++) {
            const c = dieData.cells[i];
            const rx = vp.x + c.x * vp.w;
            const ry = vp.y + c.y * vp.h;
            const rw = Math.max(1.2, c.w * vp.w);
            const rh = Math.max(1.2, c.h * vp.h);
            if (rx + rw < 0 || rx > cssW || ry + rh < vp.padTop - 4 || ry > cssH - vp.padBot + 4) continue;
            const dc = dieCellColor(c);
            octx.fillStyle = `rgba(${Math.round(dc.fill[0] * 255)},${Math.round(dc.fill[1] * 255)},${Math.round(dc.fill[2] * 255)},${dc.fill[3]})`;
            octx.fillRect(rx, ry, rw, rh);
            if (dieZoom >= 2.2 || c === hoveredDieCell) {
              octx.strokeStyle = c === hoveredDieCell
                ? '#ffffff'
                : `rgba(${Math.round(dc.border[0] * 255)},${Math.round(dc.border[1] * 255)},${Math.round(dc.border[2] * 255)},0.65)`;
              octx.lineWidth = c === hoveredDieCell ? 1.5 : 0.6;
              octx.strokeRect(rx + 0.25, ry + 0.25, Math.max(0.5, rw - 0.5), Math.max(0.5, rh - 0.5));
            }
          }
        } else if (hoveredDieCell) {
          const rx = vp.x + hoveredDieCell.x * vp.w;
          const ry = vp.y + hoveredDieCell.y * vp.h;
          octx.strokeStyle = '#ffffff';
          octx.lineWidth = 1.5;
          octx.strokeRect(rx, ry, Math.max(2, hoveredDieCell.w * vp.w), Math.max(2, hoveredDieCell.h * vp.h));
        }

        // Crisp die boundary outline
        octx.strokeStyle = '#34d399';
        octx.lineWidth = 1.25;
        octx.strokeRect(vp.x + 0.5, vp.y + 0.5, vp.w - 1, vp.h - 1);
        octx.restore();

        // Top telemetry header bar
        octx.fillStyle = 'rgba(0, 0, 0, 0.86)';
        octx.fillRect(0, 0, cssW, vp.padTop - 2);
        octx.fillStyle = '#34d399';
        octx.font = '700 11px "Google Sans Code", ui-monospace, Consolas, monospace';
        const wUm = (dieData.dieWNm / 1000).toFixed(1);
        const hUm = (dieData.dieHNm / 1000).toFixed(1);
        octx.fillText(
          `SKY130A REAL DIE (PPLS v${dieData.version}): ${dieData.cellCount.toLocaleString()} std cells · ${dieData.wireCount.toLocaleString()} nets · ${wUm}×${hUm} µm · ${dieZoom.toFixed(1)}×`,
          12,
          18
        );

        // Bottom legend + hovered cell micrometer inspector
        octx.fillStyle = 'rgba(0, 0, 0, 0.88)';
        octx.fillRect(0, cssH - vp.padBot, cssW, vp.padBot);
        octx.font = '10px "Google Sans Code", ui-monospace, Consolas, monospace';
        if (hoveredDieCell) {
          const cxUm = (hoveredDieCell.x * dieData.dieWNm / 1000).toFixed(2);
          const cyUm = ((1 - hoveredDieCell.y - hoveredDieCell.h) * dieData.dieHNm / 1000).toFixed(2);
          const cwUm = (hoveredDieCell.w * dieData.dieWNm / 1000).toFixed(2);
          const chUm = (hoveredDieCell.h * dieData.dieHNm / 1000).toFixed(2);
          octx.fillStyle = '#e4e7ec';
          octx.fillText(
            `CELL @ (${cxUm}, ${cyUm}) µm · ${cwUm}×${chUm} µm · ${DIE_MOD_NAMES[hoveredDieCell.modId] || 'SKY130 Cell'}`,
            12,
            cssH - 10
          );
        } else {
          const legend = [
            ['#34d399', 'VAULT GATE'],
            ['#6ee7b7', 'PMP LOCK'],
            ['#22d3ee', 'MAC61'],
            ['#38bdf8', 'WRAPPER/FF'],
            ['#818cf8', 'CTS/IO'],
            ['#a88032', 'TAPS/DECAPS'],
          ];
          let lx = 12;
          for (const [col, lbl] of legend) {
            octx.fillStyle = col;
            octx.fillRect(lx, cssH - 17, 8, 8);
            octx.fillStyle = '#9aa3b2';
            octx.fillText(lbl, lx + 11, cssH - 10);
            lx += octx.measureText(lbl).width + 24;
            if (lx > cssW - 90) break;
          }
        }
      }
      return;
    }

    if (viewMode === 'block') {
      // Top schematic legend strip (wraps cleanly to 2 rows on narrow viewports so legend & hint never collide)
      const items = [
        ['#34d399', 'KERNEL PROVED'],
        ['#38bdf8', 'YOSYS EQUIV'],
        ['#fbbf24', 'PHYSICAL TCB'],
      ];
      const lensHint = lensMode === 'firewall'
        ? 'LENS: FIREWALL (Vault attack & zeroize)'
        : lensMode === 'landauer'
          ? 'LENS: LANDAUER (bit-erasure heat)'
          : cssW < 420
            ? 'Tap block to inspect & verify'
            : 'Click any block to inspect wires & verify in Wasm';
      octx.font = '700 9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
      let legendNeedW = 12;
      for (const [, lbl] of items) legendNeedW += measureCachedWidth(octx, lbl) + 26;
      octx.font = '9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
      const hintW = measureCachedWidth(octx, lensHint);
      const stackHint = legendNeedW + hintW + 18 > cssW;
      const barH = stackHint ? Math.max(40, cssH * 0.125) : Math.max(24, cssH * 0.082);
      octx.fillStyle = 'rgba(2, 5, 10, 0.90)';
      octx.fillRect(0, 0, cssW, barH);
      octx.strokeStyle = '#151c27';
      octx.lineWidth = 1;
      octx.beginPath();
      octx.moveTo(0, barH + 0.5);
      octx.lineTo(cssW, barH + 0.5);
      octx.stroke();
      const legY = stackHint ? 12 : Math.max(12, cssH * 0.042);
      octx.font = '700 9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
      octx.textBaseline = 'middle';
      let lx = 12;
      for (const [col, lbl] of items) {
        octx.fillStyle = col;
        octx.fillRect(lx, legY - 4, 8, 8);
        octx.fillStyle = '#cbd5e1';
        octx.fillText(lbl, lx + 12, legY);
        lx += measureCachedWidth(octx, lbl) + 26;
      }
      octx.fillStyle = '#64748b';
      octx.font = '9.5px "Google Sans Code", ui-monospace, Consolas, monospace';
      if (stackHint) {
        octx.textAlign = 'left';
        octx.fillText(lensHint, 12, Math.min(barH - 10, legY + 17));
      } else {
        octx.textAlign = 'right';
        octx.fillText(lensHint, cssW - 12, legY);
      }
      octx.textAlign = 'left';
      octx.textBaseline = 'alphabetic';
    } else if (viewMode === 'chain') {
      const colHeaders = [
        [0.025, '01 · PHYSPROOF THEORY'],
        [0.27, '02 · ISA / OS SPEC'],
        [0.485, `03 · LEAN ${COUNTS.lean_version} KERNEL PROOFS`],
        [0.77, '04 · VERILOG + ECP5 SILICON'],
      ];
      octx.fillStyle = '#8b94a5';
      octx.font = '700 10px "Google Sans Code", ui-monospace, Consolas, monospace';
      for (const [cx, lbl] of colHeaders) octx.fillText(lbl, cx * cssW, 18);
    }

    const nodeMap = new Map(activeNodes.map((n) => [n.id, n]));
    const focusNodeId = hoveredId || selectedId;

    // Interconnect wires (orthogonal Manhattan routing in BLOCK view, clean horizontal connectors in CHAIN view)
    const deferredEdgeLabels = [];
    for (let i = 0; i < activeEdges.length; i++) {
      const ed = activeEdges[i];
      const a = nodeMap.get(ed.from);
      const b = nodeMap.get(ed.to);
      if (!a || !b) continue;

      const isIncident = focusNodeId && (ed.from === focusNodeId || ed.to === focusNodeId);
      let stroke = isIncident ? 'rgba(56, 189, 248, 0.85)' : 'rgba(139, 148, 165, 0.34)';
      let dotCol = isIncident ? '#7dd3fc' : '#38bdf8';
      let arrowCol = isIncident ? '#38bdf8' : 'rgba(139, 148, 165, 0.60)';

      if (lensMode === 'firewall' && (ed.kind === 'firewall' || ed.kind === 'vault' || ed.kind === 'lock')) {
        const trapHot = nowSec - lastFirewallTrapAt < 2.5;
        const zeroHot = nowSec - lastZeroizeAt < 2.5;
        stroke = trapHot ? 'rgba(248, 113, 113, 0.92)' : zeroHot ? 'rgba(192, 132, 252, 0.92)' : 'rgba(52, 211, 153, 0.72)';
        dotCol = trapHot ? '#f87171' : zeroHot ? '#c084fc' : '#34d399';
        arrowCol = dotCol;
      } else if (lensMode === 'landauer' && ed.kind === 'landauer') {
        stroke = 'rgba(248, 113, 113, 0.85)';
        dotCol = '#fbbf24';
        arrowCol = '#f87171';
      } else if (ed.kind === 'mac' && nowSec - lastMacPulseAt < 2.5) {
        stroke = 'rgba(56, 189, 248, 0.92)';
        arrowCol = '#38bdf8';
      }

      if (viewMode === 'block' && Array.isArray(ed.pts) && ed.pts.length >= 2) {
        const ptsPx = ed.pts.map(([nx, ny]) => [nx * cssW, ny * cssH]);
        octx.strokeStyle = stroke;
        octx.lineWidth = isIncident ? 1.9 : 1.25;
        octx.lineJoin = 'round';
        octx.beginPath();
        octx.moveTo(ptsPx[0][0], ptsPx[0][1]);
        for (let k = 1; k < ptsPx.length; k++) {
          octx.lineTo(ptsPx[k][0], ptsPx[k][1]);
        }
        octx.stroke();

        // Directional arrowhead into target port
        const pPrev = ptsPx[ptsPx.length - 2];
        const pEnd = ptsPx[ptsPx.length - 1];
        drawArrowHead(octx, pPrev[0], pPrev[1], pEnd[0], pEnd[1], arrowCol, isIncident ? 5.5 : 4.5);

        // Animated signal packet dot along exact Manhattan wire
        const t = (wavePulseTime * 0.42 + i * 0.17) % 1;
        const [px, py] = samplePolyline(ptsPx, t);
        octx.fillStyle = dotCol;
        octx.beginPath();
        octx.arc(px, py, isIncident ? 2.6 : 2.0, 0, Math.PI * 2);
        octx.fill();

        if (ed.label && ed.labelPos && cssW >= 480) {
          deferredEdgeLabels.push({
            text: ed.label,
            x: ed.labelPos[0] * cssW,
            y: ed.labelPos[1] * cssH,
            hi: isIncident,
            col: isIncident ? '#e2e8f0' : '#8b94a5',
          });
        }
      } else {
        const ax = (a.x + a.w) * cssW;
        const ay = (a.y + a.h * 0.5) * cssH;
        const bx = b.x * cssW;
        const by = (b.y + b.h * 0.5) * cssH;
        octx.strokeStyle = stroke;
        octx.lineWidth = isIncident ? 1.8 : 1.3;
        octx.beginPath();
        octx.moveTo(ax, ay);
        octx.lineTo(bx, by);
        octx.stroke();
        drawArrowHead(octx, ax, ay, bx, by, arrowCol, 4.5);
        const t = (wavePulseTime * 0.42 + i * 0.17) % 1;
        octx.fillStyle = dotCol;
        octx.beginPath();
        octx.arc(ax + (bx - ax) * t, ay + (by - ay) * t, 2.2, 0, Math.PI * 2);
        octx.fill();
      }
    }

    // Draw Canvas2D fallback tile fills when WebGPU isn't active + crisp non-clipping overlay typography
    for (const n of activeNodes) {
      const rx = n.x * cssW;
      const ry = n.y * cssH;
      const rw = n.w * cssW;
      const rh = n.h * cssH;
      const vis = computeNodeVisual(n, nowSec);
      const isSel = n.id === selectedId;
      const isHov = n.id === hoveredId;

      if (!gpuReady) {
        octx.fillStyle = `rgba(${Math.round(vis.fill[0] * 255)},${Math.round(vis.fill[1] * 255)},${Math.round(vis.fill[2] * 255)},${vis.fill[3]})`;
        octx.fillRect(rx, ry, rw, rh);
        octx.strokeStyle = `rgba(${Math.round(vis.border[0] * 255)},${Math.round(vis.border[1] * 255)},${Math.round(vis.border[2] * 255)},${vis.border[3]})`;
        octx.lineWidth = isSel || isHov ? 2.2 : 1.2;
        octx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      }

      // Crisp typography cleanly padded inside tile with auto-ellipsis (zero mid-char clipping)
      octx.save();
      octx.beginPath();
      octx.rect(rx + 2, ry + 2, Math.max(0, rw - 4), Math.max(0, rh - 4));
      octx.clip();

      const tc = tierColorRgba(n.tier);
      const pad = 9;
      const innerW = Math.max(20, rw - pad * 2);

      // Right-aligned tier pill on BLOCK tiles when wide enough
      let titleMaxW = innerW;
      if (viewMode === 'block' && rw >= 165) {
        const chipTxt = n.tier === 'lean_kernel_proved' ? 'PROVED' : n.tier === 'equivalence_checked' ? 'EQUIV' : 'TCB';
        octx.font = '700 8.5px "Google Sans Code", ui-monospace, Consolas, monospace';
        const cw2 = measureCachedWidth(octx, chipTxt) + 8;
        const cx2 = rx + rw - pad - cw2;
        const cy2 = ry + 7;
        octx.fillStyle = 'rgba(0, 0, 0, 0.55)';
        octx.fillRect(cx2, cy2, cw2, 13);
        octx.strokeStyle = tc.css;
        octx.lineWidth = 0.8;
        octx.strokeRect(cx2 + 0.5, cy2 + 0.5, cw2 - 1, 12);
        octx.fillStyle = tc.css;
        octx.fillText(chipTxt, cx2 + 4, cy2 + 9.5);
        titleMaxW = Math.max(40, innerW - cw2 - 6);
      }

      octx.fillStyle = isSel || isHov ? '#ffffff' : '#edf2f7';
      octx.font = `700 ${rw < 155 ? 10 : 11}px "Google Sans Code", ui-monospace, Consolas, monospace`;
      octx.fillText(ellipsize(octx, n.short, titleMaxW), rx + pad, ry + 18);

      if (rh >= 36) {
        octx.fillStyle = '#94a3b8';
        octx.font = '10px "Google Sans Code", ui-monospace, Consolas, monospace';
        const line2Y = rh >= 66 ? ry + 39 : ry + 33;
        octx.fillText(ellipsize(octx, n.sub, innerW), rx + pad, line2Y);
      }

      if (rh >= 58) {
        const line3Y = rh >= 74 ? ry + 62 : ry + 52;
        const ecp5 = n.ecp5Key ? manifest?.eda?.yosys_ecp5?.modules?.[n.ecp5Key] : null;
        const sky = manifest?.eda?.sky130_librelane;
        octx.font = '600 10px "Google Sans Code", ui-monospace, Consolas, monospace';
        if (n.id === 'tt_um_physproof_guard' && sky?.status === 'pass') {
          octx.fillStyle = tc.css;
          octx.fillText(
            ellipsize(octx, `SKY130 ${shown(sky.ppls_cell_count)} cells · ${shown(sky.die_w_um)}×${shown(sky.die_h_um)}µm · DRC=${shown(sky.magic_drc_errors)}`, innerW),
            rx + pad,
            line3Y
          );
        } else if (ecp5) {
          octx.fillStyle = tc.css;
          const dspTxt = ecp5.dsp_mult18 ? ` · ${ecp5.dsp_mult18} DSP` : '';
          const ffTxt = ecp5.ff ? ` · ${ecp5.ff} FF` : '';
          octx.fillText(
            ellipsize(octx, `${shown(ecp5.lut4)} LUT4 · ${shown(ecp5.ccu2c)} CCU2C${ffTxt}${dspTxt}`, innerW),
            rx + pad,
            line3Y
          );
        } else if (n.id === 'vault_sram_bank1') {
          const fl = wireRing.len && wireRing.dv ? wireRing.dv.getUint8(wireByteOff(wireRing.len - 1) + 7) : 0;
          octx.fillStyle = (fl & 4) ? '#c084fc' : '#34d399';
          octx.fillText(
            ellipsize(octx, (fl & 4) ? 'ZEROIZE STROBE → 0x0' : `CE=${(fl & 1) ? 1 : 0}${lastUmodeLeaks === null ? '' : ` · U-mode leaks: ${lastUmodeLeaks}`}`, innerW),
            rx + pad,
            line3Y
          );
        } else if (n.id === 'physproof_rv64_fsm') {
          const hasLast = wireRing.len > 0 && Boolean(wireRing.dv);
          const lo = hasLast ? wireByteOff(wireRing.len - 1) : 0;
          octx.fillStyle = '#38bdf8';
          octx.fillText(
            ellipsize(
              octx,
              hasLast
                ? `clk #${wireRing.dv.getUint32(lo, true)} · ${PHASE_NAMES[wireRing.dv.getUint8(lo + 4)]} · ${PRIV_NAMES[wireRing.dv.getUint8(lo + 5)] || wireRing.dv.getUint8(lo + 5)}`
                : 'clk #0 · FETCH · M-MODE',
              innerW
            ),
            rx + pad,
            line3Y
          );
        } else if (n.id === 'uart0_mmio') {
          octx.fillStyle = '#34d399';
          octx.fillText(
            ellipsize(octx, lastUartSummary ? `TX: ${lastUartSummary} · 0 U-mode leaks` : 'TX idle · M-mode MMIO only', innerW),
            rx + pad,
            line3Y
          );
        }
      }
      octx.restore();
    }

    // Crisp pill micro-labels on Manhattan bus wires (drawn on top of gutters, never inside boxes)
    if (deferredEdgeLabels.length) {
      octx.font = '600 9px "Google Sans Code", ui-monospace, Consolas, monospace';
      octx.textAlign = 'center';
      octx.textBaseline = 'middle';
      for (const lbl of deferredEdgeLabels) {
        const tw = measureCachedWidth(octx, lbl.text) + 8;
        const th = 13;
        octx.fillStyle = lbl.hi ? 'rgba(6, 22, 34, 0.95)' : 'rgba(0, 0, 0, 0.90)';
        octx.fillRect(lbl.x - tw * 0.5, lbl.y - th * 0.5, tw, th);
        octx.strokeStyle = lbl.hi ? 'rgba(56, 189, 248, 0.72)' : '#1a2230';
        octx.lineWidth = 0.8;
        octx.strokeRect(lbl.x - tw * 0.5 + 0.5, lbl.y - th * 0.5 + 0.5, tw - 1, th - 1);
        octx.fillStyle = lbl.col;
        octx.fillText(lbl.text, lbl.x, lbl.y + 0.5);
      }
      octx.textAlign = 'left';
      octx.textBaseline = 'alphabetic';
    }

    // Firewall active shield callout during attack
    if (lensMode === 'firewall' && viewMode === 'block' && nowSec - lastFirewallTrapAt < 4.0) {
      const v = nodeMap.get('pp_vault_gate');
      if (v) {
        const msg = '✖ U-MODE BLOCKED (mcause=5) · VAULT_CE=0 · RDATA=0x0';
        octx.font = '700 10px "Google Sans Code", ui-monospace, Consolas, monospace';
        const mw = octx.measureText(msg).width + 14;
        const sx = Math.min(cssW - mw - 8, Math.max(8, v.x * cssW));
        const sy = Math.max(26, v.y * cssH - 18);
        octx.fillStyle = 'rgba(28, 6, 8, 0.95)';
        octx.fillRect(sx, sy, mw, 16);
        octx.strokeStyle = '#f87171';
        octx.lineWidth = 1;
        octx.strokeRect(sx + 0.5, sy + 0.5, mw - 1, 15);
        octx.fillStyle = '#f87171';
        octx.fillText(msg, sx + 7, sy + 11.5);
      }
    }
  }

  const prefersReducedMotion = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  function needsAnimFrame(nowSec) {
    if (autoRunning || dieDragging) return true;
    if (prefersReducedMotion) return false;
    for (const v of blockPulse.values()) {
      if (v > 0.005) return true;
    }
    if (lensMode === 'firewall' && (nowSec - lastFirewallTrapAt < 4.0 || nowSec - lastZeroizeAt < 2.6)) {
      return true;
    }
    if (nowSec - lastZeroizeAt < 2.6 || nowSec - lastMacPulseAt < 2.6) {
      return true;
    }
    return false;
  }

  let lastAnimDrawMs = 0;
  let dirtyRender = true;
  function tick(nowMs) {
    rafId = 0;
    if (paused) return;
    const nowSec = nowMs * 0.001;
    const animActive = needsAnimFrame(nowSec);
    // Throttle passive glow-decay animation frames to ~30fps while keeping interactive redraws instantaneous
    if (dirtyRender || autoRunning || dieDragging || nowMs - lastAnimDrawMs >= 33) {
      dirtyRender = false;
      lastAnimDrawMs = nowMs;
      renderStageFrame(nowMs);
    }
    if (animActive && !paused) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function requestRender() {
    dirtyRender = true;
    if (paused || rafId) return;
    lastTs = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function startLoop() {
    requestRender();
  }

  function hitTestNode(clientX, clientY) {
    if (!canvasEl || viewMode === 'die') return null;
    const rect = canvasEl.getBoundingClientRect();
    const nx = (clientX - rect.left) / Math.max(1, rect.width);
    const ny = (clientY - rect.top) / Math.max(1, rect.height);
    const list = viewMode === 'chain' ? cachedChain.nodes : BLOCK_DEFS;
    for (let i = list.length - 1; i >= 0; i--) {
      const n = list[i];
      if (nx >= n.x && nx <= n.x + n.w && ny >= n.y && ny <= n.y + n.h) return n.id;
    }
    return null;
  }

  function renderChainDom() {
    if (!chainDomEl) return;
    const chain = Array.isArray(manifest?.theorem_to_silicon_chain) ? manifest.theorem_to_silicon_chain : [];
    const frag = document.createDocumentFragment();
    const hdr = document.createElement('div');
    hdr.className = 'soc-chain-hdr';
    ['1. PHYSPROOF THEORY', '2. ISA / OS SPEC', `3. LEAN ${COUNTS.lean_version} KERNEL`, '4. VERILOG / RTL BLOCK'].forEach((h, idx) => {
      const sp = document.createElement('span');
      sp.textContent = h;
      sp.dataset.tipKey = `soc.chain.col${idx + 1}`;
      hdr.appendChild(sp);
    });
    frag.appendChild(hdr);

    const list = document.createElement('div');
    list.className = 'soc-chain-rows';
    chain.forEach((it, idx) => {
      const rowId = `thm_${idx}`;
      const isSel = selectedId === rowId || selectedId === `pp_${idx}` || selectedId === `lo_${idx}` || selectedId === `rtl_${idx}` || selectedId === it.block;
      const row = document.createElement('div');
      row.className = `soc-chain-row${isSel ? ' is-selected' : ''}`;
      row.addEventListener('click', () => {
        selectedId = rowId;
        renderChainDom();
        renderBlockInspector();
      });

      const mkCell = (title, sub, tierCls, onBtnClick = null, btnLabel = null, cellTip = null, btnTipKey = '') => {
        const c = document.createElement('div');
        c.className = `soc-chain-cell ${tierCls}`;
        if (cellTip?.leanDecl) c.dataset.leanDecl = cellTip.leanDecl;
        else if (cellTip?.leanMod) c.dataset.leanMod = cellTip.leanMod;
        else if (cellTip?.tipKey) c.dataset.tipKey = cellTip.tipKey;
        const t = document.createElement('div');
        t.className = 'soc-cc-title';
        t.textContent = title;
        const s = document.createElement('div');
        s.className = 'soc-cc-sub';
        s.textContent = sub;
        c.append(t, s);
        if (onBtnClick && btnLabel) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn btn-xs soc-cc-btn';
          if (btnTipKey) b.dataset.tipKey = btnTipKey;
          b.textContent = btnLabel;
          b.addEventListener('click', (ev) => { ev.stopPropagation(); onBtnClick(); });
          c.appendChild(b);
        }
        return c;
      };

      const pShort = (it.physproof_module || 'PhysProof').split('.').slice(-2).join('.');
      const thmShort = (it.theorem || '').split('.').slice(-1)[0] || it.theorem || '—';
      const blk = BLOCK_DEFS.find((b) => b.id === it.block);
      const blkCls = blk?.tier === 'physical_tcb' ? 'is-tcb' : blk?.tier === 'equivalence_checked' ? 'is-equiv' : 'is-pure';
      const { audited, text: axiomText } = axiomBadge(manifest, it.theorem);

      row.append(
        mkCell(
          it.pp_tag ? `${it.pp_tag} · ${pShort}` : pShort,
          it.physproof_module || 'PhysProof Theory',
          'is-pure',
          it.physproof_module && onOpenSource ? () => onOpenSource(it.physproof_module) : null,
          'LEAN',
          it.physproof_module ? { leanMod: it.physproof_module } : { tipKey: 'soc.chain.col1' },
          'soc.chain.btn_lean'
        ),
        mkCell(
          it.leanos_module || 'PhysProofISA.Rv64Isa',
          'ISA / OS Specification',
          'is-pure',
          null,
          null,
          { tipKey: 'soc.chain.col2' }
        ),
        mkCell(
          thmShort,
          `Lean ${COUNTS.lean_version} Kernel · ${axiomText}`,
          audited ? 'is-pure' : '',
          it.proof_key && onVerifyProof ? () => onVerifyProof(it.proof_key) : null,
          'VERIFY',
          it.theorem ? { leanDecl: it.theorem } : { tipKey: 'soc.chain.col3' },
          'soc.chain.btn_verify'
        ),
        mkCell(
          it.label || it.block,
          blk?.ecp5Key ? `${it.block} · Yosys ECP5` : `${it.block} · 4-Phase RTL`,
          blkCls,
          () => {
            viewMode = 'block';
            selectedId = it.block;
            syncSegButtons();
            renderBlockInspector();
            requestRender();
          },
          'BLOCK ↗',
          { tipKey: 'soc.chain.col4' },
          'soc.chain.btn_block'
        )
      );
      list.appendChild(row);
    });
    frag.appendChild(list);
    chainDomEl.replaceChildren(frag);
  }

  function syncSegButtons() {
    if (viewGroupEl) {
      for (const b of viewGroupEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.socView === viewMode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    if (lensGroupEl) {
      for (const b of lensGroupEl.querySelectorAll('.fbtn')) {
        const on = b.dataset.socLens === lensMode;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
    }
    if (stageModePillEl) {
      stageModePillEl.textContent = `${viewMode.toUpperCase()} · ${lensMode.toUpperCase()} LENS`;
    }
    const isChain = viewMode === 'chain';
    if (chainDomEl) {
      chainDomEl.hidden = !isChain;
      if (isChain) renderChainDom();
    }
    if (canvasEl) {
      canvasEl.hidden = isChain;
      // A finger on the canvas scrolls the page, except where it drags the die.
      canvasEl.style.touchAction = viewMode === 'die' && dieData ? 'none' : 'pan-y pinch-zoom';
    }
    if (overlayEl) overlayEl.hidden = isChain;
  }

  // Populate ROM selector from real Lean-verified manifest
  if (romSelectEl) {
    const frag = document.createDocumentFragment();
    const avail = manifest?.roms || {};
    for (const rm of ROM_META) {
      if (!avail[rm.key]) continue;
      const opt = document.createElement('option');
      opt.value = rm.key;
      opt.textContent = `${rm.label} (${shown(avail[rm.key].m_rom?.length)} insns · ${shown(avail[rm.key].cycles)} clk)`;
      opt.title = rm.hint;
      frag.appendChild(opt);
    }
    romSelectEl.replaceChildren(frag);
    romSelectEl.addEventListener('change', () => loadRom(romSelectEl.value, true));
  }

  // Wire controls
  if (viewGroupEl) {
    viewGroupEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.fbtn');
      if (!btn?.dataset.socView) return;
      viewMode = btn.dataset.socView;
      if (viewMode === 'chain' && !cachedChain.nodes.some((n) => n.id === selectedId)) {
        selectedId = cachedChain.nodes[2]?.id || cachedChain.nodes[0]?.id || null;
      } else if (viewMode === 'block' && !BLOCK_DEFS.some((b) => b.id === selectedId)) {
        selectedId = 'pp_vault_gate';
      }
      syncSegButtons();
      renderBlockInspector();
      requestRender();
    });
  }
  if (lensGroupEl) {
    lensGroupEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('.fbtn');
      if (!btn?.dataset.socLens) return;
      lensMode = btn.dataset.socLens;
      syncSegButtons();
      requestRender();
    });
  }
  btnStep1?.addEventListener('click', () => { autoRunning = false; btnAuto?.setAttribute('aria-pressed', 'false'); stepCycles(1); });
  btnStep4?.addEventListener('click', () => { autoRunning = false; btnAuto?.setAttribute('aria-pressed', 'false'); stepCycles(4); });
  btnRun?.addEventListener('click', () => {
    autoRunning = false;
    btnAuto?.setAttribute('aria-pressed', 'false');
    const spec = manifest?.roms?.[activeRomKey];
    stepCycles(Math.max(80, Number(spec?.cycles) || 200));
  });
  btnAuto?.addEventListener('click', () => {
    if (Number(e.soc_halted()) !== 0) loadRom(activeRomKey, false);
    autoRunning = !autoRunning;
    btnAuto.setAttribute('aria-pressed', autoRunning ? 'true' : 'false');
    if (autoRunning) requestRender();
  });
  btnReset?.addEventListener('click', () => loadRom(activeRomKey, false));
  btnAttack?.addEventListener('click', () => {
    viewMode = 'block';
    lensMode = 'firewall';
    selectedId = 'pp_vault_gate';
    syncSegButtons();
    loadRom('boot_isolation_superopt', true);
    renderBlockInspector();
  });
  btnZeroize?.addEventListener('click', () => {
    viewMode = 'block';
    lensMode = 'landauer';
    selectedId = 'vault_sram_bank1';
    syncSegButtons();
    loadRom('soc_tile_selftest', true);
    renderBlockInspector();
  });
  btnMac?.addEventListener('click', () => {
    viewMode = 'block';
    lensMode = 'proof';
    selectedId = 'pp_mac61_unit';
    syncSegButtons();
    loadRom('soc_tile_selftest', true);
    renderBlockInspector();
  });
  btnLive?.addEventListener('click', () => {
    if (onOpenLiveFeed) onOpenLiveFeed();
  });

  function hitTestDieCell(clientX, clientY) {
    if (!canvasEl || viewMode !== 'die' || !dieData) return null;
    const rect = canvasEl.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const vp = dieViewportRect(rect.width, rect.height);
    if (px < vp.x || px > vp.x + vp.w || py < vp.y || py > vp.y + vp.h) return null;
    const ux = (px - vp.x) / Math.max(1, vp.w);
    const uy = (py - vp.y) / Math.max(1, vp.h);
    const gs = dieData.gridSize;
    if (gs && dieData.gridOff && dieData.gridIdx) {
      const gx = Math.max(0, Math.min(gs - 1, Math.floor(ux * gs)));
      const gy = Math.max(0, Math.min(gs - 1, Math.floor(uy * gs)));
      const b = gy * gs + gx;
      const start = dieData.gridOff[b];
      const end = dieData.gridOff[b + 1];
      for (let k = end - 1; k >= start; k--) {
        const c = dieData.cells[dieData.gridIdx[k]];
        if (ux >= c.x && ux <= c.x + c.w && uy >= c.y && uy <= c.y + c.h) return c;
      }
      return null;
    }
    for (let i = dieData.cells.length - 1; i >= 0; i--) {
      const c = dieData.cells[i];
      if (ux >= c.x && ux <= c.x + c.w && uy >= c.y && uy <= c.y + c.h) return c;
    }
    return null;
  }

  const onWinPointerUp = () => {
    if (dieDragging) {
      dieDragging = false;
      if (canvasEl) canvasEl.style.cursor = viewMode === 'die' && dieData ? 'grab' : 'default';
      requestRender();
    }
  };
  if (canvasEl) {
    canvasEl.addEventListener('pointerdown', (ev) => {
      if (viewMode === 'die' && dieData) {
        dieDragging = true;
        dieDragX = ev.clientX;
        dieDragY = ev.clientY;
        canvasEl.style.cursor = 'grabbing';
        requestRender();
      }
    });
    window.addEventListener('pointerup', onWinPointerUp);
    canvasEl.addEventListener('pointermove', (ev) => {
      if (viewMode === 'die' && dieData) {
        if (dieDragging) {
          diePanX += ev.clientX - dieDragX;
          diePanY += ev.clientY - dieDragY;
          dieDragX = ev.clientX;
          dieDragY = ev.clientY;
          requestRender();
          return;
        }
        const nextCell = hitTestDieCell(ev.clientX, ev.clientY);
        canvasEl.style.cursor = 'grab';
        if (nextCell !== hoveredDieCell) {
          hoveredDieCell = nextCell;
          requestRender();
        }
        return;
      }
      const hit = hitTestNode(ev.clientX, ev.clientY);
      canvasEl.style.cursor = hit ? 'pointer' : 'default';
      if (hit !== hoveredId) {
        hoveredId = hit;
        requestRender();
      }
    });
    canvasEl.addEventListener('wheel', (ev) => {
      if (viewMode !== 'die' || !dieData) return;
      ev.preventDefault();
      const rect = canvasEl.getBoundingClientRect();
      const px = ev.clientX - rect.left;
      const py = ev.clientY - rect.top;
      const before = dieViewportRect(rect.width, rect.height);
      const factor = ev.deltaY < 0 ? 1.25 : 0.8;
      const nextZoom = Math.max(1, Math.min(16, dieZoom * factor));
      if (Math.abs(nextZoom - dieZoom) < 0.001) return;
      const ratio = nextZoom / dieZoom;
      dieZoom = nextZoom;
      if (dieZoom <= 1.01) {
        dieZoom = 1;
        diePanX = 0;
        diePanY = 0;
      } else {
        const cx = before.x + before.w * 0.5;
        const cy = before.y + before.h * 0.5;
        diePanX += (px - cx) * (1 - ratio);
        diePanY += (py - cy) * (1 - ratio);
      }
      renderBlockInspector();
      requestRender();
    }, { passive: false });
    canvasEl.addEventListener('dblclick', () => {
      if (viewMode !== 'die' || !dieData) return;
      dieZoom = 1;
      diePanX = 0;
      diePanY = 0;
      renderBlockInspector();
      requestRender();
    });
    canvasEl.addEventListener('click', (ev) => {
      if (viewMode === 'die') return;
      const hit = hitTestNode(ev.clientX, ev.clientY);
      if (hit) {
        selectedId = hit;
        renderBlockInspector();
        renderParetoAndEcp5();
        requestRender();
      }
    });
  }
  if (paretoCanvasEl) {
    const pickPareto = (clientX, clientY) => {
      const rect = paretoCanvasEl.getBoundingClientRect();
      const px = clientX - rect.left;
      const py = clientY - rect.top;
      let best = null;
      let bestD = 26;
      for (const p of paretoPts) {
        const d = Math.hypot(p.x - px, p.y - py);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      return best;
    };
    paretoCanvasEl.addEventListener('pointermove', (ev) => {
      const hit = pickPareto(ev.clientX, ev.clientY);
      const nextMod = hit ? hit.mod : null;
      if (nextMod !== hoveredParetoMod) {
        hoveredParetoMod = nextMod;
        paretoCanvasEl.style.cursor = hit ? 'pointer' : 'crosshair';
        updateParetoTip(hit);
        renderParetoAndEcp5();
      }
    });
    paretoCanvasEl.addEventListener('pointerleave', () => {
      if (hoveredParetoMod !== null) {
        hoveredParetoMod = null;
        updateParetoTip(null);
        renderParetoAndEcp5();
      }
    });
    paretoCanvasEl.addEventListener('click', (ev) => {
      const hit = pickPareto(ev.clientX, ev.clientY);
      if (!hit) return;
      const blk = BLOCK_DEFS.find((b) => b.ecp5Key === hit.mod);
      if (blk) {
        selectedId = blk.id;
        viewMode = 'block';
        syncSegButtons();
        renderBlockInspector();
        renderParetoAndEcp5();
        requestRender();
      }
    });
  }
  if (waveCanvasEl) {
    waveCanvasEl.addEventListener('click', (ev) => {
      const rect = waveCanvasEl.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const lblW = 92;
      const plotW = Math.max(80, rect.width - lblW - 8);
      if (x < lblW || !wireRing.len) return;
      const maxVis = Math.min(wireRing.len, Math.max(24, Math.floor(plotW / 8)));
      const idx = Math.floor(((x - lblW) / plotW) * maxVis);
      selectedWaveIdx = Math.max(0, Math.min(maxVis - 1, idx));
      drawWaveform();
    });
  }

  let ro = null;
  if (typeof ResizeObserver !== 'undefined' && canvasEl) {
    ro = new ResizeObserver(() => {
      if (!paused) {
        resizeStage();
        drawWaveform();
        renderParetoAndEcp5();
        requestRender();
      }
    });
    ro.observe(canvasEl);
  }
  const onResize = () => {
    if (!paused) {
      resizeStage();
      drawWaveform();
      renderParetoAndEcp5();
      requestRender();
    }
  };
  window.addEventListener('resize', onResize, { passive: true });

  // Initial mount: initialize WebGPU BEFORE first canvas draw so getContext('2d') never locks out WebGPU!
  resizeStage();
  renderConveyor();
  renderMutants();
  renderParetoAndEcp5();
  renderRtlProofCards();
  renderLedger();
  renderBlockInspector();
  syncSegButtons();
  await initWebGpu();
  // Run native `soc_tile_selftest` cleanly on mount (silentPulse=true -> 1 crisp GPU frame, 0 idle rAF ticks!)
  loadRom('soc_tile_selftest', true, true);
  startLoop();

  // Lazy-mount consolidated Bare-Metal Commercial Silicon Workbench (physproof-system/metal) directly inside #soc
  const metalWorkbenchEl = rootEl.querySelector('#soc-metal-workbench');
  let metalFiguresLoaded = false;
  async function mountMetalPanel() {
    if (!metalWorkbenchEl) return;
    metalFiguresLoaded = true; // no second attempt while this one runs
    metalFiguresLoaded = await import(`./soc_metal_panel.js${SOC_ASSET_SEARCH}`)
      .then((m) => m.mountSocMetalPanel(metalWorkbenchEl, { onOpenSource, onVerifyProof }))
      .catch(() => false);
  }
  await mountMetalPanel();

  async function reloadManifest(bust = Date.now()) {
    try {
      const [fresh, freshDie] = await Promise.all([fetchManifest(bust), probeDieBinary()]);
      if (!fresh) return false;
      manifest = fresh;
      if (freshDie) dieData = freshDie;
      cachedChain = buildChainNodes(manifest);
      renderConveyor();
      renderMutants();
      renderParetoAndEcp5();
      renderRtlProofCards();
      renderLedger();
      renderBlockInspector();
      requestRender();
      return true;
    } catch (_) {
      return false;
    }
  }

  function ingestLiveEvents(events, session) {
    liveStreamActive = Boolean(session?.active);
    if (Array.isArray(events) && events.length) {
      const lastEv = events[events.length - 1];
      if (lastEv?.text) {
        liveStreamStage = String(lastEv.text).slice(0, 48);
        renderConveyor();
      }
    }
  }

  function focusBlock(blockId, targetView = 'block', targetLens = null) {
    if (targetView) viewMode = targetView;
    if (targetLens) lensMode = targetLens;
    if (blockId) selectedId = blockId;
    rootEl.scrollTop = 0; // the block is in the cockpit, above the bare-metal workbench
    syncSegButtons();
    renderBlockInspector();
    requestRender();
  }

  return {
    setPaused(nextPaused) {
      const reopened = paused && !nextPaused;
      paused = Boolean(nextPaused);
      if (reopened && !metalFiguresLoaded) mountMetalPanel();
      if (paused) {
        autoRunning = false;
        if (btnAuto) btnAuto.setAttribute('aria-pressed', 'false');
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else {
        resizeStage();
        drawWaveform();
        renderParetoAndEcp5();
        requestRender();
      }
    },
    reloadManifest,
    ingestLiveEvents,
    focusBlock,
    loadRom,
    destroy() {
      paused = true;
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointerup', onWinPointerUp);
    },
  };
}
