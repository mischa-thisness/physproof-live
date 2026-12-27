// What the reader, the simulator, the OS page and the certificate panel say when the usual case does not hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { analyzeMarkdown, renderMarkdownDocument } from '../public/md_viewer.js';
import { DISTURBANCE_META, evalLyapunovV, kickInsideCertified } from '../public/phase2_sim.js';
import { attackHeld } from '../public/riscv_ui.js';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(PUB, 'data', name), 'utf8'));

/** The document as nested tags, such as `ol(li(a)li(b))`. A start number is written `ol@2`. */
function markdownAsTags(text) {
  const node = (tag) => ({
    tag,
    kids: [],
    dataset: {},
    className: '',
    classList: { add() {} },
    attrs: {},
    text: null,
    set textContent(t) { this.text = String(t); },
    appendChild(c) { this.kids.push(...(c.tag === '' && c.text === null ? c.kids : [c])); return c; },
    append(...cs) { cs.forEach((c) => this.appendChild(c)); },
    setAttribute(name, value) { this.attrs[name] = value; },
    addEventListener() {},
    get lastElementChild() { return this.kids.at(-1) ?? null; },
  });
  const textNode = (t) => Object.assign(node(''), { text: String(t) });
  const show = (n) => (n.text !== null ? n.text : `${n.tag}${n.attrs.start ? `@${n.attrs.start}` : ''}(${n.kids.map(show).join('')})`);
  const find = (n) => (n.className === 'lv-md-doc' ? n : n.kids.map(find).find(Boolean));
  const before = globalThis.document;
  globalThis.document = { createElement: node, createDocumentFragment: () => node(''), createTextNode: textNode };
  try {
    const page = renderMarkdownDocument(analyzeMarkdown(text), { conceptsMode: 'off', renderLatexNodes: (x) => textNode(`[${x}]`) });
    return find(page).kids.map(show).join('');
  } finally {
    globalThis.document = before;
  }
}

test('reader: a numbered list keeps its numbers across blank lines, code and paragraphs', () => {
  assert.equal(markdownAsTags('1. a\n\n2. b\n\n3. c'), 'ol(li(a)li(b)li(c))');
  assert.equal(markdownAsTags('1. a\n\nwords\n\n2. b'), 'ol(li(a))p(words)ol@2(li(b))');
  assert.match(markdownAsTags('1. a\n```\nx\n```\n2. b\n3. c'), /ol@2\(li\(b\)li\(c\)\)$/);
  assert.equal(markdownAsTags('- a\n\n  - b\n\n- c\n\nend'), 'ul(li(aul(li(b)))li(c))p(end)');
});

test('reader: text after a comment or after inline math is shown', () => {
  assert.equal(markdownAsTags('<!-- note --> visible text'), 'p(visible text)');
  assert.equal(markdownAsTags('<!-- a\nb --> visible'), 'p(visible)');
  assert.equal(markdownAsTags('<!-- a --> <!-- b\nhidden\n-->\nshown'), 'p(shown)');
  assert.equal(markdownAsTags('$$a$$ and words\n\n# Title'), 'p(span([a]) and words)h1(Title)');
  assert.equal(markdownAsTags('$$\na\n$$ and words\n\nend'), 'div([a])p(and words)p(end)');
  assert.equal(markdownAsTags('$$a$$'), 'div([a])');
});

test('simulator: a kick never leaves the certified region', () => {
  const { systems } = readJson('phase2-controllers.json');
  for (const [id, { kick }] of Object.entries(DISTURBANCE_META)) {
    const sys = systems[id];
    let state = sys.sample_initial_state;
    assert.ok(evalLyapunovV(sys, kick(state)) > sys.sublevel_c, `${id}: the whole kick would leave it`);
    for (let i = 0; i < 5; i++) {
      const next = kickInsideCertified(sys, state, kick);
      assert.ok(evalLyapunovV(sys, next) <= sys.sublevel_c, `${id}: kick ${i + 1}`);
      if (i === 0) assert.notDeepEqual(next, state, `${id}: the kick still moves it`);
      state = next;
    }
    const outside = kick(sys.sample_initial_state);
    assert.deepEqual(kickInsideCertified(sys, outside, kick), kick(outside), `${id}: outside, nothing is certified`);
  }
});

