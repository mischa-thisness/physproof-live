// The site shows only figures that it has loaded. These tests take values out of the files and look at what is still
// shown. tests/every_view.test.mjs opens every view in Chrome, also with files that fail to load. The functions here are
// the ones it cannot see, because their texts need a click, or the ones whose faults it would report less clearly.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { controlFigures } from '../public/control_ui.js';
import { summarizeBench, summarizeForgeStatus } from '../public/engine_ui.js';
import { add, axiomText, buildText, checkedAxioms, fig, fixed, has, percentOf, plain, ratioOf, sumOf, verdict } from '../public/figures.js';
import { GLOSSARY_ENTRIES, glossaryMetrics } from '../public/glossary_data.js';
import { computeLiveEbMatrix, estimateExpeditionProgress } from '../public/journal.js';
import { extractReportStats, fmtMs, heavyAuditRamLabel } from '../public/kernel_ui.js';
import { runBbpHexSpigot } from '../public/lab_pi.js';
import { computeBridgeMetrics } from '../public/lab_v2.js';
import { zetaStatusMeta } from '../public/lab_zeta.js';
import { formatLeanHoverTip } from '../public/lean_tips.js';
import { describeDispatches, reconcileLiveHello, shouldMarkTelemetryHydratedAll } from '../public/live_gap_sync.js';
import { filesPerHour } from '../public/live_machines.js';
import { analyzeComputeBuild, analyzeFleetRuns } from '../public/live_ui.js';
import { summarizeMetalStatus } from '../public/metal_status.js';
import { formatNoetheronReport } from '../public/noetheron_ui.js';
import { canSimulate, evalLyapunovV, evalQ411Controller, stepPhase2Dynamics } from '../public/phase2_sim.js';
import { theoremScore } from '../public/riscv_ui.js';
import { axiomBadge, conveyorStages, ctMulBadge, dieResultLines, equivalenceOf, mutantResult, mutantScore } from '../public/soc_ui.js';
import { executeVerticalProofRay } from '../public/vertical_ray.js';
import { SSR_HYDRATE_IDS, ssrInjectHeaderMetrics } from '../src/ssr_hydrate.ts';
import { lacking, pathsIn, released, withNumbers, withOtherFigures, withOtherNumbers, without } from './helpers/other_files.mjs';
import { withDatedRecords } from './helpers/status_files.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');

const withOtherTexts = (doc) =>
  JSON.parse(JSON.stringify(doc), (key, value) => {
    if (typeof value !== 'string' || key === 'schema' || key === 'id' || value === 'pass') return value;
    if (/^\d{4}-\d\d-\d\d$/.test(value)) return value.replace(/^\d+/, '2031');
    return /^\d+\/\d+$/.test(value) ? '31/37' : `other ${value}`;
  });

const numbersIn = (texts) => Object.values(texts).join('\n').match(/\d[\d,]*(\.\d+)?/g) ?? [];

/** Every text and number in a result, with its place. */
const leavesOf = (node, at = '') =>
  node && typeof node === 'object' ? Object.entries(node).flatMap(([key, value]) => leavesOf(value, `${at}.${key}`)) : [[at, node]];

/** The places in a result that have a number. */
const measured = (result) => leavesOf(result).filter(([, value]) => Number.isFinite(value)).map(([at]) => at.slice(1));

/** Whichever value the file lacks, `show` gives no number that is not at the same place with the whole file. */
function makesNothingUp(file, show) {
  const full = new Map(leavesOf(show(file)));
  for (const at of pathsIn(file)) {
    for (const partial of lacking(file, at)) {
      for (const [place, text] of leavesOf(show(partial))) {
        const known = numbersIn([full.get(place)]);
        const extra = numbersIn([text]).filter((number) => !known.includes(number));
        assert.deepEqual(extra, [], `no built-in number in ${place} stands in for a missing ${at.join('.')}`);
        assert.doesNotMatch(String(text), /undefined|NaN|null/, `${place} without ${at.join('.')}`);
      }
    }
  }
}

