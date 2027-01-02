// #lab/break: "Where the area rule breaks" interactive lattice-entropy explorer, assumption map,
// gapped range-3 strength-vs-gap curves, and 3D thick-slab fading checks.
// All interpolation, boundary geometry, regression, and 3-spacing spread checks run in lab_break.wasm.

const kit = await import(`./lab_kit.js${new URL(import.meta.url).search}`);
const data = await import(`./break_data.js${new URL(import.meta.url).search}`);
const { el, svg, tip, put, set, button, card, choice } = kit;
const { BREAK_META, ASSUMPTIONS, SYSTEMS, RANGE3_GAPS, RANGE3_UNSAT_COUNT, RANGE3_MODELS, DECAY_FIELDS } = data;

const MOD_OSF = 'PhysProof.Physics.Gravity.OneSurfaceFactor';
const MOD_H1D = 'PhysProof.Physics.Quantum.HarmonicLatticeAreaLaw1D';
const MOD_HND = 'PhysProof.Physics.Quantum.HarmonicLatticeAreaLawND';
const MOD_FFB = 'PhysProof.Physics.CondensedMatter.FermionicFockEntropyBridge';
const MOD_GB3 = 'PhysProof.Physics.CondensedMatter.GaplessBundle3DAreaViolation';

const WASM_TAG = 'COMPUTED IN WASM (NOT PROVED)';
const COMP_TAG = 'COMPUTED OFF-KERNEL (NOT PROVED)';
const STRUCT_TAG = 'BEFORE THE RUN (MATH ARGUMENT)';

const THEOREMS = [
  [
    'OneSurfaceFactor.entropy_has_factor',
    '∃ σ, 0 ≤ σ ∧ σ ≤ 8 / ε² · S₀.toReal ∧ HasSurfaceFactor (atRest S) σ (entropy of large 3D boxes approaches σ · wallArea)',
    '0 < ε; S₀ ≠ ⊤; ∀ Γ, IsCellEntropyUpTo S ε S₀ Γ; IsBlockEntropy (atRest S); ShareFadesAcross (atRest S) ε η with Tendsto η atTop (𝓝 0); SameInAllDirections (atRest S). E0, clauses, 3 standard axioms.',
    'Flat 4D spacetime, axis-aligned 3D boxes only. Proves a single limiting surface factor σ exists if all five assumptions hold. Does not derive S = A/4G or show that nature meets the assumptions.',
    'If tiny cells hold limited entropy for observers at every speed, quantum box rules hold, places and directions are alike, and sharing fades with distance, then large boxes settle to one number per wall area.',
  ],
  [
    'HarmonicLatticeAreaLaw1D.harmonic_lattice_1d_area_law',
    'Ground-state correlation entropy of any finite subset of a 1D chain stays ≤ C(g, M, R) · |∂A|, independent of chain or block length',
    'Finite 1D chain, real-symmetric position-only springs V with spectrum in [g, M], 0 < g ≤ M, finite reach R. E0, special case, 3 standard axioms.',
    'After Plenio et al. (2005) and Cramer et al. (2006). Covers covariance entropy in 1D with an explicit generous constant (not tight). Does not bridge to Fock density matrices or continuum QFT.',
    'In a 1D chain of gapped springs with finite reach, ground-state correlation entropy stays bounded by the cut size no matter how long the piece grows.',
  ],
  [
    'HarmonicLatticeAreaLawND.harmonic_lattice_nd_area_law',
    'Finite open boxes in any dimension d: ground-state correlation entropy stays ≤ C(d, g, M, R) · |edge of A| with one constant for every box; 2D controls break if reach (≥ L²/100) or gap is dropped',
    'Finite open boxes in dimension d, real-symmetric position-only springs V with spectrum in [g, M], 0 < g ≤ M, finite reach R. E0, special case, 3 standard axioms.',
    'Carries Cramer et al. (Phys. Rev. A 73, 012309, 2006) to any dimension d, with explicit witness and control theorems. Excludes quantum Fock density-matrix bridge, endless lattices, closed rings, warm states, continuum fields, and sharp constants.',
    'Take a block of weights joined by gapped finite-reach springs in any dimension: entropy of a cut piece stays bounded by its edge, not its inside. Drop either the finite reach or the gap and controls show the bound breaks.',
  ],
  [
    'FermionicFockEntropyBridge.gapped_free_fermion_box_area_law_uniform_vonNeumann',
    'Uniform area-law upper bound on Fock-space von Neumann entropy of boxes in a gapped finite-range free-fermion lattice',
    'Gapped finite-range quadratic fermion Hamiltonian on a finite lattice box. E0, 3 standard axioms.',
    'Establishes the gapped free-fermion area law directly in Fock space; does not cover gapless Fermi surfaces, interactions, or curved spacetime.',
    'For gapped free fermions with short-range hopping, quantum entanglement stays bounded by the box boundary.',
  ],
  [
    'GaplessBundle3DAreaViolation.gapless_bundle_3d_no_uniform_area_law_vonNeumann',
    'On growing 3D periodic lattices made of gapless free-fermion chains that don’t touch: cube quantum entropy ≥ (2 ln 2 / π²) · L² ln(L + 1), refuting every uniform area bound',
    'Half-filled free fermions on growing (2L+2)² × (4L+2) closed lattices, chains that don’t touch (zero hopping between chains). E0, special case, 3 standard axioms.',
    'After Wolf (2006) and Gioev–Klich (2006), for quantum von Neumann entropy on growing finite 3D tori. Covers cubes ONLY for chains that don’t touch; excludes linked chains on cubes, interactions, upper bounds, fixed infinite crystals, and gravity.',
    'In a 3D bundle of gapless fermion chains that don’t touch, a cube’s quantum entropy outgrows its surface by at least a log factor, so no constant multiple of the surface can bound it.',
  ],
  [
    'GaplessBundle3DAreaViolation.weaklyCoupled_bundle_3d_slab_no_uniform_area_law_vonNeumann',
    'With weak hopping between neighboring chains (|t_⊥| < 1/4 of hopping along them), full slabs still break every uniform area bound; strong alternating site energy (m > 2 + 4|t_⊥|) restores a gap and a uniform area bound (staggeredBundle3DHam_uniform_area_law_vonNeumann)',
    'Half-filled free fermions on growing (2L+2)² × (4L+2) closed lattices, |t_⊥| < 1/4, full slabs only (cubes with linked chains are not covered). E0, special case, 3 standard axioms.',
    'Weak inter-chain hopping separates by transverse Fourier modes on full slabs. Excludes cubes with linked chains, stronger links |t_⊥| ≥ 1/4, interactions, upper bounds, and gravity.',
    'Only the full-slab theorem allows weak links between neighboring chains (below 1/4 of hopping along them); turning on a strong alternating energy brings back a gap and saves the area rule.',
  ],
];

const SYS_MAP = new Map(SYSTEMS.map((s) => [s.id, s]));
const R3_MAP = new Map(RANGE3_MODELS.map((m) => [m.id, m]));
const DECAY_MAP = new Map(DECAY_FIELDS.map((f) => [f.id, f]));

const f1 = (v) => v.toFixed(1);
const fmt = (v, d = 4) => (Number.isFinite(v) ? v.toFixed(d) : '-');
const whole = (n) => Math.round(n).toLocaleString('en-US');

