// PhysProof Live — Strictly Lazy What-If Transitive Purity Simulator (Rust ui.wasm)
// & Zero-Mathlib Graduation Distance Frontier UI (+0 B cold boot, strict CSP: zero inline styles or HTML injection).

const [{ loadUiWasm, uiWhatIfLoadPplg, uiWhatIfRankMarginal, uiWhatIfSimulate }, { add }] = await Promise.all([
  import(`./ui_wasm.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
]);

const ASSET_V = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; } })();
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

let whatIfInitP = null;
let whatIfUi = null;
let gradDataP = null;

function ensureCss() {
  if (typeof document === 'undefined' || document.getElementById('idx-tb-css-link')) return;
  const link = document.createElement('link');
  link.id = 'idx-tb-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/index_toolbar.css');
  document.head.appendChild(link);
}

let graphBytesP = null;
let importersOf = null; // imported id -> [{ id, constUses, typeUses }]

function loadGraphBytes() {
  graphBytesP ||= fetch(assetUrl('/graph.bin'))
    .then((r) => (r.ok ? r : fetch(assetUrl('/data/graph.bin'))))
    .then((r) => { if (!r.ok) throw new Error(`graph.bin HTTP ${r.status}`); return r.arrayBuffer(); })
    .catch((err) => { graphBytesP = null; throw err; });
  return graphBytesP;
}

/** The modules that import `modId`, from the edge table of graph.bin; candidate edges (kind 5 and up) are no imports. */
export async function getModuleImporters(modId) {
  if (!importersOf) {
    const bin = await loadGraphBytes();
    const dv = new DataView(bin);
    const [nodes, edges, , , edgesOff, extOff] = [8, 12, 16, 20, 24, 28].map((at) => dv.getUint32(at, true));
    const usesOff = extOff + nodes * 16;
    if (dv.getUint32(4, true) < 2 || usesOff + edges * 4 > bin.byteLength) return null; // a file without use counts
    importersOf = new Map();
    for (let i = 0; i < edges; i++) {
      if (dv.getUint8(usesOff + i * 4 + 2) >= 5) continue;
      const to = dv.getUint32(edgesOff + i * 8 + 4, true);
      if (!importersOf.has(to)) importersOf.set(to, []);
      importersOf.get(to).push({ id: dv.getUint32(edgesOff + i * 8, true), constUses: dv.getUint16(usesOff + i * 4, true), typeUses: dv.getUint8(usesOff + i * 4 + 3) });
    }
  }
  return importersOf.get(modId) || [];
}

export async function ensureWhatIfReady() {
  whatIfInitP ||= (async () => {
    const [ui, buf] = await Promise.all([loadUiWasm(), loadGraphBytes()]);
    const base = uiWhatIfLoadPplg(ui, new Uint8Array(buf));
    if (!base) throw new Error('ui.wasm whatif_load_pplg failed');
    whatIfUi = ui;
    return { ui, base };
  })().catch((err) => { whatIfInitP = null; throw err; });
  return whatIfInitP;
}

export async function ensureGradFrontier() {
  gradDataP ||= fetch(assetUrl('/data/grad-frontier.json'))
    .then((r) => { if (!r.ok) throw new Error(`grad-frontier HTTP ${r.status}`); return r.json(); })
    .catch((err) => { gradDataP = null; throw err; });
  return gradDataP;
}

export async function getModuleGradInfo(modPath) {
  const doc = await ensureGradFrontier();
  const entry = doc?.modules?.[modPath];
  if (!entry) return null;
  const [dMl, dTc, tMl, tTc, ids] = entry;
  const total = add(tMl, tTc);
  if (total === undefined) return null; // without its counts a module would pass as free of Mathlib
  const pool = doc.ext_pool || [];
  const blockers = (ids || []).map((i) => pool[i]).filter(Boolean);
  const tier = total === 0 ? 0 : total <= 5 ? 1 : total <= 20 ? 2 : 3;
  const tierLabel = tier === 0 ? 'ZERO-MATHLIB' : tier === 1 ? 'NEAR-ZERO (≤5)' : tier === 2 ? 'LIGHT (6–20)' : 'DEEP (>20)';
  return { dMl, dTc, tMl, tTc, total, tier, tierLabel, blockers, summary: doc.summary };
}

export async function getGradPathsForMode(mode) {
  const doc = await ensureGradFrontier();
  const mods = doc?.modules || {};
  const paths = [];
  for (const [p, entry] of Object.entries(mods)) {
    const tot = add(entry[2], entry[3]);
    if (mode === 'zero' && tot === 0) paths.push(p);
    else if (mode === 'near' && tot >= 1 && tot <= 5) paths.push(p);
    else if (mode === 'zero-or-near' && tot <= 5) paths.push(p);
  }
  const label = mode === 'zero' ? 'Zero-Mathlib (0 ext)' : mode === 'near' ? 'Near-Zero Mathlib (≤5 ext)' : 'Graduation Frontier (≤5 ext)';
  return { paths, label, summary: doc?.summary || null };
}

export async function getModuleWhatIfImpact(modId, debtMask = 6) {
  const { ui } = await ensureWhatIfReady();
  const res = uiWhatIfSimulate(ui, [modId], debtMask);
  if (!res) return null;
  const basePct = res.projTotal > 0 ? (100 * res.basePure) / res.projTotal : 0;
  const simPct = res.projTotal > 0 ? (100 * res.simPure) / res.projTotal : 0;
  return { ...res, basePct, simPct };
}

// ============================================================================
// Interactive What-If Transitive Purity Attack Board Modal
// ============================================================================

let modalEl = null;
let selectedIds = new Set();
let activeMask = 6; // 6 = sorry + axiom, 2 = sorry only, 4 = axiom only
let activeCtx = null;

function mkBtn(txt, cls, tipKey, onClick, tipLive = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = cls;
  b.textContent = txt;
  if (tipKey) b.dataset.tipKey = tipKey;
  if (tipLive) b.dataset.tipLive = tipLive;
  if (onClick) b.addEventListener('click', onClick);
  return b;
}

export function closeWhatIfModal() {
  if (modalEl) modalEl.hidden = true;
}

function renderWhatIfBody() {
  if (!modalEl || !whatIfUi || !activeCtx) return;
  const rows = activeCtx.getRows();
  const clearArr = [...selectedIds];
  const t0 = performance.now();
  const sim = uiWhatIfSimulate(whatIfUi, clearArr, activeMask);
  const ranked = uiWhatIfRankMarginal(whatIfUi, clearArr, activeMask, 64);
  const dtMs = (performance.now() - t0).toFixed(2);
  if (!sim) return;

  const basePct = sim.projTotal > 0 ? (100 * sim.basePure) / sim.projTotal : 0;
  const simPct = sim.projTotal > 0 ? (100 * sim.simPure) / sim.projTotal : 0;
  const deltaPct = Math.max(0, simPct - basePct);

  const frag = document.createDocumentFragment();

  // Header
  const hdr = document.createElement('div');
  hdr.className = 'wi-hdr';
  const tit = document.createElement('span');
  tit.className = 'wi-title';
  tit.dataset.tipKey = 'whatif.hdr';
  tit.textContent = `◈ WHAT-IF TRANSITIVE PURITY ATTACK BOARD · Rust ui.wasm (${dtMs} ms)`;
  const closeBtn = mkBtn('✕', 'btn btn-xs btn-round', 'whatif.close', closeWhatIfModal);
  hdr.append(tit, closeBtn);
  frag.appendChild(hdr);

  // Mode & Greedy Presets bar
  const bar = document.createElement('div');
  bar.className = 'wi-bar';
  const modeGrp = document.createElement('span');
  modeGrp.className = 'flag-group';
  for (const [mVal, mLbl, mKey] of [[6, 'ALL DEBT', 'whatif.mode_all'], [2, 'SORRY ONLY', 'whatif.mode_sorry'], [4, 'AXIOMS ONLY', 'whatif.mode_axiom']]) {
    modeGrp.appendChild(mkBtn(mLbl, `fbtn${activeMask === mVal ? ' active' : ''}`, mKey, () => {
      activeMask = mVal;
      renderWhatIfBody();
    }));
  }
  const actGrp = document.createElement('span');
  actGrp.className = 'wi-acts';
  actGrp.append(
    mkBtn('TOP 3 GREEDY', 'btn btn-xs', 'whatif.top3', () => {
      selectedIds.clear();
      for (let step = 0; step < 3; step++) {
        const next = uiWhatIfRankMarginal(whatIfUi, [...selectedIds], activeMask, 1);
        if (!next.length || next[0].marginal === 0) break;
        selectedIds.add(next[0].id);
      }
      renderWhatIfBody();
    }),
    mkBtn('DUAL-DEBT 5', 'btn btn-xs', 'whatif.dual5', () => {
      selectedIds.clear();
      for (let i = 0; i < rows.length; i++) {
        if (rows[i]?.sorrys > 0 && rows[i]?.axioms > 0) selectedIds.add(i);
      }
      renderWhatIfBody();
    }),
    mkBtn('RESET', 'btn btn-xs', 'whatif.reset', () => {
      selectedIds.clear();
      renderWhatIfBody();
    }),
  );
  bar.append(modeGrp, actGrp);
  frag.appendChild(bar);

  // Live Purity Gauge
  const gauge = document.createElement('div');
  gauge.className = 'wi-gauge';
  const gTop = document.createElement('div');
  gTop.className = 'wi-gauge-top';
  const kpi = document.createElement('span');
  kpi.className = 'wi-kpi';
  kpi.dataset.tipKey = 'whatif.kpi';
  kpi.textContent = sim.unlockedCount > 0
    ? `${basePct.toFixed(1)}% → ${simPct.toFixed(1)}% (+${sim.unlockedCount} newly pure · +${deltaPct.toFixed(1)} pp)`
    : `${basePct.toFixed(1)}% transitive pure (${sim.basePure.toLocaleString()}/${sim.projTotal.toLocaleString()}) · ${sim.remainingRoots} debt roots`;
  const gActs = document.createElement('span');
  gActs.className = 'wi-acts';
  if (sim.unlockedCount > 0) {
    const unlockedPaths = sim.unlockedIds.map((id) => rows[id]?.path).filter(Boolean);
    gActs.append(
      mkBtn(`⌖ GRAPH (+${sim.unlockedCount})`, 'btn btn-xs search-graph-btn', 'whatif.jump_graph', () => {
        closeWhatIfModal();
        activeCtx.onIsolateGraph?.(unlockedPaths, `What-If Unlocked (+${unlockedPaths.length})`);
      }),
      mkBtn(`INDEX (+${sim.unlockedCount})`, 'btn btn-xs', 'whatif.jump_index', () => {
        closeWhatIfModal();
        activeCtx.onFilterIndex?.(unlockedPaths, `What-If Unlocked`);
      }),
    );
  }
  gTop.append(kpi, gActs);
  const prog = document.createElement('progress');
  prog.className = sim.unlockedCount > 0 ? 'wi-prog is-boost' : 'wi-prog';
  prog.dataset.tipKey = 'whatif.prog';
  prog.max = Math.max(1, sim.projTotal);
  prog.value = sim.simPure;
  gauge.append(gTop, prog);
  frag.appendChild(gauge);

  // Active simulated discharges strip
  if (clearArr.length > 0) {
    const chips = document.createElement('div');
    chips.className = 'wi-chips';
    const lbl = document.createElement('span');
    lbl.className = 'wi-chips-lbl';
    lbl.dataset.tipKey = 'whatif.chips_lbl';
    lbl.textContent = `ASSUMED DISCHARGED (${clearArr.length}):`;
    chips.appendChild(lbl);
    for (const id of clearArr) {
      const nm = (rows[id]?.path || `#${id}`).replace(/^PhysProof\./, '');
      chips.appendChild(mkBtn(`✓ ${nm} ✕`, 'btn btn-xs wi-chip-on', 'whatif.chip_remove', () => {
        selectedIds.delete(id);
        renderWhatIfBody();
      }, rows[id]?.path || nm));
    }
    frag.appendChild(chips);
  }

  // Ranked Marginal Unlock Table
  const tblHdr = document.createElement('div');
  tblHdr.className = 'wi-tbl-hdr';
  for (const [col, ck] of [['DISCHARGE', 'discharge'], ['DEBT ROOT MODULE', 'module'], ['DEBT', 'debt'], ['TRUE MARGINAL', 'marginal'], ['RAW BLAST', 'blast']]) {
    const s = document.createElement('span');
    s.textContent = col;
    s.dataset.tipKey = `whatif.col.${ck}`;
    tblHdr.appendChild(s);
  }
  frag.appendChild(tblHdr);

  const list = document.createElement('div');
  list.className = 'wi-list';
  for (const item of ranked) {
    const m = rows[item.id];
    if (!m) continue;
    const row = document.createElement('div');
    row.className = item.marginal > 0 ? 'wi-row is-unlock' : 'wi-row is-blocked';

    const tog = mkBtn('+ SIM', 'btn btn-xs wi-sim-btn', 'whatif.sim_btn', () => {
      selectedIds.add(item.id);
      renderWhatIfBody();
    }, m.path);

    const modBtn = mkBtn(m.path.replace(/^PhysProof\./, ''), 'wi-mod-btn', 'whatif.mod_btn', () => {
      closeWhatIfModal();
      activeCtx.onOpenDossier?.(item.id);
    }, m.path);
    modBtn.dataset.leanMod = m.path;

    const debt = document.createElement('span');
    debt.className = m.sorrys > 0 && m.axioms > 0 ? 'wi-debt c-sorry' : m.sorrys > 0 ? 'wi-debt c-sorry' : 'wi-debt c-ax';
    debt.dataset.tipKey = 'whatif.debt';
    debt.textContent = m.sorrys > 0 && m.axioms > 0 ? `S:${m.sorrys}·A:${m.axioms}` : m.sorrys > 0 ? `S:${m.sorrys}` : `A:${m.axioms}`;

    const marg = document.createElement('span');
    marg.className = item.marginal > 0 ? 'wi-marg c-pure' : 'wi-marg c-dim';
    marg.textContent = item.marginal > 0 ? `+${item.marginal} pure` : '+0 co-blocked';
    marg.dataset.tipKey = item.marginal > 0 ? 'whatif.marg_unlock' : 'whatif.marg_coblocked';
    marg.dataset.tipLive = item.marginal > 0
      ? `+${item.marginal} modules flip to 100% transitive purity`
      : `${item.rawBlast} downstream modules also blocked by another root`;

    const blast = document.createElement('span');
    blast.className = 'wi-blast';
    blast.dataset.tipKey = 'whatif.blast';
    blast.textContent = `↓${item.rawBlast}`;

    row.append(tog, modBtn, debt, marg, blast);
    list.appendChild(row);
  }
  frag.appendChild(list);

  const foot = document.createElement('div');
  foot.className = 'wi-foot';
  foot.dataset.tipKey = 'whatif.foot';
  foot.textContent = 'Exact reverse-CSR BFS over graph.bin inside bare-metal Rust ui.wasm. Marginal unlock Δ(r|C) measures modules that flip to 100% transitive purity when r is discharged next; co-blocked roots unlock synergy waves once paired.';
  frag.appendChild(foot);

  modalEl.replaceChildren(frag);
}

