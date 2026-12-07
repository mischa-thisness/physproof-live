// Lazy-loaded Offline-First 240Hz Symplectic Mechanics & Control Laboratory (`control.wasm` + Canvas2D + `nanoda_lib`)
// Pure Canvas2D v0 · Zero Durable Object writes · Zero bytes fetched on `/` cold boot.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

const INTEGRATORS = [
  { id: 0, key: 'verlet', label: 'Störmer–Verlet', short: 'VERLET', kind: 'symplectic', color: '#34d399', width: 2.2, defaultOn: true, tag: 'PP-0030' },
  { id: 1, key: 'rk4', label: 'Classical RK4', short: 'RK4', kind: 'negative', color: '#fbbf24', width: 1.8, defaultOn: true, tag: 'PP-0143' },
  { id: 2, key: 'euler', label: 'Explicit Euler', short: 'EULER', kind: 'negative', color: '#f87171', width: 1.6, defaultOn: true, tag: 'PP-0142' },
  { id: 3, key: 'yoshida', label: 'Yoshida 4th', short: 'YOSHIDA4', kind: 'symplectic', color: '#38bdf8', width: 1.7, defaultOn: false, tag: 'PP-0031' },
  { id: 4, key: 'adaptive', label: 'Adaptive-h(q) Verlet', short: 'ADAPT-H', kind: 'negative', color: '#c084fc', width: 1.7, defaultOn: false, tag: 'PP-0144' },
];

const PRESETS = [
  { id: 'duffing_well', label: 'Duffing Right Well', sys: 0, q0: 1.35, p0: 0.25, h: 0.14, omega: 1.0 },
  { id: 'duffing_sep', label: 'Near Separatrix', sys: 0, q0: 1.41, p0: 0.08, h: 0.12, omega: 1.0 },
  { id: 'duffing_fig8', label: 'Double-Well Cross', sys: 0, q0: 0.0, p0: 0.58, h: 0.12, omega: 1.0 },
  { id: 'ho_exact', label: 'HO Exact Shadow', sys: 1, q0: 1.25, p0: 0.0, h: 0.35, omega: 1.0 },
];

const TRACK5A_PROOFS = [
  {
    key: 'symplectic_stormer_verlet',
    kind: 'POSITIVE',
    tag: 'PP-0030',
    title: 'Störmer–Verlet Symplecticity',
    decl: 'PhysProof.Symplectic.KernelClosures.stormerVerlet_symplectic_kernel',
    fullDecl: 'PhysProof.Symplectic.stormerVerlet_contDiff_isSymplectic',
    url: '/proof-symplectic_stormer_verlet.ndjson.gz',
    note: 'Kick-drift-kick preserves canonical 2-form ω (det = 1).',
  },
  {
    key: 'symplectic_verlet_shadow',
    kind: 'POSITIVE',
    tag: 'PP-0032',
    title: 'HO Modified (Shadow) Hamiltonian',
    decl: 'PhysProof.Symplectic.KernelClosures.verletHO_shadow_iterate_kernel',
    fullDecl: 'PhysProof.Symplectic.verletHO_energy_bounded_all_time',
    url: '/proof-symplectic_verlet_shadow.ndjson.gz',
    note: 'Exact invariant H̃(q,p;h) for all k ∈ ℕ; bounds |H_k − H_0|.',
  },
  {
    key: 'symplectic_yoshida_3stage',
    kind: 'POSITIVE',
    tag: 'PP-0031',
    title: 'Yoshida 3-Stage Composition',
    decl: 'PhysProof.Symplectic.KernelClosures.yoshida3Stage_symplectic_kernel',
    fullDecl: 'PhysProof.Symplectic.yoshida4_contDiff_isSymplectic',
    url: '/proof-symplectic_yoshida_3stage.ndjson.gz',
    note: '3-stage symmetric Verlet composition preserves ω; O(h⁵) on HO.',
  },
  {
    key: 'symplectic_cayley_midpoint',
    kind: 'POSITIVE',
    tag: 'PP-0140',
    title: 'Cayley / Implicit Midpoint',
    decl: 'PhysProof.Symplectic.KernelClosures.cayley_midpoint_det_eq_kernel',
    fullDecl: 'PhysProof.Symplectic.cayley_transform_isSymplectic',
    url: '/proof-symplectic_cayley_midpoint.ndjson.gz',
    note: 'Cayley numerator/denominator determinants match identically.',
  },
  {
    key: 'symplectic_discrete_noether',
    kind: 'POSITIVE',
    tag: 'PP-0033',
    title: 'Discrete Noether Telescoping',
    decl: 'PhysProof.Symplectic.KernelClosures.discrete_noether_telescoping_kernel',
    fullDecl: 'PhysProof.DiscreteMechanics.discrete_noether_telescoping',
    url: '/proof-symplectic_discrete_noether.ndjson.gz',
    note: 'DEL + L_d symmetry enforces exact discrete momentum conservation.',
  },
  {
    key: 'symplectic_ctrl_euler_blowup',
    kind: 'NEG CTRL',
    tag: 'PP-0142',
    title: 'Explicit Euler Secular Blowup',
    decl: 'PhysProof.Symplectic.KernelClosures.explicitEulerHO_energy_iterate_kernel',
    fullDecl: 'PhysProof.Symplectic.explicitEulerHO_energy_unbounded',
    url: '/proof-symplectic_ctrl_euler_blowup.ndjson.gz',
    note: 'Exact geometric energy blowup H_k = (1 + h²ω²)^k H_0.',
  },
  {
    key: 'symplectic_ctrl_rk4_nonsymp',
    kind: 'NEG CTRL',
    tag: 'PP-0143',
    title: 'RK4 Non-Symplecticity Witness',
    decl: 'PhysProof.Symplectic.KernelClosures.rk4_non_symplectic_witness_kernel',
    fullDecl: 'PhysProof.Symplectic.rk4HO_not_symplectic',
    url: '/proof-symplectic_ctrl_rk4_nonsymp.ndjson.gz',
    note: 'Amplification |R(i)|² = 569/576 < 1 (axioms = []).',
  },
  {
    key: 'symplectic_ctrl_adaptive_h',
    kind: 'NEG CTRL',
    tag: 'PP-0144',
    title: 'Adaptive-h(q) Symplectic Break',
    decl: 'PhysProof.Symplectic.KernelClosures.adaptive_step_breaks_symplectic_kernel',
    fullDecl: 'PhysProof.Symplectic.adaptiveStormerVerletHO_not_symplectic',
    url: '/proof-symplectic_ctrl_adaptive_h.ndjson.gz',
    note: 'h(q)=½+½q² breaks canonical 2-form: det(DΦ) = 9/4 ≠ 1.',
  },
];

