// The scripts that write the status files must take every figure from its source. These tests run them on small made-up
// repositories, in which every number differs from the real one, and compare the whole result. So a figure that is typed
// into a script, or stands in for a missing one, shows up as a difference.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { GLOSSARY_ENTRIES } from '../public/glossary_data.js';
import { analyzeLeanSource } from '../public/lean_viewer.js';

const ROOT = path.resolve(import.meta.dirname, '..');
// Git sets GIT_DIR and friends while a hook runs. Left in place, the commands below would change this repository.
const ENV = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
const released = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', name), 'utf8'));

/** Writes `files` (path → text) as git repositories, one for each top folder. A file without a text is left out. */
function writeRepos(dir, files) {
  const written = Object.entries(files).filter(([, text]) => text !== null);
  for (const [name, text] of written) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  const git = (repo, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-C', path.join(dir, repo), ...args], { encoding: 'utf8', env: ENV }).trim();
  const heads = {};
  for (const repo of new Set(written.map(([name]) => name.split('/')[0]))) {
    git(repo, 'init', '-q');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'files');
    heads[repo] = git(repo, 'rev-parse', 'HEAD');
  }
  return heads;
}

const run = (script, ...args) =>
  new Promise((resolve) => {
    execFile('python3', [path.resolve(ROOT, 'scripts', script), ...args], { env: { ...ENV, PYTHONDONTWRITEBYTECODE: '1' } }, (err, stdout, stderr) =>
      resolve({ ok: !err, text: stdout + stderr })
    );
  });

/** Calls `check` for every item, as many at a time as there are processors. */
async function forEach(items, check) {
  const queue = [...items];
  await Promise.all(Array.from({ length: os.availableParallelism() }, async () => {
    while (queue.length) await check(queue.shift());
  }));
}

/** A stand-in for one of the forge's programs: it prints `report`, or writes it to the file after `option`. */
const program = (report, option) => `import json, sys
report = json.loads(${JSON.stringify(JSON.stringify(report))})
out = open(sys.argv[sys.argv.index('${option}') + 1], 'w') if ${option ? 'True' : 'False'} else sys.stdout
json.dump(report, out)
`;

const BAKEOFF = 'forge/docs/research/2026-12-21_crsi_sim_bakeoff_and_cross_isa_receipt.md';
const WAVE3 = 'forge/docs/research/2026-12-21_crsi_sim_wave3_five_proposals_receipt.md';
const HASH = { ledger: 'a1'.repeat(32), cone: 'b2'.repeat(32) };

const FORGE_FILES = {
  'forge/TRUST.md': `<!-- BEGIN TRUST-PINS -->
| \`docs_count\` | \`77\` | \`docs\` |
<!-- END TRUST-PINS -->
<!-- BEGIN TRUST-RATCHETS -->
| \`some_limit\` | \`>=\` | \`78\` | a gate |
<!-- END TRUST-RATCHETS -->
`,
  'forge/pyproject.toml': '[project]\ndependencies = ["something"]\n',
  'forge/guards/model_policy.py': 'DEFAULT_PHYSPROOF_MODEL = "Some Model"\nMIN_CORPUS_SWARM_MODULES = 501\n',
  // With a byte-order mark, as in the real file. One mutant survived, and the program ends with exit code 1.
  'forge/guards/guard_mutation.py': `\ufeff${program({ baseline_ok: true, killed: 30, total: 31 }, '--json')}sys.exit(1)\n`,
  'forge/forge/sim_ledger.py': 'SCHEMA_FORGE_SIM = "forge-sim"\nKERNEL_AUTHORITY: int = 7\nALLOWED_ATTEMPT_MODES = ("additive",)\n',
  'forge/forge/prover_swarm.py': '# SUB_NEON_OPEN_WEIGHTS_DISABLED = True\nSUB_NEON_OPEN_WEIGHTS_DISABLED: bool = False\n',
  'forge/forge/slean_repl_prober.py': 'DEFAULT_LEAN_VERSION = "9.8.7"\n',
  'forge/forge/nanoda_fastpath.py': 'SCHEMA_NANODA_FASTPATH = "fastpath"\n',
  'forge/forge/audit_distiller.py': program({ schema: 'audit', distilled_count: 32, covered_by_interlock_count: 33, open_gap_count: 34 }),
  'forge/forge/sim_bridge.py': program({ bundle: { schema: 'bridge', skeleton_count: 35 } }),
  'forge/campaigns/nightly_orchestrator.py': 'AUTONOMOUS_RSI_DEFAULT_ENABLED: bool = True\n',
  // The scanner of the same file names the open statements.
  'forge/campaigns/axiom_burndown_sim.py': `from types import SimpleNamespace
def scan_real_corpus_frontier(folder):
    return {"obligations": [SimpleNamespace(kind="live_axiom", module="Some.Module", decl_name="someAxiom", line_no=9),
                            SimpleNamespace(kind="open_sorry", module="Other.Module", decl_name="someTheorem", line_no=8)]}
if __name__ == "__main__":
    ${program({
      schema: 'frontier', protected_permanent_count: 36, excluded_protected_sorry_hits: 37, open_sorry_count: 38,
      live_axiom_count: 39, total_frontier_count: 2, stratified_split: { evolve_count: 41, held_out_count: 42 },
    }).trimEnd().replaceAll('\n', '\n    ')}
`,
  'forge/campaigns/crsi_sim_bakeoff.py': `${program({ schema: 'canary', structural_parity_count: 43, held_out_checked: 44 })}sys.exit(1)\n`,
  'forge/campaigns/pqc_superopt_swarm.py': program({
    kernels: [{ verified: true }, { verified: true }, { verified: false }],
    system_sim_transfer: {
      schema: 'system-sim', source_isa: 'A', target_isas: ['B'], transfer_verified_kernels: 45, transferred_ledger_sha256: 'transferred',
      pqc_mutants_killed: 46, pqc_mutants_total: 47, wasm_bytes_delta: 0,
      repair_churn_gate: { repair_churn_ratio: 0.48, max_repair_churn_ratio: 0.49, rtl_killed: 11, cmos_killed: 6, forged_lrat_killed: 6 },
    },
  }),
  'forge/control/control.py': 'x = 1\n',
  'forge/wave2/wave2.py': 'x = 1\n',
  'forge/tests/test_one.py': 'def test_a(): pass\ndef test_b(): pass\n',
  [BAKEOFF]: `probes (\`7.5 ms\` median, \`8.5 ms\` p95, \`2,048.25 MiB\` peak RSS), (\`3\` \`slean\`→stock false greens), **\`0.5 CU\`**
A **\`14 / 50\` (\`28%\`)** result, a **\`+13\` (\`+26\` pp) blind generalization gain** while
| **Receipt Schema** | \`receipt/v1\` (\`kernel_authority = 0\`, \`trust_tier = some_tier\`) |
| **Compute Pool & Teardown** | Colab \`U7\` \`cpu\` · \`9 s\` · **\`0.5 CU\`** |
| **\`sim_ledger_sha256\` (\`forge-sim\`)** | \`${HASH.ledger}\` (\`3\` problems) |
| **\`slean\` REPL Stats** | **\`7.5 ms\` median** · \`2,048.25 MiB\` peak RSS |
| **Baseline R0 (Naive)** | \`X_evolve\` | \`Some Model\` | \`11 / 50\` (\`22%\`) | \`2 / 7\` | \`64\` |
| **Round 4 Rule-9 Pruned** | \`X_evolve\` | \`Some Model\` | **\`12 / 50\` (\`24%\`)** | \`7 / 7\` | **\`12\` (\`-55.5%\`)** |
| **Blind Baseline R0 (One-Shot)** | \`X_heldout\` | \`Some Model\` | \`1 / 50\` (\`2%\`) | \`1 / 7\` | \`68\` |
| **Blind Round-4 Rule-9 Pruned** | \`X_heldout\` | \`Some Model\` | **\`14 / 50\` (\`28%\`)** | \`4 / 7\` | **\`19\` (\`-44.1%\`)** |
| **Wasm / ROM Binary Delta** | **\`+15 B\`** (checked) |
`,
  [WAVE3]: `- **Live Compute Spend:** **\`0.25 CU\`** combined
Bridged **\`4\` \`SystemSIM → ForgeSIM\`** and **\`16\` \`ForgeSIM → SystemSIM\`** read-only
confirmed **\`17 / 50\` (\`9/20\` \`CIC_0\` + \`8/30\` standard) = parity**
- **Declaration:** \`some_cert\` (compiled)
- **NDJSON Export:** (\`4,025\` lines, \`226,024 B\` raw / \`18,018 B\` gzipped)
  - \`kernel_statement_and_type_cone_sha256\`: \`${HASH.cone}\`
  - \`type_cone_size = 75\`, \`axioms = ["propext"]\`, \`quots_used = []\`
- **Wasm (\`kernel.wasm\`):** **\`decls_checked = 19\` in \`20.5 ms\`**, \`verify_ready = false\`
`,
  'system/os/scripts/rv64_cegis_superopt.py': `${program({ seed: true }, '--sim-ledger')}print("not JSON")\n`,
  'system/silicon/PhysProofSoC/CmosMutants0.lean': 'theorem mutantC1_a_killed : True := h\ntheorem mutantC2_b_killed\ntheorem mutantC2_c_killed (n : Nat) :\n',
  'system/silicon/PhysProofSoC/Lrat0.lean': 'theorem mutantL1_a_killed :\ntheorem mutantL2_b_killed :\ntheorem mutantL3_b_killed :\n-- mutantL4_c_killed\n',
  'physproof/README.md': 'Lean files\n',
};