export async function mountLabPanel(container, { onOpenSource } = {}) {
  kit.styles('lab_break');
  const w = await kit.core('lab_break');

  let sysId = 'f1_fermi';
  let variantKey = '3d';
  let sliderPos = 100; // 0..100 mapped smoothly across [sizes[0], sizes[last]]

  let r3Id = 'boson_3d';
  let r3Cap = '1x';
  let r3GapIdx = 4; // gap = 0.0625 (largest non-thin-slab rung)

  let decayId = 'scalar_m0';
  let decayTierKey = 't2';

  const getSys = () => SYS_MAP.get(sysId) || SYSTEMS[0];
  const getActiveCurve = () => {
    const s = getSys();
    if (!s.variants) {
      return {
        dim: s.dim,
        cutKind: s.cutKind,
        basisKind: s.basisKind,
        ringN: s.ringN,
        logX: s.logX,
        sizes: s.sizes,
        perWall: s.perWall,
        overlayLabel: '',
        overlayPerWall: null,
        verdictText: s.verdictText,
        note: '',
      };
    }
    const v = s.variants.find((x) => x.key === variantKey) || s.variants[0];
    return {
      dim: v.dim ?? s.dim,
      cutKind: v.cutKind ?? s.cutKind,
      basisKind: v.basisKind ?? s.basisKind,
      ringN: v.ringN ?? s.ringN,
      logX: v.logX ?? s.logX,
      sizes: v.sizes,
      perWall: v.perWall,
      overlayLabel: v.overlayLabel || '',
      overlayPerWall: v.overlayPerWall || null,
      verdictText: v.verdictText || s.verdictText,
      note: v.note || '',
    };
  };

  /* ---------------------------------------------------------------- Card 1: Compact phone-friendly intro + visible notice */

  const introCard = card('WHERE THE AREA RULE BREAKS');
  const intro = el(
    'p',
    'bk-intro',
    'In quiet quantum lattices, entanglement grows only with a box’s wall area, so entropy per wall cell flattens as the box grows. Pick a system and slide size L below: four controls flatten out, while eight lattice families keep climbing up to size L, beside which rule each fails.'
  );

  // Mandatory visible lattice-is-not-spacetime notice (NEVER inside a fold!)
  const notice = el('p', 'bk-notice');
  notice.id = 'bk-spacetime-notice';
  notice.append(
    el('strong', '', 'A lattice of springs or fermions is not spacetime: '),
    'a grid picks one rest frame, unlike continuous spacetime at every speed. Every curve below is computed up to finite size L, not proved for all sizes; only the five linked Lean theorems are proved.'
  );

  const verdict = el('dl', 'lk-verdict');
  for (const [kind, name, text, parts] of [
    [
      'is-yes',
      'CONTROLS FLATTEN',
      'Four quiet baselines (product state, 3D massless springs, 2D gapped springs, 1D gapped fermions) show no growth above area seen up to size L.',
      ['Area-law controls', COMP_TAG, 'All four baselines (unentangled product, 3D massless springs, 2D gapped springs, 1D gapped fermions) show no growth above area seen up to size L; computed, and recomputed with 50 digits to 5.35e-13.', 'Quiet systems whose entanglement lives only near the boundary wall flatten out cleanly as the box grows.'],
    ],
    [
      'is-warn',
      'PLANNED VS ADDED AFTER',
      'Six families climb on runs fixed before testing; random bonds, long-range chains, and random excited states needed a formula, model, or bigger box chosen afterwards.',
      ['Pre-run plan vs after-the-fact runs', COMP_TAG, 'Finite-size numerical runs never prove infinite-volume breaking (a tiny gap of 1e-4 looks like growth up to size 128). Every run is reported strictly as growth seen up to size L or no growth above area seen up to size L, keeping every failed planned run visible.', 'Separates what passed the initial locked plan from what appeared only after changing a formula, model, or box size.'],
    ],
    [
      'is-live',
      'RANGE-3 & THICK SLABS',
      'Frustrated range-3 springs stop at the strength limit (19.8× to 54.9× ordinary springs). Between thick 3D slabs, both scalar fields fade on finer grids while a 3D Fermi surface jumps +52% to +56% when doubled.',
      ['Range-3 springs and 3D thick-slab fading', COMP_TAG, 'Unconstrained range-3 coupling search stops at the allowed strength ceiling (UV/box cap). Thick-slab fading (w >= 4 d, slab-doubling limit <= 5%) rejects a 3D Fermi surface (+52.4% to +55.6% growth from smaller value, 34.4% to 35.7% of larger) while confirming both 3D scalars on spacings 1/2, 1/3, 1/4.', 'Even with a gap, frustrated range-3 springs build huge boundary entropy; meanwhile thick slabs test directly whether shared information fades with distance.'],
    ],
    [
      'is-claim',
      'FIVE LEAN THEOREMS',
      'Proved in Lean (open below to read all five): continuum surface factor, 1D and any-dimension gapped springs, gapped fermions, and 3D gapless fermion bundles (cube with chains that don’t touch; full slab with weak links).',
      ['Five formal Lean 4 theorems (E0)', 'PROVED IN LEAN (E0)', 'Five landed Lean modules (3 standard axioms [propext, Classical.choice, Quot.sound]): OneSurfaceFactor, HarmonicLatticeAreaLaw1D, HarmonicLatticeAreaLawND, FermionicFockEntropyBridge, and GaplessBundle3DAreaViolation.', 'Only Lean proves theorems for all sizes; every numerical plot on this page is computed off-kernel for finite boxes.'],
    ],
  ]) {
    const term = tip(el('dt', kind, name), ...parts);
    term.tabIndex = 0;
    verdict.append(term, el('dd', '', text));
  }
  introCard.append(intro, notice, verdict);

  /* ---------------------------------------------------------------- Card 2: Interactive System Picker + Box Slider + Assumption Map */

  const labCard = card('GROW A BOX AND SEE WHICH RULE FAILS · COMPUTED IN WASM (NOT PROVED)', 'is-numerical');

  const pickWrap = el('div', 'bk-pick-wrap');
  const ctrlRow = el('div', 'bk-pick-row');
  const brkRow = el('div', 'bk-pick-row');
  const varRow = el('div', 'bk-pick-row');
  varRow.id = 'bk-variant-row';

  const selectSystem = (id) => {
    sysId = id;
    const s = getSys();
    variantKey = s.variants ? s.variants[0].key : '';
    sliderPos = 100;
    rebuildVariantBar();
    renderExplorer();
  };

  const controlSystems = SYSTEMS.filter((s) => s.group === 'control');
  const breakerSystems = SYSTEMS.filter((s) => s.group === 'breaker');

  const ctrlChoice = choice(
    'bk-sys',
    'Flat control lattice systems',
    controlSystems.map((s) => [
      s.id,
      s.short,
      [s.name, COMP_TAG, `${s.verdictText}. ${s.techSlope}.`, s.summary],
    ]),
    selectSystem
  );
  const brkChoice = choice(
    'bk-sys',
    'Eight climbing lattice families',
    breakerSystems.map((s) => [
      s.id,
      s.short,
      [s.name, COMP_TAG, `${s.planLabel}: ${s.verdictText}. ${s.techSlope}.`, s.summary],
    ]),
    selectSystem
  );
  ctrlRow.append(el('span', 'bk-ctrl-label', 'CONTROLS (FLAT)'), ctrlChoice);
  brkRow.append(el('span', 'bk-ctrl-label', '8 LATTICE FAMILIES'), brkChoice);

  const varGroupHost = el('div', 'lk-row');
  varGroupHost.id = 'bk-var-host';
  varRow.append(el('span', 'bk-ctrl-label', 'WHICH RUN'), varGroupHost);
  pickWrap.append(ctrlRow, brkRow, varRow);

  function rebuildVariantBar() {
    const s = getSys();
    varGroupHost.textContent = '';
    if (!s.variants || s.variants.length <= 1) {
      varRow.hidden = true;
      return;
    }
    varRow.hidden = false;
    for (const v of s.variants) {
      const btn = button(
        v.label,
        () => {
          variantKey = v.key;
          sliderPos = 100;
          renderExplorer();
        },
        [v.label, COMP_TAG, v.verdictText, v.note || s.summary],
        `bk-var-${v.key}`
      );
      btn.dataset.value = v.key;
      varGroupHost.append(btn);
    }
  }

  /* ---- Left Pane: Box-Size Slider + S/|∂A| Chart + Box Visual + Facts ---- */
  const leftPane = el('div', 'bk-pane');
  const leftHead = el('div', 'bk-pane-head');
  const leftTitle = el('span', 'bk-pane-title', 'ENTROPY PER WALL CELL AS THE BOX GROWS');
  const leftSub = el('span', 'bk-pane-sub', WASM_TAG);
  leftHead.append(leftTitle, leftSub);

  const sliderBar = el('div', 'bk-slider-bar');
  const sliderVal = el('span', 'bk-slider-val', 'L = 16');
  sliderVal.id = 'bk-slider-val';
  const sliderInput = el('input', 'bk-slider');
  sliderInput.id = 'bk-size-slider';
  sliderInput.type = 'range';
  sliderInput.min = '0';
  sliderInput.max = '100';
  sliderInput.step = '1';
  sliderInput.value = '100';
  sliderInput.setAttribute('aria-label', 'Box side length L');
  tip(
    sliderInput,
    'Box size slider L',
    WASM_TAG,
    'Grows the lattice box side L across the computed grid (recomputed with 50 digits off-kernel) and evaluates piecewise-interpolated S / |∂A|, wall count |∂A|, inside count |A|, and total entropy S(L) live in lab_break.wasm.',
    'Drag to shrink or grow the box and watch whether entropy per wall cell flattens out or keeps climbing.'
  );
  sliderInput.addEventListener('input', () => {
    sliderPos = Number(sliderInput.value);
    renderExplorer();
  });
  const sliderLbl = el('label', 'bk-slider-lbl');
  sliderLbl.append(el('span', 'bk-slider-tag', 'SIZE'), sliderVal, sliderInput);
  const btnMinL = button(
    'SMALLEST',
    () => {
      sliderPos = 0;
      sliderInput.value = '0';
      renderExplorer();
    },
    ['Smallest box size', WASM_TAG, 'Sets the box-size slider to the smallest tested size L on this system’s grid.', 'Jump to the smallest tested box.'],
    'bk-min-l'
  );
  const btnMaxL = button(
    'LARGEST',
    () => {
      sliderPos = 100;
      sliderInput.value = '100';
      renderExplorer();
    },
    ['Largest box size', WASM_TAG, 'Sets the box-size slider to the largest tested size L on this system’s grid.', 'Jump to the largest tested box.'],
    'bk-max-l'
  );
  sliderBar.append(sliderLbl, btnMinL, btnMaxL);

  const curveSvg = svg('svg', {
    class: 'lk-svg bk-curve-svg',
    id: 'bk-curve-svg',
    role: 'img',
    'aria-label': 'Entropy per wall cell versus box side L',
  });
  tip(
    curveSvg,
    'Entropy per wall cell vs box side L',
    WASM_TAG,
    'Dots are off-kernel computed values (recomputed with 50 digits, or 70+ digits for uneven bonds) divided by wall cell count |∂A| (6L^2 in 3D, 4L in 2D, 2 in 1D interval, 1 in 1D half-chain). Dashed line is the OLS fit computed live in lab_break.wasm; vertical marker tracks slider L.',
    'If the curve flattens out, entropy follows wall area; if it keeps rising, growth is seen up to size L.'
  );

  const boxSvg = svg('svg', {
    class: 'lk-svg bk-box-svg',
    id: 'bk-box-svg',
    role: 'img',
    'aria-label': 'Diagram of box wall cells versus inside cells at selected size L',
  });
  tip(
    boxSvg,
    'Wall cells vs inside cells at size L',
    WASM_TAG,
    'Schematic scaling of boundary count |∂A| against interior count |A| = L^d as you slide L. Green outline marks flat settling; amber shading marks growth seen up to size L.',
    'Shows how fast the inside volume outgrows the surface wall as the box expands.'
  );

  const vizRow = el('div', 'bk-viz-row');
  vizRow.append(curveSvg, boxSvg);

  const curveLegend = el('ul', 'bk-legend');
  curveLegend.id = 'bk-curve-legend';

  const expFacts = kit.facts('bk', [
    ['perwall', 'PER WALL CELL', WASM_TAG, 'Entropy per boundary wall cell S / |∂A| (nats) interpolated at slider size L inside lab_break.wasm.', 'Entanglement entropy per unit of box wall at the selected size.'],
    ['total', 'TOTAL ENTROPY', WASM_TAG, 'Total entanglement entropy S(L) = (S / |∂A|) · |∂A| in nats, computed in lab_break.wasm.', 'Total entanglement entropy across the entire box boundary.'],
    ['geom', 'WALL / INSIDE CELLS', WASM_TAG, 'Exact boundary wall count |∂A| and interior cell count |A| = L^d from boundary_cells() and bulk_cells() in lab_break.wasm.', 'How many cells sit on the surface wall compared with inside the box.'],
    ['fit', 'SHAPE FIT (WASM)', WASM_TAG, 'Ordinary least-squares fit (slope and R^2) of S / |∂A| against the system’s growth curve (flat, ln L, sqrt(L), L, or ring chord ln((N/pi) sin(pi L/N))), computed live in lab_break.wasm.', 'How closely the curve follows its shape (flat, logarithmic, square-root, or linear).'],
    ['plan', 'PLANNED OR ADDED', COMP_TAG, 'Distinguishes tests fixed before runs from follow-up formulas, models, or bigger boxes chosen afterwards.', 'Whether this curve passed the initial locked plan or needed a change chosen afterwards.'],
    ['outcome', 'WHAT THE RUN SAW', COMP_TAG, 'Finite-size outcome: strictly phrased as growth seen up to size L or no growth above area seen up to size L (computed, never proved).', 'What the computer run saw up to the largest tested size L.'],
  ]);

  leftPane.append(leftHead, sliderBar, vizRow, curveLegend, expFacts.box);

  /* ---- Right Pane: Side-by-Side Failing Rule Map ---- */
  const rightPane = el('div', 'bk-pane');
  const rightHead = el('div', 'bk-pane-head');
  const rightTitle = el('span', 'bk-pane-title', 'WHICH RULE FAILS');
  const rightBadge = tip(
    el('span', 'bk-pill is-warn', 'BEFORE THE RUN (MATH)'),
    'Where these marks come from',
    STRUCT_TAG,
    'Every mark below is an analytical argument derived from the hypotheses of OneSurfaceFactor.entropy_has_factor BEFORE running the numerics. It is NOT a measured output of the numerical computation.',
    'These marks come from checking the rules of the Lean theorem before running any numbers, not from fitting the plot.'
  );
  rightBadge.tabIndex = 0;
  rightHead.append(rightTitle, rightBadge);

  const sysNameEl = el('div', 'bk-note-box');
  sysNameEl.id = 'bk-sys-name';

  const assumeList = el('ul', 'bk-assume-list');
  assumeList.id = 'bk-assume-list';
  const assumeNodes = new Map();
  for (const a of ASSUMPTIONS) {
    const li = tip(el('li', 'bk-assume-item'), a.label, STRUCT_TAG, `${a.binder}: ${a.tech}`, a.plain);
    li.tabIndex = 0;
    const nm = el('span', 'bk-assume-name', a.label);
    const tg = el('span', 'bk-assume-tag', '');
    tg.id = `bk-assume-${a.key}`;
    li.append(nm, tg);
    assumeList.append(li);
    assumeNodes.set(a.key, { li, tg });
  }

  const assumeNote = el('p', 'bk-note-box');
  assumeNote.id = 'bk-assume-note';
  const sysSummary = el('p', 'bk-note-box');
  sysSummary.id = 'bk-sys-summary';
  const varNote = el('p', 'bk-note-box');
  varNote.id = 'bk-var-note';

  rightPane.append(rightHead, sysNameEl, assumeList, assumeNote, sysSummary, varNote);

  const stage = el('div', 'bk-stage');
  stage.append(leftPane, rightPane);
  labCard.append(pickWrap, stage);

  /* ---------------------------------------------------------------- Card 3: Gapped Range-3 & Thick-Slab Fading */

  const deepCard = card('STRANGEST GAPPED RANGE-3 SPRINGS & 3D SLAB FADING · COMPUTED (NOT PROVED)', 'is-numerical');

  /* ---- Left Pane: Gapped Range-3 Strength Limit x Energy Gap ---- */
  const r3Pane = el('div', 'bk-pane');
  const r3Head = el('div', 'bk-pane-head');
  r3Head.append(
    el('span', 'bk-pane-title', 'GAPPED RANGE-3 EXTREMES'),
    el('span', 'bk-pane-sub', 'STOPS AT STRENGTH LIMIT · COMPUTED')
  );

  const r3ModelChoice = choice(
    'bk-r3m',
    'Gapped range-3 lattice family',
    RANGE3_MODELS.map((m) => [
      m.id,
      m.short,
      [m.title, COMP_TAG, m.highlight, m.note],
    ]),
    (id) => {
      r3Id = id;
      renderRange3();
    }
  );
  const r3CapChoice = choice(
    'bk-r3c',
    'Allowed coupling strength limit',
    [
      ['0.5x', 'HALF LIMIT', ['Halved strength limit (0.5x)', COMP_TAG, 'Halves both the coupling box bound and the UV bandwidth ceiling (8d for bosons, 2d for fermions).', 'Tighter coupling ceiling: lowers the highest found entropy cleanly.']],
      ['1x', 'BASE LIMIT', ['Baseline strength limit (1x)', COMP_TAG, 'Baseline coupling box ([-4, 4] bosons, [-2, 2] fermions) and UV ceiling (16d bosons, 4d fermions).', 'Standard reference strength limit across all gap values.']],
      ['2x', 'DOUBLE LIMIT', ['Doubled strength limit (2x)', COMP_TAG, 'Doubles coupling and UV ceilings (32d bosons, 8d fermions), showing the search always rides the allowed ceiling.', 'Doubled strength limit: pushes frustrated range-3 entropy higher.']],
    ],
    (val) => {
      r3Cap = val;
      renderRange3();
    }
  );
  const r3GapChoice = choice(
    'bk-r3g',
    'Energy gap',
    RANGE3_GAPS.map((g, idx) => [
      String(idx),
      idx >= RANGE3_UNSAT_COUNT ? `${g} (thin)` : String(g),
      [
        `Energy gap ${g}`,
        COMP_TAG,
        idx >= RANGE3_UNSAT_COUNT
          ? `Exploratory gap = ${g} at slab thickness w = 64: flagged thin-slab saturated because w / ξ_naive < 4.`
          : `Well-resolved gap = ${g} with slab thickness scaled to at least 4 correlation lengths (w = ${g >= 0.25 ? 24 : g === 0.125 ? 32 : 64}).`,
        idx >= RANGE3_UNSAT_COUNT
          ? 'Very small gap where a 64-site slab is too thin to keep its two faces independent.'
          : 'Gap wide enough that the slab is at least four correlation lengths thick.',
      ],
    ]),
    (val) => {
      r3GapIdx = Number(val);
      renderRange3();
    }
  );

  const r3MRow = el('div', 'bk-pick-row');
  r3MRow.append(el('span', 'bk-ctrl-label', 'FAMILY'), r3ModelChoice);
  const r3CRow = el('div', 'bk-pick-row');
  r3CRow.append(el('span', 'bk-ctrl-label', 'LIMIT'), r3CapChoice);
  const r3GRow = el('div', 'bk-pick-row');
  r3GRow.append(el('span', 'bk-ctrl-label', 'ENERGY GAP'), r3GapChoice);

  const r3Svg = svg('svg', {
    class: 'lk-svg bk-r3-svg',
    id: 'bk-r3-svg',
    role: 'img',
    'aria-label': 'Highest found entropy per wall cell versus energy gap across strength limits',
  });
  tip(
    r3Svg,
    'Gapped range-3 entropy per wall cell vs energy gap',
    WASM_TAG,
    'Plots highest found boundary entropy σ from gap = 1.0 down to 0.01 (shaded right band marks thin-slab w / ξ < 4), alongside ordinary nearest-neighbor or Chern comparison and the Wasm OLS log-slope fit on well-resolved gaps.',
    'Shows how frustrated range-3 couplings keep climbing as the gap shrinks, while ordinary nearest-neighbor springs flatten out.'
  );

  const r3Facts = kit.facts('bkr3', [
    ['sigma', 'HIGHEST FOUND', COMP_TAG, 'Largest boundary entropy per face found at this (limit, gap) point (always pressed against the coupling/UV cap; never called an absolute maximum).', 'Entropy per wall face at the chosen limit and gap.'],
    ['ratio', 'VS ORDINARY', WASM_TAG, 'Ratio of the frustrated range-3 value against ordinary nearest-neighbor springs (or Chern fermions) at the same gap. Never divided against coarse Lean upper constants.', 'How many times larger this frustrated coupling is than ordinary nearest-neighbor springs.'],
    ['slope', 'CLIMB PER GAP DROP', WASM_TAG, 'OLS fit σ = a + b ln(1 / gap) across the five well-resolved gaps (1.0 down to 0.0625), computed live in lab_break.wasm.', 'How fast entropy climbs each time the energy gap shrinks by a factor of e.'],
  ]);

  const r3Note = el('p', 'bk-note-box');
  r3Note.id = 'bk-r3-note';
  r3Pane.append(r3Head, r3MRow, r3CRow, r3GRow, r3Svg, r3Facts.box, r3Note);

  /* ---- Right Pane: 3D Thick-Slab Fading ---- */
  const decPane = el('div', 'bk-pane');
  const decHead = el('div', 'bk-pane-head');
  decHead.append(
    el('span', 'bk-pane-title', 'DOES SHARING FADE BETWEEN THICK 3D SLABS?'),
    el('span', 'bk-pane-sub', 'COARSE 0/4 · FINER 2/4 SCALARS')
  );

  const decFieldChoice = choice(
    'bk-df',
    '3D quantum field for slab fading',
    DECAY_FIELDS.map((f) => [
      f.id,
      f.short,
      [f.name, COMP_TAG, f.refLine, 'Switch field to compare coarse, finer, and finest grid spacings.'],
    ]),
    (id) => {
      decayId = id;
      const f = DECAY_MAP.get(id) || DECAY_FIELDS[0];
      decayTierKey = f.defaultTier;
      rebuildDecayTiers();
      renderDecay();
    }
  );
  const decFRow = el('div', 'bk-pick-row');
  decFRow.append(el('span', 'bk-ctrl-label', '3D FIELD'), decFieldChoice);

  const decTierHost = el('div', 'lk-row');
  decTierHost.id = 'bk-decay-tier-host';
  const decTRow = el('div', 'bk-pick-row');
  decTRow.append(el('span', 'bk-ctrl-label', 'GRID SPACINGS'), decTierHost);

  function rebuildDecayTiers() {
    const f = DECAY_MAP.get(decayId) || DECAY_FIELDS[0];
    decTierHost.textContent = '';
    for (const [tk, tv] of Object.entries(f.tiers)) {
      const btn = button(
        tv.label,
        () => {
          decayTierKey = tk;
          renderDecay();
        },
        [tv.label, COMP_TAG, `${tv.verdict}. ${tv.note}`, tv.note],
        `bk-dt-${tk}`
      );
      btn.dataset.value = tk;
      decTierHost.append(btn);
    }
  }

  const decaySvg = svg('svg', {
    class: 'lk-svg bk-decay-svg',
    id: 'bk-decay-svg',
    role: 'img',
    'aria-label': '3D thick-slab shared information per area versus separation across three grid spacings',
  });
  tip(
    decaySvg,
    '3D thick-slab shared information across 3 grid spacings',
    WASM_TAG,
    'Log-scale plot of η_a(d) = I(A, B) / Area for thick slabs (w >= 4 d) across three lattice spacings. Pointwise spread, decay exponent/rate, and R^2 are computed live in lab_break.wasm.',
    'Shows whether shared information between two thick 3D slabs shrinks cleanly toward zero as the grid gets finer.'
  );

  const decFacts = kit.facts('bkd', [
    ['spread', 'GRID DISAGREEMENT', WASM_TAG, 'Largest relative spread across the three lattice spacings on the common distance window, computed live in lab_break.wasm (pass limit <= 15%).', 'How closely the three grid spacings agree at the toughest short distance d = 1.'],
    ['fit', 'FADE SPEED & FIT', WASM_TAG, 'Log-log power exponent α (massless) or log-linear rate γ (massive) and R^2 on the finest spacing, computed live in lab_break.wasm.', 'How fast shared information drops with distance and how tightly the points follow that shape.'],
    ['verdict', 'IF SLABS DOUBLE', COMP_TAG, 'Pass/fail result alongside percentage growth from the smaller value when slab thickness doubles (w -> 2w; pass limit <= 5%).', 'Whether this field passed the fade check and stayed steady when slab thickness doubled.'],
  ]);

  const decNote = el('p', 'bk-note-box');
  decNote.id = 'bk-decay-note';
  decPane.append(decHead, decFRow, decTRow, decaySvg, decFacts.box, decNote);

  const deepStage = el('div', 'bk-stage-even');
  deepStage.append(r3Pane, decPane);
  deepCard.append(deepStage);

  /* ---------------------------------------------------------------- Card 4: Lean Theorems (ONLY green proof section) + Bottom Pair */

  const details = el('details', 'bk-details');
  details.id = 'bk-theorems';
  const summary = tip(
    el('summary', 'bk-summary', 'FIVE PROVED LEAN THEOREMS, SOURCES & PAPERS (E0)'),
    'Five Lean theorems and original papers',
    'PROVED IN LEAN (E0)',
    'Expands all five landed Lean 4 theorem statements (OneSurfaceFactor, HarmonicLatticeAreaLaw1D, HarmonicLatticeAreaLawND, FermionicFockEntropyBridge, GaplessBundle3DAreaViolation) with clickable source links and opened physics papers.',
    'Open to read the exact proved Lean statements, their limits, and open the Lean source files.'
  );
  const proofPanel = kit.proved(
    'Only these five landed Lean 4 files (all grade E0, 3 standard axioms [propext, Classical.choice, Quot.sound]) carry a formal proof. Every curve and check above is computed off-kernel and in Wasm, not proved.',
    THEOREMS,
    kit.sources([
        ['ONE SURFACE FACTOR', MOD_OSF, 'entropy_has_factor: single surface entropy density σ under all five spacetime and fading assumptions.', 'Open the Lean file proving the continuum surface-factor theorem.'],
        ['1D SPRING AREA LAW', MOD_H1D, 'harmonic_lattice_1d_area_law: gapped finite-range 1D harmonic chain covariance area bound.', 'Open the Lean file proving the 1D gapped spring area law.'],
        ['ANY-DIM SPRING AREA LAW', MOD_HND, 'harmonic_lattice_nd_area_law: finite open boxes in any dimension d stay bounded by edge size, with 2D controls dropping reach or gap.', 'Open the Lean file carrying the gapped spring area law to any dimension.'],
        ['GAPPED FERMION BRIDGE', MOD_FFB, 'gapped_free_fermion_box_area_law_uniform_vonNeumann: gapped free-fermion Fock area bound.', 'Open the Lean file proving the gapped free-fermion area law.'],
        ['3D GAPLESS BUNDLE VIOLATION', MOD_GB3, 'gapless_bundle_3d_no_uniform_area_law_vonNeumann (cubes, chains that don’t touch) and weaklyCoupled_bundle_3d_slab_no_uniform_area_law_vonNeumann (full slabs, |t_perp| < 1/4), plus staggered gapped control.', 'Open the Lean file proving the 3D gapless fermion-bundle area-rule violation.'],
      ],
      [
        ['CASINI & HUERTA 2009', 'https://arxiv.org/abs/0905.2562', 'H. Casini and M. Huerta, Entanglement entropy in free quantum field theory, J. Phys. A 42, 504007 (2009), Table 2 & Eq. (258).', 'Continuum 3D slab mutual information benchmarks κ_B and κ_F.'],
        ['GIOEV & KLICH 2006', 'https://arxiv.org/abs/quant-ph/0504151', 'D. Gioev and I. Klich, Entanglement entropy of fermions in any dimension and the Widom conjecture, Phys. Rev. Lett. 96, 100503 (2006).', 'Logarithmic Fermi-surface area-law violation prefactor.'],
        ['WOLF 2006', 'https://arxiv.org/abs/quant-ph/0503219', 'M. M. Wolf, Violation of the entropic area law for fermions, Phys. Rev. Lett. 96, 010404 (2006).', 'Logarithmic lower bound for gapless free fermions.'],
        ['CRAMER ET AL. 2006', 'https://doi.org/10.1103/PhysRevA.73.012309', 'M. Cramer, J. Eisert, M. B. Plenio, and J. Dreißig, Entanglement-area law for general bosonic harmonic lattice systems, Phys. Rev. A 73, 012309 (2006).', 'Gapped harmonic lattice area law across arbitrary dimensions.'],
        ['MOVASSAGH & SHOR 2016', 'https://arxiv.org/abs/1408.1657', 'R. Movassagh and P. W. Shor, Power law violation of the area law in quantum spin chains, PNAS 113(47), 13278–13283 (2016).', 'Colored Motzkin spin chains with sqrt(n) entanglement growth.'],
        ['REFAEL & MOORE 2004', 'https://arxiv.org/abs/cond-mat/0406737', 'G. Refael and J. E. Moore, Entanglement entropy of random quantum critical points in one dimension, Phys. Rev. Lett. 93, 260602 (2004).', 'Random-singlet chain scaling (ln 2)/3 ln L.'],
        ['VITAGLIANO ET AL. 2010', 'https://arxiv.org/abs/1003.1292', 'G. Vitagliano, A. Riera, and J. I. Latorre, Violation of area-law scaling for the entanglement entropy in spin 1/2 chains, New J. Phys. 12, 113049 (2010).', 'Uneven-bond rainbow chain concentric-singlet volume law.'],
        ['VODOLA ET AL. 2014', 'https://arxiv.org/abs/1405.5440', 'D. Vodola et al., Kitaev chains with long-range pairing, Phys. Rev. Lett. 113, 156402 (2014).', 'Gapped 1D long-range pairing crossover at power 1.'],
      ],
      onOpenSource
    )
  );
  const detailsBody = el('div', 'bk-details-body');
  detailsBody.append(proofPanel);
  details.append(summary, detailsBody);

  const computedCard = kit.list('COMPUTED IN WASM & OFF-KERNEL (NOT PROVED) · CREDITS', 'is-numerical', [
    `Every lattice curve here is computed off-kernel in Python, and recomputed with 50 digits (70+ digits for the uneven-bond chain) to a largest relative difference of ${BREAK_META.max_mpmath_breakers} on the 12 systems and ${BREAK_META.max_mpmath_search} on the range-3 search (plan commit ${BREAK_META.plan_commit.slice(0, 12)}).`,
    'In your browser, lab_break.wasm computes box wall and inside cell counts, curve interpolation at slider L, shape fits, range-3 slopes, and 3-spacing disagreements in 64-bit floating point. No Lean proof covers this Wasm code.',
    'Credits: Casini & Huerta (2009), Gioev & Klich (2006), Wolf (2006), Cramer, Eisert, Plenio & Dreißig (2006), Refael & Moore (2004), Vitagliano, Riera & Latorre (2010), Vodola et al. (2014), and Movassagh & Shor (2016).',
  ]);
  const limitsCard = kit.list('NOT COVERED & LIMITS', '', [
    'A lattice of springs or fermions is not spacetime: a grid fixes one rest frame and spacing, whereas the Lean surface-factor theorem speaks of continuous 3+1D spacetime and all speeds below light.',
    'Finite computer runs never prove infinite-volume breaking: a tiny gap of 10^-4 looks like growth up to size 128 even though it flattens out for larger boxes. Every computed result here states only growth seen up to size L or no growth above area seen up to size L.',
    'In the 3D gapless fermion-bundle Lean file, the cube theorem covers ONLY chains that don’t touch; only the full-slab theorem allows weak links between chains (below 1/4).',
    'Every failed run stays visible: the plain 64-bit uneven-bond cliff, the failed planned straight-log test on random bonds, flat planned long-range springs, the small-box bend on random excited states, all four coarse-grid slab misses, both Wilson–Dirac misses on the finer set, and massive Dirac’s straight-exponential miss on fresh odd distances.',
  ]);

  const root = el('div', 'lk-root bk-root');
  root.append(introCard, labCard, deepCard, details, kit.pair(computedCard, limitsCard));
  container.replaceChildren(root);

  /* ---------------------------------------------------------------- Wasm memory helpers */

  function writeBuf(ptr, arr) {
    const view = new Float64Array(w.memory.buffer, ptr, arr.length);
    view.set(arr);
  }

  /* ---------------------------------------------------------------- Render Explorer (Card 2) */

  function sliderToL(cur) {
    const lo = cur.sizes[0];
    const hi = cur.sizes[cur.sizes.length - 1];
    const frac = Math.max(0, Math.min(1, sliderPos / 100));
    if (cur.logX) {
      return lo * (hi / lo) ** frac;
    }
    return lo + frac * (hi - lo);
  }

  function renderExplorer() {
    const sys = getSys();
    const cur = getActiveCurve();
    ctrlChoice.show(sysId);
    brkChoice.show(sysId);
    for (const node of varGroupHost.children) {
      kit.press(node, node.dataset.value === variantKey);
    }

    const n = cur.sizes.length;
    writeBuf(w.x_buf_ptr(), cur.sizes);
    writeBuf(w.y0_buf_ptr(), cur.perWall);
    w.analyze_curve(n, cur.basisKind, cur.ringN);

    const lNow = sliderToL(cur);
    const yNow = w.interp_curve(n, lNow, cur.logX);
    const wallNow = w.boundary_cells(cur.dim, lNow, cur.cutKind);
    const bulkNow = w.bulk_cells(cur.dim, lNow);
    const totalNow = yNow * wallNow;
    const r2 = w.fit_r2();
    const shapeLabel = cur.basisKind === 0 ? 'flat' : cur.basisKind === 1 ? 'log' : cur.basisKind === 2 ? 'linear' : cur.basisKind === 3 ? 'square-root' : 'ring log';

    const lDisp = lNow >= 100 ? whole(lNow) : Number.isInteger(Math.round(lNow * 10) / 10) ? lNow.toFixed(1).replace(/\.0$/, '') : lNow.toFixed(1);
    put(sliderVal, `L = ${lDisp} (${cur.dim}D)`);

    put(expFacts.values.perwall, `${fmt(yNow, 4)} nats`);
    put(expFacts.values.total, `${totalNow >= 100 ? totalNow.toFixed(1) : fmt(totalNow, 3)} nats`);
    put(expFacts.values.geom, `${whole(wallNow)} / ${whole(bulkNow)}`);
    put(
      expFacts.values.fit,
      cur.basisKind === 0
        ? `flat · span ${fmt(w.fit_delta_span(), 4)}`
        : `${shapeLabel} · fit ${r2.toFixed(3)}`
    );
    put(expFacts.values.plan, sys.planLabel);
    put(expFacts.values.outcome, cur.verdictText);

    expFacts.values.perwall.className = sys.verdictKind === 'settles' ? 'is-good' : 'is-live';
    expFacts.values.plan.className = sys.planStatus === 'control' ? 'is-good' : sys.planStatus === 'prereg' ? 'is-live' : 'is-warn';
    expFacts.values.outcome.className = cur.verdictText.startsWith('no growth') ? 'is-good' : 'is-warn';

    // Update side-by-side Failing Rule Map
    sysNameEl.textContent = '';
    sysNameEl.append(el('strong', '', sys.name));
    tip(sysNameEl, sys.name, COMP_TAG, sys.techSlope, sys.summary);

    for (const a of ASSUMPTIONS) {
      const state = sys.assumptions[a.key] || 'ok';
      const { li, tg } = assumeNodes.get(a.key);
      li.className = `bk-assume-item is-${state}`;
      put(tg, state === 'fail' ? 'FAILS' : state === 'caveat' ? 'CAVEAT' : 'HOLDS');
    }
    assumeNote.textContent = '';
    assumeNote.append(el('strong', '', 'Why this rule fails: '), sys.assumptionNote);
    sysSummary.textContent = '';
    sysSummary.append(el('strong', '', 'What the run found: '), sys.summary);
    if (cur.note) {
      varNote.hidden = false;
      varNote.textContent = '';
      varNote.append(el('strong', '', 'About this run: '), cur.note);
    } else {
      varNote.hidden = true;
    }

    // Legend
    curveLegend.textContent = '';
    const legItems = [
      [sys.verdictKind === 'settles' ? 'is-pure' : 'is-neon', 'computed curve'],
      ['is-dash', cur.basisKind === 0 ? 'flat average (Wasm)' : 'fitted shape (Wasm)'],
    ];
    if (cur.overlayPerWall) legItems.push(['is-dash-bad', cur.overlayLabel]);
    for (const [cls, text] of legItems) {
      const li = el('li');
      li.append(el('span', `bk-swatch ${cls}`), el('span', '', text));
      curveLegend.append(li);
    }

    drawCurve(sys, cur, lNow, yNow);
    drawBox(sys, cur, lNow, wallNow, bulkNow);
  }

  function drawCurve(sys, cur, lNow, yNow) {
    const width = curveSvg.clientWidth;
    const height = curveSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(curveSvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 46;
    const right = width - 14;
    const top = 22;
    const bottom = height - 34;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const xMin = cur.sizes[0];
    const xMax = cur.sizes[cur.sizes.length - 1];
    const px = (L) => {
      if (cur.logX) {
        return left + ((Math.log(Math.max(1e-6, L)) - Math.log(xMin)) / Math.max(1e-9, Math.log(xMax) - Math.log(xMin))) * plotW;
      }
      return left + ((L - xMin) / Math.max(1e-9, xMax - xMin)) * plotW;
    };

    const allY = [...cur.perWall, ...(cur.overlayPerWall || [])];
    let yLo = Math.min(...allY);
    let yHi = Math.max(...allY);
    if (yHi - yLo < 1e-6) {
      yLo = Math.max(0, yLo - 0.05);
      yHi = yHi + 0.1;
    } else {
      const pad = (yHi - yLo) * 0.16;
      yLo = Math.max(0, yLo - pad);
      yHi = yHi + pad;
    }
    const py = (v) => bottom - ((Math.min(yHi, Math.max(yLo, v)) - yLo) / (yHi - yLo)) * plotH;

    const parts = [];
    for (let i = 0; i <= 4; i += 1) {
      const v = yLo + (i / 4) * (yHi - yLo);
      const y = py(v);
      parts.push(
        svg('line', { class: i === 0 ? 'lk-axis' : 'bk-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3))
      );
    }

    let lastX = -1e9;
    const xCount = cur.sizes.length;
    for (let i = 0; i < xCount; i += 1) {
      const L = cur.sizes[i];
      const x = px(L);
      if (i > 0 && i < xCount - 1 && x - lastX < 36) continue;
      if (i === xCount - 1 && x - lastX < 28) continue;
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: 'lk-tick', x: f1(x), y: bottom + 15, 'text-anchor': i === 0 ? 'start' : i === xCount - 1 ? 'end' : 'middle' }, String(L))
      );
      lastX = x;
    }

    const fitPts = [];
    for (let i = 0; i <= 28; i += 1) {
      const f = i / 28;
      const L = cur.logX ? xMin * (xMax / xMin) ** f : xMin + f * (xMax - xMin);
      const fv = w.fit_eval(L, cur.basisKind, cur.ringN);
      fitPts.push([px(L), py(fv)]);
    }
    parts.push(svg('path', { class: 'bk-line-fit', d: fitPts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') }));

    if (cur.overlayPerWall) {
      const od = cur.sizes.map((L, i) => `${i ? 'L' : 'M'}${f1(px(L))} ${f1(py(cur.overlayPerWall[i]))}`).join('');
      parts.push(svg('path', { class: 'bk-line-over', d: od }));
      for (let i = 0; i < cur.sizes.length; i += 1) {
        parts.push(svg('circle', { class: 'bk-pt-over', cx: f1(px(cur.sizes[i])), cy: f1(py(cur.overlayPerWall[i])), r: 2.5 }));
      }
    }

    const isSettle = cur.verdictText.startsWith('no growth');
    const mainD = cur.sizes.map((L, i) => `${i ? 'L' : 'M'}${f1(px(L))} ${f1(py(cur.perWall[i]))}`).join('');
    parts.push(svg('path', { class: isSettle ? 'bk-line-settle' : 'bk-line-main', d: mainD }));
    for (let i = 0; i < cur.sizes.length; i += 1) {
      parts.push(svg('circle', { class: isSettle ? 'bk-pt-settle' : 'bk-pt-main', cx: f1(px(cur.sizes[i])), cy: f1(py(cur.perWall[i])), r: 3.1 }));
    }

    const cx = px(lNow);
    const cy = py(yNow);
    parts.push(
      svg('line', { class: 'bk-cursor', x1: f1(cx), x2: f1(cx), y1: top, y2: bottom }),
      svg('circle', { class: 'bk-pt-now', cx: f1(cx), cy: f1(cy), r: 4.5 })
    );

    // Both labels share one line: shorten them when the chart has no room for two and a gap.
    const fits = (...texts) => texts.join('').length * 7.3 + 14 <= right - left;
    const word = isSettle ? 'FLATTENS' : 'CLIMBS';
    const tagText = [`${word} UP TO L = ${xMax}`, `${word} L = ${xMax}`].find((s, i) => i || fits('per wall cell (nats)', s));
    const unitText = ['per wall cell (nats)', 'per wall cell', 'per cell'].find((s, i) => i === 2 || fits(s, tagText));
    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: `${isSettle ? 'bk-lbl-pure' : 'bk-lbl-warn'} bk-lbl-bg`, x: right, y: top - 6, 'text-anchor': 'end' }, tagText),
      svg('text', { class: 'lk-tick', x: left + 4, y: top - 6, 'text-anchor': 'start' }, unitText),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, cur.logX ? 'box side L (log scale)' : 'box side L')
    );

    curveSvg.replaceChildren(...parts);
  }

  function drawBox(sys, cur, lNow, wallNow, bulkNow) {
    const width = boxSvg.clientWidth;
    const height = boxSvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(boxSvg, { viewBox: `0 0 ${width} ${height}` });

    const isClimb = !cur.verdictText.startsWith('no growth');
    const frac = Math.max(0.18, Math.min(1, (lNow - cur.sizes[0]) / Math.max(1e-9, cur.sizes[cur.sizes.length - 1] - cur.sizes[0])));
    const cx = width / 2;
    const cy = height * 0.48;
    const parts = [];

    if (cur.dim === 1) {
      const spanW = (width - 28) * (0.28 + 0.68 * frac);
      const x0 = cx - spanW / 2;
      const x1 = cx + spanW / 2;
      parts.push(
        svg('line', { class: 'bk-box-edge', x1: 12, x2: width - 12, y1: f1(cy), y2: f1(cy) }),
        svg('rect', { class: `bk-box-bulk${isClimb ? ' is-climb' : ''}`, x: f1(x0), y: f1(cy - 10), width: f1(spanW), height: 20 }),
        svg('line', { class: `bk-box-wall${isClimb ? ' is-climb' : ''}`, x1: f1(x0), x2: f1(x1), y1: f1(cy - 10), y2: f1(cy - 10) }),
        svg('line', { class: `bk-box-wall${isClimb ? ' is-climb' : ''}`, x1: f1(x0), x2: f1(x1), y1: f1(cy + 10), y2: f1(cy + 10) }),
        svg('circle', { class: isClimb ? 'bk-pt-main' : 'bk-pt-settle', cx: f1(x0), cy: f1(cy), r: 4.2 })
      );
      if (cur.cutKind === 0) {
        parts.push(svg('circle', { class: isClimb ? 'bk-pt-main' : 'bk-pt-settle', cx: f1(x1), cy: f1(cy), r: 4.2 }));
      }
    } else if (cur.dim === 2) {
      const side = Math.min(width - 28, height - 62) * (0.34 + 0.62 * frac);
      parts.push(
        svg('rect', { class: `bk-box-bulk${isClimb ? ' is-climb' : ''}`, x: f1(cx - side / 2), y: f1(cy - side / 2), width: f1(side), height: f1(side) }),
        svg('rect', { class: `bk-box-wall${isClimb ? ' is-climb' : ''}`, x: f1(cx - side / 2), y: f1(cy - side / 2), width: f1(side), height: f1(side) })
      );
    } else {
      const s = Math.min(width - 34, height - 68) * (0.3 + 0.52 * frac);
      const dx = s * 0.34;
      const dy = s * 0.24;
      const x0 = cx - s / 2 - dx / 2;
      const y0 = cy - s / 2 + dy / 2;
      parts.push(
        svg('path', {
          class: `bk-box-bulk${isClimb ? ' is-climb' : ''}`,
          d: `M${f1(x0)} ${f1(y0)}H${f1(x0 + s)}L${f1(x0 + s + dx)} ${f1(y0 - dy)}V${f1(y0 + s - dy)}L${f1(x0 + s)} ${f1(y0 + s)}H${f1(x0)}Z`,
        }),
        svg('rect', { class: `bk-box-wall${isClimb ? ' is-climb' : ''}`, x: f1(x0), y: f1(y0), width: f1(s), height: f1(s) }),
        svg('path', {
          class: `bk-box-wall${isClimb ? ' is-climb' : ''}`,
          d: `M${f1(x0)} ${f1(y0)}L${f1(x0 + dx)} ${f1(y0 - dy)}H${f1(x0 + s + dx)}L${f1(x0 + s)} ${f1(y0)}M${f1(x0 + s + dx)} ${f1(y0 - dy)}V${f1(y0 + s - dy)}L${f1(x0 + s)} ${f1(y0 + s)}`,
        })
      );
    }

    parts.push(
      svg('text', { class: 'bk-lbl-hi', x: cx, y: 15, 'text-anchor': 'middle' }, `${cur.dim}D ${cur.cutKind === 1 ? 'half-cut' : cur.dim === 1 ? 'stretch' : cur.dim === 2 ? 'square' : 'cube'}`),
      svg('text', { class: isClimb ? 'bk-lbl-warn' : 'bk-lbl-pure', x: cx, y: height - 20, 'text-anchor': 'middle' }, `wall ${whole(wallNow)}`),
      svg('text', { class: 'bk-lbl-dim', x: cx, y: height - 6, 'text-anchor': 'middle' }, `inside ${whole(bulkNow)}`)
    );
    boxSvg.replaceChildren(...parts);
  }

  /* ---------------------------------------------------------------- Render Range-3 (Card 3 Left) */

  function renderRange3() {
    const m = R3_MAP.get(r3Id) || RANGE3_MODELS[0];
    r3ModelChoice.show(r3Id);
    r3CapChoice.show(r3Cap);
    r3GapChoice.show(String(r3GapIdx));

    const ys = m.caps[r3Cap];
    const baseYs = m.chernCaps ? m.chernCaps[r3Cap] : m.baseline;
    const unsatGaps = RANGE3_GAPS.slice(0, RANGE3_UNSAT_COUNT);
    const unsatYs = ys.slice(0, RANGE3_UNSAT_COUNT);

    writeBuf(w.x_buf_ptr(), unsatGaps);
    writeBuf(w.y0_buf_ptr(), unsatYs);
    w.analyze_cap_gap(RANGE3_UNSAT_COUNT);

    const selGap = RANGE3_GAPS[r3GapIdx];
    const selSig = ys[r3GapIdx];
    const selBase = baseYs[r3GapIdx];
    const isThin = r3GapIdx >= RANGE3_UNSAT_COUNT;
    const ratio = selBase > 0 ? selSig / selBase : 0;

    put(r3Facts.values.sigma, `${selSig.toFixed(4)}${isThin ? ' (thin)' : ''}`);
    put(r3Facts.values.ratio, `${ratio.toFixed(2)}× (${m.chernCaps ? 'vs Chern' : 'vs ordinary'})`);
    put(r3Facts.values.slope, `+${w.cg_slope().toFixed(3)} · fit ${w.cg_r2().toFixed(3)}`);
    r3Facts.values.sigma.className = isThin ? 'is-warn' : 'is-live';
    r3Facts.values.ratio.className = ratio >= 1 ? 'is-live' : 'is-warn';

    r3Note.textContent = '';
    r3Note.append(el('strong', '', `${m.status}: `), `${m.highlight} ${m.note}`);

    drawRange3(m, ys, baseYs, selGap, selSig);
  }

  function drawRange3(m, ys, baseYs, selGap, selSig) {
    const width = r3Svg.clientWidth;
    const height = r3Svg.clientHeight;
    if (width < 40 || height < 40) return;
    set(r3Svg, { viewBox: `0 0 ${width} ${height}` });

    const left = 42;
    const right = width - 14;
    const top = 20;
    const bottom = height - 36;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const xLo = 0;
    const xHi = -Math.log(0.01);
    const px = (g) => left + ((-Math.log(g) - xLo) / (xHi - xLo)) * plotW;

    const allY = [...ys, ...baseYs];
    const yHi = Math.max(...allY) * 1.12;
    const py = (v) => bottom - (Math.min(yHi, Math.max(0, v)) / Math.max(1e-9, yHi)) * plotH;

    const parts = [];
    const satX = px(0.04);
    parts.push(
      svg('rect', { class: 'bk-sat-band', x: f1(satX), y: top, width: f1(right - satX), height: f1(bottom - top) }),
      svg('text', { class: 'bk-lbl-warn', x: right - 3, y: top + 12, 'text-anchor': 'end' }, 'thin slab')
    );

    for (let i = 0; i <= 4; i += 1) {
      const v = (i / 4) * yHi;
      const y = py(v);
      parts.push(
        svg('line', { class: i === 0 ? 'lk-axis' : 'bk-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, v >= 1 ? v.toFixed(1) : v.toFixed(2))
      );
    }

    for (const g of [1.0, 0.25, 0.0625, 0.01]) {
      const x = px(g);
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: 'lk-tick', x: f1(x), y: bottom + 15, 'text-anchor': g === 1.0 ? 'start' : g === 0.01 ? 'end' : 'middle' }, String(g))
      );
    }

    const fitD = [1.0, 0.0625].map((g, i) => `${i ? 'L' : 'M'}${f1(px(g))} ${f1(py(w.cg_eval(g)))}`).join('');
    parts.push(svg('path', { class: 'bk-line-fit', d: fitD }));

    const baseD = RANGE3_GAPS.map((g, i) => `${i ? 'L' : 'M'}${f1(px(g))} ${f1(py(baseYs[i]))}`).join('');
    parts.push(svg('path', { class: 'bk-line-base', d: baseD }));

    const mainD = RANGE3_GAPS.map((g, i) => `${i ? 'L' : 'M'}${f1(px(g))} ${f1(py(ys[i]))}`).join('');
    parts.push(svg('path', { class: 'bk-line-main', d: mainD }));
    for (let i = 0; i < RANGE3_GAPS.length; i += 1) {
      parts.push(svg('circle', { class: i >= RANGE3_UNSAT_COUNT ? 'bk-pt-over' : 'bk-pt-main', cx: f1(px(RANGE3_GAPS[i])), cy: f1(py(ys[i])), r: 3 }));
    }

    const limWord = r3Cap === '0.5x' ? 'half' : r3Cap === '2x' ? 'double' : 'base';
    parts.push(
      svg('line', { class: 'bk-cursor', x1: f1(px(selGap)), x2: f1(px(selGap)), y1: top, y2: bottom }),
      svg('circle', { class: 'bk-pt-now', cx: f1(px(selGap)), cy: f1(py(selSig)), r: 4.3 }),
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: 'lk-tick', x: left + 4, y: top - 5, 'text-anchor': 'start' }, `per face (${limWord}) vs ${m.chernCaps ? 'Chern' : 'ordinary'}`),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, 'energy gap (shrinking →)')
    );

    r3Svg.replaceChildren(...parts);
  }

  /* ---------------------------------------------------------------- Render 3D Thick-Slab Fading (Card 3 Right) */

  function renderDecay() {
    const f = DECAY_MAP.get(decayId) || DECAY_FIELDS[0];
    const t = f.tiers[decayTierKey] || Object.values(f.tiers)[0];
    decFieldChoice.show(decayId);
    for (const node of decTierHost.children) {
      kit.press(node, node.dataset.value === decayTierKey);
    }

    const n = t.d.length;
    writeBuf(w.x_buf_ptr(), t.d);
    writeBuf(w.y0_buf_ptr(), t.series[0]);
    writeBuf(w.y1_buf_ptr(), t.series[1]);
    writeBuf(w.y2_buf_ptr(), t.series[2]);
    w.analyze_decay_tier(n, f.mode);

    const spreadPct = 100 * w.decay_max_ptwise_spread();
    const pFinest = w.decay_param(2);
    const r2Finest = w.decay_r2(2);
    const kindWord = f.mode === 0 ? 'power' : 'rate';

    put(decFacts.values.spread, `${spreadPct.toFixed(2)}%`);
    put(decFacts.values.fit, `${kindWord} ${pFinest.toFixed(3)} · fit ${r2Finest.toFixed(4)}`);
    put(decFacts.values.verdict, `${t.pass ? 'PASS' : 'FAIL'} · ${t.wChange}`);

    decFacts.values.spread.className = spreadPct <= 15 ? 'is-good' : 'is-bad';
    decFacts.values.verdict.className = t.pass ? 'is-good' : 'is-bad';

    decNote.textContent = '';
    decNote.append(el('strong', '', `${t.verdict}: `), `${t.note} ${f.refLine}.`);

    drawDecay(f, t);
  }

  function drawDecay(f, t) {
    const width = decaySvg.clientWidth;
    const height = decaySvg.clientHeight;
    if (width < 40 || height < 40) return;
    set(decaySvg, { viewBox: `0 0 ${width} ${height}` });

    const left = 46;
    const right = width - 14;
    const top = 20;
    const bottom = height - 36;
    const plotW = Math.max(20, right - left);
    const plotH = Math.max(20, bottom - top);

    const dMin = t.d[0];
    const dMax = t.d[t.d.length - 1];
    const px = (dist) =>
      f.mode === 0
        ? left + ((Math.log(dist) - Math.log(dMin)) / Math.max(1e-9, Math.log(dMax) - Math.log(dMin))) * plotW
        : left + ((dist - dMin) / Math.max(1e-9, dMax - dMin)) * plotW;

    const allPos = t.series.flat().filter((v) => v > 0);
    const logMin = Math.floor(Math.log10(Math.min(...allPos)));
    const logMax = Math.ceil(Math.log10(Math.max(...allPos)));
    const yLo = logMin - 0.15;
    const yHi = logMax + 0.2;
    const py = (v) => bottom - ((Math.max(yLo, Math.min(yHi, Math.log10(Math.max(1e-12, v)))) - yLo) / Math.max(1e-9, yHi - yLo)) * plotH;

    const parts = [];
    const stepExp = logMax - logMin > 6 ? 2 : 1;
    for (let e = logMin; e <= logMax; e += stepExp) {
      const y = py(10 ** e);
      parts.push(
        svg('line', { class: e === logMin ? 'lk-axis' : 'bk-grid', x1: left, x2: right, y1: f1(y), y2: f1(y) }),
        svg('text', { class: 'lk-tick', x: left - 5, y: f1(y + 3.5), 'text-anchor': 'end' }, `1e${e}`)
      );
    }

    const dTicks = t.d.length <= 6 ? t.d : [1, 2, 4, 8, 12];
    for (const dt of dTicks) {
      const x = px(dt);
      parts.push(
        svg('line', { class: 'lk-axis', x1: f1(x), x2: f1(x), y1: bottom, y2: bottom + 4 }),
        svg('text', { class: 'lk-tick', x: f1(x), y: bottom + 15, 'text-anchor': dt === dMin ? 'start' : dt === dMax ? 'end' : 'middle' }, String(dt))
      );
    }

    const lineCls = ['bk-line-s0', 'bk-line-s1', 'bk-line-s2'];
    const ptCls = ['bk-pt-s0', 'bk-pt-s1', 'bk-pt-s2'];
    for (let s = 0; s < 3; s += 1) {
      const pts = [];
      for (let i = 0; i < t.d.length; i += 1) {
        if (t.series[s][i] > 0) pts.push([px(t.d[i]), py(t.series[s][i])]);
      }
      if (pts.length) {
        parts.push(svg('path', { class: lineCls[s], d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)} ${f1(y)}`).join('') }));
        for (const [x, y] of pts) parts.push(svg('circle', { class: ptCls[s], cx: f1(x), cy: f1(y), r: 2.5 }));
      }
    }

    parts.push(
      svg('path', { class: 'lk-axis', d: `M${left} ${top}V${bottom}H${right}` }),
      svg('text', { class: `${t.pass ? 'bk-lbl-pure' : 'bk-lbl-bad'} bk-lbl-bg`, x: right, y: top - 5, 'text-anchor': 'end' }, `spacings ${t.spacings.join(', ')}`),
      svg('text', { class: 'lk-tick', x: left + 4, y: top - 5, 'text-anchor': 'start' }, 'log₁₀ shared / area'),
      svg('text', { class: 'lk-tick', x: right, y: height - 4, 'text-anchor': 'end' }, f.mode === 0 ? 'slab gap d (log)' : 'slab gap d')
    );

    decaySvg.replaceChildren(...parts);
  }

  /* ---------------------------------------------------------------- Mount & resize observer */

  rebuildVariantBar();
  rebuildDecayTiers();
  renderExplorer();
  renderRange3();
  renderDecay();

  const observer = kit.sized([curveSvg, boxSvg, r3Svg, decaySvg], (node) => {
    if (node === curveSvg || node === boxSvg) {
      const sys = getSys();
      const cur = getActiveCurve();
      const lNow = sliderToL(cur);
      writeBuf(w.x_buf_ptr(), cur.sizes);
      writeBuf(w.y0_buf_ptr(), cur.perWall);
      w.analyze_curve(cur.sizes.length, cur.basisKind, cur.ringN);
      const yNow = w.interp_curve(cur.sizes.length, lNow, cur.logX);
      if (node === curveSvg) drawCurve(sys, cur, lNow, yNow);
      else drawBox(sys, cur, lNow, w.boundary_cells(cur.dim, lNow, cur.cutKind), w.bulk_cells(cur.dim, lNow));
    } else if (node === r3Svg) {
      renderRange3();
    } else if (node === decaySvg) {
      renderDecay();
    }
  });

  return {
    setPaused() {},
    destroy() {
      observer.disconnect();
    },
  };
}
