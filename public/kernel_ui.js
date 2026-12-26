// Lazy-loaded In-Browser Lean 4 Kernel Verifier Controller (`nanoda_lib 0.4.33` Wasm Web Worker)

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const { add, fig, has, MISSING, plain } = await import(assetUrl('./figures.js'));

let worker = null;
let workerIdleTimer = null;
let reqSeq = 0;
const WORKER_IDLE_MS = 45_000;
const pendingReqs = new Map();

function bumpWorkerIdle() {
  if (workerIdleTimer) {
    clearTimeout(workerIdleTimer);
    workerIdleTimer = null;
  }
  if (!worker || pendingReqs.size > 0) return;
  workerIdleTimer = setTimeout(() => {
    workerIdleTimer = null;
    if (worker && pendingReqs.size === 0) {
      try { worker.terminate(); } catch (_) {}
      worker = null;
    }
  }, WORKER_IDLE_MS);
}
const verifiedStats = new Map(); // shared key -> { ms, decls, axioms, zero_axioms, target_cone_decls, target_cone_axioms, target_cone_quots, target_cone_opaques }
const verifiedListeners = new Set();

export { verifiedStats as sharedVerifiedStats };

export function isHeavyAuditProfile(item) {
  return item?.wasm_profile === 'desktop_heavy_audit';
}

/** The peak memory of a heavy proof, or undefined if the proof list doesn't state it. */
export function heavyAuditRamLabel(item) {
  if (item?.peak_ram_label) return String(item.peak_ram_label);
  return has(item?.peak_ram_gib) ? `~${item.peak_ram_gib.toFixed(2)} GiB` : undefined;
}

const heavyRamTip = (item) => (heavyAuditRamLabel(item) ? `${heavyAuditRamLabel(item)} peak Wasm RAM` : 'peak Wasm RAM not on file');

/** What the kernel reported about one proof. Whatever it did not report stays undefined. */
export function extractReportStats(report, ms) {
  return {
    ms,
    decls: report?.decls_checked ?? report?.num_decls,
    axioms: report?.axioms,
    zero_axioms: report?.zero_axioms === true,
    target_cone_decls: report?.target_cone_decls,
    target_cone_axioms: report?.target_cone_axioms,
    target_cone_quots: report?.target_cone_quots,
    target_cone_opaques: report?.target_cone_opaques,
  };
}

export function onVerifiedProofChange(fn) {
  if (typeof fn !== 'function') return () => {};
  verifiedListeners.add(fn);
  return () => verifiedListeners.delete(fn);
}

function recordVerifiedProof(key, stats) {
  if (!key) return;
  verifiedStats.set(key, stats);
  for (const fn of verifiedListeners) {
    try { fn(key, stats); } catch (_) {}
  }
}

function ensureWorker() {
  if (!worker) {
    if (workerIdleTimer) { clearTimeout(workerIdleTimer); workerIdleTimer = null; }
    worker = new Worker(assetUrl('/kernel_worker.js'), { type: 'module' });
    worker.addEventListener('message', (ev) => {
      const msg = ev.data;
      if (!msg || msg.id == null) return;
      const entry = pendingReqs.get(msg.id);
      if (entry) entry.onMsg(msg);
      if (pendingReqs.size === 0) bumpWorkerIdle();
    });
    worker.addEventListener('error', (ev) => {
      const errMsg = ev?.message || 'Kernel Web Worker crashed';
      worker = null;
      for (const [id, entry] of pendingReqs.entries()) {
        pendingReqs.delete(id);
        entry.onMsg({ id, type: 'error', error: errMsg });
      }
    });
  }
  return worker;
}

/**
 * Shared singleton nanoda_lib kernel.wasm proof verifier.
 * Reused across the `VERIFY KERNEL` drawer AND `#control` so the browser only spawns ONE
 * `kernel_worker.js` + ONE `kernel.wasm` instance and synchronizes verified checkmarks.
 *
 * Only `report.proves_target` counts as verified. `report.ok` says no more than that the kernel accepted every
 * declaration, which it also does for a file that assumes `False` or defines `Nat.add` differently.
 */
export function verifyProofInSharedWorker(item, onProgress = null) {
  const w = ensureWorker();
  const myId = ++reqSeq;
  const key = item.key || item.decl;
  return new Promise((resolve) => {
    pendingReqs.set(myId, {
      owner: 'shared',
      resolve,
      onMsg(msg) {
        if (msg.type === 'stage' || msg.type === 'progress') {
          if (typeof onProgress === 'function') onProgress(msg);
          return;
        }
        pendingReqs.delete(myId);
        if (msg.type === 'done' && msg.report?.proves_target === true) {
          const stats = extractReportStats(msg.report, msg.timings?.verifyMs);
          if (!item.rawBytes) recordVerifiedProof(key, stats);
          resolve({
            ok: true,
            ...stats,
            report: msg.report,
            timings: msg.timings,
          });
        } else {
          resolve({
            ok: false,
            error: msg.error || msg.report?.objection || 'Verification failed',
            report: msg.report || null,
            trapped: msg.trapped === true,
            timings: msg.timings,
          });
        }
      },
    });
    const payload = { id: myId, url: item.url, targetDecl: item.decl };
    if (item.rawBytes instanceof Uint8Array) payload.rawBytes = item.rawBytes;
    w.postMessage(payload);
  });
}

