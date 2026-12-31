// Collects two small files for the LIVE panel, or only compares them with --check. public/data/live-pictures.json has the
// everyday picture and the example to try of each reviewed page in dossiers/: the panel shows one of them with a large
// build. public/data/live-journal.json has the plain words of the journal's entries, so that each of them is in the feed.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/** Whole sentences only, and none that names something in the Lean source: here nobody can look that up. */
export function plainSentences(text) {
  return String(text || '').split(/(?<=[.?!])\s+(?=[A-Z0-9“"])/).filter((s) => !s.includes('`')).join(' ').trim();
}

export function collectPictures(dir = path.join(ROOT, 'dossiers')) {
  const out = {};
  for (const file of fs.readdirSync(dir, { recursive: true }).sort()) {
    if (!file.endsWith('.json') || file.startsWith('schema.')) continue;
    const { module, pedagogy } = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (!pedagogy?.try_it) continue; // only reviewed pages have one
    const picture = plainSentences(pedagogy.physical_picture);
    if (picture) out[module] = [picture, plainSentences(pedagogy.try_it)].filter(Boolean);
  }
  return out;
}

/** The plain words that entries of the journal bring with them. The news file, written by hand, has the older ones. */
export function collectJournal(root = ROOT) {
  const read = (...p) => JSON.parse(fs.readFileSync(path.join(root, ...p), 'utf8'));
  const byHand = new Set(read('public', 'data', 'live-stories.json').stories.map((s) => s.entry));
  return read('chronicle', 'milestones.json').milestones.filter((m) => m.feed && !byHand.has(m.id))
    .map((m) => ({ id: m.id, ts: Date.parse(m.date_utc), tag: m.feed.tag, title: m.feed.title, text: m.feed.text }));
}

if (import.meta.filename === process.argv[1]) {
  const lines = (items) => items.join(',\n');
  const files = {
    'live-pictures.json': `{\n${lines(Object.entries(collectPictures()).map(([mod, p]) => `${JSON.stringify(mod)}: ${JSON.stringify(p)}`))}\n}\n`,
    'live-journal.json': `{"entries": [\n${lines(collectJournal().map((e) => JSON.stringify(e)))}\n]}\n`,
  };
  for (const [name, text] of Object.entries(files)) {
    const out = path.join(ROOT, 'public', 'data', name);
    if (fs.existsSync(out) && fs.readFileSync(out, 'utf8') === text) continue;
    if (process.argv.includes('--check')) {
      console.error(`public/data/${name} is out of date: node scripts/build_live_pictures.mjs`);
      process.exitCode = 1;
    } else {
      fs.writeFileSync(out, text);
      console.log(`wrote public/data/${name}`);
    }
  }
}
