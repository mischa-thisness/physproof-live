// #soc, #engine and the stats strip show only figures that they have loaded. These tests take values out of the
// files and look at what is still shown. tests/ui_bugs.test.mjs opens the views in Chrome with files that fail to load.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { summarizeSimMemory } from '../public/engine_ui.js';
import { summarizeMetalStatus } from '../public/metal_status.js';
import { axiomBadge, conveyorStages, dieResultLines, equivalenceOf, mutantScore } from '../public/soc_ui.js';
import { executeVerticalProofRay } from '../public/vertical_ray.js';
import { SSR_HYDRATE_IDS, ssrInjectHeaderMetrics } from '../src/ssr_hydrate.ts';
import { withDatedRecords, withoutRecordMarks } from './helpers/status_files.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const released = (name) => JSON.parse(fs.readFileSync(path.join(PUB, 'data', name), 'utf8'));

/** The path of every named value in a document, at every depth. */
function* pathsIn(node, at = []) {
  if (!node || typeof node !== 'object') return;
  for (const key of Object.keys(node)) {
    if (!Array.isArray(node)) yield [...at, key];
    yield* pathsIn(node[key], [...at, key]);
  }
}

function without(doc, at) {
  const copy = structuredClone(doc);
  delete at.slice(0, -1).reduce((node, key) => node[key], copy)[at.at(-1)];
  return copy;
}

const withNumbers = (doc, change) =>
  JSON.parse(JSON.stringify(doc), (_, value) => (typeof value === 'number' ? change(value) : value));

/** The document with a different value for every number, so that a number written into the code gives itself away. */
function withOtherNumbers(doc) {
  let count = 0;
  return withNumbers(doc, () => 100_001 * ++count);
}

const withOtherTexts = (doc) =>
  JSON.parse(JSON.stringify(doc), (key, value) => {
    if (typeof value !== 'string' || key === 'schema' || key === 'id' || value === 'pass') return value;
    if (/^\d{4}-\d\d-\d\d$/.test(value)) return value.replace(/^\d+/, '2031');
    return /^\d+\/\d+$/.test(value) ? '31/37' : `other ${value}`;
  });

const numbersIn = (texts) => Object.values(texts).join('\n').match(/\d[\d,]*(\.\d+)?/g) ?? [];

for (const [name, file, summarize, days] of [
  ['metal-status.json', released('metal-status.json'), summarizeMetalStatus, []],
  ['metal-status.json with dated records', withDatedRecords(released('metal-status.json')), summarizeMetalStatus, ['2031-12-17', '2031-12-18']],
  ['forge-status.json', released('forge-status.json'), summarizeSimMemory, Array(5).fill('2031-12-21')],
  ['forge-status.json without marks', withoutRecordMarks(released('forge-status.json')), summarizeSimMemory, []],
]) {
  test(`${name}: every figure comes from the file, or none is shown`, () => {
    assert.ok(summarize(file), 'the file has every figure');
    assert.equal(summarize(null), null, 'no figures without a file');

    const doc = withOtherTexts(withOtherNumbers(file));
    const figures = summarize(doc);
    assert.deepEqual(Object.entries(figures).filter(([key, day]) => key.endsWith('Day') && day).map(([, day]) => day), days);

    let needed = 0;
    for (const at of pathsIn(doc)) {
      const partial = summarize(without(doc, at));
      if (partial) assert.deepEqual(partial, figures, `no built-in value stands in for a missing ${at.join('.')}`);
      else needed++;
    }
    assert.ok(needed >= Object.keys(figures).length, `${needed} values are needed`);

    const zeros = summarize(withNumbers(doc, () => 0));
    for (const at of pathsIn(zeros)) {
      const value = at.reduce((node, key) => node[key], zeros);
      if (typeof value === 'number') assert.equal(value, 0, `a real 0 stays 0 in ${at.join('.')}`);
    }
  });
}

