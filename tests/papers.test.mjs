import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { ALL_PAPERS, PAPER_PLACES, paperAt } from '../public/papers.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { FAKE_SOCKETS, LIVE } from './helpers/live_messages.mjs';
import { openDossier } from './helpers/open_dossier.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const PUB = path.join(ROOT, 'public');
const read = (name) => fs.readFileSync(path.join(PUB, name));
const json = (name) => JSON.parse(read(name));
const modules = PAPER_PLACES.filter((place) => place.startsWith('PhysProof.'));

test('papers: every page that links to a paper exists, and so do the files', () => {
  assert.ok(ALL_PAPERS.length >= 3, 'All three archived preprints must be listed in ALL_PAPERS');
  for (const paper of ALL_PAPERS) {
    assert.equal(read(paper.pdf).subarray(0, 5).toString(), '%PDF-', paper.pdf);
    assert.equal(read(paper.zip).subarray(0, 2).toString(), 'PK', paper.zip);
    assert.match(paper.doi, /^10\.5281\/zenodo\.\d+$/, paper.title);
    assert.match(paper.state, /licence CC BY 4\.0/, paper.title);
    assert.match(paper.state, /not peer reviewed, and not checked by anybody outside the project/, paper.title);
    if (paper.pdf.includes('library-audit')) assert.match(paper.state, /AI systems did the audit .* no person has checked the texts/);
  }
  const exhibits = json('data/exhibits.json').exhibits.map((e) => `lab/exhibits/${e.slug}`);
  const links = json('data/lab-chain.json').links.map((l) => `lab/chain/${l.id}`);
  for (const place of PAPER_PLACES) {
    const known = place.startsWith('PhysProof.')
      ? fs.existsSync(path.join(ROOT, 'dossiers', `${place.replace('PhysProof.', '').replaceAll('.', '/')}.json`))
      : place === 'lab/noise' || place === 'lab/cliff' || place === 'os' || place === 'soc' || exhibits.includes(place) || links.includes(place);
    assert.ok(known, `${place} is no page`);
    const paper = paperAt(place);
    assert.equal(read(paper.pdf).subarray(0, 5).toString(), '%PDF-', paper.pdf);
    assert.equal(read(paper.zip).subarray(0, 2).toString(), 'PK', paper.zip);
    assert.match(paper.state, /licence CC BY 4\.0/, 'the licence that NOTICE.md, the paper and .zenodo.json name');
    assert.match(paper.state, /not peer reviewed, and not checked by anybody outside the project/, 'a link never stands without its limits');
    if (paper.doi) {
      assert.match(paper.state, /^Preprint /, 'an archived paper is a preprint');
      assert.match(paper.state, /10\.5281\/zenodo\.\d+/, 'the archived Zenodo DOI');
    } else {
      assert.match(paper.state, /^Draft of /, 'a paper without an archive entry is called a draft');
    }
    if (paper.pdf.includes('dark-energy')) assert.match(paper.state, /Others published tests with the same main conclusion before ours/);
    if (paper.pdf.includes('two-programs')) assert.match(paper.state, /no hardware has been built/);
    if (place.startsWith('PhysProof.')) assert.match(paper.why, /not a proof/, `${place}: a data test is not taken for a proof`);
  }
  for (const other of ['lab/bell', 'lab/chain/L01', 'constructor', '']) assert.equal(paperAt(other), null);
});

test('papers in Chrome: each page shows its link with the limits, and the other pages show none', { timeout: 180_000 }, async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer(LIVE);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  /** Opens a page, runs `open` until the page shows `built`, and returns the box around the link to the PDF. */
  const boxOn = async (hash, built, open = '') => {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    try {
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: FAKE_SOCKETS });
      await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/${hash}` });
      let ready = false;
      for (let i = 0; i < 120 && !ready; i++) {
        ready = await cdp.evalJs(`Boolean(${built})`);
        if (!ready && open && i % 12 === 0) await cdp.evalJs(open);
        if (!ready) await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(ready, `${hash || open}: the page never opened`);
      return await cdp.evalJs(`(() => {
        const [a, ...more] = [...document.querySelectorAll('a[href^="/papers/"][href$=".pdf"]')].filter((n) => n.getClientRects().length);
        if (!a) return null;
        const box = a.closest('#cd-paper, .ch-block, .pn .exh-list, .md-line, .rv-paper');
        const host = box.matches('.exh-list') ? box.parentElement : box;
        return { text: host.textContent, hrefs: [...host.querySelectorAll('a')].map((n) => n.getAttribute('href')), more: more.length };
      })()`);
    } finally {
      cdp.close();
    }
  };
  const check = (box, place) => {
    const paper = paperAt(place);
    assert.ok(box, `${place}: no link to the paper`);
    const wantHrefs = paper.doiUrl ? [paper.pdf, paper.zip, paper.doiUrl] : [paper.pdf, paper.zip];
    assert.deepEqual([box.hrefs, box.more], [wantHrefs, 0], place);
    for (const words of [paper.title, paper.why, paper.state]) assert.ok(box.text.includes(words), `${place} does not say: ${words}`);
  };

  check(await boxOn('#lab/noise', `document.getElementById('cd-paper')`), 'lab/noise');
  check(await boxOn('#os', `document.getElementById('rv-paper')`), 'os');
  check(await boxOn('#soc', `document.getElementById('soc-paper')`), 'soc');
  check(await boxOn('#lab/exhibits/dark-energy', `document.querySelector('.exh-detail')`), 'lab/exhibits/dark-energy');
  assert.equal(await boxOn('#lab/exhibits/broken-chips', `document.querySelector('.exh-detail')`), null);
  const linkOf = (id) => [`[...document.querySelectorAll('.ch-top .ch-row-id')][0]?.textContent === '${id}'`, `[...document.querySelectorAll('.ch-row')].find((n) => n.querySelector('.ch-row-id').textContent === '${id}')?.click()`];
  check(await boxOn('#lab/chain', ...linkOf('B7')), 'lab/chain/B7');
  assert.equal(await boxOn('#lab/chain', ...linkOf('B4')), null);

  const dossierOf = (module) => `!document.getElementById('mod-dossier')?.hidden && document.querySelector('#mod-dossier .md-line') && document.getElementById('mod-dossier').textContent.includes('NOVELTY') && document.getElementById('mod-dossier').textContent.includes('${module.split('.').at(-1)}')`;
  for (const module of modules) check(await boxOn('', dossierOf(module), openDossier(module)), module);
  const other = 'PhysProof.Foundations.Pregeometry.GridOrientation';
  assert.equal(await boxOn('', dossierOf(other), openDossier(other)), null);
});
