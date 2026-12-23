// PhysProof Live — The figures of /metal-status.json, for #soc and #engine
// Both views show a figure only if the loaded file carries it. A file that can't
// be read, or lacks one of these values, gives null and never a default.

const ISA_IDS = ['rv64gc', 'aarch64', 'x86_64'];
const SUBSYSTEM_IDS = [
  'lrat0-lean',
  'stage0-lrat-check',
  'rv64-stage0',
  'aarch64-stage0',
  'x86_64-stage0',
  'metal-smt',
  'trace2fsm',
  'wasm-cores',
];
const GATE_IDS = ['build', 'vcg_fuzz', 'lrat', 'lean_nanoda'];

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const listOf = (value) => (Array.isArray(value) ? value : []);

function romText(bytes) {
  if (bytes === null) return 'unbuilt';
  return Number.isFinite(bytes) ? `${bytes.toLocaleString('en-US')} B ROM` : '';
}

/** Everything the two views show from the file, or null if any of it is missing. */
export function summarizeMetalStatus(doc) {
  if (doc?.schema !== 'vm-status-v1') return null;
  const m = doc.metrics ?? {};
  const numbers = {
    crates: doc.crate_count,
    smtTotal: m.smt_fuzz_total,
    smtDisagreements: m.smt_fuzz_disagreements,
    lratProofs: m.smt_lrat_verified,
    lratSteps: m.smt_lrat_steps,
    walks: m.trace2fsm_walks,
    walkSteps: m.trace2fsm_steps,
    walkMismatches: m.trace2fsm_mismatches,
    wireMutantsKilled: m.lrat0_mutants_killed,
    lratAxioms: m.lrat0_axioms,
  };
  const isas = {};
  for (const isa of listOf(doc.isas)) {
    isas[isa?.id] = {
      name: isa?.name,
      stratum: isa?.maturity_stratum,
      target: isa?.target,
      mode: isa?.isolation_mode,
      isolation: isa?.isolation,
      rom: romText(isa?.rom_bytes),
      pcbmBytes: isa?.pcbm_bytes,
    };
  }
  const metric = Object.fromEntries(
    SUBSYSTEM_IDS.map((id) => [id, listOf(doc.subsystems).find((x) => x?.id === id)?.metric])
  );
  const gates = Object.fromEntries(GATE_IDS.map((id) => [id, doc.gates?.[id]]));

  const complete =
    Object.values(numbers).every(Number.isFinite) &&
    ISA_IDS.every((id) => isas[id]) &&
    Object.values(isas).every(({ pcbmBytes, ...texts }) => Number.isFinite(pcbmBytes) && Object.values(texts).every(isText)) &&
    [doc.commit_sha_short, ...Object.values(metric), ...Object.values(gates)].every(isText);
  return complete ? { ...numbers, commit: doc.commit_sha_short, isas, metric, gates } : null;
}

/** Loads the file. A failed load gives null and isn't kept, so the next call asks again. */
export async function loadMetalStatus() {
  try {
    const res = await fetch('/metal-status.json', { credentials: 'same-origin' });
    const figures = res.ok ? summarizeMetalStatus(await res.json()) : null;
    return figures && { ...figures, live: res.headers.get('X-Corpus-Source') === 'r2' };
  } catch (_) {
    return null;
  }
}
