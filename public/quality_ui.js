// OPERATIONS -> QUALITY (#quality) — Strictly lazy-loaded 4-panel Proof Quality Workbench.
// Zero inline styles, zero innerHTML, zero third-party deps, powered by public/quality.wasm (kernel_authority == 0).

const FLAG_PQ_LAW = 4096;
const FLAG_PQ_GROUNDED = 8192;
const FLAG_PQ_BRIDGE = 16384;
const FLAG_PQ_TEXT = 32768;

function el(tag, cls = '', text = '') {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== '' && text !== null && text !== undefined) n.textContent = String(text);
  return n;
}

function pipGlyph(flags, isPhys, flagged) {
  const wrap = el('span', 'q-pips');
  const specs = [
    ['L', (flags & FLAG_PQ_LAW) !== 0 ? (isPhys ? 'ok' : 'na') : (flagged ? 'bad' : 'warn'), 'P1 Law/Scale'],
    ['M', (flags & FLAG_PQ_GROUNDED) !== 0 ? 'ok' : (flagged ? 'bad' : 'warn'), 'P2 Witness/Mutation'],
    ['S', (flags & FLAG_PQ_GROUNDED) !== 0 ? 'ok' : (flagged ? 'bad' : 'warn'), 'P3 Reference Solver'],
    ['B', (flags & FLAG_PQ_BRIDGE) !== 0 ? 'ok' : (isPhys ? 'warn' : 'na'), 'P4 Observable Bridge'],
    ['T', (flags & FLAG_PQ_TEXT) !== 0 ? 'ok' : 'warn', 'Statement-to-Text Fidelity'],
  ];
  for (const [ch, tone, title] of specs) {
    const p = el('span', `q-pip q-pip-${tone}`, ch);
    p.title = `${title}: ${tone.toUpperCase()}`;
    wrap.append(p);
  }
  return wrap;
}

function provenanceBadge(prov) {
  if (prov === 'human_audited') return el('span', 'q-badge q-badge-ok', '[HUMAN-AUDITED]');
  if (prov === 'dual_ai_blind') return el('span', 'q-badge q-badge-ok', '[DUAL-AI BLIND-CHECKED]');
  return el('span', 'q-badge q-badge-warn', '[UNREVIEWED AI DRAFT]');
}

