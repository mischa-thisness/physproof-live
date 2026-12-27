// PhysProof Live — Strictly Lazy Global Lean Theorem & Module Hover Catalog (+0 B cold boot)
// Loaded on demand by public/tooltips.js on first pointer/focus interaction.

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const { fig } = await import(assetUrl('./figures.js'));

let leanCtx = null;
let leanRowArrRef = null;
let leanExtraFetchStarted = false;

export const leanCatalog = {
  rowByPath: new Map(),
  rowByShort: new Map(),
  rowByLeaf: new Map(),
  tagByDecl: new Map(),
  tagsByMod: new Map(),
  proofByDecl: new Map(),
  proofByMod: new Map(),
  osThmByName: new Map(),
  socByName: new Map(),
  socByMod: new Map(),
};

export const LEAN_HOVER_CLASSES = [
  'ev-pr-mod', 'ev-mod', 'ev-fold-mod', 'ev-loc-btn', 'ev-burst-file', 'lib-mod', 'ev-code',
  'j-front-mod', 'j-mod-chip', 'build-mod-link', 'build-target-chip',
  'g-why-chip', 'g-ref-chip', 'g-mod-title', 'md-culp-btn',
  'k-card-decl', 'k-prog-decl', 'rv-thm-name', 'rv-thm-link',
  'soc-chain-cell', 'ctrl-proof-title', 'ctrl-proof-src-btn',
  'c-path', 'lv-doc-code',
];

function indexProofEntry(p) {
  if (!p) return;
  if (p.key) leanCatalog.proofByDecl.set(p.key, p);
  if (p.decl) {
    leanCatalog.proofByDecl.set(p.decl, p);
    const dl = p.decl.split('.').pop();
    if (dl && !leanCatalog.proofByDecl.has(dl)) leanCatalog.proofByDecl.set(dl, p);
  }
  if (p.module) {
    const arr = leanCatalog.proofByMod.get(p.module) || [];
    if (!arr.some((x) => x.key && x.key === p.key)) {
      arr.push(p);
      leanCatalog.proofByMod.set(p.module, arr);
    }
  }
}

async function fetchJsonSafe(primary, fallback) {
  if (typeof fetch !== 'function') return null;
  for (const url of [primary, fallback]) {
    if (!url) continue;
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (_) {}
  }
  return null;
}

export function setLeanTipContext(ctx) {
  if (!ctx) return;
  leanCtx = ctx;
  syncLeanRowsIndex();
}

