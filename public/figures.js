// PhysProof Live — Figures from loaded files
// A value that a file lacks shows as a dash, never as a number from the code. A real 0 stays 0.

export const MISSING = '—';

const grouped = (n) => n.toLocaleString('en-US');

/** A number as text, or a dash if it is missing. `format` adds the unit, so that a dash stands alone. */
export const fig = (value, format = grouped) => (Number.isFinite(value) ? format(value) : MISSING);

/** A number as the file has it, without thousands separators, or a dash if it is missing. */
export const plain = (value) => fig(value, String);

/** Whether all of these are numbers. Ask before computing: JavaScript reads a missing null as 0. */
export const has = (...values) => values.every(Number.isFinite);

/** For fig(): a fixed number of decimals and a unit. */
export const fixed = (digits, unit = '') => (n) => `${n.toFixed(digits)}${unit}`;

/** For fig(): a unit after the number, which gets thousands separators. */
export const unit = (text) => (n) => `${grouped(n)}${text}`;

/** One value divided by another. Undefined if one is missing: JavaScript would read a null as 0. */
export const ratioOf = (value, by) => (Number.isFinite(value) && Number.isFinite(by) && by !== 0 ? value / by : undefined);

/** What part of the total this is, in percent. Undefined if one of the two is missing or there is no total. */
export const percentOf = (part, total) =>
  Number.isFinite(part) && Number.isFinite(total) && total > 0 ? (100 * part) / total : undefined;

/** These values added up. Undefined if one is missing: JavaScript would read a null as 0. */
export const add = (...values) => (has(...values) ? values.reduce((a, b) => a + b, 0) : undefined);

/** One value added up over a list. Undefined if there is no list or an entry lacks the value. */
export function sumOf(list, pick) {
  const values = Array.isArray(list) ? list.map(pick) : [undefined];
  return values.every(Number.isFinite) ? values.reduce((a, b) => a + b, 0) : undefined;
}

/** What a check says about itself: true or "pass", or any other verdict in its own words. */
export function verdict(value) {
  if (value === true) return 'PASS';
  if (value === false) return 'FAIL';
  return typeof value === 'string' && value.trim() ? value.toUpperCase() : 'NO VERDICT';
}

/**
 * The proofs in the list of proofs by their key, or an empty map if it could not be loaded. Only this list has the current
 * size of a proof file, because the server takes it from the stored file.
 */
export async function loadProofs() {
  for (const url of ['/proofs.json', '/data/proofs.json']) {
    const list = await fetch(url).then((res) => (res.ok ? res.json() : null)).catch(() => null);
    if (Array.isArray(list?.proofs)) return new Map(list.proofs.map((proof) => [proof.key, proof]));
  }
  return new Map();
}

const STANDARD_AXIOMS = new Set(['propext', 'Classical.choice', 'Quot.sound']);

/** The axioms beyond the three standard ones of Lean, or undefined if no axioms were listed. */
export const customAxioms = (axioms) =>
  Array.isArray(axioms) ? [...new Set(axioms)].filter((name) => !STANDARD_AXIOMS.has(name)) : undefined;

/**
 * The axioms of a module in a build record, or undefined if nobody looked. `lake build` does not check axioms
 * and sends an empty list for every module; only a run with --profile asks Lean for them.
 */
export const checkedAxioms = (m) =>
  Array.isArray(m?.axioms) && (m.axioms.length || m.phase === 'lean-profile') ? m.axioms : undefined;

/** What a build measured in one module. Without --profile it sends 0 for elaboration, kernel and heartbeats. */
export function buildText(m) {
  const axioms = checkedAxioms(m);
  const listed = !axioms ? 'not checked' : axioms.length ? `[${axioms.join(', ')}]` : 'none';
  const profiled = (value, format) => fig(value || undefined, format);
  const times = `elab ${profiled(m.elab_ms, fixed(0, 'ms'))} · kernel ${profiled(m.kernel_ms, fixed(0, 'ms'))} · ${profiled(m.heartbeats)} hb`;
  return `COLAB BUILD: ${fig(ratioOf(m.elapsed_ms, 1000), fixed(2, 's'))} wall · ${times} · axioms ${listed}`;
}

/** The axioms of one theorem as badge text. */
export function axiomText(axioms) {
  const custom = customAxioms(axioms);
  if (!custom) return `${MISSING} ax`;
  if (custom.length) return `${custom.length} custom ax`;
  return axioms.length ? `${axioms.length} std ax` : '0 ax';
}
