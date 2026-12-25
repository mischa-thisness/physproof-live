// PhysProof Live — Lazy Module Dossier & 3-Zone Split-Trust Renderer
// Loaded strictly on demand via import(assetUrl('/dossier_ui.js')) when inspecting a module.

const [{ COUNTS }, { MISSING, buildText, customAxioms, fig, fixed, has, percentOf, plain, sumOf }, { appendRichSpan }] = await Promise.all([
  import(`./counts_generated.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
  import(`./rich_span.js${new URL(import.meta.url).search}`),
]);

const FLAG_TRANS_TAINT = 32;
const FLAG_GUARDED = 64;
const FLAG_ND = 128;
const FLAG_PERM_GAP = 1024;
const FLAG_UNSAFE = 2048;

/** What Lean's ProbeDegenerate found in one statement, in the words that the tooltip dossier.degen explains. */
function findingsOf({ syntacticallyVacuous, cheaplyProvable, unusedExplicitBinders }) {
  const found = [];
  if (syntacticallyVacuous) found.push('says nothing (vacuous)');
  if (cheaplyProvable) found.push(`\`${cheaplyProvable}\` proves it at once`);
  if (unusedExplicitBinders?.length) found.push(`never uses ${unusedExplicitBinders.map((name) => `\`${name}\``).join(', ')}`);
  return found.join('; ') || 'reason not recorded';
}

export function createDossierUi(ctx) {
  const MAX_DOSSIER_SHARDS = 2;
  const MAX_CACHED_MODULES = 48;
  const dossierShardCache = new Map(); // areaSlug -> Promise<shardDoc | null> (LRU <= 2, evicts null failures)
  const moduleEntryCache = new Map(); // modPath -> { entry, head_sha } (LRU <= 48, prevents multi-MB heap pinning)
  let dossierCssLoaded = false;

  function ensureDossierCss() {
    if (dossierCssLoaded || typeof document === 'undefined') return;
    dossierCssLoaded = true;
    if (document.getElementById('lv-css-link')) return;
    const link = document.createElement('link');
    link.id = 'lv-css-link';
    link.rel = 'stylesheet';
    link.href = ctx.assetUrl('/lean_viewer.css');
    document.head.appendChild(link);
  }

  /** The topic tours that stop at this page: where it stands, and the way to the stops around it. */
  async function appendTours(host, modPath) {
    const slot = document.createElement('div');
    slot.className = 'md-tours';
    host.appendChild(slot);
    const { toursOf } = await import(ctx.assetUrl('/tours.js')).catch(() => ({}));
    for (const { tour, at } of toursOf?.(modPath) || []) {
      const card = document.createElement('div');
      card.className = 'md-v3-card is-tour';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = `TOUR · ${tour.title} · STOP ${at + 1} OF ${tour.stops.length}`;
      const about = document.createElement('div');
      about.className = 'md-prose-sub';
      about.textContent = tour.about;
      const why = document.createElement('div');
      why.className = 'md-prose';
      why.textContent = tour.stops[at].why;
      const nav = document.createElement('div');
      nav.className = 'md-v3-gloss-row';
      for (const [label, stop] of [['← BACK', tour.stops[at - 1]], ['NEXT →', tour.stops[at + 1]]]) {
        const id = stop && ctx.getPathToRowId()?.get(stop.module);
        if (id === undefined) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'md-v3-gloss-btn';
        btn.textContent = `${label} ${stop.why}`;
        btn.setAttribute('aria-label', `${label === 'NEXT →' ? 'Next' : 'Previous'} stop of the tour: ${stop.why}`);
        btn.addEventListener('click', () => ctx.openModuleDossier(id));
        nav.appendChild(btn);
      }
      card.append(hdr, about, why, nav);
      slot.appendChild(card);
    }
  }

  /** `0.940 ± 0.011 ± 0.004`: the value, then the errors that the paper gives. */
  function measuredText(b) {
    const eb = b.error_budget || {};
    const errors = [eb.stat_1sigma, eb.sys_1sigma]
      .map((e) => String(e || '').replace(/^combined_only \((.*)\)$/, '$1'))
      .filter((e) => /\d/.test(e));
    return [b.measured_value, ...errors].join(' ± ');
  }

  function hydrateWireDossierJs(rawRd, modPath, kt = {}, ek = {}) {
    if (!rawRd || typeof rawRd !== 'object') return null;
    const doc = { ...rawRd };
    doc.module = doc.module || modPath;
    doc.coverage_tier = doc.coverage_tier || 'standard';
    if (Array.isArray(doc.summary) && doc.summary.length >= 3) {
      doc.summary = {
        plain_thesis: String(doc.summary[0] || ''),
        formal_envelope: String(doc.summary[1] || ''),
        proof_engine: String(doc.summary[2] || ''),
      };
    }
    const spdxLic = kt?.spdx?.license || 'CC0-1.0';
    doc.provenance = {
      dossier_version: 'research_v3',
      code_license: spdxLic,
      upstream_code: kt?.spdx?.upstream_code || null,
      ...(doc.provenance || {}),
    };
    if (Array.isArray(doc.literature) && doc.literature.length >= 4) {
      const bks = Array.isArray(doc.literature[0]) && doc.literature[0].length ? doc.literature[0] : ['PhysProof2026'];
      const orig = Array.isArray(doc.literature[1]) ? doc.literature[1] : [bks[0], 'Sec. 1', 'Foundational origin'];
      const src = Array.isArray(doc.literature[4]) ? doc.literature[4] : [bks[bks.length - 1], modPath.split('.').pop(), 'Direct Lean 4 formalization'];
      doc.literature = {
        bib_keys: bks,
        lineage: {
          origin: { bib_key: String(orig[0] || bks[0]), ref: String(orig[1] || 'Sec. 1'), role: String(orig[2] || 'Foundational origin') },
          direct_formalized_source: { bib_key: String(src[0]), ref: String(src[1]), role: String(src[2]) },
          modern_refinements: (Array.isArray(doc.literature[5]) ? doc.literature[5] : []).map((r) => ({ bib_key: String(r[0]), ref: String(r[1]), role: String(r[2]) })),
        },
        hypothesis_delta: String(doc.literature[2] || ''),
        ecosystem_parity: {
          // The compact form has the class only. An empty cell must not read as a search that found nothing.
          novelty_class: String(doc.literature[3] || 'not recorded'),
        },
      };
    }
    if (Array.isArray(doc.empirical) && doc.empirical.length >= 5) {
      const et = String(doc.empirical[0] || ek?.tier || 'E0');
      doc.empirical = {
        tier: et,
        modality: et === 'E0' ? 'none' : String(doc.empirical[1] || 'direct_experiment'),
        observable: et === 'E0' ? null : doc.empirical[2],
        e3_kernel_witnesses: Array.isArray(ek?.e3_witnesses) ? ek.e3_witnesses : [],
        corpus_validation_links: [],
        // Same order as `_wire_benchmark` in scripts/metadata_v2.py.
        benchmarks: (Array.isArray(doc.empirical[5]) ? doc.empirical[5] : []).map((r) => ({
          experiment: r[0], method_apparatus: r[1], measured_value: r[2],
          error_budget: { stat_1sigma: r[3], sys_1sigma: r[4] },
          agreement_sigma: r[5], year: r[6], bib_key: r[7], citation_key: r[8], indirect_downstream: Boolean(r[9]),
        })),
        regime_and_breakdown: {
          validity_envelope: String(doc.empirical[3] || ''),
          where_idealization_breaks: Array.isArray(doc.empirical[4]) ? doc.empirical[4] : [],
          missing_omnibus_upgrade: null,
        },
      };
    }
    if (Array.isArray(doc.pedagogy) && doc.pedagogy.length >= 4) {
      doc.pedagogy = {
        physical_picture: String(doc.pedagogy[0] || ''),
        paper_vs_kernel_trap: String(doc.pedagogy[1] || ''),
        key_equation_ascii: String(doc.pedagogy[2] || ''),
        glossary_anchors: Array.isArray(doc.pedagogy[3]) ? doc.pedagogy[3] : [],
        try_it: String(doc.pedagogy[4] || ''),
      };
    }
    if (Array.isArray(doc.counterfactuals)) {
      doc.counterfactuals = doc.counterfactuals.map((cf) => {
        if (Array.isArray(cf) && cf.length >= 3) {
          const wk = cf.length > 3 && cf[3] ? String(cf[3]) : 'structural_boundary';
          const kw = cf.length > 4 ? cf[4] : null;
          const wm = cf.length > 5 ? cf[5] : (wk !== 'structural_boundary' && kw ? modPath : null);
          return {
            hypothesis_label: String(cf[0] || ''),
            formal_binder: String(cf[1] || ''),
            what_breaks_if_dropped: String(cf[2] || ''),
            witness_kind: wk,
            kernel_witness_decl: kw,
            witness_module: wm,
          };
        }
        return {
          witness_kind: 'structural_boundary',
          kernel_witness_decl: null,
          witness_module: null,
          ...(cf || {}),
        };
      });
    }
    if (doc.unification_pci && Array.isArray(doc.unification_pci.p) && doc.unification_pci.p.length === 3) {
      doc.unification_pci = {
        physics_weight: doc.unification_pci.p[0],
        computation_weight: doc.unification_pci.p[1],
        information_weight: doc.unification_pci.p[2],
        unification_role: String(doc.unification_pci.r || 'domain_theorem'),
        primary_pillar: kt?.gut_pci?.pillar,
        cross_pillar_bridges: Array.isArray(doc.unification_pci.b) ? doc.unification_pci.b : [],
      };
    }
    if (Array.isArray(doc.metrology_si) && doc.metrology_si.length >= 7) {
      doc.metrology_si = {
        si_dimensions: String(doc.metrology_si[0] || ''),
        codata_or_pdg_anchor: String(doc.metrology_si[1] || ''),
        characteristic_lab_scale: String(doc.metrology_si[2] || ''),
        breakdown_scale: String(doc.metrology_si[3] || ''),
        falsification_protocol: {
          observable_inequality: String(doc.metrology_si[4] || ''),
          apparatus_class: String(doc.metrology_si[5] || ''),
          refuting_outcome: String(doc.metrology_si[6] || ''),
          executable_check_ref: doc.metrology_si.length > 7 ? doc.metrology_si[7] : null,
        },
      };
    }
    if (Array.isArray(doc.ai_rlvr) && doc.ai_rlvr.length >= 4) {
      doc.ai_rlvr = {
        license_signal: spdxLic === 'CC0-1.0' ? 'CC0-1.0:ai-train=yes' : 'Apache-2.0:attribution-required',
        headline_decl: String(doc.ai_rlvr[0] || ''),
        informal_claim: String(doc.summary?.plain_thesis || ''),
        key_tactic_idioms: Array.isArray(doc.ai_rlvr[1]) ? doc.ai_rlvr[1] : [],
        anti_goodhart_lesson: String(doc.ai_rlvr[2] || ''),
        difficulty_tier: String(doc.ai_rlvr[3] || 'grad_research'),
      };
    }
    return doc;
  }

  function cacheModuleEntry(modPath, entry, headSha = '') {
    if (!modPath || !entry) return;
    if (moduleEntryCache.has(modPath)) moduleEntryCache.delete(modPath);
    moduleEntryCache.set(modPath, { entry, head_sha: headSha });
    while (moduleEntryCache.size > MAX_CACHED_MODULES) {
      const oldest = moduleEntryCache.keys().next().value;
      if (oldest !== undefined) moduleEntryCache.delete(oldest);
      else break;
    }
  }

  function areaToDossierSlug(areaName) {
    return (
      String(areaName || 'root')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'root'
    );
  }

  function ensureDossierShardLoaded(areaName) {
    const slug = areaToDossierSlug(areaName);
    if (dossierShardCache.has(slug)) {
      const hit = dossierShardCache.get(slug);
      dossierShardCache.delete(slug);
      dossierShardCache.set(slug, hit);
      return hit;
    }
    const p = fetch(ctx.assetUrl(`/dossier-${slug}.json`))
      .then((r) => (r.ok ? r : fetch(ctx.assetUrl(`/data/dossier-${slug}.json`))))
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null)
      .then((doc) => {
        if (!doc && dossierShardCache.get(slug) === p) dossierShardCache.delete(slug);
        return doc;
      });
    dossierShardCache.set(slug, p);
    while (dossierShardCache.size > MAX_DOSSIER_SHARDS) {
      const oldest = dossierShardCache.keys().next().value;
      if (oldest !== undefined) dossierShardCache.delete(oldest);
      else break;
    }
    return p;
  }

  async function renderModuleDossier(modId, targetEl = null) {
    ensureDossierCss();
    const rows = ctx.getRows();
    const mdBodyEl = targetEl || ctx.mdBodyEl;
    if (!mdBodyEl || modId < 0 || modId >= rows.length) return;
    if (targetEl) targetEl.dataset.dossierModId = String(modId);
    const m = rows[modId];
    const meta = ctx.getMeta();

    const renderBody = (dossierEntry, shardDoc, missingFile = null) => {
      if (targetEl ? targetEl.dataset.dossierModId !== String(modId) : ctx.getOpenDossierId() !== modId) return;
      const proofMap = ctx.getProofMap();
      const tagsByModPath = ctx.getTagsByModPath();
      const scopesByModPath = ctx.getScopesByModPath();
      const bibByKey = ctx.getBibByKey();
      const formalizationMeta = ctx.getFormalizationMeta();
      const pathToRowId = ctx.getPathToRowId();
      const frag = document.createDocumentFragment();

      const pEl = document.createElement('div');
      pEl.className = 'md-path';
      pEl.dataset.tipKey = 'dossier.header';
      pEl.textContent = m.path.replace(/\./g, '.\u200b');
      const dEl = document.createElement('div');
      dEl.className = 'md-desc';
      dEl.dataset.tipKey = 'dossier.header';
      dEl.textContent = m.desc || 'Lean 4 module';
      frag.append(pEl, dEl);
      if (missingFile) {
        const note = document.createElement('div');
        note.className = 'md-desc';
        note.textContent = `${missingFile} could not be read, so the details of this module are not shown.`;
        frag.append(note);
      }

      // Epistemic & trust badge strip
      const badges = document.createElement('div');
      badges.className = 'md-badges';
      const addBadge = (txt, cls = '') => {
        const b = document.createElement('span');
        b.className = `badge ${cls}`.trim();
        b.textContent = txt;
        badges.appendChild(b);
      };
      if (m.sorrys > 0) addBadge(`ROOT SORRY:${m.sorrys} · BLAST ↓${m.blast}`, 'c-sorry');
      else if (m.axioms > 0) addBadge(`ROOT AXIOM:${m.axioms} · BLAST ↓${m.blast}`, 'c-ax');
      else if (m.flags & FLAG_TRANS_TAINT) addBadge(`TRANSITIVELY TAINTED · ${m.debtHop} HOP${m.debtHop === 1 ? '' : 'S'}`, 'c-sorry');
      else if (m.vendored) addBadge('VENDORED CLOSURE');
      else addBadge('✓ 100% TRANSITIVE KERNEL PURE', 'c-pure');

      if (m.flags & FLAG_GUARDED) addBadge(`assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}`, 'c-pure');
      if (m.flags & FLAG_ND) addBadge('! native_decide (compiler trust)', 'c-ax');
      if (m.flags & FLAG_UNSAFE) addBadge('! UNSAFE', 'c-ax');
      if (m.flags & FLAG_PERM_GAP) addBadge('OPEN PROBLEM / FORMALIZATION GAP', 'c-sorry');
      if (m.scopeGrade) addBadge(`SCOPE · ${m.scopeGrade.toUpperCase()}`, ctx.scopeGradeClass(m.scopeGrade));
      if (proofMap.has(m.path)) addBadge('NANODA_LIB WASM VERIFIABLE', 'c-pure');
      const silMatch = ctx.siliconTheoryMap.get(m.path);
      if (silMatch) addBadge(`SILICON · ${silMatch.label.toUpperCase()}`, 'c-live');
      frag.appendChild(badges);

      // Structural KPI grid (omits redundant SCOPE GRADE / TRUST SURFACE cells since Contract Card renders directly below)
      const hasContractCard = true;
      const kpis = document.createElement('div');
      kpis.className = 'md-kpis';
      const cells = [
        ['LOC', m.locStr],
        ['THMS / DECLS', `${m.theorems}/${m.decls} (${m.thmPctStr})`],
        ['PROOF DEPTH', `${m.depthStr} / L${plain(meta?.stats?.max_depth)}`],
        ['IN / OUT', m.impStr],
        ['BLAST / CONE', m.blastStr],
        ['AGE / CHURN', `${m.ageStr} · ${m.commits} rev`],
      ];
      if (!hasContractCard) {
        cells.push(
          ['SCOPE GRADE', m.scopeGrade ? m.scopeGrade.toUpperCase() : '—'],
          ['TRUST SURFACE', m.trustStr]
        );
      }
      for (const [k, v] of cells) {
        const c = document.createElement('div');
        c.className = 'md-kpi';
        const ek = document.createElement('span');
        ek.className = 'k';
        ek.textContent = k;
        const ev = document.createElement('span');
        ev.className = 'v';
        ev.textContent = v;
        c.append(ek, ev);
        kpis.appendChild(c);
      }
      frag.appendChild(kpis);

      // Compile-Time Assumption & Trust Contract Card (100% deterministic from PPL3 + shards + meta.trust_surface)
      const shardModEarly = shardDoc?.modules?.[m.path] || null;
      const ktEarly = shardModEarly?.kernel_truth || null;
      const mScopesEarly = scopesByModPath.get(m.path);
      const prEarly = proofMap.get(m.path);
      const contractCard = document.createElement('section');
      contractCard.className = 'md-contract';
      contractCard.setAttribute('aria-label', 'Compile-Time Assumption and Trust Contract');
      const cHdr = document.createElement('div');
      cHdr.className = 'md-sec-hdr';
      cHdr.dataset.tipKey = 'dossier.sec.contract';
      const cTitle = document.createElement('span');
      cTitle.textContent = 'ASSUMPTION & TRUST CONTRACT';
      const cTrustLink = document.createElement('a');
      cTrustLink.className = 'st-link';
      cTrustLink.href = meta?.trust_surface?.physproof?.trust_url || 'https://github.com/mischa-thisness/PhysProof/blob/main/TRUST.md';
      cTrustLink.target = '_blank';
      cTrustLink.rel = 'noopener';
      cTrustLink.textContent = 'TRUST.md ↗';
      cHdr.append(cTitle, cTrustLink);
      contractCard.appendChild(cHdr);

      const addContractRow = (label, value, cls = '') => {
        const row = document.createElement('div');
        row.className = 'md-contract-row';
        const kEl = document.createElement('span');
        kEl.className = 'md-ck';
        kEl.textContent = label;
        const vEl = document.createElement('span');
        vEl.className = `md-cv ${cls}`.trim();
        vEl.textContent = value;
        row.append(kEl, vEl);
        contractCard.appendChild(row);
      };

      const axRaw = ktEarly?.axioms;
      const nonStdAx = customAxioms(axRaw);
      let axSummary;
      let axCls = 'c-pure';
      let contractIsStandardAxioms = false;
      if (nonStdAx) {
        if (nonStdAx.length === 0) {
          axSummary = axRaw.length
            ? `Standard kernel only (${axRaw.join(', ')})`
            : '0 axioms (pure intuitionistic kernel)';
          contractIsStandardAxioms = true;
        } else {
          axSummary = `Non-standard (${nonStdAx.length}): ${nonStdAx.slice(0, 4).join(', ')}${nonStdAx.length > 4 ? '…' : ''}`;
          axCls = nonStdAx.includes('sorryAx') ? 'c-sorry' : 'c-ax';
        }
      } else if (m.sorrys > 0 || m.axioms > 0 || (m.flags & FLAG_TRANS_TAINT)) {
        const bits = [];
        if (m.sorrys > 0) bits.push(`${m.sorrys} local sorry`);
        if (m.axioms > 0) bits.push(`${m.axioms} custom axiom`);
        if (m.flags & FLAG_TRANS_TAINT) bits.push(`tainted ${m.debtHop} hop${m.debtHop === 1 ? '' : 's'} upstream`);
        axSummary = bits.join(' · ');
        axCls = m.sorrys > 0 || (m.flags & FLAG_TRANS_TAINT) ? 'c-sorry' : 'c-ax';
      } else {
        axSummary = `${m.vendored ? 'Vendored external closure' : 'No sorry, no custom axiom, no tainted import'} · list of axioms not loaded`;
      }
      if (m.flags & FLAG_GUARDED) {
        axSummary += ` · assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}`;
      }
      addContractRow('AXIOMS', axSummary, axCls);

      const ppTs = meta?.trust_surface?.physproof || {};
      const repoEscapes = [ppTs.implemented_by, ppTs.csimp, ppTs.extern, ppTs.unsafe, ppTs.native_decide_hits];
      const [implBy, csimp, extern, unsafe, nativeDecide] = repoEscapes.map(plain);
      const escTxt = (m.flags & FLAG_UNSAFE)
        ? 'UNSAFE declaration present (flagged)'
        : (m.flags & FLAG_ND)
          ? `Pinned native_decide (Lean compiler trust · ${nativeDecide}/${plain(ppTs.native_decide_ceiling)} repo ceiling) · ${plain(ppTs.forbidden_total)} impl_by/csimp/extern`
          : `Whole repository: ${implBy} impl_by · ${csimp} csimp · ${extern} @[extern] · ${unsafe} unsafe · ${nativeDecide} native_decide`;
      const escCls = (m.flags & (FLAG_ND | FLAG_UNSAFE)) ? 'c-ax' : repoEscapes.every((n) => n === 0) ? 'c-pure' : '';
      addContractRow('ESCAPES', escTxt, escCls);

      let scopeTxt;
      let scopeCls = '';
      if (m.flags & FLAG_PERM_GAP) {
        scopeTxt = 'Permanent research frontier (PermanentSorryRegistry.lean) — intentionally open';
        scopeCls = 'c-sorry';
      } else if (mScopesEarly?.length) {
        const grades = [...new Set(mScopesEarly.map((s) => s.grade.toUpperCase()))].join(', ');
        const firstDetail = (mScopesEarly[0].detail || '').trim();
        scopeTxt = firstDetail ? `[${grades}] ${firstDetail.slice(0, 120)}${firstDetail.length > 120 ? '…' : ''}` : `[${grades}] Logged in HeadlineScopeLedger.lean`;
        scopeCls = ctx.scopeGradeClass(mScopesEarly[0].grade);
      } else if (m.sorrys > 0) {
        scopeTxt = `Active formalization debt (${m.sorrys} sorry · blast ↓${m.blast})`;
        scopeCls = 'c-sorry';
      } else {
        scopeTxt = `Compiled Lean 4 theorem module · 0 local sorry · ${m.theorems} theorems`;
        scopeCls = 'c-pure';
      }
      addContractRow('SCOPE', scopeTxt, scopeCls);

      let planeTxt;
      let planeCls = '';
      if (prEarly) {
        planeTxt = `Plane W (Browser Wasm) · nanoda_lib independent closure (${prEarly.key})`;
        planeCls = 'c-pure';
      } else if (silMatch) {
        planeTxt = `Plane W + B3 Silicon Bridge · ${silMatch.label} (${silMatch.block})`;
        planeCls = 'c-live';
      } else if (ktEarly?.proof_mass?.nanoda_closure_est_kb) {
        planeTxt = `Plane C (Lean ${COUNTS.lean_version} + Mathlib CI) · est. export closure ~${ctx.fmtCompactNum(ktEarly.proof_mass.nanoda_closure_est_kb)} KB`;
      } else {
        planeTxt = `Plane C (Lean ${COUNTS.lean_version} + Mathlib CI kernel)`;
      }
      addContractRow('PLANE', planeTxt, planeCls);
      frag.appendChild(contractCard);

      // Upstream culprits (if transitively tainted)
      if (dossierEntry?.culprits?.length) {
        const sec = document.createElement('div');
        sec.className = 'md-sec';
        const hdr = document.createElement('div');
        hdr.className = 'md-sec-hdr';
        hdr.dataset.tipKey = 'dossier.sec.culprits';
        hdr.textContent = 'UPSTREAM DEBT CULPRITS (CLICK TO INSPECT)';
        const list = document.createElement('div');
        list.className = 'md-culp-list';
        for (const cp of dossierEntry.culprits) {
          const cb = document.createElement('button');
          cb.type = 'button';
          cb.className = 'md-culp-btn';
          cb.dataset.leanMod = cp;
          cb.textContent = cp.replace(/^PhysProof\./, '');
          cb.title = `${cp} — click to inspect dossier (Shift+click for Lean source)`;
          cb.addEventListener('click', (ev) => {
            if (ev.shiftKey) {
              ctx.openLeanViewer?.(cp);
              return;
            }
            const cid = pathToRowId.get(cp);
            if (cid != null) ctx.openModuleDossier(cid);
            else ctx.openLeanViewer?.(cp);
          });
          list.appendChild(cb);
        }
        sec.append(hdr, list);
        frag.appendChild(sec);
      }

      // Honest Headline Scope Ledger grades (from HeadlineScopeLedger.lean)
      const mScopes = scopesByModPath.get(m.path);
      if (mScopes && mScopes.length) {
        const sec = document.createElement('div');
        sec.className = 'md-sec';
        const hdr = document.createElement('div');
        hdr.className = 'md-sec-hdr';
        hdr.dataset.tipKey = 'dossier.sec.scope';
        hdr.textContent = `HONEST SCOPE LEDGER (${mScopes.length})`;
        sec.appendChild(hdr);
        for (const sc of mScopes) {
          const item = document.createElement('div');
          item.className = 'g-tag-item';
          const top = document.createElement('div');
          top.className = 'g-tag-top';
          const gb = document.createElement('span');
          gb.className = `badge ${ctx.scopeGradeClass(sc.grade)}`.trim();
          gb.textContent = sc.grade.toUpperCase();
          const dn = document.createElement('span');
          dn.className = 'g-tag-lbl';
          dn.textContent = sc.decl.replace(/^PhysProof\./, '');
          top.append(gb, dn);
          item.appendChild(top);
          if (sc.detail) {
            const dt = document.createElement('div');
            dt.className = 'md-scope-detail';
            dt.textContent = sc.detail;
            item.appendChild(dt);
          }
          if (sc.source) {
            const sr = document.createElement('div');
            sr.className = 'md-scope-src';
            sr.textContent = `Source: ${sc.source}`;
            item.appendChild(sr);
          }
          // Omit repetitive per-row "Kernel axioms: standard only" when identical to the Contract Card above
          if (sc.axioms?.length) {
            const axEl = document.createElement('div');
            axEl.className = 'md-scope-ax';
            axEl.textContent = `Non-std axioms (${sc.axioms.length}): ${sc.axioms.join(', ')}`;
            item.appendChild(axEl);
          } else if (sc.axioms && !contractIsStandardAxioms) {
            const axEl = document.createElement('div');
            axEl.className = 'md-scope-ax';
            axEl.textContent = 'Kernel axioms: standard only (propext, Classical.choice, Quot.sound)';
            item.appendChild(axEl);
          }
          sec.appendChild(item);
        }
        frag.appendChild(sec);
      }

      // PP-XXXX Pillar Tags & Clickable Literature / BibTeX Citations
      const mTags = tagsByModPath.get(m.path);
      if (mTags && mTags.length) {
        const sec = document.createElement('div');
        sec.className = 'md-sec';
        const hdr = document.createElement('div');
        hdr.className = 'md-sec-hdr';
        hdr.dataset.tipKey = 'dossier.sec.pillars';
        hdr.textContent = `PERMANENT PP-XXXX PILLARS (${mTags.length})`;
        sec.appendChild(hdr);
        for (const t of mTags) {
          const item = document.createElement('div');
          item.className = 'g-tag-item';
          const top = document.createElement('div');
          top.className = 'g-tag-top';
          const idB = document.createElement('span');
          idB.className = 'g-tag-id';
          idB.textContent = t.id;
          const lbl = document.createElement('span');
          lbl.className = 'g-tag-lbl';
          lbl.textContent = `${t.label} (${t.tier})`;
          top.append(idB, lbl);
          if (t.scope?.grade) {
            const sb = document.createElement('span');
            sb.className = `badge ${ctx.scopeGradeClass(t.scope.grade)}`.trim();
            sb.textContent = t.scope.grade;
            sb.title = t.scope.detail || '';
            top.appendChild(sb);
          }
          item.appendChild(top);
          if (t.refs?.length) {
            const rw = document.createElement('div');
            rw.className = 'g-tag-refs';
            for (const rf of t.refs) {
              const bibRec = rf.bib_key ? bibByKey.get(rf.bib_key) : (rf.kind === 'BIB' ? bibByKey.get(rf.id) : null);
              const tip = rf.citation || (bibRec ? `${bibRec.author || ''} (${bibRec.year || ''}) ${bibRec.title || ''}`.trim() : '');
              const url = rf.url || bibRec?.url || '';
              const prefix = rf.work_label && !['WIKIDATA', 'DOI', 'ARXIV', 'DLMF', 'STACKS', 'BIB'].includes(rf.kind)
                ? rf.work_label
                : rf.kind;
              if (url) {
                const a = document.createElement('a');
                a.className = 'g-ref-chip';
                a.href = url;
                a.target = '_blank';
                a.rel = 'noopener';
                if (tip) a.title = tip;
                a.textContent = `${prefix}:${rf.id}${rf.note ? ' · ' + rf.note : ''} ↗`;
                rw.appendChild(a);
              } else {
                const sp = document.createElement('span');
                sp.className = 'g-ref-chip';
                if (tip) sp.title = tip;
                sp.textContent = `${prefix} ${rf.id}${rf.note ? ' · ' + rf.note : ''}`;
                rw.appendChild(sp);
              }
            }
            item.appendChild(rw);
          }
          sec.appendChild(item);
        }
        frag.appendChild(sec);
      }

      // Corpus Manifest & Ecosystem Provenance (formalization.yaml v0.4 + references.bib)
      if (formalizationMeta && (mTags?.length || mScopes?.length || m.area === '(Root)')) {
        const sec = document.createElement('div');
        sec.className = 'md-sec';
        const hdr = document.createElement('div');
        hdr.className = 'md-sec-hdr';
        hdr.dataset.tipKey = 'dossier.sec.formalization';
        hdr.textContent = `FORMALIZATION.YAML (${formalizationMeta.version || 'v0.4'})`;
        const clsWrap = document.createElement('div');
        clsWrap.className = 'g-tag-refs';
        for (const ax of formalizationMeta.classification?.arxiv || []) {
          const sp = document.createElement('span');
          sp.className = 'g-ref-chip';
          sp.textContent = `arXiv:${ax}`;
          clsWrap.appendChild(sp);
        }
        for (const ms of formalizationMeta.classification?.msc2020 || []) {
          const sp = document.createElement('span');
          sp.className = 'g-ref-chip';
          sp.textContent = `MSC:${ms}`;
          clsWrap.appendChild(sp);
        }
        if (bibByKey.size > 0) {
          const sp = document.createElement('span');
          sp.className = 'g-ref-chip';
          sp.textContent = `references.bib (${bibByKey.size})`;
          clsWrap.appendChild(sp);
        }
        sec.append(hdr, clsWrap);
        if (formalizationMeta.related_formalizations?.length) {
          const relWrap = document.createElement('div');
          relWrap.className = 'g-tag-refs';
          for (const rel of formalizationMeta.related_formalizations.slice(0, 6)) {
            if (!rel?.id) continue;
            const a = document.createElement('a');
            a.className = 'g-ref-chip';
            a.href = rel.id;
            a.target = '_blank';
            a.rel = 'noopener';
            const shortRepo = rel.id.replace(/^https?:\/\/github\.com\//, '');
            a.textContent = `${shortRepo}${rel.relationship ? ' (' + rel.relationship + ')' : ''} ↗`;
            if (rel.note) a.title = rel.note;
            relWrap.appendChild(a);
          }
          sec.appendChild(relWrap);
        }
        frag.appendChild(sec);
      }

      // Colab Lean 4 Profiler card
      const cb = ctx.colabByMod.get(m.path);
      if (cb) {
        const cBox = document.createElement('div');
        cBox.className = 'g-mod-colab';
        cBox.textContent = buildText(cb);
        frag.appendChild(cBox);
      }

      // Recent Live Traces on this module (newest at top)
      const tr = ctx.liveTracesByMod.get(m.path);
      if (tr?.length) {
        const sec = document.createElement('div');
        sec.className = 'md-sec';
        const hdr = document.createElement('div');
        hdr.className = 'md-sec-hdr';
        hdr.dataset.tipKey = 'dossier.sec.traces';
        hdr.textContent = `RECENT LIVE TRACES (${tr.length})`;
        sec.appendChild(hdr);
        for (const ev of tr.slice(-4).reverse()) {
          const r = document.createElement('div');
          r.className = `g-trace-mini kind-${ev.kind || 'status'}`;
          if (ev.seq > 0) ctx.applyFreshGlow(r, ctx.mainTraceFreshAt, ev.seq, 'ev-fresh');
          const st = document.createElement('strong');
          st.textContent = `${(ev.kind || 'status').toUpperCase()} #${plain(ev.seq)} `;
          r.append(st, document.createTextNode((ev.text || '').replace(/\s+/g, ' ').slice(0, 140)));
          sec.appendChild(r);
        }
        frag.appendChild(sec);
      }

      // Actions row (duplicate GRAPH and redundant LIVE FEED removed; header hosts GRAPH & SOURCE)
      const acts = document.createElement('div');
      acts.className = 'md-actions';
      const pr = proofMap.get(m.path);
      if (pr) {
        const vb = document.createElement('button');
        vb.type = 'button';
        vb.className = 'btn btn-verify';
        vb.textContent = `VERIFY KERNEL (${pr.key})`;
        vb.addEventListener('click', () => ctx.ensureKernelDrawer(true, pr));
        acts.appendChild(vb);
      }
      if (silMatch) {
        const sb = document.createElement('button');
        sb.type = 'button';
        sb.className = 'btn btn-verify';
        sb.textContent = `SILICON (${silMatch.label})`;
        sb.addEventListener('click', () => ctx.openSiliconView(silMatch.block, 'block'));
        acts.appendChild(sb);
      }
      if (acts.childNodes.length) frag.appendChild(acts);

      // =========================================================================
      // 3-ZONE SPLIT-TRUST DOSSIER (Lazy-loaded from /dossier-<area>.json)
      // =========================================================================
      const shardMod = shardDoc?.modules?.[m.path] || moduleEntryCache.get(m.path)?.entry || null;
      if (shardDoc?.modules?.[m.path]) {
        cacheModuleEntry(m.path, shardDoc.modules[m.path], shardDoc.head_sha || '');
      }
      if (shardMod) {
        const kt = shardMod.kernel_truth || {};
        const ek = shardMod.empirical_kernel || {};
        const rd = hydrateWireDossierJs(shardMod.research_dossier || null, m.path, kt, ek);
        const dr = shardMod.drift || null;

        // ---------- GUT-PCI 100-POINT UNIFICATION SCORE & (P, C, I) SIMPLEX CARD ----------
        const gp = kt.gut_pci || null;
        const upci = rd?.unification_pci || null;
        if (gp || upci) {
          const pciCard = document.createElement('section');
          pciCard.className = 'md-v3-card is-pci';
          const pHdr = document.createElement('div');
          pHdr.className = 'md-zone-hdr';
          pHdr.dataset.tipKey = 'dossier.pci.hdr';
          const pTit = document.createElement('span');
          const pilName = String(gp?.pillar || upci?.primary_pillar || MISSING).toUpperCase();
          const roleName = String(gp?.role || upci?.unification_role || MISSING).replace(/_/g, ' ').toUpperCase();
          pTit.textContent = `GUT-PCI UNIFICATION · ${pilName}`;
          const pScore = document.createElement('span');
          const scNum = fig(gp?.score, fixed(1));
          pScore.className = `md-chip ${gp?.score >= 70 ? 'is-gold' : gp?.score >= 45 ? 'is-pure' : ''}`.trim();
          pScore.dataset.tipKey = 'dossier.pci.score';
          pScore.textContent = `${scNum} / 100 · ${roleName}`;
          pHdr.append(pTit, pScore);
          pciCard.appendChild(pHdr);

          const wArr = Array.isArray(gp?.weights) && gp.weights.length === 3
            ? gp.weights
            : [upci?.physics_weight, upci?.computation_weight, upci?.information_weight];
          const wSum = sumOf(wArr, (w) => w);
          const [wP, wC, wI] = wArr.map((w) => percentOf(w, wSum));
          const [pctP, pctC, pctI] = [wP, wC, wI].map((w) => fig(w, fixed(0, '%')));

          const svgNs = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(svgNs, 'svg');
          svg.setAttribute('class', 'md-v3-pci-svg');
          svg.dataset.tipKey = 'dossier.pci.simplex';
          svg.setAttribute('viewBox', '0 0 100 8');
          svg.setAttribute('preserveAspectRatio', 'none');
          svg.setAttribute('role', 'img');
          svg.setAttribute('aria-label', `Physics ${pctP}, Computation ${pctC}, Information ${pctI}`);
          const mkSeg = (xVal, wVal, cls) => {
            if (!(wVal > 0.05)) return;
            const rect = document.createElementNS(svgNs, 'rect');
            rect.setAttribute('x', xVal.toFixed(2));
            rect.setAttribute('y', '0');
            rect.setAttribute('width', wVal.toFixed(2));
            rect.setAttribute('height', '8');
            rect.setAttribute('class', cls);
            svg.appendChild(rect);
          };
          mkSeg(0, wP, 'md-v3-pci-p');
          mkSeg(wP, wC, 'md-v3-pci-c');
          mkSeg(wP + wC, wI, 'md-v3-pci-i');
          pciCard.appendChild(svg);

          const leg = document.createElement('div');
          leg.className = 'md-v3-pci-legend';
          leg.dataset.tipKey = 'dossier.pci.simplex';
          const addLeg = (cls, txt) => {
            const sp = document.createElement('span');
            sp.className = cls;
            sp.textContent = txt;
            leg.appendChild(sp);
          };
          addLeg('md-v3-dot-p', `● P ${pctP}`);
          addLeg('md-v3-dot-c', `● C ${pctC}`);
          addLeg('md-v3-dot-i', `● I ${pctI}`);
          if (gp && gp.s_k != null) {
            addLeg('', `S_K:${gp.s_k} S_T:${gp.s_t} S_E:${gp.s_e} S_B:${gp.s_b} S_L:${gp.s_l} × η:${gp.eta}`);
          }
          pciCard.appendChild(leg);

          if (Array.isArray(upci?.cross_pillar_bridges) && upci.cross_pillar_bridges.length > 0) {
            const cpRow = document.createElement('div');
            cpRow.className = 'md-culp-list';
            for (const cpb of upci.cross_pillar_bridges.slice(0, 3)) {
              if (!cpb?.target_module) continue;
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'md-culp-btn';
              btn.dataset.leanMod = cpb.target_module;
              btn.dataset.tipKey = 'dossier.cross_bridge';
              btn.textContent = `⇄ ${cpb.target_module.replace(/^PhysProof\./, '')}`;
              if (cpb.mechanism) btn.dataset.tipLive = cpb.mechanism;
              btn.addEventListener('click', () => {
                const tid = pathToRowId?.get(cpb.target_module);
                if (tid !== undefined && ctx.openModuleDossier) ctx.openModuleDossier(tid);
                else ctx.openLeanViewer?.(cpb.target_module);
              });
              cpRow.appendChild(btn);
            }
            if (cpRow.childNodes.length) pciCard.appendChild(cpRow);
          }
          frag.appendChild(pciCard);
        }

        // ---------- ZONE 1: KERNEL TRUTH (Layer-2 Deterministic Ground Truth) ----------
        const z1 = document.createElement('section');
        z1.className = 'md-zone md-zone-kernel';
        const z1Hdr = document.createElement('div');
        z1Hdr.className = 'md-zone-hdr';
        z1Hdr.dataset.tipKey = 'dossier.zone.kernel';
        const z1Title = document.createElement('span');
        z1Title.textContent = 'ZONE 1 · KERNEL TRUTH';
        const z1Sub = document.createElement('span');
        z1Sub.className = 'md-zone-sub';
        z1Sub.textContent = `LAYER-2 COMPILER · ${kt.spdx?.license || 'CC0-1.0'}`;
        z1Hdr.append(z1Title, z1Sub);
        z1.appendChild(z1Hdr);

        const con = kt.constructivity || {};
        const pm = kt.proof_mass || {};
        const prof = kt.profiler || {};
        const topo = kt.topology || {};
        const ea = kt.epistemic_audit || {};

        // Two-Axis Constructivity bars (Data vs Prop)
        const barGrid = document.createElement('div');
        barGrid.className = 'md-bar-grid';
        const addBar = (title, valStr, pct, barCls) => {
          const box = document.createElement('div');
          box.className = 'md-bar-box';
          const lbl = document.createElement('div');
          lbl.className = 'md-bar-lbl';
          const sL = document.createElement('span');
          sL.textContent = title;
          const sR = document.createElement('span');
          sR.textContent = valStr;
          lbl.append(sL, sR);
          const trk = document.createElement('div');
          trk.className = 'md-bar-track';
          const fill = document.createElement('div');
          fill.className = `md-bar-fill ${barCls}`.trim();
          if (has(pct)) {
            fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
            trk.appendChild(fill);
          }
          box.append(lbl, trk);
          barGrid.appendChild(box);
        };
        const share = (part, total) => `${plain(part)}/${plain(total)} (${fig(percentOf(part, total), fixed(0, '%'))})`;
        const propOnly = con.data_total === 0;
        const dPct = propOnly ? 100 : percentOf(con.data_computable, con.data_total);
        addBar(
          'DATA COMPUTABILITY',
          propOnly ? 'Prop-only' : share(con.data_computable, con.data_total),
          dPct,
          propOnly ? 'is-prop' : dPct >= 80 ? '' : dPct >= 30 ? 'is-mid' : 'is-low'
        );
        const pPct = percentOf(con.prop_constructive, con.prop_total);
        addBar(
          'PROP CONSTRUCTIVE',
          con.prop_total === 0 ? '0 thms' : share(con.prop_constructive, con.prop_total),
          pPct,
          pPct >= 80 ? '' : pPct >= 30 ? 'is-mid' : 'is-low'
        );
        z1.appendChild(barGrid);

        // Kernel telemetry KPI strip
        const kGrid = document.createElement('div');
        kGrid.className = 'md-kpis';
        const kCells = [
          ['EXTRACT CLASS', String(con.extract_class || '—').toUpperCase()],
          ['FINITE DOM', fig(percentOf(con.finite_domain_ratio, 1), fixed(0, '%'))],
          ['EXPR DAG', fig(pm.expr_dag_nodes, ctx.fmtCompactNum)],
          ['PROOF/STMT', `${fig(pm.proof_to_stmt_ratio, fixed(1, '×'))} · u${plain(pm.max_universe)}`],
          ['ELAB / KERN', prof.profiled ? `${ctx.fmtMsCompact(prof.elab_ms)} / ${ctx.fmtMsCompact(prof.kernel_ms)}` : '—'],
          ['NANODA EST', pm.nanoda_closure_est_kb ? `~${ctx.fmtCompactNum(pm.nanoda_closure_est_kb)} KB` : '—'],
          ['BLAST / REV', `↓${plain(topo.blast_size)} / ↑${plain(topo.reverse_blast_size)}`],
          ['TYPE HUB / PR', `${plain(topo.type_pagerank_q16 ?? topo.pagerank_q16)}${topo.articulation_point ? ' · AP' : ''}`],
        ];
        for (const [k, v] of kCells) {
          const c = document.createElement('div');
          c.className = 'md-kpi';
          const ek2 = document.createElement('span');
          ek2.className = 'k';
          ek2.textContent = k;
          const ev2 = document.createElement('span');
          ev2.className = 'v';
          ev2.textContent = v;
          c.append(ek2, ev2);
          kGrid.appendChild(c);
        }
        z1.appendChild(kGrid);

        // Exact Axioms + SPDX Provenance
        const axChips = document.createElement('div');
        axChips.className = 'md-chip-row';
        const axList = Array.isArray(kt.axioms) ? kt.axioms : [];
        if (axList.length) {
          for (const ax of axList.slice(0, 10)) {
            const sp = document.createElement('span');
            const isStd = ax === 'propext' || ax === 'Classical.choice' || ax === 'Quot.sound';
            sp.className = `md-chip ${isStd ? 'is-pure' : ax === 'sorryAx' ? 'is-warn' : 'is-err'}`;
            sp.dataset.tipKey = isStd ? 'dossier.chip.std_axiom' : ax === 'sorryAx' ? 'dossier.chip.sorry_ax' : 'dossier.chip.custom_axiom';
            sp.textContent = ax;
            axChips.appendChild(sp);
          }
        } else {
          const sp = document.createElement('span');
          sp.className = kt.axioms ? 'md-chip is-pure' : 'md-chip';
          sp.dataset.tipKey = 'dossier.chip.std_axiom';
          sp.textContent = kt.axioms ? '0 axioms (pure kernel)' : 'axioms not on file';
          axChips.appendChild(sp);
        }
        if (kt.spdx?.upstream_repo) {
          const sp = document.createElement('a');
          sp.className = 'md-chip is-warn';
          sp.dataset.tipKey = 'dossier.chip.spdx';
          const shortUp = kt.spdx.upstream_repo.replace(/^https?:\/\/github\.com\//, '');
          sp.href = kt.spdx.upstream_commit
            ? `https://github.com/${shortUp}/tree/${kt.spdx.upstream_commit}`
            : kt.spdx.upstream_repo;
          sp.target = '_blank';
          sp.rel = 'noopener';
          sp.textContent = `${kt.spdx.license} · ${shortUp}@${(kt.spdx.upstream_commit || '').slice(0, 8)} ↗`;
          axChips.appendChild(sp);
        }
        z1.appendChild(axChips);

        // Clickable Declaration jump list (opens paired Lean Source Viewer at declaration)
        const declNames = Array.isArray(kt.decl_names) ? kt.decl_names : [];
        if (declNames.length) {
          const dSec = document.createElement('div');
          dSec.className = 'md-sec';
          const dHdr = document.createElement('div');
          dHdr.className = 'md-sec-hdr';
          dHdr.dataset.tipKey = 'dossier.sec.decls';
          dHdr.textContent = `DECLARATIONS (${declNames.length} · CLICK TO JUMP IN SOURCE)`;
          const dList = document.createElement('div');
          dList.className = 'md-culp-list';
          for (const dn of declNames.slice(0, 18)) {
            const shortDn = String(dn).split('.').slice(-1)[0] || dn;
            const db = document.createElement('button');
            db.type = 'button';
            db.className = 'md-culp-btn';
            db.dataset.leanMod = m.path;
            db.dataset.leanDecl = dn;
            db.textContent = shortDn;
            db.title = `Jump to ${dn} in ${m.path}`;
            db.addEventListener('click', () => ctx.openLeanViewer?.(m.path, { decl: shortDn }));
            dList.appendChild(db);
          }
          dSec.append(dHdr, dList);
          z1.appendChild(dSec);
        }

        // Clickable candidate/zero-use import links
        const impAuditMods = [...new Set([
          ...(Array.isArray(topo.candidate_redundant_imports) ? topo.candidate_redundant_imports : []),
          ...(Array.isArray(topo.candidate_zero_use_imports) ? topo.candidate_zero_use_imports : []),
        ])];
        if (impAuditMods.length) {
          const iSec = document.createElement('div');
          iSec.className = 'md-sec';
          const iHdr = document.createElement('div');
          iHdr.className = 'md-sec-hdr';
          iHdr.dataset.tipKey = 'dossier.sec.imp_audit';
          iHdr.textContent = `IMPORT AUDIT REFS (${impAuditMods.length} · CLICK FOR SOURCE)`;
          const iList = document.createElement('div');
          iList.className = 'md-culp-list';
          for (const im of impAuditMods.slice(0, 12)) {
            const ib = document.createElement('button');
            ib.type = 'button';
            ib.className = 'md-culp-btn';
            ib.dataset.leanMod = im;
            ib.textContent = `⊢ ${im.replace(/^PhysProof\./, '')}`;
            ib.title = `Open ${im} in Lean 4 Source Viewer`;
            ib.addEventListener('click', () => ctx.openLeanViewer?.(im));
            iList.appendChild(ib);
          }
          iSec.append(iHdr, iList);
          z1.appendChild(iSec);
        }

        // Type-interface vs Proof-only semantic edges summary
        const semEdges = Array.isArray(kt.semantic_edges) ? kt.semantic_edges : [];
        if (semEdges.length) {
          const counted = semEdges.every((e) => has(e.type_uses));
          const typeDeps = counted ? semEdges.filter((e) => e.type_uses > 0).length : undefined;
          const proofOnly = counted ? semEdges.length - typeDeps : undefined;
          const sLine = document.createElement('div');
          sLine.className = 'md-prose-sub';
          sLine.textContent = `Semantic deps: ${plain(typeDeps)} type-interface · ${plain(proofOnly)} proof-only (${plain(sumOf(semEdges, (e) => e.const_uses))} const uses)`;
          z1.appendChild(sLine);
        }

        // Built-in adversarial guards + ProbeDegenerate findings
        if (ea.adversarial_guards?.length) {
          const gSec = document.createElement('div');
          gSec.className = 'md-prose-sub';
          gSec.textContent = `Built-in adversarial / sharpness guards (${ea.adversarial_guards.length}): ${ea.adversarial_guards.slice(0, 6).map((x) => x.split('.').slice(-1)[0]).join(', ')}${ea.adversarial_guards.length > 6 ? '…' : ''}`;
          z1.appendChild(gSec);
        }
        if (ea.degenerate_signals?.length) {
          const dBox = document.createElement('div');
          dBox.className = 'md-ceiling-banner';
          dBox.dataset.tipKey = 'dossier.degen';
          const listed = ea.degenerate_signals.map((d) => `${String(d.decl || 'unnamed statement').split('.').slice(-1)[0]} [${findingsOf(d)}]`);
          appendRichSpan(dBox, `ProbeDegenerate (${listed.length}): ${listed.join(' · ')}`);
          z1.appendChild(dBox);
        }
        frag.appendChild(z1);

        // ---------- ZONE 2: EMPIRICAL & METROLOGY (Layer-2.5 + Layer-3) ----------
        const z2 = document.createElement('section');
        z2.className = 'md-zone md-zone-empirical';
        const empTier = rd?.empirical?.tier || ek.tier || 'E0';
        const empMod = rd?.empirical?.modality || (empTier === 'E3' ? 'direct_experiment' : 'none');
        const z2Hdr = document.createElement('div');
        z2Hdr.className = 'md-zone-hdr';
        z2Hdr.dataset.tipKey = 'dossier.zone.empirical';
        const z2Title = document.createElement('span');
        z2Title.textContent = 'ZONE 2 · EMPIRICAL & METROLOGY';
        const z2Badge = document.createElement('span');
        z2Badge.className = `md-chip ${empTier === 'E3' ? 'is-pure' : empTier === 'E2' ? 'is-mag' : empTier === 'E1' ? 'is-warn' : ''}`.trim();
        z2Badge.textContent = `${empTier} · ${empMod.replace(/_/g, ' ').toUpperCase()}`;
        z2Hdr.append(z2Title, z2Badge);
        z2.appendChild(z2Hdr);

        // Permanent E3 ceiling warning (e.g., YangMillsMassGap)
        if (rd?.epistemic_audit?.permanent_e3_ceiling) {
          const cb2 = document.createElement('div');
          cb2.className = 'md-ceiling-banner';
          cb2.dataset.tipKey = 'dossier.ceiling';
          const upgCeil = rd.empirical?.regime_and_breakdown?.missing_omnibus_upgrade;
          cb2.textContent = `PERMANENT E3 CEILING: ${upgCeil?.auto_clear_when || rd.epistemic_audit?.audit_notes || 'Ineligible for E3 promotion (toy_model / open problem).'}`;
          z2.appendChild(cb2);
        }

        // What laboratories measured, next to what the theorem says
        if (rd?.empirical?.benchmarks?.length) {
          const tbl = document.createElement('table');
          tbl.className = 'md-tbl';
          const thead = document.createElement('thead');
          const htr = document.createElement('tr');
          for (const h of ['Experiment', 'GUM Measured', 'Against the theorem', 'Source']) {
            const th = document.createElement('th');
            th.textContent = h;
            htr.appendChild(th);
          }
          thead.appendChild(htr);
          tbl.appendChild(thead);
          const tbody = document.createElement('tbody');
          for (const b of rd.empirical.benchmarks) {
            const tr2 = document.createElement('tr');
            const td1 = document.createElement('td');
            td1.textContent = `${b.experiment}${b.year ? ` (${b.year})` : ''}${b.indirect_downstream ? ' [indirect]' : ''}`;
            td1.title = String(b.method_apparatus || '');
            const td2 = document.createElement('td');
            td2.textContent = measuredText(b);
            const td3 = document.createElement('td');
            td3.textContent = String(b.agreement_sigma || '');
            const td4 = document.createElement('td');
            const ck = String(b.citation_key || '');
            if (ck.startsWith('doi:')) {
              const a = document.createElement('a');
              a.className = 'g-ref-chip';
              a.href = `https://doi.org/${ck.slice(4)}`;
              a.target = '_blank';
              a.rel = 'noopener';
              a.textContent = `${b.bib_key} ↗`;
              td4.appendChild(a);
            } else if (ck.startsWith('arxiv:')) {
              const a = document.createElement('a');
              a.className = 'g-ref-chip';
              a.href = `https://arxiv.org/abs/${ck.slice(6)}`;
              a.target = '_blank';
              a.rel = 'noopener';
              a.textContent = `${b.bib_key} ↗`;
              td4.appendChild(a);
            } else {
              td4.textContent = b.bib_key || ck;
            }
            tr2.append(td1, td2, td3, td4);
            tbody.appendChild(tr2);
          }
          tbl.appendChild(tbody);
          z2.appendChild(tbl);
        }

        // E3 Kernel-Discharged Witnesses (Emerald)
        const e3List = rd?.empirical?.e3_kernel_witnesses?.length ? rd.empirical.e3_kernel_witnesses : ek.e3_witnesses || [];
        if (e3List.length) {
          for (const w of e3List.slice(0, 5)) {
            const card = document.createElement('div');
            card.className = 'md-e3-card';
            const vm = w.validation_module || w.validationModule || '';
            const vt = w.validation_theorem || w.validationTheorem || '';
            const td = w.theory_decl || w.theoryDecl || '';
            const md = w.measurement_decl || w.measurementDecl || '';
            const ck = w.citation_key || (w.doi ? `doi:${w.doi}` : '');
            card.textContent = `✓ E3 KERNEL WITNESS: ${vm.split('.').slice(-1)[0]}.${vt.split('.').slice(-1)[0]} couples ${td.split('.').slice(-1)[0]} ↔ ${md.split('.').slice(-1)[0]} (${ck})`;
            z2.appendChild(card);
          }
        }

        if (!rd?.empirical?.benchmarks?.length && empTier === 'E0') {
          const e0Txt = document.createElement('div');
          e0Txt.className = 'md-prose-sub';
          e0Txt.textContent = 'E0 (honored default) — Pure mathematical / metatheoretic / logical module. No physical observable or laboratory benchmark claimed.';
          z2.appendChild(e0Txt);
        }

        // Validity envelope & breakdown regimes + missing_omnibus_upgrade
        if (rd?.empirical?.regime_and_breakdown) {
          const rb = rd.empirical.regime_and_breakdown;
          if (rb.validity_envelope) {
            const ve = document.createElement('div');
            ve.className = 'md-prose-sub';
            ve.textContent = `Validity envelope: ${rb.validity_envelope}`;
            z2.appendChild(ve);
          }
          if (rb.where_idealization_breaks?.length) {
            const brk = document.createElement('div');
            brk.className = 'md-prose-sub';
            brk.textContent = `Breakdown regimes: ${rb.where_idealization_breaks.join(' · ')}`;
            z2.appendChild(brk);
          }
          const upg = rb.missing_omnibus_upgrade;
          if (upg && upg.status === 'open') {
            const ub = document.createElement('div');
            ub.className = 'md-upgrade-box';
            ub.dataset.tipKey = 'dossier.upgrade';
            ub.textContent = `E2 → E3 UPGRADE TARGET (${upg.target_validation_module || 'Validation/'}): ${upg.bridge_theorem_sketch || upg.auto_clear_when || ''}`;
            z2.appendChild(ub);
          }
        }

        // SI Metrology & Lab Falsification Card (Dossier v3)
        if (rd?.metrology_si) {
          const msi = rd.metrology_si;
          const fp = msi.falsification_protocol || {};
          const siCard = document.createElement('div');
          siCard.className = 'md-v3-card is-si';
          const siHdr = document.createElement('div');
          siHdr.className = 'md-zone-hdr';
          siHdr.dataset.tipKey = 'dossier.zone.si';
          const siTit = document.createElement('span');
          siTit.textContent = 'SI METROLOGY & LAB FALSIFICATION PROTOCOL';
          siHdr.appendChild(siTit);
          if (fp.executable_check_ref) {
            const exBtn = document.createElement('button');
            exBtn.type = 'button';
            exBtn.className = 'md-culp-btn';
            const shortEx = String(fp.executable_check_ref).split('.').pop() || fp.executable_check_ref;
            const e3Mod = (rd.empirical?.e3_kernel_witnesses?.[0]?.validation_module)
              || (rd.empirical?.corpus_validation_links?.[0]?.validation_module)
              || m.path;
            exBtn.dataset.leanMod = e3Mod;
            exBtn.dataset.leanDecl = shortEx;
            exBtn.dataset.tipKey = 'dossier.si_check';
            exBtn.textContent = `CHECK ⊢ ${shortEx}`;
            exBtn.addEventListener('click', () => ctx.openLeanViewer?.(e3Mod, { decl: shortEx }));
            siHdr.appendChild(exBtn);
          }
          siCard.appendChild(siHdr);
          const siGrid = document.createElement('div');
          siGrid.className = 'md-v3-si-grid';
          for (const [k, v] of [
            ['SI DIMENSIONS', msi.si_dimensions],
            ['CODATA / PDG ANCHOR', msi.codata_or_pdg_anchor],
            ['LAB SCALE', msi.characteristic_lab_scale],
            ['BREAKDOWN SCALE', msi.breakdown_scale],
            ['FALSIFICATION INEQUALITY', fp.observable_inequality],
            ['APPARATUS / REFUTATION', `${fp.apparatus_class || '—'} · ${fp.refuting_outcome || '—'}`],
          ]) {
            if (!v) continue;
            const cell = document.createElement('div');
            cell.dataset.tipKey = 'dossier.si_cell';
            const kEl = document.createElement('span');
            kEl.className = 'md-v3-si-k';
            kEl.textContent = k;
            cell.append(kEl, document.createTextNode(String(v)));
            siGrid.appendChild(cell);
          }
          siCard.appendChild(siGrid);
          z2.appendChild(siCard);
        }
        frag.appendChild(z2);

        // ---------- ZONE 3: PRIOR WORK & BRIDGE (Quarantined Layer-3 + Drift) ----------
        const z3 = document.createElement('section');
        z3.className = 'md-zone md-zone-research';
        const z3Hdr = document.createElement('div');
        z3Hdr.className = 'md-zone-hdr';
        z3Hdr.dataset.tipKey = 'dossier.zone.research';
        const z3Title = document.createElement('span');
        z3Title.textContent = 'ZONE 3 · PRIOR WORK & BRIDGE';
        const z3Badges = document.createElement('div');
        z3Badges.className = 'md-chip-row';
        if (dr?.badges?.length) {
          for (const db of dr.badges) {
            const sp = document.createElement('span');
            sp.className = `md-chip ${db === 'FRESH' ? 'is-pure' : 'is-err'}`;
            sp.textContent = db;
            z3Badges.appendChild(sp);
          }
        } else {
          const sp = document.createElement('span');
          sp.className = 'md-chip';
          sp.textContent = 'LAYER-2 ONLY';
          z3Badges.appendChild(sp);
        }
        z3Hdr.append(z3Title, z3Badges);
        z3.appendChild(z3Hdr);

        if (rd) {
          // <=120-word 3-part summary
          const sBox = document.createElement('div');
          sBox.className = 'md-prose';
          sBox.textContent = rd.summary?.plain_thesis || '';
          const sSub = document.createElement('div');
          sSub.className = 'md-prose-sub';
          sSub.textContent = `${rd.summary?.formal_envelope || ''} ${rd.summary?.proof_engine || ''}`.trim();
          z3.append(sBox, sSub);
          appendTours(z3, m.path);

          // Pedagogy & "Paper-vs-Kernel Trap" Callout + Clickable #glossary/<term> Pills (Dossier v3)
          if (rd.pedagogy) {
            const ped = rd.pedagogy;
            const hasPedContent = Boolean(
              ped.physical_picture ||
              ped.paper_vs_kernel_trap ||
              ped.key_equation_ascii ||
              (Array.isArray(ped.glossary_anchors) && ped.glossary_anchors.length > 0)
            );
            if (hasPedContent) {
            const pedCard = document.createElement('div');
            pedCard.className = 'md-v3-card is-ped';
            const pedHdr = document.createElement('div');
            pedHdr.className = 'md-sec-hdr';
            pedHdr.dataset.tipKey = 'dossier.sec.pedagogy';
            pedHdr.textContent = 'PEDAGOGY & PAPER-VS-KERNEL TRAP';
            pedCard.appendChild(pedHdr);
            if (ped.physical_picture) {
              const ppEl = document.createElement('div');
              ppEl.className = 'md-prose';
              ppEl.textContent = ped.physical_picture;
              pedCard.appendChild(ppEl);
            }
            if (ped.try_it) {
              const tiEl = document.createElement('div');
              tiEl.className = 'md-prose-sub';
              tiEl.textContent = `TRY IT · ${ped.try_it}`;
              pedCard.appendChild(tiEl);
            }
            if (ped.paper_vs_kernel_trap) {
              const trEl = document.createElement('div');
              trEl.className = 'md-v3-trap';
              trEl.dataset.tipKey = 'dossier.trap';
              trEl.textContent = `TRAP ⊢ ${ped.paper_vs_kernel_trap}`;
              pedCard.appendChild(trEl);
            }
            if (ped.key_equation_ascii) {
              const eqEl = document.createElement('pre');
              eqEl.className = 'md-v3-eq';
              eqEl.textContent = ped.key_equation_ascii;
              pedCard.appendChild(eqEl);
            }
            if (Array.isArray(ped.glossary_anchors) && ped.glossary_anchors.length > 0) {
              const gRow = document.createElement('div');
              gRow.className = 'md-v3-gloss-row';
              for (const gId of ped.glossary_anchors) {
                const gb = document.createElement('button');
                gb.type = 'button';
                gb.className = 'md-v3-gloss-btn';
                gb.dataset.tipKey = 'dossier.gloss_anchor';
                gb.textContent = `#glossary/${gId}`;
                gb.addEventListener('click', () => {
                  window.location.hash = `#glossary/${encodeURIComponent(gId)}`;
                });
                gRow.appendChild(gb);
              }
              pedCard.appendChild(gRow);
            }
            z3.appendChild(pedCard);
            }
          }

          // "Break the Theorem!" Drop-a-Hypothesis Counterfactual Table (Dossier v3)
          if (Array.isArray(rd.counterfactuals) && rd.counterfactuals.length > 0) {
            const cfCard = document.createElement('div');
            cfCard.className = 'md-v3-card is-cf';
            const cfHdr = document.createElement('div');
            cfHdr.className = 'md-sec-hdr';
            cfHdr.dataset.tipKey = 'dossier.sec.counterfactuals';
            cfHdr.textContent = 'BREAK THE THEOREM · DROP-A-HYPOTHESIS COUNTERFACTUALS';
            cfCard.appendChild(cfHdr);

            const ctbl = document.createElement('table');
            ctbl.className = 'md-tbl';
            const cth = document.createElement('thead');
            const chr = document.createElement('tr');
            for (const h of ['Hypothesis / Binder', 'What Breaks If Dropped', 'Verify']) {
              const th = document.createElement('th');
              th.textContent = h;
              chr.appendChild(th);
            }
            cth.appendChild(chr);
            ctbl.appendChild(cth);
            const ctb = document.createElement('tbody');
            for (const cf of rd.counterfactuals) {
              const trCf = document.createElement('tr');
              const tdH = document.createElement('td');
              tdH.textContent = `${cf.hypothesis_label || 'Hypothesis'} · ${cf.formal_binder || ''}`;
              const tdW = document.createElement('td');
              tdW.textContent = cf.what_breaks_if_dropped || '';
              const tdA = document.createElement('td');
              const actWrap = document.createElement('div');
              actWrap.className = 'md-v3-cf-acts';
              const wMod = cf.witness_module || m.path;
              const wDecl = cf.kernel_witness_decl ? String(cf.kernel_witness_decl).split('.').pop() : '';
              const insBtn = document.createElement('button');
              insBtn.type = 'button';
              insBtn.className = 'md-culp-btn';
              insBtn.dataset.leanMod = wMod;
              if (wDecl) insBtn.dataset.leanDecl = wDecl;
              insBtn.dataset.tipKey = 'dossier.cf_witness';
              insBtn.textContent = cf.kernel_witness_decl ? 'INSPECT WITNESS ⊢' : 'INSPECT BINDER ⊢';
              insBtn.addEventListener('click', () => {
                ctx.openLeanViewer?.(wMod, wDecl ? { decl: wDecl } : {});
              });
              actWrap.appendChild(insBtn);

              let wasmPr = proofMap.get(wMod) || proofMap.get(m.path) || null;
              if (!wasmPr && Array.isArray(rd.explorer_hooks?.wasm_proof_keys)) {
                for (const pk of rd.explorer_hooks.wasm_proof_keys) {
                  for (const cand of proofMap.values()) {
                    if (cand?.key === pk) {
                      wasmPr = cand;
                      break;
                    }
                  }
                  if (wasmPr) break;
                }
              }
              if (wasmPr) {
                const verBtn = document.createElement('button');
                verBtn.type = 'button';
                verBtn.className = 'btn btn-verify';
                verBtn.dataset.tipKey = 'dossier.verify_counterexample';
                verBtn.textContent = 'VERIFY COUNTEREXAMPLE';
                verBtn.addEventListener('click', () => ctx.ensureKernelDrawer(true, wasmPr));
                actWrap.appendChild(verBtn);
              }
              tdA.appendChild(actWrap);
              trCf.append(tdH, tdW, tdA);
              ctb.appendChild(trCf);
            }
            ctbl.appendChild(ctb);
            cfCard.appendChild(ctbl);
            z3.appendChild(cfCard);
          }

          // Lineage timeline
          const lin = rd.literature?.lineage;
          if (lin) {
            const tl = document.createElement('div');
            tl.className = 'md-timeline';
            const addTl = (role, item) => {
              if (!item) return;
              const row = document.createElement('div');
              row.className = 'md-tl-item';
              row.dataset.tipKey = 'dossier.lineage';
              const yr = document.createElement('span');
              yr.className = 'md-tl-yr';
              yr.textContent = `${role} [${item.bib_key || ''}]`;
              const txt = document.createTextNode(`${item.ref || ''} — ${item.role || ''}`);
              row.append(yr, txt);
              tl.appendChild(row);
            };
            const addNote = (label, text) => {
              if (!text) return;
              const row = document.createElement('div');
              row.className = 'md-tl-item';
              row.dataset.tipKey = 'dossier.lineage';
              const yr = document.createElement('span');
              yr.className = 'md-tl-yr';
              yr.textContent = label;
              row.append(yr, document.createTextNode(text));
              tl.appendChild(row);
            };
            addNote('HISTORY', rd.history);
            addNote('OUTSIDE REVIEW', rd.outside_review);
            addTl('ORIGIN', lin.origin);
            addTl('FORMALIZED', lin.direct_formalized_source);
            for (const mr of lin.modern_refinements || []) addTl('REFINEMENT', mr);
            for (const rf of rd.further_reading || []) {
              const row = document.createElement('div');
              row.className = 'md-tl-item';
              row.dataset.tipKey = 'dossier.lineage';
              const yr = document.createElement('span');
              yr.className = 'md-tl-yr';
              yr.textContent = 'READ';
              const a = document.createElement('a');
              a.className = 'st-link';
              const [scheme, ...rest] = String(rf.id).split(':');
              a.href = `${scheme === 'arxiv' ? 'https://arxiv.org/abs/' : 'https://doi.org/'}${encodeURI(rest.join(':'))}`;
              a.target = '_blank';
              a.rel = 'noopener';
              a.textContent = `${rf.citation} ↗`;
              row.append(yr, a);
              tl.appendChild(row);
            }
            z3.appendChild(tl);
          }

          // Cross-prover parity matrix + novelty class
          const epPar = rd.literature?.ecosystem_parity;
          if (epPar) {
            const novChip = document.createElement('div');
            novChip.className = 'md-chip-row';
            const nc = document.createElement('span');
            nc.className = 'md-chip is-pure';
            nc.dataset.tipKey = 'dossier.novelty';
            nc.textContent = `NOVELTY: ${String(epPar.novelty_class || '').replace(/_/g, ' ').toUpperCase()}`;
            novChip.appendChild(nc);
            z3.appendChild(novChip);
            const nck = rd.novelty_checked;
            const nEl = document.createElement('div');
            nEl.className = 'md-prose-sub';
            nEl.textContent = nck
              ? `Checked ${nck.date} against ${nck.searched}: ${nck.found}`
              : 'No dated search is recorded for this novelty class.';
            z3.appendChild(nEl);
          }
          if (epPar?.mathlib4) {
            const ptbl = document.createElement('table');
            ptbl.className = 'md-tbl';
            const pth = document.createElement('thead');
            const phr = document.createElement('tr');
            for (const h of ['Ecosystem', 'Parity / Prior Formalization']) {
              const th = document.createElement('th');
              th.textContent = h;
              phr.appendChild(th);
            }
            pth.appendChild(phr);
            ptbl.appendChild(pth);
            const ptb = document.createElement('tbody');
            for (const [label, val] of [
              ['Mathlib4', epPar.mathlib4],
              ['PhysLean / HepLean', epPar.physlib_physlean],
              ['Coq / Rocq', epPar.coq_rocq],
              ['Isabelle AFP', epPar.isabelle_afp],
              ['Other Lean 4', epPar.other_lean],
            ]) {
              const tr3 = document.createElement('tr');
              const tdL = document.createElement('td');
              tdL.textContent = label;
              const tdV = document.createElement('td');
              tdV.textContent = String(val || '—');
              tr3.append(tdL, tdV);
              ptb.appendChild(tr3);
            }
            ptbl.appendChild(ptb);
            z3.appendChild(ptbl);
          }

          // Quarantined Bridge Card (B0 / B1-B2 Candidate / B3 Verified)
          const br = rd.bridge || { tier: 'B0', status: 'none' };
          const bCard = document.createElement('div');
          bCard.className = `md-bridge-card ${br.tier === 'B3' ? 'is-b3' : br.tier === 'B0' ? 'is-b0' : 'is-cand'}`;
          const bTop = document.createElement('div');
          bTop.className = 'md-zone-hdr';
          const bLbl = document.createElement('span');
          bLbl.textContent =
            br.tier === 'B3'
              ? `BRIDGE · ${br.tier} VERIFIED (${String(br.target_layer || '').toUpperCase()})`
              : br.tier === 'B0'
                ? 'BRIDGE · B0 NONE (PURE THEORY)'
                : `BRIDGE · ${br.tier} CANDIDATE (${String(br.target_layer || '').toUpperCase()})`;
          const bSt = document.createElement('span');
          bSt.className = `md-chip ${br.tier === 'B3' ? 'is-gold' : br.tier === 'B0' ? '' : 'is-pure'}`;
          bSt.textContent = String(br.status || 'none').toUpperCase();
          bTop.append(bLbl, bSt);
          bCard.appendChild(bTop);

          if (br.tier === 'B0') {
            const b0Txt = document.createElement('div');
            b0Txt.className = 'md-prose-sub';
            b0Txt.textContent = 'Honored default: pure theory / continuum / metatheoretic module with no hardware or OS bridge claimed.';
            bCard.appendChild(b0Txt);
          } else {
            if (br.target_symbol) {
              const symEl = document.createElement('div');
              symEl.className = 'md-prose';
              symEl.textContent = `Target symbol: ${br.target_symbol}`;
              bCard.appendChild(symEl);
            }
            if (br.rationale) {
              const ratEl = document.createElement('div');
              ratEl.className = 'md-prose-sub';
              ratEl.textContent = br.rationale;
              bCard.appendChild(ratEl);
            }
            if (br.lean_sketch) {
              const det = document.createElement('details');
              det.className = 'md-sketch';
              const sum = document.createElement('summary');
              sum.dataset.tipKey = 'dossier.sketch';
              sum.textContent = 'Lean 4 Falsifiable Bridge Sketch';
              const pre = document.createElement('pre');
              pre.textContent = br.lean_sketch;
              det.append(sum, pre);
              bCard.appendChild(det);
            }
            const bActs = document.createElement('div');
            bActs.className = 'md-actions';
            const tlStr = String(br.target_layer || '');
            if ((tlStr.includes('silicon') || silMatch) && silMatch) {
              const bSoc = document.createElement('button');
              bSoc.type = 'button';
              bSoc.className = 'btn btn-verify';
              bSoc.textContent = `OPEN #SOC (${silMatch.label}) ↗`;
              bSoc.addEventListener('click', () => ctx.openSiliconView(silMatch.block, 'block'));
              bActs.appendChild(bSoc);
            } else if (tlStr.includes('silicon')) {
              const bSoc = document.createElement('button');
              bSoc.type = 'button';
              bSoc.className = 'btn';
              bSoc.textContent = 'OPEN #SOC ↗';
              bSoc.addEventListener('click', () => ctx.openSiliconView(null, 'block'));
              bActs.appendChild(bSoc);
            }
            if (tlStr.includes('os') || tlStr === 'isa') {
              const bRv = document.createElement('button');
              bRv.type = 'button';
              bRv.className = 'btn';
              bRv.textContent = 'OPEN #RISCV (LEAN OS) ↗';
              bRv.addEventListener('click', () => ctx.switchView('riscv'));
              bActs.appendChild(bRv);
            }
            if (bActs.childNodes.length) bCard.appendChild(bActs);
          }
          z3.appendChild(bCard);

          // AI RLVR Training Snippet Card + Copy Button & Open Next Step (Dossier v3)
          if (rd.ai_rlvr) {
            const rl = rd.ai_rlvr;
            const rlCard = document.createElement('div');
            rlCard.className = 'md-v3-card is-rlvr';
            const rlHdr = document.createElement('div');
            rlHdr.className = 'md-zone-hdr';
            rlHdr.dataset.tipKey = 'dossier.zone.rlvr';
            const rlTit = document.createElement('span');
            rlTit.textContent = `AI / RLVR VERIFIABLE TRAINING RECORD · ${String(rl.difficulty_tier || 'grad_research').replace(/_/g, ' ').toUpperCase()}`;
            const rlActs = document.createElement('div');
            rlActs.className = 'md-v3-cf-acts';
            const licChip = document.createElement('span');
            licChip.className = `md-chip ${String(rl.license_signal || '').startsWith('CC0') ? 'is-pure' : 'is-warn'}`;
            licChip.dataset.tipKey = 'dossier.rlvr_lic';
            licChip.textContent = rl.license_signal || 'CC0-1.0:ai-train=yes';
            const cpBtn = document.createElement('button');
            cpBtn.type = 'button';
            cpBtn.className = 'btn';
            cpBtn.dataset.tipKey = 'dossier.copy_rlvr';
            cpBtn.textContent = 'COPY RLVR JSONL';
            cpBtn.addEventListener('click', () => {
              const payload = JSON.stringify({
                module: m.path,
                license_signal: rl.license_signal,
                difficulty_tier: rl.difficulty_tier,
                headline_decl: rl.headline_decl,
                informal_claim: rl.informal_claim,
                key_tactic_idioms: rl.key_tactic_idioms,
                anti_goodhart_lesson: rl.anti_goodhart_lesson,
              });
              navigator.clipboard?.writeText(payload).then(() => {
                cpBtn.textContent = '✓ COPIED RLVR';
                setTimeout(() => { cpBtn.textContent = 'COPY RLVR JSONL'; }, 1800);
              }).catch(() => {});
            });
            rlActs.append(licChip, cpBtn);
            rlHdr.append(rlTit, rlActs);
            rlCard.appendChild(rlHdr);

            if (rl.headline_decl) {
              const hdBtn = document.createElement('button');
              hdBtn.type = 'button';
              hdBtn.className = 'md-culp-btn';
              const shortHd = String(rl.headline_decl).split('.').pop() || rl.headline_decl;
              hdBtn.dataset.leanMod = m.path;
              hdBtn.dataset.leanDecl = rl.headline_decl;
              hdBtn.dataset.tipKey = 'dossier.rlvr_decl';
              hdBtn.textContent = `⊢ ${rl.headline_decl}`;
              hdBtn.addEventListener('click', () => ctx.openLeanViewer?.(m.path, { decl: shortHd }));
              rlCard.appendChild(hdBtn);
            }
            if (rl.anti_goodhart_lesson) {
              const agEl = document.createElement('div');
              agEl.className = 'md-prose-sub';
              agEl.textContent = `Anti-Goodhart lesson: ${rl.anti_goodhart_lesson}`;
              rlCard.appendChild(agEl);
            }
            if (Array.isArray(rl.key_tactic_idioms) && rl.key_tactic_idioms.length > 0) {
              const tacRow = document.createElement('div');
              tacRow.className = 'md-chip-row';
              for (const t of rl.key_tactic_idioms) {
                const sp = document.createElement('span');
                sp.className = 'md-chip';
                sp.dataset.tipKey = 'dossier.rlvr_tactic';
                sp.textContent = t;
                tacRow.appendChild(sp);
              }
              rlCard.appendChild(tacRow);
            }
            z3.appendChild(rlCard);
          }

          if (rd.open_next_step) {
            const nxt = document.createElement('div');
            nxt.className = 'md-v3-next';
            nxt.dataset.tipKey = 'dossier.next';
            nxt.textContent = `NEXT FRONTIER ⊢ ${rd.open_next_step}`;
            z3.appendChild(nxt);
          }
        } else {
          const noRd = document.createElement('div');
          noRd.className = 'md-prose-sub';
          noRd.textContent =
            'Layer-2 deterministic compiler telemetry & Layer-2.5 empirical predicate are live above. Curated Layer-3 prior-work & bridge dossier is queued (zero fabricated prose).';
          z3.appendChild(noRd);
        }
        frag.appendChild(z3);
      }

      const frontierSlot = document.createElement('div');
      frontierSlot.className = 'md-frontier-slot';
      frag.appendChild(frontierSlot);
      mdBodyEl.replaceChildren(frag);

      // Strictly lazy hydration for Graduation Distance (all PhysProof modules) & What-If Discharge Impact (debt roots)
      if (!m.vendored) {
        const curModPath = m.path;
        import(ctx.assetUrl('/whatif_ui.js'))
          .then(async (wi) => {
            if (!frontierSlot.isConnected) return;
            const [grad, impact] = await Promise.all([
              wi.getModuleGradInfo(curModPath).catch(() => null),
              (m.sorrys > 0 || m.axioms > 0) ? wi.getModuleWhatIfImpact(modId, 6).catch(() => null) : Promise.resolve(null),
            ]);
            if (!frontierSlot.isConnected) return;
            const fFrag = document.createDocumentFragment();
            if (impact) {
              const card = document.createElement('div');
              card.className = 'md-frontier-card';
              const h = document.createElement('div');
              h.className = 'md-frontier-hdr';
              const ht = document.createElement('span');
              ht.className = 'c-sorry';
              ht.textContent = '◈ WHAT-IF DISCHARGE IMPACT (ui.wasm)';
              const hv = document.createElement('span');
              hv.className = impact.unlockedCount > 0 ? 'c-pure' : 'c-dim';
              hv.textContent = impact.unlockedCount > 0
                ? `+${impact.unlockedCount} trans-pure (${impact.basePct.toFixed(1)}% → ${impact.simPct.toFixed(1)}%)`
                : '+0 alone (co-blocked)';
              h.append(ht, hv);
              const desc = document.createElement('div');
              desc.className = 'md-prose-sub';
              desc.textContent = impact.unlockedCount > 0
                ? `Discharging this module alone flips ${impact.unlockedCount} project modules to 100% transitive kernel purity.`
                : 'Every downstream module is co-blocked by at least one other debt root; open the Attack Board to find the optimal discharge pair.';
              const acts = document.createElement('div');
              acts.className = 'md-frontier-row';
              const openBtn = document.createElement('button');
              openBtn.type = 'button';
              openBtn.className = 'btn btn-xs mfp-whatif md-whatif-open';
              openBtn.dataset.tipKey = 'dossier.whatif_open';
              openBtn.textContent = '◈ OPEN ATTACK BOARD';
              openBtn.addEventListener('click', (ev) => { ev.stopPropagation(); ctx.openWhatIf?.(modId); });
              acts.appendChild(openBtn);
              if (impact.unlockedCount > 0) {
                const rows = ctx.getRows();
                const unlPaths = impact.unlockedIds.map((id) => rows[id]?.path).filter(Boolean);
                const gBtn = document.createElement('button');
                gBtn.type = 'button';
                gBtn.className = 'btn btn-xs search-graph-btn';
                gBtn.dataset.tipKey = 'dossier.graph_unlocked';
                gBtn.textContent = `⌖ GRAPH UNLOCKED (+${impact.unlockedCount})`;
                gBtn.addEventListener('click', () => ctx.isolateGraphModuleSet?.(unlPaths, `Unlocked by ${curModPath.split('.').pop()}`));
                acts.appendChild(gBtn);
              }
              card.append(h, desc, acts);
              fFrag.appendChild(card);
            }
            if (grad) {
              const card = document.createElement('div');
              card.className = 'md-frontier-card';
              const h = document.createElement('div');
              h.className = 'md-frontier-hdr';
              const ht = document.createElement('span');
              ht.className = grad.tier === 0 ? 'c-pure' : grad.tier === 1 ? 'c-live' : '';
              ht.textContent = grad.tier === 0
                ? 'ZERO-MATHLIB GRADUATION READY ✓'
                : `GRADUATION DISTANCE · ${grad.tierLabel}`;
              const hv = document.createElement('span');
              hv.textContent = `${grad.tMl} Mathlib · ${grad.tTc} TauCeti (trans.)`;
              h.append(ht, hv);
              const sub = document.createElement('div');
              sub.className = 'md-prose-sub';
              sub.textContent = grad.tier === 0
                ? '0 transitive Mathlib & 0 TauCeti dependencies — structurally ready for zero-Mathlib physproof-system / nanoda_lib closure.'
                : `Direct: ${grad.dMl} Mathlib, ${grad.dTc} TauCeti · Transitive cone: ${grad.total} external file${grad.total === 1 ? '' : 's'} away from Zero-Mathlib.`;
              card.append(h, sub);
              if (grad.blockers.length > 0) {
                const crow = document.createElement('div');
                crow.className = 'md-frontier-row';
                for (const blk of grad.blockers.slice(0, 6)) {
                  const cb = document.createElement('button');
                  cb.type = 'button';
                  cb.className = 'md-grad-chip';
                  cb.dataset.leanMod = blk;
                  cb.dataset.tipKey = 'dossier.grad_blocker';
                  cb.textContent = `↗ ${blk.replace(/^(?:Mathlib|TauCeti)\./, (p) => (p === 'Mathlib.' ? 'ML.' : 'TC.'))}`;
                  cb.dataset.tipLive = `Open external blocker ${blk} in Lean Source Viewer`;
                  cb.addEventListener('click', () => ctx.openLeanViewer?.(blk, { pushHistory: true }));
                  crow.appendChild(cb);
                }
                card.appendChild(crow);
              }
              const fRow = document.createElement('div');
              fRow.className = 'md-frontier-row';
              const b0 = document.createElement('button');
              b0.type = 'button'; b0.className = 'btn btn-xs'; b0.dataset.tipKey = 'dossier.grad_zero'; b0.textContent = `ZERO-ML (${plain(grad.summary?.zero_mathlib)})`;
              b0.addEventListener('click', () => ctx.filterGrad?.('zero'));
              const b1 = document.createElement('button');
              b1.type = 'button'; b1.className = 'btn btn-xs'; b1.dataset.tipKey = 'dossier.grad_near'; b1.textContent = `NEAR-0 ≤5 (${plain(grad.summary?.near_zero_le5)})`;
              b1.addEventListener('click', () => ctx.filterGrad?.('near'));
              fRow.append(b0, b1);
              card.appendChild(fRow);
              fFrag.appendChild(card);
            }
            frontierSlot.replaceChildren(fFrag);
          })
          .catch(() => {});
      }
    };

    const cachedHit = moduleEntryCache.get(m.path);
    renderBody(ctx.getDossiersByModPath().get(m.path) || null, cachedHit ? { modules: { [m.path]: cachedHit.entry } } : null);
    const areaName = m.area || meta?.areas?.find((a) => a.id === m.areaId)?.name || 'root';
    const [loadedShard] = await Promise.all([
      cachedHit ? Promise.resolve({ head_sha: cachedHit.head_sha, modules: { [m.path]: cachedHit.entry } }) : ensureDossierShardLoaded(areaName),
      !ctx.getTagsByModPath().size && !ctx.getDossiersByModPath().size
        ? ctx.ensureTagsManifestLoaded()
        : Promise.resolve(null),
    ]);
    renderBody(ctx.getDossiersByModPath().get(m.path) || null, loadedShard, loadedShard ? null : `/dossier-${areaToDossierSlug(areaName)}.json`);
  }

  function renderExternalModuleDossier(info, targetEl = null) {
    const mdBodyEl = targetEl || ctx.mdBodyEl;
    if (!mdBodyEl || !info) return;
    const modPath = String(info.modPath || info.relPath || 'Lean Module');
    const relPath = String(info.relPath || '');
    const repo = info.repo || 'system';
    const meta = ctx.getMeta?.();
    const proofMap = ctx.getProofMap?.() || new Map();
    const analysis = info.analysis || null;
    const lint = analysis?.lint || null;

    const isIsa = /^isa\//i.test(relPath) || modPath.startsWith('PhysProofISA.');
    const isSoc = /^silicon\//i.test(relPath) || modPath.startsWith('PhysProofSoC.');
    const isInt = /^integration\//i.test(relPath) || modPath.startsWith('PhysProofSystem.');
    const isOs = /^os(?:-aeneas)?\//i.test(relPath) || modPath.startsWith('PhysProofOS.');
    const EXT_REPOS = {
      physproof: ['mischa-thisness/PhysProof', 'L6 THEORY', 'CC0-1.0', true],
      system: ['mischa-thisness/physproof-system', isSoc ? 'L2 SILICON' : isInt ? 'L2↔L4 INT' : isIsa ? 'L3 RV64GC ISA' : 'L4 LEAN OS', 'MIT', true],
      live: ['mischa-thisness/physproof-live', 'L7 OBSERVATORY', 'MIT', true],
      forge: ['mischa-thisness/physproof-forge', 'L6 FORGE', 'MIT', true],
      mathlib4: ['leanprover-community/mathlib4', 'UPSTREAM MATHLIB', 'Apache-2.0', false],
      batteries: ['leanprover-community/batteries', 'UPSTREAM BATTERIES', 'Apache-2.0', false],
      aesop: ['leanprover-community/aesop', 'UPSTREAM AESOP', 'Apache-2.0', false],
      quote4: ['leanprover-community/quote4', 'UPSTREAM QQ', 'Apache-2.0', false],
      proofwidgets4: ['leanprover-community/ProofWidgets4', 'UPSTREAM WIDGETS', 'Apache-2.0', false],
      'import-graph': ['leanprover-community/import-graph', 'IMPORT GRAPH TOOL', 'Apache-2.0', false],
      leansearchclient: ['leanprover-community/LeanSearchClient', 'UPSTREAM SEARCH', 'Apache-2.0', false],
      plausible: ['leanprover-community/plausible', 'UPSTREAM PLAUSIBLE', 'Apache-2.0', false],
      'lean4-cli': ['leanprover/lean4-cli', 'UPSTREAM CLI', 'Apache-2.0', false],
      lean4: ['leanprover/lean4', 'LEAN 4 CORE', 'Apache-2.0', false],
      tauceti: ['TauCetiProject/TauCeti', 'UPSTREAM TAUCETI', 'Apache-2.0', false],
      nanoda: ['ammkrn/nanoda_lib', 'L5 KERNEL', 'Apache-2.0', false],
    };
    const [repoFull, layerShort, repoLic, isFirstParty] = EXT_REPOS[repo] || ['mischa-thisness/PhysProof', 'L6 THEORY', 'CC0-1.0', true];
    const repoSlug = repoFull.split('/').pop() || repoFull;
    const layerDesc = isSoc
      ? 'PhysProof-SoC formally modelled RTL & hardware refinement module (zero-Mathlib Lean 4)'
      : isInt
        ? 'PhysProof-System silicon-to-firmware lowering & integration proof (zero-Mathlib Lean 4)'
        : isIsa
          ? 'PhysProof-System RV64GC ISA formal specification & constant-time proof (zero-Mathlib Lean 4)'
          : isOs
            ? 'PhysProof-System verified firmware & Stage-3 Sv39 microkernel module (zero-Mathlib Lean 4)'
            : !isFirstParty
              ? `Pinned upstream Lean 4 ecosystem source (${repoFull} · ${repoLic})`
              : 'Lean 4 formalization module';

    const frag = document.createDocumentFragment();
    const pEl = document.createElement('div');
    pEl.className = 'md-path';
    pEl.textContent = modPath.replace(/\./g, '.\u200b');

    let docSummary = layerDesc;
    const modDoc = analysis?.docBlocks?.find((b) => b.isMod) || analysis?.docBlocks?.[0];
    if (modDoc?.text) {
      const firstLine = modDoc.text
        .split('\n')
        .map((s) => s.replace(/^#+\s*/, '').trim())
        .find((s) => s.length > 0);
      if (firstLine) docSummary = firstLine.slice(0, 180) + (firstLine.length > 180 ? '…' : '');
    }
    const dEl = document.createElement('div');
    dEl.className = 'md-desc';
    dEl.textContent = docSummary;
    frag.append(pEl, dEl);

    const matchingProofs = [];
    for (const [k, pr] of proofMap.entries()) {
      if (k === modPath || pr?.module === modPath) matchingProofs.push(pr);
    }

    const badges = document.createElement('div');
    badges.className = 'md-badges';
    const addBadge = (txt, cls = '') => {
      const b = document.createElement('span');
      b.className = `badge ${cls}`.trim();
      b.textContent = txt;
      badges.appendChild(b);
    };
    addBadge(`${repoSlug.toUpperCase()} · ${layerShort}`, 'c-live');
    if (lint) {
      if (lint.sorrys.length > 0) addBadge(`SORRY:${lint.sorrys.length}`, 'c-sorry');
      else if (lint.axioms.length > 0) addBadge(`AXIOM:${lint.axioms.length}`, 'c-ax');
      else addBadge('✓ 0 SORRY · 0 CUSTOM AXIOM', 'c-pure');
      if (lint.guards.length > 0) addBadge(`assert_pure_kernel ×${lint.guards.length}`, 'c-pure');
      if (lint.nativeDecide.length > 0) addBadge(`! native_decide ×${lint.nativeDecide.length}`, 'c-ax');
      if (lint.escapes.length > 0) addBadge(`! ESCAPE ×${lint.escapes.length}`, 'c-ax');
    } else {
      addBadge('SCANNING SOURCE…');
    }
    if (matchingProofs.length > 0) addBadge('NANODA_LIB WASM VERIFIABLE', 'c-pure');
    frag.appendChild(badges);

    const kpis = document.createElement('div');
    kpis.className = 'md-kpis';
    const cells = [
      ['REPO', repoSlug],
      ['LAYER', layerShort],
      ['LOC', analysis ? analysis.lines.length.toLocaleString() : '…'],
      ['THMS / DECLS', lint ? `${lint.theorems}/${lint.decls}` : '…'],
      ['SORRY / AXIOM', lint ? `${lint.sorrys.length} / ${lint.axioms.length}` : '…'],
      ['GUARDS / !ND', lint ? `${lint.guards.length} / ${lint.nativeDecide.length}` : '…'],
    ];
    for (const [k, v] of cells) {
      const c = document.createElement('div');
      c.className = 'md-kpi';
      const ek = document.createElement('span');
      ek.className = 'k';
      ek.textContent = k;
      const ev = document.createElement('span');
      ev.className = 'v';
      ev.textContent = v;
      c.append(ek, ev);
      kpis.appendChild(c);
    }
    frag.appendChild(kpis);

    // Assumption & Trust Contract Card
    const tsRepo = repo === 'system' ? meta?.trust_surface?.system : meta?.trust_surface?.physproof;
    const contractCard = document.createElement('section');
    contractCard.className = 'md-contract';
    contractCard.setAttribute('aria-label', 'Compile-Time Assumption and Trust Contract');
    const cHdr = document.createElement('div');
    cHdr.className = 'md-sec-hdr';
    const cTitle = document.createElement('span');
    cTitle.textContent = 'ASSUMPTION & TRUST CONTRACT';
    const cTrustLink = document.createElement('a');
    cTrustLink.className = 'st-link';
    cTrustLink.href = isFirstParty
      ? (tsRepo?.trust_url || `https://github.com/${repoFull}/blob/main/TRUST.md`)
      : `https://github.com/${repoFull}`;
    cTrustLink.target = '_blank';
    cTrustLink.rel = 'noopener';
    cTrustLink.textContent = isFirstParty ? 'TRUST.md ↗' : `${repoFull} ↗`;
    cHdr.append(cTitle, cTrustLink);
    contractCard.appendChild(cHdr);

    const addContractRow = (label, value, cls = '') => {
      const row = document.createElement('div');
      row.className = 'md-contract-row';
      const kEl = document.createElement('span');
      kEl.className = 'md-ck';
      kEl.textContent = label;
      const vEl = document.createElement('span');
      vEl.className = `md-cv ${cls}`.trim();
      vEl.textContent = value;
      row.append(kEl, vEl);
      contractCard.appendChild(row);
    };
    addContractRow('FILE', relPath || modPath);
    addContractRow(
      'AXIOMS',
      !lint
        ? 'Scanning source declarations…'
        : lint.sorrys.length || lint.axioms.length
          ? `${lint.sorrys.length} sorry · ${lint.axioms.length} custom axiom`
          : 'No sorry and no axiom declared in this file',
      !lint ? '' : (lint.sorrys.length ? 'c-sorry' : lint.axioms.length ? 'c-ax' : 'c-pure')
    );
    addContractRow(
      'ESCAPES',
      lint
        ? `${lint.escapes.length} escape · ${lint.nativeDecide.length} native_decide in this file`
        : 'Scanning file…',
      !lint ? '' : (lint.escapes.length || lint.nativeDecide.length ? 'c-ax' : 'c-pure')
    );
    addContractRow(
      'PLANE',
      matchingProofs.length > 0
        ? `Plane W (Browser Wasm) · nanoda_lib independent closure (${matchingProofs[0].key})`
        : repo === 'system'
          ? `Plane C (physproof-system CI · ${layerShort})`
          : `Plane C (Lean ${COUNTS.lean_version} CI kernel)`,
      matchingProofs.length > 0 ? 'c-pure' : 'c-live'
    );
    frag.appendChild(contractCard);

    // Quick actions (nanoda_lib Wasm verify + layer cockpit jump)
    const acts = document.createElement('div');
    acts.className = 'md-actions';
    for (const pr of matchingProofs.slice(0, 2)) {
      const vb = document.createElement('button');
      vb.type = 'button';
      vb.className = 'btn btn-verify';
      vb.textContent = `VERIFY KERNEL (${pr.key})`;
      vb.addEventListener('click', () => ctx.ensureKernelDrawer(true, pr));
      acts.appendChild(vb);
    }
    if (isSoc || isInt) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn';
      sb.textContent = 'OPEN #SOC (SILICON) ↗';
      sb.addEventListener('click', () => ctx.openSiliconView(null, 'block'));
      acts.appendChild(sb);
    }
    if (isOs || isIsa || isInt) {
      const ob = document.createElement('button');
      ob.type = 'button';
      ob.className = 'btn';
      ob.textContent = 'OPEN #OS (LEAN OS) ↗';
      ob.addEventListener('click', () => ctx.switchView('riscv'));
      acts.appendChild(ob);
    }
    if (acts.childNodes.length) frag.appendChild(acts);

    // Interactive imports jump list (traverses Lean import graph inside paired Source Viewer)
    const imps = analysis?.imports || [];
    if (imps.length > 0) {
      const iSec = document.createElement('div');
      iSec.className = 'md-sec';
      const iHdr = document.createElement('div');
      iHdr.className = 'md-sec-hdr';
      iHdr.dataset.tipKey = 'dossier.sec.imports';
      iHdr.textContent = `IMPORTS (${imps.length} · CLICK TO OPEN SOURCE)`;
      const iList = document.createElement('div');
      iList.className = 'md-culp-list';
      for (const im of imps.slice(0, 24)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'md-culp-btn';
        btn.dataset.leanMod = im.mod;
        btn.textContent = `↗ ${im.mod}`;
        btn.title = `Open imported module ${im.mod} in Source Viewer`;
        btn.addEventListener('click', () => ctx.openLeanViewer?.(im.mod, { pushHistory: true }));
        iList.appendChild(btn);
      }
      iSec.append(iHdr, iList);
      frag.appendChild(iSec);
    }

    // Interactive theorem / declaration jump list (scrolls the paired Source Viewer)
    const decls = analysis?.outline || [];
    if (decls.length > 0) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.dataset.tipKey = 'dossier.sec.decls';
      hdr.textContent = `DECLARATIONS (${decls.length} · CLICK TO JUMP IN SOURCE)`;
      const list = document.createElement('div');
      list.className = 'md-culp-list';
      for (const d of decls.slice(0, 24)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'md-culp-btn';
        btn.dataset.leanMod = modPath;
        btn.dataset.leanDecl = d.name;
        btn.dataset.tipKey = 'dossier.decl_jump';
        btn.textContent = `L${d.line} · ${d.kind} ${d.name}`;
        btn.dataset.tipLive = `Jump to ${d.kind} ${d.name} at line ${d.line}`;
        btn.addEventListener('click', () => {
          ctx.openLeanViewer?.(modPath, { repo, relPath, line: d.line });
        });
        list.appendChild(btn);
      }
      sec.append(hdr, list);
      frag.appendChild(sec);
    }

    // Recent live traces on this module if present
    const tr = ctx.liveTracesByMod?.get(modPath);
    if (tr?.length) {
      const sec = document.createElement('div');
      sec.className = 'md-sec';
      const hdr = document.createElement('div');
      hdr.className = 'md-sec-hdr';
      hdr.textContent = `RECENT LIVE TRACES (${tr.length})`;
      sec.appendChild(hdr);
      for (const ev of tr.slice(-4).reverse()) {
        const r = document.createElement('div');
        r.className = `g-trace-mini kind-${ev.kind || 'status'}`;
        if (ev.seq > 0) ctx.applyFreshGlow(r, ctx.mainTraceFreshAt, ev.seq, 'ev-fresh');
        const st = document.createElement('strong');
        st.textContent = `${(ev.kind || 'status').toUpperCase()} #${plain(ev.seq)} `;
        r.append(st, document.createTextNode((ev.text || '').replace(/\s+/g, ' ').slice(0, 140)));
        sec.appendChild(r);
      }
      frag.appendChild(sec);
    }

    mdBodyEl.replaceChildren(frag);
  }

  return {
    areaToDossierSlug,
    ensureDossierShardLoaded,
    renderModuleDossier,
    renderExternalModuleDossier,
  };
}
