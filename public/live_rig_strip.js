// PhysProof Live — Strictly Lazy Compact Live Feed Compute Strip (Colab + Local Workstation)
// Extracted from live_ui.js to keep live_ui.js well below its 345 KB cap while delivering:
//   1. Live compute strip (full live sparkline when running; sleek 1-line standby bar during 15m cooldown; auto-hides back to #telemetry when idle).
//   2. Provider-aware brand badges (Colab, Lenovo Legion circle, Apple MacBook).
//   3. Frame-1 cold-boot readout fallback from recent_runs.last_cpu_pct / last_ram_used_gb before WS samples arrive.

export const RIG_IDLE_HIDE_MS = 15 * 60 * 1000;
const RIG_STALE_CHECK_MS = 5 * 60 * 1000 + 1000;

export function runLastActivityTs(r) {
  if (!r) return 0;
  const smps = Array.isArray(r.samples) ? r.samples : null;
  const lastSmpTs = smps && smps.length ? Number(smps[smps.length - 1]?.ts || 0) : 0;
  return Math.max(Number(r.finished_at || 0), Number(r.updated_at || 0), lastSmpTs, Number(r.started_at || 0));
}

export function isLiveRigActive(build, effectiveRunStatus, nowMs = Date.now(), idleHideMs = RIG_IDLE_HIDE_MS) {
  if (!build) return false;
  if (effectiveRunStatus(build) === 'running') return true;
  const lastTs = runLastActivityTs(build);
  return lastTs > 0 && nowMs - lastTs <= idleHideMs;
}