function forgeStatusOf(t, changes = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-status-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const files = { ...FORGE_FILES, ...changes };
  const heads = writeRepos(dir, files);
  const out = path.join(dir, 'forge-status.json');
  const options = ['forge', 'system', 'physproof'].flatMap((repo) => [`--${repo}-dir`, path.join(dir, repo)]);
  return { heads, out, result: run('generate_forge_status.py', ...options, '--out', out) };
}

test('generate_forge_status.py: every figure is counted, or read from a report and marked with its date', async (t) => {
  const { heads, out, result } = forgeStatusOf(t);
  const { ok, text } = await result;
  assert.ok(ok, text);
  const { trust_contract: trust, sim_memory: sim, ...doc } = JSON.parse(fs.readFileSync(out, 'utf8'));
  const mark = (receipt, ...fields) => ({ recorded: { date: '2026-12-21', receipt: receipt.replace('forge/', ''), fields } });
  const rtl = released('soc.json').mutant_kill_feed;

  assert.deepEqual(sim, {
    forge_sim_schema: 'forge-sim',
    system_sim_schema: 'system-sim',
    source_commits: { 'physproof-forge': heads.forge, 'physproof-system': heads.system, PhysProof: heads.physproof },
    kernel_authority: 7,
    guard_mutants_killed: 30,
    model_floor: 'Gemini Neon',
    default_model: 'Some Model',
    helium_exception: 'corpus_module_swarm (>= 501 modules)',
    sub_neon_open_weights_disabled: false,
    rule9_prune_ready: false,
    latest_bakeoff: {
      compute_pool: 'U7',
      evolve_baseline: '11/50',
      evolve_rule9_pruned: '12/50',
      heldout_baseline: '1/50',
      heldout_rule9_pruned: '14/50',
      heldout_delta: '+13',
      rule9_probe_reduction_pct: 55.5,
      slean_median_ms: 7.5,
      slean_peak_rss_mib: 2048.25,
      stock_lean_false_greens: 3,
      cu_consumed: 0.5,
      sim_ledger_sha256: HASH.ledger,
      trust_tier: 'some_tier',
      ...mark(
        BAKEOFF, 'compute_pool', 'evolve_baseline', 'evolve_rule9_pruned', 'heldout_baseline', 'heldout_rule9_pruned', 'heldout_delta',
        'rule9_probe_reduction_pct', 'slean_median_ms', 'slean_peak_rss_mib', 'stock_lean_false_greens', 'cu_consumed', 'sim_ledger_sha256', 'trust_tier'
      ),
    },
    cross_isa_transfer: {
      source_isa: 'A',
      target_isas: ['B'],
      verified_kernels_total: 2,
      transfer_verified_kernels: 45,
      repair_churn_ratio: 0.48,
      repair_churn_cap: 0.49,
      mutant_retention: `${rtl.killed_count + 5}/${rtl.total_count + 5}`,
      pqc_mutants_killed: '46/47',
      transferred_ledger_sha256: 'transferred',
      wasm_bytes_delta: 15,
      ...mark(BAKEOFF, 'wasm_bytes_delta'),
    },
    wave3_upgrades: {
      // The report gives the cost of the whole wave, so it must not stand in one of its parts.
      cu_consumed: 0.25,
      ...mark(WAVE3, 'cu_consumed'),
      audit_distiller: { schema: 'audit', distilled_count: 32, covered_count: 33, open_gap_count: 34 },
      frontier_burndown: {
        schema: 'frontier', protected_permanent_count: 36, excluded_protected_sorry_hits: 37, open_sorry_count: 38,
        live_axiom_count: 39, total_frontier_count: 2, evolve_count: 41, held_out_count: 42,
        open: [
          { kind: 'live_axiom', module: 'Some.Module', name: 'someAxiom' },
          { kind: 'open_sorry', module: 'Other.Module', name: 'someTheorem' },
        ],
      },
      sim_bridge: { schema: 'bridge', system_to_forge_skeletons: 35, forge_to_system_skeletons: 16, ...mark(WAVE3, 'forge_to_system_skeletons') },
      alpha_blindness_canary: {
        schema: 'canary', structural_parity: '43/44', live_alpha_solved: '17/50 (9/20 CIC_0 + 8/30 standard)',
        ...mark(WAVE3, 'live_alpha_solved'),
      },
      nanoda_fastpath: {
        schema: 'fastpath', decl: 'some_cert', decls_checked: 19, gz_bytes: 18018, wasm_elapsed_ms: 20.5, axioms: ['propext'],
        verify_ready: false, kernel_statement_and_type_cone_sha256: HASH.cone,
        ...mark(WAVE3, 'decl', 'decls_checked', 'gz_bytes', 'wasm_elapsed_ms', 'axioms', 'verify_ready', 'kernel_statement_and_type_cone_sha256'),
      },
    },
  });

  assert.deepEqual([trust.pins, trust.ratchets], [{ docs_count: '77' }, [{ key: 'some_limit', op: '>=', bound: '78', enforcing_gate: 'a gate' }]]);
  const { generated_at_utc: time, head_commit_iso: committed, guards, campaigns, control, wave2, forge_core: core, ...rest } = doc;
  assert.ok(Date.parse(time) >= Date.parse(committed));
  assert.deepEqual([guards, campaigns, control, wave2, core].map((modules) => modules.length), [2, 4, 1, 1, 6]);
  assert.deepEqual(rest, {
    schema: 'ppl-forge-status-v1',
    repo: 'mischa-thisness/physproof-forge',
    layer: released('forge-status.json').layer,
    license: 'MIT',
    head_sha: heads.forge,
    head_sha_short: heads.forge.slice(0, 12),
    target_toolchain: 'leanprover/lean4:v9.8.7',
    kernel_authority: 7,
    autonomous_rsi_default_enabled: true,
    core_runtime_zero_deps: false,
    counts: {
      guard_modules: 2, campaign_modules: 4, control_modules: 1, wave2_modules: 1, forge_modules: 6, test_files: 1, test_cases: 2,
      guard_mutants_defined: 31, docs_count: 2,
    },
    docs: [BAKEOFF, WAVE3].map((name) => name.replace('forge/', '')),
    source_proxy_base: 'https://physproof.thisness.us/?repo=forge&src=',
  });
});

