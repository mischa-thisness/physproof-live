// The module and source dossiers, drawn on a stand-in page: buttons, licences, citations and links say only what the data says.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
const readData = (name) => JSON.parse(fs.readFileSync(path.join(DATA, name), 'utf8'));

function node(tag = '#fragment') {
  const attrs = {};
  const el = {
    tag, className: '', dataset: {}, style: { setProperty() {} }, childNodes: [], listeners: {}, own: '', attrs,
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      toggle(c, force) { const on = force === undefined ? !this.set.has(c) : Boolean(force); if (on) this.set.add(c); else this.set.delete(c); return on; },
      contains(c) { return this.set.has(c); },
    },
    setAttribute(k, v) { attrs[k] = String(v); if (k === 'open') el.open = true; },
    removeAttribute(k) { delete attrs[k]; if (k === 'open') el.open = false; },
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
  body: node('body'),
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

test('all 379 OLED vector visuals exist, obey strict CSP, and wire clickable modal expansions into their dossiers', async (t) => {
  const { DOSSIER_VISUALS, visualForModule } = await import('../public/dossier_visuals.js');
  const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
  const VIS_DIR = path.join(PUBLIC, 'visuals');
  assert.equal(DOSSIER_VISUALS.length, 379);

  const seenIds = new Set();
  const seenSrcs = new Set();
  const seenMods = new Set();
  for (const vis of DOSSIER_VISUALS) {
    assert.ok(!seenIds.has(vis.id), `Duplicate visual id: ${vis.id}`);
    assert.ok(!seenSrcs.has(vis.src), `Duplicate visual src: ${vis.src}`);
    seenIds.add(vis.id);
    seenSrcs.add(vis.src);
    assert.ok(vis.title && vis.title.length <= 115, `${vis.id} title missing or too long`);
    assert.ok(vis.caption && vis.caption.length <= 175, `${vis.id} caption missing or too long`);

    const svgPath = path.join(PUBLIC, vis.src.replace(/^\/+/, ''));
    assert.ok(fs.existsSync(svgPath), `Missing SVG asset: ${vis.src}`);
    const svg = fs.readFileSync(svgPath, 'utf8');
    assert.ok(svg.includes('fill="#000000"'), `${vis.id} must use pure OLED #000000 ground`);
    assert.ok(svg.includes('viewBox="0 0 960 640"'), `${vis.id} must use 960x640 viewBox`);
    assert.ok(!/<style\b/i.test(svg) && !/\bstyle=/.test(svg) && !/<script\b/i.test(svg), `${vis.id} must have 0 inline styles/scripts for strict CSP`);
    assert.ok(!/https?:\/\/(?!www\.w3\.org\/2000\/svg)/.test(svg), `${vis.id} must have 0 external URLs`);
    assert.ok(!/&(?!amp;|lt;|gt;|quot;|apos;|#[0-9]+;|#x[0-9a-fA-F]+;)/.test(svg), `${vis.id} must have 0 unescaped XML ampersands`);
    for (const [, inner] of svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/g)) {
      const stripped = inner.replace(/<\/?tspan\b[^>]*>/g, '');
      assert.ok(!/</.test(stripped), `${vis.id} must have 0 unescaped '<' inside <text>: ${stripped}`);
    }
    for (const m of vis.modules) {
      assert.ok(!seenMods.has(m), `Duplicate module visual mapping: ${m}`);
      seenMods.add(m);
      assert.equal(visualForModule(m)?.id, vis.id);
    }
    assert.equal(visualForModule('', vis.relPaths[0])?.id, vis.id);
  }

  // Exact 1:1 parity between public/visuals/*.svg and DOSSIER_VISUALS (no orphans)
  const diskSvgs = new Set(fs.readdirSync(VIS_DIR).filter((f) => f.endsWith('.svg')).map((f) => `/visuals/${f}`));
  assert.deepEqual(diskSvgs, seenSrcs, 'public/visuals/*.svg must match DOSSIER_VISUALS 1:1 with zero orphans');

  // Report any PP-XXXX module in the committed tags.json lacking a visual as a diagnostic
  // (never fail here, so sync-corpus with _fresh or a newly added PP module is never blocked).
  const committedTags = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'data', 'tags.json'), 'utf8'));
  const taggedMods = [...new Set(committedTags.tags.map((tag) => tag.module).filter(Boolean))];
  const missingTagged = taggedMods.filter((m) => !visualForModule(m));
  if (missingTagged.length > 0) {
    t.diagnostic(`PP-tagged modules without a vector diagram (${missingTagged.length}): ${missingTagged.join(', ')}`);
  }

  // Test PhysProof module dossier rendering + clickable expansion modal (flagship + newly added pillar modules)
  globalThis.document.body.childNodes = [];
  const page = await drawModule('PhysProof.Targets.NeuralControl.DuffingCert.Theorem', 'Targets');
  const [visBtn] = all(page, (n) => n.tag === 'button' && n.className === 'md-vis-btn');
  assert.ok(visBtn, 'DuffingCert.Theorem dossier renders clickable vector visual button');
  const [thumb] = all(visBtn, (n) => n.tag === 'img' && n.className === 'md-vis-thumb');
  assert.ok(thumb?.src?.includes('06_duffing_neural_crown_592.svg'), 'thumb links to Duffing SVG');

  for (const [mod, area, expectedSvg] of [
    ['PhysProof.Analysis.UnboundedOperator.StonesTheorem', 'Analysis', '035_stones_theorem.svg'],
    ['PhysProof.Targets.RiemannHypothesis', 'Targets', '258_riemann_hypothesis.svg'],
    ['PhysProof.Validation.RawData.CosmologyLDLCert', 'Validation', '219_cosmology_ldl_cert.svg'],
  ]) {
    const p = await drawModule(mod, area);
    const [img] = all(p, (n) => n.tag === 'img' && n.className === 'md-vis-thumb');
    assert.ok(img?.src?.includes(expectedSvg), `${mod} dossier renders ${expectedSvg}`);
  }

  visBtn.listeners.click();
  const [dlg] = all(globalThis.document.body, (n) => n.tag === 'dialog' && n.className === 'md-vis-modal');
  assert.ok(dlg?.open, 'clicking visual button opens expansion modal');
  const [fullImg] = all(dlg, (n) => n.tag === 'img' && n.className === 'md-vis-m-img');
  assert.equal(fullImg.src, thumb.src);
  const [stage] = all(dlg, (n) => n.className === 'md-vis-m-stage');
  fullImg.listeners.click();
  assert.equal(stage.classList.contains('is-zoomed'), true, 'clicking expanded SVG toggles zoom');
  let escStopped = false;
  let enterStopped = false;
  dlg.listeners.keydown({ key: 'Enter', stopPropagation() { enterStopped = true; } });
  dlg.listeners.keydown({ key: 'Escape', stopPropagation() { escStopped = true; } });
  assert.equal(enterStopped, false, 'non-Escape keys still propagate');
  assert.equal(escStopped, true, 'Escape stops propagation so the dossier behind the modal stays open');
  const css = fs.readFileSync(path.join(PUBLIC, 'lean_viewer.css'), 'utf8');
  assert.match(css, /\.md-vis-m-stage\.is-zoomed\s+\.md-vis-m-img\{[^}]*flex-shrink:\s*0[^}]*width:\s*1536px/, 'zoomed modal image keeps flex-shrink:0 at 1536px');
  const [closeBtn] = all(dlg, (n) => n.tag === 'button' && n.textContent === 'CLOSE ×');
  closeBtn.listeners.click();
  assert.equal(dlg.open, false, 'CLOSE button closes expansion modal');

  // Test external physproof-system module dossiers (Cmos0 & Core64Correct)
  for (const [relPath, expectedSvg] of [
    ['silicon/PhysProofSoC/Cmos0.lean', '01_cmos0_transistor_spine.svg'],
    ['silicon/PhysProofSoC/Core64Correct.lean', '02_core64_verified_processor.svg'],
  ]) {
    const { ui, mdBodyEl } = uiFor([]);
    ui.renderExternalModuleDossier({ repo: 'system', relPath, modPath: relPath.replace(/^silicon\//, '').replace(/\.lean$/, '').replaceAll('/', '.') });
    const [img] = all(mdBodyEl, (n) => n.tag === 'img' && n.className === 'md-vis-thumb');
    assert.ok(img?.src?.includes(expectedSvg), `${relPath} external dossier renders ${expectedSvg}`);
  }

  // Unmapped helper modules still render zero visual buttons
  assert.equal(visualForModule('PhysProof.Foundations.InformationThermodynamics.LandauerErasure'), null);
  const plainPage = await drawModule('PhysProof.Foundations.InformationThermodynamics.LandauerErasure', 'Foundations');
  assert.equal(all(plainPage, (n) => n.className === 'md-vis-btn').length, 0);
});
