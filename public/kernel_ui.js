// Lazy-loaded In-Browser Lean 4 Kernel Verifier Controller (`nanoda_lib 0.4.33` Wasm Web Worker)

const ASSET_V = new URL(import.meta.url).searchParams.get('v') || '';
const assetUrl = (p) => (ASSET_V ? `${p}?v=${encodeURIComponent(ASSET_V)}` : p);
const { add, fig, has, MISSING, plain } = await import(assetUrl('./figures.js'));

function ensureCss() {
  if (document.getElementById('kernel-css-link')) return;
  const link = document.createElement('link');
  link.id = 'kernel-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/kernel.css');
  document.head.appendChild(link);
}

function node(tag, cls = '', text = null, tipKey = null) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== null) e.textContent = text;
  if (tipKey) e.dataset.tipKey = tipKey;
  return e;
}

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
let verifySigsPromise = null;
function loadVerifySigs() {
  if (!verifySigsPromise) {
    verifySigsPromise = fetch(assetUrl('/verify-sigs.json'))
      .then((r) => (r.ok ? r.json() : fetch(assetUrl('/data/verify-sigs.json')).then((r2) => (r2.ok ? r2.json() : null))))
      .catch(() => null);
  }
  return verifySigsPromise;
}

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
  if (n >= 1073741824) return `${(n / 1073741824).toFixed(2)} GB`;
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

/**
 * What the proof list records about a file that this browser has not checked yet. Its text gives either all
 * declarations of the file or only those that the theorem rests on (`cone`), and an expected time.
 */