export function createLiveRigStrip(d) {
  const {
    createTelIcon,
    createColabLogoSvg,
    resolveMachineBrand,
    createMachineBrandLogoSvg,
    classifyMachineSpec,
    createGeoFlagPair,
    formatRigHostSummary,
    shortRigCpuModel,
    computeSparkTimeAxis,
    findSampleAtFrac,
    computeProofYield,
    drawSparkline,
    renderSparkTimeAxis,
    effectiveRunStatus,
    fmtLiveClockOnly,
    fmtCompactSpanS,
    fmtNum,
    recentMainTraceEvents,
    onOpenTelemetry,
  } = d;

  function fmtRelAge(tsMs) {
    if (!tsMs) return '';
    const s = Math.max(0, Math.round((Date.now() - tsMs) / 1000));
    if (s < 60) return `${s}s ago`;
    if (s < 3600) return `${Math.floor(s / 60)}m ago`;
    if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
    return `${Math.floor(s / 86400)}d ago`;
  }

  function isLocalBuild(build, h) {
    const prov = String(h?.provider || build?.provider || '').toLowerCase();
    const mt = String(h?.machine_type || build?.machine_type || '').toLowerCase();
    const rid = String(build?.run_id || '').toLowerCase();
    return prov.includes('local') || mt.startsWith('local-') || rid.startsWith('local-');
  }

  function fleetMachineKey(r, h) {
    const local = isLocalBuild(r, h);
    const mt = String(h?.machine_type || r?.machine_type || '').toLowerCase();
    const cores = h?.cpu_cores || r?.cpu_cores || 0;
    const colo = h?.edge_colo || r?.edge_colo || '';
    if (local) return `local:${mt || `${h?.distro || r?.runtime_tier || 'ws'}:${cores}`}`;
    return `colab:${mt || `${cores}c`}:${colo}`;
  }

  function fleetShortLabel(r, h, local) {
    const mt = String(h?.machine_type || r?.machine_type || '');
    const accel = String(h?.accelerator || r?.accelerator || '');
    const cpu = String(h?.cpu_model || r?.cpu_model || '');
    const distro = String(h?.distro || r?.runtime_tier || '');
    const cores = h?.cpu_cores || r?.cpu_cores || 0;
    const colo = h?.edge_colo || r?.edge_colo || '';
    const pool = String(h?.compute_pool || r?.compute_pool || '').trim();
    if (local) {
      const brand = resolveMachineBrand?.(h) || resolveMachineBrand?.(r) || '';
      const gpuM = /rtx\s*\d+|m[1-5]\s*(?:pro|max|ultra)?/i.exec(`${accel} ${cpu} ${mt}`);
      const hw = gpuM ? gpuM[0].replace(/\s+/g, '') : cores ? `${cores}c` : 'WS';
      if (brand === 'legion' || brand === 'apple') return hw;
      const osTag = /win/i.test(mt) || /win/i.test(distro) ? 'Win' : /mac|darwin/i.test(mt) || /mac/i.test(distro) ? 'Mac' : /linux/i.test(mt) || /linux/i.test(distro) ? 'Linux' : 'Local';
      return `${osTag} ${hw}`;
    }
    const gpuM = /(?:h100|a100|l4|t4|g4|v6e)/i.exec(accel || mt);
    const hw = gpuM ? gpuM[0].toUpperCase() : cores ? `${cores}c` : pool || 'VM';
    return colo ? `${hw}·${colo}` : hw;
  }

  function renderFleetRibbon({ tabsEl, build, curId, buildSnapshotsByRunId, onSelectRun }) {
    if (!tabsEl) return;
    const rawRuns = [];
    if (Array.isArray(build?.recent_runs)) rawRuns.push(...build.recent_runs);
    if (build?.run_id && !rawRuns.some((r) => r?.run_id === build.run_id)) {
      rawRuns.unshift({
        run_id: build.run_id,
        status: build.status,
        started_at: build.started_at,
        updated_at: build.updated_at,
        provider: build.host?.provider,
        runtime_tier: build.host?.runtime_tier,
        machine_type: build.host?.machine_type,
        cpu_cores: build.host?.cpu_cores,
        accelerator: build.host?.accelerator,
        edge_colo: build.host?.edge_colo,
        last_cpu_pct: build.samples?.length ? build.samples[build.samples.length - 1].cpu_pct : undefined,
      });
    }
    const liveRuns = [];
    const seenLiveKeys = new Set();
    const seenRunIds = new Set();
    for (const r of rawRuns) {
      if (!r?.run_id || seenRunIds.has(r.run_id)) continue;
      if (effectiveRunStatus(r) === 'running') {
        seenRunIds.add(r.run_id);
        const h = buildSnapshotsByRunId?.get(r.run_id)?.host || r.host || r;
        seenLiveKeys.add(fleetMachineKey(r, h));
        liveRuns.push({ run: r, host: h, live: true });
      }
    }
    liveRuns.sort((a, b) => (a.run.started_at || 0) - (b.run.started_at || 0) || a.run.run_id.localeCompare(b.run.run_id));

    const standbyRuns = [];
    const seenStandbyKeys = new Set(seenLiveKeys);
    const recentCutoff = Date.now() - RIG_IDLE_HIDE_MS;
    for (const r of rawRuns) {
      if (!r?.run_id || seenRunIds.has(r.run_id)) continue;
      if (runLastActivityTs(r) < recentCutoff) continue;
      const h = buildSnapshotsByRunId?.get(r.run_id)?.host || r.host || r;
      const hasHw = Boolean(h?.cpu_cores || r?.cpu_cores || h?.machine_type || r?.machine_type || h?.accelerator || r?.accelerator || h?.edge_colo || r?.edge_colo || h?.compute_pool || r?.compute_pool);
      if (!hasHw && r.run_id !== curId) continue;
      const mk = fleetMachineKey(r, h);
      if (seenStandbyKeys.has(mk)) continue;
      seenStandbyKeys.add(mk);
      seenRunIds.add(r.run_id);
      standbyRuns.push({ run: r, host: h, live: false });
      if (liveRuns.length + standbyRuns.length >= 5) break;
    }

    const fleet = [...liveRuns, ...standbyRuns];
    if (fleet.length < 2) {
      tabsEl.hidden = true;
      tabsEl.replaceChildren();
      return;
    }
    tabsEl.hidden = false;
    const frag = document.createDocumentFragment();
    const lbl = document.createElement('span');
    lbl.className = 'rit-fleet-lbl';
    lbl.dataset.tipKey = 'rig.fleet_lbl';
    lbl.textContent = `FLEET (${liveRuns.length} LIVE/${fleet.length})`;
    frag.appendChild(lbl);

    for (const slot of fleet) {
      const { run: r, host: h, live } = slot;
      const isActive = r.run_id === curId;
      const local = isLocalBuild(r, h);
      const cached = buildSnapshotsByRunId?.get(r.run_id);
      const lastSmp = cached?.samples?.length ? cached.samples[cached.samples.length - 1] : null;
      const cpuPct = lastSmp ? lastSmp.cpu_pct : r.last_cpu_pct;
      const mach = classifyMachineSpec(h);
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'tab';
      b.className = `rig-inst-tab${isActive ? ' active' : ''}${local ? ' rit-local' : ' rit-colab'}${live ? '' : ' rit-standby'}`;
      b.setAttribute('aria-selected', isActive ? 'true' : 'false');
      const brand = resolveMachineBrand?.(h) || resolveMachineBrand?.(r) || (local ? '' : 'colab');
      b.dataset.tipKey = local
        ? (brand === 'legion' ? 'rig.fleet_tab_legion' : brand === 'apple' ? 'rig.fleet_tab_apple' : 'rig.fleet_tab_local')
        : 'rig.fleet_tab_colab';
      b.dataset.tipLive = `${r.run_id} (${local ? 'Local Workstation · 0 CU/hr' : h?.provider || 'Google Colab'} · ${live ? 'LIVE' : 'STANDBY'})`;
      const dot = document.createElement('span');
      dot.className = live ? 'dot streaming' : 'dot';
      const ico = createMachineBrandLogoSvg?.(brand, brand === 'colab' ? 'rit-logo' : 'rit-brand-logo')
        || (local ? createTelIcon(mach.icon, `tel-ico-sm ${mach.tone}`) : createColabLogoSvg('rit-logo'));
      b.append(dot, ico, document.createTextNode(fleetShortLabel(r, h, local)));
      if (typeof cpuPct === 'number' && Number.isFinite(cpuPct)) {
        const sp = document.createElement('span');
        sp.className = 'rit-cpu';
        sp.textContent = `${Math.round(cpuPct)}%`;
        b.appendChild(sp);
      }
      if (local) {
        const cu = document.createElement('span');
        cu.className = 'rit-cu';
        cu.textContent = '0 CU';
        b.appendChild(cu);
      }
      b.addEventListener('click', () => onSelectRun?.(r.run_id));
      frag.appendChild(b);
    }
    tabsEl.replaceChildren(frag);
  }

  function fallbackSampleFromRun(build, h) {
    const runs = Array.isArray(build?.recent_runs) ? build.recent_runs : [];
    const rr = runs.find((r) => r?.run_id === build.run_id) || runs[0] || null;
    if (!rr) return null;
    const cpu = typeof rr.last_cpu_pct === 'number' && Number.isFinite(rr.last_cpu_pct) ? rr.last_cpu_pct : null;
    const ram = typeof rr.last_ram_used_gb === 'number' && Number.isFinite(rr.last_ram_used_gb) ? rr.last_ram_used_gb : null;
    if (cpu == null && ram == null) return null;
    return {
      ts: rr.updated_at || build.updated_at || Date.now(),
      cpu_pct: cpu ?? 0,
      ram_used_gb: ram ?? 0,
      ram_total_gb: Number(h?.ram_total_gb || rr.ram_total_gb || 0),
      disk_r_mbs: 0,
      disk_w_mbs: 0,
      net_rx_mbs: 0,
      net_tx_mbs: 0,
      load1: 0,
    };
  }

  function renderRigMetricsReadout(metricsEl, smp, scrubInfo = null) {
    if (!metricsEl || !smp) return;
    const diskIo = (smp.disk_r_mbs || 0) + (smp.disk_w_mbs || 0);
    const netIo = (smp.net_rx_mbs || 0) + (smp.net_tx_mbs || 0);
    const frag = document.createDocumentFragment();
    const addPart = (cls, text, first = false) => {
      if (!first) {
        const sep = document.createElement('span');
        sep.className = 'rm-sep';
        sep.textContent = '·';
        frag.appendChild(sep);
      }
      const sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = text;
      frag.appendChild(sp);
    };
    let first = true;
    if (scrubInfo) {
      const clk = scrubInfo.ts ? fmtLiveClockOnly(scrubInfo.ts) : '—';
      const off = `+${fmtCompactSpanS(scrubInfo.offsetS)}`;
      addPart('rm-ts', `${clk} (${off})`, first);
      first = false;
    }
    addPart('rm-cpu', `CPU ${Number(smp.cpu_pct || 0).toFixed(0)}%`, first);
    const ramTot = Number(smp.ram_total_gb || 0);
    addPart('rm-ram', ramTot > 0 ? `RAM ${Number(smp.ram_used_gb || 0).toFixed(1)}/${ramTot.toFixed(0)}G` : `RAM ${Number(smp.ram_used_gb || 0).toFixed(1)}G`);
    if (typeof smp.gpu_pct === 'number' && Number.isFinite(smp.gpu_pct) && smp.gpu_pct > 0) {
      addPart('rm-io', `GPU ${Math.round(smp.gpu_pct)}%`);
    }
    metricsEl.replaceChildren(frag);
    metricsEl.classList.toggle('is-right', Boolean(scrubInfo && scrubInfo.xFrac < 0.44));
    const fullTip =
      `CPU ${Number(smp.cpu_pct || 0).toFixed(1)}% (cyan) · RAM ${Number(smp.ram_used_gb || 0).toFixed(2)}/${ramTot.toFixed(0)} GB (green) · Load1 ${Number(smp.load1 || 0).toFixed(2)} · Disk IO ${diskIo.toFixed(1)} MB/s · Net ${netIo.toFixed(1)} MB/s`;
    metricsEl.dataset.tipKey = 'rig.metrics';
    metricsEl.dataset.tipLive = fullTip;
    metricsEl.removeAttribute('title');
    if (metricsEl.parentElement) metricsEl.parentElement.removeAttribute('title');
  }

  function renderRigSpecsPanel(panelEl, build, axisInfo) {
    if (!panelEl || panelEl.hidden || !build) return;
    const h = build.host || {};
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const last = samples.length ? samples[samples.length - 1] : fallbackSampleFromRun(build, h);
    const startTs = axisInfo?.startTs || Number(build.started_at || 0);
    const spanTxt = axisInfo?.spanLabel || (build.summary?.elapsed_s ? fmtCompactSpanS(Number(build.summary.elapsed_s)) : '—');
    const cpuArch = [h.cpu_arch || '', h.cpu_cores ? `${h.cpu_cores}c/${h.cpu_threads || h.cpu_cores}t` : '', h.cpu_mhz ? `${(Number(h.cpu_mhz) / 1000).toFixed(2)}GHz` : ''].filter(Boolean).join(' · ');
    const cpuFlags = String(h.cpu_flags || '').trim();
    const leanShort = String(h.lean_version || '').replace(/^Lean\s*\(version\s*/i, 'Lean ').replace(/,\s*x86_64.*$/, '').replace(/\)$/, '').trim();
    const lakeShort = String(h.lake_version || '').replace(/\s*\(Lean.*$/, '').trim();
    const mach = classifyMachineSpec(h);
    const cells = [
      ['MACHINE & TIER', [h.provider || 'Google Colab', h.runtime_tier || '', h.machine_type || ''].filter(Boolean).join(' · ') || '—', false, mach.icon, mach.tone, false],
      ['PROCESSOR & CACHE', [shortRigCpuModel(h.cpu_model) || '—', cpuArch, h.cpu_cache ? h.cpu_cache.replace(/\s*\([^)]*\)/g, '') : '', cpuFlags ? cpuFlags.toUpperCase().split(/\s+/).slice(0, 6).join('/') : ''].filter(Boolean).join(' · '), true, 'cpu', '', false],
      ['ACCELERATOR / GPU', h.accelerator || 'None (CPU)', false, mach.kind === 'gpu' ? 'gpu' : mach.kind === 'tpu' ? 'tpu' : 'bolt', mach.kind !== 'cpu' ? mach.tone : '', false],
      ['MEMORY & DISK', [
        h.ram_total_gb ? `${last ? `${Number(last.ram_used_gb || 0).toFixed(1)} / ` : ''}${Number(h.ram_total_gb).toFixed(2)} GB RAM${h.swap_total_gb != null ? ` (${h.swap_total_gb}G swap)` : ''}` : '',
        h.disk_total_gb ? `${h.disk_free_gb != null ? `${Number(h.disk_free_gb).toFixed(1)} / ` : ''}${Number(h.disk_total_gb).toFixed(1)} GB ${h.disk_fs || 'disk'} free` : '',
      ].filter(Boolean).join(' · ') || '—', true, 'ram', '', false],
      ['OS & TOOLCHAIN', [h.distro || '', h.kernel || '', leanShort, lakeShort].filter(Boolean).join(' · ') || '—', true, 'os', '', false],
      ['NETWORK & RUN WINDOW', [
        [h.gcp_zone || h.gcp_region || '', h.edge_colo || '', h.asn ? `${h.asn}${h.as_org ? ` ${h.as_org}` : ''}` : ''].filter(Boolean).join(' · '),
        build.run_id ? `run ${build.run_id}` : '',
        startTs ? `started ${fmtLiveClockOnly(startTs)} (${spanTxt} · ${fmtNum(samples.length || build.sample_count || 0)} samples)` : '',
      ].filter(Boolean).join(' · ') || '—', true, 'globe', '', true],
    ];
    const frag = document.createDocumentFragment();
    for (const [k, v, wrap, ico, tone, showFlags] of cells) {
      const cell = document.createElement('div');
      cell.className = 'rig-spec-cell';
      cell.dataset.tipKey = 'rig.spec_cell';
      cell.dataset.tipLive = `${k}: ${v}`;
      const ke = document.createElement('span');
      ke.className = 'rig-spec-k';
      ke.append(createTelIcon(ico, `tel-ico-sm${tone ? ` ${tone}` : ''}`), document.createTextNode(k));
      const ve = document.createElement('span');
      ve.className = wrap ? 'rig-spec-v is-wrap' : 'rig-spec-v';
      if (showFlags) {
        const flags = createGeoFlagPair(h);
        if (flags) ve.appendChild(flags);
      }
      ve.appendChild(document.createTextNode(v));
      cell.append(ke, ve);
      frag.appendChild(cell);
    }
    panelEl.replaceChildren(frag);
  }

  function wireRigStripControls(els) {
    if (!els || els._wired) return;
    els._wired = true;
    els._standbyExpanded = false;
    if (els.specsBtn && els.specsPanel) {
      els.specsBtn.addEventListener('click', () => {
        const nextOpen = els.specsPanel.hidden;
        els.specsPanel.hidden = !nextOpen;
        els.specsBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
        els.specsBtn.textContent = nextOpen ? 'SPECS ▴' : 'SPECS ▾';
        if (nextOpen && els._lastBuild) renderRigSpecsPanel(els.specsPanel, els._lastBuild, els._lastAxis);
      });
      const topRow = els.specsBtn.parentElement;
      if (topRow && !topRow.querySelector('.rig-chart-toggle')) {
        const chBtn = document.createElement('button');
        chBtn.type = 'button';
        chBtn.className = 'btn btn-xs rig-specs-btn rig-chart-toggle';
        chBtn.textContent = 'CHART ▾';
        chBtn.dataset.tipKey = 'rig.chart_toggle';
        chBtn.hidden = true;
        chBtn.addEventListener('click', () => {
          els._standbyExpanded = !els._standbyExpanded;
          if (els._lastBuild) renderCompactRigStrip(els._lastBuild, els, els._lastBadge || 'COLAB');
        });
        const telBtn = document.createElement('button');
        telBtn.type = 'button';
        telBtn.className = 'btn btn-xs rig-specs-btn rig-tel-jump';
        telBtn.textContent = 'TEL ↗';
        telBtn.dataset.tipKey = 'rig.tel_jump';
        telBtn.addEventListener('click', () => onOpenTelemetry?.());
        topRow.insertBefore(chBtn, els.specsBtn);
        topRow.appendChild(telBtn);
        els._chartToggleBtn = chBtn;
      }
    }
    if (els.spark) {
      els.spark.dataset.tipKey = 'rig.spark';
      els.spark.addEventListener('pointermove', (e) => {
        const st = els._sparkState;
        if (!st || st.samples.length < 2) return;
        const rect = els.spark.getBoundingClientRect();
        if (rect.width <= 0) return;
        const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const hit = findSampleAtFrac(st.samples, frac);
        if (!hit?.sample) return;
        st.scrub = hit;
        drawSparkline(els.spark, st.series, st.maxVal, st.isRunning, {
          timestamps: st.timestamps, yTopLabel: st.yTopLabel, yLabelAlign: 'right', scrubIdx: hit.index, scrubFrac: hit.xFrac,
        });
        renderRigMetricsReadout(els.metrics, hit.sample, hit);
      });
      els.spark.addEventListener('pointerleave', () => {
        const st = els._sparkState;
        if (!st) return;
        st.scrub = null;
        drawSparkline(els.spark, st.series, st.maxVal, st.isRunning, {
          timestamps: st.timestamps, yTopLabel: st.yTopLabel, yLabelAlign: 'right',
        });
        if (st.lastSample) renderRigMetricsReadout(els.metrics, st.lastSample, null);
      });
    }
  }

  function clearIdleHideTimer(els) {
    if (els?._idleHideTimer) {
      clearTimeout(els._idleHideTimer);
      els._idleHideTimer = null;
    }
  }

  function hideCompactRigStrip(els) {
    if (!els?.strip) return;
    clearIdleHideTimer(els);
    els.strip.hidden = true;
    els._standbyExpanded = false;
    if (els.specsPanel) els.specsPanel.hidden = true;
    if (els.specsBtn) {
      els.specsBtn.setAttribute('aria-expanded', 'false');
      els.specsBtn.textContent = 'SPECS ▾';
    }
  }

  function renderCompactRigStrip(build, els, defaultBadge) {
    if (!els?.strip) return;
    if (!build) {
      hideCompactRigStrip(els);
      return;
    }
    const h = build.host || {};
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const hasRun = Boolean(build.run_id || samples.length || build.recent_runs?.length || h.provider || h.cpu_cores);
    const nowMs = Date.now();
    if (!hasRun || !isLiveRigActive(build, effectiveRunStatus, nowMs)) {
      hideCompactRigStrip(els);
      return;
    }
    wireRigStripControls(els);
    const sm = build.summary || {};
    const last = samples.length ? samples[samples.length - 1] : fallbackSampleFromRun(build, h);
    const effStatus = effectiveRunStatus(build);
    const isRunning = effStatus === 'running';
    const lastTs = runLastActivityTs(build);
    clearIdleHideTimer(els);
    const recheckMs = isRunning
      ? Math.max(1000, RIG_STALE_CHECK_MS - Math.max(0, nowMs - lastTs))
      : Math.max(250, RIG_IDLE_HIDE_MS - Math.max(0, nowMs - lastTs) + 250);
    els._idleHideTimer = setTimeout(() => {
      els._idleHideTimer = null;
      if (els._lastBuild) renderCompactRigStrip(els._lastBuild, els, els._lastBadge || defaultBadge);
    }, recheckMs);
    const localRig = isLocalBuild(build, h);
    const compactStandby = !isRunning && !els._standbyExpanded;

    const axisInfo = computeSparkTimeAxis(samples, build.started_at, build.updated_at);
    els._lastBuild = build;
    els._lastAxis = axisInfo;
    els._lastBadge = defaultBadge;

    els.strip.hidden = false;
    els.strip.classList.toggle('is-standby', compactStandby);
    els.strip.classList.toggle('is-idle-run', !isRunning);
    if (els._chartToggleBtn) {
      els._chartToggleBtn.hidden = isRunning;
      els._chartToggleBtn.textContent = els._standbyExpanded ? 'CHART ▴' : 'CHART ▾';
      els._chartToggleBtn.setAttribute('aria-expanded', els._standbyExpanded ? 'true' : 'false');
    }

    const stateTag = isRunning ? 'LIVE' : effStatus === 'stalled' ? 'STALLED' : effStatus === 'failed' ? 'FAILED' : 'LAST';
    const rigMach = classifyMachineSpec(h);
    const rigBrand = resolveMachineBrand?.(h) || resolveMachineBrand?.(build) || (localRig ? '' : 'colab');
    if (localRig) {
      els.badge.className = `badge badge-local${isRunning ? ' badge-live' : ' is-idle'}`;
      const lbl = document.createElement('span');
      lbl.textContent = rigBrand === 'legion' || rigBrand === 'apple' ? stateTag : `LOCAL ${stateTag}`;
      const bIco = createMachineBrandLogoSvg?.(rigBrand, 'rig-brand-logo') || createTelIcon(rigMach.icon, `tel-ico-sm ${rigMach.tone}`);
      els.badge.replaceChildren(bIco, lbl);
      const brandLabel = rigBrand === 'legion' ? 'Lenovo Legion' : rigBrand === 'apple' ? 'Apple MacBook' : h.provider || 'Local Workstation';
      els.badge.dataset.tipKey = rigBrand === 'legion' ? 'rig.badge_legion' : rigBrand === 'apple' ? 'rig.badge_apple' : 'rig.badge_local';
      els.badge.dataset.tipLive = `${brandLabel} (${effStatus.toUpperCase()}) · 0 CU/hr`;
      els.badge.removeAttribute('title');
      els.badge.setAttribute('aria-label', `${brandLabel} ${stateTag}`);
    } else if (defaultBadge === 'COLAB') {
      els.badge.className = `badge badge-colab${isRunning ? ' badge-live' : ' is-idle'}`;
      const lbl = document.createElement('span');
      lbl.className = 'rig-colab-txt';
      lbl.textContent = stateTag;
      els.badge.replaceChildren(createColabLogoSvg('rig-colab-logo'), lbl);
      els.badge.dataset.tipKey = 'rig.badge_colab';
      els.badge.dataset.tipLive = `${h.provider || 'Google Colab'} (${effStatus.toUpperCase()})`;
      els.badge.removeAttribute('title');
      els.badge.setAttribute('aria-label', `Google Colab ${stateTag}`);
    } else {
      els.badge.textContent = `${defaultBadge} ${stateTag}`;
      els.badge.className = isRunning ? 'badge badge-live' : 'badge';
      els.badge.dataset.tipKey = 'rig.badge_local';
      els.badge.dataset.tipLive = `${defaultBadge} (${effStatus.toUpperCase()})`;
      els.badge.removeAttribute('title');
    }

    const hostSummary = formatRigHostSummary(h, localRig ? 'LOCAL' : defaultBadge);
    const rigFlags = createGeoFlagPair(h);
    const hostTxt = document.createElement('span');
    hostTxt.className = 'rig-host-txt';
    hostTxt.textContent = hostSummary || build.target || defaultBadge;
    const hostIco = localRig && (rigBrand === 'legion' || rigBrand === 'apple')
      ? createMachineBrandLogoSvg?.(rigBrand, 'rit-brand-logo')
      : createTelIcon(rigMach.icon, `tel-ico-sm ${rigMach.tone}`);
    els.host.replaceChildren(
      hostIco,
      ...(rigFlags ? [rigFlags] : []),
      hostTxt
    );
    els.host.dataset.tipKey = 'rig.host';
    els.host.dataset.tipLive = [
      `${h.provider || 'Google Colab'} · ${h.runtime_tier || ''}${h.machine_type ? ` (${h.machine_type})` : ''}`,
      h.cpu_model ? `${h.cpu_model} (${h.cpu_cores || '?'}c/${h.cpu_threads || '?'}t)` : '',
      h.accelerator || '',
      build.run_id ? `Run ${build.run_id} (${effStatus})` : '',
    ].filter(Boolean).join(' · ');
    els.host.removeAttribute('title');

    const cuRate = sm.cu_per_hr || h.cu_per_hr || 0;
    const cuUsed = localRig
      ? '0 CU'
      : sm.cu_consumed != null
        ? `${Number(sm.cu_consumed).toFixed(4)} CU`
        : cuRate
          ? `${cuRate} CU/hr`
          : '';
    const elapSec = sm.elapsed_s ? Number(sm.elapsed_s) : (axisInfo?.spanS || 0);
    const elap = elapSec > 0 ? fmtCompactSpanS(elapSec) : '';
    const yieldStats = computeProofYield(build, defaultBadge === 'COLAB' ? recentMainTraceEvents : []);

    if (compactStandby) {
      const ramTot = Number(last?.ram_total_gb || h.ram_total_gb || 0);
      const lastBits = [
        last ? `CPU ${Math.round(last.cpu_pct || 0)}%` : '',
        last && ramTot > 0 ? `RAM ${Number(last.ram_used_gb || 0).toFixed(1)}/${ramTot.toFixed(0)}G` : '',
        fmtRelAge(build.updated_at || build.finished_at || build.started_at),
        cuUsed,
      ].filter(Boolean);
      els.cu.textContent = lastBits.join(' · ') || elap || 'standby';
    } else {
      const yieldBits = [];
      if (yieldStats && yieldStats.modsPerHr >= 0.5) {
        yieldBits.push(`${yieldStats.modsPerHr >= 10 ? Math.round(yieldStats.modsPerHr) : yieldStats.modsPerHr.toFixed(1)} mod/h`);
        if (yieldStats.medianSec > 0) {
          yieldBits.push(yieldStats.medianSec >= 10 ? `${Math.round(yieldStats.medianSec)}s med` : `${yieldStats.medianSec.toFixed(1)}s med`);
        }
        if (!localRig && yieldStats.usdPerMod > 0) {
          const pStr = yieldStats.usdPerMod < 0.01 ? `${(yieldStats.usdPerMod * 100).toFixed(2)}¢/mod` : `$${yieldStats.usdPerMod.toFixed(2)}/mod`;
          yieldBits.push(`~${pStr}`);
        }
      }
      els.cu.textContent = [elap, cuUsed, ...yieldBits].filter(Boolean).join(' · ');
    }
    els.cu.dataset.tipKey = 'rig.cu';
    if (yieldStats) {
      els.cu.dataset.tipLive = `Proof yield: ${yieldStats.count} compiled modules · ${yieldStats.modsPerHr.toFixed(1)} modules/hr${yieldStats.medianSec > 0 ? ` · ${yieldStats.medianSec.toFixed(1)}s median` : ''}`;
    } else {
      delete els.cu.dataset.tipLive;
    }
    els.cu.removeAttribute('title');

    if (els.specsPanel && !els.specsPanel.hidden) renderRigSpecsPanel(els.specsPanel, build, axisInfo);

    if (last && !els._sparkState?.scrub) renderRigMetricsReadout(els.metrics, last, null);
    else if (!last) els.metrics.textContent = sm.cache_status || build.target || 'awaiting samples…';

    if (compactStandby) return;
    renderSparkTimeAxis(els.axis, axisInfo, isRunning);
    if (samples.length >= 2 && els.spark) {
      const ramPct = samples.map((x) => (x.ram_total_gb > 0 ? (100 * x.ram_used_gb) / x.ram_total_gb : 0));
      const timestamps = samples.map((x) => Number(x.ts || 0));
      const series = [
        { vals: samples.map((x) => x.cpu_pct), color: '#38bdf8' },
        { vals: ramPct, color: '#34d399' },
      ];
      const prevScrub = els._sparkState?.scrub || null;
      els._sparkState = { samples, timestamps, series, maxVal: 100, isRunning, yTopLabel: '100%', lastSample: last, scrub: prevScrub };
      drawSparkline(els.spark, series, 100, isRunning, {
        timestamps, yTopLabel: '100%', yLabelAlign: 'right',
        ...(prevScrub ? { scrubIdx: prevScrub.index, scrubFrac: prevScrub.xFrac } : {}),
      });
    }
  }

  return { renderCompactRigStrip, renderRigSpecsPanel, renderRigMetricsReadout, wireRigStripControls, renderFleetRibbon };
}
