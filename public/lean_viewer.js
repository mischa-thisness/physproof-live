// PhysProof Live — Lazy-Loaded High-Craft Lean 4 Source, Math/LaTeX & Epistemic Linter Viewer
// Strictly lazy-loaded on demand (+0 B cold boot, strict CSP zero inline styles, zero innerHTML).

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);

let cssLoaded = false;
function ensureViewerCss() {
  if (cssLoaded || typeof document === 'undefined') return;
  cssLoaded = true;
  if (document.getElementById('lv-css-link')) return;
  const link = document.createElement('link');
  link.id = 'lv-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lean_viewer.css');
  document.head.appendChild(link);
}

const sourceCache = new Map();

const DECL_KWS = new Set([
  'theorem', 'lemma', 'def', 'noncomputable', 'structure', 'class', 'inductive',
  'instance', 'abbrev', 'opaque', 'axiom', 'example', 'scoped', 'private', 'protected',
]);
const CORE_KWS = new Set([
  'import', 'namespace', 'section', 'end', 'open', 'variable', 'universe', 'set_option',
  'where', 'with', 'match', 'if', 'then', 'else', 'let', 'have', 'show', 'from', 'fun',
  'forall', 'exists', 'do', 'return', 'in', 'by', 'deriving', 'extends', 'mutual',
  'attribute', 'macro', 'syntax', 'elab', 'local', 'partial', 'termination_by', 'decreasing_by',
]);
const TACTIC_KWS = new Set([
  'intro', 'intros', 'exact', 'apply', 'refine', 'rw', 'simp', 'simp_all', 'dsimp',
  'ring', 'ring_nf', 'linarith', 'nlinarith', 'omega', 'positivity', 'norm_num',
  'field_simp', 'decide', 'bv_decide', 'rfl', 'constructor', 'cases', 'rcases',
  'obtain', 'induction', 'ext', 'funext', 'congr', 'calc', 'use', 'existsi',
  'specialize', 'generalize', 'clear', 'subst', 'injection', 'contradiction',
  'exfalso', 'trivial', 'assumption', 'tauto', 'aesop', 'grind', 'push_neg',
  'by_contra', 'by_cases', 'split', 'left', 'right', 'change', 'convert', 'filter_upwards',
]);
const BUILTIN_TYPES = new Set([
  'Prop', 'Type', 'Sort', 'Nat', 'Int', 'Real', 'Complex', 'Rat', 'Bool', 'String',
  'Char', 'Unit', 'Fin', 'List', 'Array', 'Option', 'Except', 'Set', 'Finset',
  'BitVec', 'UInt8', 'UInt16', 'UInt32', 'UInt64', 'USize', 'Matrix', 'Module',
]);
const HAZARD_KWS = new Set([
  'native_decide', 'unsafe', 'implemented_by', 'csimp', 'skipKernelTC', 'trustedArith',
]);

const LATEX_SYMS = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε',
  zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ',
  tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
  hbar: 'ℏ', ell: 'ℓ', infty: '∞', partial: '∂', nabla: '∇',
  forall: '∀', exists: '∃', neg: '¬', land: '∧', lor: '∨',
  in: '∈', notin: '∉', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇',
  cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
  le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠',
  approx: '≈', equiv: '≡', sim: '∼', simeq: '≃', cong: '≅', propto: '∝',
  to: '→', rightarrow: '→', leftarrow: '←', mapsto: '↦',
  implies: '⇒', Rightarrow: '⇒', iff: '⇔', Leftrightarrow: '⇔',
  times: '×', cdot: '·', ast: '∗', circ: '∘', bullet: '•',
  otimes: '⊗', oplus: '⊕', pm: '±', mp: '∓', dagger: '†',
  sum: '∑', prod: '∏', int: '∫', oint: '∮',
  langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋',
  Vert: '‖', vert: '|', mid: '∣', parallel: '∥', perp: '⊥', top: '⊤', bot: '⊥',
  ldots: '…', cdots: '⋯', dots: '…', quad: ' ', qquad: '  ', ',': ' ', ';': ' ',
  '%': '%', '_': '_', '{': '{', '}': '}',
};
const BB_MAP = {
  R: 'ℝ', C: 'ℂ', N: 'ℕ', Z: 'ℤ', Q: 'ℚ', F: '𝔽', H: 'ℍ', P: 'ℙ', E: '𝔼', K: '𝕂', T: '𝕋',
};

function readBalancedGroup(s, idx) {
  if (idx >= s.length) return ['', idx];
  if (s[idx] !== '{') {
    if (s[idx] === '\\') {
      let j = idx + 1;
      while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      if (j === idx + 1 && j < s.length) j++;
      return [s.slice(idx, j), j];
    }
    return [s[idx], idx + 1];
  }
  let depth = 1;
  let j = idx + 1;
  while (j < s.length && depth > 0) {
    if (s[j] === '\\' && j + 1 < s.length) { j += 2; continue; }
    if (s[j] === '{') depth++;
    else if (s[j] === '}') depth--;
    j++;
  }
  return [s.slice(idx + 1, Math.max(idx + 1, j - 1)), j];
}

