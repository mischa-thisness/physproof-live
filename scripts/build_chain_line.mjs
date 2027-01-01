// Writes the line INFORMATION TO GRAVITY on the index from public/data/lab-chain.json: one mark per link of the main road,
// each with its own rollover, and the count of each status. With --check it only compares.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const PAGE = path.join(ROOT, 'public', 'index.html');
const DATA = path.join(ROOT, 'public', 'data', 'lab-chain.json');
const LINE = /[ \t]*<a id="chain-line"[\s\S]*?<\/a>/;

/** Name of each status, and the tone of its rollover. */
const KINDS = {
  proved: ['PROVED', 'pure'],
  compiled: ['COMPILED', 'neutral'],
  special: ['SPECIAL CASE', 'pure'],
  literature: ['LITERATURE', 'live'],
  assumed: ['ASSUMED', 'sorry'],
  conjecture: ['CONJECTURE', 'pillar'],
  missing: ['MISSING', 'ax'],
};

const attr = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');

/** The technical line of each link after its claim, written for this status. A link that changes its status needs a new one. */
const NOTES = {
  L01: ['special', '`levelTheory_ball_isomorphic_to_qubit_mState`, `closure_table_eq_twoQubit_or_partialTranspose`: one yes-or-no system, and pairs up to a mirror image, if their states form a ball. Larger systems: papers by Hardy 2001, Chiribella, D’Ariano and Perinotti 2011, Masanes and Müller 2011.'],
  L02: ['special', '`busch_born_rule`, `gleason_born_rule`, `busch_sigma_additive_iff_traceClass_density`: finite or separable systems. Assumed: chances add up and depend on the outcome alone. With two levels Gleason’s version is false. Tested by three-path interference.'],
  L03: ['proved', '`Sᵥₙ_strong_subadditivity`, `qRelativeEnt_DPI`, `qRelativeEnt_joint_convexity`. Finite dimension only.'],
  L06: ['proved', '`first_law_of_entanglement`: a curve of matrices through the Gibbs state, S and ⟨H⟩ differentiable there. Not yet for a region of a field (L08).'],
  L07: ['assumed', 'Spacetime is an input, flat 4D by definition. On it the free scalar field is proved (`hierarchy_osAxioms`); an interacting theory is an axiom.'],
  L08: ['special', '`wedge_coherent_arakiRelativeEntropy`: relative entropy finite for coherent states on a wedge, free field with mass, flat 4D. `freeScalar_doubleCone_no_density_matrix`: a bounded region has no density matrix. Not proved: that the entropy itself is infinite, that differences are finite. Papers: Casini 2008; Casini and Huerta 2022.'],
  L09: ['special', '`rindler_unruh_kms_temperature`, `bisognano_wichmann_modular_flow`: free scalar field, mass above 0, flat 4D. No interacting field, no curved spacetime. A detector only with its rate equation put in. No direct observation is generally accepted.'],
  L10: ['assumed', 'Demanded at every point, in nine null directions with independent squares; the rest then follow (proved). Newton’s constant enters the chain here and nowhere else. No theorem ties A/4 to an entropy of states. The number alone is not a separate assumption: this rule, conserved energy and dust as the only matter give it, by weighing dust.'],
  L14: ['proved', '`clausius_iff`, with focusing from the metric (`raychaudhuri_equation`). Smooth 4D metric, one coordinate patch. The physics sits in L09 and L10.'],
  L15: ['proved', '`null_determines_tensor`, `null_quadratic_form_proportional`: linear algebra at one point, 4D, signature (−,+,+,+).'],
  L19: ['special', '`diffeo_invariant_matter_conservation`: classical matter whose action does not depend on coordinates. For quantum fields on a curved spacetime it is still an input, as in Jacobson’s paper. It can’t be dropped: Einstein’s equation holds exactly when this and the heat rule (L10) both hold.'],
  L16: ['proved', '`contracted_bianchi`, `einstein_equation_newton_constant`. Connected coordinate patch, 4D. Λ stays a free constant.'],
  L17: ['special', '`schwarzschild_solves_vacuum_einstein`, `birkhoff_theorem_of_einstein_vacuum`: empty space outside a round mass, Λ = 0. β = γ = 1 from light and orbits, weak waves at c. Not covered: sources, mergers. Measured: γ = 1 + (2.1 ± 2.3)·10⁻⁵ (Cassini).'],
  L18: ['missing', 'No candidate on this road. Without such a number no experiment can favour it over general relativity.'],
};

export function technical(l) {
  const [status, note] = NOTES[l.id] ?? [];
  if (status !== l.status) throw new Error(`${l.id} is ${l.status}, but its note in scripts/build_chain_line.mjs is written for ${status}`);
  return `\`${l.claim.replace(/\s+/g, ' ')}\` ${note}`;
}

export function chainLine(map) {
  const link = new Map(map.links.map((l) => [l.id, l]));
  const road = map.road.main.map((id) => link.get(id));
  const marks = road.map((l) => {
    const [name, tone] = KINDS[l.status];
    return `          <i data-s="${l.status}" data-l="${l.id}" data-tip-title="${attr(`${l.id} · ${l.a} → ${l.b}`)}" data-tip-tag="${name}" data-tip-tone="${tone}" data-tip="${attr(technical(l))}&#30;${attr(l.plain)}"></i>`;
  });
  const counts = [...new Set(['proved', ...road.map((l) => l.status)])].map((kind) => {
    const n = road.filter((l) => l.status === kind).length;
    return `<span data-s="${kind}">${n} ${kind === 'proved' ? `OF ${road.length} ` : ''}${KINDS[kind][0]}</span>`;
  });
  return [
    `      <a id="chain-line" class="chain-line" href="#lab/chain" data-tip-title="From information to gravity" data-tip-tag="LAB" data-tip="${road.length} links from operational axioms to Einstein’s equation and beyond, each with its status.&#30;How far does the road from rules about information to gravity carry? Every step is marked for what it is: proved, proved for a special case, taken from papers, assumed or missing. Point at one line to see which step it is.">`,
    '        <span class="cl-t">INFORMATION TO GRAVITY</span>',
    '        <span class="cl-road" aria-hidden="true">',
    ...marks,
    '        </span>',
    `        <span class="cl-n">${counts.join('')}</span>`,
    '      </a>',
  ].join('\n');
}

if (import.meta.filename === process.argv[1]) {
  const page = fs.readFileSync(PAGE, 'utf8');
  const next = page.replace(LINE, () => chainLine(JSON.parse(fs.readFileSync(DATA, 'utf8'))));
  if (next !== page) {
    if (process.argv.includes('--check')) {
      console.error('The line INFORMATION TO GRAVITY in public/index.html is out of date: npm run sync:copy');
      process.exit(1);
    }
    fs.writeFileSync(PAGE, next);
  }
}