test('generate_forge_status.py: without one of its sources it says which one, and writes nothing', async (t) => {
  // A figure disappears from a report, or the report gives two different ones.
  const inReports = [
    [BAKEOFF, '7.5 ms', 'slean_median_ms'], [BAKEOFF, '2,048.25 MiB', 'slean_peak_rss_mib'], [BAKEOFF, '`3` `slean`', 'stock_lean_false_greens'],
    [BAKEOFF, '0.5 CU', 'cu_consumed'], [BAKEOFF, '+13', 'heldout_delta'], [BAKEOFF, 'trust_tier', 'trust_tier'], [BAKEOFF, 'U7', 'compute_pool'],
    [BAKEOFF, HASH.ledger, 'sim_ledger_sha256'], [BAKEOFF, '11 / 50', 'evolve_baseline'], [BAKEOFF, '12 / 50', 'evolve_rule9_pruned'],
    [BAKEOFF, '`1 / 50`', 'heldout_baseline'], [BAKEOFF, '**`14 / 50`', 'heldout_rule9_pruned'], [BAKEOFF, '-55.5%', 'rule9_probe_reduction_pct'],
    [BAKEOFF, '+15 B', 'wasm_bytes_delta'], [WAVE3, '0.25 CU', 'cu_consumed'], [WAVE3, ' combined', 'cu_consumed'], [WAVE3, '`16`', 'forge_to_system_skeletons'],
    [WAVE3, '17 / 50', 'live_alpha_solved'], [WAVE3, 'some_cert', 'decl'], [WAVE3, '= 19', 'decls_checked'], [WAVE3, '18,018', 'gz_bytes'],
    [WAVE3, '20.5', 'wasm_elapsed_ms'], [WAVE3, 'axioms = ', 'axioms'], [WAVE3, 'verify_ready = false', 'verify_ready'], [WAVE3, HASH.cone, 'cone_sha256'],
  ].map(([file, text, name]) => [{ [file]: FORGE_FILES[file].replaceAll(text, '') }, name]);
  inReports.push([{ [BAKEOFF]: FORGE_FILES[BAKEOFF].replace('7.5 ms', '7.6 ms') }, 'slean_median_ms']);

  // A table of the contract gets another marker, or loses its only row.
  const trust = FORGE_FILES['forge/TRUST.md'];
  inReports.push(
    ...['TRUST-RATCHETS', 'TRUST-PINS'].map((marker) => [{ 'forge/TRUST.md': trust.replaceAll(marker, 'OTHER') }, marker]),
    ...[[/.*some_limit.*\n/, 'TRUST-RATCHETS'], [/.*docs_count.*\n/, 'TRUST-PINS']].map(([row, marker]) => [{ 'forge/TRUST.md': trust.replace(row, '') }, marker])
  );

  // A constant gets another name.
  const constants = [
    'SCHEMA_FORGE_SIM', 'KERNEL_AUTHORITY', 'ALLOWED_ATTEMPT_MODES', 'DEFAULT_PHYSPROOF_MODEL', 'MIN_CORPUS_SWARM_MODULES',
    'SUB_NEON_OPEN_WEIGHTS_DISABLED', 'SCHEMA_NANODA_FASTPATH', 'DEFAULT_LEAN_VERSION', 'AUTONOMOUS_RSI_DEFAULT_ENABLED',
  ].map((name) => {
    const [file, text] = Object.entries(FORGE_FILES).find(([, content]) => content.includes(`${name}`));
    return [{ [file]: text.replaceAll(name, 'OTHER_NAME') }, name];
  });

  // A file disappears.
  const optional = ['forge/tests/test_one.py', 'physproof/README.md'];
  const files = Object.keys(FORGE_FILES).filter((name) => !optional.includes(name));
  const gone = files.map((name) => [{ [name]: null }, path.basename(name, '.py')]);

  // The mutation suite could not start, so that nothing was killed or survived.
  const unstarted = program({ baseline_ok: false, killed: 0, total: 31 }, '--json');

  await forEach([...inReports, ...constants, ...gone, [{ 'forge/guards/guard_mutation.py': unstarted }, 'the mutation suite']], async ([changes, name]) => {
    const { out, result } = forgeStatusOf(t, changes);
    const { ok, text } = await result;
    assert.ok(!ok && !fs.existsSync(out), `nothing is written without ${name}`);
    assert.ok(text.includes('forge-status.json was not written') && text.includes(name), `${name} is not named in: ${text}`);
  });
});

