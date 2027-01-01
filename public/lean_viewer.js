// PhysProof Live — Lazy-Loaded High-Craft Lean 4 Source, Math/LaTeX & Epistemic Linter Viewer
// Strictly lazy-loaded on demand (+0 B cold boot, strict CSP zero inline styles, zero innerHTML).

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
// The browser keeps a module whose own imports failed as failed, so after a failure files are asked for under another address.
let failedLoads = 0;
const assetUrl = (p) => {
  const query = [ASSET_V && `v=${encodeURIComponent(ASSET_V)}`, failedLoads && `try=${failedLoads}`].filter(Boolean).join('&');
  return query ? `${p}?${query}` : p;
};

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
const MAX_SOURCE_CACHE = 24;
function putSourceCache(key, val) {
  if (sourceCache.has(key)) sourceCache.delete(key);
  sourceCache.set(key, val);
  while (sourceCache.size > MAX_SOURCE_CACHE) {
    const oldest = sourceCache.keys().next().value;
    if (oldest !== undefined) sourceCache.delete(oldest);
    else break;
  }
}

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
  to: '→', rightarrow: '→', leftarrow: '←', mapsto: '↦', leftrightarrow: '↔', hookrightarrow: '↪',
  implies: '⇒', Rightarrow: '⇒', iff: '⇔', Leftrightarrow: '⇔', succ: '≻',
  times: '×', cdot: '·', ast: '∗', circ: '∘', bullet: '•',
  otimes: '⊗', oplus: '⊕', pm: '±', mp: '∓', dagger: '†',
  sum: '∑', prod: '∏', int: '∫', oint: '∮',
  ln: 'ln', min: 'min', sup: 'sup', Pr: 'Pr',
  langle: '⟨', rangle: '⟩', lceil: '⌈', rceil: '⌉', lfloor: '⌊', rfloor: '⌋',
  Vert: '‖', vert: '|', '|': '‖', mid: '∣', parallel: '∥', perp: '⊥', top: '⊤', bot: '⊥',
  ldots: '…', cdots: '⋯', dots: '…', quad: ' ', qquad: '  ', ',': ' ', ';': ' ', '!': '',
  '%': '%', '_': '_', '{': '{', '}': '}',
};
const LATEX_NO_TRAIL_SPACE = new Set([
  'quad', 'qquad', ',', ';', '!', '{', 'langle', 'lceil', 'lfloor', 'neg', 'Delta', 'partial', 'nabla',
]);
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
      const hadSpace = i < s.length && s[i] === ' ';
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
      } else if (cmd === 'mathcal' || cmd === 'mathscr' || cmd === 'mathfrak') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        const sp = document.createElement('span');
        sp.className = 'lv-math-cal';
        sp.textContent = g;
        frag.appendChild(sp);
      } else if (cmd === 'mathbin' || cmd === 'mathrel' || cmd === 'mathord') {
        flush();
        const [g, n1] = readBalancedGroup(s, i);
        i = n1;
        frag.appendChild(renderLatexNodes(g));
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
      } else if (LATEX_SYMS[cmd] !== undefined) {
        buf += LATEX_SYMS[cmd];
        if (
          hadSpace &&
          !LATEX_NO_TRAIL_SPACE.has(cmd) &&
          i < s.length &&
          !/^[)\]},.;:^_]/.test(s[i]) &&
          !s.startsWith('\\rangle', i) &&
          !s.startsWith('\\rceil', i) &&
          !s.startsWith('\\rfloor', i)
        ) {
          buf += ' ';
        }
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
  badge.className = 'lv-doc-badge lab-t';
  badge.textContent = isModuleDoc ? `/-! L${startLine}` : `/-- L${startLine}`;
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

