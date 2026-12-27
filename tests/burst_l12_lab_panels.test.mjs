// The lab panels #lab (bridges, omnibus), #lab/ym and #lab/zeta, and the tooltips of Lean names.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { computeBridgeMetrics } from '../public/lab_v2.js';
import { creutzRowsFromManifest, summarizeYmManifest } from '../public/lab_ym.js';
import { formatLeanHoverTip } from '../public/lean_tips.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const YM = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/data/lab-ym.json'), 'utf8'));

test('B1: the shift between the two QED branches fits the Lean module, 6.8e-9 on an uncertainty of 1.55e-8', () => {
  const { sigmaAknVolkov, provedNegativeControl } = computeBridgeMetrics('B1');
  assert.equal(sigmaAknVolkov, 0.439);
  assert.ok(!provedNegativeControl.includes('0.44'));
});

test('#lab/ym: SU(3) has its strong-coupling values, and only closures without axioms count as ready', () => {
  const rows = creutzRowsFromManifest(YM, 'su3');
  assert.ok(rows.length > 0);
  for (const { beta, sigmaSc } of rows) assert.ok(Math.abs(sigmaSc + Math.log(beta / 18)) < 1e-9, `beta ${beta}: ${sigmaSc}`);

  const { ym_area_law_cic0: area, ym_gribov_copy_cic0: gribov } = YM.closures;
  const ready = (closures) => summarizeYmManifest({ closures }).cic0Ready;
  assert.equal(ready({ ym_area_law_cic0: area, ym_gribov_copy_cic0: gribov }), 2);
  assert.equal(ready({ ym_area_law_cic0: area }), 1);
  assert.equal(ready({ ym_area_law_cic0: area, ym_gribov_copy_cic0: { ...gribov, zero_axioms: false } }), 1);
  assert.equal(ready({ ym_area_law_cic0: { ...area, zero_axioms: null } }), null);
});

test('a Lean name gets the tooltip of a tagged theorem only if it can be that theorem', () => {
  const tag = { id: 'PP-0107', decl: 'PhysProof.BoseFockSpace.ccr', module: 'PhysProof.Physics.QFT.FreeField.FockSpace' };
  const proof = { key: 'square', decl: 'PhysProof.Square.disproved', module: 'PhysProof.Targets.Square' };
  const catalog = {
    tagByDecl: new Map([tag.id, tag.decl, 'ccr'].map((name) => [name, tag])),
    proofByDecl: new Map([proof.key, proof.decl, 'disproved'].map((name) => [name, proof])),
  };
  const title = (name, mod) => formatLeanHoverTip(name, catalog, mod)?.title;
  for (const name of [tag.id, tag.decl, 'ccr', 'BoseFockSpace.ccr', 'FockSpace.ccr', `${tag.module}.ccr`, `${tag.module}.Inner.ccr`]) {
    assert.equal(title(name), tag.decl, name);
  }
  assert.equal(title('ccr', tag.module), tag.decl);
  assert.equal(title(tag.id, 'PhysProof.Other'), tag.decl);
  assert.equal(title('ccr', 'PhysProof.HarmonicOscillator'), undefined);
  assert.equal(title('HarmonicOscillator.ccr'), undefined);
  assert.equal(title(`${proof.module}.disproved`), proof.decl);
  assert.equal(title('PhysProof.Circle.disproved'), undefined);
});

