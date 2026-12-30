import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const DATA = path.resolve(import.meta.dirname, '..', 'public', 'data');
const json = (name) => JSON.parse(fs.readFileSync(path.join(DATA, `${name}.json`), 'utf8'));
const { milestones, open_expeditions: expeditions, vertical_threads: threads, pp_scope: scope } = json('chronicle');
const catches = milestones.flatMap((m) => m.adversarial_audit_catches);
const onMain = (c) => c.caught_before_merge === false;

test('every entry names its class, and every numbered theorem of an entry has its scope', () => {
  assert.deepEqual(milestones.filter((m) => !['PROOF', 'RTL', 'FIX', 'TOOL'].includes(m.class)).map((m) => m.id), []);
  const grades = new Map(json('tags').tags.map((t) => [t.id, t.scope?.grade]));
  for (const tag of milestones.flatMap((m) => m.pp_tags)) assert.equal(scope[tag], grades.get(tag), tag);
});

test('the log: the timeline rewinds the header and filters the entries, and every part shows all of its data at every width', async () => {
  const chromeBin = findChromeBinary();
  assert.ok(chromeBin, 'Chrome is needed');
  const { srv, port } = await startStaticServer();
  const chrome = await launchChrome(chromeBin);
  const page = await openCdpPage(chrome.cdpPort, `http://127.0.0.1:${port}/#journal`);
  try {
    const js = (expression) => page.evalJs(expression);
    const until = async (expression) => {
      const deadline = Date.now() + 30000;
      while (!(await js(expression))) {
        assert.ok(Date.now() < deadline, `never true: ${expression}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    };
    const count = (selector) => js(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1580, height: 900, deviceScaleFactor: 1, mobile: false });
    await until(`document.querySelectorAll('.j-tl-bar').length === ${milestones.length} && document.querySelector('.j-cell .j-kpi-row')?.textContent !== '—'`);

    // One column for each entry, one row for each entry, one line of sums for each day.
    assert.equal(await count('.j-log .j-row'), milestones.length);
    assert.equal(await count('.j-log .j-day'), new Set(milestones.map((m) => m.date_utc.slice(0, 10))).size);

    // Pointing at a column shows the figures of that entry in the header, leaving brings back today's.
    const mouse = async (type, i, buttons = 0) => {
      const at = JSON.parse(await js(`(() => {
        document.querySelector('.j-tl').scrollIntoView({ block: 'center' });
        const b = document.querySelectorAll('.j-tl-bar')[${i}].getBoundingClientRect();
        const s = document.querySelector('.j-tl').getBoundingClientRect();
        return JSON.stringify({ x: b.x + b.width / 2, y: s.y + s.height / 2 });
      })()`));
      await page.send('Input.dispatchMouseEvent', { type, x: at.x, y: at.y, button: buttons || type !== 'mouseMoved' ? 'left' : 'none', buttons, clickCount: 1 });
    };
    const axioms = () => js(`document.querySelector('[data-tip-key="journal.m.live_axioms"] ~ .j-cell-main .j-cell-v').firstChild.textContent`);
    const today = await axioms();
    const oldest = milestones.at(-1);
    await mouse('mouseMoved', 0);
    assert.equal(await axioms(), String(oldest.metrics.live_axioms));
    assert.ok((await js(`document.querySelector('.j-tl-title').textContent`)).includes(oldest.title));
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    assert.equal(await axioms(), today);

    // Dragging over ten columns leaves ten entries, and the button brings the others back.
    await mouse('mouseMoved', 20);
    await mouse('mousePressed', 20, 1);
    await mouse('mouseMoved', 29, 1);
    await mouse('mouseReleased', 29);
    assert.equal(await count('.j-log .j-row'), 10);
    await js(`document.querySelector('.j-tl-line .btn').click()`);
    assert.equal(await count('.j-log .j-row'), milestones.length);

    // The filter by lab, with the road from information to gravity for the lab that shows it.
    const toChain = milestones.filter((m) => m.links?.some((lk) => lk.kind === 'lab' && lk.target === 'chain')).length;
    const chain = `[...document.querySelectorAll('#journal-dispatches .btn')].find((b) => b.textContent.startsWith('#lab/chain'))`;
    assert.equal(await js(`document.querySelector('#journal-road').hidden`), true);
    await js(`${chain}.click()`);
    assert.equal(await count('.j-log .j-row'), toChain);
    await until(`document.querySelectorAll('#journal-road .j-road').length === ${json('lab-chain').road.main.length}`);
    await js(`${chain}.click()`);
    assert.equal(await js(`document.querySelector('#journal-road').hidden`), true);

    // An entry opens in place and stays open.
    await js(`document.querySelector('.j-log .j-open').click()`);
    assert.equal(await count('.j-log .j-row-x'), 1);

    // The table of the audit is its filter: each cell holds the number of rows that it shows.
    const cells = await count('.j-sev .btn');
    assert.equal(cells, 15);
    const wrong = await js(`[...document.querySelectorAll('.j-sev .btn')].map((_, i) => {
      const b = document.querySelectorAll('.j-sev .btn')[i];
      b.click();
      return [b.getAttribute('aria-label'), Number(b.textContent), document.querySelectorAll('#journal-catches-host .j-aud tbody tr').length];
    }).filter(([, n, rows]) => n !== rows)`);
    assert.deepEqual(wrong, []);
    assert.equal(await js(`document.querySelector('.j-sev .btn[aria-label^="Σ, all"]').textContent`), String(catches.length));
    assert.equal(await js(`document.querySelector('.j-sev .btn[aria-label^="reached main, all"]').textContent`), String(catches.filter(onMain).length));

    // The grouped regradings of each entry add up to the modules that it moved.
    for (const m of milestones.filter((x) => x.eb_migrations.length)) {
      const sum = await js(`(() => {
        const select = document.querySelector('#journal-eb-milestones select');
        select.value = ${JSON.stringify(m.id)};
        select.dispatchEvent(new Event('change'));
        return [...document.querySelectorAll('.j-migs .j-mig .j-mig-n')].reduce((n, td) => n + Number(td.textContent), 0);
      })()`);
      assert.equal(sum, m.eb_migrations.length, m.id);
    }

    // One column for each thread, one row for each layer, and a gap where a thread records nothing.
    assert.equal(await count('.j-mx-c'), 7 * threads.length);
    assert.equal(await count('.j-mx-gap'), 7 * threads.length - threads.reduce((n, t) => n + t.layers.length, 0));
    assert.equal(await count('.j-exp tbody tr'), expeditions.length);

    // An entry named under a chart records exactly the step that it stands beside.
    await js(`document.querySelector('[data-j-jump="journal-history"]').click()`);
    await until(`document.querySelectorAll('.jh-cause').length > 0`);
    const causes = await js(`[...document.querySelectorAll('.jh-cause')].filter((row) => row.querySelector('button')).map((row) =>
      [row.closest('.jh-fig').id.slice(3), Number(row.firstChild.textContent.replace('−', '-').replaceAll(',', '')), row.querySelector('button').textContent])`);
    assert.ok(causes.length >= 15, `${causes.length} entries named`);
    for (const [key, step, title] of causes) assert.equal(milestones.find((m) => m.title === title).deltas[key], step, `${title}: ${key}`);

    // Nothing sticks out of any part at any width, except in a strip that a finger can move sideways.
    const parts = await count('#journal-anchors button');
    assert.ok(parts >= 7, `${parts} parts`);
    for (const width of [320, 390, 760, 1000, 1580, 2560]) {
      await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
      for (let part = 0; part < parts; part++) {
        const wide = await js(`new Promise((r) => {
          document.querySelectorAll('#journal-anchors button')[${part}].click();
          requestAnimationFrame(() => requestAnimationFrame(() => {
            const view = document.querySelector('#journal-view');
            const right = view.getBoundingClientRect().right;
            const strips = new Set([...view.querySelectorAll('*')].filter((el) => el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)));
            const inStrip = (el) => { for (let p = el; p && p !== view; p = p.parentElement) if (strips.has(p)) return true; return false; };
            const out = [...view.querySelectorAll('.j-sec *')].filter((el) => el.getClientRects().length && el.getBoundingClientRect().right > right + 1 && !inStrip(el));
            r([...(view.scrollWidth > view.clientWidth + 1 ? ['the page scrolls sideways'] : []), ...out.slice(0, 5).map((el) => (el.className.baseVal ?? el.className) + ': ' + el.textContent.slice(0, 60) + ' +' + Math.round(el.getBoundingClientRect().right - right)),
              ...[...strips].filter((el) => el.matches('table') || el.querySelector('table')).map((el) => 'a table in ' + el.className)]);
          }));
        })`);
        assert.deepEqual(wide, [], `part ${part + 1} at ${width} px`);
      }
    }
  } finally {
    await page.close();
    await chrome.shutdown();
    await closeServer(srv);
  }
});
