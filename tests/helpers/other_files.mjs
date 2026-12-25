// The released data files with other values or without some, for the tests that ask where a figure on the site comes from.
import fs from 'node:fs';
import path from 'node:path';

const DATA = path.resolve(import.meta.dirname, '..', '..', 'public', 'data');

export const released = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));

/** The path of every named value in a document, at every depth. */
export function* pathsIn(node, at = []) {
  if (!node || typeof node !== 'object') return;
  for (const key of Object.keys(node)) {
    if (!Array.isArray(node)) yield [...at, key];
    yield* pathsIn(node[key], [...at, key]);
  }
}

export function without(doc, at, value) {
  const copy = structuredClone(doc);
  const node = at.slice(0, -1).reduce((parent, key) => parent[key], copy);
  if (value === undefined) delete node[at.at(-1)];
  else node[at.at(-1)] = value;
  return copy;
}

/** The two ways a file can lack a value: it is left out, or it is null, which JavaScript counts as 0. */
export const lacking = (doc, at) => [without(doc, at), without(doc, at, null)];

export const withNumbers = (doc, change) =>
  JSON.parse(JSON.stringify(doc), (_, value) => (typeof value === 'number' ? change(value) : value));

/** The document with a different value for every number, so that a number written into the code gives itself away. */
export function withOtherNumbers(doc) {
  let count = 0;
  return withNumbers(doc, () => 100_001 * ++count);
}

// Programs, times and ids. A view cannot run or sort these if they change.
const NOT_FIGURES = /^(words|umode_words|domain_b_words|umode_offset|domain_b_offset|schema|cells|flags|id|seq|ts|\w+_(at|seq|seen))$/;

/**
 * The document with other numbers that a view can still draw: each about twice as large, and other digits in each
 * sentence. With `missing`, every number is null instead.
 */
export function withOtherFigures(doc, { missing = false } = {}) {
  const change = (value, key) => {
    if (NOT_FIGURES.test(key)) return value;
    if (Array.isArray(value)) return value.map((item) => change(item, ''));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, change(v, k)]));
    if (typeof value === 'number') {
      if (missing) return null;
      return Number.isInteger(value) ? value * 2 + 3 : Number((value * 1.5 + 0.25).toPrecision(7));
    }
    if (typeof value !== 'string') return value;
    if (/^\d+\/\d+$/.test(value)) return '31/37';
    // Commit ids without digits: a view may show the start of one, and it would count as a figure.
    if (/^([0-9a-f]{7}|[0-9a-f]{40})$/.test(value)) return value.replace(/\d/g, (digit) => 'abcdef'[digit % 6]);
    // "5sig" and "2^" say what a number means, and some views look for them.
    return /\s/.test(value) ? value.replace(/\d+(?:sig|\^)|\d/g, (found) => (found.length > 1 ? found : (Number(found) + 1) % 10)) : value;
  };
  return change(doc, '');
}

/**
 * The sweep file with everything that its view can show. Two of the instruments and some results have invented values here,
 * so that a view with fixed figures in its code is noticed.
 */
export function wholeSweep() {
  const doc = released('lab-sweep.json');
  const boxes = ['safe', 'unsafe', 'ball'].map((status, i) => ({ x0: i / 4, x1: i / 4 + 0.25, y0: 0, y1: 0.25, status }));
  const plant = { leaves_total: 61, certified_pct: 98.5, ibp_safe_pct: 7.25, crown_vs_ibp_ugap_ratio: 48.75, bab_boxes: boxes, ibp_boxes: boxes };
  const scan = (name, hits) => ({ id: name, seq: hits, lane: 'C3a', kind: 'c3a_mc', summary: `25M ${name} 25,000,000/25,000,000 (E[N(1)]=3.15, 5sig=${hits})` });
  return {
    ...doc,
    pools: { ...doc.pools, u3: { pool: 'U3', sku: 'T4', status: 'COMPLETE', lane: 'Instrument 4', cu_used: 0.34, vram_used_mb: 5120, vram_total_mb: 15360 } },
    canaries: [...doc.canaries, { id: 'non-kraft', lane: 'MDL', name: 'non_kraft_weights', verdict: 'KILLED', detail: 'The weights add up to too much: sum(2^-d) = 517.5' }],
    frames: [...doc.frames, scan('Exact Poisson LLR', 379), scan('Profiled CUDA LEE', 78917)],
    ctrl: {
      status: 'KERNEL_VERIFIED',
      phase: 'Lean has checked 61 leaves',
      kernel_authority: 0,
      lean_axioms: 0,
      cegis_steps: 17500,
      cegis_target: 18500,
      mutants_killed: 11,
      mutants_total: 12,
      systems: Object.fromEntries(['quadrotor3d12d', 'maglev3d16d', 'orbital20d'].map((id) => [id, { ...plant, name: id, label: `Plant ${id}` }])),
    },
    mdl: {
      status: 'COMPLETED',
      phase: '29 of 31 models are trained',
      models_done: 29,
      models_total: 31,
      kl_collapse_ratio: 14.5,
      uz_inv_boost: 2.75,
      bdag_mdl_bits: 0.375,
      null_trials_done: 475000,
      null_trials_target: 525000,
      pareto_points: [2, 4, 8].map((r, i) => ({ r_t: r, r_s: 16 * r, mdl_bits: 3.5 - i, nll_bits: 3.25 - i, kl_bits: 626, val_acc: 14.5, e_phys: 3, is_pareto_opt: i === 2 })),
      null_calibration: [['non_kraft', 0.305], ['plain_bdag', 0.0115], ['unit_chart', 0.0095]].map(([id, fpr]) => ({ id, label: id, fpr })),
      savi_race: [1, 2, 3].map((t) => ({ t, unit_bdag: t / 8, plain_bdag: t / 16, var_ut: 0 })),
    },
  };
}

/** Every text in a document. */
export function textsIn(doc) {
  const found = new Set();
  JSON.stringify(doc, (_, value) => {
    if (typeof value === 'string') found.add(value);
    return value;
  });
  return found;
}

/** Every number in a document, also those within a text, and the instructions and bytes of a program that a page may count. */
export function figuresIn(doc) {
  const found = new Set();
  JSON.stringify(doc, (key, value) => {
    if (/words$/.test(key) && Array.isArray(value)) found.add(value.length).add(4 * value.length);
    if (typeof value === 'number') found.add(value);
    if (typeof value === 'string') for (const figure of value.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) found.add(Number(figure.replaceAll(',', '')));
    return value;
  });
  return found;
}