function renderLatexNodes(expr) {
  const frag = document.createDocumentFragment();
  const s = String(expr || '');
  let i = 0;
  let buf = '';
  const flush = () => {
    if (buf) { frag.appendChild(document.createTextNode(buf)); buf = ''; }
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === '\\') {
      let j = i + 1;
      while (j < s.length && /[A-Za-z]/.test(s[j])) j++;
      if (j === i + 1 && j < s.length) j++;
      const cmd = s.slice(i + 1, j);
      i = j;
      while (i < s.length && s[i] === ' ') i++;

      if (cmd === 'frac' || cmd === 'dfrac' || cmd === 'tfrac') {
        flush();
        const [num, n1] = readBalancedGroup(s, i);
        const [den, n2] = readBalancedGroup(s, n1);
        i = n2;
        const wrap = document.createElement('span');
        wrap.className = 'lv-frac';
        const top = document.createElement('span');
        top.className = 'lv-frac-num';
        top.appendChild(renderLatexNodes(num));
        const bot = document.createElement('span');
        bot.className = 'lv-frac-den';
        bot.appendChild(renderLatexNodes(den));
        wrap.append(top, bot);
        frag.appendChild(wrap);
      } else if (cmd === 'sqrt') {
        flush();
        if (s[i] === '[') {
          const close = s.indexOf(']', i);
          if (close > i) i = close + 1;
        }
        const [rad, n1] = readBalancedGroup(s, i);
        i = n1;
        const wrap = document.createElement('span');
        wrap.className = 'lv-math-sqrt';
        wrap.appendChild(document.createTextNode('√'));
        const body = document.createElement('span');
        body.className = 'lv-math-rad';
        body.appendChild(renderLatexNodes(rad));
        wrap.appendChild(body);
        frag.appendChild(wrap);
      } else if (cmd === 'mathbb') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        const sp = document.createElement('span');
        sp.className = 'lv-math-bb';
        sp.textContent = g.split('').map((c) => BB_MAP[c] || c).join('');
        frag.appendChild(sp);
      } else if (cmd === 'mathcal' || cmd === 'mathscr') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        const sp = document.createElement('span');
        sp.className = 'lv-math-cal';
        sp.textContent = g;
        frag.appendChild(sp);
      } else if (cmd === 'text' || cmd === 'mathrm' || cmd === 'operatorname' || cmd === 'mathbf' || cmd === 'mathsf') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        const sp = document.createElement('span');
        sp.textContent = g;
        frag.appendChild(sp);
      } else if (cmd === 'ket') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        frag.append(document.createTextNode('|'), renderLatexNodes(g), document.createTextNode('⟩'));
      } else if (cmd === 'bra') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        frag.append(document.createTextNode('⟨'), renderLatexNodes(g), document.createTextNode('|'));
      } else if (cmd === 'hat' || cmd === 'tilde' || cmd === 'bar' || cmd === 'vec') {
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        const comb = cmd === 'hat' ? '\u0302' : cmd === 'tilde' ? '\u0303' : cmd === 'bar' ? '\u0304' : '\u20d7';
        buf += g.length === 1 ? g + comb : g;
      } else if (cmd === 'left' || cmd === 'right' || cmd === 'bigl' || cmd === 'bigr' || cmd === 'Big') {
        // Consume sizing modifier
      } else if (LATEX_SYMS[cmd]) {
        buf += LATEX_SYMS[cmd];
      } else {
        buf += cmd;
      }
    } else if (ch === '^' || ch === '_') {
      flush();
      const [g, n1] = readBalancedGroup(s, i + 1);
      i = n1;
      const el = document.createElement(ch === '^' ? 'sup' : 'sub');
      el.appendChild(renderLatexNodes(g));
      frag.appendChild(el);
    } else if (ch === '{' || ch === '}') {
      i++;
    } else {
      buf += ch;
      i++;
    }
  }
  flush();
  return frag;
}

function renderInlineMarkdownMath(text) {
  const frag = document.createDocumentFragment();
  const s = String(text || '');
  const re = /(`[^`]+`|\$\$[^$]+\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$)/g;
  let last = 0;
  for (const m of s.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) frag.appendChild(document.createTextNode(s.slice(last, idx)));
    const tok = m[0];
    if (tok.startsWith('`')) {
      const code = document.createElement('code');
      code.className = 'lv-doc-code';
      code.textContent = tok.slice(1, -1);
      frag.appendChild(code);
    } else if (tok.startsWith('$$')) {
      const sp = document.createElement('span');
      sp.className = 'lv-math-display';
      sp.appendChild(renderLatexNodes(tok.slice(2, -2).trim()));
      frag.appendChild(sp);
    } else {
      const sp = document.createElement('span');
      sp.className = 'lv-math-inline';
      sp.appendChild(renderLatexNodes(tok.slice(1, -1).trim()));
      frag.appendChild(sp);
    }
    last = idx + tok.length;
  }
  if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last)));
  return frag;
}