export function syncLeanRowsIndex() {
  const rows = leanCtx?.getRows?.();
  if (Array.isArray(rows) && rows.length && rows !== leanRowArrRef) {
    leanRowArrRef = rows;
    leanCatalog.rowByPath.clear();
    leanCatalog.rowByShort.clear();
    leanCatalog.rowByLeaf.clear();
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!r?.path) continue;
      leanCatalog.rowByPath.set(r.path, r);
      const short = r.path.replace(/^PhysProof\./, '');
      if (!leanCatalog.rowByShort.has(short) || !r.vendored) leanCatalog.rowByShort.set(short, r);
      const leaf = r.path.split('.').pop() || r.path;
      if (!leanCatalog.rowByLeaf.has(leaf) || !r.vendored) leanCatalog.rowByLeaf.set(leaf, r);
    }
  }
  const pm = leanCtx?.getProofMap?.();
  if (pm && pm.size > leanCatalog.proofByDecl.size) {
    for (const [k, p] of pm.entries()) {
      if (p) {
        leanCatalog.proofByDecl.set(k, p);
        indexProofEntry(p);
      }
    }
  }
  if (!leanExtraFetchStarted && leanCtx) {
    leanExtraFetchStarted = true;
    leanCtx.ensureTagsManifestLoaded?.().then((doc) => {
      const list = Array.isArray(doc?.tags) ? doc.tags : (Array.isArray(doc) ? doc : []);
      for (const t of list) {
        if (!t) continue;
        if (t.id) leanCatalog.tagByDecl.set(t.id, t);
        if (t.decl) {
          leanCatalog.tagByDecl.set(t.decl, t);
          const dl = t.decl.split('.').pop();
          if (dl && !leanCatalog.tagByDecl.has(dl)) leanCatalog.tagByDecl.set(dl, t);
        }
        if (t.module) {
          const arr = leanCatalog.tagsByMod.get(t.module) || [];
          arr.push(t);
          leanCatalog.tagsByMod.set(t.module, arr);
        }
      }
    }).catch(() => {});

    leanCtx.ensureSocManifestLoaded?.().then((doc) => {
      for (const e of doc?.theorem_to_silicon_chain || []) {
        const thm = e?.theorem || e?.lean_theorem || '';
        if (thm) {
          leanCatalog.socByName.set(thm, e);
          const lf = thm.split('.').pop();
          if (lf && !leanCatalog.socByName.has(lf)) leanCatalog.socByName.set(lf, e);
        }
        const sm = e?.module || e?.physproof_module || '';
        if (sm && !leanCatalog.socByMod.has(sm)) leanCatalog.socByMod.set(sm, e);
      }
      for (const t of doc?.axiom_audit?.theorems || []) {
        if (t?.theorem && !leanCatalog.socByName.has(t.theorem)) {
          leanCatalog.socByName.set(t.theorem, t);
          const lf = t.theorem.split('.').pop();
          if (lf && !leanCatalog.socByName.has(lf)) leanCatalog.socByName.set(lf, t);
        }
        if (t?.module && !leanCatalog.socByMod.has(t.module)) leanCatalog.socByMod.set(t.module, t);
      }
    }).catch(() => {});

    leanCtx.ensureProofsManifestLoaded().then((doc) => {
      for (const p of doc?.proofs || []) indexProofEntry(p);
    }).catch(() => {});

    fetchJsonSafe(assetUrl('/lean-os.json'), assetUrl('/data/lean-os.json')).then((doc) => {
      for (const th of doc?.security_theorems || []) {
        if (!th?.name) continue;
        leanCatalog.osThmByName.set(th.name, th);
        if (th.module) leanCatalog.osThmByName.set(`${th.module}.${th.name}`, th);
      }
    }).catch(() => {});
  }
}

/**
 * The entry with this full name, or the one with the same last part if it can be the same theorem: the rest of the name,
 * or the module `mod` that the page gave for a bare name, has to fit it too.
 */
function findByName(map, name, mod) {
  const leaf = name.split('.').pop();
  const hit = map?.get(name) || map?.get(leaf);
  if (!hit) return null;
  const decl = hit.decl || hit.theorem || hit.name || '';
  if ([hit.id, hit.key, decl].includes(name)) return hit;
  const scope = name === leaf ? mod : name.slice(0, -leaf.length - 1);
  const home = hit.module || hit.physproof_module || '';
  const fits = !scope || `.${decl}`.endsWith(`.${scope}.${leaf}`) || `.${home}`.endsWith(`.${scope}`) || scope.startsWith(`${home}.`);
  return fits ? hit : null;
}