const SCOPE_LEDGER = [
  { id: 'PP-0030', grade: 'WHOLE', claim: 'Störmer–Verlet Symplecticity', scope: 'General C² separable H = T(p)+V(q) over complete real IPS (Fin n → ℝ).' },
  { id: 'PP-0031', grade: 'CLAUSES', claim: 'Yoshida 4th Composition', scope: 'General C² symplecticity proved; O(h⁵) one-step accuracy proved on HO.' },
  { id: 'PP-0032', grade: 'WHOLE', claim: 'HO Shadow Hamiltonian Bound', scope: 'Exact H̃_HO invariant for |hω|<2; no Gevrey BEA or nonlinear exact H overclaim.' },
  { id: 'PP-0033', grade: 'WHOLE', claim: 'Multi-DOF Discrete Noether', scope: 'Exact telescoping p_d conservation + ℝⁿ translation & SO(2) angular momentum.' },
  { id: 'PP-0139', grade: 'PURE', claim: 'Implicit Midpoint Symplectic', scope: 'Assumes smooth map satisfying midpoint fderiv law; local existence not proved.' },
  { id: 'PP-0142–4', grade: 'NEG CTRL', claim: 'Euler / RK4 / Adaptive-h Controls', scope: 'Kernel-proved blowup, non-symplecticity (569/576), and det=9/4 counterexample.' },
];

function fmtSci(v) {
  if (!Number.isFinite(v)) return '∞';
  const a = Math.abs(v);
  if (a === 0) return '0.00e+0';
  if (a >= 1e-3 && a < 1e4) return v.toFixed(4);
  return v.toExponential(2);
}

function fmtMs(ms) {
  const v = Number(ms);
  if (!Number.isFinite(v) || v < 0) return '0ms';
  if (v >= 1000) return `${(v / 1000).toFixed(2)}s`;
  if (v >= 10) return `${Math.round(v)}ms`;
  return `${v.toFixed(1)}ms`;
}