test('soc.json: the silicon view shows no number that the file does not give', () => {
  const doc = withOtherNumbers(released('soc.json'));
  const show = (manifest) => [
    ...conveyorStages(manifest).flatMap(({ metric, sub, badge }) => [metric, sub, badge]),
    mutantScore(manifest),
    ...dieResultLines(manifest).map((line) => line.replace(/SKY130A|ECP5|LUT4|CCU2C/g, '')),
    ...doc.theorem_to_silicon_chain.map(({ theorem }) => axiomBadge(manifest, theorem).text),
    ...Object.keys(doc.eda.yosys_ecp5.modules).flatMap((mod) => Object.values(equivalenceOf(manifest, mod))),
  ];
  const full = show(doc).map((text) => numbersIn([text]));
  assert.ok(new Set(full.flat()).size > 20, 'a full file gives the figures');
  assert.deepEqual(numbersIn(show({})), [], 'an empty file gives none');
  for (const at of pathsIn(doc)) {
    if (at.at(-2) === 'modules') continue; // one module less is a shorter list, not a missing figure
    const texts = show(without(doc, at));
    // Line by line, because "0 sorry" in one line would hide a built-in 0 in another.
    const extra = texts.flatMap((text, i) => numbersIn([text]).filter((number) => !full[i].includes(number)));
    assert.deepEqual(extra, [], `no built-in number stands in for a missing ${at.join('.')}`);
    assert.doesNotMatch(texts.join('\n'), /undefined|NaN|null/, `without ${at.join('.')}`);
  }
  for (const { metric, sub, badge } of conveyorStages({})) {
    assert.deepEqual([metric, sub, badge], ['NOT IN /soc.json', '', 'NO DATA']);
  }
});

/** The strip as the Worker writes it into the page. */
function stripOnServer(meta) {
  const page = SSR_HYDRATE_IDS.map((id) => `<b id="${id}"></b>`).join('');
  const html = ssrInjectHeaderMetrics(page, meta, 'SEA', 'HTTP/3', '1');
  return Object.fromEntries([...html.matchAll(/id="(stat-[a-z-]+)">([^<]*)</g)].map(([, id, text]) => [id, text]));
}

/** The strip as app.js writes it. app.js needs a browser, so only its populateHeader runs here, on a stand-in page. */
function stripInBrowser(meta) {
  const source = fs.readFileSync(path.join(PUB, 'app.js'), 'utf8');
  const cut = (from, to) => source.slice(source.indexOf(from), source.indexOf(to, source.indexOf(from)));
  const node = () => ({
    textContent: '',
    style: {},
    dataset: {},
    options: [],
    appendChild() {},
    replaceChildren(...kids) { this.textContent = kids.map((kid) => kid.textContent).join(''); },
  });
  const page = {};
  const scope = {
    meta,
    el: (id) => (page[id] ??= node()),
    document: { createElement: node, createDocumentFragment: node, createTextNode: (textContent) => ({ textContent }) },
    hudCompactTxtEl: (page['stat-compact'] = node()),
    qInput: null,
    areaFilter: -1,
    areaSelect: node(),
    watchAreasEl: node(),
    syncVendorUi() {},
  };
  const code = [
    cut('const fmtNum = ', 'const fmtAge = '),
    cut('function fmtCompactNum(', 'function fmtMsCompact('),
    cut('function populateHeader(', 'let logWasmModPromise'),
    'populateHeader();',
  ].join('\n');
  new Function(...Object.keys(scope), code)(...Object.values(scope));
  const strip = Object.entries(page).filter(([id]) => /^(stat|st)-/.test(id) && id !== 'stat-engine-sub');
  const titleOf = ({ title = '' }) => title.replace('100% Transitive pure', 'Transitive pure'); // a label, not a figure
  return Object.fromEntries(strip.flatMap(([id, item]) => [[id, item.textContent], [`${id} title`, titleOf(item)]]));
}

