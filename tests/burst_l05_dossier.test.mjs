// The module and source dossiers, drawn on a stand-in page: buttons, licences, citations and links say only what the data says.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));

function node(tag = '#fragment') {
  const el = {
    tag, className: '', dataset: {}, style: { setProperty() {} }, childNodes: [], listeners: {}, own: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {},
    remove() {},
    prepend(...kids) { el.childNodes.unshift(...kids); },
    get firstChild() { return el.childNodes[0]; },
    get lastChild() { return el.childNodes.at(-1); },
    get rows() { return el.childNodes.filter((k) => k.tag === 'tr'); },
    addEventListener(type, fn) { el.listeners[type] = fn; },
    append(...kids) {
      const nodes = kids.map((k) => (typeof k === 'object' ? k : { childNodes: [], textContent: String(k) }));
      for (const n of nodes) n.parentElement = el;
      el.childNodes.push(...nodes);
    },
    appendChild(kid) { el.append(kid); return kid; },
    replaceChildren(...kids) { el.childNodes = []; el.append(...kids); },
    querySelector: () => null,
    querySelectorAll: () => [],
    get children() { return el.childNodes; },
    get childElementCount() { return el.childNodes.length; },
    get textContent() { return el.own + el.childNodes.map((k) => k.textContent).join(''); },
    set textContent(v) { el.childNodes = []; el.own = String(v); },
  };
  return el;
}
const all = (el, match, out = []) => {
  if (match(el)) out.push(el);
  for (const kid of el.childNodes) all(kid, match, out);
  return out;
};

globalThis.document = {
  head: node('head'),
  getElementById: () => null,
  createElement: node,
  createElementNS: (_ns, tag) => node(tag),
  createTextNode: (text) => ({ childNodes: [], textContent: String(text) }),
  createDocumentFragment: () => node(),
};

const { createDossierUi } = await import('../public/dossier_ui.js');

const proofs = readData('proofs.json').proofs;
const proofMap = new Map(proofs.map((p) => [p.module, p]));
proofMap.all = proofs;

function uiFor(rows, opened = []) {
  const mdBodyEl = node('div');
  const ctx = new Proxy({
    mdBodyEl,
    getRows: () => rows,
    liveTracesByMod: undefined, colabByMod: new Map(), siliconTheoryMap: new Map(), openWhatIf: undefined,
    fmtCompactNum: String, fmtMsCompact: String, scopeGradeClass: () => '',
    getMeta: () => readData('meta.json'),
    getOpenDossierId: () => 0,
    getProofMap: () => proofMap,
    openLeanViewer: (mod, opts) => opened.push(['source', mod, opts?.decl]),
    ensureKernelDrawer: (_on, proof) => opened.push(['proof', proof.decl]),
    assetUrl: (p) => new URL(`../public${p}`, import.meta.url).href,
  }, { get: (target, key) => (key in target ? target[key] : /^get\w*(By|To)/.test(String(key)) ? () => new Map() : () => null) });
  return { ui: createDossierUi(ctx), mdBodyEl };
}

/** Draws the page of one module from its real shard. `edit` may change the entry first. */
async function drawModule(modPath, area, { opened = [], edit = () => {}, row = {} } = {}) {
  const shard = readData(`dossier-${area.toLowerCase()}.json`);
  edit(shard.modules[modPath]);
  globalThis.fetch = async (url) => (String(url).includes(`dossier-${area.toLowerCase()}`)
    ? { ok: true, json: async () => shard }
    : { ok: false, json: async () => null });
  const { ui, mdBodyEl } = uiFor([{ id: 0, path: modPath, area, name: modPath.split('.').pop(), url: '', ...row }], opened);
  await ui.renderModuleDossier(0);
  return mdBodyEl;
}
const buttons = (el, start) => all(el, (n) => n.tag === 'button' && n.textContent.startsWith(start));

test('CHECK opens the module that holds the declaration', async () => {
  const opened = [];
  const page = await drawModule('PhysProof.Foundations.InformationThermodynamics.LandauerErasure', 'Foundations', { opened });
  const [check] = buttons(page, 'CHECK ⊢ landauer_gaudenzi2018_swap_witness_mem_interval');
  assert.ok(check, 'the page has its CHECK button');
  check.listeners.click();
  assert.deepEqual(opened, [['source', 'PhysProof.Validation.LandauerLadderTest', 'landauer_gaudenzi2018_swap_witness_mem_interval']]);
});

