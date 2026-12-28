import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { COUNTS } from '../public/counts_generated.js';
import { ALL_DOCS } from '../public/docs_data.js';
import { GLOSSARY_ENTRIES } from '../public/glossary_data.js';
import { analyzeLeanSource } from '../public/lean_viewer.js';
import { MCP_RESOURCES, MCP_TOOLS } from '../src/agent_interop.ts';

const ROOT = path.resolve(import.meta.dirname, '..');
const PY_BIN = process.platform === 'win32' ? 'python' : 'python3';

test('Package 4: public/data/counts.json and public/counts_generated.js match live data sources', () => {
  const countsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/counts.json'), 'utf8'));
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/meta.json'), 'utf8'));
  const proofs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/proofs.json'), 'utf8'));
  const omnibus = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/lab-omnibus.json'), 'utf8'));
  const citations = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/citation-lock.json'), 'utf8'));

  assert.deepEqual(COUNTS, countsJson, 'counts_generated.js must match counts.json byte-for-value');
  assert.equal(countsJson.version, pkg.version);
  assert.equal(countsJson.toolchain, meta.toolchain);
  assert.equal(countsJson.proofs_total, proofs.proofs.length);
  assert.equal(countsJson.proofs_physproof + countsJson.proofs_system, proofs.proofs.length);
  assert.equal(countsJson.docs_indexed, ALL_DOCS.length);
  assert.equal(countsJson.predictions, omnibus.predictions.length);
  assert.equal(countsJson.refutations, omnibus.refutations.length);
  assert.equal(countsJson.bands, omnibus.bands.length);
  assert.equal(countsJson.citations, Object.keys(citations.entries).length);
  assert.equal(countsJson.glossary_terms, GLOSSARY_ENTRIES.length);
  assert.equal(countsJson.mcp_tools, MCP_TOOLS.length);
  assert.equal(countsJson.mcp_resources, MCP_RESOURCES.length);

  // Cold-boot invariant: index.html must not preload counts_generated.js or counts.json
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  assert.ok(!html.includes('counts_generated.js'), 'counts_generated.js must remain +0 B cold boot');
});

test('Each of the three proof checkers has accepted every published proof', () => {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', file), 'utf8'));
  const { proofs } = read('proofs.json');
  const { checkers, files } = read('proof-checks.json');
  const certificate = read('epistemic_manifest.json');
  const kernel = certificate.subject.find(({ name }) => name === 'physproof-live:public/kernel.wasm').digest.sha256;
  assert.equal(checkers.nanoda_lib_hardened, `kernel.wasm sha256:${kernel}`,
    'public/data/proof-checks.json is about another build of kernel.wasm than the certificate. Run `npm run check:proofs`.');
  for (const checker of ['nanoda_lib_hardened', 'con_ron_verified', 'con_leche_verified']) {
    const open = proofs.filter(({ key, decl }) => files[key]?.decl !== decl || files[key][checker] !== 'pass').map(({ key }) => key);
    assert.deepEqual(open, [], `public/data/proof-checks.json does not say that ${checker} accepted these proofs. Run \`npm run check:proofs -- KEY.ndjson.gz\` ` +
      'on them. If a checker does not accept one, README.md, public/agent-prompt.txt and src/agent_interop.ts must stop saying that it accepts all.');
    const { pass, total } = certificate.predicate.epistemic.arena_quorum[checker];
    assert.deepEqual({ pass, total }, { pass: proofs.length, total: proofs.length }, `the certificate is older than the results of ${checker}. Write it again with scripts/extract_physproof.py.`);
  }
});

