// Lazy-loaded Exhibits pop-up (#exhibits / #exhibits/<slug>).
// Zero cold-boot bytes; every number is loaded from /exhibits.json or shared landauer_calc.js.

const [{ computeLandauerHeat }, { MISSING, add, fig, fixed, has, plain, verdict }] = await Promise.all([
  import(`./landauer_calc.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
]);

const SVG_NS = 'http://www.w3.org/2000/svg';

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

export function createExhibitsPop({ pop, btn, assetUrl, openLeanViewer, ensureKernelDrawer, switchView }) {
  let payload = null;
  let loadP = null;
  let activeSlug = '';
  let wiredDoc = false;

  const isOpen = () => Boolean(pop && !pop.hidden);

  function setHash(next) {
    if (typeof location === 'undefined' || typeof history === 'undefined') return;
    if (next) {
      if (location.hash !== next) history.replaceState(null, '', next);
    } else if (location.hash === '#exhibits' || location.hash.startsWith('#exhibits/')) {
      history.replaceState(null, '', '/');
    }
  }

  function close(restoreFocus = false) {
    if (!pop) return;
    const was = !pop.hidden;
    pop.hidden = true;
    btn?.setAttribute('aria-expanded', 'false');
    setHash('');
    if (was && restoreFocus) btn?.focus?.();
  }

  function openSource(src) {
    close(false);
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

  function renderSourcesBar(sources) {
    const bar = el('div', 'exh-sources');
    bar.append(el('span', 'exh-src-lbl', 'SOURCES'));
    for (const s of sources || []) bar.append(makeSourceChip(s));
    return bar;
  }

  function makeHeader(titleText, showBack) {
    const hdr = el('div', 'sp-hdr');
    const left = el('div', 'exh-hdr-l');
    if (showBack) {
      const back = el('button', 'btn btn-xs', '← ALL EXHIBITS');
      back.id = 'exh-back';
      back.type = 'button';
      back.addEventListener('click', () => {
        activeSlug = '';
        setHash('#exhibits');
        render();
      });
      left.append(back);
    }
    left.append(el('span', 'exh-hdr-title', titleText));
    const closeBtn = el('button', 'btn btn-xs btn-round', '✕');
    closeBtn.id = 'exhibits-close';
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', 'Close exhibits');
    closeBtn.addEventListener('click', () => close(true));
    hdr.append(left, closeBtn);
    return hdr;
  }

  function renderList() {
    pop.textContent = '';
    pop.append(makeHeader(`EXHIBITS · ${payload.exhibits.length} REPOSITORY RECORDS`, false));
    const list = el('div', 'exh-list');
    for (const ex of payload.exhibits) {
      const row = el('button', 'exh-row');
      row.type = 'button';
      row.dataset.exhibitSlug = ex.slug;
      const idx = el('span', 'exh-idx', ex.index);
      const main = el('span', 'exh-row-main');
      main.append(el('span', 'exh-row-t', ex.title), el('span', 'exh-row-s', ex.summary));
      const right = el('span', 'exh-row-r');
      right.append(el('span', `pill ${toneClass(ex.tone)}`.trim(), ex.metric), el('span', 'exh-arrow', '→'));
      row.append(idx, main, right);
      row.addEventListener('click', () => {
        activeSlug = ex.slug;
        setHash(`#exhibits/${ex.slug}`);
        render();
      });
      list.append(row);
    }
    const foot = el('div', 'exh-foot');
    foot.append(
      el('span', '', 'Every figure is extracted from repository files at build time with source links.'),
      el('span', '', '#exhibits/<name>')
    );
    pop.append(list, foot);
  }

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
      b.addEventListener('click', () => {
        tried = n;
        slider.value = String(n);
        update();
      });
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

      const bars = [
        [`Raw (${d.top_model ?? MISSING})`, d.raw_log_b10, 'exh-svg-bar-raw', 26],
        [`Adjusted (N=${n})`, adj, passes ? 'exh-svg-bar-ok' : 'exh-svg-bar-adj', 49],
        ['SM-null control', d.sm_null_control_log_b10, 'exh-svg-bar-null', 72],
      ];
      for (const [lbl, val, cls, y] of bars) {
        const xv = has(val) ? sx(val) : x0;
        const rx = Math.min(x0, xv);
        const rw = Math.max(2, Math.abs(xv - x0));
        svg.append(svgEl('text', { x: 8, y: y + 11, class: 'exh-svg-lbl' }, lbl));
        if (has(val)) svg.append(svgEl('rect', { x: rx, y, width: rw, height: 14, rx: 2, class: cls }));
        svg.append(svgEl('text', { x: Math.max(x0, xv) + 6, y: y + 11, class: 'exh-svg-lbl-hi' }, fmtSigned(val, 2)));
      }
      svgHost.append(svg);
    };

    slider.addEventListener('input', () => {
      tried = Number(slider.value);
      update();
    });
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

    wrap.append(banner, sec, tblSec, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderDarkEnergy(ex) {
    const d = ex.data || {};
    const shifts = d.fixed_shifts || [];
    const mag = (v) => fig(v, fixed(5));
    const wrap = el('div', 'exh-detail');
    let selectedIdx = 1; // default to Efstathiou -0.036 mag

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
        c.addEventListener('click', () => {
          selectedIdx = idx;
          renderPointView();
        });
        chipRow.append(c);
      });

      const W = 560, H = 168, padL = 44, padR = 94, padT = 22, padB = 30;
      const heights = [...shifts.map((p) => p.d2), d.chi2_2sigma, d.chi2_3sigma].filter((v) => has(v));
      const yMax = Math.ceil(Math.max(1, ...heights) / 10) * 10;
      const nPts = shifts.length;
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
        dot.addEventListener('click', () => {
          selectedIdx = idx;
          renderPointView();
        });
        svg.append(dot);
        svg.append(svgEl('text', { x: cx, y: H - 10, 'text-anchor': 'middle', class: 'exh-svg-lbl' }, pt.label.replace(' mag', '')));
        svg.append(svgEl('text', { x: cx, y: Math.max(padT - 2, cy - 10), 'text-anchor': 'middle', class: 'exh-svg-lbl-hi' }, pt.d2.toFixed(2)));
      });
      svgHost.append(svg);

      const sel = shifts[selectedIdx] || {};
      detailKv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['SELECTED SHIFT', sel.label, 'c-live', sel.note],
        ['CERTIFIED D²', fig(sel.d2, fixed(4)), sel.regime === 'within_2sigma' ? 'c-pure' : 'c-sorry', `exact ${plain(sel.d2_num)} / ${plain(sel.d2_den)}`],
        ['2σ BRACKET (ΔM)', `[${mag(d.dm_crit_2sigma_lo)}, ${mag(d.dm_crit_2sigma_hi)}]`, 'c-live', `95% CL [${mag(d.dm_crit_95_lo)}, ${mag(d.dm_crit_95_hi)}]`],
        ['BAYES SHIFT Δln B', sel.dln_b !== null ? fmtSigned(sel.dln_b, 3) : 'unshifted / control', sel.dln_b !== null && sel.dln_b < 0 ? 'c-pure' : '', `Efstathiou ${fig(d.efstathiou_measured_mag, fixed(3))} mag`],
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

    wrap.append(banner, sec, compSec, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderElevenBrokenChips(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    const allKilled = has(d.killed_count) && d.killed_count === d.total_count;
    const banner = el('div', `exh-banner${allKilled ? ' exh-banner-ok' : ''}`);
    banner.append(
      el('p', 'exh-banner-lead', d.scope_note),
      el('span', `pill${allKilled ? ' c-pure' : ''}`, `${plain(d.killed_count)}/${plain(d.total_count)} RTL MUTANTS KILLED`)
    );

    const listSec = el('div', 'exh-sec');
    const hdr = el('div', 'exh-sec-hdr');
    hdr.append(
      el('span', '', `ALL ${plain(d.total_count)} DELIBERATE RTL FLAWS & REJECTING LEAN 4 CHECKS (SCROLL 1–${plain(d.total_count)})`),
      el('span', 'pill', `CMOS SUITE: ${plain(d.cmos_mutant_count)} SEPARATE`)
    );
    const list = el('div', 'exh-mutant-list');
    for (const m of d.mutants || []) {
      const item = el('div', 'exh-mutant-item');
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
    }
    listSec.append(hdr, list);
    wrap.append(banner, listSec, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderSignedByteFix(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    const banner = el('div', 'exh-banner exh-banner-ok');
    banner.append(
      el('p', 'exh-banner-lead', 'Historical soundness record for PR-0b in the RV64 Stage-0 abstract checker — fixed and regression-locked. Read-only record, not an attack tool.'),
      el('span', `pill${verdict(d.vcg_fuzz_status) === 'PASS' ? ' c-pure' : ''}`, `PR-0B FIXED · ${verdict(d.vcg_fuzz_status)}`)
    );

    const grid = el('div', 'exh-record-grid');
    const addCard = (k, v, codeLine) => {
      const c = el('div', 'exh-record-card');
      c.append(el('span', 'exh-record-k', k), el('p', 'exh-record-v', v));
      if (codeLine) c.append(el('code', 'exh-code-inline', codeLine));
      grid.append(c);
    };

    addCard('WHAT WAS WRONG (ONE SENTENCE)', d.bug_sentence);
    addCard(
      `THE FIX (stage0_vcg.rs · LINE ${plain(d.vcg_line)})`,
      d.fix_summary,
      `Instruction::Lbu → ${d.lbu_bounds}  |  Instruction::Lb → ${d.lb_bounds}`
    );
    addCard(
      `REGRESSION TEST STATUS (pcbm_rv64_vertical_slice.rs · LINE ${plain(d.test_line)})`,
      `${plain(d.negative_controls)} adversarial negative controls + ${plain(d.positive_controls)} positive control; metal-status.json (${d.metal_commit_short ?? MISSING}): rv64-stage0=${d.rv64_stage0_status ?? 'no verdict'}, vcg_fuzz=${d.vcg_fuzz_status ?? 'no verdict'}.`,
      `${d.test_name} → ${d.expected_error}`
    );

    wrap.append(banner, grid, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderPriceOfForgetting(ex) {
    const d = ex.data || {};
    const wrap = el('div', 'exh-detail');
    let bitsState = [1, 1, 1, 1, 1, 1, 1, 1];
    let erasedTotal = 0;
    let tempK = d.default_temp_k;

    const banner = el('div', 'exh-banner');
    banner.append(
      el('p', 'exh-banner-lead', 'Click any 1-bit cell below (or use the buttons) to erase bits one at a time and watch minimum Landauer heat k_B T ln 2 add up using the Landauer lab calculation.'),
      el('span', 'pill c-live', 'E_min = N · k_B T ln 2')
    );

    const bitSec = el('div', 'exh-sec');
    const bitHdr = el('div', 'exh-sec-hdr');
    const erasedPill = el('span', 'pill c-pure', '');
    bitHdr.append(el('span', '', '8-BIT REGISTER · CLICK ANY 1 TO ERASE TO 0'), erasedPill);

    const bank = el('div', 'exh-bit-bank');
    const actRow = el('div', 'exh-chip-row');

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
      pb.addEventListener('click', () => {
        tempK = tk;
        tSl.value = String(tk);
        update();
      });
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
        if (bitsState[i] === 1) {
          bitsState[i] = 0;
          rem -= 1;
        }
      }
      update();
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
      // Without a temperature there is no heat to show, and not a heat of 0.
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
          if (bitsState[idx] === 1) {
            bitsState[idx] = 0;
            erasedTotal += 1;
          } else {
            bitsState[idx] = 1;
          }
          update();
        });
        bank.append(cell);
      });

      const heatStr = calc.totalZj >= 1000 ? heat(calc.totalAj, fixed(4, ' aJ')) : heat(calc.totalZj, fixed(4, ' zJ'));
      kv.textContent = '';
      for (const [k, v, cls, sub] of [
        ['PER-BIT MINIMUM', heat(calc.perBitZj, fixed(4, ' zJ/bit')), 'c-live', `at T = ${plain(tempK)} K`],
        ['CUMULATIVE HEAT', heatStr, 'c-pure', heat(calc.totalEv, (n) => `${n.toExponential(2)} eV`)],
        ['SKY130 CMOS EST.', `${calc.cmosFj.toFixed(4)} fJ`, 'c-sorry', `${heat(calc.cmosRatio)}× Landauer limit`],
        ['LAB WITNESS', /[\d.]+ ± [\d.]+ k_B T ln 2/.exec(d.lab_measurement)?.[0] ?? MISSING, 'c-pure', d.lab_measurement],
      ]) {
        const cell = el('div', 'exh-kv');
        cell.append(el('span', 'exh-kv-k', k), el('span', `exh-kv-v ${cls}`.trim(), v), el('span', 'exh-kv-sub', sub));
        kv.append(cell);
      }
    };

    tSl.addEventListener('input', () => {
      tempK = Number(tSl.value);
      update();
    });
    update();
    bitSec.append(bitHdr, bank, actRow);

    const actions = el('div', 'exh-chip-row');
    const labBtn = el('button', 'btn btn-xs', 'OPEN LANDAUER LAB ↗');
    labBtn.type = 'button';
    labBtn.addEventListener('click', () => {
      close(false);
      switchView?.('lab', 'landauer');
    });
    const verBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY LANDAUER RTL IN KERNEL');
    verBtn.type = 'button';
    verBtn.addEventListener('click', () => {
      close(false);
      ensureKernelDrawer?.(true, d.verify_proof_key);
    });
    actions.append(labBtn, verBtn);

    wrap.append(banner, bitSec, tempSec, kv, actions, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderThreeYmTraps(ex) {
    const d = ex.data || {};
    const traps = Array.isArray(d.traps) ? d.traps : [];
    const wrap = el('div', 'exh-detail');
    let selectedIdx = 0;

    const banner = el('div', 'exh-banner');
    banner.append(
      el(
        'p',
        'exh-banner-lead',
        `${plain(traps.length)} Yang-Mills traps proved in stock Lean 4 with explicit counterexamples, retiring ${plain(d.retired_axioms_count)} live project axioms and backed by ${plain(d.tamper_mutants_count)}×2 dual-Wasm tamper-checked CIC_0 closures.`
      ),
      el('span', 'pill c-pure', `${plain(traps.length)} KERNEL TRAPS`)
    );

    const sec = el('div', 'exh-sec');
    const secHdr = el('div', 'exh-sec-hdr');
    const trapPill = el('span', 'pill c-live', '');
    secHdr.append(el('span', '', 'SELECT A FORMALIZED YANG-MILLS TRAP'), trapPill);

    const chips = el('div', 'exh-chip-row');
    const chipBtns = [];
    const detailTitle = el('p', 'exh-banner-lead', '');
    const detailProse = el('p', 'exh-prose', '');
    const declRow = el('div', 'exh-chip-row');
    const kv = el('div', 'exh-kv-grid');

    const update = () => {
      const tr = traps[selectedIdx] || null;
      for (let i = 0; i < chipBtns.length; i++) chipBtns[i].classList.toggle('is-active', i === selectedIdx);
      trapPill.textContent = tr?.status_badge || MISSING;
      detailTitle.textContent = tr ? `${tr.index} · ${tr.title}` : MISSING;
      detailProse.textContent = tr?.thesis || MISSING;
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
      b.addEventListener('click', () => {
        selectedIdx = idx;
        update();
      });
      chips.append(b);
      chipBtns.push(b);
    });
    update();
    sec.append(secHdr, chips, detailTitle, detailProse, declRow, kv);

    const scopeNote = el('p', 'exh-prose', d.scope_disclaimer || MISSING);
    const actions = el('div', 'exh-chip-row');
    const labBtn = el('button', 'btn btn-xs', 'OPEN YANG-MILLS LAB (#lab/ym) ↗');
    labBtn.type = 'button';
    labBtn.addEventListener('click', () => {
      close(false);
      switchView?.('lab', 'ym');
    });
    const verAreaBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY AREA LAW IN KERNEL');
    verAreaBtn.type = 'button';
    verAreaBtn.addEventListener('click', () => {
      close(false);
      ensureKernelDrawer?.(true, d.verify_area_key);
    });
    const verGribovBtn = el('button', 'btn btn-xs btn-verify', 'VERIFY GRIBOV COPY IN KERNEL');
    verGribovBtn.type = 'button';
    verGribovBtn.addEventListener('click', () => {
      close(false);
      ensureKernelDrawer?.(true, d.verify_gribov_key);
    });
    actions.append(labBtn, verAreaBtn, verGribovBtn);

    wrap.append(banner, sec, scopeNote, actions, renderSourcesBar(ex.sources));
    return wrap;
  }

  function renderDetail(ex) {
    pop.textContent = '';
    pop.append(makeHeader(`${ex.index} · ${ex.title.toUpperCase()}`, true));
    if (ex.slug === 'almost-discovery') pop.append(renderAlmostDiscovery(ex));
    else if (ex.slug === 'dark-energy') pop.append(renderDarkEnergy(ex));
    else if (ex.slug === 'eleven-broken-chips') pop.append(renderElevenBrokenChips(ex));
    else if (ex.slug === 'signed-byte-fix') pop.append(renderSignedByteFix(ex));
    else if (ex.slug === 'price-of-forgetting') pop.append(renderPriceOfForgetting(ex));
    else if (ex.slug === 'three-ym-traps') pop.append(renderThreeYmTraps(ex));
  }

  function render() {
    if (!pop) return;
    if (!payload) {
      pop.textContent = '';
      pop.append(makeHeader('EXHIBITS', false), el('p', 'exh-prose', 'Loading repository exhibits…'));
      return;
    }
    const found = activeSlug ? payload.exhibits.find((e) => e.slug === activeSlug) : null;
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
        loadP = null; // so that opening the list again asks for the file again
        throw err;
      });
    return loadP;
  }

  function wireDismissOnce() {
    if (wiredDoc || typeof document === 'undefined') return;
    wiredDoc = true;
    pop?.addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', (e) => {
      if (isOpen() && !e.target?.closest?.('#exhibits-pop,#exhibits-toggle,#prov-open-exhibits')) {
        close(false);
      }
    });
  }

  async function open(slug = '') {
    if (!pop) return;
    ensureExhibitsCss(assetUrl);
    wireDismissOnce();
    activeSlug = String(slug || '').trim().toLowerCase();
    pop.hidden = false;
    btn?.setAttribute('aria-expanded', 'true');
    setHash(activeSlug ? `#exhibits/${activeSlug}` : '#exhibits');
    render();
    try {
      await ensureLoaded();
      if (isOpen()) {
        if (activeSlug && !payload.exhibits.some((e) => e.slug === activeSlug)) {
          activeSlug = '';
          setHash('#exhibits');
        }
        render();
      }
    } catch (err) {
      if (isOpen()) {
        pop.textContent = '';
        pop.append(makeHeader('EXHIBITS', false), el('p', 'exh-prose', `Could not load exhibits: ${err.message || err}`));
      }
    }
  }

  return { open, close, isOpen };
}