test('the panels in Chrome', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const oneClosure = { ...YM, closures: { ym_area_law_cic0: { ...YM.closures.ym_area_law_cic0, zero_axioms: false } } };
  const { srv, port } = await startStaticServer({ '/lab-ym.json': oneClosure, '?log=live': null });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const open = async (hash) => {
    const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/${hash}`);
    t.after(() => cdp.close());
    // Runs the body with `until`, which gives the first true value of a function, or null after 20 seconds.
    const run = (body) => cdp.evalJs(`(async () => {
      const until = async (ready) => { for (let i = 0; i < 400; i++) { const got = ready(); if (got) return got; await new Promise((r) => setTimeout(r, 50)); } return null; };
      ${body}
    })()`);
    return { ...cdp, run };
  };

  await t.test('a bridge slider can be dragged and moved with the keys', async () => {
    const { send, run } = await open('#lab/bridges');
    const box = await run(`
      (await until(() => document.getElementById('lv2-bridge-btn-b2'))).click();
      window.slider = await until(() => document.querySelector('.lv2-ctrl-row input'));
      slider.scrollIntoView({ block: 'center' });
      const { x, y, width, height } = slider.getBoundingClientRect();
      return { x, y: y + height / 2, width };`);
    const read = () => run(`
      const kv = [...document.querySelectorAll('#lv2-panel-bridges .lv2-kv-v')].map((el) => el.textContent);
      return { value: Number(slider.value), here: slider.isConnected, focused: document.activeElement === slider, label: slider.parentElement.textContent, sigma: kv[0], stages: document.querySelectorAll('.lv2-bridge-stage').length, charts: document.querySelectorAll('#lv2-panel-bridges .lv2-svg-box').length, order: [...slider.closest('.lv2-bridge-stage').children].map((el) => el.className.split(' ')[0]) };`);
    const before = await read();
    const at = (share) => ({ x: box.x + box.width * share, y: box.y, button: 'left', buttons: 1, clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at(0.3) });
    for (const share of [0.4, 0.5, 0.6, 0.7]) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at(share) });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at(0.7) });
    const dragged = await read();
    assert.ok(Math.abs(dragged.value - (876 + 6 * 0.7)) < 0.3, `the drag ended at ${dragged.value}`);
    assert.ok(dragged.here && dragged.label.includes(`${dragged.value.toFixed(2)} s`), dragged.label);
    assert.notEqual(dragged.sigma, before.sigma);
    for (let i = 0; i < 3; i++) {
      for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 });
    }
    const pressed = await read();
    assert.ok(Math.abs(pressed.value - dragged.value - 0.15) < 1e-6, `three keys: from ${dragged.value} to ${pressed.value}`);
    assert.ok(pressed.focused);
    assert.deepEqual([pressed.stages, pressed.charts, pressed.order], [2, 1, before.order]);
  });

  await t.test('the list of raw checks has one row, so its filters are off', async () => {
    const { run } = await open('#lab/omnibus');
    const states = await run(`
      const chip = (name) => [...document.querySelectorAll('#lv2-panel-omnibus .lv2-chip-btn')].find((b) => b.textContent.startsWith(name));
      const off = () => [...document.querySelectorAll('#lv2-panel-omnibus .lv2-search, #lv2-panel-omnibus .lv2-select')].map((el) => el.disabled);
      await until(() => chip('RAW E4'));
      const out = [off()];
      chip('RAW E4').click();
      out.push(off());
      chip('PREDICTIONS').click();
      out.push(off());
      return out;`);
    assert.deepEqual(states, [Array(6).fill(false), Array(6).fill(true), Array(6).fill(false)]);
  });

  await t.test('#lab/ym names the formula of the group and what the closures say', async () => {
    const { run } = await open('#lab/ym');
    const { text, su3 } = await run(`
      const panel = await until(() => document.querySelector('.ym-cert-card') && document.querySelector('.lab-ym-panel'));
      const text = panel.textContent;
      [...panel.querySelectorAll('.ym-chip')].find((b) => b.textContent.startsWith('SU(3)')).click();
      return { text, su3: panel.querySelector('section').textContent };`);
    assert.match(text, /0 CIC_0 CERTS READY/);
    assert.match(text, /decls · uses axioms/);
    assert.match(text, /−log\(β\/4\), strong coupling[^]*−log\(β\/4\)/);
    assert.match(su3, /−log\(β\/18\), strong coupling[^]*−log\(β\/18\)/);
    assert.ok(su3.includes('2.8904'));
  });

  await t.test('#lab/zeta: the identity filter changes nothing, the reference card is green, and an unreachable log says so', async () => {
    const { run } = await open('#lab/zeta');
    const seen = await run(`
      const panel = await until(() => document.querySelector('.zt-atlas-foot') && document.querySelector('.lab-zeta-panel'));
      const theta = document.getElementById('zt-slocc-theta');
      theta.value = '0.64';
      theta.dispatchEvent(new Event('input'));
      [...panel.querySelectorAll('button')].find((b) => b.textContent.includes('(IDENTITY)')).click();
      const live = await until(() => /offline/i.test(panel.querySelector('.zt-live-list').textContent) && panel.querySelector('.zt-live-strip').textContent);
      return { verdict: panel.querySelector('.zt-verdict-banner').textContent, pill: [...panel.querySelectorAll('.zt-row')].find((r) => r.textContent.includes('Hodge Positivity')).querySelector('.zt-atlas-foot .zt-pill').className, live };`);
    const [, after, start] = seen.verdict.match(/S_vN = ([\d.]+) bits \(init ([\d.]+)b\)/) ?? [];
    assert.ok(after && after === start, seen.verdict);
    assert.match(seen.pill, /zt-st-proved/);
    assert.ok(seen.live && !seen.live.includes('MATCHING EVENTS'), seen.live);
  });
});
