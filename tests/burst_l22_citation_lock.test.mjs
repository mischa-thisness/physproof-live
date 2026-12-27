import assert from 'node:assert/strict';
import test from 'node:test';

import { runPy } from './helpers/run_py.mjs';

test('Crossref: a paper retracted by another record is stored as retracted', () => {
  const out = runPy(`
import io, json, verify_dossiers as vd
def ask(**extra):
    msg = {"title": ["On x"], **extra}
    vd.urllib.request.urlopen = lambda req, timeout=0: io.BytesIO(json.dumps({"message": msg}).encode())
    return vd._fetch_crossref_doi("10.1/x")["retracted"]
print(json.dumps({
    "updated_by": ask(**{"updated-by": [{"DOI": "10.1/n", "type": "retraction", "label": "Retraction"}]}),
    "correction": ask(**{"updated-by": [{"DOI": "10.1/n", "type": "correction", "label": "Correction"}]}),
    "article_title": ask(title=["RETRACTED ARTICLE: On x"]),
    "note_title": ask(title=["Retraction Note to: On x"]),
    "math_title": ask(title=["Retraction maps: a survey"]),
    "plain": ask(),
}))
`);
  assert.deepEqual(out, {
    updated_by: true, correction: false, article_title: true, note_title: true, math_title: false, plain: false,
  });
});

const LOCK = `
import contextlib, datetime as dt, io, json, tempfile, verify_dossiers as vd
from pathlib import Path
def item(k):
    return {"kind": "doi", "identifier": k[4:], "stores": ["references.bib"], "bib_keys": [k], "files": [], "source_sha256": "s", "bib_meta": {}}
def entry(k, days):
    at = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)
    return {**{f: v for f, v in item(k).items() if f != "bib_meta"}, "status": "verified", "retracted": False,
            "checked_at_utc": at.strftime("%Y-%m-%dT%H:%M:%SZ"), "resolved": {"title": "old"}, "semantic_match": True, "notes": ""}
def refresh(old, keys, answer, force=False):
    asked = []
    vd.collect_three_citation_stores = lambda p: ({k: item(k) for k in keys}, {}, {})
    vd._fetch_crossref_doi = lambda d: asked.append(d) or answer
    vd.time.sleep = lambda s: None
    with tempfile.TemporaryDirectory() as td, contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
        lock = Path(td) / "lock.json"
        lock.write_text(json.dumps({"entries": old}))
        rc = vd.refresh_citation_lock(Path(td), lock, force=force)
        return {"rc": rc, "asked": asked, "entries": json.loads(lock.read_text())["entries"]}
DOWN = {"ok": False, "status": "network_error", "provider": "crossref", "retracted": False, "notes": "down"}
GONE = {"ok": True, "status": "verified", "provider": "crossref", "retracted": True, "resolved": {"title": "t"}}
`;

test('a refresh without network keeps the good entries and reports failure', () => {
  const out = runPy(`${LOCK}
print(json.dumps(refresh({"doi:10.1/a": entry("doi:10.1/a", 1)}, ["doi:10.1/a", "doi:10.1/new"], DOWN, force=True)))
`);
  assert.equal(out.rc, 1);
  assert.equal(out.entries['doi:10.1/a'].status, 'verified');
  assert.equal(out.entries['doi:10.1/a'].resolved.title, 'old');
  assert.equal(out.entries['doi:10.1/new'].status, 'network_error');
});

test('old entries are looked up again, so a later retraction is seen', () => {
  const out = runPy(`${LOCK}
old = {k: entry(k, d) for k, d in (("doi:10.1/old", vd.RECHECK_AFTER_DAYS + 1), ("doi:10.1/fresh", 1))}
print(json.dumps(refresh(old, list(old), GONE)))
`);
  assert.equal(out.rc, 0);
  assert.deepEqual(out.asked, ['10.1/old']);
  assert.equal(out.entries['doi:10.1/old'].retracted, true);
  assert.equal(out.entries['doi:10.1/fresh'].retracted, false);
});

test('all three DOI cleaners drop a final dot', () => {
  const out = runPy(`
import json, chronicle_build as cb, metadata_v2 as mv2, verify_dossiers as vd
print(json.dumps([f("https://doi.org/10.1103/X.") for f in (vd.normalize_doi, mv2.normalize_doi, cb._normalize_doi)]))
`);
  assert.deepEqual(out, ['10.1103/x', '10.1103/x', '10.1103/x']);
});
