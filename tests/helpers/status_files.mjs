/**
 * A bare-metal status file as physproof-system writes it since it reports only what a run has checked: the results of
 * the large test runs are records with a date, and a gate can also be `fail` or `not_run`, with the reason beside it.
 * `doc` is a file in the older format, where every number is in `metrics` and every gate is `pass`.
 */
export function withDatedRecords(doc) {
  const { metrics, gates, ...rest } = structuredClone(doc);
  const recorded_metrics = {};
  for (const [key, value] of Object.entries(metrics)) {
    if (/^(smt|trace2fsm)_/.test(key)) {
      const date = key.startsWith('smt_') ? '2026-12-17' : '2026-12-18';
      recorded_metrics[key] = { value, recorded: true, date, receipt: 'docs/metal/RECEIPT.md' };
    }
    if (/^(smt|trace2fsm|lrat0)_/.test(key)) delete metrics[key];
  }
  Object.assign(gates, { vcg_fuzz: 'fail', lean_nanoda: 'not_run', attest: 'not_run' });
  const gate_evidence = Object.fromEntries(Object.keys(gates).map((gate) => [gate, `why ${gate} has this state`]));
  return { ...rest, metrics, recorded_metrics, gates, gate_evidence };
}
