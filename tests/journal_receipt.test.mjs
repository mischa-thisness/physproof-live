import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const { milestones } = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'chronicle.json'), 'utf8'));
const CSP = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8').match(/"(default-src 'self'[^"]+)"/)[1];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Keeps what the page writes on the newest receipt, where it stands and how wide it is, and lets a test replace the clipboard. */
const WATCH = `
  window.drawn = [];
  const fillText = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (text, x, y) {
    if (this.canvas.closest('.j-receipt')) {
      if (window.newest !== this.canvas) window.drawn = [];
      window.newest = this.canvas;
      const w = this.measureText(text).width;
      const left = { left: x, center: x - w / 2, right: x - w }[this.textAlign];
      window.drawn.push({ text, y, left, right: left + w });
    }
    return fillText.call(this, text, x, y);
  };
  window.clip = [];
  navigator.clipboard.write = async ([item]) => {
    if (window.noClipboard) throw new DOMException('not allowed', 'NotAllowedError');
    window.clip.push([item.types, [...new Uint8Array(await (await item.getType('image/png')).arrayBuffer())]]);
  };`;

async function open(t, address, width) {
  const chromeBin = findChromeBinary();
  assert.ok(chromeBin, 'Chrome is needed');
  const html = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8').replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${CSP.replace(/ frame-ancestors [^;]+;/, '')}">`);
  const { srv, port } = await startStaticServer({ '/index.html': Buffer.from(html) });
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const page = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => page.close());
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: WATCH });
  await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
  await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
  const until = async (what, expression) => {
    const deadline = Date.now() + 30000;
    while (!(await page.evalJs(expression).catch(() => false))) {
      assert.ok(Date.now() < deadline, `never true: ${what}`);
      await new Promise((r) => setTimeout(r, 30));
    }
  };
  return { page, until, js: (expression) => page.evalJs(expression) };
}

const detail = (id) => `document.getElementById(${JSON.stringify(`j-ms-${id}`)})?.nextElementSibling?.querySelector('.j-x')`;
const press = (id, tip) => `${detail(id)}.querySelector('[data-tip-key="${tip}"]').click()`;

test('an entry shows its receipt, and the two buttons copy and save exactly this picture', async (t) => {
  const { id } = milestones[0];
  const { page, until, js } = await open(t, `#journal/${id}`, 1440);
  const toggle = `${detail(id)}.querySelector('[data-tip-key="journal.receipt"]')`;
  const state = () => js(`[${toggle}.textContent, ${toggle}.getAttribute('aria-expanded'), ${detail(id)}.querySelector('.j-receipt').checkVisibility()]`);
  const note = () => js(`${detail(id)}.querySelector('.j-receipt [role="status"]').textContent`);
  await until('the entry is open', `Boolean(${detail(id)})`);
  assert.deepEqual(await state(), ['SHOW RECEIPT', 'false', false]);

  await js(press(id, 'journal.receipt'));
  await until('the picture is drawn', 'window.drawn.length > 0');
  assert.deepEqual(await state(), ['HIDE RECEIPT', 'true', true]);
  const shown = await js(`(async () => {
    const canvas = ${detail(id)}.querySelector('canvas');
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    return [...new Uint8Array(await blob.arrayBuffer())];
  })()`);
  assert.deepEqual(shown.slice(0, 8), PNG);

  await js(press(id, 'journal.receipt_copy'));
  await until('the picture is copied', 'window.clip.length === 1');
  assert.deepEqual(await js('window.clip[0]'), [['image/png'], shown]);
  assert.equal(await note(), '');

  // Without a clipboard for pictures the page says so, and saving works.
  await js('window.noClipboard = true');
  await js(press(id, 'journal.receipt_copy'));
  await until('the page says that nothing was copied', `${detail(id)}.querySelector('.j-receipt [role="status"]').textContent.startsWith('NOT COPIED')`);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-receipt-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  await page.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: folder });
  await js(press(id, 'journal.receipt_save'));
  const file = path.join(folder, `physproof-milestone-${id}.png`);
  for (const end = Date.now() + 10000; !fs.existsSync(file); await new Promise((r) => setTimeout(r, 30))) assert.ok(Date.now() < end, 'no file was saved');
  assert.deepEqual([...fs.readFileSync(file)], shown);
  assert.equal(await note(), '');

  // The receipt stays when the log is drawn again, and the button hides it.
  await js(`[...document.querySelectorAll('#journal-dispatches .btn')].find((b) => b.textContent.startsWith('ALL')).click()`);
  await until('the receipt is there again', `Boolean(${detail(id)}?.querySelector('.j-receipt canvas')?.checkVisibility())`);
  await js(press(id, 'journal.receipt'));
  assert.deepEqual(await state(), ['SHOW RECEIPT', 'false', false]);
});

test('on a phone the receipt fits, and no receipt cuts its title, its link or any other text', async (t) => {
  const { until, js } = await open(t, `#journal/${milestones[0].id}`, 390);
  await until('the entry is open', `Boolean(${detail(milestones[0].id)})`);
  for (const m of milestones) {
    await js(`window.drawn = []; ${detail(m.id)} || document.querySelector('#j-ms-${m.id} .j-open').click(); ${press(m.id, 'journal.receipt')}`);
    await until(`the receipt of ${m.id} is drawn`, `window.drawn.length >= 18`);
    const drawn = await js('window.drawn');
    const texts = drawn.map((d) => d.text);
    assert.ok(texts.join(' ').includes(m.title.replace(/\s+/g, ' ').trim()), `${m.id}: the whole title`);
    assert.ok(texts.includes(`https://physproof.thisness.us/#journal/${m.id}`), `${m.id}: the whole link`);
    assert.ok(texts.includes(`${m.short_label} · ${m.audit_verdict.status}`), `${m.id}: the whole label`);
    assert.deepEqual(texts.filter((s) => s.endsWith('…') && !m.title.includes('…')), [], m.id);
    for (const d of drawn) {
      assert.ok(d.left >= 27 && d.right <= 733, `${m.id}: “${d.text}” leaves the card`);
      for (const e of drawn) assert.ok(d === e || Math.abs(d.y - e.y) > 8 || d.right < e.left || e.right < d.left, `${m.id}: “${d.text}” runs into “${e.text}”`);
    }
    const [left, right, ratio, own] = await js(`(() => {
      const c = ${detail(m.id)}.querySelector('canvas'), b = c.getBoundingClientRect();
      return [b.left, b.right, b.width / b.height, c.width / c.height];
    })()`);
    assert.ok(left >= 0 && right <= 390 && Math.abs(ratio - own) < 0.02, `${m.id}: ${left} to ${right}`);
    await js(`document.querySelector('#j-ms-${m.id} .j-open').click()`);
  }
});