/** A contract as in the real TRUST.md files: limits (`<= 500` unless given), then a table with values that `--stamp-trust` writes. */
const contract = (limits, pins, counts = () => '`1/1` killed, `1` `PhysProof` + `1` `system`') => `**Schema:** \`TRUST-SCHEMA-v1\`
<!-- BEGIN TRUST-RATCHETS -->
| Ratchet Key | Op | Bound | Enforcing Gate |
| :--- | :---: | :---: | :--- |
${limits.map((limit) => [limit, '<=', 500].flat().slice(0, 3)).map(([key, op, bound]) => `| \`${key}\` | \`${op}\` | \`${bound}\` | a gate |`).join('\n')}
<!-- END TRUST-RATCHETS -->
<!-- BEGIN TRUST-PINS -->
| Pin Key | Value | Primary Source |
| :--- | :--- | :--- |
${Object.entries(pins).map(([key, value]) => `| \`${key}\` | \`${value}\` | \`9/9\` of \`a source\`, ${counts(value)} |`).join('\n')}
<!-- END TRUST-PINS -->
`;

const items = (n, item) => Array.from({ length: n }, (_, i) => item(i)).join('');
const PROOFS = ['stone', 'noether', 'cmos0_a', 'soc_b', 'leanos_c', 'hensen2015_e4'];

/** The four repositories as far as extract_physproof.py reads them, with other numbers than the real ones. */
const SITE_FILES = {
  'physproof/lean-toolchain': 'leanprover/lean4:v9.8.7\n',
  'physproof/lake-manifest.json': '{"packages": [{"name": "mathlib", "rev": "feedbeef"}]}',
  'physproof/PhysProof.lean': 'import PhysProof.Stone\n',
  'physproof/PhysProof/Stone.lean': '/-! Stone — A theorem. -/\ntheorem stone : True := by bv_decide\n@[extern "c"] def f := 1\n',
  // Two modules use the tactic, one three times. The others only name it.
  'physproof/PhysProof/Nd/A.lean': '/-! A — Uses it. -/\ntheorem a : 1 = 1 := by native_decide\n',
  'physproof/PhysProof/Nd/B.lean': '/-! B — Uses it. -/\ntheorem b : 1 = 1 := by native_decide\ntheorem c : 1 = 1 := by native_decide\ntheorem d : 1 = 1 := by native_decide\n',
  'physproof/PhysProof/Nd/Quoted.lean': '/-! Quoted — Looks for `native_decide`. -/\ndef names := [`native_decide, `Lean.native_decide]\n-- native_decide\ndef text := "native_decide"\n',
  'physproof/PhysProof/QuantumInfo/A.lean': '/-! A — Information. -/\n',
  'physproof/PhysProof/QuantumInfo/B/C.lean': '/-! C — Information. -/\n',
  'physproof/PhysProof/Validation/RootGates.lean': `/-! Gates — All gates. -/
#lint only one two three in PhysProof
/--
error: -- Found 21 errors in 4321 declarations (plus 5 automatically generated ones) in PhysProof with 1 linters