test('VERIFY COUNTEREXAMPLE stands only where a browser proof of the witness exists, and runs that proof', async () => {
  const barrier = 'PhysProof.NumberTheory.Pi.HypothesisABarrier';
  const opened = [];
  const [verify, ...more] = buttons(await drawModule(barrier, 'NumberTheory', { opened }), 'VERIFY COUNTEREXAMPLE');
  assert.ok(verify);
  assert.equal(more.length, 0, 'the rows without a proved witness have no button');
  verify.listeners.click();
  assert.deepEqual(opened, [['proof', `${barrier}.decay_and_irrationality_insufficient_for_hypothesisA`]]);

  const cell = proofs.find((p) => p.module.endsWith('.CellProbeCleanRoom0')).module;
  const page = await drawModule(cell, cell.split('.')[1]);
  assert.ok(buttons(page, 'BINDER ⊢').length > 0, 'the page lists its hypotheses');
  assert.equal(buttons(page, 'VERIFY COUNTEREXAMPLE').length, 0);
});

test('a module with an open import is called tainted only if Lean found the gap in its own theorems, or did not look', async () => {
  const badge = async (path, edit) => {
    const page = await drawModule(path, 'Targets', { edit, row: { flags: 32, debtHop: 1, sorrys: 0, axioms: 0 } });
    return all(page, (n) => /^badge/.test(n.className))[0];
  };
  const path = 'PhysProof.Targets.MassGapFromOS';
  const standard = (e) => { e.kernel_truth.axioms = ['Classical.choice', 'Quot.sound', 'propext']; };
  const neutral = await badge(path, standard);
  assert.deepEqual([neutral.textContent, neutral.className], ['OPEN IMPORTS · STANDARD AXIOMS ONLY', 'badge']);
  const edits = {
    'an open proof': (e) => { e.kernel_truth.axioms.push('sorryAx'); },
    'an axiom of the project': (e) => { e.kernel_truth.axioms.push('PhysProof.someAxiom'); },
    'no list from Lean': (e) => { e.kernel_truth.axioms = null; },
    'no theorems': (e) => { e.kernel_truth.constructivity.prop_total = 0; },
  };
  for (const [what, edit] of Object.entries(edits)) {
    const red = await badge(path, (e) => { standard(e); edit(e); });
    assert.deepEqual([red.textContent, red.className], ['TRANSITIVELY TAINTED · 1 HOP', 'badge c-sorry'], what);
  }
});

test('a missing licence or citation is said to be missing', async () => {
  const page = await drawModule('PhysProof.Foundations.InformationThermodynamics.LandauerErasure', 'Foundations', {
    edit(entry) {
      delete entry.kernel_truth.spdx;
      entry.research_dossier.literature = [[], null, '', ''];
      entry.research_dossier.ai_rlvr = ['demo', [], '', ''];
    },
  });
  const text = page.textContent;
  assert.match(text, /LICENSElicence not recorded/);
  assert.doesNotMatch(text, /CC0-1\.0|ai-train=yes|PhysProof2026|Sec\. 1|Foundational origin|Direct Lean 4 formalization/);
});

function drawSource(repo, relPath) {
  const { ui, mdBodyEl } = uiFor([]);
  ui.renderExternalModuleDossier({ repo, relPath, modPath: relPath.replace(/\.lean$/, '').replaceAll('/', '.') });
  return { text: mdBodyEl.textContent, links: all(mdBodyEl, (n) => n.tag === 'a').map((a) => a.href) };
}

test('a file of another project is not shown as a PhysProof file', () => {
  const math = drawSource('openai-math', 'OAI/MeasureTheory/SelfSimilar/SuffixLaw.lean');
  assert.deepEqual(math.links, ['https://github.com/openai/math']);
  assert.match(math.text, /openai\/math · Apache-2\.0/);
  const unknown = drawSource('some-other-repo', 'A/B.lean');
  assert.deepEqual(unknown.links, []);
  assert.match(unknown.text, /licence not recorded/);
  for (const { text } of [math, unknown]) assert.doesNotMatch(text, /PHYSPROOF|L6 THEORY|CC0|TRUST\.md/);
});

test('TRUST.md links to the contract of the repo of the file', () => {
  for (const [repo, slug] of [['physproof', 'PhysProof'], ['system', 'physproof-system'], ['live', 'physproof-live'], ['forge', 'physproof-forge']]) {
    assert.deepEqual(drawSource(repo, 'A/B.lean').links, [`https://github.com/mischa-thisness/${slug}/blob/main/TRUST.md`]);
  }
});