test('figures.js: a missing value stays missing, and a real 0 stays 0', () => {
  for (const missing of [undefined, null, NaN, '7']) {
    assert.deepEqual([fig(missing), plain(missing), fig(missing, fixed(2, ' ms'))], ['—', '—', '—']);
    const computed = [ratioOf(missing, 2), ratioOf(2, missing), percentOf(missing, 2), percentOf(2, missing), add(1, missing)];
    computed.push(sumOf([1, missing], (value) => value), missing === '7' ? undefined : sumOf(missing, Number));
    assert.deepEqual(new Set(computed), new Set([undefined]), `nothing is computed from ${missing}`);
    assert.equal(has(1, missing), false);
  }
  assert.deepEqual([fig(0), plain(0), fig(0, fixed(1, ' ms')), fig(1234), plain(1234)], ['0', '0', '0.0 ms', '1,234', '1234']);
  assert.deepEqual([ratioOf(0, 5), percentOf(0, 5), add(0, 0), sumOf([], Number), has(0)], [0, 0, 0, 0, true]);
  assert.deepEqual([true, false, 'partial pass', undefined, null, '', 1].map(verdict), [
    ...['PASS', 'FAIL', 'PARTIAL PASS'],
    ...['NO VERDICT', 'NO VERDICT', 'NO VERDICT', 'NO VERDICT'],
  ]);
  assert.deepEqual([undefined, [], ['propext'], ['propext', 'cheat']].map(axiomText), ['— ax', '0 ax', '1 std ax', '1 custom ax']);
  assert.equal(checkedAxioms({ axioms: [] }), undefined, 'lake build sends an empty list and has checked nothing');
  assert.deepEqual(checkedAxioms({ axioms: [], phase: 'lean-profile' }), []);

  const module = { phase: 'build', elapsed_ms: 12_500, elab_ms: 0, kernel_ms: 0, heartbeats: 0, axioms: [] };
  assert.equal(buildText(module), 'COLAB BUILD: 12.50s wall · elab — · kernel — · — hb · axioms not checked');
  const profiled = { ...module, phase: 'lean-profile', elab_ms: 7, kernel_ms: 5, heartbeats: 9000 };
  assert.equal(buildText(profiled), 'COLAB BUILD: 12.50s wall · elab 7ms · kernel 5ms · 9,000 hb · axioms none');
  assert.match(buildText({ ...profiled, axioms: ['propext', 'cheat'] }), / · axioms \[propext, cheat\]$/);
});