/- The \`unusedPhysicsHyp\` linter reports:
UNUSED. -/
-/
#guard_msgs in
#lint only unusedPhysicsHyp in PhysProof
#lint only unusedPhysicsDataBinder in PhysProof
assert_axiom_retired "a"
assert_axiom_retired "b"
assert_axiom_retired "a"
`,
  'physproof/PhysProof/Validation/PermanentSorryRegistry.lean': '/-! Registry — Open problems. -/\nmeta def permanentSorryModules : List Lean.Name := [\n  `PhysProof.Stone,\n  `PhysProof.Nd.A,\n  `PhysProof.Nd.B\n]\n',
  'physproof/PhysProof/Axioms/AxiomLists.lean': `/-! Axioms — Lists. -/
def mathlibDebtItems : List String := ["a", "b", "c"]
def retiredMathlibDebtItems : List String := ["c"]
def frontierResearchItems : List String := ["d", "e", "f", "g"]
def retiredFrontierResearchItems : List String := ["g"]
def unlistedLiveAxiomItems : List String := ["h"]
`,
  'physproof/PhysProof/Targets/NeuralControl/DuffingCert/Assembly.lean': '/-! Assembly — Cells. -/\ntheorem duffing_cert_leaf_count : cells.length = 88 := by decide\n',
  'physproof/vendor/lib/A.lean': '-- sorry, no axiom\naxiom one : True\naxiom two : True\ntheorem x : True := sorry\n',
  'physproof/vendor/lib/B.lean': 'def b := `sorry\ntheorem x : True := sorry\ntheorem y : True := by sorry\n',
  'physproof/TRUST.md': contract(
    ['forbidden_escape_hatches', 'root_linters', 'unused_physics_hyp', 'vendored_axioms', 'vendored_sorrys', 'sorry_in_defs', 'permanent_sorry_registry_valid'],
    { pinned_sha: 'old', toolchain: 'old', mathlib_rev: 'old', lean_files: 0, native_decide_files: 0, bv_decide_hits: 0, root_linters: 0, live_project_axioms: 0, retired_axioms: 0, permanent_sorry_modules: 0, physproof_closures: 0 }
  ),

  'system/lean-toolchain': 'leanprover/lean4:v9.8.7\n',
  'system/isa/lakefile.toml': 'name = "PhysProofISA"\n',
  'system/isa/A.lean': 'theorem a : True := by bv_decide\ntheorem b : True := by native_decide\nunsafe def c := 1\n',
  'system/os/lakefile.toml': '[[require]]\nname = "PhysProofISA"\npath = "../isa"\n',
  'system/silicon/lakefile.toml': '[[require]]\nname = "PhysProofISA"\npath = "../isa"\n',
  'system/integration/lakefile.toml': '[[require]]\nname = "PhysProofOS"\npath = "../os"\n[[require]]\nname = "mathlib"\nscope = "leanprover-community"\n',
  'system/silicon/PhysProofSoC/SiliconScopeLedger.lean': 'def claim := "boots all ROMs (31 interactive Wasm ROMs / 32 ledger ROMs / 33 QEMU boot images)"\ntheorem ledger_count_exact : v01Ledger.length = 34 := by decide\n',
  'system/silicon/PhysProofSoC/Cmos0.lean': 'theorem a := h\nprivate theorem b := h\n-- a theorem\n',
  'system/silicon/PhysProofSoC/CmosBridge.lean': 'theorem a := h\ntheorem b := h\ntheorem c := h\n',
  'system/silicon/PhysProofSoC/CmosMutants0.lean': 'theorem mutantC1_a_killed : True := h\ntheorem mutantC2_b_killed\ntheorem mutantC2_c_killed (n : Nat) :\ntheorem helper := h\n',
  'system/silicon/PhysProofSoC/Lrat0.lean': 'theorem mutantL1_a_killed :\n',
  'system/os/scripts/boot_roms.py': 'ROMS = {\n    "boot_a": "OK",\n    "boot_b": "OK",\n    "boot_c": "IPC_OK",\n    "boot_d": "OK",\n}\n',
  'system/metal/verifier.rs': items(45, () => 'code\n'),
  // Like the real counter, this one says 0 if there is nothing to count.
  'system/scripts/check_trust_surface.py': `def scan_metal_tcb_boundary(root):
    crates = list((root / "metal").glob("*.rs"))
    return len(crates), sum(len(p.read_text().split()) for p in crates), []
`,
  // The site knows no way to measure the last limit.
  'system/TRUST.md': contract(
    ['forbidden_escape_hatches', ['bv_decide_total', '<=', 400], 'silicon_scope_entries', 'hardware_mutants_killed', ['metal_tcb_verifier_sloc', '<', 46], 'a_limit_from_tomorrow'],
    { pinned_sha: 'old', toolchain: 'old', bv_decide_hits: 0, qemu_roms: 0, verified_closures: 0 }
  ),

  'live/package.json': '{"version": "1.2.3"}',
  'live/public/data/meta.json': '{"toolchain": "leanprover/lean4:v9.8.7", "trust_contracts": {"repos": {"system": {"live_actuals": {"lean_files": 999}}, "forge": {"live_actuals": {"docs_count": 999}}}}}',
  'live/public/data/proofs.json': JSON.stringify({ proofs: PROOFS.map((key) => ({ key, decl: `the.${key}`, gz_bytes: 1, raw_bytes: 2, summary: '3 cone decls' })) }),
  'live/public/data/proof-checks.json': '{"checkers": {}, "files": {}}',
  'live/public/data/lab.json': '{"proof": {"decls_checked": 3}}',
  'live/public/data/lab-omnibus.json': '{}',
  'live/public/data/citation-lock.json': '{}',
  'live/public/data/soc.json': '{"mutant_kill_feed": {"killed_count": 41, "total_count": 42}}',
  'live/public/data/lean-os.json': '{"roms": {"a": {}, "b": {}, "c": {}}}',
  'live/public/docs_data.js': "export const TRUST_CONTRACTS = [\n  { repo: 'live', path: 'TRUST.md' },\n];\nexport const PANEL_DOCS = {\n  a: [{ repo: 'live', path: 'docs/a.md' }, { repo: 'forge', path: 'docs/b.md' }],\n  b: [{ repo: 'live', path: 'docs/A.md' }],\n};\n",
  'live/public/glossary_data.js': `export const GLOSSARY_ENTRIES = [\n${items(5, (i) => `  G('t${i}', {}),\n`)}];\n`,
  'live/public/index.html': '<script type="application/ld+json">{}</script>\n<script src="/a.js"></script>\n<script>one()</script>\n<script type="module">two()</script>\n',
  'live/public/a.wasm': 'a',
  'live/public/b.wasm': 'b',
  'live/src/edge.wasm': 'c',
  'live/src/agent_interop.ts': `export const MCP_TOOLS = [\n${items(6, (i) => `  {\n    name: 'physproof_t${i}',\n  },\n`)}] as const;\nexport const MCP_RESOURCES = [\n${items(7, (i) => `  { uri: 'physproof://r${i}' },\n`)}] as const;\n`,
  'live/src/source_registry.ts': `export const SOURCE_REPO_SPECS = [\n${items(8, (i) => `  {\n    id: 'r${i}',\n  },\n`)}];\n`,
  'live/notes.txt': 'written in C:\\Use' + 'rs\\somebody\\notes and C:\\Use' + 'rs\\nobody\\notes',
  'live/crates/physproof-kernel/Cargo.lock': '[[package]]\nname = "nanoda_lib"\nversion = "5.6.7"\n',
  'live/tests/universal_source_links_glossary.test.mjs': 'ok(appJs.length <= 1_001, "");\nok(appCss.length <= 1_002, "");\nok(tipsBytes.length <= 1_003, "");\n',
  'live/tests/trust_proxy_docs_glossary.test.mjs': 'ok(matchBr11 <= 1004, "");\n',
  'live/TRUST.md': contract(
    ['forbidden_escape_hatches', 'mcp_tools', 'privacy_scan_findings', 'cold_boot_inline_scripts'],
    { pinned_sha: 'old', nanoda_lib_version: 'old', wasm_cores: 0, docs_indexed: 0, app_js_cap_bytes: 0, app_css_cap_bytes: 0, tips_wasm_cap_bytes: 0, glossary_match_br11_cap_bytes: 0 }
  ),

  'forge/pyproject.toml': '[project]\nrequires-python = ">=9.8"\ndependencies = []\n',
  'forge/forge/sim_ledger.py': 'KERNEL_AUTHORITY: int = 7\n',
  'forge/guards/guard_mutation.py': '\ufeffclass GuardMutant(Base): pass\nMUTANTS = [\n    GuardMutant("a"),\n    GuardMutant("b"),\n]\n',
  'forge/campaigns/nightly_orchestrator.py': 'AUTONOMOUS_RSI_DEFAULT_ENABLED: bool = True\n',
  // This loader refuses the planted error, but for another reason, so it has not recognised it.
  'forge/campaigns/c4_jax_cosmology.py': 'def make_planted_desi_z233_transpose_mutant(): return []\ndef load_typed_desi_bao_vector(rows): raise ValueError("c4_bao_length_mismatch")\n',
  'forge/docs/a.md': 'a',
  'forge/docs/research/b.md': 'b',
  'forge/TRUST.md': contract(['kernel_authority', 'guard_mutants_killed', 'copyleft_runtime_deps'], { pinned_sha: 'old', core_runtime: 'old', guard_mutants_killed: 0, planted_z233_transpose_mutant_rejected: 'old', duffing_certified_cells: 0 }),
};

