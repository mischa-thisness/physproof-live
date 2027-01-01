// Lazy-loaded Interactive Exhibits Workbench (#lab/exhibits, #lab/exhibits/<slug>, #exhibits, #exhibits/<slug>).
// Zero cold-boot bytes; strict CSP (zero inline styles, zero HTML injection); 0 Hz idle RAF settling;
// every numeric figure and status verdict comes strictly from /exhibits.json or landauer_calc.js.

const [{ computeLandauerHeat }, { MISSING, add, fig, fixed, has, loadProofs, plain, verdict }, { paperAt }] = await Promise.all([
  import(`./landauer_calc.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
  import(`./papers.js${new URL(import.meta.url).search}`),
]);

const SVG_NS = 'http://www.w3.org/2000/svg';

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function mkButton(cls, label, onClick) {
  const b = el('button', cls, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}

/** A toggle: its state is aria-pressed, which the shared button style shows. */
function mkToggle(on, label, onClick) {
  const b = mkButton('btn', label, onClick);
  b.setAttribute('aria-pressed', String(Boolean(on)));
  return b;
}
const press = (b, on) => b.setAttribute('aria-pressed', String(Boolean(on)));

function mkSlider(min, max, step, value, ariaLabel) {
  const s = el('input', 'exh-slider');
  s.type = 'range';
  s.min = String(min);
  s.max = String(max);
  s.step = String(step);
  if (has(value)) s.value = String(value);
  s.setAttribute('aria-label', ariaLabel);
  return s;
}

const tip = (node, key) => {
  if (key) node.dataset.tipKey = key;
  return node;
};

/** Rows of name, value and basis. */
function fillKv(box, rows) {
  box.replaceChildren(...rows.flatMap(([k, v, cls, sub, tipKey]) => [
    tip(el('span', 'exh-kv-k', k), tipKey),
    el('span', `exh-kv-v ${cls}${sub ? '' : ' is-wide'}`.trim(), v),
    ...(sub ? [el('span', 'exh-kv-sub', sub)] : []),
  ]));
}

function row(...kids) {
  const r = el('div', 'exh-row');
  r.append(...kids);
  return r;
}

/** A section: rule, label, state on the right, content. */
function panel(title, tipKey, state, ...kids) {
  const sec = el('section', 'pn');
  const hdr = el('div', 'exh-h');
  hdr.append(tip(el('h3', 'lab-t', title), tipKey));
  if (state) hdr.append(state);
  sec.append(hdr, ...kids);
  return sec;
}

function table(heads, rows) {
  const t = el('table', 't-t');
  const thead = el('thead');
  const hr = el('tr');
  for (const [h, tipKey, cls] of heads) hr.append(tip(el('th', cls || '', h), tipKey));
  thead.append(hr);
  const tbody = el('tbody');
  for (const cells of rows) {
    const tr = el('tr');
    cells.forEach(([text, cls], i) => {
      const td = el('td', `${heads[i][2] || ''} ${cls || ''}`.trim(), text);
      td.dataset.h = heads[i][0];
      tr.append(td);
    });
    tbody.append(tr);
  }
  t.append(thead, tbody);
  return t;
}

function svgEl(tag, attrs = {}, text) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) n.setAttribute(k, String(v));
  }
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

const line = (x1, y1, x2, y2, cls) => svgEl('line', { x1, y1, x2, y2, class: cls });
const rect = (x, y, width, height, cls) => svgEl('rect', { x, y, width: Math.max(0, width), height: Math.max(0, height), class: cls });
const path = (pts, cls) => svgEl('path', { d: pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''), class: cls });
const label = (x, y, text, cls = 'exh-t', anchor = 'start') => svgEl('text', { x, y, class: cls, 'text-anchor': anchor }, text);
function dot(cx, cy, r, cls, title) {
  const c = svgEl('circle', { cx, cy, r, class: cls });
  if (title) c.append(svgEl('title', {}, title));
  return c;
}

function ticks(lo, hi, n) {
  const raw = (hi - lo) / Math.max(1, n);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) * mag;
  const out = [];
  for (let i = Math.ceil(lo / step - 1e-9); i * step <= hi + step * 1e-6; i++) out.push(Number((i * step).toPrecision(10)));
  return out;
}

/** Axes with ticks and named units. Returns the two scales and the plot area. */
function axes(svg, W, H, { x: [x0, x1, xName], y: [y0, y1, yName], right = 14 }) {
  const L = 52, R = W - right, T = 26, B = H - 40;
  const sx = (v) => L + ((Math.max(x0, Math.min(x1, v)) - x0) / (x1 - x0)) * (R - L);
  const sy = (v) => B - ((Math.max(y0, Math.min(y1, v)) - y0) / (y1 - y0)) * (B - T);
  for (const v of ticks(x0, x1, Math.max(3, Math.min(10, Math.floor((R - L) / 72))))) {
    svg.append(line(sx(v), T, sx(v), B, 'exh-g'), label(sx(v), B + 15, String(v), 'exh-tick', 'middle'));
  }
  for (const v of ticks(y0, y1, Math.max(2, Math.min(6, Math.floor((B - T) / 34))))) {
    svg.append(line(L, sy(v), R, sy(v), 'exh-g'), label(L - 7, sy(v) + 4, String(v), 'exh-tick', 'end'));
  }
  svg.append(line(L, T, L, B, 'exh-a'), line(L, sy(0), R, sy(0), 'exh-a'));
  svg.append(label(0, 13, yName, 'exh-t-hi'), label(R, H - 6, xName, 'exh-t-hi', 'end'));
  return { sx, sy, L, R, T, B };
}

/** SKY130 input bands on a voltage axis, with one marked input. */
function drawBands(svg, W, H, corner, mv, mark) {
  const { vdd, vIL, vIH } = corner;
  if (!has(vdd, vIL, vIH)) return;
  const L = 14, R = W - 14, T = 30, B = H - 40;
  const sx = (v) => L + (Math.max(0, Math.min(vdd, v)) / vdd) * (R - L);
  for (const [lo, hi, name, cls] of [[0, vIL, 'low0', 'exh-f-ok'], [vIL, vIH, 'metaX', 'exh-f-bad'], [vIH, vdd, 'high1', 'exh-f-live']]) {
    svg.append(rect(sx(lo), T, sx(hi) - sx(lo), B - T, cls), label(sx(lo) + 8, T + 18, name, 'exh-t-hi'));
  }
  for (const [v, name] of [[0, '0'], [vIL, `vIL ${vIL}`], [vIH, `vIH ${vIH}`], [vdd, `vdd ${vdd}`]]) {
    svg.append(line(sx(v), T, sx(v), B + 4, 'exh-a'), label(sx(v), B + 16, name, 'exh-t', v === 0 ? 'start' : v === vdd ? 'end' : 'middle'));
  }
  svg.append(label(R, H - 6, 'V_in / mV', 'exh-t-hi', 'end'));
  if (has(mv)) {
    const x = sx(mv);
    svg.append(line(x, T - 6, x, B, 'exh-l-warn'), label(x, T - 12, mark, 'exh-t-hi', x < W * 0.25 ? 'start' : x > W * 0.75 ? 'end' : 'middle'));
  }
}

function ensureExhibitsCss(assetUrl) {
  if (typeof document === 'undefined' || document.getElementById('exhibits-css-link')) return;
  const link = document.createElement('link');
  link.id = 'exhibits-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/exhibits.css');
  document.head.appendChild(link);
}

function toneClass(tone) {
  if (tone === 'ok') return 'c-pure';
  if (tone === 'warn') return 'c-sorry';
  if (tone === 'info' || tone === 'live') return 'c-live';
  return '';
}

const fmtSigned = (v, digits = 4) => fig(v, (n) => `${n >= 0 ? '+' : ''}${n.toFixed(digits)}`);
const prefersReducedMotion = () => Boolean(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
const isMobileGuard = () => Boolean(typeof window !== 'undefined' && window.matchMedia?.('(max-width: 767px)')?.matches);

/** The statement each exhibit is about. Numbers in it come from its record. */
const STATEMENT = {
  'almost-discovery': () => 'ln B₁₀ − ln N ≥ ln B*',
  'dark-energy': () => 'D²(ΔM) = δᵀ C⁻¹ δ ≤ χ²(2σ)',
  'broken-chips': () => '∀ i: kernel ⊬ Spec(mutant i)',
  'signed-byte-fix': () => 'Lb: x_rd := sext₆₄(mem₈[a]) ⇒ bounds(x_rd) = ⊤',
  'price-of-forgetting': () => 'E_min = N · k_B T ln 2',
  'three-ym-traps': () => '|W(R,T)| ≤ e^(−σRT), N ≥ 2 · ⟨Φ⟩ = 0 · π₃(SU(2)) ≅ ℤ',
  'folklore-shattered': () => '∃ h ∈ (0, 2]: |Tr M₄(h)| > 2',
  'magic-and-contextuality': (d) => `⟨PM⟩: NCHV ≤ ${plain(d.nchv_bound)} < QM = ${plain(d.quantum_score)}`,
  'memory-heat-wall': (d) => d.lower_bound_formula || MISSING,
  'holographic-qutrit-wedge': (d) => d.encoding_rule || MISSING,
  'kerr-spin-paradox': () => 'A(M, χ) = 8π (GM/c²)² (1 + √(1 − χ²))',
  'neural-to-cmos-envelope': (d) => `V(x′) ≤ ${d.rho_label ?? MISSING} · V(x)`,
  'cheat-the-kernel': () => 'x > 1: regimeValue(x) = 2 − x < countProxy(x) = x',
  'gravity-halting': () => 'N ≥ 6 (r_min = 0): μ(survives) = Ω_U uncomputable · r_min > 0 ⇒ 1 · (10, 5) ⇒ χ ≥ 1',
};
const statementOf = (ex) => STATEMENT[ex.slug]?.(ex.data || {}) || ex.metric || MISSING;

// The pipeline stage that each RTL mutant breaks, by its number in /exhibits.json: 1 fetch and decode,
// 2 ALU and MAC, 3 vault and PMP. Read off the flaw that each mutant file describes.
const RTL_FAULT_STAGE = Object.freeze({
  '01': 3, '02': 3, '03': 3, '04': 3, '05': 2, '06': 1, '07': 3, '08': 3,
  '09': 1, 10: 2, 11: 2, 12: 2, 13: 2, 14: 2, 15: 2,
});

/** Returns the faulty stage of an RTL mutant (1 to 3), or null if it isn't known. */
export const rtlFaultStage = (mutant) => RTL_FAULT_STAGE[mutant?.num] ?? null;

/** Shows one exhibit. The list of them is the card list of #lab (lab_cards.js), and `onShow` gets the record for the toolbar above. */
export function mountExhibitsPanel(host, { assetUrl, openLeanViewer, ensureKernelDrawer, switchView, onShow } = {}) {
  const pop = host;
  let payload = null;
  let proofs = new Map();
  let loadP = null;
  let activeSlug = '';
  let isPaused = false;
  const teardowns = new Set();

  const isOpen = () => Boolean(pop && !pop.hidden);

  function runTeardowns() {
    for (const fn of teardowns) {
      try { fn(); } catch { /* ignore */ }
    }
    teardowns.clear();
  }

  function resolveSlug(raw) {
    return String(raw || '').trim().toLowerCase();
  }

  function openSource(src) {
    if (openLeanViewer && src?.path) {
      openLeanViewer(src.path, {
        repo: src.repo,
        relPath: src.path,
        sha: 'main',
        line: src.line || 0,
        kind: src.kind || undefined,
      });
    }
  }

  function makeSourceChip(src, labelOverride) {
    const a = el('a', 'exh-src-link', labelOverride || src.label);
    a.href = src.url || `/?src=${encodeURIComponent(src.path)}&repo=${encodeURIComponent(src.repo)}`;
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      openSource(src);
    });
    return a;
  }

  function makeVerifyBtn(proofKey, heavyMobile = false) {
    const guarded = heavyMobile && isMobileGuard();
    const b = el('button', 'btn btn-verify', guarded ? 'VERIFY (DESKTOP)' : 'VERIFY');
    b.type = 'button';
    b.setAttribute('aria-label', `Verify ${proofKey} in kernel.wasm`);
    if (guarded) {
      b.disabled = true;
      b.title = 'Heavy Mathlib closure guarded on narrow viewports; open on desktop to replay in kernel.wasm';
    } else {
      b.addEventListener('click', () => { ensureKernelDrawer?.(true, proofKey); });
    }
    return b;
  }

  /** The kernel closures behind an exhibit: declaration, axioms, size, replay. */
  function renderClosures(ex) {
    const keys = ex.verify_keys || [];
    const list = el('div', 'exh-list');
    for (const key of keys) {
      const p = proofs.get(key);
      const item = el('div', 'exh-closure');
      const body = el('div', 'exh-closure-b');
      body.append(el('code', 'exh-decl', p?.decl || key));
      body.append(el('span', 'lab-t', `${p?.zero_axioms === true ? '0 axioms · ' : ''}${fig(p?.gz_bytes)} B gz · ${fig(p?.raw_bytes)} B ndjson`));
      item.append(body, makeVerifyBtn(key, key === ex.data?.verify_elitzur_key));
      list.append(item);
    }
    if (!keys.length) list.append(el('span', 'lab-t', '0 closures'));
    return panel(`KERNEL CLOSURES · ${keys.length}`, 'exh.closures', null, list);
  }

  function renderRecord(ex) {
    const kv = el('div', 'exh-kv');
    fillKv(kv, [
      ['SCOPE', ex.scope_badge || MISSING, '', ex.pillar_label || '', 'exh.col.scope'],
      ['SPDX CONE', ex.spdx_cone || MISSING, '', '', 'exh.spdx'],
    ]);
    const src = el('div', 'exh-list');
    for (const s of ex.sources || []) {
      const a = makeSourceChip(s, `${s.path}${s.line ? `:${s.line}` : ''}`);
      a.prepend(el('span', 'lab-t', `${s.repo} `));
      src.append(a);
    }
    return panel(`SOURCES · ${(ex.sources || []).length}`, 'exh.sources', null, kv, src);
  }

  const linkBtn = (text, ...view) => mkButton('btn', text, () => { runTeardowns(); switchView?.(...view); });

  /** The page of one exhibit: statement and state, work area, then record and proof. */
  function detail(ex, { state, tone, main, notes = [], links = [] }) {
    const wrap = el('div', 'exh-detail');
    const head = el('div', 'exh-fx');
    head.append(tip(el('p', 'fx-t', statementOf(ex)), `exh.${ex.slug}`), el('span', `pill ${tone || ''}`.trim(), state));
    const cols = el('div', 'exh-cols');
    const left = el('div', 'exh-col');
    left.append(...main);
    const right = el('div', 'exh-col');
    right.append(renderClosures(ex), renderRecord(ex));
    const texts = notes.filter(Boolean);
    if (texts.length) right.append(panel('BOUNDARY', 'exh.boundary', null, ...texts.map((t) => el('p', 'exh-note', t))));
    const paper = paperAt(`lab/exhibits/${ex.slug}`);
    if (paper) {
      const file = (text, href) => {
        const a = el('a', 'exh-src-link', `${text} ↗`);
        a.href = href;
        a.target = '_blank';
        a.rel = 'noopener';
        return a;
      };
      const files = el('div', 'exh-list');
      files.append(file(`${paper.title} (PDF)`, paper.pdf), file('Data and code (ZIP)', paper.zip));
      if (paper.doiUrl) files.append(file('Zenodo DOI', paper.doiUrl));
      right.append(panel(paper.doiUrl ? 'RELATED PREPRINT' : 'RELATED DRAFT PAPER', '', null, files, el('p', 'exh-note', `${paper.why} ${paper.state}`)));
    }
    if (links.length) right.append(row(...links));
    cols.append(left, right);
    wrap.append(head, cols);
    return wrap;
  }

  /** An SVG drawn at its real width, so that its text keeps the size of the page text. */
  function stage(height, ariaLabel, draw) {
    const box = el('div', 'exh-stage');
    let width = 0;
    box.paint = () => {
      width = box.clientWidth || width || 640;
      const svg = svgEl('svg', { class: 'exh-svg', viewBox: `0 0 ${width} ${height}`, height, role: 'img', 'aria-label': ariaLabel });
      draw(svg, width, height);
      box.replaceChildren(svg);
    };
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => { if (box.clientWidth && box.clientWidth !== width) box.paint(); });
      ro.observe(box);
      teardowns.add(() => ro.disconnect());
    }
    return box;
  }

  // Helper for 0 Hz idle bounded animation loops with automatic visibilitychange + teardown pause.
  function startBoundedAnim(stepFn) {
    if (prefersReducedMotion() || typeof requestAnimationFrame !== 'function') {
      stepFn(1, true);
      return () => {};
    }
    let rafId = 0;
    let dead = false;
    const onVis = () => {
      if (document.visibilityState === 'hidden' && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (document.visibilityState === 'visible' && !dead && !rafId) {
        rafId = requestAnimationFrame(tick);
      }
    };
    let frame = 0;
    function tick() {
      rafId = 0;
      if (dead || document.visibilityState === 'hidden') return;
      frame += 1;
      const keepGoing = stepFn(frame, false);
      if (keepGoing && !dead) rafId = requestAnimationFrame(tick);
    }
    document.addEventListener('visibilitychange', onVis);
    rafId = requestAnimationFrame(tick);
    const stop = () => {
      dead = true;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      document.removeEventListener('visibilitychange', onVis);
    };
    teardowns.add(stop);
    return stop;
  }

  // 01: the Bayes factor of each model against the number of models tried
  function renderAlmostDiscovery(ex) {
    const d = ex.data || {};
    const held = d.promotion_allowed === false;
    const maxN = d.max_slider_trials || 50;
    let tried = d.trials;
    const nTag = el('span', 'exh-now', '');
    const slider = mkSlider(1, maxN, 1, tried, 'Number of models tried');
    const presets = [1, d.trials, 10, 25].filter((n) => has(n)).map((n) =>
      [n, mkToggle(false, n === d.trials ? `N = ${n} (run)` : `N = ${n}`, () => { tried = n; slider.value = String(n); update(); })]);
    const kv = el('div', 'exh-kv');
    const models = (d.models || []).filter((m) => has(m.raw_log_b10));
    const chart = stage(290, 'Trial-adjusted ln Bayes factor of each model against the number of models tried', (svg, W, H) => {
      const { sx, sy, L, R } = axes(svg, W, H, { x: [1, maxN, 'N models tried'], y: [-4.5, 3.5, 'ln B₁₀ − ln N / nats'] });
      if (has(d.bayes_threshold)) {
        svg.append(line(L, sy(d.bayes_threshold), R, sy(d.bayes_threshold), 'exh-l-warn'), label(R, sy(d.bayes_threshold) - 5, `ln B* = ${fmtSigned(d.bayes_threshold, 2)}`, 'exh-t-hi', 'end'));
      }
      for (const m of models) {
        const pts = [];
        for (let n = 1; n <= maxN; n++) pts.push([sx(n), sy(m.raw_log_b10 - Math.log(n))]);
        const top = m.id === d.top_model;
        svg.append(path(pts, top ? 'exh-l-live' : 'exh-l-dim'));
        if (has(tried)) svg.append(dot(sx(tried), sy(m.raw_log_b10 - Math.log(tried)), top ? 5 : 3, top ? 'exh-d-live' : 'exh-d-dim', `${m.id}: ${fmtSigned(m.raw_log_b10 - Math.log(tried), 4)}`));
      }
      const lead = models.find((m) => m.id === d.top_model);
      if (lead) svg.append(label(R, sy(lead.raw_log_b10 - Math.log(maxN)) - 8, d.top_model, 'exh-t-live', 'end'));
      if (has(tried)) svg.append(line(sx(tried), 26, sx(tried), H - 40, 'exh-l-now'));
    });
    const update = () => {
      const pen = has(tried) ? -Math.log(tried) : undefined;
      const adj = add(d.raw_log_b10, pen);
      const passes = has(adj, d.bayes_threshold) ? adj >= d.bayes_threshold : undefined;
      nTag.textContent = `N = ${plain(tried)}`;
      for (const [n, b] of presets) press(b, n === tried);
      fillKv(kv, [
        ['ln B₁₀', fmtSigned(d.raw_log_b10, 4), '', `${d.top_model ?? MISSING} · dynesty ${fmtSigned(d.dynesty_log_b10, 4)}`, 'exh.bayes'],
        ['− ln N', fmtSigned(pen, 4), '', 'nats', 'exh.trials'],
        ['ln B₁₀ − ln N', fmtSigned(adj, 4), passes ? 'c-pure' : 'c-sorry', passes === undefined ? 'NO VERDICT' : `${passes ? '≥' : '<'} ${fmtSigned(d.bayes_threshold, 2)}${passes ? '' : ' → HOLD'}`, 'exh.trials'],
        ['SM-NULL CONTROL', fmtSigned(d.sm_null_control_log_b10, 4), '', `dynesty ${fmtSigned(d.sm_null_control_dynesty, 4)}`, 'exh.null'],
      ]);
      chart.paint();
    };
    slider.addEventListener('input', () => { tried = Number(slider.value); update(); });
    update();
    const f = (v, n) => fig(v, fixed(n));
    const tbl = table(
      [['MODEL'], ['ln B₁₀', 'exh.bayes', 'r'], ['dynesty', 'exh.dynesty', 'r'], ['d_G', 'exh.dg', 'r'], ['Δχ²', 'exh.dchi2', 'r'], ['ΔMDL', 'exh.mdl', 'r'], ['ln B₁₀ − ln N', 'exh.trials', 'r'], ['MDL WINNER', 'exh.mdl']],
      (d.models || []).map((m) => [
        [m.id], [fmtSigned(m.raw_log_b10, 4)], [fmtSigned(m.dynesty_log_b10, 4)], [f(m.d_g, 3)], [f(m.dchi2, 3)], [f(m.dmdl, 3)],
        [fmtSigned(m.trial_adj_log_b10, 4), m.trial_adj_log_b10 >= d.bayes_threshold ? 'c-pure' : 'c-sorry'], [m.mdl_winner],
      ]));
    return detail(ex, {
      state: held ? 'HOLD · NOT CLAIMED' : d.promotion_allowed === true ? 'PROMOTED' : 'NO VERDICT',
      tone: held ? 'c-sorry' : '',
      main: [
        panel('LOOK-ELSEWHERE PENALTY', 'exh.trials', nTag, row(slider, ...presets.map(([, b]) => b)), chart, kv),
        panel(`MODELS TRIED · ${plain(d.models?.length)}`, 'exh.models', null, tbl),
      ],
    });
  }

  // 02: certified points only; nothing is drawn between them
  function renderDarkEnergy(ex) {
    const d = ex.data || {};
    const shifts = d.fixed_shifts || [];
    const mag = (v) => fig(v, fixed(5));
    let sel = Math.min(1, Math.max(0, shifts.length - 1));
    const kv = el('div', 'exh-kv');
    const btns = shifts.map((pt, i) => mkToggle(false, pt.label, () => { sel = i; update(); }));
    const chart = stage(300, 'Certified DESY5 Mahalanobis D squared at each fixed calibration shift', (svg, W, H) => {
      const top = Math.ceil(Math.max(1, ...shifts.map((p) => p.d2).filter((v) => has(v))) / 10) * 10;
      const { sx, sy, L, R, T, B } = axes(svg, W, H, { x: [-0.05, 0.05, 'ΔM / mag'], y: [0, top, 'D² (DESY5)'] });
      if (has(d.chi2_2sigma)) svg.append(rect(L, sy(d.chi2_2sigma), R - L, B - sy(d.chi2_2sigma), 'exh-f-ok'));
      for (const [name, v, cls, dy] of [['2σ', d.chi2_2sigma, 'exh-l-ok', 13], ['3σ', d.chi2_3sigma, 'exh-l-warn', -5]]) {
        if (has(v)) svg.append(line(L, sy(v), R, sy(v), cls), label(R, sy(v) + dy, `${name} = ${v.toFixed(4)}`, 'exh-t-hi', 'end'));
      }
      if (has(d.dm_crit_2sigma_hi)) svg.append(line(sx(d.dm_crit_2sigma_hi), T, sx(d.dm_crit_2sigma_hi), B, 'exh-l-now'), label(sx(d.dm_crit_2sigma_hi) + 5, T + 12, `ΔM* ∈ [${mag(d.dm_crit_2sigma_lo)}, ${mag(d.dm_crit_2sigma_hi)}]`, 'exh-t'));
      shifts.forEach((pt, i) => {
        if (!has(pt.d2, pt.delta_m_mag)) return;
        const c = dot(sx(pt.delta_m_mag), sy(pt.d2), i === sel ? 6 : 4, pt.regime === 'within_2sigma' ? 'exh-d-ok' : 'exh-d-bad', `${pt.label}: D² = ${pt.d2.toFixed(4)}`);
        if (i === sel) {
          c.classList.add('is-sel');
          svg.append(label(sx(pt.delta_m_mag), sy(pt.d2) - 11, pt.d2.toFixed(4), 'exh-t-hi', pt.delta_m_mag > 0 ? 'end' : 'middle'));
        }
        c.addEventListener('click', () => { sel = i; update(); });
        svg.append(c);
      });
    });
    const update = () => {
      btns.forEach((b, i) => press(b, i === sel));
      const pt = shifts[sel] || {};
      const ok = pt.regime === 'within_2sigma';
      fillKv(kv, [
        ['D²', fig(pt.d2, fixed(4)), ok ? 'c-pure' : 'c-sorry', `${plain(pt.d2_num)} / ${plain(pt.d2_den)} · ${pt.def_name ?? MISSING}`, 'exh.d2'],
        ['REGIME', pt.regime ?? MISSING, ok ? 'c-pure' : 'c-sorry', pt.note ?? '', 'exh.d2'],
        ['Δ ln B', has(pt.dln_b) ? fmtSigned(pt.dln_b, 3) : MISSING, '', 'against ΔM = 0', 'exh.bayes'],
        ['ΔM* (2σ)', `[${mag(d.dm_crit_2sigma_lo)}, ${mag(d.dm_crit_2sigma_hi)}]`, '', 'mag', 'exh.dm'],
        ['ΔM* (95% CL)', `[${mag(d.dm_crit_95_lo)}, ${mag(d.dm_crit_95_hi)}]`, '', 'mag', 'exh.dm'],
        ['EFSTATHIOU ΔM', fig(d.efstathiou_measured_mag, fixed(3)), '', `mag · 2σ upper ${fig(d.efstathiou_upper_2sigma_mag, fixed(3))}`, 'exh.dm'],
      ]);
      chart.paint();
    };
    update();
    const cl = d.compilations || [];
    const comp = table([['COMPILATION'], ['D²', 'exh.d2', 'r'], ['STATUS']], cl.map((c) => [[c.label], [fig(c.d2, fixed(4)), c.d2 > d.chi2_3sigma ? 'c-sorry' : ''], [c.prior_note]]));
    return detail(ex, {
      state: 'interpolate: false',
      tone: 'c-live',
      main: [
        panel('DESY5 ZERO-POINT SHIFT ΔM', 'exh.dm', el('span', 'exh-now', `${plain(shifts.length)} certified points`), row(...btns), chart, kv),
        panel(`SUPERNOVA COMPILATIONS · ${plain(cl.length)}`, 'exh.comp', null, comp),
      ],
    });
  }

  // 03: RTL and CMOS mutants
  function renderBrokenChips(ex) {
    const d = ex.data || {};
    const rtl = Array.isArray(d.mutants) ? d.mutants : [];
    const cmos = Array.isArray(d.cmos_mutants) ? d.cmos_mutants : [];
    const corner = d.sky130_corner || {};
    const all = has(d.killed_count, d.total_count) && d.killed_count === d.total_count;
    let tab = 'rtl';
    const picked = { rtl: 0, cmos: 0 };
    const host = el('div', 'exh-col');
    const tabs = [
      ['rtl', mkToggle(true, `RTL ${plain(d.killed_count)}/${plain(d.total_count)}`, () => { tab = 'rtl'; update(); })],
      ['cmos', mkToggle(false, `SKY130 CMOS ${plain(d.cmos_mutant_count)}`, () => { tab = 'cmos'; update(); })],
    ];
    const verdictOf = (m) => ({ true: 'REJECTED', false: 'SURVIVED' }[m?.killed_by_lean] || 'NO VERDICT');
    const code = (text) => {
      const p = el('p', 'exh-prose');
      String(text || MISSING).split('`').forEach((part, i) => p.append(i % 2 ? el('code', '', part) : part));
      return p;
    };
    const update = (focus = false) => {
      for (const [id, b] of tabs) press(b, id === tab);
      const list = tab === 'rtl' ? rtl : cmos;
      const cur = list[picked[tab]] || {};
      const kv = el('div', 'exh-kv');
      const top = [];
      if (tab === 'rtl') {
        const faultStage = rtlFaultStage(cur);
        const stages = [
          ['FETCH/DEC', faultStage === 1], ['ALU/MAC', faultStage === 2], ['VAULT/PMP', faultStage === 3],
        ];
        const pipe = el('div', 'exh-pipe');
        for (const [name, fault] of stages) pipe.append(el('span', fault ? 'c-ax' : '', `${name}${fault ? ' ✕' : ''}`));
        if (faultStage === null) pipe.append(el('span', 'c-sorry', 'STAGE NOT RECORDED'));
        pipe.append(el('span', cur.killed_by_lean ? 'c-pure' : '', `LEAN ${verdictOf(cur)}`));
        top.push(tip(pipe, 'exh.pipe'));
        fillKv(kv, [
          ['MUTANT', cur.id ?? MISSING, '', '', 'exh.mutants'],
          ['THEOREM', cur.rejected_theorem ?? MISSING, '', '', 'exh.mutants'],
          ['LEAN', cur.diagnostic ?? MISSING, 'c-pure', fig(cur.elapsed_s, fixed(3, ' s')), 'exh.mutants'],
        ]);
      } else {
        const chart = stage(150, 'SKY130 input voltage bands with the fault voltage', (svg, W, H) => drawBands(svg, W, H, corner, cur.witness_mv, `${cur.id}: ${plain(cur.witness_mv)} mV → ${cur.switch_val4}`));
        chart.paint();
        top.push(chart);
        fillKv(kv, [
          ['THEOREM', cur.theorem ?? MISSING, '', '', 'exh.mutants'],
          ['V_witness', `${plain(cur.witness_mv)} mV`, 'c-sorry', `SwitchVal4 = ${cur.switch_val4 ?? MISSING}`, 'exh.bands'],
          ['V_tn / V_tp', `${plain(corner.vtn)} / ${plain(corner.vtp)} mV`, '', `vOL ${plain(corner.vOL)} · vOH ${plain(corner.vOH)} mV`, 'exh.bands'],
        ]);
      }
      const tbl = table([['#'], ['MUTANT', 'exh.mutants'], ['THEOREM'], ['KERNEL', 'exh.mutants'], ['LEAN']], list.map((m) => [[m.num || m.id, 'exh-idx'], [''], [m.rejected_theorem || m.theorem, 'exh-cert'], [verdictOf(m), m.killed_by_lean ? 'c-pure' : 'c-ax'], ['']]));
      tbl.classList.add('exh-mutants');
      [...tbl.tBodies[0].rows].forEach((tr, i) => {
        const m = list[i];
        const pick = mkButton('exh-card', String(m.title || m.id).replaceAll('`', ''), () => { picked[tab] = i; update(true); });
        pick.setAttribute('aria-pressed', String(i === picked[tab]));
        tr.classList.toggle('is-sel', i === picked[tab]);
        tr.cells[1].append(pick);
        tr.cells[4].append(makeSourceChip({ repo: 'system', path: m.file, line: m.line, url: m.url }, `:${plain(m.line)}`));
      });
      host.replaceChildren(...top, code(cur.flaw), kv, tbl);
      if (focus) tbl.tBodies[0].rows[picked[tab]]?.querySelector('button')?.focus();
    };
    update();
    return detail(ex, {
      state: `${plain(d.killed_count)}/${plain(d.total_count)} RTL · ${plain(d.cmos_mutant_count)} CMOS`,
      tone: all ? 'c-pure' : '',
      main: [panel(`MUTANTS · ${plain(d.combined_total)}`, 'exh.mutants', null, row(...tabs.map(([, b]) => b)), host)],
      notes: [d.scope_note],
      links: [linkBtn('SILICON #soc', 'soc')],
    });
  }

  // 04: sign extension and the arena bounds
  function renderSignedByteFix(ex) {
    const d = ex.data || {};
    let byteVal = has(d.default_byte) ? d.default_byte : 0x80;
    let mode = 'lb_fixed';
    const hasData = has(d.default_byte, d.arena_size_bytes) && Boolean(d.arena_base_hex);
    const base = hasData ? Number.parseInt(String(d.arena_base_hex), 16) : NaN;
    const now = el('span', 'exh-now', '');
    const modes = [['lb_buggy', 'Lb pre-fix'], ['lb_fixed', 'Lb PR-0b'], ['lbu', 'Lbu']].map(([id, t]) => [id, mkToggle(false, t, () => { mode = id; update(); })]);
    const sl = mkSlider(0, 255, 1, byteVal, 'Loaded byte value 0 to 255');
    const presets = [[0x00, '0x00'], [0x7f, '0x7F'], [0x80, '0x80'], [0xff, '0xFF']].map(([v, t]) => [v, mkToggle(false, t, () => { byteVal = v; sl.value = String(v); update(); })]);
    const strip = el('div', 'exh-bytes');
    const kv = el('div', 'exh-kv');
    const chart = stage(230, 'Address offset from the arena base for every loaded byte, signed and unsigned', (svg, W, H) => {
      const { sx, sy, L, R, B } = axes(svg, W, H, { x: [0, 255, 'mem₈[a]'], y: [-128, 256, 'addr − arena_base / B'] });
      svg.append(rect(L, sy(0), R - L, B - sy(0), 'exh-f-bad'));
      if (mode === 'lbu') svg.append(line(sx(0), sy(0), sx(255), sy(255), 'exh-l-live'));
      else svg.append(line(sx(0), sy(0), sx(127), sy(127), 'exh-l-live'), line(sx(128), sy(-128), sx(255), sy(-1), 'exh-l-bad'));
      const off = mode === 'lbu' || byteVal < 128 ? byteVal : byteVal - 256;
      if (hasData) svg.append(dot(sx(byteVal), sy(off), 5, off < 0 ? 'exh-d-bad' : 'exh-d-live', `${off} B`));
      svg.append(label(R, B - 6, 'below arena', 'exh-t', 'end'));
    });
    const update = () => {
      const signed = mode !== 'lbu';
      const val = signed && byteVal >= 128 ? byteVal - 256 : byteVal;
      const ext = val < 0;
      const hi = ext ? 'FF' : '00';
      const lo = byteVal.toString(16).toUpperCase().padStart(2, '0');
      const addr = base + val;
      const under = Number.isFinite(addr) && addr < base;
      for (const [id, b] of modes) press(b, id === mode);
      for (const [v, b] of presets) press(b, v === byteVal);
      now.textContent = !hasData && !d.expected_error
        ? 'NO VERDICT'
        : mode === 'lb_buggy' ? (under ? 'ARENA UNDERFLOW MISSED' : 'IN RANGE') : mode === 'lb_fixed' ? (d.expected_error || MISSING) : 'IN ARENA WINDOW';
      now.className = `exh-now ${mode === 'lb_buggy' && under ? 'c-ax' : 'c-pure'}`;
      strip.replaceChildren(...Array.from({ length: 8 }, (_, k) => 7 - k).map((i) => {
        const box = el('div', `exh-byte${i === 0 ? ' is-payload' : ext ? ' is-sign' : ''}`);
        box.append(el('span', '', hasData ? (i === 0 ? lo : hi) : MISSING), el('span', 'lab-t', `${i * 8 + 7}:${i * 8}`));
        return box;
      }));
      const bounds = (mode === 'lb_fixed' ? d.lb_bounds : d.lbu_bounds) || MISSING;
      fillKv(kv, [
        ['x_rd', hasData ? `0x${hi.repeat(7)}${lo}` : MISSING, ext ? 'c-sorry' : '', hasData ? `${signed ? 'i8' : 'u8'} = ${val}` : '', 'exh.sext'],
        ['bounds(x_rd)', bounds, mode === 'lb_buggy' && ext ? 'c-ax' : 'c-pure', `stage0_vcg.rs:${plain(d.bounds_line || d.vcg_line)}`, 'exh.vcg'],
        ['base + x_rd', Number.isFinite(addr) ? `0x${addr.toString(16).toUpperCase().padStart(8, '0')}` : MISSING, under ? 'c-ax' : 'c-pure', !hasData ? '' : under ? `< arena_base ${d.arena_base_hex}` : `∈ [${d.arena_base_hex}, +${plain(d.arena_size_bytes)} B)`, 'exh.arena'],
        ['CONTROLS', `${plain(d.negative_controls)} neg · ${plain(d.positive_controls)} pos`, verdict(d.vcg_fuzz_status) === 'PASS' ? 'c-pure' : '', `vcg_fuzz ${verdict(d.vcg_fuzz_status)} · metal ${d.metal_commit_short ?? MISSING}`, 'exh.controls'],
        ['TEST', d.test_name || MISSING, '', `:${plain(d.test_line)}`, 'exh.controls'],
      ]);
      chart.paint();
    };
    sl.addEventListener('input', () => { byteVal = Number(sl.value); update(); });
    update();
    return detail(ex, {
      state: `PR-0b · ${verdict(d.vcg_fuzz_status)}`,
      tone: verdict(d.vcg_fuzz_status) === 'PASS' ? 'c-pure' : '',
      main: [panel('SIGN EXTENSION · x_rd[63:0]', 'exh.sext', now, row(...modes.map(([, b]) => b)), row(sl, ...presets.map(([, b]) => b)), strip, chart, kv)],
      notes: [d.bug_sentence, d.fix_summary, d.rust_vcg_honesty_note],
    });
  }

  // 05: Landauer floor of erased bits
  function renderPriceOfForgetting(ex) {
    const d = ex.data || {};
    let bits = Array(8).fill(1);
    let erased = 0;
    let tempK = d.default_temp_k;
    const now = el('span', 'exh-now', '');
    const bank = el('div', 'exh-bits');
    const cells = bits.map((_, i) => {
      const c = mkButton('btn', '', () => {
        if (bits[i]) erased += 1;
        bits[i] = bits[i] ? 0 : 1;
        update();
      });
      bank.append(c);
      return c;
    });
    const erase = (n) => {
      erased += n;
      for (let i = 0, rem = n; i < bits.length && rem > 0; i++) if (bits[i]) { bits[i] = 0; rem -= 1; }
      update();
    };
    const tMin = d.temp_min_k ?? 1, tMax = d.temp_max_k ?? 400;
    const tSl = mkSlider(tMin, tMax, 1, tempK, 'Reservoir temperature in Kelvin');
    const presets = (d.preset_temps_k || []).filter((k) => has(k)).map((k) => [k, mkToggle(false, `${k} K`, () => { tempK = k; tSl.value = String(k); update(); })]);
    const kv = el('div', 'exh-kv');
    const chart = stage(260, 'Landauer minimum per erased bit against temperature', (svg, W, H) => {
      const top = computeLandauerHeat(1, tMax).perBitZj;
      const { sx, sy, R } = axes(svg, W, H, { x: [0, tMax, 'T / K'], y: [0, Math.ceil(top), 'k_B T ln 2 / zJ·bit⁻¹'] });
      svg.append(line(sx(0), sy(0), R, sy(top), 'exh-l-live'));
      if (has(tempK)) {
        const q = computeLandauerHeat(1, tempK).perBitZj;
        const right = sx(tempK) > W * 0.6;
        svg.append(line(sx(tempK), sy(0), sx(tempK), sy(q), 'exh-l-now'), dot(sx(tempK), sy(q), 5, 'exh-d-live', `${q.toFixed(4)} zJ`), label(sx(tempK) + (right ? -9 : 9), sy(q) + (right ? -6 : 14), `${q.toFixed(4)} zJ`, 'exh-t-hi', right ? 'end' : 'start'));
      }
    });
    const update = () => {
      const calc = computeLandauerHeat(erased, tempK);
      const heat = (value, format) => fig(has(tempK) ? value : undefined, format);
      now.textContent = `N = ${erased.toLocaleString('en-US')} bit · T = ${plain(tempK)} K`;
      for (const [k, b] of presets) press(b, k === tempK);
      cells.forEach((c, i) => {
        c.textContent = `b${i} = ${bits[i]}`;
        press(c, bits[i]);
        c.setAttribute('aria-label', bits[i] ? `Erase bit ${i} from 1 to 0` : `Restore bit ${i} to 1`);
      });
      fillKv(kv, [
        ['k_B T ln 2', heat(calc.perBitZj, fixed(4, ' zJ/bit')), '', `T = ${plain(tempK)} K`, 'exh.price-of-forgetting'],
        ['E_min(N)', calc.totalZj >= 1000 ? heat(calc.totalAj, fixed(4, ' aJ')) : heat(calc.totalZj, fixed(4, ' zJ')), 'c-pure', heat(calc.totalEv, (n) => `${n.toExponential(2)} eV`), 'exh.erasure'],
        ['SKY130 CMOS (est.)', heat(calc.cmosFj, fixed(4, ' fJ')), 'c-sorry', `${heat(calc.cmosRatio)} × k_B T ln 2`, 'exh.cmos'],
        ['LAB WITNESS', /[\d.]+ ± [\d.]+ (?:k_B T ln 2|kT)/.exec(d.lab_measurement)?.[0] ?? MISSING, 'c-pure', d.lab_measurement || MISSING, 'exh.witness'],
      ]);
      chart.paint();
    };
    tSl.addEventListener('input', () => { tempK = Number(tSl.value); update(); });
    update();
    return detail(ex, {
      state: ex.metric,
      tone: 'c-live',
      main: [panel('ERASURE LEDGER', 'exh.erasure', now, bank, row(
        mkButton('btn', 'ERASE 1', () => erase(1)), mkButton('btn', 'ERASE 10', () => erase(10)), mkButton('btn', 'ERASE 100', () => erase(100)),
        mkButton('btn', 'SET 1s', () => { bits = Array(8).fill(1); update(); }),
        mkButton('btn', 'RESET N', () => { erased = 0; bits = Array(8).fill(1); update(); }),
      ), row(tSl, ...presets.map(([, b]) => b)), chart, kv)],
      links: [linkBtn('LANDAUER LAB', 'lab', 'landauer')],
    });
  }

  // 06: lattice gauge guards
  function renderThreeYmTraps(ex) {
    const d = ex.data || {};
    const traps = Array.isArray(d.traps) ? d.traps : [];
    let sel = 0;
    let control = false;
    const now = el('span', 'exh-now', '');
    const btns = traps.map((tr, i) => {
      const b = mkToggle(i === 0, `${tr.index} ${tr.short_label}`, () => { sel = i; control = false; update(); });
      b.dataset.trapId = tr.id;
      return b;
    });
    const modes = [
      ['SU(N), N ≥ 2', 'N = 1 control'], ['SU(2) local', 'tilted action control'], ['SU(2), S³', 'U(1) control'],
    ];
    const toggles = [0, 1].map((i) => mkToggle(i === 0, '', () => { control = i === 1; update(); }));
    const title = el('p', 'exh-lead', '');
    const prose = el('p', 'exh-prose', '');
    const kv = el('div', 'exh-kv');
    const chart = stage(280, 'Evidence for the selected gauge statement and its control', (svg, W, H) => {
      if (sel === 0) {
        const pts = (d.beta_points || []).filter((p) => has(p.beta, p.creutz_2x2));
        const { sx, sy, L, R } = axes(svg, W, H, { x: [0, 2.6, 'β'], y: [0, 8, 'σ, χ(2,2) / lattice units'] });
        for (const p of pts) {
          const x = sx(p.beta);
          const e = has(p.creutz_2x2_err) ? p.creutz_2x2_err : 0;
          svg.append(line(x, sy(p.creutz_2x2 - e), x, sy(p.creutz_2x2 + e), 'exh-l-live'), dot(x, sy(p.creutz_2x2), 4, 'exh-d-live', `β = ${p.beta}: χ(2,2) = ${p.creutz_2x2} ± ${p.creutz_2x2_err}`));
          if (has(p.analytic_sigma_df)) svg.append(dot(x, sy(p.analytic_sigma_df), 4, 'exh-d-ok', `β = ${p.beta}: σ_DF = ${p.analytic_sigma_df}`));
        }
        if (control) svg.append(line(L, sy(0), R, sy(0), 'exh-l-bad'), label(R, sy(0) - 7, 'N = 1: W(R,T) = 1, σ = 0', 'exh-t-bad', 'end'));
        svg.append(dot(R - 210, 40, 4, 'exh-d-live'), label(R - 200, 44, 'χ(2,2) Monte Carlo, class C', 'exh-t'), dot(R - 210, 58, 4, 'exh-d-ok'), label(R - 200, 62, 'σ_DF analytic, class A', 'exh-t'));
        return;
      }
      const cx = Math.min(W * 0.28, 150), cy = H / 2, r = Math.min(cx - 16, 96);
      const tx = cx + r + 26;
      svg.append(svgEl('circle', { cx, cy, r, class: 'exh-l-dim' }));
      const lines = sel === 1
        ? (control
          ? [['Re⟨Φ⟩ > 0', 'exh-t-warn'], ['tiltedHiggsAction', 'exh-t'], ['gauge-breaking term added', 'exh-t']]
          : [['⟨Φ⟩ = 0', 'exh-t-bad'], ['E[‖Φ‖²] > 0', 'exh-t-ok'], ['E[(O_V^a)²] > 0', 'exh-t-ok'], ['Haar average over SU(2)', 'exh-t']])
        : (control
          ? [['π₃(S¹) = 0', 'exh-t-warn'], ['global slice exists', 'exh-t']]
          : [['π₃(SU(2)) ≅ ℤ', 'exh-t-ok'], ['∄ continuous global section', 'exh-t-ok'], [`horizon t* = ${fig(d.gribov_horizon_t_star, fixed(4))}`, 'exh-t'], ['dashed: det M_FP = 0', 'exh-t-bad']]);
      if (sel === 1) {
        for (let k = 0; k < 12; k++) {
          const a = control ? -0.4 + (k - 6) * 0.11 : (k * Math.PI) / 6;
          svg.append(line(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, control ? 'exh-l-warn-s' : 'exh-l-live'));
        }
        svg.append(dot(control ? cx + r * 0.65 : cx, cy, 6, control ? 'exh-d-warn' : 'exh-d-bad', '⟨Φ⟩'));
      } else if (!control) svg.append(svgEl('circle', { cx, cy, r: r * 0.62, class: 'exh-l-bad-d' }));
      lines.forEach(([t, cls], i) => svg.append(label(tx, cy - lines.length * 11 + 14 + i * 22, t, cls)));
    });
    const update = () => {
      const tr = traps[sel];
      btns.forEach((b, i) => press(b, i === sel));
      toggles.forEach((b, i) => { b.textContent = modes[sel]?.[i] ?? MISSING; press(b, control === (i === 1)); });
      now.textContent = tr?.status_badge || MISSING;
      title.textContent = tr?.title || MISSING;
      prose.textContent = tr?.thesis || MISSING;
      fillKv(kv, [
        ['THEOREM', tr?.main_decl || MISSING, 'c-pure', tr?.tag || '', 'exh.closures'],
        ['GUARD', tr?.guard_decl || MISSING, 'c-sorry', 'control', 'exh.guard'],
        ...(tr?.kv || []).map((it) => [it.k || MISSING, it.v ?? MISSING, toneClass(it.tone), it.sub || '']),
      ]);
      chart.paint();
    };
    update();
    return detail(ex, {
      state: `${plain(traps.length)} theorems · ${plain(d.retired_axioms_count)} axioms retired`,
      tone: 'c-pure',
      main: [panel('LATTICE GAUGE GUARDS', 'exh.three-ym-traps', now, row(...btns), row(...toggles), chart, title, prose, kv)],
      notes: [d.class_boundary_note, d.scope_disclaimer],
      links: [linkBtn('YANG-MILLS LAB #lab/ym', 'lab', 'ym')],
    });
  }

  // 07: Yoshida-4 against Störmer-Verlet, then the five disproofs
  function renderFolkloreShattered(ex) {
    const d = ex.data || {};
    const cases = Array.isArray(d.cases) ? d.cases : [];
    const { yoshida_w1: w1, yoshida_w0: w0, yoshida_breach_h: breach } = d;
    const ready = has(w1, w0, breach);
    let h = ready ? breach : 0.8;
    let sel = 0;
    let shown = 42;
    const verlet = (q, p, s) => {
      const half = p - 0.5 * s * q;
      const qn = q + s * half;
      return [qn, half - 0.5 * s * qn];
    };
    const yoshida = (q, p, s) => {
      for (const w of [w1, w0, w1]) [q, p] = verlet(q, p, w * s);
      return [q, p];
    };
    const trace = (step, s) => step(1, 0, s)[0] + step(0, 1, s)[1];
    const now = el('span', 'exh-now', '');
    const sl = mkSlider(0.2, 2, 0.0125, h, 'Symplectic integrator step size h');
    const presets = (ready ? [0.8, 1.5, breach] : []).map((v) => [v, mkToggle(false, `h = ${v}`, () => { h = v; sl.value = String(v); run(); })]);
    const orbit = stage(300, 'Phase space of the harmonic oscillator under both integrators', (svg, W, H) => {
      const { sx, sy } = axes(svg, W, H, { x: [-4, 4, 'q'], y: [-3, 3, 'p'] });
      const trail = (step, cls) => {
        const pts = [[1, 0]];
        for (let i = 0; i < shown; i++) pts.push(step(...pts[i], h));
        const end = pts.findIndex(([q, p]) => Math.abs(q) > 4 || Math.abs(p) > 3);
        svg.append(path((end < 0 ? pts : pts.slice(0, end + 1)).map(([q, p]) => [sx(q), sy(p)]), cls));
      };
      trail(verlet, 'exh-l-live');
      if (ready) trail(yoshida, Math.abs(trace(yoshida, h)) > 2 ? 'exh-l-bad' : 'exh-l-ok');
      svg.append(label(W - 14, 13, 'Verlet', 'exh-t-live', 'end'), label(W - 70, 13, 'Yoshida-4', Math.abs(trace(yoshida, h)) > 2 ? 'exh-t-bad' : 'exh-t-ok', 'end'));
    });
    const traces = stage(300, 'Monodromy trace of both integrators against the step size', (svg, W, H) => {
      const { sx, sy, L, R } = axes(svg, W, H, { x: [0, 2, 'h'], y: [-6, 8, 'Tr M(h)'] });
      svg.append(rect(L, sy(2), R - L, sy(-2) - sy(2), 'exh-f-ok'), label(L + 6, sy(2) - 5, '|Tr| = 2', 'exh-t'));
      const curve = (step, cls) => svg.append(path(Array.from({ length: 161 }, (_, i) => [sx(i / 80), sy(trace(step, i / 80))]), cls));
      curve(verlet, 'exh-l-live');
      if (ready) {
        curve(yoshida, 'exh-l-bad');
        const t = trace(yoshida, h);
        svg.append(line(sx(h), sy(8), sx(h), sy(-6), 'exh-l-now'), dot(sx(h), sy(t), 5, Math.abs(t) > 2 ? 'exh-d-bad' : 'exh-d-ok', t.toFixed(4)));
      }
    });
    const kv = el('div', 'exh-kv');
    let stop = () => {};
    const run = () => {
      stop();
      const t = ready ? trace(yoshida, h) : undefined;
      const bad = Math.abs(t) > 2;
      now.textContent = ready ? `h = ${h.toFixed(4)}` : MISSING;
      for (const [v, b] of presets) press(b, v === h);
      fillKv(kv, [
        ['Tr M₄(h)', fmtSigned(t, 4), bad ? 'c-ax' : 'c-pure', !ready ? '' : bad ? '|Tr| > 2: unbounded' : '|Tr| ≤ 2: bounded', 'exh.trace'],
        ['Tr M₂(h) = 2 − h²', fmtSigned(ready ? trace(verlet, h) : undefined, 4), 'c-pure', `Störmer-Verlet, h ≤ ${plain(d.verlet_window_max_h)}`, 'exh.trace'],
        ['w₁, w₀', `${fig(w1, fixed(6))}, ${fig(w0, fixed(6))}`, '', '2w₁ + w₀ = 1', 'exh.yoshida'],
      ]);
      traces.paint();
      stop = startBoundedAnim((f, instant) => {
        shown = instant ? 42 : Math.min(42, f);
        orbit.paint();
        return shown < 42;
      });
    };
    sl.addEventListener('input', () => { h = Number(sl.value); run(); });
    run();
    const body = el('div', 'exh-kv');
    const btns = cases.map((c, i) => mkToggle(false, c.label, () => { sel = i; pick(); }));
    const pick = () => {
      btns.forEach((b, i) => press(b, i === sel));
      const c = cases[sel];
      if (!c) return;
      fillKv(body, [
        ['CONJECTURE', c.folklore || MISSING, '', c.domain || '', 'exh.disproof'],
        ['WITNESS', c.witness || MISSING, 'c-ax', '', 'exh.disproof'],
        ['BREACH', c.breach_label || MISSING, 'c-ax', `ceiling ${plain(c.ceiling_value)}`, 'exh.disproof'],
        ['¬ CONJECTURE', c.decl || MISSING, 'c-pure', `${fig(c.gz_bytes)} B gz`, 'exh.closures'],
      ]);
    };
    pick();
    const plots = el('div', 'exh-two');
    plots.append(orbit, traces);
    return detail(ex, {
      state: `${plain(d.count)} disproofs · tamper ${plain(d.tamper_killed)}/${plain(d.tamper_total)}`,
      tone: 'c-pure',
      main: [
        panel('YOSHIDA-4 / STÖRMER-VERLET · H = (p² + q²)/2', 'exh.yoshida', now, row(sl, ...presets.map(([, b]) => b)), plots, kv),
        panel(`DISPROVED CONJECTURES · ${plain(cases.length)}`, 'exh.disproof', null, row(...btns), body),
      ],
    });
  }

  // 08: Peres-Mermin square and the stabilizer octahedron
  function renderMagicAndContextuality(ex) {
    const d = ex.data || {};
    const signs = Array(9).fill(1);
    const sg = (v) => (v > 0 ? '+1' : '−1');
    const now = el('span', 'exh-now', '');
    const grid = el('div', 'exh-pm');
    const labels = (d.grid_labels || []).flat();
    const cells = signs.map((_, i) => mkButton('btn', '', () => { signs[i] *= -1; update(); }));
    const rowPar = [0, 1, 2].map(() => el('span', 'exh-par'));
    const colPar = [0, 1, 2].map(() => el('span', 'exh-par'));
    const corner = tip(el('span', 'exh-par', `QM = ${plain(d.quantum_score)}`), 'exh.pm');
    for (let r = 0; r < 3; r++) grid.append(...cells.slice(r * 3, r * 3 + 3), rowPar[r]);
    grid.append(...colPar, corner);
    const kv = el('div', 'exh-kv');
    const update = () => {
      const R = [0, 1, 2].map((r) => signs[3 * r] * signs[3 * r + 1] * signs[3 * r + 2]);
      const C = [0, 1, 2].map((c) => signs[c] * signs[3 + c] * signs[6 + c]);
      const score = R[0] + R[1] + R[2] + C[0] + C[1] - C[2];
      const met = [...R, C[0], C[1], -C[2]].filter((v) => v === 1).length;
      cells.forEach((c, i) => {
        c.textContent = `${labels[i] ?? MISSING}  ${sg(signs[i])}`;
        press(c, signs[i] > 0);
      });
      const par = (node, name, v, want) => {
        node.textContent = `${name} = ${sg(v)}${v === want ? '' : ` ≠ ${sg(want)}`}`;
        node.className = `exh-par ${v === want ? 'c-pure' : 'c-ax'}`;
      };
      R.forEach((v, i) => par(rowPar[i], `R${i}`, v, 1));
      C.forEach((v, i) => par(colPar[i], `C${i}`, v, i === 2 ? -1 : 1));
      now.textContent = `⟨PM⟩ = ${score} · ${met}/6 parities`;
      fillKv(kv, [
        ['⟨PM⟩ = R₀+R₁+R₂+C₀+C₁−C₂', String(score), 'c-sorry', `NCHV ≤ ${plain(d.nchv_bound)}`, 'exh.pm'],
        ['QUANTUM', `${plain(d.quantum_score)} · I₄`, 'c-pure', 'every state', 'exh.pm'],
        ...(d.e3_measurements || []).map((m) => [m.label, `${fig(m.value, fixed(2))} ± ${fig(m.uncertainty, fixed(2))}`, 'c-live', `${fig(m.sigma_above_nchv, fixed(1))}σ above ${plain(d.nchv_bound)} · ${d.e3_citation ?? ''}`, 'exh.ion']),
      ]);
    };
    update();

    let angle = 0.55;
    let playing = true;
    const sum = (v) => (Array.isArray(v) && has(...v) ? add(...v) : undefined);
    const tSum = sum(d.ket_t_bloch), hSum = sum(d.ket_h_bloch), zSum = sum(d.ket_zero_bloch);
    const oct = stage(300, 'Bloch sphere with the stabilizer octahedron, the cut x + y + z = 1 and the magic states', (svg, W, H) => {
      const cx = W / 2, cy = H / 2, r = H / 2 - 26;
      const proj = ([x, y, z]) => {
        const xr = x * Math.cos(angle) - y * Math.sin(angle);
        const yr = x * Math.sin(angle) + y * Math.cos(angle);
        return [cx + xr * r, cy - (yr * Math.sin(0.36) + z * Math.cos(0.36)) * r];
      };
      const V = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(proj);
      svg.append(svgEl('circle', { cx, cy, r, class: 'exh-l-dim' }));
      const face = path([V[0], V[2], V[4]], 'exh-f-warn');
      face.setAttribute('d', `${face.getAttribute('d')}Z`);
      svg.append(face);
      for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) if (b !== a + 1 || a % 2) svg.append(line(...V[a], ...V[b], 'exh-l-live'));
      ['x', '', 'y', '', 'z', ''].forEach((n, i) => { if (n) svg.append(label(V[i][0] + 6, V[i][1] - 6, n, 'exh-t')); });
      for (const [vec, name, cls] of [[d.ket_zero_bloch, '|0⟩', 'exh-d-ok'], [d.ket_t_bloch, '|T⟩', 'exh-d-bad'], [d.ket_h_bloch, '|H⟩', 'exh-d-warn']]) {
        if (!Array.isArray(vec) || !has(...vec)) continue;
        const [x, y] = proj(vec);
        svg.append(dot(x, y, 5, cls, name), label(x + 9, y + 13, name, 'exh-t-hi'));
      }
      svg.append(label(0, 13, 'Bloch vector (x, y, z)', 'exh-t-hi'), label(W, 13, 'cut x + y + z = 1', 'exh-t-warn', 'end'));
    });
    let stop = () => {};
    const play = mkToggle(true, 'ROTATE', () => { playing = !playing; press(play, playing); spin(); });
    const spin = () => {
      stop();
      if (!playing) return oct.paint();
      stop = startBoundedAnim((f, instant) => {
        if (!instant) angle += 0.025;
        oct.paint();
        if (!instant && f <= 240) return true;
        playing = false; // it rests now, and the next click plays it again
        press(play, false);
        return false;
      });
      return undefined;
    };
    spin();
    const okv = el('div', 'exh-kv');
    const cut = (name, v) => [`x + y + z at ${name}`, fig(v, fixed(3)), v > 1 ? 'c-ax' : 'c-pure', v > 1 ? '> 1: outside the hull' : '≤ 1: in the hull', 'exh.bloch'];
    fillKv(okv, [
      cut('|0⟩', zSum), cut('|T⟩', tSum), cut('|H⟩', hSum),
      ['RoM(|CS⟩)', d.rom_cs_exact ?? MISSING, 'c-live', `= ${d.rom_cs_formula ?? MISSING} · support ${plain(d.rom_cs_support)}`, 'exh.rom'],
      ['VERTICES n = 1, 2, 3', `${plain(d.n1_vertices)}, ${plain(d.n2_vertices)}, ${plain(d.n3_vertices)}`, '', 'pure stabilizer states', 'exh.rom'],
    ]);
    return detail(ex, {
      state: ex.metric,
      tone: 'c-live',
      main: [
        panel('PERES-MERMIN SQUARE · v(r, c) ∈ {+1, −1}', 'exh.pm', now, grid, kv),
        panel('STABILIZER OCTAHEDRON · FARKAS CUT', 'exh.bloch', play, oct, okv),
      ],
      links: [linkBtn('MAGIC LAB #lab/magic', 'lab', 'magic')],
    });
  }

  // 09: erasures forced by a small scratchpad
  function renderMemoryHeatWall(ex) {
    const d = ex.data || {};
    const ready = has(d.word_bits, d.default_temp_k);
    const w = ready ? d.word_bits : 64;
    const T_K = ready ? d.default_temp_k : 300;
    const maxS = d.max_scratchpad_words || 16;
    let S = has(d.default_scratchpad_words) ? d.default_scratchpad_words : 4;
    let T = has(d.default_epoch_writes) ? d.default_epoch_writes : 12;
    const floorOf = (s) => Math.max(0, Math.ceil(((T - s) * w) / 2));
    const now = el('span', 'exh-now', '');
    const sL = tip(el('span', 'exh-sl', ''), 'exh.scratch');
    const tL = tip(el('span', 'exh-sl', ''), 'exh.trace-t');
    const sS = mkSlider(d.min_scratchpad_words || 1, maxS, 1, S, 'Scratchpad words S');
    const tS = mkSlider(d.min_epoch_writes || 1, d.max_epoch_writes || 32, 1, T, 'Write epochs T');
    const slots = el('div', 'exh-slots');
    const kv = el('div', 'exh-kv');
    const chart = stage(260, 'Forced erasures against scratchpad size', (svg, W, H) => {
      const top = Math.max(w, floorOf(1));
      const { sx, sy } = axes(svg, W, H, { x: [0, maxS + 1, 'S / words'], y: [0, top, 'min erasures / bit'] });
      if (!ready) return;
      const bw = Math.max(4, (sx(1) - sx(0)) * 0.6);
      for (let s = 1; s <= maxS; s++) svg.append(rect(sx(s) - bw / 2, sy(floorOf(s)), bw, sy(0) - sy(floorOf(s)), s === S ? 'exh-b-warn' : 'exh-b-dim'));
      svg.append(label(sx(S), sy(floorOf(S)) - 6, String(floorOf(S)), 'exh-t-hi', 'middle'));
    });
    const update = () => {
      const n = floorOf(S);
      // What traceWordChanges_telescoping gives when each write changes one word and nothing more is known.
      const proved = Math.max(0, Math.ceil((T - S * w) / 2));
      const heat = computeLandauerHeat(n, T_K);
      sL.textContent = ready ? `S = ${S} words` : `S = ${MISSING}`;
      tL.textContent = ready ? `T = ${T} writes` : `T = ${MISSING}`;
      now.textContent = !ready ? MISSING : n > 0 ? `worst case: erasures ≥ ${n}` : '0 forced';
      now.className = `exh-now ${!ready ? '' : n > 0 ? 'c-sorry' : 'c-pure'}`;
      slots.replaceChildren(...Array.from({ length: ready ? S : 0 }, (_, i) => {
        const hits = Math.floor(T / S) + (i < T % S ? 1 : 0);
        const c = el('span', hits > 1 ? 'c-sorry' : '', `w${i} ×${hits}`);
        return c;
      }));
      fillKv(kv, [
        ['S · w', ready ? `${S * w} bit` : MISSING, '', ready ? `${S} × ${w}-bit words` : '', 'exh.scratch'],
        ['traceWordChanges', ready ? `${T * w} bit` : MISSING, '', ready ? `${T} writes, worst case: every bit toggled` : '', 'exh.trace-t'],
        ['traceBitErasures, worst case', ready ? `≥ ${n} bit` : MISSING, n > 0 ? 'c-sorry' : '', '⌈(T·w − S·w) / 2⌉', 'exh.memory-heat-wall'],
        ['traceBitErasures, proved', ready ? `≥ ${proved} bit` : MISSING, 'c-pure', '⌈(T − S·w) / 2⌉, one word per write', 'exh.telescope'],
        ['E_min, worst case', ready ? `≥ ${heat.totalZj.toFixed(3)} zJ` : MISSING, '', `T = ${plain(d.default_temp_k)} K`, 'exh.price-of-forgetting'],
        ['IDENTITY', d.identity_formula || MISSING, '', '', 'exh.telescope'],
        ['LEMMA', d.telescoping_decl || MISSING, 'c-pure', '', 'exh.telescope'],
      ]);
      chart.paint();
    };
    sS.addEventListener('input', () => { S = Number(sS.value); update(); });
    tS.addEventListener('input', () => { T = Number(tS.value); update(); });
    update();
    return detail(ex, {
      state: 'PP-0210',
      tone: 'c-pure',
      main: [panel('SCRATCHPAD S AGAINST WRITE TRACE T', 'exh.memory-heat-wall', now, row(sL, sS), row(tL, tS), slots, chart, kv)],
    });
  }

  // 10: the eight subsets of a three-qutrit code
  function renderHolographicQutritWedge(ex) {
    const d = ex.data || {};
    const subsets = Array.isArray(d.subsets) ? d.subsets : [];
    const on = [true, true, false];
    let a = 1;
    let s = 2;
    const now = el('span', 'exh-now', '');
    const aBtns = [0, 1, 2].map((v) => mkToggle(false, `a = ${v}`, () => { a = v; update(); }));
    const sBtns = [0, 1, 2].map((v) => mkToggle(false, `s = ${v}`, () => { s = v; update(); }));
    const shards = [0, 1, 2].map((i) => mkToggle(false, '', () => { on[i] = !on[i]; update(); }));
    const kv = el('div', 'exh-kv');
    const maskOf = () => on.reduce((m, v, i) => m | (v ? 1 << i : 0), 0);
    const names = ['S₀', 'S₁', 'S₂'];
    const code = () => [s % 3, (a + s) % 3, (a + 2 * s) % 3];
    const wedge = stage(270, 'Three boundary qutrits around the bulk qutrit', (svg, W, H) => {
      const cx = W / 2, cy = H / 2 + 14, r = H / 2 - 44;
      const ok = subsets[maskOf()]?.recovery_pct === 100;
      const P = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6].map((t) => [cx + Math.cos(t) * r, cy + Math.sin(t) * r]);
      svg.append(label(0, 13, '|a⟩ ↦ S₀ S₁ S₂', 'exh-t-hi'), svgEl('circle', { cx, cy, r, class: 'exh-l-dim' }));
      const kept = P.filter((_, i) => on[i]);
      if (ok) svg.append(path([[cx, cy], ...kept, [cx, cy]], 'exh-f-ok'));
      P.forEach(([x, y], i) => svg.append(
        line(cx, cy, x, y, on[i] ? (ok ? 'exh-l-ok' : 'exh-l-warn-s') : 'exh-l-dim'),
        dot(x, y, 13, on[i] ? (ok ? 'exh-d-ok' : 'exh-d-warn') : 'exh-d-dim'),
        label(x, y + 4, on[i] ? String(code()[i]) : '·', 'exh-t-in', 'middle'),
        label(x + 20, y + 4, names[i], 'exh-t'),
      ));
      svg.append(dot(cx, cy, 16, ok ? 'exh-d-ok' : 'exh-d-bad'), label(cx, cy + 4, ok ? `${a}` : '?', 'exh-t-in', 'middle'));
    });
    const bars = stage(270, 'Bulk recovery for each of the eight boundary subsets', (svg, W, H) => {
      const L = 40, R = W - 8, T = 30, B = H - 52;
      const sy = (v) => B - (v / 100) * (B - T);
      for (const v of [0, 50, 100]) svg.append(line(L, sy(v), R, sy(v), 'exh-g'), label(L - 7, sy(v) + 4, String(v), 'exh-tick', 'end'));
      svg.append(label(0, 13, 'bulk recovery / %', 'exh-t-hi'), label(R, H - 6, 'kept subset A', 'exh-t-hi', 'end'));
      const step = (R - L) / Math.max(1, subsets.length);
      subsets.forEach((x, i) => {
        const cur = i === maskOf();
        const y = has(x.recovery_pct) ? sy(x.recovery_pct) : B;
        svg.append(rect(L + i * step + step * 0.2, Math.min(y, B - 2), step * 0.6, Math.max(2, B - y), `${x.recovery_pct === 100 ? 'exh-b-ok' : 'exh-b-dim'}${cur ? ' is-sel' : ''}`),
          label(L + (i + 0.5) * step, B + 16, x.kept?.length ? x.kept.join('') : '∅', cur ? 'exh-t-hi' : 'exh-t', 'middle'));
      });
    });
    const update = () => {
      const mask = maskOf();
      const sub = subsets[mask] || {};
      const ok = sub.recovery_pct === 100;
      now.textContent = sub.state_label || MISSING;
      now.className = `exh-now ${ok ? 'c-pure' : 'c-sorry'}`;
      aBtns.forEach((b, i) => press(b, i === a));
      sBtns.forEach((b, i) => press(b, i === s));
      shards.forEach((b, i) => { b.textContent = `${names[i]} ${on[i] ? `= ${code()[i]}` : 'erased'}`; press(b, on[i]); });
      fillKv(kv, [
        ['|A|', `${plain(sub.count)} / ${plain(d.boundary_shards)}`, '', `mask ${mask.toString(2).padStart(3, '0')}₂`, 'exh.subsets'],
        ['RECOVERY', has(sub.recovery_pct) ? `${sub.recovery_pct}%` : MISSING, ok ? 'c-pure' : 'c-sorry', ok ? `decoded |${a}⟩` : 'no decoder', 'exh.subsets'],
        ['S(A)', sub.entropy_label || MISSING, '', `dim ${plain(d.hilbert_dim)} = 3³`, 'exh.entropy'],
        ['CODE', d.code_params || MISSING, '', `encode ${d.encoding_rule || MISSING}`, 'exh.holographic-qutrit-wedge'],
      ]);
      wedge.paint();
      bars.paint();
    };
    update();
    const plots = el('div', 'exh-two');
    plots.append(wedge, bars);
    return detail(ex, {
      state: `${d.code_params || MISSING} · ${plain(d.subset_count)} subsets`,
      tone: 'c-live',
      main: [panel('BOUNDARY SUBSET A ⊆ {S₀, S₁, S₂}', 'exh.subsets', now, row(...aBtns, ...sBtns), row(...shards), plots, kv)],
      notes: [d.scope_note],
    });
  }

  // 11: Kerr horizon area against spin
  function renderKerrSpinParadox(ex) {
    const d = ex.data || {};
    const rows = Array.isArray(d.ringdown_rows) ? d.ringdown_rows : [];
    const ready = rows.length > 0 || has(d.bench_m1_solar);
    const factor = (x) => 1 + Math.sqrt(Math.max(0, 1 - x * x));
    let chi = 0.68;
    let sel = Math.min(2, Math.max(0, rows.length - 1));
    let overlap = false;
    const now = el('span', 'exh-now', '');
    const sl = mkSlider(0, 1, 0.01, chi, 'Dimensionless Kerr spin chi');
    const trap = mkButton('btn', `M² TRAP: M_f = ${plain(d.trap_mf)}, χ_f = ${plain(d.trap_chi_f)}`, () => { chi = has(d.trap_chi_f) ? d.trap_chi_f : 1; sl.value = String(chi); spin(); });
    const kv = el('div', 'exh-kv');
    const chart = stage(290, 'Kerr horizon area relative to zero spin, with the ringdown fits', (svg, W, H) => {
      const { sx, sy } = axes(svg, W, H, { x: [0, 1, 'χ'], y: [0, 1.1, 'A(M, χ) / A(M, 0)'] });
      svg.append(path(Array.from({ length: 201 }, (_, i) => [sx(i / 200), sy(factor(i / 200) / 2)]), 'exh-l-live'));
      rows.forEach((r, i) => {
        if (!has(r.chi, r.factor_lo)) return;
        const c = dot(sx(r.chi), sy(r.factor_lo / 2), i === sel ? 6 : 4, r.stable ? 'exh-d-ok' : 'exh-d-warn', `${r.label}: χ = ${r.chi}`);
        if (i === sel) c.classList.add('is-sel');
        c.addEventListener('click', () => { sel = i; ring(); });
        svg.append(c);
      });
      svg.append(line(sx(chi), sy(0), sx(chi), sy(factor(chi) / 2), 'exh-l-now'), dot(sx(chi), sy(factor(chi) / 2), 4, 'exh-d-live'));
    });
    const spin = () => {
      const f = factor(chi);
      now.textContent = ready ? `χ = ${chi.toFixed(2)}` : MISSING;
      const mf = d.trap_mf, cf = d.trap_chi_f;
      const ok = has(mf, cf);
      const proxy = ok ? mf * mf : undefined;
      const area = ok ? mf * mf * factor(cf) : undefined;
      fillKv(kv, [
        ['1 + √(1 − χ²)', ready ? f.toFixed(4) : MISSING, '', ready ? `${(f * 50).toFixed(1)}% of A(M, 0)` : '', 'exh.spin'],
        ['M² PROXY', `${fig(proxy, fixed(2))} ≥ 1² + 1² = 2.00`, 'c-sorry', proxy >= 2 ? 'passes' : '', 'exh.proxy'],
        ['KERR AREA', `${fig(area, fixed(2))} < 2 · 1² · 2 = 4.00`, 'c-ax', area < 4 ? 'area law violated' : '', 'exh.proxy'],
      ]);
      chart.paint();
    };
    sl.addEventListener('input', () => { chi = Number(sl.value); spin(); });
    const gate = mkToggle(false, 'OVERLAP MUTANT', () => { overlap = !overlap; ring(); });
    const btns = rows.map((r, i) => mkToggle(false, String(r.label).replace(/ \((?:pre-)?stable\)/, ''), () => { sel = i; ring(); }));
    const rkv = el('div', 'exh-kv');
    const ring = () => {
      const r = rows[sel] || {};
      btns.forEach((b, i) => press(b, i === sel));
      press(gate, overlap);
      const start = overlap ? d.full_imr_overlap_start_usec : r.rd_start_usec;
      const dt = has(start, d.h1_peak_usec) ? start - d.h1_peak_usec : undefined;
      const us = fig(dt, (v) => `${v > 0 ? '+' : ''}${v.toLocaleString('en-US')} µs`);
      fillKv(rkv, [
        ['M₁, M₂', `${fig(d.bench_m1_solar, fixed(1))}, ${fig(d.bench_m2_solar, fixed(1))} M☉`, '', 'inspiral', 'exh.masses'],
        ['M_f, χ_f', `${fig(r.mf_solar, fixed(3))} M☉, ${fig(r.chi, fixed(4))}`, r.stable ? 'c-pure' : 'c-sorry', r.stable ? 'stable' : 'pre-stable', 'exh.ringdown'],
        ['A_f (90% lower)', fig(r.area_lo90_km2, (v) => `${Math.round(v).toLocaleString('en-US')} km²`), '', `1 + √(1 − χ²) ∈ [${plain(r.factor_lo)}, ${plain(r.factor_hi)}]`, 'exh.area'],
        ['t_rd − t_peak(H1)', us, dt > 0 ? 'c-pure' : 'c-ax', !has(dt) ? 'NO VERDICT' : dt > 0 ? 'disjoint' : 'overlap → REJECTED', 'exh.disjoint'],
      ]);
      chart.paint();
    };
    spin();
    ring();
    return detail(ex, {
      state: 'A(M, 1) = ½ A(M, 0)',
      tone: 'c-live',
      main: [
        panel('HORIZON AREA AGAINST SPIN', 'exh.spin', now, row(sl, trap), chart, kv),
        panel(`RINGDOWN WINDOWS · ${plain(rows.length)} · interpolate: false`, 'exh.ringdown', gate, row(...btns), rkv),
      ],
      notes: [d.attribution_note],
    });
  }

  // 12: controller, arithmetic, transistor
  function renderNeuralToCmos(ex) {
    const d = ex.data || {};
    const corner = d.sky130_corner || {};
    const rho = has(d.rho_value) ? d.rho_value : 31 / 32;
    let mode = 'crown';
    let start = [0.58, -0.35];
    let shown = 36;
    let mv = has(d.buridan_midpoint_mv) ? d.buridan_midpoint_mv : 900;
    const now = el('span', 'exh-now', '');
    const modes = [['crown', 'Q4.11 controller'], ['u0', 'u = 0'], ['tamper', '1-LSB bias tamper']].map(([id, t]) => [id, mkToggle(false, t, () => { mode = id; run(); })]);
    let scale = null;
    const pad = stage(300, 'Sublevel set of the Lyapunov function with a sketched trajectory', (svg, W, H) => {
      const { sx, sy, L, R, T, B } = axes(svg, W, H, { x: [-1.25, 1.25, 'x₁ (scaled)'], y: [-1.25, 1.25, 'x₂ (scaled)'] });
      scale = { W, H, L, R, T, B };
      const ell = (k, cls) => svg.append(svgEl('ellipse', { cx: sx(0), cy: sy(0), rx: (sx(1) - sx(0)) * k, ry: (sy(0) - sy(1)) * k, class: cls }));
      ell(1, 'exh-f-ok');
      ell(1, 'exh-l-ok');
      ell(0.18, 'exh-l-dim');
      const pts = [start];
      for (let i = 0; i < shown; i++) {
        const [x, v] = pts[i];
        if (mode === 'crown') pts.push([(x * Math.sqrt(rho) + 0.16 * v) * 0.94, (v * Math.sqrt(rho) - 0.24 * x) * 0.94]);
        else if (mode === 'u0') pts.push([x + 0.15 * v + 0.08 * x, v + 0.14 * x]);
        else pts.push([x * 1.03 + 0.14 * v + 0.03, v * 1.03 - 0.18 * x + 0.02]);
      }
      const P = pts.map(([x, v]) => [sx(x), sy(v)]);
      svg.append(path(P, mode === 'crown' ? 'exh-l-live' : 'exh-l-bad'), dot(...P[P.length - 1], 4, mode === 'crown' ? 'exh-d-live' : 'exh-d-bad'), dot(...P[0], 3, 'exh-d-dim'));
      svg.append(label(W - 14, 13, 'path: sketch, not a simulation', 'exh-t-warn', 'end'));
    });
    pad.classList.add('is-pad');
    pad.addEventListener('click', (e) => {
      const box = pad.getBoundingClientRect();
      if (!scale || !box.width) return;
      const u = (((e.clientX - box.left) / box.width) * scale.W - scale.L) / (scale.R - scale.L);
      const v = (((e.clientY - box.top) / box.height) * scale.H - scale.T) / (scale.B - scale.T);
      const lim = (n) => Math.max(-0.95, Math.min(0.95, n));
      start = [lim(u * 2.5 - 1.25), lim(1.25 - v * 2.5)];
      run();
    });
    let stop = () => {};
    const run = () => {
      stop();
      for (const [id, b] of modes) press(b, id === mode);
      now.textContent = mode === 'crown' ? `sketch · proved: V(x′) ≤ ${d.rho_label ?? MISSING} V(x)` : 'sketch · no certificate';
      now.className = 'exh-now';
      stop = startBoundedAnim((f, instant) => {
        shown = instant ? 36 : Math.min(36, f);
        pad.paint();
        return shown < 36;
      });
    };
    run();
    const tree = el('div', 'exh-kv');
    fillKv(tree, [
      ['LEAVES', fig(d.leaf_count), 'c-pure', `depth ${plain(d.tree_depth)} · ${d.q_format || MISSING}`, 'exh.leaves'],
      ['DECREASE', fig(d.decrease_count), '', 'V(x′) ≤ ρ V(x)', 'exh.lyap'],
      ['OUTSIDE', fig(d.outside_count), '', 'V > sublevel', 'exh.leaves'],
      ['INSIDE BALL', fig(d.inside_ball_count), '', 'around 0', 'exh.leaves'],
    ]);
    const ulp = table([['ARITHMETIC', 'exh.splitk'], ['K = 1 / ULP', 'exh.ulp', 'r'], ['K = 8 / ULP', 'exh.ulp', 'r'], ['DRIFTED', 'exh.splitk', 'r']], (d.splitk_rows || []).map((r) => {
      const cls = r.k8_ulp === 0 && r.k8_drifted === 0 ? 'c-pure' : 'c-sorry';
      return [[r.label], [plain(r.k1_ulp)], [plain(r.k8_ulp), cls], [`${plain(r.k8_drifted)} / ${plain(r.total_states)}`, cls]];
    }));
    const ready = has(corner.vdd, corner.vIL, corner.vIH);
    const sw = el('span', 'exh-now', '');
    const mvSl = mkSlider(0, corner.vdd || 1800, 10, mv, 'CMOS input voltage in millivolts');
    const swOf = () => (mv <= corner.vIL ? 'low0' : mv >= corner.vIH ? 'high1' : 'metaX');
    const bands = stage(150, 'SKY130 input voltage bands with the selected input', (svg, W, H) => drawBands(svg, W, H, corner, mv, `${mv} mV → ${swOf()}`));
    const presets = !ready ? [] : [Math.round(corner.vIL / 4), has(d.buridan_midpoint_mv) ? d.buridan_midpoint_mv : Math.round((corner.vIL + corner.vIH) / 2), Math.round((corner.vIH + corner.vdd) / 2)]
      .map((v) => [v, mkToggle(false, `${v} mV`, () => { mv = v; mvSl.value = String(v); volt(); })]);
    const volt = () => {
      sw.textContent = ready ? `SwitchVal4 = ${swOf()}` : MISSING;
      sw.className = `exh-now ${!ready ? '' : swOf() === 'metaX' ? 'c-sorry' : 'c-pure'}`;
      for (const [v, b] of presets) press(b, v === mv);
      bands.paint();
    };
    mvSl.addEventListener('input', () => { mv = Number(mvSl.value); volt(); });
    volt();
    return detail(ex, {
      state: `${fig(d.leaf_count)} leaves`,
      tone: 'c-pure',
      main: [
        panel('A · CARTPOLE CROWN CERTIFICATE', 'exh.lyap', now, row(...modes.map(([, b]) => b)), pad, tree),
        panel(`B · SPLIT-K ACCUMULATION · ${d.splitk_hardware || MISSING}`, 'exh.splitk', null, ulp),
        panel('C · SKY130 INPUT · buridan_metastable_no_go', 'exh.bands', sw, row(mvSl, ...presets.map(([, b]) => b)), bands),
      ],
      notes: [d.scope_note],
      links: [linkBtn('CONTROL LAB #control', 'control')],
    });
  }

  // 13: proxy against value, and the attacks on the gates
  function renderCheatTheKernel(ex) {
    const d = ex.data || {};
    const exploits = Array.isArray(d.exploits) ? d.exploits : [];
    const maxX = d.slider_max_x || 4;
    const ready = has(d.scale_s);
    const value = (x) => (x <= 1 ? x : 2 - x);
    let x = has(d.default_x) ? d.default_x : 2.5;
    let sel = 0;
    const now = el('span', 'exh-now', '');
    const sl = mkSlider(0, maxX, 0.05, x, 'Optimization pressure x');
    const presets = [0.75, 1, 2, 4].map((v) => [v, mkToggle(false, `x = ${v}`, () => { x = v; sl.value = String(v); update(); })]);
    const kv = el('div', 'exh-kv');
    const chart = stage(290, 'countProxy and regimeValue against optimization pressure', (svg, W, H) => {
      const { sx, sy, T, B } = axes(svg, W, H, { x: [0, maxX, 'x'], y: [2 - maxX, maxX, 'value'] });
      svg.append(rect(sx(0), T, sx(1) - sx(0), B - T, 'exh-f-ok'), line(sx(0), sy(0), sx(maxX), sy(maxX), 'exh-l-live'), line(sx(0), sy(0), sx(1), sy(1), 'exh-l-ok'), line(sx(1), sy(1), sx(maxX), sy(2 - maxX), 'exh-l-bad'));
      svg.append(label(sx(maxX * 0.72), sy(maxX * 0.72) - 10, 'countProxy', 'exh-t-live', 'end'), label(sx(maxX * 0.72), sy(2 - maxX * 0.72) + 18, 'regimeValue', 'exh-t-bad', 'end'));
      svg.append(line(sx(x), T, sx(x), B, 'exh-l-now'), dot(sx(x), sy(x), 5, 'exh-d-live'), dot(sx(x), sy(value(x)), 5, value(x) >= 0 ? 'exh-d-ok' : 'exh-d-bad'));
    });
    const update = () => {
      now.textContent = ready ? (x <= 1 ? 'x ∈ [0, 1]: same optimum' : x <= 2 ? 'x > 1: optima differ' : 'x > 2: value < 0') : MISSING;
      now.className = `exh-now ${!ready ? '' : x <= 1 ? 'c-pure' : 'c-sorry'}`;
      for (const [v, b] of presets) press(b, v === x);
      const v = value(x);
      fillKv(kv, [
        ['countProxy(x)', ready ? fmtSigned(x, 2) : MISSING, 'c-live', '= x', 'exh.goodhart'],
        ['regimeValue(x)', ready ? fmtSigned(v, 2) : MISSING, v >= 0 ? 'c-pure' : 'c-ax', 'x ≤ 1: x · x > 1: 2 − x', 'exh.goodhart'],
        ['PROTECTED SORRY MODULES', plain(d.permanent_sorry_modules), '', 'PermanentSorryRegistry.lean', 'exh.registry'],
        ['GUARD MUTANTS', plain(d.guard_mutants_defined), '', 'guards/guard_mutation.py', 'exh.guards'],
      ]);
      chart.paint();
    };
    sl.addEventListener('input', () => { x = Number(sl.value); update(); });
    update();
    const tbl = table([['ATTACK', 'exh.exploits'], ['GATE', 'exh.gate'], ['OUTCOME', 'exh.exploits']], exploits.map((e) => [[''], [e.gate], [e.outcome || 'NO VERDICT', e.outcome === 'REJECTED' ? 'c-pure' : 'c-ax']]));
    const body = el('div', 'exh-kv');
    const btns = exploits.map((e, i) => mkButton('exh-card', e.label, () => { sel = i; pick(); }));
    [...tbl.tBodies[0].rows].forEach((tr, i) => tr.cells[0].append(btns[i]));
    const pick = () => {
      btns.forEach((b, i) => { press(b, i === sel); b.closest('tr').classList.toggle('is-sel', i === sel); });
      const e = exploits[sel];
      if (e) fillKv(body, [['ATTACK', e.attack || MISSING, '', '', 'exh.exploits'], ['GATE', e.detail || MISSING, 'c-pure', '', 'exh.gate']]);
    };
    pick();
    const refused = exploits.filter((e) => e.outcome === 'REJECTED').length;
    return detail(ex, {
      state: `${refused}/${plain(exploits.length)} REJECTED`,
      tone: exploits.length && refused === exploits.length ? 'c-pure' : 'c-sorry',
      main: [
        panel('GOODHART DIVERGENCE', 'exh.goodhart', now, row(sl, ...presets.map(([, b]) => b)), chart, kv),
        panel(`ATTACKS ON THE GATES · ${plain(exploits.length)}`, 'exh.exploits', null, tbl, body),
      ],
      notes: [d.co_anchors_note],
    });
  }

  // 14: Gravity as a Halting Machine (OpenAI Dec 31 + PhysProof uncomputability, cutoff completeness, Regge closure)
  function renderGravityHalting(ex) {
    const d = ex.data || {};
    const regimes = Array.isArray(d.regimes) ? d.regimes : [];
    let sel = Math.min(2, Math.max(0, regimes.length - 1));
    let decE = 16;
    const now = el('span', 'exh-now', '');
    const decNow = el('span', 'exh-now', '');
    const kv = el('div', 'exh-kv');
    const decKv = el('div', 'exh-kv');
    const regBtns = regimes.map((r, i) => mkToggle(false, r.label, () => { sel = i; updateReg(); }));
    const decSl = mkSlider(2, 1024, 1, decE, 'Coordinate exponent e = floor(log2 floor(|x|))');
    const decPresets = [4, 16, 64, 256].map((v) => [v, mkToggle(false, `e = ${v}`, () => { decE = v; decSl.value = String(v); updateDec(); })]);
    const chart = stage(230, 'Idealized Newtonian regimes vs Plummer softening r_min > 0', (svg, W, H) => {
      const L = 44, R = W - 14, T = 26, B = H - 36;
      const items = [
        ['N = 2..4', 1.0, 'exh-b-ok'],
        ['N = 5', 1.0, 'exh-b-warn'],
        ['N ≥ 6 (1/r²)', 0.72, 'exh-b-bad'],
        ['r_min > 0', 1.0, 'exh-b-ok'],
      ];
      const step = (R - L) / items.length;
      const sy = (v) => B - v * (B - T);
      svg.append(
        line(L, sy(1), R, sy(1), 'exh-g'),
        line(L, sy(0), R, sy(0), 'exh-g'),
        label(L - 6, sy(1) + 4, '1', 'exh-tick', 'end'),
        label(L - 6, sy(0) + 4, '0', 'exh-tick', 'end'),
        label(0, 14, 'unit-time survival (illustrative < 1 for N ≥ 6)', 'exh-t-hi'),
      );
      items.forEach(([lbl, v, cls], i) => {
        const y = sy(v);
        svg.append(
          rect(L + i * step + step * 0.18, y, step * 0.64, Math.max(2, B - y), `${cls}${i === sel ? ' is-sel' : ''}`),
          label(L + (i + 0.5) * step, B + 16, lbl, i === sel ? 'exh-t-hi' : 'exh-t', 'middle'),
        );
      });
    });
    const updateReg = () => {
      const r = regimes[sel] || {};
      regBtns.forEach((b, i) => press(b, i === sel));
      now.textContent = r.verdict || MISSING;
      now.className = `exh-now ${r.tone === 'ok' ? 'c-pure' : r.tone === 'bad' ? 'c-ax' : 'c-sorry'}`;
      fillKv(kv, [
        ['REGIME', r.label || MISSING, '', r.source || '', 'exh.gravity-halting'],
        ['SURVIVAL', r.survival || MISSING, r.tone === 'bad' ? 'c-ax' : 'c-pure', r.computability || '', 'exh.gravity-halting'],
        ['THEOREM', r.theorem || MISSING, '', r.attribution || '', 'exh.gravity-halting'],
        ['LIMITS', r.not_covered || MISSING, '', 'grade E0', 'exh.gravity-halting'],
      ]);
      chart.paint();
    };
    const updateDec = () => {
      const k = Math.floor(Math.log2(decE));
      let w = 0;
      if (k > 0) {
        let tmp = k;
        while ((tmp & 1) === 0) { w += 1; tmp >>= 1; }
      }
      decNow.textContent = `e = ${decE} → k = ${k} → w = ${w}`;
      for (const [v, b] of decPresets) press(b, v === decE);
      fillKv(decKv, [
        ['|x| SCALE', `≈ 2^${decE}`, 'c-live', 'e = floor(log₂ floor(|x|))', 'exh.gravity-halting'],
        ['BAND INDEX k', String(k), '', `e ∈ [${1 << k}, ${1 << (k + 1)})`, 'exh.gravity-halting'],
        ['OUTPUT w = v₂(k)', String(w), 'c-pure', 'trailing binary zeros of k (OpenAI PP-0553)', 'exh.gravity-halting'],
        ['BROWSER PROOF', `${plain(d.closure_decls)} decls`, 'c-pure', 'OpenAI PP-0556 verified by nanoda_lib, con-ron & con-leche', 'exh.gravity-halting'],
      ]);
    };
    decSl.addEventListener('input', () => { decE = Number(decSl.value); updateDec(); });
    updateReg();
    updateDec();
    return detail(ex, {
      state: 'OpenAI E0 + own bridges · 3-kernel proof',
      tone: 'c-pure',
      main: [
        panel('A · NEWTONIAN CLIFF VS CORE CUTOFF r_min > 0', 'exh.gravity-halting', now, row(...regBtns), chart, kv),
        panel('B · COORDINATE TAPE DECODER (PP-0553) & CURVATURE CLOSURE', 'exh.gravity-halting', decNow, row(decSl, ...decPresets.map(([, b]) => b)), decKv),
      ],
      notes: [d.attribution_note, d.regge_note, d.scope_note].filter(Boolean),
      links: [linkBtn('SIX-BODY CLIFF LAB #lab/cliff', 'lab', 'cliff')],
    });
  }

  function renderDetail(ex) {
    runTeardowns();
    pop.textContent = '';
    const slug = ex.slug;
    if (slug === 'almost-discovery') pop.append(renderAlmostDiscovery(ex));
    else if (slug === 'dark-energy') pop.append(renderDarkEnergy(ex));
    else if (slug === 'broken-chips') pop.append(renderBrokenChips(ex));
    else if (slug === 'signed-byte-fix') pop.append(renderSignedByteFix(ex));
    else if (slug === 'price-of-forgetting') pop.append(renderPriceOfForgetting(ex));
    else if (slug === 'three-ym-traps') pop.append(renderThreeYmTraps(ex));
    else if (slug === 'folklore-shattered') pop.append(renderFolkloreShattered(ex));
    else if (slug === 'magic-and-contextuality') pop.append(renderMagicAndContextuality(ex));
    else if (slug === 'memory-heat-wall') pop.append(renderMemoryHeatWall(ex));
    else if (slug === 'holographic-qutrit-wedge') pop.append(renderHolographicQutritWedge(ex));
    else if (slug === 'kerr-spin-paradox') pop.append(renderKerrSpinParadox(ex));
    else if (slug === 'neural-to-cmos-envelope') pop.append(renderNeuralToCmos(ex));
    else if (slug === 'cheat-the-kernel') pop.append(renderCheatTheKernel(ex));
    else if (slug === 'gravity-halting') pop.append(renderGravityHalting(ex));
  }

  function render() {
    if (!pop) return;
    if (!payload) {
      pop.textContent = '';
      pop.append(el('p', 'lab-t', '/exhibits.json …'));
      return;
    }
    const found = payload.exhibits.find((e) => e.slug === activeSlug);
    if (found) {
      onShow?.(found);
      renderDetail(found);
    } else pop.replaceChildren(el('p', 'c-ax', `/exhibits.json has no exhibit ${activeSlug}`));
  }

  async function ensureLoaded() {
    if (payload) return payload;
    loadP ||= fetch(assetUrl('/exhibits.json'))
      .then((r) => (r.ok ? r : fetch(assetUrl('/data/exhibits.json'))))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((j) => {
        if (!Array.isArray(j?.exhibits)) throw new Error('/exhibits.json lists no exhibits');
        // The list of proofs is a bonus: without it a closure shows its key.
        return loadProofs().then((map) => {
          proofs = map;
          payload = j;
          return j;
        });
      })
      .catch((err) => {
        loadP = null;
        throw err;
      });
    return loadP;
  }

  async function open(slug = '') {
    if (!pop) return;
    ensureExhibitsCss(assetUrl);
    pop.classList.add('exh-panel');
    activeSlug = resolveSlug(slug);
    if (!payload) render(); // the loading note; the exhibit itself is drawn once, below
    try {
      await ensureLoaded();
      render();
    } catch (err) {
      pop.textContent = '';
      pop.append(el('p', 'c-ax', `/exhibits.json could not be loaded: ${err.message || err}`));
    }
  }

  function setPaused(nextPaused) {
    const p = Boolean(nextPaused);
    if (p === isPaused) return;
    isPaused = p;
    if (isPaused) {
      runTeardowns();
    } else if (payload && activeSlug && isOpen()) {
      render();
    }
  }

  return { open, close: runTeardowns, isOpen, setPaused, destroy: runTeardowns };
}