function buildDocCard(docText, isModuleDoc, startLine) {
  const card = document.createElement('div');
  card.className = `lv-doc-card${isModuleDoc ? ' is-mod-doc' : ''}`;
  card.dataset.line = String(startLine);

  const badge = document.createElement('span');
  badge.className = 'lv-doc-badge';
  badge.textContent = isModuleDoc ? `MODULE DOC · L${startLine}` : `DOCSTRING · L${startLine}`;
  card.appendChild(badge);

  const lines = String(docText || '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length) {
    const ln = lines[i].trim();
    if (!ln) { i++; continue; }
    if (ln.startsWith('$$')) {
      const mathLines = [];
      let cur = ln.slice(2);
      if (cur.endsWith('$$') && cur.length > 2) {
        mathLines.push(cur.slice(0, -2));
        i++;
      } else {
        if (cur) mathLines.push(cur);
        i++;
        while (i < lines.length) {
          const t = lines[i].trim();
          if (t.endsWith('$$')) {
            mathLines.push(t.slice(0, -2));
            i++;
            break;
          }
          mathLines.push(t);
          i++;
        }
      }
      const dm = document.createElement('div');
      dm.className = 'lv-math-display';
      dm.appendChild(renderLatexNodes(mathLines.join(' ').trim()));
      card.appendChild(dm);
      continue;
    }
    if (/^#{1,4}\s+/.test(ln)) {
      const h = document.createElement('div');
      h.className = 'lv-doc-h';
      h.appendChild(renderInlineMarkdownMath(ln.replace(/^#{1,4}\s+/, '')));
      card.appendChild(h);
      i++;
      continue;
    }
    if (/^[-*]\s+/.test(ln)) {
      const ul = document.createElement('ul');
      ul.className = 'lv-doc-ul';
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const li = document.createElement('li');
        li.className = 'lv-doc-li';
        li.appendChild(renderInlineMarkdownMath(lines[i].trim().replace(/^[-*]\s+/, '')));
        ul.appendChild(li);
        i++;
      }
      card.appendChild(ul);
      continue;
    }
    const para = [];
    while (i < lines.length) {
      const t = lines[i].trim();
      if (!t || /^#{1,4}\s+/.test(t) || /^[-*]\s+/.test(t) || t.startsWith('$$')) break;
      para.push(t);
      i++;
    }
    const p = document.createElement('p');
    p.className = 'lv-doc-p';
    p.appendChild(renderInlineMarkdownMath(para.join(' ')));
    card.appendChild(p);
  }
  return card;
}

function highlightLeanLine(line, queryLower) {
  const frag = document.createDocumentFragment();
  const s = String(line || '');
  const tokenRe = /(--.*$|"(?:\\.|[^"\\])*"|@\[[^\]]+\]|\b[A-Za-z_][A-Za-z0-9_'.]*\b|\b\d+(?:\.\d+)?\b|[∀∃→↔↦⇒⇔≤≥≠≈≡∑∏∫⊗⊕∈∉⊆⊇∪∩∅⟨⟩ℝℂℕℤℚ𝔽ℏ∂∇λΠΣΩ]+)/g;

  const appendTextMaybeHit = (parent, txt) => {
    if (!queryLower) {
      parent.appendChild(document.createTextNode(txt));
      return;
    }
    const low = txt.toLowerCase();
    let p = 0;
    while (p < txt.length) {
      const idx = low.indexOf(queryLower, p);
      if (idx < 0) {
        parent.appendChild(document.createTextNode(txt.slice(p)));
        break;
      }
      if (idx > p) parent.appendChild(document.createTextNode(txt.slice(p, idx)));
      const hit = document.createElement('span');
      hit.className = 'tk-hit';
      hit.textContent = txt.slice(idx, idx + queryLower.length);
      parent.appendChild(hit);
      p = idx + queryLower.length;
    }
  };

  let last = 0;
  for (const m of s.matchAll(tokenRe)) {
    const idx = m.index ?? 0;
    if (idx > last) appendTextMaybeHit(frag, s.slice(last, idx));
    const tok = m[0];
    let cls = '';
    if (tok.startsWith('--')) cls = 'tk-cmt';
    else if (tok.startsWith('"')) cls = 'tk-str';
    else if (tok.startsWith('@[')) cls = 'tk-attr';
    else if (tok === 'sorry') cls = 'tk-sorry';
    else if (HAZARD_KWS.has(tok)) cls = 'tk-hazard';
    else if (DECL_KWS.has(tok)) cls = 'tk-decl';
    else if (CORE_KWS.has(tok)) cls = 'tk-kw';
    else if (TACTIC_KWS.has(tok)) cls = 'tk-tac';
    else if (BUILTIN_TYPES.has(tok)) cls = 'tk-type';
    else if (/^\d/.test(tok)) cls = 'tk-num';
    else if (!/^[A-Za-z_]/.test(tok)) cls = 'tk-op';

    if (cls) {
      const sp = document.createElement('span');
      sp.className = cls;
      appendTextMaybeHit(sp, tok);
      frag.appendChild(sp);
    } else {
      appendTextMaybeHit(frag, tok);
    }
    last = idx + tok.length;
  }
  if (last < s.length) appendTextMaybeHit(frag, s.slice(last));
  return frag;
}

function analyzeLeanSource(content) {
  const lines = String(content || '').replace(/\r\n?/g, '\n').split('\n');
  const outline = [];
  const docBlocks = []; // { startLine, endLine, isMod, text }
  const proofRanges = []; // { startLine, endLine }
  const lint = {
    sorrys: [],
    axioms: [],
    nativeDecide: [],
    escapes: [],
    guards: [],
    ppTags: [],
    theorems: 0,
    decls: 0,
  };

  let inBlock = 0;
  let blockStart = -1;
  let blockKind = '';
  let blockBuf = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const lineNo = i + 1;
    const trimmed = raw.trim();

    // Parse /-! and /-- docblocks cleanly
    if (inBlock === 0 && (trimmed.startsWith('/-!') || trimmed.startsWith('/--'))) {
      blockKind = trimmed.startsWith('/-!') ? 'mod' : 'doc';
      blockStart = lineNo;
      const bodyStart = trimmed.slice(3);
      const closeIdx = bodyStart.indexOf('-/');
      if (closeIdx >= 0) {
        docBlocks.push({ startLine: lineNo, endLine: lineNo, isMod: blockKind === 'mod', text: bodyStart.slice(0, closeIdx).trim() });
      } else {
        inBlock = 1;
        blockBuf = [bodyStart];
      }
      continue;
    }
    if (inBlock > 0) {
      const closeIdx = raw.indexOf('-/');
      if (closeIdx >= 0) {
        blockBuf.push(raw.slice(0, closeIdx));
        docBlocks.push({ startLine: blockStart, endLine: lineNo, isMod: blockKind === 'mod', text: blockBuf.join('\n').trim() });
        inBlock = 0;
        blockBuf = [];
      } else {
        blockBuf.push(raw);
      }
      continue;
    }

    // Strip line comment for structural lint
    const codeOnly = raw.replace(/--.*$/, '');
    const ppMatch = raw.match(/PP-\d{4}/g);
    if (ppMatch) {
      for (const tag of ppMatch) {
        if (!lint.ppTags.some((x) => x.tag === tag)) lint.ppTags.push({ tag, line: lineNo });
      }
    }
    if (/\bassert_pure_kernel\b/.test(codeOnly)) lint.guards.push(lineNo);
    if (/\bsorry\b/.test(codeOnly) && !/\bsorryAx\b/.test(codeOnly)) lint.sorrys.push(lineNo);
    if (/\bnative_decide\b/.test(codeOnly)) lint.nativeDecide.push(lineNo);
    if (/\b(?:implemented_by|csimp|unsafe|skipKernelTC|trustedArith)\b|@\[extern\b/.test(codeOnly)) {
      lint.escapes.push(lineNo);
    }

    const dm = codeOnly.match(/^\s*(?:(?:private|protected|noncomputable|scoped|local|partial)\s+)*(theorem|lemma|def|abbrev|structure|class|inductive|axiom|instance)\s+([A-Za-z_][A-Za-z0-9_'.]*)/);
    if (dm) {
      const kind = dm[1];
      const name = dm[2];
      lint.decls++;
      if (kind === 'theorem' || kind === 'lemma') lint.theorems++;
      if (kind === 'axiom') lint.axioms.push({ name, line: lineNo });
      outline.push({ kind, name, line: lineNo });
    }
  }

  // Detect foldable `:= by` tactic proof blocks
  for (let i = 0; i < lines.length; i++) {
    const codeOnly = lines[i].replace(/--.*$/, '');
    if (/:=\s*by\s*$/.test(codeOnly) || /^\s+by\s*$/.test(codeOnly)) {
      const baseIndent = lines[i].match(/^(\s*)/)[1].length;
      let j = i + 1;
      while (j < lines.length) {
        const ln = lines[j];
        if (!ln.trim()) { j++; continue; }
        const ind = ln.match(/^(\s*)/)[1].length;
        if (ind <= baseIndent && !ln.trim().startsWith('--')) break;
        j++;
      }
      let endIdx = j - 1;
      while (endIdx > i && !lines[endIdx].trim()) endIdx--;
      if (endIdx - i >= 3) {
        proofRanges.push({ startLine: i + 2, endLine: endIdx + 1 });
        i = endIdx;
      }
    }
  }

  return { lines, outline, docBlocks, proofRanges, lint };
}

function repoAndRelPathForModule(modPath, opts = {}) {
  if (opts.repo && opts.relPath) return { repo: opts.repo, relPath: opts.relPath };
  const p = String(modPath || '').trim();
  if (opts.relPath) {
    const repo = opts.repo || (p.startsWith('PhysProofOS.') || p.startsWith('PhysProofISA.') || p.startsWith('PhysProofSoC.') || p.startsWith('PhysProofSystem.') ? 'system' : 'physproof');
    return { repo, relPath: opts.relPath };
  }
  if (p.startsWith('PhysProofOS.') || p.startsWith('PhysProofISA.')) {
    return { repo: 'system', relPath: `os/${p.replace(/\./g, '/')}.lean` };
  }
  if (p.startsWith('PhysProofSoC.') || p.startsWith('PhysProofSystem.')) {
    return { repo: 'system', relPath: `silicon/${p.replace(/\./g, '/')}.lean` };
  }
  if (opts.vendored || p.startsWith('QuantumInfo.')) {
    return { repo: 'physproof', relPath: `vendor/lean-quantuminfo/${p.replace(/\./g, '/')}.lean` };
  }
  return { repo: 'physproof', relPath: `${p.replace(/\./g, '/')}.lean` };
}

export function createLeanViewer(ctx = {}) {
  ensureViewerCss();

  let drawerEl = document.getElementById('lean-viewer-drawer');
  if (!drawerEl) {
    drawerEl = document.createElement('aside');
    drawerEl.id = 'lean-viewer-drawer';
    drawerEl.className = 'lv-drawer';
    drawerEl.hidden = true;
    drawerEl.setAttribute('aria-label', 'Lean 4 Source and Math Viewer');
    document.body.appendChild(drawerEl);
  }

  let curSource = null; // { modPath, repo, relPath, ref, githubUrl, content, analysis }
  let beautified = true;
  let foldProofs = false;
  let searchQuery = '';
  let matchLines = [];
  let matchCursor = 0;
  let targetLine = 0;
  const expandedFolds = new Set();

  // Build static chrome once
  const hdr = document.createElement('div');
  hdr.className = 'lv-hdr';
  const hdrL = document.createElement('div');
  hdrL.className = 'lv-hdr-l';
  const titleEl = document.createElement('span');
  titleEl.className = 'lv-title';
  const refPill = document.createElement('span');
  refPill.className = 'pill pill-muted';
  hdrL.append(titleEl, refPill);

  const hdrR = document.createElement('div');
  hdrR.className = 'lv-hdr-r';
  const copyBtn = document.createElement('button');
  copyBtn.id = 'lv-copy';
  copyBtn.type = 'button';
  copyBtn.className = 'btn btn-xs';
  copyBtn.textContent = 'COPY';
  const ghLink = document.createElement('a');
  ghLink.id = 'lv-gh-link';
  ghLink.className = 'btn btn-xs';
  ghLink.target = '_blank';
  ghLink.rel = 'noopener';
  ghLink.textContent = 'GITHUB ↗';
  const maxBtn = document.createElement('button');
  maxBtn.id = 'lv-max';
  maxBtn.type = 'button';
  maxBtn.className = 'btn btn-xs';
  maxBtn.textContent = 'EXPAND';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-xs';
  closeBtn.setAttribute('aria-label', 'Close Lean source viewer');
  closeBtn.textContent = '✕';
  hdrR.append(copyBtn, ghLink, maxBtn, closeBtn);
  hdr.append(hdrL, hdrR);

  const toolbar = document.createElement('div');
  toolbar.className = 'lv-toolbar';
  const modeBtn = document.createElement('button');
  modeBtn.id = 'lv-mode-btn';
  modeBtn.type = 'button';
  modeBtn.className = 'btn btn-xs active';
  modeBtn.textContent = 'BEAUTIFIED + LATEX';
  const foldBtn = document.createElement('button');
  foldBtn.id = 'lv-fold-btn';
  foldBtn.type = 'button';
  foldBtn.className = 'btn btn-xs';
  foldBtn.textContent = 'FOLD PROOFS';
  const outlineSel = document.createElement('select');
  outlineSel.id = 'lv-outline';
  outlineSel.className = 'sel sel-xs lv-outline-sel';
  outlineSel.setAttribute('aria-label', 'Jump to Lean declaration');
  const searchWrap = document.createElement('div');
  searchWrap.className = 'lv-search-wrap';
  const searchIn = document.createElement('input');
  searchIn.id = 'lv-search';
  searchIn.type = 'search';
  searchIn.className = 'lv-search';
  searchIn.placeholder = 'Find in file…';
  searchIn.autocomplete = 'off';
  searchIn.spellcheck = false;
  const matchCntEl = document.createElement('span');
  matchCntEl.className = 'lv-match-cnt';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn-xs';
  prevBtn.textContent = '↑';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn-xs';
  nextBtn.textContent = '↓';
  searchWrap.append(searchIn, matchCntEl, prevBtn, nextBtn);
  toolbar.append(modeBtn, foldBtn, outlineSel, searchWrap);

  const lintBar = document.createElement('div');
  lintBar.className = 'lv-lint-bar';

  const liveStrip = document.createElement('div');
  liveStrip.className = 'lv-live-strip';
  liveStrip.hidden = true;

  const bodyEl = document.createElement('div');
  bodyEl.className = 'lv-body';

  drawerEl.replaceChildren(hdr, toolbar, lintBar, liveStrip, bodyEl);

  function close() {
    drawerEl.hidden = true;
    drawerEl.classList.remove('is-maximized');
    maxBtn.textContent = 'EXPAND';
  }

  function isOpen() {
    return !drawerEl.hidden;
  }

  function jumpToLine(lineNo) {
    targetLine = lineNo;
    const node = bodyEl.querySelector(`[data-line="${lineNo}"]`);
    if (node) {
      for (const prev of bodyEl.querySelectorAll('.is-target')) prev.classList.remove('is-target');
      node.classList.add('is-target');
      node.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function renderLiveActivity(modPath) {
    const colab = ctx.getColabForModule?.(modPath) || null;
    const traces = ctx.getTracesForModule?.(modPath) || [];
    if (!colab && (!traces || !traces.length)) {
      liveStrip.hidden = true;
      liveStrip.replaceChildren();
      return;
    }
    liveStrip.hidden = false;
    const frag = document.createDocumentFragment();
    const head = document.createElement('div');
    head.className = 'lv-live-head';
    const parts = [];
    if (colab) {
      const wall = colab.elapsed_ms ? `${(colab.elapsed_ms / 1000).toFixed(2)}s wall` : '';
      const elab = colab.elab_ms ? `elab ${Math.round(colab.elab_ms)}ms` : '';
      const kern = colab.kernel_ms ? `kernel ${Math.round(colab.kernel_ms)}ms` : '';
      const hb = colab.heartbeats ? `${colab.heartbeats.toLocaleString()} hb` : '';
      const st = (colab.status || 'ok').toUpperCase();
      parts.push(`COLAB BUILD [${st}]: ${[wall, elab, kern, hb].filter(Boolean).join(' · ') || 'recorded'}`);
    }
    if (traces?.length) parts.push(`${traces.length} LIVE TRACE${traces.length === 1 ? '' : 'S'}`);
    head.textContent = parts.join('  |  ');
    frag.appendChild(head);

    if (traces?.length) {
      const list = document.createElement('div');
      list.className = 'lv-live-events';
      for (const ev of traces.slice(-5).reverse()) {
        const row = document.createElement('div');
        row.className = 'lv-live-ev';
        const tag = document.createElement('span');
        tag.className = 'lv-live-ev-tag';
        tag.textContent = String(ev.kind || 'status').toUpperCase();
        const ts = document.createElement('span');
        ts.className = 'lv-live-ev-ts';
        ts.textContent = ctx.fmtDateClock ? ctx.fmtDateClock(ev.ts || Date.now()) : '';
        const txt = document.createElement('span');
        txt.className = 'lv-live-ev-txt';
        txt.textContent = String(ev.text || '').replace(/\s+/g, ' ');
        txt.title = ev.text || '';
        row.append(tag, ts, txt);
        list.appendChild(row);
      }
      frag.appendChild(list);
    }
    liveStrip.replaceChildren(frag);
  }

  function renderLintBar(analysis) {
    const { lint, lines } = analysis;
    const frag = document.createDocumentFragment();
    const addChip = (label, cls, line = 0) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `lv-lint-chip ${cls}`.trim();
      b.textContent = label;
      if (line > 0) b.addEventListener('click', () => jumpToLine(line));
      frag.appendChild(b);
    };

    addChip(`${lines.length} LOC · ${lint.theorems} thms / ${lint.decls} decls`, '');
    if (lint.sorrys.length === 0 && lint.axioms.length === 0 && lint.escapes.length === 0) {
      addChip('LINT PASS · 0 SORRY · 0 ESCAPES', 'is-pure');
    } else {
      if (lint.sorrys.length > 0) addChip(`SORRY ×${lint.sorrys.length} (L${lint.sorrys[0]})`, 'is-warn', lint.sorrys[0]);
      if (lint.axioms.length > 0) addChip(`AXIOM ×${lint.axioms.length} (${lint.axioms[0].name})`, 'is-err', lint.axioms[0].line);
      if (lint.escapes.length > 0) addChip(`ESCAPE ×${lint.escapes.length} (L${lint.escapes[0]})`, 'is-err', lint.escapes[0]);
    }
    if (lint.nativeDecide.length > 0) addChip(`!ND ×${lint.nativeDecide.length} (L${lint.nativeDecide[0]})`, 'is-warn', lint.nativeDecide[0]);
    if (lint.guards.length > 0) addChip(`assert_pure_kernel ×${lint.guards.length}`, 'is-pure', lint.guards[0]);
    for (const pp of lint.ppTags.slice(0, 4)) addChip(pp.tag, 'is-info', pp.line);

    lintBar.replaceChildren(frag);
  }

  function renderCode() {
    if (!curSource?.analysis) return;
    const { lines, docBlocks, proofRanges, lint } = curSource.analysis;
    const qLow = searchQuery.trim().toLowerCase();
    matchLines = [];
    if (qLow) {
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(qLow)) matchLines.push(i + 1);
      }
    }
    matchCntEl.textContent = qLow ? `${matchLines.length ? `${Math.min(matchCursor + 1, matchLines.length)}/${matchLines.length}` : '0'}` : '';

    const docByStart = new Map();
    const hiddenDocLines = new Set();
    if (beautified) {
      for (const db of docBlocks) {
        docByStart.set(db.startLine, db);
        for (let ln = db.startLine; ln <= db.endLine; ln++) hiddenDocLines.add(ln);
      }
    }

    const foldByStart = new Map();
    const hiddenProofLines = new Set();
    if (beautified && foldProofs) {
      for (const pr of proofRanges) {
        if (expandedFolds.has(pr.startLine)) continue;
        foldByStart.set(pr.startLine, pr);
        for (let ln = pr.startLine; ln <= pr.endLine; ln++) hiddenProofLines.add(ln);
      }
    }

    const sorrySet = new Set(lint.sorrys);
    const axSet = new Set(lint.axioms.map((a) => a.line));
    const escSet = new Set(lint.escapes);
    const guardSet = new Set(lint.guards);
    const declSet = new Set(curSource.analysis.outline.map((o) => o.line));
    const matchSet = new Set(matchLines);

    const codeWrap = document.createElement('div');
    codeWrap.className = 'lv-code';
    const frag = document.createDocumentFragment();

    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      if (docByStart.has(lineNo)) {
        const db = docByStart.get(lineNo);
        frag.appendChild(buildDocCard(db.text, db.isMod, db.startLine));
        continue;
      }
      if (hiddenDocLines.has(lineNo)) continue;

      if (foldByStart.has(lineNo)) {
        const pr = foldByStart.get(lineNo);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-fold-pill';
        btn.dataset.line = String(lineNo);
        btn.textContent = `▸ proof body folded (${pr.endLine - pr.startLine + 1} lines · click to expand)`;
        btn.addEventListener('click', () => {
          expandedFolds.add(pr.startLine);
          renderCode();
        });
        frag.appendChild(btn);
        continue;
      }
      if (hiddenProofLines.has(lineNo)) continue;

      const row = document.createElement('div');
      let rowCls = 'lv-line';
      if (lineNo === targetLine) rowCls += ' is-target';
      else if (matchSet.has(lineNo)) rowCls += ' is-match';
      if (escSet.has(lineNo) || axSet.has(lineNo)) rowCls += ' is-hazard';
      else if (sorrySet.has(lineNo)) rowCls += ' is-sorry';
      row.className = rowCls;
      row.dataset.line = String(lineNo);

      const lnEl = document.createElement('span');
      lnEl.className = 'lv-ln';
      lnEl.textContent = String(lineNo);
      lnEl.addEventListener('click', () => jumpToLine(lineNo));

      const gEl = document.createElement('span');
      if (escSet.has(lineNo) || axSet.has(lineNo)) {
        gEl.className = 'lv-gutter g-ax';
        gEl.textContent = '!';
        gEl.title = 'Axiom or escape-hatch boundary';
      } else if (sorrySet.has(lineNo)) {
        gEl.className = 'lv-gutter g-sorry';
        gEl.textContent = '?';
        gEl.title = 'Open sorry placeholder';
      } else if (guardSet.has(lineNo)) {
        gEl.className = 'lv-gutter g-guard';
        gEl.textContent = '✓';
        gEl.title = 'Compile-time pure-kernel guard';
      } else if (declSet.has(lineNo)) {
        gEl.className = 'lv-gutter g-decl';
        gEl.textContent = '·';
      } else {
        gEl.className = 'lv-gutter';
      }

      const srcEl = document.createElement('span');
      srcEl.className = 'lv-src';
      srcEl.appendChild(highlightLeanLine(lines[i], qLow));

      row.append(lnEl, gEl, srcEl);
      frag.appendChild(row);
    }

    codeWrap.appendChild(frag);
    bodyEl.replaceChildren(codeWrap);
  }

  modeBtn.addEventListener('click', () => {
    beautified = !beautified;
    modeBtn.classList.toggle('active', beautified);
    modeBtn.textContent = beautified ? 'BEAUTIFIED + LATEX' : 'RAW LEAN';
    renderCode();
  });
  foldBtn.addEventListener('click', () => {
    foldProofs = !foldProofs;
    expandedFolds.clear();
    foldBtn.classList.toggle('active', foldProofs);
    foldBtn.textContent = foldProofs ? 'UNFOLD PROOFS' : 'FOLD PROOFS';
    if (foldProofs && !beautified) {
      beautified = true;
      modeBtn.classList.add('active');
      modeBtn.textContent = 'BEAUTIFIED + LATEX';
    }
    renderCode();
  });
  outlineSel.addEventListener('change', () => {
    const ln = parseInt(outlineSel.value, 10);
    if (ln > 0) jumpToLine(ln);
  });
  searchIn.addEventListener('input', () => {
    searchQuery = searchIn.value;
    matchCursor = 0;
    renderCode();
    if (matchLines.length) jumpToLine(matchLines[0]);
  });
  prevBtn.addEventListener('click', () => {
    if (!matchLines.length) return;
    matchCursor = (matchCursor - 1 + matchLines.length) % matchLines.length;
    jumpToLine(matchLines[matchCursor]);
    matchCntEl.textContent = `${matchCursor + 1}/${matchLines.length}`;
  });
  nextBtn.addEventListener('click', () => {
    if (!matchLines.length) return;
    matchCursor = (matchCursor + 1) % matchLines.length;
    jumpToLine(matchLines[matchCursor]);
    matchCntEl.textContent = `${matchCursor + 1}/${matchLines.length}`;
  });
  copyBtn.addEventListener('click', async () => {
    if (!curSource?.content) return;
    try {
      await navigator.clipboard.writeText(curSource.content);
      copyBtn.textContent = 'COPIED';
      setTimeout(() => { copyBtn.textContent = 'COPY'; }, 1200);
    } catch (_) {}
  });
  maxBtn.addEventListener('click', () => {
    const isMax = drawerEl.classList.toggle('is-maximized');
    maxBtn.textContent = isMax ? 'RESTORE' : 'EXPAND';
  });
  closeBtn.addEventListener('click', close);

  async function open(modPath, opts = {}) {
    const { repo, relPath } = repoAndRelPathForModule(modPath, opts);
    const sha = opts.sha || ctx.getHeadSha?.(repo) || 'main';
    const cacheKey = `${repo}:${sha}:${relPath}`;

    drawerEl.hidden = false;
    titleEl.textContent = modPath || relPath;
    titleEl.title = `${repo}/${relPath}`;
    refPill.textContent = `${repo === 'system' ? 'physproof-system' : 'PhysProof'} @ ${String(sha).slice(0, 7)}`;
    ghLink.href = opts.githubUrl || `https://github.com/mischa-thisness/${repo === 'system' ? 'physproof-system' : 'PhysProof'}/blob/${sha}/${relPath}`;
    targetLine = Number(opts.line) || 0;
    expandedFolds.clear();
    renderLiveActivity(modPath);

    let data = sourceCache.get(cacheKey);
    if (!data) {
      lintBar.replaceChildren();
      bodyEl.replaceChildren(Object.assign(document.createElement('div'), {
        className: 'lv-loading',
        textContent: `Fetching ${relPath} via single-URL edge cache…`,
      }));
      try {
        const qs = `/?src=${encodeURIComponent(relPath)}&repo=${encodeURIComponent(repo)}&sha=${encodeURIComponent(sha)}`;
        const res = await fetch(qs);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        if (!json?.ok || typeof json.content !== 'string') throw new Error(json?.error || 'Source unavailable');
        data = {
          modPath: modPath || relPath,
          repo: json.repo || repo,
          relPath: json.path || relPath,
          ref: json.ref || sha,
          githubUrl: json.github_url || ghLink.href,
          content: json.content,
          analysis: analyzeLeanSource(json.content),
        };
        sourceCache.set(cacheKey, data);
      } catch (err) {
        const errDiv = document.createElement('div');
        errDiv.className = 'lv-error';
        errDiv.textContent = `Could not fetch ${relPath} (${err?.message || err}). Use GITHUB ↗ above to view directly.`;
        bodyEl.replaceChildren(errDiv);
        return;
      }
    }

    curSource = data;
    ghLink.href = data.githubUrl;
    refPill.textContent = `${data.repo === 'system' ? 'physproof-system' : 'PhysProof'} @ ${String(data.ref).slice(0, 7)}`;

    const oFrag = document.createDocumentFragment();
    const defOpt = document.createElement('option');
    defOpt.value = '0';
    defOpt.textContent = `Outline (${data.analysis.outline.length} declarations)`;
    oFrag.appendChild(defOpt);
    for (const d of data.analysis.outline) {
      const opt = document.createElement('option');
      opt.value = String(d.line);
      opt.textContent = `L${d.line} · ${d.kind} ${d.name}`;
      oFrag.appendChild(opt);
    }
    outlineSel.replaceChildren(oFrag);

    renderLintBar(data.analysis);
    renderCode();
    if (opts.decl) {
      const hit = data.analysis.outline.find((d) => d.name === opts.decl || opts.decl.endsWith(`.${d.name}`));
      if (hit) jumpToLine(hit.line);
    } else if (targetLine > 0) {
      jumpToLine(targetLine);
    } else {
      bodyEl.scrollTop = 0;
    }
  }

  return { open, close, isOpen };
}