/** Runs a copy of the site's scripts in the made-up physproof-live, so that they also find its files there. */
async function siteDataOf(t, changes = {}, ...options) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pp-extract-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const dir = path.join(tmp, 'dist'); // the privacy scan skips folders of this name, but only inside a checkout
  const heads = writeRepos(dir, { ...SITE_FILES, ...changes });
  fs.cpSync(path.join(ROOT, 'scripts'), path.join(dir, 'live/scripts'), { recursive: true, filter: (name) => !name.includes('__pycache__') });
  const hygiene = path.join(dir, 'live/scripts/check_lean_hygiene.py');
  const noLimits = 'NATIVE_DECIDE_PINNED_COUNTS: dict[str, int] = {}';
  fs.writeFileSync(hygiene, fs.readFileSync(hygiene, 'utf8').replace(noLimits, 'NATIVE_DECIDE_PINNED_COUNTS = {"PhysProof/Nd/A.lean": 2, "PhysProof/Nd/B.lean": 7}'));
  const repos = ['physproof', 'system', 'forge'].flatMap((repo) => [`--${repo}-dir`, path.join(dir, repo)]);
  const { ok, text } = await run(path.join(dir, 'live/scripts/extract_physproof.py'), ...repos, '--out-dir', path.join(dir, 'out'), ...options);
  const meta = path.join(dir, 'out/meta.json');
  const contractOf = (repo) => fs.readFileSync(path.join(dir, repo, 'TRUST.md'), 'utf8');
  return { ok, text, heads, meta: fs.existsSync(meta) && JSON.parse(fs.readFileSync(meta, 'utf8')), metaFile: meta, contractOf };
}

const actualsOf = (meta) => Object.fromEntries(Object.entries(meta.trust_contracts.repos).map(([repo, { live_actuals }]) => [repo, live_actuals]));

const ACTUALS = {
  physproof: {
    lean_files: 11, audited_decls: 4321, unused_physics_hyp: 21, forbidden_escape_hatches: 2, native_decide_hits: 4, native_decide_ceiling: 9,
    bv_decide_total: 1, root_linters: 5, vendored_axioms: 2, vendored_sorrys: 3, physproof_closures: 3, quantum_info_cleanroom_files: 2,
  },
  system: {
    lean_files: 6, forbidden_escape_hatches: 1, native_decide_hits: 1, native_decide_ceiling: 1, bv_decide_total: 1, silicon_scope_entries: 34,
    hardware_mutants_killed: 43, rtl_mutants_killed: 41, cmos_mutants_killed: 2, cmos0_theorems: 2, cmos_mutants_theorems: 4,
    cmos_bridge_theorems: 3, system_closures: 3, verified_closures: 6, zero_mathlib_core: false, metal_tcb_verifier_sloc: 45, wasm_roms: 3, ledger_roms: 32,
    qemu_roms: 4,
  },
  live: {
    forbidden_escape_hatches: 3, verified_closures: 6, wasm_cores: 3, allowlisted_source_repos: 8, mcp_tools: 6, mcp_resources: 7,
    docs_indexed: 3, glossary_terms: 5, privacy_scan_findings: 2, cold_boot_inline_scripts: 2,
  },
  forge: {
    kernel_authority: 7, guard_mutants_killed: 2, planted_z233_transpose_mutant_rejected: false, autonomous_rsi_default_enabled: true,
    copyleft_runtime_deps: 0, docs_count: 2,
  },
};

test('extract_physproof.py: every figure about the four repositories is counted in their files', async (t) => {
  const { ok, text, meta } = await siteDataOf(t);
  assert.ok(ok, text);
  assert.deepEqual(actualsOf(meta), ACTUALS);
  assert.equal(meta.stats.native_decide_modules, 2, 'a module that only names the tactic does not use it');

  const aboveZero = (counts) => Object.fromEntries(Object.entries(counts).filter(([key, value]) => value !== 0 && key !== 'trust_url'));
  assert.deepEqual(aboveZero(meta.trust_surface.physproof), {
    lean_files: 11, extern: 1, bv_decide: 1, forbidden_total: 2, native_decide_hits: 4, native_decide_files: 2, native_decide_ceiling: 9,
    unused_physics_hyp: 21, audited_decls: 4321,
  });
  assert.deepEqual(aboveZero(meta.trust_surface.system), {
    scanned: true, lean_files: 6, unsafe: 1, bv_decide: 1, bv_decide_ceiling: 400, forbidden_total: 1, native_decide_hits: 1, native_decide_files: 1,
    zero_mathlib_core: false,
  });
});

/** What can stand on the same line before a declaration's keyword, and lines that only look like a declaration. */
const SPELLINGS = `/-! Spellings — theorem in_the_title : True -/
theorem plain : True := h
@[simp] theorem with_an_attribute : True := h
@[aesop safe (rule_sets := [Foo])] lemma with_nested_brackets : True := h
@[simp]
theorem below_its_attribute : True := h
public theorem exported : True := h
@[simp, norm_num] protected nonrec theorem with_all_of_it : True := h
omit [DecidableEq d] in private theorem after_a_command : True := h
theorem σx_squared : True := h
@[expose] public noncomputable def a_definition := 1
@[reducible] public instance : Inhabited Nat := ⟨0⟩
scoped instance named : Inhabited Nat := ⟨0⟩
public meta def for_programs := 1
private opaque hidden : Nat
structure Box where
class Boxed where
inductive Kind
abbrev Short := Nat
/-- theorem in_a_doc_comment : True -/
/- The next line is no
theorem (it is part of this comment). -/
-- theorem in_a_line_comment : True
attribute [local instance 100] named
deriving instance Repr for Box
axiom assumed : True
`;
const WRITTEN = { theorems: 8, decls: 17 };

