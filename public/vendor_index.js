// PhysProof Live — Lazy Audited Vendor Corpus Index (/vendor.bin PPL3 sidecar)
// Loaded strictly on demand when the user toggles +VENDOR, selects a vendor area,
// or searches OAI.* / is:vendor (+0 B cold boot on physproof.bin & app.js).

const { osaLe } = await import(`./search_concepts.js${new URL(import.meta.url).search}`);

const FLAG_PURE = 1, FLAG_SORRY = 2, FLAG_AXIOM = 4, FLAG_VENDOR = 8, FLAG_TRANS_PURE = 16, FLAG_TRANS_TAINT = 32;
const FLAG_GUARDED = 64, FLAG_ND = 128, FLAG_PILLAR = 256, FLAG_SCOPED = 512, FLAG_PERM_GAP = 1024, FLAG_UNSAFE = 2048;

const decoder = new TextDecoder('utf-8');

// The same steps as fmtAge in app.js: both kinds of rows stand in one table.
function fmtAge(days) {
  if (days <= 0) return '0d';
  if (days < 30) return `${days}d`;
  if (days < 365) return `${Math.floor(days / 30)}mo`;
  return `${Math.floor(days / 365)}y`;
}

function fmtCompactNum(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}

// Must understand `is:`, `scope:` and `depth:` like parse_and_search_v4 in crates/physproof-wasm: the hits of both are merged.
function parseQuery(raw) {
  let req = 0, forb = 0, liveOnly = false, minDepth = 0, maxDepth = 255, minLoc = 0, minThm = 0;
  const terms = [];
  for (const tok of String(raw || '').trim().split(/\s+/)) {
    if (!tok) continue;
    const low = tok.toLowerCase();
    const neg = low.startsWith('-');
    const body = neg ? low.slice(1) : low;
    if (body.startsWith('is:')) {
      const k = body.slice(3);
      const map = {
        pure: FLAG_TRANS_PURE, 'trans-pure': FLAG_TRANS_PURE, local: FLAG_PURE, 'local-pure': FLAG_PURE, tp: FLAG_TRANS_PURE, transpure: FLAG_TRANS_PURE,
        tainted: FLAG_TRANS_TAINT, sorry: FLAG_SORRY, axiom: FLAG_AXIOM,
        vendor: FLAG_VENDOR, guarded: FLAG_GUARDED, guard: FLAG_GUARDED,
        nd: FLAG_ND, native_decide: FLAG_ND, pillar: FLAG_PILLAR, tag: FLAG_PILLAR,
        scoped: FLAG_SCOPED, scope: FLAG_SCOPED, gap: FLAG_PERM_GAP, perm: FLAG_PERM_GAP, unsafe: FLAG_UNSAFE,
      };
      if (k === 'live' || k === 'built' || k === 'colab') { if (!neg) liveOnly = true; continue; }
      const bit = map[k];
      if (bit) { if (neg) forb |= bit; else req |= bit; continue; }
    } else if (/^depth:(?:[<>]|\d+$)/.test(low)) {
      const [, op, num] = /^depth:([<>]=?)?(.*)$/.exec(low);
      const v = /^\d+$/.test(num) ? Number(num) : -1;
      if (v < 0) continue;
      if (op === '>=') minDepth = Math.max(minDepth, v);
      else if (op === '>') minDepth = Math.max(minDepth, v + 1);
      else if (op === '<=') maxDepth = Math.min(maxDepth, v);
      else if (op === '<') maxDepth = Math.min(maxDepth, Math.max(0, v - 1));
      else { minDepth = v; maxDepth = v; }
      continue;
    } else if (body.startsWith('loc:>')) {
      const v = parseInt(body.slice(5), 10);
      if (Number.isFinite(v)) { minLoc = v; continue; }
    } else if (body.startsWith('thm:>')) {
      const v = parseInt(body.slice(5), 10);
      if (Number.isFinite(v)) { minThm = v; continue; }
    } else if (body.startsWith('scope:')) {
      // Vendor sidecar rows do not carry HeadlineScopeLedger grades
      if (!neg) req |= FLAG_SCOPED;
      continue;
    }
    terms.push(low);
  }
  return { req, forb, liveOnly, minDepth, maxDepth, minLoc, minThm, terms };
}