test('figures.js is always loaded with the version of the page', () => {
  // Browsers keep a script for a day. Without the version, a new view could meet the old helper.
  const users = fs.readdirSync(PUB).filter((name) => name.endsWith('.js') && !name.startsWith('glossary_') && fs.readFileSync(path.join(PUB, name), 'utf8').includes('/figures.js'));
  assert.ok(users.length > 15, `${users.length} scripts use it`);
  for (const name of users) {
    const [, how] = fs.readFileSync(path.join(PUB, name), 'utf8').match(/import\(([^;\n]*\/figures\.js[^;\n]*)/) ?? assert.fail(`${name} imports it without the version`);
    assert.match(how, /^(assetUrl\('|`)\.\/figures\.js('\)|\$\{(new URL\(import\.meta\.url\)\.search|\w*ASSET_SEARCH)\}`)\)/, name);
  }
});

for (const [name, file, summarize, days] of [
  ['metal-status.json', released('metal-status.json'), summarizeMetalStatus, []],
  ['metal-status.json with dated records', withDatedRecords(released('metal-status.json')), summarizeMetalStatus, ['2031-12-17', '2031-12-18']],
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

for (const [name, summarize] of [['forge-status.json', summarizeForgeStatus], ['bench-v1.json', summarizeBench]]) {
  test(`${name}: every figure comes from the file, or none is shown`, () => {
    const file = released(name);
    const full = new Map(leavesOf(summarize(file)));
    assert.equal(summarize(null), null, 'no figures without a file');
    let needed = 0;
    for (const at of pathsIn(file)) {
      const partial = summarize(without(file, at));
      if (!partial) needed++;
      else for (const [place, value] of leavesOf(partial)) if (value) assert.deepEqual(value, full.get(place), `${place} without ${at.join('.')}`);
    }
    assert.ok(needed >= [...full.values()].filter(Number.isFinite).length, `${needed} values are needed`);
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
    for (const texts of lacking(doc, at).map(show)) {
      // Line by line, because "0 sorry" in one line would hide a built-in 0 in another.
      const extra = texts.flatMap((text, i) => numbersIn([text]).filter((number) => !full[i].includes(number)));
      assert.deepEqual(extra, [], `no built-in number stands in for a missing ${at.join('.')}`);
      assert.doesNotMatch(texts.join('\n'), /undefined|NaN|null/, `without ${at.join('.')}`);
    }
  }
  for (const { metric, sub, badge } of conveyorStages({})) {
    assert.deepEqual([metric, sub, badge], ['NOT IN /soc.json', '', 'NO DATA']);
  }
});

test('#control: every figure comes from its files, or it is a dash', () => {
  const { sha256, leaves_count, counts } = JSON.parse(fs.readFileSync(path.join(PUB, 'control-cert.json'), 'utf8'));
  const systems = Object.entries(released('phase2-controllers.json').systems).map(([id, { cert, rho_fraction }]) => [id, { cert, rho_fraction }]);
  const files = {
    cert: { sha256, leaves_count, counts },
    phase2: { systems: Object.fromEntries(systems) },
    proofs: { proofs: released('proofs.json').proofs.filter(({ key }) => /^neural_duffing|^cartpole4d/.test(key)) },
  };
  const figures = controlFigures(files);
  assert.doesNotMatch(Object.values(figures).join(), /—/, 'the released files have every figure');
  const others = controlFigures(withOtherFigures(files));
  for (const [name, text] of Object.entries(figures)) {
    if (!name.startsWith('sha')) assert.notEqual(others[name], text, `${name} is not written into the code`);
  }
  makesNothingUp(withOtherFigures(files), controlFigures);
  assert.deepEqual(new Set(Object.values(controlFigures())), new Set(['—', '—, rho=—']), 'no figures without files');
});

test('glossary: every figure in the texts comes from meta.json, or it is a dash', () => {
  const { trust_contracts, trust_surface, stats: { project_modules, audited_vendored_modules } } = released('meta.json');
  const meta = { trust_contracts, trust_surface, stats: { project_modules, audited_vendored_modules } };
  const used = new Set(JSON.stringify(GLOSSARY_ENTRIES).match(/(?<=\{\{)\w+(?=\}\})/g));
  assert.ok(used.size >= 5);
  const figures = glossaryMetrics(meta);
  assert.deepEqual([...used].filter((name) => !/\d/.test(figures[name])), [], 'formatGlossaryProse would fill these from the code');
  const others = glossaryMetrics(withOtherFigures(meta));
  for (const name of used) assert.notEqual(others[name], figures[name], `${name} is not written into the code`);
  makesNothingUp(withOtherFigures(meta), glossaryMetrics);
  assert.deepEqual(new Set(Object.values(glossaryMetrics(null))), new Set(['—']));
});

test('#lab/v2: the bridges show no number that the campaign file does not give', () => {
  const run = withOtherFigures(released('lab-campaigns.json').campaigns.find(({ id }) => id === 'C2').headline_metrics);
  for (const id of ['B1', 'B2', 'B3', 'B4', 'B5', 'B6']) makesNothingUp({ run }, (file) => computeBridgeMetrics(id, file));
});

test('phase 2 simulation: it runs only with every value it needs', () => {
  const step = (sys) => {
    const u = evalQ411Controller(sys, sys.sample_initial_state);
    return [u, stepPhase2Dynamics(sys, sys.sample_initial_state, u), evalLyapunovV(sys, sys.sample_initial_state)];
  };
  for (const [id, sys] of Object.entries(released('phase2-controllers.json').systems)) {
    assert.equal(canSimulate(sys), true, id);
    for (const at of pathsIn(sys)) {
      for (const partial of lacking(sys, at)) {
        if (canSimulate(partial)) assert.deepEqual(step(partial), step(sys), `${id}: nothing stands in for a missing ${at.join('.')}`);
      }
    }
  }
  assert.equal(canSimulate(undefined), false);
});

test('cloud runs: no size, rate, cost or length without a measurement', () => {
  const modules = [{ module: 'A.One', status: 'ok' }, { module: 'A.Two', status: 'ok' }];
  const build = { run_id: 'colab-1', modules, samples: [{}, {}, {}, {}] };
  const counted = ['sampleCount', 'economics.modsTotal', 'economics.modsOk', 'economics.modsFail'];
  const { pareto, namespaces, ...analysis } = analyzeComputeBuild(build);
  assert.deepEqual(measured(analysis), counted, 'only what was counted here is a number');
  assert.deepEqual(measured({ ...pareto, ...namespaces }).filter((at) => /pct/i.test(at)), []);
  const advice = `${analysis.diagnosis.detail} ${analysis.economics.tierAdvice}`.replace('500ms', ''); // how often it measures
  assert.doesNotMatch(advice, /\d/, 'the advice names none either');

  const samples = [1, 2, 3, 4].map((n) => ({ ram_used_gb: n, disk_r_mbs: n, disk_w_mbs: n, net_rx_mbs: n, net_tx_mbs: n }));
  const { ram, disk, net } = analyzeComputeBuild({ samples });
  assert.deepEqual([ram.peak, disk.peakMbs, net.peakMbs], [4, 8, 8]);
  assert.deepEqual(measured([ram.slopeMbPerMin, disk.totalMb, net.totalMb]), [], 'samples without a time have no rate and no total');

  const { timeline, ...fleet } = analyzeFleetRuns([{ run_id: 'colab-1' }, { run_id: 'colab-2' }]);
  assert.deepEqual(measured(fleet), ['total', 'ok', 'fail', 'live', 'stalled']);
  assert.deepEqual(timeline.map(({ elapsedS, mods, cpu, ram }) => [elapsedS, mods, cpu, ram]), Array(2).fill(Array(4).fill(undefined)));

  assert.equal(filesPerHour(modules.length, undefined), undefined, 'two modules without any time are no rate');
  assert.equal(filesPerHour(modules.length, 7200_000), 1);
});

test('live rooms: a history counts as complete only if the server says so', () => {
  const hooks = { updateHistoryFooter() {}, scheduleOlderHydration() {} };
  for (const flag of [undefined, null, false]) {
    const room = { gapAfterSeq: 0 };
    reconcileLiveHello(room, { events: [{ seq: 1 }], has_more_before: flag }, 0, hooks);
    assert.equal(room.hydratedAll, flag === false, `has_more_before: ${flag}`);
    assert.equal(shouldMarkTelemetryHydratedAll({ has_more_events: flag }, {}, [{ seq: 1 }]), flag === false, `has_more_events: ${flag}`);
  }
});

test('DISPATCH filter: a list counts as empty only once it is loaded, and as complete only if the server says so', () => {
  const loaded = { loadedInitial: true, loading: false, backfilling: false, hasMoreBefore: false };
  const { shown, tip, summary, empty } = describeDispatches(0, loaded, '');
  assert.deepEqual([shown, tip], ['0 dispatches', '0 major dispatches & milestones across forever log']);
  assert.deepEqual([summary, empty], ['0 dispatches · DISPATCH', 'No [DISPATCH] milestones recorded in this room yet.']);
  assert.equal(describeDispatches(1, loaded, '').summary, '1 dispatch · DISPATCH');
  assert.equal(describeDispatches(0, loaded, 'cpt').empty, 'No matching dispatches for "cpt".');

  const partial = [
    [{ ...loaded, hasMoreBefore: true }, '0 dispatches so far · DISPATCH', '7 dispatches so far · DISPATCH', 'No matching dispatches for "cpt" so far.'],
    [{ ...loaded, backfilling: true }, '0 dispatches so far · indexing…', '7 dispatches so far · indexing…', 'Indexing historical dispatches across forever log…'],
    [{ loading: true }, 'LOADING DISPATCHES…', '7 dispatches so far · loading…', 'Loading major dispatches & milestones from forever log…'],
    ...[null, {}, { ...loaded, loadedInitial: false }].map((state) => [state, 'DISPATCHES NOT LOADED', '7 dispatches so far · REST NOT LOADED', 'Could not load the dispatches of this room. Choose the filter again to retry.']),
  ];
  for (const [state, without, withSome, message] of partial) {
    assert.deepEqual([describeDispatches(0, state, 'cpt').summary, describeDispatches(0, state, 'cpt').empty], [without, message]);
    const some = describeDispatches(7, state, '');
    assert.deepEqual([some.shown, some.tip, some.summary], ['7 dispatches so far', '7 major dispatches & milestones so far', withSome]);
  }
});

test('single figures and verdicts: without a value, each one says so', () => {
  const report = { allPassed: true, totalMs: 1, wasmBytes: 2048, rows: [{ kind: 'bdag', expectOk: true, rc: 0, digest: 'ab12', filename: 'f', bytes: 1, dtMs: 1 }] };
  const parity = (expectedHSig) => formatNoetheronReport({ ...report, expectedHSig }).match(/parity=([^)]*)/)[1];
  const spigot = { memory: { buffer: new ArrayBuffer(4) }, out_ptr: () => 0, pi_bbp_span: () => 1 };
  const atStart = (d) => runBbpHexSpigot(spigot, 0, 1, [{ d, hex8: '00000000' }]).matchedCheckpoint;
  const tip = (name, catalog) => { const { tag, body } = formatLeanHoverTip(name, catalog); return `${tag} ${body}`; };
  const osTip = (theorem) => tip('boots', { osThmByName: new Map([['boots', { name: 'boots', ...theorem }]]) });
  const closureTip = (proof) => tip('Soc.Cmos0', { proofByMod: new Map([['Soc.Cmos0', [{ key: 'cmos0_gate', tier: 'Tier-0 CIC₀', ...proof }]]]) });

  for (const [what, shown, expected] of [
    ['progress of an expedition', estimateExpeditionProgress({}), { pct: undefined, label: '—' }],
    ['a real 0 % of an expedition', estimateExpeditionProgress({ progress_pct: 0 }), { pct: 0, label: '0%' }],
    ['evidence matrix without the chronicle', computeLiveEbMatrix(null, null, [{ path: 'A' }]).counts, {}],
    ['time of a check', [fmtMs(undefined), fmtMs(null), fmtMs(0)], ['—', '—', '0.0ms']],
    ['memory of a heavy proof', heavyAuditRamLabel({}), undefined],
    ['what the kernel reported', measured(extractReportStats({})), []],
    ['theorems without counts', theoremScore([{ sorrys: null }]), { sorries: undefined, custom: undefined, clean: false }],
    ['theorems without sorry and axioms', theoremScore([{ sorrys: 0, axioms: [] }]), { sorries: 0, custom: 0, clean: true }],
    ['a partial pass is not a pass', zetaStatusMeta('PARTIAL PASS').key, 'audit'],
    ['a stage without a status', zetaStatusMeta(undefined).label, 'NO STATUS'],
    ['mutants', [true, false, null].map((killed) => mutantResult({ killed_by_lean: killed })), ['KILLED', 'SURVIVED', 'NO VERDICT']],
    ['digest to compare with', [parity(undefined), parity('ab12'), parity('cd34')], ['NOT CHECKED, no digest on file', 'EXACT', 'DRIFT']],
    ['π checkpoint without its position', [atStart(null), atStart(0).exactMatch], [null, true]],
  ]) {
    assert.deepEqual(shown, expected, what);
  }
  assert.match(osTip({}), /— sorry, axioms not on file/);
  assert.doesNotMatch(osTip({}), /zero-axiom/i);
  assert.match(osTip({ sorrys: 0, axioms: [] }), /0 sorry, 0 axioms.*Zero-axiom/s);
  assert.doesNotMatch(closureTip({}), /PURE|zero mathematical axioms/, 'the label of a proof is no result');
  assert.match(closureTip({ zero_axioms: true }), /PURE CIC₀/);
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
      for (const partial of lacking(meta, at)) {
        const shown = strip(partial);
        const known = inFile(partial);
        const extra = numbersIn(shown).filter((number) => !known.has(number));
        assert.deepEqual(extra, [], `no built-in number stands in for a missing ${at.join('.')}`);
        assert.doesNotMatch(Object.values(shown).join('\n'), /undefined|NaN|null/, `without ${at.join('.')}`);
      }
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

test('scripts: no result is typed in, such as 3/3 MUTANTS KILLED', () => {
  const typed = /(['"`])(?:(?!\1)[^\n$])*\b\d+\s?\/\s?\d+ (?:[A-Z]+ )*(?:KILLED|REFUTED|PASS|PASSED|PROVED|VERIFIED|CERTIFIED)\b/g;
  for (const name of fs.readdirSync(PUB).filter((file) => file.endsWith('.js'))) {
    assert.deepEqual(fs.readFileSync(path.join(PUB, name), 'utf8').match(typed) ?? [], [], `${name}: count and verdict have to come from a file`);
  }
});

test('the hints in a TRUST.md leave every count to the table that they explain', () => {
  const [hints] = fs.readFileSync(path.join(PUB, 'trust_explainers.js'), 'utf8').split('function applyTip');
  const noCounts = /^\s*\/\/.*|\$\{[^}]*\}|gate 15|HTTP 400|130 nm|100%|<= \d+ (?:MiB|MB|s)\b/gim;
  const inDigits = /(?<![\w.#-])(?:[5-9]|\d[\d,]*\d)\b(?!\.?\w|-)/;
  const inWords = /\b(?:five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty(?:-\w+)?|hundred|thousand)\b/;
  const counts = hints.replace(noCounts, '').matchAll(new RegExp(`.{0,20}(?:${inDigits.source}|${inWords.source}).{0,20}`, 'gi'));
  assert.deepEqual([...counts].map(([text]) => text), []);
});

test('#soc: the timing mutants of the multiplier are as good as their entries in the axiom audit', () => {
  const names = ['mutant1_rs1_zero_leaks_timing', 'mutant2_rs2_zero_leaks_timing', 'mutant3_msb_branch_leaks_timing'];
  const audited = (count, axioms) => ({
    axiom_audit: { theorems: names.slice(0, count).map((name) => ({ theorem: `PhysProofSoC.CtMulMutantArena.${name}`, axioms, pure_kernel: true })) },
  });
  for (const missing of [undefined, {}, audited(0)]) assert.deepEqual(ctMulBadge(missing), { audited: false, text: 'NOT IN AXIOM AUDIT' });
  assert.deepEqual(ctMulBadge(audited(2, ['propext'])), { audited: false, text: '0 sorry · 1 std ax / NOT IN AXIOM AUDIT' });
  assert.deepEqual(ctMulBadge(audited(3, ['propext'])), { audited: true, text: '0 sorry · 1 std ax' });
  assert.equal(ctMulBadge(audited(3, ['sorryAx'])).audited, false);
});

test('index.html: nothing states a figure or a verdict before it is loaded', () => {
  const html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  // Settings, step sizes and labels. scripts/sync_copy_counts.py writes the number of proofs for each release.
  const fixedTexts = new Set([
    ...['mfp-grad-zero', 'mfp-grad-near', 'tel-jump-oldest', 'ghud-leg-foot', 'gscrub-speed'],
    ...['rv-atk-lock', 'rv-uart-hex', 'sql-snippet', 'soc-step-1', 'soc-step-4', 'ctrl-h-val', 'ctrl-step-btn'],
    ...['ctrl-phase-hdr', 'ctrl-osc-hdr', 'stack-proof-cnt'],
  ]);
  const names = /0x[\dA-F.x]+|\b(?:[A-Z][\w^]*\d\w*|LEAN 4)\b/gi; // such as 0x80000000, RV64GC or W^X
  const texts = [...html.matchAll(/\sid="([^"]+)"[^>]*>([^<]*)/g)].filter(([, id, text]) => text.trim() && !fixedTexts.has(id));
  assert.ok(texts.length > 100, `${texts.length} texts`);
  for (const [, id, text] of texts) {
    assert.doesNotMatch(text.replace(names, ''), /\d|\b(PASS|VERIFIED|SHIELDED|KILLED|CLEAN)\b/, `#${id} starts with "${text.trim()}"`);
  }
  for (const [, row] of html.matchAll(/class="stack-d"[^>]*>([^<]*)/g)) {
    assert.doesNotMatch(row, /\d\/\d|DRC|\d cells/, 'the map of the stack gives no result of a check');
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

test('proof ray: what the kernel did not report is missing', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] }); // the worker waits 45 s for another proof
  let report;
  globalThis.Worker = class extends EventTarget {
    postMessage({ id }) {
      queueMicrotask(() => this.dispatchEvent(new MessageEvent('message', { data: { id, type: 'done', report } })));
    }
  };
  t.after(() => delete globalThis.Worker);
  const check = (answer) => {
    report = answer;
    return executeVerticalProofRay({ layers: [{ id: 'proof', kind: 'nanoda', proofKey: 'key', decl: 'decl', url: '/url' }] }, { onProgress() {} });
  };

  const bare = await check({ proves_target: true });
  assert.deepEqual(bare.layerResults.proof, { status: 'pass', msLabel: '—', note: 'nanoda_lib verified — decls (— ax)' });
  assert.equal(bare.totalDecls, undefined);
  const full = await check({ proves_target: true, decls_checked: 7, axioms: [], zero_axioms: true });
  assert.match(full.layerResults.proof.note, /verified 7 decls \(0 axioms/);
  assert.equal(full.totalDecls, 7);
  assert.equal((await check({ ok: true })).ok, false, 'only proves_target counts');
});
