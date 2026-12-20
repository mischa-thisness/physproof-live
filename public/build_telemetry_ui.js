// PhysProof Live — Strictly Lazy #telemetry Cloud Compute Build Deck Renderer
// Loaded strictly on demand via import(liveAssetUrl('/build_telemetry_ui.js')) ONLY when #telemetry opens.
// Keeps #live (~86 KB lighter) and cold-boot #index completely free of telemetry build-deck DOM code.

export function createBuildTelemetryDeck(d) {
  const {
    ctx,
    el,
    SVG_NS,
    createTelIcon,
    createColabLogoSvg,
    resolveMachineBrand,
    createMachineBrandLogoSvg,
    classifyMachineSpec,
    createGeoFlagPair,
    resolveZoneGeoMeta,
    analyzeComputeBuild,
    analyzeFleetRuns,
    computeSparkTimeAxis,
    findSampleAtFrac,
    resolveCuPerHr,
    shortRigCpuModel,
    shortColabHw,
    shortColabGeo,
    shortRunId,
    fmtDurationS,
    fmtLiveClockOnly,
    fmtCompactSpanS,
    fmtNum,
    fmtClock,
    fmtDateClock,
    effectiveRunStatus,
    applyFreshGlow,
    drawSparkline,
    renderSparkTimeAxis,
    buildSnapshotsByRunId,
    bgBuildFetching,
    putBuildSnapshot,
    selectBuildRun,
    builtWallByMod,
    recentMainTraceEvents,
    getSelectedBuildRunId,
    getCurrentRenderedBuild,
  } = d;

  const buildRunSelectEl = el('build-run-select');
  const colabHeroHdrSpan = document.querySelector('#tel-colab-hero .tel-sec-hdr > span:first-child');
  if (colabHeroHdrSpan && createColabLogoSvg && !colabHeroHdrSpan.querySelector('.colab-logo-svg')) {
    const logo = createColabLogoSvg('colab-logo-svg tel-colab-hero-logo');
    colabHeroHdrSpan.insertBefore(logo, colabHeroHdrSpan.firstChild);
  }
  const buildRunBadgeEl = el('build-run-badge');
  const buildCompareBtn = el('build-compare-toggle');
  const buildCompareGridEl = el('build-compare-grid');
  const buildInstanceTabsEl = el('build-instance-tabs');
  const buildAnalyticsStripEl = el('build-analytics-strip');
  const buildSpecGridEl = el('build-spec-grid');
  const buildModBarEl = el('build-mod-bar');
  const buildModulesBodyEl = el('build-modules-body');
  const buildProfilerTopEl = el('build-profiler-top');
  const buildAnalysisDeckEl = el('build-analysis-deck');
  const buildSparkCpuEl = el('build-spark-cpu');
  const buildSparkRamEl = el('build-spark-ram');
  const buildSparkIoEl = el('build-spark-io');
  const spCpuValEl = el('sp-cpu-val');
  const spRamValEl = el('sp-ram-val');
  const spIoValEl = el('sp-io-val');
  const spCpuAxisEl = el('sp-cpu-axis');
  const spRamAxisEl = el('sp-ram-axis');
  const spIoAxisEl = el('sp-io-axis');

  let userStackPref = null;
  const pinnedStackRunIds = new Set();
  let telTailEvents = [];
  let telTailFetchedAt = 0;
  let telTailFetching = false;
  let lastBuildAnalysisRenderSig = '';
  let lastBuildStackRenderSig = '';
  let stackedFleetState = null;
  let buildKpiNodes = null;
  let buildModFilter = 'all';
  let lastBuildRunsSig = '';
  let lastBuildModRenderSig = '';
  let lastBuildSpecRenderSig = '';
  let lastBuildProfRenderSig = '';
  let seenBuildRunId = '';
  const seenBuildModKeys = new Map();
  const buildModFreshAt = new Map();

  function syncBuildInstanceTabs(build) {
    const runs = Array.isArray(build?.recent_runs) ? build.recent_runs : [];
    const totalArchivedRuns = Math.max(runs.length, Number(build?.total_runs) || 0);
    const curId = getSelectedBuildRunId() || build?.run_id || '';
    const liveRuns = runs
      .filter((r) => effectiveRunStatus(r) === 'running')
      .sort((a, b) => (a.started_at || 0) - (b.started_at || 0) || a.run_id.localeCompare(b.run_id));

    if (buildInstanceTabsEl) {
      const curRunSummary = runs.find((r) => r.run_id === curId) || null;
      const viewingArchived = Boolean(curRunSummary && effectiveRunStatus(curRunSummary) !== 'running');
      buildInstanceTabsEl.hidden = false;
      if (!liveRuns.length && !viewingArchived) {
        const sum = document.createElement('div');
        sum.className = 'build-inst-summary';
        sum.textContent = totalArchivedRuns > 0
          ? `0 LIVE · ${fmtNum(totalArchivedRuns)} archived`
          : '0 LIVE · awaiting active Colab instances';
        buildInstanceTabsEl.replaceChildren(sum);
      } else {
        const frag = document.createDocumentFragment();
        const nowMs = Date.now();
        let totalCuHr = 0;

        const makeTabBtn = (r, isLive) => {
          const isActive = r.run_id === curId;
          const cached = buildSnapshotsByRunId.get(r.run_id);
          const lastSmp = cached?.samples?.length ? cached.samples[cached.samples.length - 1] : null;
          const cpuPct = lastSmp ? lastSmp.cpu_pct : r.last_cpu_pct;
          const ramUsed = lastSmp ? lastSmp.ram_used_gb : r.last_ram_used_gb;
          const ramTot = lastSmp?.ram_total_gb || cached?.host?.ram_total_gb || r.ram_total_gb || 0;
          const modCnt = cached?.modules ? Math.max(cached.modules.length, r.module_count || 0) : r.module_count || 0;
          const elapsedS = r.elapsed_s > 0
            ? r.elapsed_s
            : r.started_at
              ? Math.max(0, ((r.finished_at || r.updated_at || nowMs) - r.started_at) / 1000)
              : 0;
          const mergedHost = cached?.host ? { ...r, ...cached.host } : r;
          const hw = shortColabHw(mergedHost);
          const geo = shortColabGeo(mergedHost);
          const mach = classifyMachineSpec(mergedHost);
          const st = effectiveRunStatus(r);
          if (isLive) totalCuHr += resolveCuPerHr(r, mergedHost, 0.26);

          const btn = document.createElement('button');
          btn.type = 'button';
          btn.role = 'tab';
          btn.className = `build-inst-tab${isActive ? ' active' : ''}${isLive ? '' : ' is-archived'}`;
          btn.dataset.runId = r.run_id;
          btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
          btn.title = `${r.run_id} · ${st.toUpperCase()} · ${mach.shortKind} ${hw}${geo ? ` · ${geo}` : ''} · target: ${r.target || 'PhysProof'}`;

          const top = document.createElement('span');
          top.className = 'bit-top';
          const dot = document.createElement('span');
          dot.className = isLive ? 'dot streaming' : 'dot';
          const idEl = document.createElement('span');
          idEl.className = 'bit-id';
          idEl.textContent = isLive ? shortRunId(r.run_id) : `${st.toUpperCase()} · ${shortRunId(r.run_id)}`;
          const hwEl = document.createElement('span');
          hwEl.className = 'bit-hw';
          const poolTag = mergedHost.compute_pool ? ` · ${mergedHost.compute_pool}` : '';
          hwEl.textContent = `${hw}${poolTag}`;
          const brand = resolveMachineBrand?.(mergedHost) || '';
          const tabIco = createMachineBrandLogoSvg?.(brand, brand === 'colab' ? 'rit-logo' : 'rit-brand-logo')
            || createTelIcon(mach.icon, `tel-ico-sm ${mach.tone}`);
          top.append(dot, tabIco, idEl, hwEl);
          const tabFlags = createGeoFlagPair(mergedHost);
          if (tabFlags) top.appendChild(tabFlags);
          if (geo) {
            const geoEl = document.createElement('span');
            geoEl.className = 'bit-geo';
            geoEl.textContent = geo;
            top.appendChild(geoEl);
          }

          const sub = document.createElement('span');
          sub.className = 'bit-sub';
          const bits = [];
          if (modCnt > 0) {
            const ms = document.createElement('span');
            ms.className = 'bit-mods';
            ms.textContent = `${fmtNum(modCnt)}m`;
            bits.push(ms);
          }
          if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) {
            const cs = document.createElement('span');
            cs.className = 'bit-cpu';
            cs.textContent = `${Math.round(cpuPct)}% CPU`;
            bits.push(cs);
          }
          if (typeof ramUsed === 'number' && Number.isFinite(ramUsed) && ramTot > 0) {
            bits.push(document.createTextNode(`${ramUsed.toFixed(1)}/${Math.round(ramTot)}GB`));
          }
          if (elapsedS > 0) {
            bits.push(document.createTextNode(fmtDurationS(elapsedS)));
          }
          for (let i = 0; i < bits.length; i++) {
            if (i > 0) sub.appendChild(document.createTextNode(' · '));
            sub.appendChild(bits[i]);
          }
          if (!bits.length) sub.textContent = r.target || 'awaiting samples…';

          btn.append(top, sub);
          btn.addEventListener('click', () => selectBuildRun(r.run_id));
          return btn;
        };

        for (const r of liveRuns) frag.appendChild(makeTabBtn(r, true));
        if (viewingArchived && curRunSummary) frag.appendChild(makeTabBtn(curRunSummary, false));

        // Fill center space of Machine Header Bar with active machine hardware ribbon + State/Country SVG flags
        const activeSnap = buildSnapshotsByRunId.get(curId) || (build?.run_id === curId ? build : null) || build;
        const activeHost = { run_id: curId, ...(curRunSummary || {}), ...(activeSnap?.host || {}) };
        if (Object.keys(activeHost).length > 0) {
          const aMach = classifyMachineSpec(activeHost);
          const aGeo = resolveZoneGeoMeta(activeHost);
          const banner = document.createElement('div');
          banner.className = 'build-inst-banner';

          const pill = document.createElement('span');
          pill.className = `bib-pill ${aMach.tone}`;
          const pillTitle = activeHost.machine_type ? `${aMach.shortKind} · ${activeHost.machine_type}` : `${aMach.shortKind} · ${aMach.label}`;
          const pillStrong = document.createElement('strong');
          pillStrong.textContent = aMach.shortKind;
          pill.append(
            createTelIcon(aMach.icon, `tel-ico ${aMach.tone}`),
            pillStrong,
            document.createTextNode(activeHost.machine_type ? ` · ${activeHost.machine_type}` : ` · ${aMach.label}`)
          );
          pill.dataset.tipKey = 'colab.banner.tier';
          pill.dataset.tipLive = `${activeHost.provider || 'Google Colab'} · ${pillTitle}`;
          banner.appendChild(pill);

          const addSep = (cls = '') => {
            const sp = document.createElement('span');
            sp.className = cls ? `bib-sep ${cls}` : 'bib-sep';
            sp.textContent = '·';
            banner.appendChild(sp);
          };

          const cpuShort = shortRigCpuModel(activeHost.cpu_model);
          const l3m = /L3\s+([\d.]+)\s*(MiB|MB|KiB|KB)/i.exec(String(activeHost.cpu_cache || ''));
          const l3Short = l3m ? `${Math.round(parseFloat(l3m[1]))}${l3m[2][0].toUpperCase()} L3` : '';
          if (cpuShort || activeHost.cpu_cores) {
            const gCpu = document.createElement('span');
            gCpu.className = 'bib-spec-grp';
            gCpu.dataset.tipKey = 'colab.banner.cpu';
            gCpu.appendChild(createTelIcon('cpu', 'tel-ico-sm is-cpu'));
            const stCpu = document.createElement('strong');
            stCpu.textContent = cpuShort || `${activeHost.cpu_cores} vCPU`;
            gCpu.appendChild(stCpu);
            const cpuMeta = [
              activeHost.cpu_cores ? `${activeHost.cpu_cores}c` : '',
              l3Short,
              activeHost.cpu_mhz ? `${(Number(activeHost.cpu_mhz) / 1000).toFixed(1)}GHz` : '',
            ].filter(Boolean).join(' · ');
            if (cpuMeta) gCpu.appendChild(document.createTextNode(` (${cpuMeta})`));
            banner.appendChild(gCpu);
          }

          if (activeHost.ram_total_gb) {
            addSep();
            const gRam = document.createElement('span');
            gRam.className = 'bib-spec-grp';
            gRam.dataset.tipKey = 'colab.banner.ram';
            gRam.appendChild(createTelIcon('ram', 'tel-ico-sm is-gpu'));
            const stRam = document.createElement('strong');
            stRam.textContent = `${Math.round(Number(activeHost.ram_total_gb))}G`;
            gRam.append(stRam, document.createTextNode(' RAM'));
            banner.appendChild(gRam);
          }

          if (activeHost.disk_total_gb) {
            addSep('bib-hide-md');
            const gDisk = document.createElement('span');
            gDisk.className = 'bib-spec-grp bib-hide-md';
            gDisk.dataset.tipKey = 'colab.banner.disk';
            gDisk.appendChild(createTelIcon('disk', 'tel-ico-sm'));
            gDisk.appendChild(document.createTextNode(
              activeHost.disk_free_gb != null
                ? `${Math.round(Number(activeHost.disk_free_gb))}/${Math.round(Number(activeHost.disk_total_gb))}G disk`
                : `${Math.round(Number(activeHost.disk_total_gb))}G disk`
            ));
            banner.appendChild(gDisk);
          }

          const distroShort = String(activeHost.distro || '').replace(/^Ubuntu\s+/i, 'Ubuntu ').split(/\s+LTS/i)[0].trim();
          const leanShort = String(activeHost.lean_version || '').replace(/^Lean\s*\(version\s*/i, 'Lean ').replace(/,.*$/, '').replace(/\)$/, '').trim();
          if (distroShort || leanShort) {
            addSep('bib-hide-md');
            const gOs = document.createElement('span');
            gOs.className = 'bib-spec-grp bib-hide-md';
            gOs.dataset.tipKey = 'colab.banner.os';
            gOs.appendChild(createTelIcon('os', 'tel-ico-sm'));
            gOs.appendChild(document.createTextNode([distroShort, leanShort].filter(Boolean).join(' · ')));
            banner.appendChild(gOs);
          }

          const bFlags = createGeoFlagPair(activeHost);
          const zoneLabel = [
            activeHost.gcp_region || activeHost.gcp_zone || (aGeo.stateName ? `${aGeo.stateName}${aGeo.country ? `, ${aGeo.country}` : ''}` : ''),
            activeHost.edge_colo ? `CF ${activeHost.edge_colo}` : '',
            activeHost.asn || '',
          ].filter(Boolean).join(' · ');
          if (bFlags || zoneLabel) {
            addSep();
            const gGeo = document.createElement('span');
            gGeo.className = 'bib-spec-grp';
            gGeo.dataset.tipKey = 'colab.banner.geo';
            if (bFlags) gGeo.appendChild(bFlags);
            if (zoneLabel) {
              const zStrong = document.createElement('strong');
              zStrong.textContent = zoneLabel;
              gGeo.appendChild(zStrong);
            }
            banner.appendChild(gGeo);
          }
          frag.appendChild(banner);
        }

        const sum = document.createElement('div');
        sum.className = 'build-inst-summary';
        if (liveRuns.length > 0) {
          const stEl = document.createElement('strong');
          stEl.textContent = `${liveRuns.length} LIVE`;
          const cuEl = document.createElement('span');
          cuEl.className = 'bis-cu';
          cuEl.textContent = `${totalCuHr.toFixed(2)} CU/hr ($${(totalCuHr * 0.1).toFixed(3)}/hr)`;
          sum.append(createTelIcon('bolt', 'tel-ico-sm is-tpu'), stEl, document.createTextNode(' · '), cuEl);
        } else {
          sum.append(createTelIcon('cloud', 'tel-ico-sm'), document.createTextNode(`0 LIVE · ${fmtNum(totalArchivedRuns)} archived`));
        }
        frag.appendChild(sum);
        const prevScrollLeft = buildInstanceTabsEl.scrollLeft || 0;
        buildInstanceTabsEl.replaceChildren(frag);
        if (prevScrollLeft > 0) buildInstanceTabsEl.scrollLeft = prevScrollLeft;
      }
    }

  }

  function syncBuildRunSelector(build) {
    if (!buildRunSelectEl || !build || ctx.getCurrentMode() !== 'telemetry') return;
    const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
    if (!runs.length) {
      buildRunSelectEl.hidden = true;
      lastBuildRunsSig = '';
      return;
    }
    buildRunSelectEl.hidden = false;
    if (typeof document !== 'undefined' && document.activeElement === buildRunSelectEl && lastBuildRunsSig) return;
    const curId = getSelectedBuildRunId() || build.run_id;
    let sig = curId;
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      sig += `|${r.run_id}:${effectiveRunStatus(r)}:${r.sample_count != null ? Math.floor(r.sample_count / 10) : ''}`;
    }
    if (sig === lastBuildRunsSig) return;
    lastBuildRunsSig = sig;
    const frag = document.createDocumentFragment();
    for (const r of runs) {
      const opt = document.createElement('option');
      opt.value = r.run_id;
      const when = r.started_at ? fmtDateClock(r.started_at, false) : '';
      const smps = r.sample_count != null ? ` · ${r.sample_count}s` : '';
      const geo = r.edge_colo ? ` · ${r.edge_colo}` : '';
      opt.textContent = `${r.run_id} (${effectiveRunStatus(r).toUpperCase()}${geo}${smps} · ${when})`;
      if (r.run_id === curId) opt.selected = true;
      frag.appendChild(opt);
    }
    buildRunSelectEl.replaceChildren(frag);
  }

  function renderBuildModulesTable(build, fromHistorySelect = false) {
    if (!buildModulesBodyEl || !build) return;
    const rawMods = Array.isArray(build.modules) ? build.modules : [];
    const effBuildStatus = effectiveRunStatus(build);
    const isRunning = effBuildStatus === 'running';
    const stdAxioms = new Set(['propext', 'Classical.choice', 'Quot.sound']);

    const chrono = rawMods
      .map((m, idx) => ({ m, idx }))
      .sort((a, b) => (a.m.ts || 0) - (b.m.ts || 0) || (a.m.id || 0) - (b.m.id || 0) || a.idx - b.idx);
    const estDeltaByIdx = new Map();
    let prevTs = build.started_at || 0;
    for (const item of chrono) {
      const ts = item.m.ts || 0;
      if (!item.m.elapsed_ms && ts > 0 && prevTs > 0 && ts >= prevTs) {
        estDeltaByIdx.set(item.idx, Math.min(600000, ts - prevTs));
      }
      if (ts > 0) prevTs = ts;
    }

    const rawTargets = String(build.target || '')
      .split(/\s*\+\s*|\s+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const targetMatchSet = new Set(rawTargets);
    const isRootTargetMod = (modName) => {
      if (!modName || !rawTargets.length) return false;
      if (targetMatchSet.has(modName)) return true;
      for (const tg of rawTargets) {
        if (modName === tg || modName.endsWith(`.${tg}`)) return true;
      }
      return false;
    };

    let okCnt = 0;
    let failCnt = 0;
    let customAxCnt = 0;
    let wallTimedCnt = 0;
    let leanProfiledCnt = 0;
    let rootModCnt = 0;
    for (const m of rawMods) {
      if (m.status === 'failed') failCnt++;
      else okCnt++;
      if (m.elapsed_ms > 0) wallTimedCnt++;
      if (m.elab_ms > 0 || m.kernel_ms > 0 || m.heartbeats > 0) leanProfiledCnt++;
      if (isRootTargetMod(m.module)) rootModCnt++;
      const axList = Array.isArray(m.axioms) ? m.axioms : [];
      if (axList.some((a) => !stdAxioms.has(a))) customAxCnt++;
    }

    if (buildModBarEl) {
      const bFrag = document.createDocumentFragment();
      const pills = document.createElement('div');
      pills.className = 'build-mod-pills';
      const defs = [
        ['all', `ALL COMPILED (${rawMods.length})`],
        ...(rawTargets.length ? [['roots', `ROOT TARGETS (${rootModCnt}/${rawTargets.length})`]] : []),
        ['failed', `FAILED (${failCnt})`],
        ['custom_ax', `CUSTOM AX (${customAxCnt})`],
        ['slowest', leanProfiledCnt ? 'SLOWEST (PROFILER)' : wallTimedCnt ? 'SLOWEST (WALL)' : 'SLOWEST (ΔT)'],
      ];
      for (const [key, lbl] of defs) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn-xs' + (buildModFilter === key ? ' active' : '');
        b.textContent = lbl;
        b.addEventListener('click', () => {
          buildModFilter = key;
          renderBuildModulesTable(getCurrentRenderedBuild() || build, true);
        });
        pills.appendChild(b);
      }
      const summarySpan = document.createElement('span');
      summarySpan.className = 'build-mod-summary';
      summarySpan.dataset.tipKey = 'colab.mod_summary';
      const timingNote = leanProfiledCnt > 0
        ? `${leanProfiledCnt} Lean-profiled`
        : wallTimedCnt > 0
          ? `${wallTimedCnt} wall-timed · pass --profile for elab/kernel`
          : 'arrival ~Δt (pass --profile for Lean elab/kernel)';
      const graphSummary = rawTargets.length
        ? `${rawTargets.length} requested target${rawTargets.length === 1 ? '' : 's'} → ${fmtNum(rawMods.length)} compiled (${okCnt} ok · ${failCnt} failed · ${timingNote})`
        : `${okCnt} ok · ${failCnt} failed · ${timingNote}`;
      summarySpan.append(createTelIcon('tree', 'tel-ico-sm'), document.createTextNode(graphSummary));
      bFrag.append(pills, summarySpan);
      buildModBarEl.replaceChildren(bFrag);
    }

    let decorated = rawMods.map((m, idx) => ({
      m,
      idx,
      estMs: estDeltaByIdx.get(idx) || 0,
      hasCustomAx: Array.isArray(m.axioms) && m.axioms.some((a) => !stdAxioms.has(a)),
      isRootTarget: isRootTargetMod(m.module),
    }));

    if (buildModFilter === 'roots') {
      decorated = decorated.filter((x) => x.isRootTarget);
    } else if (buildModFilter === 'failed') {
      decorated = decorated.filter((x) => x.m.status === 'failed');
    } else if (buildModFilter === 'custom_ax') {
      decorated = decorated.filter((x) => x.hasCustomAx);
    }

    if (buildModFilter === 'slowest') {
      decorated.sort(
        (a, b) =>
          (b.m.elapsed_ms || b.estMs) - (a.m.elapsed_ms || a.estMs) ||
          (b.m.ts || b.m.id || 0) - (a.m.ts || a.m.id || 0)
      );
    } else {
      decorated.sort((a, b) => (b.m.ts || b.m.id || 0) - (a.m.ts || a.m.id || 0) || b.idx - a.idx);
    }

    const runKey = build.run_id || 'current';
    const isSameRun = !fromHistorySelect && seenBuildRunId === runKey;
    if (!isSameRun && !fromHistorySelect) {
      seenBuildRunId = runKey;
      seenBuildModKeys.clear();
      buildModFreshAt.clear();
    }
    const nowMs = performance.now();
    if (!fromHistorySelect) {
      for (const { m } of decorated) {
        const mk = `${runKey}:${m.module}`;
        const sig = `${m.status || 'ok'}:${m.elapsed_ms || 0}:${m.ts || m.id || 0}`;
        const prevSig = seenBuildModKeys.get(mk);
        if (isSameRun && prevSig !== sig) {
          buildModFreshAt.set(mk, nowMs);
        }
        seenBuildModKeys.set(mk, sig);
      }
      if (!isSameRun && isRunning && decorated.length) {
        buildModFreshAt.set(`${runKey}:${decorated[0].m.module}`, nowMs - 650);
      }
    }

    const mFrag = document.createDocumentFragment();
    if (!decorated.length) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 8;
      td.textContent = rawMods.length
        ? `No modules match filter "${buildModFilter}".`
        : 'No compiled module telemetry recorded yet.';
      tr.appendChild(td);
      mFrag.appendChild(tr);
    } else {
      for (const { m, estMs, hasCustomAx, isRootTarget } of decorated) {
        const tr = document.createElement('tr');
        const mk = `${runKey}:${m.module}`;
        if (applyFreshGlow(tr, buildModFreshAt, mk, 'tr-fresh')) {
          if (m.status === 'ok') tr.classList.add('tr-fresh-pure');
          else if (m.status === 'failed') tr.classList.add('tr-fresh-ax');
        }
        const tdMod = document.createElement('td');
        const modBtn = document.createElement('button');
        modBtn.type = 'button';
        modBtn.className = 'build-mod-link';
        modBtn.textContent = m.module;
        modBtn.title = m.ts
          ? `${m.module} · completed ${fmtDateClock(m.ts, true)} — click for beautified Lean Viewer`
          : `${m.module} — click for beautified Lean Viewer`;
        modBtn.addEventListener('click', () => ctx.openLeanViewer?.(m.module));
        tdMod.appendChild(modBtn);
        if (rawTargets.length) {
          const roleEl = document.createElement('span');
          roleEl.className = isRootTarget ? 'build-mod-role is-root' : 'build-mod-role is-dep';
          roleEl.dataset.tipKey = 'colab.mod_role';
          roleEl.textContent = isRootTarget ? 'ROOT' : 'DEP';
          roleEl.dataset.tipLive = isRootTarget
            ? 'Directly requested lake build target'
            : 'Transitive upstream Lean 4 dependency compiled for requested build targets';
          tdMod.appendChild(roleEl);
        }
        const tdPh = document.createElement('td');
        tdPh.textContent = m.ts
          ? `${(m.phase || 'compile').toUpperCase()} · ${fmtDateClock(m.ts, true)}`
          : (m.phase || 'compile').toUpperCase();
        const tdWall = document.createElement('td');
        tdWall.className = 'num';
        const parsedWallMs = !m.elapsed_ms ? builtWallByMod.get(m.module)?.ms || 0 : 0;
        const shownWallMs = m.elapsed_ms || parsedWallMs;
        if (shownWallMs > 0) {
          tdWall.textContent = shownWallMs >= 1000 ? `${(shownWallMs / 1000).toFixed(2)}s` : `${Math.round(shownWallMs)}ms`;
          if (parsedWallMs > 0) {
            tdWall.dataset.tipKey = 'colab.mod_wall';
            tdWall.dataset.tipLive = 'Parsed from Lake Built duration in live feed';
          }
        } else if (estMs > 0) {
          tdWall.textContent = `~${estMs >= 1000 ? `${(estMs / 1000).toFixed(1)}s` : `${Math.round(estMs)}ms`}`;
          tdWall.dataset.tipKey = 'colab.mod_wall';
          tdWall.dataset.tipLive = 'Arrival delta from previous module completion';
          tdWall.style.color = 'var(--ink-2)';
        } else {
          tdWall.textContent = '—';
        }
        const tdElab = document.createElement('td');
        tdElab.className = 'num';
        tdElab.textContent = m.elab_ms ? `${m.elab_ms.toFixed(0)}ms` : '—';
        const tdKern = document.createElement('td');
        tdKern.className = m.kernel_ms ? 'num c-pure' : 'num';
        tdKern.textContent = m.kernel_ms ? `${m.kernel_ms.toFixed(0)}ms` : '—';
        const tdHb = document.createElement('td');
        tdHb.className = 'num';
        tdHb.textContent = m.heartbeats ? fmtNum(m.heartbeats) : '—';
        const tdAx = document.createElement('td');
        const axList = Array.isArray(m.axioms) ? m.axioms : [];
        tdAx.className = axList.length ? (hasCustomAx ? 'ax-custom' : 'ax-ok') : '';
        tdAx.dataset.tipKey = 'colab.mod_axioms';
        tdAx.textContent = axList.length ? axList.join(', ') : 'standard/none';
        tdAx.dataset.tipLive = tdAx.textContent;
        const tdSt = document.createElement('td');
        tdSt.className = m.status === 'ok' ? 'c-pure' : m.status === 'failed' ? 'c-ax' : 'c-live';
        tdSt.textContent = (m.status || 'ok').toUpperCase();
        tr.append(tdMod, tdPh, tdWall, tdElab, tdKern, tdHb, tdAx, tdSt);
        mFrag.appendChild(tr);
      }
    }
    buildModulesBodyEl.replaceChildren(mFrag);
  }

  function renderTelemetryDeckBody(build, fromHistorySelect = false) {
    syncBuildRunSelector(build);
    const meta = ctx.getMeta();
    const h = build.host || {};
    const sm = build.summary || {};
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const mods = Array.isArray(build.modules) ? build.modules : [];
    const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
    const last = samples.length ? samples[samples.length - 1] : null;
    const first = samples.length ? samples[0] : null;
    const effBuildStatus = effectiveRunStatus(build);
    const isRunning = effBuildStatus === 'running';

    const startMs = build.started_at || (first?.ts || 0);
    const endMs = build.finished_at || build.updated_at || (last?.ts || 0);
    const derivedElapsedS = sm.elapsed_s
      ? Number(sm.elapsed_s)
      : startMs && endMs && endMs >= startMs
        ? (endMs - startMs) / 1000
        : samples.length
          ? samples.length * 0.5
          : 0;
    const cuPerHr = resolveCuPerHr(sm, { ...h, run_id: build.run_id }, 0.26);
    const estCu = cuPerHr === 0 ? 0 : sm.cu_consumed != null ? Number(sm.cu_consumed) : (derivedElapsedS / 3600) * cuPerHr;
    const estUsd = cuPerHr === 0 ? 0 : sm.usd_consumed != null ? Number(sm.usd_consumed) : estCu * 0.1;

    let avgCpu = 0;
    let peakCpu = 0;
    let satSamples = 0;
    let avgRam = 0;
    let peakRam = 0;
    let peakLoad = 0;
    let peakDiskR = 0;
    let peakDiskW = 0;
    let peakNetRx = 0;
    let peakNetTx = 0;
    let peakIo = 0;
    let totalDiskMb = 0;
    let totalNetMb = 0;
    const ramCap = last?.ram_total_gb || h.ram_total_gb || 51;

    const cpuSeries = samples.length ? new Float64Array(samples.length) : null;
    const ramSeries = samples.length ? new Float64Array(samples.length) : null;
    const diskIoSeries = samples.length ? new Float64Array(samples.length) : null;
    const netIoSeries = samples.length ? new Float64Array(samples.length) : null;

    if (samples.length) {
      let sumCpu = 0;
      let sumRam = 0;
      for (let i = 0; i < samples.length; i++) {
        const s = samples[i];
        const dtS = i > 0 && s.ts && samples[i - 1].ts ? Math.min(5, Math.max(0.1, (s.ts - samples[i - 1].ts) / 1000)) : 0.5;
        const cpu = s.cpu_pct || 0;
        const ram = s.ram_used_gb || 0;
        cpuSeries[i] = cpu;
        ramSeries[i] = ram;
        sumCpu += cpu;
        if (cpu > peakCpu) peakCpu = cpu;
        if (cpu >= 80) satSamples++;
        sumRam += ram;
        if (ram > peakRam) peakRam = ram;
        if ((s.load1 || 0) > peakLoad) peakLoad = s.load1 || 0;
        const dr = s.disk_r_mbs || 0;
        const dw = s.disk_w_mbs || 0;
        const nr = s.net_rx_mbs || 0;
        const nt = s.net_tx_mbs || 0;
        const dTot = dr + dw;
        const nTot = nr + nt;
        diskIoSeries[i] = dTot;
        netIoSeries[i] = nTot;
        if (dTot + nTot > peakIo) peakIo = dTot + nTot;
        if (dr > peakDiskR) peakDiskR = dr;
        if (dw > peakDiskW) peakDiskW = dw;
        if (nr > peakNetRx) peakNetRx = nr;
        if (nt > peakNetTx) peakNetTx = nt;
        totalDiskMb += dTot * dtS;
        totalNetMb += nTot * dtS;
      }
      avgCpu = sumCpu / samples.length;
      avgRam = sumRam / samples.length;
    }

    const okMods = mods.filter((m) => m.status !== 'failed').length;
    const failMods = mods.length - okMods;
    const modPerMin = derivedElapsedS > 5 && mods.length ? (mods.length / (derivedElapsedS / 60)) : 0;
    const stdAxioms = new Set(['propext', 'Classical.choice', 'Quot.sound']);
    const customAxMods = mods.filter((m) => Array.isArray(m.axioms) && m.axioms.some((a) => !stdAxioms.has(a))).length;

    if (buildRunBadgeEl) {
      const badgeParts = [
        build.run_id,
        effBuildStatus.toUpperCase(),
        derivedElapsedS > 0 ? fmtDurationS(derivedElapsedS) : '',
        cuPerHr === 0 ? 'LOCAL · 0 CU' : estCu > 0 ? `${estCu.toFixed(4)} CU ($${estUsd.toFixed(4)})` : '',
      ].filter(Boolean);
      buildRunBadgeEl.textContent = badgeParts.join(' · ');
    }

    if (samples.length) {
      const telAxis = computeSparkTimeAxis(samples, startMs, endMs);
      const tsAll = samples.map((x) => Number(x.ts || 0));
      const cpuTxt = `now ${last.cpu_pct.toFixed(1)}% · avg ${avgCpu.toFixed(0)}% · peak ${peakCpu.toFixed(0)}% · load ${last.load1.toFixed(2)}`;
      const ramTxt = `now ${last.ram_used_gb.toFixed(2)}/${ramCap.toFixed(1)} GB · peak ${peakRam.toFixed(2)} GB`;
      const ioTxt = `disk ${(last.disk_r_mbs + last.disk_w_mbs).toFixed(1)} · net ${(last.net_rx_mbs + last.net_tx_mbs).toFixed(1)} · peak ${peakIo.toFixed(1)} MB/s`;
      spCpuValEl.textContent = cpuTxt;
      spCpuValEl.title = cpuTxt;
      spRamValEl.textContent = ramTxt;
      spRamValEl.title = ramTxt;
      spIoValEl.textContent = ioTxt;
      spIoValEl.title = ioTxt;

      const cpuSeriesList = [{ vals: cpuSeries, color: '#38bdf8' }];
      const ramSeriesList = [{ vals: ramSeries, color: '#34d399' }];
      const ioSeriesList = [
        { vals: diskIoSeries, color: '#fbbf24' },
        { vals: netIoSeries, color: '#38bdf8' },
      ];
      drawSparkline(buildSparkCpuEl, cpuSeriesList, 100, isRunning, { timestamps: tsAll, yTopLabel: '100%' });
      drawSparkline(buildSparkRamEl, ramSeriesList, ramCap, isRunning, { timestamps: tsAll, yTopLabel: `${Math.round(ramCap)}G` });
      drawSparkline(buildSparkIoEl, ioSeriesList, 0, isRunning, { timestamps: tsAll, yTopLabel: `${Math.max(1, Math.ceil(peakIo))}M/s` });
      renderSparkTimeAxis(spCpuAxisEl, telAxis, isRunning);
      renderSparkTimeAxis(spRamAxisEl, telAxis, isRunning);
      renderSparkTimeAxis(spIoAxisEl, telAxis, isRunning);

      const bindTelScrub = (canvas, seriesList, maxVal, yTopLabel, valEl, baseTxt, fmtScrub) => {
        if (!canvas) return;
        canvas._telScrub = { samples, timestamps: tsAll, seriesList, maxVal, isRunning, yTopLabel, valEl, baseTxt, fmtScrub };
        if (canvas._telScrubWired) return;
        canvas._telScrubWired = true;
        canvas.addEventListener('pointermove', (e) => {
          const st = canvas._telScrub;
          if (!st || st.samples.length < 2) return;
          const rect = canvas.getBoundingClientRect();
          if (rect.width <= 0) return;
          const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          const hit = findSampleAtFrac(st.samples, frac);
          if (!hit?.sample) return;
          drawSparkline(canvas, st.seriesList, st.maxVal, st.isRunning, {
            timestamps: st.timestamps,
            yTopLabel: st.yTopLabel,
            scrubIdx: hit.index,
            scrubFrac: hit.xFrac,
          });
          if (st.valEl) st.valEl.textContent = st.fmtScrub(hit);
        });
        canvas.addEventListener('pointerleave', () => {
          const st = canvas._telScrub;
          if (!st) return;
          drawSparkline(canvas, st.seriesList, st.maxVal, st.isRunning, {
            timestamps: st.timestamps,
            yTopLabel: st.yTopLabel,
          });
          if (st.valEl) st.valEl.textContent = st.baseTxt;
        });
      };
      bindTelScrub(buildSparkCpuEl, cpuSeriesList, 100, '100%', spCpuValEl, cpuTxt, (hit) => `${fmtLiveClockOnly(hit.ts)} (+${fmtCompactSpanS(hit.offsetS)}) · CPU ${Number(hit.sample.cpu_pct || 0).toFixed(1)}% · load ${Number(hit.sample.load1 || 0).toFixed(2)}`);
      bindTelScrub(buildSparkRamEl, ramSeriesList, ramCap, `${Math.round(ramCap)}G`, spRamValEl, ramTxt, (hit) => `${fmtLiveClockOnly(hit.ts)} (+${fmtCompactSpanS(hit.offsetS)}) · RAM ${Number(hit.sample.ram_used_gb || 0).toFixed(2)}/${ramCap.toFixed(1)} GB`);
      bindTelScrub(buildSparkIoEl, ioSeriesList, 0, `${Math.max(1, Math.ceil(peakIo))}M/s`, spIoValEl, ioTxt, (hit) => `${fmtLiveClockOnly(hit.ts)} (+${fmtCompactSpanS(hit.offsetS)}) · disk ${((hit.sample.disk_r_mbs || 0) + (hit.sample.disk_w_mbs || 0)).toFixed(1)} · net ${((hit.sample.net_rx_mbs || 0) + (hit.sample.net_tx_mbs || 0)).toFixed(1)} MB/s`);
    }

    if (buildAnalyticsStripEl) {
      const runOk = runs.filter((r) => { const st = effectiveRunStatus(r); return st === 'ok' || st === 'done' || st === 'completed'; }).length;
      const runRun = runs.filter((r) => effectiveRunStatus(r) === 'running').length;
      const runStalled = runs.filter((r) => effectiveRunStatus(r) === 'stalled').length;
      const runFail = runs.filter((r) => { const st = effectiveRunStatus(r); return st === 'failed' || st === 'error'; }).length;
      const satPct = samples.length ? Math.round((100 * satSamples) / samples.length) : 0;
      const ramHeadroom = Math.max(0, ramCap - peakRam);
      const ramPeakPct = ramCap > 0 ? Math.round((100 * peakRam) / ramCap) : 0;
      const kpis = [
        [
          'COMPILE VELOCITY',
          mods.length ? `${fmtNum(mods.length)} mods (${modPerMin ? `${modPerMin.toFixed(1)}/m` : 'live'})` : 'Awaiting modules',
          `${okMods} ok · ${failMods} failed · ${fmtDurationS(derivedElapsedS)}`,
          failMods > 0 ? 'c-ax' : 'c-pure',
          'gauge',
        ],
        [
          'CPU SATURATION',
          samples.length ? `${avgCpu.toFixed(0)}% avg · ${satPct}% ≥80%` : '—',
          samples.length ? `peak ${peakCpu.toFixed(0)}% · max load ${peakLoad.toFixed(2)} / ${h.cpu_cores || 8}c` : 'no samples',
          'c-live',
          'cpu',
        ],
        [
          'MEMORY HEADROOM',
          samples.length ? `peak ${peakRam.toFixed(1)} / ${ramCap.toFixed(0)} GB (${ramPeakPct}%)` : '—',
          samples.length ? `avg ${avgRam.toFixed(1)} GB · ${ramHeadroom.toFixed(1)} GB OOM margin` : 'no samples',
          ramPeakPct >= 85 ? 'c-sorry' : 'c-pure',
          'ram',
        ],
        [
          'DISK & NET VOLUME',
          samples.length ? `${totalDiskMb >= 1024 ? `${(totalDiskMb / 1024).toFixed(2)} GB` : `${totalDiskMb.toFixed(0)} MB`} disk` : '—',
          samples.length ? `${totalNetMb.toFixed(1)} MB net · peak R${peakDiskR.toFixed(1)}/W${peakDiskW.toFixed(1)} MB/s` : 'no samples',
          'c-sorry',
          'disk',
        ],
        [
          'ESTIMATED CU BURN',
          cuPerHr === 0 ? 'LOCAL · 0 CU ($0.00)' : derivedElapsedS > 0 ? `${estCu.toFixed(4)} CU (~$${estUsd.toFixed(4)})` : `${cuPerHr} CU/hr`,
          `${cuPerHr === 0 ? '0 CU/hr (local rig)' : `${cuPerHr} CU/hr`} · ${samples.length} samples (${startMs ? fmtClock(startMs) : '—'})`,
          cuPerHr === 0 ? 'c-pure' : '',
          'bolt',
        ],
        [
          'RUN FLEET & AXIOMS',
          runs.length
            ? `${runs.length} runs: ${runOk} ok · ${runRun} live${runStalled ? ` · ${runStalled} stalled` : ''} · ${runFail} fail`
            : effBuildStatus,
          customAxMods > 0 ? `${customAxMods} modules w/ custom axioms` : `0 custom axioms flagged in run`,
          customAxMods > 0 ? 'c-ax' : 'c-pure',
          'shield',
        ],
      ];
      if (buildKpiNodes && buildKpiNodes.length === kpis.length && buildAnalyticsStripEl.childElementCount === kpis.length && buildKpiNodes[0]?.ev?.isConnected) {
        for (let i = 0; i < kpis.length; i++) {
          const [, v, s, cls] = kpis[i];
          const node = buildKpiNodes[i];
          const nextCls = cls ? `bv ${cls}` : 'bv';
          if (node.ev.className !== nextCls) node.ev.className = nextCls;
          if (node.ev.textContent !== v) node.ev.textContent = v;
          if (node.es.textContent !== s) node.es.textContent = s;
        }
      } else {
        const kFrag = document.createDocumentFragment();
        const nextNodes = [];
        for (const [k, v, s, cls, ico] of kpis) {
          const box = document.createElement('div');
          box.className = 'build-kpi';
          const ek = document.createElement('span');
          ek.className = 'bk';
          ek.append(createTelIcon(ico, 'tel-ico-sm'), document.createTextNode(k));
          const ev = document.createElement('span');
          ev.className = cls ? `bv ${cls}` : 'bv';
          ev.textContent = v;
          const es = document.createElement('span');
          es.className = 'bs';
          es.textContent = s;
          box.append(ek, ev, es);
          kFrag.appendChild(box);
          nextNodes.push({ ev, es });
        }
        buildKpiNodes = nextNodes;
        buildAnalyticsStripEl.replaceChildren(kFrag);
      }
    }

    if (buildSpecGridEl) {
      const diskRateStr = h.disk_read_mbs || h.disk_write_mbs
        ? `R ${h.disk_read_mbs || '—'} / W ${h.disk_write_mbs || '—'} MB/s`
        : samples.length
          ? `peak R ${peakDiskR.toFixed(1)} / W ${peakDiskW.toFixed(1)} MB/s`
          : '—';
      const cacheStr = sm.cache_status
        ? `${sm.cache_status} (${sm.cache_elapsed_s ?? '—'}s · ${sm.cache_mbps ?? '—'} MB/s)`
        : isRunning
          ? 'live stream (in progress)'
          : 'completed';
      const headSha = (sm.head_sha || meta?.head_sha || '').slice(0, 10);
      const exitLbl = sm.exit_code != null ? `exit ${sm.exit_code}` : isRunning ? 'RUNNING' : 'exit 0';
      const specSig = `${build.run_id || ''}|${effBuildStatus}|${exitLbl}|${headSha}|${build.target || ''}|${h.machine_type || ''}|${h.edge_colo || ''}|${cacheStr}|${mods.length}|${Math.floor(samples.length / 20)}`;
      if (fromHistorySelect || specSig !== lastBuildSpecRenderSig) {
        lastBuildSpecRenderSig = specSig;
        const specMach = classifyMachineSpec(h);
        const specGeo = resolveZoneGeoMeta(h);
        const simdShort = String(h.cpu_flags || '').trim().toUpperCase().split(/\s+/).filter(Boolean).slice(0, 5).join('/');
        const zoneLoc = h.gcp_zone || h.gcp_region || (specGeo.stateName ? `${specGeo.stateName}` : '—');
        const stateTag = specGeo.stateName && !String(zoneLoc).toLowerCase().includes(specGeo.stateName.toLowerCase())
          ? `, ${specGeo.stateName}`
          : '';
        const specs = [
          [
            'GOOGLE COLAB TIER / MACHINE',
            `${h.provider || 'Google Colab'}${h.compute_pool ? ` (${h.compute_pool})` : ''} · ${h.runtime_tier || 'CPU High-RAM'} · ${h.machine_type || '—'}`,
            specMach.icon,
            specMach.tone,
            false,
          ],
          [
            'CPU MODEL / ARCH / CORES',
            `${h.cpu_model || '—'} (${h.cpu_arch || 'x86_64'}, ${h.cpu_cores || '—'}c${h.cpu_threads && h.cpu_threads !== h.cpu_cores ? `/${h.cpu_threads}t` : ''} @ ${h.cpu_mhz || '—'} MHz · ${h.cpu_cache || '—'}${simdShort ? ` · ${simdShort}` : ''})`,
            'cpu',
            'is-cpu',
            false,
          ],
          [
            'RAM / SWAP / ACCELERATOR',
            `${h.ram_total_gb || '—'} GB RAM (${h.ram_avail_gb || '—'} GB avail) · Swap ${h.swap_total_gb ?? 0} GB · ${h.accelerator || 'None (CPU High-RAM)'}`,
            specMach.kind === 'gpu' ? 'gpu' : specMach.kind === 'tpu' ? 'tpu' : 'ram',
            specMach.kind !== 'cpu' ? specMach.tone : 'is-gpu',
            false,
          ],
          [
            'DISK / FS / THROUGHPUT',
            `${h.disk_fs || '—'} · ${h.disk_free_gb || '—'}/${h.disk_total_gb || '—'} GB free · ${diskRateStr}`,
            'disk',
            '',
            false,
          ],
          [
            'OS / KERNEL / LEAN 4',
            `${h.distro || 'Ubuntu'} · ${h.kernel || '—'} · ${h.lean_version || 'lean4'}`,
            'os',
            '',
            false,
          ],
          [
            'GCP ZONE / ASN / EGRESS',
            `${zoneLoc}${stateTag} (${h.country || specGeo.country || '—'}) · ${h.asn || '—'} ${h.as_org || ''} · CF ${h.edge_colo || '—'}${h.egress_rtt_ms != null ? ` · ${h.egress_rtt_ms}ms / ${h.egress_mbps ?? '—'} Mbps` : ''}`,
            'globe',
            '',
            true,
          ],
          [
            'LAKE CACHE & CU RATE',
            `${cacheStr} · ${cuPerHr} CU/hr · ${samples.length} samples`,
            'bolt',
            'is-tpu',
            false,
          ],
        ];
        const frag = document.createDocumentFragment();
        for (const [k, v, ico, tone, showFlags] of specs) {
          const cell = document.createElement('div');
          cell.className = 'build-spec-cell';
          const ek = document.createElement('span');
          ek.className = 'sk';
          ek.append(createTelIcon(ico, `tel-ico-sm${tone ? ` ${tone}` : ''}`), document.createTextNode(k));
          const ev = document.createElement('span');
          ev.className = 'sv';
          if (showFlags) {
            const flags = createGeoFlagPair(h);
            if (flags) ev.appendChild(flags);
          }
          ev.appendChild(document.createTextNode(v));
          cell.append(ek, ev);
          frag.appendChild(cell);
        }
        const rawTargets = String(build.target || 'PhysProof')
          .split(/\s*\+\s*|\s+/)
          .map((s) => s.trim())
          .filter(Boolean);
        const tgtCell = document.createElement('div');
        tgtCell.className = 'build-spec-cell is-wide';
        tgtCell.dataset.tipKey = 'colab.spec.targets';
        const tK = document.createElement('span');
        tK.className = 'sk';
        tK.append(
          createTelIcon('target', 'tel-ico-sm is-cpu'),
          document.createTextNode(`REQUESTED BUILD TARGETS (${rawTargets.length} lake build ${rawTargets.length === 1 ? 'goal' : 'goals'}) · HEAD ${headSha || '—'} · ${exitLbl}`)
        );
        const chips = document.createElement('div');
        chips.className = 'build-target-chips';
        for (const tg of rawTargets) {
          const ch = document.createElement('button');
          ch.type = 'button';
          ch.className = 'build-target-chip is-clickable';
          ch.append(createTelIcon('target', 'tel-ico-sm is-cpu'), document.createTextNode(tg));
          ch.title = `Requested root lake build target ${tg} — click to open in beautified Lean 4 Viewer`;
          ch.addEventListener('click', () => ctx.openLeanViewer?.(tg));
          chips.appendChild(ch);
        }
        const explain = document.createElement('div');
        explain.className = 'build-target-explain';
        explain.textContent = mods.length > rawTargets.length
          ? `Root goals passed to lake build — Lake resolves and compiles all ${fmtNum(mods.length)} transitive upstream Lean 4 dependency modules listed below (tagged ROOT vs DEP).`
          : 'Root goals passed to lake build — Lake automatically resolves and compiles every upstream Lean 4 module they depend on (listed in the table below).';
        tgtCell.append(tK, chips, explain);
        frag.appendChild(tgtCell);
        buildSpecGridEl.replaceChildren(frag);
      }
    }

    const lastMod = mods.length ? mods[mods.length - 1] : null;
    const modSig = `${build.run_id || ''}|${buildModFilter}|${mods.length}|${lastMod ? `${lastMod.module}:${lastMod.status}:${lastMod.elapsed_ms || 0}:${lastMod.ts || lastMod.id || 0}` : ''}|${effBuildStatus}`;
    if (fromHistorySelect || modSig !== lastBuildModRenderSig) {
      lastBuildModRenderSig = modSig;
      renderBuildModulesTable(build, fromHistorySelect);
    }

    if (buildProfilerTopEl) {
      const top = Array.isArray(sm.profiler_top) ? sm.profiler_top : [];
      const profSig = `${build.run_id || ''}|${top.length}|${top[0]?.item || ''}:${top[0]?.ms || ''}`;
      if (fromHistorySelect || profSig !== lastBuildProfRenderSig) {
        lastBuildProfRenderSig = profSig;
        const pFrag = document.createDocumentFragment();
        if (top.length) {
          const lbl = document.createElement('span');
          lbl.textContent = 'LEAN PROFILER HOTSPOTS:';
          pFrag.appendChild(lbl);
          for (const item of top.slice(0, 10)) {
            const chip = document.createElement('span');
            chip.className = 'prof-chip';
            const st = document.createElement('strong');
            st.textContent = `${Number(item.ms).toFixed(1)}ms `;
            chip.append(st, document.createTextNode(item.item));
            pFrag.appendChild(chip);
          }
          const histHost = document.createElement('div');
          histHost.className = 'build-prof-hist-host';
          pFrag.appendChild(histHost);
          const qSearch = (() => { try { return new URL(import.meta.url).search || ''; } catch { return ''; } })();
          import(`./viz_kit.js${qSearch}`)
            .then((vk) => {
              if (!vk || top.length < 2) return;
              histHost.replaceChildren(
                vk.buildBarHistogram({
                  title: 'LEAN 4 ELABORATION HOTSPOT LATENCY (ms)',
                  icon: 'velocity',
                  subtitle: `Top ${Math.min(10, top.length)} compiler hotspots for active run`,
                  badge: `${Number(top[0].ms).toFixed(0)}ms MAX`,
                  badgeCls: 'c-sorry',
                  height: 98,
                  width: 560,
                  formatVal: (v) => `${v}ms`,
                  items: top.slice(0, 10).map((it, idx) => ({
                    label: String(it.item || `#${idx + 1}`).split('.').pop().slice(0, 10),
                    fullLabel: String(it.item || ''),
                    value: Number(it.ms || 0),
                    readoutVal: `${Number(it.ms || 0).toFixed(1)} ms`,
                    detail: 'Lean 4 profiler hotspot',
                    tone: idx === 0 ? 'sorry' : 'live',
                  })),
                })
              );
            })
            .catch(() => {});
        }
        buildProfilerTopEl.replaceChildren(pFrag);
      }
    }
    syncBuildFleetStack(build, fromHistorySelect);
    renderBuildAnalysisDeck(build, fromHistorySelect);
  }

  function ensureTelCompilerTail() {
    if (recentMainTraceEvents.length > 0) return;
    const now = Date.now();
    if (telTailFetching || now - telTailFetchedAt < 15000) return;
    telTailFetching = true;
    fetch('/?log=live&room=main&limit=16')
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        telTailFetchedAt = Date.now();
        const evs = Array.isArray(doc?.events) ? doc.events : [];
        if (evs.length) {
          telTailEvents = evs;
          if (getCurrentRenderedBuild() && ctx.getCurrentMode() === 'telemetry') {
            lastBuildAnalysisRenderSig = '';
            renderBuildAnalysisDeck(getCurrentRenderedBuild(), false);
          }
        }
      })
      .catch(() => {})
      .finally(() => { telTailFetching = false; });
  }

  function hydrateStackedRunSnapshot(runId) {
    if (!runId || buildSnapshotsByRunId.has(runId) || bgBuildFetching.has(runId)) return;
    bgBuildFetching.add(runId);
    fetch(`/?log=builds&room=main&run_id=${encodeURIComponent(runId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((doc) => {
        const snap = doc?.build || doc?.latest;
        if (!snap?.run_id) return;
        const curLatest = ctx.getLatestBuild();
        if ((!Array.isArray(snap.recent_runs) || !snap.recent_runs.length) && Array.isArray(curLatest?.recent_runs)) {
          snap.recent_runs = curLatest.recent_runs;
        }
        if (!snap.total_runs && curLatest?.total_runs) snap.total_runs = curLatest.total_runs;
        putBuildSnapshot(snap.run_id, snap);
        if (ctx.getCurrentMode() === 'telemetry' && (getCurrentRenderedBuild() || curLatest)) {
          lastBuildStackRenderSig = '';
          syncBuildFleetStack(getCurrentRenderedBuild() || curLatest, true);
        }
      })
      .catch(() => {})
      .finally(() => bgBuildFetching.delete(runId));
  }

  function resolveStackPlan(build) {
    const runs = Array.isArray(build?.recent_runs) && build.recent_runs.length ? build.recent_runs : build ? [build] : [];
    const liveRuns = runs
      .filter((r) => effectiveRunStatus(r) === 'running')
      .sort((a, b) => (a.started_at || 0) - (b.started_at || 0) || a.run_id.localeCompare(b.run_id));
    const autoStack = liveRuns.length >= 2 || pinnedStackRunIds.size > 0;
    const isOpen = userStackPref === null ? autoStack : userStackPref;

    const picked = [];
    const seen = new Set();
    const pushRun = (r) => {
      if (!r?.run_id || seen.has(r.run_id)) return;
      seen.add(r.run_id);
      picked.push(r);
    };
    for (const r of liveRuns.slice(0, 4)) pushRun(r);
    for (const pid of pinnedStackRunIds) {
      const hit = runs.find((r) => r.run_id === pid);
      if (hit) pushRun(hit);
    }
    if (picked.length < 3) {
      for (const r of runs) {
        if (picked.length >= 3) break;
        pushRun(r);
      }
    }
    return { runs, liveRuns, isOpen, picked: picked.slice(0, 4) };
  }

  function syncBuildFleetStack(build, force = false) {
    if (!buildCompareGridEl || !build) return;
    const plan = resolveStackPlan(build);
    if (buildCompareBtn) {
      buildCompareBtn.setAttribute('aria-pressed', plan.isOpen ? 'true' : 'false');
      buildCompareBtn.classList.toggle('active', plan.isOpen);
      if (plan.liveRuns.length >= 2) {
        buildCompareBtn.textContent = plan.isOpen ? `STACKING ${plan.liveRuns.length} LIVE` : `STACK ${plan.liveRuns.length} LIVE`;
      } else {
        buildCompareBtn.textContent = plan.isOpen ? `STACKED (${plan.picked.length})` : `STACK RUNS (${Math.min(3, plan.runs.length)})`;
      }
    }
    buildCompareGridEl.hidden = !plan.isOpen;
    if (!plan.isOpen) {
      lastBuildStackRenderSig = '';
      return;
    }

    const curId = getSelectedBuildRunId() || build.run_id;
    const sig = `${curId}|${plan.picked.map((r) => {
      const c = buildSnapshotsByRunId.get(r.run_id);
      return `${r.run_id}:${effectiveRunStatus(r)}:${c?.samples?.length ?? r.sample_count ?? 0}:${c?.modules?.length ?? r.module_count ?? 0}`;
    }).join(',')}`;
    if (!force && sig === lastBuildStackRenderSig) return;
    lastBuildStackRenderSig = sig;

    const headerTitleStr = plan.liveRuns.length >= 2
      ? `STACKED ACTIVE COMPUTE MACHINES (${plan.liveRuns.length} LIVE STREAMING IN PARALLEL)`
      : `STACKED COMPUTE MACHINES (${plan.picked.length} FULL-WIDTH RIGS · AUTO-STACKS ALL LIVE MACHINES)`;

    const mkMiniSpark = (label, valCls, tipKey = '') => {
      const box = document.createElement('div');
      box.className = 'bsc-spark-box';
      if (tipKey) box.dataset.tipKey = tipKey;
      const sh = document.createElement('div');
      sh.className = 'bsc-spark-hdr';
      const k = document.createElement('span');
      k.textContent = label;
      const v = document.createElement('span');
      v.className = valCls;
      sh.append(k, v);
      const cv = document.createElement('canvas');
      cv.className = 'bsc-canvas';
      cv.width = 320;
      cv.height = 36;
      const ax = document.createElement('div');
      ax.className = 'rig-spark-axis';
      box.append(sh, cv, ax);
      return { box, valEl: v, cv, ax };
    };

    const createStackedCardRefs = (runId) => {
      const card = document.createElement('article');
      card.className = 'build-stack-card';
      card.dataset.runId = runId;

      const top = document.createElement('div');
      top.className = 'bsc-top';
      const leftGrp = document.createElement('div');
      leftGrp.className = 'bsc-left';
      const dot = document.createElement('span');
      dot.className = 'dot';
      const idStrong = document.createElement('strong');
      idStrong.className = 'bsc-id';
      idStrong.dataset.tipKey = 'bsc.card';
      idStrong.textContent = runId;
      const stBadge = document.createElement('span');
      stBadge.className = 'badge';
      const machPill = document.createElement('span');
      machPill.className = 'bib-pill';
      machPill.dataset.tipKey = 'colab.banner.tier';
      const specTxt = document.createElement('span');
      specTxt.className = 'bsc-specs';
      specTxt.dataset.tipKey = 'bsc.specs';
      const geoSpan = document.createElement('span');
      geoSpan.className = 'bsc-geo';
      geoSpan.dataset.tipKey = 'colab.banner.geo';
      leftGrp.append(dot, idStrong, stBadge, machPill, specTxt, geoSpan);

      const rightGrp = document.createElement('div');
      rightGrp.className = 'bsc-right';
      const diagPill = document.createElement('span');
      diagPill.className = 'pill';
      diagPill.dataset.tipKey = 'bad.diagnosis';
      const metaEl = document.createElement('span');
      metaEl.className = 'bsc-meta';
      metaEl.dataset.tipKey = 'bsc.meta';
      const focusBtn = document.createElement('button');
      focusBtn.type = 'button';
      focusBtn.className = 'btn btn-xs';
      focusBtn.dataset.tipKey = 'bsc.inspect';
      focusBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectBuildRun(runId);
      });
      rightGrp.append(diagPill, metaEl, focusBtn);
      top.append(leftGrp, rightGrp);
      card.appendChild(top);

      const sparksRow = document.createElement('div');
      sparksRow.className = 'bsc-sparks';
      const spCpu = mkMiniSpark('CPU % & CORES', 'c-live', 'bsc.spark.cpu');
      const spRam = mkMiniSpark('MEMORY', 'c-pure', 'bsc.spark.ram');
      const spIo = mkMiniSpark('DISK + NET IO', 'c-sorry', 'bsc.spark.io');
      sparksRow.append(spCpu.box, spRam.box, spIo.box);
      card.appendChild(sparksRow);

      const foot = document.createElement('div');
      foot.className = 'bsc-foot';
      const tgtWrap = document.createElement('span');
      tgtWrap.className = 'bsc-targets';
      tgtWrap.dataset.tipKey = 'colab.spec.targets';
      const diagTxt = document.createElement('span');
      diagTxt.className = 'bsc-diag-txt';
      diagTxt.dataset.tipKey = 'bad.diagnosis';
      foot.append(tgtWrap, diagTxt);
      card.appendChild(foot);

      card.addEventListener('click', () => selectBuildRun(runId));
      return {
        runId,
        card,
        dot,
        stBadge,
        machPill,
        machKey: '',
        specTxt,
        geoSpan,
        geoKey: '',
        diagPill,
        metaEl,
        focusBtn,
        spCpu,
        spRam,
        spIo,
        tgtWrap,
        tgtKey: '',
        diagTxt,
      };
    };

    const updateStackedCardDom = (refs, r) => {
      const cached = buildSnapshotsByRunId.get(r.run_id) || (r.run_id === build.run_id ? build : null);
      if (!cached?.samples) hydrateStackedRunSnapshot(r.run_id);

      const st = effectiveRunStatus(r);
      const isLive = st === 'running';
      const isSelected = r.run_id === curId;
      const mergedSnap = cached || { ...r, host: r, samples: [], modules: [] };
      const mergedHost = cached?.host ? { ...r, ...cached.host } : r;
      const mach = classifyMachineSpec(mergedHost);
      const diag = analyzeComputeBuild(mergedSnap);

      refs.card.className = `build-stack-card${isSelected ? ' is-selected' : ''}${isLive ? ' is-live' : ''}`;
      refs.dot.className = isLive ? 'dot streaming' : 'dot';
      refs.stBadge.className = isLive ? 'badge badge-live' : st === 'failed' ? 'badge c-ax' : st === 'stalled' ? 'badge c-sorry' : 'badge c-pure';
      refs.stBadge.textContent = st.toUpperCase();

      const brand = resolveMachineBrand?.(mergedHost) || '';
      const machLabel = mergedHost.machine_type ? `${mach.shortKind} · ${mergedHost.machine_type}` : `${mach.shortKind} · ${shortColabHw(mergedHost)}`;
      const nextMachKey = `${brand}|${mach.tone}|${mach.icon}|${machLabel}`;
      if (refs.machKey !== nextMachKey) {
        refs.machKey = nextMachKey;
        refs.machPill.className = `bib-pill ${mach.tone}`;
        const cardIco = createMachineBrandLogoSvg?.(brand, brand === 'colab' ? 'rit-logo' : 'rit-brand-logo')
          || createTelIcon(mach.icon, `tel-ico-sm ${mach.tone}`);
        refs.machPill.replaceChildren(
          cardIco,
          document.createTextNode(machLabel)
        );
      }

      const cpuShort = shortRigCpuModel(mergedHost.cpu_model);
      const specStr = [
        cpuShort ? `${cpuShort} (${mergedHost.cpu_cores || 8}c)` : (mergedHost.cpu_cores ? `${mergedHost.cpu_cores}c` : ''),
        mergedHost.ram_total_gb ? `${Math.round(Number(mergedHost.ram_total_gb))}G RAM` : '',
        mergedHost.disk_free_gb != null && mergedHost.disk_total_gb ? `${Math.round(mergedHost.disk_free_gb)}/${Math.round(mergedHost.disk_total_gb)}G disk` : '',
      ].filter(Boolean).join(' · ');
      refs.specTxt.textContent = specStr;
      refs.specTxt.hidden = !specStr;
      refs.specTxt.title = specStr;

      const geoLabel = mergedHost.gcp_region || mergedHost.gcp_zone || shortColabGeo(mergedHost) || 'Colab';
      const nextGeoKey = `${mergedHost.country || ''}|${mergedHost.gcp_zone || ''}|${mergedHost.gcp_region || ''}|${mergedHost.edge_colo || ''}|${geoLabel}`;
      if (refs.geoKey !== nextGeoKey) {
        refs.geoKey = nextGeoKey;
        const fl = createGeoFlagPair(mergedHost);
        refs.geoSpan.replaceChildren(...(fl ? [fl] : []), document.createTextNode(geoLabel));
      }

      refs.diagPill.className = `pill ${diag.diagnosis.tone}`;
      refs.diagPill.textContent = diag.diagnosis.label;
      refs.diagPill.title = diag.diagnosis.detail;

      const elapStr = diag.elapsedS > 0 ? fmtDurationS(diag.elapsedS) : '—';
      const modCnt = cached?.modules?.length ?? r.module_count ?? 0;
      refs.metaEl.textContent = diag.economics.cuPerHr === 0
        ? `${fmtNum(modCnt)} mods · ${elapStr} · LOCAL (0 CU)`
        : `${fmtNum(modCnt)} mods · ${elapStr} · ${diag.economics.estCu.toFixed(4)} CU ($${diag.economics.estUsd.toFixed(4)})`;

      refs.focusBtn.className = `btn btn-xs${isSelected ? ' active' : ''}`;
      refs.focusBtn.textContent = isSelected ? 'INSPECTING ✓' : 'INSPECT ▸';

      const smps = Array.isArray(cached?.samples) ? cached.samples : [];
      const lastS = smps.length ? smps[smps.length - 1] : null;
      const cpuValStr = lastS
        ? `now ${lastS.cpu_pct.toFixed(0)}% · avg ${diag.cpu.avg.toFixed(0)}% · ${diag.cpu.effCoresAvg.toFixed(1)}/${diag.cores}c`
        : r.last_cpu_pct != null
          ? `last ${Math.round(r.last_cpu_pct)}%`
          : 'hydrating samples…';
      const ramValStr = lastS
        ? `${lastS.ram_used_gb.toFixed(1)}/${diag.ram.cap.toFixed(0)} GB (peak ${diag.ram.peak.toFixed(1)}G)`
        : r.last_ram_used_gb != null
          ? `${Number(r.last_ram_used_gb).toFixed(1)}/${Math.round(mergedHost.ram_total_gb || 51)} GB`
          : 'hydrating…';
      const ioValStr = lastS
        ? `disk ${(lastS.disk_r_mbs + lastS.disk_w_mbs).toFixed(1)} · net ${(lastS.net_rx_mbs + lastS.net_tx_mbs).toFixed(1)} MB/s`
        : `${r.sample_count || 0} samples`;

      refs.spCpu.valEl.textContent = cpuValStr;
      refs.spCpu.valEl.title = cpuValStr;
      refs.spRam.valEl.textContent = ramValStr;
      refs.spRam.valEl.title = ramValStr;
      refs.spIo.valEl.textContent = ioValStr;
      refs.spIo.valEl.title = ioValStr;

      const tgts = String(r.target || 'PhysProof').split(/\s*\+\s*|\s+/).map((x) => x.trim()).filter(Boolean);
      const tgtText = `TARGETS: ${tgts.slice(0, 4).join(' + ')}${tgts.length > 4 ? ` (+${tgts.length - 4})` : ''}`;
      if (refs.tgtKey !== tgtText) {
        refs.tgtKey = tgtText;
        refs.tgtWrap.replaceChildren(createTelIcon('target', 'tel-ico-sm is-cpu'), document.createTextNode(tgtText));
        refs.tgtWrap.title = tgts.join(' + ');
      }
      refs.diagTxt.textContent = diag.diagnosis.detail;
      refs.diagTxt.title = diag.diagnosis.detail;

      // Populate time axes synchronously so .rig-spark-axis is never empty for a frame
      if (smps.length >= 2) {
        const axis = computeSparkTimeAxis(smps, r.started_at, r.finished_at || r.updated_at);
        renderSparkTimeAxis(refs.spCpu.ax, axis, isLive);
        renderSparkTimeAxis(refs.spRam.ax, axis, isLive);
        renderSparkTimeAxis(refs.spIo.ax, axis, isLive);
        return () => {
          const tsAll = smps.map((x) => Number(x.ts || 0));
          drawSparkline(refs.spCpu.cv, [{ vals: smps.map((x) => x.cpu_pct || 0), color: '#38bdf8' }], 100, isLive, { timestamps: tsAll, yTopLabel: '100%' });
          drawSparkline(refs.spRam.cv, [{ vals: smps.map((x) => x.ram_used_gb || 0), color: '#34d399' }], diag.ram.cap, isLive, { timestamps: tsAll, yTopLabel: `${Math.round(diag.ram.cap)}G` });
          drawSparkline(
            refs.spIo.cv,
            [
              { vals: smps.map((x) => (x.disk_r_mbs || 0) + (x.disk_w_mbs || 0)), color: '#fbbf24' },
              { vals: smps.map((x) => (x.net_rx_mbs || 0) + (x.net_tx_mbs || 0)), color: '#38bdf8' },
            ],
            0,
            isLive,
            { timestamps: tsAll, yTopLabel: `${Math.max(1, Math.ceil(Math.max(diag.disk.peakMbs, diag.net.peakMbs)))}M/s` }
          );
          return refs.spCpu.cv.clientWidth > 0;
        };
      }
      renderSparkTimeAxis(refs.spCpu.ax, null, isLive);
      renderSparkTimeAxis(refs.spRam.ax, null, isLive);
      renderSparkTimeAxis(refs.spIo.ax, null, isLive);
      return null;
    };

    const pickedKeysSig = plan.picked.map((r) => r.run_id).join(',');
    const canPatchInPlace = Boolean(
      stackedFleetState &&
      stackedFleetState.keysSig === pickedKeysSig &&
      buildCompareGridEl.childElementCount > 0 &&
      stackedFleetState.hdrTitleTxt?.isConnected
    );

    const drawTasks = [];
    if (canPatchInPlace) {
      if (stackedFleetState.hdrTitleTxt.nodeValue !== headerTitleStr) {
        stackedFleetState.hdrTitleTxt.nodeValue = headerTitleStr;
      }
      for (const r of plan.picked) {
        const refs = stackedFleetState.cards.get(r.run_id);
        if (!refs) continue;
        const drawFn = updateStackedCardDom(refs, r);
        if (drawFn) drawTasks.push(drawFn);
      }
    } else {
      const frag = document.createDocumentFragment();
      const hdr = document.createElement('div');
      hdr.className = 'bfs-hdr';
      hdr.dataset.tipKey = 'bfs.hdr';
      const hLeft = document.createElement('span');
      hLeft.className = 'bfs-title';
      const hdrTitleTxt = document.createTextNode(headerTitleStr);
      hLeft.append(createTelIcon('split', 'tel-ico-sm is-cpu'), hdrTitleTxt);
      const hRight = document.createElement('span');
      hRight.className = 'bfs-sub';
      hRight.textContent = 'Click any machine to inspect its full Lean modules & deep diagnostics below';
      hdr.append(hLeft, hRight);
      frag.appendChild(hdr);

      const cards = new Map();
      for (const r of plan.picked) {
        const refs = createStackedCardRefs(r.run_id);
        const drawFn = updateStackedCardDom(refs, r);
        if (drawFn) drawTasks.push(drawFn);
        cards.set(r.run_id, refs);
        frag.appendChild(refs.card);
      }
      stackedFleetState = { keysSig: pickedKeysSig, hdrTitleTxt, cards };
      buildCompareGridEl.replaceChildren(frag);
    }

    if (drawTasks.length) {
      let needsLayoutRedraw = false;
      for (const fn of drawTasks) {
        if (!fn()) needsLayoutRedraw = true;
      }
      if (needsLayoutRedraw) {
        requestAnimationFrame(() => {
          for (const fn of drawTasks) fn();
        });
      }
    }
  }

  function makeSvgBar(segments, width = 100, height = 7) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'bad-bar-svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const bg = document.createElementNS(SVG_NS, 'rect');
    bg.setAttribute('x', '0');
    bg.setAttribute('y', '0');
    bg.setAttribute('width', String(width));
    bg.setAttribute('height', String(height));
    bg.setAttribute('rx', '1.5');
    bg.setAttribute('class', 'bad-bar-bg');
    svg.appendChild(bg);
    let x = 0;
    for (const seg of segments) {
      const w = Math.max(0, Math.min(width - x, (Number(seg.pct) || 0) * (width / 100)));
      if (w <= 0.2) continue;
      const r = document.createElementNS(SVG_NS, 'rect');
      r.setAttribute('x', x.toFixed(2));
      r.setAttribute('y', '0');
      r.setAttribute('width', w.toFixed(2));
      r.setAttribute('height', String(height));
      r.setAttribute('rx', x === 0 ? '1.5' : '0');
      r.setAttribute('class', seg.cls);
      svg.appendChild(r);
      x += w;
    }
    return svg;
  }

  function renderBuildAnalysisDeck(build, fromHistorySelect = false) {
    if (!buildAnalysisDeckEl || !build) return;
    ensureTelCompilerTail();

    const runs = Array.isArray(build.recent_runs) ? build.recent_runs : [];
    const totalAllTimeRuns = Math.max(runs.length, Number(build.total_runs) || 0);
    const tailSrc = recentMainTraceEvents.length ? recentMainTraceEvents : telTailEvents;
    const lastTailSeq = tailSrc.length ? (tailSrc[tailSrc.length - 1].seq || tailSrc.length) : 0;
    const sampleBucket = Math.floor((build.samples?.length || 0) / 6);
    const sig = `${build.run_id}|${effectiveRunStatus(build)}|${sampleBucket}|${build.modules?.length || 0}|${runs.length}|${totalAllTimeRuns}|${lastTailSeq}`;
    if (!fromHistorySelect && sig === lastBuildAnalysisRenderSig) return;
    lastBuildAnalysisRenderSig = sig;
    const prevFleetScrollTop = buildAnalysisDeckEl.querySelector?.('.bad-fleet-tbl-wrap')?.scrollTop || 0;

    const an = analyzeComputeBuild(build);
    const fleet = analyzeFleetRuns(runs, effectiveRunStatus);
    const frag = document.createDocumentFragment();

    // === TOP 2-COLUMN ANALYTICS ROW: Bottleneck Diagnostics + Module Pareto / Live Compiler Tail ===
    const topGrid = document.createElement('div');
    topGrid.className = 'bad-grid';

    // Panel 1: Bottleneck & Resource Percentile Diagnostics
    const pDiag = document.createElement('section');
    pDiag.className = 'bad-card';
    const dHdr = document.createElement('div');
    dHdr.className = 'bad-hdr';
    const dTitle = document.createElement('span');
    dTitle.className = 'bad-title';
    dTitle.dataset.tipKey = 'bad.diag.hdr';
    dTitle.append(createTelIcon('gauge', 'tel-ico-sm is-cpu'), document.createTextNode('LIVE BOTTLENECK & RESOURCE DIAGNOSTICS'));
    const dBadge = document.createElement('span');
    dBadge.className = `pill ${an.diagnosis.tone}`;
    dBadge.dataset.tipKey = 'bad.diagnosis';
    dBadge.textContent = an.diagnosis.label;
    dHdr.append(dTitle, dBadge);

    const dDesc = document.createElement('p');
    dDesc.className = 'bad-desc';
    dDesc.textContent = an.diagnosis.detail;

    // Phase split SVG stacked bar
    const phBox = document.createElement('div');
    phBox.className = 'bad-phase-box';
    phBox.dataset.tipKey = 'bad.phase_split';
    const phTop = document.createElement('div');
    phTop.className = 'bad-sub-hdr';
    phTop.textContent = 'EXECUTION PHASE SPLIT (500MS SAMPLE SIGNATURE)';
    const phSvg = makeSvgBar([
      { pct: an.phases.saturated, cls: 'bad-seg-sat' },
      { pct: an.phases.partial, cls: 'bad-seg-part' },
      { pct: an.phases.io, cls: 'bad-seg-io' },
      { pct: an.phases.idle, cls: 'bad-seg-idle' },
    ], 100, 8);
    const phLeg = document.createElement('div');
    phLeg.className = 'bad-phase-leg';
    for (const [cls, lbl, pct] of [
      ['is-sat', 'Parallel ≥70% CPU', an.phases.saturated],
      ['is-part', 'Partial/Serial 15–69%', an.phases.partial],
      ['is-io', 'Cache/IO Burst', an.phases.io],
      ['is-idle', 'Idle/Startup', an.phases.idle],
    ]) {
      const it = document.createElement('span');
      it.className = 'bad-leg-item';
      const sw = document.createElement('i');
      sw.className = `bad-sw ${cls}`;
      it.append(sw, document.createTextNode(`${lbl} ${pct}%`));
      phLeg.appendChild(it);
    }
    phBox.append(phTop, phSvg, phLeg);

    // Percentiles matrix (p50 / p90 / p99 / peak)
    const pTbl = document.createElement('table');
    pTbl.className = 'bad-ptbl';
    const pThead = document.createElement('thead');
    const pHr = document.createElement('tr');
    for (const hTxt of ['METRIC', 'P50', 'P90', 'P99', 'PEAK / NOTE']) {
      const th = document.createElement('th');
      th.textContent = hTxt;
      pHr.appendChild(th);
    }
    pThead.appendChild(pHr);
    const pTbody = document.createElement('tbody');
    const slopeStr = an.ram.slopeMbPerMin > 15
      ? `+${an.ram.slopeMbPerMin.toFixed(0)} MB/m`
      : an.ram.slopeMbPerMin < -15
        ? `${an.ram.slopeMbPerMin.toFixed(0)} MB/m`
        : 'stable';
    const pRows = [
      ['CPU %', `${an.cpu.p50.toFixed(0)}%`, `${an.cpu.p90.toFixed(0)}%`, `${an.cpu.p99.toFixed(0)}%`, `${an.cpu.peak.toFixed(0)}% (${an.cpu.effCoresAvg.toFixed(1)}/${an.cores}c avg)`],
      ['RAM GB', `${an.ram.p50.toFixed(2)}G`, `${an.ram.p90.toFixed(2)}G`, `${an.ram.p99.toFixed(2)}G`, `${an.ram.peak.toFixed(2)}G (${slopeStr})`],
      ['LOAD 1M', an.load.p50.toFixed(2), an.load.p90.toFixed(2), '—', `${an.load.peak.toFixed(2)} (${an.load.loadPerCorePeak.toFixed(2)}×/c)`],
      ['DISK MB/s', '—', `${an.disk.p90Mbs.toFixed(1)}`, '—', `${an.disk.peakMbs.toFixed(1)} (${an.disk.totalMb >= 1024 ? `${(an.disk.totalMb / 1024).toFixed(2)} GB` : `${an.disk.totalMb.toFixed(0)} MB`})`],
      ['NET MB/s', '—', `${an.net.p90Mbs.toFixed(1)}`, '—', `${an.net.peakMbs.toFixed(1)} (${an.net.totalMb.toFixed(1)} MB)`],
    ];
    for (const cols of pRows) {
      const tr = document.createElement('tr');
      for (let i = 0; i < cols.length; i++) {
        const td = document.createElement('td');
        td.textContent = cols[i];
        if (i > 0) td.className = 'num';
        tr.appendChild(td);
      }
      pTbody.appendChild(tr);
    }
    pTbl.append(pThead, pTbody);

    // Unit Economics & Tier Advisor
    const econ = document.createElement('div');
    econ.className = 'bad-econ';
    const econGrid = document.createElement('div');
    econGrid.className = 'bad-econ-row';
    const eItems = [
      ['YIELD', an.economics.modsPerMin > 0 ? `${an.economics.modsPerMin.toFixed(1)} mod/m (${Math.round(an.economics.modsPerHr)}/h)` : '—'],
      ['CPU WORK / MOD', an.economics.cpuSecPerMod > 0 ? `${an.economics.cpuSecPerMod.toFixed(1)} core-s` : '—'],
      ['COST / MOD', an.economics.centsPerMod > 0 ? `${an.economics.centsPerMod.toFixed(3)}¢ (${an.economics.cuPer100Mods.toFixed(3)} CU/100)` : '—'],
    ];
    for (const [k, v] of eItems) {
      const box = document.createElement('div');
      box.className = 'bad-econ-kv';
      const ek = document.createElement('span'); ek.className = 'k'; ek.textContent = k;
      const ev = document.createElement('span'); ev.className = 'v'; ev.textContent = v;
      box.append(ek, ev);
      econGrid.appendChild(box);
    }
    const adv = document.createElement('div');
    adv.className = 'bad-advice';
    adv.append(createTelIcon('shield', 'tel-ico-sm is-gpu'), document.createTextNode(an.economics.tierAdvice));
    econ.append(econGrid, adv);

    pDiag.append(dHdr, dDesc, phBox, pTbl, econ);

    // Panel 2: Slowest Compiled Modules Pareto + Namespace Share + Live Compiler Tail
    const pMod = document.createElement('section');
    pMod.className = 'bad-card';
    const mHdr = document.createElement('div');
    mHdr.className = 'bad-hdr';
    const mTitle = document.createElement('span');
    mTitle.className = 'bad-title';
    mTitle.dataset.tipKey = 'bad.pareto.hdr';
    mTitle.append(createTelIcon('tree', 'tel-ico-sm is-gpu'), document.createTextNode('COMPILE COST PARETO & LIVE COMPILER ACTIVITY'));
    const mBadge = document.createElement('span');
    mBadge.className = 'pill pill-muted';
    mBadge.dataset.tipKey = 'bad.pareto.hdr';
    mBadge.textContent = an.pareto.length ? `${an.pareto.length} hotspots · ${an.namespaces.length} namespaces` : 'live compiler tail';
    mHdr.append(mTitle, mBadge);
    pMod.appendChild(mHdr);

    if (an.pareto.length) {
      const parList = document.createElement('div');
      parList.className = 'bad-pareto-list';
      const maxMs = Math.max(1, an.pareto[0].wallMs);
      for (const item of an.pareto.slice(0, 6)) {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'bad-pareto-row';
        row.dataset.leanMod = item.module;
        row.dataset.tipKey = 'bad.pareto.row';
        row.dataset.tipLive = `${item.module} — ${item.wallMs >= 1000 ? `${(item.wallMs / 1000).toFixed(2)}s` : `${Math.round(item.wallMs)}ms`} (${item.sharePct.toFixed(0)}% of run compile wall)`;
        row.addEventListener('click', () => ctx.openLeanViewer?.(item.module));

        const lbl = document.createElement('span');
        lbl.className = 'bad-par-lbl';
        lbl.textContent = item.shortName;
        if (item.isRoot) {
          const rt = document.createElement('span');
          rt.className = 'build-mod-role is-root';
          rt.textContent = 'ROOT';
          lbl.appendChild(rt);
        }
        const barWrap = document.createElement('span');
        barWrap.className = 'bad-par-bar';
        const pctOfMax = Math.max(4, (100 * item.wallMs) / maxMs);
        if (item.elabMs > 0 && item.kernelMs > 0) {
          const tot = item.elabMs + item.kernelMs;
          barWrap.appendChild(makeSvgBar([
            { pct: pctOfMax * (item.elabMs / tot), cls: 'bad-seg-sat' },
            { pct: pctOfMax * (item.kernelMs / tot), cls: 'bad-seg-ok' },
          ], 100, 6));
        } else {
          barWrap.appendChild(makeSvgBar([
            { pct: pctOfMax, cls: item.status === 'failed' ? 'bad-seg-fail' : 'bad-seg-sat' },
          ], 100, 6));
        }
        const val = document.createElement('span');
        val.className = 'bad-par-val';
        val.textContent = item.wallMs > 0
          ? `${item.wallMs >= 1000 ? `${(item.wallMs / 1000).toFixed(1)}s` : `${Math.round(item.wallMs)}ms`} · ${item.sharePct.toFixed(0)}%`
          : item.status.toUpperCase();
        row.append(lbl, barWrap, val);
        parList.appendChild(row);
      }
      pMod.appendChild(parList);

      if (an.namespaces.length) {
        const nsWrap = document.createElement('div');
        nsWrap.className = 'bad-ns-chips';
        for (const ns of an.namespaces) {
          const ch = document.createElement('span');
          ch.className = 'bad-ns-chip';
          ch.dataset.tipKey = 'bad.ns_chip';
          ch.textContent = `${ns.ns} (${ns.count}m · ${ns.totalMs >= 1000 ? `${(ns.totalMs / 1000).toFixed(1)}s` : `${Math.round(ns.totalMs)}ms`} · ${Math.round(ns.sharePct)}%)`;
          nsWrap.appendChild(ch);
        }
        pMod.appendChild(nsWrap);
      }
    }

    // Live Compiler Stream Tail (shows what the rig is building / why a run failed!)
    const tailWrap = document.createElement('div');
    tailWrap.className = 'bad-tail';
    const tailHdr = document.createElement('div');
    tailHdr.className = 'bad-sub-hdr';
    tailHdr.dataset.tipKey = 'bad.tail';
    tailHdr.textContent = 'LIVE LEAN 4 / LAKE COMPILER STREAM TAIL (MAIN ROOM)';
    tailWrap.appendChild(tailHdr);
    const leanEvs = tailSrc
      .filter((e) => e && (e.kind === 'lean' || e.kind === 'status' || e.kind === 'tool'))
      .slice(-6)
      .reverse();
    if (!leanEvs.length) {
      const empty = document.createElement('div');
      empty.className = 'bad-tail-empty';
      empty.textContent = 'No recent Lean compiler trace events loaded yet.';
      tailWrap.appendChild(empty);
    } else {
      for (const ev of leanEvs) {
        const line = document.createElement('div');
        line.className = 'bad-tail-row';
        const tsEl = document.createElement('span');
        tsEl.className = 'btr-ts';
        tsEl.textContent = ev.ts ? fmtLiveClockOnly(ev.ts) : '—';
        const tag = document.createElement('span');
        const txt = String(ev.text || '').replace(/\s+/g, ' ').trim();
        const isErr = /\berror\b|failed|timeout/i.test(txt);
        const isBuilt = /\bBuilt\b|✓|verified/i.test(txt);
        tag.className = isErr ? 'btr-tag c-ax' : isBuilt ? 'btr-tag c-pure' : 'btr-tag c-live';
        tag.textContent = isErr ? 'ERR' : isBuilt ? 'BUILT' : (ev.kind || 'LEAN').toUpperCase().slice(0, 5);
        const msg = document.createElement('span');
        msg.className = 'btr-msg';
        msg.textContent = txt.slice(0, 160);
        msg.title = txt;
        line.append(tsEl, tag, msg);
        tailWrap.appendChild(line);
      }
    }
    pMod.appendChild(tailWrap);

    topGrid.append(pDiag, pMod);
    frag.appendChild(topGrid);

    // === BOTTOM FULL-WIDTH FLEET HISTORY & 50-RUN OUTCOME LEDGER ===
    const pFleet = document.createElement('section');
    pFleet.className = 'bad-card bad-fleet-card';
    const fHdr = document.createElement('div');
    fHdr.className = 'bad-hdr';
    const fTitle = document.createElement('span');
    fTitle.className = 'bad-title';
    fTitle.dataset.tipKey = 'bad.fleet.hdr';
    fTitle.append(
      createTelIcon('cloud', 'tel-ico-sm is-cpu'),
      document.createTextNode(`CLOUD COMPUTE FLEET LEDGER · LAST ${fleet.total} OF ${fmtNum(totalAllTimeRuns)} FOREVER RUNS`)
    );
    const fMeta = document.createElement('span');
    fMeta.className = 'bad-fleet-kpis';
    fMeta.dataset.tipKey = 'bad.fleet.hdr';
    fMeta.textContent = `${fleet.ok} ok · ${fleet.fail} fail (${fleet.passRatePct.toFixed(0)}% pass) · ${fmtNum(fleet.totalMods)} mods · ${fmtDurationS(fleet.totalWallS)} compute · ${fleet.totalCu.toFixed(3)} CU ($${fleet.totalUsd.toFixed(3)})`;
    fHdr.append(fTitle, fMeta);
    pFleet.appendChild(fHdr);

    // Fleet Regions strip with State+Country SVG flags
    if (fleet.regions.length) {
      const regBar = document.createElement('div');
      regBar.className = 'bad-regions-bar';
      for (const rg of fleet.regions.slice(0, 6)) {
        const chip = document.createElement('span');
        chip.className = 'bad-region-chip';
        chip.dataset.tipKey = 'bad.fleet.region';
        const fl = createGeoFlagPair(rg);
        if (fl) chip.appendChild(fl);
        chip.appendChild(document.createTextNode(`${rg.label}${rg.edge_colo ? ` · CF ${rg.edge_colo}` : ''} (${rg.count})`));
        regBar.appendChild(chip);
      }
      for (const [tierLbl, cnt] of fleet.tiers.slice(0, 4)) {
        const tc = document.createElement('span');
        tc.className = 'bad-region-chip is-tier';
        tc.dataset.tipKey = 'bad.fleet.region';
        tc.append(createTelIcon('cpu', 'tel-ico-sm is-cpu'), document.createTextNode(`${tierLbl} (${cnt})`));
        regBar.appendChild(tc);
      }
      pFleet.appendChild(regBar);
    }

    // Interactive 50-run Outcome & Duration SVG Timeline Bar Chart
    if (fleet.timeline.length >= 2) {
      const chartWrap = document.createElement('div');
      chartWrap.className = 'bad-timeline-wrap';
      chartWrap.dataset.tipKey = 'bad.fleet.timeline';
      const W = 1000;
      const H = 48;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'bad-timeline-svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', `Outcome and duration timeline for last ${fleet.timeline.length} compute runs`);
      const maxDur = Math.max(10, ...fleet.timeline.map((x) => x.elapsedS));
      const slotW = W / fleet.timeline.length;
      const barW = Math.max(4, slotW - 3);
      const curId = getSelectedBuildRunId() || build.run_id;
      for (let i = 0; i < fleet.timeline.length; i++) {
        const item = fleet.timeline[i];
        // Log-compressed height so 4s incremental runs and 30m cold builds are both clearly clickable
        const norm = Math.log1p(item.elapsedS) / Math.log1p(maxDur);
        const bh = Math.max(6, Math.round(norm * (H - 8)));
        const rect = document.createElementNS(SVG_NS, 'rect');
        rect.setAttribute('x', (i * slotW + 1.5).toFixed(1));
        rect.setAttribute('y', String(H - bh));
        rect.setAttribute('width', barW.toFixed(1));
        rect.setAttribute('height', String(bh));
        rect.setAttribute('rx', '1.5');
        const stCls = item.status === 'running'
          ? 'btl-live'
          : item.status === 'failed' || item.status === 'error'
            ? 'btl-fail'
            : item.status === 'stalled'
              ? 'btl-stalled'
              : 'btl-ok';
        rect.setAttribute('class', `btl-bar ${stCls}${item.run_id === curId ? ' is-cur' : ''}`);
        const tip = document.createElementNS(SVG_NS, 'title');
        tip.textContent = `${item.run_id} (${item.status.toUpperCase()}) · ${fmtDurationS(item.elapsedS)} · ${item.mods} mods · target: ${item.target || 'PhysProof'} — click to inspect`;
        rect.appendChild(tip);
        rect.addEventListener('click', () => selectBuildRun(item.run_id));
        svg.appendChild(rect);
      }
      const cap = document.createElement('div');
      cap.className = 'bad-timeline-cap';
      cap.textContent = `CHRONOLOGICAL RUN TIMELINE (OLDEST → NEWEST · LOG-SCALED DURATION · CLICK ANY BAR TO INSPECT)`;
      chartWrap.append(cap, svg);
      pFleet.appendChild(chartWrap);
    }

    // Clickable Recent Runs Ledger Table (top 12 runs)
    if (runs.length) {
      const tblWrap = document.createElement('div');
      tblWrap.className = 'tel-tbl-wrap bad-fleet-tbl-wrap';
      const tbl = document.createElement('table');
      tbl.className = 'tel-tbl';
      const thead = document.createElement('thead');
      const hr = document.createElement('tr');
      for (const col of ['RUN & STATUS', 'RIG & ZONE', 'REQUESTED TARGET(S)', 'MODS', 'WALL', 'CPU / RAM', 'CU', 'STACK']) {
        const th = document.createElement('th');
        th.textContent = col;
        if (col === 'MODS' || col === 'WALL' || col === 'CU') th.className = 'num';
        hr.appendChild(th);
      }
      thead.appendChild(hr);
      const tbody = document.createElement('tbody');
      const curId = getSelectedBuildRunId() || build.run_id;
      for (const r of runs.slice(0, 14)) {
        const st = effectiveRunStatus(r);
        const tr = document.createElement('tr');
        if (r.run_id === curId) tr.className = 'selected';
        tr.addEventListener('click', () => selectBuildRun(r.run_id));

        const tdRun = document.createElement('td');
        const stSpan = document.createElement('span');
        stSpan.className = st === 'running' ? 'badge badge-live' : st === 'failed' ? 'badge c-ax' : st === 'stalled' ? 'badge c-sorry' : 'badge c-pure';
        stSpan.textContent = st.toUpperCase();
        const idTxt = document.createElement('span');
        idTxt.className = 'bfr-id';
        idTxt.textContent = ` ${shortRunId(r.run_id)}`;
        const ageTxt = document.createElement('span');
        ageTxt.className = 'bfr-age';
        ageTxt.textContent = r.updated_at ? ` · ${fmtDateClock(r.updated_at, false)}` : '';
        tdRun.append(stSpan, idTxt, ageTxt);

        const tdRig = document.createElement('td');
        const rigCell = document.createElement('span');
        rigCell.className = 'tel-cell-ico';
        const rmach = classifyMachineSpec(r);
        const rBrand = resolveMachineBrand?.(r) || '';
        const rIco = createMachineBrandLogoSvg?.(rBrand, rBrand === 'colab' ? 'rit-logo' : 'rit-brand-logo')
          || createTelIcon(rmach.icon, `tel-ico-sm ${rmach.tone}`);
        rigCell.appendChild(rIco);
        const rfl = createGeoFlagPair(r);
        if (rfl) rigCell.appendChild(rfl);
        const rPool = r.compute_pool ? ` · ${r.compute_pool}` : '';
        rigCell.appendChild(document.createTextNode(`${shortColabHw(r)}${rPool}${r.gcp_region ? ` · ${r.gcp_region}` : r.edge_colo ? ` · ${r.edge_colo}` : ''}`));
        tdRig.appendChild(rigCell);

        const tdTgt = document.createElement('td');
        const tgts = String(r.target || 'PhysProof').split(/\s*\+\s*|\s+/).filter(Boolean);
        tdTgt.textContent = tgts.map((t) => t.split('.').slice(-1)[0]).join(' + ');
        tdTgt.title = r.target || 'PhysProof';

        const tdMods = document.createElement('td');
        tdMods.className = 'num';
        tdMods.textContent = fmtNum(r.module_count || 0);

        const tdWall = document.createElement('td');
        tdWall.className = 'num';
        const elap = Number(r.elapsed_s) > 0
          ? Number(r.elapsed_s)
          : r.started_at && (r.finished_at || r.updated_at)
            ? Math.max(0, ((r.finished_at || r.updated_at) - r.started_at) / 1000)
            : 0;
        tdWall.textContent = elap > 0 ? fmtDurationS(elap) : '—';

        const tdRes = document.createElement('td');
        tdRes.textContent = `${r.last_cpu_pct != null ? `${Math.round(r.last_cpu_pct)}%` : '—'} · ${r.last_ram_used_gb != null ? `${Number(r.last_ram_used_gb).toFixed(1)}G` : '—'}`;

        const tdCu = document.createElement('td');
        tdCu.className = 'num';
        const cuRateR = resolveCuPerHr(r, r, 0.26);
        const cuVal = cuRateR === 0 ? 0 : Number(r.cu_consumed) > 0 ? Number(r.cu_consumed) : (elap / 3600) * cuRateR;
        tdCu.textContent = cuRateR === 0 ? 'LOCAL' : cuVal > 0 ? cuVal.toFixed(4) : '—';

        const tdPin = document.createElement('td');
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        const isPinned = pinnedStackRunIds.has(r.run_id);
        pinBtn.className = `btn btn-xs${isPinned ? ' active' : ''}`;
        pinBtn.dataset.tipKey = 'bad.fleet.stack_btn';
        pinBtn.textContent = isPinned ? 'PINNED' : '+STACK';
        pinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (pinnedStackRunIds.has(r.run_id)) pinnedStackRunIds.delete(r.run_id);
          else {
            pinnedStackRunIds.add(r.run_id);
            userStackPref = true;
          }
          lastBuildStackRenderSig = '';
          lastBuildAnalysisRenderSig = '';
          syncBuildFleetStack(getCurrentRenderedBuild() || build, true);
          renderBuildAnalysisDeck(getCurrentRenderedBuild() || build, true);
        });
        tdPin.appendChild(pinBtn);

        tr.append(tdRun, tdRig, tdTgt, tdMods, tdWall, tdRes, tdCu, tdPin);
        tbody.appendChild(tr);
      }
      tbl.append(thead, tbody);
      tblWrap.appendChild(tbl);
      pFleet.appendChild(tblWrap);
    }

    frag.appendChild(pFleet);
    buildAnalysisDeckEl.replaceChildren(frag);
    if (prevFleetScrollTop > 0) {
      const nextWrap = buildAnalysisDeckEl.querySelector?.('.bad-fleet-tbl-wrap');
      if (nextWrap) nextWrap.scrollTop = prevFleetScrollTop;
    }
  }

  if (buildCompareBtn) {
    buildCompareBtn.addEventListener('click', () => {
      const refBuild = getCurrentRenderedBuild() || ctx.getLatestBuild();
      const curOpen = refBuild ? resolveStackPlan(refBuild).isOpen : Boolean(userStackPref);
      userStackPref = !curOpen;
      if (!userStackPref) pinnedStackRunIds.clear();
      lastBuildStackRenderSig = '';
      if (refBuild) {
        syncBuildFleetStack(refBuild, true);
        lastBuildAnalysisRenderSig = '';
        renderBuildAnalysisDeck(refBuild, true);
      }
    });
  }
  if (buildRunSelectEl) {
    buildRunSelectEl.addEventListener('change', () => {
      if (buildRunSelectEl.value) selectBuildRun(buildRunSelectEl.value);
    });
  }

  return {
    syncBuildInstanceTabs,
    syncBuildRunSelector,
    syncBuildFleetStack,
    renderTelemetryDeckBody,
    invalidateStackSig() {
      lastBuildStackRenderSig = '';
    },
    setFetchError(runId) {
      if (buildRunBadgeEl) buildRunBadgeEl.textContent = `${runId} · FETCH ERR (offline?)`;
    },
  };
}