function vendorSourceInfo(modPath, areaName, sha) {
  const rel = `${modPath.replace(/\./g, '/')}.lean`;
  if (areaName === 'lake/TauCeti' || modPath.startsWith('TauCeti.')) {
    return {
      repo: 'tauceti',
      relPath: rel,
      url: `https://github.com/TauCetiProject/TauCeti/blob/v4.37.0/${rel}`,
    };
  }
  if (areaName === 'lake/Mathlib' || modPath.startsWith('Mathlib.')) {
    return {
      repo: 'mathlib4',
      relPath: rel,
      url: `https://github.com/leanprover-community/mathlib4/blob/v4.37.0/${rel}`,
    };
  }
  const relPath = /^OAI\.NumberTheory\.PiExponent(?:\.|$)/.test(modPath)
    ? `vendor/openai-pi-exponent/${rel}`
    : modPath.startsWith('OAI.')
      ? `vendor/openai-${modPath.startsWith('OAI.MathematicalPhysics.VacuumCollapse.') ? 'cosmic-censorship' : 'math'}/${rel}`
      : modPath.startsWith('EllipticPdes.')
        ? `vendor/elliptic-pde/${rel}`
        : /^vendor\/(?:os-reconstruction|gaussian-field)$/.test(areaName)
          ? `${areaName}/${rel}`
          : rel;
  return {
    repo: 'physproof',
    relPath,
    url: `https://github.com/mischa-thisness/PhysProof/blob/${sha}/${relPath}`,
  };
}

function matchesVendorTerms(hay, terms, fuzzy = false) {
  for (let t = 0; t < terms.length; t++) {
    const alts = terms[t].split('|');
    let ok = false;
    for (let j = 0; j < alts.length; j++) {
      const sub = alts[j];
      if (!sub) continue;
      if (hay.includes(sub)) { ok = true; break; }
      if (fuzzy && sub.length >= 4) {
        const maxD = sub.length >= 7 ? 2 : 1;
        const words = hay.match(/[a-z0-9]{3,}/g);
        if (words) {
          for (let w = 0; w < words.length; w++) {
            const wd = words[w];
            if (wd.length > sub.length + maxD && sub.length >= 5) {
              if (osaLe(sub, wd.slice(0, sub.length), 1) || osaLe(sub, wd.slice(0, sub.length + 1), 1)) { ok = true; break; }
            } else if (osaLe(sub, wd, maxD)) { ok = true; break; }
          }
        }
        if (ok) break;
      }
    }
    if (!ok) return false;
  }
  return true;
}

