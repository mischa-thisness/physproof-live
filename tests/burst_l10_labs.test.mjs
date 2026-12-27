import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { SYNTHETIC_SELF_TEST_CSV, runHensenHeraldingFilter } from '../public/lab.js';
import { MAGIC_LEAN_CLAIMS } from '../public/lab_magic.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('#lab self-test: every rule of the heralding filter rejects one row', () => {
  const res = runHensenHeraldingFilter(SYNTHETIC_SELF_TEST_CSV);
  const { totalRows, validTrials, rejectedOutOfWindow, rejectedSameChan, rejectedInvalidMarker, rejectedExcite, malformedLines } = res;
  assert.deepEqual(
    { totalRows, validTrials, rejectedOutOfWindow, rejectedSameChan, rejectedInvalidMarker, rejectedExcite, malformedLines },
    { totalRows: 6, validTrials: 2, rejectedOutOfWindow: 1, rejectedSameChan: 1, rejectedInvalidMarker: 1, rejectedExcite: 1, malformedLines: 0 }
  );
});

test('#lab/magic: the Kirchmair theorems named in the claims exist', () => {
  const claim = MAGIC_LEAN_CLAIMS.find((c) => c.module.endsWith('PeresMerminContextualityTest'));
  const dossier = fs.readFileSync(path.join(ROOT, 'dossiers/Validation/QuantumInfo/PeresMerminContextualityTest.json'), 'utf8');
  for (const name of claim.decl.split(' & ')) assert.ok(dossier.includes(`"PhysProof.${name}"`), `${name} is not a theorem of ${claim.module}`);
});

