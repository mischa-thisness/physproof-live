// The scripts that write the site's data must not publish garbled text, a stand-in for a figure they could not read,
// or an older copy of a file that is broken.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { runPy } from './helpers/run_py.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

test('LaTeX in references.bib becomes readable text, and the hashed form of the citation lock stays as it was', () => {
  const out = runPy(String.raw`
import json, extract_physproof as ep
raw = [
    r"{{$\alpha\beta$-CROWN}}", r"{$J/\psi \to \gamma \eta'$}", r"{Jaros{\l}aw and Le{\ss}mann and Jan-{\AA}ke}", r"{$7.1\dots$}",
    r"{{\v C}aslav and Mom{\v c}ilo and Fran{\c{c}}ois and Erd{\H{o}}s}", r"{S{\'e}n\'eor and Burzur{\'\i}}", r"{$\mathrm{SU}(3)$ on $\mathbb{R}^3$}", r"{\unknown{x}}",
]
print(json.dumps({"shown": [ep._bib_text(r) for r in raw], "hashed": ep._bib_text(raw[0], for_hash=True)}))
`);
  assert.deepEqual(out.shown, [
    '$αβ$-CROWN', "$J/ψ → γ η'$", 'Jarosław and Leßmann and Jan-Åke', '$7.1…$',
    'Časlav and Momčilo and François and Erdős', 'Sénéor and Burzurí', '$SU(3)$ on $ℝ^3$', '\\unknownx',
  ]);
  assert.equal(out.hashed, '$\\alphaeta$-CROWN');
});

test('a broken formalization.yaml, dossier or dossier shard stops the run and is named', () => {
  const out = runPy(`
import json, tempfile, pathlib, extract_physproof as ep, metadata_v2 as mv2
def message(call, *args):
    try:
        call(*args)
    except SystemExit as err:
        return str(err)
with tempfile.TemporaryDirectory() as tmp:
    repo = pathlib.Path(tmp)
    result = {"no_file": ep.extract_formalization_yaml(repo)}
    (repo / "formalization.yaml").write_text("- a list\\n")
    result["no_fields"] = message(ep.extract_formalization_yaml, repo)
    (repo / "A.json").write_text('{"module": "PhysProof.A", ')
    result["dossier"] = message(mv2._read_json_object, repo / "A.json")
    (repo / "A.json").write_text('{"module": "PhysProof.A"}')
    result["good"] = mv2._read_json_object(repo / "A.json")
print(json.dumps(result))
`);
  assert.deepEqual(out.no_file, [{}, {}]);
  assert.match(out.no_fields, /formalization\.yaml contains no fields/);
  assert.match(out.dossier, /A\.json is not valid JSON/);
  assert.deepEqual(out.good, { module: 'PhysProof.A' });
});

test('Louvain also merges communities: a ring of 30 cliques of five nodes ends in pairs of cliques', () => {
  const out = runPy(`
import json, metadata_v2 as mv2
adj = [{} for _ in range(150)]
def link(a, b):
    adj[a][b] = adj[b][a] = 1.0
for c in range(30):
    for i in range(5):
        for j in range(i):
            link(5 * c + i, 5 * c + j)
    link(5 * c, (5 * c + 6) % 150)
runs = [mv2._louvain_modularity(150, adj, seed=s) for s in range(3)]
print(json.dumps([[len(set(comm)), q, all(len(set(comm[5 * c:5 * c + 5])) == 1 for c in range(30))] for comm, q in runs]))
`);
  for (const [communities, q, whole] of out) {
    assert.ok(communities < 30, `${communities} communities`);
    assert.ok(q > 0.8758, `Q = ${q}, not above that of the 30 single cliques`);
    assert.ok(whole, 'no clique is torn apart');
  }
});