test('every written theorem is counted: in the list of modules, among the vendored ones and in the source viewer', async (t) => {
  const totalsOf = ({ ok, text, metaFile }) => {
    assert.ok(ok, text);
    return ['physproof.bin', 'vendor.bin'].map((name) => {
      const header = fs.readFileSync(path.join(path.dirname(metaFile), name));
      return { theorems: header.readUInt32LE(60), decls: header.readUInt32LE(20) };
    });
  };
  const added = { 'physproof/PhysProof/Spellings.lean': SPELLINGS, 'physproof/vendor/lib/Spellings.lean': SPELLINGS };
  const [before, after] = await Promise.all([siteDataOf(t), siteDataOf(t, added)]);
  const [old, now] = [totalsOf(before), totalsOf(after)];
  for (const i of [0, 1]) {
    assert.deepEqual({ theorems: now[i].theorems - old[i].theorems, decls: now[i].decls - old[i].decls }, WRITTEN);
  }
  assert.equal(after.meta.stats.total_theorems, now[0].theorems);

  const { lint, outline } = analyzeLeanSource(SPELLINGS);
  assert.deepEqual({ theorems: lint.theorems, decls: lint.decls }, WRITTEN);
  assert.deepEqual(lint.axioms.map(({ name }) => name), ['assumed']);
  const names = outline.map(({ name }) => name);
  assert.equal(names.length, WRITTEN.decls, 'all but the unnamed instance, and the axiom');
  assert.ok(names.includes('σx_squared') && names.includes('after_a_command'), names.join());
});

test('extract_physproof.py: a figure without its source is left out, and Gate 15 says so', async (t) => {
  const gone = (...names) => Object.fromEntries(Object.keys(SITE_FILES).filter((name) => names.some((start) => name.startsWith(start))).map((name) => [name, null]));
  const without = (name, text) => ({ [name]: SITE_FILES[name].replaceAll(text, '') });
  const SILICON = 'system/silicon/PhysProofSoC';
  const cases = [
    [without('physproof/PhysProof/Validation/RootGates.lean', '#lint only'), 'physproof', 'root_linters'],
    [without('physproof/PhysProof/Validation/RootGates.lean', 'Found'), 'physproof', 'audited_decls', 'unused_physics_hyp'],
    [gone('physproof/vendor/'), 'physproof', 'vendored_axioms', 'vendored_sorrys'],
    [gone('physproof/PhysProof/QuantumInfo/'), 'physproof', 'quantum_info_cleanroom_files'],
    [without(`${SILICON}/SiliconScopeLedger.lean`, 'ledger_count_exact'), 'system', 'silicon_scope_entries'],
    [without(`${SILICON}/SiliconScopeLedger.lean`, ' ledger ROMs'), 'system', 'ledger_roms'],
    [gone('live/public/data/soc.json'), 'system', 'hardware_mutants_killed', 'rtl_mutants_killed'],
    [{ 'live/public/data/soc.json': '{}' }, 'system', 'hardware_mutants_killed', 'rtl_mutants_killed'],
    [without(`${SILICON}/CmosMutants0.lean`, '_killed'), 'system', 'hardware_mutants_killed', 'cmos_mutants_killed'],
    [gone(`${SILICON}/Cmos0.lean`), 'system', 'cmos0_theorems'],
    [gone(`${SILICON}/CmosBridge.lean`), 'system', 'cmos_bridge_theorems'],
    [gone('system/isa/lakefile.toml'), 'system', 'zero_mathlib_core'],
    [gone('system/metal/'), 'system', 'metal_tcb_verifier_sloc'],
    [gone('system/scripts/'), 'system', 'metal_tcb_verifier_sloc'],
    [gone('live/public/data/lean-os.json'), 'system', 'wasm_roms'],
    [gone('system/os/scripts/'), 'system', 'qemu_roms'],
    [gone('live/src/source_registry.ts'), 'live', 'allowlisted_source_repos'],
    [gone('live/public/index.html'), 'live', 'cold_boot_inline_scripts'],
    [gone('forge/forge/'), 'forge', 'kernel_authority'],
    [without('forge/guards/guard_mutation.py', 'GuardMutant("'), 'forge', 'guard_mutants_killed'],
    [gone('forge/campaigns/c4_jax_cosmology.py'), 'forge', 'planted_z233_transpose_mutant_rejected'],
    [gone('forge/campaigns/nightly_orchestrator.py'), 'forge', 'autonomous_rsi_default_enabled'],
    [{ 'forge/pyproject.toml': '[project]\ndependencies = ["unknown-licence"]\n' }, 'forge', 'copyleft_runtime_deps'],
    [gone('forge/docs/'), 'forge', 'docs_count'],
  ];
  await forEach(cases, async ([changes, repo, ...lost]) => {
    const { ok, text, meta, metaFile } = await siteDataOf(t, changes);
    assert.ok(ok, text);
    const expected = structuredClone(ACTUALS);
    for (const name of lost) delete expected[repo][name];
    for (const name of ['physproof', 'system']) expected[name].lean_files = meta.trust_contracts.repos[name].live_actuals.lean_files;
    assert.deepEqual(actualsOf(meta), expected, `without ${lost}`);

    const limits = meta.trust_contracts.repos[repo].ratchets.map(({ key }) => key);
    const gate = 'import json, sys; sys.path.insert(0, sys.argv[1]); import gate15_trust_parity as g; print("\\n".join(g.verify_trust_contracts_dict(json.load(open(sys.argv[2]))["trust_contracts"], {})))';
    const report = execFileSync('python3', ['-B', '-c', gate, path.join(ROOT, 'scripts'), metaFile], { encoding: 'utf8' });
    assert.deepEqual(
      [...report.matchAll(/(\w+\.\w+) was not measured/g)].map(([, name]) => name),
      limits.filter((key) => lost.includes(key)).map((key) => `${repo}.${key}`)
    );
  });

  // Without a whole repository there is no contract for it and no scan, and nothing comes from the previous meta.json.
  const { system, forge, ...others } = structuredClone(ACTUALS);
  delete others.live.forbidden_escape_hatches;
  const { ok, text, meta } = await siteDataOf(t, gone('system/', 'forge/'));
  assert.ok(ok, text);
  assert.deepEqual(actualsOf(meta), others);
  assert.deepEqual(Object.keys(meta.trust_surface.system), ['scanned', 'trust_url']);
  assert.equal(meta.trust_surface.system.scanned, false);
});

test('extract_physproof.py: a damaged file that is carried over stops the run', async (t) => {
  const broken = { 'live/public/data/epistemic_manifest.json': 'epistemic_manifest.json', 'live/public/data/dossier-core.json': 'dossier-core.json', 'live/dossiers/A.json': 'A.json' };
  await forEach(Object.entries(broken), async ([file, name]) => {
    const { ok, text } = await siteDataOf(t, { [file]: '{"modules": {' });
    assert.ok(!ok && text.includes(name), `${name} is not named in: ${text}`);
  });
});

