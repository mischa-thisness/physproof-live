// Strictly lazy-loaded DEPTH & PILLARS breakdown popover (#pillars-pop).
// Zero cold-boot JS/CSS bytes; fed lazily by /tags.json (+ /proofs.json) with strict CSP (0 inline styles, 0 innerHTML).

const SVG_NS = 'http://www.w3.org/2000/svg';
const POP_SEARCH = (() => {
  try {
    return new URL(import.meta.url).search || '';
  } catch {
    return '';
  }
})();

export const PILLAR_CATALOG = Object.freeze([
  { id: 'operator-spectral', code: 'P1', label: 'Operator & Spectral Theory' },
  { id: 'quantum-info', code: 'P2', label: 'Quantum Info & Foundations' },
  { id: 'qft-gauge-geometry', code: 'P3', label: 'QFT, Gauge & Geometry' },
  { id: 'many-body-condensed', code: 'P4', label: 'Many-Body & Condensed Matter' },
  { id: 'classical-pde', code: 'P5', label: 'Classical, PDE & Control' },
  { id: 'gravity-holography', code: 'P6', label: 'Gravity, Cosmology & Holography' },
  { id: 'compute-info-silicon', code: 'P7', label: 'Compute, Info & Silicon' },
  { id: 'number-theory-zeta', code: 'P8', label: 'Number Theory, π & Zeta' },
  { id: 'empirical-epistemic', code: 'P9', label: 'Empirical & Epistemic Validation' },
]);

const PILLAR_ALIASES = Object.freeze({
  analysis: 'operator-spectral',
  'yang-mills': 'qft-gauge-geometry',
  gup: 'qft-gauge-geometry',
  qft: 'qft-gauge-geometry',
  'condensed-matter': 'many-body-condensed',
  symplectic: 'classical-pde',
  'quantum-cyclic-universe': 'gravity-holography',
  qcu: 'gravity-holography',
  gravity: 'gravity-holography',
  bootstrap: 'compute-info-silicon',
  'number-theory': 'number-theory-zeta',
  riemann: 'number-theory-zeta',
  awareness: 'empirical-epistemic',
  validation: 'empirical-epistemic',
});

export const STACK_GRADES = Object.freeze([
  { id: 'whole', label: 'WHOLE', short: 'W', desc: 'Full theorem proved without extra assumptions' },
  { id: 'clauses', label: 'CLAUSES', short: 'C', desc: 'Substantial sub-clauses proved in kernel' },
  { id: 'special_case', label: 'SPEC', short: 'S', desc: 'Explicit finitary or concrete specialization' },
  { id: 'conditional_on', label: 'COND', short: 'Cd', desc: 'Proved conditional on named assumptions' },
  { id: 'toy_model', label: 'TOY', short: 'T', desc: 'Simplified prototype of an open frontier target' },
  { id: 'refutes', label: 'REFUTES', short: 'R', desc: 'Formal counterexample refuting a claim or axiom' },
]);

const PILLAR_IDS = new Set(PILLAR_CATALOG.map((p) => p.id));

function canonicalPillarId(raw) {
  const s = String(raw || '').trim();
  if (PILLAR_IDS.has(s)) return s;
  return PILLAR_ALIASES[s] || '';
}

function normalizeGradeKey(raw) {
  const g = String(raw || '').trim();
  if (g === 'more_general') return 'whole';
  if (g === 'statement_only') return 'toy_model';
  return g;
}

/**
 * Build deterministic 9-pillar breakdown from tags.json (+ optional proofs.json).
 * Consumes precomputed `tagsDoc.pillars` when present, or aggregates directly from `tags`/`scopes`.
 */