export async function loadVendorIndex({ assetUrl, getHeadSha }) {
  const res = await fetch(assetUrl('/vendor.bin'));
  if (!res.ok) throw new Error(`vendor.bin HTTP ${res.status}`);
  const buf = await res.arrayBuffer();
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  if (buf.byteLength < 64 || decoder.decode(u8.subarray(0, 4)) !== 'PPL3') {
    throw new Error('Invalid vendor.bin PPL3 header');
  }

  const count = dv.getUint32(8, true);
  const areaCount = dv.getUint32(12, true);
  const totalLoc = dv.getUint32(16, true);
  const totalDecls = dv.getUint32(20, true);
  const totalSorrys = dv.getUint32(24, true);
  const totalAxioms = dv.getUint32(28, true);
  const totalTheorems = dv.getUint32(60, true);
  const areasOff = dv.getUint32(40, true);
  const recBase = dv.getUint32(44, true);
  const strBase = dv.getUint32(48, true);
  const strLen = dv.getUint32(52, true);

  const areas = [];
  const areaNameById = new Map();
  for (let i = 0; i < areaCount; i++) {
    const o = areasOff + i * 12;
    const sOff = dv.getUint32(o, true);
    const sLen = dv.getUint32(o + 4, true);
    const cnt = dv.getUint32(o + 8, true);
    const name = decoder.decode(u8.subarray(strBase + sOff, strBase + sOff + sLen));
    areas.push({ id: i, name, count: cnt });
    areaNameById.set(i, name);
  }

  // Build lowercase per-record search strings & path->index map once (~3 ms for 9,054 rows)
  const searchStrs = new Array(count);
  const pathStrs = new Array(count);
  const pathToIdx = new Map();
  for (let i = 0; i < count; i++) {
    const r = recBase + i * 32;
    const off = dv.getUint32(r, true);
    const plen = dv.getUint16(r + 4, true);
    const tlen = dv.getUint16(r + 22, true);
    const p = decoder.decode(u8.subarray(strBase + off, strBase + off + plen));
    pathStrs[i] = p;
    pathToIdx.set(p, i);
    searchStrs[i] = decoder.decode(u8.subarray(strBase + off, strBase + off + tlen)).toLowerCase();
  }

  const rowCache = new Array(count);
  function rowAt(i) {
    if (i < 0 || i >= count) return null;
    if (rowCache[i]) return rowCache[i];
    const r = recBase + i * 32;
    const off = dv.getUint32(r, true);
    const plen = dv.getUint16(r + 4, true);
    const dlen = dv.getUint16(r + 6, true);
    const loc = dv.getUint32(r + 8, true);
    const decls = dv.getUint16(r + 12, true);
    const areaId = dv.getUint16(r + 14, true);
    const theorems = dv.getUint16(r + 16, true);
    const flags = dv.getUint16(r + 18, true);
    const blast = dv.getUint16(r + 20, true);
    const sorrys = dv.getUint8(r + 24);
    const axioms = dv.getUint8(r + 25);
    const impOut = dv.getUint8(r + 26);
    const impIn = dv.getUint8(r + 27);
    const age = dv.getUint8(r + 28);
    const depth = dv.getUint8(r + 29);
    const commits = dv.getUint8(r + 30);
    const hopNib = dv.getUint8(r + 31) & 0x0f;
    const debtHop = hopNib === 15 ? -1 : hopNib;

    const path = pathStrs[i];
    const desc = dlen
      ? decoder.decode(u8.subarray(strBase + off + plen + 1, strBase + off + plen + 1 + dlen))
      : `Audited vendor Lean 4 module (${theorems} thm, ${decls} decls, ${loc} LOC)`;
    const areaName = areaNameById.get(areaId) || 'vendor/openai-math';
    const isWarnTrust = (flags & (FLAG_UNSAFE | FLAG_ND)) !== 0;
    const statDual = sorrys > 0 && axioms > 0;
    const status = statDual ? `S:${sorrys}·A:${axioms}` : sorrys > 0 ? `SORRY:${sorrys}` : axioms > 0 ? `AXIOM:${axioms}` : 'VENDOR';
    const statClass = sorrys > 0 ? 'c-sorry' : axioms > 0 ? 'c-ax' : '';
    const statIco = sorrys > 0 ? '#ig-sorry' : axioms > 0 ? '#ig-ax' : isWarnTrust ? '#ig-warn' : '#ig-vend';
    const statTrail = !sorrys && !axioms && !isWarnTrust && (flags & FLAG_GUARDED) ? '#ig-guard' : '';
    const statLbl = statDual ? `S:${sorrys}` : sorrys > 0 ? `SORRY ${sorrys}` : axioms > 0 ? `AXIOM ${axioms}` : (flags & FLAG_UNSAFE) ? 'VEND !U' : (flags & FLAG_ND) ? 'VEND !ND' : 'VENDOR';
    const statTone = sorrys > 0 ? 'st-pill st-sorry' : (axioms > 0 || isWarnTrust) ? 'st-pill st-ax' : 'st-vend';
    const statSecLbl = statDual ? `A:${axioms}` : '';
    const statSecIco = statDual ? '#ig-ax' : '';
    const statSecTone = statDual ? 'st-pill st-ax' : '';
    const statTip = statDual ? `${sorrys} direct sorry · ${axioms} custom axioms` : '';

    let blastStr = '100%';
    let blastClass = 'c-blast-ok';
    if (sorrys > 0) { blastStr = `↓${blast}`; blastClass = 'c-sorry'; }
    else if (axioms > 0) { blastStr = `↓${blast}`; blastClass = 'c-ax'; }
    else if ((flags & FLAG_TRANS_TAINT) !== 0) { blastStr = `~${debtHop}h`; blastClass = 'c-sorry'; }

    const thmPct = decls > 0 ? Math.round((100 * theorems) / decls) : 0;
    const ageStr = fmtAge(age);
    const sha = getHeadSha?.() || 'main';
    const srcInfo = vendorSourceInfo(path, areaName, sha);
    const row = {
      isVendor: true,
      repo: srcInfo.repo,
      path,
      relPath: srcInfo.relPath,
      desc,
      vendored: true,
      areaId,
      area: areaName,
      age,
      loc,
      decls,
      theorems,
      sorrys,
      axioms,
      flags,
      blast,
      depth,
      commits,
      debtHop,
      scopeIdx: -1,
      scopeGrade: '',
      locStr: String(loc),
      declsStr: String(decls),
      thmDeclStr: `${theorems}/${decls}`,
      thmPctStr: decls > 0 ? `${thmPct}%` : '—',
      depthStr: `L${depth}`,
      impStr: `${impIn}/${impOut}`,
      blastStr,
      blastClass,
      status,
      statusRich: status,
      statClass,
      statDual,
      statIco,
      statTrail,
      statLbl,
      statTone,
      statSecIco,
      statSecLbl,
      statSecTone,
      statTip,
      trustStr: isWarnTrust ? ((flags & FLAG_UNSAFE) ? '!UNSAFE' : '!ND') : (flags & FLAG_GUARDED) ? 'GUARD' : 'VEND',
      trustClass: isWarnTrust ? 'c-ax' : (flags & FLAG_GUARDED) ? 'c-pure' : '',
      scopeStr: '—',
      scopeClass: '',
      churnStr: `${commits}r`,
      auditFlagsStr: '—',
      auditFlagsClass: '',
      ageStr,
      ageRevStr: `${ageStr}·${commits}`,
      ageCls: age <= 0 ? 'age-0' : age <= 3 ? 'age-1' : age <= 14 ? 'age-2' : 'age-3',
      revCls: commits >= 20 ? 'rev-3' : commits >= 8 ? 'rev-2' : commits >= 3 ? 'rev-1' : 'rev-0',
      revSub: `×${commits}`,
      mobileStatStr: statDual ? `S:${sorrys} · A:${axioms} · ↓${blast}` : sorrys > 0 || axioms > 0 ? `${status} · ↓${blast}` : 'VENDOR · ⊤',
      mobileMetaStr: `L${depth} · ${theorems}t · ${fmtCompactNum(loc)}`,
      url: srcInfo.url,
    };
    rowCache[i] = row;
    return row;
  }

  function sortKeyForRecord(idx, sortMode) {
    const r = recBase + idx * 32;
    switch (sortMode) {
      case 1: return dv.getUint32(r + 8, true); // LOC
      case 2: return dv.getUint16(r + 12, true); // Decls
      case 3: return dv.getUint8(r + 27); // Imports In
      case 4: return dv.getUint8(r + 28); // Age (newest asc = smaller age)
      case 5: { // Debt first
        const s = dv.getUint8(r + 24), a = dv.getUint8(r + 25), f = dv.getUint16(r + 18, true);
        return (s > 0 ? 4 : a > 0 ? 3 : (f & FLAG_TRANS_TAINT) ? 2 : 0) * 100000 + dv.getUint16(r + 20, true);
      }
      case 6: return dv.getUint16(r + 20, true); // Blast
      case 7: return dv.getUint8(r + 29); // Depth
      case 8: return dv.getUint16(r + 16, true); // Theorems
      case 9: {
        const d = dv.getUint16(r + 12, true);
        return d > 0 ? Math.round((1000 * dv.getUint16(r + 16, true)) / d) : 0;
      }
      case 10: return dv.getUint8(r + 30); // Commits/churn
      case 11: return 0; // Pillars/scope (none on vendor)
      default: return idx;
    }
  }

  function sortKeyForCoreRow(m, sortMode) {
    if (!m) return 0;
    switch (sortMode) {
      case 1: return m.loc || 0;
      case 2: return m.decls || 0;
      case 3: return parseInt(String(m.impStr || '0').split('/')[0], 10) || 0;
      case 4: return m.age ?? 255;
      case 5: return ((m.sorrys > 0 ? 4 : m.axioms > 0 ? 3 : (m.flags & FLAG_TRANS_TAINT) ? 2 : 0) * 100000) + (m.blast || 0);
      case 6: return m.blast || 0;
      case 7: return m.depth || 0;
      case 8: return m.theorems || 0;
      case 9: return m.decls > 0 ? Math.round((1000 * (m.theorems || 0)) / m.decls) : 0;
      case 10: return m.commits || 0;
      case 11: return ((m.flags & FLAG_PILLAR) ? 2 : 0) + ((m.flags & FLAG_SCOPED) ? 1 : 0);
      default: return 0;
    }
  }

  /**
   * Filter vendor records and merge with core Wasm hits into `outBuf`.
   * Returns new total `outCount` (strictly preserving sortMode 0..11; 12/13 are sorted right after by app.js).
   */
  function filterAndMerge({
    coreIds, coreCount, coreLen, coreRowAt,
    query, vendorAreaId, selectedVendorAreas = null, coreAreaSelected,
    reqFlags, forbidFlags, scopeFilter, sortMode, sortDir,
    effLiveOnly, cellSet, liveInfoFor, outBuf,
  }) {
    // If a non-vendor core area is selected, vendor rows cannot match
    if (coreAreaSelected && vendorAreaId < 0) return coreCount;
    // If scopeFilter is set, vendor rows have no HeadlineScopeLedger grade
    if (scopeFilter >= 0) return coreCount;
    // If explicit vendor subset is empty and no single vendorAreaId selected, nothing to merge
    if (vendorAreaId < 0 && selectedVendorAreas && selectedVendorAreas.size === 0) return coreCount;

    const pq = parseQuery(query);
    const req = reqFlags | pq.req;
    const forb = forbidFlags | pq.forb;
    const liveOnly = effLiveOnly || pq.liveOnly;
    if (forb & FLAG_VENDOR) return coreCount;
    if (req & (FLAG_PILLAR | FLAG_SCOPED | FLAG_PERM_GAP)) return coreCount;

    let allowedIds = null;
    if (vendorAreaId < 0 && selectedVendorAreas) {
      allowedIds = new Set();
      for (const a of areas) if (selectedVendorAreas.has(a.name)) allowedIds.add(a.id);
      if (allowedIds.size === 0) return coreCount;
    }

    const scan = (fuzzy) => {
      const hits = [];
      for (let i = 0; i < count; i++) {
        const r = recBase + i * 32;
        const aid = dv.getUint16(r + 14, true);
        if (vendorAreaId >= 0 && aid !== vendorAreaId) continue;
        if (allowedIds && !allowedIds.has(aid)) continue;
        const fl = dv.getUint16(r + 18, true);
        if ((fl & req) !== req || (fl & forb) !== 0) continue;
        const depth = dv.getUint8(r + 29);
        if (depth < pq.minDepth || depth > pq.maxDepth) continue;
        if (pq.minLoc && dv.getUint32(r + 8, true) <= pq.minLoc) continue;
        if (pq.minThm && dv.getUint16(r + 16, true) <= pq.minThm) continue;
        if (pq.terms.length && !matchesVendorTerms(searchStrs[i], pq.terms, fuzzy)) continue;
        if (cellSet && !cellSet.has(pathStrs[i])) continue;
        if (liveOnly && !liveInfoFor(pathStrs[i])) continue;
        hits.push(i);
      }
      return hits;
    };

    let vHits = scan(false);
    if (!vHits.length && coreCount === 0 && pq.terms.some((t) => t.length >= 4)) {
      vHits = scan(true);
    }

    if (!vHits.length) return vendorAreaId >= 0 ? 0 : coreCount;
    // Copy core hits (skipped if a vendor-only area was selected)
    let total = vendorAreaId >= 0 ? 0 : coreCount;
    if (total > 0 && coreIds !== outBuf) outBuf.set(coreIds.subarray(0, total), 0);

    // For path sort (0) or live/build sort (12, 13 handled by app.js right after), simple append is exact
    if (sortMode === 0 || sortMode >= 12) {
      if (sortMode === 0 && sortDir === 1) {
        for (let k = vHits.length - 1; k >= 0 && total < outBuf.length; k--) outBuf[total++] = coreLen + vHits[k];
      } else {
        for (let k = 0; k < vHits.length && total < outBuf.length; k++) outBuf[total++] = coreLen + vHits[k];
      }
      return total;
    }

    // Cross-partition numeric sort (sortMode 1..11)
    const asc = sortMode === 4 ? sortDir !== 1 : sortDir === 1;
    const merged = new Array(total + vHits.length);
    for (let i = 0; i < total; i++) {
      const id = outBuf[i];
      merged[i] = { id, k: sortKeyForCoreRow(coreRowAt(id), sortMode) };
    }
    for (let i = 0; i < vHits.length; i++) {
      const vi = vHits[i];
      merged[total + i] = { id: coreLen + vi, k: sortKeyForRecord(vi, sortMode) };
    }
    merged.sort((a, b) => (a.k === b.k ? a.id - b.id : asc ? a.k - b.k : b.k - a.k));
    const lim = Math.min(merged.length, outBuf.length);
    for (let i = 0; i < lim; i++) outBuf[i] = merged[i].id;
    return lim;
  }

  return {
    count,
    bytes: buf.byteLength,
    totalLoc,
    totalDecls,
    totalTheorems,
    totalSorrys,
    totalAxioms,
    areas,
    rowAt,
    idForPath: (p) => pathToIdx.get(p),
    filterAndMerge,
  };
}
