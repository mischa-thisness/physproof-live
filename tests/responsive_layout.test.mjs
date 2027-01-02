// Guards for layout rules that are easy to break without noticing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { viewUrl } from '../public/phone_nav.js';

const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const read = (f) => fs.readFileSync(path.join(PUB, f), 'utf8');
const cssFiles = fs.readdirSync(PUB).filter((f) => f.endsWith('.css')).sort();
const LAYERS = ['reset', 'tokens', 'base', 'layout', 'index', 'views', 'components', 'responsive', 'utilities'];

/** Split a selector list at its top-level commas only, so :has(a:not(b,c),d) stays whole. */
function splitSelectors(head) {
  const out = [''];
  let depth = 0;
  for (const ch of head) {
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (ch === ',' && depth === 0) out.push(''); else out[out.length - 1] += ch;
  }
  return out.map((s) => s.trim());
}

/** Flat list of rules: { sel, layer, cond, decl }. */
function parseCss(css, layer = null, cond = null, out = []) {
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    if (open < 0) break;
    const semi = css.indexOf(';', i);
    if (semi >= 0 && semi < open && css.slice(i, semi).trim().startsWith('@')) { i = semi + 1; continue; }
    const head = css.slice(i, open).trim();
    let depth = 1, end = open + 1;
    while (end < css.length && depth) { if (css[end] === '{') depth++; else if (css[end] === '}') depth--; end++; }
    const body = css.slice(open + 1, end - 1);
    if (head.startsWith('@layer')) parseCss(body, head.slice(6).trim(), cond, out);
    else if (/^@(media|container|supports)/.test(head)) parseCss(body, layer, head, out);
    else if (head && !head.startsWith('@')) {
      const decl = {};
      for (const p of body.split(';')) {
        const c = p.indexOf(':');
        if (c > 0) decl[p.slice(0, c).trim()] = p.slice(c + 1).trim();
      }
      for (const sel of splitSelectors(head)) out.push({ sel, layer, cond, decl });
    }
    i = end;
  }
  return out;
}