test('Package 4: sync_copy_counts.py --check passes on synced tree and fails if one number is hand-edited', () => {
  const okOut = execFileSync(PY_BIN, [path.join(ROOT, 'scripts/sync_copy_counts.py'), '--check'], {
    cwd: ROOT,
    encoding: 'utf8',
  });
  assert.ok(okOut.includes('sync_copy_counts OK'), `Expected OK, got: ${okOut}`);

  // Stage a lightweight temp clone with only the scanned files, hand-edit one number, verify --check exits non-zero
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ppl-counts-drift-'));
  try {
    const copyRel = (rel) => {
      const src = path.join(ROOT, rel);
      if (!fs.existsSync(src)) return;
      const dst = path.join(tmpDir, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    };
    for (const rel of [
      'package.json',
      'server.json',
      'README.md',
      'AGENTS.md',
      'TRUST.md',
      'CITATION.cff',
      'public/index.html',
      'public/llms.txt',
      'public/agent-prompt.txt',
      'public/counts_generated.js',
      'public/docs_data.js',
      'public/glossary_data.js',
      'public/data/counts.json',
      'public/data/meta.json',
      'public/data/proofs.json',
      'public/data/exhibits.json',
      'public/data/lab.json',
      'public/data/lab-omnibus.json',
      'public/data/lab-silicon.json',
      'public/data/citation-lock.json',
      'public/data/epistemic_manifest.json',
      'crates/physproof-tips/src/catalog.rs',
    ]) {
      copyRel(rel);
    }
    for (const folder of ['public', 'src']) {
      for (const name of fs.readdirSync(path.join(ROOT, folder))) {
        if (name.endsWith('.js') || name.endsWith('.ts')) copyRel(path.join(folder, name));
      }
    }

    // Confirm clean temp copy passes first
    const cleanRes = spawnSync(PY_BIN, [path.join(ROOT, 'scripts/sync_copy_counts.py'), '--check', '--root', tmpDir], {
      encoding: 'utf8',
    });
    assert.equal(cleanRes.status, 0, `Temp clean copy should pass: ${cleanRes.stdout} ${cleanRes.stderr}`);

    // Mutate one single number by hand (e.g. 468 -> 467 in public/index.html)
    const htmlPath = path.join(tmpDir, 'public/index.html');
    const origHtml = fs.readFileSync(htmlPath, 'utf8');
    const mutatedHtml = origHtml.replace(`${COUNTS.citations} Locked Citations`, `${COUNTS.citations - 1} Locked Citations`);
    assert.notEqual(mutatedHtml, origHtml, 'Expected citation literal in public/index.html');
    fs.writeFileSync(htmlPath, mutatedHtml, 'utf8');

    const failRes = spawnSync(PY_BIN, [path.join(ROOT, 'scripts/sync_copy_counts.py'), '--check', '--root', tmpDir], {
      encoding: 'utf8',
    });
    assert.notEqual(failRes.status, 0, 'Hand-editing a count must cause --check to exit non-zero');
    assert.ok(
      failRes.stdout.includes('public/index.html'),
      `Expected failure output to name public/index.html, got: ${failRes.stdout}`
    );

    // A checker that accepted one proof less than the others: the texts say so, and only about this one.
    const certPath = path.join(tmpDir, 'public/data/epistemic_manifest.json');
    const cert = JSON.parse(fs.readFileSync(certPath, 'utf8'));
    const all = COUNTS.proofs_total;
    cert.predicate.epistemic.arena_quorum.con_ron_verified.pass = all - 1;
    fs.writeFileSync(certPath, JSON.stringify(cert));
    execFileSync(PY_BIN, [path.join(ROOT, 'scripts/sync_copy_counts.py'), '--write', '--root', tmpDir]);
    for (const rel of ['README.md', 'public/llms.txt']) {
      const text = fs.readFileSync(path.join(tmpDir, rel), 'utf8');
      const shown = new Set([...text.matchAll(/`(\d+\/\d+)` `(nanoda_lib|con-ron|con-leche)`/g)].map(([, result, name]) => `${name} ${result}`));
      assert.deepEqual([...shown], [`nanoda_lib ${all}/${all}`, `con-ron ${all - 1}/${all}`, `con-leche ${all}/${all}`], rel);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('An open proof counts, the option name `warn.sorry` does not, in the data script as in the source viewer', () => {
  const lines = [
    ['theorem a : 1 = 1 := by sorry', 1],
    ['theorem a : 1 = 1 := sorry', 1],
    ['  withOptions (·.setBool `warn.sorry false) do', 0],
    ['set_option warn.sorry false', 0],
    ['set_option warn.sorry false in theorem a : 1 = 1 := by sorry', 1],
    ['theorem a : 1 = 1 := by sorry -- hidden by warn.sorry', 1],
    ['example : 1 = 1 := by simp; exact (h.sorry)', 1],
    ['example : 1 = 1 := by exact my_warn.sorry', 1],
    ['theorem no_sorry_here : 1 = 1 := rfl', 0],
    ['-- sorry', 0],
  ];
  const script = 'import json, sys; sys.path.insert(0, "scripts"); import extract_physproof as x; ' +
    'print(json.dumps([len(x.SORRY_WORD_RE.findall(x.strip_lean_comments_and_strings(line))) for line in json.load(sys.stdin)]))';
  const counted = JSON.parse(execFileSync(PY_BIN, ['-c', script], { cwd: ROOT, encoding: 'utf8', input: JSON.stringify(lines.map(([line]) => line)) }));
  assert.deepEqual(counted, lines.map(([, open]) => open), 'scripts/extract_physproof.py');
  assert.deepEqual(lines.map(([line]) => analyzeLeanSource(line).lint.sorrys.length), lines.map(([, open]) => open), 'public/lean_viewer.js');
});
