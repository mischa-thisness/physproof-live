// PhysProof Live — Lazy-Loaded 3D α Ray-Traced Minkowski Causal Observatory Engine (Waves 2–4)
// Clean-room WebGPU Hybrid Analytic Ray-Cast Polyhedra + 1,155 Trunks + K=4 Ray-Capsules
// + 64^3 (8 MiB) / 32^3 (0.5 MiB) L1-SH Emissive Froxel GI Compute + Top-K Analytic Specular
// + Feynman Path-Integral Thinking Filaments + WCAG-Safe 0.55 Hz Kilonova Shells + Audit UV Planes
// + 5 Equatorial Wasserstein-Landauer Synchrotron Rings + 5 Room Stations + Bounded Auto-Director
// + 32-Inch 4K Ambient Active-Screensaver Mode + Mobile 2-Stage Touch LOD + Tier-M2 WebGL2 Fallback.
// STRICT CSP: ZERO innerHTML, ZERO inline style mutations, ZERO external dependencies.

const {
  TRUNK_SEGS_3D,
  CONE_RADIAL_SEGS,
  FEYNMAN_SEGS,
  RING_SEGS,
  FROXEL_GI_WGSL,
  GRAPH_3D_WGSL,
  GL2_CRYSTAL_VS,
  GL2_CRYSTAL_FS,
  GL2_LINE_VS,
  GL2_LINE_FS,
} = await import(`./graph_3d_shaders.js${new URL(import.meta.url).search}`);

const MAX_CAPSULES = 1024;
const MAX_EMITTERS = 128;
const MAX_FEYNMAN_ARCS = 1024;
const MAX_WAVE_SHELLS = 20;
const MAX_RINGS = 96; // 5 synchrotrons + 5 room stations + 1 unanchored bus + up to 85 sub-satellites
const BUILD_WAVE_RING_CAP = 4096; // 10.24 s @ 400 Hz .olean replay without wrap

const Z_MORPH_IN_MS = 800;
const Z_MORPH_OUT_MS = 550;
const Z_MODE_MORPH_MS = 420;
const KAPPA_W = 0.042; // Calibrated CU-eq/module Landauer thermodynamic pivot (DR-20261225-A8D6)

const FLAG_SORRY = 2;
const FLAG_AXIOM = 4;
const FLAG_VENDOR = 8;

const SHAPE_CIRCLE = 0;
const SHAPE_DIAMOND = 1;
const SHAPE_HEX = 2;
const SHAPE_TRI = 3;
const SHAPE_SQUARE = 4;
const SHAPE_RING = 5;

// =========================================================================
// Pure Physics & Auto-Director Exported Helpers (Deterministically Testable)
// =========================================================================

export function computeLandauerEfficiency(cuBurnPerMod) {
  const burn = Number.isFinite(cuBurnPerMod) ? Math.max(0, cuBurnPerMod) : 0;
  return 1.0 / (1.0 + burn / KAPPA_W);
}

export function computeSynchrotronGamma(accelerator = '', cpuPct = 0, gpuPct = 0) {
  const acc = String(accelerator || '').toLowerCase();
  const load = Math.max(0, Math.min(1, Math.max(Number(cpuPct) || 0, Number(gpuPct) || 0) / 100));
  if (acc.includes('5090') || acc.includes('blackwell') || acc.includes('4090')) return 4.4 + 0.6 * load;
  if (acc.includes('h100') || acc.includes('a100')) return 3.9 + 0.6 * load;
  if (acc.includes('g4') || acc.includes('l4') || acc.includes('tpu') || acc.includes('rtx')) return 2.8 + 0.6 * load;
  if (acc.includes('apple') || acc.includes('m3') || acc.includes('m4') || acc.includes('mac')) return 2.2 + 0.5 * load;
  return 1.25 + 0.65 * load;
}

export function efficiencyColorRGB(eta) {
  const e = Math.max(0, Math.min(1, Number.isFinite(eta) ? eta : 0.75));
  if (e >= 0.5) {
    const t = (e - 0.5) / 0.5;
    // 5,500K crisp white -> 8,200K sapphire-cyan
    return [0.88 - t * 0.64, 0.94 - t * 0.14, 1.00];
  }
  const t = e / 0.5;
  // 3,200K amber waste heat -> 5,500K warm white
  return [0.99 - t * 0.11, 0.56 + t * 0.38, 0.14 + t * 0.86];
}

function cubicInOut(t) {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) * 0.5;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function mix1(a, b, t) {
  return a + (b - a) * t;
}