for (const [where, strip] of [['server', stripOnServer], ['browser', stripInBrowser]]) {
  test(`stats strip (${where}): a figure that meta.json lacks shows as a dash`, () => {
    const { stats, trust_surface } = withOtherNumbers(released('meta.json'));
    const meta = { ...released('meta.json'), stats, trust_surface };
    const inFile = (doc) => {
      const numbers = [...pathsIn({ stats: doc.stats, trust: doc.trust_surface })]
        .map((at) => at.slice(1).reduce((node, key) => node?.[key], at[0] === 'stats' ? doc.stats : doc.trust_surface))
        .filter((value) => typeof value === 'number');
      const { physproof, system } = doc.trust_surface ?? {};
      numbers.push(physproof?.forbidden_total + system?.forbidden_total);
      return new Set(numbers.flatMap((n) => [
        String(n), n.toLocaleString('en-US'), n.toFixed(1), (n / 1e3).toFixed(1), (n / 1e6).toFixed(1),
      ]));
    };

    const full = strip(meta);
    assert.ok(numbersIn(full).length >= 15 && !Object.values(full).join().includes('—'), 'the full file fills the strip');
    for (const at of [['stats'], ['trust_surface'], ...pathsIn({ stats, trust_surface })]) {
      const partial = without(meta, at);
      const shown = strip(partial);
      const known = inFile(partial);
      const extra = numbersIn(shown).filter((number) => !known.has(number));
      assert.deepEqual(extra, [], `no built-in number stands in for a missing ${at.join('.')}`);
      assert.doesNotMatch(Object.values(shown).join('\n'), /undefined|NaN|null/, `without ${at.join('.')}`);
    }

    const empty = strip({ ...meta, stats: {}, trust_surface: undefined });
    assert.deepEqual(numbersIn(empty), [], 'an empty file gives no figures');
    assert.equal(empty['stat-modules'], '—');
    const zeros = strip({ ...meta, ...withNumbers({ stats, trust_surface }, () => 0) });
    assert.deepEqual(numbersIn(zeros).filter((number) => Number(number) !== 0), [], 'a real 0 stays 0');
    assert.equal(zeros['stat-sorry'], '0');
  });
}

test('stats strip (browser): an unscanned physproof-system gives no counts', () => {
  const meta = released('meta.json');
  meta.trust_surface.system = { scanned: false }; // what extract_physproof.py writes without physproof-system
  const strip = stripInBrowser(meta);
  assert.equal(strip['st-ratchet-pill'], '— FORBIDDEN HOOKS');
  assert.doesNotMatch(strip['st-sys-line'], /\d/);
  assert.match(strip['st-pp-line'], /^0 impl_by/, 'PhysProof was scanned');
});

test('index.html: nothing states a figure before it is loaded', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  for (const id of [
    ...SSR_HYDRATE_IDS.filter((name) => name.startsWith('stat-')),
    ...['st-ratchet-pill', 'st-pp-line', 'st-sys-line'],
    ...['soc-mutant-pill', 'soc-hud-clk', 'soc-hud-vault', 'soc-hud-landauer', 'soc-uart-meta'],
  ]) {
    const [, text] = html.match(new RegExp(`id="${id}"[^>]*>([^<]*)<`)) ?? assert.fail(`#${id} is missing`);
    assert.doesNotMatch(text, /\d|SHIELDED/, `#${id} starts with "${text}"`);
  }
});

test('proof ray: a step passes only if its check ran and accepted the proof', async () => {
  const ray = { layers: [{ id: 'gate', kind: 'lrat_wasm' }, { id: 'next', kind: 'lrat_wasm' }] };
  for (const [verdict, ok, note] of [
    [null, false, /not loaded/],
    [{ ok: false, reason: 'EmptyClauseNotDerived' }, false, /REJECTED.*EmptyClauseNotDerived/],
    [{ ok: true, elapsedUs: 3, cnfCrcHex: 'b620cd46' }, true, /ADMITTED/],
  ]) {
    const seen = [];
    const run = await executeVerticalProofRay(ray, { verifyLratFn: () => verdict, onProgress: (p) => seen.push(p) });
    assert.equal(run.ok, ok);
    assert.deepEqual([run.layerResults.gate.status, run.layerResults.next.status], ok ? ['pass', 'pass'] : ['fail', 'idle']);
    assert.match(run.layerResults.gate.note, note);
    assert.equal(seen.at(-1).status, ok ? 'pass' : 'fail');
  }
});