export function summarizePillars(tagsDoc, proofsDoc = null) {
  const proofs = Array.isArray(proofsDoc?.proofs)
    ? proofsDoc.proofs
    : Array.isArray(proofsDoc)
      ? proofsDoc
      : [];
  const proofsByMod = new Map();
  const proofByDecl = new Map();
  for (const pr of proofs) {
    const k = String(pr?.key || '');
    if (!k) continue;
    if (pr.decl) proofByDecl.set(String(pr.decl), k);
    if (pr.module) {
      const m = String(pr.module);
      if (!proofsByMod.has(m)) proofsByMod.set(m, []);
      proofsByMod.get(m).push(k);
    }
  }

  const byId = new Map();
  for (const spec of PILLAR_CATALOG) {
    const grades = {};
    const gradeModules = {};
    for (const g of STACK_GRADES) {
      grades[g.id] = 0;
      gradeModules[g.id] = new Set();
    }
    byId.set(spec.id, {
      id: spec.id,
      code: spec.code,
      label: spec.label,
      grades,
      gradeModules,
      modules: new Set(),
      tagIds: new Set(),
      verifyKeys: new Set(),
      scopedCount: 0,
    });
  }

  const precomputed = Array.isArray(tagsDoc?.pillars) && tagsDoc.pillars.length === PILLAR_CATALOG.length;
  if (precomputed) {
    for (const entry of tagsDoc.pillars) {
      const pid = canonicalPillarId(entry?.id);
      const b = byId.get(pid);
      if (!b) continue;
      for (const m of entry.modules || []) {
        b.modules.add(m);
        for (const k of proofsByMod.get(m) || []) b.verifyKeys.add(k);
      }
      for (const tid of entry.tag_ids || []) b.tagIds.add(tid);
      for (const vk of entry.verify_keys || []) b.verifyKeys.add(vk);
      const gSrc = entry.grades || {};
      for (const [rawG, cnt] of Object.entries(gSrc)) {
        const g = normalizeGradeKey(rawG);
        if (g in b.grades) b.grades[g] += Number(cnt) || 0;
      }
      const gmSrc = entry.grade_modules || {};
      for (const [rawG, mods] of Object.entries(gmSrc)) {
        const g = normalizeGradeKey(rawG);
        if (g in b.gradeModules) {
          for (const m of mods || []) b.gradeModules[g].add(m);
        }
      }
      b.scopedCount = STACK_GRADES.reduce((acc, g) => acc + b.grades[g.id], 0);
      if (typeof entry.tag_count === 'number' && b.tagIds.size === 0) b._tagCountOverride = entry.tag_count;
      if (typeof entry.module_count === 'number' && b.modules.size === 0) b._modCountOverride = entry.module_count;
    }
  } else {
    for (const t of tagsDoc?.tags || []) {
      const pid = canonicalPillarId(t?.scope?.pillar || t?.group);
      const b = byId.get(pid);
      if (!b) continue;
      if (t.id) b.tagIds.add(String(t.id));
      if (t.module) {
        const m = String(t.module);
        b.modules.add(m);
        for (const k of proofsByMod.get(m) || []) b.verifyKeys.add(k);
      }
      if (t.decl && proofByDecl.has(String(t.decl))) b.verifyKeys.add(proofByDecl.get(String(t.decl)));
    }
    for (const sc of tagsDoc?.scopes || []) {
      const pid = canonicalPillarId(sc?.pillar);
      const b = byId.get(pid);
      if (!b) continue;
      const g = normalizeGradeKey(sc?.grade);
      if (g in b.grades) {
        b.grades[g] += 1;
        b.scopedCount += 1;
        if (sc.module) b.gradeModules[g].add(String(sc.module));
      }
      if (sc.module) {
        const m = String(sc.module);
        b.modules.add(m);
        for (const k of proofsByMod.get(m) || []) b.verifyKeys.add(k);
      }
      if (sc.decl && proofByDecl.has(String(sc.decl))) b.verifyKeys.add(proofByDecl.get(String(sc.decl)));
    }
  }

  const totalGrades = {};
  const totalGradeModules = {};
  for (const g of STACK_GRADES) {
    totalGrades[g.id] = 0;
    totalGradeModules[g.id] = new Set();
  }

  const pillars = PILLAR_CATALOG.map((spec) => {
    const b = byId.get(spec.id);
    const gradeModulesOut = {};
    for (const g of STACK_GRADES) {
      totalGrades[g.id] += b.grades[g.id];
      const gmArr = [...b.gradeModules[g.id]].sort();
      gradeModulesOut[g.id] = gmArr;
      for (const m of gmArr) totalGradeModules[g.id].add(m);
    }
    const modules = [...b.modules].sort();
    const verifyKeys = [...b.verifyKeys].sort();
    return {
      id: b.id,
      code: b.code,
      label: b.label,
      tagCount: b._tagCountOverride ?? b.tagIds.size,
      moduleCount: b._modCountOverride ?? modules.length,
      scopedCount: b.scopedCount,
      grades: b.grades,
      gradeModules: gradeModulesOut,
      modules,
      verifyKeys,
      verifyCount: verifyKeys.length,
    };
  });

  const maxScoped = pillars.reduce((m, p) => Math.max(m, p.scopedCount), 1);
  const totalTags = typeof tagsDoc?.count === 'number'
    ? tagsDoc.count
    : pillars.reduce((s, p) => s + p.tagCount, 0);
  const totalScoped = STACK_GRADES.reduce((s, g) => s + totalGrades[g.id], 0);
  const gradeModulesMap = {};
  for (const g of STACK_GRADES) gradeModulesMap[g.id] = [...totalGradeModules[g.id]].sort();

  return {
    pillars,
    maxScoped,
    totalTags,
    totalScoped,
    totalProofs: proofs.length,
    totalGrades,
    gradeModules: gradeModulesMap,
  };
}

