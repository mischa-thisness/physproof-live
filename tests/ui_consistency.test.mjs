import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUBLIC = path.join(ROOT, 'public');

function listFiles(ext) {
  return fs
    .readdirSync(PUBLIC)
    .filter((f) => f.endsWith(ext))
    .sort()
    .map((f) => ({ name: f, path: path.join(PUBLIC, f), text: fs.readFileSync(path.join(PUBLIC, f), 'utf8') }));
}

function stripComments(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

test('UI Consistency Gate 1: zero undefined CSS variables, balanced braces & 100% @layer coverage', () => {
  const cssFiles = listFiles('.css');
  assert.ok(cssFiles.length >= 18, `Expected >=18 stylesheets in public/, found ${cssFiles.length}`);

  const definedVars = new Set();
  for (const f of cssFiles) {
    const clean = stripComments(f.text);
    for (const m of clean.matchAll(/(--[a-zA-Z0-9_-]+)\s*:/g)) {
      definedVars.add(m[1]);
    }
  }

  // Runtime custom properties set dynamically from JS inline/element styles
  const RUNTIME_VARS = new Set(['--fresh-delay']);

  const undefIssues = [];
  const braceIssues = [];
  const layerIssues = [];

  for (const f of cssFiles) {
    const clean = stripComments(f.text);
    const open = (clean.match(/\{/g) || []).length;
    const close = (clean.match(/\}/g) || []).length;
    if (open !== close) braceIssues.push(`${f.name}: {=${open} vs }=${close}`);

    if (f.name !== 'scrollbar.css' && !/@layer\s+(tokens|views|components|responsive|reset)\b/.test(clean)) {
      layerIssues.push(f.name);
    }

    for (const m of clean.matchAll(/var\(\s*(--[a-zA-Z0-9_-]+)/g)) {
      const v = m[1];
      if (!definedVars.has(v) && !RUNTIME_VARS.has(v)) {
        undefIssues.push(`${f.name}: ${v}`);
      }
    }
  }

  assert.deepEqual(braceIssues, [], `Unbalanced CSS braces: ${braceIssues.join(', ')}`);
  assert.deepEqual(layerIssues, [], `Unlayered stylesheets (must wrap in @layer views/responsive): ${layerIssues.join(', ')}`);
  assert.deepEqual([...new Set(undefIssues)], [], `Undefined CSS custom properties: ${[...new Set(undefIssues)].join(', ')}`);
});

test('UI Consistency Gate 2: canonical font tokens, base UA inheritance reset, zero shorthand clobbers & zero Canvas/SVG fallback leaks', () => {
  const appCss = fs.readFileSync(path.join(PUBLIC, 'app.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(PUBLIC, 'app.js'), 'utf8');

  assert.ok(Buffer.byteLength(appCss) <= 145_000, `public/app.css (${Buffer.byteLength(appCss)} B) exceeds 145,000 B cold-boot cap`);
  assert.ok(Buffer.byteLength(appJs) <= 132_000, `public/app.js (${Buffer.byteLength(appJs)} B) exceeds 132,000 B cold-boot cap`);
  assert.ok(
    appCss.includes('button,input,select,textarea,pre,code,samp{font-family:inherit}'),
    'app.css @layer base must reset UA button/input/pre/code font-family to inherit'
  );
  for (const tok of ['--font:', '--fs-s:', '--fs:', '--fs-l:', '--fs-xl:', '--pill-h:', '--ctrl-h:', '--row-h:', '--gap:', '--pad:']) {
    assert.ok(appCss.includes(tok), `app.css :root must define canonical token ${tok}`);
  }

  const rawFontIssues = [];
  const clobberIssues = [];
  const ruleRe = /([^{}@]+?)\{([^{}]+)\}/g;

  for (const f of listFiles('.css')) {
    const clean = stripComments(f.text);
    if (f.name !== 'app.css') {
      if (/var\(--font-(mono|sans)\b|var\(--mono\)|\bui-monospace\b|\bsans-serif\b/.test(clean)) {
        rawFontIssues.push(f.name);
      }
    }
    for (const m of clean.matchAll(ruleRe)) {
      const sel = m[1].trim().replace(/\s+/g, ' ');
      const decls = m[2].split(';').map((d) => d.trim()).filter((d) => d.includes(':'));
      let sawFontProp = null;
      for (const d of decls) {
        const idx = d.indexOf(':');
        const prop = d.slice(0, idx).trim().toLowerCase();
        if (prop === 'font-size' || prop === 'font-weight' || prop === 'line-height' || prop === 'font-family') {
          sawFontProp = prop;
        } else if (prop === 'font' && sawFontProp) {
          clobberIssues.push(`${f.name} -> ${sel} (${sawFontProp} clobbered by font shorthand)`);
        }
      }
    }
  }

  assert.deepEqual(rawFontIssues, [], `Lazy stylesheets must use var(--font), not raw fallbacks: ${rawFontIssues.join(', ')}`);
  assert.deepEqual(clobberIssues, [], `CSS font shorthand clobbers earlier font-* properties: ${clobberIssues.join('; ')}`);

  // Canvas 2D ctx.font & SVG font-family strings in public/*.js must lead with Google Sans Code
  const jsFontIssues = [];
  for (const f of listFiles('.js')) {
    const lines = f.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (/(\.font\s*=|font-family['"]?\s*[:=])/.test(ln) && /\b(ui-)?monospace\b/.test(ln)) {
        if (!ln.includes('Google Sans Code')) {
          jsFontIssues.push(`${f.name}:${i + 1}: ${ln.trim().slice(0, 100)}`);
        }
      }
    }
  }
  assert.deepEqual(jsFontIssues, [], `Canvas/SVG JS font strings missing Google Sans Code prefix:\n${jsFontIssues.join('\n')}`);
});

test('UI Consistency Gate 3: zero legacy #05f5ff cyan drift, strict border-radius & font-size discipline', () => {
  const cyanIssues = [];
  const radiusIssues = [];
  const sizeIssues = [];

  const ALLOWED_RADII = new Set([
    '0',
    '0px',
    '1px',
    '1.5px',
    '2px',
    '0 2px 2px 0',
    '50%',
    '999px',
    'inherit',
    'var(--radius-ctrl)',
    'var(--radius-pane)',
    'calc(var(--radius-ctrl) + 2px)',
    'calc(var(--radius-ctrl) + 3px)',
  ]);
  const ALLOWED_999_FILES = new Set(['app.css', 'journal.css', 'live_intel.css', 'scrollbar.css']);
  const ALLOWED_SIZES = new Set(['var(--fs-s)', 'var(--fs)', 'var(--fs-l)', 'var(--fs-xl)', 'inherit', '0', '0.9em']); // four sizes, one setting for density

  for (const f of listFiles('.css')) {
    const clean = stripComments(f.text);
    if (/rgba\(\s*5\s*,\s*245\s*,\s*255|#05f5ff/i.test(clean)) {
      cyanIssues.push(f.name);
    }
    for (const m of clean.matchAll(/border-radius\s*:\s*([^;}{]+)/g)) {
      const val = m[1].trim().replace(/\s+/g, ' ');
      if (!ALLOWED_RADII.has(val)) {
        radiusIssues.push(`${f.name}: border-radius: ${val}`);
      }
      if (val === '999px' && !ALLOWED_999_FILES.has(f.name)) {
        radiusIssues.push(`${f.name}: unexpected 999px pill radius`);
      }
    }
    for (const m of clean.matchAll(/font-size\s*:\s*([^;}{]+)/g)) {
      const val = m[1].trim();
      if (!ALLOWED_SIZES.has(val)) {
        sizeIssues.push(`${f.name}: font-size: ${val}`);
      }
    }
  }

  assert.deepEqual(cyanIssues, [], `Legacy #05f5ff / rgba(5,245,255) cyan drift found in: ${cyanIssues.join(', ')}`);
  assert.deepEqual(radiusIssues, [], `Non-canonical border-radius values:\n${radiusIssues.join('\n')}`);
  assert.deepEqual(sizeIssues, [], `Splintered font-size values (use canonical scale tokens):\n${sizeIssues.join('\n')}`);
});

test('UI Consistency Gate 4: scripts load every other script, style sheet and Wasm file with ?v= cache-busting', () => {
  // The address of an import, a fetch, a worker or a link, written without anything that could add the version.
  const written = /(?:\bfrom\s*|\bimport\s*\(?\s*|\b(?:fetch|Worker)\(\s*|\.href\s*=\s*)(['"`])[^'"`$]+\.(?:js|css|wasm)\1/g;
  const unversioned = listFiles('.js').flatMap((f) => [...f.text.matchAll(written)].map(([code]) => `${f.name}: ${code}`));
  assert.deepEqual(unversioned, [], 'use assetUrl(), and for a fixed import: await import(`./x.js${new URL(import.meta.url).search}`)');
});

test('UI Consistency Gate 5: #idx-sprite nav symbols & viz_kit.js strict CSP/icon parity', async () => {
  const html = fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8');
  const spriteSymbols = new Set([...html.matchAll(/<symbol\s+id="([^"]+)"/g)].map((m) => m[1]));
  const missingUseRefs = [];
  for (const m of html.matchAll(/<use[^>]*href="#([^"]+)"/g)) {
    if (!spriteSymbols.has(m[1])) missingUseRefs.push(m[1]);
  }
  assert.deepEqual(missingUseRefs, [], `Broken <use href="#..."> references in index.html: ${missingUseRefs.join(', ')}`);

  const vizMod = await import('../public/viz_kit.js');
  const iconKeys = new Set(Object.keys(vizMod.OBS_ICON_SPECS || {}));
  assert.ok(iconKeys.size >= 36, `Expected >= 36 geometric icons in viz_kit.js, found ${iconKeys.size}`);

  const vizSrc = stripComments(fs.readFileSync(path.join(PUBLIC, 'viz_kit.js'), 'utf8')).replace(/\/\/[^\n]*/g, '');
  assert.ok(!/\binnerHTML\b|\bouterHTML\b|\binsertAdjacentHTML\b/.test(vizSrc), 'viz_kit.js must not use innerHTML');
  assert.ok(!/\.style\./.test(vizSrc), 'viz_kit.js must not write inline .style.* properties (strict CSP)');

  const badIconCalls = [];
  for (const f of listFiles('.js')) {
    for (const m of f.text.matchAll(/\b(?:createObsIcon|decorateHeader)\([^,)]*['"]([a-z0-9-]+)['"]/g)) {
      const key = m[1];
      if (!iconKeys.has(key)) badIconCalls.push(`${f.name}: unknown icon "${key}"`);
    }
  }
  assert.deepEqual(badIconCalls, [], `Unknown viz_kit icon references:\n${badIconCalls.join('\n')}`);
});

test('The lab pages get every function that lab.js asks for', () => {
  const lab = fs.readFileSync(path.join(PUBLIC, 'lab.js'), 'utf8');
  const app = fs.readFileSync(path.join(PUBLIC, 'app.js'), 'utf8');
  const asked = lab.match(/const \{([^}]*\bonOpenLive\b[^}]*)\} = hooks;/);
  assert.ok(asked, 'lab.js no longer takes its functions from `hooks`');
  const start = app.indexOf('await mountLabCockpit(');
  assert.ok(start > 0, 'app.js no longer mounts the lab');
  // The functions that every view gets stand in one object.
  const given = app.slice(start, app.indexOf('\n    });', start)).replace('...paneOpts', app.match(/^const paneOpts = \{(.*)\};$/m)[1]);
  const missing = asked[1].split(',').map((s) => s.trim()).filter((k) => k && !new RegExp(`\\b${k}:`).test(given));
  assert.deepEqual(missing, [], `app.js does not pass: ${missing.join(', ')}. A button of the lab then does nothing, without an error.`);
});

test('The LIVE panel shares no class name with another part of the site', () => {
  const names = (file) => {
    const css = stripComments(fs.readFileSync(path.join(PUBLIC, file), 'utf8'));
    return new Set([...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => [...m[1].matchAll(/\.([a-z][\w-]*)/gi)].map((c) => c[1])));
  };
  // app.css and live_intel.css style the panel too. States are used together with a name.
  const others = fs.readdirSync(PUBLIC).filter((f) => f.endsWith('.css') && !['live_panel.css', 'live_intel.css', 'app.css'].includes(f));
  const ofPanel = [...names('live_panel.css')].filter((c) => !/^(is-.*|active|fbtn)$/.test(c));
  assert.ok(ofPanel.includes('ls-row') && others.includes('lean_viewer.css'));
  const shared = others.flatMap((f) => [...names(f)].filter((c) => ofPanel.includes(c)).map((c) => `.${c} in ${f}`));
  assert.deepEqual(shared, [], `also in live_panel.css: ${shared.join(', ')}. The sheet loaded last changes the other view.`);
});
