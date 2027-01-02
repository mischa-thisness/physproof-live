// PhysProof Live — Strictly Lazy Cryptographic Receipt Card Generator (SVG, PNG + Markdown)
// Pure client-side strict-CSP OLED #000000 badge/receipt renderer (+0 B cold boot on /).
// Zero external dependencies, zero inline DOM style attributes, zero PII.

const TIER_COLORS = Object.freeze({
  class_a: { accent: '#34d399', accentBg: '#062b1f', border: '#10b981', pillText: '#6ee7b7', label: 'KERNEL VERIFIED · CLASS A' },
  class_c: { accent: '#f59e0b', accentBg: '#2b1b05', border: '#d97706', pillText: '#fcd34d', label: 'CLASS C EMPIRICAL · UNVERIFIED' },
  milestone: { accent: '#38bdf8', accentBg: '#082032', border: '#0284c7', pillText: '#7dd3fc', label: 'EPISTEMIC MILESTONE' },
  cic0: { accent: '#22d3ee', accentBg: '#05262e', border: '#06b6d4', pillText: '#67e8f9', label: 'PURE CIC_0 · 0 AXIOMS' },
});

function escXml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function trunc(val, maxLen) {
  const s = String(val ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, Math.max(1, maxLen - 1))}…`;
}

/** Lines of at most `max` characters, broken at spaces. A longer word is cut into pieces. */
function wrap(val, max) {
  const lines = [''];
  for (const word of String(val).replace(/\s+/g, ' ').trim().split(' ').flatMap((w) => w.match(new RegExp(`.{1,${max}}`, 'gu')) || [])) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (longer.length <= max) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

const FONT = "'Google Sans Code','JuliaMono-Lean',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";

/**
 * The shapes of a 760 px wide receipt on OLED #000000, for the SVG and for the picture.
 * @param {object} spec
 * @param {string} [spec.tier='class_a'] - 'class_a' | 'class_c' | 'milestone' | 'cic0'
 * @param {string} [spec.badge] - Top-right pill label
 * @param {string} spec.title - Primary receipt headline
 * @param {string} [spec.subtitle] - Secondary scope / theorem / commit subtitle
 * @param {Array<[string, string]>} [spec.rows] - Up to 6 key-value proof/telemetry fields
 * @param {string} [spec.footer] - Bottom-left attribution/checksum line
 * @param {string} [spec.url='https://physproof.thisness.us/'] - Canonical verification URL
 * @param {boolean} [spec.whole] - Keep the whole title, badge and URL: the card grows with the title
 */
function receiptShapes(spec = {}) {
  const theme = TIER_COLORS[spec.tier] || TIER_COLORS.class_a;
  const title = spec.title || 'PhysProof Verification Receipt';
  const url = spec.url || 'https://physproof.thisness.us/';
  const badge = trunc(spec.badge || theme.label, spec.whole ? 62 : 38);
  const titleLines = spec.whole ? wrap(title, 68) : [trunc(title, 62)];
  const pillW = Math.min(spec.whole ? 432 : 310, Math.max(132, badge.length * 6.8 + 24));
  const down = (titleLines.length - 1) * 22;
  const height = 340 + down;

  const rects = [
    { x: 0, y: 0, w: 760, h: height, r: 8, fill: '#000000', stroke: theme.border, line: 1.5 },
    { x: 0, y: 0, w: 760, h: 4, r: 2, fill: theme.accent },
    { x: Math.round(732 - pillW), y: 18, w: Math.round(pillW), h: 22, r: 11, fill: theme.accentBg, stroke: theme.border, line: 1 },
    { x: 28, y: 107.5 + down, w: 704, h: 1, r: 0, fill: '#1e293b' },
    { x: 28, y: 291.5 + down, w: 704, h: 1, r: 0, fill: '#1e293b' },
  ];
  const texts = [
    { x: 28, y: 34, size: 11, weight: 700, gap: 1.4, fill: theme.accent, text: 'PHYSPROOF · VERIFICATION RECEIPT' },
    { x: Math.round(732 - pillW / 2), y: 32.5, size: 10, weight: 700, gap: 0.6, anchor: 'middle', fill: theme.pillText, text: badge },
    ...titleLines.map((text, i) => ({ x: 28, y: 70 + i * 22, size: 17, weight: 700, fill: '#ffffff', text })),
    { x: 28, y: 94 + down, size: 11.5, fill: '#94a3b8', text: trunc(spec.subtitle || 'Independently verifiable at https://physproof.thisness.us/', 88) },
    { x: 28, y: 317 + down, size: 10, fill: '#64748b', text: trunc(spec.footer || 'Zero-Trust Browser Wasm & Bare-Metal Proof Observatory', 62) },
    { x: 732, y: 317 + down, size: 10, weight: 600, anchor: 'end', fill: theme.accent, text: spec.whole ? url : trunc(url, 64) },
  ];
  for (const [i, pair] of (Array.isArray(spec.rows) ? spec.rows.slice(0, 6) : []).entries()) {
    const x = 28 + (i % 2) * 360;
    const y = 122 + down + Math.floor(i / 2) * 54;
    rects.push({ x, y, w: 344, h: 44, r: 4, fill: '#090c10', stroke: '#1e293b', line: 1 });
    texts.push(
      { x: x + 12, y: y + 16, size: 9.5, gap: 0.8, fill: '#94a3b8', text: trunc(pair?.[0] ?? '', 26) },
      { x: x + 12, y: y + 34, size: 12, weight: 600, fill: '#f8fafc', text: trunc(pair?.[1] ?? '', 38) }
    );
  }
  return { height, title: titleLines.join(' '), rects, texts };
}

/** A self-contained SVG of the receipt. `spec` is described at `receiptShapes`. */
export function buildReceiptSvg(spec = {}) {
  const { height, title, rects, texts } = receiptShapes(spec);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="${height}" viewBox="0 0 760 ${height}" role="img" aria-label="${escXml(title)}">`,
    ...rects.map((s) => `  <rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="${s.r}" fill="${s.fill}"${s.stroke ? ` stroke="${s.stroke}" stroke-width="${s.line}"` : ''}/>`),
    ...texts.map((t) => `  <text x="${t.x}" y="${t.y}"${t.anchor ? ` text-anchor="${t.anchor}"` : ''} fill="${t.fill}" font-family="${FONT}" font-size="${t.size}"${t.weight ? ` font-weight="${t.weight}"` : ''}${t.gap ? ` letter-spacing="${t.gap}"` : ''}>${escXml(t.text)}</text>`),
    '</svg>\n',
  ].join('\n');
}