function specificity(sel) {
  const s = sel.replace(/:where\([^)]*\)/g, '');
  const n = (re) => (s.match(re) || []).length;
  return n(/#[\w-]+/g) * 1e4 + n(/\.[\w-]+|\[[^\]]+\]|(?<!:):(?!:|is|not|has|where)[\w-]+/g) * 100 + n(/(?:^|[\s>+~])[a-z][\w-]*/g);
}
const subject = (sel) => new Set(sel.trim().split(/[\s>+~]+(?![^([]*[)\]])/).pop().match(/[.#][\w-]+/g) || []);

const rules = cssFiles.flatMap((file) => parseCss(read(file).replace(/\/\*[\s\S]*?\*\//g, '')).map((r) => ({ file, ...r })));

function deadRules(all) {
  const sizing = new Set(['max-height', 'height', 'min-height', 'flex', 'display', 'overflow', 'overflow-y', 'overflow-x', 'width', 'min-width',
    'max-width', 'padding', 'gap', 'grid-template-columns', 'flex-wrap', 'font-size', 'position', 'white-space']);
  const dead = new Set();
  for (const a of all.filter((r) => r.layer === 'responsive' && !r.cond)) {
    const target = subject(a.sel);
    if (!target.size) continue;
    for (const b of all) {
      const li = LAYERS.indexOf(b.layer);
      if (li < 0 || li >= LAYERS.indexOf('responsive') || specificity(b.sel) <= specificity(a.sel)) continue;
      const bs = subject(b.sel);
      if (![...target].every((t) => bs.has(t))) continue;
      for (const p of Object.keys(a.decl)) {
        if (sizing.has(p) && b.decl[p] !== undefined && b.decl[p] !== a.decl[p] && !b.decl[p].includes('!important')) {
          dead.add(`${b.file} ${b.sel} {${p}:${b.decl[p]}} is overridden by ${a.sel} {${p}:${a.decl[p]}}`);
        }
      }
    }
  }
  return [...dead];
}

test('Cascade layers: no specific rule is silently overridden by an unconditional rule in @layer responsive', () => {
  const sample = parseCss('@layer views{#v .box{max-height:none}}@layer responsive{.box{max-height:320px}}').map((r) => ({ file: 'sample.css', ...r }));
  assert.equal(deadRules(sample).length, 1, 'the check must catch a known bad example');
  assert.deepEqual(deadRules(rules), []);
});

test('Button groups wrap or scroll: no new fixed-column grids', () => {
  const known = new Set(['#graph-layout-group', '#graph-lens-group']);
  const last = (r) => r.sel.split(/[\s>+~]+/).pop();
  const adapts = new Set(rules.filter((r) => r.cond && r.decl['grid-template-columns']).map(last));
  const bad = rules.filter((r) => !r.cond && /repeat\(\s*\d+\s*,/.test(r.decl['grid-template-columns'] || '')
    && /(?:-group|-tabs|-btns)$/.test(last(r)) && !known.has(last(r)) && !adapts.has(last(r)));
  assert.deepEqual(bad.map((r) => `${r.file} ${r.sel}`), []);
});

test('Strips that scroll sideways on phones keep scrolling on touch screens', () => {
  const strips = rules.filter((r) => /^#[\w-]+$/.test(r.sel) && /auto|scroll/.test(r.decl['overflow-x'] || '')).map((r) => r.sel);
  assert.ok(strips.includes('#journal-anchors'));
  const touch = rules.filter((r) => /pointer:\s*coarse/.test(r.cond || '') && r.decl.overflow === 'visible' && r.sel.includes('.flag-group'));
  assert.ok(touch.length > 0);
  for (const r of touch) assert.match(r.sel, /:not\(#journal-anchors\)/, `${r.sel} would stop the JOURNAL strip from scrolling`);
});

test('Views follow the width of their pane, not the window, so a docked drawer cannot squash them', () => {
  for (const [file, sel] of [['lab.css', '.lab-view'], ['engine.css', '.engine-view'], ['control.css', '.control-view'], ['telemetry_viz.css', '.tel-view'],
    ['journal.css', '.journal-view'], ['app.css', '.index-pane']]) {
    assert.ok(rules.some((r) => r.file === file && r.sel === sel && r.decl['container-type'] === 'inline-size'), `${sel} must be a size container`);
  }
  const lazyViews = cssFiles.filter((f) => /^(lab_.*|control|telemetry_viz|journal)\.css$/.test(f));
  assert.ok(lazyViews.length >= 9);
  for (const f of lazyViews) assert.doesNotMatch(read(f), /@media[^{]*max-width/, `${f}: use @container (max-width:…)`);
});

test('LIVE and VERIFY dock beside the page from 768px up; only multi-room LIVE covers it', () => {
  for (const [name, drawer] of [['LIVE', 'live-pane'], ['VERIFY', 'kernel-drawer']]) {
    const covers = rules.filter((x) => new RegExp(`^[.#]${drawer}(?![\\w-])[^\\s>~+]*$`).test(x.sel) && x.decl.position === 'absolute');
    const phone = (x) => /@media[^{]*max-width:\s*(\d+)px/.exec(x.cond || '')?.[1] <= 767;
    assert.ok(covers.some(phone), `${name} stays full-screen on phones`);
    for (const x of covers.filter((y) => !phone(y))) assert.match(x.sel, /\.is-(?:parallel|quad)/, `${x.file} ${x.cond || ''} ${x.sel} would cover the page`);
    const base = rules.find((x) => x.file === 'app.css' && x.sel === `.${drawer}` && !x.cond && x.decl.flex);
    assert.equal(base.decl.flex, '0 0 var(--dock-w)', `${name} uses the shared drawer width`);
  }
  for (const id of ['#live-pane', '#kernel-drawer']) {
    const dossier = rules.find((x) => x.sel.includes('.workspace:has(') && x.sel.includes(id) && x.sel.endsWith('.mod-dossier'));
    assert.equal(dossier?.decl.right, 'var(--dock-w)', `the module dossier opens next to ${id}, not on top of it`);
  }
  assert.ok(rules.some((x) => x.sel === '.kernel-drawer .live-title' && !x.cond && x.decl['min-width'] === '0'), 'a long title must not push the close button off screen');
});

test('Parts of a view never follow the window above phone width, so docked looks the same as alone', () => {
  const part = /\.(?:build|spark|rsa|tel|rv|soc|noeth|vk|lab|ctrl|j)-/;
  const last = (x) => x.sel.split(/[\s>+~]+/).pop();
  const paired = new Set(rules.filter((x) => (x.cond || '').startsWith('@container')).map(last));
  const bad = rules.filter((x) => /@media[^{]*max-width:\s*(\d+)px/.exec(x.cond || '')?.[1] > 767 && part.test(x.sel) && !paired.has(last(x)));
  assert.deepEqual([...new Set(bad.map((x) => `${x.file} ${x.cond} ${x.sel}`))], []);
});

test('Panels: default folds follow the pane, saved choices follow the window', async () => {
  const src = read('frames.js');
  assert.match(src, /probe = ui\.solve_frames_layout\(cfg\.vid, vw, drawerOpen, 0, 0, 0, -1\)/);
  assert.match(src, /packed = ui\.solve_frames_layout\(cfg\.vid, paneWidth\(\), drawerOpen, foldSet, foldVal, hideMask, maxIdx\)/);
  const { instance } = await WebAssembly.instantiate(fs.readFileSync(path.join(PUB, 'ui.wasm')), {});
  const ui = instance.exports;
  const open = (pane, foldSet = 0, foldVal = 0) => {
    const n = (ui.solve_frames_layout(1, pane, 1, foldSet, foldVal, 0, -1) >>> 16) & 0xff;
    return [...new Uint8Array(ui.memory.buffer, ui.out_ptr(), n)].map((x) => (x & 4 ? 0 : 1));
  };
  const count = (a) => a.reduce((x, y) => x + y, 0);
  const wide = open(1600), docked = open(1040), narrow = open(418);
  assert.ok(count(wide) > count(docked) && count(docked) > count(narrow) && count(narrow) >= 1, `${wide} / ${docked} / ${narrow}`);
  const last = 1 << (narrow.length - 1);
  assert.equal(narrow.at(-1), 0);
  assert.equal(open(418, last, 0).at(-1), 1, 'a panel the user opened stays open beside LIVE');
  assert.equal(open(1600, last, last).at(-1), 0, 'a panel the user folded stays folded');
});

test('phone_nav.js: loads lazily on narrow screens only, and names the view behind a drawer', () => {
  assert.doesNotMatch(read('app.js'), /phone_nav/);
  assert.match(read('telemetry.js'), /if \(narrowMq\?\.matches\) import\(`\/phone_nav\.js\$\{sbRev\}`\)/);
  assert.equal(viewUrl('index', '#live'), '/');
  assert.equal(viewUrl('telemetry', '#live'), '/#telemetry');
  assert.equal(viewUrl('telemetry', '#telemetry/web'), '/#telemetry/web');
  assert.equal(viewUrl('riscv', '#verify'), '/#os');
  assert.equal(viewUrl('lab', '#verify/some-proof', 'pi'), '/#lab/pi');
  assert.equal(viewUrl('lab', '#verify', 'bell'), '/#lab/bell');
  assert.equal(viewUrl('lab', '#verify'), '/#lab');
  assert.equal(viewUrl('lab', '#lab/zeta', 'pi'), '/#lab/zeta');
  assert.equal(viewUrl('control', '#verify', 'training'), '/#control/training');
  assert.equal(viewUrl('control', '#verify', ''), '/#control');
});
