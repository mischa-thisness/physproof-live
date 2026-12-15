// PhysProof Live — Shared zero-innerHTML, zero-inline-style rich text renderer
// Used by glossary_ui.js and tooltips.js to render `code`, **bold**, $math$, and <mark> query highlights.

function appendHighlighted(parent, text, queryTokens) {
  const s = String(text || '');
  if (!s) return;
  const toks = Array.isArray(queryTokens) ? queryTokens.filter((t) => t && t.length > 0) : [];
  if (!toks.length) {
    parent.appendChild(document.createTextNode(s));
    return;
  }
  const low = s.toLowerCase();
  let pos = 0;
  while (pos < s.length) {
    let bestIdx = -1;
    let bestLen = 0;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      const idx = low.indexOf(t, pos);
      if (idx >= 0 && (bestIdx < 0 || idx < bestIdx || (idx === bestIdx && t.length > bestLen))) {
        bestIdx = idx;
        bestLen = t.length;
      }
    }
    if (bestIdx < 0) {
      parent.appendChild(document.createTextNode(s.slice(pos)));
      return;
    }
    if (bestIdx > pos) parent.appendChild(document.createTextNode(s.slice(pos, bestIdx)));
    const mk = document.createElement('mark');
    mk.className = 'lv-hl';
    mk.textContent = s.slice(bestIdx, bestIdx + bestLen);
    parent.appendChild(mk);
    pos = bestIdx + bestLen;
  }
}

const RICH_TOKEN_RE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\$(?!\s)[^$\n]+?(?<!\s)\$)/g;

export function appendRichSpan(parent, text, opts = {}) {
  const s = String(text || '');
  if (!s) return;
  const queryTokens = Array.isArray(opts) ? opts : (opts.queryTokens || []);
  const renderLatexNodes = Array.isArray(opts) ? null : (opts.renderLatexNodes || null);
  let last = 0;
  for (const m of s.matchAll(RICH_TOKEN_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) appendHighlighted(parent, s.slice(last, idx), queryTokens);
    const tok = m[0];
    if (tok.startsWith('`') && tok.endsWith('`')) {
      const code = document.createElement('code');
      code.className = 'lv-md-code-inline';
      appendHighlighted(code, tok.slice(1, -1), queryTokens);
      parent.appendChild(code);
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      const st = document.createElement('strong');
      appendHighlighted(st, tok.slice(2, -2), queryTokens);
      parent.appendChild(st);
    } else if (tok.startsWith('$') && tok.endsWith('$') && typeof renderLatexNodes === 'function') {
      const math = document.createElement('span');
      math.className = 'lv-math-inline';
      math.appendChild(renderLatexNodes(tok.slice(1, -1).trim()));
      parent.appendChild(math);
    } else {
      appendHighlighted(parent, tok, queryTokens);
    }
    last = idx + tok.length;
  }
  if (last < s.length) appendHighlighted(parent, s.slice(last), queryTokens);
}