/**
 * Draws the receipt on a canvas, in twice its size. The page shows this canvas, and its pixels are the picture that is
 * copied or saved. An SVG can't be turned into one here: that needs an image from a blob, which the CSP forbids.
 */
export async function drawReceipt(canvas, spec) {
  const { height, title, rects, texts } = receiptShapes(spec);
  canvas.width = 1520;
  canvas.height = 2 * height;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', title);
  const font = (t) => `${t.weight || 400} ${t.size}px ${FONT}`;
  await Promise.allSettled(texts.map((t) => document.fonts.load(font(t), t.text)));
  const ctx = canvas.getContext('2d');
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  for (const s of rects) {
    ctx.beginPath();
    ctx.roundRect(s.x, s.y, s.w, s.h, s.r);
    ctx.fillStyle = s.fill;
    ctx.fill();
    if (!s.stroke) continue;
    ctx.strokeStyle = s.stroke;
    ctx.lineWidth = s.line;
    ctx.stroke();
  }
  for (const t of texts) {
    ctx.font = font(t);
    ctx.letterSpacing = `${t.gap || 0}px`;
    ctx.textAlign = { middle: 'center', end: 'right' }[t.anchor] || 'left';
    ctx.fillStyle = t.fill;
    ctx.fillText(t.text, t.x, t.y);
  }
}

/**
 * Build a concise Markdown cryptographic receipt block for READMEs, PRs, or papers.
 */
export function buildReceiptMarkdown(spec = {}) {
  const theme = TIER_COLORS[spec.tier] || TIER_COLORS.class_a;
  const badge = spec.badge || theme.label;
  const title = spec.title || 'PhysProof Verification Receipt';
  const url = spec.url || 'https://physproof.thisness.us/';
  const rows = Array.isArray(spec.rows) ? spec.rows.slice(0, 6) : [];
  const lines = [
    `> **PhysProof Receipt** — \`${badge}\``,
    `> **${title}**`,
  ];
  if (spec.subtitle) lines.push(`> ${spec.subtitle}`);
  for (const [k, v] of rows) {
    lines.push(`> - **${k}:** \`${v}\``);
  }
  lines.push(`> - **Verify live:** ${url}`);
  return lines.join('\n');
}

function flashBtn(btnEl, msg) {
  if (!btnEl) return;
  const prev = btnEl.dataset.origLabel || btnEl.textContent || '';
  btnEl.dataset.origLabel = prev;
  btnEl.textContent = msg;
  setTimeout(() => {
    if (btnEl.isConnected) btnEl.textContent = prev;
  }, 1600);
}

export async function copyReceiptSvg(spec, btnEl = null) {
  const svg = buildReceiptSvg(spec);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(svg);
      flashBtn(btnEl, 'COPIED SVG ✓');
      return { ok: true, svg };
    }
  } catch (_) {}
  downloadReceiptSvg(spec, `${String(spec.filename || 'physproof-receipt').replace(/[^a-zA-Z0-9._-]/g, '_')}.svg`);
  flashBtn(btnEl, 'SAVED SVG ✓');
  return { ok: true, svg };
}

export async function copyReceiptMarkdown(spec, btnEl = null) {
  const md = buildReceiptMarkdown(spec);
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(md);
      flashBtn(btnEl, 'COPIED MD ✓');
      return { ok: true, md };
    }
  } catch (_) {}
  flashBtn(btnEl, 'COPY UNSUPPORTED');
  return { ok: false, md };
}

const pngOf = (canvas) => new Promise((done, fail) => {
  canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('The browser made no picture'))), 'image/png');
});

/** Puts the picture on the clipboard. Fails if the browser can't do that or the visitor didn't allow it. */
export async function copyReceiptPicture(canvas, btnEl = null) {
  // Safari wants the promise, not the finished picture: once we have waited, it no longer counts the visitor's click.
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngOf(canvas) })]);
  flashBtn(btnEl, 'COPIED ✓');
}

export async function downloadReceiptPicture(canvas, filename, btnEl = null) {
  saveBlob(await pngOf(canvas), `${filename}.png`);
  flashBtn(btnEl, 'SAVED ✓');
}

export function downloadReceiptSvg(spec, filename = 'physproof-receipt.svg') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
  saveBlob(new Blob([buildReceiptSvg(spec)], { type: 'image/svg+xml;charset=utf-8' }), filename);
  return true;
}

function saveBlob(blob, filename) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}
