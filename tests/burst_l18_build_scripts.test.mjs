// Runs the parts of scripts/chronicle_build.py and scripts/colab_profiled_build.py that write public texts and figures.
// A made-up `lake` and a made-up Colab stand in for the real ones, so nothing is built and nothing is sent.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkedAxioms } from '../public/figures.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPTS = path.join(ROOT, 'scripts');
const python = (code, args = [], env = {}) =>
  execFileSync('python3', ['-c', `import sys\nsys.path.insert(0, ${JSON.stringify(SCRIPTS)})\n${code}`, ...args], {
    encoding: 'utf8',
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1', ...env },
  });

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'l18-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const BUILD_HISTORY = `
import json
from pathlib import Path
import chronicle_build as cb
data = Path(${JSON.stringify(path.join(ROOT, 'public/data'))})
load = lambda name: json.loads((data / name).read_text(encoding="utf-8"))
out = Path(sys.argv[1])
cb.build_chronicle_and_history(
    chronicle_src_path=Path(${JSON.stringify(path.join(ROOT, 'chronicle/milestones.json'))}), out_dir=out,
    head_sha="a" * 40, head_ts=1, toolchain="t", env_doc={}, soc_doc={}, tags_doc={}, proofs_doc={}, lock_doc={},
    meta_doc={}, existing_history_path=out / "live.json")
print(len(json.loads((out / "history.json").read_text())["points"]))
`;

test('a live history that cannot be read stops the build, and nothing is written', (t) => {
  for (const text of ['{"schema": "ppl-history-v1", "points": [', '{"schema": "other", "points": []}', '[]', null]) {
    const dir = tempDir(t);
    if (text !== null) fs.writeFileSync(path.join(dir, 'live.json'), text);
    assert.throws(() => python(BUILD_HISTORY, [dir]), /The existing history/, String(text));
    assert.deepEqual(fs.readdirSync(dir), text === null ? [] : ['live.json']);
  }
  const dir = tempDir(t);
  const point = { id: 'ci-only-online', date_utc: '2026-01-01T00:00:00Z', physproof_sha: 'b'.repeat(40), source: 'sync-corpus', metrics: { b3_edges: 1 } };
  fs.writeFileSync(path.join(dir, 'live.json'), JSON.stringify({ schema: 'ppl-history-v1', points: [point] }));
  python(BUILD_HISTORY, [dir]);
  assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'history.json'), 'utf8')).points.some((p) => p.id === point.id));
});

test('a missing count of unused hypotheses stays missing, and the gate reports it', () => {
  const out = python(`
import json
from pathlib import Path
import chronicle_build as cb
docs = dict(env_doc={}, soc_doc={}, tags_doc={}, proofs_doc={}, lock_doc={})
count = lambda meta: cb.compute_live_head_metrics(**docs, meta_doc=meta)["unused_physics_hyp"]
errors = cb.verify_chronicle_against_corpus(chronicle_src_path=Path(${JSON.stringify(path.join(ROOT, 'chronicle/milestones.json'))}), **docs, meta_doc={})
print(json.dumps([count({}), count({"trust_surface": {"physproof": {"unused_physics_hyp": 0}}}), [e for e in errors if "unused_physics_hyp" in e]]))
`);
  assert.deepEqual(JSON.parse(out), [null, 0, ['[Gate 13] metric unused_physics_hyp is missing in the live corpus']]);
});

test('journal entries do not say that gates passed which have not run yet', () => {
  const out = python(`
import json
import chronicle_build as cb
pt = lambda i, n: {"id": str(i), "date_utc": f"2026-01-0{i}T00:00:00Z", "physproof_sha": str(i) * 40, "source": "sync-corpus", "metrics": {"b3_edges": n}}
print(json.dumps([[d["title"], d["summary"]] for d in cb.compute_auto_dispatches([pt(1, 5), pt(2, 5), pt(3, 4), pt(4, 6)])]))
`);
  const entries = JSON.parse(out);
  assert.equal(entries.length, 3);
  for (const text of entries.flat()) assert.doesNotMatch(text, /verified|gates|regressions|audit/i);
  assert.equal(entries[0][1], 'PhysProof commit 4444444: +2 B3 Silicon Edges (6).');
});

/** Runs the program that is sent to Colab, with a made-up `lake`, and returns the objects it reports. */
function runRemote(t, files, targets, probes) {
  const dir = tempDir(t);
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  fs.mkdirSync(path.join(dir, '.elan/bin'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, '.elan/bin/lake'),
    `#!/bin/sh
case "$*" in
  *_pp_axiom_probe.lean)
    while read -r line; do case "$line" in
      *print*Pure) echo "'Pure' does not depend on any axioms" ;;
      *print*Uses) echo "'Uses' depends on axioms: [propext]" ;;
      *print*) echo "unknown constant"; exit 1 ;;
      *eval*) echo "MODULE_HEARTBEATS:777" ;;
    esac; done < "$3" ;;
  "build "*) echo "✔ [1/1] Built Some.Part (2.0s)" ;;
esac
`,
    { mode: 0o755 }
  );
  const code = python(
    `import json, colab_profiled_build as c
root, targets, probes = sys.argv[1:]
code = c.REMOTE_RUNNER_TEMPLATE
for old, new in (('"/content/PhysProof"', json.dumps(root)), ("__TARGETS_JSON__", targets), ("__AXIOM_PROBES_JSON__", probes), ("__RUN_ID_JSON__", '"run"'),
                 ("host = probe_host()", "host = {'egress_mbps': 80.0}"), ("/tmp/_pp_axiom_probe.lean", root + "/_pp_axiom_probe.lean")):
    assert code.count(old) == 1, old
    code = code.replace(old, new)
