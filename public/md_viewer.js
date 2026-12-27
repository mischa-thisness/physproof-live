// PhysProof Live — Lazy-Loaded Deep Obsidian #000000 Sanctuary GFM + LaTeX Markdown Engine
// Strictly lazy-loaded on demand by /lean_viewer.js (+0 B cold boot, strict CSP zero inline styles, zero innerHTML, 0 Hz static).

const [{ matchGlossaryTermsInText }, { lookupDocByToken }, { TRUST_HUD_TIPS, annotateTrustDocument, matchTrustProseIdeas }] = await Promise.all([
  import(`./glossary_match.js${new URL(import.meta.url).search}`),
  import(`./docs_data.js${new URL(import.meta.url).search}`),
  import(`./trust_explainers.js${new URL(import.meta.url).search}`),
]);

export const AMBIENT_CONCEPT_LIMITS = Object.freeze({
  minLen: 4,
  maxPerBlock: 2,
  minGapChars: 120,
  maxPerDoc: 18,
});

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

// Formal identifier classification for backticked inline code spans
const BACKTICK_PP_RE = /^PP-\d{4}$/;
const BACKTICK_SOC_RE = /^SOC-\d{3}$/;
const BACKTICK_DOC_ID_RE = /^(?:CNL|DR)-\d{8}-[A-Z0-9]+$/;
const BACKTICK_LEAN_MOD_RE = /^(?:PhysProof|PhysProofISA|PhysProofOS|PhysProofSoC|PhysProofSystem|OAI|EllipticPdes|QuantumInfo|ClassicalInfo|Mathlib|Cache|Batteries|Aesop|Qq|ProofWidgets|ImportGraph|LeanSearchClient|Plausible|Cli|TauCeti|Init|Std|Lean|Lake)\.[A-Za-z0-9_'.]+$/;
const BACKTICK_FILE_PATH_RE = /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:lean|md|py|rs|v|sv|ts|mjs|js|css|wgsl|json|toml|yaml|yml|bib|cff|txt)$/i;
const SENSITIVE_BT_RE = /(?:^|\/)\.[^/]+|(?:^|\/)(?:wrangler\.(?:toml|json|jsonc)|worker-configuration\.d\.ts|package(?:-lock)?\.json|tsconfig(?:\.[A-Za-z0-9_-]+)?\.json|credits\.json)$|(?:secret|token|credential|private[_-]?key|id_rsa|id_ed25519)|\.(?:pem|key|p12|pfx)$/i;
const SHARED_ROOT_FILES = new Set([
  'trust.md',
  'readme.md',
  'changelog.md',
  'lean-toolchain',
]);
const PHYSPROOF_ROOT_FILES = new Set([
  'lakefile.toml',
  'lakefile.lean',
  'physproof.lean',
  'references.bib',
  'citation.cff',
  'formalization.yaml',
  'notice.md',
]);
const KNOWN_ROOT_PREFIX_RE = /^(?:PhysProof|physproof-system|physproof-live|physproof-forge|vendor|docs|isa|os|os-aeneas|silicon|integration|metal|rtl|firmware|crates|src|public|scripts|dossiers|chronicle|tests|campaigns|guards|wave2|tools|LICENSES)\//i;

export function classifyBacktickIdentifier(rawInner, ctxRepo = 'physproof') {
  const inner = String(rawInner || '').trim();
  if (!inner || inner.length > 220 || /\s/.test(inner)) return null;
  if (BACKTICK_PP_RE.test(inner)) {
    return { href: `ppl-pp:${inner}`, title: `Jump to pillar ${inner}` };
  }
  if (BACKTICK_SOC_RE.test(inner)) {
    return { href: 'ppl-src:system:PhysProofSoC.SiliconScopeLedger', title: `Open SiliconScopeLedger for ${inner}` };
  }
  if (BACKTICK_DOC_ID_RE.test(inner)) {
    const doc = lookupDocByToken(inner, ctxRepo);
    if (doc) return { href: `ppl-doc:${doc.repo}:${doc.path}`, title: `Open ${doc.title} (${doc.repo}/${doc.path})` };
    return null;
  }
  if (BACKTICK_LEAN_MOD_RE.test(inner)) {
    // If trailing dot-segment begins with lowercase/underscore (e.g. PhysProofISA.ItsCrypto.wcMac61),
    // treat it as a declaration inside the parent module rather than a non-existent leaf .lean file.
    const parts = inner.split('.');
    const lastSeg = parts[parts.length - 1] || '';
    if (parts.length >= 3 && /^[a-z_]/.test(lastSeg)) {
      const parentMod = parts.slice(0, -1).join('.');
      return { href: `ppl-src::${parentMod}#decl=${encodeURIComponent(lastSeg)}`, title: `Open ${lastSeg} in Lean module ${parentMod}` };
    }
    return { href: `ppl-src::${inner}`, title: `Open Lean module ${inner} in Source Viewer` };
  }
  if (BACKTICK_FILE_PATH_RE.test(inner) && !SENSITIVE_BT_RE.test(inner) && !inner.includes('..')) {
    const doc = inner.toLowerCase().endsWith('.md') ? lookupDocByToken(inner, ctxRepo) : null;
    if (doc) return { href: `ppl-doc:${doc.repo}:${doc.path}`, title: `Open ${doc.repo}/${doc.path} in Markdown Viewer` };
    if (!inner.includes('/')) {
      const low = inner.toLowerCase();
      const isPpCtx = !ctxRepo || String(ctxRepo).toLowerCase() === 'physproof';
      if (SHARED_ROOT_FILES.has(low) || (isPpCtx && PHYSPROOF_ROOT_FILES.has(low))) {
        return { href: inner, title: `Open ${inner} in Viewer` };
      }
      return null;
    }
    if (KNOWN_ROOT_PREFIX_RE.test(inner)) {
      return { href: inner, title: `Open ${inner} in Viewer` };
    }
  }
  return null;
}

