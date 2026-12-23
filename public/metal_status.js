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

// Two large test runs that the workflow does not repeat. Their results are in `recorded_metrics`, each with the day of
// the run. Older files have them in `metrics`, without a day.
const SMT_RUN = {
  smtTotal: 'smt_fuzz_total',
  smtDisagreements: 'smt_fuzz_disagreements',
  lratProofs: 'smt_lrat_verified',
  lratSteps: 'smt_lrat_steps',
};
const WALK_RUN = {
  walks: 'trace2fsm_walks',
  walkSteps: 'trace2fsm_steps',
  walkMismatches: 'trace2fsm_mismatches',
};

const isText = (value) => typeof value === 'string' && value.trim() !== '';
const isDay = (value) => /^\d{4}-\d\d-\d\d$/.test(value);
const listOf = (value) => (Array.isArray(value) ? value : []);

function romText(bytes) {
  if (bytes === null) return 'unbuilt';
  return Number.isFinite(bytes) ? `${bytes.toLocaleString('en-US')} B ROM` : '';
}

/** The figures of a test run and its day, which is '' if the file gives none. A record without a day counts as missing. */
function resultOf(run, doc) {
  const figures = {};
  const days = new Set();
  for (const [name, key] of Object.entries(run)) {
    const record = doc.recorded_metrics?.[key];
    if (record) days.add(record.date);
    figures[name] = !record ? doc.metrics?.[key] : isDay(record.date) ? record.value : undefined;
  }
  return { figures, day: [...days].join(', ') };
}

/** Everything the two views show from the file, or null if any of it is missing. */
export function summarizeMetalStatus(doc) {
  if (doc?.schema !== 'vm-status-v1') return null;
  const smt = resultOf(SMT_RUN, doc);
  const walk = resultOf(WALK_RUN, doc);
  const numbers = { crates: doc.crate_count, ...smt.figures, ...walk.figures };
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
  // A gate that did not pass has to say why.
  const gateReasons = Object.fromEntries(
    GATE_IDS.filter((id) => gates[id] !== 'pass').map((id) => [id, doc.gate_evidence?.[id]])
  );

  const complete =
    Object.values(numbers).every(Number.isFinite) &&
    ISA_IDS.every((id) => isas[id]) &&
    Object.values(isas).every(({ pcbmBytes, ...texts }) => Number.isFinite(pcbmBytes) && Object.values(texts).every(isText)) &&
    [doc.commit_sha_short, ...[metric, gates, gateReasons].flatMap(Object.values)].every(isText);
  return complete
    ? { ...numbers, smtDay: smt.day, walkDay: walk.day, commit: doc.commit_sha_short, isas, metric, gates, gateReasons }
    : null;
}

/** Loads the file. A failed load gives null and isn't kept, so the next call asks again. */
export async function loadMetalStatus() {
  try {
    const res = await fetch('/metal-status.json', { credentials: 'same-origin' });
    const raw = res.ok ? await res.json() : null;
    const figures = raw ? summarizeMetalStatus(raw) : null;
    const stage0TcbSloc = Number.isFinite(raw?.metrics?.stage0_tcb_verifier_sloc) ? raw.metrics.stage0_tcb_verifier_sloc : null;
    const stage0TcbCeiling = Number.isFinite(raw?.metrics?.stage0_tcb_sloc_ceiling) ? raw.metrics.stage0_tcb_sloc_ceiling : null;
    return figures && { ...figures, stage0TcbSloc, stage0TcbCeiling, live: res.headers.get('X-Corpus-Source') === 'r2' };
  } catch (_) {
    return null;
  }
}
