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
      for (const sel of head.split(/,(?![^(]*\))/)) out.push({ sel: sel.trim(), layer, cond, decl });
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
  for (const [file, sel] of [['lab.css', '.lab-view'], ['engine.css', '.engine-view'], ['control.css', '.control-view'], ['telemetry_viz.css', '.tel-view']]) {
    assert.ok(rules.some((r) => r.file === file && r.sel === sel && r.decl['container-type'] === 'inline-size'), `${sel} must be a size container`);
  }
  const lazyViews = cssFiles.filter((f) => /^(lab_.*|control|telemetry_viz)\.css$/.test(f));
  assert.ok(lazyViews.length >= 8);
  for (const f of lazyViews) assert.doesNotMatch(read(f), /@media[^{]*max-width/, `${f}: use @container (max-width:…)`);
});

test('phone_nav.js: loads lazily on narrow screens only, and names the view behind a drawer', () => {
  assert.doesNotMatch(read('app.js'), /phone_nav/);
  assert.match(read('telemetry.js'), /if \(narrowMq\?\.matches\) import\(`\/phone_nav\.js\$\{sbRev\}`\)/);
  assert.equal(viewUrl('index', '#live'), '/');
  assert.equal(viewUrl('telemetry', '#live'), '/#telemetry');
  assert.equal(viewUrl('telemetry', '#telemetry/web'), '/#telemetry/web');
  assert.equal(viewUrl('riscv', '#verify'), '/#os');
  assert.equal(viewUrl('lab', '#verify/some-proof', 'pi'), '/#lab/pi');
  assert.equal(viewUrl('lab', '#verify', 'bell'), '/#lab');
  assert.equal(viewUrl('lab', '#lab/zeta', 'pi'), '/#lab/zeta');
});