print(code)`,
    [dir, JSON.stringify(targets), JSON.stringify(probes)]
  );
  const run = spawnSync('python3', ['-c', code], { encoding: 'utf8', env: { ...process.env, HOME: dir } });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.split('\n').filter((l) => l.startsWith('TELEM_JSON:')).map((l) => JSON.parse(l.slice('TELEM_JSON:'.length)));
}

const sentence = (info) => python('import json, colab_profiled_build as c\nprint(c.module_text(json.loads(sys.argv[1])), end="")', [JSON.stringify(info)]);

test('a module is reported with what was measured and checked, and nothing else', (t) => {
  const imports = Array.from({ length: 9 }, (_, i) => `import M${i}`).join('\n');
  const objects = runRemote(
    t,
    { 'All.lean': imports, 'Pure.lean': 'theorem x : True := trivial\n', 'Uses.lean': 'x\n', 'Broken.lean': 'x\n', 'Unlisted.lean': 'x\n' },
    ['All', 'Pure', 'Uses', 'Broken', 'Unlisted'],
    { Pure: ['Pure'], Uses: ['Uses'], Broken: ['Gone'] }
  );
  const infos = objects.filter((o) => o.type === 'module').map((o) => o.module_info);
  // The file that only imports others goes to `lake build`.
  assert.ok(objects.some((o) => o.type === 'log' && o.text === '$ lake build All'));
  assert.deepEqual(infos.map((m) => m.module), ['Some.Part', 'Pure', 'Uses', 'Broken', 'Unlisted']);
  assert.deepEqual(infos.map((m) => m.axioms), [null, [], ['propext'], null, null]);
  // The room stores a missing list as an empty one. The website must still tell it from "no axioms".
  const onSite = infos.map((m) => checkedAxioms({ ...m, axioms: m.axioms ?? [] }));
  assert.deepEqual(onSite, [undefined, [], ['propext'], undefined, undefined]);
  // No module may get the heartbeats of the file that asks for the axioms.
  assert.deepEqual(infos.map((m) => m.heartbeats), [0, 0, 0, 0, 0]);
  assert.match(sentence(infos[0]), /^Compiled Some\.Part in 2\.00s \(axioms not checked\)\.$/);
  assert.match(sentence(infos[1]), /\(axioms of the checked theorems: none\)\.$/);
  assert.match(sentence(infos[2]), /\(axioms of the checked theorems: propext\)\.$/);
  assert.match(sentence(infos[4]), /\(axioms not checked\)\.$/);
  // The speed of a download from the website is not the speed of `lake exe cache get`.
  assert.ok(objects.filter((o) => o.summary).every((o) => !('cache_mbps' in o.summary)));
});

test('the whole log is sent, also when the build ends with much of it unread, and no message is a thought of a model', (t) => {
  const dir = tempDir(t);
  const module = { module: 'M', phase: 'lean-profile', elapsed_ms: 1000, elab_ms: 0, kernel_ms: 0, heartbeats: 0, axioms: [], status: 'ok' };
  const log = [
    ...Array.from({ length: 4000 }, (_, i) => ({ type: 'log', module: 'M', text: `line ${i} ${'x'.repeat(80)}` })),
    { type: 'module', module_info: module },
    { type: 'done', status: 'completed', summary: { elapsed_s: 1, exit_code: 0 } },
  ];
  fs.writeFileSync(path.join(dir, 'pp-profiled-build.log'), log.map((o) => `TELEM_JSON:${JSON.stringify(o)}\n`).join(''));
  fs.writeFileSync(path.join(dir, 'pp-profiled-build.rc'), '0\n');
  assert.ok(fs.statSync(path.join(dir, 'pp-profiled-build.log')).size > 2 * 131072);
  // The helper that the script loads from the home folder. It runs the polls here and keeps what would be sent.
  fs.mkdirSync(path.join(dir, '.local/bin'), { recursive: true });
  fs.writeFileSync(
    path.join(dir, '.local/bin/physproof-colab.py'),
    `import json, subprocess, sys
import physproof_streamd as s
DIR = ${JSON.stringify(dir)}
def keep(endpoint, token, batch):
    with open(DIR + "/sent.jsonl", "a", encoding="utf-8") as f: f.write(json.dumps(batch) + "\\n")
s.post_batch = keep
s.resolve_token = lambda *_: "t"
class ColabTransport:
    def __init__(self, **_): pass
    def exec_py(self, session, code, timeout):
        return subprocess.run([sys.executable, "-c", code.replace("/tmp/", DIR + "/")], capture_output=True, text=True)
`
  );
  python('import colab_profiled_build as c\nsys.argv = ["x", "--drain-existing", "--run-id", "r", "--targets", "M"]\nraise SystemExit(c.main())', [], { HOME: dir });
  const sent = fs.readFileSync(path.join(dir, 'sent.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const events = sent.flatMap((b) => b.events);
  assert.equal(events.filter((e) => /^line \d+ x/.test(e.text)).length, 4000);
  assert.equal(sent.at(-1).build.status, 'completed');
  assert.ok(events.some((e) => e.text.startsWith('Compiled M in 1.00s')));
  assert.deepEqual(events.filter((e) => e.kind === 'thinking'), []);
  for (const sender of [...sent, ...events].map((x) => x.model).filter(Boolean)) assert.equal(sender, 'Colab');
});