async function loadControlWasm() {
  const url = assetUrl('/control.wasm');
  if (typeof WebAssembly.instantiateStreaming === 'function') {
    try {
      const { instance } = await WebAssembly.instantiateStreaming(fetch(url), {});
      return instance;
    } catch (_) {}
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch /control.wasm (HTTP ${res.status})`);
  const bytes = await res.arrayBuffer();
  const { instance } = await WebAssembly.instantiate(bytes, {});
  return instance;
}

export async function mountControlLab(rootEl, { onVerifyProof = null, onOpenInIndex = null } = {}) {
  const q = (id) => rootEl.querySelector(`#${id}`);

  const statusEl = q('ctrl-status');
  const sysSelectEl = q('ctrl-sys-select');
  const presetGroupEl = q('ctrl-preset-group');
  const hSliderEl = q('ctrl-h-slider');
  const hValEl = q('ctrl-h-val');
  const playBtn = q('ctrl-play-btn');
  const stepBtn = q('ctrl-step-btn');
  const resetBtn = q('ctrl-reset-btn');
  const traceGroupEl = q('ctrl-trace-group');

  const phaseCanvas = q('ctrl-phase-canvas');
  const oscCanvas = q('ctrl-osc-canvas');
  const phaseCtx = phaseCanvas.getContext('2d', { alpha: false });
  const oscCtx = oscCanvas.getContext('2d', { alpha: false });

  const hudStepEl = q('ctrl-hud-step');
  const hudTimeEl = q('ctrl-hud-time');
  const hudVerletDhEl = q('ctrl-hud-verlet-dh');
  const hudShadowDhEl = q('ctrl-hud-shadow-dh');
  const hudFpsEl = q('ctrl-hud-fps');
  const metricsBodyEl = q('ctrl-metrics-body');
  const proofListEl = q('ctrl-proof-list');
  const verifyAllBtn = q('ctrl-verify-all');
  const verifyBannerEl = q('ctrl-verify-banner');
  const ledgerBodyEl = q('ctrl-ledger-body');

  const instance = await loadControlWasm();
  const wasm = instance.exports;
  const ringCap = Number(wasm.ring_cap());
  const numInt = Number(wasm.num_integrators());
  const ringPtr = Number(wasm.ring_ptr());
  const statsPtr = Number(wasm.stats_ptr());

  let ringView = new Float64Array(wasm.memory.buffer, ringPtr, numInt * ringCap * 4);
  let statsView = new Float64Array(wasm.memory.buffer, statsPtr, 48);

  const ensureViews = () => {
    if (ringView.buffer !== wasm.memory.buffer) {
      ringView = new Float64Array(wasm.memory.buffer, ringPtr, numInt * ringCap * 4);
      statsView = new Float64Array(wasm.memory.buffer, statsPtr, 48);
    }
  };

  let sysId = 0;
  let q0 = 1.35;
  let p0 = 0.25;
  let hStep = 0.14;
  let omega = 1.0;
  let running = true;
  let paused = false;
  let rafId = 0;
  let lastFrameMs = 0;
  let stepAccum = 0;
  let fpsCount = 0;
  let fpsTimer = 0;
  let currentFps = 0;
  let contourCacheKey = '';
  let contourOffscreen = null;
  const enabled = new Set(INTEGRATORS.filter((i) => i.defaultOn).map((i) => i.id));

  // Local dedicated kernel.wasm worker for inline <500ms Track 5A verification
  let kWorker = null;
  let kReqId = 0;
  const kPending = new Map();
  const kVerified = new Map();
  let batchBusy = false;

  function ensureKernelWorker() {
    if (!kWorker) {
      kWorker = new Worker(assetUrl('/kernel_worker.js'), { type: 'module' });
      kWorker.addEventListener('message', (ev) => {
        const msg = ev.data;
        if (!msg || msg.id == null) return;
        const cb = kPending.get(msg.id);
        if (cb) cb(msg);
      });
      kWorker.addEventListener('error', (ev) => {
        const err = ev?.message || 'kernel_worker error';
        for (const [id, cb] of kPending.entries()) {
          kPending.delete(id);
          cb({ id, type: 'error', error: err });
        }
      });
    }
    return kWorker;
  }

  function runSingleProof(item, btnEl, metaEl) {
    return new Promise((resolve) => {
      const id = ++kReqId;
      btnEl.disabled = true;
      btnEl.textContent = 'CHECKING…';
      btnEl.className = 'btn btn-xs btn-verify is-busy';
      kPending.set(id, (msg) => {
        if (msg.type === 'progress') {
          const pct = msg.total ? Math.round((100 * msg.checked) / msg.total) : 0;
          btnEl.textContent = `${pct}%…`;
          return;
        }
        if (msg.type === 'stage') {
          if (msg.stage === 'decompressing') btnEl.textContent = 'UNZIP…';
          return;
        }
        kPending.delete(id);
        btnEl.disabled = false;
        if (msg.type === 'done' && msg.report?.ok) {
          const ms = msg.timings?.verifyMs ?? 0;
          const decls = msg.report.decls_checked ?? msg.report.num_decls ?? 0;
          const ax = Array.isArray(msg.report.axioms) ? msg.report.axioms : [];
          kVerified.set(item.key, { ms, decls, axioms: ax });
          btnEl.className = 'btn btn-xs btn-verify is-done';
          btnEl.textContent = `✓ ${fmtMs(ms)}`;
          if (metaEl) {
            metaEl.textContent = `OK · ${decls} decls · axioms=[${ax.length ? ax.join(', ') : '∅'}]`;
            metaEl.className = 'ctrl-proof-meta c-pure';
          }
          resolve({ ok: true, ms, decls });
        } else {
          btnEl.className = 'btn btn-xs';
          btnEl.textContent = 'ERR · RETRY';
          if (metaEl) {
            metaEl.textContent = msg.error || msg.report?.error || 'Verification failed';
            metaEl.className = 'ctrl-proof-meta c-ax';
          }
          resolve({ ok: false, ms: 0, decls: 0 });
        }
      });
      ensureKernelWorker().postMessage({ id, url: item.url, targetDecl: item.decl });
    });
  }

  function buildProofCards() {
    if (!proofListEl) return;
    const frag = document.createDocumentFragment();
    const entries = [];
    for (const item of TRACK5A_PROOFS) {
      const card = document.createElement('div');
      card.className = 'ctrl-proof-card';

      const top = document.createElement('div');
      top.className = 'ctrl-proof-top';
      const badge = document.createElement('span');
      badge.className = item.kind === 'POSITIVE' ? 'pill c-pure' : 'pill c-ax';
      badge.textContent = `${item.tag} · ${item.kind}`;
      const title = document.createElement('span');
      title.className = 'ctrl-proof-title';
      title.textContent = item.title;
      top.append(badge, title);

      const note = document.createElement('div');
      note.className = 'ctrl-proof-note';
      note.textContent = item.note;

      const foot = document.createElement('div');
      foot.className = 'ctrl-proof-foot';
      const meta = document.createElement('span');
      meta.className = 'ctrl-proof-meta';
      meta.textContent = item.fullDecl.replace(/^PhysProof\./, '');
      const actions = document.createElement('span');
      actions.className = 'ctrl-proof-btns';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-xs btn-verify';
      btn.textContent = '⚡ VERIFY';
      btn.title = `Verify ${item.decl} in browser nanoda_lib kernel.wasm`;
      btn.addEventListener('click', () => runSingleProof(item, btn, meta));

      if (onVerifyProof) {
        const inspectBtn = document.createElement('button');
        inspectBtn.type = 'button';
        inspectBtn.className = 'btn btn-xs';
        inspectBtn.textContent = 'DRAWER';
        inspectBtn.title = 'Open full proof certificate in Kernel Verifier drawer';
        inspectBtn.addEventListener('click', () => onVerifyProof(item.key));
        actions.append(btn, inspectBtn);
      } else {
        actions.append(btn);
      }

      foot.append(meta, actions);
      card.append(top, note, foot);
      frag.appendChild(card);
      entries.push({ item, btn, meta });
    }
    proofListEl.replaceChildren(frag);

    if (verifyAllBtn) {
      verifyAllBtn.addEventListener('click', async () => {
        if (batchBusy) return;
        batchBusy = true;
        verifyAllBtn.disabled = true;
        let okN = 0;
        let sumMs = 0;
        let sumDecls = 0;
        for (let i = 0; i < entries.length; i++) {
          verifyAllBtn.textContent = `CHECKING ${i + 1}/${entries.length}…`;
          const r = await runSingleProof(entries[i].item, entries[i].btn, entries[i].meta);
          if (r.ok) {
            okN++;
            sumMs += r.ms;
            sumDecls += r.decls;
          }
        }
        batchBusy = false;
        verifyAllBtn.disabled = false;
        verifyAllBtn.textContent = '⚡ VERIFY ALL 8';
        if (verifyBannerEl) {
          verifyBannerEl.hidden = false;
          verifyBannerEl.className = okN === entries.length ? 'ctrl-verify-banner c-pure' : 'ctrl-verify-banner c-ax';
          verifyBannerEl.textContent =
            okN === entries.length
              ? `✓ ${okN}/${entries.length} TRACK 5A CLOSURES VERIFIED ON YOUR CPU (${sumDecls.toLocaleString()} decls · ${fmtMs(sumMs)} nanoda_lib)`
              : `VERIFIED ${okN}/${entries.length} CLOSURES (${fmtMs(sumMs)})`;
        }
      });
    }
  }

  function buildScopeLedger() {
    if (!ledgerBodyEl) return;
    const frag = document.createDocumentFragment();
    for (const row of SCOPE_LEDGER) {
      const tr = document.createElement('tr');
      const tdId = document.createElement('td');
      tdId.textContent = row.id;
      const tdG = document.createElement('td');
      tdG.className = row.grade === 'WHOLE' ? 'c-pure' : row.grade === 'NEG CTRL' ? 'c-ax' : 'c-sorry';
      tdG.textContent = row.grade;
      const tdC = document.createElement('td');
      tdC.textContent = row.claim;
      const tdS = document.createElement('td');
      tdS.textContent = row.scope;
      tr.append(tdId, tdG, tdC, tdS);
      frag.appendChild(tr);
    }
    ledgerBodyEl.replaceChildren(frag);
  }

  function buildTraceToggles() {
    if (!traceGroupEl) return;
    const frag = document.createDocumentFragment();
    for (const ig of INTEGRATORS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `fbtn ctrl-trace-btn${enabled.has(ig.id) ? ' active' : ''}`;
      b.dataset.igId = String(ig.id);
      b.setAttribute('aria-pressed', enabled.has(ig.id) ? 'true' : 'false');
      b.title = `${ig.label} (${ig.tag})`;
      const sw = document.createElement('i');
      sw.className = 'ctrl-swatch';
      sw.style.background = ig.color;
      const sp = document.createElement('span');
      sp.textContent = ig.short;
      b.append(sw, sp);
      b.addEventListener('click', () => {
        if (enabled.has(ig.id)) {
          if (enabled.size > 1) enabled.delete(ig.id);
        } else {
          enabled.add(ig.id);
        }
        const on = enabled.has(ig.id);
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        drawAll();
      });
      frag.appendChild(b);
    }
    traceGroupEl.replaceChildren(frag);
  }

  function buildPresets() {
    if (!presetGroupEl) return;
    const frag = document.createDocumentFragment();
    for (const pr of PRESETS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-xs';
      b.textContent = pr.label;
      b.addEventListener('click', () => {
        sysId = pr.sys;
        q0 = pr.q0;
        p0 = pr.p0;
        hStep = pr.h;
        omega = pr.omega;
        if (sysSelectEl) sysSelectEl.value = String(sysId);
        if (hSliderEl) hSliderEl.value = String(hStep);
        if (hValEl) hValEl.textContent = `h=${hStep.toFixed(2)}`;
        resetSim();
      });
      frag.appendChild(b);
    }
    presetGroupEl.replaceChildren(frag);
  }

  function resetSim() {
    contourCacheKey = '';
    wasm.reset(sysId, q0, p0, hStep, omega);
    // Warm up 12 steps immediately so phase-space & oscilloscope show rich non-empty traces on first paint
    wasm.step_n(12);
    ensureViews();
    drawAll();
  }

  function phaseBounds() {
    return sysId === 0
      ? { qMin: -2.2, qMax: 2.2, pMin: -1.7, pMax: 1.7 }
      : { qMin: -2.4, qMax: 2.4, pMin: -2.4, pMax: 2.4 };
  }

  function resizeCanvas(cv) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = cv.getBoundingClientRect();
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(140, Math.floor(rect.height));
    const pw = Math.floor(w * dpr);
    const ph = Math.floor(h * dpr);
    if (cv.width !== pw || cv.height !== ph) {
      cv.width = pw;
      cv.height = ph;
      return { w, h, dpr, resized: true };
    }
    return { w, h, dpr, resized: false };
  }

  function renderContoursOffscreen(w, h, dpr) {
    const key = `${sysId}:${omega}:${w}:${h}:${dpr}`;
    if (contourCacheKey === key && contourOffscreen) return contourOffscreen;
    contourCacheKey = key;

    const off = document.createElement('canvas');
    off.width = Math.floor(w * dpr);
    off.height = Math.floor(h * dpr);
    const ctx = off.getContext('2d', { alpha: false });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    const b = phaseBounds();
    const toX = (qv) => ((qv - b.qMin) / (b.qMax - b.qMin)) * w;
    const toY = (pv) => h - ((pv - b.pMin) / (b.pMax - b.pMin)) * h;

    // Subtle coordinate grid
    ctx.strokeStyle = '#11161f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let gx = Math.ceil(b.qMin * 2) / 2; gx <= b.qMax; gx += 0.5) {
      const x = Math.round(toX(gx)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let gy = Math.ceil(b.pMin * 2) / 2; gy <= b.pMax; gy += 0.5) {
      const y = Math.round(toY(gy)) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Principal axes
    ctx.strokeStyle = '#242c38';
    ctx.beginPath();
    ctx.moveTo(0, Math.round(toY(0)) + 0.5);
    ctx.lineTo(w, Math.round(toY(0)) + 0.5);
    ctx.moveTo(Math.round(toX(0)) + 0.5, 0);
    ctx.lineTo(Math.round(toX(0)) + 0.5, h);
    ctx.stroke();

    // Analytic iso-energy contours + Duffing homoclinic separatrix (H = 0)
    if (sysId === 0) {
      const levels = [-0.20, -0.10, 0.0, 0.25, 0.75, 1.5];
      for (const E of levels) {
        const isSep = E === 0.0;
        ctx.strokeStyle = isSep ? '#334155' : '#161c26';
        ctx.lineWidth = isSep ? 1.25 : 1;
        ctx.setLineDash(isSep ? [5, 4] : []);
        for (const sign of [1, -1]) {
          ctx.beginPath();
          let pen = false;
          for (let px = 0; px <= w; px += 2) {
            const qv = b.qMin + (px / w) * (b.qMax - b.qMin);
            const vq = -0.5 * qv * qv + 0.25 * qv * qv * qv * qv;
            const rad = 2 * (E - vq);
            if (rad >= 0) {
              const pv = sign * Math.sqrt(rad);
              const py = toY(pv);
              if (!pen) {
                ctx.moveTo(px, py);
                pen = true;
              } else {
                ctx.lineTo(px, py);
              }
            } else {
              pen = false;
            }
          }
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      // Mark equilibria: saddle (0,0) and two centers (±1, 0)
      for (const eq of [
        { q: -1, p: 0, lbl: '(-1,0)', col: '#34d399' },
        { q: 0, p: 0, lbl: 'saddle', col: '#f87171' },
        { q: 1, p: 0, lbl: '(+1,0)', col: '#34d399' },
      ]) {
        const ex = toX(eq.q);
        const ey = toY(eq.p);
        ctx.fillStyle = eq.col;
        ctx.beginPath();
        ctx.arc(ex, ey, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#576070';
        ctx.font = '10px ui-monospace, monospace';
        ctx.fillText(eq.lbl, ex + 5, ey - 5);
      }
    } else {
      ctx.strokeStyle = '#161c26';
      ctx.lineWidth = 1;
      for (const E of [0.25, 0.75, 1.5, 2.5]) {
        const rq = Math.sqrt((2 * E) / (omega * omega));
        const rp = Math.sqrt(2 * E);
        ctx.beginPath();
        ctx.ellipse(
          toX(0),
          toY(0),
          (rq / (b.qMax - b.qMin)) * w,
          (rp / (b.pMax - b.pMin)) * h,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
    }

    // Axis labels
    ctx.fillStyle = '#64748b';
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillText('q (position) →', w - 98, toY(0) - 6);
    ctx.fillText('↑ p (momentum)', toX(0) + 6, 14);
    ctx.fillText('CLICK PHASE PLANE TO RE-SEED (q₀, p₀)', 10, h - 10);

    contourOffscreen = off;
    return off;
  }

  function drawPhaseSpace() {
    ensureViews();
    const { w, h, dpr } = resizeCanvas(phaseCanvas);
    const bg = renderContoursOffscreen(w, h, dpr);
    phaseCtx.setTransform(1, 0, 0, 1, 0, 0);
    phaseCtx.drawImage(bg, 0, 0);
    phaseCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const b = phaseBounds();
    const toX = (qv) => ((qv - b.qMin) / (b.qMax - b.qMin)) * w;
    const toY = (pv) => h - ((pv - b.pMin) / (b.pMax - b.pMin)) * h;

    const head = Math.floor(statsView[2]);
    const len = Math.floor(statsView[3]);
    const trailLen = Math.min(len, 720);
    const startIdx = (head - trailLen + ringCap) % ringCap;

    // Initial seed crosshair
    const sx0 = toX(statsView[10]);
    const sy0 = toY(statsView[11]);
    phaseCtx.strokeStyle = '#e4e7ec';
    phaseCtx.lineWidth = 1;
    phaseCtx.beginPath();
    phaseCtx.moveTo(sx0 - 5, sy0);
    phaseCtx.lineTo(sx0 + 5, sy0);
    phaseCtx.moveTo(sx0, sy0 - 5);
    phaseCtx.lineTo(sx0, sy0 + 5);
    phaseCtx.stroke();

    // Draw integrators (negative controls first so symplectic Verlet stays crisp on top)
    const drawOrder = [2, 1, 4, 3, 0];
    for (const id of drawOrder) {
      if (!enabled.has(id)) continue;
      const ig = INTEGRATORS[id];
      const baseOff = id * ringCap * 4;
      phaseCtx.strokeStyle = ig.color;
      phaseCtx.lineWidth = ig.width;
      phaseCtx.globalAlpha = id === 0 ? 0.95 : 0.78;
      phaseCtx.beginPath();
      let started = false;
      let lastX = 0;
      let lastY = 0;
      for (let k = 0; k < trailLen; k++) {
        const slot = (startIdx + k) % ringCap;
        const idx = baseOff + slot * 4;
        const qv = ringView[idx];
        const pv = ringView[idx + 1];
        if (!Number.isFinite(qv) || !Number.isFinite(pv) || Math.abs(qv) > 20 || Math.abs(pv) > 20) {
          started = false;
          continue;
        }
        const x = toX(qv);
        const y = toY(pv);
        if (!started) {
          phaseCtx.moveTo(x, y);
          started = true;
        } else {
          phaseCtx.lineTo(x, y);
        }
        lastX = x;
        lastY = y;
      }
      phaseCtx.stroke();
      phaseCtx.globalAlpha = 1;

      // Glowing current particle head
      const sb = 12 + id * 7;
      const cq = statsView[sb];
      const cp = statsView[sb + 1];
      const overflow = statsView[sb + 6] > 0.5;
      if (!overflow && Math.abs(cq) <= 10 && Math.abs(cp) <= 10) {
        const hx = toX(cq);
        const hy = toY(cp);
        phaseCtx.fillStyle = ig.color;
        phaseCtx.beginPath();
        phaseCtx.arc(hx, hy, id === 0 ? 4.2 : 3.4, 0, Math.PI * 2);
        phaseCtx.fill();
      } else if (started) {
        phaseCtx.fillStyle = ig.color;
        phaseCtx.fillRect(lastX - 3, lastY - 3, 6, 6);
      }
    }

    // Legend overlay (top-left)
    phaseCtx.font = '11px ui-monospace, monospace';
    let ly = 16;
    for (const ig of INTEGRATORS) {
      if (!enabled.has(ig.id)) continue;
      const sb = 12 + ig.id * 7;
      const ov = statsView[sb + 6] > 0.5;
      phaseCtx.fillStyle = ig.color;
      phaseCtx.fillRect(10, ly - 8, 8, 8);
      phaseCtx.fillStyle = '#e4e7ec';
      phaseCtx.fillText(
        `${ig.short}${ov ? ' [BLOWUP]' : ''}`,
        23,
        ly
      );
      ly += 15;
    }
  }

  function drawOscilloscope() {
    ensureViews();
    const { w, h, dpr } = resizeCanvas(oscCanvas);
    oscCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    oscCtx.fillStyle = '#000000';
    oscCtx.fillRect(0, 0, w, h);

    const padL = 56;
    const padR = 12;
    const padT = 18;
    const padB = 20;
    const pw = Math.max(40, w - padL - padR);
    const ph = Math.max(40, h - padT - padB);

    const head = Math.floor(statsView[2]);
    const len = Math.floor(statsView[3]);
    const win = Math.min(len, 512);
    const startIdx = (head - win + ringCap) % ringCap;
    const h0 = statsView[8];
    const hs0 = statsView[9];

    // Compute symmetric y-scale from bounded integrators (Verlet, Yoshida, RK4, Adaptive) so Verlet & H̃₂ are crystal clear
    let yMax = 1e-4;
    for (const id of [0, 1, 3, 4]) {
      if (!enabled.has(id)) continue;
      const baseOff = id * ringCap * 4;
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dh = Math.abs(ringView[baseOff + slot * 4 + 2] - h0);
        if (Number.isFinite(dh) && dh < 25 && dh > yMax) yMax = dh;
      }
    }
    // Include Euler when still small
    if (enabled.has(2)) {
      const baseOff = 2 * ringCap * 4;
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dh = Math.abs(ringView[baseOff + slot * 4 + 2] - h0);
        if (Number.isFinite(dh) && dh < 4 * yMax && dh > yMax) yMax = dh;
      }
    }
    yMax *= 1.18;

    const toX = (k) => padL + (win > 1 ? (k / (win - 1)) * pw : 0);
    const toY = (d) => {
      const clamped = Math.max(-yMax, Math.min(yMax, d));
      return padT + ph * 0.5 - (clamped / yMax) * (ph * 0.48);
    };

    // Grid & zero line
    oscCtx.strokeStyle = '#141a24';
    oscCtx.lineWidth = 1;
    oscCtx.beginPath();
    for (const frac of [0.02, 0.26, 0.5, 0.74, 0.98]) {
      const gy = Math.round(padT + ph * frac) + 0.5;
      oscCtx.moveTo(padL, gy);
      oscCtx.lineTo(w - padR, gy);
    }
    oscCtx.stroke();

    const y0 = Math.round(toY(0)) + 0.5;
    oscCtx.strokeStyle = '#2d3748';
    oscCtx.beginPath();
    oscCtx.moveTo(padL, y0);
    oscCtx.lineTo(w - padR, y0);
    oscCtx.stroke();

    // Y-axis tick labels
    oscCtx.fillStyle = '#64748b';
    oscCtx.font = '10px ui-monospace, monospace';
    oscCtx.fillText(`+${fmtSci(yMax)}`, 4, padT + 8);
    oscCtx.fillText('0.0', 24, y0 + 3);
    oscCtx.fillText(`-${fmtSci(yMax)}`, 4, padT + ph - 2);

    // Draw ΔH(t) for each enabled integrator
    for (const id of [2, 1, 4, 3, 0]) {
      if (!enabled.has(id)) continue;
      const ig = INTEGRATORS[id];
      const baseOff = id * ringCap * 4;
      oscCtx.strokeStyle = ig.color;
      oscCtx.lineWidth = id === 0 ? 2.0 : 1.4;
      oscCtx.globalAlpha = id === 0 ? 0.95 : 0.78;
      oscCtx.beginPath();
      let pen = false;
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dh = ringView[baseOff + slot * 4 + 2] - h0;
        if (!Number.isFinite(dh)) {
          pen = false;
          continue;
        }
        const x = toX(k);
        const y = toY(dh);
        if (!pen) {
          oscCtx.moveTo(x, y);
          pen = true;
        } else {
          oscCtx.lineTo(x, y);
        }
      }
      oscCtx.stroke();
      oscCtx.globalAlpha = 1;
    }

    // Dual trace: Verlet Shadow Hamiltonian drift ΔH̃₂(t) = H̃₂(q_k,p_k;h) - H̃₂(0) in bright white-cyan dashed
    if (enabled.has(0)) {
      const baseOff = 0;
      oscCtx.strokeStyle = '#e0f2fe';
      oscCtx.lineWidth = 1.6;
      oscCtx.setLineDash([4, 3]);
      oscCtx.beginPath();
      for (let k = 0; k < win; k++) {
        const slot = (startIdx + k) % ringCap;
        const dhs = ringView[baseOff + slot * 4 + 3] - hs0;
        const x = toX(k);
        const y = toY(dhs);
        if (k === 0) oscCtx.moveTo(x, y);
        else oscCtx.lineTo(x, y);
      }
      oscCtx.stroke();
      oscCtx.setLineDash([]);
    }

    // Header strip inside oscilloscope
    oscCtx.fillStyle = '#94a3b8';
    oscCtx.font = '10px ui-monospace, monospace';
    const shadowLbl = sysId === 1 ? 'ΔH̃_HO(t) [EXACT INVARIANT]' : 'ΔH̃₂(t) [2ND-ORDER BCH SHADOW]';
    oscCtx.fillText(`SOLID: ΔH(t) = H(t) − H₀   |   DASHED WHITE: ${shadowLbl}`, padL + 4, 12);
    oscCtx.fillText(`window: last ${win} steps (dt = ${hStep.toFixed(2)})`, w - 196, h - 5);
  }

  function syncHudAndTable() {
    ensureViews();
    const steps = Math.floor(statsView[1]);
    const simT = statsView[7];
    const verletMaxDh = statsView[12 + 4];
    const verletMaxDhs = statsView[12 + 5];

    if (hudStepEl) hudStepEl.textContent = steps.toLocaleString();
    if (hudTimeEl) hudTimeEl.textContent = `t=${simT.toFixed(1)}`;
    if (hudVerletDhEl) hudVerletDhEl.textContent = fmtSci(verletMaxDh);
    if (hudShadowDhEl) hudShadowDhEl.textContent = fmtSci(verletMaxDhs);
    if (hudFpsEl && currentFps > 0) hudFpsEl.textContent = `${currentFps} FPS`;

    if (metricsBodyEl) {
      const frag = document.createDocumentFragment();
      for (const ig of INTEGRATORS) {
        const sb = 12 + ig.id * 7;
        const qv = statsView[sb];
        const pv = statsView[sb + 1];
        const dh = statsView[sb + 2] - statsView[8];
        const maxDh = statsView[sb + 4];
        const maxDhs = statsView[sb + 5];
        const ov = statsView[sb + 6] > 0.5;

        const tr = document.createElement('tr');
        if (!enabled.has(ig.id)) tr.className = 'ctrl-row-dim';

        const tdName = document.createElement('td');
        const dot = document.createElement('i');
        dot.className = 'ctrl-swatch';
        dot.style.background = ig.color;
        tdName.append(dot, document.createTextNode(` ${ig.label}`));

        const tdKind = document.createElement('td');
        tdKind.className = ig.kind === 'symplectic' ? 'c-pure' : 'c-ax';
        tdKind.textContent = ig.kind === 'symplectic' ? 'SYMPLECTIC' : 'NON-SYMP';

        const tdQp = document.createElement('td');
        tdQp.className = 'num';
        tdQp.textContent = ov ? 'OVERFLOW' : `${qv.toFixed(2)}, ${pv.toFixed(2)}`;

        const tdDh = document.createElement('td');
        tdDh.className = 'num';
        tdDh.textContent = ov ? 'BLOWUP' : fmtSci(dh);

        const tdMax = document.createElement('td');
        tdMax.className = `num ${ig.kind === 'symplectic' ? 'c-pure' : 'c-ax'}`;
        tdMax.textContent = ov ? '>1e5' : fmtSci(maxDh);

        const tdSh = document.createElement('td');
        tdSh.className = 'num';
        tdSh.textContent = ig.id === 0 ? fmtSci(maxDhs) : '—';

        tr.append(tdName, tdKind, tdQp, tdDh, tdMax, tdSh);
        frag.appendChild(tr);
      }
      metricsBodyEl.replaceChildren(frag);
    }
  }

  function drawAll() {
    drawPhaseSpace();
    drawOscilloscope();
    syncHudAndTable();
  }

  function frame(now) {
    rafId = 0;
    if (paused) return;
    if (!lastFrameMs) lastFrameMs = now;
    const dtMs = Math.min(50, Math.max(0, now - lastFrameMs));
    lastFrameMs = now;

    fpsCount++;
    fpsTimer += dtMs;
    if (fpsTimer >= 500) {
      currentFps = Math.round((fpsCount * 1000) / fpsTimer);
      fpsCount = 0;
      fpsTimer = 0;
    }

    if (running) {
      // 240Hz deterministic fixed-rate Wasm stepping decoupled from display refresh
      stepAccum += (dtMs / 1000) * 240;
      const nSteps = Math.min(12, Math.floor(stepAccum));
      if (nSteps > 0) {
        stepAccum -= nSteps;
        wasm.step_n(nSteps);
      }
    }
    drawAll();
    rafId = requestAnimationFrame(frame);
  }

  function startLoop() {
    if (paused || rafId) return;
    lastFrameMs = 0;
    rafId = requestAnimationFrame(frame);
  }

  // Interactive phase-plane click-to-seed
  phaseCanvas.addEventListener('pointerdown', (e) => {
    const rect = phaseCanvas.getBoundingClientRect();
    const rx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ry = (e.clientY - rect.top) / Math.max(1, rect.height);
    const b = phaseBounds();
    q0 = b.qMin + rx * (b.qMax - b.qMin);
    p0 = b.pMax - ry * (b.pMax - b.pMin);
    resetSim();
  });

  if (sysSelectEl) {
    sysSelectEl.addEventListener('change', () => {
      sysId = Number(sysSelectEl.value) === 1 ? 1 : 0;
      if (sysId === 1) {
        q0 = 1.25;
        p0 = 0.0;
        hStep = 0.35;
      } else {
        q0 = 1.35;
        p0 = 0.25;
        hStep = 0.14;
      }
      if (hSliderEl) hSliderEl.value = String(hStep);
      if (hValEl) hValEl.textContent = `h=${hStep.toFixed(2)}`;
      resetSim();
    });
  }

  if (hSliderEl) {
    hSliderEl.addEventListener('input', () => {
      hStep = Number(hSliderEl.value) || 0.12;
      if (hValEl) hValEl.textContent = `h=${hStep.toFixed(2)}`;
      resetSim();
    });
  }

  if (playBtn) {
    playBtn.addEventListener('click', () => {
      running = !running;
      playBtn.textContent = running ? 'PAUSE' : 'PLAY';
      playBtn.setAttribute('aria-pressed', running ? 'true' : 'false');
    });
  }

  if (stepBtn) {
    stepBtn.addEventListener('click', () => {
      running = false;
      if (playBtn) {
        playBtn.textContent = 'PLAY';
        playBtn.setAttribute('aria-pressed', 'false');
      }
      wasm.step_n(1);
      drawAll();
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', () => resetSim());
  }

  const indexJumpBtn = q('ctrl-open-index');
  if (indexJumpBtn && onOpenInIndex) {
    indexJumpBtn.addEventListener('click', () => onOpenInIndex('PhysProof/Physics/Classical/Symplectic'));
  }

  buildPresets();
  buildTraceToggles();
  buildProofCards();
  buildScopeLedger();
  resetSim();

  if (statusEl) {
    statusEl.textContent = 'OFFLINE WASM · 0 DO WRITES · 240Hz CANVAS2D';
    statusEl.className = 'pill c-pure';
  }

  startLoop();

  return {
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused) {
        startLoop();
      }
    },
    reset: resetSim,
  };
}
