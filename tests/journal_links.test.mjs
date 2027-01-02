import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { serveSite } from './helpers/worker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const chronicle = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'chronicle.json'), 'utf8'));
const ids = chronicle.milestones.map((m) => m.id);
const before = { ...chronicle, milestones: chronicle.milestones.slice(3) };

/** Is the entry unfolded, and does it start on the screen? */
const isOpen = (id) => `(() => {
  const row = document.getElementById(${JSON.stringify(`j-ms-${id}`)});
  const top = row?.getBoundingClientRect().top ?? -1;
  return Boolean(row?.nextElementSibling?.querySelector('.j-x')?.getBoundingClientRect().height > 60 && top > -5 && top < innerHeight - 40);
})()`;

async function open(t, live = {}) {
  const chromeBin = findChromeBinary();
  assert.ok(chromeBin, 'Chrome is needed');
  const { srv, port } = await startStaticServer(live);
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  return async (address, width = 1440) => {
    const page = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => page.close());
    await page.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 700 });
    await page.send('Page.navigate', { url: `http://127.0.0.1:${port}/${address}` });
    const until = async (what, expression) => {
      const deadline = Date.now() + 30000;
      // While a page loads again there is nothing to ask.
      while (!(await page.evalJs(expression).catch(() => false))) {
        assert.ok(Date.now() < deadline, `never true: ${what}`);
        await new Promise((r) => setTimeout(r, 40));
      }
    };
    return { page, until, js: (expression) => page.evalJs(expression), hash: () => page.evalJs('location.hash') };
  };
}

test('a link to a new entry opens it on the first click, also in a browser that was here before the release', async (t) => {
  const live = { '/chronicle.json': before };
  const visit = await open(t, live);
  const old = await visit('#journal');
  await old.until('the journal of the last visit', `document.querySelectorAll('.j-log .j-row').length === ${before.milestones.length}`);

  live['/chronicle.json'] = chronicle;
  const fresh = await visit(`#journal/${ids[1]}`);
  await fresh.until('the new entry is open', isOpen(ids[1]));
  assert.equal(await fresh.hash(), `#journal/${ids[1]}`);

  // The tab from before the release has the old journal. A new link in it starts the page again with the new data.
  await old.js(`location.hash = '#journal/${ids[2]}'`);
  await old.until('the new entry is open in the old tab', isOpen(ids[2]));
});

test('every entry has a link that opens it, and the address keeps its name until the journal is left', async (t) => {
  const { page, until, js, hash } = await (await open(t))(`#journal/${ids.at(-1)}`);
  await until('the oldest entry is open', isOpen(ids.at(-1)));
  for (const id of ids) {
    await js(`location.hash = ${JSON.stringify(`#journal/${id}`)}`);
    await until(`${id} is open`, isOpen(id));
    assert.equal(await hash(), `#journal/${id}`);
  }
  await page.send('Page.reload');
  await until('the page starts again', `document.readyState === 'complete' && !document.getElementById('j-ms-${ids[0]}')?.nextElementSibling?.querySelector('.j-x') || ${isOpen(ids.at(-1))}`);
  await until('the same entry is open after a reload', isOpen(ids.at(-1)));

  // The same link once more, after scrolling away.
  await js(`(() => { const a = document.createElement('a'); a.id = 'again'; a.href = '#journal/${ids.at(-1)}'; document.body.append(a); document.getElementById('j-ms-${ids[0]}').scrollIntoView(); })()`);
  assert.equal(await js(isOpen(ids.at(-1))), false);
  await js(`document.getElementById('again').click()`);
  await until('the entry is back on the screen', isOpen(ids.at(-1)));

  await js(`document.getElementById('tab-index').click()`);
  assert.equal(await js('location.pathname + location.hash'), '/');
});

test('a link to an entry that does not exist says so, and the page does not load again and again', async (t) => {
  const { until, js, hash } = await (await open(t))('#journal/no-such-entry');
  const note = `document.getElementById('journal-missing')`;
  await until('the journal says that the entry is missing', `${note}?.textContent.includes('no-such-entry') && ${note}.checkVisibility()`);
  await js(`window.still = true`);
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(await js('window.still'), true);
  await js(`location.hash = '#journal/${ids[0]}'`);
  await until('the next link opens its entry', isOpen(ids[0]));
  assert.equal(await js(`${note} === null`), true);
  assert.equal(await hash(), `#journal/${ids[0]}`);
});

test('no button of an entry is cut off on a phone', async (t) => {
  const long = chronicle.milestones.filter((m) => (m.links || []).some((l) => String(l.label || '').length > 30)).slice(0, 12);
  assert.ok(long.length > 0);
  const { until, js } = await (await open(t))(`#journal/${long[0].id}`, 390);
  for (const { id } of long) {
    await js(`location.hash = '#journal/${id}'`);
    await until(`${id} is open`, isOpen(id));
    assert.deepEqual(JSON.parse(await js(`JSON.stringify([...document.getElementById('j-ms-${id}').nextElementSibling.querySelectorAll('.j-acts > .btn')]
      .filter((b) => b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1).map((b) => b.textContent))`)), [], id);
  }
});

test('the server: library data are asked for again after a minute, and a # written as %23 leads to the same page', async (t) => {
  const storage = new Map(['chronicle.json', 'history.json', 'tags.json', 'env-manifest.json', 'graph.bin', 'vendor.bin', 'physproof.bin', 'dossiers/physics.json'].map((name) => [`head/${name}`, '{}']));
  const site = await serveSite(t, storage);
  for (const name of ['chronicle.json', 'history.json', 'tags.json', 'env-manifest.json', 'graph.bin', 'vendor.bin', 'physproof.bin']) {
    const res = await fetch(`${site}/${name}`);
    assert.equal(res.headers.get('cache-control'), 'public, max-age=60, s-maxage=300', name);
    assert.ok(res.headers.get('etag'), name);
  }
  assert.ok(fs.readFileSync(path.join(ROOT, 'public', '_headers'), 'utf8').includes('/physproof.bin\n  Content-Type: application/x-protobuf\n  Cache-Control: public, max-age=60, s-maxage=300\n'));

  const leads = async (address) => {
    const res = await fetch(site + address, { redirect: 'manual' });
    return [res.status, res.headers.get('location')?.replace(site, '')];
  };
  assert.deepEqual(await leads(`/%23journal/${ids[0]}`), [302, `/#journal/${ids[0]}`]);
  assert.deepEqual(await leads('/%23journal%2Fabc'), [302, '/#journal/abc']);
  assert.deepEqual(await leads('/%23//example.org/'), [302, '/#//example.org/']);
  assert.equal((await leads('/journal/abc'))[0], 404);
});