/**
 * Parse TRUST-SCHEMA-v1 Tier-A ratchets (both Markdown table rows and key: op value lines)
 * and verify live reality from /meta.json + /proofs.json vs contract.
 * Returns { isTrustContract, state: 'R2_MATCH'|'R2_AHEAD'|'FALLBACK'|'RAT_FAIL', verdict, provenanceLabel, ratchetCount, checked, breached, summary }.
 */
function parseRatchetVal(raw) {
  const s = String(raw || '').trim();
  if (/^-?\d+$/.test(s)) return Number(s);
  if (s.toLowerCase() === 'true') return true;
  if (s.toLowerCase() === 'false') return false;
  return s;
}

export function evaluateTrustContractHud(content, liveMeta = null, liveProofMap = null, opts = {}) {
  const text = String(content || '');
  const repo = String(opts.repo || 'physproof').toLowerCase();
  const ref = String(opts.ref || 'main');
  const mRat = text.match(/<!--\s*BEGIN TRUST-RATCHETS\s*-->([\s\S]*?)<!--\s*END TRUST-RATCHETS\s*-->/);
  const mPins = text.match(/<!--\s*BEGIN TRUST-PINS\s*-->([\s\S]*?)<!--\s*END TRUST-PINS\s*-->/);
  const ratchets = [];
  if (mRat) {
    for (const rawLine of mRat[1].split('\n')) {
      const ln = rawLine.trim();
      if (!ln || /^\|[\s:|-]+\|$/.test(ln)) continue;
      // 3-column TRUST-SCHEMA-v1 Markdown table: | `key` | `==` | `0` | ... |
      const mTbl3 = ln.match(/^\|\s*`?([a-z0-9_]+)`?\s*\|\s*`?(==|<=|>=|<)`?\s*\|\s*`?([^`|]+?)`?\s*\|/i);
      if (mTbl3) {
        ratchets.push({ key: mTbl3[1].toLowerCase(), op: mTbl3[2], limit: parseRatchetVal(mTbl3[3]) });
        continue;
      }
      // 2-column Markdown table: | `key` | `== 0` | ... |
      const mTbl2 = ln.match(/^\|\s*`?([a-z0-9_]+)`?\s*\|\s*`?(==|<=|>=|<)\s*([^`|]+?)`?\s*\|/i);
      if (mTbl2) {
        ratchets.push({ key: mTbl2[1].toLowerCase(), op: mTbl2[2], limit: parseRatchetVal(mTbl2[3]) });
        continue;
      }
      // Key-value line: key: == 0
      const mKv = ln.match(/^([a-z0-9_]+)\s*:\s*(==|<=|>=|<)\s*([^\s#]+)\s*$/i);
      if (mKv) ratchets.push({ key: mKv[1].toLowerCase(), op: mKv[2], limit: parseRatchetVal(mKv[3]) });
    }
  }
  let pinnedSha = '';
  if (mPins) {
    const mShaTbl = mPins[1].match(/\|\s*`?(?:pinned_sha|archival_commit_sha)`?\s*\|\s*`?([0-9a-f]{7,40})`?\s*\|/i);
    const mShaKv = mPins[1].match(/(?:pinned_sha|archival_commit_sha)\s*:\s*([0-9a-f]{7,40})/i);
    pinnedSha = String(mShaTbl?.[1] || mShaKv?.[1] || '').toLowerCase();
  }

  const tsRoot = liveMeta?.trust_surface || null;
  const tsRepo = tsRoot?.[repo] && typeof tsRoot[repo] === 'object' ? tsRoot[repo] : tsRoot;
  const tcRepo = liveMeta?.trust_contracts?.repos?.[repo] || liveMeta?.trust_contracts?.[repo] || null;
  const hasLiveR2 = Boolean(liveMeta && (tsRoot || tcRepo || (liveProofMap && liveProofMap.size > 0)));
  const liveSha =
    String(
      (repo === 'physproof' ? liveMeta?.head_sha : '') ||
      tcRepo?.live_actuals?.archival_commit_sha ||
      tcRepo?.contract_pins?.pinned_sha ||
      tcRepo?.contract_pins?.archival_commit_sha ||
      tcRepo?.pins?.pinned_sha ||
      tcRepo?.pinned_sha ||
      liveMeta?.head_sha ||
      ref ||
      ''
    ).slice(0, 7) || 'head';

  // Build observed reality map from live /meta.json (trust_contracts.repos[repo].live_actuals + trust_surface) + /proofs.json
  const observed = {};
  if (tcRepo?.live_actuals && typeof tcRepo.live_actuals === 'object') {
    for (const [k, rawVal] of Object.entries(tcRepo.live_actuals)) {
      observed[k.toLowerCase()] = typeof rawVal === 'string' ? parseRatchetVal(rawVal) : rawVal;
    }
  }
  const pinMap = tcRepo?.contract_pins || tcRepo?.pins || null;
  if (pinMap && typeof pinMap === 'object') {
    for (const [k, rawVal] of Object.entries(pinMap)) {
      const kl = k.toLowerCase();
      if (observed[kl] !== undefined) continue;
      observed[kl] = typeof rawVal === 'string' ? parseRatchetVal(rawVal) : rawVal;
    }
  }
  if (tsRepo && typeof tsRepo === 'object') {
    const esc = typeof tsRepo.forbidden_total === 'number' ? tsRepo.forbidden_total : tsRepo.escape_hatches;
    if (typeof esc === 'number') {
      observed.forbidden_escape_hatches = esc;
    }
    if (typeof tsRepo.bv_decide === 'number') {
      observed.bv_decide_total = tsRepo.bv_decide;
    }
    const nd = typeof tsRepo.native_decide_hits === 'number' ? tsRepo.native_decide_hits : tsRepo.native_decide;
    if (typeof nd === 'number') {
      observed.native_decide_ceiling = nd;
    }
    const uph = typeof tsRepo.unused_physics_hyp === 'number' ? tsRepo.unused_physics_hyp : tsRepo.unused_phys_hyp;
    if (typeof uph === 'number') {
      observed.unused_physics_hyp = uph;
    }
  }
  const proofEntries = Array.isArray(liveProofMap?.all)
    ? liveProofMap.all
    : (liveProofMap instanceof Map ? [...liveProofMap.entries()].map(([k, p]) => ({ ...(p || {}), key: p?.key || k })) : []);
  if (proofEntries.length > 0) {
    observed.verified_closures = proofEntries.length;
    let sysCnt = 0;
    for (const p of proofEntries) {
      const k = String(p?.key || '');
      if (k.startsWith('cmos0_') || k.startsWith('leanos_') || k.startsWith('soc_') || k.startsWith('system_')) sysCnt++;
    }
    if (sysCnt > 0) {
      observed.system_closures = sysCnt;
    }
  }

  const breached = [];
  let checked = 0;
  for (const r of ratchets) {
    if (observed[r.key] === undefined) continue;
    checked++;
    const obs = observed[r.key];
    const ok =
      r.op === '==' ? String(obs) === String(r.limit) :
      r.op === '<=' ? Number(obs) <= Number(r.limit) :
      r.op === '<' ? Number(obs) < Number(r.limit) :
      Number(obs) >= Number(r.limit);
    if (!ok) breached.push({ ...r, observed: obs });
  }

  const isAhead = Boolean(
    hasLiveR2 &&
    pinnedSha &&
    liveSha &&
    liveSha.length >= 7 &&
    pinnedSha.slice(0, 7) !== liveSha.slice(0, 7) &&
    repo === 'physproof'
  );
  let state = 'FALLBACK';
  if (breached.length > 0) state = 'RAT_FAIL';
  else if (!hasLiveR2) state = 'FALLBACK';
  else if (isAhead) state = 'R2_AHEAD';
  else state = 'R2_MATCH';

  const verdict =
    state === 'RAT_FAIL' ? 'RATCHET BREACH' :
    checked === 0 ? 'NOT CHECKED' :
    checked < ratchets.length ? `${checked} OF ${ratchets.length} LIMITS CHECKED` : 'CONTRACT VERIFIED';
  const provenanceLabel = hasLiveR2
    ? `SOURCE: LIVE R2 @ ${liveSha}`
    : `SOURCE: STATIC FALLBACK @ ${pinnedSha ? pinnedSha.slice(0, 7) : String(ref).slice(0, 7)}`;

  const summary = state === 'RAT_FAIL'
    ? `${breached.length} breach (${breached.map((b) => `${b.key}=${b.observed} vs ${b.op}${b.limit}`).join(', ')})`
    : `${ratchets.length} Tier-A ratchets (${checked > 0 ? `${checked}/${ratchets.length} live` : 'schema pinned'})${isAhead ? ` · R2 ahead of pin ${pinnedSha.slice(0, 7)}` : ''}`;

  return {
    isTrustContract: Boolean(mRat || mPins),
    state,
    verdict,
    provenanceLabel,
    ratchetCount: ratchets.length,
    checked,
    breached,
    summary,
  };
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

function appendProseText(parent, text, opts, ambBlock) {
  const s = String(text || '');
  if (!s) return;
  const amb = opts.ambientState;
  const appendPlainSeg = (seg, baseOffset) => {
    if (!seg) return;
    if (
      opts.trustGuideActive &&
      ambBlock &&
      ambBlock.count < AMBIENT_CONCEPT_LIMITS.maxPerBlock &&
      seg.length >= 4
    ) {
      const budget = AMBIENT_CONCEPT_LIMITS.maxPerBlock - ambBlock.count;
      const ideas = matchTrustProseIdeas(seg, budget, {
        minGap: AMBIENT_CONCEPT_LIMITS.minGapChars,
        excludeIds: opts.trustIdeaSeen,
      });
      let p0 = 0;
      for (const h of ideas) {
        const absStart = baseOffset + h.start;
        if (absStart - ambBlock.lastLinkEnd < AMBIENT_CONCEPT_LIMITS.minGapChars) continue;
        if (opts.trustIdeaSeen?.has(h.id)) continue;
        if (ambBlock.count >= AMBIENT_CONCEPT_LIMITS.maxPerBlock) break;
        if (h.start > p0) appendHighlightedText(parent, seg.slice(p0, h.start), opts.qLow);
        const sp = document.createElement('span');
        sp.className = 'lv-trust-idea';
        sp.tabIndex = 0;
        sp.dataset.tip = h.tip.body;
        sp.dataset.tipTitle = h.tip.title;
        sp.dataset.tipTag = h.tip.tag;
        sp.dataset.tipTone = h.tip.tone;
        appendHighlightedText(sp, h.text, opts.qLow);
        parent.appendChild(sp);
        opts.trustIdeaSeen?.add(h.id);
        ambBlock.count++;
        ambBlock.lastLinkEnd = baseOffset + h.end;
        p0 = h.end;
      }
      if (p0 < seg.length) appendHighlightedText(parent, seg.slice(p0), opts.qLow);
      return;
    }
    appendHighlightedText(parent, seg, opts.qLow);
  };

  const allow = Boolean(
    amb &&
    amb.enabled &&
    ambBlock &&
    amb.docCount < AMBIENT_CONCEPT_LIMITS.maxPerDoc &&
    ambBlock.count < AMBIENT_CONCEPT_LIMITS.maxPerBlock &&
    s.length >= AMBIENT_CONCEPT_LIMITS.minLen &&
    opts.onNavigateLink
  );
  if (!allow) {
    appendPlainSeg(s, ambBlock ? ambBlock.offset : 0);
    if (ambBlock) ambBlock.offset += s.length;
    return;
  }
  const remainingBlock = AMBIENT_CONCEPT_LIMITS.maxPerBlock - ambBlock.count;
  const remainingDoc = AMBIENT_CONCEPT_LIMITS.maxPerDoc - amb.docCount;
  const budget = Math.min(remainingBlock, remainingDoc);
  const hits = matchGlossaryTermsInText(s, budget, {
    minLen: AMBIENT_CONCEPT_LIMITS.minLen,
    minGap: AMBIENT_CONCEPT_LIMITS.minGapChars,
    excludeIds: amb.sectionSeen,
  });
  let pos = 0;
  for (const h of hits) {
    const absStart = ambBlock.offset + h.start;
    if (absStart - ambBlock.lastLinkEnd < AMBIENT_CONCEPT_LIMITS.minGapChars) continue;
    if (amb.sectionSeen.has(h.entry.id)) continue;
    if (ambBlock.count >= AMBIENT_CONCEPT_LIMITS.maxPerBlock || amb.docCount >= AMBIENT_CONCEPT_LIMITS.maxPerDoc) break;
    if (h.start > pos) appendPlainSeg(s.slice(pos, h.start), ambBlock.offset + pos);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lv-md-concept';
    btn.dataset.glossaryTerm = h.entry.id;
    btn.dataset.tipKey = 'lv.md.concept';
    btn.dataset.tipLive = h.entry.term;
    appendHighlightedText(btn, h.text, opts.qLow);
    btn.addEventListener('click', (ev) => {
      if (opts.onNavigateLink(`#glossary/${h.entry.id}`, ev) === true) ev.preventDefault();
    });
    parent.appendChild(btn);
    amb.sectionSeen.add(h.entry.id);
    ambBlock.count++;
    amb.docCount++;
    ambBlock.lastLinkEnd = ambBlock.offset + h.end;
    pos = h.end;
  }
  if (pos < s.length) appendPlainSeg(s.slice(pos), ambBlock.offset + pos);
  ambBlock.offset += s.length;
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
  return { raw, lines, headings, codeBlocks, tables, words, readMins };
}

const INLINE_MD_RE = /(`+[^`]+?`+|\$\$[^$\n]+?\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\*\*\*([^*\n]+?)\*\*\*|\*\*([^*\n]+?)\*\*|__([^_\n]+?)__|~~([^~\n]+?)~~|\*(?!\s)([^*\n]+?)(?<!\s)\*|(?<![A-Za-z0-9])_(?!\s)([^_\n]+?)(?<!\s)_(?![A-Za-z0-9])|https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g;
const INLINE_FAST_META_RE = /[`$*_\[\]~]|https?:\/\//i;

function renderInline(text, opts, ambBlock = null) {
  const { renderLatexNodes, qLow, onNavigateLink, ctxRepo = 'physproof' } = opts;
  const frag = document.createDocumentFragment();
  const s = String(text || '');
  if (!s) return frag;
  if (!INLINE_FAST_META_RE.test(s)) {
    appendProseText(frag, s, opts, ambBlock);
    return frag;
  }

  // Tokenize inline markdown + LaTeX safely in one pass (re-entrant matchAll, zero innerHTML)
  let last = 0;

  for (const m of s.matchAll(INLINE_MD_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) appendProseText(frag, s.slice(last, idx), opts, ambBlock);
    const tok = m[0];

    if (tok.startsWith('`')) {
      const inner = tok.replace(/^`+/, '').replace(/`+$/, '');
      const ident = onNavigateLink ? classifyBacktickIdentifier(inner, ctxRepo) : null;
      if (ident) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lv-md-code-inline is-link';
        btn.dataset.tipKey = 'lv.md.code_link';
        btn.dataset.tipLive = ident.title;
        appendHighlightedText(btn, inner, qLow);
        btn.addEventListener('click', (ev) => {
          if (onNavigateLink(ident.href, ev) === true) ev.preventDefault();
        });
        frag.appendChild(btn);
      } else {
        const code = document.createElement('code');
        code.className = 'lv-md-code-inline';
        appendHighlightedText(code, inner, qLow);
        frag.appendChild(code);
      }
      if (ambBlock) ambBlock.offset += tok.length;
    } else if (tok.startsWith('$$') && tok.endsWith('$$')) {
      const math = document.createElement('span');
      math.className = 'lv-math-inline';
      math.appendChild(renderLatexNodes(tok.slice(2, -2).trim()));
      frag.appendChild(math);
      if (ambBlock) ambBlock.offset += tok.length;
    } else if (tok.startsWith('$') && tok.endsWith('$')) {
      const math = document.createElement('span');
      math.className = 'lv-math-inline';
      math.appendChild(renderLatexNodes(tok.slice(1, -1).trim()));
      frag.appendChild(math);
      if (ambBlock) ambBlock.offset += tok.length;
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
      if (ambBlock) ambBlock.offset += tok.length;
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
        // Strictly 0 ambient links inside <a>
        a.appendChild(renderInline(label, opts, null));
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
      if (ambBlock) ambBlock.offset += tok.length;
    } else if (m[6] !== undefined) {
      const st = document.createElement('strong');
      const em = document.createElement('em');
      em.appendChild(renderInline(m[6], opts, ambBlock));
      st.appendChild(em);
      frag.appendChild(st);
    } else if (m[7] !== undefined || m[8] !== undefined) {
      const st = document.createElement('strong');
      st.appendChild(renderInline(m[7] ?? m[8], opts, ambBlock));
      frag.appendChild(st);
    } else if (m[9] !== undefined) {
      const del = document.createElement('del');
      del.appendChild(renderInline(m[9], opts, ambBlock));
      frag.appendChild(del);
    } else if (m[10] !== undefined || m[11] !== undefined) {
      const em = document.createElement('em');
      em.appendChild(renderInline(m[10] ?? m[11], opts, ambBlock));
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
      if (ambBlock) ambBlock.offset += tok.length;
    } else {
      appendProseText(frag, tok, opts, ambBlock);
    }
    last = idx + tok.length;
  }

  if (last < s.length) appendProseText(frag, s.slice(last), opts, ambBlock);
  return frag;
}

const RE_FENCE_START = /^\s*(`{3,}|~{3,})\s*([A-Za-z0-9_.+-]*)/;
const RE_MATH_START = /^\s*\$\$/;
const RE_ATX_HEADING = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const RE_HR_LINE = /^\s*(?:---+|\*\*\*+|___+)\s*$/;
const RE_QUOTE_LINE = /^\s*>\s?/;
const RE_LIST_LINE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;

function isBlockStart(lines, idx) {
  const line = lines[idx];
  if (line === undefined) return true;
  const trimmed = line.trimStart();
  if (!trimmed) return true;
  const c0 = trimmed.charCodeAt(0);
  // Fast path: plain ASCII letters can only start a GFM table if they contain '|'
  if ((c0 >= 65 && c0 <= 90) || (c0 >= 97 && c0 <= 122)) {
    return trimmed.includes('|') && idx + 1 < lines.length && isTableDivider(lines[idx + 1]);
  }
  if (c0 === 60 && trimmed.startsWith('<!--')) return true;
  if ((c0 === 96 || c0 === 126) && RE_FENCE_START.test(trimmed)) return true;
  if (c0 === 36 && /^\$\$\s*$/.test(trimmed)) return true;
  if (c0 === 35 && RE_ATX_HEADING.test(line)) return true;
  if (c0 === 62 && RE_QUOTE_LINE.test(line)) return true;
  if ((c0 === 45 || c0 === 42 || c0 === 95) && RE_HR_LINE.test(trimmed)) return true;
  if ((c0 === 45 || c0 === 42 || c0 === 43 || (c0 >= 48 && c0 <= 57)) && RE_LIST_LINE.test(line)) return true;
  if (line.includes('|') && idx + 1 < lines.length && isTableDivider(lines[idx + 1])) return true;
  return false;
}

function buildBlocks(lines, startLineOffset, headingByLine, opts) {
  const { renderLatexNodes, highlightLeanLine, qLow, ambientState } = opts;
  const frag = document.createDocumentFragment();
  let i = 0;
  /** Goes on after `mark` in the current line. Text that follows it there is read as a line of its own. */
  const skipPast = (mark) => {
    const rest = i < lines.length ? lines[i].slice(lines[i].indexOf(mark) + mark.length).trim() : '';
    if (!rest) { i++; return; }
    lines = lines.slice();
    lines[i] = rest;
  };

  while (i < lines.length) {
    const line = lines[i];
    const lineNo = startLineOffset + i + 1;

    const trimmed = line.trimStart();
    if (!trimmed) { i++; continue; }
    const c0 = trimmed.charCodeAt(0);

    // 0. HTML comment blocks (e.g., TRUST-SCHEMA-v1 BEGIN/END markers) — omit silently from visual prose
    if (c0 === 60 && trimmed.startsWith('<!--')) {
      while (i < lines.length && !lines[i].includes('-->')) i++;
      skipPast('-->');
      continue;
    }

    // 1. Fenced code block (``` or ~~~) — strictly 0 ambient links
    const fenceM = (c0 === 96 || c0 === 126) ? RE_FENCE_START.exec(line) : null;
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
      langSp.dataset.tipKey = 'lv.md.lang';
      langSp.textContent = lang ? lang.toUpperCase() : 'CODE';
      const cpBtn = document.createElement('button');
      cpBtn.type = 'button';
      cpBtn.className = 'btn btn-xs';
      cpBtn.dataset.tipKey = 'lv.md.copy_code';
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

    // 2. Display LaTeX math block ($$ ... $$) — strictly 0 ambient links
    // A line that closes its own $$ and goes on with words is a paragraph with inline math.
    const closed = c0 === 36 ? trimmed.trimEnd().indexOf('$$', 2) : -1;
    if (c0 === 36 && RE_MATH_START.test(line) && (closed < 0 || (closed > 2 && closed + 2 === trimmed.trimEnd().length))) {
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
            skipPast('$$');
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

    // 3. ATX Heading (# .. ######) — strictly 0 ambient links; H2 resets sectionSeen
    const hm = c0 === 35 ? RE_ATX_HEADING.exec(line) : null;
    if (hm) {
      const level = hm[1].length;
      if (level <= 2 && ambientState) ambientState.sectionSeen.clear();
      if (level <= 2 && opts.trustIdeaSeen) opts.trustIdeaSeen.clear();
      const meta = headingByLine?.get(lineNo);
      const h = document.createElement(`h${level}`);
      h.className = `lv-md-h lv-md-h${level}`;
      h.dataset.line = String(lineNo);
      if (meta?.slug) h.dataset.slug = meta.slug;
      h.appendChild(renderInline(hm[2], opts, null));
      frag.appendChild(h);
      i++;
      continue;
    }

    // 4. Horizontal rule
    if ((c0 === 45 || c0 === 42 || c0 === 95) && RE_HR_LINE.test(trimmed)) {
      const hr = document.createElement('hr');
      hr.className = 'lv-md-hr';
      hr.dataset.line = String(lineNo);
      frag.appendChild(hr);
      i++;
      continue;
    }

    // 5. GFM Table — strictly 0 ambient links inside <table>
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
        th.appendChild(renderInline(headers[c], opts, null));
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
          td.appendChild(renderInline(br.cells[c] || '', opts, null));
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
    if (c0 === 62 && RE_QUOTE_LINE.test(line)) {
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
        hdr.dataset.tipKey = 'lv.md.alert';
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

    // 7. Unordered / Ordered Lists (ambient linking capped <= 2 per <li>)
    const listM = (c0 === 45 || c0 === 42 || c0 === 43 || (c0 >= 48 && c0 <= 57)) ? RE_LIST_LINE.exec(line) : null;
    if (listM) {
      const startLn = lineNo;
      const isOrdered = /^\d/.test(listM[2]);
      const baseIndent = listM[1].length;
      const listEl = document.createElement(isOrdered ? 'ol' : 'ul');
      listEl.className = 'lv-md-list';
      listEl.dataset.line = String(startLn);
      const firstNo = parseInt(listM[2], 10);
      if (isOrdered && firstNo !== 1) listEl.setAttribute('start', String(firstNo));

      while (i < lines.length) {
        // Blank lines between two items do not end the list.
        let at = i;
        while (at < lines.length && !lines[at].trim()) at++;
        if (at === lines.length) break;
        const cur = lines[at];
        const curLn = startLineOffset + at + 1;
        const m = cur.match(/^(\s*)([-*+]|\d+[.)])\s+(.*)$/);
        if (!m) break;
        const curOrd = /^\d/.test(m[2]);
        const ind = m[1].length;
        if (ind < baseIndent || (ind === baseIndent && curOrd !== isOrdered)) break;
        i = at;

        if (ind > baseIndent && listEl.lastElementChild) {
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
        while (i < lines.length && lines[i].trim() && !isBlockStart(lines, i)) {
          itemText += ' ' + lines[i].trim();
          i++;
        }
        const ambBlock = { count: 0, offset: 0, lastLinkEnd: -1e9 };
        const taskM = itemText.match(/^\[([ xX])\]\s+(.*)$/);
        if (taskM) {
          li.className = 'lv-md-task';
          const box = document.createElement('span');
          box.className = `lv-md-chk ${taskM[1].toLowerCase() === 'x' ? 'is-done' : ''}`.trim();
          box.textContent = taskM[1].toLowerCase() === 'x' ? '✓' : '·';
          li.append(box, renderInline(taskM[2], opts, ambBlock));
        } else {
          li.appendChild(renderInline(itemText, opts, ambBlock));
        }
        listEl.appendChild(li);
      }
      frag.appendChild(listEl);
      continue;
    }

    // 8. Paragraph (ambient linking capped <= 2 per <p>)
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
    const ambBlock = { count: 0, offset: 0, lastLinkEnd: -1e9 };
    p.appendChild(renderInline(pLines.join(' '), opts, ambBlock));
    frag.appendChild(p);
  }

  return frag;
}

export function renderMarkdownDocument(analysis, opts = {}) {
  const conceptsMode = opts.conceptsMode === 'off' ? 'off' : 'subtle';
  const isTrustDoc = /(?:^|\/)TRUST\.md$/i.test(String(opts.relPath || ''));
  const trustGuideMode = opts.trustGuideMode === 'off' ? 'off' : 'on';
  const trustGuideActive = isTrustDoc && trustGuideMode !== 'off';
  const ambientState = {
    enabled: conceptsMode !== 'off',
    docCount: 0,
    sectionSeen: new Set(),
  };
  const renderOpts = {
    ...opts,
    ctxRepo: opts.repo || 'physproof',
    ambientState,
    trustGuideActive,
    trustIdeaSeen: trustGuideActive ? new Set() : null,
  };

  const sanctuary = document.createElement('div');
  sanctuary.className = 'lv-md-sanctuary';
  if (isTrustDoc) sanctuary.dataset.trustGuide = trustGuideMode;

  // 1. 32px 1-line Doc Metadata Header + optional PLAIN GUIDE toggle (TRUST.md) + CONCEPTS: SUBTLE | OFF toggle
  const metaStrip = document.createElement('div');
  metaStrip.className = 'lv-md-meta-strip';
  const metaL = document.createElement('span');
  metaL.className = 'lv-md-meta-info';
  metaL.dataset.tipKey = 'lv.md.meta';
  const repoLbl = opts.repoLabel || opts.repo || 'physproof';
  const pathLbl = opts.relPath || 'document.md';
  metaL.textContent = `${repoLbl}/${pathLbl} · ~${analysis?.readMins || 1}m · ${(analysis?.words || 0).toLocaleString()}w`;

  const metaActs = document.createElement('span');
  metaActs.className = 'lv-md-meta-acts';

  if (isTrustDoc) {
    const guideBtn = document.createElement('button');
    guideBtn.type = 'button';
    guideBtn.className = `lv-md-concept-toggle lv-trust-guide-toggle${trustGuideMode === 'off' ? ' is-off' : ''}`;
    guideBtn.textContent = `PLAIN GUIDE: ${trustGuideMode === 'off' ? 'OFF' : 'ON'}`;
    guideBtn.dataset.tip = TRUST_HUD_TIPS.guide_toggle.body;
    guideBtn.dataset.tipTitle = TRUST_HUD_TIPS.guide_toggle.title;
    guideBtn.dataset.tipTag = TRUST_HUD_TIPS.guide_toggle.tag;
    guideBtn.dataset.tipTone = TRUST_HUD_TIPS.guide_toggle.tone;
    guideBtn.setAttribute('aria-pressed', trustGuideMode !== 'off' ? 'true' : 'false');
    if (typeof opts.onToggleTrustGuide === 'function') {
      guideBtn.addEventListener('click', () => opts.onToggleTrustGuide(trustGuideMode === 'off' ? 'on' : 'off'));
    }
    metaActs.appendChild(guideBtn);
  }

  const conceptBtn = document.createElement('button');
  conceptBtn.type = 'button';
  conceptBtn.className = `lv-md-concept-toggle${conceptsMode === 'off' ? ' is-off' : ''}`;
  conceptBtn.textContent = `CONCEPTS: ${conceptsMode === 'off' ? 'OFF' : 'SUBTLE'}`;
  conceptBtn.dataset.tipKey = 'lv.md.concepts_toggle';
  conceptBtn.setAttribute('aria-pressed', conceptsMode !== 'off' ? 'true' : 'false');
  if (typeof opts.onToggleConcepts === 'function') {
    conceptBtn.addEventListener('click', () => opts.onToggleConcepts(conceptsMode === 'off' ? 'subtle' : 'off'));
  }
  metaActs.appendChild(conceptBtn);
  metaStrip.append(metaL, metaActs);
  sanctuary.appendChild(metaStrip);

  // 2. 32px Self-Verifying TRUST.md "Contract vs Reality" HUD (0 Hz static, provenance-badged)
  let hudEl = null;
  if (isTrustDoc && analysis?.raw) {
    const hud = evaluateTrustContractHud(analysis.raw, opts.liveMeta || null, opts.liveProofMap || null, {
      repo: opts.repo || 'physproof',
      ref: opts.ref || 'main',
    });
    if (hud.isTrustContract) {
      hudEl = document.createElement('div');
      const stateCls =
        hud.state === 'RAT_FAIL' ? 'is-breach' :
        hud.state === 'R2_AHEAD' ? 'is-ahead' :
        hud.state === 'FALLBACK' || hud.checked < hud.ratchetCount ? 'is-fallback' : 'is-verified';
      hudEl.className = `lv-trust-hud ${stateCls}`;
      hudEl.dataset.trustState = hud.state;

      const vBadge = document.createElement('span');
      vBadge.className = 'lv-trust-verdict';
      vBadge.textContent = hud.verdict;

      const sumEl = document.createElement('span');
      sumEl.className = 'lv-trust-summary';
      sumEl.textContent = hud.summary;

      const provEl = document.createElement('span');
      provEl.className = 'lv-trust-prov';
      provEl.textContent = hud.provenanceLabel;

      hudEl.append(vBadge, sumEl, provEl);
      sanctuary.appendChild(hudEl);
    }
  }

  // 3. Body grid: 72ch #000000 reading column + optional 220px passive scrollspy TOC (>=4 H2-H3, CSS >=1280px, CLS==0)
  const layout = document.createElement('div');
  layout.className = 'lv-md-layout';

  const article = document.createElement('article');
  article.className = 'lv-md-doc';
  const headingByLine = new Map((analysis?.headings || []).map((h) => [h.line, h]));
  article.appendChild(buildBlocks(analysis?.lines || [], 0, headingByLine, renderOpts));
  if (trustGuideActive) {
    annotateTrustDocument(article, hudEl, { lookupGlossaryTip: opts.lookupGlossaryTip || null });
  } else if (hudEl) {
    annotateTrustDocument(null, hudEl, { lookupGlossaryTip: opts.lookupGlossaryTip || null });
  }
  layout.appendChild(article);

  const tocHeadings = (analysis?.headings || []).filter((h) => h.level === 2 || h.level === 3);
  if (tocHeadings.length >= 4) {
    layout.classList.add('has-toc');
    const toc = document.createElement('nav');
    toc.className = 'lv-md-toc';
    toc.setAttribute('aria-label', 'Document sections');
    const tocHdr = document.createElement('div');
    tocHdr.className = 'lv-md-toc-hdr';
    tocHdr.dataset.tipKey = 'lv.md.toc';
    tocHdr.textContent = `SECTIONS (${tocHeadings.length})`;
    toc.appendChild(tocHdr);

    const tocList = document.createElement('div');
    tocList.className = 'lv-md-toc-list';
    for (const h of tocHeadings) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `lv-md-toc-item is-h${h.level}`;
      btn.dataset.tocLine = String(h.line);
      btn.dataset.tocSlug = h.slug;
      btn.dataset.tipKey = 'lv.md.toc_item';
      btn.textContent = h.text;
      btn.addEventListener('click', () => {
        if (typeof opts.onJumpHeading === 'function') opts.onJumpHeading(h.line);
        else opts.onNavigateLink?.(`#${h.slug}`);
      });
      tocList.appendChild(btn);
    }
    toc.appendChild(tocList);
    layout.appendChild(toc);
  }

  sanctuary.appendChild(layout);
  return sanctuary;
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