test('the labs in Chrome say what was read, checked and counted', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());

  /** Opens a lab. `run` evaluates an expression in the page, and can wait there with `until`. */
  const open = async (t, hash, live = {}) => {
    const { srv, port } = await startStaticServer(live);
    t.after(() => closeServer(srv));
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    const url = `http://127.0.0.1:${port}/#${hash}`;
    await cdp.send('Page.navigate', { url });
    const run = (code) => cdp.evalJs(`(async () => {
      const until = async (get) => { for (let i = 0; i < 300; i++) { const v = get(); if (v) return v; await new Promise((r) => setTimeout(r, 50)); } throw new Error('nothing for ' + get); };
      ${code}
    })()`);
    return { cdp, run, live };
  };

  await t.test('#lab: a damaged text file shows how many lines could not be read', async (t) => {
    const { run } = await open(t, 'lab');
    const report = (text) => run(`
      const input = await until(() => document.getElementById('lab-file-input'));
      const out = document.getElementById('lab-drop-out');
      out.textContent = '';
      const files = new DataTransfer();
      files.items.add(new File([${JSON.stringify(text)}], 'bell_open_data.txt'));
      input.files = files.files;
      input.dispatchEvent(new Event('change'));
      return (await until(() => out.querySelector('.lab-kv-grid') && out)).textContent;
    `);
    assert.match(await report('no\nmeasurement\nhere\n'), /0 rows → 0 trials.*LINES NOT READABLE3 skipped/s);
    assert.match(await report(SYNTHETIC_SELF_TEST_CSV), /6 rows → 2 trials.*LINES NOT READABLE0IN-RAM/s);
  });

  await t.test('#lab/v2: every lens has its own address, and that address opens it', async (t) => {
    const { cdp, run } = await open(t, 'lab/v2');
    for (const [label, hash] of [['Foundational Micro-Labs', '#lab/micro_labs'], ['Expedition & GPU Telemetry', '#lab/telemetry'], ['Campaigns E4/E3.5', '#lab/v2']]) {
      const button = `[...document.querySelectorAll('.lv2-lens-btn')].find((b) => b.textContent.includes(${JSON.stringify(label)}))`;
      assert.equal(await run(`(await until(() => ${button})).click(); return location.hash;`), hash);
      await cdp.send('Page.reload');
      await new Promise((r) => setTimeout(r, 500));
      assert.equal(await run(`return (await until(() => ${button})).getAttribute('aria-selected');`), 'true', `${hash} opens ${label}`);
      assert.equal(await run('return location.hash;'), hash);
    }
  });

  await t.test('#lab/magic: an exact value that is not proved says so, and tamper mode names the file it checks', async (t) => {
    const { run } = await open(t, 'lab/magic');
    const check = (setup) => run(`
      const card = await until(() => [...document.querySelectorAll('.mg-cert-card')].find((b) => b.textContent.startsWith('|CCZ>')));
      ${setup}
      const button = document.getElementById('lab-magic-verify-btn');
      button.click();
      await until(() => !button.disabled);
      return button.closest('section').querySelector('.mg-console').textContent;
    `);
    const real = await check('card.click();');
    assert.match(real, /CERTIFICATE : magic_3q_ccz /);
    assert.match(real, /EXACT RoM +: 23\/9 \(2\.5556\) · from the manifest, NOT proved by this certificate/);
    assert.match(real, /MUTANT GATE .*recorded in the manifest, not run here/);
    const damaged = await check(`document.getElementById('lab-magic-tamper-btn').click();`);
    assert.match(damaged, /^CERTIFICATE : damaged copy of magic_1q_t; the selected magic_3q_ccz is not checked in this mode$/m);
    assert.doesNotMatch(damaged, /RoM|POLYTOPE/);
    assert.match(damaged, /stabilizer \|0> : .*\(recorded in the manifest, not run here\)/);
  });

  await t.test('#lab/magic: just outside the octahedron the text claims no separation on the rational grid', async (t) => {
    const { run } = await open(t, 'lab/magic');
    const detail = (theta, phi, radius) => run(`
      await until(() => document.querySelector('.mg-cert-card'));
      const sliders = document.querySelectorAll('.mg-sliders input');
      [${theta}, ${phi}, ${radius}].forEach((v, i) => { sliders[i].value = v; sliders[i].dispatchEvent(new Event('input')); });
      return document.querySelector('.mg-status .mg-note').textContent;
    `);
    assert.match(await detail(0.5, 11, 0.99), /too close to the facet for the 1\/1000 grid \(1000\/1000\)/);
    assert.match(await detail(45, 0, 1), /on the grid 1414\/1000 > 1$/);
  });

  await t.test('#lab/pi: empty bins are counted, and an HTTP error ends the wait for live events', async (t) => {
    const { run } = await open(t, 'lab/pi', { '?log=live': null });
    assert.match(await run(`return (await until(() => /HTTP/.test(document.querySelector('.pi-live-list')?.textContent) && document.querySelector('.pi-live-list'))).textContent;`), /could not be read \(HTTP 503\)/);
    const bins = (steps) => run(`
      const slider = document.getElementById('pi-cb-steps');
      slider.value = ${steps};
      slider.dispatchEvent(new Event('input'));
      return [...document.querySelectorAll('.lab-pi-panel tr')].map((r) => r.textContent.match(/empty hex bins(\\d+) \\/ 16/)).find(Boolean)[1];
    `);
    assert.equal(await bins(64), '1');
    assert.equal(await bins(1024), '0');
  });

  await t.test('#lab/quest: a worker that cannot start frees the button, and a discovery without a status is not green', async (t) => {
    const quest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/lab-quest.json'), 'utf8'));
    Object.assign(quest.solved[0], { proof_url: '/data/magic_1q_t.ndjson.gz', decl: 'MagicFarkas.cert_magic_1q_t' }); // a proof that is in the repository
    const { run, live } = await open(t, 'lab/quest', { '/lab-quest.json': quest, '/kernel_worker.js': null });
    const [status, disabled] = await run(`
      const button = await until(() => document.querySelector('.lq-row .btn-verify'));
      const card = button.closest('.lq-row');
      button.click();
      await until(() => /ERROR/.test(card.textContent));
      return [card.textContent, button.disabled];
    `);
    assert.match(status, /ERROR: the kernel worker could not start/);
    assert.equal(disabled, false);
    delete live['/kernel_worker.js'];
    assert.match(await run(`
      const card = document.querySelector('.lq-row .btn-verify').closest('.lq-row');
      card.querySelector('.btn-verify').click();
      return (await until(() => /VERIFIED ✓|FAILED/.test(card.textContent) && card)).textContent;
    `), /VERIFIED ✓/, 'the next click starts a new worker');
    const [text, cls, tipKey] = await run(`
      const card = [...document.querySelectorAll('#lq-panel-discoveries .lq-row')].find((c) => c.textContent.includes('C4+B4 FP64 NSS'));
      const pill = card.querySelector('.lq-pill');
      return [pill.textContent, pill.className, pill.dataset.tipKey];
    `);
    assert.deepEqual([text, cls, tipKey], ['NO STATUS', 'lq-pill lq-st-queued', 'lab.quest.tension_wall']);
  });
});