function mk(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function svgEl(tag, attrs = {}) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) n.setAttribute(k, String(v));
  }
  return n;
}

function ensureCss(assetUrl) {
  if (typeof document === 'undefined' || document.getElementById('pillars-pop-css-link')) return;
  const link = document.createElement('link');
  link.id = 'pillars-pop-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl ? assetUrl('/pillars_popover.css') : `/pillars_popover.css${POP_SEARCH}`;
  document.head.appendChild(link);
}

/**
 * Render a CSP-safe SVG stacked bar (zero inline style attributes).
 */
function buildStackedBarSvg(grades, denom, width = 240, height = 10, ariaLabel = '') {
  const svg = svgEl('svg', {
    class: 'pil-bar-svg',
    viewBox: `0 0 ${width} ${height}`,
    preserveAspectRatio: 'none',
    role: 'img',
    'aria-label': ariaLabel || 'Stacked scope grade bar',
  });
  svg.append(svgEl('rect', { x: 0, y: 0, width, height, rx: 1.5, class: 'pil-track' }));
  const total = STACK_GRADES.reduce((s, g) => s + (grades[g.id] || 0), 0);
  if (total <= 0 || denom <= 0) return svg;

  const targetW = Math.min(width, (total / denom) * width);
  const active = STACK_GRADES.filter((g) => (grades[g.id] || 0) > 0);
  const rawWidths = active.map((g) => Math.max(3, (grades[g.id] / total) * targetW));
  const sumRaw = rawWidths.reduce((a, b) => a + b, 0);
  const scale = sumRaw > width ? width / sumRaw : 1;

  let cursor = 0;
  for (let i = 0; i < active.length; i++) {
    const g = active[i];
    const w = Math.max(1.5, rawWidths[i] * scale);
    const segW = Math.min(w, width - cursor);
    if (segW <= 0) break;
    const rect = svgEl('rect', {
      x: cursor.toFixed(2),
      y: 0,
      width: segW.toFixed(2),
      height,
      rx: i === 0 || i === active.length - 1 ? 1.5 : 0.5,
      class: `pil-seg pil-seg-${g.id}`,
      'data-grade': g.id,
    });
    const title = svgEl('title');
    title.textContent = `${g.label}: ${grades[g.id]}`;
    rect.append(title);
    svg.append(rect);
    cursor += segW;
  }
  return svg;
}