test('gate15 reads the links of the glossary, so a target that does not exist is caught', () => {
  const read = 'import json, sys; sys.path.insert(0, sys.argv[1]); import gate15_trust_parity as g; print(json.dumps(g._extract_js_glossary_entries(open(sys.argv[2], encoding="utf-8").read())))';
  const entries = JSON.parse(
    execFileSync('python3', ['-B', '-c', read, path.join(ROOT, 'scripts'), path.join(ROOT, 'public', 'glossary_data.js')], { encoding: 'utf8' })
  );
  const found = new Map(entries.map((entry) => [entry.id, entry]));
  assert.deepEqual(entries.map(({ id }) => id), GLOSSARY_ENTRIES.map(({ id }) => id));
  for (const { id, sources, docs, prereqs, next } of GLOSSARY_ENTRIES) {
    const entry = found.get(id);
    const targets = new Set(entry.sources.map(({ target }) => target));
    const paths = new Set(entry.docs.map((doc) => doc.path));
    assert.ok(sources.every(({ target }) => targets.has(target)), `${id}: a source is missing`);
    assert.ok(docs.every((doc) => paths.has(doc.path)), `${id}: a document is missing`);
    assert.deepEqual([entry.prereqs, entry.next], [prereqs, next], id);
  }
});

test('extract_physproof.py --stamp-trust: only the values in the tables change, and all of them or none', async (t) => {
  const { ok, text, heads, contractOf } = await siteDataOf(t, {}, '--stamp-trust');
  assert.ok(ok, text);
  const toolchain = 'leanprover/lean4:v9.8.7';
  const stamped = {
    physproof: {
      pinned_sha: heads.physproof, toolchain, mathlib_rev: 'feedbeef', lean_files: 11, native_decide_files: 2, bv_decide_hits: 1, root_linters: 5,
      live_project_axioms: 6, retired_axioms: 2, permanent_sorry_modules: 3, physproof_closures: 3,
    },
    system: { pinned_sha: heads.system, toolchain, bv_decide_hits: 1, qemu_roms: 4, verified_closures: 6 },
    live: {
      pinned_sha: heads.live, nanoda_lib_version: '5.6.7', wasm_cores: 3, docs_indexed: 3, app_js_cap_bytes: 1001, app_css_cap_bytes: 1002,
      tips_wasm_cap_bytes: 1003, glossary_match_br11_cap_bytes: 1004,
    },
    forge: {
      pinned_sha: heads.forge, core_runtime: 'Python >= 9.8 stdlib (0 third-party deps)', guard_mutants_killed: 2,
      planted_z233_transpose_mutant_rejected: false, duffing_certified_cells: 88,
    },
  };
  for (const [repo, pins] of Object.entries(stamped)) {
    const before = SITE_FILES[`${repo}/TRUST.md`];
    const limits = before.slice(0, before.indexOf('| Pin Key'));
    const table = contract([], pins, (value) => `\`${value}/${value}\` killed, \`3\` \`PhysProof\` + \`3\` \`system\``);
    assert.equal(contractOf(repo), limits + table.split(/(?=\| Pin Key)/)[1], repo);
  }

  const unknown = SITE_FILES['forge/TRUST.md'].replace('core_runtime', 'typed_by_hand');
  const refused = await siteDataOf(t, { 'forge/TRUST.md': unknown }, '--stamp-trust');
  assert.ok(!refused.ok);
  assert.match(refused.text, /No TRUST\.md was changed: nothing measures the pin typed_by_hand of forge/);
  for (const repo of ['physproof', 'system', 'live']) assert.equal(refused.contractOf(repo), SITE_FILES[`${repo}/TRUST.md`]);
});

test('extract_physproof.py: the certificate counts what each checker says about the listed proofs, and does not guess', async (t) => {
  const [nanoda, conRon, conLeche] = ['nanoda_lib_hardened', 'con_ron_verified', 'con_leche_verified'];
  const [all, noConRon, noConLeche, replaced, renamed] = PROOFS; // the last one was never checked
  const result = (key, ...changes) => ({ decl: `the.${key}`, [nanoda]: 'pass', [conRon]: 'pass', [conLeche]: 'pass', ...Object.assign({}, ...changes) });
  const record = {
    checkers: { [nanoda]: `kernel.wasm sha256:${createHash('sha256').update('a checker').digest('hex')}` },
    files: {
      [all]: result(all),
      [noConRon]: result(noConRon, { [conRon]: 'declined' }),
      [noConLeche]: result(noConLeche, { [conLeche]: 'rejected_or_err' }),
      [replaced]: { decl: `the.${replaced}`, [nanoda]: 'pass' },
      [renamed]: result(renamed, { decl: 'the.name.before' }),
      unlisted: result('unlisted'),
    },
  };
  const resultsWith = async (changes) => {
    const { ok, text, metaFile } = await siteDataOf(t, { 'live/public/kernel.wasm': 'a checker', 'live/public/data/proof-checks.json': JSON.stringify(record), ...changes });
    assert.ok(ok, text);
    return JSON.parse(fs.readFileSync(path.join(path.dirname(metaFile), 'epistemic_manifest.json'), 'utf8')).predicate.epistemic.arena_quorum;
  };
  const counts = {
    [nanoda]: { pass: 4, total: 6, declined: 0, rejected_or_err: 0, not_checked: 2 },
    [conRon]: { pass: 2, total: 6, declined: 1, rejected_or_err: 0, not_checked: 3 },
    [conLeche]: { pass: 2, total: 6, declined: 0, rejected_or_err: 1, not_checked: 3 },
  };
  assert.deepEqual(await resultsWith({}), counts);
  // The certificate names the build of kernel.wasm that it is about.
  const rebuilt = { pass: 0, total: 6, declined: 0, rejected_or_err: 0, not_checked: 6 };
  assert.deepEqual(await resultsWith({ 'live/public/kernel.wasm': 'another build' }), { ...counts, [nanoda]: rebuilt });

  await forEach([[null, 'SourceMissing'], ['not JSON', 'Expecting value'], ['{"checkers": {}}', "'files'"]], async ([content, reason]) => {
    const { ok, text } = await siteDataOf(t, { 'live/public/data/proof-checks.json': content });
    assert.ok(!ok && text.includes("proof-checks.json can't be used") && text.includes(reason), text);
  });
});
