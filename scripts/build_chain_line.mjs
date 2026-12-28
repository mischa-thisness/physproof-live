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
  L01: ['literature', 'Derived on paper by Hardy 2001, Chiribella, D’Ariano and Perinotti 2011, and Masanes and Müller 2011. No Lean proof: a state enters as the definition `MState d`, a d×d density matrix.'],
  L02: ['special', '`busch_born_rule`, `gleason_born_rule`: finite dimension only. Assumed: chances add up and depend on the outcome alone. With two levels Gleason’s version is false (`gleason_fails_dim_two`). Tested by three-path interference.'],
  L03: ['proved', '`Sᵥₙ_strong_subadditivity`, `qRelativeEnt_DPI`, `qRelativeEnt_joint_convexity`. Finite dimension only.'],
  L06: ['proved', '`first_law_of_entanglement`: a curve of matrices through the Gibbs state, S and ⟨H⟩ differentiable there. Not yet for a region of a field (L08).'],
  L07: ['assumed', 'Spacetime is an input, flat 4D by definition. On it the free scalar field is proved (`hierarchy_osAxioms`); an interacting theory is an axiom.'],
  L08: ['literature', 'Casini 2008; Casini and Huerta 2022. Lean has Araki’s relative entropy for faithful states and the algebra of a wedge, but no entropy worked out for a region of the field.'],
  L09: ['special', '`rindler_unruh_kms_temperature`, `bisognano_wichmann_modular_flow`: free scalar field, mass above 0, flat 4D. No massless or interacting field, no curved spacetime, no detector. No direct observation is generally accepted.'],
  L10: ['assumed', 'Demanded at every point and in every null direction. Newton’s constant enters the chain here and nowhere else. No theorem ties A/4 to an entropy of states.'],
  L14: ['proved', '`clausius_iff`, with focusing from the metric (`raychaudhuri_equation`). Smooth 4D metric, one coordinate patch. The physics sits in L09 and L10.'],
  L15: ['proved', '`null_determines_tensor`, `null_quadratic_form_proportional`: linear algebra at one point, 4D, signature (−,+,+,+).'],
  L19: ['assumed', 'Einstein’s equation holds exactly when this and the heat rule (L10) both hold, so it can’t be dropped. Jacobson assumes it too.'],
  L16: ['proved', '`contracted_bianchi`, `einstein_equation_newton_constant`. Connected coordinate patch, 4D. Λ stays a free constant.'],
  L17: ['special', '`schwarzschild_solves_vacuum_einstein`: empty space outside r_s, Λ = 0. β = γ = 1 for this metric (`ppn_coefficients_unique`). Not covered: uniqueness, light paths, orbits, waves. Measured: γ = 1 + (2.1 ± 2.3)·10⁻⁵ (Cassini).'],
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