export async function mountQualityView(root, opts = {}) {
  const assetUrl = opts.assetUrl || ((p) => p);
  root.replaceChildren(el('div', 'q-sub', 'Loading Proof Quality Engine (quality.wasm + quality-ledger.json)…'));

  // Lazy-load stylesheet once
  if (!document.querySelector('link[data-quality-css]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = assetUrl('/quality.css');
    link.dataset.qualityCss = '1';
    document.head.appendChild(link);
  }

  let wasmExports = null;
  let ledger = null;

  const [wasmRes, ledgerRes] = await Promise.all([
    fetch(assetUrl('/quality.wasm'))
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .then((buf) => (buf ? WebAssembly.instantiate(buf) : null))
      .then((res) => res?.instance?.exports || null)
      .catch(() => null),
    fetch(assetUrl('/quality-ledger.json'))
      .then((r) => (r.ok ? r.json() : fetch(assetUrl('/data/quality-ledger.json')).then((r2) => (r2.ok ? r2.json() : null))))
      .catch(() => fetch(assetUrl('/data/quality-ledger.json')).then((r2) => (r2.ok ? r2.json() : null)).catch(() => null)),
  ]);
  wasmExports = wasmRes;
  ledger = ledgerRes || { summary: {}, headlines: [], bridges: [], calibration_schedule: { strata: [] } };

  let activeSub = opts.initialSub || 'matrix';
  if (!['matrix', 'sandbox', 'bridges', 'calibrate'].includes(activeSub)) activeSub = 'matrix';
  let matrixFilter = 'all';
  let matrixQuery = '';

  // Calibration state (strictly local in browser memory, exported via Ed25519 signed receipt)
  const calState = {
    checked: 0,
    defects: 0,
    glossOpened: 0,
    idx: 0,
    decisions: [],
    lastReceipt: null,
  };

  function openSource(modPath, decl = '') {
    if (typeof opts.onOpenSource === 'function') opts.onOpenSource(modPath, decl);
  }

  function openDossier(modPath) {
    if (typeof opts.onOpenDossier === 'function') opts.onOpenDossier(modPath);
  }

  function setSub(sub) {
    activeSub = sub;
    if (typeof opts.onSubChange === 'function') opts.onSubChange(sub);
    render();
  }

  function renderMatrix(body) {
    const sum = ledger.summary || {};
    const kpis = el('div', 'q-kpis');
    const addKpi = (k, v, s) => {
      const box = el('div', 'q-kpi');
      box.append(el('span', 'q-kpi-k', k), el('span', 'q-kpi-v', v), el('span', 'q-kpi-s', s));
      kpis.append(box);
    };
    addKpi('GRADED HEADLINES', sum.total_headlines ?? 0, `${sum.physics_headlines ?? 0} physics · ${sum.pure_math_headlines ?? 0} pure math`);
    addKpi('P1 LAW & SCALE', sum.p1_law_passed ?? 0, 'Scoped physics contracts + pure-math N/A');
    addKpi('P2/3/5 GROUNDED', sum.p2_3_5_grounded ?? 0, 'Coupled witnesses + Tier-0 reference solvers');
    addKpi('P4 COPB BRIDGES', sum.p4_bridge_proved ?? 0, 'ObservableBridgeGates & B3 bridges');
    addKpi('TEXT FIDELITY', sum.text_verified ?? 0, 'Dual-AI blind / human LQAS verified');
    addKpi('UPGRADE TARGETS', sum.upgrade_targets ?? 0, 'Flagged toy/sampled/typed-in headlines');
    body.append(kpis);

    const fbar = el('div', 'q-filters');
    for (const [id, lbl] of [
      ['all', 'ALL'],
      ['physics', 'PHYSICS ONLY'],
      ['math', 'PURE MATH (N/A)'],
      ['upgrade', 'UPGRADE TARGETS'],
      ['bridged', 'COPB BRIDGED'],
    ]) {
      const btn = el('button', `q-fchip${matrixFilter === id ? ' active' : ''}`, lbl);
      btn.type = 'button';
      btn.addEventListener('click', () => { matrixFilter = id; render(); });
      fbar.append(btn);
    }
    const qIn = el('input', 'q-search');
    qIn.type = 'search';
    qIn.placeholder = 'Filter by tag (PP-0293), module, pillar, solver…';
    qIn.value = matrixQuery;
    qIn.addEventListener('input', () => { matrixQuery = qIn.value.trim().toLowerCase(); renderMatrixTable(tableWrap); });
    fbar.append(qIn);
    body.append(fbar);

    const tableWrap = el('div', 'q-table-wrap');
    body.append(tableWrap);
    renderMatrixTable(tableWrap);
  }

  function renderMatrixTable(tableWrap) {
    tableWrap.replaceChildren();
    const list = (ledger.headlines || []).filter((h) => {
      if (matrixFilter === 'physics' && !h.is_physics_domain) return false;
      if (matrixFilter === 'math' && h.is_physics_domain) return false;
      if (matrixFilter === 'upgrade' && h.p1_law !== 'upgrade_target' && h.p2_3_5_grounded !== 'flagged') return false;
      if (matrixFilter === 'bridged' && (h.pq_flags & FLAG_PQ_BRIDGE) === 0) return false;
      if (matrixQuery) {
        const hay = `${h.tag || ''} ${h.module || ''} ${h.decl || ''} ${h.pillar || ''} ${h.solver_key || ''}`.toLowerCase();
        if (!hay.includes(matrixQuery)) return false;
      }
      return true;
    });

    const tbl = el('table', 'q-table');
    const thead = el('thead');
    const hr = el('tr');
    for (const h of ['TAG / MODULE', 'GRADE · DOMAIN', '5-PILLAR MATRIX', 'REF SOLVER', 'TEXT PROVENANCE']) {
      hr.append(el('th', '', h));
    }
    thead.append(hr);
    const tbody = el('tbody');
    for (const h of list.slice(0, 80)) {
      const tr = el('tr');
      const tdMod = el('td');
      const modBtn = el('button', 'q-link', `${h.tag ? `${h.tag} · ` : ''}${h.module.replace(/^PhysProof\./, '')}`);
      modBtn.type = 'button';
      modBtn.addEventListener('click', () => openDossier(h.module));
      tdMod.append(modBtn);
      if (h.flag_reason) tdMod.append(el('div', 'q-sub', h.flag_reason));

      const tdDom = el('td');
      tdDom.append(
        el('span', 'q-badge', (h.grade || 'whole').toUpperCase()),
        el('span', 'q-sub', ` ${h.is_physics_domain ? 'PHYSICS' : 'PURE MATH'}`),
      );

      const tdPips = el('td');
      tdPips.append(pipGlyph(h.pq_flags || 0, h.is_physics_domain, Boolean(h.flag_reason)));

      const tdSolv = el('td', '', h.solver_key || '—');
      const tdProv = el('td');
      tdProv.append(provenanceBadge(h.text_provenance));

      tr.append(tdMod, tdDom, tdPips, tdSolv, tdProv);
      tbody.append(tr);
    }
    tbl.append(thead, tbody);
    tableWrap.append(tbl);
    if (list.length > 80) {
      tableWrap.append(el('div', 'q-sub', `Showing 80 of ${list.length} matching headlines — narrow filter to inspect all.`));
    }
  }

  function renderSandbox(body) {
    const warn = el('div', 'q-banner q-banner-warn');
    warn.append(
      el('span', '', 'OFF-KERNEL NUMERICAL FALSIFIER · KERNEL AUTHORITY = 0 (public/quality.wasm bare-metal Rust #![no_std])'),
    );
    const bridgeBtn = el('button', 'btn btn-xs', 'CLASS A KERNEL BRIDGE: ObservableBridgeGates.lean');
    bridgeBtn.type = 'button';
    bridgeBtn.addEventListener('click', () => openSource('PhysProof.Validation.Shards.ObservableBridgeGates'));
    warn.append(bridgeBtn);
    body.append(warn);

    if (!wasmExports) {
      body.append(el('div', 'q-sub', 'quality.wasm failed to instantiate in this browser context.'));
      return;
    }

    const grid = el('div', 'q-grid');

    // Card 1: 2Q Interacting GKSL vs H=0 Pure-Dephasing Surrogate (PP-0293)
    {
      const card = el('div', 'q-card');
      const ch = el('div', 'q-card-h');
      ch.append(el('span', 'q-card-t', '1 · 2-Qubit GKSL vs H=0 Pure-Dephasing (PP-0293)'), el('span', 'q-badge q-badge-ok', 'CLASS A BRIDGE PROVED'));
      const gVal = el('span', '', '0.20');
      const dtVal = el('span', '', '0.25');
      const frobVal = el('span', 'q-metric-val', '—');
      const popVal = el('span', 'q-metric-val', '—');
      const sGam = el('input'); sGam.type = 'range'; sGam.min = '0.00'; sGam.max = '1.00'; sGam.step = '0.05'; sGam.value = '0.20';
      const sDt = el('input'); sDt.type = 'range'; sDt.min = '0.05'; sDt.max = '0.60'; sDt.step = '0.05'; sDt.value = '0.25';
      const update = () => {
        const g = parseFloat(sGam.value);
        const dt = parseFloat(sDt.value);
        gVal.textContent = g.toFixed(2);
        dtVal.textContent = dt.toFixed(2);
        frobVal.textContent = wasmExports.gksl_frob_gap(g, dt, 0.3, 0.4).toFixed(6);
        popVal.textContent = wasmExports.gksl_pop_gap(g, dt, 0.3, 0.4).toFixed(6);
      };
      sGam.addEventListener('input', update);
      sDt.addEventListener('input', update);
      const r1 = el('div', 'q-ctrl-row'); r1.append(el('span', '', 'Dephasing γ:'), sGam, gVal);
      const r2 = el('div', 'q-ctrl-row'); r2.append(el('span', '', 'Step dt:'), sDt, dtVal);
      const mr = el('div', 'q-metric-row');
      const b1 = el('div', 'q-metric-box'); b1.append(el('span', 'q-metric-lbl', 'FROBENIUS ERROR vs H=0'), frobVal);
      const b2 = el('div', 'q-metric-box'); b2.append(el('span', 'q-metric-lbl', 'COHERENCE POP SHIFT'), popVal);
      mr.append(b1, b2);
      const srcBtn = el('button', 'q-link', 'Inspect interacting2QGKSLContract in FlagshipBridges.lean');
      srcBtn.type = 'button';
      srcBtn.addEventListener('click', () => openSource('PhysProof.Physics.Contracts.FlagshipBridges', 'interacting2QGKSLContract'));
      card.append(ch, r1, r2, mr, srcBtn);
      update();
      grid.append(card);
    }

    // Card 2: Landauer + W2 Transport vs Target-Anchored wMin Surrogate (PP-0246)
    {
      const card = el('div', 'q-card');
      const ch = el('div', 'q-card-h');
      ch.append(el('span', 'q-card-t', '2 · Landauer + W₂ Identity-Channel Zero-Work (PP-0246)'), el('span', 'q-badge q-badge-ok', 'CLASS A BRIDGE PROVED'));
      const pLbl = el('span', '', '0.10');
      const trueV = el('span', 'q-metric-val', '—');
      const surrV = el('span', 'q-metric-val', '—');
      const sP = el('input'); sP.type = 'range'; sP.min = '0.05'; sP.max = '0.95'; sP.step = '0.05'; sP.value = '0.10';
      const update = () => {
        const p = parseFloat(sP.value);
        pLbl.textContent = p.toFixed(2);
        trueV.textContent = wasmExports.landauer_w2_heat(p, p, 1.0, 1.0, 0.5, 1.0, 0).toFixed(6);
        surrV.textContent = wasmExports.landauer_w2_heat(p, p, 1.0, 1.0, 0.5, 1.0, 1).toFixed(6);
      };
      sP.addEventListener('input', update);
      const r1 = el('div', 'q-ctrl-row'); r1.append(el('span', '', 'Identity p₀ = p₁:'), sP, pLbl);
      const mr = el('div', 'q-metric-row');
      const b1 = el('div', 'q-metric-box'); b1.append(el('span', 'q-metric-lbl', 'TRUE HEAT Q(p,p)'), trueV);
      const b2 = el('div', 'q-metric-box'); b2.append(el('span', 'q-metric-lbl', 'SURROGATE HEAT (wMin)'), surrV);
      mr.append(b1, b2);
      const srcBtn = el('button', 'q-link', 'Inspect landauerW2ErasureModel in FlagshipBridges.lean');
      srcBtn.type = 'button';
      srcBtn.addEventListener('click', () => openSource('PhysProof.Physics.Contracts.FlagshipBridges', 'landauerW2ErasureModel'));
      card.append(ch, r1, mr, srcBtn);
      update();
      grid.append(card);
    }

    // Card 3: 3D Kronecker Torus (1, sqrt 2, 1 + sqrt 2) Void (PP-0023)
    {
      const card = el('div', 'q-card');
      const ch = el('div', 'q-card-h');
      ch.append(el('span', 'q-card-t', '3 · T³ Kronecker Subtorus Void (PP-0023)'), el('span', 'q-badge q-badge-ok', 'COUNTEREXAMPLE PROVED'));
      const depV = el('span', 'q-metric-val', wasmExports.kronecker_torus_min_dist(1, Math.SQRT2, 1 + Math.SQRT2, 8000).toFixed(6));
      const indV = el('span', 'q-metric-val', wasmExports.kronecker_torus_min_dist(1, Math.SQRT2, Math.sqrt(3), 8000).toFixed(6));
      const mr = el('div', 'q-metric-row');
      const b1 = el('div', 'q-metric-box'); b1.append(el('span', 'q-metric-lbl', 'Q-DEP (1,√2,1+√2) VOID'), depV);
      const b2 = el('div', 'q-metric-box'); b2.append(el('span', 'q-metric-lbl', 'Q-INDEP (1,√2,√3) DIST'), indV);
      mr.append(b1, b2);
      const srcBtn = el('button', 'q-link', 'Inspect kronecker_t3_q_dependent_counterexample');
      srcBtn.type = 'button';
      srcBtn.addEventListener('click', () => openSource('PhysProof.Physics.Contracts.FlagshipBridges', 'kronecker_t3_q_dependent_counterexample'));
      card.append(ch, el('div', 'q-sub', 'Pairwise irrationality fails to fill T³ (hole radius 1/(2√3) ≈ 0.288675); requires LinearIndependent ℚ.'), mr, srcBtn);
      grid.append(card);
    }

    // Card 4: Delft / NIST Bell Two-Regime Loophole Margin (PP-0035, PP-0281)
    {
      const card = el('div', 'q-card');
      const ch = el('div', 'q-card-h');
      ch.append(el('span', 'q-card-t', '4 · Bell Two-Regime Null & δ_crit Margin (PP-0035 / PP-0281)'), el('span', 'q-badge q-badge-warn', 'E3 CAP WITHOUT RAW HASH'));
      const kLbl = el('span', '', '196');
      const pTail = el('span', 'q-metric-val', '—');
      const dCrit = el('span', 'q-metric-val', wasmExports.bell_nist_delta_crit(1.004, 0.995, 0.995, 0.995).toFixed(6));
      const sK = el('input'); sK.type = 'range'; sK.min = '184'; sK.max = '210'; sK.step = '1'; sK.value = '196';
      const update = () => {
        const k = parseInt(sK.value, 10);
        kLbl.textContent = String(k);
        pTail.textContent = wasmExports.bell_binomial_tail(245, k, 0.75).toFixed(6);
      };
      sK.addEventListener('input', update);
      const r1 = el('div', 'q-ctrl-row'); r1.append(el('span', '', 'Delft Wins K (N=245):'), sK, kLbl);
      const mr = el('div', 'q-metric-row');
      const b1 = el('div', 'q-metric-box'); b1.append(el('span', 'q-metric-lbl', 'EXACT LHV P[X≥K]'), pTail);
      const b2 = el('div', 'q-metric-box'); b2.append(el('span', 'q-metric-lbl', '4-CORNER δ_crit'), dCrit);
      mr.append(b1, b2);
      card.append(ch, r1, mr, el('div', 'q-sub', 'Honest Delft binomial p=0.039078 passes Regime A; loose 0.191 Ville bound fails Regime A (15.85% classical pass).'));
      update();
      grid.append(card);
    }

    body.append(grid);
  }

  function renderBridges(body) {
    const info = el('div', 'q-banner q-banner-ok');
    info.append(el('span', '', 'CROSS-FAMILY CANONICAL-OBSERVABLE PROJECTION BRIDGES (COPB) · 15th Shard ObservableBridgeGates.lean · p95 Hard Cap = 160 Tokens'));
    const engBtn = el('button', 'btn btn-xs', 'OPEN #engine/audit');
    engBtn.type = 'button';
    engBtn.addEventListener('click', () => opts.onSwitchView?.('engine', 'audit'));
    info.append(engBtn);
    body.append(info);

    const grid = el('div', 'q-grid');
    for (const b of ledger.bridges || []) {
      const card = el('div', 'q-card');
      const ch = el('div', 'q-card-h');
      ch.append(el('span', 'q-card-t', `${b.tag} · ${b.title}`), el('span', 'q-badge q-badge-ok', 'NON-CONSTANT π PROVED'));

      const meter = el('meter', 'q-meter');
      meter.min = 0;
      meter.max = b.hard_cap_tokens || 160;
      meter.value = b.projection_tokens || 0;

      const chips = el('div', 'q-chips');
      chips.append(
        el('span', 'q-chip', `|π| = ${b.projection_tokens} / ${b.hard_cap_tokens} tok`),
        el('span', 'q-chip', b.antecedent_free_rejected ? 'Antecedent-Free: REJECTED ✓' : 'Antecedent-Free: UNCHECKED'),
        el('span', 'q-chip', `Solver: ${b.solver_key}`),
      );

      const acts = el('div', 'q-acts');
      const b1 = el('button', 'q-link', `Model A: ${b.model_a_module.replace(/^PhysProof\./, '')}`);
      b1.type = 'button';
      b1.addEventListener('click', () => openDossier(b.model_a_module));
      const b2 = el('button', 'q-link', `Bridge: ${b.bridge_decl.split('.').slice(-1)[0]}`);
      b2.type = 'button';
      b2.addEventListener('click', () => openSource(b.bridge_module, b.bridge_decl.split('.').slice(-1)[0]));
      acts.append(b1, b2);

      card.append(ch, meter, chips, acts);
      grid.append(card);
    }
    body.append(grid);
  }

  function renderCalibrate(body) {
    const sched = ledger.calibration_schedule || {};
    const nDone = calState.checked;
    const kBad = calState.defects;
    const villeUpper = wasmExports ? wasmExports.ville_beta_binom_upper(Math.max(1, nDone), kBad, 0.05) : 1.0;
    const lqasS2a = wasmExports ? wasmExports.hypergeom_upper_bound(264, 50, 0, 0.05) : 0.05;
    const lqasS2b = wasmExports ? wasmExports.hypergeom_upper_bound(216, 51, 0, 0.05) : 0.05;

    const kpis = el('div', 'q-kpis');
    const addK = (k, v, s) => {
      const box = el('div', 'q-kpi');
      box.append(el('span', 'q-kpi-k', k), el('span', 'q-kpi-v', v), el('span', 'q-kpi-s', s));
      kpis.append(box);
    };
    addK('3-STRATUM LQAS TARGET', `${sched.total_zero_defect_sample ?? 116}`, '15 S1 + 50 S2a + 51 S2b (<5% @ 95%)');
    addK('SESSION REVIEWED', `${nDone} (${kBad} fail)`, `Gloss opened: ${calState.glossOpened}x`);
    addK('VILLE 95% UPPER BOUND', nDone > 0 ? `${(villeUpper * 100).toFixed(2)}%` : '—', 'Anytime-valid Beta-Binom(0.5, 19.5)');
    addK('S2a / S2b ZERO-DEFECT CEIL', `${(lqasS2a * 100).toFixed(1)}% / ${(lqasS2b * 100).toFixed(1)}%`, 'm_canary = 94 AST mutants');
    body.append(kpis);

    const items = (ledger.headlines || []).slice(0, 116);
    const cur = items[calState.idx % Math.max(1, items.length)] || null;
    if (!cur) {
      body.append(el('div', 'q-sub', 'No headlines available in quality-ledger.json.'));
      return;
    }

    const card = el('div', 'q-card');
    const ch = el('div', 'q-card-h');
    ch.append(
      el('span', 'q-card-t', `Signature-First Human Audit #${calState.idx + 1} · ${cur.tag || cur.module}`),
      el('span', 'q-badge q-badge-ok', 'STRICT CSP · SIGNATURE OPEN FIRST'),
    );

    // Zone A: Machine-unfolded formal statement OPEN AT TOP
    const zoneA = el('div', 'q-zone-a');
    zoneA.append(
      el('div', 'q-kpi-k', 'ZONE A · KERNEL-CHECKED FORMAL STATEMENT (UNFOLDED)'),
      el('pre', 'q-pre', cur.signature_preview || `theorem ${cur.decl}`),
    );
    const sv = cur.scope_vector || {};
    const svChips = el('div', 'q-chips');
    for (const [k, v] of Object.entries(sv)) {
      svChips.append(el('span', 'q-chip', `${k}: ${v}`));
    }
    const srcBtn = el('button', 'q-link', `Open Sanctuary Source: ${cur.module}`);
    srcBtn.type = 'button';
    srcBtn.addEventListener('click', () => openSource(cur.module, (cur.decl || '').split('.').slice(-1)[0]));
    zoneA.append(svChips, srcBtn);

    // Zone B: Plain-English gloss COLLAPSED behind explicit opt-in toggle
    const zoneB = el('div', 'q-zone-b');
    const zbh = el('div', 'q-card-h');
    zbh.append(el('span', 'q-kpi-k', 'ZONE B · PLAIN SUMMARY · NOT CHECKED BY LEAN'), provenanceBadge(cur.text_provenance));
    const glossDet = el('details');
    const glossSum = el('summary', '', 'Reveal AI plain-English gloss (logged in telemetry)');
    glossDet.addEventListener('toggle', () => { if (glossDet.open) calState.glossOpened += 1; });
    glossDet.append(glossSum, el('div', 'q-sub', `Grade: ${cur.grade} · Pillar: ${cur.pillar} · Solver: ${cur.solver_key}`));
    zoneB.append(zbh, glossDet);

    const acts = el('div', 'q-acts');
    const passBtn = el('button', 'btn btn-xs', 'RECORD PASS (FAITHFUL)');
    passBtn.type = 'button';
    passBtn.addEventListener('click', () => {
      calState.checked += 1;
      calState.decisions.push({ decl: cur.decl, verdict: 'PASS', gloss_opened: glossDet.open });
      calState.idx += 1;
      render();
    });
    const failBtn = el('button', 'btn btn-xs', 'RECORD FAIL (DISCREPANCY)');
    failBtn.type = 'button';
    failBtn.addEventListener('click', () => {
      calState.checked += 1;
      calState.defects += 1;
      calState.decisions.push({ decl: cur.decl, verdict: 'FAIL', gloss_opened: glossDet.open });
      calState.idx += 1;
      render();
    });
    const signBtn = el('button', 'btn btn-xs', 'SIGN ZERO-PII RECEIPT (Ed25519)');
    signBtn.type = 'button';
    signBtn.addEventListener('click', async () => {
      const payload = {
        schema: 'physproof-human-lqas-receipt/v1',
        kernel_authority: 0,
        checked: calState.checked,
        defects: calState.defects,
        gloss_opened: calState.glossOpened,
        ville_upper_95: Number(villeUpper.toFixed(6)),
        decisions: calState.decisions,
      };
      const raw = new TextEncoder().encode(JSON.stringify(payload));
      let sigHex = 'webcrypto-ed25519-unavailable';
      try {
        if (crypto?.subtle?.generateKey) {
          const kp = await crypto.subtle.generateKey({ name: 'Ed25519' }, false, ['sign', 'verify']);
          const sigBuf = await crypto.subtle.sign('Ed25519', kp.privateKey, raw);
          sigHex = Array.from(new Uint8Array(sigBuf)).map((b) => b.toString(16).padStart(2, '0')).join('');
        }
      } catch (_) {}
      calState.lastReceipt = JSON.stringify({ ...payload, signature_ed25519_hex: sigHex }, null, 2);
      render();
    });
    acts.append(passBtn, failBtn, signBtn);

    card.append(ch, zoneA, zoneB, acts);
    if (calState.lastReceipt) {
      card.append(el('pre', 'q-pre', calState.lastReceipt));
    }
    body.append(card);
  }

  function render() {
    root.replaceChildren();
    const hdr = el('div', 'q-hdr');
    const tw = el('div', 'q-title-wrap');
    tw.append(
      el('div', 'q-title', 'OPERATIONS · PROOF QUALITY & PHYSICAL REALITY ENGINE'),
      el('div', 'q-sub', 'Five-Pillar Physical Grounding, COPB Observable Bridges, Reference Solvers (quality.wasm) & Signature-First LQAS Calibration'),
    );
    const subnav = el('div', 'q-subnav');
    for (const [id, lbl] of [
      ['matrix', '1 · MATRIX'],
      ['sandbox', '2 · SOLVER SANDBOX'],
      ['bridges', '3 · COPB BRIDGES'],
      ['calibrate', '4 · LQAS CALIBRATE'],
    ]) {
      const btn = el('button', `q-tab${activeSub === id ? ' active' : ''}`, lbl);
      btn.type = 'button';
      btn.dataset.qualitySub = id;
      btn.addEventListener('click', () => setSub(id));
      subnav.append(btn);
    }
    hdr.append(tw, subnav);
    root.append(hdr);

    const body = el('div', 'q-body');
    if (activeSub === 'matrix') renderMatrix(body);
    else if (activeSub === 'sandbox') renderSandbox(body);
    else if (activeSub === 'bridges') renderBridges(body);
    else renderCalibrate(body);
    root.append(body);
  }

  render();
  return { setSub, getActiveSub: () => activeSub };
}