export async function openWhatIfModal(ctx, preselectId = -1) {
  ensureCss();
  activeCtx = ctx;
  if (preselectId >= 0) {
    selectedIds.clear();
    selectedIds.add(preselectId);
  }
  if (!modalEl) {
    modalEl = document.createElement('div');
    modalEl.id = 'whatif-modal';
    modalEl.className = 'wi-modal';
    modalEl.setAttribute('role', 'dialog');
    modalEl.setAttribute('aria-label', 'What-If Transitive Purity Attack Simulator');
    modalEl.hidden = true;
    document.body.appendChild(modalEl);
    modalEl.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalEl && !modalEl.hidden) {
        e.preventDefault();
        e.stopPropagation();
        closeWhatIfModal();
      }
    });
    document.addEventListener('click', (e) => {
      if (modalEl && !modalEl.hidden && e.target?.isConnected && !e.target.closest?.('#whatif-modal, #mfp-whatif-btn, .md-whatif-open')) {
        closeWhatIfModal();
      }
    });
  }
  modalEl.hidden = false;
  modalEl.textContent = 'Loading Rust ui.wasm + graph.bin…';
  try {
    await ensureWhatIfReady();
    renderWhatIfBody();
  } catch (err) {
    modalEl.textContent = `What-If simulator error: ${err?.message || err}`;
  }
}
