// PhysProof Live — Lazy Module Dossier & 3-Zone Split-Trust Renderer
// Loaded strictly on demand via import(assetUrl('/dossier_ui.js')) when inspecting a module.

const [{ COUNTS }, { MISSING, buildText, customAxioms, fig, fixed, has, percentOf, plain, sumOf }, { appendRichSpan }, plainTexts, { visualForModule }, { paperAt }] = await Promise.all([
  import(`./counts_generated.js${new URL(import.meta.url).search}`),
  import(`./figures.js${new URL(import.meta.url).search}`),
  import(`./rich_span.js${new URL(import.meta.url).search}`),
  import(`./plain_texts.js${new URL(import.meta.url).search}`),
  import(`./dossier_visuals.js${new URL(import.meta.url).search}`),
  import(`./papers.js${new URL(import.meta.url).search}`),
]);

const FLAG_TRANS_TAINT = 32;
const FLAG_GUARDED = 64;
const FLAG_ND = 128;
const FLAG_PERM_GAP = 1024;
const FLAG_UNSAFE = 2048;
const FLAG_PQ_LAW = 4096;
const FLAG_PQ_GROUNDED = 8192;
const FLAG_PQ_BRIDGE = 16384;
const FLAG_PQ_TEXT = 32768;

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
  let visualModal = null;
  let visualModalReturnId = ''; // the diagram, not its button: a dossier is drawn again when its data arrives, and the button is then a new one

  /** The button of a diagram as it stands on the page now. */
  const visualButton = (id, host = document) => [...(host.querySelectorAll?.('.md-vis-btn') || [])].find((b) => b.dataset.vis === id && b.getClientRects().length > 0);
  function returnFocusToVisual() {
    if (visualModalReturnId) visualButton(visualModalReturnId)?.focus();
    visualModalReturnId = '';
  }
  /** Draws a dossier anew. The keyboard focus stays on the button of its diagram. */
  function replaceBody(body, content) {
    const held = document.activeElement?.dataset?.vis;
    const inside = held && body.contains(document.activeElement);
    body.replaceChildren(content);
    if (inside) visualButton(held, body)?.focus({ preventScroll: true });
  }

  function ensureVisualModal() {
    if (visualModal) return visualModal;
    const dlg = el('dialog', 'md-vis-modal');
    dlg.setAttribute('aria-label', 'Expanded vector diagram');
    const hdr = el('div', 'md-vis-m-hdr');
    const titleEl = el('div', 'md-vis-m-title');
    const ctrls = el('div', 'md-vis-m-ctrls');
    const zoomBtn = el('button', 'btn md-vis-m-btn', 'ZOOM 1.6×');
    zoomBtn.type = 'button';
    const rawLink = extLink('#', 'RAW SVG ↗', 'btn md-vis-m-btn');
    const closeBtn = el('button', 'btn md-vis-m-btn', 'CLOSE ×');
    closeBtn.type = 'button';
    ctrls.append(zoomBtn, rawLink, closeBtn);
    hdr.append(titleEl, ctrls);

    const stage = el('div', 'md-vis-m-stage');
    const img = el('img', 'md-vis-m-img');
    img.width = 960;
    img.height = 640;
    img.decoding = 'async';
    stage.append(img);

    const capEl = el('div', 'md-vis-m-cap');
    dlg.append(hdr, stage, capEl);

    const setZoom = (on) => {
      stage.classList.toggle('is-zoomed', on);
      zoomBtn.textContent = on ? 'FIT VIEW' : 'ZOOM 1.6×';
      zoomBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    };
    const close = () => {
      setZoom(false);
      if (typeof dlg.close === 'function' && dlg.open) dlg.close();
      else dlg.removeAttribute?.('open');
      returnFocusToVisual();
    };
    zoomBtn.addEventListener('click', () => setZoom(!stage.classList.contains('is-zoomed')));
    img.addEventListener('click', () => setZoom(!stage.classList.contains('is-zoomed')));
    closeBtn.addEventListener('click', close);
    dlg.addEventListener('click', (ev) => { if (ev?.target === dlg) close(); });
    dlg.addEventListener('keydown', (ev) => { if (ev?.key === 'Escape') ev.stopPropagation(); });
    dlg.addEventListener('close', () => {
      setZoom(false);
      returnFocusToVisual();
    });
    document.body?.appendChild(dlg);
    visualModal = { dlg, titleEl, capEl, img, rawLink, setZoom, close };
    return visualModal;
  }

  function openVisualModal(vis) {
    const modal = ensureVisualModal();
    const url = ctx.assetUrl(vis.src);
    modal.titleEl.textContent = vis.title;
    modal.capEl.textContent = vis.caption;
    modal.img.src = url;
    modal.img.alt = vis.title;
    modal.rawLink.href = url;
    modal.setZoom(false);
    visualModalReturnId = vis.id;
    if (typeof modal.dlg.showModal === 'function') modal.dlg.showModal();
    else modal.dlg.setAttribute('open', '');
  }

  function appendVisualPanel(host, modPath, relPath = '') {
    const vis = visualForModule(modPath, relPath);
    if (!vis) return;
    const sec = panel('VECTOR DIAGRAM', 'dossier.visual', 'is-visual');
    sec.firstChild.append(el('span', 'md-chip is-pure', 'CLICK TO EXPAND ⤢'));
    const btn = el('button', 'md-vis-btn', null, 'dossier.visual');
    btn.type = 'button';
    btn.dataset.vis = vis.id;
    btn.setAttribute('aria-label', `Expand vector diagram: ${vis.title}`);
    const img = el('img', 'md-vis-thumb');
    img.src = ctx.assetUrl(vis.src);
    img.alt = vis.title;
    img.width = 960;
    img.height = 640;
    img.loading = 'lazy';
    img.decoding = 'async';
    const bar = el('span', 'md-vis-bar');
    bar.append(el('span', 'md-vis-cap', vis.caption), el('span', 'md-vis-cta', 'EXPAND ⤢'));
    btn.append(img, bar);
    btn.addEventListener('click', () => openVisualModal(vis));
    sec.append(btn);
    host.append(sec);
  }

  function ensureDossierCss() {
    if (dossierCssLoaded || typeof document === 'undefined') return;
    dossierCssLoaded = true;
    for (const [id, href] of [['lv-css-link', '/lean_viewer.css']]) {
      if (document.getElementById(id)) continue;
      const link = document.createElement('link');
      link.id = id;
      link.rel = 'stylesheet';
      link.href = ctx.assetUrl(href);
      document.head.appendChild(link);
    }
  }

  function el(tag, cls = '', text = null, tipKey = '') {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== null && text !== undefined) node.textContent = text;
    if (tipKey) node.dataset.tipKey = tipKey;
    return node;
  }

  /** A section with its heading as first child. */
  function panel(title, tipKey, cls = '') {
    const sec = el('section', `pn md-pn ${cls}`.trim());
    const hdr = el('h2', 'md-hdr');
    hdr.append(el('span', 'lab-t', title, tipKey));
    sec.append(hdr);
    return sec;
  }

  function actionButton(label, onClick, cls = '', tipKey = '') {
    const btn = el('button', `btn ${cls}`.trim(), label, tipKey);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  /** A name that opens something, set as text instead of as a framed button. */
  function linkButton(label, onClick, tipKey = '') {
    const btn = el('button', 'md-culp-btn', label, tipKey);
    btn.type = 'button';
    btn.addEventListener('click', onClick);
    return btn;
  }

  function extLink(href, label, cls = '') {
    const a = el('a', cls, label);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }

  function listOf(nodes) {
    const list = el('div', 'md-culp-list');
    list.append(...nodes);
    return list;
  }

  /** `heads` of [title, tip key, class]. */
  function tableOf(heads) {
    const table = el('table', 't-t');
    const row = el('tr');
    for (const [title, tipKey, cls] of heads) {
      const th = el('th', cls, title, tipKey);
      th.scope = 'col';
      row.append(th);
    }
    const head = el('thead');
    head.append(row);
    const body = el('tbody');
    table.append(head, body);
    return { table, body };
  }

  function rowOf(...cells) {
    const row = el('tr');
    row.append(...cells);
    return row;
  }

  const shortName = (name) => String(name || '').split('.').pop();
  /** Allows a line break after each dot and underscore of a long Lean name. */
  const breakable = (name) => name.replace(/([._])(?=.)/g, '$1\u200b');

  function pathHeading(path, tipKey = '') {
    const cut = path.lastIndexOf('.') + 1;
    const head = el('h1', 'md-path', null, tipKey);
    head.append(breakable(path.slice(0, cut)), el('span', 'h', breakable(path.slice(cut).replace(/([a-z0-9])(?=[A-Z])/g, '$1\u200b'))));
    return head;
  }

  /**
   * The closed line "In plain words" of a module. Its text is loaded when the pointer or the focus reaches the line, unless
   * the area is there already. A module without text has no such line.
   */
  function plainBox(row) {
    const box = el('details', 'md-plain');
    const fill = (text) => {
      box.hidden = text === null; // undefined: not loaded
      if (text && box.childNodes.length === 1) {
        box.append(el('span', 'pq-zone-b', 'ZONE B · PLAIN SUMMARY · NOT CHECKED BY LEAN'), el('p', 'md-prose', text.plain), el('p', 'md-prose-sub', text.goal));
      }
    };
    const load = () => plainTexts.loadPlain(row).then(fill);
    box.append(el('summary', '', 'In plain words', 'dossier.plain'));
    fill(plainTexts.peekPlain(row));
    for (const type of ['pointerenter', 'focusin', 'toggle']) box.addEventListener(type, load);
    return box;
  }

  function citationUrl(key) {
    const ck = String(key || '');
    if (ck.startsWith('doi:')) return `https://doi.org/${ck.slice(4)}`;
    return ck.startsWith('arxiv:') ? `https://arxiv.org/abs/${ck.slice(6)}` : '';
  }

  /** The text of a declaration up to its `:=`, `where` or first `|` case, as it stands in the file. */
  function signatureIn(source, decl) {
    const lines = source.split('\n');
    const start = lines.findIndex((line) => {
      const name = /^\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable|nonrec|partial|unsafe)\s+)*(?:theorem|lemma|def|abbrev|structure|class|inductive|instance|axiom|opaque)\s+([^\s:({[]+)/.exec(line)?.[1];
      return name && (decl === name || decl.endsWith(`.${name}`));
    });
    if (start < 0) return '';
    const out = [];
    for (const line of lines.slice(start, start + 40)) {
      const code = line.replace(/\s+--.*$/, '');
      const end = /(?:^|\s)(?::=|where\s*$)|^\s*\|\s/.exec(code);
      if (end) {
        if (code.slice(0, end.index).trim()) out.push(code.slice(0, end.index));
        return out.join('\n');
      }
      if (!code.trim() && out.length) return out.join('\n');
      out.push(code);
    }
    return ''; // no end found within 40 lines, so what was read is not known to be the whole signature
  }

  /** Reads the file by the same cached route as the source viewer and shows the signature of `decl` in it. */
  async function fillSignature(host, m, decl) {
    const cached = moduleEntryCache.get(m.path);
    const at = /\/blob\/([^/]+)\/(.+\.lean)$/.exec(m.url || '');
    let sig = cached?.signature;
    if (sig === undefined && at) {
      const res = await fetch(`/?src=${encodeURIComponent(at[2])}&repo=physproof&sha=${encodeURIComponent(at[1])}&format=json`, { headers: { Accept: 'application/json' } })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null);
      if (typeof res?.content !== 'string') return;
      sig = signatureIn(res.content, decl);
      if (cached) cached.signature = sig;
    }
    if (!sig) return;
    const [, before, name, after] = /^(.*?(?:theorem|lemma|def|abbrev|structure|class|inductive|instance|axiom|opaque)\s+)([^\s:({[]+)([\s\S]*)$/.exec(sig) || ['', '', '', sig];
    host.replaceChildren(el('span', 'md-kw', before), el('span', 'h', name), after);
    host.hidden = false;
  }

  function simplexBar(weights) {
    const sum = sumOf(weights, (w) => w);
    const parts = weights.map((w) => percentOf(w, sum));
    const [pctP, pctC, pctI] = parts.map((w) => fig(w, fixed(0, '%')));
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('class', 'md-v3-pci-svg');
    svg.dataset.tipKey = 'dossier.pci.simplex';
    svg.setAttribute('viewBox', '0 0 100 8');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', `Physics ${pctP}, Computation ${pctC}, Information ${pctI}`);
    let x = 0;
    parts.forEach((w, i) => {
      if (!(w > 0.05)) return;
      const rect = document.createElementNS(svgNs, 'rect');
      rect.setAttribute('x', x.toFixed(2));
      rect.setAttribute('y', '0');
      rect.setAttribute('width', w.toFixed(2));
      rect.setAttribute('height', '8');
      rect.setAttribute('class', `md-v3-pci-${'pci'[i]}`);
      svg.append(rect);
      x += w;
    });
    const leg = el('div', 'md-v3-pci-legend', null, 'dossier.pci.simplex');
    leg.append(el('span', 'md-v3-dot-p', `● P ${pctP}`), el('span', 'md-v3-dot-c', `● C ${pctC}`), el('span', 'md-v3-dot-i', `● I ${pctI}`));
    return [svg, leg];
  }

  function appendBadge(host, txt, cls = '') {
    const b = document.createElement('span');
    b.className = `badge ${cls}`.trim();
    b.textContent = txt;
    host.appendChild(b);
  }

  /** The five parts of the 100-point score as `reached / possible` with a bar, then the factor that scales their sum. */
  function scoreParts(gp) {
    const box = document.createElement('div');
    box.className = 'md-pci-parts';
    for (const [key, sub, label, max] of [
      ['s_k', 'K', 'KERNEL', 30], ['s_t', 'T', 'TOPOLOGY', 20], ['s_e', 'E', 'EVIDENCE', 20],
      ['s_b', 'B', 'BRIDGE', 15], ['s_l', 'L', 'LITERATURE', 15],
    ]) {
      const val = Number(gp[key]) || 0;
      const row = document.createElement('div');
      row.className = 'md-pci-part';
      row.dataset.tipKey = `dossier.pci.${key}`;
      const lbl = document.createElement('span');
      lbl.className = 'md-pci-lbl';
      const sym = document.createElement('sub');
      sym.textContent = sub;
      lbl.append('S', sym, ` ${label}`);
      const bar = document.createElement('meter');
      bar.max = max;
      bar.value = val;
      bar.setAttribute('aria-label', label);
      const num = document.createElement('span');
      num.className = 'md-pci-num';
      num.textContent = `${val.toFixed(1)} / ${max}`;
      row.append(lbl, bar, num);
      box.appendChild(row);
    }
    const eta = document.createElement('div');
    eta.className = 'md-pci-sum';
    eta.dataset.tipKey = 'dossier.pci.eta';
    const sum = gp.s_k + gp.s_t + gp.s_e + gp.s_b + gp.s_l;
    eta.textContent = `Σ ${sum.toFixed(1)} × η ${Number(gp.eta).toFixed(2)} = ${Number(gp.score).toFixed(1)}`;
    box.appendChild(eta);
    return box;
  }

  /** One element with a label (class `labelCls`) and its value (class `valueCls`). */
  function labelled(cls, label, labelCls, value, valueCls, tipKey = '') {
    const row = el('div', cls, null, tipKey);
    row.append(el('span', labelCls, label), el('div', valueCls, value));
    return row;
  }

  function appendContractRow(host, label, value, cls = '') {
    const row = labelled('md-line md-contract-row', label, 'lab-t md-ck', value, cls);
    host.append(row);
    return row.lastChild;
  }

  function appendKpis(host, cells) {
    for (const [k, v] of cells) host.appendChild(labelled('md-kpi', k, 'k', v, 'v'));
  }

  /** The newest live messages about this module, if there are any. */
  function appendRecentTraces(frag, modPath) {
    const tr = ctx.liveTracesByMod?.get(modPath);
    if (tr?.length) {
      const sec = panel(`LIVE TRACES · ${tr.length}`, 'dossier.sec.traces');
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
  }

  /** The topic tours that stop at this page: where it stands, and the way to the stops around it. */
  async function appendTours(host, modPath) {
    const slot = document.createElement('div');
    slot.className = 'md-slot';
    host.appendChild(slot);
    const { toursOf } = await import(ctx.assetUrl('/tours.js')).catch(() => ({}));
    for (const { tour, at } of toursOf?.(modPath) || []) {
      const card = panel(`TOUR · ${tour.title} · STOP ${at + 1} OF ${tour.stops.length}`, 'dossier.tour', 'is-tour');
      const nav = document.createElement('div');
      nav.className = 'md-culp-list';
      for (const [label, stop] of [['← BACK', tour.stops[at - 1]], ['NEXT →', tour.stops[at + 1]]]) {
        const id = stop && ctx.getPathToRowId()?.get(stop.module);
        if (id === undefined) continue;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'md-culp-btn';
        btn.textContent = `${label} ${stop.why}`;
        btn.setAttribute('aria-label', `${label === 'NEXT →' ? 'Next' : 'Previous'} stop of the tour: ${stop.why}`);
        btn.addEventListener('click', () => ctx.openModuleDossier(id));
        nav.appendChild(btn);
      }
      card.append(el('div', 'md-prose', tour.stops[at].why), el('div', 'md-prose-sub', tour.about), nav);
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
    if (Array.isArray(doc.summary) && doc.summary.length >= 3) {
      doc.summary = {
        plain_thesis: String(doc.summary[0] || ''),
        formal_envelope: String(doc.summary[1] || ''),
        proof_engine: String(doc.summary[2] || ''),
      };
    }
    const spdxLic = kt?.spdx?.license || '';
    if (Array.isArray(doc.literature) && doc.literature.length >= 4) {
      // A row without any entry is left out, and an empty cell says so: neither may read as a citation.
      const cited = (r) => (Array.isArray(r) && r.some(Boolean)
        ? { bib_key: String(r[0] || 'not recorded'), ref: String(r[1] || 'not recorded'), role: String(r[2] || 'not recorded') }
        : null);
      doc.literature = {
        lineage: {
          origin: cited(doc.literature[1]),
          direct_formalized_source: cited(doc.literature[4]),
          modern_refinements: (Array.isArray(doc.literature[5]) ? doc.literature[5] : []).map(cited),
        },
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
        e3_kernel_witnesses: Array.isArray(ek?.e3_witnesses) ? ek.e3_witnesses : [],
        // Same order as `_wire_benchmark` in scripts/metadata_v2.py.
        benchmarks: (Array.isArray(doc.empirical[5]) ? doc.empirical[5] : []).map((r) => ({
          experiment: r[0], method_apparatus: r[1], measured_value: r[2],
          error_budget: { stat_1sigma: r[3], sys_1sigma: r[4] },
          agreement_sigma: r[5], year: r[6], bib_key: r[7], citation_key: r[8], indirect_downstream: Boolean(r[9]),
        })),
        regime_and_breakdown: {
          validity_envelope: String(doc.empirical[3] || ''),
          where_idealization_breaks: Array.isArray(doc.empirical[4]) ? doc.empirical[4] : [],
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
        license_signal: !spdxLic ? null : spdxLic === 'CC0-1.0' ? 'CC0-1.0:ai-train=yes' : 'Apache-2.0:attribution-required',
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
    if (moduleEntryCache.has(modPath)) moduleEntryCache.delete(modPath);
    moduleEntryCache.set(modPath, { entry, head_sha: headSha });
    while (moduleEntryCache.size > MAX_CACHED_MODULES) {
      moduleEntryCache.delete(moduleEntryCache.keys().next().value);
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
      dossierShardCache.delete(dossierShardCache.keys().next().value);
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
    const inPlainWords = plainBox(m); // one for both passes, so that it stays open

    const renderBody = (dossierEntry, shardDoc, missingFile = null) => {
      if (targetEl ? targetEl.dataset.dossierModId !== String(modId) : ctx.getOpenDossierId() !== modId) return;
      const proofMap = ctx.getProofMap();
      const bibByKey = ctx.getBibByKey();
      const formalizationMeta = ctx.getFormalizationMeta();
      const pathToRowId = ctx.getPathToRowId();
      const mTags = ctx.getTagsByModPath().get(m.path) || [];
      const mScopes = ctx.getScopesByModPath().get(m.path) || [];
      const pr = proofMap.get(m.path);
      const silMatch = ctx.siliconTheoryMap.get(m.path);
      const shardMod = shardDoc?.modules?.[m.path] || moduleEntryCache.get(m.path)?.entry || null;
      if (shardDoc?.modules?.[m.path]) cacheModuleEntry(m.path, shardDoc.modules[m.path], shardDoc.head_sha || '');
      const kt = shardMod?.kernel_truth || {};
      const ek = shardMod?.empirical_kernel || {};
      const rd = hydrateWireDossierJs(shardMod?.research_dossier || null, m.path, kt, ek);
      const ped = rd?.pedagogy || {};
      const rl = rd?.ai_rlvr || null;
      const con = kt.constructivity || {};
      const pm = kt.proof_mass || {};
      const prof = kt.profiler || {};
      const topo = kt.topology || {};
      const ea = kt.epistemic_audit || {};

      const openModule = (path) => {
        const id = pathToRowId?.get(path);
        if (id !== undefined && id !== null) ctx.openModuleDossier(id);
        else ctx.openLeanViewer?.(path);
      };
      /** Click opens the page of the module, Shift+click its source. */
      const moduleLink = (path, label = path.replace(/^PhysProof\./, '')) => {
        const btn = linkButton(breakable(label), (ev) => (ev.shiftKey ? ctx.openLeanViewer?.(path) : openModule(path)));
        btn.dataset.leanMod = path;
        btn.title = `${path} · Shift+click: Lean source`;
        return btn;
      };
      const declLink = (decl, label, path = m.path, tipKey = '') => {
        const short = shortName(decl);
        const btn = linkButton(label, () => ctx.openLeanViewer?.(path, short ? { decl: short } : {}), tipKey);
        btn.dataset.leanMod = path;
        if (short) btn.dataset.leanDecl = decl;
        return btn;
      };
      /** `edges` of { path, constUses, typeUses }, most used first; the rest unfolds on a press. graph.bin holds typeUses in one byte, so 255 there means 255 or more. */
      const edgeTable = (edges, name, from = 'md-shard') => {
        const list = [...edges].sort((a, b) => b.constUses - a.constUses);
        const { table, body } = tableOf([[name, 'dossier.edge.module'], ['CONST', 'dossier.edge.const', 'r'], ['TYPE', 'dossier.edge.type', 'r'], ['δ', 'dossier.edge.depth', 'r']]);
        table.classList.add('md-edges');
        const top = list[0]?.constUses || 1;
        const add = (e) => {
          const uses = el('td', `${from} md-use r`);
          const bar = el('meter');
          bar.max = top;
          bar.value = e.constUses;
          bar.setAttribute('aria-label', 'Constant uses');
          uses.append(bar, plain(e.constUses));
          const first = el('td');
          first.append(moduleLink(e.path));
          body.append(rowOf(first, uses, el('td', `${from} r`, `${plain(e.typeUses)}${e.typeUses === 255 && e.id !== undefined ? '+' : ''}`), el('td', 'md-depth r', rows[pathToRowId?.get(e.path)]?.depthStr || MISSING)));
        };
        list.slice(0, 8).forEach(add);
        if (list.length <= 8) return [table];
        const more = linkButton(`+${list.length - 8}`, () => { list.slice(8).forEach(add); more.remove(); }, 'dossier.edge.more');
        return [table, more];
      };

      const frag = document.createDocumentFragment();
      const heading = pathHeading(m.path);
      heading.dataset.leanMod = m.path;
      frag.append(heading, el('div', 'md-desc', m.desc || 'Lean 4 module', 'dossier.header'), inPlainWords);
      if (missingFile) frag.append(el('div', 'md-desc', `${missingFile} could not be read, so the details of this module are not shown.`));

      const axRaw = kt.axioms;
      const nonStdAx = customAxioms(axRaw);
      const badges = el('div', 'md-badges');
      const addBadge = (txt, cls) => appendBadge(badges, txt, cls);
      if (m.sorrys > 0) addBadge(`ROOT SORRY:${m.sorrys} · BLAST ↓${m.blast}`, 'c-sorry');
      else if (m.axioms > 0) addBadge(`ROOT AXIOM:${m.axioms} · BLAST ↓${m.blast}`, 'c-ax');
      // The flag follows the imports of files. Lean's list follows the proofs of every theorem and definition in this file.
      else if ((m.flags & FLAG_TRANS_TAINT) && nonStdAx?.length === 0 && con.prop_total > 0) {
        addBadge('OPEN IMPORTS · STANDARD AXIOMS ONLY');
        badges.lastChild.title = 'A file that this module imports, directly or further up, has an open proof or an axiom of the project. Lean lists only its standard axioms for the theorems of this module, so none of them depends on such a gap.';
      } else if (m.flags & FLAG_TRANS_TAINT) addBadge(`TRANSITIVELY TAINTED · ${m.debtHop} HOP${m.debtHop === 1 ? '' : 'S'}`, 'c-sorry');
      else if (m.vendored) addBadge('VENDORED CLOSURE');
      else addBadge('✓ 100% TRANSITIVE KERNEL PURE', 'c-pure');
      if (m.flags & FLAG_GUARDED) addBadge(`assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}`, 'c-pure');
      if (m.flags & FLAG_ND) addBadge('! native_decide (compiler trust)', 'c-ax');
      if (m.flags & FLAG_UNSAFE) addBadge('! UNSAFE', 'c-ax');
      if (m.flags & FLAG_PERM_GAP) addBadge('OPEN PROBLEM / FORMALIZATION GAP', 'c-sorry');
      if (m.scopeGrade) addBadge(`SCOPE · ${m.scopeGrade.toUpperCase()}`, ctx.scopeGradeClass(m.scopeGrade));
      if (pr) addBadge('NANODA_LIB WASM VERIFIABLE', 'c-pure');
      if (silMatch) addBadge(`SILICON · ${silMatch.label.toUpperCase()}`, 'c-live');
      frag.append(badges);

      const acts = el('div', 'md-actions');
      if (pr) acts.append(actionButton(`VERIFY KERNEL (${pr.key})`, () => ctx.ensureKernelDrawer(true, pr), 'btn-verify'));
      if (silMatch) acts.append(actionButton(`SILICON (${silMatch.label})`, () => ctx.openSiliconView(silMatch.block, 'block'), 'btn-verify'));
      if (acts.childNodes.length) frag.append(acts);

      // One flow of panels. The browser breaks it into two columns when the drawer is wide enough.
      const flow = el('div', 'md-flow');
      frag.append(flow);

      // ---------- STATEMENT: the formula, the claim in words, the Lean signature ----------
      const headline = rl?.headline_decl || kt.headline_scopes?.[0]?.decl || '';
      if (ped.key_equation_ascii || rd?.summary?.plain_thesis || headline) {
        const st = panel('STATEMENT', 'dossier.statement', 'is-statement');
        if (ped.key_equation_ascii) st.append(el('pre', 'fx-t md-eq', ped.key_equation_ascii));
        if (rd?.summary?.plain_thesis && rd.summary.plain_thesis !== m.desc) st.append(el('p', 'md-prose', rd.summary.plain_thesis));
        if (headline) {
          st.append(declLink(headline, `⊢ ${breakable(headline.replace(/^PhysProof\./, ''))}`, m.path, 'dossier.rlvr_decl'));
          const sig = el('pre', 'md-sig', null, 'dossier.signature');
          sig.hidden = true;
          st.append(sig);
          fillSignature(sig, m, headline);
        }
        const method = `${rd?.summary?.formal_envelope || ''} ${rd?.summary?.proof_engine || ''}`.trim();
        if (method) st.append(el('p', 'md-prose-sub', method, 'dossier.method'));
        flow.append(st);
      }

      // ---------- VECTOR DIAGRAM: clickable full-resolution OLED expansion ----------
      appendVisualPanel(flow, m.path);

      // ---------- KERNEL: what the proofs assume, with the fingerprints of the axiom closure and of the signatures ----------
      const kernel = panel('KERNEL · ASSUMPTIONS', 'dossier.sec.contract', 'md-contract');
      kernel.firstChild.append(extLink(meta?.trust_surface?.physproof?.trust_url || 'https://github.com/mischa-thisness/PhysProof/blob/main/TRUST.md', 'TRUST.md ↗', 'st-link'));
      const addContractRow = (label, value, cls) => appendContractRow(kernel, label, value, cls);
      const contractIsStandardAxioms = nonStdAx?.length === 0;
      const guardTxt = m.flags & FLAG_GUARDED ? `assert_pure_kernel${dossierEntry?.guards ? ` ×${dossierEntry.guards}` : ''}` : '';
      if (nonStdAx) {
        const cell = addContractRow('AXIOMS', axRaw.length ? '' : '0 axioms (pure intuitionistic kernel)', axRaw.length ? 'md-chip-row' : 'c-pure');
        for (const ax of axRaw) {
          const std = !nonStdAx.includes(ax);
          const sorry = ax === 'sorryAx';
          cell.append(el('span', `md-chip ${std ? 'is-pure' : sorry ? 'is-warn' : 'is-err'}`, ax, `dossier.chip.${std ? 'std_axiom' : sorry ? 'sorry_ax' : 'custom_axiom'}`));
        }
        if (guardTxt) cell.append(el('span', 'md-chip', guardTxt, 'dossier.guard'));
      } else {
        let axSummary;
        let axCls = 'c-pure';
        if (m.sorrys > 0 || m.axioms > 0 || (m.flags & FLAG_TRANS_TAINT)) {
          const bits = [];
          if (m.sorrys > 0) bits.push(`${m.sorrys} local sorry`);
          if (m.axioms > 0) bits.push(`${m.axioms} custom axiom`);
          if (m.flags & FLAG_TRANS_TAINT) bits.push(`tainted ${m.debtHop} hop${m.debtHop === 1 ? '' : 's'} upstream`);
          axSummary = bits.join(' · ');
          axCls = m.sorrys > 0 || (m.flags & FLAG_TRANS_TAINT) ? 'c-sorry' : 'c-ax';
        } else {
          axSummary = `${m.vendored ? 'Vendored external closure' : 'No sorry, no custom axiom, no tainted import'} · list of axioms not loaded`;
        }
        addContractRow('AXIOMS', `${axSummary}${guardTxt ? ` · ${guardTxt}` : ''}`, axCls);
      }
      const prints = kt.fingerprints || {};
      for (const [label, hash, tip] of [['CLOSURE', prints.axiom_closure_sha256, 'dossier.hash.closure'], ['SIGNATURES', prints.decl_sig_sha256, 'dossier.hash.signatures']]) {
        if (!hash) continue;
        const cell = addContractRow(label, `sha256 ${hash.slice(0, 16)}…`);
        cell.parentElement.dataset.tipKey = tip;
        cell.parentElement.dataset.tipLive = hash;
      }

      const ppTs = meta?.trust_surface?.physproof || {};
      const repoEscapes = [ppTs.implemented_by, ppTs.csimp, ppTs.extern, ppTs.unsafe, ppTs.native_decide_hits];
      const [implBy, csimp, extern, unsafe, nativeDecide] = repoEscapes.map(plain);
      addContractRow(
        'ESCAPES',
        (m.flags & FLAG_UNSAFE)
          ? 'UNSAFE declaration present (flagged)'
          : (m.flags & FLAG_ND)
            ? `Pinned native_decide (Lean compiler trust · ${nativeDecide}/${plain(ppTs.native_decide_ceiling)} repo ceiling) · ${plain(ppTs.forbidden_total)} impl_by/csimp/extern`
            : `Whole repository: ${implBy} impl_by · ${csimp} csimp · ${extern} @[extern] · ${unsafe} unsafe · ${nativeDecide} native_decide`,
        (m.flags & (FLAG_ND | FLAG_UNSAFE)) ? 'c-ax' : repoEscapes.every((n) => n === 0) ? 'c-pure' : ''
      );
      // The ledger panel below holds the grades; without one, this row says why.
      if (m.flags & FLAG_PERM_GAP) addContractRow('SCOPE', 'Permanent research frontier (PermanentSorryRegistry.lean) — intentionally open', 'c-sorry');
      else if (!mScopes.length && m.sorrys > 0) addContractRow('SCOPE', `Active formalization debt (${m.sorrys} sorry · blast ↓${m.blast})`, 'c-sorry');
      else if (!mScopes.length) addContractRow('SCOPE', `Compiled Lean 4 theorem module · 0 local sorry · ${m.theorems} theorems`, 'c-pure');
      if (pr) addContractRow('PLANE', `Plane W (Browser Wasm) · nanoda_lib independent closure (${pr.key})`, 'c-pure');
      else if (silMatch) addContractRow('PLANE', `Plane W + B3 Silicon Bridge · ${silMatch.label} (${silMatch.block})`, 'c-live');
      else addContractRow('PLANE', `Plane C (Lean ${COUNTS.lean_version} + Mathlib CI kernel)`);
      if (kt.spdx) {
        const up = kt.spdx.upstream_repo?.replace(/^https?:\/\/github\.com\//, '');
        const cell = addContractRow('LICENSE', up ? '' : kt.spdx.license || MISSING);
        cell.parentElement.dataset.tipKey = 'dossier.chip.spdx';
        if (up) cell.append(extLink(kt.spdx.upstream_commit ? `https://github.com/${up}/tree/${kt.spdx.upstream_commit}` : kt.spdx.upstream_repo, `${kt.spdx.license} · ${up}@${(kt.spdx.upstream_commit || '').slice(0, 8)} ↗`, 'st-link'));
      }
      if (dossierEntry?.culprits?.length) {
        kernel.append(el('span', 'lab-t c-sorry', `TAINTED BY · ${dossierEntry.culprits.length}`, 'dossier.sec.culprits'), listOf(dossierEntry.culprits.map((path) => moduleLink(path))));
      }
      if (ea.degenerate_signals?.length) {
        const dBox = el('div', 'md-note c-sorry', null, 'dossier.degen');
        const listed = ea.degenerate_signals.map((d) => `${shortName(d.decl || 'unnamed statement')} [${findingsOf(d)}]`);
        appendRichSpan(dBox, `ProbeDegenerate (${listed.length}): ${listed.join(' · ')}`);
        kernel.append(dBox);
      }
      flow.append(kernel);

      // ---------- ZONE 1.5: PROOF QUALITY & PHYSICAL REALITY (PPL3 bits 12..15 + quality.wasm) ----------
      const pqBits = (m.flags || 0) & (FLAG_PQ_LAW | FLAG_PQ_GROUNDED | FLAG_PQ_BRIDGE | FLAG_PQ_TEXT);
      const pqMeta = kt.proof_quality || null;
      if (pqBits || pqMeta) {
        const pqSec = panel('PROOF QUALITY & PHYSICAL REALITY', 'dossier.zone.kernel', 'md-pq-card');
        pqSec.id = 'md-proof-quality';
        const pqPop = ((pqBits & FLAG_PQ_LAW) ? 1 : 0) + ((pqBits & FLAG_PQ_GROUNDED) ? 1 : 0) + ((pqBits & FLAG_PQ_BRIDGE) ? 1 : 0) + ((pqBits & FLAG_PQ_TEXT) ? 1 : 0);
        pqSec.firstChild.append(el('span', `md-chip ${pqPop >= 3 ? 'is-pure' : ''}`.trim(), `${pqPop}/4 PILLAR BITS`));
        const strip = el('div', 'md-pq-strip');
        for (const [bit, label] of [
          [FLAG_PQ_LAW, 'P1 LAW/SCALE'],
          [FLAG_PQ_GROUNDED, 'P2/P3 GROUNDED'],
          [FLAG_PQ_BRIDGE, 'P4 COPB BRIDGE'],
          [FLAG_PQ_TEXT, 'P5 TEXT FIDELITY'],
        ]) {
          const on = (pqBits & bit) !== 0;
          strip.append(el('span', `md-chip ${on ? 'is-pure' : ''}`.trim(), `${on ? '✓' : '·'} ${label}`));
        }
        pqSec.append(strip);
        if (pqMeta?.scope_vector) {
          const sv = pqMeta.scope_vector;
          pqSec.append(labelled('md-line', 'SCOPE VECTOR', 'lab-t', [sv.generality, sv.canonical_object, sv.hypothesis_load, sv.empirical_leaf, sv.target_binding].filter(Boolean).join(' · '), 'md-prose-sub'));
        }
        const pqActs = el('div', 'md-actions');
        pqActs.append(actionButton('RUN IN #QUALITY/SANDBOX ↗', () => ctx.switchView?.('quality', 'sandbox')));
        pqActs.append(actionButton('OPEN #QUALITY/MATRIX ↗', () => ctx.switchView?.('quality', 'matrix')));
        pqSec.append(pqActs);
        flow.append(pqSec);
      }

      // ---------- METRICS ----------
      const metrics = panel('METRICS', 'dossier.zone.kernel');
      const grid = el('div', 'md-kpis');
      const share = (part, total) => `${plain(part)}/${plain(total)} (${fig(percentOf(part, total), fixed(0, '%'))})`;
      appendKpis(grid, [
        ['LOC', m.locStr],
        ['THMS / DECLS', `${m.theorems}/${m.decls} (${m.thmPctStr})`],
        ['PROOF DEPTH', `${m.depthStr} / L${plain(meta?.stats?.max_depth)}`],
        ['IN / OUT', m.impStr],
        ['BLAST / CONE', m.blastStr],
        ['AGE / CHURN', `${m.ageStr} · ${m.commits} rev`],
      ]);
      if (shardMod) {
        appendKpis(grid, [
          ['EXPR DAG', fig(pm.expr_dag_nodes, ctx.fmtCompactNum)],
          ['PROOF/STMT', `${fig(pm.proof_to_stmt_ratio, fixed(1, '×'))} · u${plain(pm.max_universe)}`],
          ['ELAB / KERN', prof.profiled ? `${ctx.fmtMsCompact(prof.elab_ms)} / ${ctx.fmtMsCompact(prof.kernel_ms)}` : MISSING],
          ['NANODA EST', pm.nanoda_closure_est_kb ? `~${ctx.fmtCompactNum(pm.nanoda_closure_est_kb)} KB` : MISSING],
          ['BLAST / REV', `↓${plain(topo.blast_size)} / ↑${plain(topo.reverse_blast_size)}`],
          ['TYPE HUB / PR', `${plain(topo.type_pagerank_q16 ?? topo.pagerank_q16)}${topo.articulation_point ? ' · AP' : ''}`],
          ['DATA COMPUTABILITY', con.data_total === 0 ? 'Prop-only' : share(con.data_computable, con.data_total)],
          ['PROP CONSTRUCTIVE', con.prop_total === 0 ? '0 thms' : share(con.prop_constructive, con.prop_total)],
          ['EXTRACT CLASS', String(con.extract_class || MISSING).replace(/_/g, ' ')],
          ['FINITE DOM', fig(percentOf(con.finite_domain_ratio, 1), fixed(0, '%'))],
        ]);
      }
      metrics.append(grid);
      const cb = ctx.colabByMod.get(m.path);
      if (cb) metrics.append(el('div', 'md-prose-sub', buildText(cb)));
      flow.append(metrics);

      // ---------- SCOPE: what the headline theorems cover, and what they leave out ----------
      if (mScopes.length) {
        const sec = panel(`SCOPE LEDGER · ${mScopes.length}`, 'dossier.sec.scope');
        for (const sc of mScopes) {
          const item = el('div', 'md-item');
          const top = el('div', 'md-item-top');
          top.append(el('span', `badge ${ctx.scopeGradeClass(sc.grade)}`.trim(), sc.grade.toUpperCase()), declLink(sc.decl, breakable(sc.decl.replace(/^PhysProof\./, ''))));
          item.append(top);
          if (sc.detail) item.append(el('div', 'md-prose', sc.detail));
          const open = kt.headline_scopes?.find((h) => h.decl === sc.decl)?.not_verified;
          if (open) item.append(labelled('md-line', 'NOT COVERED', 'lab-t c-sorry', open, 'md-prose-sub', 'dossier.not_verified'));
          if (sc.source) item.append(el('div', 'md-prose-sub', `Source: ${sc.source}`));
          if (sc.axioms?.length) item.append(el('div', 'md-prose-sub c-ax', `Non-std axioms (${sc.axioms.length}): ${sc.axioms.join(', ')}`));
          else if (sc.axioms && !contractIsStandardAxioms) item.append(el('div', 'md-prose-sub', 'Kernel axioms: standard only (propext, Classical.choice, Quot.sound)'));
          sec.append(item);
        }
        flow.append(sec);
      }

      // ---------- NECESSITY: which hypothesis carries what ----------
      const guards = ea.adversarial_guards || [];
      if (rd?.counterfactuals?.length || guards.length) {
        const sec = panel('HYPOTHESES · NECESSITY', 'dossier.sec.counterfactuals');
        if (rd?.counterfactuals?.length) {
          const { table, body } = tableOf([['Hypothesis / Binder'], ['What Breaks If Dropped'], ['Verify']]);
          table.classList.add('md-wide');
          for (const cf of rd.counterfactuals) {
            const hyp = el('td', 'h', cf.hypothesis_label || 'Hypothesis');
            if (cf.formal_binder) hyp.append(el('div', 'md-prose-sub', breakable(cf.formal_binder)));
            const wMod = cf.witness_module || m.path;
            const act = el('div', 'md-v3-cf-acts');
            act.append(declLink(cf.kernel_witness_decl || '', cf.kernel_witness_decl ? 'WITNESS ⊢' : 'BINDER ⊢', wMod, 'dossier.cf_witness'));
            // Only a browser proof of the witness itself verifies the counterexample.
            const wasmPr = cf.kernel_witness_decl && (proofMap.all || []).find((p) => p.decl === cf.kernel_witness_decl);
            if (wasmPr) act.append(actionButton('VERIFY COUNTEREXAMPLE', () => ctx.ensureKernelDrawer(true, wasmPr), 'btn-verify', 'dossier.verify_counterexample'));
            const cell = el('td');
            cell.append(act);
            body.append(rowOf(hyp, el('td', '', cf.what_breaks_if_dropped || ''), cell));
          }
          sec.append(table);
        }
        if (guards.length) {
          sec.append(el('span', 'lab-t', `ADVERSARIAL GUARDS · ${guards.length}`, 'dossier.guards'), listOf(guards.slice(0, 12).map((g) => declLink(g, shortName(g)))));
        }
        flow.append(sec);
      }

      // ---------- USES and USED BY ----------
      const semEdges = kt.semantic_edges || [];
      if (semEdges.length) {
        const typed = semEdges.every((e) => has(e.type_uses)) ? semEdges.filter((e) => e.type_uses > 0).length : undefined;
        const sec = panel(`USES · ${semEdges.length} (${plain(typed)} IN STATEMENTS) · ${plain(sumOf(semEdges, (e) => e.const_uses))} CONST`, 'dossier.sec.uses');
        sec.append(...edgeTable(semEdges.map((e) => ({ path: e.target, constUses: e.const_uses, typeUses: e.type_uses })), 'MODULE'));
        const impAudit = [...new Set([...(topo.candidate_redundant_imports || []), ...(topo.candidate_zero_use_imports || [])])];
        if (impAudit.length) sec.append(el('span', 'lab-t', `IMPORT AUDIT · ${impAudit.length}`, 'dossier.sec.imp_audit'), listOf(impAudit.slice(0, 12).map((path) => moduleLink(path))));
        flow.append(sec);
      }
      const usedBySlot = el('div', 'md-slot');
      flow.append(usedBySlot);

      // ---------- GUT-PCI: five part scores, and the weights of physics, computation and information ----------
      const gp = kt.gut_pci || null;
      const upci = rd?.unification_pci || null;
      if (gp || upci) {
        const pillar = String(gp?.pillar || upci?.primary_pillar || MISSING).toUpperCase();
        const role = String(gp?.role || upci?.unification_role || MISSING).replace(/_/g, ' ').toUpperCase();
        const sec = panel(`GUT-PCI · ${pillar}`, 'dossier.pci.hdr');
        sec.firstChild.append(el('span', 'md-chip', `${fig(gp?.score, fixed(1))} / 100 · ${role}`, 'dossier.pci.score'));
        sec.append(...simplexBar(gp?.weights?.length === 3 ? gp.weights : [upci?.physics_weight, upci?.computation_weight, upci?.information_weight]));
        if (gp && gp.s_k != null) sec.append(scoreParts(gp));
        const bridges = (upci?.cross_pillar_bridges || []).filter((b) => b?.target_module).slice(0, 3);
        if (bridges.length) {
          sec.append(listOf(bridges.map((b) => {
            const btn = moduleLink(b.target_module, `⇄ ${b.target_module.replace(/^PhysProof\./, '')}`);
            btn.dataset.tipKey = 'dossier.cross_bridge';
            if (b.mechanism) btn.dataset.tipLive = b.mechanism;
            return btn;
          })));
        }
        flow.append(sec);
      }

      // ---------- EVIDENCE and FALSIFIER ----------
      if (shardMod) {
        const tier = rd?.empirical?.tier || ek.tier || 'E0';
        const modality = rd?.empirical?.modality || (tier === 'E3' ? 'direct_experiment' : 'none');
        const witnesses = rd?.empirical?.e3_kernel_witnesses?.length ? rd.empirical.e3_kernel_witnesses : ek.e3_witnesses || [];
        const sec = panel('EVIDENCE', 'dossier.zone.empirical');
        sec.firstChild.append(el('span', `md-chip ${tier === 'E3' || tier === 'E4' ? 'is-pure' : ''}`.trim(), `${tier} · ${modality.replace(/_/g, ' ').toUpperCase()}`));
        const regime = rd?.empirical?.regime_and_breakdown || {};
        const upgrade = regime.missing_omnibus_upgrade;
        if (rd?.epistemic_audit?.permanent_e3_ceiling) {
          sec.append(el('div', 'md-note c-sorry', `PERMANENT E3 CEILING: ${upgrade?.auto_clear_when || rd.epistemic_audit.audit_notes || 'Ineligible for E3 promotion (toy_model / open problem).'}`, 'dossier.ceiling'));
        }
        if (rd?.empirical?.benchmarks?.length) {
          const { table, body } = tableOf([['Experiment'], ['GUM Measured'], ['Against the theorem'], ['Source']]);
          table.classList.add('md-wide');
          for (const b of rd.empirical.benchmarks) {
            const name = el('td', 'h', `${b.experiment}${b.year ? ` (${b.year})` : ''}${b.indirect_downstream ? ' [indirect]' : ''}`);
            name.title = String(b.method_apparatus || '');
            const src = el('td');
            const url = citationUrl(b.citation_key);
            if (url) src.append(extLink(url, `${b.bib_key} ↗`, 'g-ref-chip'));
            else src.textContent = b.bib_key || b.citation_key || '';
            body.append(rowOf(name, el('td', '', measuredText(b)), el('td', '', String(b.agreement_sigma || '')), src));
          }
          sec.append(table);
        }
        if (witnesses.length) {
          sec.append(el('span', 'lab-t', `KERNEL WITNESSES · ${witnesses.length}`, 'dossier.witnesses'));
          const byTheorem = new Map();
          for (const w of witnesses) {
            const vt = w.validation_theorem || w.validationTheorem || '';
            if (!byTheorem.has(vt)) byTheorem.set(vt, []);
            byTheorem.get(vt).push(w);
          }
          for (const [vt, uses] of [...byTheorem].slice(0, 5)) {
            const row = el('div', 'md-e3-card');
            row.append(declLink(vt, `✓ ${breakable(shortName(vt))}`, uses[0].validation_module || uses[0].validationModule || m.path));
            for (const w of uses) {
              row.append(el('div', 'md-prose-sub', breakable(`${shortName(w.theory_decl || w.theoryDecl)} ↔ ${shortName(w.measurement_decl || w.measurementDecl)}`) + ` (${w.citation_key || (w.doi ? `doi:${w.doi}` : '')})`));
            }
            sec.append(row);
          }
          if (byTheorem.size > 5) sec.append(el('div', 'md-prose-sub', `+${byTheorem.size - 5} theorems`));
        } else if (tier === 'E0' && !rd?.empirical?.benchmarks?.length) {
          sec.append(el('div', 'md-prose-sub', 'No observable and no laboratory benchmark claimed.'));
        }
        if (regime.validity_envelope) sec.append(labelled('md-line', 'VALID', 'lab-t', regime.validity_envelope, 'md-prose-sub', 'dossier.valid'));
        if (regime.where_idealization_breaks?.length) sec.append(labelled('md-line', 'BREAKS', 'lab-t', regime.where_idealization_breaks.join(' · '), 'md-prose-sub', 'dossier.breaks'));
        if (upgrade?.status === 'open') {
          sec.append(el('div', 'md-note', `E2 → E3 UPGRADE TARGET (${upgrade.target_validation_module || 'Validation/'}): ${upgrade.bridge_theorem_sketch || upgrade.auto_clear_when || ''}`, 'dossier.upgrade'));
        }
        flow.append(sec);

        if (rd?.metrology_si) {
          const msi = rd.metrology_si;
          const fp = msi.falsification_protocol || {};
          const si = panel('FALSIFIER · SI METROLOGY', 'dossier.zone.si');
          for (const [k, v] of [
            ['REFUTED IF', fp.refuting_outcome],
            ['INEQUALITY', fp.observable_inequality],
            ['APPARATUS', fp.apparatus_class],
            ['SI DIMENSIONS', msi.si_dimensions],
            ['CODATA / PDG', msi.codata_or_pdg_anchor],
            ['LAB SCALE', msi.characteristic_lab_scale],
            ['BREAKDOWN', msi.breakdown_scale],
          ]) if (v) si.append(labelled('md-line', k, 'lab-t', String(v), k === 'REFUTED IF' ? 'h' : '', 'dossier.si_cell'));
          if (fp.executable_check_ref) {
            // The compact form has the names in camelCase. The check need not be the first witness of the module.
            const e3Of = (w) => w?.validation_module || w?.validationModule;
            const e3List = rd.empirical?.e3_kernel_witnesses || [];
            const checkMod = e3Of(e3List.find((w) => String(w.validation_theorem || w.validationTheorem || '').split('.').pop() === shortName(fp.executable_check_ref)))
              || e3Of(e3List[0]) || e3Of(rd.empirical?.corpus_validation_links?.[0]) || m.path;
            si.append(declLink(fp.executable_check_ref, `CHECK ⊢ ${shortName(fp.executable_check_ref)}`, checkMod, 'dossier.si_check'));
          }
          flow.append(si);
        }
      }

      // ---------- INTUITION and the gap between the paper and the kernel ----------
      const glossary = ped.glossary_anchors || [];
      if (ped.physical_picture || ped.paper_vs_kernel_trap || ped.try_it || glossary.length) {
        const sec = panel('PAPER ⟷ KERNEL', 'dossier.sec.pedagogy');
        sec.firstChild.append(el('span', 'pq-zone-b', 'ZONE B · PROSE · NOT CHECKED BY LEAN'));
        if (ped.physical_picture) sec.append(el('p', 'md-prose', ped.physical_picture));
        if (ped.try_it) sec.append(labelled('md-line', 'TRY IT', 'lab-t', ped.try_it, 'md-prose-sub', 'dossier.try_it'));
        if (ped.paper_vs_kernel_trap) sec.append(labelled('md-line', 'TRAP', 'lab-t c-sorry', ped.paper_vs_kernel_trap, 'md-prose', 'dossier.trap'));
        if (glossary.length) {
          sec.append(listOf(glossary.map((id) => linkButton(`#glossary/${id}`, () => { window.location.hash = `#glossary/${encodeURIComponent(id)}`; }, 'dossier.gloss_anchor'))));
        }
        flow.append(sec);
      }
      if (rd) appendTours(flow, m.path);

      // ---------- DECLARATIONS ----------
      const declNames = kt.decl_names || [];
      if (declNames.length) {
        const sec = panel(`DECLARATIONS · ${declNames.length}`, 'dossier.sec.decls');
        const links = (names) => names.map((dn) => {
          const btn = declLink(dn, breakable(shortName(dn)));
          btn.title = `Jump to ${dn} in ${m.path}`;
          return btn;
        });
        const list = listOf(links(declNames.slice(0, 18)));
        sec.append(list);
        if (declNames.length > 18) {
          const more = linkButton(`+${declNames.length - 18}`, () => { list.append(...links(declNames.slice(18))); more.remove(); }, 'dossier.edge.more');
          sec.append(more);
        }
        flow.append(sec);
      }

      // ---------- SOURCES: permanent ids, papers, history, other provers ----------
      const lin = rd?.literature?.lineage;
      const parity = rd?.literature?.ecosystem_parity;
      if (mTags.length || lin || parity) {
        const sec = panel(`SOURCES${mTags.length ? ` · ${mTags.length} PP` : ''}`, 'dossier.zone.research');
        for (const b of shardMod?.drift?.badges?.length ? shardMod.drift.badges : shardMod ? ['LAYER-2 ONLY'] : []) {
          sec.firstChild.append(el('span', `md-chip ${b === 'FRESH' ? 'is-pure' : b === 'LAYER-2 ONLY' ? '' : 'is-err'}`.trim(), b));
        }
        for (const t of mTags) {
          const item = el('div', 'md-item');
          const top = el('div', 'md-item-top');
          top.append(el('span', 'g-tag-id', t.id), el('span', 'h', `${t.label} (${t.tier})`));
          if (t.scope?.grade) {
            const sb = el('span', `badge ${ctx.scopeGradeClass(t.scope.grade)}`.trim(), t.scope.grade);
            sb.title = t.scope.detail || '';
            top.append(sb);
          }
          item.append(top);
          if (t.refs?.length) {
            const refs = el('div', 'g-tag-refs');
            for (const rf of t.refs) {
              const bib = rf.bib_key ? bibByKey.get(rf.bib_key) : (rf.kind === 'BIB' ? bibByKey.get(rf.id) : null);
              const tip = rf.citation || (bib ? `${bib.author || ''} (${bib.year || ''}) ${bib.title || ''}`.trim() : '');
              const url = rf.url || bib?.url || '';
              const prefix = rf.work_label && !['WIKIDATA', 'DOI', 'ARXIV', 'DLMF', 'STACKS', 'BIB'].includes(rf.kind) ? rf.work_label : rf.kind;
              const note = rf.note ? ` · ${rf.note}` : '';
              const ref = url ? extLink(url, `${prefix}:${rf.id}${note} ↗`, 'g-ref-chip') : el('span', 'g-ref-chip', `${prefix} ${rf.id}${note}`);
              if (tip) ref.title = tip;
              refs.append(ref);
            }
            item.append(refs);
          }
          sec.append(item);
        }
        const addNote = (label, value) => { if (value) sec.append(labelled('md-line', label, 'lab-t', value, '', 'dossier.lineage')); };
        const addPaper = (label, it) => { if (it) addNote(label, `[${it.bib_key || ''}] ${it.ref || ''} — ${it.role || ''}`); };
        if (lin) {
          addPaper('ORIGIN', lin.origin);
          addPaper('FORMALIZED', lin.direct_formalized_source);
          for (const mr of lin.modern_refinements || []) addPaper('REFINEMENT', mr);
        }
        addNote('HISTORY', rd?.history);
        addNote('REVIEW', rd?.outside_review);
        for (const rf of rd?.further_reading || []) {
          const row = labelled('md-line', 'READ', 'lab-t', '', '', 'dossier.lineage');
          const [scheme, ...rest] = String(rf.id).split(':');
          row.lastChild.append(extLink(`${scheme === 'arxiv' ? 'https://arxiv.org/abs/' : 'https://doi.org/'}${encodeURI(rest.join(':'))}`, `${rf.citation} ↗`, 'st-link'));
          sec.append(row);
        }
        const paper = paperAt(m.path);
        if (paper) {
          const row = labelled('md-line', 'PAPER', 'lab-t', '', '');
          row.lastChild.append(
            extLink(paper.pdf, `${paper.title} (PDF) ↗`, 'st-link'), ' · ', extLink(paper.zip, 'data and code (ZIP) ↗', 'st-link'), ' · ', extLink(paper.doiUrl, 'Zenodo DOI ↗', 'st-link'),
            el('div', 'md-prose-sub', `${paper.why} ${paper.state}`),
          );
          sec.append(row);
        }
        if (parity) {
          const nck = rd.novelty_checked;
          const row = labelled('md-line', 'NOVELTY', 'lab-t', String(parity.novelty_class || '').replace(/_/g, ' '), '', 'dossier.novelty');
          row.lastChild.append(el('div', 'md-prose-sub', nck ? `Checked ${nck.date} against ${nck.searched}: ${nck.found}` : 'No dated search is recorded for this novelty class.'));
          sec.append(row);
          if (parity.mathlib4) {
            for (const [label, val] of [
              ['Mathlib4', parity.mathlib4],
              ['PhysLean', parity.physlib_physlean],
              ['Rocq', parity.coq_rocq],
              ['Isabelle AFP', parity.isabelle_afp],
              ['Other Lean 4', parity.other_lean],
            ]) sec.append(labelled('md-line', label, 'lab-t', String(val || MISSING), '', 'dossier.parity'));
          }
        }
        flow.append(sec);
      }

      // ---------- BRIDGE to hardware or operating system ----------
      const br = rd?.bridge;
      if (br && br.tier !== 'B0') {
        const layer = String(br.target_layer || '');
        const sec = panel(`BRIDGE · ${br.tier} ${br.tier === 'B3' ? 'VERIFIED' : 'CANDIDATE'} (${layer.toUpperCase()})`, 'dossier.bridge_tier', 'md-bridge-card');
        sec.firstChild.append(el('span', `md-chip ${br.tier === 'B3' ? 'is-pure' : ''}`.trim(), String(br.status || 'none').toUpperCase()));
        if (br.target_symbol) sec.append(el('div', 'md-prose', `Target symbol: ${br.target_symbol}`));
        if (br.rationale) sec.append(el('div', 'md-prose-sub', br.rationale));
        if (br.lean_sketch) {
          const det = el('details', 'md-sketch');
          det.append(el('summary', '', 'Lean 4 Falsifiable Bridge Sketch', 'dossier.sketch'), el('pre', 'md-sig', br.lean_sketch));
          sec.append(det);
        }
        const bActs = el('div', 'md-actions');
        if (layer.includes('silicon')) bActs.append(actionButton(silMatch ? `OPEN #SOC (${silMatch.label}) ↗` : 'OPEN #SOC ↗', () => ctx.openSiliconView(silMatch ? silMatch.block : null, 'block')));
        if (layer.includes('os') || layer === 'isa') bActs.append(actionButton('OPEN #RISCV (LEAN OS) ↗', () => ctx.switchView('riscv')));
        if (bActs.childNodes.length) sec.append(bActs);
        flow.append(sec);
      }

      // ---------- OPEN ----------
      if (shardMod) {
        const sec = panel('OPEN', 'dossier.next');
        if (rd?.open_next_step) sec.append(labelled('md-line', 'NEXT', 'lab-t', rd.open_next_step, 'h', 'dossier.next'));
        if (!rd) sec.append(el('div', 'md-prose-sub', 'No curated dossier on file for this module.'));
        if (sec.childNodes.length > 1) flow.append(sec);
      }
      const frontierSlot = el('div', 'md-slot md-frontier-slot');
      flow.append(frontierSlot);

      // ---------- TRAINING RECORD ----------
      if (rl) {
        const sec = panel(`TRAINING RECORD · ${String(rl.difficulty_tier || 'grad_research').replace(/_/g, ' ').toUpperCase()}`, 'dossier.zone.rlvr');
        sec.append(labelled('md-line', 'LICENSE', 'lab-t', rl.license_signal || 'licence not recorded', '', 'dossier.rlvr_lic'));
        if (rl.key_tactic_idioms?.length) sec.append(labelled('md-line', 'TACTICS', 'lab-t', rl.key_tactic_idioms.join(' · '), '', 'dossier.rlvr_tactic'));
        if (rl.anti_goodhart_lesson) sec.append(labelled('md-line', 'GOODHART', 'lab-t', rl.anti_goodhart_lesson, '', 'dossier.rlvr_goodhart'));
        const cpBtn = actionButton('COPY RLVR JSONL', () => {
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
        }, '', 'dossier.copy_rlvr');
        const row = el('div', 'md-actions');
        row.append(cpBtn);
        sec.append(row);
        flow.append(sec);
      }

      // ---------- Corpus manifest ----------
      if (formalizationMeta && (mTags.length || mScopes.length || m.area === '(Root)')) {
        const sec = panel(`FORMALIZATION.YAML · ${formalizationMeta.version || 'v0.4'}`, 'dossier.sec.formalization');
        const refs = el('div', 'g-tag-refs');
        const cls = formalizationMeta.classification || {};
        for (const t of [...(cls.arxiv || []).map((x) => `arXiv:${x}`), ...(cls.msc2020 || []).map((x) => `MSC:${x}`), ...(bibByKey.size > 0 ? [`references.bib (${bibByKey.size})`] : [])]) refs.append(el('span', 'g-ref-chip', t));
        for (const rel of (formalizationMeta.related_formalizations || []).slice(0, 6)) {
          if (!rel?.id) continue;
          const a = extLink(rel.id, `${rel.id.replace(/^https?:\/\/github\.com\//, '')}${rel.relationship ? ` (${rel.relationship})` : ''} ↗`, 'g-ref-chip');
          if (rel.note) a.title = rel.note;
          refs.append(a);
        }
        sec.append(refs);
        flow.append(sec);
      }

      appendRecentTraces(flow, m.path);
      replaceBody(mdBodyEl, frag);

      // Read only after the page stands: who imports it, its distance to zero Mathlib, and what a discharge would unlock.
      if (!shardMod && !missingFile) return;
      import(ctx.assetUrl('/whatif_ui.js'))
        .then(async (wi) => {
          if (!frontierSlot.isConnected) return;
          const [users, grad, impact] = await Promise.all([
            wi.getModuleImporters(modId).catch(() => null),
            m.vendored ? null : wi.getModuleGradInfo(m.path).catch(() => null),
            !m.vendored && (m.sorrys > 0 || m.axioms > 0) ? wi.getModuleWhatIfImpact(modId, 6).catch(() => null) : null,
          ]);
          if (!frontierSlot.isConnected) return;
          const importers = (users || []).map((u) => ({ ...u, path: rows[u.id]?.path })).filter((u) => u.path);
          if (importers.length) {
            const sec = panel(`USED BY · ${importers.length}`, 'dossier.sec.used_by');
            sec.append(...edgeTable(importers, 'IMPORTER', 'md-bin'));
            usedBySlot.replaceChildren(sec);
          }
          const cards = [];
          if (impact) {
            const card = panel('WHAT-IF DISCHARGE IMPACT (ui.wasm)', 'dossier.whatif_open', 'md-frontier-card');
            card.firstChild.append(el('span', impact.unlockedCount > 0 ? 'c-pure' : '', impact.unlockedCount > 0
              ? `+${impact.unlockedCount} trans-pure (${impact.basePct.toFixed(1)}% → ${impact.simPct.toFixed(1)}%)`
              : '+0 alone (co-blocked)'));
            const row = el('div', 'md-frontier-row');
            const openBtn = actionButton('◈ OPEN ATTACK BOARD', (ev) => { ev.stopPropagation(); ctx.openWhatIf?.(modId); }, 'md-whatif-open', 'dossier.whatif_open');
            row.append(openBtn);
            if (impact.unlockedCount > 0) {
              const paths = impact.unlockedIds.map((id) => rows[id]?.path).filter(Boolean);
              row.append(actionButton(`⌖ GRAPH UNLOCKED (+${impact.unlockedCount})`, () => ctx.isolateGraphModuleSet?.(paths, `Unlocked by ${shortName(m.path)}`), '', 'dossier.graph_unlocked'));
            }
            card.append(row);
            cards.push(card);
          }
          if (grad) {
            const card = panel(grad.tier === 0 ? 'ZERO-MATHLIB GRADUATION READY ✓' : `GRADUATION DISTANCE · ${grad.tierLabel}`, 'dossier.graduation', 'md-frontier-card');
            card.append(labelled('md-line', 'DIRECT', 'lab-t', `${grad.dMl} Mathlib · ${grad.dTc} TauCeti`, '', 'dossier.graduation'), labelled('md-line', 'TRANSITIVE', 'lab-t', `${grad.tMl} Mathlib · ${grad.tTc} TauCeti`, grad.tier === 0 ? 'c-pure' : '', 'dossier.graduation'));
            if (grad.blockers.length) {
              card.append(listOf(grad.blockers.slice(0, 6).map((blk) => {
                const btn = linkButton(`↗ ${breakable(blk)}`, () => ctx.openLeanViewer?.(blk, { pushHistory: true }), 'dossier.grad_blocker');
                btn.dataset.leanMod = blk;
                btn.dataset.tipLive = `Open external blocker ${blk} in Lean Source Viewer`;
                return btn;
              })));
            }
            const row = el('div', 'md-frontier-row');
            row.append(
              actionButton(`ZERO-ML (${plain(grad.summary?.zero_mathlib)})`, () => ctx.filterGrad?.('zero'), '', 'dossier.grad_zero'),
              actionButton(`NEAR-0 ≤5 (${plain(grad.summary?.near_zero_le5)})`, () => ctx.filterGrad?.('near'), '', 'dossier.grad_near')
            );
            card.append(row);
            cards.push(card);
          }
          frontierSlot.replaceChildren(...cards);
        })
        .catch(() => {});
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
    ensureDossierCss();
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
      'openai-math': ['openai/math', 'EXTERNAL BENCHMARK', 'Apache-2.0', false],
    };
    const [repoFull, layerShort, repoLic, isFirstParty] = EXT_REPOS[repo] || [String(repo), 'EXTERNAL', 'licence not recorded', false];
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
    let docSummary = layerDesc;
    const modDoc = analysis?.docBlocks?.find((b) => b.isMod) || analysis?.docBlocks?.[0];
    if (modDoc?.text) {
      const firstLine = modDoc.text
        .split('\n')
        .map((s) => s.replace(/^#+\s*/, '').trim())
        .find((s) => s.length > 0);
      if (firstLine) docSummary = firstLine.length > 240 ? `${firstLine.slice(0, 239)}…` : firstLine;
    }
    frag.append(pathHeading(modPath), el('div', 'md-desc', docSummary));

    const matchingProofs = [];
    for (const [k, pr] of proofMap.entries()) {
      if (k === modPath || pr?.module === modPath) matchingProofs.push(pr);
    }

    const badges = document.createElement('div');
    badges.className = 'md-badges';
    const addBadge = (txt, cls) => appendBadge(badges, txt, cls);
    addBadge(`${repoSlug.toUpperCase()} · ${layerShort}`, 'c-live');
    if (lint) {
      if (lint.sorrys.length > 0) addBadge(`SORRY:${lint.sorrys.length}`, 'c-sorry');
      else if (lint.axioms.length > 0) addBadge(`AXIOM:${lint.axioms.length}`, 'c-ax');
      else addBadge('✓ 0 SORRY · 0 CUSTOM AXIOM', 'c-pure');
      if (lint.guards.length > 0) addBadge(`assert_pure_kernel ×${lint.guards.length}`, 'c-pure');
      if (lint.nativeDecide.length > 0) addBadge(`! native_decide ×${lint.nativeDecide.length}`, 'c-ax');
      if (lint.escapes.length > 0) addBadge(`! ESCAPE ×${lint.escapes.length}`, 'c-ax');
    } else {
      addBadge(analysis ? 'NO LINT FOR THIS LANGUAGE' : 'SCANNING SOURCE…');
    }
    if (matchingProofs.length > 0) addBadge('NANODA_LIB WASM VERIFIABLE', 'c-pure');
    frag.appendChild(badges);

    const flow = el('div', 'md-flow');
    const metrics = panel('METRICS', 'dossier.zone.kernel');
    const kpis = el('div', 'md-kpis');
    const cells = [
      ['REPO', repoSlug],
      ['LAYER', layerShort],
      ['LOC', analysis ? analysis.lines.length.toLocaleString() : '…'],
      ['THMS / DECLS', lint ? `${lint.theorems}/${lint.decls}` : analysis ? '—' : '…'],
      ['SORRY / AXIOM', lint ? `${lint.sorrys.length} / ${lint.axioms.length}` : analysis ? '—' : '…'],
      ['GUARDS / !ND', lint ? `${lint.guards.length} / ${lint.nativeDecide.length}` : analysis ? '—' : '…'],
    ];
    appendKpis(kpis, cells);
    metrics.append(kpis);

    // Assumption & Trust Contract Card
    const tsRepo = meta?.trust_surface?.[repo];
    const contractCard = panel('KERNEL · ASSUMPTIONS', 'dossier.sec.contract', 'md-contract');
    if (EXT_REPOS[repo]) contractCard.firstChild.append(extLink(
      isFirstParty ? (tsRepo?.trust_url || `https://github.com/${repoFull}/blob/main/TRUST.md`) : `https://github.com/${repoFull}`,
      isFirstParty ? 'TRUST.md ↗' : `${repoFull} ↗`,
      'st-link'
    ));

    const addContractRow = (label, value, cls) => appendContractRow(contractCard, label, value, cls);
    addContractRow('FILE', relPath || modPath);
    addContractRow(
      'AXIOMS',
      !lint
        ? (analysis ? 'Not checked: not a Lean file' : 'Scanning source declarations…')
        : lint.sorrys.length || lint.axioms.length
          ? `${lint.sorrys.length} sorry · ${lint.axioms.length} custom axiom`
          : 'No sorry and no axiom declared in this file',
      !lint ? '' : (lint.sorrys.length ? 'c-sorry' : lint.axioms.length ? 'c-ax' : 'c-pure')
    );
    addContractRow(
      'ESCAPES',
      lint
        ? `${lint.escapes.length} escape · ${lint.nativeDecide.length} native_decide in this file`
        : (analysis ? 'Not checked: not a Lean file' : 'Scanning file…'),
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
    flow.append(contractCard, metrics);
    appendVisualPanel(flow, modPath, relPath);

    // Quick actions (nanoda_lib Wasm verify + layer cockpit jump)
    const acts = el('div', 'md-actions');
    for (const pr of matchingProofs.slice(0, 2)) acts.append(actionButton(`VERIFY KERNEL (${pr.key})`, () => ctx.ensureKernelDrawer(true, pr), 'btn-verify'));
    if (isSoc || isInt) acts.append(actionButton('OPEN #SOC (SILICON) ↗', () => ctx.openSiliconView(null, 'block')));
    if (isOs || isIsa || isInt) acts.append(actionButton('OPEN #OS (LEAN OS) ↗', () => ctx.switchView('riscv')));
    if (acts.childNodes.length) frag.append(acts);
    frag.append(flow);

    const imps = analysis?.imports || [];
    if (imps.length > 0) {
      const sec = panel(`IMPORTS · ${imps.length}`, 'dossier.sec.imports');
      sec.append(listOf(imps.slice(0, 24).map((im) => {
        const btn = linkButton(breakable(im.mod), () => ctx.openLeanViewer?.(im.mod, { pushHistory: true }));
        btn.dataset.leanMod = im.mod;
        btn.title = `Open imported module ${im.mod} in Source Viewer`;
        return btn;
      })));
      flow.append(sec);
    }

    const decls = analysis?.outline || [];
    if (decls.length > 0) {
      const sec = panel(`DECLARATIONS · ${decls.length}`, 'dossier.sec.decls');
      sec.append(listOf(decls.slice(0, 24).map((d) => {
        const btn = linkButton(`L${d.line} · ${d.kind} ${breakable(d.name)}`, () => ctx.openLeanViewer?.(modPath, { repo, relPath, line: d.line }), 'dossier.decl_jump');
        btn.dataset.leanMod = modPath;
        btn.dataset.leanDecl = d.name;
        btn.dataset.tipLive = `Jump to ${d.kind} ${d.name} at line ${d.line}`;
        return btn;
      })));
      flow.append(sec);
    }

    // Recent live traces on this module if present
    appendRecentTraces(flow, modPath);

    replaceBody(mdBodyEl, frag);
  }

  return {
    renderModuleDossier,
    renderExternalModuleDossier,
  };
}
