// PhysProof Live — Lazy Module Dossier & 3-Zone Split-Trust Renderer
// Loaded strictly on demand via import(assetUrl('/dossier_ui.js')) when inspecting a module.

const FLAG_TRANS_TAINT = 32;
const FLAG_GUARDED = 64;
const FLAG_ND = 128;
const FLAG_PERM_GAP = 1024;
const FLAG_UNSAFE = 2048;

export function createDossierUi(ctx) {
  const MAX_DOSSIER_SHARDS = 2;
  const MAX_CACHED_MODULES = 48;
  const dossierShardCache = new Map(); // areaSlug -> Promise<shardDoc | null> (LRU <= 2, evicts null failures)
  const moduleEntryCache = new Map(); // modPath -> { entry, head_sha } (LRU <= 48, prevents multi-MB heap pinning)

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
    const rows = ctx.getRows();
    const mdBodyEl = targetEl || ctx.mdBodyEl;
    if (!mdBodyEl || modId < 0 || modId >= rows.length) return;
    if (targetEl) targetEl.dataset.dossierModId = String(modId);
    const m = rows[modId];
    const meta = ctx.getMeta();

    const renderBody = (dossierEntry, shardDoc) => {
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
      pEl.textContent = m.path.replace(/\./g, '.\u200b');
      const dEl = document.createElement('div');
      dEl.className = 'md-desc';
      dEl.textContent = m.desc || 'Lean 4 module';
      frag.append(pEl, dEl);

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
        ['PROOF DEPTH', `${m.depthStr} / L${meta?.stats?.max_depth || 64}`],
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

      const axRaw = Array.isArray(ktEarly?.axioms) ? ktEarly.axioms : null;
      const stdSet = new Set(['propext', 'Classical.choice', 'Quot.sound']);
      const nonStdAx = axRaw ? axRaw.filter((a) => !stdSet.has(a)) : null;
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
        axSummary = m.vendored
          ? 'Vendored external closure (standard kernel)'
          : 'Standard kernel only (propext, Classical.choice, Quot.sound)';
        contractIsStandardAxioms = true;
      }
      if (m.flags & FLAG_GUARDED) {
        axSummary += ` · assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}`;
      }
      addContractRow('AXIOMS', axSummary, axCls);

      const ppTs = meta?.trust_surface?.physproof;
      const forbTot = ppTs ? (ppTs.forbidden_total ?? 0) : 0;
      const escTxt = (m.flags & FLAG_UNSAFE)
        ? 'UNSAFE declaration present (flagged)'
        : (m.flags & FLAG_ND)
          ? `Pinned native_decide (Lean compiler trust · ${ppTs?.native_decide_hits ?? 24}/${ppTs?.native_decide_ceiling ?? 24} repo ceiling) · ${forbTot} impl_by/csimp/extern`
          : `${forbTot} impl_by · 0 csimp · 0 @[extern] · 0 unsafe · 0 native_decide`;
      addContractRow('ESCAPES', escTxt, (m.flags & (FLAG_ND | FLAG_UNSAFE)) ? 'c-ax' : 'c-pure');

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
        planeTxt = `Plane C (Lean 4.36 + Mathlib CI) · est. export closure ~${ctx.fmtCompactNum(ktEarly.proof_mass.nanoda_closure_est_kb)} KB`;
      } else {
        planeTxt = 'Plane C (Lean 4.36 + Mathlib CI kernel)';
      }
      addContractRow('PLANE', planeTxt, planeCls);
      frag.appendChild(contractCard);

      // Upstream culprits (if transitively tainted)
      if (dossierEntry?.culprits?.length) {
        const sec = document.createElement('div');
        sec.className = 'md-sec';
        const hdr = document.createElement('div');
        hdr.className = 'md-sec-hdr';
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
          } else if (!contractIsStandardAxioms) {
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
        const axTxt = Array.isArray(cb.axioms) && cb.axioms.length ? cb.axioms.join(', ') : 'standard';
        cBox.textContent = `COLAB PROFILER: ${(cb.elapsed_ms / 1000).toFixed(2)}s wall · elab ${Math.round(cb.elab_ms || 0)}ms · kernel ${Math.round(cb.kernel_ms || 0)}ms · ${(cb.heartbeats || 0).toLocaleString()} hb · axioms [${axTxt}]`;
        frag.appendChild(cBox);
      }

      // Recent Live Traces on this module (newest at top)
      const tr = ctx.liveTracesByMod.get(m.path);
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
          st.textContent = `${(ev.kind || 'status').toUpperCase()} #${ev.seq || 0} `;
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
        const rd = shardMod.research_dossier || null;
        const dr = shardMod.drift || null;

        // ---------- ZONE 1: KERNEL TRUTH (Layer-2 Deterministic Ground Truth) ----------
        const z1 = document.createElement('section');
        z1.className = 'md-zone md-zone-kernel';
        const z1Hdr = document.createElement('div');
        z1Hdr.className = 'md-zone-hdr';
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
          fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
          trk.appendChild(fill);
          box.append(lbl, trk);
          barGrid.appendChild(box);
        };
        const dTot = con.data_total || 0;
        const dComp = con.data_computable || 0;
        const dPct = dTot > 0 ? Math.round((100 * dComp) / dTot) : 100;
        addBar(
          'DATA COMPUTABILITY',
          dTot > 0 ? `${dComp}/${dTot} (${dPct}%)` : 'Prop-only',
          dPct,
          dTot === 0 ? 'is-prop' : dPct >= 80 ? '' : dPct >= 30 ? 'is-mid' : 'is-low'
        );
        const pTot = con.prop_total || 0;
        const pCon = con.prop_constructive || 0;
        const pPct = pTot > 0 ? Math.round((100 * pCon) / pTot) : 0;
        addBar(
          'PROP CONSTRUCTIVE',
          pTot > 0 ? `${pCon}/${pTot} (${pPct}%)` : '0 thms',
          pPct,
          pPct >= 80 ? '' : pPct >= 30 ? 'is-mid' : 'is-low'
        );
        z1.appendChild(barGrid);

        // Kernel telemetry KPI strip
        const kGrid = document.createElement('div');
        kGrid.className = 'md-kpis';
        const kCells = [
          ['EXTRACT CLASS', String(con.extract_class || '—').toUpperCase()],
          ['FINITE DOM', `${Math.round((con.finite_domain_ratio || 0) * 100)}%`],
          ['EXPR DAG', ctx.fmtCompactNum(pm.expr_dag_nodes || 0)],
          ['PROOF/STMT', `${(pm.proof_to_stmt_ratio || 0).toFixed(1)}× · u${pm.max_universe || 0}`],
          ['ELAB / KERN', prof.profiled ? `${ctx.fmtMsCompact(prof.elab_ms)} / ${ctx.fmtMsCompact(prof.kernel_ms)}` : '—'],
          ['NANODA EST', pm.nanoda_closure_est_kb ? `~${ctx.fmtCompactNum(pm.nanoda_closure_est_kb)} KB` : '—'],
          ['BLAST / REV', `↓${topo.blast_size ?? 0} / ↑${topo.reverse_blast_size ?? 0}`],
          ['TYPE HUB / PR', `${topo.type_pagerank_q16 ?? topo.pagerank_q16 ?? 0}${topo.articulation_point ? ' · AP' : ''}`],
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
            sp.textContent = ax;
            axChips.appendChild(sp);
          }
        } else {
          const sp = document.createElement('span');
          sp.className = 'md-chip is-pure';
          sp.textContent = '0 axioms (pure kernel)';
          axChips.appendChild(sp);
        }
        if (kt.spdx?.upstream_repo) {
          const sp = document.createElement('a');
          sp.className = 'md-chip is-warn';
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
          const typeDeps = semEdges.filter((e) => (e.type_uses || 0) > 0);
          const proofOnly = semEdges.filter((e) => (e.type_uses || 0) === 0);
          const sLine = document.createElement('div');
          sLine.className = 'md-prose-sub';
          sLine.textContent = `Semantic deps: ${typeDeps.length} type-interface · ${proofOnly.length} proof-only (${semEdges.reduce((a, e) => a + (e.const_uses || 0), 0)} const uses)`;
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
          dBox.textContent = `ProbeDegenerate (${ea.degenerate_signals.length}): ${ea.degenerate_signals.slice(0, 3).map((d) => `${String(d.decl || '').split('.').slice(-1)[0]} [${d.signal}]`).join(' · ')}`;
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
          const upgCeil = rd.empirical?.regime_and_breakdown?.missing_omnibus_upgrade;
          cb2.textContent = `PERMANENT E3 CEILING: ${upgCeil?.auto_clear_when || rd.epistemic_audit?.audit_notes || 'Ineligible for E3 promotion (toy_model / open problem).'}`;
          z2.appendChild(cb2);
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

        // GUM Error-Budget Benchmarks Table
        if (rd?.empirical?.benchmarks?.length) {
          const tbl = document.createElement('table');
          tbl.className = 'md-tbl';
          const thead = document.createElement('thead');
          const htr = document.createElement('tr');
          for (const h of ['Experiment', 'GUM Measured (Stat / Sys / Model)', 'Yr', 'Source']) {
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
            const flagsB = [b.indirect_downstream ? 'indirect' : '', b.in_physproof_omnibus ? 'Omnibus' : ''].filter(Boolean).join(', ');
            td1.textContent = `${b.experiment}${flagsB ? ` [${flagsB}]` : ''}`;
            const td2 = document.createElement('td');
            const eb = b.error_budget || {};
            td2.textContent = `${b.measured_value} (${b.agreement_sigma}; stat: ${eb.stat_1sigma || '—'}; sys: ${eb.sys_1sigma || '—'}; model: ${eb.theory_or_model_err || '—'})`;
            const td3 = document.createElement('td');
            td3.textContent = String(b.year || '');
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
        } else if (empTier === 'E0') {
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
            ub.textContent = `E2 → E3 UPGRADE TARGET (${upg.target_validation_module || 'Validation/'}): ${upg.bridge_theorem_sketch || upg.auto_clear_when || ''}`;
            z2.appendChild(ub);
          }
        }
        frag.appendChild(z2);

        // ---------- ZONE 3: PRIOR WORK & BRIDGE (Quarantined Layer-3 + Drift) ----------
        const z3 = document.createElement('section');
        z3.className = 'md-zone md-zone-research';
        const z3Hdr = document.createElement('div');
        z3Hdr.className = 'md-zone-hdr';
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

          // Lineage timeline
          const lin = rd.literature?.lineage;
          if (lin) {
            const tl = document.createElement('div');
            tl.className = 'md-timeline';
            const addTl = (role, item) => {
              if (!item) return;
              const row = document.createElement('div');
              row.className = 'md-tl-item';
              const yr = document.createElement('span');
              yr.className = 'md-tl-yr';
              yr.textContent = `${role} [${item.bib_key || ''}]`;
              const txt = document.createTextNode(`${item.ref || ''} — ${item.role || ''}`);
              row.append(yr, txt);
              tl.appendChild(row);
            };
            addTl('ORIGIN', lin.origin);
            addTl('FORMALIZED', lin.direct_formalized_source);
            for (const mr of lin.modern_refinements || []) addTl('REFINEMENT', mr);
            z3.appendChild(tl);
          }

          // Cross-prover parity matrix + novelty class
          const epPar = rd.literature?.ecosystem_parity;
          if (epPar) {
            const novChip = document.createElement('div');
            novChip.className = 'md-chip-row';
            const nc = document.createElement('span');
            nc.className = 'md-chip is-pure';
            nc.textContent = `NOVELTY: ${String(epPar.novelty_class || '').replace(/_/g, ' ').toUpperCase()}`;
            novChip.appendChild(nc);
            z3.appendChild(novChip);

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
        } else {
          const noRd = document.createElement('div');
          noRd.className = 'md-prose-sub';
          noRd.textContent =
            'Layer-2 deterministic compiler telemetry & Layer-2.5 empirical predicate are live above. Curated Layer-3 prior-work & bridge dossier is queued (zero fabricated prose).';
          z3.appendChild(noRd);
        }
        frag.appendChild(z3);
      }

      mdBodyEl.replaceChildren(frag);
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
    renderBody(ctx.getDossiersByModPath().get(m.path) || null, loadedShard);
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
      quantuminfo: ['mischa-thisness/lean-quantum-info', 'L6 QUANTUM', 'MIT', true],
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
      ? 'PhysProof-SoC verified RTL & hardware refinement module (zero-Mathlib Lean 4)'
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
          : repo === 'system'
            ? 'Zero-Mathlib Lean 4 core · standard kernel only'
            : 'Standard kernel only (propext, Classical.choice, Quot.sound)',
      !lint ? '' : (lint.sorrys.length ? 'c-sorry' : lint.axioms.length ? 'c-ax' : 'c-pure')
    );
    const forbTot = tsRepo ? (tsRepo.forbidden_total ?? 0) : 0;
    addContractRow(
      'ESCAPES',
      !lint
        ? `${forbTot} repo forbidden hooks · scanning file…`
        : lint.escapes.length || lint.nativeDecide.length
          ? `${lint.escapes.length} escape · ${lint.nativeDecide.length} native_decide`
          : `${forbTot} impl_by · 0 csimp · 0 @[extern] · 0 unsafe · 0 native_decide`,
      !lint ? '' : (lint.escapes.length || lint.nativeDecide.length ? 'c-ax' : 'c-pure')
    );
    addContractRow(
      'PLANE',
      matchingProofs.length > 0
        ? `Plane W (Browser Wasm) · nanoda_lib independent closure (${matchingProofs[0].key})`
        : repo === 'system'
          ? `Plane C (physproof-system CI · ${layerShort})`
          : 'Plane C (Lean 4.36 CI kernel)',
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
      hdr.textContent = `DECLARATIONS (${decls.length} · CLICK TO JUMP IN SOURCE)`;
      const list = document.createElement('div');
      list.className = 'md-culp-list';
      for (const d of decls.slice(0, 24)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'md-culp-btn';
        btn.textContent = `L${d.line} · ${d.kind} ${d.name}`;
        btn.title = `Jump to ${d.kind} ${d.name} at line ${d.line}`;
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
        st.textContent = `${(ev.kind || 'status').toUpperCase()} #${ev.seq || 0} `;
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