test('OS page: an attack counts as blocked only if the emulator ended that way', () => {
  const regs = Array(32).fill(0n);
  const state = (s) => ({ regs, mcause: 0n, mtval: 0n, pmpcfg0: 0x9b9d1818n, mmuWalks: 0, uartBytes: new Uint8Array(), ...s });
  const before = { pmpcfg0: 0x9b9d1818n, vault: new Uint8Array([0xa5, 0x5a]) };
  const denied = regs.with(10, 0xffffffffffffffffn);
  const bytes = (t) => new TextEncoder().encode(t);
  const spec = readJson('lean-os.json').roms.stage3_superopt;
  const macRejected = { mmuWalks: 23, mcause: BigInt(spec.expected_mcause), mtval: BigInt(spec.expected_mtval), uartBytes: bytes(spec.expected_uart) };

  for (const [id, blocked, more, broken] of [
    ['vault_read', { mcause: 5n, mtval: 0x80001000n }, {}, { mcause: 0n, mtval: 0n }],
    ['pmp_lock_bypass', { mcause: 2n }, {}, { pmpcfg0: 0x9b9d0000n }],
    ['wx_exec_data', { mcause: 1n, mtval: 0x80003000n }, {}, { mcause: 2n }],
    ['forged_ecall', { mcause: 8n, regs: denied }, { after: before.vault }, { regs }],
    ['forged_ecall', { mcause: 8n, regs: denied }, { after: before.vault }, { uartBytes: bytes('leak') }],
    ['sv39_cross_domain', macRejected, { spec }, { uartBytes: bytes('IPC_') }],
  ]) {
    assert.equal(attackHeld(id, state(blocked), { before, ...more }), true, id);
    assert.equal(attackHeld(id, state({ ...blocked, ...broken }), { before, ...more }), false, `${id}: broken`);
  }
  assert.equal(attackHeld('forged_ecall', state({ mcause: 8n, regs: denied }), { before, after: new Uint8Array([0, 0x5a]) }), false, 'the vault changed');
});

test('parity check: a digest that differs from the QEMU run fails the check', async () => {
  const fixtures = readJson('noetheron-fixtures.json');
  const realFetch = globalThis.fetch;
  // The module keeps the fixtures it loaded, so each case gets its own copy of it.
  const reportWith = async (copy, doc) => {
    globalThis.fetch = async (url) =>
      new Response(String(url).startsWith('/noetheron.wasm') ? fs.readFileSync(path.join(PUB, 'noetheron.wasm')) : JSON.stringify(doc));
    try {
      const { formatNoetheronReport, runNoetheronCheck } = await import(`../public/noetheron_ui.js?${copy}`);
      return formatNoetheronReport(await runNoetheronCheck('all'));
    } finally {
      globalThis.fetch = realFetch;
    }
  };
  assert.match(await reportWith('same', fixtures), /^\[NOETHERON\.WASM PASS/);
  const drift = await reportWith('drift', { ...fixtures, expected_hsig_prefix16: '0'.repeat(16) });
  assert.match(drift, /^\[NOETHERON\.WASM FAIL/);
  assert.match(drift, /parity=DRIFT/);
});

test('certificate panel: the advisory and control figures follow the certificate', async () => {
  const { summarizeManifest } = await import('../public/noetheron_ui.js');
  const certificate = readJson('epistemic_manifest.json');
  const whole = summarizeManifest(certificate);
  assert.equal(whole.advisoriesClosed, whole.advisories);
  const worse = structuredClone(certificate);
  worse.predicate.epistemic.security_advisories[0].status = 'open';
  worse.predicate.noetheron_epistemology.co_anchors.mm0_c.negative_control_rejected = false;
  const figures = summarizeManifest(worse);
  assert.equal(figures.advisoriesClosed, whole.advisories - 1);
  assert.equal(figures.mm0ControlRejected, 0);
});
