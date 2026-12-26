// Collects the everyday picture and the example to try of each reviewed page for the LIVE panel, which shows one of them
// with each large build. Writes public/data/live-pictures.json from dossiers/, or only compares with --check.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const OUT = path.join(ROOT, 'public', 'data', 'live-pictures.json');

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

if (import.meta.filename === process.argv[1]) {
  const text = `{\n${Object.entries(collectPictures()).map(([mod, p]) => `${JSON.stringify(mod)}: ${JSON.stringify(p)}`).join(',\n')}\n}\n`;
  const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (old !== text) {
    if (process.argv.includes('--check')) {
      console.error('public/data/live-pictures.json is out of date: node scripts/build_live_pictures.mjs');
      process.exit(1);
    }
    fs.writeFileSync(OUT, text);
    console.log('wrote public/data/live-pictures.json');
  }
}
