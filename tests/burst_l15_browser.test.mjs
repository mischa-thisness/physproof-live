// The neural gate, the simulator, the OS page and the scrollbars in Chrome, with real input and with files missing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const empirical = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, '../public/data/splitk-empirical.json'), 'utf8'));

test('neural gate, simulator, OS attacks and scrollbars in Chrome', { skip: findChromeBinary() ? false : 'No local Chromium/Chrome binary available' }, async (t) => {
  const partial = structuredClone(empirical);
  delete partial.runs[0].duffing_width8_mlp.bf16;
  delete partial.runs[0].batch_gemm_invariance;
  delete partial.runs[0].boundary_64lane_probe;
  const live = { '/kernel.wasm': null, '/splitk-empirical.json': partial };
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(findChromeBinary());
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/robots.txt`);
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 900, deviceScaleFactor: 1, mobile: false });
  const until = async (expression, what) => {
    for (let i = 0; i < 100; i++) {
      if (await cdp.evalJs(`Boolean(${expression})`)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.fail(`never came: ${what}: ${await cdp.evalJs('document.body.innerText.slice(0, 1500)')}`);
  };
  const click = (label) => cdp.evalJs(`[...document.querySelectorAll('button')].find((b) => b.textContent.includes(${JSON.stringify(label)})).click()`);
  const mouse = (type, x, y, buttons = 0) =>
    cdp.send('Input.dispatchMouseEvent', { type, x, y, buttons, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });

  await t.test('neural gate', async () => {
    await cdp.evalJs(`(async () => {
      document.body.innerHTML = '<div id="host"></div>';
      const wasm = await WebAssembly.instantiate(await (await fetch('/stage0_lrat.wasm')).arrayBuffer(), {});
      const { mountNeuralGateWorkbench } = await import('/neural_gate_ui.js');
      window.gate = mountNeuralGateWorkbench(document.getElementById('host'), { getLratWasm: () => wasm.instance.exports, getMetalStatus: () => null });
    })()`);
    await until(`document.querySelector('.ng-emp-table')`, 'the table of measurements');

    const rows = await cdp.evalJs(`[...document.querySelectorAll('.ng-emp-table tbody tr')].map((r) => [...r.cells].map((c) => c.textContent + '|' + c.className))`);
    assert.match(rows[0][1], /^256 ULP \(84\/256\)\|ng-emp-cell-drift$/);
    for (const i of [2, 3, 4, 5]) assert.equal(rows[0][i].split('|')[1], '', `cell ${i} is neither good nor bad: ${rows[0][i]}`);
    assert.equal(rows[0][2], 'NOT MEASURED|');
    assert.equal(rows[1][5], '0 ULP · 0 BATCH|ng-emp-cell-ok');

    // Drag the slider from its first to its last step.
    await cdp.evalJs(`document.querySelector('.ng-slider').scrollIntoView({ block: 'center' })`);
    const box = await cdp.evalJs(`(() => { const r = document.querySelector('.ng-slider').getBoundingClientRect(); return { left: r.left, right: r.right, y: (r.top + r.bottom) / 2 }; })()`);
    const seen = [];
    await mouse('mouseMoved', box.left + 8, box.y);
    await mouse('mousePressed', box.left + 8, box.y, 1);
    for (let i = 0; i <= 10; i++) {
      await mouse('mouseMoved', box.left + 8 + ((box.right - box.left - 16) * i) / 10, box.y, 1);
      seen.push(await cdp.evalJs(`document.querySelector('.ng-slider-row').textContent`));
    }
    await mouse('mouseReleased', box.right - 8, box.y);
    assert.ok(new Set(seen).size >= 3, `the drag goes on after its first step: ${[...new Set(seen)]}`);
    assert.equal(await cdp.evalJs(`document.querySelectorAll('.ng-card').length + '/' + document.querySelectorAll('.ng-slider').length`), '1/1');

    // Text being typed stays when the page draws itself anew.
    await click('JSON WIRE GATE');
    await cdp.evalJs(`(() => { const box = document.querySelector('.ng-tamper-input'); box.focus(); box.select(); })()`);
    await cdp.send('Input.insertText', { text: '{"half":' });
    await cdp.evalJs('gate.refresh()');
    await cdp.send('Input.insertText', { text: '1}' });
    assert.equal(await cdp.evalJs(`document.querySelector('.ng-tamper-input').value`), '{"half":1}');

    // The kernel cannot be loaded, so it has judged nothing.
    await click('NDJSON KERNEL GATE');
    await click('AUDIT LIVE IN kernel.wasm');
    await until(`document.body.innerText.includes('KERNEL GATE: ')`, 'the kernel result');
    const text = await cdp.evalJs('document.body.innerText');
    assert.match(text, /KERNEL GATE: NOT CHECKED/);
    assert.doesNotMatch(text, /REJECTED \(proves_target|Worker elapsed.*proves_target/);

    delete live['/kernel.wasm'];
    await click('AUDIT LIVE IN kernel.wasm');
    await until(`document.body.innerText.includes('KERNEL GATE: REJECTED')`, 'the verdict of the kernel');
    await cdp.evalJs('gate.destroy()');
  });

  await t.test('simulator without its checker', async () => {
    live['/stage0_lrat.wasm'] = null;
    await cdp.evalJs(`(async () => {
      document.body.innerHTML = '<div id="host"></div>';
      const { mountPhase2DisturbanceSim } = await import('/phase2_sim.js');
      window.sim = mountPhase2DisturbanceSim(document.getElementById('host'));
    })()`);
    await until(`document.querySelector('canvas')`, 'the simulator');
    await click('ROGUE NEURAL POLICY');
    await until(`!document.body.innerText.includes('k=0 ')`, 'the first step');
    assert.match(await cdp.evalJs(`document.querySelector('.eng-card-hdr .pill').textContent`), /^NOT CHECKED/);

    const energy = `[...document.querySelectorAll('.eng-kv-cell')].find((c) => c.textContent.startsWith('LYAPUNOV')).querySelector('.eng-kv-v').textContent`;
    await click('PAUSE');
    await click('RESET STATE');
    const normal = await cdp.evalJs(energy);
    await click('1-LSB BINARY ATTACK');
    const tightest = await cdp.evalJs(energy);
    assert.notEqual(tightest, normal);
    await click('RESET STATE');
    assert.equal(await cdp.evalJs(energy), tightest, 'RESET goes back to the tightest leaf in this mode');
    await cdp.evalJs('sim.destroy()');
    delete live['/stage0_lrat.wasm'];
  });

  await t.test('scrollbars wake at both edges', async () => {
    await cdp.evalJs(`(async () => {
      document.body.innerHTML = '<div id="pane" style="position:fixed;left:50px;top:50px;width:400px;height:300px;overflow:auto"><div style="width:2000px;height:2000px"></div></div>';
      (await import('/scrollbar.js')).initScrollbars();
    })()`);
    await until(`document.querySelector('#pp-sb-x') && !document.querySelector('#pp-sb-x').hidden`, 'the scrollbar styles');
    const shown = (id) => `document.getElementById('${id}').classList.contains('is-vis')`;
    await mouse('mouseMoved', 200, 200);
    assert.equal(await cdp.evalJs(`${shown('pp-sb-x')} || ${shown('pp-sb')}`), false);
    await mouse('mouseMoved', 200, 345);
    await until(shown('pp-sb-x'), 'the horizontal bar');
    assert.equal(await cdp.evalJs(shown('pp-sb')), false);
    await mouse('mouseMoved', 200, 200);
    await until(`!${shown('pp-sb-x')}`, 'the horizontal bar goes away');
    await mouse('mouseMoved', 445, 200);
    await until(shown('pp-sb'), 'the vertical bar');
  });

  await t.test('OS page: every attack is still reported as blocked', async () => {
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#riscv` });
    await until(`document.querySelectorAll('#riscv-view [data-attack]').length && !document.getElementById('rv-status').textContent.includes('LOADING')`, 'the emulator');
    const attacks = await cdp.evalJs(`[...document.querySelectorAll('#riscv-view [data-attack]')].map((b) => b.dataset.attack)`);
    assert.equal(attacks.length, 5, attacks.join());
    for (const id of attacks) {
      await cdp.evalJs(`document.querySelector('#riscv-view [data-attack="${id}"]').click()`);
      const pill = await cdp.evalJs(`document.querySelector('.rv-attack-out-main .badge').textContent + '|' + document.querySelector('.rv-attack-out-main .badge').className`);
      assert.match(pill, /\|badge badge-lock$/, `${id}: ${pill}`);
    }
  });
});
