// PhysProof Live — Lazy-Loaded Beautified GFM + LaTeX Markdown Document Engine
// Strictly lazy-loaded on demand by /lean_viewer.js (+0 B cold boot, strict CSP zero inline styles, zero innerHTML).

export function slugifyHeading(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export function isSafeHref(raw) {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/[\u0000-\u001f\u007f]/.test(s)) return false;
  if (s.startsWith('//')) return false;
  if (s.startsWith('#') || s.startsWith('/') || s.startsWith('./') || s.startsWith('../')) return true;
  if (/^https?:\/\//i.test(s) || /^mailto:/i.test(s)) return true;
  // Relative path without a scheme (e.g., "TRUST.md", "docs/spec.md", "PhysProof/Foo.lean")
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) return true;
  return false;
}

function isTableDivider(line) {
  const s = String(line || '').trim();
  if (!s.includes('-')) return false;
  const trimmed = s.replace(/^\|/, '').replace(/\|$/, '');
  const cells = trimmed.split('|');
  if (!cells.length) return false;
  return cells.every((c) => /^\s*:?-{3,}:?\s*$/.test(c));
}

function parseTableCells(line) {
  let s = String(line || '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  const out = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (ch === '`') inCode = !inCode;
    if (ch === '|' && !inCode) { out.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function parseTableAligns(dividerLine) {
  return parseTableCells(dividerLine).map((c) => {
    const t = c.trim();
    const l = t.startsWith(':');
    const r = t.endsWith(':');
    if (l && r) return 'center';
    if (r) return 'right';
    return 'left';
  });
}

function appendHighlightedText(parent, text, qLow) {
  const s = String(text || '');
  if (!s) return;
  if (!qLow) {
    parent.appendChild(document.createTextNode(s));
    return;
  }
  const low = s.toLowerCase();
  let pos = 0;
  let idx = low.indexOf(qLow, pos);
  while (idx >= 0) {
    if (idx > pos) parent.appendChild(document.createTextNode(s.slice(pos, idx)));
    const mk = document.createElement('mark');
    mk.className = 'lv-hl';
    mk.textContent = s.slice(idx, idx + qLow.length);
    parent.appendChild(mk);
    pos = idx + qLow.length;
    idx = low.indexOf(qLow, pos);
  }
  if (pos < s.length) parent.appendChild(document.createTextNode(s.slice(pos)));
}

export function analyzeMarkdown(content) {
  const raw = String(content || '').replace(/\r\n?/g, '\n');
  const lines = raw.split('\n');
  const headings = [];
  const slugCounts = new Map();
  let codeBlocks = 0;
  let tables = 0;
  let words = 0;
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const fenceM = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceM) {
      const ch = fenceM[1][0];
      const len = fenceM[1].length;
      if (!inFence) {
        inFence = true;
        fenceChar = ch;
        fenceLen = len;
        codeBlocks++;
      } else if (ch === fenceChar && len >= fenceLen && /^\s*(`{3,}|~{3,})\s*$/.test(line)) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    const hm = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (hm) {
      const level = hm[1].length;
      const cleanText = hm[2]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[`*_~]/g, '')
        .trim();
      const baseSlug = slugifyHeading(cleanText) || `section-${i + 1}`;
      const seen = slugCounts.get(baseSlug) || 0;
      slugCounts.set(baseSlug, seen + 1);
      const slug = seen > 0 ? `${baseSlug}-${seen}` : baseSlug;
      headings.push({ line: i + 1, level, text: cleanText, slug });
    } else if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      tables++;
    }

    const wMatches = line.trim().match(/\S+/g);
    if (wMatches) words += wMatches.length;
  }

  const readMins = Math.max(1, Math.round(words / 220));
  return { lines, headings, codeBlocks, tables, words, readMins };
}

function renderInline(text, opts) {
  const { renderLatexNodes, qLow, onNavigateLink } = opts;
  const frag = document.createDocumentFragment();
  const s = String(text || '');

  // Tokenize inline markdown + LaTeX safely in one pass (zero innerHTML)
  const re = /(`+[^`]+?`+|\$\$[^$\n]+?\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|~~([^~\n]+?)~~|\*(?!\s)([^*\n]+?)(?<!\s)\*|(?<![A-Za-z0-9])_(?!\s)([^_\n]+?)(?<!\s)_(?![A-Za-z0-9])|https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g;
  let last = 0;

  for (const m of s.matchAll(re)) {
    const idx = m.index ?? 0;
    if (idx > last) appendHighlightedText(frag, s.slice(last, idx), qLow);
    const tok = m[0];

    if (tok.startsWith('`')) {
      const inner = tok.replace(/^`+/, '').replace(/`+$/, '');
      if (onNavigateLink && /^(?:[A-Za-z0-9_.-]+\/)*[A-Za-z0-9_.-]+\.(?:lean|md)$/i.test(inner)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-md-code-inline is-link';
        btn.title = `Open ${inner} in viewer`;
        appendHighlightedText(btn, inner, qLow);
        btn.addEventListener('click', (ev) => {
          if (onNavigateLink(inner, ev) === true) ev.preventDefault();
        });
        frag.appendChild(btn);
      } else {
        const code = document.createElement('code');
        code.className = 'lv-md-code-inline';
        appendHighlightedText(code, inner, qLow);
        frag.appendChild(code);
      }
    } else if (tok.startsWith('$$') && tok.endsWith('$$')) {
      const math = document.createElement('span');
      math.className = 'lv-math-inline';
      math.appendChild(renderLatexNodes(tok.slice(2, -2).trim()));
      frag.appendChild(math);
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      const math = document.createElement('span');
      math.className = 'lv-math-inline';
      math.appendChild(renderLatexNodes(tok.slice(1, -1).trim()));
      frag.appendChild(math);
    } else if (tok.startsWith('![')) {
      const alt = m[2] || '';
      const src = String(m[3] || '').trim();
      if (src.startsWith('/') && !src.startsWith('//') && isSafeHref(src)) {
        const img = document.createElement('img');
        img.className = 'lv-md-img';
        img.src = src;
        img.alt = alt;
        img.loading = 'lazy';
        frag.appendChild(img);
      } else if (/^https?:\/\//i.test(src) && isSafeHref(src)) {
        // Strict CSP img-src 'self' data: — render external image refs as safe outbound links
        const a = document.createElement('a');
        a.className = 'lv-md-link';
        a.href = src;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = alt ? `[img: ${alt}] ↗` : '[external image] ↗';
        frag.appendChild(a);
      } else {
        appendHighlightedText(frag, alt || tok, qLow);
      }
    } else if (tok.startsWith('[')) {
      const label = m[4] || '';
      const href = m[5] || '';
      if (isSafeHref(href)) {
        const a = document.createElement('a');
        a.className = 'lv-md-link';
        a.href = href;
        const isExternal = /^https?:\/\//i.test(href);
        if (isExternal) {
          a.target = '_blank';
          a.rel = 'noopener';
        }
        a.appendChild(renderInline(label, opts));
        if (onNavigateLink) {
          a.addEventListener('click', (ev) => {
            if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
            if (onNavigateLink(href, ev) === true) ev.preventDefault();
          });
        }
        frag.appendChild(a);
      } else {
        appendHighlightedText(frag, label, qLow);
      }
    } else if (m[6] !== undefined) {
      const st = document.createElement('strong');
      const em = document.createElement('em');
      em.appendChild(renderInline(m[6], opts));
      st.appendChild(em);
      frag.appendChild(st);
    } else if (m[7] !== undefined || m[8] !== undefined) {
      const st = document.createElement('strong');
      st.appendChild(renderInline(m[7] ?? m[8], opts));
      frag.appendChild(st);
    } else if (m[9] !== undefined) {
      const del = document.createElement('del');
      del.appendChild(renderInline(m[9], opts));
      frag.appendChild(del);
    } else if (m[10] !== undefined || m[11] !== undefined) {
      const em = document.createElement('em');
      em.appendChild(renderInline(m[10] ?? m[11], opts));
      frag.appendChild(em);
    } else if (/^https?:\/\//i.test(tok)) {
      const a = document.createElement('a');
      a.className = 'lv-md-link';
      a.href = tok;
      a.target = '_blank';
      a.rel = 'noopener';
      appendHighlightedText(a, tok, qLow);
      if (onNavigateLink) {
        a.addEventListener('click', (ev) => {
          if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || ev.button) return;
          if (onNavigateLink(tok, ev) === true) ev.preventDefault();
        });
      }
      frag.appendChild(a);
    } else {
      appendHighlightedText(frag, tok, qLow);
    }
    last = idx + tok.length;
  }

  if (last < s.length) appendHighlightedText(frag, s.slice(last), qLow);
  return frag;
}

function isBlockStart(lines, idx) {
  const line = lines[idx];
  if (line === undefined) return true;
  if (!line.trim()) return true;
  if (/^\s*(`{3,}|~{3,})/.test(line)) return true;
  if (/^\s*\$\$\s*$/.test(line)) return true;
  if (/^#{1,6}\s+/.test(line)) return true;
  if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) return true;
  if (/^\s*>\s?/.test(line)) return true;
  if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) return true;
  if (line.includes('|') && idx + 1 < lines.length && isTableDivider(lines[idx + 1])) return true;
  return false;
}

function buildBlocks(lines, startLineOffset, headingByLine, opts) {
  const { renderLatexNodes, highlightLeanLine, qLow } = opts;
  const frag = document.createDocumentFragment();
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const lineNo = startLineOffset + i + 1;

    if (!line.trim()) { i++; continue; }

    // 1. Fenced code block (``` or ~~~)
    const fenceM = line.match(/^\s*(`{3,}|~{3,})\s*([A-Za-z0-9_.+-]*)/);
    if (fenceM) {
      const ch = fenceM[1][0];
      const len = fenceM[1].length;
      const lang = (fenceM[2] || '').toLowerCase();
      const startLn = lineNo;
      i++;
      const codeLines = [];
      while (i < lines.length) {
        if (new RegExp(`^\\s*${ch}{${len},}\\s*$`).test(lines[i])) { i++; break; }
        codeLines.push(lines[i]);
        i++;
      }
      const card = document.createElement('div');
      card.className = 'lv-md-pre-wrap';
      card.dataset.line = String(startLn);

      const bar = document.createElement('div');
      bar.className = 'lv-md-pre-bar';
      const langSp = document.createElement('span');
      langSp.className = 'lv-md-pre-lang';
      langSp.textContent = lang ? lang.toUpperCase() : 'CODE';
      const cpBtn = document.createElement('button');
      cpBtn.type = 'button';
      cpBtn.className = 'btn btn-xs';
      cpBtn.textContent = 'COPY';
      const rawCode = codeLines.join('\n');
      cpBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(rawCode);
          cpBtn.textContent = 'COPIED';
          setTimeout(() => { cpBtn.textContent = 'COPY'; }, 1100);
        } catch (_) {}
      });
      bar.append(langSp, cpBtn);

      const pre = document.createElement('pre');
      pre.className = 'lv-md-pre';
      const codeEl = document.createElement('code');
      const isLean = lang === 'lean' || lang === 'lean4';
      for (let k = 0; k < codeLines.length; k++) {
        const row = document.createElement('div');
        row.className = 'lv-md-code-line';
        row.dataset.line = String(startLn + 1 + k);
        if (isLean && highlightLeanLine) {
          row.appendChild(highlightLeanLine(codeLines[k], qLow));
        } else {
          appendHighlightedText(row, codeLines[k] || ' ', qLow);
        }
        codeEl.appendChild(row);
      }
      pre.appendChild(codeEl);
      card.append(bar, pre);
      frag.appendChild(card);
      continue;
    }

    // 2. Display LaTeX math block ($$ ... $$)
    if (/^\s*\$\$/.test(line)) {
      const startLn = lineNo;
      const single = line.trim().match(/^\$\$(.+)\$\$$/);
      let expr = '';
      if (single) {
        expr = single[1].trim();
        i++;
      } else {
        const buf = [line.replace(/^\s*\$\$/, '')];
        i++;
        while (i < lines.length) {
          const cur = lines[i];
          const closeIdx = cur.indexOf('$$');
          if (closeIdx >= 0) {
            buf.push(cur.slice(0, closeIdx));
            i++;
            break;
          }
          buf.push(cur);
          i++;
        }
        expr = buf.join(' ').trim();
      }
      const box = document.createElement('div');
      box.className = 'lv-math-block';
      box.dataset.line = String(startLn);
      box.appendChild(renderLatexNodes(expr));
      frag.appendChild(box);
      continue;
    }

    // 3. ATX Heading (# .. ######)
    const hm = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (hm) {
      const level = hm[1].length;
      const meta = headingByLine?.get(lineNo);
      const h = document.createElement(`h${level}`);
      h.className = `lv-md-h lv-md-h${level}`;
      h.dataset.line = String(lineNo);
      if (meta?.slug) h.dataset.slug = meta.slug;
      h.appendChild(renderInline(hm[2], opts));
      frag.appendChild(h);
      i++;
      continue;
    }

    // 4. Horizontal rule
    if (/^\s*(?:---+|\*\*\*+|___+)\s*$/.test(line)) {
      const hr = document.createElement('hr');
      hr.className = 'lv-md-hr';
      hr.dataset.line = String(lineNo);
      frag.appendChild(hr);
      i++;
      continue;
    }

    // 5. GFM Table
    if (line.includes('|') && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const startLn = lineNo;
      const headers = parseTableCells(line);
      const aligns = parseTableAligns(lines[i + 1]);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        bodyRows.push({ lineNo: startLineOffset + i + 1, cells: parseTableCells(lines[i]) });
        i++;
      }
      const wrap = document.createElement('div');
      wrap.className = 'lv-md-tbl-wrap';
      wrap.dataset.line = String(startLn);
      const tbl = document.createElement('table');
      tbl.className = 'lv-md-tbl';
      const thead = document.createElement('thead');
      const htr = document.createElement('tr');
      for (let c = 0; c < headers.length; c++) {
        const th = document.createElement('th');
        if (aligns[c] && aligns[c] !== 'left') th.className = `is-${aligns[c]}`;
        th.appendChild(renderInline(headers[c], opts));
        htr.appendChild(th);
      }
      thead.appendChild(htr);
      const tbody = document.createElement('tbody');
      for (const br of bodyRows) {
        const tr = document.createElement('tr');
        tr.dataset.line = String(br.lineNo);
        for (let c = 0; c < headers.length; c++) {
          const td = document.createElement('td');
          if (aligns[c] && aligns[c] !== 'left') td.className = `is-${aligns[c]}`;
          td.appendChild(renderInline(br.cells[c] || '', opts));
          tr.appendChild(td);
        }
        tbody.appendChild(tr);
      }
      tbl.append(thead, tbody);
      wrap.appendChild(tbl);
      frag.appendChild(wrap);
      continue;
    }

    // 6. Blockquote & GitHub Alerts (> [!NOTE|TIP|IMPORTANT|WARNING|CAUTION])
    if (/^\s*>\s?/.test(line)) {
      const startLn = lineNo;
      const qLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const alertM = qLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*$/i);
      const bq = document.createElement('blockquote');
      bq.dataset.line = String(startLn);
      if (alertM) {
        const kind = alertM[1].toUpperCase();
        bq.className = `lv-md-quote lv-md-alert is-${kind.toLowerCase()}`;
        const hdr = document.createElement('div');
        hdr.className = 'lv-md-alert-hdr';
        hdr.textContent = kind;
        bq.appendChild(hdr);
        bq.appendChild(buildBlocks(qLines.slice(1), startLn, null, opts));
      } else {
        bq.className = 'lv-md-quote';
        bq.appendChild(buildBlocks(qLines, startLn - 1, null, opts));
      }
      frag.appendChild(bq);
      continue;
    }

    // 7. Unordered / Ordered Lists (including GFM task checkboxes & nested items)
    const listM = line.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
    if (listM) {
      const startLn = lineNo;
      const isOrdered = /^\d/.test(listM[2]);
      const baseIndent = listM[1].length;
      const listEl = document.createElement(isOrdered ? 'ol' : 'ul');
      listEl.className = 'lv-md-list';
      listEl.dataset.line = String(startLn);

      while (i < lines.length) {
        const cur = lines[i];
        const curLn = startLineOffset + i + 1;
        const m = cur.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m) break;
        const curOrd = /^\d/.test(m[2]);
        const ind = m[1].length;
        if (ind < baseIndent || (ind === baseIndent && curOrd !== isOrdered)) break;

        if (ind > baseIndent && listEl.lastElementChild) {
          // Collect nested sub-list lines
          const subStart = curLn - 1;
          const subLines = [];
          while (i < lines.length) {
            const subM = lines[i].match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
            if (subM && subM[1].length > baseIndent) {
              subLines.push(lines[i].slice(baseIndent + 2));
              i++;
            } else if (!lines[i].trim() && i + 1 < lines.length && /^\s+([-*+]|\d+[.)])\s+/.test(lines[i + 1])) {
              subLines.push('');
              i++;
            } else {
              break;
            }
          }
          listEl.lastElementChild.appendChild(buildBlocks(subLines, subStart, null, opts));
          continue;
        }

        const li = document.createElement('li');
        li.dataset.line = String(curLn);
        let itemText = m[3];
        i++;
        // Continuation lines indented under this list item
        while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) {
          itemText += ' ' + lines[i].trim();
          i++;
        }
        const taskM = itemText.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskM) {
          li.className = 'lv-md-task';
          const box = document.createElement('span');
          box.className = `lv-md-chk ${taskM[1].toLowerCase() === 'x' ? 'is-done' : ''}`.trim();
          box.textContent = taskM[1].toLowerCase() === 'x' ? '✓' : '·';
          li.append(box, renderInline(taskM[2], opts));
        } else {
          li.appendChild(renderInline(itemText, opts));
        }
        listEl.appendChild(li);
      }
      frag.appendChild(listEl);
      continue;
    }

    // 8. Paragraph (collect consecutive non-block lines)
    const pStart = lineNo;
    const pLines = [];
    while (i < lines.length && lines[i].trim()) {
      if (pLines.length > 0 && isBlockStart(lines, i)) break;
      pLines.push(lines[i].trim());
      i++;
    }
    const p = document.createElement('p');
    p.className = 'lv-md-p';
    p.dataset.line = String(pStart);
    p.appendChild(renderInline(pLines.join(' '), opts));
    frag.appendChild(p);
  }

  return frag;
}

export function renderMarkdownDocument(analysis, opts = {}) {
  const wrap = document.createElement('article');
  wrap.className = 'lv-md-doc';
  const headingByLine = new Map((analysis?.headings || []).map((h) => [h.line, h]));
  wrap.appendChild(buildBlocks(analysis?.lines || [], 0, headingByLine, opts));
  return wrap;
}

export function highlightRawMarkdownLine(line, qLow) {
  const frag = document.createDocumentFragment();
  const s = String(line || '');
  if (!s) {
    frag.appendChild(document.createTextNode(' '));
    return frag;
  }
  let cls = '';
  if (/^#{1,6}\s+/.test(s)) cls = 'lv-md-raw-h';
  else if (/^\s*(`{3,}|~{3,})/.test(s)) cls = 'lv-md-raw-fence';
  else if (/^\s*>\s?/.test(s)) cls = 'lv-md-raw-quote';
  else if (/^\s*\|/.test(s)) cls = 'lv-md-raw-tbl';
  else if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(s)) cls = 'lv-md-raw-list';

  if (cls) {
    const sp = document.createElement('span');
    sp.className = cls;
    appendHighlightedText(sp, s, qLow);
    frag.appendChild(sp);
  } else {
    appendHighlightedText(frag, s, qLow);
  }
  return frag;
}