function fmtBytes(n) {
  if (!has(n)) return MISSING;
  if (n >= 1048576) return `${(n / 1048576).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

export function fmtMs(ms) {
  if (!has(ms)) return MISSING;
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  if (ms >= 10) return `${Math.round(ms)}ms`;
  return `${ms.toFixed(1)}ms`;
}

function proofDomain(item) {
  const mod = String(item?.module || '');
  const key = String(item?.key || '');
  if (mod.startsWith('PhysProofSoC.') || mod.startsWith('PhysProofSystem.') || key.startsWith('soc_')) return 'soc';
  if (mod.startsWith('PhysProofISA.') || mod.startsWith('PhysProofOS.') || mod.startsWith('LeanOS.') || key.startsWith('leanos_')) return 'leanos';
  return 'physproof';
}

export function createKernelVerifier({
  listEl,
  resultEl,
  statusEl,
  domainGroupEl = null,
  verifyAllBtn = null,
  searchInput = null,
  sortSelect = null,
  collapseAllBtn = null,
  onOpenSource = null,
  manifestPromise = null,
}) {
  let manifest = null;
  let coanchorMounted = false;
  let activeReq = 0;
  let activeKey = null;
  let activeDomain = 'all';
  let searchQuery = '';
  let keyFilter = null;
  let sortBy = 'default';
  const expandedKeys = new Set();
  let batchRunning = false;
  let batchCancel = false;
  const cardByKey = new Map();
  const btnByKey = new Map();
  const rightByKey = new Map();
  const cic0PillByKey = new Map();
  const itemByKey = new Map();

  onVerifiedProofChange(() => {
    syncCardHighlights(null);
  });

  function visibleProofs() {
    const all = manifest?.proofs || [];
    let list = activeDomain === 'all' ? all.slice() : all.filter((p) => proofDomain(p) === activeDomain);
    if (keyFilter?.keys?.size) {
      list = list.filter((p) => keyFilter.keys.has(p.key || p.decl));
    }
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((p) =>
        `${p.decl || ''} ${p.module || ''} ${p.summary || ''} ${p.tier || ''} ${p.key || ''} ${p.zero_axioms ? 'cic_0 zero_axioms tier-0' : ''} ${p.wasm_profile || ''}`
          .toLowerCase()
          .includes(q)
      );
    }
    if (sortBy === 'name') {
      list.sort((a, b) => String(a.decl || '').localeCompare(String(b.decl || '')));
    } else if (sortBy === 'size_asc') {
      list.sort((a, b) => (a.gz_bytes || 0) - (b.gz_bytes || 0));
    } else if (sortBy === 'size_desc') {
      list.sort((a, b) => (b.gz_bytes || 0) - (a.gz_bytes || 0));
    } else if (sortBy === 'verified') {
      list.sort((a, b) => (verifiedStats.has(b.key || b.decl) ? 1 : 0) - (verifiedStats.has(a.key || a.decl) ? 1 : 0));
    }
    return list;
  }

  function syncDomainCounts() {
    if (!domainGroupEl || !manifest) return;
    const all = manifest.proofs || [];
    const counts = { all: all.length, physproof: 0, leanos: 0, soc: 0 };
    for (const p of all) counts[proofDomain(p)]++;
    const labels = { all: 'ALL', physproof: 'PHYSPROOF', leanos: 'LEAN OS', soc: 'SILICON' };
    for (const b of domainGroupEl.querySelectorAll('.fbtn')) {
      const d = b.dataset.kDom;
      if (!d) continue;
      b.classList.toggle('active', d === activeDomain);
      b.setAttribute('aria-pressed', d === activeDomain ? 'true' : 'false');
      b.textContent = counts[d] ? `${labels[d]} (${counts[d]})` : labels[d];
    }
  }

  if (domainGroupEl) {
    domainGroupEl.addEventListener('click', (e) => {
      const btn = e.target.closest('.fbtn');
      if (!btn?.dataset.kDom) return;
      activeDomain = btn.dataset.kDom;
      syncDomainCounts();
      renderProofList();
    });
  }
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      searchQuery = searchInput.value || '';
      renderProofList();
    });
  }
  if (sortSelect) {
    sortSelect.addEventListener('change', () => {
      sortBy = sortSelect.value || 'default';
      renderProofList();
    });
  }
  if (collapseAllBtn) {
    collapseAllBtn.addEventListener('click', () => {
      const vis = visibleProofs();
      const anyCollapsed = vis.some((it) => !expandedKeys.has(it.key || it.decl));
      if (anyCollapsed) {
        for (const it of vis) expandedKeys.add(it.key || it.decl);
        collapseAllBtn.textContent = 'COLLAPSE ALL';
      } else {
        expandedKeys.clear();
        collapseAllBtn.textContent = 'EXPAND ALL';
      }
      renderProofList();
    });
  }

  if (verifyAllBtn) {
    verifyAllBtn.addEventListener('click', async () => {
      if (batchRunning) {
        batchCancel = true;
        verifyAllBtn.textContent = 'STOPPING…';
        return;
      }
      if (!manifest) await loadManifest();
      const allVisible = visibleProofs();
      const heavySkipped = allVisible.filter((it) => isHeavyAuditProfile(it));
      const targets = allVisible.filter((it) => !isHeavyAuditProfile(it));
      if (!targets.length) {
        if (heavySkipped.length) {
          const cert = document.createElement('div');
          cert.className = 'k-cert';
          const banner = document.createElement('div');
          banner.className = 'k-banner k-err';
          const sp = document.createElement('span');
          sp.textContent = `${heavySkipped.length} Desktop Heavy Audit closure(s) skipped by Verify All — click an item to confirm.`;
          const xBtn = document.createElement('button');
          xBtn.type = 'button';
          xBtn.className = 'k-banner-x';
          xBtn.dataset.tipKey = 'kernel.dismiss';
          xBtn.textContent = '✕';
          xBtn.addEventListener('click', () => {
            renderResult([]);
            statusEl.textContent = 'READY';
          });
          banner.append(sp, xBtn);
          cert.appendChild(banner);
          renderResult([cert]);
          statusEl.textContent = 'HEAVY AUDIT SKIPPED';
        }
        return;
      }
      batchRunning = true;
      batchCancel = false;
      let okCount = 0;
      let totalDecls = 0;
      let totalMs = 0;
      for (let i = 0; i < targets.length; i++) {
        if (batchCancel) break;
        verifyAllBtn.textContent = `STOP (${i + 1}/${targets.length})`;
        try {
          const res = await verifyProof(targets[i]);
          if (res?.ok) {
            okCount++;
            totalDecls = add(totalDecls, res.decls);
            totalMs = add(totalMs, res.verifyMs);
          }
        } catch (_) {}
      }
      const stopped = batchCancel;
      batchRunning = false;
      batchCancel = false;
      verifyAllBtn.textContent = 'VERIFY ALL';
      if (okCount > 0) {
        const cert = document.createElement('div');
        cert.className = 'k-cert';
        const banner = document.createElement('div');
        banner.className = okCount === targets.length && !stopped ? 'k-banner k-ok' : 'k-banner k-err';
        const sp = document.createElement('span');
        const totStr = fmtMs(totalMs);
        const heavyNote = heavySkipped.length
          ? ` · ${heavySkipped.length} heavy audit skipped (click to confirm)`
          : '';
        sp.textContent = stopped
          ? `BATCH STOPPED · ${okCount}/${targets.length} verified (${fig(totalDecls)} decls · ${totStr} CPU)${heavyNote}`
          : `✓ BATCH VERIFIED ${okCount}/${targets.length} CLOSURES ON YOUR CPU (${fig(totalDecls)} decls · ${totStr})${heavyNote}`;
        const xBtn = document.createElement('button');
        xBtn.type = 'button';
        xBtn.className = 'k-banner-x';
        xBtn.dataset.tipKey = 'kernel.dismiss';
        xBtn.textContent = '✕';
        xBtn.addEventListener('click', () => {
          renderResult([]);
          statusEl.textContent = 'READY';
        });
        banner.append(sp, xBtn);
        cert.appendChild(banner);
        renderResult([cert]);
        statusEl.textContent = `${okCount}/${targets.length} OK · ${totStr}`;
      }
    });
  }

  async function loadManifest() {
    if (manifest) return manifest;
    if (manifestPromise) {
      try {
        const shared = await manifestPromise;
        if (shared) manifest = shared;
      } catch (_) {}
    }
    manifest ||= await fetch('/proofs.json').then((res) => (res.ok ? res.json() : null)).catch(() => null);
    if (!manifest) {
      // Not kept: the next time the drawer opens, it asks again.
      const missing = document.createElement('div');
      missing.className = 'k-empty';
      missing.textContent = 'The proof list /proofs.json could not be loaded.';
      listEl?.replaceChildren(missing);
      return null;
    }
    syncDomainCounts();
    let covHost = null;
    let host = null;
    if (!coanchorMounted && listEl?.parentElement) {
      coanchorMounted = true;
      covHost = document.createElement('div');
      covHost.className = 'k-coverage-viz';
      listEl.parentElement.insertBefore(covHost, listEl);
      host = document.createElement('div');
      host.className = 'k-coanchor-host';
      listEl.parentElement.insertBefore(host, listEl);
    }
    renderProofList();
    if (covHost && host) {
      const renderKernelCoverage = (vk) => {
        if (!vk || !manifest?.proofs?.length) return;
        const all = manifest.proofs;
        const doneN = verifiedStats.size;
        const pct = Math.round((doneN / Math.max(1, all.length)) * 100);
        const sysN = all.filter((p) => String(p.tier || '').includes('PhysProofSoC') || String(p.tier || '').includes('PhysProof OS') || String(p.tier || '').includes('PhysProof ISA') || String(p.tier || '').includes('PhysProof-SoC') || String(p.tier || '').includes('PhysProof System') || String(p.key || '').startsWith('soc_') || String(p.key || '').startsWith('os_') || String(p.key || '').startsWith('stage0_')).length;
        const ppN = Math.max(0, all.length - sysN);
        const cic0N = all.filter((p) => p.zero_axioms === true).length;
        const buckets = [
          { label: '<50 KB', max: 51200, count: 0, tone: 'pure' },
          { label: '50–250 KB', max: 256000, count: 0, tone: 'neon' },
          { label: '250K–1 MB', max: 1048576, count: 0, tone: 'live' },
          { label: '1–3 MB', max: 3145728, count: 0, tone: 'pillar' },
          { label: '>3 MB', max: Infinity, count: 0, tone: 'sorry' },
        ];
        const sized = all.filter((p) => has(p.gz_bytes));
        for (const p of sized) buckets.find((x) => p.gz_bytes <= x.max).count++;
        const mobileOk = all.filter((p) => p.wasm_profile === 'mobile_instant').length;
        const wrapBox = document.createElement('div');
        wrapBox.className = 'vk-two-col';
        wrapBox.append(
          vk.buildGoalStrip([
            {
              icon: 'verify',
              label: 'SESSION VERIFIED ON YOUR CPU',
              valueText: `${doneN} / ${all.length}`,
              subText: `${ppN} PhysProof · ${sysN} system · ${cic0N} CIC₀ 0-ax`,
              deltaText: `${pct}%`,
              pct,
              tone: doneN > 0 ? 'pure' : 'live',
            },
          ]),
          vk.buildBarHistogram({
            title: 'CLOSURE GZIP SIZE DISTRIBUTION',
            icon: 'velocity',
            subtitle: `${all.length} closures${sized.length < all.length ? ` · ${sized.length} with a size` : ''} · independent nanoda_lib 0.4.33 Wasm32`,
            badge: `${mobileOk}/${all.length} MOBILE-OK`,
            badgeCls: 'c-pure',
            height: 82,
            width: 360,
            formatVal: (v) => `${v}`,
            items: !sized.length ? [] : buckets.map((b) => ({
              label: b.label,
              fullLabel: `Closures sized ${b.label} gz`,
              value: b.count,
              readoutVal: `${b.count} closures (${Math.round((100 * b.count) / sized.length)}%)`,
              detail: 'Independent nanoda_lib 0.4.33 Wasm32 typechecker',
              tone: b.tone,
            })),
          })
        );
        covHost.replaceChildren(wrapBox);
      };
      import(assetUrl('./viz_kit.js'))
        .then((vk) => {
          renderKernelCoverage(vk);
          onVerifiedProofChange(() => renderKernelCoverage(vk));
        })
        .catch(() => {});

      import(assetUrl('./noetheron_ui.js'))
        .then(async (mod) => {
          const mDoc = await mod.fetchEpistemicManifest();
          host.replaceChildren(
            mod.buildNoetheronCoAnchorPanel({
              manifestDoc: mDoc,
              collapsible: true,
              autoRun: false,
            })
          );
        })
        .catch(() => {});
    }
    return manifest;
  }

  function syncCardHighlights(busyPct = null) {
    for (const [k, card] of cardByKey.entries()) {
      const isAct = k === activeKey;
      const done = verifiedStats.get(k);
      const item = itemByKey.get(k);
      const isZeroAxioms = done?.zero_axioms === true || item?.zero_axioms === true;
      card.classList.toggle('is-active', isAct);
      card.classList.toggle('is-verified', Boolean(done));
      card.classList.toggle('is-tier0', Boolean(done?.zero_axioms === true));
      if (isZeroAxioms && !cic0PillByKey.has(k)) {
        const rightEl = rightByKey.get(k);
        const btnEl = btnByKey.get(k);
        if (rightEl && btnEl) {
          const cic0Pill = document.createElement('span');
          cic0Pill.className = 'pill k-pill-cic0';
          cic0Pill.dataset.tipKey = 'kernel.pill.cic0';
          cic0Pill.textContent = 'CIC_0';
          rightEl.insertBefore(cic0Pill, btnEl);
          cic0PillByKey.set(k, cic0Pill);
        }
      }
      const btn = btnByKey.get(k);
      if (!btn) continue;
      if (isAct && busyPct !== null) {
        btn.className = 'btn btn-verify k-verify-btn is-busy';
        btn.textContent = busyPct >= 0 ? `CHECKING ${busyPct}%…` : 'LOADING…';
      } else if (isAct && btn.classList.contains('is-busy') && !done) {
        // Preserve in-progress drawer verification text when an external (#control) verify completes
      } else if (done) {
        btn.className = 'btn btn-verify k-verify-btn is-done';
        btn.textContent = `✓ VERIFIED · ${fmtMs(done.ms)}`;
      } else {
        btn.className = 'btn btn-verify k-verify-btn';
        btn.textContent = 'VERIFY';
      }
    }
  }

  function renderProofList() {
    if (!listEl || !manifest) return;
    cardByKey.clear();
    btnByKey.clear();
    rightByKey.clear();
    cic0PillByKey.clear();
    itemByKey.clear();
    const frag = document.createDocumentFragment();
    const items = visibleProofs();
    if (keyFilter?.keys?.size) {
      const bar = document.createElement('div');
      bar.className = 'k-banner k-ok';
      bar.id = 'kernel-pillar-filter';
      const lbl = document.createElement('span');
      lbl.textContent = `PILLAR FILTER · ${keyFilter.label} (${items.length} closure${items.length === 1 ? '' : 's'})`;
      const clr = document.createElement('button');
      clr.type = 'button';
      clr.className = 'btn btn-xs';
      clr.textContent = 'SHOW ALL ✕';
      clr.addEventListener('click', () => setKeyFilter(null));
      bar.append(lbl, clr);
      frag.appendChild(bar);
    }
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'k-empty';
      empty.textContent = 'No proof closures match the current filter.';
      frag.appendChild(empty);
      listEl.replaceChildren(frag);
      return;
    }
    for (const item of items) {
      const key = item.key || item.decl;
      const isExpanded = expandedKeys.has(key);
      const isHeavy = isHeavyAuditProfile(item);
      const card = document.createElement('div');
      card.className = `k-card${isExpanded ? ' is-expanded' : ''}${isHeavy ? ' is-heavy-audit' : ''}`;
      card.dataset.proofKey = key;

      const top = document.createElement('div');
      top.className = 'k-card-top';
      const chev = document.createElement('span');
      chev.className = 'k-card-chev';
      chev.textContent = isExpanded ? '▾' : '▸';
      const title = document.createElement('span');
      title.className = 'k-card-decl';
      title.textContent = item.decl;
      const right = document.createElement('span');
      right.className = 'k-card-top-r';
      const tier = document.createElement('span');
      tier.className = 'pill';
      tier.textContent = item.tier || proofDomain(item).toUpperCase();
      right.appendChild(tier);

      if (item.zero_axioms === true || verifiedStats.get(key)?.zero_axioms === true) {
        const cic0Pill = document.createElement('span');
        cic0Pill.className = 'pill k-pill-cic0';
        cic0Pill.dataset.tipKey = 'kernel.pill.cic0';
        cic0Pill.textContent = 'CIC_0';
        right.appendChild(cic0Pill);
        cic0PillByKey.set(key, cic0Pill);
      }

      if (isHeavy) {
        const heavyPill = document.createElement('span');
        heavyPill.className = 'pill k-pill-heavy';
        heavyPill.dataset.tipKey = 'kernel.pill.heavy';
        heavyPill.dataset.tipLive = heavyRamTip(item);
        heavyPill.textContent = 'HEAVY AUDIT';
        right.appendChild(heavyPill);
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-xs btn-verify k-verify-btn';
      btn.textContent = 'VERIFY';
      if (isHeavy) {
        btn.dataset.tipKey = 'kernel.verify.heavy';
        btn.dataset.tipLive = heavyRamTip(item);
      }
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        verifyProof(item);
      });
      right.appendChild(btn);
      top.append(chev, title, right);

      const details = document.createElement('div');
      details.className = 'k-card-details';
      details.hidden = !isExpanded;

      const desc = document.createElement('div');
      desc.className = 'k-card-desc';
      desc.textContent = `${item.module} — ${item.summary}`;

      const act = document.createElement('div');
      act.className = 'k-card-act';
      const sizeMeta = document.createElement('span');
      sizeMeta.className = 'k-card-meta';
      const baseSize = item.raw_bytes
        ? `${fmtBytes(item.gz_bytes)} gz → ${fmtBytes(item.raw_bytes)} raw`
        : `${fmtBytes(item.gz_bytes)} gz`;
      sizeMeta.textContent = isHeavy
        ? `${baseSize} · ${heavyRamTip(item)} · Desktop Heavy Audit`
        : baseSize;
      act.appendChild(sizeMeta);

      if (item.module && onOpenSource) {
        const srcBtn = document.createElement('button');
        srcBtn.type = 'button';
        srcBtn.className = 'btn btn-xs';
        srcBtn.dataset.tipKey = 'kernel.btn.source';
        srcBtn.textContent = 'LEAN SOURCE';
        srcBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          onOpenSource(item.module);
        });
        act.appendChild(srcBtn);
      }

      details.append(desc, act);
      top.addEventListener('click', () => {
        const open = !expandedKeys.has(key);
        if (open) expandedKeys.add(key);
        else expandedKeys.delete(key);
        card.classList.toggle('is-expanded', open);
        chev.textContent = open ? '▾' : '▸';
        details.hidden = !open;
        if (collapseAllBtn) {
          collapseAllBtn.textContent = visibleProofs().some((it) => !expandedKeys.has(it.key || it.decl))
            ? 'EXPAND ALL'
            : 'COLLAPSE ALL';
        }
      });

      card.append(top, details);
      cardByKey.set(key, card);
      btnByKey.set(key, btn);
      rightByKey.set(key, right);
      itemByKey.set(key, item);
      frag.appendChild(card);
    }
    listEl.replaceChildren(frag);
    syncCardHighlights();
  }

  function renderResult(htmlNodes) {
    resultEl.replaceChildren(...htmlNodes);
    if (htmlNodes.length) {
      resultEl.scrollTop = 0;
    }
  }

  function kvRow(k, v, cls = '') {
    const row = document.createElement('div');
    row.className = 'insp-kv';
    const ek = document.createElement('span');
    ek.className = 'insp-k';
    ek.textContent = k;
    const ev = document.createElement('span');
    ev.className = `insp-v ${cls}`.trim();
    ev.textContent = String(v);
    row.append(ek, ev);
    return row;
  }

  async function verifyProof(item, opts = {}) {
    if (isHeavyAuditProfile(item) && !opts.confirmedHeavy) {
      activeKey = item.key || item.decl;
      syncCardHighlights(null);
      statusEl.textContent = 'CONFIRM HEAVY AUDIT';

      const guard = document.createElement('div');
      guard.className = 'k-heavy-guard';

      const head = document.createElement('div');
      head.className = 'k-heavy-guard-head';
      const title = document.createElement('span');
      title.className = 'k-heavy-guard-title';
      title.dataset.tipKey = 'kernel.heavy.title';
      title.textContent = `Desktop Heavy Audit · ${heavyRamTip(item)}`;
      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'k-banner-x';
      dismissBtn.dataset.tipKey = 'kernel.dismiss';
      dismissBtn.setAttribute('aria-label', 'Cancel heavy audit');
      dismissBtn.textContent = '✕';
      dismissBtn.addEventListener('click', () => {
        activeKey = null;
        syncCardHighlights(null);
        renderResult([]);
        statusEl.textContent = 'READY';
      });
      head.append(title, dismissBtn);

      const body = document.createElement('div');
      body.className = 'k-heavy-guard-body';
      body.textContent =
        `${item.decl} requires deep WHNF kernel reduction (${heavyRamTip(item)}) ` +
        `and is skipped by Verify All to prevent mobile browser OOM. Click below to run on a desktop CPU.`;

      const actions = document.createElement('div');
      actions.className = 'k-heavy-guard-act';
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'btn btn-xs k-heavy-confirm-btn';
      confirmBtn.textContent = 'CONFIRM & VERIFY';
      confirmBtn.addEventListener('click', () => {
        verifyProof(item, { confirmedHeavy: true });
      });
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn btn-xs';
      cancelBtn.dataset.tipKey = 'kernel.heavy.cancel';
      cancelBtn.textContent = 'CANCEL';
      cancelBtn.addEventListener('click', () => {
        activeKey = null;
        syncCardHighlights(null);
        renderResult([]);
        statusEl.textContent = 'READY';
      });
      actions.append(confirmBtn, cancelBtn);

      guard.append(head, body, actions);
      renderResult([guard]);
      return { ok: false, needsConfirm: true, skippedHeavy: true };
    }

    const w = ensureWorker();
    const myId = ++reqSeq;
    const myKey = item.key || item.decl;
    activeReq = myId;
    activeKey = myKey;
    syncCardHighlights(-1);
    statusEl.textContent = 'LOADING WASM…';

    const progBox = document.createElement('div');
    progBox.className = 'k-prog';
    const progHead = document.createElement('div');
    progHead.className = 'k-prog-head';
    const progDecl = document.createElement('span');
    progDecl.className = 'k-prog-decl';
    progDecl.textContent = item.decl;
    const progTxt = document.createElement('div');
    progTxt.className = 'k-prog-txt';
    progTxt.textContent = `Fetching /kernel.wasm + ${item.url}…`;
    progHead.appendChild(progDecl);
    progBox.append(progHead, progTxt);
    renderResult([progBox]);

    return new Promise((resolve) => {
      // Only supersede earlier drawer requests; preserve concurrent #control shared verifications
      for (const [oldId, oldEntry] of pendingReqs.entries()) {
        if (oldId !== myId && oldEntry.owner === 'drawer') {
          pendingReqs.delete(oldId);
          oldEntry.resolve({ ok: false, superseded: true });
        }
      }
      pendingReqs.set(myId, {
        owner: 'drawer',
        resolve,
        onMsg(msg) {
          if (msg.id !== activeReq) return;
          // The question before a heavy audit may have marked another card meanwhile.
          activeKey = myKey;
          if (msg.type === 'stage') {
            if (msg.stage === 'decompressing') {
              statusEl.textContent = 'DECOMPRESSING';
              progTxt.textContent = `Fetched ${fmtBytes(msg.gzBytes)} in ${fmtMs(msg.fetchMs)} · streaming gunzip…`;
            } else if (msg.stage === 'typechecking') {
              statusEl.textContent = 'TYPECHECKING';
              syncCardHighlights(0);
              progTxt.textContent = `Decompressed ${fmtBytes(msg.rawBytes)} NDJSON in ${fmtMs(msg.decompressMs)} · running nanoda_lib kernel…`;
            }
          } else if (msg.type === 'progress') {
            const pct = msg.total ? Math.round((100 * msg.checked) / msg.total) : 0;
            statusEl.textContent = `CHECKING ${pct}%`;
            syncCardHighlights(pct);
            progTxt.textContent = `Independent Rust kernel checking declaration ${msg.checked.toLocaleString()} / ${msg.total.toLocaleString()} (${pct}%)…`;
          } else if (msg.type === 'done') {
            pendingReqs.delete(myId);
            const r = msg.report;
            const t = msg.timings;
            const stats = extractReportStats(r, t.verifyMs);
            const proved = r.proves_target === true;
            const tier0 = proved && r.zero_axioms === true;
            statusEl.textContent = proved ? `VERIFIED · ${fmtMs(t.verifyMs)}` : 'FAILED';
            if (proved) recordVerifiedProof(myKey, stats);
            else activeKey = null;
            syncCardHighlights(null);

            const cert = document.createElement('div');
            cert.className = tier0 ? 'k-cert is-tier0' : 'k-cert';

            const banner = document.createElement('div');
            banner.className = proved ? 'k-banner k-ok' : 'k-banner k-err';
            const bannerTxt = document.createElement('span');
            bannerTxt.textContent = proved
              ? `✓ KERNEL VERIFIED IN BROWSER (${fig(r.decls_checked)} declarations, 0 errors)`
              : `✗ ${r.ok ? 'NOT PROVED' : 'KERNEL REJECTED'}: ${r.objection || 'unknown error'}`;
            const clearBtn = document.createElement('button');
            clearBtn.type = 'button';
            clearBtn.className = 'k-banner-x';
            clearBtn.dataset.tipKey = 'kernel.dismiss';
            clearBtn.setAttribute('aria-label', 'Dismiss certificate');
            clearBtn.textContent = '✕';
            clearBtn.addEventListener('click', () => {
              renderResult([]);
              statusEl.textContent = 'READY';
            });
            banner.append(bannerTxt, clearBtn);
            cert.appendChild(banner);

            if (tier0) {
              const tier0Badge = document.createElement('div');
              tier0Badge.className = 'k-tier0-badge';
              tier0Badge.dataset.tipKey = 'kernel.tier0_badge';
              const tier0Dot = document.createElement('span');
              tier0Dot.className = 'k-tier0-dot';
              tier0Dot.setAttribute('aria-hidden', 'true');
              const tier0Txt = document.createElement('span');
              tier0Txt.textContent = 'TIER-0 · ZERO AXIOMS (PURE CIC)';
              tier0Badge.append(tier0Dot, tier0Txt);
              cert.appendChild(tier0Badge);
            }

            const listed = (axioms, none) => (Array.isArray(axioms) ? axioms.join(', ') || none : 'axioms not reported');
            const coneAxiomsTxt = listed(stats.target_cone_axioms, '0 axioms');
            const coneCls = r.zero_axioms === true
              ? 'c-tier0'
              : stats.target_cone_axioms?.length === 0 && stats.target_cone_quots === 0 && stats.target_cone_opaques === 0
                ? 'c-pure'
                : 'c-ax';
            const axiomClosureTxt = listed(r.axioms, r.zero_axioms === true ? '0 axioms · 0 quots · 0 opaques (pure CIC₀)' : '0 axioms (file)');
            const axiomClosureCls = r.zero_axioms === true
              ? 'c-tier0'
              : r.standard_axioms_only
                ? 'c-pure'
                : 'c-ax';

            cert.append(
              kvRow('Target Theorem', r.target_name || item.decl, r.target_found ? 'c-pure' : 'c-sorry'),
              kvRow('Independent Kernel', r.engine),
              kvRow('Lean / Export Format', `${r.lean_version} · ${r.exporter} (v${r.format_version})`),
              kvRow(
                'Visitor CPU Timing',
                `check ${fmtMs(t.verifyMs)} · gunzip ${fmtMs(t.decompressMs)} · fetch ${fmtMs(t.fetchMs)} · total ${fmtMs(t.totalMs)}`,
                'c-live'
              ),
              kvRow('Wire / NDJSON Size', `${fmtBytes(t.gzBytes)} gzip -> ${fmtBytes(t.rawBytes)} raw`),
              kvRow(
                'Declarations Verified',
                `${fig(r.decls_checked)} total (${plain(r.theorems)} thm · ${plain(r.definitions)} def · ${plain(r.inductives)} ind · ${plain(r.constructors)} ctor · ${plain(r.recursors)} rec · ${plain(r.quots)} quot · ${plain(r.opaques)} opq)`
              ),
              kvRow(
                'Kernel DAG Nodes',
                `${fig(r.expr_nodes)} exprs · ${fig(r.level_nodes)} levels · ${fig(r.name_nodes)} names`
              ),
              kvRow(
                'Target Proof Audit',
                `is_proof=${r.target_is_proof} · AST DAG=${fig(r.target_ast_nodes)} nodes`
              ),
              kvRow(
                'Target Cone Audit',
                `${fig(stats.target_cone_decls)} decls · ${coneAxiomsTxt} · ${plain(stats.target_cone_quots)} quots · ${plain(stats.target_cone_opaques)} opaques`,
                coneCls
              ),
              kvRow('Axiom Closure', axiomClosureTxt, axiomClosureCls)
            );

            if (r.target_type) {
              const tyLbl = document.createElement('div');
              tyLbl.className = 'k-ty-lbl';
              tyLbl.dataset.tipKey = 'kernel.type_sig';
              tyLbl.textContent = 'KERNEL-VERIFIED TYPE SIGNATURE (pretty-printed by nanoda_lib):';
              const pre = document.createElement('pre');
              pre.className = 'k-ty-pre';
              pre.textContent = r.target_type;
              cert.append(tyLbl, pre);
            }

            if (proved) {
              const actRow = document.createElement('div');
              actRow.className = 'k-heavy-guard-act';
              const buildSpec = () => ({
                tier: r.zero_axioms === true ? 'cic0' : 'class_a',
                badge: r.zero_axioms === true ? 'PURE CIC_0 · 0 AXIOMS · nanoda_lib' : `KERNEL VERIFIED · ${r.engine}`,
                title: r.target_name || item.decl,
                subtitle: `${r.lean_version} · Verified locally on visitor CPU in ${fmtMs(t.verifyMs)}`,
                rows: [
                  ['DECLARATIONS', `${fig(r.decls_checked)} (${plain(r.theorems)} thm · ${plain(r.definitions)} def)`],
                  ['TARGET CONE', `${fig(stats.target_cone_decls)} decls · ${coneAxiomsTxt}`],
                  ['QUOTS / OPAQUES', `${plain(stats.target_cone_quots)} quots · ${plain(stats.target_cone_opaques)} opaques`],
                  ['WIRE / TIMING', `${fmtBytes(t.gzBytes)} gz · check ${fmtMs(t.verifyMs)}`],
                ],
                footer: `Independent kernel: ${r.engine} · 0 errors`,
                url: `https://physproof.thisness.us/#verify/${encodeURIComponent(item.key || item.decl)}`,
                filename: `physproof-proof-${item.key || 'verified'}`,
              });
              const loadReceipt = () => {
                const v = (() => {
                  try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch { return ''; }
                })();
                return import(v ? `./receipt_card.js?v=${encodeURIComponent(v)}` : './receipt_card.js');
              };
              const copySvgBtn = document.createElement('button');
              copySvgBtn.type = 'button';
              copySvgBtn.className = 'btn btn-xs';
              copySvgBtn.dataset.tipKey = 'receipt.copy_svg';
              copySvgBtn.textContent = 'COPY RECEIPT SVG';
              copySvgBtn.addEventListener('click', () => {
                loadReceipt().then((mod) => mod.copyReceiptSvg(buildSpec(), copySvgBtn)).catch(() => {});
              });
              const copyMdBtn = document.createElement('button');
              copyMdBtn.type = 'button';
              copyMdBtn.className = 'btn btn-xs';
              copyMdBtn.dataset.tipKey = 'receipt.copy_md';
              copyMdBtn.textContent = 'COPY MD RECEIPT';
              copyMdBtn.addEventListener('click', () => {
                loadReceipt().then((mod) => mod.copyReceiptMarkdown(buildSpec(), copyMdBtn)).catch(() => {});
              });
              actRow.append(copySvgBtn, copyMdBtn);
              cert.appendChild(actRow);
            }

            renderResult([cert]);
            resolve({
              ok: proved,
              decls: r.decls_checked,
              verifyMs: t.verifyMs,
              zero_axioms: stats.zero_axioms,
              target_cone_decls: stats.target_cone_decls,
              target_cone_quots: stats.target_cone_quots,
              target_cone_opaques: stats.target_cone_opaques,
            });
          } else if (msg.type === 'error') {
            pendingReqs.delete(myId);
            statusEl.textContent = 'ERROR';
            activeKey = null;
            syncCardHighlights(null);
            const errBox = document.createElement('div');
            errBox.className = 'k-banner k-err';
            errBox.textContent = `Verification error: ${msg.error}`;
            renderResult([errBox]);
            resolve({ ok: false, error: msg.error });
          }
        },
      });

      w.postMessage({ id: myId, url: item.url, targetDecl: item.decl });
    });
  }

  function setKeyFilter(keys, label = '') {
    if (Array.isArray(keys) && keys.length > 0) {
      keyFilter = { keys: new Set(keys), label: String(label || 'Pillar Filter') };
      activeDomain = 'all';
      searchQuery = '';
      if (searchInput) searchInput.value = '';
      syncDomainCounts();
    } else {
      keyFilter = null;
    }
    renderProofList();
  }

  return { loadManifest, verifyProof, setKeyFilter };
}