test('Gate 15 judges the limits that TRUST.md has now, not the copy in meta.json', () => {
  const trust = fs.readFileSync(path.join(ROOT, 'TRUST.md'), 'utf8');
  const relaxed = trust.replace(/(\| `forbidden_escape_hatches` \| )`==`( \| )`0`/, '$1`<=`$2`5`');
  assert.notEqual(relaxed, trust);
  const out = runPy(`
import json, pathlib, tempfile, gate15_trust_parity as g
stored = json.load(open("public/data/meta.json"))["trust_contracts"]
proofs = json.load(open("public/data/proofs.json"))
def errors(text):
    with tempfile.TemporaryDirectory() as tmp:
        (pathlib.Path(tmp) / "TRUST.md").write_text(text, encoding="utf-8")
        return g.verify_trust_contracts_dict(g.with_limits_on_disk(stored, {"live": pathlib.Path(tmp), "forge": None}), proofs)
print(json.dumps([errors(${JSON.stringify(trust)}), errors(${JSON.stringify(relaxed)})]))
`);
  assert.deepEqual(out[0], []);
  assert.match(out[1].join('\n'), /live:forbidden_escape_hatches operator changed/);
});

test('generate_exhibits.py: a value that is missing in a data file is an error with its name', () => {
  const out = runPy(`
import json, generate_exhibits as ge
try:
    ge._need({"a": {"b": None}}, "a", "b", "c")
    message = None
except ValueError as err:
    message = str(err)
print(json.dumps([ge._need({"a": {"b": 0}}, "a", "b"), message]))
`);
  assert.deepEqual(out, [0, 'Missing a.b']);
});

/** Small copies of the two files that the first and the fifth exhibit read, with changes. */
const exhibitWith = (build, file, from, to) => runPy(`
import json, pathlib, shutil, tempfile, generate_exhibits as ge
with tempfile.TemporaryDirectory() as tmp:
    root = pathlib.Path(tmp)
    text = ${JSON.stringify(file)}
    assert ${JSON.stringify(from)} in text
    for rel in ("docs/uv_sweep_verdict_card.md", "PhysProof/Validation/LandauerLadderTest.lean"):
        (root / rel).parent.mkdir(parents=True, exist_ok=True)
        (root / rel).write_text(text.replace(${JSON.stringify(from)}, ${JSON.stringify(to)}), encoding="utf-8")
    try:
        doc = ${build}
        print(json.dumps({"metric": doc["metric"], **doc["data"]}))
    except ValueError as err:
        print(json.dumps({"error": str(err)}))
`);

const CARD = `**Cumulative Trials:** \`1\` (\`-0.5 nats\` look-elsewhere penalty)
| \`some_model\` *(top)* | \`+2.8\` (\`+2.9\`) | \`0.1\` | \`x\` | \`5.2\` | \`+13.4\` | \`-2.8\` (\`SM\`) | \`+1.4\` |
- **Planted SM-Null Control:** \`log B_10 = -0.1\` (\`dynesty = -0.2\`, drift)
(\`+1.4 < +3.5 nats\` Bayes threshold), promotion_allowed = False
`;

test('generate_exhibits.py: the first exhibit takes the threshold and the verdict from the verdict card', () => {
  const build = 'ge.build_almost_discovery(root)';
  const held = exhibitWith(build, CARD, 'some_model', 'some_model');
  assert.deepEqual([held.bayes_threshold, held.metric], [3.5, '+2.80 → +1.40 · HOLD']);
  assert.match(exhibitWith(build, CARD, 'Bayes threshold', 'Bayes limit').error, /Bayes threshold/);
  assert.match(exhibitWith(build, CARD, 'promotion_allowed = False', 'promotion_allowed = True').metric, /· PROMOTED$/);
});

test('generate_exhibits.py: the fifth exhibit converts the measured value of the Lean file', () => {
  const lean = `def landauer_jun2014_asymptotic : Measurement where
  value := 1024 / 1000
  uncertainty := 43 / 1000
`;
  const build = `ge.build_price_of_forgetting(root, pathlib.Path(${JSON.stringify(ROOT)}))`;
  assert.match(exhibitWith(build, lean, '1024 /', '1024 /').lab_measurement, /^Measured 0\.71 ± 0\.03 kT /);
  assert.match(exhibitWith(build, lean, '1024 /', '1200 /').lab_measurement, /^Measured 0\.83 ± 0\.03 kT /);
});
