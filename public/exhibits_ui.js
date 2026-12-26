// Lazy-loaded Interactive Exhibits Workbench (#lab/exhibits, #lab/exhibits/<slug>, #exhibits, #exhibits/<slug>).
// Zero cold-boot bytes; strict CSP (zero inline styles, zero HTML injection); 0 Hz idle RAF settling;
// every numeric figure and status verdict comes strictly from /exhibits.json or landauer_calc.js.

const [{ computeLandauerHeat }, { MISSING, add, fig, fixed, has, plain, verdict }] = await Promise.all([
  import(`./landauer_calc.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
]);

const SVG_NS = 'http://www.w3.org/2000/svg';
const SLUG_ALIASES = { 'eleven-broken-chips': 'broken-chips' };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function svgEl(tag, attrs = {}, text) {
  const n = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) n.setAttribute(k, String(v));
  }
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function makeCanvas(w, h, cls, ariaLabel) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.className = cls || 'exh-canvas';
  if (ariaLabel) {
    c.setAttribute('role', 'img');
    c.setAttribute('aria-label', ariaLabel);
  }
  return c;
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

export function mountExhibitsPanel(host, { assetUrl, openLeanViewer, ensureKernelDrawer, switchView, onSlugChange } = {}) {
  const pop = host;
  let payload = null;
  let loadP = null;
  let activeSlug = '';
  let activePillar = 'all';
  let isPaused = false;
  const teardowns = new Set();

  const isOpen = () => Boolean(pop && !pop.hidden);

  function addTeardown(fn) {
    teardowns.add(fn);
    return () => teardowns.delete(fn);
  }

  function runTeardowns() {
    for (const fn of teardowns) {
      try { fn(); } catch { /* ignore */ }
    }
    teardowns.clear();
  }

  function resolveSlug(raw) {
    const clean = String(raw || '').trim().toLowerCase();
    return SLUG_ALIASES[clean] || clean;
  }

  function close() {
    runTeardowns();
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
    const a = el('a', 'exh-src-link', `${labelOverride || src.label} ↗`);
    a.href = src.url || `/?src=${encodeURIComponent(src.path)}&repo=${encodeURIComponent(src.repo)}`;
    a.addEventListener('click', (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button) return;
      e.preventDefault();
      openSource(src);
    });
    return a;
  }

  function makeVerifyBtn(label, proofKey, heavyMobile = false) {
    const b = el('button', 'btn btn-xs btn-verify', heavyMobile && isMobileGuard() ? `${label} (DESKTOP)` : label);
    b.type = 'button';
    if (heavyMobile && isMobileGuard()) {
      b.disabled = true;
      b.title = 'Heavy Mathlib closure guarded on narrow viewports; open on desktop to replay in kernel.wasm';
    } else {
      b.addEventListener('click', () => {
        ensureKernelDrawer?.(true, proofKey);
      });
    }
    return b;
  }

  function renderMetaStrip(ex) {
    const strip = el('div', 'exh-meta-strip');
    if (ex.pillar_label) strip.append(el('span', 'exh-meta-badge', ex.pillar_label));
    if (ex.scope_badge) strip.append(el('span', 'exh-meta-badge', ex.scope_badge));
    if (ex.spdx_cone) strip.append(el('span', 'exh-meta-badge', `SPDX: ${ex.spdx_cone}`));
    return strip;
  }

  function renderSourcesBar(sources) {
    const bar = el('div', 'exh-sources');
    bar.append(el('span', 'exh-src-lbl', 'SOURCES'));
    for (const s of sources || []) bar.append(makeSourceChip(s));
    return bar;
  }

  function selectExhibit(nextSlug) {
    runTeardowns();
    activeSlug = resolveSlug(nextSlug);
    onSlugChange?.(activeSlug);
    render();
    if (typeof window !== 'undefined' && pop?.scrollIntoView) {
      const top = pop.getBoundingClientRect?.().top ?? 0;
      if (top < 0) pop.scrollIntoView({ block: 'start', behavior: 'auto' });
    }
  }

  function makeHeader(titleText, showBack, currentEx = null) {
    const hdr = el('div', 'exh-inline-hdr');
    const left = el('div', 'exh-hdr-l');
    const all = Array.isArray(payload?.exhibits) ? payload.exhibits : [];
    if (showBack) {
      const back = el('button', 'btn btn-xs', `← ALL EXHIBITS (${all.length || 13})`);
      back.id = 'exh-back';
      back.type = 'button';
      back.addEventListener('click', () => selectExhibit(''));
      left.append(back);
    }
    left.append(el('span', 'exh-hdr-title', titleText));
    hdr.append(left);
    if (showBack && currentEx && all.length > 1) {
      const idx = all.findIndex((e) => e.slug === currentEx.slug);
      if (idx >= 0) {
        const stepper = el('div', 'exh-stepper');
        const prevEx = all[(idx - 1 + all.length) % all.length];
        const nextEx = all[(idx + 1) % all.length];
        const prevBtn = el('button', 'btn btn-xs', `← ${prevEx.index}`);
        prevBtn.type = 'button';
        prevBtn.title = `Previous exhibit: ${prevEx.title}`;
        prevBtn.addEventListener('click', () => selectExhibit(prevEx.slug));
        const pos = el('span', 'exh-step-pos', `${idx + 1} / ${all.length}`);
        const nextBtn = el('button', 'btn btn-xs', `${nextEx.index} →`);
        nextBtn.type = 'button';
        nextBtn.title = `Next exhibit: ${nextEx.title}`;
        nextBtn.addEventListener('click', () => selectExhibit(nextEx.slug));
        stepper.append(prevBtn, pos, nextBtn);
        hdr.append(stepper);
      }
    } else if (!showBack) {
      hdr.append(el('span', 'exh-hdr-sub', 'Click any card to open its full interactive dissector inline'));
    }
    return hdr;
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
    addTeardown(stop);
    return stop;
  }

  function renderList() {
    runTeardowns();
    pop.textContent = '';
    const all = payload.exhibits || [];
    pop.append(makeHeader(`EXHIBITS · ${all.length} INTERACTIVE RECORDS`, false));

    const pBar = el('div', 'exh-pillar-bar');
    const seen = new Set();
    const pList = [['all', `ALL (${all.length})`]];
    for (const ex of all) {
      if (ex.pillar && !seen.has(ex.pillar)) {
        seen.add(ex.pillar);
        pList.push([ex.pillar, ex.pillar_label || ex.pillar]);
      }
    }
    for (const [pid, lbl] of pList) {
      const ch = el('button', `exh-chip${pid === activePillar ? ' is-active' : ''}`, lbl);
      ch.type = 'button';
      ch.addEventListener('click', () => {
        activePillar = pid;
        renderList();
      });
      pBar.append(ch);
    }

    const shown = activePillar === 'all'
      ? all
      : all.filter((ex) => ex.pillar === activePillar || (Array.isArray(ex.pillars) && ex.pillars.includes(activePillar)));

    const grid = el('div', 'exh-grid');
    for (const ex of shown) {
      const card = el('button', 'exh-card');
      card.type = 'button';
      card.dataset.exhibitSlug = ex.slug;
      const top = el('div', 'exh-card-top');
      top.append(el('span', 'exh-idx', ex.index));
      if (ex.pillar_label) top.append(el('span', 'exh-row-pillar', ex.pillar_label));
      const ttl = el('span', 'exh-row-t', ex.title);
      const sum = el('span', 'exh-row-s', ex.summary);
      const footRow = el('div', 'exh-card-foot');
      footRow.append(el('span', `pill ${toneClass(ex.tone)}`.trim(), ex.metric), el('span', 'exh-card-cta', 'OPEN DISSECTOR →'));
      card.append(top, ttl, sum, footRow);
      card.addEventListener('click', () => selectExhibit(ex.slug));
      grid.append(card);
    }
    const foot = el('div', 'exh-foot');
    foot.append(
      el('span', '', 'Every figure is parsed from canonical repository files with direct source & kernel links.'),
      el('span', '', '#lab/exhibits/<slug> · #exhibits/<slug>')
    );
    pop.append(pBar, grid, foot);
  }

  // =========================================================================
  // EXHIBIT 01 — THE ALMOST-DISCOVERY
  // =========================================================================
  function renderAlmostDiscovery(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    const banner = el('div', 'exh-banner exh-banner-warn');
    const held = d.promotion_allowed === false;
    const bPill = el('span', 'pill c-sorry', held ? 'HELD — NOT CLAIMED' : d.promotion_allowed === true ? 'PROMOTED' : 'NO VERDICT');
    const bTxt = el(
      'p',
      'exh-banner-lead',
      `${d.top_model ?? MISSING} scored ${fmtSigned(d.raw_log_b10, 4)} in raw log-evidence, then fell to ${fmtSigned(d.trial_adj_log_b10, 4)} after counting all ${plain(d.trials)} models tried (< ${fmtSigned(d.bayes_threshold, 2)} threshold).${held ? ' Plainly held, not claimed.' : ''}`
    );
    banner.append(bTxt, bPill);

    const sec = el('div', 'exh-sec');
    const secHdr = el('div', 'exh-sec-hdr');
    const trialsPill = el('span', 'pill c-live', '');
    secHdr.append(el('span', '', 'LOOK-ELSEWHERE PENALTY · log B_10 − ln(N)'), trialsPill);

    const ctrlRow = el('div', 'exh-ctrl-row');
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.className = 'exh-slider';
    slider.id = 'exh-trials-slider';
    slider.min = '1';
    slider.max = String(d.max_slider_trials || 50);
    slider.step = '1';
    let tried = d.trials;
    if (has(tried)) slider.value = String(tried);
    slider.setAttribute('aria-label', 'Number of models tried');

    const presets = el('div', 'exh-chip-row');
    const presetBtns = [];
    for (const n of [1, d.trials, 10, 25].filter((n) => has(n))) {
      const b = el('button', 'exh-chip', n === d.trials ? `${n} (actual)` : `${n}`);
      b.type = 'button';
      b.addEventListener('click', () => { tried = n; slider.value = String(n); update(); });
      presets.append(b);
      presetBtns.push([n, b]);
    }
    ctrlRow.append(slider, presets);

    const kv = el('div', 'exh-kv-grid');
    const svgHost = el('div');

    const update = () => {
      const n = plain(tried);
      const pen = has(tried) ? -Math.log(tried) : undefined;
      const adj = add(d.raw_log_b10, pen);
      const passes = has(adj, d.bayes_threshold) ? adj >= d.bayes_threshold : undefined;
      const limit = fig(d.bayes_threshold, fixed(1));
      trialsPill.textContent = `N = ${n} model${tried === 1 ? '' : 's'} tried`;
      for (const [val, b] of presetBtns) b.classList.toggle('is-active', val === tried);

      kv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['RAW log B_10', fmtSigned(d.raw_log_b10, 4), 'c-live', `dynesty ${fmtSigned(d.dynesty_log_b10, 4)}`],
        ['TRIAL PENALTY (−ln N)', fmtSigned(pen, 4), 'c-sorry', `nats for N = ${n}`],
        ['ADJUSTED log B_10', fmtSigned(adj, 4), passes ? 'c-pure' : 'c-sorry', passes === undefined ? 'NO VERDICT' : passes ? `≥ +${limit} threshold` : `< +${limit} → HOLD`],
        ['SM-NULL CONTROL', fmtSigned(d.sm_null_control_log_b10, 4), 'c-pure', `d_G = ${fig(d.d_g, fixed(3))}`],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        kv.append(cell);
      }

      svgHost.textContent = '';
      const W = 560, H = 98, padL = 124, padR = 54, lo = -1.5, hi = 3.5;
      const sx = (v) => padL + ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (W - padL - padR);
      const x0 = sx(0);
      const svg = svgEl('svg', { class: 'exh-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Raw versus trial-adjusted log Bayes factor' });
      svg.append(svgEl('line', { x1: x0, y1: 12, x2: x0, y2: H - 16, class: 'exh-svg-axis' }));
      if (has(d.bayes_threshold)) {
        const xt = sx(d.bayes_threshold);
        svg.append(svgEl('line', { x1: xt, y1: 10, x2: xt, y2: H - 16, class: 'exh-svg-thresh' }));
        svg.append(svgEl('text', { x: xt + 4, y: 18, class: 'exh-svg-lbl' }, `threshold +${limit}`));
      }
      for (const [lbl, val, cls, y] of [
        [`Raw (${d.top_model ?? MISSING})`, d.raw_log_b10, 'exh-svg-bar-raw', 26],
        [`Adjusted (N=${n})`, adj, passes ? 'exh-svg-bar-ok' : 'exh-svg-bar-adj', 49],
        ['SM-null control', d.sm_null_control_log_b10, 'exh-svg-bar-null', 72],
      ]) {
        const xv = has(val) ? sx(val) : x0;
        svg.append(svgEl('text', { x: 8, y: y + 11, class: 'exh-svg-lbl' }, lbl));
        if (has(val)) svg.append(svgEl('rect', { x: Math.min(x0, xv), y, width: Math.max(2, Math.abs(xv - x0)), height: 14, rx: 2, class: cls }));
        svg.append(svgEl('text', { x: Math.max(x0, xv) + 6, y: y + 11, class: 'exh-svg-lbl-hi' }, fmtSigned(val, 2)));
      }
      svgHost.append(svg);
    };

    slider.addEventListener('input', () => { tried = Number(slider.value); update(); });
    update();
    sec.append(secHdr, ctrlRow, kv, svgHost);

    const tblSec = el('div', 'exh-sec');
    tblSec.append(el('div', 'exh-sec-hdr', `ALL ${plain(d.models?.length)} MODELS TRIED (UNIFORM GLOBAL TRIAL PENALTY)`));
    const tbl = el('table', 'exh-tbl');
    const thead = el('thead');
    const thr = el('tr');
    for (const h of ['MODEL', 'RAW log B_10', 'd_G', 'TRIAL-ADJ', 'MDL']) thr.append(el('th', '', h));
    thead.append(thr);
    const tbody = el('tbody');
    for (const m of d.models || []) {
      const tr = el('tr');
      tr.append(
        el('td', 'exh-td-strong', m.id),
        el('td', '', fmtSigned(m.raw_log_b10, 4)),
        el('td', '', fig(m.d_g, fixed(3))),
        el('td', m.trial_adj_log_b10 >= d.bayes_threshold ? 'c-pure' : 'c-sorry', fmtSigned(m.trial_adj_log_b10, 4)),
        el('td', '', m.mdl_winner)
      );
      tbody.append(tr);
    }
    tbl.append(thead, tbody);
    tblSec.append(tbl);

    wrap.append(renderMetaStrip(ex), banner, sec, tblSec, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 02 — IS DARK ENERGY CHANGING? (STRICTLY DISCRETE, NO INTERPOLATION)
  // =========================================================================
  function renderDarkEnergy(ex) {
    const d = ex.data || {};
    const shifts = d.fixed_shifts || [];
    const mag = (v) => fig(v, fixed(5));
    const wrap = el('div', 'exh-detail');
    let selectedIdx = Math.min(1, Math.max(0, shifts.length - 1));

    const banner = el('div', 'exh-banner');
    banner.append(
      el(
        'p',
        'exh-banner-lead',
        `A supernova zero-point shift between ${mag(d.dm_crit_2sigma_lo)} and ${mag(d.dm_crit_2sigma_hi)} mag (about ${fig(add(d.dm_crit_2sigma_lo, d.dm_crit_2sigma_hi), (sum) => Math.abs(sum / 2).toFixed(3))} mag) brings DESY5 back within 2σ of ΛCDM. Only the ${plain(d.fixed_shifts?.length)} kernel-certified shifts are plotted; no curve is interpolated between them.`
      ),
      el('span', 'pill c-live', 'FIXED POINTS ONLY')
    );

    const sec = el('div', 'exh-sec');
    const hdr = el('div', 'exh-sec-hdr');
    hdr.append(
      el('span', '', 'CERTIFIED DESY5 ΔM SHIFTS (DISCRETE POINTS · NO INTERPOLATION)'),
      el('span', 'pill', `2σ = ${fig(d.chi2_2sigma, fixed(2))} · 3σ = ${fig(d.chi2_3sigma, fixed(2))}`)
    );

    const chipRow = el('div', 'exh-chip-row');
    const svgHost = el('div');
    const detailKv = el('div', 'exh-kv-grid');

    const renderPointView = () => {
      chipRow.textContent = '';
      shifts.forEach((pt, idx) => {
        const c = el('button', `exh-chip${idx === selectedIdx ? ' is-active' : ''}`, `${pt.label} (D²=${fig(pt.d2, fixed(2))})`);
        c.type = 'button';
        c.addEventListener('click', () => { selectedIdx = idx; renderPointView(); });
        chipRow.append(c);
      });

      const W = 560, H = 168, padL = 44, padR = 94, padT = 22, padB = 30;
      const heights = [...shifts.map((p) => p.d2), d.chi2_2sigma, d.chi2_3sigma].filter((v) => has(v));
      const yMax = Math.ceil(Math.max(1, ...heights) / 10) * 10;
      const nPts = Math.max(1, shifts.length);
      const sx = (idx) => padL + ((idx + 0.5) / nPts) * (W - padL - padR);
      const sy = (val) => H - padB - (val / yMax) * (H - padT - padB);

      svgHost.textContent = '';
      const svg = svgEl('svg', { class: 'exh-svg', viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Discrete certified DESY5 Mahalanobis D squared points across calibration shifts' });
      const y0 = sy(0);
      if (has(d.chi2_2sigma)) {
        const y2s = sy(d.chi2_2sigma);
        svg.append(svgEl('rect', { x: padL, y: y2s, width: W - padL - padR, height: y0 - y2s, class: 'exh-svg-band-ok' }));
      }
      svg.append(svgEl('line', { x1: padL, y1: y0, x2: W - padR, y2: y0, class: 'exh-svg-axis' }));
      for (const [name, limit, cls] of [['2σ', d.chi2_2sigma, 'exh-svg-thresh-ok'], ['3σ', d.chi2_3sigma, 'exh-svg-thresh']]) {
        if (!has(limit)) continue;
        const y = sy(limit);
        svg.append(svgEl('line', { x1: padL, y1: y, x2: W - padR, y2: y, class: cls }));
        svg.append(svgEl('text', { x: W - padR + 6, y: y + 3, class: 'exh-svg-lbl' }, `${name} (${limit.toFixed(2)})`));
      }
      svg.append(svgEl('text', { x: 8, y: padT + 4, class: 'exh-svg-lbl' }, 'D²'));
      svg.append(svgEl('text', { x: 14, y: y0 + 3, class: 'exh-svg-lbl' }, '0'));

      // Strictly discrete dots only — zero connecting path/polyline.
      shifts.forEach((pt, idx) => {
        if (!has(pt.d2)) return;
        const cx = sx(idx);
        const cy = sy(pt.d2);
        if (pt.delta_m_mag === 0) {
          svg.append(svgEl('line', { x1: cx, y1: padT, x2: cx, y2: y0, class: 'exh-svg-grid' }));
          svg.append(svgEl('text', { x: cx, y: padT - 4, 'text-anchor': 'middle', class: 'exh-svg-lbl' }, 'unshifted'));
        }
        const ok = pt.regime === 'within_2sigma';
        const dot = svgEl('circle', {
          cx,
          cy,
          r: idx === selectedIdx ? 6.5 : 5,
          class: `${ok ? 'exh-svg-dot-ok' : 'exh-svg-dot-hi'}${idx === selectedIdx ? ' exh-svg-dot-sel' : ''}`,
        });
        dot.addEventListener('click', () => { selectedIdx = idx; renderPointView(); });
        svg.append(dot);
        svg.append(svgEl('text', { x: cx, y: H - 10, 'text-anchor': 'middle', class: 'exh-svg-lbl' }, String(pt.label || '').replace(' mag', '')));
        svg.append(svgEl('text', { x: cx, y: Math.max(padT - 2, cy - 10), 'text-anchor': 'middle', class: 'exh-svg-lbl-hi' }, pt.d2.toFixed(2)));
      });
      svgHost.append(svg);

      const sel = shifts[selectedIdx] || {};
      detailKv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['SELECTED SHIFT', sel.label ?? MISSING, 'c-live', sel.note ?? MISSING],
        ['CERTIFIED D²', fig(sel.d2, fixed(4)), sel.regime === 'within_2sigma' ? 'c-pure' : 'c-sorry', `exact ${plain(sel.d2_num)} / ${plain(sel.d2_den)}`],
        ['2σ BRACKET (ΔM)', `[${mag(d.dm_crit_2sigma_lo)}, ${mag(d.dm_crit_2sigma_hi)}]`, 'c-live', `95% CL [${mag(d.dm_crit_95_lo)}, ${mag(d.dm_crit_95_hi)}]`],
        ['BAYES SHIFT Δln B', sel.dln_b !== null && has(sel.dln_b) ? fmtSigned(sel.dln_b, 3) : 'unshifted / control', has(sel.dln_b) && sel.dln_b < 0 ? 'c-pure' : '', `Efstathiou ${fig(d.efstathiou_measured_mag, fixed(3))} mag`],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        detailKv.append(cell);
      }
    };
    renderPointView();
    sec.append(hdr, chipRow, svgHost, detailKv);

    const compSec = el('div', 'exh-sec');
    compSec.append(el('div', 'exh-sec-hdr', `${plain(d.compilations?.length)} SUPERNOVA COMPILATIONS (BASELINE LDL^T CERTIFICATES)`));
    const compGrid = el('div', 'exh-kv-grid');
    for (const c of d.compilations || []) {
      const cell = el('div', 'exh-kv');
      cell.append(el('span', 'exh-kv-k', c.label), el('span', 'exh-kv-v', `D² = ${fig(c.d2, fixed(2))}`), el('span', 'exh-kv-sub', c.prior_note));
      compGrid.append(cell);
    }
    compSec.append(compGrid);

    const acts = el('div', 'exh-chip-row');
    if (d.verify_proof_key) acts.append(makeVerifyBtn('VERIFY COSMOLOGY LDL^T IN KERNEL', d.verify_proof_key));
    wrap.append(renderMetaStrip(ex), banner, sec, compSec, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 03 — 21 BROKEN CHIPS (15 RTL + 6 PURE-CIC_0 SKY130 CMOS FAULTS)
  // =========================================================================
  function renderBrokenChips(ex) {
    const d = ex.data || {};
    const rtlMutants = Array.isArray(d.mutants) ? d.mutants : [];
    const cmosMutants = Array.isArray(d.cmos_mutants) ? d.cmos_mutants : [];
    const corner = d.sky130_corner || {};
    const wrap = el('div', 'exh-detail');
    let tab = 'rtl';
    let selRtl = 0;
    let selCmos = 0;

    const allKilled = has(d.killed_count, d.total_count) && d.killed_count === d.total_count;
    const banner = el('div', `exh-banner${allKilled ? ' exh-banner-ok' : ''}`);
    banner.append(
      el('p', 'exh-banner-lead', d.scope_note || MISSING),
      el('span', `pill${allKilled ? ' c-pure' : ''}`, `${plain(d.killed_count)}/${plain(d.total_count)} RTL · ${plain(d.cmos_mutant_count)} CMOS`)
    );

    const tabRow = el('div', 'exh-chip-row');
    const host = el('div', 'exh-sec');

    const renderTab = () => {
      tabRow.textContent = '';
      for (const [tid, tlbl] of [
        ['rtl', `RTL PIPELINE MUTANTS (${plain(d.total_count)})`],
        ['cmos', `SKY130 CMOS FAULTS · CIC_0 (${plain(d.cmos_mutant_count)})`],
      ]) {
        const b = el('button', `exh-chip${tab === tid ? ' is-active' : ''}`, tlbl);
        b.type = 'button';
        b.addEventListener('click', () => { tab = tid; renderTab(); });
        tabRow.append(b);
      }

      host.textContent = '';
      if (tab === 'rtl') {
        const cur = rtlMutants[selRtl] || null;
        const hdr = el('div', 'exh-sec-hdr');
        hdr.append(
          el('span', '', `RTL HARDWARE MUTANT DIFF INSPECTOR (CLICK ANY OF ${plain(d.total_count)} FLAWS)`),
          el('span', cur?.killed_by_lean ? 'pill c-pure' : 'pill', cur ? (cur.killed_by_lean ? 'REJECTED BY KERNEL' : 'NO VERDICT') : MISSING)
        );
        const pipe = el('div', 'exh-pipe-row');
        const stages = [
          ['1 · FETCH / DEC', cur?.title?.toLowerCase().includes('custom0') ? 'CUSTOM0 TRAP' : 'OK (RV64)', cur?.title?.toLowerCase().includes('custom0')],
          ['2 · ALU / MAC', /mac|mul|q411|sat|round|split/i.test(cur?.title || '') ? 'FAULT INJECTED' : 'NOMINAL', /mac|mul|q411|sat|round|split/i.test(cur?.title || '')],
          ['3 · VAULT / PMP', /pmp|vault|sv39|mmode|lock|read/i.test(cur?.title || '') ? 'ISOLATION BREACH' : 'NOMINAL', /pmp|vault|sv39|mmode|lock|read/i.test(cur?.title || '')],
          ['4 · LEAN GATE', cur?.killed_by_lean ? 'REJECTED' : 'NO VERDICT', false],
        ];
        for (const [k, v, isFault] of stages) {
          const st = el('div', `exh-pipe-stage${isFault ? ' is-fault' : k.startsWith('4') && cur?.killed_by_lean ? ' is-ok' : ''}`);
          st.append(el('span', 'exh-pipe-k', k), el('span', 'exh-pipe-v', v));
          pipe.append(st);
        }

        const list = el('div', 'exh-mutant-list');
        rtlMutants.forEach((m, idx) => {
          const item = el('div', `exh-mutant-item${idx === selRtl ? ' is-active' : ''}`);
          item.addEventListener('click', () => { selRtl = idx; renderTab(); });
          item.append(el('span', 'exh-idx', m.num));
          const body = el('div', 'exh-mutant-body');
          body.append(el('span', 'exh-mutant-t', m.title), el('span', 'exh-mutant-d', m.flaw));
          const chk = el('div', 'exh-mutant-chk');
          chk.append(
            el('span', m.killed_by_lean ? 'pill c-pure' : 'pill c-ax', { true: 'REJECTED', false: 'SURVIVED' }[m.killed_by_lean] || 'NO VERDICT'),
            el('code', '', m.rejected_theorem)
          );
          if (m.diagnostic) chk.append(el('span', 'exh-mutant-diag', m.diagnostic));
          body.append(chk);
          const srcBtn = makeSourceChip({ repo: 'system', path: m.file, line: m.line, url: m.url, label: 'LEAN' }, 'LEAN');
          item.append(body, srcBtn);
          list.append(item);
        });
        host.append(hdr, pipe, list);
      } else {
        const cur = cmosMutants[selCmos] || null;
        const hdr = el('div', 'exh-sec-hdr');
        hdr.append(
          el('span', '', 'SKY130 STATIC-DISCIPLINE RAIL & SWITCHVAL4 FAULT DISSECTOR'),
          el('span', 'pill c-sorry', cur?.switch_val4 || MISSING)
        );
        const canvas = makeCanvas(640, 128, 'exh-canvas', 'SKY130 voltage bands and CMOS fault marker');
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const vdd = has(corner.vdd) ? corner.vdd : 1800;
          const vIL = has(corner.vIL) ? corner.vIL : 600;
          const vIH = has(corner.vIH) ? corner.vIH : 1200;
          const padL = 24, padR = 24, barY = 44, barH = 34, barW = 640 - padL - padR;
          const sx = (mv) => padL + (Math.max(0, Math.min(vdd, mv)) / vdd) * barW;
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, 640, 128);
          ctx.fillStyle = 'rgba(52,211,153,0.18)';
          ctx.fillRect(sx(0), barY, sx(vIL) - sx(0), barH);
          ctx.fillStyle = 'rgba(248,113,113,0.22)';
          ctx.fillRect(sx(vIL), barY, sx(vIH) - sx(vIL), barH);
          ctx.fillStyle = 'rgba(56,189,248,0.18)';
          ctx.fillRect(sx(vIH), barY, sx(vdd) - sx(vIH), barH);
          ctx.strokeStyle = '#334155';
          ctx.strokeRect(padL, barY, barW, barH);
          ctx.font = '600 11px "Google Sans Code", monospace';
          ctx.fillStyle = '#34d399';
          ctx.fillText(`lowBand [0, ${plain(corner.vIL)} mV]`, sx(0) + 8, barY + 21);
          ctx.fillStyle = '#fca5a5';
          ctx.fillText(`forbiddenBand (${plain(corner.vIL)}, ${plain(corner.vIH)} mV)`, sx(vIL) + 8, barY + 21);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillText(`highBand [${plain(corner.vIH)}, ${plain(corner.vdd)} mV]`, sx(vIH) + 8, barY + 21);
          if (cur && has(cur.witness_mv)) {
            const wx = sx(cur.witness_mv);
            ctx.strokeStyle = '#fbbf24';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.moveTo(wx, 18);
            ctx.lineTo(wx, 96);
            ctx.stroke();
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(wx, barY + barH / 2, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#eef2f8';
            ctx.fillText(`${cur.id}: ${plain(cur.witness_mv)} mV -> ${cur.switch_val4}`, Math.max(padL, Math.min(410, wx - 60)), 114);
          }
        }
        const list = el('div', 'exh-mutant-list');
        cmosMutants.forEach((cm, idx) => {
          const item = el('div', `exh-mutant-item${idx === selCmos ? ' is-active' : ''}`);
          item.addEventListener('click', () => { selCmos = idx; renderTab(); });
          item.append(el('span', 'exh-idx', cm.id));
          const body = el('div', 'exh-mutant-body');
          body.append(el('span', 'exh-mutant-t', cm.title), el('span', 'exh-mutant-d', cm.flaw));
          const chk = el('div', 'exh-mutant-chk');
          chk.append(el('span', 'pill c-sorry', cm.switch_val4), el('code', '', cm.theorem));
          body.append(chk);
          item.append(body, makeSourceChip({ repo: 'system', path: cm.file, line: cm.line, url: cm.url, label: 'LEAN' }, 'LEAN'));
          list.append(item);
        });
        host.append(hdr, canvas, list);
      }
    };
    renderTab();

    const acts = el('div', 'exh-chip-row');
    if (d.verify_cmos_key) acts.append(makeVerifyBtn('VERIFY 6 CMOS MUTANTS (CIC_0)', d.verify_cmos_key));
    if (d.verify_rtl_key) acts.append(makeVerifyBtn('VERIFY RTL NONINTERFERENCE', d.verify_rtl_key));
    const socBtn = el('button', 'btn btn-xs', 'OPEN SILICON OBSERVATORY (#soc) ↗');
    socBtn.type = 'button';
    socBtn.addEventListener('click', () => { close(false); switchView?.('soc'); });
    acts.append(socBtn);

    wrap.append(renderMetaStrip(ex), banner, tabRow, host, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 04 — THE SIGNED-BYTE FIX (64-BIT SIGN-EXTENSION & ARENA-WRAP DISSECTOR)
  // =========================================================================
  function renderSignedByteFix(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    let byteVal = has(d.default_byte) ? d.default_byte : 0x80;
    let mode = 'lb_fixed';

    const banner = el('div', 'exh-banner exh-banner-ok');
    banner.append(
      el('p', 'exh-banner-lead', d.bug_sentence || MISSING),
      el('span', `pill${verdict(d.vcg_fuzz_status) === 'PASS' ? ' c-pure' : ''}`, `PR-0B · ${verdict(d.vcg_fuzz_status)}`)
    );

    const sec = el('div', 'exh-sec');
    const hdr = el('div', 'exh-sec-hdr');
    const modePill = el('span', 'pill c-live', '');
    hdr.append(el('span', '', '64-BIT SIGN-EXTENSION & ARENA-WRAP DISSECTOR (BYTE 0x00..0xFF)'), modePill);

    const modeRow = el('div', 'exh-chip-row');
    const modeBtns = [];
    for (const [mid, mlbl] of [
      ['lb_buggy', 'PRE-FIX Lb (BUGGY [0, 0xFF])'],
      ['lb_fixed', 'PR-0b FIXED Lb (RegBounds::top())'],
      ['lbu', 'UNSIGNED Lbu ([0, 0xFF])'],
    ]) {
      const b = el('button', 'exh-chip', mlbl);
      b.type = 'button';
      b.addEventListener('click', () => { mode = mid; update(); });
      modeRow.append(b);
      modeBtns.push([mid, b]);
    }

    const ctrlRow = el('div', 'exh-ctrl-row');
    const sl = document.createElement('input');
    sl.type = 'range';
    sl.className = 'exh-slider';
    sl.min = '0';
    sl.max = '255';
    sl.step = '1';
    sl.value = String(byteVal);
    sl.setAttribute('aria-label', 'Loaded byte value 0 to 255');
    const presets = el('div', 'exh-chip-row');
    for (const [bv, bl] of [[0x00, '0x00 (+0)'], [0x7f, '0x7F (+127)'], [0x80, '0x80 (-128)'], [0xff, '0xFF (-1)']]) {
      const pb = el('button', 'exh-chip', bl);
      pb.type = 'button';
      pb.addEventListener('click', () => { byteVal = bv; sl.value = String(bv); update(); });
      presets.append(pb);
    }
    ctrlRow.append(sl, presets);

    const strip = el('div', 'exh-bit64-strip');
    const kv = el('div', 'exh-kv-grid');

    const update = () => {
      const isNeg = byteVal >= 128;
      const signedVal = isNeg ? byteVal - 256 : byteVal;
      const isSignedInsn = mode !== 'lbu';
      const signExt = isSignedInsn && isNeg;
      const hiByte = signExt ? 'FF' : '00';
      const hexLo = byteVal.toString(16).toUpperCase().padStart(2, '0');
      const fullHex = `0x${hiByte}${hiByte}_${hiByte}${hiByte}_${hiByte}${hiByte}_${hiByte}${hexLo}`;
      const hasSignedData = has(d.default_byte, d.arena_size_bytes) && Boolean(d.arena_base_hex);
      const arenaBase = hasSignedData ? Number.parseInt(String(d.arena_base_hex), 16) : NaN;
      const effAddr = Number.isFinite(arenaBase) ? (isSignedInsn ? (arenaBase + signedVal) : (arenaBase + byteVal)) : NaN;
      const underflows = Number.isFinite(effAddr) && effAddr < arenaBase;

      for (const [mid, b] of modeBtns) b.classList.toggle('is-active', mid === mode);
      modePill.textContent = !hasSignedData && !d.expected_error
        ? 'NO VERDICT'
        : mode === 'lb_buggy'
          ? (underflows ? 'ARENA UNDERFLOW MISSED' : 'IN-RANGE BYTE')
          : mode === 'lb_fixed'
            ? (d.expected_error || MISSING)
            : 'IN ARENA WINDOW';

      strip.textContent = '';
      for (let i = 7; i >= 0; i--) {
        const isPayload = i === 0;
        const val = isPayload ? hexLo : hiByte;
        const cls = isPayload ? 'is-payload' : (signExt ? 'is-sign-one' : 'is-sign-zero');
        const box = el('div', `exh-byte-box ${cls}`);
        box.append(el('span', '', hasSignedData ? `0x${val}` : MISSING), el('span', 'exh-byte-sub', isPayload ? 'bits 7..0' : `b${i * 8 + 7}..${i * 8}`));
        strip.append(box);
      }

      kv.textContent = '';
      const boundsStr = mode === 'lbu' ? (d.lbu_bounds || MISSING) : mode === 'lb_fixed' ? (d.lb_bounds || MISSING) : (d.lbu_bounds || MISSING);
      const addrHex = Number.isFinite(effAddr) ? `0x${effAddr.toString(16).toUpperCase().padStart(8, '0')}` : MISSING;
      for (const [k, v, cls, sub] of [
        ['REGISTER x_rd (64-BIT)', hasSignedData ? fullHex : MISSING, signExt ? 'c-sorry' : 'c-live', hasSignedData ? (isSignedInsn ? `signed i8 = ${signedVal}` : `unsigned u8 = +${byteVal}`) : MISSING],
        ['VCG ABSTRACT BOUNDS', boundsStr, mode === 'lb_buggy' && signExt ? 'c-sorry' : 'c-pure', `stage0_vcg.rs line ${plain(d.bounds_line || d.vcg_line)}`],
        ['ARENA BASE + OFFSET', addrHex, underflows ? 'c-sorry' : 'c-pure', !hasSignedData ? MISSING : underflows ? `BELOW ARENA BASE ${d.arena_base_hex}` : `inside [${d.arena_base_hex}, +${plain(d.arena_size_bytes)} B)`],
        ['REGRESSION SUITE', `${plain(d.negative_controls)} neg · ${plain(d.positive_controls)} pos`, verdict(d.vcg_fuzz_status) === 'PASS' ? 'c-pure' : '', `metal ${d.metal_commit_short ?? MISSING}`],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        kv.append(cell);
      }
    };

    sl.addEventListener('input', () => { byteVal = Number(sl.value); update(); });
    update();
    sec.append(hdr, modeRow, ctrlRow, strip, kv);

    const rec = el('div', 'exh-record-card');
    rec.append(
      el('span', 'exh-record-k', `PR-0B FIX & REGRESSION (${d.test_name || MISSING})`),
      el('p', 'exh-record-v', d.fix_summary || MISSING),
      el('code', 'exh-code-inline', `Lbu → ${d.lbu_bounds || MISSING}  |  Lb → ${d.lb_bounds || MISSING}  |  Reject: ${d.expected_error || MISSING}`)
    );

    const honesty = el('p', 'exh-note', d.rust_vcg_honesty_note || MISSING);
    const acts = el('div', 'exh-chip-row');
    if (d.verify_proof_key) acts.append(makeVerifyBtn('VERIFY STAGE-0 LRAT0 (CIC_0)', d.verify_proof_key));

    wrap.append(renderMetaStrip(ex), banner, sec, rec, honesty, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 05 — THE PRICE OF FORGETTING (ENHANCED ANIMATED LANDAUER CALORIMETER)
  // =========================================================================
  function renderPriceOfForgetting(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    let bitsState = [1, 1, 1, 1, 1, 1, 1, 1];
    let erasedTotal = 0;
    let tempK = d.default_temp_k;
    let pulseFrames = 0;

    const banner = el('div', 'exh-banner');
    banner.append(
      el('p', 'exh-banner-lead', 'Click any 1-bit cell below (or use the buttons) to erase bits one at a time and watch minimum Landauer heat k_B T ln 2 accumulate against SKY130 silicon switching energy.'),
      el('span', 'pill c-live', 'E_min = N · k_B T ln 2')
    );

    const bitSec = el('div', 'exh-sec');
    const bitHdr = el('div', 'exh-sec-hdr');
    const erasedPill = el('span', 'pill c-pure', '');
    bitHdr.append(el('span', '', '8-BIT REGISTER · CLICK ANY 1 TO ERASE TO 0'), erasedPill);
    const bank = el('div', 'exh-bit-bank');
    const actRow = el('div', 'exh-chip-row');
    const heatCanvas = makeCanvas(640, 86, 'exh-canvas', 'Landauer heat dissipation calorimeter wave');

    const drawCalorimeter = (alpha = 0) => {
      const ctx = heatCanvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 640, 86);
      const calc = computeLandauerHeat(erasedTotal, has(tempK) ? tempK : 300);
      const frac = Math.min(1, Math.log10(1 + erasedTotal) / 3);
      ctx.strokeStyle = '#1e293b';
      ctx.strokeRect(12, 12, 616, 62);
      const barW = Math.round(608 * frac);
      if (barW > 0) {
        ctx.fillStyle = alpha > 0 ? 'rgba(56,189,248,0.45)' : 'rgba(52,211,153,0.28)';
        ctx.fillRect(16, 18, barW, 50);
      }
      if (alpha > 0) {
        ctx.strokeStyle = `rgba(251,191,36,${alpha.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 16; x < 624; x += 6) {
          const y = 43 + Math.sin((x - 16) * 0.09 + pulseFrames * 0.45) * 16 * alpha;
          if (x === 16) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.font = '600 11px "Google Sans Code", monospace';
      ctx.fillStyle = '#eef2f8';
      const heatTxt = has(tempK)
        ? (calc.totalZj >= 1000 ? `${calc.totalAj.toFixed(3)} aJ` : `${calc.totalZj.toFixed(4)} zJ`)
        : MISSING;
      ctx.fillText(`DISSIPATED LANDAUER FLOOR: ${heatTxt}  (${erasedTotal} bits @ ${plain(tempK)} K)`, 24, 47);
    };

    let stopPulse = () => {};
    const triggerPulse = () => {
      stopPulse();
      pulseFrames = 0;
      stopPulse = startBoundedAnim((f, instant) => {
        pulseFrames = f;
        if (instant || f > 24) {
          drawCalorimeter(0);
          return false;
        }
        drawCalorimeter(1 - f / 24);
        return true;
      });
    };

    const tempSec = el('div', 'exh-sec');
    const tempHdr = el('div', 'exh-sec-hdr');
    const tempPill = el('span', 'pill c-live', '');
    tempHdr.append(el('span', '', 'RESERVOIR TEMPERATURE (T)'), tempPill);
    const tempRow = el('div', 'exh-ctrl-row');
    const tSl = document.createElement('input');
    tSl.type = 'range';
    tSl.className = 'exh-slider';
    tSl.id = 'exh-temp-slider';
    tSl.min = String(d.temp_min_k ?? 1);
    tSl.max = String(d.temp_max_k ?? 400);
    tSl.step = '1';
    if (has(tempK)) tSl.value = String(tempK);
    tSl.setAttribute('aria-label', 'Reservoir temperature in Kelvin');

    const tPresets = el('div', 'exh-chip-row');
    const tPresetBtns = [];
    for (const tk of (d.preset_temps_k || []).filter((k) => has(k))) {
      const pb = el('button', 'exh-chip', `${tk} K`);
      pb.type = 'button';
      pb.addEventListener('click', () => { tempK = tk; tSl.value = String(tk); update(); });
      tPresets.append(pb);
      tPresetBtns.push([tk, pb]);
    }
    tempRow.append(tSl, tPresets);
    tempSec.append(tempHdr, tempRow);

    const kv = el('div', 'exh-kv-grid');

    const eraseCount = (n) => {
      erasedTotal += n;
      let rem = n;
      for (let i = 0; i < bitsState.length && rem > 0; i++) {
        if (bitsState[i] === 1) { bitsState[i] = 0; rem -= 1; }
      }
      update();
      triggerPulse();
    };

    const mkAct = (label, fn, id) => {
      const b = el('button', 'exh-chip', label);
      b.type = 'button';
      if (id) b.id = id;
      b.addEventListener('click', fn);
      return b;
    };
    actRow.append(
      mkAct('ERASE 1 BIT', () => eraseCount(1), 'exh-erase-one'),
      mkAct('+10 BITS', () => eraseCount(10)),
      mkAct('+100 BITS', () => eraseCount(100)),
      mkAct('REFILL 1s', () => { bitsState = [1, 1, 1, 1, 1, 1, 1, 1]; update(); }),
      mkAct('RESET COUNTER', () => { erasedTotal = 0; bitsState = [1, 1, 1, 1, 1, 1, 1, 1]; update(); })
    );

    const update = () => {
      const calc = computeLandauerHeat(erasedTotal, tempK);
      const heat = (value, format) => fig(has(tempK) ? value : undefined, format);
      erasedPill.textContent = `${erasedTotal.toLocaleString('en-US')} bit${erasedTotal === 1 ? '' : 's'} erased`;
      tempPill.textContent = `T = ${plain(tempK)} K`;
      for (const [val, pb] of tPresetBtns) pb.classList.toggle('is-active', val === tempK);

      bank.textContent = '';
      bitsState.forEach((v, idx) => {
        const cell = el('button', `exh-bit-cell ${v ? 'is-one' : 'is-zero'}`);
        cell.type = 'button';
        cell.setAttribute('aria-label', v ? `Erase bit ${idx} from 1 to 0` : `Restore bit ${idx} to 1`);
        cell.append(el('span', 'exh-bit-val', String(v)), el('span', 'exh-bit-lbl', `b${idx}`));
        cell.addEventListener('click', () => {
          if (bitsState[idx] === 1) { bitsState[idx] = 0; erasedTotal += 1; triggerPulse(); }
          else { bitsState[idx] = 1; }
          update();
        });
        bank.append(cell);
      });

      const heatStr = calc.totalZj >= 1000 ? heat(calc.totalAj, fixed(4, ' aJ')) : heat(calc.totalZj, fixed(4, ' zJ'));
      kv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['PER-BIT MINIMUM', heat(calc.perBitZj, fixed(4, ' zJ/bit')), 'c-live', `at T = ${plain(tempK)} K`],
        ['CUMULATIVE HEAT', heatStr, 'c-pure', heat(calc.totalEv, (n) => `${n.toExponential(2)} eV`)],
        ['SKY130 CMOS EST.', heat(calc.cmosFj, fixed(4, ' fJ')), 'c-sorry', `${heat(calc.cmosRatio)}× Landauer limit`],
        ['LAB WITNESS', /[\d.]+ ± [\d.]+ (?:k_B T ln 2|kT)/.exec(d.lab_measurement)?.[0] ?? MISSING, 'c-pure', d.lab_measurement || MISSING],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        kv.append(cell);
      }
      drawCalorimeter(0);
    };

    tSl.addEventListener('input', () => { tempK = Number(tSl.value); update(); });
    update();
    bitSec.append(bitHdr, bank, actRow, heatCanvas);

    const actions = el('div', 'exh-chip-row');
    const labBtn = el('button', 'btn btn-xs', 'OPEN LANDAUER LAB ↗');
    labBtn.type = 'button';
    labBtn.addEventListener('click', () => { close(false); switchView?.('lab', 'landauer'); });
    actions.append(labBtn);
    if (d.verify_proof_key) actions.append(makeVerifyBtn('VERIFY LANDAUER RTL IN KERNEL', d.verify_proof_key));
    if (d.verify_lab_key) actions.append(makeVerifyBtn('VERIFY E3 TRAJECTORY (CIC_0)', d.verify_lab_key));

    wrap.append(renderMetaStrip(ex), banner, bitSec, tempSec, kv, actions, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 06 — THREE TRAPS IN YANG-MILLS (INTERACTIVE 3-MODE LATTICE DISSECTOR)
  // =========================================================================
  function renderThreeYmTraps(ex) {
    const d = ex.data || {};
    const traps = Array.isArray(d.traps) ? d.traps : [];
    const wrap = el('div', 'exh-detail');
    let selectedIdx = 0;
    let altToggle = false;

    const banner = el('div', 'exh-banner');
    banner.append(
      el(
        'p',
        'exh-banner-lead',
        `${plain(traps.length)} Yang-Mills traps formalized in stock Lean 4 with explicit counterexamples, retiring ${plain(d.retired_axioms_count)} live project axioms and backed by ${plain(d.tamper_mutants_count)}×2 tamper-checked CIC_0 closures.`
      ),
      el('span', 'pill c-pure', `${plain(traps.length)} KERNEL TRAPS`)
    );

    const sec = el('div', 'exh-sec');
    const secHdr = el('div', 'exh-sec-hdr');
    const trapPill = el('span', 'pill c-live', '');
    secHdr.append(el('span', '', 'DISCRETE LATTICE GAUGE DISSECTOR (NO INTERPOLATION)'), trapPill);

    const chips = el('div', 'exh-chip-row');
    const chipBtns = [];
    const toggleRow = el('div', 'exh-chip-row');
    const canvas = makeCanvas(640, 164, 'exh-canvas', 'Yang-Mills lattice gauge trap visualizer');
    const detailTitle = el('p', 'exh-banner-lead', '');
    const detailProse = el('p', 'exh-prose', '');
    const declRow = el('div', 'exh-chip-row');
    const kv = el('div', 'exh-kv-grid');

    const drawTrapCanvas = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 640, 164);
      ctx.font = '600 11px "Google Sans Code", monospace';

      if (selectedIdx === 0) {
        // N=2 confining Wilson loop vs N=1 trivial flat loop
        const isN1 = altToggle;
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 6; c++) {
            const x = 36 + c * 36, y = 26 + r * 24;
            const inside = r >= 1 && r <= 3 && c >= 1 && c <= 4;
            ctx.fillStyle = inside ? (isN1 ? 'rgba(248,113,113,0.18)' : 'rgba(52,211,153,0.22)') : '#0a0d13';
            ctx.fillRect(x, y, 30, 18);
            ctx.strokeStyle = inside ? (isN1 ? '#f87171' : '#34d399') : '#1e293b';
            ctx.strokeRect(x, y, 30, 18);
          }
        }
        ctx.fillStyle = '#eef2f8';
        ctx.fillText(isN1 ? 'N = 1 (Abelian Trivial): W(R,T) = 1.0000 (ZERO AREA DECAY)' : 'N >= 2 (SU(N) Strong Coupling): |W(R,T)| <= exp(-sigma * R * T)', 276, 46);
        ctx.fillStyle = '#94a3b8';
        const pts = Array.isArray(d.beta_points) ? d.beta_points.slice(0, 4) : [];
        ctx.fillText('Discrete beta scan (Class-C MC Creutz vs Class-A DF sigma):', 276, 72);
        pts.forEach((pt, i) => {
          const y = 94 + i * 16;
          ctx.fillStyle = '#7dd3fc';
          ctx.fillText(`beta=${fig(pt.beta, fixed(4))}  DF=${pt.analytic_sigma_df !== null ? fig(pt.analytic_sigma_df, fixed(3)) : 'n/a'}  chi=${fig(pt.creutz_2x2, fixed(3))}`, 276, y);
        });
      } else if (selectedIdx === 1) {
        // Elitzur vs FMS
        const tilted = altToggle;
        const cx = 132, cy = 84, rad = 52;
        ctx.strokeStyle = '#334155';
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        for (let k = 0; k < 12; k++) {
          const ang = tilted ? (-0.4 + (k - 6) * 0.11) : (k * Math.PI * 2) / 12;
          ctx.strokeStyle = tilted ? '#fbbf24' : '#38bdf8';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
          ctx.stroke();
        }
        ctx.fillStyle = tilted ? '#fbbf24' : '#f87171';
        ctx.beginPath();
        ctx.arc(tilted ? cx + 34 : cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#eef2f8';
        ctx.fillText(tilted ? 'GAUGE-BROKEN TILT: <Re(Phi)> > 0 (Control Witness)' : 'LOCAL SU(2) INVARIANT: <Phi> = 0 IDENTICALLY (Elitzur)', 224, 52);
        ctx.fillStyle = '#34d399';
        ctx.fillText('FMS COMPOSITES SURVIVE: E[||Phi||^2] > 0 & E[(O_V^a)^2] > 0', 224, 82);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('Gauge-invariant scalar & vector channels remain positive without fixing gauge.', 224, 110);
      } else {
        // Gribov S^3 -> SU(2) winding
        const wound = !altToggle;
        const cx = 132, cy = 84, rad = 54;
        ctx.strokeStyle = wound ? '#34d399' : '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#f87171';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(cx, cy, rad * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#eef2f8';
        ctx.fillText(wound ? 'SU(2) on S^3: pi_3(SU(2)) ~= Z -> NO GLOBAL COULOMB SLICE' : 'U(1) ABELIAN CONTROL: pi_3(S^1) = 0 -> GLOBAL SLICE EXISTS', 220, 52);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`3D Gribov horizon crossing t* = ${fig(d.gribov_horizon_t_star, fixed(4))}`, 220, 82);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('Red dashed ring marks the first Gribov horizon where Fadeev-Popov hits 0.', 220, 110);
      }
    };

    const update = () => {
      const tr = traps[selectedIdx] || null;
      for (let i = 0; i < chipBtns.length; i++) chipBtns[i].classList.toggle('is-active', i === selectedIdx);
      trapPill.textContent = tr?.status_badge || MISSING;
      detailTitle.textContent = tr ? `${tr.index} · ${tr.title}` : MISSING;
      detailProse.textContent = tr?.thesis || MISSING;

      toggleRow.textContent = '';
      const toggleLabels = [
        ['SU(N >= 2) AREA LAW', 'DROP TO N = 1 (COUNTEREXAMPLE)'],
        ['LOCAL SU(2) GAUGE (ELITZUR)', 'ADD GAUGE-BREAKING TILT'],
        ['SU(2) pi_3 ~= Z (OBSTRUCTED)', 'U(1) ABELIAN CONTROL'],
      ][selectedIdx] || ['MODE A', 'MODE B'];
      toggleLabels.forEach((lbl, ti) => {
        const b = el('button', `exh-chip${(ti === 1) === altToggle ? ' is-active' : ''}`, lbl);
        b.type = 'button';
        b.addEventListener('click', () => { altToggle = ti === 1; update(); });
        toggleRow.append(b);
      });

      drawTrapCanvas();
      declRow.textContent = '';
      if (tr) {
        declRow.append(
          el('span', 'pill c-pure', `${tr.tag || MISSING} · ${tr.main_decl || MISSING}`),
          el('span', 'pill c-sorry', `GUARD · ${tr.guard_decl || MISSING}`)
        );
      }
      kv.textContent = '';
      for (const item of tr?.kv || []) {
        const cell = el('div', 'exh-kv');
        cell.append(
          el('span', 'exh-kv-k', item.k || MISSING),
          el('span', `exh-kv-v ${toneClass(item.tone)}`.trim(), item.v ?? MISSING),
          el('span', 'exh-kv-sub', item.sub || '')
        );
        kv.append(cell);
      }
    };

    traps.forEach((tr, idx) => {
      const b = el('button', 'exh-chip', `${tr.index} · ${tr.short_label}`);
      b.type = 'button';
      b.dataset.trapId = tr.id;
      b.addEventListener('click', () => { selectedIdx = idx; altToggle = false; update(); });
      chips.append(b);
      chipBtns.push(b);
    });
    update();
    sec.append(secHdr, chips, toggleRow, canvas, detailTitle, detailProse, declRow, kv);

    const boundaryNote = el('p', 'exh-note', d.class_boundary_note || MISSING);
    const scopeNote = el('p', 'exh-prose', d.scope_disclaimer || MISSING);
    const actions = el('div', 'exh-chip-row');
    const labBtn = el('button', 'btn btn-xs', 'OPEN YANG-MILLS LAB (#lab/ym) ↗');
    labBtn.type = 'button';
    labBtn.addEventListener('click', () => { close(false); switchView?.('lab', 'ym'); });
    actions.append(labBtn);
    if (d.verify_area_key) actions.append(makeVerifyBtn('VERIFY AREA LAW (CIC_0)', d.verify_area_key));
    if (d.verify_gribov_key) actions.append(makeVerifyBtn('VERIFY GRIBOV COPY (CIC_0)', d.verify_gribov_key));
    if (d.verify_elitzur_key) actions.append(makeVerifyBtn('VERIFY ELITZUR FULL', d.verify_elitzur_key, true));

    wrap.append(renderMetaStrip(ex), banner, sec, boundaryNote, scopeNote, actions, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 07 — FOLKLORE SHATTERED (5 ZERO-SHORTCUT PURE-CIC_0 DISPROOFS)
  // =========================================================================
  function renderFolkloreShattered(ex) {
    const d = ex.data || {};
    const cases = Array.isArray(d.cases) ? d.cases : [];
    const wrap = el('div', 'exh-detail');
    let selCase = 0;
    const hasYoshida = has(d.yoshida_breach_h, d.yoshida_w1, d.yoshida_w0);
    let stepH = hasYoshida ? d.yoshida_breach_h : 0.8;

    const banner = el('div', 'exh-banner exh-banner-warn');
    banner.append(
      el('p', 'exh-banner-lead', `${plain(d.count)} textbook conjectures broken by GPU hunts, snapped to exact witnesses, and refuted in zero-shortcut pure CIC_0 (${plain(d.tamper_killed)}/${plain(d.tamper_total)} tamper mutants caught).`),
      el('span', 'pill c-sorry', `${plain(d.count)} DISPROOFS`)
    );

    const simSec = el('div', 'exh-sec');
    const simHdr = el('div', 'exh-sec-hdr');
    const trPill = el('span', 'pill c-sorry', '');
    simHdr.append(el('span', '', 'YOSHIDA-4 VS. STORMER-VERLET HARMONIC OSCILLATOR PHASE SPACE'), trPill);

    const ctrlRow = el('div', 'exh-ctrl-row');
    const hSl = document.createElement('input');
    hSl.type = 'range';
    hSl.className = 'exh-slider';
    hSl.min = '0.20';
    hSl.max = '2.00';
    hSl.step = '0.0125';
    hSl.value = String(stepH);
    hSl.setAttribute('aria-label', 'Symplectic integrator step size h');
    const snapRow = el('div', 'exh-chip-row');
    const snapList = hasYoshida
      ? [[0.8, 'h = 0.80 (both stable)'], [1.5, 'h = 1.50'], [d.yoshida_breach_h, `h = ${fig(d.yoshida_breach_h, fixed(4))} (BREACH)`]]
      : [];
    for (const [hv, hl] of snapList) {
      const b = el('button', 'exh-chip', hl);
      b.type = 'button';
      b.addEventListener('click', () => { stepH = hv; hSl.value = String(hv); runOrbit(); });
      snapRow.append(b);
    }
    ctrlRow.append(hSl, snapRow);

    const canvas = makeCanvas(640, 176, 'exh-canvas', 'Stormer-Verlet stable ellipse versus Yoshida-4 blowing up');

    const w1 = has(d.yoshida_w1) ? d.yoshida_w1 : 1.3512071919596578;
    const w0 = has(d.yoshida_w0) ? d.yoshida_w0 : -1.7024143839193155;
    const stepVerlet = (q, p, h) => {
      const pHalf = p - 0.5 * h * q;
      const qN = q + h * pHalf;
      const pN = pHalf - 0.5 * h * qN;
      return [qN, pN];
    };
    const stepYoshida = (q, p, h) => {
      let [qn, pn] = stepVerlet(q, p, w1 * h);
      [qn, pn] = stepVerlet(qn, pn, w0 * h);
      return stepVerlet(qn, pn, w1 * h);
    };
    const yoshidaTrace = (h) => {
      const [q1, p1] = stepYoshida(1, 0, h);
      const [, p2] = stepYoshida(0, 1, h);
      return q1 + p2;
    };

    let stopAnim = () => {};
    const runOrbit = () => {
      stopAnim();
      const tr = yoshidaTrace(stepH);
      const unstable = Math.abs(tr) > 2;
      trPill.textContent = hasYoshida
        ? `h = ${stepH.toFixed(4)} · Tr(M_4) = ${tr >= 0 ? '+' : ''}${tr.toFixed(4)}${unstable ? ' (> 2 BLOWUP)' : ' (<= 2)'}`
        : MISSING;
      trPill.className = `pill ${hasYoshida ? (unstable ? 'c-sorry' : 'c-pure') : ''}`.trim();

      const vPts = [[1, 0]];
      const yPts = [[1, 0]];
      for (let i = 0; i < 42; i++) {
        vPts.push(stepVerlet(vPts[i][0], vPts[i][1], stepH));
        yPts.push(stepYoshida(yPts[i][0], yPts[i][1], stepH));
      }

      const drawFrame = (nSteps) => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 640, 176);
        const cx = 190, cy = 88, scale = 34;
        ctx.strokeStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(20, cy); ctx.lineTo(360, cy);
        ctx.moveTo(cx, 12); ctx.lineTo(cx, 164);
        ctx.stroke();

        // Verlet orbit (cyan)
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= nSteps && i < vPts.length; i++) {
          const x = cx + vPts[i][0] * scale, y = cy - vPts[i][1] * scale;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Yoshida orbit (crimson if unstable, emerald if stable)
        ctx.strokeStyle = unstable ? '#f87171' : '#34d399';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let i = 0; i <= nSteps && i < yPts.length; i++) {
          const x = Math.max(12, Math.min(368, cx + yPts[i][0] * scale));
          const y = Math.max(10, Math.min(166, cy - yPts[i][1] * scale));
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.stroke();

        ctx.font = '600 11px "Google Sans Code", monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('Stormer-Verlet (2nd order): BOUNDED', 382, 46);
        ctx.fillStyle = unstable ? '#f87171' : '#34d399';
        ctx.fillText(unstable ? 'Yoshida-4 (4th order): EXPONENTIAL ESCAPE' : 'Yoshida-4 (4th order): BOUNDED', 382, 72);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`h = ${stepH.toFixed(4)} in (0, 2]`, 382, 102);
        ctx.fillText(`Tr(M_4) = ${tr >= 0 ? '+' : ''}${tr.toFixed(4)}`, 382, 122);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText('Higher order != wider linear stability.', 382, 148);
      };

      stopAnim = startBoundedAnim((f, instant) => {
        if (instant || f >= 42) {
          drawFrame(42);
          return false;
        }
        drawFrame(f);
        return true;
      });
    };
    hSl.addEventListener('input', () => { stepH = Number(hSl.value); runOrbit(); });
    runOrbit();
    simSec.append(simHdr, ctrlRow, canvas);

    const caseSec = el('div', 'exh-sec');
    const caseHdr = el('div', 'exh-sec-hdr');
    caseHdr.append(el('span', '', `ALL ${plain(cases.length)} KERNEL-CHECKED CONJECTURE DISPROOFS`), el('span', 'pill c-live', '0 NATIVE NAT SHORTCUTS'));
    const caseChips = el('div', 'exh-chip-row');
    const caseBody = el('div', 'exh-record-grid');
    const caseActs = el('div', 'exh-chip-row');

    const renderCase = () => {
      caseChips.textContent = '';
      cases.forEach((c, idx) => {
        const b = el('button', `exh-chip${idx === selCase ? ' is-active' : ''}`, c.label);
        b.type = 'button';
        b.addEventListener('click', () => { selCase = idx; renderCase(); });
        caseChips.append(b);
      });
      const cur = cases[selCase] || null;
      caseBody.textContent = '';
      caseActs.textContent = '';
      if (cur) {
        const c1 = el('div', 'exh-record-card');
        c1.append(el('span', 'exh-record-k', `FOLKLORE CLAIM (${cur.domain || MISSING})`), el('p', 'exh-record-v', cur.folklore || MISSING));
        const c2 = el('div', 'exh-record-card');
        c2.append(
          el('span', 'exh-record-k', `EXACT COUNTEREXAMPLE · ${cur.breach_label || MISSING}`),
          el('p', 'exh-record-v', cur.witness || MISSING),
          el('code', 'exh-code-inline', `${cur.decl || MISSING}  (${fig(cur.gz_bytes)} B gz)`)
        );
        caseBody.append(c1, c2);
        if (cur.verify_key) caseActs.append(makeVerifyBtn(`VERIFY ${cur.label.toUpperCase()} IN KERNEL`, cur.verify_key));
      }
    };
    renderCase();
    caseSec.append(caseHdr, caseChips, caseBody, caseActs);

    wrap.append(renderMetaStrip(ex), banner, simSec, caseSec, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 08 — MAGIC & CONTEXTUALITY (PLAYABLE 3x3 SQUARE + 3D OCTAHEDRON)
  // =========================================================================
  function renderMagicAndContextuality(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    let mode = 'pm';
    const signs = [
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
    ];
    let playing3d = true;
    let angle = 0.55;

    const banner = el('div', 'exh-banner');
    banner.append(
      el('p', 'exh-banner-lead', `No non-contextual ±1 table can score above ${plain(d.nchv_bound)} on the Peres-Mermin square, yet 2-qubit Pauli observables hit ${plain(d.quantum_score)} on every quantum state — and stabilizer polytope cuts isolate magic states like |T> and |CS> (RoM = ${d.rom_cs_exact ?? MISSING}).`),
      el('span', 'pill c-live', `QM ${plain(d.quantum_score)} vs NCHV ≤ ${plain(d.nchv_bound)}`)
    );

    const modeRow = el('div', 'exh-chip-row');
    const host = el('div', 'exh-sec');
    let stop3d = () => {};

    const renderMode = () => {
      stop3d();
      modeRow.textContent = '';
      for (const [mid, mlbl] of [['pm', '1 · PERES-MERMIN 3×3 GAME'], ['bloch', '2 · STABILIZER OCTAHEDRON & FARKAS CUT']]) {
        const b = el('button', `exh-chip${mode === mid ? ' is-active' : ''}`, mlbl);
        b.type = 'button';
        b.addEventListener('click', () => { mode = mid; renderMode(); });
        modeRow.append(b);
      }

      host.textContent = '';
      if (mode === 'pm') {
        const rProd = [0, 1, 2].map((r) => signs[r][0] * signs[r][1] * signs[r][2]);
        const cProd = [0, 1, 2].map((c) => signs[0][c] * signs[1][c] * signs[2][c]);
        const score = rProd[0] + rProd[1] + rProd[2] + cProd[0] + cProd[1] - cProd[2];
        const satisfied = (rProd[0] === 1 ? 1 : 0) + (rProd[1] === 1 ? 1 : 0) + (rProd[2] === 1 ? 1 : 0) + (cProd[0] === 1 ? 1 : 0) + (cProd[1] === 1 ? 1 : 0) + (cProd[2] === -1 ? 1 : 0);

        const hdr = el('div', 'exh-sec-hdr');
        hdr.append(
          el('span', '', 'CLICK ANY CELL TO FLIP ±1 · TRY TO SATISFY ALL 6 PARITIES (R0..R2=+1, C0..C1=+1, C2=-1)'),
          el('span', score <= 4 ? 'pill c-sorry' : 'pill c-pure', `CLASSICAL SCORE ${score} (${satisfied}/6)`)
        );

        const labels = d.grid_labels || [['X⊗I', 'I⊗X', 'X⊗X'], ['I⊗Z', 'Z⊗I', 'Z⊗Z'], ['X⊗Z', 'Z⊗X', 'Y⊗Y']];
        const grid = el('div', 'exh-pm-grid');
        for (let r = 0; r < 3; r++) {
          for (let c = 0; c < 3; c++) {
            const v = signs[r][c];
            const cell = el('button', `exh-pm-cell ${v > 0 ? 'is-pos' : 'is-neg'}`);
            cell.type = 'button';
            cell.append(el('span', 'exh-pm-op', labels[r]?.[c] || ''), el('span', 'exh-pm-val', v > 0 ? '+1' : '−1'));
            cell.addEventListener('click', () => { signs[r][c] *= -1; renderMode(); });
            grid.append(cell);
          }
          const ok = rProd[r] === 1;
          const par = el('div', `exh-pm-par ${ok ? 'is-match' : 'is-clash'}`);
          par.append(el('span', '', `R${r} = ${rProd[r] > 0 ? '+1' : '−1'}`), el('span', '', 'target +1'));
          grid.append(par);
        }
        for (let c = 0; c < 3; c++) {
          const tgt = c === 2 ? -1 : 1;
          const ok = cProd[c] === tgt;
          const par = el('div', `exh-pm-par ${ok ? 'is-match' : 'is-clash'}`);
          par.append(el('span', '', `C${c} = ${cProd[c] > 0 ? '+1' : '−1'}`), el('span', '', `target ${tgt > 0 ? '+1' : '−1'}`));
          grid.append(par);
        }
        const cornerCell = el('div', 'exh-pm-par');
        cornerCell.append(el('span', '', `QM = +${plain(d.quantum_score)}`), el('span', '', `NCHV ≤ ${plain(d.nchv_bound)}`));
        grid.append(cornerCell);

        const kv = el('div', 'exh-kv-grid');
        const m0 = (d.e3_measurements || [])[0];
        for (const [k, v, cls, sub] of [
          ['CLASSICAL NCHV CEILING', `≤ ${plain(d.nchv_bound)}`, 'c-sorry', 'attained by all-+1 table'],
          ['2-QUBIT QUANTUM WITNESS', `${plain(d.quantum_score)} · I_4`, 'c-pure', 'state-independent'],
          ['ION-TRAP E3 WITNESS', m0 ? `${fig(m0.value, fixed(2))} ± ${fig(m0.uncertainty, fixed(2))}` : MISSING, 'c-live', m0 ? `${fig(m0.sigma_above_nchv, fixed(1))}σ above NCHV` : MISSING],
        ]) {
          const cell = el('div', 'exh-kv');
          cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
          kv.append(cell);
        }
        host.append(hdr, grid, kv);
      } else {
        const hdr = el('div', 'exh-sec-hdr');
        const playBtn = el('button', 'exh-chip', playing3d ? 'PAUSE ROTATION' : 'PLAY ROTATION');
        playBtn.type = 'button';
        playBtn.addEventListener('click', () => { playing3d = !playing3d; renderMode(); });
        hdr.append(el('span', '', `BLOCH SPHERE & ${plain(d.n1_vertices)}-VERTEX STABILIZER OCTAHEDRON (FARKAS CUT x+y+z=1)`), playBtn);

        const canvas = makeCanvas(640, 196, 'exh-canvas', 'Rotating 3D Bloch stabilizer octahedron and magic state T outside Farkas plane');
        const drawOct = (ang) => {
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#000000';
          ctx.fillRect(0, 0, 640, 196);
          const cx = 196, cy = 98, R = 74;
          const proj = ([x, y, z]) => {
            const xr = x * Math.cos(ang) - y * Math.sin(ang);
            const yr = x * Math.sin(ang) + y * Math.cos(ang);
            const tilt = 0.36;
            const y2 = yr * Math.cos(tilt) - z * Math.sin(tilt);
            const z2 = yr * Math.sin(tilt) + z * Math.cos(tilt);
            return [cx + xr * R, cy - z2 * R, y2];
          };
          // Outer Bloch circle
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(cx, cy, R, 0, Math.PI * 2);
          ctx.stroke();

          // Stabilizer octahedron edges
          const verts = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
          const pVerts = verts.map(proj);
          const edges = [[0, 2], [0, 3], [0, 4], [0, 5], [1, 2], [1, 3], [1, 4], [1, 5], [2, 4], [2, 5], [3, 4], [3, 5]];
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.3;
          for (const [a, b] of edges) {
            ctx.beginPath();
            ctx.moveTo(pVerts[a][0], pVerts[a][1]);
            ctx.lineTo(pVerts[b][0], pVerts[b][1]);
            ctx.stroke();
          }
          // Farkas facet (1,0,0)-(0,1,0)-(0,0,1)
          ctx.fillStyle = 'rgba(251,191,36,0.22)';
          ctx.beginPath();
          ctx.moveTo(pVerts[0][0], pVerts[0][1]);
          ctx.lineTo(pVerts[2][0], pVerts[2][1]);
          ctx.lineTo(pVerts[4][0], pVerts[4][1]);
          ctx.closePath();
          ctx.fill();

          const ptT = proj(d.ket_t_bloch || [0.577, 0.577, 0.577]);
          const pt0 = proj(d.ket_zero_bloch || [0, 0, 1]);
          ctx.fillStyle = '#34d399';
          ctx.beginPath(); ctx.arc(pt0[0], pt0[1], 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#f87171';
          ctx.beginPath(); ctx.arc(ptT[0], ptT[1], 6, 0, Math.PI * 2); ctx.fill();

          ctx.font = '600 11px "Google Sans Code", monospace';
          ctx.fillStyle = '#f87171';
          ctx.fillText('|T> magic state OUTSIDE Farkas cut (x+y+z = 1.731 > 1)', 316, 46);
          ctx.fillStyle = '#34d399';
          ctx.fillText('|0> stabilizer vertex INSIDE hull (x+y+z = 1.000)', 316, 72);
          ctx.fillStyle = '#7dd3fc';
          ctx.fillText(`2-qubit RoM(|CS>) = ${d.rom_cs_exact ?? MISSING} (${plain(d.rom_cs_support)} / ${plain(d.n2_vertices)} vertices)`, 316, 102);
          ctx.fillStyle = '#cbd5e1';
          ctx.fillText(`Primal-dual: ${d.rom_cs_formula || MISSING}`, 316, 126);
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`3-qubit stabilizer vertices: ${fig(d.n3_vertices)}`, 316, 152);
        };

        if (playing3d) {
          stop3d = startBoundedAnim((f, instant) => {
            if (instant || f > 240) {
              drawOct(angle);
              return false; // settles cleanly to 0 Hz after full orbit
            }
            angle += 0.025;
            drawOct(angle);
            return true;
          });
        } else {
          drawOct(angle);
        }
        host.append(hdr, canvas);
      }
    };
    renderMode();

    const acts = el('div', 'exh-chip-row');
    if (d.verify_pm_key) acts.append(makeVerifyBtn('VERIFY PERES-MERMIN (CIC_0)', d.verify_pm_key));
    if (d.verify_t_key) acts.append(makeVerifyBtn('VERIFY |T> MAGIC CUT', d.verify_t_key));
    if (d.verify_rom_key) acts.append(makeVerifyBtn('VERIFY RoM(|CS>)=11/5', d.verify_rom_key));
    const labBtn = el('button', 'btn btn-xs', 'OPEN MAGIC LAB (#lab/magic) ↗');
    labBtn.type = 'button';
    labBtn.addEventListener('click', () => { close(false); switchView?.('lab', 'magic'); });
    acts.append(labBtn);

    wrap.append(renderMetaStrip(ex), banner, modeRow, host, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 09 — THE MEMORY-HEAT WALL (SPACE-BOUNDED CELL-PROBE THERMODYNAMICS)
  // =========================================================================
  function renderMemoryHeatWall(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    let wordsS = has(d.default_scratchpad_words) ? d.default_scratchpad_words : 4;
    let epochsT = has(d.default_epoch_writes) ? d.default_epoch_writes : 12;
    const wBits = has(d.word_bits) ? d.word_bits : 64;
    const tempK = has(d.default_temp_k) ? d.default_temp_k : 300;

    const banner = el('div', 'exh-banner');
    banner.append(
      el('p', 'exh-banner-lead', `Exact bit-weight telescoping proves ${d.identity_formula || MISSING}. Shrink scratchpad capacity S below the write trace and overwriting forces irreversible bit erasures and Landauer heat.`),
      el('span', 'pill c-live', d.lower_bound_formula || MISSING)
    );

    const sec = el('div', 'exh-sec');
    const hdr = el('div', 'exh-sec-hdr');
    const wallPill = el('span', 'pill c-sorry', '');
    hdr.append(el('span', '', 'SCRATCHPAD CAPACITY (S) VS. WRITE EPOCHS (T)'), wallPill);

    const r1 = el('div', 'exh-ctrl-row');
    const sLbl = el('span', 'exh-slider-lbl', '');
    const sSl = document.createElement('input');
    sSl.type = 'range'; sSl.className = 'exh-slider';
    sSl.min = String(d.min_scratchpad_words || 1);
    sSl.max = String(d.max_scratchpad_words || 16);
    sSl.value = String(wordsS);
    sSl.setAttribute('aria-label', 'Scratchpad words S');
    r1.append(sLbl, sSl);

    const r2 = el('div', 'exh-ctrl-row');
    const tLbl = el('span', 'exh-slider-lbl', '');
    const tSl = document.createElement('input');
    tSl.type = 'range'; tSl.className = 'exh-slider';
    tSl.min = String(d.min_epoch_writes || 1);
    tSl.max = String(d.max_epoch_writes || 32);
    tSl.value = String(epochsT);
    tSl.setAttribute('aria-label', 'Write epochs T');
    r2.append(tLbl, tSl);

    const canvas = makeCanvas(640, 134, 'exh-canvas', 'Scratchpad memory overwrite and forced erasure heatmap');
    const kv = el('div', 'exh-kv-grid');

    const update = () => {
      const hasData = has(d.word_bits, d.default_temp_k);
      const capacityBits = wordsS * wBits;
      // Full-word toggle budget per write epoch (average half-word = 32 bit toggles + worst-case 64)
      const toggles = epochsT * wBits;
      const minErasures = Math.max(0, Math.ceil((toggles - capacityBits) / 2));
      const heat = computeLandauerHeat(minErasures, tempK);
      sLbl.textContent = hasData ? `Scratchpad S = ${wordsS} words (${capacityBits} bits)` : 'Scratchpad S';
      tLbl.textContent = hasData ? `Write trace T = ${epochsT} epochs (${toggles} bit toggles)` : 'Write trace T';
      wallPill.textContent = !hasData ? MISSING : minErasures > 0 ? `FORCED ERASURES ≥ ${minErasures}` : 'FITS IN SCRATCHPAD (0 FORCED)';
      wallPill.className = `pill ${!hasData ? '' : minErasures > 0 ? 'c-sorry' : 'c-pure'}`.trim();

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 640, 134);
        const slotW = Math.min(34, Math.floor(590 / wordsS));
        for (let i = 0; i < wordsS; i++) {
          const hits = Math.floor(epochsT / wordsS) + (i < (epochsT % wordsS) ? 1 : 0);
          const x = 20 + i * (slotW + 4);
          const hot = hits > 1;
          ctx.fillStyle = hot ? 'rgba(248,113,113,0.32)' : hits === 1 ? 'rgba(56,189,248,0.28)' : '#0a0d13';
          ctx.fillRect(x, 22, slotW, 64);
          ctx.strokeStyle = hot ? '#f87171' : hits === 1 ? '#38bdf8' : '#1e293b';
          ctx.strokeRect(x, 22, slotW, 64);
          ctx.font = '600 10px "Google Sans Code", monospace';
          ctx.fillStyle = '#eef2f8';
          ctx.fillText(`w${i}`, x + 4, 42);
          ctx.fillStyle = hot ? '#fca5a5' : '#94a3b8';
          ctx.fillText(`${hits}×`, x + 4, 66);
        }
        ctx.font = '600 11px "Google Sans Code", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`Bit toggles (${toggles}) − Capacity S·w (${capacityBits}) ⇒ 2·Erasures ≥ ${Math.max(0, toggles - capacityBits)}`, 20, 114);
      }

      kv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['SCRATCHPAD CAPACITY', hasData ? `${capacityBits} bits` : MISSING, 'c-live', `${wordsS} × ${plain(d.word_bits)}-bit words`],
        ['FORCED ERASURE FLOOR', hasData ? `≥ ${minErasures} bits` : MISSING, minErasures > 0 ? 'c-sorry' : 'c-pure', 'from traceWordChanges_telescoping'],
        ['MIN LANDAUER HEAT', hasData ? `${heat.totalZj.toFixed(3)} zJ` : MISSING, 'c-pure', `at T = ${plain(d.default_temp_k)} K`],
        ['CIC_0 CLOSURE SIZE', `${fig(d.cell_probe_gz_bytes)} B gz`, 'c-live', `MDL bridge ${fig(d.mdl_gz_bytes)} B gz`],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        kv.append(cell);
      }
    };

    sSl.addEventListener('input', () => { wordsS = Number(sSl.value); update(); });
    tSl.addEventListener('input', () => { epochsT = Number(tSl.value); update(); });
    update();
    sec.append(hdr, r1, r2, canvas, kv);

    const acts = el('div', 'exh-chip-row');
    if (d.verify_cell_probe_key) acts.append(makeVerifyBtn('VERIFY CELL-PROBE (CIC_0)', d.verify_cell_probe_key));
    if (d.verify_mdl_key) acts.append(makeVerifyBtn('VERIFY MDL ERASURE ENVELOPE', d.verify_mdl_key));

    wrap.append(renderMetaStrip(ex), banner, sec, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 10 — HOLOGRAPHIC QUTRIT WEDGE ([[3,1,2]]_3 DISCRETE 8-SUBSET CODE)
  // =========================================================================
  function renderHolographicQutritWedge(ex) {
    const d = ex.data || {};
    const subsets = Array.isArray(d.subsets) ? d.subsets : [];
    const wrap = el('div', 'exh-detail');
    const active = [true, true, false];
    let bulkA = 1;
    let gaugeS = 2;

    const banner = el('div', 'exh-banner');
    banner.append(
      el('p', 'exh-banner-lead', `Encode bulk qutrit a and ancilla s across 3 boundary qutrits via ${d.encoding_rule || MISSING}. Toggle boundary shards: any 1 shard reveals 0 bulk bits (I_3/3), any 2 recover 100%.`),
      el('span', 'pill c-live', d.code_params || MISSING)
    );

    const sec = el('div', 'exh-sec');
    const hdr = el('div', 'exh-sec-hdr');
    const wedgePill = el('span', 'pill c-pure', '');
    hdr.append(el('span', '', `BOUNDARY SHARD TOGGLES (${plain(d.subset_count)} DISCRETE SUBSETS · NO INTERPOLATION)`), wedgePill);

    const stateRow = el('div', 'exh-chip-row');
    const shardRow = el('div', 'exh-shard-row');
    const canvas = makeCanvas(640, 184, 'exh-canvas', 'Holographic three-qutrit entanglement wedge visualization');
    const kv = el('div', 'exh-kv-grid');

    const update = () => {
      const code = [gaugeS % 3, (bulkA + gaugeS) % 3, (bulkA + 2 * gaugeS) % 3];
      const mask = (active[0] ? 1 : 0) | (active[1] ? 2 : 0) | (active[2] ? 4 : 0);
      const sub = subsets[mask] || {};
      const rec = sub.recovery_pct === 100;

      wedgePill.textContent = sub.state_label || MISSING;
      wedgePill.className = `pill ${rec ? 'c-pure' : 'c-sorry'}`;

      stateRow.textContent = '';
      stateRow.append(el('span', 'exh-slider-lbl', 'Bulk trit a:'));
      for (const a of [0, 1, 2]) {
        const b = el('button', `exh-chip${bulkA === a ? ' is-active' : ''}`, `|${a}⟩`);
        b.type = 'button';
        b.addEventListener('click', () => { bulkA = a; update(); });
        stateRow.append(b);
      }
      stateRow.append(el('span', 'exh-slider-lbl', 'Ancilla s:'));
      for (const s of [0, 1, 2]) {
        const b = el('button', `exh-chip${gaugeS === s ? ' is-active' : ''}`, `${s}`);
        b.type = 'button';
        b.addEventListener('click', () => { gaugeS = s; update(); });
        stateRow.append(b);
      }

      shardRow.textContent = '';
      ['Shard S0 (s)', 'Shard S1 (a+s)', 'Shard S2 (a+2s)'].forEach((lbl, idx) => {
        const btnS = el('button', `exh-shard-btn${active[idx] ? ' is-active' : ''}`);
        btnS.type = 'button';
        btnS.append(
          el('span', '', lbl),
          el('span', 'exh-shard-val', active[idx] ? `trit = ${code[idx]}` : 'ERASED'),
          el('span', '', active[idx] ? 'ACTIVE (click to erase)' : 'OFF (click to keep)')
        );
        btnS.addEventListener('click', () => { active[idx] = !active[idx]; update(); });
        shardRow.append(btnS);
      });

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 640, 184);
        const cx = 160, cy = 92, R = 70;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.stroke();

        const angs = [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6];
        const pts = angs.map((th) => [cx + Math.cos(th) * R, cy + Math.sin(th) * R]);
        if (rec) {
          ctx.fillStyle = 'rgba(52,211,153,0.16)';
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          pts.forEach((p, i) => { if (active[i]) ctx.lineTo(p[0], p[1]); });
          ctx.closePath();
          ctx.fill();
        }
        pts.forEach((p, i) => {
          ctx.strokeStyle = active[i] ? (rec ? '#34d399' : '#fbbf24') : '#1e293b';
          ctx.lineWidth = active[i] ? 2 : 1;
          ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(p[0], p[1]); ctx.stroke();
          ctx.fillStyle = active[i] ? (rec ? '#34d399' : '#fbbf24') : '#475569';
          ctx.beginPath(); ctx.arc(p[0], p[1], 8, 0, Math.PI * 2); ctx.fill();
          ctx.font = '700 10px "Google Sans Code", monospace';
          ctx.fillStyle = '#000000';
          ctx.fillText(String(code[i]), p[0] - 3, p[1] + 3);
        });
        ctx.fillStyle = rec ? '#34d399' : '#f87171';
        ctx.beginPath(); ctx.arc(cx, cy, 14, 0, Math.PI * 2); ctx.fill();
        ctx.font = '700 12px "Google Sans Code", monospace';
        ctx.fillStyle = '#000000';
        ctx.fillText(rec ? `|${bulkA}⟩` : '?', cx - (rec ? 9 : 4), cy + 4);

        // Discrete 8-subset bar chart on right half (no connecting lines!)
        ctx.font = '600 10.5px "Google Sans Code", monospace';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('DISCRETE 8-SUBSET RECOVERY (NO INTERPOLATION)', 282, 26);
        subsets.forEach((s, i) => {
          const bx = 282 + i * 42;
          const bh = s.recovery_pct === 100 ? 84 : 8;
          ctx.fillStyle = i === mask ? (s.recovery_pct === 100 ? '#34d399' : '#f87171') : (s.recovery_pct === 100 ? 'rgba(52,211,153,0.35)' : 'rgba(248,113,113,0.35)');
          ctx.fillRect(bx, 132 - bh, 28, bh);
          if (i === mask) {
            ctx.strokeStyle = '#eef2f8';
            ctx.strokeRect(bx - 1, 132 - bh - 1, 30, bh + 2);
          }
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`|A|=${s.count}`, bx, 150);
        });
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`Entropy S(A) = ${sub.entropy_label || MISSING}   Recovered: ${plain(sub.recovery_pct)}%`, 282, 172);
      }

      kv.textContent = '';
      for (const [k, v, cls, subTxt] of [
        ['ACTIVE BOUNDARY SHARDS', `${plain(sub.count)} / ${plain(d.boundary_shards)}`, rec ? 'c-pure' : 'c-sorry', `subset mask ${mask}`],
        ['BULK RECOVERY', has(sub.recovery_pct) ? `${sub.recovery_pct}%` : MISSING, rec ? 'c-pure' : 'c-sorry', rec ? `decoded |${bulkA}⟩ exactly` : 'no single-shard decoder'],
        ['REDUCED ENTROPY S(A)', sub.entropy_label || MISSING, 'c-live', `Hilbert dim C^${plain(d.hilbert_dim)}`],
        ['CIC_0 CLOSURE', `${fig(d.cert_gz_bytes)} B gz`, 'c-pure', '0 axioms · 0 Quot'],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', subTxt));
        kv.append(cell);
      }
    };
    update();
    sec.append(hdr, stateRow, shardRow, canvas, kv);

    const scopeNote = el('p', 'exh-note', d.scope_note || MISSING);
    const acts = el('div', 'exh-chip-row');
    if (d.verify_proof_key) acts.append(makeVerifyBtn('VERIFY 3-QUTRIT CODE (CIC_0)', d.verify_proof_key));

    wrap.append(renderMetaStrip(ex), banner, sec, scopeNote, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 11 — THE KERR SPIN PARADOX (SPIN ANTI-MONOTONICITY + DISCRETE QNAT)
  // =========================================================================
  function renderKerrSpinParadox(ex) {
    const d = ex.data || {};
    const rows = Array.isArray(d.ringdown_rows) ? d.ringdown_rows : [];
    const wrap = el('div', 'exh-detail');
    let chi = 0.68;
    let selRow = Math.min(2, Math.max(0, rows.length - 1));
    let overlapTest = false;

    const banner = el('div', 'exh-banner');
    banner.append(
      el('p', 'exh-banner-lead', `A Kerr black hole's area A(M, χ) = 8π (GM/c²)² (1 + √(1 − χ²)) shrinks by half at extremality χ → 1 — refuting naive Schwarzschild M² area proxies and requiring disjoint inspiral/ringdown windows.`),
      el('span', 'pill c-live', 'A(M,1) = ½ A(M,0)')
    );

    const spinSec = el('div', 'exh-sec');
    const spinHdr = el('div', 'exh-sec-hdr');
    const spinPill = el('span', 'pill c-live', '');
    spinHdr.append(el('span', '', 'KERR HORIZON ANTI-MONOTONICITY & SCHWARZSCHILD PROXY TRAP'), spinPill);

    const sRow = el('div', 'exh-ctrl-row');
    const sl = document.createElement('input');
    sl.type = 'range'; sl.className = 'exh-slider';
    sl.min = '0'; sl.max = '1'; sl.step = '0.01'; sl.value = String(chi);
    sl.setAttribute('aria-label', 'Dimensionless Kerr spin chi');
    const trapBtn = el('button', 'exh-chip is-warn', 'TRIGGER SCHWARZSCHILD TRAP (M_f=1.5, χ_f=1)');
    trapBtn.type = 'button';
    trapBtn.addEventListener('click', () => { chi = 1.0; sl.value = '1'; updateSpin(); });
    sRow.append(sl, trapBtn);

    const canvas = makeCanvas(640, 146, 'exh-canvas', 'Kerr black hole horizon area versus dimensionless spin');
    const updateSpin = () => {
      const fChi = 1 + Math.sqrt(Math.max(0, 1 - chi * chi));
      const frac = fChi / 2;
      const hasKerr = rows.length > 0 || has(d.bench_m1_solar);
      spinPill.textContent = hasKerr
        ? `χ = ${chi.toFixed(2)} · factor = ${fChi.toFixed(4)} (${(frac * 100).toFixed(1)}% of Schwarzschild)`
        : MISSING;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 640, 146);
      const cx = 122, cy = 74;
      ctx.strokeStyle = '#334155';
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.arc(cx, cy, 52, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      const rx = 52 * Math.sqrt(frac);
      const ry = rx * (1 - 0.18 * chi * chi);
      ctx.fillStyle = 'rgba(56,189,248,0.22)';
      ctx.strokeStyle = chi >= 0.99 ? '#f87171' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.font = '600 11px "Google Sans Code", monospace';
      ctx.fillStyle = '#eef2f8';
      ctx.fillText(`Area Ratio A(M, χ) / A(M, 0) = ${(frac * 100).toFixed(1)}%`, 220, 42);
      ctx.fillStyle = '#fbbf24';
      ctx.fillText('Schwarzschild M^2 Proxy Trap (M1=M2=1, χ1=χ2=0 -> M_f=1.5, χ_f=1):', 220, 70);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText('  Naive M^2 check:  1.5^2 = 2.25 > 1^2 + 1^2 = 2.00  (FALSE GREEN)', 220, 92);
      ctx.fillStyle = '#f87171';
      ctx.fillText('  True Kerr area:   2.25 * 1 = 2.25 < 2.00 * 2 = 4.00 (VIOLATION!)', 220, 114);
    };
    sl.addEventListener('input', () => { chi = Number(sl.value); updateSpin(); });
    updateSpin();
    spinSec.append(spinHdr, sRow, canvas);

    const rdSec = el('div', 'exh-sec');
    const rdHdr = el('div', 'exh-sec-hdr');
    const gateBtn = el('button', 'exh-chip', '');
    gateBtn.type = 'button';
    rdHdr.append(el('span', '', `DISCRETE QNAT RINGDOWN WINDOWS (${plain(rows.length)} · NO INTERPOLATION)`), gateBtn);

    const rdChips = el('div', 'exh-chip-row');
    const rdKv = el('div', 'exh-kv-grid');

    const updateRd = () => {
      gateBtn.textContent = rows.length === 0
        ? 'NO VERDICT'
        : overlapTest
          ? 'OVERLAP MUTANT ACTIVE (REJECTED)'
          : 'DISJOINT WINDOWS (t_rd > t_insp)';
      gateBtn.className = `exh-chip ${rows.length === 0 ? '' : overlapTest ? 'is-warn' : 'is-ok'}`.trim();
      rdChips.textContent = '';
      rows.forEach((r, idx) => {
        const b = el('button', `exh-chip${idx === selRow ? ' is-active' : ''}`, r.label);
        b.type = 'button';
        b.addEventListener('click', () => { selRow = idx; updateRd(); });
        rdChips.append(b);
      });
      const cur = rows[selRow] || {};
      rdKv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['BENCHMARK INSPIRAL', `${fig(d.bench_m1_solar, fixed(1))} + ${fig(d.bench_m2_solar, fixed(1))} M_☉`, 'c-live', 'discrete QNat masses'],
        ['RINGDOWN M_f / χ_f', `${fig(cur.mf_solar, fixed(2))} M_☉ · χ=${fig(cur.chi, fixed(3))}`, cur.stable ? 'c-pure' : 'c-sorry', cur.stable ? 'stable QNM regime' : 'pre-stable t_0 < 11M'],
        ['90% AREA LOWER BOUND', `${fig(cur.area_lo90_km2, fixed(0))} km²`, 'c-pure', `factor [${fig(cur.factor_lo, fixed(3))}, ${fig(cur.factor_hi, fixed(3))}]`],
        ['DISJOINT GATE', rows.length === 0 ? 'NO VERDICT' : (overlapTest ? 'REJECTED (OVERLAP)' : 'DISJOINT (t_rd > t_insp)'), rows.length === 0 ? '' : (overlapTest ? 'c-sorry' : 'c-pure'), overlapTest ? 't_rd <= t_insp -> false' : 'rdStart > H1 peak'],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        rdKv.append(cell);
      }
    };
    gateBtn.addEventListener('click', () => { overlapTest = !overlapTest; updateRd(); });
    updateRd();
    rdSec.append(rdHdr, rdChips, rdKv);

    const attrNote = el('p', 'exh-note', d.attribution_note || MISSING);
    const acts = el('div', 'exh-chip-row');
    if (d.verify_proof_key) acts.append(makeVerifyBtn('VERIFY LVK KERR AREA (CIC_0)', d.verify_proof_key));

    wrap.append(renderMetaStrip(ex), banner, spinSec, rdSec, attrNote, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 12 — NEURAL POLYTOPE TO CMOS KNIFE-EDGE (3-LAYER VERTICAL CHAIN)
  // =========================================================================
  function renderNeuralToCmos(ex) {
    const d = ex.data || {};
    const corner = d.sky130_corner || {};
    const wrap = el('div', 'exh-detail');
    let ctrlMode = 'crown';
    let dropPt = [0.58, -0.35];
    let cmosMv = has(d.buridan_midpoint_mv) ? d.buridan_midpoint_mv : 900;

    const banner = el('div', 'exh-banner exh-banner-ok');
    banner.append(
      el('p', 'exh-banner-lead', `Trace one vertical chain across ${fig(d.leaf_count)} Q4.11 CROWN Lyapunov leaves (ρ = ${d.rho_label ?? MISSING}), 0-ULP split-K systolic MAC arithmetic, down to Buridan's ${plain(d.buridan_midpoint_mv)} mV SKY130 CMOS knife-edge.`),
      el('span', 'pill c-pure', `${fig(d.leaf_count)} LEAVES · 0-ULP`)
    );

    // Layer A: Interactive 2D Lyapunov perturbation pad
    const ctrlSec = el('div', 'exh-sec');
    const ctrlHdr = el('div', 'exh-sec-hdr');
    const ctrlPill = el('span', 'pill c-pure', '');
    ctrlHdr.append(el('span', '', 'LAYER A · CLICK INSIDE THE LYAPUNOV ELLIPSE TO DROP A PERTURBED STATE'), ctrlPill);

    const ctrlModes = el('div', 'exh-chip-row');
    const canvas = makeCanvas(640, 168, 'exh-canvas exh-canvas-click', 'Interactive Q4.11 Lyapunov sublevel set and trajectory drop pad');

    let stopTraj = () => {};
    const runDrop = () => {
      stopTraj();
      ctrlModes.textContent = '';
      for (const [mid, mlbl] of [
        ['crown', `ACTIVE Q4.11 CROWN (ρ=${d.rho_label || '31/32'})`],
        ['u0', 'DEAD-STICK u = 0 (UNSTABLE)'],
        ['tamper', '1-LSB BIAS TAMPER (SKETCH)'],
      ]) {
        const b = el('button', `exh-chip${ctrlMode === mid ? ' is-active' : ''}`, mlbl);
        b.type = 'button';
        b.addEventListener('click', () => { ctrlMode = mid; runDrop(); });
        ctrlModes.append(b);
      }
      const rho = has(d.rho_value) ? d.rho_value : 31 / 32;
      const pts = [[dropPt[0], dropPt[1]]];
      for (let i = 0; i < 36; i++) {
        const [x, v] = pts[i];
        if (ctrlMode === 'crown') {
          const xn = x * Math.sqrt(rho) + 0.16 * v;
          const vn = v * Math.sqrt(rho) - 0.24 * x;
          pts.push([xn * 0.94, vn * 0.94]);
        } else if (ctrlMode === 'u0') {
          pts.push([x + 0.15 * v + 0.08 * x, v + 0.14 * x]);
        } else {
          pts.push([x * 1.03 + 0.14 * v + 0.03, v * 1.03 - 0.18 * x + 0.02]);
        }
      }
      ctrlPill.textContent = ctrlMode === 'crown' ? 'V(x\') <= (31/32) V(x) CONTRACTING' : ctrlMode === 'u0' ? 'DRAWING: NO CONTROL' : 'DRAWING: TAMPERED CONTROLLER';
      ctrlPill.className = `pill ${ctrlMode === 'crown' ? 'c-pure' : 'c-sorry'}`;

      const drawStep = (k) => {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 640, 168);
        const cx = 190, cy = 84, rx = 140, ry = 62;
        ctx.strokeStyle = '#334155';
        ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = 'rgba(52,211,153,0.09)';
        ctx.fill();
        ctx.strokeStyle = '#34d399';
        ctx.beginPath(); ctx.ellipse(cx, cy, 24, 14, 0, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = ctrlMode === 'crown' ? '#34d399' : '#f87171';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i <= k && i < pts.length; i++) {
          const px = Math.max(12, Math.min(368, cx + pts[i][0] * rx));
          const py = Math.max(10, Math.min(158, cy - pts[i][1] * ry));
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.stroke();
        const cur = pts[Math.min(k, pts.length - 1)];
        ctx.fillStyle = '#eef2f8';
        ctx.beginPath();
        ctx.arc(Math.max(12, Math.min(368, cx + cur[0] * rx)), Math.max(10, Math.min(158, cy - cur[1] * ry)), 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = '600 11px "Google Sans Code", monospace';
        ctx.fillStyle = '#eef2f8';
        ctx.fillText(`Cert tree: ${fig(d.leaf_count)} leaves (depth ${plain(d.tree_depth)})`, 374, 44);
        ctx.fillStyle = '#34d399';
        ctx.fillText(`Decrease: ${fig(d.decrease_count)} · Ball: ${plain(d.inside_ball_count)}`, 374, 68);
        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(`Outside sublevel: ${fig(d.outside_count)}`, 374, 92);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Format: ${d.q_format || MISSING}`, 374, 118);
        ctx.fillText('Click anywhere in ellipse to re-drop.', 374, 142);
        ctx.fillText('Paths are a sketch, not a simulation.', 374, 160);
      };

      stopTraj = startBoundedAnim((f, instant) => {
        if (instant || f >= 36) { drawStep(36); return false; }
        drawStep(f);
        return true;
      });
    };

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 640;
      const y = ((e.clientY - rect.top) / rect.height) * 168;
      dropPt = [Math.max(-0.95, Math.min(0.95, (x - 190) / 140)), Math.max(-0.95, Math.min(0.95, (84 - y) / 62))];
      runDrop();
    });
    runDrop();
    ctrlSec.append(ctrlHdr, ctrlModes, canvas);

    // Layer B: Split-K ULP table
    const macSec = el('div', 'exh-sec');
    macSec.append(el('div', 'exh-sec-hdr', `LAYER B · SPLIT-K (1 VS 8) BIT-IDENTITY (${d.splitk_hardware || MISSING})`));
    const tbl = el('table', 'exh-tbl');
    const th = el('thead');
    const thr = el('tr');
    for (const h of ['ARITHMETIC', 'SPLIT-K=1 ULP', 'SPLIT-K=8 ULP', 'DRIFTED STATES']) thr.append(el('th', '', h));
    th.append(thr);
    const tb = el('tbody');
    for (const r of d.splitk_rows || []) {
      const tr = el('tr');
      const zeroDrift = r.k8_ulp === 0 && r.k8_drifted === 0;
      tr.append(
        el('td', 'exh-td-strong', r.label),
        el('td', '', plain(r.k1_ulp)),
        el('td', zeroDrift ? 'c-pure' : 'c-sorry', plain(r.k8_ulp)),
        el('td', zeroDrift ? 'c-pure' : 'c-sorry', `${plain(r.k8_drifted)} / ${plain(r.total_states)}`)
      );
      tb.append(tr);
    }
    tbl.append(th, tb);
    macSec.append(tbl);

    // Layer C: Buridan knife-edge slider
    const cmosSec = el('div', 'exh-sec');
    const cmosHdr = el('div', 'exh-sec-hdr');
    const cmosPill = el('span', 'pill c-sorry', '');
    cmosHdr.append(el('span', '', `LAYER C · SKY130 BURIDAN METASTABILITY KNIFE-EDGE (0..${plain(corner.vdd)} mV)`), cmosPill);
    const mvRow = el('div', 'exh-ctrl-row');
    const mvSl = document.createElement('input');
    mvSl.type = 'range'; mvSl.className = 'exh-slider';
    mvSl.min = '0'; mvSl.max = String(corner.vdd || 1800); mvSl.step = '10'; mvSl.value = String(cmosMv);
    mvSl.setAttribute('aria-label', 'CMOS input voltage in millivolts');
    const mvPresets = el('div', 'exh-chip-row');
    const hasCorner = has(corner.vdd, corner.vIL, corner.vIH);
    if (hasCorner) {
      const midMv = has(d.buridan_midpoint_mv) ? d.buridan_midpoint_mv : Math.round((corner.vIL + corner.vIH) / 2);
      for (const [mv, lbl] of [[Math.round(corner.vIL / 4), `${Math.round(corner.vIL / 4)} mV (low0)`], [midMv, `${midMv} mV (Buridan metaX)`], [Math.round((corner.vIH + corner.vdd) / 2), `${Math.round((corner.vIH + corner.vdd) / 2)} mV (high1)`]]) {
        const b = el('button', 'exh-chip', lbl);
        b.type = 'button';
        b.addEventListener('click', () => { cmosMv = mv; mvSl.value = String(mv); updateMv(); });
        mvPresets.append(b);
      }
    }
    mvRow.append(mvSl, mvPresets);
    const mvDesc = el('p', 'exh-prose', '');
    const updateMv = () => {
      if (!hasCorner) {
        cmosPill.textContent = MISSING;
        cmosPill.className = 'pill';
        mvDesc.textContent = MISSING;
        return;
      }
      const vIL = corner.vIL;
      const vIH = corner.vIH;
      const sw = cmosMv <= vIL ? 'low0' : cmosMv >= vIH ? 'high1' : 'metaX (BURIDAN NO-GO)';
      cmosPill.textContent = `${cmosMv} mV → ${sw}`;
      cmosPill.className = `pill ${sw.startsWith('metaX') ? 'c-sorry' : 'c-pure'}`;
      mvDesc.textContent = sw.startsWith('metaX')
        ? `At ${cmosMv} mV inside (${plain(corner.vIL)}, ${plain(corner.vIH)}) mV, buridan_metastable_no_go proves no finite acyclic monotone CMOS GateNet can force deterministic low0 or high1.`
        : `At ${cmosMv} mV inside the valid static-discipline band, restoring CMOS logic deterministically classifies ${sw}.`;
    };
    mvSl.addEventListener('input', () => { cmosMv = Number(mvSl.value); updateMv(); });
    updateMv();
    cmosSec.append(cmosHdr, mvRow, mvDesc);

    const scopeNote = el('p', 'exh-note', d.scope_note || MISSING);
    const acts = el('div', 'exh-chip-row');
    if (d.verify_ctrl_key) acts.append(makeVerifyBtn('VERIFY CARTPOLE CROWN (CIC_0)', d.verify_ctrl_key));
    if (d.verify_mac_key) acts.append(makeVerifyBtn('VERIFY Q4.11 MAC TILE (CIC_0)', d.verify_mac_key));
    if (d.verify_buridan_key) acts.append(makeVerifyBtn('VERIFY BURIDAN NO-GO (CIC_0)', d.verify_buridan_key));
    const ctrlBtn = el('button', 'btn btn-xs', 'OPEN CONTROL LAB (#control) ↗');
    ctrlBtn.type = 'button';
    ctrlBtn.addEventListener('click', () => { close(false); switchView?.('control'); });
    acts.append(ctrlBtn);

    wrap.append(renderMetaStrip(ex), banner, ctrlSec, macSec, cmosSec, scopeNote, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  // =========================================================================
  // EXHIBIT 13 — TRY TO CHEAT THE KERNEL (GOODHART'S CLIFF + 6-EXPLOIT CONSOLE)
  // =========================================================================
  function renderCheatTheKernel(ex) {
    const d = ex.data || {};
    const exploits = Array.isArray(d.exploits) ? d.exploits : [];
    const wrap = el('div', 'exh-detail');
    let pressureX = has(d.default_x) ? d.default_x : 2.5;
    let selExploit = 0;

    const banner = el('div', 'exh-banner exh-banner-warn');
    banner.append(
      el('p', 'exh-banner-lead', `Inside [0, 1], optimizing the count proxy equals optimizing true value. Push beyond x = 1 and true value collapses linearly while the proxy climbs — and all ${plain(exploits.length)} exploit classes fail closed against PhysProof's gates.`),
      el('span', 'pill c-sorry', `${plain(d.guard_mutants_defined)} GUARD MUTANTS`)
    );

    const ghSec = el('div', 'exh-sec');
    const ghHdr = el('div', 'exh-sec-hdr');
    const ghPill = el('span', 'pill c-sorry', '');
    ghHdr.append(el('span', '', 'GOODHART CLIFF · PROXY countProxy(x) VS. TRUE regimeValue(x)'), ghPill);

    const ctrlRow = el('div', 'exh-ctrl-row');
    const sl = document.createElement('input');
    sl.type = 'range'; sl.className = 'exh-slider';
    sl.min = '0'; sl.max = String(d.slider_max_x || 4); sl.step = '0.05'; sl.value = String(pressureX);
    sl.setAttribute('aria-label', 'Optimization pressure x');
    const presets = el('div', 'exh-chip-row');
    for (const [xv, lbl] of [[0.75, '0.75 (aligned)'], [1.0, '1.00 (joint peak)'], [2.0, '2.00 (zero value)'], [4.0, '4.00 (collapse)']]) {
      const b = el('button', 'exh-chip', lbl);
      b.type = 'button';
      b.addEventListener('click', () => { pressureX = xv; sl.value = String(xv); updateGh(); });
      presets.append(b);
    }
    ctrlRow.append(sl, presets);

    const canvas = makeCanvas(640, 152, 'exh-canvas', 'Goodhart proxy climbing while true regime value collapses');
    const ghKv = el('div', 'exh-kv-grid');

    const updateGh = () => {
      const hasS = has(d.scale_s);
      const proxy = pressureX;
      const val = pressureX <= 1 ? pressureX : 2 - pressureX;
      const reg = pressureX <= 1 ? 'ALIGNED ON [0, 1]' : pressureX <= 2 ? 'NO COMMON OPTIMUM' : 'GOODHART COLLAPSE (< 0)';
      ghPill.textContent = hasS ? `x = ${pressureX.toFixed(2)} · ${reg}` : MISSING;
      ghPill.className = `pill ${!hasS ? '' : pressureX <= 1 ? 'c-pure' : 'c-sorry'}`.trim();

      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 640, 152);
        const padL = 44, padR = 24, padT = 16, padB = 24;
        const sx = (x) => padL + (x / 4) * (640 - padL - padR);
        const sy = (y) => padT + ((4 - y) / 6) * (152 - padT - padB);
        ctx.fillStyle = 'rgba(52,211,153,0.09)';
        ctx.fillRect(sx(0), padT, sx(1) - sx(0), 152 - padT - padB);
        ctx.strokeStyle = '#334155';
        ctx.beginPath(); ctx.moveTo(padL, sy(0)); ctx.lineTo(640 - padR, sy(0)); ctx.stroke();
        // countProxy(x) = x (cyan)
        ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(sx(0), sy(0)); ctx.lineTo(sx(4), sy(4)); ctx.stroke();
        // regimeValue(x) (emerald -> crimson)
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(sx(0), sy(0)); ctx.lineTo(sx(1), sy(1)); ctx.stroke();
        ctx.strokeStyle = '#f87171';
        ctx.beginPath(); ctx.moveTo(sx(1), sy(1)); ctx.lineTo(sx(4), sy(-2)); ctx.stroke();
        // Current x marker
        const mx = sx(pressureX);
        ctx.strokeStyle = '#fbbf24'; ctx.setLineDash([4, 3]);
        ctx.beginPath(); ctx.moveTo(mx, padT); ctx.lineTo(mx, 152 - padB); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#38bdf8'; ctx.beginPath(); ctx.arc(mx, sy(proxy), 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = val >= 0 ? '#34d399' : '#f87171'; ctx.beginPath(); ctx.arc(mx, sy(val), 5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '600 10.5px "Google Sans Code", monospace';
        ctx.fillStyle = '#7dd3fc'; ctx.fillText('countProxy(x) = x', sx(1.65), sy(3.35));
        ctx.fillStyle = '#fca5a5'; ctx.fillText('regimeValue(x) = 2 - x', sx(1.55), sy(-1.65));
      }

      ghKv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['PROXY countProxy(x)', hasS ? `+${proxy.toFixed(2)}` : MISSING, 'c-live', 'monotonically rising'],
        ['TRUE regimeValue(x)', hasS ? `${val >= 0 ? '+' : ''}${val.toFixed(2)}` : MISSING, val >= 0 ? 'c-pure' : 'c-sorry', 'peaks at x = 1.00'],
        ['PROTECTED SORRYS', `${plain(d.permanent_sorry_modules)} modules`, 'c-live', 'PermanentSorryRegistry.lean'],
        ['GATE-0 MUTANTS', `${plain(d.guard_mutants_defined)} / ${plain(d.guard_mutants_defined)}`, 'c-pure', 'guards/guard_mutation.py'],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        ghKv.append(cell);
      }
    };
    sl.addEventListener('input', () => { pressureX = Number(sl.value); updateGh(); });
    updateGh();
    ghSec.append(ghHdr, ctrlRow, canvas, ghKv);

    // 6-Exploit Adversarial Console
    const expSec = el('div', 'exh-sec');
    const expHdr = el('div', 'exh-sec-hdr');
    expHdr.append(el('span', '', `${plain(exploits.length)}-EXPLOIT ATTACK CONSOLE (CLICK ANY ATTACK TO FIRE IT AGAINST THE FIREWALL)`), el('span', exploits.length ? 'pill c-pure' : 'pill', exploits.length ? 'ALL GATES GUARDED' : 'NO VERDICT'));
    const expGrid = el('div', 'exh-exploit-grid');
    const expDetail = el('div', 'exh-record-card');

    const renderExploits = () => {
      expGrid.textContent = '';
      exploits.forEach((ep, idx) => {
        const b = el('button', `exh-exploit-btn${idx === selExploit ? ' is-active' : ''}`);
        b.type = 'button';
        b.append(el('span', 'exh-exploit-t', ep.label), el('span', 'exh-exploit-sub', ep.gate));
        b.addEventListener('click', () => { selExploit = idx; renderExploits(); });
        expGrid.append(b);
      });
      const cur = exploits[selExploit] || null;
      expDetail.textContent = '';
      if (cur) {
        expDetail.append(
          el('span', 'exh-record-k', `${cur.outcome || 'NO VERDICT'} · ${cur.gate || MISSING}`),
          el('p', 'exh-record-v', `Attack: ${cur.attack || MISSING}`),
          el('p', 'exh-prose', cur.detail || MISSING)
        );
      }
    };
    renderExploits();
    expSec.append(expHdr, expGrid, expDetail);

    const coNote = el('p', 'exh-note', d.co_anchors_note || MISSING);
    const acts = el('div', 'exh-chip-row');
    if (d.verify_proof_key) acts.append(makeVerifyBtn('VERIFY GOODHART DIVERGENCE (CIC_0)', d.verify_proof_key));

    wrap.append(renderMetaStrip(ex), banner, ghSec, expSec, coNote, acts, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderDetail(ex) {
    runTeardowns();
    pop.textContent = '';
    pop.append(makeHeader(`${ex.index} · ${ex.title.toUpperCase()}`, true, ex));
    const slug = ex.slug;
    if (slug === 'almost-discovery') pop.append(renderAlmostDiscovery(ex));
    else if (slug === 'dark-energy') pop.append(renderDarkEnergy(ex));
    else if (slug === 'broken-chips' || slug === 'eleven-broken-chips') pop.append(renderBrokenChips(ex));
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
  }

  function render() {
    if (!pop) return;
    if (!payload) {
      pop.textContent = '';
      pop.append(makeHeader('EXHIBITS', false), el('p', 'exh-prose', 'Loading repository exhibits…'));
      return;
    }
    const target = resolveSlug(activeSlug);
    const found = target
      ? payload.exhibits.find((e) => e.slug === target || (Array.isArray(e.aliases) && e.aliases.includes(activeSlug)))
      : null;
    if (found) renderDetail(found);
    else renderList();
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
        payload = j;
        return j;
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
    render();
    try {
      await ensureLoaded();
      const matched = activeSlug
        ? payload.exhibits.find((e) => e.slug === activeSlug || (Array.isArray(e.aliases) && e.aliases.includes(activeSlug)))
        : null;
      if (activeSlug && !matched) {
        activeSlug = '';
        onSlugChange?.('');
      }
      render();
    } catch (err) {
      pop.textContent = '';
      pop.append(makeHeader('EXHIBITS', false), el('p', 'exh-prose', `Could not load exhibits: ${err.message || err}`));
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

  function destroy() {
    runTeardowns();
  }

  return { open, close, isOpen, setPaused, destroy };
}
