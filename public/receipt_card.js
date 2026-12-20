// PhysProof Live — Strictly Lazy Cryptographic Receipt Card Generator (SVG + Markdown)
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

/**
 * Build a crisp self-contained 760x340 OLED #000000 Cryptographic Receipt SVG.
 * @param {object} spec
 * @param {string} [spec.tier='class_a'] - 'class_a' | 'class_c' | 'milestone' | 'cic0'
 * @param {string} [spec.badge] - Top-right pill label
 * @param {string} spec.title - Primary receipt headline
 * @param {string} [spec.subtitle] - Secondary scope / theorem / commit subtitle
 * @param {Array<[string, string]>} [spec.rows] - Up to 6 key-value proof/telemetry fields
 * @param {string} [spec.footer] - Bottom-left attribution/checksum line
 * @param {string} [spec.url='https://physproof.thisness.us/#engine'] - Canonical verification URL
 * @returns {string}
 */
export function buildReceiptSvg(spec = {}) {
  const theme = TIER_COLORS[spec.tier] || TIER_COLORS.class_a;
  const badge = trunc(spec.badge || theme.label, 38);
  const title = trunc(spec.title || 'PhysProof Verification Receipt', 62);
  const subtitle = trunc(spec.subtitle || 'Independently verifiable at https://physproof.thisness.us/', 88);
  const rows = Array.isArray(spec.rows) ? spec.rows.slice(0, 6) : [];
  const url = trunc(spec.url || 'https://physproof.thisness.us/#engine', 64);
  const footer = trunc(spec.footer || 'Zero-Trust Browser Wasm & Bare-Metal Proof Observatory', 62);

  const cellW = 344;
  const cellH = 44;
  const gridCells = rows.map((pair, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 28 + col * (cellW + 16);
    const y = 122 + row * (cellH + 10);
    const k = trunc(pair?.[0] ?? '', 26);
    const v = trunc(pair?.[1] ?? '', 38);
    return (
      `  <g transform="translate(${x},${y})">\n` +
      `    <rect width="${cellW}" height="${cellH}" rx="4" fill="#090c10" stroke="#1e293b" stroke-width="1"/>\n` +
      `    <text x="12" y="16" fill="#94a3b8" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="9.5" letter-spacing="0.8">${escXml(k)}</text>\n` +
      `    <text x="12" y="34" fill="#f8fafc" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="12" font-weight="600">${escXml(v)}</text>\n` +
      `  </g>`
    );
  }).join('\n');

  const pillW = Math.min(310, Math.max(132, badge.length * 6.8 + 24));
  const pillX = 732 - pillW;

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="340" viewBox="0 0 760 340" role="img" aria-label="${escXml(title)}">\n` +
    `  <rect width="760" height="340" rx="8" fill="#000000" stroke="${theme.border}" stroke-width="1.5"/>\n` +
    `  <rect x="0" y="0" width="760" height="4" rx="2" fill="${theme.accent}"/>\n` +
    `  <text x="28" y="34" fill="${theme.accent}" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="11" font-weight="700" letter-spacing="1.4">PHYSPROOF · VERIFICATION RECEIPT</text>\n` +
    `  <rect x="${pillX.toFixed(0)}" y="18" width="${pillW.toFixed(0)}" height="22" rx="11" fill="${theme.accentBg}" stroke="${theme.border}" stroke-width="1"/>\n` +
    `  <text x="${(pillX + pillW / 2).toFixed(0)}" y="32.5" text-anchor="middle" fill="${theme.pillText}" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="10" font-weight="700" letter-spacing="0.6">${escXml(badge)}</text>\n` +
    `  <text x="28" y="70" fill="#ffffff" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="17" font-weight="700">${escXml(title)}</text>\n` +
    `  <text x="28" y="94" fill="#94a3b8" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="11.5">${escXml(subtitle)}</text>\n` +
    `  <line x1="28" y1="108" x2="732" y2="108" stroke="#1e293b" stroke-width="1"/>\n` +
    `${gridCells}\n` +
    `  <line x1="28" y1="292" x2="732" y2="292" stroke="#1e293b" stroke-width="1"/>\n` +
    `  <text x="28" y="317" fill="#64748b" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="10">${escXml(footer)}</text>\n` +
    `  <text x="732" y="317" text-anchor="end" fill="${theme.accent}" font-family="'Google Sans Code',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="10" font-weight="600">${escXml(url)}</text>\n` +
    `</svg>\n`
  );
}

/**
 * Build a concise Markdown cryptographic receipt block for READMEs, PRs, or papers.
 */
export function buildReceiptMarkdown(spec = {}) {
  const theme = TIER_COLORS[spec.tier] || TIER_COLORS.class_a;
  const badge = spec.badge || theme.label;
  const title = spec.title || 'PhysProof Verification Receipt';
  const url = spec.url || 'https://physproof.thisness.us/#engine';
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

export function downloadReceiptSvg(spec, filename = 'physproof-receipt.svg') {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
  const svg = buildReceiptSvg(spec);
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
  return true;
}