export function formatLeanHoverTip(rawQuery, cat = leanCatalog, mod = '') {
  let q = String(rawQuery || '').trim();
  if (!q) return null;
  q = q.replace(/^[`'"(\[]+|[`'")\],;]+$/g, '').trim();
  q = q.replace(/:\d+(?::\d+)?$/, '').replace(/^\.\//, '').replace(/\.lean$/i, '');
  if (!q || q.length < 2) return null;
  const dotted = q.includes('/') ? q.replace(/\//g, '.') : q;
  const leaf = dotted.split('.').pop() || dotted;

  // 1. Exact PP-XXXX theorem declaration / pillar tag match
  const tagHit = findByName(cat.tagByDecl, dotted, mod);
  if (tagHit) {
    const modRow = tagHit.module ? cat.rowByPath?.get(tagHit.module) : null;
    const scopeLine = tagHit.scope?.detail
      ? `${tagHit.scope.grade ? `[${tagHit.scope.grade}] ` : ''}${tagHit.scope.detail}`
      : (tagHit.scope?.grade ? `[${tagHit.scope.grade}]` : '');
    const techBits = [tagHit.label, scopeLine].filter(Boolean);
    if (tagHit.module) techBits.push(`in ${tagHit.module}`);
    if (modRow) techBits.push([`${fig(modRow.theorems)} thm`, `L${fig(modRow.depth)}`, modRow.status].filter(Boolean).join(', '));
    const tech = techBits.join(' — ') || (modRow?.desc || tagHit.decl || tagHit.id);
    const intuition = modRow?.desc && modRow.desc !== tagHit.label
      ? `Tracked pillar claim anchoring this module in the formal corpus: ${modRow.desc}`
      : 'Permanent pillar theorem tracked with explicit scope grading and literature citations so claims never drift silently.';
    return {
      title: tagHit.decl || tagHit.label || tagHit.id,
      tag: `LEAN THEOREM · ${tagHit.id || 'PILLAR'}`,
      tone: 'pillar',
      body: `${tech}\x1e${intuition}`,
    };
  }

  // 2. Exact nanoda_lib kernel-verified proof declaration match (Physics, OS, Silicon, Control, Lab)
  const proofHit = findByName(cat.proofByDecl, dotted, mod);
  if (proofHit) {
    const modRow = proofHit.module ? cat.rowByPath?.get(proofHit.module) : null;
    const rawDesc = proofHit.summary || proofHit.desc || proofHit.title || modRow?.desc || 'Independent nanoda_lib 0.4.33 kernel-verified Lean 4 proof closure.';
    const meta = [proofHit.module, proofHit.tier, modRow?.area ? `Area: ${modRow.area}` : ''].filter(Boolean).join(' · ');
    const tech = meta ? `${rawDesc} (${meta})` : rawDesc;
    const intuition = 'Packaged as a standalone proof closure so your own browser CPU can re-check every logical step independently without trusting any server.';
    return {
      title: proofHit.decl || proofHit.key || dotted,
      tag: 'KERNEL PROOF · NANODA_LIB',
      tone: 'pure',
      body: `${tech}\x1e${intuition}`,
    };
  }

  // 3. Exact Lean OS security theorem match (PhysProofOS.*)
  const osHit = findByName(cat.osThmByName, dotted, mod);
  if (osHit) {
    const desc = osHit.property || `Formally verified Lean OS security theorem in ${osHit.module || 'PhysProofOS'}.`;
    const { axioms } = osHit;
    const axText = !Array.isArray(axioms) ? 'axioms not on file' : axioms.length ? `${axioms.length} axioms: ${axioms.join(', ')}` : '0 axioms';
    const tech = `${desc} (${osHit.module || 'PhysProofOS'}, ${fig(osHit.sorrys)} sorry, ${axText}).`;
    const intuition = axText === '0 axioms'
      ? 'Zero-axiom machine-checked operating-system guarantee proving memory or privilege isolation down to bare hardware behavior.'
      : 'Machine-checked rule guaranteeing how the microkernel isolates processes, traps, or memory on RV64GC hardware.';
    return {
      title: osHit.module ? `${osHit.module}.${osHit.name}` : osHit.name,
      tag: 'LEAN OS THEOREM · RV64GC',
      tone: 'pure',
      body: `${tech}\x1e${intuition}`,
    };
  }

  // 4. Exact Silicon / RTL theorem bridge match (PhysProofSoC.*)
  const socHit = findByName(cat.socByName, dotted, mod);
  if (socHit && (socHit.theorem || socHit.decl) && !cat.rowByPath?.has(dotted)) {
    const linkedProof = socHit.proof_key ? cat.proofByDecl?.get(socHit.proof_key) : null;
    const blk = socHit.label || socHit.block || socHit.rtl_block || 'PhysProof-SoC';
    const desc = linkedProof?.summary || socHit.summary || socHit.desc || socHit.prop
      || `Kernel-formally modelled Silicon RTL theorem (${socHit.tier || (socHit.pure_kernel ? 'pure_kernel' : 'B3')}) proving hardware invariants for ${blk}.`;
    const meta = [
      socHit.module || socHit.physproof_module,
      socHit.block ? `RTL: ${socHit.block}` : '',
      socHit.leanos_module ? `OS: ${socHit.leanos_module}` : '',
      Array.isArray(socHit.axioms) ? `Axioms: ${socHit.axioms.join(', ')}` : '',
    ].filter(Boolean).join(' · ');
    const tech = meta ? `${desc} (${meta})` : desc;
    const intuition = 'Hardware-level proof tying formal logic straight to the digital circuit block so unauthorized state transitions cannot slip past synthesis.';
    return {
      title: socHit.theorem || socHit.decl || dotted,
      tag: 'SILICON THEOREM · B3',
      tone: 'pure',
      body: `${tech}\x1e${intuition}`,
    };
  }

  // 5. Exact or short/leaf Lean module match in PPL3
  const row = cat.rowByPath?.get(dotted) || cat.rowByShort?.get(dotted) || (dotted.length >= 4 ? cat.rowByLeaf?.get(leaf) : null);
  if (row) {
    const modTags = cat.tagsByMod?.get(row.path) || [];
    const ppLead = modTags[0];
    const tagBits = [];
    if (ppLead?.id) tagBits.push(ppLead.id);
    tagBits.push(row.sorrys > 0 ? `SORRY:${row.sorrys}` : row.axioms > 0 ? `AXIOM:${row.axioms}` : row.vendored ? 'VENDOR' : 'PURE');
    if (row.theorems > 0) tagBits.push(`${row.theorems} THM`);
    if (row.depth > 0) tagBits.push(`L${row.depth}`);
    const tone = row.sorrys > 0 ? 'sorry' : row.axioms > 0 ? 'ax' : ppLead ? 'pillar' : 'pure';
    const descParts = [row.desc || `${row.area || 'PhysProof'} Lean 4 module.`];
    if (ppLead?.label && !descParts[0].includes(ppLead.label)) {
      descParts.push(`Pillar ${ppLead.id}: ${ppLead.label}${ppLead.scope?.detail ? ` (${ppLead.scope.detail})` : ''}`);
    }
    const metaParts = [
      row.area ? `Area: ${row.area}` : '',
      `${fig(row.theorems)} thm / ${fig(row.decls)} decls`,
      row.loc ? `${Number(row.loc).toLocaleString('en-US')} LOC` : '',
      row.blast > 0 ? `blast ${row.blast}` : '',
      row.scopeGrade ? `scope: ${row.scopeGrade}` : '',
    ].filter(Boolean);
    const tech = metaParts.length ? `${descParts.join(' · ')} (${metaParts.join(' · ')})` : descParts.join(' · ');
    const intuition = row.sorrys > 0
      ? 'This file still holds an open proof gap or frontier placeholder, so downstream theorems depending on it are flagged honestly until closed.'
      : row.axioms > 0
        ? 'This module introduces explicit assumptions tracked in the axiom inventory so every postulate stays visible rather than buried.'
        : row.vendored
          ? 'External library module bundled with the project and audited against the same zero-sorry, zero-custom-axiom bar.'
          : 'A completed Lean 4 theory file with zero open proof gaps inside this module; click any linked reference to read its verified source.';
    return {
      title: row.path,
      tag: tagBits.join(' · '),
      tone,
      body: `${tech}\x1e${intuition}`,
    };
  }

  // 6. Zero-Mathlib PhysProofSoC / exported-proof module fallback (e.g. PhysProofSoC.Cmos0, CmosMutants0, RtlIr)
  const modProofs = cat.proofByMod?.get(dotted);
  if (Array.isArray(modProofs) && modProofs.length) {
    const first = modProofs[0];
    const isZeroAx = modProofs.every((p) => p.zero_axioms === true);
    const tech = `${dotted} exports ${modProofs.length} independent nanoda_lib proof closure${modProofs.length === 1 ? '' : 's'} (${modProofs.slice(0, 3).map((p) => p.key).join(', ')}). ${first.summary || first.title || 'Zero-Mathlib formal verification module.'}`;
    const intuition = isZeroAx
      ? 'Pure Tier-0 CIC_0 silicon module with zero mathematical axioms, zero quotients, and zero opaque constants—independently checkable right on your browser CPU.'
      : 'Exported Lean 4 verification module whose theorem closures can be typechecked directly in your browser via kernel.wasm.';
    return {
      title: dotted,
      tag: isZeroAx ? `SILICON MODULE · PURE CIC₀ (${modProofs.length})` : `LEAN MODULE · ${modProofs.length} CLOSURES`,
      tone: 'pure',
      body: `${tech}\x1e${intuition}`,
    };
  }
  const socMod = cat.socByMod?.get(dotted);
  if (socMod) {
    const tech = socMod.summary || socMod.desc || `Zero-Mathlib PhysProof-SoC Lean 4 hardware verification module (${socMod.block || socMod.label || dotted}) proving RTL invariants with standard kernel rules.`;
    const intuition = 'Part of the zero-Mathlib silicon proof stack connecting Lean 4 hardware specifications directly to cycle-accurate Verilog RTL and placed SKY130 silicon.';
    return {
      title: dotted,
      tag: 'SILICON MODULE · ZERO MATHLIB',
      tone: 'pure',
      body: `${tech}\x1e${intuition}`,
    };
  }
  return null;
}

/** Names the module that a tip is about, so that tooltips.js can put its own plain text in place of the general one. */
function withModule(hit, query) {
  const row = hit && (leanCatalog.rowByPath.get(query) || leanCatalog.rowByShort.get(query) || leanCatalog.rowByPath.get(hit.title));
  return row ? { ...hit, module: { path: row.path, area: row.area } } : hit;
}

export function resolveLeanElement(el) {
  if (!el || el.nodeType !== 1) return null;
  const ds = el.dataset || {};
  const cl = el.classList;
  const hasExplicit = Boolean(ds.leanDecl || ds.leanMod);
  const isCandidate = hasExplicit || LEAN_HOVER_CLASSES.some((c) => cl.contains(c));
  if (!isCandidate) return null;
  syncLeanRowsIndex();

  if (ds.leanDecl) {
    const hit = formatLeanHoverTip(ds.leanDecl, leanCatalog, ds.leanMod);
    if (hit) return hit;
  }
  if (ds.leanMod) {
    const hit = withModule(formatLeanHoverTip(ds.leanMod, leanCatalog), ds.leanMod);
    if (hit) {
      if (ds.leanDecl && !hit.title.includes(ds.leanDecl)) {
        return { ...hit, title: `${ds.leanMod} · ${ds.leanDecl}` };
      }
      return hit;
    }
  }
  if (cl.contains('rv-thm-link')) {
    const sib = el.closest?.('.rv-thm-row')?.querySelector?.('.rv-thm-name')?.textContent?.trim();
    if (sib) {
      const hit = formatLeanHoverTip(sib, leanCatalog);
      if (hit) return hit;
    }
  }
  const txt = (el.textContent || '').trim();
  if (txt) {
    const hit = withModule(formatLeanHoverTip(txt, leanCatalog), txt);
    if (hit) return hit;
  }
  return null;
}
