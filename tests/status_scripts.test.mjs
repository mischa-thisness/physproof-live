// The scripts that write the status files must take every figure from its source. These tests run them on small made-up
// repositories, in which every number differs from the real one, and compare the whole result. So a figure that is typed
// into a script, or stands in for a missing one, shows up as a difference.
import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const released = (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data', name), 'utf8'));

/** Writes `files` (path → text) as git repositories, one for each top folder. */
function writeRepos(dir, files) {
  for (const [name, text] of Object.entries(files)) {
    if (text === null) continue;
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  const git = (repo, ...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-C', path.join(dir, repo), ...args], { encoding: 'utf8' }).trim();
  const heads = {};
  for (const repo of new Set(Object.keys(files).map((name) => name.split('/')[0]))) {
    git(repo, 'init', '-q');
    git(repo, 'add', '.');
    git(repo, 'commit', '-q', '-m', 'files');
    heads[repo] = git(repo, 'rev-parse', 'HEAD');
  }
  return heads;
}

const run = (script, ...args) =>
  new Promise((resolve) => {
    execFile('python3', [path.join(ROOT, 'scripts', script), ...args], { env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } }, (err, stdout, stderr) =>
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
  'forge/campaigns/axiom_burndown_sim.py': program({
    schema: 'frontier', protected_permanent_count: 36, excluded_protected_sorry_hits: 37, open_sorry_count: 38,
    live_axiom_count: 39, total_frontier_count: 40, stratified_split: { evolve_count: 41, held_out_count: 42 },
  }),
  'forge/campaigns/crsi_sim_bakeoff.py': `${program({ schema: 'canary', structural_parity_count: 43, held_out_checked: 44 })}sys.exit(1)\n`,
  'forge/campaigns/pqc_superopt_swarm.py': program({
    kernels: [{ verified: true }, { verified: true }, { verified: false }],
    system_sim_transfer: {
      schema: 'system-sim', source_isa: 'A', target_isas: ['B'], transfer_verified_kernels: 45, transferred_ledger_sha256: 'transferred',
      pqc_mutants_killed: 46, pqc_mutants_total: 47, wasm_bytes_delta: 0,
      repair_churn_gate: { repair_churn_ratio: 0.48, max_repair_churn_ratio: 0.49, rtl_killed: 11, cmos_killed: 6, forged_lrat_killed: 6 },
    },
  }),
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
        live_axiom_count: 39, total_frontier_count: 40, evolve_count: 41, held_out_count: 42,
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
  assert.deepEqual([guards, campaigns, control, wave2, core].map((modules) => modules.length), [2, 4, 0, 0, 6]);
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
      guard_modules: 2, campaign_modules: 4, control_modules: 0, wave2_modules: 0, forge_modules: 6, test_files: 1, test_cases: 2,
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