function mix3(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function wrapAngleDiff(a, b) {
  let d = ((b - a + Math.PI) % (Math.PI * 2));
  if (d < 0) d += Math.PI * 2;
  return d - Math.PI;
}

/**
 * Bounded Kinematic Hysteresis Auto-Director (Wave 4 — DR-20261225-A8D6).
 * Guarantees:
 *   - 3.5 s exponentially decaying 3D interest field
 *   - 8.0 s minimum shot dwell & +35% hysteresis to suppress burst thrashing
 *   - 1.5 s priority preemption ONLY on breakthrough kilonovas or new compile faults
 *   - Critically damped spring camera slewing clamped <= 10.87 deg/s
 *   - < 180 ms saccadic dissolve cut across > 45 deg jumps (zero TV vection)
 *   - 0 ms manual user input preemption (12 s grace window)
 */
export class BoundedDirector {
  constructor(opts = {}) {
    this.tauDecaySec = opts.tauDecaySec ?? 3.5;
    this.minDwellSec = opts.minDwellSec ?? 8.0;
    this.switchHysteresis = opts.switchHysteresis ?? 1.35;
    this.priorityGuardSec = opts.priorityGuardSec ?? 1.5;
    this.maxSlewDegPerSec = opts.maxSlewDegPerSec ?? 10.87;
    this.cutAngleDeg = opts.cutAngleDeg ?? 45.0;
    this.cutDurationMs = opts.cutDurationMs ?? 160;
    this.manualGraceSec = opts.manualGraceSec ?? 12.0;
    this.idleOrbitDegPerSec = opts.idleOrbitDegPerSec ?? 1.8;

    this.enabled = false;
    this.manualHoldUntilMs = 0;
    this.lastSwitchMs = -1e9;
    this.switchCount = 0;
    this.peakSlewDegPerSec = 0;
    this.cutUntilMs = 0;
    this.activeTarget = null; // { id, x, y, z, az, weight, priority }
    this.candidates = new Map(); // clusterKey -> { id, x, y, z, weight, lastMs, priority }
  }

  setEnabled(on, nowMs = 0) {
    this.enabled = Boolean(on);
    if (this.enabled) {
      this.manualHoldUntilMs = 0;
      if (this.lastSwitchMs < -1e8) this.lastSwitchMs = nowMs - this.minDwellSec * 1000;
    }
  }

  notifyManualInput(nowMs) {
    this.manualHoldUntilMs = nowMs + this.manualGraceSec * 1000;
  }

  isManualPaused(nowMs) {
    return nowMs < this.manualHoldUntilMs;
  }

  isCutting(nowMs) {
    return nowMs < this.cutUntilMs;
  }

  recordEvent({ clusterKey, nodeId = -1, x = 0, y = 0, z = 0.4, weight = 1.0, priority = false, nowMs = 0 }) {
    const key = String(clusterKey ?? nodeId);
    const prev = this.candidates.get(key);
    let decayed = 0;
    if (prev) {
      const dt = Math.max(0, (nowMs - prev.lastMs) / 1000);
      decayed = prev.weight * Math.exp(-dt / this.tauDecaySec);
    }
    const nextW = decayed + Math.max(0.05, weight);
    const blend = decayed > 1e-4 ? decayed / nextW : 0;
    this.candidates.set(key, {
      key,
      x: prev ? prev.x * blend + x * (1 - blend) : x,
      y: prev ? prev.y * blend + y * (1 - blend) : y,
      z: prev ? prev.z * blend + z * (1 - blend) : z,
      weight: nextW,
      lastMs: nowMs,
      priority: Boolean(priority),
    });
    if (this.candidates.size > 32) {
      let minK = null, minW = Infinity;
      for (const [k, c] of this.candidates.entries()) {
        const w = c.weight * Math.exp(-Math.max(0, (nowMs - c.lastMs) / 1000) / this.tauDecaySec);
        if (w < minW) { minW = w; minK = k; }
      }
      if (minK != null) this.candidates.delete(minK);
    }
  }

  step(cam, dtSec, nowMs) {
    if (!this.enabled || this.isManualPaused(nowMs)) return { slewedDegPerSec: 0, didCut: false, switched: false };
    const dt = clamp(dtSec, 0.001, 0.1);
    const decay = Math.exp(-dt / this.tauDecaySec);

    // Decay all interest candidates & locate top cluster + top priority cluster
    let best = null;
    let bestW = 0;
    let prio = null;
    let prioW = 0;
    for (const [k, c] of this.candidates.entries()) {
      const ageSec = Math.max(0, (nowMs - c.lastMs) / 1000);
      const effW = c.weight * Math.exp(-ageSec / this.tauDecaySec);
      if (effW < 0.04) {
        this.candidates.delete(k);
        continue;
      }
      if (effW > bestW) { bestW = effW; best = c; }
      if (c.priority && ageSec < 3.0 && effW > prioW) { prioW = effW; prio = c; }
    }

    const dwellSec = (nowMs - this.lastSwitchMs) / 1000;
    let curW = 0;
    if (this.activeTarget) {
      const ac = this.candidates.get(this.activeTarget.key);
      if (ac) {
        curW = ac.weight * Math.exp(-Math.max(0, (nowMs - ac.lastMs) / 1000) / this.tauDecaySec);
        this.activeTarget.x = ac.x;
        this.activeTarget.y = ac.y;
        this.activeTarget.z = ac.z;
        this.activeTarget.weight = curW;
      } else {
        this.activeTarget.weight *= decay;
        curW = this.activeTarget.weight;
        if (curW < 0.05) this.activeTarget = null;
      }
    }

    let switched = false;
    let didCut = false;
    let nextChoice = null;
    if (prio && (!this.activeTarget || this.activeTarget.key !== prio.key) && dwellSec >= this.priorityGuardSec) {
      nextChoice = prio;
    } else if (best && (!this.activeTarget || (best.key !== this.activeTarget.key && dwellSec >= this.minDwellSec && bestW >= curW * this.switchHysteresis))) {
      nextChoice = best;
    }

    if (nextChoice) {
      const ang = Math.atan2(nextChoice.y, nextChoice.x);
      const targetAz = Number.isFinite(ang) ? ang + 0.34 : cam.az;
      const jumpDeg = Math.abs((wrapAngleDiff(cam.az, targetAz) * 180) / Math.PI);
      this.activeTarget = {
        key: nextChoice.key,
        x: nextChoice.x,
        y: nextChoice.y,
        z: nextChoice.z,
        az: targetAz,
        weight: nextChoice.weight,
        priority: nextChoice.priority,
      };
      this.lastSwitchMs = nowMs;
      this.switchCount++;
      switched = true;

      // > 45 deg azimuthal jump uses < 180 ms saccadic dissolve cut (zero TV vection sickness!)
      if (jumpDeg > this.cutAngleDeg) {
        this.cutUntilMs = nowMs + this.cutDurationMs;
        cam.az = targetAz;
        cam.elev = 0.46;
        cam.dist = nextChoice.priority ? 1.52 : 1.78;
        cam.tx = nextChoice.x * 0.65;
        cam.ty = nextChoice.y * 0.65;
        cam.tz = clamp(nextChoice.z * 0.82, 0.16, 0.95);
        didCut = true;
        return { slewedDegPerSec: 0, didCut, switched };
      }
    }

    // Critically damped bounded slew toward activeTarget, or calm 1.8 deg/s astrophysical orbit when idle
    const maxStepRad = ((this.maxSlewDegPerSec * Math.PI) / 180) * dt;
    let dAz = 0;
    if (this.activeTarget) {
      const rawDiff = wrapAngleDiff(cam.az, this.activeTarget.az);
      const desired = rawDiff * Math.min(1, dt * 1.45);
      dAz = clamp(desired, -maxStepRad, maxStepRad);
      cam.az += dAz;
      const k = 1 - Math.exp(-dt * 1.6);
      const tDist = this.activeTarget.priority ? 1.58 : 1.86;
      cam.elev += (0.48 - cam.elev) * k;
      cam.dist += (tDist - cam.dist) * k;
      cam.tx += (this.activeTarget.x * 0.58 - cam.tx) * k;
      cam.ty += (this.activeTarget.y * 0.58 - cam.ty) * k;
      cam.tz += (clamp(this.activeTarget.z * 0.80, 0.18, 0.92) - cam.tz) * k;
    } else {
      dAz = ((this.idleOrbitDegPerSec * Math.PI) / 180) * dt;
      cam.az += dAz;
      const k = 1 - Math.exp(-dt * 1.2);
      cam.elev += (0.54 - cam.elev) * k;
      cam.dist += (2.34 - cam.dist) * k;
      cam.tx += (0.0 - cam.tx) * k;
      cam.ty += (0.0 - cam.ty) * k;
      cam.tz += (0.44 - cam.tz) * k;
    }
    const slewDeg = Math.abs((dAz * 180) / Math.PI) / dt;
    if (slewDeg > this.peakSlewDegPerSec) this.peakSlewDegPerSec = slewDeg;
    return { slewedDegPerSec: slewDeg, didCut, switched };
  }
}

/**
 * Strictly sanitize Monument / Verbatim Inspector navigation links (zero untrusted href / javascript: sinks).
 */
export function sanitizeMonumentLinks(links = {}) {
  const safe = { journal: '', verify: '', src: '' };
  if (!links || typeof links !== 'object') return safe;
  if (typeof links.journal === 'string') {
    const j = links.journal.trim().replace(/^#journal\//, '');
    if (/^[A-Za-z0-9_.-]+$/.test(j) && !j.includes('..')) safe.journal = j;
  }
  if (typeof links.verify === 'string') {
    const v = links.verify.trim().replace(/^#verify\//, '');
    if (/^[A-Za-z0-9_.-]+$/.test(v) && !v.includes('..')) safe.verify = v;
  }
  if (typeof links.src === 'string') {
    const raw = links.src.trim();
    const val = raw.startsWith('?src=') ? raw.slice(5) : raw;
    if (
      val.length > 0 &&
      val.length <= 240 &&
      /^[A-Za-z0-9_./-]+$/.test(val) &&
      !val.includes('..') &&
      !val.includes('//') &&
      !val.startsWith('/')
    ) {
      safe.src = val;
    }
  }
  return safe;
}

/**
 * Strict breakthrough / milestone predicate for Kilonova spawning.
 * Never triggers on thinking traces or substring matches like "improved" / "unproved".
 */
export function isBreakthroughLiveEvent(ev, op = {}) {
  const evKind = String(ev?.kind || '').toLowerCase();
  const opKind = String(op?.kind || '').toLowerCase();
  if (evKind === 'thinking' || opKind === 'think') return false;
  if (
    opKind === 'dispatch' ||
    evKind === 'proved' ||
    evKind === 'lean_os_proved' ||
    evKind === 'soc_pass' ||
    evKind === 'gdsii_pass'
  ) {
    return true;
  }
  const low = String(ev?.text || '').toLowerCase();
  return (
    low.includes('[dispatch|breakthrough') ||
    low.includes('[dispatch|milestone') ||
    low.includes('[sorry_discharged]') ||
    low.includes('[soc_pass]') ||
    low.includes('[gdsii_pass]')
  );
}

/**
 * Wave 3 Full `#live` Event Physics Choreography State Machine (Zero GC in hot build ring).
 * Handles:
 *   1. 4,096-slot coalesced Lake build wave ring (400 Hz safe, WCAG <= 3 Hz flash cap)
 *   2. 1,024-arc Feynman Path-Integral thinking spline buffer (0.84 s decohere, 0.16 s collapse)
 *   3. WCAG-safe 0.55 Hz Gaussian Kilonova shells + Avrami crystallization + Dispatch Monuments
 *   4. /lean-audit axial UV scan planes + Fault shudder + Unanchored System Bus beacon
 *   5. 5 Equatorial Wasserstein-Landauer Compute Synchrotron Rings + 5 Room Stations
 */
export class LiveChoreographyState {
  constructor() {
    // 1. 4,096-slot pre-allocated Lake build wave ring (zero allocations per event)
    this.waveNodeId = new Int32Array(BUILD_WAVE_RING_CAP).fill(-1);
    this.waveZ = new Float32Array(BUILD_WAVE_RING_CAP);
    this.waveTs = new Float64Array(BUILD_WAVE_RING_CAP);
    this.waveKind = new Uint8Array(BUILD_WAVE_RING_CAP); // 1=working, 2=built, 3=fail
    this.waveCursor = 0;
    this.waveTotal = 0;
    this.waveFrontZ = 0.0;
    this.waveTargetZ = 0.0;
    this.waveEnergy = 0.0;

    // 2. 1,024-arc Feynman Path-Integral thinking spline buffer
    this.feynmanArcs = []; // bounded ring <= MAX_FEYNMAN_ARCS
    this.feynmanCursor = 0;

    // 3. Kilonova shells & /lean-audit UV scan planes
    this.waveShells = []; // <= MAX_WAVE_SHELLS
    this.lastShellSpawnMs = -1e9; // WCAG 2.2 SC 2.3.1 >= 400 ms inter-spawn cooldown (<= 2.5 Hz)
    this.monuments = []; // <= 8 recent clickable dispatch/fault monuments
    this.avramiByNode = new Map(); // nodeId -> { startMs, durMs }

    // 4. Unanchored System Bus fault state (untagged stderr never vanishes)
    this.unanchoredFaults = []; // <= 24 recent untagged diagnostics
    this.unanchoredFlashUntilMs = 0;

    // 5. 5 Equatorial Compute Synchrotron Rings (fixed physical slots)
    const rigSlots = [
      { slot: 'U1', label: 'Colab U1', radius: 1.09, z: 0.03, basePhase: 0.2 },
      { slot: 'U2', label: 'Colab U2', radius: 1.12, z: 0.045, basePhase: 1.45 },
      { slot: 'U3', label: 'Colab U3', radius: 1.15, z: 0.06, basePhase: 2.7 },
      { slot: 'RTX', label: 'RTX 5090', radius: 1.18, z: 0.035, basePhase: 3.95 },
      { slot: 'LOCAL', label: 'Workstation', radius: 1.21, z: 0.055, basePhase: 5.2 },
    ];
    this.synchrotrons = rigSlots.map((s) => ({
      ...s,
      active: false,
      lastSeenMs: 0,
      accelerator: '',
      cpuPct: 0,
      gpuPct: 0,
      ramUsedGb: 0,
      ramTotalGb: 0,
      cuPerHr: 0,
      cuConsumed: 0,
      eta: 0.78,
      gamma: 2.0,
      rgb: [0.24, 0.78, 1.0],
      targetNodeIds: [],
    }));

    // 6. 5 Peripheral Sibling-Repo Room Orbital Stations
    const roomSpecs = [
      { id: 'lean-os', label: '#os · lean-os', ang: -Math.PI * 0.5, rgb: [0.22, 0.84, 1.0] },
      { id: 'soc', label: '#soc · Silicon', ang: -Math.PI * 0.1, rgb: [0.98, 0.80, 0.20] },
      { id: 'lab', label: '#lab · Empirical', ang: Math.PI * 0.3, rgb: [0.08, 0.92, 0.62] },
      { id: 'control', label: '#control · CROWN', ang: Math.PI * 0.7, rgb: [0.76, 0.52, 0.99] },
      { id: 'engine', label: '#engine · Kernel', ang: Math.PI * 1.1, rgb: [0.98, 0.46, 0.62] },
    ];
    this.roomStations = roomSpecs.map((r) => ({
      ...r,
      x: Math.cos(r.ang) * 1.30,
      y: Math.sin(r.ang) * 1.30,
      z: 0.24,
      active: false,
      activeModules: [],
      lastEventTs: 0,
    }));

    // 7. Ambient 4K headline ticker
    this.headline = {
      tag: 'STANDBY',
      title: 'PhysProof Live · 67-Layer Minkowski Causal Observatory',
      detail: 'Listening to Lean 4.37.0 builds, proofs & compute rigs',
    };
  }

  pushBuildWave(nodeId, zVal, kindCode, nowMs) {
    const idx = this.waveCursor % BUILD_WAVE_RING_CAP;
    this.waveNodeId[idx] = nodeId;
    this.waveZ[idx] = zVal;
    this.waveTs[idx] = nowMs;
    this.waveKind[idx] = kindCode;
    this.waveCursor = (this.waveCursor + 1) % BUILD_WAVE_RING_CAP;
    this.waveTotal++;
    this.waveTargetZ = zVal;
    if (this.waveEnergy <= 0.05) this.waveFrontZ = zVal;
    this.waveEnergy = Math.min(1.0, this.waveEnergy + (kindCode === 2 ? 0.28 : 0.16));
  }

  pushFeynmanArc(srcId, dstId, p0, p1, modelHue = 0, tacticHash = 1, nowMs = 0) {
    // Supersede older active arcs from the same source toward different targets -> 0.84 s decoherence
    for (let i = 0; i < this.feynmanArcs.length; i++) {
      const a = this.feynmanArcs[i];
      if (a.state === 0 && a.srcId === srcId && a.dstId !== dstId && nowMs - a.startMs > 240) {
        a.state = 1;
        a.stateTs = nowMs;
      }
    }
    const mx = (p0[0] + p1[0]) * 0.5;
    const my = (p0[1] + p1[1]) * 0.5;
    const mz = Math.max(p0[2], p1[2]) + 0.14 + (tacticHash % 7) * 0.018;
    const rgb =
      modelHue === 1 ? [0.84, 0.54, 1.00] // Claude warm violet-amber
      : modelHue === 2 ? [0.16, 0.94, 0.64] // Kernel emerald
      : [0.22, 0.84, 1.00]; // Gemini cyan-blue
    const rec = {
      srcId,
      dstId,
      p0: [p0[0], p0[1], p0[2]],
      c0: [mx, my, mz],
      p1: [p1[0], p1[1], p1[2]],
      rgb,
      width: 0.0055,
      phase: (tacticHash * 1.6180339) % (Math.PI * 2),
      startMs: nowMs,
      state: 0, // 0=oscillating active, 1=decohering (0.84s), 2=collapsing (0.16s -> 1.4s geodesic)
      stateTs: nowMs,
    };
    if (this.feynmanArcs.length < MAX_FEYNMAN_ARCS) {
      this.feynmanArcs.push(rec);
    } else {
      this.feynmanArcs[this.feynmanCursor % MAX_FEYNMAN_ARCS] = rec;
      this.feynmanCursor = (this.feynmanCursor + 1) % MAX_FEYNMAN_ARCS;
    }
    return rec;
  }

  collapseFeynmanOnBuilt(nodeId, nowMs) {
    let collapsed = 0;
    for (let i = 0; i < this.feynmanArcs.length; i++) {
      const a = this.feynmanArcs[i];
      if (a.state === 0 && (a.dstId === nodeId || a.srcId === nodeId)) {
        a.state = 2; // 0.16s stationary-phase geodesic collapse -> 1.4s white-cyan beam
        a.stateTs = nowMs;
        collapsed++;
      }
    }
    return collapsed;
  }

  spawnKilonova({ nodeId, pos, title, summary, rawText = '', links = {}, seq = 0, nowMs = 0, futureConeIds = [] }) {
    if (nowMs - this.lastShellSpawnMs >= 400) {
      const shell = {
        kind: 0, // Gaussian Kilonova spherical shell (0.55 Hz monotonic cooling 10,500K -> 3,200K)
        x: pos[0],
        y: pos[1],
        z: pos[2],
        maxR: 0.34, // Bounded flash area (<= 7.81% OLED APL)
        startMs: nowMs,
        durMs: 3600,
        aplCap: 0.72,
      };
      this.waveShells.push(shell);
      if (this.waveShells.length > MAX_WAVE_SHELLS) this.waveShells.shift();
      this.lastShellSpawnMs = nowMs;
    }

    // Avrami amber-to-diamond crystallization wave sweeping upward along J^+(u)
    if (nodeId >= 0) {
      this.avramiByNode.set(nodeId, { startMs: nowMs, durMs: 2800 });
      for (let i = 0; i < Math.min(futureConeIds.length, 64); i++) {
        this.avramiByNode.set(futureConeIds[i], { startMs: nowMs + 140 + i * 24, durMs: 2400 });
      }
    }

    const safeLinks = sanitizeMonumentLinks(links);
    const mon = {
      nodeId,
      pos: [pos[0], pos[1], pos[2]],
      title: String(title || 'BREAKTHROUGH'),
      summary: String(summary || '').slice(0, 180),
      rawText: String(rawText || summary || ''),
      links: safeLinks,
      seq: seq || 0,
      kind: 'dispatch',
      ts: nowMs,
    };
    this.monuments.unshift(mon);
    if (this.monuments.length > 8) this.monuments.pop();
    this.headline = {
      tag: 'BREAKTHROUGH',
      title: mon.title,
      detail: mon.summary,
    };
    return mon;
  }

  spawnAuditUvScan({ pos, zMin = 0, zMax = 1.15, nowMs = 0 }) {
    if (nowMs - this.lastShellSpawnMs < 400) return null;
    const plane = {
      kind: 1, // /lean-audit axial +Z UV scan plane
      x: pos[0],
      y: pos[1],
      z: zMin,
      zMin,
      zMax: Math.max(zMin + 0.15, zMax),
      maxR: 0.36,
      startMs: nowMs,
      durMs: 2400,
      aplCap: 0.85,
    };
    this.waveShells.push(plane);
    if (this.waveShells.length > MAX_WAVE_SHELLS) this.waveShells.shift();
    this.lastShellSpawnMs = nowMs;
    return plane;
  }

  recordFault({ nodeId, pos, modLabel, rawText, seq = 0, nowMs = 0 }) {
    const isUnanchored = nodeId < 0;
    const p = isUnanchored ? [1.14, 0.0, 0.16] : pos;
    if (isUnanchored) {
      this.unanchoredFlashUntilMs = nowMs + 18000;
      this.unanchoredFaults.unshift({ ts: nowMs, seq, text: String(rawText || '').slice(0, 4000) });
      if (this.unanchoredFaults.length > 24) this.unanchoredFaults.pop();
    }
    const mon = {
      nodeId,
      pos: [p[0], p[1], p[2]],
      title: isUnanchored ? 'UNANCHORED SYSTEM BUS · STDERR' : `FAULT · ${modLabel}`,
      summary: String(rawText || '').replace(/\s+/g, ' ').trim().slice(0, 140),
      rawText: String(rawText || ''),
      links: {},
      seq: seq || 0,
      kind: 'fail',
      ts: nowMs,
    };
    this.monuments.unshift(mon);
    if (this.monuments.length > 8) this.monuments.pop();
    this.headline = {
      tag: 'FAULT',
      title: mon.title,
      detail: mon.summary,
    };
    return mon;
  }

  ingestComputeBuild(build, resolveModId, nowMs) {
    if (!build || typeof build !== 'object') return null;
    const h = build.host || {};
    const sm = build.summary || {};
    const pool = String(h.compute_pool || build.compute_pool || '').toUpperCase();
    const acc = String(h.accelerator || h.gpu || h.machine_type || build.target || '');
    const accLow = acc.toLowerCase();

    let slotIdx = 4; // Workstation default
    if (pool === 'U1' || accLow.includes('u1')) slotIdx = 0;
    else if (pool === 'U2' || accLow.includes('u2')) slotIdx = 1;
    else if (pool === 'U3' || accLow.includes('u3')) slotIdx = 2;
    else if (accLow.includes('5090') || accLow.includes('legion') || accLow.includes('blackwell')) slotIdx = 3;

    const rig = this.synchrotrons[slotIdx];
    const samples = Array.isArray(build.samples) ? build.samples : [];
    const last = samples.length ? samples[samples.length - 1] : null;
    const cpuPct = Number(last?.cpu_pct ?? build.last_cpu_pct ?? h.cpu_pct ?? 0) || 0;
    const gpuPct = Number(last?.gpu_pct ?? build.last_gpu_pct ?? h.gpu_pct ?? 0) || 0;
    const ramUsedGb = Number(last?.ram_used_gb ?? build.last_ram_used_gb ?? 0) || 0;
    const ramTotalGb = Number(last?.ram_total_gb ?? h.ram_total_gb ?? 0) || 0;
    const cuPerHr = Number(sm.cu_per_hr ?? h.cu_per_hr ?? build.cu_per_hr ?? 0) || 0;
    const cuConsumed = Number(sm.cu_consumed ?? build.cu_consumed ?? 0) || 0;

    const mods = Array.isArray(build.modules) ? build.modules : [];
    const targetIds = [];
    let builtCount = 0;
    for (let i = 0; i < mods.length; i++) {
      const m = mods[i];
      if (!m?.module) continue;
      if (m.status === 'built' || m.status === 'ok') builtCount++;
      const id = typeof resolveModId === 'function' ? resolveModId(m.module) : -1;
      if (id >= 0 && (m.status === 'building' || m.status === 'running' || m.status === 'working' || targetIds.length < 4)) {
        if (targetIds.length < 6) targetIds.push(id);
      }
    }
    const cuBurnPerMod = builtCount > 0 && cuConsumed > 0
      ? cuConsumed / builtCount
      : cuPerHr > 0
        ? cuPerHr / 360.0 // ~360 modules/hr baseline
        : 0.014;
    const eta = computeLandauerEfficiency(cuBurnPerMod);
    const gamma = computeSynchrotronGamma(acc || rig.label, cpuPct, gpuPct);

    // updated_at is wall-clock epoch ms, while nowMs is performance.now()
    const wallMs = Date.now();
    rig.active = build.status === 'running' || (wallMs - (Number(build.updated_at) || wallMs)) < 15 * 60 * 1000;
    rig.lastSeenMs = nowMs;
    rig.accelerator = acc || rig.label;
    rig.label = pool ? `Colab ${pool}${acc && !acc.toLowerCase().includes(pool.toLowerCase()) ? ` · ${acc.slice(0, 12)}` : ''}` : (acc.slice(0, 16) || rig.label);
    rig.cpuPct = cpuPct;
    rig.gpuPct = gpuPct;
    rig.ramUsedGb = ramUsedGb;
    rig.ramTotalGb = ramTotalGb;
    rig.cuPerHr = cuPerHr;
    rig.cuConsumed = cuConsumed;
    rig.eta = eta;
    rig.gamma = gamma;
    rig.rgb = efficiencyColorRGB(eta);
    rig.targetNodeIds = targetIds;
    return rig;
  }

  ingestRoomStatus(statusPayload, nowMs) {
    if (!statusPayload || typeof statusPayload !== 'object') return;
    const roomsObj = statusPayload.rooms || statusPayload;
    for (const st of this.roomStations) {
      const r = roomsObj[st.id];
      if (!r || typeof r !== 'object') continue;
      // Only #main and #lab list active_modules; every room reports its session in status
      const mods = Array.isArray(r.active_modules)
        ? r.active_modules
        : (r.status?.active && r.status.active_module ? [r.status.active_module] : []);
      st.activeModules = mods.slice(0, 16).map((m) => (typeof m === 'string' ? m : (m?.module || m?.name || '')));
      st.active = mods.length > 0 || Boolean(r.active || r.status?.active);
      if (st.active) st.lastEventTs = nowMs;
    }
  }

  prune(dtSec, nowMs) {
    this.waveEnergy = Math.max(0, this.waveEnergy * Math.exp(-dtSec * 0.85));
    // Smooth time-slew wavefront elevation (WCAG 2.2 SC 2.3.1: eliminates 400 Hz jump strobing)
    this.waveFrontZ += (this.waveTargetZ - this.waveFrontZ) * (1 - Math.exp(-Math.max(0, dtSec) * 2.5));
    // Prune expired wave shells
    for (let i = this.waveShells.length - 1; i >= 0; i--) {
      if (nowMs - this.waveShells[i].startMs > this.waveShells[i].durMs) {
        this.waveShells.splice(i, 1);
      }
    }
    // Prune finished Feynman arcs
    for (let i = this.feynmanArcs.length - 1; i >= 0; i--) {
      const a = this.feynmanArcs[i];
      const age = (nowMs - a.stateTs) / 1000;
      if ((a.state === 1 && age > 0.88) || (a.state === 2 && age > 1.55) || (a.state === 0 && age > 9.0)) {
        this.feynmanArcs.splice(i, 1);
      }
    }
    // Prune finished Avrami waves
    for (const [k, av] of this.avramiByNode.entries()) {
      if (nowMs > av.startMs + av.durMs) this.avramiByNode.delete(k);
    }
    // 15-min standby cooldown for compute synchrotrons
    for (const rig of this.synchrotrons) {
      if (rig.active && nowMs - rig.lastSeenMs > 15 * 60 * 1000) {
        rig.active = false;
      }
    }
  }
}

// =========================================================================
// Matrix & Projection Math
// =========================================================================
function mat4Perspective(fovY, aspect, near, far, glClip = false) {
  const f = 1.0 / Math.tan(fovY * 0.5);
  const nf = 1.0 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / Math.max(0.05, aspect);
  out[5] = f;
  out[11] = -1.0;
  if (glClip) {
    out[10] = (far + near) * nf;
    out[14] = 2.0 * far * near * nf;
  } else {
    out[10] = far * nf;
    out[14] = far * near * nf;
  }
  return out;
}

function mat4LookAt(eye, target, up) {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz);
  if (len < 1e-5) { xx = 1; xy = 0; xz = 0; }
  else { xx /= len; xy /= len; xz /= len; }

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  return {
    mat: new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
      -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
      -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
      1,
    ]),
    right: [xx, xy, xz],
    up: [yx, yy, yz],
    fwd: [-zx, -zy, -zz],
  };
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function projectPoint(vp, x, y, z, cssW, cssH) {
  const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
  const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
  const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
  const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
  if (cw <= 1e-4) return null;
  const nx = cx / cw;
  const ny = cy / cw;
  const nz = cz / cw;
  if (nz < -1 || nz > 1.02) return null;
  return [(nx * 0.5 + 0.5) * cssW, (0.5 - ny * 0.5) * cssH, cw];
}

// Compute exact 12-lens RGB, alpha, and radius multiplier matching graph.js semantics
function evalNode12Lens(i, ctx, vs, avramiFrac = 0) {
  const lens = vs.lensMode;
  const flags = ctx.nodeFlags[i];
  const stZ = Math.round(ctx.stateF32[i * 4 + 2]);
  const isHidden = (stZ & 256) !== 0 || ctx.barrelIds.has(i);
  if (isHidden) return { r: 0, g: 0, b: 0, a: 0, rMult: 1, hidden: true };

  const isFocus = (stZ & 1) !== 0;
  const isMatch = (stZ & 2) !== 0;
  const isPillar = (stZ & 4) !== 0;
  const isSiDir = (stZ & 64) !== 0;
  const isSiCone = (stZ & 128) !== 0;

  const ep0 = ctx.epistF32[i * 4];
  const ep1 = ctx.epistF32[i * 4 + 1];
  const ep2 = ctx.epistF32[i * 4 + 2];
  const mt0 = ctx.metricsF32[i * 4];
  const mt2 = ctx.metricsF32[i * 4 + 2];
  const mt3 = ctx.metricsF32[i * 4 + 3];
  const em0 = ctx.extMetaF32[i * 4];
  const em1 = ctx.extMetaF32[i * 4 + 1];
  const em2 = ctx.extMetaF32[i * 4 + 2];
  const em3 = ctx.extMetaF32[i * 4 + 3];

  const lvSt = Math.round(ctx.liveF32[i * 4]);
  const lvFlash = ctx.liveF32[i * 4 + 1];
  const hovTag = Math.round(ctx.liveF32[i * 4 + 2]);
  const lvRec = ctx.liveF32[i * 4 + 3];
  const trail = ctx.stateF32[i * 4 + 3];
  const coneTag = Math.round(ctx.stateF32[i * 4]);

  let col = [0.16, 0.72, 0.54];
  let rMult = 1.0;
  let alpha = 0.92;

  if (lens === 0) {
    if (flags & FLAG_SORRY) { col = [0.95, 0.70, 0.16]; alpha = 0.96; }
    else if (flags & FLAG_AXIOM) { col = [0.92, 0.38, 0.42]; alpha = 0.96; }
    else if (flags & FLAG_VENDOR) { col = [0.38, 0.48, 0.62]; alpha = 0.72; }
    else if (ctx.nodeAxiomMask[i] === 0 && ctx.debtHop[i] < 0) {
      col = [0.36, 0.82, 0.96];
      rMult = 1.08;
      alpha = 0.98;
    }
    if (isPillar) { rMult = Math.max(rMult, 1.18); alpha = 0.98; }
  } else if (lens === 1) {
    if (ep0 > 3.5 && ep0 < 4.5) { col = [0.98, 0.34, 0.38]; rMult = 1.22 + ep1 * 1.1; }
    else if (ep0 > 2.5 && ep0 < 3.5) { col = [0.99, 0.76, 0.12]; rMult = 1.22 + ep1 * 1.1; }
    else if (ep0 > 1.5 && ep0 < 2.5) { col = [0.74, 0.32, 0.36]; }
    else if (ep0 > 0.5 && ep0 < 1.5) { col = [0.76, 0.54, 0.16]; }
    else if (ep0 > 4.5) { col = [0.36, 0.44, 0.56]; alpha = 0.68; }
    else { col = [0.18, 0.86, 0.60]; }
  } else if (lens === 2) {
    const h = clamp(Math.max(trail, lvRec, ep2), 0, 1);
    if (h < 0.04) col = [0.18, 0.24, 0.34];
    else if (h < 0.45) col = mix3([0.18, 0.42, 0.70], [0.22, 0.76, 0.98], (h - 0.04) / 0.41);
    else col = mix3([0.22, 0.76, 0.98], [0.99, 0.84, 0.28], (h - 0.45) / 0.55);
    rMult = 0.88 + h * 0.88;
  } else if (lens === 3) {
    if (isSiDir) { col = [0.10, 0.90, 1.00]; rMult = 1.48; alpha = 1.0; }
    else if (isSiCone) { col = [0.18, 0.86, 0.62]; rMult = 1.12; alpha = 0.94; }
    else { col = [0.16, 0.22, 0.30]; rMult = 0.78; alpha = 0.12; }
  } else if (lens === 4) {
    const m = clamp(mt0, 0, 1);
    const [e0, e1, e2] = ctx.massEdges; // 300, 1k and 3k lines
    if (m < e0) col = mix3([0.18, 0.26, 0.40], [0.14, 0.64, 0.68], m / e0);
    else if (m < e1) col = mix3([0.14, 0.64, 0.68], [0.24, 0.86, 0.98], (m - e0) / (e1 - e0));
    else if (m < e2) col = mix3([0.24, 0.86, 0.98], [0.99, 0.78, 0.22], (m - e1) / (e2 - e1));
    else col = mix3([0.99, 0.78, 0.22], [0.98, 0.46, 0.86], (m - e2) / Math.max(0.001, 1 - e2));
    rMult = 0.92 + m * 0.38;
  } else if (lens === 5) {
    if (mt2 > 5.5) { col = [0.38, 0.45, 0.56]; alpha = 0.66; }
    else if (mt2 > 4.5) { col = [0.98, 0.36, 0.42]; rMult = 1.38; alpha = 1.0; }
    else if (mt2 > 3.5) { col = [0.98, 0.75, 0.14]; rMult = 1.28; alpha = 1.0; }
    else if (mt2 > 2.5) { col = [0.14, 0.90, 0.99]; rMult = 1.42; alpha = 1.0; }
    else if (mt2 > 1.5) { col = [0.76, 0.54, 0.99]; rMult = 1.24; alpha = 1.0; }
    else if (mt2 > 0.5) { col = [0.20, 0.85, 0.60]; }
    else { col = [0.36, 0.48, 0.62]; alpha = 0.74; }
  } else if (lens === 6) {
    const ch = clamp(mt3, 0, 1);
    if (ch < 0.22) { col = mix3([0.16, 0.22, 0.36], [0.20, 0.50, 0.78], ch / 0.22); alpha = 0.68 + ch; }
    else if (ch < 0.58) col = mix3([0.20, 0.50, 0.78], [0.22, 0.84, 0.96], (ch - 0.22) / 0.36);
    else { col = mix3([0.22, 0.84, 0.96], [0.99, 0.64, 0.16], (ch - 0.58) / 0.42); rMult = 1.0 + (ch - 0.58) * 0.75; }
  } else if (lens === 7) {
    if (em0 < -0.5) { col = [0.64, 0.50, 0.96]; alpha = 0.76; }
    else if (em0 >= 0.80) { col = [0.18, 0.88, 0.62]; rMult = 1.18; alpha = 0.98; }
    else if (em0 >= 0.30) { col = [0.22, 0.78, 0.98]; rMult = 1.06; }
    else { col = [0.98, 0.72, 0.18]; alpha = 0.88; }
  } else if (lens === 8) {
    if (em1 > 7.5) { col = [0.76, 0.52, 0.99]; rMult = 1.35; }
    else if (em1 > 5.5) { col = [0.98, 0.38, 0.44]; rMult = 1.42; alpha = 1.0; }
    else if (em1 > 4.5) { col = [0.98, 0.75, 0.14]; rMult = 1.35; alpha = 1.0; }
    else if (em1 > 2.5) { col = [0.18, 0.84, 0.98]; rMult = 1.35; alpha = 1.0; }
    else if (em1 > 0.5) { col = [0.18, 0.86, 0.58]; rMult = 1.35; alpha = 1.0; }
    else { col = [0.24, 0.30, 0.40]; alpha = 0.32; }
  } else if (lens === 9) {
    const kc = clamp(em2, 0, 1);
    if (kc < 0.28) col = mix3([0.14, 0.22, 0.36], [0.14, 0.64, 0.76], kc / 0.28);
    else if (kc < 0.62) col = mix3([0.14, 0.64, 0.76], [0.99, 0.78, 0.22], (kc - 0.28) / 0.34);
    else { col = mix3([0.99, 0.78, 0.22], [0.98, 0.34, 0.76], (kc - 0.62) / 0.38); rMult = 1.08 + (kc - 0.62) * 0.75; }
  } else if (lens === 10) {
    const epk = Math.round(em3);
    const etier = epk & 7;
    const hasCdef = (epk & 8) !== 0;
    if (etier === 4) { col = [0.02, 0.96, 1.00]; rMult = 1.56; alpha = 1.0; }
    else if (etier === 5) { col = [0.16, 0.88, 0.92]; rMult = 1.48; alpha = 1.0; }
    else if (etier === 3) { col = [0.06, 0.90, 0.58]; rMult = 1.44; alpha = 1.0; }
    else if (etier === 2) { col = hasCdef ? [0.99, 0.44, 0.36] : [0.88, 0.34, 0.94]; rMult = 1.28; alpha = 0.98; }
    else if (etier === 1) { col = [0.22, 0.78, 0.98]; rMult = 1.20; alpha = 0.95; }
    else { col = [0.22, 0.28, 0.38]; rMult = 0.82; alpha = 0.20; }
  } else {
    const pk = Math.round(em3);
    const wp = (pk >>> 4) & 63;
    const wc = (pk >>> 10) & 63;
    const wi = (pk >>> 16) & 63;
    const role2 = (pk >>> 22) & 3;
    const wsum = wp + wc + wi;
    if (wsum > 0.5) {
      const inv = 1 / wsum;
      col = [
        (wp * inv) * 0.961 + (wc * inv) * 0.133 + (wi * inv) * 0.659,
        (wp * inv) * 0.620 + (wc * inv) * 0.827 + (wi * inv) * 0.333,
        (wp * inv) * 0.043 + (wc * inv) * 0.933 + (wi * inv) * 0.969,
      ];
      rMult = role2 === 3 ? 1.44 : 1.08;
      alpha = role2 === 3 ? 1.0 : 0.92;
    } else {
      col = [0.24, 0.32, 0.44];
      alpha = 0.42;
    }
  }

  // Avrami amber-to-diamond crystallization wave along purified J^+(u)
  if (avramiFrac > 0.01) {
    const cryst = Math.sin(avramiFrac * Math.PI);
    col = mix3(col, [0.58, 0.96, 1.00], cryst * 0.78);
    rMult *= 1.0 + cryst * 0.28;
    alpha = 1.0;
  }

  // Live session status override
  if (lvSt === 4) { col = [1.0, 0.34, 0.38]; rMult = Math.max(rMult, 1.42); alpha = 1.0; }
  else if (lvSt === 2) { col = [0.24, 0.86, 1.0]; rMult = Math.max(rMult, 1.36); alpha = 1.0; }
  else if (lvSt === 3) { col = mix3([0.12, 0.94, 0.62], [0.98, 0.98, 0.74], clamp(lvFlash * 0.6, 0, 0.6)); rMult = Math.max(rMult, 1.24); alpha = 1.0; }
  else if (lvSt === 5) { col = [0.99, 0.75, 0.14]; rMult = Math.max(rMult, 1.22); alpha = 1.0; }
  else if (lvSt === 1) { col = mix3(col, [0.24, 0.84, 1.0], 0.55); rMult = Math.max(rMult, 1.12); alpha = 0.98; }

  if (vs.liveFocusEnabled && lvSt === 0 && hovTag === 0 && !isFocus && !isMatch) {
    alpha = Math.min(alpha, 0.12);
  }
  if (vs.hasSearch) {
    if (isMatch) { col = [1.0, 1.0, 1.0]; rMult *= 1.36; alpha = 1.0; }
    else { alpha = 0.09; }
  }

  // Strict CSR BFS causal cone masking (spacelike antichains dimmed to 6% OLED contrast)
  if (vs.selectedId >= 0) {
    if (isFocus) {
      col = [1.0, 1.0, 1.0];
      rMult *= 1.48;
      alpha = 1.0;
    } else if (coneTag === 1) {
      col = mix3(col, [0.24, 0.76, 1.00], 0.42);
      rMult *= 1.14;
      alpha = 0.98;
    } else if (coneTag === 2) {
      col = mix3(col, [0.18, 0.92, 0.66], 0.42);
      rMult *= 1.14;
      alpha = 0.98;
    } else if (!vs.hasSearch) {
      alpha = 0.06;
    }
  } else if (vs.hoveredId >= 0) {
    if (hovTag === 1) {
      col = [1.0, 1.0, 1.0];
      rMult *= 1.40;
      alpha = 1.0;
    } else if (hovTag === 2) {
      col = mix3(col, [0.24, 0.82, 1.00], 0.58);
      rMult *= 1.16;
      alpha = 0.98;
    } else if (hovTag === 3) {
      col = mix3(col, [0.16, 0.92, 0.64], 0.58);
      rMult *= 1.16;
      alpha = 0.98;
    } else if (lvSt === 0 && !vs.hasSearch) {
      alpha = Math.min(alpha, 0.16);
    }
  }

  return { r: col[0], g: col[1], b: col[2], a: alpha, rMult, hidden: false };
}

export async function createGraph3DEngine(ctx) {
  const { stageEl, graphWasm, nodeCount } = ctx;
  const graphViewEl = document.getElementById('graph-view');

  // 1. Dedicated 3D WebGPU/WebGL2 canvas + HiDPI 2D HUD canvas (zero inline style mutations)
  let canvas3d = document.createElement('canvas');
  canvas3d.id = 'graph-canvas-3d';
  canvas3d.className = 'graph-canvas graph-canvas-3d';
  canvas3d.hidden = true;

  const hudCanvas = document.createElement('canvas');
  hudCanvas.id = 'graph-hud-3d';
  hudCanvas.className = 'graph-hud-3d';
  hudCanvas.hidden = true;
  hudCanvas.setAttribute('aria-hidden', 'true');

  const baseCanvas = document.getElementById('graph-canvas');
  if (baseCanvas && baseCanvas.parentElement === stageEl) {
    baseCanvas.insertAdjacentElement('afterend', canvas3d);
    canvas3d.insertAdjacentElement('afterend', hudCanvas);
  } else {
    stageEl.prepend(hudCanvas);
    stageEl.prepend(canvas3d);
  }
  const hud2d = hudCanvas.getContext('2d');

  // 2. Persistent TRUST.md epistemic footnote
  let footnoteEl = document.getElementById('graph-3d-footnote');
  if (!footnoteEl) {
    footnoteEl = document.createElement('div');
    footnoteEl.id = 'graph-3d-footnote';
    footnoteEl.className = 'graph-3d-footnote';
    footnoteEl.setAttribute('role', 'note');
    footnoteEl.hidden = true;
    footnoteEl.textContent =
      'Visual isomorphism vs. kernel proof · Optical material reflects compiler & nanoda_lib receipts (0 kernel authority)';
    stageEl.appendChild(footnoteEl);
  }

  // 3. Wave 3 Collapsible 380 px Verbatim Live Event / Fault Inspector Card (user-select: text, zero innerHTML)
  let verbatimEl = document.getElementById('graph-3d-verbatim');
  if (!verbatimEl) {
    verbatimEl = document.createElement('aside');
    verbatimEl.id = 'graph-3d-verbatim';
    verbatimEl.className = 'graph-3d-verbatim';
    verbatimEl.setAttribute('aria-label', 'Verbatim Live Event & Fault Inspector');
    verbatimEl.hidden = true;
    stageEl.appendChild(verbatimEl);
  }

  // 4. Wave 4 Mobile 2-Stage Semantic-LOD Touch Disambiguation Strip
  let disambigEl = document.getElementById('graph-3d-disambig');
  if (!disambigEl) {
    disambigEl = document.createElement('div');
    disambigEl.id = 'graph-3d-disambig';
    disambigEl.className = 'graph-3d-disambig';
    disambigEl.setAttribute('role', 'region');
    disambigEl.setAttribute('aria-label', 'Nearby crystal selection');
    disambigEl.hidden = true;
    stageEl.appendChild(disambigEl);
  }

  // 5. Wave 4 32-Inch 4K Overscan-Safe Ambient Active-Screensaver HUD Strip (CSS Lissajous pixel-shift!)
  let ambientHudEl = document.getElementById('graph-3d-ambient-hud');
  if (!ambientHudEl) {
    ambientHudEl = document.createElement('aside');
    ambientHudEl.id = 'graph-3d-ambient-hud';
    ambientHudEl.className = 'graph-3d-ambient-hud';
    ambientHudEl.setAttribute('aria-label', '4K Ambient Observatory Telemetry');
    ambientHudEl.hidden = true;
    stageEl.appendChild(ambientHudEl);
  }

  // Build static structure inside Ambient HUD once (zero innerHTML)
  const ambTop = document.createElement('div');
  ambTop.className = 'g3a-top';
  const ambTag = document.createElement('span');
  ambTag.className = 'g3a-tag';
  ambTag.textContent = '3D α · DIRECTOR';
  const ambHeadline = document.createElement('div');
  ambHeadline.className = 'g3a-headline';
  ambHeadline.textContent = 'PhysProof Live · 67-Layer Minkowski Causal Observatory';
  const ambExitBtn = document.createElement('button');
  ambExitBtn.id = 'graph-ambient-exit';
  ambExitBtn.className = 'btn g3a-exit-btn';
  ambExitBtn.type = 'button';
  ambExitBtn.textContent = '⛶ EXIT (Esc)';
  ambTop.append(ambTag, ambHeadline, ambExitBtn);

  const ambDetail = document.createElement('div');
  ambDetail.className = 'g3a-detail';
  ambDetail.textContent = 'Live Lean 4.37.0 builds, Feynman thinking traces & compute synchrotron rigs';

  const ambRigs = document.createElement('div');
  ambRigs.className = 'g3a-rigs';

  const ambFoot = document.createElement('div');
  ambFoot.className = 'g3a-foot';
  ambFoot.textContent =
    'Visual isomorphism vs. kernel proof · Optical material reflects compiler & nanoda_lib receipts (0 kernel authority)';

  ambientHudEl.replaceChildren(ambTop, ambDetail, ambRigs, ambFoot);

  // Core state machines
  const choreo = new LiveChoreographyState();
  const director = new BoundedDirector();

  let zMode = 0;
  let zMorph = 0.0;
  let morphAnim = null;
  let zModeAnim = null;
  let active = false;
  let exiting = false;
  let ambientMode = false;
  let nativeFullscreenActive = false;
  let paused = false;
  let destroyed = false;
  let rafId = 0;

  const cam = {
    az: -Math.PI * 0.34,
    elev: 0.56,
    dist: 2.38,
    tx: 0.0,
    ty: 0.0,
    tz: 0.44,
  };
  let camGlide = null;
  let zClipMin = -0.25;
  let zClipMax = 1.50;

  let lastEye = [0, -2.0, 1.3];
  let lastRight = [1, 0, 0];
  let lastUp = [0, 0, 1];
  let lastFwd = [0, 1, 0];
  let lastVp = new Float32Array(16);
  let lastFovY = (42 * Math.PI) / 180;

  // CPU staging arrays
  const nodeData = new Float32Array(nodeCount * 16);
  const prevPos3d = new Float32Array(nodeCount * 4);
  const interpPos3d = new Float32Array(nodeCount * 4);
  const capsuleData = new Float32Array(MAX_CAPSULES * 16);
  const emitterData = new Float32Array(MAX_EMITTERS * 8);
  const feynmanData = new Float32Array(MAX_FEYNMAN_ARCS * 16);
  const shellData = new Float32Array(MAX_WAVE_SHELLS * 12);
  const ringData = new Float32Array(MAX_RINGS * 12);
  const froxelUniF32 = new Float32Array(12);
  const froxelUniU32 = new Uint32Array(froxelUniF32.buffer);

  let activeCapCount = 0;
  let activeEmitterCount = 1;
  let activeFeynmanCount = 0;
  let activeShellCount = 0;
  let activeRingCount = 0;
  let hudClickTargets = []; // [{ x, y, w, h, kind, payload }]

  let nodesDirty = true;
  let trunksDirty = true;
  let capsDirty = true;
  let waveEdgesPacked = false;
  let gpuErrors = [];
  let backend = 'none';
  let froxelDim = 64;
  let fps = 0;
  let fpsFrames = 0;
  let fpsTs = performance.now();
  let lastHudTs = 0;
  let lastAmbDomTs = 0;
  let roomPollTimer = 0;
  let roomPollAbort = null;

  // Mirror JS-level barrel IDs (e.g. PhysProof.Omnibus) into Wasm barrel_mask_ptr before layout/trunk/pick parity
  if (typeof graphWasm.barrel_mask_ptr === 'function' && ctx.barrelIds?.size) {
    const bptr = graphWasm.barrel_mask_ptr();
    if (bptr) {
      const bmask = new Uint8Array(graphWasm.memory.buffer, bptr, nodeCount);
      for (const id of ctx.barrelIds) {
        if (id >= 0 && id < nodeCount) bmask[id] = 1;
      }
    }
  }
  graphWasm.set_z_clip_3d?.(zClipMin, zClipMax);
  graphWasm.compute_layout_3d(zMode);
  let trunkCount = graphWasm.compute_trunks_3d(zMode);
  const getPos3dView = () => new Float32Array(graphWasm.memory.buffer, graphWasm.pos3d_ptr(), nodeCount * 4);
  const getTrunksView = () => new Float32Array(graphWasm.memory.buffer, graphWasm.trunks_f32_ptr(), Math.max(1, trunkCount) * 16);
  interpPos3d.set(getPos3dView());
  prevPos3d.set(interpPos3d);

  // Initialize WebGPU (+ 64^3/32^3 L1-SH Froxel GI compute); fallback to Tier-M2 WebGL2
  let gpu = null;
  let gl2 = null;

  async function initWebGPU() {
    if (!navigator.gpu?.requestAdapter) return false;
    let createdDevice = null;
    let touchedCanvas = false;
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) return false;
      const device = await adapter.requestDevice();
      createdDevice = device;
      device.addEventListener('uncapturederror', (ev) => {
        const msg = ev.error?.message || String(ev.error);
        gpuErrors.push(msg);
        if (gpuErrors.length > 16) gpuErrors.shift();
        console.warn('[graph_3d] WebGPU error:', msg);
      });
      const format = navigator.gpu.getPreferredCanvasFormat();

      const isInitMobile = typeof window !== 'undefined' && window.innerWidth <= 767;
      froxelDim = isInitMobile ? 32 : 64; // 8.0 MiB (64^3 x 2 x rgba16f) desktop; 0.5 MiB (32^3) mobile

      // Build all shaders, buffers, textures & pipelines BEFORE locking canvas3d to 'webgpu'
      const shaderMod = device.createShaderModule({ code: GRAPH_3D_WGSL });
      const froxelMod = device.createShaderModule({ code: FROXEL_GI_WGSL });

      const uniBuf = device.createBuffer({ size: 256, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const froxelUniBuf = device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const nodeBuf = device.createBuffer({ size: Math.max(64, nodeData.byteLength), usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const trunkBufCap = 4096 * 64; // Parity with Wasm G.trunks_cap = 4096
      const trunkBuf = device.createBuffer({ size: trunkBufCap, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const capBuf = device.createBuffer({ size: capsuleData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const emitterBuf = device.createBuffer({ size: emitterData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const feynmanBuf = device.createBuffer({ size: feynmanData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const shellBuf = device.createBuffer({ size: shellData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const ringBuf = device.createBuffer({ size: ringData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      const linSmp = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });

      const froxelL0 = device.createTexture({
        size: [froxelDim, froxelDim, froxelDim],
        dimension: '3d',
        format: 'rgba16float',
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      });
      const froxelL1 = device.createTexture({
        size: [froxelDim, froxelDim, froxelDim],
        dimension: '3d',
        format: 'rgba16float',
        usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING,
      });

      const froxelBgl = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
          { binding: 2, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '3d' } },
          { binding: 3, visibility: GPUShaderStage.COMPUTE, storageTexture: { access: 'write-only', format: 'rgba16float', viewDimension: '3d' } },
        ],
      });
      const froxelPipe = device.createComputePipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [froxelBgl] }),
        compute: { module: froxelMod, entryPoint: 'cs_froxel_gi' },
      });
      const froxelBG = device.createBindGroup({
        layout: froxelBgl,
        entries: [
          { binding: 0, resource: { buffer: froxelUniBuf } },
          { binding: 1, resource: { buffer: emitterBuf } },
          { binding: 2, resource: froxelL0.createView() },
          { binding: 3, resource: froxelL1.createView() },
        ],
      });

      // Strictly <= 6 storage buffers in VERTEX, 1 in FRAGMENT (baseline W3C WebGPU default limit = 8)
      const bgl = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 2, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 3, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 4, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '2d' } },
          { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
          { binding: 6, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
          { binding: 7, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
          { binding: 8, visibility: GPUShaderStage.FRAGMENT, buffer: { type: 'read-only-storage' } },
          { binding: 9, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 10, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
          { binding: 11, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
        ],
      });
      const pl = device.createPipelineLayout({ bindGroupLayouts: [bgl] });

      const addBlend = {
        color: { srcFactor: 'src-alpha', dstFactor: 'one', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
      };
      const alphaBlend = {
        color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha', operation: 'add' },
        alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
      };

      const makeRP = (vs, fs, blend, depthWrite, depthCmp = 'less-equal', targetsFmt = format, writeMask = GPUColorWrite.ALL, hasDepth = true) =>
        device.createRenderPipeline({
          layout: pl,
          vertex: { module: shaderMod, entryPoint: vs },
          fragment: { module: shaderMod, entryPoint: fs, targets: [{ format: targetsFmt, ...(blend ? { blend } : {}), writeMask }] },
          primitive: { topology: 'triangle-list', cullMode: 'none' },
          ...(hasDepth ? { depthStencil: { format: 'depth24plus', depthWriteEnabled: depthWrite, depthCompare: depthCmp } } : {}),
        });

      const sunPipe = makeRP('vs_sun', 'fs_sun', addBlend, false);
      const floorPipe = makeRP('vs_floor', 'fs_floor', alphaBlend, false);
      const corePipe = makeRP('vs_core', 'fs_core', null, true, 'less', format, 0);
      const trunkPipe = makeRP('vs_trunk', 'fs_trunk', addBlend, false);
      const sunBgPipe = makeRP('vs_sun', 'fs_sun', addBlend, false, 'less-equal', 'rgba8unorm', GPUColorWrite.ALL, false);
      const trunkBgPipe = makeRP('vs_trunk', 'fs_trunk', addBlend, false, 'less-equal', 'rgba8unorm', GPUColorWrite.ALL, false);
      const crystalGhostPipe = makeRP('vs_crystal_ghost', 'fs_crystal', alphaBlend, false);
      const crystalSolidPipe = makeRP('vs_crystal', 'fs_crystal', alphaBlend, true);
      const capsulePipe = makeRP('vs_capsule', 'fs_capsule', alphaBlend, true);
      const feynmanPipe = makeRP('vs_feynman', 'fs_feynman', addBlend, false);
      const kilonovaPipe = makeRP('vs_kilonova', 'fs_kilonova', addBlend, false);
      const ringPipe = makeRP('vs_synchrotron', 'fs_synchrotron', addBlend, false);
      const lightconePipe = makeRP('vs_lightcone', 'fs_lightcone', addBlend, false);

      const dummyTex = device.createTexture({
        size: [1, 1, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
      });
      device.queue.writeTexture({ texture: dummyTex }, new Uint8Array([0, 0, 0, 255]), { bytesPerRow: 4 }, [1, 1, 1]);

      const makeMainBG = (bgTexView) =>
        device.createBindGroup({
          layout: bgl,
          entries: [
            { binding: 0, resource: { buffer: uniBuf } },
            { binding: 1, resource: { buffer: nodeBuf } },
            { binding: 2, resource: { buffer: trunkBuf } },
            { binding: 3, resource: { buffer: capBuf } },
            { binding: 4, resource: bgTexView },
            { binding: 5, resource: linSmp },
            { binding: 6, resource: froxelL0.createView() },
            { binding: 7, resource: froxelL1.createView() },
            { binding: 8, resource: { buffer: emitterBuf } },
            { binding: 9, resource: { buffer: feynmanBuf } },
            { binding: 10, resource: { buffer: shellBuf } },
            { binding: 11, resource: { buffer: ringBuf } },
          ],
        });

      const bgNoTex = makeMainBG(dummyTex.createView());

      // Lock canvas3d context only after all WebGPU pipelines/buffers succeed
      touchedCanvas = true;
      const gpuCtx = canvas3d.getContext('webgpu');
      if (!gpuCtx) {
        throw new Error('Failed to acquire WebGPU canvas context');
      }
      gpuCtx.configure({ device, format, alphaMode: 'opaque' });

      gpu = {
        device, gpuCtx, format, bgl, makeMainBG,
        uniBuf, froxelUniBuf, nodeBuf, trunkBuf, trunkBufCap, capBuf, emitterBuf, feynmanBuf, shellBuf, ringBuf,
        linSmp, froxelL0, froxelL1, froxelPipe, froxelBG, dummyTex,
        sunPipe, floorPipe, corePipe, trunkPipe, sunBgPipe, trunkBgPipe,
        crystalGhostPipe, crystalSolidPipe, capsulePipe, feynmanPipe, kilonovaPipe, ringPipe, lightconePipe,
        depthTex: null, depthW: 0, depthH: 0,
        backdropTex: null, bgW: 0, bgH: 0,
        bg: null,
        bgNoTex,
      };
      backend = 'WebGPU 3D α';
      device.lost?.then?.((info) => {
        if (destroyed) return;
        console.warn('[graph_3d] WebGPU device lost:', info?.message || info?.reason || 'unknown');
        ctx.onDeviceLost?.();
      });
      return true;
    } catch (e) {
      try { createdDevice?.destroy(); } catch (_) {}
      if (touchedCanvas) {
        const fresh = document.createElement('canvas');
        fresh.id = canvas3d.id;
        fresh.className = canvas3d.className;
        fresh.hidden = canvas3d.hidden;
        canvas3d.replaceWith(fresh);
        canvas3d = fresh;
      }
      console.warn('[graph_3d] WebGPU init failed, falling back to WebGL2:', e?.message || e);
      return false;
    }
  }

  function ensureGpuTargets(w, h) {
    if (!gpu) return;
    if (gpu.depthW !== w || gpu.depthH !== h) {
      try { gpu.depthTex?.destroy(); } catch (_) {}
      gpu.depthTex = gpu.device.createTexture({
        size: [w, h, 1],
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      gpu.depthW = w;
      gpu.depthH = h;
    }
    const bw = Math.max(64, w >> 1);
    const bh = Math.max(64, h >> 1);
    if (gpu.bgW !== bw || gpu.bgH !== bh || !gpu.backdropTex) {
      try { gpu.backdropTex?.destroy(); } catch (_) {}
      gpu.backdropTex = gpu.device.createTexture({
        size: [bw, bh, 1],
        format: 'rgba8unorm',
        usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
      });
      gpu.bgW = bw;
      gpu.bgH = bh;
      gpu.bg = gpu.makeMainBG(gpu.backdropTex.createView());
    }
  }

  // Tier-M2 WebGL2 (GLSL ES 3.00) Fallback
  function initWebGL2() {
    const gl = canvas3d.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        const err = gl.getShaderInfoLog(sh);
        gl.deleteShader(sh);
        throw new Error(err || 'GL2 shader error');
      }
      return sh;
    };
    const link = (vsSrc, fsSrc) => {
      const p = gl.createProgram();
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      gl.attachShader(p, vs); gl.attachShader(p, fs);
      gl.linkProgram(p);
      gl.deleteShader(vs); gl.deleteShader(fs);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'GL2 link error');
      return p;
    };
    try {
      const crysProg = link(GL2_CRYSTAL_VS, GL2_CRYSTAL_FS);
      const lineProg = link(GL2_LINE_VS, GL2_LINE_FS);
      const crysVao = gl.createVertexArray();
      gl.bindVertexArray(crysVao);
      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      const instBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      gl.bufferData(gl.ARRAY_BUFFER, nodeData.byteLength, gl.DYNAMIC_DRAW);
      for (let loc = 1; loc <= 4; loc++) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 64, (loc - 1) * 16);
        gl.vertexAttribDivisor(loc, 1);
      }
      gl.bindVertexArray(null);
      const lineVao = gl.createVertexArray();
      gl.bindVertexArray(lineVao);
      const lineBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
      gl.bindVertexArray(null);
      gl2 = {
        gl, crysProg, lineProg, crysVao, quadBuf, instBuf, lineVao, lineBuf, lineVertCount: 0,
        uCrys: {
          vp: gl.getUniformLocation(crysProg, 'u_vp'),
          camPos: gl.getUniformLocation(crysProg, 'u_cam_pos'),
          camRight: gl.getUniformLocation(crysProg, 'u_cam_right'),
          camUp: gl.getUniformLocation(crysProg, 'u_cam_up'),
          zMorph: gl.getUniformLocation(crysProg, 'u_z_morph'),
          zClip: gl.getUniformLocation(crysProg, 'u_z_clip'),
        },
        uLine: {
          vp: gl.getUniformLocation(lineProg, 'u_vp'),
          zMorph: gl.getUniformLocation(lineProg, 'u_z_morph'),
        },
      };
      backend = 'WebGL2 3D α';
      return true;
    } catch (e) {
      console.warn('[graph_3d] WebGL2 init failed:', e?.message || e);
      return false;
    }
  }

  if (!(await initWebGPU()) && !initWebGL2()) {
    for (const el of [canvas3d, hudCanvas, footnoteEl, verbatimEl, disambigEl, ambientHudEl]) el.remove();
    throw new Error('neither WebGPU nor WebGL2 is available');
  }

  // Pack Node3D GPU records
  function packNodes3D(nowMs) {
    const vs = ctx.getViewState();
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    const hasAvrami = choreo.avramiByNode.size > 0;
    for (let i = 0; i < nodeCount; i++) {
      const o = i * 16;
      let avFrac = 0;
      if (hasAvrami) {
        const av = choreo.avramiByNode.get(i);
        if (av && nowMs >= av.startMs && nowMs <= av.startMs + av.durMs) {
          avFrac = (nowMs - av.startMs) / av.durMs;
        }
      }
      const ev = evalNode12Lens(i, ctx, vs, avFrac);
      const x = posSrc[i * 4];
      const y = posSrc[i * 4 + 1];
      const z = posSrc[i * 4 + 2];
      const baseR = ctx.nodeRadii[i] || 3.0;
      const rWorld = clamp(baseR * 0.00145 * ev.rMult, 0.0046, 0.023);

      const sh2d = ctx.nodeShapes[i];
      let shapeCode = 0;
      if (sh2d === SHAPE_DIAMOND) shapeCode = 1;
      else if (sh2d === SHAPE_HEX) shapeCode = 2;
      else if (sh2d === SHAPE_TRI) shapeCode = 3;
      else if (sh2d === SHAPE_SQUARE) shapeCode = 4;
      else if (sh2d === SHAPE_RING) shapeCode = 6;
      else if (sh2d === SHAPE_CIRCLE) {
        const sg = ctx.nodeScopeGrade[i] || 0;
        shapeCode = sg >= 3 && sg <= 7 ? 5 : 0;
      }

      const dh = ctx.debtHop[i];
      const axMask = ctx.nodeAxiomMask[i];
      let stratum = 1.0;
      if (avFrac > 0.35) stratum = 0.0; // Avrami crystallization turns amber -> cubic diamond!
      else if (dh >= 0 || (ctx.nodeFlags[i] & (FLAG_SORRY | FLAG_AXIOM)) !== 0) stratum = 2.0;
      else if (axMask === 0 && (ctx.nodeFlags[i] & FLAG_VENDOR) === 0) stratum = 0.0;

      const stZ = Math.round(ctx.stateF32[i * 4 + 2]);
      const lvSt = Math.round(ctx.liveF32[i * 4]);
      const hovTag = Math.round(ctx.liveF32[i * 4 + 2]);
      const focusFlags =
        ((i === vs.selectedId ? 1 : 0)) |
        ((i === vs.hoveredId ? 2 : 0)) |
        (((stZ & 2) !== 0 ? 4 : 0)) |
        ((ev.hidden ? 8 : 0)) |
        (((stZ & 4) !== 0 ? 16 : 0)) |
        ((lvSt === 3 ? 32 : 0)) |
        ((lvSt === 2 ? 64 : 0)) |
        ((lvSt === 4 ? 128 : 0));

      nodeData[o + 0] = x; nodeData[o + 1] = y; nodeData[o + 2] = z; nodeData[o + 3] = rWorld;
      nodeData[o + 4] = ev.r; nodeData[o + 5] = ev.g; nodeData[o + 6] = ev.b; nodeData[o + 7] = ev.a;
      nodeData[o + 8] = shapeCode; nodeData[o + 9] = stratum; nodeData[o + 10] = dh; nodeData[o + 11] = ctx.nodeEmpTier[i] || 0;
      nodeData[o + 12] = vs.selectedId >= 0 ? ctx.stateF32[i * 4] : hovTag;
      nodeData[o + 13] = Math.max(ctx.stateF32[i * 4 + 1], ctx.liveF32[i * 4 + 1], avFrac > 0 ? Math.sin(avFrac * Math.PI) : 0);
      nodeData[o + 14] = ctx.metricsF32[i * 4 + 1];
      nodeData[o + 15] = focusFlags;
    }
    nodesDirty = false;
    if (gpu) {
      gpu.device.queue.writeBuffer(gpu.nodeBuf, 0, nodeData);
    } else if (gl2) {
      const gl = gl2.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl2.instBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, nodeData);
    }
  }

  // Pack active K=4 analytic ray-capsules (selected/hovered cone fibers + synchrotron beams + compiling edges)
  function packCapsules3D(nowMs) {
    const vs = ctx.getViewState();
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    activeCapCount = 0;

    const pushSeg = (ax, ay, az, bx, by, bz, rad, kind, col, alpha, flowSpd = 5.2, phase = 0) => {
      if (activeCapCount >= MAX_CAPSULES) return;
      const o = activeCapCount * 16;
      capsuleData[o + 0] = ax; capsuleData[o + 1] = ay; capsuleData[o + 2] = az; capsuleData[o + 3] = rad;
      capsuleData[o + 4] = bx; capsuleData[o + 5] = by; capsuleData[o + 6] = bz; capsuleData[o + 7] = kind;
      capsuleData[o + 8] = col[0]; capsuleData[o + 9] = col[1]; capsuleData[o + 10] = col[2]; capsuleData[o + 11] = alpha;
      capsuleData[o + 12] = flowSpd; capsuleData[o + 13] = phase; capsuleData[o + 14] = 0; capsuleData[o + 15] = 0;
      activeCapCount++;
    };

    const pushCurvedEdge = (src, dst, kind, col, alpha, rad, flowSpd = 5.2) => {
      if (ctx.barrelIds.has(src) || ctx.barrelIds.has(dst)) return;
      const K = 4;
      if (activeCapCount + K > MAX_CAPSULES) return;
      const p0x = posSrc[dst * 4], p0y = posSrc[dst * 4 + 1], p0z = posSrc[dst * 4 + 2];
      const p1x = posSrc[src * 4], p1y = posSrc[src * 4 + 1], p1z = posSrc[src * 4 + 2];
      let mx = (p0x + p1x) * 0.44, my = (p0y + p1y) * 0.44;
      const ml = Math.hypot(mx, my);
      if (ml < 0.255 && ml > 1e-4) { mx = (mx / ml) * 0.255; my = (my / ml) * 0.255; }
      const mz = (p0z + p1z) * 0.5;
      let ax = p0x, ay = p0y, az = p0z;
      for (let k = 1; k <= K; k++) {
        const t = k / K, u = 1 - t;
        const bx = u * u * p0x + 2 * u * t * mx + t * t * p1x;
        const by = u * u * p0y + 2 * u * t * my + t * t * p1y;
        const bz = u * u * p0z + 2 * u * t * mz + t * t * p1z;
        pushSeg(ax, ay, az, bx, by, bz, rad, kind, col, alpha, flowSpd, k * 0.6);
        ax = bx; ay = by; az = bz;
      }
    };

    // 1. Coherent synchrotron accelerator beams from active compute rigs into compiling modules
    const timeS = nowMs * 0.001;
    for (let ri = 0; ri < choreo.synchrotrons.length; ri++) {
      const rig = choreo.synchrotrons[ri];
      if (!rig.active || !rig.targetNodeIds.length) continue;
      const phase = rig.basePhase + timeS * (0.75 + rig.gamma * 0.32);
      const sx = Math.cos(phase) * rig.radius;
      const sy = Math.sin(phase) * rig.radius;
      const sz = rig.z;
      for (let ti = 0; ti < Math.min(rig.targetNodeIds.length, 4); ti++) {
        const nid = rig.targetNodeIds[ti];
        if (nid < 0 || nid >= nodeCount || ctx.barrelIds.has(nid)) continue;
        const tx = posSrc[nid * 4], ty = posSrc[nid * 4 + 1], tz = posSrc[nid * 4 + 2];
        const mx = (sx + tx) * 0.5, my = (sy + ty) * 0.5, mz = Math.max(sz, tz) + 0.16;
        let ax = sx, ay = sy, az = sz;
        const beamSegs = 10;
        for (let k = 1; k <= beamSegs; k++) {
          const t = k / beamSegs, u = 1 - t;
          const bx = u * u * sx + 2 * u * t * mx + t * t * tx;
          const by = u * u * sy + 2 * u * t * my + t * t * ty;
          const bz = u * u * sz + 2 * u * t * mz + t * t * tz;
          pushSeg(ax, ay, az, bx, by, bz, 0.0032, 3, rig.rgb, 0.84, 11.5, ri * 1.3 + ti);
          ax = bx; ay = by; az = bz;
        }
      }
    }

    // 2. Selected / hovered node causal cone fibers
    const center = vs.selectedId >= 0 ? vs.selectedId : vs.hoveredId;
    if (center >= 0 && !ctx.barrelIds.has(center)) {
      const ups = ctx.outAdj[center] || [];
      for (let i = 0; i < ups.length && activeCapCount < MAX_CAPSULES - 4; i++) {
        pushCurvedEdge(center, ups[i], 0, [0.22, 0.78, 1.00], 0.90, 0.0036);
      }
      const dns = ctx.inAdj[center] || [];
      for (let i = 0; i < dns.length && activeCapCount < MAX_CAPSULES - 4; i++) {
        pushCurvedEdge(dns[i], center, 1, [0.16, 0.94, 0.64], 0.90, 0.0036);
      }
      if (vs.selectedId >= 0) {
        for (let i = 0; i < ups.length && activeCapCount < MAX_CAPSULES - 4; i++) {
          const u2 = ctx.outAdj[ups[i]] || [];
          for (let j = 0; j < Math.min(u2.length, 4) && activeCapCount < MAX_CAPSULES - 4; j++) {
            pushCurvedEdge(ups[i], u2[j], 0, [0.16, 0.56, 0.92], 0.44, 0.0020);
          }
        }
        for (let i = 0; i < dns.length && activeCapCount < MAX_CAPSULES - 4; i++) {
          const d2 = ctx.inAdj[dns[i]] || [];
          for (let j = 0; j < Math.min(d2.length, 4) && activeCapCount < MAX_CAPSULES - 4; j++) {
            pushCurvedEdge(d2[j], dns[i], 1, [0.14, 0.78, 0.52], 0.44, 0.0020);
          }
        }
      }
    }

    // 3. Recent compiling wave edges (last 4 s in Lake build wave ring)
    const recentCut = nowMs - 4000;
    const seenWaveNodes = new Set();
    const scanN = Math.min(choreo.waveTotal, 64);
    for (let s = 1; s <= scanN && activeCapCount < MAX_CAPSULES - 8; s++) {
      const idx = (choreo.waveCursor - s + BUILD_WAVE_RING_CAP) % BUILD_WAVE_RING_CAP;
      if (choreo.waveTs[idx] < recentCut) break;
      const nid = choreo.waveNodeId[idx];
      if (nid < 0 || seenWaveNodes.has(nid)) continue;
      seenWaveNodes.add(nid);
      const ups = ctx.outAdj[nid] || [];
      const col = choreo.waveKind[idx] === 3 ? [1.0, 0.34, 0.38] : choreo.waveKind[idx] === 2 ? [0.14, 0.94, 0.64] : [0.22, 0.84, 1.0];
      for (let j = 0; j < Math.min(ups.length, 2) && activeCapCount < MAX_CAPSULES - 4; j++) {
        pushCurvedEdge(nid, ups[j], 2, col, 0.74, 0.0028, 8.0);
      }
    }

    capsDirty = false;
    waveEdgesPacked = seenWaveNodes.size > 0;
    if (gpu && activeCapCount > 0) {
      gpu.device.queue.writeBuffer(gpu.capBuf, 0, capsuleData, 0, activeCapCount * 16);
    }
  }

  // Pack Wave 3/4 dynamic GPU buffers: Froxel Emitters, Feynman Thinking Arcs, Kilonova/Audit Shells, Synchrotron/Room Rings
  function packDynamicLiveBuffers(nowMs) {
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    const vs = ctx.getViewState();
    const timeS = nowMs * 0.001;

    // 1. Emitters (<= 128) for 64^3/32^3 L1-SH Froxel GI + Top-K Analytic Specular
    let ec = 0;
    const pushEmitter = (x, y, z, rad, r, g, b, intensity) => {
      if (ec >= MAX_EMITTERS) return;
      const o = ec * 8;
      emitterData[o + 0] = x; emitterData[o + 1] = y; emitterData[o + 2] = z; emitterData[o + 3] = rad;
      emitterData[o + 4] = r; emitterData[o + 5] = g; emitterData[o + 6] = b; emitterData[o + 7] = intensity;
      ec++;
    };
    // Slot 0: LEAN 4 · CIC_0 bedrock sun core
    pushEmitter(0, 0, 0, 0.24, 1.0, 0.90, 0.68, 0.65);

    // Kilonova shells & Audit UV planes (highest GI prominence!)
    for (let i = 0; i < choreo.waveShells.length; i++) {
      const sh = choreo.waveShells[i];
      const ageN = clamp((nowMs - sh.startMs) / sh.durMs, 0, 1);
      if (sh.kind === 0) {
        const col = mix3([0.72, 0.92, 1.0], [0.98, 0.68, 0.20], ageN);
        pushEmitter(sh.x, sh.y, sh.z * zMorph, 0.30, col[0], col[1], col[2], (1 - ageN) * 1.55);
      } else {
        const curZ = mix1(sh.zMin, sh.zMax, ageN) * zMorph;
        pushEmitter(sh.x, sh.y, curZ, 0.32, 0.72, 0.42, 1.0, (1 - ageN * 0.6) * 0.85);
      }
    }
    // Selected crystal emitter
    if (vs.selectedId >= 0 && !ctx.barrelIds.has(vs.selectedId)) {
      const id = vs.selectedId;
      pushEmitter(posSrc[id * 4], posSrc[id * 4 + 1], posSrc[id * 4 + 2] * zMorph, 0.16, 0.36, 0.88, 1.0, 0.75);
    }
    // Active Compute Synchrotron particle hotspots
    for (let i = 0; i < choreo.synchrotrons.length; i++) {
      const rig = choreo.synchrotrons[i];
      if (!rig.active) continue;
      const ph = rig.basePhase + timeS * (0.75 + rig.gamma * 0.32);
      pushEmitter(Math.cos(ph) * rig.radius, Math.sin(ph) * rig.radius, rig.z * zMorph, 0.22, rig.rgb[0], rig.rgb[1], rig.rgb[2], 0.85);
    }
    // Active Feynman thinking arc peaks
    for (let i = Math.max(0, choreo.feynmanArcs.length - 16); i < choreo.feynmanArcs.length; i++) {
      const a = choreo.feynmanArcs[i];
      const intens = a.state === 2 ? 1.1 : a.state === 0 ? 0.55 : 0.25;
      pushEmitter(a.c0[0], a.c0[1], a.c0[2] * zMorph, 0.18, a.rgb[0], a.rgb[1], a.rgb[2], intens);
    }
    // Active live-status crystals (WORKING / BUILT / FAILED)
    for (let i = 0; i < nodeCount && ec < MAX_EMITTERS; i++) {
      const lv = Math.round(ctx.liveF32[i * 4]);
      if (lv === 0 || ctx.barrelIds.has(i)) continue;
      const col = lv === 4 ? [1.0, 0.28, 0.34] : lv === 2 ? [0.22, 0.84, 1.0] : lv === 3 ? [0.14, 0.94, 0.62] : [0.98, 0.74, 0.16];
      pushEmitter(posSrc[i * 4], posSrc[i * 4 + 1], posSrc[i * 4 + 2] * zMorph, 0.14, col[0], col[1], col[2], lv === 4 ? 0.95 : 0.55);
    }
    activeEmitterCount = ec;

    // 2. Feynman Path-Integral Thinking Arcs
    let fc = 0;
    for (let i = 0; i < choreo.feynmanArcs.length && fc < MAX_FEYNMAN_ARCS; i++) {
      const a = choreo.feynmanArcs[i];
      const ageS = Math.max(0, (nowMs - a.stateTs) / 1000);
      const o = fc * 16;
      feynmanData[o + 0] = a.p0[0]; feynmanData[o + 1] = a.p0[1]; feynmanData[o + 2] = a.p0[2]; feynmanData[o + 3] = a.state;
      feynmanData[o + 4] = a.c0[0]; feynmanData[o + 5] = a.c0[1]; feynmanData[o + 6] = a.c0[2]; feynmanData[o + 7] = ageS;
      feynmanData[o + 8] = a.p1[0]; feynmanData[o + 9] = a.p1[1]; feynmanData[o + 10] = a.p1[2]; feynmanData[o + 11] = a.phase;
      feynmanData[o + 12] = a.rgb[0]; feynmanData[o + 13] = a.rgb[1]; feynmanData[o + 14] = a.rgb[2]; feynmanData[o + 15] = a.width;
      fc++;
    }
    activeFeynmanCount = fc;

    // 3. Kilonova Wave Shells & /lean-audit UV Scan Planes
    let sc = 0;
    for (let i = 0; i < choreo.waveShells.length && sc < MAX_WAVE_SHELLS; i++) {
      const sh = choreo.waveShells[i];
      const ageN = clamp((nowMs - sh.startMs) / sh.durMs, 0, 1);
      const o = sc * 12;
      if (sh.kind === 0) {
        // WCAG-safe 0.55 Hz monotonic Gaussian expansion shell (zero rapid strobe!)
        const curR = 0.02 + sh.maxR * Math.pow(ageN, 0.55);
        const env = Math.sin(Math.min(1, ageN * 1.15) * Math.PI) * Math.exp(-ageN * 1.4);
        shellData[o + 0] = sh.x; shellData[o + 1] = sh.y; shellData[o + 2] = sh.z * zMorph; shellData[o + 3] = curR;
        shellData[o + 4] = 0.85; shellData[o + 5] = 0.92; shellData[o + 6] = 1.0; shellData[o + 7] = clamp(env, 0, 0.9);
        shellData[o + 8] = 0; shellData[o + 9] = ageN; shellData[o + 10] = 0.04; shellData[o + 11] = sh.aplCap;
      } else {
        const curZ = mix1(sh.zMin, sh.zMax, ageN) * zMorph;
        const env = Math.sin(ageN * Math.PI);
        shellData[o + 0] = sh.x; shellData[o + 1] = sh.y; shellData[o + 2] = curZ; shellData[o + 3] = sh.maxR;
        shellData[o + 4] = 0.72; shellData[o + 5] = 0.42; shellData[o + 6] = 1.0; shellData[o + 7] = clamp(env * 0.85, 0, 0.85);
        shellData[o + 8] = 1; shellData[o + 9] = ageN; shellData[o + 10] = 0.02; shellData[o + 11] = sh.aplCap;
      }
      sc++;
    }
    activeShellCount = sc;

    // 4. 5 Equatorial Compute Synchrotron Rings + 5 Room Stations + Sub-Satellites + Unanchored Bus
    let rc = 0;
    const pushRing = (x, y, z, rad, rgb, act, gamma, phase, kind, tubeW) => {
      if (rc >= MAX_RINGS) return;
      const o = rc * 12;
      ringData[o + 0] = x; ringData[o + 1] = y; ringData[o + 2] = z; ringData[o + 3] = rad;
      ringData[o + 4] = rgb[0]; ringData[o + 5] = rgb[1]; ringData[o + 6] = rgb[2]; ringData[o + 7] = act;
      ringData[o + 8] = gamma; ringData[o + 9] = phase; ringData[o + 10] = kind; ringData[o + 11] = tubeW;
      rc++;
    };
    for (let i = 0; i < choreo.synchrotrons.length; i++) {
      const rig = choreo.synchrotrons[i];
      const ph = rig.basePhase + timeS * (rig.active ? (0.75 + rig.gamma * 0.32) : 0.14);
      const act = rig.active ? 0.92 : 0.16;
      pushRing(0, 0, rig.z, rig.radius, rig.active ? rig.rgb : [0.22, 0.34, 0.48], act, rig.gamma, ph, 0, rig.active ? 0.0055 : 0.0022);
    }
    for (let i = 0; i < choreo.roomStations.length; i++) {
      const st = choreo.roomStations[i];
      const hasAct = st.active && (nowMs - st.lastEventTs) < 5 * 60 * 1000;
      pushRing(st.x, st.y, st.z, hasAct ? 0.068 : 0.048, st.rgb, hasAct ? 0.85 : 0.30, 1.5, timeS * 1.1 + i, 1, hasAct ? 0.0042 : 0.0024);
      // Orbiting file/crate sub-satellites around active sibling-repo room stations
      for (let m = 0; m < Math.min(st.activeModules.length, 10); m++) {
        const satAng = timeS * 0.65 + (m / Math.max(1, Math.min(st.activeModules.length, 10))) * Math.PI * 2;
        const sr = 0.095 + (m % 2) * 0.024;
        pushRing(st.x + Math.cos(satAng) * sr, st.y + Math.sin(satAng) * sr, st.z + ((m % 3) - 1) * 0.02, 0.012, st.rgb, 0.82, 1.2, satAng, 2, 0.003);
      }
    }
    // Unanchored System Bus beacon (lights crimson whenever untagged stderr arrives)
    if (nowMs < choreo.unanchoredFlashUntilMs || choreo.unanchoredFaults.length > 0) {
      const hot = nowMs < choreo.unanchoredFlashUntilMs;
      pushRing(1.14, 0.0, 0.16, hot ? 0.055 : 0.036, [1.0, 0.28, 0.34], hot ? 0.94 : 0.36, 2.0, timeS * 2.4, 3, 0.0045);
    }
    activeRingCount = rc;

    if (gpu) {
      if (activeEmitterCount > 0) gpu.device.queue.writeBuffer(gpu.emitterBuf, 0, emitterData, 0, activeEmitterCount * 8);
      if (activeFeynmanCount > 0) gpu.device.queue.writeBuffer(gpu.feynmanBuf, 0, feynmanData, 0, activeFeynmanCount * 16);
      if (activeShellCount > 0) gpu.device.queue.writeBuffer(gpu.shellBuf, 0, shellData, 0, activeShellCount * 12);
      if (activeRingCount > 0) gpu.device.queue.writeBuffer(gpu.ringBuf, 0, ringData, 0, activeRingCount * 12);
    }
  }

  function uploadTrunks() {
    const tv = getTrunksView();
    if (gpu && trunkCount > 0) {
      const byteLen = trunkCount * 64;
      if (byteLen <= gpu.trunkBufCap) {
        gpu.device.queue.writeBuffer(gpu.trunkBuf, 0, tv.buffer, tv.byteOffset, byteLen);
      }
    } else if (gl2 && trunkCount > 0) {
      const segs = 6;
      const verts = new Float32Array(trunkCount * segs * 2 * 7);
      let ptr = 0;
      for (let i = 0; i < trunkCount; i++) {
        const o = i * 16;
        const p0x = tv[o], p0y = tv[o + 1], p0z = tv[o + 2];
        const c1x = tv[o + 4], c1y = tv[o + 5], c1z = tv[o + 6], w = tv[o + 7];
        const c2x = tv[o + 8], c2y = tv[o + 9], c2z = tv[o + 10];
        const p1x = tv[o + 12], p1y = tv[o + 13], p1z = tv[o + 14];
        const a = clamp(0.08 + 0.04 * Math.log2(w + 1), 0.08, 0.24);
        let ax = p0x, ay = p0y, az = p0z;
        for (let s = 1; s <= segs; s++) {
          const t = s / segs, mt = 1 - t;
          const bx = mt * mt * mt * p0x + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * p1x;
          const by = mt * mt * mt * p0y + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * p1y;
          const bz = mt * mt * mt * p0z + 3 * mt * mt * t * c1z + 3 * mt * t * t * c2z + t * t * t * p1z;
          verts[ptr++] = ax; verts[ptr++] = ay; verts[ptr++] = az; verts[ptr++] = 0.20; verts[ptr++] = 0.50; verts[ptr++] = 0.78; verts[ptr++] = a;
          verts[ptr++] = bx; verts[ptr++] = by; verts[ptr++] = bz; verts[ptr++] = 0.20; verts[ptr++] = 0.50; verts[ptr++] = 0.78; verts[ptr++] = a;
          ax = bx; ay = by; az = bz;
        }
      }
      const gl = gl2.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, gl2.lineBuf);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.DYNAMIC_DRAW);
      gl2.lineVertCount = trunkCount * segs * 2;
    }
    trunksDirty = false;
  }

  function resize() {
    // The canvas, not the stage: beside a docked legend it is narrower than the stage.
    const rect = (canvas3d.clientWidth ? canvas3d : stageEl).getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const isMob = cssW <= 767;
    const dpr = Math.min(window.devicePixelRatio || 1, isMob ? 1.75 : 2.0);
    const w = Math.max(1, Math.round(cssW * dpr));
    const h = Math.max(1, Math.round(cssH * dpr));
    if (canvas3d.width !== w || canvas3d.height !== h) {
      canvas3d.width = w;
      canvas3d.height = h;
    }
    if (hudCanvas.width !== w || hudCanvas.height !== h) {
      hudCanvas.width = w;
      hudCanvas.height = h;
    }
    return { w, h, cssW, cssH, dpr, isMob };
  }

  function computeCameraMatrices(aspect, glClip = false) {
    const ce = Math.cos(cam.elev);
    const se = Math.sin(cam.elev);
    const ca = Math.cos(cam.az);
    const sa = Math.sin(cam.az);
    const eye = [
      cam.tx + cam.dist * ce * ca,
      cam.ty + cam.dist * ce * sa,
      cam.tz + cam.dist * se,
    ];
    const up = Math.abs(se) > 0.992 ? [-ca, -sa, 0] : [0, 0, 1];
    const look = mat4LookAt(eye, [cam.tx, cam.ty, cam.tz], up);
    const proj = mat4Perspective(lastFovY, aspect, 0.03, 32.0, glClip);
    const vp = mat4Mul(proj, look.mat);
    lastEye = eye; lastRight = look.right; lastUp = look.up; lastFwd = look.fwd; lastVp = vp;
    return { eye, right: look.right, up: look.up, vp };
  }

  // Exact screen-to-world 3D ray -> <40 us SIMD128 graphWasm.pick_node_3d
  function pickAtClient(clientX, clientY, isTouch = false) {
    const rect = canvas3d.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return -1;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = 1 - ((clientY - rect.top) / rect.height) * 2;
    const aspect = rect.width / rect.height;
    const tanHalf = Math.tan(lastFovY * 0.5);
    const sx = nx * aspect * tanHalf;
    const sy = ny * tanHalf;
    const dx = lastFwd[0] + lastRight[0] * sx + lastUp[0] * sy;
    const dy = lastFwd[1] + lastRight[1] * sx + lastUp[1] * sy;
    const dz = lastFwd[2] + lastRight[2] * sx + lastUp[2] * sy;
    const hitScale = isTouch ? 1.85 : 1.30;
    const coneCos = isTouch ? 0.9955 : 0.9988;
    const hit = graphWasm.pick_node_3d(
      lastEye[0], lastEye[1], lastEye[2],
      dx, dy, dz,
      zMorph,
      hitScale,
      coneCos
    );
    if (hit >= 0) {
      if (ctx.barrelIds.has(hit)) return -1;
      const posSrc = zModeAnim ? interpPos3d : getPos3dView();
      const hz = posSrc[hit * 4 + 2] * zMorph;
      if (hz < zClipMin || hz > zClipMax) return -1;
    }
    return hit;
  }

  // Mobile <= 767px 2-Stage Semantic-LOD Touch Cone Scan (22 CSS px cone)
  function collectTouchConeCandidates(clientX, clientY) {
    const rect = canvas3d.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top;
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    const hits = [];
    for (let i = 0; i < nodeCount; i++) {
      if (ctx.barrelIds.has(i)) continue;
      const nz = posSrc[i * 4 + 2] * zMorph;
      if (nz < zClipMin || nz > zClipMax) continue;
      const p = projectPoint(lastVp, posSrc[i * 4], posSrc[i * 4 + 1], nz, rect.width, rect.height);
      if (!p) continue;
      const dist = Math.hypot(p[0] - cx, p[1] - cy);
      if (dist <= 22) {
        const isLive = Math.round(ctx.liveF32[i * 4]) > 0;
        const isPillar = ctx.pillarIds?.has(i);
        const prio = (isLive ? 100 : 0) + (isPillar ? 40 : 0) - dist;
        hits.push({ id: i, dist, prio, x: posSrc[i * 4], y: posSrc[i * 4 + 1], z: posSrc[i * 4 + 2] * zMorph });
      }
    }
    hits.sort((a, b) => b.prio - a.prio);
    return hits;
  }

  function showDisambigStrip(cands) {
    if (!disambigEl) return;
    if (!cands || !cands.length) {
      disambigEl.hidden = true;
      disambigEl.replaceChildren();
      return;
    }
    const frag = document.createDocumentFragment();
    const hdr = document.createElement('span');
    hdr.className = 'g3d-dis-hdr';
    hdr.textContent = 'SELECT CRYSTAL:';
    frag.appendChild(hdr);
    for (const c of cands.slice(0, 6)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'g3d-dis-chip';
      const p = ctx.nodePaths[c.id] || `mod#${c.id}`;
      const parts = p.split('.');
      btn.textContent = parts.length > 2 ? parts.slice(-2).join('.') : p;
      btn.addEventListener('click', () => {
        disambigEl.hidden = true;
        ctx.onSelectNode(c.id);
        flyToNode(c.id);
      });
      frag.appendChild(btn);
    }
    const cls = document.createElement('button');
    cls.type = 'button';
    cls.className = 'g3d-dis-x';
    cls.textContent = '✕';
    cls.setAttribute('aria-label', 'Dismiss nearby selection');
    cls.addEventListener('click', () => { disambigEl.hidden = true; });
    frag.appendChild(cls);
    disambigEl.replaceChildren(frag);
    disambigEl.hidden = false;
  }

  // Wave 3 Collapsible 380 px Verbatim Live Event / Fault Inspector Card (strict CSP: zero innerHTML)
  function openVerbatimCard(mon) {
    if (!verbatimEl || !mon) return;
    const hdr = document.createElement('div');
    hdr.className = 'g3v-hdr';
    const tag = document.createElement('span');
    tag.className = mon.kind === 'fail' ? 'g3v-tag is-fail' : 'g3v-tag is-dispatch';
    tag.textContent = mon.kind === 'fail' ? 'FAULT' : 'MONUMENT';
    const title = document.createElement('span');
    title.className = 'g3v-title';
    title.textContent = mon.title;
    const xBtn = document.createElement('button');
    xBtn.type = 'button';
    xBtn.className = 'g3v-close';
    xBtn.textContent = '✕';
    xBtn.setAttribute('aria-label', 'Close verbatim inspector');
    xBtn.addEventListener('click', () => { verbatimEl.hidden = true; });
    hdr.append(tag, title, xBtn);

    const pre = document.createElement('pre');
    pre.className = 'g3v-pre';
    pre.textContent = (mon.rawText || mon.summary || '(no verbatim text)').slice(0, 6000);

    const acts = document.createElement('div');
    acts.className = 'g3v-acts';
    const liveBtn = document.createElement('button');
    liveBtn.type = 'button';
    liveBtn.className = 'btn g3v-btn';
    liveBtn.textContent = mon.seq ? `OPEN #LIVE #${mon.seq}` : 'OPEN #LIVE DRAWER';
    liveBtn.addEventListener('click', () => {
      ctx.onOpenLiveFeed?.(mon.seq ? { seq: mon.seq } : undefined);
    });
    acts.appendChild(liveBtn);

    const safeLinks = sanitizeMonumentLinks(mon.links);
    if (safeLinks.journal) {
      const jb = document.createElement('a');
      jb.className = 'btn g3v-btn';
      jb.href = `#journal/${encodeURIComponent(safeLinks.journal)}`;
      jb.textContent = 'JOURNAL ↗';
      acts.appendChild(jb);
    }
    if (safeLinks.verify) {
      const vb = document.createElement('a');
      vb.className = 'btn g3v-btn';
      vb.href = `#verify/${encodeURIComponent(safeLinks.verify)}`;
      vb.textContent = 'VERIFY KERNEL ↗';
      acts.appendChild(vb);
    }
    if (safeLinks.src) {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'btn g3v-btn';
      sb.textContent = 'ARTICLE ↗';
      sb.addEventListener('click', () => {
        ctx.onOpenSource?.(safeLinks.src);
      });
      acts.appendChild(sb);
    }
    if (mon.nodeId >= 0) {
      const fb = document.createElement('button');
      fb.type = 'button';
      fb.className = 'btn g3v-btn';
      fb.textContent = 'FOCUS CRYSTAL';
      fb.addEventListener('click', () => {
        ctx.onSelectNode(mon.nodeId);
        flyToNode(mon.nodeId);
      });
      acts.appendChild(fb);
    }

    verbatimEl.replaceChildren(hdr, pre, acts);
    verbatimEl.classList.toggle('is-fail', mon.kind === 'fail');
    verbatimEl.hidden = false;
  }

  // Render all dynamic 3D-projected labels onto HiDPI 2D #graph-hud-3d (zero inline styles)
  function drawHud2D(cssW, cssH, dpr, vp, nowMs) {
    if (!hud2d) return;
    hud2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    hud2d.clearRect(0, 0, cssW, cssH);
    hudClickTargets = [];

    const vs = ctx.getViewState();
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    // The wall view enlarges the token itself, so the labels follow without a factor of their own.
    const fsPx = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs-s')) || 12;
    const fontScale = fsPx / 12;

    const drawLabelHalo = (text, x, y, col, bg = null, border = null) => {
      hud2d.font = `500 ${fsPx}px 'Google Sans Code', ui-monospace, SFMono-Regular, Menlo, monospace`;
      hud2d.textAlign = 'center';
      hud2d.textBaseline = 'middle';
      const tw = hud2d.measureText(text).width;
      const padX = 7 * fontScale;
      const bh = fsPx * 1.6;
      const bw = tw + padX * 2;
      if (bg) {
        hud2d.fillStyle = bg;
        hud2d.fillRect(x - bw * 0.5, y - bh * 0.5, bw, bh);
        if (border) {
          hud2d.strokeStyle = border;
          hud2d.lineWidth = 1;
          hud2d.strokeRect(x - bw * 0.5 + 0.5, y - bh * 0.5 + 0.5, bw - 1, bh - 1);
        }
      } else {
        hud2d.lineWidth = 3;
        hud2d.strokeStyle = 'rgba(0,0,0,0.92)';
        hud2d.strokeText(text, x, y);
      }
      hud2d.fillStyle = col;
      hud2d.fillText(text, x, y);
      return { x: x - bw * 0.5, y: y - bh * 0.5, w: bw, h: bh };
    };

    // 1. LEAN 4 · CIC_0 bedrock sun anchor
    const cPt = projectPoint(vp, 0, 0, 0, cssW, cssH);
    if (cPt && cPt[0] > 20 && cPt[0] < cssW - 20 && cPt[1] > 20 && cPt[1] < cssH - 20) {
      drawLabelHalo('LEAN 4 · CIC₀', cPt[0], cPt[1], 'rgba(236, 224, 196, 0.92)');
    }

    // 2. Macro domain rim labels (hide clutter in tiny viewports or when cone focused)
    if (cssW >= 480) {
      const placed = [];
      for (const sec of ctx.areaSectorLabels || []) {
        if (!sec.showMacroLabel) continue;
        const sx = Math.cos(sec.ang) * 1.05;
        const sy = Math.sin(sec.ang) * 1.05;
        const sp = projectPoint(vp, sx, sy, 0.02 * zMorph, cssW, cssH);
        if (!sp || sp[0] < 54 || sp[0] > cssW - 54 || sp[1] < 44 || sp[1] > cssH - 80) continue;
        let clash = false;
        for (const p of placed) {
          if (Math.abs(p[0] - sp[0]) < 86 * fontScale && Math.abs(p[1] - sp[1]) < 24 * fontScale) { clash = true; break; }
        }
        if (clash) continue;
        placed.push(sp);
        drawLabelHalo(sec.name, sp[0], sp[1], vs.selectedId >= 0 ? 'rgba(186,204,224,0.42)' : 'rgba(226,236,248,0.86)');
      }
    }

    // 3. Active Compute Synchrotron Ring readouts
    const timeS = nowMs * 0.001;
    for (let i = 0; i < choreo.synchrotrons.length; i++) {
      const rig = choreo.synchrotrons[i];
      if (!rig.active) continue;
      const ph = rig.basePhase + timeS * 0.25;
      const rp = projectPoint(vp, Math.cos(ph) * rig.radius, Math.sin(ph) * rig.radius, rig.z * zMorph, cssW, cssH);
      if (!rp || rp[0] < 60 || rp[0] > cssW - 60 || rp[1] < 40 || rp[1] > cssH - 90) continue;
      const pctStr = rig.gpuPct > 0 ? `GPU ${Math.round(rig.gpuPct)}%` : `CPU ${Math.round(rig.cpuPct)}%`;
      const cuStr = rig.cuPerHr > 0 ? ` · ${rig.cuPerHr.toFixed(1)} CU/h` : '';
      const txt = `◎ ${rig.label} · ${pctStr}${cuStr} · η=${Math.round(rig.eta * 100)}%`;
      const hexCol = `rgb(${Math.round(rig.rgb[0] * 255)},${Math.round(rig.rgb[1] * 255)},${Math.round(rig.rgb[2] * 255)})`;
      const box = drawLabelHalo(txt, rp[0], rp[1] - 12, hexCol, 'rgba(2,6,14,0.84)', hexCol);
      hudClickTargets.push({ ...box, kind: 'rig', payload: rig });
    }

    // 4. Sibling-Repo Room Orbital Station badges (show active rooms or in wide desktop view)
    for (let i = 0; i < choreo.roomStations.length; i++) {
      const st = choreo.roomStations[i];
      const hasAct = st.active;
      if (!hasAct && cssW < 960) continue;
      const sp = projectPoint(vp, st.x, st.y, st.z * zMorph, cssW, cssH);
      if (!sp || sp[0] < 48 || sp[0] > cssW - 48 || sp[1] < 36 || sp[1] > cssH - 80) continue;
      const lbl = st.activeModules.length > 0 ? `${st.label} (${st.activeModules.length})` : st.label;
      drawLabelHalo(lbl, sp[0], sp[1] - 10, hasAct ? '#e2f8ff' : 'rgba(148,163,184,0.56)');
    }

    // 5. Clickable Dispatch Monuments & Fault Beacons
    for (let i = 0; i < Math.min(choreo.monuments.length, 4); i++) {
      const m = choreo.monuments[i];
      if (nowMs - m.ts > 45000 && i > 0) continue;
      const mp = projectPoint(vp, m.pos[0], m.pos[1], m.pos[2] * zMorph + 0.06, cssW, cssH);
      if (!mp || mp[0] < 60 || mp[0] > cssW - 60 || mp[1] < 40 || mp[1] > cssH - 96) continue;
      const isF = m.kind === 'fail';
      const txt = `${isF ? '✖ ' : '✦ '}${m.title.slice(0, 34)}`;
      const box = drawLabelHalo(
        txt, mp[0], mp[1] - 16,
        isF ? '#fecaca' : '#fef08a',
        isF ? 'rgba(28, 4, 8, 0.90)' : 'rgba(6, 14, 24, 0.90)',
        isF ? 'rgba(248, 113, 113, 0.78)' : 'rgba(250, 204, 21, 0.72)'
      );
      hudClickTargets.push({ ...box, kind: 'monument', payload: m });
    }

    // 6. Focused / Hovered crystal upright pill
    const focusId = vs.selectedId >= 0 ? vs.selectedId : vs.hoveredId;
    if (focusId >= 0 && !ctx.barrelIds.has(focusId)) {
      const fp = projectPoint(vp, posSrc[focusId * 4], posSrc[focusId * 4 + 1], posSrc[focusId * 4 + 2] * zMorph, cssW, cssH);
      if (fp) {
        const modName = ctx.nodePaths[focusId] || `mod#${focusId}`;
        const parts = modName.split('.');
        const shortN = parts.length > 2 ? parts.slice(-2).join('.') : modName;
        const eTier = ctx.nodeEmpTier[focusId] ? ` · E${ctx.nodeEmpTier[focusId]}` : '';
        const axStr = ctx.nodeAxiomMask[focusId] === 0 && ctx.debtHop[focusId] < 0 ? ' · CIC₀' : '';
        drawLabelHalo(
          `${shortN}  [L${ctx.layerDepth[focusId]}${axStr}${eTier}]`,
          clamp(fp[0], 110, cssW - 110),
          clamp(fp[1] - 24, 28, cssH - 72),
          '#ffffff',
          'rgba(2, 6, 12, 0.90)',
          'rgba(56, 189, 248, 0.78)'
        );
      }
    }
  }

  function updateAmbientHudDom(nowMs) {
    if (!ambientMode) return;
    if (nowMs - lastAmbDomTs < 400) return;
    lastAmbDomTs = nowMs;
    const hl = choreo.headline;
    ambTag.textContent = `${hl.tag} · ${backend} · ${fps} FPS`;
    ambHeadline.textContent = hl.title;
    ambDetail.textContent = hl.detail;

    const frag = document.createDocumentFragment();
    for (const rig of choreo.synchrotrons) {
      if (!rig.active) continue;
      const chip = document.createElement('span');
      chip.className = 'g3a-rig-chip';
      const pct = rig.gpuPct > 0 ? `GPU ${Math.round(rig.gpuPct)}%` : `CPU ${Math.round(rig.cpuPct)}%`;
      const ram = rig.ramTotalGb > 0 ? ` · ${rig.ramUsedGb.toFixed(0)}/${rig.ramTotalGb.toFixed(0)}G` : '';
      const cu = rig.cuPerHr > 0 ? ` · ${rig.cuPerHr.toFixed(1)} CU/h` : '';
      chip.textContent = `${rig.label} · ${pct}${ram}${cu} · γ=${rig.gamma.toFixed(1)} · η=${Math.round(rig.eta * 100)}%`;
      frag.appendChild(chip);
    }
    if (!frag.childNodes.length) {
      const idleChip = document.createElement('span');
      idleChip.className = 'g3a-rig-chip is-idle';
      idleChip.textContent = `${nodeCount.toLocaleString()} modules · ${trunkCount.toLocaleString()} trunks · 67 causal strata · ${froxelDim}³ L1-SH GI`;
      frag.appendChild(idleChip);
    }
    ambRigs.replaceChildren(frag);
  }

  // Edge-cached /?log=status poller for 5 sibling-repo room stations (15 s cadence, 0 extra WebSockets)
  function startRoomStatusPoller() {
    stopRoomStatusPoller();
    const pollOnce = async () => {
      if (!active || paused || destroyed || document.hidden) return;
      roomPollAbort?.abort();
      roomPollAbort = new AbortController();
      try {
        const res = await fetch('/?log=status', { signal: roomPollAbort.signal, cache: 'default' });
        if (res.ok) {
          const data = await res.json();
          choreo.ingestRoomStatus(data, performance.now());
        }
      } catch (_) {}
    };
    pollOnce();
    roomPollTimer = setInterval(pollOnce, 15000);
  }

  function stopRoomStatusPoller() {
    if (roomPollTimer) { clearInterval(roomPollTimer); roomPollTimer = 0; }
    if (roomPollAbort) { roomPollAbort.abort(); roomPollAbort = null; }
  }

  // Pointer, Touch 2-Stage LOD & Spatial Keyboard Controls (0 ms Director preemption!)
  const ctrlAbort = new AbortController();
  const cSig = ctrlAbort.signal;
  const ptrs = new Map();
  let dragMode = '';
  let moved = false;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let lastPinchDist = 0;

  ambExitBtn.addEventListener('click', () => setAmbientMode(false), { signal: cSig });
  canvas3d.addEventListener('contextmenu', (e) => e.preventDefault(), { signal: cSig });

  canvas3d.addEventListener('pointerdown', (e) => {
    if (!active) return;
    director.notifyManualInput(performance.now());
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas3d.setPointerCapture(e.pointerId);
    camGlide = null;
    if (ptrs.size === 1) {
      dragMode = (e.button === 2 || e.button === 1 || e.shiftKey) ? 'pan' : 'orbit';
      canvas3d.classList.add('is-dragging');
      moved = false;
      lastX = downX = e.clientX;
      lastY = downY = e.clientY;
      lastPinchDist = 0;
    } else if (ptrs.size === 2) {
      moved = true;
      const [a, b] = [...ptrs.values()];
      lastPinchDist = Math.hypot(b.x - a.x, b.y - a.y);
      lastX = (a.x + b.x) * 0.5;
      lastY = (a.y + b.y) * 0.5;
    }
  }, { signal: cSig });

  canvas3d.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size >= 2) {
      director.notifyManualInput(performance.now());
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (lastPinchDist > 4 && d > 4) cam.dist = clamp(cam.dist * (lastPinchDist / d), 0.45, 6.5);
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = mx - lastX, dy = my - lastY;
      const pScale = cam.dist * 0.0018;
      cam.tx -= (lastRight[0] * dx - lastUp[0] * dy) * pScale;
      cam.ty -= (lastRight[1] * dx - lastUp[1] * dy) * pScale;
      cam.tz = clamp(cam.tz - (lastRight[2] * dx - lastUp[2] * dy) * pScale, -0.2, 1.4);
      lastPinchDist = d; lastX = mx; lastY = my;
    } else if (dragMode) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const slop = e.pointerType === 'touch' ? 6 : 2;
      if (moved || Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > slop) {
        moved = true;
        director.notifyManualInput(performance.now());
      }
      lastX = e.clientX; lastY = e.clientY;
      if (dragMode === 'orbit') {
        cam.az -= dx * 0.0068;
        cam.elev = clamp(cam.elev + dy * 0.0062, 0.06, 1.555);
      } else {
        const pScale = cam.dist * 0.0018;
        cam.tx -= (lastRight[0] * dx - lastUp[0] * dy) * pScale;
        cam.ty -= (lastRight[1] * dx - lastUp[1] * dy) * pScale;
        cam.tz = clamp(cam.tz - (lastRight[2] * dx - lastUp[2] * dy) * pScale, -0.2, 1.4);
      }
    } else if (e.pointerType !== 'touch') {
      const rect = canvas3d.getBoundingClientRect();
      const lx = e.clientX - rect.left, ly = e.clientY - rect.top;
      const hitBadge = hudClickTargets.some((b) => lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h);
      const hit = hitBadge ? -1 : pickAtClient(e.clientX, e.clientY, false);
      canvas3d.classList.toggle('is-hover-node', hitBadge || hit >= 0);
      ctx.onHoverNode(hit);
    }
  }, { signal: cSig });

  function endPtr(e, allowClick) {
    if (allowClick && ptrs.size === 1 && dragMode && !moved) {
      director.notifyManualInput(performance.now());
      const rect = canvas3d.getBoundingClientRect();
      const lx = e.clientX - rect.left, ly = e.clientY - rect.top;
      const badge = hudClickTargets.find((b) => lx >= b.x && lx <= b.x + b.w && ly >= b.y && ly <= b.y + b.h);
      if (badge) {
        if (badge.kind === 'monument') {
          openVerbatimCard(badge.payload);
        } else if (badge.kind === 'rig') {
          const rig = badge.payload;
          openVerbatimCard({
            title: `${rig.label} · Compute Synchrotron`,
            kind: 'dispatch',
            rawText: `Rig: ${rig.label}\nAccelerator: ${rig.accelerator}\nCPU: ${rig.cpuPct.toFixed(1)}% | GPU: ${rig.gpuPct.toFixed(1)}%\nRAM: ${rig.ramUsedGb.toFixed(1)} / ${rig.ramTotalGb.toFixed(0)} GiB\nBurn: ${rig.cuPerHr.toFixed(2)} CU/hr (${rig.cuConsumed.toFixed(4)} CU total)\nRelativistic γ: ${rig.gamma.toFixed(2)} (θ = ${(57.2958 / rig.gamma).toFixed(1)}°)\nLandauer Efficiency η_eff: ${(rig.eta * 100).toFixed(1)}% (κ_W = 0.042)`,
            nodeId: rig.targetNodeIds[0] ?? -1,
            links: {},
            seq: 0,
          });
        }
      } else if (e.pointerType === 'touch' && rect.width <= 767 && cam.dist > 1.35) {
        // Mobile <= 767px 2-Stage Semantic-LOD Touch Picking
        const cands = collectTouchConeCandidates(e.clientX, e.clientY);
        if (cands.length > 8) {
          // Dense macro cluster: smoothly zoom 2.6x onto centroid + show 1-thumb disambiguation strip
          let sx = 0, sy = 0, sz = 0;
          const n = Math.min(cands.length, 6);
          for (let i = 0; i < n; i++) { sx += cands[i].x; sy += cands[i].y; sz += cands[i].z; }
          camGlide = {
            az: cam.az,
            elev: clamp(cam.elev, 0.36, 0.72),
            dist: clamp(cam.dist / 2.6, 0.72, 1.32),
            tx: sx / n,
            ty: sy / n,
            tz: sz / n,
          };
          showDisambigStrip(cands);
        } else {
          showDisambigStrip([]);
          const hit = cands.length ? cands[0].id : pickAtClient(e.clientX, e.clientY, true);
          ctx.onSelectNode(hit);
        }
      } else {
        showDisambigStrip([]);
        const hit = pickAtClient(e.clientX, e.clientY, e.pointerType === 'touch');
        ctx.onSelectNode(hit);
      }
    }
    ptrs.delete(e.pointerId);
    if (ptrs.size === 1) {
      const [rem] = ptrs.values();
      lastX = rem.x; lastY = rem.y; lastPinchDist = 0;
    } else if (ptrs.size === 0) {
      dragMode = '';
      canvas3d.classList.remove('is-dragging');
      lastPinchDist = 0;
    }
  }
  canvas3d.addEventListener('pointerup', (e) => endPtr(e, true), { signal: cSig });
  canvas3d.addEventListener('pointercancel', (e) => endPtr(e, false), { signal: cSig });
  canvas3d.addEventListener('pointerleave', () => {
    canvas3d.classList.remove('is-hover-node');
    if (active && !dragMode) ctx.onHoverNode(-1);
  }, { signal: cSig });
  canvas3d.addEventListener('wheel', (e) => {
    if (!active) return;
    e.preventDefault();
    director.notifyManualInput(performance.now());
    camGlide = null;
    cam.dist = clamp(cam.dist * (e.deltaY > 0 ? 1.12 : 0.89), 0.45, 6.5);
  }, { passive: false, signal: cSig });

  // W3C CSS Spatial Navigation / D-Pad / Remote keyboard controls while 3D α is active
  // Capture on window + stopImmediatePropagation prevents global app.js shortcuts (Escape/V) from firing underneath!
  window.addEventListener('keydown', (e) => {
    if (!active || paused || e.ctrlKey || e.metaKey || e.altKey) return;
    const tag = (e.target?.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) return;
    if (e.key === 'Escape') {
      if (ambientMode) { e.preventDefault(); e.stopImmediatePropagation(); setAmbientMode(false); return; }
      if (verbatimEl && !verbatimEl.hidden) { e.preventDefault(); e.stopImmediatePropagation(); verbatimEl.hidden = true; return; }
      if (disambigEl && !disambigEl.hidden) { e.preventDefault(); e.stopImmediatePropagation(); disambigEl.hidden = true; return; }
      return;
    }
    if (e.key === 'd' || e.key === 'D') {
      e.preventDefault();
      e.stopImmediatePropagation();
      setDirectorEnabled(!director.enabled);
      return;
    }
    if (e.key === 'v' || e.key === 'V') {
      e.preventDefault();
      e.stopImmediatePropagation();
      setAmbientMode(!ambientMode);
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopImmediatePropagation();
      director.notifyManualInput(performance.now());
      const vs = ctx.getViewState();
      const cur = vs.selectedId;
      if (cur < 0) {
        // Select highest-depth non-barrel pillar/node as spatial starting point
        let pick = 0, bestD = -1;
        for (let i = 0; i < nodeCount; i++) {
          if (!ctx.barrelIds.has(i) && ctx.layerDepth[i] > bestD) { bestD = ctx.layerDepth[i]; pick = i; }
        }
        ctx.onSelectNode(pick);
        flyToNode(pick);
        return;
      }
      if (e.key === 'ArrowUp') {
        const dns = (ctx.inAdj[cur] || []).filter((id) => !ctx.barrelIds.has(id));
        if (dns.length) { ctx.onSelectNode(dns[0]); flyToNode(dns[0]); }
      } else if (e.key === 'ArrowDown') {
        const ups = (ctx.outAdj[cur] || []).filter((id) => !ctx.barrelIds.has(id));
        if (ups.length) { ctx.onSelectNode(ups[0]); flyToNode(ups[0]); }
      } else {
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const myArea = ctx.areaIds[cur];
        const myDepth = ctx.layerDepth[cur];
        let best = -1, bestDelta = 1e9;
        for (let step = 1; step < nodeCount; step++) {
          const cand = (cur + dir * step + nodeCount) % nodeCount;
          if (ctx.barrelIds.has(cand)) continue;
          if (ctx.areaIds[cand] === myArea) {
            const dd = Math.abs(ctx.layerDepth[cand] - myDepth);
            if (dd < bestDelta) { bestDelta = dd; best = cand; if (dd <= 1) break; }
          }
        }
        if (best >= 0) { ctx.onSelectNode(best); flyToNode(best); }
      }
    }
  }, { capture: true, signal: cSig });

  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement) {
      nativeFullscreenActive = true;
      document.documentElement.classList.remove('is-graph-ambient-css');
    } else if (nativeFullscreenActive && ambientMode) {
      nativeFullscreenActive = false;
      setAmbientMode(false);
    }
  }, { signal: cSig });

  const uniF32 = new Float32Array(64);
  let lastTs = performance.now();

  function renderFrame(ts) {
    rafId = 0;
    if (!active || paused || destroyed) return;
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;

    choreo.prune(dt, ts);

    // 1. Step 2D <-> 3D morph or Director bounded kinematic hysteresis or manual camGlide
    if (morphAnim) {
      const rawT = (ts - morphAnim.startTs) / morphAnim.durMs;
      const e = cubicInOut(rawT);
      zMorph = mix1(morphAnim.from, morphAnim.to, e);
      cam.az = mix1(morphAnim.camFrom.az, morphAnim.camTo.az, e);
      cam.elev = mix1(morphAnim.camFrom.elev, morphAnim.camTo.elev, e);
      cam.dist = mix1(morphAnim.camFrom.dist, morphAnim.camTo.dist, e);
      cam.tx = mix1(morphAnim.camFrom.tx, morphAnim.camTo.tx, e);
      cam.ty = mix1(morphAnim.camFrom.ty, morphAnim.camTo.ty, e);
      cam.tz = mix1(morphAnim.camFrom.tz, morphAnim.camTo.tz, e);
      if (rawT >= 1.0) {
        const done = morphAnim.onDone;
        zMorph = morphAnim.to;
        morphAnim = null;
        if (done) { done(); if (!active) return; }
      }
    } else if (camGlide) {
      const k = 1 - Math.exp(-dt * 7.5);
      cam.az += (camGlide.az - cam.az) * k;
      cam.elev += (camGlide.elev - cam.elev) * k;
      cam.dist += (camGlide.dist - cam.dist) * k;
      cam.tx += (camGlide.tx - cam.tx) * k;
      cam.ty += (camGlide.ty - cam.ty) * k;
      cam.tz += (camGlide.tz - cam.tz) * k;
      if (
        Math.abs(camGlide.dist - cam.dist) < 0.005 &&
        Math.abs(camGlide.tx - cam.tx) < 0.003 &&
        Math.abs(camGlide.ty - cam.ty) < 0.003 &&
        Math.abs(camGlide.tz - cam.tz) < 0.003
      ) {
        Object.assign(cam, camGlide);
        camGlide = null;
      }
    } else if (director.enabled) {
      director.step(cam, dt, ts);
    }

    canvas3d.classList.toggle('is-director-cut', director.isCutting(ts));

    // 2. Smooth Z-mode transition
    if (zModeAnim) {
      const rawT = (ts - zModeAnim.startTs) / zModeAnim.durMs;
      const e = cubicInOut(rawT);
      const tgt = getPos3dView();
      for (let i = 0; i < nodeCount; i++) {
        const o = i * 4;
        interpPos3d[o] = tgt[o];
        interpPos3d[o + 1] = tgt[o + 1];
        interpPos3d[o + 2] = mix1(prevPos3d[o + 2], tgt[o + 2], e);
        interpPos3d[o + 3] = tgt[o + 3];
      }
      nodesDirty = true;
      capsDirty = true;
      if (rawT >= 1.0) {
        interpPos3d.set(tgt);
        zModeAnim = null;
      }
    }

    // Re-pack nodes when dirty or Avrami crystallization is active
    if (nodesDirty || choreo.avramiByNode.size > 0) packNodes3D(ts);
    if (trunksDirty) uploadTrunks();
    // Re-pack capsules when dirty, while wave edges still have to expire, or while active rigs fire moving beams
    const hasSynchBeams = choreo.synchrotrons.some((r) => r.active && r.targetNodeIds.length > 0);
    if (capsDirty || hasSynchBeams || waveEdgesPacked || choreo.waveEnergy > 0.05) packCapsules3D(ts);
    packDynamicLiveBuffers(ts);

    const { w, h, cssW, cssH, dpr, isMob } = resize();
    const aspect = w / Math.max(1, h);
    const vs = ctx.getViewState();
    const focusId = vs.selectedId >= 0 ? vs.selectedId : vs.hoveredId;
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();

    let fx = 0, fy = 0, fz = 0, coneStr = 0;
    if (focusId >= 0 && !ctx.barrelIds.has(focusId)) {
      fx = posSrc[focusId * 4];
      fy = posSrc[focusId * 4 + 1];
      fz = posSrc[focusId * 4 + 2] * zMorph;
      coneStr = vs.selectedId >= 0 ? 1.0 : 0.58;
    }

    if (gpu) {
      ensureGpuTargets(w, h);
      const { eye, right, up, vp } = computeCameraMatrices(aspect, false);
      const specK = Math.min(activeEmitterCount, isMob ? 6 : (w >= 2560 ? 24 : 14));
      uniF32.set(vp, 0);
      uniF32[16] = eye[0]; uniF32[17] = eye[1]; uniF32[18] = eye[2]; uniF32[19] = aspect;
      uniF32[20] = right[0]; uniF32[21] = right[1]; uniF32[22] = right[2]; uniF32[23] = zMorph;
      uniF32[24] = up[0]; uniF32[25] = up[1]; uniF32[26] = up[2]; uniF32[27] = ts * 0.001;
      uniF32[28] = w; uniF32[29] = h; uniF32[30] = vs.selectedId >= 0 ? 1 : 0; uniF32[31] = vs.hoveredId >= 0 && vs.selectedId < 0 ? 1 : 0;
      uniF32[32] = fx; uniF32[33] = fy; uniF32[34] = fz; uniF32[35] = coneStr;
      uniF32[36] = zMode; uniF32[37] = isMob ? 1 : 0; uniF32[38] = vs.hasSearch ? 1 : 0; uniF32[39] = vs.lensMode;
      uniF32[40] = zClipMin; uniF32[41] = zClipMax; uniF32[42] = cam.dist; uniF32[43] = specK;
      uniF32[44] = choreo.waveFrontZ; uniF32[45] = choreo.waveEnergy; uniF32[46] = ambientMode ? 1 : 0; uniF32[47] = 1.0;
      gpu.device.queue.writeBuffer(gpu.uniBuf, 0, uniF32);

      // Froxel GI compute uniform
      froxelUniU32[0] = froxelDim;
      froxelUniU32[1] = Math.min(activeEmitterCount, isMob ? 16 : 64);
      froxelUniF32[2] = zMorph;
      froxelUniF32[3] = ts * 0.001;
      froxelUniF32[4] = -1.35; froxelUniF32[5] = -1.35; froxelUniF32[6] = -0.15; froxelUniF32[7] = 0;
      froxelUniF32[8] = 2.70; froxelUniF32[9] = 2.70; froxelUniF32[10] = 1.45; froxelUniF32[11] = 0;
      gpu.device.queue.writeBuffer(gpu.froxelUniBuf, 0, froxelUniF32);

      const enc = gpu.device.createCommandEncoder();

      // Compute Pass: 64^3 (8.0 MiB) / 32^3 (0.5 MiB) L1-SH Emissive Froxel GI
      const cp = enc.beginComputePass();
      cp.setPipeline(gpu.froxelPipe);
      cp.setBindGroup(0, gpu.froxelBG);
      const wg = froxelDim >> 2;
      cp.dispatchWorkgroups(wg, wg, wg);
      cp.end();

      // Half-res backdrop refraction pass (desktop Tier-S/A only)
      if (!isMob && gpu.backdropTex) {
        const bp = enc.beginRenderPass({
          colorAttachments: [{
            view: gpu.backdropTex.createView(),
            clearValue: { r: 0, g: 0, b: 0, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          }],
        });
        bp.setPipeline(gpu.sunBgPipe);
        bp.setBindGroup(0, gpu.bgNoTex);
        bp.draw(6);
        if (trunkCount > 0) {
          bp.setPipeline(gpu.trunkBgPipe);
          bp.setBindGroup(0, gpu.bgNoTex);
          bp.draw(TRUNK_SEGS_3D * 6, trunkCount);
        }
        bp.end();
      }

      const swapView = gpu.gpuCtx.getCurrentTexture().createView();
      const depthView = gpu.depthTex.createView();
      const rp = enc.beginRenderPass({
        colorAttachments: [{
          view: swapView,
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        }],
        depthStencilAttachment: {
          view: depthView,
          depthClearValue: 1.0,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        },
      });

      rp.setBindGroup(0, gpu.bg);
      // Pass 0: Astrolabe Floor + Build Wavefront Sheet + LEAN 4 · CIC_0 Sun Core
      rp.setPipeline(gpu.floorPipe);
      rp.draw(6, 8);
      rp.setPipeline(gpu.sunPipe);
      rp.draw(6);

      // Pass 1: Opaque Inscribed-Core Depth Pre-Pass (TBDR Early-Z Firewall)
      rp.setPipeline(gpu.corePipe);
      rp.draw(6, nodeCount);

      // Pass 2: 1,155 Bundled Cubic Bezier Trunks
      if (trunkCount > 0) {
        rp.setPipeline(gpu.trunkPipe);
        rp.draw(TRUNK_SEGS_3D * 6, trunkCount);
      }

      // Pass 3: Ghosted/Antichain Crystals (depthWrite=false)
      rp.setPipeline(gpu.crystalGhostPipe);
      rp.draw(6, nodeCount);

      // Pass 4: Solid/Refractive Analytic Crystal Polyhedra + L1-SH Froxel GI + Top-K Specular + E3/E4 Rings
      rp.setPipeline(gpu.crystalSolidPipe);
      rp.draw(6, nodeCount);

      // Pass 5: Active Unbundled K=4 Analytic Ray-Capsules (Causal Fibers + Synchrotron Beams)
      if (activeCapCount > 0) {
        rp.setPipeline(gpu.capsulePipe);
        rp.draw(6, activeCapCount);
      }

      // Pass 6: Feynman Path-Integral Thinking Filaments
      if (activeFeynmanCount > 0) {
        rp.setPipeline(gpu.feynmanPipe);
        rp.draw(FEYNMAN_SEGS * 6, activeFeynmanCount);
      }

      // Pass 7: 5 Equatorial Compute Synchrotron Rings + 5 Room Stations + Sub-Satellites
      if (activeRingCount > 0) {
        rp.setPipeline(gpu.ringPipe);
        rp.draw(RING_SEGS * 6, activeRingCount);
      }

      // Pass 8: Gaussian Kilonova Wave Shells & /lean-audit Axial UV Scan Planes
      if (activeShellCount > 0) {
        rp.setPipeline(gpu.kilonovaPipe);
        rp.draw(6, activeShellCount);
      }

      // Pass 9: Minkowski Past J^-(u) & Future J^+(u) Double Causal Light Cone
      if (coneStr > 0.01 && zMorph > 0.05) {
        rp.setPipeline(gpu.lightconePipe);
        rp.draw(CONE_RADIAL_SEGS * 6, 2);
      }

      rp.end();
      gpu.device.queue.submit([enc.finish()]);
    } else if (gl2) {
      const gl = gl2.gl;
      const { eye, right, up, vp } = computeCameraMatrices(aspect, true);
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      if (gl2.lineVertCount > 0) {
        gl.depthMask(false);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
        gl.useProgram(gl2.lineProg);
        gl.uniformMatrix4fv(gl2.uLine.vp, false, vp);
        gl.uniform1f(gl2.uLine.zMorph, zMorph);
        gl.bindVertexArray(gl2.lineVao);
        gl.drawArrays(gl.LINES, 0, gl2.lineVertCount);
      }
      gl.depthMask(true);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(gl2.crysProg);
      gl.uniformMatrix4fv(gl2.uCrys.vp, false, vp);
      gl.uniform3f(gl2.uCrys.camPos, eye[0], eye[1], eye[2]);
      gl.uniform3f(gl2.uCrys.camRight, right[0], right[1], right[2]);
      gl.uniform3f(gl2.uCrys.camUp, up[0], up[1], up[2]);
      gl.uniform1f(gl2.uCrys.zMorph, zMorph);
      gl.uniform2f(gl2.uCrys.zClip, zClipMin, zClipMax);
      gl.bindVertexArray(gl2.crysVao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, nodeCount);
      gl.bindVertexArray(null);
    }

    if (ts - lastHudTs >= 33) {
      drawHud2D(cssW, cssH, dpr, lastVp, ts);
      lastHudTs = ts;
    }
    updateAmbientHudDom(ts);

    fpsFrames++;
    if (ts - fpsTs >= 600) {
      fps = Math.round((fpsFrames * 1000) / (ts - fpsTs));
      fpsFrames = 0;
      fpsTs = ts;
      const dirTag = director.enabled ? ' · DIRECTOR' : '';
      ctx.onStatusText?.(`${backend}${dirTag} · ${nodeCount.toLocaleString()}n · ${trunkCount.toLocaleString()} trunks · ${froxelDim}³ GI · ${fps} FPS`);
    }

    rafId = requestAnimationFrame(renderFrame);
  }

  function startLoop() {
    if (active && !paused && !destroyed && !rafId) {
      lastTs = performance.now();
      fpsTs = lastTs;
      fpsFrames = 0;
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  function resetCamera() {
    director.notifyManualInput(performance.now());
    camGlide = { az: -Math.PI * 0.34, elev: 0.56, dist: 2.38, tx: 0.0, ty: 0.0, tz: 0.44 * zMorph };
  }

  function setDirectorEnabled(on) {
    const next = Boolean(on);
    director.setEnabled(next, performance.now());
    ctx.onDirectorChange?.(next);
  }

  function setAmbientMode(on) {
    const next = Boolean(on);
    if (ambientMode === next) return;
    ambientMode = next;
    ambientHudEl.hidden = !next;
    footnoteEl.hidden = next || !active;
    if (verbatimEl && next) verbatimEl.hidden = true;
    if (disambigEl && next) disambigEl.hidden = true;
    document.documentElement.classList.toggle('is-graph-ambient', next);
    graphViewEl?.classList.toggle('is-ambient', next);
    if (next) {
      setDirectorEnabled(true);
      if (document.fullscreenElement) {
        nativeFullscreenActive = true;
        document.documentElement.classList.remove('is-graph-ambient-css');
      } else if (typeof document.documentElement.requestFullscreen === 'function') {
        try {
          const p = document.documentElement.requestFullscreen();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (ambientMode) {
                nativeFullscreenActive = true;
                document.documentElement.classList.remove('is-graph-ambient-css');
              }
            }).catch(() => {
              nativeFullscreenActive = false;
              if (ambientMode) document.documentElement.classList.add('is-graph-ambient-css');
            });
          } else {
            nativeFullscreenActive = Boolean(document.fullscreenElement);
            if (!nativeFullscreenActive) document.documentElement.classList.add('is-graph-ambient-css');
          }
        } catch (_) {
          nativeFullscreenActive = false;
          document.documentElement.classList.add('is-graph-ambient-css');
        }
      } else {
        nativeFullscreenActive = false;
        document.documentElement.classList.add('is-graph-ambient-css');
      }
    } else {
      nativeFullscreenActive = false;
      document.documentElement.classList.remove('is-graph-ambient-css');
      try {
        if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
          document.exitFullscreen().catch(() => {});
        }
      } catch (_) {}
    }
    ctx.onAmbientChange?.(next);
    lastAmbDomTs = 0;
  }

  function enter3D(cam2d = {}) {
    const wasExiting = exiting;
    exiting = false;
    active = true;
    canvas3d.hidden = false;
    hudCanvas.hidden = false;
    footnoteEl.hidden = ambientMode;
    stageEl.classList.add('is-3d-alpha');
    if (ctx.labelsEl) ctx.labelsEl.replaceChildren();
    nodesDirty = true;
    trunksDirty = true;
    capsDirty = true;
    if (!paused) startRoomStatusPoller();

    const z2d = Math.max(0.45, cam2d.zoom || 1.0);
    const startDist = clamp(2.65 / z2d, 0.9, 4.2);
    const startCam = wasExiting
      ? { ...cam }
      : { az: -Math.PI * 0.5, elev: 1.552, dist: startDist, tx: -(cam2d.panX || 0), ty: -(cam2d.panY || 0), tz: 0.0 };
    const endCam = { az: -Math.PI * 0.34, elev: 0.56, dist: 2.38, tx: 0.0, ty: 0.0, tz: 0.44 };
    const startZ = wasExiting ? zMorph : 0.0;
    if (!wasExiting) {
      Object.assign(cam, startCam);
      zMorph = 0.0;
    }
    const reduced = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (reduced) {
      Object.assign(cam, endCam);
      zMorph = 1.0;
      morphAnim = null;
    } else {
      const remDur = Math.max(120, Math.round(Z_MORPH_IN_MS * (1 - startZ)));
      morphAnim = { from: startZ, to: 1.0, startTs: performance.now(), durMs: remDur, camFrom: startCam, camTo: endCam, onDone: null };
    }
    startLoop();
  }

  function exit3D(cam2d = {}, onDone = null) {
    if (ambientMode) setAmbientMode(false);
    stopRoomStatusPoller();
    if (!active) { exiting = false; onDone?.(); return; }
    exiting = true;
    const z2d = Math.max(0.45, cam2d.zoom || 1.0);
    const endCam = { az: -Math.PI * 0.5, elev: 1.552, dist: clamp(2.65 / z2d, 0.9, 4.2), tx: -(cam2d.panX || 0), ty: -(cam2d.panY || 0), tz: 0.0 };
    const finish = () => {
      if (!exiting) return;
      exiting = false;
      active = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      canvas3d.hidden = true;
      hudCanvas.hidden = true;
      footnoteEl.hidden = true;
      verbatimEl.hidden = true;
      disambigEl.hidden = true;
      ambientHudEl.hidden = true;
      stageEl.classList.remove('is-3d-alpha');
      onDone?.();
    };
    const reduced = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    if (reduced) { zMorph = 0.0; morphAnim = null; finish(); return; }
    morphAnim = { from: zMorph, to: 0.0, startTs: performance.now(), durMs: Z_MORPH_OUT_MS, camFrom: { ...cam }, camTo: endCam, onDone: finish };
    startLoop();
  }

  function setZMode(nextMode) {
    const m = nextMode === 1 ? 1 : nextMode === 2 ? 2 : 0;
    if (m === zMode) return;
    prevPos3d.set(zModeAnim ? interpPos3d : getPos3dView());
    zMode = m;
    graphWasm.compute_layout_3d(zMode);
    trunkCount = graphWasm.compute_trunks_3d(zMode);
    trunksDirty = true;
    nodesDirty = true;
    capsDirty = true;
    zModeAnim = { startTs: performance.now(), durMs: Z_MODE_MORPH_MS };
  }

  function flyToNode(id) {
    if (id < 0 || id >= nodeCount || ctx.barrelIds.has(id)) return;
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    const x = posSrc[id * 4], y = posSrc[id * 4 + 1], z = posSrc[id * 4 + 2] * zMorph;
    const ang = Math.atan2(y, x);
    camGlide = { az: Number.isFinite(ang) ? ang + 0.32 : cam.az, elev: 0.44, dist: 1.18, tx: x, ty: y, tz: z };
  }

  // Wave 3 Live Event Choreography Ingestion API (called by graph.js!)
  let lastThinkId = -1;
  function ingestLiveEvent(ev, info = {}) {
    const nowMs = performance.now();
    const id = typeof info.primaryId === 'number' ? info.primaryId : -1;
    const allIds = Array.isArray(info.allIds) ? info.allIds : [];
    const op = info.op || { kind: 'status', label: 'LIVE', isAudit: false, tactics: [] };
    const text = String(ev?.text || '');
    const low = text.toLowerCase();
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    const hasPos = id >= 0 && id < nodeCount && !ctx.barrelIds.has(id);
    const p = hasPos ? [posSrc[id * 4], posSrc[id * 4 + 1], posSrc[id * 4 + 2]] : [0, 0, 0.5];
    const modLbl = hasPos ? (ctx.nodePaths[id] || `mod#${id}`).split('.').slice(-2).join('.') : (ev?.module || 'System');

    // Update 4K ambient headline on substantive events
    if (op.kind !== 'read') {
      choreo.headline = {
        tag: op.code || op.kind.toUpperCase(),
        title: `${modLbl} · ${op.label || op.kind}`,
        detail: text.replace(/\s+/g, ' ').trim().slice(0, 140),
      };
    }

    // 1. Lake Build Wave & Proof Collapse
    if (op.kind === 'working' || op.kind === 'built' || op.kind === 'lean') {
      if (hasPos) {
        const kCode = op.kind === 'built' ? 2 : 1;
        choreo.pushBuildWave(id, p[2], kCode, nowMs);
        if (op.kind === 'built') choreo.collapseFeynmanOnBuilt(id, nowMs);
        director.recordEvent({ clusterKey: `area:${ctx.areaIds[id]}`, nodeId: id, x: p[0], y: p[1], z: p[2], weight: kCode === 2 ? 1.4 : 0.8, priority: false, nowMs });
      }
      capsDirty = true;
      nodesDirty = true;
    }

    // 2. AI Thinking Traces & Multi-Track Feynman Path-Integral Fan-Out
    if (ev?.kind === 'thinking' || op.kind === 'think' || op.kind === 'agent' || op.isExpeditionFanout) {
      const hue = low.includes('claude') ? 1 : (low.includes('kernel') || low.includes('nanoda')) ? 2 : 0;
      const hash = (text.length * 31 + (op.tactics?.length || 1) * 17) & 1023;
      if (hasPos) {
        if (lastThinkId >= 0 && lastThinkId !== id && !ctx.barrelIds.has(lastThinkId)) {
          const lp = [posSrc[lastThinkId * 4], posSrc[lastThinkId * 4 + 1], posSrc[lastThinkId * 4 + 2]];
          choreo.pushFeynmanArc(lastThinkId, id, lp, p, hue, hash, nowMs);
        }
        for (let k = 1; k < Math.min(allIds.length, 6); k++) {
          const cid = allIds[k];
          if (cid >= 0 && cid !== id && !ctx.barrelIds.has(cid)) {
            const cp = [posSrc[cid * 4], posSrc[cid * 4 + 1], posSrc[cid * 4 + 2]];
            choreo.pushFeynmanArc(id, cid, p, cp, hue, hash + k * 13, nowMs);
          }
        }
        lastThinkId = id;
        director.recordEvent({ clusterKey: `area:${ctx.areaIds[id]}`, nodeId: id, x: p[0], y: p[1], z: p[2], weight: 1.1, priority: false, nowMs });
      }
    }

    // 3. Dispatches, Milestones & Breakthrough Kilonova ("Kaboom!")
    if (isBreakthroughLiveEvent(ev, op)) {
      const mJ = /#journal\/([A-Za-z0-9_.-]+)/.exec(text);
      const mV = /#verify\/([A-Za-z0-9_.-]+)/.exec(text);
      const mS = /\?src=([A-Za-z0-9_./-]+)/.exec(text);
      const futureIds = hasPos ? (ctx.inAdj[id] || []) : [];
      choreo.spawnKilonova({
        nodeId: id,
        pos: p,
        title: modLbl !== 'System' ? `BREAKTHROUGH · ${modLbl}` : 'MILESTONE DISPATCH',
        summary: text.replace(/\s+/g, ' ').trim().slice(0, 160),
        rawText: text,
        links: sanitizeMonumentLinks({ journal: mJ ? mJ[1] : '', verify: mV ? mV[1] : '', src: mS ? mS[1] : '' }),
        seq: ev?.seq || 0,
        nowMs,
        futureConeIds: futureIds,
      });
      director.recordEvent({ clusterKey: `kilo:${id}:${Math.round(nowMs / 2000)}`, nodeId: id, x: p[0], y: p[1], z: p[2], weight: 6.0, priority: true, nowMs });
      nodesDirty = true;
    }

    // 4. /lean-audit Axial UV Scan Plane
    if (op.isAudit || op.kind === 'audit') {
      choreo.spawnAuditUvScan({ pos: p, zMin: Math.max(0, p[2] - 0.35), zMax: Math.min(1.15, p[2] + 0.45), nowMs });
    }

    // 5. Compile & Linter Faults (including Unanchored System Bus!)
    if (op.kind === 'fail') {
      if (hasPos) choreo.pushBuildWave(id, p[2], 3, nowMs);
      choreo.recordFault({ nodeId: id, pos: p, modLabel: modLbl, rawText: text, seq: ev?.seq || 0, nowMs });
      director.recordEvent({ clusterKey: `fault:${id}`, nodeId: id, x: hasPos ? p[0] : 1.14, y: hasPos ? p[1] : 0, z: hasPos ? p[2] : 0.16, weight: 5.5, priority: true, nowMs });
      nodesDirty = true;
      capsDirty = true;
    }
  }

  function ingestBuildSnapshot(build) {
    const nowMs = performance.now();
    const rig = choreo.ingestComputeBuild(build, ctx.resolveModuleId, nowMs);
    if (rig) {
      capsDirty = true;
      nodesDirty = true;
      lastAmbDomTs = 0;
    }
  }

  function celebrateLanded(ids = []) {
    const nowMs = performance.now();
    const posSrc = zModeAnim ? interpPos3d : getPos3dView();
    for (const id of ids.slice(0, 4)) {
      if (id < 0 || id >= nodeCount || ctx.barrelIds.has(id)) continue;
      const p = [posSrc[id * 4], posSrc[id * 4 + 1], posSrc[id * 4 + 2]];
      const modLbl = (ctx.nodePaths[id] || `mod#${id}`).split('.').slice(-2).join('.');
      choreo.spawnKilonova({
        nodeId: id,
        pos: p,
        title: `LANDED · ${modLbl}`,
        summary: 'Verified module landed in live corpus snapshot',
        nowMs,
        futureConeIds: ctx.inAdj[id] || [],
      });
      choreo.collapseFeynmanOnBuilt(id, nowMs);
      director.recordEvent({ clusterKey: `land:${id}`, nodeId: id, x: p[0], y: p[1], z: p[2], weight: 5.5, priority: true, nowMs });
    }
    nodesDirty = true;
  }

  const api = {
    enter3D,
    exit3D,
    setZMode,
    setDirectorEnabled,
    setAmbientMode,
    flyToNode,
    resetCamera,
    ingestLiveEvent,
    ingestBuildSnapshot,
    celebrateLanded,
    openVerbatimCard,
    isActive: () => active,
    isExiting: () => exiting,
    isDirectorEnabled: () => director.enabled,
    isAmbientMode: () => ambientMode,
    markDirty({ nodes = true, capsules = false, trunks = false } = {}) {
      if (nodes) nodesDirty = true;
      if (capsules) capsDirty = true;
      if (trunks) trunksDirty = true;
    },
    setPaused(next) {
      const p = Boolean(next);
      if (paused === p) return;
      paused = p;
      if (paused) {
        if (ambientMode) setAmbientMode(false);
        stopRoomStatusPoller();
        if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      } else if (active) {
        startRoomStatusPoller();
        startLoop();
      }
    },
    setZClip(minZ, maxZ) {
      zClipMin = minZ;
      zClipMax = maxZ;
      graphWasm.set_z_clip_3d?.(minZ, maxZ);
    },
    zoomStep(factor) {
      director.notifyManualInput(performance.now());
      camGlide = null;
      cam.dist = clamp(cam.dist * factor, 0.45, 6.5);
    },
    getDebugState() {
      return {
        active,
        backend,
        zMode,
        zMorph: +zMorph.toFixed(3),
        froxelDim,
        nodeCount,
        trunkCount,
        activeCapsules: activeCapCount,
        activeEmitters: activeEmitterCount,
        activeFeynmanArcs: activeFeynmanCount,
        activeWaveShells: activeShellCount,
        activeRings: activeRingCount,
        activeSynchrotrons: choreo.synchrotrons.filter((r) => r.active).length,
        monuments: choreo.monuments.length,
        directorEnabled: director.enabled,
        directorSwitches: director.switchCount,
        ambientMode,
        fps,
        gpuErrors: gpuErrors.slice(),
        cam: { ...cam },
      };
    },
    destroy() {
      destroyed = true;
      active = false;
      stopRoomStatusPoller();
      if (ambientMode) setAmbientMode(false);
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      ctrlAbort.abort();
      try { canvas3d.remove(); } catch (_) {}
      try { hudCanvas.remove(); } catch (_) {}
      try { footnoteEl?.remove(); } catch (_) {}
      try { verbatimEl?.remove(); } catch (_) {}
      try { disambigEl?.remove(); } catch (_) {}
      try { ambientHudEl?.remove(); } catch (_) {}
      stageEl.classList.remove('is-3d-alpha');
      if (gpu) {
        try {
          gpu.depthTex?.destroy();
          gpu.backdropTex?.destroy();
          gpu.dummyTex?.destroy();
          gpu.froxelL0?.destroy();
          gpu.froxelL1?.destroy();
          gpu.uniBuf?.destroy();
          gpu.froxelUniBuf?.destroy();
          gpu.nodeBuf?.destroy();
          gpu.trunkBuf?.destroy();
          gpu.capBuf?.destroy();
          gpu.emitterBuf?.destroy();
          gpu.feynmanBuf?.destroy();
          gpu.shellBuf?.destroy();
          gpu.ringBuf?.destroy();
          gpu.device?.destroy();
        } catch (_) {}
        gpu = null;
      }
      if (gl2) {
        try {
          const gl = gl2.gl;
          gl.deleteProgram(gl2.crysProg);
          gl.deleteProgram(gl2.lineProg);
          gl.deleteBuffer(gl2.quadBuf);
          gl.deleteBuffer(gl2.instBuf);
          gl.deleteBuffer(gl2.lineBuf);
          gl.deleteVertexArray(gl2.crysVao);
          gl.deleteVertexArray(gl2.lineVao);
        } catch (_) {}
        gl2 = null;
      }
    },
  };
  return api;
}