export function createPillarsPop({
  pop,
  btn,
  assetUrl,
  ensureTagsManifestLoaded,
  ensureProofsManifestLoaded,
  filterIndexByModuleSet,
  applyAuditPreset,
  ensureKernelDrawer,
  getMeta,
}) {
  let summary = null;
  let loadP = null;
  let wiredDoc = false;

  const isOpen = () => Boolean(pop && !pop.hidden);

  function close(restoreFocus = false) {
    if (!pop) return;
    const was = !pop.hidden;
    pop.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
    if (was && restoreFocus) btn?.focus?.();
  }

  function jumpToIndex(modules, label) {
    close(false);
    if (Array.isArray(modules) && modules.length > 0 && filterIndexByModuleSet) {
      filterIndexByModuleSet(modules, label);
    } else {
      applyAuditPreset?.('pillars');
    }
  }

  function jumpToVerify(verifyKeys, label) {
    close(false);
    if (!ensureKernelDrawer) return;
    if (Array.isArray(verifyKeys) && verifyKeys.length > 0) {
      ensureKernelDrawer(true, { filterKeys: verifyKeys, label });
    } else {
      ensureKernelDrawer(true);
    }
  }

  function render() {
    if (!pop) return;
    pop.textContent = '';

    const meta = getMeta?.();
    const depth = meta?.stats?.max_depth;
    const hdr = mk('div', 'sp-hdr pil-hdr');
    const hdrL = mk('div', 'pil-hdr-l');
    hdrL.append(mk('span', 'pil-hdr-title', 'DEPTH & PILLARS · 9 GUT-PCI PILLARS'));
    if (summary) {
      const depTxt = depth != null ? ` · L${depth}` : '';
      hdrL.append(
        mk('span', 'pill c-pillar pil-hdr-pill', `${summary.totalTags} PP · ${summary.totalScoped} scoped${depTxt}`)
      );
    }
    const closeBtn = mk('button', 'btn btn-xs btn-round', '✕');
    closeBtn.id = 'pillars-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close depth and pillars breakdown');
    closeBtn.addEventListener('click', () => close(true));
    hdr.append(hdrL, closeBtn);
    pop.append(hdr);

    if (!summary) {
      pop.append(mk('div', 'pil-loading', 'Loading tags.json pillar & scope breakdown…'));
      return;
    }

    // Global stacked summary bar + clickable grade filter legend
    const sumBox = mk('div', 'pil-summary');
    const sumTop = mk('div', 'pil-sum-top');
    sumTop.append(
      mk('span', 'pil-sum-k', 'HONEST SCOPE DISTRIBUTION'),
      mk('span', 'pil-sum-v', `${summary.totalScoped} graded headlines across ${summary.pillars.length} pillars`)
    );
    const globalAria = STACK_GRADES.map((g) => `${g.label} ${summary.totalGrades[g.id]}`).join(', ');
    const sumBar = buildStackedBarSvg(summary.totalGrades, Math.max(1, summary.totalScoped), 480, 10, globalAria);
    sumBar.classList.add('pil-bar-global');

    const legend = mk('div', 'pil-legend');
    for (const g of STACK_GRADES) {
      const cnt = summary.totalGrades[g.id] || 0;
      const mods = summary.gradeModules[g.id] || [];
      const chip = mk('button', `pil-gchip pil-gchip-${g.id}${cnt === 0 ? ' is-zero' : ''}`);
      chip.type = 'button';
      chip.dataset.gradeFilter = g.id;
      chip.disabled = cnt === 0;
      chip.title = cnt > 0 ? `Filter #index to ${g.id} headlines (${cnt} in ${mods.length} modules)` : `${g.desc} (0 headlines)`;
      chip.append(
        mk('span', `pil-swatch pil-swatch-${g.id}`),
        mk('span', 'pil-gchip-lbl', g.label),
        mk('span', 'pil-gchip-cnt', String(cnt))
      );
      if (cnt > 0) {
        chip.addEventListener('click', () => jumpToIndex(mods, `Scope: ${g.id}`));
      }
      legend.append(chip);
    }
    sumBox.append(sumTop, sumBar, legend);
    pop.append(sumBox);

    // 9 canonical GUT-PCI pillar rows
    const list = mk('div', 'pil-list');
    for (const p of summary.pillars) {
      const row = mk('div', 'pil-row');
      row.dataset.pillar = p.id;

      const top = mk('div', 'pil-row-top');
      const nameBtn = mk('button', 'pil-name-btn');
      nameBtn.type = 'button';
      nameBtn.dataset.pilIndex = p.id;
      nameBtn.title = `Filter #index to ${p.label} (${p.moduleCount} modules)`;
      nameBtn.append(
        mk('span', 'pil-code', p.code),
        mk('span', 'pil-label', p.label),
        mk('span', 'pil-slug', p.id)
      );
      nameBtn.addEventListener('click', () => jumpToIndex(p.modules, `${p.code} · ${p.label}`));

      const counts = mk('span', 'pil-counts', `${p.tagCount} PP · ${p.moduleCount} mod · ${p.scopedCount} scoped`);

      const acts = mk('div', 'pil-acts');
      const idxBtn = mk('button', 'btn btn-xs pil-act-btn', 'INDEX');
      idxBtn.type = 'button';
      idxBtn.dataset.pilIndexBtn = p.id;
      idxBtn.title = `Filter #index to ${p.moduleCount} modules in ${p.label}`;
      idxBtn.addEventListener('click', () => jumpToIndex(p.modules, `${p.code} · ${p.label}`));

      const verBtn = mk(
        'button',
        `btn btn-xs pil-act-btn pil-act-verify ${p.verifyCount > 0 ? 'btn-verify' : ''}`.trim(),
        p.verifyCount > 0 ? `VERIFY (${p.verifyCount})` : 'VERIFY'
      );
      verBtn.type = 'button';
      verBtn.dataset.pilVerify = p.id;
      verBtn.title =
        p.verifyCount > 0
          ? `Open #verify filtered to ${p.verifyCount} nanoda_lib proof closure(s) in ${p.label}`
          : 'Open #verify kernel drawer';
      verBtn.addEventListener('click', () => jumpToVerify(p.verifyKeys, `${p.code} · ${p.label}`));

      acts.append(idxBtn, verBtn);
      top.append(nameBtn, counts, acts);

      const barRow = mk('div', 'pil-row-bar');
      const barAria = `${p.label}: ` + STACK_GRADES.filter((g) => p.grades[g.id] > 0).map((g) => `${g.label} ${p.grades[g.id]}`).join(', ');
      const barSvg = buildStackedBarSvg(p.grades, summary.maxScoped, 240, 9, barAria);
      barRow.append(barSvg);

      const gChips = mk('div', 'pil-row-grades');
      for (const g of STACK_GRADES) {
        const cnt = p.grades[g.id] || 0;
        if (cnt <= 0) continue;
        const gMods = p.gradeModules[g.id] || [];
        const b = mk('button', `pil-mini pil-mini-${g.id}`, `${cnt}${g.short}`);
        b.type = 'button';
        b.dataset.pilGrade = `${p.id}:${g.id}`;
        b.title = `Filter #index to ${p.label} · ${g.id} (${cnt} headline${cnt === 1 ? '' : 's'})`;
        b.addEventListener('click', () => jumpToIndex(gMods.length ? gMods : p.modules, `${p.code} · ${g.id}`));
        gChips.append(b);
      }
      barRow.append(gChips);

      row.append(top, barRow);
      list.append(row);
    }
    pop.append(list);

    // Footer with quick global jumps
    const foot = mk('div', 'pil-foot');
    const footActs = mk('div', 'pil-foot-acts');
    const allPilBtn = mk('button', 'btn btn-xs', 'ALL PP-XXXX PILLARS → #INDEX');
    allPilBtn.id = 'pil-jump-all-index';
    allPilBtn.type = 'button';
    allPilBtn.addEventListener('click', () => {
      close(false);
      applyAuditPreset?.('pillars');
    });
    const allVerBtn = mk(
      'button',
      'btn btn-xs btn-verify',
      summary.totalProofs > 0 ? `OPEN #VERIFY (${summary.totalProofs}) ↗` : 'OPEN #VERIFY ↗'
    );
    allVerBtn.id = 'pil-jump-all-verify';
    allVerBtn.type = 'button';
    allVerBtn.addEventListener('click', () => {
      close(false);
      ensureKernelDrawer?.(true);
    });
    footActs.append(allPilBtn, allVerBtn);
    foot.append(footActs, mk('span', 'pil-foot-note', 'Lazy /tags.json · Click any pillar, grade or #verify target'));
    pop.append(foot);
  }

  async function ensureData() {
    if (summary) return summary;
    if (!loadP) {
      loadP = Promise.all([
        ensureTagsManifestLoaded ? ensureTagsManifestLoaded() : fetch('/tags.json').then((r) => (r.ok ? r.json() : null)),
        ensureProofsManifestLoaded ? ensureProofsManifestLoaded() : fetch('/proofs.json').then((r) => (r.ok ? r.json() : null)),
      ])
        .then(([tagsDoc, proofsDoc]) => {
          if (!tagsDoc) {
            loadP = null;
            return null;
          }
          summary = summarizePillars(tagsDoc, proofsDoc);
          return summary;
        })
        .catch(() => {
          loadP = null;
          return null;
        });
    }
    return loadP;
  }

  function wireOnce() {
    if (wiredDoc || typeof document === 'undefined') return;
    wiredDoc = true;
    document.addEventListener('click', (e) => {
      if (!isOpen()) return;
      if (!e.target?.closest?.('#pillars-pop,#hud-cell-pillars')) close(false);
    });
  }

  async function open() {
    if (!pop) return;
    ensureCss(assetUrl);
    wireOnce();
    pop.hidden = false;
    btn?.setAttribute('aria-expanded', 'true');
    render();
    const data = await ensureData();
    if (!isOpen()) return;
    if (data) {
      render();
    } else {
      pop.textContent = '';
      const hdr = mk('div', 'sp-hdr pil-hdr');
      hdr.append(mk('span', 'pil-hdr-title', 'DEPTH & PILLARS'));
      const closeBtn = mk('button', 'btn btn-xs btn-round', '✕');
      closeBtn.id = 'pillars-close';
      closeBtn.type = 'button';
      closeBtn.setAttribute('aria-label', 'Close depth and pillars breakdown');
      closeBtn.addEventListener('click', () => close(true));
      hdr.append(closeBtn);
      pop.append(hdr, mk('div', 'pil-loading', 'Could not load /tags.json. Click DEPTH & PILLARS to retry.'));
    }
  }

  return { open, close, isOpen };
}
