// PhysProof Live — Plain explanations of the modules (/data/plain-<area>.json, written by scripts/build_plain.py).
// Loaded by tooltips.js and dossier_ui.js. An area is fetched the first time one of its texts is asked for.

const V = new URL(import.meta.url).search;
const areas = new Map(); // slug -> Promise while it loads, then { path: [plain, goal] }

// The same names as in metadata_v2.py and dossier_ui.js.
const slugOf = (area) => String(area || 'root').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'root';

/** { plain, goal }, null if the module has no text, undefined if its area isn't loaded. */
export function peekPlain({ path, area }) {
  const texts = areas.get(slugOf(area));
  if (!texts || texts instanceof Promise) return undefined;
  return Object.hasOwn(texts, path) ? { plain: texts[path][0], goal: texts[path][1] } : null;
}

/** Like peekPlain, but loads the area first. Undefined if that fails; the next call tries again. */
export async function loadPlain(row) {
  const slug = slugOf(row.area);
  if (!areas.has(slug)) {
    areas.set(slug, fetch(`/data/plain-${slug}.json${V}`)
      .then((r) => (r.ok ? r.json() : r.status === 404 ? { modules: {} } : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((doc) => areas.set(slug, doc.modules))
      .catch(() => areas.delete(slug)));
  }
  await areas.get(slug);
  return peekPlain(row);
}