export function recordedFigures(item) {
  const text = String(item?.summary || '');
  const count = (m) => (m ? Number(m[1].replaceAll(',', '')) : undefined);
  const decls = count(/(\d[\d,]*) (?:decls|declarations)\b/.exec(text));
  const cone = count(/(\d[\d,]*) cone decls\b/.exec(text));
  const time = /\(([<~]?[\d.]+) ?(m?s)\b/.exec(item?.tier || '') || /\b([\d.]+) ?(m?s) in nanoda_lib/.exec(text);
  return { decls: decls ?? cone, isCone: decls === undefined && cone !== undefined, time: time ? time[1] + time[2] : undefined };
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
  let drawerRun = null; // the latest check started from this drawer
  const rowByKey = new Map(); // key -> { item, row, btn, decls, time, more }
  const cellByKey = new Map(); // key -> square of the map
  const refusedByKey = new Map(); // key -> the kernel's objection
  const sumValues = {};
  ensureCss();

  onVerifiedProofChange(() => {
    syncCardHighlights(null);
    syncSummary();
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
    const labels = { all: 'ALL', physproof: 'PHYSPROOF', leanos: 'OS', soc: 'SILICON' };
    for (const b of domainGroupEl.querySelectorAll('.fbtn')) {
      const d = b.dataset.kDom;
      if (!d) continue;
      b.classList.toggle('active', d === activeDomain);
      b.setAttribute('aria-pressed', d === activeDomain ? 'true' : 'false');
      b.textContent = counts[d] ? `${labels[d]} ${counts[d]}` : labels[d];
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
      } else {
        expandedKeys.clear();
      }
      for (const it of vis) showMore(it.key || it.decl);
      syncExpandLabel();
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
          renderResult([bannerCert('err', `${heavySkipped.length} Desktop Heavy Audit closure(s) skipped by Verify All — click an item to confirm.`)]);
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
          let res = await verifyProof(targets[i]);
          while (res?.superseded && !batchCancel) {
            // The visitor clicked another card: let that check finish, then check this one again.
            let run;
            do {
              run = drawerRun;
              await run;
            } while (run !== drawerRun);
            if (!batchCancel) res = await verifyProof(targets[i]);
          }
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
        const totStr = fmtMs(totalMs);
        const heavyNote = heavySkipped.length
          ? ` · ${heavySkipped.length} heavy audit skipped (click to confirm)`
          : '';
        renderResult([
          bannerCert(
            okCount === targets.length && !stopped ? 'ok' : 'err',
            stopped
              ? `BATCH STOPPED · ${okCount}/${targets.length} verified (${fig(totalDecls)} decls · ${totStr} CPU)${heavyNote}`
              : `✓ BATCH VERIFIED ${okCount}/${targets.length} CLOSURES ON YOUR CPU (${fig(totalDecls)} decls · ${totStr})${heavyNote}`
          ),
        ]);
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
    renderProofList();
    if (!coanchorMounted && listEl?.parentElement) {
      coanchorMounted = true;
      listEl.parentElement.insertBefore(buildSummary(), listEl);
      syncSummary();
      syncCardHighlights(null);

      const host = document.createElement('div');
      host.className = 'k-coanchor-host';
      listEl.parentElement.insertBefore(host, listEl);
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
        .catch(() => host.remove());
    }
    return manifest;
  }

  /** Totals of the proof list and one square for each file. */
  function buildSummary() {
    const all = manifest.proofs || [];
    const box = node('section', 'pn k-sum');
    box.setAttribute('aria-label', 'Proof list totals');
    const kv = node('div', 'kv-t');
    const line = (label, value, tipKey) => {
      const v = node('span', '', all.length ? value : MISSING); // an empty list has no totals
      kv.append(node('span', '', label, tipKey), v);
      return v;
    };
    line('engine', manifest.engine || MISSING, 'kernel.sum.engine');
    line('export', manifest.exporter || MISSING, 'kernel.sum.export');
    sumValues.proved = line('proves_target', MISSING, 'kernel.sum.proved');
    line('zero_axioms', `${all.filter((p) => p.zero_axioms === true).length} / ${all.length}`, 'kernel.sum.cic0');
    const sized = all.filter((p) => has(p.gz_bytes));
    const sum = (field) => all.reduce((a, p) => add(a, p[field]), 0);
    line('Σ gzip → NDJSON', `${fmtBytes(sum('gz_bytes'))} → ${fmtBytes(sum('raw_bytes'))}`, 'kernel.sum.bytes');
    const bounds = [51200, 256000, 1048576, 3145728, Infinity];
    const bins = bounds.map((max, i) => sized.filter((p) => p.gz_bytes <= max && p.gz_bytes > (bounds[i - 1] ?? -1)).length);
    line(
      'gzip',
      sized.length ? `${bins.map((n, i) => `${['≤50K', '≤250K', '≤1M', '≤3M', '>3M'][i]}\u00a0${n}`).join(' · ')}${sized.length < all.length ? ` · ${sized.length} with a size` : ''}` : MISSING,
      'kernel.sum.bins'
    );
    const profile = (name) => all.filter((p) => p.wasm_profile === name).length;
    line('wasm_profile', `mobile_instant ${profile('mobile_instant')} · desktop_heavy_audit ${profile('desktop_heavy_audit')}`, 'kernel.sum.profile');

    const map = node('div', 'k-map');
    map.setAttribute('aria-hidden', 'true'); // the table says the same
    for (const item of all) {
      const key = item.key || item.decl;
      const cell = node('i');
      cell.dataset.cell = key;
      cell.dataset.tipTitle = item.decl;
      cell.dataset.tip = `${item.module} · ${fmtBytes(item.gz_bytes)} gzip${isHeavyAuditProfile(item) ? ` · ${heavyRamTip(item)}` : ''}`;
      cell.classList.toggle('is-heavy', isHeavyAuditProfile(item));
      cellByKey.set(key, cell);
      map.appendChild(cell);
    }
    map.addEventListener('click', (ev) => {
      const key = ev.target.closest?.('[data-cell]')?.dataset.cell;
      const entry = rowByKey.get(key);
      if (!entry) return;
      if (!expandedKeys.has(key)) toggleRow(key);
      entry.row.scrollIntoView({ block: 'center' });
    });
    box.append(kv, map);
    return box;
  }

  function syncSummary() {
    const all = manifest?.proofs || [];
    if (!sumValues.proved || !all.length) return;
    const done = all.filter((p) => verifiedStats.has(p.key || p.decl)).length;
    sumValues.proved.textContent = `${done} / ${all.length} this session`;
    sumValues.proved.className = done ? 'c-pure' : '';
  }

  /** A result card whose banner has a button that closes it. `state` is ok or err. */
  function bannerCert(state, text) {
    const cert = document.createElement('div');
    cert.className = 'k-cert';
    const banner = document.createElement('div');
    banner.className = `k-banner k-${state}`;
    const txt = document.createElement('span');
    txt.textContent = text;
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'k-banner-x';
    close.dataset.tipKey = 'kernel.dismiss';
    close.setAttribute('aria-label', 'Dismiss result');
    close.textContent = '✕';
    close.addEventListener('click', () => {
      renderResult([]);
      statusEl.textContent = 'READY';
    });
    banner.append(txt, close);
    cert.appendChild(banner);
    return cert;
  }

  function cancelHeavyAudit() {
    activeKey = null;
    syncCardHighlights(null);
    renderResult([]);
    statusEl.textContent = 'READY';
  }

  function syncCardHighlights(busyPct = null) {
    for (const [k, cell] of cellByKey) {
      cell.classList.toggle('is-done', verifiedStats.has(k));
      cell.classList.toggle('is-refused', refusedByKey.has(k) && !verifiedStats.has(k));
      cell.classList.toggle('is-active', k === activeKey && !verifiedStats.has(k));
    }
    for (const [k, { item, row, btn, decls, time }] of rowByKey) {
      const isAct = k === activeKey;
      const done = verifiedStats.get(k);
      const refused = !done && refusedByKey.has(k);
      row.classList.toggle('is-active', isAct);
      row.classList.toggle('is-verified', Boolean(done));
      const rec = done ? null : recordedFigures(item);
      decls.textContent = done ? fig(done.decls) : fig(rec.decls);
      decls.classList.toggle('is-cone', Boolean(rec?.isCone));
      decls.classList.toggle('is-rec', !done);
      time.textContent = done ? fmtMs(done.ms) : rec.time ?? MISSING;
      time.classList.toggle('is-rec', !done);
      let state = '';
      let text = 'VERIFY';
      if (isAct && busyPct !== null) {
        state = ' is-busy';
        text = busyPct >= 0 ? `${busyPct}%` : 'LOAD…';
      } else if (isAct && btn.classList.contains('is-busy') && !done && !refused) {
        continue; // an outside check (#control) ended while this one runs on
      } else if (done) {
        state = ' is-done';
        text = done.zero_axioms ? '✓ 0 AX' : Array.isArray(done.target_cone_axioms) ? `✓ ${done.target_cone_axioms.length} AX` : '✓';
      } else if (refused) {
        state = ' is-refused';
        text = '✗';
      }
      btn.className = `k-verify-btn${state}`;
      btn.textContent = text;
      btn.setAttribute('aria-label', `${done ? 'Verified, verify again' : refused ? 'Not proved, verify again' : 'Verify'}: ${item.decl}`);
    }
  }

  function syncExpandLabel() {
    if (!collapseAllBtn) return;
    collapseAllBtn.textContent = visibleProofs().some((it) => !expandedKeys.has(it.key || it.decl)) ? 'EXPAND ALL' : 'COLLAPSE ALL';
  }

  function buildMore(item) {
    const row = node('tr', 'k-more');
    const cell = node('td');
    cell.colSpan = 5;
    const sumWrap = node('div', 'k-more-sum');
    sumWrap.append(node('span', 'pq-zone-b', 'ZONE B · SUMMARY · NOT CHECKED BY LEAN'), document.createTextNode(` ${item.summary || MISSING}`));
    cell.append(sumWrap);
    const sigHost = node('div');
    cell.append(sigHost);
    loadVerifySigs().then((doc) => {
      const rec = doc?.sigs?.[item.key || item.decl] || doc?.by_key?.[item.key || item.decl] || doc?.by_decl?.[item.decl];
      const sigTxt = rec?.formal_type_pp || rec?.unfolded_signature;
      if (!sigTxt || !sigHost.isConnected) return;
      const pre = node('pre', 'k-pq-sig', sigTxt);
      sigHost.replaceChildren(node('div', 'lab-t c-pure', 'ZONE A · UNFOLDED LEAN TYPE SIGNATURE (KERNEL-CHECKED)'), pre);
      if (rec.checked_leaves != null && rec.total_leaves != null) {
        sigHost.append(node('div', 'md-prose-sub c-pure', `Certificate tree: ${rec.checked_leaves}/${rec.total_leaves} leaves checked${rec.live_neurons != null ? ` · ${rec.live_neurons} live neurons` : ''}`));
      }
    });
    const kv = node('div', 'kv-t');
    const line = (k, v, tipKey) => kv.append(node('span', '', k, tipKey), node('span', '', v));
    line('tier', item.tier || MISSING, 'kernel.more.tier');
    line('gzip → NDJSON', `${fmtBytes(item.gz_bytes)} → ${fmtBytes(item.raw_bytes)}`, 'kernel.col.size');
    line('wasm_profile', item.wasm_profile || MISSING, 'kernel.sum.profile');
    if (isHeavyAuditProfile(item)) line('peak RAM', heavyAuditRamLabel(item) ?? MISSING, 'kernel.pill.heavy');
    cell.append(kv);
    if (item.module && onOpenSource) {
      const src = node('button', 'btn btn-xs', 'LEAN SOURCE', 'kernel.btn.source');
      src.type = 'button';
      src.addEventListener('click', () => onOpenSource(item.module));
      cell.append(src);
    }
    row.append(cell);
    return row;
  }

  function showMore(key) {
    const entry = rowByKey.get(key);
    if (!entry) return;
    const open = expandedKeys.has(key);
    entry.name.setAttribute('aria-expanded', String(open));
    if (open && !entry.more) entry.row.after((entry.more = buildMore(entry.item)));
    if (entry.more) entry.more.hidden = !open;
  }

  function toggleRow(key) {
    if (!expandedKeys.delete(key)) expandedKeys.add(key);
    showMore(key);
    syncExpandLabel();
  }

  function renderProofList() {
    if (!listEl || !manifest) return;
    rowByKey.clear();
    const frag = document.createDocumentFragment();
    const items = visibleProofs();
    const shown = new Set(items.map((it) => it.key || it.decl));
    for (const [k, cell] of cellByKey) cell.classList.toggle('is-out', !shown.has(k));
    if (keyFilter?.keys?.size) {
      const bar = node('div', 'k-filter');
      bar.id = 'kernel-pillar-filter';
      const clr = node('button', 'btn btn-xs', 'SHOW ALL ✕');
      clr.type = 'button';
      clr.addEventListener('click', () => setKeyFilter(null));
      bar.append(node('span', '', `PILLAR FILTER · ${keyFilter.label} (${items.length} closure${items.length === 1 ? '' : 's'})`), clr);
      frag.appendChild(bar);
    }
    if (!items.length) {
      frag.appendChild(node('div', 'k-empty', 'No proof closures match the current filter.'));
      listEl.replaceChildren(frag);
      return;
    }
    const table = node('table', 't-t k-table');
    const head = node('tr');
    for (const [label, tipKey, cls] of [
      ['theorem', 'kernel.col.theorem', ''],
      ['decl', 'kernel.col.decls', 'r'],
      ['gzip', 'kernel.col.size', 'r'],
      ['t', 'kernel.col.time', 'r'],
      ['proves_target', 'kernel.col.result', 'r'],
    ]) {
      const th = node('th', cls, label, tipKey);
      th.scope = 'col';
      head.append(th);
    }
    const thead = node('thead');
    thead.append(head);
    const body = node('tbody');
    for (const item of items) {
      const key = item.key || item.decl;
      const row = node('tr', 'k-card');
      row.dataset.proofKey = key;

      const nameTd = node('td', 'k-name');
      const nameCell = node('div');
      nameTd.append(nameCell);
      const name = node('button', 'k-card-decl');
      name.type = 'button';
      const dot = item.decl.lastIndexOf('.') + 1;
      const short = node('span');
      for (const part of item.decl.slice(dot).split(/(?<=_)/)) short.append(part, node('wbr'));
      name.append(node('span', 'k-ns', item.decl.slice(0, dot)), short);
      name.addEventListener('click', () => toggleRow(key));
      nameCell.append(name);
      const marks = node('span', 'k-marks');
      if (item.zero_axioms === true) marks.append(node('span', 'c-pure', 'CIC_0', 'kernel.pill.cic0'));
      if (isHeavyAuditProfile(item)) {
        const heavy = node('span', 'c-sorry', heavyAuditRamLabel(item) ?? 'HEAVY', 'kernel.pill.heavy');
        heavy.dataset.tipLive = heavyRamTip(item);
        marks.append(heavy);
      }
      if (marks.firstChild) nameCell.append(marks);

      const decls = node('td', 'r k-decls');
      const time = node('td', 'r k-time');
      const act = node('td', 'r k-act');
      const btn = node('button', 'k-verify-btn', 'VERIFY');
      btn.type = 'button';
      if (isHeavyAuditProfile(item)) {
        btn.dataset.tipKey = 'kernel.verify.heavy';
        btn.dataset.tipLive = heavyRamTip(item);
      }
      btn.addEventListener('click', () => verifyProof(item));
      act.append(btn);
      row.append(nameTd, decls, node('td', 'r k-size', fmtBytes(item.gz_bytes)), time, act);
      body.append(row);
      rowByKey.set(key, { item, row, name, btn, decls, time, more: null });
      showMore(key);
    }
    table.append(thead, body);
    frag.append(table);
    listEl.replaceChildren(frag);
    syncCardHighlights();
  }

  function renderResult(htmlNodes) {
    resultEl.replaceChildren(...htmlNodes);
    if (htmlNodes.length) {
      resultEl.scrollTop = 0;
    }
  }

  /** The steps of one check, each with its amount and time, and the constants as the kernel gets through them. */
  function buildSteps(decl) {
    const box = node('div', 'k-prog');
    box.setAttribute('aria-live', 'off'); // changes 25 times a second
    const grid = node('div', 'k-steps');
    const rows = {};
    for (const [step, tipKey] of [['fetch', 'kernel.step.fetch'], ['gunzip', 'kernel.step.gunzip'], ['parse', 'kernel.step.parse'], ['check', 'kernel.step.check']]) {
      const what = node('span', '', MISSING);
      const ms = node('span', 'r', MISSING);
      const label = node('span', '', step, tipKey);
      grid.append(label, what, ms);
      rows[step] = { label, what, ms };
    }
    const bar = node('progress', 'k-bar');
    bar.max = 1;
    bar.value = 0;
    bar.setAttribute('aria-label', 'Declarations checked');
    const trace = node('ol', 'k-trace');
    trace.dataset.tipKey = 'kernel.step.const';
    box.append(node('div', 'fx-t k-prog-decl', decl), grid, bar, trace);
    const set = (step, state, what, ms) => {
      rows[step].label.className = state;
      if (what !== undefined) rows[step].what.textContent = what;
      if (ms !== undefined) rows[step].ms.textContent = ms;
    };
    set('fetch', 'is-now');
    let first = null;
    let rate;
    return {
      box,
      grid,
      set,
      progress(msg) {
        if (!first) {
          first = msg;
          set('parse', 'is-ok', `${fig(msg.total)} declarations`, fmtMs(msg.ms));
        }
        const spent = msg.ms - first.ms;
        if (msg.checked > first.checked && spent > 0) rate = (1000 * (msg.checked - first.checked)) / spent;
        const isEnd = msg.checked === msg.total;
        set('check', isEnd ? 'is-ok' : 'is-now', `${fig(msg.checked)} / ${fig(msg.total)} · ${fig(rate, (n) => Math.round(n).toLocaleString('en-US'))} decl/s`, fmtMs(spent));
        bar.value = msg.total ? msg.checked / msg.total : 0;
        if (msg.name) {
          const li = node('li');
          li.append(node('span', '', fig(msg.checked)), node('span', '', msg.name));
          trace.append(li);
          while (trace.children.length > 5) trace.firstChild.remove();
        }
      },
    };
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
      dismissBtn.addEventListener('click', cancelHeavyAudit);
      head.append(title, dismissBtn);

      const body = document.createElement('div');
      body.className = 'k-heavy-guard-body';
      body.textContent =
        `${item.decl} requires deep WHNF kernel reduction (${heavyRamTip(item)}) ` +
        `and is skipped by Verify All to prevent mobile browser OOM. Click below to run on a desktop CPU.`;

      const actions = document.createElement('div');
      actions.className = 'k-acts';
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
      cancelBtn.addEventListener('click', cancelHeavyAudit);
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

    refusedByKey.delete(myKey);
    const steps = buildSteps(item.decl);
    renderResult([steps.box]);

    drawerRun = new Promise((resolve) => {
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
              steps.set('fetch', 'is-ok', `kernel.wasm + ${fmtBytes(msg.gzBytes)} gzip`, fmtMs(msg.fetchMs));
              steps.set('gunzip', 'is-now');
            } else if (msg.stage === 'typechecking') {
              statusEl.textContent = 'TYPECHECKING';
              syncCardHighlights(0);
              steps.set('gunzip', 'is-ok', `${fmtBytes(msg.rawBytes)} NDJSON`, fmtMs(msg.decompressMs));
              steps.set('parse', 'is-now');
            }
          } else if (msg.type === 'progress') {
            const pct = msg.total ? Math.round((100 * msg.checked) / msg.total) : 0;
            statusEl.textContent = `CHECKING ${pct}%`;
            syncCardHighlights(pct);
            steps.progress(msg);
          } else if (msg.type === 'done') {
            pendingReqs.delete(myId);
            const r = msg.report;
            const t = msg.timings;
            const stats = extractReportStats(r, t.verifyMs);
            const proved = r.proves_target === true;
            const tier0 = proved && r.zero_axioms === true;
            statusEl.textContent = proved ? `VERIFIED · ${fmtMs(t.verifyMs)}` : 'FAILED';
            if (proved) recordVerifiedProof(myKey, stats);
            else {
              activeKey = null;
              refusedByKey.set(myKey, r.objection);
            }
            syncCardHighlights(null);

            const cert = bannerCert(
              proved ? 'ok' : 'err',
              proved
                ? `✓ KERNEL VERIFIED IN BROWSER (${fig(r.decls_checked)} declarations, 0 errors)`
                : `✗ ${r.ok ? 'NOT PROVED' : 'KERNEL REJECTED'}: ${r.objection || 'unknown error'}`
            );
            if (tier0) {
              const tier0Badge = document.createElement('div');
              tier0Badge.className = 'k-tier0-badge';
              tier0Badge.dataset.tipKey = 'kernel.tier0_badge';
              tier0Badge.textContent = 'TIER-0 · ZERO AXIOMS (PURE CIC)';
              cert.appendChild(tier0Badge);
            }

            if (r.target_type) {
              const tyLbl = document.createElement('div');
              tyLbl.className = 'lab-t';
              tyLbl.dataset.tipKey = 'kernel.type_sig';
              tyLbl.textContent = 'target_type';
              const pre = document.createElement('pre');
              pre.className = 'k-ty-pre';
              pre.textContent = r.target_type;
              cert.append(tyLbl, pre);
            }
            const unfoldedSlot = document.createElement('div');
            cert.appendChild(unfoldedSlot);
            loadVerifySigs().then((doc) => {
              const rec = doc?.sigs?.[myKey] || doc?.by_key?.[myKey] || doc?.by_decl?.[item.decl];
              const sigTxt = rec?.formal_type_pp || rec?.unfolded_signature;
              if (!sigTxt || !unfoldedSlot.isConnected) return;
              const ulbl = node('div', 'lab-t c-pure', 'ZONE A · UNFOLDED SIGNATURE & CERTIFICATE COVERAGE');
              const upre = node('pre', 'k-pq-sig', sigTxt);
              unfoldedSlot.replaceChildren(ulbl, upre);
              if (rec.checked_leaves != null && rec.total_leaves != null) {
                unfoldedSlot.append(node('div', 'md-prose-sub c-pure', `CertTree leaves: ${rec.checked_leaves}/${rec.total_leaves}${rec.live_neurons != null ? ` · Live neurons: ${rec.live_neurons}` : ''}`));
              }
            });

            const listed = (axioms, none) => (Array.isArray(axioms) ? axioms.join(', ') || none : 'axioms not reported');
            const coneAxiomsTxt = listed(stats.target_cone_axioms, '0 axioms');
            const coneCls = r.zero_axioms === true || (stats.target_cone_axioms?.length === 0 && stats.target_cone_quots === 0 && stats.target_cone_opaques === 0)
              ? 'c-pure'
              : 'c-ax';
            const kv = node('div', 'kv-t');
            const line = (k, tipKey, v, cls = '') => kv.append(node('span', '', k, tipKey), node('span', cls, String(v)));
            line('target', 'kernel.res.target', r.target_name || item.decl, r.target_found ? '' : 'c-ax');
            line('proves_target', 'kernel.res.proves', r.proves_target === true, proved ? 'c-pure' : 'c-ax');
            line('target_cone_axioms', 'kernel.res.cone_axioms', r.target_found ? coneAxiomsTxt : MISSING, proved ? coneCls : '');
            line(
              'target_cone',
              'kernel.res.cone',
              r.target_found ? `${fig(stats.target_cone_decls)} decl · ${plain(stats.target_cone_quots)} quot · ${plain(stats.target_cone_opaques)} opaque` : MISSING
            );
            line(
              'axioms (file)',
              'kernel.res.axioms',
              listed(r.axioms, r.zero_axioms === true ? '0 axioms · 0 quots · 0 opaques (pure CIC₀)' : '0 axioms (file)'),
              r.standard_axioms_only || r.zero_axioms === true ? '' : 'c-ax'
            );
            line(
              'decls_checked',
              'kernel.res.decls',
              `${fig(r.decls_checked)} = ${plain(r.theorems)} thm + ${plain(r.definitions)} def + ${plain(r.inductives)} ind + ${plain(r.constructors)} ctor + ${plain(r.recursors)} rec + ${plain(r.quots)} quot + ${plain(r.opaques)} opaque${r.axioms?.length ? ` + ${r.axioms.length} ax` : ''}`
            );
            line('expr / level / name', 'kernel.res.nodes', `${fig(r.expr_nodes)} / ${fig(r.level_nodes)} / ${fig(r.name_nodes)}`);
            line('target_is_proof · AST', 'kernel.res.ast', `${r.target_is_proof} · ${fig(r.target_ast_nodes)} nodes`);
            line('engine', 'kernel.sum.engine', r.engine);
            line('export', 'kernel.sum.export', `${r.exporter} v${r.format_version} · Lean ${r.lean_version}`);
            line('verify_ndjson / total', 'kernel.res.time', `${fmtMs(t.verifyMs)} / ${fmtMs(t.totalMs)}`, 'c-live');
            // The steps stay on the certificate, with their times.
            cert.append(steps.grid, kv);

            if (proved) {
              const actRow = document.createElement('div');
              actRow.className = 'k-acts';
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
              const loadReceipt = () => import(assetUrl('./receipt_card.js'));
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

      w.postMessage({ id: myId, url: item.url, targetDecl: item.decl, names: true });
    });
    return drawerRun;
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
