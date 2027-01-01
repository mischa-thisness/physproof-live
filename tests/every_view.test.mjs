import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE, SAME_CLOCK } from './helpers/live_messages.mjs';
import { openDossier } from './helpers/open_dossier.mjs';
import { figuresIn, textsIn, wholeSweep, withOtherFigures } from './helpers/other_files.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { RECORD, numbersOf, readView, textOf, unexplained } from './helpers/view_texts.mjs';
import { serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Each view with its element, its own data files or live messages, and something that it builds from them. `on` are switches
// to turn on, `tabs` are buttons to press one after the other. `own` are the parts of its texts that no file can explain, because the page itself measures, counts or
// computes these figures. They are cut out, and the rest of the text is still checked.
const BUILDS = Object.keys(LIVE).filter((name) => name.startsWith('?log=builds'));
const VIEWS = [
  {
    hash: 'os',
    root: '#riscv-view',
    files: ['lean-os.json'],
    built: '.rv-word',
    // The emulator counts steps, traps, PMP checks and page walks itself, and it names the cause of a trap.
    own: /(?<=^#rv-status .*)(PC 0x\w+…|[\d,]+ cyc)|(?<=^(#rv-reg-delta|\.insp-v) \| ).*|(?<=^#rv-now-(step|traps) \| )\d+\/\d+$|(?<=^#rv-now-trap \| )\d+ \([^)]*\) @ 0x[\da-f]+$|(?<=^(#rv-now-(pmp|walks) \| |\.rv-fault-tag \| TRAP mcause=))\d+$/g,
  },
  {
    hash: 'journal',
    root: '#journal-view',
    files: ['chronicle.json', 'history.json'],
    built: '.j-mx-c',
    // It counts the rows of the index and of its filters itself; the text of a commit link is a hash.
    own: /(?<=^(#j-frontier-mod-cnt|#journal-areas-pill|\.j-kpi-row|\.j-area-n|\.j-front-v|\.j-eb-tot-lbl|\.eb-cell-\w+(-\w+)?( aria-label)?|\.eb-cell-count) \| ).*|(?<=^\.j-count \| )\d+$|(?<=^\.j-prov-link \| )[\da-f]{7}$/g,
  },
  {
    hash: 'graph',
    root: '#graph-view',
    files: ['meta.json', 'tags.json', 'soc.json', 'proofs.json', '?message=main'], // the sizes of the groups are in meta.json
    built: '.glbl-sector',
    // It counts its modules and links itself, in physproof.bin and graph.bin.
    own: /6h session|[\d,]+\/[\d,]+(?= pure)|(?<=^#ghud-pure \| ).*|[\d,]+n · [\d,]+e/g,
  },
  { hash: 'control', root: '#control-view', files: ['control-cert.json', 'phase2-controllers.json', 'proofs.json'], built: '.ctrl-proof-title' },
  // The list under #lab loads no data. tests/lab_cards.test.mjs compares the figures on its cards with the files.
  { hash: 'lab/bell', root: '.lab-main, .lab-loading', files: ['lab.json'], built: '.lab-svg-val' },
  { hash: 'lab/pi', root: '.lab-pi-panel', files: ['lab-pi.json'], built: '.pi-rung-num', own: /(?<=^\.lab-kv-v .*)[\d.]+ ms\b|(?<=^\.fbtn \| )PROVED/g },
  { hash: 'lab/quest', root: '.lab-quest-panel', files: ['lab-quest.json', 'proofs.json'], built: '.lq-kpi-v' },
  { hash: 'lab/zeta', root: '.lab-zeta-panel', files: ['lab-zeta.json'], built: '.zt-stage-num', own: /(?<=^\.(lab-kv-v|c-live) \| )[\d.]+ ms\b/g },
  {
    hash: 'lab/silicon',
    root: '.lab-silicon-panel',
    files: ['lab-silicon.json', 'proofs.json'],
    built: '.si-kpi-v',
    own: /[\d,]+(?=( ×|x) (kT ln 2|Landauer))|(?<=SOC-001 ≈ |ui\.wasm )[\d.]+/g,
  },
  { hash: 'lab/magic', root: '.lab-magic-panel', files: ['lab-magic.json'], built: '.mg-cert-card' },
  {
    hash: 'lab/ym',
    root: '.lab-ym-panel',
    files: ['lab-ym.json'],
    built: '.ym-cert-card',
  },
  { hash: 'lab/sweep', root: '.lab-sweep-panel', files: ['lab-sweep.json'], built: '.lsw-canary-row', tabs: '.lsw-btp-btn' },
  {
    hash: 'lab/v2',
    root: '.lab-v2-panel',
    files: ['lab-v2.json', 'lab-campaigns.json', 'lab-omnibus.json'],
    built: '.lv2-kpi-v',
    tabs: '.lv2-lens-btn',
    own: /(?<=OMNIBUS LEDGER )\(.*|\d+(?= PREDICTIONS$)|(?<=^\.(lv2-exp-name|vk-leg-val|lv2-chip-btn) \| ).*|(?<=^\.lv2-svg-lbl \| )\d+$/g,
  },
  { hash: 'verify', root: '#kernel-drawer', files: ['proofs.json'], built: '.k-sum', own: /\d+ with a size/g },
  ...['eleven-broken-chips', ...JSON.parse(fs.readFileSync(path.join(PUB, 'data', 'exhibits.json'), 'utf8')).exhibits.map(({ slug }) => slug).filter((slug) => slug !== 'broken-chips')].map((slug) => ({
    hash: `exhibits/${slug}`,
    root: '#lab-exhibits-panel',
    files: ['exhibits.json'],
    built: '.exh-detail',
  })),
  {
    hash: 'glossary',
    root: '#lean-viewer-drawer',
    files: ['meta.json'],
    built: '.lv-gloss-tech',
    own: /[\d,]+ exported closures|(?<=^\.lv-md-code-inline \| )PROVED$/g,
  },
  {
    hash: '',
    open: openDossier('PhysProof.Targets.YangMillsMassGap'),
    root: '#mod-dossier',
    files: ['dossier-targets.json'],
    built: '.md-v3-dot-p',
    // Depth comes from physproof.bin, and the use counts of importers from graph.bin.
    own: /\d+ custom axioms? · tainted.*|(?<=Compiled Lean 4 theorem module · ).*|(?<=^\.md-depth \| )L\d+$|(?<=^\.md-bin \| )\d+\+?$/g,
  },
  ...['compute', 'web'].map((page) => ({
    hash: `telemetry/${page}`, // each page is hidden while the other one shows, but both have their figures
    root: '#telemetry-view',
    files: ['?message=telemetry', '?message=main', ...BUILDS, '?log=archive'],
    built: '.insp-agg-pill',
    on: '#tel-charts-toggle, #build-compare-toggle',
    tabs: '#tel-cohort-group .fbtn',
    // It works out the size of physproof.bin in KB from the bytes in meta.json. The line below checks that size.
    own: /(?<=^#stat-perf( title)? \| ).*|(?<=^#stat-engine-sub \| PPL3 · |^\.v \| )[\d,]+(?= KB\b)|boot \d+ms|[\d.]+ ms(?= \()|\d+µs|(?<=compute: )[\d.]+ms$|\bn=\d+|~[\d.]+s|500ms|(?<=^\.btr-ts \| ).*/g,
  })),
  {
    hash: 'live',
    root: '#live-pane',
    files: ['?message=main', '?message=lean-os', '?message=soc', '?message=lab', '?message=telemetry', 'live-stories.json', 'live-pictures.json', ...BUILDS],
    built: ':is(.ls-row, .ev-ts)', // under RAW, the last button, the lines are shown instead of the entries
    on: '.live-pane-toggle',
    tabs: '.live-col-bar .fbtn',
    // Also counts modules.length itself in .lm-built when tally.built is omitted from the build record.
    own: /(?<=^\.ev-ts( aria-label| data-tip-live)? \| ).*|(?<=^#live-ftr-summary( data-tip-live)? \| ).*|(?<=^#live-history-\S+ \| )[\d,]+( of [\d,]+)?(?= entries)|(?<=^#live-history-\S+( data-tip-live)? \| (\S+ · )?)\d+(?=\/)|(?<=^#live-rate.* )#[\d\/]+|(?<=^\.fbtn \| )CLEAN|(?<=^\.lm-built \| )[\d,]+$/g,
  },
  { hash: '', open: `document.getElementById('agents-toggle')?.click()`, root: '#agents-pop', files: ['?log=telemetry-summary'], built: '.radar-chip' },
];
// The same for every view: axis labels, the frame rate, the test server's address and answers, and the labels of the
// fullscreen buttons, which copy a heading before its figures are there.
const OWN = /(?<=^\.(vk-y-tick|exh-tick|f-max-btn)( \S+)? \| ).*|\d+ FPS|https?:\/\/\S+|HTTP \d+|(?<=SYNCED )[\d:]+/g;
const VERDICT = /✓| \| (KERNEL )?(PASS|VERIFIED|PROVED|KILLED|SHIELDED|CERTIFIED|CLOSED|ACCEPTED|ADMITTED|CLEAN)( [·(✓—]|$)/;
/** Whether a number can hardly be the same by chance: at least four digits, no year and no power of two. */
const isTelling = (n) => String(n).replace(/\D/g, '').replace(/^0+|0+$/g, '').length > 3 && !(n >= 1900 && n < 2100) && !Number.isInteger(Math.log2(n));

test('every view in Chrome: figures come from its files, a missing one is a dash, and a file that failed is asked for again', { concurrency: 3 }, async (t) => {
  // In the sync job this would only repeat the run on the push, for about one of its 20 minutes.
  if (process.env.PHYSPROOF_DATA_DIR) {
    t.skip('The sync job brings only new data, and this test reads the released files');
    return;
  }
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const read = (name) =>
    LIVE[name] ??
    (name === 'lab-sweep.json' ? wholeSweep() : JSON.parse(fs.readFileSync([path.join(PUB, name), path.join(PUB, 'data', name)].find(fs.existsSync), 'utf8')));
  // The numbers in tags.json are positions of modules in physproof.bin.
  const change = (name, options) => (name === 'tags.json' ? read(name) : withOtherFigures(read(name), options));
  /** The files at both addresses where the views look for them. */
  const serve = (names, content) => Object.fromEntries(names.flatMap((name) => {
    const doc = content(name);
    return name in LIVE ? [[name, doc]] : [[`/${name}`, doc], [`/data/${name}`, doc]];
  }));
  const names = [...new Set(VIEWS.flatMap(({ files }) => files)), 'meta.json'];
  // The same emulator with 2,003 more bytes, which it ignores.
  const emulator = Buffer.concat([fs.readFileSync(path.join(PUB, 'riscv.wasm')), Buffer.from([0, 0xd0, 0x0f, 1, 120]), Buffer.alloc(1998)]);
  // A text would become a dash in fig(), which looks like a missing value, so this copy reports it.
  const reporting = fs.readFileSync(path.join(PUB, 'figures.js'), 'utf8').replace(
    'export const fig = (value, format = grouped) => (',
    "$&typeof value === 'string' && value && window.__errors.push(`fig() got the text ${value}`), "
  );
  assert.match(reporting, /fig\(\) got the text/);
  // Older events never arrive, so the live views have to show the totals that the server told them.
  const OTHER = { ...serve(names, (name) => change(name)), '/riscv.wasm': emulator, '/figures.js': Buffer.from(reporting), '?log=sessions': null, '?log=telemetry': null, '?log=live': null };
  const NO_NUMBERS = { ...OTHER, ...serve(names, (name) => change(name, { missing: true })) };
  const EMPTY = { ...OTHER, ...serve(names.filter((name) => name !== 'meta.json'), (name) => ({ type: LIVE[name]?.type })) };
  const startPage = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8').replaceAll('&amp;', '&');
  const startTexts = new Set(startPage.match(/(?<=>)[^<]+/g).map((text) => text.replace(/\s+/g, ' ').trim()));

  const openPage = async (t, view, live, messagesLate) => {
    const { srv, port, pending } = await startStaticServer(live);
    t.after(() => closeServer(srv));
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__messagesLate = ${messagesLate};${SAME_CLOCK};${RECORD};${FAKE_SOCKETS}` });
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); // the views stop in a background tab
    await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#${view.hash}` });

    /** The lines of the view as soon as it stops growing. */
    const settled = async () => {
      let seen;
      for (let i = 0, calm = 0; i < 100 && calm < 3; i++) {
        await sleep(80);
        const before = seen?.elements;
        seen = await cdp.evalJs(readView(view.root));
        calm = seen.elements && seen.elements === before && !pending() ? calm + 1 : 0;
      }
      return seen.lines;
    };
    const isBuilt = async () => {
      for (const end = Date.now() + 20_000; Date.now() < end; await sleep(100)) {
        if (await cdp.evalJs(`Boolean(document.querySelector('${view.root}')?.querySelector('${view.built}'))`)) return;
      }
      assert.fail(`${view.root}: shows nothing from its files`);
    };
    const lines = async () => {
      // A switch works as soon as the script of its view has loaded, and some only if there is something to show.
      const switches = `[...document.querySelectorAll('${view.on}')].filter((b) => (b.ariaPressed ?? b.ariaExpanded) !== 'true' && (b.click(), true)).length`;
      for (let i = 0; view.on && i < 10 && (await cdp.evalJs(switches)); i++) await sleep(200);
      const found = await settled();
      const tabs = view.tabs ? await cdp.evalJs(`document.querySelectorAll('${view.tabs}').length`) : 0;
      for (let i = 0; i < tabs; i++) {
        await cdp.evalJs(`document.querySelectorAll('${view.tabs}')[${i}].click()`);
        found.push(...(await settled()));
      }
      return [...new Set(found.map((line) => line.replace(OWN, '…').replace(view.own ?? OWN, '…')))];
    };
    const open = async () => {
      for (let i = 0; view.open && i < 20 && (await cdp.evalJs(`document.querySelector('${view.root}')?.hidden ?? true`)); i++) {
        await cdp.evalJs(view.open);
        await sleep(600);
      }
    };
    const reopen = async () => {
      await cdp.evalJs(`document.getElementById('md-close').click(); location.hash = '#index'`);
      await sleep(300);
      await cdp.evalJs(`location.hash = '#${view.hash}'`);
      await open();
    };
    await open();
    return { isBuilt, lines, reopen, text: (id) => cdp.evalJs(`document.getElementById('${id}').textContent`), errors: () => cdp.evalJs('window.__errors') };
  };

  /** Asks for problems until there are none, for up to 20 s, because the parts of a view load at different times. */
  const expectNone = async (problems) => {
    const end = Date.now() + 20_000;
    let found = await problems();
    while (found.length && Date.now() < end) {
      await sleep(200);
      found = await problems();
    }
    assert.deepEqual(found, []);
  };

  await Promise.all(VIEWS.map((view) => t.test(`#${view.hash} ${view.root}`, async (t) => {
    const figures = (content) => new Set(view.files.flatMap((name) => [...figuresIn(content(name))]));
    const [released, changed] = [figures(read), figures((name) => change(name))];
    // Texts with other digits than in the released file, so a view that shows one has it from the file.
    const texts = view.files.flatMap((name) => [...textsIn(change(name)).difference(textsIn(read(name)))]);
    const failing = view.files.filter((name) => name !== 'meta.json'); // no page starts without that one
    const live = { ...OTHER, ...serve(failing, () => null) };
    // The first page gets its live messages late, and the third one early after its reopening: the order must not matter.
    const pages = await Promise.all([OTHER, NO_NUMBERS, live, EMPTY].map((files) => openPage(t, view, files, files === OTHER)));
    const [other, noNumbers, failed, empty] = pages;

    /** The lines with a figure that the reference lacks, and that neither the page itself nor its first text explains. */
    const madeUp = (what, lines, reference, fromFile) =>
      unexplained(lines, reference, fromFile)
        .filter((line) => !startTexts.has(textOf(line)))
        .map((line) => `${what}: ${line}`);
    await Promise.all([other.isBuilt(), noNumbers.isBuilt()]);
    let shown;
    await expectNone(async () => {
      let dashes, without, bare;
      [shown, dashes, without, bare] = await Promise.all(pages.map((page) => page.lines()));
      const showsFile = shown.some((line) => numbersOf(line).some((n) => changed.has(n) && !released.has(n)));
      const typed = [...shown, ...dashes].filter((line) => numbersOf(line).some((n) => released.has(n) && !changed.has(n) && isTelling(n)));
      return [
        ...(showsFile ? [] : ['shows no figure of its files']),
        ...(!failing.length || without.some((line) => !shown.includes(line) && /could not|failed|not loaded|—/i.test(line)) ? [] : ['does not say that a file is missing']),
        ...madeUp('made up, the file has no number for it', dashes, shown, texts),
        ...madeUp('made up, the file failed', without, shown),
        ...madeUp('made up, the file is empty', bare, shown),
        ...[...without, ...bare].filter((line) => VERDICT.test(line)).map((line) => `verdict without the file: ${line}`),
        ...typed.map((line) => `in the code, the file has another number: ${line}`),
      ];
    });
    if (view.hash === 'telemetry/web') {
      assert.equal(await other.text('stat-engine-sub'), `PPL3 · ${(change('meta.json').bin_bytes / 1024).toFixed(0)} KB`, 'the size comes from meta.json');
      assert.doesNotMatch(await noNumbers.text('stat-engine-sub'), /\d KB/, 'no size without the bytes');
    }
    if (view.hash === 'os') assert.ok(shown.some((line) => line.endsWith(` · riscv.wasm ${(emulator.length / 1024).toFixed(1)} KB`)), 'counts the bytes of the emulator');

    Object.assign(live, OTHER);
    await failed.reopen();
    await failed.isBuilt();
    await expectNone(async () => {
      const [first, dashes, again, bare] = await Promise.all(pages.map((page) => page.lines()));
      return [
        ...madeUp('made up later, the file has no number for it', dashes, first, texts),
        ...madeUp('made up later, the file is empty', bare, first),
        ...madeUp('only after the file is back', again, first),
        ...madeUp('missing after the file is back', first, again),
      ];
    });
    assert.deepEqual((await Promise.all(pages.map((page) => page.errors()))).flat(), []);
  })));
});

test('every view in Chrome, by click and by address: scripts, style sheets and Wasm files have the version in their address', { concurrency: 4 }, async (t) => {
  // In the sync job this would only repeat the run on the push, because that job brings new data but no new scripts.
  if (process.env.PHYSPROOF_DATA_DIR) {
    t.skip('The sync job brings only new data, and this test is about the scripts');
    return;
  }
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const startPage = await (await fetch(await serveSite(t, new Map()))).text(); // the Worker writes the version into it
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  const carriesVersion = /\.(js|css|wasm)$/;
  const requested = [];
  const openPage = async (t, address, { html = startPage, width = 1440, touch = false } = {}) => {
    const files = { ...LIVE, '/index.html': Buffer.from(html), '?src=TRUST.md&repo=physproof&sha=main&format=json': { ok: true, content: '# Trust\n' } };
    const { srv, port, pending, requests } = await startStaticServer(files);
    t.after(() => closeServer(srv));
    requested.push(requests);
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: `navigator.modelContext = {};${FAKE_SOCKETS}` });
    await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); // the views stop in a background tab
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: false });
    if (touch) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
    /** Waits until the page has started and asks for nothing more. */
    const loaded = async () => {
      const end = Date.now() + 20_000;
      for (let calm = 0, count; calm < 3; count = requests.length) {
        assert.ok(Date.now() < end, 'the page does not stop loading');
        await sleep(50);
        const started = await cdp.evalJs('Boolean(window.__pplWasm) && !document.documentElement.dataset.preHydrating');
        calm = started && !pending() && requests.length === count ? calm + 1 : 0;
      }
    };
    const withoutVersion = () => requests
      .filter(({ pathname, search }) => carriesVersion.test(pathname) && search !== `?v=${version}`)
      .map(({ pathname, search, by }) => `${pathname}${search}, asked for by ${by}`);
    return { cdp, loaded, withoutVersion };
  };

  const addresses = new Set(['', '#soc/stage0', '#engine/attack', '#live', '#glossary', '#verify/hensen2015_e4', '?src=TRUST.md&repo=physproof']);
  await t.test('by click', async (t) => {
    const { cdp, loaded, withoutVersion } = await openPage(t, '');
    await loaded();
    const press = async (selector) => {
      const end = Date.now() + 20_000;
      while (!(await cdp.evalJs(`(() => { const target = document.querySelector('${selector}'); target?.click(); return Boolean(target); })()`))) {
        assert.ok(Date.now() < end, `${selector} is not there`);
        await sleep(100);
      }
      await loaded();
      addresses.add(await cdp.evalJs('location.hash'));
    };
    const pressTabs = async (parent) => {
      for (const id of await cdp.evalJs(`[...document.querySelectorAll('${parent} [role="tab"]')].map((tab) => tab.id)`)) await press(`#${id}`);
    };
    await pressTabs('header');
    await press('#tab-lab');
    for (const id of await cdp.evalJs(`[...document.querySelectorAll('#lab-view .lc-card')].map((card) => card.id)`)) await press(`#${id}`);
    for (const selector of [
      '#ctrl-verify-all', '#tab-control', '.ctrl-fold > summary', '#tab-soc', '#soc-stage0 > summary', '#stack-toggle', '#tab-journal', '.j-log .j-open', '[data-tip-key="journal.copy_svg"]', '#live-toggle', '#live-bar-main [data-lf-cat="dispatch"]', '#verify-toggle', '.lc-fold', '.lc-back',
      '#vendor-toggle', '#mfp-whatif-btn', '#footer-docs-btn', 'footer [data-doc-path]', '#glossary-link', '#tab-graph', '#graph-3d-alpha', '#tab-index', '#hud-expand', '#hud-cell-pillars', '#pillars-close', '.vrow',
    ]) await press(selector);
    await loaded();
    assert.deepEqual(withoutVersion(), []);
  });

  const open = (name, address, options) => t.test(name, async (t) => {
    const { loaded, withoutVersion } = await openPage(t, address, options);
    await loaded();
    assert.deepEqual(withoutVersion(), []);
  });
  await Promise.all([
    ...[...addresses].map((address) => open(address || 'start page', address)),
    // The Worker puts physproof.wasm into the page, which asks for the file only if that failed.
    open('start page on a phone, without physproof.wasm', '', { html: startPage.replace(/"wasmB64":"[^"]+"/, '"wasmB64":""'), width: 390, touch: true }),
  ]);

  const names = new Set(requested.flat().map(({ pathname }) => pathname.slice(1)));
  const unchecked = fs.readdirSync(PUB).filter((name) => carriesVersion.test(name) && !names.has(name));
  assert.deepEqual(unchecked, [], 'nothing above loads these files: add what a visitor has to press');
});