/** Marks the search text in what a docstring card shows. */
function markTextHits(card, queryLower) {
  const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (let node of nodes) {
    if (node.parentElement.closest('.lv-doc-badge')) continue;
    for (let idx; (idx = node.data.toLowerCase().indexOf(queryLower)) >= 0; ) {
      const hit = document.createElement('span');
      hit.className = 'tk-hit';
      const found = node.splitText(idx);
      node = found.splitText(queryLower.length);
      found.replaceWith(hit);
      hit.appendChild(found);
    }
  }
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

// A declaration's keyword and name. Attributes and modifiers may stand on the same line before it, as in
// `@[simp] public theorem foo`. DECL_LEAD in scripts/extract_physproof.py does the same for the counts of the module pages.
// A name can start with any letter (`σx_mul_σy`). Only an instance can do without one.
const DECL_LINE_RE = new RegExp(
  '^\\s*(?:(?:omit|include|open|set_option|variable)\\b.*?\\bin\\s+)*' +
    '(?:@\\[(?:[^\\[\\]]|\\[(?:[^\\[\\]]|\\[[^\\[\\]]*\\])*\\])*\\]\\s*)*' +
    '(?:(?:public|private|protected|noncomputable|partial|unsafe|nonrec|local|scoped|meta)\\s+)*' +
    "(theorem|lemma|def|abbrev|structure|class|inductive|instance|opaque|axiom)\\b\\s*([\\p{L}_«][\\p{L}\\p{N}_'.!?«»]*)?",
  'u'
);

// A line comment, the start of a block comment, a raw string, a quote as a character, or a string that may run over lines.
const LEAN_COMMENT_OR_STRING_RE = /--.*|\/-|\br(#*)"[\s\S]*?"\1|'\\?"'|"(?:\\[\s\S]|[^"\\])*"?/g;
const LEAN_COMMENT_EDGE_RE = /\/-|-\//g;

/** The text without comments and without what strings say. Line breaks stay. As `strip_lean_comments` in scripts/metadata_v2.py. */
function leanCodeOnly(text) {
  let out = '';
  let at = 0;
  LEAN_COMMENT_OR_STRING_RE.lastIndex = 0;
  for (let m; (m = LEAN_COMMENT_OR_STRING_RE.exec(text)); LEAN_COMMENT_OR_STRING_RE.lastIndex = at) {
    out += text.slice(at, m.index);
    at = m.index + m[0].length;
    if (m[0] === '/-') {
      for (let depth = 1; depth > 0; ) {
        LEAN_COMMENT_EDGE_RE.lastIndex = at;
        const edge = LEAN_COMMENT_EDGE_RE.exec(text);
        depth = edge ? depth + (edge[0] === '/-' ? 1 : -1) : 0;
        at = edge ? edge.index + 2 : text.length;
      }
    } else if (!m[0].startsWith('--')) {
      out += '""';
    }
    out += '\n'.repeat(text.slice(m.index, at).split('\n').length - 1);
  }
  return out + text.slice(at);
}

// A line at the left margin that starts something new, so that the declaration before it has ended.
const TOP_LEVEL_RE = /^(?:end|section|namespace|variable|open|universe|noncomputable|example|instance|attribute|local|scoped|set_option|mutual|syntax|macro|elab|notation|infix[lr]?|run_cmd|assert_\w+|deriving|public|private|protected|theorem|lemma|def|abbrev|structure|class|inductive|opaque|axiom)\b|^(?:#|@\[|\/-|--)/;
const NAME_RE = /[\p{L}_«][\p{L}\p{N}_'!?«»]*(?:\.[\p{L}_«][\p{L}\p{N}_'!?«»]*)*/gu;

/** Gives each declaration its last line, its statement (up to the outer `:=`) and the earlier ones of this file that its text names. */
function measureDecls(lines, outline, docBlocks) {
  const inDoc = new Set();
  for (const d of docBlocks) for (let n = d.startLine; n <= d.endLine; n++) inDoc.add(n);
  const byName = new Map();
  outline.forEach((d, i) => {
    const next = outline[i + 1]?.line ?? lines.length + 1;
    let end = d.line;
    for (let n = d.line + 1; n < next; n++) {
      const t = lines[n - 1];
      if (inDoc.has(n) || TOP_LEVEL_RE.test(t)) break;
      if (t.trim()) end = n;
    }
    d.end = end;
    let depth = 0;
    d.stmtEnd = end;
    const stmt = [];
    scan: for (let n = d.line; n <= end; n++) {
      const t = lines[n - 1].replace(/--.*$/, '');
      for (let c = 0; c < t.length; c++) {
        if ('([{⟨⦃'.includes(t[c])) depth++;
        else if (')]}⟩⦄'.includes(t[c])) depth--;
        else if (depth === 0 && (t.startsWith(':=', c) || (t[c] === '|' && !t.slice(0, c).trim()) || /^\swhere\s*$/.test(t.slice(c)))) {
          if (t.slice(0, c).trim()) stmt.push(t.slice(0, c).trim());
          d.stmtEnd = t[c] === '|' ? n - 1 : n;
          break scan;
        }
      }
      if (t.trim()) stmt.push(t.trim());
    }
    d.stmt = stmt.join(' ').replace(/\s+/g, ' ');
    d.uses = [];
    d.usedBy = [];
    const found = new Set();
    const own = lines.slice(d.line - 1, end).join('\n').replace(/--.*$/gm, '').replace(/"(?:\\.|[^"\\])*"/g, '');
    for (const [tok] of own.matchAll(NAME_RE)) {
      const seg = tok.split('.');
      // `Ns.lemma` and `lemma.symm` both name `lemma`.
      for (let a = 0; a < seg.length; a++) {
        for (let b = seg.length; b > a; b--) {
          const j = byName.get(seg.slice(a, b).join('.'));
          if (j !== undefined) found.add(j);
        }
      }
    }
    for (const j of [...found].sort((x, y) => x - y)) {
      d.uses.push(j);
      outline[j].usedBy.push(i);
    }
    byName.set(d.name, i);
  });
}

export function analyzeLeanSource(content) {
  const text = String(content || '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const codeLines = leanCodeOnly(text).split('\n');
  const outline = [];
  const imports = []; // { mod, line }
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

    const codeOnly = codeLines[i];
    const impM = /^\s*(?:public\s+|private\s+|meta\s+)*import\s+(?:all\s+)?([A-Za-z_][A-Za-z0-9_'.]*)/.exec(codeOnly);
    if (impM && impM[1]) {
      imports.push({ mod: impM[1], line: lineNo });
    }
    const ppMatch = raw.match(/PP-\d{4}/g);
    if (ppMatch) {
      for (const tag of ppMatch) {
        if (!lint.ppTags.some((x) => x.tag === tag)) lint.ppTags.push({ tag, line: lineNo });
      }
    }
    if (/\bassert_pure_kernel\b/.test(codeOnly)) lint.guards.push(lineNo);
    if (/(?<!\bwarn\.)\bsorry\b/.test(codeOnly) && !/\bsorryAx\b/.test(codeOnly)) lint.sorrys.push(lineNo);
    if (/\bnative_decide\b/.test(codeOnly)) lint.nativeDecide.push(lineNo);
    if (/\b(?:implemented_by|csimp|unsafe|skipKernelTC|trustedArith)\b|@\[extern\b/.test(codeOnly)) {
      lint.escapes.push(lineNo);
    }

    const dm = codeOnly.match(DECL_LINE_RE);
    if (dm && (dm[2] || dm[1] === 'instance')) {
      const kind = dm[1];
      const name = dm[2];
      if (kind === 'axiom') lint.axioms.push({ name, line: lineNo });
      else lint.decls++;
      if (kind === 'theorem' || kind === 'lemma') lint.theorems++;
      if (!name) continue;
      // Attach immediately preceding /-- ... -/ docstring (if any) + formal signature preview
      let doc = '';
      for (let dIdx = docBlocks.length - 1; dIdx >= 0; dIdx--) {
        const db = docBlocks[dIdx];
        if (!db.isMod && lineNo - db.endLine >= 1 && lineNo - db.endLine <= 3) {
          doc = db.text.replace(/\s+/g, ' ').trim().slice(0, 320);
          break;
        }
        if (db.endLine < lineNo - 3) break;
      }
      const sigLines = [];
      for (let s = i; s < Math.min(lines.length, i + 4); s++) {
        const sl = lines[s].replace(/--.*$/, '').trim();
        if (!sl) break;
        const cut = sl.indexOf(':=');
        if (cut >= 0) {
          if (cut > 0) sigLines.push(sl.slice(0, cut).trim());
          break;
        }
        sigLines.push(sl);
      }
      const sig = sigLines.join(' ').replace(/\s+/g, ' ').trim().slice(0, 220);
      outline.push({ kind, name, line: lineNo, doc, sig });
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

  measureDecls(lines, outline, docBlocks);
  // The statement view folds the whole proof of a theorem, and the long `by` blocks of everything else.
  const proofs = outline.filter((d) => (d.kind === 'theorem' || d.kind === 'lemma') && d.end > d.stmtEnd).map((d) => ({ startLine: d.stmtEnd + 1, endLine: d.end }));
  for (const r of proofRanges) if (!proofs.some((q) => r.startLine <= q.endLine && r.endLine >= q.startLine)) proofs.push(r);

  return { lines, outline, imports, docBlocks, proofRanges, proofs, lint };
}

/** What the viewer knows about a file. Only Lean files are checked: `lint` is null for every other language. */
export function analyzeSourceFile(relPath, content) {
  const analysis = analyzeLeanSource(content);
  const { ppTags } = analysis.lint;
  if (/\.lean$/i.test(relPath || '')) return { ...analysis, ppTags };
  return { lines: analysis.lines, outline: [], imports: [], docBlocks: [], proofRanges: [], proofs: [], lint: null, ppTags };
}

export const REPO_META = {
  physproof: { owner: 'mischa-thisness', slug: 'PhysProof', pinnedRef: 'main', defaultEntry: 'PhysProof.lean', license: 'CC0-1.0' },
  system: { owner: 'mischa-thisness', slug: 'physproof-system', pinnedRef: 'main', defaultEntry: 'README.md', license: 'MIT' },
  live: { owner: 'mischa-thisness', slug: 'physproof-live', pinnedRef: 'main', defaultEntry: 'README.md', license: 'MIT' },
  forge: { owner: 'mischa-thisness', slug: 'physproof-forge', pinnedRef: 'main', defaultEntry: 'README.md', license: 'MIT' },
  mathlib4: { owner: 'leanprover-community', slug: 'mathlib4', pinnedRef: 'b19a33db3379b26e9dd8e640ee93c4f0548fca0a', defaultEntry: 'Mathlib.lean', license: 'Apache-2.0' },
  batteries: { owner: 'leanprover-community', slug: 'batteries', pinnedRef: '18769424d1fbdc9c879be31a1c59d2f3aa5622b1', defaultEntry: 'Batteries.lean', license: 'Apache-2.0' },
  aesop: { owner: 'leanprover-community', slug: 'aesop', pinnedRef: 'ca855b22e68cfea2e5c1c10cc7df40ed293e1cc2', defaultEntry: 'Aesop.lean', license: 'Apache-2.0' },
  quote4: { owner: 'leanprover-community', slug: 'quote4', pinnedRef: '18f91fdfbd847b5caa9f53cab0431d61a070bb7e', defaultEntry: 'Qq.lean', license: 'Apache-2.0' },
  proofwidgets4: { owner: 'leanprover-community', slug: 'ProofWidgets4', pinnedRef: 'b73b2425e20b658d63cd5ae2ed30be6348834470', defaultEntry: 'ProofWidgets.lean', license: 'Apache-2.0' },
  'import-graph': { owner: 'leanprover-community', slug: 'import-graph', pinnedRef: 'f0ec96a5dd1e6b3bc30b24b8d4a8654f44400fb4', defaultEntry: 'ImportGraph.lean', license: 'Apache-2.0' },
  leansearchclient: { owner: 'leanprover-community', slug: 'LeanSearchClient', pinnedRef: 'bb1df0f7eae8bd95584b37b5f6bd33c6440d2e3c', defaultEntry: 'LeanSearchClient.lean', license: 'Apache-2.0' },
  plausible: { owner: 'leanprover-community', slug: 'plausible', pinnedRef: 'a8bf4891aaf66ddc65658bd750547a9bf92d24e9', defaultEntry: 'Plausible.lean', license: 'Apache-2.0' },
  'lean4-cli': { owner: 'leanprover', slug: 'lean4-cli', pinnedRef: '34f029c3662d55f9d83b8231c636030769aaa555', defaultEntry: 'Cli.lean', license: 'Apache-2.0' },
  lean4: { owner: 'leanprover', slug: 'lean4', pinnedRef: 'v4.37.0', defaultEntry: 'src/Init/Prelude.lean', license: 'Apache-2.0' },
  tauceti: { owner: 'TauCetiProject', slug: 'TauCeti', pinnedRef: '5eceea9073037a033fd61c84f586d182422eb7f2', defaultEntry: 'TauCeti.lean', license: 'Apache-2.0' },
  nanoda: { owner: 'ammkrn', slug: 'nanoda_lib', pinnedRef: 'master', defaultEntry: 'README.md', license: 'Apache-2.0' },
  'openai-math': { owner: 'openai', slug: 'math', pinnedRef: '25d68c071b4859f800ddbe07a3d51f37830104d2', defaultEntry: 'README.md', license: 'Apache-2.0 (External Benchmark · Lean v4.34.1)' },
};

const REPO_BY_OWNER_SLUG = new Map();
for (const [id, m] of Object.entries(REPO_META)) {
  REPO_BY_OWNER_SLUG.set(`${m.owner}/${m.slug}`.toLowerCase(), id);
  REPO_BY_OWNER_SLUG.set(id.toLowerCase(), id);
  REPO_BY_OWNER_SLUG.set(m.slug.toLowerCase(), id);
}
REPO_BY_OWNER_SLUG.set('mathlib', 'mathlib4');
REPO_BY_OWNER_SLUG.set('qq', 'quote4');
REPO_BY_OWNER_SLUG.set('proofwidgets', 'proofwidgets4');
REPO_BY_OWNER_SLUG.set('importgraph', 'import-graph');
REPO_BY_OWNER_SLUG.set('cli', 'lean4-cli');
REPO_BY_OWNER_SLUG.set('metal', 'system');
REPO_BY_OWNER_SLUG.set('verified-metal', 'system');

function getRepoMeta(repoId) {
  const key = REPO_BY_OWNER_SLUG.get(String(repoId || 'physproof').toLowerCase()) || 'physproof';
  return { id: key, ...REPO_META[key] };
}

function repoGithubBlobUrl(repoId, ref, relPath) {
  const rm = getRepoMeta(repoId);
  const effRef = ref || rm.pinnedRef || 'main';
  return `https://github.com/${rm.owner}/${rm.slug}/blob/${effRef}/${relPath}`;
}

export function stripLakeFacet(raw) {
  const s = String(raw || '').trim();
  const m = /^([A-Za-z0-9_.'/-]+):([a-z0-9_.:-]+)$/i.exec(s);
  if (!m) return { base: s, facet: '' };
  return { base: m[1], facet: m[2] };
}

export function parseGitHubSourceUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  const blobM = s.match(
    /^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(?:blob|raw|tree)\/([^/#?]+)\/([^#?]+)(?:#(.+))?$/i
  );
  if (blobM) {
    // A folder is not a source file: the link goes to GitHub.
    if (/^https:\/\/github\.com\/[^/]+\/[^/]+\/tree\//i.test(s) && !/\.[A-Za-z0-9]+\/?$/.test(blobM[4])) return null;
    const repo = REPO_BY_OWNER_SLUG.get(`${blobM[1]}/${blobM[2]}`.toLowerCase());
    if (!repo) return null;
    let relPath = decodeURIComponent(blobM[4]).replace(/^\/+|\/+$/g, '');
    if (!/\.[A-Za-z0-9]+$/.test(relPath) && relPath !== 'lean-toolchain' && relPath !== 'LICENSE') {
      relPath = `${relPath}.lean`;
    }
    const anchor = blobM[5] ? decodeURIComponent(blobM[5]) : '';
    const lineM = /^L(\d+)/i.exec(anchor);
    return {
      repo,
      sha: decodeURIComponent(blobM[3]),
      relPath,
      anchor: lineM ? '' : anchor,
      line: lineM ? Number(lineM[1]) : 0,
      githubUrl: s,
    };
  }
  const rawM = s.match(
    /^https:\/\/raw\.githubusercontent\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/([^/#?]+)\/([^#?]+)(?:#(.+))?$/i
  );
  if (rawM) {
    const repo = REPO_BY_OWNER_SLUG.get(`${rawM[1]}/${rawM[2]}`.toLowerCase());
    if (!repo) return null;
    const relPath = decodeURIComponent(rawM[4]).replace(/^\/+/, '');
    const sha = decodeURIComponent(rawM[3]);
    return {
      repo,
      sha,
      relPath,
      anchor: rawM[5] ? decodeURIComponent(rawM[5]) : '',
      line: 0,
      githubUrl: repoGithubBlobUrl(repo, sha, relPath),
    };
  }
  const repoOnlyM = s.match(/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/?(?:#(.+))?$/i);
  if (repoOnlyM) {
    const repo = REPO_BY_OWNER_SLUG.get(`${repoOnlyM[1]}/${repoOnlyM[2]}`.toLowerCase());
    if (!repo) return null;
    const rm = REPO_META[repo];
    return {
      repo,
      sha: rm.pinnedRef,
      relPath: rm.defaultEntry,
      anchor: repoOnlyM[3] ? decodeURIComponent(repoOnlyM[3]) : '',
      line: 0,
      githubUrl: repoGithubBlobUrl(repo, rm.pinnedRef, rm.defaultEntry),
    };
  }
  return null;
}

function resolveRelativePath(baseRelPath, href) {
  const [rawPath, hashPart = ''] = String(href || '').split('#');
  const cleanPath = rawPath.split('?')[0];
  const baseParts = String(baseRelPath || '').split('/').slice(0, -1);
  const segs = cleanPath.startsWith('/') ? [] : baseParts;
  for (const seg of cleanPath.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') {
      if (segs.length) segs.pop();
    } else {
      segs.push(seg);
    }
  }
  const rawAnchor = hashPart ? decodeURIComponent(hashPart) : '';
  const lineM = /^L(\d+)/i.exec(rawAnchor);
  return {
    relPath: segs.join('/'),
    anchor: lineM ? '' : rawAnchor,
    line: lineM ? Number(lineM[1]) : 0,
  };
}

function oaiVendorPrefix(pathOrMod) {
  const s = String(pathOrMod || '').replace(/^\/+/, '');
  return /^OAI[./]NumberTheory[./]PiExponent(?:[./]|\.lean$|$)/i.test(s)
    ? 'vendor/openai-pi-exponent/'
    : /^OAI[./]MathematicalPhysics[./]VacuumCollapse[./]/i.test(s)
      ? 'vendor/openai-cosmic-censorship/'
      : 'vendor/openai-math/';
}

const RECONSTRUCTION_ROOT_RE = /^(?:OSReconstruction|GaussianField|GeneralResults|HeatKernel|Lattice|Nuclear|SchwartzNuclear|SmoothCircle)[./]/;

function reconstructionVendorPrefix(pathOrMod) {
  return pathOrMod.startsWith('OSReconstruction') ? 'vendor/os-reconstruction/' : 'vendor/gaussian-field/';
}

export function repoAndRelPathForModule(modPath, opts = {}, corpusRows = null) {
  const urlParsed = parseGitHubSourceUrl(opts.url || modPath);
  if (urlParsed) {
    return {
      repo: urlParsed.repo,
      relPath: urlParsed.relPath,
      sha: opts.sha || urlParsed.sha,
      anchor: opts.anchor || urlParsed.anchor,
      line: opts.line || urlParsed.line || 0,
      githubUrl: opts.githubUrl || urlParsed.githubUrl,
      directUrl: '',
      facet: '',
    };
  }
  if (opts.directUrl || (typeof modPath === 'string' && modPath.startsWith('/') && /\.md(?:$|[?#])/i.test(modPath))) {
    const raw = opts.directUrl || modPath;
    const [uPath, uHash = ''] = raw.split('#');
    return {
      repo: 'live',
      relPath: uPath.replace(/^\/+/, ''),
      sha: 'live',
      anchor: opts.anchor || (uHash ? decodeURIComponent(uHash) : ''),
      line: opts.line || 0,
      githubUrl: opts.githubUrl || uPath,
      directUrl: uPath,
      facet: '',
    };
  }
  if (opts.repo && opts.relPath) {
    const rm = getRepoMeta(opts.repo);
    return {
      repo: rm.id,
      relPath: opts.relPath.replace(/^\/+/, ''),
      sha: opts.sha || (rm.owner !== 'mischa-thisness' ? rm.pinnedRef : ''),
      anchor: opts.anchor || '',
      line: opts.line || 0,
      githubUrl: opts.githubUrl || '',
      directUrl: '',
      facet: '',
    };
  }

  const stripped = stripLakeFacet(modPath);
  const p = stripped.base.replace(/^\.\//, '').replace(/\/+$/, '');
  const facet = stripped.facet;
  const mk = (repoId, relPath, extraSha = '') => {
    const rm = getRepoMeta(repoId);
    const sha = opts.sha || extraSha || (rm.owner !== 'mischa-thisness' ? rm.pinnedRef : '');
    return {
      repo: rm.id,
      relPath: relPath.replace(/^\/+/, ''),
      sha,
      anchor: opts.anchor || '',
      line: opts.line || 0,
      githubUrl: opts.githubUrl || '',
      directUrl: '',
      facet,
    };
  };

  if (opts.relPath) {
    const repo = opts.repo || (p.startsWith('PhysProofOS') || p.startsWith('PhysProofISA') || p.startsWith('PhysProofSoC') || p.startsWith('PhysProofSystem') ? 'system' : 'physproof');
    return mk(repo, opts.relPath);
  }

  // Exact Lake executables, package names, and system source shortcuts
  const pLow = p.toLowerCase();
  if (pLow === 'cache' || pLow === 'cache.main') return mk('mathlib4', 'Cache/Main.lean');
  if (pLow === 'mathlib' || pLow === 'mathlib4') return mk('mathlib4', 'Mathlib.lean');
  if (pLow === 'batteries') return mk('batteries', 'Batteries.lean');
  if (pLow === 'aesop') return mk('aesop', 'Aesop.lean');
  if (pLow === 'qq' || pLow === 'quote4') return mk('quote4', 'Qq.lean');
  if (pLow === 'proofwidgets' || pLow === 'proofwidgets4') return mk('proofwidgets4', 'ProofWidgets.lean');
  if (pLow === 'importgraph' || pLow === 'import-graph') return mk('import-graph', 'ImportGraph.lean');
  if (pLow === 'importgraphlake') return mk('import-graph', 'ImportGraphLake.lean');
  if (pLow === 'leansearchclient') return mk('leansearchclient', 'LeanSearchClient.lean');
  if (pLow === 'plausible') return mk('plausible', 'Plausible.lean');
  if (pLow === 'cli' || pLow === 'lean4-cli') return mk('lean4-cli', 'Cli.lean');
  if (pLow === 'tauceti') return mk('tauceti', 'TauCeti.lean');
  if (pLow === 'init') return mk('lean4', 'src/Init.lean');
  if (pLow === 'std') return mk('lean4', 'src/Std.lean');
  if (pLow === 'lean') return mk('lean4', 'src/Lean.lean');
  if (pLow === 'lake') return mk('lean4', 'src/lake/Lake.lean');
  if (pLow === 'piso-audit') return mk('physproof', 'PhysProof/Foundations/Metatheory/PisoAuditCli.lean');
  if (pLow === 'physproof' || pLow === 'physproof.git') return mk('physproof', 'PhysProof.lean');
  if (pLow === 'physproofisa') return mk('system', 'isa/PhysProofISA.lean');
  if (pLow === 'physproofos') return mk('system', 'os/PhysProofOS.lean');
  if (pLow === 'physproofsoc') return mk('system', 'silicon/PhysProofSoC.lean');
  if (pLow === 'physproofsystem') return mk('system', 'integration/PhysProofSystem.lean');
  if (p === 'PhysProofSoC.Mutants') return mk('system', 'silicon/PhysProofSoC/Mutants/Mutant01_DropPmpLockLatch.lean');
  if (p === 'crates/soc-wasm' || p === 'silicon/crates/soc-wasm') return mk('system', 'silicon/crates/soc-wasm/src/lib.rs');
  if (p === 'firmware' || p === 'os/firmware') return mk('system', 'os/firmware/src/lib.rs');

  // Direct non-Lean files (.md, .v, .sv, .rs, .py, .toml, .json, .yaml, .bib, .cff, .txt, lean-toolchain;
  // plus first-party .ts, .mjs, .js, .css, .wgsl behind SENSITIVE_SRC_DENY_RE)
  if (/^(?:lean-toolchain|LICENSE)$/i.test(p) || /\.(?:md|v|sv|rs|py|toml|json|yaml|yml|bib|cff|txt|ts|mjs|js|css|wgsl)$/i.test(p)) {
    const cleanRel = p.replace(/^\/+/, '');
    if (/^rtl\//i.test(cleanRel)) return mk('system', `silicon/${cleanRel}`);
    if (/^(?:silicon|os|os-aeneas|isa|integration|metal)\//i.test(cleanRel)) return mk('system', cleanRel);
    if (/^firmware\//i.test(cleanRel)) return mk('system', `os/${cleanRel}`);
    if (/^(?:crates|src|scripts|public|dossiers|chronicle|tests)\//i.test(cleanRel) && !opts.repo) return mk('live', cleanRel);
    if (/^(?:campaigns|guards|wave2|tools)\//i.test(cleanRel) && !opts.repo) return mk('forge', cleanRel);
    const defRepo = opts.repo || 'physproof';
    return mk(defRepo, cleanRel, defRepo === 'physproof' || defRepo === 'system' || defRepo === 'live' || defRepo === 'forge' || defRepo === 'metal' ? 'main' : '');
  }

  // Explicit .lean paths (including leaf filenames resolved against PPL3 corpus rows)
  if (/\.lean$/i.test(p)) {
    const cleanRel = p.replace(/^\/+/, '');
    if (!cleanRel.includes('/') && Array.isArray(corpusRows) && corpusRows.length) {
      const stem = cleanRel.slice(0, -5);
      const hit = corpusRows.find((r) => r?.path && (r.path === stem || r.path.endsWith(`.${stem}`)));
      if (hit) return repoAndRelPathForModule(hit.path, opts, null);
    }
    if (/^(?:os|os-aeneas|isa|silicon|integration)\//i.test(cleanRel)) return mk('system', cleanRel);
    if (/^(?:Cache|Mathlib|Archive|Counterexamples|MathlibTest)\//i.test(cleanRel)) return mk('mathlib4', cleanRel);
    if (/^Batteries\//i.test(cleanRel)) return mk('batteries', cleanRel);
    if (/^Aesop\//i.test(cleanRel)) return mk('aesop', cleanRel);
    if (/^Qq\//i.test(cleanRel)) return mk('quote4', cleanRel);
    if (/^ProofWidgets\//i.test(cleanRel)) return mk('proofwidgets4', cleanRel);
    if (/^(?:ImportGraph|ImportGraphLake|ImportGraphTest|executables)\//i.test(cleanRel)) return mk('import-graph', cleanRel);
    if (/^LeanSearchClient\//i.test(cleanRel)) return mk('leansearchclient', cleanRel);
    if (/^Plausible\//i.test(cleanRel)) return mk('plausible', cleanRel);
    if (/^Cli\//i.test(cleanRel)) return mk('lean4-cli', cleanRel);
    if (/^TauCeti\//i.test(cleanRel)) return mk('tauceti', cleanRel);
    if (/^(?:Init|Std|Lean)\//i.test(cleanRel)) return mk('lean4', `src/${cleanRel}`);
    if (/^Lake\//i.test(cleanRel)) return mk('lean4', `src/lake/${cleanRel}`);
    if (/^OAI\//i.test(cleanRel)) return mk('physproof', `${oaiVendorPrefix(cleanRel)}${cleanRel}`);
    if (/^EllipticPdes\//i.test(cleanRel)) return mk('physproof', `vendor/elliptic-pde/${cleanRel}`);
    if (RECONSTRUCTION_ROOT_RE.test(cleanRel)) return mk('physproof', `${reconstructionVendorPrefix(cleanRel)}${cleanRel}`);
    const repo = opts.repo || 'physproof';
    return mk(repo, cleanRel);
  }

  // Dotted Lean module namespace resolution across the full 16-repo ecosystem
  const slashPath = `${p.replace(/\./g, '/')}.lean`;
  if (/^(?:Cache|Mathlib|Archive|Counterexamples|MathlibTest)\./.test(p)) return mk('mathlib4', slashPath);
  if (p.startsWith('Batteries.')) return mk('batteries', slashPath);
  if (p.startsWith('Aesop.')) return mk('aesop', slashPath);
  if (p.startsWith('Qq.')) return mk('quote4', slashPath);
  if (p.startsWith('ProofWidgets.')) return mk('proofwidgets4', slashPath);
  if (/^(?:ImportGraph|ImportGraphLake|ImportGraphTest|executables)\./.test(p)) return mk('import-graph', slashPath);
  if (p.startsWith('LeanSearchClient.')) return mk('leansearchclient', slashPath);
  if (p.startsWith('Plausible.')) return mk('plausible', slashPath);
  if (p.startsWith('Cli.')) return mk('lean4-cli', slashPath);
  if (p.startsWith('TauCeti.')) return mk('tauceti', slashPath);
  if (/^(?:Init|Std|Lean)\./.test(p)) return mk('lean4', `src/${slashPath}`);
  if (p.startsWith('Lake.')) return mk('lean4', `src/lake/${slashPath}`);

  if (p.startsWith('PhysProofISA.')) return mk('system', `isa/${slashPath}`);
  if (p === 'PhysProofOS.Firmware' || p === 'PhysProofOS.FirmwareRefinement' || p.startsWith('PhysProofOS.Firmware.')) {
    return mk('system', `os-aeneas/${slashPath}`);
  }
  if (p.startsWith('PhysProofOS.') || p.startsWith('LeanOS.')) {
    const osPath = p.startsWith('LeanOS.') ? `PhysProofOS/${p.slice(7).replace(/\./g, '/')}.lean` : slashPath;
    return mk('system', `os/${osPath}`);
  }
  if (p.startsWith('PhysProofSoC.')) return mk('system', `silicon/${slashPath}`);
  if (p.startsWith('PhysProofSystem.')) return mk('system', `integration/${slashPath}`);
  if (p.startsWith('VerifiedMetal.')) {
    if (/Rv64Monitor/i.test(p)) return mk('system', 'metal/tcb/vm-stage0/src/main.rs');
    if (/Stage0|VmStage0|Lrat/i.test(p)) return mk('system', 'silicon/PhysProofSoC/Lrat0.lean');
    if (/Trace2FSM/i.test(p)) return mk('system', 'metal/synth/vm-trace-learn/src/lstar.rs');
    if (/MetalSmt/i.test(p)) return mk('system', 'metal/synth/metal-smt/src/lib.rs');
    if (/Pcbm|Control/i.test(p)) return mk('forge', 'docs/blueprints/2026-12-17_tri_ultra_discovery_and_verified_metal_master_plan.md');
    return mk('forge', 'docs/research/DR-20261217-28F2_tri_ultra_surplus_compute_physproof_verified_metal.md');
  }

  if (p.startsWith('OAI.')) return mk('physproof', `${oaiVendorPrefix(p)}${slashPath}`);
  if (p.startsWith('EllipticPdes.')) return mk('physproof', `vendor/elliptic-pde/${slashPath}`);
  if (RECONSTRUCTION_ROOT_RE.test(p)) return mk('physproof', `${reconstructionVendorPrefix(p)}${slashPath}`);
  if (p.startsWith('QuantumInfo.')) return mk('physproof', `PhysProof/${slashPath}`);
  if (opts.repo) return mk(opts.repo, slashPath);
  return mk('physproof', slashPath);
}

export function normalizeLeanModuleName(modPath, relPath = '', title = '') {
  const candidates = [title, modPath, relPath];
  for (const raw of candidates) {
    const s = stripLakeFacet(raw).base;
    if (!s || /^https?:\/\//i.test(s)) continue;
    if (!s.includes('/') && !/\.lean$/i.test(s)) return s;
  }
  const clean = String(relPath || modPath || '')
    .replace(/^\/+/, '')
    .replace(/^vendor\/(?:lean-quantuminfo|openai-math|openai-pi-exponent|openai-cosmic-censorship|elliptic-pde|os-reconstruction|gaussian-field)\//i, '')
    .replace(/^(?:os-aeneas|os|isa|silicon|integration|src\/lake|src)\//i, '')
    .replace(/\.lean$/i, '');
  return clean ? clean.replace(/\//g, '.') : String(modPath || relPath || '');
}

let mdModP = null;
function ensureMdModule() {
  mdModP ||= import(assetUrl('/md_viewer.js')).catch((err) => { mdModP = null; failedLoads++; throw err; });
  return mdModP;
}

let glossaryModP = null;
function ensureGlossaryModule() {
  glossaryModP ||= import(assetUrl('/glossary_ui.js')).catch((err) => { glossaryModP = null; failedLoads++; throw err; });
  return glossaryModP;
}
let glossaryDataModP = null;
let glossaryDataMod = null;
function ensureGlossaryData() {
  if (glossaryDataMod) return Promise.resolve(glossaryDataMod);
  glossaryDataModP ||= import(assetUrl('/glossary_data.js')).then((m) => (glossaryDataMod = m)).catch((err) => { glossaryDataModP = null; failedLoads++; throw err; });
  return glossaryDataModP;
}

export function createLeanViewer(ctx = {}) {
  ensureViewerCss();

  let drawerEl = document.getElementById('lean-viewer-drawer');
  if (!drawerEl) {
    drawerEl = document.createElement('aside');
    drawerEl.id = 'lean-viewer-drawer';
    drawerEl.className = 'lv-drawer';
    drawerEl.hidden = true;
    drawerEl.setAttribute('aria-label', 'Lean 4 Source and Markdown Viewer');
    document.body.appendChild(drawerEl);
  }

  let curSource = null; // { kind: 'lean'|'md'|'glossary', modPath, repo, relPath, ref, githubUrl, content, analysis, mdAnalysis, mdMod }
  let glossaryCtl = null;
  let lastGlossaryTerm = '';
  let tocObserver = null;
  let mdConceptsMode = (() => {
    try { return localStorage.getItem('ppl_md_concepts') === 'off' ? 'off' : 'subtle'; } catch (_) { return 'subtle'; }
  })();
  let trustGuideMode = (() => {
    try { return localStorage.getItem('ppl_trust_guide') === 'off' ? 'off' : 'on'; } catch (_) { return 'on'; }
  })();
  const glossaryFigures = (data) => data.glossaryMetrics(ctx.getMeta?.(), ctx.getProofMap?.()?.all?.length);
  function lookupGlossaryTip(termId) {
    if (!glossaryDataMod || !termId) return null;
    const e = glossaryDataMod.getGlossaryEntry?.(termId);
    if (!e) return null;
    const figures = glossaryFigures(glossaryDataMod);
    const tech = glossaryDataMod.formatGlossaryProse(e.tech, figures);
    const intTxt = glossaryDataMod.formatGlossaryProse(e.intuition, figures);
    return {
      title: glossaryDataMod.formatGlossaryProse(e.term, figures) || termId,
      tag: 'GLOSSARY',
      tone: 'live',
      body: intTxt ? `${tech}\x1e${intTxt}` : tech,
    };
  }
  let beautified = true;
  let foldProofs = false;
  let searchQuery = '';
  let matchLines = [];
  let matchCursor = 0;
  let targetLine = 0;
  const expandedFolds = new Set();
  const navHistory = [];
  let dossierAutoOpened = false;
  let lastPairedTarget = null; // { modId, modPath, repo, relPath, ref, githubUrl, analysis }

  // Build static chrome once
  const hdr = document.createElement('div');
  hdr.className = 'lv-hdr';
  const hdrL = document.createElement('div');
  hdrL.className = 'lv-hdr-l';
  const backBtn = document.createElement('button');
  backBtn.id = 'lv-back';
  backBtn.type = 'button';
  backBtn.className = 'btn btn-xs btn-nav-round';
  backBtn.dataset.tipKey = 'lv.back';
  backBtn.textContent = '← BACK';
  backBtn.hidden = true;
  const titleEl = document.createElement('span');
  titleEl.className = 'lv-title';
  titleEl.dataset.tipKey = 'lv.title';
  const refPill = document.createElement('span');
  refPill.className = 'lv-ref lab-t';
  refPill.dataset.tipKey = 'lv.ref';
  hdrL.append(backBtn, titleEl, refPill);

  const hdrR = document.createElement('div');
  hdrR.className = 'lv-hdr-r';
  const docsBtn = document.createElement('button');
  docsBtn.id = 'lv-docs-btn';
  docsBtn.type = 'button';
  docsBtn.className = 'btn btn-xs';
  docsBtn.dataset.tipKey = 'lv.docs_archive';
  docsBtn.textContent = 'DOCS';
  docsBtn.hidden = true;
  const dossierBtn = document.createElement('button');
  dossierBtn.id = 'lv-dossier-btn';
  dossierBtn.type = 'button';
  dossierBtn.className = 'btn btn-xs';
  dossierBtn.dataset.tipKey = 'lv.dossier_btn';
  dossierBtn.textContent = 'DOSSIER';
  dossierBtn.setAttribute('aria-pressed', 'false');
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
  closeBtn.className = 'btn btn-xs btn-round';
  closeBtn.dataset.tipKey = 'lv.close';
  closeBtn.setAttribute('aria-label', 'Close Lean source viewer');
  closeBtn.textContent = '✕';
  hdrR.append(docsBtn, dossierBtn, copyBtn, ghLink, maxBtn, closeBtn);
  hdr.append(hdrL, hdrR);

  const toolbar = document.createElement('div');
  toolbar.className = 'lv-toolbar';
  const modeBtn = document.createElement('button');
  modeBtn.id = 'lv-mode-btn';
  modeBtn.type = 'button';
  modeBtn.className = 'btn btn-xs active';
  modeBtn.textContent = 'TYPESET';
  const foldBtn = document.createElement('button');
  foldBtn.id = 'lv-fold-btn';
  foldBtn.type = 'button';
  foldBtn.className = 'btn btn-xs';
  foldBtn.textContent = 'STATEMENTS';
  foldBtn.setAttribute('aria-pressed', 'false');
  const railBtn = document.createElement('button');
  railBtn.id = 'lv-rail-btn';
  railBtn.type = 'button';
  railBtn.className = 'btn btn-xs';
  railBtn.dataset.tipKey = 'lv.rail_btn';
  railBtn.textContent = 'DAG';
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
  matchCntEl.dataset.tipKey = 'lv.matches';
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'btn btn-xs btn-round';
  prevBtn.dataset.tipKey = 'lv.prev';
  prevBtn.textContent = '↑';
  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'btn btn-xs btn-round';
  nextBtn.dataset.tipKey = 'lv.next';
  nextBtn.textContent = '↓';
  searchWrap.append(searchIn, matchCntEl, prevBtn, nextBtn);
  toolbar.append(modeBtn, foldBtn, railBtn, outlineSel, searchWrap);

  const lintBar = document.createElement('div');
  lintBar.className = 'lv-lint-bar';

  const bodyEl = document.createElement('div');
  bodyEl.className = 'lv-body';

  bodyEl.tabIndex = 0;
  bodyEl.setAttribute('role', 'region');
  bodyEl.setAttribute('aria-label', 'Source text');
  const railEl = document.createElement('nav');
  railEl.className = 'lv-rail';
  railEl.setAttribute('aria-label', 'Declarations of this file');
  const cardEl = document.createElement('div');
  cardEl.className = 'lv-decl';
  cardEl.setAttribute('aria-live', 'polite');
  const mainEl = document.createElement('div');
  mainEl.className = 'lv-main';
  mainEl.append(cardEl, bodyEl);
  const splitEl = document.createElement('div');
  splitEl.className = 'lv-split';
  splitEl.append(railEl, mainEl);

  drawerEl.replaceChildren(hdr, toolbar, lintBar, splitEl);

  let railOpen = (() => {
    try { const v = localStorage.getItem('ppl_lv_dag'); if (v) return v === 'on'; } catch (_) {}
    return window.innerWidth >= 768;
  })();
  let curDecl = -1;

  function syncRail() {
    const decls = curSource?.kind === 'lean' ? curSource.analysis?.outline?.length || 0 : 0;
    railBtn.hidden = !decls;
    railBtn.setAttribute('aria-pressed', railOpen ? 'true' : 'false');
    railEl.hidden = !decls || !railOpen;
    cardEl.hidden = !decls || curDecl < 0;
  }

  const declTone = (d) => {
    const { sorrys } = curSource.analysis.lint;
    if (d.kind === 'axiom') return 'ax';
    if (sorrys.some((n) => n >= d.line && n <= d.end)) return 'sorry';
    return d.kind === 'theorem' || d.kind === 'lemma' ? 'pure' : 'def';
  };

  /** The folder is dimmed and shortened first, so the name of the file stays readable. */
  function setTitle(text) {
    const cut = Math.max(text.lastIndexOf('/'), /\/|\.md$|\s/.test(text) ? -1 : text.lastIndexOf('.')) + 1;
    titleEl.replaceChildren(...[['lv-title-p', text.slice(0, cut)], ['lv-title-n', text.slice(cut)]].map(([cls, txt]) => {
      const n = document.createElement('span');
      n.className = cls;
      n.textContent = txt;
      return n;
    }));
  }

  function arc(j, i) {
    const w = Math.max(0, 94 - Math.min(90, 10 + (i - j) * 5));
    return `M100 ${j + 0.5}C${w} ${j + 0.5} ${w} ${i + 0.5} 100 ${i + 0.5}`;
  }

  /** The declarations in file order: arcs join those that name each other, the bar splits statement and proof lines. */
  function renderRail() {
    curDecl = -1;
    railEl.replaceChildren();
    cardEl.replaceChildren();
    const out = curSource?.kind === 'lean' ? curSource.analysis.outline : [];
    if (!out.length) { syncRail(); return; }
    const NS = 'http://www.w3.org/2000/svg';
    const edges = out.reduce((n, d) => n + d.uses.length, 0);
    const longest = Math.max(...out.map((d) => d.end - d.line + 1));
    const head = document.createElement('div');
    head.className = 'lv-rail-h lab-t';
    for (const [txt, key] of [[`DAG · ${out.length} decl · ${edges} edges`, 'lv.rail.head'], ['stmt + proof', 'lv.rail.lines'], ['used', 'lv.rail.used']]) {
      const c = document.createElement('span');
      c.textContent = txt;
      c.dataset.tipKey = key;
      head.appendChild(c);
    }
    const list = document.createElement('div');
    list.className = 'lv-rail-l';
    const arcs = document.createElementNS(NS, 'svg');
    arcs.setAttribute('class', 'lv-arcs');
    arcs.setAttribute('viewBox', `0 0 100 ${out.length}`);
    arcs.setAttribute('preserveAspectRatio', 'none');
    arcs.setAttribute('aria-hidden', 'true');
    // Three paths hold all arcs, because a generated file can have thousands: all (unless they would fill the area), what the selected one uses, what uses it.
    for (const cls of ['', 'is-up', 'is-dn']) {
      const path = document.createElementNS(NS, 'path');
      path.setAttribute('class', cls);
      if (!cls && edges <= 500) path.setAttribute('d', out.map((d, i) => d.uses.map((j) => arc(j, i)).join('')).join(''));
      arcs.appendChild(path);
    }
    out.forEach((d, i) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `lv-d is-${declTone(d)}`;
      row.dataset.decl = String(i);
      row.dataset.tipTitle = d.name;
      row.dataset.tipTag = `${d.kind} · L${d.line}–${d.end}`;
      row.dataset.tip = `${d.stmt.slice(0, 320)}\x1e${d.doc || `${d.uses.length} earlier declarations of this file are named in it, ${d.usedBy.length} later ones name it.`}`;
      const name = document.createElement('span');
      name.className = 'lv-d-n';
      name.textContent = d.name;
      const bar = document.createElementNS(NS, 'svg');
      bar.setAttribute('class', 'lv-d-b');
      bar.setAttribute('viewBox', '0 0 100 6');
      bar.setAttribute('preserveAspectRatio', 'none');
      bar.setAttribute('aria-hidden', 'true');
      const st = ((d.stmtEnd - d.line + 1) / longest) * 100;
      const pr = ((d.end - d.stmtEnd) / longest) * 100;
      for (const [x, w, cls] of [[0, st, 'is-stmt'], [st, pr, 'is-proof']]) {
        const r = document.createElementNS(NS, 'rect');
        r.setAttribute('x', x.toFixed(1));
        r.setAttribute('width', w.toFixed(1));
        r.setAttribute('height', '6');
        r.setAttribute('class', cls);
        bar.appendChild(r);
      }
      const len = document.createElement('span');
      len.className = 'lv-d-c';
      len.textContent = String(d.end - d.line + 1);
      const used = document.createElement('span');
      used.className = 'lv-d-c';
      used.textContent = String(d.usedBy.length);
      row.append(name, bar, len, used);
      row.addEventListener('click', () => selectDecl(i, true));
      list.appendChild(row);
    });
    list.prepend(arcs);
    railEl.append(head, list);
    syncRail();
  }

  function selectDecl(i, jump = false) {
    const out = curSource?.kind === 'lean' ? curSource.analysis.outline : [];
    const d = out[i];
    if (!d) return;
    if (jump) { jumpToLine(d.line); return; } // jumpToLine selects the declaration of its line
    curDecl = i;
    for (const row of railEl.querySelectorAll('.lv-d')) {
      const n = Number(row.dataset.decl);
      row.classList.toggle('is-on', n === i);
      row.classList.toggle('is-up', d.uses.includes(n));
      row.classList.toggle('is-dn', d.usedBy.includes(n));
      if (n === i) {
        row.setAttribute('aria-current', 'true');
        const top = row.offsetTop - railEl.scrollTop;
        if (top < row.offsetHeight * 2 || top > railEl.clientHeight - row.offsetHeight * 2) railEl.scrollTop = Math.max(0, row.offsetTop - railEl.clientHeight / 2);
      } else row.removeAttribute('aria-current');
    }
    const [, up, dn] = railEl.querySelectorAll('.lv-arcs path');
    up?.setAttribute('d', d.uses.map((j) => arc(j, i)).join(''));
    dn?.setAttribute('d', d.usedBy.map((j) => arc(i, j)).join(''));
    markDeclLines();

    const h = document.createElement('div');
    h.className = 'lv-decl-h';
    const name = document.createElement('span');
    name.className = `lv-decl-n is-${declTone(d)}`;
    name.textContent = d.name;
    const kind = document.createElement('span');
    kind.className = 'tk-kw';
    kind.textContent = d.kind;
    const meta = document.createElement('span');
    meta.className = 'lab-t';
    meta.dataset.tipKey = 'lv.decl.size';
    meta.textContent = `L${d.line}–${d.end} · ${d.stmtEnd - d.line + 1} + ${d.end - d.stmtEnd} lines`;
    h.append(kind, name, meta);
    const stmt = document.createElement('div');
    stmt.className = 'lv-decl-s fx-t';
    const at = d.stmt.indexOf(d.name);
    stmt.appendChild(highlightLeanLine((at >= 0 ? d.stmt.slice(at + d.name.length) : d.stmt).trim().replace(/^:\s*/, '') || '—', ''));
    const rels = [];
    for (const [lbl, key, ids, cls] of [['uses', 'lv.decl.uses', d.uses, 'is-up'], ['used by', 'lv.decl.used_by', d.usedBy, 'is-dn']]) {
      const links = document.createElement('div');
      links.className = 'lv-decl-l';
      rels.push(links);
      const k = document.createElement('span');
      k.className = 'lab-t';
      k.dataset.tipKey = key;
      k.textContent = `${lbl} ${ids.length}`;
      links.appendChild(k);
      for (const n of ids) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = `lv-decl-a ${cls}`;
        b.textContent = out[n].name;
        b.addEventListener('click', () => selectDecl(n, true));
        links.appendChild(b);
      }
    }
    cardEl.replaceChildren(h, stmt, ...rels);
    cardEl.scrollTop = 0;
    syncRail();
  }

  function markDeclLines() {
    const d = curSource?.analysis?.outline?.[curDecl];
    for (const row of bodyEl.querySelectorAll('.lv-line')) {
      const n = Number(row.dataset.line);
      row.classList.toggle('is-decl', Boolean(d) && n >= d.line && n <= d.end);
    }
  }

  function stepDecl(dir) {
    const out = curSource?.kind === 'lean' ? curSource.analysis.outline : [];
    if (out.length) selectDecl(Math.max(0, Math.min(out.length - 1, curDecl < 0 ? 0 : curDecl + dir)), true);
  }

  // Keys that no view uses. They work while the viewer is open and nobody types.
  document.addEventListener('keydown', (ev) => {
    if (drawerEl.hidden || ev.defaultPrevented || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (/^(?:INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')) return;
    if (ev.key === '.' || ev.key === ',') { if (railBtn.hidden) return; stepDecl(ev.key === '.' ? 1 : -1); }
    else if (ev.key === 'p' && !foldBtn.hidden) foldBtn.click();
    else if (ev.key === 'm' && !modeBtn.hidden) modeBtn.click();
    else return;
    ev.preventDefault();
  });
  drawerEl.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || ev.target === searchIn) return;
    if (ev.key === '/') { ev.preventDefault(); ev.stopPropagation(); searchIn.focus(); searchIn.select(); return; }
    // The index moves its cursor with these keys. Here they scroll the text or press the focused button.
    if (/^(?:Arrow(?:Up|Down)|Page(?:Up|Down)|Home|End|Enter| )$/.test(ev.key)) ev.stopPropagation();
  });

  function resolveCorpusModuleId(modPath, relPath = '', title = '') {
    const map = ctx.getPathToRowId?.();
    if (!map) return -1;
    const norm = normalizeLeanModuleName(modPath, relPath, title);
    for (const cand of [modPath, title, norm]) {
      if (cand && map.has(cand)) return map.get(cand);
    }
    return -1;
  }

  // Below 1040 px the source view and the dossier don't fit side by side: one of them lies in front.
  const narrowMq = window.matchMedia('(max-width: 1039px)');
  let dossierFront = false;
  let justLeftFront = false;
  narrowMq.addEventListener('change', () => syncPairedDock());

  function syncPairedDock() {
    const dEl = ctx.getModDossierEl?.() || document.getElementById('mod-dossier');
    const liveEl = document.getElementById('live-pane');
    const dossierOpen = Boolean(dEl && !dEl.hidden);
    const liveOpen = Boolean(liveEl && !liveEl.hidden);
    const isMax = drawerEl.classList.contains('is-maximized');
    const paired = !drawerEl.hidden && !isMax && dossierOpen;
    const liveDocked = !drawerEl.hidden && !isMax && liveOpen;
    const wasFront = dossierFront;
    dossierFront = dossierFront && paired && narrowMq.matches;
    const shown = paired && (dossierFront || !narrowMq.matches);
    document.body.classList.toggle('has-lv-dossier', paired);
    document.body.classList.toggle('is-lv-dossier-front', dossierFront);
    drawerEl.inert = dossierFront;
    document.body.classList.toggle('has-lv-live', liveDocked);
    const kind = drawerEl.dataset.viewerKind || 'lean';
    dossierBtn.hidden = (kind === 'md' || kind === 'glossary') && !dossierOpen;
    dossierBtn.classList.toggle('active', shown);
    dossierBtn.setAttribute('aria-pressed', shown ? 'true' : 'false');
    if (wasFront && !dossierFront && !drawerEl.hidden) dossierBtn.focus({ preventScroll: true });
    if (wasFront && !dossierOpen) {
      justLeftFront = true;
      queueMicrotask(() => { justLeftFront = false; });
    }
  }
  // A button of the dossier in front that opens another view closes the dossier first. The source must not cover that view.
  window.addEventListener('ppl:view-change', () => { if (justLeftFront && !drawerEl.hidden) close(); });

  function openPairedDossierFor(target) {
    if (!target) return;
    if (target.modId >= 0) {
      ctx.openModuleDossier?.(target.modId, null);
    } else {
      ctx.openModuleDossier?.(-1, {
        modPath: target.modPath,
        repo: target.repo,
        relPath: target.relPath,
        ref: target.ref,
        sha: target.ref,
        githubUrl: target.githubUrl,
        analysis: target.analysis || null,
      });
    }
    syncPairedDock();
  }

  function disconnectTocObserver() {
    if (tocObserver) {
      try { tocObserver.disconnect(); } catch (_) {}
      tocObserver = null;
    }
  }

  function getActiveGlossaryTerm() {
    if (curSource?.kind !== 'glossary') return '';
    return glossaryCtl?.getActiveTerm?.() || curSource?.term || lastGlossaryTerm || '';
  }

  /** Escape: from the dossier in front back to the source, otherwise out of the source view. */
  function back() {
    if (!dossierFront) { close(); return; }
    dossierFront = false;
    syncPairedDock();
    dossierBtn.focus({ preventScroll: true });
  }

  function close() {
    dossierFront = false;
    if (curSource?.kind === 'glossary') {
      const activeT = getActiveGlossaryTerm();
      if (activeT) lastGlossaryTerm = activeT;
    }
    abortPendingOpen();
    disconnectTocObserver();
    drawerEl.hidden = true;
    drawerEl.classList.remove('is-maximized');
    maxBtn.textContent = 'EXPAND';
    navHistory.length = 0;
    backBtn.hidden = true;
    document.body.classList.remove('has-lv-dossier', 'has-lv-live');
    const dElClose = ctx.getModDossierEl?.() || document.getElementById('mod-dossier');
    const liveElClose = document.getElementById('live-pane');
    const isDossierOpen = Boolean(dElClose && !dElClose.hidden);
    const liveOpenClose = Boolean(liveElClose && !liveElClose.hidden);
    const isExternalDossier = (ctx.getOpenDossierId?.() ?? -1) < 0;
    const shouldAutoCloseDossier =
      isDossierOpen && (isExternalDossier || (dossierAutoOpened && (ctx.getCurrentMode?.() !== 'index' || liveOpenClose)));
    dossierAutoOpened = false;
    lastPairedTarget = null;
    if (shouldAutoCloseDossier) ctx.closeModuleDossier?.();
    else syncPairedDock();
  }

  function isOpen() {
    return !drawerEl.hidden;
  }

  function syncToolbarForKind() {
    const kind = curSource?.kind || 'lean';
    const isMd = kind === 'md';
    const isGloss = kind === 'glossary';
    modeBtn.hidden = isGloss;
    docsBtn.hidden = !(isMd || isGloss);
    foldBtn.hidden = isMd || isGloss;
    copyBtn.hidden = isGloss;
    ghLink.hidden = isGloss;
    prevBtn.hidden = isGloss;
    nextBtn.hidden = isGloss;
    modeBtn.classList.toggle('active', beautified);
    modeBtn.textContent = isMd
      ? (beautified ? 'RENDERED' : 'RAW')
      : (beautified ? 'TYPESET' : 'RAW');
    foldBtn.classList.toggle('active', foldProofs);
    foldBtn.setAttribute('aria-pressed', foldProofs ? 'true' : 'false');
    syncRail();
    outlineSel.setAttribute('aria-label', isGloss ? 'Jump to glossary term' : isMd ? 'Jump to document heading' : 'Jump to Lean declaration or import');
    searchIn.placeholder = isGloss ? 'term, definition, alias' : isMd ? 'Find in document…' : 'Find in file…';
    backBtn.hidden = navHistory.length === 0;
  }

  function scrollNodeIntoBody(node, padTop = 16) {
    if (!node || !bodyEl) return;
    const bRect = bodyEl.getBoundingClientRect();
    const nRect = node.getBoundingClientRect();
    bodyEl.scrollTop = Math.max(0, bodyEl.scrollTop + (nRect.top - bRect.top) - padTop);
  }

  function jumpToLine(lineNo) {
    targetLine = lineNo;
    const holdsLine = (r) => r.startLine <= lineNo && lineNo <= r.endLine;
    const { proofs = [], docBlocks = [] } = (beautified && curSource?.analysis) || {};
    const fold = foldProofs && proofs.find((r) => holdsLine(r) && !expandedFolds.has(r.startLine));
    if (fold) {
      expandedFolds.add(fold.startLine);
      renderCode();
    }
    // A docstring is one card, found by its first line.
    const doc = docBlocks.find(holdsLine);
    let node = bodyEl.querySelector(`[data-line="${doc?.startLine ?? lineNo}"]`);
    if (!node && curSource?.kind === 'md') {
      // Fall back to nearest preceding block in rendered Markdown view
      let best = null;
      let bestLn = -1;
      for (const el of bodyEl.querySelectorAll('[data-line]')) {
        const ln = parseInt(el.dataset.line || '0', 10);
        if (ln > 0 && ln <= lineNo && ln > bestLn) { best = el; bestLn = ln; }
      }
      node = best;
    }
    if (node) {
      for (const prev of bodyEl.querySelectorAll('.is-target')) prev.classList.remove('is-target');
      node.classList.add('is-target');
      const hits = doc ? node.querySelectorAll('.tk-hit') : [];
      if (hits.length) {
        const above = curSource.analysis.lines.slice(doc.startLine - 1, lineNo - 1).join('\n').toLowerCase();
        node = hits[Math.min(above.split(searchQuery.trim().toLowerCase()).length, hits.length) - 1];
      }
      scrollNodeIntoBody(node, curSource?.kind === 'md' ? 18 : Math.round(bodyEl.clientHeight * 0.2));
    }
    if (curSource?.kind === 'lean') {
      const i = curSource.analysis.outline.findIndex((d) => lineNo >= d.line && lineNo <= d.end);
      if (i >= 0) selectDecl(i);
    }
  }

  function jumpToSlug(slug) {
    if (!slug) return false;
    const clean = slug.replace(/^#/, '').toLowerCase();
    const collapsed = clean.replace(/-+/g, '-');
    const allSlugs = [...bodyEl.querySelectorAll('[data-slug]')];
    const hit = bodyEl.querySelector(`[data-slug="${CSS.escape ? CSS.escape(clean) : clean}"]`)
      || allSlugs.find((el) => (el.dataset.slug || '').toLowerCase() === clean)
      || allSlugs.find((el) => (el.dataset.slug || '').toLowerCase().replace(/-+/g, '-') === collapsed);
    if (hit) {
      for (const prev of bodyEl.querySelectorAll('.is-target')) prev.classList.remove('is-target');
      hit.classList.add('is-target');
      scrollNodeIntoBody(hit, 18);
      return true;
    }
    return false;
  }

  function lintChip(label, cls, line, tipKey) {
    const b = document.createElement(line > 0 ? 'button' : 'span');
    if (line > 0) b.type = 'button';
    b.className = `lv-lint-chip ${cls}`.trim();
    b.dataset.tipKey = tipKey;
    b.textContent = label;
    if (line > 0) b.addEventListener('click', () => jumpToLine(line));
    return b;
  }

  /** Marks the lines that hold the search text, and returns that text in lower case. */
  function findMatches(lines) {
    const qLow = searchQuery.trim().toLowerCase();
    matchLines = [];
    if (qLow) {
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(qLow)) matchLines.push(i + 1);
      }
    }
    matchCntEl.textContent = qLow ? `${matchLines.length ? `${Math.min(matchCursor + 1, matchLines.length)}/${matchLines.length}` : '0'}` : '';
    return qLow;
  }

  function renderMdSummaryBar(mdAnalysis) {
    const frag = document.createDocumentFragment();
    const addChip = (label, cls, line = 0, tipKey = 'lv.lint.md_meta') => frag.appendChild(lintChip(label, cls, line, tipKey));
    addChip(`${mdAnalysis.lines.length.toLocaleString()} lines · ${mdAnalysis.words.toLocaleString()} words · ~${mdAnalysis.readMins} min`, '', 0, 'lv.lint.md_meta');
    if (mdAnalysis.headings.length) addChip(`${mdAnalysis.headings.length} sections`, '', 0, 'lv.lint.md_meta');
    if (mdAnalysis.tables > 0) addChip(`${mdAnalysis.tables} table${mdAnalysis.tables === 1 ? '' : 's'}`, '', 0, 'lv.lint.md_meta');
    if (mdAnalysis.codeBlocks > 0) addChip(`${mdAnalysis.codeBlocks} code block${mdAnalysis.codeBlocks === 1 ? '' : 's'}`, '', 0, 'lv.lint.md_meta');
    lintBar.replaceChildren(frag);
  }

  function handleMarkdownLinkClick(href) {
    if (!href) return false;
    if (href === '#glossary' || href.startsWith('#glossary/')) {
      open('glossary', { kind: 'glossary', term: decodeURIComponent(href.slice(10)), pushHistory: true });
      return true;
    }
    if (href.startsWith('#')) {
      jumpToSlug(href.slice(1));
      return true;
    }
    const gh = parseGitHubSourceUrl(href);
    const isProxyDenied = gh && /(?:^|\/)\.[^/]+|(?:^|\/)(?:wrangler\.(?:toml|json|jsonc)|worker-configuration\.d\.ts|package(?:-lock)?\.json|tsconfig(?:\.[A-Za-z0-9_-]+)?\.json|credits\.json)$|(?:secret|token|credential|private[_-]?key|id_rsa|id_ed25519)|\.(?:pem|key|p12|pfx)$/i.test(gh.relPath);
    if (gh && !isProxyDenied && /\.(?:md|lean|v|sv|rs|py|toml|json|yaml|yml|bib|cff|txt|ts|mjs|js|css|wgsl)$/i.test(gh.relPath)) {
      open(gh.relPath, {
        kind: /\.md$/i.test(gh.relPath) ? 'md' : 'lean',
        repo: gh.repo,
        relPath: gh.relPath,
        sha: gh.sha,
        anchor: gh.anchor,
        line: gh.line || 0,
        githubUrl: gh.githubUrl,
        pushHistory: true,
      });
      return true;
    }
    if (href.startsWith('ppl-pp:')) {
      const tag = href.slice(7);
      const rows = ctx.getRows?.() || [];
      const rowHit = rows.find((r) => r?.pp_tag === tag || (Array.isArray(r?.tags) && r.tags.includes(tag)));
      if (rowHit?.path) open(rowHit.path, { pushHistory: true });
      else open('glossary', { kind: 'glossary', term: 'pp-pillars', pushHistory: true });
      return true;
    }
    if (href.startsWith('ppl-doc:')) {
      const rest = href.slice(8);
      const cIdx = rest.indexOf(':');
      if (cIdx > 0) {
        const dRepo = rest.slice(0, cIdx);
        const dPath = rest.slice(cIdx + 1);
        open(dPath, { kind: 'md', repo: dRepo, relPath: dPath, sha: 'main', pushHistory: true });
        return true;
      }
    }
    if (href.startsWith('ppl-src:')) {
      const spec = href.slice(8);
      const colonIdx = spec.indexOf(':');
      const [repoHint, rawTarget] = colonIdx >= 0 ? [spec.slice(0, colonIdx), spec.slice(colonIdx + 1)] : ['', spec];
      const declIdx = rawTarget.indexOf('#decl=');
      const target = declIdx >= 0 ? rawTarget.slice(0, declIdx) : rawTarget;
      const decl = declIdx >= 0 ? decodeURIComponent(rawTarget.slice(declIdx + 6)) : '';
      open(target, { kind: /\.md$/i.test(target) ? 'md' : 'lean', repo: repoHint || undefined, decl: decl || undefined, pushHistory: true });
      return true;
    }
    // Cross-repo prefixed file path (e.g. physproof-live/scripts/check_lean_hygiene.py, PhysProof/TRUST.md)
    const crossM = /^(PhysProof|physproof-system|physproof-live|physproof-forge)\/([^#?]+?)(?:#L?(\d+))?$/i.exec(href);
    if (crossM && /\.(?:md|lean|v|sv|rs|py|toml|json|yaml|yml|bib|cff|txt|ts|mjs|js|css|wgsl)$/i.test(crossM[2])) {
      const repoId = REPO_BY_OWNER_SLUG.get(crossM[1].toLowerCase()) || 'physproof';
      const rest = crossM[2].replace(/^\/+/, '');
      // `PhysProof/` is the repository, but also its folder of Lean modules, whose folders and files start with a capital.
      const inModuleFolder = repoId === 'physproof' && /^(?!PhysProof(?:\/|\.lean$)|LICENSES\/)[A-Z][^/]*(?:\/|\.lean$)/.test(rest);
      const relPath = inModuleFolder ? `PhysProof/${rest}` : rest;
      open(relPath, {
        kind: /\.md$/i.test(relPath) ? 'md' : 'lean',
        repo: repoId,
        relPath,
        sha: 'main',
        line: crossM[3] ? Number(crossM[3]) : 0,
        pushHistory: true,
      });
      return true;
    }
    if (/^\/[^/].*\.md(?:$|[?#])/i.test(href)) {
      open(href, { kind: 'md', directUrl: href, pushHistory: true });
      return true;
    }
    if (!/^https?:\/\//i.test(href) && !/^mailto:/i.test(href) && /^(?:lean-toolchain|LICENSE|[A-Za-z0-9_.'/-]+\.(?:md|lean|v|sv|rs|py|toml|json|yaml|yml|bib|cff|txt|ts|mjs|js|css|wgsl))(?:$|[?#])/i.test(href) && curSource) {
      const [rawHrefPath, rawHrefHash = ''] = String(href).split('#');
      const cleanHref = rawHrefPath.split('?')[0];
      const hrefHash = rawHrefHash ? decodeURIComponent(rawHrefHash) : '';
      const hrefLineM = /^L(\d+)/i.exec(hrefHash);
      const hrefLine = hrefLineM ? Number(hrefLineM[1]) : 0;
      const hrefAnchor = hrefLineM ? '' : hrefHash;
      // Repo-root prefixed paths (e.g. PhysProof/..., src/worker.ts, silicon/..., docs/..., lakefile.toml)
      // must NOT be joined relative to docs/council/ or docs/research/.
      if (!cleanHref.startsWith('./') && !cleanHref.startsWith('../')) {
        let rootRepo = null;
        if (/^(?:PhysProof|vendor|LICENSES)\//i.test(cleanHref) || /^(?:PhysProof\.lean|references\.bib|CITATION\.cff|formalization\.yaml)$/i.test(cleanHref)) {
          rootRepo = 'physproof';
        } else if (/^(?:isa|os|os-aeneas|silicon|integration|metal|rtl|firmware)\//i.test(cleanHref)) {
          rootRepo = 'system';
        } else if (/^(?:campaigns|guards|wave2|tools)\//i.test(cleanHref)) {
          rootRepo = 'forge';
        } else if (/^(?:src|public|dossiers|chronicle|tests)\//i.test(cleanHref)) {
          rootRepo = 'live';
        } else if (/^crates\//i.test(cleanHref)) {
          rootRepo = curSource.repo === 'system' ? 'system' : 'live';
        } else if (/^scripts\//i.test(cleanHref)) {
          rootRepo = curSource.repo === 'physproof' ? 'live' : curSource.repo;
        } else if (/^docs\//i.test(cleanHref) || /^(?:lakefile\.(?:toml|lean)|lean-toolchain|TRUST\.md|README\.md|CHANGELOG\.md|NOTICE\.md)$/i.test(cleanHref)) {
          rootRepo = curSource.repo;
        }
        if (rootRepo) {
          open(cleanHref, {
            kind: /\.md$/i.test(cleanHref) ? 'md' : 'lean',
            repo: rootRepo,
            relPath: cleanHref,
            sha: rootRepo === curSource.repo ? (curSource.ref || 'main') : 'main',
            anchor: hrefAnchor,
            line: hrefLine,
            pushHistory: true,
          });
          return true;
        }
      }
      const { relPath, anchor, line } = resolveRelativePath(curSource.relPath, href);
      if (relPath) {
        open(relPath, {
          kind: /\.md$/i.test(relPath) ? 'md' : 'lean',
          repo: curSource.repo,
          relPath,
          sha: curSource.ref || 'main',
          anchor,
          line,
          pushHistory: true,
        });
        return true;
      }
    }
    return false;
  }

  function renderMarkdownBody() {
    if (!curSource?.mdAnalysis || !curSource?.mdMod) return;
    const { lines } = curSource.mdAnalysis;
    const qLow = findMatches(lines);

    if (beautified) {
      disconnectTocObserver();
      const rm = getRepoMeta(curSource.repo);
      const repoLabel = rm.owner === 'mischa-thisness' ? rm.slug : `${rm.owner}/${rm.slug}`;
      const docEl = curSource.mdMod.renderMarkdownDocument(curSource.mdAnalysis, {
        renderLatexNodes,
        highlightLeanLine,
        qLow,
        repo: curSource.repo,
        repoLabel,
        relPath: curSource.relPath,
        ref: curSource.ref,
        liveMeta: ctx.getMeta?.() || null,
        liveProofMap: ctx.getProofMap?.() || null,
        conceptsMode: mdConceptsMode,
        trustGuideMode,
        lookupGlossaryTip,
        onToggleConcepts: (nextMode) => {
          mdConceptsMode = nextMode === 'off' ? 'off' : 'subtle';
          try { localStorage.setItem('ppl_md_concepts', mdConceptsMode); } catch (_) {}
          renderMarkdownBody();
        },
        onToggleTrustGuide: (nextMode) => {
          trustGuideMode = nextMode === 'off' ? 'off' : 'on';
          try { localStorage.setItem('ppl_trust_guide', trustGuideMode); } catch (_) {}
          renderMarkdownBody();
        },
        onJumpHeading: jumpToLine,
        onNavigateLink: handleMarkdownLinkClick,
      });
      bodyEl.replaceChildren(docEl);
      // Lazily hydrate dual-layer glossary rollovers onto any .lv-md-concept terms inside TRUST.md (+0 B cold boot)
      if (/(?:^|\/)TRUST\.md$/i.test(String(curSource.relPath || '')) && trustGuideMode !== 'off' && !glossaryDataMod) {
        const targetDoc = docEl;
        ensureGlossaryData().then((gMod) => {
          if (!targetDoc.isConnected) return;
          for (const btn of targetDoc.querySelectorAll('.lv-md-concept[data-glossary-term]')) {
            if (btn.dataset.tip) continue;
            const info = lookupGlossaryTip(btn.dataset.glossaryTerm);
            if (!info) continue;
            btn.dataset.tip = info.body;
            btn.dataset.tipTitle = info.title;
            btn.dataset.tipTag = info.tag;
            btn.dataset.tipTone = info.tone;
          }
        }).catch(() => {});
      }
      // Passive IntersectionObserver scrollspy for sticky TOC (0 scroll listeners, CLS == 0)
      const tocItems = [...docEl.querySelectorAll('.lv-md-toc-item[data-toc-line]')];
      if (tocItems.length && typeof IntersectionObserver !== 'undefined') {
        const byLine = new Map(tocItems.map((b) => [b.dataset.tocLine, b]));
        const headingNodes = [...docEl.querySelectorAll('.lv-md-h2[data-line], .lv-md-h3[data-line]')];
        tocObserver = new IntersectionObserver(
          (entries) => {
            for (const ent of entries) {
              if (!ent.isIntersecting) continue;
              const btn = byLine.get(ent.target.dataset.line);
              if (btn) {
                for (const b of tocItems) b.classList.remove('is-active');
                btn.classList.add('is-active');
                break;
              }
            }
          },
          { root: bodyEl, rootMargin: '0px 0px -70% 0px', threshold: 0 }
        );
        for (const hn of headingNodes) tocObserver.observe(hn);
      }
      return;
    }
    disconnectTocObserver();

    const matchSet = new Set(matchLines);
    const codeWrap = document.createElement('div');
    codeWrap.className = 'lv-code';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      const row = document.createElement('div');
      let rowCls = 'lv-line';
      if (lineNo === targetLine) rowCls += ' is-target';
      else if (matchSet.has(lineNo)) rowCls += ' is-match';
      row.className = rowCls;
      row.dataset.line = String(lineNo);

      const lnEl = document.createElement('span');
      lnEl.className = 'lv-ln';
      lnEl.textContent = String(lineNo);
      lnEl.addEventListener('click', () => jumpToLine(lineNo));

      const gEl = document.createElement('span');
      gEl.className = 'lv-gutter';

      const srcEl = document.createElement('span');
      srcEl.className = 'lv-src';
      srcEl.appendChild(curSource.mdMod.highlightRawMarkdownLine(lines[i], qLow));

      row.append(lnEl, gEl, srcEl);
      frag.appendChild(row);
    }
    codeWrap.appendChild(frag);
    bodyEl.replaceChildren(codeWrap);
  }

  function renderActiveBody() {
    if (curSource?.kind === 'md') renderMarkdownBody();
    else renderCode();
  }

  function renderLintBar(analysis) {
    const { lint, lines } = analysis;
    const frag = document.createDocumentFragment();
    const addChip = (label, cls, line = 0, tipKey = 'lv.lint.metrics') => frag.appendChild(lintChip(label, cls, line, tipKey));

    const loc = lines.length - (lines[lines.length - 1] === '' ? 1 : 0);
    addChip(lint ? `${loc.toLocaleString()} L · ${lint.theorems} thm / ${lint.decls} decl` : `${loc.toLocaleString()} L`, '', 0, 'lv.lint.metrics');
    if (analysis.imports?.length > 0) addChip(`import ×${analysis.imports.length}`, '', analysis.imports[0].line, 'lv.lint.imports');
    const row = curSource?.repo === 'physproof' ? ctx.getRows?.()?.[resolveCorpusModuleId(curSource.modPath, curSource.relPath)] : null;
    if (row) {
      if (Number.isFinite(row.depth)) addChip(`depth ${row.depth}`, '', 0, 'lv.fact.depth');
      const [impIn] = String(row.impStr || '').split('/');
      if (/^\d+$/.test(impIn)) addChip(`imported by ${impIn}`, '', 0, 'lv.fact.importers');
      if (/^~\d+h$/.test(row.blastStr)) addChip(`tainted ${row.blastStr.slice(0, -1)} hops`, 'is-warn', 0, 'lv.fact.taint');
    }
    if (!lint) {
      addChip('no lint for this language', '', 0, 'lv.lint.metrics');
    } else {
      const clean = !lint.sorrys.length && !lint.axioms.length && !lint.escapes.length;
      if (clean) addChip('0 sorry · 0 axiom · 0 escape', 'is-pure', 0, 'lv.lint.pass');
      if (lint.sorrys.length) addChip(`sorry ×${lint.sorrys.length}`, 'is-warn', lint.sorrys[0], 'lv.lint.sorry');
      if (lint.axioms.length) addChip(`axiom ×${lint.axioms.length} ${lint.axioms[0].name}`, 'is-err', lint.axioms[0].line, 'lv.lint.axiom');
      if (lint.escapes.length) addChip(`escape ×${lint.escapes.length}`, 'is-err', lint.escapes[0], 'lv.lint.escape');
    }
    if (lint?.nativeDecide.length > 0) addChip(`native_decide ×${lint.nativeDecide.length}`, 'is-warn', lint.nativeDecide[0], 'lv.lint.nd');
    if (lint?.guards.length > 0) addChip(`assert_pure_kernel ×${lint.guards.length}`, 'is-pure', lint.guards[0], 'lv.lint.guard');
    for (const pp of analysis.ppTags.slice(0, 4)) addChip(pp.tag, '', pp.line, 'row.badge.pp');

    lintBar.replaceChildren(frag);
  }

  function renderCode() {
    if (!curSource?.analysis) return;
    const { lines, docBlocks, proofs, lint } = curSource.analysis;
    const qLow = findMatches(lines);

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
    if (foldProofs) {
      for (const pr of proofs) {
        if (expandedFolds.has(pr.startLine)) continue;
        foldByStart.set(pr.startLine, pr);
        for (let ln = pr.startLine; ln <= pr.endLine; ln++) hiddenProofLines.add(ln);
      }
    }

    const sorrySet = new Set(lint?.sorrys);
    const axSet = new Set(lint?.axioms.map((a) => a.line));
    const escSet = new Set(lint?.escapes);
    const guardSet = new Set(lint?.guards);
    const declByLine = new Map(curSource.analysis.outline.map((o) => [o.line, o]));
    const declSet = new Set(declByLine.keys());
    const matchSet = new Set(matchLines);

    const codeWrap = document.createElement('div');
    codeWrap.className = 'lv-code';
    const frag = document.createDocumentFragment();

    for (let i = 0; i < lines.length; i++) {
      const lineNo = i + 1;
      if (docByStart.has(lineNo)) {
        const db = docByStart.get(lineNo);
        const card = buildDocCard(db.text, db.isMod, db.startLine);
        if (qLow) markTextHits(card, qLow);
        frag.appendChild(card);
        continue;
      }
      if (hiddenDocLines.has(lineNo)) continue;

      if (foldByStart.has(lineNo)) {
        const pr = foldByStart.get(lineNo);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-fold-pill';
        btn.dataset.line = String(lineNo);
        btn.dataset.tipKey = 'lv.fold_pill';
        btn.textContent = `▸ proof · ${pr.endLine - pr.startLine + 1} L`;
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
      const declMeta = declByLine.get(lineNo);
      const impMatch = lint && /^\s*(?:(?:public|private|meta)\s+)*import\s+(?:all\s+)?([A-Za-z_][A-Za-z0-9_'.]*)(.*)$/.exec(lines[i]);
      if (declMeta) {
        row.dataset.tipTitle = `${declMeta.kind} ${declMeta.name}`;
        row.dataset.tipTag = `LEAN 4 · L${lineNo}`;
        row.dataset.tipTone = declMeta.kind === 'axiom' ? 'ax' : (declMeta.kind === 'theorem' || declMeta.kind === 'lemma') ? 'pure' : 'live';
        const declIntuition = declMeta.kind === 'axiom'
          ? 'An explicit assumption entered into Lean without a proof body; tracked in the axiom inventory so every postulate stays visible.'
          : (declMeta.kind === 'theorem' || declMeta.kind === 'lemma')
            ? 'A mathematical claim verified step-by-step by Lean\'s proof checker directly from its stated assumptions.'
            : `A formal Lean 4 ${declMeta.kind} building block used by declarations and proofs inside this module.`;
        row.dataset.tip = declMeta.doc
          ? `${declMeta.doc}\x1e${declMeta.sig || declIntuition}`
          : `${declMeta.sig || `Lean 4 ${declMeta.kind} declaration at line ${lineNo}`}\x1e${declIntuition}`;
      } else if (impMatch) {
        row.dataset.leanMod = impMatch[1];
      }

      const lnEl = document.createElement('span');
      lnEl.className = 'lv-ln';
      lnEl.textContent = String(lineNo);
      lnEl.addEventListener('click', () => jumpToLine(lineNo));

      const gEl = document.createElement('span');
      if (escSet.has(lineNo) || axSet.has(lineNo)) {
        gEl.className = 'lv-gutter g-ax';
        gEl.dataset.tipKey = 'lv.gutter.ax';
        gEl.textContent = '!';
      } else if (sorrySet.has(lineNo)) {
        gEl.className = 'lv-gutter g-sorry';
        gEl.dataset.tipKey = 'lv.gutter.sorry';
        gEl.textContent = '?';
      } else if (guardSet.has(lineNo)) {
        gEl.className = 'lv-gutter g-guard';
        gEl.dataset.tipKey = 'lv.gutter.guard';
        gEl.textContent = '✓';
      } else if (declSet.has(lineNo)) {
        gEl.className = 'lv-gutter g-decl';
        gEl.dataset.tipKey = 'lv.gutter.decl';
        gEl.textContent = '·';
      } else {
        gEl.className = 'lv-gutter';
      }

      const srcEl = document.createElement('span');
      srcEl.className = 'lv-src';
      if (impMatch) {
        const modName = impMatch[1];
        const modIdx = lines[i].indexOf(modName);
        if (modIdx > 0) srcEl.appendChild(highlightLeanLine(lines[i].slice(0, modIdx), qLow));
        const impBtn = document.createElement('button');
        impBtn.type = 'button';
        impBtn.className = 'lv-imp-link';
        impBtn.dataset.leanMod = modName;
        impBtn.textContent = modName;
        impBtn.title = `Open imported module ${modName} in Source Viewer`;
        impBtn.addEventListener('click', () => open(modName, { pushHistory: true }));
        srcEl.appendChild(impBtn);
        const corpusId = resolveCorpusModuleId(modName);
        if (corpusId >= 0 && ctx.flyToGraphModule) {
          const gBtn = document.createElement('button');
          gBtn.type = 'button';
          gBtn.className = 'lv-imp-graph';
          gBtn.dataset.tipKey = 'lv.imp_graph';
          gBtn.dataset.tipLive = `Locate ${modName} in #graph Import DAG`;
          gBtn.textContent = '⌖';
          gBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            ctx.flyToGraphModule(modName);
          });
          srcEl.appendChild(gBtn);
        }
        const restStr = lines[i].slice(modIdx + modName.length);
        if (restStr) srcEl.appendChild(highlightLeanLine(restStr, qLow));
      } else {
        srcEl.appendChild(highlightLeanLine(lines[i], qLow));
      }

      row.append(lnEl, gEl, srcEl);
      frag.appendChild(row);
    }

    codeWrap.appendChild(frag);
    bodyEl.replaceChildren(codeWrap);
    if (curDecl >= 0) markDeclLines();
  }

  modeBtn.addEventListener('click', () => {
    beautified = !beautified;
    syncToolbarForKind();
    renderActiveBody();
  });
  foldBtn.addEventListener('click', () => {
    if (curSource?.kind === 'md') return;
    foldProofs = !foldProofs;
    expandedFolds.clear();
    syncToolbarForKind();
    renderActiveBody();
    if (curDecl >= 0) jumpToLine(curSource.analysis.outline[curDecl].line);
  });
  railBtn.addEventListener('click', () => {
    railOpen = !railOpen;
    try { localStorage.setItem('ppl_lv_dag', railOpen ? 'on' : 'off'); } catch (_) {}
    syncRail();
  });
  outlineSel.addEventListener('change', () => {
    const rawVal = outlineSel.value || '';
    if (curSource?.kind === 'glossary') {
      if (rawVal) glossaryCtl?.jumpToTerm?.(rawVal);
      return;
    }
    if (rawVal.startsWith('imp:')) {
      open(rawVal.slice(4), { pushHistory: true });
      return;
    }
    const ln = parseInt(rawVal, 10);
    if (ln > 0) jumpToLine(ln);
  });
  searchIn.addEventListener('input', () => {
    searchQuery = searchIn.value;
    if (curSource?.kind === 'glossary') {
      glossaryCtl?.setQuery?.(searchQuery);
      return;
    }
    matchCursor = 0;
    renderActiveBody();
    if (matchLines.length) jumpToLine(matchLines[0]);
  });
  searchIn.addEventListener('keydown', (ev) => {
    if (curSource?.kind === 'glossary') glossaryCtl?.handleKeyDown?.(ev);
    else if (ev.key === 'Enter') { ev.preventDefault(); (ev.shiftKey ? prevBtn : nextBtn).click(); }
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
  backBtn.addEventListener('click', () => {
    const prev = navHistory.pop();
    backBtn.hidden = navHistory.length === 0;
    if (prev) open(prev.modPath, { ...prev.opts, pushHistory: false, _fromBack: true });
  });
  copyBtn.addEventListener('click', async () => {
    if (!curSource?.content) return;
    try {
      await navigator.clipboard.writeText(curSource.content);
      copyBtn.textContent = 'COPIED';
      setTimeout(() => { copyBtn.textContent = 'COPY'; }, 1200);
    } catch (_) {}
  });
  docsBtn.addEventListener('click', () => {
    import(assetUrl('/docs_catalog.js'))
      .then((m) => m.reopenDocsFrame?.(open))
      .catch(() => {
        close();
        document.getElementById('footer-docs-btn')?.click();
      });
  });
  window.addEventListener('ppl:docs-open', () => {
    if (!drawerEl.hidden) close();
  });
  dossierBtn.addEventListener('click', () => {
    const dEl = ctx.getModDossierEl?.() || document.getElementById('mod-dossier');
    const dossierOpen = Boolean(dEl && !dEl.hidden);
    if (dossierOpen && !narrowMq.matches) {
      ctx.closeModuleDossier?.();
      syncPairedDock();
      return;
    }
    if (drawerEl.classList.contains('is-maximized')) {
      drawerEl.classList.remove('is-maximized');
      maxBtn.textContent = 'EXPAND';
    }
    if (lastPairedTarget && !dossierOpen) openPairedDossierFor(lastPairedTarget);
    dossierFront = narrowMq.matches;
    syncPairedDock();
    if (dossierFront) document.getElementById('md-close')?.focus({ preventScroll: true });
  });
  maxBtn.addEventListener('click', () => {
    const isMax = drawerEl.classList.toggle('is-maximized');
    maxBtn.textContent = isMax ? 'RESTORE' : 'EXPAND';
    syncPairedDock();
  });
  closeBtn.addEventListener('click', close);

  function abortPendingOpen() {
    openSeq++;
    openAbortCtl?.abort();
    openAbortCtl = null;
  }

  let openSeq = 0;
  let openAbortCtl = null;
  async function open(modPath, opts = {}) {
    abortPendingOpen();
    dossierFront = false; // a link in the dossier leads to the source
    const reqId = openSeq;
    const wasDrawerHidden = drawerEl.hidden;
    const dElBefore = ctx.getModDossierEl?.() || document.getElementById('mod-dossier');
    if (wasDrawerHidden) {
      dossierAutoOpened = Boolean(!dElBefore || dElBefore.hidden);
    }
    if (opts.pushHistory && curSource) {
      navHistory.push({
        modPath: curSource.modPath,
        opts: {
          kind: curSource.kind,
          term: curSource.term || '',
          repo: curSource.repo,
          relPath: curSource.relPath,
          sha: curSource.ref,
          githubUrl: curSource.githubUrl,
          directUrl: curSource.directUrl || '',
        },
      });
    } else if (!opts.pushHistory && !drawerEl.hidden && curSource && opts._fromBack !== true) {
      // Fresh external click resets navigation history cleanly
      navHistory.length = 0;
    }
    backBtn.hidden = navHistory.length === 0;

    // Dismiss top popovers (e.g., STACK or PROVENANCE) when opening a document from inside them
    for (const pid of ['stack-pop', 'prov-pop', 'agents-pop']) {
      const pop = document.getElementById(pid);
      if (pop && !pop.hidden) pop.hidden = true;
    }

    // Interactive Glossary Mode (`#glossary` / `#glossary/<term>`)
    if (opts.kind === 'glossary' || modPath === 'glossary' || String(modPath || '').startsWith('#glossary')) {
      ctx.ensureKernelDrawer?.(false);
      const explicitTerm = opts.term || (String(modPath || '').startsWith('#glossary/') ? decodeURIComponent(String(modPath).slice(10)) : '');
      const termKey = explicitTerm || lastGlossaryTerm || '';
      if (termKey) lastGlossaryTerm = termKey;
      drawerEl.hidden = false;
      drawerEl.dataset.viewerKind = 'glossary';
      setTitle('GLOSSARY');
      titleEl.dataset.tipLive = 'Lean 4, Lake/Mathlib, Epistemic Trust, Empirical E×B, Physics, RV64GC OS & SKY130A Silicon Terminology';
      refPill.textContent = '#glossary';
      lintBar.replaceChildren();
      searchQuery = '';
      searchIn.value = '';
      matchCntEl.textContent = '';
      curSource = { kind: 'glossary', modPath: 'glossary', term: termKey, repo: 'live', relPath: 'glossary', ref: 'live' };
      syncToolbarForKind();
      syncPairedDock();
      window.dispatchEvent(new CustomEvent('ppl:viewer-open'));

      bodyEl.replaceChildren(Object.assign(document.createElement('div'), {
        className: 'lv-loading',
        textContent: 'Loading PhysProof Glossary…',
      }));
      try {
        const [gMod, data] = await Promise.all([ensureGlossaryModule(), ensureGlossaryData()]);
        if (reqId !== openSeq || drawerEl.hidden) return;
        const metrics = glossaryFigures(data);
        const oFrag = document.createDocumentFragment();
        const defOpt = document.createElement('option');
        defOpt.value = '';
        defOpt.textContent = `Jump to term (${gMod.GLOSSARY_ENTRIES.length} entries)`;
        oFrag.appendChild(defOpt);
        for (const e of gMod.GLOSSARY_ENTRIES) {
          const opt = document.createElement('option');
          opt.value = e.id;
          opt.textContent = data.formatGlossaryProse(e.term, metrics);
          oFrag.appendChild(opt);
        }
        outlineSel.replaceChildren(oFrag);
        // Compute 0 Hz snapshot-on-open LIVE (N) concept counts from already-buffered in-RAM live events (0 extra WebSockets)
        const liveConceptCounts = new Map();
        const scanText = (txt) => {
          if (!txt) return;
          for (const h of gMod.matchGlossaryTermsInText(String(txt), 8)) {
            liveConceptCounts.set(h.entry.id, (liveConceptCounts.get(h.entry.id) || 0) + 1);
          }
        };
        if (ctx.liveTracesByMod instanceof Map) {
          let scanned = 0;
          for (const [mod, evs] of ctx.liveTracesByMod.entries()) {
            scanText(mod);
            for (const ev of (evs || []).slice(-10)) {
              scanText(ev?.text);
              if (++scanned >= 240) break;
            }
            if (scanned >= 240) break;
          }
        }
        if (ctx.colabByMod instanceof Map) {
          let cScanned = 0;
          for (const mod of ctx.colabByMod.keys()) {
            scanText(mod);
            if (++cScanned >= 120) break;
          }
        }
        glossaryCtl = gMod.renderGlossaryDrawer(bodyEl, {
          initialTerm: termKey,
          metrics,
          liveConceptCounts,
          renderLatexNodes,
          onCountChange: (shown, total) => {
            matchCntEl.textContent = shown === total ? `${total}` : `${shown}/${total}`;
          },
          onQueryClear: () => {
            searchQuery = '';
            searchIn.value = '';
          },
          onOpenSource: (target, sOpts = {}) => open(target, { ...sOpts, pushHistory: true }),
          onOpenDoc: (docPath, dOpts = {}) => open(docPath, { ...dOpts, kind: 'md', pushHistory: true }),
          onVerifyProof: (proofKey) => {
            close();
            ctx.ensureKernelDrawer?.(true, proofKey);
          },
          onJumpView: (view, subTab = null) => {
            if (view === 'verify') {
              close();
              ctx.ensureKernelDrawer?.(true, subTab || null);
              return;
            }
            if (view && ctx.switchView) {
              close();
              ctx.switchView(view, subTab);
            }
          },
        });
      } catch (err) {
        if (err?.name === 'AbortError' || reqId !== openSeq || drawerEl.hidden) return;
        const errDiv = document.createElement('div');
        errDiv.className = 'lv-error';
        errDiv.textContent = `Could not load Glossary (${err?.message || err}).`;
        bodyEl.replaceChildren(errDiv);
      }
      return;
    }

    const resolved = repoAndRelPathForModule(modPath, opts, ctx.getRows?.());
    const { repo, relPath, anchor, directUrl } = resolved;
    const isMd = opts.kind === 'md' || /\.md$/i.test(relPath);
    const rm = getRepoMeta(repo);
    const sha = resolved.sha || opts.sha || (isMd ? 'main' : rm.owner !== 'mischa-thisness' ? rm.pinnedRef : (ctx.getHeadSha?.(repo) || 'main'));
    const repoLabel = rm.owner === 'mischa-thisness' ? rm.slug : `${rm.owner}/${rm.slug}`;
    const cacheKey = directUrl ? `direct:${directUrl}` : `${repo}:${sha}:${relPath}`;
    const displayMod = isMd ? (relPath || modPath) : normalizeLeanModuleName(modPath, relPath, opts.title);

    drawerEl.hidden = false;
    drawerEl.dataset.viewerKind = isMd ? 'md' : 'lean';
    docsBtn.hidden = !isMd;
    setTitle(resolved.facet ? `${displayMod} :${resolved.facet}` : displayMod);
    titleEl.dataset.tipLive = directUrl || `${repoLabel}/${relPath}`;
    refPill.textContent = directUrl ? 'physproof.thisness.us' : `${repoLabel} @ ${String(sha).slice(0, 8)}`;
    ghLink.href = resolved.githubUrl || opts.githubUrl || repoGithubBlobUrl(repo, sha, relPath);
    ghLink.textContent = directUrl ? 'RAW ↗' : 'GITHUB ↗';
    targetLine = Number(opts.line || resolved.line) || 0;
    expandedFolds.clear();
    searchQuery = '';
    searchIn.value = '';
    matchLines = [];
    matchCntEl.textContent = '';

    let data = sourceCache.get(cacheKey);
    if (isMd) {
      syncPairedDock();
    } else {
      const pairedModId = resolveCorpusModuleId(modPath, relPath, opts.title);
      lastPairedTarget = {
        modId: pairedModId,
        modPath: displayMod,
        repo,
        relPath,
        ref: sha,
        githubUrl: ghLink.href,
        analysis: data?.analysis || null,
      };
      openPairedDossierFor(lastPairedTarget);
    }
    window.dispatchEvent(new CustomEvent('ppl:viewer-open'));

    if (!data) {
      railEl.hidden = true;
      cardEl.hidden = true;
      lintBar.replaceChildren();
      bodyEl.replaceChildren(Object.assign(document.createElement('div'), {
        className: 'lv-loading',
        textContent: `Fetching ${repoLabel}/${relPath} via single-URL edge cache…`,
      }));
      try {
        let content = '';
        let resRepo = repo;
        let resPath = relPath;
        let resRef = sha;
        let resGh = ghLink.href;

        openAbortCtl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const signal = openAbortCtl?.signal;
        if (directUrl) {
          const res = await fetch(directUrl, signal ? { signal } : undefined);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          content = await res.text();
        } else {
          const qs = `/?src=${encodeURIComponent(relPath)}&repo=${encodeURIComponent(repo)}&sha=${encodeURIComponent(sha)}&format=json`;
          const res = await fetch(qs, { headers: { Accept: 'application/json' }, ...(signal ? { signal } : {}) });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          if (!json?.ok || typeof json.content !== 'string') throw new Error(json?.error || 'Source unavailable');
          content = json.content;
          resRepo = json.repo || repo;
          resPath = json.path || relPath;
          resRef = json.ref || sha;
          resGh = json.github_url || ghLink.href;
        }
        if (reqId !== openSeq || drawerEl.hidden) return;

        if (isMd) {
          const mdMod = await ensureMdModule();
          if (reqId !== openSeq || drawerEl.hidden) return;
          data = {
            kind: 'md',
            modPath: resPath,
            repo: resRepo,
            relPath: resPath,
            ref: resRef,
            directUrl: directUrl || '',
            githubUrl: resGh,
            content,
            mdMod,
            mdAnalysis: mdMod.analyzeMarkdown(content),
          };
        } else {
          data = {
            kind: 'lean',
            modPath: displayMod,
            repo: resRepo,
            relPath: resPath,
            ref: resRef,
            directUrl: '',
            githubUrl: resGh,
            content,
            analysis: analyzeSourceFile(resPath, content),
          };
        }
        putSourceCache(cacheKey, data);
      } catch (err) {
        if (err?.name === 'AbortError' || reqId !== openSeq || drawerEl.hidden) return;
        const errDiv = document.createElement('div');
        errDiv.className = 'lv-error';
        errDiv.textContent = `Could not fetch ${repoLabel}/${relPath} (${err?.message || err}). Use ${directUrl ? 'RAW ↗' : 'GITHUB ↗'} above to view directly.`;
        bodyEl.replaceChildren(errDiv);
        return;
      }
    }

    curSource = data;
    ghLink.href = data.githubUrl;
    const resRm = getRepoMeta(data.repo);
    const resRepoLabel = resRm.owner === 'mischa-thisness' ? resRm.slug : `${resRm.owner}/${resRm.slug}`;
    refPill.textContent = data.directUrl ? 'physproof.thisness.us' : `${resRepoLabel} @ ${String(data.ref).slice(0, 8)}`;
    syncToolbarForKind();

    if (data.kind === 'md') {
      const oFrag = document.createDocumentFragment();
      const defOpt = document.createElement('option');
      defOpt.value = '0';
      defOpt.textContent = `${data.mdAnalysis.headings.length} sections`;
      oFrag.appendChild(defOpt);
      for (const h of data.mdAnalysis.headings) {
        const opt = document.createElement('option');
        opt.value = String(h.line);
        const pad = h.level > 1 ? `${'· '.repeat(Math.min(3, h.level - 1))}` : '';
        opt.textContent = `${pad}${h.text}`;
        oFrag.appendChild(opt);
      }
      outlineSel.replaceChildren(oFrag);
      renderMdSummaryBar(data.mdAnalysis);
      renderMarkdownBody();
      if (anchor && jumpToSlug(anchor)) return;
      if (targetLine > 0) jumpToLine(targetLine);
      else bodyEl.scrollTop = 0;
      return;
    }

    const oFrag = document.createDocumentFragment();
    const defOpt = document.createElement('option');
    defOpt.value = '0';
    const impCnt = data.analysis.imports?.length || 0;
    defOpt.textContent = `${data.analysis.outline.length} decl${impCnt ? ` · ${impCnt} import` : ''}`;
    oFrag.appendChild(defOpt);
    if (impCnt > 0) {
      const impGrp = document.createElement('optgroup');
      impGrp.label = `Imports (${impCnt} · open in viewer)`;
      for (const im of data.analysis.imports) {
        const opt = document.createElement('option');
        opt.value = `imp:${im.mod}`;
        opt.textContent = `↗ import ${im.mod}`;
        impGrp.appendChild(opt);
      }
      oFrag.appendChild(impGrp);
    }
    if (data.analysis.outline.length > 0) {
      const dGrp = document.createElement('optgroup');
      dGrp.label = `Declarations (${data.analysis.outline.length})`;
      for (const d of data.analysis.outline) {
        const opt = document.createElement('option');
        opt.value = String(d.line);
        opt.textContent = `L${d.line} · ${d.kind} ${d.name}`;
        dGrp.appendChild(opt);
      }
      oFrag.appendChild(dGrp);
    }
    outlineSel.replaceChildren(oFrag);

    renderRail();
    renderLintBar(data.analysis);
    renderCode();
    selectDecl(0);
    if (lastPairedTarget && lastPairedTarget.modId < 0 && (lastPairedTarget.relPath === data.relPath || lastPairedTarget.modPath === data.modPath)) {
      lastPairedTarget = {
        ...lastPairedTarget,
        modPath: data.modPath,
        repo: data.repo,
        relPath: data.relPath,
        ref: data.ref,
        githubUrl: data.githubUrl,
        analysis: data.analysis,
      };
      const dElNow = ctx.getModDossierEl?.() || document.getElementById('mod-dossier');
      if (dElNow && !dElNow.hidden) openPairedDossierFor(lastPairedTarget);
    }
    syncPairedDock();
    if (opts.decl) {
      const hit = data.analysis.outline.find((d) => d.name === opts.decl || opts.decl.endsWith(`.${d.name}`));
      if (hit) jumpToLine(hit.line);
    } else if (targetLine > 0) {
      jumpToLine(targetLine);
    } else {
      bodyEl.scrollTop = 0;
    }
  }

  return { open, close, back, isOpen, syncPairedDock, getActiveGlossaryTerm, getLastGlossaryTerm: () => lastGlossaryTerm };
}
